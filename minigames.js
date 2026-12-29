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
import {
  RANK_LABELS,
  SUIT_SYMBOLS,
  canAutoComplete,
  cloneState,
  computeLiveScore,
  createInitialGame,
  drawFromStock,
  findNextAutoCompleteMove,
  applyMove,
  performAutoMove
} from './solitaire-nusantara.js';

const SHARE_URL = 'https://esportbos.com/minigames.html';
const FOUNDATION_ICONS = ['♠', '♥', '♦', '♣'];

// ─── State ───────────────────────────────────────────────────────
let currentUser = null;
let currentTeamName = 'EsportBos Club';
let playerEnergy = 0;
let playerMaxEnergy = 100;
let claimsToday = 0;
let maxClaimsPerDay = 20;

let gameState = null;
let undoStack = [];
let sessionId = null;
let sessionStartPromise = null;
let elapsedSec = 0;
let timerIntervalId = null;
let gameStartedClock = false;
let gameStartMs = 0;
let autoCompleting = false;
let autoCompleteTimerId = null;
let soundMuted = false;
let audioCtx = null;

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

function ensureAudioCtx() {
  if (soundMuted) return null;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(freq, duration = 0.08, type = 'triangle', volume = 0.05, delay = 0) {
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // Ignore audio errors on restricted browsers
  }
}

function playCardMoveSound(toFoundation = false, rank = 1) {
  if (toFoundation) {
    const baseFreq = 440 * Math.pow(2, (Math.min(13, rank) - 1) / 12);
    playTone(baseFreq, 0.12, 'sine', 0.06);
    playTone(baseFreq * 1.25, 0.14, 'triangle', 0.035, 0.04);
  } else {
    playTone(280, 0.055, 'triangle', 0.04);
  }
}

function playInvalidSound() {
  playTone(170, 0.07, 'sawtooth', 0.02);
}

function playWinChime() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, i) => playTone(n, 0.28, 'sine', 0.06, i * 0.09));
}

function showNotice(text, isError = false) {
  const el = document.getElementById('solNoticeBar');
  if (!el) return;
  if (!text) {
    el.style.display = 'none';
    el.textContent = '';
    return;
  }
  el.textContent = text;
  el.classList.toggle('is-error', isError);
  el.style.display = 'block';
  clearTimeout(showNotice._timer);
  showNotice._timer = setTimeout(() => {
    el.style.display = 'none';
  }, 3200);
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

  // Also sync sidebar energy text if present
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

// ─── Solitaire Rendering (Uniform Size + FLIP Glide, Zero Scale) ──
function createCardEl(card, opts = {}) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'sol-card';
  el.dataset.cardId = card.id;

  if (!card.faceUp) {
    el.classList.add('sol-card--back');
    el.setAttribute('aria-label', 'Kartu tertutup');
    el.disabled = true;
    return el;
  }

  const isRed = card.color === 'red';
  el.classList.add('sol-card--face', isRed ? 'is-red' : 'is-black');
  const rankStr = RANK_LABELS[card.rank] || String(card.rank);
  const suitStr = SUIT_SYMBOLS[card.suit] || '';
  el.setAttribute('aria-label', `${rankStr} ${suitStr}`);

  if (opts.compactTop) {
    el.classList.add('is-stacked-under');
  }

  el.innerHTML = `
    <span class="sol-card-corner sol-card-corner--tl">
      <span class="sol-rank">${rankStr}</span>
      <span class="sol-suit-sm">${suitStr}</span>
    </span>
    <span class="sol-card-center" aria-hidden="true">${suitStr}</span>
    <span class="sol-card-corner sol-card-corner--br" aria-hidden="true">
      <span class="sol-rank">${rankStr}</span>
      <span class="sol-suit-sm">${suitStr}</span>
    </span>
  `;

  if (typeof opts.onClick === 'function') {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      opts.onClick(el);
    });
  }
  return el;
}

function captureCardPositions() {
  const map = new Map();
  document.querySelectorAll('#solitaireGameOverlay .sol-card[data-card-id]').forEach((el) => {
    const id = el.dataset.cardId;
    if (!id) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      map.set(id, { left: rect.left, top: rect.top });
    }
  });
  return map;
}

