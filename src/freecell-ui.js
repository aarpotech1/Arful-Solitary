// FreeCell board: four open cells and four foundations across the top row,
// eight columns edge to edge below, using the shared card renderer. Moves are
// pure FreeCell states handed up to the game shell, which owns history,
// scoring, the timer and the move animations.

import { createCardEl } from './cards.js';
import {
  isRun, applyMove as applyFreeCellMove,
} from './freecell-rules.js';
import { SUIT_SYMBOLS, isRed, suitOf } from './rules.js';
import { hapticPickup } from './haptics.js';

const GAP = 4;
const CARD_RATIO = 1.45;
const DRAG_THRESHOLD = 6;
const DOUBLE_TAP_MS = 350;
const COLUMNS = 8;
const CELLS = 4;
const FOUNDATIONS = 4;

export function createFreeCellBoard(boardEl, hooks) {
  const { getState, onMove, onIllegalDrop, refresh, getHint, clearHint, isAnimating } = hooks;

  const cardEls = new Map();

  const cellSlots = [];
  for (let i = 0; i < CELLS; i++) {
    const el = document.createElement('div');
    el.className = 'slot freecell-cell';
    el.dataset.slot = `cell-${i}`;
    boardEl.appendChild(el);
    cellSlots.push(el);
  }

  const foundationSlots = [];
  for (let i = 0; i < FOUNDATIONS; i++) {
    const el = document.createElement('div');
    el.className = 'slot freecell-foundation';
    el.dataset.slot = `foundation-${i}`;
    el.textContent = SUIT_SYMBOLS[i];
    el.classList.add(isRed(i * 13) ? 'slot-red' : 'slot-dark');
    boardEl.appendChild(el);
    foundationSlots.push(el);
  }

  const columnSlots = [];
  for (let i = 0; i < COLUMNS; i++) {
    const el = document.createElement('div');
    el.className = 'slot freecell-col';
    el.dataset.col = String(i);
    boardEl.appendChild(el);
    columnSlots.push(el);
  }

  let geo = null;
  let selected = null;
  let gesture = null;
  let drag = null;
  let lastTap = null; // { id, at } of the last card tap, for double-tap moves
  let lastPositions = new Map();
  let movingToken = 0;

  function scheduleMovingCleanup() {
    const token = ++movingToken;
    setTimeout(() => {
      if (token !== movingToken) return;
      for (const el of cardEls.values()) el.classList.remove('moving');
    }, 240);
  }

  // ---------------------------------------------------------------- layout ---

  function measure(state) {
    const width = boardEl.clientWidth || 320;
    const height = boardEl.clientHeight || 480;
    const wide = width >= 640; // landscape or tablet: let the layout breathe
    const topGap = wide ? GAP * 4 : GAP * 2;

    const byWidth = Math.floor((width - GAP * 9) / 8);
    // Cards may keep growing on wide screens, but never so much that the
    // columns below lose room to fan out.
    const cap = wide ? Math.floor((height - GAP - topGap) / 3.2 / CARD_RATIO) : Infinity;
    const cw = Math.max(24, Math.min(byWidth, cap));
    const ch = Math.round(cw * CARD_RATIO);
    const left = Math.max(GAP, Math.floor((width - (8 * cw + GAP * 7)) / 2));
    const colX = i => left + i * (cw + GAP);
    const topY = GAP;
    const tableauY = topY + ch + topGap;
    const available = Math.max(ch * 1.6, height - tableauY - GAP);

    const cells = Array.from({ length: CELLS }, (_, i) => ({ x: colX(i), y: topY }));
    const foundations = Array.from({ length: FOUNDATIONS }, (_, i) => ({ x: colX(CELLS + i), y: topY }));
    const tableau = Array.from({ length: COLUMNS }, (_, i) => ({ x: colX(i), y: tableauY }));

    const positions = new Map();
    state.cells.forEach((card, i) => {
      if (card) positions.set(card.id, { x: cells[i].x, y: cells[i].y, z: 10 });
    });
    state.foundations.forEach((pile, s) => {
      pile.forEach((card, i) => {
        positions.set(card.id, { x: foundations[s].x, y: foundations[s].y, z: 10 + i });
      });
    });
    state.tableau.forEach((column, ci) => {
      if (!column.length) return;
      const offsets = [0];
      for (let i = 1; i < column.length; i++) {
        offsets.push(offsets[i - 1] + ch * (wide ? 0.29 : 0.26));
      }
      const total = offsets[offsets.length - 1];
      const scaled = total > 0 && total + ch > available
        ? Math.max(0.08, (available - ch) / total)
        : 1;
      column.forEach((card, i) => {
        positions.set(card.id, { x: tableau[ci].x, y: tableauY + offsets[i] * scaled, z: 10 + i });
      });
    });

    geo = { cw, ch, cells, foundations, tableau, tableauY, positions };
  }

  function placeSlot(el, rect) {
    el.style.width = `${geo.cw}px`;
    el.style.height = `${geo.ch}px`;
    el.style.fontSize = `${Math.round(geo.cw * 0.4)}px`;
    el.style.transform = `translate3d(${rect.x}px, ${rect.y}px, 0)`;
  }

  // ---------------------------------------------------------------- render ---

  function allCards(state) {
    return [
      ...state.cells.filter(Boolean),
      ...state.foundations.flat(),
      ...state.tableau.flat(),
    ];
  }

  function render(state) {
    const cards = allCards(state);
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
        boardEl.appendChild(el);
      }
    }

    measure(state);

    const selIds = selected ? new Set(selected.cards.map(card => card.id)) : null;
    const hint = getHint ? getHint() : null;
    const hintIds = hint && hint.cardIds ? new Set(hint.cardIds) : null;
    const hintTarget = hint && hint.target ? hint.target : null;
    const fontSize = Math.round(geo.cw * 0.24);
    const animating = !!(isAnimating && isAnimating());

    for (const card of cards) {
      const el = cardEls.get(card.id);
      const p = geo.positions.get(card.id);
      if (!el || !p) continue;
      const prev = lastPositions.get(card.id);
      if (prev && (prev.x !== p.x || prev.y !== p.y)) {
        el.classList.toggle('moving', animating);
      }
      el.style.width = `${geo.cw}px`;
      el.style.height = `${geo.ch}px`;
      el.style.fontSize = `${fontSize}px`;
      el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
      el.style.zIndex = String(p.z);
      el.classList.toggle('face-down', !card.faceUp);
      el.classList.toggle('selected', !!selIds && selIds.has(card.id));
      el.classList.toggle('hint', !!hintIds && hintIds.has(card.id));
    }

    lastPositions = geo.positions;
    if (animating) scheduleMovingCleanup();

    cellSlots.forEach((el, i) => {
      placeSlot(el, geo.cells[i]);
      el.classList.toggle('hint-target', !!hintTarget
        && hintTarget.pile === 'cell' && hintTarget.index === i);
    });
    foundationSlots.forEach((el, i) => {
      placeSlot(el, geo.foundations[i]);
      el.classList.toggle('hint-target', !!hintTarget
        && hintTarget.pile === 'foundation' && hintTarget.index === i);
    });
    columnSlots.forEach((el, i) => {
      const r = geo.tableau[i];
      el.style.width = `${geo.cw}px`;
      el.style.height = `${Math.max(geo.ch, (boardEl.clientHeight || 480) - r.y)}px`;
      el.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`;
      el.classList.toggle('hint-target', !!hintTarget
        && hintTarget.pile === 'tableau' && hintTarget.index === i);
    });
  }

  function reset() {
    for (const el of cardEls.values()) el.remove();
    cardEls.clear();
    lastPositions = new Map();
    selected = null;
    gesture = null;
    drag = null;
    lastTap = null;
  }

  function clearSelection() {
    selected = null;
    gesture = null;
    if (drag) endDrag();
  }

  // -------------------------------------------------------------- locating ---

  function locate(cardId) {
    const state = getState();
    if (!state) return null;
    for (let i = 0; i < state.cells.length; i++) {
      if (state.cells[i] && state.cells[i].id === cardId) return { pile: 'cell', index: i };
    }
    for (let c = 0; c < state.tableau.length; c++) {
      const column = state.tableau[c];
      for (let i = 0; i < column.length; i++) {
        if (column[i].id === cardId) return { pile: 'tableau', index: c, cardIndex: i };
      }
    }
    return null;
  }

  function dragInfoFor(cardId) {
    const loc = locate(cardId);
    if (!loc) return null;
    const state = getState();
    if (loc.pile === 'cell') {
      return { pile: 'cell', index: loc.index, cards: [state.cells[loc.index]] };
    }
    const column = state.tableau[loc.index];
    const run = column.slice(loc.cardIndex);
    if (!isRun(run)) return null;
    return { pile: 'tableau', index: loc.index, cardIndex: loc.cardIndex, cards: run };
  }

  function moveFor(info, target) {
    if (!info || !target) return null;

    if (info.pile === 'cell') {
      if (target.pile === 'tableau') {
        return { type: 'cellToTableau', cell: info.index, column: target.index };
      }
      if (target.pile === 'foundation') return { type: 'cellToFoundation', cell: info.index };
      return null;
    }

    if (info.pile === 'tableau') {
      if (target.pile === 'tableau') {
        if (target.index === info.index) return null;
        return { type: 'tableauToTableau', from: info.index, to: target.index, cardIndex: info.cardIndex };
      }
      if (info.cards.length !== 1) return null;
      if (target.pile === 'foundation') {
        return { type: 'tableauToFoundation', column: info.index, cardIndex: info.cardIndex };
      }
      if (target.pile === 'cell') {
        return { type: 'tableauToCell', column: info.index, cardIndex: info.cardIndex };
      }
    }

    return null;
  }

  function targetAt(clientX, clientY) {
    if (!geo) return null;
    const rect = boardEl.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const { cw, ch } = geo;
    for (let i = 0; i < CELLS; i++) {
      const r = geo.cells[i];
      if (x >= r.x - GAP / 2 && x <= r.x + cw + GAP / 2 && y >= r.y - GAP / 2 && y <= r.y + ch + GAP / 2) {
        return { pile: 'cell', index: i };
      }
    }
    for (let i = 0; i < FOUNDATIONS; i++) {
      const r = geo.foundations[i];
      if (x >= r.x - GAP / 2 && x <= r.x + cw + GAP / 2 && y >= r.y - GAP / 2 && y <= r.y + ch + GAP / 2) {
        return { pile: 'foundation', index: i };
      }
    }
    if (y < geo.tableauY - GAP) return null;
    for (let i = 0; i < COLUMNS; i++) {
      const r = geo.tableau[i];
      if (x >= r.x - GAP / 2 && x <= r.x + cw + GAP / 2) return { pile: 'tableau', index: i };
    }
    return null;
  }

  function hitFromSlot(slotEl) {
    if (!slotEl) return null;
    if (slotEl.dataset.slot) {
      const [pile, index] = slotEl.dataset.slot.split('-');
      if (pile === 'cell' || pile === 'foundation') return { pile, index: Number(index) };
    }
    if (slotEl.dataset.col != null) return { pile: 'tableau', index: Number(slotEl.dataset.col) };
    return null;
  }

  // -------------------------------------------------------------- pointers ---

  function slotElFor(target) {
    if (!target) return null;
    if (target.pile === 'cell') return cellSlots[target.index];
    if (target.pile === 'foundation') return foundationSlots[target.index];
    return columnSlots[target.index];
  }

  function clearTargets() {
    for (const el of [...cellSlots, ...foundationSlots, ...columnSlots]) {
      el.classList.remove('drop-ok', 'drop-hover');
    }
  }

  function legalTargets(info) {
    const state = getState();
    const single = info.cards.length === 1;
    const targets = [];
    for (let i = 0; i < COLUMNS; i++) targets.push({ pile: 'tableau', index: i });
    if (single) {
      for (let i = 0; i < CELLS; i++) targets.push({ pile: 'cell', index: i });
      targets.push({ pile: 'foundation', index: suitOf(info.cards[0].id) });
    }
    return targets.filter(target => {
      const move = moveFor(info, target);
      return !!move && !!applyFreeCellMove(state, move);
    });
  }

  function markTargets(info) {
    clearTargets();
    for (const target of legalTargets(info)) {
      slotElFor(target)?.classList.add('drop-ok');
    }
  }

  function highlightTarget(target) {
    for (const el of [...cellSlots, ...foundationSlots, ...columnSlots]) {
      el.classList.remove('drop-hover');
    }
    if (!target || !drag) return;
    const move = moveFor(drag.info, target);
    if (move && applyFreeCellMove(getState(), move)) {
      slotElFor(target)?.classList.add('drop-hover');
    }
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    if (!getState()) return;
    if (clearHint && getHint && getHint()) clearHint();
    const cardEl = e.target.closest ? e.target.closest('.card') : null;
    const slotEl = e.target.closest ? e.target.closest('.slot') : null;
    if (!cardEl && !slotEl) return;

    const cardId = cardEl ? Number(cardEl.dataset.card) : null;
    const loc = cardId != null ? locate(cardId) : null;
    const info = cardId != null ? dragInfoFor(cardId) : null;
    let hit = null;
    if (loc) {
      hit = loc.pile === 'cell'
        ? { pile: 'cell', index: loc.index }
        : { pile: 'tableau', index: loc.index };
    } else if (slotEl) {
      hit = hitFromSlot(slotEl);
    }

    gesture = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      cardId,
      hit,
      info,
      dragged: false,
    };

    if (info) e.preventDefault();
  }

  function startDrag() {
    gesture.dragged = true;
    drag = { info: gesture.info, ids: gesture.info.cards.map(card => card.id) };
    selected = null;
    hapticPickup();
    drag.ids.forEach((id, i) => {
      const el = cardEls.get(id);
      if (!el) return;
      el.classList.add('dragging');
      el.style.zIndex = String(2000 + i);
    });
    markTargets(drag.info);
  }

  function moveDrag(e) {
    const dx = e.clientX - gesture.x;
    const dy = e.clientY - gesture.y;
    for (const id of drag.ids) {
      const el = cardEls.get(id);
      const p = geo.positions.get(id);
      if (el && p) el.style.transform = `translate3d(${p.x + dx}px, ${p.y + dy}px, 0)`;
    }
    highlightTarget(targetAt(e.clientX, e.clientY));
  }

  function endDrag() {
    if (drag) {
      for (const id of drag.ids) {
        const el = cardEls.get(id);
        if (el) el.classList.remove('dragging');
      }
    }
    clearTargets();
    drag = null;
  }

  function onPointerMove(e) {
    if (!gesture || e.pointerId !== gesture.pointerId) return;
    if (!gesture.dragged) {
      if (!gesture.info) return;
      if (Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) < DRAG_THRESHOLD) return;
      startDrag();
    }
    if (drag) moveDrag(e);
  }

  // The obvious move for a double-tapped card: home if it can, else a column
  // top card parks in a free cell.
  function tryAutoMove(cardId) {
    const state = getState();
    const loc = locate(cardId);
    if (!loc) return false;
    if (loc.pile === 'cell') {
      return onMove({ type: 'cellToFoundation', cell: loc.index });
    }
    if (loc.pile === 'tableau') {
      const column = state.tableau[loc.index];
      if (loc.cardIndex !== column.length - 1) return false;
      if (onMove({ type: 'tableauToFoundation', column: loc.index, cardIndex: loc.cardIndex })) {
        return true;
      }
      return onMove({ type: 'tableauToCell', column: loc.index, cardIndex: loc.cardIndex });
    }
    return false;
  }

  function handleTap(g) {
    const state = getState();
    const now = Date.now();
    const doubleTap = g.cardId != null && lastTap && lastTap.id === g.cardId
      && now - lastTap.at < DOUBLE_TAP_MS;
    lastTap = g.cardId != null ? { id: g.cardId, at: now } : null;
    if (doubleTap && tryAutoMove(g.cardId)) return;

    if (selected && g.hit) {
      const move = moveFor(selected, g.hit);
      if (move && applyFreeCellMove(state, move)) {
        selected = null;
        onMove(move);
        return;
      }
    }

    if (g.cardId != null) {
      const info = dragInfoFor(g.cardId);
      if (info) {
        const same = selected
          && selected.pile === info.pile
          && selected.index === info.index
          && (info.pile !== 'tableau' || selected.cardIndex === info.cardIndex);
        selected = same ? null : info;
        refresh();
        return;
      }
    }

    selected = null;
    refresh();
  }

  function onPointerUp(e) {
    if (!gesture || e.pointerId !== gesture.pointerId) return;
    const g = gesture;
    gesture = null;

    if (g.dragged) {
      const info = g.info;
      const target = targetAt(e.clientX, e.clientY);
      endDrag();
      if (target) {
        const move = moveFor(info, target);
        if (move && applyFreeCellMove(getState(), move)) {
          selected = null;
          if (onMove(move)) return;
        }
        onIllegalDrop();
      }
      refresh();
      return;
    }

    handleTap(g);
  }

  boardEl.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  return { render, reset, clearSelection };
}
