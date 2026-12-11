// Run with: node --test scripts/ui-styles/*.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";

import { checkContract, checkPartSheet, checkThemeFile, renderRolesPage } from "./lib.mjs";

const role = (name, readers = ["knob"]) => ({
  name,
  kind: "role",
  group: "Group",
  meaning: "Meaning.",
  fallback: "`--primary`",
  readers,
  shows: [{ case: "knob-default", form: "plain", states: ["rest"], property: "color" }],
});
const known = (name) => name === "--primary" || name.startsWith("--tw-");
const sheet = (source, contract = [role("--knob-color")]) =>
  checkPartSheet({ part: "knob", source, contract, known });

const GOOD_SHEET = `
  @property --_knob-fg { syntax: "*"; inherits: false; }
  .cn-knob { --_knob-fg: var(--knob-color, var(--primary)); color: var(--_knob-fg); }
`;

test("a theme that is a list of values passes", () => {
  assert.deepEqual(
    checkThemeFile(
      `/* a theme */ :root { --primary: red; --x: calc(1px; ) } .dark { --primary: blue; }`,
    ),
    [],
  );
  assert.deepEqual(
    checkThemeFile(`@font-face { font-family: "A"; src: url(a.woff2); } :root { --a: 1; }`),
    [],
  );
});

test("a theme with a rule, a property, an at-rule, a private name or !important fails", () => {
  assert.deepEqual(checkThemeFile(`h1 { color: red; }`), ['selector "h1"']);
  assert.deepEqual(checkThemeFile(`:root { font-size: 15px; }`), ['property "font-size" in :root']);
  assert.deepEqual(checkThemeFile(`@import url(x.css); :root { --a: 1; }`), ["at-rule @import"]);
  assert.deepEqual(
    checkThemeFile(`@layer ui { :root { --a: 1; } }`).includes("at-rule @layer"),
    true,
  );
  assert.deepEqual(checkThemeFile(`:root { --_btn-bg: red; }`), ["private name --_btn-bg"]);
  assert.deepEqual(checkThemeFile(`:root { --a: red !important; }`), ["!important on --a"]);
  assert.deepEqual(checkThemeFile(`:root .x { --a: red; }`), ['selector ":root .x"']);
});

test("a well formed component stylesheet passes", () => {
  assert.deepEqual(sheet(GOOD_SHEET), []);
});

test("a private name needs the component's prefix, and one prefix per sheet", () => {
  assert.match(sheet(`.a { --_fg: red; color: var(--_fg); }`).join("\n"), /--_fg has no prefix/);
  assert.match(
    sheet(
      `.a { --_knob-a: red; --_dial-b: red; color: var(--_knob-a); width: var(--_dial-b); }`,
    ).join("\n"),
    /more than one prefix/,
  );
});

test("a link of a state chain that is only assigned or only read fails", () => {
  const problems = sheet(`.a { --_knob-dead: red; color: var(--_knob-empty); }`).join("\n");
  assert.match(problems, /--_knob-dead is never read/);
  assert.match(problems, /--_knob-empty is never assigned/);
});

test("once a sheet registers private names, it registers all of them", () => {
  assert.match(
    sheet(`${GOOD_SHEET} .b { --_knob-x: red; width: var(--_knob-x); }`).join("\n"),
    /--_knob-x is not registered/,
  );
});

test("a sheet reads roles of the contract and design tokens only, and reads every role it is listed for", () => {
  assert.match(sheet(`.a { color: var(--invented); }`).join("\n"), /--invented, which is no role/);
  assert.match(sheet(`.a { color: var(--primary); }`).join("\n"), /does not read it/);
  assert.match(
    sheet(`.a { color: var(--knob-color); }`, [role("--knob-color", ["dial"])]).join("\n"),
    /does not list "knob" as its reader/,
  );
  assert.match(
    sheet(`.a { --knob-color: red; color: var(--knob-color); }`).join("\n"),
    /assigns --knob-color/,
  );
});

test("the contract is checked for its shape", () => {
  assert.deepEqual(checkContract([role("--knob-color")], ["knob"]), []);
  const problems = checkContract(
    [
      role("--knob-color"),
      role("--knob-color"),
      { ...role("--m"), kind: "measure" },
      role("--x", ["gone"]),
    ],
    ["knob"],
  ).join("\n");
  assert.match(problems, /--knob-color: listed twice/);
  assert.match(problems, /--m: a measure needs a test value/);
  assert.match(problems, /reader "gone" has no stylesheet/);
});

test("the reference page lists every name", () => {
  const page = renderRolesPage([
    role("--knob-color"),
    { ...role("--knob-size"), kind: "measure", test: "1px" },
  ]);
  assert.match(page, /\| `--knob-color` \| Meaning\. \| `--primary` \| knob \|/);
  assert.match(page, /## Shared measures/);
});
