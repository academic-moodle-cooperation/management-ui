// A change to the shell application must carry a changeset, like a change to
// any versioned package. `changeset status` cannot enforce that itself: the
// shell is on the Changesets ignore list (it is an app, not a package), so this
// check does. The backend needs no such check - `backend/` is the private
// @oc-mui/product package, which `changeset status` covers.
//
// Any changeset added by the PR satisfies it: one naming @oc-mui/product when
// admins or users will notice the change, an empty one (`pnpm changeset
// --empty`) when there is nothing to tell them.
//
//   node scripts/release/check-product-changeset.mjs origin/develop

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { parseChangeset } from "./lib.mjs";

const base = process.argv[2];
if (!base) {
  console.error("usage: check-product-changeset.mjs <base ref>");
  process.exit(1);
}
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const diff = (filter) =>
  git("diff", "--name-only", `--diff-filter=${filter}`, `${base}...HEAD`)
    .split("\n")
    .filter(Boolean);

const ignored = /(\.md$|\.test\.[cm]?[jt]sx?$|\.spec\.[cm]?[jt]sx?$|(^|\/)pom\.xml$)/;
const shell = diff("ACMRD").filter((f) => f.startsWith("apps/shell/") && !ignored.test(f));
const changesets = diff("A").filter(
  (f) => /^\.changeset\/[^/]+\.md$/.test(f) && !f.endsWith("README.md"),
);

// A changeset must not name a package on the Changesets ignore list (the shell
// app): `changeset version` never consumes such a file, so it would stay pending
// for good. Shell notes go to @oc-mui/product.
const ignore = JSON.parse(readFileSync(".changeset/config.json", "utf8")).ignore ?? [];
const wrong = [];
for (const file of changesets) {
  const named = parseChangeset(readFileSync(file, "utf8")).releases.map((r) => r.name);
  const bad = named.filter((n) => ignore.includes(n));
  if (bad.length > 0) wrong.push(`${file}: ${bad.join(", ")}`);
}
if (wrong.length > 0) {
  console.error(
    "These changesets name a package that is never released (an app on the ignore list):",
  );
  for (const w of wrong) console.error(`  ${w}`);
  console.error(
    "\nName @oc-mui/product instead (docs/contribute/release.md -> Product changesets).",
  );
  process.exit(1);
}

if (shell.length > 0 && changesets.length === 0) {
  console.error("The shell application changed, but this pull request adds no changeset:");
  for (const f of shell.slice(0, 20)) console.error(`  ${f}`);
  console.error(
    "\nRun `pnpm changeset` and pick @oc-mui/product with a note for admins and users,\n" +
      "or `pnpm changeset --empty` if there is nothing to tell them (docs/contribute/release.md -> Product changesets).",
  );
  process.exit(1);
}
console.log(
  shell.length === 0
    ? "No shell changes — no product changeset needed."
    : `Shell changes are covered by ${changesets.length} changeset(s).`,
);
