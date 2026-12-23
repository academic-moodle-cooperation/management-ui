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

import { baseOf, check } from "./changeset-guard.mjs";

function world() {
  const dir = mkdtempSync(join(tmpdir(), "oc-mui-guard-"));
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      // Without the caller's GIT_* (GIT_DIR in a hook would redirect every
      // command of this test into the real repository).
      env: {
        ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_"))),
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
      const bumps = releasing.some((f) => read(`.changeset/${f}`).includes("@oc-mui/ui"));
      for (const f of pending) rmSync(join(dir, ".changeset", f));
      const pkg = JSON.parse(read("packages/ui/package.json"));
      const [a, b, c] = pkg.version.split(".").map(Number);
      const next = `${a}.${b}.${c + 1}`;
      const listed = bumps ? `\n- \`@oc-mui/ui\` ${pkg.version} → ${next}\n` : "";
      if (bumps) pkg.version = next;
      write("packages/ui/package.json", JSON.stringify(pkg));
      const [M, m, p] = read("VERSION").trim().split(".").map(Number);
      const tagged = git("tag", "-l", `v${M}.${m}.${p}`) !== "";
      const version = tagged ? `${M}.${m}.${p + 1}` : `${M}.${m}.${p}`;
      write("VERSION", `${version}\n`);
      write(`CHANGELOG-${major}.md`, `${read(`CHANGELOG-${major}.md`)}\n## ${version}\n${listed}`);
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
    /** What the workflow would report on a push to `line` (the newest line is the highest r/NN.x). */
    guard: (line, { pending = false } = {}) => {
      w.on(line);
      const major = Number(line.slice(2, -2));
      const majors = git("branch", "--format=%(refname:short)")
        .split("\n")
        .map((b) => /^r\/(\d+)\.x$/.exec(b)?.[1])
        .filter(Boolean)
        .map(Number);
      const newest = major === Math.max(...majors);
      // The real step, reading the newer lines from "origin" (this repository itself).
      const result = check(dir, { major: String(major), newest, pending });
      w.last = result;
      const names = (files) => [...new Set(files.map((f) => f.slice(11, -3)))].sort();
      assert.equal(
        result.errors.length > 0,
        result.found.lost.length +
          result.found.unreached.length +
          result.found.bumped.length +
          result.found.downgraded.length >
          0,
        "an error for everything found, and only then",
      );
      return {
        lost: names(result.found.lost),
        unreached: names(result.found.unreached),
        bumped: result.found.bumped.length,
      };
    },
    done: () => rmSync(dir, { recursive: true, force: true }),
  };

  git("init", "-q", "-b", "develop");
  git("remote", "add", "origin", dir);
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
    const wrong = w.git("rev-parse", "HEAD");
    assert.deepEqual(w.guard("r/20.x"), { lost: ["two"], unreached: [], bumped: 1 });
    w.write("docs.md", "x\n");
    w.commit("an unrelated push");
    assert.deepEqual(w.guard("r/20.x").lost, ["two"], "the next push must not wave it through");
    // The documented recovery: restore the changeset and the package versions
    // from before the merge, then the Version PR - green through to the release.
    w.git("checkout", `${wrong}^1`, "--", ".changeset/two.md", "packages/ui/package.json");
    w.commit("restore what the merge took");
    assert.deepEqual(w.guard("r/20.x", { pending: true }), clean);
    w.versionPr("r/20.x", { release: false });
    assert.deepEqual(w.guard("r/20.x"), clean, "the Version PR after the recovery");
    w.release("r/20.x");
    w.write("docs.md", "y\n");
    w.commit("a later push");
    assert.deepEqual(w.guard("r/20.x"), clean);
    assert.equal(JSON.parse(w.read("packages/ui/package.json")).version, "2.0.2");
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
    // Merging the forward PR now brings the file to 20 already deleted, and the
    // bump without a release there. Neither makes the hotfix "reached".
    w.on("r/20.x");
    w.merge("r/19.x");
    assert.deepEqual(w.guard("r/20.x"), { lost: [], unreached: [], bumped: 1 });
    assert.deepEqual(
      w.guard("r/19.x").unreached,
      ["hotfix"],
      "the merge it warns about must not satisfy it",
    );
    // The way out: the changeset on the newer line. While it is pending there,
    // nothing is published and the Version PR can be opened.
    w.on("r/20.x");
    w.changeset("hotfix");
    assert.deepEqual(w.guard("r/20.x", { pending: true }), clean);
    assert.deepEqual(w.guard("r/19.x"), clean);
    w.release("r/19.x");
    w.versionPr("r/20.x", { release: false });
    assert.deepEqual(w.guard("r/20.x"), clean);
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
    const wrong = w.git("rev-parse", "HEAD");
    assert.deepEqual(w.guard("r/19.x").lost, ["two"]);
    // The documented recovery on an older line: the changeset back under its
    // name, naming only the product - the packages are released already.
    w.write(".changeset/two.md", `---\n"@oc-mui/product": patch\n---\n\ntwo\n`);
    w.commit("restore what the merge took");
    assert.deepEqual(w.guard("r/19.x", { pending: true }), clean);
    w.versionPr("r/19.x", { release: false });
    assert.deepEqual(w.guard("r/19.x"), clean, "the Version PR after the recovery");
    w.release("r/19.x");
    // ... and nothing travels upward afterwards: no downgrade, nothing pending again.
    const before = w.read("packages/ui/package.json");
    w.on("r/20.x");
    w.merge("r/19.x");
    assert.deepEqual(w.guard("r/20.x"), clean);
    assert.equal(w.read("packages/ui/package.json"), before);
    assert.equal(existsSync(join(w.dir, ".changeset/two.md")), false);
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
    w.changeset("pin", `"@oc-mui/product": patch\n---\n\nline-only: schema pin\n---`);
    w.on("r/20.x");
    w.merge("r/19.x");
    w.versionPr("r/19.x");
    assert.deepEqual(w.guard("r/19.x"), clean);
    w.on("r/20.x");
    w.merge("r/19.x");
    assert.deepEqual(
      w.guard("r/20.x"),
      clean,
      "a product-only line-only changeset leaves 20 alone",
    );
    // The marker is a line that starts with "line-only:" - a mention elsewhere exempts nothing.
    w.on("r/19.x");
    w.changeset(
      "inline",
      `"@oc-mui/ui": patch\n---\n\ninline-only rendering, single-line-only\n---`,
    );
    w.versionPr("r/19.x", { release: false });
    assert.deepEqual(w.guard("r/19.x").unreached, ["inline"]);
  } finally {
    w.done();
  }
});

