import { fileURLToPath } from 'node:url'
import { mergeConfig } from 'vite'
import config from './vite.config.ts'

export default mergeConfig(config, {
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    emptyOutDir: false,
    lib: {
      entry: fileURLToPath(new URL('./src/index.tsx', import.meta.url)),
      formats: ['es'],
      fileName: () => 'index.js',
    },
  },
})
