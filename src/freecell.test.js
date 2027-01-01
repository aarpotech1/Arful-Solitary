// Headless checks for the FreeCell rules engine.

import * as freecell from './freecell-rules.js';
import { rankOf, suitOf } from './rules.js';

const SPADE = 0;
const HEART = 1;
const DIAMOND = 2;
const CLUB = 3;

const card = (suit, rank) => ({ id: suit * 13 + rank, faceUp: true });

const makeState = (parts = {}) => ({
  seed: 0,
  cells: parts.cells || [null, null, null, null],
  foundations: parts.foundations || [[], [], [], []],
  tableau: parts.tableau || Array.from({ length: 8 }, () => []),
});

export function runFreeCellTests() {
  const results = [];
  const check = (name, pass, detail = '') => results.push({ name, pass: !!pass, detail });

  // --- Deal ---------------------------------------------------------------
  const game = freecell.newGame(1234);
  check('the deal uses 52 cards over eight columns',
    game.tableau.reduce((n, col) => n + col.length, 0) === 52);
  check('the columns hold 7,7,7,7,6,6,6,6 cards',
    game.tableau.map(col => col.length).join() === '7,7,7,7,6,6,6,6');
  check('every card starts face up and cells are empty',
    game.tableau.every(col => col.every(c => c.faceUp))
    && game.cells.every(cell => cell === null));
  check('the deal is deterministic for a seed',
    JSON.stringify(game) === JSON.stringify(freecell.newGame(1234)));
  check('the deal uses all 52 ids once', (() => {
    const ids = game.tableau.flat().map(c => c.id).sort((a, b) => a - b);
    return ids.length === 52 && ids.every((id, i) => id === i);
  })());

  // --- Runs and capacity --------------------------------------------------
  check('a descending alternating-colour sequence is a run',
    freecell.isRun([card(SPADE, 9), card(HEART, 8), card(CLUB, 7)]));
  check('a same-colour descent is not a run',
    !freecell.isRun([card(SPADE, 9), card(CLUB, 8)]));
  check('a rise breaks a run', !freecell.isRun([card(SPADE, 8), card(HEART, 9)]));

  const st = makeState({
    cells: [card(SPADE, 3), null, null, null],
    tableau: [
      [card(HEART, 5), card(CLUB, 4)],
      [], [card(SPADE, 12)], [], [], [], [], [],
    ],
  });
  check('capacity grows with open cells and empty columns',
    freecell.maxRunSize(st) === (3 + 1) * 64); // six empty columns
  check('the destination and source columns are not double-counted',
    freecell.maxRunSize(st, { source: 0, destination: 1 }) === (3 + 1) * 32);
  check('a full cell row limits runs to one card when no column is empty', (() => {
    const packed = makeState({
      cells: [card(SPADE, 3), card(SPADE, 4), card(SPADE, 5), card(SPADE, 6)],
      tableau: [[card(HEART, 5), card(CLUB, 4)], [card(HEART, 9)], [card(DIAMOND, 9)],
        [card(SPADE, 11)], [card(DIAMOND, 11)], [card(CLUB, 11)], [card(HEART, 12)], [card(DIAMOND, 12)]],
    });
    return freecell.maxRunSize(packed, { source: 0, destination: 1 }) === 1;
  })());

  // --- Moves --------------------------------------------------------------
  let moved = freecell.applyMove(st, { type: 'tableauToCell', column: 0, cardIndex: 1 });
  check('a column top card parks in the first open cell',
    !!moved && moved.cells[1] && moved.cells[1].id === card(CLUB, 4).id
    && moved.tableau[0].length === 1);
  const noRoom = makeState({
    cells: [card(SPADE, 3), card(SPADE, 4), card(SPADE, 5), card(SPADE, 6)],
    tableau: [[card(HEART, 5)], [], [], [], [], [], [], []],
  });
  check('parking is refused when every cell is full',
    freecell.applyMove(noRoom, { type: 'tableauToCell', column: 0 }) === null);

  moved = freecell.applyMove(st, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 1 });
  check('a single card lands on an empty column',
    !!moved && moved.tableau[1].length === 1 && moved.tableau[0].length === 1);

  moved = freecell.applyMove(st, { type: 'tableauToTableau', from: 0, to: 3, cardIndex: 0 });
  check('a run moves as a unit onto an empty column',
    !!moved && moved.tableau[3].length === 2
    && moved.tableau[3][1].id === card(CLUB, 4).id && moved.tableau[0].length === 0);

  const longRun = makeState({
    cells: [card(SPADE, 3), card(SPADE, 4), null, null],
    tableau: [
      [card(SPADE, 9), card(HEART, 8), card(CLUB, 7)],
      [card(CLUB, 10)], [], [], [], [], [], [],
    ],
  });
  check('a run within the capacity moves onto the card it needs',
    freecell.applyMove(longRun, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 1 }) !== null);
  const crowded = makeState({
    cells: [card(SPADE, 3), card(SPADE, 4), card(SPADE, 5), card(SPADE, 6)],
    tableau: [
      [card(SPADE, 9), card(HEART, 8), card(CLUB, 7)],
      [card(CLUB, 10)], [card(DIAMOND, 10)], [card(SPADE, 10)],
      [card(HEART, 11)], [card(DIAMOND, 11)], [card(CLUB, 11)], [card(HEART, 12)],
    ],
  });
  check('a run longer than the capacity is refused',
    freecell.applyMove(crowded, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 1 }) === null);
  check('a same-colour stack cannot move together',
    freecell.applyMove(crowded, { type: 'tableauToTableau', from: 0, to: 2, cardIndex: 0 }) === null);

  moved = freecell.applyMove(st, { type: 'cellToTableau', cell: 0, column: 3 });
  check('a card leaves a cell onto the card it needs',
    !!moved && moved.cells[0] === null && moved.tableau[3].length === 1
    && moved.tableau[3][0].id === card(SPADE, 3).id);
  check('a cell card cannot land on a wrong rank',
    freecell.applyMove(st, { type: 'cellToTableau', cell: 0, column: 2 }) === null);

  const foundationState = makeState({
    foundations: [[card(SPADE, 0), card(SPADE, 1)], [], [], []],
    cells: [card(SPADE, 2), null, null, null],
    tableau: [[card(HEART, 2)], [], [], [], [], [], [], []],
  });
  moved = freecell.applyMove(foundationState, { type: 'cellToFoundation', cell: 0 });
  check('a cell card goes home on its own foundation',
    !!moved && moved.cells[0] === null && moved.foundations[0].length === 3);
  moved = freecell.applyMove(foundationState, { type: 'tableauToFoundation', column: 0 });
  check('a column top card goes home on its own foundation',
    !!moved && moved.tableau[0].length === 0 && moved.foundations[1].length === 1);
  check('an out-of-order card cannot go home',
    freecell.applyMove(makeState({
      tableau: [[card(HEART, 7)], [], [], [], [], [], [], []],
    }), { type: 'tableauToFoundation', column: 0 }) === null);

  check('a move never mutates the state it was given',
    st.tableau[0].length === 2 && st.cells[0] !== null);
  check('an unknown move type is rejected', freecell.applyMove(st, { type: 'nope' }) === null);

  // --- Win ----------------------------------------------------------------
  const wonState = makeState({
    foundations: [
      Array.from({ length: 13 }, (_, r) => card(SPADE, r)),
      Array.from({ length: 13 }, (_, r) => card(HEART, r)),
      Array.from({ length: 13 }, (_, r) => card(DIAMOND, r)),
      Array.from({ length: 13 }, (_, r) => card(CLUB, r)),
    ],
  });
  check('four full foundations win the game', freecell.isWon(wonState));
  check('three full foundations is not a win yet',
    !freecell.isWon(makeState({ foundations: wonState.foundations.slice(0, 3).concat([[]]) })));

  // --- Scoring ------------------------------------------------------------
  const scBefore = makeState({ tableau: [[card(HEART, 2)], [], [], [], [], [], [], []] });
  const scMove = { type: 'tableauToFoundation', column: 0, cardIndex: 0 };
  check('a card home scores 10',
    freecell.scoreDelta(scBefore, freecell.applyMove(scBefore, scMove), scMove) === 10);
  const scPlain = makeState({
    tableau: [[card(HEART, 5), card(CLUB, 4)], [], [], [], [], [], [], []],
  });
  const scPlainMove = { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 1 };
  check('a tableau move scores nothing',
    freecell.scoreDelta(scPlain, freecell.applyMove(scPlain, scPlainMove), scPlainMove) === 0);

  // --- Hints and auto-play ------------------------------------------------
  const hintState = makeState({
    tableau: [[card(HEART, 5), card(CLUB, 2), card(SPADE, 0)], [card(DIAMOND, 4)], [], [], [], [], [], []],
  });
  let hint = freecell.findHint(hintState);
  check('a card that can go home is the hint',
    !!hint && hint.move.type === 'tableauToFoundation' && hint.move.column === 0);
  check('the hint names the card and its foundation slot',
    !!hint && hint.cardIds.length === 1 && hint.target.pile === 'foundation'
    && hint.target.index === suitOf(card(SPADE, 0).id));
  check('findHint never mutates the state it was given',
    hintState.tableau[0].length === 3);

  const cellHint = makeState({
    cells: [card(SPADE, 0), null, null, null],
    tableau: [[card(HEART, 6), card(CLUB, 5)], [], [], [], [], [], [], []],
  });
  hint = freecell.findHint(cellHint);
  check('a cell card that can go home is hinted',
    !!hint && hint.move.type === 'cellToFoundation' && hint.move.cell === 0);

  const cellPark = makeState({
    cells: [card(SPADE, 12), card(SPADE, 11), card(SPADE, 10), null],
    tableau: [
      [card(HEART, 6), card(CLUB, 5)], [card(HEART, 9)], [card(SPADE, 11)],
      [card(DIAMOND, 11)], [card(CLUB, 11)], [card(HEART, 12)], [card(DIAMOND, 12)], [card(CLUB, 12)],
    ],
  });
  hint = freecell.findHint(cellPark);
  check('with nothing better, a card parks in a free cell',
    !!hint && hint.move.type === 'tableauToCell');

  const noHint = makeState({
    cells: [card(SPADE, 12), card(SPADE, 11), card(SPADE, 10), card(SPADE, 9)],
    tableau: [
      [card(HEART, 6), card(CLUB, 5)], [card(HEART, 9), card(SPADE, 8)], [card(SPADE, 11)],
      [card(DIAMOND, 11)], [card(CLUB, 11)], [card(HEART, 12)], [card(DIAMOND, 12)], [card(CLUB, 12)],
    ],
  });
  check('a stuck board has no hint', freecell.findHint(noHint) === null);

  const columnAuto = makeState({
    foundations: [[card(SPADE, 0)], [card(HEART, 0)], [], []],
    tableau: [[card(HEART, 1)], [], [], [], [], [], [], []],
  });
  check('auto-play sends a card home from a column',
    freecell.findAutoMove(columnAuto)?.type === 'tableauToFoundation');
  check('auto-play sends a card home from a cell',
    freecell.findAutoMove(foundationState)?.type === 'cellToFoundation');
  check('auto-play stops when nothing can go home',
    freecell.findAutoMove(noHint) === null);
  check('auto-play stops on a won game', freecell.findAutoMove(wonState) === null);
  check('auto-play never rearranges the tableau',
    freecell.findAutoMove(makeState({
      tableau: [
        [card(SPADE, 9), card(HEART, 8), card(CLUB, 7)], [card(CLUB, 10)],
        [], [], [], [], [], [],
      ],
    })) === null);

  // --- Rank/suit helpers line up with the id encoding ----------------------
  check('ids encode suit and rank as in the other games',
    rankOf(card(HEART, 7).id) === 7 && suitOf(card(HEART, 7).id) === HEART);

  return results;
}
