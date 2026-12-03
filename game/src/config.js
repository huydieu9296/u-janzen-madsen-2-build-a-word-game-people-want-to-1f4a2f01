// Every tuning number and colour in one place. The board is a fixed 5x5 grid; the renderer
// lays it out in CSS, so no rule below depends on the screen size.
export const BOARD_SIZE = 5;
export const BOARD_CELLS = BOARD_SIZE * BOARD_SIZE;

/** Three boards per game; later boards start with less ink and fewer vowels. */
export const LEVELS = [
  { board: 1, ink: 30, vowels: 10, label: 'Board 1 — Warm-up' },
  { board: 2, ink: 26, vowels: 8, label: 'Board 2 — Thinner ink' },
  { board: 3, ink: 22, vowels: 6, label: 'Board 3 — Nearly dry' },
];

/** Ink refunded for a valid word, by its length: long words pay for themselves. */
export function inkRefundFor(length) {
  if (length >= 6) return 6;
  if (length === 5) return 4;
  if (length === 4) return 2;
  return 0;
}

/** A fresh letter is worth 10 points, a letter already painted is worth 5. */
export const POINTS_FRESH = 10;
export const POINTS_PAINTED = 5;

/** Reshuffling the unpainted letters costs this much ink. */
export const SHUFFLE_COST = 3;

export const MIN_WORD = 3;

export const PALETTE = {
  paper: '#f6efdd',
  paperDark: '#e9dfc4',
  ink: '#1d3557',
  inkSoft: '#457b9d',
  paint: '#2a9d8f',
  paintDark: '#1f7a6e',
  accent: '#e76f51',
  gold: '#e9c46a',
  panel: '#fffdf4',
  text: '#1d3557',
  muted: '#6b7a90',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total is kept between visits (this browser only). */
export const BEST_KEY = 'inkwell.best';
