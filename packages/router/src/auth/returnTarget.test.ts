import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  RETURN_TARGET_MAX_AGE_MS,
  isAppPath,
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
