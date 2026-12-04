import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

// Relative base so the build works under https://<user>.github.io/<repo>/ without knowing the repo name.
export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
  },
  build: {
    // vosk-browser (~6 MB, inlined WebAssembly) is a lazily loaded chunk; the main bundle stays small.
    chunkSizeWarningLimit: 6500,
  },
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicons/favicon.ico', 'favicons/favicon.svg', 'app-icons/app-icon-180.png'],
      manifest: {
        name: 'Stirwise',
        short_name: 'Stirwise',
        description: 'Cook smart. Eat happy. Rezepte verwalten und freihändig kochen.',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#111111',
        theme_color: '#111111',
        icons: [
          // Brand kit app icons: square and opaque, the mark sits well inside the maskable safe zone.
          { src: 'app-icons/app-icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'app-icons/app-icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'app-icons/app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,mp3}'],
        // vosk-browser inlines its WebAssembly (~6 MB) and must be precached to work offline.
        // The speech model itself (public/models) is cached by the app via the Cache API.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
