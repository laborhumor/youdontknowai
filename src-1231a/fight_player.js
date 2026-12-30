// 格鬥關主角：移動、三連段、飛踢、電源線掃腿、防禦、集氣；以及對應的動畫。
import { clamp, damp } from './engine.js';
import { hero, R } from './hero.js';
import { HS } from './fight_hero.js';
import { F, p, b, I, X, MV, TUNE, snd, hitBoss } from './fight_core.js';

export const YAW = Math.PI / 2 + .62;                    // 側身，但看得到臉
const DUST = ['#8FB7B2', '#C9D8E6'];
const go = (st, t = 0) => { p.st = st; p.t = t; };

/* ---------- 出招 ---------- */
function attack(name) {
  const m = MV[name]; p.mv = name; p.hit = false; go('atk'); I.fBuf = 0;
  // 自動貼近：差一點點就打得到的時候往前墊一步
  const d = X.target ? Math.abs(X.target.x - p.x) : Math.abs(b.x - p.x), want = m.low ? 2.1 : 1.45;
  p.vx = p.face * clamp((d - want) * 9, name === 'up' ? 1.5 : .8, d < 3 ? 6.5 : 2.2);
  snd(m.heavy ? 'swing_big' : m.low ? 'cord' : 'swing', 'whoosh');
  if (name === 'sweep') X.fx.cord.visible = true;
}
function kick() { p.mv = 'kick'; p.hit = false; go('kick'); I.fBuf = 0; p.vy = -5.5; p.vx = p.face * 7.4; snd('swing', 'whoosh'); }
function jump() { go('air'); I.uBuf = 0; p.vy = TUNE.jump; p.y = .02; p.vx *= .9; snd('jump'); X.fx.cubes.emit(p.x, .1, .3, DUST, 6, { dy: .3, v: 2.6, s: .1, l: .4 }); }
function dash(dir) { go('dash'); I.dashBuf = 0; p.dashDir = dir; p.dashCd = .42; p.inv = Math.max(p.inv, .2); snd('dash', 'whoosh'); X.fx.cubes.emit(p.x, .12, .3, DUST, 9, { dx: -dir, dy: .35, v: 5, s: .11, l: .4 }); }

// 判定：先打大餅，再打最近的目標（分身或本尊）
function strike(m) {
  if (p.hit) return;
  for (const q of X.fx.pies) if (q.alive && !q.gone) { const d = (q.x - p.x) * p.face; if (d > -.4 && d < m.reach + .55) { p.hit = true; X.breakPie(q); return; } }
  const list = X.targets(); let best = null, bd = 9;
  for (const t of list) { const d = (t.x - p.x) * p.face; if (d > -.55 && d < m.reach && d < bd) { bd = d; best = t; } }
  if (!best) return;
  p.hit = true;
  if (best.fake) { X.popFake(best); return; }
  const r = hitBoss(m);
  if (m.air) { go('air'); p.vy = 6.2; p.vx = -p.face * 3; p.mv = null; }
  return r;
}

