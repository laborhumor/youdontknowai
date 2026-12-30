// 格鬥關場地：深夜的會議室。落地窗夜景、投影幕（笑話看板）、白板「共體時艱」、玻璃牆外的同事、吊燈、破椅子。
import { THREE, scene, blockMat, boxes, mesh, damp, lerp, rnd } from './engine.js';
import { G } from './state.js';
import { canvasTex, font, fit } from './fight_boss.js';
import { rb } from './fight_rig.js';

const INK = '#10231F', CREAM = '#F6F1E6', YEL = '#FFBE2E', RED = '#E2392A', PURPLE = '#7A3FC2', NAVY = '#22324E';
const ZB = -4.6; // 後牆

/* ---------- 夜景：像素天際線 ---------- */
function skyline(w, h, near) {
  return canvasTex(w, h, x => {
    if (!near) {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0B1238'); g.addColorStop(.55, '#27306E'); g.addColorStop(.85, '#6A3F86'); g.addColorStop(1, '#B4577E');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${.25 + rnd(i) * .6})`; x.fillRect(rnd(i + 9) * w | 0, rnd(i + 40) * h * .55 | 0, 1, 1); }
      x.fillStyle = '#FFF3C8'; x.fillRect(w * .16, 14, 14, 14); x.fillRect(w * .16 - 2, 17, 18, 8); x.fillStyle = '#EBD79A'; x.fillRect(w * .16 + 3, 18, 4, 3);
    }
    let i = 0;
    for (let px = 0; px < w; i++) {
      const bw = (near ? 26 : 16) + rnd(i * 3 + near) * (near ? 30 : 20) | 0, bh = h * ((near ? .3 : .4) + rnd(i * 7 + 2 + near) * (near ? .42 : .36)) | 0, top = h - bh;
      x.fillStyle = near ? ['#141B3A', '#182246', '#101630'][i % 3] : ['#2A2F68', '#313573', '#262B5E'][i % 3];
      x.fillRect(px, top, bw - (near ? 3 : 1), bh);
      if (near && i % 4 === 1) { x.fillRect(px + bw / 2 - 2, top - 12, 3, 12); x.fillStyle = '#FF5C4A'; x.fillRect(px + bw / 2 - 2, top - 14, 3, 3); }
      for (let wy = top + 4; wy < h - 3; wy += near ? 6 : 5) for (let wx = px + 3; wx < px + bw - 6; wx += near ? 6 : 5) {
        const r = rnd(wx * 1.7 + wy * 3.1 + near);
        if (r > (near ? .55 : .68)) { x.fillStyle = r > .93 ? '#8FE8FF' : r > .75 ? '#FFD98A' : '#C98F4E'; x.fillRect(wx, wy, near ? 3 : 2, near ? 3 : 2); }
      }
      px += bw;
    }
  }, true);
}

