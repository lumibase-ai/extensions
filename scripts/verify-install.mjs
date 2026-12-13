#!/usr/bin/env node
// Auto-install verification: installs the packed artifacts into a fresh fixture and
// checks every extension loads.
//
//   node scripts/verify-install.mjs <packDir> [--expect <n>]
//
// For each tarball listed in <packDir>/SHA256SUMS this (1) checks the checksum, (2) extracts
// it into `<fixture>/extensions/<name>/` of a new temporary directory, (3) validates the
// manifest, (4) imports the bundle the way a host would and checks its default export has the
// shape of the declared extension type. `react` is resolved from the fixture's node_modules,
// as the bundles keep it external (peer dependency).

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha256 } from './pack-extensions.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const isFn = (v) => typeof v === 'function';
const isComponent = (v) => isFn(v) || (v !== null && typeof v === 'object' && '$$typeof' in v);
const isStr = (v) => typeof v === 'string' && v !== '';

const SHAPES = {
  hook: (d) => isStr(d.on) && isFn(d.handler),
  endpoint: (d) => isFn(d.handler),
  interface: (d) => isStr(d.id) && isComponent(d.component),
  display: (d) => isStr(d.id) && isComponent(d.component),
  panel: (d) => isStr(d.id) && isComponent(d.component),
  module: (d) => isStr(d.id) && isComponent(d.component),
  layout: (d) => isStr(d.id) && isComponent(d.component),
};

/**
 * Where `react` lives for the fixture: next to any extension of this repo. Undefined when
 * dependencies are not installed; a bundle that imports react then fails to load and is
 * reported per artifact, while bundles that do not need it (hooks, endpoints) still verify.
 */
function reactDirs(root) {
  const req = createRequire(join(root, 'lumibase-pageview-counter', 'package.json'));
  try {
    const react = dirname(req.resolve('react/package.json'));
    const reactDom = dirname(req.resolve('react-dom/package.json'));
    return { react, reactDom };
  } catch (err) {
    if (err.code === 'MODULE_NOT_FOUND') return undefined;
    throw err;
  }
}

/**
 * Install and load every artifact in `packDir`. Returns one { name, type, ok, error? } per
 * artifact; never throws for a bad artifact (the caller decides), only for a bad pack dir.
 */
export async function verifyInstall(packDir, { root = ROOT, expect } = {}) {
  const sumsPath = join(packDir, 'SHA256SUMS');
  if (!existsSync(sumsPath)) throw new Error(`${sumsPath} is missing`);
  const entries = readFileSync(sumsPath, 'utf8').split('\n').filter(Boolean).map((line) => {
    const m = /^([0-9a-f]{64}) {2}(\S+\.tgz)$/.exec(line);
    if (!m) throw new Error(`malformed SHA256SUMS line: ${line}`);
    return { digest: m[1], file: m[2] };
  });
  if (expect !== undefined && entries.length !== expect) throw new Error(`expected ${expect} artifacts, found ${entries.length}`);

  const fixture = mkdtempSync(join(tmpdir(), 'lumibase-fixture-'));
  try {
    const peers = reactDirs(root);
    mkdirSync(join(fixture, 'node_modules'), { recursive: true });
    if (peers) {
      symlinkSync(peers.react, join(fixture, 'node_modules', 'react'), 'dir');
      symlinkSync(peers.reactDom, join(fixture, 'node_modules', 'react-dom'), 'dir');
    }

    const results = [];
    for (const { digest, file } of entries) {
      const name = file.replace(/-\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\.tgz$/, '');
      const result = { name, type: undefined, ok: false };
      results.push(result);
      try {
        const tgz = join(packDir, file);
        if (sha256(tgz) !== digest) throw new Error('checksum mismatch');
        const target = join(fixture, 'extensions', name);
        mkdirSync(target, { recursive: true });
        execFileSync('tar', ['-xzf', tgz, '-C', target]);

        const manifest = JSON.parse(readFileSync(join(target, 'lumibase-extension.json'), 'utf8'));
        result.type = manifest.type;
        if (manifest.isOfficial !== true) throw new Error('manifest is not marked isOfficial');
        const entry = join(target, manifest.entry ?? '');
        if (!existsSync(entry)) throw new Error(`entry ${manifest.entry} is not in the archive`);
        const shape = SHAPES[manifest.type];
        if (!shape) throw new Error(`unknown extension type "${manifest.type}"`);

        const mod = await import(pathToFileURL(entry).href);
        const def = mod.default;
        if (def === null || typeof def !== 'object') throw new Error('default export is not an extension definition');
        if (!shape(def)) throw new Error(`default export does not look like a ${manifest.type} extension`);
        result.ok = true;
      } catch (err) {
        result.error = err.message;
      }
    }
    return results;
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const args = process.argv.slice(2);
    const packDir = args[0] && !args[0].startsWith('--') ? resolve(args[0]) : undefined;
    if (!packDir) throw new Error('usage: verify-install.mjs <packDir> [--expect <n>]');
    const i = args.indexOf('--expect');
    const results = await verifyInstall(packDir, { expect: i >= 0 ? Number(args[i + 1]) : undefined });
    for (const r of results) process.stdout.write(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name} (${r.type ?? '?'})${r.error ? `: ${r.error}` : ''}\n`);
    if (results.some((r) => !r.ok)) process.exitCode = 1;
  } catch (err) {
    process.stderr.write(`verify-install: ${err.message}\n`);
    process.exitCode = 1;
  }
}
