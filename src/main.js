import {
  newGame, applyMove, isWon, isRun, isRed, rankOf, suitOf,
  scoreDelta, SCORE, findHint, findAutoMove,
  dailySeed, weeklySeed, weekStart, monthlySeed,
  canStackOnTableau, canPlaceOnFoundation,
  SUIT_SYMBOLS, RANK_LABELS,
} from './rules.js';
import {
  playSlide, playThud, playChime, playBuzz, playWin,
  soundEnabled, setSoundEnabled, unlockAudio,
} from './audio.js';
import { hapticPickup, hapticFoundation, hapticIllegal } from './haptics.js';
import {
  ambientEnabled, setAmbientEnabled, unlockAmbient,
} from './ambient.js';
import { celebrate } from './sparkle.js';
import { createCardEl } from './cards.js';
import * as spiderRules from './spider-rules.js';
import { createSpiderBoard } from './spider-ui.js';
import * as freecellRules from './freecell-rules.js';
import { createFreeCellBoard } from './freecell-ui.js';
import { CARD_BACKS, PALETTES, loadTheme, saveTheme, applyTheme, THEME_KEY } from './theme.js';

const board = document.getElementById('board');
const spiderBoardEl = document.getElementById('spider-board');
const freecellBoardEl = document.getElementById('freecell-board');
const winOverlay = document.getElementById('win');
const winTextEl = document.getElementById('win-text');
const modeBtn = document.getElementById('mode-btn');
const undoBtn = document.getElementById('undo');
const redoBtn = document.getElementById('redo');
const hintBtn = document.getElementById('hint');
const autoBtn = document.getElementById('auto');
const movesEl = document.getElementById('moves');
const scoreEl = document.getElementById('score');
const timeEl = document.getElementById('time');
const bestEl = document.getElementById('best');
const difficultyBtn = document.getElementById('difficulty');
const dailyBtn = document.getElementById('daily');
const statsBtn = document.getElementById('stats-btn');
const statsPanel = document.getElementById('stats');
const statsClose = document.getElementById('stats-close');
const statsTabsEl = document.getElementById('stats-tabs');
const dailyTag = document.getElementById('daily-tag');
const dailyDateEl = document.getElementById('daily-date');
const statPlayed = document.getElementById('stat-played');
const statRate = document.getElementById('stat-rate');
const statStreak = document.getElementById('stat-streak');
const statBest = document.getElementById('stat-best');
const dealBtn = document.getElementById('deal-btn');
const dealPanel = document.getElementById('deal-panel');
const dealForm = document.getElementById('deal-form');
const dealInput = document.getElementById('deal-input');
const dealRecent = document.getElementById('deal-recent');
const dealClose = document.getElementById('deal-close');
const dealTimed5 = document.getElementById('deal-timed-5');
const dealTimed10 = document.getElementById('deal-timed-10');
const timeLeftWrap = document.getElementById('time-left-wrap');
const timeLeftEl = document.getElementById('time-left');
const dealNumberEl = document.getElementById('deal-number');
const winDealEl = document.getElementById('win-deal');
const winScoreEl = document.getElementById('win-score');
const winTimeEl = document.getElementById('win-time');
const winBestEl = document.getElementById('win-best');
const shareBtn = document.getElementById('win-share');
const winReplayBtn = document.getElementById('win-replay');
const replayBar = document.getElementById('replay-bar');
const replayCountEl = document.getElementById('replay-count');
const replayNextBtn = document.getElementById('replay-next');
const replaySkipBtn = document.getElementById('replay-skip');
const tutorialEl = document.getElementById('tutorial');
const tutorialSpot = document.getElementById('tutorial-spot');
const tutorialBadge = document.getElementById('tutorial-badge');
const tutorialTitle = document.getElementById('tutorial-title');
const tutorialTextEl = document.getElementById('tutorial-text');
const tutorialDots = document.getElementById('tutorial-dots');
const tutorialNext = document.getElementById('tutorial-next');
const tutorialSkip = document.getElementById('tutorial-skip');
const statsTutorialBtn = document.getElementById('stats-tutorial');
const backupExportBtn = document.getElementById('backup-export');
const backupImportBtn = document.getElementById('backup-import');
const backupTextEl = document.getElementById('backup-text');
const backupStatusEl = document.getElementById('backup-status');
const winChartEl = document.getElementById('win-chart');
const stuckEl = document.getElementById('stuck');
const stuckUndoBtn = document.getElementById('stuck-undo');
const stuckNewBtn = document.getElementById('stuck-new');
const sparkleCanvas = document.getElementById('sparkle');
const soundBtn = document.getElementById('sound');
const ambientBtn = document.getElementById('ambient');
const settingsBtn = document.getElementById('settings-btn');
const settingsEl = document.getElementById('settings');
const settingsCard = document.getElementById('settings-card');
const settingsCloseBtn = document.getElementById('settings-close');
const tutorialReplayBtn = document.getElementById('tutorial-replay');
const themeBtn = document.getElementById('theme-btn');
const themeBacksEl = document.getElementById('theme-backs');
const themePalettesEl = document.getElementById('theme-palettes');
const dailyPanel = document.getElementById('daily-panel');
const dailyClose = document.getElementById('daily-close');
const dailyMonthEl = document.getElementById('daily-month');
const dailyRateEl = document.getElementById('daily-rate');
const calGrid = document.getElementById('cal-grid');
const dailyKindEl = document.getElementById('daily-kind');
const challengeTabsEl = document.getElementById('challenge-tabs');
const dailyView = document.getElementById('daily-view');
const weeklyView = document.getElementById('weekly-view');
const weeklyCurrentEl = document.getElementById('weekly-current');
const weeklyRateEl = document.getElementById('weekly-rate');
const weekListEl = document.getElementById('week-list');
const monthlyView = document.getElementById('monthly-view');
const monthlyCurrentEl = document.getElementById('monthly-current');
const monthlyRateEl = document.getElementById('monthly-rate');
const monthListEl = document.getElementById('month-list');
const curatedView = document.getElementById('curated-view');
const curatedRateEl = document.getElementById('curated-rate');
const curatedListEl = document.getElementById('curated-list');
const GAP = 6;
const CARD_RATIO = 1.45;
const DRAG_THRESHOLD = 6;
const DOUBLE_TAP_MS = 350;
const TIME_PENALTY_STEP = 10; // one point lost per this many seconds played
const STORE_KEY = 'arful-solitary.best.v1';
const STATS_KEY = 'arful-solitary.stats.v1';
const DEALS_KEY = 'arful-solitary.deals.v1';
const DAILY_KEY = 'arful-solitary.daily.v1';
const SAVE_KEY = 'arful-solitary.save.v1';
const WEEK_KEY = 'arful-solitary.weekly.v1';
const MONTH_KEY = 'arful-solitary.monthly.v1';
const CURATED_KEY = 'arful-solitary.curated.v1';
const FAV_KEY = 'arful-solitary.favorites.v1';
const RECENT_DEALS_MAX = 6;

let drawCount = 1;
let spiderSuits = 1;
let mode = 'klondike'; // 'klondike', 'spider' or 'freecell'
let spiderBoard = null;
let freecellBoard = null;
let state = newGame(undefined, drawCount);
let baseScore = 0; // points from moves and undo penalties, before the time penalty
let history = [{ state, score: 0 }]; // every legal snapshot, current one at cursor
let cursor = 0;
let selected = null; // { pile, index, cardIndex, cards }
let gesture = null;  // pointer gesture in progress
let drag = null;     // active drag
let geo = null;      // measured layout for the current state
let winRecorded = false;
let daily = null;    // Date of the daily deal being played, or null
let weekly = null;   // seed of the weekly challenge being played, or null
let monthly = null;  // seed of the monthly challenge being played, or null
let curated = null;  // record key of the curated deal being played, or null
let challengeTab = 'daily';

// Hand-picked deals across the three game types, from gentle warm-ups to
// long grinds. Every seed is unique, so a record key is just the game and
// the number.
const CURATED_DEALS = [
  { key: 'klondike-42', seed: 42, game: 'klondike', draw: 1, tag: 'easy', note: 'A quiet draw-1 warm-up to find your rhythm.' },
  { key: 'klondike-777', seed: 777, game: 'klondike', draw: 1, tag: 'medium', note: 'Draw 1 with pace: the clock penalty bites if you dawdle.' },
  { key: 'klondike-3141', seed: 3141, game: 'klondike', draw: 3, tag: 'medium', note: 'Draw 3 where the order of the waste decides everything.' },
  { key: 'klondike-20250101', seed: 20250101, game: 'klondike', draw: 3, tag: 'hard', note: 'A stubborn draw-3 board — expect to dig for buried aces.' },
  { key: 'klondike-123456789', seed: 123456789, game: 'klondike', draw: 3, tag: 'hard', note: 'The marathon: a deep draw-3 board for a long session.' },
  { key: 'spider-111', seed: 111, game: 'spider', suits: 1, tag: 'easy', note: 'One-suit Spider: pure sequencing, no colour traps.' },
  { key: 'spider-1234', seed: 1234, game: 'spider', suits: 1, tag: 'medium', note: 'The classic first Spider board, five deals in reserve.' },
  { key: 'spider-90210', seed: 90210, game: 'spider', suits: 2, tag: 'medium', note: 'Two suits — every run you build is half the suit you need.' },
  { key: 'spider-55555', seed: 55555, game: 'spider', suits: 4, tag: 'hard', note: 'Full four-suit Spider for the long haul.' },
  { key: 'freecell-1000', seed: 1000, game: 'freecell', tag: 'easy', note: 'A FreeCell to learn the cells on.' },
  { key: 'freecell-2024', seed: 2024, game: 'freecell', tag: 'medium', note: 'FreeCell that rewards parking discipline.' },
  { key: 'freecell-8675309', seed: 8675309, game: 'freecell', tag: 'hard', note: 'A crowded FreeCell — plan the empties before you spend them.' },
];
let hint = null;     // { move, cardIds, target } currently highlighted
let theme = loadTheme();
let autoTimer = null;
let autoDraws = 0;
let autoSteps = 0;
let celebrated = false;
let hintLabelTimer = null;
let lastWin = null; // details of the game just won, for the share card
let lastTap = null; // { id, at } of the last card tap, for double-tap moves
let animate = false; // true only while rendering a move, undo or redo
let replaying = false; // stepping through a finished game's history
let timeLimit = null; // seconds on the clock for a timed game, or null
let timedOut = false; // a timed game ran out: board locked
let countdownId = null;
let countdownEndsAt = 0;
let statsTab = 'all'; // which game the statistics panel is showing

