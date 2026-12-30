// 三個關底：螺絲、印表機、99% 進度條。介面見 SPEC.md。
// 全部用「關底跑了幾公尺」f 推進，不看時間，慢動作或 RTX 都不會錯位。時間到一定過得去，只是比較不體面。
// 關底丟出來的障礙走一般的 spawn()，所以碰撞、機器人、老闆撞飛都沿用同一套。
import { THREE, scene, LW, H, MB, MBfix, MCfix, MCdodge, U, clamp, lerp, damp, ez, rnd, boxes, cads, cyl, tor, mesh, bent, blockMat, puff, textTex, marker, emptyGroup } from './engine.js';
import { S, G, opt, touch, addFps, pop, bossSay, teach, remove, obs } from './state.js';
import { sfx } from './audio.js';
import { register, spawn, throwAtBoss } from './kinds.js';
import { yell } from './boss.js';
import './cables.js'; // 走線與亂線

const snd = (...names) => { for (const n of names) if (n in sfx) { sfx[n](); return; } };
const model = (name, fallback) => G[name] || (G[name] = fallback());
const once = {}; const geo = (k, f) => { if (!once[k]) { once[k] = f(); once[k].userData.shared = true; } return once[k]; };
const edge = bent(new THREE.MeshLambertMaterial({ color: '#33353E' })), faces = {};
const face = (text, w, h, bg, bd, fg) => faces[text + bg] ||= blockMat({ wave: false, map: textTex(text, Math.round(w * 200), Math.round(h * 200), bg, bd, fg) });
class Board { // 可以換字的立體看板
  constructor(w, h, bg = '#10231F', bd = '#FFBE2E', fg = '#FFBE2E') { Object.assign(this, { w, h, bg, bd, fg }); this.m = new THREE.Mesh(geo(`bd${w}x${h}`, () => new THREE.BoxGeometry(w, h, .16)), [edge, edge, edge, edge, edge, edge]); this.m.castShadow = true; this.pulse = 0; }
  set(text, c = {}) { if (this.text === text) return; this.text = text; this.m.material = [edge, edge, edge, edge, face(text, this.w, this.h, c.bg || this.bg, c.bd || this.bd, c.fg || this.fg), edge]; this.pulse = 1; }
  tick(dt) { this.pulse = Math.max(0, this.pulse - dt * 3.5); this.m.scale.setScalar(1 + .25 * this.pulse); }
}
let root = null, at = 0, level = null, cues = [];
function open(lv) { root = new THREE.Group(); scene.add(root); level = lv; at = lv.finaleAt; cues = []; }
function close() { if (!root) return; scene.remove(root); emptyGroup(root); root = null; }
const F = () => S.s - at;                                     // 關底跑了幾公尺
const cue = (name, f) => { if (F() >= f && !cues.includes(name)) { cues.push(name); return true; } return false; };
const key = text => { const m = marker(touch ? '點一下' : text); m.visible = false; return m; };
function lastPush(f) { if (S.fps > 35 && cue('push', f)) { S.bossT = 4; yell(true); } }  // 最後一段老闆再衝一次，快沒命的人放過
function reward(from, n) { for (let i = 0; i < n; i++) spawn([from + i * 9, 'k', 0]); }

