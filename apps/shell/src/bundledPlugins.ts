import type { Plugin } from "@oc-mui/plugin-system";
import * as AllPlugins from "@oc-mui/plugins";
import { logger } from "@oc-mui/utils";

const isPlugin = (module: unknown): module is Plugin =>
  module !== null &&
  typeof module === "object" &&
  "name" in module &&
  "version" in module &&
  "activate" in module &&
  "deactivate" in module;

/**
 * Load all plugins bundled with the shell. Filtering by `app.enabledPlugins`
 * happens later in `PluginInitializer`, after the merged config is known
 * (the gates live in `loadPlugins.ts`), so this helper stays intentionally
 * minimal.
 */
export const loadAllAvailablePlugins = async (): Promise<Plugin[]> => {
  try {
    const allModules = Object.values(AllPlugins);
    return allModules.filter(isPlugin);
  } catch (error) {
    logger.error(
      "CRITICAL ERROR in loadAllAvailablePlugins",
      error instanceof Error ? error : new Error(String(error)),
    );
    throw error;
  }
};
