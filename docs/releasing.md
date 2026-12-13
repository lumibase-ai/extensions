# Releasing the official extensions

The seven official extensions (manifest `"isOfficial": true`) are released together.

1. Make sure every official extension has the same version in its `package.json` and
   `lumibase-extension.json`, and that it is merged to `main`.
2. Push a tag `official-v<version>`, for example `official-v1.0.0`.

The **Publish official extensions** workflow then:

- checks the tagged commit is on `main` and every official extension is at `<version>`;
- installs, typechecks, tests and builds everything;
- **packs** each extension into `<extension>-<version>.tgz` (manifest plus bundle,
  reproducible) and writes `SHA256SUMS`;
- **installs** the tarballs into a fresh fixture and loads each bundle, checking the
  checksums and that the default export has the shape of the declared type;
- in the `release` environment, **only if `LUMIBASE_PUBLISH_TOKEN` exists there**: signs every
  bundle with the pinned `lumibase-ext` CLI, verifies all signatures, publishes to the
  catalog, then creates a GitHub Release with the tarballs and `SHA256SUMS`.

Without the token, or on a manual run, it stops after the install check: a dry run. The same
pack-and-install check runs on every pull request, and locally:

```bash
pnpm install && pnpm build
node scripts/pack-extensions.mjs --out /tmp/pack --expect 7
node scripts/verify-install.mjs /tmp/pack --expect 7
```

Required in the `release` environment: secrets `EXT_SIGNING_KEY`, `EXT_SIGNING_KEY_ID`,
`LUMIBASE_PUBLISH_TOKEN`; variables `LUMIBASE_CLI_REF` (full commit SHA) and
`LUMIBASE_PUBLISH_URL`. To release a single extension instead, push `<extension>@<version>`
(`release.yml`).

The install check proves the packed artifacts load in a clean directory. It does not prove
auto-install on a new site on Workers or Docker; that needs a CMS with the catalog and is
checked by hand after publishing.
