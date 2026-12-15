import { expect, test } from "@playwright/test";

import { defaultConfig } from "../../packages/ui-config/src";

import { installMockBackend, makeSeries, resetSeeds } from "./_fixtures/mock-backend";

/**
 * #595 — behind single sign-on, a deep link opened without a session must end
 * on that page after the sign-in, not on the app root the provider returns to.
 *
 * The identity provider is faked: the session check is answered with a
 * redirect to it (what an SSO-protected /graphql does), the login URL points
 * at it, and "signing in" is the provider sending the browser back to the
 * fixed return address in the login URL — the app root.
 */

test.beforeEach(() => resetSeeds());

const IDP = "https://idp.example.invalid";

test("a deep link survives the round trip through an external identity provider", async ({
  page,
}) => {
  let signedIn = false;
  const config = {
    ...defaultConfig,
    auth: {
      ...defaultConfig.auth,
      loginUrl: `${IDP}/login?target=/management-ui/`,
      loginUrlDev: `${IDP}/login?target=/management-ui/`,
    },
  };
  await installMockBackend(page, { series: [makeSeries({ title: "Physik I" })], config });
  await page.route("**/graphql", (route) => {
    const body = route.request().postData() ?? "";
    if (!signedIn && /GetCurrentUser/.test(body)) {
      return route.fulfill({ status: 302, headers: { location: `${IDP}/login` }, body: "" });
    }
    return route.fallback();
  });
  await page.route(`${IDP}/**`, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Identity provider</h1>" }),
  );

  // 1. Deep link without a session: the shell hands off to the provider.
  await page.goto("/management-ui/series?page=1");
  await expect(page).toHaveURL(new RegExp(`^${IDP}/login`), { timeout: 15_000 });

  // 2. Signed in at the provider, which returns to the app root.
  signedIn = true;
  await page.goto("/management-ui/");

  // 3. The shell goes on to the page that was asked for.
  await expect(page).toHaveURL(/\/management-ui\/series\?page=1$/, { timeout: 15_000 });
  await expect(page.getByRole("cell", { name: "Physik I" })).toBeVisible({ timeout: 15_000 });
});

test("a redirect parameter pointing outside the app is not followed after sign-in", async ({
  page,
}) => {
  let signedIn = false;
  const config = {
    ...defaultConfig,
    auth: {
      ...defaultConfig.auth,
      loginUrl: `${IDP}/login?target=/management-ui/`,
      loginUrlDev: `${IDP}/login?target=/management-ui/`,
    },
  };
  await installMockBackend(page, { config });
  await page.route("**/graphql", (route) => {
    const body = route.request().postData() ?? "";
    if (!signedIn && /GetCurrentUser/.test(body)) {
      return route.fulfill({ status: 302, headers: { location: `${IDP}/login` }, body: "" });
    }
    return route.fallback();
  });
  await page.route(`${IDP}/**`, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Identity provider</h1>" }),
  );

  await page.goto(`/management-ui/login?redirect=${encodeURIComponent("//evil.example.invalid/")}`);
  await expect(page).toHaveURL(new RegExp(`^${IDP}/login`), { timeout: 15_000 });

  signedIn = true;
  await page.goto("/management-ui/");
  await expect(page.getByRole("link", { name: /home/i }).first()).toBeVisible({ timeout: 15_000 });
  expect(new URL(page.url()).pathname).toBe("/management-ui/");
});
