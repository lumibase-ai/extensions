# Contributing

Thanks for helping. This guide covers adding a new extension; fixes to existing
ones follow the same checks.

## Add an extension

1. **Create a directory** at the repository root, named after the extension in
   kebab-case (for example `reading-time-display`). Copying the closest existing
   extension of the same type is the fastest start:

   | Type                                   | Start from                  |
   | -------------------------------------- | --------------------------- |
   | `hook`                                 | `i18n-hook`                 |
   | `endpoint`                             | `ecommerce-endpoint`        |
   | `interface`                            | `seo-meta-interface`        |
   | `display`                              | `media-badge-display`       |
   | `panel`                                | `analytics-panel`           |
   | `module`                               | `forms-module`              |

2. **Write `lumibase-extension.json`.** Required fields follow the SDK's
   `ExtensionManifest` type:

   ```json
   {
     "name": "reading-time",
     "version": "0.1.0",
     "type": "display",
     "entry": "./src/index.tsx",
     "capabilities": [],
     "config": [{ "key": "wpm", "type": "integer", "label": "Words per minute", "default": 200 }]
   }
   ```

   - `entry` is a source path (for example `./src/index.tsx`), not `dist/index.js`:
     the host's extension discovery resolves it against the extension folder and
     bundles it itself. `pnpm build` output in `dist/` is a standalone artifact.
   - `type` is one of `hook`, `endpoint`, `operation`, `interface`, `display`,
     `layout`, `panel`, `module`.
   - `config[].type` is one of `string`, `integer`, `boolean`, `json`, and
     `default` must match it.
   - Declare only the `capabilities` the extension really uses.

3. **Write `package.json`.** Depend on the published SDK, never on
   `workspace:*`, and provide the three scripts CI runs:

   ```json
   {
     "name": "lumibase-ext-reading-time",
     "version": "0.1.0",
     "private": true,
     "license": "MIT",
     "type": "module",
     "scripts": {
       "typecheck": "tsc --noEmit",
       "build": "tsc && vite build",
       "test": "vitest run"
     },
     "dependencies": { "@lumibase/extension-sdk": "^2.3.1" }
   }
   ```

   Keep `version` equal to the manifest's `version`. UI extensions add `react`
   and `react-dom` and mark them external in `vite.config.ts`; the host
   provides them at runtime.

4. **Write `README.md`**, starting with a `# ` heading: what the extension does,
   its type and entry, its configuration keys, and any data it reads or sends.

5. **Add tests** next to the source as `src/*.test.ts(x)`. At minimum check that
   the source manifest matches `lumibase-extension.json` and that the default
   export behaves as the host expects (render a component with
   `react-dom/server`, call a hook handler with a stub context, or send requests
   to an endpoint through `new Hono()`).

6. **Install and run the checks** from the repository root:

   ```bash
   pnpm install            # updates pnpm-lock.yaml; commit it
   pnpm check:manifests
   pnpm typecheck
   pnpm build
   pnpm test
   ```

   CI picks up the new directory automatically.

## Pull requests

- One extension or one change per pull request.
- Commit the updated `pnpm-lock.yaml` whenever dependencies change; CI installs
  with `--frozen-lockfile`.
- If something you need is missing from `@lumibase/extension-sdk`, say so in the
  pull request instead of working around it silently.
- By contributing you agree that your contribution is licensed under the
  repository's [MIT License](LICENSE).

## Releasing (maintainers)

1. Bump `version` in the extension's `lumibase-extension.json` and `package.json`
   (they must match) and merge.
2. Push a tag named `<extension>@<version>`, for example
   `lumibase-pageview-counter@1.1.0`.

The `Release` workflow then builds the bundle, signs it with the official key,
attaches the bundle and its `.sig.json` (SHA-256 digest and signature) to a
GitHub Release, and publishes it with `lumibase-ext publish`.

- The catalog is published first and the GitHub Release is created last. The Release
  marks the version as done: if a run fails part-way, re-run it; if a Release for the
  tag already exists, re-running does nothing. Ship a fix as a new version. Pre-release
  versions (`1.0.0-rc.1`) are rejected.
- Only a commit that is already on `main` can be released: the workflow fails when the
  tagged commit is not an ancestor of `origin/main`, before any secret is available.
- The workflow reads `EXT_SIGNING_KEY` (Ed25519 private key, PEM),
  `EXT_SIGNING_KEY_ID` and `LUMIBASE_PUBLISH_TOKEN` from secrets and
  `LUMIBASE_PUBLISH_URL` from variables of the `release` environment.
  `LUMIBASE_CLI_REF` is required and must be a full 40-character commit SHA of the
  LumiBase revision that provides the `lumibase-ext` CLI. It runs next to the signing
  key, so there is no default; bump it deliberately.
- The release steps call `lumibase-ext sign`, `verify` and `publish`. Before bumping
  `LUMIBASE_CLI_REF`, confirm those commands and the flags used in
  `.github/workflows/release.yml` exist at that revision (earlier revisions ship only
  `keygen`, `sign`, `verify` and `dev`).

### Repository settings (maintainers)

These are not expressed in code and must be configured in GitHub:

- `release` environment: add required reviewers and restrict deployment to protected
  branches/tags; keep the signing key and publish token only there.
- Add a tag ruleset limiting who may create `*@*` tags, and block deleting or
  re-pointing them.