// One record per game type, plus the All tab that sums them.
const STATS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'klondike-1', label: 'Draw 1' },
  { id: 'klondike-3', label: 'Draw 3' },
  { id: 'spider-1', label: '1 suit' },
  { id: 'spider-2', label: '2 suits' },
  { id: 'spider-4', label: '4 suits' },
  { id: 'freecell', label: 'FreeCell' },
];

const timer = { elapsed: 0, startedAt: 0, running: false, id: null };

const klondikeRules = { newGame, applyMove, scoreDelta, isWon, findHint, findAutoMove };

function activeRules() {
  if (mode === 'spider') return spiderRules;
  if (mode === 'freecell') return freecellRules;
  return klondikeRules;
}

const cardEls = new Map(); // card id -> element
const slotEls = new Map(); // slot key -> element
let lastPositions = new Map(); // card id -> previous {x, y}, for move glides
let movingToken = 0;

// Clear the glide classes once the last animated render has finished moving;
// a newer move restarts the clock, so mid-flight glides are never cut off.
function scheduleMovingCleanup() {
  const token = ++movingToken;
  setTimeout(() => {
    if (token !== movingToken) return;
    for (const el of cardEls.values()) el.classList.remove('moving');
  }, 240);
}

// ---------------------------------------------------------------- slots ---

function buildSlots() {
  const keys = ['stock', 'waste'];
  for (let i = 0; i < 4; i++) keys.push(`foundation-${i}`);
  for (let i = 0; i < 7; i++) keys.push(`tableau-${i}`);
  for (const key of keys) {
    const el = document.createElement('div');
    el.className = 'slot';
    el.dataset.slot = key;
    el.textContent = key === 'stock' ? '\u21ba' : '';
    if (key.startsWith('foundation-')) {
      const suit = Number(key.split('-')[1]);
      el.textContent = SUIT_SYMBOLS[suit];
      el.classList.add(isRed(suit * 13) ? 'slot-red' : 'slot-dark');
    }
    board.appendChild(el);
    slotEls.set(key, el);
  }
}

function pileRect(key) {
  const { piles } = geo;
  if (key === 'stock') return piles.stock;
  if (key === 'waste') return piles.waste;
  const [kind, index] = key.split('-');
  return kind === 'foundation'
    ? piles.foundations[Number(index)]
    : piles.tableau[Number(index)];
}

// ---------------------------------------------------------------- cards ---

function allCards() {
  return [...state.stock, ...state.waste, ...state.foundations.flat(), ...state.tableau.flat()];
}

// --------------------------------------------------------------- layout ---

function measure() {
  const width = board.clientWidth || 320;
  const height = board.clientHeight || 480;
  const wide = width >= 640; // landscape or tablet: let the layout breathe
  const topGap = wide ? GAP * 4 : GAP * 2;

  const byWidth = Math.floor((width - GAP * 8) / 7);
  // Cards may keep growing on wide screens, but never so much that the
  // columns below lose room to fan out.
  const cap = wide ? Math.floor((height - GAP - topGap) / 3.2 / CARD_RATIO) : Infinity;
  const cw = Math.max(24, Math.min(byWidth, cap));
  const ch = Math.round(cw * CARD_RATIO);
  const left = Math.max(GAP, Math.floor((width - (7 * cw + GAP * 6)) / 2));
  const colX = i => left + i * (cw + GAP);
  const topY = GAP;
  const tableauY = topY + ch + topGap;
  const available = Math.max(ch * 1.4, height - tableauY - GAP);

  const piles = {
    stock: { x: colX(0), y: topY },
    waste: { x: colX(1), y: topY },
    foundations: [0, 1, 2, 3].map(i => ({ x: colX(3 + i), y: topY })),
    tableau: [0, 1, 2, 3, 4, 5, 6].map(i => ({ x: colX(i), y: tableauY })),
  };

  const positions = new Map();

  state.stock.forEach((card, i) => positions.set(card.id, { x: piles.stock.x, y: piles.stock.y, z: 10 + i }));
  state.waste.forEach((card, i) => {
    const fromTop = state.waste.length - 1 - i;
    const fan = Math.max(0, 2 - fromTop) * cw * 0.16;
    positions.set(card.id, { x: piles.waste.x + fan, y: piles.waste.y, z: 10 + i });
  });
  state.foundations.forEach((pile, s) => {
    pile.forEach((card, i) => positions.set(card.id, { x: piles.foundations[s].x, y: piles.foundations[s].y, z: 10 + i }));
  });
  state.tableau.forEach((column, ci) => {
    if (!column.length) return;
    const offsets = [0];
    for (let i = 1; i < column.length; i++) {
      offsets.push(offsets[i - 1]
        + (column[i].faceUp ? ch * (wide ? 0.34 : 0.3) : ch * (wide ? 0.16 : 0.14)));
    }
    const total = offsets[offsets.length - 1];
    const scaled = total > 0 && total + ch > available
      ? Math.max(0.06, (available - ch) / total)
      : 1;
    column.forEach((card, i) => {
      positions.set(card.id, { x: piles.tableau[ci].x, y: tableauY + offsets[i] * scaled, z: 10 + i });
    });
  });

  geo = { cw, ch, piles, positions };
}

// --------------------------------------------------------------- render ---

function isSelectedId(id) {
  return !!selected && selected.cards.some(card => card.id === id);
}

function updateSelectionClasses() {
  for (const [id, el] of cardEls) el.classList.toggle('selected', isSelectedId(id));
}

function render() {
  // Show the active board before measuring it, so the layout sees real sizes.
  board.hidden = mode !== 'klondike';
  spiderBoardEl.hidden = mode !== 'spider';
  freecellBoardEl.hidden = mode !== 'freecell';

  if (mode === 'freecell') {
    if (freecellBoard) freecellBoard.render(state);
  } else if (mode === 'spider') {
    if (spiderBoard) spiderBoard.render(state);
  } else {
    renderKlondike();
  }
  updateHud();
}

function renderKlondike() {
  const cards = allCards();
  const present = new Set(cards.map(card => card.id));

  for (const [id, el] of [...cardEls]) {
    if (!present.has(id)) {
      el.remove();
      cardEls.delete(id);
    }
  }
  for (const card of cards) {
    if (!cardEls.has(card.id)) {
      const el = createCardEl(card);
      cardEls.set(card.id, el);
      board.appendChild(el);
    }
  }

  measure();

  const hintIds = hint ? new Set(hint.cardIds) : null;
  const cardFont = Math.round(geo.cw * 0.24);
  const slotFont = Math.round(geo.cw * 0.4);
  const animating = animate;

  for (const card of cards) {
    const el = cardEls.get(card.id);
    const p = geo.positions.get(card.id);
    const prev = lastPositions.get(card.id);
    if (prev && (prev.x !== p.x || prev.y !== p.y)) {
      el.classList.toggle('moving', animating);
    }
    el.style.width = `${geo.cw}px`;
    el.style.height = `${geo.ch}px`;
    el.style.fontSize = `${cardFont}px`;
    el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
    el.style.zIndex = String(p.z);
    el.classList.toggle('face-down', !card.faceUp);
    el.classList.toggle('selected', isSelectedId(card.id));
    el.classList.toggle('hint', !!hintIds && hintIds.has(card.id));
  }

  lastPositions = geo.positions;
  if (animating) scheduleMovingCleanup();

  const hintSlot = hint && hint.target ? slotKeyFor(hint.target) : null;
  for (const [key, el] of slotEls) {
    const r = pileRect(key);
    el.style.width = `${geo.cw}px`;
    el.style.height = `${geo.ch}px`;
    el.style.fontSize = `${slotFont}px`;
    el.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`;
    el.classList.toggle('hint-target', hintSlot === key);
  }
}

function updateHud() {
  const autoRunning = !!autoTimer;
  const spiderMode = mode === 'spider';
  const won = activeRules().isWon(state);
  winOverlay.hidden = !won && !timedOut;
  if (won && !celebrated) {
    celebrated = true;
    celebrate(sparkleCanvas);
  } else if (!won) {
    celebrated = false;
  }

  board.hidden = mode !== 'klondike';
  spiderBoardEl.hidden = mode !== 'spider';
  freecellBoardEl.hidden = mode !== 'freecell';

  const locked = autoRunning || replaying || timedOut;
  undoBtn.disabled = locked || cursor === 0;
  redoBtn.disabled = locked || cursor >= history.length - 1;
  hintBtn.hidden = false;
  hintBtn.disabled = locked;
  autoBtn.hidden = !autoCompleteAvailable();
  autoBtn.disabled = locked;
  dailyBtn.hidden = mode === 'spider';
  dealBtn.hidden = mode === 'spider';
  difficultyBtn.hidden = mode === 'freecell';
  dailyTag.hidden = mode === 'spider' || !daily;
  modeBtn.textContent = mode === 'klondike' ? 'Spider'
    : mode === 'spider' ? 'FreeCell' : 'Klondike';
  movesEl.textContent = String(cursor);
  stuckEl.hidden = !(!won && !timedOut && !replaying && !autoRunning && isStuck());
  updateSoundButton();
  updateAmbientButton();
  updateStats();
}

function updateSoundButton() {
  const on = soundEnabled();
  soundBtn.textContent = on ? 'Sound' : 'Muted';
  soundBtn.classList.toggle('is-off', !on);
  soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function updateAmbientButton() {
  const on = ambientEnabled();
  ambientBtn.textContent = on ? 'Music' : 'Music off';
  ambientBtn.classList.toggle('is-off', !on);
  ambientBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function slotKeyFor(target) {
  if (target.pile === 'foundation') return `foundation-${target.index}`;
  if (target.pile === 'tableau') return `tableau-${target.index}`;
  return target.pile;
}

// -------------------------------------------------------------- locating ---

function locateCard(id) {
  for (let i = state.stock.length - 1; i >= 0; i--) {
    if (state.stock[i].id === id) return { pile: 'stock', index: 0, cardIndex: i };
  }
  for (let i = state.waste.length - 1; i >= 0; i--) {
    if (state.waste[i].id === id) return { pile: 'waste', index: 0, cardIndex: i };
  }
  for (let s = 0; s < state.foundations.length; s++) {
    const pile = state.foundations[s];
    for (let i = 0; i < pile.length; i++) {
      if (pile[i].id === id) return { pile: 'foundation', index: s, cardIndex: i };
    }
  }
  for (let c = 0; c < state.tableau.length; c++) {
    const column = state.tableau[c];
    for (let i = 0; i < column.length; i++) {
      if (column[i].id === id) return { pile: 'tableau', index: c, cardIndex: i };
    }
  }
  return null;
}

// What a card could be dragged/selected as, or null if it is not movable.
function dragInfoFor(id) {
  const loc = locateCard(id);
  if (!loc) return null;

  if (loc.pile === 'stock') return { pile: 'stock', index: 0, cardIndex: loc.cardIndex, cards: [] };

  if (loc.pile === 'waste') {
    const top = state.waste.length - 1;
    if (loc.cardIndex !== top) return null;
    return { pile: 'waste', index: 0, cardIndex: top, cards: [state.waste[top]] };
  }

  if (loc.pile === 'foundation') {
    const pile = state.foundations[loc.index];
    const top = pile.length - 1;
    if (loc.cardIndex !== top) return null;
    return { pile: 'foundation', index: loc.index, cardIndex: top, cards: [pile[top]] };
  }

  const column = state.tableau[loc.index];
  const run = column.slice(loc.cardIndex);
  if (!isRun(run)) return null;
  return { pile: 'tableau', index: loc.index, cardIndex: loc.cardIndex, cards: run };
}

// Translate dragging/selecting some cards onto a destination pile into a move.
function moveFor(info, target) {
  if (!info || !target) return null;

  if (info.pile === 'waste') {
    if (target.pile === 'foundation') return { type: 'wasteToFoundation' };
    if (target.pile === 'tableau') return { type: 'wasteToTableau', column: target.index };
    return null;
  }

  if (info.pile === 'tableau') {
    if (target.pile === 'tableau') {
      if (target.index === info.index) return null;
      return { type: 'tableauToTableau', from: info.index, to: target.index, cardIndex: info.cardIndex };
    }
    if (target.pile === 'foundation') {
      if (info.cards.length !== 1) return null;
      return { type: 'tableauToFoundation', column: info.index, cardIndex: info.cardIndex };
    }
    return null;
  }

  if (info.pile === 'foundation') {
    if (target.pile === 'tableau') return { type: 'foundationToTableau', suit: info.index, column: target.index };
    return null;
  }

  return null;
}

// ------------------------------------------------------------ score/timer ---

function formatTime(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function elapsedNow() {
  return timer.running ? Date.now() - timer.startedAt : timer.elapsed;
}

function liveScore() {
  const seconds = Math.floor(elapsedNow() / 1000);
  const penalty = Math.floor(seconds / TIME_PENALTY_STEP);
  return Math.max(0, baseScore - penalty);
}

function loadBest() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    return {};
  }
}

function saveBest(all) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(all));
  } catch (err) {
    // Storage unavailable: best runs just stay for this session.
  }
}

function bestEntry() {
  return loadBest()[bestKey()] || null;
}

function describeBest(entry) {
  return entry ? `${entry.score} \u00b7 ${formatTime(entry.time)}` : '\u2014';
}

function updateStats() {
  scoreEl.textContent = String(liveScore());
  timeEl.textContent = formatTime(elapsedNow());
  const countingDown = !!countdownId;
  timeLeftWrap.hidden = !countingDown;
  if (countingDown) {
    const seconds = Math.ceil(Math.max(0, countdownEndsAt - Date.now()) / 1000);
    timeLeftEl.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
  bestEl.textContent = describeBest(bestEntry());
  if (mode === 'spider') {
    difficultyBtn.textContent = state.suits > 1 ? `${state.suits} suits` : '1 suit';
  } else if (mode === 'freecell') {
    difficultyBtn.textContent = 'FreeCell';
  } else {
    difficultyBtn.textContent = state.drawCount === 3 ? 'Draw 3' : 'Draw 1';
  }
  const tagged = daily || weekly || monthly;
  dailyBtn.classList.toggle('is-active', !!tagged && mode !== 'spider');
  dailyTag.hidden = mode === 'spider' || !tagged;
  if (daily) {
    dailyKindEl.textContent = 'Daily';
    dailyDateEl.textContent = formatDailyLabel(daily);
  } else if (weekly) {
    dailyKindEl.textContent = 'Weekly';
    dailyDateEl.textContent = `#${state.seed}`;
  } else if (monthly) {
    dailyKindEl.textContent = 'Monthly';
    dailyDateEl.textContent = `#${state.seed}`;
  }
  dealNumberEl.textContent = String(state.seed);
}

