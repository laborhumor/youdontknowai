// 正式版新障礙、敵人、收集物。介面見 SPEC.md 的 register()；每一道怎麼過寫在 levels.js 的 need()。
// 共同規則：
//   會動的東西一律用「還有幾秒」觸發（ds < S.v * 秒數），並在 levels.js 的 SETTLE 秒數前定位，之後不再變。
//   顏色語言：洋紅線框＝減面、藍＝滑、橘＝跳、紅＝閃。
//   不能減面的新東西，乾淨通過會加 3 FPS（levels.js 的 CLEAN）。
import { THREE, LW, FLOOR, H, MB, MBfix, MCdodge, MCslide, MCjump, clamp, lerp, damp, ez, rnd, boxes, cads, cyl, sph, tor, bxg, mesh, bent, blockMat, puff, textTex, marker } from './engine.js';
import { S, G, obs, store, touch, compact, addFps, pop, bossSay, teach, emit } from './state.js';
import { sfx } from './audio.js';
import { register, toBlock } from './kinds.js';
import { ROUTE, ROLL, ROLL_AT, CLEAN, pcSide, reroute, need } from './levels.js';

export const snd = (...names) => { for (const n of names) if (sfx[n]) { sfx[n](); return; } };
const easeTo = (o, key, sec, dt) => { o[key] = Math.min(1, (o[key] || 0) + dt / sec); return ez(o[key]); };
export const model = (name, fallback) => G[name] || (G[name] = fallback());
export const lateral = (o, b, hw = o.hw) => !b.wall && Math.abs(o.x - b.x) <= hw + .24;

/* ---------- 共用小零件 ---------- */
const plain = new THREE.MeshLambertMaterial({ color: '#33353E' }), signs = {};
export function sign(text, w = 3.2, h = .8, bg = '#FFFDF6', bd = '#263F63', fg = '#1B1430') { // 立體文字牌，同樣文字共用
  const key = text + bg + w;
  if (!signs[key]) {
    const face = blockMat({ wave: false, map: textTex(text, Math.round(w * 220), Math.round(h * 220), bg, bd, fg) }), side = bent(plain);
    signs[key] = { g: new THREE.BoxGeometry(w, h, .14), m: [side, side, side, side, face, side] };
    signs[key].g.userData.shared = true;
  }
  const m = new THREE.Mesh(signs[key].g, signs[key].m);
  m.castShadow = true;
  return m;
}
const labels = {};
export function label(text, h = .46, fg = '#FFFFFF', bg = '#C4009A') { // 浮在頭上的物件名稱，永遠面向鏡頭
  const key = text + bg;
  if (!labels[key]) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), F = '900 56px "Noto Sans TC","Noto Sans CJK TC","PingFang TC","Microsoft JhengHei",monospace';
    x.font = F; c.width = Math.ceil(x.measureText(text).width) + 48; c.height = 88;
    x.fillStyle = bg; x.fillRect(0, 0, c.width, 88); x.fillStyle = fg; x.font = F; x.textBaseline = 'middle'; x.fillText(text, 24, 47);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    labels[key] = { m: new THREE.SpriteMaterial({ map: t, fog: false }), r: c.width / 88 };
  }
  const L = labels[key], s = new THREE.Sprite(L.m);
  s.scale.set(h * L.r, h, 1);
  return s;
}
const magLine = bent(new THREE.LineBasicMaterial({ color: '#D100A8', transparent: true, opacity: .85 }));
const wireOf = (w, h, d, n) => { const g = new THREE.WireframeGeometry(bxg(w, h, d, n, Math.round(n * h / w), n)); g.userData.shared = true; return g; };
const once = {}; // 幾何只做一次
export const geo = (k, f) => { if (!once[k]) { once[k] = f(); once[k].userData.shared = true; } return once[k]; };

