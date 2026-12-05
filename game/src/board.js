// The 5x5 letter board: how it is built, how cells touch, and how a traced path is checked.
// A board always hides a few real words, planted along winding paths, so a careful player
// (and the screenshot autopilot) can always find something to spell.
import { BLOT_COUNT, BOARD_CELLS, BOARD_SIZE, GOLDEN_COUNT } from './config.js';
import { PLAYABLE_WORDS } from './words.js';
import { randomInt, shuffled } from './random.js';

export const VOWELS = ['a', 'e', 'i', 'o', 'u'];
const CONSONANTS = 'bcdfghjklmnpqrstvwxyz'.split('');
const FREQUENT = 'etaoinshrdlu'.split('');

/** Row and column of a cell index. */
export function cellRow(index) {
  return Math.floor(index / BOARD_SIZE);
}
export function cellCol(index) {
  return index % BOARD_SIZE;
}

/** True when two cells touch, in any of the 8 directions. */
export function cellsAdjacent(a, b) {
  const dr = Math.abs(cellRow(a) - cellRow(b));
  const dc = Math.abs(cellCol(a) - cellCol(b));
  return dr <= 1 && dc <= 1 && !(dr === 0 && dc === 0);
}

/** Every neighbour index of a cell, inside the board. */
export function neighbours(index) {
  const out = [];
  const r = cellRow(index);
  const c = cellCol(index);
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) out.push(nr * BOARD_SIZE + nc);
    }
  }
  return out;
}

/** A random winding path of `length` cells, each step to an unused neighbour. */
export function randomPath(random, length, start) {
  const path = [start];
  const used = new Set([start]);
  while (path.length < length) {
    const options = neighbours(path[path.length - 1]).filter((n) => !used.has(n));
    if (options.length === 0) return null;
    const next = options[randomInt(random, options.length)];
    path.push(next);
    used.add(next);
  }
  return path;
}

/** The letters of a traced path on a board, as one word. */
export function pathWord(letters, path) {
  return path.map((i) => letters[i]).join('');
}

/**
 * Build a board for a level: plant 3 hidden words (4 to 6 letters) along winding paths, then
 * fill the rest with frequent letters, topped up to the level's vowel target so words stay
 * spellable. Two golden cells are planted last, never on a planted-word path start, so a
 * golden letter is always a bonus you hunt for, not a freebie on the obvious path. Two ink
 * blots are planted after the gold, never on a golden cell and never on a planted-word path
 * start. A blot is a property of the CELL, not the letter: after a shuffle the blot stays
 * where it was, whatever letter lands there. The target word is the longest planted word —
 * the board's bounty, spelled for +50 points and +3 ink — so every board has one word
 * worth hunting on purpose instead of only painting the cheapest letters.
 * Returns { letters, planted, golden, blots, target } where target is
 * { word, path } or null when no word was planted.
 */
export function buildBoard(random, vowelTarget) {
  const letters = new Array(BOARD_CELLS).fill('');
  const planted = [];
  const plantable = PLAYABLE_WORDS.filter((w) => w.length >= 4 && w.length <= 6);
  for (let attempt = 0; attempt < 40 && planted.length < 3; attempt += 1) {
    const word = plantable[randomInt(random, plantable.length)];
    const start = randomInt(random, BOARD_CELLS);
    const path = randomPath(random, word.length, start);
    if (!path) continue;
    // A planted word may only reuse cells that already hold the same letter.
    if (path.some((cell, i) => letters[cell] !== '' && letters[cell] !== word[i])) continue;
    path.forEach((cell, i) => {
      letters[cell] = word[i];
    });
    planted.push({ word, path });
  }
  // Fill the empty cells: mostly frequent letters, some vowels.
  for (let i = 0; i < BOARD_CELLS; i += 1) {
    if (letters[i] !== '') continue;
    letters[i] = random() < 0.42 ? VOWELS[randomInt(random, VOWELS.length)] : FREQUENT[randomInt(random, FREQUENT.length)];
  }
  // Top the vowel count up to the level's target by swapping consonants for vowels.
  let vowels = letters.filter((ch) => VOWELS.includes(ch)).length;
  const consonantCells = shuffled(random, letters.map((ch, i) => (VOWELS.includes(ch) ? -1 : i)).filter((i) => i >= 0));
  for (const cell of consonantCells) {
    if (vowels >= vowelTarget) break;
    letters[cell] = VOWELS[randomInt(random, VOWELS.length)];
    vowels += 1;
  }
  // Plant the golden cells: never on a planted-word path start, never twice.
  const starts = new Set(planted.map((p) => p.path[0]));
  const golden = [];
  const candidates = shuffled(random, letters.map((_, i) => i).filter((i) => !starts.has(i)));
  for (const cell of candidates) {
    if (golden.length >= GOLDEN_COUNT) break;
    golden.push(cell);
  }
  // Plant the ink blots: never on a golden cell, never on a planted-word path start.
  const blots = [];
  const blotCandidates = shuffled(random, letters.map((_, i) => i).filter((i) => !starts.has(i) && !golden.includes(i)));
  for (const cell of blotCandidates) {
    if (blots.length >= BLOT_COUNT) break;
    blots.push(cell);
  }
  // Pick the target word: the longest planted word (5-6 letters when one exists).
  const targetEntry = planted.slice().sort((a, b) => b.word.length - a.word.length)[0] ?? null;
  const target = targetEntry ? { word: targetEntry.word, path: targetEntry.path } : null;
  return { letters, planted, golden, blots, target };
}

/**
 * Shuffle only the unpainted letters, keeping the painted ones where they are — and
 * keeping golden cells golden: a golden cell's letter never moves, so the gold stays
 * findable after a shuffle. Blot cells are positional, so their letters shuffle freely
 * like any other unpainted letter; the blot itself stays on its cell.
 */
export function shuffleUnpainted(random, letters, painted, golden = []) {
  const goldSet = new Set(golden);
  const free = [];
  const pool = [];
  for (let i = 0; i < BOARD_CELLS; i += 1) {
    if (!painted[i] && !goldSet.has(i)) {
      free.push(i);
      pool.push(letters[i]);
    }
  }
  const mixed = shuffled(random, pool);
  const out = letters.slice();
  free.forEach((cell, i) => {
    out[cell] = mixed[i];
  });
  return out;
}
