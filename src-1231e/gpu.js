// GPU 發光招牌與機房土地公（原創造型，不是任何真實品牌或人物）。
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
const FONT = { G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'], P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'], U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'] };
// 把 GPU 排成方塊字；side = 1 正面、-1 背面（左右反過來排，從後面看才是正的）
const word = (c, y, z, side, col, glow) => [...'GPU'].flatMap((ch, n) => FONT[ch].flatMap((row, r) => [...row].flatMap((b, i) => b === '1' ? [[c * 1.02, c * 1.02, c * .7, (n * 6 + i - 8) * c * side, y + (3 - r) * c, z * side, col, glow]] : [])));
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

/* ---------- 格鬥：機房土地公（原創角色） ---------- */
const M = g => { const m = mesh(g, MBfix); m.receiveShadow = false; return m; };
export function buildGod() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const SK = '#F0B48A', WH = '#EEF4FF', W2 = '#CBD6E6', RO = '#F4AE1C', RO2 = '#D88F0C', RD = '#D23A2C', RD2 = '#A3281E';
  // 小廟：機櫃當柱子，紅瓦屋頂，匾額就是 GPU 招牌
  g.add(M(geo('tdShrine', () => boxes([
    ...[-1, 1].flatMap(s => [[.72, 3.7, .7, s * 2.05, 1.85, -.75, '#222A3B'], [.8, .16, .78, s * 2.05, .08, -.75, '#E8A200', .08], ...[0, 1, 2, 3, 4, 5, 6].flatMap(k => [[.56, .34, .05, s * 2.05, .5 + k * .48, -.38, '#37435C'], [.07, .07, .04, s * 2.05 - .19, .5 + k * .48, -.35, k % 3 ? CY : '#FF7A3C', 1], [.07, .07, .04, s * 2.05 - .07, .5 + k * .48, -.35, CY, 1]])]),
    [4.9, .26, 1.5, 0, 3.8, -.7, RD], [5.3, .2, 1.7, 0, 4.0, -.7, RD2], [4.2, .3, 1.2, 0, 4.24, -.7, RD], [3.2, .3, .8, 0, 4.52, -.7, RD2], [2.6, .16, .5, 0, 4.74, -.7, '#E8A200', .08],
    ...[-1, 1].flatMap(s => [[.34, .2, 1.7, s * 2.75, 4.14, -.7, RD], [.24, .2, 1.4, s * 2.95, 4.32, -.7, RD2], [.16, .24, .6, s * 3.06, 4.52, -.7, '#E8A200', .1], [.26, .5, .26, s * 1.5, 3.42, .0, RD, .25], [.3, .07, .3, s * 1.5, 3.7, .0, '#E8A200', .1], [.3, .07, .3, s * 1.5, 3.15, .0, '#E8A200', .1]]),
  ]))));
  const plaque = new THREE.Group(); plaque.position.set(0, 4.22, .22); plaque.add(M(geo('tdPlaque', () => boxes([...board(2.0, .92, .16, 0, .05), ...word(.098, 0, .11, 1, '#FFC400', .4), ...bulbs(2.0, .92, .07, 0, .13)])))); plaque.scale.setScalar(.95); g.add(plaque);
  // 土地公：白鬍子、員外帽、金黃長袍，袍子上是電路板的走線
  body.add(M(geo('tdBody', () => boxes([
    [1.9, .5, 1.2, 0, .27, 0, RO2], [1.75, .95, 1.1, 0, .9, 0, RO], [1.5, .35, .95, 0, 1.45, 0, RO], [1.96, .12, 1.26, 0, .08, 0, RD], [1.8, .2, 1.16, 0, .72, 0, RD], [.3, .3, .1, 0, .72, .6, '#8CF7DE', .5],
    [.06, .42, .03, -.5, 1.12, .56, PCB], [.3, .06, .03, -.38, .95, .56, PCB], [.06, .42, .03, .5, 1.12, .56, PCB], [.3, .06, .03, .38, .95, .56, PCB], [.12, .12, .04, -.5, 1.34, .56, '#FFF3C8', .4], [.12, .12, .04, .5, 1.34, .56, '#FFF3C8', .4], [.05, .3, .03, -.7, .32, .61, PCB], [.05, .3, .03, .7, .32, .61, PCB],
    [.5, .22, .5, -.42, -.06, .35, '#2B2F3C'], [.5, .22, .5, .42, -.06, .35, '#2B2F3C'],
  ]))));
  const head = new THREE.Group(); head.position.y = 2.18; body.add(head);
  head.add(M(geo('tdHead', () => boxes([
    [1.5, 1.12, 1.2, 0, 0, 0, SK], [.2, .4, .3, -.82, -.06, 0, SK], [.2, .4, .3, .82, -.06, 0, SK], [.16, .5, .9, -.78, .28, -.1, WH], [.16, .5, .9, .78, .28, -.1, WH],
    [.3, .16, .04, -.5, -.12, .61, '#F0897A'], [.3, .16, .04, .5, -.12, .61, '#F0897A'], [.3, .28, .2, 0, -.06, .66, '#E89A72'],
    ...[-1, 1].flatMap(s => [[.12, .07, .05, s * .47, .1, .62, '#2A1C16'], [.14, .07, .05, s * .36, .15, .62, '#2A1C16'], [.12, .07, .05, s * .25, .1, .62, '#2A1C16'], [.42, .13, .12, s * .4, .33, .64, WH], [.13, .42, .12, s * .66, .17, .64, W2]]), // 笑瞇瞇的眼睛、垂下來的長眉毛
    [.9, .16, .16, 0, -.26, .66, WH], [.24, .2, .14, -.52, -.32, .64, W2], [.24, .2, .14, .52, -.32, .64, W2], [.34, .07, .05, 0, -.38, .64, '#A8322A'],
    [1.42, .42, .34, 0, -.6, .5, WH], [1.14, .36, .34, 0, -.92, .56, W2], [.84, .34, .32, 0, -1.22, .6, WH], [.5, .3, .28, 0, -1.5, .62, W2], [.24, .2, .22, 0, -1.72, .62, WH],
    [1.72, .26, 1.4, 0, .62, 0, RO], [1.76, .1, 1.44, 0, .54, 0, RD], [1.36, .44, 1.1, 0, .94, -.04, RO], [1.4, .08, 1.14, 0, 1.14, -.04, RD], [.5, .22, .5, 0, 1.26, -.04, RO2], [.3, .3, .1, 0, .82, .56, '#8CF7DE', .6],
    ...[-1, 1].flatMap(s => [0, 1, 2, 3].map(k => [.09, .46 - k * .06, .5, s * (.98 + k * .15), .7 + k * .05, 0, k % 2 ? '#C9D3DA' : '#9AA7B2'])), // 帽翅是散熱鰭片
  ]))));
  const halo = M(geo('tdHalo', () => boxes(ring(1.5, 1.36, 1.51, .13, '#FFC400', .3, 0, .08)))); halo.position.set(0, 2.45, -.95); g.add(halo);
  const arm = (s, list, id) => { const a = new THREE.Group(); a.position.set(s * .92, 1.42, .1); a.add(M(geo(id, () => boxes([[.52, .5, .56, s * .18, -.12, .1, RO], [.5, .46, .7, s * .34, -.34, .42, RO], [.56, .5, .14, s * .36, -.34, .8, RD], [.32, .3, .3, s * .36, -.34, .98, SK], ...list])))); body.add(a); return a; };
  const arms = [
    arm(-1, [...[...Array(13)].map((_, k) => [.15, .26, .15, -.36 + (k % 2 ? .02 : -.02), -1.42 + k * .25, 1.0, k % 2 ? '#3E8FD0' : '#2F78B8']), [.36, .42, .34, -.36, 1.92, 1.0, '#CFEFF5', .2], [.42, .1, .4, -.36, 1.68, 1.0, '#E8A200', .1], ...[0, 1, 2, 3].map(k => [.05, .2, .06, -.48 + k * .08, 2.06, 1.18, '#FFC400', .4])], 'tdArmL'), // 網路線拐杖，頭是水晶接頭
    arm(1, [[.86, .24, .44, .36, -.12, 1.12, '#FFC400', .22], [.24, .22, .4, .0, .04, 1.12, '#FFC400', .22], [.24, .22, .4, .72, .04, 1.12, '#FFC400', .22], [.4, .2, .4, .36, .06, 1.12, '#FFD84A', .3], ...word(.042, -.12, 1.36, 1, '#8A4B00', 0).map(q => { const w = [...q]; w[3] += .36; return w; })], 'tdArmR'), // GPU 金元寶
  ];
  const cloud = M(geo('godCloud', () => boxes([[1.4, .5, .9, 0, -.55, 0, '#F6F1E6', .25], [.9, .42, .8, -.95, -.62, .1, '#E6E2EE', .25], [.9, .42, .8, .95, -.62, .1, '#E6E2EE', .25], [.6, .3, .6, -1.55, -.7, 0, '#F6F1E6', .2], [.6, .3, .6, 1.55, -.7, 0, '#F6F1E6', .2], ...[-1.35, 1.35].flatMap(x => [[.42, .56, .16, x, -.06, .55, '#3DAE5B'], [.42, .06, .18, x, .24, .55, '#2C8A45'], [.42, .06, .18, x, -.34, .55, '#2C8A45'], [.22, .2, .02, x, -.04, .64, '#FFF3C8']])]))); g.add(cloud);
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
      halo.rotation.z = t * .5; halo.scale.setScalar(1 + Math.sin(t * 5) * .03); head.rotation.set(Math.sin(t * 2.2) * .06, 0, Math.sin(t * 1.7) * .05); plaque.rotation.z = Math.sin(t * 2.4) * .025;
      body.rotation.y = Math.sin(t * 1.3) * .14; arms[0].rotation.x = -.1 + Math.sin(t * 2.6) * .16; arms[1].rotation.x = -.15 + Math.sin(t * 2.6 + 1.6) * .12; cloud.scale.set(1 + Math.sin(t * 3) * .05, 1, 1);
    },
    dispose() { g.removeFromParent(); },
  };
}
