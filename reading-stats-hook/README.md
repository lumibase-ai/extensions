# Reading Stats

A sample **third-party-style** LumiBase **hook** extension. It lives outside the
`lumibase-*` namespace (official extensions stay free) and exists to exercise
two things end to end: **pricing metadata** in the manifest and **entitlement
checks** at runtime. All names, emails and prices here are fictional examples.

## What it does

On `items.update.before` it counts the words in the payload's string fields:

| Feature | Needs entitlement | Writes |
| --- | --- | --- |
| Word count | no | `_readingStats.words` |
| Reading time | yes | `_readingStats.readingMinutes` (`ceil(words / wordsPerMinute)`) |

## Pricing metadata

```json
"pricing": { "model": "pay-what-you-want", "currency": "USD", "minimumAmount": 0, "suggestedAmount": 5 }
```

The buyer picks the amount. `0` is allowed and `> 0` is allowed; both produce an
entitlement, so the extension treats `amount >= 0` as entitled. Supported models
(`free`, `fixed`, `pay-what-you-want`) are validated by `pnpm check:manifests`
(`scripts/pricing.mjs`). The published SDK's `ExtensionManifest` type does not
declare `pricing` yet, so it is repository-checked metadata only.

## Entitlement checks and the fallback

All entitlement logic is in `src/entitlement.ts`. The published
`@lumibase/extension-sdk` (2.3.1) has **no** `ctx.entitlement` yet (see
lumibase-ai/extensions#5), so the adapter reads an *assumed* shape,
`ctx.entitlement.get()` → `{ amount } | null`, and fails closed:

| Situation | Word count | Reading time |
| --- | --- | --- |
| Entitlement with amount 0 or > 0 | yes | yes |
| No entitlement | yes | no |
| CMS without the API (older CMS) | yes | no |
| API throws | yes | no (warning logged) |

When the real API ships, only `EntitlementApi` and `readEntitlement` change.

Install gating (blocking install until an entitlement exists) is enforced by the
CMS commerce flow, not by this extension.

## Publisher steps, end to end

1. Pick a name outside `lumibase-*`; set `author` to your own details.
2. Add the `pricing` block to `lumibase-extension.json` (above). Pay-what-you-want
   needs `minimumAmount`; use `0` to allow free installs.
3. Gate paid features behind the entitlement adapter and keep a free baseline.
4. Run `pnpm check:manifests`, `pnpm typecheck`, `pnpm build`, `pnpm test`.
5. Bump `version` in the manifest and `package.json` together, merge, then push a
   `reading-stats@<version>` tag (see the root `CONTRIBUTING.md`); the release
   workflow builds, signs and publishes it.
6. Buyers complete the CMS checkout; the CMS records the entitlement and unlocks
   the install.

## Configuration

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `wordsPerMinute` | `integer` | `200` | Reading speed for the paid reading-time estimate. |

## Capabilities

- `items:read`
