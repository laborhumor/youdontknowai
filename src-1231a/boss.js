// 老闆與他的壓迫感：追逐節奏、影子、大手、被拉直的電源線、砸下來的「我今天就要」。灰盒定案，數值不要動。
import { THREE, scene, LW, H, MBfix, U, clamp, lerp, damp, ez, boxes, blockMat, bent, textTex, puff, mesh } from './engine.js';
import { S, obs, add, addFps, pop, bossSay, stage, emit } from './state.js';
import { BOSS } from './models.js';
import { MH } from './hero.js';
import { sfx } from './audio.js';
import { register } from './kinds.js';
import { hintOn } from './lesson.js';
import { worshipStep, shrineAt, hideShrine, bow, WORSHIP } from './gpu.js';

/* ---------- 模型 ---------- */
export const boss = new THREE.Group(), BB = {};
scene.add(boss);
{
  BB.body = new THREE.Group();
  BB.body.add(mesh(boxes(BOSS.body), MBfix));
  BB.body.children[0].receiveShadow = false;
  boss.add(BB.body);
  for (const k of ['R', 'L']) {
    const g = new THREE.Group(), m = mesh(boxes(BOSS['leg' + k].b), MBfix);
    m.receiveShadow = false;
    g.position.set(...BOSS['leg' + k].p); g.add(m); boss.add(g); BB[k] = g;
  }
  boss.scale.setScalar(1.15);
  boss.traverse(o => o.layers.set(1)); // 只有後照鏡看得到
}

const dread = (() => { // 貼地的老闆剪影，頭在前端
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const x = c.getContext('2d'), B = (...a) => x.fillRect(...a), Z = (...a) => x.clearRect(...a);
  x.fillStyle = '#fff';
  B(44, 26, 150, 214); B(34, 110, 170, 50); for (const [a, b] of [[60, 0], [98, 8], [136, 2]]) B(a, b, 22, 30); // 大頭和三根毛
  B(196, 30, 52, 84); B(206, 110, 30, 150); B(180, 236, 52, 36); B(8, 226, 44, 40); B(12, 262, 30, 90); // 手機與手臂
  B(58, 238, 122, 134); B(62, 370, 46, 142); B(130, 370, 46, 142); // 身體與腿
  Z(68, 74, 34, 34); Z(136, 74, 34, 34); Z(74, 142, 90, 68); B(86, 84, 12, 14); B(140, 84, 12, 14); // 眼睛和大嘴透光
  const g = new THREE.PlaneGeometry(1, 1, 1, 14); g.rotateX(-H); g.translate(0, 0, -.5);
  const m = new THREE.Mesh(g, bent(new THREE.MeshBasicMaterial({ color: '#0A1630', alphaMap: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, toneMapped: false })));
  m.position.y = .014; m.renderOrder = 1; m.frustumCulled = false; m.visible = false;
  scene.add(m);
  return m;
})();

export const hands = [-1, 1].map(sd => {
  const SK = '#E3A47E', g = new THREE.Group(), mk = l => { const m = mesh(boxes(l), MBfix); m.receiveShadow = false; return m; };
  g.add(mk([[.92, .86, 2.6, 0, .02, 1.75, '#39405A'], [.96, .9, .12, 0, .02, .5, '#2A3046'], [.76, .7, .22, 0, .01, .36, '#F4F1EA'], [.1, .1, .1, sd * .4, .1, .36, '#F4B93A'], [.84, .36, .74, 0, 0, -.08, SK], [.7, .05, .5, 0, .19, -.1, '#C9825F']]));
  const f = new THREE.Group(); f.position.set(0, .02, -.42);
  f.add(mk([0, 1, 2, 3].flatMap(i => [[.175, .22, .56 - Math.abs(i - 1.4) * .06, -.31 + i * .205, 0, -.26, SK], [.12, .03, .1, -.31 + i * .205, .11, -.45, '#F6D9C4']])));
  const th = new THREE.Group(); th.position.set(-sd * .44, -.02, -.02); th.rotation.y = sd * .35;
  th.add(mk([[.2, .22, .5, -sd * .06, 0, -.24, SK]]));
  const note = mk([[.46, .02, .46, 0, 0, 0, '#FFE14D'], [.3, .03, .04, 0, .002, -.08, '#B08A00'], [.24, .03, .04, 0, .002, .04, '#B08A00']]);
  note.position.set(0, -.26, -.62); note.visible = false;
  g.add(f, th, note);
  g.visible = false; g.scale.setScalar(1.08);
  scene.add(g);
  return { g, f, th, note, sd };
});
const cord = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), bent(new THREE.MeshLambertMaterial({ color: '#2C2E36' })));
cord.visible = false;
scene.add(cord);

