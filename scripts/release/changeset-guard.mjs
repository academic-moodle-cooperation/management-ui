// Guards of the release workflow that read the line's git history (release.yml,
// right after the line check, on every push to a release line).
//
// They look at the line's own mainline (first-parent history) since its last
// product tag - not at the push alone, so a run that failed is not waved through
// by the next, unrelated push:
//
//   lost       A pending changeset was deleted, last, by a merge that brought ANOTHER
//              line's Version commit along (the forward merge of a released older
//              line before this line's Version PR, or a develop sync after a newer
//              line was released), or by the resolution of a merge itself. Its
//              change would ship here without a release or a changelog entry. A
//              changeset deleted by hand or by a revert in a commit of its own is
//              not lost; neither is an empty or a `line-only:` one.
//   unreached  (older lines, release leg) A changeset this line's Version PR
//              consumed never reached a newer line: releasing now would carry its
//              deletion upward.
//   downgraded (newest line, always) A published package has a lower version than
//              at the last release: the next publish would be skipped silently.
//   bumped     (newest line, release leg) A published package changed its version
//              and no new section of this line's changelog names it: npm would
//              publish it with no product release. Not checked while changesets
//              are pending: nothing is published then, and the Version PR is the
//              way out.
//   elsewhere  (older lines, release leg, warning only) Changesets another line's
//              Version PR consumed arrived here without ever being pending here.
//              Right for a fix of the newer line only; wrong when the newer line
//              was released before this one got the change.
//
// Env: MAJOR, NEWEST (true|false), PENDING (true|false). Exit 1 names what to do.

import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { parseChangeset } from "./lib.mjs";

const run = (cwd, args) =>
  execFileSync("git", ["-c", "core.quotePath=false", ...args], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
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
  // Newest first along the mainline: the OLDEST commit that set VERSION to this
  // major. Not the start of the latest unbroken run - a merge that took another
  // line's VERSION and its repair would move the start past that very merge.
  let start = null;
  for (const commit of lines(run(cwd, ["log", "--first-parent", "--format=%H", "--", "VERSION"]))) {
    const version = tryRun(cwd, ["show", `${commit}:VERSION`]);
    if (version !== null && Number(version.trim().split(".")[0]) === Number(major)) start = commit;
  }
  return start;
}

const isMergeCommit = (cwd, commit) =>
  lines(run(cwd, ["rev-list", "--parents", "-n", "1", commit]))[0].split(" ").length > 2;
/** Marks a changeset that is meant for one line only: a line of its text starting with `line-only:`. */
const isLineOnly = (content) => /^line-only:/im.test(content);
const releasesNothing = (content) => parseChangeset(content).releases.length === 0;

