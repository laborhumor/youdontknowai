// 載入 models.json（灰盒）與 models2.json（正式版），組出所有方塊／CAD 幾何，放進 G。
import { THREE, LW, FLOOR, H, boxes, cads, cyl, sph, tor, bxg, caps, xf, parsePal, setPal } from './engine.js';
import { G } from './state.js';

const V3 = THREE.Vector3;
const load = async f => { try { const r = await fetch(new URL('../' + f, import.meta.url)); return r.ok ? await r.json() : null; } catch { return null; } };
const [MD, MD2] = await Promise.all([load('models.json'), load('models2.json')]);
setPal(parsePal(MD.pal));
export const HD = MD.hero, NAMES = MD.names, BOSS = MD.boss, PROPS = { ...MD.props, ...MD2?.props };
for (const k in MD.props) G[k] = boxes(MD.props[k]);

export const CR = '#EFE7D3', TL = '#2E9C8F', DK = '#33353E', ST = '#BFC6CC', YL = '#FFB627', NV = '#3D6A9E';

/* ---------- 輸送帶模組，8 公尺一段 ---------- */
{
  const L = [], CHEV = ['......YY......', '.....YYYY.....', '....YY..YY....', '...YY....YY...', '..YY......YY..', '.YY........YY.'];
  for (const s of [-1, 1]) {
    const x = s * (1.5 * LW + .08);
    for (let i = 0; i < 4; i++) L.push([.18, .4, 1.98, x, -.08, -1 - 2 * i, CR], [.21, .07, 1.97, x, .14, -1 - 2 * i, TL], [.05, .1, 1.7, x + s * .1, -.06, -1 - 2 * i, YL]);
    L.push([.14, .18, .18, x, .26, -2, DK], [.03, .08, .08, x - s * .08, .27, -2, '#8CF7DE', 1.2], [.14, .18, .18, x, .26, -6, DK]);
    for (const z of [-1.2, -5.2]) L.push([.2, -FLOOR - .28, .24, x - s * .06, (FLOOR - .28) / 2, z, CR], [.3, .08, .36, x - s * .06, FLOOR + .04, z, DK]);
  }
  for (const s of [-.5, .5]) for (let i = 0; i < 4; i++) L.push([.14, .16, 1.98, s * LW, -.05, -1 - 2 * i, CR]);
  for (let l = -1; l <= 1; l++) {
    for (let i = 0; i < 8; i++) L.push([LW - .16, .2, .992, l * LW, -.1, -.5 - i, l ? '#2F9E8B' : '#278A7B']);
    for (let c = 0; c < 4; c++) CHEV.forEach((r, j) => { // 箭頭圖案，連續的格子併成一條
      let i = 0;
      while (i < r.length) {
        if (r[i] !== 'Y') { i++; continue; }
        let e = i; while (r[e] === 'Y') e++;
        L.push([(e - i) / 14, 0, 1 / 14, l * LW + ((i + e) / 2 / 14 - .5), .006, -1.25 - 2 * c + (j - 2.5) / 14, '#F7EFD9']);
        i = e;
      }
    });
  }
  G.belt = boxes(L);
  const C = [];
  for (const s of [-1, 1]) C.push([cyl(.13, 8, 10, .13, 8), s * (1.5 * LW + .1), 0, -4, H, 0, 0], [cyl(.1, 1.1, 10), s * 2.5, -.6, -1.2], [cyl(.1, 1.1, 10), s * 2.5, -.6, -5.2]);
  for (let i = 0; i < 16; i++) C.push([cyl(.11, 3 * LW, 8, .11, 3), 0, -.12, -.25 - i * .5, 0, 0, H]);
  C.push([new THREE.PlaneGeometry(3 * LW, 8, 6, 14), 0, -.02, -4, -H, 0, 0]);
  G.beltC = cads(C);
}

