import { describe, expect, it, vi } from "vitest";

import type { AppConfig } from "@oc-mui/query";

import {
  decideBundledPlugin,
  isConfigEntry,
  loadInPhases,
  namesDisabledByOverride,
  namesReplacedByOverride,
  NO_TAB_SELECTION,
  parsePluginOverrides,
  settleInOrder,
  skipReason,
  type PluginOverrides,
  type TabSelection,
} from "./loadPlugins";

interface Overlay {
  enabledPlugins?: string[];
  plugins?: Record<string, { enabled?: unknown }>;
}

const makeConfig = ({ enabledPlugins = [], plugins = {} }: Overlay = {}): AppConfig =>
  ({ app: { enabledPlugins }, plugins }) as unknown as AppConfig;

const tabWith = ({
  previews = [],
  pauses = [],
}: {
  previews?: string[];
  pauses?: string[];
}): TabSelection => ({ previews: new Set(previews), pauses: new Set(pauses) });

describe("skipReason", () => {
  const config = makeConfig({
    enabledPlugins: ["acme", "reports"],
    plugins: { acme: { enabled: false } },
  });

  it("passes an entry without a namespace: it has nothing to look up", () => {
    expect(skipReason({}, makeConfig({ plugins: { legacy: { enabled: false } } }), NO_TAB_SELECTION)).toBe(
      undefined,
    );
  });

  it("skips a namespace that is not in app.enabledPlugins", () => {
    expect(skipReason({ namespace: "other" }, config, NO_TAB_SELECTION)).toBe("not-enabled");
  });

  it("treats an empty app.enabledPlugins as no filter", () => {
    expect(skipReason({ namespace: "other" }, makeConfig(), NO_TAB_SELECTION)).toBe(undefined);
  });

  it("skips a namespace whose slice says enabled: false", () => {
    expect(skipReason({ namespace: "acme" }, config, NO_TAB_SELECTION)).toBe("switched-off");
  });

  it("only takes enabled === false as switched off", () => {
    const loose = makeConfig({ plugins: { acme: { enabled: "false" } } });
    expect(skipReason({ namespace: "acme" }, loose, NO_TAB_SELECTION)).toBe(undefined);
  });

  it("lets a preview pass both the ship filter and the switch", () => {
    const tab = tabWith({ previews: ["acme", "other"] });
    expect(skipReason({ namespace: "acme" }, config, tab)).toBe(undefined);
    expect(skipReason({ namespace: "other" }, config, tab)).toBe(undefined);
  });

  it("lets a pause win over a preview", () => {
    const tab = tabWith({ previews: ["reports"], pauses: ["reports"] });
    expect(skipReason({ namespace: "reports" }, config, tab)).toBe("paused");
  });
});

describe("isConfigEntry", () => {
  it("recognises type config and the config namespace", () => {
    expect(isConfigEntry({ namespace: "settings", type: "config" })).toBe(true);
    expect(isConfigEntry({ namespace: "config" })).toBe(true);
    expect(isConfigEntry({ namespace: "settings", type: "app" })).toBe(false);
    expect(isConfigEntry({})).toBe(false);
  });
});

/**
 * A small stand-in for the manager and the network: loading an entry applies
 * its overlay to the config, optionally after a delay, as an async
 * initialize() of a config plugin would.
 */
interface Entry {
  url: string;
  namespace?: string;
  type?: string;
  overlay?: Overlay;
  initDelayMs?: number;
}

const harness = (base: Overlay, failPhase?: 1 | 2) => {
  const overlays: Overlay[] = [];
  const batches: Array<{ phase: 1 | 2; urls: string[] }> = [];
  const readConfig = () =>
    makeConfig(
      [base, ...overlays].reduce<Overlay>(
        (merged, layer) => ({
          enabledPlugins: layer.enabledPlugins ?? merged.enabledPlugins ?? [],
          plugins: { ...merged.plugins, ...layer.plugins },
        }),
        {},
      ),
    );
  const loadBatch = async (batch: Entry[], phase: 1 | 2) => {
    batches.push({ phase, urls: batch.map((entry) => entry.url) });
    if (phase === failPhase) throw new Error(`phase ${phase} broke`);
    await Promise.all(
      batch.map(async (entry) => {
        if (entry.initDelayMs) await new Promise((resolve) => setTimeout(resolve, entry.initDelayMs));
        if (entry.overlay) overlays.push(entry.overlay);
      }),
    );
  };
  return { batches, readConfig, loadBatch };
};

