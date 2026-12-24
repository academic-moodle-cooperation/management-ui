# Styling

For plugin developers writing UI. Afterwards you'll have styled a plugin with theme tokens instead of hardcoded colors, fonts, and spacing — so it looks native in every deployment without code changes.

Reference — the token tables are for looking up, not for reading through. This is the **Theme Contract**; its current version and stability guarantees are in [Contracts → Theme](../reference/contracts.md#3-theme-contract).

## The one rule

**Use semantic tokens and shared UI components. No hardcoded colors.**

| Layer | Owns |
|-------|------|
| **Host shell** | App chrome (sidebar, header, footer), shared components in `@oc-mui/ui` |
| **Org theme** | Token values (`--primary`, `--sidebar`, fonts, radius) |
| **Plugin** | Markup it renders itself — pages, cards, scoped wrappers |

## Tokens

Defined in [`packages/ui/src/styles/globals.css`](../../packages/ui/src/styles/globals.css) and exposed as Tailwind utility classes. Org themes override the values; consumers stay the same.

### Surfaces & text

| Token | Tailwind | Purpose |
|-------|----------|---------|
| `--background` / `--foreground` | `bg-background` / `text-foreground` | Page surface and default text |
| `--card` / `--card-foreground` | `bg-card` / `text-card-foreground` | Card and panel surfaces |
| `--popover` / `--popover-foreground` | `bg-popover` / `text-popover-foreground` | Popovers, dropdowns |
| `--primary` / `--primary-foreground` | `bg-primary` / `text-primary-foreground` | Primary actions |
| `--secondary` / `--secondary-foreground` | `bg-secondary` / `text-secondary-foreground` | Secondary surfaces |
| `--muted` / `--muted-foreground` | `bg-muted` / `text-muted-foreground` | Subdued backgrounds, de-emphasized text |
| `--accent` / `--accent-foreground` | `bg-accent` / `text-accent-foreground` | Accent highlights |
| `--destructive` / `--destructive-foreground` | `bg-destructive` / `text-destructive-foreground` | Danger actions |

### Borders & focus

| Token | Tailwind |
|-------|----------|
| `--border` | `border-border` |
| `--input` | `border-input` |
| `--ring` | `ring-ring` |

### Status

| Token | Tailwind |
|-------|----------|
| `--ok` / `--ok-foreground` | `bg-ok` / `text-ok-foreground` |
| `--warning` / `--warning-foreground` | `bg-warning` / `text-warning-foreground` |
| `--error` / `--error-foreground` | `bg-error` / `text-error-foreground` |
| `--info` / `--info-foreground` | `bg-info` / `text-info-foreground` |

### Sidebar

| Token | Tailwind |
|-------|----------|
| `--sidebar` / `--sidebar-foreground` | `bg-sidebar` / `text-sidebar-foreground` |
| `--sidebar-primary` / `--sidebar-primary-foreground` | active item |
| `--sidebar-accent` / `--sidebar-accent-foreground` | hover state |
| `--sidebar-border` | `border-sidebar-border` |
| `--sidebar-ring` | `ring-sidebar-ring` |

### Typography & layout

| Variable | Purpose |
|----------|---------|
| `--font-sans` | Body font |
| `--font-mono` | Monospace |
| `--font-heading` | Headings (defaults to `--font-sans`) |
| `--radius` | Base radius — `sm`, `md`, `lg`, `xl` derived from it |
| `--spacing-tight` / `--spacing-normal` / `--spacing-relaxed` | `0.5rem` / `0.75rem` / `1rem` |
| `--duration-transition` | Default animation speed (`150ms`) |

### Charts

`--chart-1` through `--chart-5` → `bg-chart-1` etc. Use for data visualization series.

## Rules

**Do**

- Use semantic token classes (`bg-card`, `text-muted-foreground`, …).
- Use components from `@oc-mui/ui/components` (Button, Card, Input, Table, …).
- Use `lucide-react` for icons — provided by the host.
- Scope any custom CSS to plugin-owned markup.
- Override theme tokens in **theme CSS files**, not in plugin components.

**Don't**

- Hardcode hex/rgb/hsl/oklch colors.
- Use Tailwind's raw palette classes (`text-gray-900`, `bg-amber-50`, `focus:ring-indigo-600`, …) — they ignore the theme tokens and break in dark mode and under org themes. **Lint-enforced** since #297 (`local/no-palette-classes`); genuinely intentional fixed colors need an `eslint-disable-next-line` with a reason.
- Hardcode font families — use `font-sans`, `font-heading`, `font-mono`.
- Bundle your own copy of shadcn/ui.
- Apply global styles that escape your plugin's DOM.
- Use `!important` on utility classes.

### Example

```tsx
// Correct
<div className="bg-background text-foreground">
  <h1 className="text-3xl font-bold font-heading">Dashboard</h1>
  <p className="text-muted-foreground">Summary view</p>
  <Card>
    <CardContent>
      <Badge className="bg-ok text-ok-foreground">Active</Badge>
    </CardContent>
  </Card>
</div>

// Wrong
<div className="bg-white text-gray-900">
  <h1 style={{ fontFamily: "Inter" }}>Dashboard</h1>
  <span className="bg-green-500 text-white">Active</span>
</div>
```

## Load order

Remote/JAR plugin CSS is loaded into the **`plugins` cascade layer**, which the host declares *between* Tailwind's `base` and `utilities` layers (in `@oc-mui/ui`'s `globals.css`: `theme, base, ui, plugins, components, utilities`). Two consequences:

