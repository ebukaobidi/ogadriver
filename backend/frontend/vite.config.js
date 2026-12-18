import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
const apiProxyTarget = process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8000';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      manifestFilename: 'manifest.json',
      workbox: {
        navigateFallbackDenylist: [
          /^\/admin/,
          /^\/api/,
          /^\/sanctum/,
          /^\/storage\/driver-documents/,
          /^\/wallet/,
          /^\/payments/,
        ],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        // Authoritative Phase 06 Workbox rules: sensitive routes are strictly NetworkOnly
        runtimeCaching: [
          {
            urlPattern: /^https?:\/\/.*\/(?:api|sanctum|admin|storage\/driver-documents|wallet|payments)/,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /\/api\/jobs\/.*\/complete/,
            handler: 'NetworkOnly'
          },
          {
            urlPattern: ({ request, url }) =>
              request.destination === 'document'
              && url.origin === self.location.origin
              && !/^\/(?:api|sanctum|admin|storage\/driver-documents|wallet|payments)(?:\/|$)/.test(url.pathname)
              && [
                '/',
                '/login',
                '/register',
                '/forgot-password',
                '/terms',
                '/privacy',
                '/driving-schools',
                '/vip-fleet-register',
                '/driving-schools/',
              ].some((route) => url.pathname === route || url.pathname.startsWith(route + '/')),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'html-pages',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 // 1 hour
              }
            }
          },
          {
            urlPattern: /\.(?:js|css|png|jpg|jpeg|svg|ico|woff2?)$/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'static-assets',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 24 * 60 * 60 // 24 hours
              }
            }
          }
        ]
      },
      devOptions: {
        enabled: false,
      },
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        name: 'OgaDriver',
        short_name: 'OgaDriver',
        description: 'Go anywhere. Hire with confidence.',
        theme_color: '#008751',
        background_color: '#090d16',
        id: '/',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'en',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      }
    })
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: apiProxyTarget,
        changeOrigin: true,
        secure: false,
      },
      '/sanctum': {
        target: apiProxyTarget,
        changeOrigin: true,
        secure: false,
      },
      '/storage': {
        target: apiProxyTarget,
        changeOrigin: true,
        secure: false,
      },
    },
  },
  define: {
    __APP_NAME__: JSON.stringify('OgaDriver'),
    __APP_TITLE__: JSON.stringify('OgaDriver - Professional Driver Services'),
  },
})
