# @oc-mui/plugin-system

## 2.0.0

### Major Changes

- 81024ff: Removed `foo`.

## 1.4.1

### Patch Changes

- b0aa107: Update the test environment `jsdom` to version 31. Development dependency only; no behaviour change.
- 5a1c795: `PluginManager.register()` restores the plugin context when `initialize()` or `activate()` throws, so a failing plugin no longer lends its name to the ids registered after it. A plugin that registers another plugin from its own `initialize()` keeps its context afterwards.
- @oc-mui/utils@1.3.1

## 1.4.0

### Minor Changes

- e4f061d: Plugin Manifest Contract 1.2: two optional, presentational fields join `icon`
  and `screenshots` in `plugin.schema.json` — `tagline` (one-line pitch) and
  `accentColor` (any CSS color for the marketplace tile). The runtime validator
  type-checks `icon`, `tagline` and `accentColor` as strings when present. No
  loader behaviour changes.
  
  The object registry builtin gains `registry.getTypes` (every extension point
  that received a registration), so tooling can walk all points — the
  marketplace uses it to show what each plugin on a deployment extends.
- e4f061d: New tab-scoped **plugin preview** contract: `readPluginPreviews`,
  `writePluginPreviews`, `addPluginPreview`, `removePluginPreview` and
  `PLUGIN_PREVIEWS_STORAGE_KEY`. A preview lists plugin namespaces in
  `sessionStorage`; the host treats them as enabled at every load gate for that
  browser tab only, so an administrator can look at a plugin that is deployed
  but switched off by configuration without enabling it for anyone else. The
  list dies with the tab and is never persisted.
  
  Its mirror image, **plugin pauses**: `readPluginPauses`, `writePluginPauses`,
  `addPluginPause`, `removePluginPause` and `PLUGIN_PAUSES_STORAGE_KEY`. A paused
  namespace is enabled on the deployment but skipped by the host in that tab, so
  a plugin that fills the same slots can be looked at on its own.
  
  `PLUGIN_API_VERSION` is now `1.2.0`.

### Patch Changes

- 9cd60b8: Dependency maintenance: minor/patch bumps of `lucide-react` (0.417 → 0.577, still the host-provided 0.x major), `tailwindcss`/`@tailwindcss/vite`, `autoprefixer`, `typescript-eslint`, `@microsoft/api-extractor`, `@playwright/test`, `@swc/helpers`, `@tanstack/react-query-devtools` and `@graphql-codegen/typescript-operations`.
- 7a1689f: The shell now honours `config.plugins[<namespace>].enabled: false` for JAR and `.local-plugins` plugins too, as the Config Contract says; it used to apply the switch to bundled plugins only. A plugin switched off this way is no longer fetched, and a tab-scoped preview still passes the switch. These paths now load only declared config plugins (`type: config`, or the `config` namespace) before the rest, so a module that contributes config should declare that type. On the `.local-plugins` path the type comes from the file name (`plugin-<folder>-config.mjs`), not from `plugin.json`. No API change in this package.
  
  README: `validatePluginMetadata` is a hand-written check of the manifest's key constraints, not Zod-backed.
- @oc-mui/utils@1.3.1

## 1.3.1

### Patch Changes

- Dependency maintenance: jsdom 27 → 30 (test environment only).
- 25ad329: Dependency maintenance: TypeScript 5.5 → 6.0. The `tsconfig.json` files drop
  the now-deprecated `baseUrl` (every `paths` entry was already relative to the
  config file), `@oc-mui/vite-config` sets `rootDir` explicitly, and the
  packages that side-effect-import a stylesheet without resolving `vite/client`
  declare `*.css` themselves, since TypeScript 6 rejects unresolved side-effect
  imports by default.
- 36c0360: Dependency maintenance: Vite 6 → 8 (Rolldown-based), with
  `@vitejs/plugin-react-swc` 4 and `@vitejs/plugin-react` 5.2 as the matching
  plugin majors. `@oc-mui/vite-config` accepts `vite` 6, 7 or 8 as its peer and
  drops the Rollup-only `generatedCode.constBindings` output option (Rolldown
  always emits const bindings). The `pnpm create-plugin` templates scaffold
  against Vite 8.
- 55bd01a: Document the known drift between `SHARED_RUNTIME_MAJORS` (still 1 for
  `@oc-mui/ui`, `@oc-mui/query`, `@oc-mui/ui-config`) and the published 2.x
  majors of those packages in the source comment; no runtime change. Plugins
  should leave the three names out of `workspaceDependencies` until the table
  is lifted with the next host major.
- Updated dependencies [25ad329]
  - @oc-mui/utils@1.3.1

## 1.3.0

### Minor Changes

- 312f77a: `zod` (major 4) is now a shared runtime dependency: the host exposes one copy, the remote-plugin loader rewires `zod` imports to it, and `createCommunityPluginConfig` externalizes it by default. `definePluginConfig` takes a zod schema, so plugins already had to agree with the host on zod; they now consume the host's copy instead of bundling their own. Plugins built before this keep working (same major). Shared Runtime Dependencies Contract 1.0 → 1.1.

### Patch Changes

- Updated dependencies [b1d5f78]
  - @oc-mui/utils@1.3.0

