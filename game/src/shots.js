// The screenshot scenes behind ?shot=start|play|word|end. Each one plays the real rules
// forward from a fresh game, steered by the autopilot (find a word on the board, submit it,
// shuffle when stuck), so every frame is what a real game looks like and the same seed
// always gives the same frame.
import { PHASE_OVER, autopilotStep, findWordOnBoard, nextBoard } from './game.js';
import { SCREEN_BOARD_CLEAR, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** A mid-trace to show: the first three cells of a word the board still holds. */
function stagedTrace(game) {
  const path = findWordOnBoard(game);
  return path ? path.slice(0, 3) : [];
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
    // A long word with an ink refund, on a combo of three or more: the money shot.
    playUntil(game, (g) => g.lastRefund > 0 && g.combo >= 3 && g.wordsPlayed >= 3, 80);
    return { screen: SCREEN_PLAY, trace: stagedTrace(game), best: 0 };
  }
  if (name === 'end') {
    playUntil(game, () => false, 400);
    const over = game.phase === PHASE_OVER;
    return { screen: over ? SCREEN_OVER : SCREEN_BOARD_CLEAR, trace: [], best: game.totalScore };
  }
  return { screen: SCREEN_TITLE, trace: [], best: 0 };
}
