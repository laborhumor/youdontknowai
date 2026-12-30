// 最終關「今天還沒過完」：跟老闆當面談（格鬥）。這支負責組裝、每格順序、飛行道具、AI 分身、鏡頭、開始與還原。
// fight_core 狀態與判定｜fight_player 主角｜fight_ai 老闆出招｜fight_seq 過場｜fight_boss／fight_stage／fight_fx 模型｜fight_hud 介面
import { THREE, renderer, scene, cam, canvas, env, applyEnv, moveSun, U, clamp, damp, lerp } from './engine.js';
import { touch } from './state.js';
import { hero } from './hero.js';
import { audio } from './audio.js';
import { buildBoss, buildClones, BS } from './fight_boss.js';
import { buildFighter, HS } from './fight_hero.js';
import { buildStage } from './fight_stage.js';
import { buildFx } from './fight_fx.js';
import { buildHud } from './fight_hud.js';
import { F, p, b, I, X, TUNE, resetFight, press, snd, shake, freeze, mood, hurt, perfect, isPerfect, guarding, gain, comboUp, comboEnd } from './fight_core.js';
import { stepPlayer, animPlayer, YAW } from './fight_player.js';
import { stepBoss, animBoss, hookReact, dizzy, startAct, worship, wake } from './fight_ai.js';
import { play, stepSeq, skip, canSkip, makeCup, GOD } from './fight_seq.js';
import { buildGod } from './gpu.js';

const ENV = { sky: '#121B3C', fog: [26, 60], hemi: ['#B4C2FF', '#5A4A66', 1.7], sun: { color: '#FFE2B4', intensity: 2.7, offset: [-4, 13, 10] }, exposure: 1.14, fill: ['#7FA6FF', 2.6] };
const ENV2 = { sky: '#101E22', hemi: ['#BFE6D4', '#46524E', 1.65], sun: { color: '#F2F6DC', intensity: 2.6, offset: [4, 13, 10] }, fill: ['#5FE0AC', 2.4] };
const narrow = () => innerWidth / innerHeight < .8;
let losses = 0, saved = null, clones = [], ents = [], ct = 0, order = [], act3 = 0, faceP = null;

