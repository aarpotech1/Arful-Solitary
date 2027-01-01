// Spider solitaire rules engine. Pure and deterministic like the Klondike
// engine: state in, new state out, null for an illegal move.

import { mulberry32, shuffle } from './rules.js';

export const SPIDER_FOUNDATIONS = 8; // completed King-to-Ace runs needed to win

// 104 cards for one, two or four suits.
export function spiderDeck(suits = 1) {
  const pool = suits === 1 ? [0] : suits === 2 ? [0, 1] : [0, 1, 2, 3];
  const copies = 104 / (pool.length * 13);
  const cards = [];
  let id = 0;
  for (const suit of pool) {
    for (let copy = 0; copy < copies; copy++) {
      for (let rank = 0; rank < 13; rank++) {
        cards.push({ id: id++, suit, rank, faceUp: false });
      }
    }
  }
  return cards;
}

export function newGame(seed = Date.now() >>> 0, suits = 1) {
  const s = seed >>> 0;
  const suitMode = suits === 4 ? 4 : suits === 2 ? 2 : 1;
  const deck = shuffle(spiderDeck(suitMode), mulberry32(s));

  const tableau = [];
  let next = 0;
  for (let col = 0; col < 10; col++) {
    const count = col < 4 ? 6 : 5;
    const column = [];
    for (let i = 0; i < count; i++) {
      const card = deck[next++];
      column.push({ id: card.id, suit: card.suit, rank: card.rank, faceUp: i === count - 1 });
    }
    tableau.push(column);
  }

  const stock = deck.slice(next).map(c => ({ id: c.id, suit: c.suit, rank: c.rank, faceUp: false }));
  return { seed: s, suits: suitMode, stock, tableau, foundations: [] };
}

export function cloneState(state) {
  return {
    seed: state.seed,
    suits: state.suits,
    stock: state.stock.map(c => ({ ...c })),
    tableau: state.tableau.map(column => column.map(c => ({ ...c }))),
    foundations: state.foundations.slice(),
  };
}

// A run that may move as a unit: same suit, descending by one, all face up.
export function isSameSuitRun(cards) {
  if (!cards.length) return false;
  for (let i = 0; i < cards.length; i++) {
    if (!cards[i].faceUp) return false;
    if (i > 0) {
      const above = cards[i - 1];
      const below = cards[i];
      if (above.rank !== below.rank + 1 || above.suit !== below.suit) return false;
    }
  }
  return true;
}

// Any card or run may land on a card one rank higher, whatever its suit, or
// on an empty column.
export function canStackOnTableau(state, card, column) {
  const target = state.tableau[column];
  if (!target) return false;
  if (!target.length) return true;
  const top = target[target.length - 1];
  return top.faceUp && top.rank === card.rank + 1;
}

export function dealsRemaining(state) {
  return Math.floor(state.stock.length / 10);
}

export function canDeal(state) {
  return state.stock.length >= 10 && state.tableau.every(column => column.length > 0);
}

export function isWon(state) {
  return state.foundations.length >= SPIDER_FOUNDATIONS;
}

// Clear any completed King-to-Ace same-suit run sitting on top of a column.
function flushCompleted(s) {
  for (const column of s.tableau) {
    while (column.length >= 13) {
      const run = column.slice(column.length - 13);
      if (!isSameSuitRun(run)) break;
      if (run[0].rank !== 12) break;
      const suit = run[0].suit;
      column.splice(column.length - 13, 13);
      s.foundations.push(suit);
      const top = column[column.length - 1];
      if (top && !top.faceUp) top.faceUp = true;
    }
  }
}

export function applyMove(state, move) {
  if (!state || !move) return null;
  const s = cloneState(state);

  switch (move.type) {
    case 'deal': {
      if (s.stock.length < 10) return null;
      if (s.tableau.some(column => column.length === 0)) return null;
      for (let col = 0; col < 10; col++) {
        const card = s.stock.pop();
        card.faceUp = true;
        s.tableau[col].push(card);
      }
      flushCompleted(s);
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
      if (!isSameSuitRun(run)) return null;
      if (!canStackOnTableau(s, run[0], to)) return null;
      column.splice(cardIndex);
      target.push(...run);
      const top = column[column.length - 1];
      if (top && !top.faceUp) top.faceUp = true;
      flushCompleted(s);
      return s;
    }

    default:
      return null;
  }
}

export function scoreDelta(before, after, move) {
  if (!before || !after || !move) return 0;
  let points = 0;
  const completed = after.foundations.length - before.foundations.length;
  if (completed > 0) points += completed * 100;

  let beforeUp = 0;
  let afterUp = 0;
  for (const column of before.tableau) for (const card of column) if (card.faceUp) beforeUp++;
  for (const column of after.tableau) for (const card of column) if (card.faceUp) afterUp++;
  const flips = afterUp - beforeUp;
  if (flips > 0) points += flips * 5;

  return points;
}