// 前兩次遇到新東西：頭上掛按鍵牌＋上方一行說明。之後就不再囉嗦
export const COACH = {
  cb: [['空白鍵'], '點一下', '一團沒理的線，按一下理整齊'],
  cr: [['←', '→'], '左右滑', '照著彩色的線跑，把線理好，終點插上去'],
  pc: [['空白鍵'], '點一下', '它會自己複製，減面一次全部刪掉'],
  tp: [['↓'], '往下滑', '動畫沒掛上，從他胯下滑過去'],
  am: [['←', '→'], '左右滑', '這台很有禮貌，等它停好再換道'],
  nt: [['←', '→'], '左右滑', '需求變更飛過來了，閃開或滑過去'],
  cu: [['↑'], '往上滑', '轉圈游標，跳過去，碰到不能減面'],
  mg: [['↓'], '往下滑', '單位錯了，杯子放大 100 倍，從杯把滑過去'],
  gd: [['←', '→'], '左右滑', '有人要開會，換到另一邊'],
  zz: [['空白鍵', '空白鍵'], '點兩下', '兩個疊在一起，要減面兩次'],
  iv: [['↓'], '往下滑', '法線反了看不見，看影子，滑過去'],
  hb: [['↓'], '往下滑', '客戶改成用滑的了'],
  bh: [['↑'], '往上滑', '客戶又改回用跳的了'],
};
export const seen = store.get('mtjy-seen', {});
const TOP = { cb: 2.7, pc: 3.1, tp: 3.9, am: 2.9, nt: 2.6, cu: 2.2, mg: 5.0, gd: 4.6, zz: 3.2, iv: 3.7, hb: 3.4, bh: 3.4 };
export function coach(o, dx = 0) { // 在 make 裡呼叫，決定這一隻要不要教
  const k = o.k; if ((seen[k] || 0) >= 2) return;
  o.coach = COACH[k]; if (!o.coach || !TOP[k]) return;
  o.my = TOP[k]; o.mark = marker(touch ? o.coach[1] : o.coach[0].join(' ')); o.mark.position.set(dx, o.my, .2); o.g.add(o.mark);
}
function coaching(o, ds, idle) {
  if (!o.coach || idle || S.mode !== 'run') return;
  const on = ds < 32 && ds > .5 && !o.done && !o.dead;
  if (o.mark) o.mark.visible = on && !(compact() && ds < 9);
  if (on) teach(o.coach[0], o.coach[1], o.coach[2], ds < S.v * .9);
  if (ds < .5 && !o.counted) { o.counted = true; seen[o.k] = (seen[o.k] || 0) + 1; store.set('mtjy-seen', seen); }
}
function lift(o, ds, dt, at = -.5) { // 過了之後往上飛走，別擋到鏡頭
  if (ds > at) return;
  o.up = (o.up || 0) + dt * 26; o.g.position.y = o.up; o.g.rotation.z += dt * 1.5;
  if (o.up > 10) o.g.visible = false;
}
function clean(o) { // 乾淨通過
  if (S.mode !== 'run' || S.stun > 0 || o.dead || o.done) return;
  const n = CLEAN[o.k]; if (!n) return;
  addFps(n); S.score += 100; pop((PRAISE[o.k] || '過關') + ' +' + n);
}
const PRAISE = { tp: '從胯下過', iv: '看影子就知道', mg: '穿過杯把', am: '終於錯開了', hb: '改得好', bh: '又改回來', gd: '我在忙' };
// 每種都自動帶上 need（機器人與檢查工具共用）、教學、結束清理
export function def(code, d) {
  const up = d.update;
  register(code, { ...d, needAt: (o, lane) => need(code, o.lane, lane), update(o, dt, ds, idle) { coaching(o, ds, idle); up?.(o, dt, ds, idle); } });
}

/* ================= 敵人與障礙 ================= */

/* pc：pasted__pCube1。名字越來越長，然後往旁邊複製一份，佔兩道 */
const PCN = ['pasted__pCube1', 'pasted__pasted__pCube1', 'pasted__pasted__pCube1_final', 'pasted__pasted__pCube1_final_v3_真的final'];
const pcubeG = () => model('pcube', () => boxes([[1.3, 1.3, 1.3, 0, .65, 0, '#A9ADB5'], [1.36, .06, 1.36, 0, 1.3, 0, '#35D07F', .5], [1.36, .06, 1.36, 0, .03, 0, '#35D07F', .5]]));
def('pc', {
  name: 'pasted__pCube1', faces: '524,288', miss: 'pasted__pCube1 又多了一個 −3',
  make(o) {
    const w = geo('pcw', () => wireOf(1.4, 1.4, 1.4, 7));
    o.cube = [0, 1, 2].map(i => { const g = new THREE.Group(); g.add(mesh(pcubeG(), MBfix)); const l = new THREE.LineSegments(w, magLine); l.position.y = .66; g.add(l); g.visible = !i; o.g.add(g); return g; });
    o.x0 = o.x; o.side = pcSide(o.lane); o.hw = .68; o.d = .68; o.top = 2.2; o.fix = true; o.n = 'pc';
    o.tag = PCN.map((t, i) => { const s = label(t, .44); s.position.y = 2.15; s.visible = !i; o.g.add(s); return s; }); o.ni = 0;
    coach(o);
  },
  update(o, dt, ds, idle) {
    if (o.done || o.dead) return;
    const v = S.v, ni = ds < v * 1.6 ? 3 : ds < v * 2.1 ? 2 : ds < v * 2.7 ? 1 : 0;
    if (ni !== o.ni) { o.tag.forEach((t, i) => t.visible = i === ni); o.ni = ni; o.pulse = 1; }
    if (ds < v * 1.95 && !idle) {
      if (!o.go) { o.go = true; o.cube[1].visible = o.cube[2].visible = true; snd('clone', 'pop', 'ck'); puff(o.x0, 1, -o.s, ['#D100A8', '#A9ADB5', '#35D07F'], { n: 12, v: 3, up: 4 }); }
      const k = easeTo(o, 'kk', .45, dt), hop = Math.sin(k * Math.PI);
      o.x = o.x0 + o.side * LW * .5 * k; o.hw = .68 + LW * .5 * k;
      o.cube[0].position.x = o.x0 - o.x; o.cube[1].position.set(o.x0 + o.side * LW * k - o.x, hop * .8, 0);
      o.cube[2].position.set(0, 1.36 * k + hop * .6, 0); o.cube[2].scale.setScalar(.01 + .72 * k); o.cube[2].rotation.y = .5 * k;
      for (const t of o.tag) t.position.y = 2.15 + .75 * k; if (o.mark) o.my = 3.1 + .7 * k;
    }
    o.pulse = Math.max(0, (o.pulse || 0) - dt * 4); const j = Math.sin(S.t * 30) * .03 * o.pulse; for (const c of o.cube) c.rotation.z = j;
  },
  onFix(o, perf, auto) { // Delete History：兩顆一起壓扁成踏板
    const hw = o.hw, dx = o.cube[0].position.x, dx2 = o.go ? o.cube[1].position.x : null;
    toBlock(o, perf, auto); o.hw = hw; o.g.remove(o.bolt); o.bolt = new THREE.Group(); o.g.add(o.bolt);
    for (const x of [dx, dx2]) if (x !== null) { const m = mesh(pcubeG(), MBfix); m.scale.set(1, .5, 1); m.position.x = x; o.bolt.add(m); puff(o.x + x, .8, -o.s, ['#D100A8', '#fff'], { n: 8, v: 4, up: 5 }); }
    if (!auto) pop('Delete History', '', o.x, 2.7, -o.s);
  },
});

