#!/usr/bin/env node
/**
 * check.mjs — the static rules for the look of the base components.
 * Wired up as `pnpm check:styles`; part of `pnpm verify` and of CI.
 *
 *   1. The contract `packages/ui/src/styles/roles.json` is well formed.
 *   2. Every component stylesheet in `packages/ui/src/styles/parts/`:
 *      private names carry the component's prefix, every private name is
 *      assigned and read (no dead link in a state chain), and every public
 *      name it reads is a role of the contract or a design token.
 *   3. Every stylesheet is imported by `globals.css` into `ui.parts`.
 *   4. A theme file is a list of values.
 *   5. The reference page `docs/reference/roles.md` is what the contract
 *      generates. `--write` writes it.
 *
 * Whether a role's value really shows on the component is measured in a
 * browser: `apps/playground/scripts/check-roles.mjs`.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  checkContract,
  checkPartSheet,
  checkThemeFile,
  namesIn,
  prefixOf,
  renderRolesPage,
} from "./lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const at = (...segments) => path.join(root, ...segments);
const read = (...segments) => readFileSync(at(...segments), "utf8");

const STYLES = "packages/ui/src/styles";
const PAGE = "docs/reference/roles.md";

// Theme files, relative to the repository root.
const THEME_DIRS = ["apps/shell/public/plugins/themes", "apps/shell/src/themes"];

/**
 * Theme files that are not a list of values yet, with exactly the problems
 * they have. An entry is a debt, not a licence: a new problem in the file
 * fails the check, and so does an entry whose problem is gone (remove it).
 */
const KNOWN_THEME_PROBLEMS = {
  // Sets the root font size and the letter spacing of headings: both are a
  // style, not a value. They move into a style when the bundled themes
  // become value lists.
  "apps/shell/public/plugins/themes/modern.css": [
    'property "font-size" in :root',
    'selector "h1, h2, h3"',
  ],
};

let failed = false;
const report = (title, problems) => {
  if (!problems.length) return;
  failed = true;
  console.log(`\n${title}`);
  for (const problem of problems) console.log(`  - ${problem}`);
};

/* 1. the contract */
const contract = JSON.parse(read(STYLES, "roles.json")).names;
const partFiles = readdirSync(at(STYLES, "parts"))
  .filter((file) => file.endsWith(".css"))
  .sort();
const parts = partFiles.map((file) => file.slice(0, -".css".length));
report(`${STYLES}/roles.json`, checkContract(contract, parts));

/* 2. the stylesheets */
const globals = read(STYLES, "globals.css");
const tokens = namesIn(globals).assigned;
const known = (name) =>
  tokens.has(name) || name.startsWith("--tw-") || name.startsWith("--default-");
const prefixes = new Map();
for (const file of partFiles) {
  const part = file.slice(0, -".css".length);
  const source = read(STYLES, "parts", file);
  report(`${STYLES}/parts/${file}`, checkPartSheet({ part, source, contract, known }));
  for (const name of namesIn(source).assigned) {
    const prefix = prefixOf(name);
    if (!prefix) continue;
    if (prefixes.has(prefix) && prefixes.get(prefix) !== part) {
      report(`${STYLES}/parts/${file}`, [
        `the prefix ${prefix} is also used by ${prefixes.get(prefix)}.css`,
      ]);
    }
    prefixes.set(prefix, part);
  }

  /* 3. imported into ui.parts */
  const imported = new RegExp(
    `@import\\s+["']\\./parts/${file.replace(".", "\\.")}["']\\s+layer\\(ui\\.parts\\)`,
  );
  if (!imported.test(globals)) {
    report(`${STYLES}/globals.css`, [`does not import ./parts/${file} into layer(ui.parts)`]);
  }
}

/* 4. themes */
let themes = 0;
for (const dir of THEME_DIRS) {
  for (const file of readdirSync(at(dir))
    .filter((name) => name.endsWith(".css"))
    .sort()) {
    themes += 1;
    const relative = `${dir}/${file}`;
    const found = checkThemeFile(read(relative));
    const knownProblems = KNOWN_THEME_PROBLEMS[relative] ?? [];
    report(
      `${relative} is not a list of values`,
      found.filter((p) => !knownProblems.includes(p)),
    );
    report(
      `${relative}: a known problem is gone, remove it from KNOWN_THEME_PROBLEMS`,
      knownProblems.filter((p) => !found.includes(p)),
    );
  }
}

/* 5. the reference page */
const page = `${renderRolesPage(contract)}`;
if (process.argv.includes("--write")) {
  writeFileSync(at(PAGE), page);
  console.log(`wrote ${PAGE}`);
} else {
  let current = "";
  try {
    current = read(PAGE);
  } catch {
    // reported below
  }
  if (current !== page)
    report(PAGE, ["is not what roles.json generates: run `pnpm check:styles --write`"]);
}

if (failed) {
  console.log("\ncheck:styles failed.");
  process.exit(1);
}
const roles = contract.filter((entry) => entry.kind === "role").length;
console.log(
  `check:styles ok: ${parts.length} component stylesheet(s), ${roles} roles and ` +
    `${contract.length - roles} shared measures, ${themes} theme files ` +
    `(${Object.keys(KNOWN_THEME_PROBLEMS).length} with known problems).`,
);
