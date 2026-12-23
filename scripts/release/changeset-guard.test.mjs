// The guards against whole release cycles, played in throwaway git repositories:
// two lines and develop, Version PRs, forward merges, releases.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { baseOf, bumpedWithoutRelease, deletedChangesets, unreached } from "./changeset-guard.mjs";

function world() {
  const dir = mkdtempSync(join(tmpdir(), "oc-mui-guard-"));
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: "t",
        GIT_AUTHOR_EMAIL: "t@example.invalid",
        GIT_COMMITTER_NAME: "t",
        GIT_COMMITTER_EMAIL: "t@example.invalid",
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_SYSTEM: "/dev/null",
      },
    }).trim();
  const write = (file, text) => {
    mkdirSync(join(dir, file, ".."), { recursive: true });
    writeFileSync(join(dir, file), text);
  };
  const read = (file) => readFileSync(join(dir, file), "utf8");
  const commit = (message) => {
    git("add", "-A");
    git("commit", "-q", "--allow-empty", "-m", message);
  };
  const w = {
    dir,
    git,
    write,
    read,
    commit,
    on: (branch) => git("checkout", "-q", branch),
    changeset: (name, body = `"@oc-mui/ui": patch`) => {
      write(`.changeset/${name}.md`, `---\n${body}\n---\n\n${name}\n`);
      commit(`changeset ${name}`);
    },
    /** Merge keeping the target's line files, like the documented conflict rule. */
    merge: (from, { keep = ["VERSION"] } = {}) => {
      const mine = Object.fromEntries(keep.map((f) => [f, read(f)]));
      try {
        git("merge", "-q", "--no-ff", "--no-commit", from);
      } catch {
        // conflicts in version metadata: resolved toward the target below
        for (const f of git("diff", "--name-only", "--diff-filter=U").split("\n").filter(Boolean)) {
          git("checkout", "--ours", "--", f);
        }
      }
      for (const [f, text] of Object.entries(mine)) write(f, text);
      commit(`merge ${from}`);
    },
    /** The Version PR of a line, merged with a merge commit; then the release (tag off-branch). */
    versionPr: (line, { release = true } = {}) => {
      w.on(line);
      const major = line.slice(2, -2);
      git("checkout", "-q", "-b", `changeset-release/${major}`);
      const pending = readdirSync(join(dir, ".changeset")).filter((f) => f !== "README.md");
      const releasing = pending.filter((f) => /:/.test(read(`.changeset/${f}`).split("---")[1]));
      for (const f of pending) rmSync(join(dir, ".changeset", f));
      const pkg = JSON.parse(read("packages/ui/package.json"));
      const [a, b, c] = pkg.version.split(".").map(Number);
      if (releasing.length > 0) pkg.version = `${a}.${b}.${c + 1}`;
      write("packages/ui/package.json", JSON.stringify(pkg));
      const [M, m, p] = read("VERSION").trim().split(".").map(Number);
      const tagged = git("tag", "-l", `v${M}.${m}.${p}`) !== "";
      const version = tagged ? `${M}.${m}.${p + 1}` : `${M}.${m}.${p}`;
      write("VERSION", `${version}\n`);
      write(`CHANGELOG-${major}.md`, `${read(`CHANGELOG-${major}.md`)}\n## ${version}\n`);
      commit("chore(release): version packages");
      w.on(line);
      git("merge", "-q", "--no-ff", `changeset-release/${major}`, "-m", "merge the Version PR");
      git("branch", "-q", "-D", `changeset-release/${major}`);
      if (release) w.release(line);
    },
    release: (line) => {
      w.on(line);
      const version = read("VERSION").trim();
      git("checkout", "-q", "--detach");
      commit(`chore(release): ${version}`);
      git("tag", `v${version}`);
      w.on(line);
    },
    /** What the workflow would report on a push to `line`. */
    guard: (line, { pending = false } = {}) => {
      w.on(line);
      const major = line.slice(2, -2);
      const newest = major === "20";
      const base = baseOf(dir, major);
      const { consumed, lost } = deletedChangesets(dir, major, base);
      return {
        lost: lost.map((l) => l.file.slice(11, -3)).sort(),
        unreached:
          newest || pending
            ? []
            : unreached(dir, consumed, "r/20.x").map((u) => u.file.slice(11, -3)),
        bumped: newest ? bumpedWithoutRelease(dir, major, base).length : 0,
      };
    },
    done: () => rmSync(dir, { recursive: true, force: true }),
  };

  git("init", "-q", "-b", "develop");
  write(".changeset/README.md", "readme\n");
  write("packages/ui/package.json", JSON.stringify({ name: "@oc-mui/ui", version: "2.0.0" }));
  write("CHANGELOG-19.md", "# 19\n");
  write("CHANGELOG-20.md", "# 20\n");
  write("VERSION", "20.9.0\n");
  commit("base");
  // Both lines exist and were released once (old-scheme tags sit on the branch).
  git("checkout", "-q", "-b", "r/19.x");
  write("VERSION", "19.10.0\n");
  commit("line 19");
  git("tag", "v19.4.0");
  git("checkout", "-q", "-b", "r/20.x");
  write("VERSION", "20.9.0\n");
  commit("line 20");
  git("tag", "v20.5.0");
  w.on("develop");
  w.merge("r/20.x");
  return w;
}