## 1.2.0

### Minor Changes

- 3f6bf7d: Let a plugin supply the label for the sidebar tab it contributes.

  The host derived the visible caption from the registration key by string surgery (`acme:exam-recordings` → "Exam Recordings"), so it could never be translated and leaked the internal key naming into the UI. `registerComponent` now accepts an optional `label`: a translation key, following the same convention as `sidebar:nav-items` titles. The host resolves it at render time, so the caption follows a language switch, and it loads the key's namespace itself — the tab's own component may not have mounted yet.

  Additive and backwards compatible: registrations without a `label` keep the derived caption. The resolution ships in `@oc-mui/i18n` as `useExtensionLabels` (plus `deriveLabelFromKey`).

### Patch Changes

- Dependency maintenance: the October minor/patch group (47 packages) — the Radix primitives, react-aria/react-stately, Tailwind 4.3, zod 4.6, graphql-request 7.4, Playwright 1.64, api-extractor 7.59, typescript-eslint 8.71 and the rest. No code changes.

  Three bumps from the group are deliberately not taken, each with the reason recorded next to the pin:

  - **React stays on 19.1** (`pnpm.overrides` + root dev dependencies so every peer resolves to the same copy). React ≥ 19.2 logs a console error for the theme `<script>` that `next-themes` 0.4.6 renders, and the E2E smoke test asserts zero console errors; upstream is unresolved (pacocoursey/next-themes #385/#387/#397). Lifted once the theme provider no longer renders a script.
  - **`@tanstack/router-devtools` stays on 1.125**, together with `react-router-devtools` and `router-devtools-core`: the devtools import `@tanstack/router-core` internals and only work with the router minor they shipped with; the newer versions broke Vite's pre-bundling and with it the dev server.
  - **`@types/node` is pinned to the workspace's `^25`** across the tree: optional `@types/node` peers otherwise resolve to the newest major in packages that declare none, which splits Vite into two type-incompatible instances.

- 3b40cfc: Documentation-only: correct package READMEs against the code (docs overhaul Phase 1).
- 2fbe7c9: Hold React at `~19.2.0` (down from `^19.3.0`). React 19.3 makes the production
  build roughly four times slower on WebKit (Safari, iPad) — the browser matrix
  went from all-green in 2.4 min to 11 failed / 28 flaky in 10 min, bisected to
  the 19.3 bump alone. `react` and `react-dom` are pinned in every package and in
  the root `pnpm.overrides` so the workspace keeps resolving to a single copy;
  Dependabot ignores React minors until the hold is lifted (see
  `docs/reference/open-followups.md` §11). Peer ranges and public APIs are
  unchanged.
- a007934: React lifted from the 19.1 hold to `^19.3.0`. The `pnpm.overrides` pinning `react`, `react-dom`, `@types/react` and `@types/react-dom` to 19.1 are removed together with the Dependabot ignore for React minors; the workspace resolves to a single React copy without the workspace-root dev dependencies the hold had needed. Peer ranges (`^18.0.0 || ^19.0.0`) are unchanged. API reports regenerated: `@types/react` 19.3 spells JSX return types as `React.JSX.Element`, a rendering change only.
- 2044d7f: Move the `build:types` incremental state file (`tsconfig.build.tsbuildinfo`) into `dist-types/` so it lives and dies with the declaration output it describes. Previously the state file sat at the package root, outside the turbo `dist-types/**` cache outputs: a stale state file next to a deleted/partial `dist-types/` made `tsc` skip emission entirely, and turbo then cached the empty `dist-types/` — poisoning the (worktree-shared) build cache and breaking `check-types` repo-wide with `TS7016` errors on later "cache hit" runs (#258).
- Updated dependencies [3b40cfc]
- Updated dependencies [31c19e7]
- Updated dependencies [9db8ada]
- Updated dependencies [a36e731]
- Updated dependencies [2044d7f]
  - @oc-mui/utils@1.2.0

## 1.1.0

### Minor Changes

- ca4f8f6: Restrict the plugin marketplace to administrators and gate developer URL loading.

  The marketplace loads and executes third-party code at runtime, so it is now
  admin-only:
  - `AppDefinition.requiredRoles` (plugin-system) and `AppProtectionConfig.requiredRoles`
    (router) let an app declare the roles allowed to open its route. `AppProtection`
    enforces them against the user's _granted_ roles (the `roles` array from Opencast's
    `/info/me.json`) — not the per-user `ROLE_USER_<username>` identity role — and shows
    an access-denied screen to authenticated users who lack the role. A deployment can
    override an app's roles via `config.plugins[<id>].protection.requiredRoles` (e.g. a
    non-default admin role).
  - The app sidebar (ui) hides nav entries whose `requiredRoles` the current user does
    not hold, so role-gated routes no longer surface a dead link.
  - The admin marketplace declares `requiredRoles: ["ROLE_ADMIN"]` (Opencast's default
    admin role) on its routes and nav item, and its developer "load from URL" flow now
    requires an explicit per-visit risk acknowledgement before it will run untrusted code.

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

- Updated dependencies [4451b10]
- Updated dependencies [ed4a3d8]
  - @oc-mui/utils@1.1.0