/* ================= 第一關：1,200 萬面的螺絲 ================= */
// 螺絲在前方滾，忽遠忽近，滾近的時候減面。三下之後變六角形，滾不動，整顆飛過頭頂砸到老闆。
register('nu', { // 螺絲掉下來的螺帽，跳過去
  name: '螺絲掉的螺帽', faces: '65,536', needAt: (o, lane) => o.lane === lane ? 'jump' : null,
  make(o) {
    o.g.add(mesh(geo('nut', () => boxes([['hex', .72, .46, 0, .24, 0, '#BFC6CC'], ['hex', .4, .02, 0, .48, 0, '#33353E'], ['hex', .75, .1, 0, .1, 0, '#FFB627']])), MBfix));
    o.hw = .66; o.d = .5; o.top = .5; o.n = 'nu'; o.h = 2.6;
  },
  update(o, dt) { if (o.h > 0) { o.vh = (o.vh || 0) + 20 * dt; o.h -= o.vh * dt; if (o.h <= 0) { o.h = 0; snd('thud'); puff(o.x, .1, -o.s, ['#F7EFD9', '#BFC6CC'], { n: 6, v: 3, up: 2 }); } } o.g.position.y = o.h; o.g.rotation.y = o.h * 1.6; },
});
const FACES_ = ['12,000,000 面', '300,000 面', '4,096 面', '12 面'], SIDES = [40, 16, 8, 6];
const bigScrew = n => geo('scr' + n, () => { // 橫躺的大螺絲，n＝圓周幾等分
  const r = 1.12, seg = Math.max(2, n >> 2), a = [[cyl(r, 3.1, n, r, seg), .75, 0, 0, 0, 0, H], [new THREE.CylinderGeometry(1.72, 1.72, 1.1, 6, seg), -1.75, 0, 0, 0, 0, H]];
  if (n > 8) a.push([cyl(1.86, .18, n), -1.12, 0, 0, 0, 0, H]);
  const t = n > 20 ? 9 : n > 8 ? 5 : 0; for (let i = 0; i < t; i++) a.push([new THREE.TorusGeometry(r + .1, .13, n > 20 ? 8 : 4, n), -.65 + i * (2.8 / t), 0, 0, 0, H, 0]);
  return cads(a);
});
const NUTS = [[[0], [-1]], [[-1, 0], [1]], [[0, 1], [-1, 0]], [[-1, 0, 1], [0]]];  // 每一輪：遠的時候掉兩次，永遠跳得過
const LEADIN = 18, ROUND = 40;
const screw = {
  done: false,
  start(lv) {
    open(lv); this.hits = 0; this.D = 26; this.flyT = -1; this.rot = 0; this.drop = 9; this.vy = 0; this.hurt = 0; this.over = false; this.lastFlat = 0;
    this.body = new THREE.Group(); this.spin = new THREE.Group(); this.body.add(this.spin); root.add(this.body);
    this.mesh = mesh(bigScrew(SIDES[0]), MCfix); this.spin.add(this.mesh);
    this.board = new Board(4.2, .8, '#FFFDF6', '#C4009A', '#C4009A'); this.board.set(FACES_[0]); this.board.m.position.y = 4.5; this.body.add(this.board.m);
    this.mark = key('空白鍵'); this.mark.position.set(0, 5.6, .3); this.body.add(this.mark);
    this.sh = new THREE.Mesh(geo('scrsh', () => new THREE.PlaneGeometry(5, 3).rotateX(-H)), bent(new THREE.MeshBasicMaterial({ color: '#0A1630', transparent: true, opacity: .4, depthWrite: false }))); this.sh.position.y = .02; this.body.add(this.sh);
    pop('1,200 萬面的螺絲', 'bad', 0, 4); snd('bossin', 'whoosh'); bossSay('那顆也要，今天。', 2);
  },
  far() { const f = F() - LEADIN; if (f < 0) return lerp(26, 22, clamp((f + LEADIN) / LEADIN, 0, 1)); const q = f % ROUND; return q < 14 ? 22 : q < 21 ? lerp(22, 10, ez((q - 14) / 7)) : q < 34 ? 10 + Math.sin(q * 1.3) * .5 : lerp(10, 22, ez((q - 34) / 6)); },
  near() { return this.flyT < 0 && !this.over && this.drop <= 0 && this.D < 14.5; },
  update(dt) {
    if (!root) return;
    const f = F(), run = S.mode === 'run', body = this.body;
    this.board.tick(dt); this.hurt = Math.max(0, this.hurt - dt * 2.5);
    if (this.flyT >= 0) return this.fly(dt);
    if (this.over) { this.D = Math.max(this.D, 12) + 18 * dt; body.position.set(damp(body.position.x, 9, 2, dt), body.position.y - 9 * dt, -(S.s + this.D)); if (this.D > 34) { body.visible = false; this.done = true; } return; }
    this.D = damp(this.D, this.far(), 8, dt);
    if (this.drop > 0) { this.vy += 26 * dt; this.drop -= this.vy * dt; if (this.drop <= 0) { this.drop = 0; S.shake = .55; snd('boom', 'thud'); puff(0, .2, -(S.s + this.D), ['#F7EFD9', '#BFC6CC', '#C4009A'], { n: 34, v: 8, up: 6, s: .16 }); } }
    // 滾動：邊數越少越顛
    const n = SIDES[this.hits], r = 1.72, v = S.v * (n > 8 ? 1 : .8); this.rot -= v / r * dt;
    const a = Math.PI / n, m = ((this.rot % (2 * a)) + 2 * a) % (2 * a) - a, bump = n > 16 ? 0 : (Math.cos(m) - Math.cos(a)) * r * (n > 8 ? 2 : 3.2), k = Math.floor(this.rot / (2 * a));
    if (k !== this.lastFlat) { this.lastFlat = k; if (n <= 8 && run && this.drop <= 0) { snd('clunk', 'thud'); S.shake = Math.max(S.shake, .16); puff((rnd(k) - .5) * 4, .1, -(S.s + this.D), '#F7EFD9', { n: 3, v: 2, up: 2 }); } }
    this.spin.rotation.x = this.rot; this.spin.position.y = 1.72 + bump + this.drop + this.hurt * .8; this.spin.rotation.z = this.hurt * .25 * Math.sin(S.t * 30);
    body.position.set(0, 0, -(S.s + this.D)); this.sh.scale.setScalar(1 - clamp(this.drop / 14, 0, .6));
    if (!run) return;
    // 掉螺帽
    const g = f - LEADIN, c = Math.floor(g / ROUND), q = g - c * ROUND;
    if (g > 0 && c < 4) for (const [i, d] of [[0, 2], [1, 13]]) if (q > d && cue(`nut${c}${i}`, 0)) { for (const l of NUTS[c][i]) spawn([S.s + this.D, 'nu', l]); snd('drop', 'miss'); }
    // 提示與最後衝刺
    const near = this.near(); this.mark.visible = near; this.mark.position.y = 5.6 + Math.sin(S.t * 8) * .15;
    if (this.hits === 0) teach(['空白鍵'], '點一下', near ? '就是現在，減面！' : '等它滾近一點再減面', near);
    lastPush(92);
    if (f > LEADIN + ROUND * 4 - 3) { this.over = true; addFps(-6); pop('算了，先交 1,200 萬面', 'bad'); bossSay('客戶電腦比較好，沒關係。', 2); }
  },
  onDecimate() {
    if (!this.near()) return false;             // 太遠：空白鍵照常可以叫老闆閉嘴
    if (S.cd > 0) return true;
    S.cd = .8; this.hits++; this.hurt = 1; const z = -(S.s + this.D), perfect = this.D < 11.2, n = this.hits;
    this.mesh.geometry = bigScrew(SIDES[n]); this.board.set(FACES_[n]); S.poly = [48e6, 12e6, 3e5, 12][n]; S.fixed++; S.fixN++; if (perfect) S.perfect++;
    addFps(perfect ? 8 : 5); S.score += perfect ? 500 : 300; S.shake = Math.max(S.shake, .35); sfx.fix(true); snd('crunch', 'smash');
    puff(0, 1.8, z, ['#C4009A', '#FF9A3C', '#fff', '#2F9E8B'], { n: 46, v: 7, up: 8, s: .17, l: 1 });
    pop([null, '1,170 萬面不見了', '螺牙是裝飾，刪掉', '六角形，滾不動了'][n], 'top', 0, 3.4, z);
    if (perfect) throwAtBoss(0, z);
    if (n === 3) { this.flyT = 0; this.z0 = this.D; this.mark.visible = false; this.sh.visible = false; this.spin.clear(); this.mesh = mesh(model('screw', () => boxes([])), MBfix); this.mesh.scale.setScalar(2.7); this.mesh.position.y = -1.6; this.spin.add(this.mesh); this.spin.rotation.set(0, 0, H); }
    return true;
  },
  fly(dt) { // 先卡住停下，再被踢過頭頂，砸到老闆
    this.flyT += dt; const T = .28, k = clamp((this.flyT - T) / 1.05, 0, 1), end = -Math.max(3, S.bossGap + .6);
    this.D = this.flyT < T ? this.z0 - this.flyT * 4 : lerp(this.z0 - T * 4, end, k);
    this.spin.position.set(0, lerp(1.7, 1.2, k) + Math.sin(k * Math.PI) * 5.6, 0); this.spin.rotation.x -= dt * (k > 0 ? 9 : 0); this.body.position.set(S.x * k * .7, 0, -(S.s + this.D)); this.board.m.visible = k < .35;
    if (k > 0 && cue('kick', 0)) snd('whoosh');
    if (k >= 1 && cue('bonk', 0)) { S.stagger = 1.4; S.shake = .6; addFps(8); snd('boom', 'smash'); snd('bonk', 'thud'); pop('老闆收到螺絲了 +8', 'top'); bossSay('噢！這……這是第幾版？', 2.4); this.body.visible = false; for (let i = 0; i < 16; i++) puff(S.x + (rnd(i) - .5) * 2, 1.5, -S.s + S.bossGap, ['#BFC6CC', '#FFB627', '#fff'], { v: 4, up: 6, s: .16 }); reward(S.s + 16, 1); }
    if (this.flyT > T + 1.4) this.done = true;
  },
  dispose: close,
};

