import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  worker: { format: 'es' }, // o fatiador do Estúdio roda em segundo plano
  build: { chunkSizeWarningLimit: 7000, target: 'es2022' }
})
