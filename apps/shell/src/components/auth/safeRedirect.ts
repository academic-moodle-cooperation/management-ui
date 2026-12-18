/**
 * Where the in-app login form may send the user after signing in: a path on
 * this origin, or the app base when the requested target is anything else.
 *
 * The target is checked as the browser will read it, not as a string. Browsers
 * strip tabs and line breaks from a URL, so `/\t/evil.example` would become
 * `//evil.example`, another host. Control characters and backslashes are
 * therefore refused, the path is resolved with the URL parser, and only a
 * result on the same origin is used.
 */
export const safeRedirect = (
  redirect: string,
  origin: string = window.location.origin,
  base: string = import.meta.env.BASE_URL || "/",
): string => {
  // eslint-disable-next-line no-control-regex
  if (!redirect.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(redirect)) return base;
  try {
    const url = new URL(redirect, origin);
    if (url.origin === origin) return url.pathname + url.search + url.hash;
  } catch {
    // Unparseable: fall back to the app base below.
  }
  return base;
};
