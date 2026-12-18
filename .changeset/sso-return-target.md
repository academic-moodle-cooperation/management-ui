---
"@oc-mui/router": patch
---

Behind single sign-on, a deep link opened without a session now ends on the requested page after signing in, instead of on the app root. Before handing off to the identity provider, the login route remembers the requested path in the browser tab (only paths inside the app, for at most 10 minutes), and the first load with a signed-in session goes on to it. No configuration change is needed.
