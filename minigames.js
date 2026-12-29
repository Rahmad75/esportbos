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
  fetchMiniGameLeaderboard,
  fetchMinigamesCatalog,
  fetchMinigamesState,
  finishSolitaireSession,
  startSolitaireSession
} from './economy-client.js?v=20261229';
import { refreshDailyHud } from './daily-hud.js?v=20261229';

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

let activeLbGameId = 'solitaire';
let activeLbGameName = 'Solitaire Nusantara';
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

function getGameEmoji(theme) {
  switch (theme) {
    case 'solitaire': return '🃏';
    case 'maze': return '🧭';
    case 'worm': return '🐛';
    case 'chess': return '♟️';
    case 'quiz': return '🧠';
    case 'soccer': return '⚽';
    default: return '🎮';
  }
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
  const solTopEnergy = document.getElementById('solTopEnergy');
  const winFootnote = document.getElementById('solWinFootnote');

  if (hubEnergy) hubEnergy.textContent = `Energi ${eVal}%/${maxE}%`;
  if (hubEnergyBar) hubEnergyBar.style.width = `${pct}%`;
  if (solTopEnergy) solTopEnergy.textContent = `⚡ ${eVal}%`;
  if (winFootnote) {
    winFootnote.textContent = `Skor otomatis tersimpan di Leaderboard • Energi maks ${maxE}%`;
  }

  const sbEnergy = document.getElementById('sidebarEnergyText');
  const sbBar = document.getElementById('sidebarEnergyBar');
  if (sbEnergy) sbEnergy.textContent = `${eVal}/${maxE}%`;
  if (sbBar) sbBar.style.width = `${pct}%`;
}

// ─── Dynamic Catalog Rendering (10+ Games Ready) ─────────────────
function openTeaserPopup(game) {
  const modal = document.getElementById('mgTeaserModal');
  if (!modal) return;
  const iconEl = document.getElementById('mgTeaserIcon');
  const titleEl = document.getElementById('mgTeaserTitle');
  const descEl = document.getElementById('mgTeaserDesc');
  if (iconEl) iconEl.textContent = getGameEmoji(game?.artTheme);
  if (titleEl) titleEl.textContent = game?.name || 'Game Berikutnya';
  if (descEl) {
    descEl.textContent =
      game?.description || 'Game ini sedang disiapkan dan akan segera bisa dimainkan untuk dapat +2% Energi gratis!';
  }
  modal.style.display = 'flex';
}

function closeTeaserPopup() {
  const modal = document.getElementById('mgTeaserModal');
  if (modal) modal.style.display = 'none';
}