/* ---------- 砸下來的話 ---------- */
const wordG = new THREE.BoxGeometry(LW - .08, .72, .5), blobG = new THREE.PlaneGeometry(1, 1).rotateX(-H);
const blobM = new THREE.MeshBasicMaterial({ color: '#0B2A24', transparent: true, opacity: .55, depthWrite: false });
const wordSide = new THREE.MeshLambertMaterial({ color: '#7A3FC2' }), wordFace = blockMat({ wave: false, map: textTex('我今天就要') });
const wordMats = [wordSide, wordSide, wordFace, wordSide, wordFace, wordSide];
for (const g of [wordG, blobG]) g.userData.shared = true;

register('word', {
  name: '「我今天就要」', faces: '5 個字', unit: '字數',
  update(o, dt) {
    if (o.dead) return;
    if (o.fy > 0) {
      o.vy += 34 * dt; o.fy = Math.max(0, o.fy - o.vy * dt);
      o.m.position.y = .37 + o.fy;
      o.blob.scale.setScalar(lerp(1.5, .5, clamp(o.fy / 9, 0, 1)));
      if (o.fy === 0) {
        o.blob.visible = false; o.sq = 1; sfx.thud(); S.shake = Math.max(S.shake, .22);
        puff(o.x, .1, -o.s, ['#fff', '#7A3FC2', '#2F9E8B'], { n: 12, v: 4, up: 3 });
        emit('wordLand', o);
      }
    }
    if (o.sq > 0) { o.sq -= dt * 4; o.m.scale.set(1 + .2 * o.sq, 1 - .3 * o.sq, 1 + .2 * o.sq); }
  },
  test: (o, b) => !b.wall && Math.abs(o.x - b.x) <= o.hw + .24 && o.fy < 1.3 && b.y < .66,
  onFix(o, perf) {
    o.dead = true; o.g.scale.setScalar(.25); o.top = 0;
    puff(o.x, .5, -o.s, ['#fff', '#7A3FC2'], { n: 14, v: 3, up: 5 });
    addFps(4); S.score += 150; pop('閉嘴 +4', '', o.x, 1.4, -o.s); sfx.fix(perf);
    return false;
  },
});
export const wordSample = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(wordG, wordMats), new THREE.Mesh(blobG, blobM)); g.children[0].castShadow = true; return g; }; // 預熱用
function dropWord(s, lane) {
  const g = new THREE.Group(), m = new THREE.Mesh(wordG, wordMats), b = new THREE.Mesh(blobG, blobM);
  m.castShadow = true; m.position.y = 10; b.position.y = .02;
  g.add(m, b);
  const o = add({ s, k: 'word', n: 'w', word: true, x: lane * LW, lane, g, m, blob: b, fy: 9.5, vy: 3, hw: .78, d: .4 });
  if (!S.wdT) { S.wdT = true; hintOn(o, 'wd'); }
}

/* ---------- 追逐節奏 ---------- */
const hud = document.getElementById('hud');
export function yell(big) {
  sfx.boss(); S.yell = .9; bossSay('我今天就要！', 1.3);
  const e = document.createElement('div');
  e.className = 'yell' + (big ? ' big' : ''); e.textContent = '我今天就要！';
  e.style.setProperty('--k', clamp(1.5 - S.fps / 90, .7, 1.4));
  if (S.swN % 2) e.style.left = '3vw'; else e.style.right = '3vw';
  hud.append(e);
  setTimeout(() => e.remove(), 950);
}
export function swipe(sd, d = .78) { S.sw = { sd, t: 0, d }; S.swN++; sfx.whoosh(); }

