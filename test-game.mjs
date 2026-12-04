// Logic tests for INKWELL: run with `node test-game.mjs` from the entry root. Imports the
// same pure game module the browser runs; no DOM needed.
import { createGame, submitPath, shuffleBoard, nextBoard, findWordOnBoard, autopilotStep, checkPath, paintedCount, previewTrace, PHASE_PLAY, PHASE_OVER } from './game/src/game.js';
import { GOLDEN_COUNT, GOLDEN_POINTS } from './game/src/config.js';
import { PLAYABLE_WORDS, isWord } from './game/src/words.js';
import { pathWord } from './game/src/board.js';

let pass = 0;
let fail = 0;
function check(name, cond, extra = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name} ${extra}`);
  }
}

// Dictionary sanity
check('dictionary has 700+ playable words', PLAYABLE_WORDS.length >= 700, `got ${PLAYABLE_WORDS.length}`);
check('dictionary words are 3-8 letters', PLAYABLE_WORDS.every((w) => w.length >= 3 && w.length <= 8));
check('dictionary has no duplicates', new Set(PLAYABLE_WORDS).size === PLAYABLE_WORDS.length);
check('isWord accepts a real word', isWord('paint') && isWord('INK'));
check('isWord rejects a non-word', !isWord('zxqv') && !isWord(''));

// Board + planted words
const g = createGame(7);
check('game starts in play phase on board 1', g.phase === PHASE_PLAY && g.levelIndex === 0);
check('game starts with 30 ink', g.ink === 30);
check('board has 25 letters', g.letters.length === 25 && g.letters.every((ch) => /^[a-z]$/.test(ch)));
check('board plants 2 golden cells', g.golden.length === GOLDEN_COUNT, `got ${g.golden.length}`);
check('golden cells are never on a planted-word path start', g.golden.every((c) => !g.planted.some((p) => p.path[0] === c)));
check('golden cells are distinct board cells', new Set(g.golden).size === g.golden.length && g.golden.every((c) => c >= 0 && c < 25));
for (const p of g.planted) {
  check(`planted word "${p.word}" spells on its path`, pathWord(g.letters, p.path) === p.word);
}

// Trace validation
check('too-short path rejected', checkPath([0, 1]).ok === false);
check('repeated cell rejected', checkPath([0, 1, 0]).ok === false);
check('non-adjacent step rejected', checkPath([0, 1, 4]).ok === false);
check('adjacent path accepted', checkPath([0, 1, 2]).ok === true);

// Submit a planted word: paints, costs ink, scores
const planted = g.planted[0];
const inkBefore = g.ink;
const res = submitPath(g, planted.path);
check('planted word accepted', res.ok === true, res.message);
check('planted letters painted', planted.path.every((c) => g.painted[c]));
check('ink charged 1 per fresh letter', g.ink === inkBefore - planted.path.length + res.refund, `ink ${g.ink}`);
const expectedBase = planted.path.reduce((s, c) => s + (g.golden.includes(c) ? GOLDEN_POINTS : 10), 0);
check('score is 10 per fresh letter x combo 1 (20 for gold)', g.score === expectedBase, `score ${g.score} expected ${expectedBase}`);
check('combo is 1 after first word', g.combo === 1);
check('word recorded in found list', g.found.includes(planted.word));

// A second word: combo grows, points multiply
const second = findWordOnBoard(g);
check('autopilot finds a second word', second !== null);
if (second) {
  const word2 = pathWord(g.letters, second);
  const r2 = submitPath(g, second);
  check(`second word "${word2}" accepted`, r2.ok === true, r2.message);
  check('combo is 2 after second word', g.combo === 2);
}

// Misses: non-word, repeat, too short — each breaks the combo
const miss1 = submitPath(g, [0, 1, 2]);
check('non-word trace is a miss', miss1.ok === false && g.combo === 0, miss1.message);
const miss2 = submitPath(g, planted.path);
check('repeating a found word is a miss', miss2.ok === false, miss2.message);

// Refund: a 5+ letter word refunds ink
const g2 = createGame(11);
let refunded = false;
for (let i = 0; i < 30; i += 1) {
  const p = findWordOnBoard(g2);
  if (!p) break;
  const w = pathWord(g2.letters, p);
  const r = submitPath(g2, p);
  if (r.ok && w.length >= 5 && r.refund >= 4) refunded = true;
  if (g2.phase !== PHASE_PLAY) break;
}
check('a 5+ letter word refunds +4 ink or more', refunded);

// Shuffle costs 3 ink and keeps painted letters
const g3 = createGame(3);
const p3 = findWordOnBoard(g3);
submitPath(g3, p3);
const paintedBefore = g3.painted.slice();
const ink3 = g3.ink;
const sh = shuffleBoard(g3);
check('shuffle succeeds', sh.ok === true, sh.message);
check('shuffle costs 3 ink', g3.ink === ink3 - 3, `ink ${g3.ink}`);
check('shuffle keeps painted letters', g3.painted.every((v, i) => v === paintedBefore[i]));

// Golden letters: a word through a golden cell scores 20 for it and refunds +1 ink
let goldCase = null;
for (const seed of [7, 11, 3, 21, 42, 99, 5, 13, 17, 23]) {
  const gg = createGame(seed);
  const hit = gg.planted.find((p) => p.path.some((c) => gg.golden.includes(c)));
  if (hit) { goldCase = { game: gg, planted: hit }; break; }
}
check('some seed plants a word through a golden cell', goldCase !== null);
if (goldCase) {
  const { game: gg, planted: gp } = goldCase;
  const goldFresh = gp.path.filter((c) => gg.golden.includes(c) && !gg.painted[c]).length;
  const inkG = gg.ink;
  const rg = submitPath(gg, gp.path);
  const expectBase = gp.path.reduce((s, c) => s + (gg.golden.includes(c) ? GOLDEN_POINTS : 10), 0);
  check('golden fresh letter scores 20', rg.ok === true && gg.score === expectBase, `score ${gg.score} expected ${expectBase}`);
  check('golden letter refunds +1 ink each', gg.lastGold === goldFresh && gg.ink === inkG - gp.path.length + rg.refund, `ink ${gg.ink} gold ${gg.lastGold}`);
  check('golden word still paints its cells', gp.path.every((c) => gg.painted[c]));
  check('golden feedback names the gold', gg.feedback.includes('GOLDEN'), gg.feedback);
}

// previewTrace: fresh count, ink cost and refund before submitting
const gPrev = createGame(7);
const pPrev = gPrev.planted[0];
const pv = previewTrace(gPrev, pPrev.path);
check('previewTrace counts fresh letters and ink cost', pv.fresh === pPrev.path.length && pv.cost === pPrev.path.length, JSON.stringify(pv));
check('previewTrace refund matches submit refund', (() => {
  const r = submitPath(gPrev, pPrev.path);
  return r.ok && r.refund === pv.refund;
})());

// The Inkwell meter: fills 1 per fresh letter, overflows +5 ink at 10
const gWell = createGame(11);
gWell.well = 9;
const pWell = findWordOnBoard(gWell);
let wellFired = false;
if (pWell) {
  const freshW = pWell.filter((c) => !gWell.painted[c]).length;
  const inkW = gWell.ink;
  const rW = submitPath(gWell, pWell);
  wellFired = rW.ok && rW.wellBonus === 5 && gWell.well === 9 + freshW - 10;
  check('well overflows +5 ink at 10', wellFired, `well ${gWell.well} bonus ${rW.wellBonus}`);
  check('well overflow is capped by MAX_INK 40', gWell.ink <= 40 && gWell.ink === Math.min(40, inkW - freshW + rW.refund + 5), `ink ${gWell.ink}`);
  check('well overflow feedback says so', gWell.feedback.includes('WELL OVERFLOWS +5 INK'), gWell.feedback);
} else {
  check('well overflow case has a word to play', false);
}
// The well also fills by playing: autopilot eventually overflows it in a real game
const gWell2 = createGame(7);
let overflowed = false;
for (let i = 0; i < 40 && gWell2.phase === PHASE_PLAY; i += 1) {
  const p = findWordOnBoard(gWell2);
  if (!p) break;
  const r = submitPath(gWell2, p);
  if (r.ok && r.wellBonus === 5) { overflowed = true; break; }
  if (gWell2.phase !== PHASE_PLAY) break;
}
check('autopilot play overflows the well within 40 steps', overflowed);

// Shuffle keeps golden cells golden: gold indices and their letters never move
const gGold = createGame(3);
const goldBefore = gGold.golden.slice();
const goldLetters = goldBefore.map((c) => gGold.letters[c]);
const pGold = findWordOnBoard(gGold);
submitPath(gGold, pGold);
shuffleBoard(gGold);
check('shuffle keeps the same golden cells', JSON.stringify(gGold.golden) === JSON.stringify(goldBefore));
check('shuffle keeps golden letters in place', goldBefore.every((c, i) => gGold.letters[c] === goldLetters[i]));

// Soft-lock guard: a game that runs down to one unpainted letter with 1 ink and no
// word through it ends as a loss instead of leaving the player with no legal move.
const gStuck = createGame(7);
let stuckSteps = 0;
while (gStuck.phase === PHASE_PLAY && stuckSteps < 300) {
  autopilotStep(gStuck);
  stuckSteps += 1;
  if (gStuck.phase === 'board-clear') nextBoard(gStuck);
}
check('soft-locked game ends instead of stalling', gStuck.phase === PHASE_OVER, `phase ${gStuck.phase} after ${stuckSteps} steps`);
check('soft-lock loss names the missing shuffle ink', gStuck.won === false && /not enough to shuffle/i.test(gStuck.feedback), gStuck.feedback);

// Full game by autopilot: reaches an end (win or out of ink) without crashing. The gold
// and well refunds make the ink economy generous, so the autopilot plays far more words
// than in v1 — give it a 2000-step cap (the pruned search keeps this fast).
const g4 = createGame(7);
let steps = 0;
while (g4.phase === PHASE_PLAY && steps < 2000) {
  autopilotStep(g4);
  steps += 1;
  if (g4.phase === 'board-clear') nextBoard(g4);
}
check('autopilot finishes a game (win or lose)', g4.phase === PHASE_OVER, `phase ${g4.phase} after ${steps} steps`);
console.log(`  end state: won=${g4.won} totalScore=${g4.totalScore} words=${g4.wordsPlayed} misses=${g4.misses} steps=${steps}`);

// A board can be won: force-paint via autopilot on an easy seed, or check win path directly
let wonOnce = false;
for (const seed of [7, 11, 3, 21, 42, 99, 5, 13]) {
  const gg = createGame(seed);
  let s = 0;
  while (gg.phase === PHASE_PLAY && s < 200) {
    autopilotStep(gg);
    s += 1;
  }
  if (gg.phase === 'board-clear' || (gg.phase === PHASE_OVER && gg.won)) { wonOnce = true; break; }
  if (gg.phase === PHASE_OVER) break;
}
check('autopilot clears at least one board on some seed', wonOnce);

// Losing: spending the last ink on a 3-letter word (no refund) ends the game
const g5 = createGame(7);
const p5 = findWordOnBoard(g5, 3);
if (p5) {
  const fresh5 = p5.filter((c) => !g5.painted[c]).length;
  g5.ink = fresh5;
  const r5 = submitPath(g5, p5);
  check('spending the last ink ends the game when letters remain', r5.ok === true && g5.phase === PHASE_OVER && g5.won === false, `phase ${g5.phase}`);
} else {
  console.log('SKIP last-ink case: no 3-letter word found');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