function animateCardPositions(prevMap, movedIds = []) {
  if (!prevMap || prevMap.size === 0) return;
  const movedSet = new Set(movedIds || []);
  const animated = [];

  document.querySelectorAll('#solitaireGameOverlay .sol-card[data-card-id]').forEach((el) => {
    const id = el.dataset.cardId;
    const prev = prevMap.get(id);
    if (!prev) return;
    const next = el.getBoundingClientRect();
    const dx = prev.left - next.left;
    const dy = prev.top - next.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

    el.style.transition = 'none';
    el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    if (movedSet.has(id)) {
      el.classList.add('is-gliding');
    }
    animated.push(el);
  });

  if (animated.length === 0) return;
  // Trigger single reflow to commit initial translate before gliding
  void document.body.offsetHeight;

  requestAnimationFrame(() => {
    animated.forEach((el) => {
      el.style.transition = 'transform 185ms cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.transform = 'translate3d(0, 0, 0)';
      setTimeout(() => {
        el.style.transition = '';
        el.style.transform = '';
        el.classList.remove('is-gliding');
      }, 210);
    });
  });
}

function updateGameHud() {
  const scoreEl = document.getElementById('solScoreVal');
  const timerEl = document.getElementById('solTimerVal');
  const bonusEl = document.getElementById('solBonusVal');
  const undoBtn = document.getElementById('btnSolUndo');
  const autoWrap = document.getElementById('solAutoCompleteWrap');

  if (!gameState) return;
  const sc = computeLiveScore(gameState, elapsedSec);
  if (scoreEl) scoreEl.textContent = String(sc.totalScore);
  if (timerEl) timerEl.textContent = formatTime(elapsedSec);
  if (bonusEl) bonusEl.textContent = String(sc.timeBonusRemaining);
  if (undoBtn) undoBtn.disabled = undoStack.length === 0 || gameState.won || autoCompleting;
  if (autoWrap) {
    autoWrap.style.display = canAutoComplete(gameState) && !autoCompleting ? 'flex' : 'none';
  }
}

function renderBoard(animate = false, movedIds = []) {
  if (!gameState) return;
  const prevPositions = animate ? captureCardPositions() : null;

  // Stock
  const stockSlot = document.getElementById('solStockSlot');
  if (stockSlot) {
    stockSlot.innerHTML = '';
    stockSlot.classList.toggle('has-cards', gameState.stock.length > 0);
    if (gameState.stock.length > 0) {
      const topBack = document.createElement('div');
      topBack.className = 'sol-card sol-card--back sol-card--static';
      topBack.dataset.cardId = `stock-${gameState.stock.length}`;
      const badge = document.createElement('span');
      badge.className = 'sol-stock-count tabular-nums';
      badge.textContent = String(gameState.stock.length);
      topBack.appendChild(badge);
      stockSlot.appendChild(topBack);
    } else {
      const emptyIcon = document.createElement('span');
      emptyIcon.className = 'sol-slot-icon';
      emptyIcon.textContent = gameState.waste.length > 0 ? '↻' : '·';
      stockSlot.appendChild(emptyIcon);
    }
  }

  // Waste (draw-1, show top card)
  const wasteSlot = document.getElementById('solWasteSlot');
  if (wasteSlot) {
    wasteSlot.innerHTML = '';
    if (gameState.waste.length > 0) {
      const top = gameState.waste[gameState.waste.length - 1];
      const cardEl = createCardEl(top, {
        onClick: (el) => handleCardTap({ zone: 'waste' }, el)
      });
      wasteSlot.appendChild(cardEl);
    }
  }

  // Foundations
  document.querySelectorAll('#solFoundationsRow .sol-foundation-slot').forEach((slot) => {
    const fIdx = Number(slot.dataset.foundation);
    const pile = gameState.foundations[fIdx] || [];
    slot.innerHTML = '';
    if (pile.length === 0) {
      const sym = document.createElement('span');
      sym.className = 'sol-slot-icon sol-slot-icon--suit';
      sym.textContent = FOUNDATION_ICONS[fIdx] || 'A';
      slot.appendChild(sym);
    } else {
      const top = pile[pile.length - 1];
      const cardEl = createCardEl(top, {
        onClick: (el) => handleCardTap({ zone: 'foundation', foundationIndex: fIdx }, el)
      });
      slot.appendChild(cardEl);
    }
  });

  // Tableau (7 columns, crisp vertical cascade matching uniform card width)
  document.querySelectorAll('#solTableauRow .sol-col').forEach((colEl) => {
    const cIdx = Number(colEl.dataset.col);
    const col = gameState.tableau[cIdx] || [];
    colEl.innerHTML = '';

    const measuredW = colEl.getBoundingClientRect().width;
    const cardH = measuredW > 0 ? Math.round(measuredW * 1.4) : 72;

    if (col.length === 0) {
      const placeholder = document.createElement('div');
      placeholder.className = 'sol-slot sol-col-empty';
      placeholder.setAttribute('aria-label', 'Kolom kosong untuk Raja');
      colEl.appendChild(placeholder);
      colEl.style.minHeight = `${cardH}px`;
      return;
    }

    const downStep = 12;
    const upStep = 24;
    let offsetY = 0;

    col.forEach((card, idx) => {
      const isTop = idx === col.length - 1;
      const cardEl = createCardEl(card, {
        compactTop: card.faceUp && !isTop,
        onClick: card.faceUp
          ? (el) => handleCardTap({ zone: 'tableau', colIndex: cIdx, cardIndex: idx }, el)
          : undefined
      });
      cardEl.style.position = 'absolute';
      cardEl.style.top = `${offsetY}px`;
      cardEl.style.left = '0';
      cardEl.style.zIndex = String(idx + 1);
      colEl.appendChild(cardEl);
      offsetY += card.faceUp ? upStep : downStep;
    });

    const lastStep = col[col.length - 1].faceUp ? upStep : downStep;
    colEl.style.minHeight = `${cardH + Math.max(0, offsetY - lastStep)}px`;
  });

  if (animate) {
    animateCardPositions(prevPositions, movedIds);
  }
  updateGameHud();
}

