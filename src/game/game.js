// boardgame.io 游戏定义。
// 回合内流程用 G.step 管理：main1 → offense → (defense) → main2 → discard。
// G.awaiting 表示当前该谁操作（防御时是非当前玩家），所有招式都会校验 playerID。
import { INVALID_MOVE, ActivePlayers } from 'boardgame.io/dist/esm/core.js';
import { STATUSES } from './data/statuses.js';
import { GENERIC_CARDS } from './data/cards.js';
import {
  MAX_CP, HAND_LIMIT, START_HAND, START_CP, DEFAULT_HP, OFFENSE_DICE, ROLLS_PER_TURN,
  satisfies, abilityView, isAttack, symbolCounts,
} from './rules.js';

export function buildCardIndex(heroes) {
  const idx = {};
  for (const c of GENERIC_CARDS) idx[c.id] = c;
  for (const h of heroes) for (const c of h.cards || []) idx[c.id] = { ...c, hero: h.id };
  return idx;
}

/**
 * @param {object} cfg
 * @param {object[]} cfg.heroes  所有已注册英雄
 * @param {string[]} cfg.picks   [玩家0英雄id, 玩家1英雄id]
 * @param {number}   cfg.first   先手玩家下标 0/1
 * @param {string[]} [cfg.labels] 两位玩家的称呼，默认 ['你','对手']
 * @param {boolean}  [cfg.online] 联网对战：隐藏对手信息，招式只在服务器结算
 */
