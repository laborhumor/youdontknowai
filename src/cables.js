// 理線（cable routing）：cr 走線、cb 亂線。由 finales.js 帶進來，遊戲一開始就登記好。
//   cr 的資料：[距離, 'cr', 起始線道, 提示, [[0, 線道], [轉彎距離, 新線道], …, [總長, 終點線道]]]，±9 是牆面。
//   機器人與檢查工具：o.path 是上面那張表，o.laneAt(世界距離) 回傳那裡該在哪一道（±9＝要蹬牆）；線已走完回傳 null。
import { THREE, scene, LW, H, MBfix, MB, cadMat, boxes, cads, mesh, puff, clamp, rnd, ez } from './engine.js';
import { S, G, store, addFps, pop, bossSay, teach, emit } from './state.js';
import { register, throwAtBoss, toBlock } from './kinds.js';
import { sfx } from './audio.js';
import { def, coach, model, geo, label, sign, lateral, snd, COACH, seen } from './enemies.js';
import { cableLane } from './levels.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3();
const put = (im, i, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) => im.setMatrixAt(i, M4.compose(V.set(x, y, z), Q.setFromEuler(E3.set(rx, ry, rz)), SC.set(sx, sy, sz)));
const STR = ['#FF4F5E', '#FFC23D', '#5BE37D', '#3FC8FF', '#C58BFF'];           // 五色排線

/* ---------- 走線的四種零件，全部 instanced，每段 4 個 draw call ---------- */
const looseG = () => geo('crLoose', () => { // 還沒理的：五色發光線，微微亂翹
  const L = [[1.12, .03, 1.98, 0, .015, -1, '#10231F']]; STR.forEach((c, i) => { for (let k = 0; k < 2; k++) L.push([.17, .08, 1.0, (i - 2) * .19 + (rnd(i * 7 + k) - .5) * .1, .06 + rnd(i + k * 5) * .06, -.5 - k, c, .5]); }); return boxes(L);
});
const neatG = () => model('cable_bundle', () => boxes(STR.map((c, i) => [.1, .1, 2, (i - 2) * .105, .07, -1, c, .2])));
const strapG = () => geo('crStrap', () => boxes([[.86, .09, .3, 0, .3, 0, '#23242B'], [.1, .28, .3, -.4, .16, 0, '#23242B'], [.1, .28, .3, .4, .16, 0, '#23242B'], [.26, .04, .22, .2, .36, 0, '#FFFDF6', .3]]));
const messG = () => model('cable_mess_s', () => boxes(STR.map((c, i) => [.9, .08, .1, (rnd(i) - .5) * .4, .1 + i * .07, (rnd(i + 9) - .5) * .5, c])));
const N = { cell: 46, strap: 16 };

/* ---------- 插上去之後，整排機櫃燈一路亮過去 ---------- */
const LAMP = 100, lampG = boxes([[.05, .17, .85, 0, 0, 0, '#8CF7DE', 1.3]]), lamps = new THREE.InstancedMesh(lampG, MBfix, LAMP);
lamps.frustumCulled = false; lamps.count = 0; lamps.visible = false; scene.add(lamps);
let lampT = -1, lampAt = 0;
const lampX = { canyon: [4.18, [.2, 1.1, 2, 2.9]], factory: [5.9, [-.6, .1, .8, 1.5]], showroom: [2.95, [.3]] };
function lampsOn() { lampT = 0; lampAt = S.s; lamps.visible = true; }
function lampsTick(dt) { // 只有一條走線在場時會被呼叫，一格一次
  if (lampT < 0) return; lampT += dt; const [x, ys] = lampX[S.level?.theme] || lampX.factory; let n = 0;
  if (lampT < 2.8) for (let k = 0; k < 36 && n < LAMP; k++) for (const y of ys) for (const s of [-1, 1]) { if (n >= LAMP) break; const d = k * (ys.length > 1 ? 5 : 1.4) - 2, t = lampT - Math.max(0, d) / 62; if (t <= 0 || d > 62) continue; const pulse = t < .18 ? 1 + 2.2 * (1 - t / .18) : 1, fade = clamp((2.8 - lampT) / .5, 0, 1); put(lamps, n++, s * x, y, -(lampAt + d), 0, 0, 0, fade, fade * pulse, fade * (1 + (pulse - 1) * .4)); }
  else { lampT = -1; lamps.visible = false; }
  lamps.count = n; lamps.instanceMatrix.needsUpdate = true;
}

