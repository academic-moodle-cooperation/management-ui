// Which release line is this run on, and may it release? (release.yml)
//
// Prints `newest=true|false` (also to $GITHUB_OUTPUT) and fails when the branch
// is not an r/<major>.x line or VERSION belongs to another major. The decision
// is lib.mjs (lineRole), unit-tested by `pnpm test:release`.

import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { lineRole } from "./lib.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const branch = process.argv[2] ?? process.env.GITHUB_REF_NAME;
const branches = execFileSync("git", ["ls-remote", "--heads", "origin", "r/*"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\n")
  .map((line) => line.split("refs/heads/")[1])
  .filter(Boolean);

const role = lineRole(branch, readFileSync(join(root, "VERSION"), "utf8").trim(), branches);
if (role.error) {
  console.error(`::error::${role.error}`);
  process.exit(1);
}
console.log(`${branch}: releases ${role.major}.x, newest line: ${role.newest}.`);
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `newest=${role.newest}\nmajor=${role.major}\n`);
}
