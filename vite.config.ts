import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Served at the root of learn.enchiridionapp.com in production (base '/').
// Dev port is pinned so the website's "Launch App" button can reliably
// target http://localhost:5173 in local development.
// https://vite.dev/config/
export default defineConfig({
  // Salient is embedded at /salient by the primary Enchiridion site. Serving
  // immutable assets from this stable alias avoids collisions with Next assets.
  base:
    process.env.VITE_SALIENT_BASE ??
    (process.env.VERCEL
      ? 'https://enchiridion-v2-rfalconvargas-projects.vercel.app/'
      : '/'),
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
