import { defineConfig } from 'vite'
export default defineConfig({
  root: 'src',
  base: './',
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 1900 },
  plugins: [
    {
      name: 'browser-entry',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          return html.replace('</body>', '<script type="module" src="/main.ts"></script></body>')
        },
      },
    },
  ],
})