const clean = { lost: [], unreached: [], bumped: 0 };

/** One documented cycle: develop -> 19 -> 20, both Version PRs, 19 -> 20, 20 -> develop. */
function cycle(w, name, check = true) {
  w.on("develop");
  w.changeset(name);
  w.on("r/19.x");
  w.merge("develop");
  if (check) assert.deepEqual(w.guard("r/19.x", { pending: true }), clean, `${name}: sync into 19`);
  w.on("r/20.x");
  w.merge("r/19.x");
  if (check)
    assert.deepEqual(w.guard("r/20.x", { pending: true }), clean, `${name}: forward to 20`);
  w.versionPr("r/19.x", { release: false });
  if (check) assert.deepEqual(w.guard("r/19.x"), clean, `${name}: Version PR of 19`);
  w.release("r/19.x");
  w.versionPr("r/20.x", { release: false });
  if (check) assert.deepEqual(w.guard("r/20.x"), clean, `${name}: Version PR of 20`);
  w.release("r/20.x");
  w.on("r/20.x");
  w.merge("r/19.x");
  if (check) assert.deepEqual(w.guard("r/20.x"), clean, `${name}: 19 -> 20 after both releases`);
  w.on("develop");
  w.merge("r/20.x");
}

test("the documented cycle passes every guard, three times in a row", () => {
  const w = world();
  try {
    cycle(w, "one");
    cycle(w, "two");
    cycle(w, "three");
    assert.equal(
      w.read("packages/ui/package.json"),
      JSON.stringify({ name: "@oc-mui/ui", version: "2.0.3" }),
    );
  } finally {
    w.done();
  }
});

test("a fix released on the newest line only does not trip the next release of the older line", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("r/20.x");
    w.changeset("only-20");
    w.versionPr("r/20.x");
    assert.deepEqual(w.guard("r/20.x"), clean);
    w.on("develop");
    w.merge("r/20.x");
    cycle(w, "two");
  } finally {
    w.done();
  }
});

