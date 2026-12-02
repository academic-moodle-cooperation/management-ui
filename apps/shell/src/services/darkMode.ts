import { logger } from "@oc-mui/utils";

/**
 * Reads `app.darkMode` from the loaded config. Only a real boolean counts:
 * `config.json` is hand-written, and a quoted `"false"` would otherwise be
 * truthy and leave dark mode on without any hint. A missing key means the
 * default (`true`); any other value logs a warning and falls back to it.
 */
export const resolveDarkMode = (value: unknown): boolean => {
  if (value === undefined || value === null) return true;
  if (typeof value === "boolean") return value;

  logger.warn(
    'config.json: app.darkMode must be true or false (without quotes); ignoring it and keeping the default "true"',
    { value },
  );
  return true;
};
