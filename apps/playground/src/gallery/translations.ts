import { i18next } from "@oc-mui/i18n";

/**
 * Some components of `@oc-mui/ui` translate their own texts (the data table's
 * "View" button, its pagination). The shell serves those translations over
 * HTTP; the gallery has no such server, so it hands the English texts of the
 * shared namespace to i18next directly and pins the language. Read straight
 * from the package's locale file, so the gallery shows what the shell shows.
 */
const bundles = import.meta.glob<Record<string, unknown>>(
  "../../../../packages/i18n/src/locales/common/en.json",
  { eager: true, import: "default" },
);

const common = Object.values(bundles)[0];
if (common) i18next.addResourceBundle("en", "common", common, true, true);
void i18next.changeLanguage("en");
