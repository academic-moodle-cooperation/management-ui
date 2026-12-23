# @oc-mui/remote-plugin-loader

## 1.4.1

### Patch Changes

- Updated dependencies [81024ff]
  - @oc-mui/plugin-system@2.0.0

## 1.4.0

### Minor Changes

- afba3d4: `loadAndRegister` now waits for a plugin's async `initialize()` before it resolves, so a config plugin that registers its `app:config` overlay after an `await` has done so before the caller re-reads the config. A rejected async `initialize()` is logged as a warning and added to `LoadResult.warnings` instead of going unhandled; the plugin stays registered. A new optional `registerAfter` promise holds a plugin's fragments, stylesheet and registration until it settles while the bundle is still fetched straight away, so a caller can fetch several plugins in parallel and register them in a fixed order.

### Patch Changes

- Updated dependencies [b0aa107]
- Updated dependencies [5a1c795]
  - @oc-mui/plugin-system@1.4.1
  - @oc-mui/utils@1.3.1

## 1.3.0

### Minor Changes

- e4f061d: `loadAndRegister` accepts an optional SRI-style `integrity` option
  (`sha256-|sha384-|sha512-<base64>`). When set, the fetched bundle's raw bytes
  are hashed and compared before any transform or import — a mismatch (or a
  malformed value) aborts the load. `parseIntegrity`/`verifyIntegrity` are
  exported for callers that need the primitives.

### Patch Changes

- Updated dependencies [9cd60b8]
- Updated dependencies [e4f061d]
- Updated dependencies [e4f061d]
- Updated dependencies [7a1689f]
  - @oc-mui/plugin-system@1.4.0
  - @oc-mui/utils@1.3.1

## 1.2.1

### Patch Changes

- 25ad329: Dependency maintenance: TypeScript 5.5 → 6.0. The `tsconfig.json` files drop
  the now-deprecated `baseUrl` (every `paths` entry was already relative to the
  config file), `@oc-mui/vite-config` sets `rootDir` explicitly, and the
  packages that side-effect-import a stylesheet without resolving `vite/client`
  declare `*.css` themselves, since TypeScript 6 rejects unresolved side-effect
  imports by default.
- Updated dependencies
- Updated dependencies [25ad329]
- Updated dependencies [36c0360]
- Updated dependencies [55bd01a]
  - @oc-mui/plugin-system@1.3.1
  - @oc-mui/utils@1.3.1

## 1.2.0

### Minor Changes

- 312f77a: `zod` (major 4) is now a shared runtime dependency: the host exposes one copy, the remote-plugin loader rewires `zod` imports to it, and `createCommunityPluginConfig` externalizes it by default. `definePluginConfig` takes a zod schema, so plugins already had to agree with the host on zod; they now consume the host's copy instead of bundling their own. Plugins built before this keep working (same major). Shared Runtime Dependencies Contract 1.0 → 1.1.

### Patch Changes

- Updated dependencies [b1d5f78]
- Updated dependencies [312f77a]
  - @oc-mui/utils@1.3.0
  - @oc-mui/plugin-system@1.3.0

## 1.1.0

### Minor Changes

- 2a5bcac: Plugin CSS now loads into a dedicated `plugins` cascade layer so a plugin's own utilities win on its own DOM.

  Previously the loader inserted each plugin's stylesheet **before** the host shell stylesheets "so host utilities keep precedence". The side effect: a host base utility (e.g. `.text-4xl`) loaded _after_ the plugin would override the plugin's own responsive utility (e.g. `.sm:text-6xl`) on the plugin's element — a normal `text-4xl sm:text-6xl` heading rendered at the smaller size on desktop.

  Now `@oc-mui/ui`'s `globals.css` declares `@layer theme, base, components, utilities, plugins;`, and `@oc-mui/remote-plugin-loader` loads each plugin's CSS into `@layer plugins` (via a `<style>` with `@import … layer()`, since the `<link layer>` attribute isn't shipped in browsers yet). Because `plugins` sits after `utilities`, plugin utilities win on plugin-owned DOM regardless of load order, while every plugin still ships into one predictable layer so it can't reorder host chrome. No plugin change is required; per-plugin `@layer plugin-overrides` workarounds for this are no longer needed.

  **Superseded before release:** the `plugins` layer now sits _between_ `base` and `utilities` (`theme, base, plugins, components, utilities`), and the guarantee "plugin utilities win on plugin-owned DOM" is withdrawn — see the Theme Contract 2.1 entry in the same release.

### Patch Changes

- 3b40cfc: Documentation-only: correct package READMEs against the code (docs overhaul Phase 1).
- 9526e3f: Make the `plugins` cascade layer actually take effect, and place it where it is safe: between Tailwind's `base` and `utilities` (Theme Contract 2.1).

  Two defects, one visible symptom (a remote plugin's landing page rendered without vertical padding, margins or heading size on deployments whose host build never generated those classes):

  - `@oc-mui/ui/postcss.config` loaded `@tailwindcss/postcss` pinned to a 2024 alpha (`0.0.0-oxide.4`). Vite picked that config up automatically, so the alpha ran in addition to `@tailwindcss/vite` and rewrote the compiled `@layer` statement, hoisting `plugins` below `base` — Tailwind's preflight reset then overrode every plugin utility. The alpha dependency is removed, the shell and playground ship no PostCSS config, and `@oc-mui/ui/postcss.config` stays as a deprecated empty config for one major cycle.
  - The declared order (`plugins` after `utilities`) was never in effect and is unsafe: a plugin ships a complete Tailwind sheet, and its plain `.hidden` would beat the host's `md:block` on the sidebar wrapper. The new order `theme, base, plugins, components, utilities` lets plugin utilities beat preflight while host utilities keep precedence on class-name collisions; a plugin escalates its own responsive variants with Tailwind's `!` modifier. Documented in `docs/extend/styling.md`; the loader's comment follows.

- Updated dependencies
- Updated dependencies [3b40cfc]
- Updated dependencies [31c19e7]
- Updated dependencies [9db8ada]
- Updated dependencies [3f6bf7d]
- Updated dependencies [2fbe7c9]
- Updated dependencies [a007934]
- Updated dependencies [a36e731]
- Updated dependencies [2044d7f]
  - @oc-mui/plugin-system@1.2.0
  - @oc-mui/utils@1.2.0

## 1.0.1

### Patch Changes

- Updated dependencies [4451b10]
- Updated dependencies [1234904]
- Updated dependencies [ca4f8f6]
- Updated dependencies [ed4a3d8]
  - @oc-mui/utils@1.1.0
  - @oc-mui/plugin-system@1.1.0
