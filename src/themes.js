// 三關的場景與光線：factory（08:55 陽光工廠）、canyon（13:30 機櫃峽谷）、showroom（17:55 黃昏展示廠）。
// 每個主題 build() 時用 rep() 放重複物件（方塊版＋CAD 版），dispose() 時全部收掉。
// 幾何只建一次放在 geo 快取；G 裡的共用幾何不要 dispose。
import {
  THREE, scene, decor, track, LW, FLOOR, H, rnd,
  blockMat, cadMat, bent, MB16, MC, MCmag,
  boxes, cads, cyl, sph, tor, bxg, caps, xf, mesh, rep, clearReps,
} from './engine.js';
import { G, S } from './state.js';

/* ---------- 共用工具 ---------- */
const geo = {};                                             // 名稱 → 幾何，第一次用到才建
const once = (name, make) => (geo[name] ||= make());
const mats = {};
const mat = (name, make) => (mats[name] ||= make());
const plane = (w, h, a, b) => new THREE.PlaneGeometry(w, h, a, b);
const mod = (k, n) => ((k % n) + n) % n;
const none = () => once('none', () => boxes([[.01, 0, .01, 0, -9, 0, '#000000']]));   // 只有 CAD 版的東西，方塊版放一片看不到的
const PAIR = [-1, 1];
// 牆、頂、跑道要往身後鋪多長：標題、開場、結尾是回頭看，鋪 50 公尺不露空背景；跑步時只有後照鏡看得到，縮到 20 公尺省三角面
const BACK = 50, BACK_RUN = 20;
let long = [];
const deep = r => { long.push(r); return r; };

function merge(list) {                                      // 合併同屬性的方塊幾何
  const out = new THREE.BufferGeometry(), idx = [];
  let base = 0;
  for (const g of list) { for (const i of g.index.array) idx.push(i + base); base += g.attributes.position.count; }
  for (const n of Object.keys(list[0].attributes)) {
    const size = list[0].attributes[n].itemSize, a = new Float32Array(base * size);
    let at = 0;
    for (const g of list) { a.set(g.attributes[n].array, at); at += g.attributes[n].array.length; }
    out.setAttribute(n, new THREE.BufferAttribute(a, size));
  }
  out.setIndex(idx);
  return out;
}

let extra = [];                                             // 這個主題自己加進 scene / decor 的東西
const put = (parent, o) => { parent.add(o); extra.push(o); return o; };
function dispose() {
  clearReps();
  for (const o of extra) { o.parent?.remove(o); if (o.isInstancedMesh) o.dispose(); }
  extra = [];
  flyers = []; floors = []; far = null; long = [];
}

/* ---------- 跑道：8 公尺一段，配色可換 ---------- */
const CHEVRON = ['......YY......', '.....YYYY.....', '....YY..YY....', '...YY....YY...', '..YY......YY..', '.YY........YY.'];
function beltGeo({ side, cap, stripe, lane, mid, arrow, lamp, dark = '#33353E' }) {
  const L = [];
  for (const s of PAIR) {
    const x = s * (1.5 * LW + .08);
    for (let i = 0; i < 4; i++) {
      const z = -1 - 2 * i;
      L.push([.18, .4, 1.98, x, -.08, z, side], [.21, .07, 1.97, x, .14, z, cap], [.05, .1, 1.7, x + s * .1, -.06, z, stripe]);
    }
    L.push([.14, .18, .18, x, .26, -2, dark], [.03, .08, .08, x - s * .08, .27, -2, lamp, 1.2], [.14, .18, .18, x, .26, -6, dark]);
    for (const z of [-1.2, -5.2]) L.push([.2, -FLOOR - .28, .24, x - s * .06, (FLOOR - .28) / 2, z, side], [.3, .08, .36, x - s * .06, FLOOR + .04, z, dark]);
  }
  for (const s of [-.5, .5]) for (let i = 0; i < 4; i++) L.push([.14, .16, 1.98, s * LW, -.05, -1 - 2 * i, side]);
  for (let l = -1; l <= 1; l++) {
    for (let i = 0; i < 8; i++) L.push([LW - .16, .2, .992, l * LW, -.1, -.5 - i, l ? lane : mid]);
    for (let c = 0; c < 4; c++) CHEVRON.forEach((row, j) => {
      let i = 0;
      while (i < row.length) {
        if (row[i] !== 'Y') { i++; continue; }
        let e = i;
        while (row[e] === 'Y') e++;
        L.push([(e - i) / 14, 0, 1 / 14, l * LW + ((i + e) / 28 - .5), .006, -1.25 - 2 * c + (j - 2.5) / 14, arrow]);
        i = e;
      }
    });
  }
  return boxes(L);
}
const runway = (g, matC = MC) => deep(rep(track, g, G.beltC, 8, 20, () => [0, 0, 0, 1], { mat: MB16, matC, len: 8, back: BACK }));

