// INKWELL — the rules. Ink, scoring, combos, golden letters, ink blots, the
// target word, the Inkwell meter, winning and losing, and the autopilot that
// plays the game for the screenshots. The board is built in board.js, the
// words live in words.js, the tuning numbers in config.js. Nothing in this
// file touches the DOM, so the browser and `node test-game.mjs` run the
// very same rules.

import {
  BLOT_COST,
  BLOT_POINTS,
  BOARD_CELLS,
  GOLDEN_INK,
  GOLDEN_POINTS,
  LEVELS,
  MIN_WORD,
  POINTS_FRESH,
  POINTS_PAINTED,
  SHUFFLE_COST,
  TARGET_BONUS_INK,
  TARGET_BONUS_POINTS,
  WELL_BONUS_INK,
  WELL_FULL,
  inkRefundFor,
} from './config.js';
import {
  buildBoard,
  cellsAdjacent,
  neighbours,
  pathWord,
  shuffleUnpainted,
} from './board.js';
import { PLAYABLE_WORDS, WORD_SET, isWord } from './words.js';
import { createRandom } from './random.js';
import { createStats } from './stats.js';

export const PHASE_PLAY = 'play';
export const PHASE_BOARD_CLEAR = 'board-clear';
export const PHASE_OVER = 'over';

/** Ink never stacks past this: refunds and well overflows stop here. */
const MAX_INK = 40;
/** Bonus points for painting all 25 letters of a board. */
const BOARD_BONUS = 100;
/** The longest word the dictionary holds; the board search never digs deeper. */
const LONGEST_WORD = 8;
/** The combo multiplier stops here, however long the streak runs. */
const COMBO_CAP = 5;

/**
 * One watcher per game, kept beside the game instead of on it, so the
 * game's own fields — the ones the renderer and the tests read — never
 * gain a key. A game with no watcher yet gets a fresh one on demand.
 */
const watchers = new WeakMap();
function watcherFor(game) {
  let watcher = watchers.get(game);
  if (watcher === undefined) {
    watcher = createStats();
    watchers.set(game, watcher);
  }
  return watcher;
}

/** The watched totals for `game`, as a plain object. */
export function getStats(game) {
  return watcherFor(game).getSummary();
}

/**
 * Every proper prefix of a playable word. The board search walks the board
 * letter by letter and stops down a path the moment its string is no
 * prefix of any word, so it stays fast even on a full board.
 */
export const WORD_PREFIXES = new Set();
for (const word of PLAYABLE_WORDS) {
  for (let end = 1; end < word.length; end += 1) {
    WORD_PREFIXES.add(word.slice(0, end));
  }
}

/**
 * Deal the board for the game's current level: fresh letters, fresh planted
 * words, fresh gold and blots, a fresh target, full ink and an empty well.
 * Only the board's own state is reset here — the game's running totals
 * (total score, words played, targets found) live across boards.
 */
function dealBoard(game) {
  const level = LEVELS[game.levelIndex];
  const board = buildBoard(game.random, level.vowels);
  game.letters = board.letters;
  game.planted = board.planted;
  game.golden = board.golden;
  game.blots = board.blots;
  game.target = board.target;
  game.painted = new Array(BOARD_CELLS).fill(false);
  game.ink = level.ink;
  game.inkStart = level.ink;
  game.well = 0;
  game.score = 0;
  game.combo = 0;
  game.found = [];
  game.foundSet = new Set();
  game.lastGold = 0;
  game.lastBlot = 0;
  game.lastRefund = 0;
  game.lastWellBonus = 0;
  game.lastTarget = false;
  game.feedback = level.board === 1
    ? 'Trace a word on the board — paint every letter before the ink runs out.'
    : `${level.label}: ${level.ink} ink and fewer vowels than the last board.`;
  game.feedbackKind = 'info';
}

/**
 * A new game on board 1, dealt from `seed`. One generator is built from the
 * seed and every board, shuffle and roll draws from it in order, so the
 * same seed always plays the same game — a screenshot seed replays exactly.
 */
export function createGame(seed) {
  const game = {
    seed,
    random: createRandom(seed),
    phase: PHASE_PLAY,
    levelIndex: 0,
    letters: [],
    planted: [],
    golden: [],
    blots: [],
    target: null,
    painted: [],
    ink: 0,
    inkStart: 0,
    well: 0,
    score: 0,
    totalScore: 0,
    combo: 0,
    bestCombo: 0,
    found: [],
    foundSet: new Set(),
    wordsPlayed: 0,
    misses: 0,
    targetsFound: 0,
    blotsPainted: 0,
    lastGold: 0,
    lastBlot: 0,
    lastRefund: 0,
    lastWellBonus: 0,
    lastTarget: false,
    won: false,
    feedback: '',
    feedbackKind: 'info',
  };
  dealBoard(game);
  watchers.set(game, createStats());
  return game;
}