/* ================= 飛行道具 ================= */
function launchPie(kind, labels, sp) {
  const q = X.fx.pies.find(o => !o.alive); if (!q) return;
  Object.assign(q, { alive: true, gone: false, kind, x: b.x + b.face * 1.3, y: kind === 'roll' ? .74 : 1.62, vx: b.face * (kind === 'roll' ? 5.6 : 6.6) * sp, t: 0 });
  q.label(...labels); q.g.visible = true; q.g.scale.setScalar(kind === 'roll' ? .68 : .92); q.spinner.rotation.set(0, 0, 0);
  snd(kind === 'roll' ? 'pie_roll' : 'pie_fly', 'whoosh'); shake(.15);
}
function endPie(q) { q.alive = false; q.g.visible = false; X.fx.shatter(q.x, q.y, Math.sign(q.vx)); X.fx.cubes.emit(q.x, q.y, .3, ['#DDA050', '#FFE2A0', '#C9863C', '#FFBE2E'], 22, { dy: .5, v: 6, s: .12 }); snd('pie_break', 'crunch'); }
function breakPie(q) { // 打破大餅：裡面是空的
  endPie(q); X.hud.pop('裡面是空的！', 'big', q.x, q.y + 1.1); freeze(.13); shake(.4); X.fx.star(q.x, q.y, .9, 2.6, .2); X.fx.ring(q.x, q.y, .8, 3.6, .35, '#FFE2A0'); comboUp('破餅'); gain(16); X.st.cheer(4.6);
  if (b.st !== 'down') { dizzy(2.0); X.hud.say('細節……之後再說。', 1.7); }
}
function stepShots(dt) {
  for (const q of X.fx.pies) if (q.alive) {
    q.t += dt; q.x += q.vx * dt; const s = Math.sign(q.vx);
    if (q.kind === 'roll') { q.spinner.rotation.z -= q.vx * dt / .7; q.g.position.set(q.x, q.y + Math.abs(Math.sin(q.t * 9)) * .05, .1); q.g.rotation.set(0, 0, 0); if (Math.random() < dt * 24) X.fx.cubes.emit(q.x - s * .5, .1, .2, ['#DDA050', '#8FB7B2'], 1, { dx: -s, dy: .8, v: 3, s: .09, l: .35 }); }
    else { q.g.position.set(q.x, q.y + Math.sin(q.t * 8) * .05, .1); q.g.rotation.set(-1.0, s * .12, 0); q.spinner.rotation.z -= dt * 13 * s; }
    if (Math.abs(q.x - p.x) < .62 && p.inv <= 0) {
      if (q.kind === 'roll' ? p.y < .82 : p.y < 1.9 && !(guarding() || p.mv === 'sweep' && p.st === 'atk')) {
        const r = hurt({ dmg: 11, dir: s, chip: .5, name: 'pie', text: '吃到大餅（空的）　FPS −11' });
        if (r === 'perfect') { breakPie(q); continue; } if (r !== 'inv') { endPie(q); continue; }
      } else if (!q.passed) { q.passed = true; X.hud.pop(q.kind === 'roll' ? '跳過大餅' : '沒接到餅', 'good', p.x, p.y + 2.3); gain(7); }
    }
    if (Math.abs(q.x) > F.half + 3.5) { q.alive = false; q.passed = false; q.g.visible = false; }
  } else q.passed = false;

  let spot = null;
  for (const j of X.fx.junk) if (j.alive) {
    j.t += dt; const k = j.t / j.d; j.m.position.set(lerp(j.x0, j.x1, k), lerp(j.y0, .75, k) + Math.sin(k * Math.PI) * 1.8, .3); j.m.rotation.set(j.t * 5, j.t * 4, j.t * 3);
    if (!spot || j.t > spot.t) spot = j;
    if (k < 1) continue;
    j.alive = false; j.m.visible = false; const near = Math.abs(p.x - j.x1) < .85 && p.y < 1.3;
    if (near && isPerfect(TUNE.perfectJunk)) { // 接住
      p.junk[j.i] = true; perfect({ word: '接住！', noBounce: true }); X.hud.junk(p.junk); X.hud.pop(['映像管螢幕', '滾輪滑鼠', '點陣印表機'][j.i] + '　到手', 'good', p.x, 2.9); snd('catch', 'cof');
      if (p.junk.every(Boolean)) { p.noPack = 0; p.en = 100; X.hud.card('拼裝工作站', touch ? '長按 攻擊，馬上放大絕' : '長按 空白鍵，馬上放大絕', '集滿三件舊設備', 1.6); snd('assemble', 'full'); X.fx.ring(p.x, 1.2, .6, 5, .5, '#FFBE2E'); X.st.cheer(5); }
    } else {
      snd('junk_break', 'smash', .7); shake(.22); X.fx.cubes.emit(j.x1, .4, .3, ['#D8CFB4', '#8E8A7C', '#7CF29A', '#33353E'], 16, { dy: .8, v: 6, s: .12 });
      if (near) hurt({ dmg: 9, dir: Math.sign(j.x1 - j.x0) || 1, text: '被舊設備砸到　FPS −9' });
    }
  }
  X.fx.spot.visible = !!spot; if (spot) { X.fx.spot.position.set(spot.x1, .03, 0); X.fx.spot.scale.setScalar(2.6 - 1.4 * spot.t / spot.d); }
}
function toss() {
  const J = X.fx.junk, free = J.filter(j => !j.alive), j = free.find(o => !p.junk[o.i] && o !== X.lastJunk) || free[0]; if (!j) return;
  X.lastJunk = j; Object.assign(j, { alive: true, t: 0, d: 1.0, x0: b.x + b.face * .6, y0: 2.5, x1: clamp(p.x + p.vx * .3, -F.half, F.half) }); j.m.visible = true; snd('toss', 'whoosh');
}
function confiscate() { // 退回章：沒收一件裝備
  if (p.noPack <= 0) { p.noPack = 8; X.hud.pop('背包被退回，換舊電扇：能量暫停', 'bad', p.x, 2.9); } else { p.noShoes = 6; X.hud.pop('鞋子也被退回：變慢', 'bad', p.x, 2.9); }
  snd('confiscate', 'drop'); X.fx.cubes.emit(p.x - p.face * .4, 1.2, .2, ['#E2392A', '#FFBE2E', '#fff'], 16, { dy: 1, v: 7, s: .15 });
}
function cutBudget() { if (p.cuts >= 3) return; const from = p.max; p.cuts++; p.max -= 9; X.hud.cut(from, p.max); p.hp = Math.min(p.hp, p.max); snd('bar_drop', 'drop'); X.hud.pop('血條被剪掉一截', 'bad', p.x, 2.8); }

