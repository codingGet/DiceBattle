// 状态效果定义。行为逻辑在 src/game/game.js 中按 id 实现。
const ANGIE = `${import.meta.env.BASE_URL}art/heroes/angie/`;
const TIANYI = `${import.meta.env.BASE_URL}art/heroes/tianyi/`;
const JET = `${import.meta.env.BASE_URL}art/heroes/jet/`;
const SKY = `${import.meta.env.BASE_URL}art/heroes/sky/`;

export const STATUSES = {
  burn:   { name: '灼烧', icon: '🔥', max: 3, negative: true,  desc: '维持阶段：每层失去 1 点生命，然后移除 1 层。' },
  poison: { name: '中毒', icon: '☠️', max: 3, negative: true,  desc: '维持阶段：每层失去 1 点生命（不会自行消失）。' },
  stun:   { name: '眩晕', icon: '💫', max: 1, negative: true,  desc: '跳过下一次进攻掷骰阶段，然后移除。' },
  weaken: { name: '虚弱', icon: '🥀', max: 1, negative: true,  desc: '下一次攻击伤害 -2，然后移除。' },
  shield: { name: '护盾', icon: '🛡️', max: 3, negative: false, desc: '受到普通伤害时消耗 1 层，抵挡至多 3 点。' },
  evade:  { name: '闪避', icon: '💨', max: 2, negative: false, desc: '被非终极技能攻击时消耗 1 层并掷 1 骰：1-2 则完全闪避。' },
  rage:   { name: '狂怒', icon: '💢', max: 3, negative: false, desc: '下一次攻击每层 +1 伤害，攻击后清空。' },
  // —— 蜘蛛女王·安琪 ——
  chain:    { name: '连环梅', icon: '🌸', img: `${ANGIE}st-chain.png`, max: 1, negative: false, desc: '你的攻击结算后自动消耗：追加 2 点追击伤害（不触发防御）。' },
  entangle: { name: '梅网缚', icon: '🕸️', img: `${ANGIE}st-entangle.png`, max: 1, negative: true, desc: '下一次受到普通伤害攻击时无法掷防御骰，然后移除。' },
  veil:     { name: '红纱匿影', icon: '🧣', img: `${ANGIE}st-veil.png`, max: 1, negative: false, desc: '受到终极技能或不可防御伤害的攻击时自动消耗，该次伤害减半（向下取整）。' },
  // —— 冰霜亡灵·天翼 ——
  freeze:    { name: '冰封', icon: '🧊', img: `${TIANYI}st-freeze.png`, max: 1, negative: true, desc: '下一次进攻掷骰阶段少掷 1 次骰，然后移除。' },
  frostbite: { name: '霜蚀', icon: '🥶', img: `${TIANYI}st-frostbite.png`, max: 3, negative: true, desc: '下一次防御时每层少掷 1 颗防御骰（至少 1 颗），防御后清空。' },
  icesoul:   { name: '寒魄', icon: '💀', img: `${TIANYI}st-icesoul.png`, max: 3, negative: false, desc: '你的攻击结算后自动消耗：每层让对手失去 1 点生命（不可防御）。' },
  // —— 血色装甲·杰特 ——
  missile:   { name: '锁定飞弹', icon: '🚀', img: `${JET}st-missile.png`, max: 1, negative: true, desc: '在你的下一个维持阶段命中：失去 3 点生命（不可防御），然后移除。' },
  thrust:    { name: '喷射机动', icon: '💥', img: `${JET}st-thrust.png`, max: 1, negative: false, desc: '你的下一次攻击 +2 伤害，攻击后移除。' },
  overclock: { name: '超频', icon: '⚙️', img: `${JET}st-overclock.png`, max: 1, negative: false, desc: '下一次进攻掷骰阶段多掷 1 次，然后移除。' },
  // —— 圣蓝法师·天空 ——
  starmark:  { name: '星印', icon: '⭐', img: `${SKY}st-starmark.png`, max: 3, negative: false, desc: '你的下一次攻击每层 +1 伤害，攻击后移除。' },
  seal:      { name: '封咒', icon: '⛓️', img: `${SKY}st-seal.png`, max: 1, negative: true, desc: '不能打出任何卡牌，直到你的下个回合结束。' },
  clarity:   { name: '澄明', icon: '🌙', img: `${SKY}st-clarity.png`, max: 1, negative: false, desc: '你打出的下一张卡牌少花 1 CP，打出后移除。' },
};
