// Move a release line to a newer Opencast minor, if the AMC Maven repository
// carries one (opencast-minor.yml opens the pull request; a human merges it).
//
// Run in a checkout of the line. If Opencast <major>.<newer minor> is complete
// in the repository, it sets VERSION to <major>.<minor>.0, re-stamps the poms
// and the product package, and writes the changelog section of that version.
// No changeset: one would travel to the other lines with the forward merge and
// cut a release there. Merging the pull request is the release - unless
// changesets are waiting on the line; then the Version PR comes first and
// rewrites the section for the same version, with their notes.
// Prints `version=<new VERSION>` (also to $GITHUB_OUTPUT), or nothing to do.

import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  PRODUCT_PACKAGE,
  changelogFile,
  extractSection,
  opencastArtifacts,
  opencastBump,
  parseVersion,
  renderSection,
  sectionListsChanges,
  upsertSection,
} from "./lib.mjs";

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

// A prepared version that never got its tag has changes recorded under its own
// number; moving the line now would ship them unmentioned.
const prepared = join(root, changelogFile(current));
const preparedBody = existsSync(prepared)
  ? extractSection(readFileSync(prepared, "utf8"), current)
  : null;
const tagged = execFileSync("git", ["ls-remote", "--tags", "origin", `refs/tags/v${current}`], {
  cwd: root,
  encoding: "utf8",
}).trim();
if (!tagged && sectionListsChanges(preparedBody)) {
  console.log(
    `VERSION ${current} is prepared but not released yet — release it first, then this line can move to a newer Opencast minor.`,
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

const manifestPath = join(root, "backend/package.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
if (manifest.name !== PRODUCT_PACKAGE)
  throw new Error(`backend/package.json is not ${PRODUCT_PACKAGE}`);
manifest.version = next;
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

const api =
  /PLUGIN_API_VERSION\s*=\s*"([^"]+)"/.exec(
    readFileSync(join(root, "packages/plugin-system/src/apiVersion.ts"), "utf8"),
  )?.[1] ?? "unknown";
const before = parseVersion(current);
const file = join(root, changelogFile(next));
writeFileSync(
  file,
  upsertSection(
    existsSync(file) ? readFileSync(file, "utf8") : "",
    next,
    renderSection({
      version: next,
      pluginApi: { before: api, after: api },
      changesets: [],
      packages: [],
      previousOpencast: `${before.major}.${before.minor}`,
    }),
  ),
);
console.log(`VERSION ${current} -> ${next} (Opencast ${pin}).`);
console.log(`version=${next}`);
if (process.env.GITHUB_OUTPUT)
  appendFileSync(process.env.GITHUB_OUTPUT, `version=${next}\nopencast=${pin}\n`);