test("forward-merging a released older line before the newer line's Version PR loses changesets — also after the next push", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("develop");
    w.changeset("two");
    w.on("r/19.x");
    w.merge("develop");
    w.on("r/20.x");
    w.merge("r/19.x");
    w.versionPr("r/19.x");
    w.on("r/20.x");
    w.merge("r/19.x"); // wrong: 20's Version PR had to come first
    assert.deepEqual(w.guard("r/20.x").lost, ["two"]);
    w.write("docs.md", "x\n");
    w.commit("an unrelated push");
    assert.deepEqual(w.guard("r/20.x").lost, ["two"], "the next push must not wave it through");
    // The documented recovery: restore the file, then the Version PR.
    w.write(".changeset/two.md", `---\n"@oc-mui/ui": patch\n---\n\ntwo\n`);
    w.commit("restore the changeset");
    assert.deepEqual(w.guard("r/20.x", { pending: true }).lost, []);
  } finally {
    w.done();
  }
});

test("releasing an older line whose changeset never reached the newer one is refused — also after the next push", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("r/19.x");
    w.changeset("hotfix");
    w.versionPr("r/19.x", { release: false }); // not forward-merged first
    assert.deepEqual(w.guard("r/19.x").unreached, ["hotfix"]);
    w.write("docs.md", "x\n");
    w.commit("an unrelated push");
    assert.deepEqual(w.guard("r/19.x").unreached, ["hotfix"]);
    // Merging the forward PR now brings the bump to 20 without a release there.
    w.on("r/20.x");
    w.merge("r/19.x");
    const after = w.guard("r/20.x");
    assert.equal(after.bumped, 1, "npm must not publish the bump with no product release");
    // The way out: the changeset on the newer line.
    w.changeset("hotfix");
    assert.deepEqual(w.guard("r/19.x").unreached, []);
  } finally {
    w.done();
  }
});

test("a reverted feature takes its changeset along without being reported lost", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("develop");
    w.changeset("feature");
    w.on("r/19.x");
    w.merge("develop");
    w.on("r/20.x");
    w.merge("r/19.x");
    w.on("develop");
    w.git("rm", "-q", ".changeset/feature.md");
    w.commit("revert the feature");
    w.on("r/19.x");
    w.merge("develop");
    assert.deepEqual(w.guard("r/19.x"), clean);
    w.on("r/20.x");
    w.merge("r/19.x");
    assert.deepEqual(w.guard("r/20.x"), clean);
  } finally {
    w.done();
  }
});

test("syncing develop into the older line after the newer one was released, before its own Version PR, is caught", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("develop");
    w.changeset("two");
    w.on("r/19.x");
    w.merge("develop");
    w.on("r/20.x");
    w.merge("r/19.x");
    w.versionPr("r/20.x");
    w.on("develop");
    w.merge("r/20.x");
    w.on("r/19.x");
    w.merge("develop"); // carries 20's Version commit: deletes 19's pending changeset
    assert.deepEqual(w.guard("r/19.x").lost, ["two"]);
  } finally {
    w.done();
  }
});

test("empty and line-only changesets are never reported", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("r/19.x");
    w.changeset("placeholder", "");
    w.changeset("pin", `"@oc-mui/ui": patch\n---\n\nline-only: schema pin\n---`);
    w.on("r/20.x");
    w.merge("r/19.x");
    w.versionPr("r/19.x");
    assert.deepEqual(w.guard("r/19.x"), clean);
    w.on("r/20.x");
    w.merge("r/19.x");
    assert.deepEqual(w.guard("r/20.x").lost, []);
  } finally {
    w.done();
  }
});

test("a new line has no history of its own to check before its first release", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("develop");
    w.git("checkout", "-q", "-b", "r/21.x");
    w.write("VERSION", "21.0.0\n");
    w.commit("line 21");
    // Its history is develop's, where closing merges delete changesets.
    assert.equal(baseOf(w.dir, "21"), null);
    w.write("CHANGELOG-21.md", "# 21\n\n## 21.0.0\n");
    w.commit("version packages");
    w.release("r/21.x");
    assert.ok(baseOf(w.dir, "21"));
    assert.deepEqual(deletedChangesets(w.dir, "21", baseOf(w.dir, "21")), {
      consumed: [],
      lost: [],
    });
  } finally {
    w.done();
  }
});
