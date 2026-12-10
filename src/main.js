import './style.css';
import { Client } from 'boardgame.io/client';
import { Local } from 'boardgame.io/multiplayer';
import { makeGame } from './game/game.js';
import { getHeroes } from './game/data/heroes/index.js';
import { createAI } from './ai.js';
import { GameView } from './ui.js';

const app = document.getElementById('app');
let session = null;

function stopSession() {
  if (!session) return;
  clearTimeout(session.aiTimer);
  session.view?.destroy();
  session.human.stop();
  session.ai.stop();
  session = null;
}

function showSetup() {
  stopSession();
  const heroes = getHeroes();
  if (heroes.length === 0) {
    app.innerHTML = `
      <div class="setup">
        <h1 class="logo">骰战对决</h1>
        <p class="sub">单机 1v1 · 骰子卡牌对战</p>
        <div class="empty">
          <h3>尚未添加英雄</h3>
          <p>在 <code>src/game/data/heroes/</code> 中参照 <code>_template.js</code> 编写英雄，并在 <code>index.js</code> 注册。</p>
          <p>想先试玩引擎？用示例模板英雄：</p>
          <a class="btn primary" href="?demo=1">进入演示模式</a>
        </div>
      </div>`;
    return;
  }
  const pick = { mode: localStorage.getItem('mode') || 'ai', me: heroes[0].id, foe: 'random', first: 'random' };
  const hs = () => pick.mode === 'hotseat';
  const render = () => {
    app.innerHTML = `
      <div class="setup">
        <h1 class="logo">骰战对决</h1>
        <p class="sub">单机 1v1 · 骰子卡牌对战</p>
        <h3>模式</h3>
        <div class="seg">
          ${[['ai', '人机对战'], ['hotseat', '双人同屏']].map(([k, t]) =>
            `<button class="${pick.mode === k ? 'on' : ''}" data-mode="${k}">${t}</button>`).join('')}
        </div>
        <h3>${hs() ? '玩家1 英雄' : '选择你的英雄'}</h3>
        <div class="hero-grid">${heroes.map((h) => `
          <button class="hero-pick ${pick.me === h.id ? 'on' : ''}" data-me="${h.id}" style="--hc:${h.color || '#888'}">
            ${h.portrait ? `<img class="hp-img" src="${h.portrait}" alt="">` : ''}<b>${h.name}</b><small>生命 ${h.hp || 50}</small>
          </button>`).join('')}</div>
        <h3>${hs() ? '玩家2 英雄' : '对手英雄'}</h3>
        <div class="hero-grid">
          <button class="hero-pick ${pick.foe === 'random' ? 'on' : ''}" data-foe="random"><b>随机</b></button>
          ${heroes.map((h) => `
          <button class="hero-pick ${pick.foe === h.id ? 'on' : ''}" data-foe="${h.id}" style="--hc:${h.color || '#888'}"><b>${h.name}</b></button>`).join('')}
        </div>
        <h3>先手</h3>
        <div class="seg">
          ${[['random', '随机'], ['me', hs() ? '玩家1 先' : '我先'], ['foe', hs() ? '玩家2 先' : '对手先']].map(([k, t]) =>
            `<button class="${pick.first === k ? 'on' : ''}" data-first="${k}">${t}</button>`).join('')}
        </div>
        <button class="btn primary big" id="start">开始对战</button>
      </div>`;
  };
  render();
  app.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.mode) { pick.mode = b.dataset.mode; localStorage.setItem('mode', pick.mode); }
    else if (b.dataset.me) pick.me = b.dataset.me;
    else if (b.dataset.foe) pick.foe = b.dataset.foe;
    else if (b.dataset.first) pick.first = b.dataset.first;
    else if (b.id === 'start') {
      const foe = pick.foe === 'random' ? heroes[Math.floor(Math.random() * heroes.length)].id : pick.foe;
      const first = pick.first === 'random' ? Math.floor(Math.random() * 2) : pick.first === 'me' ? 0 : 1;
      app.onclick = null;
      startGame(heroes, [pick.me, foe], first, pick.mode);
      return;
    } else return;
    render();
  };
}

function startGame(heroes, picks, first, mode = 'ai') {
  const hotseat = mode === 'hotseat';
  const labels = hotseat ? ['玩家1', '玩家2'] : ['你', '对手'];
  const game = makeGame({ heroes, picks, first, labels });
  const multiplayer = Local();
  const matchID = `m${Date.now()}`;
  const human = Client({ game, numPlayers: 2, multiplayer, matchID, playerID: '0', debug: false });
  const ai = Client({ game, numPlayers: 2, multiplayer, matchID, playerID: '1', debug: false });
  const clients = { '0': human, '1': ai };
  // 双人同屏：招式由当前视角对应的客户端发出；人机：始终是玩家 0
  const dispatch = (move, ...args) => clients[hotseat ? view.viewer : '0'].moves[move](...args);
  const view = new GameView(app, game.helpers, dispatch, showSetup, { mode, labels });
  session = { human, ai, view, aiTimer: null, lastStateID: -1 };

  human.subscribe((state) => state && view.render(state));
  if (hotseat) {
    human.start();
    ai.start();
    return;
  }
  const decide = createAI(game.helpers);
  ai.subscribe((state) => {
    if (!state || !session) return;
    // 同一状态可能收到多次通知：只为每个 stateID 安排一次决策
    if (state._stateID === session.lastStateID) return;
    session.lastStateID = state._stateID;
    clearTimeout(session.aiTimer);
    const { G, ctx } = state;
    if (ctx.gameover || G.awaiting !== '1') return;
    const delay = G.step === 'offense' ? 750 : G.step === 'defense' ? 900 : 650;
    session.aiTimer = setTimeout(() => {
      if (!session) return;
      const action = decide(G, ctx, '1');
      if (action) ai.moves[action.move](...action.args);
      // 若招式被判无效（状态未变化），改用保底动作，保证不会卡死
      setTimeout(() => {
        const s = session && ai.getState();
        if (!s || s._stateID !== state._stateID || s.ctx.gameover || s.G.awaiting !== '1') return;
        const g = s.G;
        if (g.step === 'offense') g.rolled ? ai.moves.selectAbility(null) : ai.moves.roll();
        else if (g.step === 'defense') ai.moves.defenseRoll();
        else if (g.step === 'discard') ai.moves.sellCard(g.players['1'].hand[0].uid);
        else ai.moves.next();
      }, 300);
    }, delay);
  });
  human.start();
  ai.start();
}

showSetup();