/* tp：T-pose 作業員。雙臂張開左右平移，腳完全不動。滑鏟從胯下過；滑的時候他會貼心對準你 */
def('tp', {
  name: 'T-pose 作業員', faces: '66,048', noSmash: true,
  make(o) {
    o.g.add(mesh(model('tpose', () => boxes([[3.8, .3, .3, 0, 1.75, 0, '#8CC4EA'], [.8, .9, .5, 0, 1.65, 0, '#8CC4EA'], [.6, .6, .6, 0, 2.5, 0, '#EDB088'], [.7, .2, .7, 0, 2.85, 0, '#FFB627'], [.3, 1.3, .4, -.65, .65, 0, '#263F63'], [.3, 1.3, .4, .65, .65, 0, '#263F63']])), MB),
      mesh(geo('tpC', () => cads([[cyl(.16, 3.7, 14, .16, 14), 0, 1.75, 0, 0, 0, H], [caps_(.38, .5), 0, 1.6, 0], [sph(.4, 18), 0, 2.5, 0], [cyl(.15, 1.3, 12), -.62, .65, 0, 0, 0, -.06], [cyl(.15, 1.3, 12), .62, .65, 0, 0, 0, .06]])), MCslide, false));
    const l = label('Take 001（遺失）', .4, '#10231F', '#FFBE2E'); l.position.y = 3.3; o.g.add(l);
    o.x0 = o.x; o.hw = 1.85; o.d = .42; o.top = 2.9; o.ph = rnd(o.s) * 6; o.n = 'tp'; coach(o);
  },
  update(o, dt, ds) {
    if (o.dead) return;
    o.x = S.slide > 0 && ds < 7 && ds > -1 ? damp(o.x, S.x, 16, dt) : damp(o.x, Math.sin(S.t * 2.3 + o.ph) * 1.05, 9, dt);
    o.g.rotation.z = Math.sin(S.t * 2.3 + o.ph) * .02; lift(o, ds, dt, -.6);
  },
  test: (o, b) => lateral(o, b) && b.top > 1.12 && b.y < 2.0,
  onPass: clean,
});
function caps_(r, h) { return new THREE.CapsuleGeometry(r, h, 5, 14); }

/* am：迷航 AMR。先讓你，再跟你同時換道，最後當機停下 */
def('am', {
  name: '迷航的 AMR', faces: '88,200',
  make(o) {
    o.body = mesh(model('amr_lost', () => boxes([[1.38, .4, 1.38, 0, .3, 0, '#2E9C8F'], [1.2, 1.2, .3, 0, 1.2, -.2, '#EFE7D3'], [.95, .66, .1, 0, 1.36, 0, '#1B2A3A'], [.12, .12, .02, -.2, 1.42, .06, '#8CF7DE', 1], [.12, .12, .02, .2, 1.42, .06, '#8CF7DE', 1]])), MBfix);
    o.g.add(o.body); o.face = {};
    for (const k of ['ok', 'sorry']) if (G['amr_face_' + k]) { const m = mesh(G['amr_face_' + k], MBfix, false); m.position.set(0, 1.36, .035); m.visible = false; o.g.add(m); o.face[k] = m; }
    o.talk = {}; for (const [k, t] of [['ok', '您先請'], ['sorry', '不好意思'], ['lost', '定位中…']]) { const l = label(t, .46, '#10231F', k === 'lost' ? '#FFBE2E' : '#8CF7DE'); l.position.y = 2.2; l.visible = false; o.g.add(l); o.talk[k] = l; }
    o.tl = o.lane; o.st = 0; o.hw = .66; o.d = .66; o.top = 1.88; o.n = 'am'; coach(o);
  },
  update(o, dt, ds, idle) {
    if (o.dead || idle) return;
    const v = S.v, face = k => { for (const n in o.face) o.face[n].visible = n === k; for (const n in o.talk) o.talk[n].visible = n === k; };
    if (o.st === 0 && ds < v * 2.8) { // 禮讓：主動閃到旁邊
      o.st = 1; o.wait = .5; face('ok'); snd('beep', 'ck'); if (o.tl === S.lane) o.tl = S.lane === 0 ? (rnd(o.s) > .5 ? 1 : -1) : 0;
    } else if (o.st === 1 && (o.wait -= dt) <= 0) { o.st = 2; o.tl = S.lane; o.wait = 0; face('sorry'); snd('beep', 'ck'); }
    else if (o.st === 2) { // 跟著你換
      if (S.lane !== o.tl) { o.wait += dt; if (o.wait > .16) { o.tl = S.lane; o.wait = 0; snd('beep', 'ck'); } }
      if (ds < v * 1.5) { o.st = 3; face('lost'); snd('buzz'); puff(o.x, .3, -o.s, ['#FFBE2E', '#8CF7DE'], { n: 8, v: 3, up: 3 }); }
    }
    const px = o.x; o.x = damp(o.x, o.tl * LW, 14, dt); o.g.rotation.z = clamp((px - o.x) * 2, -.2, .2); o.g.rotation.y = o.st === 3 ? Math.sin(S.t * 14) * .08 : 0;
  },
  onPass: clean,
});

