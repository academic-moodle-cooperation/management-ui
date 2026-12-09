import { useCallback, useEffect, useState } from "react";

/**
 * Gallery state lives in the URL, so a capture run can address one exact view:
 * `?theme=aurora&mode=dark&style=default&only=button&open=dialog&chrome=0`.
 * (`now` and `clock` are read by `determinism.ts` before anything renders.)
 */
export interface GallerySettings {
  /** Theme id from the shell's `plugins/themes/index.json`, or "default". */
  theme: string;
  mode: "light" | "dark";
  /** Style id; written to `data-style` on the root element. */
  style: string;
  /** Render only this section or fixture (an id such as "button"). */
  only: string | null;
  /** Open this overlay on load (an id such as "dialog"). */
  open: string | null;
  /** `false` hides the toolbar and the index, for clean captures. */
  chrome: boolean;
}

/**
 * Styles the switcher offers. A style is a stylesheet that changes shape and
 * measures of single components; the library ships none yet, so the only
 * entry is the default look. A style added later is listed here.
 */
export const STYLES: readonly { id: string; name: string }[] = [{ id: "default", name: "Default" }];

/** Parameters the gallery does not own but must keep when it rewrites the URL. */
const PASS_THROUGH = ["now", "clock"];

function read(): GallerySettings {
  const params = new URLSearchParams(window.location.search);
  return {
    theme: params.get("theme") ?? "default",
    mode: params.get("mode") === "dark" ? "dark" : "light",
    style: params.get("style") ?? "default",
    only: params.get("only"),
    open: params.get("open"),
    chrome: params.get("chrome") !== "0",
  };
}

function write(settings: GallerySettings) {
  const current = new URLSearchParams(window.location.search);
  const params = new URLSearchParams();
  if (settings.theme !== "default") params.set("theme", settings.theme);
  if (settings.mode !== "light") params.set("mode", settings.mode);
  if (settings.style !== "default") params.set("style", settings.style);
  if (settings.only) params.set("only", settings.only);
  if (settings.open) params.set("open", settings.open);
  if (!settings.chrome) params.set("chrome", "0");
  for (const key of PASS_THROUGH) {
    const value = current.get(key);
    if (value !== null) params.set(key, value);
  }
  const query = params.toString();
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
  );
}

export function useGallerySettings() {
  const [settings, setSettings] = useState<GallerySettings>(read);

  const update = useCallback((patch: Partial<GallerySettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  useEffect(() => {
    write(settings);
  }, [settings]);

  // Appearance and style are attributes on the root element, the same place
  // the shell puts them, so portalled overlays pick them up too.
  useEffect(() => {
    document.documentElement.classList.toggle("dark", settings.mode === "dark");
  }, [settings.mode]);

  useEffect(() => {
    document.documentElement.dataset["style"] = settings.style;
  }, [settings.style]);

  return [settings, update] as const;
}
