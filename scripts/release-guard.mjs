#!/usr/bin/env node
// Refuses to release a commit that is not reachable from the default branch.
//
//   node scripts/release-guard.mjs <commit> [<ref>]   (ref defaults to origin/main)
//
// Exits non-zero unless <commit> is an ancestor of (or equal to) <ref>. Needs enough
// history to decide, so the checkout must have `fetch-depth: 0` (or the ref fetched).

import { execFileSync } from 'node:child_process';

const SHA = /^[0-9a-f]{40}$/;

/** True when `commit` is an ancestor of `ref` (or the same commit) in the repo at `cwd`. */
export function isAncestor(commit, ref = 'origin/main', cwd = process.cwd()) {
  if (!SHA.test(commit)) throw new Error(`"${commit}" is not a full commit SHA`);
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', commit, ref], { cwd, stdio: 'ignore' });
    return true;
  } catch (err) {
    // Exit code 1 means "not an ancestor"; anything else (unknown ref, no git) is a real error.
    if (err.status === 1) return false;
    throw new Error(`cannot compare ${commit} with ${ref}: ${err.message}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [commit, ref] = process.argv.slice(2);
  try {
    if (!isAncestor(commit, ref)) {
      process.stderr.write(`release-guard: ${commit} is not on ${ref ?? 'origin/main'}; refusing to release\n`);
      process.exitCode = 1;
    }
  } catch (err) {
    process.stderr.write(`release-guard: ${err.message}\n`);
    process.exitCode = 1;
  }
}
