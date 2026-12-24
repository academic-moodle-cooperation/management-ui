#!/usr/bin/env node
/**
 * Checks the role contract in a browser. For every role and shared measure of
 * `packages/ui/src/styles/roles.json` it sets that one name on the root
 * element, the way a theme's list of values does, and reads the cases of the
 * `roles` fixture at rest, under the pointer, with keyboard focus and while
 * pressed, in light and dark:
 *
 *   takes       the value shows where the contract says it must
 *   unexpected  a property moved that the contract does not name for that case
 *   unmeasured  a place of the contract that no measurement reached
 *
 *   node apps/playground/scripts/check-roles.mjs --url http://127.0.0.1:3001 [--out roles.json]
 *
 * Options: --url, --out, --engine, --profile, --modes; --only <reader> limits
 * the names to those a component reads.
 *
 * Exit 1 when a value is not taken, something unexpected moved, or a place was
 * not measured. States are reached with real input (see `dump-computed.mjs`).
 * A disabled element cannot be hovered, focused or pressed; the contract names
 * only its resting look. On a touch profile the pointer states are not
 * reachable in every engine; places that only name those are then reported as
 * unmeasured, which is why the gate runs the desktop profile.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import {
  COMMON_OPTIONS,
  STATES,
  clearFocus,
  enterState,
  installShield,
  launch,
  leaveState,
  openViewUnscrolled,
  startKeyboardFocus,
  steadily,
} from "./lib/browser.mjs";

const { values } = parseArgs({
  options: {
    ...COMMON_OPTIONS,
    out: { type: "string" },
    only: { type: "string" },
  },
});

const here = path.dirname(fileURLToPath(import.meta.url));
const contract = JSON.parse(
  readFileSync(path.resolve(here, "../../../packages/ui/src/styles/roles.json"), "utf8"),
).names.filter((entry) => !values.only || entry.readers.includes(values.only));

// What is read on every case. Enough to see a value arrive and to see
// anything else move.
const PROPERTIES = [
  "background-color",
  "color",
  "border-top-color",
  "border-top-width",
  "border-top-style",
  "height",
  "width",
  "padding-left",
  "padding-top",
  "border-top-left-radius",
  "column-gap",
  "font-size",
  "line-height",
  "font-weight",
  "opacity",
  "box-shadow",
  "text-decoration-line",
  "outline-style",
  "outline-width",
  "outline-color",
  "outline-offset",
  // A property of a pseudo-element: `<pseudo> <property>`. A place of the
  // contract names it with `"pseudo"` next to `"property"`.
  "::placeholder color",
];

/** The entry of PROPERTIES a place of the contract is read from. */
const propertyOf = (show) => (show.pseudo ? `${show.pseudo} ${show.property}` : show.property);

// The value a name is set to: a colour nothing else uses for a role, the
// contract's own test value for a measure.
const names = contract.map((entry, index) => ({
  ...entry,
  test: entry.kind === "role" ? `rgb(200, ${index + 1}, 77)` : entry.test,
}));
const sheets = names.map(
  (entry) =>
    `:root { ${Object.entries({ [entry.name]: entry.test, ...(entry.with ?? {}) })
      .map(([name, value]) => `${name}: ${value};`)
      .join(" ")} }`,
);

/** In the page: the case's values without any name set, then with each name set alone. */
const readAll = (element, { properties, sheets }) => {
  let style = document.getElementById("role-under-test");
  if (!style) {
    style = document.createElement("style");
    style.id = "role-under-test";
    document.head.appendChild(style);
  }
  const read = () => {
    const computed = getComputedStyle(element);
    return properties.map((name) => {
      const [pseudo, property] = name.split(" ");
      if (!property) return computed.getPropertyValue(name);
      // Only where the pseudo-element exists: on any other element the
      // browser answers with the element's own inherited value.
      return pseudo === "::placeholder" && !element.matches("input, textarea")
        ? ""
        : getComputedStyle(element, pseudo).getPropertyValue(property);
    });
  };
  style.textContent = "";
  const base = read();
  const each = sheets.map((css) => {
    style.textContent = css;
    return read();
  });
  style.textContent = "";
  return { base, each };
};

const report = Object.fromEntries(
  names.map((entry) => [entry.name, { takes: 0, missed: [], unexpected: [], unmeasured: [] }]),
);
// Every place of the contract, to see at the end which ones were reached.
const places = new Map();
for (const entry of names) {
  for (const show of entry.shows) {
    for (const state of show.states) {
      for (const mode of values.modes.split(",")) {
        places.set(
          `${entry.name} ${mode} ${show.case}|${show.form} ${state} ${propertyOf(show)}`,
          false,
        );
      }
    }
  }
}

