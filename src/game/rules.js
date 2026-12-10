// 纯函数：判定、描述。引擎、AI、界面共用。
import { STATUSES } from './data/statuses.js';

export const MAX_CP = 15;
export const HAND_LIMIT = 6;
export const START_HAND = 4;
export const START_CP = 2;
export const DEFAULT_HP = 50;
export const OFFENSE_DICE = 5;
export const ROLLS_PER_TURN = 3;

export function symbolCounts(hero, values) {
  const c = {};
  for (const v of values) {
    if (!v) continue;
    const s = hero.faces[v - 1];
    c[s] = (c[s] || 0) + 1;
  }
  return c;
}

export function satisfies(req, values, hero) {
  if (values.some((v) => !v)) return false;
  switch (req.type) {
    case 'symbols': {
      const c = symbolCounts(hero, values);
      return Object.entries(req.need).every(([s, n]) => (c[s] || 0) >= n);
    }
    case 'straight': {
      const set = new Set(values);
      for (let start = 1; start <= 7 - req.len; start++) {
        let ok = true;
        for (let k = 0; k < req.len; k++) if (!set.has(start + k)) { ok = false; break; }
        if (ok) return true;
      }
      return false;
    }
    case 'kind': {
      const c = {};
      for (const v of values) c[v] = (c[v] || 0) + 1;
      return Object.values(c).some((n) => n >= req.n);
    }
    default:
      return false;
  }
}

export function abilityView(ability, upgraded) {
  if (upgraded && ability.upgrade) {
    return { ...ability, name: ability.upgrade.name || ability.name + ' II', effects: ability.upgrade.effects, level: 2 };
  }
  return { ...ability, level: 1 };
}

export function isAttack(effects) {
  return effects.some((e) => e.dmg || e.udmg || e.dmgPer || e.dmgPerUpgrade || e.rollDmg || e.inflict || e.stealCp);
}

export function describeReq(req, hero) {
  switch (req.type) {
    case 'symbols':
      return Object.entries(req.need)
        .map(([s, n]) => (hero.symbols[s]?.icon || s).repeat(n))
        .join(' + ');
    case 'straight':
      return req.len >= 5 ? '大顺（5 连）' : `小顺（${req.len} 连）`;
    case 'kind':
      return `${req.n} 个相同点数`;
    default:
      return '?';
  }
}

export function describeEffect(e, hero) {
  if (e.dmg) return `造成 ${e.dmg} 点伤害`;
  if (e.udmg) return `造成 ${e.udmg} 点不可防御伤害`;
  if (e.rollDmg) return `掷 ${e.rollDmg} 颗骰，造成等同点数总和的伤害${e.doublesGain ? `；若点数相同，获得 ${STATUSES[e.doublesGain]?.name || e.doublesGain}` : ''}`;
  if (e.dmgPer) return `每个${hero?.symbols?.[e.dmgPer.sym]?.icon || e.dmgPer.sym}造成 ${e.dmgPer.n} 点伤害`;
  if (e.dmgPerUpgrade) return `你每升级过 1 个技能，额外 +${e.dmgPerUpgrade} 伤害`;
  if (e.heal) return `回复 ${e.heal} 点生命`;
  if (e.cp) return `获得 ${e.cp} CP`;
  if (e.draw) return `抽 ${e.draw} 张牌`;
  if (e.inflict) return `使对手获得 ${STATUSES[e.inflict]?.name || e.inflict}×${e.n || 1}`;
  if (e.gain) return `获得 ${STATUSES[e.gain]?.name || e.gain}×${e.n || 1}`;
  if (e.cleanse) return '移除自身所有负面状态';
  if (e.stealCp) return `偷取对手 ${e.stealCp} CP`;
  if (e.rerollDie) return '选择 1 颗骰子重掷';
  if (e.setDie) return '将 1 颗骰子改为任意点数';
  if (e.extraRoll) return `本回合额外获得 ${e.extraRoll} 次掷骰`;
  if (e.upgrade) return '升级技能';
  return '';
}

export function describeEffects(effects, hero) {
  return effects.map((e) => describeEffect(e, hero)).filter(Boolean).join('，');
}

export function describeCard(card, hero) {
  if (card.desc) return card.desc;
  return card.effects
    .map((e) => {
      if (e.upgrade && hero) {
        const ab = hero.abilities.find((a) => a.id === e.upgrade);
        return ab ? `将「${ab.name}」升级为「${ab.upgrade?.name || ab.name + ' II'}」：${describeEffects(ab.upgrade?.effects || [], hero)}` : '升级技能';
      }
      return describeEffect(e, hero);
    })
    .join('，');
}

export const TIMING_LABEL = { main: '主阶段', roll: '掷骰阶段', instant: '即时' };

// icon(s) 可自定义符号的显示方式（界面传入骰面图片），默认用符号的文字图标
export function describeDefense(def, hero, icon = (s) => hero.symbols[s]?.icon || s) {
  const parts = Object.entries(def.perSymbol).map(([s, r]) => {
    const bits = [];
    if (r.block) bits.push(`减伤 ${r.block}`);
    if (r.reflect) bits.push(`反伤 ${r.reflect}`);
    if (r.heal) bits.push(`回复 ${r.heal}`);
    if (r.cp) bits.push(`+${r.cp} CP`);
    return `${icon(s)}：${bits.join('、')}`;
  });
  return `掷 ${def.dice} 颗骰，${parts.map((p) => `每个${p}`).join("；")}`;
}
