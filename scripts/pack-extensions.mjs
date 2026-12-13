#!/usr/bin/env node
// Packs the official extensions into release artifacts.
//
//   node scripts/pack-extensions.mjs --out <dir> [--expect <n>] [<extension>...]
//
// Run `pnpm build` first. For each official extension (manifest "isOfficial": true) this
// writes `<out>/<dir>-<version>.tgz` holding `lumibase-extension.json` (with `entry`
// pointing at the bundle) and `index.js`, then `<out>/SHA256SUMS` over all the tarballs.
// Archives are reproducible: sorted entries, zeroed owners and mtimes, `gzip -n`.
// `--expect` fails when the number of official extensions differs (a guard against one
// silently dropping out of a release).

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');

export const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

/** Directory names of the extensions whose manifest says "isOfficial": true. */
export function officialExtensions(root = ROOT) {
  return readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(root, e.name, 'lumibase-extension.json')))
    .filter((e) => JSON.parse(readFileSync(join(root, e.name, 'lumibase-extension.json'), 'utf8')).isOfficial === true)
    .map((e) => e.name)
    .sort();
}

/** Pack one extension into `outDir`; returns { extension, version, file, sha256 }. */
export function packExtension(extension, outDir, root = ROOT) {
  const dir = join(root, extension);
  const manifest = JSON.parse(readFileSync(join(dir, 'lumibase-extension.json'), 'utf8'));
  const bundle = join(dir, 'dist', 'index.js');
  if (!existsSync(bundle)) throw new Error(`${extension}: ${bundle} is missing; run "pnpm build" first`);

  const stage = mkdtempSync(join(tmpdir(), 'pack-'));
  try {
    writeFileSync(join(stage, 'lumibase-extension.json'), JSON.stringify({ ...manifest, entry: './index.js' }, null, 2) + '\n');
    copyFileSync(bundle, join(stage, 'index.js'));
    mkdirSync(outDir, { recursive: true });
    const file = join(outDir, `${extension}-${manifest.version}.tgz`);
    execFileSync('tar', [
      '--sort=name', '--mtime=@0', '--owner=0', '--group=0', '--numeric-owner',
      '--use-compress-program=gzip -n', '-cf', file, '-C', stage, 'index.js', 'lumibase-extension.json',
    ]);
    return { extension, version: manifest.version, file, sha256: sha256(file) };
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

/** Pack all (or the named) official extensions and write SHA256SUMS. */
export function packAll({ outDir, root = ROOT, only = [], expect } = {}) {
  const official = officialExtensions(root);
  if (expect !== undefined && official.length !== expect) {
    throw new Error(`expected ${expect} official extensions, found ${official.length}: ${official.join(', ')}`);
  }
  for (const name of only) if (!official.includes(name)) throw new Error(`"${name}" is not an official extension`);
  const results = (only.length ? only : official).map((e) => packExtension(e, outDir, root));
  const sums = results.map((r) => `${r.sha256}  ${r.file.slice(outDir.length + 1)}\n`).join('');
  writeFileSync(join(outDir, 'SHA256SUMS'), sums);
  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const args = process.argv.slice(2);
    let outDir;
    let expect;
    const only = [];
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--out') outDir = resolve(args[++i]);
      else if (args[i] === '--expect') expect = Number(args[++i]);
      else only.push(args[i]);
    }
    if (!outDir) throw new Error('usage: pack-extensions.mjs --out <dir> [--expect <n>] [<extension>...]');
    for (const r of packAll({ outDir, only, expect })) process.stdout.write(`${r.sha256}  ${r.extension}@${r.version}\n`);
  } catch (err) {
    process.stderr.write(`pack-extensions: ${err.message}\n`);
    process.exitCode = 1;
  }
}
