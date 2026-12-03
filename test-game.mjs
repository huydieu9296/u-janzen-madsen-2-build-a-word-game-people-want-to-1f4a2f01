// Logic tests for INKWELL: run with `node test-game.mjs` from the entry root. Imports the
// same pure game module the browser runs; no DOM needed.
import { createGame, submitPath, shuffleBoard, nextBoard, findWordOnBoard, autopilotStep, checkPath, paintedCount, PHASE_PLAY, PHASE_OVER } from './game/src/game.js';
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
check('board plants 3 words', g.planted.length === 3, `got ${g.planted.length}`);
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
check('score is 10 per fresh letter x combo 1', g.score === planted.path.length * 10, `score ${g.score}`);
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

// Full game by autopilot: reaches an end (win or out of ink) without crashing
const g4 = createGame(7);
let steps = 0;
while (g4.phase === PHASE_PLAY && steps < 500) {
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