/* ================= AI 分身 ================= */
const ONLY = [b];
function glitch(x, n = 18) { X.fx.cubes.emit(x, 1.5, .4, ['#19F0FF', '#FF2FC0', '#fff'], n, { dy: .2, v: 5, sp: 1.2, s: .16, l: .45, g: 0 }); X.fx.ring(x, 1.5, .5, 3, .25, '#19F0FF'); }
function cloneStart() {
  const k = F.half / 6, spots = [-4.6, -1.7, 1.7, 4.6].map(x => x * k).sort((a, c) => Math.abs(c - p.x) - Math.abs(a - p.x)).slice(0, 3).sort(() => Math.random() - .5);
  ents = [{ real: true, x: b.x }, { fake: true, c: clones[0], x: b.x }, { fake: true, c: clones[1], x: b.x }];
  // 洗牌三次，最後停在 spots
  ents.forEach((e, i) => { e.i = i; e.alive = true; e.path = [b.x, spots[(i + 1) % 3], spots[(i + 2) % 3], spots[i]]; e.t = -1; e.hop = 0; if (e.c) { e.c.g.visible = true; e.c.pose('idle'); } });
  X.cloneOn = true; X.cloneReady = false; ct = 0; order = [0, 1, 2].sort(() => Math.random() - .5); if (order[0] === 0) order.push(order.shift()); act3 = 0; glitch(b.x, 30); snd('clone_in', 'clone'); X.hud.flash('#19F0FF', .35, .2); shake(.3);
}
function cloneStep(dt) {
  ct += dt;
  const SH = .27;
  for (const e of ents) if (e.alive) {
    if (ct < SH * 3) { const k = ct / SH, i = Math.floor(k), q = k - i; e.x = lerp(e.path[i], e.path[i + 1], q * q * (3 - 2 * q)); }
    else if (!X.cloneReady && e === ents[0]) { X.cloneReady = true; ents.forEach(o => { o.x = o.path[3]; }); snd('clone_ready', 'reveal'); }
    if (e.t >= 0) { // 這一個正在出手
      const was = e.t; e.t += dt; const f = p.x < e.x ? -1 : 1;
      if (e.t < .45 && Math.abs(p.x - e.x) > 1.9) e.x += f * 4.4 * dt;
      if (e.real) b.hitting = Math.max(.01, 1.3 - e.t);
      if (was < .68 && e.t >= .68) {
        const x = e.x + f * 1.5; snd('phone_slam', 'thud'); shake(.3); X.fx.ring(x, .05, 0, 4, .36, e.real ? '#fff' : '#19F0FF', true);
        if (Math.abs(p.x - e.x) < 2.7 && p.y < 1.3) { const r = hurt({ dmg: 9, dir: f, noBounce: !e.real, text: 'FPS −9' }); if (r === 'perfect' && e.fake) { burst(e); X.hud.pop('退件：六根手指', 'good', e.x, 2.8); } if (r === 'perfect' && e.real) return; }
      }
      if (e.t > 1.3) { e.t = -1; if (e.real) b.hitting = 0; }
    }
  }
  if (X.cloneReady && ct > 1.7 + act3 * 1.6 && act3 < 3) { const e = ents[order[act3++]]; if (e.alive) e.t = 0; }
  if (ents[0]) b.x = ents[0].x;
  if (X.cloneReady && !ents.some(e => e.fake && e.alive) && b.act) { b.at = Math.max(b.at, 7.25); }
}
function poseClones(t) {
  if (!X.cloneOn) return;
  for (const e of ents) if (e.fake && e.alive) { // 每秒 8 格，跟真人不一樣的地方
    const c = e.c, f = p.x < e.x ? -1 : 1, s8 = Math.floor(t * 8);
    c.pose(e.t >= 0 ? e.t < .14 ? 'idle' : e.t < .66 ? 'up1' : e.t < 1.1 ? 'slam' : 'idle' : (s8 >> 2) + e.i & 3 ? 'idle' : 'laugh');
    c.g.position.set(e.x, Math.abs(Math.sin(s8 * .8 + e.i)) * .05, 0); c.g.rotation.y = -f * YAW; c.g.scale.set(-f * BS, BS * (1 + Math.sin(s8) * .012), BS);
    const j = Math.sin(s8 * 12.9 + e.i * 5) * .05; c.noise.position.set(j, j * .6, 0); c.noise.material.color.set(s8 + e.i & 1 ? '#19F0FF' : '#FF2FC0'); c.noise.visible = !X.cloneReady || (s8 + e.i * 5) % 13 < 2; // 站定之後雜訊只偶爾閃一下
  }
}
function burst(e) { e.alive = false; e.c.g.visible = false; glitch(e.x, 40); snd('clone_pop', 'glitch'); shake(.3); }
function popFake(e) { // 打到假的：爆開，還附免責聲明
  burst(e); freeze(.1); X.hud.pop('內容由 AI 產生，可能有誤', 'big', e.x, 3.0); X.hud.pop('破綻：' + e.c.name, 'meh', e.x, .9);
  p.st = 'free'; hurt({ dmg: 6, dir: -p.face, guard: 'none', text: '打錯了　FPS −6' });
}
function cloneEnd() { X.cloneOn = false; b.hitting = 0; for (const e of ents) if (e.fake && e.alive) burst(e); ents = []; }
function nearest() { if (!X.cloneOn) return b; let r = b, d = 99; for (const e of ents) if (e.alive && Math.abs(e.x - p.x) < d) { d = Math.abs(e.x - p.x); r = e.real ? b : e; } return r; }
const targets = () => !X.cloneOn ? ONLY : X.cloneReady ? ents.filter(e => e.alive).map(e => e.real ? b : e) : [];
/* ================= GPU 大神（一場一次） ================= */
function summon() { if (F.godUsed || !F.live || F.seq || F.lost || b.hp <= 0) return; F.godUsed = true; play('summon'); }
function godStep(sim, real) {
  if (!(F.godT > 0)) { if (!F.godUsed && !F.godTip && F.live && p.hp < 40) { F.godTip = true; X.hud.god('call'); X.hud.hint(['E'], ['召喚'], '快撐不住了，召喚 GPU 大神', 2.6, true); } return; }
  F.godT -= real; X.fx.rays.material.opacity = .3; if (b.st !== 'worship' && b.st !== 'lock') worship();   // 放完大絕之後繼續跪
  p.glow = .045 + Math.sin(F.real * 14) * .03; X.st.glow(6 + Math.sin(F.real * 9) * 2, '#FFBE2E', X.god.st.x, 2.8, -1.2);
  if (Math.random() < sim * 26) X.fx.cubes.emit(p.x + (Math.random() - .5) * 1.4, .2, .6, ['#FFBE2E', '#FFF3C8'], 1, { dy: 1, v: 3.4, sp: .2, s: .1, l: .6, g: 0 });
  X.hud.inv(F.godT / GOD, Math.ceil(F.godT)); if (F.godT <= 0) endGod();
}
function endGod() { if (!F.godUsed || F.godT === undefined) return; F.godT = undefined; p.glow = 0; p.inv = Math.max(p.inv, .5); X.god.hide(); X.fx.rays.visible = false; X.st.glow(0, '#FFBE2E', 0, 0, 0); X.st.light(1, 3); X.hud.inv(0); snd('god_bye', 'orb'); wake(); }
function clearShots() { endGod(); if (X.cloneOn) cloneEnd(); const fx = X.fx; for (const q of fx.pies) { q.alive = false; q.g.visible = false; } for (const j of fx.junk) { j.alive = false; j.m.visible = false; } fx.stamp.visible = fx.warn.visible = fx.spot.visible = fx.drawing.visible = fx.cord.visible = false; }

