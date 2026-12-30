// 遊戲狀態與所有模組共用的小動作：加 FPS、跳字、放東西、撞擊、老闆說話、教學提示、事件。
import { THREE, scene, cam, clamp, puff } from './engine.js';
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);

/* ---------- 可調手感參數（灰盒定案，預設值凍結） ---------- */
export const PARAMS = [ // [代號, 名稱, 最小, 最大, 每格, 預設, 單位]
  ['v0', '起跑速度', 6, 16, .5, 10, 'm/s'], ['v1', '最高速度', 8, 22, .5, 13.5, 'm/s'],
  ['jh', '跳躍高度', .9, 2.8, .1, 1.6, 'm'], ['jt', '滯空時間', .4, 1, .02, .62, '秒'],
  ['lt', '換道時間', .06, .4, .01, .18, '秒'], ['st', '滑鏟時間', .4, 1.2, .05, .7, '秒'],
  ['cd', '鏡頭距離', 3.4, 9, .1, 5.4, 'm'], ['ch', '鏡頭高度', 1.6, 5.5, .1, 3.5, 'm'],
  ['fov', '鏡頭視角', 45, 90, 1, 64, '度'],
  ['w0', '波前最近', 6, 20, 1, 10, 'm'], ['w1', '波前最遠', 12, 45, 1, 20, 'm'],
];
export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 無痕模式就算了 */ } },
};
export const P = {};
{ const saved = store.get('mtjy-params', {}); for (const [k, , a, b, , d] of PARAMS) P[k] = clamp(+(saved[k] ?? d) || d, a, b); }

export const opt = { col: false, stress: false, god: false, slow: true, diff: store.get('mtjy-diff', 'normal') }; // diff：easy 輕鬆玩、normal 普通、hard 難
export const S = { mode: 'title', s: 0, t: 0 };
export const G = {};        // 幾何字典，models.js 填
export const KINDS = {};    // 物件種類，kinds.js 的 register 填
export const obs = [];      // 場上物件
export const touch = matchMedia('(pointer:coarse)').matches;
const small = matchMedia('(max-width:760px),(max-height:500px)');
export const compact = () => small.matches; // 手機直橫向：提示全部讓開跑道，樣式在 style.css 最後一段
if (touch) document.body.classList.add('touch');

// 開跑前重設。灰盒的欄位照舊；其他模組自己加在 S 上的欄位會被清掉
const KEEP = new Set(['mode', 'tipA', 'thump', 'introT']);
export function resetState(level) {
  for (const k in S) if (!KEEP.has(k)) delete S[k];
  Object.assign(S, {
    s: 0, x: 0, lane: 0, fromX: 0, lx: 1, y: 0, vy: 0, ground: true, slide: 0, wall: 0, wallT: 0, wallD: 0, v: P.v0,
    fps: 60, score: 0, hits: 0, fixed: 0, perfect: 0, fixN: 0, ck: 0, ckN: 0, cof: 0, inv: 0, stun: 0, cd: 0,
    jbuf: 0, coy: 0, sbuf: 0, rtx: 0, bossT: 0, bossGap: 14, mute: 0, worship: 0, worAt: 0, wordT: 0, bi: 0, last: null, t: 0, shake: 0, lead: P.w0,
    ph: 0, endT: 0, holdS: 0, holdT: 0, camRoll: 0, land: 0, poly: 48e6, fq: [], shown: false, tip: 0, teachT: 0, ts: 1,
    wdT: false, taught: false, yell: 0, grab: null, sw: null, swT: 1, swN: 0, stepT: 0, stepN: 0, yT: 3, muteCd: 0, pst: 1,
    sayT: 0, sayS: '', pull: 0, look: 0, lookT: 2, stagger: 0, buzzT: 1, warn: 0,
    // 正式版新增
    level, T0: level?.tutorial ? level.tutEnd ?? 172 : 0, drain: level?.drain ?? 1.25,
    shield: 0,      // 靜電環：擋幾次撞擊
    white: 0,       // 無塵衣：剩餘秒數，無敵
    lockFix: 0,     // 減面被鎖住的秒數
    finale: null, finaleT: 0, finaleDone: false, end: 0, time: 0,
    fair: isFair(), // 開無敵或調過手感就不計分
  });
}

export const isFair = () => !opt.god && PARAMS.every(([k, , , , , d]) => P[k] === d);

/* ---------- 事件 ---------- */
// runStart runEnd fix perfect hit pickup wordLand stage rtx changeRoute shield
const handlers = {};
export function on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => { handlers[ev] = handlers[ev].filter(f => f !== fn); }; }
export function emit(ev, data) { for (const f of handlers[ev] || []) f(data); }

