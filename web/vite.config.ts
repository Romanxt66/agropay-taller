import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Una página por caso: cada una carga solo su propio estilo
const paginas = ['', 'agropay', 'frio', 'miel', 'votacion']

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: Object.fromEntries(paginas.map(p => [p || 'inicio', resolve(import.meta.dirname, p, 'index.html')])),
    },
  },
  server: { port: 5173, proxy: { '/api': 'http://localhost:8080' } },
})
