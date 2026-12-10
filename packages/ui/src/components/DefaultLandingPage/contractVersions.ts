import { PLUGIN_API_VERSION } from "@oc-mui/plugin-system";

const [apiMajor, apiMinor] = PLUGIN_API_VERSION.split(".");

/**
 * Contract versions shown as pills on the default landing page.
 *
 * The source of truth is `docs/reference/contracts.md`. The Runtime API version
 * is derived from the host constant `PLUGIN_API_VERSION`. The other contracts
 * have no constant in code, so their version is stated here once.
 * `contractVersions.test.ts` compares every entry with the contracts page and
 * fails when the two drift apart.
 */
export const CONTRACT_VERSIONS = {
  manifest: "1.2",
  runtimeApi: `${apiMajor}.${apiMinor}`,
  theme: "3.0",
  config: "1.0",
} as const;
