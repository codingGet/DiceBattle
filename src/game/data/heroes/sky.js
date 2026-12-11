import { BASE } from '../../base.js';
// 圣蓝法师·天空 —— 原创英雄（蓝白法袍的法师）。
// 技能、卡牌、数值均为本作原创设计；美术由 Codex 绘制，见 public/art/heroes/sky/。
const A = `${BASE}art/heroes/sky/`;

export default {
  id: 'sky',
  name: '圣蓝法师·天空',
  title: '星辰为卷，天穹为誓。',
  color: '#2f6fe0',
  portrait: A + 'portrait.jpg',
  art: A + 'portrait-full.jpg',
  cardBack: A + 'card-back.jpg',
  hp: 44,
  faces: ['rune', 'rune', 'tome', 'tome', 'gale', 'star'],
  symbols: {
    rune: { name: '符文', icon: '🔷', img: A + 'sym-rune.png' },
    tome: { name: '法典', icon: '📖', img: A + 'sym-tome.png' },
    gale: { name: '天风', icon: '🌀', img: A + 'sym-gale.png' },
    star: { name: '星辉', icon: '✨', img: A + 'sym-star.png' },
  },
  abilities: [
    { id: 'rune3', name: '符文弹', art: A + 'ab-rune3.jpg',
      req: { type: 'symbols', need: { rune: 3 } }, effects: [{ dmg: 5 }],
      upgrade: { name: '符文弹 II', effects: [{ dmg: 7 }] } },
    { id: 'tome3', name: '法典连诵', art: A + 'ab-tome3.jpg',
      req: { type: 'symbols', need: { tome: 3 } }, effects: [{ draw: 1 }, { cp: 1 }, { gain: 'clarity', n: 1 }] },
    { id: 'gale', name: '天风裂击', art: A + 'ab-gale.jpg',
      req: { type: 'symbols', need: { rune: 2, gale: 1 } }, effects: [{ dmg: 6 }] },
    { id: 'starmark', name: '星辉印记', art: A + 'ab-starmark.jpg',
      req: { type: 'symbols', need: { star: 2, tome: 1 } }, effects: [{ dmg: 5 }, { gain: 'starmark', n: 2 }] },
    { id: 'sealspell', name: '封咒术', art: A + 'ab-seal.jpg',
      req: { type: 'symbols', need: { rune: 2, tome: 2 } }, effects: [{ dmg: 6 }, { inflict: 'seal', n: 1 }] },
    { id: 'echo', name: '星界回响', art: A + 'ab-echo.jpg',
      req: { type: 'straight', len: 4 }, effects: [{ dmg: 7 }, { gain: 'starmark', n: 1 }] },
    { id: 'verdict', name: '天穹裁决', art: A + 'ab-verdict.jpg',
      req: { type: 'straight', len: 5 }, effects: [{ dmg: 10 }, { inflict: 'seal', n: 1 }],
      upgrade: { name: '天穹裁决 II', effects: [{ dmg: 11 }, { inflict: 'seal', n: 1 }] } },
    { id: 'ult', name: '全知星穹', ultimate: true, art: A + 'ab-ult.jpg',
      req: { type: 'symbols', need: { star: 5 } }, effects: [{ udmg: 12 }, { inflict: 'seal', n: 1 }, { gain: 'starmark', n: 3 }] },
  ],
  defense: { name: '星幕护身', art: A + 'ab-defense.jpg', dice: 3,
    perSymbol: { star: { reflect: 1 }, tome: { cp: 1 } } },
  cards: [
    { id: 'sk_up_rune3',   name: '升级·符文弹',   art: A + 'card-up-rune3.jpg',   cost: 2, timing: 'main', count: 1, effects: [{ upgrade: 'rune3' }] },
    { id: 'sk_up_verdict', name: '升级·天穹裁决', art: A + 'card-up-verdict.jpg', cost: 2, timing: 'main', count: 1, effects: [{ upgrade: 'verdict' }] },
    { id: 'sk_infuse',     name: '星光灌注',     art: A + 'card-infuse.jpg',     cost: 1, timing: 'instant', count: 1, effects: [{ gain: 'starmark', n: 1 }] },
    { id: 'sk_scroll',     name: '封咒卷轴',     art: A + 'card-scroll.jpg',     cost: 2, timing: 'main', count: 1, effects: [{ inflict: 'seal', n: 1 }] },
    { id: 'sk_meditate',   name: '澄明冥想',     art: A + 'card-meditate.jpg',   cost: 1, timing: 'main', count: 1, effects: [{ gain: 'clarity', n: 1 }, { draw: 1 }] },
    { id: 'sk_rewind',     name: '时光回溯',     art: A + 'card-rewind.jpg',     cost: 1, timing: 'roll', count: 1, effects: [{ rerollDie: 1 }] },
  ],
};
