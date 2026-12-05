// The screenshot scenes behind ?shot=start|play|word|end. Each one plays the real rules
// forward from a fresh game, steered by the autopilot (find a word on the board, submit it,
// shuffle when stuck), so every frame is what a real game looks like and the same seed
// always gives the same frame.
import { PHASE_OVER, WORD_PREFIXES, autopilotStep, findWordOnBoard, nextBoard } from './game.js';
import { SCREEN_BOARD_CLEAR, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { WORD_SET } from './words.js';
import { neighbours, pathWord } from './board.js';
import { MIN_WORD } from './config.js';

/** A mid-trace to show: the first three cells of a word the board still holds. */
function stagedTrace(game) {
  const path = findWordOnBoard(game);
  return path ? path.slice(0, 3) : [];
}

/** A mid-trace that runs through a golden cell, if the board still holds such a word. */
function stagedGoldTrace(game) {
  const gold = new Set(game.golden.filter((c) => !game.painted[c]));
  if (gold.size === 0) return stagedTrace(game);
  let best = null;
  let bestScore = -1;
  function consider(path) {
    if (path.length < MIN_WORD) return;
    if (!path.some((c) => gold.has(c))) return;
    const word = pathWord(game.letters, path).toLowerCase();
    if (!WORD_SET.has(word) || game.foundSet.has(word)) return;
    const fresh = path.filter((cell) => !game.painted[cell]).length;
    if (fresh > game.ink) return;
    const score = fresh * 10 + path.length;
    if (score > bestScore) {
      bestScore = score;
      best = path.slice();
    }
  }
  function walk(path, used) {
    consider(path);
    if (path.length >= 7) return;
    if (!WORD_PREFIXES.has(pathWord(game.letters, path).toLowerCase())) return;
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
  for (const start of gold) walk([start], new Set([start]));
  if (!best) return stagedTrace(game);
  return best.slice(0, Math.max(3, Math.min(best.length, 4)));
}

/** A mid-trace that runs through an ink blot cell, if the board still holds such a word. */
function stagedBlotTrace(game) {
  const blots = new Set(game.blots.filter((c) => !game.painted[c]));
  if (blots.size === 0) return stagedGoldTrace(game);
  let best = null;
  let bestScore = -1;
  function consider(path) {
    if (path.length < MIN_WORD) return;
    if (!path.some((c) => blots.has(c))) return;
    const word = pathWord(game.letters, path).toLowerCase();
    if (!WORD_SET.has(word) || game.foundSet.has(word)) return;
    const fresh = path.filter((cell) => !game.painted[cell]).length;
    const blotFresh = path.filter((cell) => !game.painted[cell] && blots.has(cell)).length;
    if (fresh + blotFresh > game.ink) return;
    const score = fresh * 10 + path.length;
    if (score > bestScore) {
      bestScore = score;
      best = path.slice();
    }
  }
  function walk(path, used) {
    consider(path);
    if (path.length >= 7) return;
    if (!WORD_PREFIXES.has(pathWord(game.letters, path).toLowerCase())) return;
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
  for (const start of blots) walk([start], new Set([start]));
  if (!best) return stagedGoldTrace(game);
  return best.slice(0, Math.max(3, Math.min(best.length, 4)));
}

/** Play autopilot words until `done(game)` is true, or the step cap is hit. */
function playUntil(game, done, cap = 120) {
  for (let i = 0; i < cap; i += 1) {
    if (game.phase === PHASE_OVER) return;
    if (game.phase === 'board-clear') {
      nextBoard(game);
      continue;
    }
    if (done(game)) return;
    if (!autopilotStep(game)) return;
  }
}

/**
 * Set `game` to the named scene (start, play, word or end; any other name is start) and
 * return the screen to draw, the trace to show and the best score to display.
 */
export function stageShot(name, game) {
  if (name === 'play') {
    playUntil(game, (g) => g.wordsPlayed >= 2, 40);
    return { screen: SCREEN_PLAY, trace: stagedTrace(game), best: 0 };
  }
  if (name === 'word') {
    // The money shot: prefer a last word that hit the target word or ran through an
    // ink blot, so the feedback line shows TARGET WORD or INK BLOT; then a golden
    // letter or a well overflow; then the old refund+combo fallback, so the scene
    // never comes back empty. The staged trace runs through a blot cell.
    playUntil(game, (g) => (g.lastTarget || g.lastBlot > 0) && g.wordsPlayed >= 3, 80);
    if (!(game.lastTarget || game.lastBlot > 0)) {
      playUntil(game, (g) => (g.lastGold > 0 || g.lastWellBonus > 0) && g.wordsPlayed >= 3, 80);
    }
    if (!(game.lastTarget || game.lastBlot > 0 || game.lastGold > 0 || game.lastWellBonus > 0)) {
      playUntil(game, (g) => g.lastRefund > 0 && g.combo >= 3 && g.wordsPlayed >= 3, 80);
    }
    return { screen: SCREEN_PLAY, trace: stagedBlotTrace(game), best: 0 };
  }
  if (name === 'end') {
    playUntil(game, () => false, 400);
    const over = game.phase === PHASE_OVER;
    return { screen: over ? SCREEN_OVER : SCREEN_BOARD_CLEAR, trace: [], best: game.totalScore };
  }
  return { screen: SCREEN_TITLE, trace: [], best: 0 };
}
