import {
  getCurrentUserOnce,
  getOrCreateProfile,
  getOrCreateTeam
} from './firebase-config.js';
import {
  claimSolitaireWin,
  createSolitaireSession
} from './economy-client.js?v=20261229e';

const SOLITAIRE_ORIGIN = 'https://solitaire-nusantara.vercel.app';
const SOLITAIRE_URL = 'https://solitaire-nusantara.vercel.app/';
const SHARE_URL = 'https://esportbos.com/minigames.html';

let currentTeamName = 'EsportBos Club';
let playerEnergy = 0;
let playerMaxEnergy = 100;
let isAdminUser = false;

let sessionId = null;
let sessionPromise = null;
let winHandledForSession = false;

let lastScore = 0;
let lastRank = 0;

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
  const btn = document.getElementById('btnMgpTestWin');
  if (!btn) return;
  if (isAdminUser) {
    btn.hidden = false;
    btn.style.display = 'inline-flex';
  } else {
    btn.hidden = true;
    btn.style.display = 'none';
  }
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

function showWinModal() {
  document.getElementById('mgpWinModal')?.classList.add('is-open');
}

function hideWinModal() {
  document.getElementById('mgpWinModal')?.classList.remove('is-open');
  setWinMsg('');
}

function startNewSession() {
  winHandledForSession = false;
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

async function handleSolitaireVictory(score, timeSeconds) {
  lastScore = score;
  lastRank = 0;

  const scoreEl = document.getElementById('mgpWinScore');
  const energyEl = document.getElementById('mgpWinEnergy');
  const metaEl = document.getElementById('mgpWinMeta');

  if (scoreEl) scoreEl.textContent = score.toLocaleString('id-ID');
  if (energyEl) energyEl.textContent = 'Energi +2%';
  if (metaEl) metaEl.textContent = `Waktu ${formatTime(timeSeconds)} • Menyimpan hasil...`;
  setWinMsg('');
  showWinModal();

  try {
    if (sessionPromise) {
      await sessionPromise;
    }
    if (!sessionId) {
      throw new Error('Sesi main belum siap. Muat ulang halaman lalu coba lagi.');
    }

    const res = await claimSolitaireWin({
      sessionId,
      score,
      timeSeconds,
      teamName: currentTeamName
    });

    const savedScore = Number(res?.savedScore ?? score);
    const elapsedSec = Number(res?.elapsedSec ?? timeSeconds);
    const added = Number(res?.energyAdded ?? 2);
    lastScore = savedScore;
    lastRank = Number(res?.leaderboard?.myRank || 0);

    if (typeof res?.energy === 'number') playerEnergy = res.energy;
    if (typeof res?.maxEnergy === 'number') playerMaxEnergy = res.maxEnergy;
    updateEnergyBadge();

    if (scoreEl) scoreEl.textContent = savedScore.toLocaleString('id-ID');
    if (energyEl) {
      energyEl.textContent = added > 0 ? `Energi +${added}%` : 'Energi 100%';
    }
    if (metaEl) {
      const rankLabel = lastRank > 0 ? ` • Rank Harian #${lastRank}` : '';
      const totalLabel =
        typeof playerEnergy === 'number' ? ` • Energi ${playerEnergy}%/${playerMaxEnergy}%` : '';
      metaEl.textContent = `Waktu ${formatTime(elapsedSec)}${rankLabel}${totalLabel}`;
    }
    setWinMsg(
      added > 0
        ? `Selamat! +${added}% Energi berhasil diklaim & skor masuk Leaderboard.`
        : 'Energi sudah penuh (100%). Skor berhasil disimpan ke Leaderboard.',
      'success'
    );
  } catch (err) {
    const code = err?.code || '';
    if (code === 'SESSION_ALREADY_CLAIMED') {
      if (metaEl) metaEl.textContent = `Waktu ${formatTime(timeSeconds)}`;
      setWinMsg('Kemenangan untuk sesi ini sudah pernah diklaim.', 'warn');
    } else {
      if (metaEl) metaEl.textContent = `Waktu ${formatTime(timeSeconds)}`;
      setWinMsg(err?.message || 'Gagal mengklaim hadiah. Coba Main Lagi.', 'warn');
    }
  }
}

function triggerSolitaireWinSignal(rawScore, rawTime) {
  if (winHandledForSession) return;
  if (!Number.isFinite(rawScore) || !Number.isFinite(rawTime)) return;

  const score = Math.max(0, Math.min(50000, Math.round(rawScore)));
  const timeSeconds = Math.max(1, Math.min(86400, Math.round(rawTime)));

  winHandledForSession = true;
  handleSolitaireVictory(score, timeSeconds);
}

function onIframeMessage(event) {
  if (event.origin !== SOLITAIRE_ORIGIN) return;
  const iframe = document.getElementById('solitaireFrame');
  if (!iframe || !iframe.contentWindow || event.source !== iframe.contentWindow) return;

  const data = event.data;
  if (!data || typeof data !== 'object' || data.type !== 'SOLITAIRE_WIN') return;

  triggerSolitaireWinSignal(Number(data.score), Number(data.timeSeconds));
}

document.addEventListener('DOMContentLoaded', async () => {
  updateEnergyBadge();
  syncAdminTestButton();
  window.addEventListener('message', onIframeMessage);
  document.getElementById('btnMgpPlayAgain')?.addEventListener('click', reloadIframeGame);
  document.getElementById('btnMgpShare')?.addEventListener('click', handleShare);
  document.getElementById('btnMgpTestWin')?.addEventListener('click', () => {
    if (!isAdminUser) return;
    triggerSolitaireWinSignal(500, 180);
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
