---
"@oc-mui/tailwind-config": patch
---

The preset's colour classes resolve to `var(--token)` instead of `hsl(var(--token))`. The design tokens hold complete colours, so the `hsl()` wrapper produced invalid values and a plugin's own Tailwind build lost every colour class the host did not also generate. `bg-sidebar` now reads `--sidebar` and `bg-footer` reads `--color-footer`, the names the host stylesheet actually defines.
