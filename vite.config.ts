import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const demo = !!process.env.VITE_DEMO;

export default defineConfig({
  resolve: {
    // The preview build swaps the Firebase backend for sample data held in memory.
    alias: { '#backend': new URL(demo ? './src/backend/demo.ts' : './src/backend/firebase.ts', import.meta.url).pathname },
  },
  build: { chunkSizeWarningLimit: 900 },
  plugins: [
    react(),
    !demo && VitePWA({
      registerType: 'autoUpdate',
      workbox: { navigateFallbackDenylist: [/^\/oauth\//, /^\/__\//] },
      manifest: {
        name: 'GReads Book Club', short_name: 'GReads', description: "The members' home for the GReads book club.",
        theme_color: '#ffcf33', background_color: '#ffcf33', display: 'standalone', start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
