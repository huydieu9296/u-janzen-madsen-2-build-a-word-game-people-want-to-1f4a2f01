// Logic tests for INKWELL: run with `node test-game.mjs` from the entry root. Imports the
// same pure game module the browser runs; no DOM needed.
import { createGame, submitPath, shuffleBoard, nextBoard, findWordOnBoard, autopilotStep, checkPath, paintedCount, previewTrace, PHASE_PLAY, PHASE_OVER, restartGame } from './game/src/game.js';
import { BLOT_COUNT, BLOT_POINTS, GOLDEN_COUNT, GOLDEN_POINTS, TARGET_BONUS_INK, TARGET_BONUS_POINTS } from './game/src/config.js';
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

/** Target bonus owed when `word` is the board's target word, else 0. */
function targetPoints(game, word) {
  return game.target && word === game.target.word ? TARGET_BONUS_POINTS : 0;
}
function targetInk(game, word) {
  return game.target && word === game.target.word ? TARGET_BONUS_INK : 0;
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
check('board plants 2 ink blot cells', g.blots.length === BLOT_COUNT, `got ${g.blots.length}`);
check('blot cells are distinct board cells', new Set(g.blots).size === g.blots.length && g.blots.every((c) => c >= 0 && c < 25));
check('blot cells are never on a golden cell', g.blots.every((c) => !g.golden.includes(c)));
check('blot cells are never on a planted-word path start', g.blots.every((c) => !g.planted.some((p) => p.path[0] === c)));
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
const pv0 = previewTrace(g, planted.path);
const res = submitPath(g, planted.path);
check('planted word accepted', res.ok === true, res.message);
check('planted letters painted', planted.path.every((c) => g.painted[c]));
check('ink charged 1 per fresh letter (+1 per blot, -3 back for a target word)', g.ink === inkBefore - pv0.cost + res.refund + targetInk(g, planted.word), `ink ${g.ink} cost ${pv0.cost}`);
const expectedBase = planted.path.reduce((s, c) => s + (g.golden.includes(c) ? GOLDEN_POINTS : g.blots.includes(c) ? BLOT_POINTS : 10), 0);
check('score is 10 per fresh letter x combo 1 (20 for gold, 25 for blot, +50 for a target word)', g.score === expectedBase + targetPoints(g, planted.word), `score ${g.score} expected ${expectedBase}`);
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
  const blotFreshG = gp.path.filter((c) => gg.blots.includes(c) && !gg.painted[c]).length;
  const inkG = gg.ink;
  const rg = submitPath(gg, gp.path);
  const expectBase = gp.path.reduce((s, c) => s + (gg.golden.includes(c) ? GOLDEN_POINTS : gg.blots.includes(c) ? BLOT_POINTS : 10), 0);
  check('golden fresh letter scores 20', rg.ok === true && gg.score === expectBase + targetPoints(gg, gp.word), `score ${gg.score} expected ${expectBase}`);
  check('golden letter refunds +1 ink each', gg.lastGold === goldFresh && gg.ink === inkG - (gp.path.length + blotFreshG) + rg.refund + targetInk(gg, gp.word), `ink ${gg.ink} gold ${gg.lastGold}`);
  check('golden word still paints its cells', gp.path.every((c) => gg.painted[c]));
  check('golden feedback names the gold', gg.feedback.includes('GOLDEN'), gg.feedback);
}

