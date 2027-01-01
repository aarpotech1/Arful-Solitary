// Headless checks for the rules engine: pure state in, pure state out.
// Open tests.html in the browser (or import runTests) to run them.

import {
  newGame, applyMove, isWon, createDeck, shuffle, mulberry32,
  rankOf, isRed, isRun, scoreDelta, findHint, findAutoMove,
  dailySeed, weeklySeed, weekStart, monthlySeed,
} from './rules.js';

const SPADE = r => r;
const HEART = r => 13 + r;
const DIAMOND = r => 26 + r;
const CLUB = r => 39 + r;

const card = (id, faceUp = true) => ({ id, faceUp });

const makeState = (parts = {}) => ({
  seed: 0,
  stock: parts.stock || [],
  waste: parts.waste || [],
  foundations: parts.foundations || [[], [], [], []],
  tableau: parts.tableau || [[], [], [], [], [], [], []],
});

export function runTests() {
  const results = [];
  const check = (name, pass, detail = '') => results.push({ name, pass: !!pass, detail });

  // --- Deck and seeded shuffle -------------------------------------------
  const deck = createDeck();
  check('deck has 52 distinct cards', deck.length === 52 && new Set(deck.map(c => c.id)).size === 52);
  const rankCounts = new Array(13).fill(0);
  deck.forEach(c => rankCounts[rankOf(c.id)]++);
  check('deck has four of each rank', rankCounts.every(n => n === 4));
  check('hearts and diamonds are red, spades and clubs are black',
    isRed(HEART(0)) && isRed(DIAMOND(5)) && !isRed(SPADE(3)) && !isRed(CLUB(9)));

  const a = shuffle(createDeck(), mulberry32(42)).map(c => c.id);
  const b = shuffle(createDeck(), mulberry32(42)).map(c => c.id);
  const c = shuffle(createDeck(), mulberry32(43)).map(c => c.id);
  check('the same seed shuffles identically', a.join() === b.join());
  check('a different seed shuffles differently', a.join() !== c.join());
  check('shuffle keeps every card exactly once', [...a].sort((x, y) => x - y).every((v, i) => v === i));

  // --- Deal --------------------------------------------------------------
  const game = newGame(1234);
  check('tableau columns hold 1..7 cards', game.tableau.map(col => col.length).join() === '1,2,3,4,5,6,7');
  check('stock holds the remaining 24 cards', game.stock.length === 24 && game.waste.length === 0);
  check('only the bottom card of each column starts face up',
    game.tableau.every(col => col.every((c, i) => c.faceUp === (i === col.length - 1))));
  check('stock cards start face down and foundations start empty',
    game.stock.every(c => !c.faceUp) && game.foundations.every(f => f.length === 0));
  const dealtIds = [...game.stock, ...game.waste, ...game.foundations.flat(), ...game.tableau.flat()]
    .map(c => c.id).sort((x, y) => x - y);
  check('the deal uses all 52 cards once', dealtIds.length === 52 && dealtIds.every((v, i) => v === i));
  check('newGame is deterministic for a seed', JSON.stringify(game) === JSON.stringify(newGame(1234)));
  check('another seed deals a different board', JSON.stringify(newGame(1235).tableau) !== JSON.stringify(game.tableau));

  // --- Stock and waste ---------------------------------------------------
  let s = newGame(1234);
  for (let i = 0; i < 24; i++) s = applyMove(s, { type: 'draw' });
  check('drawing 24 cards empties the stock and fills the waste', s.stock.length === 0 && s.waste.length === 24);
  check('drawn cards are face up in the waste', s.waste.every(card => card.faceUp));
  const recycled = applyMove(s, { type: 'draw' });
  check('drawing an empty stock recycles the waste', recycled && recycled.stock.length === 24 && recycled.waste.length === 0);
  check('recycled stock cards go back face down', recycled.stock.every(card => !card.faceUp));
  const once = applyMove(newGame(1234), { type: 'draw' });
  check('a single draw moves one card to the waste', once.stock.length === 23 && once.waste.length === 1 && once.waste[0].faceUp === true);
  check('drawing with no stock and no waste is illegal', applyMove(makeState(), { type: 'draw' }) === null);

  // --- Tableau stacking --------------------------------------------------
  let st = makeState({ tableau: [[card(SPADE(8))], [card(HEART(7))], [], [], [], [], []] });
  let moved = applyMove(st, { type: 'tableauToTableau', from: 1, to: 0, cardIndex: 0 });
  check('a red 7 moves onto a black 8',
    moved && moved.tableau[0].length === 2 && moved.tableau[0][1].id === HEART(7) && moved.tableau[1].length === 0);
  check('a move never mutates the state it was given', st.tableau[0].length === 1 && st.tableau[1].length === 1);

  st = makeState({ tableau: [[card(SPADE(8))], [card(DIAMOND(7))], [], [], [], [], []] });
  check('a red 7 cannot land on a red 8',
    applyMove(st, { type: 'tableauToTableau', from: 1, to: 0, cardIndex: 0 }) === null);

  st = makeState({ tableau: [[card(SPADE(8))], [card(HEART(6))], [], [], [], [], []] });
  check('a 6 cannot land on an 8',
    applyMove(st, { type: 'tableauToTableau', from: 1, to: 0, cardIndex: 0 }) === null);

  st = makeState({ tableau: [[card(SPADE(12))], [], [], [], [], [], []] });
  const kingToEmpty = applyMove(st, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 0 });
  check('a King can start an empty column', kingToEmpty && kingToEmpty.tableau[1][0].id === SPADE(12));

  st = makeState({ tableau: [[card(HEART(11))], [], [], [], [], [], []] });
  check('a Queen cannot start an empty column',
    applyMove(st, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 0 }) === null);

  check('moving a column onto itself is illegal',
    applyMove(makeState({ tableau: [[card(HEART(7))], [], [], [], [], [], []] }),
      { type: 'tableauToTableau', from: 0, to: 0, cardIndex: 0 }) === null);

  // --- Runs and flipping -------------------------------------------------
  st = makeState({
    tableau: [
      [card(SPADE(6), false), card(HEART(8)), card(CLUB(7))],
      [card(SPADE(9))], [], [], [], [], [],
    ],
  });
  check('a face-up alternating descending run is valid, and a hidden card breaks a run',
    isRun(st.tableau[0].slice(1)) && !isRun(st.tableau[0]));
  moved = applyMove(st, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 1 });
  check('a whole run moves onto the next higher card of the other colour',
    moved && moved.tableau[1].length === 3 && moved.tableau[1][1].id === HEART(8) && moved.tableau[1][2].id === CLUB(7));
  check('the card exposed by moving a run flips face up',
    moved && moved.tableau[0].length === 1 && moved.tableau[0][0].faceUp === true);

  st = makeState({
    tableau: [[card(SPADE(8), false), card(CLUB(7))], [card(DIAMOND(9))], [], [], [], [], []],
  });
  check('a run containing a face-down card cannot move',
    applyMove(st, { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 0 }) === null);

  // --- Foundations -------------------------------------------------------
  st = makeState({ waste: [card(SPADE(0))] });
  moved = applyMove(st, { type: 'wasteToFoundation' });
  check('an Ace moves from the waste to its foundation',
    moved && moved.foundations[0].length === 1 && moved.waste.length === 0);

  st = makeState({ waste: [card(HEART(1))] });
  check('a 2 cannot start an empty foundation', applyMove(st, { type: 'wasteToFoundation' }) === null);

  st = makeState({ waste: [card(HEART(1))], foundations: [[card(SPADE(0))], [], [], []] });
  moved = applyMove(st, { type: 'wasteToFoundation' });
  check('a 2 follows its suit\'s Ace',
    moved && moved.foundations[1].length === 1 && moved.foundations[1][0].id === HEART(1));

  st = makeState({ waste: [card(SPADE(2))], foundations: [[card(SPADE(0))], [], [], []] });
  check('a 3 cannot jump straight onto an Ace', applyMove(st, { type: 'wasteToFoundation' }) === null);

  st = makeState({
    foundations: [[card(SPADE(0))], [], [], []],
    tableau: [[card(SPADE(1))], [], [], [], [], [], []],
  });
  moved = applyMove(st, { type: 'tableauToFoundation', column: 0, cardIndex: 0 });
  check('the top tableau card can move to a foundation', moved && moved.foundations[0].length === 2);

  st = makeState({
    foundations: [[card(SPADE(0))], [], [], []],
    tableau: [[card(SPADE(1)), card(SPADE(2))], [], [], [], [], [], []],
  });
  check('only the top tableau card can move to a foundation',
    applyMove(st, { type: 'tableauToFoundation', column: 0, cardIndex: 0 }) === null);

  st = makeState({
    foundations: [[card(SPADE(0)), card(SPADE(1))], [], [], []],
    tableau: [[card(HEART(3))], [], [], [], [], [], []],
  });
  moved = applyMove(st, { type: 'foundationToTableau', suit: 0, column: 0 });
  check('a foundation card can move back to the tableau',
    moved && moved.foundations[0].length === 1 && moved.tableau[0].length === 2 && moved.tableau[0][1].id === SPADE(1));

  st = makeState({
    foundations: [[card(SPADE(0)), card(SPADE(1))], [], [], []],
    tableau: [[card(CLUB(3))], [], [], [], [], [], []],
  });
  check('a foundation card still needs a legal tableau landing',
    applyMove(st, { type: 'foundationToTableau', suit: 0, column: 0 }) === null);

  // --- Winning -----------------------------------------------------------
  const nearWin = makeState({
    foundations: [
      Array.from({ length: 12 }, (_, r) => card(SPADE(r))),
      Array.from({ length: 13 }, (_, r) => card(HEART(r))),
      Array.from({ length: 13 }, (_, r) => card(DIAMOND(r))),
      Array.from({ length: 13 }, (_, r) => card(CLUB(r))),
    ],
    tableau: [[card(SPADE(12))], [], [], [], [], [], []],
  });
  check('cards still in the tableau means not won yet', isWon(nearWin) === false);
  const won = applyMove(nearWin, { type: 'tableauToFoundation', column: 0, cardIndex: 0 });
  check('moving the last card to the foundations wins the game', won && isWon(won) === true);
  const complete = makeState({
    foundations: [0, 1, 2, 3].map(suit => Array.from({ length: 13 }, (_, r) => card(suit * 13 + r))),
  });
  check('four full foundations are a win', isWon(complete) === true);
  check('an unknown move type is rejected', applyMove(game, { type: 'nope' }) === null);

  // --- Draw three --------------------------------------------------------
  const hard = newGame(1234, 3);
  check('a draw-3 game remembers its mode', hard.drawCount === 3);
  check('a draw-1 game remembers its mode', newGame(1234).drawCount === 1);
  check('a draw-1 game draws a single card', applyMove(newGame(1234), { type: 'draw' }).waste.length === 1);
  const hardDraw = applyMove(hard, { type: 'draw' });
  check('drawing with draw-3 turns three cards into the waste',
    hardDraw.waste.length === 3 && hardDraw.stock.length === 21);
  const shortStock = { ...hard, stock: hard.stock.slice(0, 2), waste: [] };
  check('draw-3 never draws more cards than the stock holds',
    applyMove(shortStock, { type: 'draw' }).waste.length === 2);

  // --- Scoring -----------------------------------------------------------
  const scWaste = makeState({
    waste: [card(HEART(7))],
    tableau: [[card(SPADE(8))], [], [], [], [], [], []],
  });
  const scMove = { type: 'wasteToTableau', column: 0 };
  check('waste to tableau scores 5',
    scoreDelta(scWaste, applyMove(scWaste, scMove), scMove) === 5);

  const scFlip = makeState({
    tableau: [
      [card(SPADE(6), false), card(HEART(8)), card(CLUB(7))],
      [card(SPADE(9))], [], [], [], [], [],
    ],
  });
  const scFlipMove = { type: 'tableauToTableau', from: 0, to: 1, cardIndex: 1 };
  check('exposing a face-down card scores 5 for the flip',
    scoreDelta(scFlip, applyMove(scFlip, scFlipMove), scFlipMove) === 5);

  const scFound = makeState({
    foundations: [[card(SPADE(0))], [], [], []],
    tableau: [[card(SPADE(1))], [], [], [], [], [], []],
  });
  const scFoundMove = { type: 'tableauToFoundation', column: 0, cardIndex: 0 };
  check('a card to its foundation scores 10',
    scoreDelta(scFound, applyMove(scFound, scFoundMove), scFoundMove) === 10);

  const scBack = makeState({
    foundations: [[card(SPADE(0)), card(SPADE(1))], [], [], []],
    tableau: [[card(HEART(3))], [], [], [], [], [], []],
  });
  const scBackMove = { type: 'foundationToTableau', suit: 0, column: 0 };
  check('a foundation card back to the tableau costs 15',
    scoreDelta(scBack, applyMove(scBack, scBackMove), scBackMove) === -15);

  const scWasteFound = makeState({
    waste: [card(DIAMOND(0))],
  });
  const scWasteFoundMove = { type: 'wasteToFoundation' };
  check('waste to foundation scores 10',
    scoreDelta(scWasteFound, applyMove(scWasteFound, scWasteFoundMove), scWasteFoundMove) === 10);

  const scRedeal = makeState({ stock: [], waste: [card(HEART(5)), card(CLUB(6))] });
  const scDrawMove = { type: 'draw' };
  check('recycling the waste costs 100 in draw-1',
    scoreDelta(scRedeal, applyMove(scRedeal, scDrawMove), scDrawMove) === -100);
  const scRedeal3 = { ...scRedeal, drawCount: 3 };
  check('recycling the waste costs 20 in draw-3',
    scoreDelta(scRedeal3, applyMove(scRedeal3, scDrawMove), scDrawMove) === -20);
  check('a plain draw scores nothing',
    scoreDelta(game, applyMove(game, scDrawMove), scDrawMove) === 0);

  // --- Hints -------------------------------------------------------------
  const hintAce = makeState({ waste: [card(HEART(0))], stock: [card(CLUB(5), false)] });
  const h = findHint(hintAce);
  check('a hint sends the waste Ace to its foundation',
    h && h.move.type === 'wasteToFoundation' && h.target.pile === 'foundation' && h.target.index === 1);
  check('a hint names the card to move', h && h.cardIds.length === 1 && h.cardIds[0] === HEART(0));

  const hintRun = makeState({
    tableau: [
      [card(SPADE(6), false), card(HEART(8)), card(CLUB(7))],
      [card(SPADE(9))], [], [], [], [], [],
    ],
    stock: [card(CLUB(5), false)],
  });
  const hr = findHint(hintRun);
  check('a hint prefers the move that uncovers a face-down card',
    hr && hr.move.type === 'tableauToTableau' && hr.move.from === 0 && hr.move.cardIndex === 1 && hr.target.index === 1 && hr.cardIds.length === 2);

  const hintDraw = findHint(makeState({ stock: [card(CLUB(5), false)] }));
  check('a hint falls back to drawing when nothing else moves',
    hintDraw && hintDraw.move.type === 'draw' && hintDraw.target.pile === 'stock');
  check('no hint once the game is won',
    findHint(makeState({ foundations: [0, 1, 2, 3].map(suit => Array.from({ length: 13 }, (_, r) => card(suit * 13 + r))) })) === null);
  check('no hint when the board is stuck',
    findHint(makeState({ tableau: [[card(HEART(7)), card(SPADE(8))]] })) === null);

  // --- Auto-complete -----------------------------------------------------
  const autoFirst = makeState({ waste: [card(HEART(0))], stock: [card(CLUB(5), false)], tableau: [[card(SPADE(12))]] });
  check('auto-complete plays a foundation move first', findAutoMove(autoFirst).type === 'wasteToFoundation');
  check('auto-complete takes a tableau card to its foundation',
    findAutoMove(makeState({ foundations: [[card(SPADE(0))], [], [], []], tableau: [[card(SPADE(1))]] })).type === 'tableauToFoundation');
  check('auto-complete draws when no card can reach a foundation',
    findAutoMove(makeState({ stock: [card(CLUB(5), false)], tableau: [[card(SPADE(12))]] })).type === 'draw');
  check('auto-complete reports nothing left on a finished board',
    findAutoMove(makeState({ foundations: [0, 1, 2, 3].map(suit => Array.from({ length: 13 }, (_, r) => card(suit * 13 + r))) })) === null);

  // --- Daily deal seed ---------------------------------------------------
  const dayA = dailySeed(new Date(2025, 5, 14));
  const dayA2 = dailySeed(new Date(2025, 5, 14, 23, 59));
  const dayB = dailySeed(new Date(2025, 5, 15));
  check('the daily seed is the same all day', dayA === dayA2 && dayA === 20250614);
  check('a different day deals from a different seed', dayA !== dayB);
  check('everyone on the same day gets the same deal',
    JSON.stringify(newGame(dayA).tableau) === JSON.stringify(newGame(dayA2).tableau));
  check('a daily deal still deals all 52 cards once',
    [...newGame(dayA).stock, ...newGame(dayA).tableau.flat()].map(c => c.id).sort((x, y) => x - y).every((v, i) => v === i));

  // --- Weekly challenge seed ---------------------------------------------
  // January 6th 2025 is a Monday; January 12th its Sunday, ISO week 2.
  const weekMon = weeklySeed(new Date(2025, 0, 6));
  const weekSun = weeklySeed(new Date(2025, 0, 12));
  const weekNext = weeklySeed(new Date(2025, 0, 13));
  check('the weekly seed is the same every day of one ISO week',
    weekMon === weekSun && weekMon === 202502);
  check('a new week deals from a new seed', weekNext === 202503 && weekNext !== weekMon);
  check('the weekly seed is deterministic', weekMon === weeklySeed(new Date(2025, 0, 8, 18, 30)));
  check('weekStart lands on the Monday of the week',
    weekStart(new Date(2025, 0, 12)).getDay() === 1
    && weekStart(new Date(2025, 0, 12)).getDate() === 6);
  check('a weekly deal still deals all 52 cards once',
    [...newGame(weekMon).stock, ...newGame(weekMon).tableau.flat()].map(c => c.id).sort((x, y) => x - y).every((v, i) => v === i));

  // --- Monthly challenge seed --------------------------------------------
  const monthA = monthlySeed(new Date(2025, 6, 3));   // July 2025
  const monthA2 = monthlySeed(new Date(2025, 6, 31)); // its last day
  const monthB = monthlySeed(new Date(2025, 7, 1));   // August 2025
  check('the monthly seed is the same all month', monthA === monthA2 && monthA === 202507);
  check('a new month deals from a new seed', monthB === 202508 && monthB !== monthA);
  check('the monthly seed is deterministic', monthA === monthlySeed(new Date(2025, 6, 15, 12, 0)));
  check('a monthly deal still deals all 52 cards once',
    [...newGame(monthA).stock, ...newGame(monthA).tableau.flat()].map(c => c.id).sort((x, y) => x - y).every((v, i) => v === i));

  return results;
}