/** How many of the board's 25 letters are painted already. */
export function paintedCount(game) {
  let count = 0;
  for (let i = 0; i < BOARD_CELLS; i += 1) {
    if (game.painted[i]) count += 1;
  }
  return count;
}

/**
 * Check a traced path before it is played: long enough, no cell twice, each
 * step to a touching cell. Returns { ok, message }.
 */
export function checkPath(path) {
  if (!Array.isArray(path) || path.length < MIN_WORD) {
    return { ok: false, message: 'Too short — words need at least 3 letters.' };
  }
  const seen = new Set();
  for (let i = 0; i < path.length; i += 1) {
    const cell = path[i];
    if (typeof cell !== 'number' || cell < 0 || cell >= BOARD_CELLS) {
      return { ok: false, message: 'That trace steps off the board.' };
    }
    if (seen.has(cell)) {
      return { ok: false, message: 'A letter can only be used once in a word.' };
    }
    seen.add(cell);
    if (i > 0 && !cellsAdjacent(path[i - 1], cell)) {
      return { ok: false, message: 'Each step must touch the last letter.' };
    }
  }
  return { ok: true };
}

/**
 * Price a trace before it is played, without changing anything: how many
 * fresh letters it paints, what it costs, what it refunds, where the well
 * lands, whether the well overflows, and whether the word is the board's
 * target. The renderer shows this while the player is still tracing.
 */
export function previewTrace(game, path) {
  let fresh = 0;
  let goldFresh = 0;
  let blotFresh = 0;
  for (const cell of path) {
    if (game.painted[cell]) continue;
    fresh += 1;
    if (game.golden.includes(cell)) goldFresh += 1;
    if (game.blots.includes(cell)) blotFresh += 1;
  }
  const word = pathWord(game.letters, path).toLowerCase();
  const isTarget = game.target !== null && word === game.target.word;
  const cost = fresh + blotFresh;
  const refund = inkRefundFor(path.length) + goldFresh * GOLDEN_INK;
  const wellAfter = game.well + fresh + blotFresh;
  const wellBonus = wellAfter >= WELL_FULL ? WELL_BONUS_INK : 0;
  return { fresh, goldFresh, blotFresh, cost, refund, wellAfter, wellBonus, isTarget };
}

/**
 * Record a miss: the streak breaks, the feedback names what went wrong, and
 * the last-word bonuses clear so the next word starts clean.
 */
function recordMiss(game, message) {
  game.combo = 0;
  game.misses += 1;
  game.feedback = message;
  game.feedbackKind = 'miss';
  game.lastGold = 0;
  game.lastBlot = 0;
  game.lastRefund = 0;
  game.lastWellBonus = 0;
  game.lastTarget = false;
  return { ok: false, message };
}

/**
 * Play a traced path. A good word paints its letters, scores, refunds ink
 * and may overflow the well; a bad trace is a miss and breaks the combo.
 * Painting the last bare letter clears the board (+100); spending the last
 * ink with letters still bare ends the game.
 */