function formatDailyLabel(date) {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// ------------------------------------------------------------- deals ------

function loadRecentDeals() {
  try {
    const raw = localStorage.getItem(DEALS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) {
      return parsed.filter(n => Number.isFinite(n) && n >= 0).slice(0, RECENT_DEALS_MAX);
    }
  } catch (err) {
    // storage unavailable: no history to show
  }
  return [];
}

function rememberDeal(seed) {
  const list = loadRecentDeals().filter(n => n !== seed);
  list.unshift(seed);
  try {
    localStorage.setItem(DEALS_KEY, JSON.stringify(list.slice(0, RECENT_DEALS_MAX)));
  } catch (err) {
    // storage unavailable: the list just isn't kept
  }
}

function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) {
      return parsed.filter(n => Number.isInteger(n) && n > 0);
    }
  } catch (err) {
    // storage unavailable: no favourites to show
  }
  return [];
}

function saveFavorites(list) {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(list));
  } catch (err) {
    // storage unavailable: favourites just stay for this session
  }
}

function toggleFavorite(seed) {
  const list = loadFavorites();
  const at = list.indexOf(seed);
  if (at >= 0) list.splice(at, 1);
  else list.unshift(seed);
  saveFavorites(list);
}

function renderRecentDeals() {
  const recent = loadRecentDeals();
  const favourites = loadFavorites();
  // Favourites float to the top; a stable sort keeps recency inside each group.
  const ordered = [...recent].sort((a, b) => {
    const fa = favourites.includes(a) ? 0 : 1;
    const fb = favourites.includes(b) ? 0 : 1;
    return fa - fb;
  });

  dealRecent.textContent = '';
  for (const seed of ordered) {
    const favourite = favourites.includes(seed);

    const row = document.createElement('div');
    row.className = 'deal-row' + (favourite ? ' is-fav' : '');

    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'deal-star';
    star.textContent = favourite ? '\u2605' : '\u2606';
    star.setAttribute('aria-label', favourite
      ? `Remove deal ${seed} from favourites`
      : `Add deal ${seed} to favourites`);
    star.addEventListener('click', () => {
      toggleFavorite(seed);
      renderRecentDeals();
    });

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-small';
    btn.textContent = `#${seed}`;
    btn.addEventListener('click', () => dealNumber(seed));

    row.append(star, btn);
    dealRecent.appendChild(row);
  }
}

function openDealPanel() {
  dealInput.value = String(state.seed);
  dealInput.classList.remove('is-invalid');
  renderRecentDeals();
  dealPanel.hidden = false;
  dealInput.focus();
  dealInput.select();
}

function closeDealPanel() {
  dealPanel.hidden = true;
  dealInput.blur();
}

function dealNumber(value) {
  const text = String(value).trim();
  if (!/^\d{1,10}$/.test(text)) return false;
  const seed = Number(text) >>> 0;
  closeDealPanel();
  startNewGame({ seed });
  return true;
}

// The timed options in the deal picker: the board in the field, or a random
// one when the field is not a number, against the clock.
function dealTimed(minutes) {
  const text = dealInput.value.trim();
  const seed = /^\d{1,10}$/.test(text)
    ? Number(text) >>> 0
    : 1 + Math.floor(Math.random() * 999999999);
  closeDealPanel();
  startNewGame({ seed, timed: minutes });
}

// -------------------------------------------------------- daily archive ---

function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadDailyResults() {
  try {
    const raw = localStorage.getItem(DAILY_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    return {};
  }
}

function saveDailyResults(results) {
  try {
    localStorage.setItem(DAILY_KEY, JSON.stringify(results));
  } catch (err) {
    // storage unavailable: the archive just isn't kept
  }
}

function recordDailyResult(date, result) {
  if (!date) return;
  const results = loadDailyResults();
  const key = dayKey(date);
  if (results[key] === 'win' && result === 'loss') return; // a win stands
  results[key] = result;
  saveDailyResults(results);
}

function loadWeeklyResults() {
  try {
    const raw = localStorage.getItem(WEEK_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    return {};
  }
}

function saveWeeklyResults(results) {
  try {
    localStorage.setItem(WEEK_KEY, JSON.stringify(results));
  } catch (err) {
    // storage unavailable: the record just isn't kept
  }
}

function recordWeeklyResult(result) {
  if (!weekly) return;
  const results = loadWeeklyResults();
  const key = String(weekly);
  if (results[key] === 'win' && result === 'loss') return; // a win stands
  results[key] = result;
  saveWeeklyResults(results);
}

function loadMonthlyResults() {
  try {
    const raw = localStorage.getItem(MONTH_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    return {};
  }
}

function saveMonthlyResults(results) {
  try {
    localStorage.setItem(MONTH_KEY, JSON.stringify(results));
  } catch (err) {
    // storage unavailable: the record just isn't kept
  }
}

function recordMonthlyResult(result) {
  if (!monthly) return;
  const results = loadMonthlyResults();
  const key = String(monthly);
  if (results[key] === 'win' && result === 'loss') return; // a win stands
  results[key] = result;
  saveMonthlyResults(results);
}

function loadCuratedResults() {
  try {
    const raw = localStorage.getItem(CURATED_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    return {};
  }
}

function saveCuratedResults(results) {
  try {
    localStorage.setItem(CURATED_KEY, JSON.stringify(results));
  } catch (err) {
    // storage unavailable: the record just isn't kept
  }
}

function recordCuratedResult(result) {
  if (!curated) return;
  const results = loadCuratedResults();
  if (results[curated] === 'win' && result === 'loss') return; // a win stands
  results[curated] = result;
  saveCuratedResults(results);
}

// -------------------------------------------------------- save and resume ---

// The unfinished game is kept after every move and undo, so closing or
// reloading the app drops the player back where they were. It is cleared when
// a game is won or a new one starts.
function saveGame() {
  if (winRecorded) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      version: 1,
      mode,
      drawCount,
      spiderSuits,
      daily: daily ? dayKey(daily) : null,
      weekly: weekly || null,
      monthly: monthly || null,
      curated: curated || null,
      elapsed: timer.elapsed,
      cursor,
      history,
    }));
  } catch (err) {
    // storage unavailable: the game just isn't kept
  }
}

function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch (err) {
    // storage unavailable: nothing to clear
  }
}

function parseDayKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key));
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function isSavedState(state, gameMode) {
  if (!state || typeof state !== 'object') return false;
  if (gameMode === 'klondike') {
    return Array.isArray(state.stock) && Array.isArray(state.waste)
      && Array.isArray(state.foundations) && state.foundations.length === 4
      && Array.isArray(state.tableau) && state.tableau.length === 7;
  }
  if (gameMode === 'spider') {
    return Array.isArray(state.stock) && Array.isArray(state.tableau)
      && state.tableau.length === 10 && Array.isArray(state.foundations);
  }
  if (gameMode === 'freecell') {
    return Array.isArray(state.cells) && state.cells.length === 4
      && Array.isArray(state.foundations) && state.foundations.length === 4
      && Array.isArray(state.tableau) && state.tableau.length === 8;
  }
  return false;
}

function restoreGame() {
  let raw = null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
  } catch (err) {
    return false;
  }
  if (!raw) return false;

  let save = null;
  try {
    save = JSON.parse(raw);
  } catch (err) {
    return false;
  }
  if (!save || save.version !== 1) return false;
  if (save.mode !== 'klondike' && save.mode !== 'spider') return false;
  if (!Array.isArray(save.history) || !save.history.length) return false;

  const entries = save.history
    .filter(entry => entry && typeof entry.score === 'number' && isSavedState(entry.state, save.mode));
  if (!entries.length) return false;

  const at = Number.isInteger(save.cursor) && save.cursor >= 0 && save.cursor < entries.length
    ? save.cursor
    : entries.length - 1;

  const rules = save.mode === 'spider' ? spiderRules
    : save.mode === 'freecell' ? freecellRules
    : klondikeRules;
  if (rules.isWon(entries[at].state)) return false; // a finished game is never kept

  mode = save.mode;
  if (mode === 'klondike') drawCount = save.drawCount === 3 ? 3 : 1;
  else spiderSuits = save.spiderSuits === 2 || save.spiderSuits === 4 ? save.spiderSuits : 1;

  const restored = parseDayKey(save.daily);
  if (save.daily && !restored) return false;
  daily = restored;
  weekly = Number.isInteger(save.weekly) && save.weekly > 0 && save.weekly <= 999999999
    ? save.weekly
    : null;
  monthly = Number.isInteger(save.monthly) && save.monthly > 0 && save.monthly <= 999999999
    ? save.monthly
    : null;
  curated = typeof save.curated === 'string' && save.curated.length <= 64 ? save.curated : null;

  history = entries;
  cursor = at;
  state = history[cursor].state;
  baseScore = history[cursor].score;
  timer.elapsed = Number.isFinite(save.elapsed) ? Math.max(0, save.elapsed) : 0;
  winRecorded = false;
  celebrated = false;
  return true;
}

function openDailyPanel() {
  renderChallengeTabs();
  if (challengeTab === 'weekly') renderWeekly();
  else if (challengeTab === 'monthly') renderMonthly();
  else if (challengeTab === 'curated') renderCurated();
  else renderCalendar();
  dailyView.hidden = challengeTab !== 'daily';
  weeklyView.hidden = challengeTab !== 'weekly';
  monthlyView.hidden = challengeTab !== 'monthly';
  curatedView.hidden = challengeTab !== 'curated';
  dailyPanel.hidden = false;
}

const CHALLENGE_TABS = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Month' },
  { id: 'curated', label: 'Deals' },
];

function renderChallengeTabs() {
  challengeTabsEl.textContent = '';
  for (const tab of CHALLENGE_TABS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stats-tab';
    btn.textContent = tab.label;
    btn.classList.toggle('is-active', challengeTab === tab.id);
    btn.addEventListener('click', () => {
      challengeTab = tab.id;
      openDailyPanel();
    });
    challengeTabsEl.appendChild(btn);
  }
}

function renderWeekly() {
  const results = loadWeeklyResults();
  const start = weekStart(new Date());
  const currentSeed = weeklySeed(start);
  const currentResult = results[String(currentSeed)];
  weeklyCurrentEl.textContent = `Week of ${formatWeekLabel(start)}`;
  weeklyRateEl.textContent = `Deal #${currentSeed} \u00b7 ${
    currentResult === 'win' ? 'won' : currentResult === 'loss' ? 'lost' : 'not played yet'
  }`;

  weekListEl.textContent = '';
  for (let i = 0; i < 6; i++) {
    const s = weekStart(new Date());
    s.setDate(s.getDate() - 7 * i);
    const seed = weeklySeed(s);
    const result = results[String(seed)];

    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'week-row'
      + (result === 'win' ? ' is-win' : result === 'loss' ? ' is-loss' : '')
      + (i === 0 ? ' is-current' : '');

    const name = document.createElement('span');
    name.className = 'week-name';
    name.textContent = i === 0 ? `This week \u00b7 ${formatWeekLabel(s)}` : formatWeekLabel(s);
    const deal = document.createElement('span');
    deal.className = 'week-deal';
    deal.textContent = `#${seed}`;
    const mark = document.createElement('span');
    mark.className = 'week-mark';
    mark.textContent = result === 'win' ? '\u2713' : result === 'loss' ? '\u2715' : '\u2014';

    row.append(name, deal, mark);
    row.addEventListener('click', () => {
      dailyPanel.hidden = true;
      startNewGame({ seed, weekly: seed });
    });
    weekListEl.appendChild(row);
  }
}

function formatWeekLabel(start) {
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const fmt = d => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${fmt(start)} \u2013 ${fmt(end)}`;
}

function curatedGameLabel(entry) {
  if (entry.game === 'klondike') return `Klondike \u00b7 Draw ${entry.draw}`;
  if (entry.game === 'spider') return `Spider \u00b7 ${entry.suits} suit${entry.suits > 1 ? 's' : ''}`;
  return 'FreeCell';
}

function renderCurated() {
  const results = loadCuratedResults();
  const dealt = CURATED_DEALS.filter(entry => results[entry.key]).length;
  const won = CURATED_DEALS.filter(entry => results[entry.key] === 'win').length;
  curatedRateEl.textContent = dealt
    ? `${dealt} of ${CURATED_DEALS.length} played \u00b7 ${won} won`
    : 'None played yet \u2014 pick one and deal it';

  curatedListEl.textContent = '';
  for (const entry of CURATED_DEALS) {
    const result = results[entry.key];

    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'curated-row'
      + (result === 'win' ? ' is-win' : result === 'loss' ? ' is-loss' : '');

    const main = document.createElement('span');
    main.className = 'curated-main';
    const name = document.createElement('span');
    name.className = 'curated-name';
    const tag = document.createElement('b');
    tag.className = `curated-tag tag-${entry.tag}`;
    tag.textContent = entry.tag;
    name.append(tag, document.createTextNode(curatedGameLabel(entry)));
    const note = document.createElement('span');
    note.className = 'curated-note';
    note.textContent = entry.note;
    main.append(name, note);

    const side = document.createElement('span');
    side.className = 'curated-side';
    const deal = document.createElement('span');
    deal.className = 'curated-deal';
    deal.textContent = `#${entry.seed}`;
    const mark = document.createElement('span');
    mark.className = 'curated-mark';
    mark.textContent = result === 'win' ? '\u2713' : result === 'loss' ? '\u2715' : '\u2014';
    side.append(deal, mark);

    row.append(main, side);
    row.addEventListener('click', () => {
      dailyPanel.hidden = true;
      startNewGame({
        seed: entry.seed,
        game: entry.game,
        suits: entry.suits,
        drawCount: entry.draw,
        curated: entry.key,
      });
    });
    curatedListEl.appendChild(row);
  }
}

function renderMonthly() {
  const results = loadMonthlyResults();
  const now = new Date();
  const currentSeed = monthlySeed(now);
  const currentResult = results[String(currentSeed)];
  monthlyCurrentEl.textContent = now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  monthlyRateEl.textContent = `Deal #${currentSeed} \u00b7 ${
    currentResult === 'win' ? 'won' : currentResult === 'loss' ? 'lost' : 'not played yet'
  }`;

  monthListEl.textContent = '';
  for (let i = 0; i < 6; i++) {
    const month = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const seed = monthlySeed(month);
    const result = results[String(seed)];

    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'week-row'
      + (result === 'win' ? ' is-win' : result === 'loss' ? ' is-loss' : '')
      + (i === 0 ? ' is-current' : '');

    const name = document.createElement('span');
    name.className = 'week-name';
    name.textContent = i === 0
      ? `This month \u00b7 ${month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`
      : month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const deal = document.createElement('span');
    deal.className = 'week-deal';
    deal.textContent = `#${seed}`;
    const mark = document.createElement('span');
    mark.className = 'week-mark';
    mark.textContent = result === 'win' ? '\u2713' : result === 'loss' ? '\u2715' : '\u2014';

    row.append(name, deal, mark);
    row.addEventListener('click', () => {
      dailyPanel.hidden = true;
      startNewGame({ seed, monthly: seed });
    });
    monthListEl.appendChild(row);
  }
}

function renderCalendar() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const year = today.getFullYear();
  const month = today.getMonth();

  dailyMonthEl.textContent = today.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const results = loadDailyResults();
  const offset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let wins = 0;
  let losses = 0;

  calGrid.textContent = '';
  for (let i = 0; i < offset; i++) {
    const blank = document.createElement('div');
    blank.className = 'cal-day cal-blank';
    calGrid.appendChild(blank);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    const key = dayKey(date);
    const result = results[key];
    if (result === 'win') wins++;
    else if (result === 'loss') losses++;

    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cal-day';
    if (date.getTime() > today.getTime()) cell.disabled = true;
    if (date.getTime() === today.getTime()) cell.classList.add('is-today');
    if (result === 'win' || result === 'loss') cell.classList.add(result === 'win' ? 'is-win' : 'is-loss');

    const num = document.createElement('span');
    num.className = 'cal-num';
    num.textContent = String(d);
    cell.appendChild(num);

    if (result === 'win' || result === 'loss') {
      const mark = document.createElement('span');
      mark.className = 'cal-mark';
      mark.textContent = result === 'win' ? '\u2022' : '\u2715';
      cell.appendChild(mark);
    }

    cell.addEventListener('click', () => {
      dailyPanel.hidden = true;
      startNewGame({ seed: dailySeed(date), daily: date });
    });
    calGrid.appendChild(cell);
  }

  const played = wins + losses;
  dailyRateEl.textContent = played
    ? `${played} played \u00b7 ${Math.round((wins / played) * 100)}% won this month`
    : 'No daily deals played this month yet';
}

function statsKey() {
  if (mode === 'spider') return `spider-${state.suits}`;
  if (mode === 'freecell') return 'freecell';
  return `klondike-${state.drawCount === 3 ? 3 : 1}`;
}

function sanitizeGames(games) {
  const out = {};
  for (const [key, value] of Object.entries(games)) {
    if (!value || typeof value !== 'object') continue;
    out[key] = {
      played: Math.max(0, Number(value.played) || 0),
      won: Math.max(0, Number(value.won) || 0),
      streak: Math.max(0, Number(value.streak) || 0),
      bestStreak: Math.max(0, Number(value.bestStreak) || 0),
    };
  }
  return out;
}

