import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validatePricing } from '../pricing.mjs';

const check = (p, name = 'sample') => validatePricing(p, 'x/lumibase-extension.json', name);

test('accepts free, fixed and pay-what-you-want (minimum 0 and > 0)', () => {
  assert.deepEqual(check({ model: 'free' }), []);
  assert.deepEqual(check({ model: 'fixed', currency: 'USD', amount: 10 }), []);
  assert.deepEqual(check({ model: 'pay-what-you-want', currency: 'USD', minimumAmount: 0, suggestedAmount: 5 }), []);
  assert.deepEqual(check({ model: 'pay-what-you-want', currency: 'EUR', minimumAmount: 3 }), []);
});

test('rejects malformed pricing', () => {
  assert.match(check('free')[0], /must be an object/);
  assert.match(check({ model: 'tiered' })[0], /pricing\.model/);
  assert.match(check({ model: 'fixed', currency: 'usd', amount: 1 })[0], /currency/);
  assert.match(check({ model: 'fixed', currency: 'USD', amount: 0 })[0], /amount/);
  assert.match(check({ model: 'pay-what-you-want', currency: 'USD', minimumAmount: -1 })[0], /minimumAmount/);
  assert.match(
    check({ model: 'pay-what-you-want', currency: 'USD', minimumAmount: 5, suggestedAmount: 2 })[0],
    /suggestedAmount/,
  );
});

test('official lumibase-* extensions must stay free', () => {
  assert.deepEqual(check({ model: 'free' }, 'lumibase-pageview-counter'), []);
  assert.match(check({ model: 'fixed', currency: 'USD', amount: 1 }, 'lumibase-pageview-counter')[0], /stay free/);
});
