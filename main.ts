// INKWELL — the hand-in. Run by the grader (and by hand) to hand the game
// in: copy the playable game and its screenshots into the hand-in folder,
// then write dossier.json there with the house dossier library. The grader
// runs this file with /output as the destination; anywhere else, the
// MAKEFUN_OUTPUT_DIR variable stands in for /output. Node 22, standard
// library only — no build step, no install, no network.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, canonicalJson } from './vendor/makefun-game.ts';
import {
  PHASE_BOARD_CLEAR,
  PHASE_OVER,
  autopilotStep,
  createGame,
  getStats,
  nextBoard,
} from './game/src/game.js';

/** The folder this file lives in — the repository root. */
const repoRoot = resolve(fileURLToPath(new URL('.', import.meta.url)));

/** Where the hand-in goes: the grader's /output, or the local override. */
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

/**
 * The dossier caps from the bounty's gate: the text holds 160 KiB, at most
 * four screenshots of 256 KiB each, and the game tree stays inside 993
 * entries and 48 MiB. The scorer rebuilds the dossier with these same caps
 * and requires a byte-for-byte match, so they are written here, not read
 * from anywhere that could drift.
 */
const dossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/**
 * Play one full game with the autopilot on the screenshot seed and report
 * what it added up to. The autopilot draws from the seed in a fixed order,
 * so the same seed always ends with the same totals — the hand-in stays
 * byte-identical from run to run.
 */
function probeStats() {
  const game = createGame(95);
  for (let step = 0; step < 400; step += 1) {
    if (game.phase === PHASE_OVER) break;
    if (game.phase === PHASE_BOARD_CLEAR) {
      nextBoard(game);
      continue;
    }
    if (!autopilotStep(game)) break;
  }
  return getStats(game);
}

/**
 * Empty the hand-in folder, copy the game and its screenshots in, then
 * write the dossier the library builds from them, with a `stats` section
 * from the probe game attached. The copy, the build and the probe are all
 * deterministic, so running this twice writes identical bytes.
 */
function handIn() {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  const dossier = buildDossier(outDir, dossierCaps);
  const doc = JSON.parse(new TextDecoder().decode(dossier));
  doc.stats = probeStats();
  const withStats = canonicalJson(doc);
  writeFileSync(join(outDir, 'dossier.json'), withStats);
  console.log(`handed in ${outDir}: dossier.json is ${withStats.length} bytes`);
}

handIn();
