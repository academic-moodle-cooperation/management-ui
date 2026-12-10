#!/usr/bin/env node
/**
 * Captures the component gallery as PNG files, one per section and state, so
 * two runs (before and after a change to the base components) can be compared
 * with `compare-captures.mjs`.
 *
 *   node apps/playground/scripts/capture.mjs --url http://127.0.0.1:3001 --out tmp/gallery/after/captures
 *
 * Options:
 *   --url      Base URL of a running playground (default http://127.0.0.1:3001).
 *   --out      Output directory (required). Use a path below `tmp/`, which is ignored by git.
 *   --engine   chromium | firefox | webkit (default chromium).
 *   --profile  desktop | touch (default desktop).
 *   --themes   Comma-separated theme ids (default "default").
 *   --modes    Comma-separated appearance modes (default "light,dark").
 *   --style    Style id (default "default").
 *   --only     Comma-separated section or fixture ids; captures just those.
 *
 * Pictures of two engines are never comparable with each other: each engine
 * rasterises text its own way. Compare a run only with a run of the same
 * engine and profile on the same machine.
 *
 * Every picture is taken with its section alone on the page (`?only=<id>`),
 * so a height change in one section cannot move another one to a different
 * sub-pixel position and change its anti-aliasing. Only `overview.png` shows
 * the whole page and therefore moves with any section.
 *
 * Output per <out>/<theme>-<mode>/:
 *   overview.png                  the whole page
 *   <id>.png                      one section or fixture at rest
 *   <id>-open.png                 an overlay, opened
 *   <id>-<state>-<name>.png       an element marked with `shot()` in the gallery,
 *                                 under the pointer, with keyboard focus or pressed
 *   <id>-focus.png                keyboard focus on the first control of the section
 */
import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import {
  COMMON_OPTIONS,
  launch,
  inState,
  listViews,
  openView,
  readIndex,
  startKeyboardFocus,
} from "./lib/browser.mjs";

const { values } = parseArgs({
  options: { ...COMMON_OPTIONS, out: { type: "string" }, themes: { type: "string" } },
});
if (!values.out) throw new Error("--out is required");

const themes = (values.themes ?? values.theme).split(",");
const modes = values.modes.split(",");
const outRoot = path.resolve(values.out);

const { browser, page } = await launch(values);
const index = await readIndex(page, values.url);

// The gallery promises one section per base component. Hold it to that.
const componentDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/ui/src/components/ui",
);
const components = (await readdir(componentDir))
  .filter((name) => name.endsWith(".tsx") && !name.includes(".test.") && name !== "index.tsx")
  .map((name) => name.slice(0, -".tsx".length));
const missing = components.filter((name) => !index.sections.includes(name));
if (missing.length) {
  await browser.close();
  throw new Error(`The gallery has no section for: ${missing.join(", ")}`);
}

const views = listViews(index, { only: values.only, profile: values.profile });
let count = 0;

for (const theme of themes) {
  for (const mode of modes) {
    const dir = path.join(outRoot, `${theme}-${mode}`);
    await mkdir(dir, { recursive: true });
    const look = { theme, mode, style: values.style };
    const taken = new Set();
    const file = (name) => {
      // Two elements of one section marked with the same `shot()` name.
      if (taken.has(name)) throw new Error(`Two captures are called "${name}"`);
      taken.add(name);
      return path.join(dir, `${name}.png`);
    };

    if (!values.only) {
      await openView(page, values.url, look);
      await page.screenshot({ path: file("overview"), fullPage: true });
      count += 1;
    }

    for (const view of views) {
      const params = { ...look, ...view.params };
      const section = page.locator(`[data-gallery-section="${view.id}"]`);
      // An opened overlay and the content of a fixture are portalled out of
      // the section, so those views are captured as the whole page.
      const shoot = async (name) => {
        // Let the engine paint what the input caused (one engine draws the
        // selection of a field it tabbed into a frame late).
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
        );
        if (view.open || view.fixture) await page.screenshot({ path: file(name), fullPage: true });
        else await section.screenshot({ path: file(name) });
        count += 1;
      };

      await openView(page, values.url, params);
      await shoot(view.name);
      if (view.open) continue;

      const marked = await section.locator("[data-capture]").evaluateAll((elements) =>
        elements.map((element, position) => ({
          position,
          name: element.getAttribute("data-capture-name"),
          states: element.getAttribute("data-capture").split(" ").filter(Boolean),
        })),
      );
      for (const { position, name, states } of marked) {
        for (const state of states) {
          const element = section.locator("[data-capture]").nth(position);
          // One engine has stretches in which it ignores the pointer. A picture
          // taken then would show the resting element under the name of a
          // state, so the state is checked and the view opened again, twice at
          // most; after that the run fails.
          for (let attempt = 0; ; attempt += 1) {
            await openView(page, values.url, params);
            if (state === "focus") {
              await startKeyboardFocus(page);
              await element.focus();
              break;
            }
            await element.hover();
            if (state === "press") await page.mouse.down();
            if (await inState(element, state === "press" ? ":active" : ":hover")) break;
            if (state === "press") await page.mouse.up();
            await page.mouse.move(0, 0);
            if (attempt === 2) {
              console.error(`the pointer was ignored: ${view.name}-${state}-${name}`);
              process.exitCode = 1;
              break;
            }
          }
          await shoot(`${view.name}-${state}-${name}`);
          if (state === "press") await page.mouse.up();
          await page.mouse.move(0, 0);
        }
      }

      // Tab from a fresh page lands on the first focusable control and, being
      // keyboard focus, shows the focus indicator.
      await openView(page, values.url, params);
      await startKeyboardFocus(page);
      const focused = await page.evaluate(
        () => document.activeElement !== null && document.activeElement !== document.body,
      );
      if (focused) await shoot(`${view.name}-focus`);
    }
  }
}

await browser.close();
console.log(`${count} captures (${values.engine}, ${values.profile}) written to ${outRoot}`);
