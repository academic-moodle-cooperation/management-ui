// Decide what the release leg has to do for VERSION, before anything is
// published - and, with --verify, prove afterwards that the upload is complete.
//
//   node scripts/release/plan.mjs            pre-flight (release.yml, before npm)
//   node scripts/release/plan.mjs --verify   after the deploy: every pom, JAR and
//                                            signature must be in the repository
//
// Options:
//   --repo <url>        repository to probe (default: the AMC releases repository;
//                       file:// URLs work, for the build smoke test)
//   --no-signatures     do not expect .asc files (unsigned test deploys)
//   --version <v>       probe this version instead of VERSION
//
// Reads GH_TOKEN and GITHUB_REPOSITORY to look up the tag's GitHub Release.
// Writes publish/tag/github_release to $GITHUB_OUTPUT. The decisions themselves
// are in lib.mjs (planRelease), where they are unit-tested.

import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  expectedArtifacts,
  newerTag,
  opencastArtifacts,
  parsePom,
  parseVersion,
  planRelease,
  publishedSource,
} from "./lib.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);

const repo = option("--repo", "https://mvn.academic-moodle-cooperation.org/releases").replace(
  /\/+$/,
  "",
);
const signatures = !flag("--no-signatures");
const version = option("--version", readFileSync(join(root, "VERSION"), "utf8").trim());
const { major, minor } = parseVersion(version);

async function status(path) {
  const url = `${repo}/${path}`;
  if (url.startsWith("file://")) return existsSync(fileURLToPath(url)) ? 200 : 404;
  let last = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { method: "HEAD", redirect: "follow" });
      last = response.status;
      if (last === 200 || last === 404) return last;
    } catch {
      last = 0;
    }
    await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
  }
  return last;
}

const modules = git("ls-files", "pom.xml", "**/pom.xml")
  .split("\n")
  .filter((p) => p && !p.includes("templates/"))
  .map((p) => parsePom(readFileSync(join(root, p), "utf8")));
const files = expectedArtifacts(modules, version, { signatures });
const artifacts = await Promise.all(
  files.map(async (path) => ({ path, status: await status(path) })),
);

if (flag("--verify")) {
  const missing = artifacts.filter((a) => a.status !== 200);
  if (missing.length > 0) {
    console.error(`::error::${version} is not complete in ${repo}; missing or unreadable:`);
    for (const a of missing) console.error(`  ${a.path} (HTTP ${a.status})`);
    process.exit(1);
  }
  console.log(`${version}: all ${artifacts.length} files are in ${repo}.`);
  process.exit(0);
}

const tag = `v${version}`;
const tagExists = Boolean(
  execFileSync("git", ["ls-remote", "--tags", "origin", `refs/tags/${tag}`], {
    cwd: root,
    encoding: "utf8",
  }).trim(),
);

let releaseExists = false;
if (tagExists) {
  const repository = process.env.GITHUB_REPOSITORY;
  const token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN;
  if (!repository)
    throw new Error("GITHUB_REPOSITORY is not set — cannot look up the GitHub Release.");
  const response = await fetch(`https://api.github.com/repos/${repository}/releases/tags/${tag}`, {
    headers: {
      Accept: "application/vnd.github+json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (response.status !== 200 && response.status !== 404) {
    throw new Error(`GitHub answered HTTP ${response.status} for the release of ${tag}.`);
  }
  releaseExists = response.status === 200;
}

const pin = `${major}.${minor}`;
const opencast = tagExists
  ? []
  : await Promise.all(
      opencastArtifacts(readFileSync(join(root, "pom.xml"), "utf8")).map(async (artifact) => ({
        artifact,
        status: await status(`org/opencastproject/${artifact}/${pin}/${artifact}-${pin}.pom`),
      })),
    );

// JARs out, tag missing: which commit were they built from?
let source;
if (!tagExists && artifacts.every((a) => a.status === 200)) {
  const rootPom = parsePom(readFileSync(join(root, "pom.xml"), "utf8"));
  const path = `${rootPom.groupId.replace(/\./g, "/")}/${rootPom.artifactId}/${version}/${rootPom.artifactId}-${version}.pom`;
  const url = `${repo}/${path}`;
  let xml = null;
  if (url.startsWith("file://")) xml = readFileSync(fileURLToPath(url), "utf8");
  else {
    const response = await fetch(url, { redirect: "follow" });
    if (response.ok) xml = await response.text();
  }
  source = { published: publishedSource(xml), head: git("rev-parse", "HEAD") };
}

const newer = tagExists
  ? null
  : newerTag(
      execFileSync("git", ["ls-remote", "--tags", "origin", `refs/tags/v${major}.*`], {
        cwd: root,
        encoding: "utf8",
      })
        .split("\n")
        .map((line) => line.split("refs/tags/")[1])
        .filter((name) => name && !name.endsWith("^{}")),
      version,
    );

const plan = planRelease({
  version,
  tagExists,
  releaseExists,
  artifacts,
  opencast,
  source,
  newer,
});
for (const error of plan.errors) console.error(`::error::${error}`);
if (plan.errors.length > 0) {
  console.error("Nothing was published. Fix the errors above and re-run.");
  process.exit(1);
}
console.log(plan.reason);
console.log(`publish=${plan.publish} tag=${plan.tag} github_release=${plan.githubRelease}`);
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `publish=${plan.publish}\ntag=${plan.tag}\ngithub_release=${plan.githubRelease}\nversion=${version}\nopencast=${pin}\n`,
  );
}