/* ---------- 廠房，6 公尺一段 ---------- */
{
  const X = 10.2, L = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const z = -1 - 2 * i;
      L.push([.3, 1.7, 1.98, s * X, FLOOR + .85, z, NV], [.34, .18, 1.99, s * X, FLOOR + 1.78, z, YL], [.26, 1.1, 1.98, s * X, FLOOR + 2.4, z, '#F0E4C6'], [.26, 2.2, 1.98, s * X, FLOOR + 8, z, '#F0E4C6']);
    }
    L.push([.12, 4.2, 5.6, s * (X + .06), FLOOR + 5, -3, '#BFE4F8', .75]);
    for (let i = 0; i < 4; i++) L.push([.2, 4.2, .16, s * X, FLOOR + 5, -.2 - i * 1.86, '#4F8FA6']);
    L.push([.2, .16, 6, s * X, FLOOR + 4.4, -3, '#4F8FA6'], [.2, .16, 6, s * X, FLOOR + 5.8, -3, '#4F8FA6'], [.5, 9.2, .5, s * (X - .2), FLOOR + 4.6, -.1, '#4F8FA6']);
  }
  G.wall = boxes(L);
  G.trussB = xf(G.truss, 1.12, 0, 0, 7.4, -.1);
  const C = [];
  for (const s of [-1, 1]) {
    C.push([new THREE.PlaneGeometry(6, 9.2, 5, 7), s * X, FLOOR + 4.6, -3, 0, -s * H, 0], [cyl(.3, 9.2, 14, .3, 8), s * (X - .3), FLOOR + 4.6, -.1], [cyl(.2, 6, 12, .2, 6), s * (X - .5), 6, -3, H, 0, 0]);
    for (let i = 0; i < 3; i++) C.push([tor(.42, .06, 18), s * (X - .35), 2 + i * 1.7, -3, 0, H, 0]);
  }
  C.push([cyl(.12, 20, 10, .12, 12), 0, 7.4, -.1, 0, 0, H], [cyl(.12, 20, 10, .12, 12), 0, 8.3, -.1, 0, 0, H]);
  for (let i = 0; i < 9; i++) C.push([cyl(.05, 2.3, 6), -8.9 + i * 2.2, 7.85, -.1, 0, 0, i % 2 ? 1.18 : -1.18]);
  G.wallC = cads(C);
}

/* ---------- 障礙物 ---------- */
G.rackC = cads([[bxg(1.05, 2.75, .9, 3, 8, 2), 0, 1.375, 0], ...[0, 1, 2, 3].flatMap(i => [[new THREE.CircleGeometry(.2, 16), -.24, .5 + i * .6, .47], [new THREE.CircleGeometry(.2, 16), .24, .5 + i * .6, .47]])]);
G.robotC = cads([[cyl(.52, .1, 26), 0, .05, 0], [cyl(.38, .4, 24, .32), 0, .28, 0], [cyl(.4, .3, 24), 0, .64, 0], [sph(.34), 0, .95, 0], [caps(.2, .95), 0, 1.5, -.12, -.22, 0, 0], [cyl(.28, .5, 20), 0, 2.05, -.26, 0, 0, H], [caps(.17, .8), 0, 1.98, -.8, -1.25, 0, 0], [sph(.17), 0, 1.8, -1.3], [cyl(.12, .3, 14, .06), 0, 1.6, -1.38], [tor(.5, .05, 20, 3), 0, 1.6, .15, 0, H, .4]]);
G.hurdleC = cads([[cyl(.15, 1.4, 22, .15, 6), 0, .5, 0, 0, 0, H], [sph(.2), -.7, .5, 0], [sph(.2), .7, .5, 0], [cyl(.07, .5, 12), -.5, .25, 0], [cyl(.07, .5, 12), .5, .25, 0], [tor(.2, .05), -.5, .05, 0, H, 0, 0], [tor(.2, .05), .5, .05, 0, H, 0, 0]]);

function beamB(n) { // 寬 n 道的橫樑
  const w = n * LW - .1, L = [[w, .72, .5, 0, 1.4, 0, YL], [w + .04, .1, .54, 0, 1.79, 0, DK], [w + .04, .1, .54, 0, 1.0, 0, DK]], k = Math.round(w / .5);
  for (let i = 0; i < k; i++) L.push([.22, .62, .56, -w / 2 + (i + .5) * w / k, 1.4, 0, DK]);
  for (const s of [-1, 1]) L.push([.12, 6, .12, s * (w / 2 - .3), 4.7, 0, '#4F8FA6'], [.3, .16, .3, s * (w / 2 - .3), 1.9, 0, '#E2402E']);
  return boxes(L);
}
function beamC(n) {
  const w = n * LW - .1;
  return cads([[cyl(.38, w, 26, .38, 5 * n), 0, 1.42, 0, 0, 0, H], ...[-1, 0, 1].map(i => [tor(.42, .07, 26), i * (w / 2 - .15), 1.42, 0, 0, H, 0]), [cyl(.06, 6, 10, .06, 6), -w / 2 + .3, 4.7, 0], [cyl(.06, 6, 10, .06, 6), w / 2 - .3, 4.7, 0]]);
}
for (const n of [1, 2, 3]) { G['beam' + n] = beamB(n); G['beamC' + n] = beamC(n); }
G.rackO = xf(G.rack0, 1.02);
G.rackO2 = xf(G.rack1, 1.02);