/* ================= 鏡頭 ================= */
const C = { want: null, now: [0, 1.9, 9, 0, 1.8, 0, 34], k: 0 };
X.cam = C;
function camera(dt) {
  const w = C.want, n = C.now, a = cam.aspect;
  if (w) { if (C.k) for (let i = 0; i < 7; i++) n[i] = damp(n[i], w[i], C.k, dt); }
  else {
    const nr = narrow(), sep = Math.abs(p.x - b.x), mid = clamp((p.x + b.x) / 2, -F.half * .66, F.half * .66), fov = nr ? 50 : 33, spread = X.cloneOn ? F.half * 1.75 : sep;
    const need = Math.max(nr ? 5.2 : 7.6, spread + (nr ? 2.5 : 4.6)), d = clamp(need / (2 * Math.tan(fov * Math.PI / 360) * a), nr ? 11 : 7.7, nr ? 21 : 13), k = 5.5;
    const cx = X.cloneOn ? 0 : mid - (b.talk && b.main && !nr ? Math.sign(b.x - n[0] || 1) * .85 : 0); // 主打嘲諷時讓出一邊放大字
    n[0] = damp(n[0], cx, k, dt); n[1] = damp(n[1], nr ? 3.0 : 1.62 + (d - 7.7) * .12, k, dt); n[2] = damp(n[2], d, k, dt);
    n[3] = damp(n[3], cx, k, dt); n[4] = damp(n[4], (nr ? 1.75 : 1.44 + (d - 7.7) * .1) + p.y * .12 + (b.chair ? .28 : 0), k, dt); n[5] = damp(n[5], 0, k, dt); n[6] = damp(n[6], fov, k, dt);
  }
  F.shake = Math.max(0, F.shake - dt * 1.9); F.kx = damp(F.kx, 0, 14, dt); F.punch = damp(F.punch, 0, 9, dt);
  const s = F.shake * F.shake * .34, r = F.real;
  const sx = Math.sin(r * 71) * s + F.kx, sy = Math.sin(r * 93 + 1) * s;
  cam.position.set(n[0] + sx, Math.max(.35, n[1] + sy), n[2]); cam.lookAt(n[3] + sx * .6, n[4] + sy * .6, n[5]);
  cam.rotateZ(Math.sin(r * 57) * s * .09);
  cam.fov = n[6] * (1 - F.punch * .055); cam.updateProjectionMatrix();
}

