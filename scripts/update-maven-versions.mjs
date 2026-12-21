// Stamp the Maven versions of the poms from VERSION and opencast-targets.json.
//
// One branch (develop) builds the JARs for every supported Opencast major. The
// majors, each with the oldest minor we support, are listed in
// opencast-targets.json; VERSION's minor and patch are shared by all of them.
// With VERSION 20.6.0 and targets ["19.10", "20.5"] a release publishes:
//
//   target 19.10   management-ui-*-19.6.0.jar   built against org.opencastproject:base:19.10
//   target 20.5    management-ui-*-20.6.0.jar   built against org.opencastproject:base:20.5
//
// Building against the OLDEST supported minor is what makes a JAR run on every
// newer minor too: the bundle plugin derives the OSGi import ranges from the
// Opencast version it compiles against, [MAJOR.MINOR, MAJOR+1).
//
// The poms have three states:
//
//   development  (what develop carries)
//     project version       <VERSION next patch>-SNAPSHOT   20.6.1-SNAPSHOT
//     Opencast pins         <VERSION major>-SNAPSHOT        20-SNAPSHOT
//   release      (per target; a commit made by release.yml, reachable only by its tag)
//     project version       <target major>.<minor>.<patch>  19.6.0
//     Opencast pins         <target>                        19.10
//   snapshot     (per target; made in the CI runner by jars.yml, never committed)
//     project version       <target major>.<minor>.<next patch>-SNAPSHOT   19.6.1-SNAPSHOT
//     Opencast pins         <target>                        19.10
//
// "Opencast pins" are the `org.opencastproject:base` parent version and the
// `<opencast.version>` property. The plugin scaffold template always gets the
// development pin (`<VERSION major>-SNAPSHOT`).
//
// Usage:
//   node scripts/update-maven-versions.mjs              development state (`pnpm poms:derive`;
//                                                       also run by `pnpm changeset:version`)
//   node scripts/update-maven-versions.mjs --check      fail if the poms are not in development state
//   node scripts/update-maven-versions.mjs --release 19.10
//   node scripts/update-maven-versions.mjs --snapshot 19.10
//   node scripts/update-maven-versions.mjs --targets    print the targets as JSON (for the workflows)
//
// The poms are edited textually rather than with the versions-maven-plugin: one
// pass covers the project version, both Opencast pins and the scaffold template
// (which is not a reactor module), with no JDK or network. The safety net: every
// pom must contain the current project version EXACTLY once (the org.amc.management
// version, a string the Opencast pins never have), otherwise the script aborts
// rather than guessing.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const repoRoot = new URL("..", import.meta.url);
const read = (p) => readFileSync(new URL(p, repoRoot), "utf8");
const fail = (message) => {
  console.error(`update-maven-versions: ${message}`);
  process.exit(1);
};

// --- arguments ---------------------------------------------------------------
const args = process.argv.slice(2);
const usage =
  "usage: update-maven-versions.mjs [--check | --targets | --release <MAJOR.MINOR> | --snapshot <MAJOR.MINOR>]";
let mode = "development";
let requestedTarget;
if (args.length === 1 && (args[0] === "--check" || args[0] === "--targets")) {
  mode = args[0].slice(2);
} else if (args.length === 2 && (args[0] === "--release" || args[0] === "--snapshot")) {
  mode = args[0].slice(2);
  requestedTarget = args[1];
} else if (args.length !== 0) {
  fail(usage);
}

// --- VERSION and the Opencast targets ----------------------------------------
const version = read("VERSION").trim();
const parts = version.match(/^(\d+)\.(\d+)\.(\d+)$/);
if (!parts) fail(`VERSION is not semver: "${version}"`);
const [, devMajor, minor, patch] = parts;
const nextPatch = Number(patch) + 1;

