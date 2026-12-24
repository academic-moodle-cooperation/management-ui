import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { defaultConfig } from "../../packages/ui-config/src";
import { AVAILABLE_THEMES } from "../../plugins/admin-marketplace/src/services/themes";
import { settle } from "../_shared/settle";
import { installMockBackend, makeSeries, resetSeeds } from "../e2e/_fixtures/mock-backend";

import type { Locator, Page } from "@playwright/test";

/**
 * Pages of the in-tree plugins, for the proof "the look did not change"
 * (docs/contribute/visual-proof.md).
 *
 * Not a test in the assert-something sense. Each case drives the shell to one
 * scene in which buttons, text fields, checkboxes and labels of a plugin show that carry
 * classes of their own, and writes two things: a capture of the viewport, and
 * computed values of each such element and of the icon inside it, at rest,
 * under the pointer and, for a text field, with focus. Two runs, a baseline
 * and a branch, are compared by `compare.mjs`.
 *
 * The component gallery measures the base components in isolation. This tier
 * is what it cannot show: a button as a plugin really writes it, on its page,
 * next to its neighbours. A button that gets narrower moves the one beside it.
 *
 * Started by `apps/playground/scripts/measure.mjs --plugin-pages`, never by
 * hand and not part of `pnpm verify`.
 *
 * Everything the scenes show is invented: the registry, its entries, the
 * plugin that is loaded, the user. Nothing leaves the machine; every request
 * to the host below is answered here.
 */

const OUT = resolve(process.env["PLUGIN_PAGES_OUT"] ?? "tmp/plugin-pages");
const HOST = "https://plugins.example.invalid";
const PROBE_URL = `${HOST}/probe.mjs`;
const BROKEN_URL = `${HOST}/broken.mjs`;
const HANG_URL = `${HOST}/hang.mjs`;
const THEME = AVAILABLE_THEMES[0]!;

resetSeeds();
const SERIES = [makeSeries({ title: "Introduction to Databases", creator: "Alex Roe" })];
const USER = {
  username: "jdoe",
  name: "Jordan Doe",
  email: "jordan.doe@example.invalid",
  roles: ["ROLE_ADMIN"],
};

/**
 * A plugin loaded through the marketplace's own loader. It does one thing: it
 * registers a second way to create a series. With one way, which is all the
 * in-tree plugins bring, the dialog of core-series opens that way directly and
 * its chooser and back button never show.
 */
const PROBE_MODULE = `
import { createPlugin } from "@oc-mui/plugin-system";
export default createPlugin({
  namespace: "site-probe",
  type: "app",
  version: "1.0.0",
  activate() {},
  deactivate() {},
  initialize(manager) {
    manager.registerObject("series:create-series:variants", "site-probe-variant", {
      id: "site-probe-variant",
      order: 200,
      label: "Second way",
      description: "A second way to create a series.",
      component: function SecondWay() { return null; },
    });
  },
});
`;

const entry = (id: string, name: string, url: string) => ({
  id,
  name,
  description: `${name}, an invented entry.`,
  version: "1.0.0",
  author: { name: "Example Author" },
  url,
  category: "utility",
  tags: ["example"],
});

const REGISTRY = {
  version: "1.0.0",
  name: "Example registry",
  plugins: [
    entry("site-probe", "Second series form", PROBE_URL),
    entry("broken-example", "Broken example", BROKEN_URL),
    entry("sample-tool", "Sample tool", `${HOST}/sample.mjs`),
  ],
};

// Loading remote plugins is off by default; the Discover tab needs it on.
const CONFIG = {
  ...defaultConfig,
  plugins: {
    ...(defaultConfig as { plugins?: Record<string, unknown> }).plugins,
    "admin-marketplace": {
      remotePlugins: { enabled: true, allowedDomains: ["example.invalid"], registryUrls: [] },
    },
  },
} as typeof defaultConfig;

/** What the marketplace keeps in the browser for an installed plugin. */
const INSTALLED_PLUGIN = JSON.stringify([
  { url: PROBE_URL, id: "site-probe", version: "1.0.0", installedAt: "2026-01-14T09:30:00.000Z" },
]);