/* ================= 頭像 ================= */
function portraits() {
  const lens = new THREE.PerspectiveCamera(26, 1, .1, 30), size = 96, css = size / renderer.getPixelRatio(), fog = scene.fog, bg = scene.background, out = {};
  X.st.root.visible = false; X.fx.root.visible = false; scene.fog = null; const seen = hero.visible;
  const take = (color, x, y, z, ty) => { scene.background = new THREE.Color(color); lens.position.set(x, y, z); lens.lookAt(0, ty, 0); renderer.render(scene, lens); const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(canvas, 0, canvas.height - size, size, size, 0, 0, size, size); return c; };
  renderer.setScissorTest(true); renderer.setScissor(0, 0, css, css); renderer.setViewport(0, 0, css, css);
  hero.visible = true; hero.position.set(0, 0, 0); hero.rotation.set(0, 0, 0); hero.scale.setScalar(HS); X.hr.rig.pose('zero'); X.hr.rig.apply(); X.bo.g.visible = false; X.hr.scared(false);
  out.me = take('#9FE8DB', 1.1, 1.75, -3.1, 1.56);
  hero.visible = false; X.bo.g.visible = true; X.bo.g.position.set(0, 0, 0); X.bo.g.rotation.set(0, 0, 0); X.bo.rig.pose('zero'); X.bo.rig.apply(); X.bo.face.set({ jaw: 1, brow: 20 }); for (let i = 0; i < 20; i++) X.bo.face.update(.1); X.bo.show();
  out.b1 = take('#C9BDF2', -1.6, 2.4, -5.4, 2.14); X.bo.setLook(1); X.bo.face.set({ jaw: .1, brow: 16, lid: .2 }); for (let i = 0; i < 20; i++) X.bo.face.update(.1);
  out.b2 = take('#BFE3CF', -1.6, 2.4, -5.4, 2.14); X.bo.setLook(0); X.bo.show('phone');
  renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
  scene.fog = fog; scene.background = bg; X.st.root.visible = X.fx.root.visible = true; hero.visible = seen;
  return out;
}
const setFace = (k, c) => X.hud.faces[k].getContext('2d').drawImage(c, 0, 0);