const run = (
  entries: Entry[],
  base: Overlay,
  { tab = NO_TAB_SELECTION, failPhase }: { tab?: TabSelection; failPhase?: 1 | 2 } = {},
) => {
  const world = harness(base, failPhase);
  const onBatchError = vi.fn();
  const result = loadInPhases({
    entries,
    readConfig: world.readConfig,
    loadBatch: world.loadBatch,
    tab,
    onBatchError,
  });
  return result.then((value) => ({
    ...value,
    batches: world.batches,
    onBatchError,
    attemptedUrls: value.attempted.map((entry) => entry.url),
    skippedReasons: Object.fromEntries(value.skipped.map(({ entry, reason }) => [entry.url, reason])),
  }));
};

const settings = (overlay: Overlay, extra: Partial<Entry> = {}): Entry => ({
  url: "settings.mjs",
  namespace: "settings",
  type: "config",
  overlay,
  ...extra,
});
const acme: Entry = { url: "acme.mjs", namespace: "acme", type: "app" };
const reports: Entry = { url: "reports.mjs", namespace: "reports", type: "app" };

describe("loadInPhases", () => {
  it("loads declared config plugins in phase 1 and the rest in phase 2", async () => {
    const { batches } = await run([acme, settings({}), reports], {
      enabledPlugins: ["settings", "acme", "reports"],
    });
    expect(batches).toEqual([
      { phase: 1, urls: ["settings.mjs"] },
      { phase: 2, urls: ["acme.mjs", "reports.mjs"] },
    ]);
  });

  it("holds phase 2 to a switch a config plugin contributes", async () => {
    const result = await run([acme, settings({ plugins: { acme: { enabled: false } } }), reports], {
      enabledPlugins: ["settings", "acme", "reports"],
    });
    expect(result.attemptedUrls).toEqual(["settings.mjs", "reports.mjs"]);
    expect(result.skippedReasons).toEqual({ "acme.mjs": "switched-off" });
  });

  it("waits for a config plugin that contributes its switch after an await", async () => {
    const result = await run(
      [settings({ plugins: { acme: { enabled: false } } }, { initDelayMs: 20 }), acme],
      { enabledPlugins: ["settings", "acme"] },
    );
    expect(result.attemptedUrls).toEqual(["settings.mjs"]);
  });

  it("lets a config plugin switch back on what config.json switched off", async () => {
    const result = await run([settings({ plugins: { acme: { enabled: true } } }), acme], {
      enabledPlugins: ["settings", "acme"],
      plugins: { acme: { enabled: false } },
    });
    expect(result.attemptedUrls).toEqual(["settings.mjs", "acme.mjs"]);
  });

  it("does not load a config plugin that is itself switched off", async () => {
    const result = await run([settings({ plugins: { acme: { enabled: false } } }), acme], {
      enabledPlugins: ["settings", "acme"],
      plugins: { settings: { enabled: false } },
    });
    expect(result.attemptedUrls).toEqual(["acme.mjs"]);
    expect(result.skippedReasons).toEqual({ "settings.mjs": "switched-off" });
  });

  it("loads a switched-off config plugin that is previewed in this tab, in phase 1", async () => {
    const result = await run([settings({ plugins: { acme: { enabled: false } } }), acme], {
      enabledPlugins: ["settings", "acme"],
      plugins: { settings: { enabled: false } },
    }, { tab: tabWith({ previews: ["settings"] }) });
    expect(result.batches).toEqual([{ phase: 1, urls: ["settings.mjs"] }]);
  });

  it("skips a paused config plugin, preview or not", async () => {
    const result = await run([settings({ plugins: { acme: { enabled: false } } }), acme], {
      enabledPlugins: ["settings", "acme"],
    }, { tab: tabWith({ previews: ["settings"], pauses: ["settings"] }) });
    expect(result.attemptedUrls).toEqual(["acme.mjs"]);
    expect(result.skippedReasons).toEqual({ "settings.mjs": "paused" });
  });

  it("follows a chain of contributed namespaces deeper than two passes", async () => {
    const result = await run(
      [
        { url: "d.mjs", namespace: "d" },
        { url: "c.mjs", namespace: "c", overlay: { enabledPlugins: ["a", "b", "c", "d"] } },
        { url: "b.mjs", namespace: "b", overlay: { enabledPlugins: ["a", "b", "c"] } },
        settings({ enabledPlugins: ["settings", "b"] }, { url: "a.mjs", namespace: "a" }),
      ],
      { enabledPlugins: ["a"] },
    );
    expect(result.batches).toEqual([
      { phase: 1, urls: ["a.mjs"] },
      { phase: 2, urls: ["b.mjs"] },
      { phase: 2, urls: ["c.mjs"] },
      { phase: 2, urls: ["d.mjs"] },
    ]);
  });

  it("loads in phase 2 a config plugin whose namespace another config plugin enables", async () => {
    const late: Entry = { url: "late.mjs", namespace: "late", type: "config" };
    const result = await run([late, settings({ enabledPlugins: ["settings", "late"] })], {
      enabledPlugins: ["settings"],
    });
    expect(result.batches).toEqual([
      { phase: 1, urls: ["settings.mjs"] },
      { phase: 2, urls: ["late.mjs"] },
    ]);
  });

  it("reports a pass that throws and goes on with the next one", async () => {
    const result = await run([settings({ plugins: { acme: { enabled: false } } }), acme, reports], {
      enabledPlugins: ["settings", "acme", "reports"],
    }, { failPhase: 1 });
    expect(result.onBatchError).toHaveBeenCalledTimes(1);
    expect(result.onBatchError).toHaveBeenCalledWith(expect.any(Error), [expect.objectContaining({ url: "settings.mjs" })], 1);
    // The overlay never arrived, so acme is not switched off.
    expect(result.batches.at(-1)).toEqual({ phase: 2, urls: ["acme.mjs", "reports.mjs"] });
  });

  it("does not hand an entry to loadBatch twice", async () => {
    const result = await run([settings({ enabledPlugins: ["settings", "acme"] }), acme], {
      enabledPlugins: ["settings"],
    });
    expect(result.attemptedUrls).toEqual(["settings.mjs", "acme.mjs"]);
  });

  it("loads an entry without a namespace in phase 2", async () => {
    const result = await run([{ url: "legacy.mjs" }], {
      enabledPlugins: ["settings"],
      plugins: { legacy: { enabled: false } },
    });
    expect(result.batches).toEqual([{ phase: 2, urls: ["legacy.mjs"] }]);
  });

  it("keys the gates on the manifest's namespace, not on the file the module comes from", async () => {
    // What the module calls itself once fetched (here: "other:app") is not
    // known to the gates; only the manifest's namespace is.
    const entry: Entry = { url: "other.mjs", namespace: "acme" };
    const result = await run([entry], {
      enabledPlugins: ["acme"],
      plugins: { other: { enabled: false } },
    });
    expect(result.attemptedUrls).toEqual(["other.mjs"]);
  });
});