/* ================= cr：走線 ================= */
const spot = l => Math.abs(l) === 9 ? [Math.sign(l) * 3.02, 1.7] : [l * LW, .012];
function layout(path) { // 路徑表 → 一節一節的線
  const cells = [], L = path.at(-1)[0], add = c => cells.push(c);
  path.forEach(([d, l], i) => {
    if (i && path[i - 1][1] !== l) { // 直角轉彎：橫的一段，上下牆再加直的一段
      const a = path[i - 1][1], fx = Math.abs(a) === 9 ? spot(a)[0] : a * LW, tx = spot(l)[0], w = Math.abs(tx - fx), n = Math.max(1, Math.round(w / 1.7));
      for (let k = 0; k < n; k++) add({ d, x: fx + (tx - fx) * k / n, y: .012, ry: tx > fx ? -H : H, len: w / n });
      const up = Math.abs(l) === 9 ? l : Math.abs(a) === 9 ? a : 0; if (up) add({ d, x: spot(up)[0], y: .02, rx: H, rz: 0, len: 1.7 });
    }
    if (i === path.length - 1) return;
    const e = path[i + 1][0], n = Math.max(1, Math.round((e - d) / 2)), [x, y] = spot(l), wall = Math.abs(l) === 9 ? Math.sign(l) : 0;
    for (let k = 0; k < n; k++) add({ d: d + (k + .5) * (e - d) / n, z0: d + k * (e - d) / n, x, y, rz: wall ? wall * H : 0, len: (e - d) / n, tie: true });
  });
  let t = 0; for (const c of cells) if (c.tie) { c.strap = t++ % 2 === 0; } // 每兩節一條魔鬼氈：啪、啪、啪
  return { cells, L };
}
const portG = () => geo('crPort', () => boxes([[.16, 2.5, .2, -.98, 1.25, 0, '#EFE7D3'], [.16, 2.5, .2, .98, 1.25, 0, '#EFE7D3'], [.2, .12, .24, -.98, 2.0, 0, '#FFB627'], [.2, .12, .24, .98, 2.0, 0, '#FFB627'], [2.12, .2, .24, 0, 2.5, 0, '#3D6A9E'], [2.12, .16, .24, 0, 3.24, 0, '#3D6A9E'], [1.7, .03, .5, 0, .02, 0, '#FFB627', .3]]));
const glowG = () => geo('crGlow', () => boxes([[.06, 2.2, .24, -.85, 1.2, .02, '#8CF7DE', 1.3], [.06, 2.2, .24, .85, 1.2, .02, '#8CF7DE', 1.3], [1.76, .06, .24, 0, 2.36, .02, '#8CF7DE', 1.3]]));
const TAGS = ['不要拔', '這條通往哪裡？', '暫時的（2019）', '拔了會死'];
const DONE = ['喀。整排亮了', '喀。居然有通', '喀。兩頭都是公的，剛好'];
const PART = ['線頭垂下來了，先用膠帶', '差一點，插不進去', '發現兩頭都是公的'];