function loadWins() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      if (parsed.games && typeof parsed.games === 'object') {
        return sanitizeGames(parsed.games);
      }
      // Upgrading the old single tally: it becomes the Klondike draw-1 record.
      const legacy = sanitizeGames({ 'klondike-1': parsed })['klondike-1'];
      return legacy ? { 'klondike-1': legacy } : {};
    }
  } catch (err) {
    // storage unavailable: fall through to a clean record
  }
  return {};
}

function saveWins(games) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify({ version: 2, games }));
  } catch (err) {
    // storage unavailable: the tally just stays for this session
  }
}

function recordResult(won) {
  const games = loadWins();
  const key = statsKey();
  const stats = games[key] || { played: 0, won: 0, streak: 0, bestStreak: 0 };
  stats.played += 1;
  if (won) {
    stats.won += 1;
    stats.streak += 1;
    if (stats.streak > stats.bestStreak) stats.bestStreak = stats.streak;
  } else {
    stats.streak = 0;
  }
  games[key] = stats;
  saveWins(games);
}

function showWins() {
  renderStatsTabs();
  updateStatsPanel();
  renderBadges();
  renderWinChart();
  statsPanel.hidden = false;
}

// ----------------------------------------------------------- win chart -----

// The last eight weeks of daily deals as columns: full column height is that
// week's played share of the busiest week, and the lit bottom part is the won
// share. Built only from the daily result records already stored.
function renderWinChart() {
  const results = loadDailyResults();
  const weeks = [];
  for (let back = 7; back >= 0; back--) {
    const start = weekStart(new Date());
    start.setDate(start.getDate() - back * 7);
    let played = 0;
    let won = 0;
    for (let day = 0; day < 7; day++) {
      const date = new Date(start);
      date.setDate(date.getDate() + day);
      const result = results[dayKey(date)];
      if (result === 'win') {
        played += 1;
        won += 1;
      } else if (result === 'loss') {
        played += 1;
      }
    }
    weeks.push({ start, played, won });
  }

  const busiest = Math.max(1, ...weeks.map(week => week.played));
  winChartEl.textContent = '';
  for (const week of weeks) {
    const col = document.createElement('div');
    col.className = 'chart-col';

    const wrap = document.createElement('div');
    wrap.className = 'chart-barwrap';
    const bar = document.createElement('div');
    bar.className = 'chart-bar';
    if (week.played > 0) {
      bar.style.height = `${Math.max(8, Math.round((week.played / busiest) * 100))}%`;
      const wonShare = Math.round((week.won / week.played) * 100);
      const lost = document.createElement('div');
      lost.className = 'chart-lost';
      lost.style.height = `${100 - wonShare}%`;
      const wonFill = document.createElement('div');
      wonFill.className = 'chart-won';
      wonFill.style.height = `${wonShare}%`;
      bar.append(lost, wonFill);
    } else {
      bar.classList.add('chart-empty');
    }
    wrap.appendChild(bar);

    const label = document.createElement('span');
    label.className = 'chart-label';
    label.textContent = `${week.start.getDate()}/${week.start.getMonth() + 1}`;

    col.append(wrap, label);
    winChartEl.appendChild(col);
  }
}

// ------------------------------------------------------------- badges ------

// Milestone badges. Each one is derived from what is already stored locally
// (per-type stats, best times, the daily archive), so the earned/locked state
// survives reloads and stays true for wins made before it existed.
const BADGES = [
  {
    id: 'first-win',
    name: 'First win',
    line: 'Clear your first board.',
    earned: ({ totalWon }) => totalWon >= 1,
  },
  {
    id: 'ten-wins',
    name: 'Ten wins',
    line: 'Clear ten boards in total.',
    earned: ({ totalWon }) => totalWon >= 10,
  },
  {
    id: 'streak-five',
    name: 'Five in a row',
    line: 'Win five games back to back.',
    earned: ({ bestStreak }) => bestStreak >= 5,
  },
  {
    id: 'daily-week',
    name: 'Daily week',
    line: 'Win seven daily deals.',
    earned: ({ dailyWins }) => dailyWins >= 7,
  },
  {
    id: 'all-types',
    name: 'Full sweep',
    line: 'Win at least once in every game type.',
    earned: ({ allTypes }) => allTypes,
  },
  {
    id: 'quick-klondike',
    name: 'Under three minutes',
    line: 'Win a Klondike game in under 3:00.',
    earned: ({ quickKlondike }) => quickKlondike,
  },
];

function badgeFacts() {
  const games = loadWins();
  const best = loadBest();
  const daily = loadDailyResults();

  const perType = STATS_TABS.filter(tab => tab.id !== 'all');
  const totalWon = perType.reduce((n, tab) => n + (games[tab.id]?.won || 0), 0);
  const bestStreak = perType.reduce((n, tab) => Math.max(n, games[tab.id]?.bestStreak || 0), 0);
  const dailyWins = Object.values(daily).filter(result => result === 'win').length;
  const allTypes = perType.every(tab => (games[tab.id]?.won || 0) >= 1);
  const quickKlondike = ['1', '3'].some(key => {
    const entry = best[key];
    return entry && entry.time != null && entry.time < 3 * 60 * 1000;
  });

  return { totalWon, bestStreak, dailyWins, allTypes, quickKlondike };
}

function renderBadges() {
  const facts = badgeFacts();
  const badgesEl = document.getElementById('badges');
  badgesEl.textContent = '';
  for (const badge of BADGES) {
    const earned = !!badge.earned(facts);
    const el = document.createElement('div');
    el.className = earned ? 'badge' : 'badge is-locked';

    const name = document.createElement('p');
    name.className = 'badge-name';
    name.textContent = badge.name;
    const line = document.createElement('p');
    line.className = 'badge-line';
    line.textContent = badge.line;
    const state = document.createElement('span');
    state.className = 'badge-state';
    state.textContent = earned ? 'Earned' : 'Locked';

    el.append(name, line, state);
    badgesEl.appendChild(el);
  }
}

// --------------------------------------------------------------- backup ----

// Every locally stored record — per-type stats, best times, the daily,
// weekly and monthly archives, recent deals and the theme — carried as one
// paste-able text block. The unfinished-game snapshot and one-off session
// flags are not records, so they stay out of it.
const BACKUP_KEYS = [STATS_KEY, STORE_KEY, DAILY_KEY, WEEK_KEY, MONTH_KEY, CURATED_KEY, FAV_KEY, DEALS_KEY, THEME_KEY];
let backupStatusTimer = null;

// ------------------------------------------------------------- settings ----

// One place for the scattered options: sound and music toggles, the deck and
// palette picker, the tutorial replay and the save backup. The opener buttons
// that used to show their own panels land on the right section instead.
function openSettings(section) {
  settingsEl.hidden = false;
  if (section) {
    const target = document.getElementById(`settings-${section}`);
    if (target) target.scrollIntoView({ block: 'start' });
  } else if (settingsCard) {
    settingsCard.scrollTop = 0;
  }
}

function closeSettings() {
  settingsEl.hidden = true;
}

function showBackupStatus(message) {  backupStatusEl.textContent = message;
  backupStatusEl.hidden = false;
  if (backupStatusTimer) clearTimeout(backupStatusTimer);
  backupStatusTimer = setTimeout(() => { backupStatusEl.hidden = true; }, 3000);
}

async function exportBackup() {
  const records = {};
  for (const key of BACKUP_KEYS) {
    try {
      records[key] = localStorage.getItem(key);
    } catch (err) {
      records[key] = null;
    }
  }
  const text = JSON.stringify({ app: 'arful-solitary', version: 1, records });
  try {
    await navigator.clipboard.writeText(text);
    showBackupStatus('Backup copied to the clipboard.');
  } catch (err) {
    backupTextEl.value = text;
    showBackupStatus('Copy the text in the field below by hand.');
  }
}

function importBackup() {
  const text = backupTextEl.value.trim();
  if (!text) {
    showBackupStatus('Paste a backup into the field first.');
    return;
  }

  let data = null;
  try {
    data = JSON.parse(text);
  } catch (err) {
    data = null;
  }
  const badBlock = !data || data.app !== 'arful-solitary'
    || !data.records || typeof data.records !== 'object'
    || Object.keys(data.records).some(key => !BACKUP_KEYS.includes(key)
      || (data.records[key] !== null && typeof data.records[key] !== 'string'));
  if (badBlock) {
    showBackupStatus("That doesn't look like an Arful Solitary backup.");
    return;
  }

  try {
    for (const key of BACKUP_KEYS) {
      const raw = data.records[key];
      if (raw == null) continue; // records absent from the backup stay as they are
      localStorage.setItem(key, raw);
    }
  } catch (err) {
    showBackupStatus('Storage refused the import.');
    return;
  }

  theme = loadTheme();
  applyTheme(theme);
  updateThemePicker();
  updateSoundButton();
  updateAmbientButton();
  updateStatsPanel();
  renderBadges();
  updateStats();
  backupTextEl.value = '';
  showBackupStatus('Backup restored.');
}

function renderStatsTabs() {
  statsTabsEl.textContent = '';
  for (const tab of STATS_TABS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stats-tab';
    btn.textContent = tab.label;
    btn.dataset.tab = tab.id;
    btn.addEventListener('click', () => {
      statsTab = tab.id;
      updateStatsPanel();
    });
    statsTabsEl.appendChild(btn);
  }
}

function updateStatsPanel() {
  const games = loadWins();
  let stats;
  if (statsTab === 'all') {
    const perGame = STATS_TABS.map(tab => games[tab.id]).filter(Boolean);
    stats = {
      played: perGame.reduce((n, s) => n + s.played, 0),
      won: perGame.reduce((n, s) => n + s.won, 0),
      streak: perGame.reduce((n, s) => n + s.streak, 0),
      bestStreak: perGame.reduce((n, s) => Math.max(n, s.bestStreak), 0),
    };
  } else {
    stats = games[statsTab] || { played: 0, won: 0, streak: 0, bestStreak: 0 };
  }
  const rate = stats.played ? Math.round((stats.won / stats.played) * 100) : 0;
  statPlayed.textContent = String(stats.played);
  statRate.textContent = `${rate}%`;
  statStreak.textContent = String(stats.streak);
  statBest.textContent = String(stats.bestStreak);
  for (const btn of statsTabsEl.children) {
    btn.classList.toggle('is-active', btn.dataset.tab === statsTab);
  }
}

