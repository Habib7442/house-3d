import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    chunkSizeWarningLimit: 900, // three.js is one large library
    rollupOptions: { input: ['index.html', 'plan.html'] },
  },
});
