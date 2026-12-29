import {
  getCurrentUserOnce,
  getOrCreateProfile,
  getOrCreateTeam
} from './firebase-config.js';
import {
  claimSolitaireEnergy,
  claimSolitaireWin,
  createSolitaireSession
} from './economy-client.js?v=20261229f';
import { initSoliter } from './esportbos-listener.js?v=20261229a';

const SOLITAIRE_URL = 'https://solitaire-nusantara.vercel.app/soliter-klasik.html';
const GAME_ORIGIN = new URL(SOLITAIRE_URL, window.location.href).origin;

let currentTeamName = 'EsportBos Club';
let playerEnergy = 0;
let playerMaxEnergy = 100;

let activeSessionId = null;
let sessionPromise = null;
let activeSessionWon = false;
let matchStartedAtMs = Date.now();
let isWatchingRewardedAd = false;

let lastAdRequestMatchId = '';
const verifiedRewardedMatchIds = new Set();
const claimedMatchIds = new Set();
const recordedWinMatchIds = new Set();
const inFlightClaimMatchIds = new Set();

let signalBannerTimer = null;
let rescueToastTimer = null;
let cleanupSoliterListener = null;

function updateEnergyBadge() {
  const el = document.getElementById('mgpEnergyText');
  if (!el) return;
  const raw = typeof playerEnergy === 'number' && Number.isFinite(playerEnergy) ? playerEnergy : 0;
  const eVal = Math.max(0, Math.round(raw * 100) / 100);
  el.textContent = `⚡ ${eVal}%`;
}