register('cr', {
  name: '走線', faces: '1 條', noSmash: true, needAt: () => null,
  make(o, arg) {
    o.path = arg || [[0, o.lane], [30, o.lane]]; o.s0 = o.s; o.x = 0; o.hw = 0; o.dead = true; o.goal = o.path[0][1];
    const { cells, L } = layout(o.path); o.cells = cells; o.L = L; o.len = L + 45; o.next = 0; o.got = 0; o.all = cells.filter(c => c.strap).length; o.st = cells.map(() => 0);
    o.laneAt = s => { const d = s - o.s0; return o.over || d < -14 || d > L ? null : cableLane(o.path, Math.max(0, d)); };
    const im = (g, n) => { const m = new THREE.InstancedMesh(g, MBfix, n); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; o.g.add(m); return m; };
    o.loose = im(looseG(), N.cell); o.neat = im(neatG(), N.cell); o.strap = im(strapG(), N.strap); o.mess = im(messG(), N.cell);
    const end = o.path.at(-1)[1], pt = o.port = new THREE.Group(); pt.position.set(end * LW, 0, -L); pt.add(mesh(portG(), MBfix)); const pp = mesh(model('patch_panel', () => boxes([[1.7, .56, .12, 0, 0, 0, '#33353E'], ...[...Array(12)].map((_, i) => [.09, .09, .02, (i % 6 - 2.5) * .26, i < 6 ? .12 : -.12, .07, '#5FCF3E', .8])])), MBfix); pp.position.set(0, 2.87, .04); pt.add(pp); o.glow = mesh(glowG(), MBfix, false); o.glow.visible = false; pt.add(o.glow); o.g.add(pt);
    const tag = label(TAGS[Math.floor(rnd(o.s) * TAGS.length)], .42, '#10231F', '#FFE14D'); tag.position.set(o.path[0][1] * LW, .95, 0); o.g.add(tag); o.tag = tag;
    o.dirty = true; o.pop = -1; this.paint(o);
  },
  paint(o) {
    let a = 0, b = 0, c = 0, t = 0;
    o.cells.forEach((q, i) => {
      const z = -(q.z0 ?? q.d), st = o.st[i], n = q.len / 2, rx = q.rx || 0, ry = q.ry || 0, rz = q.rz || 0;
      if (st === 0) put(o.loose, a++, q.x, q.y, z, rx, ry, rz, i % 2 ? 1 : -1, 1, n);
      else if (st === 1) { put(o.neat, b++, q.x, q.y, z, rx, ry, rz, 1.5, 1.25, n); if (q.strap && t < N.strap) { const k = i === o.pop ? 1 + o.popK * .5 : 1; put(o.strap, t++, q.x, q.y, z - (q.ry || q.rx ? 0 : q.len / 2), 0, 0, rz, k); } }
      else put(o.mess, c++, q.x, q.y, z - (q.ry || q.rx ? 0 : q.len / 2), 0, rnd(i) * 3, rz, .95);
    });
    for (const [m, n] of [[o.loose, a], [o.neat, b], [o.mess, c], [o.strap, t]]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.visible = n > 0; }
  },
  update(o, dt, ds, idle) {
    lampsTick(dt);
    if (idle || S.mode !== 'run') return;
    const d = -ds, cur = S.wall ? S.wall * 9 : S.lane, near = [-3.2, 0, 3.2].map(k => cableLane(o.path, clamp(d + k, 0, o.L)));
    o.goal = o.laneAt(Math.min(S.s + S.v * .3, o.s0 + o.L));
    if (o.tag) o.tag.visible = ds > -2;
    if ((seen.cr || 0) < 2 && d > -26 && d < o.L * .6) teach(...COACH.cr, false);
    while (o.next < o.cells.length && d >= o.cells[o.next].d) { // 跑過一節：在線上就理好，不在就垂下來
      const i = o.next++, q = o.cells[i], ok = near.includes(cur); o.st[i] = ok ? 1 : 2; o.dirty = true;
      if (ok && q.strap) { o.got++; o.pop = i; o.popK = 1; addFps(.4); S.score += 30; snd('velcro', 'ck'); puff(q.x, q.y + .3, -S.s - .4, STR, { n: 4, v: 1.6, up: 2.4, s: .07, l: .4 }); }
      if (!ok && !o.lost) { o.lost = true; pop('線垂下來了', '', S.x, S.y + 2.2); }
    }
    if (o.popK > 0) { o.popK = Math.max(0, o.popK - dt * 7); o.dirty = true; }
    if (o.dirty) { o.dirty = false; this.paint(o); }
    if (!o.over && d >= o.L) { // 終點：從插孔框裡跑過去＝插上
      o.over = true; o.goal = null; const r = o.got / Math.max(1, o.all), at = Math.abs(S.x - o.port.position.x) < .95 && !S.wall, pick = a => a[Math.floor(rnd(o.s0 + 3) * a.length)];
      seen.cr = (seen.cr || 0) + 1; store.set('mtjy-seen', seen);
      if (at && r >= .6) { S.cables = (S.cables || 0) + 1; o.glow.visible = true; addFps(10); S.score += r >= .99 ? 700 : 400; snd('plug', 'full'); setTimeout(() => S.mode === 'run' && snd('ledwave', 'rtx'), 90); pop(pick(DONE) + ' +10', 'top'); S.shake = Math.max(S.shake, .22); lampsOn(); puff(o.port.position.x, 1.4, -o.s0 - o.L, ['#8CF7DE', '#FFE14D', '#fff'], { n: 26, v: 4, up: 5, s: .12 }); bossSay(r >= .99 ? '這麼整齊，拍照傳給我。' : '有亮就好。', 1.6); }
      else { pop(pick(PART), '', S.x, S.y + 2.4); snd('unplug', 'miss'); }
      emit('cableDone', { ratio: r, plugged: o.glow.visible, s: o.s0 + o.L });
    }
  },
  dispose(o) { for (const m of [o.loose, o.neat, o.strap, o.mess]) m?.dispose(); if (lampT >= 0) { lampT = -1; lamps.visible = false; lamps.count = 0; } },
});

