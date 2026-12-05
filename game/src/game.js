// The game itself, with no DOM in it: boards, ink, scoring and win/lose. The browser loop and
// the screenshot autopilot both drive this same state, so a test can play a whole game here.
import { BLOT_POINTS, BOARD_CELLS, GOLDEN_INK, GOLDEN_POINTS, LEVELS, MIN_WORD, POINTS_FRESH, POINTS_PAINTED, SHUFFLE_COST, TARGET_BONUS_INK, TARGET_BONUS_POINTS, WELL_BONUS_INK, WELL_FULL, WELL_PER_LETTER, inkRefundFor } from './config.js';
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
    golden: [],
    blots: [],
    blotsPainted: 0,
    target: null,
    targetsFound: 0,
    lastTarget: false,
    well: 0,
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
    lastGold: 0,
    lastBlot: 0,
    lastWellBonus: 0,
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
  game.golden = built.golden;
  game.blots = built.blots;
  game.target = built.target;
  game.lastTarget = false;
  game.well = 0;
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
  game.lastGold = 0;
  game.lastBlot = 0;
  game.lastWellBonus = 0;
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
 * Preview a trace before it is submitted: the word, how many fresh letters it paints
 * (and what they cost in ink), how much ink it refunds (length refund + golden letters)
 * and where the Inkwell meter would land. A fresh blot letter costs 1 extra ink and
 * fills the well by 1 extra, so the cost is fresh + blotFresh and the well lands at
 * well + fresh + blotFresh. `isTarget` says whether the traced word is this board's
 * target word — the trace preview names it before the player commits. Used by the
 * trace preview line and the tests.
 */
export function previewTrace(game, path) {
  const word = pathWord(game.letters, path).toLowerCase();
  const freshCells = path.filter((cell) => !game.painted[cell]);
  const goldFresh = freshCells.filter((cell) => game.golden.includes(cell)).length;
  const blotFresh = freshCells.filter((cell) => game.blots.includes(cell)).length;
  const refund = inkRefundFor(word.length) + goldFresh * GOLDEN_INK;
  const wellAfter = game.well + freshCells.length + blotFresh;
  return {
    word,
    fresh: freshCells.length,
    goldFresh,
    blotFresh,
    cost: freshCells.length + blotFresh,
    refund,
    wellAfter,
    wellBonus: wellAfter >= WELL_FULL ? WELL_BONUS_INK : 0,
    isTarget: game.target !== null && word === game.target.word,
  };
}

/**
 * Submit a traced path. A valid new word paints its fresh letters (1 ink each, 2 for a
 * fresh blot letter), refunds ink for long words, scores fresh letters at 10 and painted
 * ones at 5, times the combo. A golden fresh letter scores 20 and refunds +1 ink. A
 * fresh blot letter scores 25 and fills the Inkwell by 2. Spelling the board's target
 * word pays a flat +50 points and +3 ink on top of the word's own score. Each painted
 * fresh letter fills the Inkwell meter by 1 (2 for a blot); at 10 the well overflows
 * for +5 ink. A miss breaks the combo. Returns what happened, for the feedback line.
 */
