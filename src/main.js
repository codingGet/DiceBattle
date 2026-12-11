import './style.css';
import { Client } from 'boardgame.io/client';
import { Local } from 'boardgame.io/multiplayer';
import { makeGame } from './game/game.js';
import { getHeroes } from './game/data/heroes/index.js';
import { createAI } from './ai.js';
import { GameView } from './ui.js';
import { api, savedSession, NetTransport } from './net.js';

// 联网对战需要 Netlify 函数；部署在 GitHub Pages（子路径）时没有后端，隐藏该模式
const ONLINE = import.meta.env.BASE_URL === '/';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const app = document.getElementById('app');
let session = null;

function stopSession() {
  if (!session) return;
  clearTimeout(session.aiTimer);
  clearInterval(session.waitTimer);
  session.view?.destroy();
  session.human?.stop();
  session.ai?.stop();
  session.client?.stop();
  session = null;
}

// ---------- 首页【刷新】：检查是否有新版本，有就先装好，再重新载入 ----------
const BUILD = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : '开发版';
async function refreshApp(btn) {
  btn.disabled = true;
  btn.textContent = '检查更新…';
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.update();
      const sw = reg.installing || reg.waiting;
      if (sw) {
        btn.textContent = '正在更新…';
        // 新版本接管页面后再重载；最多等 8 秒
        await new Promise((res) => {
          navigator.serviceWorker.addEventListener('controllerchange', res, { once: true });
          sw.postMessage({ type: 'SKIP_WAITING' });
          setTimeout(res, 8000);
        });
      }
    }
  } catch { /* 离线等情况：直接重载，用缓存里的版本 */ }
  location.reload();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('#refresh-app');
  if (!b) return;
  e.stopPropagation(); // 不让首页自己的点击处理接到这次点击
  refreshApp(b);
}, true);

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
  const roomParam = new URLSearchParams(location.search).get('room');
  let mode = roomParam && ONLINE ? 'online' : localStorage.getItem('mode') || 'ai';
  if (mode === 'online' && !ONLINE) mode = 'ai';
  const pick = { mode, me: heroes[0].id, foe: 'random', first: 'random', name: localStorage.getItem('name') || '', code: (roomParam || '').toUpperCase(), err: '', busy: false };
  const hs = () => pick.mode === 'hotseat';
  const online = () => pick.mode === 'online';
  const resume = savedSession.load();
  const render = () => {
    app.innerHTML = `
      <div class="setup">
        <button class="btn refresh-app" id="refresh-app" title="载入最新版本">⟳ 刷新</button>
        <h1 class="logo">骰战对决</h1>
        <p class="sub">单机 1v1 · 骰子卡牌对战</p>
        <h3>模式</h3>
        <div class="seg">
          ${[['ai', '人机对战'], ['hotseat', '双人同屏'], ...(ONLINE ? [['online', '联网对战']] : [])].map(([k, t]) =>
            `<button class="${pick.mode === k ? 'on' : ''}" data-mode="${k}">${t}</button>`).join('')}
        </div>
        <h3>${hs() ? '玩家1 英雄' : '选择你的英雄'}</h3>
        <div class="hero-grid">${heroes.map((h) => `
          <button class="hero-pick ${pick.me === h.id ? 'on' : ''}" data-me="${h.id}" style="--hc:${h.color || '#888'}">
            ${h.portrait ? `<img class="hp-img" src="${h.portrait}" alt="">` : ''}<b>${h.name}</b><small>生命 ${h.hp || 50}</small>
          </button>`).join('')}</div>
        ${online() ? onlineHtml() : `<h3>${hs() ? '玩家2 英雄' : '对手英雄'}</h3>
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
        <button class="btn primary big" id="start">开始对战</button>`}
        <p class="build-ver">版本 ${BUILD}</p>
      </div>`;
  };
  const onlineHtml = () => `
        <h3>你的昵称</h3>
        <input class="txt" id="nick" maxlength="12" placeholder="例如：小明" value="${esc(pick.name)}">
        ${resume ? `<button class="btn big" data-act="resume">继续联网对局（房间 ${esc(resume.code)}）</button>` : ''}
        <button class="btn primary big" data-act="create" ${pick.busy ? 'disabled' : ''}>创建房间</button>
        <div class="join-row">
          <input class="txt code" id="code" maxlength="6" placeholder="房间号" value="${esc(pick.code)}" autocapitalize="characters">
          <button class="btn big" data-act="join" ${pick.busy ? 'disabled' : ''}>加入房间</button>
        </div>
        ${pick.err ? `<p class="net-err">${esc(pick.err)}</p>` : ''}
        <p class="net-tip">对手的英雄由他自己选择；先手随机决定。</p>`;
  const readInputs = () => {
    const n = document.getElementById('nick');
    const c = document.getElementById('code');
    if (n) { pick.name = n.value.trim().slice(0, 12); localStorage.setItem('name', pick.name); }
    if (c) pick.code = c.value.trim().toUpperCase();
  };
  const goOnline = async (fn) => {
    readInputs();
    pick.busy = true; pick.err = ''; render();
    try {
      const s = await fn();
      app.onclick = null;
      savedSession.save(s);
      history.replaceState(null, '', location.pathname);
      showWaiting(heroes, s);
    } catch (e) {
      pick.busy = false; pick.err = e.message; render();
    }
  };
  render();
  app.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.act === 'create') return goOnline(() => api.create(pick.name, pick.me).then((r) => ({ ...r })));
    if (b.dataset.act === 'join') {
      readInputs();
      if (!/^[A-Z0-9]{6}$/.test(pick.code)) { pick.err = '请输入 6 位房间号'; return render(); }
      return goOnline(() => api.join(pick.code, pick.name, pick.me));
    }
    if (b.dataset.act === 'resume') { app.onclick = null; return showWaiting(heroes, resume); }
    readInputs();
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

