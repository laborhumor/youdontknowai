// 格鬥關核心：整場狀態、輸入、傷害判定、打擊回饋。其他 fight_*.js 都從這裡拿東西。
// F 整場、p 玩家、b 老闆、I 輸入、X 舞台上的東西（骨架、特效、HUD、場地）
import { clamp } from './engine.js';
import { sfx } from './audio.js';
import { touch } from './state.js';

export const F = {}, p = {}, b = {}, I = {}, X = {};

/* ---------- 可調數值 ---------- */
export const TUNE = {
  fps: 90, half: 6, halfNarrow: 3.9,               // 玩家血量、擂台半寬（直式螢幕用窄的）
  boss: [500, 600],                                // 兩個型態的血量
  tough: .3,                                       // 他硬撐（出招中、剛被打飛）時只吃三成傷害
  clock: 60 / 115,                                 // 真實一秒＝時鐘走幾秒（打滿 115 秒今天就過完）
  walk: 4.3, back: 3.5, dash: 11.5, jump: 8.6, grav: 23,
  perfect: .15, perfectJunk: .22, chip: .25,
};
// 主角招式：on/off 判定開始與結束，link 最早可接下一招，reach 打擊距離
export const MV = {
  j1: { dur: .34, on: .07, off: .15, link: .15, reach: 1.95, dmg: 8, en: 3, stop: .055, push: .9, next: 'j2', snd: ['punch1', 'fix'] },
  j2: { dur: .36, on: .07, off: .16, link: .17, reach: 1.95, dmg: 8, en: 3, stop: .065, push: .9, next: 'up', snd: ['punch2', 'fix'] },
  up: { dur: .56, on: .12, off: .24, link: .46, reach: 1.95, dmg: 17, en: 5, stop: .13, push: 4.6, heavy: true, snd: ['uppercut', 'smash'] },
  kick: { dur: 1, on: .03, off: 1, link: 9, reach: 1.75, dmg: 13, en: 5, stop: .1, push: 2.6, air: true, snd: ['kick', 'smash'] },
  sweep: { dur: .5, on: .11, off: .26, link: .4, reach: 2.75, dmg: 11, en: 4, stop: .1, push: 1.4, low: true, snd: ['sweep_hit', 'smash'] },
};

export function resetFight(assist = 0) {
  for (const o of [F, p, b, I]) for (const k in o) delete o[k];
  Object.assign(F, {
    t: 0, real: 0, clock: 0, phase: 1, seq: null, live: false, stop: 0, slow: 1, slowT: 0, shake: 0, kx: 0, punch: 0, half: TUNE.half,
    combo: 0, comboT: 0, best: 0, parry: 0, hits: 0, dmg: 0, time: 0, seen: {}, mood: 1, moodT: 0, assist: 1 + assist * .1, bossK: 1 - assist * .07, ease: 1 - assist * .08, dark: false, over: false, jx: 0, who: 0,
  });
  Object.assign(p, { x: -2.6, y: 0, vx: 0, vy: 0, face: 1, st: 'lock', t: 0, hp: TUNE.fps, max: TUNE.fps, en: 0, inv: 0, mv: null, hit: false, stun: 0, dashCd: 0, gT: 9, pw: 0, noPack: 0, noShoes: 0, cuts: 0, blink: 0, pose: 'stance', ph: 0, kicks: 0, junk: [false, false, false], flip: 0, armed: false });
  Object.assign(b, { x: 2.6, y: 0, vx: 0, face: -1, st: 'lock', t: 0, act: null, at: 0, pat: 0, sp: 1, hp: TUNE.boss[0] * F.bossK, max: TUNE.boss[0] * F.bossK, wait: 1, armor: 0, talk: false, guard: false, n: 0, side: 0, pose: 'idle', ph: 0, flip: 0, last: '', white: 0, chair: false, chain: 0 });
  Object.assign(I, { l: false, r: false, u: false, d: false, f: false, fBuf: 0, uBuf: 0, dashBuf: 0, dashDir: 0, tl: -9, tr: -9, dAt: -9, hold: 0 });
}

/* ---------- 小工具 ---------- */
export const snd = (name, alt, ...a) => { if (name in sfx) sfx[name](...a); else if (alt) sfx[alt](...a); }; // 新音效還沒補上之前先用現有的
export const shake = v => { F.shake = Math.max(F.shake, v); };
export const freeze = s => { F.stop = Math.max(F.stop, s); };
export const slowmo = (k, s) => { F.slow = k; F.slowT = s; };
export const mood = (v, s = 1) => { F.mood = v; F.moodT = s; };
export const dist = () => (b.x - p.x) * p.face;
export const pick = a => a[Math.random() * a.length | 0];
const POLY = ['#3E6FD0', '#D3DDF6', '#ffffff', '#8FE8FF'], WARM = ['#FFBE2E', '#FFF3C8', '#E2392A'];
const once = n => { F.seen[n] = (F.seen[n] || 0) + 1; return F.seen[n]; };
// 提示：每種最多出現 max 次
export function tip(name, keys, tkeys, text, { max = 2, sec = 1.8, urgent = true } = {}) { if (once('tip_' + name) <= max) X.hud.hint(keys, tkeys, text, sec, urgent); }
export const first = n => once(n) === 1;

