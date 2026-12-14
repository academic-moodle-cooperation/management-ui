import React from "react";

import { Gallery } from "./gallery/Gallery";

/**
 * The playground hosts the component gallery: every base component of
 * `@oc-mui/ui` in its variants, sizes and states, switchable across the
 * shipped example themes, light and dark. The scripts in `../scripts/` capture
 * and measure it, which makes it the proof surface for any change to how the
 * base components get their look (docs/contribute/visual-proof.md).
 *
 * Running a single plugin in isolation (ADR-003) is still the long-term plan
 * for this app and is unaffected by the gallery.
 */
const App: React.FC = () => <Gallery />;

export default App;
