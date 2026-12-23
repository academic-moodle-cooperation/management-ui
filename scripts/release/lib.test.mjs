import assert from "node:assert/strict";
import { test } from "node:test";

import {
  expectedArtifacts,
  extractSection,
  hasReleasingChangeset,
  lineRole,
  markSuperseded,
  newerTag,
  newestMinor,
  nextProductVersion,
  opencastArtifacts,
  opencastBump,
  parseChangeset,
  parsePom,
  planRelease,
  publishedSource,
  releaseTitle,
  renderSection,
  sectionListsChanges,
  upsertSection,
} from "./lib.mjs";

test("the product version only ever moves its release counter", () => {
  assert.deepEqual(nextProductVersion("20.9.1", { tagExists: true, hasChanges: true }), {
    version: "20.9.2",
    release: true,
  });
  // A line's first release for a new Opencast minor ships VERSION as it is.
  assert.deepEqual(nextProductVersion("20.10.0", { tagExists: false, hasChanges: false }), {
    version: "20.10.0",
    release: true,
  });
  assert.deepEqual(nextProductVersion("20.10.0", { tagExists: false, hasChanges: true }), {
    version: "20.10.0",
    release: true,
  });
  assert.deepEqual(nextProductVersion("20.9.1", { tagExists: true, hasChanges: false }), {
    version: "20.9.1",
    release: false,
  });
  assert.throws(() => nextProductVersion("20.9", { tagExists: true, hasChanges: true }));
});

test("parseChangeset reads the releases and the summary", () => {
  const parsed = parseChangeset(
    '---\n"@oc-mui/plugin-system": major\n"@oc-mui/product": patch\n---\n\nRemoved `foo`.\n\nUse `bar`.\n',
  );
  assert.deepEqual(parsed.releases, [
    { name: "@oc-mui/plugin-system", type: "major" },
    { name: "@oc-mui/product", type: "patch" },
  ]);
  assert.equal(parsed.summary, "Removed `foo`.\n\nUse `bar`.");
  assert.deepEqual(parseChangeset("---\n---\n"), { releases: [], summary: "" });
  assert.deepEqual(parseChangeset("---\n\n---\n\n\n"), { releases: [], summary: "" });
});

const release = {
  version: "20.9.2",
  pluginApi: { before: "1.2.0", after: "2.0.0" },
  previousOpencast: "20.9",
  changesets: [
    {
      releases: [{ name: "@oc-mui/plugin-system", type: "major" }],
      summary: "Removed the deprecated `registerLegacy`.",
    },
    { releases: [{ name: "@oc-mui/ui", type: "minor" }], summary: "New `DateRange` component." },
    {
      releases: [{ name: "@oc-mui/product", type: "patch" }],
      summary: "Deleting an event honours the trash workflow.",
    },
    {
      releases: [{ name: "@oc-mui/product", type: "major" }],
      summary: "`trash.workflow.id` is now required.",
    },
    { releases: [], summary: "" },
  ],
  packages: [
    { name: "@oc-mui/plugin-system", before: "1.4.0", after: "2.0.0", private: false },
    { name: "@oc-mui/ui", before: "2.1.0", after: "2.2.0", private: false },
    { name: "@oc-mui/plugin-core-episodes", before: "1.0.3", after: "1.0.4", private: true },
    { name: "@oc-mui/product", before: "20.9.1", after: "20.9.2", private: true },
  ],
};

