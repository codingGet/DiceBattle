import { BASE } from '../../base.js';
// 冰霜亡灵·天翼 —— 原创英雄（冰霜元素女亡灵）。
// 技能、卡牌、数值均为本作原创设计；美术由 Codex 绘制，见 public/art/heroes/tianyi/。
const A = `${BASE}art/heroes/tianyi/`;

export default {
  id: 'tianyi',
  name: '冰霜亡灵·天翼',
  title: '寒翼蔽月，万魂同冻。',
  color: '#3fb6d9',
  portrait: A + 'portrait.jpg',
  art: A + 'portrait-full.jpg',
  cardBack: A + 'card-back.jpg',
  hp: 42,
  faces: ['frost', 'frost', 'frost', 'soul', 'wing', 'crown'],
  symbols: {
    frost: { name: '霜晶', icon: '❄️', img: A + 'sym-frost.png' },
    soul:  { name: '冥魂', icon: '👻', img: A + 'sym-soul.png' },
    wing:  { name: '寒翼', icon: '🪽', img: A + 'sym-wing.png' },
    crown: { name: '冰冠', icon: '👑', img: A + 'sym-crown.png' },
  },
  abilities: [
    { id: 'frost3', name: '霜刃', art: A + 'ab-frost3.jpg',
      req: { type: 'symbols', need: { frost: 3 } }, effects: [{ dmg: 5 }],
      upgrade: { name: '霜刃 II', effects: [{ dmg: 7 }] } },
    { id: 'glacier', name: '冰河碎击', art: A + 'ab-glacier.jpg',
      req: { type: 'symbols', need: { frost: 5 } }, effects: [{ dmg: 9 }, { inflict: 'frostbite', n: 1 }] },
    { id: 'soulbind', name: '寒魂缠身', art: A + 'ab-soulbind.jpg',
      req: { type: 'symbols', need: { frost: 2, soul: 1 } }, effects: [{ dmg: 4 }, { gain: 'icesoul', n: 1 }] },
    { id: 'drain', name: '魂噬汲取', art: A + 'ab-drain.jpg',
      req: { type: 'symbols', need: { wing: 2, soul: 1 } }, effects: [{ dmg: 4 }, { heal: 3 }] },
    { id: 'crown', name: '冥冠审判', art: A + 'ab-crown.jpg',
      req: { type: 'symbols', need: { crown: 2 } }, effects: [{ draw: 1 }, { cp: 2 }, { gain: 'icesoul', n: 1 }] },
    { id: 'vision', name: '冰封视界', art: A + 'ab-vision.jpg',
      req: { type: 'straight', len: 4 }, effects: [{ dmg: 7 }, { inflict: 'freeze', n: 1 }] },
    { id: 'storm', name: '天翼霜暴', art: A + 'ab-storm.jpg',
      req: { type: 'straight', len: 5 }, effects: [{ dmg: 9 }, { inflict: 'freeze', n: 1 }, { inflict: 'frostbite', n: 1 }],
      upgrade: { name: '天翼霜暴 II', effects: [{ dmg: 10 }, { inflict: 'freeze', n: 1 }, { inflict: 'frostbite', n: 1 }] } },
    { id: 'ult', name: '冰狱天翼', ultimate: true, art: A + 'ab-ult.jpg',
      req: { type: 'symbols', need: { crown: 5 } },
      effects: [{ udmg: 12 }, { inflict: 'freeze', n: 1 }, { inflict: 'frostbite', n: 2 }, { gain: 'icesoul', n: 3 }] },
  ],
  defense: { name: '霜甲护魂', art: A + 'ab-defense.jpg', dice: 3,
    perSymbol: { crown: { reflect: 1 } } },
  cards: [
    { id: 'ty_up_frost3', name: '升级·霜刃',     art: A + 'card-up-frost3.jpg', cost: 2, timing: 'main', count: 1, effects: [{ upgrade: 'frost3' }] },
    { id: 'ty_up_storm',  name: '升级·天翼霜暴', art: A + 'card-up-storm.jpg',  cost: 2, timing: 'main', count: 1, effects: [{ upgrade: 'storm' }] },
    { id: 'ty_ward',      name: '寒冰护体',       art: A + 'card-ward.jpg',      cost: 2, timing: 'instant', count: 1, effects: [{ gain: 'shield', n: 1 }] },
    { id: 'ty_freeze',    name: '冰封咒',         art: A + 'card-freeze.jpg',    cost: 2, timing: 'main', count: 1, effects: [{ inflict: 'freeze', n: 1 }] },
    { id: 'ty_echo',      name: '魂火回响',       art: A + 'card-echo.jpg',      cost: 1, timing: 'roll', count: 1, effects: [{ extraRoll: 1 }] },
    { id: 'ty_soul',      name: '寒魄凝聚',       art: A + 'card-soul.jpg',      cost: 1, timing: 'instant', count: 1, effects: [{ gain: 'icesoul', n: 2 }] },
  ],
};
