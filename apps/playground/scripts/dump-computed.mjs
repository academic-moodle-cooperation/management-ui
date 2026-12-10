#!/usr/bin/env node
/**
 * Dumps the computed style of every element of every gallery view: at rest,
 * and what changes under the pointer, with keyboard focus and while pressed,
 * in light and dark. Two dumps, one before and one after a change to how a
 * component gets its look, must be equal. That is a stronger proof than a
 * picture: it also covers what a picture cannot show (a transition, a cursor,
 * a value hidden behind another one), and it is the only way to compare two
 * browser engines, whose pictures never match.
 *
 *   node apps/playground/scripts/dump-computed.mjs --url http://127.0.0.1:3001 --out tmp/gallery/after/computed.json.gz
 *   node apps/playground/scripts/dump-computed.mjs --diff before.json.gz after.json.gz
 *   node apps/playground/scripts/dump-computed.mjs --diff chromium.json.gz firefox.json.gz --cross-engine
 *
 * Dump options: --url, --out (required; `.gz` compresses), --engine, --profile,
 * --theme, --style, --modes, --only (see `capture.mjs`).
 *
 * Diff options:
 *   --cross-engine  The two dumps come from different engines. Only the
 *                   properties that make up the look are compared (LOOK
 *                   below), and colours are compared as 8-bit RGB with alpha (two decimals),
 *                   because each engine serialises `oklch()` and `color-mix()`
 *                   results in its own way.
 *   --limit <n>     Print at most n differing elements (default 40).
 *
 * How a state is reached: with real input (the pointer is moved onto the
 * element, the focus is set after a Tab, the mouse button is held), not by
 * forcing a pseudo-class through a debugging protocol, so the same script
 * measures all three engines. Consequences worth knowing:
 *
 *   - an element with `pointer-events: none` (a disabled button) or one that
 *     lies under an overlay cannot be hovered or pressed; the dump says
 *     "unreachable" for it instead of inventing a look nobody can see;
 *   - the page's own script does not see the input (see `installShield`), so
 *     the dump shows CSS states. A menu entry gets its highlight through the
 *     focus the menu gives it; that look is in the `focus-visible` state.
 *
 * For each element put into a state, the dump records what changed on the
 * element itself, its descendants, its ancestors and its siblings (`group-*`,
 * `peer-*`, `has-*`, `focus-within`).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { gunzipSync, gzipSync } from "node:zlib";

import {
  COMMON_OPTIONS,
  STATES,
  clearFocus,
  enterState,
  installShield,
  launch,
  leaveState,
  listViews,
  openViewUnscrolled,
  readIndex,
  startKeyboardFocus,
  steadily,
} from "./lib/browser.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    ...COMMON_OPTIONS,
    out: { type: "string" },
    diff: { type: "boolean", default: false },
    "cross-engine": { type: "boolean", default: false },
    limit: { type: "string", default: "40" },
  },
});

/**
 * The properties that make up the look; what `--cross-engine` compares.
 *
 * Left out on purpose, because the engines report them differently for the
 * same look: margins (an `auto` margin is reported as the used length, which
 * follows the width of the text), `min-height` (`auto` against `0px`),
 * `cursor` (`auto` against the cursor it resolves to), and widths and heights
 * (they follow each engine's text metrics; a fixed height shows in the
 * captures, which are compared within one engine).
 */
const LOOK = [
  "color",
  "background-color",
  "background-image",
  ...["top", "right", "bottom", "left"].flatMap((side) => [
    `border-${side}-color`,
    `border-${side}-style`,
    `border-${side}-width`,
    `padding-${side}`,
  ]),
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-left-radius",
  "border-bottom-right-radius",
  "outline-color",
  "outline-style",
  "outline-width",
  "outline-offset",
  "box-shadow",
  "opacity",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "text-transform",
  "text-align",
  "text-decoration-line",
  "text-decoration-style",
  "text-decoration-color",
  "row-gap",
  "column-gap",
  "display",
  "visibility",
  "fill",
  "stroke",
  ":focus-visible",
];