// ---------- 联网对战 ----------
function showWaiting(heroes, sess) {
  stopSession();
  const link = `${location.origin}${location.pathname}?room=${sess.code}`;
  let err = '';
  const draw = () => {
    app.innerHTML = `
      <div class="setup">
        <h1 class="logo">骰战对决</h1>
        <p class="sub">联网对战</p>
        <h3>房间号</h3>
        <div class="room-code">${esc(sess.code)}</div>
        <p class="net-tip">把房间号或邀请链接发给朋友，对方加入后自动开始。</p>
        <button class="btn big" data-act="copy">复制邀请链接</button>
        <p class="net-wait">等待对手加入…</p>
        ${err ? `<p class="net-err">${esc(err)}</p>` : ''}
        <button class="btn ghost big" data-act="leave">离开房间</button>
      </div>`;
  };
  draw();
  session = { waitTimer: null };
  const check = async () => {
    try {
      const r = await api.get(sess);
      if (r.status === 'playing') {
        clearInterval(session?.waitTimer);
        startOnline(heroes, sess, r);
      } else if (err) { err = ''; draw(); }
    } catch (e) {
      if (/不存在|过期|验证/.test(e.message)) { savedSession.clear(); clearInterval(session?.waitTimer); alert(e.message); return showSetup(); }
      err = e.message; draw();
    }
  };
  session.waitTimer = setInterval(check, 1500);
  check();
  app.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.act === 'copy') {
      navigator.clipboard?.writeText(link).then(() => { b.textContent = '已复制 ✔'; }, () => prompt('复制这个链接发给朋友：', link));
    } else if (b.dataset.act === 'leave') {
      savedSession.clear();
      app.onclick = null;
      showSetup();
    }
  };
}

function startOnline(heroes, sess, info) {
  stopSession();
  app.onclick = null;
  const me = sess.playerID;
  const labels = ['0', '1'].map((p) => (p === me ? '你' : info.players[p]?.name || '对手'));
  const serverLabels = ['0', '1'].map((p) => info.players[p]?.name || `玩家${+p + 1}`);
  const game = makeGame({ heroes, picks: info.picks, first: info.first, labels: serverLabels, online: true });
  let ready = false;
  const client = Client({
    game, numPlayers: 2, matchID: sess.code, playerID: me, credentials: sess.credentials, debug: false,
    multiplayer: NetTransport(sess, {
      onReady: () => { ready = true; },
      onStatus: (msg) => document.body.classList.toggle('net-down', !!msg),
    }),
  });
  const quit = () => {
    const s = client.getState();
    if (s && !s.ctx.gameover && !confirm('退出后可以从「联网对战 → 继续联网对局」回来。确定退出吗？')) return;
    if (s?.ctx.gameover) savedSession.clear();
    showSetup();
  };
  const view = new GameView(app, game.helpers, (move, ...args) => client.moves[move](...args), quit, { mode: 'online', labels, viewer: me });
  session = { client, view };
  client.subscribe((state) => {
    if (!state || !ready) return;
    if (state.ctx.gameover) savedSession.clear();
    view.render(state);
  });
  client.start();
}
