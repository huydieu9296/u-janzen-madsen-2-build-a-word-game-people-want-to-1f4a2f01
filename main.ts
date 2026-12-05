// INKWELL — the hand-in. Run by the grader (and by hand) to hand the game
// in: copy the playable game and its screenshots into the hand-in folder,
// then write dossier.json there with the house dossier library. The grader
// runs this file with /output as the destination; anywhere else, the
// MAKEFUN_OUTPUT_DIR variable stands in for /output. Node 22, standard
// library only — no build step, no install, no network.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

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
 * Empty the hand-in folder, copy the game and its screenshots in, then
 * write the dossier the library builds from them. The copy and the build
 * are both deterministic, so running this twice writes identical bytes.
 */
function handIn() {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  const dossier = buildDossier(outDir, dossierCaps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`handed in ${outDir}: dossier.json is ${dossier.length} bytes`);
}

handIn();
