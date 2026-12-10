// 蜘蛛女王·安琪 —— 原创英雄（中国红梅风蜘蛛女侠）。
// 技能、卡牌、数值均为本作原创设计；美术由 Codex 绘制，见 public/art/heroes/angie/。
// 用 BASE_URL 拼路径，部署在子路径（如 GitHub Pages 的 /DiceBattle/）时也能找到图片
const A = `${import.meta.env.BASE_URL}art/heroes/angie/`;

export default {
  id: 'angie',
  name: '蜘蛛女王·安琪',
  title: '红梅织网，一丝封喉。',
  color: '#d4213d',
  portrait: A + 'portrait.jpg',
  art: A + 'portrait-full.jpg',
  cardBack: A + 'card-back.jpg',
  hp: 46,
  faces: ['silk', 'silk', 'silk', 'web', 'web', 'spider'],
  symbols: {
    silk:   { name: '蛛丝', icon: '🧵', img: A + 'sym-silk.png' },
    web:    { name: '梅网', icon: '🕸️', img: A + 'sym-web.png' },
    spider: { name: '梅蛛', icon: '🕷️', img: A + 'sym-spider.png' },
  },
  abilities: [
    { id: 'silk3', name: '银丝点穴', art: A + 'ab-silk3.jpg',
      req: { type: 'symbols', need: { silk: 3 } }, effects: [{ dmg: 4 }],
      upgrade: { name: '银丝点穴 II', effects: [{ dmg: 6 }] } },
    { id: 'silk5', name: '千丝乱舞', art: A + 'ab-silk5.jpg',
      req: { type: 'symbols', need: { silk: 5 } }, effects: [{ dmg: 8 }] },
    { id: 'chain', name: '梅花连环', art: A + 'ab-chain.jpg',
      req: { type: 'symbols', need: { silk: 2, spider: 2 } }, effects: [{ dmg: 4 }, { gain: 'chain', n: 1 }] },
    { id: 'climb', name: '踏梅登墙', art: A + 'ab-climb.jpg',
      req: { type: 'symbols', need: { silk: 2, web: 3 } }, effects: [{ dmg: 5 }, { gain: 'veil', n: 1 }] },
    { id: 'sense', name: '梅影直觉', art: A + 'ab-sense.jpg',
      req: { type: 'symbols', need: { web: 2, spider: 2 } }, effects: [{ rollDmg: 2, doublesGain: 'chain' }] },
    { id: 'lure', name: '梅网诱捕', art: A + 'ab-lure.jpg',
      req: { type: 'straight', len: 4 }, effects: [{ dmg: 5 }, { inflict: 'entangle', n: 1 }],
      upgrade: { name: '梅网诱捕 II', effects: [{ dmg: 6 }, { cp: 1 }, { inflict: 'entangle', n: 1 }] } },
    { id: 'net', name: '天罗梅网', art: A + 'ab-net.jpg',
      req: { type: 'straight', len: 5 }, effects: [{ dmg: 7 }, { draw: 1 }, { inflict: 'entangle', n: 1 }] },
    { id: 'sting', name: '梅针毒刺', art: A + 'ab-sting.jpg',
      req: { type: 'symbols', need: { spider: 4 } }, effects: [{ udmg: 5 }, { inflict: 'poison', n: 1 }] },
    { id: 'ult', name: '红梅万蛛阵', ultimate: true, art: A + 'ab-ult.jpg',
      req: { type: 'symbols', need: { spider: 5 } }, effects: [{ udmg: 12 }, { inflict: 'entangle', n: 1 }, { gain: 'veil', n: 1 }] },
  ],
  defense: { name: '梅影护身', art: A + 'ab-defense.jpg', dice: 3,
    perSymbol: { silk: { reflect: 1 }, spider: { heal: 1 } } },
  cards: [
    { id: 'an_up_silk3', name: '升级·银丝点穴', art: A + 'card-up-silk3.jpg', cost: 2, timing: 'main', count: 1, effects: [{ upgrade: 'silk3' }] },
    { id: 'an_up_lure',  name: '升级·梅网诱捕', art: A + 'card-up-lure.jpg',  cost: 2, timing: 'main', count: 1, effects: [{ upgrade: 'lure' }] },
    { id: 'an_veil',     name: '红纱遮面',       art: A + 'card-veil.jpg',     cost: 2, timing: 'instant', count: 2, effects: [{ gain: 'veil', n: 1 }] },
    { id: 'an_bind',     name: '缠丝结网',       art: A + 'card-bind.jpg',     cost: 2, timing: 'main', count: 1, effects: [{ inflict: 'entangle', n: 1 }] },
    { id: 'an_bloom',    name: '梅开二度',       art: A + 'card-bloom.jpg',    cost: 1, timing: 'roll', count: 1, effects: [{ extraRoll: 1 }] },
    { id: 'an_snow',     name: '寒梅傲雪',       art: A + 'card-snow.jpg',     cost: 1, timing: 'instant', count: 1, effects: [{ heal: 3 }, { gain: 'chain', n: 1 }] },
  ],
};