/* ---------- 投影幕內容 ---------- */
const W = 1024, HH = 560;
const plate = (x, bg, bar) => { x.fillStyle = bg; x.fillRect(0, 0, W, HH); x.fillStyle = bar; x.fillRect(0, 0, W, 64); x.fillRect(0, HH - 14, W, 14); };
const small = (x, t, y = 32, c = '#fff', px = 30) => { font(x, px); x.fillStyle = c; x.fillText(t, W / 2, y + 2); };
function pieArt(x, cx, cy, r, labels) {
  const cols = ['#FFBE2E', '#E05AA0', '#2F9E8B', '#3E6FD0'], cut = [0, .42, .7, .88, 1];
  for (let i = 0; i < 4; i++) { x.fillStyle = cols[i]; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, r, cut[i] * 6.283 - 1.57, cut[i + 1] * 6.283 - 1.57); x.fill(); x.lineWidth = r * .05; x.strokeStyle = '#1B1430'; x.stroke(); }
  x.fillStyle = '#1B1430';
  labels?.forEach((t, i) => { const a = (cut[i] + cut[i + 1]) / 2 * 6.283 - 1.57; font(x, r * [.18, .17, .15, .14][i]); x.fillText(t, cx + Math.cos(a) * r * (i ? .6 : .47), cy + Math.sin(a) * r * .6); });
}
export const SLIDES = {
  open(x) { plate(x, '#FFFDF6', PURPLE); small(x, '內部會議　請勿外流'); fit(x, '今天還沒過完', 130, 860); x.fillStyle = '#1B1430'; x.fillText('今天還沒過完', W / 2, 250); small(x, '與會者：你。　議題：今天就要。', 400, '#5A2A96', 40); },
  p1(x) { plate(x, '#FFFDF6', PURPLE); small(x, '第一型態'); fit(x, '願景型', 210, 860); x.fillStyle = PURPLE; x.fillText('願景型', W / 2, 260); small(x, '願景 100%　細節之後再說', 440, '#1B1430', 42); },
  ai(x) { x.fillStyle = PURPLE; x.fillRect(0, 0, W, HH); x.fillStyle = '#FFFDF6'; x.fillRect(26, 26, W - 52, HH - 52); x.fillStyle = '#1B1430'; font(x, 168); x.fillText('你不懂', W / 2, 172); font(x, 168); x.fillText('怎麼用 AI', W / 2, 366); small(x, '（講者自己也沒用過）', 486, '#8A7FA0', 28); },
  talk(x, a) { plate(x, '#FFFDF6', PURPLE); small(x, '老闆語錄'); fit(x, a, 120, 900); x.fillStyle = '#1B1430'; x.fillText(a, W / 2, 280); small(x, '資料來源：他聽朋友說的', 460, '#8A7FA0', 32); },
  pie(x, a) { plate(x, '#FFFDF6', PURPLE); small(x, '明年度大餅規劃'); pieArt(x, 310, 310, 210); fit(x, a, 84, 460); x.fillStyle = '#1B1430'; x.fillText(a, 770, 260); small(x, '', 0); font(x, 32); x.fillStyle = '#8A7FA0'; x.fillText('實際內容物：0 公克', 770, 370); },
  clone(x) { plate(x, '#12122A', '#19B8D0'); small(x, 'AI 生成老闆'); font(x, 96); x.fillStyle = '#8FF6FF'; x.fillText('叫 AI 做就好了啊', W / 2, 230); x.fillStyle = '#2A2F68'; x.fillRect(162, 340, 700, 46); x.fillStyle = '#19F0FF'; x.fillRect(168, 346, 560, 34); small(x, '內容由 AI 產生，可能有誤', 450, '#C9BDF2', 36); },
  p2(x) { plate(x, '#E9EDE4', '#2E5A45'); small(x, '第二型態'); fit(x, 'Cost Down 型', 180, 900); x.fillStyle = '#B3271B'; x.fillText('Cost Down 型', W / 2, 260); small(x, '目標：省到連這張投影片都是舊的', 440, INK, 40); },
  cost(x, a, b) { plate(x, '#E9EDE4', '#2E5A45'); small(x, '成本檢討會議'); fit(x, a, 130, 900); x.fillStyle = '#B3271B'; x.fillText(a, W / 2, 260); small(x, b || '', 440, INK, 40); },
  off(x) { x.fillStyle = '#05070D'; x.fillRect(0, 0, W, HH); font(x, 34); x.fillStyle = '#2B3A46'; x.fillText('沒在看的螢幕，記得關', W / 2, HH / 2); },
  rtx(x) { const g = x.createLinearGradient(0, 0, W, HH); g.addColorStop(0, '#FFE9A6'); g.addColorStop(1, '#FF9A2E'); x.fillStyle = g; x.fillRect(0, 0, W, HH); font(x, 230); x.fillStyle = '#1B1430'; x.fillText('RTX ON', W / 2, HH / 2 + 8); },
  win(x) { plate(x, '#FFFDF6', '#2F9E8B'); small(x, '請購單　最終版'); font(x, 190); x.fillStyle = '#E2392A'; x.save(); x.translate(W / 2, 290); x.rotate(-.1); x.fillText('核准', 0, 0); x.lineWidth = 16; x.strokeStyle = '#E2392A'; x.strokeRect(-250, -120, 500, 240); x.restore(); },
  lose(x) { plate(x, '#1B1430', PURPLE); small(x, '會議結論'); font(x, 120); x.fillStyle = '#FFFDF6'; x.fillText('今天做完再走', W / 2, 270); small(x, '附議：全體（只有老闆舉手）', 440, '#C9BDF2', 38); },
};
export { pieArt };

