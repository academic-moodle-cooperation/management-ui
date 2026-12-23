import React, { useEffect, useState } from "react";

import { registerPluginI18nNamespaces } from "@oc-mui/i18n";
import {
  createAppRegistryPlugin,
  createObjectRegistryPlugin,
  createRendererPlugin,
  usePluginManager,
  type Plugin,
  type PluginManager,
  readPluginPauses,
  readPluginPreviews,
} from "@oc-mui/plugin-system";
import type { AppConfig } from "@oc-mui/query";
import { getAppConfigSync } from "@oc-mui/query";
import { loadAndRegister } from "@oc-mui/remote-plugin-loader";
import { AppLoader } from "@oc-mui/ui/components";
import { deepMerge, logger } from "@oc-mui/utils";

import { loadAllAvailablePlugins } from "../bundledPlugins";
import {
  decideBundledPlugin,
  loadInPhases,
  namesDisabledByOverride,
  namesReplacedByOverride,
  parsePluginOverrides,
  PLUGIN_OVERRIDES_STORAGE_KEY,
  settleInOrder,
  type PluginOverrides,
  type RemotePluginEntry,
  type TabSelection,
} from "../loadPlugins";
import { loadJarPlugins } from "../services/jarPluginLoader";
import {
  loadLocalPluginsManifest,
  getLocalPluginFullUrl,
} from "../services/localPluginsManifest";
import { passesSharedDependencyGate } from "../services/sharedDepsGate";

/** Read the plugin explorer's overrides from localStorage. */
const readPluginOverrides = (): PluginOverrides => {
  try {
    return parsePluginOverrides(localStorage.getItem(PLUGIN_OVERRIDES_STORAGE_KEY));
  } catch {
    return parsePluginOverrides(null);
  }
};

/** What the JAR and .local-plugins manifests have in common. */
interface RemoteManifestEntry extends RemotePluginEntry {
  name: string;
  cssUrl?: string | undefined;
  localesUrl?: string | undefined;
  i18nNamespaces?: string[] | undefined;
  workspaceDependencies?: Record<string, string> | undefined;
}

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

interface PluginInitializerProps {
  children: React.ReactNode;
  config?: AppConfig; // Add config prop
}

/**
 * One load per manager. The effect below runs again whenever the merged config
 * changes, which every `app:config` overlay a plugin registers does, and on
 * React Strict Mode's second mount. Those runs wait for the load in flight
 * instead of starting another one, however long the load takes.
 */
const loadsInFlight = new WeakMap<PluginManager, Promise<void>>();

