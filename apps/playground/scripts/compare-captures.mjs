#!/usr/bin/env node
/**
 * Compares two capture folders written by `capture.mjs`, file by file.
 *
 *   node apps/playground/scripts/compare-captures.mjs tmp/gallery/base/chromium-desktop/captures tmp/gallery/head/chromium-desktop/captures
 *
 * A file is "identical" when its bytes are, "same pixels" when only the
 * encoding differs, and "different" otherwise; then the number of differing
 * pixels and the box around them are printed. Exit code 1 when any file is
 * different or exists on one side only.
 *
 * Options:
 *   --diff <dir>   Write a picture per differing file: the second capture,
 *                  dimmed, with every differing pixel in magenta.
 *   --json <file>  Write the result as JSON.
 *
 * Only compare runs of the same engine and profile, taken on the same machine.
 */
import { Buffer } from "node:buffer";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { decode, encode } from "./lib/png.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { diff: { type: "string" }, json: { type: "string" } },
});
const [dirA, dirB] = positionals;
if (!dirA || !dirB) throw new Error("usage: compare-captures.mjs <before> <after> [--diff <dir>]");

function walk(dir, prefix = "") {
  return readdirSync(dir).flatMap((name) => {
    const relative = path.join(prefix, name);
    return statSync(path.join(dir, name)).isDirectory()
      ? walk(path.join(dir, name), relative)
      : name.endsWith(".png")
        ? [relative]
        : [];
  });
}

const filesA = new Set(walk(dirA));
const filesB = new Set(walk(dirB));
const result = { identical: [], samePixels: [], different: [], onlyBefore: [], onlyAfter: [] };

for (const file of [...new Set([...filesA, ...filesB])].sort()) {
  if (!filesB.has(file)) result.onlyBefore.push(file);
  else if (!filesA.has(file)) result.onlyAfter.push(file);
  else {
    const [bufferA, bufferB] = [dirA, dirB].map((dir) => readFileSync(path.join(dir, file)));
    if (bufferA.equals(bufferB)) {
      result.identical.push(file);
      continue;
    }
    const [a, b] = [decode(bufferA), decode(bufferB)];
    if (a.width !== b.width || a.height !== b.height) {
      result.different.push({
        file,
        size: `${a.width}x${a.height} → ${b.width}x${b.height}`,
      });
      continue;
    }
    let pixels = 0;
    const box = { left: a.width, top: a.height, right: -1, bottom: -1 };
    const picture = values.diff ? Buffer.from(b.data) : null;
    for (let index = 0; index < a.data.length; index += 4) {
      const same = a.data.readUInt32BE(index) === b.data.readUInt32BE(index);
      if (picture && same) {
        // Dim what did not change, so the changed pixels stand out.
        for (let channel = 0; channel < 3; channel += 1) {
          picture[index + channel] = 255 - ((255 - picture[index + channel]) >> 2);
        }
      }
      if (same) continue;
      pixels += 1;
      const x = (index / 4) % a.width;
      const y = Math.floor(index / 4 / a.width);
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
      if (picture) picture.writeUInt32BE(0xff00ffff, index);
    }
    if (pixels === 0) {
      result.samePixels.push(file);
      continue;
    }
    result.different.push({
      file,
      pixels,
      share: `${((pixels / (a.width * a.height)) * 100).toFixed(3)}%`,
      box: `${box.left},${box.top} – ${box.right},${box.bottom}`,
    });
    if (picture) {
      const target = path.join(values.diff, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, encode({ width: b.width, height: b.height, data: picture }));
    }
  }
}

for (const entry of result.different) {
  console.log(
    `different  ${entry.file}  ${entry.size ?? `${entry.pixels} px (${entry.share}), box ${entry.box}`}`,
  );
}
for (const file of result.onlyBefore) console.log(`only before  ${file}`);
for (const file of result.onlyAfter) console.log(`only after   ${file}`);

const total = new Set([...filesA, ...filesB]).size;
console.log(
  `${total} files: ${result.identical.length} identical, ${result.samePixels.length} same pixels, ` +
    `${result.different.length} different, ${result.onlyBefore.length} only before, ${result.onlyAfter.length} only after`,
);
if (values.json) writeFileSync(values.json, JSON.stringify(result, null, 1));
const failed = result.different.length + result.onlyBefore.length + result.onlyAfter.length;
process.exit(failed || total === 0 ? 1 : 0);
