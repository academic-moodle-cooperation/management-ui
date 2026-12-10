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

// A plugin's stylesheet that tries to write into the host's layer `ui`. The
// loader nests the whole sheet inside `plugins`, so the question is where the
// block lands. Two layers of the sheet set the same property, the one named
// `ui` last:
//
//   - the block stays inside `plugins`: both are layers of the sheet, the
//     later one wins, the value of the `ui` block shows;
//   - the block reaches the host's `ui`: that layer is below `plugins`, so the
//     sheet's other layer wins.
const REACH_CLASS = ["gallery", "layer", "reach"].join("-");
const REACH_SHEET = `
@layer gallery-probe-first, ui;
@layer gallery-probe-first { .${REACH_CLASS} { background-color: rgb(111, 112, 113); } }
@layer ui { .${REACH_CLASS} { background-color: rgb(121, 122, 123); } }
`;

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
  usePluginSheet(REACH_SHEET);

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
      <Row label="A block @layer ui in a plugin's stylesheet stays inside plugins">
        <p
          className={`${REACH_CLASS} ${box}`}
          {...marks("plugin-ui-block-stays-in-plugins", "layer", {
            "background-color": "rgb(121, 122, 123)",
          })}
        >
          plugin sheet with a block named ui
        </p>
        <p
          className={`gallery-layer-probe gallery-layer-probe-styled ${REACH_CLASS} ${box}`}
          {...marks("plugin-ui-block-over-style", "layer", {
            "background-color": "rgb(121, 122, 123)",
          })}
        >
          styled part, plugin sheet with a block named ui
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
