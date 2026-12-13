#!/usr/bin/env node
// Checks every extension directory in this repository:
//   - lumibase-extension.json exists and matches the published SDK's
//     `ExtensionManifest` contract (types mirrored below);
//   - the manifest's entry file exists (it is a SOURCE path such as ./src/index.tsx:
//     the core's extension discovery resolves `entry` against the extension folder
//     and bundles it itself, so it must not point at dist/) and its version matches package.json;
//   - the optional "pricing" block is well-formed (scripts/pricing.mjs);
//   - README.md exists and starts with a heading;
//   - package.json depends on the published SDK (no `workspace:` protocol)
//     and defines the typecheck / build / test scripts CI runs.
//
// Usage: node scripts/check-extensions.mjs [extension-dir ...]
// With no arguments every top-level directory containing a package.json is checked.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { validatePricing } from './pricing.mjs';

const ROOT = resolve(import.meta.dirname, '..');

// Mirrors `ExtensionType` and the manifest `config[].type` union in
// @lumibase/extension-sdk (dist/index.d.ts). Update both when the SDK changes.
const EXTENSION_TYPES = new Set([
  'hook',
  'endpoint',
  'operation',
  'interface',
  'display',
  'layout',
  'panel',
  'module',
]);
const CONFIG_TYPES = new Set(['string', 'integer', 'boolean', 'json']);
const REQUIRED_SCRIPTS = ['typecheck', 'build', 'test'];
const SDK = '@lumibase/extension-sdk';
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const NAME = /^[a-z0-9][a-z0-9-]*$/;

function listExtensionDirs() {
  return readdirSync(ROOT)
    .filter((d) => !d.startsWith('.') && d !== 'node_modules' && d !== 'scripts')
    .filter((d) => statSync(join(ROOT, d)).isDirectory())
    .filter((d) => existsSync(join(ROOT, d, 'package.json')))
    .sort();
}

function readJson(path, errors) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    errors.push(`${path.replace(ROOT + '/', '')}: ${err.code === 'ENOENT' ? 'missing' : `invalid JSON (${err.message})`}`);
    return null;
  }
}

function checkConfigDefault(entry, where, errors) {
  if (!('default' in entry)) return;
  const v = entry.default;
  const ok =
    entry.type === 'string' ? typeof v === 'string'
    : entry.type === 'integer' ? Number.isInteger(v)
    : entry.type === 'boolean' ? typeof v === 'boolean'
    : true; // json accepts any value
  if (!ok) errors.push(`${where}: default ${JSON.stringify(v)} is not a valid ${entry.type}`);
}

export function checkExtension(dir) {
  const errors = [];
  const abs = join(ROOT, dir);
  const m = readJson(join(abs, 'lumibase-extension.json'), errors);
  const pkg = readJson(join(abs, 'package.json'), errors);

  if (m) {
    const at = `${dir}/lumibase-extension.json`;
    if (typeof m.name !== 'string' || !NAME.test(m.name)) errors.push(`${at}: "name" must be a lowercase kebab-case string`);
    if (typeof m.version !== 'string' || !SEMVER.test(m.version)) errors.push(`${at}: "version" must be semver`);
    if (!EXTENSION_TYPES.has(m.type)) errors.push(`${at}: "type" ${JSON.stringify(m.type)} is not one of ${[...EXTENSION_TYPES].join(', ')}`);
    if (typeof m.entry !== 'string') errors.push(`${at}: "entry" must be a string`);
    else if (!existsSync(join(abs, m.entry))) errors.push(`${at}: entry ${m.entry} does not exist`);
    if (!Array.isArray(m.capabilities) || !m.capabilities.every((c) => typeof c === 'string'))
      errors.push(`${at}: "capabilities" must be an array of strings`);
    if (m.config !== undefined) {
      if (!Array.isArray(m.config)) errors.push(`${at}: "config" must be an array`);
      else {
        const seen = new Set();
        m.config.forEach((entry, i) => {
          const where = `${at}: config[${i}]`;
          if (typeof entry?.key !== 'string' || entry.key === '') errors.push(`${where}: "key" must be a non-empty string`);
          else if (seen.has(entry.key)) errors.push(`${where}: duplicate key "${entry.key}"`);
          else seen.add(entry.key);
          if (!CONFIG_TYPES.has(entry?.type)) errors.push(`${where}: "type" ${JSON.stringify(entry?.type)} is not one of ${[...CONFIG_TYPES].join(', ')}`);
          else checkConfigDefault(entry, where, errors);
        });
      }
    }
    if (m.pricing !== undefined) errors.push(...validatePricing(m.pricing, at, m.name));
    for (const flag of ['autoInstall', 'enabledByDefault']) {
      if (m[flag] !== undefined && typeof m[flag] !== 'boolean') errors.push(`${at}: "${flag}" must be a boolean`);
    }
    if (pkg && m.version !== pkg.version) errors.push(`${at}: version ${m.version} differs from package.json ${pkg.version}`);
  }

  if (pkg) {
    const at = `${dir}/package.json`;
    for (const s of REQUIRED_SCRIPTS) if (!pkg.scripts?.[s]) errors.push(`${at}: missing "${s}" script`);
    const sdk = pkg.dependencies?.[SDK] ?? pkg.devDependencies?.[SDK] ?? pkg.peerDependencies?.[SDK];
    if (sdk === undefined) errors.push(`${at}: must depend on ${SDK}`);
    else if (String(sdk).startsWith('workspace:')) errors.push(`${at}: ${SDK} must come from npm, not "${sdk}"`);
  }

  const readme = join(abs, 'README.md');
  if (!existsSync(readme)) errors.push(`${dir}/README.md: missing`);
  else if (!/^#\s+\S/.test(readFileSync(readme, 'utf8').trimStart())) errors.push(`${dir}/README.md: must start with a "# " heading`);

  return errors;
}

const dirs = process.argv.length > 2 ? process.argv.slice(2) : listExtensionDirs();
let failed = 0;
for (const dir of dirs) {
  const errors = checkExtension(dir);
  if (errors.length === 0) {
    console.log(`ok   ${dir}`);
  } else {
    failed += 1;
    console.log(`FAIL ${dir}`);
    for (const e of errors) console.log(`     - ${e}`);
  }
}
if (dirs.length === 0) {
  console.error('No extension directories found.');
  process.exit(1);
}
console.log(`\n${dirs.length - failed}/${dirs.length} extensions passed.`);
process.exit(failed ? 1 : 0);
