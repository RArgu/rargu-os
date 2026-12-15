import { resolve } from "node:path";
import { defineConfig } from "vite";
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
    rollupOptions: {
      // 018 R3: import() uses a URL, so Rollup cannot see the demo exports.
      preserveEntrySignatures: "exports-only",
      input: [
        resolve(root, "index.html"),
        ...demoEntries.flatMap(({ js, css }) => [
          resolve(root, js),
          resolve(root, css),
        ]),
      ],
    },
  },
});
