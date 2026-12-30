// 主角：模型與換裝、操作（換道／跳／滑鏟／蹬牆／減面）、跑步動畫。手感數值凍結。
import { THREE, scene, LW, D2R, blockMat, boxes, clamp, lerp, damp, ez, puff } from './engine.js';
import { S, P, opt, obs, store, addFps, pop, bossSay, stage } from './state.js';
import { HD, NAMES } from './models.js';
import { sfx } from './audio.js';
import { mixc, HAIR, GLASS, FACE, BODY, OPTS, PRE } from './wardrobe.js';

/* ---------- 骨架 ---------- */
export const hero = new THREE.Group(), R = {}, MH = blockMat({ wave: false });
scene.add(hero);
const PARTS = {};
{
  const blank = new THREE.BufferGeometry();
  const skin = g => { const m = new THREE.Mesh(blank, MH); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const bone = (n, parent, pp) => { const g = new THREE.Group(), p = HD[n].p; g.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]); PARTS[n] = skin(g); parent.add(g); R[n] = g; return p; };
  R.root = new THREE.Group(); hero.add(R.root);
  const o = [0, 0, 0];
  bone('pelvis', R.root, o);
  const t = bone('torso', R.root, o);
  bone('loose', R.torso, t); bone('head', R.torso, t);
  R.face = skin(R.head); R.face2 = skin(R.head); R.face2.visible = false;
  for (const k of ['L', 'R']) {
    const a = bone('th' + k, R.root, o), b = bone('kn' + k, R['th' + k], a);
    bone('ft' + k, R['kn' + k], b);
    const c = bone('ua' + k, R.torso, t);
    bone('el' + k, R['ua' + k], c);
  }
  R.gl = skin(R.head); R.gl.receiveShadow = false;
  hero.scale.setScalar(1.12);
}

