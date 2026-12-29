import {
  getCurrentUserOnce,
  getOrCreateProfile,
  getOrCreateTeam
} from './firebase-config.js';
import {
  claimSolitaireEnergy,
  fetchMiniGameLeaderboard,
  fetchMinigamesState,
  finishSolitaireSession,
  startSolitaireSession
} from './economy-client.js?v=20261229';

const GAME_CONFIGS = {
  solitaire: {
    id: 'solitaire',
    name: 'Solitaire Nusantara',
    url: 'https://solitaire-nusantara.vercel.app/',
    origin: 'https://solitaire-nusantara.vercel.app',
    winType: 'SOLITAIRE_WIN'
  }
};

const SHARE_URL = 'https://esportbos.com/minigames.html';

const params = new URLSearchParams(window.location.search);
const requestedGame = String(params.get('game') || 'solitaire').trim().toLowerCase();
const activeGame = GAME_CONFIGS[requestedGame] || GAME_CONFIGS.solitaire;

let currentTeamName = 'EsportBos Club';
let playerEnergy = 0;
let playerMaxEnergy = 100;

let sessionId = null;
let sessionStartPromise = null;
let winHandledForSession = false;

let winFinalScore = 0;
let winFinalTimeSec = 0;
let winFinalRank = 0;
let winClaimed = false;
let winSaving = false;
let isClaimingAd = false;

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

function renderLeaderboardTable(targetId, data, maxRows = 5) {
  const container = document.getElementById(targetId);
  if (!container) return;
  const topRows = Array.isArray(data?.top10) ? data.top10.slice(0, maxRows) : [];
  if (topRows.length === 0) {
    container.innerHTML = '<div class="mg-lb-empty">Belum ada skor. Jadilah yang pertama!</div>';
    return;
  }

  const meInTop = topRows.some((e) => e.isMe);
  const rowsHtml = topRows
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

  const myEntry = data?.myEntry || null;
  let myOutsideHtml = '';
  if (myEntry && !meInTop) {
    myOutsideHtml = `
      <div class="mg-lb-sep">• • •</div>
      <div class="mg-lb-row is-me is-outside">
        <span class="mg-lb-rank tabular-nums">#${myEntry.rank}</span>
        <span class="mg-lb-name">${escapeHtml(myEntry.teamName)} <em>(Posisimu)</em></span>
        <span class="mg-lb-time tabular-nums">${formatTime(myEntry.timeSec)}</span>
        <strong class="mg-lb-score tabular-nums">${Number(myEntry.score || 0).toLocaleString('id-ID')}</strong>
      </div>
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

function hideWinModal() {
  const modal = document.getElementById('solWinModal');
  if (modal) modal.style.display = 'none';
}

function refreshClaimButtonState() {
  const claimBtn = document.getElementById('btnWinClaimEnergy');
  if (!claimBtn || isClaimingAd || winSaving) return;
  if (winClaimed) {
    claimBtn.disabled = true;
    claimBtn.textContent = '✓ +2% Energi Diklaim';
  } else if (playerEnergy >= playerMaxEnergy) {
    claimBtn.disabled = true;
    claimBtn.textContent = 'Energi Sudah Penuh (100%)';
  } else if (!sessionId) {
    claimBtn.disabled = true;
    claimBtn.textContent = 'Sesi Belum Tersedia';
  } else {
    claimBtn.disabled = false;
    claimBtn.textContent = '⚡ Klaim +2% Energi';
  }
}

function updateFootnote() {
  const el = document.getElementById('solWinFootnote');
  if (el) {
    const maxE = Math.max(10, Math.round(Number(playerMaxEnergy || 100)));
    el.textContent = `Skor otomatis tersimpan di Leaderboard • Energi maks ${maxE}%`;
  }
}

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
      updateFootnote();
    })
    .catch((err) => {
      console.warn('[MiniGamesPlay] Start session warning:', err?.message || err);
    });
}

function reloadActiveGame() {
  hideWinModal();
  setWinMessage('', '');
  beginNewSession();
  const iframe = document.getElementById('solitaireIframe');
  if (iframe) {
    iframe.src = 'about:blank';
    requestAnimationFrame(() => {
      iframe.src = activeGame.url;
    });
  }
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
  const s = Math.max(0, Math.round(Number(winFinalScore || 0)));
  const r = winFinalRank && Number(winFinalRank) > 0 ? Number(winFinalRank) : '-';
  const text = `Aku menang ${activeGame.name} di EsportBos! Skor ${s}, Rank #${r}. Main juga di esportbos.com/minigames.html`;

  if (navigator.share && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `${activeGame.name} - EsportBos`,
        text,
        url: SHARE_URL
      });
      setWinMessage('Berhasil dibagikan!', 'success');
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  const copied = await copyTextFallback(text);
  setWinMessage(copied ? 'Link disalin!' : 'Salin manual: esportbos.com/minigames.html', copied ? 'success' : 'warn');
}

