import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, it } from "vitest";

import {
  loadPluginInHarness,
  readPluginManifest,
  type TestHarness,
} from "@oc-mui/plugin-testing";

import { exampleHeaderLogoPlugin } from "./modules/header-logo-example";

// The example plugin keeps its entry at the package root (no `src/`), so
// the plugin directory is one level up from this test file.
const pluginDir = resolve(fileURLToPath(import.meta.url), "..");

describe("example plugin contract", () => {
  let harness: TestHarness;

  beforeAll(async () => {
    harness = await loadPluginInHarness(exampleHeaderLogoPlugin, {
      manifest: await readPluginManifest(pluginDir),
      pluginDir,
    });
  });

  afterAll(() => harness.dispose());

  it("activates cleanly", () => harness.expectActivated());

  it("populates every extension point declared in plugin.json", () =>
    harness.expectAllManifestRegistrationsSucceed());

  it("does not log errors or warnings during activation", () =>
    harness.expectCleanRender());

  it("has i18n key parity across shipped locales", () => harness.expectI18nKeyParity());

  it("ships no Tailwind preflight in its stylesheets", () => harness.expectNoPreflight());
});
