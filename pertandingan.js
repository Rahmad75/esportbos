import { signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {
  auth,
  db,
  FALLBACK_AVATAR_URL,
  getCurrentUserOnce,
  getOrCreateProfile,
  getOrCreateTeam,
  getSafeUserAvatarUrl,
  handleFirestoreError,
  OperationType,
  withFirestoreRetry
} from './firebase-config.js';
import { advanceMarketTurn, formatTurnNotification } from './market-engine.js';
import { getMatchReward, loadEconomyConfig } from './economy-config.js';
import {
  applyServerWalletToDOM,
  claimServerMatchBonusX2,
  claimServerMatchReward,
  fetchLiveLeaderboard,
  requireServerTime,
  startServerMatch
} from './economy-client.js';
import { getLatestDailyState, refreshDailyHud } from './daily-hud.js';

function detectSharePlatform() {
  if (typeof window === 'undefined') return 'web';
  if (window.FBInstant) return 'facebook';
  if (window.Telegram?.WebApp) return 'telegram';
  return 'web';
}

function buildSolokSharePayload({
  teamName = 'My Club',
  score = 0,
  rank = 1,
  matchScoreText = '',
  resultText = 'MENANG',
  periodLabel = 'Harian',
  referralCode = ''
} = {}) {
  const baseUrl = 'https://esportbos.com';
  const shareUrl = referralCode ? `${baseUrl}/?ref=${encodeURIComponent(referralCode)}` : baseUrl;
  const telegramBotUrl = referralCode
    ? `https://t.me/EsportBosBot?start=${encodeURIComponent(referralCode)}`
    : 'https://t.me/EsportBosBot';

  const scoreFmt = Number(score || 0).toLocaleString('id-ID');
  const text = `🏆 [${teamName}] baru ${resultText}${matchScoreText ? ` (${matchScoreText})` : ''} di EsportBos! Skor ${periodLabel}: ${scoreFmt} Poin (Rank #${rank}). Berani kalahkan timku? Main sekarang:`;

  return {
    text,
    shareUrl,
    telegramBotUrl,
    whatsappHref: `https://wa.me/?text=${encodeURIComponent(`${text} ${shareUrl}`)}`,
    facebookFeedHref: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(text)}`,
    facebookInboxHref: `https://www.facebook.com/dialog/send?app_id=966242223397117&link=${encodeURIComponent(shareUrl)}&redirect_uri=${encodeURIComponent(shareUrl)}`,
    telegramShareHref: `https://t.me/share/url?url=${encodeURIComponent(telegramBotUrl)}&text=${encodeURIComponent(text)}`
  };
}

async function triggerNativePlatformShare(payload) {
  const platform = detectSharePlatform();

  if (platform === 'facebook' && window.FBInstant && typeof window.FBInstant.shareAsync === 'function') {
    try {
      await window.FBInstant.shareAsync({
        intent: 'SHARE',
        text: payload.text,
        data: { url: payload.shareUrl }
      });
      return { shared: true, platform: 'facebook', method: 'fbinstant' };
    } catch (_) {}
  }

  if (platform === 'telegram' && window.Telegram?.WebApp && typeof window.Telegram.WebApp.openTelegramLink === 'function') {
    try {
      window.Telegram.WebApp.openTelegramLink(payload.telegramShareHref);
      return { shared: true, platform: 'telegram', method: 'tg_webapp' };
    } catch (_) {}
  }

  return { shared: false, platform, method: 'links' };
}

let currentUserId = null;
let currentTeamId = null;
let currentTeamName = 'My Club';
let currentUsername = 'Manager';
let currentAvatarUrl = null;
let currentReferralCode = '';
let economyConfig = null;

