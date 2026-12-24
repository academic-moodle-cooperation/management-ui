# Architecture overview

> **Reference — look it up, don't read it through.** This page is the whole-system map: layers, boundaries, and where code lives. Task-shaped guidance lives under [Extend](../extend/index.md) and [Contribute](../contribute/index.md).

A pnpm + Turborepo monorepo with a plugin-first design. The shell is a thin runtime; everything users see comes from plugins.

## Three pillars

```
apps/                ← Shell + playground (deployed but not published)
packages/            ← Shared infrastructure (layered, lower never depends on higher)
plugins/             ← Built-in plugins (ship with the OSS repo)
.local-plugins/      ← Org or community plugins (gitignored, own repos, mounted at dev time)
```

The shell at `apps/shell/` is the only entry point. It boots `@oc-mui/plugin-system`, registers every built-in plugin from `plugins/index.ts`, optionally fetches a JAR `plugins.json` from the backend, and then runs the plugins. Routes, sidebar items, theme — all of it comes from plugin registrations.

## Package layers

```
┌─────────────────────────────────────────┐
│ Layer 3 — Application                   │
│   app-runtime, providers, vite-config,  │
│   ui-config                             │
├─────────────────────────────────────────┤
│ Layer 2 — Integration                   │
│   query, router, ui,                    │
│   remote-plugin-loader, plugin-testing  │
├─────────────────────────────────────────┤
│ Layer 1 — Foundation                    │
│   plugin-system, store, i18n            │
├─────────────────────────────────────────┤
│ Layer 0 — Core infrastructure           │
│   utils, typescript-config,             │
│   eslint-config, tailwind-config        │
└─────────────────────────────────────────┘
```

