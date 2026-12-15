import { resolve } from "node:path";
import { defineConfig } from "vite";
import { appEntries } from "./app-entries.ts";
import { demoEntries } from "./demo-entries.ts";

const root = import.meta.dirname;

export default defineConfig({
  appType: "mpa",
  root,
  publicDir: resolve(root, "public"),
  build: {
    outDir: resolve(root, "..", "dist-site"),
    emptyOutDir: true,
    manifest: "manifest.json",
    // A polyfill chunk shared by the pages would be one more request.
    modulePreload: { polyfill: false },
    rollupOptions: {
      // 018 R3: import() uses a URL, so Rollup cannot see the demo exports.
      preserveEntrySignatures: "exports-only",
      input: [
        resolve(root, "index.html"),
        ...appEntries.map((id) => resolve(root, "apps", id, "index.html")),
        ...demoEntries.flatMap(({ js, css }) => [
          resolve(root, js),
          resolve(root, css),
        ]),
      ],
    },
  },
});
