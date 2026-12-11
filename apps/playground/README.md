# Playground

A dev-only app next to the shell. Today it hosts the **component gallery**: every base component of `@oc-mui/ui` in its variants, sizes and states, switchable across the shipped example themes, light and dark.

The gallery is also a measuring surface. The scripts in [`scripts/`](./scripts/) capture it, dump its computed values, check whether a class passed by a caller wins and measure the role contract ([The look of a component](../../docs/contribute/component-look.md)), so a change to how a base component gets its look can prove that the default look did not move. The procedure: [Proving the look is unchanged](../../docs/contribute/visual-proof.md).

## Usage

```bash
pnpm --filter=playground dev      # http://127.0.0.1:3001/
```

The gallery keeps its state in the URL:

| Parameter | Values | Meaning |
|---|---|---|
| `theme` | `default`, or an id from `apps/shell/public/plugins/themes/index.json` | The theme sheet loaded on top of the defaults |
| `mode` | `light`, `dark` | Appearance |
| `style` | `default` | Written to `data-style` on the root element. The library ships no style yet |
| `only` | a section or fixture id, e.g. `button`, `menu-entries` | Render just that one. A fixture is rendered only this way |
| `open` | an overlay id, e.g. `dialog` | Open that overlay on load |
| `chrome` | `0` | Hide the toolbar and the index |
| `now` | an ISO date | The moment the page believes it is. Default: 2026-01-08T12:00:00Z |
| `clock` | `live` | Use the real clock and real random numbers instead |

## Layout

```
src/gallery/
├── Gallery.tsx        # the list of sections and fixtures
├── sections/          # the sections, grouped by kind; one per file in packages/ui/src/components/ui/
├── fixtures/          # hard states and the cascade: sidebar-states, menu-entries, precedence, layers, roles
├── marks.ts           # shot() and marks(): what the scripts read from an element
├── determinism.ts     # the fixed clock and the seeded Math.random()
└── translations.ts    # the English texts of the shared namespace, for the components that translate
scripts/               # measure, capture, compare, dump-computed, check-caller-wins, check-roles
```

## Non-goals

- Not a production app. Not shipped to Opencast. No JAR is produced.
- Not the feature surface for users. That is `apps/shell`.
- Not a plugin template. See [`plugins/example/`](../../plugins/example/) or scaffold a new one with `pnpm create-plugin <name>`.

## Planned

Running a single plugin in isolation against a mocked shell ([ADR-003](../../docs/reference/decisions/003-shell-plus-core-plugins.md), [`docs/reference/open-followups.md`](../../docs/reference/open-followups.md) §6, item 3) is still the plan for this app and is not affected by the gallery.

## See also

- [`apps/shell/`](../shell/), the production app.
- [`packages/app-runtime/`](../../packages/app-runtime/), the standalone/integrated dual-mode runtime the playground builds on.