/* ---------- 場上物件 ---------- */
export function add(o) { o.g.position.set(o.x, o.y || 0, -o.s); scene.add(o.g); obs.push(o); return o; }
export function remove(o) {
  const i = obs.indexOf(o);
  if (i >= 0) obs.splice(i, 1);
  scene.remove(o.g);
  KINDS[o.k]?.dispose?.(o);
}
export function clearObs() { while (obs.length) remove(obs[obs.length - 1]); }

/* ---------- 畫面跳字 ---------- */
const hud = $('hud'), pv = new THREE.Vector3();
export function pop(text, cls = '', x = S.x, y = S.y + 2.35, z = -S.s - 1) {
  const old = hud.querySelectorAll('.pop'), slot = compact(), teaching = $('teach').className.startsWith('on');
  if (slot) { while (old.length && hud.querySelectorAll('.pop').length > (teaching ? 0 : 1)) hud.querySelector('.pop').remove(); }
  else if (old.length > 2) old[0].remove();
  const e = document.createElement('div');
  e.className = 'pop ' + cls;
  e.textContent = text;
  if (slot) {
    const up = hud.querySelector('.pop');
    e.classList.add('up'); if (up && !up.classList.contains('row2')) e.classList.add('row2');
    hud.append(e); setTimeout(() => e.remove(), 1100);
    return;
  }
  pv.set(x, y, z).project(cam);
  // 教學提示在上半部的時候，跳字讓到主角附近；同時跳兩個就往下錯開
  const left = clamp((pv.x + 1) * 50, 8, 92);
  let top = clamp((1 - pv.y) * 50, teaching ? 52 : 14, 82);
  for (const p of old) if (p.isConnected && Math.abs(p.dataset.x - left) < 24 && Math.abs(p.dataset.y - top) < 7) top = Math.min(86, +p.dataset.y + 7);
  e.dataset.x = left; e.dataset.y = top;
  e.style.left = left + '%'; e.style.top = top + '%';
  hud.append(e);
  setTimeout(() => e.remove(), 900);
}

/* ---------- FPS 就是距離：60 FPS＝老闆在 6.0 公尺後 ---------- */
export const stage = () => S.rtx > 0 ? 0 : S.fps >= 60 ? 1 : S.fps >= 30 ? 2 : S.fps >= 10 ? 3 : 4;
export function addFps(n) {
  if (S.rtx > 0 && n < 0) n = 0;
  S.fps = clamp(S.fps + n, 0, 90);
  if (S.fps >= 90 && S.rtx <= 0) { S.rtx = 6; S.inv = Math.max(S.inv, .2); sfx.rtx(); pop('RTX ON', 'top'); emit('rtx'); }
}
export function bossSay(text, sec = 1.2) { S.sayS = text; S.sayT = sec; }

export function hit(o) {
  if (S.inv > 0 || S.white > 0 || opt.god) return;
  const def = KINDS[o.k] || {};
  if (S.shield > 0) {
    S.shield--; S.inv = 1; S.shake = .3; sfx.shield?.();
    pop('靜電環擋下來了', 'top');
    knock(o); emit('shield', o);
    return;
  }
  if (def.onHit?.(o) === false) return;
  S.hits++; S.inv = 1.3; S.stun = .3; S.shake = .5; S.last = o.k;
  const cost = (S.s < S.T0 ? 8 : 12) * (S.level?.hitK ?? 1);
  addFps(-cost);
  if (S.s < S.T0) S.fps = Math.max(S.fps, 30);
  sfx.hit();
  pop(`撞到${def.name || '不明物件'}，老闆近了 ${(cost / 10).toFixed(1)} 公尺`, 'bad');
  S.grab = { t: 0, sd: S.x > .5 ? -1 : 1 }; S.sw = null; S.warn = 1.2;
  knock(o);
  puff(S.x, S.y + .8, -o.s, ['#FFB627', '#E2392A', '#F7EFD9'], { n: 18, v: 5, up: 6 });
  emit('hit', o);
}
function knock(o) { if (KINDS[o.k]?.noKnock) { o.dead = true; return; } o.kn = { vx: (Math.random() - .5) * 8, vy: 7, vz: -S.v * 1.25, rx: Math.random() * 8 - 4, rz: Math.random() * 8 - 4 }; }

/* ---------- 教學提示（每格呼叫一次才會留著） ---------- */
let teachH = '';
export function teach(keys, gesture, text, urgent) {
  S.teachT = .12;
  const h = keys + gesture + text;
  if (h !== teachH) {
    teachH = h;
    $('teachk').innerHTML = (touch ? [gesture] : keys).filter(Boolean).map(k => `<kbd>${k}</kbd>`).join('');
    $('teachp').textContent = text;
  }
  $('teach').className = urgent ? 'on now' : 'on';
}
export function clearTeach() { teachH = ''; $('teach').className = ''; }