export function stepPlayer(dt) {
  const s = p.st, dir = (I.r ? 1 : 0) - (I.l ? 1 : 0), slow = p.noShoes > 0 ? .55 : 1;
  p.t += dt; p.gT += dt;
  for (const k of ['inv', 'dashCd', 'noPack', 'noShoes']) p[k] = Math.max(0, p[k] - dt);
  for (const k of ['fBuf', 'uBuf', 'dashBuf']) I[k] = Math.max(0, I[k] - dt);
  if (X.hr.pack && p.noPack > 0) X.hr.setPack(false); else if (!X.hr.pack && p.noPack <= 0) { X.hr.setPack(true); X.hud.pop('背包領回來了', 'good', p.x, 2.4); }
  if (X.hr.shoes && p.noShoes > 0) X.hr.setShoes(false); else if (!X.hr.shoes && p.noShoes <= 0) { X.hr.setShoes(true); X.hud.pop('鞋子領回來了', 'good', p.x, 2.4); }

  // 集氣：能量滿時按住攻擊
  if (I.f && p.en >= 100 && (s === 'free' || s === 'atk' || s === 'guard' || s === 'charge')) {
    I.hold += dt;
    if (I.hold > .2 && s !== 'charge') { go('charge'); p.mv = null; X.fx.cord.visible = false; snd('charge_up', 'relief'); }
    if (s === 'charge' && I.hold > .5) { X.special(); return; }
  } else if (s === 'charge') go('free');

  if (s === 'free' || s === 'guard') {
    // 面向：平常永遠面向老闆；有分身時面向按的方向，或最近的那一個
    const near = X.target = X.nearest();
    if (X.cloneOn && dir) p.face = dir; else if (Math.abs(near.x - p.x) > .15) p.face = near.x > p.x ? 1 : -1;
    if (I.dashBuf > 0 && p.dashCd <= 0) dash(I.dashDir);
    else if (I.uBuf > 0) jump();
    else if (I.fBuf > 0) attack(I.d ? 'sweep' : 'j1');
    else if (I.d) { if (s !== 'guard') go('guard'); p.vx = damp(p.vx, 0, 14, dt); }
    else { if (s !== 'free') go('free'); p.vx = damp(p.vx, dir * (dir === p.face ? TUNE.walk : TUNE.back) * slow, 18, dt); if (dir) p.ph += dt * 13 * slow * (dir === p.face ? 1 : -1); }
  } else if (s === 'atk' && p.mv) { // 剛轉成集氣的那一格 mv 已清空
    const m = MV[p.mv];
    p.vx = damp(p.vx, 0, p.t < m.on ? 5 : 16, dt);
    if (p.t >= m.on && p.t < m.off) strike(m);
    if (p.st !== 'atk') return;
    if (p.t >= m.on && p.t - dt < m.on) swoosh(p.mv);
    if (p.mv === 'sweep') X.fx.cordAt(p.x + p.face * .5, p.face, clamp((p.t - .02) / .3, 0, 1), 2.35);
    if (p.t > m.link && I.fBuf > 0) { if (I.d) attack('sweep'); else if (m.next && p.hit) attack(m.next); else if (p.t > m.link + .08) attack('j1'); }
    else if (p.t > m.off) { if (I.dashBuf > 0 && p.dashCd <= 0) dash(I.dashDir); else if (I.uBuf > 0 && p.hit) jump(); else if (I.d && p.mv !== 'sweep') go('guard'); }
    if (p.st === 'atk' && p.t >= m.dur) { go('free'); X.fx.cord.visible = false; }
    if (p.st !== 'atk') X.fx.cord.visible = false;
  } else if (s === 'dash') {
    p.vx = p.dashDir * TUNE.dash * (p.noShoes > 0 ? .7 : 1);
    if (p.t > .1 && I.fBuf > 0) attack('j1');
    else if (p.t > .19) { go('free'); p.vx *= .35; }
  } else if (s === 'air' || s === 'kick') {
    if (s === 'air') { p.vx = damp(p.vx, dir * 4.6 * slow, 5, dt); if (I.fBuf > 0 && p.y > .35) kick(); }
    else if (p.t > .03) { if (p.t - dt <= .03) swoosh('kick'); strike(MV.kick); }
  } else if (s === 'hurt') { p.vx = damp(p.vx, 0, 7, dt); if (p.t > p.stun) go('free'); }
  else if (s === 'down') { p.vx = damp(p.vx, 0, p.y > 0 ? 1 : 6, dt); if (p.t > 1.28 && p.y <= 0) { go('free'); } }
  else if (s === 'parry') { p.vx = damp(p.vx, 0, 14, dt); if (I.fBuf > 0) attack('j1'); else if (p.t > .3) go(I.d ? 'guard' : 'free'); }
  else if (s === 'charge') p.vx = damp(p.vx, 0, 16, dt);

  if (p.y > 0 || p.vy > 0) {
    p.vy -= TUNE.grav * dt; p.y += p.vy * dt;
    if (p.y <= 0) {
      p.y = 0; p.vy = 0; X.fx.cubes.emit(p.x, .08, .3, DUST, 5, { dy: .25, v: 2.4, s: .09, l: .35 }); snd('land');
      if (p.st === 'air') go('free'); else if (p.st === 'kick') { go('free'); p.vx *= .4; }
    }
  }
  if (p.st !== 'atk' || p.mv !== 'sweep') X.fx.cord.visible = false;
  p.x += p.vx * dt;
  p.x = clamp(p.x, -F.half, F.half);
}

// 揮擊弧光
function swoosh(n) {
  const f = p.face, fx = X.fx;
  if (n === 'j1') fx.arc(p.x + f * .55, 1.35, .95, 1.05, .1, f, '#BFE4FF', { sy: .5, d: .16 });
  else if (n === 'j2') fx.arc(p.x + f * .5, 1.4, .95, 1.2, -.2, f, '#FFE08A', { sy: .6, d: .18 });
  else if (n === 'up') fx.arc(p.x + f * .35, 1.5, .9, 1.65, .2, f, '#FFFFFF', { d: .3 });
  else if (n === 'kick') fx.arc(p.x + f * .75, Math.max(.9, p.y + .35), .95, 1.15, -.6, f, '#FF9A5C', { d: .3, sy: .8 });
  else if (n === 'sweep') fx.arc(p.x + f * .9, .3, .8, 1.9, .5, f, '#FFBE2E', { d: .26, sy: .28 });
}

