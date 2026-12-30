// 引擎：渲染器、鏡頭、材質（方塊像素／爛 CAD）、幾何工具、場景重複物件、粒子、文字貼圖。
// 世界是直線，玩家往 -Z 跑，距離 s 的東西放在 z = -s。每件東西有 CAD 版和方塊版，波前掃過就一格一格換過去。
import * as THREE from '../three.module.min.js';
export { THREE };

/* ---------- 小工具 ---------- */
export const LW = 1.7, FLOOR = -1.15, H = Math.PI / 2, D2R = Math.PI / 180;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const ez = k => k * k * (3 - 2 * k);
export const rnd = k => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/* ---------- 渲染 ---------- */
export const canvas = document.getElementById('c');
// 手機走省電畫質：影子一次取樣、看得比較近、不開反鋸齒（像素風看不太出來）。網址加 ?hq 可以強制用桌機畫質
export const lite = matchMedia('(pointer:coarse)').matches && !/[?&]hq\b/.test(location.search);
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = lite ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.16;
renderer.info.autoReset = false;

export const scene = new THREE.Scene();
const SKY = new THREE.Color('#CFE0F5');
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 34, 104);

// 圖層：0 一般、1 老闆（主鏡頭平常看不到他）、2 遠景（後照鏡不畫）、3 已經跑過的高障礙（只有後照鏡畫）
const SEE = lite ? 88 : 140;           // 看多遠；霧會在這之前全滿
export const cam = new THREE.PerspectiveCamera(64, 1, .1, SEE);
cam.layers.enable(2);
export const rear = new THREE.PerspectiveCamera(48, 1.5, .1, 40);
rear.layers.enable(1); rear.layers.enable(3);

const hemi = new THREE.HemisphereLight('#DCEBFF', '#C9B48E', 1.75);
const sun = new THREE.DirectionalLight('#FFEBC4', 3.1);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(lite ? 1024 : 2048);
sun.shadow.bias = -.0006;
sun.shadow.normalBias = .03;
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 22, bottom: -16, near: 1, far: 60 });
const fill = new THREE.DirectionalLight('#EAF2FF', 1.25); // 從前方補光，只影響看到正面的時候
fill.position.set(3, 3.5, -7);
scene.add(hemi, sun, sun.target, fill);
for (const l of [hemi, sun, fill]) l.layers.enable(1); // 只拍老闆的鏡頭也要有光

const DEFAULT_ENV = { sky: '#CFE0F5', fog: [34, 104], hemi: ['#DCEBFF', '#C9B48E', 1.75], sun: { color: '#FFEBC4', intensity: 3.1, offset: [-7, 17, 9] }, exposure: 1.16, fill: ['#EAF2FF', 1.25] };
let sunOff = DEFAULT_ENV.sun.offset;
export const env = { now: {} };
export function applyEnv(theme) { // 主題的天空、霧、光線
  env.now = theme;
  const e = { ...DEFAULT_ENV, ...theme }, su = { ...DEFAULT_ENV.sun, ...e.sun };
  SKY.set(e.sky);
  scene.background = SKY;
  scene.fog = new THREE.Fog(SKY, e.fog[0], Math.min(e.fog[1], SEE - 4));
  hemi.color.set(e.hemi[0]); hemi.groundColor.set(e.hemi[1]); hemi.intensity = e.hemi[2];
  sun.color.set(su.color); sun.intensity = su.intensity; sunOff = su.offset;
  fill.color.set(e.fill[0]); fill.intensity = e.fill[1];
  renderer.toneMappingExposure = e.exposure;
}
export function moveSun(s) {
  sun.position.set(sunOff[0], sunOff[1], -s + sunOff[2]);
  sun.target.position.set(1, 0, -s - 4);
}

const TOP = Math.min(devicePixelRatio || 1, 1.5);
const kept = lite ? +(() => { try { return localStorage.getItem('mtjy-dpr'); } catch { return 0; } })() : 0; // 上次在這支手機上撐得住的解析度
export const view = { dpr: kept >= .8 && kept < TOP ? kept : TOP, top: TOP };
export function resize() {
  renderer.setPixelRatio(view.dpr);
  renderer.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
}
addEventListener('resize', resize);