export function submitPath(game, path) {
  if (game.phase !== PHASE_PLAY) {
    return { ok: false, message: 'The board is not in play.' };
  }
  const shape = checkPath(path);
  if (!shape.ok) return recordMiss(game, shape.message);
  const word = pathWord(game.letters, path).toLowerCase();
  if (!isWord(word)) {
    return recordMiss(game, `"${word.toUpperCase()}" is not a word.`);
  }
  if (game.foundSet.has(word)) {
    return recordMiss(game, `"${word.toUpperCase()}" was already found.`);
  }
  const preview = previewTrace(game, path);
  if (preview.cost > game.ink) {
    game.feedback = `Not enough ink for that trace — it costs ${preview.cost} and you have ${game.ink}.`;
    game.feedbackKind = 'miss';
    return { ok: false, message: 'Not enough ink' };
  }
  let base = 0;
  for (const cell of path) {
    if (game.painted[cell]) base += POINTS_PAINTED;
    else if (game.golden.includes(cell)) base += GOLDEN_POINTS;
    else if (game.blots.includes(cell)) base += BLOT_POINTS;
    else base += POINTS_FRESH;
  }
  game.combo += 1;
  if (game.combo > game.bestCombo) game.bestCombo = game.combo;
  const multiplier = Math.min(game.combo, COMBO_CAP);
  const points = base * multiplier + (preview.isTarget ? TARGET_BONUS_POINTS : 0);
  game.score += points;
  game.totalScore += points;
  game.ink -= preview.cost;
  game.ink += preview.refund;
  if (preview.isTarget) game.ink += TARGET_BONUS_INK;
  game.well = preview.wellAfter;
  let wellBonus = 0;
  if (game.well >= WELL_FULL) {
    game.well -= WELL_FULL;
    wellBonus = WELL_BONUS_INK;
    game.ink += wellBonus;
  }
  if (game.ink > MAX_INK) game.ink = MAX_INK;
  for (const cell of path) game.painted[cell] = true;
  game.blotsPainted += preview.blotFresh;
  game.found.push(word);
  game.foundSet.add(word);
  game.wordsPlayed += 1;
  game.lastGold = preview.goldFresh;
  game.lastBlot = preview.blotFresh;
  game.lastRefund = preview.refund;
  game.lastWellBonus = wellBonus;
  game.lastTarget = preview.isTarget;
  const watcher = watcherFor(game);
  watcher.recordWord(word, preview.fresh, preview.cost);
  if (preview.isTarget) watcher.recordTarget(word);
  watcher.recordCombo(multiplier);
  for (let i = 0; i < preview.blotFresh; i += 1) watcher.recordBlot();
  if (preview.isTarget) game.targetsFound += 1;
  let line = `"${word.toUpperCase()}" — ${points} pts.`;
  if (preview.goldFresh > 0) line += ` GOLDEN: +${preview.goldFresh} ink.`;
  if (preview.blotFresh > 0) line += ` INK BLOT: well +${preview.blotFresh * 2}.`;
  if (preview.isTarget) line += ` TARGET WORD: +${TARGET_BONUS_POINTS} pts, +${TARGET_BONUS_INK} ink!`;
  if (wellBonus > 0) line += ` WELL OVERFLOWS +${WELL_BONUS_INK} INK!`;
  if (game.combo > 1) line += ` Combo x${multiplier}.`;
  game.feedback = line;
  game.feedbackKind = 'win';
  const result = {
    ok: true,
    word,
    points,
    refund: preview.refund,
    wellBonus,
    target: preview.isTarget,
    message: line,
  };
  if (paintedCount(game) >= BOARD_CELLS) {
    game.score += BOARD_BONUS;
    game.totalScore += BOARD_BONUS;
    if (game.levelIndex >= LEVELS.length - 1) {
      game.phase = PHASE_OVER;
      game.won = true;
      game.feedback = `${line} Board cleared! +${BOARD_BONUS} bonus — every board painted, you win!`;
    } else {
      game.phase = PHASE_BOARD_CLEAR;
      game.feedback = `${line} Board cleared! +${BOARD_BONUS} bonus.`;
    }
    result.message = game.feedback;
    return result;
  }
  if (game.ink <= 0) {
    game.phase = PHASE_OVER;
    game.won = false;
    game.feedback = `${line} Out of ink!`;
    game.feedbackKind = 'lose';
    result.message = game.feedback;
    return result;
  }
  checkStuck(game);
  result.message = game.feedback;
  return result;
}

/**
 * The game can never soft-lock: after any move, if no word is left on the
 * board and the ink cannot pay for a shuffle, the game ends out of ink.
 * Running dry with letters still bare ends it too.
 */
function checkStuck(game) {
  if (game.phase !== PHASE_PLAY) return;
  if (game.ink <= 0) {
    game.phase = PHASE_OVER;
    game.won = false;
    game.feedback = 'Out of ink!';
    game.feedbackKind = 'lose';
    return;
  }
  if (game.ink < SHUFFLE_COST && findWordOnBoard(game) === null) {
    game.phase = PHASE_OVER;
    game.won = false;
    game.feedback = 'No word left on the board and not enough to shuffle.';
    game.feedbackKind = 'lose';
  }
}

/**
 * Shuffle the unpainted letters for 3 ink. Painted letters stay put, golden
 * cells keep their letters, blot cells stay where they are.
 */
export function shuffleBoard(game) {
  if (game.phase !== PHASE_PLAY) {
    return { ok: false, message: 'The board is not in play.' };
  }
  if (game.ink < SHUFFLE_COST) {
    return { ok: false, message: 'Not enough ink to shuffle — it costs 3.' };
  }
  game.ink -= SHUFFLE_COST;
  watcherFor(game).recordShuffle();
  game.letters = shuffleUnpainted(game.random, game.letters, game.painted, game.golden);
  game.feedback = 'Shuffled the unpainted letters.';
  game.feedbackKind = 'info';
  checkStuck(game);
  return { ok: true };
}

/**
 * Move to the next board after a clear. Only called from the board-clear
 * screen, so a game on its last board never arrives here — clearing it
 * already ended the game as a win.
 */
export function nextBoard(game) {
  if (game.phase !== PHASE_BOARD_CLEAR) return;
  if (game.levelIndex >= LEVELS.length - 1) {
    game.phase = PHASE_OVER;
    game.won = true;
    return;
  }
  game.levelIndex += 1;
  dealBoard(game);
  game.phase = PHASE_PLAY;
}

