import {
  getCurrentUserOnce,
  getOrCreateProfile,
  getOrCreateTeam
} from './firebase-config.js';
import {
  claimSolitaireEnergy,
  claimSolitaireWin,
  createSolitaireSession,
  fetchSolitaireLeaderboard
} from './economy-client.js?v=20261229e';

const SOLITAIRE_URL = 'https://solitaire-nusantara.vercel.app/';
const ALLOWED_SOLITAIRE_ORIGINS = [
  'https://solitaire-nusantara.vercel.app',
  'https://eighth-thought-94cnq.firebaseapp.com'
];
const SHARE_URL = 'https://esportbos.com/minigames.html';

let currentTeamName = 'EsportBos Club';
let playerEnergy = 0;
let playerMaxEnergy = 100;
let isAdminUser = false;

let sessionId = null;
let sessionPromise = null;
let winHandledForSession = false;
let winSaving = false;
let winClaimed = false;
let isWatchingAd = false;
let isProcessingRescueAd = false;

let lastScore = 0;
let lastRank = 0;
let rescueToastTimer = null;
let signalBannerTimer = null;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec || 0)));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function updateEnergyBadge() {
  const el = document.getElementById('mgpEnergyText');
  if (!el) return;
  const raw = typeof playerEnergy === 'number' && Number.isFinite(playerEnergy) ? playerEnergy : 0;
  const eVal = Math.max(0, Math.round(raw * 100) / 100);
  el.textContent = `⚡ ${eVal}%`;
}

function syncAdminTestButton() {
  const ids = ['btnMgpTestWin', 'btnMgpTestRescue'];
  ids.forEach((id) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    if (isAdminUser) {
      btn.hidden = false;
      btn.style.display = 'inline-flex';
    } else {
      btn.hidden = true;
      btn.style.display = 'none';
    }
  });
}

function showSignalBanner(text, kind = 'ok') {
  const el = document.getElementById('mgpSignalBar');
  if (!el) return;
  el.textContent = text;
  el.className = `mgp-signal-bar is-open is-${kind}`;
  clearTimeout(signalBannerTimer);
  signalBannerTimer = setTimeout(() => {
    el.className = 'mgp-signal-bar';
  }, 10000);
}

