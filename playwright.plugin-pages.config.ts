import { defineConfig, devices } from "@playwright/test";

/**
 * Pages of the in-tree plugins as captures and values, for the proof "the
 * look did not change" (docs/contribute/visual-proof.md). Not part of
 * `pnpm verify` and not run by hand: `apps/playground/scripts/measure.mjs
 * --plugin-pages` starts it, once per engine, and `compare.mjs` compares two
 * runs.
 *
 * The spec is `tests/plugin-pages/sites.spec.ts`. Two environment variables,
 * both set by `measure.mjs`:
 *
 *   PLUGIN_PAGES_PORT  port of a dev server of its own (never the shared 3000)
 *   PLUGIN_PAGES_OUT   directory the captures and the values are written to
 */
const PORT = Number(process.env["PLUGIN_PAGES_PORT"]);
if (!PORT || !process.env["PLUGIN_PAGES_OUT"]) {
  throw new Error("Run this through apps/playground/scripts/measure.mjs --plugin-pages.");
}
const BASE_URL = `http://127.0.0.1:${PORT}/management-ui/`;
// Tall enough that no scene needs a full-page capture.
const viewport = { width: 1280, height: 1200 };

export default defineConfig({
  testDir: "./tests/plugin-pages",
  // One worker: the captures are compared pixel by pixel, and a page that
  // renders while another one loads is where a difference comes from.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  reporter: [["list"]],
  use: { baseURL: BASE_URL, reducedMotion: "reduce", viewport },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport } },
    { name: "firefox", use: { ...devices["Desktop Firefox"], viewport } },
    { name: "webkit", use: { ...devices["Desktop Safari"], viewport } },
  ],
  webServer: {
    command: `pnpm --filter shell dev --port ${PORT} --strictPort`,
    url: BASE_URL,
    timeout: 180_000,
    reuseExistingServer: false,
    // No backend: every request the shell makes is answered by the spec.
    env: { VITE_PROXY_TARGET: "" },
    stdout: "ignore",
    stderr: "pipe",
  },
});