/* ---------- 同事：五個人，各舉一張牌子 ---------- */
function crew(parent, mat, own) {
  const kit = [
    { x: 3.35, hair: '#5E3428', shirt: '#8CC4EA', sign: '加油', c: RED }, { x: 4.4, hair: '#26232B', shirt: '#F2D27A', sign: '+1', c: '#2F78D0' },
    { x: 5.4, hair: '#8D8F98', shirt: '#7CC7A0', sign: '準時下班', c: '#2F9E8B' }, { x: 6.45, hair: '#D9A441', shirt: '#F09A86', sign: '撐住', c: PURPLE }, { x: 7.4, hair: '#26232B', shirt: '#EEF1EE', sign: '先存檔', c: '#C98A00' },
  ];
  return kit.map((k, i) => {
    const g = new THREE.Group(), skin = ['#EDB088', '#F6CBA8', '#D0926A'][i % 3];
    const add = l => { const q = boxes(l), m = mesh(q, mat, false); own.push(q); return m; };
    g.add(add([[.2, .5, .24, -.13, .25, 0, '#263F63'], [.2, .5, .24, .13, .25, 0, '#263F63'], [.52, .6, .32, 0, .8, 0, k.shirt], [.08, .3, .02, 0, .9, .17, YEL], [.16, .12, .02, .12, .86, .17, '#fff'],
      [.62, .58, .54, 0, 1.42, 0, skin], [.66, .16, .58, 0, 1.72, 0, k.hair], [.66, .4, .14, 0, 1.52, -.24, k.hair], [.08, .34, .5, -.31, 1.56, -.02, k.hair], [.08, .34, .5, .31, 1.56, -.02, k.hair],
      [.09, .12, .02, -.14, 1.44, .275, '#1B1820'], [.09, .12, .02, .14, 1.44, .275, '#1B1820'], [.2, .1, .02, 0, 1.24, .275, '#8A2B2B'], ...(i % 2 ? [[.22, .18, .02, -.15, 1.44, .29, '#1B1820'], [.16, .12, .025, -.15, 1.44, .292, '#CFEFFF'], [.22, .18, .02, .15, 1.44, .29, '#1B1820'], [.16, .12, .025, .15, 1.44, .292, '#CFEFFF']] : [])]));
    const arms = new THREE.Group(); arms.position.y = 1.02; g.add(arms);
    arms.add(add([rb(.14, .62, .16, -.34, .24, .06, 0, 0, 12, k.shirt), rb(.14, .62, .16, .34, .24, .06, 0, 0, -12, k.shirt), [.16, .14, .18, -.42, .6, .06, skin], [.16, .14, .18, .42, .6, .06, skin], [.05, .3, .05, 0, .72, .06, '#8A6A44']]));
    const tex = canvasTex(256, 112, (x, w, h) => { x.fillStyle = INK; x.fillRect(0, 0, w, h); x.fillStyle = CREAM; x.fillRect(7, 7, w - 14, h - 14); fit(x, k.sign, 82, w - 36); x.fillStyle = k.c; x.fillText(k.sign, w / 2, h / 2 + 4); });
    const pg = new THREE.PlaneGeometry(1.06, .47), sm = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .45 })); own.push(pg);
    sm.position.set(0, 1.02, .1); arms.add(sm);
    g.position.set(k.x, .02, ZB - .72); parent.add(g);
    return { g, arms, sm, y: 0, v: 0, ph: i * 1.3 };
  });
}

