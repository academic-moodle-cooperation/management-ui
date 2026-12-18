/**
 * Where to go back to after signing in at an external identity provider.
 *
 * The hand-off to a single sign-on provider is a full-page redirect, and the
 * provider sends the browser back to the fixed return address in the login URL
 * (usually the app root). The page the user asked for would be lost, so the
 * login route keeps it in `sessionStorage` for a short while, and the first
 * load with a signed-in session goes back there. `sessionStorage` is per tab,
 * which is exactly the scope of one sign-in.
 */

const STORAGE_KEY = "mui.auth.return-target";

/** A sign-in that takes longer than this does not jump anywhere afterwards. */
export const RETURN_TARGET_MAX_AGE_MS = 10 * 60 * 1000;

const appRoot = (): string => (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");

const pathnameOf = (path: string): string => path.split(/[?#]/)[0] ?? "";

const PROBE_ORIGIN = "https://return-target.invalid";

/**
 * The path as the browser will read it, or `null` when it is not a path on this
 * origin. Control characters (which browsers strip, so `/\t/host` would become
 * `//host`) and backslashes are refused; dot segments, encoded ones too, are
 * resolved. Every check below runs on this form, never on the raw string.
 */
export const normaliseAppPath = (path: string): string | null => {
  // eslint-disable-next-line no-control-regex
  if (!path.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(path)) return null;
  let url: URL;
  try {
    url = new URL(path, PROBE_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== PROBE_ORIGIN) return null;
  return url.pathname + url.search + url.hash;
};

/**
 * A path inside this app: same origin, under the app's base path, and not one
 * of the auth routes. Anything else is refused, so the stored value can never
 * act as an open redirect.
 */
export const isAppPath = (path: string, root: string = appRoot()): boolean => {
  const normal = normaliseAppPath(path);
  if (normal === null) return false;
  const pathname = pathnameOf(normal);
  if (root && pathname !== root && !pathname.startsWith(`${root}/`)) return false;
  const inApp = pathname.slice(root.length).replace(/\/+$/, "");
  return inApp !== "/login" && inApp !== "/logout";
};

/**
 * Remember `path` before handing off to the identity provider. A path not worth
 * remembering (the app root, or one that fails the checks) clears an older
 * target instead, so an abandoned sign-in cannot redirect a later one.
 */
export function rememberReturnTarget(path: string, now: number = Date.now()): void {
  const root = appRoot();
  const normal = normaliseAppPath(path);
  try {
    if (normal === null || !isAppPath(normal, root) || pathnameOf(normal).replace(/\/+$/, "") === root) {
      sessionStorage.removeItem(STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ path: normal, at: now }));
  } catch {
    // Storage unavailable: the deep link is lost, as it was before.
  }
}

/** Take the remembered path, once: it is removed whether or not it is still usable. */
export function takeReturnTarget(now: number = Date.now()): string | null {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const { path, at } = JSON.parse(raw) as { path?: unknown; at?: unknown };
    if (typeof path !== "string" || typeof at !== "number") return null;
    if (at > now || now - at > RETURN_TARGET_MAX_AGE_MS) return null;
    return isAppPath(path) ? normaliseAppPath(path) : null;
  } catch {
    return null;
  }
}
