// 无界面 AI 对 AI 模拟，用于检查规则引擎：node scripts/sim.mjs [局数] [英雄A] [英雄B]
// 指定两个英雄 id 时只打这一对（双方轮流先手），否则所有英雄轮换。
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const mod = await server.ssrLoadModule('/scripts/sim-core.js');
mod.run(+process.argv[2] || 20, process.argv.slice(3, 5));
await server.close();
