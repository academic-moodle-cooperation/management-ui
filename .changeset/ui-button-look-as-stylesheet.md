---
"@oc-mui/ui": major
---

The look of the button (`Button`, `buttonVariants()`) is now a stylesheet in the cascade layer `ui.parts` instead of utility classes in the component. The default look is unchanged, and so are the props and the signature of `buttonVariants()`. First component of the move described in ADR-004; Theme Contract 3.0.

What you can observe:

- **A class you pass to a button wins in every state.** The button's own `hover:`, `focus-visible:`, `aria-invalid:` and `dark:` utilities used to beat a plain class of the caller; they no longer exist. `<Button className="bg-card">` keeps that fill under the pointer. If you relied on the button's state showing through, add it yourself, for example `hover:bg-accent`. The same holds for a size class on an icon inside a button (`<Button><Icon className="h-5 w-5" /></Button>` is now 20px, not 16px).
- **The button carries marks, not utility classes.** `buttonVariants()` returns `cn-button`, `cn-button-variant-<variant>` and `cn-button-size-<size>` plus a few structural classes. A selector that aimed at one of the old utility classes stops matching; select on the marks.
- **A plugin stylesheet must not ship Tailwind's preflight.** The host loads it above the `ui` layer, so a reset in it would wipe the button's look. Import `tailwindcss/theme` and `tailwindcss/utilities` only. `expectNoPreflight()` of `@oc-mui/plugin-testing` checks it.
- **`buttonVariants({ size: "sm" })` on a bare element** now has the gap of a small `Button` (0.375rem); it used to keep the default gap (0.5rem), visible only next to an icon.

New, as a preview without a stability guarantee: the button reads 35 roles and 11 shared measures (for example `--action-primary-bg-hover`, `--control-height`, `--focus-line-width`), each with the default look as its fallback. A theme sets them like design tokens. The list is `docs/reference/roles.md`; names can change until the move is complete. A theme that sets tokens only keeps working unchanged.
