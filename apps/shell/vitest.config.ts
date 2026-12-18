import { defineConfig } from "vitest/config";

// The shell's unit tests cover pure modules only (the plugin load gates in
// src/loadPlugins.ts). A config of its own keeps vitest from loading the app's
// vite.config.ts with its dev-server plugins.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
