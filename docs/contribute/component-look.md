# The look of a component

For contributors who change how a base component of `@oc-mui/ui` looks. Afterwards you'll know where the look lives, how to add a state, a role or a style, and which checks hold you to the rules.

The decision behind this page is [ADR-004](../reference/decisions/004-component-look-as-role-stylesheet.md). The move happens one component at a time. Moved so far: the button, the input, the textarea, the label and the checkbox. A component that has not moved yet still carries its look in utility classes, and nothing on this page applies to it.

## Where the look lives

A moved component has two halves.

| Half | File | Holds |
|---|---|---|
| Structure | `packages/ui/src/components/ui/<component>.tsx` | The element, the marks the stylesheet selects on, and mechanics: layout, that text does not wrap, that an icon does not shrink |
| Look | `packages/ui/src/styles/parts/<component>.css` | Colours, lines, radii, paddings, type and the look of every state |

The marks are class names in the naming of shadcn/ui: `cn-button`, `cn-button-variant-outline`, `cn-button-size-sm`. `buttonVariants()` returns them, so an element that only uses `buttonVariants()` carries the look. A component without variants has one mark: `cn-input`, `cn-textarea`, `cn-label`. A part inside a component gets a mark of its own when the sheet styles it: `cn-checkbox-indicator`.

