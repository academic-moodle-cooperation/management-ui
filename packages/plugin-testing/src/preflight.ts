import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";

/** One place where a plugin's stylesheet ships Tailwind's preflight reset. */
export interface PreflightFinding {
  /** Path of the stylesheet, relative to the plugin root. */
  file: string;
  /** What was found, in words. */
  reason: string;
}

const SKIPPED_DIRS = new Set(["node_modules", ".turbo", "coverage", ".git"]);

// How a stylesheet's source pulls the reset in. `@import "tailwindcss"` is the
// complete framework, reset included; the two imports a plugin needs are
// `tailwindcss/theme` and `tailwindcss/utilities`.
const SOURCE_SIGNS: [pattern: RegExp, reason: string][] = [
  [
    /@import\s+(?:url\(\s*)?["']tailwindcss["']/,
    '`@import "tailwindcss"` imports the whole framework, preflight included',
  ],
  [
    /@import\s+(?:url\(\s*)?["']tailwindcss\/preflight(?:\.css)?["']/,
    "imports `tailwindcss/preflight`",
  ],
  [/@tailwind\s+base\b/, "`@tailwind base` emits the preflight"],
  [
    /@import\s+(?:url\(\s*)?["']@oc-mui\/ui\/globals\.css["']/,
    "`@oc-mui/ui/globals.css` is the host's complete stylesheet, preflight and component stylesheets included",
  ],
];

// The reset as it reads once compiled: the rule on every element that zeroes
// borders, margins and paddings.
const COMPILED_SIGN =
  /\*\s*,\s*:{1,2}after\s*,\s*:{1,2}before[^{}]*\{[^{}]*border:\s*0 solid[^{}]*\}/;

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** The signs of the preflight reset in one stylesheet's text. */
export function preflightSigns(css: string): string[] {
  const source = stripComments(css);
  const reasons = SOURCE_SIGNS.filter(([pattern]) => pattern.test(source)).map(
    ([, reason]) => reason,
  );
  if (COMPILED_SIGN.test(source)) {
    reasons.push(
      "contains the compiled preflight reset (`*, ::after, ::before { border: 0 solid … }`)",
    );
  }
  return reasons;
}

async function stylesheets(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const found: string[] = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.has(entry.name)) found.push(...(await stylesheets(path)));
    } else if (entry.name.endsWith(".css")) {
      found.push(path);
    }
  }
  return found;
}

/**
 * Finds every stylesheet below `pluginDir` (sources and build output, without
 * `node_modules`) that ships Tailwind's preflight reset.
 */
export async function findPreflight(pluginDir: string): Promise<PreflightFinding[]> {
  const findings: PreflightFinding[] = [];
  for (const file of (await stylesheets(pluginDir)).sort()) {
    for (const reason of preflightSigns(await readFile(file, "utf8"))) {
      findings.push({ file: relative(pluginDir, file), reason });
    }
  }
  return findings;
}