export function updBoss(dt) {
  if (worshipStep(dt)) { S.pst = stage(); S.thump = 0; const a = S.level.bossAt || []; while (S.bi < a.length && S.s > a[S.bi]) S.bi++; return; } // 在拜顯卡：不追、不喊、不伸手
  const st = stage(), level = S.level, at = level.bossAt || [];
  if (S.bi < at.length && S.s > at[S.bi]) {
    S.bi++; S.bossT = 5; S.wordT = S.bi === 1 ? 1.9 : .5;
    if (S.bi === 1 && level.tutorial) S.tip = 2.6;
    yell(true); pop('老闆衝刺！', 'bad', S.x, S.y + 3.2);
  }
  const sprint = S.bossT > 0 && S.rtx <= 0, chased = S.s > S.T0 - 14;
  S.bossT = Math.max(0, S.bossT - dt);
  if (chased && S.mute <= 0 && S.rtx <= 0 && !S.grab) addFps(-(sprint ? S.drain + 1.55 : S.drain) * dt);
  if (S.s < S.T0 - 14) S.fps = Math.max(S.fps, 30);
  S.bossGap = damp(S.bossGap, S.rtx > 0 ? 15 : Math.max(1.25, S.fps / 10) + (S.stagger > 0 ? 1.2 : 0), 5, dt);
  if (st !== S.pst) {
    if (st === 1 && S.pst > 1) { bossSay('那……明天早上？', 2.2); sfx.relief(); pop('甩開了', 'top', S.x, S.y + 3); }
    if (st === 0) bossSay('我晚點再打給你。', 4);
    if (st === 4) bossSay('在忙嗎？', 3);
    if (st === 3 && S.pst < 3) { S.swT = .1; S.warn = 1; }
    S.pst = st; emit('stage', st);
  }
  // 腳步：越近越快越重
  S.stepT -= dt;
  if (S.stepT <= 0 && S.mute <= 0 && st > 0) {
    S.stepT = [1, .66, .5, .33, .33][st] * (sprint ? .7 : 1); S.stepN++;
    sfx.step([0, .16, .42, .8, .9][st]); S.thump = 1;
    S.shake = Math.max(S.shake, [0, 0, .2, .32, .32][st]);
    if (st > 1) puff(S.x + (S.stepN % 2 ? 1.6 : -1.6), .05, -S.s + 2.2, '#F7EFD9', { n: 3, v: 1.6, up: 2, s: .1, l: .4 });
  }
  S.thump = Math.max(0, (S.thump || 0) - dt * 6);
  if (st === 3 || st === 4) { S.buzzT -= dt; if (S.buzzT <= 0) { S.buzzT = 1.5; sfx.buzz(); } }
  if (S.mute <= 0 && !S.grab && st > 1) {
    S.yT -= dt;
    if (S.yT <= 0) { S.yT = st === 2 ? 4.6 : 2.7; yell(st > 2); if (st === 2 && !S.sw) swipe(S.swN % 2 ? -1 : 1); }
    if (st === 3) { S.swT -= dt; if (S.swT <= 0 && !S.sw) { S.swT = 1.0; swipe(S.swN % 2 ? -1 : 1); } }
  }
  if (sprint && S.mute <= 0) {
    S.wordT -= dt;
    if (S.wordT <= 0) {
      const s = S.s + S.v * 1.55, lane = S.wall || S.lane, last = level.finale ? level.finaleAt - 4 : S.end - 24;
      const free = s < last && !obs.some(o => !o.pick && !o.wall && Math.abs(o.s - s) < 5.5) && !obs.some(o => o.wall && s > o.s - 6 && s < o.s + 20);
      if (free) { dropWord(s, lane); S.wordT = 2; yell(false); } else S.wordT = .12;
    }
  }
}

