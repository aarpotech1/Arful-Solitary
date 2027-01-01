// Shared card element renderer for every game type.
// Cards may carry their suit and rank directly (Spider) or encode them in the
// id (Klondike, where id = suit * 13 + rank).

import { suitOf, rankOf, isRed, SUIT_SYMBOLS, RANK_LABELS } from './rules.js';

export function suitIndexOf(card) {
  return card.suit != null ? card.suit : suitOf(card.id);
}

export function rankIndexOf(card) {
  return card.rank != null ? card.rank : rankOf(card.id);
}

export function createCardEl(card) {
  const el = document.createElement('div');
  el.className = 'card';
  el.dataset.card = String(card.id);

  const suit = suitIndexOf(card);
  const rank = RANK_LABELS[rankIndexOf(card)];
  const symbol = SUIT_SYMBOLS[suit];
  const red = isRed(suit * 13) ? 'red' : 'black';

  const inner = document.createElement('div');
  inner.className = 'card-inner';
  inner.innerHTML = `
    <div class="card-face ${red}">
      <span class="corner top">${rank}<i>${symbol}</i></span>
      <span class="pip">${symbol}</span>
      <span class="corner bottom">${rank}<i>${symbol}</i></span>
    </div>
    <div class="card-back"></div>`;
  el.appendChild(inner);
  return el;
}
