## What and why

<!-- One or two sentences. Link the issue. -->

## Opencast targets

<!-- Pick one — every release ships to all targets in opencast-targets.json (docs/contribute/release.md → Opencast targets). -->

- [ ] Works on every Opencast target.
- [ ] Needs a newer Opencast major: gated at run time (release.md → *Features that need a newer Opencast major*).

## Pre-flight

- [ ] Changeset committed for every versioned package touched; `pnpm api-check` run if a public `@oc-mui/*` surface changed.
- [ ] Docs that name what this changes are updated in this PR (AGENTS.md → pre-flight item 8).
- [ ] `pnpm verify` green locally.
