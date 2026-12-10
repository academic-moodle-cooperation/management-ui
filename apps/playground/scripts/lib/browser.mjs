/**
 * Shared by every script in this folder: how a browser is started, how one
 * view of the gallery is opened and held still, and how an element is put
 * into a state with real input.
 */
import { chromium, firefox, webkit } from "@playwright/test";

export const ENGINES = { chromium, firefox, webkit };

/**
 * `desktop` is a pointer device with a wide viewport. `touch` is a phone:
 * narrow (below the breakpoint at which the side navigation becomes a sheet),
 * with a touch screen and no hover.
 */
export const PROFILES = {
  desktop: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 },
  touch: {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  },
};

/** Options every script accepts (for `node:util`'s `parseArgs`). */
export const COMMON_OPTIONS = {
  url: { type: "string", default: "http://127.0.0.1:3001" },
  engine: { type: "string", default: "chromium" },
  profile: { type: "string", default: "desktop" },
  theme: { type: "string", default: "default" },
  style: { type: "string", default: "default" },
  modes: { type: "string", default: "light,dark" },
  only: { type: "string" },
};

export async function launch({ engine = "chromium", profile = "desktop" } = {}) {
  const type = ENGINES[engine];
  if (!type) throw new Error(`Unknown engine "${engine}". Use one of: ${Object.keys(ENGINES)}`);
  const base = PROFILES[profile];
  if (!base) throw new Error(`Unknown profile "${profile}". Use one of: ${Object.keys(PROFILES)}`);
  // Firefox has no mobile emulation; it gets the touch screen and the
  // viewport, which is what the gallery reacts to.
  const options = { ...base };
  if (engine === "firefox") delete options.isMobile;

  const browser = await type.launch();
  const context = await browser.newContext({
    ...options,
    reducedMotion: "reduce",
    colorScheme: "light",
    timezoneId: "UTC",
    locale: "en-US",
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => {
    // One engine reports a request that was cancelled by leaving the page as
    // an error of the page. The app retries its configuration request after a
    // while, so one can always be under way.
    if (/due to access control checks/.test(error.message)) return;
    console.error(`page error: ${error.message}`);
    process.exitCode = 1;
  });
  return { browser, context, page, version: browser.version() };
}

/** Everything that moves is stopped at its end state; the text caret is hidden. */
const STABILIZE_CSS = `
  *, *::before, *::after {
    animation-duration: 0s !important;
    animation-delay: 0s !important;
    transition-duration: 0s !important;
    transition-delay: 0s !important;
    caret-color: transparent !important;
    scroll-behavior: auto !important;
  }
`;

export function viewUrl(baseUrl, params) {
  const query = new URLSearchParams({ chrome: "0" });
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if ((key === "theme" || key === "style") && value === "default") continue;
    if (key === "mode" && value === "light") continue;
    query.set(key, value);
  }
  return `${baseUrl.replace(/\/$/, "")}/?${query}`;
}

/**
 * Opens one view and returns once it holds still: the theme sheet has
 * arrived, the fonts are loaded and the DOM has stopped changing (an overlay
 * opened by `?open=` mounts after the first render).
 */
