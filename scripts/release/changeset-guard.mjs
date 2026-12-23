// Guards of the release workflow that read the line's git history (release.yml,
// right after the line check, on every push to a release line).
//
// All three look at the line's own mainline (first-parent history) since its
// last product tag - not at the push alone, so a run that failed is not waved
// through by the next, unrelated push:
//
//   lost      A pending changeset was deleted, last, by a merge that brought ANOTHER
//             line's Version commit along (the forward merge of a released older
//             line before this line's Version PR, or a develop sync after a newer
//             line was released). Its change would ship here without a release or
//             a changelog entry. A changeset deleted by hand or by a revert is
//             not lost; neither is an empty or a `line-only` one.
//   unreached (older lines, release leg) A changeset this line's Version PR
//             consumed never reached a newer line: releasing now would carry its
//             deletion upward.
//   bumped    (newest line, release leg) A published package changed its version
//             and this line's changelog got no new section: npm would publish it
//             with no product release. Not checked while changesets are pending:
//             nothing is published then, and the Version PR is the way out.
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
 * The commit the line's history is read from: its last release. A line that has
 * none yet (a new major) is read from the commit that gave it its own VERSION -
 * before that its history is develop's, where the closing merges delete
 * changesets as a matter of course. Null when neither exists.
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
  // Newest first along the mainline: the oldest commit of the unbroken run of
  // commits whose VERSION is of this major.
  let start = null;
  for (const commit of lines(run(cwd, ["log", "--first-parent", "--format=%H", "--", "VERSION"]))) {
    const version = tryRun(cwd, ["show", `${commit}:VERSION`]);
    if (version === null || Number(version.trim().split(".")[0]) !== Number(major)) break;
    start = commit;
  }
  return start;
}

/** The product changelogs a Version PR commit writes (none for a merge or any other commit). */
function versionChangelogs(cwd, commit) {
  if (lines(run(cwd, ["rev-list", "--parents", "-n", "1", commit]))[0].split(" ").length > 2)
    return [];
  return lines(run(cwd, ["show", "--no-renames", "--name-only", "--format=", commit])).filter((f) =>
    /^CHANGELOG-\d+\.md$/.test(f),
  );
}

/**
 * Changesets deleted on the line's mainline since `base`, sorted into
 * `consumed` (by this line's Version PR) and `lost` (see the header). Only the
 * LAST deletion of a file decides: one that was lost, restored and then consumed
 * by the Version PR is consumed.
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
  const seen = new Set(); // the log is newest first
  let commit = null;
  for (const line of lines(log)) {
    if (line.startsWith("@")) {
      commit = line.slice(1);
      continue;
    }
    const file = line;
    if (!isChangeset(file) || seen.has(file)) continue;
    seen.add(file);
    if (tryRun(cwd, ["cat-file", "-e", `HEAD:${file}`]) !== null) continue; // back on the branch
    const content = tryRun(cwd, ["show", `${commit}^1:${file}`]);
    if (content === null) continue;
    if (parseChangeset(content).releases.length === 0 || /\bline-only\b/i.test(content)) continue;

    // Who deleted it: the mainline commit itself, or - for a merge - the
    // commits it brought in. What they are decides: this line's Version PR
    // (writes CHANGELOG-<major>.md), another line's, or neither (a revert, a
    // removal by hand).
    const isMerge =
      lines(run(cwd, ["rev-list", "--parents", "-n", "1", commit]))[0].split(" ").length > 2;
    const deleters = isMerge
      ? lines(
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
        )
      : [commit];
    const changelogs = deleters.flatMap((d) => versionChangelogs(cwd, d));
    if (changelogs.includes(ownChangelog(major))) consumed.push({ file, commit });
    else if (changelogs.length > 0) lost.push({ file, commit });
  }
  return { consumed, lost };
}

/**
 * Of the consumed changesets, those that never were pending on `ref`: neither
 * there now nor ever added on its mainline. "Somewhere in its history" is not
 * enough - a forward merge of the already released line brings the file along
 * added and deleted, which is exactly the case to catch.
 */