function renderCatalogCards(catalogData) {
  const grid = document.getElementById('hubGamesGrid');
  if (!grid) return;

  const games = Array.isArray(catalogData?.allGames) ? catalogData.allGames : [];
  if (games.length === 0) {
    grid.innerHTML = '<div class="mg-lb-empty">Belum ada mini game tersedia.</div>';
    return;
  }

  grid.innerHTML = '';
  games.forEach((game) => {
    const isReleased = game.status === 'released';
    const card = document.createElement('article');
    card.className = 'mg-game-card ' + (isReleased ? 'mg-game-card--featured' : 'mg-game-card--soon');

    let artHtml = '';
    if (game.artTheme === 'solitaire' && isReleased) {
      artHtml = `
        <div class="mg-card-art mg-card-art--solitaire" aria-hidden="true">
          <div class="mg-art-card mg-art-card--back"></div>
          <div class="mg-art-card mg-art-card--front">
            <span class="mg-art-rank red">A</span>
            <span class="mg-art-suit red">♥</span>
          </div>
          <div class="mg-art-card mg-art-card--front mg-art-card--tilt">
            <span class="mg-art-rank black">K</span>
            <span class="mg-art-suit black">♠</span>
          </div>
        </div>
      `;
    } else {
      artHtml = `
        <div class="mg-card-art mg-card-art--${escapeHtml(game.artTheme || 'maze')} ${isReleased ? '' : 'is-blurred-bg'}" aria-hidden="true">
          <span class="mg-art-emoji ${isReleased ? '' : 'is-blurred'}">${getGameEmoji(game.artTheme)}</span>
          ${isReleased ? '' : '<span class="dash-mg-lock-pill">Segera Hadir</span>'}
        </div>
      `;
    }

    const rewardBadge = isReleased
      ? `<span class="mg-reward-tag">+${Number(game.rewardEnergy || 2)}% Energi</span>`
      : '<span class="mg-soon-tag">Segera Hadir</span>';

    const playMeta = isReleased
      ? `<div class="mg-play-count tabular-nums">Dimainkan ${Number(game.monthlyPlays || 0).toLocaleString('id-ID')}x bulan ini</div>`
      : `<div class="mg-play-count">Rilis berikutnya</div>`;

    const primaryAction = isReleased
      ? `<button type="button" class="mg-btn-play" data-action="play">▶ Main</button>`
      : `<button type="button" class="mg-btn-disabled" data-action="teaser">Segera Hadir</button>`;

    const lbAction = game.hasLeaderboard
      ? `<button type="button" class="mg-btn-secondary" data-action="lb">🏆 Leaderboard</button>`
      : '';

    card.innerHTML = `
      ${artHtml}
      <div class="mg-card-body">
        <div class="mg-card-head">
          <h3>${escapeHtml(game.name)}</h3>
          ${rewardBadge}
        </div>
        ${playMeta}
        <p class="mg-card-desc">${escapeHtml(game.description || '')}</p>
        <div class="mg-card-actions">
          ${primaryAction}
          ${lbAction}
        </div>
      </div>
    `;

    card.querySelector('[data-action="play"]')?.addEventListener('click', () => {
      if (game.id === 'solitaire') {
        enterPlayMode();
      }
    });
    card.querySelector('[data-action="teaser"]')?.addEventListener('click', () => {
      openTeaserPopup(game);
    });
    card.querySelector('[data-action="lb"]')?.addEventListener('click', () => {
      activeLbGameId = game.id;
      activeLbGameName = game.name;
      const heading = document.querySelector('#hubLeaderboardSection .mg-lb-header h3');
      if (heading) heading.textContent = `🏆 Leaderboard ${game.name}`;
      loadLeaderboard('hub', activePeriodHub, game.id);
      document.getElementById('hubLeaderboardSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    grid.appendChild(card);
  });
}

const FALLBACK_HUB_GAMES = {
  allGames: [
    {
      id: 'solitaire',
      name: 'Solitaire Nusantara',
      status: 'released',
      rewardEnergy: 2,
      monthlyPlays: 0,
      artTheme: 'solitaire',
      hasLeaderboard: true,
      description: 'Mainkan Solitaire Klondike klasik tema Nusantara. Menang dapat +2% Energi!'
    },
    {
      id: 'solok-maze',
      name: 'Solok Maze',
      status: 'coming_soon',
      rewardEnergy: 2,
      monthlyPlays: 0,
      artTheme: 'maze',
      hasLeaderboard: true,
      description: 'Jelajahi labirin misterius Solok dan kumpulkan energi ekstra sebelum waktu habis.'
    },
    {
      id: 'cacing-solok',
      name: 'Cacing Solok',
      status: 'coming_soon',
      rewardEnergy: 2,
      monthlyPlays: 0,
      artTheme: 'worm',
      hasLeaderboard: true,
      description: 'Game arcade cacing klasik seru dengan arena Nusantara dan skor kompetitif.'
    },
    {
      id: 'catur-kilat',
      name: 'Catur Kilat',
      status: 'coming_soon',
      rewardEnergy: 2,
      monthlyPlays: 0,
      artTheme: 'chess',
      hasLeaderboard: true,
      description: 'Adu strategi kilat 3 menit untuk mengasah taktik manajer esports terbaik.'
    },
    {
      id: 'kuis-esports',
      name: 'Kuis Esports',
      status: 'coming_soon',
      rewardEnergy: 2,
      monthlyPlays: 0,
      artTheme: 'quiz',
      hasLeaderboard: true,
      description: 'Uji pengetahuan seputar dunia esports global dan sejarah turnamen.'
    },
    {
      id: 'adu-penalti',
      name: 'Adu Penalti',
      status: 'coming_soon',
      rewardEnergy: 2,
      monthlyPlays: 0,
      artTheme: 'soccer',
      hasLeaderboard: true,
      description: 'Tendang penalti penentuan dan kumpulkan skor tertinggi harian.'
    }
  ]
};

function bindStaticCatalogEvents() {
  const grid = document.getElementById('hubGamesGrid');
  if (!grid) return;

  grid.querySelectorAll('[data-action="play"]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      if (btn.getAttribute('data-game-id') === 'solitaire') {
        ev.preventDefault();
        enterPlayMode();
      }
    });
  });

  grid.querySelectorAll('[data-action="teaser"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const gameId = btn.closest('[data-game-id]')?.getAttribute('data-game-id') || '';
      const themeMap = {
        'solok-maze': 'maze',
        'cacing-solok': 'worm',
        'catur-kilat': 'chess',
        'kuis-esports': 'quiz',
        'adu-penalti': 'soccer'
      };
      openTeaserPopup({
        name: btn.getAttribute('data-teaser-name') || 'Game Berikutnya',
        artTheme: themeMap[gameId] || 'generic',
        description: btn.getAttribute('data-teaser-desc') || ''
      });
    });
  });

  grid.querySelectorAll('[data-action="lb"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const gId = btn.getAttribute('data-game-id') || 'solitaire';
      const gName = btn.getAttribute('data-game-name') || 'Solitaire Nusantara';
      activeLbGameId = gId;
      activeLbGameName = gName;
      const heading = document.querySelector('#hubLeaderboardSection .mg-lb-header h3');
      if (heading) heading.textContent = `🏆 Leaderboard ${gName}`;
      loadLeaderboard('hub', activePeriodHub, gId);
      document.getElementById('hubLeaderboardSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

async function loadCatalog() {
  try {
    const data = await fetchMinigamesCatalog();
    if (Array.isArray(data?.allGames) && data.allGames.length > 0) {
      // Perbarui angka jumlah dimainkan pada kartu statis; render ulang penuh hanya jika daftar berbeda.
      const existingIds = Array.from(document.querySelectorAll('#hubGamesGrid [data-game-id]'))
        .map((el) => el.getAttribute('data-game-id'))
        .join(',');
      const incomingIds = data.allGames.map((g) => g.id).join(',');
      if (existingIds === incomingIds) {
        data.allGames.forEach((g) => {
          if (g.status === 'released') {
            const countEl = document.querySelector(`#hubGamesGrid [data-play-count="${g.id}"]`);
            if (countEl) {
              countEl.textContent = `Dimainkan ${Number(g.monthlyPlays || 0).toLocaleString('id-ID')}x bulan ini`;
            }
          }
        });
      } else {
        renderCatalogCards(data);
      }
    }
  } catch (err) {
    console.warn('[MiniGames] Pakai kartu statis HTML:', err?.message || err);
  }
}

// ─── Leaderboard ─────────────────────────────────────────────────
function renderLeaderboardTable(targetId, data, maxRows = 10) {
  const container = document.getElementById(targetId);
  if (!container) return;
  if (!data) {
    container.innerHTML = '<div class="mg-lb-empty">Data peringkat belum tersedia.</div>';
    return;
  }

  const topRows = Array.isArray(data.top10) ? data.top10.slice(0, maxRows) : [];
  const myEntry = data.myEntry || null;

  if (topRows.length === 0) {
    container.innerHTML =
      '<div class="mg-lb-empty">Belum ada skor pada periode ini. Jadilah yang pertama menang!</div>';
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

async function loadLeaderboard(scope, period, gameId = null) {
  const targetGameId = gameId || (scope === 'game' ? 'solitaire' : activeLbGameId);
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
    const res = await fetchMiniGameLeaderboard(targetGameId, period);
    lastLeaderboardByScope[scope] = res;
    renderLeaderboardTable(bodyId, res, 10);
  } catch (err) {
    console.warn('[MiniGames] Leaderboard load error:', err?.message || err);
    if (bodyEl) {
      bodyEl.innerHTML = '<div class="mg-lb-empty">Belum ada skor. Jadilah yang pertama!</div>';
    }
  }
}

// ─── Share Helper ────────────────────────────────────────────────
function buildShareMessage(score, rank, gameName = 'Solitaire Nusantara') {
  const s = Math.max(0, Math.round(Number(score || 0)));
  const r = rank && Number(rank) > 0 ? Number(rank) : '-';
  return `Aku menang ${gameName} di EsportBos! Skor ${s}, Rank #${r}. Main juga di esportbos.com/minigames.html`;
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

async function triggerShare({ score, rank, gameName = 'Solitaire Nusantara', feedbackElId }) {
  const text = buildShareMessage(score, rank, gameName);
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
        title: `${gameName} - EsportBos`,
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

// ─── Win Modal & Rewarded +2% Energy Claim ───────────────────────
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
  const winLbEl = document.getElementById('solWinLeaderboardBody');

  if (scoreEl) scoreEl.textContent = String(winFinalScore);
  if (timeEl) timeEl.textContent = formatTime(winFinalTimeSec);
  if (rankEl) rankEl.textContent = '...';
  if (winLbEl) winLbEl.innerHTML = '<div class="mg-lb-empty">Memuat leaderboard...</div>';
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
      winFinalRank = Number(res.leaderboard.myRank || 0);
      renderLeaderboardTable('solWinLeaderboardBody', res.leaderboard, 5);
      if (activePeriodGame === 'daily') {
        renderLeaderboardTable('gameLeaderboardBody', res.leaderboard, 10);
      }
      if (activeLbGameId === 'solitaire' && activePeriodHub === 'daily') {
        lastLeaderboardByScope.hub = res.leaderboard;
        renderLeaderboardTable('hubLeaderboardBody', res.leaderboard, 10);
      }
    }
    if (scoreEl) scoreEl.textContent = String(winFinalScore);
    if (timeEl) timeEl.textContent = formatTime(winFinalTimeSec);
    if (rankEl) rankEl.textContent = winFinalRank > 0 ? `#${winFinalRank}` : '#-';
    updateEnergyAndClaimsUI();
  } catch (err) {
    console.warn('[MiniGames] Win save/leaderboard error:', err?.message || err);
    if (rankEl) rankEl.textContent = '#-';
    if (winLbEl) winLbEl.innerHTML = '<div class="mg-lb-empty">Belum ada skor. Jadilah yang pertama!</div>';
    setWinMessage('', '');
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
    setWinMessage(`Selamat! +${res.energyAdded ?? 2}% Energi ditambahkan (${playerEnergy}%/${playerMaxEnergy}%).`, 'success');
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
    const currentSrc = iframe.getAttribute('src') || '';
    if (currentSrc === SOLITAIRE_IFRAME_URL) {
      iframe.src = 'about:blank';
      requestAnimationFrame(() => {
        iframe.src = SOLITAIRE_IFRAME_URL;
      });
    } else {
      iframe.src = SOLITAIRE_IFRAME_URL;
    }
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
  loadLeaderboard('game', activePeriodGame, 'solitaire');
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
  loadCatalog();
  loadLeaderboard('hub', activePeriodHub, activeLbGameId);
}

// ─── Bootstrap ───────────────────────────────────────────────────
function bindEvents() {
  window.addEventListener('message', handleIframeMessage);

  document.getElementById('btnSolBack')?.addEventListener('click', exitPlayMode);
  document.getElementById('btnMgTeaserClose')?.addEventListener('click', closeTeaserPopup);
  document.getElementById('mgTeaserModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeTeaserPopup();
  });

  document.getElementById('btnJumpGameLeaderboard')?.addEventListener('click', () => {
    document.getElementById('gameLeaderboardSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  document.getElementById('btnWinClaimEnergy')?.addEventListener('click', handleWinClaimEnergy);
  document.getElementById('btnWinPlayAgain')?.addEventListener('click', reloadSolitaireGame);
  document.getElementById('btnWinShare')?.addEventListener('click', () => {
    triggerShare({
      score: winFinalScore,
      rank: winFinalRank,
      gameName: 'Solitaire Nusantara',
      feedbackElId: 'gameShareFeedback'
    });
  });

  document.getElementById('btnShareHubLeaderboard')?.addEventListener('click', () => {
    const me = lastLeaderboardByScope.hub?.myEntry;
    triggerShare({
      score: me?.score || 0,
      rank: me?.rank || 0,
      gameName: activeLbGameName,
      feedbackElId: 'hubShareFeedback'
    });
  });

  document.getElementById('btnShareGameLeaderboard')?.addEventListener('click', () => {
    const me = lastLeaderboardByScope.game?.myEntry;
    triggerShare({
      score: me?.score || 0,
      rank: me?.rank || 0,
      gameName: 'Solitaire Nusantara',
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
  bindStaticCatalogEvents();

  // Jika dibuka langsung dari dashboard (?play=solitaire), langsung aktifkan mode HP portrait.
  const initParams = new URLSearchParams(window.location.search);
  const autoPlaySolitaire = initParams.get('play') === 'solitaire';
  if (autoPlaySolitaire) {
    enterPlayMode();
  }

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
      if (navAvatar) navAvatar.src = getSafeUserAvatarUrl(profile, username);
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

    await Promise.all([
      syncMinigameStatus(),
      loadCatalog(),
      loadLeaderboard('hub', 'daily', 'solitaire')
    ]);
  } catch (err) {
    console.error('[MiniGames] Init error:', err);
  }
});
