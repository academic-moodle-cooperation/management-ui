import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createObjectRegistryPlugin, createPluginManager, type PluginManager } from "@oc-mui/plugin-system";

import { loadAndRegister } from "./loadAndRegister";

/**
 * Node cannot import `blob:` URLs, so the tests hand the loader a `data:` URL
 * instead and serve each module's source through a stubbed `fetch`.
 */
const sources = new Map<string, string>();
const fetchDelays = new Map<string, number>();

const serve = (url: string, source: string, delayMs = 0) => {
  sources.set(url, source);
  fetchDelays.set(url, delayMs);
};

const moduleUrl = (file: string) => `https://plugins.test/${file}.mjs`;

const configPluginSource = (name: string, body: string) => `export default {
  name: ${JSON.stringify(name)},
  version: "1.0.0",
  ${body},
  activate() {},
  deactivate() {},
};`;

let manager: PluginManager;

beforeEach(() => {
  sources.clear();
  fetchDelays.clear();
  (window as unknown as { __SHARED_MODULES__: Record<string, unknown> }).__SHARED_MODULES__ = {};
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    // The loader only creates object URLs for the module it is about to import.
    const text = (blob as Blob & { __text?: string }).__text ?? "";
    return `data:text/javascript,${encodeURIComponent(text)}`;
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const OriginalBlob = globalThis.Blob;
  vi.stubGlobal(
    "Blob",
    class extends OriginalBlob {
      __text: string;
      constructor(parts: BlobPart[], options?: BlobPropertyBag) {
        super(parts, options);
        this.__text = parts.map(String).join("");
      }
    },
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = input.replace(/[?&]_t=\d+$/, "");
      const source = sources.get(url);
      const delay = fetchDelays.get(url) ?? 0;
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      if (source === undefined) return new Response("not found", { status: 404 });
      return new Response(source, { status: 200, headers: { "content-type": "text/javascript" } });
    }),
  );
  manager = createPluginManager();
  manager.register(createObjectRegistryPlugin());
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("loadAndRegister", () => {
  it("waits for an async initialize() before it resolves", async () => {
    serve(
      moduleUrl("settings"),
      configPluginSource(
        "settings:config",
        `async initialize(manager) {
          await new Promise((resolve) => setTimeout(resolve, 30));
          manager.registerObject("app:config", "settings:overlay", { plugins: { acme: { enabled: false } } });
        }`,
      ),
    );

    const result = await loadAndRegister(moduleUrl("settings"), manager, { cssUrl: moduleUrl("settings") });

    expect(result.success).toBe(true);
    expect(manager.getObjects("app:config")).toEqual([{ plugins: { acme: { enabled: false } } }]);
  });

  it("reports a rejected async initialize() as a warning, with the plugin still registered", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    serve(
      moduleUrl("broken"),
      configPluginSource(
        "broken:config",
        `async initialize() {
          await Promise.resolve();
          throw new Error("backend unreachable");
        }`,
      ),
    );

    const result = await loadAndRegister(moduleUrl("broken"), manager, { cssUrl: moduleUrl("broken") });

    expect(result.success).toBe(true);
    expect(result.warnings).toEqual(["initialize() rejected: backend unreachable"]);
    expect(manager.plugins.has("broken:config")).toBe(true);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('[WARN] Async initialize() of plugin "broken:config" failed: backend unreachable'),
      expect.anything(),
    );
  });

  it("reports a synchronously throwing initialize() as a failed load", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    serve(
      moduleUrl("broken"),
      configPluginSource("broken:config", `initialize() { throw new Error("bad manifest"); }`),
    );

    const result = await loadAndRegister(moduleUrl("broken"), manager, { cssUrl: moduleUrl("broken") });

    expect(result.success).toBe(false);
    expect(result.error).toContain("bad manifest");
    expect(manager.plugins.has("broken:config")).toBe(false);
    expect(manager.currentPlugin).toBeUndefined();
  });

  it("registers after `registerAfter` settles, whatever order the fetches finish in", async () => {
    const overlay = (name: string, enabled: boolean) =>
      configPluginSource(
        `${name}:config`,
        `initialize(manager) {
          manager.registerObject("app:config", "overlay", { plugins: { acme: { enabled: ${enabled} } } });
        }`,
      );
    // The first plugin in manifest order is the slower one to fetch.
    serve(moduleUrl("first"), overlay("first", false), 40);
    serve(moduleUrl("second"), overlay("second", true));

    const first = loadAndRegister(moduleUrl("first"), manager, { cssUrl: moduleUrl("first") });
    const second = loadAndRegister(moduleUrl("second"), manager, {
      cssUrl: moduleUrl("second"),
      registerAfter: first,
    });
    await Promise.all([first, second]);

    expect(manager.getObjects("app:config")).toEqual([
      { plugins: { acme: { enabled: false } } },
      { plugins: { acme: { enabled: true } } },
    ]);
  });

  it("still registers when the plugin it waits for fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    serve(moduleUrl("second"), configPluginSource("second:app", "initialize() {}"));

    const first = loadAndRegister(moduleUrl("missing"), manager);
    const second = await loadAndRegister(moduleUrl("second"), manager, {
      cssUrl: moduleUrl("second"),
      registerAfter: first,
    });

    expect((await first).success).toBe(false);
    expect(second.success).toBe(true);
    expect(manager.plugins.has("second:app")).toBe(true);
  });
});
