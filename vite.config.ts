/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  // GitHub Pages serves the site under /<repo>/. The repo is named "Mage-ascension" (capital M);
  // the deploy workflow passes the real name in BASE_PATH so a rename can't break it.
  base: process.env.BASE_PATH ?? '/Mage-ascension/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,json,webmanifest}', 'icons/*.png'] },
      manifest: {
        name: 'Mage Ascension',
        short_name: 'Mage',
        description: 'Draw your spells. Rise to godhood.',
        theme_color: '#14102a',
        background_color: '#14102a',
        display: 'standalone',
        orientation: 'any',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
