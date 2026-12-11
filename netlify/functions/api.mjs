// 联网对战 API（Netlify 函数）。
// 对局完整状态存在 Netlify Blobs，只有本函数能读；玩家拿到的是按 playerView 过滤后的视角。
// 招式用现有 game.js 规则在这里结算（boardgame.io 的 reducer），掷骰也在服务器上完成。
import { getStore } from '@netlify/blobs';
import { InitializeGame, CreateGameReducer, ProcessGameConfig, getFilterPlayerView } from 'boardgame.io/dist/esm/internal.js';
import { makeGame } from '../../src/game/game.js';
import { HEROES } from '../../src/game/data/heroes/index.js';

const rooms = () => getStore({ name: 'rooms', consistency: 'strong' });
const ROOM_TTL = 24 * 3600 * 1000; // 24 小时没动静的房间视为过期
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 去掉易混淆的 0/O、1/I/L

const json = (data, status = 200) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const fail = (status, error) => json({ error }, status);

const newCode = () => {
  const b = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(b, (x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
};
const sha = async (s) => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('');
};
const cleanName = (n) => String(n || '').replace(/[<>&"'`]/g, '').trim().slice(0, 12) || '玩家';
const validHero = (id) => HEROES.some((h) => h.id === id);

// 同一房间配置只构建一次（函数实例热启动时复用）
const gameCache = new Map();
function gameFor(room) {
  const key = `${room.code}:${room.picks.join(',')}:${room.first}`;
  if (!gameCache.has(key)) {
    if (gameCache.size > 50) gameCache.clear();
    const labels = [room.players['0'].name, room.players['1'].name];
    gameCache.set(key, ProcessGameConfig(makeGame({ heroes: HEROES, picks: room.picks, first: room.first, labels, online: true })));
  }
  return gameCache.get(key);
}

const viewFor = (game, room, pid) =>
  getFilterPlayerView(game)(pid, { type: 'update', args: [room.code, room.state] }).args[1];

const publicPlayers = (room) =>
  Object.fromEntries(Object.entries(room.players).map(([pid, p]) => [pid, { name: p.name, hero: p.hero }]));

async function load(code) {
  const entry = await rooms().getWithMetadata(code, { type: 'json' });
  if (!entry || !entry.data) return null;
  if (Date.now() - entry.data.updatedAt > ROOM_TTL) return null;
  return { room: entry.data, etag: entry.etag };
}
const save = (room, etag) => {
  room.updatedAt = Date.now();
  return rooms().setJSON(room.code, room, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
};

async function auth(req, room) {
  const pid = req.headers.get('x-player');
  const cred = req.headers.get('x-cred');
  const p = room.players[pid];
  if (!p || !cred || p.cred !== (await sha(cred))) return null;
  return pid;
}

export default async (req, context) => {
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean); // rooms / CODE / action
  if (parts[0] !== 'rooms') return fail(404, '未知接口');
  const code = (parts[1] || '').toUpperCase();
  const action = parts[2] || '';

  try {
    // 创建房间：POST /api/rooms { name, hero }
    if (req.method === 'POST' && !code) {
      const { name, hero } = await req.json();
      if (!validHero(hero)) return fail(400, '英雄不存在');
      const cred = crypto.randomUUID();
      for (let i = 0; i < 5; i++) {
        const room = {
          code: newCode(), status: 'waiting', createdAt: Date.now(),
          players: { '0': { name: cleanName(name), hero, cred: await sha(cred) } },
        };
        const { modified } = await save(room);
        if (modified) return json({ code: room.code, playerID: '0', credentials: cred });
      }
      return fail(503, '房间号生成失败，请重试');
    }

    const found = code && (await load(code));
    if (!found) return fail(404, '房间不存在或已过期');
    const { room, etag } = found;

    // 加入房间：POST /api/rooms/CODE/join { name, hero }
    if (req.method === 'POST' && action === 'join') {
      if (room.status !== 'waiting' || room.players['1']) return fail(409, '房间已满');
      const { name, hero } = await req.json();
      if (!validHero(hero)) return fail(400, '英雄不存在');
      const cred = crypto.randomUUID();
      room.players['1'] = { name: cleanName(name), hero, cred: await sha(cred) };
      room.picks = [room.players['0'].hero, hero];
      room.first = Math.random() < 0.5 ? 0 : 1;
      room.status = 'playing';
      room.state = InitializeGame({ game: gameFor(room), numPlayers: 2 });
      const { modified } = await save(room, etag);
      if (!modified) return fail(409, '房间刚被别人加入了');
      return json({ code: room.code, playerID: '1', credentials: cred });
    }

    const pid = await auth(req, room);
    if (pid === null) return fail(403, '身份验证失败');

    // 查询：GET /api/rooms/CODE?since=stateID
    if (req.method === 'GET' && !action) {
      const base = { status: room.status, code: room.code, players: publicPlayers(room) };
      if (room.status !== 'playing') return json(base);
      const sinceRaw = url.searchParams.get('since');
      const since = sinceRaw === null || sinceRaw === '' ? null : Number(sinceRaw);
      if (since !== null && since === room.state._stateID) return json({ ...base, unchanged: true, stateID: since });
      const game = gameFor(room);
      return json({ ...base, picks: room.picks, first: room.first, state: viewFor(game, room, pid) });
    }

    // 出招：POST /api/rooms/CODE/move { action, stateID }
    if (req.method === 'POST' && action === 'move') {
      if (room.status !== 'playing') return fail(409, '对局尚未开始');
      const body = await req.json();
      const a = body.action;
      if (!a || !['MAKE_MOVE', 'GAME_EVENT'].includes(a.type) || !a.payload) return fail(400, '无效操作');
      if (String(a.payload.playerID) !== pid) return fail(403, '不能替对手操作');
      const game = gameFor(room);
      if (body.stateID !== room.state._stateID) {
        return json({ stale: true, state: viewFor(game, room, pid) }); // 客户端落后：直接给最新状态
      }
      const reducer = CreateGameReducer({ game, isClient: false });
      const next = reducer(room.state, { ...a, payload: { ...a.payload, credentials: undefined } });
      if (next._stateID === room.state._stateID) {
        return json({ invalid: true, state: viewFor(game, room, pid) });
      }
      room.state = { ...next, deltalog: undefined };
      const { modified } = await save(room, etag);
      if (!modified) return json({ stale: true, state: viewFor(game, (await load(code)).room, pid) });
      return json({ state: viewFor(game, room, pid) });
    }

    return fail(405, '不支持的请求');
  } catch (e) {
    console.error(e);
    return fail(500, '服务器出错');
  }
};

export const config = { path: '/api/*' };
