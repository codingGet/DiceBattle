// 界面渲染（原生 DOM，贴纸/新粗野主义风格）。
// 外壳（跑马灯、吸顶记分板、抽屉、参考线、印章层）只建一次，每次状态更新只刷新内容，
// 这样吸顶、拖拽、抽屉等交互在 AI 行动时不会被打断。
import { STATUSES } from './game/data/statuses.js';
import { GENERIC_CARDS } from './game/data/cards.js';
import {
  satisfies, abilityView, describeEffects, describeCard, describeDefense,
  TIMING_LABEL, MAX_CP, HAND_LIMIT, DEFAULT_HP,
} from './game/rules.js';

const PORTRAIT = `${import.meta.env.BASE_URL}art/emblem.jpg`; // 英雄未设置 portrait 时的占位图
const STEP_LABEL = { main1: '主阶段 1', offense: '进攻掷骰', defense: '防御掷骰', main2: '主阶段 2', discard: '弃牌阶段' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cardGlyph(card) {
  const e = card.effects[0] || {};
  if (e.upgrade) return '⬆️';
  if (e.cp) return '⚡';
  if (e.draw) return '📜';
  if (e.heal) return '❤️';
  if (e.rerollDie) return '🎲';
  if (e.setDie) return '🎯';
  if (e.extraRoll) return '🔁';
  if (e.cleanse) return '✨';
  if (e.udmg || e.dmg) return '💥';
  if (e.stealCp) return '🪙';
  if (e.gain) return STATUSES[e.gain]?.icon || '✦';
  if (e.inflict) return STATUSES[e.inflict]?.icon || '✦';
  return '✦';
}

// 英雄美术：有图片用图片，没有就回退到 emoji
const symHtml = (sy, id) => (sy?.img ? `<img class="si" src="${sy.img}" alt="${sy.name || id}" draggable="false">` : (sy?.icon || id));
const stHtml = (id) => (STATUSES[id]?.img ? `<img class="si" src="${STATUSES[id].img}" alt="${STATUSES[id].name}" draggable="false">` : (STATUSES[id]?.icon || id));
// 防御说明：符号用真实骰面图片（带名称），不用 emoji
const defenseHtml = (d, hero) => describeDefense(d, hero, (sy) => `<span class="chip sm def-sym" data-sym="${sy}">${symHtml(hero.symbols[sy], sy)}</span>${esc(hero.symbols[sy]?.name || sy)}`);
const artBg = (url) => `background-image:url('${url}')`;
const cardArtHtml = (card) => (card.art
  ? `<div class="card-art has-img" style="${artBg(card.art)}"></div>`
  : `<div class="card-art"><span>${cardGlyph(card)}</span></div>`);

const SHELL = `
  <div class="marquee" id="mq">
    <span class="badge" id="badge" hidden></span>
    <div class="mq-view"><div class="mq-track" id="mqt"></div></div>
  </div>
  <div class="sb-wrap" id="sbwrap"><header class="scoreboard" id="sb"></header></div>
  <main id="body"></main>
  <aside class="drawer" id="drawer" aria-hidden="true"></aside>
  <div class="refline" id="refline"></div>
  <div class="stamp-layer" id="stamps"></div>
  <svg width="0" height="0" style="position:absolute" aria-hidden="true">
    <filter id="ink"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7"/>
      <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.5"/>
      <feComposite in="SourceGraphic" operator="in"/></filter>
  </svg>`;

export class GameView {
  constructor(root, helpers, dispatch, onQuit, opts = {}) {
    this.hotseat = opts.mode === 'hotseat';
    this.labels = opts.labels || ['你', '对手'];
    this.viewer = '0';
    this.root = root;
    this.h = helpers;
    this.dispatch = dispatch;
    this.onQuit = onQuit;
    this.modalRoot = document.getElementById('modal-root');
    this.ui = { selected: null, pickDie: null, showLog: false };
    this.lastRollSeq = 0;
    this.lastFx = 0;
    this.lastLogSeq = null;
    this.lastBadge = 0;
    this.mqKey = '';
    this.drawerSel = null; // { pid, id }
    this.status = null; // 盖章后同步显示的状态标签 { text, until }
    this.state = null;

    root.innerHTML = SHELL;
    root.classList.add('shell');
    this.$ = (id) => root.querySelector('#' + id);
    this.body = this.$('body');
    this.sb = this.$('sb');
    this.sbWrap = this.$('sbwrap');

    root.onclick = (e) => this.onClick(e);
    this.modalRoot.onclick = (e) => this.onModalClick(e);
    this.bindScroll();
    this.bindDrag();
    this.bindHighlighter();
    this.onKey = (e) => this.handleKey(e);
    window.addEventListener('keydown', this.onKey);
  }

  destroy() {
    window.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointermove', this.onPMove);
    window.removeEventListener('pointerup', this.onPUp);
    this.root.classList.remove('shell', 'handoff-mode', 'drawer-open', 'hl-on', 'modal-open');
    this.root.onclick = null;
    this.closeModal();
  }

  // ================= 渲染 =================
  render(state) {
    if (this.drag) { this.pendingState = state; return; } // 拖拽中不重绘，松手后补上
    this.state = state;
    const { G, ctx } = state;

    if (this.hotseat && !ctx.gameover && G.awaiting !== this.viewer) {
      this.ui.selected = null; this.ui.pickDie = null; this.ui.showLog = false;
      if (this.modalKind) this.closeModal();
      this.closeDrawer();
      this.root.classList.add('handoff-mode');
      return this.renderHandoff(G);
    }
    this.root.classList.remove('handoff-mode');

    const V = this.viewer;
    const me = G.players[V];
    const myTurn = G.awaiting === V && !ctx.gameover;
    if (G.step !== 'offense' || !myTurn) { this.ui.selected = null; this.ui.pickDie = null; }

    const rolling = G.rollSeq !== this.lastRollSeq ? new Set(G.rolledIdx) : new Set();
    this.lastRollSeq = G.rollSeq;

    this.detectStamps(G, ctx);
    this.renderScoreboard(G, ctx);
    this.reserveScoreboard();
    this.renderMarquee(G, ctx, myTurn);

    this.body.innerHTML = `
      <div class="game">
        ${this.flowBar(G, ctx)}
        <section class="arena" id="arena">
          <div class="dice-row ${G.diceOwner === V ? 'mine' : 'theirs'}">
            ${G.dice.length ? G.dice.map((d, i) => this.die(d, i, G, rolling.has(i))).join('') : '<div class="dice-empty">等待掷骰</div>'}
          </div>
          ${G.dice.length ? `<div class="dice-owner">${this.labels[+G.diceOwner]}的骰子${G.step === 'offense' && myTurn && G.rolled ? ' · 点骰子锁定' : ''}</div>` : ''}
          ${this.ui.pickDie ? '<div class="hint">请选择一颗骰子</div>' : ''}
          <div class="controls">${this.controls(G, ctx, myTurn)}</div>
        </section>
        ${this.abilityBoard(V, G, myTurn)}
        ${this.handView(me, G, myTurn)}
      </div>
      ${this.fxView(G)}`;

    this.reapplyHighlight?.();
    // 流程条：把当前阶段滚到可见位置
    const ol = this.body.querySelector('.flow ol');
    const now = ol?.querySelector('li.now');
    if (now) ol.scrollLeft = now.offsetLeft - ol.clientWidth / 2 + now.clientWidth / 2;
    if (this.drawerSel) this.renderDrawer();
    if (ctx.gameover && !this.goDismissed) setTimeout(() => this.showGameOver(ctx.gameover), 1400);
    else if (this.modalKind === 'gameover') this.closeModal();
    if (this.ui.showLog) this.showLog();
  }

  renderHandoff(G) {
    const next = G.awaiting;
    const hero = this.h.heroById[G.players[next].heroId];
    const why = G.step === 'defense' ? `${this.labels[+G.pending.attacker]} 发动了【${esc(G.pending.name)}】，轮到你防御` : G.step === 'main2' ? '对方防御已结算，继续你的回合' : '轮到你的回合';
    this.body.innerHTML = `
      <div class="handoff">
        <div class="handoff-box">
          <img class="handoff-img" src="${hero.portrait || PORTRAIT}" alt="">
          <p class="muted">请把设备交给</p>
          <h2>${this.labels[+next]}</h2>
          <p>${esc(hero.name)} · ${why}</p>
          <button class="btn primary big" data-act="handoff" data-pid="${next}">我是${this.labels[+next]}，开始</button>
        </div>
      </div>`;
  }

  // ---------- 5. 大字吸顶记分板 ----------
  renderScoreboard(G, ctx) {
    const V = this.viewer;
    const F = V === '0' ? '1' : '0';
    const side = (pid) => {
      const p = G.players[pid];
      const hero = this.h.heroById[p.heroId];
      const max = hero.hp || DEFAULT_HP;
      const pct = Math.max(0, Math.min(100, (p.hp / max) * 100));
      const isFoe = pid !== V;
      const sts = Object.entries(p.statuses).filter(([, n]) => n > 0)
        .map(([id, n]) => `<button class="status ${STATUSES[id]?.negative ? 'neg' : 'pos'}" data-act="status" data-id="${id}">${stHtml(id)}<sub>${n}</sub></button>`).join('');
      return `<div class="sb-side ${isFoe ? 'foe' : 'me'} ${G.awaiting === pid && !ctx.gameover ? 'active' : ''} ${pct <= 30 ? 'low' : ''}">
        <button class="sb-name" data-act="hero" data-pid="${pid}"><img src="${hero.portrait || PORTRAIT}" alt=""><span><small>${this.labels[+pid]}</small><b>${esc(hero.name)}</b></span></button>
        <div class="sb-hp"><span class="big">${Math.max(0, p.hp)}</span><small>/${max}</small></div>
        <div class="sb-meta"><span class="cpchip">⚡ ${p.cp}<small>/${MAX_CP}</small></span>${isFoe ? `<span class="handchip">🂠 ${p.hand.length}</span>` : ''}${sts}</div>
        <div class="sb-bar"><i style="width:${pct}%"></i></div>
      </div>`;
    };
    const st = this.status && this.status.until > Date.now() ? this.status : null;
    const turnText = this.hotseat ? `${this.labels[+ctx.currentPlayer]} 的回合` : ctx.currentPlayer === V ? '你的回合' : '对手回合';
    this.sb.innerHTML = `${side(F)}
      <div class="sb-mid">
        <span class="turn-tag ${ctx.currentPlayer === V ? 'mine' : 'theirs'}">${turnText}</span>
        <span class="phase-tag ${st ? 'stamped ' + st.cls : ''}" id="phaseTag">${st ? esc(st.text) : STEP_LABEL[G.step] || ''}</span>
        <small>第 ${ctx.turn} 回合${G.step === 'offense' ? ` · 剩 ${G.rollsLeft} 掷` : ''}</small>
      </div>
      ${side(V)}`;
  }

  // 占位框始终保持展开时的高度：压缩/展开不会改变页面高度，
  // 避免"页面变短 → 滚动位置被拉回 → 又展开"的来回闪烁。
  reserveScoreboard() {
    if (this.compact) return;
    const h = this.sb.offsetHeight;
    if (h) this.sbWrap.style.height = h + 'px';
  }

  bindScroll() {
    this.compact = false;
    this.onScroll = () => {
      if (!this.root.contains(this.sb)) return window.removeEventListener('scroll', this.onScroll);
      const y = window.scrollY;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const enter = Math.max(40, Math.min(this.sbWrap.offsetHeight - 40, maxScroll - 20));
      if (!this.compact && y > enter) {
        this.compact = true;
        this.sb.classList.remove('rebound');
        this.sb.classList.add('compact');
      } else if (this.compact && y < enter - 30) {
        this.compact = false;
        this.sb.classList.remove('compact');
        void this.sb.offsetWidth;
        this.sb.classList.add('rebound');
      }
    };
    this.onResize = () => { if (!this.compact) { this.sbWrap.style.height = ''; this.reserveScoreboard(); } };
    window.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('resize', this.onResize);
  }

  // ---------- 3. 跑马灯 + 徽标 ----------
  todos(G, ctx, myTurn) {
    const V = this.viewer;
    const me = G.players[V];
    const items = [];
    const ready = this.readyAbilities(G, V, myTurn);
    const playable = myTurn ? me.hand.filter((c) => this.h.canPlayCard(G, V, this.h.cards[c.id])).length : 0;
    if (ctx.gameover) items.push({ t: '对局结束', go: 'arena' });
    else if (!myTurn) items.push({ t: `${this.labels[+G.awaiting]} 行动中…`, go: 'arena' });
    else if (G.step === 'main1') items.push({ t: '主阶段：出牌 / 出售，然后进入掷骰', go: 'arena' });
    else if (G.step === 'offense') items.push(G.rolled ? { t: ready.length ? `可发动技能 ${ready.length} 个，选一个！` : `没有满足的技能 · 还剩 ${G.rollsLeft} 次掷骰`, go: ready.length ? 'board' : 'arena' } : { t: `该掷骰了！本回合 ${G.rollsLeft} 次`, go: 'arena' });
    else if (G.step === 'defense') items.push({ t: `${this.labels[+G.pending.attacker]}来袭【${G.pending.name}】→ 掷防御骰`, go: 'arena' });
    else if (G.step === 'main2') items.push({ t: '主阶段 2：出牌后结束回合', go: 'arena' });
    else if (G.step === 'discard') items.push({ t: `手牌超过 ${HAND_LIMIT} 张，出售多余卡牌`, go: 'hand' });
    if (playable) items.push({ t: `可打出卡牌 ${playable} 张`, go: 'hand' });
    const neg = Object.entries(me.statuses).filter(([id, n]) => n > 0 && STATUSES[id]?.negative);
    if (neg.length) items.push({ t: `你身上有 ${neg.map(([id, n]) => STATUSES[id].name + '×' + n).join('、')}`, go: 'sb' });
    G.log.slice(-3).reverse().forEach((l) => items.push({ t: l, go: 'log', log: true }));
    return { items, count: ready.length + playable };
  }

  readyAbilities(G, pid, myTurn) {
    if (!myTurn || G.step !== 'offense' || !G.rolled || G.diceOwner !== pid) return [];
    const p = G.players[pid];
    const hero = this.h.heroById[p.heroId];
    const vals = G.dice.map((d) => d.v);
    return hero.abilities.filter((a) => satisfies(abilityView(a, !!p.upgrades[a.id]).req, vals, hero));
  }

  renderMarquee(G, ctx, myTurn) {
    const { items, count } = this.todos(G, ctx, myTurn);
    const key = items.map((i) => i.t).join('|');
    if (key !== this.mqKey) {
      this.mqKey = key;
      const html = items.map((i) => `<button class="mq-item ${i.log ? 'log' : ''}" data-act="jump" data-go="${i.go}">${i.log ? '▸ ' : '★ '}${esc(i.t)}</button>`).join('');
      const track = this.$('mqt');
      track.innerHTML = html + html; // 两份首尾相接，无缝循环
      track.style.animationDuration = Math.max(14, key.length * 0.22) + 's';
    }
    const badge = this.$('badge');
    if (count !== this.lastBadge) {
      if (count > 0) {
        badge.hidden = false;
        badge.textContent = count;
        badge.classList.remove('bounce', 'tear');
        void badge.offsetWidth;
        badge.classList.add('bounce');
      } else if (this.lastBadge > 0) {
        badge.classList.remove('bounce');
        void badge.offsetWidth;
        badge.classList.add('tear'); // 清零：撕掉
        setTimeout(() => { if (this.lastBadge === 0) badge.hidden = true; }, 700);
      }
      this.lastBadge = count;
    }
  }

  jump(go) {
    if (go === 'log') { this.ui.showLog = true; return this.showLog(); }
    const el = go === 'sb' ? this.sb : this.root.querySelector(go === 'board' ? '.board' : go === 'hand' ? '.hand' : '#arena');
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }

  // ---------- 全流程提示：高亮当前阶段 ----------
  flowBar(G, ctx) {
    const FLOW = [
      ['upkeep', '维持', '结算灼烧 / 中毒'],
      ['income', '收入', '+1 CP，抽 1 张'],
      ['main1', '主阶段 1', '出牌 / 出售'],
      ['offense', '进攻掷骰', '最多掷 3 次，选技能'],
      ['defense', '防御', '对方掷防御骰'],
      ['main2', '主阶段 2', '出牌 / 出售'],
      ['discard', '弃牌', `手牌留 ${HAND_LIMIT} 张`],
    ];
    const order = FLOW.map((f) => f[0]);
    const cur = ctx.gameover ? 'none' : G.step;
    const ci = order.indexOf(cur);
    const actor = this.labels[+ctx.currentPlayer];
    return `<nav class="flow" aria-label="回合流程">
      <span class="flow-who">${esc(actor)}的回合</span>
      <ol>${FLOW.map(([id, name, tip], i) => {
        const state = i < ci ? 'done' : i === ci ? 'now' : 'todo';
        const who = id === 'defense' ? this.labels[+(G.pending ? G.pending.defender : ctx.currentPlayer === '0' ? '1' : '0')] : '';
        return `<li class="${state}" title="${esc(tip)}"><b>${i + 1}</b><span>${name}</span><small>${state === 'now' ? (who ? esc(who) + ' · ' : '') + esc(tip) : esc(tip)}</small></li>`;
      }).join('')}</ol>
    </nav>`;
  }

  // ---------- 骰子 / 控制 ----------
  die(d, i, G, rolling) {
    const hero = this.h.heroById[G.players[G.diceOwner].heroId];
    const symId = d.v ? hero.faces[d.v - 1] : '';
    const sym = d.v ? hero.symbols[symId] : null;
    const cls = ['die', d.locked ? 'locked' : '', rolling ? 'rolling' : '', this.ui.pickDie ? 'pickable' : ''].join(' ');
    return `<button class="${cls}" data-act="die" data-i="${i}" ${symId ? `data-sym="${symId}"` : ''} style="--r:${((i * 37) % 7) - 3}deg">
      ${sym ? `<span class="sym">${symHtml(sym)}</span><span class="num">${d.v}</span>` : '<span class="sym q">?</span>'}
      ${d.locked ? '<span class="lock">🔒</span>' : ''}
    </button>`;
  }

  controls(G, ctx, myTurn) {
    if (ctx.gameover) return `<button class="btn" data-act="quit">返回菜单</button>`;
    if (!myTurn) return `<div class="waiting">${this.labels[+G.awaiting]}${G.step === 'defense' ? '正在防御' : '思考中'}<span class="dots"></span></div>`;
    if (this.ui.pickDie) return `<button class="btn" data-act="cancel-pick">取消</button>`;
    switch (G.step) {
      case 'main1': return `<button class="btn primary" data-act="next">进入掷骰 ▶</button>`;
      case 'offense': {
        const sel = this.ui.selected ? this.abilityById(this.viewer, G, this.ui.selected) : null;
        return `
          <button class="btn ${G.rolled ? '' : 'primary'}" data-act="roll" ${G.rollsLeft <= 0 || (G.rolled && G.dice.every((d) => d.locked)) ? 'disabled' : ''}>🎲 掷骰${G.rolled ? '' : '（必须）'}</button>
          ${G.rolled ? `<button class="btn primary" data-act="confirm" ${sel ? '' : 'disabled'}>${sel ? '发动「' + esc(sel.name) + '」' : '选择技能'}</button>
          <button class="btn ghost" data-act="skip">放弃攻击</button>` : ''}`;
      }
      case 'defense': {
        const pa = G.pending;
        return `<div class="incoming">${this.labels[+pa.attacker]}发动【${esc(pa.name)}】：${pa.dmg ? pa.dmg + ' 伤害' : ''}${pa.udmg ? ' ' + pa.udmg + ' 不可防御' : ''}</div>
          <button class="btn primary" data-act="defense">🛡️ 掷防御骰</button>`;
      }
      case 'main2': return `<button class="btn primary" data-act="next">结束回合 ⏭</button>`;
      case 'discard': return `<div class="hint">手牌超过 ${HAND_LIMIT} 张，点卡牌出售</div>`;
      default: return '';
    }
  }

  // ---------- 1. 技能板（贴纸，可拖拽） ----------
  abilityById(pid, G, id) {
    const p = G.players[pid];
    const a = this.h.heroById[p.heroId].abilities.find((x) => x.id === id);
    return a ? abilityView(a, !!p.upgrades[id]) : null;
  }

  reqChips(req, hero) {
    if (req.type === 'symbols') {
      return Object.entries(req.need)
        .flatMap(([sym, n]) => Array(n).fill(`<span class="chip" data-sym="${sym}">${symHtml(hero.symbols[sym], sym)}</span>`)).join('');
    }
    if (req.type === 'straight') return `<span class="chip-label">${req.len >= 5 ? '大顺' : '小顺'} · ${req.len} 连</span>`;
    if (req.type === 'kind') return `<span class="chip-label">${req.n} 个同点</span>`;
    return '';
  }

  layoutKey(heroId) { return `layout:${heroId}`; }

  orderedItems(hero) {
    const ids = [...hero.abilities.map((a) => a.id), '__def'];
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(this.layoutKey(hero.id)) || '[]'); } catch { /* 忽略 */ }
    return [...saved.filter((id) => ids.includes(id)), ...ids.filter((id) => !saved.includes(id))];
  }

  abilityTiles(pid, G, interactive) {
    const p = G.players[pid];
    const hero = this.h.heroById[p.heroId];
    const vals = G.dice.map((d) => d.v);
    const canCheck = interactive && G.step === 'offense' && G.diceOwner === pid && G.rolled;
    const cur = this.drawerSel && this.drawerSel.pid === pid ? this.drawerSel.id : null;
    return this.orderedItems(hero).map((id) => {
      if (id === '__def') {
        const d = hero.defense;
        const syms = Object.keys(d.perSymbol).join(' ');
        return `<div class="tile ability defense h2 ${d.art ? 'has-art' : ''} ${cur === id ? 'current' : ''}" data-act="ability" data-id="__def" data-pid="${pid}" data-syms="${syms}">
          ${d.art ? `<span class="ab-art" style="${artBg(d.art)}"></span>` : ''}
          <div class="ab-name">🛡️ ${esc(d.name)}</div>
          <div class="ab-req"><span class="chip-label">防御骰 ×${d.dice}</span></div>
          <div class="ab-eff">${Object.entries(d.perSymbol).map(([sym, r]) => `<div><span class="chip sm" data-sym="${sym}">${symHtml(hero.symbols[sym], sym)}</span> ${[r.block && '减伤 ' + r.block, r.reflect && '反伤 ' + r.reflect, r.heal && '回复 ' + r.heal, r.cp && '+' + r.cp + ' CP'].filter(Boolean).join('、')}</div>`).join('')}</div>
        </div>`;
      }
      const a = abilityView(hero.abilities.find((x) => x.id === id), !!p.upgrades[id]);
      const ready = canCheck && satisfies(a.req, vals, hero);
      const effText = describeEffects(a.effects, hero);
      const size = a.ultimate ? 'w2' : effText.length > 15 ? 'w2' : '';
      const syms = a.req.type === 'symbols' ? Object.keys(a.req.need).join(' ') : '';
      return `<div class="tile ability ${size} ${ready ? 'ready' : ''} ${this.ui.selected === a.id ? 'sel' : ''} ${a.ultimate ? 'ult' : ''} ${a.art ? 'has-art' : ''} ${cur === id ? 'current' : ''}" data-act="ability" data-id="${a.id}" data-pid="${pid}" data-syms="${syms}" role="button" tabindex="0">
        ${a.ultimate ? '<span class="ult-tag">终极</span>' : ''}
        ${a.art ? `<span class="ab-art" style="${artBg(a.art)}"></span>` : ''}
        <div class="ab-name">${esc(a.name)}${a.level > 1 ? ' <i>★</i>' : ''}</div>
        <div class="ab-req">${this.reqChips(a.req, hero)}</div>
        <div class="ab-eff">${esc(effText)}</div>
      </div>`;
    }).join('');
  }

  abilityBoard(pid, G, myTurn) {
    const hero = this.h.heroById[G.players[pid].heroId];
    return `<section class="board">
      <div class="board-head"><b>技能板</b><small>拖动贴纸可重新排列 · 点击查看详情</small><button class="mini help-btn" data-act="help" title="英雄面板、骰面与卡牌说明">说明</button><button class="mini" data-act="reset-layout">复位</button></div>
      <div class="hl-bar"><span>荧光笔</span>${Object.entries(hero.symbols).map(([id, sy]) =>
        `<button class="hl-pick ${this.hlPin === id ? 'pinned' : ''}" data-act="hl-pin" data-sym="${id}" aria-pressed="${this.hlPin === id}">${symHtml(sy, id)}<small>${esc(sy.name || id)}</small></button>`).join('')}<small class="hl-tip">点符号锁定高亮 · 长按骰子临时查看</small></div>
      <div class="board-grid drag" data-hero="${hero.id}">${this.abilityTiles(pid, G, myTurn)}</div>
    </section>`;
  }

  bindDrag() {
    const startDrag = (pr) => {
      const tile = pr.tile;
      const grid = tile.parentElement;
      const r = tile.getBoundingClientRect();
      const ph = document.createElement('div');
      ph.className = tile.className.replace(/\b(ready|sel|current)\b/g, '') + ' placeholder';
      ph.style.height = r.height + 'px';
      grid.insertBefore(ph, tile);
      tile.classList.add('dragging');
      Object.assign(tile.style, { width: r.width + 'px', height: r.height + 'px', left: r.left + 'px', top: r.top + 'px' });
      this.drag = { tile, ph, grid, ox: pr.x - r.left, oy: pr.y - r.top };
      this.suppressClick = true;
      document.body.classList.add('is-dragging');
    };

    const flipMove = (grid, mutate) => {
      const kids = [...grid.children].filter((k) => !k.classList.contains('dragging'));
      const before = new Map(kids.map((k) => [k, k.getBoundingClientRect()]));
      mutate();
      kids.forEach((k) => {
        const a = before.get(k);
        const b = k.getBoundingClientRect();
        const dx = a.left - b.left;
        const dy = a.top - b.top;
        if (!dx && !dy) return;
        k.style.transition = 'none';
        k.style.transform = `translate(${dx}px, ${dy}px)`;
        requestAnimationFrame(() => { k.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)'; k.style.transform = ''; });
      });
    };

    this.body.addEventListener('pointerdown', (e) => {
      const tile = e.target.closest('.board-grid.drag > .tile');
      if (!tile || e.button > 0) return;
      this.press = { tile, x: e.clientX, y: e.clientY, type: e.pointerType };
      if (e.pointerType !== 'mouse') {
        // 触屏：长按 350ms 才开始拖拽，避免和滚动冲突
        this.press.timer = setTimeout(() => { if (this.press && !this.drag) { startDrag(this.press); navigator.vibrate?.(15); } }, 350);
      }
    });

    this.onPMove = (e) => {
      if (this.press && !this.drag) {
        const moved = Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y);
        if (moved > 8) {
          if (this.press.type === 'mouse') startDrag(this.press);
          else { clearTimeout(this.press.timer); this.press = null; }
        }
      }
      if (!this.drag) return;
      e.preventDefault();
      const { tile, ph, grid, ox, oy } = this.drag;
      tile.style.left = e.clientX - ox + 'px';
      tile.style.top = e.clientY - oy + 'px';
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.tile');
      if (over && over !== ph && over.parentElement === grid) {
        const kids = [...grid.children];
        const after = kids.indexOf(ph) < kids.indexOf(over);
        flipMove(grid, () => grid.insertBefore(ph, after ? over.nextSibling : over));
      }
    };

    this.onPUp = () => {
      if (this.press) { clearTimeout(this.press.timer); this.press = null; }
      if (!this.drag) return;
      const { tile, ph, grid } = this.drag;
      const r = ph.getBoundingClientRect();
      tile.classList.add('dropping');
      Object.assign(tile.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      setTimeout(() => {
        grid.replaceChild(tile, ph);
        tile.classList.remove('dragging', 'dropping');
        tile.removeAttribute('style');
        tile.classList.add('snap');
        setTimeout(() => tile.classList.remove('snap'), 260);
        localStorage.setItem(this.layoutKey(grid.dataset.hero), JSON.stringify([...grid.children].map((k) => k.dataset.id)));
        this.drag = null;
        document.body.classList.remove('is-dragging');
        setTimeout(() => { this.suppressClick = false; }, 0);
        if (this.pendingState) { const s = this.pendingState; this.pendingState = null; this.render(s); }
      }, 170);
    };
    window.addEventListener('pointermove', this.onPMove, { passive: false });
    window.addEventListener('pointerup', this.onPUp);
    window.addEventListener('pointercancel', this.onPUp);
    // 触屏拖拽时阻止页面滚动
    window.addEventListener('touchmove', (e) => { if (this.drag) e.preventDefault(); }, { passive: false });
  }

  // ---------- 2. 荧光笔联动 ----------
  bindHighlighter() {
    const refline = this.$('refline');
    const reset = () => {
      this.hlSym = null;
      this.root.classList.remove('hl-on');
      this.root.querySelectorAll('.hl, .dim').forEach((x) => x.classList.remove('hl', 'dim'));
      refline.classList.remove('on');
    };
    const apply = (sym, anchor) => {
      if (anchor) {
        const r = anchor.getBoundingClientRect();
        refline.style.left = Math.round(r.left + r.width / 2) + 'px';
        refline.classList.add('on');
      }
      if (sym === this.hlSym) return;
      this.hlSym = sym;
      this.root.classList.add('hl-on');
      this.root.querySelectorAll('[data-sym]').forEach((x) => {
        x.classList.toggle('hl', x.dataset.sym === sym);
        x.classList.toggle('dim', x.classList.contains('die') && x.dataset.sym !== sym);
      });
      this.root.querySelectorAll('.tile[data-syms]').forEach((t) => {
        const on = t.dataset.syms.split(' ').includes(sym);
        t.classList.toggle('hl', on);
        t.classList.toggle('dim', !on);
      });
    };
    // 松开 / 移出：有锁定的符号就回到锁定状态，否则清除
    const restore = () => {
      if (!this.hlPin) return reset();
      const btn = this.root.querySelector(`.hl-pick[data-sym="${this.hlPin}"]`);
      if (this.hlSym !== this.hlPin) { reset(); }
      apply(this.hlPin, btn);
    };
    // 鼠标：悬停
    this.root.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse' || this.drag) return;
      const el = e.target.closest('[data-sym]');
      if (!el) return restore();
      if (el.dataset.sym !== this.hlSym) reset();
      apply(el.dataset.sym, el);
    });
    this.root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') restore(); });
    // 触屏：长按骰子 / 符号临时高亮（技能贴纸里的符号留给拖拽长按）
    let press = null;
    const endPress = () => {
      if (!press) return;
      clearTimeout(press.timer);
      if (press.on) { this.suppressClick = true; setTimeout(() => { this.suppressClick = false; }, 400); restore(); }
      press = null;
    };
    this.root.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      const el = e.target.closest('[data-sym]');
      if (!el || el.closest('.tile') || el.classList.contains('hl-pick')) return;
      press = { x: e.clientX, y: e.clientY, on: false };
      press.timer = setTimeout(() => {
        press.on = true;
        reset();
        apply(el.dataset.sym, el);
        navigator.vibrate?.(12);
      }, 280);
    });
    this.root.addEventListener('pointermove', (e) => {
      if (press && !press.on && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) endPress();
    });
    ['pointerup', 'pointercancel'].forEach((t) => window.addEventListener(t, endPress));
    this.root.addEventListener('contextmenu', (e) => { if (e.target.closest('.die[data-sym]')) e.preventDefault(); });
    this.togglePin = (sym) => {
      this.hlPin = this.hlPin === sym ? null : sym;
      this.root.querySelectorAll('.hl-pick').forEach((b) => {
        b.classList.toggle('pinned', b.dataset.sym === this.hlPin);
        b.setAttribute('aria-pressed', String(b.dataset.sym === this.hlPin));
      });
      reset();
      restore();
    };
    // 重新渲染后把锁定的高亮补回去
    this.reapplyHighlight = () => { this.hlSym = null; restore(); };
    this.clearHighlight = reset;
  }

  // ---------- 4. 色块抽屉 ----------
  openDrawer(pid, id) {
    this.drawerSel = { pid, id };
    this.renderDrawer();
    const d = this.$('drawer');
    d.classList.add('open');
    d.setAttribute('aria-hidden', 'false');
    this.root.classList.add('drawer-open');
    this.markCurrent();
  }

  closeDrawer() {
    if (!this.drawerSel) return;
    this.drawerSel = null;
    const d = this.$('drawer');
    d.classList.remove('open');
    d.setAttribute('aria-hidden', 'true');
    this.root.classList.remove('drawer-open');
    this.markCurrent();
  }

  markCurrent() {
    this.root.querySelectorAll('.tile.current').forEach((t) => t.classList.remove('current'));
    if (!this.drawerSel) return;
    const t = this.body.querySelector(`.tile[data-id="${this.drawerSel.id}"][data-pid="${this.drawerSel.pid}"]`);
    if (t) { t.classList.add('current'); t.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  }

  moveDrawer(delta) {
    if (!this.drawerSel) return;
    const ids = [...this.body.querySelectorAll('.board-grid > .tile')].map((t) => t.dataset.id);
    const i = ids.indexOf(this.drawerSel.id);
    if (i < 0) return;
    this.drawerSel.id = ids[(i + delta + ids.length) % ids.length];
    this.renderDrawer(); // 只刷新面板
    this.markCurrent();
  }

  renderDrawer() {
    const { G, ctx } = this.state;
    const { pid, id } = this.drawerSel;
    const p = G.players[pid];
    const hero = this.h.heroById[p.heroId];
    let html;
    let tone = 'blue';
    if (id === '__def') {
      const d = hero.defense;
      tone = 'mint';
      html = `${d.art ? `<div class="dw-art" style="${artBg(d.art)}"></div>` : ''}<p class="dw-kicker">防御能力</p><h2>${esc(d.name)}</h2>
        <p class="dw-req"><span class="chip-label">防御骰 ×${d.dice}</span></p>
        <p>${defenseHtml(d, hero)}</p>
        <p class="dw-note">被非终极技能攻击时，由防守方掷骰结算。</p>`;
    } else {
      const raw = hero.abilities.find((x) => x.id === id);
      const a = abilityView(raw, !!p.upgrades[id]);
      const myTurn = G.awaiting === this.viewer && !ctx.gameover;
      const ready = pid === this.viewer && this.readyAbilities(G, pid, myTurn).some((x) => x.id === id);
      tone = a.ultimate ? 'black' : ready ? 'yellow' : 'blue';
      html = `${a.art ? `<div class="dw-art" style="${artBg(a.art)}"></div>` : ''}<p class="dw-kicker">${a.ultimate ? '终极技能 · 不可防御' : '进攻技能'}${a.level > 1 ? ' · 已升级 ★' : ''}</p>
        <h2>${esc(a.name)}</h2>
        <div class="dw-req">${this.reqChips(a.req, hero)}</div>
        <p class="dw-eff">${esc(describeEffects(a.effects, hero))}</p>
        ${a.level === 1 && raw.upgrade ? `<p class="dw-note">可升级为「${esc(raw.upgrade.name)}」：${esc(describeEffects(raw.upgrade.effects, hero))}</p>` : ''}
        <p class="dw-state">${ready ? '✅ 当前骰面已满足' : pid === this.viewer ? '— 当前未满足' : '对手的技能'}</p>
        ${ready ? `<button class="btn primary" data-act="drawer-pick" data-id="${id}">选择此技能</button>` : ''}`;
    }
    const d = this.$('drawer');
    d.className = `drawer open tone-${tone}`;
    d.innerHTML = `
      <div class="dw-bar">
        <button class="mini" data-act="drawer-prev" title="上一个（↑）">▲</button>
        <button class="mini" data-act="drawer-next" title="下一个（↓）">▼</button>
        <span class="dw-who">${this.labels[+pid]} · ${esc(hero.name)}</span>
        <button class="mini" data-act="drawer-close" title="关闭（Esc）">✕</button>
      </div>
      <div class="dw-body">${html}</div>`;
  }

  handleKey(e) {
    if (!this.drawerSel || this.modalKind) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); this.moveDrawer(1); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); this.moveDrawer(-1); }
    else if (e.key === 'Escape') this.closeDrawer();
  }

  // ---------- 6. 盖章 ----------
  detectStamps(G, ctx) {
    const seq = G.logSeq || 0;
    if (this.lastLogSeq === null) { this.lastLogSeq = seq; return; }
    const fresh = G.log.slice(-Math.min(G.log.length, seq - this.lastLogSeq));
    this.lastLogSeq = seq;
    if (seq === 0) return;
    let stamp = null;
    for (const line of fresh) {
      let m;
      if ((m = line.match(/发动防御【(.+?)】：(.+)/))) stamp = { big: /减伤/.test(m[2]) ? '格挡' : '防御', small: `${m[1]} · ${m[2]}`, cls: 'blue' };
      else if (/成功闪避/.test(line)) stamp = { big: '闪避', small: '攻击落空', cls: 'blue' };
      else if ((m = line.match(/发动【(.+?)】/))) stamp = { big: /终极/.test(line) ? '终极' : '发动', small: m[1], cls: 'red' };
      else if (/放弃攻击/.test(line)) stamp = { big: '放弃', small: '本回合不攻击', cls: 'gray' };
    }
    if (ctx.gameover && !this.goStamped) {
      this.goStamped = true;
      const go = ctx.gameover;
      const win = !go.draw && (this.hotseat || go.winner === '0');
      stamp = { big: go.draw ? '平局' : this.hotseat ? '获胜' : win ? '胜利' : '败北', small: go.draw ? '' : this.hotseat ? this.labels[+go.winner] : '', cls: go.draw ? 'gray' : win ? 'red' : 'black' };
    }
    if (stamp) this.stamp(stamp);
  }

  async stamp({ big, small, cls }) {
    this.status = { text: `${big}${small ? ' · ' + small : ''}`, cls, until: Date.now() + 2600 };
    const layer = this.$('stamps');
    const el = document.createElement('div');
    el.className = `stamp c-${cls}`;
    el.style.setProperty('--rot', `${-14 + Math.round(Math.random() * 10)}deg`);
    el.innerHTML = `<div class="stamp-ink"><b>${esc(big)}</b>${small ? `<small>${esc(small)}</small>` : ''}</div>`;
    layer.appendChild(el);
    const tag = this.root.querySelector('#phaseTag');
    await sleep(300); // 落地瞬间
    document.body.classList.remove('quake');
    void document.body.offsetWidth;
    document.body.classList.add('quake');
    if (tag) { tag.textContent = this.status.text; tag.className = `phase-tag stamped ${cls}`; }
    await sleep(1500);
    el.classList.add('fade');
    await sleep(500);
    el.remove();
    document.body.classList.remove('quake');
  }

  // ---------- 手牌 ----------
  handView(p, G, myTurn) {
    const hero = this.h.heroById[p.heroId];
    return `<section class="hand">
      ${p.hand.map((c, k) => {
        const card = this.h.cards[c.id];
        const playable = myTurn && this.h.canPlayCard(G, this.viewer, card);
        return `<button class="card ${playable ? 'playable' : ''} t-${card.timing}" data-act="card" data-uid="${c.uid}" style="--r:${((k * 53) % 5) - 2}deg">
          <span class="cost">${card.cost}</span>
          ${cardArtHtml(card)}
          <b>${esc(card.name)}</b>
          <small class="timing">${TIMING_LABEL[card.timing]}</small>
          <span class="cdesc">${esc(describeCard(card, hero))}</span>
        </button>`;
      }).join('')}
      <div class="deck"><div class="deck-back" ${hero.cardBack ? `style="${artBg(hero.cardBack)}"` : ''}></div><small>牌库 ${p.deck.length}<br>弃牌 ${p.discard.length}</small></div>
    </section>`;
  }

  fxView(G) {
    const fresh = G.fx.filter((f) => f.seq > this.lastFx);
    if (fresh.length) this.lastFx = Math.max(...fresh.map((f) => f.seq));
    return fresh.map((f, k) => `<div class="fx ${f.kind} ${f.pid === this.viewer ? 'at-me' : 'at-foe'}" style="animation-delay:${k * 120}ms">${f.kind === 'dmg' ? '-' : '+'}${f.n}</div>`).join('');
  }

  // ================= 交互 =================
  onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b || !this.state) return;
    if (this.suppressClick) { this.suppressClick = false; return; }
    const act = b.dataset.act;
    if (act === 'handoff') { this.viewer = b.dataset.pid; return this.render(this.state); }
    const { G } = this.state;
    switch (act) {
      case 'next': return this.dispatch('next');
      case 'roll': return this.dispatch('roll');
      case 'defense': return this.dispatch('defenseRoll');
      case 'skip': return this.dispatch('selectAbility', null);
      case 'confirm': if (this.ui.selected) { this.closeDrawer(); this.dispatch('selectAbility', this.ui.selected); } return;
      case 'quit': return this.onQuit();
      case 'jump': return this.jump(b.dataset.go);
      case 'help': return this.showHelp(this.viewer, 'hero');
      case 'hl-pin': return this.togglePin(b.dataset.sym);
      case 'reset-layout': {
        const hero = this.h.heroById[G.players[this.viewer].heroId];
        localStorage.removeItem(this.layoutKey(hero.id));
        return this.render(this.state);
      }
      case 'drawer-prev': return this.moveDrawer(-1);
      case 'drawer-next': return this.moveDrawer(1);
      case 'drawer-close': return this.closeDrawer();
      case 'drawer-pick': this.ui.selected = b.dataset.id; return this.render(this.state);
      case 'cancel-pick': this.ui.pickDie = null; return this.render(this.state);
      case 'die': {
        const i = +b.dataset.i;
        if (this.ui.pickDie) {
          const { uid, card } = this.ui.pickDie;
          this.ui.pickDie = null;
          if (card.effects.some((x) => x.setDie)) return this.showValuePicker(uid, i);
          return this.dispatch('playCard', uid, { die: i });
        }
        if (G.step === 'offense' && G.awaiting === this.viewer && G.rolled) this.dispatch('toggleDie', i);
        return;
      }
      case 'ability': {
        if (b.classList.contains('ready')) {
          this.ui.selected = this.ui.selected === b.dataset.id ? null : b.dataset.id;
          if (this.drawerSel) this.drawerSel.id = b.dataset.id;
          return this.render(this.state);
        }
        return this.openDrawer(b.dataset.pid, b.dataset.id);
      }
      case 'card': return this.showCard(b.dataset.uid);
      case 'hero': return this.showHero(b.dataset.pid);
      case 'status': {
        const s = STATUSES[b.dataset.id];
        return this.modal(`<h3>${stHtml(b.dataset.id)} ${s.name}</h3><p>${s.desc}</p>`, [['关闭', 'close']]);
      }
    }
  }

  onModalClick(e) {
    if (e.target.classList.contains('modal-bg')) { this.ui.showLog = false; return this.closeModal(); }
    const tile = e.target.closest('.tile[data-act="ability"]');
    if (tile) { this.closeModal(); return this.openDrawer(tile.dataset.pid, tile.dataset.id); }
    const b = e.target.closest('[data-m]');
    if (!b) return;
    const [kind, arg, arg2] = b.dataset.m.split(':');
    if (kind === 'close') { this.ui.showLog = false; return this.closeModal(); }
    if (kind === 'quit') { this.closeModal(); return this.onQuit(); }
    if (kind === 'sell') { this.closeModal(); return this.dispatch('sellCard', arg); }
    if (kind === 'play') {
      this.closeModal();
      const c = this.state.G.players[this.viewer].hand.find((x) => x.uid === arg);
      const card = this.h.cards[c.id];
      if (card.effects.some((x) => x.rerollDie || x.setDie)) {
        this.ui.pickDie = { uid: arg, card };
        return this.render(this.state);
      }
      return this.dispatch('playCard', arg);
    }
    if (kind === 'help') return this.showHelp(arg, arg2);
    if (kind === 'val') { this.closeModal(); return this.dispatch('playCard', arg, { die: +arg2, value: +b.dataset.v }); }
  }

  // ================= 弹窗 =================
  modal(html, buttons = [], kind = 'generic') {
    this.modalKind = kind;
    this.root.classList.add('modal-open');
    this.modalRoot.innerHTML = `<div class="modal-bg"><div class="modal">${html}
      <div class="modal-btns">${buttons.map(([t, m, cls = '', dis = false]) => `<button class="btn ${cls}" data-m="${m}" ${dis ? 'disabled' : ''}>${t}</button>`).join('')}</div>
    </div></div>`;
  }

  closeModal() { if (this.modalKind === 'gameover') this.goDismissed = true; this.modalRoot.innerHTML = ''; this.modalKind = null; this.root.classList.remove('modal-open'); }

  showCard(uid) {
    const { G, ctx } = this.state;
    const p = G.players[this.viewer];
    const c = p.hand.find((x) => x.uid === uid);
    if (!c) return;
    const card = this.h.cards[c.id];
    const hero = this.h.heroById[p.heroId];
    const myTurn = G.awaiting === this.viewer && !ctx.gameover;
    const canPlay = myTurn && this.h.canPlayCard(G, this.viewer, card);
    const canSell = myTurn && ['main1', 'main2', 'discard'].includes(G.step);
    let why = '';
    if (!canPlay && myTurn) {
      if (p.statuses.seal) why = '被封咒，不能出牌';
      else if (Math.max(0, card.cost - (p.statuses.clarity ? 1 : 0)) > p.cp) why = 'CP 不足';
      else if (card.timing === 'main') why = '只能在主阶段使用';
      else if (card.timing === 'roll') why = '只能在自己掷骰后使用';
      else why = '当前无法使用';
    }
    this.modal(`
      <div class="card big t-${card.timing}"><span class="cost">${card.cost}</span>${cardArtHtml(card)}<b>${esc(card.name)}</b>
      <small class="timing">${TIMING_LABEL[card.timing]}</small><span class="cdesc">${esc(describeCard(card, hero))}</span></div>
      ${why ? `<p class="why">${why}</p>` : ''}`,
    [['打出', `play:${uid}`, 'primary', !canPlay], ['出售 +1CP', `sell:${uid}`, '', !canSell], ['取消', 'close', 'ghost']]);
  }

  showValuePicker(uid, dieIdx) {
    const hero = this.h.heroById[this.state.G.players[this.viewer].heroId];
    this.modal(`<h3>改为哪个点数？</h3><div class="vals">${[1, 2, 3, 4, 5, 6].map((v) =>
      `<button class="die" data-m="val:${uid}:${dieIdx}" data-v="${v}"><span class="sym">${symHtml(hero.symbols[hero.faces[v - 1]])}</span><span class="num">${v}</span></button>`).join('')}</div>`,
    [['取消', 'close', 'ghost']]);
  }

  showHero(pid) {
    const { G } = this.state;
    const hero = this.h.heroById[G.players[pid].heroId];
    const faces = hero.faces.map((s, i) => `<span class="face">${i + 1} = ${symHtml(hero.symbols[s], s)}</span>`).join('');
    this.modal(`${hero.art ? `<div class="hero-banner" style="${artBg(hero.art)}"></div>` : ''}<h3>${esc(hero.name)}</h3>
      ${hero.title ? `<p class="hero-title">“${esc(hero.title)}”</p>` : ''}
      <div class="faces">${faces}</div>
      <p><b>防御：${esc(hero.defense.name)}</b> — ${defenseHtml(hero.defense, hero)}</p>
      <div class="board-grid in-modal">${this.abilityTiles(pid, G, false)}</div>`,
    [['关闭', 'close'], ['退出对局', 'quit', 'ghost']]);
  }

  // 说明：英雄面板 / 骰面 / 卡牌列表 / 状态
  showHelp(pid = this.viewer, tab = 'hero') {
    const { G } = this.state;
    const hero = this.h.heroById[G.players[pid].heroId];
    const other = pid === '0' ? '1' : '0';
    const tabs = [['hero', '英雄面板'], ['dice', '骰面'], ['cards', '卡牌列表'], ['status', '状态']];
    let body = '';
    if (tab === 'hero') {
      body = `${hero.art ? `<div class="help-banner" style="${artBg(hero.art)}"></div>` : ''}
        <h3>${esc(hero.name)} <small class="help-hp">生命 ${hero.hp || 50}</small></h3>
        ${hero.title ? `<p class="hero-title">“${esc(hero.title)}”</p>` : ''}
        <p><b>防御：${esc(hero.defense.name)}</b>（掷 ${hero.defense.dice} 颗）— ${defenseHtml(hero.defense, hero)}</p>
        <div class="board-grid in-modal">${this.abilityTiles(pid, G, false)}</div>`;
    } else if (tab === 'dice') {
      const count = {};
      hero.faces.forEach((f) => { count[f] = (count[f] || 0) + 1; });
      body = `<p class="help-lead">每颗骰子 6 个面，点数 1–6 对应以下符号。顺子技能看点数，其他技能看符号。</p>
        <div class="help-faces">${hero.faces.map((f, i) => `<div class="help-face"><span class="die"><span class="sym">${symHtml(hero.symbols[f], f)}</span><span class="num">${i + 1}</span></span><b>${esc(hero.symbols[f]?.name || f)}</b></div>`).join('')}</div>
        <ul class="help-list">${Object.entries(count).map(([f, n]) => `<li>${symHtml(hero.symbols[f], f)} <b>${esc(hero.symbols[f]?.name || f)}</b>：${n} 面，每颗骰子 ${Math.round((n / 6) * 100)}% 概率</li>`).join('')}</ul>`;
    } else if (tab === 'cards') {
      const list = [...(hero.cards || []).map((c) => ({ ...c, mine: true })), ...GENERIC_CARDS];
      const total = list.reduce((n, c) => n + (c.count || 1), 0);
      body = `<p class="help-lead">牌库共 ${total} 张：英雄专属 ${(hero.cards || []).reduce((n, c) => n + (c.count || 1), 0)} 张 + 通用卡。</p>
        <div class="help-cards">${list.map((c) => `<div class="card ref t-${c.timing}">
          <span class="cost">${c.cost}</span><span class="cnt">×${c.count || 1}</span>
          ${cardArtHtml(c)}<b>${esc(c.name)}</b>
          <small class="timing">${TIMING_LABEL[c.timing]}${c.mine ? ' · 专属' : ''}</small>
          <span class="cdesc">${esc(describeCard(c, hero))}</span></div>`).join('')}</div>
        <p class="help-lead">卡牌时机：主阶段 = 主阶段 1/2 使用；掷骰阶段 = 自己进攻掷骰后使用；即时 = 轮到你操作时随时使用。出售任意手牌 +1 CP。</p>`;
    } else {
      body = `<ul class="help-status">${Object.entries(STATUSES).map(([id, st]) => `<li><span class="status ${st.negative ? 'neg' : 'pos'}">${stHtml(id)}</span><div><b>${esc(st.name)}</b> <small>${st.negative ? '负面' : '正面'} · 上限 ${st.max}</small><p>${esc(st.desc)}</p></div></li>`).join('')}</ul>`;
    }
    this.modal(`<div class="help-head">
        <div class="seg help-tabs">${tabs.map(([k, t]) => `<button class="${k === tab ? 'on' : ''}" data-m="help:${pid}:${k}">${t}</button>`).join('')}</div>
        <button class="mini" data-m="help:${other}:${tab}">看${this.labels[+other]}</button>
      </div>
      <p class="help-who">${this.labels[+pid]} · ${esc(hero.name)}</p>
      <div class="help-body">${body}</div>`, [['关闭', 'close']], 'help');
  }

  showLog() {
    const { G } = this.state;
    this.modal(`<h3>战斗日志</h3><div class="log">${G.log.map((l) => `<div>${esc(l)}</div>`).join('')}</div>`,
      [['关闭', 'close']], 'log');
    // 先发生的在上、后发生的在下：打开时滚到底部，直接看到最新记录
    const box = this.modalRoot.querySelector('.log');
    if (box) box.scrollTop = box.scrollHeight;
  }

  showGameOver(go) {
    if (this.modalKind === 'gameover' || this.goDismissed) return;
    const t = go.draw ? '平局！' : this.hotseat ? `🏆 ${this.labels[+go.winner]} 获胜！` : go.winner === '0' ? '🏆 胜利！' : '💀 败北';
    this.modal(`<h2 class="go">${t}</h2>`, [['再来一局', 'quit', 'primary'], ['查看棋盘', 'close', 'ghost']], 'gameover');
  }
}
