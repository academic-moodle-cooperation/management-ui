# Proving the look is unchanged

For contributors who change how a base component of `@oc-mui/ui` gets its look. Afterwards you'll know how to show, with numbers, that the default look did not move by a pixel.

A change to the styling of a base component reaches every screen of every deployment. "I looked at it and it seems fine" is not enough for that, and a reviewer cannot repeat it. This page describes the proof a pull request brings instead: the same measurement taken twice, once on the base branch and once on your branch, and a comparison that says "same" or shows where it differs.

## What is measured

The [playground](../../apps/playground/README.md) hosts a **component gallery**: one section per file in `packages/ui/src/components/ui/`, plus five fixtures for what a section cannot show.

| Fixture | What it shows |
|---|---|
| `sidebar-states` | The side navigation collapsed to the icon rail, floating, inset, and as the sheet it becomes on a narrow screen |
| `menu-entries` | A dropdown menu, open, with every kind of entry and an open sub menu |
| `precedence` | Every component with a class passed by a caller and with a class that only a plugin stylesheet has |
| `layers` | A probe for the order of the cascade layers: rules in `ui.parts` and `ui.style` against the preflight reset, a plugin stylesheet and a caller's class, and a plugin stylesheet that names a layer `ui` itself (it stays inside `plugins`) |
| `roles` | A probe for the role contract: every component whose look is a stylesheet, plain, disabled and invalid, with nothing passed to it |

`layers` and `roles` are probes. They have cases for a check and nothing to look at, so they are left out of the captures and of the dump of computed values.

Five measurements are taken from the gallery, and a sixth from pages of the in-tree plugins:

