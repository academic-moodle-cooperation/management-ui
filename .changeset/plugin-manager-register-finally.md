---
"@oc-mui/plugin-system": patch
---

`PluginManager.register()` restores the plugin context when `initialize()` or `activate()` throws, so a failing plugin no longer lends its name to the ids registered after it. A plugin that registers another plugin from its own `initialize()` keeps its context afterwards.
