# LumiBase Extensions

Example and official extensions for LumiBase CMS. Each top-level directory is one
self-contained extension, built against the published
[`@lumibase/extension-sdk`](https://www.npmjs.com/package/@lumibase/extension-sdk).
No LumiBase monorepo checkout is needed.

| Directory                   | Type        | What it does                                         |
| --------------------------- | ----------- | ---------------------------------------------------- |
| `analytics-panel`           | `panel`     | Dashboard card with traffic stats (demo data)        |
| `ecommerce-endpoint`        | `endpoint`  | Mock product & inventory API (Hono routes)           |
| `forms-module`              | `module`    | Form builder page (UI demo)                          |
| `i18n-hook`                 | `hook`      | Tags translatable fields before item updates         |
| `lumibase-pageview-counter` | `panel`     | Pageviews and unique visitors from the CMS           |
| `media-badge-display`       | `display`   | Format / optimization badge for a media field        |
| `reading-stats-hook`        | `hook`      | Sample paid (pay-what-you-want) extension with entitlement checks |
| `seo-meta-interface`        | `interface` | SEO title & description editor with snippet preview  |

## Quick start

Requires Node.js 20+ and pnpm (the version is pinned in `package.json`; with
Corepack: `corepack enable`).

```bash
git clone https://github.com/lumibase-ai/extensions.git
cd extensions
pnpm install
pnpm check:manifests   # manifest + README check for every extension
pnpm typecheck
pnpm build             # writes <extension>/dist/index.js
pnpm test
```

Work on a single extension with `pnpm --filter <package-name> <script>`, or run
the scripts from inside its directory.

## Layout

```
extensions/
├── package.json             # workspace root (scripts only)
├── pnpm-workspace.yaml      # every top-level directory is a package
├── pnpm-lock.yaml
├── scripts/                 # check-extensions.mjs, release-plan.mjs (+ tests)
└── <extension>/
    ├── lumibase-extension.json   # manifest read by the CMS
    ├── package.json              # typecheck / build / test scripts
    ├── README.md
    ├── src/index.ts(x)           # entry; tests live next to it as *.test.ts(x)
    ├── tsconfig.json
    └── vite.config.ts            # library build to dist/index.js (ESM)
```

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`:
the manifest/README check, then install, typecheck, build and test for each
extension in its own job. The `CI result` job aggregates them.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to add an extension.

## Releasing

See [docs/releasing.md](docs/releasing.md) (tag `official-v<version>`) and [docs/sdk-migration.md](docs/sdk-migration.md) for SDK major upgrades.

## License

[MIT](LICENSE). The SDK these extensions depend on is distributed under its own
license; see its package on npm.
