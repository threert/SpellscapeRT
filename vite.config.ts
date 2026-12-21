import { cp } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
export default defineConfig(({ command }) => ({
  root: 'src',
  base: './',
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 3100 },
  // One public copy of the packs is shared by the site and ThreeRT clients.
  define: { __SPELLSCAPE_ASSETS__: JSON.stringify(command === 'build' ? 'threert/v1/' : '') },
  plugins: [
    {
      name: 'browser-entry',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          return html.replace('</body>', '<script type="module" src="/main.ts"></script></body>')
        },
      },
      async writeBundle() {
        const base = import.meta.dirname
        await cp(resolve(base, 'src/assets/vfx'), resolve(base, 'dist/threert/v1/assets/vfx'), {
          recursive: true,
        })
      },
    },
  ],
}))
