// 018 R3: dev serves these paths directly. Production uses the Vite manifest.
export const demoEntries = [
  "castlewars",
  "pentimento",
  "instacad",
  "crawler",
  "insider",
].map((id) => ({
  id,
  js: `src/demos/${id}.ts`,
  css: `src/demos/${id}.css`,
}));
