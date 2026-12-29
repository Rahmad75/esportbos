// Pure Klondike Solitaire (Draw-1) Engine for Solitaire Nusantara
// Zero DOM dependencies so rules can be verified in Node directly.

export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
export const SUIT_SYMBOLS = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣'
};
export const SUIT_COLORS = {
  spades: 'black',
  hearts: 'red',
  diamonds: 'red',
  clubs: 'black'
};
export const RANK_LABELS = {
  1: 'A',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K'
};

export const PAR_TIME_SECONDS = 600;
export const POINTS_PER_FOUNDATION_CARD = 10;

export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank += 1) {
      deck.push({
        id: `${suit}-${rank}`,
        suit,
        rank,
        color: SUIT_COLORS[suit],
        faceUp: false
      });
    }
  }
  return deck;
}

export function shuffleDeck(deck, rng = Math.random) {
  const arr = deck.map((c) => ({ ...c }));
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function cloneState(state) {
  return {
    stock: state.stock.map((c) => ({ ...c })),
    waste: state.waste.map((c) => ({ ...c })),
    foundations: state.foundations.map((pile) => pile.map((c) => ({ ...c }))),
    tableau: state.tableau.map((col) => col.map((c) => ({ ...c }))),
    moves: state.moves,
    recycles: state.recycles,
    won: state.won
  };
}

export function createInitialGame(rng = Math.random) {
  const deck = shuffleDeck(createDeck(), rng);
  const tableau = [[], [], [], [], [], [], []];
  let idx = 0;
  for (let col = 0; col < 7; col += 1) {
    for (let row = 0; row <= col; row += 1) {
      const card = { ...deck[idx], faceUp: row === col };
      tableau[col].push(card);
      idx += 1;
    }
  }
  const stock = deck.slice(idx).map((c) => ({ ...c, faceUp: false }));
  return {
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    moves: 0,
    recycles: 0,
    won: false
  };
}

export function canMoveToFoundation(card, foundationPile) {
  if (!card) return false;
  if (!foundationPile || foundationPile.length === 0) {
    return card.rank === 1;
  }
  const top = foundationPile[foundationPile.length - 1];
  return top.suit === card.suit && card.rank === top.rank + 1;
}

export function canMoveToTableau(card, targetCol) {
  if (!card) return false;
  if (!targetCol || targetCol.length === 0) {
    return card.rank === 13;
  }
  const top = targetCol[targetCol.length - 1];
  if (!top.faceUp) return false;
  return top.color !== card.color && card.rank === top.rank - 1;
}

export function getFoundationCount(state) {
  return state.foundations.reduce((sum, pile) => sum + pile.length, 0);
}

export function computeLiveScore(state, elapsedSec = 0) {
  const fCount = getFoundationCount(state);
  const base = fCount * POINTS_PER_FOUNDATION_CARD;
  const clampedElapsed = Math.max(0, Math.floor(Number(elapsedSec || 0)));
  const timeBonusRemaining = Math.max(0, PAR_TIME_SECONDS - Math.min(PAR_TIME_SECONDS, clampedElapsed));
  return {
    foundationCount: fCount,
    baseScore: base,
    timeBonusRemaining,
    totalScore: base + (state.won ? timeBonusRemaining : 0)
  };
}

export function isGameWon(state) {
  return getFoundationCount(state) === 52;
}

export function canAutoComplete(state) {
  if (state.won) return false;
  if (state.stock.length > 0 || state.waste.length > 0) return false;
  for (const col of state.tableau) {
    for (const card of col) {
      if (!card.faceUp) return false;
    }
  }
  return true;
}

export function drawFromStock(state) {
  const next = cloneState(state);
  if (next.won) return { state, moved: false, action: 'none' };

  if (next.stock.length > 0) {
    const card = next.stock.pop();
    card.faceUp = true;
    next.waste.push(card);
    next.moves += 1;
    return {
      state: next,
      moved: true,
      action: 'draw',
      cardId: card.id
    };
  }

  if (next.waste.length > 0) {
    next.stock = next.waste
      .slice()
      .reverse()
      .map((c) => ({ ...c, faceUp: false }));
    next.waste = [];
    next.recycles += 1;
    next.moves += 1;
    return {
      state: next,
      moved: true,
      action: 'recycle'
    };
  }

  return { state, moved: false, action: 'none' };
}

function flipTopTableauCard(col) {
  if (col.length > 0 && !col[col.length - 1].faceUp) {
    col[col.length - 1].faceUp = true;
    return col[col.length - 1].id;
  }
  return null;
}

// Find the best automatic move destination for a tapped card/stack.
// Priority:
// 1. Foundation (only for single top card)
// 2. Non-empty tableau column (alternating color, descending rank)
// 3. Empty tableau column (only for King, avoid pointless King-from-empty-base moves)
export function findBestMove(state, source) {
  if (!source) return null;

  let movingCards = [];
  let isSingleTop = false;
  let fromCardIndex = -1;

  if (source.zone === 'waste') {
    if (state.waste.length === 0) return null;
    movingCards = [state.waste[state.waste.length - 1]];
    isSingleTop = true;
  } else if (source.zone === 'tableau') {
    const col = state.tableau[source.colIndex];
    if (!col || col.length === 0) return null;
    const idx = typeof source.cardIndex === 'number' ? source.cardIndex : col.length - 1;
    if (idx < 0 || idx >= col.length) return null;
    if (!col[idx].faceUp) return null;
    movingCards = col.slice(idx);
    isSingleTop = idx === col.length - 1;
    fromCardIndex = idx;
  } else if (source.zone === 'foundation') {
    const pile = state.foundations[source.foundationIndex];
    if (!pile || pile.length === 0) return null;
    movingCards = [pile[pile.length - 1]];
    isSingleTop = true;
  } else {
    return null;
  }

  const lead = movingCards[0];

  // 1. Try Foundation first (if single card and not already on a foundation)
  if (isSingleTop && source.zone !== 'foundation') {
    for (let f = 0; f < 4; f += 1) {
      if (canMoveToFoundation(lead, state.foundations[f])) {
        return {
          zone: 'foundation',
          foundationIndex: f,
          cardCount: 1,
          cardId: lead.id
        };
      }
    }
  }

  // 2. Try non-empty tableau columns
  for (let c = 0; c < 7; c += 1) {
    if (source.zone === 'tableau' && source.colIndex === c) continue;
    const targetCol = state.tableau[c];
    if (targetCol.length > 0 && canMoveToTableau(lead, targetCol)) {
      return {
        zone: 'tableau',
        colIndex: c,
        cardCount: movingCards.length,
        cardId: lead.id
      };
    }
  }

  // 3. Try empty tableau column (only if King and meaningful move)
  if (lead.rank === 13) {
    const isAlreadyBaseKing = source.zone === 'tableau' && fromCardIndex === 0;
    if (!isAlreadyBaseKing) {
      for (let c = 0; c < 7; c += 1) {
        if (source.zone === 'tableau' && source.colIndex === c) continue;
        if (state.tableau[c].length === 0) {
          return {
            zone: 'tableau',
            colIndex: c,
            cardCount: movingCards.length,
            cardId: lead.id
          };
        }
      }
    }
  }

  return null;
}

export function applyMove(state, source, target) {
  if (!source || !target || state.won) return { state, moved: false };
  const next = cloneState(state);

  let movingCards = [];
  if (source.zone === 'waste') {
    if (next.waste.length === 0) return { state, moved: false };
    movingCards = [next.waste[next.waste.length - 1]];
  } else if (source.zone === 'tableau') {
    const col = next.tableau[source.colIndex];
    if (!col || col.length === 0) return { state, moved: false };
    const idx = typeof source.cardIndex === 'number' ? source.cardIndex : col.length - 1;
    if (idx < 0 || idx >= col.length || !col[idx].faceUp) return { state, moved: false };
    movingCards = col.slice(idx);
  } else if (source.zone === 'foundation') {
    const pile = next.foundations[source.foundationIndex];
    if (!pile || pile.length === 0) return { state, moved: false };
    movingCards = [pile[pile.length - 1]];
  } else {
    return { state, moved: false };
  }

  const lead = movingCards[0];

  if (target.zone === 'foundation') {
    if (movingCards.length !== 1) return { state, moved: false };
    const destPile = next.foundations[target.foundationIndex];
    if (!destPile || !canMoveToFoundation(lead, destPile)) return { state, moved: false };
  } else if (target.zone === 'tableau') {
    const destCol = next.tableau[target.colIndex];
    if (!destCol || !canMoveToTableau(lead, destCol)) return { state, moved: false };
    if (source.zone === 'tableau' && source.colIndex === target.colIndex) return { state, moved: false };
  } else {
    return { state, moved: false };
  }

  // Remove from source
  let flippedCardId = null;
  if (source.zone === 'waste') {
    next.waste.pop();
  } else if (source.zone === 'tableau') {
    const col = next.tableau[source.colIndex];
    const idx = typeof source.cardIndex === 'number' ? source.cardIndex : col.length - 1;
    col.splice(idx);
    flippedCardId = flipTopTableauCard(col);
  } else if (source.zone === 'foundation') {
    next.foundations[source.foundationIndex].pop();
  }

  // Add to target
  if (target.zone === 'foundation') {
    next.foundations[target.foundationIndex].push(movingCards[0]);
  } else {
    next.tableau[target.colIndex].push(...movingCards);
  }

  next.moves += 1;
  next.won = isGameWon(next);
  return {
    state: next,
    moved: true,
    movedCardIds: movingCards.map((c) => c.id),
    flippedCardId,
    toFoundation: target.zone === 'foundation',
    won: next.won
  };
}

export function performAutoMove(state, source) {
  const best = findBestMove(state, source);
  if (!best) return { state, moved: false };
  return {
    ...applyMove(state, source, best),
    target: best
  };
}

export function findNextAutoCompleteMove(state) {
  for (let c = 0; c < 7; c += 1) {
    const col = state.tableau[c];
    if (col.length === 0) continue;
    const top = col[col.length - 1];
    for (let f = 0; f < 4; f += 1) {
      if (canMoveToFoundation(top, state.foundations[f])) {
        return {
          source: { zone: 'tableau', colIndex: c, cardIndex: col.length - 1 },
          target: { zone: 'foundation', foundationIndex: f }
        };
      }
    }
  }
  return null;
}