function startTimer() {
  if (timer.running || activeRules().isWon(state)) return;
  timer.running = true;
  timer.startedAt = Date.now() - timer.elapsed;
  timer.id = setInterval(updateStats, 250);
}

// ---------------------------------------------------------- countdown ------

// The race clock for a timed game: it runs from the deal, beside the normal
// timer, and locks the board when it reaches zero. A win stops it and the
// usual best-time records apply.
function startCountdown() {
  stopCountdown();
  countdownEndsAt = Date.now() + timeLimit * 1000;
  countdownId = setInterval(tickCountdown, 250);
  updateStats();
}

function stopCountdown() {
  if (countdownId) clearInterval(countdownId);
  countdownId = null;
}

function tickCountdown() {
  if (!countdownId) return;
  updateStats();
  if (Date.now() >= countdownEndsAt) {
    stopCountdown();
    handleTimeout();
  }
}

function handleTimeout() {
  timedOut = true;
  stopTimer();
  stopAuto();
  playBuzz();
  winTextEl.textContent = 'Out of time.';
  winScoreEl.textContent = String(liveScore());
  winTimeEl.textContent = formatTime(elapsedNow());
  winBestEl.textContent = describeBest(bestEntry());
  winDealEl.textContent = String(state.seed);
  shareBtn.hidden = true;
  winReplayBtn.hidden = true;
  winOverlay.hidden = false;
  render(); // lock the board and refresh the HUD
}

function stopTimer() {
  if (!timer.running) return;
  timer.elapsed = Date.now() - timer.startedAt;
  timer.running = false;
  if (timer.id) clearInterval(timer.id);
  timer.id = null;
}

function resetTimer() {
  stopTimer();
  timer.elapsed = 0;
}

function bestKey() {
  if (mode === 'spider') return `spider-${state.suits}`;
  if (mode === 'freecell') return 'freecell';
  return String(state.drawCount);
}

function checkWin() {
  if (winRecorded || !activeRules().isWon(state)) return;
  winRecorded = true;
  stopTimer();
  stopCountdown();
  clearSave();

  const time = elapsedNow();
  const finalScore = liveScore();
  const best = loadBest();
  const key = bestKey();
  const entry = best[key] || { score: 0, time: null };
  if (finalScore > entry.score) entry.score = finalScore;
  if (entry.time == null || time < entry.time) entry.time = time;
  best[key] = entry;
  saveBest(best);
  recordResult(true);
  if (daily) recordDailyResult(daily, 'win');
  if (weekly) recordWeeklyResult('win');
  if (monthly) recordMonthlyResult('win');
  if (curated) recordCuratedResult('win');

  winTextEl.textContent = mode === 'spider'
    ? 'All eight runs cleared off the board.'
    : mode === 'freecell'
      ? 'All 52 cards are home.'
      : 'All 52 cards reached their foundations.';
  winScoreEl.textContent = String(finalScore);
  winTimeEl.textContent = formatTime(time);
  winBestEl.textContent = describeBest(entry);
  winDealEl.textContent = String(state.seed);
  lastWin = {
    game: mode === 'spider' ? 'Spider' : mode === 'freecell' ? 'FreeCell' : 'Klondike',
    difficulty: mode === 'spider'
      ? (state.suits > 1 ? `${state.suits} suits` : '1 suit')
      : mode === 'freecell'
        ? 'FreeCell'
        : (state.drawCount === 3 ? 'Draw 3' : 'Draw 1'),
    deal: state.seed,
    moves: cursor,
    time,
    score: finalScore,
    daily: daily ? new Date(daily) : null,
  };
  playWin();
}

// The win card as a short shareable message: the game, its difficulty, the
// deal number, moves, time and score, with a link to the app. Opens the
// system share sheet, or copies the text where there is no share sheet.
const APP_LINK = 'https://arful-solitary-v56v--preview.freemilk.app';

async function shareWin() {
  if (!lastWin) return;
  const lines = [
    `Arful Solitary \u2014 ${lastWin.game} (${lastWin.difficulty}) cleared!`,
    `Deal #${lastWin.deal} \u00b7 ${lastWin.moves} moves \u00b7 ${formatTime(lastWin.time)} \u00b7 ${lastWin.score} points`,
  ];
  if (lastWin.daily) lines.push(`Daily deal ${formatDailyLabel(lastWin.daily)}`);
  lines.push(APP_LINK);
  const text = lines.join('\n');

  if (navigator.share) {
    try {
      await navigator.share({ title: 'Arful Solitary', text });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return; // the sheet was closed
      // no sheet after all: fall through to the clipboard
    }
  }

  try {
    await navigator.clipboard.writeText(text);
    shareBtn.textContent = 'Copied!';
  } catch (err) {
    shareBtn.textContent = 'Share failed';
  }
  setTimeout(() => { shareBtn.textContent = 'Share'; }, 1400);
}

// ------------------------------------------------------------ tutorial -----

// A short guided tour for new players: the board dimmed behind a spotlight on
// the pile being explained, one numbered callout per step. It shows once on
// first launch and can be replayed from the stats panel.
const TUTORIAL_KEY = 'arful-solitary.tutorial.v1';

const TUTORIAL_STEPS = [
  {
    title: 'Moving cards',
    text: 'Drag a card onto a card one rank higher in the other colour, or tap the card and then where it should go.',
    target: { pile: 'tableau', index: 0 },
  },
  {
    title: 'Runs travel together',
    text: 'A stack built in descending alternating colours moves as one. Drag any card in the run and everything above it comes along.',
    target: { pile: 'tableau', index: 1 },
  },
  {
    title: 'Hidden cards flip',
    text: 'Clear the top of a pile and the face-down card beneath turns over on its own.',
    target: { pile: 'tableau', index: 2 },
  },
  {
    title: 'The stock',
    text: 'Tap the deck in the top-left corner to deal fresh cards to the waste pile beside it.',
    target: { pile: 'stock' },
  },
  {
    title: 'The foundations',
    text: 'Build each suit up from Ace to King in the four slots above the board to clear it.',
    target: { pile: 'foundation', index: 0 },
  },
  {
    title: 'Your daily deal',
    text: 'Every day deals the same board for everyone. Try today\u2019s from the Daily button.',
    target: { button: 'daily' },
  },
];

let tutorialStep = 0;
let tutorialOpen = false;

function tutorialSeen() {
  try {
    return localStorage.getItem(TUTORIAL_KEY) === 'done';
  } catch (err) {
    return false;
  }
}

function markTutorialSeen() {
  try {
    localStorage.setItem(TUTORIAL_KEY, 'done');
  } catch (err) {
    // storage unavailable: the tour just shows again next launch
  }
}

function openTutorial() {
  tutorialStep = 0;
  tutorialOpen = true;
  tutorialEl.hidden = false;
  renderTutorial();
}

function closeTutorial() {
  tutorialOpen = false;
  tutorialEl.hidden = true;
  markTutorialSeen();
}

function tutorialRect() {
  const step = TUTORIAL_STEPS[tutorialStep];
  if (!step) return null;
  if (step.target.button) {
    const el = document.getElementById(step.target.button);
    if (!el || el.hidden) return null;
    return el.getBoundingClientRect();
  }
  if (mode !== 'klondike' || !geo) return null;
  const key = step.target.pile === 'tableau'
    ? `tableau-${step.target.index}`
    : step.target.pile === 'foundation'
      ? `foundation-${step.target.index}`
      : step.target.pile;
  const r = pileRect(key);
  const br = board.getBoundingClientRect();
  return { left: br.left + r.x, top: br.top + r.y, width: geo.cw, height: geo.ch };
}

function updateTutorialSpot() {
  const r = tutorialRect();
  tutorialEl.classList.toggle('is-spotless', !r);
  tutorialBadge.textContent = String(tutorialStep + 1);
  if (!r) {
    tutorialSpot.hidden = true;
    tutorialBadge.hidden = true;
    return;
  }
  const pad = 8;
  tutorialSpot.hidden = false;
  tutorialBadge.hidden = false;
  tutorialSpot.style.left = `${r.left - pad}px`;
  tutorialSpot.style.top = `${r.top - pad}px`;
  tutorialSpot.style.width = `${r.width + pad * 2}px`;
  tutorialSpot.style.height = `${r.height + pad * 2}px`;
  tutorialBadge.style.left = `${r.left - pad}px`;
  tutorialBadge.style.top = `${r.top - pad}px`;
}

function renderTutorial() {
  const step = TUTORIAL_STEPS[tutorialStep];
  if (!step) return;
  tutorialTitle.textContent = step.title;
  tutorialTextEl.textContent = step.text;
  tutorialNext.textContent = tutorialStep === TUTORIAL_STEPS.length - 1 ? 'Got it' : 'Next';
  tutorialDots.textContent = '';
  for (let i = 0; i < TUTORIAL_STEPS.length; i++) {
    const dot = document.createElement('span');
    dot.className = i === tutorialStep ? 'dot is-active' : 'dot';
    tutorialDots.appendChild(dot);
  }
  updateTutorialSpot();
}

function tableauFaceUpCount(s) {
  let count = 0;
  for (const column of s.tableau) {
    for (const card of column) if (card.faceUp) count++;
  }
  return count;
}

function playMoveSound(before, after, move) {
  if (!move) return;
  const completed = mode === 'spider'
    && after.foundations.length > before.foundations.length;
  const toFoundation = completed
    || move.type === 'wasteToFoundation' || move.type === 'tableauToFoundation'
    || move.type === 'cellToFoundation';
  const flipped = tableauFaceUpCount(after) > tableauFaceUpCount(before);
  if (toFoundation) {
    playThud();
    hapticFoundation();
    if (flipped) setTimeout(playChime, 95);
  } else if (flipped) {
    playChime();
  } else {
    playSlide();
  }
}

// ----------------------------------------------------------- hint / auto ---

function autoCompleteAvailable() {
  if (activeRules().isWon(state)) return false;
  return state.tableau.every(column => column.every(card => card.faceUp));
}

function showHint() {
  if (autoTimer || replaying || timedOut) return;
  selected = null;
  if (spiderBoard) spiderBoard.clearSelection();
  hint = activeRules().findHint(state);
  render();
  if (!hint && hintLabelTimer == null) {
    hintBtn.textContent = 'No moves';
    hintLabelTimer = setTimeout(() => {
      hintLabelTimer = null;
      hintBtn.textContent = 'Hint';
    }, 1400);
  }
}

function stopAuto() {
  if (autoTimer) clearInterval(autoTimer);
  autoTimer = null;
}