- **Your utilities beat the host's preflight reset.** Tailwind's `base` layer zeroes every margin and padding and makes `h1` inherit its font size. Because `plugins` sits above `base`, your `mt-10`, `sm:py-40` or `sm:text-6xl` apply even on a deployment whose host build never generated those classes.
- **The host's utilities beat yours where class names collide.** Your build carries utilities of its own, and the host's DOM uses the same class names. If `plugins` sat above `utilities`, your plain `.hidden` would beat the host's `md:block` on the sidebar wrapper and the sidebar would disappear. Host chrome must never depend on what a plugin ships, so `utilities` stays on top.

The price of the second rule shows up only on your own DOM, and only when a responsive variant that *only your sheet* generated competes with a base utility the host also has — `text-4xl sm:text-6xl` renders at 4xl when the host ships `.text-4xl` but not `.sm:text-6xl`. Layers beat specificity, so a more specific selector in your sheet does not help. Escalate with Tailwind's important modifier instead:

```tsx
<h1 className="text-4xl sm:text-6xl!">…</h1>
```

An `!important` declaration inverts the layer order, and it only ever matches your own class names, so it cannot reach host chrome. Use it for the handful of responsive variants that matter, not as a default.

### The `ui` layer

Below `plugins` sits the layer `ui`. It is reserved for `@oc-mui/ui`: the look of a base component lives there once that look is a stylesheet ([ADR-004](../reference/decisions/004-component-look-as-role-stylesheet.md)). It has two parts, in this order:

| Layer | Holds |
| --- | --- |
| `ui.parts` | one stylesheet per base component |
| `ui.style` | an optional style that reshapes single components, and therefore beats `ui.parts` |

Because `ui` is below `plugins` and `utilities`, a rule of your plugin's stylesheet and a utility class you pass to a component both beat the component's own look, in every state and without `!important`. Because it is above `base`, the host's preflight reset does not reach a component.

The components move into `ui` one at a time. Moved so far: `Button` (and `buttonVariants()`), `Input`, `Textarea`, `Label` and `Checkbox`. For a moved component two things change for you:

- **A class you pass wins in every state.** `<Button className="bg-card">` used to keep the button's own fill under the pointer, because the button's `hover:` utility and your class were equals in the same layer. Now your class holds under the pointer, with focus and while pressed. If you want the state back, say so: `hover:bg-accent`. The same holds for the dark variant and for a breakpoint: `<Input className="bg-background">` keeps that fill in dark mode, and `<Input className="text-xs">` keeps that size on a wide screen, where the input's own `dark:` and `md:` utilities used to win.
- **Its look is no longer a set of utility classes.** A selector that aimed at one of them (`.bg-primary`, `[class*="rounded-md"]`) stops matching. Select on the component's marks instead (`.cn-button`, `.cn-button-variant-outline`, `.cn-input`, `.cn-textarea`, `.cn-label`, `.cn-checkbox`).

### No preflight in a plugin stylesheet

Your stylesheet sits in `plugins`, above `ui`. If it ships Tailwind's preflight reset (`* { border: 0 solid; padding: 0 }`, `button { background-color: transparent }`), that reset beats the look of every moved component, on every screen of the host. Three ways the reset gets into a stylesheet, none of which a plugin needs:

| In your CSS entry | Why it is wrong |
|---|---|
| `@import "tailwindcss";` | The whole framework, preflight included |
| `@import "tailwindcss/preflight";` or `@tailwind base;` | The reset itself |
| `@import "@oc-mui/ui/globals.css";` | The host's complete stylesheet: preflight, and a second copy of every component stylesheet inside `plugins` |