async function loadWinLeaderboardFallback() {
  try {
    const lb = await fetchMiniGameLeaderboard(activeGame.id, 'daily');
    winFinalRank = Number(lb?.myRank || 0);
    const rankEl = document.getElementById('solWinRank');
    if (rankEl) rankEl.textContent = winFinalRank > 0 ? `#${winFinalRank}` : '#-';
    renderLeaderboardTable('solWinLeaderboardBody', lb, 5);
  } catch (err) {
    console.warn('[MiniGamesPlay] Leaderboard load error:', err?.message || err);
    renderLeaderboardTable('solWinLeaderboardBody', null, 5);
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
  if (rankEl) rankEl.textContent = '#-';
  if (claimBtn) {
    claimBtn.disabled = true;
    claimBtn.textContent = 'Menyimpan skor...';
  }
  setWinMessage('', '');
  renderLeaderboardTable('solWinLeaderboardBody', null, 5);
  if (modal) modal.style.display = 'flex';

  try {
    if (sessionStartPromise) await sessionStartPromise;
    if (!sessionId) {
      throw new Error('Sesi server belum siap.');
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
    if (res.leaderboard) {
      winFinalRank = Number(res.leaderboard.myRank || 0);
      renderLeaderboardTable('solWinLeaderboardBody', res.leaderboard, 5);
    } else {
      await loadWinLeaderboardFallback();
    }
    if (scoreEl) scoreEl.textContent = String(winFinalScore);
    if (timeEl) timeEl.textContent = formatTime(winFinalTimeSec);
    if (rankEl) rankEl.textContent = winFinalRank > 0 ? `#${winFinalRank}` : '#-';
    updateFootnote();
  } catch (err) {
    console.warn('[MiniGamesPlay] Finish error:', err?.message || err);
    await loadWinLeaderboardFallback();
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
      adCompleted = (await window.showPlaygamaRewarded()) === true;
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
    updateFootnote();
    setWinMessage(`Selamat! +${res.energyAdded ?? 2}% Energi ditambahkan (${playerEnergy}%/${playerMaxEnergy}%).`, 'success');
  } catch (err) {
    setWinMessage(err?.message || 'Gagal mengklaim energi.', 'error');
  } finally {
    isClaimingAd = false;
    refreshClaimButtonState();
  }
}

function handleIframeMessage(event) {
  if (event.origin !== activeGame.origin) return;

  const iframe = document.getElementById('solitaireIframe');
  if (!iframe || !iframe.contentWindow || event.source !== iframe.contentWindow) return;

  const data = event.data;
  if (!data || typeof data !== 'object' || data.type !== activeGame.winType) return;

  if (winHandledForSession) return;

  const rawScore = Number(data.score);
  const rawTime = Number(data.timeSeconds);
  if (!Number.isFinite(rawScore) || !Number.isFinite(rawTime)) return;

  const score = Math.max(0, Math.min(50000, Math.round(rawScore)));
  const timeSeconds = Math.max(1, Math.min(86400, Math.round(rawTime)));

  winHandledForSession = true;
  handleVictory(score, timeSeconds);
}

document.addEventListener('DOMContentLoaded', async () => {
  window.addEventListener('message', handleIframeMessage);
  document.getElementById('btnWinClaimEnergy')?.addEventListener('click', handleWinClaimEnergy);
  document.getElementById('btnWinPlayAgain')?.addEventListener('click', reloadActiveGame);
  document.getElementById('btnWinShare')?.addEventListener('click', handleShare);

  const iframe = document.getElementById('solitaireIframe');
  if (iframe && iframe.getAttribute('src') !== activeGame.url) {
    iframe.src = activeGame.url;
  }
  document.title = `EsportBos - Main ${activeGame.name}`;

  try {
    const user = await getCurrentUserOnce();
    if (!user) return;
    const [profile, team, state] = await Promise.all([
      getOrCreateProfile(user).catch(() => null),
      getOrCreateTeam(user).catch(() => null),
      fetchMinigamesState().catch(() => null)
    ]);
    if (profile?.club_name) currentTeamName = profile.club_name;
    if (team?.name) currentTeamName = team.name;
    if (state) {
      if (typeof state.energy === 'number') playerEnergy = state.energy;
      if (typeof state.maxEnergy === 'number') playerMaxEnergy = state.maxEnergy;
      updateFootnote();
    }
    beginNewSession();
  } catch (err) {
    console.warn('[MiniGamesPlay] Init warning:', err?.message || err);
  }
});
