/**
 * The rules behind `check.mjs`, as functions over text, so they can be tested
 * without a file system. See `docs/contribute/component-look.md`.
 */

/** CSS without its comments. */
export const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** Splits the body of a block into declarations; a semicolon inside parentheses does not end one. */
function declarations(body) {
  const out = [];
  let depth = 0;
  let current = "";
  for (const char of body) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === ";" && depth === 0) {
      out.push(current.trim());
      current = "";
    } else current += char;
  }
  if (current.trim()) out.push(current.trim());
  return out.filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* A theme is a list of values                                         */
/* ------------------------------------------------------------------ */

/**
 * A theme file sets custom properties on the root element and again inside
 * `.dark`, and nothing else. The browser does not enforce that: a theme file
 * is a stylesheet, and an unlayered rule in it would beat every component and
 * every class. Returns the problems, an empty list for a list of values.
 *
 * Allowed besides the two blocks: `@font-face`, because a theme may ship its
 * own font files; it styles no element.
 */
export function checkThemeFile(source) {
  const problems = [];
  let css = stripComments(source);

  css = css.replace(/@font-face\s*\{[^{}]*\}/g, "");
  for (const match of css.matchAll(/@([a-z-]+)/g)) problems.push(`at-rule @${match[1]}`);
  css = css.replace(/@[a-z-]+[^;{]*;/g, "");
  if ((css.match(/{/g) ?? []).length !== (css.match(/}/g) ?? []).length) {
    problems.push("unbalanced braces");
  }

  for (const match of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    const selector = match[1].trim().replace(/\s+/g, " ");
    if (selector !== ":root" && selector !== ".dark") {
      problems.push(`selector "${selector}"`);
      continue;
    }
    for (const declaration of declarations(match[2])) {
      const colon = declaration.indexOf(":");
      const name = declaration.slice(0, colon).trim();
      const value = declaration.slice(colon + 1).trim();
      if (!name.startsWith("--")) problems.push(`property "${name}" in ${selector}`);
      else if (name.startsWith("--_")) problems.push(`private name ${name}`);
      else if (/!\s*important/.test(value)) problems.push(`!important on ${name}`);
    }
  }
  const outside = css.replace(/[^{}]*\{[^{}]*\}/g, "").trim();
  if (outside)
    problems.push(`text outside the blocks: "${outside.replace(/\s+/g, " ").slice(0, 60)}"`);
  return [...new Set(problems)];
}

/* ------------------------------------------------------------------ */
/* A component's stylesheet                                            */
/* ------------------------------------------------------------------ */

/** Every custom property a sheet declares (`--name:`), registers (`@property --name`) and reads (`var(--name`). */
export function namesIn(source) {
  const css = stripComments(source);
  const registered = new Set([...css.matchAll(/@property\s+(--[\w-]+)/g)].map((m) => m[1]));
  const body = css.replace(/@property\s+--[\w-]+\s*\{[^{}]*\}/g, "");
  const assigned = new Set([...body.matchAll(/(?:^|[\s;{])(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const read = new Set([...body.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
  return { registered, assigned, read };
}

/** The prefix of a private name: `--_btn-` for `--_btn-bg-hover`. */
export const prefixOf = (name) => name.match(/^--_[a-z0-9]+-/)?.[0] ?? null;

/**
 * Checks one component's stylesheet.
 *
 *   part      the component's id, the file name without `.css`
 *   source    the stylesheet
 *   contract  the names of `roles.json` (`[{ name, readers }]`)
 *   known     names a sheet may read without them being a role: the design
 *             tokens and what the utility framework declares
 */
export function checkPartSheet({ part, source, contract, known }) {
  const problems = [];
  const { registered, assigned, read } = namesIn(source);
  const isPrivate = (name) => name.startsWith("--_");
  const privates = new Set([...registered, ...assigned, ...read].filter(isPrivate));

  // Private names carry one prefix per component: `asChild` puts two
  // components on one element, and their private names must not meet.
  const prefixes = new Set();
  for (const name of privates) {
    const prefix = prefixOf(name);
    if (!prefix) problems.push(`private name ${name} has no prefix (expected --_<component>-…)`);
    else prefixes.add(prefix);
  }
  if (prefixes.size > 1) {
    problems.push(`more than one prefix for private names: ${[...prefixes].sort().join(", ")}`);
  }

  // No link of a state chain without both ends: a private name is assigned
  // and read. One that is only assigned is dead; one that is only read never
  // has a value.
  for (const name of [...privates].sort()) {
    if (!assigned.has(name)) problems.push(`private name ${name} is never assigned`);
    if (!read.has(name)) problems.push(`private name ${name} is never read`);
  }
  // A private name is registered, or none is: a registered one does not
  // inherit, an unregistered one does, and a sheet has to rely on one of the two.
  if (registered.size) {
    for (const name of [...privates].sort()) {
      if (!registered.has(name))
        problems.push(`private name ${name} is not registered with @property`);
    }
    for (const name of [...registered].sort()) {
      if (!isPrivate(name))
        problems.push(`@property ${name}: a sheet registers private names only`);
    }
  }

  // Public names: what a sheet reads is a role of the contract, a design
  // token or a name of the utility framework. Nothing else, or the contract
  // would have names nobody listed.
  const roles = new Map(contract.map((entry) => [entry.name, entry]));
  for (const name of [...read].filter((n) => !isPrivate(n)).sort()) {
    const role = roles.get(name);
    if (role) {
      if (!role.readers.includes(part)) {
        problems.push(`reads ${name}, but roles.json does not list "${part}" as its reader`);
      }
    } else if (!known(name)) {
      problems.push(`reads ${name}, which is no role in roles.json and no design token`);
    }
  }
  for (const role of contract) {
    if (role.readers.includes(part) && !read.has(role.name)) {
      problems.push(
        `roles.json lists "${part}" as a reader of ${role.name}, but the sheet does not read it`,
      );
    }
  }
  // A public name is set by a theme, never by a sheet (the utility
  // framework's own variables are the sheet's to set).
  for (const name of [...assigned].filter((n) => !isPrivate(n) && !n.startsWith("--tw-")).sort()) {
    problems.push(`assigns ${name}: a sheet assigns private names only`);
  }
  return problems;
}

/* ------------------------------------------------------------------ */
/* The contract itself                                                 */
/* ------------------------------------------------------------------ */

const STATES = ["rest", "hover", "focus-visible", "active"];
const FORMS = ["plain", "disabled", "invalid"];

/** Checks the shape of `roles.json`. */
export function checkContract(contract, parts) {
  const problems = [];
  const seen = new Set();
  for (const entry of contract) {
    const at = entry.name ?? "(no name)";
    if (!/^--[a-z][a-z0-9-]*$/.test(entry.name ?? ""))
      problems.push(`${at}: not a name a theme can set`);
    if (seen.has(entry.name)) problems.push(`${at}: listed twice`);
    seen.add(entry.name);
    if (entry.kind !== "role" && entry.kind !== "measure")
      problems.push(`${at}: kind is "role" or "measure"`);
    if (entry.kind === "measure" && !entry.test)
      problems.push(`${at}: a measure needs a test value`);
    for (const key of ["group", "meaning", "fallback"]) {
      if (!entry[key]) problems.push(`${at}: ${key} is missing`);
    }
    if (!entry.readers?.length) problems.push(`${at}: no reader`);
    for (const reader of entry.readers ?? []) {
      if (!parts.includes(reader)) problems.push(`${at}: reader "${reader}" has no stylesheet`);
    }
    if (!entry.shows?.length) problems.push(`${at}: no place where its value must show`);
    for (const show of entry.shows ?? []) {
      if (!show.case || !show.property)
        problems.push(`${at}: a "shows" entry needs case and property`);
      if (!FORMS.includes(show.form)) problems.push(`${at}: unknown form "${show.form}"`);
      for (const state of show.states ?? []) {
        if (!STATES.includes(state)) problems.push(`${at}: unknown state "${state}"`);
      }
    }
  }
  return problems;
}

/* ------------------------------------------------------------------ */
/* The reference page                                                  */
/* ------------------------------------------------------------------ */

/** The reference page of the roles, generated from `roles.json`. */
export function renderRolesPage(contract) {
  const lines = [
    "# Roles and shared measures",
    "",
    "<!-- Generated from packages/ui/src/styles/roles.json by `pnpm check:styles --write`. Do not edit by hand. -->",
    "",
    "> **Reference.** The names a theme may set for the base components of `@oc-mui/ui` whose look is a stylesheet ([ADR-004](./decisions/004-component-look-as-role-stylesheet.md)). The list grows with every component that moves. It is **not stable yet**: names can still change until the major version of `@oc-mui/ui` that completes the move. How the pieces fit together is in [Styling & theming](../extend/styling.md#roles); how to add a name is in [The look of a component](../contribute/component-look.md).",
    "",
    "A **role** is a colour named after what it means. A **shared measure** is a size the design states once and several components read. A theme sets them on the root element and again inside `.dark`, next to the design tokens. A name that is not set costs nothing: the component shows the default in the third column.",
    "",
  ];
  const kinds = [
    ["role", "Roles"],
    ["measure", "Shared measures"],
  ];
  for (const [kind, title] of kinds) {
    const entries = contract.filter((entry) => entry.kind === kind);
    lines.push(`## ${title}`, "", `${entries.length} names.`, "");
    const groups = [...new Set(entries.map((entry) => entry.group))];
    for (const group of groups) {
      lines.push(
        `### ${group}`,
        "",
        "| Name | What it is | Default | Read by |",
        "|---|---|---|---|",
      );
      for (const entry of entries.filter((e) => e.group === group)) {
        lines.push(
          `| \`${entry.name}\` | ${entry.meaning} | ${entry.fallback} | ${entry.readers.join(", ")} |`,
        );
      }
      lines.push("");
    }
  }
  return lines.join("\n");
}
