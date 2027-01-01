// Headless checks for the Spider rules engine.

import * as spider from './spider-rules.js';

const SPADE = 0;
const HEART = 1;

const card = (suit, rank, faceUp = true) => ({ id: 0, suit, rank, faceUp });

const makeState = (parts = {}) => ({
  seed: 0,
  suits: 1,
  stock: parts.stock || [],
  tableau: parts.tableau || Array.from({ length: 10 }, () => []),
  foundations: parts.foundations || [],
});

function columnOf(suit, fromRank, toRank, faceUp = true) {
  const out = [];
  for (let r = fromRank; r >= toRank; r--) out.push(card(suit, r, faceUp));
  return out;
}

export function runSpiderTests() {
  const results = [];
  const check = (name, pass, detail = '') => results.push({ name, pass: !!pass, detail });

  // --- Deck --------------------------------------------------------------
  const oneSuit = spider.spiderDeck(1);
  const twoSuits = spider.spiderDeck(2);
  const fourSuits = spider.spiderDeck(4);
  check('a 1-suit deck has 104 cards, all spades', oneSuit.length === 104 && oneSuit.every(c => c.suit === SPADE));
  check('a 1-suit deck has eight of every rank', new Array(13).fill(0).map((_, r) => oneSuit.filter(c => c.rank === r).length).every(n => n === 8));
  check('a 2-suit deck splits evenly between spades and hearts',
    twoSuits.length === 104 && twoSuits.filter(c => c.suit === SPADE).length === 52 && twoSuits.filter(c => c.suit === HEART).length === 52);
  check('a 4-suit deck has two of each card',
    fourSuits.length === 104 && fourSuits.filter(c => c.suit === SPADE && c.rank === 5).length === 2);
  check('every deck has unique card ids', new Set(fourSuits.map(c => c.id)).size === 104);

  // --- Deal --------------------------------------------------------------
  const game = spider.newGame(1234, 1);
  check('ten columns hold 6,6,6,6,5,5,5,5,5,5 cards',
    game.tableau.map(col => col.length).join() === '6,6,6,6,5,5,5,5,5,5');
  check('only the bottom card of each column starts face up',
    game.tableau.every(col => col.every((c, i) => c.faceUp === (i === col.length - 1))));
  check('the remaining 50 cards sit in the stock face down',
    game.stock.length === 50 && game.stock.every(c => !c.faceUp) && spider.dealsRemaining(game) === 5);
  check('no completed runs at the start', game.foundations.length === 0 && !spider.isWon(game));
  check('the deal is deterministic for a seed', JSON.stringify(game) === JSON.stringify(spider.newGame(1234, 1)));
  check('another seed deals a different board',
    JSON.stringify(spider.newGame(1235, 1).tableau) !== JSON.stringify(game.tableau));
  const dealt = [...game.stock, ...game.tableau.flat()].map(c => c.id).sort((a, b) => a - b);
  check('the deal uses all 104 cards once', dealt.length === 104 && dealt.every((v, i) => v === i));

  // --- Runs --------------------------------------------------------------
  check('a same-suit descending run is valid',
    spider.isSameSuitRun([card(SPADE, 9), card(SPADE, 8), card(SPADE, 7)]));
  check('a mixed-suit descending sequence is not a run',
    !spider.isSameSuitRun([card(SPADE, 9), card(HEART, 8)]));
  check('a face-down card breaks a run',
    !spider.isSameSuitRun([card(SPADE, 9, false), card(SPADE, 8)]));

  // --- Moves -------------------------------------------------------------
  let st = makeState({
    tableau: [
      [card(SPADE, 9), card(SPADE, 8)],
      [card(HEART, 9)],
      [], [], [], [], [], [], [], [],
    ],
  });
  let moved = spider.applyMove(st, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 1 });
  check('a single card moves onto any suit one rank higher',
    moved && moved.tableau[1].length === 2 && moved.tableau[1][1].suit === SPADE && moved.tableau[0].length === 1);

  st = makeState({
    tableau: [
      [card(SPADE, 9), card(SPADE, 8), card(SPADE, 7)],
      [card(HEART, 10)],
      [], [], [], [], [], [], [], [],
    ],
  });
  moved = spider.applyMove(st, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 0 });
  check('a same-suit run moves as a unit',
    moved && moved.tableau[1].length === 4 && moved.tableau[0].length === 0);

  st = makeState({
    tableau: [
      [card(SPADE, 9), card(HEART, 8)],
      [card(HEART, 9)],
      [], [], [], [], [], [], [], [],
    ],
  });
  check('a mixed-suit pair cannot move together',
    spider.applyMove(st, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 0 }) === null);
  check('the top card of a mixed-suit pair can still move alone',
    spider.applyMove(st, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 1 }) !== null);

  st = makeState({
    tableau: [[card(SPADE, 7)], [card(HEART, 9)], [], [], [], [], [], [], [], []],
  });
  check('a card cannot land on a card two ranks higher',
    spider.applyMove(st, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 0 }) === null);

  st = makeState({
    tableau: [[card(SPADE, 5)], [], [], [], [], [], [], [], [], []],
  });
  check('an empty column takes any card',
    spider.applyMove(st, { type: 'tableauToTableau', from: 0, to: 3, cardIndex: 0 })?.tableau[3].length === 1);

  st = makeState({
    tableau: [[card(SPADE, 9, false), card(SPADE, 8)], [card(HEART, 9)], [], [], [], [], [], [], [], []],
  });
  moved = spider.applyMove(st, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 1 });
  check('the card exposed by a move flips face up',
    moved && moved.tableau[0].length === 1 && moved.tableau[0][0].faceUp === true);
  check('a move never mutates the state it was given', st.tableau[0].length === 2);

  check('moving a column onto itself is rejected',
    spider.applyMove(st, { type: 'tableauToTableau', from: 0, to: 0, cardIndex: 1 }) === null);

  // --- Stock deals -------------------------------------------------------
  st = spider.newGame(1234, 1);
  moved = spider.applyMove(st, { type: 'deal' });
  check('a deal adds one card to every column and face-up',
    moved && moved.stock.length === 40 && moved.tableau.every(col => col[col.length - 1].faceUp));
  const gapState = spider.newGame(1234, 1);
  gapState.tableau[2] = [];
  check('dealing is blocked while a column is empty',
    spider.applyMove(gapState, { type: 'deal' }) === null);
  const shortStock = spider.newGame(1234, 1);
  shortStock.stock = shortStock.stock.slice(0, 5);
  check('dealing is blocked when fewer than ten cards remain',
    spider.applyMove(shortStock, { type: 'deal' }) === null);
  check('an unknown move type is rejected', spider.applyMove(st, { type: 'nope' }) === null);

  // --- Completed runs ----------------------------------------------------
  st = makeState({
    tableau: [
      columnOf(SPADE, 12, 0),
      [card(HEART, 5)],
      [card(HEART, 6)],
      [], [], [], [], [], [], [],
    ],
  });
  moved = spider.applyMove(st, { type: 'tableauToTableau', from: 1, to: 2, cardIndex: 0 });
  check('a completed King-to-Ace run clears off the board',
    moved && moved.foundations.length === 1 && moved.foundations[0] === SPADE && moved.tableau[0].length === 0);

  const almost = makeState({ foundations: new Array(7).fill(SPADE) });
  check('seven completed runs is not a win yet', !spider.isWon(almost));
  check('eight completed runs wins the game', spider.isWon(makeState({ foundations: new Array(8).fill(SPADE) })));

  // --- Scoring -----------------------------------------------------------
  const scBefore = makeState({
    tableau: [[card(SPADE, 6, false), card(SPADE, 5)], [card(HEART, 6)], [], [], [], [], [], [], [], []],
  });
  const scMove = { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 1 };
  check('a move that flips a card scores 5',
    spider.scoreDelta(scBefore, spider.applyMove(scBefore, scMove), scMove) === 5);
  const scPlainBefore = makeState({ tableau: [[card(SPADE, 5)], [card(HEART, 6)], [], [], [], [], [], [], [], []] });
  const scPlainMove = { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 0 };
  check('a plain move scores nothing',
    spider.scoreDelta(scPlainBefore, spider.applyMove(scPlainBefore, scPlainMove), scPlainMove) === 0);
  const scDone = makeState({
    tableau: [columnOf(SPADE, 12, 0), [card(HEART, 5)], [card(HEART, 6)], [], [], [], [], [], [], []],
  });
  const scDoneMove = { type: 'tableauToTableau', from: 1, to: 2, cardIndex: 0 };
  check('completing a run scores 100',
    spider.scoreDelta(scDone, spider.applyMove(scDone, scDoneMove), scDoneMove) === 100);

  // --- Hints -------------------------------------------------------------
  st = makeState({
    tableau: [
      [card(SPADE, 9, false), card(SPADE, 8), card(SPADE, 7)],
      [card(HEART, 9)],
      [], [], [], [], [], [], [], [],
    ],
  });
  h = spider.findHint(st);
  check('a run that flips a face-down card is the hint',
    !!h && h.move.type === 'tableauToTableau' && h.move.from === 0
    && h.move.to === 1 && h.move.cardIndex === 1 && h.cardIds.length === 2
    && h.target.pile === 'tableau' && h.target.index === 1);
  check('findHint never mutates the state it was given',
    st.tableau[0].length === 3 && st.tableau[0][0].faceUp === false);

  st = makeState({
    tableau: [
      [card(SPADE, 7)],
      [card(SPADE, 8)],
      [], [], [], [], [], [], [], [],
    ],
  });
  h = spider.findHint(st);
  check('a run landing on the same-suit card it needs is hinted',
    !!h && h.move.from === 0 && h.move.to === 1 && h.cardIds.length === 1);

  const kingColumns = [
    [card(SPADE, 12)], [card(HEART, 12)], [card(SPADE, 12)], [card(HEART, 12)],
    [card(SPADE, 12)], [card(HEART, 12)], [card(SPADE, 12)], [card(HEART, 12)],
    [card(SPADE, 12)], [card(HEART, 12)],
  ];
  const dealStock = new Array(10).fill(0)
    .map((_, i) => ({ id: i, suit: SPADE, rank: i % 13, faceUp: false }));
  st = makeState({ stock: dealStock, tableau: kingColumns });
  h = spider.findHint(st);
  check('with nothing useful to move, the hint is a stock deal',
    !!h && h.move.type === 'deal' && h.target.pile === 'stock');
  st.stock = [];
  check('with no deal available either, there is no hint', spider.findHint(st) === null);

  st = makeState({
    tableau: [
      [card(SPADE, 9), card(SPADE, 8)],
      [card(HEART, 9)],
      [], [], [], [], [], [], [], [],
    ],
  });
  check('a run already on the card it needs is not suggested',
    spider.findHint(st) === null && spider.findAutoMove(st) === null);

  // --- Auto-play ---------------------------------------------------------
  st = makeState({
    stock: dealStock.slice(),
    tableau: [
      [card(HEART, 7)], [card(SPADE, 8)], [card(SPADE, 12)], [card(HEART, 12)],
      [card(SPADE, 11)], [card(HEART, 11)], [card(SPADE, 12)], [card(HEART, 12)],
      [card(SPADE, 12)], [card(HEART, 12)],
    ],
  });
  h = spider.findAutoMove(st);
  check('auto-play builds a same-suit sequence before dealing',
    !!h && h.type === 'tableauToTableau' && h.from === 4 && h.to === 2);
  st = makeState({ stock: dealStock.slice(), tableau: kingColumns });
  check('with no builds left, auto-play deals from the stock',
    spider.findAutoMove(st)?.type === 'deal');
  st.stock = [];
  check('auto-play stops when nothing is left to do', spider.findAutoMove(st) === null);
  const doneAuto = makeState({ foundations: new Array(8).fill(SPADE) });
  check('auto-play stops on a won game', spider.findAutoMove(doneAuto) === null);

  return results;
}
