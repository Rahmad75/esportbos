import { signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  auth,
  getCurrentUserOnce,
  getOrCreateProfile,
  getOrCreateTeam,
  getSafeUserAvatarUrl
} from './firebase-config.js';
import {
  applyServerWalletToDOM,
  claimSolitaireEnergy,
  fetchMinigamesState,
  fetchSolitaireLeaderboard,
  finishSolitaireSession,
  startSolitaireSession
} from './economy-client.js';
import { refreshDailyHud } from './daily-hud.js';

const SOLITAIRE_ORIGIN = 'https://solitaire-nusantara.vercel.app';
const SOLITAIRE_IFRAME_URL = 'https://solitaire-nusantara.vercel.app/';
const SHARE_URL = 'https://esportbos.com/minigames.html';

// ─── State ───────────────────────────────────────────────────────
let currentTeamName = 'EsportBos Club';
let playerEnergy = 0;
let playerMaxEnergy = 100;
let claimsToday = 0;
let maxClaimsPerDay = 20;

let isPlaying = false;
let sessionId = null;
let sessionStartPromise = null;
let winHandledForSession = false;

let activePeriodHub = 'daily';
let activePeriodGame = 'daily';
let lastLeaderboardByScope = { hub: null, game: null };

let winFinalScore = 0;
let winFinalTimeSec = 0;
let winFinalRank = 0;
let winClaimed = false;
let winSaving = false;
let isClaimingAd = false;

// ─── Helpers ─────────────────────────────────────────────────────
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

function getViewportMeta() {
  return document.getElementById('mgViewportMeta');
}

function updateEnergyAndClaimsUI() {
  const eVal = Math.round(Number(playerEnergy || 0) * 100) / 100;
  const maxE = Math.max(10, Math.round(Number(playerMaxEnergy || 100)));
  const pct = Math.max(0, Math.min(100, (eVal / maxE) * 100));

  const hubEnergy = document.getElementById('hubEnergyText');
  const hubEnergyBar = document.getElementById('hubEnergyBar');
  const hubClaims = document.getElementById('hubClaimsText');
  const solTopEnergy = document.getElementById('solTopEnergy');
  const solClaimsMeta = document.getElementById('solClaimsMeta');
  const winFootnote = document.getElementById('solWinFootnote');

  if (hubEnergy) hubEnergy.textContent = `Energi ${eVal}/${maxE}`;
  if (hubEnergyBar) hubEnergyBar.style.width = `${pct}%`;
  if (hubClaims) hubClaims.textContent = `Klaim hari ini ${claimsToday}/${maxClaimsPerDay}`;
  if (solTopEnergy) solTopEnergy.textContent = `⚡ ${eVal}/${maxE}`;
  if (solClaimsMeta) solClaimsMeta.textContent = `Klaim hari ini ${claimsToday}/${maxClaimsPerDay}`;
  if (winFootnote) {
    winFootnote.textContent = `Klaim hari ini: ${claimsToday}/${maxClaimsPerDay} • Skor otomatis tersimpan di Leaderboard`;
  }

  const sbEnergy = document.getElementById('sidebarEnergyText');
  const sbBar = document.getElementById('sidebarEnergyBar');
  if (sbEnergy) sbEnergy.textContent = `${eVal}/${maxE}%`;
  if (sbBar) sbBar.style.width = `${pct}%`;
}

