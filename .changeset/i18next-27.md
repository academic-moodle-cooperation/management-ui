---
"@oc-mui/i18n": minor
---

Update `i18next` to version 27, `react-i18next` to version 18 and `i18next-browser-languagedetector` to version 8. The public API of `@oc-mui/i18n` is unchanged. An empty translation value (`""`) keeps rendering as blank: the host now sets `returnEmptyString` explicitly, because i18next 27 would otherwise fall back to the other language or the key.