export function gain(n) {
  if (p.noPack > 0) return;
  const was = p.en; p.en = clamp(p.en + n, 0, 100);
  if (was < 100 && p.en >= 100) { snd('ready', 'full'); X.hud.pop('能量滿了', 'good', p.x, p.y + 2.5); tip('rtx', ['長按 空白鍵'], ['長按 攻擊'], '放開大絕：RTX ON', { max: 3, sec: 2.6, urgent: false }); }
}
export function comboUp(note) { F.combo++; F.comboT = 1.5; F.best = Math.max(F.best, F.combo); X.hud.combo(F.combo, note); if (F.combo === 5 || F.combo === 10 || F.combo === 15) { X.st.cheer(4.6); snd('crowd', 'ck'); } }
export function comboEnd() { F.combo = 0; F.comboT = 0; X.hud.combo(0); }

/* ---------- 打中老闆 ---------- */
export function impact(x, y, dir, power, colors = POLY) {
  const fx = X.fx;
  fx.star(x, y, 1.0, .95 + power * 1.1, .12 + power * .08);
  fx.tris.emit(x, y, .7, colors, 5 + power * 9 | 0, { dx: dir, dy: .35, v: 5 + power * 5, sp: .8, s: .16 + power * .06, l: .5, g: 9 });
  fx.cubes.emit(x, y, .6, WARM, 3 + power * 7 | 0, { dx: dir, dy: .5, v: 4 + power * 5, sp: .9, s: .09, l: .5 });
  if (power > .6) fx.ring(x, y, .9, 3.2, .3, '#ffffff');
}
export function hitBoss(m, o = {}) {
  const dir = p.face, cx = b.x - dir * .5, cy = m.air ? clamp(p.y + .9, 1.2, 2.5) : m.low ? .4 : m.heavy ? 2.0 : 1.25;
  if (b.guard && !m.low && !o.force) { // 計算機盾：正面打不動
    snd('clank', 'clunk'); freeze(.07); shake(.12); p.vx = -dir * 5; b.vx = dir * .8; impact(cx - dir * .3, 1.5, -dir, .1, ['#D8D2C2', '#9AA0A8']);
    X.hud.pop('不符成本', 'meh', cx, 2.3); tip('shield', ['↓', '＋', '空白鍵'], ['蹲', '＋', '攻擊'], '盾擋不到腳，掃腿');
    return 'guard';
  }
  const talk = b.talk, soft = b.st === 'dizzy' || b.st === 'down' || b.st === 'worship', tough = !o.force && !talk && !soft && !b.chair && !(m.low && (b.ram || b.guard)) && (b.armor > 0 || b.act && !b.act.open(b.at));
  let dmg = m.dmg * F.assist * (talk ? 2 : 1) * (tough ? TUNE.tough : 1);
  if (F.combo > 6 && !o.force) dmg *= .8;
  b.hp = Math.max(0, b.hp - dmg); F.dmg += dmg;
  if (!tough) comboUp(talk ? '反擊！' : m.heavy ? '上鉤' : ''); if (!o.force) gain(m.en * (talk ? 2 : tough ? .3 : 1));
  const pow = tough ? .15 : talk || m.heavy ? 1 : m.air || m.low ? .7 : .3;
  freeze(m.stop * (talk ? 1.8 : 1)); shake(.12 + pow * .28); F.kx = dir * (.05 + pow * .14); F.punch = Math.max(F.punch, pow * .8);
  impact(cx, cy, dir, pow); snd(...m.snd); b.white = .1; b.side ^= 1; F.who = 2;
  X.hud.hitBoss(); if (pow > .6) { X.st.flash(1, '#CFE4FF', cx, cy); X.st.cheer(2.6 + pow); }
  if (!o.force) X.hud.pop(`${tough ? '硬撐　' : ''}−${Math.round(dmg * 1280).toLocaleString('en')} 面`, tough ? 'meh' : 'hit', cx - dir * .25, Math.min(2.0, cy + .45) + F.combo % 3 * .3);
  if (!o.force) b.react?.(m, talk, dir);
  return talk ? 'counter' : 'hit';
}

