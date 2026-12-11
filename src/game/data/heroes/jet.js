import { BASE } from '../../base.js';
// 血色装甲·杰特 —— 原创英雄（黑红科技战甲）。
// 技能、卡牌、数值均为本作原创设计；美术由 Codex 绘制，见 public/art/heroes/jet/。
const A = `${BASE}art/heroes/jet/`;

export default {
  id: 'jet',
  name: '血色装甲·杰特',
  title: '红光锁定，无处可逃。',
  color: '#c8102e',
  portrait: A + 'portrait.jpg',
  art: A + 'portrait-full.jpg',
  cardBack: A + 'card-back.jpg',
  hp: 40,
  faces: ['baton', 'baton', 'baton', 'target', 'target', 'core'],
  symbols: {
    baton:  { name: '能量棍', icon: '⚡', img: A + 'sym-baton.png' },
    target: { name: '锁定', icon: '🎯', img: A + 'sym-target.png' },
    core:   { name: '核心', icon: '🔴', img: A + 'sym-core.png' },
  },
  abilities: [
    { id: 'baton3', name: '电棍连击', art: A + 'ab-baton3.jpg',
      req: { type: 'symbols', need: { baton: 3 } }, effects: [{ dmg: 3 }],
      upgrade: { name: '电棍连击 II', effects: [{ dmg: 5 }] } },
    { id: 'baton5', name: '电棍风暴', art: A + 'ab-baton5.jpg',
      req: { type: 'symbols', need: { baton: 5 } }, effects: [{ dmg: 7 }] },
    { id: 'lock', name: '战术锁定', art: A + 'ab-lock.jpg',
      req: { type: 'symbols', need: { baton: 2, target: 2 } }, effects: [{ dmg: 4 }, { inflict: 'missile', n: 1 }] },
    { id: 'raid', name: '喷射突袭', art: A + 'ab-raid.jpg',
      req: { type: 'symbols', need: { baton: 2, target: 1, core: 1 } }, effects: [{ dmg: 5 }, { gain: 'thrust', n: 1 }] },
    { id: 'overclock', name: '核心超频', art: A + 'ab-overclock.jpg',
      req: { type: 'symbols', need: { core: 2 } }, effects: [{ draw: 1 }, { cp: 1 }, { gain: 'overclock', n: 1 }] },
    { id: 'guided', name: '精确制导', art: A + 'ab-guided.jpg',
      req: { type: 'straight', len: 4 }, effects: [{ dmg: 6 }, { inflict: 'missile', n: 1 }],
      upgrade: { name: '精确制导 II', effects: [{ dmg: 7 }, { inflict: 'missile', n: 1 }] } },
    { id: 'barrage', name: '全弹发射', art: A + 'ab-barrage.jpg',
      req: { type: 'straight', len: 5 }, effects: [{ dmg: 8 }, { dmgPerUpgrade: 1 }] },
    { id: 'ult', name: '血色歼灭', ultimate: true, art: A + 'ab-ult.jpg',
      req: { type: 'symbols', need: { core: 5 } }, effects: [{ udmg: 12 }, { inflict: 'missile', n: 1 }, { gain: 'overclock', n: 1 }] },
  ],
  defense: { name: '推进护甲', art: A + 'ab-defense.jpg', dice: 3,
    perSymbol: { target: { reflect: 1 }, core: { cp: 1 } } },
  cards: [
    { id: 'jt_up_baton3', name: '升级·电棍连击', art: A + 'card-up-baton3.jpg', cost: 2, timing: 'main', count: 1, effects: [{ upgrade: 'baton3' }] },
    { id: 'jt_up_guided', name: '升级·精确制导', art: A + 'card-up-guided.jpg', cost: 2, timing: 'main', count: 1, effects: [{ upgrade: 'guided' }] },
    { id: 'jt_boost',     name: '紧急推进',     art: A + 'card-boost.jpg',     cost: 1, timing: 'instant', count: 1, effects: [{ gain: 'thrust', n: 1 }] },
    { id: 'jt_lockon',    name: '锁定指令',     art: A + 'card-lockon.jpg',    cost: 2, timing: 'main', count: 1, effects: [{ inflict: 'missile', n: 1 }] },
    { id: 'jt_module',    name: '超频模块',     art: A + 'card-module.jpg',    cost: 1, timing: 'main', count: 1, effects: [{ gain: 'overclock', n: 1 }] },
    { id: 'jt_recalc',    name: '火控重算',     art: A + 'card-recalc.jpg',    cost: 1, timing: 'roll', count: 1, effects: [{ rerollDie: 1 }] },
  ],
};
