// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    strictPort: true,
    // The browser only ever talks to one origin, so the session cookie is first-party
    proxy: { '/api': 'http://localhost:5000' },
  },
  build: { outDir: 'build', sourcemap: false, assetsInlineLimit: 0 },
});
