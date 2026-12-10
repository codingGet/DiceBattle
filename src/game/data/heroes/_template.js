// 示例模板英雄：仅用于测试与填写格式参考，默认不加载（地址加 ?demo=1 才出现）。
// 复制本文件改成你的英雄，然后在 heroes/index.js 里注册。
export default {
  id: 'template',
  name: '示例模板',
  color: '#b44dff',
  // portrait: `${import.meta.env.BASE_URL}art/heroes/xxx.jpg`, // 可选：英雄头像（缺省使用徽章占位图）
  hp: 50,
  // 骰面：下标 0-5 对应点数 1-6，值为符号 id
  faces: ['atk', 'atk', 'atk', 'def', 'def', 'core'],
  symbols: {
    atk:  { name: '攻', icon: '⚔️' },
    def:  { name: '守', icon: '🛡️' },
    core: { name: '核', icon: '⭐' },
  },
  // 进攻技能。req.type: symbols(符号数量) | straight(顺子 len) | kind(n 个相同点数)
  abilities: [
    { id: 'strike3', name: '基础打击', req: { type: 'symbols', need: { atk: 3 } }, effects: [{ dmg: 4 }],
      upgrade: { name: '基础打击 II', effects: [{ dmg: 6 }] } },
    { id: 'strike4', name: '强力打击', req: { type: 'symbols', need: { atk: 4 } }, effects: [{ dmg: 7 }] },
    { id: 'strike5', name: '毁灭打击', req: { type: 'symbols', need: { atk: 5 } }, effects: [{ dmg: 9 }] },
    { id: 'mixed',   name: '攻守兼备', req: { type: 'symbols', need: { atk: 2, def: 2 } }, effects: [{ dmg: 3 }, { gain: 'shield', n: 1 }] },
    { id: 'guard',   name: '固守',     req: { type: 'symbols', need: { def: 3 } }, effects: [{ heal: 3 }, { gain: 'shield', n: 1 }] },
    { id: 'small',   name: '小顺击',   req: { type: 'straight', len: 4 }, effects: [{ dmg: 5 }, { cp: 1 }],
      upgrade: { name: '小顺击 II', effects: [{ dmg: 6 }, { cp: 2 }] } },
    { id: 'large',   name: '大顺击',   req: { type: 'straight', len: 5 }, effects: [{ dmg: 8 }, { inflict: 'weaken', n: 1 }] },
    { id: 'core3',   name: '核心脉冲', req: { type: 'symbols', need: { core: 3 } }, effects: [{ dmg: 5 }, { inflict: 'burn', n: 1 }] },
    { id: 'ult',     name: '终极爆发', ultimate: true, req: { type: 'symbols', need: { core: 5 } }, effects: [{ udmg: 12 }, { inflict: 'stun', n: 1 }] },
  ],
  // 防御：掷 dice 颗骰，每个符号按 perSymbol 结算（block 减伤 / reflect 反伤 / heal / cp）
  defense: { name: '格挡', dice: 4, perSymbol: { def: { block: 2 }, core: { reflect: 2 } } },
  // 英雄专属卡（与通用卡合并成牌库）
  cards: [
    { id: 't_up_strike3', name: '升级·基础打击', cost: 2, timing: 'main', count: 1, effects: [{ upgrade: 'strike3' }] },
    { id: 't_up_small',   name: '升级·小顺击',   cost: 2, timing: 'main', count: 1, effects: [{ upgrade: 'small' }] },
  ],
};