/** The product changelogs a Version PR commit writes (none for a merge or any other commit). */
function versionChangelogs(cwd, commit) {
  if (isMergeCommit(cwd, commit)) return [];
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
    if (releasesNothing(content) || isLineOnly(content)) continue;

    // Who deleted it: the mainline commit itself, or - for a merge - the
    // commits it brought in. What they are decides: this line's Version PR
    // (writes CHANGELOG-<major>.md), another line's, or neither (a revert, a
    // removal by hand).
    const isMerge = isMergeCommit(cwd, commit);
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
    // No commit of its own removed it: the merge resolution dropped it.
    else if (isMerge && deleters.every((d) => isMergeCommit(cwd, d))) lost.push({ file, commit });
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

/** Published packages with their version now and at `base`. */
function packageVersions(cwd, base) {
  const out = [];
  for (const file of lines(run(cwd, ["ls-files", "package.json", "**/package.json"]))) {
    const now = JSON.parse(run(cwd, ["show", `HEAD:${file}`]));
    const beforeText = tryRun(cwd, ["show", `${base}:${file}`]);
    if (!beforeText || now.private === true || !now.name || !now.version) continue;
    const before = JSON.parse(beforeText);
    if (before.version) out.push({ name: now.name, before: before.version, now: now.version });
  }
  return out;
}

const numbers = (version) => version.split(/[-+]/)[0].split(".").map(Number);
const isLower = (a, b) => {
  const [x, y] = [numbers(a), numbers(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
  return false;
};

/** Published packages whose version is lower than at `base`. */
export function downgraded(cwd, base) {
  return packageVersions(cwd, base)
    .filter((p) => isLower(p.now, p.before))
    .map((p) => `${p.name} ${p.before} → ${p.now}`);
}

/**
 * Published packages whose version differs from `base` and that no new section
 * of this line's changelog names. "Released" means a section that lists the
 * package, not any edit of the file: the section of an Opencast-minor release
 * must not cover bumps a merge brought along.
 */
export function bumpedWithoutRelease(cwd, major, base) {
  const diff = tryRun(cwd, ["diff", "-U0", base, "HEAD", "--", ownChangelog(major)]) ?? "";
  const added = lines(diff)
    .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
    .join("\n");
  const released = /^\+## \d+\.\d+\.\d+/m.test(added);
  return packageVersions(cwd, base)
    .filter((p) => p.before !== p.now && !(released && added.includes(`\`${p.name}\``)))
    .map((p) => `${p.name} ${p.before} → ${p.now}`);
}

/**
 * Changesets another line's Version commit consumed since `base` that never
 * were pending on this line's mainline.
 */
export function consumedElsewhere(cwd, major, base) {
  const log = run(cwd, [
    "log",
    "--full-history", // the files never were on this line: default simplification prunes that side
    "--no-merges",
    "--no-renames",
    "--diff-filter=D",
    "--name-only",
    "--format=@%H",
    `${base}..HEAD`,
    "--",
    ".changeset",
  ]);
  const out = new Set();
  let foreign = false;
  let commit = null;
  for (const line of lines(log)) {
    if (line.startsWith("@")) {
      commit = line.slice(1);
      const changelogs = versionChangelogs(cwd, commit);
      foreign = changelogs.length > 0 && !changelogs.includes(ownChangelog(major));
      continue;
    }
    if (!foreign || !isChangeset(line)) continue;
    const content = tryRun(cwd, ["show", `${commit}^:${line}`]);
    if (content === null || releasesNothing(content) || isLineOnly(content)) continue;
    const wasHere = run(cwd, [
      "log",
      "-1",
      "--first-parent",
      "-m",
      "--no-renames",
      "--diff-filter=A",
      "--format=%H",
      "HEAD",
      "--",
      line,
    ]).trim();
    if (!wasHere) out.add(line);
  }
  return [...out].sort();
}

const flag = (name, value) => {
  if (value !== "true" && value !== "false") throw new Error(`${name} must be true or false`);
  return value === "true";
};

/**
 * Everything the workflow step checks. `remote` is where the newer lines are
 * read from. Returns the errors (the step fails on any), warnings and a summary.
 */
export function check(cwd, { major, newest, pending, remote = "origin" }) {
  if (!/^\d+$/.test(String(major ?? ""))) throw new Error("MAJOR is not set");
  if (typeof newest !== "boolean" || typeof pending !== "boolean")
    throw new Error("NEWEST and PENDING must be booleans");
  const branch = `r/${major}.x`;
  const errors = [];
  const warnings = [];
  const found = { lost: [], unreached: [], downgraded: [], bumped: [], elsewhere: [] };

  const base = baseOf(cwd, major);
  if (!base) {
    return {
      errors,
      warnings,
      found,
      summary: `${branch} has no release and no VERSION of its own yet — nothing to check.`,
    };
  }
  const { consumed, lost } = deletedChangesets(cwd, major, base);

  found.lost = lost.map((l) => l.file);
  if (lost.length > 0) {
    const how = newest
      ? `restore the named files from <that commit>^1. To keep the package versions from moving twice, you may also set back - from the same commit - the \`version\` fields and the CHANGELOG.md entries of the packages the merge bumped (nothing else in their package.json). `
      : `restore the named files from <that commit>^1 under the same names, with their front matter changed to name only "@oc-mui/product" - the packages were released by the newer line already; do NOT set package versions back on this line, a later forward merge would carry the lower versions upward. Merge this line's Version PR before the next forward merge. `;
    errors.push(
      `Pending changesets were removed from ${branch} without being released here: ` +
        `${lost.map((l) => `${l.file} (by ${l.commit.slice(0, 9)})`).join(", ")}. ` +
        `A merge brought another line's Version commit along before this line's own Version PR, or its resolution dropped the files. ` +
        `Through a pull request, ${how}` +
        `Then merge this line's Version PR. To drop a changeset on purpose, restore it with an empty front matter. ` +
        `See docs/contribute/release.md -> Bugfixes across multiple release lines.`,
    );
  }

  if (newest) {
    const down = downgraded(cwd, base);
    found.downgraded = down;
    if (down.length > 0) {
      errors.push(
        `Published packages have a lower version on ${branch} than at its last release: ${down.join(", ")}. ` +
          `A merge from an older line carried lower versions upward; the next publish would be skipped silently because npm has these versions already. ` +
          `Through a pull request, restore the \`version\` fields and the CHANGELOG.md files of these packages from ${base.slice(0, 9)} (or from this line's latest state before that merge). Adding a changeset does not repair this.`,
      );
    }
  }

  if (newest && !pending) {
    const down = new Set(downgraded(cwd, base));
    const bumped = bumpedWithoutRelease(cwd, major, base).filter((b) => !down.has(b));
    found.bumped = bumped;
    if (bumped.length > 0) {
      errors.push(
        `Published packages changed their version since the last release of ${branch}, but no new section of ${ownChangelog(major)} names them: ` +
          `${bumped.join(", ")}. A merge brought another line's version bumps along; publishing them now would put them on npm with no product release. ` +
          `Either add a changeset for the change behind the bumps on ${branch} and release it through the Version PR, ` +
          `or set the versions back to those of the last release if the change is not meant for this line.`,
      );
    }
  } else if (!newest && !pending) {
    const heads = lines(run(cwd, ["ls-remote", "--heads", remote, "r/*"]))
      .map((l) => l.split("refs/heads/")[1])
      .filter((b) => /^r\/\d+\.x$/.test(b ?? "") && Number(b.slice(2, -2)) > Number(major));
    for (const line of consumed.length > 0 ? heads : []) {
      run(cwd, ["fetch", "--quiet", remote, `+refs/heads/${line}:refs/remotes/${remote}/${line}`]);
      const missing = unreached(cwd, consumed, `${remote}/${line}`);
      found.unreached.push(...missing.map((m) => m.file));
      if (missing.length > 0) {
        errors.push(
          `${missing.map((m) => m.file).join(", ")} never was pending on ${line}. Releasing ${branch} now would carry the deletion upward and ship the change there without a version bump. ` +
            `Bring the change to ${line} together with its changeset through a pull request - cherry-pick it, or add only the changeset file if the code is there already ` +
            `(a forward merge of ${branch} no longer carries the file: it is deleted here) - then re-run.`,
        );
      }
    }
    const elsewhere = consumedElsewhere(cwd, major, base);
    found.elsewhere = elsewhere;
    if (elsewhere.length > 0) {
      warnings.push(
        `${elsewhere.length} changeset(s) were released by another line and never were pending on ${branch}: ${elsewhere.join(", ")}. ` +
          `Fine for fixes of the newer line only. If ${branch} was meant to release these changes too, its changelog will not list them: ` +
          `add a changeset naming "@oc-mui/product" that describes them before releasing.`,
      );
    }
  }

  const also = pending
    ? " (changesets are pending: the release-leg checks are skipped)"
    : newest
      ? ", no unreleased version bumps"
      : ", all were pending on the newer line(s)";
  return {
    errors,
    warnings,
    found,
    summary: `Read ${branch} since ${base.slice(0, 9)} (its last release, or its start): ${consumed.length} changeset(s) consumed; none lost${also}.`,
  };
}

const invoked = () => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};

if (invoked()) {
  const cwd = fileURLToPath(new URL("../..", import.meta.url));
  const { errors, warnings, summary } = check(cwd, {
    major: process.env.MAJOR,
    newest: flag("NEWEST", process.env.NEWEST),
    pending: flag("PENDING", process.env.PENDING),
  });
  for (const warning of warnings) console.log(`::warning::${warning}`);
  for (const error of errors) console.error(`::error::${error}`);
  if (errors.length > 0) process.exit(1);
  console.log(summary);
}
