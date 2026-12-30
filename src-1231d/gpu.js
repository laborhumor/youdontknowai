// GPU 發光招牌與 GPU 大神（原創造型，不是任何真實品牌或人物）。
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

/* ---------- 格鬥：GPU 大神 ---------- */
const M = g => { const m = mesh(g, MBfix); m.receiveShadow = false; return m; };
export function buildGod() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  body.add(M(geo('godBody', () => boxes([
    ...board(3.5, 2.95, .5, 2.05, .1), ...word(.178, 1.42, .3, 1, '#FFC400', .28), ...bulbs(3.5, 2.95, .13, 2.05, .36),
    ...[-3, -2, -1, 0, 1, 2, 3].map(i => [.17, .72 - Math.abs(i) * .13, .42, i * .32, 3.88 - Math.abs(i) * .06, 0, i % 2 ? '#F0D58A' : GOLD, .35]), // 散熱鰭片當皇冠
    [1.2, .24, .4, 0, .42, 0, PCB], ...[-4, -3, -2, -1, 0, 1, 2, 3, 4].map(i => [.09, .2, .3, i * .12, .22, 0, GOLD, .5])]))));
  const eyes = [-.62, .62].map(x => { const e = M(geo('godEye', () => boxes(fan(.4, .1, CY, '#A9B8C8')))); e.position.set(x, 2.82, .32); body.add(e); return e; }); // 風扇當眼睛
  const halo = M(geo('godHalo', () => boxes([...ring(2.65, 2.42, 2.66, .19, '#FFC400', .25, 0, .1), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i / 8 * Math.PI * 2; return [.3, .3, .12, Math.cos(a) * 3.05, Math.sin(a) * 3.05, 0, '#FFF3C8', 1]; })]))); halo.position.set(0, 2.2, -.5); g.add(halo);
  const arms = [-1, 1].map(s => { // 供電線當手臂，末端是插頭
    const a = new THREE.Group(); a.position.set(s * 1.82, 2.1, .05);
    a.add(M(geo('godArm' + s, () => boxes([...[0, 1, 2, 3, 4, 5, 6, 7].map(i => [.24, .24, .24, s * (.12 + i * .19), Math.sin(i / 7 * Math.PI * .5) * 1.1 - i * .015, i * .05, i % 2 ? '#3A4358' : '#232B3D']), [.5, .46, .4, s * 1.72, 1.2, .42, '#10231F'], [.54, .1, .44, s * 1.72, 1.02, .42, GOLD, .5], ...[0, 1, 2, 3].map(i => [.07, .18, .07, s * 1.72 - .16 + i * .107, 1.5, .42, '#FFF3C8', .6])])))); g.add(a); return a;
  });
  const cloud = M(geo('godCloud', () => boxes([[1.4, .5, .9, 0, -.55, 0, '#F6F1E6', .25], [.9, .42, .8, -.95, -.62, .1, '#E6E2EE', .25], [.9, .42, .8, .95, -.62, .1, '#E6E2EE', .25], [.6, .3, .6, -1.55, -.7, 0, '#F6F1E6', .2], [.6, .3, .6, 1.55, -.7, 0, '#F6F1E6', .2]]))); g.add(cloud);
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
      halo.rotation.z = t * .5; halo.scale.setScalar(1 + Math.sin(t * 5) * .03); eyes[0].rotation.z = t * 7; eyes[1].rotation.z = -t * 7;
      body.rotation.y = Math.sin(t * 1.3) * .14; arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (.1 + Math.sin(t * 2.6) * .16); }); cloud.scale.set(1 + Math.sin(t * 3) * .05, 1, 1);
    },
    dispose() { g.removeFromParent(); },
  };
}
