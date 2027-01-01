// FreeCell rules engine. Pure and deterministic like the other engines:
// state in, new state out, null for an illegal move. All 52 cards start face
// up across eight columns; four open cells hold one card each; four
// foundations build Ace to King by suit.

import { mulberry32, shuffle, createDeck, rankOf, suitOf, isRed } from './rules.js';

export function newGame(seed = Date.now() >>> 0) {
  const s = seed >>> 0;
  const deck = shuffle(createDeck(), mulberry32(s));
  const tableau = Array.from({ length: 8 }, () => []);
  deck.forEach((card, i) => {
    tableau[i % 8].push({ id: card.id, faceUp: true });
  });
  return { seed: s, cells: [null, null, null, null], foundations: [[], [], [], []], tableau };
}

export function cloneState(state) {
  return {
    seed: state.seed,
    cells: state.cells.map(card => (card ? { ...card } : null)),
    foundations: state.foundations.map(pile => pile.map(card => ({ ...card }))),
    tableau: state.tableau.map(column => column.map(card => ({ ...card }))),
  };
}

// A movable run: descending by one in alternating colours, all face up.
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

export function freeCells(state) {
  return state.cells.filter(card => card === null).length;
}

// The longest run that may move at once: one more than the open cells,
// doubled for every empty column that is neither the source nor destination.
export function maxRunSize(state, { source = -1, destination = -1 } = {}) {
  const empties = state.tableau.reduce(
    (n, column, i) => (column.length === 0 && i !== source && i !== destination ? n + 1 : n),
    0,
  );
  return (freeCells(state) + 1) * Math.pow(2, empties);
}

export function canStack(state, card, column) {
  const target = state.tableau[column];
  if (!target) return false;
  if (!target.length) return true;
  const top = target[target.length - 1];
  return top.faceUp && isRed(top.id) !== isRed(card.id) && rankOf(top.id) === rankOf(card.id) + 1;
}

export function canPlaceOnFoundation(state, cardId) {
  const pile = state.foundations[suitOf(cardId)];
  const top = pile.length ? pile[pile.length - 1] : null;
  return top ? rankOf(top.id) + 1 === rankOf(cardId) : rankOf(cardId) === 0;
}

export function isWon(state) {
  return state.foundations.every(pile => pile.length === 13);
}

export function applyMove(state, move) {
  if (!state || !move) return null;
  const s = cloneState(state);

  switch (move.type) {
    case 'tableauToCell': {
      const column = s.tableau[move.column];
      if (!column || !column.length) return null;
      const top = column.length - 1;
      if (move.cardIndex != null && move.cardIndex !== top) return null;
      const slot = s.cells.findIndex(cell => cell === null);
      if (slot < 0) return null;
      s.cells[slot] = column.pop();
      return s;
    }

    case 'cellToTableau': {
      const card = s.cells[move.cell];
      if (!card) return null;
      if (!canStack(s, card, move.column)) return null;
      s.cells[move.cell] = null;
      s.tableau[move.column].push(card);
      return s;
    }

    case 'cellToFoundation': {
      const card = s.cells[move.cell];
      if (!card || !canPlaceOnFoundation(s, card.id)) return null;
      s.cells[move.cell] = null;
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
      if (run.length > maxRunSize(s, { source: from, destination: to })) return null;
      if (!canStack(s, run[0], to)) return null;
      column.splice(cardIndex);
      target.push(...run);
      return s;
    }

    case 'tableauToFoundation': {
      const column = s.tableau[move.column];
      if (!column || !column.length) return null;
      const top = column.length - 1;
      if (move.cardIndex != null && move.cardIndex !== top) return null;
      const card = column[top];
      if (!canPlaceOnFoundation(s, card.id)) return null;
      column.pop();
      s.foundations[suitOf(card.id)].push(card);
      return s;
    }

    default:
      return null;
  }
}

// Points earned by a move; the shared time and undo penalties are applied by
// the game shell.
export function scoreDelta(before, after, move) {
  if (!before || !after || !move) return 0;
  if (move.type === 'tableauToFoundation' || move.type === 'cellToFoundation') return 10;
  return 0;
}

// The most useful legal move, in the style of the other engines: a card home
// first, then a run onto the card it needs, then an empty-column landing, and
// finally parking a card in a free cell when nothing better exists.
export function findHint(state) {
  if (!state || isWon(state)) return null;
  let best = null;
  const consider = (score, move, cardIds, target) => {
    if (!best || score > best.score) best = { score, move, cardIds, target };
  };

  state.tableau.forEach((column, col) => {
    const top = column[column.length - 1];
    if (top && canPlaceOnFoundation(state, top.id)) {
      consider(100, { type: 'tableauToFoundation', column: col, cardIndex: column.length - 1 },
        [top.id], { pile: 'foundation', index: suitOf(top.id) });
    }
  });
  state.cells.forEach((card, cell) => {
    if (card && canPlaceOnFoundation(state, card.id)) {
      consider(95, { type: 'cellToFoundation', cell }, [card.id],
        { pile: 'foundation', index: suitOf(card.id) });
    }
  });

  state.tableau.forEach((column, from) => {
    for (let i = 0; i < column.length; i++) {
      const run = column.slice(i);
      if (!isRun(run)) continue;
      state.tableau.forEach((target, to) => {
        if (to === from) return;
        if (!canStack(state, run[0], to)) return;
        if (run.length > maxRunSize(state, { source: from, destination: to })) return;
        const empty = !target.length;
        if (empty && i === 0) return; // shifting a whole column helps nothing
        consider(empty ? 40 : 70, { type: 'tableauToTableau', from, to, cardIndex: i },
          run.map(card => card.id), { pile: 'tableau', index: to });
      });
    }
  });

  if (freeCells(state) > 0) {
    state.tableau.forEach((column, col) => {
      const top = column[column.length - 1];
      if (top) {
        consider(20, { type: 'tableauToCell', column: col, cardIndex: column.length - 1 },
          [top.id], { pile: 'cell', index: state.cells.findIndex(cell => cell === null) });
      }
    });
  }

  return best;
}

// The next card that can go home, from a column or a free cell; null when
// nothing is left to send. Used by auto-play, which stays conservative here:
// it only sends cards home and never rearranges the tableau on its own.
export function findAutoMove(state) {
  if (!state || isWon(state)) return null;
  for (let col = 0; col < state.tableau.length; col++) {
    const column = state.tableau[col];
    const top = column[column.length - 1];
    if (top && canPlaceOnFoundation(state, top.id)) {
      return { type: 'tableauToFoundation', column: col, cardIndex: column.length - 1 };
    }
  }
  for (let cell = 0; cell < state.cells.length; cell++) {
    const card = state.cells[cell];
    if (card && canPlaceOnFoundation(state, card.id)) {
      return { type: 'cellToFoundation', cell };
    }
  }
  return null;
}
