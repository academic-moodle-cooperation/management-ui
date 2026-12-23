// Pure logic of the release tooling, kept free of git, network and file access
// so it can be unit-tested (scripts/release/lib.test.mjs, `pnpm test:release`).
// The command-line wrappers are product-release.mjs, plan.mjs and
// opencast-minor.mjs in this folder.

export const PRODUCT_PACKAGE = "@oc-mui/product";

export function parseVersion(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version).trim());
  if (!m) throw new Error(`not MAJOR.MINOR.PATCH: "${version}"`);
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
}

/**
 * The product version is <Opencast major>.<Opencast minor>.<own counter>.
 * A release only ever moves the counter; major and minor move by hand, with
 * the Opencast version the line is built for.
 *
 *   - VERSION not tagged, nothing recorded for it yet (a line's first release
 *     for a new Opencast minor)                   -> release VERSION as it is
 *   - VERSION not tagged, but its changelog section already lists changes (a
 *     release that never completed) and more changes arrived
 *                                                 -> counter + 1; the new section
 *                                                    says it contains the old one
 *   - VERSION not tagged, section recorded, nothing new -> release VERSION, keep
 *                                                    the section
 *   - VERSION tagged and something to release     -> counter + 1
 *   - VERSION tagged and nothing to release       -> unchanged, no release
 *
 * `recorded` is true when CHANGELOG-<major>.md at HEAD has a section for VERSION
 * that lists changes (see sectionListsChanges). Without this, a changeset that
 * lands after a failed release would replace that section and lose its entries.
 */
export function nextProductVersion(current, { tagExists, hasChanges, recorded = false }) {
  const { major, minor, patch } = parseVersion(current);
  const bumped = `${major}.${minor}.${patch + 1}`;
  if (!tagExists) {
    if (!recorded) return { version: current, release: true };
    if (!hasChanges) return { version: current, release: true, keepSection: true };
    return { version: bumped, release: true, supersedes: current };
  }
  if (!hasChanges) return { version: current, release: false };
  return { version: bumped, release: true };
}

/**
 * Which line a release run is on. Only `r/<major>.x` branches release, and only
 * with a VERSION of their own major: after a forward merge that took the other
 * line's VERSION, a line would otherwise publish the other line's next version.
 *
 * @param branch    the branch of the run, e.g. "r/20.x"
 * @param version   VERSION on that branch
 * @param branches  every branch name on the remote
 */
export function lineRole(branch, version, branches) {
  const own = /^r\/(\d+)\.x$/.exec(branch ?? "");
  if (!own) {
    return {
      error: `"${branch}" is not a release line (r/<major>.x) — nothing is released from it.`,
    };
  }
  const major = Number(own[1]);
  const versionMajor = parseVersion(version).major;
  if (versionMajor !== major) {
    return {
      error:
        `VERSION is ${version}, but ${branch} releases ${major}.x. A forward merge or a new line took ` +
        `another line's VERSION: set VERSION to this line's version, run \`pnpm line:derive\` and push.`,
    };
  }
  const majors = branches
    .map((b) => /^r\/(\d+)\.x$/.exec(b)?.[1])
    .filter(Boolean)
    .map(Number);
  return { major, newest: major >= Math.max(major, ...majors) };
}

/** The highest `v<major>.<minor>.<patch>` tag above `version` in the same major, or null. */
export function newerTag(tags, version) {
  const current = parseVersion(version);
  const key = (v) => v.minor * 1e6 + v.patch;
  let best = null;
  for (const tag of tags) {
    const m = /^v(\d+\.\d+\.\d+)$/.exec(tag);
    if (!m) continue;
    const v = parseVersion(m[1]);
    if (v.major !== current.major || key(v) <= key(current)) continue;
    if (!best || key(v) > key(parseVersion(best.slice(1)))) best = tag;
  }
  return best;
}

/** True when a release section body lists changes (not only its header lines). */
export const sectionListsChanges = (body) => /^### /m.test(body ?? "");

