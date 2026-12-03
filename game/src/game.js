// The game itself, with no DOM in it: boards, ink, scoring and win/lose. The browser loop and
// the screenshot autopilot both drive this same state, so a test can play a whole game here.
import { BOARD_CELLS, LEVELS, MIN_WORD, POINTS_FRESH, POINTS_PAINTED, SHUFFLE_COST, inkRefundFor } from './config.js';
import { buildBoard, cellsAdjacent, neighbours, pathWord, shuffleUnpainted } from './board.js';
import { WORD_SET, isWord } from './words.js';
import { createRandom } from './random.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_BOARD_CLEAR = 'board-clear';
export const PHASE_OVER = 'over';

export const BOARD_CLEAR_BONUS = 100;
const MAX_INK = 40;

/** A fresh game: title screen, board 1 ready, nothing painted yet. */
export function createGame(seed) {
  const game = {
    seed,
    random: createRandom(seed),
    phase: PHASE_TITLE,
    levelIndex: 0,
    letters: [],
    painted: new Array(BOARD_CELLS).fill(false),
    ink: LEVELS[0].ink,
    inkStart: LEVELS[0].ink,
    score: 0,
    totalScore: 0,
    combo: 0,
    bestCombo: 0,
    found: [],
    foundSet: new Set(),
    misses: 0,
    wordsPlayed: 0,
    feedback: 'Trace a word to begin.',
    feedbackKind: 'info',
    lastWord: '',
    lastPoints: 0,
    lastRefund: 0,
    won: false,
    planted: [],
  };
  startBoard(game, 0);
  return game;
}

/** Set the board for a level: fresh letters, fresh paint, fresh ink. */
export function startBoard(game, levelIndex) {
  const level = LEVELS[levelIndex];
  game.levelIndex = levelIndex;
  const built = buildBoard(game.random, level.vowels);
  game.letters = built.letters;
  game.planted = built.planted;
  game.painted = new Array(BOARD_CELLS).fill(false);
  game.ink = level.ink;
  game.inkStart = level.ink;
  game.score = 0;
  game.combo = 0;
  game.found = [];
  game.foundSet = new Set();
  game.lastWord = '';
  game.lastPoints = 0;
  game.lastRefund = 0;
  game.phase = PHASE_PLAY;
  game.feedback = `${level.label} — ink ${level.ink}. Paint all 25 letters!`;
  game.feedbackKind = 'info';
}

/** How many cells are painted on the current board. */
export function paintedCount(game) {
  return game.painted.filter(Boolean).length;
}

/** Check a traced path: adjacent steps, no cell twice, at least 3 letters. */
export function checkPath(path) {
  if (!Array.isArray(path) || path.length < MIN_WORD) return { ok: false, message: 'Too short — words need 3+ letters.' };
  const seen = new Set();
  for (let i = 0; i < path.length; i += 1) {
    if (seen.has(path[i])) return { ok: false, message: 'One cell per word — no repeats.' };
    seen.add(path[i]);
    if (i > 0 && !cellsAdjacent(path[i - 1], path[i])) return { ok: false, message: 'Cells must touch — trace neighbours only.' };
  }
  return { ok: true };
}

/**
 * Submit a traced path. A valid new word paints its fresh letters (1 ink each), refunds ink
 * for long words, scores fresh letters at 10 and painted ones at 5, times the combo. A miss
 * breaks the combo. Returns what happened, for the feedback line.
 */
