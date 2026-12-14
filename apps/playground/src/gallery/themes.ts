import { useEffect } from "react";

/**
 * The shipped example themes, read straight from the shell's public theme
 * directory so the gallery can never drift from what the shell offers. Globs
 * instead of imports: the files live in another app's `public/` folder and
 * are data here, not modules.
 */
interface ThemeEntry {
  id: string;
  name: string;
}

const indexModules = import.meta.glob<{ themes: ThemeEntry[] }>(
  "../../../shell/public/plugins/themes/index.json",
  { eager: true, import: "default" },
);

const themeUrls = import.meta.glob<string>("../../../shell/public/plugins/themes/*.css", {
  eager: true,
  query: "?url",
  import: "default",
});

const urlById = new Map(
  Object.entries(themeUrls).map(([path, url]) => [
    path.slice(path.lastIndexOf("/") + 1, -".css".length),
    url,
  ]),
);

export const THEMES: ThemeEntry[] = [
  { id: "default", name: "Default" },
  ...(Object.values(indexModules)[0]?.themes ?? [])
    .filter((theme) => urlById.has(theme.id))
    .map(({ id, name }) => ({ id, name })),
];

/**
 * Applies a theme the way the shell does: one `<link data-theme>` on top of
 * the defaults. `data-theme-ready` on the root element tells a capture script
 * that the sheet has arrived.
 */
export function useTheme(themeId: string) {
  useEffect(() => {
    const root = document.documentElement;
    document.querySelectorAll("link[data-theme]").forEach((element) => element.remove());
    const href = urlById.get(themeId);
    if (!href) {
      root.dataset["themeReady"] = "default";
      return;
    }
    delete root.dataset["themeReady"];
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset["theme"] = themeId;
    link.addEventListener("load", () => {
      root.dataset["themeReady"] = themeId;
    });
    document.head.appendChild(link);
  }, [themeId]);
}