/* ---------- 地板：一片跟著玩家走的平面，圖案畫在世界座標上 ---------- */
let floors = [];
function floor(name, colors, line, cad) {
  const g = once('floor', () => { const p = plane(44, 150, 1, 30); p.rotateX(-H); return p; });
  const b = new THREE.Mesh(g, mat('fb-' + name, () => blockMat({ floor: true, colors, line })));
  const c = new THREE.Mesh(g, mat('fc-' + name, () => cadMat({ floor: true, ...cad })));
  b.receiveShadow = true;
  b.frustumCulled = c.frustumCulled = false;
  floors = [put(scene, b), put(scene, c)];
}
function moveFloor(s) {
  const z = -Math.floor(s / 2) * 2 - 50;
  floors[0]?.position.set(0, FLOOR, z);
  floors[1]?.position.set(0, FLOOR - .01, z);
}

/* ---------- 飛散零件：只在 CAD 側看得到，永遠不進跑道上方 2.6 公尺以內 ---------- */
let flyers = [];
const FLY_LOOP = 46;
function scatter(n, { mag = 7, wide = 17, low = 1.8, high = 5, matA = MC, matB = MCmag } = {}) {
  const parts = once('fly', () => [
    cads([[tor(.3, .1, 22)]]),
    cads([[new THREE.CylinderGeometry(.22, .22, .2, 6, 2)], [cyl(.1, .6, 14), 0, -.35, 0]]),
    cads([[tor(.22, .07, 18)], [cyl(.12, .3, 14), 0, 0, 0, H, 0, 0]]),
  ]);
  const groups = new Map();                                 // 同形狀同材質併成一個 InstancedMesh
  for (let i = 0; i < n; i++) {
    const pink = i % mag === 0, key = i % 3 + (pink ? 'm' : '');
    if (!groups.has(key)) groups.set(key, { g: parts[i % 3], m: pink ? matB : matA, list: [] });
    const x = (rnd(i) - .5) * wide;
    let y = low + rnd(i + 50) * high;
    if (Math.abs(x) < 3 && y < 3.8) y += 2.2;               // 跑道正上方讓出來，不擋障礙物
    groups.get(key).list.push({ x, y, d: rnd(i + 90) * FLY_LOOP, r: rnd(i + 7) * 3, k: .7 + rnd(i + 3) * 1.1 });
  }
  for (const { g, m, list } of groups.values()) {
    const im = new THREE.InstancedMesh(g, m, list.length);
    im.frustumCulled = false;
    flyers.push({ im: put(decor, im), list });
  }
}
let clock = 0, seen = 0;                                     // seen：玩家目前距離，給遠近替身用
const fm = new THREE.Matrix4(), fp = new THREE.Vector3(), fq = new THREE.Quaternion(), fe = new THREE.Euler(), fs = new THREE.Vector3();
function moveFlyers(dt, s) {
  clock += dt;
  for (const { im, list } of flyers) {
    list.forEach((u, i) => {
      const base = Math.floor((s + 16 - u.d) / FLY_LOOP + 1) * FLY_LOOP + u.d;
      fp.set(u.x, u.y + Math.sin(clock * 1.3 + u.r * 3) * .3, -base - 8);
      im.setMatrixAt(i, fm.compose(fp, fq.setFromEuler(fe.set(clock * .8 + u.r, clock * .6 + u.r, 0)), fs.setScalar(u.k)));
    });
    im.instanceMatrix.needsUpdate = true;
  }
}

/* ---------- 遠方的目標：永遠在前面同樣距離，像地平線一樣追不到 ---------- */
let far = null;
function horizon(o, dist, y = FLOOR) {
  o.traverse(m => { m.frustumCulled = false; m.layers.set(2); m.castShadow = m.receiveShadow = false; });
  put(scene, o);
  far = { o, dist };
  o.position.y = y;
}
function update(dt, s) {
  seen = s;
  const back = S.mode === 'run' ? BACK_RUN : BACK;
  if (long[0] && long[0].back !== back) for (const r of long) r.back = back;
  moveFloor(s);
  moveFlyers(dt, s);
  if (far) far.o.position.z = -s - far.dist;
}

/* ================================================================
   08:55 陽光工廠
   ================================================================ */
const SUNNY = { side: '#EFE7D3', cap: '#2E9C8F', stripe: '#FFB627', lane: '#2F9E8B', mid: '#278A7B', arrow: '#F7EFD9', lamp: '#8CF7DE' };

