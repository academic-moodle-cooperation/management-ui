import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  RETURN_TARGET_MAX_AGE_MS,
  isAppPath,
  normaliseAppPath,
  rememberReturnTarget,
  takeReturnTarget,
} from "./returnTarget";

const KEY = "mui.auth.return-target";

describe("isAppPath", () => {
  const root = "/management-ui";

  it("accepts paths inside the app, with query and hash", () => {
    expect(isAppPath("/management-ui/episodes", root)).toBe(true);
    expect(isAppPath("/management-ui/series?page=2#top", root)).toBe(true);
    expect(isAppPath("/management-ui/", root)).toBe(true);
    expect(isAppPath("/management-ui", root)).toBe(true);
  });

  it("refuses anything that could leave the app", () => {
    expect(isAppPath("//evil.example/x", root)).toBe(false);
    expect(isAppPath("/\\evil.example", root)).toBe(false);
    expect(isAppPath("https://evil.example/management-ui/", root)).toBe(false);
    expect(isAppPath("episodes", root)).toBe(false);
    expect(isAppPath("/other-app/page", root)).toBe(false);
    expect(isAppPath("/management-uiX/page", root)).toBe(false);
  });

  it("refuses the auth routes, so a sign-in never loops", () => {
    expect(isAppPath("/management-ui/login", root)).toBe(false);
    expect(isAppPath("/management-ui/login?redirect=%2F", root)).toBe(false);
    expect(isAppPath("/management-ui/logout/", root)).toBe(false);
  });

  it("works with an app served at the origin root", () => {
    expect(isAppPath("/episodes", "")).toBe(true);
    expect(isAppPath("/login", "")).toBe(false);
  });

  it("refuses control characters the browser would strip into a host", () => {
    // `/\t/evil.example/x` reads as `//evil.example/x` once the tab is stripped.
    expect(isAppPath("/\t/evil.example/x", "")).toBe(false);
    expect(isAppPath("/\n/evil.example/x", "")).toBe(false);
    expect(isAppPath("/management-ui/\r/x", root)).toBe(false);
  });

  it("resolves dot segments, encoded ones too, before checking", () => {
    expect(isAppPath("/management-ui/x/../logout", root)).toBe(false);
    expect(isAppPath("/management-ui/x/../login", root)).toBe(false);
    expect(isAppPath("/management-ui/../admin-ng/index.html", root)).toBe(false);
    expect(isAppPath("/management-ui/%2e%2e/admin-ng", root)).toBe(false);
    expect(isAppPath("/management-ui/x/../episodes", root)).toBe(true);
  });
});

describe("normaliseAppPath", () => {
  it("gives the path as the browser reads it", () => {
    expect(normaliseAppPath("/management-ui/x/../episodes?page=2#top")).toBe(
      "/management-ui/episodes?page=2#top",
    );
  });

  it("refuses anything that is not a path on this origin", () => {
    expect(normaliseAppPath("//evil.example/")).toBeNull();
    expect(normaliseAppPath("/\\evil.example")).toBeNull();
    expect(normaliseAppPath("/\t/evil.example")).toBeNull();
    expect(normaliseAppPath("https://evil.example/")).toBeNull();
  });
});

describe("remember and take", () => {
  beforeEach(() => {
    vi.stubEnv("BASE_URL", "/management-ui/");
    sessionStorage.clear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("gives back the remembered path once", () => {
    rememberReturnTarget("/management-ui/episodes?page=2", 1_000);
    expect(takeReturnTarget(2_000)).toBe("/management-ui/episodes?page=2");
    expect(takeReturnTarget(2_000)).toBeNull();
  });

  it("stores and gives back the normalised path", () => {
    rememberReturnTarget("/management-ui/a/../episodes", 1_000);
    expect(takeReturnTarget(2_000)).toBe("/management-ui/episodes");
  });

  it("drops an older target when a later sign-in starts without one", () => {
    rememberReturnTarget("/management-ui/series");
    rememberReturnTarget("/management-ui/");
    expect(takeReturnTarget()).toBeNull();

    rememberReturnTarget("/management-ui/series");
    rememberReturnTarget("//evil.example/");
    expect(takeReturnTarget()).toBeNull();
  });

  it("does not remember the app root or a path outside the app", () => {
    rememberReturnTarget("/management-ui/");
    expect(sessionStorage.getItem(KEY)).toBeNull();
    rememberReturnTarget("/");
    expect(sessionStorage.getItem(KEY)).toBeNull();
    rememberReturnTarget("//evil.example/");
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("drops a target older than the limit, or from the future", () => {
    rememberReturnTarget("/management-ui/series", 0);
    expect(takeReturnTarget(RETURN_TARGET_MAX_AGE_MS + 1)).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();

    rememberReturnTarget("/management-ui/series", 5_000);
    expect(takeReturnTarget(1_000)).toBeNull();
  });

  it("refuses a stored value that was tampered with or is malformed", () => {
    sessionStorage.setItem(KEY, JSON.stringify({ path: "//evil.example/", at: Date.now() }));
    expect(takeReturnTarget()).toBeNull();
    sessionStorage.setItem(KEY, "{not json");
    expect(takeReturnTarget()).toBeNull();
    sessionStorage.setItem(KEY, JSON.stringify({ path: 42, at: "soon" }));
    expect(takeReturnTarget()).toBeNull();
  });

  it("does not throw when storage is unavailable", () => {
    const refuse = () => {
      throw new Error("storage denied");
    };
    vi.stubGlobal("sessionStorage", { getItem: refuse, setItem: refuse, removeItem: refuse });
    expect(() => rememberReturnTarget("/management-ui/series")).not.toThrow();
    expect(takeReturnTarget()).toBeNull();
  });
});
