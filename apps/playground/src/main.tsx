// First, before any component module runs: a fixed clock and a seeded random
// source, so the gallery renders the same picture on every load.
import "./gallery/determinism";
// Before the first render as well: the texts the components translate.
import "./gallery/translations";
// Pin the library's own stylesheet ahead of the playground build, exactly as
// the shell does (apps/shell/src/app.css explains why the order matters).
import "@oc-mui/ui/globals.css";
import "./app.css";

import { bootstrapStandaloneApp } from "@oc-mui/app-runtime";

import App from "./App";

bootstrapStandaloneApp(App, "root", {
  baseUrl: "/",
  appName: "playground",
});
