# Releases & versioning

For maintainers. Afterwards you'll know how a version reaches npm and a release line.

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

Modeled on the Opencast project's GitFlow-style branching. Two branch roles matter for releases:

| Branch | Role |
|---|---|
| **`develop`** | Integration. Feature branches are cut from here and their PRs merge back here, each with a changeset. The latest integrated code — not yet released. `.changeset/config.json`'s `baseBranch` is `develop`. |
| **`r/NN.x`** | Release lines, named after the Opencast major they target (e.g. `r/19.x` ↔ Opencast 19). Releasing happens **here**: every push runs [`release.yml`](../../.github/workflows/release.yml), which opens a "Version Packages" PR — merging that PR *is* the release. A line is cut from `develop` when its major is ready to ship, and the newest lines are then maintained in parallel (see [Bugfixes across multiple release lines](#bugfixes-across-multiple-release-lines)). |

There is no `main` branch: `develop` collects, the `r/NN.x` lines ship.

### Collection branches for a breaking change in several steps

A change that is breaking as a whole and too large for one pull request is collected on a branch named **`next/<topic>-<major>`** (for example `next/ui-3.0`) instead of on `develop`. It keeps `develop` releasable while the steps land one by one: a half-finished major on `develop` would ship with the next sync into a release line.

- **It is cut from `develop`** and deleted after its one closing merge back into `develop`. Nothing is released from it, and it must not start with `r/`: the release, forward-merge and guard workflows react to `r/**`.
- **Each step is a pull request into the collection branch**, with its changeset, exactly as it would be into `develop`. The same checks run there: `test.yml`, `changeset.yml`, `preview-packages.yml` and `sdk-publish.yml` list `next/**` next to `develop` and `r/**`. The changesets pile up on the branch and are consumed by the first release after the closing merge.
- **`develop` is merged into it** before a step's pull request is opened, after a step's pull request is merged, and at least once a week. Always a merge commit, never a rebase or a squash: open step branches build on its history. CI is run again after every such merge before anything else is merged, because two changes that are green on their own can break the lockfile together.
- **The closing merge** `next/<topic>-<major>` into `develop` is an ordinary pull request with a merge commit. Merge `develop` into the branch once more right before it, so the pull request shows only the collected change.

### Release lines and the product version

The single home for the product-version model (PR/issue templates link here):

- **`r/NN.x`** are the long-lived release branches, one per supported Opencast major; **`develop`** is the integration branch every feature PR targets. A line is cut from `develop` when its major is ready.
- **[`VERSION`](../../VERSION)** at the repo root is the **product version** — the version of the JARs, distinct from the independently-semver'd npm package versions. It reads **`<Opencast major>.<Opencast minor>.<release>`**: `20.9.2` is the third release built for Opencast 20.9. The first two numbers are not ours to choose — they name the Opencast version the line is built for; the third counts our releases for it and is the only one a release moves.
- **It is not semantic versioning.** A feature, a fix and a breaking change all move the last number: `20.9.1` → `20.9.2` can break plugins. What tells whether a plugin fits is the **plugin API version** (`PLUGIN_API_VERSION` in `@oc-mui/plugin-system`, semver'd like every npm package), which is why it is shown next to the product version everywhere a release is named: the changelog, the GitHub Release title (`Management UI v20.9.2 · Opencast 20.9 · Plugin API 2.0.0 · breaking for plugins`) and the app's footer.
- **Each line is built for the newest Opencast minor of its major, and only for it.** The release compiles against `org.opencastproject:base:<MAJOR.MINOR>` of `VERSION`, and the bundle plugin derives the OSGi import ranges from that: a `20.9.x` bundle requires `[20.9,21)`. It runs on Opencast 20.9 and every newer 20.x; it does not start on 20.8. Older minors are deliberately not supported — an installation upgrades Opencast within its major first. Moving a line to a newer minor is [a pull request of its own](#a-newer-opencast-minor).
- **`VERSION` is bumped inside the Version Packages PR**: `pnpm changeset:version` runs [`scripts/release/product-release.mjs`](../../scripts/release/product-release.mjs), which adds 1 to the release number when the PR contains any package bump — unless `VERSION` has no tag yet (a line's first release for a new Opencast minor), in which case it is released as it is.
- **The poms follow `VERSION`**, stamped by [`scripts/update-maven-versions.mjs`](../../scripts/update-maven-versions.mjs) with a textual edit (one pass over the project version, the Opencast parent pin, `<opencast.version>` and the scaffold template, with no JDK or network). A branch always carries **development poms**: project version `<VERSION next release>-SNAPSHOT` (`20.9.3-SNAPSHOT`), Opencast pins `<major>-SNAPSHOT`. The Version PR re-stamps them together with `VERSION`, so nothing is pushed to the branch after a release. At release time the workflow builds a **release commit** on top of the branch tip — project version `VERSION`, Opencast pins `MAJOR.MINOR`, no `-SNAPSHOT` anywhere — which is tagged and published but **never pushed to a branch**: the tag is its only ref, so tag `v20.9.2` is exactly what `management-ui-*-20.9.2.jar` was built from. `pnpm line:derive` re-stamps the development poms by hand (after a merge took another line's values); `pnpm line:check` is the CI guard.
- Fixes flow **oldest affected line → newer lines → `develop`** via forward merges (merge commits, never squash) — the full flow is [Bugfixes across multiple release lines](#bugfixes-across-multiple-release-lines) below.

### Product changesets and the product changelog

The npm packages each have a `CHANGELOG.md`, written by Changesets. The product has its own: **`CHANGELOG-<major>.md`** at the repo root, one file per Opencast major ([`CHANGELOG-20.md`](../../CHANGELOG-20.md)). One file per major because every line releases on its own: a line only ever writes its own file, so the files never conflict in a forward merge.

- **What a section contains.** Everything the release ships, since the shell bundles every package: the Opencast and plugin API versions on top, then — if any — **Breaking for plugins** (every published package whose major moved, and a plugin API major), the **Product** notes, the other changes with the packages they touch, and the package versions. The same section is the body of the product's GitHub Release.
- **Product notes come from product changesets.** `backend/` is the private package **`@oc-mui/product`** (never published; its version is `VERSION`). A change to the Java backend or the shell picks it in `pnpm changeset` and says what admins and users will notice. The bump type does not move the version — the release number always goes up by one — but `major` marks the note as **Breaking** in the changelog; use it when an upgrade needs action (a config key that became required, say). CI requires a changeset for backend changes through `changeset status`, and for shell changes through [`check-product-changeset.mjs`](../../scripts/release/check-product-changeset.mjs) (the shell is an app on the Changesets ignore list); `pnpm changeset --empty` remains the way to say "nothing to tell". Never name `shell` or `playground` in a changeset: they are apps on the Changesets ignore list, `changeset version` does not consume such a file, and the check rejects it — shell notes go to `@oc-mui/product`.
- **It is written by the Version Packages PR** ([`product-release.mjs`](../../scripts/release/product-release.mjs) reads the pending changesets before `changeset version` consumes them), so the section is reviewed where the version bumps are. The newest section is repeated in `backend/CHANGELOG.md`, which the changesets action needs to describe the Version PR; do not edit or delete that file.
- **A prepared release that never got its tag keeps its section.** If changesets land while `VERSION` is prepared but untagged (the release run failed and nobody re-ran it), the next Version PR does not rewrite that section: it takes the next number, says it contains the earlier one, and marks the earlier section **Never released**.

### A newer Opencast minor

[`opencast-minor.yml`](../../.github/workflows/opencast-minor.yml) checks weekly whether the AMC Maven repository carries a newer Opencast minor for a line, complete with every artifact the build needs. If so it opens a pull request against the line that sets `VERSION` to `<major>.<minor>.0`, re-stamps the poms and writes the changelog section of that version ("First release built for Opencast …"). **It never merges it.** From that release on the bundles no longer start on the older minor, so a maintainer decides when the line moves. **Merging it is the release**: with no changeset waiting on the line, the push runs the release leg for `<major>.<minor>.0` straight away. If changesets are waiting, the Version PR comes first; it keeps the version and rewrites the section with their notes. The pull request carries no changeset on purpose — one would travel to the other lines with the forward merge and cut a release there. `line-pins-guard.yml` lets exactly this kind of `VERSION` change through. The pull request is opened with the workflow token and therefore starts no CI: close and reopen it to run the checks. Opencast itself has to be uploaded to the AMC repository first; it publishes no release artifacts to Maven Central.

### The everyday loop

1. Branch a feature off `develop`; open a PR back into `develop` **with a changeset** (CI enforces it). CI also builds the JARs, in development state and the way the release builds them ([`jars.yml`](../../.github/workflows/jars.yml)).
2. Features accumulate on `develop` along with their changesets.
3. To release, **merge `develop` into the oldest release line** (`r/19.x`) — or branch `r/NN.x` from `develop` for a new major; a new line needs its own `VERSION` (`NN.<Opencast minor>.0`, then `pnpm line:derive`) before its first push, the release workflow refuses a line whose `VERSION` belongs to another major. `develop` goes into the oldest line only; the newer lines receive it through the forward merges of step 4. What needs a newer Opencast stays gated at run time — see [Features that need a newer Opencast major](#features-that-need-a-newer-opencast-major).
4. **Forward-merge upward before releasing anything**: `r/19.x` → `r/20.x`. [`forward-merge.yml`](../../.github/workflows/forward-merge.yml) opens that PR on every push to a line. The changesets have to reach every line *before* any line's Version PR is merged (the release workflow refuses otherwise — [why](#bugfixes-across-multiple-release-lines)).
5. On each line, the changesets action opens a **"Version Packages" PR** (package bumps, `VERSION`, poms, `CHANGELOG-<major>.md`). Merge it → the workflow publishes the bumped packages to npm (newest line only), publishes the signed JARs to the AMC Maven repository, tags `vNN.x.y` and creates the GitHub Release.
6. Forward-merge the newest line back into `develop` so the version bumps flow back.

Where a change goes:

- **Features and ordinary fixes** go to `develop`. They never land on a release line directly; the lines receive them through steps 3 and 4.
- **Only an urgent bugfix** for what is already deployed lands on a release line itself — the oldest affected one — and travels upward and into `develop` by forward merges (see [Bugfixes across multiple release lines](#bugfixes-across-multiple-release-lines)).
- **Staging is built from the release line**, so `develop` is synced into the lines before every staging deploy, whether or not a release follows. A change merged into `develop` is therefore not on staging until the next sync and deploy.
- **Every PR references the issue it works on** with `refs #123`. That keyword is what moves the issue on the planning board, through to `testing` once the build on staging contains it — see [Issue workflow](./issue-workflow.md#status).

### The preview stage — testing a change before it reaches `develop`

Staging runs the release line, which receives `develop` through a sync before each staging deploy, so `develop` must only receive changes that have already been looked at. Anything a human should see first goes through the **preview stage**:

| Stage | Branch | Environment | Content |
|---|---|---|---|
| Development | feature branch, PR | your dev server (`pnpm dev` against the test box) | one change |
| **Preview** | `preview` | the test box | `develop` plus every open PR labelled `preview` |
| Staging | `r/NN.x`, synced from `develop` | staging | everything merged and reviewed |
| Production | tag `vNN.x.y` on `r/NN.x` | production | released versions only |

`preview` is a **throwaway build target, not a branch anyone works on**: it is regenerated as `develop` (`main` in the plugins repository) plus the PRs that carry the `preview` label, built on the test box, and never merged anywhere. When the test is done, the PR merges into `develop` as usual and the label comes off.

Rebuilding it by hand (until the workflow does it):

```bash
git checkout -B preview origin/develop
for b in <pr-branch> …; do git merge --no-ff --no-edit "origin/$b"; done   # conflicts here mean the candidates conflict — fix them in the PRs
git push -f origin HEAD:preview
```

Two candidates that conflict with each other show up here, before either reaches `develop`. A PR that is not visible in the UI (workflows, docs, dependency maintenance) skips the stage and merges directly.

### Features that need a newer Opencast major

Most changes are Opencast-agnostic and should reach every supported line. Some depend on an API that exists only from a given major on — the first case is playlists (the GraphQL playlist API, Opencast 20+). The everyday loop does not change for them: they land on `develop`, get tested there together with everything else, and ship with the next release of each line that can run them. What changes is the sync into older lines.

1. **The schema is the contract, and it is shared.** `packages/query` commits one SDL per supported major (`schema-19.graphql`, `schema-20.graphql`, …) on every branch; codegen runs against the newest one, so the generated code is identical on every line. `pnpm schema:validate` (part of `codegen:check`) enforces that each schema is a strict superset of the previous major's and that every document is valid against every schema it may meet.
2. **Put major-specific operations in `queries.ocNN.graphql`.** A document that only an Opencast NN backend can answer (the playlist operations, `queries.oc20.graphql`) lives in a file named after that major; the validator checks it against that major and newer only. Everything in `queries.graphql` must work on every supported major.
3. **Gate at build/run time, never by reverting.** The shell publishes the major it was built for (`VERSION`'s major, via `setOpencastMajor`); a plugin asks `supportsOpencastMajor(20)` from `@oc-mui/utils` before it uses a major-specific hook and hides the feature with a clear notice otherwise. Java code against newer Opencast APIs lives in the backend bundle, which is built per major anyway. Nothing is reverted on a sync branch any more: the same code ships on every line, the older backend simply never receives the operations it lacks.

Features that work on every major need nothing special: no label, and the next `develop → r/NN.x` sync carries them. "Oldest line first" applies to **bugfixes** on a release line, not to features — see [Bugfixes across multiple release lines](#bugfixes-across-multiple-release-lines).

## Cutting a release

> **Note:** `.changeset/config.json` is set to `access: "public"` and the SDK packages carry no `private` flag — they are publishable as-is. The only special case is the very first publish of each package, which is a one-time manual step: [First-release bootstrap](#first-release-bootstrap--one-time-checklist).

Before any release — and especially before the first public 1.0 cut or any major bump of a contract-stable package — run the [release test protocol](./test-protocol.md). It's the integration-level gate that complements `pnpm verify`'s mechanical checks.

The automation lives in [`.github/workflows/release.yml`](../../.github/workflows/release.yml), which runs on every push to an **`r/**`** release line (see [Branching model](#branching-model)). It can also be started manually via `workflow_dispatch`, but a branch guard in the workflow makes it a no-op unless it runs on an `r/` branch — dispatching it from `develop` does nothing. Runs for one line never overlap and none is dropped: a push that arrives during a release waits its turn (`queue: max`). The release flow:

1. **Push the release line `r/NN.x`** ([the everyday loop](#the-everyday-loop), steps 3 and 4). On the push, the [`changesets/action`](https://github.com/changesets/action) opens (or updates) a **"Version Packages" PR** against that line: the package bumps and changelogs, the new `VERSION`, the poms at the next development version and the release's section in `CHANGELOG-<major>.md`.
2. **Review and merge the Version Packages PR.** The PR is opened with the workflow token, so **no CI workflows run on it** (only `version-pr-guard.yml`, which runs on every Version PR); the merge decision rests on the line's own CI being green, which the PR does not change — it touches only versions and changelogs. Read the product changelog section here: it is what the GitHub Release will say.
3. **The release runs** on the push that merged it, in this order:
   - **Line check**: the branch must be `r/<major>.x` and `VERSION` must be of that major.
   - **Changeset guards** ([`changeset-guard.mjs`](../../scripts/release/changeset-guard.mjs)), on the line's history since its last release: no pending changeset was deleted by a merge that brought another line's Version commit along; on an older line, every changeset its Version PR consumed reached the newer lines; on the newest line, no published package has a lower version than at the last release, and on the release leg none changed its version without a new changelog section that names it. On an older line the step also **warns** (without failing) when changesets another line released arrive that never were pending here — right for a fix of the newer line only, wrong when the newer line was released first; then add a changeset naming `@oc-mui/product` before releasing. A changeset meant for one line only carries a line starting with `line-only:` in its text and should name only `@oc-mui/product`; the guards do not expect it on other lines. The guards read first-parent history: merge release lines through pull requests with merge commits, never fast-forward. A new line is read from the commit that gave it its own `VERSION`.
   - **Pre-flight** — no secrets, nothing published yet ([`plan.mjs`](../../scripts/release/plan.mjs)). It looks at the tag `v<VERSION>`, its GitHub Release, and every file a complete release consists of in the AMC repository (each module's pom, each bundle's JAR, the feature descriptor, and their signatures), and decides what is left to do. To publish, Opencast `MAJOR.MINOR` of `VERSION` must be in the AMC repository — the parent and every Opencast dependency. **Anything that would make the release fail later fails it here, before npm.**
   - **npm** (newest line only): `pnpm changeset:publish` publishes every bumped package and pushes the per-package git tags.
   - **Release commit.** `update-maven-versions.mjs --release` rewrites the poms on a detached checkout of the branch tip and the job commits `chore(release): <VERSION>`. It fails if any `-SNAPSHOT` is left or the parent pin is not `MAJOR.MINOR`. This commit is not pushed to a branch.
   - **Build without secrets.** `./mvnw verify` runs `pnpm install`, the frontend build and the bundle build — all third-party code runs here, before any credential exists in the job. (It runs no tests: the frontend tests are `test.yml`'s job and there are no Java tests.)
   - **Sign and deploy.** Only now does a second `setup-java` run write the Maven credentials and import the GPG key, and `./mvnw -Prelease -DdeployAtEnd=true -DskipTests deploy` signs and uploads to `https://mvn.academic-moodle-cooperation.org/releases`. The pnpm/frontend executions are skipped (`-Dskip.installnodepnpm -Dskip.pnpm -Dexec.skip`), reusing the build output, so no dependency script runs next to the secrets. `deployAtEnd` uploads nothing until every module has built and been signed. The Opencast parent POM would send `deploy` to Sonatype Central (it loads `central-publishing-maven-plugin` as an extension); the root `pom.xml` switches that extension off.
   - **Verify the upload**: every expected file must be readable in the repository.
   - **Product tag** `v<VERSION>` on the release commit — a tag means "published".
   - **GitHub Release**, as a step of its own: titled with the product, Opencast and plugin API versions (and *breaking for plugins* when it is), with the section of `CHANGELOG-<major>.md` as its body, followed by GitHub's list of merged pull requests since the previous release of the same major. Only the newest line's release is marked as the repository's latest.

   Nothing is pushed to the branch afterwards. Because the tagged commit is off the branch, `git log` on the branch never shows release poms and forward merges carry no release-state files.

What happens when something fails — every step can be repeated, so the answer is almost always "fix the cause, then **Re-run failed jobs**":

| What fails | State afterwards | What to do |
|---|---|---|
| Line check: `VERSION` belongs to another major | Nothing published | A forward merge (or a new line) took another line's `VERSION`. Set it back, run `pnpm line:derive`, push |
| Changeset guards: changesets were removed without being released | Nothing published | A forward merge of a released older line (or a `develop` sync after a newer line's release) came before this line's Version PR, or a merge resolution dropped the files. Through a pull request, restore the named changeset files from the parent of that merge (`<merge>^1`), under the same names. **On the newest line** you may also set back, from the same commit, the `version` fields and the `CHANGELOG.md` entries of the packages the merge bumped (nothing else in their `package.json`) — otherwise the versions move twice, which is only cosmetic. **On an older line** change the restored files' front matter to name only `"@oc-mui/product"` (the newer line released the packages already) and never set package versions back: a later forward merge would carry the lower versions upward. Merge the Version PR before the next forward merge. To drop a changeset on purpose, restore it with an empty front matter. A re-run alone stays red |
| Changeset guards: a consumed changeset never was pending on a newer line | Nothing published | Bring the change to the newer line **with its changeset** through a pull request (cherry-pick it; add only the changeset file if the code is there already), re-run. Merging the forward-merge PR does not help: it carries the file already deleted |
| Changeset guards: package versions changed without a release (newest line) | Nothing published | A merge brought version bumps of another line along, and no new section of this line's changelog names the packages. Add a changeset for the change behind them (the next push opens the Version PR), or set the versions back to the last release if the change is not meant for this line |
| Changeset guards: a package has a lower version than at the last release (newest line) | Nothing published | A merge from an older line carried lower package versions upward; npm has the higher ones already and would skip the next publish silently. Through a pull request, restore the `version` fields and `CHANGELOG.md` files of the named packages from this line's last release. Adding a changeset does not repair this |
| Pre-flight: a later version of this major is already tagged | Nothing published | The run is out of date (a re-run of an old run). Release from the current tip of the line instead |
| Pre-flight: Opencast `MAJOR.MINOR` is not in the AMC repository | Nothing published | Upload that Opencast version, re-run |
| Pre-flight: the version is only partly in the AMC repository (it names the missing files) | Nothing new published | Delete the partial `org/amc/management/**/<VERSION>/` directories there, re-run. The repository rejects re-uploads of a version, so a half upload cannot be completed |
| npm publish | Possibly some packages on npm; no JARs, no product tag | Re-run: `changeset publish` skips what is already on npm |
| Build or deploy of the JARs | npm published, no product tag | Re-run. A deploy that broke off midway shows up in the next pre-flight as a partial version (the row "only partly in the AMC repository") |
| Verify, or the tag push | The JARs are uploaded, no tag | Re-run **that run**: the pre-flight finds the JARs complete and only tags and releases. The published root pom records the commit the JARs were built from (`management-ui.source`); a run on any other commit refuses to tag, because the tag would name code that is not in the JARs |
| GitHub Release | Tag pushed, no GitHub Release | Re-run: the pre-flight asks for the GitHub Release only, exactly once |

The decisions behind that table are `planRelease` in [`scripts/release/lib.mjs`](../../scripts/release/lib.mjs), with a unit test per row (`pnpm test:release`, run by `jars.yml` on every PR together with a deploy of the release build into a local directory).

Required repository secrets: `MVN_DEPLOY_USER` and `MVN_DEPLOY_PASSWORD` (deploy credentials for the AMC repository), `MAVEN_GPG_PRIVATE_KEY` (ASCII-armored private signing key) and `MAVEN_GPG_PASSPHRASE`. Signing is the `release` profile in the root `pom.xml` (`maven-gpg-plugin`, passphrase from `MAVEN_GPG_PASSPHRASE`); local builds are unsigned unless you pass `-Prelease`.

The workflow runs `changesets/action` v2 on top of Changesets CLI 3 (since 2026-10-28). CLI 3 needs Node 22.11 or newer, which is why the root `engines` floor moved from 20 to 22.11 (Node 20 reached end of life in April 2026) and every workflow runs on Node 22. Two consequences of that pair worth knowing: `privatePackages` in `.changeset/config.json` keeps private packages versioned but untagged (CLI 3 would otherwise stop versioning them, which breaks the "every package is versioned" rule above), and `changeset version` now exits non-zero when nothing is pending, so never chain it into a script that must succeed on an empty queue.

There is no manual `pnpm publish` step — the single exception is the one-time [first-release bootstrap](#first-release-bootstrap--one-time-checklist), which has to run before the first release because OIDC cannot create a package that does not exist yet. If a release goes sideways, deprecate the bad version with `npm deprecate` rather than unpublishing.

If a manual publish is ever unavoidable (a registry incident, a bootstrap of a brand-new package), publish only from a **fresh clone of the release line at the tagged commit**, after `pnpm install --frozen-lockfile && pnpm build` — never from a working checkout with local edits, uncommitted changesets or a stale `dist/`. A stale local build once packed an SDK whose `dist/` did not match its sources; a fresh checkout is the only guard against that.

## Bugfixes across multiple release lines

Like Opencast, we support the newest release lines in parallel (Opencast itself supports three majors, e.g. 18/19/20). `release.yml` triggers on every `r/**` push with a per-branch concurrency group, so **each line is an independent release machine** — the Opencast flow ("fix the oldest affected line, forward-merge upward") maps directly.

**A hotfix in short** — for a fix that must ship without the rest of `develop`: (1) merge the fix, with its changeset, into the oldest affected line; (2) merge the forward-merge PRs upward, line by line; (3) merge each line's Version PR — that releases the fix on every line; (4) merge the newest line's forward-merge PR into `develop`. The order of (2) and (3) is not a matter of taste: releasing a line first consumes the changeset there, and the newer lines then receive the code without a release, a changelog entry or an npm publish. The steps in detail:

1. **Fix the oldest affected line.** PR (fix + changeset, usually `patch`) against e.g. `r/18.x`, merge it there.
2. **Forward-merge before releasing** — `r/18.x → r/19.x → r/20.x → develop`, one PR each, merged as **merge commits** (never squash — squash diverges the histories permanently). Two pieces of automation carry this rule so nobody has to remember it:
   - `forward-merge.yml` opens (or refreshes) the PR to the next line up on every `r/**` push, so the pending chain is always visible.
   - the **changeset guards** in `release.yml` abort an older line's release, before anything is tagged or published and on every later push until it is repaired, while any changeset its Version PR consumed never reached a newer line (`version-pr-guard.yml` expresses the same rule on the Version PR itself, but PRs opened with the workflow token get no workflow runs, so the release-time gate is the enforced one). Two kinds of changeset are exempt because they never travel upward by design: an **empty** changeset (no package in its front matter — the placeholder a post-release sync into an older line needs to satisfy `Changeset present`) and one whose text contains the marker `line-only` (a line's own schema pin, for example); write that word into any changeset that must stay on one line — the failure mode it prevents is silent: releasing first carries the changeset **deletion** upward, and the fix ships on the newer line without a version bump or changelog entry.
   Forward-merging *before* any line's Version PR is merged carries the **changeset file** to every line, so each line's own Version PR consumes its own copy and produces that line's release (e.g. `19.10.3` on the 19-line and `20.9.5` on the 20-line, each with the fix in its `CHANGELOG-<major>.md`).
3. **Resolve version metadata toward the newer line.** Forward merges conflict in `package.json` versions, the packages' `CHANGELOG.md`s, `VERSION` and the pom versions: always keep the **target (newer) line's** values and take only the fix itself. The GraphQL schemas and the generated code are **not** line-local any more (one SDL per major, generated from the newest — see [Features that need a newer Opencast major](#features-that-need-a-newer-opencast-major)); they merge like any other file. The Opencast parent pin in the poms and the scaffold template follow `VERSION`'s major, and the pom versions are line-local too: resolve conflicted poms to the target's side first (`git checkout --ours -- '*pom.xml'`), restore `VERSION`, then run `pnpm line:derive` and the poms are right again (it stamps the development state for `VERSION`: project version and pins, and the version of the product package in `backend/package.json`). Check `VERSION` even after a merge **without** conflicts: when the older line already contains the newer line's tip, git takes the older line's `VERSION` silently (`line-pins-guard.yml` catches it on the pull request, and the release workflow refuses to release a line with a foreign `VERSION`). `backend/CHANGELOG.md` is rewritten by every Version PR; keep the target's copy. The product changelogs do not conflict: each line writes only its own `CHANGELOG-<major>.md`. `VERSION` is per-line by design (`19.10.3` on `r/19.x`, `20.9.5` on `r/20.x`) and is bumped **automatically** inside the Version PR; the Maven/JAR versions follow it at release time — see [Release lines and the product version](#release-lines-and-the-product-version). Two traps to know: a merge into a line is often **conflict-free and still wrong** — the first `develop → r/NN.x` sync after a closing merge (`r/NN.x → develop`) finds develop already *containing* the line and silently takes develop's version of every line-local file, so compare the merge result against the target line (`git diff --name-status` right after the raw merge) before trusting it; and `line-pins-guard.yml` fails any PR against `r/NN.x` whose `VERSION` major or Opencast parent version does not match the line, so such a merge cannot land unnoticed (tracked for a structural fix in #443).
4. **Release each line** by merging its Version PR. One ordering rule: once an older line is released, **merge the newer line's Version PR before the next forward merge from the older line**. `forward-merge.yml` opens that forward-merge PR right after the older line's release; merged first, it deletes the newer line's pending changesets and brings the package bumps along, and the changes would ship there without a release or a changelog entry. The same happens the other way round: syncing `develop` into the older line after the newer line was released, but before the older line's own Version PR. `release.yml` fails such a push (the changeset guards) and names the files; it stays red until they are restored (how differs between the newest and an older line, see the failure table under [Cutting a release](#cutting-a-release)). **Oldest line first, always:** a newer line that takes `develop` directly and releases before the older line got the same changes leaves the older line with nothing pending — it would release them without a changelog entry (the guards only warn about this).
5. **Only the newest line publishes npm — and only it creates package tags.** `release.yml` computes the newest existing `r/NN.x` at run time: the newest line runs `changeset publish` (npm + per-package git tags, npm-tagged `latest` — correct by construction). An **older line touches neither npm nor the package tags**: the lines carry identical package versions, and a git tag name can exist only once — so an older line's release leg produces only its product tag (`vNN.x.y`) and GitHub Release. Older lines ship as JARs. No manual `npm dist-tag` repointing exists anymore.
6. **Every line rebuilds its own backend bundles.** The Maven bundles (`management-ui-config`, `management-ui-graphql`, `management-ui-core`) bake their OSGi `Import-Package` ranges in at compile time, so a JAR built against one Opencast major refuses to start on the next (`missing requirement … osgi.wiring.package=org.opencastproject.assetmanager.api version>=19.10.0 !(>=20.0.0)`). Each line therefore ships its own JARs, built from that line's `org.opencastproject:base` parent. The npm packages carry no such constraint — that asymmetry is exactly why the two artifact families are versioned differently.

**Alternative (cherry-pick/backport):** land the fix on `develop` first and cherry-pick it (with its changeset) onto each supported line. Changesets handles this equally well, and it avoids the version-metadata conflicts of step 3 — at the price of one backport PR per line and no shared history. Use it as the fallback when a forward-merge would drag along commits a line must not receive; the default remains the Opencast-style flow above (decided in #236). After the closing merge the cherry-picked changeset is still pending on `develop` (the lines consumed their own copies): delete it there, or it is released a second time with the next cycle.

## npm authentication: tokenless via Trusted Publishing (OIDC)

There is **no `NPM_TOKEN` secret**. The release workflow authenticates to npm with a short-lived [OIDC](https://docs.npmjs.com/trusted-publishers) identity token (it has `id-token: write`), so there is no long-lived credential to leak or rotate, and provenance attestations are generated automatically. OIDC publishing needs **npm ≥ 11.5.1 and Node ≥ 22.14.0** on the runner — the workflow's Setup Node (`node-version: 22`) + `npm install -g npm@11` steps guarantee this. The major is pinned on purpose: npm 12 changed the shape of `npm info --json` (an array instead of an object), which makes `changeset publish` believe nothing is published yet and republish every package — the 20.1.1 release failed exactly that way. Lift the pin only after checking that Changesets reads the new shape.

The one wrinkle is the **first publish of each package**: OIDC cannot create a package that does not exist yet, and a package cannot have a trusted publisher configured until it exists ([npm/cli#8544](https://github.com/npm/cli/issues/8544), still open). That makes the very first publish a one-time manual bootstrap — the checklist below. Every release after it is workflow-only and tokenless.

## First-release bootstrap — one-time checklist

> Run this **once**, before the first release ever cut from a release line. Everything here is manual by necessity; after step 4 the repo never publishes off-CI again. Every step needs maintainer rights (npm account with publish access, GitHub repo admin) — none of it can be done from CI or by an agent.
>
> **Done on 2026-10-16** from `r/20.x` (recorded in [#236](https://github.com/academic-moodle-cooperation/management-ui/issues/236)): the 15 packages were first-published by hand, the Trusted Publishers configured, and the first CI release `v20.1.0` ran tokenless. The checklist stays here as the procedure for the first publish of any *new* SDK package; the boxes below are the template, not the status.

**Preconditions**

- [ ] You are a member of the [`@oc-mui` npm org](https://www.npmjs.com/org/oc-mui) with publish rights.
- [ ] You have admin access to the GitHub repo (step 1 changes a repo setting).
- [ ] `pnpm verify` is green on the release line you are bootstrapping from.
- [ ] `pnpm test:sdk-publish` is green — the Verdaccio smoke test is the acceptance gate that the shipped artifacts actually install and type-check outside the workspace. Bootstrapping without it means the first thing on npm is unverified.

**1. Repo setting — let the action open the Version PR**

- [ ] *Settings → Actions → General → Workflow permissions*: **"Allow GitHub Actions to create and approve pull requests"** must be ON. Without it, `release.yml` fails when it tries to open the "Version Packages" PR.

**2. Publish each SDK package once, by hand**

- [ ] `npm login` — interactive, with 2FA. Nothing is stored in the repo; there is no CI token at any point.
- [ ] From the **release line** (`r/NN.x`, not `develop`), with a clean tree and a fresh build:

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

- [ ] Cut a throwaway patch release on the release line (a `patch` changeset for `@oc-mui/product` is enough; an `--empty` one opens no Version PR) and confirm the workflow publishes without a token, and that the product tag `v$(cat VERSION)` + GitHub Release appear.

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