Import `tailwindcss/theme` and `tailwindcss/utilities` only, as in the entry point shown below. The contract test checks it: `harness.expectNoPreflight()` reads every stylesheet of your plugin, sources and build output ([Testing a plugin](testing.md)).

A plugin cannot write into `ui`. The loader nests a plugin's stylesheet inside `plugins` as a whole, so a `@layer ui { … }` block in it creates a layer of that name *inside* `plugins` and does not reach the host's `ui` layer. This is measured, not only read from the specification: the gallery's layer probe loads such a sheet the way the loader does, and in Chromium, Firefox and WebKit the block behaves like any other layer of the plugin's own sheet. Its rules therefore sit above every component's look, the same as the rest of your sheet, and they are still below the host's `utilities`. Do not use the name: it reads as if it did something it does not.

A component that has not moved yet still carries its look in utility classes and behaves as before.

> **Why the order matters more than it looks.** Several complete Tailwind builds
> reach the page — the `@oc-mui/ui` stylesheet ships one scanning `packages/ui`,
> the shell ships another scanning the apps and plugins, and each remote plugin
> may add its own. Utilities that appear in more than one are identical and
> harmless. The trap is a *base* utility in a later sheet beating a *responsive
> variant* that only an earlier sheet generated: they have equal specificity, so
> the later one wins and `flex-col md:flex-row` silently stays a column at every
> width. The shell therefore imports `@oc-mui/ui/globals.css` explicitly before
> its own `app.css` and scans `packages/ui` as well, so the last sheet is always
> a superset.
>
> That ordering rule governs the **host's own** stylesheets among themselves.
> Between the host and your plugin, cascade-layer order is resolved before load
> order, so you do not need to position your build relative to the host's — the
> `plugins` layer decides, as described above.
>
> One more trap, on the host side: a `postcss.config.*` that adds
> `@tailwindcss/postcss` on top of `@tailwindcss/vite` runs Tailwind twice and
> can rewrite the `@layer` statement. The host ships no PostCSS config for that
> reason (`@oc-mui/ui/postcss.config` is a deprecated no-op).