/* nt：需求變更便利貼。飄過來，貼臉 1 秒，只遮畫面上緣。不算撞擊 */
function noteFace() {
  const hud = document.getElementById('hud'); hud.querySelector('.noteface')?.remove();
  const e = document.createElement('div'); e.className = 'noteface'; e.textContent = '小改而已';
  Object.assign(e.style, { position: 'absolute', left: '50%', top: '0', width: 'min(72vw,900px)', height: '24vh', transform: 'translateX(-50%) rotate(-2deg)', background: '#FFE14D', color: '#5A4300', font: '900 min(11vw,110px)/24vh "Noto Sans TC","Noto Sans CJK TC","PingFang TC","Microsoft JhengHei",sans-serif', textAlign: 'center', pointerEvents: 'none', zIndex: 5 });
  hud.append(e); e.animate?.([{ transform: 'translateX(-50%) translateY(-110%) rotate(-9deg)' }, { transform: 'translateX(-50%) rotate(-2deg)', offset: .12 }, { transform: 'translateX(-50%) rotate(-1deg)', offset: .85 }, { transform: 'translateX(-20%) translateY(-120%) rotate(14deg)' }], { duration: 1000, easing: 'ease-out', fill: 'forwards' });
  setTimeout(() => e.remove(), 1000);
}
const soft = o => { if (S.inv > 0 || S.white > 0 || o.dead) return false; o.dead = true; o.g.visible = false; return true; }; // 不算撞擊的碰觸
const rollIn = (o, dt, ds, idle) => { if (!idle && ds < ROLL_AT && ds > -3 && !o.dead) o.s -= ROLL[o.k] * dt; };
def('nt', {
  name: '需求變更', faces: '1 張便利貼', noSmash: true,
  make(o) { o.m = mesh(model('note', () => boxes([[.94, .94, .05, 0, 0, 0, '#FFE14D'], [.6, .07, .02, 0, .2, .04, '#B08A00'], [.5, .07, .02, -.05, 0, .04, '#B08A00']])), MBfix); o.m.scale.setScalar(1.15); o.m.position.y = 1.3; o.g.add(o.m); const b = new THREE.Mesh(geo('ntb', () => new THREE.PlaneGeometry(.9, .5).rotateX(-H)), shadowM); b.position.y = .02; o.g.add(b); o.hw = .5; o.d = .3; o.n = 'nt'; coach(o); },
  update(o, dt, ds, idle) { rollIn(o, dt, ds, idle); const t = S.t * 4 + o.s; o.m.position.y = 1.3 + Math.sin(t) * .12; o.m.rotation.set(Math.sin(t * .7) * .25, Math.sin(t * .9) * .5, Math.sin(t * 1.1) * .22); lift(o, ds, dt, -1); },
  test(o, b) { if (lateral(o, b) && b.top > .95 && b.y < 1.8 && soft(o)) { noteFace(); addFps(-3); snd('paper', 'miss'); bossSay('小改而已。', 1.4); } return false; },
});

/* cu：轉圈游標。朝你滾過來，碰到兩秒不能減面 */
def('cu', {
  name: '轉圈游標', faces: '沒有回應',
  make(o) { o.m = mesh(model('cursor', () => boxes([...Array(12)].map((_, i) => { const a = i * Math.PI / 6, k = i / 12; return [.24, .24, .22, Math.cos(a) * .6, Math.sin(a) * .6, 0, ['#1F6BFF', '#4F8FFF', '#8CB8FF', '#C9DEFF'][i / 3 | 0], .5 + k * .4]; }))), MBfix); o.m.position.y = .74; o.g.add(o.m); o.hw = .6; o.d = .3; o.top = .95; o.n = 'cu'; coach(o); },
  update(o, dt, ds, idle) { rollIn(o, dt, ds, idle); o.m.rotation.z -= dt * 7; o.m.position.y = .74 + Math.abs(Math.sin(S.t * 7)) * .05; if (!idle && ds < 30 && ds > 0 && Math.random() < dt * 14) puff(o.x, .1, -o.s - .4, ['#4F8FFF', '#fff'], { v: .8, up: 1.4, s: .08, l: .4 }); },
  test(o, b) { if (lateral(o, b) && b.y < o.top && soft(o)) { S.lockFix = 2; addFps(-3); pop('沒有回應，2 秒不能減面', 'bad'); snd('freeze', 'buzz'); puff(S.x, 1, -S.s - .5, ['#4F8FFF', '#fff'], { n: 14, v: 4, up: 4 }); } return false; },
});

