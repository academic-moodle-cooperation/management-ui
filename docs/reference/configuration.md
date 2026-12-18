# Configuration

> **Reference — look it up, don't read it through.** This page is the complete configuration model, consulted a section at a time. Task-shaped guidance lives under [Extend](../extend/index.md) and [Contribute](../contribute/index.md).

**Status:** Canonical. Supersedes the deleted `docs/CONFIG_ORDER.md` and
`docs/CONFIG_GENERATION.md`.
**Last updated:** 2026-11-06.
**Stability:** The layer model and the `definePluginConfig` API are
stable for the 1.x host. Plugin-side slice shapes are owned by each
plugin; see that plugin's `src/config.ts` for the Zod schema it commits
to. The Config Contract in
[Contracts](./contracts.md#4-config-contract) lists what the core
guarantees.

This document is the single source of truth for how configuration flows
through the shell and its plugins. Anything that used to live in
`CONFIG_ORDER.md` or `CONFIG_GENERATION.md` is either captured here or
intentionally dropped (those files described a build-time merge that no
longer exists; see the [Migration notes](#migration-notes) below).

## The shape

```ts
// packages/ui-config/src/types.ts
interface AppConfig {
  productionConfigUrl: string;
  productionAppPluginUrl: string;
  downloadBaseUrl?: string | undefined;
  matomo: MatomoConfig;
  app: {
    // Language the UI starts in. A default, not a lock: a user's own pick
    // from the language switcher is remembered and wins on later visits.
    channel?: string,
    tags?: string | string[],
    locale: string;
    HtmlDocumentTitle: string; // <title> of the document
    logoUrl?: string;
    orgLogoUrl?: string;
    faviconUrl?: string;
    theme: string;
    // `false` pins the light appearance and hides the header's
    // Light/Dark/System toggle. Default `true`.
    darkMode?: boolean;

    // Ship filter — only plugins whose namespace is listed here are
    // allowed to load at all. The default ships the OSS core plus two
    // integration hooks (`admin` for the bundled marketplace, `config`
    // for the `.local-plugins/config/` loader).
    enabledPlugins: string[];
  };
  // Where to send users to log in / out. Dev variants override when
  // running `pnpm dev`. See getting-started/configuration.md → Authentication.
  auth: {
    loginUrl: string;
    logoutUrl: string;
    loginUrlDev?: string;
    logoutUrlDev?: string;
  };

  // Opaque map of plugin-owned slices keyed by plugin id
  // (PluginsConfig = Record<string, unknown>).
  plugins: PluginsConfig;

  api: { baseUrl: string; graphqlEndpoint: string };

  // Deployments may carry extra top-level keys we don't model; they pass
  // through untyped rather than failing validation.
  [key: string]: unknown;
}
```

> **Pruned in the OSS cleanup (pre-1.0):** `app.title`, `app.appTitle`,
> `app.version`, `app.organizationUrls`, `auth.tokenRefreshUrl`, and
> `api.timeout` were removed — none had any reader in the codebase. They
> were never part of the [Config Contract](./contracts.md#4-config-contract)
> (which freezes only `app.theme`, `app.locale`, `app.enabledPlugins`,
> `config.plugins[id]`, and the merge order/reader), so this is not a
> contract break. A deployment `config.json` may still carry them — the
> `[key: string]: unknown` index keeps them from failing validation; they
> just aren't read.

### What the top-level keys mean

| Key | What it does                                                                                                                                                                                                                                 |
| --- |----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `productionConfigUrl` | Where the shell fetches `config.json` from. Default `/ui/config/management-ui/config.json`. Read from the **baked-in** `defaultConfig`, *not* from the fetched file — so a deployment cannot relocate its own config path via `config.json`. |
| `productionAppPluginUrl` | Where the shell fetches the deployed-plugin manifest (`plugins.json`).                                                                                                                                                                       |
| `downloadBaseUrl` | Optional base URL for media downloads.                                                                                                                                                                                                       |
| `matomo` | Matomo analytics settings (`enabled: false` by default).                                                                                                                                                                                     |
| `api` | API endpoints: `baseUrl`, `graphqlEndpoint`.                                                                                                                                                                                                 |
| `app.*` | Shell settings: `channel`,`tags` for setting the download channels in Opencast, `theme`, `darkMode`, `locale`, the `enabledPlugins` ship filter, and the branding keys `HtmlDocumentTitle`, `logoUrl`, `orgLogoUrl`, `faviconUrl`.                       |
| `auth.*` | Where the shell sends users to log in / out — see below.                                                                                                                                                                                     |
| `plugins[<id>]` | A per-plugin settings slice, owned by that plugin. The runtime switch `enabled` is read from `plugins[<namespace>]` instead — the same slice when id and namespace match, see [below](#ship-filter-enabledplugins-and-runtime-switch-enabled). |

`auth.loginUrl` / `auth.logoutUrl` apply in production; `auth.loginUrlDev` /
`auth.logoutUrlDev` are optional overrides used when running `pnpm dev`, and
**fall back to `loginUrl` / `logoutUrl` when unset**. The shipped defaults are
`/Shibboleth.sso/Login?target=/management-ui/` and
`/Shibboleth.sso/Logout?return=/management-ui/`. A `j_spring_security_*` URL
makes the shell render its own themed form and POST the credentials to
`/j_spring_security_check`; any other URL is redirected to verbatim. The
admin-facing version of this, with the Opencast-side wiring, is
[Configure → Login](../operate/configure.md#login).

The core knows **nothing** about individual plugin slices. Each plugin
owns the shape of `config.plugins[<id>]` and exposes a typed reader via
`definePluginConfig` (see below). The core only guarantees that the
`plugins` map is an object keyed by plugin id; everything else is
plugin territory.

## Layered merge

There are exactly three layers and one merge order. Both the React hook
(`useAppConfig`) and the sync snapshot (`getAppConfigSync`) compose the
same layers the same way, in dev and in prod:

```
  app:config:defaults          ← lowest,  plugin-contributed
       ⊕
  base = defaultConfig ⊕ config.json
       ⊕
  app:config                   ← highest, runtime overlays
```

- **`app:config:defaults`** is a registry extension point. Plugins
  register their slice defaults here inside `initialize()` (usually via
  `xxxConfig.register(manager)` — see below). Multiple plugins can
  contribute; entries are deep-merged in registration order.
- **`base`** is `defaultConfig` from `@oc-mui/ui-config` merged with
  the fetched `config.json` (deployments' customization file). When no
  `config.json` is configured the base is just `defaultConfig`.
- **`app:config`** is a second registry extension point used for
  runtime overlays — the `.local-plugins/config/` loader registers
  org-specific config here so per-deployment values can still override
  what individual plugins declared as defaults.

Merge behaviour (implemented in
[`packages/utils/src/deepMerge.ts`](../../packages/utils/src/deepMerge.ts)):

- **Objects:** deep-merged key by key.
- **Arrays:** replaced (never concatenated — predictable for lists like
  `enabledPlugins`).
- **Primitives:** replaced.
- **Undefined values:** skipped (so plugins can leave fields out of
  their defaults without nuking an overlay).

## Plugin-owned slices

Plugins declare their slice once with `definePluginConfig` and get back
a reader that bundles everything they need: the id, a Zod schema,
defaults, a `register(manager)` helper, a `use()` hook, and a
`read(config)` imperative accessor.

```ts
// plugins/core-episodes/src/config.ts
import { z } from "zod";
import { definePluginConfig } from "@oc-mui/query";

export const EPISODES_PLUGIN_ID = "episodes";

export const episodesConfigSchema = z.object({
  episodeInfo: z
    .object({ metadata: z.array(metadataFieldSchema).optional() })
    .optional(),
  // …
});

export const episodesConfigDefaults: z.infer<typeof episodesConfigSchema> = {
  /* … */
};

export const episodesConfig = definePluginConfig({
  id: EPISODES_PLUGIN_ID,
  schema: episodesConfigSchema,
  defaults: episodesConfigDefaults,
});
```

Registering defaults happens once in `initialize()`:

```ts
// plugins/core-episodes/src/index.ts
initialize(manager) {
  episodesConfig.register(manager);
}
```

Consuming the slice from a component:

```tsx
const cfg = episodesConfig.use();         // Zod-validated, typed slice
const metadata = cfg.episodeInfo?.metadata ?? [];
```

Or imperatively (outside React):

```ts
const cfg = episodesConfig.read(config);  // same validation, same fallback
```

Before validating, the reader deep-merges the raw slice **on top of the
plugin's registered defaults** (objects merge, arrays replace — the same
semantics as every other config layer). A deployment therefore only sets
the keys it wants to change; required fields it omits are satisfied by
the defaults. Without this, a partial override would fail the schema's
required-field checks and silently do nothing (#256).

If the merged slice still fails schema validation the reader logs a
single `plugin:<id> config validation failed` warning (with the Zod
issues attached) and returns the plugin's defaults. The shell keeps
rendering — a bad `config.json` key never crashes the app.

### Why not access `config.plugins[id]` directly?

Two reasons:

1. **Validation.** Direct reads bypass the Zod schema. Typos and stale
   keys from a hand-edited `config.json` would silently feed bogus
   values into the UI.
2. **Decoupling.** Every plugin should only read its own slice. If a
   plugin needs to know about another plugin's config (e.g. the
   `admin-marketplace` listing all plugins for its settings UI), the
   cross-plugin reader is that other plugin's *exported* reader
   object, not raw map lookup. That keeps ownership explicit and makes
   the "who reads what" graph tractable.

A lint rule that forbids `config.plugins[...]` outside
`definePluginConfig` was deferred from Commit 4 because the
`admin-marketplace` case still has to be designed. Until that rule
lands, treat direct reads as a review-time red flag.

## Creating a series

`plugins.series.seriesTable.createSeries` controls the Create Series button and the ways of creating a series it offers. Each way is a *variant* registered on the `series:create-series:variants` extension point; `core-series` registers the plain metadata form as `default`, org plugins add their own (see [`plugins/core/README.md`](../../plugins/core/README.md#adding-a-way-to-create-a-series)).

```jsonc
"plugins": {
  "series": {
    "seriesTable": {
      "createSeries": {
        "enabled": true,              // master switch for the button (default true)
        "placement": "heading",       // "heading" (default): next to the page title; "toolbar": in the table toolbar
        "variants": {
          "default": { "enabled": false },  // hide the core form, e.g. when an org plugin offers its own
          "acme-course": { "order": 10 }    // reorder a plugin's variant in the chooser
        }
      }
    }
  }
}
```

- Keys under `variants` are the variant ids as registered by the plugins; unknown keys are ignored.
- With one variant left after these switches the button opens it directly; with several it opens a chooser. With none, the button and the empty-state call to action disappear.
- A variant's own `requiredRoles` is applied on top: it is hidden from users lacking every listed role.

## Table columns (episodes & series)

Both table plugins read a per-column config from their slice. The full shape, using episodes as the example (series has the same `columns` mechanics under `plugins.series.seriesTable`, without the `views` split):

```jsonc
"plugins": {
  "episodes": {
    "episodesTable": {
      "columns": [ /* shared — applies to BOTH views when set */ ],
      "defaultLayout": "list",          // "list" | "gallery" — the view shown until the user picks one
      "views": {
        "list":    { "columns": [ /* list-only override */ ] },
        "gallery": { "enabled": true, "columns": [ /* gallery-only override */ ] }
      }
    }
  }
}
```

Each entry is `{ "<columnId>": { "show": bool, "label"?: string, "labelKey"?: string } }`. The semantics:

- **Order + default visibility, never removal.** The config's order wins for the columns it names; `show` is the *default* visibility, and once a config lists any column, unlisted ones start hidden. Every column stays in the table's View menu, where the user's own toggles win over the config defaults and persist — separately per view, so the episodes list and gallery each remember their own.
- **Default layout.** `defaultLayout` (`"list"` or `"gallery"`, default `"list"`) picks the view the episodes table opens in. Once a user switches views, their choice is stored in the browser (`episodes_layout`) and wins over the config. While `views.gallery.enabled` is `false` the table always shows the list, whatever `defaultLayout` or the stored choice says.
- **Labels.** `label` is a literal caption; `labelKey` is a translation key resolved at render time — an org plugin's own namespace works, its locale files are loaded on demand.
- **Column ids** are the ids the table defines. List view (episodes): `title`, `seriesName`, `description`, `eventStatus`, `contributors`, `creator`, `created`, `duration`, `location`, `presenters`, `startDate`, `actions`. Series: `title`, `created`, `description`, `creator`, `contributors`, `events`, `actions`.

### Gallery: combined cells or single columns

The gallery's column pool contains **both** presentations. Two combined cells — `video` (thumbnail + title + description + duration + status) and `dateAndLocation` — plus every single-value list column and a standalone `thumbnail`, additionally a column `isPublic` for showing the status . Which of them show is just visibility, so one deployment keeps the combined look while another splits it, with no second view implementation:

```jsonc
// Default (no config): the combined look —
// video · seriesName · dateAndLocation · presenters · actions

// Split into single columns instead:
"views": {
  "gallery": {
    "columns": [
      { "thumbnail": { "show": true } },
      { "title": { "show": true } },
      { "startDate": { "show": true } },
      { "duration": { "show": true } },
      { "eventStatus": { "show": true } },
      { "isPublic": { "show": true } },
      { "actions": { "show": true } }
    ]
  }
}
```

The combined cells sort by their primary content (`video` → title, `dateAndLocation` → start date); `thumbnail` is not sortable.

### Hiding scheduled events (episodes)

`plugins.episodes.episodesTable.showScheduled` (default `true`) controls whether events that are still scheduled — not recorded yet — appear in the episodes table. Set it to `false` for a deployment that lists upcoming recordings somewhere else, for example in an organization plugin:

```jsonc
"plugins": {
  "episodes": {
    "episodesTable": { "showScheduled": false }
  }
}
```

It applies to both the full list and a series' episode list. Only events with status `SCHEDULED` are hidden; recording, processing, failed and processed events stay. Opencast's GraphQL API has no server-side filter that excludes a status, so the rows are filtered per page in the browser: a page that contained scheduled events shows fewer rows than the page size, and the total count still includes them.

## Ship filter (`enabledPlugins`) and runtime switch (`enabled`)

The two switches do different things on purpose:

| | `app.enabledPlugins: string[]` | `config.plugins[<namespace>].enabled?: boolean` |
|-|-|-|
| **What it gates** | Whether a plugin namespace is allowed to load at all. | Whether an already-enabled plugin actually runs this request. |
| **When it's evaluated** | Before the plugin is registered with the manager; for JAR and local plugins, before the bundle is fetched. | The same, after the base + overlay merge. |
| **Granularity** | One entry per namespace (e.g. `core`, `admin`, `episodes`). | One namespace too, so all modules of a multi-module JAR go together (`config.plugins.episodes.enabled = false`). |
| **How to change it** | Edit `config.json` / a config plugin. Requires a reload. | Same — but doesn't require touching the namespace list. |
| **Default** | `["core", "episodes", "series", "upload", "admin", "config"]` — OSS core + marketplace + local-config hook. | Missing = enabled. Only `=== false` deactivates. |

Typical usage:

- **OSS shell out of the box:** leaves `enabledPlugins` at its default.
  All core plugins + marketplace load.
- **An org wants to drop a feature for a deployment:** set
  `config.plugins.series.enabled = false` in the deployed
  `config.json`. Shell ships the same bundle, skips that plugin at
  load time.
- **An org ships extra plugins:** their `.local-plugins/config/`
  plugin extends `enabledPlugins` (e.g. `[...default, "my-org"]`) and
  the namespace becomes available for loading.

Plugin authors do **not** need to add `enabled` to their Zod schema.
Zod's default `.strip()` behaviour keeps validation passing when the
field is present in the raw slice, and the shell loader reads the raw
slice (not the validated output) when it decides whether to skip the
plugin.

Both switches apply to bundled plugins other than `<ns>:config`, and to
JAR and `.local-plugins` entries. Plugins installed through the
marketplace are not gated. The loader looks the slice up by **namespace**, the
same unit `enabledPlugins` lists, not by the plugin's `id`.

> **Known wart:** where a plugin's `id` differs from its namespace, the
> switch is not in the slice the plugin reads its settings from. The
> bundled marketplace has the id `admin-marketplace` and the namespace
> `admin`: its settings live in `config.plugins["admin-marketplace"]`, and
> it is switched off with `config.plugins.admin.enabled`. Tracked in
> [open follow-ups §13](https://github.com/academic-moodle-cooperation/management-ui/blob/develop/docs/reference/open-followups.md#13-plugin-load-paths-open-decisions).

Where the namespace comes from depends on the load path. For the two
remote paths it is known before the bundle is fetched, so a gated entry is
never downloaded:

| Path | Namespace | Without one |
| --- | --- | --- |
| Bundled | The prefix of the plugin's `name` (`episodes:app` → `episodes`). | — |
| JAR | The entry's `namespace` field in `plugins.json`, not the `name` the module gives itself. | An empty or missing field: the entry has no list entry or slice to look up, and loads. |
| `.local-plugins` | The folder name under `.local-plugins/`, not the `namespace` in its `plugin.json`. | — |

One browser tab can deviate from both switches without any config change:
a *preview* treats a present but disabled namespace as enabled, a *pause*
skips an enabled one. Both last as long as the tab; see
[Tab-scoped previews and pauses](./contracts.md#tab-scoped-previews-and-pauses).

## Loading phases

`PluginInitializer` (`apps/shell/src/components/PluginInitializer.tsx`)
runs this sequence once per page load; the gates and the phase loop
live in `apps/shell/src/loadPlugins.ts`, which has unit tests of its own:

1. Register the three built-in plugins (`objectRegistry`, `renderer`,
   `appRegistry`).
2. Load every static plugin bundled via `@oc-mui/plugins`.
3. Register the config plugins (`<ns>:config`) first so they can
   contribute both defaults and overlays before anything else runs.
4. Compute the merged config snapshot.
5. Read the tab's previews and pauses, then register the rest of the
   static plugins: a pause skips the plugin, otherwise a local override
   decides (see below), otherwise the `enabledPlugins` ship filter and
   the per-slice `enabled` runtime switch apply in that order (a preview
   passes both).
6. Load JAR plugins in two phases. Phase 1 takes only the config
   plugins that pass both switches under the config known so far:
   entries with `type: config`, or in the `config` namespace. Phase 2
   re-merges the config, which is complete only now, and loads the rest
   that pass both switches (a preview passes them, a pause skips the
   entry). It repeats until a pass adds nothing, in case a plugin that
   did not declare itself as config contributed more namespaces.
7. Load `.local-plugins/` manifest entries the same way — two phases
   so `.local-plugins/config/` can inject org namespaces before
   org-specific plugins are considered. This runs after the JAR phases,
   so what a local config plugin contributes reaches no JAR plugin.
8. Mark the manager as ready.

Both phase-2 passes use the same layered merge as the hook, so the
view the loader sees and the view React sees are identical.

Within one pass, the bundles are fetched in parallel but register in
manifest order, one after another, each once its `initialize()` has
finished. An async `initialize()` is waited for. So the `app:config`
overlays of one pass merge in a fixed order: where two of them set the
same key, the entry listed later in `plugins.json` (or later in the
`.local-plugins` manifest) wins, whatever order the fetches finish in.

A plugin that fails is reported and the others go on: a bundle that
cannot be fetched or has no default export, a synchronous throw from
`initialize()` (the plugin is not registered) and a rejected async
`initialize()` (the plugin stays registered, its overlay may be
missing) are logged per plugin; anything else that breaks a pass is
logged as a warning and the next pass runs. A plugin whose async
`initialize()` never settles holds the page load until it does.

Among JAR and local plugins, only a declared config plugin is sure to
reach the gates in time: a switch contributed by any other plugin comes
too late for the entries loaded alongside it. Config plugins themselves
are checked in phase 1 against the config known so far, so within one
path's phase 1 one cannot switch off another. Bundled plugins are gated
before any JAR or local plugin runs, so only `config.json` or a bundled
config plugin can switch them.

A config plugin may register its overlay after an `await` in
`initialize()`. The manager prefixes an un-namespaced id with the plugin
name only while `initialize()` runs synchronously, so register under a
namespaced id there: `manager.registerObject("app:config",
"<namespace>:overlay", …)`.

### Local overrides

The (v1) marketplace's plugin explorer can switch a plugin on or off for
one browser, stored in `localStorage` under `plugin_overrides` and keyed
by the plugin's runtime `name`. How far an override reaches depends on
the path:

| Path | Override switches off | Override switches on | `replacement` mode |
| --- | --- | --- | --- |
| Bundled | Skips the plugin. | Loads it past both config switches. | Also skips the plugins of the same type in other namespaces. |
| JAR, `.local-plugins` | The bundle is still fetched (its runtime name is only known then), but not registered; the marketplace lists it as disabled. | No effect: the config switches still decide. | No effect. |

A tab-scoped pause wins over an override on every path.

## `config.json` — where it comes from

A deployment customizes the shell by placing a JSON file at
`config.productionConfigUrl` (default
`/ui/config/management-ui/config.json`). The shell fetches it on boot
and treats it as the **base** layer — shell defaults fill in anything
it leaves out, plugin defaults contribute their slices below it, and
`.local-plugins`/JAR config plugins overlay it above.

A committed default lives at
[`apps/shell/public/ui/config/management-ui/config.json`](../../apps/shell/public/ui/config/management-ui/config.json).
Vite copies it into the build output, so the Opencast JAR ships it at the
production path; deployments mount their own file over it (no rebuild).

How it's served depends on context:

| Context | Serves `config.json` |
| --- | --- |
| Production | The JAR's bundled file, or the deployment's mounted override at the same path. |
| `pnpm dev` (no backend) | A dev-only Vite middleware (`localConfigDevPlugin`) serves the committed file at the exact fetch path, re-read each request — **edit + reload, no backend**. The proxy leaves the config path alone in this mode (see `packages/vite-config/src/proxy.ts`). |
| `VITE_PROXY_TARGET=… pnpm dev` | The config path is proxied to that backend; its real `config.json` wins and the local file is ignored. |
| `VITE_PROXY_TARGET=… VITE_LOCAL_CONFIG=true pnpm dev` | `localConfigDevPlugin` serves the committed file for **config only**; all other endpoints (GraphQL, auth, …) still proxy to the backend. Override config locally against live data. `forceLocalConfig` (driven by `VITE_LOCAL_CONFIG`) tells `createProxyConfig` to skip proxying the config path. |

> `VITE_LOCAL_CONFIG` only affects the config path; all other endpoints follow
> `VITE_PROXY_TARGET`. **Restart the dev server after changing either** — the
> environment is read once at startup.

There is no build-time merge. The old `generateConfigPlugin`
and `PLUGIN_CONFIGS` array were removed in Phase 2b Commit 1.
Deployments produce a single `config.json` by hand or via CI (merging
whatever org snippets they want into one file) and drop it on the
Opencast config path.

## Migration notes

### For deployments that still use legacy keys

- **`app.pluginNamespace` → `app.enabledPlugins`** (Phase 2b Commit 5).
  The field is a flat `string[]` now — the object-form entries
  (`{ <ns>: { types: […] } }`) were never used by any first-party
  plugin and are gone. To switch a whole namespace off without
  removing it from the list, use `config.plugins[<namespace>].enabled =
  false` instead. Neither config switch can single out one module.
- **`config.plugins["management-ui-series" | "management-ui-episodes"
  | "management-ui-upload"]` → `config.plugins.series` / `.episodes`
  / `.upload`** (Phase 2b Commit 2). The same slice shapes apply; only
  the key is shorter.
- **The build-time `generateConfigPlugin` is gone.** If your build
  pipeline imported
  `@oc-mui/vite-config/src/generate-config-plugin` or referenced
  `PLUGIN_CONFIGS` in a `vite.config.ts`, delete those lines. Produce a
  `config.json` by hand or via CI and drop it on the Opencast config
  path.

### Follow-ups owned by this repo

The two scaffolding scripts that also grepped for `"pluginNamespace"`
(`scripts/export-plugin-to-local.js` and
`scripts/extract-module-to-plugin.mjs`) were retired in the same drop
that introduced `pnpm create-plugin` (Phase 7 sub-task 3), so the
legacy-grep concern there is moot — git history has the previous
behaviour if anyone needs to consult it.

The shell itself does **not** carry a back-compat shim. The new loader
reads only `enabledPlugins`; the old field is silently ignored. That
was a deliberate choice: adding a shim would freeze the transition
half-done and guarantee that someone ends up with both fields set to
different values.

### Follow-ups owned by org plugins

Follow-ups for organization-specific plugins are tracked in the private
repository that hosts them, not here.

## See also

- [Contracts § Config Contract](./contracts.md#4-config-contract)
  — what the core promises to keep stable.
- [`ADR-003 Shell + Core Plugins`](./decisions/003-shell-plus-core-plugins.md)
  — why the shell stays plugin-agnostic at the type level.
- [`packages/query/src/config/definePluginConfig.ts`](../../packages/query/src/config/definePluginConfig.ts)
  — the reference implementation of the reader.
- [`packages/query/src/hooks/useAppConfig.ts`](../../packages/query/src/hooks/useAppConfig.ts)
  — where the layered merge actually happens.
- [`apps/shell/src/loadPlugins.ts`](../../apps/shell/src/loadPlugins.ts)
  — the gates that enforce `enabledPlugins` and `.enabled`, and the
  phase loop; wired up in
  [`PluginInitializer.tsx`](../../apps/shell/src/components/PluginInitializer.tsx).
