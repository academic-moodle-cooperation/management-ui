/**
 * Load a remote ES module by URL and register it with the PluginManager.
 *
 * Fetches the module, transforms bare imports to use window.__SHARED_MODULES__,
 * imports via blob URL, injects CSS if present, registers GraphQL fragments, and
 * registers the plugin. Used by the core for JAR plugins and by the marketplace
 * for registry/local plugins (caller must validate URL and version when required).
 */

import {
  fragmentRegistry,
  type Plugin,
  type PluginManager,
  type RegisteredFragment,
} from "@oc-mui/plugin-system";
import { logger } from "@oc-mui/utils";

import { verifyIntegrity } from "./integrity";
import { transformModuleSource } from "./transform";

const remoteLoaderLogger = logger.child({ component: "RemotePluginLoader" });

/** Options for loadAndRegister. */
export interface LoadOptions {
  /** When true, bypass HTTP and module cache (e.g. for dev). */
  forceReload?: boolean;
  /** Optional explicit CSS URL when the stylesheet name does not match the module name. */
  cssUrl?: string;
  /**
   * When true, caller has already validated the URL (e.g. core for JAR URLs).
   * The package does not perform URL validation; this is for API clarity.
   */
  skipUrlValidation?: boolean;
  /**
   * Plugin names that should NOT be registered even if loaded successfully.
   * The plugin object is still returned in `LoadResult.plugin` so the caller
   * can keep it for discovery (e.g. marketplace "disabled" list).
   */
  skipPluginNames?: Set<string>;
  /**
   * SRI-style integrity string (`sha256-|sha384-|sha512-<base64>`) the fetched
   * bundle bytes must match. Verified on the raw bytes before any transform or
   * import — a mismatch (or a malformed value) aborts the load. When set, the
   * *registry* decides which code runs, not the host serving the bundle.
   */
  integrity?: string;
  /**
   * Hold the plugin's side effects (GraphQL fragments, stylesheet,
   * `manager.register`) until this promise settles. The bundle is still fetched
   * and imported straight away. A caller that loads several plugins in parallel
   * passes each one the previous one's result to register them in a fixed
   * order, whatever order their fetches finish in. A rejection only ends the
   * wait.
   */
  registerAfter?: Promise<unknown>;
}

/** Result of loading a plugin. */
export interface LoadResult {
  success: boolean;
  pluginId?: string;
  error?: string;
  warnings: string[];
  /** True when the plugin was loaded but NOT registered because its name was in skipPluginNames. */
  skipped?: boolean;
  /** The loaded Plugin object (always set on success, even when skipped). */
  plugin?: Plugin;
}

/** Loaded module shape: default plugin and optional injected fragments. */
interface LoadedModule {
  default: Plugin;
  __injected_fragments__?: Array<Omit<RegisteredFragment, "pluginId">>;
}

/**
 * Load an ES module from a URL with import transformation.
 */
