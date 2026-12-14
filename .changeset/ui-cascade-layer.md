---
"@oc-mui/ui": minor
---

Declare a cascade layer `ui`, split into `ui.parts` and `ui.style`, between `base` and `plugins`. The layer order is now `theme, base, ui, plugins, components, utilities`; the order of the existing layers among themselves is unchanged. The layer is empty for now, so nothing renders differently. It is where the look of the base components moves to: from there a plugin's stylesheet and a caller's utility class beat a component's own look in every state, without `!important`. Theme Contract 2.2; the version pill on the default landing page reads 2.2.
