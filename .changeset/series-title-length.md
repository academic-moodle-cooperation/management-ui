---
"@oc-mui/plugin-core-series": patch
"@oc-mui/i18n": patch
---

A series title longer than 255 characters is no longer saved, neither when editing a series nor when creating one. A message asks to shorten it and to use the description for further detail. Opencast keeps at most 255 characters of a series title and used to cut the rest off without notice. Characters are counted as the database counts them, so an emoji counts as one.