// 背景用的 CAD 手臂與牆：輪廓同 G.robotC／G.wallC，分段減半，看起來一樣密但省一半三角面
const robotCad = () => once('robotCad', () => cads([
  [cyl(.52, .1, 18, .52, 1), 0, .05, 0], [cyl(.38, .4, 16, .32), 0, .28, 0], [cyl(.4, .3, 16), 0, .64, 0], [sph(.34, 11), 0, .95, 0],
  [new THREE.CapsuleGeometry(.2, .95, 3, 10), 0, 1.5, -.12, -.22, 0, 0], [cyl(.28, .5, 14), 0, 2.05, -.26, 0, 0, H],
  [new THREE.CapsuleGeometry(.17, .8, 3, 10), 0, 1.98, -.8, -1.25, 0, 0], [sph(.17, 8), 0, 1.8, -1.3], [cyl(.12, .3, 10, .06), 0, 1.6, -1.38],
  [new THREE.TorusGeometry(.5, .05, 5, 14, 3), 0, 1.6, .15, 0, H, .4],
]));
function factoryCad() {
  const X = 10.2, C = [];
  for (const s of PAIR) {
    C.push([plane(6, 9.2, 5, 7), s * X, FLOOR + 4.6, -3, 0, -s * H, 0], [cyl(.3, 9.2, 12, .3, 6), s * (X - .3), FLOOR + 4.6, -.1], [cyl(.2, 6, 10, .2, 5), s * (X - .5), 6, -3, H, 0, 0]);
    for (let i = 0; i < 3; i++) C.push([new THREE.TorusGeometry(.42, .06, 4, 14), s * (X - .35), 2 + i * 1.7, -3, 0, H, 0]);
  }
  C.push([cyl(.12, 20, 8, .12, 10), 0, 7.4, -.1, 0, 0, H], [cyl(.12, 20, 8, .12, 10), 0, 8.3, -.1, 0, 0, H]);
  for (let i = 0; i < 9; i++) C.push([cyl(.05, 2.3, 4, .05, 1), -8.9 + i * 2.2, 7.85, -.1, 0, 0, i % 2 ? 1.18 : -1.18]);
  return cads(C);
}
function factoryRoof() { // 6 公尺一段：白屋頂板夾兩條天窗。不投影，陽光照樣進來
  const L = [];
  for (const [x, w, glass] of [[-8.9, 2.6, 0], [-5.9, 3.2, 1], [-2.9, 2.6, 0], [0, 3.0, 0], [2.9, 2.6, 0], [5.9, 3.2, 1], [8.9, 2.6, 0]]) {
    if (glass) L.push([w, .1, 5.7, x, 8.62, -3, '#BFE4F8', .8], [.12, .16, 6, x, 8.52, -3, '#4F8FA6'], [w, .16, .12, x, 8.52, -3, '#4F8FA6']);
    else L.push([w, .12, 5.96, x, 8.7, -3, '#E6ECEC', .38]);
  }
  return boxes(L);
}
const factory = {
  sky: '#CFE0F5', fog: [34, 104],
  hemi: ['#DCEBFF', '#C9B48E', 1.75],
  sun: { color: '#FFEBC4', intensity: 3.1, offset: [-7, 17, 9] },
  exposure: 1.16,
  build() {
    runway(once('beltSunny', () => beltGeo(SUNNY)));
    deep(rep(decor, G.wall, once('factoryCad', factoryCad), 6, 26, () => [0, 0, 0, 1], { mat: MB16, len: 6, back: BACK }));
    deep(rep(decor, G.trussB, null, 6, 15, () => [0, 0, 0, 1], { mat: MB16, shadow: true, back: BACK }));
    deep(rep(decor, once('roof', factoryRoof), once('roofC', () => cads([[plane(20.4, 6, 9, 3), 0, 8.7, -3, H, 0, 0]])), 6, 26, () => [0, 0, 0, 1], { mat: MB16, recv: false, len: 6, far: true, back: BACK }));

    // 兩側：機櫃群與手臂輪流出現
    for (const s of PAIR) {
      const zone = k => mod(k + (s > 0 ? 4 : 0), 9);
      const isRack = (k, b) => zone(k) < 5 && (rnd(k * 3 + s) > .5) === b;
      const at = [s * 6.6, FLOOR, -s * H, 1.12];
      const near = k => k * 1.12 - seen < 20;               // 20 公尺外換成省面替身
      for (const [i, b] of [[0, true], [1, false]]) {
        rep(decor, G['rack' + i], null, 1.12, 34, k => isRack(k, b) && near(k) ? at : null, { far: true });
        rep(decor, G['rack_md' + i], G.rackC, 1.12, 96, k => isRack(k, b) && !near(k) ? at : null, { far: true });
      }
      rep(decor, G.robot, robotCad(), 1.12 * 9, 11, k => [s * 5.6, FLOOR, s * (H - .3 + rnd(k + s) * .5), 1.5, s > 0 ? -2 : -7], { shadow: true, far: true });
      // 地面線槽蓋板，手臂的線從蓋板拉直線過去；還沒轉換前是地上一團亂線
      rep(decor, G.cable_cover, null, 6, 12, () => [s * 4.45, FLOOR, 0, 1], { far: true });
      rep(decor, G.cable_bundle, once('heap', heap), 1.12 * 9, 11, () => [s * 4.5, FLOOR, -s * H, 1, (s > 0 ? -2 : -7) - .9], { far: true });
      if (G.lamp) rep(decor, G.lamp, null, 12, 6, () => [s * 4.6, 7.4, 0, 1, 3], { far: true });
      if (G.poster) rep(decor, G.poster, null, 36, 3, () => [s * 9.98, 2.2, -s * H, 1, s > 0 ? 9 : 27], { far: true });
    }
    rep(decor, G.amr2, null, 17, 7, k => [(k % 2 ? 1 : -1) * 4.4, FLOOR, 0, 1.1, 3], { shadow: true });
    rep(decor, G.fork, null, 41, 4, k => [(k % 2 ? 1 : -1) * 8.6, FLOOR, .6, 1.1, -6], { far: true });
    rep(decor, none(), robotCad(), 23, 5, k => [(k % 2 ? 1 : -1) * 8.4, FLOOR, k, 1.7, 0], { matC: MCmag, recv: false, far: true });
    floor('sunny', [[.62, .56, .45], [.53, .48, .375]], [1, .52, .03], { wire: '#5A6CA0' });
    scatter(26);
  },
  update, dispose,
};