function autoStep() {
  if (!autoTimer) return;
  const rules = activeRules();
  const move = rules.findAutoMove(state);
  if (!move) {
    stopAuto();
    render();
    return;
  }
  if (move.type === 'draw') {
    autoDraws++;
    if (autoDraws > 200) { // safety net: never spin the stock forever
      stopAuto();
      render();
      return;
    }
  } else {
    autoDraws = 0;
  }
  autoSteps++; // second safety net for engines with no draw loop (Spider)
  if (autoSteps > 500) {
    stopAuto();
    render();
    return;
  }
  const next = rules.applyMove(state, move);
  if (!next) {
    stopAuto();
    render();
    return;
  }
  commit(next, rules.scoreDelta(state, next, move), move);
  if (rules.isWon(next) || !rules.findAutoMove(next)) {
    stopAuto();
    render();
  }
}

function startAutoComplete() {
  if (autoTimer || replaying || timedOut || !autoCompleteAvailable()) return;
  selected = null;
  hint = null;
  autoDraws = 0;
  autoSteps = 0;
  autoTimer = setInterval(autoStep, 140);
  autoStep();
  render();
}

// --------------------------------------------------------------- history ---

function commit(next, delta = 0, move = null) {
  const before = state;
  baseScore = Math.max(0, baseScore + delta);
  history = history.slice(0, cursor + 1);
  history.push({ state: next, score: baseScore });
  cursor = history.length - 1;
  state = next;
  selected = null;
  hint = null;
  playMoveSound(before, next, move);
  startTimer();
  checkWin();
  animate = true;
  render();
  animate = false;
  saveGame();
}

function attemptMove(move) {
  const rules = activeRules();
  const next = rules.applyMove(state, move);
  if (!next) return false;
  commit(next, rules.scoreDelta(state, next, move), move);
  return true;
}

function stepHistory(delta) {
  const next = cursor + delta;
  if (next < 0 || next >= history.length) return;
  if (drag) endDrag();
  cursor = next;
  state = history[cursor].state;
  baseScore = history[cursor].score;
  if (delta < 0) {
    baseScore = Math.max(0, baseScore + SCORE.undo);
    history[cursor].score = baseScore;
  }
  selected = null;
  gesture = null;
  hint = null;
  lastTap = null;
  if (spiderBoard) spiderBoard.clearSelection();
  if (freecellBoard) freecellBoard.clearSelection();
  if (activeRules().isWon(state)) checkWin();
  animate = true;
  render();
  animate = false;
  if (!replaying) saveGame();
}

// ------------------------------------------------------- stuck detection ---

// True when not a single legal move is left: in Klondike the stock and waste
// are both spent and the tableau is dead, in FreeCell every cell is taken,
// nothing can go home and no run can land. A win that is one move away is by
// definition a legal move, so the banner can never appear then.
function isStuck() {
  if (activeRules().isWon(state)) return false;
  if (mode === 'klondike') return klondikeStuck();
  if (mode === 'freecell') return freecellStuck();
  return false;
}

function klondikeStuck() {
  if (state.stock.length || state.waste.length) return false; // a draw remains

  for (const column of state.tableau) {
    const top = column[column.length - 1];
    if (top && top.faceUp && canPlaceOnFoundation(state, top.id)) return false;
  }
  return !klondikeTableauMoveExists();
}

function klondikeTableauMoveExists() {
  for (let from = 0; from < state.tableau.length; from++) {
    const column = state.tableau[from];
    for (let i = column.length - 1; i >= 0; i--) {
      if (!column[i].faceUp) break; // face-up cards always sit above the hidden ones
      if (!isRun(column.slice(i))) continue;
      for (let to = 0; to < state.tableau.length; to++) {
        if (to === from) continue;
        if (canStackOnTableau(state, column[i].id, to)) return true;
      }
    }
  }
  return false;
}

function freecellStuck() {
  for (const column of state.tableau) {
    const top = column[column.length - 1];
    if (top && freecellRules.canPlaceOnFoundation(state, top.id)) return false;
  }
  for (const card of state.cells) {
    if (card && freecellRules.canPlaceOnFoundation(state, card.id)) return false;
  }

  // An open cell is an escape hatch for any column top card.
  if (freecellRules.freeCells(state) > 0 && state.tableau.some(column => column.length)) {
    return false;
  }

  // Parked cell cards can still come down.
  for (const card of state.cells) {
    if (!card) continue;
    for (let to = 0; to < state.tableau.length; to++) {
      if (freecellRules.canStack(state, card, to)) return false;
    }
  }

  return !freecellRunMoveExists();
}

function freecellRunMoveExists() {
  for (let from = 0; from < state.tableau.length; from++) {
    const column = state.tableau[from];
    for (let i = 0; i < column.length; i++) {
      const run = column.slice(i);
      if (!freecellRules.isRun(run)) continue;
      for (let to = 0; to < state.tableau.length; to++) {
        if (to === from) continue;
        if (!freecellRules.canStack(state, run[0], to)) continue;
        if (run.length > freecellRules.maxRunSize(state, { source: from, destination: to })) continue;
        return true;
      }
    }
  }
  return false;
}

// --------------------------------------------------------------- pointer ---

function targetAt(clientX, clientY) {
  if (!geo) return null;
  const rect = board.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const { cw, ch, piles } = geo;
  const height = board.clientHeight;

  for (let i = 0; i < piles.foundations.length; i++) {
    const r = piles.foundations[i];
    if (x >= r.x - GAP && x <= r.x + cw + GAP && y >= r.y - GAP && y <= r.y + ch + GAP) {
      return { pile: 'foundation', index: i };
    }
  }
  for (let i = 0; i < piles.tableau.length; i++) {
    const r = piles.tableau[i];
    if (x >= r.x - GAP / 2 && x <= r.x + cw + GAP / 2 && y >= r.y - GAP && y <= height) {
      return { pile: 'tableau', index: i };
    }
  }
  return null;
}

function legalTargetsFor(info) {
  const targets = [];
  for (let i = 0; i < 4; i++) targets.push({ pile: 'foundation', index: i });
  for (let i = 0; i < 7; i++) targets.push({ pile: 'tableau', index: i });
  return targets.filter(target => {
    const move = moveFor(info, target);
    return !!move && !!applyMove(state, move);
  });
}

function markDropTargets(info) {
  for (const el of slotEls.values()) el.classList.remove('drop-ok', 'drop-hover');
  for (const target of legalTargetsFor(info)) {
    slotEls.get(slotKeyFor(target))?.classList.add('drop-ok');
  }
}

function highlightTarget(target) {
  for (const el of slotEls.values()) el.classList.remove('drop-hover');
  if (!target || !drag) return;
  const move = moveFor(drag.info, target);
  if (move && applyMove(state, move)) {
    slotEls.get(slotKeyFor(target))?.classList.add('drop-hover');
  }
}

function onPointerDown(e) {
  if (e.button !== undefined && e.button !== 0) return;
  if (autoTimer || replaying || timedOut) return;
  const cardEl = e.target.closest ? e.target.closest('.card') : null;
  const slotEl = e.target.closest ? e.target.closest('.slot') : null;
  if (!cardEl && !slotEl) return;

  const cardId = cardEl ? Number(cardEl.dataset.card) : null;
  const info = cardId != null ? dragInfoFor(cardId) : null;

  gesture = {
    pointerId: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    cardId,
    slotKey: slotEl ? slotEl.dataset.slot : null,
    loc: cardId != null ? locateCard(cardId) : null,
    info,
    dragged: false,
  };

  if (hint) {
    hint = null;
    render();
  }

  if (info && info.pile !== 'stock') e.preventDefault();
}

function startDrag() {
  gesture.dragged = true;
  drag = { info: gesture.info, cardIds: gesture.info.cards.map(card => card.id) };
  selected = null;
  updateSelectionClasses();
  hapticPickup();
  drag.cardIds.forEach((id, i) => {
    const el = cardEls.get(id);
    if (!el) return;
    el.classList.add('dragging');
    el.style.zIndex = String(2000 + i);
  });
  markDropTargets(gesture.info);
}

function moveDrag(e) {
  const dx = e.clientX - gesture.x;
  const dy = e.clientY - gesture.y;
  for (const id of drag.cardIds) {
    const el = cardEls.get(id);
    const p = geo.positions.get(id);
    if (el && p) el.style.transform = `translate3d(${p.x + dx}px, ${p.y + dy}px, 0)`;
  }
  highlightTarget(targetAt(e.clientX, e.clientY));
}

function onPointerMove(e) {
  if (!gesture || e.pointerId !== gesture.pointerId) return;
  if (!gesture.dragged) {
    if (!gesture.info || gesture.info.pile === 'stock') return;
    if (Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) < DRAG_THRESHOLD) return;
    startDrag();
  }
  if (drag) moveDrag(e);
}

function endDrag() {
  if (drag) {
    for (const id of drag.cardIds) {
      const el = cardEls.get(id);
      if (el) el.classList.remove('dragging');
    }
  }
  for (const el of slotEls.values()) el.classList.remove('drop-ok', 'drop-hover');
  drag = null;
}

// The obvious move for a double-tapped card: a waste or column top card goes
// home when it can. Only used in Klondike; FreeCell has its own handler.
function tryAutoMove(cardId) {
  if (mode !== 'klondike') return false;
  const loc = locateCard(cardId);
  if (!loc) return false;
  let move = null;
  if (loc.pile === 'waste' && loc.cardIndex === state.waste.length - 1) {
    move = { type: 'wasteToFoundation' };
  } else if (loc.pile === 'tableau') {
    const column = state.tableau[loc.index];
    if (loc.cardIndex === column.length - 1) {
      move = { type: 'tableauToFoundation', column: loc.index, cardIndex: loc.cardIndex };
    }
  }
  return !!move && attemptMove(move);
}

// ------------------------------------------------------------ win replay ---

// Step back through the game just won: rewind to the deal, then one saved
// history state per press of Next, with the usual glide. Nothing is recorded
// again (the win is already tallied) and nothing new is stored; the replay
// simply walks the existing history.
function startReplay() {
  if (replaying || history.length < 2) return;
  stopAuto();
  replaying = true;
  cursor = 0;
  state = history[0].state;
  baseScore = history[0].score;
  selected = null;
  gesture = null;
  drag = null;
  hint = null;
  lastTap = null;
  if (spiderBoard) spiderBoard.clearSelection();
  if (freecellBoard) freecellBoard.clearSelection();
  replayBar.hidden = false;
  updateReplayBar();
  render();
}

function replayNext() {
  if (!replaying) return;
  if (cursor >= history.length - 1) {
    endReplay();
    return;
  }
  stepHistory(1);
  updateReplayBar();
  if (cursor >= history.length - 1) endReplay(); // the win comes back up
}

