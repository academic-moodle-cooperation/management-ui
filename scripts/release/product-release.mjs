// The product side of `pnpm changeset:version` (the Version Packages PR), and
// the release notes of a product release.
//
//   pending   Print `true` when a changeset that releases something is waiting
//             (release.yml: is this push the Version PR leg or the release leg?).
//   drop-empty  Delete the changesets that release nothing (release.yml, on the
//             release leg, in the runner only: with one left the changesets
//             action neither opens a Version PR nor publishes).
//   collect   Run BEFORE `changeset version`: remembers the pending changesets,
//             which `changeset version` deletes.
//   apply     Run AFTER it: bumps VERSION (the release counter only), stamps the
//             private @oc-mui/product package with it and writes the release
//             section into CHANGELOG-<major>.md (and, for the changesets action,
//             into backend/CHANGELOG.md).
//   notes     Print the release section of VERSION (the GitHub Release body).
//   title     Print the GitHub Release title of VERSION.
//
// Why a product changelog next to the per-package ones: the npm packages are
// semver'd one by one, but admins install JARs with one product version. The
// section lists everything a release contains - backend and shell notes
// (changesets naming @oc-mui/product), every package bump, and, called out on
// top, anything that breaks plugins.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  PRODUCT_PACKAGE,
  changelogFile,
  extractSection,
  hasReleasingChangeset,
  markSuperseded,
  nextProductVersion,
  parseChangeset,
  parseVersion,
  releaseTitle,
  renderSection,
  sectionListsChanges,
  upsertSection,
} from "./lib.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const at = (p) => join(root, p);
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const tryGit = (...args) => {
  try {
    return git(...args);
  } catch {
    return null;
  }
};
const fail = (message) => {
  console.error(`product-release: ${message}`);
  process.exit(1);
};

// Outside the working tree: the changesets action commits everything it finds there.
const stash = join(
  tmpdir(),
  `oc-mui-product-release-${Buffer.from(root).toString("hex").slice(-24)}.json`,
);

const readVersion = () => readFileSync(at("VERSION"), "utf8").trim();
const readPluginApi = (source) =>
  /PLUGIN_API_VERSION\s*=\s*"([^"]+)"/.exec(source ?? "")?.[1] ?? "unknown";
const API_FILE = "packages/plugin-system/src/apiVersion.ts";

function tagExists(version) {
  const tag = `refs/tags/v${version}`;
  if (tryGit("rev-parse", "-q", "--verify", tag) !== null) return true;
  // A shallow or tag-less checkout: ask the remote. No remote (a local dry run)
  // counts as "not tagged".
  return Boolean(tryGit("ls-remote", "--tags", "origin", tag));
}

function pendingChangesets() {
  const dir = at(".changeset");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md") && f !== "README.md")
    .sort()
    .map((f) => ({ file: f, ...parseChangeset(readFileSync(join(dir, f), "utf8")) }));
}

function collect() {
  const changesets = pendingChangesets();
  writeFileSync(stash, JSON.stringify({ head: git("rev-parse", "HEAD"), changesets }));
  console.log(`product-release: ${changesets.length} pending changeset(s) recorded.`);
}