function showRescueToast(text) {
  const el = document.getElementById('mgpRescueToast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('is-open');
  clearTimeout(rescueToastTimer);
  rescueToastTimer = setTimeout(() => {
    el.classList.remove('is-open');
  }, 3600);
}

function setWinMsg(text, type = '') {
  const el = document.getElementById('mgpWinMsg');
  if (!el) return;
  if (!text) {
    el.textContent = '';
    el.className = 'mgp-win-msg';
    return;
  }
  el.textContent = text;
  el.className = `mgp-win-msg is-${type || 'info'}`;
}

function renderDailyLeaderboard(data) {
  const listEl = document.getElementById('mgpWinLbList');
  const rankTagEl = document.getElementById('mgpWinRankTag');
  if (!listEl) return;

  const topRows = Array.isArray(data?.top10) ? data.top10.slice(0, 5) : [];
  const myEntry = data?.myEntry || null;
  const myRank = Number(data?.myRank || myEntry?.rank || 0);
  if (myRank > 0) lastRank = myRank;
  if (rankTagEl) {
    rankTagEl.textContent = myRank > 0 ? `Posisimu #${myRank}` : '';
  }

  if (topRows.length === 0 && !myEntry) {
    listEl.innerHTML = '<div class="mgp-lb-empty">Belum ada skor hari ini. Jadilah yang pertama!</div>';
    return;
  }

  const meInTop = topRows.some((e) => e.isMe);
  const rowsHtml = topRows
    .map((entry) => {
      const medal =
        entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : `#${entry.rank}`;
      return `
        <div class="mgp-lb-row ${entry.isMe ? 'is-me' : ''}">
          <span class="mgp-lb-rank">${medal}</span>
          <span class="mgp-lb-name" title="${escapeHtml(entry.teamName)}">${escapeHtml(entry.teamName)}${entry.isMe ? ' (Kamu)' : ''}</span>
          <span class="mgp-lb-time">${formatTime(entry.timeSec)}</span>
          <span class="mgp-lb-score">${Number(entry.score || 0).toLocaleString('id-ID')}</span>
        </div>
      `;
    })
    .join('');

  let myOutsideHtml = '';
  if (myEntry && !meInTop) {
    myOutsideHtml = `
      <div class="mgp-lb-sep">• • •</div>
      <div class="mgp-lb-row is-me">
        <span class="mgp-lb-rank">#${myEntry.rank}</span>
        <span class="mgp-lb-name" title="${escapeHtml(myEntry.teamName)}">${escapeHtml(myEntry.teamName)} (Kamu)</span>
        <span class="mgp-lb-time">${formatTime(myEntry.timeSec)}</span>
        <span class="mgp-lb-score">${Number(myEntry.score || 0).toLocaleString('id-ID')}</span>
      </div>
    `;
  }

  listEl.innerHTML = rowsHtml + myOutsideHtml;
}

function syncAdButtonState(retryMode = false) {
  const btn = document.getElementById('btnMgpWatchAd');
  if (!btn) return;

  if (winClaimed) {
    btn.disabled = true;
    btn.textContent = '✓ +2% Energi Diklaim';
  } else if (isWatchingAd) {
    btn.disabled = true;
    btn.textContent = 'Memuat iklan...';
  } else if (winSaving) {
    btn.disabled = true;
    btn.textContent = 'Menyimpan skor...';
  } else if (playerEnergy >= playerMaxEnergy) {
    btn.disabled = true;
    btn.textContent = 'Energi Sudah Penuh (100%)';
  } else if (!sessionId) {
    btn.disabled = true;
    btn.textContent = 'Sesi Belum Tersedia';
  } else {
    btn.disabled = false;
    btn.textContent = retryMode ? 'Coba Lagi' : 'Tonton Iklan +2% Energi';
  }
}

function showWinModal() {
  document.getElementById('mgpWinModal')?.classList.add('is-open');
}

function hideWinModal() {
  document.getElementById('mgpWinModal')?.classList.remove('is-open');
  setWinMsg('');
}

function startNewSession() {
  winHandledForSession = false;
  winSaving = false;
  winClaimed = false;
  isWatchingAd = false;
  sessionId = null;
  sessionPromise = createSolitaireSession()
    .then((res) => {
      sessionId = res?.sessionId || null;
      if (typeof res?.energy === 'number' && Number.isFinite(res.energy)) playerEnergy = res.energy;
      if (typeof res?.maxEnergy === 'number' && Number.isFinite(res.maxEnergy)) playerMaxEnergy = res.maxEnergy;
      isAdminUser = res?.isAdmin === true;
      updateEnergyBadge();
      syncAdminTestButton();
    })
    .catch((err) => {
      console.warn('[SolitairePlay] Gagal membuat sesi:', err?.message || err);
      updateEnergyBadge();
      syncAdminTestButton();
    });
  return sessionPromise;
}

function reloadIframeGame() {
  hideWinModal();
  startNewSession();
  const iframe = document.getElementById('solitaireFrame');
  if (!iframe) return;
  iframe.src = 'about:blank';
  requestAnimationFrame(() => {
    iframe.src = SOLITAIRE_URL;
  });
}

async function copyTextFallback(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

async function handleShare() {
  const rankText = lastRank > 0 ? `#${lastRank}` : '-';
  const text = `Aku menang Solitaire Nusantara di EsportBos! Skor ${lastScore}, Rank ${rankText}. Main juga di esportbos.com/minigames.html`;
  if (navigator.share && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: 'Solitaire Nusantara - EsportBos',
        text,
        url: SHARE_URL
      });
      setWinMsg('Berhasil dibagikan!', 'success');
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  const ok = await copyTextFallback(text);
  setWinMsg(ok ? 'Link disalin' : 'Salin manual: esportbos.com/minigames.html', ok ? 'success' : 'warn');
}

async function handleRescueRequest(kind, targetOrigin = 'https://solitaire-nusantara.vercel.app') {
  if (isProcessingRescueAd) return;
  isProcessingRescueAd = true;

  let rewarded = false;
  try {
    if (typeof window.showPlaygamaRewarded === 'function') {
      const result = await window.showPlaygamaRewarded();
      rewarded = result === true;
    } else {
      rewarded = false;
    }
  } catch {
    rewarded = false;
  } finally {
    isProcessingRescueAd = false;
  }

  if (rewarded) {
    const iframe = document.getElementById('solitaireFrame');
    const safeTargetOrigin = ALLOWED_SOLITAIRE_ORIGINS.includes(targetOrigin)
      ? targetOrigin
      : 'https://solitaire-nusantara.vercel.app';
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.postMessage(
        { type: 'SOLITAIRE_RESCUE_GRANTED', kind },
        safeTargetOrigin
      );
      showSignalBanner(`Sinyal dikirim: SOLITAIRE_RESCUE_GRANTED -> ${safeTargetOrigin} (kind: ${String(kind || '-')})`, 'ok');
    }
  } else {
    showRescueToast('Iklan belum tersedia');
    showSignalBanner('Iklan belum tersedia', 'reject');
  }
}

