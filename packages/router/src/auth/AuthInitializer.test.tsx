import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useGetCurrentUser } from "@oc-mui/query";

import { AuthInitializer } from "./AuthInitializer";
import { rememberReturnTarget } from "./returnTarget";

vi.mock("@oc-mui/query", () => ({
  useGetCurrentUser: vi.fn(),
}));

vi.mock("./AuthContext", () => ({
  useAuth: () => ({ setUser: vi.fn() }),
}));

const KEY = "mui.auth.return-target";

const withUser = (currentUser: { username: string; userRole: string }) =>
  vi.mocked(useGetCurrentUser).mockReturnValue({
    data: { currentUser: { __typename: "CurrentUser", email: null, name: null, ...currentUser } },
    isLoading: false,
    error: null,
  } as never);

describe("AuthInitializer: return after an external sign-in", () => {
  let originalLocation: Location;
  let replaceSpy: ReturnType<typeof vi.fn<(url: string) => void>>;

  beforeEach(() => {
    vi.stubEnv("BASE_URL", "/management-ui/");
    sessionStorage.clear();
    originalLocation = window.location;
    replaceSpy = vi.fn<(url: string) => void>();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { pathname: "/management-ui/", search: "", replace: replaceSpy },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
    vi.unstubAllEnvs();
  });

  it("goes to the remembered page once a user is signed in", () => {
    rememberReturnTarget("/management-ui/episodes?page=2");
    withUser({ username: "alex", userRole: "ROLE_USER_ALEX" });
    render(<AuthInitializer>child</AuthInitializer>);
    expect(replaceSpy).toHaveBeenCalledWith("/management-ui/episodes?page=2");
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("keeps the target while the visitor is still anonymous", () => {
    rememberReturnTarget("/management-ui/episodes");
    withUser({ username: "anonymous", userRole: "ROLE_USER_ANONYMOUS" });
    render(<AuthInitializer>child</AuthInitializer>);
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(KEY)).not.toBeNull();
  });

  it("does not navigate when already on the remembered page", () => {
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { pathname: "/management-ui/series", search: "", replace: replaceSpy },
    });
    rememberReturnTarget("/management-ui/series");
    withUser({ username: "alex", userRole: "ROLE_USER_ALEX" });
    render(<AuthInitializer>child</AuthInitializer>);
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("does nothing without a remembered page", () => {
    withUser({ username: "alex", userRole: "ROLE_USER_ALEX" });
    render(<AuthInitializer>child</AuthInitializer>);
    expect(replaceSpy).not.toHaveBeenCalled();
  });
});