/* ---------- 換裝 ---------- */
export const me = { who: store.get('mtjy-who', 'f'), mine: { ...PRE.f[1], hair: 'pony', hc: '#3E6FD0', shirt: '#F2D27A', pack: '#8A4FD0', ...store.get('mtjy-mine', {}) } };
for (const k in me.mine) if (OPTS[k] ? !OPTS[k][1][me.mine[k]] : !/^#[0-9a-f]{6}$/i.test(me.mine[k])) me.mine[k] = PRE.f[1][k];
if (!PRE[me.who] && me.who !== 'x') me.who = 'f';
export const cfgOf = w => w === 'x' ? me.mine : PRE[w][1];

export function dress(c) {
  const map = {}, hood = c.hair === 'hood', h = c.hc, k = mixc(c.hc, -.22);
  const C = (n, hex, m = map) => { const i = NAMES.indexOf('ch_' + n); if (i >= 0) { const q = new THREE.Color(hex); m[i] = [q.r, q.g, q.b, 0]; } };
  C('hair', h); C('hair2', k);
  C('skin', c.skin); C('skin2', mixc(c.skin, -.16));
  C('shirt', hood ? '#F2F7FA' : c.shirt); C('shirt2', hood ? '#D5E3EC' : mixc(c.shirt, -.14));
  C('pants', hood ? '#E8F0F5' : c.pants); C('pants2', hood ? '#C9DAE5' : mixc(c.pants, .16));
  C('red', c.pack); C('red2', mixc(c.pack, -.28));
  const put = (m, list, colors = map) => { m.geometry.dispose(); m.geometry = boxes(list, colors); };
  for (const n in PARTS) if (n !== 'head' && n !== 'torso') put(PARTS[n], HD[n].b);
  put(PARTS.torso, [...HD.torso.b, ...BODY[c.body][1](h, k, hood ? { ...c, shirt: '#F2F7FA' } : c)]);
  put(R.face, HD.face.b); put(R.face2, HD.face2.b);
  // 眼鏡可以跟背包同色，也可以是黑框
  const gl = GLASS[c.glass], glist = gl[1](), gmap = { ...map };
  if (gl[2]) C('red', gl[2], gmap);
  R.gl.visible = glist.length > 0;
  if (glist.length) put(R.gl, glist, gmap);
  put(PARTS.head, [...HD.head.b, ...HAIR[c.hair][1](h, k), ...HD.headset.b, ...(hood ? [] : FACE[c.face][1](h, k))]);
}
dress(cfgOf(me.who));

/* ---------- 操作 ---------- */
const jv = () => 4 * P.jh / P.jt, jg = () => 8 * P.jh / (P.jt * P.jt);
export function act(a) {
  if (S.mode === 'intro' && S.introT < 2.4) S.introT = Math.min(S.introT, .02);
  if (S.mode !== 'run') return;
  if (a === 'l' || a === 'r') {
    const d = a === 'l' ? -1 : 1;
    if (S.wall) { if (d !== S.wall) endWall(0); return; }
    if (S.lane === d) { // 已經在最邊：有牆就蹬
      const w = obs.find(o => o.wall === d && S.s > o.s - 1.6 && S.s < o.s + o.len - 2.5);
      if (w) {
        S.wall = d; S.wallD = clamp((w.s + w.len - S.s) / S.v, .35, 1.25); S.wallT = 0; S.slide = 0; S.ground = false; S.vy = 0; S.wy = S.y;
        sfx.jump(); addFps(2); pop('補貼圖 +2');
      }
      return;
    }
    S.lane += d; S.fromX = S.x; S.lx = 0; sfx.lane();
  }
  if (a === 'u') S.jbuf = .12;
  if (a === 'd') S.sbuf = .15;
  if (a === 'f') decimate();
}
function endWall(up) { S.wall = 0; S.fromX = S.x; S.lx = 0; S.vy = up; S.ground = false; }

export const pulse = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.5, 1.6, .1)), new THREE.LineBasicMaterial({ color: '#FF2FC0' }));
pulse.visible = false;
scene.add(pulse);
function decimate() {
  if (S.finale && !S.finaleDone && S.finale.onDecimate?.()) return;
  if (S.lockFix > 0) { sfx.locked?.(); pop('等它轉完……', 'bad'); return; }
  if (S.cd > 0) return;
  S.cd = .8;
  const w = S.wall ? S.wall : S.lane;
  let best = null;
  for (const o of obs) if ((o.fix && !o.done || o.word) && !o.dead && !o.kn && o.s > S.s + .4 && o.s < S.s + 16 && Math.abs(o.x - w * LW) < 1.1 && (!best || o.s < best.s)) best = o;
  pulse.visible = true; pulse.userData = { t: 0, to: best ? best.s - S.s : 14, x: S.x };
  if (best) S.fq.push({ o: best, perf: best.s - S.s < S.v * .62, t: .07 });
  else if (stage() >= 1 && S.muteCd <= 0 && S.s > S.T0 - 14) { S.mute = 3; S.muteCd = 9; S.cd = 1.2; bossSay('……', 3); pop('老闆在回訊息，停 3 秒', 'top'); sfx.fix(false); }
  else sfx.miss();
}