const { browser, page, version } = await launch(values);

for (const mode of values.modes.split(",")) {
  // A mode is measured again when the engine ignored the pointer in it; only
  // the last measurement of a mode counts.
  const found = await steadily(() => checkMode(mode));
  for (const { name, kind, line, place } of found) {
    if (kind === "takes") report[name].takes += 1;
    else report[name][kind].push(line);
    if (place) places.set(place, true);
  }
}

async function checkMode(mode) {
  const found = [];
  await openViewUnscrolled(page, values.url, { mode, only: "roles" });
  const locator = page.locator("[data-gallery-section='roles'] [data-case]");
  const ids = await locator.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-case")),
  );
  if (!ids.length) throw new Error("The roles fixture has no case. Is the URL the gallery?");
  await installShield(page);

  for (const state of ["rest", ...STATES]) {
    if (state === "focus-visible") await startKeyboardFocus(page);
    for (const [position, id] of ids.entries()) {
      const [kase] = id.split("|");
      const handle = await locator.nth(position).elementHandle();
      const reached = state === "rest" || (await enterState(page, handle, state));
      if (reached) {
        const { base, each } = await handle.evaluate(readAll, { properties: PROPERTIES, sheets });
        names.forEach((entry, index) =>
          judge(found, entry, { mode, id, kase, state, base, now: each[index] }),
        );
        if (state !== "rest") await leaveState(page, state);
      }
      await handle.dispose();
    }
    if (state === "focus-visible") await clearFocus(page);
  }
  return found;
}

function judge(found, entry, { mode, id, kase, state, base, now }) {
  const name = entry.name;
  const where = (property) => `${mode} ${id} ${state} ${property}`;
  const expected = new Set();
  for (const show of entry.shows) {
    if (`${show.case}|${show.form}` !== id || !show.states.includes(state)) continue;
    const property = propertyOf(show);
    expected.add(property);
    const place = `${name} ${mode} ${id} ${state} ${property}`;
    const got = now[PROPERTIES.indexOf(property)];
    const want = show.expect ?? entry.test;
    const taken = show.match === "contains" ? got.includes(want) : got === want;
    if (taken) found.push({ name, kind: "takes", place });
    else {
      const line = `${where(property)}: wanted ${want}, got ${got}`;
      found.push({ name, kind: "missed", line, place });
    }
  }
  const allowed = new Set(
    [
      ...(entry.moves ?? []),
      ...entry.shows.map((show) => ({ case: show.case, properties: [propertyOf(show)] })),
    ]
      // What may move on a variant may move on its other sizes too.
      .filter((move) => move.case === kase || kase.startsWith(`${move.case}@`))
      .flatMap((move) => move.properties),
  );
  PROPERTIES.forEach((property, index) => {
    if (base[index] === now[index] || expected.has(property) || allowed.has(property)) return;
    found.push({
      name,
      kind: "unexpected",
      line: `${where(property)}: ${base[index]} → ${now[index]}`,
    });
  });
}

await browser.close();

for (const [place, reached] of places) {
  if (!reached) report[place.split(" ")[0]].unmeasured.push(place.split(" ").slice(1).join(" "));
}

let failed = 0;
let takes = 0;
for (const [name, out] of Object.entries(report)) {
  takes += out.takes;
  // The same problem in every mode and state is one problem: print a few.
  const problems = [
    ...out.missed.map((line) => `missed      ${line}`),
    ...out.unexpected.map((line) => `unexpected  ${line}`),
    ...out.unmeasured.map((line) => `unmeasured  ${line}`),
  ];
  if (!problems.length) continue;
  failed += 1;
  console.log(
    `${name}: ${out.missed.length} missed, ${out.unexpected.length} unexpected, ${out.unmeasured.length} unmeasured`,
  );
  for (const line of problems.slice(0, 6)) console.log(`   ${line}`);
  if (problems.length > 6) console.log(`   … ${problems.length - 6} more`);
}
if (values.out) {
  writeFileSync(
    values.out,
    JSON.stringify(
      { meta: { engine: values.engine, version, profile: values.profile }, report },
      null,
      1,
    ),
  );
}
const roles = names.filter((entry) => entry.kind === "role").length;
console.log(
  `${names.length} names (${roles} roles, ${names.length - roles} shared measures): ` +
    `${takes} values taken, ${failed} names with a problem (${values.engine}, ${values.profile})`,
);
process.exit(failed ? 1 : 0);
