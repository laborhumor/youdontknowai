// GPU 發光招牌與 CEO 降臨（原創造型，不是任何真實品牌或人物）。
// 跑酷：收集物 gp，吃到後老闆停下來跪拜。格鬥：一場一次的召喚。
import { THREE, scene, MBfix, boxes, mesh, damp, clamp, puff } from './engine.js';
import { S, G, obs, remove, addFps, pop, bossSay } from './state.js';
import { register } from './kinds.js';
import { sfx } from './audio.js';

const once = {}, geo = (k, f) => { if (!once[k]) { once[k] = f(); once[k].userData.shared = true; } return once[k]; };
const DK = '#1D2434', D2 = '#2C3650', GOLD = '#FFBE2E', CY = '#8CF7DE', ST = '#BFC6CC', PCB = '#2F9E8B';
// 像素圓環：格子中心到圓心的距離落在 [a, b] 就放一顆方塊
const ring = (r, a, b, c, col, glow, z = 0, d = c) => { const l = [], n = Math.ceil(r / c); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const q = Math.hypot(i, j) * c; if (q >= a && q <= b) l.push([c, c, d, i * c, j * c, z, col, glow]); } return l; };
const at = (l, x, y, z = 0) => l.map(q => { const w = [...q]; w[3] += x; w[4] += y; w[5] += z; return w; });
const fan = (r, c, hub = GOLD, blade = '#8FA3AE') => [...ring(r, r - c * 1.1, r, c, '#46526E', 0, 0, c * 1.4), [r * 1.5, c * 1.1, c, 0, 0, 0, blade], [c * 1.1, r * 1.5, c, 0, 0, 0, blade], [r * .95, r * .95, c * .6, 0, 0, 0, blade], [r * .5, r * .5, c * 1.8, 0, 0, 0, hub, .9]];

/* ---------- GPU 發光招牌 ---------- */
const FONT = { G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'], P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'], U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'], C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'], E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'] };
// 把 GPU 排成方塊字；side = 1 正面、-1 背面（左右反過來排，從後面看才是正的）
const word = (c, y, z, side, col, glow, s = 'GPU') => [...s].flatMap((ch, n) => FONT[ch].flatMap((row, r) => [...row].flatMap((b, i) => b === '1' ? [[c * 1.02, c * 1.02, c * .7, (n * 6 + i - 8) * c * side, y + (3 - r) * c, z * side, col, glow]] : [])));
const bulbs = (w, h, c, y, z) => { const l = [], nx = Math.round(w / c / 2.4), ny = Math.round(h / c / 2.4); for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) l.push([c, c, c, (i / nx - .5) * w, y + s * h / 2, z, i % 2 ? '#FFF3C8' : CY, 1.1]); for (let i = 1; i < ny; i++) for (const s of [-1, 1]) l.push([c, c, c, s * w / 2, y + (i / ny - .5) * h, z, i % 2 ? '#FFF3C8' : CY, 1.1]); return l; };
const board = (w, h, d, y, c) => [[w, h, d, 0, y, 0, '#141927'], ...[-1, 1].flatMap(s => [[w + c * 2, c * 1.6, d * 1.25, 0, y + s * h / 2, 0, '#E8A200', .08], [c * 1.6, h + c * 2, d * 1.25, s * w / 2, y, 0, '#E8A200', .08]])];
const cardG = () => geo('card', () => boxes([...board(2.12, 1.04, .2, 0, .06), ...[1, -1].flatMap(s => [...word(.106, 0, .13, s, '#FFC63C', .95), ...bulbs(2.12, 1.04, .07, 0, .15 * s)])]));
const haloG = () => geo('halo', () => boxes(ring(1.3, 1.2, 1.31, .11, GOLD, .9, 0, .06)));

