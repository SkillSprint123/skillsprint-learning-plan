import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const port = 5176

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port,
    strictPort: true,
  },
  preview: {
    port,
    strictPort: true,
    cors: { origin: ['http://localhost:8099', 'http://127.0.0.1:8099'] },
  },
})