/* ---------- 打中玩家：回傳 inv／perfect／block／hit ---------- */
// o：{ dmg, dir, heavy, guard（false＝擋不住）, pw（完美格擋寬容）, name }
export const guarding = () => p.st === 'guard' && p.y <= 0;
export function isPerfect(w = 0) { return guarding() && p.gT <= (p.pw < TUNE.perfect ? p.pw : Math.max(w, p.pw)); }
export function hurt(o) {
  if (F.godT > 0 || p.inv > 0 || p.st === 'down' || p.st === 'lock' || F.seq) return 'inv';
  const dir = o.dir || -p.face, dmg = o.dmg * F.ease; // 輸過之後會偷偷放水一點
  if (o.guard !== 'none' && isPerfect(o.pw)) { perfect(o); return 'perfect'; }
  if (guarding() && o.guard !== false && o.guard !== 'none') {
    const c = dmg * (o.chip ?? TUNE.chip); p.hp = Math.max(1, p.hp - c); p.vx = dir * (o.heavy ? 6.5 : 4);
    freeze(.06); shake(.2); snd('block', 'clunk'); X.fx.ring(p.x - dir * .5, 1.1, .8, 1.6, .22, '#8CC4EA');
    X.fx.cubes.emit(p.x - dir * .5, 1, .6, ['#8CC4EA', '#fff'], 6, { dx: dir, v: 4, s: .08 }); X.hud.pop('擋住', 'meh', p.x, 2.4); X.hud.hitMe(); gain(4);
    return 'block';
  }
  p.hp -= dmg; F.hits++; F.who = 1; comboEnd(); mood(.1, 1); snd('hurt', 'hit');
  freeze(o.heavy ? .12 : .08); shake(o.heavy ? .55 : .35); F.kx = dir * .16; F.punch = Math.max(F.punch, .5);
  X.fx.star(p.x - dir * .2, p.y + 1.2, 1, o.heavy ? 2.2 : 1.5, .16); X.fx.cubes.emit(p.x, p.y + 1.2, .5, ['#E2392A', '#FFBE2E', '#F6F1E6'], o.heavy ? 16 : 9, { dx: dir, dy: .7, v: 7, s: .1 });
  X.hud.hitMe(); X.hud.pop(o.text || `FPS −${Math.round(o.dmg)}`, 'bad', p.x, p.y + 2.3); X.hud.flash('#E2392A', .28, .22);
  p.vx = dir * (o.heavy ? 7.5 : 4.5); p.mv = null; p.t = 0;
  if (o.heavy || p.y > .1) { p.st = 'down'; p.vy = 4.5; p.y = Math.max(p.y, .02); p.inv = 1.9; } else { p.st = 'hurt'; p.stun = .34; p.inv = .75; }
  if (p.hp <= 0) { p.hp = 0; F.lost = true; }
  return 'hit';
}
export function perfect(o) { // 退件！
  F.parry++; p.st = 'parry'; p.t = 0; p.inv = .5; p.gT = 9; gain(24);
  freeze(.17); slowmo(.35, .32); shake(.3); F.punch = 1; F.who = 1;
  snd('parry', 'shield'); X.hud.flash('#FFF3C8', .55, .2); X.hud.card(o.word || '退件！', '', '', .62, 'stamp');
  const x = p.x + p.face * .7; X.fx.ring(x, 1.3, 1, 4.2, .4, '#FFBE2E'); X.fx.star(x, 1.3, 1.1, 2.4, .2); X.st.flash(1.3, '#FFE08A', x, 1.4);
  X.fx.cubes.emit(x, 1.3, .8, ['#FFBE2E', '#fff'], 16, { dx: p.face, dy: .4, v: 8, s: .1 }); X.st.cheer(4.2);
  if (!o.noBounce) b.parried?.(o);
}

/* ---------- 輸入 ---------- */
export function press(a, down) {
  if (!(a in I)) return;
  I[a] = down;
  if (!down) { if (a === 'f') I.hold = 0; return; }
  const now = F.real;
  if (a === 'f') { I.fBuf = .17; I.hold = 0; }
  else if (a === 'u') I.uBuf = .14;
  else if (a === 'd') { p.pw = now - I.dAt > .28 ? TUNE.perfect : .05; I.dAt = now; p.gT = 0; } // 亂按沒有用：連按時完美格擋變窄
  else { const k = a === 'l' ? 'tl' : 'tr'; if (now - I[k] < .27) { I.dashBuf = .14; I.dashDir = a === 'l' ? -1 : 1; I[k] = -9; } else I[k] = now; }
}
export const K = { atk: touch ? '攻擊' : '空白鍵' };
