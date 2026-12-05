// The view: every pixel of INKWELL is DOM, so the rules, the ink and the feedback stay big
// and readable even when a screenshot is shrunk. The renderer builds the page once and then
// repaints it from the game state; it never owns game rules.
import { BOARD_CELLS, BOARD_SIZE, LEVELS, WELL_FULL } from './config.js';
import { cellRow, cellCol } from './board.js';
import { previewTrace } from './game.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_BOARD_CLEAR = 'board-clear';
export const SCREEN_OVER = 'over';

const HOW_TO_HTML = `
  <h2>How to play</h2>
  <p class="tagline">WORDS ARE INK. Paint every letter of the board before the ink runs out.</p>
  <ol>
    <li><b>Trace a word</b> — drag across touching letters (8 directions, one cell once per word), then press <b>Enter</b> or <b>Submit</b>.</li>
    <li><b>Words are ink</b> — each fresh letter you paint costs <b>1 ink</b>. You start with 30 ink; later boards start with less.</li>
    <li><b>Long words pay you back</b> — a 4-letter word refunds <b>+2 ink</b>, 5 letters <b>+4</b>, 6 or more <b>+6</b>.</li>
    <li><b>Painted letters are cheap</b> — reuse a painted letter for free: fresh letters score <b>10</b>, painted ones <b>5</b>.</li>
    <li><b>Combos multiply</b> — valid words in a row score &times;1, &times;2, &times;3&hellip; A miss breaks the combo.</li>
    <li><b>Win or lose</b> — paint all <b>25 letters</b> to clear the board. Run out of ink first and the game ends. Clear all 3 boards to win! Each board also hides a 🎯 <b>target word</b>: spell it for <b>+50 pts</b>, <b>+3 ink</b>!</li>
    <li><b>Golden letters &amp; the well</b> — each board hides <b>2 golden letters</b> (✦): a golden fresh letter scores <b>20</b> and refunds <b>+1 ink</b>. Every fresh letter you paint fills the <b>Inkwell</b> by 1 — at <b>10</b> the well overflows for <b>+5 ink</b>!</li>
    <li><b>Ink blots</b> — each board hides <b>2 ink blots</b> (💧): a fresh blot letter costs <b>2 ink</b> but scores <b>25</b> and fills the <b>Inkwell</b> by <b>2</b>. Route through them for big points — or around them when ink is low!</li>
  </ol>
  <p class="controls"><b>Controls:</b> mouse drag or click cells &middot; Enter submit &middot; Esc / Backspace clear &middot; H help &middot; N new game</p>
`;