/* ================= 第二關：海軍藍墨水不足 ================= */
// 印表機在前方倒退跑，一邊吐紙。沿牆和跑道收集海軍藍墨水餵飽它。集滿就印出整區的顏色。
register('ik', { // 海軍藍墨水匣
  name: '海軍藍墨水', needAt: () => null,
  make(o) { const w = Math.abs(o.lane) === 9; if (w) o.x = Math.sign(o.lane) * 2.75; o.y = w ? 1.75 : .8; o.pick = true; o.m = mesh(inkG(), MBfix); o.m.position.y = -.42; o.m.scale.setScalar(1.25); o.g.add(o.m); const h = mesh(geo('ikh', () => boxes([[1.0, .1, .1, 0, .55, 0, '#FFFFFF', .9], [1.0, .1, .1, 0, -.55, 0, '#FFFFFF', .9], [.1, 1.0, .1, .55, 0, 0, '#FFFFFF', .9], [.1, 1.0, .1, -.55, 0, 0, '#FFFFFF', .9]])), MBfix, false); o.g.add(h); },
  update(o) { o.g.rotation.y = S.t * 2.6; o.m.position.y = -.42 + Math.sin(S.t * 5 + o.s) * .07; },
  onPick(o) { S.score += 60; addFps(1); snd('ink', 'cof'); printer.feed(o); },
});
const inkG = () => model('ink_mag', () => boxes([[.5, .66, .5, 0, .33, 0, '#1F4FD8', .4], [.3, .16, .3, 0, .74, 0, '#33353E'], [.4, .3, .02, 0, .34, .26, '#FFFFFF']]));
register('pp', { // 吐出來的紙：滑或閃
  name: '一張卡紙', faces: '2（正反兩面）', noSmash: true, needAt: (o, lane) => o.lane === lane ? 'slide' : null,
  make(o) {
    o.m = mesh(geo('page', () => boxes([[1.5, .04, 1.9, 0, 0, 0, '#FFFFFF', .12], [1.1, .02, .12, 0, .03, -.6, '#1F3F9E', .2], [1.1, .02, .08, 0, .03, -.3, '#8D8F98'], [1.1, .02, .08, 0, .03, -.1, '#8D8F98'], [.8, .02, .08, -.15, .03, .1, '#8D8F98'], [.5, .02, .4, .3, .03, .55, '#FFBE2E'], [1.5, .1, .05, 0, -.02, .95, '#0077B8', .4]])), MBfix);
    o.g.add(o.m); o.x1 = o.x; o.x = 0; o.hw = .74; o.d = .7; o.n = 'pp'; o.kk = 0;
  },
  update(o, dt, ds, idle) { if (!idle) o.s -= 3 * dt; o.kk = Math.min(1, o.kk + dt * 2.8); o.x = lerp(o.x1 * .5, o.x1, ez(o.kk)); o.m.position.y = lerp(1.55, 1.42, o.kk) + Math.sin(S.t * 6 + o.x1) * .06; o.m.rotation.set(.22 + Math.sin(S.t * 5 + o.s) * .08, 0, Math.sin(S.t * 4 + o.x1) * .1); if (ds < -.8) { o.up = (o.up || 0) + dt * 20; o.m.position.y += o.up; } },
  test: (o, b) => !b.wall && Math.abs(o.x1 - b.x) <= o.hw + .24 && b.top > 1.1 && b.y < 1.6,
});
const NEED_INK = 7, PAGES = [[32, [0]], [46, [-1, 0]], [73, [0, 1]], [88, [0]], [115, [-1, 0]], [130, [0, 1]], [140, [0]], [152, [-1, 0]]];
const printer = {
  done: false,
  start(lv) {
    open(lv); this.ink = 0; this.shown = 0; this.D = 40; this.state = 'run'; this.t = 0; this.jaw = 0; this.flying = [];
    const b = this.body = new THREE.Group(); root.add(b);
    b.add(mesh(model('printer', () => boxes([[5, 1, 2.6, 0, .5, 0, '#EFE7D3'], [5, .6, 2.6, 0, 2.45, 0, '#EFE7D3'], [.65, 1.2, 2.6, -2.17, 1.6, 0, '#EFE7D3'], [.65, 1.2, 2.6, 2.17, 1.6, 0, '#EFE7D3'], [3.7, 1.15, .2, 0, 1.55, -.8, '#1B2A3A']])), MBfix));
    this.lid = new THREE.Group(); this.lid.position.set(0, 2.75, -1.25); this.lid.add(mesh(model('printer_lid', () => boxes([[5, .3, 2.6, 0, .15, 1.3, '#3D6A9E']])), MBfix)); b.add(this.lid);
    this.tray = mesh(model('printer_tray', () => boxes([[3.6, .2, 1.6, 0, .05, .8, '#BFC6CC']])), MBfix); this.tray.position.set(0, .56, .4); b.add(this.tray);
    b.scale.setScalar(1.15); this.board = new Board(5.4, 1.2, '#10231F', '#5B8CFF', '#FFE14D'); this.board.set('海軍藍墨水不足'); this.board.m.position.set(0, 4.95, 1.5); b.add(this.board.m);
    // 墨水槽：七格，餵一瓶亮一格
    this.cells = [...Array(NEED_INK)].map((_, i) => { const g = new THREE.Group(); g.position.set((i - (NEED_INK - 1) / 2) * .62, 3.38, .9); g.add(mesh(geo('cellE', () => boxes([[.54, .54, .4, 0, 0, 0, '#33353E'], [.42, .42, .42, 0, 0, 0, '#5B6A80']])), MBfix)); const f = mesh(geo('cellF', () => boxes([[.44, .44, .46, 0, 0, 0, '#2F66FF', .9]])), MBfix); f.scale.setScalar(.001); g.add(f); b.add(g); return f; });
    this.paper = mesh(geo('pageF', () => boxes([[3.2, .05, 1.2, 0, 0, .6, '#FFFFFF', .15]])), MBfix); this.paper.position.set(0, 1.5, .8); b.add(this.paper); this.paper.visible = false;
    this.fly = [0, 1, 2, 3].map(() => { const m = mesh(inkG(), MBfix); m.visible = false; root.add(m); return m; });
    b.position.set(0, 0, -(S.s + this.D)); pop('海軍藍墨水不足', 'bad', 0, 4); snd('bossin', 'buzz'); bossSay('印出來，今天就要。', 2);
  },
  feed(o) {
    if (this.state !== 'run' || !root) { pop('海軍藍', '', o.x, 2.2, -o.s); return; }
    this.ink = Math.min(NEED_INK, this.ink + 1); const m = this.fly.find(m => !m.visible) || this.fly[0]; m.visible = true; this.flying.push({ m, k: 0, x: o.x, y: S.y + 1, n: this.ink });
    pop(`海軍藍 ${this.ink}/${NEED_INK}`, 'top'); puff(o.x, S.y + 1, -o.s, ['#2F66FF', '#fff'], { n: 8, v: 3, up: 4 });
  },
  update(dt) {
    if (!root) return;
    const f = F(), run = S.mode === 'run', b = this.body; this.t += dt; this.board.tick(dt);
    for (let i = this.flying.length - 1; i >= 0; i--) { // 墨水飛進槽裡
      const q = this.flying[i]; q.k = Math.min(1, q.k + dt * 2.2); const tx = (q.n - 1 - (NEED_INK - 1) / 2) * .62, d = lerp(1, this.D, q.k); q.m.position.set(lerp(q.x, b.position.x + tx, q.k), lerp(q.y, 3.4, q.k) + Math.sin(q.k * Math.PI) * 2.4, -(S.s + d)); q.m.rotation.x += dt * 12;
      if (q.k >= 1) { q.m.visible = false; this.flying.splice(i, 1); this.shown = q.n; this.jaw = 1; snd('gulp', 'ck'); puff(q.m.position.x, 3.5, q.m.position.z, ['#2F66FF', '#fff'], { n: 10, v: 3, up: 4 }); this.board.set(q.n >= NEED_INK ? '列印中……' : `海軍藍 ${q.n}/${NEED_INK}`, q.n >= NEED_INK ? { fg: '#8CF7DE', bd: '#8CF7DE' } : {}); if (q.n >= NEED_INK) this.print(); }
    }
    this.cells.forEach((c, i) => { const t = i < this.shown ? 1 : .001; c.scale.setScalar(damp(c.scale.x, t, 14, dt)); });
    this.jaw = Math.max(0, this.jaw - dt * 2.4); this.lid.rotation.x = -(Math.abs(Math.sin(this.t * 9)) * .06 + this.jaw * .7 + (this.state === 'print' ? .35 + Math.sin(this.t * 30) * .12 : 0));
    this.tray.position.z = .4 + .25 * Math.abs(Math.sin(this.t * 4.5));
    if (this.state !== 'gone') { // 倒退跑：左右腳輪流跳
      this.D = damp(this.D, this.state === 'print' ? 17 : 23, 2.4, dt); const h = Math.abs(Math.sin(this.t * 7)); b.position.set(Math.sin(this.t * 1.7) * .25, h * .28, -(S.s + this.D)); b.rotation.z = Math.sin(this.t * 7) * .035; b.rotation.x = .02 + h * .02;
    }
    if (this.state === 'print') { this.pt += dt; this.paper.visible = true; this.paper.scale.z = 1 + this.pt * 7; if (Math.random() < dt * 50) puff((Math.random() - .5) * 5, 2.5, -(S.s + this.D) + 1.5, this.gray ? ['#8D8F98', '#D9DCE2', '#33353E'] : ['#1F3F9E', '#1FB6FF', '#FFE14D', '#33353E'], { v: 4, up: 6, s: .16, l: 1 }); if (this.pt > .9) this.leave(); }
    if (this.state === 'gone') { this.gt += dt; const k = Math.min(1, this.gt / .8); b.position.set(-9 * ez(k), Math.sin(k * Math.PI) * 2.2 - 4 * k * k, -(S.s + this.D + k * 3)); b.rotation.z = k * 2.4; if (k >= 1) { b.visible = false; this.done = true; } }
    if (!run || this.state !== 'run') return;
    for (const [i, [d, ls]] of PAGES.entries()) { if (f > d - 5 && f < d) { this.paper.visible = true; this.paper.scale.z = .5 + (f - d + 5) / 5; } if (cue('page' + i, d)) { this.paper.visible = false; for (const l of ls) spawn([S.s + this.D - 1.6, 'pp', l]); snd('paper', 'whoosh'); this.jaw = .5; } }
    if (f < 30) teach([], '', '撿海軍藍墨水餵牠，牆上比較多', false);
    lastPush(100);
    if (f > 172) { this.gray = true; this.board.set('改印黑白', { fg: '#D9DCE2', bd: '#8D8F98' }); addFps(-6); pop('海軍藍不夠，先印黑白的', 'bad'); bossSay('黑白也很有質感。', 2); this.print(); }
  },
  print() { // 印出整區的顏色
    if (this.state !== 'run') return; this.state = 'print'; this.pt = 0; snd('print', 'rtx');
    for (let i = obs.length - 1; i >= 0; i--) { const o = obs[i]; if ((o.k === 'pp' || o.k === 'ik') && o.s > S.s + 2) { puff(o.x, 1.2, -o.s, '#fff', { n: 4 }); remove(o); } }
    if (!this.gray) { S.lead = 70; S.shake = .4; addFps(12); S.score += 800; pop('全部有顏色了 +12', 'top'); }
  },
  leave() { // 地上留下一條印好的地毯，印表機卡紙退場
    this.state = 'gone'; this.gt = 0; this.paper.visible = false; this.board.set('缺紙', { fg: '#FFBE2E', bd: '#FFBE2E' }); snd('jam', 'crash');
    const c = this.gray ? ['#D9DCE2', '#8D8F98', '#D9DCE2', '#5B6068'] : ['#1F3F9E', '#1FB6FF', '#FFE14D', '#33353E'], L = []; for (let i = 0; i < 30; i++) for (let j = 0; j < 3; j++) L.push([1.1, .02, 1.96, (j - 1) * 1.12, 0, -1 - i * 2, c[(i + j) % 4]]);
    const m = mesh(boxes(L), MBfix, false); m.receiveShadow = true; m.position.set(0, .03, -(S.s + 7)); root.add(m); reward(S.s + 16, 2); bossSay('這是第一版吧？', 2);
  },
  onDecimate() { return false; },
  dispose: close,
};