async function loadDailyLeaderboardFallback() {
  try {
    const lb = await fetchSolitaireLeaderboard('daily');
    renderDailyLeaderboard(lb);
  } catch {
    const listEl = document.getElementById('mgpWinLbList');
    if (listEl) {
      listEl.innerHTML = '<div class="mgp-lb-empty">Belum ada skor hari ini. Jadilah yang pertama!</div>';
    }
  }
}

async function handleSolitaireVictory(score, timeSeconds) {
  lastScore = score;
  lastRank = 0;
  winClaimed = false;
  winSaving = true;
  isWatchingAd = false;

  const titleEl = document.getElementById('mgpWinTitle');
  const scoreEl = document.getElementById('mgpWinScore');
  const timeEl = document.getElementById('mgpWinTime');
  const energyLabelEl = document.getElementById('mgpWinEnergyLabel');
  const energyEl = document.getElementById('mgpWinEnergy');
  const metaEl = document.getElementById('mgpWinMeta');
  const lbListEl = document.getElementById('mgpWinLbList');
  const rankTagEl = document.getElementById('mgpWinRankTag');

  if (titleEl) titleEl.textContent = 'Menang! Tonton Iklan untuk +2% Energi';
  if (scoreEl) scoreEl.textContent = score.toLocaleString('id-ID');
  if (timeEl) timeEl.textContent = formatTime(timeSeconds);
  if (energyLabelEl) energyLabelEl.textContent = 'Hadiah';
  if (energyEl) {
    energyEl.textContent = '+2%';
    energyEl.className = 'mgp-stat-val is-energy';
  }
  if (lbListEl) lbListEl.innerHTML = '<div class="mgp-lb-empty">Memuat peringkat...</div>';
  if (rankTagEl) rankTagEl.textContent = '';
  if (metaEl) metaEl.textContent = 'Menyimpan skor ke Leaderboard...';
  setWinMsg('');
  syncAdButtonState(false);
  showWinModal();

  try {
    if (sessionPromise) {
      await sessionPromise;
    }
    if (!sessionId) {
      throw new Error('Sesi main belum siap. Muat ulang halaman lalu coba lagi.');
    }

    // Catat skor ke Leaderboard & simpan sebagai klaim tertunda (TANPA menambah energi).
    const res = await claimSolitaireWin({
      sessionId,
      score,
      timeSeconds,
      teamName: currentTeamName
    });

    const savedScore = Number(res?.savedScore ?? score);
    const elapsedSec = Number(res?.elapsedSec ?? timeSeconds);
    lastScore = savedScore;
    lastRank = Number(res?.leaderboard?.myRank || 0);

    if (typeof res?.energy === 'number' && Number.isFinite(res.energy)) playerEnergy = res.energy;
    if (typeof res?.maxEnergy === 'number' && Number.isFinite(res.maxEnergy)) playerMaxEnergy = res.maxEnergy;
    updateEnergyBadge();

    if (scoreEl) scoreEl.textContent = savedScore.toLocaleString('id-ID');
    if (timeEl) timeEl.textContent = formatTime(elapsedSec);
    if (metaEl) {
      metaEl.textContent = `Energi saat ini: ${playerEnergy}%/${playerMaxEnergy}% • Tonton iklan untuk klaim`;
    }

    if (res?.leaderboard) {
      renderDailyLeaderboard(res.leaderboard);
    } else {
      await loadDailyLeaderboardFallback();
    }
  } catch (err) {
    const code = err?.code || '';
    if (code === 'SESSION_ALREADY_CLAIMED') {
      winClaimed = true;
      if (metaEl) metaEl.textContent = `Energi saat ini: ${playerEnergy}%/${playerMaxEnergy}%`;
      setWinMsg('Kemenangan untuk sesi ini sudah pernah diklaim.', 'warn');
    } else {
      if (metaEl) metaEl.textContent = `Energi saat ini: ${playerEnergy}%/${playerMaxEnergy}%`;
      setWinMsg(err?.message || 'Gagal mencatat kemenangan. Coba Main Lagi.', 'warn');
    }
    await loadDailyLeaderboardFallback();
  } finally {
    winSaving = false;
    syncAdButtonState(false);
  }
}

