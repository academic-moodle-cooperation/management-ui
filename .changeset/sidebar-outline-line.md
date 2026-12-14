---
"@oc-mui/ui": patch
---

The `outline` variant of `SidebarMenuButton` shows its 1px line again, at rest and on hover. Its shadow wrapped the sidebar colour tokens in `hsl()`, which is invalid now that the tokens hold complete colours, so the browser dropped the whole declaration.
