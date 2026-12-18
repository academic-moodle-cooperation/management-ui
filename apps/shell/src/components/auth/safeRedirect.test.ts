import { describe, expect, it } from "vitest";

import { safeRedirect } from "./safeRedirect";

const ORIGIN = "https://mui.example.org";
const BASE = "/management-ui/";
const check = (redirect: string) => safeRedirect(redirect, ORIGIN, BASE);

describe("safeRedirect", () => {
  it("keeps a path on this origin, with query and hash", () => {
    expect(check("/management-ui/episodes")).toBe("/management-ui/episodes");
    expect(check("/management-ui/series?page=2#top")).toBe("/management-ui/series?page=2#top");
  });

  it("resolves dot segments", () => {
    expect(check("/management-ui/x/../episodes")).toBe("/management-ui/episodes");
  });

  it("falls back to the app base for anything that leaves the origin", () => {
    expect(check("https://evil.example/")).toBe(BASE);
    expect(check("//evil.example/x")).toBe(BASE);
    expect(check("/\\evil.example")).toBe(BASE);
    expect(check("episodes")).toBe(BASE);
  });

  it("refuses control characters the browser would strip into a host", () => {
    // `/\t/evil.example/x` reads as `//evil.example/x` once the tab is stripped.
    expect(check("/\t/evil.example/x")).toBe(BASE);
    expect(check("/\n/evil.example/x")).toBe(BASE);
    expect(check("/\r\n/evil.example/x")).toBe(BASE);
  });
});