test("a new line is protected from the commit that gave it its own VERSION", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("develop");
    w.changeset("two");
    w.git("checkout", "-q", "-b", "r/21.x");
    w.write("VERSION", "21.0.0\n");
    w.write("CHANGELOG-21.md", "# 21\n");
    w.commit("line 21");
    const start = w.git("rev-parse", "HEAD");
    assert.equal(
      baseOf(w.dir, "21"),
      start,
      "not develop's history, where closing merges delete changesets",
    );
    assert.deepEqual(w.guard("r/21.x", { pending: true }), clean);
    // 19 and 20 release "two"; merging 20 -> 21 before 21's first Version PR loses it.
    w.on("r/19.x");
    w.merge("develop");
    w.on("r/20.x");
    w.merge("r/19.x");
    w.versionPr("r/19.x");
    w.versionPr("r/20.x");
    w.on("r/21.x");
    w.merge("r/20.x");
    assert.deepEqual(w.guard("r/21.x").lost, ["two"]);
  } finally {
    w.done();
  }
});

test("repairing a VERSION that a merge took from another line does not hide what that merge lost", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("develop");
    w.changeset("two");
    w.git("checkout", "-q", "-b", "r/21.x");
    w.write("VERSION", "21.0.0\n");
    w.write("CHANGELOG-21.md", "# 21\n");
    w.commit("line 21");
    const start = w.git("rev-parse", "HEAD");
    w.on("r/19.x");
    w.merge("develop");
    w.on("r/20.x");
    w.merge("r/19.x");
    w.versionPr("r/19.x");
    w.versionPr("r/20.x");
    w.on("r/21.x");
    w.merge("r/20.x");
    w.write("VERSION", "20.9.1\n");
    w.git("commit", "-q", "-a", "--amend", "--no-edit"); // the merge took 20's VERSION along
    assert.equal(w.read("VERSION").trim().split(".")[0], "20");
    w.write("VERSION", "21.0.0\n");
    w.commit("set VERSION back");
    assert.equal(baseOf(w.dir, "21"), start);
    assert.deepEqual(w.guard("r/21.x").lost, ["two"]);
  } finally {
    w.done();
  }
});

