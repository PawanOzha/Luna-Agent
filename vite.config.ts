import { defineConfig } from 'vite'
import path from 'node:path'
import electron from 'vite-plugin-electron/simple'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    electron({
      main: {
        // Shortcut of `build.lib.entry`.
        entry: 'electron/main.ts',
        vite: {
          build: {
            rollupOptions: {
              external: ['node-pty']
            }
          }
        }
      },
      preload: {
        // Shortcut of `build.rollupOptions.input`.
        // Preload scripts may contain Web assets, so use the `build.rollupOptions.input` instead `build.lib.entry`.
        input: path.join(__dirname, 'electron/preload.ts'),
      },
      // Ployfill the Electron and Node.js API for Renderer process.
      // If you want use Node.js in Renderer process, the `nodeIntegration` needs to be enabled in the Main process.
      // See 👉 https://github.com/electron-vite/vite-plugin-electron-renderer
      renderer: process.env.NODE_ENV === 'test'
        // https://github.com/electron-vite/vite-plugin-electron-renderer/issues/78#issuecomment-2053600808
        ? undefined
        : {},
    }),
  ],
  // Performance optimizations for faster dev server startup
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'lucide-react',
      '@xterm/xterm',
      '@xterm/addon-fit'
    ],
    // Force pre-bundling on server start
    force: false
  },
  server: {
    // Use faster fs watching
    watch: {
      usePolling: false,
    },
    // Pre-transform known dependencies
    warmup: {
      clientFiles: [
        './src/App.tsx',
        './src/components/**/*.tsx'
      ]
    }
  },
  // Enable build caching
  cacheDir: 'node_modules/.vite',
})
