#!/usr/bin/env node
/**
 * Checks the rule "a class from a caller wins": for every element of the
 * fixtures that somebody passed a class to (`data-who="caller"` for a class of
 * the host build, `data-who="plugin"` for a class that only a plugin
 * stylesheet has, `data-who="layer"` for a rule of the layer probe), it reads the properties that class asked for (`data-want`)
 * at rest, under the pointer, with keyboard focus and while pressed, in light
 * and dark, and reports whether the caller got them.
 *
 *   node apps/playground/scripts/check-caller-wins.mjs --url http://127.0.0.1:3001 --out tmp/gallery/after/caller-wins.json
 *   node apps/playground/scripts/check-caller-wins.mjs --diff before.json after.json
 *
 * Options: --url, --out, --engine, --profile, --theme, --style, --modes;
 * --only (default: the four fixtures `precedence,sidebar-states,menu-entries,layers`).
 *
 *   --strict  Exit with 1 when any caller loses. Without it the script only
 *             reports: as long as base components carry their look in utility
 *             classes, callers do lose in some states, and the number is the
 *             measurement.
 *   --diff    Compare two results. Exit with 1 when a case that held before
 *             is lost now.
 *
 * States are reached with real input (see `dump-computed.mjs`). A state an
 * element cannot get into (a disabled button cannot be hovered) is counted as
 * "unreachable", not as held.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

import {
  COMMON_OPTIONS,
  STATES,
  clearFocus,
  enterState,
  installShield,
  launch,
  leaveState,
  listViews,
  openViewUnscrolled,
  readIndex,
  startKeyboardFocus,
  steadily,
} from "./lib/browser.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    ...COMMON_OPTIONS,
    only: { type: "string", default: "precedence,sidebar-states,menu-entries,layers" },
    out: { type: "string" },
    strict: { type: "boolean", default: false },
    diff: { type: "boolean", default: false },
  },
});

if (values.diff) {
  const [before, after] = positionals.map((file) => JSON.parse(readFileSync(file, "utf8")).checks);
  let regressions = 0;
  let gains = 0;
  let changed = 0;
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const [x, y] = [before[key], after[key]];
    if (x?.result === y?.result) continue;
    changed += 1;
    if (x?.result === "held") regressions += 1;
    if (y?.result === "held") gains += 1;
    console.log(
      `${key}: ${x?.result ?? "(none)"} → ${y?.result ?? "(none)"}${y?.got ? ` (got ${y.got})` : ""}`,
    );
  }
  console.log(
    `\n${Object.keys(after).length} checks, ${changed} changed: ${gains} now held, ${regressions} no longer held`,
  );
  process.exit(regressions ? 1 : 0);
}

const normalize = (value) => value.replace(/\s+/g, " ").trim();

const { browser, page, version } = await launch(values);
const index = await readIndex(page, values.url);
const views = listViews(index, {
  only: values.only,
  profile: values.profile,
  probes: true,
}).filter((view) => !view.open);

const readCases = () =>
  [...document.querySelectorAll('[data-who]:not([data-who="none"])')].map((element, position) => ({
    position,
    id: element.getAttribute("data-case"),
    who: element.getAttribute("data-who"),
    want: JSON.parse(element.getAttribute("data-want") ?? "{}"),
  }));
const readWanted = (element, properties) => {
  const style = getComputedStyle(element);
  return Object.fromEntries(properties.map((name) => [name, style.getPropertyValue(name)]));
};

const checks = {};
const record = (key, who, wanted, got) => {
  if (got === null) checks[key] = { who, result: "unreachable" };
  else if (normalize(got) === normalize(wanted)) checks[key] = { who, result: "held" };
  else checks[key] = { who, result: "lost", want: wanted, got };
};

for (const mode of values.modes.split(",")) {
  for (const view of views) {
    await steadily(() => checkView(mode, view));
  }
}

async function checkView(mode, view) {
  {
    await openViewUnscrolled(page, values.url, {
      theme: values.theme,
      style: values.style,
      mode,
      ...view.params,
    });
    const cases = await page.evaluate(readCases);
    if (!cases.length) return;
    await installShield(page);
    const locator = page.locator('[data-who]:not([data-who="none"])');

    for (const state of ["rest", ...STATES]) {
      if (state === "focus-visible") await startKeyboardFocus(page);
      for (const { position, id, who, want } of cases) {
        // `property@hover` is wanted under the pointer (and while pressed) only.
        const wanted = Object.entries(want)
          .map(([key, value]) => {
            const [property, when] = key.split("@");
            return { property, when, value };
          })
          .filter(
            ({ when }) => !when || (when === "hover" && (state === "hover" || state === "active")),
          );
        if (!wanted.length) continue;
        const handle = await locator.nth(position).elementHandle();
        const reached = state === "rest" || (await enterState(page, handle, state));
        const got = reached
          ? await handle.evaluate(
              readWanted,
              wanted.map(({ property }) => property),
            )
          : null;
        for (const { property, value } of wanted) {
          record(
            `${mode} ${view.name} ${id} ${state} ${property}`,
            who,
            value,
            got ? got[property] : null,
          );
        }
        if (reached && state !== "rest") await leaveState(page, state);
        await handle.dispose();
      }
      if (state === "focus-visible") await clearFocus(page);
    }
  }
}

await browser.close();

const tally = {};
for (const { who, result } of Object.values(checks)) {
  tally[who] ??= { held: 0, lost: 0, unreachable: 0 };
  tally[who][result] += 1;
}
const output = {
  meta: {
    engine: values.engine,
    version,
    profile: values.profile,
    theme: values.theme,
    style: values.style,
  },
  tally,
  checks,
};
if (values.out) writeFileSync(values.out, JSON.stringify(output, null, 1));

const lost = Object.entries(checks).filter(([, check]) => check.result === "lost");
for (const [key, check] of lost.slice(0, values.out ? 12 : lost.length)) {
  console.log(`lost  ${key}: wanted ${check.want}, got ${check.got}`);
}
if (values.out && lost.length > 12) console.log(`… ${lost.length - 12} more, see ${values.out}`);
for (const [who, counts] of Object.entries(tally)) {
  console.log(
    `${who}: ${counts.held} held, ${counts.lost} lost, ${counts.unreachable} unreachable ` +
      `(${values.engine}, ${values.profile})`,
  );
}
if (Object.keys(checks).length === 0) {
  console.error("No caller case found. Is the URL the gallery?");
  process.exit(1);
}
process.exit(values.strict && lost.length ? 1 : 0);