let activePeriod = 'daily';
let activeLevelSummary = null;
let firestoreLbEntries = [];
let serverLbCache = null;
let lbUnsubscribe = null;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getLondonDateAndWeek(nowMs = Date.now()) {
  const dt = new Date(nowMs);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(dt);
  const getPart = (type) => parts.find((p) => p.type === type)?.value || '';
  const londonDate = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
  const [y, m, d] = londonDate.split('-').map(Number);
  const utcMid = new Date(Date.UTC(y, m - 1, d));
  const dayNum = utcMid.getUTCDay() || 7;
  const thursday = new Date(utcMid);
  thursday.setUTCDate(utcMid.getUTCDate() + (4 - dayNum));
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((thursday.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  const londonWeekKey = `${thursday.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  return { londonDate, londonWeekKey, isoNow: dt.toISOString() };
}

function setMatchAdNotice(message, type = 'warn') {
  const el = document.getElementById('matchAdNotice');
  if (!el) return;
  if (!message) {
    el.textContent = '';
    el.className = 'match-ad-notice';
    el.style.display = 'none';
    return;
  }
  el.textContent = message;
  el.className = `match-ad-notice ${type}`;
  el.style.display = 'block';
}

function setSolokModalNotice(message, type = 'warn') {
  const el = document.getElementById('solokModalNotice');
  if (!el) return;
  if (!message) {
    el.textContent = '';
    el.className = 'match-ad-notice';
    el.style.display = 'none';
    return;
  }
  el.textContent = message;
  el.className = `match-ad-notice ${type}`;
  el.style.display = 'block';
}

function getCompletedLevelCount(uid, serverTotalMatches = 0) {
  const key = `esportbos_solok_level_count_${uid}`;
  let localCount = 0;
  try {
    localCount = Math.max(0, Number(window.localStorage.getItem(key) || 0) || 0);
  } catch (_) {}
  return Math.max(localCount, Number(serverTotalMatches || 0) || 0);
}

function incrementCompletedLevelCount(uid, serverTotalMatches = 0) {
  const key = `esportbos_solok_level_count_${uid}`;
  const next = Math.max(getCompletedLevelCount(uid, 0) + 1, Number(serverTotalMatches || 0) || 1);
  try {
    window.localStorage.setItem(key, String(next));
  } catch (_) {}
  return next;
}

function computeClientMatchPoints(result, homeScore, awayScore) {
  const h = Math.max(0, Math.floor(Number(homeScore || 0)));
  const a = Math.max(0, Math.floor(Number(awayScore || 0)));
  if (result === 'win') return 100 + Math.max(0, h - a) * 15;
  if (result === 'draw') return 60 + Math.min(10, h) * 5;
  return 30 + Math.min(10, h) * 5;
}

async function syncFirestoreLeaderboardScore({ pointsDelta, matchId, serverNowMs }) {
  if (!currentUserId) return;
  const { londonDate, londonWeekKey, isoNow } = getLondonDateAndWeek(serverNowMs || Date.now());
  const ref = doc(db, 'leaderboard_scores', currentUserId);
  const pts = Math.max(0, Math.round(Number(pointsDelta || 0)));

  try {
    const snap = await withFirestoreRetry(() => getDoc(ref), 2, 600);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: currentUserId,
        username: currentUsername,
        team_name: currentTeamName,
        avatar_url: currentAvatarUrl || null,
        daily_key: londonDate,
        daily_score: pts,
        weekly_key: londonWeekKey,
        weekly_score: pts,
        all_time_score: pts,
        matches_played: 1,
        last_match_id: matchId || null,
        updated_at: isoNow
      });
      return;
    }

    const prev = snap.data() || {};
    const dailyBase = prev.daily_key === londonDate ? Number(prev.daily_score || 0) : 0;
    const weeklyBase = prev.weekly_key === londonWeekKey ? Number(prev.weekly_score || 0) : 0;
    const allTimeBase = Number(prev.all_time_score || 0);

    await updateDoc(ref, {
      username: currentUsername,
      team_name: currentTeamName,
      avatar_url: currentAvatarUrl || null,
      daily_key: londonDate,
      daily_score: dailyBase + pts,
      weekly_key: londonWeekKey,
      weekly_score: weeklyBase + pts,
      all_time_score: allTimeBase + pts,
      matches_played: Number(prev.matches_played || 0) + (String(matchId || '').endsWith(':X2') ? 0 : 1),
      last_match_id: matchId || null,
      updated_at: isoNow
    });
  } catch (err) {
    console.warn('Firestore leaderboard sync skipped:', err?.message || err);
  }
}

function mergeAndRenderLiveLeaderboard() {
  const tbody = document.getElementById('solokLeaderboardBody');
  const myScoreEl = document.getElementById('solokMyScoreVal');
  const myRankEl = document.getElementById('solokMyRankVal');
  if (!tbody) return;

  const { londonDate, londonWeekKey } = getLondonDateAndWeek(serverLbCache?.serverNowMs || Date.now());
  const byUid = new Map();

  // Gabungkan data server PostgreSQL (authoritative) + real-time Firestore snapshot
  const srvEntries = [];
  if (Array.isArray(serverLbCache?.top5)) srvEntries.push(...serverLbCache.top5);
  if (serverLbCache?.myEntry) srvEntries.push(serverLbCache.myEntry);

  for (const s of srvEntries) {
    if (!s?.uid) continue;
    byUid.set(s.uid, {
      uid: s.uid,
      teamName: s.teamName || s.username || 'Manager',
      dailyScore: Number(s.dailyScore ?? (activePeriod === 'daily' ? s.score : 0) ?? 0),
      weeklyScore: Number(s.weeklyScore ?? (activePeriod === 'weekly' ? s.score : 0) ?? 0),
      allTimeScore: Number(s.allTimeScore ?? (activePeriod === 'all_time' ? s.score : 0) ?? 0)
    });
  }

  for (const fs of firestoreLbEntries) {
    if (!fs?.uid) continue;
    const dScore = fs.daily_key === londonDate ? Number(fs.daily_score || 0) : 0;
    const wScore = fs.weekly_key === londonWeekKey ? Number(fs.weekly_score || 0) : 0;
    const aScore = Number(fs.all_time_score || 0);
    const prev = byUid.get(fs.uid);
    if (!prev) {
      byUid.set(fs.uid, {
        uid: fs.uid,
        teamName: fs.team_name || fs.username || 'Manager',
        dailyScore: dScore,
        weeklyScore: wScore,
        allTimeScore: aScore
      });
    } else {
      byUid.set(fs.uid, {
        uid: fs.uid,
        teamName: fs.team_name || prev.teamName,
        dailyScore: Math.max(prev.dailyScore, dScore),
        weeklyScore: Math.max(prev.weeklyScore, wScore),
        allTimeScore: Math.max(prev.allTimeScore, aScore)
      });
    }
  }

  const list = Array.from(byUid.values())
    .map((item) => {
      const score =
        activePeriod === 'daily'
          ? item.dailyScore
          : activePeriod === 'weekly'
            ? item.weeklyScore
            : item.allTimeScore;
      return { ...item, score: Math.round(score) };
    })
    .filter((item) => item.score > 0 || item.uid === currentUserId);

  list.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.allTimeScore !== a.allTimeScore) return b.allTimeScore - a.allTimeScore;
    return a.uid.localeCompare(b.uid);
  });

  const ranked = list.map((item, idx) => ({
    ...item,
    rank: idx + 1,
    isMe: item.uid === currentUserId
  }));

  const myEntry = ranked.find((r) => r.uid === currentUserId) || null;
  const myScore = myEntry ? myEntry.score : 0;
  const myRank = myEntry ? myEntry.rank : (ranked.length + 1);

  if (myScoreEl) myScoreEl.textContent = myScore.toLocaleString('id-ID');
  if (myRankEl) myRankEl.textContent = `#${myRank}`;
  if (activeLevelSummary) {
    activeLevelSummary.currentPeriodScore = myScore;
    activeLevelSummary.currentPeriodRank = myRank;
  }

  const top5 = ranked.slice(0, 5);
  if (top5.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;color:#cbd5e1;">Belum ada skor di periode ini.</td></tr>';
    return;
  }

  tbody.innerHTML = top5.map((row) => {
    const medal = row.rank === 1 ? '🥇 #1' : row.rank === 2 ? '🥈 #2' : row.rank === 3 ? '🥉 #3' : `#${row.rank}`;
    const youTag = row.isMe ? ' <span style="color:#38bdf8;font-weight:800;">(Anda)</span>' : '';
    return `
      <tr class="${row.isMe ? 'solok-lb-row-me' : ''}">
        <td><strong>${medal}</strong></td>
        <td>${escapeHtml(row.teamName)}${youTag}</td>
        <td style="text-align:right;font-weight:800;color:#fbbf24;">${row.score.toLocaleString('id-ID')}</td>
      </tr>
    `;
  }).join('');
}

async function refreshServerLeaderboard(period = activePeriod) {
  try {
    serverLbCache = await fetchLiveLeaderboard(period);
  } catch (err) {
    console.warn('Server leaderboard fallback:', err?.message || err);
  }
  mergeAndRenderLiveLeaderboard();
}

function attachLiveLeaderboardListener() {
  detachLiveLeaderboardListener();
  if (!auth.currentUser) return;
  try {
    const lbQuery = query(collection(db, 'leaderboard_scores'), limit(50));
    lbUnsubscribe = onSnapshot(
      lbQuery,
      (snapshot) => {
        firestoreLbEntries = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        mergeAndRenderLiveLeaderboard();
      },
      (error) => {
        console.warn('Firestore live leaderboard listener warning:', error?.message || error);
        if (String(error?.code || '').includes('permission')) {
          handleFirestoreError(error, OperationType.LIST, 'leaderboard_scores');
        }
      }
    );
  } catch (err) {
    console.warn('Failed to attach live leaderboard listener:', err);
  }
}

function detachLiveLeaderboardListener() {
  if (typeof lbUnsubscribe === 'function') {
    try { lbUnsubscribe(); } catch (_) {}
    lbUnsubscribe = null;
  }
}

function switchSolokLeaderboardTab(period, btnEl) {
  activePeriod = period === 'weekly' ? 'weekly' : period === 'all_time' ? 'all_time' : 'daily';
  document.querySelectorAll('#solokLevelCompleteOverlay .solok-lb-tab').forEach((btn) => {
    btn.classList.remove('active');
  });
  if (btnEl) btnEl.classList.add('active');
  mergeAndRenderLiveLeaderboard();
  refreshServerLeaderboard(activePeriod);
}

function updateSolokShareBoxLinks() {
  if (!activeLevelSummary) return;
  const periodLabel = activePeriod === 'weekly' ? 'Mingguan' : activePeriod === 'all_time' ? 'All-Time' : 'Harian';
  const payload = buildSolokSharePayload({
    teamName: currentTeamName,
    score: activeLevelSummary.currentPeriodScore || activeLevelSummary.scoreEarned || 0,
    rank: activeLevelSummary.currentPeriodRank || 1,
    matchScoreText: `${activeLevelSummary.homeScore}-${activeLevelSummary.awayScore} vs ${activeLevelSummary.opponent}`,
    resultText: activeLevelSummary.resultText,
    periodLabel,
    referralCode: currentReferralCode
  });

  const previewEl = document.getElementById('solokSharePreviewText');
  const waEl = document.getElementById('solokShareWaLink');
  const fbEl = document.getElementById('solokShareFbLink');
  const fbInboxEl = document.getElementById('solokShareFbInboxLink');
  const tgEl = document.getElementById('solokShareTgLink');

  if (previewEl) previewEl.textContent = `${payload.text} ${payload.shareUrl}`;
  if (waEl) waEl.href = payload.whatsappHref;
  if (fbEl) fbEl.href = payload.facebookFeedHref;
  if (fbInboxEl) fbInboxEl.href = payload.facebookInboxHref;
  if (tgEl) tgEl.href = payload.telegramShareHref;

  return payload;
}

function openSolokLevelCompleteModal(summary) {
  activeLevelSummary = summary;
  activePeriod = 'daily';
  setSolokModalNotice('');

  const overlay = document.getElementById('solokLevelCompleteOverlay');
  if (!overlay) return;

  const titleEl = document.getElementById('solokResultTitle');
  const subEl = document.getElementById('solokMatchSub');
  const badgeEl = document.getElementById('solokLevelBadge');
  const matchScoreEl = document.getElementById('solokMatchScoreVal');
  const scoreAddedEl = document.getElementById('solokScoreAddedVal');
  const rewardAddedEl = document.getElementById('solokRewardAddedVal');
  const continueBtn = document.getElementById('btnSolokContinue');
  const bonusBtn = document.getElementById('btnSolokBonusX2');
  const shareBox = document.getElementById('solokWebShareBox');

  if (titleEl) titleEl.textContent = `🏆 Level Selesai — ${summary.resultText}!`;
  if (subEl) subEl.textContent = `${currentTeamName} vs ${summary.opponent} • Standar Solok Studio`;
  if (badgeEl) {
    badgeEl.textContent = `Level #${summary.levelNumber}`;
  }
  if (matchScoreEl) matchScoreEl.textContent = `${summary.homeScore} - ${summary.awayScore}`;
  if (scoreAddedEl) scoreAddedEl.textContent = `+${Number(summary.scoreEarned || 0).toLocaleString('id-ID')} Poin`;
  if (rewardAddedEl) rewardAddedEl.textContent = `+${Number(summary.rewardCurrency || 0).toLocaleString('id-ID')} C`;

  if (continueBtn) {
    continueBtn.disabled = false;
    continueBtn.textContent = '▶ Lanjut';
  }
  if (bonusBtn) {
    bonusBtn.disabled = Boolean(summary.bonusX2Claimed);
    bonusBtn.textContent = summary.bonusX2Claimed ? '✅ Bonus x2 Terklaim' : '🎁 Bonus x2';
  }
  if (shareBox) shareBox.style.display = 'none';

  document.querySelectorAll('#solokLevelCompleteOverlay .solok-lb-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lbPeriod === 'daily');
  });

  overlay.style.display = 'flex';
  attachLiveLeaderboardListener();
  refreshServerLeaderboard('daily');
}

async function handleSolokContinue() {
  const overlay = document.getElementById('solokLevelCompleteOverlay');
  detachLiveLeaderboardListener();
  if (overlay) overlay.style.display = 'none';
}

let isBonusX2InFlight = false;

async function handleSolokBonusX2() {
  if (!activeLevelSummary || activeLevelSummary.bonusX2Claimed || isBonusX2InFlight) return;
  const bonusBtn = document.getElementById('btnSolokBonusX2');
  isBonusX2InFlight = true;
  setSolokModalNotice('');

  if (bonusBtn) {
    bonusBtn.disabled = true;
    bonusBtn.textContent = 'Memuat iklan...';
  }

  let rewarded = false;
  try {
    if (typeof window.showPlaygamaRewarded === 'function') {
      rewarded = (await window.showPlaygamaRewarded()) === true;
    } else {
      console.log('[PlaygamaAd] window.showPlaygamaRewarded not available');
      rewarded = false;
    }
  } catch (adErr) {
    console.log('[PlaygamaAd] showPlaygamaRewarded threw:', adErr?.message || adErr);
    rewarded = false;
  }

  if (!rewarded) {
    setSolokModalNotice('Iklan belum tersedia, coba lagi nanti.', 'warn');
    if (bonusBtn) {
      bonusBtn.disabled = false;
      bonusBtn.textContent = '🎁 Bonus x2';
    }
    isBonusX2InFlight = false;
    return;
  }

  if (bonusBtn) {
    bonusBtn.disabled = true;
    bonusBtn.textContent = '⏳ Memproses Bonus x2...';
  }

  try {
    const resp = await claimServerMatchBonusX2({
      matchId: activeLevelSummary.matchId,
      teamName: currentTeamName
    });

    const bonusCurr = Number(resp.bonusCurrency || 0);
    const bonusPts = Number(resp.bonusPoints || 0);
    activeLevelSummary.bonusX2Claimed = true;
    activeLevelSummary.rewardCurrency = Number(activeLevelSummary.rewardCurrency || 0) + bonusCurr;
    activeLevelSummary.scoreEarned = Number(activeLevelSummary.scoreEarned || 0) + bonusPts;

    applyServerWalletToDOM(resp.wallet);
    refreshDailyHud().catch(() => {});

    await syncFirestoreLeaderboardScore({
      pointsDelta: bonusPts,
      matchId: `${activeLevelSummary.matchId}:X2`,
      serverNowMs: Date.now()
    });

    const scoreAddedEl = document.getElementById('solokScoreAddedVal');
    const rewardAddedEl = document.getElementById('solokRewardAddedVal');
    if (scoreAddedEl) scoreAddedEl.textContent = `+${activeLevelSummary.scoreEarned.toLocaleString('id-ID')} Poin`;
    if (rewardAddedEl) rewardAddedEl.textContent = `+${activeLevelSummary.rewardCurrency.toLocaleString('id-ID')} C`;
    if (bonusBtn) {
      bonusBtn.disabled = true;
      bonusBtn.textContent = '✅ Bonus x2 Terklaim';
    }

    setSolokModalNotice(
      `🎉 Bonus x2 berhasil! +${bonusCurr.toLocaleString('id-ID')} Currency & +${bonusPts.toLocaleString('id-ID')} Poin ditambahkan.`,
      'success'
    );
    await refreshServerLeaderboard(activePeriod);
  } catch (err) {
    setSolokModalNotice(`❌ ${err?.message || 'Gagal memproses Bonus x2 di server.'}`, 'error');
    if (bonusBtn) {
      bonusBtn.disabled = false;
      bonusBtn.textContent = '🎁 Bonus x2';
    }
  } finally {
    isBonusX2InFlight = false;
  }
}

async function handleSolokShare() {
  const payload = updateSolokShareBoxLinks();
  if (!payload) return;

  const platform = detectSharePlatform();
  const res = await triggerNativePlatformShare(payload);
  const shareBox = document.getElementById('solokWebShareBox');

  if (res.shared) {
    setSolokModalNotice(
      platform === 'facebook'
        ? '📘 Jendela Share Facebook dibuka! Pamerin skor ke Feed atau Inbox temanmu.'
        : '✈️ Link Bot Telegram dibuka untuk pamer skor!',
      'success'
    );
    return;
  }

  if (shareBox) {
    shareBox.style.display = shareBox.style.display === 'none' ? 'block' : 'none';
  }
}

async function copySolokShareLink() {
  const payload = updateSolokShareBoxLinks();
  if (!payload) return;
  const fullText = `${payload.text} ${payload.shareUrl}`;

  let copied = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(fullText);
      copied = true;
    }
  } catch (_) {}

  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = fullText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand('copy');
      ta.remove();
    } catch (_) {}
  }

  setSolokModalNotice(
    copied ? '📋 Link & Skor berhasil disalin! Silakan paste di chat atau media sosial.' : '⚠️ Gagal menyalin otomatis, silakan salin teks di kotak Share.',
    copied ? 'success' : 'warn'
  );
}