**The rule:** lower layers never depend on higher layers. Cross-layer breaks are caught by `eslint-plugin-boundaries` configured in [`@oc-mui/eslint-config`](../../packages/eslint-config/base.js). The layer ordering inside `package → package` is enforced by convention today — see [`operations/open-followups.md` §3.4](https://github.com/academic-moodle-cooperation/management-ui/blob/develop/docs/reference/open-followups.md#34-layer-ordering-inside-package--package).

## Plugin boundaries

| Location | What goes there | Ships with core? |
|----------|-----------------|------------------|
| `plugins/core*/` | Mandatory extension points and defaults | Yes |
| `plugins/admin-*/` | Optional shared plugins (currently the marketplace) | Yes |
| `plugins/example/` | Reference implementation for learning | Yes |
| `.local-plugins/<org>/` | Org-specific or private plugins (dev checkout) | No |
| External repos / JARs / CDN | Production org plugins and community plugins | No |

`plugins/index.ts` exports **only** core-shipped plugins. Org plugins are never added to it.

## The six contracts

The plugin runtime is split into six orthogonal contracts, all versioned independently. Frozen surfaces and the authoritative version numbers are listed in [Contracts](./contracts.md):

| Contract | What it specifies |
|----------|-------------------|
| Manifest | The fields in `plugin.json` |
| Runtime API | The `createPlugin`/`PluginManager` surface |
| Theme | Semantic CSS tokens, layer order |
| Config | The `AppConfig` layer model + `definePluginConfig` reader |
| Shared Runtime Dependencies | Which packages the host provides to plugins, at which majors |
| GraphQL Operation Naming | Namespace-prefixed operation and fragment names |

A breaking change to one of these contracts is **always major** for the affected package, even if Semver alone would say otherwise. Additive changes are minor; each contract spells out which is which.

## Plugin loading — two phases

The shell loads plugins in two phases to handle the chicken-and-egg of config-driven enablement:

1. **Phase 1: load `*:config` plugins.** They register `app:config` slices that include `app.enabledPlugins`.
2. **Phase 2: merge config and load the rest.** Merge order: `app:config:defaults` ⊕ base config ⊕ `app:config`. The merged `app.enabledPlugins` (ship filter) plus per-slice `config.plugins[<namespace>].enabled` (runtime switch) decide which remaining plugins activate. A single tab can deviate through a [preview or pause](./contracts.md#tab-scoped-previews-and-pauses).

Full model: [Configuration model](./configuration.md).

This is why a `.local-plugins/config/` plugin can declare `enabledPlugins: ["core", "admin", "org-a", ...]` and have org-a load even though core has never heard of it.

## Naming: `namespace:type`

Plugins are identified by a `namespace:type` pair.

- **`namespace`** — who provides the plugin. Lowercase kebab-case. Examples: `core`, `admin`, `episodes`, `org-a`, `org-b`, `my-org`.
- **`type`** — the role the plugin fills. Lowercase kebab-case. The vocabulary is open: the authoritative description (with the common values like `app`, `sidebar`, `footer`, `config`, `theme`) is the `type` field in [`plugin.schema.json`](../../packages/plugin-system/src/schemas/plugin.schema.json); the `PLUGIN_TYPES` export of `@oc-mui/plugin-system` carries structured metadata (extension points, examples) for the types that have it. Custom types are allowed for domain-specific plugins.

Keeping `namespace` and `type` identical between `plugin.json` and the `createPlugin({ namespace, type, ... })` call is a **convention, not an enforced rule** — `createPlugin` only rejects values containing colons, and the manifest validator does not cross-check against the code. Follow it anyway; tooling and humans assume it. Examples:

```
core:layout            # core extension-point slots
core:footer            # default footer implementation
org-a:footer          # org-a's footer override
org-a:landing-page    # org-a's landing page
admin:marketplace      # the marketplace plugin
```

The pair uniquely identifies the plugin in the runtime, the config, and the marketplace.

## Auto-generated files

| Path | Generated by | Hand-edit? |
|------|--------------|------------|
| `packages/ui/src/components/ui/` | `npx shadcn@latest add <name>` | Prettier-only — except `calendar.tsx`, a hand-maintained wrapper that owns the public `CalendarProps`, and every component whose look has moved into a stylesheet (today `button.tsx`, `input.tsx`, `textarea.tsx`, `label.tsx` and `checkbox.tsx`, each with its sheet in `src/styles/parts/`; see [The look of a component](../contribute/component-look.md)); do not regenerate those |
| `packages/query/src/gql-generated.ts` | GraphQL Codegen | No |
| `packages/*/etc/*.api.md` | `pnpm api-check` | No — commit the regenerated file |
| `packages/*/dist-types/` | `tsc --emitDeclarationOnly` | No |
| `packages/*/dist/` | `pnpm build` (per-package) | No |

To customize an auto-generated shadcn component, copy it to `src/components/custom/` and use the override extension points instead of editing the original.

## What lives where — quick map

| Source | Path |
|--------|------|
| The shell that hosts everything | [`apps/shell/`](../../apps/shell/) |
| The playground: the component gallery today, plugin previews later | [`apps/playground/`](../../apps/playground/) |
| The plugin runtime | [`packages/plugin-system/`](../../packages/plugin-system/) |
| Theme tokens | [`packages/ui/src/styles/globals.css`](../../packages/ui/src/styles/globals.css) |
| Plugin manifest schema | [`packages/plugin-system/src/schemas/plugin.schema.json`](../../packages/plugin-system/src/schemas/plugin.schema.json) |
| Test harness | [`packages/plugin-testing/`](../../packages/plugin-testing/) |
| Built-in plugins | [`plugins/`](../../plugins/) |
| Remote plugin loader (CDN, JAR) | [`packages/remote-plugin-loader/`](../../packages/remote-plugin-loader/) |

## See also

- [Contracts](./contracts.md) — the six frozen contracts.
- [Configuration model](./configuration.md) — the full config layer model.
- [`decisions/`](./decisions/001-plugin-system.md) — architecture decision records (ADRs).
- [`../extend/index.md`](https://github.com/academic-moodle-cooperation/management-ui/blob/develop/docs/extend/index.md) — the plugin-author entry point. (GitHub link — the page is deliberately excluded from the published docs site.)
- [`../../AGENTS.md`](../../AGENTS.md) — operational rules for plugin work (the author-facing pre-flight checklist).