export const PluginInitializer: React.FC<PluginInitializerProps> = ({ children, config }) => {
  const manager = usePluginManager();
  const [pluginsReady, setPluginsReady] = useState(false);

  useEffect(() => {
    // If plugins are already ready, just sync local state
    if (manager.arePluginsReady) {
      setPluginsReady(true);
      return;
    }

    let didUnmount = false;

    const inFlight = loadsInFlight.get(manager);
    if (inFlight) {
      void inFlight.then(() => {
        if (!didUnmount) setPluginsReady(true);
      });
      return () => {
        didUnmount = true;
      };
    }

    const registeredPluginNames: string[] = [];
    const disabledByOverride: Plugin[] = [];

    const registerPluginLocales = (
      entries: Array<{ localesUrl?: string | undefined; i18nNamespaces?: string[] | undefined }>,
    ) => {
      entries.forEach((entry) => {
        if (entry.localesUrl && Array.isArray(entry.i18nNamespaces) && entry.i18nNamespaces.length > 0) {
          registerPluginI18nNamespaces(entry.i18nNamespaces, entry.localesUrl);
        }
      });
    };

    /**
     * Register a bundled plugin and wait for an async initialize(). A plugin
     * that throws or rejects is reported and the load goes on: one broken
     * plugin must not keep the ones after it from loading.
     */
    const registerBundledPlugin = async (plugin: Plugin) => {
      // Do not re-call initialize() when already registered (avoids duplicate
      // app/sidebar registration in Strict Mode)
      if (manager.plugins.has(plugin.name)) return;
      registeredPluginNames.push(plugin.name);
      try {
        await manager.register(plugin);
      } catch (error) {
        logger.warn(`PluginInitializer: Bundled plugin "${plugin.name}" failed to initialize`, {
          error: errorMessage(error),
        });
      }
    };

    /**
     * Load one batch of a remote path (JAR or .local-plugins). The bundles are
     * fetched in parallel but register in manifest order, so the `app:config`
     * overlays of one batch merge in a fixed order instead of the order the
     * fetches happen to finish in. Resolves once every plugin of the batch has
     * finished initializing.
     */
    const remoteBatchLoader =
      <T extends RemoteManifestEntry>(
        label: string,
        urlOf: (entry: T) => string,
        skipPluginNames: Set<string>,
      ) =>
      async (entries: T[], phase: 1 | 2) => {
        // Shared-runtime gate: refuse plugins that target an incompatible
        // shared-dependency major (see sharedDepsGate).
        const loadable = entries.filter(passesSharedDependencyGate);
        if (loadable.length === 0) return;
        registerPluginLocales(loadable);
        logger.info(`PluginInitializer: Loading ${label} batch (phase ${phase})`, {
          count: loadable.length,
        });
        const results = await settleInOrder(loadable, (entry, previous) =>
          loadAndRegister(urlOf(entry), manager, {
            ...(entry.cssUrl ? { cssUrl: entry.cssUrl } : {}),
            skipUrlValidation: true,
            skipPluginNames,
            registerAfter: previous,
          }),
        );
        results.forEach((result, index) => {
          const entry = loadable[index];
          if (!entry) return;
          if (result.status === "rejected") {
            logger.error(
              `PluginInitializer: Failed to load ${label} "${entry.name}" from ${entry.url}`,
              result.reason instanceof Error ? result.reason : new Error(String(result.reason)),
            );
          } else if (result.value.skipped && result.value.plugin) {
            disabledByOverride.push(result.value.plugin);
          } else if (!result.value.success) {
            // The plugin was fetched but loadAndRegister rejected it (e.g. no
            // default export). Surface it — otherwise the plugin silently never
            // registers and "why won't my plugin load?" is impossible to debug.
            logger.warn(`PluginInitializer: ${label} "${entry.name}" failed to load`, {
              url: entry.url,
              error: result.value.error,
            });
          }
        });
      };

    /** The two-phase load of one remote path, with its failures reported. */
    const loadRemotePath = async <T extends RemoteManifestEntry>(
      label: string,
      entries: T[],
      loadBatch: (batch: T[], phase: 1 | 2) => Promise<void>,
      tab: TabSelection,
    ) => {
      const { skipped } = await loadInPhases({
        entries,
        readConfig: () => getAppConfigSync(manager, config),
        loadBatch,
        tab,
        onBatchError: (error, batch, phase) => {
          logger.warn(
            `PluginInitializer: A ${label} batch failed (phase ${phase}); the next pass goes on`,
            { error: errorMessage(error), entries: batch.map((entry) => entry.name) },
          );
        },
      });
      if (skipped.length > 0) {
        logger.info(`PluginInitializer: ${label} entries not loaded`, {
          skipped: skipped.map(({ entry, reason }) => ({
            name: entry.name,
            namespace: entry.namespace,
            reason,
          })),
        });
      }
    };

    const initializePlugins = async () => {
      if (didUnmount) return;
      // Guard: another run may have already finished (e.g. Strict Mode race)
      if (manager.arePluginsReady) return;

      try {
        // 1. Create and register core plugins
        const objectRegistryPlugin = createObjectRegistryPlugin();
        const rendererPlugin = createRendererPlugin();
        const appRegistryPlugin = createAppRegistryPlugin();

        if (!manager.plugins.has(objectRegistryPlugin.name)) {
          manager.register(objectRegistryPlugin);
          registeredPluginNames.push(objectRegistryPlugin.name);
        }

        if (!manager.plugins.has(rendererPlugin.name)) {
          manager.register(rendererPlugin);
          registeredPluginNames.push(rendererPlugin.name);
        }

        if (!manager.plugins.has(appRegistryPlugin.name)) {
          manager.register(appRegistryPlugin);
          registeredPluginNames.push(appRegistryPlugin.name);
        }

        // 2. Load ALL available plugins without filtering first
        const allAvailablePlugins: Plugin[] = await loadAllAvailablePlugins();

        // 2b. Expose the full list for the Admin Marketplace's plugin explorer
        manager.addFunction("marketplace.getAllPlugins", () => allAvailablePlugins);

        // 3. Register config plugins first to establish configuration
        const configPlugins = allAvailablePlugins.filter((plugin) =>
          plugin.name.endsWith(":config"),
        );
        for (const plugin of configPlugins) {
          await registerBundledPlugin(plugin);
        }

        // 4. Get merged config from registry (now includes config plugin
        //    contributions). Uses the same layered merge order as
        //    `useAppConfig`: plugin defaults → shell base (fetched config.json)
        //    → runtime overlays. Keeping both sides in lockstep is what lets
        //    `config` pick up deployment-specific values even before the
        //    individual feature plugins get to run.
        const configDefaults = manager.getObjects<Partial<AppConfig>>("app:config:defaults");
        const configOverlays = manager.getObjects<Partial<AppConfig>>("app:config");
        const mergedConfig = deepMerge<AppConfig>(
          {} as AppConfig,
          ...configDefaults,
          { ...(config || {}) } as AppConfig,
          ...configOverlays,
        ) as AppConfig;

        // Make the effective runtime config visible via app:config so plugins
        // initialized later (e.g. navigation plugins) can read production JSON
        // values even when no dedicated config plugin contributes them.
        manager.registerObject("app:config", "runtime-config", mergedConfig);

        // 5. Get localStorage overrides for plugin enable/disable
        const overrides = readPluginOverrides();

        // 5b. Tab-scoped previews (treated as enabled at every gate below) and
        //     pauses (skipped at every gate below).
        const tab: TabSelection = {
          previews: new Set(readPluginPreviews()),
          pauses: new Set(readPluginPauses()),
        };
        if (tab.previews.size > 0) {
          logger.info("PluginInitializer: previewing plugins in this tab (sessionStorage)", {
            namespaces: [...tab.previews],
          });
        }
        if (tab.pauses.size > 0) {
          logger.info("PluginInitializer: pausing plugins in this tab (sessionStorage)", {
            namespaces: [...tab.pauses],
          });
        }
        const overrideCount = Object.keys(overrides.overrides).length;
        if (overrideCount > 0) {
          logger.info("PluginInitializer: Applying plugin overrides from localStorage", {
            overrideCount,
          });
        }

        // Plugin names explicitly disabled by the user. On the remote paths
        // the runtime name is only known once the bundle is fetched, so there
        // the override skips the registration, not the download.
        const disabledNames = namesDisabledByOverride(overrides);

        // 6. Filter and load remaining plugins with the merged configuration + overrides
        const remainingPlugins = allAvailablePlugins.filter(
          (plugin) => !plugin.name.endsWith(":config"),
        );
        const replaced = namesReplacedByOverride(
          overrides,
          remainingPlugins.map((plugin) => plugin.name),
        );

        for (const plugin of remainingPlugins) {
          const decision = decideBundledPlugin(plugin.name, {
            config: mergedConfig,
            tab,
            overrides,
            replaced,
          });
          if (!decision.load) {
            const by = decision.reason === "replaced" ? ` by "${replaced.get(plugin.name)}"` : "";
            logger.info(`PluginInitializer: Skipping "${plugin.name}" (${decision.reason}${by})`);
            continue;
          }
          const alreadyRegistered = manager.plugins.has(plugin.name);
          await registerBundledPlugin(plugin);
          if (decision.via === "override" && !alreadyRegistered) {
            logger.info(`PluginInitializer: Loaded "${plugin.name}" via override (${decision.mode} mode)`);
          }
        }

        // 7. Load JAR plugins from backend (same config drives plugins.json URL and script base)
        // In dev, skip JAR plugins whose scope is replaced by a .local-plugins manifest entry (replacesJarScopes)
        try {
          const localManifestForDedup =
            typeof import.meta !== "undefined" && import.meta.env.DEV
              ? await loadLocalPluginsManifest()
              : [];
          const replacedJarScopes = new Set(
            localManifestForDedup.flatMap((e) => e.replacesJarScopes ?? []),
          );
          const jarPlugins = await loadJarPlugins(mergedConfig);
          manager.addFunction("marketplace.getJarPlugins", () => jarPlugins);
          const jarPluginsToConsider =
            replacedJarScopes.size > 0
              ? jarPlugins.filter((p) => !replacedJarScopes.has(p.scope))
              : jarPlugins;
          if (jarPluginsToConsider.length > 0) {
            if (jarPluginsToConsider.length < jarPlugins.length) {
              logger.info("PluginInitializer: Skipping JAR plugin(s) replaced by .local-plugins", {
                skipped: jarPlugins.length - jarPluginsToConsider.length,
                replacedScopes: [...replacedJarScopes],
              });
            }
            await loadRemotePath(
              "JAR plugin",
              jarPluginsToConsider,
              remoteBatchLoader("JAR plugin", (entry) => entry.url, disabledNames),
              tab,
            );
          }
        } catch (error) {
          logger.warn("PluginInitializer: Loading JAR plugins failed", {
            error: errorMessage(error),
          });
        }

        // 8. Load .local-plugins/ from dev server manifest (dev only, no Marketplace required)
        // Two-phase load: first the config plugins (e.g. "config" namespace); then re-merge
        // config from manager (they may have registered app:config with more namespaces or
        // switched a slice off) and load remaining .local-plugins (e.g. org-a, org-b).
        try {
          const localManifest = await loadLocalPluginsManifest();
          if (localManifest.length > 0) {
            await loadRemotePath(
              ".local-plugins",
              localManifest,
              remoteBatchLoader(".local-plugins", getLocalPluginFullUrl, disabledNames),
              tab,
            );
          }
        } catch (error) {
          logger.warn("PluginInitializer: Loading .local-plugins failed", {
            error: errorMessage(error),
          });
        }

        // 9. Expose disabled plugins so the marketplace can still list them
        if (disabledByOverride.length > 0) {
          manager.addFunction("marketplace.getDisabledPlugins", () => disabledByOverride);
        }

        // 10. Mark plugins as ready in the manager
        manager.markPluginsAsReady();

        // 11. Update local state to render children
        if (!didUnmount) {
          setPluginsReady(true);
        }
      } catch (error) {
        logger.error(
          "PluginInitializer: Failed to initialize plugins",
          error instanceof Error ? error : new Error(String(error)),
        );
        if (!didUnmount) {
          setPluginsReady(true); // Still set to true to avoid an infinite loading state on error
        }
      }
    };

    loadsInFlight.set(manager, initializePlugins());

    return () => {
      didUnmount = true;
    };
  }, [manager, config]); // Removed pluginsReady to prevent dependency loop

  if (!pluginsReady) {
    return <AppLoader />;
  }

  return <>{children}</>;
};
