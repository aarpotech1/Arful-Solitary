// Deterministic Klondike rules engine.
// State is plain data and every function here is pure: a move returns a new
// state, or null when the move is illegal. Nothing in this file touches the DOM.

export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANK_LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUIT_SYMBOLS = ['\u2660', '\u2665', '\u2666', '\u2663'];

export const suitOf = id => Math.floor(id / 13);
export const rankOf = id => id % 13;
export const isRed = id => suitOf(id) === 1 || suitOf(id) === 2;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDeck() {
  const deck = [];
  for (let id = 0; id < 52; id++) deck.push({ id, faceUp: false });
  return deck;
}

export function shuffle(cards, rand) {
  const out = cards.map(c => ({ ...c }));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Seed for a calendar day, so every player of the daily deal gets the same board.
export function dailySeed(date = new Date()) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

// Seed for an ISO week (year * 100 + week number), so every player gets the
// same weekly challenge board, whatever day of that week they open the game.
export function weeklySeed(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = (d.getUTCDay() + 6) % 7; // Monday is 0
  d.setUTCDate(d.getUTCDate() - dayNum + 3); // the Thursday of this ISO week
  const isoYear = d.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(isoYear, 0, 4));
  firstThursday.setUTCDate(firstThursday.getUTCDate() - ((firstThursday.getUTCDay() + 6) % 7) + 3);
  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
  return isoYear * 100 + week;
}