/* mg：100 倍咖啡杯。杯身擋兩道，剩下那道從杯把滑過去 */
def('mg', {
  name: '放大 100 倍的咖啡杯', faces: '4,096（單位錯了）', noSmash: true,
  make(o) {
    const l = o.lane || 1; o.l = l; o.x = 0;
    const b = mesh(model('mug_big', () => boxes([[3.3, 3.9, 2.6, 0, 1.95, 0, '#F6F1E6'], [3.36, .9, 2.66, 0, 1.6, 0, '#E2392A'], [.3, .4, .5, 1.75, 1.35, 0, '#F6F1E6'], [1.4, .4, .5, 2.4, 1.35, 0, '#F6F1E6'], [1.4, .4, .5, 2.4, 2.8, 0, '#F6F1E6'], [.4, 1.9, .5, 2.95, 2.1, 0, '#F6F1E6']])), MB); b.position.x = -.64 * l; b.rotation.y = l > 0 ? 0 : Math.PI; o.g.add(b);
    const c = mesh(geo('mgC', () => cads([[cyl(1.65, 3.9, 40, 1.65, 10), 0, 1.95, 0], [cyl(1.5, .1, 40), 0, 3.92, 0]])), MCdodge, false); c.position.x = -.64 * l; o.g.add(c);
    const h = mesh(geo('mgH', () => cads([[tor(.95, .2, 34), 0, 1.95, 0]])), MCslide, false); h.position.x = (2.34 - .64) * l; o.g.add(h);
    const t = sign('單位：公尺？', 2.3, .56, '#FFE14D', '#5A4300'); t.position.set(-.64 * l, 3.1, 1.42); o.g.add(t);
    o.hw = 2.6; o.d = 1.35; o.top = 4.2; o.n = 'mg'; coach(o, 1.7 * l);
  },
  update(o, dt, ds) { lift(o, ds, dt, -1.45); },
  test(o, b) { if (b.wall) return false; const k = b.x * o.l; if (k > 1.2) return Math.abs(o.s - S.s) < .5 && b.top > 1.2; return b.y < o.top; },
  onPass: clean,
});

/* gd：會議室玻璃門。摺疊門突然打開，擋住靠它的那一道和中間 */
def('gd', {
  name: '會議室玻璃門', faces: '12（剩下都是玻璃）',
  make(o) {
    const l = o.lane || 1; o.l = l; o.x = l * .85; const ox = o.x;
    const f = mesh(model('glass_door', () => boxes([[.16, 2.75, .2, -.9, 1.37, 0, '#263F63'], [.16, 2.75, .2, .9, 1.37, 0, '#263F63'], [1.98, .2, .24, 0, 2.65, 0, '#263F63']])), MBfix); f.position.set(l * 2.72 - ox, 0, -1); f.rotation.y = H; o.g.add(f);
    const leaf = () => mesh(model('glass_door_leaf', () => boxes([[1.62, .12, .1, .82, .1, 0, '#4F8FA6'], [1.62, .12, .1, .82, 2.26, 0, '#4F8FA6'], [.1, 2.2, .1, .06, 1.18, 0, '#4F8FA6'], [.1, 2.2, .1, 1.6, 1.18, 0, '#4F8FA6'], [1.44, .5, .05, .82, 1.5, 0, '#BFE4F8', .5], [.1, .4, .16, 1.4, 1.1, .06, '#FFBE2E']])), MBfix);
    o.p1 = new THREE.Group(); o.p1.position.set(l * 2.55 - ox, 0, 0); o.p1.add(leaf()); o.p2 = new THREE.Group(); o.p2.position.x = 1.66; o.p2.add(leaf()); o.p1.add(o.p2); o.g.add(o.p1);
    o.say = sign('你有空嗎？五分鐘就好', 3.7, .74, '#FFFDF6', '#E2392A'); o.say.position.set(0, 3.05, .1); o.say.visible = false; o.g.add(o.say);
    const lamp = sign('會議中', 1.1, .4, '#E2392A', '#7A1710', '#FFFFFF'); lamp.position.set(l * 2.72 - ox, 3.05, -.1); o.g.add(lamp); o.lamp = lamp;
    o.hw = 1.6; o.d = .3; o.top = 2.5; o.n = 'gd'; o.pose = k => { const a = l > 0 ? lerp(H, Math.PI, k) : lerp(H, 0, k); o.p1.rotation.y = a; o.p2.rotation.y = lerp(Math.PI * .98, 0, k) * (l > 0 ? -1 : 1); }; o.pose(0); coach(o);
  },
  update(o, dt, ds, idle) {
    if (!o.k2) o.lamp.position.y = 3.05 + (Math.sin(S.t * 10) > 0 ? .05 : 0);
    if (idle || ds > S.v * 1.8) return;
    if (!o.go) { o.go = true; snd('door', 'whoosh'); o.say.visible = true; bossSay('你先去開會！', 1.4); puff(o.x, 1.2, -o.s, ['#BFE4F8', '#fff'], { n: 10, v: 3, up: 3 }); }
    const k = easeTo(o, 'k2', .4, dt), over = k < 1 ? k : 1 + Math.sin(S.t * 20) * .004; o.pose(over); o.say.scale.setScalar(.2 + .8 * k);
  },
  test: (o, b) => o.k2 > .5 && lateral(o, b) && b.y < o.top,
  onPass: clean,
});

