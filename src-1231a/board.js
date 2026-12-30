// 進度、最佳成績、每日種子、排行榜。
// 預設用本機榜；window.claude 的 db 與 user 都拿到、而且寫得進去，才升級成全團隊共用榜。任何失敗都安靜退回本機榜。
// 共用資料：每人一份 scores/<userId> = {name, cfg, best:{l1:{s,t,h,d},l2,l3,l4}, daily:{key,s,t,h}}，整個 collection 讀回來在前端排五張榜。
import { store } from './state.js';
import { OPTS, SW } from './wardrobe.js';
import { me, cfgOf } from './hero.js';

const LEVEL_IDS = ['l1', 'l2', 'l3', 'l4'], LAST = LEVEL_IDS.length, MAX_SCORE = 99999, MAX_TIME = 900, MAX_HITS = 999, NAME_LEN = 12;
export const ANON = '我';

/* ---------- 日期與亂數 ---------- */
export const todayKey = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10); // 台北時間
export function seeded(key) { // 字串當種子，跨瀏覽器結果一致
  let h = 2166136261;
  for (const c of String(key)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/* ---------- 防呆：讀進來的東西一律先驗 ---------- */
const own = (o, k) => o !== null && typeof o === 'object' && Object.hasOwn(o, k);
const num = (v, max) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null;
export const cleanName = v => typeof v === 'string' ? [...v.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_LEN).join('') : '';
function cleanRun(r) { // {s,t,h,d}；任何一欄不對就整筆不要
  if (r === null || typeof r !== 'object') return null;
  const s = num(r.s, MAX_SCORE), t = num(r.t, MAX_TIME), h = num(r.h, MAX_HITS);
  return s === null || t === null || t < 5 || h === null ? null : { s: Math.round(s), t: Math.round(t * 10) / 10, h: Math.round(h) };
}
export function cleanCfg(c) { // 角色外觀：每一欄都要是衣櫃裡真的有的
  const out = {};
  for (const k in OPTS) { if (!own(c, k) || typeof c[k] !== 'string' || !own(OPTS[k][1], c[k])) return null; out[k] = c[k]; }
  for (const k in SW) { if (!own(c, k) || typeof c[k] !== 'string' || !/^#[0-9a-f]{6}$/i.test(c[k])) return null; out[k] = c[k]; }
  return out;
}
const better = (a, b) => !b || a && (a.s > b.s || a.s === b.s && a.t < b.t) ? a : b;

/* ---------- 進度（關卡解鎖、我的最佳） ---------- */
const saved = store.get('mtjy-progress', {});
export const progress = { unlocked: Math.min(LAST, Math.max(1, Math.floor(+saved.unlocked) || 1)), best: {} };
if (own(saved, 'best')) for (const k of Object.keys(saved.best || {})) { const r = cleanRun(saved.best[k]); if (r) progress.best[k] = { ...r, grade: String(saved.best[k].grade || ''), d: String(saved.best[k].d || '') }; }
const keepProgress = () => store.set('mtjy-progress', progress);
export function skipQueue() { progress.unlocked = LAST; keepProgress(); } // 行程頁「直接插隊」
const dailyId = (d = todayKey()) => 'daily-' + d;
export const bestOf = key => progress.best[key === 'daily' ? dailyId() : key] || null;

/* ---------- 本機榜 ---------- */
let local = store.get('mtjy-board', {});
if (local === null || typeof local !== 'object' || Array.isArray(local)) local = {};
const localKey = key => key === 'daily' ? dailyId() : key;
function localRows(key) {
  const list = own(local, localKey(key)) && Array.isArray(local[localKey(key)]) ? local[localKey(key)] : [];
  return list.map(r => { const run = cleanRun(r); return run && { id: '', name: cleanName(r.name) || ANON, cfg: cleanCfg(r.cfg), ...run, me: (cleanName(r.name) || ANON) === (board.name || ANON) }; }).filter(Boolean);
}
function saveLocal(key, run) {
  const k = localKey(key), name = board.name || ANON, list = (Array.isArray(local[k]) ? local[k] : []).filter(r => r && r.name !== name), old = (Array.isArray(local[k]) ? local[k] : []).find(r => r && r.name === name);
  const top = better(run, cleanRun(old));
  list.push({ ...top, name, cfg: cfgOf(me.who) });
  local[k] = list.sort((a, b) => b.s - a.s || a.t - b.t).slice(0, 30);
  for (const x of Object.keys(local).filter(x => x.startsWith('daily-')).sort().slice(0, -3)) delete local[x]; // 每日榜只留三天
  store.set('mtjy-board', local);
}

/* ---------- 榜單狀態 ---------- */
const watchers = new Set();
export const board = {
  shared: false,                                  // true＝全團隊共用榜
  name: cleanName(store.get('mtjy-nick', '')),
  choice: store.get('mtjy-join', ''),             // ''＝還沒問過、'yes'、'no'
  get joined() { return this.choice === 'yes' && !!this.name; },
  get mustAsk() { return this.shared && !this.choice; },
  onChange(fn) { watchers.add(fn); return () => watchers.delete(fn); },
};
let tell = 0;
function changed() { clearTimeout(tell); tell = setTimeout(() => { for (const f of watchers) try { f(); } catch (e) { console.log('榜單畫面更新失敗', e); } }, 60); }

// 一張榜：key＝'l1'…'l4'|'daily'。回傳排好的 [{rank,name,cfg,s,t,h,me}]
const remote = new Map(); // userId → 驗過的資料
let myId = null;
export function rows(key) {
  let list;
  if (!board.shared) list = localRows(key);
  else {
    list = [];
    for (const [id, p] of remote) { const r = key === 'daily' ? p.daily : p.best[key]; if (r) list.push({ id, name: p.name, cfg: p.cfg, ...r, me: id === myId }); }
    const mine = bestOf(key), i = list.findIndex(r => r.me); // 自己那列用本機最新的，不等伺服器
    if (board.joined && mine) { const row = { id: myId, name: board.name, cfg: cfgOf(me.who), s: mine.s, t: mine.t, h: mine.h, me: true }; if (i < 0) list.push(row); else list[i] = row; }
  }
  list.sort((a, b) => b.s - a.s || a.t - b.t);
  list.forEach((r, i) => { r.rank = i + 1; });
  return list;
}
// 某個成績排第幾：跟別人的最佳比。回傳 {rank,total,above,near:[前兩名,我,後兩名]}
export function standing(key, run) {
  const others = rows(key).filter(r => !r.me), i = others.filter(r => r.s > run.s || r.s === run.s && r.t <= run.t).length;
  const mine = { name: board.name || ANON, cfg: cfgOf(me.who), s: run.s, t: run.t, h: run.h, me: true, rank: i + 1 };
  const near = [...others.slice(Math.max(0, i - 2), i), mine, ...others.slice(i, i + 2)];
  near.forEach((r, j) => { r.rank = i + 1 - (Math.min(2, i) - j); });
  return { rank: i + 1, total: others.length + 1, above: i > 0 ? others[i - 1] : null, near };
}

/* ---------- 記一筆過關成績 ---------- */
export function record({ id, score, time, hits, grade }) {
  const key = id.startsWith('daily') ? 'daily' : id, run = cleanRun({ s: score, t: time, h: hits });
  const i = LEVEL_IDS.indexOf(key);
  if (i >= 0) progress.unlocked = Math.max(progress.unlocked, Math.min(LAST, i + 2));
  if (run) {
    const k = localKey(key), old = progress.best[k];
    if (better(run, old) === run) progress.best[k] = { ...run, grade, d: todayKey() };
    saveLocal(key, run);
  }
  keepProgress();
  push(); changed();
}

/* ---------- 上榜／不上榜 ---------- */
export function join(name) {
  const n = cleanName(name);
  if (!n) return false;
  const was = board.name || ANON;
  for (const k of Object.keys(local)) if (Array.isArray(local[k])) for (const r of local[k]) if (r && r.name === was) r.name = n;
  store.set('mtjy-board', local);
  board.name = n; board.choice = 'yes';
  store.set('mtjy-nick', n); store.set('mtjy-join', 'yes');
  push(); changed();
  return true;
}
export function decline() { // 不上榜；之前上過的就撤下來
  const had = board.choice === 'yes' || remote.has(myId);
  board.choice = 'no'; store.set('mtjy-join', 'no');
  if (had && board.shared && myId) { remote.delete(myId); queued = null; chain = chain.then(() => db.doc('scores/' + myId).delete()).catch(refused); lastSent = ''; }
  changed();
}

/* ---------- 共用榜 ---------- */
let db = null, synced = false, busy = false, queued = null, lastSent = '', stop = null, chain = Promise.resolve();
function readPlayer(d) {
  if (d === null || typeof d !== 'object') return null;
  const name = cleanName(d.name) || '不具名工程師', best = {};
  for (const k of LEVEL_IDS) if (own(d, 'best') && own(d.best, k)) { const r = cleanRun(d.best[k]); if (r) best[k] = r; }
  let daily = null;
  if (own(d, 'daily') && own(d.daily, 'key') && d.daily.key === todayKey()) daily = cleanRun(d.daily);
  return { name, cfg: cleanCfg(d.cfg), best, daily };
}
function toLocal() { // 沒有共用榜了：安靜改用本機榜
  if (!board.shared && !db) return;
  board.shared = false; db = null; queued = null;
  try { stop?.(); } catch { /* 已經斷了 */ }
  stop = null; changed();
}
const refused = e => { console.log('共用榜寫不進去，改用本機榜', e?.code || e); toLocal(); };
const wait = ms => new Promise(r => setTimeout(r, ms));

function myDoc() {
  const best = {}, day = progress.best[dailyId()];
  for (const k of LEVEL_IDS) { const b = progress.best[k]; if (b) best[k] = { s: b.s, t: b.t, h: b.h, d: b.d || todayKey() }; }
  return { name: board.name, cfg: { ...cfgOf(me.who) }, best, ...(day ? { daily: { key: todayKey(), s: day.s, t: day.t, h: day.h } } : {}) };
}
export function push() { // 有變才寫，一次只寫一筆；還沒讀到自己的舊資料之前不寫，免得蓋掉別台電腦的紀錄
  if (!db || !synced || !myId || !board.joined) return;
  const doc = myDoc(), text = JSON.stringify(doc);
  if (text === lastSent || !Object.keys(doc.best).length && !doc.daily) return;
  queued = { doc, text };
  if (!busy) drain();
}
async function drain() {
  busy = true;
  while (queued && db) {
    const { doc, text } = queued;
    queued = null;
    try {
      try { await db.doc('scores/' + myId).set(doc); } catch (e) {
        if (!['unavailable', 'resource_exhausted'].includes(e?.code)) throw e;
        await wait(1500 + Math.random() * 1500); // 暫時性的問題，隔一下再試一次就好
        if (db) await db.doc('scores/' + myId).set(doc);
      }
      lastSent = text;
    } catch (e) { refused(e); }
  }
  busy = false;
}
function adopt(d) { // 自己在別台電腦的紀錄，合併進來
  const p = readPlayer(d);
  if (!p) return;
  for (const k of LEVEL_IDS) if (p.best[k] && better(p.best[k], progress.best[k]) === p.best[k]) { progress.best[k] = { ...p.best[k], grade: '', d: String(d.best[k].d || '').slice(0, 10) }; progress.unlocked = Math.max(progress.unlocked, Math.min(LAST, LEVEL_IDS.indexOf(k) + 2)); }
  if (p.daily && better(p.daily, progress.best[dailyId()]) === p.daily) progress.best[dailyId()] = { ...p.daily, grade: '', d: todayKey() };
  if (!board.choice) { board.choice = 'yes'; board.name = p.name; store.set('mtjy-join', 'yes'); store.set('mtjy-nick', p.name); }
  keepProgress();
}
async function connect() {
  const use = window.claude?.use;
  if (typeof use !== 'function') return;
  const [d, user] = await Promise.all([use.call(window.claude, 'db'), use.call(window.claude, 'user')]);
  if (!d || !user) return;
  const id = await user.id();
  if (!id || await user.can?.('data.write') === false) return; // 沒有身分或只有檢視權限
  db = d; myId = id;
  stop = db.collection('scores').onSnapshot(snap => {
    remote.clear();
    for (const s of snap.docs) if (s.exists) { const p = readPlayer(s.data()); if (p) remote.set(s.id, p); }
    if (!snap.metadata?.fromCache) {
      board.shared = true;
      if (!synced) { synced = true; const mine = snap.docs.find(s => s.id === myId && s.exists); if (mine && board.choice !== 'no') adopt(mine.data()); push(); }
    }
    changed();
  }, e => { console.log('共用榜斷線，改用本機榜', e?.code || e); toLocal(); });
}
connect().catch(e => { console.log('共用榜沒有開', e?.code || String(e)); toLocal(); });

/* ---------- 合約介面 ---------- */
export async function leaderboard(key) { return rows(key).map(r => ({ name: r.name, score: r.s, time: r.t })); }
export async function submit(key, { name, score, time = 60, hits = 0 }) { if (name) join(name); record({ id: key, score, time, hits, grade: '' }); }