// 撞到之後的一秒：定格、大手抓線、往後扯、彈開。回傳時間倍率
export function grabTime(real) {
  const g = S.grab;
  if (!g) return 1;
  g.t += real;
  if (g.t > .45 && !g.snap) { g.snap = true; sfx.snap(); S.shake = Math.max(S.shake, .45); puff(S.x, .9, -S.s + 1, ['#FFE14D', '#2C2E36'], { n: 8, v: 3, up: 4, s: .09 }); }
  if (g.t > .78 && !g.y) { g.y = true; yell(true); }
  if (g.t > 1.15) S.grab = null;
  return g.t < .08 ? .001 : g.t < .45 ? .35 : g.t < .75 ? .7 : 1;
}

/* ---------- 影子、大手、電源線 ---------- */
const wa = new THREE.Vector3();
function place(h, x, y, z, curl, rz = 0) {
  h.g.visible = true; h.g.position.set(x, y, -S.s + z); h.g.rotation.set(.16, 0, rz);
  h.f.rotation.x = -curl; h.th.rotation.x = -curl * .6;
}
function wire(hx, hy, hz) {
  const a = wa.set(S.x, S.y + .72, -S.s + .42 + S.pull), bx = hx - a.x, by = hy - a.y, bz = -S.s + hz - a.z;
  cord.visible = true;
  cord.position.set(a.x + bx / 2, a.y + by / 2, a.z + bz / 2);
  cord.scale.set(.07, .07, Math.hypot(bx, by, bz));
  cord.lookAt(hx, hy, -S.s + hz);
}
export function presence(dt, real) {
  const run = S.mode === 'run' || S.mode === 'intro', st = stage(), f = S.fps, g = S.grab;
  // 影子：FPS 越低，影子越蓋過你
  let tip = S.rtx > 0 || S.worship > 0 ? -4 : f >= 60 ? lerp(.1, -1.4, (f - 60) / 30) : f >= 30 ? lerp(3.2, .1, (f - 30) / 30) : lerp(6.4, 3.2, clamp((f - 10) / 20, 0, 1));
  if (g && g.t < .8) tip = 7;
  if (S.mode === 'intro') tip = 2;
  S.tipA = damp(S.tipA ?? 0, tip, g ? 14 : 4.5, dt || real * .3);
  const th = S.thump || 0, o0 = clamp(S.bossGap + .4, 1.4, 4.6);
  dread.visible = run && S.tipA > -3.4;
  dread.position.set(damp(dread.position.x, S.x * .7, 5, dt), .014, -S.s + o0);
  dread.scale.set(4.4 + th * .2, 1, Math.max(.5, o0 + S.tipA + th * .3));
  dread.rotation.y = S.stepN % 2 ? .012 : -.012;
  dread.material.opacity = damp(dread.material.opacity, S.rtx > 0 ? .1 : st >= 3 || g ? .6 : st === 2 ? .5 : .34, 6, real);
  const sh = clamp((S.tipA + .4) / 1.2, 0, 1) * (S.wall ? .3 : 1);
  MH.color.setScalar(run ? lerp(1, .66, sh) : 1);

  for (const h of hands) h.g.visible = false;
  cord.visible = false;
  let pull = 0;
  if (g && S.mode === 'run') { // 撞擊：伸手、抓線、扯、彈開
    const h = hands[g.sd < 0 ? 0 : 1];
    let z, curl;
    h.note.visible = g.t > .47;
    if (g.t < .08) { z = 4.8; curl = 0; }
    else if (g.t < .28) { const k = ez((g.t - .08) / .2); z = lerp(4.8, 1.5, k); curl = k > .8 ? 1.1 : 0; }
    else if (g.t < .47) { const k = ez((g.t - .28) / .19); z = 1.5 + k * .7; curl = 1.35; pull = k * .75; }
    else { z = lerp(2.2, 6.2, ez(clamp((g.t - .47) / .6, 0, 1))); curl = 1.35; pull = .75 * (1 - clamp((g.t - .47) / .14, 0, 1)); }
    place(h, S.x + g.sd * .75, S.y * .5 + .78, z, curl, g.sd * -.12);
    if (g.t > .24 && g.t < .47) wire(S.x + g.sd * .62, .78, z - .45);
  } else if (st === 4 && S.mode === 'run' && !(S.worship > 0)) { // 快被追上：一直抓著線
    const h = hands[1], j = Math.sin(S.t * 26) * .05;
    h.note.visible = false; pull = .34 + j * .5;
    place(h, S.x + .8, .8 + S.y * .4, 1.75 + j, 1.35, -.12);
    wire(S.x + .66, .8 + S.y * .4, 1.3 + j);
  } else if (S.sw) { // 揮空拍地
    const w = S.sw, h = hands[w.sd < 0 ? 0 : 1];
    w.t += dt / w.d; h.note.visible = false;
    const u = w.t, k = u < .42 ? ez(u / .42) : 1 - ez(clamp((u - .5) / .5, 0, 1)), reach = S.fps < 30 ? 1.25 : 1.7;
    if (u > .42 && !w.hit) { w.hit = true; S.shake = Math.max(S.shake, .26); sfx.thud(); puff(S.x + w.sd * 1.1, .06, -S.s + reach - .6, ['#F7EFD9', '#2F9E8B'], { n: 7, v: 2.4, up: 2.5 }); }
    place(h, S.x * .8 + w.sd * lerp(1.7, 1.15, k), lerp(1.5, .42, u < .42 ? k ** 3 : k), lerp(6, reach, k), u > .4 ? 1.25 : lerp(-.3, 0, k), w.sd * -.2);
    if (u >= 1) S.sw = null;
  }
  S.pull = damp(S.pull, pull, 26, real);
}

