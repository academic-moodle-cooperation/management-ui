#!/usr/bin/env node
/**
 * Takes every measurement of the gallery in one go: builds the playground,
 * serves it on a free port and runs `capture.mjs`, `dump-computed.mjs`,
 * `check-caller-wins.mjs` and `check-roles.mjs` for each engine and profile. With `--ref` it does
 * the same for another commit, which is how a baseline is made.
 *
 *   # the branch you are on
 *   node apps/playground/scripts/measure.mjs --out tmp/gallery/head
 *   # the baseline: the base components of origin/develop, measured with the gallery of this branch
 *   node apps/playground/scripts/measure.mjs --ref origin/develop --out tmp/gallery/base
 *   # then
 *   node apps/playground/scripts/compare.mjs tmp/gallery/base tmp/gallery/head
 *
 * Options:
 *   --out       Output directory (required). Baselines are generated, never
 *               committed: use a path below `tmp/`, which git ignores.
 *   --ref       A commit, branch or tag to measure instead of the working tree.
 *   --engines   Comma-separated: chromium, firefox, webkit (default chromium).
 *   --profiles  Comma-separated: desktop, touch (default desktop).
 *   --themes    Comma-separated theme ids for the captures (default "default").
 *   --only      Comma-separated section or fixture ids.
 *   --skip      Comma-separated: captures, computed, caller-wins, roles.
 *   --shell     Also capture pages of the shell (light and dark, Chromium),
 *               with the mocked backend of the documentation screenshots.
 *   --plugin-pages  Also measure pages of the in-tree plugins (light and dark,
 *               the engines of --engines): captures, and values of the buttons
 *               that carry classes of their own. See `tests/plugin-pages/`.
 *   --keep      With --ref: keep the temporary checkout (its path is printed).
 *
 * How `--ref` works: the commit is checked out into a temporary git worktree,
 * and the measuring instruments of the working tree are copied over it (the
 * playground with its gallery and scripts, and what the shell capture needs).
 * So both sides are measured with the same gallery and the same scripts, and
 * the only thing that differs is what is being measured: the packages. A
 * section added on a branch is therefore part of its baseline too.
 *
 * Output: <out>/meta.json, <out>/<engine>-<profile>/{captures/,computed.json.gz,
 * caller-wins.json}, <out>/shell/<light|dark>/*.png,
 * <out>/plugin-pages/{<engine>/<light|dark>/*.png,values-<engine>.json}.
 */
import { execFileSync, spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { serve } from "./lib/server.mjs";

const { values } = parseArgs({
  options: {
    out: { type: "string" },
    ref: { type: "string" },
    engines: { type: "string", default: "chromium" },
    profiles: { type: "string", default: "desktop" },
    themes: { type: "string", default: "default" },
    only: { type: "string" },
    skip: { type: "string", default: "" },
    shell: { type: "boolean", default: false },
    "plugin-pages": { type: "boolean", default: false },
    keep: { type: "boolean", default: false },
  },
});
if (!values.out) throw new Error("--out is required");

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../..");
const out = path.resolve(values.out);
const skip = values.skip.split(",").filter(Boolean);

/** What is copied over a `--ref` checkout: the instruments, not the subject. */
const INSTRUMENTS = [
  "apps/playground",
  "playwright.shell-pages.config.ts",
  "playwright.plugin-pages.config.ts",
  "tests/docs-screenshots",
  "tests/plugin-pages",
  "tests/_shared",
  "tests/e2e/_fixtures",
];
const NOT_COPIED = new Set(["node_modules", "dist", ".turbo"]);

const git = (args, cwd = repo) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

// Asynchronous on purpose: the static server below lives in this process and
// has to keep answering while a script runs.
function run(command, args, options = {}) {
  console.log(`\n$ ${command} ${args.join(" ")}`);
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: "inherit", ...options });
    child.on("close", (status) => resolve(status ?? 1));
    child.on("error", () => resolve(1));
  });
}

async function must(command, args, options) {
  if ((await run(command, args, options)) !== 0) throw new Error(`${command} ${args[0]} failed`);
}

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer();
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