// The Monday that starts the ISO week containing `date`, in local time.
export function weekStart(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

// Seed for a calendar month (year * 100 + month number), so every player
// gets the same monthly challenge board all month long.
export function monthlySeed(date = new Date()) {
  return date.getFullYear() * 100 + (date.getMonth() + 1);
}

export function newGame(seed = Date.now() >>> 0, drawCount = 1) {
  const s = seed >>> 0;
  const rand = mulberry32(s);
  const deck = shuffle(createDeck(), rand);
  let next = 0;
  const tableau = [];
  for (let col = 0; col < 7; col++) {
    const column = [];
    for (let row = 0; row <= col; row++) {
      const card = deck[next++];
      column.push({ id: card.id, faceUp: row === col });
    }
    tableau.push(column);
  }
  const stock = deck.slice(next).map(c => ({ id: c.id, faceUp: false }));
  return {
    seed: s,
    drawCount: drawCount === 3 ? 3 : 1,
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
  };
}

export function cloneState(state) {
  return {
    seed: state.seed,
    drawCount: state.drawCount || 1,
    stock: state.stock.map(c => ({ ...c })),
    waste: state.waste.map(c => ({ ...c })),
    foundations: state.foundations.map(pile => pile.map(c => ({ ...c }))),
    tableau: state.tableau.map(column => column.map(c => ({ ...c }))),
  };
}

export function topCard(pile) {
  return pile.length ? pile[pile.length - 1] : null;
}

export function isRun(cards) {
  if (!cards.length) return false;
  for (let i = 0; i < cards.length; i++) {
    if (!cards[i].faceUp) return false;
    if (i > 0) {
      const above = cards[i - 1].id;
      const below = cards[i].id;
      if (rankOf(above) !== rankOf(below) + 1) return false;
      if (isRed(above) === isRed(below)) return false;
    }
  }
  return true;
}

export function canStackOnTableau(state, cardId, column) {
  const target = state.tableau[column];
  if (!target) return false;
  if (!target.length) return rankOf(cardId) === 12;
  const top = target[target.length - 1];
  return top.faceUp && isRed(top.id) !== isRed(cardId) && rankOf(top.id) === rankOf(cardId) + 1;
}

export function canPlaceOnFoundation(state, cardId) {
  const foundation = state.foundations[suitOf(cardId)];
  const top = topCard(foundation);
  return top ? rankOf(top.id) + 1 === rankOf(cardId) : rankOf(cardId) === 0;
}

export function isWon(state) {
  return state.foundations.every(pile => pile.length === 13);
}

function flipTop(column) {
  const top = topCard(column);
  if (top && !top.faceUp) top.faceUp = true;
}

export function applyMove(state, move) {
  if (!state || !move) return null;
  const s = cloneState(state);

  switch (move.type) {
    case 'draw': {
      const drawCount = s.drawCount || 1;
      if (s.stock.length) {
        const take = Math.min(drawCount, s.stock.length);
        for (let i = 0; i < take; i++) {
          const card = s.stock.pop();
          card.faceUp = true;
          s.waste.push(card);
        }
        return s;
      }
      if (!s.waste.length) return null;
      for (let i = s.waste.length - 1; i >= 0; i--) {
        const card = s.waste[i];
        card.faceUp = false;
        s.stock.push(card);
      }
      s.waste = [];
      return s;
    }

    case 'wasteToTableau': {
      const card = topCard(s.waste);
      if (!card || !canStackOnTableau(s, card.id, move.column)) return null;
      s.waste.pop();
      s.tableau[move.column].push(card);
      return s;
    }

    case 'wasteToFoundation': {
      const card = topCard(s.waste);
      if (!card || !canPlaceOnFoundation(s, card.id)) return null;
      s.waste.pop();
      s.foundations[suitOf(card.id)].push(card);
      return s;
    }

    case 'tableauToTableau': {
      const { from, to, cardIndex } = move;
      if (from === to) return null;
      const column = s.tableau[from];
      const target = s.tableau[to];
      if (!column || !target) return null;
      if (cardIndex < 0 || cardIndex >= column.length) return null;
      const run = column.slice(cardIndex);
      if (!isRun(run)) return null;
      if (!canStackOnTableau(s, run[0].id, to)) return null;
      column.splice(cardIndex);
      target.push(...run);
      flipTop(column);
      return s;
    }

    case 'tableauToFoundation': {
      const column = s.tableau[move.column];
      if (!column || !column.length) return null;
      const top = column.length - 1;
      if (move.cardIndex != null && move.cardIndex !== top) return null;
      const card = column[top];
      if (!card.faceUp || !canPlaceOnFoundation(s, card.id)) return null;
      column.pop();
      s.foundations[suitOf(card.id)].push(card);
      flipTop(column);
      return s;
    }

    case 'foundationToTableau': {
      const foundation = s.foundations[move.suit];
      if (!foundation) return null;
      const card = topCard(foundation);
      if (!card || !canStackOnTableau(s, card.id, move.column)) return null;
      foundation.pop();
      s.tableau[move.column].push(card);
      return s;
    }

    default:
      return null;
  }
}

// Standard Klondike scoring. Time and undo penalties are applied by the game
// loop; this table covers the points a single board move is worth.
export const SCORE = {
  wasteToTableau: 5,
  wasteToFoundation: 10,
  tableauToFoundation: 10,
  foundationToTableau: -15,
  flip: 5,
  undo: -2,
  redeal: -100,
  redealDrawThree: -20,
};

function faceUpInTableau(state) {
  let count = 0;
  for (const column of state.tableau) {
    for (const card of column) if (card.faceUp) count++;
  }
  return count;
}

// Points earned (or lost) by moving from `before` to `after` with `move`.
export function scoreDelta(before, after, move) {
  if (!before || !after || !move) return 0;
  let points = 0;

  switch (move.type) {
    case 'draw':
      if (before.stock.length === 0 && before.waste.length > 0) {
        points += (before.drawCount === 3) ? SCORE.redealDrawThree : SCORE.redeal;
      }
      break;
    case 'wasteToTableau':
      points += SCORE.wasteToTableau;
      break;
    case 'foundationToTableau':
      points += SCORE.foundationToTableau;
      break;
    case 'wasteToFoundation':
      points += SCORE.wasteToFoundation;
      break;
    case 'tableauToFoundation':
      points += SCORE.tableauToFoundation;
      break;
    default:
      break;
  }

  const flips = faceUpInTableau(after) - faceUpInTableau(before);
  if (flips > 0) points += flips * SCORE.flip;

  return points;
}

// The most useful legal move on the board, or null if the game is stuck.
// Higher scores are better moves: sending cards to a foundation that uncovers
// a hidden card beats one that does not, and so on down to drawing.
export function findHint(state) {
  if (!state || isWon(state)) return null;
  let best = null;
  const consider = (score, move, cardIds, target) => {
    if (!best || score > best.score) best = { score, move, cardIds, target };
  };

  const wasteTop = topCard(state.waste);
  if (wasteTop && canPlaceOnFoundation(state, wasteTop.id)) {
    consider(95, { type: 'wasteToFoundation' }, [wasteTop.id],
      { pile: 'foundation', index: suitOf(wasteTop.id) });
  }

  state.tableau.forEach((column, col) => {
    const top = topCard(column);
    if (top && top.faceUp && canPlaceOnFoundation(state, top.id)) {
      const uncovers = column.length > 1 && !column[column.length - 2].faceUp;
      consider(uncovers ? 115 : 100,
        { type: 'tableauToFoundation', column: col, cardIndex: column.length - 1 },
        [top.id], { pile: 'foundation', index: suitOf(top.id) });
    }
  });

  if (wasteTop) {
    state.tableau.forEach((column, col) => {
      if (canStackOnTableau(state, wasteTop.id, col)) {
        consider(column.length ? 80 : 55, { type: 'wasteToTableau', column: col },
          [wasteTop.id], { pile: 'tableau', index: col });
      }
    });
  }

  state.tableau.forEach((column, from) => {
    for (let i = 0; i < column.length; i++) {
      if (!column[i].faceUp) continue;
      const run = column.slice(i);
      if (!isRun(run)) continue;
      const uncovers = i > 0 && !column[i - 1].faceUp;
      state.tableau.forEach((target, to) => {
        if (to === from) return;
        if (!canStackOnTableau(state, column[i].id, to)) return;
        const empty = target.length === 0;
        if (empty && i === 0) return; // shifting a whole column into an empty spot helps nothing
        let score = empty ? 45 : 60;
        if (uncovers) score += 30;
        if (run.length > 1) score += 4;
        consider(score, { type: 'tableauToTableau', from, to, cardIndex: i },
          run.map(card => card.id), { pile: 'tableau', index: to });
      });
    }
  });

  if (state.stock.length > 0 || state.waste.length > 0) {
    const target = state.stock.length > 0
      ? { pile: 'stock', index: 0 }
      : { pile: 'waste', index: 0 };
    consider(10, { type: 'draw' }, [], target);
  }

  return best;
}

// The next card that can go to a foundation, else a draw; null when nothing
// is left to do. Used by auto-complete once no tableau card is face down.
export function findAutoMove(state) {
  if (!state || isWon(state)) return null;

  const wasteTop = topCard(state.waste);
  if (wasteTop && canPlaceOnFoundation(state, wasteTop.id)) {
    return { type: 'wasteToFoundation' };
  }

  for (let col = 0; col < state.tableau.length; col++) {
    const column = state.tableau[col];
    const top = topCard(column);
    if (top && top.faceUp && canPlaceOnFoundation(state, top.id)) {
      return { type: 'tableauToFoundation', column: col, cardIndex: column.length - 1 };
    }
  }

  if (state.stock.length > 0 || state.waste.length > 0) return { type: 'draw' };
  return null;
}