async function handleWatchAdAndClaim() {
  if (isWatchingAd || winClaimed || winSaving || !sessionId) return;
  if (playerEnergy >= playerMaxEnergy) {
    setWinMsg('Energi kamu sudah penuh (100%).', 'warn');
    syncAdButtonState(false);
    return;
  }

  isWatchingAd = true;
  setWinMsg('');
  syncAdButtonState(false);

  let rewarded = false;
  try {
    if (typeof window.showPlaygamaRewarded === 'function') {
      const result = await window.showPlaygamaRewarded();
      rewarded = result === true;
    } else {
      rewarded = false;
    }
  } catch {
    rewarded = false;
  }

  if (!rewarded) {
    isWatchingAd = false;
    setWinMsg('Iklan belum tersedia, coba lagi', 'warn');
    syncAdButtonState(true);
    return;
  }

  try {
    const res = await claimSolitaireEnergy({
      sessionId,
      adCompleted: true
    });
    winClaimed = true;
    const added = Number(res?.energyAdded ?? 2);
    if (typeof res?.energy === 'number' && Number.isFinite(res.energy)) playerEnergy = res.energy;
    if (typeof res?.maxEnergy === 'number' && Number.isFinite(res.maxEnergy)) playerMaxEnergy = res.maxEnergy;
    updateEnergyBadge();

    const titleEl = document.getElementById('mgpWinTitle');
    const energyLabelEl = document.getElementById('mgpWinEnergyLabel');
    const energyEl = document.getElementById('mgpWinEnergy');
    const metaEl = document.getElementById('mgpWinMeta');

    if (titleEl) titleEl.textContent = 'Menang!';
    if (energyLabelEl) energyLabelEl.textContent = 'Diterima';
    if (energyEl) {
      energyEl.textContent = `+${added}%`;
      energyEl.className = 'mgp-stat-val is-claimed';
    }
    if (metaEl) {
      metaEl.textContent = `Energi terbaru: ${playerEnergy}%/${playerMaxEnergy}%`;
    }
    setWinMsg(`Selamat! +${added}% Energi berhasil ditambahkan.`, 'success');
  } catch (err) {
    if (err?.code === 'SESSION_ALREADY_CLAIMED') {
      winClaimed = true;
      setWinMsg('Hadiah energi untuk sesi ini sudah pernah diklaim.', 'warn');
    } else {
      setWinMsg(err?.message || 'Gagal mengklaim energi, coba lagi.', 'warn');
    }
  } finally {
    isWatchingAd = false;
    syncAdButtonState(false);
  }
}

