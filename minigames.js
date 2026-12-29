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
  fetchMinigamesState
} from './economy-client.js?v=20261229e';

const SHARE_URL = 'https://esportbos.com/minigames.html';

// ─── State ───────────────────────────────────────────────────────
let playerEnergy = 0;
let playerMaxEnergy = 100;

let activeLbGameId = 'solitaire';
let activeLbGameName = 'Solitaire Nusantara';
let activePeriodHub = 'daily';
let lastLeaderboardByScope = { hub: null };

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

function showHubFeedback(msg, isError = false) {
  const el = document.getElementById('hubShareFeedback');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  el.style.background = isError ? '#fee2e2' : '';
  el.style.color = isError ? '#991b1b' : '';
  clearTimeout(showHubFeedback._t);
  showHubFeedback._t = setTimeout(() => {
    el.style.display = 'none';
    el.style.background = '';
    el.style.color = '';
  }, 4000);
}

function updateEnergyUI() {
  const eVal = Math.round(Number(playerEnergy || 0) * 100) / 100;
  const maxE = Math.max(10, Math.round(Number(playerMaxEnergy || 100)));
  const pct = Math.max(0, Math.min(100, (eVal / maxE) * 100));

  const hubEnergy = document.getElementById('hubEnergyText');
  const hubEnergyBar = document.getElementById('hubEnergyBar');
  if (hubEnergy) hubEnergy.textContent = `Energi ${eVal}%/${maxE}%`;
  if (hubEnergyBar) hubEnergyBar.style.width = `${pct}%`;

  const sbEnergy = document.getElementById('sidebarEnergyText');
  const sbBar = document.getElementById('sidebarEnergyBar');
  if (sbEnergy) sbEnergy.textContent = `${eVal}/${maxE}%`;
  if (sbBar) sbBar.style.width = `${pct}%`;
}

function goToPlayPage(gameId = 'solitaire') {
  window.location.href = gameId === 'solitaire'
    ? 'minigames-play.html'
    : `minigames-play.html?game=${encodeURIComponent(gameId)}`;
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
    card.setAttribute('data-game-id', game.id || '');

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
      ? `<div class="mg-play-count tabular-nums" data-play-count="${escapeHtml(game.id)}">Dimainkan ${Number(game.monthlyPlays || 0).toLocaleString('id-ID')}x bulan ini</div>`
      : `<div class="mg-play-count">Rilis berikutnya</div>`;

    const primaryAction = isReleased
      ? `<button type="button" class="mg-btn-play" data-action="play" data-game-id="${escapeHtml(game.id)}">▶ Main</button>`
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

    const playBtn = card.querySelector('[data-action="play"]');
    playBtn?.addEventListener('click', (ev) => {
      ev.preventDefault();
      goToPlayPage(game.id);
    });
    card.querySelector('[data-action="teaser"]')?.addEventListener('click', () => {
      openTeaserPopup(game);
    });
    card.querySelector('[data-action="lb"]')?.addEventListener('click', () => {
      activeLbGameId = game.id;
      activeLbGameName = game.name;
      const heading = document.querySelector('#hubLeaderboardSection .mg-lb-header h3');
      if (heading) heading.textContent = `🏆 Leaderboard ${game.name}`;
      loadLeaderboard(activePeriodHub, game.id);
      document.getElementById('hubLeaderboardSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    grid.appendChild(card);
  });
}

function bindStaticCatalogEvents() {
  const grid = document.getElementById('hubGamesGrid');
  if (!grid) return;

  grid.querySelectorAll('[data-action="play"]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      goToPlayPage(btn.getAttribute('data-game-id') || 'solitaire');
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
      loadLeaderboard(activePeriodHub, gId);
      document.getElementById('hubLeaderboardSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

async function loadCatalog() {
  try {
    const data = await fetchMinigamesCatalog();
    if (Array.isArray(data?.allGames) && data.allGames.length > 0) {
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
    container.innerHTML = '<div class="mg-lb-empty">Belum ada skor. Jadilah yang pertama!</div>';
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

async function loadLeaderboard(period, gameId = null) {
  const targetGameId = gameId || activeLbGameId;
  const bodyEl = document.getElementById('hubLeaderboardBody');
  activePeriodHub = period;

  document.querySelectorAll('.mg-lb-tab[data-lb-scope="hub"]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-period') === period);
  });

  if (bodyEl) {
    bodyEl.innerHTML = '<div class="mg-lb-empty">Memuat peringkat...</div>';
  }
  try {
    const res = await fetchMiniGameLeaderboard(targetGameId, period);
    lastLeaderboardByScope.hub = res;
    renderLeaderboardTable('hubLeaderboardBody', res, 10);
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

async function triggerShare({ score, rank, gameName = 'Solitaire Nusantara' }) {
  const text = buildShareMessage(score, rank, gameName);
  if (navigator.share && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `${gameName} - EsportBos`,
        text,
        url: SHARE_URL
      });
      showHubFeedback('Berhasil dibagikan!');
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  const copied = await copyTextFallback(text);
  if (copied) {
    showHubFeedback('Link disalin');
  } else {
    showHubFeedback('Gagal menyalin link. Salin manual: esportbos.com/minigames.html', true);
  }
}

// ─── Bootstrap ───────────────────────────────────────────────────
function bindEvents() {
  document.getElementById('btnMgTeaserClose')?.addEventListener('click', closeTeaserPopup);
  document.getElementById('mgTeaserModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeTeaserPopup();
  });

  document.getElementById('btnShareHubLeaderboard')?.addEventListener('click', () => {
    const me = lastLeaderboardByScope.hub?.myEntry;
    triggerShare({
      score: me?.score || 0,
      rank: me?.rank || 0,
      gameName: activeLbGameName
    });
  });

  document.querySelectorAll('.mg-lb-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const period = btn.getAttribute('data-period') || 'daily';
      loadLeaderboard(period);
    });
  });
}

let pendingClaimsState = [];
let isClaimingPending = false;

function showPendingMsg(text, type = '') {
  const el = document.getElementById('hubPendingClaimsMsg');
  if (!el) return;
  if (!text) {
    el.style.display = 'none';
    el.textContent = '';
    return;
  }
  el.textContent = text;
  el.style.display = 'block';
  if (type === 'success') {
    el.style.background = '#dcfce7';
    el.style.color = '#166534';
  } else {
    el.style.background = '#fef3c7';
    el.style.color = '#92400e';
  }
}

function renderPendingClaims(claims) {
  pendingClaimsState = Array.isArray(claims) ? claims : [];
  const section = document.getElementById('hubPendingClaimsSection');
  const list = document.getElementById('hubPendingClaimsList');
  if (!section || !list) return;

  if (pendingClaimsState.length === 0) {
    section.style.display = 'none';
    list.innerHTML = '';
    showPendingMsg('');
    return;
  }

  section.style.display = 'block';
  list.innerHTML = '';

  pendingClaimsState.forEach((item) => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;flex-wrap:wrap;';

    const info = document.createElement('div');
    info.innerHTML = `
      <div style="font-size:13px;font-weight:700;color:#0f172a;">${escapeHtml(item.gameName || 'Solitaire Nusantara')} — Skor ${Number(item.score || 0).toLocaleString('id-ID')}</div>
      <div style="font-size:12px;color:#475569;">Waktu ${formatTime(item.elapsedSec)} • Tonton Iklan untuk +${Number(item.energyReward || 2)}% Energi</div>
    `;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mg-btn-play';
    btn.textContent = `▶ Tonton Iklan (+${Number(item.energyReward || 2)}% Energi)`;
    btn.addEventListener('click', () => handleClaimPending(item, btn));

    row.appendChild(info);
    row.appendChild(btn);
    list.appendChild(row);
  });
}

