/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { docsReader } from "@pratham-webdev/docs-reader/vite";
import { timeline } from "./src/diary/timeline.ts";

// GitHub Pages serves the app from /<repo>/, so the deploy workflow sets BASE_PATH.
const base = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base,
  plugins: [
    react(),
    docsReader({ fences: { timeline } }),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/favicon.svg"],
      manifest: {
        name: "Carousel Collage",
        short_name: "Collage",
        description: "Seamless carousel collages for Instagram",
        theme_color: "#ffffff",
        background_color: "#e9ecf0",
        display: "standalone",
        orientation: "any",
        start_url: base,
        scope: base,
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // .bin: the film looks' colour tables, so they work offline.
        // The diary's small thumbnails too, so its timeline is whole offline.
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,bin}", "docs/diary/thumb/*.webp"],
        // The HEIC converter is large and rarely needed: fetch it only when a HEIC photo arrives.
        globIgnores: ["**/heic2any-*.js"],
        // The guide's pictures aren't needed up front: keep each one once it has been seen.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes("/docs/") && url.pathname.endsWith(".webp"),
            handler: "StaleWhileRevalidate",
            options: { cacheName: "docs-pictures" },
          },
          // So are the photos in the template previews. Their names change with their content.
          {
            urlPattern: ({ url }) => url.pathname.includes("/assets/") && url.pathname.endsWith(".webp"),
            handler: "CacheFirst",
            options: { cacheName: "sample-photos", expiration: { maxEntries: 60 } },
          },
        ],
      },
    }),
  ],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "packages/**/*.test.ts"],
  },
});