/* ================= 第三關：卡在 99% ================= */
// 進度條就是橋。每 2 公尺一列，亮的能踩，暗的還沒載入。整列都沒載入的地方按空白鍵同步，最後 1% 補完，撞開大門。
const ROW = 2, B0 = 14;
const PLAN = [ // [幾列, 左中右]，000＝要按空白鍵同步
  [6, '111'], [6, '110'], [6, '010'], [4, '111'], [4, '000'], [5, '111'], [6, '011'], [6, '001'], [4, '011'], [4, '111'],
  [5, '000'], [5, '111'], [6, '110'], [6, '100'], [4, '111'], [6, '000'],
];
const ROWS = PLAN.flatMap(([n, m], i) => Array(n).fill(0).map(() => ({ m, gap: m === '000' ? i : 0 }))), GATE = B0 + ROWS.length * ROW + 9;
const fall = (o, b) => { // 踩到還沒載入的地方：彈起來、扣 FPS，不算老闆抓到
  if (b.wall || b.y > .02 || S.inv > 0 || S.white > 0 || opt.god) return false;
  S.vy = 4 * 1.6 / .62 * .82; S.ground = false; S.slide = 0; S.inv = .9; S.hits++; S.last = o.k; S.shake = Math.max(S.shake, .4); addFps(-8); S.warn = 1;
  snd('glitch', 'hit'); pop('踩到還沒載入的地方 −8', 'bad'); puff(S.x, .2, -S.s, ['#2F6BFF', '#10231F', '#fff'], { n: 16, v: 4, up: 5 }); return false;
};
register('bl', { name: '還沒載入的進度', faces: '載入中', noSmash: true, needAt: (o, lane) => o.lane === lane && !bar.on(o.row, lane) ? 'block' : null, make(o) { o.hw = .5; o.d = 1; o.top = .02; o.n = 'bl'; }, test: (o, b) => Math.abs(o.x - b.x) < .72 && !bar.on(o.row, o.lane) && fall(o, b) });
register('bg', { // 整段沒載入，減面鍵＝同步
  name: '卡住的進度條', faces: '99%', noSmash: true, noAuto: false, needAt: o => o.done || o.dead ? null : 'fix',
  make(o) { o.fix = true; o.n = 'bg'; o.d = .9; o.hw = 2.6; o.top = .02; },
  update(o) { if (!o.done && S.mode === 'run') o.x = (S.wall || S.lane) * LW; },
  test: (o, b) => !o.done && fall(o, b),
  onFix(o, perf, auto) { o.done = o.dead = true; bar.sync(o.gap); if (!auto) pop(perf ? '完美同步' : '同步', 'top', 0, 2, -o.s); snd('sync', 'fix'); },
});
const tmp = new THREE.Matrix4(), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), q0 = new THREE.Quaternion();
const bar = {
  done: false, ownGate: true,
  on(r, lane) { return !!this.load?.[r]?.[lane + 1]; },
  start(lv) {
    open(lv); this.load = ROWS.map(r => [...r.m].map(c => c === '1')); this.k = ROWS.map(r => [...r.m].map(c => c === '1' ? 1 : 0)); this.want = ROWS.map(() => [0, 0, 0]); this.pct = 0; this.open = 0; this.dirty = true; this.drop = 7;
    const n = ROWS.length * 3, cell = c => geo('cell' + c, () => boxes(c === 'on' ? [[1.6, .06, 1.9, 0, 0, 0, '#35D07F', .28], [1.6, .065, .16, 0, .002, -.7, '#A8F27A', .5], [1.1, .066, .12, 0, .004, .2, '#F7EFD9', .4]] : [[1.62, .03, 1.94, 0, -.012, 0, '#0B1430'], [1.62, .035, .07, 0, -.008, -.93, '#2F6BFF', .7], [.07, .035, 1.94, -.77, -.008, 0, '#2F6BFF', .7], [.07, .035, 1.94, .77, -.008, 0, '#2F6BFF', .7], [.2, .035, .2, -.3, -.007, .1, '#24386E', .4], [.2, .035, .2, 0, -.007, .1, '#24386E', .4], [.2, .035, .2, .3, -.007, .1, '#24386E', .4]]));
    this.onM = new THREE.InstancedMesh(cell('on'), MBfix, n); this.offM = new THREE.InstancedMesh(cell('off'), MBfix, n); for (const m of [this.onM, this.offM]) { m.frustumCulled = false; m.receiveShadow = true; root.add(m); }
    this.head = new THREE.Group(); this.board = new Board(4.8, 1.05, '#10231F', '#35D07F', '#A8F27A'); this.board.set('載入中 90%'); this.head.add(this.board.m); this.head.position.set(0, 12, 0); root.add(this.head);
    this.track = mesh(geo('pbE', () => boxes([[5, .34, .12, 0, 0, 0, '#33353E'], [4.86, .2, .14, 0, 0, 0, '#5B6A80']])), MBfix); this.track.position.y = -.85; this.fill = mesh(geo('pbF', () => boxes([[1, .2, .17, .5, 0, 0, '#35D07F', .7]])), MBfix); this.fill.position.set(-2.43, -.85, .02); this.head.add(this.track, this.fill);
    this.mark = key('空白鍵'); root.add(this.mark);
    // 會議室大門
    this.gate = new THREE.Group(); this.gate.position.z = -(at + GATE); root.add(this.gate); this.doors = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * 2.52, 0, 0); const m = mesh(model('meeting_door', () => boxes([[2.5, 3.5, .16, 1.25, 1.75, 0, '#EFE7D3'], [.14, .8, .3, 2.2, 1.6, .1, '#33353E'], [1.4, 1.2, .18, 1.25, 2.5, 0, '#BFE4F8', .4]])), MBfix); if (s > 0) m.rotation.y = Math.PI; g.add(m); this.gate.add(g); return g; });
    this.gate.add(mesh(geo('gframe', () => boxes([[.7, 5, .9, -3.0, 1.35, -.1, '#3D6A9E'], [.7, 5, .9, 3.0, 1.35, -.1, '#3D6A9E'], [6.7, .5, .9, 0, 3.8, -.1, '#3D6A9E'], [.72, .3, .92, -3.0, 3.2, -.1, '#FFB627'], [.72, .3, .92, 3.0, 3.2, -.1, '#FFB627']])), MBfix)); const s = new Board(5.6, 1, '#263F63', '#FFBE2E', '#F6F1E6'); s.set('客戶 demo 會議室'); s.m.position.set(0, 4.6, .3); this.gate.add(s.m);
    this.next = 0; this.paint(); pop('卡在 99%', 'bad', 0, 4); snd('bossin', 'buzz'); bossSay('進度條不要停！', 2);
  },
  sync(gap) { let j = 0; ROWS.forEach((r, i) => { if (r.gap === gap) { this.want[i] = [1 + j * .5, 1 + j * .5, 1 + j * .5]; this.load[i] = [true, true, true]; j++; } }); this.dirty = true; for (const o of obs) if (o.k === 'bg' && o.gap === gap) o.done = o.dead = true; },
  paint() {
    let a = 0, b = 0;
    ROWS.forEach((r, i) => { for (let l = 0; l < 3; l++) { const z = -(at + B0 + (i + .5) * ROW), x = (l - 1) * LW, k = this.k[i][l]; if (k > .01) this.onM.setMatrixAt(a++, tmp.compose(v3.set(x, .035 + Math.sin(k * Math.PI) * 1.2, z), q0, sc.set(k, 1, k))); if (k < .99) this.offM.setMatrixAt(b++, tmp.compose(v3.set(x, .03, z), q0, sc.setScalar(1))); } });
    this.onM.count = a; this.offM.count = b; this.onM.instanceMatrix.needsUpdate = this.offM.instanceMatrix.needsUpdate = true;
  },
  update(dt) {
    if (!root) return;
    const f = F(), run = S.mode === 'run';
    // 分批放碰撞用的隱形物件
    while (run && this.next < ROWS.length && B0 + this.next * ROW < f + 70) {
      const i = this.next++, r = ROWS[i], s = at + B0 + (i + .5) * ROW;
      if (r.gap) { const o = spawn([s, 'bg', 0]); if (o) { o.gap = r.gap; if (ROWS[i - 1]?.gap === r.gap) { o.fix = false; S.fixN--; } } }
      else for (let l = 0; l < 3; l++) if (r.m[l] === '0') { const o = spawn([s, 'bl', l - 1]); if (o) o.row = i; }
    }
    // 補上的格子一列一列彈進來
    let busy = false; ROWS.forEach((r, i) => { for (let l = 0; l < 3; l++) if (this.want[i][l] > 0 && this.k[i][l] < 1) { busy = true; this.want[i][l] -= dt * 7; if (this.want[i][l] <= 1) this.k[i][l] = Math.min(1, this.k[i][l] + dt * 7); this.want[i][l] = Math.max(.01, this.want[i][l]); } });
    if (busy || this.dirty) { this.dirty = busy; this.paint(); }
    // 百分比：前面一路衝到 99，剩下全看最後那一段
    const last = ROWS.at(-1).gap, all = this.load.at(-1)[0], raw = clamp((f - B0) / (ROWS.length * ROW), 0, 1), p = all ? 100 : Math.min(99, 90 + Math.floor(raw * 26));
    this.board.set(all ? '100%' : p === 99 ? '卡在 99%' : `載入中 ${p}%`, all ? { bg: '#35D07F', fg: '#10231F', bd: '#A8F27A' } : p === 99 ? { fg: '#FFBE2E', bd: '#FFBE2E' } : {}); this.board.tick(dt);
    this.fill.scale.x = damp(this.fill.scale.x, 4.86 * (all ? 1 : p === 99 ? .95 + Math.sin(S.t * 9) * .006 : (p - 88) / 12), 8, dt); this.drop = damp(this.drop, 0, 5, dt);
    this.head.position.set(0, 5.5 + this.drop + Math.sin(S.t * 3) * .08 + clamp((S.s + 27 - at - GATE) / 10, 0, 1) * 1.6, -Math.min(S.s + 21, at + GATE - 3));
    // 同步提示
    const g = run && obs.find(o => o.k === 'bg' && o.fix && !o.done && o.s > S.s + .4 && o.s < S.s + 24); this.mark.visible = !!g; if (g) { this.mark.position.set(0, 1.9 + Math.sin(S.t * 8) * .12, -g.s); teach(['空白鍵'], '點一下', g.gap === last ? '最後 1%，補上去！' : '這段卡住了，按下去同步', g.s - S.s < 12); } else if (run && f < 34) teach(['←', '→'], '左右滑', '踩綠色的，藍框還沒載入', false);
    lastPush(104);
    if (all && cue('full', 0)) { S.score += 800; addFps(10); snd('full', 'rtx'); pop('100% +10', 'top', 0, 3.6); S.lead = 60; }
    // 撞開大門
    const d = GATE - f; if (d < 1.2 && cue('door', 0)) { S.shake = .6; snd('burst', 'smash'); if (!all) { pop('99%，先進去再說', 'bad'); addFps(-4); } puff(0, 1.6, -(at + GATE), ['#EFE7D3', '#FFB627', '#3D6A9E', '#BFE4F8'], { n: 50, v: 7, up: 7, s: .16, l: 1.1 }); }
    if (cues.includes('door')) { this.open = Math.min(1, this.open + dt * 5); const k = 1 - (1 - this.open) ** 3; this.doors[0].rotation.y = k * 1.9; this.doors[1].rotation.y = -k * 1.9; }
    if (d < -.5) this.done = true;
  },
  onDecimate() { // 同步不看線道，前方 18 公尺內最近的一段
    const o = obs.find(o => o.k === 'bg' && o.fix && !o.done && o.s > S.s - .5 && o.s < S.s + 18);
    if (!o) return false;
    if (S.cd <= 0) { S.cd = .5; S.fq.push({ o, perf: o.s - S.s < S.v * .62, t: .03 }); }
    return true;
  },
  dispose() { this.load = null; close(); },
};

export const FINALES = { screw, printer, bar };
