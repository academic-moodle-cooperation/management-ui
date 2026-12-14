/**
 * Attributes the measuring scripts in `apps/playground/scripts/` read. They
 * keep the knowledge "what is worth capturing" and "what did the caller ask
 * for" next to the element, so adding a component means editing the gallery
 * and nothing else.
 */

type CaptureState = "hover" | "focus" | "press";

/**
 * Marks an element whose look in a state is captured as its own picture:
 * `<section>-<state>-<name>.png`. Use it for one element per variant, not for
 * every element (each state costs a page load).
 */
export function shot(name: string, ...states: CaptureState[]) {
  return { "data-capture": states.join(" "), "data-capture-name": name };
}

/** Computed values a contender asked for, by CSS property (long-hand names). */
export type Want = Record<string, string>;

/**
 * Names an element of a fixture. `data-who` says whose values it must show:
 *
 * - `none`    the component's own look, nobody asked for anything;
 * - `caller`  a class of the host build passed as `className`;
 * - `plugin`  a class that exists only in a plugin stylesheet.
 *
 * `want` lists what that contender asked for. A key may carry a state,
 * `"background-color@hover"`: the value is then expected in that state only
 * (and while pressed, which includes the pointer).
 */
export function marks(
  id: string,
  who: "none" | "caller" | "plugin" | "layer" = "none",
  want: Want = {},
) {
  return { "data-case": id, "data-who": who, "data-want": JSON.stringify(want) };
}
