# 骰战对决（单机 1v1 骰子卡牌对战 PWA）

**在线试玩：** https://codingget.github.io/DiceBattle/

模式：**人机对战**（玩家 0 = 你，玩家 1 = AI）、**双人同屏**（轮流操作；每次换人——包括防御时——先显示交接遮罩，隐藏对方手牌）。

框架：[boardgame.io](https://boardgame.io) 0.50 + Vite + vite-plugin-pwa（原生 JS，无 UI 框架）。

```
npm install
npm run dev      # 开发，http://localhost:5173 （加 ?demo=1 使用示例模板英雄）
npm run build    # 产出 dist/，可部署到任意静态托管，支持离线与"添加到主屏幕"
npm run sim      # 无界面 AI 对 AI 模拟，检查规则与平衡：npm run sim -- 100
```

## 部署
`npm run deploy`：以仓库名为子路径构建（`BASE_PATH=/<仓库>/`），把 `dist` 推送到 `gh-pages` 分支，由 GitHub Pages 发布。
本地模拟线上路径（PowerShell）：`$env:BASE_PATH='/DiceBattle/'; npm run build; npx vite preview --base /DiceBattle/`

## 目录
| 路径 | 作用 |
|---|---|
| `src/game/game.js` | boardgame.io 游戏定义（回合流程、招式、伤害结算） |
| `src/game/rules.js` | 判定与文字描述（引擎 / AI / 界面共用） |
| `src/game/data/heroes/` | 英雄数据。`_template.js` 为格式示例，`index.js` 为注册表（当前为空） |
| `src/game/data/cards.js` | 通用卡牌 |
| `src/game/data/statuses.js` | 状态效果 |
| `src/ai.js` | 电脑对手（蒙特卡洛选骰） |
| `src/ui.js` / `src/main.js` | 界面与对局启动（两个 Local 客户端：玩家 0 = 你，玩家 1 = AI） |

## 回合流程
维持（灼烧/中毒结算）→ 收入（+1 CP、抽 1 张；先手首回合跳过）→ 主阶段 1 → 进攻掷骰（5 骰、最多 3 次、可锁定）→ 选择技能 → 对手防御掷骰（终极技能不可防御）→ 主阶段 2 → 弃牌（手牌上限 6，出售 = +1 CP）。
初始：生命 50（可按英雄设置）、CP 2（上限 15）、手牌 4。

## 添加英雄
复制 `_template.js`，修改后在 `heroes/index.js` 的 `HEROES` 中注册。字段：

- `portrait` 头像（方图）· `art` 立绘（英雄详情横幅）· `title` 一句台词 · `cardBack` 专属牌背（均可选）
- `faces`：6 个符号 id，对应点数 1–6
- `symbols`：`{ id: { name, icon, img? } }`（有 `img` 用图片，否则用 emoji）
- `abilities[]`：`{ id, name, req, effects, ultimate?, art?, upgrade?: { name, effects } }`（`art` 为技能插画）
  - `req`：`{type:'symbols', need:{sym:n}}` | `{type:'straight', len:4|5}` | `{type:'kind', n}`
- `defense`：`{ name, dice, art?, perSymbol: { sym: { block, reflect, heal, cp } } }`
- `cards[]`：英雄专属卡，格式同通用卡，可加 `art` 卡面插画

### 效果字段（技能与卡牌通用）
`{dmg:n}` 普通伤害 · `{udmg:n}` 不可防御伤害 · `{dmgPer:{sym,n}}` 按符号数计伤 · `{rollDmg:n, doublesGain?:'状态id'}` 掷 n 骰按总和计伤（点数相同时获得状态）· `{heal:n}` · `{cp:n}` · `{draw:n}` ·
`{inflict:'状态id', n}` 给对手状态 · `{gain:'状态id', n}` 自身获得状态 · `{cleanse:true}` · `{stealCp:n}` ·
`{rerollDie:1}` / `{setDie:1}` / `{extraRoll:n}`（掷骰阶段卡）· `{upgrade:'技能id'}`（升级卡）

新状态需要在 `statuses.js` 定义（可加 `img`），并在 `game.js` 中实现行为。

### 已收录英雄
- **蜘蛛女王·安琪**（`angie.js`）：原创中国红梅风蜘蛛女侠。骰面 蛛丝 / 梅网 / 梅蛛；专属状态 连环梅（攻击后追击 2）、梅网缚（下次受攻击无法防御）、红纱匿影（终极 / 不可防御伤害减半）。美术由 Codex 绘制，提示词在 `garden-gpt-image-2/prompt/angie/`。
- **冰霜亡灵·天翼**（`tianyi.js`）：原创冰霜元素女亡灵。骰面 霜晶 / 冥魂 / 寒翼 / 冰冠；专属状态 冰封（下次进攻少掷 1 次）、霜蚀（每层少掷 1 颗防御骰）、寒魄（攻击后每层让对手失去 1 生命）。美术由 Codex 绘制，提示词在 `garden-gpt-image-2/prompt/tianyi/`。
- **血色装甲·杰特**（`jet.js`）：原创黑红科技战甲。骰面 能量棍 / 锁定 / 核心；专属状态 锁定飞弹（下个维持阶段失去 3 生命）、喷射机动（下次攻击 +2）、超频（下次进攻多掷 1 次）；「全弹发射」每升级过 1 个技能 +1 伤害。美术由 Codex 绘制，提示词在 `garden-gpt-image-2/prompt/jet/`。
- **圣蓝法师·天空**（`sky.js`）：原创蓝白法袍法师。骰面 符文 / 法典 / 天风 / 星辉；专属状态 星印（下次攻击每层 +1）、封咒（直到自己回合结束不能出牌）、澄明（下一张卡少花 1 CP）。美术由 Codex 绘制，提示词在 `garden-gpt-image-2/prompt/sky/`。

平衡测试：`node scripts/sim.mjs 1000 tianyi angie`（指定两个英雄 id 只打这一对）。
