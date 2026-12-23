import type { AppConfig } from "@oc-mui/query";

/**
 * The load gates of the shell's three plugin paths (bundled, JAR,
 * `.local-plugins`). Pure: no React, no plugin manager, no plugin bundle, so
 * every rule here is unit-tested in `loadPlugins.test.ts`. `PluginInitializer`
 * wires them to the manager and the network.
 */

/**
 * Return the set of plugin namespaces that are enabled in config.
 *
 * The flat `app.enabledPlugins` list is the ship filter for whether a
 * namespace (bundled, JAR, or .local-plugins folder name) may load at all.
 * `config.plugins[<namespace>].enabled === false` switches a namespace off
 * without touching the list.
 *
 * Returning an empty set means "no filter" and keeps the dev workflow
 * of an empty/absent config working: everything the shell can see loads.
 */
export function getEnabledPluginNamespaces(config?: AppConfig): Set<string> {
  const list = config?.app?.enabledPlugins;
  if (!Array.isArray(list) || list.length === 0) return new Set();
  return new Set(list);
}

/**
 * Runtime switch per plugin slice: a plugin can be disabled without
 * touching `enabledPlugins` by setting `config.plugins[<namespace>].enabled: false`.
 * Missing or non-object slices default to enabled.
 */
export function isPluginEnabledAtRuntime(
  config: AppConfig | undefined,
  namespace: string,
): boolean {
  const slice = config?.plugins?.[namespace];
  if (!slice || typeof slice !== "object") return true;
  const enabled = (slice as { enabled?: unknown }).enabled;
  return enabled !== false;
}

/**
 * What the gates look at. The namespace comes from a different place on each
 * path: the `plugin.name` prefix for a bundled plugin, the `namespace` field of
 * `plugins.json` for a JAR entry, the folder name for a `.local-plugins` entry.
 * For the two remote paths it is known before the bundle is fetched, so a gated
 * entry is never downloaded.
 */
export interface GateEntry {
  namespace?: string | undefined;
  type?: string | undefined;
}

export interface RemotePluginEntry extends GateEntry {
  url: string;
}

/**
 * The tab's own deviations from the deployment's selection, read once per boot
 * from `sessionStorage` (written by the marketplace).
 */
export interface TabSelection {
  /** Namespaces that are present but switched off, treated as enabled. */
  previews: ReadonlySet<string>;
  /** Enabled namespaces that are skipped. A pause wins over a preview. */
  pauses: ReadonlySet<string>;
}

export const NO_TAB_SELECTION: TabSelection = { previews: new Set(), pauses: new Set() };

export type SkipReason =
  /** Paused in this tab. */
  | "paused"
  /** Not in `app.enabledPlugins` (the ship filter). */
  | "not-enabled"
  /** `config.plugins[<namespace>].enabled === false` (the runtime switch). */
  | "switched-off";

/**
 * Why `entry` may not load under `config`, or `undefined` when it may. A pause
 * skips the entry; otherwise a preview passes it; otherwise the ship filter and
 * then the runtime switch apply. An entry without a namespace has neither a
 * list entry nor a slice to look up, and passes.
 */
export function skipReason(
  entry: GateEntry,
  config: AppConfig | undefined,
  tab: TabSelection,
): SkipReason | undefined {
  const { namespace } = entry;
  if (namespace === undefined) return undefined;
  if (tab.pauses.has(namespace)) return "paused";
  if (tab.previews.has(namespace)) return undefined;
  const enabled = getEnabledPluginNamespaces(config);
  if (enabled.size > 0 && !enabled.has(namespace)) return "not-enabled";
  if (!isPluginEnabledAtRuntime(config, namespace)) return "switched-off";
  return undefined;
}

/**
 * Entries declared as config plugins: `type: config`, or the `config` namespace
 * of a `.local-plugins/config/` folder, whose files need not carry the type.
 */
export const isConfigEntry = (entry: GateEntry): boolean =>
  entry.type === "config" || entry.namespace === "config";

export interface PhasedLoadOptions<T extends RemotePluginEntry> {
  entries: readonly T[];
  /**
   * The merged config as it stands now. Read before phase 1 and again before
   * every phase-2 pass, so it sees what the plugins loaded so far contributed.
   */
  readConfig: () => AppConfig;
  /**
   * Fetch and register one batch. Must not resolve before every plugin in it
   * has finished initializing (including an async `initialize()`), or the next
   * read of the config misses what it contributes.
   */
  loadBatch: (batch: T[], phase: 1 | 2) => Promise<void>;
  tab: TabSelection;
  /** Called when `loadBatch` throws. The next pass runs regardless. */
  onBatchError: (error: unknown, batch: T[], phase: 1 | 2) => void;
}

export interface PhasedLoadResult<T> {
  /** Entries handed to `loadBatch`, pass by pass. */
  attempted: T[];
  /** Entries never handed to `loadBatch`, with the reason under the final config. */
  skipped: Array<{ entry: T; reason: SkipReason }>;
}

/**
 * The two-phase load shared by the JAR and `.local-plugins` paths.
 *
 * Phase 1 takes declared config plugins only. The merged config is not
 * complete until they have run, so anything loaded alongside them could not be
 * held to a switch they contribute.
 *
 * Phase 2 gates everything else against the re-merged config. It repeats until
 * a pass adds nothing, because a plugin that did not declare itself as config
 * may still contribute namespaces. Every pass adds at least one entry, so the
 * loop ends. A pass whose `loadBatch` throws is reported through
 * `onBatchError`; it does not end the loop.
 */