test("a changeset dropped by a merge resolution is lost; one removed in a commit of its own is not", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("r/20.x");
    w.changeset("only-20");
    w.on("r/19.x");
    w.write("fix.txt", "x\n");
    w.commit("a fix");
    w.on("r/20.x");
    w.git("merge", "-q", "--no-ff", "--no-commit", "r/19.x");
    rmSync(join(w.dir, ".changeset/only-20.md"));
    w.commit("merge r/19.x, dropping a changeset by accident");
    assert.deepEqual(w.guard("r/20.x", { pending: true }).lost, ["only-20"]);
    assert.match(w.last.errors[0], /only-20\.md/);
  } finally {
    w.done();
  }
});

test("changeset names outside ASCII are read like any other", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("r/19.x");
    w.changeset("menü-fix");
    w.versionPr("r/19.x", { release: false });
    assert.deepEqual(w.guard("r/19.x").unreached, ["menü-fix"]);
  } finally {
    w.done();
  }
});

test("a lower package version on the newest line is refused, pending changesets or not", () => {
  const w = world();
  try {
    cycle(w, "one"); // ui 2.0.1 on both lines
    w.on("r/20.x");
    w.changeset("only-20");
    w.versionPr("r/20.x"); // ui 2.0.2, released
    w.on("r/19.x");
    w.write("packages/ui/package.json", JSON.stringify({ name: "@oc-mui/ui", version: "2.0.0" }));
    w.commit("versions set back on the older line");
    w.changeset("three", `"@oc-mui/product": patch`);
    w.on("r/20.x");
    w.merge("r/19.x");
    w.write("packages/ui/package.json", JSON.stringify({ name: "@oc-mui/ui", version: "2.0.0" }));
    w.git("commit", "-q", "-a", "--amend", "--no-edit"); // the merge carried the lower version upward
    w.guard("r/20.x", { pending: true });
    assert.deepEqual(w.last.found.downgraded, ["@oc-mui/ui 2.0.2 → 2.0.0"]);
    assert.match(w.last.errors.join(), /lower version/);
    w.versionPr("r/20.x", { release: false });
    w.guard("r/20.x");
    assert.equal(w.last.found.downgraded.length, 1, "a new changelog section does not cover it");
    assert.equal(w.last.errors.length, 1, "reported once, not as a bump as well");
  } finally {
    w.done();
  }
});

test("a changelog section that does not name a bumped package does not cover the bump", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("r/19.x");
    w.changeset("hotfix");
    w.versionPr("r/19.x", { release: false }); // released without forwarding first
    w.on("r/20.x");
    w.merge("r/19.x");
    assert.equal(w.guard("r/20.x").bumped, 1);
    // An Opencast-minor release writes a section of its own - without the package.
    w.write("VERSION", "20.10.0\n");
    w.write("CHANGELOG-20.md", `${w.read("CHANGELOG-20.md")}\n## 20.10.0\n\nOpencast 20.10\n`);
    w.commit("chore: Opencast 20.10");
    assert.equal(w.guard("r/20.x").bumped, 1);
  } finally {
    w.done();
  }
});

test("an older line is told about changesets a newer line released that it never had pending", () => {
  const w = world();
  try {
    cycle(w, "one");
    w.on("develop");
    w.changeset("two");
    w.on("r/20.x");
    w.merge("develop"); // wrong way round: the newest line first
    w.versionPr("r/20.x");
    w.on("develop");
    w.merge("r/20.x");
    w.on("r/19.x");
    w.merge("develop");
    assert.deepEqual(w.guard("r/19.x"), clean, "a warning, not an error");
    assert.deepEqual(w.last.found.elsewhere, [".changeset/two.md"]);
    assert.match(w.last.warnings[0], /two\.md/);
  } finally {
    w.done();
  }
});

test("the step refuses flags that are not true or false", () => {
  const w = world();
  try {
    assert.throws(() => check(w.dir, { major: "19", newest: undefined, pending: false }));
    assert.throws(() => check(w.dir, { major: "", newest: true, pending: false }));
    const script = new URL("./changeset-guard.mjs", import.meta.url).pathname;
    for (const env of [{ NEWEST: "TRUE", PENDING: "false" }, { NEWEST: "true" }]) {
      assert.throws(() =>
        execFileSync(process.execPath, [script], {
          env: { PATH: process.env.PATH, MAJOR: "20", ...env },
          stdio: "pipe",
        }),
      );
    }
  } finally {
    w.done();
  }
});
