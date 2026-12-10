// 通用卡牌（所有英雄共用）。
// timing: 'main' 主阶段 | 'roll' 自己进攻掷骰后 | 'instant' 轮到自己操作时随时可用
// effects 见 README 的效果字段说明。
export const GENERIC_CARDS = [
  { id: 'g_cp2',     name: '灵感迸发', cost: 0, timing: 'main',    count: 2, effects: [{ cp: 2 }] },
  { id: 'g_draw',    name: '战术研究', cost: 1, timing: 'main',    count: 2, effects: [{ draw: 2 }] },
  { id: 'g_heal',    name: '治疗药剂', cost: 1, timing: 'instant', count: 2, effects: [{ heal: 4 }] },
  { id: 'g_reroll',  name: '再来一次', cost: 1, timing: 'roll',    count: 2, effects: [{ rerollDie: 1 }] },
  { id: 'g_set',     name: '命运之手', cost: 2, timing: 'roll',    count: 1, effects: [{ setDie: 1 }] },
  { id: 'g_extra',   name: '孤注一掷', cost: 1, timing: 'roll',    count: 1, effects: [{ extraRoll: 1 }] },
  { id: 'g_shield',  name: '临时护盾', cost: 2, timing: 'instant', count: 1, effects: [{ gain: 'shield', n: 1 }] },
  { id: 'g_evade',   name: '幻影步',   cost: 1, timing: 'instant', count: 1, effects: [{ gain: 'evade', n: 1 }] },
  { id: 'g_cleanse', name: '净化',     cost: 1, timing: 'instant', count: 1, effects: [{ cleanse: true }] },
  { id: 'g_strike',  name: '暗箭',     cost: 2, timing: 'main',    count: 1, effects: [{ udmg: 2 }] },
  { id: 'g_steal',   name: '顺手牵羊', cost: 0, timing: 'main',    count: 1, effects: [{ stealCp: 1 }] },
  { id: 'g_rage',    name: '战意高昂', cost: 1, timing: 'main',    count: 1, effects: [{ gain: 'rage', n: 2 }] },
  { id: 'g_poison',  name: '淬毒',     cost: 2, timing: 'main',    count: 1, effects: [{ inflict: 'poison', n: 1 }] },
];