{ // 棧板紙箱堆
  const g = [];
  const put = (l, x, y, z, ry = 0) => {
    const q = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), ry);
    for (const b of l) {
      const p = new V3(b[3], b[4], b[5]).applyQuaternion(q), r = q.clone().multiply(new THREE.Quaternion(b[6], b[7], b[8], b[9]));
      g.push([b[0], b[1], b[2], p.x + x, p.y + y, p.z + z, r.x, r.y, r.z, r.w, b[10]]);
    }
  };
  const c = MD.props.carton;
  put(MD.props.pallet, 0, 0, 0);
  for (const [x, r] of [[-.32, 0], [.32, .04]]) { put(c, x, .17, .24, r); put(c, x, .17, -.28, -r); put(c, x, .59, .2, r * 2); put(c, x, .59, -.3, r); }
  put(c, .02, 1.01, .1, .14); put(c, -.1, 1.01, -.35, -.1); put(c, .06, 1.43, -.1, .3);
  G.stack = boxes(g);
  G.stackC = cads([[bxg(1.3, .16, 1.1, 5, 1, 5), 0, .08, 0], [sph(.34, 18), -.32, .5, .24], [sph(.34, 18), .32, .5, .24], [sph(.34, 18), -.32, .5, -.28], [sph(.34, 18), .32, .5, -.28], [cyl(.36, .7, 22), 0, 1.05, 0], [sph(.36, 18), 0, 1.5, 0]]);
}
{ // 爆面螺絲
  const a = [[cyl(.3, 1.0, 22, .3, 10), .2, 0, 0, 0, 0, H], [new THREE.CylinderGeometry(.78, .78, .36, 6, 5), -.5, 0, 0, 0, 0, H], [cyl(.84, .1, 40), -.3, 0, 0, 0, 0, H], [sph(.3, 16), .7, 0, 0]];
  for (let i = 0; i < 9; i++) a.push([tor(.36, .055, 30), -.14 + i * .1, 0, 0, 0, H, 0]);
  G.screwC = cads(a);
  G.boltB = xf(G.screw, .95);
}
{ // 蹬牆面
  const L = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) L.push([.24, 1.06, 1.98, 0, FLOOR + .55 + j * 1.08 + 1.1, -1 - i * 2, (i + j) % 2 ? '#F0E4C6' : '#E2F0EA']);
  for (let i = 0; i < 6; i++) L.push([.3, .16, 1.9, 0, 3.4, -1 - i * 2, TL], [.3, 1.2, .3, 0, FLOOR + .6, -1 - i * 2, DK]);
  G.wallPB = boxes(L);
  const arrow = s => { const A = []; for (let i = 0; i < 6; i++) for (let k = 0; k < 5; k++) for (const u of [-1, 1]) A.push([.03, .13, .13, s * .13, 1.35 + u * k * .13, -1.3 - i * 2 + k * .13, YL]); return boxes(A); };
  G.arrL = arrow(1); G.arrR = arrow(-1);
  G.wallPC = cads([[bxg(.2, 3.2, 12, 1, 7, 18), 0, 1.6, -6], ...[0, 1, 2, 3].map(i => [cyl(.16, 4.2, 14, .16, 6), 0, 1, -1 - i * 3.3])]);
}
G.check = boxes([[1, 0], [2, 1], [3, 2], [4, 3], [5, 4], [0, 1], [-1, 2]].map(([x, y]) => [.105, .2, .12, (x - 2) * .1, y * .1 - .16, 0, y > 3 ? '#A8F27A' : '#5FCF3E', .25]));
G.cup = boxes([[.34, .4, .34, 0, 0, 0, '#F6F1E6'], [.38, .07, .38, 0, .22, 0, '#5E3428'], [.36, .14, .36, 0, -.02, 0, '#E2392A'], [.1, .06, .06, .22, .08, 0, '#F6F1E6'], [.06, .22, .06, .28, 0, 0, '#F6F1E6'], [.1, .06, .06, .22, -.1, 0, '#F6F1E6'], [.07, .07, .07, -.05, .36, 0, '#FFFFFF', .4], [.07, .07, .07, .05, .5, .02, '#FFFFFF', .4]]);
G.amr2 = boxes(MD.props.amr);

/* ---------- 正式版新模型：models2.json 的每個 prop 都變成 G[名稱] ---------- */
if (MD2) { const pal = MD2.pal && parsePal(MD2.pal); for (const k in MD2.props) G[k] = boxes(MD2.props[k], pal); }
for (const k in G) G[k].userData.shared = true;
