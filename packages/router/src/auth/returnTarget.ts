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

/**
 * A path inside this app: same origin, under the app's base path, and not one
 * of the auth routes. Anything else is refused, so the stored value can never
 * act as an open redirect.
 */
export const isAppPath = (path: string, root: string = appRoot()): boolean => {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return false;
  const pathname = pathnameOf(path);
  if (root && pathname !== root && !pathname.startsWith(`${root}/`)) return false;
  const inApp = pathname.slice(root.length).replace(/\/+$/, "");
  return inApp !== "/login" && inApp !== "/logout";
};

/** Remember `path` before handing off to the identity provider. The app root is not worth remembering. */
export function rememberReturnTarget(path: string, now: number = Date.now()): void {
  const root = appRoot();
  if (!isAppPath(path, root) || pathnameOf(path).replace(/\/+$/, "") === root) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ path, at: now }));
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
    return isAppPath(path) ? path : null;
  } catch {
    return null;
  }
}