/** Mocked backend, the invented registry and plugin host, and the browser's storage. */
async function open(page: Page, storage: Record<string, string>): Promise<void> {
  await installMockBackend(page, { series: SERIES, events: [], user: USER, config: CONFIG });
  const cors = { "access-control-allow-origin": "*" };
  await page.route(`${HOST}/**`, (route) => {
    const url = route.request().url();
    if (url.startsWith(PROBE_URL)) {
      return route.fulfill({
        status: 200,
        contentType: "application/javascript",
        headers: cors,
        body: PROBE_MODULE,
      });
    }
    // Never answered: the scene that shows the spinners needs a load that lasts.
    if (url.startsWith(HANG_URL)) return undefined;
    return route.fulfill({ status: 404, contentType: "text/plain", headers: cors, body: "gone" });
  });
  // The dev server looks for a registry of its own first; this is it.
  await page.route("**/management-ui/registry.json", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(REGISTRY) }),
  );
  // The installed theme is an empty sheet: its Remove button needs an
  // installed theme, the comparison needs the default look.
  await page.route(`**${THEME.previewUrl}*`, (route) =>
    route.fulfill({ status: 200, contentType: "text/css", body: "/* empty */" }),
  );
  // The footer shows the commit, which differs between two checkouts.
  await page.addInitScript(() => {
    const wanted = "Management UI";
    const pin = () => {
      for (const span of document.querySelectorAll("footer span")) {
        if (span.textContent !== wanted && /^Management UI v/.test(span.textContent ?? "")) {
          span.textContent = wanted;
        }
      }
    };
    const start = () => {
      pin();
      new MutationObserver(pin).observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) start();
    else document.addEventListener("DOMContentLoaded", start);
  });
  await page.addInitScript((entries) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, storage);
}

/** Read from the element (the key `button` in the output) and from the icon inside it. */
const PROPERTIES = [
  "color",
  "background-color",
  "border-top-color",
  "border-top-width",
  "border-top-left-radius",
  "box-shadow",
  "width",
  "height",
  "padding-left",
  "padding-right",
  "padding-top",
  "column-gap",
  "font-size",
  "line-height",
  "font-weight",
  "opacity",
  "margin-left",
  "margin-top",
];

async function read(locator: Locator) {
  return locator.evaluate((element, properties) => {
    const values = (node: Element) => {
      const style = getComputedStyle(node);
      return Object.fromEntries(properties.map((p) => [p, style.getPropertyValue(p)]));
    };
    const icon = element.querySelector("svg");
    return { button: values(element), icon: icon ? values(icon) : null };
  }, PROPERTIES);
}

/** `<scheme>/<site>/<state>` to the values read there, per engine. */
const records: Record<string, Record<string, unknown>> = {};

test.afterAll(() => {
  mkdirSync(OUT, { recursive: true });
  for (const [engine, values] of Object.entries(records)) {
    writeFileSync(resolve(OUT, `values-${engine}.json`), JSON.stringify(values, null, 1));
  }
});

