// 模拟逻辑（由 scripts/sim.mjs 通过 Vite 加载）
import { Client } from 'boardgame.io/client';
import { makeGame } from '../src/game/game.js';
import { createAI } from '../src/ai.js';
import template from '../src/game/data/heroes/_template.js';
import { HEROES } from '../src/game/data/heroes/index.js';

const heroes = [...HEROES, template];
export function run(N = 20, pair = []) {
const stats = { '0': 0, '1': 0, draw: 0, stuck: 0, turns: 0, heroWins: {} };
for (let g = 0; g < N; g++) {
  const first = g % 2;
  const picks = pair.length === 2 ? (g % 4 < 2 ? pair : [pair[1], pair[0]]) : [heroes[g % heroes.length].id, heroes[(g + 1) % heroes.length].id];
  const game = makeGame({ heroes, picks, first });
  const c = Client({ game, numPlayers: 2 });
  c.start();
  const decide = createAI(game.helpers);
  let steps = 0;
  while (steps++ < 3000) {
    const s = c.getState();
    if (s.ctx.gameover) break;
    const pid = s.G.awaiting;
    const a = decide(s.G, s.ctx, pid);
    c.updatePlayerID(pid);
    const before = s._stateID;
    c.moves[a.move](...a.args);
    if (c.getState()._stateID === before) { console.log('INVALID', s.G.step, a); stats.stuck++; break; }
  }
  const s = c.getState();
  if (s.ctx.gameover?.draw) stats.draw++; else if (s.ctx.gameover) { const w = s.ctx.gameover.winner; stats[w]++; const hid = s.G.players[w].heroId; stats.heroWins[hid] = (stats.heroWins[hid] || 0) + 1; } else stats.stuck++;
  stats.turns += s.ctx.turn;
  if (g === 0) console.log(s.G.log.slice(-25).join('\n'));
}
stats.avgTurns = (stats.turns / N).toFixed(1);
console.log(stats);
}
