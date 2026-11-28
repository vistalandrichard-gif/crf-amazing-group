import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://rlcresidencesglobalcrf.com",
  output: "static",
  compressHTML: true,
  trailingSlash: "never",
});