export function hidePresence() { // 格鬥關不用這套
  dread.visible = cord.visible = false;
  for (const h of hands) h.g.visible = false;
  MH.color.setScalar(1); MH.emissive.setScalar(0);
}

/* ---------- 老闆本人的動作 ---------- */
export function animBoss(dt) {
  const m = S.mode, bp = m === 'run' ? S.stepN * Math.PI + (1 - clamp(S.stepT / .5, 0, 1)) * Math.PI : S.t * 9;
  S.yell = Math.max(0, (S.yell || 0) - dt);
  let gap = S.bossGap, bx = damp(boss.position.x, S.x * .7, 5, dt);
  if (m === 'title') { gap = 4.6; bx = -1.35; }
  if (m === 'intro') { gap = lerp(2.4, 3.6, clamp(S.introT / 3, 0, 1)); bx = -1.0; }
  if (m === 'fin') { gap = S.bossGap = damp(S.bossGap, 1.5, 3, dt); bx = damp(boss.position.x, S.x > 0 ? S.x - 2.5 : S.x + 2.5, 4, dt); }
  if (m === 'dead') { gap = S.bossGap = damp(S.bossGap, .9, 5, dt); bx = S.x - 1.55; }
  const still = m === 'fin' && S.endT > .9 || m === 'dead' && S.endT > .7, w = still ? 0 : Math.sin(bp);
  boss.position.set(bx, still ? 0 : Math.abs(Math.sin(bp)) * .16, -S.s + gap);
  BB.R.rotation.x = w * .85; BB.L.rotation.x = -w * .85;
  BB.body.rotation.set((still ? 0 : -.05) + (S.yell > 0 ? -.12 : 0) + (S.stagger > 0 ? Math.sin(S.stagger * 9) * .35 : 0), w * .06, w * .05);
  BB.body.scale.y = 1 + (S.yell > 0 ? Math.sin(S.t * 40) * .03 : 0);
  if (m === 'run' && S.worship > 0) { // 跪著磕頭
    const t = WORSHIP - S.worship, k = clamp(t / .3, 0, 1), q = bow(t) * k, z = -S.worAt;
    boss.position.set(bx, -.62 * k, z); BB.R.rotation.x = BB.L.rotation.x = 1.42 * k; BB.body.rotation.set(-.06 - q * 1.05, 0, 0); BB.body.position.z = q * .35; BB.body.scale.y = 1;
    shrineAt(bx, z - 3.0, S.t);
  } else { BB.body.position.z = 0; hideShrine(); }
  boss.rotation.y = m === 'fin' ? damp(boss.rotation.y, S.x > 0 ? -.3 : .3, 5, dt) : 0;
}