`globals.css` imports every stylesheet into the cascade layer `ui.parts`. That layer sits below `plugins` and below `utilities`, so a class a caller passes wins in every state ([Styling → Load order](../extend/styling.md#load-order)).

Three kinds of names appear in a stylesheet:

| Name | Example | Who sets it |
|---|---|---|
| Role or shared measure | `--action-primary-bg`, `--control-height` | A theme. The list is [`roles.json`](../../packages/ui/src/styles/roles.json); the page [Roles and shared measures](../reference/roles.md) is generated from it |
| Design token | `--primary`, `--radius` | A theme. The older, smaller contract ([Styling → Tokens](../extend/styling.md#tokens)) |
| Private name | `--_btn-bg-hover` | The stylesheet itself. No contract; the prefix is the component's |

Every read of a role carries the default look as its fallback: `var(--action-primary-bg, var(--primary))`. The library declares no role on the root element. With no role set, a component looks as it did before it moved.

## How a state gets its value

A control has more states than values: under the pointer, with keyboard focus, pressed, invalid, disabled. A theme may give any of them a colour, and most themes give few. Each state therefore has to fall back to what the component would show anyway.

The button does that with a chain of private names per property; the input and the textarea do the same for their line and their text. For the button's fill:

```css
.cn-button {
  --_btn-bg-now: var(--_btn-bg);
  background-color: var(--_btn-bg-off, var(--_btn-bg-down, var(--_btn-bg-now)));
}
```

| Link | Filled |
|---|---|
| `--_btn-bg-now` | always: the resting value, assigned again under the pointer |
| `--_btn-bg-down` | while pressed |
| `--_btn-bg-off` | while disabled |

A variant wires roles into four names and knows nothing about states:

```css
.cn-button-variant-default {
  --_btn-bg: var(--action-primary-bg, var(--primary));
  --_btn-bg-hover: var(--action-primary-bg-hover, color-mix(in oklab, var(--_btn-bg) 90%, transparent));
  --_btn-bg-pressed: var(--action-primary-bg-pressed, var(--action-primary-bg-hover));
  --_btn-bg-disabled: var(--disabled-bg);
}
```

The state rules at the end of the file copy them into the chain and know nothing about variants:

```css
.cn-button:active {
  --_btn-bg-down: var(--_btn-bg-pressed);
}
```

`--_btn-bg-disabled: var(--disabled-bg)` has no fallback on purpose. While no theme sets `--disabled-bg`, the name stays empty, `--_btn-bg-off` stays empty, and the chain falls through to the resting fill. A role can only change a value; it cannot remove a state.

The private names are registered with `@property … { syntax: "*"; inherits: false; }`. An unassigned one is therefore empty on every element, also on a button inside another element with the button look, and no rule has to clear them.

## Worked example: add a state

Say the button should be able to show a fill of its own while it is busy (`aria-busy="true"`).

1. **Decide whether it is a state of the chain.** A busy button is still a button at rest, under the pointer or pressed, so "busy" sits above those and below "disabled". It needs one new link.
2. **Register the names.** One name a variant wires and one link of the chain:

   ```css
   @property --_btn-bg-busy { syntax: "*"; inherits: false; }
   @property --_btn-bg-wait { syntax: "*"; inherits: false; }
   ```

3. **Put the link into the chain**, at the place its rank gives it:

   ```css
   background-color: var(--_btn-bg-off, var(--_btn-bg-wait, var(--_btn-bg-down, var(--_btn-bg-now))));
   ```

4. **Fill it in a state rule**, after the rule for "pressed":

   ```css
   .cn-button[aria-busy="true"] {
     --_btn-bg-wait: var(--_btn-bg-busy);
   }
   ```

5. **Wire a role in every variant that should have it** (the next section), without a fallback. Without a role the button looks as before.
6. **Run the checks** (below). `pnpm check:styles` fails while a name is assigned and never read, or read and never assigned: a link nobody fills is a mistake, not a preparation.

Do not add a link "for later". A chain is as long as the states that have a value somewhere.

## Worked example: add a role

A role is a promise to every theme. Add one only when a design states the value and a component reads it.

1. **Name it after what it means**, not after the component: `--action-primary-bg-busy`, not `--button-busy-bg`. Another component with a primary action will read the same name. A state several components show is named after the state: a checked box reads `--selected-bg`, and so will every other part that shows a chosen value.
2. **Read it in the stylesheet**, with the default look as its fallback, or with none when the default is "no change":

   ```css
   .cn-button-variant-default {
     --_btn-bg-busy: var(--action-primary-bg-busy);
   }
   ```

3. **List it in [`roles.json`](../../packages/ui/src/styles/roles.json)**:

   ```json
   {
     "kind": "role",
     "name": "--action-primary-bg-busy",
     "group": "The primary action",
     "meaning": "Fill of the primary action while it is busy.",
     "fallback": "no change",
     "readers": ["button"],
     "shows": [
       { "case": "button-default", "form": "busy", "states": ["rest", "hover"], "property": "background-color" }
     ]
   }
   ```

   | Field | Meaning |
   |---|---|
   | `name`, `group`, `meaning` | The custom property, the heading it is listed under, and one sentence for the reference page |
   | `kind` | `role` for a colour, `measure` for a size several components share. A measure also carries `test`, the value the check sets |
   | `fallback` | What shows while no theme sets the name, in words for the reference page |
   | `readers` | The stylesheets that read the name |
   | `shows` | Where the value must show: a case of the `roles` fixture, its form (`plain`, `disabled`, `invalid`), the states, and the computed property. `"pseudo": "::placeholder"` reads the property from that pseudo-element of the case. `"match": "contains"` is for a value inside a longer one, such as a colour in `box-shadow`; `"expect"` replaces the test value where the property shows something derived from it (a spread of `0px 0px 0px 5px`) |
   | `moves` | A list of `{ "case", "properties" }`: properties that may also change on that case when the name is set, because they are derived from it. What may move on a variant may move on its other sizes too |
   | `with` | A map of other names and values the check sets alongside, when the value alone draws nothing |

4. **Give the check a case.** A new form such as "busy" needs an element in [`apps/playground/src/gallery/fixtures/roles.tsx`](../../apps/playground/src/gallery/fixtures/roles.tsx) and its name in the list of forms in [`scripts/ui-styles/lib.mjs`](../../scripts/ui-styles/lib.mjs).
5. **Write the reference page**: `pnpm check:styles --write` regenerates `docs/reference/roles.md`.
6. **Measure it**: `check-roles.mjs` sets the name alone and reads the cases (below).

A size is a shared measure only if the design states it once and at least two components read it: the height of a control, the width of the focus line. A size that belongs to one component is a plain declaration in its stylesheet, and a style changes it.

A component does not have to read a shared measure everywhere. The text of an input and of a textarea is 1rem below the `md` breakpoint, because a phone zooms into a field with smaller text; only from `md` up do they read `--control-font-size`. Say such a limit in the `meaning` of the name, so that it reaches the reference page.

Renaming or removing a role breaks every theme that sets it. The list is not stable before the major version of `@oc-mui/ui` that completes the move; after it, a rename is a major change.

## Worked example: write a style

A theme changes values. A **style** changes shape: what belongs to one component and is no role. It is a short stylesheet in the layer `ui.style`, which sits above `ui.parts` and still below every class of a caller.

```css
@layer ui.style {
  /* A denser button with a square corner and a heavier label. */
  .cn-button {
    border-radius: 0;
    font-weight: 600;
  }
  .cn-button-size-default {
    padding-inline: 0.75rem;
  }
  /* The link variant is always underlined. */
  .cn-button-variant-link {
    text-decoration-line: underline;
  }
}
```

Three rules for a style:

- **Select on the marks** (`.cn-button`, `.cn-button-size-sm`), never on a utility class of the component.
- **Declare shape, not state.** A style that writes `.cn-button:hover { background-color: … }` replaces the chain for that property and loses the fallback of every other state. A colour of a state is a role.
- **Leave mechanics alone.** That an icon does not shrink and that text does not wrap stay utility classes in the component; a style cannot reach them, and a caller's class can.

## The checks

| Check | Command | Fails when |
|---|---|---|
| Static rules | `pnpm check:styles` | A private name lacks the component's prefix; a private name is assigned and never read, or read and never assigned; a stylesheet reads a public name that is no role and no design token; `roles.json` and the stylesheets disagree about who reads what; a stylesheet is not imported into `ui.parts`; a theme file is more than a list of values; `docs/reference/roles.md` is out of date. The full list is in [`scripts/ui-styles/lib.mjs`](../../scripts/ui-styles/lib.mjs): among others it also wants one prefix per stylesheet, every private name registered once a sheet registers any, and no public name assigned by a sheet |
| Role contract | `pnpm check:roles` (builds the gallery and runs `check-roles.mjs` in Chromium) | A role's value does not show where `roles.json` says it must; a property moves that the contract does not name; a place of the contract was not measured |
| Caller wins | `node apps/playground/scripts/check-caller-wins.mjs --url <gallery> --strict` | A class passed to a component loses to the component's look in any state |
| Default look | [Proving the look is unchanged](visual-proof.md) | A capture or a computed value differs from the base branch |
| Plugin stylesheets | `harness.expectNoPreflight()` in a plugin's contract test ([Testing a plugin](../extend/testing.md)) | A plugin's stylesheet ships Tailwind's preflight reset, which would wipe the look of the moved components |

`pnpm check:styles` and `pnpm check:roles` are part of `pnpm verify` and of CI. "Caller wins" and the default look need a baseline and are the proof a pull request brings; `measure.mjs` takes all measurements together ([Proving the look is unchanged → The proof, in three commands](visual-proof.md#the-proof-in-three-commands)).

A theme file is a list of values: custom properties on `:root` and inside `.dark`, and `@font-face` for fonts a theme ships. Nothing else, because an unlayered rule in a theme would beat every component and every class of a caller. A bundled theme that still breaks the rule is listed with its exact problems in [`scripts/ui-styles/check.mjs`](../../scripts/ui-styles/check.mjs); the list may only get shorter.

## Moving a component

The order that kept the button's move provable:

1. Add what the component needs to the gallery first, and take the baseline from the base branch.
2. Write the stylesheet from the utility classes, value by value. Keep quirks: a wanted fix is its own pull request, before or after the move.
3. Replace the look classes in the component by the marks; keep structure and mechanics.
4. Compare. Every difference is either a mistake in the stylesheet or a place inside `@oc-mui/ui` where a class now wins that used to lose. Give such a place its old look back in its own classes, as the calendar's month navigation and the sidebar's input do.
5. List the roles, measure them, and list the call sites outside `@oc-mui/ui` where a class on the component now wins.

## See also

- [ADR-004](../reference/decisions/004-component-look-as-role-stylesheet.md) — why the look is a stylesheet that reads roles.
- [Roles and shared measures](../reference/roles.md) — the generated list.
- [Proving the look is unchanged](visual-proof.md) — the gallery and its measurements.
- [Styling & theming](../extend/styling.md) — the same ground from a plugin author's and a theme author's side.