/* ================================================================
   13:30 海軍藍的午後：機櫃峽谷。近處修好，遠處材質全部遺失
   ================================================================ */
const CX = 4.75;                                            // 峽谷半寬（到機櫃中心）
const COOL = { side: '#E9E4D6', cap: '#3D6A9E', stripe: '#FFB627', lane: '#56657C', mid: '#4A586E', arrow: '#F7EFD9', lamp: '#8CF7DE' };
const PINK = () => mat('pink', () => cadMat({ base: '#FF45B4', wire: '#7A0050' }));
const PALE = () => mat('pale', () => cadMat({ base: '#FF9FD4', wire: '#A8106E' })); // 跑道用淡一點的洋紅，障礙物才跳得出來

// 3 公尺寬、三層樓高的機櫃牆模組，合併成一個幾何（一次 draw call 畫完整面牆）
function rackBlock(v) {
  const kinds = [G.rack_lo0, G.rack_lo1, G.rack_lo2], list = [];
  for (let floorN = 0; floorN < 3; floorN++) for (let i = 0; i < 3; i++)
    list.push(xf(kinds[Math.floor(rnd(v * 31 + floorN * 7 + i) * 3)], 1, 0, i - 1, 2.97 * floorN, 0));
  return merge(list);
}
function canyonCad() { // 6 公尺一段：兩側三層機櫃牆＋管線，全部是密線框
  const C = [], top = FLOOR + 8.9;
  for (const s of PAIR) {
    const x = s * (CX - .45);
    C.push([plane(6, 8.9, 12, 24), x, FLOOR + 4.45, -3, 0, -s * H, 0]);
    for (let i = 0; i < 6; i++) C.push([bxg(.14, 8.9, .12, 1, 12, 1), x - s * .06, FLOOR + 4.45, -.5 - i]);
    for (let j = 1; j < 3; j++) C.push([bxg(.2, .16, 6, 1, 1, 8), x - s * .08, FLOOR + 2.96 * j, -3]);
    for (let i = 0; i < 3; i++) C.push([new THREE.CircleGeometry(.36, 14), x - s * .03, FLOOR + 1.1 + i * 2.96, -1 - i * 2, 0, -s * H, 0]);
    C.push([cyl(.22, 6, 12, .22, 6), s * 2.9, 6.5, -3, H, 0, 0]);
  }
  C.push([plane(2 * CX, 6, 8, 5), 0, top, -3, H, 0, 0], [cyl(.12, 2 * CX, 10, .12, 8), 0, 6.9, -.1, 0, 0, H]);
  return cads(C);
}
function canyonRoof() { // 天花板、燈條、橋架。橫樑會投影，在跑道上切出一格一格的午後陽光
  const L = [];
  for (const [x, w] of [[-3.6, 2.4], [0, 2.4], [3.6, 2.4]]) L.push([w, .14, 5.94, x, FLOOR + 8.95, -3, '#DDE3E6', .3]);
  for (const x of [-1.8, 1.8]) L.push([1.1, .1, 5.8, x, FLOOR + 8.9, -3, '#CFE6F5', .8]);
  for (const s of PAIR) L.push([.1, .1, 6, s * 2.4, 6.86, -3, '#33353E'], [.9, .5, 5.98, s * CX, FLOOR + 9.1, -3, '#E9E4D6']);
  return boxes(L);
}
/* ---------- 走線：整個主題的對比。CAD 側亂成一團，方塊側一條一條直角轉彎、束好、插好 ---------- */
const WIRE = ['#2FB09B', '#FFC23A', '#3FB6E8', '#F6F1E6', '#79C843'];
const PANEL_Y = 2.34;                                        // 配線架高度，在玩家視線中段
function canyonWires() { // 6 公尺一段：線槽 → 直角轉出 → 沿牆垂直往下 → 配線架 → 併入牆上的水平主幹
  const L = [], wall = CX - .53, trunk = FLOOR + 2.9;
  const strap = (x, y, z, w, h, d, tagX, tagY) => L.push([w, h, d, x, y, z, '#23252C'], [.05, .08, .09, x + tagX, y + tagY, z, '#FFE14D', .15]);
  for (const s of PAIR) {
    WIRE.slice(0, 4).forEach((c, i) => L.push([.08, .08, 6, s * wall, trunk + (1.5 - i) * .1, -3, c]));          // 水平主幹
    for (const z of [-.75, -2.25, -3.75, -5.25]) strap(s * wall, trunk, z, .11, .44, .09, -s * .06, .12);
    WIRE.forEach((c, i) => {
      const z = -3 + (i - 2) * .13, from = 2.9 + (i - 2) * .125, bottom = PANEL_Y + .28;
      L.push([wall - from + .04, .08, .08, s * (from + wall) / 2, 6.47, z, c]);                                     // 從線槽轉出來
      L.push([.08, 6.51 - bottom, .08, s * wall, (6.51 + bottom) / 2, z, c]);                                       // 沿牆往下
      L.push([.08, PANEL_Y - .28 - trunk, .08, s * wall, (PANEL_Y - .28 + trunk) / 2, z, c]);                       // 出配線架，併入主幹
    });
    for (const y of [5.6, 4.4, 3.2]) strap(s * wall, y, -3, .11, .09, .72, -s * .06, 0);
    strap(s * 3.7, 6.47, -3, .09, .11, .72, 0, -.06);
  }
  return boxes(L);
}
const curve = (pts, r = .05, n = 14) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n, r, 5);
function tangle(seed) { // 12 公尺一段的亂線：從線槽垂下來、互相打結、堆在地上。跑道正上方只到 4.7 公尺
  const C = [], R = i => rnd(seed * 97 + i);
  let q = 0;
  const r = (a, b) => a + (b - a) * R(q++);
  for (const s of PAIR) {
    for (let i = 0; i < 6; i++) {
      const z0 = -r(0, 11), z1 = z0 - r(.8, 3), low = r(-.6, 3.4);
      C.push([curve([[s * 2.9, 6.5, z0], [s * r(2.9, 3.6), r(4.4, 5.8), z0 - r(-.4, .6)], [s * r(3.2, 4.1), low, (z0 + z1) / 2], [s * r(3.0, 4.0), low + r(.4, 1.6), z1 + r(-.5, .5)], [s * r(3.0, 4.2), r(3.6, 6.5), z1]], r(.035, .065))]);
    }
    for (let i = 0; i < 3; i++) {                            // 地上的線圈
      const z = -r(.5, 11.5), x = s * r(3.35, 4.0);
      C.push([new THREE.TorusGeometry(r(.28, .5), .05, 5, 14), x, FLOOR + .08 + i * .02, z, H + r(-.2, .2), 0, 0], [new THREE.TorusGeometry(r(.24, .4), .045, 5, 12), x + r(-.15, .15), FLOOR + .2, z, H + r(-.5, .5), r(-.4, .4), 0]);
      C.push([curve([[x, FLOOR + .1, z], [x + r(-.3, .3), FLOOR + .5, z - .5], [s * r(3.4, 4.1), r(.4, 2), z - r(.6, 1.4)], [s * 4.2, r(1, 2.6), z - 1.4]])]);
    }
  }
  for (let i = 0; i < 3; i++) { const z = -r(1, 11); C.push([curve([[-2.9, 6.5, z], [r(-1.6, -.6), r(4.8, 5.4), z - r(-.6, .8)], [r(.4, 1.6), r(4.9, 5.8), z - r(-.6, .8)], [2.9, 6.5, z - r(-1, 1)]])]); }
  return cads(C);
}
const heap = () => cads([ // 地上的一小團亂線（工廠、展示廠用）
  [new THREE.TorusGeometry(.42, .05, 5, 14), 0, .08, 0, H, 0, 0], [new THREE.TorusGeometry(.34, .05, 5, 14), .12, .18, .1, H + .3, .2, 0], [new THREE.TorusGeometry(.3, .05, 5, 12), -.15, .28, -.05, H - .4, -.3, 0],
  [curve([[-.2, .1, .2], [-.6, .5, -.2], [.1, .3, -.7], [.7, .15, -.3], [1.1, .06, .3]])], [curve([[.3, .1, 0], [.1, .8, .3], [-.5, .4, .5], [-.9, .06, .1]])],
]);
function canyonBeam() {
  const L = [[2 * CX - .9, .26, .24, 0, 7.05, 0, '#4F8FA6']];
  for (const s of PAIR) {
    L.push([.14, 8.1, .2, s * (CX - .5), FLOOR + 4.05, 0, '#D9D6CC']);
  }
  return boxes(L);
}
function checker() { // 盡頭：材質遺失的棋盤格
  const n = 8, c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d');
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? '#FF1FA8' : '#2A0620'; x.fillRect(i, j, 1, 1); }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return bent(new THREE.MeshBasicMaterial({ map: t, fog: false, toneMapped: false }));
}
const canyon = {
  sky: '#FF8CCB', fog: [30, 108],
  hemi: ['#EDEBFF', '#D7A9C2', 1.7],
  sun: { color: '#FFE2B0', intensity: 3.0, offset: [-5, 17, 8] },
  exposure: 1.12,
  build() {
    runway(once('beltCool', () => beltGeo(COOL)), PALE());
    for (const s of PAIR) for (const v of [0, 1]) // 兩種三層樓模組交錯，左右不同步
      deep(rep(decor, once('racks' + v, () => rackBlock(v)), null, 6, 19, () => [s * CX, FLOOR, -s * H, 1, s > 0 ? (v ? 4.5 : 1.5) : (v ? 1.5 : 4.5)], { back: BACK }));
    rep(decor, none(), once('canyonC', canyonCad), 6, 20, () => [0, 0, 0, 1], { matC: PINK(), recv: false, len: 6 });
    deep(rep(decor, once('canyonRoof', canyonRoof), null, 6, 19, () => [0, 0, 0, 1], { mat: MB16, recv: false, far: true, back: BACK }));
    deep(rep(decor, once('canyonBeam', canyonBeam), null, 6, 19, () => [0, 0, 0, 1], { mat: MB16, shadow: true, back: BACK }));
    for (const s of PAIR) {
      deep(rep(decor, G.cable_tray, null, 6, 19, () => [s * 2.9, 6.4, 0, 1], { far: true, back: BACK }));
      rep(decor, G.patch_panel, null, 6, 12, () => [s * (CX - .5), PANEL_Y, -s * H, 1, -3]);
    }
    deep(rep(decor, once('canyonWires', canyonWires), null, 6, 19, () => [0, 0, 0, 1], { back: BACK }));
    const loose = mat('loose', () => cadMat({ base: '#FFFFFF', wire: '#37468C' }));
    for (const v of [0, 1]) rep(decor, none(), once('tangle' + v, () => tangle(v + 3)), 24, 6, () => [0, 0, 0, 1, v * -12], { matC: loose, recv: false, len: 12, far: true });
    // 飄在空中、還沒歸位的機櫃（只有 CAD 版，掛在跑道外側上方）
    rep(decor, none(), once('looseC', () => cads([[bxg(1, 2.86, .9, 3, 8, 2)]])), 9, 13,
      k => [(mod(k, 2) ? 1 : -1) * (3.2 + rnd(k) * .5), 3.6 + rnd(k + 9) * 1.8, rnd(k + 4) * 6, .8, rnd(k + 2) * 4], { matC: PINK(), recv: false, far: true });
    floor('cool', ['#A9B0BC', '#99A1AF'], '#FFBE2E', { base: '#FF80C6', wire: '#8E0552' });
    scatter(22, { mag: 1, wide: 7.4, low: 2.6, high: 3.6, matB: MCmag });
    const g = new THREE.Group(), end = new THREE.Mesh(once('end', () => plane(2 * CX - .9, 8.9)), mat('checker', checker));
    end.position.y = 4.45;
    g.add(end);
    horizon(g, 100);
  },
  update, dispose,
};
/* ================================================================
   17:55 黃昏的完工展示廠
   ================================================================ */
