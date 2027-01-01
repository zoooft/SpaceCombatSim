import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // Generated one-file releases can be tens of megabytes. Never let the
  // development scanner treat them or playback captures as source entries.
  optimizeDeps: { entries: ['index.html', 'scripts/plates.html'] },
  server: {
    watch: { ignored: ['**/.cache/**', '**/artifacts/**', '**/release/**'] },
  },
  build: {
    target: 'es2022',
    // The renderer and core scene graph share one cacheable startup chunk.
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] },
      },
    },
  },
})