| Measurement | Script | What it proves |
|---|---|---|
| Captures | `capture.mjs` | The pixels: each section at rest, each overlay opened, and marked elements under the pointer, with keyboard focus and pressed |
| Computed values | `dump-computed.mjs` | Every computed property of every element, at rest and in each state. Covers what a picture cannot show: a transition, a cursor, a value hidden behind another one |
| Caller wins | `check-caller-wins.mjs` | Whether a class passed to a component beats the component's own look, in every state |
| Roles | `check-roles.mjs` | Whether every role and shared measure of [`roles.json`](../../packages/ui/src/styles/roles.json) shows where the contract says, when it is set alone, and that nothing else moves ([The look of a component](component-look.md)). Measured on the branch only: the contract is the branch's |
| Shell pages | `playwright.shell-pages.config.ts` | Five screens of the real application against a mocked backend, light and dark: the four of the documentation screenshots and the default landing page with each of its three tabs |
| Plugin pages | `playwright.plugin-pages.config.ts` | Buttons as the in-tree plugins write them, on their pages: captures and computed values, light and dark, in each engine. See [Plugin pages](#plugin-pages) |

All scripts live in [`apps/playground/scripts/`](../../apps/playground/scripts/); each one documents its options at the top of the file.

## The proof, in three commands

```bash
# 1. The baseline: the packages of the base branch, measured with the gallery of your branch.
node apps/playground/scripts/measure.mjs --ref origin/develop --out tmp/gallery/base --shell

# 2. Your branch.
node apps/playground/scripts/measure.mjs --out tmp/gallery/head --shell

# 3. Compare. Exit code 0 means nothing differs.
node apps/playground/scripts/compare.mjs tmp/gallery/base tmp/gallery/head
```

If the base branch has moved on since you branched, `origin/develop` contains changes your branch does not have, and they show up as differences. Either update your branch first or measure the commit you branched from: `--ref $(git merge-base HEAD origin/develop)`.

`pnpm gallery:measure` and `pnpm gallery:compare` are shortcuts for the two scripts.

`compare.mjs` ends with one line per measurement, `same` or `DIFFERENT`. For a differing capture it writes a picture to `tmp/gallery/head/diff/` that shows the changed pixels in magenta; for differing values it prints the element, the state and the property.

Paste the summary into the pull request. A change that moves a component's look is accepted when every line says `same`.

### Baselines are generated, never committed

A baseline is only valid for the machine, the browser version and the base commit it was made on: a font renders differently on another operating system, and a new browser version moves anti-aliasing. So there is no baseline in the repository. Make one when you need it, into `tmp/`, which git ignores.

`--ref` checks the commit out into a temporary git worktree and copies the measuring instruments of your working tree over it: the playground with its gallery and scripts, and the files the shell and plugin-page captures need. Both sides are therefore measured with the same gallery and the same scripts, and the only thing that differs is the thing under test, the packages. A section you add on your branch is part of your baseline too.

## Plugin pages

The gallery shows a base component alone. A plugin writes it with classes of its own, next to other elements, and that is where a change to a component can show without the gallery noticing: a class of the plugin that used to lose now holds, or a button gets narrower and its neighbour moves. The scenes cover buttons, text fields, checkboxes and labels.

`--plugin-pages` measures that on real pages. It starts the shell with a mocked backend and drives it to six scenes:

| Scene | Page | Elements measured |
|---|---|---|
| `discover` | Marketplace, tab "Discover", with an invented registry | Remove and Install of a registry entry, refresh, the trigger of the developer section |
| `developer` | The same, with the developer section open | The URL field and the search field, also with focus; the three labels of the section; its two checkboxes, one of them also checked |
| `error-banner` | The same, after a load that failed | Dismiss |
| `loading` | The developer section while a plugin loads from a URL | Try and Install with their spinners, the disabled URL field and checkboxes |
| `theme-dialog` | Marketplace, tab "Themes", the dialog of an installed theme | Remove, also pressed |
| `series-back` | Series, the create dialog after picking a way to create one | Back |

```bash
# Baseline and branch, with the plugin pages, in three engines.
node apps/playground/scripts/measure.mjs --ref origin/develop --out tmp/gallery/base \
  --plugin-pages --engines chromium,firefox,webkit
node apps/playground/scripts/measure.mjs --out tmp/gallery/head \
  --plugin-pages --engines chromium,firefox,webkit
node apps/playground/scripts/compare.mjs tmp/gallery/base tmp/gallery/head
```

To measure only the plugin pages, add `--skip captures,computed,caller-wins,roles`. One engine takes about half a minute per side, after the build.

The output is in `<out>/plugin-pages/`: a capture of the viewport per scene and per element under the pointer or with focus, in `<engine>/<light|dark>/`, and `values-<engine>.json` with eighteen computed values of each element and of the icon inside it. `compare.mjs` adds two lines to its summary, one for the captures and one for the values, and prints every differing value with its element and state.

Three things in the scenes are staged, so that a state shows at all:

- The back button of the create-series dialog needs two ways to create a series, and the in-tree plugins register one. The spec loads a small invented plugin through the marketplace's own loader; it registers a second way and nothing else.
- The installed theme is answered with an empty stylesheet: its Remove button needs an installed theme, the comparison needs the default look.
- The footer's version line is replaced by a fixed text, because it shows the commit.

The registry, its entries and the plugin host are invented, and every request to them is answered by the spec ([`tests/plugin-pages/sites.spec.ts`](../../tests/plugin-pages/sites.spec.ts)). When a plugin gets a new button, field or label with classes of its own that matter for the look, add it to the scene it shows in, or add a scene.

## Engines and the touch profile

```bash
node apps/playground/scripts/measure.mjs --out tmp/gallery/head \
  --engines chromium,firefox,webkit --profiles desktop,touch
```

`--profiles touch` is a phone: 390 pixels wide, a touch screen, no hover. Below 768 pixels the side navigation is a sheet, so this profile is the one that measures it.

Install the engines once with `pnpm test:matrix:install`.

Two rules keep the comparison honest:

- **Pictures are only compared within one engine.** Each engine rasterises text in its own way; a Chromium capture never matches a Firefox capture. `compare.mjs` only ever pairs `chromium-desktop` with `chromium-desktop`.
- **Across engines, compare computed values.** `compare.mjs --across-engines tmp/gallery/head` compares the first engine of an output with each of the others. It looks at the properties that make up the look, and it compares colours as 8-bit RGB with alpha, because the engines serialise the result of `oklch()` and `color-mix()` differently. Lengths are rounded to a tenth of a pixel. A state that only one of the two engines reached is counted and left out, and so is a pressed state in which only one of them gave the element the focus; on the touch profile that goes for hover and pressed altogether, because the engines emulate a touch device in different ways. Which properties are left out, and why, is stated next to the `LOOK` list in `dump-computed.mjs`.

One rule holds for every comparison of computed values, between two commits and between two engines: **two outlines that are not drawn are equal.** An outline without a style or with a width of 0px draws nothing, whatever style, width, colour and offset it reports. A stylesheet writes a focus line without a width as `outline-style: solid; outline-width: 0px`, where a utility class wrote `outline-style: none`; the picture is the same, and the captures show it.

For a change to a component's styling, the expected set is: captures and computed values in Chromium against the baseline, computed values in all three engines against the baseline, and one run across engines.

## How a state is reached

The scripts put an element into a state with real input: the pointer is moved onto it, the focus is set after a <kbd>Tab</kbd>, the mouse button is held. No pseudo-class is forced through a debugging protocol, which is what lets one script measure all three engines. Four consequences:

- An element that cannot be reached is reported as `unreachable`, not measured. A disabled button has `pointer-events: none`; nobody can hover it, so there is no hover look to record.
- While the scripts measure values, the page's own script does not see the input. No tooltip opens, no menu closes. The measurement shows CSS states. A menu entry gets its highlight through the focus the menu gives it, so that look is in the focus state.
- A state counts only when the engine agrees: after the input, the element has to match `:hover` or `:active`. If it does not, it is reported as `unreachable` as well. One engine has stretches in which it ignores the pointer altogether; a view in which the pointer was ignored is measured again, at most twice. The captures check the state in the same way before a picture is taken.
- "Pressed" is measured with the focus the press gave. A pressed button has the focus in two engines and not in the third. Taking the focus away again is no way out: in one engine that ends the pressed state.

The captures use the same input without that shield: a picture shows what a person sees.

## Reading "caller wins"

`check-caller-wins.mjs` reports, not judges. As long as a base component carries its look in utility classes, a caller's class loses in some states (a `bg-*` class beats the resting fill and loses to the component's `hover:` fill), and the number of lost cases is the measurement. `compare.mjs` fails when a case that held on the baseline is lost on your branch.