/* ================= 合約 ================= */
export const FIGHT = {
  done: false, result: null, ownTouch: true,
  get musicFps() { return F.seq ? 50 : p.hp < 27 ? 60 : 90; },
  state: { F, p, b, I, X, startAct, play }, // 測試與機器人用

  start(lv) {
    if (saved) this.dispose();
    this.done = false; this.result = null;
    saved = { env: { ...env.now }, bend: U.uBend.value, hidden: scene.children.filter(o => !o.isLight && o !== hero).map(o => [o, o.visible]) };
    saved.hidden.forEach(([o]) => { o.visible = false; });
    U.uBend.value = 0; applyEnv(ENV); moveSun(0); cam.clearViewOffset();
    resetFight(Math.min(losses, 3)); if (narrow()) F.half = TUNE.halfNarrow;
    F.bossK *= lv?.bossK ?? 1; F.ease *= lv?.dmgK ?? 1; b.hp = b.max = b.max * (lv?.bossK ?? 1); // 難度
    X.env = ENV; X.env2 = ENV2;
    X.st = buildStage(); X.fx = buildFx(X.st.root); X.bo = buildBoss(); scene.add(X.bo.g); clones = buildClones(X.bo); for (const c of clones) X.st.root.add(c.g);
    X.hr = buildFighter(); X.god = buildGod(); X.cup = makeCup(X.st.root); X.fx.junk.forEach((j, i) => { j.i = i; });
    X.hud = buildHud({ onKey: (k, d) => this.input(k, d) });
    Object.assign(X, {
      cam: C, launchPie, breakPie, toss, confiscate, cutBudget, cloneStart, cloneStep, cloneEnd, popFake, nearest, targets, clearShots, cloneOn: false, cloneReady: false, target: b, lastJunk: null,
      special() { play('rtx'); }, summon, relight: () => X.st.relight(), music: id => audio.music(id), finish: r => this.finish(r),
      keys(sec) { X.hud.keys(touch ? [['◀ ▶', '走'], ['跳', '跳'], ['蹲', '蹲＝防禦'], ['攻擊', '出拳']] : [['← →', '走'], ['↑', '跳'], ['↓', '蹲＝防禦'], ['空白鍵', '出拳'], ['E', '召喚大神']], '方向連按兩下可以衝刺，能閃過他', sec); },
    });
    X.fx.hideAll(); hookReact();
    faceP = portraits(); setFace('me', faceP.me); setFace('boss', faceP.b1);
    C.want = null; C.now = [0, 1.9, 9, 0, 1.8, 0, 34];
    p.yaw = b.yaw = YAW; p.flip = p.face; b.flip = b.face;
    X.hud.form('第一型態　願景型', 1); if (losses) F.note = true;
    this.release = () => { for (const k of 'lrudf') press(k, false); };
    addEventListener('blur', this.release);
    // 先編譯材質、上傳貼圖，招式第一次出現時才不會頓一下
    renderer.compile(scene, cam); scene.traverse(o => { const t = o.material?.map; if (t) renderer.initTexture(t); });
    play('intro'); this.update(0); camera(0);
  },

  input(a, down) { if (down && canSkip()) { skip(); return; } if (a === 'g') { if (down) summon(); return; } if (F.seq && down) { I[a] = true; if (a === 'f') I.hold = 0; return; } press(a, down); },

  update(dt, real = dt) {
    if (!saved || this.done) return;
    real = Math.min(real, .05); F.real += real;
    let sim = real * F.slow;
    if (F.stop > 0) { F.stop -= real; sim = 0; }
    if (!F.seq && F.slowT > 0) { F.slowT -= real; if (F.slowT <= 0) F.slow = 1; }
    F.t += sim;
    if (F.seq) stepSeq(real);
    else {
      F.time += real;
      if (F.live) { F.clock = Math.min(60, F.clock + sim * TUNE.clock); }
      stepPlayer(sim); if (!F.seq) godStep(sim, real); if (!F.seq) stepBoss(sim); if (!F.seq) stepShots(sim);
      if (!F.seq) {
        if (F.lost) { losses++; play('lose'); }
        else if (b.hp <= 0) play(F.phase === 1 ? 'phase2' : 'win');
        else if (F.clock >= 60) play('timeup');
      }
      if (F.note && F.t > .5 && F.live) { F.note = false; X.hud.pop('老闆也加班到累了，血量變少', 'good', b.x, 3.2); }
      if (F.combo) { F.comboT -= sim; if (F.comboT <= 0) comboEnd(); }
      if (p.noPack > 0 || p.noShoes > 0 || F.lostText) { const lost = [p.noPack > 0 && `背包審核中 ${Math.ceil(p.noPack)}`, p.noShoes > 0 && `鞋子審核中 ${Math.ceil(p.noShoes)}`].filter(Boolean).join('　'); if (lost !== F.lostText) { F.lostText = lost; X.hud.lost(lost); } }
      if (F.dark) { const j = .8 + Math.sin(F.real * 31) * .1; X.st.glow((p.noPack > 0 ? 3 : 9) * j, '#8CF7DE', p.x - p.face * .5, p.y + 1.2, .9); } else if (F.wasDark) X.st.glow(0, '#fff', 0, 0, 0); F.wasDark = F.dark;
    }
    if (b.lowT > 0) { b.lowT -= sim; if (b.lowT <= 0) { X.bo.setLow(false); X.fx.cubes.emit(b.x, 1.8, .4, ['#E3A47E', '#fff', '#46507A'], 24, { v: 6, dy: .4 }); snd('hi_poly', 'pop'); } }
    this.show(sim, real);
    if (F.phase === 2 && faceP.b2) { setFace('boss', faceP.b2); faceP.b2 = null; }
  },

  show(sim, real) { // 只動畫面，不動規則
    animPlayer(sim, real); animBoss(sim, real); poseClones(F.t);
    if (F.moodT > 0) { F.moodT -= real; if (F.moodT <= 0) F.mood = F.combo > 5 ? 1.8 : 1; }
    X.god.update(real, F.real, F.godT > 0 && narrow() ? (p.x + b.x) / 2 - Math.sign(b.x - p.x || 1) * 1.5 : X.god.st.x);
    X.st.update(real, F.real, F.mood); X.fx.update(F.stop > 0 ? real * .12 : F.seq ? real * Math.max(F.slow, .3) : sim);
    X.hud.bars(p.hp, p.max, p.en, b.hp / b.max, real); X.hud.clock(F.clock);
    HEAD.set(b.x, 3.15 + (b.y || 0) - (b.pin === 'kneel' || b.pin === 'look' || b.pin === 'sign1' || b.st === 'worship' ? .35 : b.plop ? .5 : 0), .5); FOE.set(b.x, 3.0, .5); X.hud.update(real, HEAD, FOE);
  },
  idle(dt) { if (saved) { F.real += dt; F.t += dt; this.show(dt, dt); } }, // 結算畫面後面繼續呼吸
  camera(dt) { if (saved) camera(dt); },

  finish(r) {
    const win = r === 'win', fps = Math.max(0, Math.ceil(p.hp)), left = Math.max(0, 60 - F.clock);
    if (win) losses = 0;
    this.result = { score: Math.round((win ? 3000 + fps * 40 + left * 60 : 0) + F.dmg * 3 + F.parry * 250 + F.best * 60), time: F.time, hits: F.hits, fps, parry: F.parry, combo: F.best };
    this.done = r;
  },

  dispose() {
    if (!saved) return;
    removeEventListener('blur', this.release);
    for (const k of 'lrudf') press(k, false);
    X.hud.dispose(); X.god.dispose(); X.hr.dispose(); clones.forEach(c => c.dispose()); clones = []; ents = []; X.fx.dispose(); X.bo.g.removeFromParent(); X.bo.dispose(); X.st.dispose();
    saved.hidden.forEach(([o, v]) => { o.visible = v; });
    U.uBend.value = saved.bend; applyEnv(saved.env); saved = null; C.want = null;
    renderer.renderLists?.dispose?.();
  },
};
const HEAD = new THREE.Vector3(), FOE = new THREE.Vector3();