// Ink blots: a word through a blot cell scores 25 for it, costs 2 ink and fills the well by 2
let blotCase = null;
for (const seed of [7, 11, 3, 21, 42, 99, 5, 13, 17, 23]) {
  const gb = createGame(seed);
  const hit = gb.planted.find((p) => p.path.some((c) => gb.blots.includes(c)));
  if (hit) { blotCase = { game: gb, planted: hit, seed }; break; }
}
check('some seed plants a word through an ink blot cell', blotCase !== null);
if (blotCase) {
  const { game: gb, planted: bp } = blotCase;
  const blotFresh = bp.path.filter((c) => gb.blots.includes(c) && !gb.painted[c]).length;
  const inkB = gb.ink;
  const rb = submitPath(gb, bp.path);
  const expectBaseB = bp.path.reduce((s, c) => s + (gb.golden.includes(c) ? GOLDEN_POINTS : gb.blots.includes(c) ? BLOT_POINTS : 10), 0);
  check('blot fresh letter scores 25', rb.ok === true && gb.score === expectBaseB + targetPoints(gb, bp.word), `score ${gb.score} expected ${expectBaseB}`);
  check('blot letter costs 2 ink', gb.lastBlot === blotFresh && gb.ink === inkB - (bp.path.length + blotFresh) + rb.refund + targetInk(gb, bp.word), `ink ${gb.ink} blot ${gb.lastBlot}`);
  check('blot word still paints its cells', bp.path.every((c) => gb.painted[c]));
  check('blot feedback names the blot', gb.feedback.includes('BLOT'), gb.feedback);
  check('blots painted counter counts the blot', gb.blotsPainted === blotFresh, `blotsPainted ${gb.blotsPainted}`);
  // The same blot word on a fresh game with the well at 8: a blot fills the well by 2
  const gbWell = createGame(blotCase.seed);
  gbWell.well = 8;
  const blotFreshW = bp.path.filter((c) => gbWell.blots.includes(c)).length;
  const inkBW = gbWell.ink;
  const rbW = submitPath(gbWell, bp.path);
  const wellTotal = 8 + bp.path.length + blotFreshW;
  check('blot fills the well by 2 (overflow at 10)', rbW.ok === true && rbW.wellBonus === 5 && gbWell.well === wellTotal - 10, `well ${gbWell.well} bonus ${rbW.wellBonus} total ${wellTotal}`);
  check('blot well overflow ink math', gbWell.ink === Math.min(40, inkBW - (bp.path.length + blotFreshW) + rbW.refund + 5 + targetInk(gbWell, bp.word)), `ink ${gbWell.ink}`);
}

// previewTrace: fresh count, ink cost and refund before submitting
const gPrev = createGame(7);
const pPrev = gPrev.planted[0];
const pv = previewTrace(gPrev, pPrev.path);
check('previewTrace counts fresh letters and ink cost', pv.fresh === pPrev.path.length && pv.cost === pPrev.path.length + pv.blotFresh, JSON.stringify(pv));
check('previewTrace counts blot well fill', pv.wellAfter === gPrev.well + pv.fresh + pv.blotFresh, JSON.stringify(pv));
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
  const wordW = pathWord(gWell.letters, pWell);
  const freshW = pWell.filter((c) => !gWell.painted[c]).length;
  const blotW = pWell.filter((c) => !gWell.painted[c] && gWell.blots.includes(c)).length;
  const inkW = gWell.ink;
  const rW = submitPath(gWell, pWell);
  wellFired = rW.ok && rW.wellBonus === 5 && gWell.well === 9 + freshW + blotW - 10;
  check('well overflows +5 ink at 10', wellFired, `well ${gWell.well} bonus ${rW.wellBonus}`);
  check('well overflow is capped by MAX_INK 40', gWell.ink <= 40 && gWell.ink === Math.min(40, inkW - (freshW + blotW) + rW.refund + 5 + targetInk(gWell, wordW)), `ink ${gWell.ink}`);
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
const blotBefore = gGold.blots.slice();
const pGold = findWordOnBoard(gGold);
submitPath(gGold, pGold);
shuffleBoard(gGold);
check('shuffle keeps the same golden cells', JSON.stringify(gGold.golden) === JSON.stringify(goldBefore));
check('shuffle keeps golden letters in place', goldBefore.every((c, i) => gGold.letters[c] === goldLetters[i]));
check('shuffle keeps the same blot cells (blots are positional)', JSON.stringify(gGold.blots) === JSON.stringify(blotBefore));

