import { defineConfig, devices } from "@playwright/test";

/**
 * Shell pages as captures, for the proof "the look did not change"
 * (docs/contribute/visual-proof.md). Not part of `pnpm verify` and not run by
 * hand: `apps/playground/scripts/measure.mjs --shell` starts it, once for
 * light and once for dark, and compares two runs with `compare.mjs`.
 *
 * It reuses the spec of the documentation-screenshot tier
 * (`tests/docs-screenshots/`): the same four screens, plus the landing page with its three tabs, against the same mocked
 * backend. Three environment variables, all set by `measure.mjs`, make that
 * spec write somewhere else and in another colour scheme:
 *
 *   SHELL_PAGES_PORT    port of a dev server of its own (never the shared 3000)
 *   SHELL_PAGES_OUT     directory the PNG files are written to
 *   SHELL_PAGES_SCHEME  "light" or "dark"
 */
const PORT = Number(process.env["SHELL_PAGES_PORT"]);
if (!PORT || !process.env["SHELL_PAGES_OUT"]) {
  throw new Error("Run this through apps/playground/scripts/measure.mjs --shell.");
}
const BASE_URL = `http://127.0.0.1:${PORT}/management-ui/`;

export default defineConfig({
  testDir: "./tests/docs-screenshots",
  // One worker: the captures are compared pixel by pixel, and a page that
  // renders while another one loads is where a difference comes from.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    reducedMotion: "reduce",
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    command: `pnpm --filter shell dev --port ${PORT} --strictPort`,
    url: BASE_URL,
    timeout: 180_000,
    reuseExistingServer: false,
    // No backend: every request the shell makes is answered by the spec.
    env: { VITE_PROXY_TARGET: "" },
    stdout: "pipe",
    stderr: "pipe",
  },
});
