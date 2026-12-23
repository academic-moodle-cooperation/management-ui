#!/usr/bin/env node
/**
 * Compares two outputs of `measure.mjs`, a baseline and a branch:
 *
 *   node apps/playground/scripts/compare.mjs tmp/gallery/base tmp/gallery/head
 *
 * For every engine and profile both sides have: the captures pixel by pixel,
 * the computed values, and the "caller wins" result. Then the shell pages and
 * the plugin pages, if both sides have them. Exit code 0 means: nothing differs, the look is
 * unchanged. Differing captures are written as pictures to `<after>/diff/`.
 *
 *   node apps/playground/scripts/compare.mjs --across-engines tmp/gallery/head
 *
 * compares the computed values of the engines of ONE output with each other
 * (the first engine against each of the others). Pictures are never compared
 * across engines.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { "across-engines": { type: "boolean", default: false } },
});
const here = path.dirname(fileURLToPath(import.meta.url));
const results = [];

function step(title, script, args) {
  console.log(`\n=== ${title}`);
  const { status } = spawnSync("node", [path.join(here, script), ...args], { stdio: "inherit" });
  results.push({ title, ok: status === 0 });
}

const runs = (dir) =>
  readdirSync(dir).filter(
    (name) =>
      /^(chromium|firefox|webkit)-/.test(name) && statSync(path.join(dir, name)).isDirectory(),
  );

if (values["across-engines"]) {
  const [dir] = positionals;
  if (!dir) throw new Error("usage: compare.mjs --across-engines <output of measure.mjs>");
  const byProfile = {};
  for (const run of runs(dir)) (byProfile[run.split("-")[1]] ??= []).push(run);
  for (const [profile, list] of Object.entries(byProfile)) {
    const [first, ...others] = list.sort();
    for (const other of others) {
      step(
        `computed values, ${profile}: ${first.split("-")[0]} against ${other.split("-")[0]}`,
        "dump-computed.mjs",
        [
          "--diff",
          path.join(dir, first, "computed.json.gz"),
          path.join(dir, other, "computed.json.gz"),
          "--cross-engine",
        ],
      );
    }
  }
} else {
  const [before, after] = positionals;
  if (!before || !after) throw new Error("usage: compare.mjs <baseline> <branch>");
  for (const run of runs(after)) {
    const [a, b] = [path.join(before, run), path.join(after, run)];
    if (!existsSync(a)) {
      console.log(`\n=== ${run}: not in the baseline`);
      results.push({ title: run, ok: false });
      continue;
    }
    if (existsSync(path.join(b, "captures"))) {
      step(`${run}: captures`, "compare-captures.mjs", [
        path.join(a, "captures"),
        path.join(b, "captures"),
        "--diff",
        path.join(after, "diff", run),
      ]);
    }
    if (existsSync(path.join(b, "computed.json.gz"))) {
      step(`${run}: computed values`, "dump-computed.mjs", [
        "--diff",
        path.join(a, "computed.json.gz"),
        path.join(b, "computed.json.gz"),
      ]);
    }
    if (existsSync(path.join(b, "caller-wins.json"))) {
      step(`${run}: caller wins`, "check-caller-wins.mjs", [
        "--diff",
        path.join(a, "caller-wins.json"),
        path.join(b, "caller-wins.json"),
      ]);
    }
  }
  if (existsSync(path.join(after, "shell"))) {
    step("shell pages", "compare-captures.mjs", [
      path.join(before, "shell"),
      path.join(after, "shell"),
      "--diff",
      path.join(after, "diff", "shell"),
    ]);
  }
  if (existsSync(path.join(after, "plugin-pages"))) {
    const [a, b] = [path.join(before, "plugin-pages"), path.join(after, "plugin-pages")];
    if (!existsSync(a)) {
      console.log("\n=== plugin pages: not in the baseline");
      results.push({ title: "plugin pages", ok: false });
    } else {
      step("plugin pages: captures", "compare-captures.mjs", [
        a,
        b,
        "--diff",
        path.join(after, "diff", "plugin-pages"),
      ]);
      step("plugin pages: values at the buttons", "compare-site-values.mjs", [a, b]);
    }
  }
}

console.log("\n=== Summary");
for (const { title, ok } of results) console.log(`${ok ? "same     " : "DIFFERENT"}  ${title}`);
if (!results.length) console.log("Nothing to compare.");
process.exit(results.length && results.every(({ ok }) => ok) ? 0 : 1);