/* zz：Z-fighting 雙胞胎。兩個模型真的疊在同一個位置互相閃，減面一次只消一個 */
def('zz', {
  name: 'Z-fighting 雙胞胎', faces: '2 × 131,072', miss: '雙胞胎還在閃 −3',
  make(o) {
    const fb = c => () => boxes([[1.3, 2.4, .62, 0, 1.2, 0, c], [.9, .5, .64, 0, 1.8, 0, '#33353E']]);
    o.tw = [mesh(model('twin', fb('#FFB627')), MBfix), mesh(model('twin2', fb('#2E9C8F')), MBfix)]; o.g.add(...o.tw);
    const w = new THREE.LineSegments(geo('zzw', () => wireOf(1.46, 2.46, .74, 5)), magLine); w.position.y = 1.22; o.g.add(w); o.w = w;
    const l = label('兩個疊在一起', .42); l.position.y = 2.75; o.g.add(l); o.lab = l;
    o.hp = 2; o.hw = .66; o.d = .4; o.top = 2.4; o.fix = true; o.n = 'zz'; coach(o);
  },
  update(o) {
    if (o.done || o.dead) return;
    const j = Math.floor(S.t * 14), k = j % 2 ? 1 : -1;
    if (o.hp === 2) { o.tw[0].position.set(.012 * k, 0, .006 * k); o.tw[1].position.set(-.012 * k, 0, -.006 * k); o.tw[0].rotation.y = .012 * k; o.tw[1].rotation.y = -.01 * k; }
    else o.g.rotation.z = Math.sin(S.t * 22) * .03;
  },
  onFix(o, perf, auto) {
    if (o.hp === 2) { // 第一下：消掉一個，剩下那個嚇到發抖
      o.hp = 1; o.tw[1].visible = false; o.lab.visible = false; o.tw[0].position.set(0, 0, 0); o.tw[0].rotation.y = 0;
      addFps(4); S.score += 150; S.cd = .22; snd('fix'); if (!auto) pop('還有一個', '', o.x, 2.7, -o.s); puff(o.x, 1.3, -o.s, ['#2E9C8F', '#D100A8', '#fff'], { n: 18, v: 4, up: 5, s: .13 });
      return false;
    }
    toBlock(o, perf, auto);
  },
});

/* iv：隱形牆。法線反了，只看得到影子、頂點和法線。滑到前面才現形 */
const shadowM = bent(new THREE.MeshBasicMaterial({ color: '#0A1630', transparent: true, opacity: .5, depthWrite: false }));
def('iv', {
  name: '法線反掉的牆', faces: '2（而且看不到）', noSmash: true,
  make(o) {
    const full = o.lane === 0, w = full ? LW * 3 - .1 : LW - .1, id = full ? 'F' : '1';
    const sh = new THREE.Mesh(geo('ivs' + id, () => new THREE.PlaneGeometry(w, 2.3).rotateX(-H)), shadowM); sh.position.set(0, .018, -1.1); sh.renderOrder = 1; o.g.add(sh);
    o.g.add(mesh(geo('ivn' + id, () => { // 發光外框、頂點，和往後指的法線（所以正面看不到）
      const L = [], y0 = 1.1, y1 = 2.95, x1 = w / 2, B = '#38B6FF', nx = Math.round(w / .8);
      L.push([w, .14, .1, 0, y0, 0, '#FFFFFF', .9], [w + .1, .05, .14, 0, y0 - .1, 0, B, .9], [w, .07, .08, 0, y1, 0, B, .9]);
      for (const x of [-x1, x1]) L.push([.07, y1 - y0, .08, x, (y0 + y1) / 2, 0, B, .9]);
      for (let i = 0; i <= nx; i++) for (let j = 1; j < 4; j++) { const x = -x1 + i * w / nx, y = y0 + j * (y1 - y0) / 4; L.push([.09, .09, .09, x, y, 0, '#FFFFFF', .8], [.035, .035, .4, x, y + .06, -.24, B, .9]); }
      L.push([w, 0, .1, 0, .03, 0, B, .9], [w, 0, .06, 0, .03, -2.2, B, .7]); return boxes(L); // 影子的亮邊
    }), MBfix, false));
    o.wallM = mesh(geo('ivw' + id, () => { const L = [], n = full ? 6 : 2, c = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) L.push([c - .03, .62, .3, -w / 2 + c * (i + .5), 1.39 + j * .64, 0, (i + j) % 2 ? '#F0E4C6' : '#5BB7AA']); L.push([w, .08, .34, 0, 1.06, 0, '#0077B8', .4]); return boxes(L); }), MBfix); o.wallM.visible = false; o.g.add(o.wallM);
    o.hw = w / 2 - .05; o.d = .25; o.top = 3; o.n = 'iv'; coach(o);
  },
  update(o, dt, ds) {
    if (!o.show && S.slide > 0 && ds < 7 && ds > 0) { o.show = true; o.wallM.visible = true; snd('reveal', 'ck'); puff(o.x, 1.6, -o.s, ['#5BB7AA', '#F0E4C6', '#1F6BFF'], { n: 14, v: 5, up: 3 }); pop('法線翻正', '', o.x, 3.2, -o.s); }
    if (o.show) o.wallM.scale.y = .4 + .6 * easeTo(o, 'kk', .15, dt);
    lift(o, ds, dt, -.4);
  },
  test(o, b) { const h = lateral(o, b) && b.top > 1.04 && b.y < 2.9; if (h && S.inv <= 0) o.wallM.visible = true; return h; },
  onPass: clean,
});