/**
 * True when at least one changeset releases something: it names a package that
 * is not on the Changesets ignore list. An empty one releases nothing, and one
 * that names only ignored packages (the shell app) is never consumed by
 * `changeset version` - counted as pending, it would hold every release back.
 */
export const hasReleasingChangeset = (changesets, ignore = []) =>
  changesets.some((c) => c.releases.some((r) => !ignore.includes(r.name)));

/** A `.changeset/*.md` file: front matter `"pkg": bump` lines, then the summary. */
export function parseChangeset(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n?---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return { releases: [], summary: text.trim() };
  const releases = [];
  for (const line of m[1].split(/\r?\n/)) {
    const r = /^\s*["']?([^"':]+(?::[^"':]+)?)["']?\s*:\s*(major|minor|patch)\s*$/.exec(line);
    if (r) releases.push({ name: r[1].trim(), type: r[2] });
  }
  return { releases, summary: m[2].trim() };
}

const bullet = (text, indent = "") => {
  const [first, ...rest] = text.split(/\r?\n/);
  return [`${indent}- ${first}`, ...rest.map((l) => (l ? `${indent}  ${l}` : ""))].join("\n");
};

const majorOf = (v) => Number(String(v).split(".")[0]);

/**
 * One release section of CHANGELOG-<major>.md, also used as the body of the
 * GitHub Release.
 *
 * @param version     product version, e.g. "20.9.2"
 * @param pluginApi   { before, after } PLUGIN_API_VERSION
 * @param changesets  parsed changesets consumed by this release
 * @param packages    [{ name, before, after, private }] version changes
 * @param previousOpencast  MAJOR.MINOR of the previous release of this line, if known
 * @param supersedes  a version that was prepared but never tagged; its changes ship with this one
 * @param carried     the body of that version's section, repeated here so that this
 *                    section (and the GitHub Release made from it) is complete
 */
