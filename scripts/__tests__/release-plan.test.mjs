import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseTag, plan } from '../release-plan.mjs';

function fixture(manifestVersion, pkgVersion) {
  const root = mkdtempSync(join(tmpdir(), 'rel-'));
  mkdirSync(join(root, 'demo'));
  writeFileSync(join(root, 'demo/lumibase-extension.json'), JSON.stringify({ version: manifestVersion }));
  writeFileSync(join(root, 'demo/package.json'), JSON.stringify({ version: pkgVersion }));
  return root;
}

test('parseTag accepts <name>@<semver>', () => {
  assert.deepEqual(parseTag('demo@1.2.3'), { extension: 'demo', version: '1.2.3' });
  assert.equal(parseTag('demo@1.0.0-rc.1').version, '1.0.0-rc.1');
});

test('parseTag rejects malformed tags', () => {
  for (const t of ['demo', '@1.0.0', 'demo@1.0', 'De mo@1.0.0', '../x@1.0.0', undefined]) {
    assert.throws(() => parseTag(t), undefined, String(t));
  }
});

test('plan resolves the bundle for a consistent tag', () => {
  assert.deepEqual(plan('demo@1.0.0', fixture('1.0.0', '1.0.0')), {
    extension: 'demo',
    version: '1.0.0',
    bundle: 'demo/dist/index.js',
  });
});

test('plan rejects version drift and unknown extensions', () => {
  assert.throws(() => plan('demo@1.0.0', fixture('1.0.1', '1.0.0')), /manifest version/);
  assert.throws(() => plan('demo@1.0.0', fixture('1.0.0', '1.0.1')), /package.json version/);
  assert.throws(() => plan('nope@1.0.0', fixture('1.0.0', '1.0.0')), /no extension/);
});

test('plan rejects pre-release versions', () => {
  assert.throws(() => plan('demo@1.0.0-rc.1', fixture('1.0.0-rc.1', '1.0.0-rc.1')), /pre-release/);
});
