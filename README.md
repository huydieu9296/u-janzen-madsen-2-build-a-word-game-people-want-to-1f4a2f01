# INKWELL — Paint the Board with Words

[![make.fun](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/huydieu9296/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/huydieu9296/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

INKWELL is an original word game: trace words on a 5×5 letter board, and every word
you spell paints its letters in ink. Ink is the resource — spend it to paint, earn it
back with long words, and run dry before the board is full and the game ends.

## How to play

- **Trace a word** — drag across touching letters (8 directions, one cell once per
  word), then press **Enter** or **Submit**. Words need 3+ letters and must be in the
  dictionary (~2,500 common English words, built into the game).
- **Words are ink** — each fresh letter you paint costs **1 ink**. You start board 1
  with 30 ink; boards 2 and 3 start with less ink and fewer vowels.
- **Long words pay you back** — a 4-letter word refunds **+2 ink**, 5 letters **+4**,
  6 or more **+6**. Short words bleed you dry; long words keep you alive.
- **Painted letters are cheap** — reuse a painted letter for free: fresh letters score
  **10 points**, painted ones **5**.
- **Golden letters** — each board hides **2 golden letters** (✦): a golden fresh letter
  scores **20 points** and refunds **+1 ink**. Hunt them — they are never on a planted
  word's starting cell.
- **Ink blots** — each board hides **2 ink blots** (💧): a fresh blot letter costs
  **2 ink** but scores **25 points** and fills the **Inkwell** by **2**. Route through
  them for big points — or around them when ink is low! Blots live on cells, not
  letters, so a shuffle never moves a blot. A painted blot letter is free like any
  painted letter (5 pts).
- **Target word** — each board hides one 🎯 **target word** (the longest hidden word,
  shown at the side with its first letter and length): spell it for **+50 points**
  and **+3 ink**. It is the one word per board worth hunting on purpose, not just
  painting the cheapest letters. The trace preview names it (🎯 TARGET!) before you
  commit, and the feedback line announces the hit.
- **The Inkwell** — every fresh letter you paint fills the well by **1** (2 for a blot
  letter). At **10** the well overflows for **+5 ink**. The well meter sits in the HUD
  next to the ink bar.
- **Trace preview** — while you trace, the word line shows the cost before you commit:
  fresh letters, ink cost, refund and any golden letters, ink blots, target word or
  well overflow.
- **Combos multiply** — valid words in a row score ×1, ×2, ×3… (capped at ×5). A miss
  ("Not a word", "Too short", "Already found") breaks the combo.
- **Win or lose** — paint all **25 letters** to clear a board (+100 bonus) and move to
  the next. Run out of ink first and the game ends. Clear all 3 boards to win.
- **Stuck?** Shuffle the unpainted letters for 3 ink. If no word is left to paint and
  you can't afford a shuffle, the game ends out of ink — it can never soft-lock.

## Controls

Mouse drag or click cells to trace · **Enter** submit · **Esc / Backspace** clear ·
**H** how to play · **N** new game. The How to Play screen lists every rule above,
and the side panel repeats the ink rules during play.

## Play

- **Run:** static files under `game/` — serve with `node serve.ts`, then open
  http://localhost:8080. No build step, no network request, no library.
- **Hand-in:** `main.ts` copies `game/` and `screenshots/` to `/output` and writes
  `/output/dossier.json` with the vendored make.fun library.
- **Screenshots:** four real renders of the game itself (title + how to play with all 8
  rules, mid-game with the target-word panel, money shot: a blot-letter trace with
  TARGET WORD feedback, end screen of a full win — all three boards painted, 3/3 targets
  found), taken by the maker in a browser at seed 95.
- **Tests:** `node test-game.mjs` plays the pure game logic in Node (dictionary, board,
  trace rules, ink, refunds, golden letters, ink blots, target word, Inkwell meter,
  soft-lock guard, shuffle, win and lose) — 77 checks. A live browser probe also plays
  the real loop (drag a word, submit, help, new game) with no console errors.

## Files

- `game/index.html` — page shell and all styling (flat colours, system font).
- `game/src/config.js` — tuning numbers, levels, palette, golden-letter, ink-blot,
  target-word and Inkwell constants.
- `game/src/words.js` — the dictionary (~2,500 common English words, 3–8 letters).
- `game/src/board.js` — board building (hidden words planted on winding paths, 2 golden
  cells and 2 ink blot cells per board, the longest planted word as the target word),
  adjacency and trace checks.
- `game/src/game.js` — the rules: ink, scoring, combos, golden letters, ink blots, the
  target word, the Inkwell meter, win/lose, autopilot.
- `game/src/render.js` — the DOM view: board, HUD, ink bar, Inkwell meter, target-word
  panel, trace preview, rules panel, overlays.
- `game/src/input.js` — mouse drag tracing (cell resolved by pointer coordinates, since
  pointer capture retargets events to the board) and keyboard controls.
- `game/src/shots.js` — the four screenshot scenes, played by the real rules.
- `game/src/main.js` — boot, screens, shot mode (`?shot=start|play|word|end&seed=N`).
