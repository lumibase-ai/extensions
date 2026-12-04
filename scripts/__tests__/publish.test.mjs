import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';
import { officialExtensions, packAll } from '../pack-extensions.mjs';
import { decide } from '../publish-mode.mjs';
import { verifyInstall } from '../verify-install.mjs';

const REAL = resolve(import.meta.dirname, '..', '..');
const dirs = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'pub-test-')); dirs.push(d); return d; };
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** A throwaway repo with the named extensions, each with a built bundle. */
function fakeRepo(specs) {
  const root = tmp();
  for (const { dir, version = '1.0.0', official = true, type = 'hook', code } of specs) {
    mkdirSync(join(root, dir, 'dist'), { recursive: true });
    writeFileSync(join(root, dir, 'lumibase-extension.json'), JSON.stringify({ name: dir, version, type, entry: './src/index.ts', isOfficial: official }));
    writeFileSync(join(root, dir, 'dist', 'index.js'), code ?? 'export default { on: "items.create.after", handler() {} };');
  }
  return root;
}

describe('official extensions', () => {
  it('are the seven in this repository', () => {
    assert.equal(officialExtensions(REAL).length, 7);
    assert.ok(!officialExtensions(REAL).includes('reading-stats-hook'));
  });
});

describe('pack', () => {
  it('only packs official extensions and writes SHA256SUMS', () => {
    const root = fakeRepo([{ dir: 'a' }, { dir: 'b', official: false }]);
    const out = tmp();
    const res = packAll({ outDir: out, root });
    assert.deepEqual(res.map((r) => r.extension), ['a']);
    assert.match(readFileSync(join(out, 'SHA256SUMS'), 'utf8'), /^[0-9a-f]{64} {2}a-1\.0\.0\.tgz\n$/);
  });

  it('is reproducible', () => {
    const root = fakeRepo([{ dir: 'a' }]);
    assert.equal(packAll({ outDir: tmp(), root })[0].sha256, packAll({ outDir: tmp(), root })[0].sha256);
  });

  it('fails on a wrong count, an unbuilt bundle or an unknown name', () => {
    const root = fakeRepo([{ dir: 'a' }]);
    assert.throws(() => packAll({ outDir: tmp(), root, expect: 7 }), /expected 7/);
    assert.throws(() => packAll({ outDir: tmp(), root, only: ['zzz'] }), /not an official/);
    rmSync(join(root, 'a', 'dist'), { recursive: true });
    assert.throws(() => packAll({ outDir: tmp(), root }), /pnpm build/);
  });
});

describe('install verification (fixture)', () => {
  const run = async (specs) => {
    const root = fakeRepo(specs);
    const out = tmp();
    packAll({ outDir: out, root });
    return { out, results: await verifyInstall(out, { root: REAL }) };
  };

  it('loads a valid bundle', async () => {
    const { results } = await run([{ dir: 'a' }]);
    assert.deepEqual(results.map((r) => [r.name, r.ok]), [['a', true]]);
  });

  it('rejects a bundle with the wrong shape or one that throws on load', async () => {
    const { results } = await run([
      { dir: 'bad-shape', code: 'export default { nope: 1 };' },
      { dir: 'throws', code: 'throw new Error("boom");' },
      { dir: 'no-default', code: 'export const x = 1;' },
    ]);
    assert.deepEqual(results.map((r) => r.ok), [false, false, false]);
    const err = (n) => results.find((r) => r.name === n).error;
    assert.match(err('bad-shape'), /does not look like a hook/);
    assert.match(err('throws'), /boom/);
    assert.match(err('no-default'), /not an extension definition/);
  });

  it('rejects a tampered archive', async () => {
    const root = fakeRepo([{ dir: 'a' }]);
    const out = tmp();
    packAll({ outDir: out, root });
    writeFileSync(join(out, 'a-1.0.0.tgz'), 'tampered');
    const [r] = await verifyInstall(out, { root: REAL });
    assert.equal(r.ok, false);
    assert.match(r.error, /checksum/);
  });

  it('loads the real packed extensions (needs `pnpm build`)', async (t) => {
    const out = tmp();
    try { packAll({ outDir: out, root: REAL, expect: 7 }); } catch (e) { if (/pnpm build/.test(e.message)) return t.skip('not built'); throw e; }
    const results = await verifyInstall(out, { expect: 7 });
    assert.deepEqual(results.filter((r) => !r.ok), []);
  });
});

describe('publish mode', () => {
  const tag = 'refs/tags/official-v1.0.0';
  it('dry-runs for branches and manual runs', () => assert.equal(decide('refs/heads/main', true).mode, 'dry-run'));
  it('dry-runs on a tag when the token secret is absent', () => {
    const d = decide(tag, false);
    assert.equal(d.mode, 'dry-run');
    assert.match(d.reason, /token/);
  });
  it('publishes on a tag with the token', () => assert.deepEqual(decide(tag, true).mode, 'publish'));
  it('rejects a malformed tag or a version that differs from the manifests', () => {
    assert.throws(() => decide('refs/tags/official-vnext', true), /must look like/);
    assert.throws(() => decide('refs/tags/official-v9.9.9', true), /does not match/);
  });
});

describe('sdk surface', () => {
  it('parses named and type imports and flags deep, namespace and default imports', async () => {
    const { parseImports, surface } = await import('../sdk-surface.mjs');
    const r = parseImports(`import { defineHook, type HookContext as C } from '@lumibase/extension-sdk';
import type { InterfaceProps } from '@lumibase/extension-sdk';
import * as sdk from '@lumibase/extension-sdk';
import x from '@lumibase/extension-sdk';
import { y } from '@lumibase/extension-sdk/internal';`);
    assert.deepEqual(r.names, [
      { name: 'defineHook', type: false }, { name: 'HookContext', type: true }, { name: 'InterfaceProps', type: true },
    ]);
    assert.equal(r.problems.length, 3);
    assert.deepEqual(Object.values(surface(REAL)).flatMap((v) => v.problems), []);
  });
});