export function renderSection({
  version,
  pluginApi,
  changesets,
  packages,
  previousOpencast,
  supersedes,
  carried,
}) {
  const { major, minor } = parseVersion(version);
  const opencast = `${major}.${minor}`;
  const notesFor = (name, type) =>
    changesets
      .filter(
        (c) => c.summary && c.releases.some((r) => r.name === name && (!type || r.type === type)),
      )
      .map((c) => c.summary);

  const lines = [`## ${version}`, ""];
  lines.push(`Built for Opencast ${opencast} · Plugin API ${pluginApi.after}`, "");
  if (previousOpencast && previousOpencast !== opencast) {
    lines.push(
      `First release built for Opencast ${opencast} (before: ${previousOpencast}). The bundles require Opencast ${opencast} or a newer ${major}.x.`,
      "",
    );
  }

  if (supersedes) {
    lines.push(
      `Also contains everything prepared as ${supersedes}, which was never released — listed at the end.`,
      "",
    );
  }
  const carriedBreaks = /^#{3,} Breaking for plugins/m.test(carried ?? "");

  const changed = packages.filter((p) => p.name !== PRODUCT_PACKAGE && p.before !== p.after);
  const sdk = changed.filter((p) => !p.private);
  const bundled = changed.filter((p) => p.private);

  const breaking = sdk.filter((p) => majorOf(p.after) > majorOf(p.before));
  const apiBroke = majorOf(pluginApi.after) > majorOf(pluginApi.before);
  if (breaking.length === 0 && !apiBroke && carriedBreaks) {
    lines.push("### Breaking for plugins", "", `See *Prepared as ${supersedes}* below.`, "");
  }
  if (breaking.length > 0 || apiBroke) {
    lines.push("### Breaking for plugins", "");
    lines.push(
      "Plugins built against the previous major must be rebuilt, and may need changes, before they load on this version.",
      "",
    );
    if (apiBroke) lines.push(`- Plugin API ${pluginApi.before} → ${pluginApi.after}`);
    for (const p of breaking) {
      lines.push(`- \`${p.name}\` ${p.before} → ${p.after}`);
      for (const note of notesFor(p.name, "major")) lines.push(bullet(note, "  "));
    }
    lines.push("");
  }

  // Every changeset is told once, under the first heading it fits.
  const isProduct = (c) => c.releases.some((r) => r.name === PRODUCT_PACKAGE);
  const told = changesets.filter((c) => c.summary);
  const product = told.filter(isProduct);
  if (product.length > 0) {
    lines.push("### Product", "");
    for (const c of product) {
      const isBreaking = c.releases.some((r) => r.name === PRODUCT_PACKAGE && r.type === "major");
      lines.push(bullet(isBreaking ? `**Breaking:** ${c.summary}` : c.summary));
    }
    lines.push("");
  }

  const others = told.filter((c) => !isProduct(c));
  if (others.length > 0) {
    lines.push("### Changes", "");
    for (const c of others) {
      const names = c.releases.map((r) => `\`${r.name}\``).join(", ");
      lines.push(bullet(c.summary));
      lines.push(`  (${names})`);
    }
    lines.push("");
  }

  if (changed.length > 0) {
    lines.push("### Package versions", "");
    if (sdk.length > 0) {
      lines.push("npm packages:", "");
      for (const p of sdk) lines.push(`- \`${p.name}\` ${p.before} → ${p.after}`);
      lines.push("");
    }
    if (bundled.length > 0) {
      lines.push("Bundled with the application:", "");
      for (const p of bundled) lines.push(`- \`${p.name}\` ${p.before} → ${p.after}`);
      lines.push("");
    }
  }

  if (supersedes && carried) {
    // One level down, without the lines that only made sense in its own section.
    const body = carried
      .split(/\r?\n/)
      .filter((l) => !/^\*\*Never released\.\*\*/.test(l) && !/^Built for Opencast /.test(l))
      .join("\n")
      .replace(/^(#{3,5}) /gm, "#$1 ")
      .trim();
    if (body) lines.push(`### Prepared as ${supersedes}`, "", body, "");
  }

  if (
    told.length === 0 &&
    changed.length === 0 &&
    !supersedes &&
    !(previousOpencast && previousOpencast !== opencast)
  ) {
    lines.push("No user-facing changes.", "");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

export const changelogFile = (version) => `CHANGELOG-${parseVersion(version).major}.md`;

export function changelogHeader(major) {
  return [
    `# Changelog — Management UI for Opencast ${major}`,
    "",
    `Every release of the Management UI for Opencast ${major}, newest first. A version reads`,
    "`<Opencast major>.<Opencast minor>.<release>`: the first two numbers name the Opencast",
    "version the bundles are built for, the third counts our releases for it. It is **not**",
    "semantic versioning — a release that breaks plugins is marked *Breaking for plugins* and",
    "names the new plugin API version. The npm packages keep their own changelogs next to",
    "their sources.",
    "",
    "This file is written by the Version Packages PR (`scripts/release/product-release.mjs`).",
    "",
  ].join("\n");
}

const sectionRe = (version) =>
  new RegExp(
    `^## ${version.replace(/\./g, "\\.")}[ \\t]*\\r?\\n[\\s\\S]*?(?=^## |(?![\\s\\S]))`,
    "m",
  );

/** Insert the section as the newest one, or replace the one for the same version. */
export function upsertSection(content, version, section) {
  const { major } = parseVersion(version);
  const base = content && content.trim() ? content : changelogHeader(major);
  const re = sectionRe(version);
  const block = `${section.trimEnd()}\n\n`;
  if (re.test(base)) return `${base.replace(re, () => block).trimEnd()}\n`;
  const first = base.search(/^## /m);
  if (first === -1) return `${base.trimEnd()}\n\n${block}`.trimEnd() + "\n";
  return `${base.slice(0, first)}${block}${base.slice(first)}`.trimEnd() + "\n";
}

/** Mark the section of a version that was never tagged, pointing at the release that carries it. */
export function markSuperseded(content, version, by) {
  const body = extractSection(content, version);
  if (body === null) return content;
  const note = `**Never released.** These changes are part of ${by}.`;
  if (body.includes(note)) return content;
  return upsertSection(content, version, `## ${version}\n\n${note}\n\n${body}\n`);
}

/** The body of one release section (without its `## version` heading), or null. */
export function extractSection(content, version) {
  const m = sectionRe(version).exec(content ?? "");
  if (!m) return null;
  return m[0].replace(/^## .*\r?\n/, "").trim();
}

export function releaseTitle(version, pluginApi, sectionBody) {
  const { major, minor } = parseVersion(version);
  const breaking = /^#{3,} Breaking for plugins/m.test(sectionBody ?? "")
    ? " · breaking for plugins"
    : "";
  return `Management UI v${version} · Opencast ${major}.${minor} · Plugin API ${pluginApi}${breaking}`;
}

// --- Maven artifacts ---------------------------------------------------------

/** groupId, artifactId and packaging of a module pom (parent block ignored for the id). */
export function parsePom(xml) {
  const parent = /<parent>([\s\S]*?)<\/parent>/.exec(xml)?.[1] ?? "";
  const own = xml
    .replace(/<parent>[\s\S]*?<\/parent>/, "")
    .replace(
      /<(dependencies|dependencyManagement|build|profiles|modules|properties|repositories|pluginRepositories|distributionManagement)>[\s\S]*?<\/\1>/g,
      "",
    );
  const tag = (src, name) => new RegExp(`<${name}>([^<]+)</${name}>`).exec(src)?.[1]?.trim();
  return {
    groupId: tag(own, "groupId") ?? tag(parent, "groupId"),
    artifactId: tag(own, "artifactId"),
    packaging: tag(own, "packaging") ?? "jar",
  };
}

/** The commit a published root pom was built from (`<management-ui.source>`), or null. */
export function publishedSource(pomXml) {
  const m = /<management-ui\.source>([0-9a-f]{7,40})<\/management-ui\.source>/.exec(pomXml ?? "");
  return m?.[1] ?? null;
}

/** Opencast artifactIds the build resolves at `<opencast.version>`: the parent and the managed dependencies. */
export function opencastArtifacts(rootPomXml) {
  const ids = new Set();
  const re = /<groupId>org\.opencastproject<\/groupId>\s*<artifactId>([^<]+)<\/artifactId>/g;
  for (let m; (m = re.exec(rootPomXml));) ids.add(m[1].trim());
  return [...ids].sort();
}

/**
 * Repository paths a complete release of `version` consists of: every module's
 * pom, the JAR of every bundle, the descriptor of the Karaf feature, and (signed
 * releases) the signature of each.
 */
export function expectedArtifacts(modules, version, { signatures = true } = {}) {
  const files = [];
  for (const { groupId, artifactId, packaging } of modules) {
    const dir = `${groupId.replace(/\./g, "/")}/${artifactId}/${version}`;
    const names = [`${artifactId}-${version}.pom`];
    if (packaging === "bundle" || packaging === "jar") names.push(`${artifactId}-${version}.jar`);
    for (const name of names) {
      files.push(`${dir}/${name}`);
      if (signatures) files.push(`${dir}/${name}.asc`);
    }
    // A Karaf feature module attaches its descriptor under a classifier. Its
    // signature is not probed: maven-gpg-plugin names it after the artifact type
    // (`<artifact>-<version>.xml.asc`), not after the file, and the module's pom
    // signature already proves the signed deploy reached this module.
    if (packaging === "feature") files.push(`${dir}/${artifactId}-${version}-features.xml`);
  }
  return files;
}

/**
 * What the release leg has to do for VERSION.
 *
 * @param tagExists      v<VERSION> exists on the remote
 * @param releaseExists  the GitHub Release for that tag exists
 * @param artifacts      [{ path, status }] HTTP status of every expected file of ours
 * @param opencast       [{ artifact, status }] HTTP status of the Opencast poms the build needs
 * @param source         { published, head }: the commit the published JARs were built
 *                       from (read from the published root pom) and the commit of this run
 * @param newer          a tag of a later release of the same major, if one exists
 */
export function planRelease({
  version,
  tagExists,
  releaseExists,
  artifacts,
  opencast,
  source,
  newer,
}) {
  const { major, minor } = parseVersion(version);
  const none = { publish: false, tag: false, githubRelease: false, errors: [] };
  if (tagExists && releaseExists) return { ...none, reason: `v${version} is released.` };
  if (tagExists) {
    return {
      ...none,
      githubRelease: true,
      reason: `v${version} is tagged but has no GitHub Release.`,
    };
  }

  // A re-run of an old run, after a later version went out: releasing the old
  // one now would publish what the changelog calls "never released", and move
  // "latest" backwards.
  if (newer) {
    return {
      ...none,
      errors: [
        `${version} was never released and ${newer} already is. This run is out of date — ` +
          `release from the current tip of the line instead of re-running it.`,
      ],
    };
  }

  const odd = artifacts.filter((a) => a.status !== 200 && a.status !== 404);
  if (odd.length > 0) {
    return {
      ...none,
      errors: odd.map(
        (a) =>
          `Unexpected HTTP ${a.status} for ${a.path} — cannot tell whether ${version} is published.`,
      ),
    };
  }
  const present = artifacts.filter((a) => a.status === 200);
  const missing = artifacts.filter((a) => a.status === 404);
  if (present.length > 0 && missing.length > 0) {
    return {
      ...none,
      errors: [
        `${version} is only partly in the Maven repository (${present.length} of ${artifacts.length} files). ` +
          `Missing: ${missing.map((a) => a.path).join(", ")}. ` +
          `Delete the ${version} directories of org/amc/management there, then re-run.`,
      ],
    };
  }
  if (missing.length === 0) {
    // The JARs are out but the tag is not: only the commit they were built from
    // may be tagged, or the tag would name code that is not in the JARs.
    if (!source?.published || source.published !== source.head) {
      return {
        ...none,
        errors: [
          `${version} is complete in the Maven repository, built from ${source?.published ?? "an unrecorded commit"}, ` +
            `but is not tagged and this run is on ${source?.head ?? "an unknown commit"}. ` +
            `Re-run the release run of that commit (Actions → Release), or tag it by hand; ` +
            `tagging this commit would name code that is not in the published JARs.`,
        ],
      };
    }
    return {
      ...none,
      tag: true,
      githubRelease: true,
      reason: `${version} is complete in the Maven repository; only the tag and the GitHub Release are missing.`,
    };
  }

  const absent = opencast.filter((o) => o.status !== 200);
  if (absent.length > 0) {
    return {
      ...none,
      errors: [
        `Opencast ${major}.${minor} is not (fully) in the Maven repository: ` +
          `${absent.map((o) => `${o.artifact} (HTTP ${o.status})`).join(", ")}. ` +
          `Upload it there before releasing ${version}.`,
      ],
    };
  }
  return {
    publish: true,
    tag: true,
    githubRelease: true,
    errors: [],
    reason: `${version} is to be published.`,
  };
}

// --- Opencast minor ----------------------------------------------------------

/** Newest released `<major>.<minor>` in a maven-metadata.xml, as a minor number, or null. */
export function newestMinor(metadataXml, major) {
  let newest = null;
  const re = /<version>(\d+)\.(\d+)<\/version>/g;
  for (let m; (m = re.exec(metadataXml));) {
    if (Number(m[1]) !== Number(major)) continue;
    if (newest === null || Number(m[2]) > newest) newest = Number(m[2]);
  }
  return newest;
}

/** The VERSION a line moves to for a newer Opencast minor, or null when it is current. */
export function opencastBump(currentVersion, metadataXml) {
  const { major, minor } = parseVersion(currentVersion);
  const newest = newestMinor(metadataXml, major);
  if (newest === null || newest <= minor) return null;
  return `${major}.${newest}.0`;
}
