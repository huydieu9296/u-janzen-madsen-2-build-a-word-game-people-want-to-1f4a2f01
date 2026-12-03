// Boot and the one loop: input feeds a trace, the trace is submitted to the game, and the
// renderer paints what is there. The game moves between four screens: title (how to play),
// play, board clear and game over.
//
// ?seed=N fixes the board. ?shot=start|play|word|end (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { PHASE_BOARD_CLEAR, PHASE_OVER, PHASE_PLAY, createGame, nextBoard, restartGame, shuffleBoard, submitPath } from './game.js';
import { SCREEN_BOARD_CLEAR, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, createRenderer } from './render.js';
import { createInput } from './input.js';
import { cellsAdjacent } from './board.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const app = document.getElementById('app');
const game = createGame(seed);
const renderer = createRenderer(app);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, game);
  const best = Math.max(readBest(), scene.best);
  let painted = 0;
  function paint() {
    renderer.draw(game, scene.trace, scene.screen, best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let trace = [];

  function draw() {
    renderer.draw(game, trace, screen, best);
    // The title card's big button resumes a game in progress instead of restarting it.
    const start = document.getElementById('btnStart');
    if (start && (game.wordsPlayed > 0 || game.painted.some(Boolean))) start.textContent = 'Back to the board';
    const next = document.getElementById('btnNext');
    if (next) next.addEventListener('click', () => { nextBoard(game); screen = SCREEN_PLAY; draw(); });
    const again = document.getElementById('btnAgain');
    if (again) again.addEventListener('click', () => { restartGame(game); screen = SCREEN_PLAY; trace = []; draw(); });
    const review = document.getElementById('btnReview');
    if (review) review.addEventListener('click', () => { screen = SCREEN_PLAY; draw(); });
    if (start) start.addEventListener('click', () => { screen = SCREEN_PLAY; draw(); });
  }

  function bankBest() {
    if (game.totalScore > best) {
      best = game.totalScore;
      saveBest(best);
    }
  }

  function afterSubmit() {
    if (game.phase === PHASE_BOARD_CLEAR) screen = SCREEN_BOARD_CLEAR;
    else if (game.phase === PHASE_OVER) {
      bankBest();
      screen = SCREEN_OVER;
    }
    trace = [];
    draw();
  }

  function submitTrace() {
    if (screen !== SCREEN_PLAY || game.phase !== PHASE_PLAY) return;
    if (trace.length === 0) return;
    submitPath(game, trace);
    afterSubmit();
  }

  createInput(renderer.els.boardEl, {
    onTraceStart(cell) {
      if (screen !== SCREEN_PLAY || game.phase !== PHASE_PLAY) return;
      trace = [cell];
      draw();
    },
    onTraceCell(cell) {
      if (screen !== SCREEN_PLAY || game.phase !== PHASE_PLAY || trace.length === 0) return;
      const last = trace[trace.length - 1];
      if (cell === last) return;
      // Drag back over the previous cell to undo the last step.
      if (trace.length > 1 && cell === trace[trace.length - 2]) {
        trace.pop();
        draw();
        return;
      }
      if (trace.includes(cell)) return;
      if (!cellsAdjacent(last, cell)) return;
      trace.push(cell);
      draw();
    },
    onTraceEnd() {
      draw();
    },
    onSubmit() {
      if (screen === SCREEN_TITLE) {
        screen = SCREEN_PLAY;
        draw();
        return;
      }
      if (screen === SCREEN_BOARD_CLEAR) {
        nextBoard(game);
        screen = SCREEN_PLAY;
        draw();
        return;
      }
      if (screen === SCREEN_OVER) {
        restartGame(game);
        screen = SCREEN_PLAY;
        draw();
        return;
      }
      submitTrace();
    },
    onClear() {
      trace = [];
      draw();
    },
    onHelp() {
      screen = SCREEN_TITLE;
      draw();
    },
    onNew() {
      restartGame(game);
      screen = SCREEN_PLAY;
      trace = [];
      draw();
    },
  });

  renderer.els.btnSubmit.addEventListener('click', submitTrace);
  renderer.els.btnClear.addEventListener('click', () => { trace = []; draw(); });
  renderer.els.btnShuffle.addEventListener('click', () => {
    if (screen !== SCREEN_PLAY) return;
    shuffleBoard(game);
    trace = [];
    draw();
  });
  renderer.els.btnHelp.addEventListener('click', () => { screen = SCREEN_TITLE; draw(); });
  renderer.els.btnNew.addEventListener('click', () => {
    restartGame(game);
    screen = SCREEN_PLAY;
    trace = [];
    draw();
  });

  draw();
}

if (shot) runShot(shot);
else runGame();
