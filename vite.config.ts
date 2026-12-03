import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { owletServiceWorker } from './vite-plugins/serviceWorker.ts'

// https://vite.dev/config/
export default defineConfig({
  // Relative paths, so the same build works at the root (preview) and under /owlet/ (GitHub Pages).
  base: './',
  plugins: [react(), tailwindcss(), owletServiceWorker()],
  test: {
    include: ['src/**/*.test.ts'],
    // Vitest empties CSS by default; the colour contrast test reads index.css.
    css: { include: [/src\/index\.css/] },
    coverage: {
      provider: 'v8',
      include: ['src/domain/**/*.ts', 'src/storage/**/*.ts'],
      exclude: ['src/domain/**/*.test.ts', 'src/domain/testing/**'],
      thresholds: { 100: true },
    },
  },
})