With `--strict` the script fails on any lost case. A component whose look has moved into a stylesheet is expected to pass that.

The report has three groups: `caller` (a class of the host build), `plugin` (a class only a plugin stylesheet has) and `layer` (the rules of the `layers` probe among themselves). The probe holds every case on a build that declares the layer `ui` below `plugins`. On a build that does not, the probe's own sheet is the first to name the layer; it then comes last, and the plugin and caller cases of the probe are reported as lost.

## Adding a component

1. Add a section to the matching file in `apps/playground/src/gallery/sections/` and list it in `Gallery.tsx` under the name of the component's file. `capture.mjs` fails when a file in `packages/ui/src/components/ui/` has no section of the same name.
2. Show every variant, size and state the component has, including disabled and invalid.
3. Mark one element per variant with `shot("name", "hover", "focus", "press")` to get a picture of it in those states.
4. If the component accepts `className`, add it to the `PARTS` list of the `precedence` fixture.
5. If the component's look is a stylesheet, render it in the `roles` fixture, plain, disabled and invalid: the cases `roles.json` names.

## Two runs of the same commit

The gallery is built to render the same picture on every load: the clock is fixed (the calendar marks "today"), `Math.random()` returns a fixed sequence (the sidebar's loading placeholder picks a random width), animations and transitions are switched off for a capture. If you doubt a difference, measure the same commit twice and compare the two outputs; they must be equal. If they are not, the difference you saw is noise from the measurement and has to be fixed there first.

## Limits

- The proof covers the default look and whatever theme you pass with `--themes`. It does not cover a theme of an organization that is not in this repository.
- The engines are the ones Playwright ships. Its WebKit is not Safari; a look by eye in the real browser stays part of a release.
- Forced-colours mode, right-to-left text and screen readers are not measured.
- The shell pages are captured in Chromium only, from the dev server.
- The plugin pages cover the buttons listed above, on the desktop profile, at rest and under the pointer. They do not measure keyboard focus or the touch profile; the gallery does.
