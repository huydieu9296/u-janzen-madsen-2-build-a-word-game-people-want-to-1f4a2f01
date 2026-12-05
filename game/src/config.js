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

/** Golden letters: 2 per board, worth 20 points and refunding +1 ink each. */
export const GOLDEN_COUNT = 2;
export const GOLDEN_POINTS = 20;
export const GOLDEN_INK = 1;

/** Ink blots: 2 per board. A fresh blot letter costs 2 ink (instead of 1), scores 25
 * points (instead of 10) and fills the Inkwell by 2 (instead of 1). A painted blot
 * letter is free like any painted letter (5 pts). */
export const BLOT_COUNT = 2;
export const BLOT_POINTS = 25;
export const BLOT_COST = 2;
export const BLOT_WELL = 2;

/** The target word: one planted word per board. Spelling it pays a flat bonus on top
 * of the word's own score — +50 points and +3 ink — so every board has a bounty
 * worth hunting instead of only painting the cheapest letters. */
export const TARGET_BONUS_POINTS = 50;
export const TARGET_BONUS_INK = 3;

/** The Inkwell meter: each painted fresh letter adds 1; at 10 it overflows +5 ink. */
export const WELL_PER_LETTER = 1;
export const WELL_FULL = 10;
export const WELL_BONUS_INK = 5;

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
