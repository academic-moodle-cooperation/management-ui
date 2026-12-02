import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createStore } from "@oc-mui/store";

describe("storedLayoutAtom", () => {
  beforeEach(() => {
    const data = new Map<string, string>([["episodes_layout", JSON.stringify("gallery")]]);
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => data.set(key, value),
        removeItem: (key: string) => data.delete(key),
      },
    });
    vi.resetModules();
  });

  afterEach(() => vi.unstubAllGlobals());

  it("returns the stored layout on the first read, before the atom mounts", async () => {
    // Without `getOnInit` the first read is `null` (the configured default),
    // so the table would paint the default layout and then jump.
    const { storedLayoutAtom } = await import("./useEpisodesLayout");
    expect(createStore().get(storedLayoutAtom)).toBe("gallery");
  });
});