const DUSK = { side: '#F6F1E6', cap: '#F4B93A', stripe: '#F4B93A', lane: '#2F5E7A', mid: '#28526C', arrow: '#FFD98A', lamp: '#FFD98A' };
const WX = 10.2;
const SUNSET = ['#FFD58A', '#FFBE78', '#F9A06C', '#D98478', '#7E86A8', '#46719F']; // 由地平線往上

function showWall() { // 6 公尺一段：落地窗、窗外夕陽與方塊城市
  const L = [];
  for (const s of PAIR) {
    const x = s * WX;
    L.push([.34, .9, 5.98, x, FLOOR + .45, -3, '#C98F52'], [.4, .1, 6, x, FLOOR + .95, -3, '#F6F1E6']);
    SUNSET.forEach((c, i) => L.push([.06, 1.07, 5.6, x + s * .12, FLOOR + 1.5 + i * 1.06, -3, c, .85]));
    [[.9, 2.0, 0], [1.1, 3.2, 1.2], [.8, 1.5, 2.3], [1.3, 2.6, 3.4], [.7, 3.8, 4.5]].forEach(([w, h, z], i) => {
      L.push([.05, h, w, x + s * .07, FLOOR + 1 + h / 2, -.7 - z, i % 2 ? '#3A5A78' : '#2E4A66', .35]);
      for (let j = 0; j < 3; j++) L.push([.03, .14, .16, x + s * .03, FLOOR + 1.4 + j * (h - .7) / 3, -.6 - z - (j % 2) * .28, '#FFD98A', 1.3]);
    });
    for (let i = 0; i < 3; i++) L.push([.16, 6.5, .12, x, FLOOR + 4.2, -.4 - i * 2.0, '#F6F1E6']);
    L.push([.16, .12, 6, x, FLOOR + 4.4, -3, '#F6F1E6'], [.34, 1.9, 5.98, x, FLOOR + 8.3, -3, '#EFE3CF'], [.7, 9.2, .7, x - s * .2, FLOOR + 4.6, -.1, '#F6F1E6'], [.8, .3, .8, x - s * .2, FLOOR + .15, -.1, '#F4B93A']);
  }
  return boxes(L);
}
function showWallC() {
  const C = [];
  for (const s of PAIR) {
    C.push([plane(6, 9.2, 6, 8), s * WX, FLOOR + 4.6, -3, 0, -s * H, 0], [cyl(.42, 9.2, 18, .42, 8), s * (WX - .3), FLOOR + 4.6, -.1]);
    for (let i = 0; i < 2; i++) C.push([tor(1.1, .07, 24), s * (WX - .1), FLOOR + 3.2, -1.7 - i * 2.8, 0, H, 0]);
  }
  C.push([plane(20.4, 6, 9, 3), 0, 8, -3, H, 0, 0]);
  return cads(C);
}
function showCeiling() { // 白色格柵天花板＋暖光燈條
  const L = [];
  for (const x of [-8.4, -5, 5, 8.4]) L.push([3.1, .2, 5.9, x, 8.05, -3, '#F1E9DA', .42]);
  L.push([6.4, .2, 5.9, 0, 8.3, -3, '#E9DFCC', .36]);
  for (const x of [-6.7, -3.32, 3.32, 6.7]) L.push([.18, .1, 5.7, x, 7.98, -3, '#FFE2A8', 1.3]);
  return boxes(L);
}
const showArch = () => boxes([ // 跑道上方的木拱門，會投影
  [20, .34, .34, 0, 7.55, 0, '#C98F52'], [.3, .5, .3, -3.4, 7.2, 0, '#8A5F34'], [.3, .5, .3, 3.4, 7.2, 0, '#8A5F34'],
]);
const plantC = () => cads([[cyl(.3, .46, 16), 0, .23, 0], [cyl(.05, .6, 8), 0, .7, 0], [sph(.42), 0, 1.3, 0], [sph(.3), -.3, 1.0, 0], [sph(.3), .3, 1.1, .1]]);
const sofaC = () => cads([[caps(.26, 1.7), 0, .32, 0, 0, 0, H], [caps(.2, 1.7), 0, .7, -.32, 0, 0, H], [sph(.3), -1.05, .4, 0], [sph(.3), 1.05, .4, 0]]);
const plinthC = () => cads([[cyl(1.05, .7, 30), 0, .35, 0], [tor(1.05, .06, 30), 0, .7, 0, H, 0, 0]]);