/* ---------- 動畫 ---------- */
const puffUp = (o, v, dt) => o.scale.setScalar(damp(o.scale.x, v, v > 1 ? 60 : 16, dt));
const TR = { j1: 'j1', j2: 'j2', up: 'up', sweep: 'sweep' };
export function animPlayer(dt, real) {
  const { rig } = X.hr, s = p.st, K = r => 1 - Math.exp(-r * dt), T = F.t;
  rig.clear();
  if (p.pin) rig.pose(p.pin, K(p.pinK || 16));                       // 過場指定姿勢
  else if (s === 'atk') rig.play(TR[p.mv], p.t, K(60));
  else if (s === 'free') {
    const v = Math.abs(p.vx);
    if (v > .5) { rig.pose('walk', K(22)); const q = Math.sin(p.ph), c = Math.cos(p.ph); rig.add('thR', q * 44); rig.add('thL', -q * 44); rig.add('knR', -34 * Math.max(0, c)); rig.add('knL', -34 * Math.max(0, -c)); rig.add('torso', 0, q * 8); rig.add('at', 0, Math.abs(c) * .05); }
    else { rig.pose('stance', K(16)); const q = Math.sin(T * 7); rig.add('at', 0, q * .018); rig.add('torso', q * 2); rig.add('uaR', q * 4); rig.add('uaL', -q * 4); }
  } else if (s === 'dash') rig.pose(p.dashDir === p.face ? 'dash' : 'back', K(40));
  else if (s === 'air') rig.pose(p.vy > 0 ? 'jump' : 'fall', K(18));
  else if (s === 'kick') rig.pose('kick', K(45));
  else if (s === 'guard') { rig.pose('guard', K(40)); rig.add('torso', Math.sin(T * 30) * .6); }
  else if (s === 'parry') rig.pose('parry', K(60));
  else if (s === 'hurt') rig.pose('hurt', K(50));
  else if (s === 'down') rig.play('down', p.t, K(30));
  else if (s === 'charge') { rig.pose('charge', K(24)); const j = Math.sin(F.real * 70) * 2.4; rig.add('torso', j); rig.add('uaR', j * 2); if (Math.random() < real * 50) X.fx.cubes.emit(p.x + (Math.random() - .5) * 1.8, .1, .3, ['#FFBE2E', '#FFF3C8'], 1, { dx: 0, dy: 1, v: 5, sp: .15, s: .1, l: .4, g: -6 }); }
  else rig.pose('stance', K(14));
  rig.add('head', 0, -17);                                           // 頭多轉一點給鏡頭看
  rig.add('loose', Math.sin(T * 6) * 3, Math.sin(T * 3) * 4 - p.vx * p.face * 1.5);
  rig.apply();

  // 打擊那幾格把拳頭（腳）放大，剪影才有力
  const m = MV[p.mv], hot = (s === 'atk' && m && p.t > m.on - .03 && p.t < m.off + .05) || s === 'kick' || p.pin === 'jab1' || p.pin === 'hook1' || p.pin === 'up1' && F.seq?.name === 'rtx', big = hot ? p.pin || p.mv : '';
  puffUp(R.elR, big === 'j1' || big === 'jab1' ? 1.85 : big === 'up' || big === 'up1' ? 2.1 : big === 'sweep' ? 1.4 : 1, real);
  puffUp(R.elL, big === 'j2' || big === 'hook1' ? 1.9 : 1, real);
  puffUp(R.ftR, big === 'kick' ? 1.9 : 1, real);

  // 轉身：先朝鏡頭再轉過去，鏡像後剪影一致
  if (p.flip !== p.face) { p.flip = p.face; p.yaw = Math.PI * .98; }
  p.yaw = damp(p.yaw, p.yawTo ?? YAW, 16, dt || real * .2);
  const jit = F.stop > 0 && F.who === 1 ? Math.sin(F.real * 150) * .06 : 0;
  hero.position.set(p.x + jit, p.y, .55 + (p.z || 0));            // 主角永遠站在靠鏡頭這一側，不會被大頭擋住
  hero.rotation.set(0, -p.face * p.yaw, 0);
  const sq = s === 'dash' ? 1.08 : 1;
  hero.scale.set(p.face * HS, HS / sq, HS * sq);
  const lying = s === 'down' || p.pin;
  hero.visible = !(p.inv > 0 && !lying && s !== 'dash' && s !== 'parry' && !F.seq && Math.floor(F.real * 20) % 2);
  X.hr.scared(p.hp < 27 || s === 'hurt' || s === 'down' || p.pin === 'beat');
  const g = s === 'charge' ? .25 + Math.sin(F.real * 40) * .15 : p.en >= 100 ? .05 + Math.sin(F.real * 6) * .05 : 0;
  X.hr.tint(1, Math.max(g, p.glow || 0));
  X.hr.update(dt, F.t);
}