/* ---------- 材質 ---------- */
export const U = { uWave: { value: 20 }, uBend: { value: .0007 } }; // uWave：波前所在距離；uBend：地平線彎曲
const HEAD = `
uniform float uWave; varying vec3 vWP; varying vec3 vLP;
float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float waveE(){ vec3 c=floor((vWP+.0137)/.25); float h=h3(c+vec3(0.,0.,1000.)); return -vWP.z-(uWave-h*h*2.4); }`;
const VPROJ = `
vec4 wp_=vec4(transformed,1.);
#ifdef USE_INSTANCING
wp_=instanceMatrix*wp_;
#endif
wp_=modelMatrix*wp_; vWP=wp_.xyz; vLP=position-normal*.004;
#include <project_vertex>
mvPosition.y-=uBend*mvPosition.z*mvPosition.z; gl_Position=projectionMatrix*mvPosition;`;

const vec3 = c => { if (Array.isArray(c)) return `vec3(${c.map(v => v.toFixed(4)).join(',')})`; const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };

// 地板材質：1 公尺棋盤格＋左右兩條警示線。colors 兩格顏色、line 警示線顏色（'#hex' 或線性 [r,g,b]）
const floorFrag = (colors, line) => `
vec2 t_=floor(vWP.xz); float ck=mod(t_.x+t_.y,2.); diffuseColor.rgb=mix(${vec3(colors[0])},${vec3(colors[1])},ck);
vec2 f_=fract(vWP.xz); float fw_=max(fwidth(vWP.x),fwidth(vWP.z)); float ed_=min(min(f_.x,1.-f_.x),min(f_.y,1.-f_.y));
diffuseColor.rgb*=1.-.22*step(ed_,.03)*(1.-smoothstep(.02,.1,fw_));
float ax_=abs(vWP.x); if(ax_>3.45&&ax_<3.7) diffuseColor.rgb=${vec3(line)};
float n_=h3(vec3(floor(vWP.xz*16.),3.)); diffuseColor.rgb*=1.+(n_-.5)*.16*(1.-smoothstep(.03,.12,fw_));`;

// 方塊表面：像素噪點＋每面一圈亮邊暗邊
const pixelFrag = px => `
vec3 q_=floor(vLP*${px.toFixed(1)}+.001); vec3 fw3=fwidth(vLP*${px.toFixed(1)}); float k_=1.-smoothstep(.35,1.1,max(fw3.x,max(fw3.y,fw3.z)));
float n_=${lite ? 'h3(q_+17.)' : 'h3(q_+17.)*.6+h3(floor(q_/3.)+5.)*.4'}; float lv=step(.42,n_)+step(.66,n_)-1.; diffuseColor.rgb*=1.+lv*.115*k_*(1.-min(1.,vE));
float ed_=min(min(vF.x,vF.z-vF.x),min(vF.y,vF.w-vF.y))*${px.toFixed(1)}; float up_=step(vF.w*.5,vF.y);
diffuseColor.rgb*=1.+(up_*.26-.13)*step(ed_,1.)*k_*step(.12,min(vF.z,vF.w));`;

