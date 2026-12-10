---
"@oc-mui/plugin-testing": minor
---

New harness assertion `expectNoPreflight()`: fails when a stylesheet of the plugin (sources and build output below `pluginDir`, without `node_modules`) ships Tailwind's preflight reset, through `@import "tailwindcss"`, `tailwindcss/preflight`, `@tailwind base`, `@oc-mui/ui/globals.css`, or as compiled CSS. The host loads a plugin's stylesheet above the look of the base components, so a reset in it would wipe that look. `pnpm create-plugin` scaffolds the assertion into the contract test; add it to an existing contract test by hand.