export async function openView(page, baseUrl, params) {
  await page.goto(viewUrl(baseUrl, params), { waitUntil: "load" });
  await page.waitForSelector("[data-gallery]", { state: "attached" });
  await page.waitForSelector("html[data-theme-ready]", { state: "attached" });
  await page.addStyleTag({ content: STABILIZE_CSS });
  await page.evaluate(async () => {
    await document.fonts.ready;
    // A plugin sheet of a fixture is an `@import` inside a <style>: wait for it.
    const pending = [...document.styleSheets].flatMap((sheet) => {
      try {
        return [...sheet.cssRules].filter((rule) => rule.type === CSSRule.IMPORT_RULE);
      } catch {
        return [];
      }
    });
    const deadline = Date.now() + 3000;
    while (pending.some((rule) => !rule.styleSheet) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    // Quiet for 150 ms, at most 3 s.
    await new Promise((resolve) => {
      let timer = setTimeout(done, 150);
      const observer = new MutationObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(done, 150);
      });
      const limit = setTimeout(done, 3000);
      function done() {
        clearTimeout(timer);
        clearTimeout(limit);
        observer.disconnect();
        resolve();
      }
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    });
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

/**
 * Opens a view for measuring: like `openView`, but in a viewport tall enough
 * to show the whole page, so that no element has to be scrolled into view.
 * Scrolling is not harmless: overlays follow their trigger, and in one engine
 * an open menu closed after a scroll. The view is loaded again after the
 * resize, so it never sees a resize either.
 */
export async function openViewUnscrolled(page, baseUrl, params) {
  const { width } = page.viewportSize();
  const profileHeight = Object.values(PROFILES).find((p) => p.viewport.width === width).viewport
    .height;
  await page.setViewportSize({ width, height: profileHeight });
  await openView(page, baseUrl, params);
  const needed = await page.evaluate(() => document.documentElement.scrollHeight);
  if (needed > profileHeight) {
    await page.setViewportSize({ width, height: needed });
    await openView(page, baseUrl, params);
  }
}

/** What the gallery offers: `{ sections, fixtures, overlays, probes }`, arrays of ids. */
export async function readIndex(page, baseUrl) {
  await openView(page, baseUrl, {});
  return page.evaluate(() => {
    const root = document.querySelector("[data-gallery]");
    const list = (name) => (root.getAttribute(name) ?? "").split(" ").filter(Boolean);
    return {
      sections: list("data-gallery-sections"),
      fixtures: list("data-gallery-fixtures"),
      overlays: list("data-gallery-overlays"),
      probes: list("data-gallery-probes"),
    };
  });
}

/**
 * The views a script walks: every section and fixture on its own, and every
 * overlay once more in its opened state. `only` narrows it to some ids.
 */
export function listViews(index, { only, profile = "desktop", probes = false } = {}) {
  const wanted = only ? only.split(",") : null;
  const views = [];
  for (const id of [...index.sections, ...index.fixtures]) {
    if (wanted && !wanted.includes(id)) continue;
    // A probe has cases for the check of the cascade and nothing to look at.
    if (!probes && index.probes.includes(id)) continue;
    views.push({ id, name: id, params: { only: id }, fixture: index.fixtures.includes(id) });
    // The side navigation only has an opened state where it is a sheet.
    const opens = index.overlays.includes(id) && (id !== "sidebar-states" || profile === "touch");
    if (opens) {
      views.push({ id, name: `${id}-open`, params: { only: id, open: id }, open: true });
    }
  }
  return views;
}

/* ------------------------------------------------------------------ */
/* States, with real input                                             */
/* ------------------------------------------------------------------ */

/**
 * Keeps the page's own script from reacting to the input that puts an element
 * into a state: no tooltip opens under the pointer, no menu closes on a press,
 * no link is followed. The browser still applies `:hover`, `:focus-visible`
 * and `:active`, which is all a measurement wants. Install it after the view
 * has settled.
 */
export async function installShield(page) {
  await page.evaluate(() => {
    if (window.__shield) return;
    window.__shield = true;
    const swallow = (event) => event.stopImmediatePropagation();
    const cancel = (event) => {
      event.stopImmediatePropagation();
      event.preventDefault();
    };
    // `preventDefault` on a press would keep some engines from applying
    // `:active`, so presses are only hidden from the page; the click that
    // follows is cancelled.
    for (const type of [
      "pointerdown",
      "mousedown",
      "pointerup",
      "mouseup",
      "pointermove",
      "mousemove",
      "pointerover",
      "mouseover",
      "pointerenter",
      "mouseenter",
      "pointerout",
      "mouseout",
      "pointerleave",
      "mouseleave",
      "touchstart",
      "touchend",
      "touchmove",
      "focus",
      "focusin",
      "blur",
      "focusout",
      "keydown",
      "keyup",
      "keypress",
    ]) {
      window.addEventListener(type, swallow, { capture: true });
    }
    for (const type of [
      "click",
      "dblclick",
      "auxclick",
      "contextmenu",
      "dragstart",
      "selectstart",
    ]) {
      window.addEventListener(type, cancel, { capture: true });
    }
    // Only now, with the page deaf to it: take the focus away. A measurement
    // starts without focus anywhere (an opened dialog focuses its first field,
    // and that must not count as "rest").
    document.activeElement?.blur?.();
  });
}

/** The states a measurement walks, in this order. */
export const STATES = ["hover", "focus-visible", "active"];

/**
 * How often the pointer was put on an element and the engine did not take
 * notice. One engine has stretches in which it ignores the pointer
 * altogether; `steadily` measures a view again when that happened.
 */
export const pointer = { misses: 0 };

/**
 * Waits until the engine agrees that the element is under the pointer
 * (`:hover`) or pressed (`:active`); false when it never does. For a capture,
 * which uses the pointer without `enterState`.
 */
export async function inState(locator, pseudo) {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    if (await locator.evaluate((element, selector) => element.matches(selector), pseudo))
      return true;
    await locator.page().waitForTimeout(20);
  }
  return false;
}

/**
 * Runs `measure` and runs it again, at most twice, while the pointer was
 * ignored in it. An element the pointer never reaches is ignored every time;
 * the same number of misses twice in a row is therefore taken as the truth.
 */
export async function steadily(measure) {
  let previous = -1;
  for (let attempt = 0; ; attempt += 1) {
    const before = pointer.misses;
    const result = await measure();
    const missed = pointer.misses - before;
    if (missed === 0 || missed === previous || attempt === 2) return result;
    previous = missed;
  }
}

/**
 * Puts the element into `state` and returns `true`, or returns `false` when
 * it cannot get there (covered by something else, `pointer-events: none`, not
 * focusable). Call `leaveState` afterwards.
 */
export async function enterState(page, handle, state) {
  if (state === "focus-visible") {
    return handle.evaluate((element) => {
      element.focus({ preventScroll: true });
      return document.activeElement === element;
    });
  }
  const point = await handle.evaluate((element) => {
    // "nearest" leaves the page alone when the element is in view already,
    // which it is in a view opened with `openViewUnscrolled`.
    element.scrollIntoView({ block: "nearest", inline: "nearest" });
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    // A few points, because the centre may belong to a child that ignores the pointer.
    for (const [fx, fy] of [
      [0.5, 0.5],
      [0.15, 0.5],
      [0.85, 0.5],
      [0.5, 0.2],
      [0.5, 0.8],
    ]) {
      const x = rect.left + rect.width * fx;
      const y = rect.top + rect.height * fy;
      const hit = document.elementFromPoint(x, y);
      if (hit && (hit === element || element.contains(hit))) return { x, y };
    }
    return null;
  });
  if (!point) return false;
  await page.mouse.move(point.x, point.y);
  if (state === "active") await page.mouse.down();
  // The engine has to agree that the element is in the state now. One engine
  // sometimes takes the pointer's new place a moment late; a measurement taken
  // before that would be one of the resting element.
  const pseudo = state === "active" ? ":active" : ":hover";
  let reached = false;
  for (let attempt = 0; attempt < 25 && !reached; attempt += 1) {
    reached = await handle.evaluate((element, selector) => element.matches(selector), pseudo);
    if (reached) break;
    if (state === "hover" && attempt % 5 === 4) {
      // Nudge the pointer: a second move makes the engine look again.
      await page.mouse.move(point.x + 1, point.y);
      await page.mouse.move(point.x, point.y);
    }
    await page.waitForTimeout(20);
  }
  if (!reached) {
    pointer.misses += 1;
    if (state === "active") await page.mouse.up();
    await page.mouse.move(0, 0);
    return false;
  }
  // A pressed element is measured with the focus the press gave it. Whether a
  // press moves the focus depends on the engine and the element (a button
  // takes it in two engines and not in the third), and taking the focus away
  // again is no way out: in one engine that ends the pressed state as well.
  return true;
}

export async function leaveState(page, state) {
  if (state === "active") await page.mouse.up();
  if (state !== "focus-visible") {
    await page.mouse.move(0, 0);
  }
  if (state === "active") await clearFocus(page);
}

/**
 * Takes the focus away from whatever has it. A measurement starts with it: an
 * opened dialog focuses its first field, and that must not count as "rest".
 */
export async function clearFocus(page) {
  await page.evaluate(() => document.activeElement?.blur?.());
}

/**
 * Switches the page to keyboard modality, so that focus set by script counts
 * as `:focus-visible`. Call once before a pass over the focus state.
 */
export async function startKeyboardFocus(page) {
  await page.keyboard.press("Tab");
}
