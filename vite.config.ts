import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// base: relativ, damit die App auf jedem Hosting (auch in einem Unterordner) läuft
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Baukontrolle',
        short_name: 'Baukontrolle',
        description: 'Bewehrungskontrolle auf dem Tablet erfassen und als PDF versenden',
        lang: 'de-CH',
        start_url: './',
        scope: './',
        display: 'standalone',
        // Keine «orientation»: die App folgt damit der Drehsperre des Geräts
        background_color: '#14151f',
        theme_color: '#14151f',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // mjs: Worker von pdf.js (PDF-Vorschau muss offline funktionieren)
        globPatterns: ['**/*.{js,mjs,css,html,png,woff2}', 'icon.svg'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
});
