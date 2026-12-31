// 物件種類登記、生成、每格更新與碰撞。新種類用 register(代碼, 定義) 加進來（介面見 SPEC.md）。
import { THREE, scene, LW, MB, MB16, MBfix, MCjump, MCslide, MCdodge, MCmag, MCfix, clamp, rnd, mesh, puff } from './engine.js';
import { S, P, G, KINDS, obs, add, remove, addFps, pop, hit, bossSay, emit } from './state.js';
import { sfx } from './audio.js';
import { hintOn } from './lesson.js';
export { KINDS };

export function register(code, def) { KINDS[code] = def; }
const dual = (o, gb, gc, mc, mb = MB) => { o.g.add(mesh(gb, mb), mesh(gc, mc, false)); };

/* ---------- 灰盒既有的種類 ---------- */
register('h', { name: '護欄', faces: '8,192', make(o) { dual(o, G.hurdle, G.hurdleC, MCjump); o.top = .55; o.n = 'h'; } });
for (const n of [1, 2, 3]) register('b' + n, {
  name: '懸臂管線', faces: '21,504',
  make(o) { dual(o, G['beam' + n], G['beamC' + n], MCslide); o.hw = n * LW / 2 - .1; o.n = 'b'; o.beam = true; },
  test: (o, b) => !b.wall && Math.abs(o.x - b.x) <= o.hw + .24 && b.top > 1.02 && b.y < 1.85,
});
register('r', { name: '伺服器機櫃', faces: '416,000', make(o) { dual(o, rnd(o.s) > .5 ? G.rackO : G.rackO2, G.rackC, MCdodge); o.top = 2.6; o.d = .5; o.hw = .56; o.n = 'r'; } });
register('c', { name: '一疊沒合併的紙箱', faces: '98,304', make(o) { dual(o, G.stack, G.stackC, MCdodge); o.top = 1.7; o.d = .55; o.hw = .65; o.n = 'c'; } });
register('x', {
  name: '一顆螺絲', faces: '32,768', miss: '漏修一顆螺絲 −3',
  make(o) { const m = mesh(G.screwC, MCfix); m.position.y = .84; o.g.add(m); o.roll = m; o.top = 1.35; o.d = .7; o.n = 'x'; o.fix = true; },
  update(o, dt) { if (o.done) return; o.roll.rotation.x += dt * 4.4; o.g.position.y = Math.abs(Math.sin(S.t * 6 + o.s)) * .06; },
});
register('k', { // 一排五個綠勾勾，自己不佔位置
  make(o) {
    for (let i = 0; i < 5; i++) { add({ s: o.s - 3 + i * 1.6, k: 'k1', x: o.x, g: mesh(G.check, MBfix), y: .75, pick: true }); S.ckN++; }
    return false;
  },
});
register('k1', {
  update(o) { o.g.rotation.y = Math.sin(S.t * 3 + o.s) * .5; },
  onPick() { S.ck++; addFps(.35); S.score += 20; sfx.ck(); },
});
register('o', {
  make(o) { const w = Math.abs(o.lane) === 9; o.g.add(mesh(G.cup, MBfix)); if (w) o.x = Math.sign(o.lane) * 2.75; o.y = w ? 1.9 : .8; o.pick = true; },
  update(o) { o.g.rotation.y = S.t * 2.4; },
  onPick() { S.cof++; addFps(10); pop('咖啡 +10', 'top'); sfx.cof(); },
});
for (const [k, sd] of [['wl', -1], ['wr', 1]]) register(k, {
  make(o) {
    const arrow = mesh(sd < 0 ? G.arrL : G.arrR, MB);
    if (S.level?.theme === 'canyon' && G.server_wall) { // 機櫃峽谷：牆就是機櫃，6 公尺一段接兩段
      for (const z of [0, -6]) { const m = mesh(G.server_wall, MB); m.position.z = z; o.g.add(m); }
      o.g.add(mesh(G.wallPC, MCmag, false)); arrow.position.x = sd * -.1;
    } else dual(o, G.wallPB, G.wallPC, MCmag, MB16);
    o.g.add(arrow); o.x = sd * 3.25; o.wall = sd; o.len = 12; o.hw = 0;
  },
});

/* ---------- 生成 ---------- */
export function spawn([s, k, lane = 0, hint, arg]) {
  const def = KINDS[k];
  if (!def) { if (!spawn.warned?.[k]) { (spawn.warned ||= {})[k] = 1; console.log('還沒登記的種類', k); } return null; }
  const o = { s, k, x: lane * LW, lane, g: new THREE.Group(), hw: .72, d: .4, top: 1 };
  if (def.make?.(o, arg) === false) return null;
  if (o.fix) S.fixN++;
  add(o);
  if (hint) hintOn(o, hint);
  return o;
}

/* ---------- 減面命中 ---------- */
export function doFix(o, perf, auto) {
  if (o.done || o.dead || S.mode !== 'run') return;
  const def = KINDS[o.k], z = -o.s;
  if (def.onFix) { if (def.onFix(o, perf, auto) === false) return; } else toBlock(o, perf, auto);
  S.fixed++;
  if (perf) S.perfect++;
  S.poly = Math.max(12, S.poly - 3.1e6);
  addFps(perf ? 8 : 4);
  S.score += (perf ? 300 : 150) * (S.rtx > 0 ? 2 : 1);
  if (!auto) pop(perf ? '完美減面 +8' : '減面 +4', perf ? 'top' : '', o.x, 1.8, z);
  sfx.fix(perf);
  emit('fix', o);
  if (perf) emit('perfect', o);
}
// 變成方塊踏板，可以踩上去彈跳
export function toBlock(o, perf, auto) {
  const z = -o.s;
  o.done = true;
  scene.remove(o.g);
  o.g = new THREE.Group();
  o.bolt = mesh(G.boltB, MBfix); o.g.add(o.bolt);
  o.pt = 0; o.top = 0; o.g.position.set(o.x, 0, z);
  scene.add(o.g);
  puff(o.x, .8, z, ['#FF9A3C', '#2F9E8B', '#F7EFD9', '#FFB627'], { n: 26, v: 4, up: 6, s: .13 });
  if (perf && !auto) throwAtBoss(o.x, z);
}
export function throwAtBoss(x, z) { // 完美減面：拆下來的面往後飛，打到老闆
  S.stagger = .7;
  for (let i = 0; i < 12; i++) puff(x + (Math.random() - .5), .8, z, ['#BFC6CC', '#FF9A3C', '#F7EFD9'], { v: 1.4, up: 4, s: .16, l: .9, g: 9, fwd: -(S.v + 9) });
  bossSay('噢！', .9);
}

