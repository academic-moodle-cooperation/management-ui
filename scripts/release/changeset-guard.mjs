// Guards of the release workflow that read the line's git history (release.yml,
// right after the line check, on every push to a release line).
//
// All three look at the line's own mainline (first-parent history) since its
// last product tag - not at the push alone, so a run that failed is not waved
// through by the next, unrelated push:
//
//   lost      A pending changeset was deleted by a merge that brought ANOTHER
//             line's Version commit along (the forward merge of a released older
//             line before this line's Version PR, or a develop sync after a newer
//             line was released). Its change would ship here without a release or
//             a changelog entry. A changeset deleted by hand or by a revert is
//             not lost; neither is an empty or a `line-only` one.
//   unreached (older lines, release leg) A changeset this line's Version PR
//             consumed never reached a newer line: releasing now would carry its
//             deletion upward.
//   bumped    (newest line) A published package changed its version without a
//             change to this line's changelog: npm would publish it with no
//             product release.
//
// Env: MAJOR, NEWEST (true|false), PENDING (true|false). Exit 1 names what to do.

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { parseChangeset } from "./lib.mjs";

const run = (cwd, args) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const tryRun = (cwd, args) => {
  try {
    return run(cwd, args);
  } catch {
    return null;
  }
};
const lines = (text) => (text ?? "").split("\n").filter(Boolean);
const isChangeset = (file) => /^\.changeset\/[^/]+\.md$/.test(file) && !/README\.md$/.test(file);
const ownChangelog = (major) => `CHANGELOG-${major}.md`;

/**
 * The commit the line's history is read from: its last release. Null for a line
 * that has none yet (a new major): its history is develop's until then, where
 * the closing merges delete changesets as a matter of course.
 */
export function baseOf(cwd, major) {
  for (const tag of lines(run(cwd, ["tag", "-l", `v${major}.*`, "--sort=-v:refname"]))) {
    if (!/^v\d+\.\d+\.\d+$/.test(tag)) continue;
    // A product tag is a child of the branch tip it was built from (old-scheme
    // tags sit on the branch itself).
    for (const rev of [tag, `${tag}^`]) {
      if (tryRun(cwd, ["merge-base", "--is-ancestor", rev, "HEAD"]) !== null) {
        return run(cwd, ["rev-parse", rev]).trim();
      }
    }
  }
  return null;
}

/** A commit made by a Version PR of any line: not a merge, and it writes a product changelog. */
function isVersionCommit(cwd, commit) {
  if (lines(run(cwd, ["rev-list", "--parents", "-n", "1", commit]))[0].split(" ").length > 2)
    return false;
  return lines(run(cwd, ["show", "--no-renames", "--name-only", "--format=", commit])).some((f) =>
    /^CHANGELOG-\d+\.md$/.test(f),
  );
}

/**
 * Changesets deleted on the line's mainline since `base`, sorted into
 * `consumed` (by this line's Version PR) and `lost` (see the header).
 */
export function deletedChangesets(cwd, major, base) {
  const log = run(cwd, [
    "log",
    "--first-parent",
    "-m",
    "--no-renames",
    "--diff-filter=D",
    "--name-only",
    "--format=@%H",
    `${base}..HEAD`,
    "--",
    ".changeset",
  ]);
  const consumed = [];
  const lost = [];
  let commit = null;
  for (const line of lines(log)) {
    if (line.startsWith("@")) {
      commit = line.slice(1);
      continue;
    }
    const file = line;
    if (!isChangeset(file)) continue;
    if (tryRun(cwd, ["cat-file", "-e", `HEAD:${file}`]) !== null) continue; // back on the branch
    const content = tryRun(cwd, ["show", `${commit}^1:${file}`]);
    if (content === null) continue;
    if (parseChangeset(content).releases.length === 0 || /line-only/i.test(content)) continue;

    const own = tryRun(cwd, ["diff", "--quiet", `${commit}^1`, commit, "--", ownChangelog(major)]);
    if (own === null) {
      consumed.push({ file, commit });
      continue;
    }
    const deleters = lines(
      run(cwd, [
        "log",
        "--full-history",
        "-m",
        "--no-renames",
        "--diff-filter=D",
        "--format=%H",
        `${commit}^1..${commit}`,
        "--",
        file,
      ]),
    );
    if (deleters.some((d) => isVersionCommit(cwd, d))) lost.push({ file, commit });
  }
  return { consumed, lost };
}

