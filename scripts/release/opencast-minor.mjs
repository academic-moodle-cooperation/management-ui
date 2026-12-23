// Move a release line to a newer Opencast minor, if the AMC Maven repository
// carries one (opencast-minor.yml opens the pull request; a human merges it).
//
// Run in a checkout of the line. If Opencast <major>.<newer minor> is complete
// in the repository, it sets VERSION to <major>.<minor>.0, re-stamps the poms
// and adds an empty changeset (the poms sit inside versioned packages, and the
// release needs a Version PR to write the changelog section). The release
// tooling then names the new Opencast version in the changelog by itself.
// Prints `version=<new VERSION>` (also to $GITHUB_OUTPUT), or nothing to do.

import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { opencastArtifacts, opencastBump, parseVersion } from "./lib.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const repo = "https://mvn.academic-moodle-cooperation.org/releases";

const current = readFileSync(join(root, "VERSION"), "utf8").trim();
const metadata = await fetch(`${repo}/org/opencastproject/base/maven-metadata.xml`);
if (!metadata.ok)
  throw new Error(`HTTP ${metadata.status} reading the Opencast versions from ${repo}`);
const next = opencastBump(current, await metadata.text());
if (!next) {
  console.log(
    `VERSION ${current}: no newer Opencast ${parseVersion(current).major} minor in ${repo}.`,
  );
  process.exit(0);
}

const { major, minor } = parseVersion(next);
const pin = `${major}.${minor}`;
const missing = [];
for (const artifact of opencastArtifacts(readFileSync(join(root, "pom.xml"), "utf8"))) {
  const response = await fetch(
    `${repo}/org/opencastproject/${artifact}/${pin}/${artifact}-${pin}.pom`,
    { method: "HEAD" },
  );
  if (response.status !== 200) missing.push(`${artifact} (HTTP ${response.status})`);
}
if (missing.length > 0) {
  console.log(
    `Opencast ${pin} is not complete in ${repo} yet (${missing.join(", ")}) — nothing to do.`,
  );
  process.exit(0);
}

writeFileSync(join(root, "VERSION"), `${next}\n`);
execFileSync("node", ["scripts/update-maven-versions.mjs"], { cwd: root, stdio: "inherit" });
writeFileSync(join(root, `.changeset/opencast-${major}-${minor}.md`), "---\n---\n");
console.log(`VERSION ${current} -> ${next} (Opencast ${pin}).`);
console.log(`version=${next}`);
if (process.env.GITHUB_OUTPUT)
  appendFileSync(process.env.GITHUB_OUTPUT, `version=${next}\nopencast=${pin}\n`);
