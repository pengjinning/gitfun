// @ts-check
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

// https://astro.build/config
export default defineConfig({
  // GitHub Pages serves the site from /<repo>/ unless it's a <user>.github.io repo.
  // Trailing slash is intentional: BASE_URL is used as a prefix everywhere.
  site: "https://pengjinning.github.io",
  base: "/gitfun/",
  output: "static",
  // GitHub Pages serves `/weekly` and `/weekly/` identically from
  // `weekly/index.html`; mirror that locally so nav links with trailing
  // slashes don't 404 in preview.
  trailingSlash: "ignore",
  integrations: [
    react(),
    // favourites / history are per-user client pages; nothing to index.
    sitemap({ filter: (page) => !/\/(favorites|history)\/?$/.test(page) }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  build: {
    // Source JSON lives in src/data and is imported directly; nothing to copy.
    inlineStylesheets: "auto",
  },
});