export function blockMat({ px = 32, wave = true, floor = false, map = null, colors = [[.62, .56, .45], [.53, .48, .375]], line = [1, .52, .03] } = {}) {
  const boxy = !floor && !map; // 有 aF/aE 屬性的方塊幾何
  const m = new THREE.MeshLambertMaterial({ vertexColors: boxy, map, side: wave && !lite ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = s => {
    s.uniforms.uWave = U.uWave; s.uniforms.uBend = U.uBend;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uBend;varying vec3 vWP;varying vec3 vLP;${boxy ? 'attribute vec4 aF;attribute float aE;varying vec4 vF;varying float vE;' : ''}`)
      .replace('#include <project_vertex>', VPROJ + (boxy ? 'vF=aF;vE=aE;' : ''));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}\n${boxy ? 'varying vec4 vF;varying float vE;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${wave ? 'float e_=waveE();if(e_>0.)discard;' : 'float e_=-9.;'}
        ${floor ? floorFrag(colors, line) : ''}
        ${boxy ? pixelFrag(px) : ''}
        ${wave ? 'bool hot_=e_>-.32||!gl_FrontFacing;if(hot_)diffuseColor.rgb=vec3(1.,.34,.05);' : ''}`)
      .replace('#include <emissivemap_fragment>', `${boxy ? 'totalEmissiveRadiance+=diffuseColor.rgb*vE;' : ''}${wave ? 'if(hot_)totalEmissiveRadiance+=vec3(.75,.24,.03);' : ''}`);
  };
  m.customProgramCacheKey = () => 'b' + px + wave + floor + !!map + (floor ? vec3(colors[0]) + vec3(colors[1]) + vec3(line) : '');
  return m;
}

export function cadMat({ wire = '#2A3F86', base = '#D3DDF6', wave = true, floor = false } = {}) {
  const m = new THREE.MeshLambertMaterial({ color: base }), uW = { value: new THREE.Color(wire) };
  m.userData.wire = uW;
  const lines = floor
    ? 'vec2 g_=vWP.xz;vec3 t_=vec3(fract(g_),fract(g_.x+g_.y));vec3 d_=max(fwidth(vec3(g_,g_.x+g_.y)),1e-4);vec3 a_=min(t_,1.-t_)/d_;float w_=(1.-clamp(min(a_.x,min(a_.y,a_.z)),0.,1.))*(1.-smoothstep(.15,.5,max(d_.x,d_.y)));'
    : 'vec3 d_=max(fwidth(vB),1e-5);vec3 a_=smoothstep(vec3(0.),d_*1.15,vB);float w_=1.-min(a_.x,min(a_.y,a_.z));w_=mix(w_,.45,smoothstep(.25,.8,max(d_.x,max(d_.y,d_.z))));';
  m.onBeforeCompile = s => {
    s.uniforms.uWave = U.uWave; s.uniforms.uBend = U.uBend; s.uniforms.uW = uW;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uBend;varying vec3 vWP;varying vec3 vLP;${floor ? '' : 'attribute vec3 aB;varying vec3 vB;'}`)
      .replace('#include <project_vertex>', VPROJ + (floor ? '' : 'vB=aB;'));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}\nuniform vec3 uW;${floor ? '' : 'varying vec3 vB;'}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${wave ? 'if(waveE()<0.)discard;' : ''}
        ${lines}
        diffuseColor.rgb=mix(diffuseColor.rgb,uW,w_*.92);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.30,.36,.50);');
  };
  m.customProgramCacheKey = () => 'c' + wave + floor;
  return m;
}

// 一般材質只加上地平線彎曲（影子、電源線用）
export function bent(m) {
  m.onBeforeCompile = q => {
    q.uniforms.uBend = U.uBend;
    q.vertexShader = q.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uBend;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition.y-=uBend*mvPosition.z*mvPosition.z;gl_Position=projectionMatrix*mvPosition;');
  };
  m.customProgramCacheKey = () => 'bent' + m.type;
  return m;
}

export const MB = blockMat(), MB16 = blockMat({ px: 16 }), MBfix = blockMat({ wave: false });
export const MC = cadMat(), MCmag = cadMat({ base: '#FF2FC0', wire: '#7A0058' });
export const MCjump = cadMat({ wire: '#C46A00', base: '#FFF0D2' });   // 橘：跳
export const MCslide = cadMat({ wire: '#0077B8', base: '#DDF3FF' });  // 藍：滑
export const MCdodge = cadMat({ wire: '#C2261A', base: '#FFE4DF' });  // 紅：閃
export const MCfix = cadMat({ wire: '#8A006A', base: '#FFD9F3', wave: false }); // 洋紅：減面

/* ---------- 幾何 ---------- */
const V3 = THREE.Vector3, tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new V3(), one = new V3(1, 1, 1);
const FN = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const FU = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [1, 0, 0], [1, 0, 0], [-1, 0, 0]];
const FV = [[0, 1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0]];
const CORNER = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

let PAL = [], CMAP = null; // 數字色號：先查換裝表 CMAP，再查調色盤 PAL
export const parsePal = list => list.map(([h, e]) => { const c = new THREE.Color(h); return [c.r, c.g, c.b, e ? Math.min(1.4, e * .6) : 0]; });
export const setPal = p => { PAL = p; };
const colorOf = c => { if (typeof c === 'number') return CMAP?.[c] || PAL[c] || [1, 0, .6, 0]; const k = new THREE.Color(c); return [k.r, k.g, k.b, 0]; };

// list 每列：[sx,sy,sz, x,y,z, '#hex', 自發光]，或帶四元數 [sx,sy,sz, x,y,z, qx,qy,qz,qw, 色]，或 ['hex', 半徑,高, x,y,z, 色]（六角柱）
export function boxes(list, map = null) {
  CMAP = map;
  const pos = [], nor = [], colr = [], aF = [], aE = [], idx = [];
  const quad = (p, n, c, w, h) => {
    const b = pos.length / 3;
    for (const v of p) pos.push(...v);
    for (let i = 0; i < 4; i++) { nor.push(...n); colr.push(c[0], c[1], c[2]); aE.push(c[3]); }
    aF.push(0, 0, w, h, w, 0, w, h, w, h, w, h, 0, h, w, h);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  for (const L of list) {
    if (L[0] === 'hex') {
      const [, r, h, x, y, z, c] = L, k = colorOf(c);
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3, b = a + Math.PI / 3, A = [x + r * Math.cos(a), z - r * Math.sin(a)], B = [x + r * Math.cos(b), z - r * Math.sin(b)], n = [Math.cos(a + Math.PI / 6), 0, -Math.sin(a + Math.PI / 6)];
        quad([[A[0], y - h / 2, A[1]], [B[0], y - h / 2, B[1]], [B[0], y + h / 2, B[1]], [A[0], y + h / 2, A[1]]], n, k, r, h);
        quad([[x, y + h / 2, z], [A[0], y + h / 2, A[1]], [B[0], y + h / 2, B[1]], [x, y + h / 2, z]], [0, 1, 0], k, 9, 9);
      }
      continue;
    }
    const s = [L[0], L[1], L[2]], long = L.length > 9;
    const q = long ? tmpQ.set(L[6], L[7], L[8], L[9]) : tmpQ.identity();
    const c = long ? colorOf(L[10]) : [...colorOf(L[6])];
    if (!long && L[7]) c[3] = L[7];
    for (let f = 0; f < 6; f++) {
      if (s[2] === 0 && f !== 4) continue;
      if (s[1] === 0 && f !== 2) continue;
      const n = FN[f], u = FU[f], v = FV[f];
      const w = Math.abs(u[0] * s[0] + u[1] * s[1] + u[2] * s[2]), h = Math.abs(v[0] * s[0] + v[1] * s[1] + v[2] * s[2]);
      const p = CORNER.map(([a, b]) => {
        tmpV.set((n[0] + a * u[0] + b * v[0]) * s[0] / 2, (n[1] + a * u[1] + b * v[1]) * s[1] / 2, (n[2] + a * u[2] + b * v[2]) * s[2] / 2).applyQuaternion(q);
        return [tmpV.x + L[3], tmpV.y + L[4], tmpV.z + L[5]];
      });
      tmpV.set(...n).applyQuaternion(q);
      quad(p, [tmpV.x, tmpV.y, tmpV.z], c, w, h);
    }
  }
  CMAP = null;
  const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
  A('position', pos, 3); A('normal', nor, 3); A('color', colr, 3); A('aF', aF, 4); A('aE', aE, 1);
  g.setIndex(idx);
  return g;
}

// CAD 線框版：parts = [[geometry, x,y,z, rx,ry,rz], …]
export function cads(parts) {
  const pos = [], nor = [], b = [];
  for (const [g0, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone();
    g.applyMatrix4(tmpM.compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), one));
    for (const v of g.attributes.position.array) pos.push(v);
    for (const v of g.attributes.normal.array) nor.push(v);
    for (let i = 0; i < g.attributes.position.count; i += 3) b.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(b, 3));
  return g;
}
export const cyl = (r, h, n = 18, r2 = r, hs = 2) => new THREE.CylinderGeometry(r2, r, h, n, hs);
export const sph = (r, n = 14) => new THREE.SphereGeometry(r, n, n * .7 | 0);
export const tor = (r, t, n = 26, a = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, n, a);
export const bxg = (x, y, z, a = 2, b = 2, c = 2) => new THREE.BoxGeometry(x, y, z, a, b, c);
export const caps = (r, h) => new THREE.CapsuleGeometry(r, h, 5, 14);
export const xf = (g, s, ry = 0, x = 0, y = 0, z = 0) => g.clone().applyMatrix4(new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), ry), new V3(s, s, s)));
export function mesh(g, m, shadow = true) { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = shadow; return o; }

/* ---------- 場景重複物件 ---------- */
export const decor = new THREE.Group(), track = new THREE.Group();
scene.add(decor, track);
const reps = [];
const e_ = new THREE.Euler(), s_ = new V3(), q_ = new THREE.Quaternion(), p_ = new V3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
let repS = -99, repW = -99;

export function rep(parent, gB, gC, sp, n, place, { back = 14, mat = MB, matC = MC, shadow = false, recv = true, len = 0, far = false } = {}) {
  const b = new THREE.InstancedMesh(gB, mat, n), c = gC && new THREE.InstancedMesh(gC, matC, n);
  b.castShadow = shadow && !(lite && far); b.receiveShadow = recv;
  for (const m of [b, c]) if (m) { m.count = 0; m.frustumCulled = false; if (far) m.layers.set(2); parent.add(m); }
  const r = { b, c, sp, n, place, back, len, parent };
  reps.push(r);
  repS = -99;
  return r;
}
export function clearReps() {
  for (const r of reps) for (const m of [r.b, r.c]) if (m) { m.parent?.remove(m); m.dispose(); }
  reps.length = 0;
}
// 只畫需要的：波前後面畫方塊版，前面畫 CAD 版，交界重疊 8 公尺
export function updReps(s, force) {
  const w = U.uWave.value;
  if (!force && Math.abs(s - repS) < 1 && Math.abs(w - repW) < 1.5) return;
  repS = s; repW = w;
  for (const r of reps) {
    if (!r.parent.visible) continue;
    const k0 = Math.floor((s - r.back) / r.sp);
    let nb = 0, nc = 0;
    for (let i = 0; i < r.n; i++) {
      const k = k0 + i, o = r.place(k);
      if (!o) continue;
      const at = k * r.sp - (o[4] || 0), b = at < w + 5, c = r.c && at + r.len > w - 8;
      if (!b && !c || at - s > SEE + 4) continue;
      tmpM.compose(p_.set(o[0], o[1], -at), q_.setFromEuler(e_.set(0, o[2] || 0, 0)), s_.setScalar(o[3] || 1));
      if (b) r.b.setMatrixAt(nb++, tmpM);
      if (c) r.c.setMatrixAt(nc++, tmpM);
    }
    r.b.count = nb; r.b.instanceMatrix.needsUpdate = true;
    if (r.c) { r.c.count = nc; r.c.instanceMatrix.needsUpdate = true; }
  }
}
// 把一個群組清空並釋放顯示記憶體（共用的 G 幾何標了 shared，不動；材質不動）
export function emptyGroup(g) {
  g.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
  g.clear();
}

/* ---------- 粒子 ---------- */
const PN = 220, parts = [];
const pmesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), PN);
pmesh.frustumCulled = false; pmesh.castShadow = false;
scene.add(pmesh);
for (let i = 0; i < PN; i++) { parts.push({ l: 0 }); pmesh.setMatrixAt(i, ZERO); pmesh.setColorAt(i, new THREE.Color('#fff')); }
let pi = 0;
const tc = new THREE.Color();
export function puff(x, y, z, c, { n = 1, v = 3, up = 3, s = .1, l = .7, g = 12, fwd = 0 } = {}) {
  for (let i = 0; i < n; i++) {
    const p = parts[pi];
    p.x = x; p.y = y; p.z = z;
    p.vx = (Math.random() - .5) * v * 2; p.vy = Math.random() * up; p.vz = (Math.random() - .5) * v * 2 - fwd;
    p.s = s * (.6 + Math.random() * .8); p.l = p.L = l * (.7 + Math.random() * .6); p.g = g; p.r = Math.random() * 6;
    pmesh.setColorAt(pi, tc.set(Array.isArray(c) ? c[Math.random() * c.length | 0] : c));
    pi = (pi + 1) % PN;
  }
  pmesh.instanceColor.needsUpdate = true;
}
export function updParts(dt) {
  for (let i = 0; i < PN; i++) {
    const p = parts[i];
    if (p.l <= 0) continue;
    p.l -= dt;
    if (p.l <= 0) { pmesh.setMatrixAt(i, ZERO); continue; }
    p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const fy = Math.abs(p.x) < 2.6 ? .04 : FLOOR + .04;
    if (p.y < fy) { p.y = fy; p.vy *= -.35; p.vx *= .7; p.vz *= .7; }
    p.r += dt * 5;
    tmpM.compose(p_.set(p.x, p.y, p.z), q_.setFromEuler(e_.set(p.r, p.r * .7, 0)), s_.setScalar(p.s * Math.min(1, p.l / p.L * 2.5)));
    pmesh.setMatrixAt(i, tmpM);
  }
  pmesh.instanceMatrix.needsUpdate = true;
}

/* ---------- 文字貼圖 ---------- */
const FONT = '"Noto Sans TC","Noto Sans CJK TC","PingFang TC","Microsoft JhengHei",sans-serif';
// 先用現有字型畫一次；網路字型載到之後自動重畫
function fontTexture(w, h, text, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.textAlign = 'center'; x.textBaseline = 'middle';
  paint(x);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  document.fonts?.load?.('900 60px "Noto Sans TC"', text).then(f => { if (!f.length) return; x.clearRect(0, 0, w, h); paint(x); t.needsUpdate = true; }).catch(() => { });
  return t;
}
export function textTex(text, w = 640, h = 256, bg = '#FFFDF6', bd = '#7A3FC2', fg = '#1B1430') {
  const t = fontTexture(w, h, text, x => {
    x.fillStyle = bd; x.fillRect(0, 0, w, h);
    x.fillStyle = bg; x.fillRect(20, 20, w - 40, h - 40);
    x.fillStyle = fg;
    let f = 150;
    do { f -= 4; x.font = `900 ${f}px ${FONT}`; } while (f > 12 && (x.measureText(text).width > w - 76 || f > h * .7));
    x.fillText(text, w / 2, h / 2 + 6);
  });
  t.anisotropy = 4;
  return t;
}
const markT = {}; // 浮在障礙物上的按鍵牌，同樣文字共用材質
export function marker(text) {
  if (!markT[text]) {
    const map = fontTexture(384, 192, text, x => {
      let f = 120;
      const F = () => { x.font = `900 ${f}px ${FONT}`; };
      F(); while (f > 24 && x.measureText(text).width > 300) { f -= 6; F(); }
      const w = Math.max(150, x.measureText(text).width + 60), l = 192 - w / 2;
      x.fillStyle = '#10231F'; x.fillRect(l - 10, 12, w + 20, 172);
      x.fillStyle = '#FFBE2E'; x.fillRect(l, 22, w, 130);
      x.fillStyle = '#10231F'; x.fillText(text, 192, 90);
    });
    markT[text] = new THREE.SpriteMaterial({ map, fog: false, depthTest: false });
  }
  const m = new THREE.Sprite(markT[text]);
  if (matchMedia('(max-width:760px),(max-height:500px)').matches) m.scale.set(1.6, .8, 1); else m.scale.set(2.5, 1.25, 1);
  m.renderOrder = 8;
  return m;
}
