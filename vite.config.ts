import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { serviceWorker } from './scripts/pwa.ts'

// Served from /kiraya/ on GitHub Pages; real paths (no hash routes) need an absolute base.
export default defineConfig({
  base: '/kiraya/',
  plugins: [react(), serviceWorker()],
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