/** Of the consumed changesets, those that are neither on `ref` nor anywhere in its history. */
export function unreached(cwd, consumed, ref) {
  return consumed.filter(
    ({ file }) =>
      tryRun(cwd, ["cat-file", "-e", `${ref}:${file}`]) === null &&
      !run(cwd, ["rev-list", "-1", "--full-history", ref, "--", file]).trim(),
  );
}

/** Published packages whose version differs from `base`, when this line's changelog does not. */
export function bumpedWithoutRelease(cwd, major, base) {
  if (tryRun(cwd, ["diff", "--quiet", base, "HEAD", "--", ownChangelog(major)]) === null) return [];
  const bumped = [];
  for (const file of lines(run(cwd, ["ls-files", "package.json", "**/package.json"]))) {
    const now = JSON.parse(run(cwd, ["show", `HEAD:${file}`]));
    const beforeText = tryRun(cwd, ["show", `${base}:${file}`]);
    if (!beforeText || now.private === true || !now.name || !now.version) continue;
    const before = JSON.parse(beforeText);
    if (before.version && before.version !== now.version)
      bumped.push(`${now.name} ${before.version} → ${now.version}`);
  }
  return bumped;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cwd = fileURLToPath(new URL("../..", import.meta.url));
  const major = process.env.MAJOR;
  const newest = process.env.NEWEST === "true";
  const pending = process.env.PENDING === "true";
  if (!/^\d+$/.test(major ?? "")) throw new Error("MAJOR is not set");
  const branch = `r/${major}.x`;

  const base = baseOf(cwd, major);
  if (!base) {
    console.log(
      `${branch} has no release yet — its history cannot be checked before the first one.`,
    );
    process.exit(0);
  }
  console.log(`Reading ${branch} since ${base.slice(0, 9)} (its last release).`);
  const { consumed, lost } = deletedChangesets(cwd, major, base);
  const errors = [];

  if (lost.length > 0) {
    errors.push(
      `Pending changesets were removed from ${branch} without being released here: ` +
        `${lost.map((l) => `${l.file} (by ${l.commit.slice(0, 9)})`).join(", ")}. ` +
        `A merge brought another line's Version commit along before this line's own Version PR. ` +
        `Restore each file through a pull request (git checkout <that commit>^1 -- <file>), then merge this line's Version PR. ` +
        `See docs/contribute/release.md -> Bugfixes across multiple release lines.`,
    );
  }

  if (newest) {
    const bumped = bumpedWithoutRelease(cwd, major, base);
    if (bumped.length > 0) {
      errors.push(
        `Published packages changed their version since the last release of ${branch}, but ${ownChangelog(major)} did not: ` +
          `${bumped.join(", ")}. A merge brought another line's version bumps along; publishing them now would put them on npm with no product release. ` +
          `Add a changeset for the change behind each bump on ${branch} and release it through the Version PR.`,
      );
    }
  } else if (!pending && consumed.length > 0) {
    const heads = lines(run(cwd, ["ls-remote", "--heads", "origin", "r/*"]))
      .map((l) => l.split("refs/heads/")[1])
      .filter((b) => /^r\/\d+\.x$/.test(b ?? "") && Number(b.slice(2, -2)) > Number(major));
    for (const line of heads) {
      run(cwd, ["fetch", "--quiet", "origin", `+refs/heads/${line}:refs/remotes/origin/${line}`]);
      const missing = unreached(cwd, consumed, `origin/${line}`);
      if (missing.length > 0) {
        errors.push(
          `${missing.map((m) => m.file).join(", ")} never reached ${line}. Releasing ${branch} now would carry the deletion upward and ship the change there without a version bump. ` +
            `Add the file(s) to ${line} through a pull request (a forward merge no longer carries them: they are deleted here), then re-run.`,
        );
      }
    }
  }

  for (const error of errors) console.error(`::error::${error}`);
  if (errors.length > 0) process.exit(1);
  console.log(
    `${consumed.length} changeset(s) consumed since the last release; none lost${newest ? ", no unreleased version bumps" : pending ? "" : ", all reached the newer line(s)"}.`,
  );
}
