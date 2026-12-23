// Node 20 safety: vitest's error reporter calls Map.groupBy (Node 21+) —
// the test-env polyfill in src/test/setup.ts doesn't reach the main process,
// so install one here. Test-only config file, never bundled into the app.
if (typeof (Map as unknown as { groupBy?: unknown }).groupBy !== 'function') {
  (Map as unknown as { groupBy: (iterable: Iterable<unknown>, callback: (item: unknown) => unknown) => Map<unknown, unknown[]> }).groupBy = (
    iterable,
    callback
  ) => {
    const result = new Map<unknown, unknown[]>();
    for (const item of iterable as Iterable<unknown>) {
      const key = (callback as (x: unknown) => unknown)(item);
      if (!result.has(key)) result.set(key, []);
      result.get(key)!.push(item);
    }
    return result;
  };
}

import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version)
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Bookbound',
        short_name: 'Bookbound',
        description: 'A cozy bookshop coffee-shop mashup: library tracking, romance discovery, and a physical library manager.',
        theme_color: '#3b2718',
        background_color: '#f3e8d7',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          { src: '/pwa-64x64.png', sizes: '64x64', type: 'image/png', purpose: 'any' },
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true
      }
    })
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', 'src/lib/rules.test.ts'],
    css: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/lib/**', 'src/store/**'],
      exclude: ['**/*.test.*', 'src/test/**']
    }
  }
});
