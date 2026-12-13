// Validates the optional `pricing` block of lumibase-extension.json.
//
// The published SDK's `ExtensionManifest` does not carry `pricing` yet, so this
// repository checks the shape itself. Prices here are metadata for the commerce
// flow; nothing in this repository charges anyone.
//
//   { "model": "free" }
//   { "model": "fixed", "currency": "USD", "amount": 10 }
//   { "model": "pay-what-you-want", "currency": "USD", "minimumAmount": 0, "suggestedAmount": 5 }

const MODELS = new Set(['free', 'fixed', 'pay-what-you-want']);
const CURRENCY = /^[A-Z]{3}$/;
const isAmount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export function validatePricing(pricing, at, name) {
  const errors = [];
  if (pricing === null || typeof pricing !== 'object' || Array.isArray(pricing)) {
    return [`${at}: "pricing" must be an object`];
  }
  if (!MODELS.has(pricing.model)) {
    return [`${at}: pricing.model ${JSON.stringify(pricing.model)} is not one of ${[...MODELS].join(', ')}`];
  }
  // Official extensions stay free.
  if (name?.startsWith('lumibase-') && pricing.model !== 'free') {
    errors.push(`${at}: official "lumibase-*" extensions must stay free`);
  }
  if (pricing.model === 'free') return errors;

  if (typeof pricing.currency !== 'string' || !CURRENCY.test(pricing.currency))
    errors.push(`${at}: pricing.currency must be an ISO 4217 code such as "USD"`);

  if (pricing.model === 'fixed') {
    if (!isAmount(pricing.amount) || pricing.amount <= 0) errors.push(`${at}: pricing.amount must be a number > 0`);
  } else {
    if (!isAmount(pricing.minimumAmount)) errors.push(`${at}: pricing.minimumAmount must be a number >= 0`);
    if (pricing.suggestedAmount !== undefined) {
      if (!isAmount(pricing.suggestedAmount)) errors.push(`${at}: pricing.suggestedAmount must be a number >= 0`);
      else if (isAmount(pricing.minimumAmount) && pricing.suggestedAmount < pricing.minimumAmount)
        errors.push(`${at}: pricing.suggestedAmount must be >= minimumAmount`);
    }
  }
  return errors;
}