/* ---------- 每格更新 ---------- */
const body = { x: 0, y: 0, top: 0, vy: 0, slide: false, wall: 0, ground: true };
export function updObs(dt, idle) {
  body.x = S.x; body.y = S.y; body.top = S.y + (S.slide > 0 ? .7 : 1.45); body.vy = S.vy; body.slide = S.slide > 0; body.wall = S.wall; body.ground = S.ground;
  for (let i = obs.length - 1; i >= 0; i--) {
    const o = obs[i];
    if (!o) continue;
    const def = KINDS[o.k];
    let ds = o.s - S.s;
    if (ds < -(o.len || 0) - 7) { remove(o); continue; }
    if (o.kn) { // 被撞飛或被老闆踢開
      const k = o.kn, p = o.g.position, r = o.g.rotation;
      k.vy -= 22 * dt; p.x += k.vx * dt; p.y += k.vy * dt; p.z += k.vz * dt; r.x += k.rx * dt; r.z += k.rz * dt;
      continue;
    }
    if (def.update) {
      def.update(o, dt, ds, idle);
      if (obs[i] !== o) continue;
      if (o.kn) continue;
      o.g.position.x = o.x; o.g.position.z = -o.s; ds = o.s - S.s;
    }
    if (o.bolt && o.pt < 1) { o.pt = Math.min(1, o.pt + dt * 3.4); const k = 1 + Math.sin(o.pt * Math.PI * 3) * .3 * (1 - o.pt); o.g.scale.set(2 - k, k, 2 - k); }
    if (o.pick) {
      if (!idle && Math.abs(ds) < .7 && Math.abs(o.x - S.x) < .85 && Math.abs((o.y || 0) - S.y - .6) < 1.05) { def.onPick?.(o); emit('pickup', o); remove(o); }
      continue;
    }
    if (o.mark) { o.mark.position.y = o.my + Math.sin(S.t * 6) * .12; if (idle) o.mark.visible = false; }
    if (S.rtx > 0 && o.fix && !o.done && !def.noAuto && ds < 14 && ds > 3) doFix(o, true, true);
    if (!idle && !o.passed && ds < -o.d - .6) { o.passed = true; def.onPass?.(o); }
    if (idle || o.wall || o.dead) continue;
    if (!o.behind && !o.word && !o.beam && o.top > 1.2 && ds < -1.5 && S.bossGap > 5.5) mirrorOnly(o, true); // 高的東西過了就別擋鏡頭
    if (o.beam && ds < -.35) { o.g.position.y += dt * 26; if (o.g.position.y > 9) o.g.visible = false; continue; }
    if (!o.beam && !def.noSmash && ds < -Math.max(1.3, S.bossGap - .5) && S.mute <= 0 && S.rtx <= 0 && !o.done) { smash(o); continue; }
    if (o.fix && !o.done && ds < -1 && !o.miss) { o.miss = true; if (!S.stun && def.miss) { addFps(-3); pop(def.miss, 'bad'); } }
    if (Math.abs(ds) >= o.d + S.v * dt * .5 + .18) continue;
    if (o.done && o.bolt) { stepOn(o); continue; }
    if (def.test) { if (def.test(o, body)) hit(o); } else if (!S.wall && Math.abs(o.x - S.x) <= o.hw + .24 && S.y < o.top) hit(o);
  }
}
// 只留給後照鏡看（圖層 3），主鏡頭不畫。老闆很近時不藏，讓你看到東西被撞開
function mirrorOnly(o, b) { o.behind = b; o.g.traverse(c => c.layers.set(b ? 3 : 0)); }
function smash(o) { // 老闆把你躲過的東西撞開
  if (o.behind && o.s - S.s > -5) mirrorOnly(o, false);
  const k = clamp(1 - S.bossGap / 8, .15, 1);
  o.kn = { vx: (o.x >= S.x ? 1 : -1) * (3 + Math.random() * 4), vy: 6 + Math.random() * 3, vz: 3, rx: Math.random() * 8 - 4, rz: Math.random() * 8 - 4 };
  sfx.smash(k);
  S.shake = Math.max(S.shake, k * .3);
  puff(o.x, .7, -o.s, ['#FFB627', '#EFE7D3', '#3D6A9E'], { n: 9, v: 4, up: 5, s: .13 });
}
function stepOn(o) { // 踩到減面後的方塊，往上彈
  if (S.wall || Math.abs(o.x - S.x) > o.hw + .24 || S.y >= 1.05 || S.vy > .5 || o.used) return;
  o.used = true;
  S.y = Math.max(S.y, .9); S.vy = 4 * P.jh / P.jt * 1.18; S.ground = false; S.slide = 0; o.pt = 0;
  pop('踩方塊', '', S.x, 1.4, -o.s); sfx.jump(); S.score += 80;
}