/* ---------- 場地 ---------- */
export function buildStage() {
  const root = new THREE.Group(), own = [], mats = [];
  scene.add(root);
  const mat = blockMat({ wave: false, px: 16 }), glowM = blockMat({ wave: false, px: 16 }); mats.push(mat, glowM);
  // 不會動的東西先收集起來，最後合成兩個 mesh（有影子、沒影子），省 draw call
  const still = [], solid = [], fixed = (list, shadow = false) => { (shadow ? solid : still).push(...list); };
  const put = (list, m = mat, shadow = false, recv = true) => { const g = boxes(list), o = mesh(g, m); o.castShadow = shadow; o.receiveShadow = recv; own.push(g); root.add(o); return o; };
  const flat = (w, h, tex, x, y, z, o = {}) => { const g = new THREE.PlaneGeometry(w, h), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, fog: false, ...o })); own.push(g); m.position.set(x, y, z); root.add(m); return m; };

  // 地板：地毯＋中間的走道擂台
  const L = [];
  for (let x = -11; x < 11; x++) for (let z = -5; z < 10; z++) {
    const lane = Math.abs(x + .5) < 6.6 && z >= -2 && z < 2, k = (x + z) & 1;
    L.push([1, 0, 1, x + .5, 0, z + .5, lane ? k ? '#3E8C86' : '#37807B' : k ? '#2C4468' : '#273C5E']);
  }
  L.push([60, 0, 26, 0, -.01, 22.8, '#263B5E']);                       // 鏡頭這一側的地板，直式螢幕看得到
  for (const z of [-2, 2]) L.push([13.2, .02, .1, 0, .005, z, YEL]);
  for (const s of [-1, 1]) L.push([.1, .02, 4, s * 6.6, .005, 0, YEL]);
  fixed(L);

  // 後牆：矮牆、窗框、柱子
  const wall = [[20, .42, .3, 0, .21, ZB, '#3D6A9E'], [20, .08, .34, 0, .45, ZB, YEL], [20, .7, .3, 0, 5.85, ZB, NAVY], [20, 5, .3, 0, 8.7, ZB, '#141D33']];
  for (let i = -7; i <= 1; i++) wall.push([.13, 5.1, .2, i * 1.45, 3, ZB, '#4F8FA6']);
  for (const y of [1.75, 4.6]) wall.push([13.2, .1, .16, -3.9, y, ZB, '#4F8FA6']);
  for (const x of [2.85, 7.95, -9.9]) wall.push([.34, 5.7, .4, x, 2.9, ZB, '#4F8FA6']);
  for (const s of [-1, 1]) wall.push([.3, 11, 15, s * 10.6, 5.5, 2.6, NAVY], [.34, 1.5, 15, s * 10.55, .75, 2.6, '#3D6A9E'], [.36, .1, 15, s * 10.54, 1.55, 2.6, YEL]);
  // 右端的門
  wall.push([1.5, 2.9, .2, 9.1, 1.45, ZB, '#8A6A44'], [.12, .3, .3, 8.55, 1.4, ZB + .1, YEL], [1.9, .3, .3, 9.1, 3.05, ZB, '#4F8FA6'], [1.7, 2.6, .28, 9.2, 4.5, ZB, NAVY]);
  fixed(wall);

  // 夜景兩層
  const farT = skyline(512, 160, 0), nearT = skyline(512, 120, 1);
  const cityFar = flat(46, 14.4, farT, -3, 5, -24), cityNear = flat(36, 8.4, nearT, -4, 2.4, -14, { transparent: true });

  // 長桌推到後面：咖啡、筆電、請購單堆
  fixed([[4.5, .12, 1.05, .1, .92, -3.35, '#B98A54'], [4.6, .06, 1.12, .1, .84, -3.35, '#8A6A44'], [.14, .84, .8, -1.9, .42, -3.35, '#33353E'], [.14, .84, .8, 2.1, .42, -3.35, '#33353E'],
    [.62, .04, .42, -.9, 1.0, -3.2, '#BFC6CC'], [.62, .4, .04, -.9, 1.2, -3.42, '#33353E'], [.54, .32, .02, -.9, 1.2, -3.39, '#8FE8FF', .5],
    ...Array.from({ length: 9 }, (_, i) => [.5, .05, .36, 1.25 + rnd(i) * .06, 1.0 + i * .052, -3.2 + rnd(i + 5) * .05, i % 3 ? '#FFFDF6' : '#F2E3B8']), [.3, .05, .2, 1.27, 1.48, -3.2, RED],
    [.36, .1, .36, .2, 1.03, -3.25, '#2B2D36'], [.1, .06, .1, .2, 1.1, -3.25, RED, .5]], true);
  const cup = new THREE.InstancedMesh(G.cup, mat, 3); cup.receiveShadow = true; root.add(cup);
  for (const [x, c] of [[-1.35, 0], [.75, 1], [1.85, 2]]) cup.setMatrixAt(c, new THREE.Matrix4().compose(new THREE.Vector3(x, 1.12, -3.1 - c * .06), new THREE.Quaternion(), new THREE.Vector3(.6, .6, .6)));
  // 堆疊的會議椅
  const chairs = [];
  for (const [x, n] of [[-3.1, 2], [3.05, 1]]) for (let i = 0; i < n; i++) chairs.push([.62, .1, .6, x, .55 + i * .3, -3.55, '#2F9E8B'], [.62, .62, .1, x, .98 + i * .3, -3.86, '#278A7B'], ...(i ? [] : [[.06, .54, .06, x - .26, .27, -3.3, '#33353E'], [.06, .54, .06, x + .26, .27, -3.3, '#33353E'], [.06, .54, .06, x - .26, .27, -3.8, '#33353E'], [.06, .54, .06, x + .26, .27, -3.8, '#33353E']]));
  fixed(chairs, true);
  if (G.plant) { const m = new THREE.InstancedMesh(G.plant, mat, 2); [[-8.6, -3.7], [8.0, -3.8]].forEach(([x, z], i) => m.setMatrixAt(i, new THREE.Matrix4().makeScale(1.2, 1.2, 1.2).setPosition(x, 0, z))); m.receiveShadow = true; root.add(m); }

  // 白板
  fixed([[3.3, 1.95, .1, -5.6, 2.15, -3.75, '#C9D0D4'], [3.4, .1, .24, -5.6, 1.14, -3.68, '#8D959B'], [.1, 2.4, .1, -7.1, 1.2, -3.85, '#8D959B'], [.1, 2.4, .1, -4.1, 1.2, -3.85, '#8D959B'], [.1, .08, .9, -7.1, .08, -3.7, '#33353E'], [.1, .08, .9, -4.1, .08, -3.7, '#33353E'], [.24, .06, .06, -5.2, 1.21, -3.62, PURPLE], [.24, .06, .06, -5.7, 1.21, -3.62, RED]], true);
  const boardT = canvasTex(640, 370, (x, w, h) => {
    x.fillStyle = '#FBFCFA'; x.fillRect(0, 0, w, h); font(x, 132); x.fillStyle = '#1B1430'; x.fillText('共體時艱', w / 2, 116);
    x.strokeStyle = RED; x.lineWidth = 9; x.beginPath(); x.moveTo(60, 192); x.quadraticCurveTo(w / 2, 216, w - 60, 186); x.stroke();
    x.strokeStyle = '#2F78D0'; x.lineWidth = 7; x.beginPath(); x.moveTo(50, 330); x.lineTo(140, 300); x.lineTo(210, 318); x.lineTo(300, 236); x.stroke();
    font(x, 30); x.fillStyle = '#2F78D0'; x.fillText('加班時數', 176, 256); x.textAlign = 'left'; x.fillStyle = '#1B1430'; x.fillText('一、大家忍一下', 340, 252); x.fillText('二、再忍一下', 340, 294); x.fillText('三、見第一點', 340, 336); x.textAlign = 'center';
  });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(3.12, 1.8), new THREE.MeshLambertMaterial({ map: boardT, emissive: '#ffffff', emissiveMap: boardT, emissiveIntensity: .18 }));
  board.position.set(-5.6, 2.16, -3.69); own.push(board.geometry); root.add(board);

  // 投影幕
  fixed([[5.7, .26, .34, 0, 5.0, -4.05, '#D5DADD'], [5.5, .1, .16, 0, 1.86, -4.05, '#8D959B'], [.05, .9, .05, -2.5, 5.5, -4.05, '#8D959B'], [.05, .9, .05, 2.5, 5.5, -4.05, '#8D959B'], [5.44, 3.06, .06, 0, 3.42, -4.12, '#1B1820']]);
  const screenT = canvasTex(W, HH, SLIDES.open), screen = flat(5.3, 2.9, screenT, 0, 3.44, -4.06, { toneMapped: false });
  let slide = ['open'];
  const show = (...a) => { slide = a; screenT.repaint(x => SLIDES[a[0]](x, a[1], a[2])); };
  document.fonts?.load?.('900 60px "Noto Sans TC"', '今天還沒過完你不懂怎麼用願景型').then(f => { if (f.length) show(...slide); }).catch(() => { });

  // 玻璃牆與走廊
  put([[5.0, .02, 3, 5.4, -.01, ZB - 1.6, '#C9B48E'], [5.0, 5.6, .1, 5.4, 2.8, ZB - 2.9, '#D8B98A', .4], [5.0, .5, .12, 5.4, .3, ZB - 2.84, '#8A6A44'], [4.4, .1, .4, 5.4, 4.7, ZB - 1.4, '#FFF3D0', 1.2], [1.1, 1.5, .06, 4.4, 2.6, ZB - 2.82, '#2F9E8B'], [.9, .5, .07, 4.4, 2.9, ZB - 2.81, CREAM], [1.0, .9, .06, 6.6, 3.0, ZB - 2.82, YEL]], glowM);
  fixed([[.1, 5.1, .16, 4.5, 3, ZB, '#4F8FA6'], [.1, 5.1, .16, 6.2, 3, ZB, '#4F8FA6'], [5.0, .1, .16, 5.4, 4.6, ZB, '#4F8FA6']]);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 4.2), new THREE.MeshBasicMaterial({ color: '#BDEBFF', transparent: true, opacity: .1, depthWrite: false })); own.push(glass.geometry);
  glass.position.set(5.4, 2.6, ZB + .1); root.add(glass);
  const people = crew(root, glowM, own);

  // 緊急出口燈（關燈時還亮著）
  fixed([[1.24, .5, .16, -3.45, 4.62, -2.6, '#0E3B26'], [.04, 1.2, .04, -3.9, 5.4, -2.6, '#8D959B'], [.04, 1.2, .04, -3.0, 5.4, -2.6, '#8D959B']]);
  const exitT = canvasTex(256, 96, (x, w, h) => { x.fillStyle = '#18A35C'; x.fillRect(0, 0, w, h); font(x, 50); x.fillStyle = '#fff'; x.fillText('緊急出口', w / 2, h / 2 + 3); });
  const exit = flat(1.14, .42, exitT, -3.45, 4.62, -2.51, { toneMapped: false });

  // 吊燈與燈光柱
  fixed([-6.6, -2.4, 2.4, 6.6].flatMap(x => [[.05, 1.3, .05, x, 5.7, -2.3, '#33353E'], [.5, .12, .5, x, 5.05, -2.3, '#263F63'], [.86, .2, .86, x, 4.91, -2.3, '#33527F']]));
  const bulbG = boxes([[.66, .08, .66, 0, -.16, 0, '#FFF2C4']]), coneG = new THREE.CylinderGeometry(.3, 1.5, 4.6, 4, 1, true).rotateY(Math.PI / 4);
  own.push(bulbG, coneG);
  const coneTex = canvasTex(8, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,240,200,.55)'); g.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }); own.push(coneTex);
  const lamps = [-6.6, -2.4, 2.4, 6.6].map(x => {
    const bm = new THREE.MeshBasicMaterial({ color: '#FFF2C4', fog: false }), b = new THREE.Mesh(bulbG, bm), cm = new THREE.MeshBasicMaterial({ map: coneTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: .3, fog: false }), c = new THREE.Mesh(coneG, cm);
    for (const m of [b, c]) m.position.set(x, 4.95, -2.3);
    c.position.y = 2.5; root.add(b, c); mats.push(bm, cm);
    return { bm, cm, on: 1, k: 1 };
  });

  put(still); put(solid, mat, true);

  // 燈光：沿用引擎的三盞燈，自己再加兩盞點光（特效、出口燈）
  const hemi = scene.children.find(o => o.isHemisphereLight), dirs = scene.children.filter(o => o.isDirectionalLight), [sun, fill] = dirs;
  const base = { hemi: hemi.intensity, sun: sun.intensity, fill: fill.intensity };
  const fx = new THREE.PointLight('#FFBE2E', 0, 9, 1.6), green = new THREE.PointLight('#3CFF9A', 2, 9, 1.4);
  green.position.set(-3.4, 4.1, -1.6); root.add(fx, green);
  let dim = 1, dimTo = 1, dimV = 8, spin = 0, flash = 0;

  const SF = '#5C6470', chair = new THREE.Group(); root.add(chair); chair.visible = false; chair.scale.setScalar(.96);
  { // 一直不肯換的破椅子：四個輪子少一個、膠帶、海綿跑出來
    const seat = put([[.95, .18, .9, 0, .92, 0, SF], [.34, .06, .3, .2, 1.03, .1, '#E8C36A'], [.98, .08, .2, 0, .96, .25, '#B9BEC6'], [.12, .5, .12, 0, .62, 0, '#33353E'], [1.0, .1, .14, 0, .34, 0, '#33353E'], [.14, .1, 1.0, 0, .34, 0, '#33353E'], ...[[-.46, 0], [.46, 0], [0, .46]].map(([x, z]) => [.14, .2, .14, x, .16, z, '#1B1820']), [.3, .1, .22, 0, .05, -.44, '#C69A5C'], [.3, .1, .22, .02, .15, -.44, '#7FA7C9'], [.28, .08, .2, 0, .24, -.44, '#D9C79A']], mat, true);
    const backr = put([[.95, 1.1, .16, 0, .6, 0, SF], [1.0, .12, .2, 0, .85, 0, '#B9BEC6'], rb(1.05, .12, .2, 0, .5, 0, 0, 0, 24, '#B9BEC6'), [.3, .24, .06, -.22, .3, -.09, '#E8C36A'], [.1, .5, .1, 0, -.05, .06, '#33353E']], mat, true);
    backr.position.set(0, 1.0, .44); chair.add(seat, backr); chair.userData = { seat, backr };
  }

  const api = {
    root, screen, show, people, chair, fx, lamps,
    get slide() { return slide[0]; },
    light(k, v = 8) { dimTo = k; dimV = v; },
    get dim() { return dim; },
    relight() { base.hemi = hemi.intensity; base.sun = sun.intensity; base.fill = fill.intensity; }, // 換完環境光之後呼叫
    flash(v, c = '#FFE9A6', x = 0, y = 1.6, z = 1.4) { flash = Math.max(flash, v); fx.color.set(c); fx.position.set(x, y, z); },
    glow(v, c, x, y, z) { fx.color.set(c); fx.position.set(x, y, z); fx.intensity = v; },
    cheer(v) { for (const p of people) if (p.y <= 0) p.v = v * (.8 + rnd(p.ph + v) * .5); },
    lamp(i, on) { lamps[i].on = on; },
    update(dt, t, mood) {
      dim = damp(dim, dimTo, dimV, dt);
      hemi.intensity = base.hemi * lerp(.08, 1, dim); sun.intensity = base.sun * dim; fill.intensity = base.fill * lerp(.22, 1, dim);
      mat.color.setScalar(lerp(.35, 1, dim)); glowM.color.setScalar(lerp(.16, 1, dim));
      const c = lerp(.42, 1, dim); cityFar.material.color.setScalar(c); cityNear.material.color.setScalar(c); screen.material.color.setScalar(lerp(.05, 1, dim));
      green.intensity = lerp(6, 2, dim);
      for (const l of lamps) { l.k = damp(l.k, l.on * (dim > .5 ? 1 : 0), 14, dt); l.bm.color.setRGB(lerp(.07, 1, l.k), lerp(.08, .93, l.k), lerp(.12, .72, l.k)); l.cm.opacity = .32 * l.k; }
      if (flash > 0) { fx.intensity = flash * 26; flash = Math.max(0, flash - dt * 5); if (!flash) fx.intensity = 0; }
      spin += dt;
      for (const p of people) { // 同事：平常小跳，挨打時縮起來，打中時一起跳
        p.v -= 16 * dt; p.y += p.v * dt; if (p.y <= 0) { p.y = 0; p.v = 0; }
        const s = Math.sin(t * 6 + p.ph);
        p.g.position.y = .02 + p.y + Math.max(0, s) * .05 * mood; p.g.scale.y = 1 - (p.y <= 0 ? .03 * Math.max(0, -s) : 0) - (mood < .3 ? .06 : 0);
        p.arms.rotation.z = Math.sin(t * 5 + p.ph) * .1 * mood; p.arms.position.y = 1.02 - (mood < .3 ? .22 : 0);
      }
    },
    dispose() {
      scene.remove(root); hemi.intensity = base.hemi; sun.intensity = base.sun; fill.intensity = base.fill;
      own.forEach(g => g.dispose()); mats.forEach(m => m.dispose());
      root.traverse(o => { if (o.isMesh && !mats.includes(o.material)) { o.material.map?.dispose(); o.material.dispose(); } });
      fx.dispose(); green.dispose();
    },
  };
  return api;
}