/* ================= cb：一團沒理的線 ================= */
const MCknot = cadMat({ wire: '#240020', base: '#7E1F63' });      // 密到發黑的曲線
const knotC = () => geo('cbC', () => { // CAD 版：一條線自己打結，面數全花在沒人看的地方
  const a = []; for (let k = 0; k < 3; k++) { const p = [...Array(9)].map((_, i) => new THREE.Vector3((rnd(i * 3 + k * 40) - .5) * 1.5, .12 + rnd(i * 5 + k * 17) * 1.0 * (1 - Math.abs(i - 4) / 7), (rnd(i * 7 + k * 29) - .5) * 1.1)); a.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, true), 34, .1, 5, true)]); } return cads(a);
});
const knotB = () => model('cable_mess', () => boxes([...Array(26)].map((_, i) => [i % 2 ? .9 : .12, .12, i % 2 ? .12 : .9, (rnd(i) - .5) * .5, .1 + rnd(i + 30) * .5, (rnd(i + 60) - .5) * .5, STR[i % 5]])));
const tidyG = () => geo('cbTidy', () => { const L = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) L.push([.18, .18, 2.3, (i - 2.5) * .2 + j * .02, .13 + j * .19, -.7, STR[(i + j) % 5], .12]); for (const z of [.1, -.75, -1.6]) L.push([1.3, .1, .22, 0, .46, z, '#23242B'], [.08, .44, .22, -.63, .24, z, '#23242B'], [.08, .44, .22, .63, .24, z, '#23242B'], [.3, .04, .16, .3, .52, z, '#FFFDF6', .3]); return boxes(L); });
const TIDY = ['理好了', '原來沒插電', '兩頭都是公的', '這條通往 2019 年', '找到隔壁部門的線'];
def('cb', {
  name: '一團沒理的線', faces: '4,096 條', unit: '線數', verb: '絆倒', miss: '那團線又長大了 −3',
  make(o) {
    const two = Math.abs(o.lane % 1) === .5; o.xs = two ? [-LW / 2, LW / 2] : [0];
    o.k3 = []; for (const [i, x] of o.xs.entries()) {
      const g = new THREE.Group(); g.position.x = x; o.g.add(g); o.k3.push(g);
      for (const [j, [dx, y, ry, s]] of [[-.16, 0, .5 + i, 1.3], [.18, .02, 1.9 + i, 1.15], [0, .38, 3.1 + i, 1.05]].entries()) { const m = mesh(knotB(), MB); m.position.set(dx, y, j * .1); m.rotation.y = ry; m.scale.set(s, s * 1.1, s); g.add(m); }
      const c = mesh(knotC(), MCknot, false); c.rotation.y = i * 2.4; g.add(c);
    }
    const t = label(TAGS[Math.floor(rnd(o.s + 1) * TAGS.length)], .44); t.position.y = 1.75; o.g.add(t); o.t = t;
    o.hw = two ? LW / 2 + .68 : .68; o.d = .55; o.top = 1.1; o.fix = true; o.n = 'cb'; coach(o);
  },
  update(o, dt, ds) { if (o.done || o.dead) return; for (const [i, g] of o.k3.entries()) { const k = 1 + Math.sin(S.t * 5 + i * 2 + o.s) * .035; g.scale.set(2 - k, k, 2 - k); } }, // 微微蠕動
  test: (o, b) => lateral(o, b) && b.y < o.top,
  onFix(o, perf, auto) { // 啪一聲收成筆直線束，可以踩
    const hw = o.hw, z = -o.s; toBlock(o, false, true); o.hw = hw; o.g.remove(o.bolt); o.bolt = new THREE.Group(); o.g.add(o.bolt);
    for (const x of o.xs) { const m = mesh(tidyG(), MBfix); m.position.x = x; o.bolt.add(m); puff(o.x + x, .7, z, STR, { n: 14, v: 4.5, up: 5, s: .11 }); }
    if (perf && !auto) throwAtBoss(o.x, z);
    S.fixed++; if (perf) S.perfect++; addFps(perf ? 8 : 4); S.score += (perf ? 300 : 150) * (S.rtx > 0 ? 2 : 1); snd('velcro', 'fix'); sfx.fix(perf);
    if (!auto) { pop((perf ? '完美理線 +8' : '理線 +4'), perf ? 'top' : '', o.x, 1.8, z); pop(TIDY[Math.floor(rnd(o.s + 2) * TIDY.length)], '', o.x, 2.7, z); }
    emit('fix', o); if (perf) emit('perfect', o); return false;
  },
});
