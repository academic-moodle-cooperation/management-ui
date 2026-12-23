# @oc-mui/ui-config

## 2.1.0

### Minor Changes

- cd68248: New `app.darkMode` setting (default `true`). Set it to `false` to keep the UI in the light appearance and hide the Light/Dark/System toggle in the header. `ThemeModeProvider` takes a matching `darkMode` prop, and `useThemeMode()` now reports `darkModeEnabled`; `setTheme` does nothing while dark mode is off.

## 2.0.1

### Patch Changes

- 25ad329: Dependency maintenance: TypeScript 5.5 → 6.0. The `tsconfig.json` files drop
  the now-deprecated `baseUrl` (every `paths` entry was already relative to the
  config file), `@oc-mui/vite-config` sets `rootDir` explicitly, and the
  packages that side-effect-import a stylesheet without resolving `vite/client`
  declare `*.css` themselves, since TypeScript 6 rejects unresolved side-effect
  imports by default.

## 2.0.0

### Major Changes

- 3f02712: Remove `app.appName` — it was never rendered anywhere

  Nothing read the key: not the shell, not the in-tree plugins, not the org
  plugins (univie/tuwien). It sat in the public `AppConfig` type suggesting a
  capability that did not exist (#266). Removing it now is free; after the first
  npm publish it would require a deprecation cycle.

  The document title continues to come from `app.HtmlDocumentTitle`, the header
  branding from `app.logoUrl` / `app.orgLogoUrl` and the theme. Deployment
  `config.json` files that still carry `appName` keep working — unknown keys are
  ignored by the config merge.

  `@oc-mui/query` is bumped alongside because its public surface re-exposes the
  `AppConfig` type (via `useAppConfig`), so the field removal is observable
  through it as well.

### Minor Changes

- a446b51: Download channel and tags are configurable: `app.channel` / `app.tags` select the publication channel and track tags the Episodes download action uses (defaults unchanged: `engage-player` / `engage-download`). The gallery view gains an `isPublic` access column, and `AclEditor` accepts an `i18nNamespace` so a plugin can translate the editor with its own namespace.

### Patch Changes

- Dependency maintenance: the October minor/patch group (47 packages) — the Radix primitives, react-aria/react-stately, Tailwind 4.3, zod 4.6, graphql-request 7.4, Playwright 1.64, api-extractor 7.59, typescript-eslint 8.71 and the rest. No code changes.

  Three bumps from the group are deliberately not taken, each with the reason recorded next to the pin:

  - **React stays on 19.1** (`pnpm.overrides` + root dev dependencies so every peer resolves to the same copy). React ≥ 19.2 logs a console error for the theme `<script>` that `next-themes` 0.4.6 renders, and the E2E smoke test asserts zero console errors; upstream is unresolved (pacocoursey/next-themes #385/#387/#397). Lifted once the theme provider no longer renders a script.
  - **`@tanstack/router-devtools` stays on 1.125**, together with `react-router-devtools` and `router-devtools-core`: the devtools import `@tanstack/router-core` internals and only work with the router minor they shipped with; the newer versions broke Vite's pre-bundling and with it the dev server.
  - **`@types/node` is pinned to the workspace's `^25`** across the tree: optional `@types/node` peers otherwise resolve to the newest major in packages that declare none, which splits Vite into two type-incompatible instances.

- 2044d7f: Move the `build:types` incremental state file (`tsconfig.build.tsbuildinfo`) into `dist-types/` so it lives and dies with the declaration output it describes. Previously the state file sat at the package root, outside the turbo `dist-types/**` cache outputs: a stale state file next to a deleted/partial `dist-types/` made `tsc` skip emission entirely, and turbo then cached the empty `dist-types/` — poisoning the (worktree-shared) build cache and breaking `check-types` repo-wide with `TS7016` errors on later "cache hit" runs (#258).
- 8b4dacf: Fix the `-DdeployTo` config copy: `packages/ui-config/pom.xml` copied a
  `src/config.json` that does not exist, with `failonerror="false"` — so
  deployments silently ended up without the default
  `etc/ui-config/mh_default_org/management-ui/config.json`. The copy now sources
  the canonical shell default (`apps/shell/public/ui/config/management-ui/config.json`)
  and fails the build loudly if that file is ever missing.

## 1.0.1

### Patch Changes

- 1234904: Make `dist` the canonical published entry point so an `npm`-based publish can't ship broken packages.

  Previously each package's top-level `main`/`types`/`exports` pointed at `./src/*`,
  with the `dist`-pointing map only under `publishConfig`. That is only correct when
  the publish tool applies `publishConfig` (pnpm does; `npm publish`/`npm pack` do
  not) — so a plain `npm publish` (e.g. the first-publish bootstrap) would ship a
  tarball whose entry points resolve to `src/`, which isn't in the published `files`.

  Now the top-level `exports` are `dist`-canonical for consumers, and `publishConfig`
  is reduced to `{ "access": "public" }`. There is deliberately no `development`
  condition pointing at `src`: vite/vitest activate `development` by default, so a
  published map carrying it would send _consumers'_ tooling to a `src/` path that is
  not in the tarball (caught by the SDK publish smoke-test). Inside the monorepo the
  dev server resolves source via the shell's vite aliases, and tests resolve built
  `dist` (turbo orders `^build`/`^build:types` first). No public API changed; this is
  packaging metadata only.

  Note this fixes the _entry points_ only. `workspace:*` dependency specifiers are
  still rewritten to real ranges by `pnpm publish` (which `changeset publish` uses),
  not by plain `npm publish` — so the first-publish bootstrap must use `pnpm`, as
  documented in `.github/workflows/release.yml`.

- ed4a3d8: Declare `sideEffects` for tree-shaking, and add API-surface tracking to three more packages.
  - `sideEffects: false` on the pure packages (`utils`, `plugin-system`, `query`,
    `router`, `store`, `ui-config`, `app-runtime`, `plugin-testing`) so bundlers can
    drop unused exports. `@oc-mui/ui` uses `["**/*.css"]` (it ships `globals.css`).
    `@oc-mui/i18n` is intentionally left unset — its entry initialises i18next at
    import time, which is a real side effect.
  - `@oc-mui/app-runtime`, `@oc-mui/utils`, and `@oc-mui/plugin-testing` gain an
    `api-extractor.json` + `api-check`/`api-check:ci` scripts + a committed
    `etc/*.api.md`, so unintended public-API changes are caught in review (matching
    the six packages that already had this).
