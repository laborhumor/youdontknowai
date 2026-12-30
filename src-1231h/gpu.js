// GPU 發光招牌與退休老學長（原創造型，不是任何真實品牌或人物）。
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

/* ---------- 格鬥：退休老學長（原創角色） ---------- */
const M = g => { const m = mesh(g, MBfix); m.receiveShadow = false; return m; };
export function buildGod() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const SK = '#EDB088', WH = '#EEF4FF', W2 = '#CBD6E6', BL = '#2B2E38', BL2 = '#191B22', OR = '#FF8A1E', BR = '#9A5A22';
  // 背後是兩座機櫃和一塊大招牌
  g.add(M(geo('snRack', () => boxes([
    ...[-1, 1].flatMap(s => [[.8, 3.9, .7, s * 2.05, 1.8, -.75, '#222A3B'], [.88, .14, .78, s * 2.05, -.1, -.75, '#E8A200', .08], ...[0, 1, 2, 3, 4, 5, 6].flatMap(k => [[.62, .36, .05, s * 2.05, .3 + k * .5, -.38, '#37435C'], [.07, .07, .04, s * 2.05 - .2, .3 + k * .5, -.35, k % 3 ? CY : '#FF7A3C', 1], [.07, .07, .04, s * 2.05 - .07, .3 + k * .5, -.35, CY, 1]])]),
    [4.95, .34, .9, 0, 3.86, -.7, '#2C3650'], [5.05, .08, .96, 0, 4.04, -.7, '#E8A200', .08], [5.05, .08, .96, 0, 3.68, -.7, '#E8A200', .08],
    ...[-1, 1].flatMap(s => [[.12, .5, .12, s * 1.3, 4.2, -.5, '#8E9AA8'], ...[0, 1, 2, 3, 4].map(k => [.12, .13, .12, s * (1.62 - k * .07), 3.6 - k * .12, -.2, ['#E2392A', '#FFBE2E', '#2F78D0', '#8A4FD0', '#F08A24'][k]])]),
  ]))));
  const plaque = new THREE.Group(); plaque.position.set(0, 4.62, -.2); plaque.add(M(geo('snPlaque', () => boxes([...board(2.5, 1.14, .18, 0, .06), ...word(.124, 0, .12, 1, '#FFC400', .4), ...bulbs(2.5, 1.14, .08, 0, .14)])))); g.add(plaque);
  // 退休老學長：蓬亂白髮、護目鏡、黑色連身工作服配橘色反光條、脖子掛毛巾、白底球鞋
  body.add(M(geo('snBody', () => boxes([
    ...[-1, 1].flatMap(s => [[.62, .13, .9, s * .43, -.3, .1, '#FFFFFF'], [.56, .28, .76, s * .43, -.1, .06, '#D8402F'], [.5, .16, .2, s * .43, -.15, .47, '#FFFFFF'], [.3, .05, .3, s * .43, .06, .25, '#FFFFFF'], [.6, .16, .66, s * .43, .1, 0, BL2], [.56, .5, .62, s * .43, .4, 0, BL], [.6, .08, .66, s * .43, .3, 0, OR, .35], [.3, .24, .05, s * .46, .42, .32, BL2]]),
    [1.72, 1.2, 1.02, 0, 1.2, 0, BL], [1.76, .09, 1.06, 0, 1.2, 0, OR, .35], [1.76, .05, 1.07, 0, 1.12, 0, '#E9EEF5', .2], [1.76, .09, 1.06, 0, 1.04, 0, OR, .35], [.06, 1.1, .04, 0, 1.2, .52, '#E9EEF5'],
    ...[-1, 1].flatMap(s => [[.42, .32, .06, s * .46, 1.42, .52, BL2], [.44, .08, .08, s * .46, 1.56, .53, OR, .3]]), [.05, .26, .05, -.38, 1.62, .57, '#FFBE2E'], [.05, .22, .05, -.5, 1.6, .57, '#E2392A'],
    [1.8, .2, 1.1, 0, .72, 0, BR], [.26, .24, .1, 0, .72, .55, '#FFBE2E'], [.34, .4, .2, -.68, .6, .55, '#5E3818'], [.08, .34, .08, -.76, .86, .56, '#BFC6CC'], [.08, .3, .08, -.62, .84, .56, '#E2392A'], [.42, .42, .16, .66, .56, .58, '#2F78D0'], [.18, .18, .18, .66, .56, .58, '#14181F'],
    [1.34, .22, 1.1, 0, 1.82, 0, '#F7F4EA'], [.26, .7, .08, -.42, 1.5, .58, '#F7F4EA'], [.26, .56, .08, .42, 1.56, .58, '#F7F4EA'], [.26, .07, .1, -.42, 1.24, .58, '#2F78D0'], [.26, .07, .1, .42, 1.36, .58, '#2F78D0'],
  ]))));
  const head = new THREE.Group(); head.position.y = 2.5; body.add(head);
  head.add(M(geo('snHead', () => boxes([
    [1.5, 1.24, 1.22, 0, 0, 0, SK], [.2, .36, .3, -.82, -.04, .02, SK], [.2, .36, .3, .82, -.04, .02, SK], [1.3, .12, .04, 0, -.54, .61, '#D99A72'],
    [.3, .15, .04, -.52, -.14, .62, '#E98C76'], [.3, .15, .04, .52, -.14, .62, '#E98C76'], [.32, .34, .24, 0, -.02, .68, '#DB8F68'],
    ...[-1, 1].flatMap(s => [
      [.5, .36, .05, s * .37, .11, .64, '#D6FFF4', .12], [.14, .18, .04, s * .33, .09, .675, '#2A1C16'], [.06, .06, .03, s * .33 + .05, .14, .69, '#FFFFFF', .3],           // 鏡片後面的眼睛
      [.62, .08, .14, s * .37, .31, .68, '#0F8F86', .08], [.62, .08, .14, s * .37, -.09, .68, '#0F8F86', .08], [.08, .36, .14, s * .64, .11, .68, '#0F8F86', .08], [.08, .36, .14, s * .1, .11, .68, '#0F8F86', .08],  // 護目鏡的框
      [.05, .16, .03, s * .37 + .15, .13, .69, '#FFFFFF', .4],
      [.14, .16, 1.1, s * .8, .11, .1, '#3A3F4C'],                                                                                                                          // 鬆緊帶
      [.48, .15, .16, s * .4, .45, .68, WH, .3], [.14, .14, .16, s * .68, .4, .66, W2, .2]]),   // 濃濃的白眉毛
    [.62, .2, .03, 0, -.33, .62, '#7A2A22'], [.56, .09, .04, 0, -.28, .63, '#FFFFFF'], [.09, .1, .05, .1, -.28, .635, '#7A2A22'], ...[-1, 1].flatMap(s => [[.05, .22, .03, s * .4, -.3, .62, '#C98A62'], [.12, .04, .03, s * .66, .02, .62, '#C98A62'], [.12, .04, .03, s * .66, -.06, .62, '#C98A62']]), 
[.14, .08, .1, 0, .13, .69, '#0F8F86', .08], [1.54, .16, .08, 0, .11, -.77, '#3A3F4C'], // 露齒笑（缺一顆）、皺紋、鼻樑上的橋
    [1.46, .2, 1.2, 0, .7, -.02, WH, .3], [.2, .8, .95, -.84, .24, -.16, WH, .3], [.2, .8, .95, .84, .24, -.16, WH, .3], [1.5, .9, .18, 0, .2, -.66, W2, .2],
    [.34, .36, .5, -1.02, .4, -.12, WH, .3], [.34, .36, .5, 1.02, .4, -.12, WH, .3], [.26, .26, .36, -1.14, .12, -.2, W2, .2], [.26, .26, .36, 1.14, .12, -.2, W2, .2], [.24, .24, .3, -1.18, .62, -.2, W2, .2], [.24, .24, .3, 1.18, .62, -.2, W2, .2],
    [.5, .3, .6, -.36, .92, -.05, WH, .3], [.44, .4, .5, .08, .98, -.1, W2, .2], [.42, .26, .5, .48, .9, 0, WH, .3], [.2, .24, .24, -.16, 1.18, -.05, WH, .3],           // 沒空整理的頭髮
    [.07, .07, .8, .97, .16, .3, '#FFBE2E'], [.07, .07, .1, .97, .16, .74, '#2A1C16'],                                                                    // 耳朵夾一支鉛筆
  ]))));
  const arm = (s, list, id) => { const a = new THREE.Group(); a.position.set(s * .9, 1.62, .05); a.add(M(geo(id, () => boxes([[.5, .52, .56, s * .16, -.12, .06, BL], [.44, .44, .62, s * .32, -.32, .4, BL], [.5, .48, .16, s * .34, -.32, .72, BL2], [.48, .48, .1, s * .33, -.32, .54, OR, .35], [.38, .38, .36, s * .34, -.32, .94, SK], ...list])))); body.add(a); return a; };
  const arms = [
    arm(-1, [...[...Array(12)].map((_, k) => [.15, .27, .15, -.34 + (k % 2 ? .02 : -.02), -1.4 + k * .26, .98, k % 2 ? '#F2A02C' : '#D9851A']), [.38, .44, .36, -.34, 1.86, .98, '#CFEFF5', .2], [.44, .1, .42, -.34, 1.6, .98, '#3A4358'], ...[0, 1, 2, 3].map(k => [.05, .2, .06, -.46 + k * .08, 2.0, 1.17, '#FFC400', .4])], 'snArmL'), // 一條超大網路線當手杖
    arm(1, [[.13, .3, .14, .24, -.04, .98, SK], [.36, .06, .06, .36, -.26, 1.13, '#C98A62'], [.36, .05, .06, .36, -.38, 1.13, '#C98A62']], 'snArmR'), // 比讚
  ];
  const cloud = M(geo('snBase', () => boxes([[3.3, .42, 1.5, 0, -.6, 0, '#222A3B'], [3.4, .07, 1.6, 0, -.4, 0, '#E8A200', .08], [3.4, .07, 1.6, 0, -.8, 0, '#E8A200', .08], ...[...Array(9)].flatMap((_, k) => [[.2, .22, .05, (k - 4) * .34, -.6, .76, '#37435C'], [.06, .06, .04, (k - 4) * .34, -.56, .8, k % 3 ? CY : '#FF7A3C', 1]])]))); g.add(cloud); // 踩著一座躺平的機櫃飄下來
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