function replaySkip() {
  if (!replaying) return;
  cursor = history.length - 1;
  state = history[cursor].state;
  baseScore = history[cursor].score;
  selected = null;
  hint = null;
  if (spiderBoard) spiderBoard.clearSelection();
  if (freecellBoard) freecellBoard.clearSelection();
  endReplay();
  render();
}

function endReplay() {
  replaying = false;
  replayBar.hidden = true;
}

function updateReplayBar() {
  replayCountEl.textContent = `${cursor} / ${history.length - 1}`;
}

function handleTap(g) {
  const now = Date.now();
  const doubleTap = g.cardId != null && lastTap && lastTap.id === g.cardId
    && now - lastTap.at < DOUBLE_TAP_MS;
  lastTap = g.cardId != null ? { id: g.cardId, at: now } : null;
  if (doubleTap && tryAutoMove(g.cardId)) return;

  let target = null;

  if (g.loc) {
    if (g.loc.pile === 'stock') {
      attemptMove({ type: 'draw' });
      return;
    }
    target = { pile: g.loc.pile, index: g.loc.index };
  } else if (g.slotKey) {
    const [pile, index] = g.slotKey.split('-');
    if (pile === 'stock') {
      attemptMove({ type: 'draw' });
      return;
    }
    if (pile === 'waste') return;
    target = { pile, index: Number(index) };
  }

  if (!target) {
    selected = null;
    render();
    return;
  }

  if (selected) {
    const move = moveFor(selected, target);
    if (move && attemptMove(move)) return;
  }

  if (g.cardId != null) {
    const info = dragInfoFor(g.cardId);
    if (info && info.pile !== 'stock') {
      const same = selected
        && selected.pile === info.pile
        && selected.index === info.index
        && selected.cardIndex === info.cardIndex;
      selected = same ? null : info;
      render();
      return;
    }
  }

  selected = null;
  render();
}

function onPointerUp(e) {
  if (!gesture || e.pointerId !== gesture.pointerId) return;
  const g = gesture;
  gesture = null;

  if (g.dragged) {
    const info = g.info;
    const target = targetAt(e.clientX, e.clientY);
    endDrag();
    const move = moveFor(info, target);
    if (move) {
      const next = applyMove(state, move);
      if (next) {
        commit(next, scoreDelta(state, next, move), move);
        return;
      }
    }
    if (target) {
      playBuzz();
      hapticIllegal();
    }
    render(); // illegal or missed drop: snap back to the legal layout
    return;
  }

  handleTap(g);
}

// ------------------------------------------------------------------ boot ---

function buildThemePicker() {
  themeBacksEl.textContent = '';
  for (const back of CARD_BACKS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-swatch';
    btn.dataset.back = back.id;
    const card = document.createElement('span');
    card.className = 'swatch-card';
    card.dataset.back = back.id;
    const label = document.createElement('span');
    label.textContent = back.name;
    btn.append(card, label);
    btn.addEventListener('click', () => setTheme({ ...theme, back: back.id }));
    themeBacksEl.appendChild(btn);
  }

  themePalettesEl.textContent = '';
  for (const palette of PALETTES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-swatch';
    btn.dataset.palette = palette.id;
    const suits = document.createElement('span');
    suits.className = `swatch-suits swatch-${palette.id}`;
    const dark = document.createElement('i');
    dark.className = 's-dark';
    dark.textContent = SUIT_SYMBOLS[0];
    const red = document.createElement('i');
    red.className = 's-red';
    red.textContent = SUIT_SYMBOLS[1];
    suits.append(dark, red);
    const label = document.createElement('span');
    label.textContent = palette.name;
    btn.append(suits, label);
    btn.addEventListener('click', () => setTheme({ ...theme, palette: palette.id }));
    themePalettesEl.appendChild(btn);
  }

  updateThemePicker();
}

function updateThemePicker() {
  for (const btn of themeBacksEl.children) {
    btn.classList.toggle('is-active', btn.dataset.back === theme.back);
  }
  for (const btn of themePalettesEl.children) {
    btn.classList.toggle('is-active', btn.dataset.palette === theme.palette);
  }
}

function setTheme(next) {
  theme = { back: next.back, palette: next.palette };
  applyTheme(theme);
  saveTheme(theme);
  updateThemePicker();
}

function startNewGame(options = {}) {
  stopAuto();
  endReplay();
  stopCountdown();
  timeLimit = null;
  timedOut = false;
  shareBtn.hidden = false;
  winReplayBtn.hidden = false;
  clearSave();
  // Leaving an unfinished game that had moves counts as a loss.
  if (!winRecorded && cursor > 0) {
    recordResult(false);
    if (daily) recordDailyResult(daily, 'loss');
    if (weekly) recordWeeklyResult('loss');
    if (monthly) recordMonthlyResult('loss');
    if (curated) recordCuratedResult('loss');
  }

  // The game type may be chosen by the caller (a curated deal), but only
  // after the abandoned game was scored under its own type.
  if (options.game) mode = options.game;

  const seed = options.seed != null
    ? Number(options.seed) >>> 0
    : 1 + Math.floor(Math.random() * 999999999);

  if (mode === 'spider') {
    if (options.suits) spiderSuits = options.suits === 4 ? 4 : options.suits === 2 ? 2 : 1;
    if (options.drawCount) drawCount = options.drawCount === 3 ? 3 : 1;
    state = spiderRules.newGame(seed, spiderSuits);
  } else if (mode === 'freecell') {
    if (options.drawCount) drawCount = options.drawCount === 3 ? 3 : 1;
    state = freecellRules.newGame(seed);
  } else {
    if (options.drawCount) drawCount = options.drawCount === 3 ? 3 : 1;
    state = newGame(seed, drawCount);
  }

  daily = options.daily || null;
  weekly = options.weekly || null;
  monthly = options.monthly || null;
  curated = options.curated || null;
  rememberDeal(state.seed);
  baseScore = 0;
  history = [{ state, score: 0 }];
  cursor = 0;
  winRecorded = false;
  selected = null;
  gesture = null;
  drag = null;
  hint = null;
  lastTap = null;
  if (options.timed) timeLimit = options.timed === 10 ? 600 : 300;
  resetTimer();
  for (const el of cardEls.values()) el.remove();
  cardEls.clear();
  if (spiderBoard) spiderBoard.reset();
  if (freecellBoard) freecellBoard.reset();
  render();
  if (timeLimit) startCountdown();
}

buildSlots();
applyTheme(theme);
buildThemePicker();
themeBtn.addEventListener('click', () => openSettings('deck'));
spiderBoard = createSpiderBoard(spiderBoardEl, {
  getState: () => (mode === 'spider' && !replaying && !timedOut ? state : null),
  onMove: (move) => attemptMove(move),
  onIllegalDrop: () => { playBuzz(); hapticIllegal(); },
  refresh: () => render(),
  getHint: () => hint,
  clearHint: () => { if (hint) { hint = null; render(); } },
  isAnimating: () => animate,
});
freecellBoard = createFreeCellBoard(freecellBoardEl, {
  getState: () => (mode === 'freecell' && !replaying && !timedOut ? state : null),
  onMove: (move) => attemptMove(move),
  onIllegalDrop: () => { playBuzz(); hapticIllegal(); },
  refresh: () => render(),
  getHint: () => hint,
  clearHint: () => { if (hint) { hint = null; render(); } },
  isAnimating: () => animate,
});
document.addEventListener('pointerdown', unlockAudio);
soundBtn.addEventListener('click', () => {
  setSoundEnabled(!soundEnabled());
  updateSoundButton();
});
ambientBtn.addEventListener('click', () => {
  setAmbientEnabled(!ambientEnabled());
  updateAmbientButton();
});
board.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', onPointerUp);
window.addEventListener('resize', () => {
  render();
  if (tutorialOpen) updateTutorialSpot();
});
document.getElementById('new-game').addEventListener('click', () => startNewGame());
document.getElementById('win-new').addEventListener('click', () => startNewGame());
shareBtn.addEventListener('click', shareWin);
winReplayBtn.addEventListener('click', startReplay);
replayNextBtn.addEventListener('click', replayNext);
replaySkipBtn.addEventListener('click', replaySkip);
stuckUndoBtn.addEventListener('click', () => stepHistory(-1));
stuckNewBtn.addEventListener('click', () => startNewGame());
difficultyBtn.addEventListener('click', () => {
  if (mode === 'spider') {
    startNewGame({ suits: spiderSuits === 1 ? 2 : spiderSuits === 2 ? 4 : 1 });
  } else {
    startNewGame({ drawCount: drawCount === 3 ? 1 : 3 });
  }
});
modeBtn.addEventListener('click', () => {
  mode = mode === 'klondike' ? 'spider' : mode === 'spider' ? 'freecell' : 'klondike';
  daily = null;
  weekly = null;
  monthly = null;
  curated = null;
  startNewGame();
});
dailyBtn.addEventListener('click', openDailyPanel);
dailyClose.addEventListener('click', () => { dailyPanel.hidden = true; });
statsBtn.addEventListener('click', showWins);
statsClose.addEventListener('click', () => { statsPanel.hidden = true; });
statsTutorialBtn.addEventListener('click', () => {
  statsPanel.hidden = true;
  openSettings('tutorial');
});
settingsBtn.addEventListener('click', () => openSettings());
settingsCloseBtn.addEventListener('click', closeSettings);
tutorialReplayBtn.addEventListener('click', () => {
  closeSettings();
  openTutorial();
});
backupExportBtn.addEventListener('click', exportBackup);
backupImportBtn.addEventListener('click', importBackup);
tutorialNext.addEventListener('click', () => {
  if (tutorialStep >= TUTORIAL_STEPS.length - 1) closeTutorial();
  else {
    tutorialStep++;
    renderTutorial();
  }
});
tutorialSkip.addEventListener('click', closeTutorial);
dealBtn.addEventListener('click', openDealPanel);
dealClose.addEventListener('click', closeDealPanel);
dealForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!dealNumber(dealInput.value)) dealInput.classList.add('is-invalid');
});
dealInput.addEventListener('input', () => dealInput.classList.remove('is-invalid'));
dealTimed5.addEventListener('click', () => dealTimed(5));
dealTimed10.addEventListener('click', () => dealTimed(10));
undoBtn.addEventListener('click', () => stepHistory(-1));
redoBtn.addEventListener('click', () => stepHistory(1));
hintBtn.addEventListener('click', showHint);
autoBtn.addEventListener('click', startAutoComplete);

// Drop back into the saved unfinished game if there is one, quietly and
// without recording anything; otherwise keep the fresh deal above.
restoreGame();
render();
updateAmbientButton();
if (!tutorialSeen()) openTutorial();

// The offline app shell: the service worker precaches the game files so the
// installed app launches with no network. Quietly ignored where unavailable.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