// ─── Game Timer & Actions ────────────────────────────────────────
function stopTimer() {
  if (timerIntervalId) {
    clearInterval(timerIntervalId);
    timerIntervalId = null;
  }
}

function startTimerIfNeeded() {
  if (gameStartedClock || !gameState || gameState.won) return;
  gameStartedClock = true;
  gameStartMs = Date.now() - elapsedSec * 1000;
  stopTimer();
  timerIntervalId = setInterval(() => {
    if (!gameState || gameState.won) {
      stopTimer();
      return;
    }
    elapsedSec = Math.max(0, Math.floor((Date.now() - gameStartMs) / 1000));
    updateGameHud();
  }, 500);
}

function pushUndoSnapshot() {
  undoStack.push(cloneState(gameState));
  if (undoStack.length > 80) undoStack.shift();
}

function shakeCardElement(el) {
  if (!el) return;
  el.classList.remove('is-shaking');
  void el.offsetWidth;
  el.classList.add('is-shaking');
  setTimeout(() => el.classList.remove('is-shaking'), 260);
}

function handleStockClick() {
  if (!gameState || gameState.won || autoCompleting) return;
  startTimerIfNeeded();
  const snapshot = cloneState(gameState);
  const res = drawFromStock(gameState);
  if (!res.moved) return;
  undoStack.push(snapshot);
  if (undoStack.length > 80) undoStack.shift();
  gameState = res.state;
  playCardMoveSound(false);
  renderBoard(true, res.cardId ? [res.cardId] : []);
}

function handleCardTap(source, el) {
  if (!gameState || gameState.won || autoCompleting) return;
  startTimerIfNeeded();
  const snapshot = cloneState(gameState);
  const res = performAutoMove(gameState, source);
  if (!res.moved) {
    playInvalidSound();
    shakeCardElement(el);
    return;
  }

  undoStack.push(snapshot);
  if (undoStack.length > 80) undoStack.shift();
  gameState = res.state;

  const topRank =
    res.toFoundation && res.target
      ? gameState.foundations[res.target.foundationIndex]?.length || 1
      : 1;
  playCardMoveSound(res.toFoundation, topRank);
  renderBoard(true, res.movedCardIds || []);

  if (res.won) {
    handleVictory();
  }
}

