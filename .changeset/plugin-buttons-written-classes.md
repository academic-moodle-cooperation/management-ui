---
"@oc-mui/plugin-admin-marketplace": patch
"@oc-mui/plugin-core-series": patch
---

Follows the move of the button's look into a stylesheet, where a class written on a button or on an icon inside it now holds in every state.

Wanted changes of look in the marketplace, seven in all:

- Six icons inside buttons are drawn at the size written on them, where the button used to force 16px: the icon of "Install" on a plugin card, the dismiss icon of the error banner, the chevron of the developer section and the two loading spinners of "Try" and "Install" are 14px, the refresh icon of the registry list is 12px. A button whose width follows its content is 2px narrower.
- The "Remove" button of an installed theme keeps its red text and a red fill under the pointer in dark mode (the destructive colour at 30%); the button's neutral hover fill used to win there. Light mode is unchanged (10%).

No change of look: four muted ghost buttons (uninstall on a plugin card, refresh, the developer section's trigger, and "back" in the create-series dialog) say `hover:text-accent-foreground` themselves now, so their text still darkens under the pointer.
