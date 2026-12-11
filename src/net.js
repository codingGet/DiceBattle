// 联网对战：浏览器端的 API 调用与 boardgame.io 自定义传输层。
// 没有长连接：每 1.5 秒（页面可见时）询问一次服务器「对局有没有更新」，
// 有更新才下载自己视角的状态；自己出招时直接拿到结算后的新状态。
import { Transport } from 'boardgame.io/internal';

const API = '/api/rooms';
const POLL_MS = 1500;
const SAVE_KEY = 'online-session';

async function call(path, { method = 'GET', body, session } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (session) { headers['x-player'] = session.playerID; headers['x-cred'] = session.credentials; }
  const res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `网络错误（${res.status}）`);
  return data;
}

export const api = {
  create: (name, hero) => call('', { method: 'POST', body: { name, hero } }),
  join: (code, name, hero) => call(`/${code}/join`, { method: 'POST', body: { name, hero } }),
  get: (session, since) => call(`/${session.code}${since != null ? `?since=${since}` : ''}`, { session }),
  move: (session, action, stateID) => call(`/${session.code}/move`, { method: 'POST', body: { action, stateID }, session }),
};

export const savedSession = {
  load: () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { return null; } },
  save: (s) => localStorage.setItem(SAVE_KEY, JSON.stringify(s)),
  clear: () => localStorage.removeItem(SAVE_KEY),
};

/** 生成 boardgame.io 的 multiplayer 参数。hooks.onReady 在首次拿到服务器状态时调用。 */
export function NetTransport(session, hooks = {}) {
  return (opts) => new Net(opts, session, hooks);
}

class Net extends Transport {
  constructor(opts, session, hooks) {
    super(opts);
    this.session = session;
    this.hooks = hooks;
    this.stateID = null;
    this.busy = false;
    this.timer = null;
    this.onVis = () => { if (!document.hidden) this.poll(); };
  }

  connect() {
    this.poll();
    this.timer = setInterval(() => this.poll(), POLL_MS);
    document.addEventListener('visibilitychange', this.onVis);
  }

  disconnect() {
    clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.onVis);
    this.setConnectionStatus(false);
  }

  async poll() {
    if (this.busy || (document.hidden && this.stateID != null)) return;
    this.busy = true;
    try {
      const r = await api.get(this.session, this.stateID);
      if (!this.isConnected) this.setConnectionStatus(true);
      if (r.state) this.push(r.state);
      this.hooks.onStatus?.(null);
    } catch (e) {
      this.hooks.onStatus?.(e.message);
    } finally {
      this.busy = false;
    }
  }

  push(state) {
    const first = this.stateID == null;
    this.stateID = state._stateID;
    if (first) {
      this.hooks.onReady?.(); // 先标记就绪，sync 触发的第一次渲染才不会被跳过
      this.notifyClient({ type: 'sync', args: [this.matchID, { state, initialState: state, log: [], filteredMetadata: [] }] });
    } else {
      this.notifyClient({ type: 'update', args: [this.matchID, state, []] });
    }
  }

  async sendAction(state, action) {
    if (action.type !== 'MAKE_MOVE' && action.type !== 'GAME_EVENT') return;
    // 等正在进行的轮询结束，避免旧结果覆盖新状态
    while (this.busy) await new Promise((r) => setTimeout(r, 50));
    this.busy = true;
    try {
      const r = await api.move(this.session, action, this.stateID);
      if (r.state) this.push(r.state);
      this.hooks.onStatus?.(null);
    } catch (e) {
      this.hooks.onStatus?.(e.message);
    } finally {
      this.busy = false;
    }
  }

  requestSync() { this.stateID = null; this.poll(); }
  sendChatMessage() {}
  updateMatchID(id) { this.matchID = id; }
  updatePlayerID(id) { this.playerID = id; }
  updateCredentials(c) { this.credentials = c; }
}