// ─── Leaderboard ─────────────────────────────────────────────────
function renderLeaderboardTable(targetId, data) {
  const container = document.getElementById(targetId);
  if (!container) return;
  if (!data) {
    container.innerHTML = '<div class="mg-lb-empty">Data peringkat belum tersedia.</div>';
    return;
  }

  const top10 = Array.isArray(data.top10) ? data.top10 : [];
  const myEntry = data.myEntry || null;

  if (top10.length === 0) {
    container.innerHTML =
      '<div class="mg-lb-empty">Belum ada skor pada periode ini. Jadilah yang pertama menang Solitaire Nusantara!</div>';
    return;
  }

  const meInTop10 = top10.some((e) => e.isMe);
  const rowsHtml = top10
    .map((entry) => {
      const medal =
        entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : `#${entry.rank}`;
      return `
        <div class="mg-lb-row ${entry.isMe ? 'is-me' : ''}">
          <span class="mg-lb-rank tabular-nums">${medal}</span>
          <span class="mg-lb-name" title="${escapeHtml(entry.teamName)}">${escapeHtml(entry.teamName)}${entry.isMe ? ' <em>(Kamu)</em>' : ''}</span>
          <span class="mg-lb-time tabular-nums">${formatTime(entry.timeSec)}</span>
          <strong class="mg-lb-score tabular-nums">${Number(entry.score || 0).toLocaleString('id-ID')}</strong>
        </div>
      `;
    })
    .join('');

  let myOutsideHtml = '';
  if (myEntry && !meInTop10) {
    myOutsideHtml = `
      <div class="mg-lb-sep">• • •</div>
      <div class="mg-lb-row is-me is-outside">
        <span class="mg-lb-rank tabular-nums">#${myEntry.rank}</span>
        <span class="mg-lb-name">${escapeHtml(myEntry.teamName)} <em>(Posisimu)</em></span>
        <span class="mg-lb-time tabular-nums">${formatTime(myEntry.timeSec)}</span>
        <strong class="mg-lb-score tabular-nums">${Number(myEntry.score || 0).toLocaleString('id-ID')}</strong>
      </div>
    `;
  } else if (!myEntry) {
    myOutsideHtml = `
      <div class="mg-lb-my-note">Posisimu: belum tercatat pada periode ini. Menangkan 1 ronde untuk masuk peringkat!</div>
    `;
  }

  container.innerHTML = `
    <div class="mg-lb-head-row">
      <span>Rank</span>
      <span>Pemain / Tim</span>
      <span>Waktu</span>
      <span style="text-align:right;">Skor</span>
    </div>
    ${rowsHtml}
    ${myOutsideHtml}
  `;
}

async function loadLeaderboard(scope, period) {
  const bodyId = scope === 'game' ? 'gameLeaderboardBody' : 'hubLeaderboardBody';
  const bodyEl = document.getElementById(bodyId);
  if (scope === 'game') activePeriodGame = period;
  else activePeriodHub = period;

  document.querySelectorAll(`.mg-lb-tab[data-lb-scope="${scope}"]`).forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-period') === period);
  });

  if (bodyEl) {
    bodyEl.innerHTML = '<div class="mg-lb-empty">Memuat peringkat...</div>';
  }
  try {
    const res = await fetchSolitaireLeaderboard(period);
    lastLeaderboardByScope[scope] = res;
    renderLeaderboardTable(bodyId, res);
  } catch (err) {
    if (bodyEl) {
      bodyEl.innerHTML = `<div class="mg-lb-empty">${escapeHtml(err?.message || 'Gagal memuat leaderboard.')}</div>`;
    }
  }
}

// ─── Share Helper ────────────────────────────────────────────────
function buildShareMessage(score, rank) {
  const s = Math.max(0, Math.round(Number(score || 0)));
  const r = rank && Number(rank) > 0 ? Number(rank) : '-';
  return `Aku menang Solitaire Nusantara di EsportBos! Skor ${s}, Rank #${r}. Main juga di esportbos.com/minigames.html`;
}

async function copyTextFallback(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to textarea fallback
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

async function triggerShare({ score, rank, feedbackElId }) {
  const text = buildShareMessage(score, rank);
  const showFeedback = (msg) => {
    const el = feedbackElId ? document.getElementById(feedbackElId) : null;
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(showFeedback._t);
    showFeedback._t = setTimeout(() => {
      el.style.display = 'none';
    }, 3200);
  };

  if (navigator.share && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: 'Solitaire Nusantara - EsportBos',
        text,
        url: SHARE_URL
      });
      showFeedback('Berhasil dibagikan!');
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  const copied = await copyTextFallback(text);
  if (copied) {
    showFeedback('Link disalin');
  } else {
    showFeedback('Gagal menyalin link. Salin manual: esportbos.com/minigames.html');
  }
}

// ─── Win Modal & Rewarded Energy Claim ───────────────────────────
function hideWinModal() {
  const modal = document.getElementById('solWinModal');
  if (modal) modal.style.display = 'none';
}

function setWinMessage(msg, type = '') {
  const el = document.getElementById('solWinMessage');
  if (!el) return;
  if (!msg) {
    el.style.display = 'none';
    el.textContent = '';
    el.className = 'sol-win-msg';
    return;
  }
  el.textContent = msg;
  el.className = 'sol-win-msg' + (type ? ` is-${type}` : '');
  el.style.display = 'block';
}

