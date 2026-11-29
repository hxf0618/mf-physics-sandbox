// Tumbleworks (mf-physics-sandbox) entrypoint, Node 22, standard library
// only. The game is this directory's game/ folder: plain static files a
// desktop browser loads offline (game/index.html and its scripts, no library
// and no network request). This program hands it in: it copies game/ and
// screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse, so a local run reports them
// here instead of failing the grade.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(reportRefusals(out, caps, err));
    process.exitCode = 1;
  } else {
    throw err;
  }
}

// ---- refusal report ---------------------------------------------------------
// buildDossier stops at its first refusal; this walks the same trees and
// lists every cap or rule the hand-in breaks, so one run shows them all.

function reportRefusals(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');

  // game/: plain files and directories only, within the caps.
  const gameDir = join(dir, 'game');
  const entries: { rel: string; bytes: number; isDir: boolean }[] = [];
  const walk = (path: string, rel: string): void => {
    let items;
    try {
      items = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: game/${rel} cannot be read`);
      return;
    }
    for (const item of items) {
      const childRel = rel === '' ? item.name : `${rel}/${item.name}`;
      const childPath = join(path, item.name);
      const stat = lstatSync(childPath);
      if (stat.isDirectory()) {
        entries.push({ rel: childRel, bytes: 0, isDir: true });
        walk(childPath, childRel);
      } else if (stat.isFile()) {
        entries.push({ rel: childRel, bytes: stat.size, isDir: false });
      } else {
        found.push(`dossier: game/${childRel} is a symbolic link or special file`);
      }
      if (Buffer.byteLength(childRel) > (caps.game_path_max_bytes ?? 1000)) {
        found.push(`dossier cap: game/${childRel} is a path of ${fmt(Buffer.byteLength(childRel))} bytes (max ${fmt(caps.game_path_max_bytes ?? 1000)})`);
      }
    }
  };
  if (!existsSync(gameDir)) {
    found.push('dossier: game/ is missing or not a directory');
  } else {
    walk(gameDir, '');
    if (entries.length > (caps.game_max_files ?? 993)) {
      found.push(`dossier cap: game/ has ${fmt(entries.length)} files and directories (max ${fmt(caps.game_max_files ?? 993)})`);
    }
    const total = entries.reduce((sum, e) => sum + e.bytes, 0);
    if (total > (caps.game_max_bytes ?? 50331648)) {
      found.push(`dossier cap: game/'s files come to ${fmt(total)} bytes (max ${fmt(caps.game_max_bytes ?? 50331648)})`);
    }
    const index = entries.find((e) => e.rel === 'index.html' && !e.isDir);
    if (!index) found.push('dossier: game/index.html is missing');
    else if (index.bytes > 1048576) found.push(`dossier cap: game/index.html is ${fmt(index.bytes)} bytes (max 1,048,576)`);
  }

  // screenshots/: 1 to 4 PNG or JPEG files, each within its cap.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = caps.screenshots?.max ?? 4;
  const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const names = readdirSync(shotsDir)
      .filter((name) => !name.startsWith('.') && lstatSync(join(shotsDir, name)).isFile())
      .sort();
    if (names.length === 0) found.push('dossier: screenshots/ holds no image');
    if (names.length > maxShots) found.push(`dossier cap: screenshots/ has ${fmt(names.length)} files (max ${fmt(maxShots)})`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of names) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const path = join(shotsDir, name);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
      const head = readFileSync(path).subarray(0, 8);
      if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }

  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
