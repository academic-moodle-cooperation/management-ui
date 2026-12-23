// Stamp the Maven versions of the poms from the product VERSION.
//
// VERSION is <Opencast major>.<Opencast minor>.<own counter>: 20.9.2 is the
// third release built for Opencast 20.9 (docs/contribute/release.md ->
// "Release lines and the product version"). The poms have two states, like
// with maven-release-plugin:
//
//   development state  (what every branch carries)
//     project version       <VERSION next patch>-SNAPSHOT   20.9.3-SNAPSHOT
//     Opencast parent pin   <MAJOR>-SNAPSHOT                org.opencastproject:base:20-SNAPSHOT
//     <opencast.version>    <MAJOR>-SNAPSHOT                20-SNAPSHOT
//     backend/package.json  <VERSION>                       the product package
//
//   release state  (the release commit: made by release.yml on top of the branch
//                   tip and only ever reachable through its tag, not a branch)
//     project version       <VERSION>                       20.9.2
//     Opencast parent pin   <MAJOR.MINOR>                   org.opencastproject:base:20.9
//     <opencast.version>    <MAJOR.MINOR>                   20.9
//     <management-ui.source> the commit it is built from      (--source <sha>)
//     -> no `-SNAPSHOT` anywhere in the poms; what is tagged is what is published.
//        The source commit travels with the published root pom, so a release
//        whose upload succeeded but whose tag did not can only be tagged from
//        the same commit (scripts/release/plan.mjs).
//
// Modes:
//   (no flag)   -> development state. `pnpm line:derive`, and the last step of
//                  `pnpm changeset:version`: the Version PR bumps VERSION and
//                  moves the poms to the next development version in one go, so
//                  nothing has to be pushed to the branch after a release.
//   --check     -> fail unless the poms are in development state (CI guard).
//   --release [--source <sha>]
//               -> release state. Run by release.yml to build the release commit.
//
// Both states are a pure function of VERSION, so the script needs no git tags
// and no network. The scaffold template's parent pin is always `MAJOR-SNAPSHOT`:
// plugin authors build against Opencast's development line.
//
// Why not the versions-maven-plugin: a state switch changes three things - the
// project version, the parent pin and `<opencast.version>` - and the scaffold
// template pom is not a reactor module. This script does all of it in one pass
// with no JDK. It edits the poms textually, with a hard safety net: every pom
// must contain the current project version EXACTLY once (the org.amc.management
// version, a string the Opencast pins never have), otherwise it aborts rather
// than guessing.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const repoRoot = new URL("..", import.meta.url);
const read = (p) => readFileSync(new URL(p, repoRoot), "utf8");
const fail = (message) => {
  console.error(`update-maven-versions: ${message}`);
  process.exit(1);
};

const args = process.argv.slice(2);
const usage = "usage: update-maven-versions.mjs [--check | --release [--source <sha>]]";
let source = "unreleased";
if (args[0] === "--release" && args[1] === "--source" && args.length === 3) {
  if (!/^[0-9a-f]{40}$/.test(args[2])) fail(`--source takes a full commit id, got "${args[2]}"`);
  source = args[2];
} else if (
  args.length > 1 ||
  (args.length === 1 && args[0] !== "--release" && args[0] !== "--check")
) {
  fail(usage);
}
const mode = args[0]?.slice(2) ?? "development";

const version = read("VERSION").trim();
const parts = version.match(/^(\d+)\.(\d+)\.(\d+)$/);
if (!parts) fail(`VERSION is not MAJOR.MINOR.PATCH: "${version}"`);
const [, major, minor, patch] = parts;

const released = mode === "release";
const targetVersion = released ? version : `${major}.${minor}.${Number(patch) + 1}-SNAPSHOT`;
const pin = released ? `${major}.${minor}` : `${major}-SNAPSHOT`;
const templatePin = `${major}-SNAPSHOT`;

// The project's own version: root pom, the <version> directly following the
// management-ui artifactId.
const rootMatch = read("pom.xml").match(
  /<artifactId>management-ui<\/artifactId>\s*<packaging>pom<\/packaging>\s*<version>([^<]+)<\/version>/,
);
if (!rootMatch) fail("could not find the project version in pom.xml");
const currentVersion = rootMatch[1];

const poms = execFileSync("git", ["ls-files", "pom.xml", "**/pom.xml"], {
  cwd: repoRoot,
  encoding: "utf8",
})
  .split("\n")
  .filter((p) => p && !p.includes("templates/"));
const templatePom = "scripts/templates/create-plugin-maven/pom.xml.tpl";

// Every pom must carry the project version exactly once, or something is
// drifting and we say so.
const needle = `<version>${currentVersion}</version>`;
for (const pom of poms) {
  const count = read(pom).split(needle).length - 1;
  if (count !== 1) {
    fail(
      `expected exactly 1 occurrence of ${needle} in ${pom}, found ${count} — aborting without changes.`,
    );
  }
}

// The parent match is confined to the <parent> block, so a pom whose parent is
// management-ui is never touched. `20-SNAPSHOT` development pins and `20.9`
// release pins are both recognised, so the script converts in both directions.
const pinValue = String.raw`\d+(?:\.\d+)?(?:-SNAPSHOT)?`;
const parentRe = new RegExp(
  String.raw`(<parent>(?:(?!</parent>)[\s\S])*?<artifactId>base</artifactId>(?:(?!</parent>)[\s\S])*?<version>)${pinValue}(</version>)`,
);
const propertyRe = new RegExp(
  String.raw`(<opencast\.version>)${pinValue}(</opencast\.version>)`,
  "g",
);

const sourceRe = /(<management-ui\.source>)[^<]*(<\/management-ui\.source>)/;
if (!sourceRe.test(read("pom.xml"))) fail("pom.xml has no <management-ui.source> property");

const changes = [];
for (const file of [...poms, templatePom]) {
  const value = file === templatePom ? templatePin : pin;
  const before = read(file);
  let after = before.replace(parentRe, `$1${value}$2`).replace(propertyRe, `$1${value}$2`);
  if (file !== templatePom) after = after.replace(needle, `<version>${targetVersion}</version>`);
  if (file === "pom.xml") after = after.replace(sourceRe, `$1${source}$2`);
  if (after !== before) changes.push({ file, after });
}

// The private product package (backend/package.json) carries VERSION. A forward
// merge can bring the other line's value along; `line:derive` puts it right.
const productManifest = "backend/package.json";
if (!released) {
  const before = read(productManifest);
  const manifest = JSON.parse(before);
  if (manifest.version !== version) {
    manifest.version = version;
    changes.push({ file: productManifest, after: `${JSON.stringify(manifest, null, 2)}\n` });
  }
}

const summary = `project version ${targetVersion}, Opencast pins ${pin}`;

if (mode === "check") {
  if (changes.length === 0) {
    console.log(`update-maven-versions: poms are in development state (${summary}).`);
    process.exit(0);
  }
  fail(
    `poms are not in development state for VERSION ${version} (expected ${summary}; found project version ${currentVersion}). ` +
      `Run \`pnpm line:derive\` and commit the result. Files that would change:\n  ${changes.map((c) => c.file).join("\n  ")}`,
  );
}

for (const { file, after } of changes) writeFileSync(new URL(file, repoRoot), after);
console.log(
  changes.length === 0
    ? `update-maven-versions: nothing to do — already ${summary}.`
    : `update-maven-versions: ${summary} — ${changes.length} file(s) updated.`,
);