let targetsFile;
try {
  targetsFile = JSON.parse(read("opencast-targets.json"));
} catch (error) {
  fail(`cannot read opencast-targets.json: ${error.message}`);
}
const targetList = targetsFile?.targets;
if (!Array.isArray(targetList) || targetList.length === 0) {
  fail('opencast-targets.json needs a non-empty "targets" array, e.g. ["19.10", "20.5"].');
}
const targets = targetList.map((entry) => {
  const match = typeof entry === "string" ? entry.match(/^(\d+)\.(\d+)$/) : null;
  if (!match) fail(`opencast-targets.json: "${entry}" is not MAJOR.MINOR (e.g. "20.5").`);
  const major = match[1];
  return {
    opencast: entry,
    major: Number(major),
    version: `${major}.${minor}.${patch}`,
    snapshot: `${major}.${minor}.${nextPatch}-SNAPSHOT`,
    tag: `v${major}.${minor}.${patch}`,
  };
});
const majors = targets.map((t) => t.major);
if (new Set(majors).size !== majors.length) {
  fail(
    `opencast-targets.json lists a major twice (${targetList.join(", ")}): one entry per major.`,
  );
}
if (majors.some((major, i) => i > 0 && major < majors[i - 1])) {
  fail(
    `opencast-targets.json must list the targets oldest major first (${targetList.join(", ")}).`,
  );
}
const newestMajor = majors[majors.length - 1];
if (newestMajor !== Number(devMajor)) {
  fail(
    `VERSION's major (${devMajor}) must be the newest Opencast target's major (${newestMajor}). ` +
      `When adding a major, set VERSION to ${newestMajor}.${minor}.${patch} in the same change.`,
  );
}

if (mode === "targets") {
  console.log(JSON.stringify(targets));
  process.exit(0);
}

// --- what to stamp -----------------------------------------------------------
let targetVersion;
let pin;
if (mode === "release" || mode === "snapshot") {
  const target = targets.find((t) => t.opencast === requestedTarget);
  if (!target)
    fail(`${requestedTarget} is not in opencast-targets.json (${targetList.join(", ")}).`);
  targetVersion = mode === "release" ? target.version : target.snapshot;
  pin = target.opencast;
} else {
  targetVersion = `${devMajor}.${minor}.${nextPatch}-SNAPSHOT`;
  pin = `${devMajor}-SNAPSHOT`;
}
const templatePin = `${devMajor}-SNAPSHOT`;

// --- current state -----------------------------------------------------------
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
// management-ui is never touched. `20-SNAPSHOT` development pins and `20.5`
// release pins are both recognised, so the script converts in every direction.
const pinValue = String.raw`\d+(?:\.\d+)?(?:-SNAPSHOT)?`;
const parentRe = new RegExp(
  String.raw`(<parent>(?:(?!</parent>)[\s\S])*?<artifactId>base</artifactId>(?:(?!</parent>)[\s\S])*?<version>)${pinValue}(</version>)`,
);
const propertyRe = new RegExp(
  String.raw`(<opencast\.version>)${pinValue}(</opencast\.version>)`,
  "g",
);

const changes = [];
for (const file of [...poms, templatePom]) {
  const before = read(file);
  let after = before
    .replace(parentRe, `$1${file === templatePom ? templatePin : pin}$2`)
    .replace(propertyRe, `$1${file === templatePom ? templatePin : pin}$2`);
  if (file !== templatePom) after = after.replace(needle, `<version>${targetVersion}</version>`);
  if (after !== before) changes.push({ file, after });
}

const summary = `project version ${targetVersion}, Opencast pins ${pin} (template ${templatePin})`;

if (mode === "check") {
  if (changes.length === 0) {
    console.log(`update-maven-versions: poms are in development state: ${summary}.`);
    process.exit(0);
  }
  fail(
    `poms are not in development state (expected ${summary}; found project version ${currentVersion}). ` +
      `Run \`pnpm poms:derive\` and commit the result. Files that would change:\n  ${changes.map((c) => c.file).join("\n  ")}`,
  );
}

for (const { file, after } of changes) writeFileSync(new URL(file, repoRoot), after);
console.log(
  changes.length === 0
    ? `update-maven-versions: nothing to do — already ${summary}.`
    : `update-maven-versions: ${summary} — ${changes.length} file(s) updated.`,
);
