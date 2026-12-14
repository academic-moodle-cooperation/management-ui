/**
 * Makes the gallery render the same picture on every load.
 *
 * Two things in the base components depend on the moment and on chance: the
 * calendar marks "today", and the sidebar's loading placeholder picks a random
 * width. Both would make two captures of the same commit differ. Unless the
 * page is opened with `?clock=live`, `new Date()` / `Date.now()` therefore
 * answer with a fixed moment and `Math.random()` with a fixed sequence.
 *
 * The moment can be chosen with `?now=<ISO date>`. The default is the 8th of
 * January 2026: the gallery's calendar shows that month with the 14th
 * selected, so "today" and "selected" are two different cells.
 */
export const DEFAULT_NOW = "2026-01-08T12:00:00Z";

const params = new URLSearchParams(window.location.search);

if (params.get("clock") !== "live") {
  const requested = Date.parse(params.get("now") ?? DEFAULT_NOW);
  const fixed = Number.isNaN(requested) ? Date.parse(DEFAULT_NOW) : requested;
  const RealDate = Date;

  class FixedDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(fixed);
      else super(...(args as ConstructorParameters<typeof Date>));
    }

    static override now() {
      return fixed;
    }
  }

  globalThis.Date = FixedDate as DateConstructor;

  // A small linear congruential generator; the values only have to be the
  // same on every load, not good.
  let seed = 20260108;
  Math.random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
