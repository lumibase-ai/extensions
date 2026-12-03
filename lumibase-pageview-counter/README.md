# Pageview Counter — LumiBase Panel Extension

An official **dashboard panel** for LumiBase Studio. It shows pageviews and
unique visitors for the current site, read from the CMS's built-in pageview
module, plus a per-day bar chart.

## Type

- **Extension type:** `panel`
- **Entry:** `./src/index.tsx`
- **Compatible with:** LumiBase `^0.6.0`
- **Install:** auto-installed and enabled by default (`autoInstall`,
  `enabledByDefault` in `lumibase-extension.json`).

## Data source

On mount the panel requests

```
GET /api/v1/pageviews/stats?from=YYYY-MM-DD&to=YYYY-MM-DD
```

with the Studio session cookie (`credentials: 'include'`). The response shape
is `{ data: { totalViews, totalUniques, rows: [{ day, path, views, uniques }] } }`.
Rows are summed per day for the chart; days with no rows show as zero. If the
request fails, the panel shows "Could not load pageview stats."

## Configuration

| Key         | Type    | Default     | Description                         |
| ----------- | ------- | ----------- | ----------------------------------- |
| `title`     | string  | `Pageviews` | Panel header title                  |
| `rangeDays` | integer | `7`         | Number of days to show (minimum 1)  |

Options are passed to the component via `props.options`.

## Design constraints

Loaded as isolated ESM: inline styles only, no host UI packages, and React is
an external provided by the host runtime.

## Develop

```bash
pnpm install          # from the repository root
pnpm --filter lumibase-ext-pageview-counter typecheck
pnpm --filter lumibase-ext-pageview-counter build
pnpm --filter lumibase-ext-pageview-counter test
```