const beamG = () => geo('beam', () => { const g = new THREE.BoxGeometry(1.5, 9, .5); g.translate(0, 3.2, 0); return g; });
const beamM = new THREE.MeshBasicMaterial({ color: '#FFC94A', transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); // 遠遠就看得到的光柱

/* ---------- 跑酷：收集物 ---------- */
export const WORSHIP = 4.2;                                 // 老闆跪多久
register('gp', {
  name: 'GPU 招牌', needAt: () => null,
  make(o) { o.pick = true; o.y = 1.0; o.card = mesh(cardG(), MBfix); o.card.scale.setScalar(1); o.halo = mesh(haloG(), MBfix, false);  o.g.add(o.card, o.halo, mesh(beamG(), beamM, false)); },
  update(o, dt, ds) { o.card.rotation.y = Math.sin(S.t * 2.4) * .35; o.card.position.y = Math.sin(S.t * 4) * .09; o.halo.rotation.z = S.t * 1.3; if (ds < 26 && Math.random() < dt * 16) puff(o.x + (Math.random() - .5) * 1.4, o.y + (Math.random() - .5), -o.s, [GOLD, CY], { n: 1, v: .6, up: 1.6, s: .08, l: .6 }); },
  onPick(o) {
    S.score += 500; S.worship = WORSHIP; S.worAt = S.s - S.bossGap; S.bossT = 0; S.sw = null; S.grab = null; S.shake = Math.max(S.shake, .25);
    for (const w of [...obs]) if (w.word && w.s > S.s + 1) { puff(w.x, 1.2, -w.s, ['#7A3FC2', '#FFFDF6'], { n: 8, v: 3, up: 3 }); remove(w); } // 還在半空中的「我今天就要」也收回去
    pop('拿到 GPU！老闆跪了', 'top'); sfx.god(); bossSay('是……是 GPU！', 1.7);
    puff(o.x, 1.1, -o.s, [GOLD, CY, '#fff'], { n: 26, v: 6, up: 5 });
  },
});
const shrine = new THREE.Group(); { const c = mesh(cardG(), MBfix), h = mesh(haloG(), MBfix, false); h.scale.setScalar(1.2); h.position.z = .1; shrine.add(c, h); shrine.visible = false; shrine.userData.halo = h; shrine.traverse(o => o.layers.enable(1)); scene.add(shrine); }
const rug = mesh(geo('rug', () => boxes([[5.4, .08, 7.6, 0, -.06, 0, '#7A3FC2'], [5.0, .02, 7.2, 0, -.01, 0, GOLD], [4.6, .02, 6.8, 0, .005, 0, '#E2392A']])), MBfix); rug.layers.set(1); rug.visible = false; scene.add(rug); // 膜拜用的地毯，只有轉播看得到
// 每格由 boss.js 呼叫：老闆停在原地，距離跟著你跑開的速度拉大
export function worshipStep(dt) {
  if (!(S.worship > 0)) return false;
  const was = S.worship; S.worship = Math.max(0, was - dt);
  S.mute = Math.max(S.mute, .15); S.bossT = 0; S.bossGap = S.s - S.worAt;
  addFps(6.2 * dt);
  const T = WORSHIP - S.worship, p = T - dt;
  if (p < 1.8 && T >= 1.8) bossSay('保佑明天交得出來。', 1.6);
  const beat = q => Math.floor((q - .35) / .72); if (T > .35 && beat(T) !== beat(p)) sfx.pray();
  if (!S.worship) { S.bossGap = Math.min(S.bossGap, 16); bossSay('……等等，我今天就要！', 1.8); shrine.visible = false; }
  return true;
}
export function shrineAt(x, z, t) { shrine.visible = rug.visible = true; rug.position.set(x, 0, z - .9); shrine.position.set(x, 1.75 + Math.sin(t * 3) * .1, z); shrine.rotation.y = Math.sin(t * 1.4) * .35; shrine.userData.halo.rotation.z = t * 1.2; }
export const hideShrine = () => { shrine.visible = rug.visible = false; };
// 磕頭的節奏：0＝挺直舉手，1＝額頭貼地
export const bow = t => { const q = ((t - .1) / .72 % 1 + 1) % 1; return q < .32 ? (q / .32) ** 2 : q < .5 ? 1 : 1 - Math.min(1, (q - .5) / .42) ** .7; };

/* ---------- 格鬥：CEO 降臨（原創角色） ---------- */
const M = g => { const m = mesh(g, MBfix); m.receiveShadow = false; return m; };
export function buildGod() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const SK = '#F3BF9B', HR = '#4A2D25', HR2 = '#33201B', HL = '#6B4335', WT = '#F7F4EE', W2 = '#D9D5CC', NV = '#24468F', NV2 = '#1A3269', GD = '#FFC400', LIP = '#D23A3A';
  // 背後：主管椅和 CEO 大招牌
  g.add(M(geo('ceoChair', () => boxes([
    [2.7, 3.2, .4, 0, 1.75, -1.0, '#7A2430'], [2.86, .16, .46, 0, 3.36, -1.0, GD, .25], [2.86, .16, .46, 0, .16, -1.0, GD, .25], [.16, 3.2, .46, -1.4, 1.75, -1.0, GD, .25], [.16, 3.2, .46, 1.4, 1.75, -1.0, GD, .25],
    ...[-.8, 0, .8].flatMap(x => [.7, 1.5, 2.3, 3.0].map(y => [.12, .12, .06, x, y, -.77, GD, .3])), ...[-.4, .4].flatMap(x => [1.1, 1.9, 2.65].map(y => [.12, .12, .06, x, y, -.77, GD, .3])),
    ...[-1, 1].flatMap(s => [[.44, .24, 1.3, s * 1.62, 1.0, -.45, '#7A2430'], [.5, .08, 1.36, s * 1.62, 1.15, -.45, GD, .25], [.2, .9, .2, s * 1.62, .5, -.8, '#3A3F4C'], [.13, 1.3, .13, s * 1.0, 3.9, -1.0, GD, .2]]),
  ]))));
  const plaque = new THREE.Group(); plaque.position.set(0, 4.62, -.7); plaque.add(M(geo('ceoPlaque', () => boxes([...board(2.5, 1.14, .18, 0, .06), ...word(.124, 0, .12, 1, GD, .4, 'CEO'), ...bulbs(2.5, 1.14, .08, 0, .14)])))); g.add(plaque);
  // 執行長：長捲髮、白西裝、深藍大衣披在肩上、白球鞋（原創角色）
  body.add(M(geo('ceoBody', () => boxes([
    ...[-1, 1].flatMap(s => [[.52, .12, .86, s * .36, -.3, .1, '#FFFFFF', .2], [.46, .26, .74, s * .36, -.11, .06, WT, .12], [.48, .07, .3, s * .36, -.02, .12, GD, .3], [.46, .82, .52, s * .35, .34, 0, WT, .12], [.03, .8, .02, s * .35, .34, .27, W2]]),
    [1.36, .55, .84, 0, 1.0, 0, WT, .12], [1.46, .62, .88, 0, 1.52, 0, WT, .12], [1.4, .12, .88, 0, .76, 0, WT, .12],
    [.42, .72, .06, 0, 1.46, .44, NV], [.17, .8, .08, -.27, 1.42, .47, W2, .1], [.17, .8, .08, .27, 1.42, .47, W2, .1], [.12, .12, .06, 0, 1.0, .46, GD, .4], [.12, .12, .06, 0, .84, .46, GD, .4], [.22, .1, .05, -.5, 1.58, .47, GD, .4],
    [.4, .16, .4, 0, 1.86, 0, SK], [.5, .05, .06, 0, 1.76, .43, GD, .4],
    [2.1, .26, .95, 0, 1.76, -.2, NV], [2.2, 1.95, .2, 0, .86, -.58, NV], [2.24, .1, .24, 0, -.1, -.58, GD, .25], ...[-1, 1].flatMap(s => [[.34, 1.85, .7, s * .98, .92, -.32, NV2], [.1, 1.9, .08, s * .84, .9, .05, GD, .25], [.38, .16, .9, s * .96, 1.88, -.1, GD, .25]]), // 披著的大衣
  ]))));
  const head = new THREE.Group(); head.position.y = 2.5; body.add(head);
  head.add(M(geo('ceoHead', () => boxes([
    [1.36, 1.2, 1.14, 0, 0, 0, SK, .08], [1.1, .1, 1.0, 0, -.62, .02, SK, .08],
    ...[-1, 1].flatMap(s => [[.3, .24, .03, s * .34, .02, .58, '#FFFFFF', .25], [.17, .24, .04, s * .32, .01, .59, '#4A2A1E'], [.06, .08, .03, s * .32 + .04, .07, .61, '#FFFFFF', .4], [.36, .06, .05, s * .35, .16, .59, '#2A1714'], [.08, .06, .05, s * .54, .12, .59, '#2A1714'], [.34, .06, .04, s * .34, .3, .58, HR2], [.24, .1, .03, s * .46, -.2, .58, '#F0928A'], [.09, .16, .09, s * .74, -.26, .2, GD, .5]]),
    [.12, .16, .08, 0, -.1, .6, '#E3A27E'], [.38, .07, .04, 0, -.32, .59, LIP], [.26, .06, .04, 0, -.38, .59, '#B82C30'], [.08, .06, .04, -.22, -.29, .59, LIP], [.08, .06, .04, .22, -.29, .59, LIP],
    [1.5, .34, 1.3, 0, .66, -.03, HR], [1.3, .16, 1.1, .04, .88, -.05, HL], [.86, .24, .16, -.26, .5, .6, HR], [.5, .2, .16, .44, .54, .6, HL], [.26, .2, .14, -.58, .36, .6, HR], // 側分瀏海
    ...[-1, 1].flatMap(s => [[.24, 1.0, 1.1, s * .76, .24, -.12, HR], [.3, .5, .8, s * .82, -.44, -.18, HL], [.34, .46, .7, s * .92, -.84, -.14, HR], [.3, .4, .54, s * .84, -1.2, -.02, HL], [.24, .28, .4, s * .92, -1.5, .06, HR]]),
    [1.5, 1.7, .26, 0, -.16, -.68, HR2], [1.3, .5, .3, 0, -1.16, -.7, HR],
    ...[-1, 1].flatMap(s => [[.2, .9, .3, s * .74, .1, .42, HR], [.27, .42, .34, s * .74, -.5, .44, HL], [.3, .36, .36, s * .66, -.82, .48, HR], [.26, .3, .32, s * .72, -1.1, .5, HL], [.2, .2, .26, s * .64, -1.32, .5, HR]]), // 垂到胸前的捲髮
  ]))));
  const arm = (s, list, id) => { const a = new THREE.Group(); a.position.set(s * .8, 1.6, .05); a.add(M(geo(id, () => boxes([[.4, .44, .48, s * .14, -.1, .06, WT, .12], [.36, .38, .6, s * .28, -.28, .4, WT, .12], [.42, .42, .12, s * .3, -.28, .7, W2, .1], [.32, .32, .32, s * .3, -.28, .9, SK, .08], ...list])))); body.add(a); return a; };
  const arms = [
    arm(-1, [[.24, 2.5, .24, -.3, .1, .95, NV], [.28, .12, .28, -.3, .62, .95, GD, .35], [.28, .12, .28, -.3, 1.36, .95, GD, .35], [.07, .9, .07, -.14, .95, 1.02, GD, .35], [.2, .3, .2, -.3, -1.3, .95, GD, .35], [.12, .26, .12, -.3, -1.56, .95, '#FFF3C8', .6]], 'ceoArmL'), // 超大簽核鋼筆
    arm(1, [[.4, .44, .12, .3, .02, 1.02, SK, .08], ...[0, 1, 2, 3].map(k => [.085, .28, .1, .14 + k * .105, .36, 1.02, SK, .08]), [.1, .22, .1, .06, .02, 1.04, SK, .08], [.34, .08, .34, .3, -.12, .9, GD, .35]], 'ceoArmR'), // 舉手：停
  ];
  const cloud = M(geo('ceoBase', () => boxes([[3.9, .3, 2.0, 0, -.54, 0, '#B5202C'], [4.0, .08, 2.1, 0, -.4, 0, GD, .2], [4.0, .1, 2.1, 0, -.72, 0, GD, .2], [2.4, .04, 2.02, 0, -.36, .02, '#D8303C']]))); g.add(cloud); // 紅毯
  g.visible = false; g.scale.setScalar(innerWidth < innerHeight * .8 ? .6 : .72); scene.add(g);
  const st = { k: 0, want: 0, x: 0 };
  return {
    g, st,
    show(x) { st.want = 1; st.k = 0; st.x = x; g.visible = true; },
    hide() { st.want = 0; },
    update(dt, t, x) {
      if (!g.visible) return;
      st.k = damp(st.k, st.want, st.want ? 4.2 : 7, dt); st.x = damp(st.x, x, 3, dt);
      if (!st.want && st.k < .03) { g.visible = false; return; }
      g.position.set(st.x, -4.4 + st.k * 5.5 + Math.sin(t * 2.2) * .1, -2.9);
      head.rotation.set(Math.sin(t * 2.2) * .06, 0, Math.sin(t * 1.7) * .05); plaque.rotation.z = Math.sin(t * 2.4) * .025;
      body.rotation.y = Math.sin(t * 1.3) * .14; arms[0].rotation.x = -.1 + Math.sin(t * 2.6) * .16; arms[1].rotation.x = -.15 + Math.sin(t * 2.6 + 1.6) * .12; 
    },
    dispose() { g.removeFromParent(); },
  };
}
