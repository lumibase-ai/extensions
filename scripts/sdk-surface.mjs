#!/usr/bin/env node
// Lists the `@lumibase/extension-sdk` symbols each extension imports and fails on imports
// that would make an SDK major upgrade harder: deep imports (`@lumibase/extension-sdk/...`)
// and namespace or default imports, which hide which symbols are used.
//
//   node scripts/sdk-surface.mjs [--json]
//
// The printed surface is the checklist for a migration (see docs/sdk-migration.md).

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const SDK = '@lumibase/extension-sdk';
const IMPORT = /import\s+(type\s+)?([^'"]*?)\s*from\s*['"](@lumibase\/extension-sdk[^'"]*)['"]/g;

/** Source files (.ts/.tsx, tests included) under `dir/src`. */
function sources(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name));
      else if (/\.tsx?$/.test(e.name)) out.push(join(d, e.name));
    }
  };
  if (existsSync(join(dir, 'src'))) walk(join(dir, 'src'));
  return out;
}

/** Parse the SDK imports of one source text: { names: [{name, type}], problems: [] }. */
export function parseImports(text) {
  const names = [];
  const problems = [];
  for (const m of text.matchAll(IMPORT)) {
    const [, typeOnly, clause, from] = m;
    if (from !== SDK) { problems.push(`deep import "${from}"`); continue; }
    const braces = /\{([^}]*)\}/.exec(clause);
    if (!braces || clause.replace(braces[0], '').replace(/,/g, '').trim() !== '') {
      problems.push(`namespace or default import "${clause.trim()}"`);
      continue;
    }
    for (const part of braces[1].split(',').map((s) => s.trim()).filter(Boolean)) {
      const isType = Boolean(typeOnly) || part.startsWith('type ');
      names.push({ name: part.replace(/^type\s+/, '').split(/\s+as\s+/)[0], type: isType });
    }
  }
  return { names, problems };
}

/** Surface of every extension directory: { [dir]: { symbols: string[], problems: string[] } }. */
export function surface(root = ROOT) {
  const result = {};
  for (const e of readdirSync(root, { withFileTypes: true })) {
    if (!e.isDirectory() || !existsSync(join(root, e.name, 'lumibase-extension.json'))) continue;
    const symbols = new Set();
    const problems = [];
    for (const file of sources(join(root, e.name))) {
      const r = parseImports(readFileSync(file, 'utf8'));
      r.names.forEach((n) => symbols.add(n.type ? `type ${n.name}` : n.name));
      r.problems.forEach((p) => problems.push(`${file.slice(root.length + 1)}: ${p}`));
    }
    result[e.name] = { symbols: [...symbols].sort(), problems };
  }
  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = surface();
  if (process.argv.includes('--json')) process.stdout.write(JSON.stringify(s, null, 2) + '\n');
  else for (const [dir, { symbols }] of Object.entries(s)) process.stdout.write(`${dir}: ${symbols.join(', ') || '(none)'}\n`);
  const problems = Object.values(s).flatMap((v) => v.problems);
  for (const p of problems) process.stderr.write(`sdk-surface: ${p}\n`);
  if (problems.length) process.exitCode = 1;
}