/** Version changes `changeset version` just made, against HEAD. */
function packageChanges() {
  const files = git("diff", "--name-only", "HEAD", "--", "*package.json")
    .split("\n")
    .filter(Boolean);
  const changes = [];
  for (const file of files) {
    const beforeText = tryGit("show", `HEAD:${file}`);
    if (!beforeText || !existsSync(at(file))) continue;
    const before = JSON.parse(beforeText);
    const after = JSON.parse(readFileSync(at(file), "utf8"));
    if (!after.name || !before.version || !after.version || before.version === after.version)
      continue;
    changes.push({
      name: after.name,
      before: before.version,
      after: after.version,
      private: after.private === true,
    });
  }
  return changes.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * MAJOR.MINOR of the newest released tag of this major, or undefined. Tags from
 * before the Opencast-aligned scheme do not count: their minor was not an
 * Opencast version. They are told apart by their pom, which pins a SNAPSHOT
 * parent (a release commit of this scheme pins MAJOR.MINOR).
 */
function previousOpencast(major) {
  const tags = (tryGit("tag", "-l", `v${major}.*`, "--sort=-v:refname") ?? "")
    .split("\n")
    .filter(Boolean);
  const m = /^v(\d+\.\d+)\.\d+$/.exec(tags[0] ?? "");
  if (!m) return undefined;
  const pom = tryGit("show", `${tags[0]}:pom.xml`) ?? "";
  const pin = /<parent>[\s\S]*?<version>([^<]+)<\/version>[\s\S]*?<\/parent>/.exec(pom)?.[1];
  return pin === m[1] ? m[1] : undefined;
}

function apply() {
  let recorded = { changesets: [] };
  if (existsSync(stash)) {
    const data = JSON.parse(readFileSync(stash, "utf8"));
    rmSync(stash);
    if (data.head === git("rev-parse", "HEAD")) recorded = data;
  }

  const packages = packageChanges();
  const current = readVersion();
  const file = changelogFile(current);
  const atHead = tryGit("show", `HEAD:${file}`) ?? "";
  const next = nextProductVersion(current, {
    tagExists: tagExists(current),
    hasChanges: packages.length > 0,
    recorded: sectionListsChanges(extractSection(atHead, current)),
  });

  // The product package carries VERSION, whatever bump its changesets asked for:
  // their type only marks a note as breaking.
  const productManifest = at("backend/package.json");
  const manifest = JSON.parse(readFileSync(productManifest, "utf8"));
  if (manifest.name !== PRODUCT_PACKAGE) fail(`backend/package.json is not ${PRODUCT_PACKAGE}`);
  manifest.version = next.version;
  writeFileSync(productManifest, `${JSON.stringify(manifest, null, 2)}\n`);

  let changelog = existsSync(at(file)) ? readFileSync(at(file), "utf8") : "";
  if (next.release && !next.keepSection) {
    writeFileSync(at("VERSION"), `${next.version}\n`);
    const pluginApi = {
      before: readPluginApi(tryGit("show", `HEAD:${API_FILE}`)),
      after: readPluginApi(readFileSync(at(API_FILE), "utf8")),
    };
    const section = renderSection({
      version: next.version,
      pluginApi,
      changesets: recorded.changesets,
      packages,
      previousOpencast: previousOpencast(parseVersion(next.version).major),
      supersedes: next.supersedes,
      carried: next.supersedes ? extractSection(atHead, next.supersedes) : undefined,
    });
    if (next.supersedes) changelog = markSuperseded(changelog, next.supersedes, next.version);
    changelog = upsertSection(changelog, next.version, section);
    writeFileSync(at(file), changelog);
  }
  writeProductChangelog(file, next.version, extractSection(changelog, next.version));

  console.log(
    next.release
      ? `product-release: VERSION ${current} -> ${next.version}; ${file} ${next.keepSection ? "kept" : "updated"} (${recorded.changesets.length} changeset(s), ${packages.length} package bump(s)).`
      : `product-release: nothing to release — VERSION stays ${current}.`,
  );
}

/**
 * backend/CHANGELOG.md, the product package's own changelog. `changeset version`
 * writes an entry under the version IT computed; the real one is VERSION and the
 * real changelog is CHANGELOG-<major>.md. The file has to exist all the same: the
 * changesets action reads `<package>/CHANGELOG.md` of every package whose version
 * changed to build the Version PR description, and fails without it. So it is a
 * pointer plus the current section, rewritten on every run.
 */
function writeProductChangelog(file, version, body) {
  const lines = [
    `# ${PRODUCT_PACKAGE}`,
    "",
    `The changelog of the product is [${file}](../${file}). This file is rewritten by`,
    "`scripts/release/product-release.mjs` and only repeats the newest section, for the",
    "Version Packages pull request.",
    "",
  ];
  if (body) lines.push(`## ${version}`, "", body, "");
  writeFileSync(at("backend/CHANGELOG.md"), lines.join("\n"));
}

function section(version) {
  const file = at(changelogFile(version));
  return existsSync(file) ? extractSection(readFileSync(file, "utf8"), version) : null;
}

const [command, argument] = process.argv.slice(2);
const ignoreList = () =>
  JSON.parse(readFileSync(at(".changeset/config.json"), "utf8")).ignore ?? [];

if (command === "pending")
  console.log(String(hasReleasingChangeset(pendingChangesets(), ignoreList())));
else if (command === "drop-empty") {
  const ignore = ignoreList();
  for (const c of pendingChangesets().filter((c) => !hasReleasingChangeset([c], ignore))) {
    rmSync(at(join(".changeset", c.file)));
    console.log(`product-release: set aside the empty changeset ${c.file} for this run.`);
  }
} else if (command === "collect") collect();
else if (command === "apply") apply();
else if (command === "notes" || command === "title") {
  const version = argument ?? readVersion();
  parseVersion(version);
  const body = section(version);
  if (command === "title") {
    console.log(releaseTitle(version, readPluginApi(readFileSync(at(API_FILE), "utf8")), body));
  } else {
    const { major, minor } = parseVersion(version);
    console.log(
      body ??
        `Built for Opencast ${major}.${minor}. No changelog section was recorded for this release.`,
    );
  }
} else
  fail(
    "usage: product-release.mjs pending | drop-empty | collect | apply | notes [version] | title [version]",
  );