/** Build the page skeleton inside `root` and return the live element handles. */
export function createRenderer(root) {
  root.innerHTML = `
  <header class="top">
    <div>
      <h1>INKWELL</h1>
      <p class="sub">Paint the board with words &middot; a word game about ink</p>
    </div>
    <div class="best">BEST <b id="best">0</b></div>
  </header>
  <section class="hud" aria-label="Score and ink">
    <div class="stat"><span>BOARD</span><b id="boardLabel">1 / 3</b></div>
    <div class="stat"><span>SCORE</span><b id="score">0</b></div>
    <div class="stat"><span>COMBO</span><b id="combo">&times;1</b></div>
    <div class="stat"><span>PAINTED</span><b id="painted">0 / 25</b></div>
    <div class="inkwrap"><span>INK <b id="inkNum">30</b></span><div class="inkbar"><div id="inkFill"></div></div></div>
    <div class="wellwrap"><span>✒ WELL <b id="wellNum">0/10</b></span><div class="wellbar"><div id="wellFill"></div></div></div>
  </section>
  <main class="stage">
    <section class="boardside">
      <div id="board" class="board" role="grid" aria-label="Letter board"></div>
      <p id="feedback" class="feedback info" role="status"></p>
      <p class="current">WORD: <b id="currentWord">&mdash;</b></p>
    </section>
    <aside class="side">
      <div class="actions">
        <button id="btnSubmit" type="button">Submit (Enter)</button>
        <button id="btnClear" type="button">Clear (Esc)</button>
        <button id="btnShuffle" type="button">Shuffle &minus;3 ink</button>
        <button id="btnHelp" type="button">How to play (H)</button>
        <button id="btnNew" type="button">New game (N)</button>
      </div>
      <div class="target">
        <h3>🎯 Target word</h3>
        <p id="targetLine" class="targetline">—</p>
      </div>
      <div class="rules">
        <h3>How ink works</h3>
        <ul>
          <li>Fresh letter: <b>1 ink</b>, <b>10 pts</b></li>
          <li>Painted letter: <b>free</b>, <b>5 pts</b></li>
          <li>Golden letter ✦: <b>20 pts</b>, refund <b>+1 ink</b></li>
          <li>Ink blot 💧: <b>2 ink</b>, <b>25 pts</b>, well <b>+2</b></li>
          <li>Target word 🎯: <b>+50 pts</b>, <b>+3 ink</b></li>
          <li>Inkwell: every fresh letter <b>+1</b>; at <b>10</b> the well overflows <b>+5 ink</b></li>
          <li>4 letters: refund <b>+2 ink</b></li>
          <li>5 letters: refund <b>+4 ink</b></li>
          <li>6+ letters: refund <b>+6 ink</b></li>
          <li>Combo: valid words in a row score &times;1, &times;2, &times;3&hellip;</li>
          <li>Paint all <b>25 letters</b> before the ink runs out!</li>
        </ul>
      </div>
      <div class="found">
        <h3>Words found <span id="foundCount">0</span></h3>
        <p id="foundList" class="foundlist">None yet — trace your first word!</p>
      </div>
    </aside>
  </main>
  <div id="overlay" class="overlay">
    <div class="card" id="overlayCard"></div>
  </div>
  <p id="status" class="sr" role="status" aria-live="polite"></p>`;

  const boardEl = root.querySelector('#board');
  const cells = [];
  for (let i = 0; i < BOARD_CELLS; i += 1) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    cell.dataset.index = String(i);
    cell.setAttribute('role', 'gridcell');
    cell.setAttribute('aria-label', `Row ${cellRow(i) + 1}, column ${cellCol(i) + 1}`);
    boardEl.appendChild(cell);
    cells.push(cell);
  }

  const els = {
    best: root.querySelector('#best'),
    boardLabel: root.querySelector('#boardLabel'),
    score: root.querySelector('#score'),
    combo: root.querySelector('#combo'),
    painted: root.querySelector('#painted'),
    inkNum: root.querySelector('#inkNum'),
    inkFill: root.querySelector('#inkFill'),
    wellNum: root.querySelector('#wellNum'),
    wellFill: root.querySelector('#wellFill'),
    feedback: root.querySelector('#feedback'),
    currentWord: root.querySelector('#currentWord'),
    targetLine: root.querySelector('#targetLine'),
    foundCount: root.querySelector('#foundCount'),
    foundList: root.querySelector('#foundList'),
    overlay: root.querySelector('#overlay'),
    overlayCard: root.querySelector('#overlayCard'),
    status: root.querySelector('#status'),
    cells,
    boardEl,
    btnSubmit: root.querySelector('#btnSubmit'),
    btnClear: root.querySelector('#btnClear'),
    btnShuffle: root.querySelector('#btnShuffle'),
    btnHelp: root.querySelector('#btnHelp'),
    btnNew: root.querySelector('#btnNew'),
  };

  /** Paint one full frame from the game state, the current trace and the screen. */
  function draw(game, trace, screen, best) {
    els.best.textContent = String(best);
    els.boardLabel.textContent = `${game.levelIndex + 1} / ${LEVELS.length}`;
    els.score.textContent = String(game.totalScore);
    // The score multiplier caps at x5, so the HUD shows the multiplier, not the raw
    // streak: a 50-word streak still scores x5, and x50 in the HUD would lie.
    els.combo.textContent = game.combo > 0 ? `x${Math.min(game.combo, 5)}` : 'x1';
    const painted = game.painted.filter(Boolean).length;
    els.painted.textContent = `${painted} / ${BOARD_CELLS}`;
    els.inkNum.textContent = String(game.ink);
    els.inkFill.style.width = `${Math.max(0, Math.min(100, (game.ink / game.inkStart) * 100))}%`;
    els.inkFill.classList.toggle('low', game.ink <= 6);
    els.wellNum.textContent = `${game.well}/${WELL_FULL}`;
    els.wellFill.style.width = `${Math.max(0, Math.min(100, (game.well / WELL_FULL) * 100))}%`;
    els.feedback.textContent = game.feedback;
    els.feedback.className = `feedback ${game.feedbackKind}`;
    const word = trace.map((i) => game.letters[i]).join('');
    if (word === '') {
      els.currentWord.textContent = '—';
    } else {
      const preview = previewTrace(game, trace);
      const goldBit = preview.goldFresh > 0 ? ` · ✦ ${preview.goldFresh} gold` : '';
      const blotBit = preview.blotFresh > 0 ? ` · 💧 ${preview.blotFresh} blot` : '';
      const targetBit = preview.isTarget ? ' · 🎯 TARGET!' : '';
      const refundBit = preview.refund > 0 ? ` · refund +${preview.refund}` : ' · refund +0';
      const wellBit = preview.wellBonus > 0 ? ` · WELL +${preview.wellBonus}!` : '';
      els.currentWord.textContent = `${word.toUpperCase()} · ${preview.fresh} fresh · −${preview.cost} ink${refundBit}${goldBit}${blotBit}${targetBit}${wellBit}`;
    }
    // The target word: first letter revealed, the rest as blanks, until it is found.
    if (game.target) {
      const t = game.target.word;
      if (game.foundSet.has(t)) {
        els.targetLine.textContent = `✓ ${t.toUpperCase()} found! +50 pts, +3 ink`;
      } else {
        const hint = `${t[0].toUpperCase()} ${t.slice(1).split('').map(() => '_').join(' ')}`;
        els.targetLine.textContent = `${hint} · ${t.length} letters — spell it for +50 pts, +3 ink`;
      }
    } else {
      els.targetLine.textContent = 'No target on this board.';
    }
    els.foundCount.textContent = String(game.found.length);
    els.foundList.textContent = game.found.length === 0
      ? 'None yet — trace your first word!'
      : game.found.map((w) => w.toUpperCase()).join(' · ');
    for (let i = 0; i < BOARD_CELLS; i += 1) {
      const cell = els.cells[i];
      cell.textContent = game.letters[i].toUpperCase();
      cell.classList.toggle('painted', game.painted[i]);
      cell.classList.toggle('gold', game.golden.includes(i) && !game.painted[i]);
      cell.classList.toggle('blot', game.blots.includes(i) && !game.painted[i]);
      const order = trace.indexOf(i);
      cell.classList.toggle('tracing', order !== -1);
      cell.dataset.order = order === -1 ? '' : String(order + 1);
    }
    if (screen === SCREEN_TITLE) {
      els.overlay.classList.add('show');
      els.overlayCard.innerHTML = `${HOW_TO_HTML}<button id="btnStart" type="button" class="big">Start painting — Board 1</button><p class="fine">Best total: <b>${best}</b> &middot; 3 boards &middot; no network, no account</p>`;
    } else if (screen === SCREEN_BOARD_CLEAR) {
      els.overlay.classList.add('show');
      els.overlayCard.innerHTML = `
        <h2>Board ${game.levelIndex + 1} painted!</h2>
        <p class="tagline">All 25 letters are inked. +${100} board bonus.</p>
        <p class="bigscore">TOTAL ${game.totalScore}</p>
        <p>Next: ${LEVELS[game.levelIndex + 1].label} — ${LEVELS[game.levelIndex + 1].ink} ink, fewer vowels.</p>
        <button id="btnNext" type="button" class="big">Next board</button>`;
    } else if (screen === SCREEN_OVER) {
      els.overlay.classList.add('show');
      const title = game.won ? 'You painted every board!' : 'Out of ink!';
      const line = game.won
        ? 'Three boards, all 25 letters each — the well is empty and the page is full.'
        : `${BOARD_CELLS - painted} letters stayed blank. Longer words refund ink — chase the 5s and 6s!`;
      els.overlayCard.innerHTML = `
        <h2>${title}</h2>
        <p class="tagline">${line}</p>
        <p class="bigscore">TOTAL ${game.totalScore}</p>
        <p>Words found: <b>${game.wordsPlayed}</b> &middot; Best streak: <b>${game.bestCombo} words</b> &middot; Blots painted: <b>${game.blotsPainted}/6</b> &middot; Targets found: <b>${game.targetsFound}/3</b> &middot; Best total: <b>${best}</b></p>
        <button id="btnAgain" type="button" class="big">Play again (N)</button>
        <button id="btnReview" type="button">Review the board</button>`;
    } else {
      els.overlay.classList.remove('show');
      els.overlayCard.innerHTML = '';
    }
    els.status.textContent = game.feedback;
  }

  return { els, draw };
}