test("a release that breaks plugins says so first, although the version is a patch", () => {
  const section = renderSection(release);
  assert.match(section, /^## 20\.9\.2\n\nBuilt for Opencast 20\.9 · Plugin API 2\.0\.0\n/);
  const breaking = section.indexOf("### Breaking for plugins");
  assert.ok(breaking > 0 && breaking < section.indexOf("### Product"));
  assert.match(section, /- Plugin API 1\.2\.0 → 2\.0\.0/);
  assert.match(
    section,
    /- `@oc-mui\/plugin-system` 1\.4\.0 → 2\.0\.0\n {2}- Removed the deprecated `registerLegacy`\./,
  );
  assert.match(
    section,
    /### Product\n\n- Deleting an event honours the trash workflow\.\n- \*\*Breaking:\*\* `trash\.workflow\.id` is now required\./,
  );
  assert.match(
    section,
    /### Changes\n\n- Removed the deprecated `registerLegacy`\.\n {2}\(`@oc-mui\/plugin-system`\)\n- New `DateRange` component\.\n {2}\(`@oc-mui\/ui`\)/,
  );
  assert.match(
    section,
    /### Package versions\n\nnpm packages:\n\n- `@oc-mui\/plugin-system` 1\.4\.0 → 2\.0\.0\n- `@oc-mui\/ui` 2\.1\.0 → 2\.2\.0/,
  );
  assert.match(
    section,
    /Bundled with the application:\n\n- `@oc-mui\/plugin-core-episodes` 1\.0\.3 → 1\.0\.4/,
  );
  // A product note is told once, under Product.
  assert.equal(section.match(/Deleting an event honours/g).length, 1);
  // The product package itself is not listed as a package.
  assert.doesNotMatch(section, /`@oc-mui\/product` \d/);
  assert.equal(
    releaseTitle("20.9.2", "2.0.0", section),
    "Management UI v20.9.2 · Opencast 20.9 · Plugin API 2.0.0 · breaking for plugins",
  );
});

test("an ordinary release has no breaking section and a plain title", () => {
  const section = renderSection({
    ...release,
    pluginApi: { before: "1.2.0", after: "1.2.0" },
    changesets: release.changesets.slice(1, 3),
    packages: release.packages.slice(1),
  });
  assert.doesNotMatch(section, /Breaking for plugins/);
  assert.equal(
    releaseTitle("20.9.2", "1.2.0", section),
    "Management UI v20.9.2 · Opencast 20.9 · Plugin API 1.2.0",
  );
});

test("the first release for a new Opencast minor names the change", () => {
  const section = renderSection({
    version: "20.10.0",
    pluginApi: { before: "1.2.0", after: "1.2.0" },
    previousOpencast: "20.9",
    changesets: [{ releases: [], summary: "" }],
    packages: [],
  });
  assert.match(section, /First release built for Opencast 20\.10 \(before: 20\.9\)/);
  assert.doesNotMatch(section, /No user-facing changes/);
  const quiet = renderSection({ ...release, changesets: [], packages: [] });
  assert.match(quiet, /No user-facing changes\./);
});

test("upsertSection keeps the newest release first and replaces a repeated version", () => {
  const one = upsertSection("", "20.9.0", "## 20.9.0\n\nfirst\n");
  assert.match(one, /^# Changelog — Management UI for Opencast 20\n/);
  const two = upsertSection(one, "20.9.1", "## 20.9.1\n\nsecond\n");
  assert.ok(two.indexOf("## 20.9.1") < two.indexOf("## 20.9.0"));
  const again = upsertSection(two, "20.9.1", "## 20.9.1\n\nsecond, rewritten\n");
  assert.equal(again.match(/## 20\.9\.1/g).length, 1);
  assert.equal(extractSection(again, "20.9.1"), "second, rewritten");
  assert.equal(extractSection(again, "20.9.0"), "first");
  // 20.9.1 must not match 20.9.10.
  const ten = upsertSection(again, "20.9.10", "## 20.9.10\n\ntenth\n");
  assert.equal(extractSection(ten, "20.9.1"), "second, rewritten");
  assert.equal(extractSection(ten, "20.9.2"), null);
});

const modules = [
  { groupId: "org.amc.management", artifactId: "management-ui", packaging: "pom" },
  { groupId: "org.amc.management", artifactId: "management-ui-graphql", packaging: "bundle" },
];

test("a complete release is every pom and JAR, each with its signature", () => {
  assert.deepEqual(expectedArtifacts(modules, "20.9.1"), [
    "org/amc/management/management-ui/20.9.1/management-ui-20.9.1.pom",
    "org/amc/management/management-ui/20.9.1/management-ui-20.9.1.pom.asc",
    "org/amc/management/management-ui-graphql/20.9.1/management-ui-graphql-20.9.1.pom",
    "org/amc/management/management-ui-graphql/20.9.1/management-ui-graphql-20.9.1.pom.asc",
    "org/amc/management/management-ui-graphql/20.9.1/management-ui-graphql-20.9.1.jar",
    "org/amc/management/management-ui-graphql/20.9.1/management-ui-graphql-20.9.1.jar.asc",
  ]);
  assert.equal(expectedArtifacts(modules, "20.9.1", { signatures: false }).length, 3);
  assert.deepEqual(
    expectedArtifacts(
      [
        {
          groupId: "org.amc.management.assemblies",
          artifactId: "management-ui-feature",
          packaging: "feature",
        },
      ],
      "20.9.1",
      { signatures: false },
    ),
    [
      "org/amc/management/assemblies/management-ui-feature/20.9.1/management-ui-feature-20.9.1.pom",
      "org/amc/management/assemblies/management-ui-feature/20.9.1/management-ui-feature-20.9.1-features.xml",
    ],
  );
});

test("parsePom takes the module's own ids and falls back to the parent's group", () => {
  const pom = `<project><parent><groupId>org.amc.management</groupId><artifactId>management-backend</artifactId><version>1</version></parent>
    <artifactId>management-ui-graphql</artifactId><packaging>bundle</packaging>
    <dependencies><dependency><groupId>org.opencastproject</groupId><artifactId>opencast-common</artifactId></dependency></dependencies></project>`;
  assert.deepEqual(parsePom(pom), {
    groupId: "org.amc.management",
    artifactId: "management-ui-graphql",
    packaging: "bundle",
  });
  const own = `<project><parent><groupId>org.amc.management</groupId><artifactId>management-ui</artifactId></parent>
    <groupId>org.amc.management.assemblies</groupId><artifactId>management-assemblies</artifactId><packaging>pom</packaging></project>`;
  assert.equal(parsePom(own).groupId, "org.amc.management.assemblies");
  assert.deepEqual(
    opencastArtifacts(
      `<parent><groupId>org.opencastproject</groupId><artifactId>base</artifactId></parent>
       <dependency><groupId>org.opencastproject</groupId>
         <artifactId>opencast-common</artifactId></dependency>`,
    ),
    ["base", "opencast-common"],
  );
});

const files = expectedArtifacts(modules, "20.9.1");
const all = (status) => files.map((path) => ({ path, status }));
const opencastOk = [{ artifact: "base", status: 200 }];

test("planRelease: a fresh version is published, tagged and released", () => {
  const plan = planRelease({
    version: "20.9.1",
    tagExists: false,
    releaseExists: false,
    artifacts: all(404),
    opencast: opencastOk,
  });
  assert.deepEqual(
    [plan.publish, plan.tag, plan.githubRelease, plan.errors],
    [true, true, true, []],
  );
});

test("planRelease: a missing Opencast version stops the release before anything is published", () => {
  const plan = planRelease({
    version: "20.9.1",
    tagExists: false,
    releaseExists: false,
    artifacts: all(404),
    opencast: [
      { artifact: "base", status: 200 },
      { artifact: "opencast-common", status: 404 },
    ],
  });
  assert.equal(plan.publish, false);
  assert.match(
    plan.errors[0],
    /Opencast 20\.9 is not \(fully\) in the Maven repository: opencast-common \(HTTP 404\)/,
  );
});

test("planRelease: a JAR or a signature left out stops before tagging", () => {
  for (const victim of [
    files.find((f) => f.endsWith(".jar")),
    files.find((f) => f.endsWith(".jar.asc")),
  ]) {
    const artifacts = files.map((path) => ({ path, status: path === victim ? 404 : 200 }));
    const plan = planRelease({
      version: "20.9.1",
      tagExists: false,
      releaseExists: false,
      artifacts,
      opencast: opencastOk,
    });
    assert.deepEqual([plan.publish, plan.tag, plan.githubRelease], [false, false, false]);
    assert.match(plan.errors[0], /only partly in the Maven repository/);
    assert.ok(plan.errors[0].includes(victim));
  }
});

test("planRelease: an unreadable repository is an error, not 'not published'", () => {
  const artifacts = files.map((path, i) => ({ path, status: i === 0 ? 503 : 404 }));
  const plan = planRelease({
    version: "20.9.1",
    tagExists: false,
    releaseExists: false,
    artifacts,
    opencast: opencastOk,
  });
  assert.equal(plan.publish, false);
  assert.match(plan.errors[0], /Unexpected HTTP 503/);
});

test("planRelease: uploaded but untagged is tagged only from the commit the JARs were built from", () => {
  const base = {
    version: "20.9.1",
    tagExists: false,
    releaseExists: false,
    artifacts: all(200),
    opencast: [],
  };
  const same = planRelease({
    ...base,
    source: { published: "a".repeat(40), head: "a".repeat(40) },
  });
  assert.deepEqual(
    [same.publish, same.tag, same.githubRelease, same.errors],
    [false, true, true, []],
  );
  // A later push must not move the tag onto code that is not in the JARs.
  const later = planRelease({
    ...base,
    source: { published: "a".repeat(40), head: "b".repeat(40) },
  });
  assert.deepEqual([later.publish, later.tag, later.githubRelease], [false, false, false]);
  assert.match(later.errors[0], /built from a{40}/);
  // No recorded commit (a hand-made upload) is not guessed at either.
  const unknown = planRelease({ ...base, source: { published: null, head: "b".repeat(40) } });
  assert.match(unknown.errors[0], /unrecorded commit/);
  assert.equal(planRelease(base).tag, false);
});

test("publishedSource reads the commit from a published root pom", () => {
  const sha = "0123456789abcdef0123456789abcdef01234567";
  assert.equal(
    publishedSource(`<properties><management-ui.source>${sha}</management-ui.source></properties>`),
    sha,
  );
  assert.equal(publishedSource("<management-ui.source>unreleased</management-ui.source>"), null);
  assert.equal(publishedSource(null), null);
});

test("a changeset after a release that never completed gets its own version", () => {
  // 20.9.1 was prepared (section written by its Version PR) but never tagged.
  const section = renderSection({
    version: "20.9.1",
    pluginApi: { before: "1.2.0", after: "1.2.0" },
    changesets: [{ releases: [{ name: "@oc-mui/product", type: "patch" }], summary: "First fix." }],
    packages: [],
  });
  const recorded = sectionListsChanges(
    extractSection(upsertSection("", "20.9.1", section), "20.9.1"),
  );
  assert.equal(recorded, true);
  assert.deepEqual(nextProductVersion("20.9.1", { tagExists: false, hasChanges: true, recorded }), {
    version: "20.9.2",
    release: true,
    supersedes: "20.9.1",
  });
  // Nothing new: the retry releases 20.9.1 and leaves its section alone.
  assert.deepEqual(
    nextProductVersion("20.9.1", { tagExists: false, hasChanges: false, recorded }),
    {
      version: "20.9.1",
      release: true,
      keepSection: true,
    },
  );

  let log = upsertSection("", "20.9.1", section);
  const next = renderSection({
    version: "20.9.2",
    pluginApi: { before: "1.2.0", after: "1.2.0" },
    changesets: [
      { releases: [{ name: "@oc-mui/product", type: "patch" }], summary: "Second fix." },
    ],
    packages: [],
    supersedes: "20.9.1",
    carried: extractSection(log, "20.9.1"),
  });
  log = upsertSection(markSuperseded(log, "20.9.1", "20.9.2"), "20.9.2", next);
  const body = extractSection(log, "20.9.2");
  assert.match(body, /everything prepared as 20\.9\.1/);
  // The new section is complete on its own: it is the GitHub Release body.
  assert.match(body, /### Prepared as 20\.9\.1\n\n#### Product\n\n- First fix\./);
  assert.match(
    extractSection(log, "20.9.1"),
    /\*\*Never released\.\*\* These changes are part of 20\.9\.2/,
  );
  assert.match(extractSection(log, "20.9.1"), /First fix\./);
  assert.ok(log.indexOf("## 20.9.2") < log.indexOf("## 20.9.1"));
  assert.equal(markSuperseded(log, "20.9.1", "20.9.2"), log);
});

test("a superseding release keeps the breaking-for-plugins marker of the prepared one", () => {
  const prepared = renderSection({
    version: "20.9.1",
    pluginApi: { before: "1.2.0", after: "2.0.0" },
    changesets: [{ releases: [{ name: "@oc-mui/ui", type: "major" }], summary: "Drop Foo." }],
    packages: [{ name: "@oc-mui/ui", before: "2.2.0", after: "3.0.0", private: false }],
  });
  const log = upsertSection("", "20.9.1", prepared);
  assert.match(
    releaseTitle("20.9.1", "2.0.0", extractSection(log, "20.9.1")),
    /breaking for plugins$/,
  );
  // At HEAD the API and the packages already carry the new majors, so the
  // superseding release sees no break of its own.
  const next = renderSection({
    version: "20.9.2",
    pluginApi: { before: "2.0.0", after: "2.0.0" },
    changesets: [{ releases: [{ name: "@oc-mui/product", type: "patch" }], summary: "Small fix." }],
    packages: [],
    supersedes: "20.9.1",
    carried: extractSection(log, "20.9.1"),
  });
  const body = extractSection(upsertSection(log, "20.9.2", next), "20.9.2");
  assert.match(body, /### Breaking for plugins\n\nSee \*Prepared as 20\.9\.1\* below\./);
  assert.match(body, /#### Breaking for plugins/);
  assert.match(body, /Plugin API 1\.2\.0 → 2\.0\.0/);
  assert.match(body, /Drop Foo\./);
  assert.match(releaseTitle("20.9.2", "2.0.0", body), /breaking for plugins$/);
  // The demoted headings stay inside the 20.9.2 section.
  assert.equal(
    extractSection(upsertSection(log, "20.9.2", next), "20.9.1"),
    extractSection(log, "20.9.1"),
  );
});

test("only r/<major>.x lines release, and only their own major", () => {
  const branches = ["r/19.x", "r/20.x", "r/19-test", "develop"];
  assert.deepEqual(lineRole("r/20.x", "20.9.1", branches), { major: 20, newest: true });
  assert.deepEqual(lineRole("r/19.x", "19.10.0", branches), { major: 19, newest: false });
  assert.deepEqual(lineRole("r/21.x", "21.0.0", branches), { major: 21, newest: true });
  // A trial branch under r/ must not release as "the newest line".
  assert.match(lineRole("r/19-test", "19.10.0", branches).error, /not a release line/);
  assert.match(lineRole("develop", "20.9.1", branches).error, /not a release line/);
  // A clean forward merge of r/19.x into r/20.x takes VERSION along.
  assert.match(lineRole("r/20.x", "19.10.0", branches).error, /VERSION is 19\.10\.0, but r\/20\.x/);
  // A new line cut from develop still carries the previous major.
  assert.match(lineRole("r/21.x", "20.9.1", branches).error, /releases 21\.x/);
});

test("an out-of-date run does not release a version a later one superseded", () => {
  const tags = [
    "v20.5.0",
    "v20.9.0",
    "v20.9.2",
    "v20.10.0",
    "v19.10.7",
    "v21.0.0",
    "@oc-mui/ui@2.0.0",
  ];
  assert.equal(newerTag(tags, "20.9.1"), "v20.10.0");
  assert.equal(newerTag(tags, "20.10.0"), null);
  assert.equal(newerTag(tags, "19.10.7"), null);
  const plan = planRelease({
    version: "20.9.1",
    tagExists: false,
    releaseExists: false,
    artifacts: all(404),
    opencast: opencastOk,
    newer: "v20.9.2",
  });
  assert.deepEqual([plan.publish, plan.tag, plan.githubRelease], [false, false, false]);
  assert.match(plan.errors[0], /never released and v20\.9\.2 already is/);
});

test("the section an Opencast minor bump writes lists no changes, so the Version PR may rewrite it", () => {
  const section = renderSection({
    version: "20.10.0",
    pluginApi: { before: "1.2.0", after: "1.2.0" },
    changesets: [],
    packages: [],
    previousOpencast: "20.9",
  });
  assert.match(section, /First release built for Opencast 20\.10 \(before: 20\.9\)/);
  assert.doesNotMatch(section, /No user-facing changes/);
  const recorded = sectionListsChanges(
    extractSection(upsertSection("", "20.10.0", section), "20.10.0"),
  );
  assert.equal(recorded, false);
  assert.deepEqual(
    nextProductVersion("20.10.0", { tagExists: false, hasChanges: true, recorded }),
    {
      version: "20.10.0",
      release: true,
    },
  );
});

test("upsertSection keeps `$` sequences of a replaced section literal", () => {
  const first = upsertSection("", "20.9.1", "## 20.9.1\n\nold\n");
  const second = upsertSection(first, "20.9.1", "## 20.9.1\n\nCosts $& and $1 and $$.\n");
  assert.match(second, /Costs \$& and \$1 and \$\$\./);
  assert.doesNotMatch(second, /old/);
});

test("a changeset that names only an ignored app is not pending", () => {
  const shell = parseChangeset('---\n"shell": patch\n---\n\nx\n');
  assert.equal(hasReleasingChangeset([shell], ["shell", "playground"]), false);
  assert.equal(hasReleasingChangeset([shell]), true);
  const both = parseChangeset('---\n"shell": patch\n"@oc-mui/product": patch\n---\n\nx\n');
  assert.equal(hasReleasingChangeset([both], ["shell", "playground"]), true);
});

test("only a changeset that names a package is pending", () => {
  assert.equal(hasReleasingChangeset([]), false);
  assert.equal(hasReleasingChangeset([parseChangeset("---\n---\n")]), false);
  assert.equal(
    hasReleasingChangeset([
      parseChangeset("---\n---\n"),
      parseChangeset('---\n"@oc-mui/product": patch\n---\n\nx\n'),
    ]),
    true,
  );
});

test("planRelease: a failure after the tag is retried into exactly one GitHub Release", () => {
  // Run 1 pushed the tag, then creating the GitHub Release failed.
  const retry = planRelease({
    version: "20.9.1",
    tagExists: true,
    releaseExists: false,
    artifacts: all(200),
    opencast: [],
  });
  assert.deepEqual([retry.publish, retry.tag, retry.githubRelease], [false, false, true]);
  // The retry created it; a second retry has nothing left to do.
  const again = planRelease({
    version: "20.9.1",
    tagExists: true,
    releaseExists: true,
    artifacts: all(200),
    opencast: [],
  });
  assert.deepEqual(
    [again.publish, again.tag, again.githubRelease, again.errors],
    [false, false, false, []],
  );
});

test("the Opencast minor only moves forward, within the line's major", () => {
  const metadata = `<versions><version>19.10</version><version>20.5</version><version>20.9</version>
    <version>20.10</version><version>21.2</version><version>20-SNAPSHOT</version></versions>`;
  assert.equal(newestMinor(metadata, 20), 10);
  assert.equal(newestMinor(metadata, 22), null);
  assert.equal(opencastBump("20.9.3", metadata), "20.10.0");
  assert.equal(opencastBump("20.10.1", metadata), null);
  assert.equal(opencastBump("19.10.0", metadata), null);
  assert.equal(opencastBump("19.4.0", metadata), "19.10.0");
});