export function move(dt) {
  if (S.wall) {
    S.wallT += dt;
    const k = S.wallT / S.wallD;
    S.x = damp(S.x, S.wall * 2.72, 18, dt);
    S.y = damp(S.y, 1.15 + .45 * Math.sin(Math.min(1, k) * Math.PI), 14, dt);
    if (Math.random() < dt * 30) puff(S.wall * 3.1, S.y + .2, -S.s, ['#F0E4C6', '#FF2FC0'], { v: 1, up: 1 });
    if (S.jbuf > 0) { S.jbuf = 0; endWall(jv() * .85); sfx.jump(); } else if (k >= 1) endWall(2.5);
  } else {
    S.lx = Math.min(1, S.lx + dt / P.lt);
    S.x = lerp(S.fromX, S.lane * LW, 1 - (1 - S.lx) ** 2.2);
    if (S.ground) S.coy = .09;
    if (S.jbuf > 0 && (S.ground || S.coy > 0)) { S.vy = jv(); S.ground = false; S.coy = 0; S.jbuf = 0; S.slide = 0; sfx.jump(); puff(S.x, .1, -S.s, '#F7EFD9', { n: 5, v: 2, up: 1.5 }); }
    if (S.sbuf > 0) { if (!S.ground) S.vy = Math.min(S.vy, -jv() * 1.35); else if (S.slide <= .1) { S.slide = P.st; S.sbuf = 0; sfx.slide(); } }
    if (!S.ground) {
      S.vy -= jg() * dt; S.y += S.vy * dt;
      if (S.y <= 0) { S.y = 0; S.vy = 0; S.ground = true; S.land = 1; sfx.land(); puff(S.x, .1, -S.s, '#F7EFD9', { n: 6, v: 2.5, up: 1.5 }); }
    }
    if (S.slide > 0) { S.slide -= dt; if (Math.random() < dt * 40) puff(S.x, .08, -S.s, ['#F7EFD9', '#FFB627'], { v: 1.4, up: 2, s: .07, l: .35 }); }
  }
  S.ph += dt * (9 + S.v * .62);
}