function markConnected() {
  const el = document.getElementById('mgpConnStatus');
  const label = document.getElementById('mgpConnLabel');
  if (el) el.classList.add('is-connected');
  if (label) label.textContent = 'nyambung';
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

function showToast(text) {
  const el = document.getElementById('mgpRescueToast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('is-open');
  clearTimeout(rescueToastTimer);
  rescueToastTimer = setTimeout(() => {
    el.classList.remove('is-open');
  }, 3600);
}

function startNewSession() {
  activeSessionId = null;
  activeSessionWon = false;
  matchStartedAtMs = Date.now();
  sessionPromise = createSolitaireSession()
    .then((res) => {
      activeSessionId = res?.sessionId || null;
      if (typeof res?.energy === 'number' && Number.isFinite(res.energy)) playerEnergy = res.energy;
      if (typeof res?.maxEnergy === 'number' && Number.isFinite(res.maxEnergy)) playerMaxEnergy = res.maxEnergy;
      updateEnergyBadge();
      return activeSessionId;
    })
    .catch((err) => {
      console.warn('[SolitairePlay] Gagal membuat sesi:', err?.message || err);
      updateEnergyBadge();
      return null;
    });
  return sessionPromise;
}

async function ensureFreshSessionId() {
  if (sessionPromise) {
    await sessionPromise;
  }
  if (!activeSessionId || activeSessionWon) {
    return startNewSession();
  }
  return activeSessionId;
}

async function showAd(format) {
  const fmt = String(format || '').trim().toLowerCase();
  if (fmt === 'banner') {
    return true;
  }
  if (fmt !== 'rewarded') {
    return false;
  }
  if (isWatchingRewardedAd) {
    return false;
  }

  const targetMatchId = lastAdRequestMatchId;
  isWatchingRewardedAd = true;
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
    isWatchingRewardedAd = false;
  }

  if (rewarded && targetMatchId) {
    verifiedRewardedMatchIds.add(targetMatchId);
  }
  if (!rewarded) {
    showToast('Iklan belum tersedia, coba lagi');
    showSignalBanner('Iklan rewarded belum tersedia', 'reject');
  }
  return rewarded;
}

async function giveEnergy({ matchId, format }) {
  const mId = String(matchId || '').trim();
  const fmt = String(format || '').trim().toLowerCase();

  if (!mId) {
    showSignalBanner('Klaim ditolak: matchId kosong', 'reject');
    return;
  }
  if (fmt !== 'rewarded' && fmt !== 'banner') {
    showSignalBanner(`Klaim ditolak: format tidak valid (${fmt || 'kosong'})`, 'reject');
    return;
  }
  if (claimedMatchIds.has(mId)) {
    showSignalBanner('Energi untuk match ini sudah diklaim', 'reject');
    return;
  }
  if (inFlightClaimMatchIds.has(mId)) {
    return;
  }
  if (fmt === 'rewarded' && !verifiedRewardedMatchIds.has(mId)) {
    showSignalBanner('Klaim ditolak: iklan rewarded belum selesai ditonton', 'reject');
    return;
  }

  inFlightClaimMatchIds.add(mId);
  try {
    const res = await claimSolitaireEnergy({
      matchId: mId,
      format: fmt,
      adCompleted: fmt === 'rewarded'
    });
    claimedMatchIds.add(mId);
    const added = Number(res?.energyAdded ?? 0);
    if (typeof res?.energy === 'number' && Number.isFinite(res.energy)) playerEnergy = res.energy;
    if (typeof res?.maxEnergy === 'number' && Number.isFinite(res.maxEnergy)) playerMaxEnergy = res.maxEnergy;
    updateEnergyBadge();

    const claimsToday = Number(res?.claimsToday ?? 0);
    const maxClaims = Number(res?.maxClaimsPerDay ?? 20);
    showSignalBanner(
      `+${added}% Energi (${fmt}) • ${claimsToday}/${maxClaims} hari ini`,
      'ok'
    );
    showToast(`+${added}% Energi berhasil ditambahkan`);
  } catch (err) {
    if (err?.code === 'MATCH_ALREADY_CLAIMED') {
      claimedMatchIds.add(mId);
    }
    const msg = err?.message || 'Gagal mengklaim energi.';
    showSignalBanner(msg, 'reject');
    showToast(msg);
  } finally {
    inFlightClaimMatchIds.delete(mId);
  }
}

async function recordWinToLeaderboard(data) {
  const mId = String(data?.matchId || '').trim();
  if (!mId) {
    showSignalBanner('Pesan win diabaikan: matchId kosong', 'reject');
    return;
  }
  if (recordedWinMatchIds.has(mId)) {
    return;
  }
  recordedWinMatchIds.add(mId);

  const rawScore = Number(data?.score);
  const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(50000, Math.round(rawScore))) : 0;

  const rawTime = Number(
    data?.timeSeconds ??
    data?.timeSec ??
    data?.elapsedSec ??
    data?.seconds ??
    data?.duration
  );
  const fallbackElapsed = Math.max(1, Math.floor((Date.now() - matchStartedAtMs) / 1000));
  const timeSeconds = Number.isFinite(rawTime) && rawTime > 0
    ? Math.max(1, Math.min(86400, Math.round(rawTime)))
    : Math.min(86400, fallbackElapsed);

  try {
    const sid = await ensureFreshSessionId();
    if (!sid) {
      recordedWinMatchIds.delete(mId);
      showSignalBanner('Gagal menyimpan skor: sesi belum siap', 'reject');
      return;
    }

    activeSessionWon = true;
    const res = await claimSolitaireWin({
      sessionId: sid,
      score,
      timeSeconds,
      teamName: currentTeamName,
      matchId: mId,
      recordOnly: true
    });

    if (typeof res?.energy === 'number' && Number.isFinite(res.energy)) playerEnergy = res.energy;
    if (typeof res?.maxEnergy === 'number' && Number.isFinite(res.maxEnergy)) playerMaxEnergy = res.maxEnergy;
    updateEnergyBadge();

    const rank = Number(res?.leaderboard?.myRank || 0);
    const rankSuffix = rank > 0 ? ` • Rank #${rank}` : '';
    showSignalBanner(`Skor ${score.toLocaleString('id-ID')} tersimpan di Leaderboard${rankSuffix}`, 'ok');

    // Siapkan sesi baru untuk pertandingan berikutnya.
    startNewSession();
  } catch (err) {
    if (err?.code !== 'MATCH_ALREADY_RECORDED') {
      recordedWinMatchIds.delete(mId);
      activeSessionWon = false;
    }
    showSignalBanner(err?.message || 'Gagal menyimpan skor ke Leaderboard.', 'reject');
  }
}

function attachCompanionListener(frame) {
  function onMessage(e) {
    if (e.source !== frame.contentWindow || e.origin !== GAME_ORIGIN) return;
    const d = e.data;
    if (d?.source !== 'soliter') return;

    if (d.type === 'ready') {
      markConnected();
      showSignalBanner('Sinyal masuk: ready', 'ok');
      return;
    }

    if (d.type === 'ad_request') {
      if (String(d.format || '').trim().toLowerCase() === 'rewarded') {
        lastAdRequestMatchId = String(d.matchId || '').trim();
      } else {
        lastAdRequestMatchId = '';
      }
      return;
    }

    if (d.type === 'win') {
      recordWinToLeaderboard(d);
    }
  }

  window.addEventListener('message', onMessage);
  return () => window.removeEventListener('message', onMessage);
}

document.addEventListener('DOMContentLoaded', async () => {
  updateEnergyBadge();

  const frame = document.getElementById('solitaireFrame');
  if (frame) {
    // Pasang listener pendamping lebih dulu agar lastAdRequestMatchId selalu terisi
    // sebelum initSoliter memanggil showAd(d.format).
    attachCompanionListener(frame);
    cleanupSoliterListener = initSoliter(frame, {
      showAd,
      giveEnergy,
      mode: 'biasa'
    });
  }

  window.addEventListener('beforeunload', () => {
    if (typeof cleanupSoliterListener === 'function') {
      cleanupSoliterListener();
    }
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
