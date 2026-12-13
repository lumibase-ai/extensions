#!/usr/bin/env node
// Decides whether a run of the "Publish official extensions" workflow publishes or only
// does a dry run, and checks the tag against the official extensions.
//
//   node scripts/publish-mode.mjs <ref> <token-present>
//
// Prints `mode=publish|dry-run`, `version=<x.y.z>` and `reason=<text>` for $GITHUB_OUTPUT.
// It publishes only for a tag `official-v<version>` while the registry token secret exists,
// and only when every official extension is at exactly <version>.

import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { officialExtensions } from './pack-extensions.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const TAG = /^refs\/tags\/official-v(\d+\.\d+\.\d+)$/;

export function decide(ref, tokenPresent, root = ROOT) {
  const m = TAG.exec(ref ?? '');
  if (!m) {
    if (/^refs\/tags\//.test(ref ?? '')) throw new Error(`tag "${ref}" must look like official-v<major>.<minor>.<patch>`);
    return { mode: 'dry-run', version: '', reason: 'not a release tag' };
  }
  const version = m[1];
  const stale = officialExtensions(root).filter((e) => JSON.parse(readFileSync(join(root, e, 'lumibase-extension.json'), 'utf8')).version !== version);
  if (stale.length) throw new Error(`tag version ${version} does not match: ${stale.join(', ')}`);
  if (!tokenPresent) return { mode: 'dry-run', version, reason: 'registry token secret is not set' };
  return { mode: 'publish', version, reason: 'release tag and registry token present' };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const [ref, token] = process.argv.slice(2);
    for (const [k, v] of Object.entries(decide(ref, token === 'true'))) process.stdout.write(`${k}=${v}\n`);
  } catch (err) {
    process.stderr.write(`publish-mode: ${err.message}\n`);
    process.exitCode = 1;
  }
}