async function loadWithTransformation(
  url: string,
  forceReload: boolean,
  integrity?: string,
): Promise<LoadedModule> {
  const sharedModules = (window as unknown as { __SHARED_MODULES__?: Record<string, unknown> })
    .__SHARED_MODULES__;
  if (!sharedModules) {
    remoteLoaderLogger.error(
      "window.__SHARED_MODULES__ is not available. Call exposeSharedModules() in the host app.",
    );
    throw new Error(
      "Shared modules not available. The host app must call exposeSharedModules() first.",
    );
  }

  const isDev =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

  let response: Response;
  try {
    if (forceReload || isDev) {
      const cacheBustUrl = url.includes("?") ? `${url}&_t=${Date.now()}` : `${url}?_t=${Date.now()}`;
      response = await fetch(cacheBustUrl, { cache: "no-store" });
    } else {
      response = await fetch(url, { cache: "default" });
    }
  } catch (error) {
    remoteLoaderLogger.error("Fetch error", error instanceof Error ? error : new Error(String(error)));
    try {
      response = await fetch(url);
    } catch (retryError) {
      throw new Error(
        `Failed to fetch plugin: ${retryError instanceof Error ? retryError.message : String(retryError)}`,
      );
    }
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch plugin: ${response.status} ${response.statusText}`);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("text/html")) {
    throw new Error(
      "Plugin URL returned HTML (404 or SPA fallback). Ensure the plugin .mjs is served at this path.",
    );
  }

  // Read raw bytes first: integrity is verified on the exact artifact as
  // fetched, before our own (trusted) import transform touches the source.
  const rawBytes = await response.arrayBuffer();
  if (integrity !== undefined) {
    const check = await verifyIntegrity(rawBytes, integrity);
    if (!check.ok) {
      throw new Error(
        `Integrity check failed for ${url}: expected ${integrity}, fetched content is ${check.actual}. ` +
          "The served bundle does not match the pinned build — refusing to execute it.",
      );
    }
    remoteLoaderLogger.debug(`Integrity verified for ${url}`, { integrity });
  }

  const source = new TextDecoder().decode(rawBytes);
  const transformed = transformModuleSource(source, url);

  const isDevForBlob =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  const uniqueMarker =
    forceReload || isDevForBlob
      ? `\n// Module loaded at ${Date.now()}-${Math.random().toString(36).slice(7)}\n`
      : `\n// Module version: ${url}\n`;
  const blob = new Blob([transformed + uniqueMarker], { type: "application/javascript" });
  const blobUrl = URL.createObjectURL(blob);

  try {
    const module = await import(/* @vite-ignore */ blobUrl);
    return module as LoadedModule;
  } catch (error) {
    remoteLoaderLogger.error("Import failed", error instanceof Error ? error : new Error(String(error)));
    throw error;
  } finally {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
  }
}

/**
 * Load a remote plugin by URL and register it with the manager.
 *
 * Caller is responsible for URL validation and version checks when required
 * (e.g. marketplace validates registry/local URLs before calling).
 *
 * @param url - URL to the plugin .mjs file
 * @param manager - PluginManager to register the plugin with
 * @param options - Optional forceReload and skipUrlValidation (validation is caller's responsibility)
 * @returns LoadResult with success status and any errors/warnings
 */
export async function loadAndRegister(
  url: string,
  manager: PluginManager,
  options?: LoadOptions,
): Promise<LoadResult> {
  const warnings: string[] = [];
  const forceReload = options?.forceReload ?? false;

  try {
    remoteLoaderLogger.debug(`Loading plugin from ${url}`, { forceReload });
    const module = await loadWithTransformation(url, forceReload, options?.integrity);

    const remotePlugin: Plugin = module.default;
    if (!remotePlugin || typeof remotePlugin.initialize !== "function") {
      return {
        success: false,
        error:
          "Invalid plugin format: must export a default plugin object with initialize method",
        warnings,
      };
    }

    // If the caller asked to skip this plugin (e.g. disabled by user override),
    // return the Plugin object without registering, injecting CSS, or fragments.
    if (options?.skipPluginNames?.has(remotePlugin.name)) {
      remoteLoaderLogger.info(`Skipping registration of "${remotePlugin.name}" — disabled by override`, { url });
      return { success: true, pluginId: remotePlugin.name, plugin: remotePlugin, skipped: true, warnings };
    }

    if (options?.registerAfter) {
      await options.registerAfter.then(
        () => undefined,
        () => undefined,
      );
    }

    const fragments = module.__injected_fragments__;
    if (fragments && Array.isArray(fragments) && fragments.length > 0) {
      remoteLoaderLogger.debug(`Registering ${fragments.length} GraphQL fragment(s) from plugin`);
      fragmentRegistry.registerAll(fragments, remotePlugin.name);
    }

    try {
      const cssPath = options?.cssUrl ?? url.replace(/\.mjs$/, ".css");
      if (cssPath !== url) {
        const baseUrl =
          typeof window !== "undefined"
            ? new URL(url, window.location.href).href
            : url;
        const cssUrl = new URL(cssPath, baseUrl).href;
        const styleId = `plugin-css-${remotePlugin.name.replace(/[^a-z0-9]/gi, "-")}`;
        document.getElementById(styleId)?.remove();
        // Load the plugin's stylesheet into the `plugins` cascade layer, which
        // the host declares between Tailwind's `base` and `utilities` (see
        // @oc-mui/ui's globals.css for the full rationale). Above `base`, the
        // plugin's own utilities beat the preflight reset; below `utilities`,
        // the host's classes keep precedence where names collide, so a plugin
        // sheet can never hide host chrome. Plugins escalate their own
        // responsive variants with `!important` when needed. The `layer`
        // attribute on <link> isn't shipped in browsers yet, so we use a
        // <style> with `@import … layer()`, which is widely supported.
        const style = document.createElement("style");
        style.id = styleId;
        style.textContent = `@import url(${JSON.stringify(cssUrl)}) layer(plugins);`;
        document.head.appendChild(style);
        remoteLoaderLogger.debug(
          `Loaded CSS for plugin "${remotePlugin.name}" into @layer plugins from ${cssUrl}`,
        );
      }
    } catch (cssError) {
      const err = cssError instanceof Error ? cssError : new Error(String(cssError));
      remoteLoaderLogger.debug(`CSS not available for plugin "${remotePlugin.name}": ${err.message}`);
    }

    // An async initialize() returns a promise. Wait for it: a config plugin
    // that registers its overlay after an await must have done so before the
    // caller re-merges the config. The plugin is registered by then either way,
    // so a rejection is reported as a warning, not as a failed load.
    const registration = manager.register(remotePlugin) as Promise<void> | undefined;
    if (registration) {
      try {
        await registration;
      } catch (initError) {
        const message = initError instanceof Error ? initError.message : String(initError);
        remoteLoaderLogger.warn(`Async initialize() of plugin "${remotePlugin.name}" failed: ${message}`, {
          url,
          pluginId: remotePlugin.name,
        });
        warnings.push(`initialize() rejected: ${message}`);
      }
    }
    remoteLoaderLogger.info(`Successfully loaded plugin "${remotePlugin.name}"`, {
      url,
      pluginId: remotePlugin.name,
    });

    return { success: true, pluginId: remotePlugin.name, plugin: remotePlugin, warnings };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    remoteLoaderLogger.error(`Failed to load plugin from ${url}`, error instanceof Error ? error : new Error(errorMessage), { url });

    let helpfulError = errorMessage;
    if (errorMessage.includes("Failed to resolve module specifier")) {
      const moduleMatch = errorMessage.match(/module specifier "([^"]+)"/);
      if (moduleMatch?.[1]) {
        const moduleName = moduleMatch[1];
        const available = [
          "react",
          "react-dom",
          "react/jsx-runtime",
          "lucide-react",
          "@oc-mui/plugin-system",
          "@oc-mui/ui/components",
          "@oc-mui/ui/components/icons",
          "@oc-mui/ui/lib",
          "@oc-mui/ui/lib/utils",
          "@oc-mui/query",
          "@oc-mui/router",
          "@oc-mui/utils",
          "@oc-mui/i18n",
        ];
        if (!available.some((m) => moduleName === m || moduleName.startsWith(m + "/"))) {
          helpfulError = `Module "${moduleName}" is not available. Available: ${available.join(", ")}. Add it to your plugin's dependencies to bundle it.`;
        } else {
          helpfulError = `Module "${moduleName}" should be available. Restart the Management UI after updates.`;
        }
      }
    }

    return {
      success: false,
      error: `Failed to load plugin: ${helpfulError}`,
      warnings,
    };
  }
}

/**
 * Check if a URL is same-origin (for JAR/backend-derived URLs).
 * Can be used by the core when skipUrlValidation is true to ensure URLs are trusted.
 */
export function isSameOriginUrl(url: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const parsed = new URL(url, window.location.href);
    return parsed.origin === window.location.origin;
  } catch {
    return false;
  }
}
