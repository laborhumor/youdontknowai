// 進度、最佳成績、每日種子、排行榜。
// 三種來源：Claude 版的團隊榜（window.claude 的 db）、正式站的全民榜（cloud.js）、都沒有就用本機榜。
// 看榜和上榜分開：讀得到就顯示，寫得進去才能上榜。送不出去會自己重試，不會把整張榜關掉。
// 共用資料：每人一份 scores/<userId> = {name, cfg, best:{l1:{s,t,h,d,x},l2,l3,l4}, daily:{key,s,t,h,x}}，x＝難度。整份讀回來在前端排五張榜。
import { store } from './state.js';
import { OPTS, SW } from './wardrobe.js';
import { me, cfgOf } from './hero.js';
import { cloud } from './cloud.js';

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
export const cleanName = v => typeof v === 'string' ? [...v.replace(/[\p{C}\p{Zl}\p{Zp}\u115F\u1160\u2800\u3164\uFFA0]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_LEN).join('') : '';
function cleanRun(r) { // {s,t,h,d}；任何一欄不對就整筆不要
  if (r === null || typeof r !== 'object') return null;
  const s = num(r.s, MAX_SCORE), t = num(r.t, MAX_TIME), h = num(r.h, MAX_HITS);
  return s === null || t === null || t < 5 || h === null ? null : { s: Math.round(s), t: Math.round(t * 10) / 10, h: Math.round(h), ...(['easy', 'normal', 'hard'].includes(r.x) ? { x: r.x } : {}) };
}
export function cleanCfg(c) { // 角色外觀：每一欄都要是衣櫃裡真的有的
  const out = {};
  for (const k in OPTS) { if (!own(c, k) || typeof c[k] !== 'string' || !own(OPTS[k][1], c[k])) return null; out[k] = c[k]; }
  for (const k in SW) { if (!own(c, k) || typeof c[k] !== 'string' || !/^#[0-9a-f]{6}$/i.test(c[k])) return null; out[k] = c[k]; }
  return out;
}
const order = (a, b) => b.s - a.s || a.t - b.t || (a.me ? 1 : 0) - (b.me ? 1 : 0); // 同分比時間，再一樣就別人在前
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
  shared: false,                                  // true＝正在顯示共用榜
  kind: '',                                       // 'team'＝Claude 團隊榜、'all'＝全民榜、''＝只有本機
  canJoin: false,                                 // 有沒有辦法上榜（只有檢視權限的人看得到榜、上不了）
  pending: false,                                 // 成績還沒送出去，正在等重試
  refresh() { db?.refresh?.()?.catch(() => { }); }, // 全民榜要主動重讀
  name: cleanName(store.get('mtjy-nick', '')),
  choice: store.get('mtjy-join', ''),             // ''＝還沒問過、'yes'、'no'
  get joined() { return this.choice === 'yes' && !!this.name; },
  get mustAsk() { return this.shared && this.canJoin && !this.choice; },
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
    for (const [id, p] of remote) { const r = key === 'daily' ? p.day === todayKey() && p.daily : p.best[key]; if (r && !(id === myId && board.choice === 'no')) list.push({ id, name: p.name, cfg: p.cfg, ...r, me: id === myId }); } // 換日後昨天的不算
    const mine = bestOf(key), i = list.findIndex(r => r.me); // 自己那列用本機最新的，不等伺服器
    if (board.joined && mine) { const row = { id: myId, name: board.name, cfg: cfgOf(me.who), s: mine.s, t: mine.t, h: mine.h, x: mine.x, me: true }; if (i < 0) list.push(row); else list[i] = row; }
  }
  list.sort(order);
  list.forEach((r, i) => { r.rank = i + 1; });
  return list;
}
// 某個成績排第幾：跟別人的最佳比。回傳 {rank,total,above,near:[前兩名,我,後兩名]}
export function standing(key, run) {
  const others = rows(key).filter(r => !r.me), i = others.filter(r => order(r, { ...run, t: Math.round(run.t * 10) / 10, me: true }) < 0).length;
  const mine = { name: board.name || ANON, cfg: cfgOf(me.who), s: run.s, t: Math.round(run.t * 10) / 10, h: run.h, x: run.x, me: true, rank: i + 1 };
  const near = [...others.slice(Math.max(0, i - 2), i), mine, ...others.slice(i, i + 2)];
  near.forEach((r, j) => { r.rank = i + 1 - (Math.min(2, i) - j); });
  return { rank: i + 1, total: others.length + 1, above: i > 0 ? others[i - 1] : null, near };
}

/* ---------- 記一筆過關成績 ---------- */
// 每日挑戰的 id 是 daily-日期：算在開跑那一天。fair=false（開無敵、調過手感）只解鎖，不計分
export function record({ id, score, time, hits, grade, x, fair = true }) {
  const key = id.startsWith('daily') ? 'daily' : id, run = fair ? cleanRun({ s: score, t: time, h: hits, x }) : null;
  const i = LEVEL_IDS.indexOf(key);
  if (i >= 0) progress.unlocked = Math.max(progress.unlocked, Math.min(LAST, i + 2));
  if (run) {
    const k = id.startsWith('daily-') ? id : localKey(key), old = progress.best[k];
    if (better(run, old) === run) progress.best[k] = { ...run, grade, d: todayKey() };
    saveLocal(k, run);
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
export function decline() { // 不上榜；之前上過的就撤下來。撤不掉會記著，下次再撤
  const had = board.choice === 'yes' || remote.has(myId);
  board.choice = 'no'; store.set('mtjy-join', 'no'); queued = false; board.pending = false; lastSent = '';
  if (had && db && myId) { store.set('mtjy-drop', true); drop(); }
  changed();
}

/* ---------- 共用榜 ---------- */
let db = null, link = null, synced = false, busy = false, queued = false, lastSent = '', lastAt = 0, tries = 0, timer = 0, stop = null;
const RETRY = [4, 12, 40, 120, 300], wait = ms => new Promise(r => setTimeout(r, ms));
const limit = (p, ms = 12000) => Promise.race([p, wait(ms).then(() => { throw Object.assign(new Error('逾時'), { code: 'unavailable' }); })]);
const passing = e => ['unavailable', 'resource_exhausted', 'aborted', 'deadline_exceeded'].includes(e?.code);
function readPlayer(d) {
  if (d === null || typeof d !== 'object') return null;
  const name = cleanName(d.name) || '不具名工程師', best = {};
  for (const k of LEVEL_IDS) if (own(d, 'best') && own(d.best, k)) { const r = cleanRun(d.best[k]); if (r) best[k] = r; }
  let daily = null, day = '';
  if (own(d, 'daily') && own(d.daily, 'key') && typeof d.daily.key === 'string') { daily = cleanRun(d.daily); day = d.daily.key; }
  return { name, cfg: cleanCfg(d.cfg), best, daily, day };
}
function toLocal() { // 沒有共用榜了：安靜改用本機榜
  board.shared = board.canJoin = board.pending = false; board.kind = ''; db = null; queued = false; clearTimeout(timer);
  try { stop?.(); } catch { /* 已經斷了 */ }
  stop = null; changed();
}

function myDoc() {
  const best = {}, day = progress.best[dailyId()], pack = b => ({ s: b.s, t: b.t, h: b.h, ...(b.x ? { x: b.x } : {}) });
  for (const k of LEVEL_IDS) { const b = progress.best[k]; if (b) best[k] = { ...pack(b), d: b.d || todayKey() }; }
  return { name: board.name, cfg: { ...cfgOf(me.who) }, best, ...(day ? { daily: { key: todayKey(), ...pack(day) } } : {}) };
}
export function push() { // 有變才寫；還沒讀到自己的舊資料之前不寫，免得蓋掉別台裝置的紀錄
  if (!db || !synced || !board.canJoin || !board.joined) return;
  const doc = myDoc();
  if (JSON.stringify(doc) === lastSent || !Object.keys(doc.best).length && !doc.daily) return;
  queued = true; clearTimeout(timer);
  if (!busy) drain();
}
async function drain() {
  busy = true;
  while (queued && db && board.joined) {
    queued = false;
    try {
      if (link) { // 全民榜：先開匿名帳號，讀回自己那筆合併，再寫。兩次寫入隔 2.5 秒（規則的限制）
        await link.sign(); myId = link.id();
        const cur = await db.doc('scores/' + myId).get(); if (cur.exists) adopt(cur.data());
        await wait(Math.max(0, lastAt + 2500 - Date.now()));
      }
      if (!board.joined) break;
      const doc = myDoc(); await limit(db.doc('scores/' + myId).set(doc));
      lastSent = JSON.stringify(doc); lastAt = Date.now(); tries = 0; board.pending = false;
      if (JSON.stringify(myDoc()) !== lastSent) queued = true;
    } catch (e) {
      console.log('成績送不出去', e?.code || String(e));
      if (!passing(e) && !link) { board.canJoin = false; board.pending = false; break; } // 團隊榜沒有寫入權限：照樣看得到榜
      board.pending = true; timer = setTimeout(() => { queued = true; if (!busy) drain(); }, RETRY[Math.min(tries++, RETRY.length - 1)] * 1000); break;
    }
  }
  busy = false; changed();
}
async function drop(n = 0) { // 把自己那筆撤下來
  const d = db, id = myId; if (!d || !id || !store.get('mtjy-drop', false)) return;
  try { await limit(d.doc('scores/' + id).delete()); store.set('mtjy-drop', false); remote.delete(id); changed(); } catch (e) { console.log('撤不下來', e?.code || String(e)); if (n < 4) setTimeout(() => board.choice === 'no' && drop(n + 1), RETRY[n] * 1000); }
}
function adopt(d) { // 自己在別台裝置的紀錄，合併進來
  const p = readPlayer(d);
  if (!p) return;
  for (const k of LEVEL_IDS) if (p.best[k] && progress.best[k]?.s !== p.best[k].s && better(p.best[k], progress.best[k]) === p.best[k]) { progress.best[k] = { ...p.best[k], grade: '', d: String(d.best[k].d || '').slice(0, 10) }; progress.unlocked = Math.max(progress.unlocked, Math.min(LAST, LEVEL_IDS.indexOf(k) + 2)); }
  if (p.daily && p.day === todayKey() && progress.best[dailyId()]?.s !== p.daily.s && better(p.daily, progress.best[dailyId()]) === p.daily) progress.best[dailyId()] = { ...p.daily, grade: '', d: todayKey() };
  if (!board.choice) { board.choice = 'yes'; board.name = p.name; store.set('mtjy-join', 'yes'); store.set('mtjy-nick', p.name); }
  keepProgress();
}
// 伺服器上那筆跟我手上的是不是一樣（一樣就不用再寫一次）
const sig = d => { const p = readPlayer(d), r = v => v && [v.s, v.t, v.h, v.x || '']; return p && JSON.stringify([p.name, Object.entries(p.cfg || {}).sort(), LEVEL_IDS.map(k => r(p.best[k]) || 0), p.day === todayKey() && r(p.daily) || 0]); };
function listen(kind) {
  stop = db.collection('scores').onSnapshot(snap => {
    remote.clear();
    for (const s of snap.docs) if (s.exists) { const p = readPlayer(s.data()); if (p) remote.set(s.id, p); }
    if (!snap.metadata?.fromCache) {
      board.shared = true; board.kind = kind;
      const mine = myId && snap.docs.find(s => s.id === myId && s.exists);
      if (mine && board.choice !== 'no') adopt(mine.data());      // 每次都合併，別台裝置剛送的也不會被蓋掉
      if (mine && sig(mine.data()) === sig(myDoc())) lastSent = JSON.stringify(myDoc());
      if (!synced) { synced = true; if (board.choice === 'no') drop(); }
      push();
    }
    changed();
  }, e => {
    console.log('共用榜讀不到', e?.code || String(e));
    if (kind === 'all') { board.kind = 'all'; board.shared = remote.size > 0; changed(); setTimeout(() => board.refresh(), 20000); } else toLocal();
  });
}
async function connect() {
  const use = window.claude?.use;
  if (typeof use === 'function') {
    const [d, user] = await Promise.all([use.call(window.claude, 'db'), use.call(window.claude, 'user').catch(() => null)]);
    if (!d) return;
    const id = await user?.id?.().catch(() => null);
    db = d; myId = id || null; board.canJoin = !!id && await user.can?.('data.write') !== false;
    listen('team'); return;
  }
  link = cloud();
  if (!link) return;
  db = link.db; myId = link.id(); board.canJoin = true; board.kind = 'all'; listen('all');
  addEventListener('online', () => { board.refresh(); if (board.pending) { queued = true; if (!busy) drain(); } });
}
connect().catch(e => { console.log('共用榜沒有開', e?.code || String(e)); toLocal(); });

/* ---------- 合約介面 ---------- */
export async function leaderboard(key) { return rows(key).map(r => ({ name: r.name, score: r.s, time: r.t })); }
export async function submit(key, { name, score, time = 60, hits = 0 }) { if (name) join(name); record({ id: key, score, time, hits, grade: '' }); }