let tree = repo;
let failed = false;
try {
  if (values.ref) {
    tree = mkdtempSync(path.join(tmpdir(), "gallery-ref-"));
    await must("git", ["worktree", "add", "--detach", tree, values.ref], { cwd: repo });
    for (const entry of INSTRUMENTS) {
      const source = path.join(repo, entry);
      if (!existsSync(source)) continue;
      const target = path.join(tree, entry);
      for (const child of ["src", "scripts"])
        rmSync(path.join(target, child), { recursive: true, force: true });
      cpSync(source, target, {
        recursive: true,
        filter: (file) => !NOT_COPIED.has(path.basename(file)),
      });
    }
    // Not frozen: the gallery copied over the checkout may depend on a
    // workspace package the lockfile of that commit does not list for it.
    await must("pnpm", ["install", "--no-frozen-lockfile", "--prefer-offline"], { cwd: tree });
  }

  // The packages the playground uses, then the playground itself. Its own
  // build goes through vite directly, with the base path "/" the static
  // server needs; the task runner would hand back a cached build made for
  // another base path.
  // The shell is served by its dev server, which reads the built packages too.
  const needsShell = values.shell || values["plugin-pages"];
  const filters = ["--filter=playground^...", ...(needsShell ? ["--filter=shell^..."] : [])];
  await must("pnpm", ["exec", "turbo", "run", "build", ...filters], { cwd: tree });
  await must("pnpm", ["--filter", "playground", "exec", "vite", "build", "--base", "/"], {
    cwd: tree,
  });

  mkdirSync(out, { recursive: true });
  const meta = {
    ref: values.ref ?? "(working tree)",
    commit: git(["rev-parse", "HEAD"], tree),
    uncommittedChanges: values.ref ? false : git(["status", "--porcelain"]) !== "",
    instrumentsFrom: git(["rev-parse", "HEAD"]),
    playwright: JSON.parse(
      readFileSync(path.join(repo, "node_modules/@playwright/test/package.json"), "utf8"),
    ).version,
    platform: `${process.platform} ${process.arch}`,
    engines: values.engines,
    profiles: values.profiles,
  };
  writeFileSync(path.join(out, "meta.json"), JSON.stringify(meta, null, 1));

  const server = await serve(path.join(tree, "apps/playground/dist"));
  try {
    for (const engine of values.engines.split(",")) {
      for (const profile of values.profiles.split(",")) {
        const dir = path.join(out, `${engine}-${profile}`);
        mkdirSync(dir, { recursive: true });
        const common = ["--url", server.url, "--engine", engine, "--profile", profile];
        const only = values.only ? ["--only", values.only] : [];
        // The scripts of the working tree, against the build of `tree`.
        const script = (name) => path.join(here, name);
        if (!skip.includes("captures")) {
          rmSync(path.join(dir, "captures"), { recursive: true, force: true });
          const args = [
            ...common,
            ...only,
            "--themes",
            values.themes,
            "--out",
            path.join(dir, "captures"),
          ];
          if ((await run("node", [script("capture.mjs"), ...args])) !== 0) failed = true;
        }
        if (!skip.includes("computed")) {
          const args = [...common, ...only, "--out", path.join(dir, "computed.json.gz")];
          if ((await run("node", [script("dump-computed.mjs"), ...args])) !== 0) failed = true;
        }
        if (!skip.includes("caller-wins") && !values.only) {
          const args = [...common, "--out", path.join(dir, "caller-wins.json")];
          if ((await run("node", [script("check-caller-wins.mjs"), ...args])) !== 0) failed = true;
        }
        // The role contract is the working tree's; another commit has other
        // roles, or none. A touch profile cannot reach the pointer states.
        if (!skip.includes("roles") && !values.only && !values.ref && profile === "desktop") {
          const args = [...common, "--out", path.join(dir, "roles.json")];
          if ((await run("node", [script("check-roles.mjs"), ...args])) !== 0) failed = true;
        }
      }
    }
  } finally {
    await server.close();
  }

  if (values.shell) {
    for (const scheme of ["light", "dark"]) {
      const target = path.join(out, "shell", scheme);
      rmSync(target, { recursive: true, force: true });
      const status = await run(
        "pnpm",
        ["exec", "playwright", "test", "--config=playwright.shell-pages.config.ts"],
        {
          cwd: tree,
          env: {
            ...process.env,
            SHELL_PAGES_PORT: String(await freePort()),
            SHELL_PAGES_OUT: target,
            SHELL_PAGES_SCHEME: scheme,
          },
        },
      );
      if (status !== 0) failed = true;
    }
  }

  if (values["plugin-pages"]) {
    const target = path.join(out, "plugin-pages");
    rmSync(target, { recursive: true, force: true });
    // One run per engine, each with a dev server of its own.
    for (const engine of values.engines.split(",")) {
      const status = await run(
        "pnpm",
        [
          "exec",
          "playwright",
          "test",
          "--config=playwright.plugin-pages.config.ts",
          `--project=${engine}`,
        ],
        {
          cwd: tree,
          env: {
            ...process.env,
            PLUGIN_PAGES_PORT: String(await freePort()),
            PLUGIN_PAGES_OUT: target,
          },
        },
      );
      if (status !== 0) failed = true;
    }
  }
} finally {
  if (values.ref && tree !== repo) {
    if (values.keep) console.log(`\nKept the checkout of ${values.ref}: ${tree}`);
    else {
      await run("git", ["worktree", "remove", "--force", tree], { cwd: repo });
      rmSync(tree, { recursive: true, force: true });
    }
  }
}

console.log(`\nMeasurements of ${values.ref ?? "the working tree"} are in ${out}`);
process.exit(failed ? 1 : 0);