export async function loadInPhases<T extends RemotePluginEntry>({
  entries,
  readConfig,
  loadBatch,
  tab,
  onBatchError,
}: PhasedLoadOptions<T>): Promise<PhasedLoadResult<T>> {
  const attempted: T[] = [];
  const attemptedUrls = new Set<string>();

  const runPass = async (batch: T[], phase: 1 | 2) => {
    batch.forEach((entry) => {
      attempted.push(entry);
      attemptedUrls.add(entry.url);
    });
    if (batch.length === 0) return;
    try {
      await loadBatch(batch, phase);
    } catch (error) {
      onBatchError(error, batch, phase);
    }
  };

  const knownConfig = readConfig();
  await runPass(
    entries.filter((entry) => isConfigEntry(entry) && !skipReason(entry, knownConfig, tab)),
    1,
  );

  let skipped: Array<{ entry: T; reason: SkipReason }> = [];
  for (;;) {
    const config = readConfig();
    const batch: T[] = [];
    skipped = [];
    for (const entry of entries) {
      if (attemptedUrls.has(entry.url)) continue;
      const reason = skipReason(entry, config, tab);
      if (reason) skipped.push({ entry, reason });
      else batch.push(entry);
    }
    if (batch.length === 0) break;
    await runPass(batch, 2);
  }

  return { attempted, skipped };
}

/**
 * Start `start` for every item at once and hand each call a promise that
 * settles when the previous item's call has settled, so the calls can do their
 * slow part in parallel and their side effects one after another, in the order
 * of `items`. A call that throws, synchronously or not, ends up as a rejected
 * result and does not hold up the ones after it.
 */
export function settleInOrder<T, R>(
  items: readonly T[],
  start: (item: T, previous: Promise<void>) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  let previous: Promise<void> = Promise.resolve();
  const runs = items.map((item) => {
    const after = previous;
    const run = (async () => start(item, after))();
    previous = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  });
  return Promise.allSettled(runs);
}

// ─────────────────────────────────────────────────────────────────────────────
// Bundled plugins: the localStorage overrides of the (v1) marketplace's plugin
// explorer, keyed by plugin name.
// ─────────────────────────────────────────────────────────────────────────────

export interface PluginOverride {
  enabled: boolean;
  mode: "additive" | "replacement";
}

export interface PluginOverrides {
  version: 1;
  overrides: Record<string, PluginOverride>;
}

export const PLUGIN_OVERRIDES_STORAGE_KEY = "plugin_overrides";

/** Parse the stored overrides; anything unreadable counts as none. */
export function parsePluginOverrides(raw: string | null): PluginOverrides {
  const none: PluginOverrides = { version: 1, overrides: {} };
  if (!raw) return none;
  try {
    const parsed = JSON.parse(raw) as Partial<PluginOverrides> | null;
    if (parsed?.version !== 1 || !parsed.overrides || typeof parsed.overrides !== "object") {
      return none;
    }
    return { version: 1, overrides: parsed.overrides };
  } catch {
    return none;
  }
}

/** Plugin names an override switches off. */
export function namesDisabledByOverride(overrides: PluginOverrides): Set<string> {
  return new Set(
    Object.entries(overrides.overrides)
      .filter(([, override]) => !override.enabled)
      .map(([name]) => name),
  );
}

const splitPluginName = (name: string): { namespace: string; type: string } => {
  const [namespace, type] = name.split(":");
  return { namespace: namespace || "unknown", type: type || "unknown" };
};

/**
 * Plugins that an enabling override in `replacement` mode pushes out: the ones
 * of the same type in another namespace. Maps each pushed-out name to the
 * override's plugin name.
 */
export function namesReplacedByOverride(
  overrides: PluginOverrides,
  pluginNames: readonly string[],
): Map<string, string> {
  const replaced = new Map<string, string>();
  for (const [name, override] of Object.entries(overrides.overrides)) {
    if (!override.enabled || override.mode !== "replacement") continue;
    const { type, namespace } = splitPluginName(name);
    for (const candidate of pluginNames) {
      const other = splitPluginName(candidate);
      if (other.type === type && other.namespace !== namespace) replaced.set(candidate, name);
    }
  }
  return replaced;
}

export type BundledDecision =
  | { load: true; via: "gates" }
  | { load: true; via: "override"; mode: PluginOverride["mode"] }
  | { load: false; reason: SkipReason | "replaced" | "disabled-by-override" };

/**
 * Whether a bundled (non-config) plugin registers. A pause in this tab wins;
 * then a replacement-mode override for another plugin of the same type; then
 * an override for this plugin, either way, ahead of the config; and only then
 * the ship filter and the runtime switch (which a preview passes).
 */
export function decideBundledPlugin(
  pluginName: string,
  context: {
    config: AppConfig | undefined;
    tab: TabSelection;
    overrides: PluginOverrides;
    replaced: ReadonlyMap<string, string>;
  },
): BundledDecision {
  const namespace = pluginName.split(":")[0] ?? "";
  if (namespace && context.tab.pauses.has(namespace)) return { load: false, reason: "paused" };
  if (context.replaced.has(pluginName)) return { load: false, reason: "replaced" };
  const override = context.overrides.overrides[pluginName];
  if (override) {
    return override.enabled
      ? { load: true, via: "override", mode: override.mode }
      : { load: false, reason: "disabled-by-override" };
  }
  const reason = skipReason({ namespace }, context.config, context.tab);
  return reason ? { load: false, reason } : { load: true, via: "gates" };
}
