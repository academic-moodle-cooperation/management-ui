# Distribution

For plugin authors shipping to a deployment. Afterwards you'll know the four delivery paths a plugin can take from your editor to a running shell, and which one fits your case.

Reference — pick the path that matches how your plugin will be operated.

## The four paths

| Path | Used for | Where the code lives | How the shell finds it |
|------|----------|----------------------|------------------------|
| **In-tree** | Core plugins shipped with this repo | `plugins/<name>/` | Bundled into `@oc-mui/plugins`, statically imported at app startup |
| **`.local-plugins/` dev mount** | Dev-time iteration on an org plugin | `.local-plugins/<name>/` (gitignored) | Vite dev server serves the plugin's `dist/`; shell fetches `/local-plugins/manifest.json` |
| **JAR** | Production deploy with an Opencast backend | One JAR per org plugin in `$OPENCAST_HOME/deploy/` | Backend exposes `/management-tool/ui/config/plugins.json` |
| **CDN / community registry** | Plugins users install themselves at runtime | Any HTTPS URL serving an ESM bundle | Marketplace Discover tab (registry entries, or the advanced URL card) |

All four paths end at the same place: `@oc-mui/remote-plugin-loader` fetches the `.mjs`, rewires its bare imports to shared modules, injects the CSS, and registers the plugin with `PluginManager`. The differences are only in **how the URL list is produced**.

## Available packages (the import contract)

A loaded plugin runs inside the host page and **shares modules** with it. You can import from this list — everything else must be bundled into your plugin's `dist/`:

- `react`, `react-dom`, `react/jsx-runtime`
- `lucide-react`
- `zod` (the schema library `definePluginConfig` takes — the host shares one copy)
- `@oc-mui/plugin-system`
- `@oc-mui/ui/components`, `@oc-mui/ui/components/icons`, `@oc-mui/ui/lib`, `@oc-mui/ui/lib/utils`
  — note that `@oc-mui/ui/components/icons` carries only `@oc-mui/ui`'s own
  hand-drawn `Icons`. For lucide icons import `lucide-react` directly: the host
  shares the complete module, so you get every icon, not a curated subset.
- `@oc-mui/query`, `@oc-mui/router`, `@oc-mui/utils`, `@oc-mui/i18n`, `@oc-mui/app-runtime`

Not on the list on purpose: `@oc-mui/ui/internal` — the host's own assembly layer (app shell, router primitives, error pages). It is not shared with loaded plugins and not an API contract; a plugin importing it fails at load time.

Authoritative source: [`packages/remote-plugin-loader/src/transform.ts`](../../packages/remote-plugin-loader/src/transform.ts) (`SHARED_MODULE_NAMES`). Adding a name there is a public-API change and needs a changeset.

The plugin's `vite.config.ts` (scaffolded by `pnpm create-plugin`) marks these as `external`. If you add new dependencies, put them in `dependencies` (bundled) — not `peerDependencies` (which only works for already-shared modules).

## Path 1 — in-tree

Plugins under `plugins/<name>/` are exported from [`plugins/index.ts`](../../plugins/index.ts) and loaded at startup, filtered by `app.enabledPlugins` and `config.plugins[<namespace>].enabled`.

Workflow:

1. `pnpm create-plugin my-plugin --in-tree`.
2. Add the export to `plugins/index.ts`.
3. Add the namespace to `app.enabledPlugins` in your config.
4. Open a PR.

No build step at distribution time — the shell's Vite build bundles it.

## Path 2 — `.local-plugins/` (dev only)

Each `.local-plugins/<name>/` is its own git repo, gitignored from this monorepo. `pnpm-workspace.yaml` lists `.local-plugins/*` as a workspace glob, so `@oc-mui/*` dependencies resolve normally.

Workflow:

