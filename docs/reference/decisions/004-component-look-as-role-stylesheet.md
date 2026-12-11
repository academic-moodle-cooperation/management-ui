# ADR-004: Component Look as a Stylesheet that Reads Roles

> **Reference — an architecture decision record.** A dated record of why a choice was made; it is not kept in sync with the code. What the code does *today* is [Architecture](../architecture.md) and [Contracts](../contracts.md).

**Status:** Accepted
**Date:** 2026-12-09
**Tracking:** [#607](https://github.com/academic-moodle-cooperation/management-ui/issues/607)

## Context

The base components of `@oc-mui/ui` follow the shadcn/ui model: a headless primitive plus utility classes written inside the component. The [Theme Contract](../contracts.md#3-theme-contract) lets a theme set design tokens (`--primary`, `--border`, `--radius`, …).

That model has three limits that showed up as soon as real corporate designs were applied:

- **A theme reaches tokens, not components.** A design that asks for its own hover colour of a button, a focus indicator drawn as a line with a gap, or a control with a different border cannot be expressed through tokens. The only way left is CSS that targets a component's internal classes, which is no contract at all.
- **A caller's class does not win reliably.** Whether a `className` passed to a base component beats the component's own look depends on the state and on the utility involved, because both sides are utilities in the same cascade layer.
- **There is no list of what a theme may set.** Without one, neither a theme builder nor a component catalogue can state what is supported.

Three approaches were built for a subset of components and measured against several design specifications: a pixel compare of a component gallery, dumps of computed values, checks of who wins between theme, component and caller, and a count of how many requirements of each specification a theme could meet.

| | A — variables per component | B — look as a stylesheet | C — stylesheet that reads roles |
|---|---|---|---|
| Where the look lives | utilities in the component, each reading a per-component variable | a stylesheet per component, in its own cascade layer | as B |
| What a theme is | values for several hundred per-component variables | free CSS in a theme layer | a list of values for roles and shared measures |
| Requirements met on the compared components | fewest | most | as many as B |
| A caller's class wins | in about two thirds of the cases | always | always |
| What a theme can break | any utility a caller set | states of a component, by a rule written without them | a value: a colour can be wrong, an element cannot disappear |
| Public surface | about 600 names, growing with every component | none that can be listed | under a hundred names, each read by a check |

Two components that are hard for any such model, the side navigation and the dropdown menu, were then rebuilt in approach C to see where it breaks. It held. The dropdown menu was built on two headless libraries, Radix and Base UI, with one stylesheet.

## Decision

1. **The look of a base component is a stylesheet.** The component keeps structure, marks and mechanics: which element it renders, the class names that mark variant and size, positioning, animation, collapsing. Colours, lines, radii, paddings, type and the look of every state move into one stylesheet per component in `@oc-mui/ui`.
2. **That stylesheet lives in its own cascade layer below `plugins`.** Layer order: `theme, base, ui, plugins, components, utilities`, with `ui` split into the components' sheets and optional styles. A class from a caller or a plugin therefore wins in every state, without `!important`.
3. **The stylesheet reads roles.** A role is a custom property named after what it means, not after a component: the background of a primary action, the colour of disabled text, the line of an invalid field, the hover surface of a list entry. Every read has today's value as its fallback, `var(--role, <default>)`, so the default look does not change and nothing is declared on the root by the library.
4. **A theme is a list of values.** It sets design tokens, roles and shared measures on the root and again for dark mode. It contains no rules, with one exception: `@font-face` for the fonts a theme ships. A check rejects a theme file that does.
5. **A measure is a role only if the design states it once and at least two components read it** (the height of a control, the width of a focus line). Everything that concerns the shape of a single component belongs in a **style**: a short stylesheet in the `ui` layer.
6. **Roles are a published contract.** One source file names every role, its fallback and the components that read it. The check and the reference page are generated from it. Renaming or removing a role is a major change.
7. **The headless library stays Radix.** The stylesheet works unchanged on Base UI, so a later move would not touch themes, styles or roles. It is not part of this decision, and the two libraries are not mixed: an overlay of one cannot be used inside an overlay of the other.
8. **Class names that mark variant and size follow shadcn/ui's naming**, so a diff against upstream stays readable.

The change ships as a major version of `@oc-mui/ui`. Component props do not change. A theme that only sets today's design tokens keeps working.

## Consequences

**What gets better**

- A new corporate design is a list of values plus, at most, a few lines of style. Dark mode costs a theme no extra name.
- Plugin authors get a rule they can rely on: a class they set wins.
- The role list is a base for a theme builder and a component catalogue.

**What it costs**

- The stylesheets of controls are demanding. A state has to fall back to "what the component looked like before" when a role is not set, which needs chains of private custom properties. Lists and surfaces need none.
- Roles couple components: a field and a checkbox read the same border role. That is intended, and it means a role cannot be changed for one of them alone.
- About half of a component's utility classes are mechanics and stay where they are. A style can restyle a control almost completely; for overlays and composite components it reaches surfaces and entries, not animation, placement or collapsing. Where that is not enough, the answer is one variable for that mechanic or a variant, decided case by case.
- A plugin stylesheet that ships Tailwind's preflight would reset the components' look, because the `plugins` layer sits above it. The plugin contract test checks for that.
- Plugin authors can observe the change: a class that used to lose now wins, and selectors that aimed at a component's internal utility classes stop matching. Hence the major version and a migration guide.

**Rejected**

- *Variables per component (A).* It reaches less, the caller still loses in a third of the cases, and the public surface grows with every component and every state.
- *Free CSS in a theme layer (B).* It reaches the most, but a theme is then code that can break states and that no tool can generate or check.
- *Moving to another headless library in the same step.* It changes keyboard behaviour and component props at the same time as the look; a regression could no longer be attributed.

## References

- [Styling & theming](../../extend/styling.md) — the Theme Contract and the cascade layers as they are today.
- [Contracts → Theme](../contracts.md#3-theme-contract)