The implied entry point for plugin CSS (the layer names are the host's, declared in [`packages/ui/src/styles/globals.css`](../../packages/ui/src/styles/globals.css), without `ui`, which is reserved for `@oc-mui/ui`). Note that the loader nests your whole sheet inside the host's `plugins` layer, so a `@layer` statement in your sheet only orders rules *within* your sheet; it cannot move your rules relative to the host's layers:

```css
@layer theme, base, plugins, components, utilities;

@import "tailwindcss/theme" layer(theme);
@import "tailwindcss/utilities" layer(utilities);

@layer plugins {
  /* Scoped overrides, see below */
}
```

## Overrides

When you must restyle a host or shared component:

1. Wrap the area in a plugin-specific root class or `data-` attribute.
2. Put the override in a scoped rule inside `@layer plugins`.
3. Prefer changing theme tokens over component-level CSS.
4. If the host sets the same property through a utility class on that element, the override needs `!important` — the host's `utilities` layer sits above `plugins` (see [Load order](#load-order)).

```css
@layer plugins {
  .my-plugin-sidebar [data-sidebar="menu-button"][data-active="true"] {
    background-color: var(--sidebar-primary);
    color: var(--sidebar-accent-foreground);
  }
}
```

## Dark mode

Light/dark is the **appearance axis**, separate from the org-branding theme (`app.theme`). The shell mounts `ThemeModeProvider` (from `@oc-mui/ui`, a small in-house provider with no third-party dependency) and renders a Light/Dark/System toggle in the header. It defaults to the user's OS preference and persists their choice in `localStorage` under the key `theme`, applying a `.dark` class on `<html>` that activates the dark token block in `globals.css`. The shell's `index.html` applies that class once more before React mounts, so there is no light flash on first paint. A plugin that needs to know the current appearance (say, to configure a chart library) reads it with `useThemeMode()` from `@oc-mui/ui/components`, which returns `theme` (the choice), `resolvedTheme` (what is applied), `systemTheme` (the OS preference), `darkModeEnabled` and `setTheme`. A deployment can switch dark mode off with `app.darkMode: false` ([Configure → Branding](../operate/configure.md#branding)); then `darkModeEnabled` is `false`, `resolvedTheme` is always `"light"`, `setTheme` does nothing, and the header toggle is hidden. Plugins need no code for this case.

**Your plugin gets dark mode for free — if you follow the one rule.** Because every semantic token (`--background`, `--primary`, `--sidebar`, …) already has a `.dark` value, a plugin that uses the token-backed utilities (`bg-background`, `text-foreground`, `border-border`, `text-muted-foreground`, …) flips automatically. You do nothing.

You only need to think about dark mode when you reach for a **non-token** color — which you should avoid, but if you must, use Tailwind's `dark:` variant so both appearances are covered:

```tsx
// ✅ token-backed — adapts automatically
<div className="bg-card text-card-foreground border border-border" />

// ⚠️ one-off color — cover both appearances explicitly
<div className="bg-emerald-50 dark:bg-emerald-950" />

// ❌ never — breaks in dark mode
<div className="bg-white text-black" />
```

> Verify your plugin in **both** appearances (toggle in the header). If something looks wrong in dark mode, it's almost always a hardcoded color that should be a token.

## How themes work

A theme is a CSS file that overrides token values — color **and** structure (radius, fonts, shadows, spacing). Plugins pick them up automatically.

```css
/* <theme>.css */
:root {
  --primary: oklch(0.45 0.15 250);
  --sidebar: oklch(0.20 0.05 250);
  --radius: 0.5rem;
  --font-heading: Georgia, "Times New Roman", serif; /* system stack or a self-hosted font — see below */
}

.dark {
  --primary: oklch(0.65 0.18 250);
  --sidebar: oklch(0.15 0.03 250);
}
```

**No remote web fonts.** Never `@import` Google Fonts (or any font served by a third party): it sends every user's IP to that party, which is a GDPR problem for EU/university deployments, and it breaks offline/air-gapped installs. Three options stay open:

- **Inherit the host font.** A theme that sets no `--font-*` keeps Geist, which `@oc-mui/ui` bundles as `woff2` files (no network request). Most shipped themes do this.
- **System font stacks.** Set `--font-*` to platform fonts (`Georgia, …`, `system-ui, …`) — zero bytes, zero requests.
- **Ship your own font with the theme.** Fonts are a theme's job, not the host's: put the `woff2` files next to the theme CSS, declare them with `@font-face` using *relative* `url()`s (they resolve against the CSS file, wherever it is served from — `public/plugins/themes/`, a JAR's `/static/plugins/<org>/`, or a registry), and point `--font-sans` / `--font-heading` at the family. Use a font whose licence permits redistribution (e.g. SIL OFL). Same origin as the CSS means no new party learns who is browsing; a registry theme's fonts go through the same allowlist as its CSS.

Beyond the typeface, `--radius`/`--shadow-*`/`--spacing-*` give a theme its character. See `apps/shell/public/plugins/themes/*.css` for worked examples.

**Where themes live & how they're served:**

| Theme kind | Location | Applied via |
| --- | --- | --- |
| Shipped showcase themes | `apps/shell/public/plugins/themes/<name>.css`, listed in `index.json` next to them | marketplace **and** `app.theme` |
| Org themes (dev) | `.local-plugins/<org>/themes/<org>.css` | `app.theme` |
| Org themes (prod) | the org's JAR, served at `/static/plugins/<org>/<org>.css` | `app.theme` |

> When you add or remove a shipped theme, update `apps/shell/public/plugins/themes/index.json` as well — the marketplace lists shipped themes from that file (id, name, tagline, author); the CSS itself is never parsed for metadata.
>
> The marketplace also lists org themes, found by requesting the two org paths above for every deployed or local plugin. A feature plugin's own stylesheet can sit at the same path, so the marketplace lists the file as a theme only when it sets at least one of `--background`, `--card`, `--primary`, `--sidebar`, `--muted` or `--border` in a plain `:root { … }` or `.dark { … }` block. `app.theme` is not affected by this check — it loads whatever the path serves.
>
> Theme CSS **must be served as a raw `text/css` static file**. A `.css` under a *source* dir (e.g. `plugins/themes/`) is returned by Vite as a JS module (dev) or the SPA `index.html` fallback (build), so a `<link rel="stylesheet">` "loads" it (200) but applies nothing. That's why shipped themes live under `public/`. The default baseline (`apps/shell/src/themes/default.css`) is the one exception — it's `import`ed directly by the shell, not loaded by name.

## Roles

Design tokens (`--primary`, `--border`, `--radius`) reach every component at once. A **role** reaches one meaning: the fill of the primary action, the line of an invalid field, the colour of the focus line. A **shared measure** is a size the design states once and several components read, such as the height of a control. A theme sets them exactly like tokens, on the root element and again inside `.dark`:

```css
/* <theme>.css */
:root {
  --primary: oklch(0.45 0.15 250);
  --action-primary-bg-hover: oklch(0.38 0.15 250); /* instead of the fill at 90% */
  --action-secondary-border-color: oklch(0.45 0.15 250);
  --control-height: 2.5rem;
  --focus-line-width: 2px; /* a focus line … */
  --focus-line-offset: 2px; /* … with a gap … */
  --focus-ring-width: 0px; /* … and no halo */
}

.dark {
  --action-primary-bg-hover: oklch(0.72 0.14 250);
  --action-secondary-border-color: oklch(0.65 0.18 250);
}
```

A role that is not set costs nothing: the component shows its default look, which is derived from the tokens. A theme that sets tokens only keeps working unchanged.

- The names are listed in [Roles and shared measures](../reference/roles.md), generated from [`roles.json`](../../packages/ui/src/styles/roles.json). Only components whose look has moved into the `ui` layer read roles; today the button, the input, the textarea, the label and the checkbox.
- **The list is not stable yet.** Names can change until the major version of `@oc-mui/ui` that completes the move. Until then, treat a role in a theme as something to re-check on an upgrade.
- A colour set on the root with a literal value applies in dark mode too, and replaces the component's own dark default. Set it again inside `.dark`.
- **A theme is a list of values**: custom properties on `:root` and inside `.dark`, plus `@font-face` for fonts it ships. No selectors, no other properties. A rule in a theme file is unlayered and would beat every component and every class a caller passes. `pnpm check:styles` checks the bundled themes for it.

What belongs to the shape of one component (a square corner, a denser padding, an underline) is not a role. It is a **style**, a short stylesheet in the layer `ui.style`; see [The look of a component](../contribute/component-look.md#worked-example-write-a-style).

## Review checklist

- [ ] No hardcoded colors, fonts, or sizes.
- [ ] Uses `@oc-mui/ui` components, not local shadcn copies.
- [ ] CSS entry declares explicit Tailwind layers.
- [ ] Any host-component overrides are scoped with a plugin-root selector.
- [ ] Renders correctly in light and dark mode.
- [ ] Renders correctly against the default theme **and** at least one org theme.
- [ ] Theme fonts are inherited, system stacks, or self-hosted next to the theme CSS — never a remote `@import`.

## Consuming `@oc-mui/ui` outside the monorepo

A page built outside this repository that renders `@oc-mui/ui` components by itself — a standalone app, or the development page of a plugin built in its own repo — gets working styling from a single import in its Tailwind entry:

```css
/* your-app/src/app.css */
@import "@oc-mui/ui/globals.css";
```

That one line pulls in Tailwind, the `tailwindcss-animate` plugin, the design tokens, the Geist fonts (bundled as `@font-face` `woff2` files inside `@oc-mui/ui` — not an external web font, so the "no external web fonts" rule above is intact), and a scan of `@oc-mui/ui`'s own compiled classes — so the components you render are styled. Tailwind v4 additionally auto-scans your plugin's own project, so the utility classes in your markup are generated too; only content sources Tailwind can't auto-detect need an explicit `@source`. Override tokens exactly as in-repo (see [Overrides](#overrides)) — your theme CSS sets the same `--*` variables.

> **Not for the stylesheet a plugin ships.** This import is the host's complete stylesheet, preflight and component stylesheets included. The stylesheet the host loads from your plugin must not contain it; use the entry point under [Load order](#load-order) for that one ([No preflight in a plugin stylesheet](#no-preflight-in-a-plugin-stylesheet)).
>
> The host application (the shell) declares the *app's* content sources in its own entry, [`apps/shell/src/app.css`](../../apps/shell/src/app.css), not in `globals.css` — which is why the shared stylesheet stays free of monorepo-specific paths and works unchanged for external consumers.

## See also

- [Contracts](../reference/contracts.md#3-theme-contract) — stability guarantees and versioning.
- [`packages/ui/src/styles/globals.css`](../../packages/ui/src/styles/globals.css) — the source-of-truth token list.
- [`apps/shell/public/plugins/themes/`](../../apps/shell/public/plugins/themes/) — the shipped showcase themes (worked examples of full design languages).
- [`apps/shell/src/themes/default.css`](../../apps/shell/src/themes/default.css) — the always-loaded baseline.
