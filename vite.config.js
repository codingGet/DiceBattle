import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // 本地开发用 '/'；部署到 GitHub Pages 时由工作流设置 BASE_PATH=/DiceBattle/
  base: process.env.BASE_PATH || '/',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'art/*.jpg'],
      manifest: {
        name: '骰战对决',
        short_name: '骰战',
        description: '单机 1v1 骰子卡牌对战',
        lang: 'zh-CN',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f4ecd8',
        theme_color: '#f4ecd8',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,jpg,svg}'] },
    }),
  ],
});
