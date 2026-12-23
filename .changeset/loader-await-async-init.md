---
"@oc-mui/remote-plugin-loader": minor
---

`loadAndRegister` now waits for a plugin's async `initialize()` before it resolves, so a config plugin that registers its `app:config` overlay after an `await` has done so before the caller re-reads the config. A rejected async `initialize()` is logged as a warning and added to `LoadResult.warnings` instead of going unhandled; the plugin stays registered. A new optional `registerAfter` promise holds a plugin's fragments, stylesheet and registration until it settles while the bundle is still fetched straight away, so a caller can fetch several plugins in parallel and register them in a fixed order.
