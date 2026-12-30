// 格鬥關特效：方塊碎片、三角面碎片、打擊星芒、衝擊環、揮擊弧光、光柱，以及飛行道具模型（大餅、退回章、舊設備）。
// 全部先建好放進池子，戰鬥中不配置新物件。
import { THREE, MBfix, boxes, mesh, clamp } from './engine.js';
import { canvasTex, font, fit } from './fight_boss.js';
import { pieArt } from './fight_stage.js';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export function buildFx(parent) {
  const root = new THREE.Group(); parent.add(root);
  const own = [], M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SV = new THREE.Vector3(), C = new THREE.Color();
  const basic = o => { const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, ...o }); own.push(m); return m; };

  /* ---------- 碎片：方塊與三角面 ---------- */
  function pool(geo, mat, n) {
    const im = new THREE.InstancedMesh(geo, mat, n), P = [];
    im.frustumCulled = false; root.add(im); own.push(geo, mat);
    for (let i = 0; i < n; i++) { P.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, l: 0, L: 1, g: 0, r: 0, w: 0 }); im.setMatrixAt(i, ZERO); im.setColorAt(i, C.set('#fff')); }
    let at = 0, live = 0;
    return {
      // dx,dy：主要方向；v：速度；sp：散開程度
      emit(x, y, z, colors, n0, { dx = 0, dy = 1, v = 5, sp = 1, s = .1, l = .6, g = 14, dz = 0 } = {}) {
        for (let i = 0; i < n0; i++) {
          const p = P[at], k = v * (.35 + Math.random() * .9);
          p.x = x; p.y = y; p.z = z;
          p.vx = (dx + (Math.random() - .5) * 2 * sp) * k; p.vy = (dy + (Math.random() - .5) * 2 * sp) * k; p.vz = (dz + (Math.random() - .5) * 1.4 * sp) * k;
          p.s = s * (.5 + Math.random()); p.l = p.L = l * (.6 + Math.random() * .8); p.g = g; p.r = Math.random() * 6; p.w = (Math.random() - .5) * 18;
          im.setColorAt(at, C.set(colors[Math.random() * colors.length | 0]));
          at = (at + 1) % n; live = 1;
        }
        im.instanceColor.needsUpdate = true;
      },
      update(dt) {
        if (!live) return;
        live = 0;
        for (let i = 0; i < n; i++) {
          const p = P[i];
          if (p.l <= 0) continue;
          p.l -= dt;
          if (p.l <= 0) { im.setMatrixAt(i, ZERO); live = 1; continue; }
          live = 1;
          p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          if (p.y < .05) { p.y = .05; p.vy *= -.38; p.vx *= .65; p.vz *= .65; p.w *= .6; }
          p.r += p.w * dt;
          im.setMatrixAt(i, M4.compose(V.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.r, p.r * .7, p.r * .4)), SV.setScalar(p.s * Math.min(1, p.l / p.L * 2.5))));
        }
        im.instanceMatrix.needsUpdate = true;
      },
    };
  }
  const cubes = pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: .06 }), 240);
  const triG = new THREE.BufferGeometry(); triG.setAttribute('position', new THREE.Float32BufferAttribute([-.6, -.4, 0, .6, -.4, 0, 0, .7, 0], 3));
  const tris = pool(triG, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }), 160);

  /* ---------- 平面特效 ---------- */
  const planeG = new THREE.PlaneGeometry(1, 1); own.push(planeG);
  const starTex = canvasTex(128, 128, (x, w) => { // 像素風的打擊星芒
    x.translate(w / 2, w / 2);
    for (const [r, c] of [[62, '#FFBE2E'], [50, '#FFF3C8'], [34, '#ffffff']]) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, q = i % 2 ? r * .36 : r * (i % 4 ? .72 : 1); x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.fill(); }
    x.setTransform(1, 0, 0, 1, 0, 0);
  });
  const ringTex = canvasTex(128, 128, (x, w) => { x.strokeStyle = '#fff'; x.lineWidth = 11; x.beginPath(); x.arc(w / 2, w / 2, 52, 0, 7); x.stroke(); x.lineWidth = 3; x.beginPath(); x.arc(w / 2, w / 2, 40, 0, 7); x.stroke(); });
  own.push(starTex, ringTex);
  const mk = (n, tex, geo = planeG, o = {}) => Array.from({ length: n }, () => { const m = new THREE.Mesh(geo, basic({ map: tex, toneMapped: false, ...o })); m.visible = false; m.renderOrder = 6; root.add(m); m.userData = { t: 1, d: 1, a: 1, b: 1, sy: 1 }; return m; });
  const stars = mk(5, starTex, planeG, { depthTest: false }), rings = mk(6, ringTex, planeG);
  let si = 0, ri = 0, wi = 0;

  // 揮擊弧光：一段漸層的扇環
  const arcG = (() => {
    const pos = [], uv = [], idx = [], n = 16;
    for (let i = 0; i <= n; i++) { const k = i / n, a = k * 2.5, w = .12 + .38 * Math.sin(k * Math.PI) ** .7; for (const r of [1 - w, 1]) { pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); uv.push(k, r === 1 ? 1 : 0); } if (i) { const b = i * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); own.push(g); return g;
  })();
  const arcTex = canvasTex(64, 16, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.75, 'rgba(255,255,255,.85)'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.fillRect(0, 0, w, h); }); own.push(arcTex);
  const arcs = mk(5, arcTex, arcG);

  // 電源線：貼地的長鞭，掃腿時甩出來
  const cord = new THREE.Group(); root.add(cord); cord.visible = false;
  const cordSeg = boxes([[.34, .09, .09, .15, 0, 0, '#2C2E36']]), cordTip = boxes([[.3, .22, .24, .15, 0, 0, '#E2392A'], [.16, .05, .05, .38, 0, .07, '#E8EEF2'], [.16, .05, .05, .38, 0, -.07, '#E8EEF2']]); own.push(cordSeg, cordTip);
  const segs = Array.from({ length: 9 }, (_, i) => { const m = mesh(i === 8 ? cordTip : cordSeg, MBfix); m.receiveShadow = false; cord.add(m); return m; });

  // RTX 光柱與背光
  const rayTex = canvasTex(256, 256, (x, w) => { x.translate(w / 2, w / 2); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, b = a + .12 + (i % 3) * .07, g = x.createRadialGradient(0, 0, 8, 0, 0, 128); g.addColorStop(0, 'rgba(255,240,190,.95)'); g.addColorStop(1, 'rgba(255,190,60,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 128, a, b); x.fill(); } x.setTransform(1, 0, 0, 1, 0, 0); }); own.push(rayTex);
  const rays = new THREE.Mesh(planeG, basic({ map: rayTex, blending: THREE.AdditiveBlending, toneMapped: false })); rays.visible = false; rays.renderOrder = 2; root.add(rays);

  /* ---------- 地面記號 ---------- */
  const warnTex = canvasTex(256, 256, (x, w) => { x.strokeStyle = '#FF2A1A'; x.lineWidth = 18; x.beginPath(); x.arc(w / 2, w / 2, 112, 0, 7); x.stroke(); x.fillStyle = 'rgba(255,42,26,.28)'; x.fill(); x.lineWidth = 10; x.setLineDash([26, 18]); x.beginPath(); x.arc(w / 2, w / 2, 84, 0, 7); x.stroke(); x.setLineDash([]); font(x, 74); x.fillStyle = '#FF2A1A'; x.fillText('退回', w / 2, w / 2 + 4); });
  const inkTex = canvasTex(256, 256, (x, w) => { x.strokeStyle = x.fillStyle = '#C0281B'; x.lineWidth = 16; x.strokeRect(22, 62, w - 44, 132); x.lineWidth = 5; x.strokeRect(40, 80, w - 80, 96); font(x, 84); x.fillText('退回', w / 2, w / 2 + 4); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 70; i++) x.fillRect(Math.random() * w, Math.random() * w, 5, 4); x.globalCompositeOperation = 'source-over'; });
  const crackTex = canvasTex(256, 256, (x, w) => { x.translate(w / 2, w / 2); x.strokeStyle = '#0E1E2A'; for (let i = 0; i < 9; i++) { x.lineWidth = 9; x.beginPath(); x.moveTo(0, 0); let a = i / 9 * 6.283, r = 0; for (let k = 0; k < 4; k++) { r += 18 + Math.random() * 14; a += (Math.random() - .5) * .6; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); x.lineWidth *= .7; } x.stroke(); } x.setTransform(1, 0, 0, 1, 0, 0); });
  own.push(warnTex, inkTex, crackTex);
  const ground = (n, tex) => Array.from({ length: n }, () => { const m = new THREE.Mesh(planeG, basic({ map: tex, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 1; root.add(m); m.userData = { t: 0 }; return m; });
  const warns = ground(1, warnTex), inks = ground(3, inkTex), cracks = ground(2, crackTex);
  let ii = 0, ci = 0;

  /* ---------- 飛行道具 ---------- */
  // 大餅：八片扇形的方塊餅，外殼酥皮，裡面真的是空的
  const pieLabels = [];
  function makePie() {
    const g = new THREE.Group(), spinner = new THREE.Group(), L = [], n = 14; g.add(spinner);
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a)); L.push([.17, .47, .36, Math.cos(a) * .95, Math.sin(a) * .95, 0, q.x, q.y, q.z, q.w, i % 2 ? '#C9863C' : '#DDA050']); }
    const rim = mesh(boxes(L), MBfix); own.push(rim.geometry); spinner.add(rim);
    const tex = canvasTex(256, 256, () => { }); own.push(tex);
    const disc = new THREE.CircleGeometry(.92, 20); own.push(disc);
    for (const s of [1, -1]) { const m = new THREE.Mesh(disc, basic({ map: tex, transparent: false, depthWrite: true, toneMapped: false, side: THREE.FrontSide })); m.position.z = s * .12; if (s < 0) m.rotation.y = Math.PI; spinner.add(m); }
    g.visible = false; root.add(g); pieLabels.push(tex);
    return { g, spinner, tex, alive: false, x: 0, y: 0, vx: 0, kind: '', t: 0, r: .62, broken: false, label(...t) { tex.repaint((x, w) => pieArt(x, w / 2, w / 2, w / 2 - 4, t)); } };
  }
  const pies = [makePie(), makePie()];
  // 畫餅中：扇形一片一片長出來
  const drawTex = canvasTex(256, 256, () => { }); own.push(drawTex);
  const drawing = new THREE.Mesh(planeG, basic({ map: drawTex, toneMapped: false })); drawing.visible = false; root.add(drawing);
  let drawn = -1;
  // 破掉的餅皮
  const shardG = boxes([[.5, .34, .3, 0, 0, 0, '#DDA050'], [.44, .28, .32, 0, 0, 0, '#FFE2A0']]); own.push(shardG);
  const shards = Array.from({ length: 6 }, () => { const m = mesh(shardG, MBfix, false); m.visible = false; root.add(m); m.userData = { vx: 0, vy: 0, w: 0, t: 0 }; return m; });

  // 巨大退回章
  const stamp = new THREE.Group(); stamp.visible = false; root.add(stamp);
  { const m = mesh(boxes([[2.1, .5, 1.5, 0, .25, 0, '#C0281B'], [2.2, .14, 1.6, 0, .56, 0, '#8A1C12'], [1.7, .3, 1.2, 0, .78, 0, '#A64B2C'], [.6, 1.5, .6, 0, 1.6, 0, '#8A3A22'], [.86, .5, .86, 0, 2.5, 0, '#A64B2C'], [.7, .2, .7, 0, 2.82, 0, '#C46A3E']]), MBfix); own.push(m.geometry); stamp.add(m);
    const t = canvasTex(256, 64, (x, w, h) => { x.fillStyle = '#C0281B'; x.fillRect(0, 0, w, h); font(x, 50); x.fillStyle = '#FFE9D8'; x.fillText('退　回', w / 2, h / 2 + 3); }), p = new THREE.Mesh(planeG, basic({ map: t, transparent: false, depthWrite: true })); own.push(t); p.scale.set(1.9, .42, 1); p.position.set(0, .26, .76); stamp.add(p); }

  // 舊設備三件：映像管螢幕、滾輪滑鼠、點陣印表機
  const junkG = [
    boxes([[.9, .76, .5, 0, 0, .1, '#D8CFB4'], [.7, .6, .4, 0, 0, -.3, '#C4B996'], [.68, .52, .04, 0, .03, .36, '#1E3A34'], [.4, .06, .05, -.08, .12, .365, '#7CF29A', .8], [.5, .06, .05, -.03, 0, .365, '#7CF29A', .8], [.08, .06, .05, .34, -.31, .36, '#E2392A', .6], [.5, .1, .4, 0, -.43, .05, '#C4B996']]),
    boxes([[.52, .28, .74, 0, 0, 0, '#D8CFB4'], [.22, .1, .3, -.14, .16, -.2, '#EDE6D2'], [.22, .1, .3, .14, .16, -.2, '#EDE6D2'], [.09, .16, .2, 0, .18, -.2, '#8E8A7C'], [.3, .16, .3, 0, -.14, .1, '#7F8892'], [.05, .05, .7, 0, .05, -.66, '#33353E']]),
    boxes([[1.05, .4, .6, 0, 0, 0, '#D8CFB4'], [.95, .1, .4, 0, .24, -.04, '#8E8A7C'], [.8, .04, .5, 0, .34, -.3, '#FFFDF6'], [.8, .5, .04, 0, .06, .34, '#FFFDF6'], [.05, .5, .05, -.36, .06, .35, '#C9D8E6'], [.05, .5, .05, .36, .06, .35, '#C9D8E6'], [.2, .06, .04, .34, .1, .31, '#2F9E8B', .6]]),
  ];
  own.push(...junkG);
  const junk = junkG.map(q => { const m = mesh(q, MBfix); m.receiveShadow = false; m.visible = false; root.add(m); return { m, alive: false, t: 0, d: 1, x0: 0, x1: 0, y0: 0, caught: 0 }; });
  const spot = ground(1, ringTex)[0]; spot.material.color.set('#FFBE2E');

  // 飛走的西裝外套
  const jacket = mesh(boxes([[1.5, 1.2, .5, 0, 0, 0, '#46507A'], [.44, 1.0, .42, .92, -.05, 0, '#46507A'], [.44, 1.0, .42, -.92, -.05, 0, '#46507A'], [.5, .9, .06, 0, .1, -.27, '#F4F1EA'], [.2, .7, .08, -.3, .15, -.29, '#333B5C'], [.2, .7, .08, .3, .15, -.29, '#333B5C'], [.1, .1, .06, -.3, -.3, -.29, '#F4B93A']]), MBfix); own.push(jacket.geometry); jacket.visible = false; root.add(jacket);
  // 請購單（結局跪在它前面）
  const formTex = canvasTex(512, 360, () => { }); own.push(formTex);
  const paintForm = ok => formTex.repaint((x, w, h) => {
    x.fillStyle = '#FFFDF6'; x.fillRect(0, 0, w, h); x.strokeStyle = '#10231F'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20); font(x, 54); x.fillStyle = '#10231F'; x.fillText('請　購　單', w / 2, 56);
    x.lineWidth = 3; for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo(30, 98 + i * 40); x.lineTo(w - 30, 98 + i * 40); x.stroke(); }
    font(x, 28); x.textAlign = 'left'; ['新螢幕', '椅子　12 張', '咖啡機　一台', 'Ansys', '機械手臂', 'Adobe'].forEach((t, i) => x.fillText(t, 44, 119 + i * 40)); // 跟核准清單同六項 x.textAlign = 'center';
    if (ok) { x.save(); x.translate(370, 210); x.rotate(-.18); x.strokeStyle = x.fillStyle = '#E2392A'; x.lineWidth = 12; x.strokeRect(-104, -58, 208, 116); font(x, 88); x.fillText('核准', 0, 5); x.restore(); }
  });
  const form = new THREE.Mesh(planeG, basic({ map: formTex, polygonOffset: true, polygonOffsetFactor: -3, toneMapped: true, color: '#E8ECF4' })); form.rotation.x = -Math.PI / 2; form.scale.set(1.7, 1.2, 1); form.visible = false; root.add(form);

  const hideAll = () => { for (const m of [...stars, ...rings, ...arcs, ...warns, ...inks, ...cracks, ...shards, drawing, stamp, cord, rays, spot, jacket, form]) m.visible = false; for (const p of pies) { p.alive = false; p.g.visible = false; } for (const j of junk) { j.alive = false; j.m.visible = false; } };

  return {
    root, cubes, tris, pies, drawing, stamp, junk, warn: warns[0], cord, rays, spot, jacket, form, paintForm, hideAll,
    star(x, y, z, s, d = .16) { const m = stars[si = (si + 1) % stars.length]; m.visible = true; m.position.set(x, y, z); m.rotation.z = Math.random() * 3; Object.assign(m.userData, { t: 0, d, a: s * .5, b: s * 1.25 }); },
    // flat：貼地的衝擊波；否則面向鏡頭
    ring(x, y, z, s, d = .35, color = '#ffffff', flat = false) { const m = rings[ri = (ri + 1) % rings.length]; m.visible = true; m.position.set(x, y, z); m.rotation.x = flat ? -Math.PI / 2 : 0; m.material.color.set(color); const u = m.userData; u.t = 0; u.d = d; u.a = s * .2; u.b = s; },
    // a0：起始角，dir：左右，sy：壓扁
    arc(x, y, z, r, a0, dir, color, { d = .2, sy = 1, rx = 0 } = {}) { const m = arcs[wi = (wi + 1) % arcs.length]; m.visible = true; m.position.set(x, y, z); m.rotation.set(rx, 0, 0); m.material.color.set(color); const u = m.userData; u.t = 0; u.d = d; u.a = r; u.dir = dir; u.a0 = a0; u.sy = sy; },
    ink(x, z = 0) { const m = inks[ii = (ii + 1) % inks.length]; m.visible = true; m.position.set(x, .02, z); m.scale.setScalar(2.3); m.rotation.z = (Math.random() - .5) * .5; m.userData.t = 7; m.material.opacity = 1; },
    crack(x, s = 2.4) { const m = cracks[ci = (ci + 1) % cracks.length]; m.visible = true; m.position.set(x, .018, 0); m.scale.setScalar(s); m.rotation.z = Math.random() * 6; m.userData.t = 3.5; m.material.opacity = .8; },
    draw(k, label) { // 0..1：畫到第幾片
      const n = Math.ceil(k * 4); if (n === drawn) return; drawn = n;
      const cols = ['#FFBE2E', '#E05AA0', '#2F9E8B', '#3E6FD0'], cut = [0, .42, .7, .88, 1];
      drawTex.repaint((x, w) => { const c = w / 2, r = c - 8; for (let i = 0; i < n; i++) { x.fillStyle = cols[i]; x.beginPath(); x.moveTo(c, c); x.arc(c, c, r, cut[i] * 6.283 - 1.57, cut[i + 1] * 6.283 - 1.57); x.fill(); x.lineWidth = 6; x.strokeStyle = '#1B1430'; x.stroke(); } x.setLineDash([12, 10]); x.lineWidth = 7; x.strokeStyle = '#ffffff'; x.beginPath(); x.arc(c, c, r, 0, 7); x.stroke(); x.setLineDash([]); if (n >= 4) { x.fillStyle = '#1B1430'; fit(x, label, 40, w * .8); x.fillText(label, c, c); } });
    },
    shatter(x, y, dir) { shards.forEach((m, i) => { m.visible = true; m.position.set(x + (i % 3 - 1) * .4, y + (i / 3 | 0) * .5 - .2, .1); const u = m.userData; u.vx = dir * (1.5 + Math.random() * 4) + (Math.random() - .5) * 3; u.vy = 3 + Math.random() * 4; u.w = (Math.random() - .5) * 14; u.t = 1.1; }); },
    // 電源線：k 0..1 掃過去的進度，從 (x,y) 往 dir 方向伸 len 公尺
    cordAt(x, dir, k, len) {
      cord.visible = k < 1; const reach = len * Math.sin(Math.min(1, k * 1.5) * Math.PI / 2);
      for (let i = 0; i < segs.length; i++) { const q = i / (segs.length - 1), m = segs[i], px = q * reach; m.position.set(x + dir * px, .16 + (1 - q) * .32 + Math.sin(q * 7 + k * 9) * .07, .45 - k * .9 * q + Math.sin(q * 5) * .12); m.rotation.y = dir < 0 ? Math.PI : 0; m.rotation.z = Math.cos(q * 7 + k * 9) * .2; m.scale.x = Math.max(.3, reach / 2.5); }
    },
    update(dt) {
      cubes.update(dt); tris.update(dt);
      for (const m of stars) if (m.visible) { const u = m.userData; u.t += dt / u.d; if (u.t >= 1) { m.visible = false; continue; } const k = 1 - (1 - u.t) ** 3; m.scale.setScalar(u.a + (u.b - u.a) * k); m.material.opacity = u.t < .5 ? 1 : 2 - u.t * 2; }
      for (const m of rings) if (m.visible) { const u = m.userData; u.t += dt / u.d; if (u.t >= 1) { m.visible = false; continue; } const k = 1 - (1 - u.t) ** 3; m.scale.setScalar(u.a + (u.b - u.a) * k); m.material.opacity = 1 - u.t * u.t; }
      for (const m of arcs) if (m.visible) { const u = m.userData; u.t += dt / u.d; if (u.t >= 1) { m.visible = false; continue; } const k = 1 - (1 - Math.min(1, u.t * 1.6)) ** 3; m.rotation.z = u.dir > 0 ? u.a0 + k * 1.1 - 1.1 : Math.PI - u.a0 - k * 1.1 + 1.1; m.scale.set(u.a, u.dir > 0 ? u.a * u.sy : -u.a * u.sy, 1); m.material.opacity = .9 * (1 - u.t * u.t); }
      for (const m of inks) if (m.visible) { m.userData.t -= dt; m.material.opacity = clamp(m.userData.t, 0, 1); if (m.userData.t <= 0) m.visible = false; }
      for (const m of cracks) if (m.visible) { m.userData.t -= dt; m.material.opacity = clamp(m.userData.t, 0, .8); if (m.userData.t <= 0) m.visible = false; }
      for (const m of shards) if (m.visible) { const u = m.userData; u.t -= dt; u.vy -= 16 * dt; m.position.x += u.vx * dt; m.position.y = Math.max(.15, m.position.y + u.vy * dt); if (m.position.y <= .15) { u.vy *= -.3; u.vx *= .8; } m.rotation.z += u.w * dt; m.rotation.x += u.w * .5 * dt; m.scale.setScalar(Math.min(1, u.t * 3)); if (u.t <= 0) m.visible = false; }
      if (rays.visible) rays.rotation.z += dt * .7;
    },
    dispose() { root.removeFromParent(); own.forEach(o => o.dispose?.()); },
  };
}
