// 无界面 AI 对 AI 模拟，用于检查规则引擎：node scripts/sim.mjs [局数]
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const mod = await server.ssrLoadModule('/scripts/sim-core.js');
mod.run(+process.argv[2] || 20);
await server.close();