function triggerSolitaireWinSignal(rawScore, rawTime) {
  if (winHandledForSession) {
    showSignalBanner('Sinyal masuk: SOLITAIRE_WIN (sudah diproses di sesi ini)', 'ok');
    return;
  }
  if (!Number.isFinite(rawScore) || !Number.isFinite(rawTime)) {
    showSignalBanner(`Sinyal ditolak: score/timeSeconds tidak valid (${String(rawScore)}, ${String(rawTime)})`, 'reject');
    return;
  }

  const score = Math.max(0, Math.min(50000, Math.round(rawScore)));
  const timeSeconds = Math.max(1, Math.min(86400, Math.round(rawTime)));

  winHandledForSession = true;
  handleSolitaireVictory(score, timeSeconds);
}

function onIframeMessage(event) {
  const data = event.data;
  const msgType = data && typeof data === 'object' && 'type' in data ? String(data.type) : '';

  if (!ALLOWED_SOLITAIRE_ORIGINS.includes(event.origin)) {
    if (event.source === window) return;
    const typeInfo = msgType ? ` [type: ${msgType}]` : '';
    showSignalBanner(
      `Sinyal ditolak: origin tidak cocok (${event.origin || 'kosong'})${typeInfo}`,
      'reject'
    );
    return;
  }

  const iframe = document.getElementById('solitaireFrame');
  if (!iframe || !iframe.contentWindow || event.source !== iframe.contentWindow) {
    const typeInfo = msgType ? ` [type: ${msgType}]` : '';
    showSignalBanner(
      `Sinyal ditolak: sumber bukan iframe Solitaire (${event.origin})${typeInfo}`,
      'reject'
    );
    return;
  }

  if (!data || typeof data !== 'object' || !msgType) {
    showSignalBanner('Sinyal ditolak: format pesan tidak memiliki type', 'reject');
    return;
  }

  if (msgType === 'SOLITAIRE_RESCUE') {
    showSignalBanner(`Sinyal masuk: ${msgType} (${event.origin})`, 'ok');
    handleRescueRequest(data.kind, event.origin);
    return;
  }

  if (msgType === 'SOLITAIRE_WIN') {
    showSignalBanner(`Sinyal masuk: ${msgType} (${event.origin})`, 'ok');
    triggerSolitaireWinSignal(Number(data.score), Number(data.timeSeconds));
    return;
  }

  showSignalBanner(`Sinyal ditolak: type tidak cocok (${msgType})`, 'reject');
}

document.addEventListener('DOMContentLoaded', async () => {
  updateEnergyBadge();
  syncAdminTestButton();
  window.addEventListener('message', onIframeMessage);
  document.getElementById('btnMgpWatchAd')?.addEventListener('click', handleWatchAdAndClaim);
  document.getElementById('btnMgpPlayAgain')?.addEventListener('click', reloadIframeGame);
  document.getElementById('btnMgpShare')?.addEventListener('click', handleShare);
  document.getElementById('btnMgpTestWin')?.addEventListener('click', () => {
    if (!isAdminUser) return;
    showSignalBanner('Sinyal masuk: SOLITAIRE_WIN (tes admin)', 'ok');
    triggerSolitaireWinSignal(7203, 106);
  });
  document.getElementById('btnMgpTestRescue')?.addEventListener('click', () => {
    if (!isAdminUser) return;
    showSignalBanner('Sinyal masuk: SOLITAIRE_RESCUE (tes admin: reshuffle)', 'ok');
    handleRescueRequest('reshuffle');
  });

  try {
    const user = await getCurrentUserOnce();
    if (!user) {
      window.location.href = 'index.html';
      return;
    }

    const [profile, team] = await Promise.all([
      getOrCreateProfile(user).catch(() => null),
      getOrCreateTeam(user).catch(() => null)
    ]);

    if (profile?.club_name) currentTeamName = profile.club_name;
    if (team?.team_name || team?.name) currentTeamName = team.team_name || team.name;

    await startNewSession();
  } catch (err) {
    console.error('[SolitairePlay] Init error:', err);
  }
});
