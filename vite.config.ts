import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Served at the root of learn.enchiridionapp.com in production (base '/').
// Dev port is pinned so the website's "Launch App" button can reliably
// target http://localhost:5173 in local development.
// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 5173,
    strictPort: true,
  },
})
