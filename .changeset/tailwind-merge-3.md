---
"@oc-mui/ui": patch
---

Update `tailwind-merge` to version 3, the release line built for Tailwind CSS 4. Class lists that use Tailwind 4 syntax (`w-(--var)`, the trailing `!` modifier) are now merged correctly; in the collapsed sidebar the user menu button loses its extra padding as a result.
