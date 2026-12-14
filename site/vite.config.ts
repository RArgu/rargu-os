import { resolve } from "node:path";
import { defineConfig } from "vite";

const root = import.meta.dirname;

export default defineConfig({
  appType: "mpa",
  root,
  publicDir: resolve(root, "public"),
  build: {
    outDir: resolve(root, "..", "dist-site"),
    emptyOutDir: true,
  },
});