export function submitPath(game, path) {
  if (game.phase !== PHASE_PLAY) return { ok: false, message: 'Start a game first.' };
  const check = checkPath(path);
  if (!check.ok) return miss(game, check.message);
  const word = pathWord(game.letters, path).toLowerCase();
  if (!isWord(word)) return miss(game, `"${word.toUpperCase()}" — not a word.`);
  if (game.foundSet.has(word)) return miss(game, `"${word.toUpperCase()}" already found on this board.`);
  const fresh = path.filter((cell) => !game.painted[cell]).length;
  if (fresh > game.ink) return miss(game, `Not enough ink — "${word.toUpperCase()}" needs ${fresh} fresh letters.`);
  const refund = inkRefundFor(word.length);
  game.combo += 1;
  game.bestCombo = Math.max(game.bestCombo, game.combo);
  const mult = Math.min(game.combo, 5);
  const base = path.reduce((sum, cell) => sum + (game.painted[cell] ? POINTS_PAINTED : POINTS_FRESH), 0);
  const points = base * mult;
  path.forEach((cell) => {
    game.painted[cell] = true;
  });
  game.ink = Math.min(MAX_INK, game.ink - fresh + refund);
  game.score += points;
  game.totalScore += points;
  game.wordsPlayed += 1;
  game.found.push(word);
  game.foundSet.add(word);
  game.lastWord = word;
  game.lastPoints = points;
  game.lastRefund = refund;
  const painted = paintedCount(game);
  if (painted === BOARD_CELLS) {
    game.score += BOARD_CLEAR_BONUS;
    game.totalScore += BOARD_CLEAR_BONUS;
    if (game.levelIndex + 1 < LEVELS.length) {
      game.phase = PHASE_BOARD_CLEAR;
      game.feedback = `Board painted! +${BOARD_CLEAR_BONUS} bonus. ${word.toUpperCase()} scored ${points}.`;
      game.feedbackKind = 'win';
    } else {
      game.phase = PHASE_OVER;
      game.won = true;
      game.feedback = `You painted every board! ${word.toUpperCase()} scored ${points}.`;
      game.feedbackKind = 'win';
    }
    return { ok: true, word, points, refund, fresh, message: game.feedback };
  }
  if (game.ink <= 0) {
    game.phase = PHASE_OVER;
    game.won = false;
    game.feedback = `Out of ink with ${BOARD_CELLS - painted} letters left. ${word.toUpperCase()} scored ${points}.`;
    game.feedbackKind = 'lose';
    return { ok: true, word, points, refund, fresh, message: game.feedback };
  }
  const refundText = refund > 0 ? ` INK REFUND +${refund}!` : '';
  game.feedback = `"${word.toUpperCase()}" +${points} points (combo x${mult}).${refundText} ${painted}/25 painted.`;
  game.feedbackKind = 'win';
  return { ok: true, word, points, refund, fresh, message: game.feedback };
}

function miss(game, message) {
  game.combo = 0;
  game.misses += 1;
  game.feedback = message;
  game.feedbackKind = 'miss';
  return { ok: false, message };
}

/** Move on after clearing a board: the next board, with less ink and fewer vowels. */
export function nextBoard(game) {
  if (game.phase !== PHASE_BOARD_CLEAR) return false;
  startBoard(game, game.levelIndex + 1);
  return true;
}

/** Reshuffle the unpainted letters for 3 ink, when no word can be found. */
export function shuffleBoard(game) {
  if (game.phase !== PHASE_PLAY) return { ok: false, message: 'Start a game first.' };
  if (game.ink <= SHUFFLE_COST) return { ok: false, message: `Shuffle costs ${SHUFFLE_COST} ink — not enough left.` };
  game.letters = shuffleUnpainted(game.random, game.letters, game.painted);
  game.ink -= SHUFFLE_COST;
  game.combo = 0;
  game.feedback = `Letters shuffled (-${SHUFFLE_COST} ink). Combo reset.`;
  game.feedbackKind = 'info';
  return { ok: true, message: game.feedback };
}

/** Restart the whole game from board 1, keeping the seed's next boards fresh. */
export function restartGame(game) {
  game.won = false;
  game.totalScore = 0;
  game.misses = 0;
  game.wordsPlayed = 0;
  game.bestCombo = 0;
  startBoard(game, 0);
}

// ---- autopilot: find a word on the board, for the screenshot scenes ----

/**
 * Find a playable word on the board by depth-first search, preferring words that paint the
 * most fresh letters, then the longest word. Returns a path, or null when nothing is found.
 */
export function findWordOnBoard(game, maxLength = 7) {
  let best = null;
  let bestScore = -1;
  const letters = game.letters;
  const painted = game.painted;

  function consider(path) {
    if (path.length < MIN_WORD) return;
    const word = pathWord(letters, path).toLowerCase();
    if (!WORD_SET.has(word)) return;
    if (game.foundSet.has(word)) return;
    const fresh = path.filter((cell) => !painted[cell]).length;
    if (fresh > game.ink) return;
    const score = fresh * 10 + path.length;
    if (score > bestScore) {
      bestScore = score;
      best = path.slice();
    }
  }

  function walk(path, used) {
    consider(path);
    if (path.length >= maxLength) return;
    const last = path[path.length - 1];
    for (const next of neighbours(last)) {
      if (used.has(next)) continue;
      used.add(next);
      path.push(next);
      walk(path, used);
      path.pop();
      used.delete(next);
    }
  }

  for (let start = 0; start < BOARD_CELLS; start += 1) {
    walk([start], new Set([start]));
  }
  return best;
}

/** Play one autopilot word (or shuffle when stuck); returns false when the board is done. */
export function autopilotStep(game) {
  if (game.phase !== PHASE_PLAY) return false;
  const path = findWordOnBoard(game);
  if (path) {
    submitPath(game, path);
    return true;
  }
  if (game.ink > SHUFFLE_COST) {
    shuffleBoard(game);
    return true;
  }
  return false;
}
