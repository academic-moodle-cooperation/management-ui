#!/usr/bin/env node
/**
 * Compares the values the plugin-pages tier (`tests/plugin-pages/`) read at
 * each element, between two runs:
 *
 *   node apps/playground/scripts/compare-site-values.mjs tmp/gallery/base/plugin-pages tmp/gallery/head/plugin-pages
 *
 * Each folder holds one `values-<engine>.json`: `<scheme>/<site>/<state>` to
 * the computed values of the element (the key `button`) and of the icon
 * inside it. Exit code 1
 * when a value differs or a measurement exists on one side only.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const [dirA, dirB] = process.argv.slice(2);
if (!dirA || !dirB) throw new Error("usage: compare-site-values.mjs <before> <after>");

const files = (dir) => readdirSync(dir).filter((name) => /^values-.+\.json$/.test(name));
const load = (dir, name) => JSON.parse(readFileSync(path.join(dir, name), "utf8"));

let differing = 0;
for (const name of new Set([...files(dirA), ...files(dirB)])) {
  const engine = name.replace(/^values-|\.json$/g, "");
  if (!files(dirA).includes(name) || !files(dirB).includes(name)) {
    console.log(`${engine}: on one side only`);
    differing++;
    continue;
  }
  const [a, b] = [load(dirA, name), load(dirB, name)];
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  let same = 0;
  const lines = [];
  for (const key of keys) {
    const found = [];
    if (!a[key] || !b[key]) found.push("measured on one side only");
    else {
      for (const part of ["button", "icon"]) {
        const [x, y] = [a[key][part], b[key][part]];
        if (!x || !y) {
          if (x || y) found.push(`${part}: on one side only`);
          continue;
        }
        for (const property of Object.keys(x)) {
          if (x[property] !== y[property])
            found.push(`${part} ${property}: ${x[property]} → ${y[property]}`);
        }
      }
    }
    if (found.length) lines.push(key, ...found.map((line) => `  ${line}`));
    else same++;
  }
  console.log(
    `\n${engine}: ${keys.length} measurements, ${same} equal, ${keys.length - same} differ`,
  );
  for (const line of lines) console.log(line);
  differing += keys.length - same;
}
process.exit(differing ? 1 : 0);
