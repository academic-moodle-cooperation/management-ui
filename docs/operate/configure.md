# Configure

For Opencast admins. Afterwards you'll have `config.json` set up for the cases most deployments need: branding, locale, enabled plugins, authentication.

## The file

One file on the Opencast host configures the whole UI: `$OPENCAST_HOME/etc/ui-config/mh_default_org/management-ui/config.json`. Opencast serves it at `/ui/config/management-ui/config.json` and the shell fetches it once at boot, so a change takes effect when you **edit the file in place and reload the browser** — no rebuild, no Opencast restart.

Omit what you don't override. Anything the file leaves out falls back to the built-in defaults plus the defaults each plugin contributes at runtime, so the file only has to carry your deployment's deviations.

## A worked example

Switch the deployment to the shipped `forest-sage` theme and drop the upload feature:

```json
{
  "app": {
    "theme": "forest-sage",
    "enabledPlugins": ["core", "episodes", "series", "admin", "config"]
  }
}
```

Save, reload: the colours change and **Upload** disappears from the sidebar. Why it looks like this:

- **`app.theme`** names a theme; the shell loads `<name>.css` on top of the always-present `default` baseline. Shipped in the core bundle: `aurora`, `ember`, `forest-sage`, `heritage-burgundy`, `modern`, `modern-slate`, `oxford-navy`, `press`, plus `example` — which is a sample, not a design. Light/dark is a separate toggle in the header, not a theme (turn it off with `app.darkMode`, below); an organization's own theme comes from a theme plugin.
- **`app.enabledPlugins` replaces the default list wholesale** — arrays never merge item by item, so disabling one plugin means listing all the others. The default is `["core", "episodes", "series", "upload", "admin", "config"]`; this drops `upload`. Always keep `core` and `config`. **Mind the naming:** these are namespaces, not sidebar labels — the entry a user sees as **Videos** is the `episodes` namespace, and there is no `videos` key anywhere.
- Everything unnamed — locale, auth, branding, plugin slices — is omitted and stays at its default. Keep whatever your file already carries; this shows a deployment whose *only* customizations are these two.

## When a change does not take

**This is the trap that costs operators the most time.** A plugin's slice under `plugins[<id>]` is validated against that plugin's schema. On failure the shell does not error out: it logs `plugin:<id> config validation failed; falling back to defaults` to the browser console and silently uses the plugin's defaults — the *entire* slice, not just the offending key. One typo'd key or wrong type therefore makes a whole slice look ignored.

**Checking for it takes two steps, not one.** Validation happens inside the React hook that reads the slice, so it only runs when a component using that slice mounts — *not* on page load. After every change: reload **and navigate to the screen the slice belongs to** (an `episodes` slice needs the Videos screen), with the console open the whole time. A clean console on the landing page proves nothing.

## Login

`auth.loginUrl` and `auth.logoutUrl` only say **where** to send users. *Which* method is enforced, and the identity-provider wiring behind it, lives in Opencast's `etc/security/mh_default_org.xml` plus the matching `security-*` module (Shibboleth, OpenID Connect, CAS, JWT, LDAP, LTI) — see the [Opencast documentation](https://docs.opencast.org/), not this project. The `/login` route picks its UX from the URL you configure:

- A `j_spring_security_*` URL — the right choice for a stock Opencast without an IdP — makes the shell render its own themed form, post the credentials, and return the user to the route they were headed for.
- Any other URL is treated as an external IdP and redirected to **verbatim**. Encode the post-login return target inside the URL with the parameter your IdP expects (Shibboleth's `target=`, OIDC's `redirect_uri`, CAS's `service=`); the shell appends nothing of its own, and the app root is the usual target. Before the hand-off the shell remembers the page the user asked for in the browser tab (`sessionStorage`, for 10 minutes, only paths inside the app), and the first load with a signed-in session goes on to it. No configuration is needed for that.

Wiring this on a stock Opencast, including the redirect its security config performs first: [Install → Point login at your backend](./install.md#point-login-at-your-backend). Organizations that would rather not edit the bundled file at all typically ship these overrides in a small `.local-plugins/<org>-config/` plugin that registers an `app:config` overlay, which wins over `config.json` ([Configuration model → Layered merge](../reference/configuration.md#layered-merge)).

## Branding

All under `app.*` and applied at runtime once the config loads, so a deployment rebrands without a rebuild:

- **`HtmlDocumentTitle`** — the document title. An empty value falls back to `Management UI`; a dev server prefixes `[DEV] `.
- **`logoUrl` / `orgLogoUrl`** — the app logo and an optional organization logo (empty by default).
- **`faviconUrl`** — default `assets/favicon/favicon.svg`, a *relative* URL resolved against the app's base path. The shell drops any existing favicon links and injects the configured SVG plus an `.ico` link derived from it (`.svg` → `.ico`) for browsers without SVG-favicon support, so ship both files side by side.
- **`locale`** — the active language. Plugins ship their own translations.
- **`darkMode`** — default `true`. Set it to `false` when your theme has no dark variant: the UI then always uses the light appearance and the Light/Dark/System toggle disappears from the header. A user's earlier choice is kept in their browser, so it comes back if you switch dark mode on again. Write it as a JSON boolean, `false` not `"false"`: any other value is ignored with a console warning and dark mode stays on. A user whose OS or earlier choice is dark may still see the loading screen in dark for a moment, because the shell cannot read `config.json` until after the first paint.

## Look it up

- [Configuration model](../reference/configuration.md) — the full key reference, the three-layer merge order, `enabledPlugins` vs. the per-plugin `enabled` switch, and what serves the file in each dev mode.
- [Troubleshooting](./troubleshooting.md) — a change that still does not take, and which metadata fields the backend accepts at all.
- [Backend configuration](./backend-config.md) — the settings that live on the server rather than in this file.