export function submitPath(game, path) {
  if (game.phase !== PHASE_PLAY) return { ok: false, message: 'Start a game first.' };
  const check = checkPath(path);
  if (!check.ok) return miss(game, check.message);
  const word = pathWord(game.letters, path).toLowerCase();
  if (!isWord(word)) return miss(game, `"${word.toUpperCase()}" — not a word.`);
  if (game.foundSet.has(word)) return miss(game, `"${word.toUpperCase()}" already found on this board.`);
  const preview = previewTrace(game, path);
  const fresh = preview.fresh;
  const blotFresh = preview.blotFresh;
  if (preview.cost > game.ink) return miss(game, `Not enough ink — "${word.toUpperCase()}" needs ${preview.cost} ink.`);
  const refund = preview.refund;
  const goldFresh = preview.goldFresh;
  const targetHit = preview.isTarget;
  game.combo += 1;
  game.bestCombo = Math.max(game.bestCombo, game.combo);
  const mult = Math.min(game.combo, 5);
  const base = path.reduce((sum, cell) => {
    if (game.painted[cell]) return sum + POINTS_PAINTED;
    if (game.golden.includes(cell)) return sum + GOLDEN_POINTS;
    if (game.blots.includes(cell)) return sum + BLOT_POINTS;
    return sum + POINTS_FRESH;
  }, 0);
  const points = base * mult + (targetHit ? TARGET_BONUS_POINTS : 0);
  path.forEach((cell) => {
    game.painted[cell] = true;
  });
  // The Inkwell meter: every fresh letter painted fills it (2 for a blot letter);
  // a full well overflows +5 ink.
  game.well += fresh + blotFresh;
  let wellBonus = 0;
  if (game.well >= WELL_FULL) {
    game.well -= WELL_FULL;
    wellBonus = WELL_BONUS_INK;
  }
  game.ink = Math.min(MAX_INK, game.ink - preview.cost + refund + wellBonus + (targetHit ? TARGET_BONUS_INK : 0));
  game.score += points;
  game.totalScore += points;
  game.wordsPlayed += 1;
  game.found.push(word);
  game.foundSet.add(word);
  game.lastWord = word;
  game.lastPoints = points;
  game.lastRefund = refund;
  game.lastGold = goldFresh;
  game.lastBlot = blotFresh;
  game.blotsPainted += blotFresh;
  game.lastTarget = targetHit;
  if (targetHit) game.targetsFound += 1;
  game.lastWellBonus = wellBonus;
  const targetText = targetHit ? ` 🎯 TARGET WORD! +${TARGET_BONUS_POINTS} pts, +${TARGET_BONUS_INK} ink!` : '';
  const painted = paintedCount(game);
  if (painted === BOARD_CELLS) {
    game.score += BOARD_CLEAR_BONUS;
    game.totalScore += BOARD_CLEAR_BONUS;
    if (game.levelIndex + 1 < LEVELS.length) {
      game.phase = PHASE_BOARD_CLEAR;
      game.feedback = `Board painted! +${BOARD_CLEAR_BONUS} bonus. ${word.toUpperCase()} scored ${points}.${targetText}`;
      game.feedbackKind = 'win';
    } else {
      game.phase = PHASE_OVER;
      game.won = true;
      game.feedback = `You painted every board! ${word.toUpperCase()} scored ${points}.${targetText}`;
      game.feedbackKind = 'win';
    }
    return { ok: true, word, points, refund, fresh, blot: blotFresh, target: targetHit, message: game.feedback };
  }
  if (game.ink <= 0) {
    game.phase = PHASE_OVER;
    game.won = false;
    game.feedback = `Out of ink with ${BOARD_CELLS - painted} letters left. ${word.toUpperCase()} scored ${points}.${targetText}`;
    game.feedbackKind = 'lose';
    return { ok: true, word, points, refund, fresh, blot: blotFresh, target: targetHit, message: game.feedback };
  }
  const refundText = refund > 0 ? ` INK REFUND +${refund}!` : '';
  const goldText = goldFresh > 0 ? ` GOLDEN ✦ x${goldFresh} (+${goldFresh} ink)!` : '';
  const blotText = blotFresh > 0 ? ` INK BLOT 💧 x${blotFresh}!` : '';
  const wellText = wellBonus > 0 ? ` THE WELL OVERFLOWS +${wellBonus} INK!` : '';
  game.feedback = `"${word.toUpperCase()}" +${points} points (combo x${mult}).${refundText}${goldText}${blotText}${targetText}${wellText} ${painted}/25 painted.`;
  game.feedbackKind = 'win';
  checkStuck(game);
  return { ok: true, word, points, refund, fresh, gold: goldFresh, blot: blotFresh, target: targetHit, wellBonus, message: game.feedback };
}

/**
 * The soft-lock guard: with letters left but no playable word and not enough ink to
 * shuffle, the player could never move again — so the game ends, out of ink. (A single
 * unpainted letter with 1 ink and no word through it is the classic case.)
 */
export function checkStuck(game) {
  if (game.phase !== PHASE_PLAY) return false;
  if (game.ink > SHUFFLE_COST) return false;
  if (findWordOnBoard(game)) return false;
  game.phase = PHASE_OVER;
  game.won = false;
  game.feedback = `No word left to paint and only ${game.ink} ink — not enough to shuffle. Out of ink!`;
  game.feedbackKind = 'lose';
  return true;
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
  game.letters = shuffleUnpainted(game.random, game.letters, game.painted, game.golden);
  game.ink -= SHUFFLE_COST;
  game.combo = 0;
  game.feedback = `Letters shuffled (-${SHUFFLE_COST} ink). Combo reset.`;
  game.feedbackKind = 'info';
  checkStuck(game);
  return { ok: true, message: game.feedback };
}

/** Restart the whole game from board 1, keeping the seed's next boards fresh. */
export function restartGame(game) {
  game.won = false;
  game.totalScore = 0;
  game.misses = 0;
  game.wordsPlayed = 0;
  game.bestCombo = 0;
  game.blotsPainted = 0;
  game.targetsFound = 0;
  startBoard(game, 0);
}

// ---- autopilot: find a word on the board, for the screenshot scenes ----

/**
 * Find a playable word on the board by depth-first search, preferring words that paint the
 * most fresh letters, then the longest word. Returns a path, or null when nothing is found.
 * The walk is pruned by word prefixes: a path that no dictionary word starts with cannot
 * grow into a word, so it is cut there (same result as an unpruned search, far faster).
 * A word through a blot costs one extra ink per blot letter, so affordability counts that.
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
    const blotFresh = path.filter((cell) => !painted[cell] && game.blots.includes(cell)).length;
    if (fresh + blotFresh > game.ink) return;
    const score = fresh * 10 + path.length;
    if (score > bestScore) {
      bestScore = score;
      best = path.slice();
    }
  }

  function walk(path, used) {
    consider(path);
    if (path.length >= maxLength) return;
    // Prune: no dictionary word starts with this path's letters, so it can't grow.
    if (!WORD_PREFIXES.has(pathWord(letters, path).toLowerCase())) return;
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

/** Every proper prefix of every dictionary word, for pruning the autopilot search. */
export const WORD_PREFIXES = new Set();
for (const word of WORD_SET) {
  for (let i = 1; i < word.length; i += 1) WORD_PREFIXES.add(word.slice(0, i));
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