const read = (file) => {
  const buffer = readFileSync(file);
  return JSON.parse(file.endsWith(".gz") ? gunzipSync(buffer) : buffer);
};

/* ------------------------------------------------------------------ */
/* Diff                                                                */
/* ------------------------------------------------------------------ */

const COLOR_TOKEN =
  /(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/gi;

if (values.diff) {
  const [fileA, fileB] = positionals;
  if (!fileA || !fileB) throw new Error("usage: dump-computed.mjs --diff <before> <after>");
  const [a, b] = [read(fileA), read(fileB)];
  const cross = values["cross-engine"];
  const limit = Number(values.limit);

  // Across engines the same look is written in different ways. Colours become
  // 8-bit RGB. Lengths are rounded to a tenth of a pixel (one engine reports
  // 19.2px, another 19.200001px), and a length beyond any element is "max"
  // (a pill's radius is "infinity", which every engine clamps to its own
  // largest number). The gallery is written left to right, so `start` is
  // `left`; one engine reports the centred caption of a table with a prefix.
  const ALIGN = { start: "left", end: "right", "-webkit-center": "center" };
  const normalizer = (dump) => (value) =>
    typeof value === "string"
      ? (ALIGN[value] ?? value)
          .replace(COLOR_TOKEN, (token) => {
            const rgba = dump.colors[token];
            return rgba ? `rgb(${rgba[0]} ${rgba[1]} ${rgba[2]} / ${rgba[3]})` : token;
          })
          .replace(/(-?\d*\.?\d+(?:e[+-]?\d+)?)px/g, (_, number) =>
            Math.abs(Number(number)) >= 1e5 ? "max" : `${Math.round(Number(number) * 10) / 10}px`,
          )
      : value;
  const [normA, normB] = cross ? [normalizer(a), normalizer(b)] : [(v) => v, (v) => v];

  const inB = new Set(b.names);
  const names = a.names.filter((name) => inB.has(name) && (!cross || LOOK.includes(name)));
  const positionA = new Map(a.names.map((name, index) => [name, index]));
  const positionB = new Map(b.names.map((name, index) => [name, index]));

  // An outline with the style `none` is not drawn, and one with the style
  // `auto` is drawn by the engine as it likes. The engines disagree about the
  // width, colour and offset they report for both.
  const undrawn = (name, inA, inB) =>
    ["outline-width", "outline-color", "outline-offset"].includes(name) &&
    inA("outline-style") === inB("outline-style") &&
    ["none", "auto"].includes(inA("outline-style"));

  // An outline without a style or without a width is not drawn at all. Two
  // elements that both draw none have the same outline, whatever style,
  // width, colour and offset they report for it. That holds between two
  // commits as well: a stylesheet may turn `outline-style: none` into a
  // solid line of 0px, which is how a focus line without a width is written.
  const OUTLINE = ["outline-style", "outline-width", "outline-color", "outline-offset"];
  const drawsOutline = (get) =>
    get("outline-style") !== "none" && Number.parseFloat(get("outline-width")) !== 0;
  const noOutline = (name, inA, inB) =>
    OUTLINE.includes(name) && !drawsOutline(inA) && !drawsOutline(inB);

  // A state that only one of the two engines reached cannot be compared. On a
  // touch profile that is the rule for the pointer states, not the exception:
  // the engines emulate a touch device in different ways, and whether a mouse
  // pointer hovers there is exactly what differs. Across engines those states
  // are counted and left out.
  const pointerStates = cross && a.meta.profile === "touch";
  const isPointerState = (state) => /^(hover|active)@/.test(state);
  const reach = (state) => (state === "unreachable" ? state : "reachable");
  let leftOut = 0;

  let elements = 0;
  let differing = 0;
  let compared = 0;
  let printed = 0;
  const byProperty = {};
  const note = (lines, text, property) => {
    lines.push(text);
    byProperty[property] = (byProperty[property] ?? 0) + 1;
  };

  for (const view of new Set([...Object.keys(a.views), ...Object.keys(b.views)])) {
    const [viewA, viewB] = [a.views[view], b.views[view]];
    if (!viewA || !viewB) {
      differing += 1;
      console.log(`${view}: only in the ${viewA ? "first" : "second"} dump`);
      continue;
    }
    const count = Math.max(viewA.length, viewB.length);
    for (let index = 0; index < count; index += 1) {
      elements += 1;
      const [x, y] = [viewA[index], viewB[index]];
      const lines = [];
      if (!x || !y || x.key !== y.key) {
        note(lines, `  element: ${x?.key ?? "(none)"} → ${y?.key ?? "(none)"}`, "(element)");
      } else {
        for (const name of names) {
          compared += 1;
          const inA = (other) => x.rest[positionA.get(other)];
          const inB = (other) => y.rest[positionB.get(other)];
          if (cross && undrawn(name, inA, inB)) continue;
          if (noOutline(name, inA, inB)) continue;
          const [p, q] = [normA(inA(name)), normB(inB(name))];
          if (p !== q) note(lines, `  rest ${name}: ${p} → ${q}`, name);
        }
        for (const state of new Set([...Object.keys(x.states), ...Object.keys(y.states)])) {
          const [s, t] = [x.states[state], y.states[state]];
          if (pointerStates && isPointerState(state)) {
            leftOut += 1;
            continue;
          }
          // A press gives a button the focus in two engines and not in the
          // third. Where the engines disagree about that, the pressed looks
          // are those of two different states.
          if (
            cross &&
            /^active@/.test(state) &&
            (s?.[":focus"] ?? "false") !== (t?.[":focus"] ?? "false")
          ) {
            leftOut += 1;
            continue;
          }
          if (s === "unreachable" || t === "unreachable") {
            compared += 1;
            if (s === t) continue;
            if (cross) leftOut += 1;
            else note(lines, `  ${state}: ${reach(s)} → ${reach(t)}`, "(reachable)");
            continue;
          }
          // A state stores only what differs from rest; fall back to rest.
          const inA = (name) => s?.[name] ?? x.rest[positionA.get(name)];
          const inB = (name) => t?.[name] ?? y.rest[positionB.get(name)];
          for (const name of new Set([...Object.keys(s ?? {}), ...Object.keys(t ?? {})])) {
            if (!names.includes(name)) continue;
            if (cross && undrawn(name, inA, inB)) continue;
            if (noOutline(name, inA, inB)) continue;
            compared += 1;
            const [p, q] = [normA(inA(name)), normB(inB(name))];
            if (p !== q) note(lines, `  ${state} ${name}: ${p} → ${q}`, name);
          }
        }
      }
      if (!lines.length) continue;
      differing += 1;
      if (printed < limit) {
        printed += 1;
        console.log(
          `${view} ${x?.key ?? y?.key}\n${lines.slice(0, 8).join("\n")}` +
            (lines.length > 8 ? `\n  … ${lines.length - 8} more` : ""),
        );
      }
    }
  }
  if (differing > printed) console.log(`… ${differing - printed} more differing elements`);
  console.log(
    `\n${a.meta.engine} ${a.meta.version} (${a.meta.profile}) against ${b.meta.engine} ${b.meta.version} (${b.meta.profile})`,
  );
  console.log(
    `${names.length} properties, ${elements} elements, ${compared} values compared, ${differing} elements differ`,
  );
  if (leftOut) console.log(`${leftOut} states left out: not the same state in both engines`);
  if (differing) console.log("differences by property:", JSON.stringify(byProperty));
  process.exit(differing || elements === 0 ? 1 : 0);
}

/* ------------------------------------------------------------------ */
/* Dump                                                                */
/* ------------------------------------------------------------------ */

if (!values.out) throw new Error("--out is required");

/** Elements that are put into every state. */
const ROOTS = [
  "a",
  "button",
  "input",
  "textarea",
  "select",
  "label",
  "tr",
  "[tabindex]",
  "[role=menuitem]",
  "[role=menuitemcheckbox]",
  "[role=menuitemradio]",
  "[role=option]",
  "[role=tab]",
  "[data-case]",
  "[data-capture]",
].join(", ");

/** Runs in the page: the readers, kept on `window.__dump` for the whole view. */
function installReaders(rootSelector) {
  const PSEUDO = ["::before", "::after", "::placeholder", "::file-selector-button"];
  const PSEUDO_PROPS = ["content", "color", "background-color", "width", "height", "opacity"];
  const scope = [...document.body.querySelectorAll("*")].filter(
    (element) => !["SCRIPT", "STYLE", "LINK", "TEMPLATE"].includes(element.tagName),
  );
  const first = getComputedStyle(scope[0]);
  const names = [];
  for (let index = 0; index < first.length; index += 1) {
    // Custom properties are plumbing, not look, and not every engine lists them.
    if (!first[index].startsWith("--")) names.push(first[index]);
  }
  const pseudoNames = PSEUDO.flatMap((pseudo) => PSEUDO_PROPS.map((name) => `${pseudo} ${name}`));
  const allNames = [...names, ...pseudoNames, ":focus-visible", ":focus"];

  const values = (element) => {
    const style = getComputedStyle(element);
    const out = names.map((name) => style.getPropertyValue(name));
    for (const pseudo of PSEUDO) {
      const pseudoStyle = getComputedStyle(element, pseudo);
      for (const name of PSEUDO_PROPS) out.push(pseudoStyle.getPropertyValue(name));
    }
    out.push(String(element.matches(":focus-visible")));
    out.push(String(element.matches(":focus")));
    return out;
  };

  const describe = (element) =>
    [
      element.tagName.toLowerCase(),
      element.getAttribute("data-slot") ?? "",
      element.getAttribute("data-case") ?? element.getAttribute("data-capture-name") ?? "",
      (element.getAttribute("aria-label") ?? element.textContent ?? "").trim().slice(0, 24),
    ].join("/");

  const rest = new Map();
  const position = new Map(scope.map((element, index) => [element, index]));
  const colors = new Set();
  const collect = (value) => {
    if (value.includes("(")) colors.add(value);
  };

  window.__dump = {
    names: allNames,
    rest() {
      return scope.map((element, index) => {
        const current = values(element);
        rest.set(element, current);
        current.forEach(collect);
        return { key: `${index}:${describe(element)}`, rest: current };
      });
    },
    roots() {
      return scope
        .map((element, index) =>
          // Not the invisible elements an overlay brackets itself with to
          // catch the focus: nobody can see them, and focusing one makes
          // the overlay act.
          element.matches(rootSelector) && !element.matches("[data-radix-focus-guard]")
            ? index
            : -1,
        )
        .filter((index) => index >= 0);
    },
    element: (index) => scope[index],
    /** What differs from rest around the element at `index`: `[position, { name: value }]`. */
    delta(index) {
      const element = scope[index];
      const near = new Set([element, ...element.querySelectorAll("*")]);
      for (let up = element; up && up !== document.body; up = up.parentElement) {
        near.add(up);
        for (const sibling of up.parentElement?.children ?? []) near.add(sibling);
      }
      const out = [];
      for (const candidate of near) {
        const before = rest.get(candidate);
        if (!before) continue;
        const now = values(candidate);
        const changed = {};
        let any = false;
        for (let i = 0; i < now.length; i += 1) {
          if (now[i] === before[i]) continue;
          changed[allNames[i]] = now[i];
          collect(now[i]);
          any = true;
        }
        if (any) out.push([position.get(candidate), changed]);
      }
      return out;
    },
    /** Every colour found in the values, as numbers: `{ token: [r, g, b, alpha] }`. */
    colors(pattern) {
      const tokens = new Set();
      for (const value of colors)
        for (const token of value.match(new RegExp(pattern, "gi")) ?? []) tokens.add(token);
      const probe = document.createElement("span");
      document.body.append(probe);
      const out = {};
      for (const token of tokens) {
        probe.style.color = "";
        // Relative colour syntax makes every engine answer in the same form.
        probe.style.color = `rgb(from ${token} r g b / alpha)`;
        if (!probe.style.color) continue;
        // The answer is `color(srgb r g b / a)` with channels from 0 to 1, or a
        // legacy `rgb(r, g, b)` / `rgba(r, g, b, a)` with channels up to 255.
        const computed = getComputedStyle(probe).color;
        const inner = computed.slice(computed.indexOf("(") + 1, computed.lastIndexOf(")"));
        const [channelPart, alphaPart] = inner.split("/");
        const numbers = channelPart
          .replace(/,/g, " ")
          .trim()
          .split(/\s+/)
          .filter((part) => part === "none" || !Number.isNaN(parseFloat(part)))
          .map((part) => (part === "none" ? 0 : parseFloat(part)));
        const legacy = /^rgba?\(/.test(computed);
        const rgb = legacy ? numbers.slice(0, 3) : numbers.slice(-3);
        if (rgb.length < 3) continue;
        const alpha =
          alphaPart !== undefined
            ? parseFloat(alphaPart)
            : legacy && numbers.length > 3
              ? numbers[3]
              : 1;
        const channel = (x) => Math.round(Math.min(255, Math.max(0, legacy ? x : x * 255)));
        out[token] = [
          channel(rgb[0]),
          channel(rgb[1]),
          channel(rgb[2]),
          Math.round(alpha * 100) / 100,
        ];
      }
      probe.remove();
      return out;
    },
  };
}

const { browser, page, version } = await launch(values);
const index = await readIndex(page, values.url);
const views = listViews(index, { only: values.only, profile: values.profile });

const result = {
  meta: {
    engine: values.engine,
    version,
    profile: values.profile,
    theme: values.theme,
    style: values.style,
  },
  names: null,
  colors: {},
  views: {},
};
let elementCount = 0;
let stateCount = 0;

for (const mode of values.modes.split(",")) {
  for (const view of views) {
    const counted = await steadily(() => dumpView(mode, view));
    elementCount += counted.elements;
    stateCount += counted.states;
  }
}

async function dumpView(mode, view) {
  const counted = { elements: 0, states: 0 };
  {
    await openViewUnscrolled(page, values.url, {
      theme: values.theme,
      style: values.style,
      mode,
      ...view.params,
    });
    await page.evaluate(installReaders, ROOTS);
    const names = await page.evaluate(() => window.__dump.names);
    result.names ??= names;
    if (names.join() !== result.names.join())
      throw new Error("the property list changed between two views");

    // At rest first, before any input, and without focus anywhere.
    await installShield(page);
    const elements = (await page.evaluate(() => window.__dump.rest())).map((entry) => ({
      ...entry,
      states: {},
    }));
    counted.elements = elements.length;

    const roots = await page.evaluate(() => window.__dump.roots());
    for (const state of STATES) {
      if (state === "focus-visible") await startKeyboardFocus(page);
      for (const root of roots) {
        const handle = await page.evaluateHandle((i) => window.__dump.element(i), root);
        const reached = await enterState(page, handle, state);
        if (reached) {
          for (const [position, changed] of await page.evaluate(
            (i) => window.__dump.delta(i),
            root,
          )) {
            elements[position].states[`${state}@${root}`] = changed;
          }
        } else {
          elements[root].states[`${state}@${root}`] = "unreachable";
        }
        if (reached) await leaveState(page, state);
        await handle.dispose();
        counted.states += 1;
      }
      if (state === "focus-visible") await clearFocus(page);
    }
    Object.assign(
      result.colors,
      await page.evaluate((pattern) => window.__dump.colors(pattern), COLOR_TOKEN.source),
    );
    result.views[`${mode} ${view.name}`] = elements;
  }
  return counted;
}

await browser.close();
const json = JSON.stringify(result);
writeFileSync(values.out, values.out.endsWith(".gz") ? gzipSync(json) : json);
console.log(
  `${elementCount} elements × ${result.names.length} properties at rest, ${stateCount} elements put into a state, ` +
    `${Object.keys(result.views).length} views (${values.engine}, ${values.profile}) → ${values.out}`,
);
