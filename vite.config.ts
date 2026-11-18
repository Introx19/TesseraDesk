import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    electron([
      {
        entry: 'electron/main.ts',
        vite: {
          build: {
            rollupOptions: {
              external: ['electron-updater', 'robotjs', '@google/genai', 'child_process', 'node:child_process'],
            },
          },
        },
      },
      {
        onstart(args) {
          args.reload()
        },
        vite: {
          build: {
            rollupOptions: {
              input: 'electron/preload.ts',
              output: {
                format: 'cjs',
                codeSplitting: false,
                entryFileNames: '[name].mjs',
                chunkFileNames: '[name].mjs',
                assetFileNames: '[name].[ext]',
              },
            },
          },
        },
      },
    ]),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom)[\\/]/,
            },
            {
              name: 'vendor-fabric',
              test: /node_modules[\\/]fabric[\\/]/,
            },
            {
              name: 'vendor-math',
              test: /node_modules[\\/](mathjs|nerdamer|katex|expr-eval)[\\/]/,
              maxSize: 450_000,
            },
            {
              name: 'vendor-ui',
              test: /node_modules[\\/](lucide-react|react-markdown)[\\/]/,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    globals: true
  }
})