```bash
# Mount it, then re-run install from the workspace ROOT so pnpm picks up the
# new workspace member — without this the plugin has no node_modules and
# `@oc-mui/*` won't resolve.
git clone <your-plugin-repo> .local-plugins/my-plugin
pnpm install

# In the plugin repo
pnpm --filter @oc-mui/plugin-my-plugin build

# In the shell
pnpm --filter @oc-mui/shell dev
```

The Vite dev plugin at [`packages/vite-config/src/plugins/local-plugins-dev.ts`](../../packages/vite-config/src/plugins/local-plugins-dev.ts) scans every `.local-plugins/<name>/dist/` for `*.mjs` and exposes:

- The bundle at `/local-plugins/<name>/<file>.mjs` (and its `.css` sibling).
- A manifest at `/local-plugins/manifest.json` listing every discovered bundle.

The shell fetches that manifest, filters by `app.enabledPlugins` and `config.plugins[<namespace>].enabled` in the same two phases as JAR plugins, and loads each entry through `@oc-mui/remote-plugin-loader`. The folder name is the namespace: add it to `app.enabledPlugins` to enable a plugin. On this path an entry's `type` comes from the file name only (`plugin-<folder>-<type>.mjs`), not from `plugin.json`, so a config plugin needs `plugin-<folder>-config.mjs` or the `.local-plugins/config/` folder.

This path is **dev only**. Production never reads `.local-plugins/`.

### Interaction with the Management UI's own Maven build

`.local-plugins/` is gitignored, but `pnpm-workspace.yaml` includes it — so any
checkout placed there joins the pnpm workspace while the committed
`pnpm-lock.yaml` cannot know about it. A plain
`pnpm install --frozen-lockfile` would therefore fail with
`ERR_PNPM_OUTDATED_LOCKFILE` ([#255](https://github.com/academic-moodle-cooperation/management-ui/issues/255)).

The Maven build (`./mvnw clean install` in the repo root) handles this via
[`scripts/maven-pnpm-install.mjs`](../../scripts/maven-pnpm-install.mjs):

- **`.local-plugins/` empty** (OSS checkout, CI, release builds): strict
  `--frozen-lockfile` install — reproducibility is unchanged.
- **`.local-plugins/` populated**: the install falls back to
  `--no-frozen-lockfile` and prints a loud warning naming the local plugins.
  pnpm still reuses the committed lockfile's resolutions for every package it
  already knows, so the core dependency graph stays pinned; only the local
  plugins' own dependencies are resolved fresh. The working-tree
  `pnpm-lock.yaml` may be updated as a side effect — don't commit that.

No manual ordering ("build first, add plugins after") is needed anymore. To
force a mode explicitly, set `OC_MUI_LOCKFILE_MODE=frozen` (fail loudly instead
of falling back) or `OC_MUI_LOCKFILE_MODE=no-frozen`.

### Developing a plugin that's also deployed as a JAR

When you dev-mount a plugin under `.local-plugins/` **and** point the dev
shell at a backend that already has the same plugin deployed as a JAR
(Path 3), the shell sees *both* — and tries to load the JAR's `.mjs` from
the dev server, which doesn't serve it. You get a duplicate in the
marketplace and a console error like:

```
[ERROR] Failed to load plugin from /management-ui/static/plugins/<id>/<id>.mjs
        → "Plugin URL returned HTML (404 or SPA fallback)"
[WARN]  PluginInitializer: JAR plugin "<id>" failed to load
```

(The JAR's static assets live on the backend under its own base path, not
on your dev server — so this error is a dev/remote mismatch, not a broken
JAR.)

To make the dev shell **use your local build and skip the JAR**, declare
the JAR's scope in your `plugin.json`:

```jsonc
{
  "id": "demo-local",
  "namespace": "demo-local",
  // The backend plugins.json lists this JAR under `scope`. Naming it here
  // makes the dev shell skip the JAR and load your local build instead.
  "replacesJarScopes": ["management_ui_plugin_demo_local"]
}
```

On the next reload the console shows `Skipping JAR plugin(s) replaced by
.local-plugins` instead of the error, and only your local copy loads.
`replacesJarScopes` is **dev-only metadata** — it has no effect in
production (which never reads `.local-plugins/`), so it's safe to ship in
the manifest. Find the scope to use in the backend's
`/management-tool/ui/config/plugins.json` (`scope` field) or the
marketplace's Installed tab (Organization group).

## Path 3 — JAR (production)

For deployments that already ship an Opencast backend, plugins are packaged as JARs and dropped into Opencast's `deploy/` directory. The backend's `PluginBundleTracker` discovers them automatically and exposes a `plugins.json` the shell fetches at boot. Management UI itself reaches Opencast the same way — as OSGi bundles in `deploy/` — though the shell bundle carries no `Management-Plugin` header and so is served as static files rather than discovered as a plugin; see [Backend bundles](./backend-bundles.md).

### Scaffolding

`pnpm create-plugin <name>` (the default `.local-plugins/<name>/` mode) **includes a `backend/` Maven layout by default**. Every org plugin eventually deploys as a JAR, so the scaffold ships ready to build:

```
.local-plugins/my-plugin/
├── package.json, plugin.json, src/             ← the frontend
├── locales/                                    ← not scaffolded; create it when you add i18nNamespaces
└── backend/
    ├── pom.xml                                 ← the Maven config
    ├── README.md                               ← build + deploy how-to
    ├── .gitignore                              ← ignores target/
    └── src/main/java/                          ← optional plugin-side Java
```

Skip the Maven layout with `--no-pom` for plugins that will only ever be distributed via CDN (Path 4). In-tree plugins (`--in-tree`, scaffolded under `plugins/`) never get a `backend/` — they're bundled into the shell's own JAR rather than shipping as their own.

The scaffolded `plugin.json` already declares where the build puts the bundle, which is what the backend needs to point the shell at it:

```json
"entry": "dist/my-plugin.mjs",
"css": "dist/my-plugin.css",
"locales": "locales"
```

`entry` is the one that matters: the tracker only emits a `scriptUrl` for a single-module manifest when it is set, and without one the shell has to guess the bundle URL (see "Discovery & load" below). Keep the three in step with `vite.config.ts` if you ever rename the output — `createCommunityPluginConfig({ pluginName })` emits `dist/<pluginName>.mjs` and, when the plugin imports any stylesheet, `dist/<pluginName>.css`. The `--in-tree` scaffold drops these fields: in-tree plugins are compiled into the shell and never go through the tracker.

### Build

From inside the plugin's `backend/` directory:

```bash
mvn package
```

This runs in three steps:

1. **Frontend** — installs Node + pnpm under the plugin root and runs `pnpm install && pnpm run build`, producing `dist/<plugin-id>.mjs` (and optionally `.css`, `assets/`).
2. **Resource copy** — copies `dist/`, `plugin.json`, and `locales/` into `target/classes/static/plugins/<plugin-id>/`. `dist/` is flattened into that directory (the bundle lands at `static/plugins/<plugin-id>/<plugin-id>.mjs`), which is why the tracker uses only the basename of the manifest's `entry` / `css`.
3. **OSGi bundle** — packages everything as a JAR with the headers the tracker reads:

   | Header | Value | Required? |
   |--------|-------|-----------|
   | `Management-Plugin` | `<plugin-id>` | Yes — marker that triggers discovery |
   | `Http-Alias` | `/management-ui/static/plugins/<plugin-id>` | Yes — URL prefix |
   | `Http-Classpath` | `/static/plugins/<plugin-id>` | Yes — JAR-internal directory served at the alias |
   | `Include-Resource` | `static/=target/classes/static` | Yes — embeds the assets in the JAR |
   | `Management-Plugin-Css` | filename stem if not `<plugin-id>.css` | Optional — **ignored when `plugin.json` is present** ([#351](https://github.com/academic-moodle-cooperation/management-ui/issues/351)) |
   | `Management-Plugin-I18n` | comma-separated namespace list | Optional — **ignored when `plugin.json` is present** ([#351](https://github.com/academic-moodle-cooperation/management-ui/issues/351)) |

If you already built the frontend separately (e.g. a CI pipeline that builds JS and JAR independently), skip the Node toolchain:

```bash
mvn package -Dskip.frontend.build=true
```

The Maven build will only run the copy + bundle steps.

### Deploy

Drop the JAR into Opencast's `deploy/` directory. No restart needed — Karaf picks it up immediately:

```bash
cp target/<plugin-id>-1.0.0-SNAPSHOT.jar $OPENCAST_HOME/deploy/
```

Or have Maven copy it for you on `mvn install`:

```bash
mvn install -DdeployTo=$OPENCAST_HOME
```

Without `-DdeployTo`, the copy step is a no-op.

### Discovery & load

The backend tracks every OSGi bundle carrying the `Management-Plugin` header. For each, it reads `static/plugins/<plugin-id>/plugin.json` (the canonical source of truth) and emits one entry per module declared in the manifest. If `plugin.json` is missing or unparseable, the tracker falls back to filename-convention discovery: every `*.mjs` in the static directory becomes its own entry. Both strategies, their precedence, and which headers each one reads: [Backend bundles](./backend-bundles.md#two-discovery-strategies-and-which-wins).

The aggregated list is served at `GET /management-tool/ui/config/plugins.json`, which the shell ([`apps/shell/src/services/jarPluginLoader.ts`](../../apps/shell/src/services/jarPluginLoader.ts)) fetches at boot. Matching `config`-type plugins load first, runtime config is re-merged, then the rest load filtered by `app.enabledPlugins` and `config.plugins[<namespace>].enabled`. Declare a module that contributes config as `type: config`, so that it runs before the filters decide.

For a manifest without a `modules` array (the scaffold's shape), the tracker reads the top-level `type`, `entry`, `css` and `locales`: `scriptUrl` is `Http-Alias` plus the basename of `entry`, `cssUrl` likewise from `css`, and `localesUrl` is `Http-Alias` plus `locales` (or plus `locales` by convention when only `i18nNamespaces` is declared). **No `entry`, no `scriptUrl`.** The plugin still shows up in `plugins.json`, and the shell then guesses `<app base>/static/plugins/<plugin-id>/<plugin-id>.mjs` — a guess that only holds while `api.baseUrl` matches the JAR's `Http-Alias` prefix and the bundle is named after the plugin id. The scaffold declares all three fields so the backend's answer is authoritative; if you hand-write a manifest, `entry` is the field not to forget.

A single JAR can ship multiple `.mjs` entry modules (one folder, many bundles). Declare them in `plugin.json`'s `modules` array; the tracker will emit one entry per module.

See [Configuration model](../reference/configuration.md) for the full filtering model.

### What the POM does (and doesn't)

The scaffolded POM inherits from `org.opencastproject:base:<major>-SNAPSHOT` directly (`VERSION`'s major, the newest supported one; `pnpm poms:derive` stamps it). This matches the development poms of the Management UI itself (`apps/shell/pom.xml`). External plugin authors need a Maven repository that carries Opencast reachable from their build environment — the AMC repository (`https://mvn.academic-moodle-cooperation.org/snapshots` for `-SNAPSHOT`, `/releases` for released minors) carries it. To support older minors of a major, build the plugin against the oldest one, the way the Management UI's own release does ([Opencast targets](../contribute/release.md#opencast-targets-and-the-product-version)).

The POM:

- Pins Node 24 and pnpm 10.28 (matching the workspace).
- Skips checkstyle (the suppressions file lives in this repo, not in the plugin's repo).
- Compiles Java for the JDK 21 target Opencast uses.
- Exposes `-DdeployTo=...` and `-Dskip.frontend.build=true` as the two knobs you'll routinely tweak.

The POM does **not**:

- Bundle React, `@oc-mui/*`, `lucide-react`, or any other shared runtime dep into the JAR. Those are provided by the host shell. See [Contracts § Shared Runtime Dependencies](../reference/contracts.md#5-shared-runtime-dependencies).
- Publish the plugin to a Maven repository. If you want a public Maven artifact, add `distributionManagement` and run `mvn deploy` yourself.

## Path 4 — CDN / community registry

For plugins distributed publicly:

1. **Build**: `pnpm build` in your plugin repo produces `dist/<name>.mjs` (+ `.mjs.map`, optional `.css`).
2. **Host**: Push to a GitHub repo, tag a release, and serve via jsDelivr:

   ```
   https://cdn.jsdelivr.net/gh/<org>/<repo>@v1.0.0/dist/<name>.mjs
   ```

   Or any CDN/object store that serves with correct CORS headers.
3. **Install**: Inside the running shell, open the Marketplace → Discover → "Advanced: load a plugin from a URL" → paste the URL → "Install" persists it in `localStorage`. On reload the marketplace loads it through the same `remote-plugin-loader`.

> **Remote loading is opt-in.** Because Path 4 fetches and executes third-party
> code at runtime, it is **off by default**. An administrator must enable it in
> `config.json`, and may restrict which hosts a plugin URL can be fetched from:
>
> ```json
> {
>   "plugins": {
>     "admin-marketplace": {
>       "remotePlugins": { "enabled": true, "allowedDomains": ["cdn.jsdelivr.net"] }
>     }
>   }
> }
> ```
>
> HTTPS is required for plugin URLs in production builds; a deployment that
> itself runs without TLS (a test box, an intranet install) can opt out with
> `"allowInsecureHttp": true` in the same `remotePlugins` block — leave that
> off wherever TLS exists. While disabled, the Discover tab shows how to turn it on and
> the loader refuses every remote load (including previously-installed plugins).
> Paths 1–3 (bundled, in-tree, JAR) are unaffected. The marketplace routes are
> also admin-only. Note the allowlist authenticates the *host*, not the code's
> author, so keep it to hosts you trust. Matching is suffix-based (a domain
> admits its subdomains), which is why bare `github.io` is not a default — it
> would admit every GitHub user's Pages site. To serve plugins from your own
> GitHub Pages, allow your subdomain explicitly (e.g. `"my-org.github.io"`).

### Listing plugins in a registry

Instead of handing every admin a raw URL, a deployment can point the
marketplace at one or more **plugin registries** — plain static JSON files it
lists for browsing:

```json
{
  "plugins": {
    "admin-marketplace": {
      "remotePlugins": {
        "enabled": true,
        "allowedDomains": ["cdn.jsdelivr.net"],
        "registryUrls": ["https://example.org/mui-plugins/registry.json"]
      }
    }
  }
}
```

A `registry.json` carries a `plugins` array; the entry format is documented in
[`registry-fetcher.ts`](../../plugins/admin-marketplace/src/services/registry-fetcher.ts).
The essentials per entry: `id`, `name`, `description`, `version`, `author`,
`url` (the `.mjs` bundle), `category`, and optionally
`workspaceDependencies`/`apiVersion` (compatibility gates) plus
`localesUrl` + `i18nNamespaces` — set those two so a remote-loaded plugin keeps
its translations (`<localesUrl>/<namespace>/<language>.json`, the same layout
the JAR path serves); without them its UI falls back to raw keys.
Further optional fields are read by the marketplace v2 catalog, with the same
meaning as in a `plugin.json` (manifest 1.2): `namespace` (the
`app.enabledPlugins` value the detail view shows operators; the id is assumed
when absent), `tagline` (one-line pitch for
cards and rows), `accentColor` (any CSS color for the entry's tile and
artwork), `icon` (a Lucide icon name; otherwise a per-category default),
`screenshots` (`[{ "url", "caption"? }]` — shown only when the image is
same-origin or on a `try.allowedDomains` host, otherwise the generated artwork
stays), `extensionPoints` and `pluginDependencies` (the manifest's — the
detail view shows what the plugin extends and whether a required plugin is
present on the deployment), and `integrity` (an SRI-style hash of the exact bundle bytes, e.g.
`sha384-<base64>` — when present, v2's Try gesture refuses a bundle that
doesn't match, and deployments can require pinning via
`try.requireIntegrity`). All have fallbacks, so omitting them is fine. Which
entries get the big "Featured" cards is the deployment's call:
`plugins["admin-marketplace-v2"].featured` lists registry ids in display order.

Listing and loading are gated separately: configuring a registry makes its
entries *visible*, but Try/Install still require `enabled: true` and a host on
the `allowedDomains` list. No registry is contacted unless `registryUrls` is
set (in dev, a local `public/registry.json` is picked up automatically for
testing the flow).

## Picking between JAR and CDN

| | JAR | CDN |
|---|-----|-----|
| Needs backend code? | Optional — JARs *can* include Java | No |
| Production-ready? | Yes — same origin as the shell | Yes, but depends on CDN uptime + CORS |
| Versioning | One JAR per release | URL-pinned (`@v1.0.0`) |
| Updates | Replace JAR, restart Opencast | Live; users re-install when notified |
| Air-gapped deploys | Works | Doesn't |

Most production orgs ship JARs. CDN is the route when the plugin has no backend, the user installs it themselves, or you want a low-friction "try it" link.

## Cross-cutting concerns

### CSS

`@oc-mui/remote-plugin-loader` auto-requests `<module>.css` next to every loaded `<module>.mjs`. Build your CSS to the same stem as your bundle. Your CSS is imported into the **`plugins` cascade layer** (`@import … layer(plugins)`), so precedence is decided by layer order, not by when the stylesheet loads — see [`styling.md`](./styling.md#load-order).

### Versioning

JAR-bundled and CDN-distributed plugins should align their `package.json` and `plugin.json` versions to the same semver string, and tag the git release accordingly. The shell does not enforce this, but tooling assumes it.

### CORS

CDN-served plugins need permissive CORS on the `.mjs` (and `.css`). jsDelivr does this by default; raw `https://github.com/...` URLs do not.

## See also

- [Building a plugin](./plugin-guide.md) — the upstream of all four paths.
- [Configuration model](../reference/configuration.md) — `enabledPlugins` filtering and the layered config model.
- [`packages/remote-plugin-loader/README.md`](../../packages/remote-plugin-loader/README.md) — the loader's public API.
- [`apps/shell/src/services/jarPluginLoader.ts`](../../apps/shell/src/services/jarPluginLoader.ts) — JAR loading source.
- [`packages/vite-config/src/plugins/local-plugins-dev.ts`](../../packages/vite-config/src/plugins/local-plugins-dev.ts) — `.local-plugins/` dev mount.
