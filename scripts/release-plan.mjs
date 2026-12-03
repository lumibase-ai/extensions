#!/usr/bin/env node
// Resolves a release tag of the form `<extension>@<version>` into the facts the
// release workflow needs, and refuses a tag that does not match the repository.
//
//   node scripts/release-plan.mjs <tag>
//
// Prints `key=value` lines (suitable for $GITHUB_OUTPUT): extension, version,
// bundle (path of the built ESM bundle, relative to the repository root).
// Exits non-zero with a message when the tag is malformed or inconsistent.

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const NAME = /^[a-z0-9][a-z0-9-]*$/;
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** Split and validate a tag; throws on anything that is not `<name>@<semver>`. */
export function parseTag(tag) {
  const at = typeof tag === 'string' ? tag.lastIndexOf('@') : -1;
  if (at < 1) throw new Error(`tag "${tag}" must look like <extension>@<version>`);
  const extension = tag.slice(0, at);
  const version = tag.slice(at + 1);
  if (!NAME.test(extension)) throw new Error(`invalid extension name "${extension}"`);
  if (!SEMVER.test(version)) throw new Error(`invalid semver "${version}"`);
  return { extension, version };
}

/** Check the tag against the extension's manifest and package.json. */
export function plan(tag, root = ROOT) {
  const { extension, version } = parseTag(tag);
  // Every tag becomes a signed catalog release; pre-releases are not supported.
  if (version.includes('-')) throw new Error(`pre-release version ${version} cannot be released`);
  const dir = join(root, extension);
  const manifestPath = join(dir, 'lumibase-extension.json');
  if (!existsSync(manifestPath)) throw new Error(`no extension "${extension}" in this repository`);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  if (manifest.version !== version) {
    throw new Error(`tag version ${version} does not match manifest version ${manifest.version}`);
  }
  if (pkg.version !== version) {
    throw new Error(`tag version ${version} does not match package.json version ${pkg.version}`);
  }
  return { extension, version, bundle: `${extension}/dist/index.js` };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const result = plan(process.argv[2]);
    for (const [k, v] of Object.entries(result)) process.stdout.write(`${k}=${v}\n`);
  } catch (err) {
    process.stderr.write(`release-plan: ${err.message}\n`);
    process.exitCode = 1;
  }
}
