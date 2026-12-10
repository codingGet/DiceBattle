// 简单 AI：根据当前状态返回下一步招式 { move, args } 。
// 掷骰用蒙特卡洛估算每种保留组合的期望收益。
import { satisfies, abilityView, isAttack, symbolCounts, HAND_LIMIT, DEFAULT_HP } from './game/rules.js';

const STATUS_VALUE = { burn: 2, poison: 3, stun: 5, weaken: 1.5, shield: 2.5, evade: 1.5, rage: 1, chain: 2.5, entangle: 2, veil: 2, freeze: 2.5, frostbite: 1.5, icesoul: 1.5, missile: 3.5, thrust: 1.8, overclock: 2, starmark: 1, seal: 2, clarity: 0.8 };

export function createAI(helpers) {
  const { heroById, cards, canPlayCard } = helpers;

  function abilitiesOf(G, pid) {
    const p = G.players[pid];
    return heroById[p.heroId].abilities.map((a) => abilityView(a, !!p.upgrades[a.id]));
  }

  function valueOf(G, me, ab, vals) {
    const h = heroById[G.players[me].heroId];
    const foe = G.players[me === '0' ? '1' : '0'];
    const self = G.players[me];
    const maxHp = h.hp || DEFAULT_HP;
    const counts = symbolCounts(h, vals);
    let dmg = 0;
    let v = 0;
    for (const e of ab.effects) {
      if (e.dmg) dmg += e.dmg * (ab.ultimate ? 1.2 : 0.85); // 普通伤害会被防御削减
      if (e.udmg) dmg += e.udmg * 1.2;
      if (e.rollDmg) dmg += e.rollDmg * 3.5 * 0.85 + (e.doublesGain ? 0.6 : 0);
      if (e.dmgPer) dmg += (counts[e.dmgPer.sym] || 0) * e.dmgPer.n * 0.85;
      if (e.dmgPerUpgrade) dmg += Object.values(self.upgrades).filter(Boolean).length * e.dmgPerUpgrade * 0.85;
      if (e.heal) v += Math.min(e.heal, maxHp - self.hp) * (self.hp < maxHp * 0.4 ? 1.2 : 0.6);
      if (e.cp) v += e.cp * 0.7;
      if (e.draw) v += e.draw * 0.8;
      if (e.inflict) v += (STATUS_VALUE[e.inflict] || 1) * (e.n || 1);
      if (e.gain) v += (STATUS_VALUE[e.gain] || 1) * (e.n || 1);
      if (e.stealCp) v += e.stealCp;
    }
    if (dmg >= foe.hp) v += 100;
    return dmg + v + (ab.ultimate ? 3 : 0);
  }

  function bestAbility(G, me, vals) {
    const h = heroById[G.players[me].heroId];
    let best = null;
    let bestV = 0;
    for (const ab of abilitiesOf(G, me)) {
      if (!satisfies(ab.req, vals, h)) continue;
      const v = valueOf(G, me, ab, vals);
      if (v > bestV) { bestV = v; best = ab; }
    }
    return { ab: best, v: bestV };
  }

  function bestKeep(G, me, samples = 160) {
    const cur = G.dice.map((d) => d.v);
    let best = { locks: cur.map(() => true), ev: bestAbility(G, me, cur).v };
    const n = cur.length;
    for (let mask = 0; mask < (1 << n) - 1; mask++) {
      let total = 0;
      const vals = cur.slice();
      for (let s = 0; s < samples; s++) {
        for (let i = 0; i < n; i++) if (!(mask & (1 << i))) vals[i] = 1 + Math.floor(Math.random() * 6);
        total += bestAbility(G, me, vals).v;
      }
      const ev = total / samples;
      if (ev > best.ev + 0.4) best = { locks: cur.map((_, i) => !!(mask & (1 << i))), ev };
    }
    return best;
  }

  function hand(G, me) {
    return G.players[me].hand.map((c) => ({ ...c, def: cards[c.id] }));
  }

  function wantPlayMain(G, me, card) {
    const p = G.players[me];
    const maxHp = heroById[p.heroId].hp || DEFAULT_HP;
    for (const e of card.effects) {
      if (e.upgrade) return true;
      if (e.cp) return true;
      if (e.draw) return p.hand.length <= 4;
      if (e.heal) return p.hp <= maxHp - 5;
      if (e.cleanse) return Object.entries(p.statuses).some(([k, n]) => n > 0 && ['burn', 'poison', 'stun', 'weaken'].includes(k));
      if (e.gain) return (p.statuses[e.gain] || 0) < 1;
      if (e.udmg || e.inflict || e.stealCp) return p.cp - card.cost >= 1;
    }
    return false;
  }

  return function decide(G, ctx, me) {
    if (ctx.gameover || G.awaiting !== me) return null;
    const p = G.players[me];

    if (G.step === 'main1' || G.step === 'main2') {
      for (const c of hand(G, me)) {
        if (c.def.timing === 'roll') continue;
        if (canPlayCard(G, me, c.def) && wantPlayMain(G, me, c.def)) return { move: 'playCard', args: [c.uid] };
      }
      return { move: 'next', args: [] };
    }

    if (G.step === 'offense') {
      if (!G.rolled) return { move: 'roll', args: [] };
      const vals = G.dice.map((d) => d.v);
      const cur = bestAbility(G, me, vals);
      if (G.rollsLeft > 0) {
        const plan = bestKeep(G, me);
        if (plan.locks.some((l) => !l)) return { move: 'rollWithLocks', args: [plan.locks] };
        return { move: 'selectAbility', args: [cur.ab ? cur.ab.id : null] };
      }
      // 掷骰次数用完：尝试用卡牌改骰
      for (const c of hand(G, me)) {
        if (!canPlayCard(G, me, c.def)) continue;
        if (c.def.effects.some((e) => e.setDie)) {
          let best = null;
          for (let i = 0; i < vals.length; i++) {
            for (let v = 1; v <= 6; v++) {
              const t = vals.slice(); t[i] = v;
              const r = bestAbility(G, me, t).v;
              if (r > cur.v + 3 && (!best || r > best.r)) best = { i, v, r };
            }
          }
          if (best) return { move: 'playCard', args: [c.uid, { die: best.i, value: best.v }] };
        }
        if (c.def.effects.some((e) => e.extraRoll) && cur.v < 4) return { move: 'playCard', args: [c.uid] };
        if (c.def.effects.some((e) => e.rerollDie) && cur.v < 4) {
          const plan = bestKeep(G, me, 60);
          const i = plan.locks.findIndex((l) => !l);
          if (i >= 0) return { move: 'playCard', args: [c.uid, { die: i }] };
        }
      }
      return { move: 'selectAbility', args: [cur.ab ? cur.ab.id : null] };
    }

    if (G.step === 'defense') {
      const maxHp = heroById[p.heroId].hp || DEFAULT_HP;
      const pending = G.pending;
      for (const c of hand(G, me)) {
        if (!canPlayCard(G, me, c.def)) continue;
        if (c.def.effects.some((e) => e.gain === 'shield') && !p.statuses.shield && pending && pending.dmg >= 5) return { move: 'playCard', args: [c.uid] };
        if (c.def.effects.some((e) => e.heal) && p.hp < maxHp * 0.3) return { move: 'playCard', args: [c.uid] };
      }
      return { move: 'defenseRoll', args: [] };
    }

    if (G.step === 'discard') {
      if (p.hand.length > HAND_LIMIT) {
        const worst = hand(G, me).sort((a, b) => a.def.cost - b.def.cost)[0];
        return { move: 'sellCard', args: [worst.uid] };
      }
      return { move: 'next', args: [] };
    }
    return null;
  };
}

export { isAttack };
