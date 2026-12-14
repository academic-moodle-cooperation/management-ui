#!/usr/bin/env node
/**
 * Serves the built playground (`apps/playground/dist`) on a free port and
 * prints the URL: for a look by eye, or as `--url` for the other scripts.
 *
 *   pnpm --filter playground exec vite build --base /
 *   node apps/playground/scripts/serve.mjs
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

import { serve } from "./lib/server.mjs";

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
const { url } = await serve(process.argv[2] ?? dist);
console.log(url);