function refreshClaimButtonState() {
  const claimBtn = document.getElementById('btnWinClaimEnergy');
  if (!claimBtn || isClaimingAd || winSaving) return;

  if (winClaimed) {
    claimBtn.disabled = true;
    claimBtn.textContent = '✓ +1 Energi Diklaim';
  } else if (claimsToday >= maxClaimsPerDay) {
    claimBtn.disabled = true;
    claimBtn.textContent = `Batas ${maxClaimsPerDay}/${maxClaimsPerDay} Tercapai`;
  } else if (playerEnergy >= playerMaxEnergy) {
    claimBtn.disabled = true;
    claimBtn.textContent = 'Energi Sudah Penuh';
  } else if (!sessionId) {
    claimBtn.disabled = true;
    claimBtn.textContent = 'Sesi Belum Tersedia';
  } else {
    claimBtn.disabled = false;
    claimBtn.textContent = '⚡ Klaim +1 Energi';
  }
}

async function handleVictory(score, timeSeconds) {
  winFinalScore = score;
  winFinalTimeSec = timeSeconds;
  winFinalRank = 0;
  winClaimed = false;
  winSaving = true;

  const modal = document.getElementById('solWinModal');
  const scoreEl = document.getElementById('solWinScore');
  const timeEl = document.getElementById('solWinTime');
  const rankEl = document.getElementById('solWinRank');
  const claimBtn = document.getElementById('btnWinClaimEnergy');

  if (scoreEl) scoreEl.textContent = String(winFinalScore);
  if (timeEl) timeEl.textContent = formatTime(winFinalTimeSec);
  if (rankEl) rankEl.textContent = '...';
  if (claimBtn) {
    claimBtn.disabled = true;
    claimBtn.textContent = 'Menyimpan skor...';
  }
  setWinMessage('', '');
  updateEnergyAndClaimsUI();
  if (modal) modal.style.display = 'flex';

  try {
    if (sessionStartPromise) await sessionStartPromise;
    if (!sessionId) {
      throw new Error('Sesi server belum siap. Skor lokal tetap tercatat.');
    }
    const res = await finishSolitaireSession({
      sessionId,
      score,
      timeSeconds,
      teamName: currentTeamName
    });
    winFinalScore = Number(res.savedScore ?? winFinalScore);
    winFinalTimeSec = Number(res.elapsedSec ?? winFinalTimeSec);
    winClaimed = Boolean(res.energyClaimed);
    if (typeof res.energy === 'number') playerEnergy = res.energy;
    if (typeof res.maxEnergy === 'number') playerMaxEnergy = res.maxEnergy;
    if (typeof res.claimsToday === 'number') claimsToday = res.claimsToday;
    if (typeof res.maxClaimsPerDay === 'number') maxClaimsPerDay = res.maxClaimsPerDay;
    if (res.leaderboard) {
      lastLeaderboardByScope.game = res.leaderboard;
      lastLeaderboardByScope.hub = res.leaderboard;
      winFinalRank = Number(res.leaderboard.myRank || 0);
      if (activePeriodGame === 'daily') {
        renderLeaderboardTable('gameLeaderboardBody', res.leaderboard);
      }
      if (activePeriodHub === 'daily') {
        renderLeaderboardTable('hubLeaderboardBody', res.leaderboard);
      }
    }
    if (scoreEl) scoreEl.textContent = String(winFinalScore);
    if (timeEl) timeEl.textContent = formatTime(winFinalTimeSec);
    if (rankEl) rankEl.textContent = winFinalRank > 0 ? `#${winFinalRank}` : '#-';
    updateEnergyAndClaimsUI();
  } catch (err) {
    if (rankEl) rankEl.textContent = '#-';
    setWinMessage(err?.message || 'Gagal menyimpan skor ke server.', 'error');
  } finally {
    winSaving = false;
    refreshClaimButtonState();
  }
}

