import 'dotenv/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    base: '/',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'script-defer',
        includeAssets: ['favicon.ico', 'favicon.svg', 'clsend-icon-48.png', 'clsend-icon-96.png', 'clsend-icon-192.png', 'favicon-16x16.png', 'favicon-32x32.png', 'favicon-48x48.png', 'favicon-96x96.png', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'maskable-icon-512x512.png', 'manifest.json', 'sw-share-target.js', 'sql-wasm.wasm', 'platform.js'],
        manifest: {
          id: '/',
          name: 'ClSend - Truyền Tệp Siêu Tốc & Chat Trực Tuyến',
          short_name: 'ClSend',
          description: 'Nền tảng truyền tệp siêu tốc & phòng trò chuyện tức thì đa thiết bị',
          lang: 'vi',
          dir: 'ltr',
          theme_color: '#020617',
          background_color: '#020617',
          display: 'standalone',
          display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
          orientation: 'any',
          start_url: '/',
          scope: '/',
          categories: ['productivity', 'social', 'utilities'],
          prefer_related_applications: false,
          handle_links: 'preferred',
          launch_handler: {
            client_mode: ['focus-existing', 'auto'],
          },
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/maskable-icon-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          screenshots: [
            {
              src: '/screenshot-wide.png',
              sizes: '1280x720',
              type: 'image/png',
              form_factor: 'wide',
              label: 'ClSend - Phòng chat & truyền tệp tốc độ cao trên máy tính',
            },
            {
              src: '/screenshot-narrow.png',
              sizes: '720x1280',
              type: 'image/png',
              form_factor: 'narrow',
              label: 'ClSend - Chia sẻ tệp & nhắn tin nhanh trên điện thoại',
            },
          ],
          shortcuts: [
            {
              name: 'Gửi tệp nhanh',
              short_name: 'Gửi tệp',
              description: 'Mở trang gửi tệp siêu tốc',
              url: '/?page=send',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Nhận tệp',
              short_name: 'Nhận tệp',
              description: 'Nhập mã để tải tệp về thiết bị',
              url: '/?page=receive',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Phòng chat',
              short_name: 'Chat',
              description: 'Mở phòng trò chuyện trực tuyến',
              url: '/?page=chat',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Kho lưu trữ',
              short_name: 'Kho lưu trữ',
              description: 'Quản lý tệp đã lưu trên ClSend',
              url: '/?page=drive',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
          share_target: {
            action: '/?page=send&share_target=1',
            method: 'POST',
            enctype: 'multipart/form-data',
            params: {
              title: 'title',
              text: 'text',
              url: 'url',
              files: [
                {
                  name: 'files',
                  accept: ['*/*', 'image/*', 'video/*', 'audio/*', 'application/*'],
                },
              ],
            },
          },
        },
        workbox: {
          importScripts: ['/sw-share-target.js'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,wasm}'],
          globIgnores: ['**/assets/aistudio/**', '**/uploads/**', '**/screenshot-*.png', '**/*.zip', '**/*.txt', '**/*.map', 'clsend-ai-widget.*'],
          navigateFallbackDenylist: [/^\/api\//, /^\/updates\//, /^\/uploads\//, /^\/download\//, /^\/auth-success/, /^\/robots\.txt$/, /^\/sitemap\.xml$/, /^\/llms\.txt$/, /^\/clsend-ai-widget\.(js|css)$/, /^\/\.well-known\//, /^\/privacy\.html$/, /^\/favicon\.ico$/],
          runtimeCaching: [
            {
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin && /(?:favicon|clsend-icon|apple-touch-icon|pwa-|maskable-icon)/i.test(url.pathname),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'brand-icons-cache',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24, // 1 day
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin &&
                /\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/i.test(url.pathname) &&
                !/(?:favicon|clsend-icon|apple-touch-icon|pwa-|maskable-icon)/i.test(url.pathname),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'static-images-cache',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 14, // 14 days
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    resolve: {
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
      alias: {
        '@': path.resolve('.'),
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'qrcode',
        '@supabase/supabase-js',
      ],
    },
    build: {
      target: 'esnext',
      minify: 'esbuild',
      cssCodeSplit: true,
      chunkSizeWarningLimit: 800,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('@supabase')) {
                return 'vendor-supabase';
              }
              if (id.includes('lucide-react')) {
                return 'vendor-lucide';
              }
              if (id.includes('motion')) {
                return 'vendor-motion';
              }
              if (id.includes('sql.js')) {
                return 'vendor-sqljs';
              }
              if (id.includes('qrcode')) {
                return 'vendor-qrcode';
              }
              if (id.includes('xlsx')) {
                return 'vendor-xlsx';
              }
              if (id.includes('mammoth')) {
                return 'vendor-mammoth';
              }
              if (id.includes('jszip')) {
                return 'vendor-jszip';
              }
              if (id.includes('ooxml-pages')) {
                return 'vendor-ooxml';
              }
              if (id.includes('docx-preview')) {
                return 'vendor-docx';
              }
              if (id.includes('jsqr')) {
                return 'vendor-jsqr';
              }
              if (id.includes('@sapphi-red/web-noise-suppressor')) {
                return 'vendor-rnnoise';
              }
              if (id.includes('react') || id.includes('react-dom')) {
                return 'vendor-react';
              }
              return 'vendor-libs';
            }
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
