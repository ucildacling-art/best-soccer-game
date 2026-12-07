/**
 * Entry builder for STRIKER KILAT (Node 22, standard library only).
 * Copies static game/ and screenshots/ into MAKEFUN_OUTPUT_DIR (or /output)
 * and writes canonical dossier.json using vendor/makefun-game.ts.
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const ROOT_DIR = resolve(fileURLToPath(new URL('.', import.meta.url)));
const OUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const GATE_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: {
    max: 4,
    max_bytes: 262144,
  },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function validateEntryInputs(srcRoot: string): { gameSrc: string; shotsSrc: string } {
  const gameSrc = join(srcRoot, 'game');
  const indexHtml = join(gameSrc, 'index.html');
  const shotsSrc = join(srcRoot, 'screenshots');

  if (!existsSync(gameSrc)) {
    throw new Error(`Missing game directory at ${gameSrc}`);
  }
  if (!existsSync(indexHtml)) {
    throw new Error(`Missing game/index.html at ${indexHtml}`);
  }
  if (!existsSync(shotsSrc)) {
    throw new Error(`Missing screenshots directory at ${shotsSrc}`);
  }
  return { gameSrc, shotsSrc };
}

function prepareOutput(srcRoot: string, destRoot: string): void {
  const { gameSrc, shotsSrc } = validateEntryInputs(srcRoot);

  mkdirSync(destRoot, { recursive: true });
  rmSync(join(destRoot, 'game'), { recursive: true, force: true });
  rmSync(join(destRoot, 'screenshots'), { recursive: true, force: true });

  cpSync(gameSrc, join(destRoot, 'game'), { recursive: true });
  cpSync(shotsSrc, join(destRoot, 'screenshots'), { recursive: true });
}

function main(): void {
  prepareOutput(ROOT_DIR, OUT_DIR);
  try {
    const dossierBytes = buildDossier(OUT_DIR, GATE_CAPS);
    writeFileSync(join(OUT_DIR, 'dossier.json'), dossierBytes);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`Dossier rejected (${err.limit ?? 'validation'}): ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

main();
