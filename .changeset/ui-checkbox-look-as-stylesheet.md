---
"@oc-mui/ui": major
---

The look of `Checkbox` is now a stylesheet in the cascade layer `ui.parts` instead of utility classes in the component. The default look is unchanged, and so are the props. Third step of the move described in ADR-004.

What you can observe:

- **A class you pass to a checkbox wins in every state.** The component's own `data-[state=checked]:`, `focus-visible:`, `aria-invalid:`, `disabled:` and `dark:` utilities used to beat a plain class of the caller; they no longer exist. `<Checkbox className="bg-card">` keeps that fill when checked and in dark mode, and `<Checkbox className="border-foreground">` keeps that line when checked, with focus and when invalid. If you relied on the component's own value showing through, write it yourself, for example `data-[state=checked]:bg-primary`.
- **It carries marks, not utility classes.** `cn-checkbox` on the box and `cn-checkbox-indicator` on the element that holds the check mark, plus a few structural classes. A selector that aimed at one of the old utility classes stops matching; select on the marks.

New roles, as a preview without a stability guarantee, for the state "selected": `--selected-bg`, `--selected-color` and `--selected-bg-hover`. A checked box reads them, with today's primary colours as the fallback; other parts that show a chosen value will read the same names. An unchecked box reads the field roles (`--field-bg`, `--field-border-color` and its hover and focus), and the box reads the focus, invalid and disabled roles. The list is `docs/reference/roles.md`.