// Target word: one planted word per board, worth +50 points and +3 ink
const gT = createGame(7);
check('board plants a target word from the planted words', gT.target !== null && gT.planted.some((p) => p.word === gT.target.word), JSON.stringify(gT.target));
check('target word is the longest planted word', gT.target !== null && gT.target.word.length === Math.max(...gT.planted.map((p) => p.word.length)), gT.target ? gT.target.word : 'none');
const targetEntry = gT.planted.find((p) => p.word === gT.target.word);
check('target word spells on its planted path', targetEntry !== undefined && pathWord(gT.letters, targetEntry.path) === gT.target.word);
if (targetEntry) {
  const gT2 = createGame(7);
  const inkT = gT2.ink;
  const pvT = previewTrace(gT2, targetEntry.path);
  check('previewTrace flags the target word', pvT.isTarget === true, JSON.stringify(pvT));
  const otherPath = gT2.planted.find((p) => p.word !== gT2.target.word);
  if (otherPath) {
    check('previewTrace does not flag a non-target word', previewTrace(gT2, otherPath.path).isTarget === false);
  }
  const baseT = targetEntry.path.reduce((s, c) => s + (gT2.golden.includes(c) ? GOLDEN_POINTS : gT2.blots.includes(c) ? BLOT_POINTS : 10), 0);
  const rT = submitPath(gT2, targetEntry.path);
  check('target word scores +50 on top of its own score', rT.ok === true && rT.target === true && gT2.score === baseT + TARGET_BONUS_POINTS, `score ${gT2.score} base ${baseT}`);
  check('target word refunds +3 ink', gT2.ink === inkT - pvT.cost + rT.refund + TARGET_BONUS_INK, `ink ${gT2.ink}`);
  check('target word feedback names the target', gT2.feedback.includes('TARGET WORD'), gT2.feedback);
  check('targets found counts the hit', gT2.targetsFound === 1 && gT2.lastTarget === true, `targetsFound ${gT2.targetsFound}`);
  const rT2 = submitPath(gT2, targetEntry.path);
  check('target word counts only once (repeat is a miss)', rT2.ok === false && gT2.targetsFound === 1, rT2.message);
  restartGame(gT2);
  check('restart resets targets found', gT2.targetsFound === 0 && gT2.target !== null, `targetsFound ${gT2.targetsFound}`);
}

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

// The autopilot can win all three boards: the target bonus only helps the ink economy,
// so a seed that won in v3 still wins in v4 — a full win is the end screenshot's story.
let wonFull = false;
for (const seed of [95, 25, 49, 70, 81]) {
  const gg = createGame(seed);
  let s = 0;
  while (gg.phase !== PHASE_OVER && s < 900) {
    if (gg.phase === 'board-clear') { nextBoard(gg); continue; }
    if (!autopilotStep(gg)) break;
    s += 1;
  }
  if (gg.phase === PHASE_OVER && gg.won) { wonFull = true; console.log(`  full win on seed ${seed}: score=${gg.totalScore} words=${gg.wordsPlayed} targets=${gg.targetsFound}`); break; }
}
check('autopilot wins all three boards on some seed', wonFull);

// Losing: spending the last ink on a 3-letter word (no refund, no gold, no blot) ends the game
let lastInkCase = null;
for (const seed of [7, 11, 3, 21, 42, 99, 5, 13]) {
  const gg = createGame(seed);
  const p = findWordOnBoard(gg, 3);
  if (!p) continue;
  const goldIn = p.some((c) => gg.golden.includes(c));
  const blotIn = p.some((c) => gg.blots.includes(c));
  if (!goldIn && !blotIn) { lastInkCase = { game: gg, path: p }; break; }
}
if (lastInkCase) {
  const { game: g5, path: p5 } = lastInkCase;
  const fresh5 = p5.filter((c) => !g5.painted[c]).length;
  g5.ink = fresh5;
  const r5 = submitPath(g5, p5);
  check('spending the last ink ends the game when letters remain', r5.ok === true && g5.phase === PHASE_OVER && g5.won === false, `phase ${g5.phase}`);
} else {
  console.log('SKIP last-ink case: no plain 3-letter word found');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
