// 资源路径前缀：浏览器里由 Vite 注入；在 Netlify 函数（Node）里没有 import.meta.env，退回根路径
export const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