function handleLogout() {
  signOut(auth).then(() => { window.location.href = 'index.html'; });
}

function switchMatchTab(tabName, btnElement) {
  document.querySelectorAll('.tab-content').forEach(el => el.style.display = 'none');
  document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
  const target = document.getElementById('tab-' + tabName);
  if (target) target.style.display = 'block';
  if (btnElement) btnElement.classList.add('active');
}

function showLowEnergyMatchPopup(currentEnergy) {
  const safeEnergy = Math.max(0, Math.min(100, Math.round(Number(currentEnergy ?? 0))));
  let modal = document.getElementById('lowEnergyMatchModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'lowEnergyMatchModal';
    modal.className = 'energy-gate-backdrop';
    modal.innerHTML = `
      <div class="energy-gate-card" role="dialog" aria-modal="true" aria-labelledby="energyGateTitle">
        <div class="energy-gate-icon">⚡</div>
        <h3 id="energyGateTitle" class="energy-gate-title">Energi Belum Cukup</h3>
        <p id="energyGateMessage" class="energy-gate-msg"></p>
        <div class="energy-gate-actions">
          <a href="shop-konsumsi.html" class="energy-gate-btn-shop">Beli Energi</a>
          <a href="dashboard.html#miniGamesDashboardSection" class="energy-gate-btn-minigame">Main Mini Game Gratis +2%</a>
        </div>
        <button type="button" class="energy-gate-btn-close" id="btnCloseEnergyGate">Tutup</button>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.style.display = 'none';
    });
    const closeBtn = modal.querySelector('#btnCloseEnergyGate');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        modal.style.display = 'none';
      });
    }
  }
  const msgEl = modal.querySelector('#energyGateMessage');
  if (msgEl) {
    msgEl.textContent = `Energi minimal 40% buat main. Energi kamu sekarang ${safeEnergy}%.`;
  }
  modal.style.display = 'flex';
}

async function simulateMatch() {
  if (!currentUserId || !currentTeamId) {
    setMatchAdNotice('⚠️ Data tim belum dimuat. Silakan refresh halaman.', 'warn');
    return;
  }

  setMatchAdNotice('');

  const latestDaily = getLatestDailyState()?.daily;
  if (latestDaily && Number.isFinite(Number(latestDaily.energy))) {
    const minRequired = Math.max(40, Number(latestDaily.match?.minEnergyRequired || 40));
    const currentEnergy = Number(latestDaily.energy);
    if (currentEnergy < minRequired) {
      showLowEnergyMatchPopup(currentEnergy);
      return;
    }
  }

  const btn = document.getElementById('simulateButton');
  btn.disabled = true;
  btn.textContent = '⚽ Memverifikasi Waktu Server...';
  btn.style.background = '#555';

  try {
    await requireServerTime();
  } catch (syncErr) {
    setMatchAdNotice(`❌ ${syncErr.message || 'Gagal sinkronisasi waktu server. Pertandingan ditolak.'}`, 'error');
    btn.disabled = false;
    btn.textContent = '⚽ MULAI PERTANDINGAN!';
    btn.style.background = '#28a745';
    return;
  }

  let team = null;
  try {
    const teamSnap = await withFirestoreRetry(() => getDoc(doc(db, 'teams', currentTeamId)), 3, 800);
    team = teamSnap.exists() ? teamSnap.data() : null;
  } catch (err) {
    btn.disabled = false;
    btn.textContent = '⚽ MULAI PERTANDINGAN!';
    btn.style.background = '#28a745';
    handleFirestoreError(err, OperationType.GET, `teams/${currentTeamId}`);
    return;
  }

  if (!economyConfig) {
    economyConfig = await loadEconomyConfig();
  }
  const maxMatchesPerDay = Number(economyConfig.matchReward.maxMatchesPerDay);

  btn.textContent = '⚽ Memulai Pertandingan di Server...';

  let startRes;
  try {
    startRes = await startServerMatch({
      teamId: currentTeamId
    });
  } catch (err) {
    if (err?.code === 'INSUFFICIENT_ENERGY') {
      const curE = err?.details?.currentEnergy ?? getLatestDailyState()?.daily?.energy ?? 0;
      showLowEnergyMatchPopup(curE);
    }
    setMatchAdNotice(`⚠️ ${err.message || 'Server menolak memulai pertandingan.'}`, 'error');
    btn.disabled = false;
    btn.textContent = '⚽ MULAI PERTANDINGAN!';
    btn.style.background = '#28a745';
    return;
  }

  const serverMatch = startRes.match;
  const homeScore = Number(serverMatch.homeScore);
  const awayScore = Number(serverMatch.awayScore);
  const randomOpponent = serverMatch.opponent;
  const result = serverMatch.result;

  document.getElementById('awayTeamName').textContent = randomOpponent;

  let resultText = 'KALAH';
  let resultColor = '#ff6b6b';
  if (result === 'win') {
    resultText = 'MENANG';
    resultColor = '#28a745';
  } else if (result === 'draw') {
    resultText = 'SERI';
    resultColor = '#ffc107';
  }

  const resultDiv = document.getElementById('matchResult');
  const resultContent = document.getElementById('matchResultContent');

  resultDiv.style.display = 'block';
  resultContent.innerHTML = `
    <div style="text-align:center; margin-bottom:20px;">
      <h2 style="color:${resultColor}; font-size:32px; margin:0;">${resultText}</h2>
      <div style="font-size:48px; font-weight:bold; color:white; margin:10px 0;">
        ${homeScore} - ${awayScore}
      </div>
      <p style="color:#e2e8f0;">${escapeHtml(currentTeamName)} vs ${escapeHtml(randomOpponent)}</p>
      <p style="color:#cbd5e1;font-size:14px;">Durasi: 30 menit • ID: ${escapeHtml(serverMatch.matchId)}</p>
    </div>
  `;

  btn.textContent = '⚽ Klaim Hadiah Server...';

  let rewardResp;
  try {
    rewardResp = await claimServerMatchReward({
      result,
      opponent: randomOpponent,
      matchId: serverMatch.matchId,
      teamName: currentTeamName
    });
  } catch (err) {
    setMatchAdNotice(`⚠️ ${err.message || 'Validasi reward pertandingan gagal di server.'}`, 'error');
    btn.disabled = false;
    btn.textContent = '⚽ MULAI PERTANDINGAN!';
    btn.style.background = '#28a745';
    return;
  }

  const matchRewardAmount = Number(rewardResp.reward || getMatchReward(economyConfig, result));
  const matchScorePoints = Number(rewardResp.matchScorePoints || computeClientMatchPoints(result, homeScore, awayScore));
  const energyCost = Number(rewardResp.energyCost || serverMatch.energyCost || 0);
  applyServerWalletToDOM(rewardResp.wallet);
  refreshDailyHud().catch(() => {});

  const resultExtra = document.createElement('p');
  resultExtra.style.cssText = 'color:#fbbf24;font-size:13px;margin-top:8px;text-align:center;';
  resultExtra.textContent = `⚡ Energi terpakai: -${energyCost}% • Sisa Energi: ${Number(rewardResp.wallet?.energy ?? 0)}/${Number(rewardResp.wallet?.maxEnergy ?? 100)}% • Reward: +${matchRewardAmount.toLocaleString('id-ID')} Currency • +${matchScorePoints} Poin`;
  resultContent.appendChild(resultExtra);

  const reopenBtn = document.createElement('div');
  reopenBtn.style.cssText = 'text-align:center;margin-top:14px;';
  reopenBtn.innerHTML = `<button type="button" onclick="reopenLevelCompleteModal()" style="padding:10px 20px;background:#2563eb;color:#ffffff;border:none;border-radius:8px;font-weight:800;cursor:pointer;">🏆 Buka Leaderboard Live &amp; Bonus x2</button>`;
  resultContent.appendChild(reopenBtn);

  const serverIso = rewardResp.serverDateTime || startRes.serverDateTime;
  const serverToday = rewardResp.todayStr || startRes.todayStr;
  const serverNowMs = Number(rewardResp.serverNowMs || startRes.serverNowMs);

  try {
    const newMatchCount = Number(rewardResp.matchesToday || 1);
    const wins = (team?.wins || 0) + (result === 'win' ? 1 : 0);
    const draws = (team?.draws || 0) + (result === 'draw' ? 1 : 0);
    const losses = (team?.losses || 0) + (result === 'lose' ? 1 : 0);

    await withFirestoreRetry(() => updateDoc(doc(db, 'teams', currentTeamId), {
      last_match_at: serverIso,
      matches_played_today: newMatchCount,
      last_daily_reset: serverToday,
      wins,
      draws,
      losses,
      updated_at: serverIso
    }), 3, 800);

    await withFirestoreRetry(() => addDoc(collection(db, 'matches'), {
      home_team_id: currentTeamId,
      home_team_name: currentTeamName,
      away_team_name: randomOpponent,
      home_score: homeScore,
      away_score: awayScore,
      status: 'finished',
      match_date: serverIso,
      user_id: currentUserId,
      result: result,
      duration_minutes: 30
    }), 3, 800);

    await syncFirestoreLeaderboardScore({
      pointsDelta: matchScorePoints,
      matchId: serverMatch.matchId,
      serverNowMs
    });

    const marketUpdate = advanceMarketTurn('Selesai Match', { matchDelta: 1, economyConfig });
    const marketNote = formatTurnNotification(marketUpdate.latestEntry);
    const levelNumber = incrementCompletedLevelCount(currentUserId, rewardResp.totalMatches);

    setMatchAdNotice(
      `✅ Match ke-${newMatchCount}/${maxMatchesPerDay} selesai! +${matchRewardAmount.toLocaleString('id-ID')} Currency & +${matchScorePoints} Poin. 📈 ${marketNote}`,
      'success'
    );

    openSolokLevelCompleteModal({
      matchId: serverMatch.matchId,
      opponent: randomOpponent,
      homeScore,
      awayScore,
      result,
      resultText,
      rewardCurrency: matchRewardAmount,
      scoreEarned: matchScorePoints,
      levelNumber,
      bonusX2Claimed: false,
      currentPeriodScore: matchScorePoints,
      currentPeriodRank: 1
    });
  } catch (err) {
    console.error('Error saving match:', err);
    handleFirestoreError(err, OperationType.WRITE, `teams/${currentTeamId}/matches`);
  } finally {
    btn.disabled = false;
    btn.textContent = '⚽ MULAI PERTANDINGAN!';
    btn.style.background = '#28a745';
  }

  await loadMatchHistory();
  updateMatchBannerFromState(getLatestDailyState());
}

function reopenLevelCompleteModal() {
  if (activeLevelSummary) {
    openSolokLevelCompleteModal(activeLevelSummary);
  }
}

async function loadMatchHistory() {
  if (!currentUserId) return;

  try {
    const q = query(collection(db, 'matches'), where('user_id', '==', currentUserId));
    const snap = await withFirestoreRetry(() => getDocs(q), 3, 800);
    const matches = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => new Date(b.match_date) - new Date(a.match_date))
      .slice(0, 10);

    const list = document.getElementById('matchHistoryList');

    if (!matches || matches.length === 0) {
      list.innerHTML = '<p style="text-align:center;color:#222222;">Belum ada riwayat pertandingan. Ayo main di tab Simulasi!</p>';
      return;
    }

    list.innerHTML = matches.map(m => {
      const isWin = m.home_score > m.away_score;
      const isDraw = m.home_score === m.away_score;
      const statusColor = isWin ? '#28a745' : (isDraw ? '#ffc107' : '#ff6b6b');
      const statusText = isWin ? 'MENANG' : (isDraw ? 'SERI' : 'KALAH');
      const date = new Date(m.match_date).toLocaleDateString('id-ID');

      return `
        <div style="background:#16213e;padding:15px;border-radius:8px;border-left:5px solid ${statusColor};display:flex;justify-content:space-between;align-items:center;color:white;">
          <div>
            <div style="font-weight:bold;color:#00d4ff;">${escapeHtml(currentTeamName)} vs ${escapeHtml(m.away_team_name || 'Lawan')}</div>
            <div style="font-size:12px;color:#cbd5e1;">${date}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:20px;font-weight:bold;">${m.home_score} - ${m.away_score}</div>
            <div style="font-size:12px;color:${statusColor};font-weight:bold;">${statusText}</div>
          </div>
        </div>`;
    }).join('');
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'matches');
  }
}

document.addEventListener('DOMContentLoaded', async function() {
  try {
    economyConfig = await loadEconomyConfig();
    const user = await getCurrentUserOnce();
    if (!user) { window.location.href = 'index.html'; return; }
    currentUserId = user.uid;

    const profile = await getOrCreateProfile(user);
    const team = await getOrCreateTeam(user, profile?.club_name);

    if (team) {
      currentTeamId = team.id;
      currentTeamName = team.team_name || 'My Club';
      document.getElementById('clubName').textContent = currentTeamName;
      document.getElementById('homeTeamName').textContent = currentTeamName;
      document.getElementById('clubRank').textContent = (team.wins || 0) + 'W-' + (team.draws || 0) + 'D-' + (team.losses || 0) + 'L';
      document.getElementById('popularityText').textContent = 'Popularitas Klub: ' + (team.popularity || 0) + '%';
      document.getElementById('popularityBar').style.width = (team.popularity || 0) + '%';
      document.getElementById('moralText').textContent = 'Moral Tim: ' + (team.moral || 0) + '%';
      document.getElementById('moralBar').style.width = (team.moral || 0) + '%';
    }

    if (profile) {
      currentUsername = profile.username || (user.email ? user.email.split('@')[0] : 'Manager');
      currentReferralCode = profile.referral_code || '';
      currentAvatarUrl = getSafeUserAvatarUrl(profile, currentUsername);
      document.getElementById('userName').textContent = currentUsername;
      const navAvatar = document.getElementById('navAvatar');
      if (navAvatar) {
        navAvatar.onerror = () => { navAvatar.onerror = null; navAvatar.src = FALLBACK_AVATAR_URL; };
        navAvatar.src = currentAvatarUrl;
      }
      document.getElementById('diamondBalance').textContent = (profile.diamonds || 0).toLocaleString('id-ID');
      document.getElementById('goldBalance').textContent = (profile.gold || 0).toLocaleString('id-ID');
      document.getElementById('currencyBalance').textContent = (profile.currency || 0).toLocaleString('id-ID');
    }

    await loadMatchHistory();
    updateMatchBannerFromState(getLatestDailyState());
  } catch (error) {
    console.error('Error loading match page:', error);
  }
});

function updateMatchBannerFromState(payload) {
  const daily = payload?.daily;
  if (!daily) return;
  const eEl = document.getElementById('matchEnergyVal');
  const cEl = document.getElementById('matchCountVal');
  const btn = document.getElementById('simulateButton');
  if (eEl) {
    const e = Number(daily.energy ?? 100);
    const maxE = Number(daily.maxEnergy ?? 100);
    eEl.textContent = `${e}/${maxE}%`;
    eEl.style.color = e < Math.max(40, Number(daily.match?.minEnergyRequired || 40)) ? '#f87171' : '#4ade80';
  }
  if (cEl) {
    const played = Number(daily.match?.matchesPlayedToday || 0);
    const maxM = Number(daily.match?.maxMatchesPerDay || 1);
    cEl.textContent = `${played}/${maxM}`;
    cEl.style.color = played >= maxM ? '#fbbf24' : '#38bdf8';
    if (btn && played >= maxM) {
      btn.textContent = '✅ Match Harian Selesai (Reset 00:00 London)';
    }
  }
}

window.addEventListener('esportbos:daily-state', (e) => {
  updateMatchBannerFromState(e.detail);
});

window.handleLogout = handleLogout;
window.switchMatchTab = switchMatchTab;
window.simulateMatch = simulateMatch;
window.reopenLevelCompleteModal = reopenLevelCompleteModal;
window.switchSolokLeaderboardTab = switchSolokLeaderboardTab;
window.handleSolokContinue = handleSolokContinue;
window.handleSolokBonusX2 = handleSolokBonusX2;
window.handleSolokShare = handleSolokShare;
window.copySolokShareLink = copySolokShareLink;