describe("settleInOrder", () => {
  it("starts every call at once", async () => {
    const started: string[] = [];
    const pending = settleInOrder(["a", "b", "c"], async (item) => {
      started.push(item);
      await new Promise((resolve) => setTimeout(resolve, 5));
      return item;
    });
    expect(started).toEqual(["a", "b", "c"]);
    await pending;
  });

  it("runs the side effects in item order, whatever order the slow parts finish in", async () => {
    const delays: Record<string, number> = { first: 30, second: 0, third: 10 };
    const applied: string[] = [];
    const results = await settleInOrder(Object.keys(delays), async (item, previous) => {
      await new Promise((resolve) => setTimeout(resolve, delays[item]));
      await previous;
      applied.push(item);
      return item;
    });
    expect(applied).toEqual(["first", "second", "third"]);
    expect(results.map((result) => result.status)).toEqual(["fulfilled", "fulfilled", "fulfilled"]);
  });

  it("does not let a failing call hold up the ones after it", async () => {
    const applied: string[] = [];
    const results = await settleInOrder(["sync-throw", "reject", "ok"], async (item, previous) => {
      if (item === "sync-throw") throw new Error("thrown");
      await previous;
      if (item === "reject") return Promise.reject(new Error("rejected"));
      applied.push(item);
      return item;
    });
    expect(applied).toEqual(["ok"]);
    expect(results.map((result) => result.status)).toEqual(["rejected", "rejected", "fulfilled"]);
  });
});