function handleUndo() {
  if (!gameState || gameState.won || autoCompleting || undoStack.length === 0) return;
  gameState = undoStack.pop();
  playCardMoveSound(false);
  renderBoard(true, []);
}

function stopAutoComplete() {
  autoCompleting = false;
  if (autoCompleteTimerId) {
    clearTimeout(autoCompleteTimerId);
    autoCompleteTimerId = null;
  }
}

function runAutoCompleteStep() {
  if (!gameState || gameState.won) {
    stopAutoComplete();
    return;
  }
  const move = findNextAutoCompleteMove(gameState);
  if (!move) {
    stopAutoComplete();
    updateGameHud();
    return;
  }
  const res = applyMove(gameState, move.source, move.target);
  if (!res.moved) {
    stopAutoComplete();
    updateGameHud();
    return;
  }
  gameState = res.state;
  const fRank = gameState.foundations[move.target.foundationIndex]?.length || 1;
  playCardMoveSound(true, fRank);
  renderBoard(true, res.movedCardIds || []);

  if (res.won) {
    stopAutoComplete();
    handleVictory();
    return;
  }
  autoCompleteTimerId = setTimeout(runAutoCompleteStep, 95);
}

function handleAutoComplete() {
  if (!gameState || gameState.won || autoCompleting || !canAutoComplete(gameState)) return;
  startTimerIfNeeded();
  autoCompleting = true;
  updateGameHud();
  runAutoCompleteStep();
}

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

async function handleVictory() {
  stopTimer();
  stopAutoComplete();
  playWinChime();

  const localScore = computeLiveScore(gameState, elapsedSec);
  winFinalScore = localScore.totalScore;
  winFinalTimeSec = Math.max(1, elapsedSec);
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

function refreshClaimButtonState() {
  const claimBtn = document.getElementById('btnWinClaimEnergy');
  if (!claimBtn) return;
  if (isClaimingAd || winSaving) return;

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

async function startNewSolitaireGame() {
  stopTimer();
  stopAutoComplete();
  hideWinModal();
  setWinMessage('', '');
  winClaimed = false;
  winSaving = false;
  isClaimingAd = false;
  undoStack = [];
  elapsedSec = 0;
  gameStartedClock = false;
  sessionId = null;

  gameState = createInitialGame();
  renderBoard(false);
  updateGameHud();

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
      showNotice(err?.message || 'Sesi server tidak aktif (offline).', true);
    });
}

function enterPlayMode() {
  const overlay = document.getElementById('solitaireGameOverlay');
  if (!overlay) return;
  const vp = getViewportMeta();
  if (vp) vp.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1');
  document.body.classList.add('minigame-playing');
  overlay.style.display = 'flex';
  overlay.setAttribute('aria-hidden', 'false');
  window.scrollTo({ top: 0, behavior: 'auto' });

  startNewSolitaireGame();
  loadLeaderboard('game', activePeriodGame);
}

function exitPlayMode() {
  stopTimer();
  stopAutoComplete();
  hideWinModal();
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
  document.getElementById('btnPlaySolitaire')?.addEventListener('click', enterPlayMode);
  document.getElementById('btnOpenHubLeaderboard')?.addEventListener('click', () => {
    document.getElementById('hubLeaderboardSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.getElementById('btnSolBack')?.addEventListener('click', exitPlayMode);
  document.getElementById('solStockSlot')?.addEventListener('click', handleStockClick);
  document.getElementById('btnSolUndo')?.addEventListener('click', handleUndo);
  document.getElementById('btnSolNewGame')?.addEventListener('click', startNewSolitaireGame);
  document.getElementById('btnSolAutoComplete')?.addEventListener('click', handleAutoComplete);

  document.getElementById('btnSolMute')?.addEventListener('click', (e) => {
    soundMuted = !soundMuted;
    e.currentTarget.textContent = soundMuted ? '🔇' : '🔊';
  });

  document.getElementById('btnJumpGameLeaderboard')?.addEventListener('click', () => {
    document.getElementById('gameLeaderboardSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  document.getElementById('btnWinClaimEnergy')?.addEventListener('click', handleWinClaimEnergy);
  document.getElementById('btnWinPlayAgain')?.addEventListener('click', startNewSolitaireGame);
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
    currentUser = user;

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
