import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // The map chunk (MapLibre, ~1 MB) is large by nature and loads only when a map is shown
  build: { chunkSizeWarningLimit: 1100 },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon-180x180.png'],
      manifest: {
        name: 'SnowHelp: winter road safety',
        short_name: 'SnowHelp',
        description: 'Is my hill road open today? Avalanche, road and snow information for Himalayan districts.',
        lang: 'en-IN',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b2545',
        theme_color: '#0b2545',
        icons: [
          { src: '/icons/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell is precached, so the app opens with no signal
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        // The map (about 1 MB) is not precached: map tiles need signal anyway.
        // It is cached the first time it is used instead (below).
        globIgnores: ['**/MapView-*'],
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            // "I'm stranded": if the POST fails (no signal), the service worker keeps it and
            // Background Sync sends it when the connection returns, even after the app is closed.
            // Browsers without Background Sync retry when the service worker next starts.
            urlPattern: ({ url }) => url.pathname === '/api/distress',
            method: 'POST',
            handler: 'NetworkOnly',
            options: {
              backgroundSync: { name: 'snowhelp-distress', options: { maxRetentionTime: 7 * 24 * 60 } },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/assets/MapView-'),
            handler: 'CacheFirst',
            options: { cacheName: 'snowhelp-map-code', expiration: { maxEntries: 6 } },
          },
          {
            // Live AWS proof: never answer from a saved copy
            urlPattern: ({ url }) => url.pathname === '/api/aws',
            handler: 'NetworkOnly',
          },
          {
            // Read-aloud audio (Amazon Polly): a guide topic never changes, so keep it once played
            urlPattern: ({ url }) => url.pathname === '/api/speak' && url.searchParams.get('what') === 'guide',
            handler: 'CacheFirst',
            options: {
              cacheName: 'snowhelp-voice',
              expiration: { maxEntries: 40, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // The spoken verdict changes with the data: never from a saved copy
            urlPattern: ({ url }) => url.pathname === '/api/speak',
            handler: 'NetworkOnly',
          },
          {
            // API: try the network first, fall back to the last saved answer when offline
            urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'snowhelp-api',
              networkTimeoutSeconds: 6,
              expiration: { maxEntries: 50, maxAgeSeconds: 7 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
