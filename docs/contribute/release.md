# Releases & versioning

For maintainers. Afterwards you'll know how a version reaches npm and the AMC Maven repository, for every supported Opencast major.

How a change gets from a merged PR to a published version. The day-to-day rules are in [`CONTRIBUTING.md`](../../CONTRIBUTING.md#versioning-changesets-and-deprecations); this page is the deeper reference, plus the operational details a maintainer needs to actually cut a release.

## What gets published — the plugin-author SDK

The published npm packages exist for **one purpose: writing plugins without checking out this monorepo.** Someone running `pnpm create-plugin` (or building a plugin in their own repo) installs a handful of `@oc-mui/*` packages and nothing else. That set — and only that set — is what we publish to npm.

Everything else stays `private: true` **permanently**. The feature plugins ship inside the application (as JARs / via the marketplace), not as libraries someone imports; the host-only infrastructure has no meaning outside the shell. `private: true` is therefore their intended end state, not a temporary pre-1.0 lock.

The set is decided **forward-looking**: it covers what a plugin author can legitimately need to write a plugin against the supported model — not merely what an in-tree plugin happens to import today. (Current imports are a floor: `@oc-mui/app-runtime`, for instance, has no in-tree plugin consumer but is imported by an external third-party plugin; `@oc-mui/tailwind-config` has no in-tree dependent but any plugin that builds its own Tailwind needs the preset.) The set is dependency-closed: nothing published depends on a non-published package.

**Published — the SDK (15 packages).**

| Package | Why a plugin author needs it |
|---|---|
| `@oc-mui/plugin-system` | `createPlugin`, `PluginManager`, extension-point registration |
| `@oc-mui/plugin-core` | shared extension-point identifiers every plugin may import |
| `@oc-mui/app-runtime` | `AppRuntimeProvider` / `useAppRuntime` and the standalone-app bootstrap (`StandaloneAppWrapper`, `bootstrapStandaloneApp`) an external/standalone plugin boots with |
| `@oc-mui/ui` | the React component library |
| `@oc-mui/tailwind-config` | the shadcn design-token preset, so custom plugin markup matches the host's styling |
| `@oc-mui/utils` | logger, asset URLs, deep-merge |
| `@oc-mui/i18n` · `@oc-mui/query` · `@oc-mui/router` · `@oc-mui/store` | the wrapper facades (i18next / TanStack Query / TanStack Router / Jotai) |
| `@oc-mui/ui-config` | `AppConfig` types + defaults |
| `@oc-mui/plugin-testing` | the contract-test harness (devDependency) |
| `@oc-mui/eslint-config` · `@oc-mui/typescript-config` · `@oc-mui/vite-config` | the shared lint / TS / build configs the scaffold wires in |

**Never published — stays `private: true` (7 packages).** The guiding rule: *publishing is a commitment* — every published package is a versioned public contract. Adding a package to npm later is a non-breaking change; un-publishing one is not. So when a package is a host internal rather than part of the authoring contract, it stays private until there's a concrete reason to expose it.

| Package | Why it is not an SDK package |
|---|---|
| `@oc-mui/plugin-core-episodes` · `-series` · `-upload` | feature plugins — application products, shipped via JAR/marketplace. The architecture forbids importing one plugin from another (communicate via extension points), so no author depends on these as packages. |
| `@oc-mui/plugin-admin-marketplace` | the host's admin product |
| `@oc-mui/plugin-example` | reference/scaffold source, read not installed |
| `@oc-mui/remote-plugin-loader` | host-side mechanism for loading remote plugins; an author writes a plugin, the host loads it |
| `@oc-mui/providers` | app-level provider composition; authors reach the same wiring through `@oc-mui/app-runtime`'s standalone wrappers. Promote it only if we commit to authors composing providers by hand. |

> The SDK packages carry full npm metadata (`description`, `repository`, `author`, `keywords`, `publishConfig.access = public`) and a per-package `LICENSE`, and are publishable: the `private` flags were dropped in the publish flip (PR #210). The one-time [first-release bootstrap](#first-release-bootstrap--one-time-checklist) ran on 2026-10-16.

### Publish-readiness checklist (the work before the flip)

Making the packages npm-installable was tracked as the following list — all of it is done, including the one-time [first-release bootstrap](#first-release-bootstrap--one-time-checklist) (2026-10-16):

- [x] **Metadata + per-package `LICENSE`** on the 15 SDK packages.
- [x] **React → `peerDependencies`** on `plugin-system`, `app-runtime`, `plugin-testing` (avoids duplicate-React in a consumer install).
- [x] **`exports` → built `dist/` + `files` allowlist** for every SDK package, so consumers get compiled JS, not raw `.ts`/`.tsx`. Pattern: tsup builds ESM JS → `dist/`; `tsc` emits `.d.ts` → `dist-types/` (also feeds api-extractor); package `exports` point **directly at `dist`** (dist-canonical; the former src/`publishConfig` indirection and the `development` condition were removed so published and local resolution can never diverge — the shell dev server resolves workspace sources via its own Vite aliases instead). All 15 SDK packages now ship `dist` (the 3 config packages ship source intentionally with a `files` allowlist). _Styling for external consumers works out of the box: `@oc-mui/ui`'s `globals.css` self-scans its own dist (so component classes are generated) and ships the design tokens + fonts, and Tailwind v4 auto-scans the consumer's project — so a plugin author just needs `@import "@oc-mui/ui/globals.css"`. The previous monorepo-specific `@source` globs (apps/plugins/.local-plugins) were moved out of the shared stylesheet into the shell's own Tailwind entry ([`apps/shell/src/app.css`](../../apps/shell/src/app.css)); verified against the visual-regression baselines (pixel-identical) and a real external Tailwind build._
- [x] **Verdaccio publish-smoke-test (the acceptance gate).** [`scripts/verify-sdk-publish.sh`](../../scripts/verify-sdk-publish.sh) (run via `pnpm test:sdk-publish`, CI: [`.github/workflows/sdk-publish.yml`](../../.github/workflows/sdk-publish.yml)) builds the SDK, strips `private`, publishes all 15 packages to a throwaway Verdaccio registry, then in a consumer project **outside the workspace** installs the SDK from that registry and runs a type-check (against the shipped `.d.ts`) + a runtime smoke test (against the shipped JS) of a real `createPlugin` plugin, and imports **every published entry point** once (a `files` field that forgets a module its own index imports passes the install and crashes every consumer — that is what this catches). This is the real proof that "a plugin can install and build against our packages without the monorepo." Everything is torn down on exit and the `private` flags restored from git.
- [x] **`pkg.pr.new` per-PR preview packages.** [`.github/workflows/preview-packages.yml`](../../.github/workflows/preview-packages.yml) publishes preview builds of the 15 SDK packages to the [pkg.pr.new](https://pkg.pr.new) CDN on each PR, and comments the install URLs, so anyone (e.g. a backend/plugin author) can `pnpm add https://pkg.pr.new/@oc-mui/<pkg>@<sha>` and test the exact artifacts from a branch before a permanent npm publish. It packs with `pnpm` (same pack path as a real publish) and rewrites workspace deps to sibling preview URLs, so the whole `@oc-mui` graph resolves from the CDN. pkg.pr.new **skips `private: true` packages**; the workflow still carries a strip-`private` step from the pre-flip era, which is vestigial today (no SDK package carries `private` anymore — the step is a harmless no-op kept as a guard; the runner checkout is throwaway). **One-time setup (maintainer):** install the [pkg.pr.new GitHub App](https://github.com/apps/pkg-pr-new) on the repo running the workflow — pkg.pr.new checks the App against `$GITHUB_REPOSITORY`, so install it wherever you want previews. Until it's installed the publish step is rejected and the job fails — deliberately visible, so a broken preview publish is never mistaken for a green check. (No npm token; pkg.pr.new is a preview CDN, not npm.)

Both closing tasks of the exports→dist effort are now in place — Verdaccio for the all-in-one acceptance gate, pkg.pr.new for low-friction per-branch testing. Together they are the standing answer to "can we test against staged packages before publishing?" — **yes**.

## Versioning model

Every workspace package under `packages/` and `plugins/` is **versioned independently** following [Semver 2.0](https://semver.org/). Apps under `apps/` (`shell`, `playground`) are not published and not versioned.

The six frozen contracts in [Contracts](../reference/contracts.md) layer additional rules on top of plain Semver — that page owns the contract names, versions, and owning packages. A breaking change to one of those surfaces is **always a major** bump of the affected package, even if Semver alone would say otherwise. Additive changes are minor; each contract spells out which is which.

## Picking the bump level

Decide based on what the change does to the package's **public surface** — the symbols listed in `package.json`'s `exports`, the public types they re-export, and any documented runtime contract.

| Bump | When |
|------|------|
| **Patch** | Internal refactor, performance, bug fix that keeps the same public signature. No visible behaviour change. |
| **Minor** | New export, new optional parameter, new method, new optional field on a public type. Existing consumers stay source- and binary-compatible. |
| **Major** | Removed or renamed export, changed signature, behaviour change that could break a consumer, breaking contract change. |
| **Empty** | Nothing to tell consumers — including a docs-only change such as a `README.md` *inside* `packages/*` or `plugins/*`, which is part of that versioned package and so still needs a changeset. `pnpm changeset --empty` records the decision. |

Plugin runtime API has the hard rule: anything that could break an existing plugin → **major** of `@oc-mui/plugin-system`; new capabilities that leave existing plugins working → **minor**. The loader rejects plugins whose declared `apiVersion` major doesn't match the host's `PLUGIN_API_VERSION`.

## Changesets

We use [Changesets](https://github.com/changesets/changesets) to track every user-facing change and generate per-package changelogs.

```bash
# After your change, in the repo root:
pnpm changeset
# Pick affected package(s), pick the bump level, write a one-line summary.
# The CLI writes a .changeset/<slug>.md file.

# Verify what your changeset releases — match --since to your PR's base branch:
pnpm changeset status --since=origin/develop

# Commit it alongside the rest of your PR.
```

CI **rejects** any PR that touches a versioned package without a changeset. Root config, the top-level `docs/` tree, and workflow changes need none because they touch no package — but a `README.md` *inside* `packages/*` or `plugins/*` is part of that versioned package and does; the authoritative rule and its only exemptions live in [AGENTS.md → Versioning](../../AGENTS.md#versioning--changesets-every-versioned-package-and-public-api-changes).

For an intentionally release-noteless change to a versioned package (a JSDoc typo, an internal refactor that briefly touches a public file), record the deliberate decision:

```bash
pnpm changeset --empty
```

### Dependabot pull requests

Dependabot opens grouped npm bumps and single major bumps. The changeset gate
treats them like any other PR — and that is deliberate: a dependency bump
inside a published package *is* a change consumers may notice (a bumped
peer range, a changed type signature in the API report). Before merging a
Dependabot npm PR, a maintainer therefore:

1. runs `pnpm api-check` on the branch and commits any regenerated
   `etc/<pkg>.api.md` (judge the diff — a changed public signature is a
   release note, not noise),
2. adds a changeset: `patch` for runtime dependencies of published packages,
   `pnpm changeset add --empty` when only dev/build tooling moved,
3. pushes both to the Dependabot branch (Dependabot stops rebasing a PR that
   carries human commits, which is fine).

GitHub Actions bumps touch no versioned package and pass the gate as-is.

## API surface drift detection

The Semver rules only work if we *notice* that an API has changed. To make the visible surface mechanically observable, every contract-stable package commits a per-package report under `packages/<pkg>/etc/<pkg>.api.md`. The reports are generated by [API Extractor](https://api-extractor.com/) and look like a flattened `.d.ts` of the public exports.

```bash
# After changing a public API
pnpm api-check
git diff packages/*/etc/*.api.md
# If intentional, commit the diff with a matching changeset.
```

CI runs `pnpm api-check:ci`, which compares the generated reports against the committed snapshots and fails the PR if they differ. Intentional changes commit the regenerated `etc/<pkg>.api.md` + changeset; unintentional changes get an immediate signal.

Ten packages are instrumented (they carry an `api-check` script):

- `@oc-mui/plugin-system`
- `@oc-mui/router`
- `@oc-mui/query`
- `@oc-mui/i18n`
- `@oc-mui/store`
- `@oc-mui/ui-config`
- `@oc-mui/app-runtime`
- `@oc-mui/utils`
- `@oc-mui/plugin-testing`
- `@oc-mui/ui`

They produce twelve report files: one per package, except `@oc-mui/ui`, which reports three entry points (`ui.api.md`, `ui-components.api.md`, `ui-hooks.api.md`).

Cross-package coupling visible in each report is intentional: when an upstream contract changes, every consumer's snapshot diff surfaces the break.

## Deprecations

Removing a public symbol is a major bump and requires a deprecation warning in the previous major.

1. Mark it `@deprecated` in JSDoc with a one-line reason and a pointer to the replacement.
2. Keep the old symbol working for one full major cycle. A symbol marked `@deprecated` in `1.x` may be removed only in `2.0.0`. The deprecation itself is a **minor** bump; the eventual removal is its own **major** changeset.
3. Emit a runtime warning in dev. Use `logger.warn` from `@oc-mui/utils`, gated behind `import.meta.env.DEV` so production callers don't pay the cost. Encouraged, not mandatory — type-only deprecations can't warn.
4. Document the deprecation in the changeset body so it lands in the changelog.

Plugin authors get a one-major-cycle grace window: when the host bumps `PLUGIN_API_VERSION` major, plugins compiled against the previous major are cleanly rejected by the loader with a "Plugin requires API major X, host provides Y" error.

## Branching model

| Branch | Role |
|---|---|
| **`develop`** | The one long-lived branch. Feature branches are cut from here and their PRs merge back here, each with a changeset. Releasing happens here too: every push runs [`release.yml`](../../.github/workflows/release.yml), which keeps a "Version Packages" PR open — merging that PR *is* the release, of the npm packages and of the JARs for every supported Opencast major at once. `.changeset/config.json`'s `baseBranch` is `develop`. |
| **`next/<topic>-<major>`** | A collection branch for a breaking change in several steps (below). Nothing is released from it. |
| **`preview`** | A throwaway build target for the test box ([below](#the-preview-stage--testing-a-change-before-it-reaches-develop)). |

There is no `main` and there are no release lines: one branch builds the JARs for every supported Opencast major, listed in [`opencast-targets.json`](../../opencast-targets.json) (see [Opencast targets and the product version](#opencast-targets-and-the-product-version)). The former `r/19.x` and `r/20.x` lines are retired — see [Retired release lines](#retired-release-lines).

### Collection branches for a breaking change in several steps

A change that is breaking as a whole and too large for one pull request is collected on a branch named **`next/<topic>-<major>`** (for example `next/ui-3.0`) instead of on `develop`. It keeps `develop` releasable while the steps land one by one: a half-finished major on `develop` would ship with the next release.

- **It is cut from `develop`** and deleted after its one closing merge back into `develop`. Nothing is released from it.
- **Each step is a pull request into the collection branch**, with its changeset, exactly as it would be into `develop`. The same checks run there: `test.yml`, `changeset.yml`, `jars.yml`, `preview-packages.yml` and `sdk-publish.yml` list `next/**` next to `develop`. The changesets pile up on the branch and are consumed by the first release after the closing merge.
- **`develop` is merged into it** before a step's pull request is opened, after a step's pull request is merged, and at least once a week. Always a merge commit, never a rebase or a squash: open step branches build on its history. CI is run again after every such merge before anything else is merged, because two changes that are green on their own can break the lockfile together.
- **The closing merge** `next/<topic>-<major>` into `develop` is an ordinary pull request with a merge commit. Merge `develop` into the branch once more right before it, so the pull request shows only the collected change.

### Opencast targets and the product version

The single home for the product-version model (PR/issue templates link here):

- **[`opencast-targets.json`](../../opencast-targets.json)** lists the Opencast versions every release is built for: **one entry per supported major, naming the oldest minor we support** — for example `["19.10", "20.5"]`. Each target's JARs are compiled against exactly that minor.
- **Why the oldest minor.** The Maven bundles (`management-ui-config`, `management-ui-graphql`, `management-ui-core`) bake their OSGi `Import-Package` ranges in at compile time, and the bundle plugin derives them from the Opencast version it compiles against: `[MAJOR.MINOR, MAJOR+1)`. A JAR built against `19.10` therefore requires `[19.10,20)` — it runs on 19.10 and every newer 19.x, refuses to start on 19.9, and refuses to start on 20 (`missing requirement … osgi.wiring.package=org.opencastproject.assetmanager.api version>=19.10.0 !(>=20.0.0)`). To support an older minor, lower the entry; its Opencast artifacts must be in the AMC Maven repository first (Opencast publishes no release artifacts to Maven Central), and the release checks that before it publishes anything.
- **[`VERSION`](../../VERSION)** at the repo root is the **product version** (e.g. `20.6.0`) — distinct from the independently-semver'd npm package versions. Its **major is the newest target's major** (the development default); its **minor and patch are shared by every target**. A release of `20.6.0` with the targets above publishes `management-ui-*-19.6.0.jar` (Opencast 19.10+, tag `v19.6.0`) and `management-ui-*-20.6.0.jar` (Opencast 20.5+, tag `v20.6.0`).
- **`VERSION` is bumped automatically inside the Version Packages PR**: `pnpm changeset:version` runs [`scripts/bump-product-version.mjs`](../../scripts/bump-product-version.mjs), which keeps the major and derives minor/patch from the npm bumps that PR contains (any minor/major package bump → product minor +1; only patches → product patch +1).
- **The poms are stamped by [`scripts/update-maven-versions.mjs`](../../scripts/update-maven-versions.mjs)** with a textual edit rather than the versions-maven-plugin: one pass sets the project version, the Opencast parent pin, `<opencast.version>` and the scaffold template (not a reactor module), with no JDK or network. `develop` always carries **development poms** — project version `<VERSION next patch>-SNAPSHOT` (`20.6.1-SNAPSHOT`), Opencast parent and `<opencast.version>` at `<VERSION major>-SNAPSHOT` (`20-SNAPSHOT`). `pnpm changeset:version` re-stamps them, so the Version PR moves the poms to the next development version together with `VERSION`; `pnpm poms:derive` does the same by hand and `pnpm poms:check` (run by `jars.yml`) fails on a drift. A release stamps the poms per target in a **release commit** that only its tag points to; a snapshot or PR build stamps them in the CI runner only.
- **The shell is built per target too.** The shell pom hands the project version to the frontend build (`VITE_APP_VERSION=${project.version}`), so a JAR stamped `19.6.0` carries a shell that shows `19.6.0` and publishes Opencast major 19 at boot (`setOpencastMajor`) — the major plugins ask about through `supportsOpencastMajor`. This holds for every Maven build: a release tag, a snapshot, or `develop`'s development poms (`20.6.1-SNAPSHOT`). Only `pnpm dev`/`pnpm build` outside Maven fall back to `VERSION`.
- **Adding a major** (say 21): add `"21.0"` (or the oldest 21 minor you support) to `opencast-targets.json`, set `VERSION`'s major to 21 in the same change (keep minor and patch), add `schema-21.graphql` ([below](#features-that-need-a-newer-opencast-major)) and run `pnpm poms:derive`. Every PR then builds against 21 as well, and the next release publishes it. If that change carries no changeset, the next push to `develop` already releases the new target at the current `VERSION`.
- **Dropping a major**: remove its entry. Its last release stays published and tagged.
- **Locally**, `./mvnw verify` builds the development poms against `<VERSION major>-SNAPSHOT`. To build a target the way CI does: `node scripts/update-maven-versions.mjs --release 19.10 && ./mvnw clean verify`, then `pnpm poms:derive` to return to development poms. Use `clean` when you switch targets — stale `target/` output keeps the previous target's ranges.

### The everyday loop

1. Branch a feature off `develop`; open a PR back into `develop` **with a changeset** (CI enforces it).
2. CI builds and tests the JARs for every Opencast target on that PR ([`jars.yml`](../../.github/workflows/jars.yml)), so a change that does not compile against the oldest supported minor of a major fails before it is merged. The JARs are attached to the run for 14 days.
3. Merged changes accumulate on `develop`. Every push to `develop` publishes snapshot JARs (`<MAJOR>.<MINOR>.<next patch>-SNAPSHOT`, one per target) to the AMC snapshots repository and updates the Version Packages PR.
4. To release, **merge the Version Packages PR**. The release workflow publishes the bumped packages to npm, then the JARs for every target, and tags and releases each target as `vNN.x.y` — see [Cutting a release](#cutting-a-release).

Where a change goes:

- **Everything goes to `develop`** — features and fixes alike. There is no other branch a change could need to reach.
- **Staging is built from `develop`**, so a change is on staging with the next staging deploy after its merge.
- **Every PR references the issue it works on** with `refs #123`. That keyword is what moves the issue on the planning board, through to `testing` once the build on staging contains it — see [Issue workflow](./issue-workflow.md#status).

### The preview stage — testing a change before it reaches `develop`

Staging runs `develop`, so `develop` must only receive changes that have already been looked at. Anything a human should see first goes through the **preview stage**:

| Stage | Branch | Environment | Content |
|---|---|---|---|
| Development | feature branch, PR | your dev server (`pnpm dev` against the test box) | one change |
| **Preview** | `preview` | the test box | `develop` plus every open PR labelled `preview` |
| Staging | `develop` | staging | everything merged and reviewed |
| Production | tags `vNN.x.y`, one per Opencast target | production | released versions only |

`preview` is a **throwaway build target, not a branch anyone works on**: it is regenerated as `develop` (`main` in the plugins repository) plus the PRs that carry the `preview` label, built on the test box, and never merged anywhere. When the test is done, the PR merges into `develop` as usual and the label comes off.

Rebuilding it by hand (until the workflow does it):

```bash
git checkout -B preview origin/develop
for b in <pr-branch> …; do git merge --no-ff --no-edit "origin/$b"; done   # conflicts here mean the candidates conflict — fix them in the PRs
git push -f origin HEAD:preview
```

Two candidates that conflict with each other show up here, before either reaches `develop`. A PR that is not visible in the UI (workflows, docs, dependency maintenance) skips the stage and merges directly.

### Features that need a newer Opencast major

Most changes are Opencast-agnostic and reach every target with the next release. Some depend on an API that exists only from a given major on — the first case is playlists (the GraphQL playlist API, Opencast 20+). They land on `develop` like everything else and ship to every target; the targets that cannot run them hide them.

1. **The schema is the contract, and it is shared.** `packages/query` commits one SDL per supported major (`schema-19.graphql`, `schema-20.graphql`, …); codegen runs against the newest one, so the generated code is identical for every target. `pnpm schema:validate` (part of `codegen:check`) enforces that each schema is a strict superset of the previous major's and that every document is valid against every schema it may meet.
2. **Put major-specific operations in `queries.ocNN.graphql`.** A document that only an Opencast NN backend can answer (the playlist operations, `queries.oc20.graphql`) lives in a file named after that major; the validator checks it against that major and newer only. Everything in `queries.graphql` must work on every supported major.
3. **Gate at run time, never by leaving code out.** Each target's shell publishes the major it was built for (`setOpencastMajor`, see [above](#opencast-targets-and-the-product-version)); a plugin asks `supportsOpencastMajor(20)` from `@oc-mui/utils` before it uses a major-specific hook and hides the feature with a clear notice otherwise. The same code ships to every target; the older backend simply never receives the operations it lacks.
4. **Java is compiled against every target.** `jars.yml` builds the backend against the oldest minor of each major, so Java that needs an Opencast API the oldest target lacks fails there. When the first such case comes up, it needs a per-major split (a Maven profile with a source folder per major, selected by the target); until then the backend source is the same for every target.

Features that work on every major need nothing special.

## Cutting a release

> **Note:** `.changeset/config.json` is set to `access: "public"` and the SDK packages carry no `private` flag — they are publishable as-is. The only special case is the very first publish of each package, which is a one-time manual step: [First-release bootstrap](#first-release-bootstrap--one-time-checklist).

Before any release — and especially before the first public 1.0 cut or any major bump of a contract-stable package — run the [release test protocol](./test-protocol.md). It's the integration-level gate that complements `pnpm verify`'s mechanical checks.

The automation lives in [`.github/workflows/release.yml`](../../.github/workflows/release.yml). It runs on every push to `develop`, and by hand via `workflow_dispatch` (a branch guard makes it a no-op anywhere but `develop`). The release flow:

1. **Merge your PRs into `develop`.** On each push the [`changesets/action`](https://github.com/changesets/action) opens (or updates) a **"Version Packages" PR** that aggregates the pending `.changeset/*.md` files into version bumps and changelog updates, bumps `VERSION` and moves the poms to the next development version.
2. **Review and merge the Version Packages PR.** The PR is opened with the workflow token, so **no CI workflows run on it**; the merge decision rests on `develop`'s own CI being green, which the PR does not change — it touches only versions, changelogs, `VERSION` and the pom versions.
3. **The release runs**, on the push that merged it. The release source is the last commit that changed `VERSION` — that merge — so every target is built from it, even one that a later run completes. Three jobs, in order:
   - **Plan** — no secrets, nothing published yet. For every target that has no tag yet it checks that the target's Opencast artifacts (`org.opencastproject:base` and every Opencast dependency of the root pom, at the target version) are in the AMC repository, and whether our own JARs of that version are already there: complete (root pom and feature pom present — the target only needs its tag), absent (to publish), or half-uploaded (root present, feature missing — an error). **Any problem fails the run here, before npm**, so a release never stops halfway because of something that could be known up front.
   - **npm** — `pnpm changeset:publish` publishes every bumped package and pushes the per-package git tags.
   - **JARs, one job per target**, only after npm succeeded, independent of each other:
     - **Release commit.** `update-maven-versions.mjs --release <target>` stamps the poms (project version `<MAJOR>.<MINOR>.<PATCH>`, Opencast parent and `<opencast.version>` at the target, no `-SNAPSHOT`) and the job commits `chore(release): <version> for Opencast <target>+` on top of the release source. This commit is never pushed to a branch — its tag is its only ref — so what is tagged is exactly what is published.
     - **Build and test without secrets.** `./mvnw verify` runs `pnpm install`, the frontend build (stamped with this target's version) and the unit tests — all third-party code runs here, before any credential exists in the job.
     - **Sign and deploy.** Only now does a second `setup-java` run write the Maven credentials and import the GPG key, and `./mvnw -Prelease -DdeployAtEnd=true -DskipTests deploy` signs and uploads to `https://mvn.academic-moodle-cooperation.org/releases`. The pnpm/frontend executions are skipped (`-Dskip.installnodepnpm -Dskip.pnpm -Dexec.skip`), reusing the build output, so no dependency script runs next to the secrets. `deployAtEnd` uploads nothing until every module has built and been signed.
     - **Tag + GitHub Release** `vNN.x.y` on the release commit, after the deploy: a tag means "published". The notes start at the previous tag of the same major (the tags are not on a branch, so GitHub cannot find it through the history), name the Opencast range the JARs require and the plugin runtime API version. Only the newest major is marked as the repository's latest release.

What happens when something fails — every step is idempotent, so the answer is almost always "fix the cause, then **Re-run failed jobs**":

| What fails | State afterwards | What to do |
|---|---|---|
| Plan (an Opencast artifact missing from the AMC repository, a half-uploaded version, an invalid `opencast-targets.json`) | Nothing published | Upload the Opencast version, delete the partial `org/amc/management/**/<version>/` directories, or fix the file — then re-run |
| npm publish | Possibly some packages on npm; no JARs, no product tags | Re-run failed jobs: `changeset publish` skips what is already on npm |
| One target's build or deploy | npm published, the other targets released, this target untagged | Re-run failed jobs. A deploy that broke off midway shows up in the next plan as half-uploaded: delete the partial directories first. A build that fails because of the code needs a patch release — `jars.yml` on every PR is there so this does not happen |
| Tag or GitHub Release | The JARs are uploaded, no tag | Re-run: the plan finds the JARs complete and the target only gets its tag and release |

A later push to `develop` also completes a missing target — built from the same release source — as long as no changesets are pending; re-running the failed run is the direct way.

Required repository secrets: `MVN_DEPLOY_USER` and `MVN_DEPLOY_PASSWORD` (deploy credentials for the AMC repository, releases and snapshots), `MAVEN_GPG_PRIVATE_KEY` (ASCII-armored private signing key) and `MAVEN_GPG_PASSPHRASE`. Signing is the `release` profile in the root `pom.xml` (`maven-gpg-plugin`, passphrase from `MAVEN_GPG_PASSPHRASE`); local builds and snapshots are unsigned.

The workflow runs `changesets/action` v2 on top of Changesets CLI 3 (since 2026-10-28). CLI 3 needs Node 22.11 or newer, which is why the root `engines` floor moved from 20 to 22.11 (Node 20 reached end of life in April 2026) and every workflow runs on Node 22. Two consequences of that pair worth knowing: `privatePackages` in `.changeset/config.json` keeps private packages versioned but untagged (CLI 3 would otherwise stop versioning them, which breaks the "every package is versioned" rule above), and `changeset version` now exits non-zero when nothing is pending, so never chain it into a script that must succeed on an empty queue.

There is no manual `pnpm publish` step — the single exception is the one-time [first-release bootstrap](#first-release-bootstrap--one-time-checklist), which has to run before the first release because OIDC cannot create a package that does not exist yet. If a release goes sideways, deprecate the bad version with `npm deprecate` rather than unpublishing.

If a manual publish is ever unavoidable (a registry incident, a bootstrap of a brand-new package), publish only from a **fresh clone at the tagged commit**, after `pnpm install --frozen-lockfile && pnpm build` — never from a working checkout with local edits, uncommitted changesets or a stale `dist/`. A stale local build once packed an SDK whose `dist/` did not match its sources; a fresh checkout is the only guard against that.

## Bugfixes

A fix lands on `develop` with a changeset, like any other change, and ships with the next release to every Opencast target. There is no backport and no forward merge: one branch, one fix, one release.

A **hotfix for an already released state while `develop` is not releasable** has no automated path yet. Keep `develop` releasable instead — the preview stage and the `next/` collection branches exist for that. Cutting a branch from a tag would need its own decision on how its npm packages (npm's `latest` tag) and its JAR versions are published.

## Retired release lines

Until this model, every Opencast major had its own release line: `r/19.x` (last release `v19.4.0`) and `r/20.x` (last release `v20.5.0`), with fixes forward-merged oldest line first. They receive nothing any more. Their tags stay. Because a branch runs its own copy of a workflow, a push to a retired line would still start its old `release.yml` — the lines must stay locked in the branch protection settings.

The first release from `develop` continues the shared numbering: with `VERSION` at `20.5.0` and a minor bump pending, it publishes `20.6.0` and `19.6.0` — the 19 target jumps from `19.4.0` to `19.6.0`.

## npm authentication: tokenless via Trusted Publishing (OIDC)

There is **no `NPM_TOKEN` secret**. The release workflow authenticates to npm with a short-lived [OIDC](https://docs.npmjs.com/trusted-publishers) identity token (it has `id-token: write`), so there is no long-lived credential to leak or rotate, and provenance attestations are generated automatically. OIDC publishing needs **npm ≥ 11.5.1 and Node ≥ 22.14.0** on the runner — the workflow's Setup Node (`node-version: 22`) + `npm install -g npm@11` steps guarantee this. The major is pinned on purpose: npm 12 changed the shape of `npm info --json` (an array instead of an object), which makes `changeset publish` believe nothing is published yet and republish every package — the 20.1.1 release failed exactly that way. Lift the pin only after checking that Changesets reads the new shape.

The one wrinkle is the **first publish of each package**: OIDC cannot create a package that does not exist yet, and a package cannot have a trusted publisher configured until it exists ([npm/cli#8544](https://github.com/npm/cli/issues/8544), still open). That makes the very first publish a one-time manual bootstrap — the checklist below. Every release after it is workflow-only and tokenless.

## First-release bootstrap — one-time checklist

> Run this **once**, before the first release ever. Everything here is manual by necessity; after step 4 the repo never publishes off-CI again. Every step needs maintainer rights (npm account with publish access, GitHub repo admin) — none of it can be done from CI or by an agent.
>
> **Done on 2026-10-16** from `r/20.x` (recorded in [#236](https://github.com/academic-moodle-cooperation/management-ui/issues/236)): the 15 packages were first-published by hand, the Trusted Publishers configured, and the first CI release `v20.1.0` ran tokenless. The checklist stays here as the procedure for the first publish of any *new* SDK package; the boxes below are the template, not the status.

**Preconditions**

- [ ] You are a member of the [`@oc-mui` npm org](https://www.npmjs.com/org/oc-mui) with publish rights.
- [ ] You have admin access to the GitHub repo (step 1 changes a repo setting).
- [ ] `pnpm verify` is green on `develop`.
- [ ] `pnpm test:sdk-publish` is green — the Verdaccio smoke test is the acceptance gate that the shipped artifacts actually install and type-check outside the workspace. Bootstrapping without it means the first thing on npm is unverified.

**1. Repo setting — let the action open the Version PR**

- [ ] *Settings → Actions → General → Workflow permissions*: **"Allow GitHub Actions to create and approve pull requests"** must be ON. Without it, `release.yml` fails when it tries to open the "Version Packages" PR.

**2. Publish each SDK package once, by hand**

- [ ] `npm login` — interactive, with 2FA. Nothing is stored in the repo; there is no CI token at any point.
- [ ] From a fresh clone of `develop`, with a clean tree and a fresh build:

  ```bash
  pnpm install --frozen-lockfile && pnpm turbo run build build:types && pnpm publish -r --access public --no-git-checks
  ```

  **Use `pnpm`, never plain `npm publish`.** pnpm rewrites the `workspace:*` dependency ranges to real versions at pack time; `npm publish` ships them verbatim and every install of the package then fails. `pnpm publish -r` skips `private: true` packages on its own, so the 7 host-internal packages stay unpublished.

- [ ] Confirm all 15 SDK packages landed (14 under `packages/` plus `@oc-mui/plugin-core` from `plugins/core/`):

  ```bash
  for p in app-runtime eslint-config i18n plugin-core plugin-system plugin-testing query router store tailwind-config typescript-config ui ui-config utils vite-config; do printf '%-28s %s\n' "@oc-mui/$p" "$(npm view "@oc-mui/$p" version 2>/dev/null || echo 'MISSING')"; done
  ```

**3. Configure a Trusted Publisher per package**

- [ ] For **each** published package on npmjs.com: *Package → Settings → Trusted Publisher → GitHub Actions*, naming this repo and `.github/workflows/release.yml`. Tick **Allow `npm publish`** under *Allowed actions*: npm's newer *staged publishing* (CI stages, a maintainer promotes) is the recommended mode, but Changesets runs a plain `npm publish`, so without the tick the release is rejected. Revisit once Changesets supports staging. Leave `npm dist-tag` unticked. A package without one falls back to token auth, which does not exist here — its next release fails.

**4. Verify the tokenless path before relying on it**

- [ ] Cut a throwaway patch release (an `--empty` changeset is enough) and confirm the workflow publishes without a token, and that the product tags (`vNN.x.y`, one per Opencast target) + GitHub Releases appear.

**5. Afterwards**

- [ ] npm creates a `0.0.0-stage` placeholder version for every new package at creation time (a 300-byte tarball, not installable in any useful sense). `latest` points at the real version, but deprecate the placeholders so nobody trips over them: `npm deprecate @oc-mui/<pkg>@0.0.0-stage "placeholder created by npm on first publish; use the latest version"` (one per package, needs 2FA).
- [ ] Rewrite the first product release's notes by hand: with no earlier tag to compare against, GitHub generates them from the whole repository history, and an `@scope` in an old PR title (e.g. `@workspace/*`) is parsed as a user mention and shows a stranger as a contributor. From the second release on the range is tag-to-tag and the notes are right as generated; keep package scopes in PR titles in backticks anyway.

- [ ] Delete nothing and unpublish nothing — a bad version gets `npm deprecate`, not an unpublish.
- [ ] Update this checklist's status in [#236](https://github.com/academic-moodle-cooperation/management-ui/issues/236) and close it.

> Recheck npm's trusted-publishing docs at flip time: if new packages can by then be pre-registered with a trusted publisher ([npm/cli#8544](https://github.com/npm/cli/issues/8544)), steps 2–3 collapse into "configure the publisher, let CI publish" and publishing is 100% CI from day one.

## See also

- [`CONTRIBUTING.md`](../../CONTRIBUTING.md#versioning-changesets-and-deprecations) — the day-to-day version of this page.
- [Contracts](../reference/contracts.md) — the frozen contracts.
- [`.changeset/config.json`](../../.changeset/config.json) — current changesets configuration.
- [`test-protocol.md`](./test-protocol.md) — end-to-end checklist to run before every release.
- [`ci.md`](./ci.md) — what runs on every PR.