export function makeGame(cfg) {
  const heroById = Object.fromEntries(cfg.heroes.map((h) => [h.id, h]));
  const cards = buildCardIndex(cfg.heroes);
  const hero = (G, pid) => heroById[G.players[pid].heroId];
  const opp = (pid) => (pid === '0' ? '1' : '0');
  const labels = cfg.labels || ['你', '对手'];
  const pname = (G, pid) => `${labels[+pid]}（${hero(G, pid).name}）`;

  const log = (G, msg) => {
    G.log.push(msg);
    G.logSeq = (G.logSeq || 0) + 1;
    if (G.log.length > 80) G.log.splice(0, G.log.length - 80);
  };

  const addStatus = (G, pid, id, n = 1) => {
    const p = G.players[pid];
    const max = STATUSES[id]?.max ?? 9;
    p.statuses[id] = Math.min(max, (p.statuses[id] || 0) + n);
    log(G, `${pname(G, pid)} 获得 ${STATUSES[id]?.icon || ''}${STATUSES[id]?.name || id}（${p.statuses[id]}）`);
  };

  const loseHp = (G, pid, n, why = '') => {
    if (n <= 0) return 0;
    const p = G.players[pid];
    p.hp -= n;
    G.fx.push({ pid, kind: 'dmg', n, seq: ++G.fxSeq });
    log(G, `${pname(G, pid)} 失去 ${n} 点生命${why ? '（' + why + '）' : ''}`);
    return n;
  };

  const dealDamage = (G, pid, n) => {
    if (n <= 0) return 0;
    const p = G.players[pid];
    if (p.statuses.shield > 0) {
      const prevent = Math.min(3, n);
      p.statuses.shield -= 1;
      n -= prevent;
      log(G, `${pname(G, pid)} 的护盾抵挡了 ${prevent} 点伤害`);
    }
    return loseHp(G, pid, n);
  };

  const heal = (G, pid, n) => {
    const p = G.players[pid];
    const max = hero(G, pid).hp || DEFAULT_HP;
    const before = p.hp;
    p.hp = Math.min(max, p.hp + n);
    if (p.hp > before) {
      G.fx.push({ pid, kind: 'heal', n: p.hp - before, seq: ++G.fxSeq });
      log(G, `${pname(G, pid)} 回复 ${p.hp - before} 点生命`);
    }
  };

  const gainCp = (G, pid, n) => {
    const p = G.players[pid];
    p.cp = Math.max(0, Math.min(MAX_CP, p.cp + n));
  };

  const draw = (G, pid, n, random) => {
    const p = G.players[pid];
    for (let i = 0; i < n; i++) {
      if (p.deck.length === 0) {
        if (p.discard.length === 0) return;
        p.deck = random.Shuffle(p.discard);
        p.discard = [];
        log(G, `${pname(G, pid)} 的弃牌堆洗回牌库`);
      }
      p.hand.push(p.deck.pop());
    }
  };

  const resetDice = (G, owner, count) => {
    G.dice = Array.from({ length: count }, () => ({ v: 0, locked: false }));
    G.diceOwner = owner;
    G.rolled = false;
  };

  const rollDice = (G, random, mask) => {
    const rolledIdx = [];
    G.dice.forEach((d, i) => {
      if (mask ? mask[i] : !d.locked) {
        d.v = random.D6();
        rolledIdx.push(i);
      }
    });
    G.rolled = true;
    G.rollSeq += 1;
    G.rolledIdx = rolledIdx;
  };

  const values = (G) => G.dice.map((d) => d.v);

  const findAbility = (G, pid, abilityId) => {
    const h = hero(G, pid);
    const a = h.abilities.find((x) => x.id === abilityId);
    return a ? abilityView(a, !!G.players[pid].upgrades[abilityId]) : null;
  };

  // ---------- 回合流程 ----------
  const enterOffense = (G, pid) => {
    const p = G.players[pid];
    if (p.statuses.stun) {
      p.statuses.stun = 0;
      log(G, `${pname(G, pid)} 处于眩晕，跳过进攻阶段`);
      G.step = 'main2';
      return;
    }
    G.step = 'offense';
    G.rollsLeft = ROLLS_PER_TURN;
    // 冰封：本次进攻少掷 1 次
    if (p.statuses.freeze) {
      p.statuses.freeze = 0;
      G.rollsLeft = Math.max(1, ROLLS_PER_TURN - 1);
      log(G, `${pname(G, pid)} 被冰封，本次只能掷 ${G.rollsLeft} 次`);
    }
    // 超频：本次进攻多掷 1 次
    if (p.statuses.overclock) {
      p.statuses.overclock = 0;
      G.rollsLeft += 1;
      log(G, `${pname(G, pid)} 核心超频，本次可掷 ${G.rollsLeft} 次`);
    }
    resetDice(G, pid, OFFENSE_DICE);
  };

  const endTurnOrDiscard = (G, pid, events) => {
    if (G.players[pid].hand.length > HAND_LIMIT) {
      G.step = 'discard';
    } else {
      events.endTurn();
    }
  };

  const finalizeAttack = (G, defense, random) => {
    const pa = G.pending;
    const att = pa.attacker;
    const def = pa.defender;
    if (pa.attack && !pa.evaded) {
      const dst = G.players[def].statuses;
      if (dst.veil && (pa.ultimate || pa.udmg > 0)) {
        dst.veil = 0;
        pa.udmg = Math.floor(pa.udmg / 2);
        if (pa.ultimate) pa.dmg = Math.floor(pa.dmg / 2);
        log(G, `${pname(G, def)} 消耗红纱匿影，伤害减半`);
      }
      let dmg = pa.dmg;
      if (defense && defense.block) {
        const b = Math.min(dmg, defense.block);
        if (b > 0) log(G, `${pname(G, def)} 防御抵挡 ${b} 点伤害`);
        dmg -= b;
      }
      dealDamage(G, def, dmg);
      loseHp(G, def, pa.udmg, pa.udmg && pa.dmg === 0 ? '不可防御' : '');
      for (const e of pa.effects) {
        if (e.inflict) addStatus(G, def, e.inflict, e.n || 1);
        if (e.stealCp) {
          const n = Math.min(e.stealCp, G.players[def].cp);
          gainCp(G, def, -n);
          gainCp(G, att, n);
          if (n) log(G, `${pname(G, att)} 偷取 ${n} CP`);
        }
      }
      if (defense) {
        if (defense.reflect) loseHp(G, att, defense.reflect, '反伤');
        if (defense.heal) heal(G, def, defense.heal);
        if (defense.cp) gainCp(G, def, defense.cp);
      }
    }
    // 连环梅：命中后追击（本次攻击新获得的不会立刻触发）
    if (pa.attack && !pa.evaded && G.players[att].statuses.chain) {
      G.players[att].statuses.chain = 0;
      log(G, `${pname(G, att)} 发动连环梅追击`);
      dealDamage(G, def, 2);
    }
    // 寒魄：命中后每层让对手失去 1 点生命（本次攻击新获得的不会立刻触发）
    const ice = G.players[att].statuses.icesoul || 0;
    if (pa.attack && !pa.evaded && ice > 0) {
      G.players[att].statuses.icesoul = 0;
      log(G, `${pname(G, att)} 释放寒魄 ×${ice}`);
      loseHp(G, def, ice, '寒魄');
    }
    // 自身效果（即使被闪避也生效）
    for (const e of pa.effects) {
      if (e.heal) heal(G, att, e.heal);
      if (e.cp) { gainCp(G, att, e.cp); log(G, `${pname(G, att)} 获得 ${e.cp} CP`); }
      if (e.draw) draw(G, att, e.draw, random);
      if (e.gain) addStatus(G, att, e.gain, e.n || 1);
      if (e.cleanse) cleanse(G, att);
    }
    G.pending = null;
    G.step = 'main2';
    G.awaiting = att;
  };

  const cleanse = (G, pid) => {
    const p = G.players[pid];
    for (const id of Object.keys(p.statuses)) if (STATUSES[id]?.negative) p.statuses[id] = 0;
    log(G, `${pname(G, pid)} 移除了所有负面状态`);
  };

  // ---------- 卡牌 ----------
  const cardCost = (p, card) => Math.max(0, card.cost - (p.statuses.clarity ? 1 : 0));
  const canPlayCard = (G, pid, card, params = {}) => {
    const p = G.players[pid];
    if (G.awaiting !== pid) return false;
    if (p.statuses.seal) return false;
    if (cardCost(p, card) > p.cp) return false;
    if (card.hero && card.hero !== p.heroId) return false;
    const myOffense = G.step === 'offense' && G.diceOwner === pid && G.rolled;
    if (card.timing === 'main' && !(G.step === 'main1' || G.step === 'main2')) return false;
    if (card.timing === 'roll' && !myOffense) return false;
    if (card.timing === 'instant' && G.step === 'discard') return false;
    for (const e of card.effects) {
      if (e.upgrade) {
        const a = hero(G, pid).abilities.find((x) => x.id === e.upgrade);
        if (!a || !a.upgrade || p.upgrades[e.upgrade]) return false;
      }
      if ((e.rerollDie || e.setDie) && params.die !== undefined) {
        if (!G.dice[params.die]) return false;
      }
      if (e.setDie && params.value !== undefined && !(params.value >= 1 && params.value <= 6)) return false;
    }
    return true;
  };

  // ---------- 招式 ----------
  const guard = (G, ctx, playerID) => !ctx.gameover && G.awaiting === playerID;

  const moves = {
    next: ({ G, ctx, playerID, events }) => {
      if (!guard(G, ctx, playerID)) return INVALID_MOVE;
      if (G.step === 'main1') enterOffense(G, playerID);
      else if (G.step === 'main2') endTurnOrDiscard(G, playerID, events);
      else if (G.step === 'discard') {
        if (G.players[playerID].hand.length > HAND_LIMIT) return INVALID_MOVE;
        events.endTurn();
      } else return INVALID_MOVE;
    },

    roll: ({ G, ctx, playerID, random }) => {
      if (!guard(G, ctx, playerID) || G.step !== 'offense' || G.rollsLeft <= 0) return INVALID_MOVE;
      if (G.dice.every((d) => d.locked) && G.rolled) return INVALID_MOVE;
      rollDice(G, random);
      G.rollsLeft -= 1;
    },

    toggleDie: ({ G, ctx, playerID }, i) => {
      if (!guard(G, ctx, playerID) || G.step !== 'offense' || !G.rolled || !G.dice[i]) return INVALID_MOVE;
      G.dice[i].locked = !G.dice[i].locked;
    },

    // AI 用：一次设置全部锁定状态并掷骰
    rollWithLocks: ({ G, ctx, playerID, random }, locks) => {
      if (!guard(G, ctx, playerID) || G.step !== 'offense' || G.rollsLeft <= 0) return INVALID_MOVE;
      G.dice.forEach((d, i) => { d.locked = !!locks[i]; });
      rollDice(G, random);
      G.rollsLeft -= 1;
    },

    selectAbility: ({ G, ctx, playerID, random }, abilityId) => {
      if (!guard(G, ctx, playerID) || G.step !== 'offense' || !G.rolled) return INVALID_MOVE;
      const att = playerID;
      const def = opp(att);
      if (abilityId == null) {
        log(G, `${pname(G, att)} 放弃攻击`);
        G.step = 'main2';
        return;
      }
      const ab = findAbility(G, att, abilityId);
      const h = hero(G, att);
      if (!ab || !satisfies(ab.req, values(G), h)) return INVALID_MOVE;

      const pa = G.players[att];
      let dmg = 0;
      let udmg = 0;
      const counts = symbolCounts(h, values(G));
      const effects = [...ab.effects];
      for (const e of ab.effects) {
        if (e.dmg) dmg += e.dmg;
        if (e.udmg) udmg += e.udmg;
        if (e.dmgPer) dmg += (counts[e.dmgPer.sym] || 0) * e.dmgPer.n;
        if (e.dmgPerUpgrade) dmg += Object.values(pa.upgrades).filter(Boolean).length * e.dmgPerUpgrade;
        if (e.rollDmg) {
          const rolls = Array.from({ length: e.rollDmg }, () => random.D6());
          const sum = rolls.reduce((x, y) => x + y, 0);
          dmg += sum;
          log(G, `${pname(G, att)} 掷出 ${rolls.join(' + ')} = ${sum}`);
          if (e.doublesGain && rolls.every((v) => v === rolls[0])) effects.push({ gain: e.doublesGain, n: 1 });
        }
      }
      if (dmg + udmg > 0) {
        let bonus = (pa.statuses.rage || 0) - (pa.statuses.weaken ? 2 : 0) + (pa.statuses.thrust ? 2 : 0) + (pa.statuses.starmark || 0);
        pa.statuses.rage = 0;
        pa.statuses.thrust = 0;
        pa.statuses.starmark = 0;
        pa.statuses.weaken = 0;
        if (dmg > 0) dmg = Math.max(0, dmg + bonus);
        else udmg = Math.max(0, udmg + bonus);
      }
      const attack = isAttack(ab.effects);
      G.pending = { attacker: att, defender: def, abilityId, name: ab.name, ultimate: !!ab.ultimate, dmg, udmg, attack, effects, evaded: false };
      log(G, `${pname(G, att)} 发动【${ab.name}】${ab.ultimate ? '（终极技能，无法防御！）' : ''}`);

      if (attack && !ab.ultimate && G.players[def].statuses.evade > 0) {
        G.players[def].statuses.evade -= 1;
        const r = random.D6();
        if (r <= 2) {
          G.pending.evaded = true;
          log(G, `${pname(G, def)} 闪避判定 ${r}，成功闪避！`);
        } else {
          log(G, `${pname(G, def)} 闪避判定 ${r}，失败`);
        }
      }

      const ds = G.players[def].statuses;
      if (attack && !ab.ultimate && !G.pending.evaded && ds.entangle && dmg > 0) {
        ds.entangle = 0;
        log(G, `${pname(G, def)} 被梅网缚住，无法防御！`);
        return finalizeAttack(G, null, random);
      }
      if (attack && !ab.ultimate && !G.pending.evaded) {
        G.step = 'defense';
        G.awaiting = def;
        // 霜蚀：每层少掷 1 颗防御骰（至少 1 颗），防御后清空
        let n = hero(G, def).defense.dice;
        if (ds.frostbite) {
          n = Math.max(1, n - ds.frostbite);
          log(G, `${pname(G, def)} 受霜蚀影响，只能掷 ${n} 颗防御骰`);
          ds.frostbite = 0;
        }
        resetDice(G, def, n);
      } else {
        finalizeAttack(G, null, random);
      }
    },

    defenseRoll: ({ G, ctx, playerID, random }) => {
      if (!guard(G, ctx, playerID) || G.step !== 'defense') return INVALID_MOVE;
      rollDice(G, random);
      const h = hero(G, playerID);
      const counts = symbolCounts(h, values(G));
      const res = { block: 0, reflect: 0, heal: 0, cp: 0 };
      for (const [sym, n] of Object.entries(counts)) {
        const r = h.defense.perSymbol[sym];
        if (!r) continue;
        for (const k of Object.keys(res)) res[k] += (r[k] || 0) * n;
      }
      const parts = [res.block && `减伤 ${res.block}`, res.reflect && `反伤 ${res.reflect}`, res.heal && `回复 ${res.heal}`].filter(Boolean);
      log(G, `${pname(G, playerID)} 发动防御【${h.defense.name}】：${parts.join('，') || '无效果'}`);
      finalizeAttack(G, res, random);
    },

    playCard: ({ G, ctx, playerID, random }, uid, params = {}) => {
      if (ctx.gameover) return INVALID_MOVE;
      const p = G.players[playerID];
      const hi = p.hand.findIndex((c) => c.uid === uid);
      if (hi < 0) return INVALID_MOVE;
      const card = cards[p.hand[hi].id];
      if (!canPlayCard(G, playerID, card, params)) return INVALID_MOVE;
      const needsDie = card.effects.some((e) => e.rerollDie || e.setDie);
      if (needsDie && params.die === undefined) return INVALID_MOVE;
      if (card.effects.some((e) => e.setDie) && params.value === undefined) return INVALID_MOVE;

      p.cp -= cardCost(p, card);
      p.statuses.clarity = 0;
      p.discard.push(p.hand.splice(hi, 1)[0]);
      log(G, `${pname(G, playerID)} 打出【${card.name}】`);
      const o = opp(playerID);
      for (const e of card.effects) {
        if (e.cp) gainCp(G, playerID, e.cp);
        if (e.draw) draw(G, playerID, e.draw, random);
        if (e.heal) heal(G, playerID, e.heal);
        if (e.gain) addStatus(G, playerID, e.gain, e.n || 1);
        if (e.cleanse) cleanse(G, playerID);
        if (e.udmg) loseHp(G, o, e.udmg, '不可防御');
        if (e.dmg) dealDamage(G, o, e.dmg);
        if (e.inflict) addStatus(G, o, e.inflict, e.n || 1);
        if (e.stealCp) {
          const n = Math.min(e.stealCp, G.players[o].cp);
          gainCp(G, o, -n);
          gainCp(G, playerID, n);
        }
        if (e.rerollDie) {
          const mask = G.dice.map((_, i) => i === params.die);
          rollDice(G, random, mask);
        }
        if (e.setDie) {
          G.dice[params.die].v = params.value;
          G.rollSeq += 1;
          G.rolledIdx = [params.die];
        }
        if (e.extraRoll) G.rollsLeft += e.extraRoll;
        if (e.upgrade) p.upgrades[e.upgrade] = true;
      }
    },

    sellCard: ({ G, ctx, playerID, events }, uid) => {
      if (!guard(G, ctx, playerID)) return INVALID_MOVE;
      if (!['main1', 'main2', 'discard'].includes(G.step)) return INVALID_MOVE;
      const p = G.players[playerID];
      const hi = p.hand.findIndex((c) => c.uid === uid);
      if (hi < 0) return INVALID_MOVE;
      const c = p.hand.splice(hi, 1)[0];
      p.discard.push(c);
      gainCp(G, playerID, 1);
      log(G, `${pname(G, playerID)} 出售【${cards[c.id].name}】获得 1 CP`);
      if (G.step === 'discard' && p.hand.length <= HAND_LIMIT) events.endTurn();
    },
  };

  return {
    name: 'dice-duel',
    minPlayers: 2,
    maxPlayers: 2,

    setup: ({ random }) => {
      const players = {};
      let uid = 0;
      ['0', '1'].forEach((pid, i) => {
        const h = heroById[cfg.picks[i]];
        const deck = [];
        for (const c of [...GENERIC_CARDS, ...(h.cards || [])]) {
          for (let k = 0; k < (c.count || 1); k++) deck.push({ uid: `c${uid++}`, id: c.id });
        }
        players[pid] = {
          heroId: h.id,
          hp: h.hp || DEFAULT_HP,
          cp: START_CP,
          deck: random.Shuffle(deck),
          hand: [],
          discard: [],
          statuses: {},
          upgrades: {},
        };
        players[pid].hand = players[pid].deck.splice(-START_HAND);
      });
      return {
        players,
        step: 'main1',
        awaiting: String(cfg.first),
        dice: [],
        diceOwner: String(cfg.first),
        rolled: false,
        rollsLeft: ROLLS_PER_TURN,
        rollSeq: 0,
        rolledIdx: [],
        pending: null,
        log: [],
        logSeq: 0,
        fx: [],
        fxSeq: 0,
      };
    },

    turn: {
      activePlayers: ActivePlayers.ALL,
      order: {
        first: () => cfg.first,
        next: ({ ctx }) => (ctx.playOrderPos + 1) % ctx.numPlayers,
      },
      onEnd: ({ G, ctx }) => {
        // 封咒持续到被封玩家自己的回合结束
        const p = G.players[ctx.currentPlayer];
        if (p.statuses.seal) {
          p.statuses.seal = 0;
          log(G, `${pname(G, ctx.currentPlayer)} 的封咒解除`);
        }
      },
      onBegin: ({ G, ctx, random }) => {
        const pid = ctx.currentPlayer;
        const p = G.players[pid];
        G.fx = [];
        G.step = 'main1';
        G.awaiting = pid;
        G.pending = null;
        G.rollsLeft = ROLLS_PER_TURN;
        resetDice(G, pid, 0);
        log(G, `—— 第 ${ctx.turn} 回合：${pname(G, pid)} ——`);
        // 维持阶段
        if (p.statuses.burn > 0) {
          loseHp(G, pid, p.statuses.burn, '灼烧');
          p.statuses.burn -= 1;
        }
        if (p.statuses.poison > 0) loseHp(G, pid, p.statuses.poison, '中毒');
        if (p.statuses.missile) {
          p.statuses.missile = 0;
          loseHp(G, pid, 3, '锁定飞弹');
        }
        // 收入阶段（先手首回合跳过）
        if (ctx.turn > 1) {
          gainCp(G, pid, 1);
          draw(G, pid, 1, random);
        }
      },
    },

    // 联网模式：招式只在服务器上结算（client:false），客户端不做乐观更新，
    // 避免拿着被隐藏的牌库 / 手牌在本地算出错误结果。
    moves: cfg.online
      ? Object.fromEntries(Object.entries(moves).map(([k, fn]) => [k, { move: fn, client: false }]))
      : moves,

    // 联网时服务器只把「该玩家能看到的」状态发给他：
    // 双方牌库顺序、对手手牌都替换为等长占位，界面只显示张数。
    // 本地模式（人机 / 同屏）不隐藏，保持原样。
    playerView: ({ G, playerID }) => {
      if (!cfg.online) return G;
      const players = {};
      for (const [pid, p] of Object.entries(G.players)) {
        players[pid] = {
          ...p,
          deck: p.deck.map(() => null),
          hand: pid === playerID ? p.hand : p.hand.map((_, i) => ({ uid: `hidden${i}`, id: null })),
        };
      }
      return { ...G, players };
    },

    endIf: ({ G }) => {
      const a = G.players['0'].hp <= 0;
      const b = G.players['1'].hp <= 0;
      if (a && b) return { draw: true };
      if (a) return { winner: '1' };
      if (b) return { winner: '0' };
    },

    // 供 AI / UI 使用的辅助（不是 boardgame.io 字段）
    helpers: { heroById, cards, canPlayCard, findAbility },
  };
}
