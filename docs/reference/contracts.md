# Public Contracts

> **Reference — look it up, don't read it through.** This page is the frozen list of what a plugin may rely on, consulted a section at a time. Task-shaped guidance lives under [Extend](../extend/index.md) and [Contribute](../contribute/index.md).

**Status:** Frozen baseline for the 1.x plugin API.
**Last Updated:** 2026-11-06

This document lists everything a third-party plugin author or downstream app may rely on. Anything not listed here is internal and may change without notice.

There are **six contracts**:

1. [Plugin Manifest Contract](#1-plugin-manifest-contract) - the shape of `plugin.json`.
2. [Plugin Runtime API Contract](#2-plugin-runtime-api-contract) - what a plugin receives from the host at runtime and the API version semantics.
3. [Theme Contract](#3-theme-contract) - CSS tokens and rules for styling.
4. [Config Contract](#4-config-contract) - how plugins declare and consume configuration (full model: [Configuration model](./configuration.md)).
5. [Shared Runtime Dependencies](#5-shared-runtime-dependencies) - which packages the host provides to every plugin, and which majors are in force.
6. [GraphQL Operation Naming](#6-graphql-operation-naming) - how plugins name their GraphQL operations and fragments to avoid cross-plugin collisions.

Each contract has its own version. Breaking changes to any of them require a major version bump of `@oc-mui/plugin-system`.

The Manifest and Runtime API contracts are **mechanically verified** by the contract-test harness in [`@oc-mui/plugin-testing`](../../packages/plugin-testing/README.md); see [`docs/contribute/testing.md`](../contribute/testing.md) for the test pyramid and harness usage.

## 1. Plugin Manifest Contract

**Authoritative schema:** [`packages/plugin-system/src/schemas/plugin.schema.json`](../../packages/plugin-system/src/schemas/plugin.schema.json)
**Runtime validator:** [`packages/plugin-system/src/utils/pluginMetadataValidator.ts`](../../packages/plugin-system/src/utils/pluginMetadataValidator.ts)
**Contract version:** 1.2 (optional presentational fields added 2026-11-05; see the changelog; `PLUGIN_API_VERSION` in [`packages/plugin-system/src/apiVersion.ts`](../../packages/plugin-system/src/apiVersion.ts) is `"1.2.0"`)

The JSON Schema at the path above is the single source of truth. The runtime validator enforces the subset needed for loading; the schema is what editors and the registry validate against.

**Two accepted shapes of the same manifest.** The schema describes one file, but it is read by two consumers that look at different parts of it:

- **Single-module manifest** — the shape `pnpm create-plugin` scaffolds and the contract-test harness reads (`readPluginManifest` in `@oc-mui/plugin-testing`). The plugin is one bundle; `extensionPoints: string[]` (manifest 1.1) declares what `initialize()` populates, and `i18nNamespaces` / `locales` sit at the top level.
- **Multi-module manifest** — the same file with a `modules[]` array, used by organisation plugins that ship several independently activatable units (an app, a sidebar, a footer, …) in one JAR. Each entry carries `id`, `type`, `entry` (required) plus optional `css`, `locales`, `i18nNamespaces`; top-level `locales` / `i18nNamespaces` act as defaults for every module. The backend's `PluginBundleTracker` (`backend/management-config`) turns each entry into one line of `plugins.json`, with the id `<manifest id>/<module id>` and the name `<manifest name>:<module type>`. When `modules[]` is present the root-level `entry`, `css` and `type` are ignored.

Both shapes validate against the schema and both load at runtime through the same loader; the contract test only exercises the first (one `index.ts` per harness run). A multi-module plugin can still ship a contract test per module by pointing a harness at each module's entry.

**Stability rules:**

- **Required fields** (`id`, `name`, `version`, `description`, `author`, `namespace`) are frozen. They will not be removed or semantically changed within the 1.x API.
- **Optional fields** may gain new entries in minor versions. Existing field semantics will not change.
- **Presentational fields** (`icon`, `tagline`, `accentColor`, `screenshots`) are reserved for marketplace display and are never read by the loader.
- Removing or renaming any documented field is a **major** change.
- Adding a new enum value to `category` is a **minor** change; removing one is **major**.
- Adding a new top-level field requires both: (a) schema update, (b) runtime validator update, (c) documentation in this file's changelog.

## 2. Plugin Runtime API Contract

**Authoritative entry point:** `@oc-mui/plugin-system` package's `"."` export.
**Contract version (`apiVersion`):** 1.2 — the host constant `PLUGIN_API_VERSION` in [`packages/plugin-system/src/apiVersion.ts`](../../packages/plugin-system/src/apiVersion.ts) is the source of truth.

### Plugin interface

A plugin, in code, implements the shape:

```ts
interface Plugin {
  name: string;
  version: string;
  dependencies?: string[];
  order?: number;
  initialize?(manager: PluginManager): void | Promise<void>;
  activate(): void;
  deactivate(): void;
}
```

This interface is frozen for 1.x. Adding new optional members is minor; adding required members, removing members, or changing signatures is **major**.

### `apiVersion` in `plugin.json`

`apiVersion` declares the **minimum** plugin-runtime-API version the plugin requires. The check (`checkApiVersionCompatibility` in [`packages/plugin-system/src/apiVersion.ts`](../../packages/plugin-system/src/apiVersion.ts)) refuses to load a plugin when the required **major differs from the host's major in either direction**, or when the required **minor is higher than the host's minor** (the plugin asks for features this host lacks).

Examples:

| Plugin's `apiVersion` | Host API | Load? |
|-----------------------|----------|-------|
| `1.0.0`               | `1.3.0`  | yes   |
| `1.2.0`               | `1.3.0`  | yes   |
| `1.4.0`               | `1.3.0`  | no (plugin asks for a newer minor than the host provides) |
| `2.0.0`               | `1.3.0`  | no (major mismatch) |
| `0.9.0`               | `1.3.0`  | no (major mismatch — the major must match exactly, in both directions) |
| (absent)              | `1.3.0`  | yes — treated as `"1.0.0"` and gated by the same rules as any explicit value |

The host exposes its own API version via a constant `PLUGIN_API_VERSION` exported from `@oc-mui/plugin-system`. Version bumps follow semver:

- **Patch:** no behaviour change observable to plugins.
- **Minor:** new capabilities, new optional inputs, new exports; existing plugins still work unchanged.
- **Major:** a removal or a behaviour change that could break an existing plugin.

To rely on features newer than 1.0, declare the minor you need in `apiVersion` itself (e.g. `"1.1.0"`). `workspaceDependencies` is a different mechanism — it declares shared-runtime package majors ([§5](#5-shared-runtime-dependencies)) and is parsed major-only, so it cannot pin an API minor.

### Public API surface

The `"."` export of `@oc-mui/plugin-system` is the public surface. These members are **frozen** for 1.x:

| Member              | Kind                             |
|---------------------|----------------------------------|
| `Plugin`            | interface                        |
| `PluginManager`     | interface                        |
| `createPluginManager` | factory — the only public way to obtain a `PluginManager` |
| `createPlugin`      | factory                          |
| `PluginProvider`    | React component                  |
| `PluginComponent`   | React component                  |
| `ComponentResolver` | React component                  |
| `useRegistry`       | React hook                       |
| `createObjectRegistryPlugin` | factory (built-in infrastructure plugin) |
| `createAppRegistryPlugin` | factory (built-in infrastructure plugin) |
| `createRendererPlugin` | factory (built-in infrastructure plugin) |

The complete export list is snapshotted in [`packages/plugin-system/etc/plugin-system.api.md`](../../packages/plugin-system/etc/plugin-system.api.md) (regenerated by `pnpm api-check`); the table above is the frozen subset.

**Resolved (2026-08-12):** the `"./src/*": "./src/*"` escape hatch that used to leak internals has been removed — the package's `exports` field exposes only `"."`.

Any other module path (subpath imports, deep imports into `src/`) is **not** public and may change.

### Tab-scoped previews and pauses

One browser tab can deviate from the deployment's plugin selection without touching the config and without affecting anyone else:

| | Effect at the load gates | API |
|-|-|-|
| **Preview** | A namespace that is present but switched off is treated as enabled. | `readPluginPreviews`, `writePluginPreviews`, `addPluginPreview`, `removePluginPreview` |
| **Pause** | A namespace that is enabled is skipped. A pause wins over a preview and over a local override. | `readPluginPauses`, `writePluginPauses`, `addPluginPause`, `removePluginPause` |

Both lists live in `sessionStorage`: they survive a reload of the tab and die with it, so neither can be mistaken for an installation. The shell reads them once per boot and honours them for bundled, JAR and local plugins, so a change takes effect on the next reload. A preview fetches nothing: only plugins already present on the deployment can be previewed. Bundled `<namespace>:config` plugins register before these lists are read and are not affected.

This is a convenience of the client, not access control. Anyone can edit their own tab's storage, so what a plugin may do stays decided by `requiredRoles` and by the backend. Use the functions rather than the storage keys.

## 3. Theme Contract

**Authoritative document:** [`plugins/styling.md`](../extend/styling.md).
**Contract version:** 3.0

### Summary of guarantees

- The **semantic CSS tokens** listed in the styling contract are stable across 1.x. Adding new tokens is **minor**; removing or renaming is **major**.
- The **CSS layer order** (`theme, base, ui, plugins, components, utilities`, declared in [`packages/ui/src/styles/globals.css`](../../packages/ui/src/styles/globals.css)) is stable. The `ui` layer belongs to `@oc-mui/ui` and has two parts in a fixed order, `ui.parts` then `ui.style`; plugins do not write into it.
- The **plugin CSS layering rule** is stable: remote/JAR plugin stylesheets are loaded into the `plugins` cascade layer (`@import … layer(plugins)`, done by `@oc-mui/remote-plugin-loader`). Cascade-layer order — not stylesheet load order — determines precedence: plugin utilities beat the host's `base` (preflight) layer, the host's `utilities` layer beats plugin utilities where class names collide (so host chrome never depends on a plugin's sheet), a plugin escalates a colliding rule on its own DOM with `!important` (Tailwind's `!` modifier), and the host's design tokens stay unlayered and therefore always win. Full model: [`plugins/styling.md`](../extend/styling.md#load-order).
- **The look of a moved base component sits in the `ui` layer.** The components move one at a time ([ADR-004](./decisions/004-component-look-as-role-stylesheet.md)); the button is the first. For a moved component, a class passed by a caller and a rule of a plugin's stylesheet beat the component's own look in every state, without `!important`. Its marks (`cn-button`, `cn-button-variant-…`, `cn-button-size-…`) are stable; the utility classes it used to carry are gone and were never part of this contract.
- **A plugin's stylesheet ships no Tailwind preflight.** It is loaded above the `ui` layer, so a reset in it would wipe the look of the moved components. `expectNoPreflight()` of `@oc-mui/plugin-testing` checks it.
- **Roles and shared measures are a preview, not yet a guarantee.** A moved component reads the names listed in [Roles and shared measures](./roles.md), each with the default look as its fallback. The names can still change until the move is complete; from then on adding one is **minor**, renaming or removing one is **major**. A theme that sets tokens only is not affected.
- Orgs provide themes by **overriding token values only** (via CSS custom properties under `:root` and `.dark`). They must not rely on targeting internal class names.
- **Appearance axis (light/dark/system) is shell-provided and orthogonal to the org theme.** The shell mounts an appearance provider and a header toggle; it applies a `.dark` class on `<html>` that activates the dark token block. A theme should define **both** `:root` (light) and `.dark` (dark) so it looks right in either appearance — the `.dark` block is no longer optional in practice.
- Plugins must not emit hardcoded color, font, or spacing literals. This will become lint-enforced in Phase 4.

## 4. Config Contract

**Authoritative spec:** [Configuration model](./configuration.md) — full layer model, loader phases, and the `definePluginConfig` / `useConfig` reader API.
**Contract version:** 1.0 (stabilized at the end of Phase 2b).

What the core promises plugin authors and downstream apps:

- **Stable core keys:**
  - `config.app.theme: string`
  - `config.app.locale: string`
  - `config.app.enabledPlugins: string[]` — flat namespace list; ship filter.
  - `config.plugins[pluginId]` — opaque per-plugin section; plugins own the sub-shape.
- **Stable runtime switch:** `config.plugins[<namespace>].enabled?: boolean`. The shell loader reads it from the raw slice (before Zod validation), looked up by the plugin's **namespace**, not its id, and skips a bundled, JAR or `.local-plugins` plugin when it is `=== false`, unless the namespace is previewed in that tab (see [§2](#tab-scoped-previews-and-pauses)). Where a plugin's id and namespace differ, the switch sits in another slice than its settings ([Configuration model](./configuration.md#ship-filter-enabledplugins-and-runtime-switch-enabled)).
- **Stable layered merge order:** `app:config:defaults` ⊕ (`defaultConfig` ⊕ `config.json`) ⊕ `app:config`. Both the React hook and the sync snapshot apply the same order in dev and prod.
- **Stable reader surface:** `definePluginConfig({ id, schema, defaults })` from `@oc-mui/query` returns a reader with `{ id, schema, defaults, register, use, read }`. The reader signature is frozen for 1.x.

Breaking changes to any of these are **major**. Adding new optional top-level keys to `AppConfig.app` is **minor**. Adding new methods to the reader is **minor**. Removing or renaming anything is **major** and requires an ADR.

**Not part of the contract:**

- The exact shape of any individual plugin's slice (owned by that plugin, documented in its `src/config.ts`).
- The specific default namespaces in `enabledPlugins` — those ship as a sensible OSS default and may change.
- The internal representation of the `plugins` registry extension points (`app:config`, `app:config:defaults`).

## 5. Shared Runtime Dependencies

**Authoritative source:** [`packages/plugin-system/src/sharedRuntime.ts`](../../packages/plugin-system/src/sharedRuntime.ts) (`SHARED_RUNTIME_MAJORS`).
**Contract version:** 1.1.

The host loads exactly one copy of certain packages into the page and shares them with every plugin via `window.__SHARED_MODULES__`. Plugins must consume the host's copy — bundling a different major into the plugin's own `.mjs` causes two React contexts in the same tree, broken hooks, and mismatched `@oc-mui/*` types.

### What the host promises

Each name below is shared at the specified major. Patches and minors of a shared dep may roll forward within the same major without breaking the contract.

| Dependency | Major |
|------------|-------|
| `react` | 19 |
| `react-dom` | 19 |
| `react/jsx-runtime` | 19 |
| `lucide-react` | 0 |
| `zod` | 4 |
| `@oc-mui/plugin-system` | 1 |
| `@oc-mui/app-runtime` | 1 |
| `@oc-mui/ui` | 1 |
| `@oc-mui/query` | 1 |
| `@oc-mui/router` | 1 |
| `@oc-mui/i18n` | 1 |
| `@oc-mui/utils` | 1 |
| `@oc-mui/store` | 1 |
| `@oc-mui/ui-config` | 1 |

The runtime list is exported as `SHARED_RUNTIME_MAJORS` from `@oc-mui/plugin-system`. **Known gap:** it is *not* identical to `SHARED_MODULE_NAMES` in [`@oc-mui/remote-plugin-loader`](../../packages/remote-plugin-loader/src/transform.ts), the list of imports the loader actually rewires to `window.__SHARED_MODULES__`. Two entries — `@oc-mui/store` and `@oc-mui/ui-config` — pass the compatibility gate but are **not** rewired, so a plugin importing them ends up bundling its own copy; do not rely on them being host-provided. `@oc-mui/ui` is rewired only through its subpaths (`@oc-mui/ui/components`, `@oc-mui/ui/components/icons`, `@oc-mui/ui/lib`, `@oc-mui/ui/lib/utils`), never the bare specifier.

**Known drift (since v20.1.0):** the published majors of three entries no longer match the table. `@oc-mui/ui`, `@oc-mui/query` and `@oc-mui/ui-config` ship as **2.x** on npm (and in this workspace), while the table — and therefore the gate — still says **1**. Lifting the three entries to 2 is a major bump of `@oc-mui/plugin-system` (see *Versioning rules* below) and will be bundled with the next planned host major instead of shipping on its own. Until then a plugin that compiles against `@oc-mui/ui@^2` or `@oc-mui/query@^2` must **not** declare those names in `workspaceDependencies`: a `^2` declaration is rejected by the gate (`"Plugin requires @oc-mui/ui major 2, host provides 1"`), and a `^1` declaration would be a lie. Leave them out — the loader still rewires the imports to the host's copy, the declaration only feeds the gate — and declare the entries whose majors do match (`react`, `@oc-mui/plugin-system`, `@oc-mui/utils`, `@oc-mui/router`, `@oc-mui/i18n`). The scaffold templates follow this rule. Re-add the three names once the table reads 2. The same host major also lifts `lucide-react` from 0 to 1 (the 1.x line is deliberately not adopted before that); both steps are tracked in [#505](https://github.com/academic-moodle-cooperation/management-ui/issues/505).

### What plugins must do

Declare every shared dep the plugin actually imports in `workspaceDependencies` in `plugin.json`. The lower-bound major of each range must match the host's major for that dep.

```jsonc
{
  "workspaceDependencies": {
    "react": "^19.0.0",
    "@oc-mui/plugin-system": "^1.0.0",
    "@oc-mui/ui": "^1.0.0"
  }
}
```

Compatibility is checked at load time by `checkSharedDependencyCompatibility` (exported from `@oc-mui/plugin-system`). A plugin whose declared major doesn't match the host's is rejected by the loader with a clear `"Plugin requires <name> major X, host provides Y"` error. All three loader paths funnel through this one function: the **marketplace** (via `securityService.checkVersionCompatibility`, which now delegates to it), the **`.local-plugins/` dev** path, and the **JAR** path (both via `passesSharedDependencyGate` in [`apps/shell/src/services/sharedDepsGate.ts`](../../apps/shell/src/services/sharedDepsGate.ts), called from the shell's `PluginInitializer`). A plugin that declares no `workspaceDependencies` is not gated.

### Versioning rules

- **Minor** of `@oc-mui/plugin-system`: adding a new name to `SHARED_RUNTIME_MAJORS`. Existing plugins keep working — they just opted out of the new shared dep and continue to bundle it themselves.
- **Major** of `@oc-mui/plugin-system`: bumping any entry's major (e.g. host adopts React 20), or removing a name. Plugins compiled against the old major are cleanly rejected by the loader.

Removing a name has the same effect as bumping its major from the plugin's perspective — the dep stops being host-provided.

### Not part of the contract

- The exact patch/minor of any shared dep beyond the major. Hosts may roll forward within a major and plugins must not pin to a specific patch.
- Other packages the host happens to use internally. The contract list is exhaustive — `lodash`, `date-fns`, `axios`, etc. are *not* shared and a plugin that needs them must bundle them.

### Enforcement across the three loader paths

All loader paths now share the canonical `checkSharedDependencyCompatibility`:

- **Marketplace** — `securityService.checkVersionCompatibility` (in `plugins/admin-marketplace/`) is now a thin adapter over the canonical function, mapping its result to the marketplace's `{ valid, error, warnings }` shape. Both the install-time load gate and the UI compatibility badge go through it, so they can't diverge.
- **`.local-plugins/` dev** — the dev server surfaces each plugin's `workspaceDependencies` (read from `plugin.json`) into `/local-plugins/manifest.json`, and the shell gates each entry via `passesSharedDependencyGate` before loading.
- **JAR** — the shell applies the same gate to entries from the backend's `plugins.json`. The gate is a no-op until the backend includes `workspaceDependencies` per plugin in `plugins.json` (the shell types are forward-compatible and read it when present); that backend step is tracked in [`operations/open-followups.md` §5.3](https://github.com/academic-moodle-cooperation/management-ui/blob/develop/docs/reference/open-followups.md#53-shared-npm-deps-version-locking).

## 6. GraphQL Operation Naming

**Contract version:** 1.0.

GraphQL operations and fragments declared in a plugin (or in `@oc-mui/query` for shared core operations) must be prefixed with the plugin's namespace, converted to PascalCase. The rule keeps plugin authors from accidentally colliding on operation/fragment names — and gives operators a way to attribute backend load and errors per plugin.

### The rule

For every `query`, `mutation`, `subscription`, and `fragment` you declare in a `gql\`\`` template literal or `.graphql` file:

```
<PascalCaseNamespace><OperationName>
```

The PascalCase namespace is mechanically derived from the kebab-case `namespace` field in `plugin.json` (or in the `createPlugin({ namespace })` call). For shared operations that live in `@oc-mui/query` itself (not in any one plugin), the prefix is `Mui`.

| Plugin `namespace` | Prefix | Example operation | Example fragment |
|--------------------|--------|-------------------|------------------|
| `core` *(see below)* | `Core` | `CoreGetSomething` | `CoreSomethingFields` |
| `episodes` | `Episodes` | `EpisodesGetEpisodeDetails` | `EpisodesEpisodeFields` |
| `series` | `Series` | `SeriesGetMySeries` | `SeriesSeriesFields` |
| `upload` | `Upload` | `UploadGetWorkflows` | `UploadWorkflowFields` |
| `org-a` | `OrgA` | `OrgAGetCourseList` | `OrgACourseListEntry` |
| `my-plugin` | `MyPlugin` | `MyPluginGetSomething` | `MyPluginThingFields` |
| `@oc-mui/query` (shared) | `Mui` | `MuiGetMyEvents` | `MuiCurrentUserFields` |

**Note** on the `core` namespace: there is no single `plugins/core*/` plugin that owns "everything shared". Each core plugin (`episodes`, `series`, `upload`, `admin-marketplace`, …) uses its own namespace. Operations that genuinely live in shared infrastructure (the `@oc-mui/query` package) use `Mui`. Reserve `Core` for the `plugin-core` plugin itself.

### What this enforces

1. **No fragment-name collisions.** GraphQL Codegen reads every `gql\`\`` template across the workspace and emits one big union of typed hooks/fragments. Two plugins each declaring `fragment EpisodeFields` either fail the build or silently overwrite each other depending on file order. Prefixing eliminates the class.
2. **Server-side attribution.** Backend logs and Apollo Studio identify operations by name. `EpisodesGetMyEvents` tells the ops team which plugin issued the call; `GetMyEvents` doesn't.
3. **Cache isolation.** TanStack Query keys are derived from operation names. Two same-named operations with different shapes would compete for the same cache entry; prefixing avoids it.
4. **Future-proofing.** As more plugins ship the cost of "we'll rename it later" rises sharply. The fewer violators, the cheaper the migration.

### What it doesn't cover

- **Schema field and type names.** `type Episode`, `field events: [Event]` — owned by the Opencast backend schema, not the client. Not in this contract.
- **Variables.** Operation variables (`$limit`, `$offset`) are scoped to the operation; collisions are impossible.
- **Internal client-side helpers** that aren't real GraphQL operations.

### Enforcement

**Mechanical: an ESLint rule** (`local/graphql-operation-naming` in [`@oc-mui/eslint-config`](../../packages/eslint-config/rules/graphql-operation-naming.js)) parses every `.graphql` file and every `gql\`\`` template literal inside `.ts` / `.tsx`, walks up to find the owning plugin's `plugin.json` (or detects shared-core via the `packages/query/` path → `Mui` prefix), and fails the lint pass on any operation or fragment that doesn't start with the expected prefix.

Every operation and fragment in [`packages/query/src/queries.graphql`](../../packages/query/src/queries.graphql) now carries the `Mui` prefix. Two inline `gql\`\`` operations elsewhere were renamed in the same migration: `MuiGetCurrentUser` in `packages/query/src/hooks/useGetCurrentUser.ts`, and `plugins/core-upload/` deleted its duplicate inline query and now consumes the central `MuiGetMySeriesNameAndIdDocument` from `@oc-mui/query`. No grandfathered disables remain — `git grep "eslint-disable-next-line local/graphql-operation-naming"` returns zero hits in source.

### Versioning rules

- **Minor**: relaxing the convention (allowing additional valid forms). No plugin breaks.
- **Major**: tightening (e.g. mandating that the namespace also appears in `subscription` names if subscriptions are ever supported), or changing the casing convention. Plugins compiled against the old rule fail lint and must rename.

The contract version lives in this document. A bump is recorded in the changelog at the bottom.

## Contract Change Process

Changing any contract requires:

1. A PR with a dated changelog entry appended to this document.
2. A matching entry in the changeset for the affected package (Phase 5).
3. If it is a major bump, an ADR explaining the break and a migration note in the affected package's `CHANGELOG.md` (the policy: [Releases & versioning → Deprecations](../contribute/release.md#deprecations)).
4. CI gate: the API Extractor snapshot (Phase 5) must be updated in the same PR.
5. If the version of the Manifest, Theme or Config contract changes, the same number in [`contractVersions.ts`](../../packages/ui/src/components/DefaultLandingPage/contractVersions.ts), which feeds the version pills on the default landing page. The Runtime API pill follows `PLUGIN_API_VERSION` by itself. A unit test next to that file compares all four with this page.

No contract change is allowed without the changeset - plugins cannot cope with silent breaks.

## Changelog

- **2026-12-18:** Documentation errata — no contract change (Config stays 1.0). The runtime switch is `config.plugins[<namespace>].enabled`: the loader has looked it up by namespace on every path since the switch reached the JAR and `.local-plugins` paths (2026-11-07), and the 2026-04-17 entry's `config.plugins[pluginId].enabled` is read that way. The Config Contract now names the namespace, and the [Configuration model](./configuration.md) documents where each load path takes the namespace from and how far a local override reaches. Loader robustness changes in the same release (an async `initialize()` of a remote plugin is waited for, the overlays of one load pass merge in manifest order) change no contract.
- **2026-12-10:** Theme Contract bumped to 3.0 (major). The look of the first base component, the button (`Button`, `buttonVariants()`), moved from utility classes into a stylesheet in the cascade layer `ui.parts` ([ADR-004](./decisions/004-component-look-as-role-stylesheet.md)). The default look is unchanged. What a plugin can observe: (1) a class passed to a button now wins in every state, where the button's own `hover:`, `focus-visible:`, `aria-invalid:` and `dark:` utilities used to beat it; (2) the button no longer carries its look as utility classes, so a selector that aimed at one of them stops matching (select on `cn-button…` instead); (3) a plugin stylesheet that ships Tailwind's preflight resets the button, because it is loaded above the `ui` layer. New in `@oc-mui/plugin-testing`: `expectNoPreflight()`. New, as a preview without a stability guarantee: 35 roles and 11 shared measures the button reads ([Roles and shared measures](./roles.md)). Component props are unchanged; `buttonVariants()` keeps its signature and returns the marks instead of utility classes.
- **2026-12-09:** Theme Contract bumped to 2.2 (minor). A new cascade layer `ui`, split into `ui.parts` and `ui.style`, is declared between `base` and `plugins` (`theme, base, ui, plugins, components, utilities`). The order of the existing layers among themselves is unchanged, and the layer is empty: no component's look has moved into it yet, so nothing renders differently. It is the place the look of the base components moves to ([ADR-004](./decisions/004-component-look-as-role-stylesheet.md)); from there a plugin's stylesheet and a caller's utility class beat a component's own look in every state.
- **2026-11-23:** No contract change (Theme stays 2.1, Config stays 1.0). New optional `app.darkMode` key (default `true`): `false` pins the light appearance and hides `ThemeModeToggle`. `useThemeMode()` gains `darkModeEnabled`, and `setTheme` does nothing while it is `false`. The key is not added to the Config Contract's stable core keys. A theme should still ship both `:root` and `.dark`, because dark mode stays on by default.
- **2026-11-06:** Bug fix — no contract change. The §4 runtime switch now holds on the JAR and `.local-plugins` paths too, as this document always said: the shell had applied it to bundled plugins only. For that, phase 1 of those paths loads declared config plugins only, which is what [Distribution](../extend/distribution.md) described. §4 now names the lookup key, the namespace. [Architecture](./architecture.md), [Releases & versioning](../contribute/release.md) and [Host upgrades](../extend/host-upgrades.md) no longer call every observable change major: only a breaking one is, as the per-contract rules here already said.
- **2026-11-06:** Plugin Runtime API bumped to 1.2 (minor), `PLUGIN_API_VERSION` is `"1.2.0"`. New exports for tab-scoped previews and pauses (see [§2](#tab-scoped-previews-and-pauses)), and the object registry builtin gains `registry.getTypes`. Existing plugins are unaffected.
- **2026-11-05:** Plugin Manifest Contract bumped to 1.2 (minor). Two optional, presentational fields join `icon` and `screenshots`: `tagline` (one-line pitch, ≤ 120 chars) and `accentColor` (any CSS color for the marketplace tile/artwork). They are reserved for marketplace display. The runtime validator type-checks `icon`, `tagline` and `accentColor` as strings when present; no loader behaviour changes.
- **2026-11-02:** Documentation errata — no contract change. §5 now records the **known drift** between `SHARED_RUNTIME_MAJORS` (still 1 for `@oc-mui/ui`, `@oc-mui/query`, `@oc-mui/ui-config`) and the published 2.x majors of those packages, and tells plugin authors to leave the three names out of `workspaceDependencies` until the table is lifted (a `@oc-mui/plugin-system` major, bundled with the next host major). The `pnpm create-plugin` templates no longer declare `@oc-mui/ui`.
- **2026-10-28:** Shared Runtime Dependencies Contract bumped to 1.1 (minor). `zod` (major 4) joins `SHARED_RUNTIME_MAJORS`, `SHARED_MODULE_NAMES` and the plugin build's default externals: `definePluginConfig` takes a zod schema, so plugins already had to agree with the host on zod; now they consume the host's copy instead of bundling their own. Plugins built before this keep working (same major). §1 now documents the two accepted manifest shapes (single-module with `extensionPoints`, multi-module with `modules[]`); no schema change.
- **2026-10-13:** Theme Contract bumped to 2.1 (minor). The `plugins` cascade layer moves from *after* `utilities` to *between* `base` and `utilities` (`theme, base, plugins, components, utilities`). The 2.0 guarantee "plugin utilities win on the plugin's own DOM" was never in effect: a stray `@tailwindcss/postcss` alpha in the host's PostCSS config rewrote the compiled `@layer` statement and put `plugins` *below* `base`, so plugin utilities lost to the preflight reset (production landing page without padding or heading size). Placing `plugins` last, as declared, breaks host chrome instead — a plugin's plain `.hidden` beats the host's `md:block` on the sidebar. The new order makes plugin utilities beat preflight while host utilities keep precedence on collisions; plugins escalate their own responsive variants with `!important`. The PostCSS config is gone from the host apps and `@oc-mui/ui/postcss.config` is a deprecated no-op.
- **2026-04-16:** Initial freeze. Manifest 1.0, Runtime API 1.0, Theme 2.0, Config 0.9 (pre-stable).
- **2026-04-17:** Config Contract promoted to 1.0. Stable keys: `app.theme`, `app.locale`, `app.enabledPlugins`, `config.plugins[pluginId]`, `config.plugins[pluginId].enabled`. Layered merge order (`app:config:defaults` ⊕ base ⊕ `app:config`) and the `definePluginConfig` reader API are now frozen for 1.x. See [Configuration model](./configuration.md).
- **2026-04-17:** Manifest Contract bumped to 1.1 (minor). New optional field `extensionPoints: string[]` on the top-level manifest, consumed by the contract-test harness in `@oc-mui/plugin-testing` and reserved for marketplace tooling. Runtime loader behaviour is unchanged, so existing 1.0 manifests remain valid. Host `PLUGIN_API_VERSION` bumped from `1.0.0` to `1.1.0` accordingly. Plugin-system now also exports `validatePluginMetadata` and the `PluginContext` React context so that tooling can validate manifests and inject a pre-configured `PluginManager` without reaching into `src/`.
- **2026-05-13:** Shared Runtime Dependencies Contract 1.0 added. New section [§5](#5-shared-runtime-dependencies) formalises the list of host-provided packages (`SHARED_RUNTIME_MAJORS` in `@oc-mui/plugin-system`) and the rule that a plugin's `workspaceDependencies` lower-bound major must match the host's. New helpers `checkSharedDependencyCompatibility` and `parseRangeMajor` are exported from `@oc-mui/plugin-system`. The runtime check is **not yet wired** into the JAR loader or `.local-plugins/` discovery path — those follow-ups are tracked in [Open follow-ups](https://github.com/academic-moodle-cooperation/management-ui/blob/develop/docs/reference/open-followups.md#53-shared-npm-deps-version-locking). Existing plugins are unaffected; the contract is additive. *(Superseded: the check is now wired into all three loader paths — see [§5](#5-shared-runtime-dependencies).)*
- **2026-05-14:** GraphQL Operation Naming Contract 1.0 added. New section [§6](#6-graphql-operation-naming) mandates that every `query`/`mutation`/`subscription`/`fragment` declared in a plugin (or in `@oc-mui/query` for shared core operations) be prefixed with the plugin's namespace in PascalCase (`MuiGetMyEvents`, `EpisodesEpisodeFields`, …). Shipping with documentation + manual review only; an ESLint rule that fails CI on violations is the next planned follow-up. Existing operations in `packages/query/src/queries.graphql` are grandfathered and will be renamed in a follow-up batch — see [Open follow-ups](https://github.com/academic-moodle-cooperation/management-ui/blob/develop/docs/reference/open-followups.md#51-graphql-operation-naming-final-migration-of-legacy-operations). *(Superseded by the two 2026-05-15 entries below: the ESLint rule shipped and the legacy operations were renamed.)*
- **2026-05-15:** Enforcement for the GraphQL Operation Naming Contract is now mechanical. `@oc-mui/eslint-config` ships a new custom rule (`local/graphql-operation-naming`) that parses `.graphql` files and `gql\`\`` template literals inside `.ts` / `.tsx`, walks up to the nearest `plugin.json` (or detects `packages/query/` for shared-core), and fails the lint pass on any operation or fragment that doesn't carry the right PascalCase prefix. Legacy operations grandfathered with `# eslint-disable-next-line` comments which double as the migration tracker — final rename batch follows in 5.1c. *(Superseded by the next entry: the grandfather comments are gone.)*
- **2026-05-15:** Legacy GraphQL operations renamed (5.1c). All 33 operations and fragments in `packages/query/src/queries.graphql` now carry the `Mui` prefix (`MuiGetMyEvents`, `MuiCurrentUserFields`, etc.); the 2 inline `gql\`\`` operations in `packages/query/src/hooks/useGetCurrentUser.ts` and `plugins/core-upload/src/App.tsx` are likewise renamed (the latter now consumes the central `MuiGetMySeriesNameAndIdDocument` rather than defining a duplicate inline). Every `# eslint-disable-next-line local/graphql-operation-naming` grandfather comment is removed; the rule fires on every operation in the workspace without exception. 24 call-site files updated to use the renamed hooks / types.
- **2026-05-28:** `AppConfig` dead-field prune (OSS cleanup, pre-1.0). Removed `app.title`, `app.appTitle`, `app.version`, `app.organizationUrls`, `auth.tokenRefreshUrl`, and `api.timeout` from the type and `defaultConfig` — none had any reader in the workspace. **Not a Config Contract change:** the stable-key list in [§4](#4-config-contract) never included these fields, so the prune touches nothing frozen. The `[key: string]: unknown` index on `AppConfig` means a deployment `config.json` may still carry them without failing validation; they're simply ignored. A committed default `config.json` now lives at `apps/shell/public/ui/config/management-ui/config.json` (served locally in dev when no backend is configured, and shipped in the JAR), which is also what the [release test protocol §6](../contribute/test-protocol.md) edits.
- **2026-05-28:** Dark mode wired up + appearance axis formalised in the Theme Contract [§3](#3-theme-contract). The complete `.dark` token block in `globals.css` was previously unreachable; the shell now mounts a `next-themes` provider (`ThemeModeProvider`, exported from `@oc-mui/ui`) defaulting to the OS preference, with a Light/Dark/System header toggle (`ThemeModeToggle`), applying a `.dark` class on `<html>`. Appearance (light/dark/system) is **orthogonal** to the `app.theme` org branding; a theme should ship both `:root` and `.dark`. Additive to the Theme Contract (no token removed/renamed), so it stays 2.0. Plugin guidance in [`plugins/styling.md`](../extend/styling.md#dark-mode). *(The `next-themes` wrapper was replaced by an in-house provider on 2026-10-16, see below; the contract is unchanged.)*
- **2026-05-28:** Shipped showcase themes added (Oxford Navy, Modern Slate & Teal, Heritage Burgundy, Forest Sage). Each is a full design language — color, typography, radius, shadows, spacing — overriding only standard tokens, with light + dark, **system fonts only** (no web fonts, for GDPR/offline). They live at `apps/shell/public/plugins/themes/*.css`, served as raw CSS so both the marketplace and `app.theme` apply them in dev and the production build. The marketplace registry was pruned of the six dev-only `.local-plugins` entries.
- **2026-06-01:** Two more showcase themes added — **Aurora** (modern, vivid indigo, large radius, soft shadows, rounded geometric sans, relaxed spacing) and **Press** (editorial, high-contrast monochrome, zero radius, no shadows, bold borders, grotesque sans). Adapted from external design concepts; the concepts' Google-Fonts `@import`s were dropped in favour of GDPR-safe system stacks (SF Pro Rounded / Avenir for Aurora, Helvetica Neue / Arial for Press), keeping the **system-fonts-only** rule intact. Both ship light + dark and override only standard tokens (the concepts' non-contract `--heading-weight`/`--heading-spacing`/`--press-border-strong` tokens were removed as no reader exists). Same `apps/shell/public/plugins/themes/*.css` location and raw-CSS serving; no contract change (still Theme Contract 2.0).
- **2026-08-12:** Documentation errata — no contract change. Corrected this document against the code: Manifest and Runtime API contract versions read 1.1 (matching `PLUGIN_API_VERSION = "1.1.0"`); the frozen Runtime API table lists the real exports (`PluginManager` is an interface, `createPluginManager` obtains one, and the three built-ins are the `create*Plugin` factories — `objectRegistry`/`appRegistry`/`renderer` were never exported names); the `apiVersion` semantics match `checkApiVersionCompatibility` (major must match exactly, minor may not exceed the host's, absent = `"1.0.0"`); the `"./src/*"` export debt is marked resolved; the Theme Contract freezes the real `plugins` cascade layer (the previously documented `plugin-overrides` layer never existed) and the cascade-layer rule replaces the obsolete load-order rule; §5 lists `@oc-mui/app-runtime` and documents the `SHARED_RUNTIME_MAJORS` vs `SHARED_MODULE_NAMES` gap instead of claiming the lists are in sync. Superseded mid-list changelog entries are now marked as such.
- **2026-10-16:** `ThemeModeProvider` no longer wraps `next-themes`; `@oc-mui/ui` ships its own provider. Same observable behaviour — `.dark`/`.light` class and `color-scheme` on `<html>`, default `system` following the OS preference reactively, the choice persisted in `localStorage` under the unchanged key `theme` (existing users keep their setting), transitions suppressed while toggling — but no `<script>` is rendered inside the React tree, which React ≥ 19.2 reports as a console error. The shell's `index.html` now carries a tiny bootstrap that applies the class before React mounts (no first-paint flash). New public hook `useThemeMode()` (`@oc-mui/ui/components`) exposes `theme`, `resolvedTheme`, `systemTheme`, `setTheme`. Not a Theme Contract change (still 2.0). This unblocked lifting React to 19.3 — subsequently held at 19.2 because 19.3 regresses WebKit rendering speed (see open-followups §11).
