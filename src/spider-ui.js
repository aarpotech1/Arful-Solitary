// Spider board: ten narrow columns edge to edge, a top row holding the stock
// and the completed-run slots, using the shared card renderer. Moves are pure
// Spider states and are handed up to the game shell, which owns history,
// scoring and the timer.

import { createCardEl } from './cards.js';
import { isSameSuitRun, applyMove as applySpiderMove, dealsRemaining } from './spider-rules.js';
import { SUIT_SYMBOLS, isRed } from './rules.js';
import { hapticPickup } from './haptics.js';

const GAP = 4;
const CARD_RATIO = 1.45;
const DRAG_THRESHOLD = 6;
const COLUMNS = 10;
const COMPLETED_SLOTS = 8;

export function createSpiderBoard(boardEl, hooks) {
  const { getState, onMove, onIllegalDrop, refresh, getHint, clearHint, isAnimating } = hooks;

  const cardEls = new Map();

  const stockSlot = document.createElement('div');
  stockSlot.className = 'slot spider-stock';
  stockSlot.dataset.slot = 'stock';
  stockSlot.textContent = '\u21ba';
  boardEl.appendChild(stockSlot);

  const countEl = document.createElement('div');
  countEl.className = 'spider-count';
  boardEl.appendChild(countEl);

  const completedSlots = [];
  for (let i = 0; i < COMPLETED_SLOTS; i++) {
    const el = document.createElement('div');
    el.className = 'slot spider-complete';
    boardEl.appendChild(el);
    completedSlots.push(el);
  }

  const columnSlots = [];
  for (let i = 0; i < COLUMNS; i++) {
    const el = document.createElement('div');
    el.className = 'slot spider-col';
    el.dataset.col = String(i);
    boardEl.appendChild(el);
    columnSlots.push(el);
  }

  let geo = null;
  let selected = null;
  let gesture = null;
  let drag = null;
  let lastPositions = new Map(); // card id -> previous {x, y}, for move glides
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

    const byWidth = Math.floor((width - GAP * 11) / 10);
    // Cards may keep growing on wide screens, but never so much that the
    // columns below lose room to fan out.
    const cap = wide ? Math.floor((height - GAP - topGap) / 3.2 / CARD_RATIO) : Infinity;
    const cw = Math.max(20, Math.min(byWidth, cap));
    const ch = Math.round(cw * CARD_RATIO);
    const left = Math.max(GAP, Math.floor((width - (10 * cw + GAP * 9)) / 2));
    const colX = i => left + i * (cw + GAP);
    const topY = GAP;
    const tableauY = topY + ch + topGap;
    const available = Math.max(ch * 1.25, height - tableauY - GAP);

    const stock = { x: colX(0), y: topY };
    const badge = { x: colX(1), y: topY };
    const completed = Array.from({ length: COMPLETED_SLOTS }, (_, i) => ({ x: colX(2 + i), y: topY }));
    const tableau = Array.from({ length: COLUMNS }, (_, i) => ({ x: colX(i), y: tableauY }));

    const positions = new Map();
    state.stock.forEach((card, i) => positions.set(card.id, { x: stock.x, y: stock.y, z: 10 + i }));

    state.tableau.forEach((column, ci) => {
      if (!column.length) return;
      const offsets = [0];
      for (let i = 1; i < column.length; i++) {
        offsets.push(offsets[i - 1]
          + (column[i].faceUp ? ch * (wide ? 0.27 : 0.24) : ch * (wide ? 0.13 : 0.11)));
      }
      const total = offsets[offsets.length - 1];
      const scaled = total > 0 && total + ch > available
        ? Math.max(0.05, (available - ch) / total)
        : 1;
      column.forEach((card, i) => {
        positions.set(card.id, { x: tableau[ci].x, y: tableauY + offsets[i] * scaled, z: 10 + i });
      });
    });

    geo = { cw, ch, stock, badge, completed, tableau, tableauY, available, positions };
  }

  function placeSlot(el, rect, width, height, fontSize) {
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    el.style.fontSize = `${fontSize}px`;
    el.style.transform = `translate3d(${rect.x}px, ${rect.y}px, 0)`;
  }

  // ---------------------------------------------------------------- render ---

  function allCards(state) {
    return [...state.stock, ...state.tableau.flat()];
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
    const hintStock = !!(hint && hint.target && hint.target.pile === 'stock');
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

    const slotFont = Math.round(geo.cw * 0.42);
    placeSlot(stockSlot, geo.stock, geo.cw, geo.ch, slotFont);
    stockSlot.classList.toggle('hint-target', hintStock);
    completedSlots.forEach((el, i) => {
      placeSlot(el, geo.completed[i], geo.cw, geo.ch, slotFont);
      const suit = state.foundations[i];
      el.textContent = suit != null ? SUIT_SYMBOLS[suit] : '';
      el.classList.toggle('has-run', suit != null);
      el.classList.toggle('run-red', suit != null && isRed(suit * 13));
      el.classList.toggle('run-dark', suit != null && !isRed(suit * 13));
    });

    const deals = dealsRemaining(state);
    placeSlot(countEl, geo.badge, geo.cw, geo.ch, Math.round(geo.cw * 0.5));
    countEl.textContent = deals > 0 ? `\u00d7${deals}` : '';

    columnSlots.forEach((el, i) => {
      const r = geo.tableau[i];
      const height = Math.max(geo.ch, (boardEl.clientHeight || 480) - r.y);
      el.style.width = `${geo.cw}px`;
      el.style.height = `${height}px`;
      el.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`;
      el.classList.toggle('hint-target',
        !!hint && !!hint.target && hint.target.pile === 'tableau' && hint.target.index === i);
    });
  }

  function reset() {
    for (const el of cardEls.values()) el.remove();
    cardEls.clear();
    lastPositions = new Map();
    selected = null;
    gesture = null;
    drag = null;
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
    for (let c = 0; c < state.tableau.length; c++) {
      const column = state.tableau[c];
      for (let i = 0; i < column.length; i++) {
        if (column[i].id === cardId) return { col: c, index: i };
      }
    }
    for (const card of state.stock) {
      if (card.id === cardId) return { stock: true };
    }
    return null;
  }

  function dragInfoFor(cardId) {
    const loc = locate(cardId);
    if (!loc || loc.stock) return null;
    const column = getState().tableau[loc.col];
    const run = column.slice(loc.index);
    if (!isSameSuitRun(run)) return null;
    return { col: loc.col, index: loc.index, cards: run };
  }

  function moveFor(info, targetCol) {
    if (!info || targetCol == null || targetCol === info.col) return null;
    return { type: 'tableauToTableau', from: info.col, to: targetCol, cardIndex: info.index };
  }

  function targetAt(clientX, clientY) {
    if (!geo) return null;
    const rect = boardEl.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (y < geo.tableauY - GAP) return null;
    for (let i = 0; i < COLUMNS; i++) {
      const r = geo.tableau[i];
      if (x >= r.x - GAP / 2 && x <= r.x + geo.cw + GAP / 2) return i;
    }
    return null;
  }

  // -------------------------------------------------------------- pointers ---

  function clearTargets() {
    for (const el of columnSlots) el.classList.remove('drop-ok', 'drop-hover');
  }

  function markTargets(info) {
    clearTargets();
    const state = getState();
    for (let col = 0; col < COLUMNS; col++) {
      const move = moveFor(info, col);
      if (move && applySpiderMove(state, move)) columnSlots[col].classList.add('drop-ok');
    }
  }

  function highlightTarget(col) {
    for (const el of columnSlots) el.classList.remove('drop-hover');
    if (col == null || !drag) return;
    const move = moveFor(drag.info, col);
    if (move && applySpiderMove(getState(), move)) columnSlots[col].classList.add('drop-hover');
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
    const info = cardId != null && loc && !loc.stock ? dragInfoFor(cardId) : null;

    gesture = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      cardId,
      isStock: !!(loc && loc.stock) || !!(slotEl && slotEl.dataset.slot === 'stock'),
      col: slotEl && slotEl.dataset.col != null ? Number(slotEl.dataset.col) : null,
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

  function handleTap(g) {
    const state = getState();

    if (g.isStock) {
      selected = null;
      if (!onMove({ type: 'deal' })) {
        onIllegalDrop();
        refresh();
      }
      return;
    }

    let targetCol = g.col;
    if (targetCol == null && g.cardId != null) {
      const loc = locate(g.cardId);
      if (loc && !loc.stock) targetCol = loc.col;
    }

    if (selected && targetCol != null && targetCol !== selected.col) {
      const move = moveFor(selected, targetCol);
      if (move && applySpiderMove(state, move)) {
        selected = null;
        onMove(move);
        return;
      }
    }

    if (g.cardId != null) {
      const info = dragInfoFor(g.cardId);
      if (info) {
        const same = selected && selected.col === info.col && selected.index === info.index;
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
      const targetCol = targetAt(e.clientX, e.clientY);
      endDrag();
      if (targetCol != null && targetCol !== info.col) {
        const move = moveFor(info, targetCol);
        if (move && applySpiderMove(getState(), move)) {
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
