# Changelog — Management UI for Opencast 20

Every release of the Management UI for Opencast 20, newest first. A version reads
`<Opencast major>.<Opencast minor>.<release>`: the first two numbers name the Opencast
version the bundles are built for, the third counts our releases for it. It is **not**
semantic versioning — a release that breaks plugins is marked *Breaking for plugins* and
names the new plugin API version. The npm packages keep their own changelogs next to
their sources.

This file is written by the Version Packages PR (`scripts/release/product-release.mjs`).
Releases before 20.9.0 are described in their
[GitHub Releases](https://github.com/academic-moodle-cooperation/management-ui/releases).

## 20.9.1

Built for Opencast 20.9 · Plugin API 1.2.0

### Breaking for plugins

Plugins built against the previous major must be rebuilt, and may need changes, before they load on this version.

- `@oc-mui/plugin-system` 1.4.1 → 2.0.0
  - Removed `foo`.

### Product

- **Breaking:** Removed `foo`.

### Package versions

Published to npm:

- `@oc-mui/app-runtime` 1.0.6 → 1.0.7
- `@oc-mui/plugin-core` 1.2.1 → 1.2.2
- `@oc-mui/plugin-system` 1.4.1 → 2.0.0
- `@oc-mui/plugin-testing` 1.0.6 → 1.0.7
- `@oc-mui/query` 2.2.0 → 2.2.1
- `@oc-mui/router` 1.1.5 → 1.1.6
- `@oc-mui/ui` 2.2.0 → 2.2.1

Bundled with the application:

- `@oc-mui/plugin-admin-marketplace` 1.2.4 → 1.2.5
- `@oc-mui/plugin-admin-marketplace-v2` 0.2.1 → 0.2.2
- `@oc-mui/plugin-core-episodes` 1.4.0 → 1.4.1
- `@oc-mui/plugin-core-series` 1.3.1 → 1.3.2
- `@oc-mui/plugin-core-upload` 1.1.6 → 1.1.7
- `@oc-mui/plugin-example` 1.0.6 → 1.0.7
- `@oc-mui/plugins` 1.0.7 → 1.0.8
- `@oc-mui/providers` 4.0.3 → 4.0.4
- `@oc-mui/remote-plugin-loader` 1.4.0 → 1.4.1

## 20.9.0

Built for Opencast 20.9 · Plugin API 1.2.0

First release built for Opencast 20.9 (before: 20.5). The bundles require Opencast 20.9 or a newer 20.x.

### Product

- Releases are published as signed JARs to the AMC Maven repository (`https://mvn.academic-moodle-cooperation.org/releases`), so an installation no longer has to build from source. The product version now reads `<Opencast major>.<Opencast minor>.<release>`: `20.9.0` is the first release built for Opencast 20.9 and requires Opencast 20.9 or a newer 20.x. Every release is described in `CHANGELOG-<major>.md` and in its GitHub Release, which also name the plugin API version.

### Changes

- New `app.darkMode` setting (default `true`). Set it to `false` to keep the UI in the light appearance and hide the Light/Dark/System toggle in the header. `ThemeModeProvider` takes a matching `darkMode` prop, and `useThemeMode()` now reports `darkModeEnabled`; `setTheme` does nothing while dark mode is off.
  (`@oc-mui/ui`, `@oc-mui/ui-config`, `@oc-mui/query`)
- Remove the unused `@tanstack/react-table` dependency. The plugin never imported it; tables come from `@oc-mui/ui`.
  (`@oc-mui/plugin-core-upload`)
- `DateTimePicker`: the clear button now empties the whole picker (trigger field, selected day and the popover's time field) instead of only the trigger field. The popover's time field shows seconds when the picker has `granularity="second"`, and it takes the accessible name of the picker (`aria-label` or `aria-labelledby`) instead of having none. `jsDate` is documented as a starting value: a later change of the prop is ignored, use `value` and `onChange` to drive the picker from outside.
  (`@oc-mui/ui`)
- `DateTimePicker`: a picker started with `jsDate` now opens with that day selected in the calendar and that time in the popover's time field; both were empty while the trigger field showed the value. The popover's time field also follows the `hourCycle` prop like the trigger field does, instead of always using the locale's hour cycle. The starting value is not reported through `onJsDateChange`.
  (`@oc-mui/ui`)
- Update dependencies to their latest minor and patch releases (`@eslint/js`, `typescript-eslint`, `globals`, `eslint-config-prettier`, `@tanstack/react-query-devtools`, `react-aria`, `react-stately`). No behaviour change.
  (`@oc-mui/eslint-config`, `@oc-mui/query`, `@oc-mui/ui`)
- Update dependencies to their latest minor and patch releases (`typescript-eslint`, `eslint-plugin-turbo`, `@tanstack/react-query-devtools`). No behaviour change.
  (`@oc-mui/eslint-config`, `@oc-mui/query`)
- Add `episodesTable.defaultLayout` (`"list"` | `"gallery"`) to choose the view the episodes table opens in. The user's own list/gallery choice is now remembered in the browser and wins over the configured default.
  (`@oc-mui/plugin-core-episodes`)
- The episodes table reads the saved layout, sorting and column choices from the browser on its first render, so it no longer briefly shows the default layout before switching to the saved one.
  (`@oc-mui/plugin-core-episodes`)
- Episodes list and gallery view now remember shown/hidden columns separately. The list keeps the existing stored choices; the gallery starts from its configured defaults.
  (`@oc-mui/plugin-core-episodes`)
- Add `episodesTable.showScheduled` to the episodes config (default `true`). Set it to `false` to hide events that are still scheduled (not recorded yet) from the episodes table, for deployments that list upcoming recordings elsewhere. The rows are filtered per page in the browser, since Opencast has no server-side filter that excludes a status.
  (`@oc-mui/plugin-core-episodes`)
- The default footer shows the plugin API version next to the product version (`Management UI v20.9.0 · Plugin API 1.2`). The product version names the Opencast version a build is for; the plugin API version is the number that tells whether a plugin fits the host.
  (`@oc-mui/plugin-core`)
- Update the GraphQL code generator to its next major releases. The generated hooks and types are unchanged.
  (`@oc-mui/query`)
- Update `i18next` to version 27, `react-i18next` to version 18 and `i18next-browser-languagedetector` to version 8. The public API of `@oc-mui/i18n` is unchanged. An empty translation value (`""`) keeps rendering as blank: the host now sets `returnEmptyString` explicitly, because i18next 27 would otherwise fall back to the other language or the key.
  (`@oc-mui/i18n`)
- Update `i18next-http-backend` to version 4. It uses the browser's own `fetch` and no longer ships a polyfill. No behaviour change.
  (`@oc-mui/i18n`)
- Update the test environment `jsdom` to version 31. Development dependency only; no behaviour change.
  (`@oc-mui/i18n`, `@oc-mui/plugin-system`, `@oc-mui/plugin-testing`, `@oc-mui/query`, `@oc-mui/router`, `@oc-mui/store`, `@oc-mui/ui`, `@oc-mui/plugin-core-episodes`)
- The version pills on the default landing page show the current contract versions again: Manifest 1.2 and Runtime API 1.2 (they read 1.1 and 1.0). The Runtime API pill now follows `PLUGIN_API_VERSION`, and a unit test compares all four pills with the contracts reference.
  (`@oc-mui/ui`)
- `loadAndRegister` now waits for a plugin's async `initialize()` before it resolves, so a config plugin that registers its `app:config` overlay after an `await` has done so before the caller re-reads the config. A rejected async `initialize()` is logged as a warning and added to `LoadResult.warnings` instead of going unhandled; the plugin stays registered. A new optional `registerAfter` promise holds a plugin's fragments, stylesheet and registration until it settles while the bundle is still fetched straight away, so a caller can fetch several plugins in parallel and register them in a fixed order.
  (`@oc-mui/remote-plugin-loader`)
- The sidebar no longer shows a navigation entry twice. Entries were keyed by their translated title, and two plugins whose title keys end the same way (for example `nav.title`) shared one placeholder label while their translations loaded, which left a duplicate row behind.
  (`@oc-mui/ui`)
- `PluginManager.register()` restores the plugin context when `initialize()` or `activate()` throws, so a failing plugin no longer lends its name to the ids registered after it. A plugin that registers another plugin from its own `initialize()` keeps its context afterwards.
  (`@oc-mui/plugin-system`)
- A GraphQL error on a field of a single record no longer fails the whole request. When every error's path runs through a list entry (for example one event's publication URI failing to resolve), the fetcher logs a warning and returns the partial data, so the Videos and Series tables still load. Errors that concern the request as a whole, such as an authorization failure, still fail it.
  (`@oc-mui/query`)
- A series title longer than 255 characters is no longer saved, neither when editing a series nor when creating one. A message asks to shorten it and to use the description for further detail. Opencast keeps at most 255 characters of a series title and used to cut the rest off without notice. Characters are counted as the database counts them, so an emoji counts as one.
  (`@oc-mui/plugin-core-series`, `@oc-mui/i18n`)
- Opening a protected page without a session now leads to the login page on backends that answer anonymous API requests with a redirect to a single-sign-on login. Before, the browser followed that redirect into a cross-origin failure and the app showed the 503 "Couldn't verify your session" page. A 401/403 from the session check with no user is also redirected to login now instead of staying on "Checking authentication…".
  (`@oc-mui/query`, `@oc-mui/router`)
- The `outline` variant of `SidebarMenuButton` shows its 1px line again, at rest and on hover. Its shadow wrapped the sidebar colour tokens in `hsl()`, which is invalid now that the tokens hold complete colours, so the browser dropped the whole declaration.
  (`@oc-mui/ui`)
- Behind single sign-on, a deep link opened without a session now ends on the requested page after signing in, instead of on the app root. Before handing off to the identity provider, the login route remembers the requested path in the browser tab (only paths inside the app, for at most 10 minutes), and the first load with a signed-in session goes on to it. No configuration change is needed.
  (`@oc-mui/router`)
- Update `tailwind-merge` to version 3, the release line built for Tailwind CSS 4. Class lists that use Tailwind 4 syntax (`w-(--var)`, the trailing `!` modifier) are now merged correctly; in the collapsed sidebar the user menu button loses its extra padding as a result.
  (`@oc-mui/ui`)
- The preset's colour classes resolve to `var(--token)` instead of `hsl(var(--token))`. The design tokens hold complete colours, so the `hsl()` wrapper produced invalid values and a plugin's own Tailwind build lost every colour class the host did not also generate. `bg-sidebar` now reads `--sidebar` and `bg-footer` reads `--color-footer`, the names the host stylesheet actually defines.
  (`@oc-mui/tailwind-config`)
- Declare a cascade layer `ui`, split into `ui.parts` and `ui.style`, between `base` and `plugins`. The layer order is now `theme, base, ui, plugins, components, utilities`; the order of the existing layers among themselves is unchanged. The layer is empty for now, so nothing renders differently. It is where the look of the base components moves to: from there a plugin's stylesheet and a caller's utility class beat a component's own look in every state, without `!important`. Theme Contract 2.2; the version pill on the default landing page reads 2.2.
  (`@oc-mui/ui`)

### Package versions

Published to npm:

- `@oc-mui/app-runtime` 1.0.5 → 1.0.6
- `@oc-mui/eslint-config` 1.1.3 → 1.1.4
- `@oc-mui/i18n` 1.2.0 → 1.3.0
- `@oc-mui/plugin-core` 1.2.0 → 1.2.1
- `@oc-mui/plugin-system` 1.4.0 → 1.4.1
- `@oc-mui/plugin-testing` 1.0.5 → 1.0.6
- `@oc-mui/query` 2.1.2 → 2.2.0
- `@oc-mui/router` 1.1.4 → 1.1.5
- `@oc-mui/store` 1.2.0 → 1.2.1
- `@oc-mui/tailwind-config` 1.0.3 → 1.0.4
- `@oc-mui/ui` 2.1.0 → 2.2.0
- `@oc-mui/ui-config` 2.0.1 → 2.1.0

Bundled with the application:

- `@oc-mui/plugin-admin-marketplace` 1.2.3 → 1.2.4
- `@oc-mui/plugin-admin-marketplace-v2` 0.2.0 → 0.2.1
- `@oc-mui/plugin-core-episodes` 1.3.2 → 1.4.0
- `@oc-mui/plugin-core-series` 1.3.0 → 1.3.1
- `@oc-mui/plugin-core-upload` 1.1.5 → 1.1.6
- `@oc-mui/plugin-example` 1.0.5 → 1.0.6
- `@oc-mui/plugins` 1.0.6 → 1.0.7
- `@oc-mui/providers` 4.0.2 → 4.0.3
- `@oc-mui/remote-plugin-loader` 1.3.0 → 1.4.0