export function unreached(cwd, consumed, ref) {
  return consumed.filter(
    ({ file }) =>
      tryRun(cwd, ["cat-file", "-e", `${ref}:${file}`]) === null &&
      !run(cwd, [
        "log",
        "-1",
        "--first-parent",
        "-m",
        "--no-renames",
        "--diff-filter=A",
        "--format=%H",
        ref,
        "--",
        file,
      ]).trim(),
  );
}

/** Published packages whose version differs from `base`, when this line's changelog does not. */
export function bumpedWithoutRelease(cwd, major, base) {
  // "Released" means a new section in this line's changelog, not any edit of it.
  const changelog = tryRun(cwd, ["diff", "-U0", base, "HEAD", "--", ownChangelog(major)]) ?? "";
  if (/^\+## \d+\.\d+\.\d+/m.test(changelog)) return [];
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
    console.log(`${branch} has no release and no VERSION of its own yet — nothing to check.`);
    process.exit(0);
  }
  console.log(`Reading ${branch} since ${base.slice(0, 9)} (its last release, or its start).`);
  const { consumed, lost } = deletedChangesets(cwd, major, base);
  const errors = [];

  if (lost.length > 0) {
    errors.push(
      `Pending changesets were removed from ${branch} without being released here: ` +
        `${lost.map((l) => `${l.file} (by ${l.commit.slice(0, 9)})`).join(", ")}. ` +
        `A merge brought another line's Version commit along before this line's own Version PR. ` +
        `Through a pull request, restore from <that commit>^1 the named files AND what the merge changed in the package.json and CHANGELOG.md files of the packages ` +
        `(otherwise their versions move twice), then merge this line's Version PR. ` +
        `See docs/contribute/release.md -> Bugfixes across multiple release lines.`,
    );
  }

  if (newest && !pending) {
    const bumped = bumpedWithoutRelease(cwd, major, base);
    if (bumped.length > 0) {
      errors.push(
        `Published packages changed their version since the last release of ${branch}, but ${ownChangelog(major)} did not: ` +
          `${bumped.join(", ")}. A merge brought another line's version bumps along; publishing them now would put them on npm with no product release. ` +
          `Either add a changeset for the change behind the bumps on ${branch} and release it through the Version PR, ` +
          `or set the versions back to those of the last release if the change is not meant for this line.`,
      );
    }
  } else if (!newest && !pending && consumed.length > 0) {
    const heads = lines(run(cwd, ["ls-remote", "--heads", "origin", "r/*"]))
      .map((l) => l.split("refs/heads/")[1])
      .filter((b) => /^r\/\d+\.x$/.test(b ?? "") && Number(b.slice(2, -2)) > Number(major));
    for (const line of heads) {
      run(cwd, ["fetch", "--quiet", "origin", `+refs/heads/${line}:refs/remotes/origin/${line}`]);
      const missing = unreached(cwd, consumed, `origin/${line}`);
      if (missing.length > 0) {
        errors.push(
          `${missing.map((m) => m.file).join(", ")} never was pending on ${line}. Releasing ${branch} now would carry the deletion upward and ship the change there without a version bump. ` +
            `Bring the change to ${line} together with its changeset through a pull request - cherry-pick it, or add only the changeset file if the code is there already ` +
            `(a forward merge of ${branch} no longer carries the file: it is deleted here) - then re-run.`,
        );
      }
    }
  }

  for (const error of errors) console.error(`::error::${error}`);
  if (errors.length > 0) process.exit(1);
  const also = pending
    ? " (changesets are pending: the release-leg checks are skipped)"
    : newest
      ? ", no unreleased version bumps"
      : ", all were pending on the newer line(s)";
  console.log(`${consumed.length} changeset(s) consumed since the last release; none lost${also}.`);
}
