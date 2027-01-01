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

export function newGame(seed = Date.now() >>> 0) {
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
  return { seed: s, stock, waste: [], foundations: [[], [], [], []], tableau };
}

export function cloneState(state) {
  return {
    seed: state.seed,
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
      if (s.stock.length) {
        const card = s.stock.pop();
        card.faceUp = true;
        s.waste.push(card);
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