/* hb / bh：需求變更，跳改滑、滑改跳。整排當場換掉 */
const BEAM = 3;
function swapRow(o, beamFirst) {
  o.jr = new THREE.Group(); for (const l of [-1, 0, 1]) { const m = mesh(G.hurdle, MB), c = mesh(G.hurdleC, MCjump, false); m.position.x = c.position.x = l * LW; o.jr.add(m, c); }
  o.br = new THREE.Group(); o.br.add(mesh(G['beam' + BEAM], MB), mesh(G['beamC' + BEAM], MCslide, false)); o.g.add(o.jr, o.br);
  o.say = sign(beamFirst ? '還是改回用跳的好了' : '這個可以改成用滑的嗎', 4.9, .98, '#FFE14D', '#5A4300'); o.say.position.set(0, beamFirst ? 2.9 : 3.0, .4); o.say.visible = false; o.g.add(o.say);
  o.x = 0; o.hw = BEAM * LW / 2 - .1; o.top = .55; o.pose = k => { const b = beamFirst ? 1 - k : k; o.br.position.y = (1 - b) * 7; o.br.visible = b > .02; o.jr.position.y = b * -1.2; o.jr.scale.y = Math.max(.01, 1 - b); o.jr.visible = b < .98; o.asBeam = b > .5; }; o.pose(0); coach(o);
}
for (const [code, first, name] of [['hb', false, '改版後的護欄'], ['bh', true, '又改回來的護欄']]) def(code, {
  name, faces: '第 7 版', noSmash: first === false,
  make(o) { o.n = code; swapRow(o, first); },
  update(o, dt, ds, idle) {
    if (!idle && ds < S.v * 1.9) {
      if (!o.go) { o.go = true; o.say.visible = true; snd('change', 'notify', 'ck'); emit('changeRoute', { s: o.s, from: o.s, to: o.s, op: code, text: first ? '還是改回用跳的好了' : '這個可以改成用滑的嗎' }); puff(0, 1, -o.s, ['#FF9A3C', '#FFE14D', '#fff'], { n: 22, v: 6, up: 5, s: .13 }); }
      o.pose(easeTo(o, 'kk', .4, dt)); o.say.scale.setScalar(.2 + .8 * o.kk);
    }
    if (o.asBeam) lift(o, ds, dt, -.4); else if (ds < -.4) o.say.visible = false;
  },
  test: (o, b) => !b.wall && (o.asBeam ? b.top > 1.02 && b.y < 1.85 : b.y < o.top),
  onPass: clean,
});

/* qm / qs：需求變更。玩家跑到這裡，前方 26–43 公尺的障礙當場搬家 */
const SAY = { qm: '可以左右相反嗎？', qs: '全部往右一點點' };
const flashM = bent(new THREE.MeshBasicMaterial({ color: '#FF8A1E', transparent: true, opacity: 0, depthWrite: false }));
const NO_MOVE = new Set(['wl', 'wr', 'qm', 'qs', 'word', 'b3', 'tp', 'iv', 'hb', 'bh', 'am', 'mg', 'gd', 'pc', 'nt', 'cu']);
for (const code of ['qm', 'qs']) register(code, {
  name: '需求變更', faces: '第 7 版', noSmash: true, needAt: () => null,
  make(o) {
    const mid = (ROUTE.from + ROUTE.to) / 2, len = ROUTE.to - ROUTE.from + 2;
    o.dead = true; o.len = 24; o.hw = 0; o.x = 0; // 只是觸發點，不會撞到
    const p = new THREE.Mesh(geo('qf', () => new THREE.PlaneGeometry(LW * 3, len, 1, 8).rotateX(-H)), flashM.clone()); bent(p.material); p.position.set(0, .03, -mid); p.renderOrder = 1; p.visible = false; o.g.add(p); o.flash = p;
    o.say = sign(SAY[code], 6.4, 1.3, '#FFE14D', '#5A4300'); o.say.position.set(0, 9, -13); o.say.visible = false; o.g.add(o.say);
  },
  update(o, dt, ds, idle) {
    if (idle) { o.say.visible = false; return; }
    if (ds <= 0 && !o.go) {
      o.go = true; o.kk = 0; o.say.visible = o.flash.visible = true; snd('change', 'notify', 'cof'); bossSay('客戶說什麼就是什麼！', 1.8);
      o.list = obs.filter(q => q !== o && !NO_MOVE.has(q.k) && !q.wall && Math.abs(q.x) < 2.6 && q.s >= S.s + ROUTE.from - 2.5 && q.s <= S.s + ROUTE.to + 1.6)
        .map(q => ({ q, a: q.x, b: reroute(code, Math.round(q.x / LW * 2) / 2) * LW }));
      emit('changeRoute', { s: S.s, from: S.s + ROUTE.from, to: S.s + ROUTE.to, op: code, text: SAY[code] });
    }
    if (!o.go) return;
    o.kk += dt / ROUTE.time; const k = ez(Math.min(1, o.kk)), live = o.kk < 1;
    if (!o.settled) {
      for (const { q, a, b } of o.list) { q.x = lerp(a, b, k); q.g.position.x = q.x; if (!q.pick) q.g.position.y = live && a !== b ? Math.sin(k * Math.PI) * 1.3 : 0; if (live && Math.random() < dt * 20) puff(q.x, .4, -q.s, ['#FF9A3C', '#FFE14D', '#2F9E8B'], { v: 1.6, up: 2.5, s: .12, l: .5 }); }
      if (!live) { o.settled = true; S.shake = Math.max(S.shake, .2); snd('thud'); for (const { q, b } of o.list) if (!q.pick) { q.lane = Math.round(b / LW); puff(q.x, .1, -q.s, '#F7EFD9', { n: 5, v: 2.5, up: 2 }); } }
    }
    o.flash.material.opacity = Math.max(0, .5 - o.kk * .16) * (live ? .6 + .4 * Math.sin(o.kk * 25) : 1); if (o.kk > 3) o.flash.visible = false;
    o.say.position.z = -(13 - ds) + 0; o.say.position.y = damp(o.say.position.y, o.kk < 3.6 ? 5.0 : 13, 9, dt); o.say.rotation.z = Math.sin(S.t * 5) * .02;
  },
});