/**
 * Start over on board 1 with the same seed — the same opening board, a clean
 * score and no words found. The best total lives outside the game, so a
 * restart never wipes it.
 */
export function restartGame(game) {
  game.random = createRandom(game.seed);
  game.levelIndex = 0;
  game.phase = PHASE_PLAY;
  game.totalScore = 0;
  game.wordsPlayed = 0;
  game.misses = 0;
  game.bestCombo = 0;
  game.targetsFound = 0;
  game.blotsPainted = 0;
  game.won = false;
  watcherFor(game).reset();
  dealBoard(game);
}

/**
 * Search the board for the best word still to find: the longest one, or the
 * longest of exactly `wantLength` when asked, or the longest the ink can pay
 * for when `maxCost` is given. A depth-first walk with prefix pruning — a
 * path dies the moment its letters stop beginning any playable word.
 */
function searchBoard(game, wantLength, maxCost) {
  let best = null;
  let bestLength = 0;

  function consider(path, word) {
    if (path.length < MIN_WORD) return;
    if (!WORD_SET.has(word)) return;
    if (game.foundSet.has(word)) return;
    if (wantLength !== undefined && path.length !== wantLength) return;
    if (maxCost !== undefined) {
      let cost = 0;
      for (const cell of path) {
        if (!game.painted[cell]) cost += game.blots.includes(cell) ? BLOT_COST : 1;
      }
      if (cost > maxCost) return;
    }
    if (path.length > bestLength) {
      bestLength = path.length;
      best = path.slice();
    }
  }

  function walk(path, used, word) {
    consider(path, word);
    const deepest = wantLength !== undefined ? wantLength : LONGEST_WORD;
    if (path.length >= deepest) return;
    if (!WORD_PREFIXES.has(word)) return;
    const last = path[path.length - 1];
    for (const next of neighbours(last)) {
      if (used.has(next)) continue;
      used.add(next);
      path.push(next);
      walk(path, used, word + game.letters[next]);
      path.pop();
      used.delete(next);
    }
  }

  for (let start = 0; start < BOARD_CELLS; start += 1) {
    walk([start], new Set([start]), game.letters[start]);
  }
  return best;
}

/**
 * A word the board still holds, as a cell path — the longest one, or the
 * longest of exactly `length` when asked. Null when the board holds none.
 */
export function findWordOnBoard(game, length) {
  return searchBoard(game, length, undefined);
}

/**
 * The autopilot's pick: the word that paints the most fresh letters, so the
 * board clears in the fewest words. Ties break to the longest word, then to
 * the first word the walk finds. A word that only reuses painted letters
 * scores points but never clears the board, so the autopilot only plays one
 * when no word paints anything fresh.
 */
function bestFreshWord(game, maxCost) {
  let best = null;
  let bestFresh = -1;
  let bestLength = 0;

  function consider(path, word) {
    if (path.length < MIN_WORD) return;
    if (!WORD_SET.has(word)) return;
    if (game.foundSet.has(word)) return;
    const preview = previewTrace(game, path);
    if (maxCost !== undefined && preview.cost > maxCost) return;
    if (preview.fresh > bestFresh
      || (preview.fresh === bestFresh && path.length > bestLength)) {
      bestFresh = preview.fresh;
      bestLength = path.length;
      best = path.slice();
    }
  }

  function walk(path, used, word) {
    consider(path, word);
    if (path.length >= LONGEST_WORD) return;
    if (!WORD_PREFIXES.has(word)) return;
    const last = path[path.length - 1];
    for (const next of neighbours(last)) {
      if (used.has(next)) continue;
      used.add(next);
      path.push(next);
      walk(path, used, word + game.letters[next]);
      path.pop();
      used.delete(next);
    }
  }

  for (let start = 0; start < BOARD_CELLS; start += 1) {
    walk([start], new Set([start]), game.letters[start]);
  }
  return best;
}

/**
 * One autopilot move: play the word that paints the most fresh letters and
 * that the ink can pay for, shuffle when no word is affordable, and end the
 * game when even a shuffle is out of reach. Returns false when the game is
 * over.
 */
export function autopilotStep(game) {
  if (game.phase !== PHASE_PLAY) return false;
  const path = bestFreshWord(game, game.ink);
  if (path !== null) {
    submitPath(game, path);
    return true;
  }
  if (game.ink >= SHUFFLE_COST) {
    shuffleBoard(game);
    return game.phase === PHASE_PLAY;
  }
  game.phase = PHASE_OVER;
  game.won = false;
  game.feedback = 'No word you can afford and not enough to shuffle.';
  game.feedbackKind = 'lose';
  return false;
}
