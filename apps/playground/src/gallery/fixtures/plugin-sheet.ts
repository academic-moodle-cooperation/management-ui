import { useEffect } from "react";

/**
 * Loads `css` exactly the way the remote plugin loader loads a plugin's
 * stylesheet: as an `@import … layer(plugins)` inside a `<style>` element.
 */
export function usePluginSheet(css: string) {
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([css], { type: "text/css" }));
    const style = document.createElement("style");
    style.dataset["galleryPluginSheet"] = "";
    style.textContent = `@import url(${JSON.stringify(url)}) layer(plugins);`;
    document.head.appendChild(style);
    return () => {
      style.remove();
      URL.revokeObjectURL(url);
    };
  }, [css]);
}

/** A class name as it has to be written in a selector. */
export const escaped = (className: string) => className.replace(/[[\](),.]/g, "\\$&");
