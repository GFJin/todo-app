import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: process.env.APP_BASE || '/',
  plugins: [react(), tailwind(), VitePWA({
    registerType: 'autoUpdate',
    manifest: {
      name: '하루 관리',
      short_name: '하루 관리',
      lang: 'ko',
      display: 'standalone',
      theme_color: '#164e43',
      background_color: '#f5f7f4',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    },
    workbox: { globPatterns: ['**/*.{html,js,css,png}'] },
  })],
})
