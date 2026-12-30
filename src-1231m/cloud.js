// 全民排行榜的後端：Firebase Realtime Database（只用 REST，不載入任何外部程式）。
// 介面做成跟 Claude 版的資料庫一樣（doc.get/set/delete、collection.onSnapshot），board.js 不用分兩套寫。
// 看榜不用登入；要上榜時才開一個匿名帳號，只能改自己那一筆（規則在 tools/firebase.rules.json）。
import { store } from './state.js';

export const CLOUD = { url: '', key: '' };          // 由 firebaseConfig 的 databaseURL 與 apiKey 填入；空的＝沒開
const AUTH = 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=', RENEW = 'https://securetoken.googleapis.com/v1/token?key=';
const TIMEOUT = 10000, FRESH = 45000;

const fail = (code, message) => Object.assign(new Error(message || code), { code });
async function ask(url, opt = {}) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), TIMEOUT);
  try {
    const r = await fetch(url, { ...opt, signal: stop.signal, cache: 'no-store', referrerPolicy: 'strict-origin-when-cross-origin' });
    const body = await r.json().catch(() => null);
    if (r.ok) return body;
    throw fail(r.status === 401 || r.status === 403 ? 'denied' : r.status === 400 ? 'invalid' : 'unavailable', body?.error?.message || body?.error || 'HTTP ' + r.status);
  } catch (e) { throw e.code && typeof e.code === 'string' ? e : fail('unavailable', String(e)); } finally { clearTimeout(t); }
}

export function cloud(conf = window.__cloud || CLOUD) {
  if (!conf.url || !conf.key) return null;
  const base = conf.url.replace(/\/+$/, ''), auth = conf.auth || AUTH, renew = conf.renew || RENEW, json = { 'Content-Type': 'application/json' };
  let who = store.get('mtjy-anon', null), token = '', until = 0, asking = null;
  if (!who || typeof who.id !== 'string' || typeof who.refresh !== 'string') who = null;

  const keep = (id, refresh, tok, sec) => { who = { id, refresh }; token = tok; until = Date.now() + Math.max(60, +sec || 3600) * 1000 - 120000; store.set('mtjy-anon', who); };
  async function sign() { // 拿通行證；沒有帳號就開一個匿名的
    if (token && Date.now() < until) return token;
    return asking ||= (async () => {
      try {
        if (who) try {
          const r = await ask(renew + conf.key, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(who.refresh) });
          keep(r.user_id, r.refresh_token, r.id_token, r.expires_in); return token;
        } catch (e) { if (e.code === 'unavailable') throw e; who = null; } // 帳號被清掉了：重開一個
        const r = await ask(auth + conf.key, { method: 'POST', headers: json, body: JSON.stringify({ returnSecureToken: true }) });
        keep(r.localId, r.refreshToken, r.idToken, r.expiresIn); return token;
      } finally { asking = null; }
    })();
  }
  const subs = new Set(); let data = null, at = 0, loading = null;
  const snap = () => { const docs = Object.entries(data || {}).map(([id, v]) => ({ id, exists: v !== null && typeof v === 'object', data: () => v })); return { docs, metadata: { fromCache: false } }; };
  const fire = () => { for (const s of subs) s.next(snap()); };
  async function load(force) { // 整張榜讀一次，45 秒內不重讀
    if (!force && data && Date.now() - at < FRESH) return;
    return loading ||= (async () => { try { data = await ask(base + '/scores.json') || {}; at = Date.now(); fire(); } finally { loading = null; } })();
  }
  const db = {
    doc(path) {
      const id = () => path.split('/')[1] || who?.id;
      return {
        async get() { const t = await sign(); const v = await ask(`${base}/scores/${id()}.json?auth=${t}`); return { id: id(), exists: !!v, data: () => v }; },
        async set(v) { const t = await sign(); await ask(`${base}/scores/${id()}.json?auth=${t}`, { method: 'PUT', headers: json, body: JSON.stringify({ ...v, at: { '.sv': 'timestamp' } }) }); if (data) { data[id()] = v; fire(); } },
        async delete() { const t = await sign(); await ask(`${base}/scores/${id()}.json?auth=${t}`, { method: 'DELETE' }); if (data) { delete data[id()]; fire(); } },
      };
    },
    collection: () => ({ onSnapshot(next, error) { const s = { next, error }; subs.add(s); load().catch(e => error?.(e)); return () => subs.delete(s); } }),
    refresh: force => load(force),
  };
  return { db, id: () => who?.id || null, sign };
}
