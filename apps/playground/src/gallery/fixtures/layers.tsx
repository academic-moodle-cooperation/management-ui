import { useEffect } from "react";

import { marks } from "../marks";
import { Row, Section } from "../Section";

import { usePluginSheet } from "./plugin-sheet";

/**
 * Not a component: a probe for the order of the cascade layers. It answers
 * where the layer `ui` of `@oc-mui/ui` sits, with rules of its own in that
 * layer, so it gives an answer before any component has a stylesheet there:
 *
 *   base < ui.parts < ui.style < plugins < utilities
 *
 * Every contender sets a value nothing else uses, so the computed value names
 * the winner. `scripts/check-caller-wins.mjs` reads the cases; the fixture is
 * a probe, which keeps it out of the captures and the dump of computed values.
 *
 * On a build that does not declare the layer `ui`, the probe's sheet is the
 * first to name it. A layer is ordered by its first mention, so there it comes
 * last and beats the plugin and the caller: those cases are reported as lost.
 */

// The rules a component's stylesheet and a style would hold.
const UI_SHEET = `
@layer ui.parts {
  .gallery-layer-probe {
    margin-top: 7px;
    color: rgb(11, 12, 13);
    background-color: rgb(21, 22, 23);
  }
}
@layer ui.style {
  .gallery-layer-probe-styled {
    color: rgb(14, 15, 16);
    background-color: rgb(24, 25, 26);
  }
}
`;

// A class only a plugin's stylesheet has. Assembled at runtime: the host's
// Tailwind scan must not see it.
const PLUGIN_CLASS = ["gallery", "layer", "plugin"].join("-");
const PLUGIN_SHEET = `.${PLUGIN_CLASS} { background-color: rgb(101, 102, 103); }`;

function useUiSheet() {
  useEffect(() => {
    const style = document.createElement("style");
    style.dataset["galleryLayerProbe"] = "";
    style.textContent = UI_SHEET;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);
}

const box = "inline-block px-3 py-2 text-xs";

export function LayersFixture() {
  useUiSheet();
  usePluginSheet(PLUGIN_SHEET);

  return (
    <Section id="layers" title="Layers (probe)">
      <Row label="ui.parts above base: the reset of margins does not reach a part">
        <p
          className={`gallery-layer-probe ${box}`}
          {...marks("parts-over-base", "layer", { "margin-top": "7px" })}
        >
          part
        </p>
      </Row>
      <Row label="ui.style above ui.parts">
        <p
          className={`gallery-layer-probe gallery-layer-probe-styled ${box}`}
          {...marks("style-over-parts", "layer", { color: "rgb(14, 15, 16)" })}
        >
          styled part
        </p>
      </Row>
      <Row label="A plugin's stylesheet above ui.parts and above ui.style">
        <p
          className={`gallery-layer-probe ${PLUGIN_CLASS} ${box}`}
          {...marks("plugin-over-parts", "plugin", { "background-color": "rgb(101, 102, 103)" })}
        >
          part, plugin class
        </p>
        <p
          className={`gallery-layer-probe gallery-layer-probe-styled ${PLUGIN_CLASS} ${box}`}
          {...marks("plugin-over-style", "plugin", { "background-color": "rgb(101, 102, 103)" })}
        >
          styled part, plugin class
        </p>
      </Row>
      <Row label="A caller's class above ui.parts and above ui.style">
        <p
          className={`gallery-layer-probe bg-[rgb(1,2,3)] ${box}`}
          {...marks("caller-over-parts", "caller", { "background-color": "rgb(1, 2, 3)" })}
        >
          part, caller class
        </p>
        <p
          className={`gallery-layer-probe gallery-layer-probe-styled bg-[rgb(1,2,3)] ${box}`}
          {...marks("caller-over-style", "caller", { "background-color": "rgb(1, 2, 3)" })}
        >
          styled part, caller class
        </p>
      </Row>
    </Section>
  );
}