for (const scheme of ["light", "dark"] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme });

    let page: Page;
    let engine: string;
    test.beforeEach(({ page: current }, info) => {
      page = current;
      engine = info.project.name;
    });

    // The viewport, not the full page: a full-page capture is stitched, and a
    // sticky header lands in another place from one run to the next.
    const capture = async (name: string) => {
      const dir = resolve(OUT, engine, scheme);
      mkdirSync(dir, { recursive: true });
      await settle(page);
      await page.screenshot({ path: resolve(dir, `${name}.png`) });
    };

    /** The scene as it stands, with the pointer out of the way. */
    const scene = async (name: string) => {
      await page.mouse.move(0, 0);
      await capture(name);
    };

    /**
     * One element: at rest, under the pointer, and pressed or with keyboard
     * focus where that is asked for.
     */
    const site = async (
      key: string,
      locator: Locator,
      options: { pointer?: boolean; pressed?: boolean; focus?: boolean } = {},
    ) => {
      const record = (state: string, values: unknown) => {
        (records[engine] ??= {})[`${scheme}/${key}/${state}`] = values;
      };
      await expect(locator).toBeVisible();
      await locator.scrollIntoViewIfNeeded();
      await page.mouse.move(0, 0);
      record("rest", await read(locator));
      if (options.pointer !== false) {
        await locator.hover({ force: true });
        await capture(`${key}-hover`);
        record("hover", await read(locator));
      }
      if (options.pressed) {
        await page.mouse.down();
        await capture(`${key}-pressed`);
        record("pressed", await read(locator));
        // Released elsewhere, so that nothing is clicked.
        await page.mouse.move(0, 0);
        await page.mouse.up();
      }
      if (options.focus) {
        await page.mouse.move(0, 0);
        // A text field shows its focus look for every kind of focus.
        await locator.focus();
        await capture(`${key}-focus`);
        record("focus", await read(locator));
        await locator.blur();
      }
      await page.mouse.move(0, 0);
    };

    const card = (name: string) => page.locator("div.grid > div").filter({ hasText: name }).first();

    test(`marketplace, discover — ${scheme}`, async () => {
      await open(page, { installed_remote_plugins: INSTALLED_PLUGIN });
      await page.goto("/management-ui/admin/marketplace/plugins");
      await page.getByRole("tab", { name: "Discover" }).click();
      await expect(page.getByText("Sample tool", { exact: true })).toBeVisible({ timeout: 20_000 });
      await scene("discover");

      await site("card-remove", card("Second series form").getByRole("button", { name: "Remove" }));
      await site("card-install", card("Sample tool").getByRole("button", { name: "Install" }));
      await site("refresh", page.getByRole("button", { name: "Refresh registries" }));
      await site(
        "developer-trigger",
        page.getByRole("button", { name: /Advanced: load a plugin/ }),
      );
    });

    test(`marketplace, error banner — ${scheme}`, async () => {
      await open(page, {});
      await page.goto("/management-ui/admin/marketplace/plugins");
      await page.getByRole("tab", { name: "Discover" }).click();
      await card("Broken example").getByRole("button", { name: "Try" }).click();
      const dismiss = page.getByRole("button", { name: "Dismiss error" });
      await expect(dismiss).toBeVisible({ timeout: 20_000 });
      await scene("error-banner");

      await site("dismiss", dismiss);
    });

    test(`marketplace, the developer section — ${scheme}`, async () => {
      await open(page, {});
      await page.goto("/management-ui/admin/marketplace/plugins");
      await page.getByRole("tab", { name: "Discover" }).click();
      await page.getByRole("button", { name: /Advanced: load a plugin/ }).click();
      const url = page.locator("#dev-url");
      await expect(url).toBeVisible({ timeout: 20_000 });
      await url.scrollIntoViewIfNeeded();
      await scene("developer");

      // A text field and labels that carry classes of their own.
      await site("dev-url", url, { focus: true });
      await site("dev-url-label", page.locator("label[for='dev-url']"), { pointer: false });
      await site("dev-force-label", page.locator("label[for='dev-force']"), { pointer: false });
      await site("dev-risk-label", page.locator("label[for='dev-risk-ack']"), { pointer: false });
      await site("search", page.getByPlaceholder("Search…"), { focus: true });
      // Two checkboxes, the second with a class of its own, then checked.
      await site("dev-force", page.locator("#dev-force"), { focus: true });
      const ack = page.locator("#dev-risk-ack");
      await site("dev-risk-ack", ack, { focus: true });
      await ack.click();
      await site("dev-risk-ack-checked", ack, { focus: true });
    });

    test(`marketplace, loading from a URL — ${scheme}`, async () => {
      await open(page, {});
      await page.goto("/management-ui/admin/marketplace/plugins");
      await page.getByRole("tab", { name: "Discover" }).click();
      await page.getByRole("button", { name: /Advanced: load a plugin/ }).click();
      await page.locator("#dev-url").fill(HANG_URL);
      await page.locator("#dev-risk-ack").click();
      const tryButton = page.getByRole("button", { name: "Try", exact: true }).last();
      const installButton = page.getByRole("button", { name: "Install", exact: true }).last();
      await tryButton.click();
      await expect(tryButton.locator("svg")).toBeVisible({ timeout: 10_000 });
      await tryButton.scrollIntoViewIfNeeded();
      await scene("loading");

      // Disabled while loading, so there is no pointer state.
      await site("try-loading", tryButton, { pointer: false });
      await site("install-loading", installButton, { pointer: false });
      // The field is disabled while loading as well.
      await site("dev-url-loading", page.locator("#dev-url"), { pointer: false });
      // And so are the checkboxes, one of them checked.
      await site("dev-force-loading", page.locator("#dev-force"), { pointer: false });
      await site("dev-risk-ack-loading", page.locator("#dev-risk-ack"), { pointer: false });
    });

    test(`marketplace, remove a theme — ${scheme}`, async () => {
      await open(page, { installed_theme_url: THEME.previewUrl });
      await page.goto("/management-ui/admin/marketplace/themes");
      await page.getByText(THEME.name, { exact: true }).first().click();
      const remove = page.getByRole("dialog").getByRole("button", { name: "Remove" });
      await expect(remove).toBeVisible({ timeout: 20_000 });
      await scene("theme-dialog");

      await site("theme-remove", remove, { pressed: true });
    });

    test(`series, back from a way to create one — ${scheme}`, async () => {
      await open(page, { installed_remote_plugins: INSTALLED_PLUGIN });
      await page.goto("/management-ui/series");
      await page.getByRole("button", { name: "Create series" }).first().click();
      await page.getByRole("dialog").getByText("Second way", { exact: true }).click();
      const back = page.getByRole("dialog").getByRole("button", { name: /back/i });
      await expect(back).toBeVisible({ timeout: 20_000 });
      await scene("series-back");

      await site("series-back", back);
    });
  });
}
