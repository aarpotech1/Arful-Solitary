// Deck and palette themes. The choice is written to the root element as
// data attributes and every colour on the board follows from the CSS
// variables those attributes select; the picker is remembered locally.

export const CARD_BACKS = [
  { id: 'orbital', name: 'Orbital' },
  { id: 'nebula', name: 'Nebula' },
  { id: 'constellation', name: 'Constellation' },
  { id: 'monolith', name: 'Monolith' },
  { id: 'winter', name: 'Winter' },
  { id: 'spring', name: 'Spring' },
  { id: 'summer', name: 'Summer' },
  { id: 'autumn', name: 'Autumn' },
];

export const PALETTES = [
  { id: 'void', name: 'Void' },
  { id: 'aurora', name: 'Aurora' },
];

export const THEME_KEY = 'arful-solitary.theme.v1';

export function defaultTheme() {
  return { back: 'orbital', palette: 'void' };
}

export function loadTheme() {
  const fallback = defaultTheme();
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    return {
      back: CARD_BACKS.some(b => b.id === parsed.back) ? parsed.back : fallback.back,
      palette: PALETTES.some(p => p.id === parsed.palette) ? parsed.palette : fallback.palette,
    };
  } catch (err) {
    return fallback;
  }
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, JSON.stringify(theme));
  } catch (err) {
    // storage unavailable: the theme just lasts for this session
  }
}

export function applyTheme(theme) {
  const root = document.documentElement;
  root.dataset.cardBack = theme.back;
  root.dataset.palette = theme.palette;
}