const showroom = {
  sky: '#FFC08A', fog: [44, 128],
  hemi: ['#DDE6FF', '#C2A08C', 1.5],                       // 天光偏冷、陽光偏暖，陰影才會藍
  sun: { color: '#FFC68E', intensity: 2.9, offset: [-13, 13, 9] },
  fill: ['#FFE0C4', 1.3],
  exposure: 1.1,
  build() {
    const dusk = mat('duskCad', () => cadMat({ base: '#EADFEA', wire: '#3F5596' }));
    runway(once('beltDusk', () => beltGeo(DUSK)), dusk);
    deep(rep(decor, once('showWall', showWall), once('showWallC', showWallC), 6, 26, () => [0, 0, 0, 1], { mat: MB16, matC: dusk, len: 6, recv: false, back: BACK }));
    deep(rep(decor, once('showCeil', showCeiling), null, 6, 19, () => [0, 0, 0, 1], { mat: MB16, recv: false, far: true, back: BACK }));
    deep(rep(decor, once('showArch', showArch), null, 12, 11, () => [0, 0, 0, 1, 1], { mat: MB16, shadow: true, back: BACK }));

    const armOnStand = [0, .71 / 1.15, 0];
    for (const s of PAIR) {
      const near = s * 5.9, back = s * 8.4;
      // 展示台＋手臂，兩側錯開
      rep(decor, G.plinth, once('plinthC', plinthC), 24, 6, () => [near, FLOOR, 0, 1.15, s > 0 ? -4 : -16], { matC: dusk, shadow: true, far: true });
      rep(decor, G.robot, robotCad(), 24, 6, k => [near, FLOOR + armOnStand[1] * 1.15 * 1.15, s * (H - .5 + rnd(k) * .6), 1.12, s > 0 ? -4 : -16], { matC: dusk, shadow: true, far: true });
      // 展示台後面藏了一團線，從旁邊露出來
      rep(decor, G.cable_mess_s, once('heap', heap), 24, 6, () => [near - s * 1.2, FLOOR, .4, 1.5, s > 0 ? -5.0 : -17.0], { matC: dusk, far: true });
      rep(decor, once('coverDusk', () => boxes([[.4, .05, 5.98, 0, .025, -3, '#A3937A'], [.05, 0, 5.98, 0, .056, -3, '#F4B93A']])), null, 6, 12, () => [s * 7.3, FLOOR, 0, 1], { far: true });
      rep(decor, G.stanchion, null, 24, 6, () => [s * 4.35, FLOOR, 0, 1, s > 0 ? -3 : -15], { far: true });
      // 接待區：沙發、盆栽、互動螢幕
      rep(decor, G.sofa, once('sofaC', sofaC), 24, 6, () => [back, FLOOR, -s * H, 1.15, s > 0 ? -15 : -3], { matC: dusk, far: true });
      rep(decor, G.plant, once('plantC', plantC), 12, 11, k => [s * (8.9 - rnd(k) * .3), FLOOR, k, 1.25, s > 0 ? -9.6 : -8.4], { matC: dusk, shadow: true, far: true });
      rep(decor, G.kiosk, null, 24, 6, () => [s * 5.2, FLOOR, -s * .7, 1.1, s > 0 ? -13 : -1.6], { far: true });
      rep(decor, G.lamp, null, 6, 11, () => [s * 4.6, 7.9, 0, .8, -3], { far: true });
      rep(decor, G.client, null, 48, 4, () => [s * 5.4, FLOOR, -s * 1.1, 1, s > 0 ? -19 : -34], { shadow: true, far: true });
    }
    rep(decor, G.reception, null, 72, 3, () => [-7.6, FLOOR, H, 1.1, -26], { far: true });
    floor('dusk', ['#CFC4B2', '#BFB29D'], '#F4B93A', { base: '#F1DCD6', wire: '#6A6FA0' });
    scatter(12, { mag: 99 });

    // 盡頭的 demo 舞台：大螢幕亮著，客戶已經坐好了
    const g = new THREE.Group(), glow = mat('glow', () => { const m = blockMat({ wave: false }); m.fog = false; return m; });
    const st = mesh(G.demo_stage, glow), sc = mesh(G.demo_screen, glow), a = mesh(G.client, glow), b = mesh(G.client, glow);
    sc.position.set(0, .6, -1.4);
    a.position.set(-5.2, .55, .6); b.position.set(5.2, .55, .6);
    g.add(st, sc, a, b);
    g.scale.setScalar(1.45);
    horizon(g, 80);
  },
  update, dispose,
};

export const THEMES = { factory, canyon, showroom };