async function handleWinClaimEnergy() {
  if (isClaimingAd || winClaimed || winSaving || !sessionId) return;
  const claimBtn = document.getElementById('btnWinClaimEnergy');
  isClaimingAd = true;
  if (claimBtn) {
    claimBtn.disabled = true;
    claimBtn.textContent = 'Memuat iklan...';
  }
  setWinMessage('', '');

  let adCompleted = false;
  try {
    if (typeof window.showPlaygamaRewarded === 'function') {
      const result = await window.showPlaygamaRewarded();
      adCompleted = result === true;
    } else {
      console.log('[PlaygamaAd] showPlaygamaRewarded not found');
      adCompleted = false;
    }
  } catch (err) {
    console.log('[PlaygamaAd] claim error:', err?.message || err);
    adCompleted = false;
  }

  if (!adCompleted) {
    isClaimingAd = false;
    setWinMessage('Iklan belum tersedia, coba lagi nanti', 'warn');
    refreshClaimButtonState();
    return;
  }

  try {
    const res = await claimSolitaireEnergy({
      sessionId,
      adCompleted: true
    });
    winClaimed = true;
    if (typeof res.energy === 'number') playerEnergy = res.energy;
    if (typeof res.maxEnergy === 'number') playerMaxEnergy = res.maxEnergy;
    if (typeof res.claimsToday === 'number') claimsToday = res.claimsToday;
    if (typeof res.maxClaimsPerDay === 'number') maxClaimsPerDay = res.maxClaimsPerDay;
    if (res.wallet) applyServerWalletToDOM(res.wallet);
    updateEnergyAndClaimsUI();
    setWinMessage(`Selamat! +${res.energyAdded ?? 1} Energi ditambahkan (${playerEnergy}/${playerMaxEnergy}).`, 'success');
    refreshDailyHud().catch(() => {});
  } catch (err) {
    setWinMessage(err?.message || 'Gagal mengklaim energi.', 'error');
  } finally {
    isClaimingAd = false;
    refreshClaimButtonState();
  }
}

// ─── Iframe Lifecycle & Strict postMessage Listener ──────────────
function beginNewSession() {
  winHandledForSession = false;
  winClaimed = false;
  winSaving = false;
  isClaimingAd = false;
  sessionId = null;

  sessionStartPromise = startSolitaireSession()
    .then((res) => {
      sessionId = res.sessionId || null;
      if (typeof res.energy === 'number') playerEnergy = res.energy;
      if (typeof res.maxEnergy === 'number') playerMaxEnergy = res.maxEnergy;
      if (typeof res.claimsToday === 'number') claimsToday = res.claimsToday;
      if (typeof res.maxClaimsPerDay === 'number') maxClaimsPerDay = res.maxClaimsPerDay;
      updateEnergyAndClaimsUI();
    })
    .catch((err) => {
      console.warn('[MiniGames] Start session warning:', err?.message || err);
    });
}

function reloadSolitaireGame() {
  hideWinModal();
  setWinMessage('', '');
  beginNewSession();
  const iframe = document.getElementById('solitaireIframe');
  if (iframe) {
    iframe.src = `${SOLITAIRE_IFRAME_URL}?t=${Date.now()}`;
  }
}

function handleIframeMessage(event) {
  // Strictly accept messages ONLY from https://solitaire-nusantara.vercel.app
  if (event.origin !== SOLITAIRE_ORIGIN) return;

  const iframe = document.getElementById('solitaireIframe');
  if (!iframe || !iframe.contentWindow || event.source !== iframe.contentWindow) return;

  const data = event.data;
  if (!data || typeof data !== 'object' || data.type !== 'SOLITAIRE_WIN') return;

  if (!isPlaying || winHandledForSession) return;

  const rawScore = Number(data.score);
  const rawTime = Number(data.timeSeconds);
  if (!Number.isFinite(rawScore) || !Number.isFinite(rawTime)) return;

  const score = Math.max(0, Math.min(50000, Math.round(rawScore)));
  const timeSeconds = Math.max(1, Math.min(86400, Math.round(rawTime)));

  winHandledForSession = true;
  handleVictory(score, timeSeconds);
}

function enterPlayMode() {
  const overlay = document.getElementById('solitaireGameOverlay');
  if (!overlay) return;
  const vp = getViewportMeta();
  if (vp) vp.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1');
  document.body.classList.add('minigame-playing');
  overlay.style.display = 'flex';
  overlay.setAttribute('aria-hidden', 'false');
  isPlaying = true;
  window.scrollTo({ top: 0, behavior: 'auto' });

  reloadSolitaireGame();
  loadLeaderboard('game', activePeriodGame);
}

function exitPlayMode() {
  isPlaying = false;
  hideWinModal();
  const iframe = document.getElementById('solitaireIframe');
  if (iframe) {
    iframe.src = 'about:blank';
  }
  const overlay = document.getElementById('solitaireGameOverlay');
  if (overlay) {
    overlay.style.display = 'none';
    overlay.setAttribute('aria-hidden', 'true');
  }
  document.body.classList.remove('minigame-playing');
  const vp = getViewportMeta();
  if (vp) vp.setAttribute('content', 'width=1200');
  updateEnergyAndClaimsUI();
  loadLeaderboard('hub', activePeriodHub);
}