/* ---------- 動畫 ---------- */
const set = (n, x = 0, y = 0, z = 0, k = 1) => { const r = R[n].rotation; r.x = lerp(r.x, x * D2R, k); r.y = lerp(r.y, y * D2R, k); r.z = lerp(r.z, z * D2R, k); };
const pose = (k, list) => { for (const [n, x, y, z, kk = k] of list) set(n, x, y, z, kk); };
export function anim(dt) {
  const m = S.mode, p = S.ph, s = Math.sin(p), c = Math.cos(p), k = 1 - Math.exp(-22 * dt);
  hero.position.set(S.x, S.y, -S.s + S.pull - (m === 'dead' ? .85 * clamp(S.endT / .5, 0, 1) : 0));
  hero.visible = !(S.inv > 0 && m === 'run' && Math.floor(S.t * 18) % 2 && S.stun <= .3 && !opt.god);
  const scared = m === 'title' || m === 'intro' || S.bossT > 0 || S.fps < 45 || S.stun > 0 || !!S.grab;
  R.face.visible = !scared; R.face2.visible = scared;
  const suit = S.white > 1.2 || S.white > 0 && Math.floor(S.t * 12) % 2; // 無塵衣：全身發白，快結束時閃爍
  MH.emissive.setScalar(suit ? .55 : 0);
  let ry = 0;
  if (m === 'dead') { // 被拎起來，腳還在跑
    const sq = Math.sin(S.t * 15);
    hero.rotation.y = damp(hero.rotation.y, -.15, 6, dt); hero.rotation.z = 0;
    R.root.rotation.x = lerp(R.root.rotation.x, 0, k);
    pose(k, [['torso', 6, 0, Math.sin(S.t * 3) * 6], ['head', 6, 0, 0], ['thR', sq * 50, 0, 0, 1], ['knR', -40, 0, 0], ['thL', -sq * 50, 0, 0, 1], ['knL', -40, 0, 0], ['uaR', 150, 0, 24], ['elR', 20, 0, 0], ['uaL', 150, 0, -24], ['elL', 20, 0, 0]]);
  } else if (m === 'fin' && S.v < 1.5) { // 喘氣
    const b = Math.sin(S.t * 7) * 4;
    pose(k, [['torso', -34 + b, 0, 0], ['head', 22 - b, 0, 0], ['thR', 14, 0, 0], ['knR', -20, 0, 0], ['ftR', 0, 0, 0], ['thL', 14, 0, 0], ['knL', -20, 0, 0], ['ftL', 0, 0, 0], ['uaR', 66, 0, 10], ['elR', 10, 0, 0], ['uaL', 66, 0, -10], ['elL', 10, 0, 0]]);
    ry = -.03;
    R.root.rotation.x = lerp(R.root.rotation.x, 0, k);
    hero.rotation.y = damp(hero.rotation.y, S.x > 0 ? .22 : -.22, 5, dt);
  } else if (S.slide > 0) {
    hero.rotation.y = 0; ry = .14;
    R.root.rotation.x = lerp(R.root.rotation.x, 62 * D2R, k);
    pose(k, [['torso', -26, 0, 0], ['head', -30, 0, 0], ['thR', 26, 0, 6], ['knR', -8, 0, 0], ['thL', 52, 0, -6], ['knL', -74, 0, 0], ['uaR', -40, 0, 46], ['elR', 30, 0, 0], ['uaL', -30, 0, -52], ['elL', 24, 0, 0]]);
  } else if (!S.ground && !S.wall && m === 'run') {
    const u = clamp(S.vy / jv(), -1, 1);
    hero.rotation.y = 0;
    R.root.rotation.x = lerp(R.root.rotation.x, 0, k);
    pose(k, [['torso', -20 - u * 8, 10, 0], ['head', 12 + u * 8, -8, 0], ['thR', 72, 0, 6], ['knR', -58, 0, 0], ['ftR', 10, 0, 0], ['thL', -46, 0, -4], ['knL', -40, 0, 0], ['ftL', -20, 0, 0], ['uaR', -58, 0, 40], ['elR', 36, 0, 0], ['uaL', 120, 0, -30], ['elL', 30, 0, 0]]);
  } else { // 跑步；老闆越近越常回頭看
    const lean = m === 'run' || m === 'title' || m === 'intro' || m === 'select' ? 1 : 0;
    hero.rotation.y = 0;
    R.root.rotation.x = lerp(R.root.rotation.x, 0, k);
    ry = Math.abs(c) * .1 - .02 - S.land * .12;
    set('torso', -17 * lean - 3 * Math.abs(s), s * 13, 0); set('pelvis', 0, -s * 9, 0);
    S.lookT -= dt;
    if (S.lookT <= 0) { S.lookT = S.fps >= 60 ? 6 : S.fps >= 30 ? 3 : 1.7; S.look = .55; }
    S.look = Math.max(0, S.look - dt);
    const lk = m === 'run' ? ez(Math.min(1, Math.min(S.look, .55 - S.look) / .12)) : 0;
    set('head', (11 + 4 * Math.abs(c)) * (1 - lk), -s * 9 + lk * 128, 0);
    if (S.pull > .1) set('torso', 4, s * 8, 0);
    for (const [n, q] of [['R', p], ['L', p + Math.PI]]) { set('th' + n, 12 + Math.sin(q) * 62); set('kn' + n, -18 - 62 * Math.max(0, Math.cos(q))); set('ft' + n, Math.sin(q) * 16); }
    set('uaR', -s * 70 + 6, 0, 16); set('elR', 56); set('uaL', s * 70 + 6, 0, -16); set('elL', 56);
    if (S.stun > 0) { set('uaR', 150 + s * 30, 0, 40); set('uaL', 150 - s * 30, 0, -40); }
  }
  R.root.position.y = ry;
  R.loose.rotation.set(Math.sin(p * 2) * .05, Math.sin(p) * .09, Math.sin(p * 1.3) * .05);
  const tilt = S.wall ? S.wall * 52 * D2R : clamp((S.lane * LW - S.x) * -.16, -.3, .3);
  hero.rotation.z = damp(hero.rotation.z, m === 'run' ? tilt : 0, 14, dt);
  if (pulse.visible) {
    const u = pulse.userData;
    u.t += dt * 4.5;
    pulse.position.set(u.x, .8, -S.s - u.t * Math.max(2, u.to)); pulse.scale.setScalar(1 + u.t * .25);
    if (u.t >= 1) pulse.visible = false;
  }
}
