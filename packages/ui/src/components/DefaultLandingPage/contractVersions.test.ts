import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { CONTRACT_VERSIONS } from "./contractVersions";

const contractsPage = readFileSync(
  resolve(
    fileURLToPath(import.meta.url),
    "..",
    "..",
    "..",
    "..",
    "..",
    "..",
    "docs",
    "reference",
    "contracts.md",
  ),
  "utf8",
);

/** The `**Contract version…:** X.Y` stated in the section whose heading contains `title`. */
function documentedVersion(title: string): string | undefined {
  const section = contractsPage.split(/^## /m).find((s) => s.split("\n", 1)[0]?.includes(title));
  return /\*\*Contract version[^*]*\*\*\s*(\d+\.\d+)/.exec(section ?? "")?.[1];
}

describe("landing page contract versions", () => {
  it.each([
    ["manifest", "Plugin Manifest Contract"],
    ["runtimeApi", "Plugin Runtime API Contract"],
    ["theme", "Theme Contract"],
    ["config", "Config Contract"],
  ] as const)("%s matches docs/reference/contracts.md", (key, heading) => {
    expect(documentedVersion(heading)).toBeDefined();
    expect(CONTRACT_VERSIONS[key]).toBe(documentedVersion(heading));
  });
});
