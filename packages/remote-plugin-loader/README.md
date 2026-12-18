# @oc-mui/remote-plugin-loader

Loads remote ES module plugins by URL: fetch, transform bare imports to `window.__SHARED_MODULES__`, import via blob URL, inject CSS, register GraphQL fragments, and register with the PluginManager.

Plugin CSS is imported into the host's `plugins` cascade layer (`@import … layer(plugins)`), which sits between Tailwind's `base` and `utilities`: a plugin's utilities beat the preflight reset, while the host's utilities keep precedence where class names collide, so a plugin sheet can never hide host chrome. Precedence is decided by layer order, not by when the stylesheet loads. If a plugin needs to intentionally restyle host components, follow the [Theme & styling contract](../../docs/extend/styling.md#load-order).

## Who uses it

- **`@oc-mui/shell`** – Loads JAR plugins (backend-derived URLs) and, in dev, `.local-plugins` after built-in plugins. Uses `loadJarPlugins()` from the shell's `jarPluginLoader` and `loadAndRegister(url, manager, { skipUrlValidation: true, registerAfter })` from this package.
- **admin-marketplace** – Loads registry and local plugins. Validates URL and version first, then calls this package’s `loadAndRegister`. Persistence and security stay in the marketplace plugin.

## API

### `loadAndRegister(url, manager, options?)`

Loads the plugin at `url`, transforms it, and registers it with `manager`.

- **url** – URL to the plugin `.mjs` file.
- **manager** – `PluginManager` from `@oc-mui/plugin-system`.
- **options** (`LoadOptions`) – Optional:
  - `forceReload` – Bypass HTTP and module cache.
  - `cssUrl` – Explicit CSS URL when the stylesheet name does not match the module name.
  - `skipUrlValidation` – Caller has already validated the URL (e.g. core for JAR URLs). This package does not validate URLs; the flag is for API clarity.
  - `skipPluginNames` – `Set` of plugin names to load but **not** register; the plugin object is still returned in `LoadResult.plugin` so the caller can keep it for discovery (e.g. the marketplace's "disabled" list).
  - `integrity` – SRI-style hash (`sha256-|sha384-|sha512-<base64>`) the fetched bytes must match. It is checked on the raw bytes before any transform or import; a mismatch or a malformed value aborts the load.
  - `registerAfter` – A promise to wait for before the plugin's side effects (GraphQL fragments, stylesheet, `manager.register`). The bundle is still fetched and imported straight away. Pass each call the previous call's promise to fetch several plugins in parallel and register them in a fixed order; a rejection only ends the wait. The shell does this within each load batch.

Returns a `Promise<LoadResult>` with `{ success, pluginId?, error?, warnings, skipped?, plugin? }` — `skipped` is true when the name was in `skipPluginNames`, and `plugin` is the loaded `Plugin` object (always set on success, even when skipped).

The promise resolves only after the plugin has finished initializing: when `initialize()` is async, `loadAndRegister` waits for it. A synchronous throw from `initialize()` is a failed load (`success: false`, the plugin is not registered). A rejected async `initialize()` is logged as a warning and added to `warnings`, with `success: true`, because the plugin is registered by the time it rejects. A plugin whose async `initialize()` never settles holds the caller until it does.

The host app must call `exposeSharedModules()` (e.g. in `main.tsx`) so `window.__SHARED_MODULES__` is set before loading remote plugins.

### `isSameOriginUrl(url)`

Returns whether `url` is same-origin. Can be used by the core when trusting backend-derived JAR URLs.

### `parseIntegrity(value)` / `verifyIntegrity(bytes, integrity)`

The primitives behind the `integrity` option, for callers that want to check a value up front. `verifyIntegrity` resolves to `{ ok, actual }`.

### `transformModuleSource(source)` / `SHARED_MODULE_NAMES`

Exported for tests. Transform replaces bare imports of shared modules (react, @oc-mui/*) with references to the shim; `SHARED_MODULE_NAMES` in `src/transform.ts` is the list of those modules. For the full list of packages community plugins can import, see [docs/extend/distribution.md](../../docs/extend/distribution.md#available-packages-the-import-contract).

## Security

- This package does **not** enforce URL allowlists or HTTPS. Callers (e.g. marketplace) must validate URLs and versions before calling `loadAndRegister` for user-supplied or registry URLs.
- For JAR plugins, the shell calls `loadAndRegister` with `skipUrlValidation: true` because URLs come from the backend (`plugins.json`).
- `integrity` pins *which code* runs, independent of the host serving it. It complements a URL allowlist, which only says *where* code may come from.

## Layer

Integration. Depends on `@oc-mui/plugin-system`, `@oc-mui/utils`.

## See also

- [`docs/extend/distribution.md`](../../docs/extend/distribution.md) — the four distribution paths and how each uses this loader.
- [`docs/extend/styling.md`](../../docs/extend/styling.md) — Theme Contract; explains the cascade-layer rule this loader implements ([Load order](../../docs/extend/styling.md#load-order)).
- [`apps/shell/src/services/jarPluginLoader.ts`](../../apps/shell/src/services/jarPluginLoader.ts) — the shell's JAR-loading caller.
- [`plugins/admin-marketplace/src/services/remote-loader.ts`](../../plugins/admin-marketplace/src/services/remote-loader.ts) — the marketplace's validating wrapper.
