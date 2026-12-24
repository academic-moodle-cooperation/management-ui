---
"@oc-mui/ui": major
---

The look of `Input`, `Textarea` and `Label` is now a stylesheet each in the cascade layer `ui.parts` instead of utility classes in the component. The default look is unchanged, and so are the props. Second step of the move described in ADR-004.

What you can observe:

- **A class you pass to one of them wins in every state.** The components' own `focus-visible:`, `aria-invalid:`, `disabled:`, `dark:` and `md:` utilities used to beat a plain class of the caller; they no longer exist. `<Input className="bg-background">` keeps that fill in dark mode, `<Input className="text-xs">` keeps that size on a wide screen (the input's `md:text-sm` used to win there), and `<Input className="border-transparent">` keeps that line with focus. If you relied on the component's own value showing through, write it yourself, for example `dark:bg-input/30` or `md:text-sm`.
- **They carry marks, not utility classes.** `cn-input`, `cn-textarea` and `cn-label`, plus a few structural classes. A selector that aimed at one of the old utility classes stops matching; select on the marks.
- **A label next to a disabled control** still fades, takes no pointer and shows the "not allowed" cursor. The fade now comes from the stylesheet and follows `--control-opacity-disabled`.

New roles, as a preview without a stability guarantee: `--field-bg`, `--field-border-color`, `--field-border-color-hover`, `--field-border-color-focus` and `--text-placeholder`, each with the default look as its fallback. The fields also read the focus, invalid and disabled roles and the shared measures the button reads. Below the `md` breakpoint the text of a field stays at 1rem; `--control-font-size` and `--control-line-height` apply to a field from `md` up. The list is `docs/reference/roles.md`.

`SidebarInput` looks as before: it writes the dark fill it used to inherit.
