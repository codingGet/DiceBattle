import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import netlify from '@netlify/vite-plugin';

export default defineConfig({
  // 本地开发用 '/'；部署到 GitHub Pages 时由工作流设置 BASE_PATH=/DiceBattle/
  base: process.env.BASE_PATH || '/',
  // 首页显示的版本号（构建时间），方便确认【刷新】后是否已是最新
  define: { __BUILD_TIME__: JSON.stringify(new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')) },
  plugins: [
    // 本地开发时模拟 Netlify 函数和 Blobs（联网对战用）；GitHub Pages 构建不需要
    ...(process.env.BASE_PATH ? [] : [netlify({ edgeFunctions: { enabled: false }, database: { enabled: false }, server: { enabled: false }, aiGateway: { enabled: false } })]),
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
        theme_color: '#1a0d0f',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,jpg,svg}'], navigateFallbackDenylist: [/^\/api\//] },
    }),
  ],
});