describe("plugin overrides", () => {
  const overrides = (entries: PluginOverrides["overrides"]): PluginOverrides => ({
    version: 1,
    overrides: entries,
  });

  it("reads nothing from missing, broken or foreign data", () => {
    const none = { version: 1, overrides: {} };
    expect(parsePluginOverrides(null)).toEqual(none);
    expect(parsePluginOverrides("{not json")).toEqual(none);
    expect(parsePluginOverrides(JSON.stringify({ version: 2, overrides: { "a:b": {} } }))).toEqual(none);
    expect(parsePluginOverrides(JSON.stringify({ version: 1 }))).toEqual(none);
    expect(parsePluginOverrides("null")).toEqual(none);
  });

  it("reads stored overrides", () => {
    const stored = overrides({ "acme:app": { enabled: false, mode: "additive" } });
    expect(parsePluginOverrides(JSON.stringify(stored))).toEqual(stored);
  });

  it("collects the names an override switches off", () => {
    const stored = overrides({
      "acme:app": { enabled: false, mode: "additive" },
      "org:footer": { enabled: true, mode: "replacement" },
    });
    expect(namesDisabledByOverride(stored)).toEqual(new Set(["acme:app"]));
  });

  it("lets a replacement override push out the same type from other namespaces only", () => {
    const names = ["core:footer", "org:footer", "core:header"];
    expect(
      namesReplacedByOverride(overrides({ "org:footer": { enabled: true, mode: "replacement" } }), names),
    ).toEqual(new Map([["core:footer", "org:footer"]]));
    expect(
      namesReplacedByOverride(overrides({ "org:footer": { enabled: true, mode: "additive" } }), names).size,
    ).toBe(0);
    expect(
      namesReplacedByOverride(overrides({ "org:footer": { enabled: false, mode: "replacement" } }), names)
        .size,
    ).toBe(0);
  });
});

describe("decideBundledPlugin", () => {
  const config = makeConfig({
    enabledPlugins: ["core", "episodes"],
    plugins: { episodes: { enabled: false } },
  });
  const decide = (
    name: string,
    {
      tab = NO_TAB_SELECTION,
      stored = {},
      replaced = new Map<string, string>(),
    }: {
      tab?: TabSelection;
      stored?: PluginOverrides["overrides"];
      replaced?: Map<string, string>;
    } = {},
  ) => decideBundledPlugin(name, { config, tab, overrides: { version: 1, overrides: stored }, replaced });

  it("applies the ship filter and the runtime switch without an override", () => {
    expect(decide("core:app")).toEqual({ load: true, via: "gates" });
    expect(decide("series:app")).toEqual({ load: false, reason: "not-enabled" });
    expect(decide("episodes:app")).toEqual({ load: false, reason: "switched-off" });
  });

  it("lets a preview pass the switch", () => {
    expect(decide("episodes:app", { tab: tabWith({ previews: ["episodes"] }) })).toEqual({
      load: true,
      via: "gates",
    });
  });

  it("lets an override decide ahead of the config, either way", () => {
    expect(decide("episodes:app", { stored: { "episodes:app": { enabled: true, mode: "additive" } } })).toEqual({
      load: true,
      via: "override",
      mode: "additive",
    });
    expect(decide("core:app", { stored: { "core:app": { enabled: false, mode: "additive" } } })).toEqual({
      load: false,
      reason: "disabled-by-override",
    });
  });

  it("lets a disabling override win over a preview", () => {
    expect(
      decide("episodes:app", {
        tab: tabWith({ previews: ["episodes"] }),
        stored: { "episodes:app": { enabled: false, mode: "additive" } },
      }),
    ).toEqual({ load: false, reason: "disabled-by-override" });
  });

  it("lets a pause win over an enabling override, and a replacement too", () => {
    const stored = { "core:app": { enabled: true, mode: "additive" as const } };
    expect(decide("core:app", { stored, tab: tabWith({ pauses: ["core"] }) })).toEqual({
      load: false,
      reason: "paused",
    });
    expect(decide("core:app", { stored, replaced: new Map([["core:app", "org:app"]]) })).toEqual({
      load: false,
      reason: "replaced",
    });
  });
});