async function handleClaimPending(item, btn) {
  if (isClaimingPending || !item?.sessionId) return;
  if (playerEnergy >= playerMaxEnergy) {
    showPendingMsg('Energi kamu sudah penuh (100%).', 'warn');
    return;
  }

  isClaimingPending = true;
  btn.disabled = true;
  btn.textContent = 'Memuat iklan...';
  showPendingMsg('');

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
    isClaimingPending = false;
    btn.disabled = false;
    btn.textContent = 'Coba Lagi';
    showPendingMsg('Iklan belum tersedia, coba lagi', 'warn');
    return;
  }

  try {
    const res = await claimSolitaireEnergy({
      sessionId: item.sessionId,
      adCompleted: true
    });
    if (typeof res?.energy === 'number') playerEnergy = res.energy;
    if (typeof res?.maxEnergy === 'number') playerMaxEnergy = res.maxEnergy;
    if (res?.wallet) applyServerWalletToDOM(res.wallet);
    updateEnergyUI();
    const nextClaims = Array.isArray(res?.pendingClaims)
      ? res.pendingClaims
      : pendingClaimsState.filter((c) => c.sessionId !== item.sessionId);
    renderPendingClaims(nextClaims);
    showHubFeedback(`Selamat! +${res?.energyAdded ?? 2}% Energi berhasil ditambahkan.`);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Coba Lagi';
    showPendingMsg(err?.message || 'Gagal mengklaim energi, coba lagi.', 'warn');
  } finally {
    isClaimingPending = false;
  }
}

async function syncMinigameStatus() {
  try {
    const state = await fetchMinigamesState();
    if (typeof state.energy === 'number') playerEnergy = state.energy;
    if (typeof state.maxEnergy === 'number') playerMaxEnergy = state.maxEnergy;
    updateEnergyUI();
    renderPendingClaims(state.pendingClaims);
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
  updateEnergyUI();
});

document.addEventListener('DOMContentLoaded', async () => {
  bindEvents();
  bindStaticCatalogEvents();

  const initParams = new URLSearchParams(window.location.search);
  const autoPlaySolitaire = initParams.get('play') === 'solitaire';

  try {
    const user = await getCurrentUserOnce();
    if (!user) {
      window.location.href = 'index.html';
      return;
    }

    if (autoPlaySolitaire) {
      goToPlayPage('solitaire');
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
    }
    if (team) {
      const clubEl = document.getElementById('clubName');
      const rankEl = document.getElementById('clubRank');
      const popText = document.getElementById('popularityText');
      const popBar = document.getElementById('popularityBar');
      const moralText = document.getElementById('moralText');
      const moralBar = document.getElementById('moralBar');
      if (clubEl) clubEl.textContent = team.team_name || team.name || 'My Club';
      if (rankEl) rankEl.textContent = team.division || ((team.wins || 0) + 'W-' + (team.draws || 0) + 'D-' + (team.losses || 0) + 'L');
      if (popText) popText.textContent = `Popularitas Klub: ${team.popularity ?? 0}%`;
      if (popBar) popBar.style.width = `${Math.max(0, Math.min(100, team.popularity ?? 0))}%`;
      if (moralText) moralText.textContent = `Moral Tim: ${team.moral ?? team.morale ?? 0}%`;
      if (moralBar) moralBar.style.width = `${Math.max(0, Math.min(100, team.moral ?? team.morale ?? 0))}%`;
    }

    await Promise.all([
      syncMinigameStatus(),
      loadCatalog(),
      loadLeaderboard('daily', 'solitaire')
    ]);
  } catch (err) {
    console.error('[MiniGames] Init error:', err);
  }
});