// ─── Bootstrap ───────────────────────────────────────────────────
function bindEvents() {
  window.addEventListener('message', handleIframeMessage);

  document.getElementById('btnPlaySolitaire')?.addEventListener('click', enterPlayMode);
  document.getElementById('btnOpenHubLeaderboard')?.addEventListener('click', () => {
    document.getElementById('hubLeaderboardSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.getElementById('btnSolBack')?.addEventListener('click', exitPlayMode);

  document.getElementById('btnJumpGameLeaderboard')?.addEventListener('click', () => {
    document.getElementById('gameLeaderboardSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  document.getElementById('btnWinClaimEnergy')?.addEventListener('click', handleWinClaimEnergy);
  document.getElementById('btnWinPlayAgain')?.addEventListener('click', reloadSolitaireGame);
  document.getElementById('btnWinShare')?.addEventListener('click', () => {
    triggerShare({
      score: winFinalScore,
      rank: winFinalRank,
      feedbackElId: 'gameShareFeedback'
    });
  });

  document.getElementById('btnShareHubLeaderboard')?.addEventListener('click', () => {
    const me = lastLeaderboardByScope.hub?.myEntry;
    triggerShare({
      score: me?.score || 0,
      rank: me?.rank || 0,
      feedbackElId: 'hubShareFeedback'
    });
  });

  document.getElementById('btnShareGameLeaderboard')?.addEventListener('click', () => {
    const me = lastLeaderboardByScope.game?.myEntry;
    triggerShare({
      score: me?.score || 0,
      rank: me?.rank || 0,
      feedbackElId: 'gameShareFeedback'
    });
  });

  document.querySelectorAll('.mg-lb-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const scope = btn.getAttribute('data-lb-scope') || 'hub';
      const period = btn.getAttribute('data-period') || 'daily';
      loadLeaderboard(scope, period);
    });
  });
}

async function syncMinigameStatus() {
  try {
    const state = await fetchMinigamesState();
    if (typeof state.energy === 'number') playerEnergy = state.energy;
    if (typeof state.maxEnergy === 'number') playerMaxEnergy = state.maxEnergy;
    if (typeof state.claimsToday === 'number') claimsToday = state.claimsToday;
    if (typeof state.maxClaimsPerDay === 'number') maxClaimsPerDay = state.maxClaimsPerDay;
    updateEnergyAndClaimsUI();
  } catch (err) {
    console.warn('[MiniGames] State sync warning:', err?.message || err);
  }
}

window.handleLogout = function handleLogout() {
  signOut(auth).then(() => {
    window.location.href = 'index.html';
  });
};

window.addEventListener('esportbos:daily-state', (ev) => {
  const daily = ev?.detail?.daily;
  if (!daily) return;
  if (typeof daily.energy === 'number') playerEnergy = daily.energy;
  if (typeof daily.maxEnergy === 'number') playerMaxEnergy = daily.maxEnergy;
  updateEnergyAndClaimsUI();
});

document.addEventListener('DOMContentLoaded', async () => {
  bindEvents();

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

    if (profile) {
      const username = profile.username || user.email?.split('@')[0] || 'Manager';
      const userNameEl = document.getElementById('userName');
      if (userNameEl) userNameEl.textContent = username;
      const navAvatar = document.getElementById('navAvatar');
      if (navAvatar) navAvatar.src = getSafeUserAvatarUrl(profile.avatar_url);
      if (profile.club_name) currentTeamName = profile.club_name;
    }
    if (team) {
      currentTeamName = team.name || currentTeamName;
      const clubEl = document.getElementById('clubName');
      const rankEl = document.getElementById('clubRank');
      const popText = document.getElementById('popularityText');
      const popBar = document.getElementById('popularityBar');
      const moralText = document.getElementById('moralText');
      const moralBar = document.getElementById('moralBar');
      if (clubEl) clubEl.textContent = team.name || 'My Club';
      if (rankEl) rankEl.textContent = team.division || '-';
      if (popText) popText.textContent = `Popularitas Klub: ${team.popularity ?? 0}%`;
      if (popBar) popBar.style.width = `${Math.max(0, Math.min(100, team.popularity ?? 0))}%`;
      if (moralText) moralText.textContent = `Moral Tim: ${team.morale ?? 0}%`;
      if (moralBar) moralBar.style.width = `${Math.max(0, Math.min(100, team.morale ?? 0))}%`;
    }

    await Promise.all([syncMinigameStatus(), loadLeaderboard('hub', 'daily')]);
  } catch (err) {
    console.error('[MiniGames] Init error:', err);
  }
});
