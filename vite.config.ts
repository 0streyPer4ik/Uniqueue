import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'


export default defineConfig({
  plugins: [
    vue({
      script: {
        defineModel: true,
        propsDestructure: true
      }
    }),
    vueDevTools(),

  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
  },
  esbuild: {
    tsconfigRaw: {
      compilerOptions: {
        experimentalDecorators: true
      }
    }
  },
  build: {
    minify: false,
    sourcemap: false,
    rollupOptions: {
      output: {
        assetFileNames: (assetInfo) => {
          const name = assetInfo.name ?? ''

          // Шрифты
          if (/\.(woff2?|ttf|otf|eot)$/i.test(name)) {
            return 'static/fonts/[name][extname]'
          }

          // Изображения
          if (/\.(png|jpe?g|svg|gif|webp|ico|avif)$/i.test(name)) {
            return 'static/images/[name]-[hash][extname]'
          }

          // Остальные ресурсы
          return 'assets/[name]-[hash][extname]'
        },

        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
      },
    },
  },
  server: {
    host: 'test.local',
    port: 5173,
    strictPort: true,
  }
})