/* ================= 收集物 ================= */
const wallSpot = (o, y = .85) => { const w = Math.abs(o.lane) === 9; if (w) o.x = Math.sign(o.lane) * 2.75; o.y = w ? 1.9 : y; o.pick = true; };
const halo = geo('halo', () => boxes([0, 1, 2, 3].map(i => { const a = i * H; return [.1, .1, .1, Math.cos(a) * .55, Math.sin(a) * .55, 0, '#FFFFFF', .8]; })));
function item(code, name, fallback, scale, onPick) {
  register(code, {
    name, needAt: () => null,
    make(o) { wallSpot(o); o.m = mesh(model(name, fallback), MBfix); o.m.scale.setScalar(scale); o.h = mesh(halo, MBfix, false); o.g.add(o.m, o.h); },
    update(o) { o.m.rotation.y = S.t * 2.6; o.m.position.y = Math.sin(S.t * 4 + o.s) * .08; o.h.rotation.z = -S.t * 2; },
    onPick,
  });
}
item('es', 'esd', () => boxes([[.45, .1, .16, 0, .17, 0, '#1F6BFF'], [.45, .1, .16, 0, -.17, 0, '#1F6BFF'], [.1, .44, .16, .17, 0, 0, '#1F6BFF'], [.1, .44, .16, -.17, 0, 0, '#FFBE2E', .5]]), 1.35,
  () => { S.shield = 1; snd('esd', 'cof'); pop('靜電環，擋一次撞擊', 'top'); puff(S.x, 1, -S.s - .5, ['#1F6BFF', '#8CF7DE'], { n: 12, v: 3, up: 4 }); });
item('cs', 'cleansuit', () => boxes([[.5, .6, .24, 0, 0, 0, '#F2F7FA'], [.36, .34, .28, 0, .45, 0, '#F2F7FA'], [.28, .1, .04, 0, .45, .15, '#A9D8F0'], [.2, .5, .2, -.13, -.5, 0, '#E3ECF2'], [.2, .5, .2, .13, -.5, 0, '#E3ECF2']]), 1.15,
  () => { S.white = 5; snd('suit', 'rtx'); pop('無塵衣，5 秒碰什麼都沒事', 'top'); puff(S.x, 1, -S.s - .5, ['#fff', '#A9D8F0'], { n: 20, v: 3, up: 5 }); });
item('pb', 'pbr_ball', () => boxes([[.5, .24, .5, 0, 0, 0, '#D1009A'], [.36, .48, .36, 0, 0, 0, '#FFBE2E'], [.4, .3, .4, .06, .06, .06, '#8CF7DE']]), 1.5, () => {
  const names = ['Base Color', 'Roughness', 'Normal']; S.pbr = (S.pbr || 0) + 1; S.score += 60; snd('orb', 'ck');
  if (S.pbr < 3) { pop(`${names[S.pbr - 1]}（${S.pbr}/3）`, 'top'); return; }
  S.pbr = 0; addFps(15); S.lead = 60; S.score += 300; snd('rtx'); pop('貼圖集滿，整區變漂亮 +15', 'top');
  for (let i = 0; i < 26; i++) puff((rnd(i) - .5) * 14, 1 + rnd(i + 9) * 4, -S.s - 4 - i * 1.2, ['#D1009A', '#FFBE2E', '#8CF7DE', '#fff'], { v: 2, up: 4, s: .14, l: 1 });
});
item('rm', 'readme', () => boxes([[.56, .7, .04, 0, 0, 0, '#FFBE2E'], [.48, .62, .06, 0, 0, 0, '#FFFDF6'], [.32, .06, .02, 0, .18, .04, '#33353E'], [.36, .04, .02, 0, .04, .04, '#8D8F98'], [.36, .04, .02, 0, -.08, .04, '#8D8F98']]), 1.35,
  () => { S.readme = (S.readme || 0) + 1; S.score += 500; snd('secret', 'win'); pop('客戶真的有寫 README +500', 'top'); puff(S.x, S.y + 1, -S.s - .5, ['#FFBE2E', '#fff'], { n: 30, v: 4, up: 6 }); });
