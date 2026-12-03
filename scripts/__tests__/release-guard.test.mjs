import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { isAncestor } from '../release-guard.mjs';

function git(cwd, ...args) {
  return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim();
}

function repo() {
  const cwd = mkdtempSync(join(tmpdir(), 'guard-'));
  git(cwd, 'init', '-q', '-b', 'main');
  git(cwd, 'commit', '-q', '--allow-empty', '-m', 'one');
  const onMain = git(cwd, 'rev-parse', 'HEAD');
  git(cwd, 'checkout', '-q', '-b', 'side');
  git(cwd, 'commit', '-q', '--allow-empty', '-m', 'unmerged');
  const offMain = git(cwd, 'rev-parse', 'HEAD');
  return { cwd, onMain, offMain };
}

test('a commit on main passes, an unmerged one does not', () => {
  const { cwd, onMain, offMain } = repo();
  assert.equal(isAncestor(onMain, 'main', cwd), true);
  assert.equal(isAncestor(offMain, 'main', cwd), false);
});

test('an unknown ref is an error, not a silent "no"', () => {
  const { cwd, onMain } = repo();
  assert.throws(() => isAncestor(onMain, 'origin/main', cwd), /cannot compare/);
});

test('rejects anything that is not a full SHA', () => {
  assert.throws(() => isAncestor('main'), /full commit SHA/);
});
