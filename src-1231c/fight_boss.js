// 格鬥關的老闆：可動骨架、兩個型態的造型、表情、道具、AI 分身、低面數版。
// 模型沿用 models.json 的老闆零件（大頭、西裝），四肢重做成有手肘和膝蓋的版本。正面朝 -Z。
import { THREE, D2R, MBfix, boxes, mesh, damp } from './engine.js';
import { BOSS } from './models.js';
import { makeRig, rb, moved } from './fight_rig.js';

export const BS = .72; // 站直約 3 公尺，主角的一倍半高
const SK = '#E3A47E', SK2 = '#C9825F', SUIT = '#6470A6', SUIT2 = '#4A5384', SHIRT = '#F4F1EA', GOLD = '#F4B93A', BLK = '#1B1820', WHT = '#FFFDF6';
const TIE = '#7A3FC2', TIE2 = '#5A2A96', TONG = '#E0574F', VEST = '#9AA0A8', VEST2 = '#767C86', SLEEVE = '#2F5FA6', SLEEVE2 = '#234A84', KHAKI = '#7D6C52', KHAKI2 = '#66573F', PATCH = '#C69A5C';
const OFF = { torso: [0, .98, 0], head: [0, 2.02, -.12] };

/* ---------- 零件 ---------- */
const pick = (...ranges) => ranges.flatMap(r => Array.isArray(r) ? BOSS.body.slice(r[0], r[1] + 1) : [BOSS.body[r]]);
const recolor = list => list.map(b => { b = b.slice(); const c = b[10]; if (c === BOSS.body[0][10]) b[10] = SUIT; else if (c === BOSS.body[5][10]) b[10] = SUIT2; return b; });

const TORSO1 = recolor(pick([0, 13]));
const TORSO2 = [
  [1.2, 1.08, .8, 0, 1.44, -.06, '#E9E4D6'], [1.28, .98, .46, 0, 1.42, .2, VEST2],
  rb(.5, 1.0, .2, -.42, 1.42, -.46, 0, 0, -5, VEST), rb(.5, 1.0, .2, .42, 1.42, -.46, 0, 0, 5, VEST), [.86, .46, .16, 0, 1.12, -.5, VEST],
  ...[0, 1, 2].map(i => [.08, .08, .05, .03, .98 + i * .15, -.6, BLK]),
  [.3, .24, .04, .42, 1.5, -.58, VEST2], [.05, .22, .05, .34, 1.66, -.58, '#E8402F'], [.05, .24, .05, .42, 1.67, -.58, '#2F78D0'], [.05, .2, .05, .5, 1.65, -.58, BLK],
  [.26, .26, .03, -.44, 1.2, -.57, PATCH], [.04, .06, .035, -.44, 1.35, -.57, BLK], [.04, .06, .035, -.44, 1.05, -.57, BLK], [.06, .04, .035, -.29, 1.2, -.57, BLK], [.06, .04, .035, -.59, 1.2, -.57, BLK],
  [1.26, .12, .86, 0, .9, 0, '#5A3A22'], [.22, .16, .06, 0, .9, -.46, '#A9ADB3'],
  [.66, .16, .56, 0, 2.0, -.2, '#E9E4D6'], [.3, .3, .04, .3, 1.15, .45, PATCH],
];
const TIE1 = [[.28, .24, .16, 0, -.06, 0, TIE2], [.26, .2, .1, 0, -.24, -.03, TIE], [.3, .22, .1, 0, -.42, -.04, TIE2], [.34, .22, .1, 0, -.62, -.04, TIE], [.36, .14, .1, 0, -.78, -.04, TIE2]];
const TIE_2 = [[.24, .2, .14, 0, -.06, 0, TIE2], [.2, .3, .08, 0, -.26, 0, TIE]];
const HEAD = pick([71, 73], 75, [77, 84], [90, 92], [96, 100], [104, 109]);
const COMB = pick([110, 115]), JAW = pick(74, 76, [85, 89]), ANGER = pick([116, 119]);
const HIPS = [[1.12, .3, .78, 0, -.1, 0, SUIT2]], HIPS2 = [[1.02, .3, .74, 0, -.1, 0, KHAKI]];

const FIST = s => [[.46, .4, .46, 0, -.2, 0, SK], [.48, .12, .16, 0, -.3, -.2, SK2], [.14, .16, .34, s * -.26, -.14, -.08, SK]];
const OPEN = s => [[.44, .3, .22, 0, -.16, 0, SK], ...[-.17, -.055, .06, .175].map((x, i) => rb(.1, .34 - Math.abs(i - 1.4) * .04, .14, x, -.46, 0, 0, 0, x * -40, SK)), rb(.12, .28, .16, s * -.28, -.18, -.02, 0, 0, s * -50, SK)];
const POINT = s => [...FIST(s), [.15, .52, .15, s * -.1, -.62, -.12, SK], [.12, .06, .16, s * -.1, -.86, -.12, '#F6D9C4']];
const UARM1 = [[.56, .24, .56, 0, .02, 0, SUIT], [.46, .56, .48, 0, -.26, 0, SUIT]], UARM2 = [[.44, .22, .48, 0, 0, 0, '#E9E4D6'], [.38, .52, .4, 0, -.26, 0, '#E9E4D6']];
const FARM1 = [[.46, .44, .47, 0, -.2, 0, SUIT], [.4, .1, .42, 0, -.46, 0, SHIRT], [.43, .06, .44, 0, -.52, 0, GOLD]];
const FARM2 = [[.4, .08, .44, 0, -.02, 0, SLEEVE2], [.5, .4, .52, 0, -.24, 0, SLEEVE], [.38, .1, .42, 0, -.48, 0, SLEEVE2]];
const THIGH = c => [[.52, .5, .56, 0, -.2, 0, c]], SHIN = (c, k) => [[.48, .32, .52, 0, -.14, 0, c], [.38, .1, .42, 0, -.32, 0, k]];
const SHOE = (c, k) => [[.52, .2, .86, 0, -.06, -.14, c], [.54, .05, .9, 0, -.17, -.14, k]];
const BROW = [rb(.64, .16, .16, 0, 0, 0, 0, 0, 0, '#2B2730')], PUPIL = [[.17, .19, .04, 0, 0, 0, BLK], [.07, .07, .03, .05, .05, -.03, WHT]];
const XEYE = [rb(.42, .09, .05, 0, 0, 0, 0, 0, 45, BLK), rb(.42, .09, .05, 0, 0, 0, 0, 0, -45, BLK)];
const ring = (w, h, t, c, z = 0) => [[w, t, .06, 0, h / 2, z, c], [w, t, .06, 0, -h / 2, z, c], [t, h + t, .06, -w / 2, 0, z, c], [t, h + t, .06, w / 2, 0, z, c]];
const SPECS = [...moved(ring(.66, .54, .07, '#D9A520'), -.46, 3.48, -1.36), ...moved(ring(.66, .54, .07, '#D9A520'), .46, 3.48, -1.36), [.28, .07, .07, 0, 3.54, -1.36, '#D9A520'], [.06, .07, 1.1, -.84, 3.56, -.84, '#D9A520'], [.06, .07, 1.1, .84, 3.56, -.84, '#D9A520']];
const VISOR = [[2.2, .2, 1.78, 0, 3.93, -.34, '#1F6B49'], rb(2.1, .07, .86, 0, 3.86, -1.52, -14, 0, 0, '#36B37A'), [2.14, .08, .1, 0, 3.75, -1.92, '#1F6B49'], [.1, .1, .8, 1.12, 3.5, -.6, '#F4B93A'], [.1, .1, .16, 1.12, 3.5, -1.06, BLK]];

const PHONE = [[.9, 1.56, .14, 0, 0, 0, '#26272E'], [.94, 1.6, .06, 0, 0, .06, TIE], [.24, .05, .02, 0, .68, -.08, BLK]];
const MARKER = [[.13, .62, .13, 0, 0, 0, WHT], [.15, .24, .15, 0, -.36, 0, TIE], [.07, .12, .07, 0, -.52, 0, BLK]];
const CALC = [[1.35, 1.75, .18, 0, 0, 0, '#D8D2C2'], [1.45, 1.85, .1, 0, 0, .06, '#8E8A7C'],
  ...[0, 1, 2, 3].flatMap(r => [0, 1, 2, 3].map(c => [.24, .19, .06, -.45 + c * .3, .12 - r * .26, -.11, c === 3 ? '#E2392A' : r === 0 ? '#8FA3AE' : '#FFFDF6']))];
const BLADE = s => [[.26, .5, .1, 0, .25, 0, '#8C96A2'], [.34, 1.3, .08, s * .03, 1.1, 0, '#C9D2DA'], [.2, .5, .08, s * .08, 1.95, 0, '#C9D2DA'], [.07, 1.75, .1, s * -.12, 1.25, 0, '#F4F8FB'], [.2, .4, .16, s * -.12, -.2, 0, '#C0281B'],
  [.5, .12, .16, s * -.3, -.4, 0, '#E2392A'], [.5, .12, .16, s * -.3, -.94, 0, '#E2392A'], [.12, .6, .16, s * -.52, -.67, 0, '#E2392A'], [.12, .6, .16, s * -.08, -.67, 0, '#E2392A']];
const HSTAMP = [[.26, .5, .26, 0, -.3, 0, '#8A3A22'], [.36, .16, .36, 0, -.04, 0, '#A64B2C'], [.6, .22, .6, 0, -.62, 0, '#C0281B'], [.64, .08, .64, 0, -.76, 0, '#F2553F']];
const LOW = [[2.0, 1.9, 1.7, 0, 3.0, -.3, SK], [1.5, 1.7, 1.0, 0, 1.15, 0, SUIT]];

/* ---------- 小貼圖 ---------- */
const FONT = '"Noto Sans TC","Noto Sans CJK TC","PingFang TC","Microsoft JhengHei",sans-serif';
export function canvasTex(w, h, paint, pixel = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), t = new THREE.CanvasTexture(c);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  t.colorSpace = THREE.SRGBColorSpace;
  if (pixel) t.magFilter = THREE.NearestFilter; else t.anisotropy = 4;
  t.repaint = p => { x.clearRect(0, 0, w, h); (p || paint)(x, w, h); t.needsUpdate = true; };
  t.repaint();
  return t;
}
export const font = (x, px) => { x.font = `900 ${px}px ${FONT}`; };
export function fit(x, text, px, max) { do { font(x, px); px -= 4; } while (px > 14 && x.measureText(text).width > max); }

/* ---------- 組裝 ---------- */
export function buildBoss() {
  const g = new THREE.Group(), B = {}, own = [], looks = [[], []];
  const part = (list, parent, look = -1, x = 0, y = 0, z = 0) => {
    const m = mesh(boxes(list), MBfix); m.receiveShadow = false; m.position.set(x, y, z);
    parent.add(m); own.push(m.geometry);
    if (look >= 0) looks[look].push(m);
    return m;
  };
  const bone = (n, parent, x, y, z) => { const b = new THREE.Group(); b.position.set(x, y, z); parent.add(b); if (n) B[n] = b; return b; };
  const root = new THREE.Group(); g.add(root); g.scale.setScalar(BS);

  const [tx, ty, tz] = OFF.torso, [hx, hy, hz] = OFF.head;
  bone('pelvis', root, 0, .92, 0); part(HIPS, B.pelvis, 0); part(HIPS2, B.pelvis, 1);
  bone('torso', root, tx, ty, tz); part(moved(TORSO1, -tx, -ty, -tz), B.torso, 0); part(moved(TORSO2, -tx, -ty, -tz), B.torso, 1);
  bone('tie', B.torso, 0, 1.86 - ty, -.72); part(TIE1, B.tie, 0).castShadow = false; part(TIE_2, B.tie, 1, 0, 0, .12).castShadow = false;
  bone('head', B.torso, hx - tx, hy - ty, hz - tz);
  const H = l => moved(l, -hx, -hy, -hz);
  part(H(HEAD), B.head);
  const comb = bone('comb', B.head, .85, 3.95 - hy, 0); part(moved(COMB, -.85, -3.95, 0), comb).castShadow = false;
  const jaw = bone('jaw', B.head, 0, 0, 0); part(H(JAW), jaw).castShadow = false;
  const anger = part(H(ANGER), B.head); anger.castShadow = false;
  const brows = [], pupils = [], xeyes = [], lids = [];
  for (const s of [-1, 1]) {
    const b = bone('', B.head, s * .47, 3.8 - hy, -1.3 - hz); part(BROW, b).castShadow = false; brows.push(b);
    const p = bone('', B.head, s * .42, 3.49 - hy, -1.26 - hz); part(PUPIL, p).castShadow = false; pupils.push(p);
    const x = bone('', B.head, s * .46, 3.51 - hy, -1.26 - hz); part(XEYE, x).castShadow = false; x.visible = false; xeyes.push(x);
    const l = bone('', B.head, s * .46, 3.72 - hy, -1.24 - hz); part([[.56, .42, .07, 0, -.21, 0, SK2]], l).castShadow = false; lids.push(l);
  }
  part(H(SPECS), B.head, 1).castShadow = false; part(H(VISOR), B.head, 1);
  const glareTex = canvasTex(64, 64, (x, w, h) => { x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(8, h); x.lineTo(40, 0); x.lineTo(60, 0); x.lineTo(28, h); x.fill(); });
  const glareM = new THREE.MeshBasicMaterial({ map: glareTex, color: '#DFFBFF', transparent: true, opacity: .3, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const lensG = new THREE.PlaneGeometry(.6, .48); own.push(lensG);
  for (const s of [-1, 1]) { const m = new THREE.Mesh(lensG, glareM); m.position.set(s * .46, 3.48 - hy, -1.36 - hz); m.rotation.y = Math.PI; B.head.add(m); looks[1].push(m); }

  const hands = {};
  for (const [k, s] of [['R', 1], ['L', -1]]) {
    const ua = bone('ua' + k, B.torso, s * .9, 1.84 - ty, -.04); part(UARM1, ua, 0); part(UARM2, ua, 1);
    const el = bone('el' + k, ua, 0, -.52, 0); part(FARM1, el, 0); part(FARM2, el, 1);
    const ha = bone('ha' + k, el, 0, -.5, 0), v = { fist: part(FIST(s), ha), open: part(OPEN(s), ha), point: part(POINT(s), ha) }; for (const n in v) v[n].castShadow = false;
    hands[k] = kind => { for (const n in v) v[n].visible = n === kind; };
    hands[k]('fist');
    const th = bone('th' + k, root, s * .34, .9, 0); part(THIGH(SUIT2), th, 0); part(THIGH(KHAKI), th, 1);
    const kn = bone('kn' + k, th, 0, -.42, 0); part(SHIN(SUIT2, TIE), kn, 0); part(SHIN(KHAKI2, '#E9E4D6'), kn, 1);
    const ft = bone('ft' + k, kn, 0, -.32, 0); part(SHOE(BLK, GOLD), ft, 0); part(SHOE('#8A5A34', '#3A2A1C'), ft, 1);
  }

  /* 道具：掛在手上，用到才顯示 */
  const props = {}, prop = (n, parent, x, y, z, rx = 0, ry = 0, rz = 0) => { const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.set(rx * D2R, ry * D2R, rz * D2R); p.visible = false; parent.add(p); props[n] = p; return p; };
  const plane = (parent, w, h, tex, x, y, z, ry = Math.PI) => { const pg = new THREE.PlaneGeometry(w, h), m = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true })); own.push(pg); m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m; };
  const phoneTex = canvasTex(256, 440, (x, w, h) => {
    x.fillStyle = '#9FE4F2'; x.fillRect(0, 0, w, h); x.fillStyle = '#E8402F'; x.fillRect(16, 60, w - 32, 40);
    font(x, 30); x.fillStyle = '#fff'; x.fillText('未接 99+', w / 2, 82);
    font(x, 74); x.fillStyle = '#1B1430'; x.fillText('今天', w / 2, 180); x.fillText('就要', w / 2, 262);
    for (let i = 0; i < 6; i++) { x.fillStyle = i % 4 === 1 ? '#E8402F' : '#fff'; x.fillRect(26 + i % 3 * 74, 330 + (i / 3 | 0) * 50, 56, 34); }
  });
  const phone = prop('phone', B.haL, 0, -.66, -.04, 180, 0, 0); part(PHONE, phone).position.z = -.3; const phoneM = plane(phone, .8, 1.36, phoneTex, 0, -.02, -.385); // 螢幕在拳頭前面
  const marker = prop('marker', B.haR, 0, -.42, -.2); part(MARKER, marker);
  const lcd = canvasTex(256, 90, (x, w, h) => { x.fillStyle = '#B9D8A2'; x.fillRect(0, 0, w, h); font(x, 64); x.fillStyle = '#22301C'; x.fillText('−30%', w / 2, h / 2 + 5); });
  const calc = prop('calc', B.elL, 0, -.34, 0, 90, 0, 0); part(CALC, calc).position.z = -.86; const lcdM = plane(calc, 1.1, .38, lcd, 0, .58, -.97); // 擋在拳頭前面
  const scis = prop('scissors', B.haR, 0, -.3, -.1, 0, 0, 180), blades = [-1, 1].map(s => { const b = new THREE.Group(); scis.add(b); part(BLADE(s), b); b.position.z = s * .05; return b; });
  part([[.2, .2, .3, 0, .18, 0, '#F4B93A']], scis); scis.scale.setScalar(1.3);
  const hstamp = prop('stamp', B.haR, 0, -.1, 0); part(HSTAMP, hstamp);

  /* 低面數版：被 RTX 減面之後只剩兩個方塊 */
  const low = new THREE.Group(); low.visible = false; g.add(low);
  part(LOW, low);
  const lowFace = canvasTex(64, 64, x => { x.fillStyle = SK; x.fillRect(0, 0, 64, 64); x.fillStyle = '#1B1820'; x.fillRect(12, 18, 10, 12); x.fillRect(42, 18, 10, 12); x.fillRect(18, 44, 28, 6); }, true);
  plane(low, 1.98, 1.88, lowFace, 0, 3.0, -1.16);

  /* ---------- 姿勢 ---------- */
  const rig = makeRig(root, B);
  rig.def({
    zero: {},
    // 第一型態：挺肚子、手叉腰、手機舉著
    idle: { torso: [7, -14, 0], head: [2, 14, 0], uaR: [-14, 0, 44], elR: [70, 0, -50], uaL: [34, 0, -12], elL: [70, 0, 0], thR: [-12, 0, 6], knR: [-6], ftR: [16], thL: [18, 0, -6], knL: [-14], ftL: [-2] },
    point: { torso: [-16, -26, 0], head: [6, 18, 6], uaL: [108, 14, 0], elL: [0], uaR: [-20, 0, 40], elR: [76, 0, -50], thL: [34, 0, -4], knL: [-26], ftL: [-6], thR: [-26, 0, 6], knR: [-10], ftR: [30], at: [.16, -.03, 0] },
    laugh: { torso: [22, -10, 0], head: [26, 10, 0], uaL: [10, 0, -34], elL: [70], uaR: [30, 0, 20], elR: [100, 0, -30], thL: [16, 0, -6], knL: [-16], thR: [-14, 0, 8], knR: [-10], ftR: [20], at: [-.12, 0, 0] },
    up1: { torso: [26, -30, 0], head: [-12, 26, 0], uaL: [186, 0, -8], elL: [34], uaR: [150, 0, 16], elR: [60], thL: [40, 0, -4], knL: [-52], ftL: [10], thR: [-14, 0, 6], knR: [-22], ftR: [30], at: [-.3, .02, 0] },
    slam: { torso: [-58, 16, 0], head: [30, -6, 0], uaL: [98, 0, 6], elL: [0], uaR: [30, 0, 24], elR: [40], thL: [62, 0, -6], knL: [-70], ftL: [6], thR: [-44, 0, 8], knR: [-20], ftR: [50], at: [.62, -.26, 0] },
    slamR: { torso: [-46, 10, 0], head: [22, -4, 0], uaL: [84, 0, 2], elL: [6], uaR: [24, 0, 24], elR: [50], thL: [54, 0, -6], knL: [-62], ftL: [6], thR: [-38, 0, 8], knR: [-20], ftR: [44], at: [.56, -.2, 0] },
    draw: { torso: [-4, 22, 0], head: [8, -10, 0], uaR: [104, -10, 0], elR: [10], uaL: [20, 0, -26], elL: [96], thR: [16, 0, 6], knR: [-14], thL: [-14, 0, -6], knL: [-8], ftL: [16] },
    push: { torso: [-30, 0, 0], head: [16, 0, 0], uaR: [120, 0, 8], elR: [2], uaL: [120, 0, -8], elL: [2], thL: [44, 0, -6], knL: [-36], thR: [-34, 0, 6], knR: [-8], ftR: [36], at: [.4, -.08, 0] },
    snap: { torso: [8, -22, 0], head: [10, 18, 8], uaL: [150, 0, -20], elL: [30], uaR: [-14, 0, 40], elR: [74, 0, -50], thR: [-10, 0, 6], ftR: [10], thL: [12, 0, -6], knL: [-10] },
    crouch: { torso: [-48, 0, 0], head: [34, 0, 0], uaR: [-54, 0, 26], elR: [46], uaL: [-54, 0, -26], elL: [46], thL: [66, 0, -6], knL: [-84], ftL: [18], thR: [-24, 0, 8], knR: [-46], ftR: [56], at: [-.36, -.24, 0] },
    ram: { torso: [-56, 0, 0], head: [26, 0, 0], uaR: [-64, 0, 34], elR: [30], uaL: [-64, 0, -34], elL: [30], at: [.3, -.06, 0] },
    // 受擊與倒地
    hitA: { torso: [26, 14, 6], head: [26, -14, 10], uaR: [46, 0, 40], elR: [30], uaL: [50, 0, -46], elL: [40], thR: [-20, 0, 8], knR: [-8], ftR: [26], thL: [20, 0, -8], knL: [-20], at: [-.16, 0, 0] },
    hitB: { torso: [14, -30, -10], head: [18, -30, -14], uaR: [30, 0, 54], elR: [30], uaL: [20, 0, -40], elL: [30], thR: [-20, 0, 8], knR: [-8], ftR: [26], thL: [20, 0, -8], knL: [-20], at: [-.12, 0, 0] },
    hitUp: { torso: [38, 0, 0], head: [44, 0, 0], uaR: [100, 0, 60], elR: [20], uaL: [100, 0, -60], elL: [20], thR: [14, 0, 10], knR: [-30], ftR: [-20], thL: [36, 0, -10], knL: [-40], ftL: [-20], at: [-.3, .5, 0], rot: [14, 0, 0] },
    dizzy: { torso: [-12, 0, 0], head: [-14, 0, 12], uaR: [8, 0, 18], elR: [10], uaL: [8, 0, -18], elL: [10], thR: [-8, 0, 10], knR: [-16], ftR: [24], thL: [22, 0, -10], knL: [-34], ftL: [12], at: [0, -.05, 0] },
    trip: { torso: [-10, 0, 0], head: [40, 0, 0], uaR: [160, 0, 34], elR: [10], uaL: [160, 0, -34], elL: [10], thR: [-30, 0, 8], knR: [-50], ftR: [-20], thL: [-16, 0, -8], knL: [-70], ftL: [-20], at: [.6, .7, 0], rot: [-52, 0, 0] },
    flat: { torso: [2, 0, 0], head: [22, 0, 0], uaR: [172, 0, 44], elR: [10], uaL: [172, 0, -44], elL: [10], thR: [-4, 0, 10], knR: [-8], ftR: [-40], thL: [-4, 0, -10], knL: [-20], ftL: [-40], at: [-.7, .95, 0], rot: [-90, 0, 0] },
    getup: { torso: [-60, 0, 0], head: [30, 0, 0], uaR: [70, 0, 10], elR: [10], uaL: [70, 0, -10], elL: [10], thR: [10, 0, 6], knR: [-110], ftR: [-30], thL: [80, 0, -6], knL: [-90], ftL: [10], at: [0, -.46, 0] },
    // 跪、站、結局
    kneel: { torso: [-24, 0, 0], head: [10, 0, 0], uaR: [16, 0, 14], elR: [20], uaL: [16, 0, -14], elL: [20], thR: [8, 0, 6], knR: [-98], ftR: [-50], thL: [8, 0, -6], knL: [-98], ftL: [-50], at: [0, -.5, 0] },
    sign1: { torso: [-20, -14, 0], head: [22, 10, 0], uaR: [150, 0, 6], elR: [40], uaL: [50, 0, -10], elL: [10], thR: [8, 0, 6], knR: [-98], ftR: [-50], thL: [8, 0, -6], knL: [-98], ftL: [-50], at: [0, -.5, 0] },
    sign2: { torso: [-46, 14, 0], head: [44, -8, 0], uaR: [62, 0, 0], elR: [2], uaL: [50, 0, -14], elL: [6], thR: [8, 0, 6], knR: [-98], ftR: [-50], thL: [8, 0, -6], knL: [-98], ftL: [-50], at: [0, -.5, 0] },
    look: { torso: [4, 0, 0], head: [16, 10, 0], uaR: [10, 0, 14], elR: [30], uaL: [30, 0, -14], elL: [30], thR: [8, 0, 6], knR: [-98], ftR: [-50], thL: [8, 0, -6], knL: [-98], ftL: [-50], at: [0, -.5, 0] },
    coat1: { torso: [-10, 0, 0], head: [-10, 0, 0], uaR: [30, 0, 30], elR: [110, 0, -60], uaL: [30, 0, -30], elL: [110, 0, 60], thR: [-8, 0, 8], ftR: [8], thL: [8, 0, -8], ftL: [-8] },
    coat2: { torso: [20, 0, 0], head: [22, 0, 0], uaR: [-30, 0, 84], elR: [10], uaL: [-30, 0, -84], elL: [10], thR: [-20, 0, 12], ftR: [18], thL: [20, 0, -12], knL: [-10], ftL: [-10], at: [0, .06, 0] },
    specs: { torso: [-8, -14, 0], head: [-8, 10, 0], uaL: [100, 0, 14], elL: [120, 0, 0], uaR: [-8, 0, 20], elR: [40], thR: [-8, 0, 8], ftR: [8], thL: [8, 0, -8], ftL: [-8] },
    // 第二型態：駝背、計算機當盾
    idle2: { torso: [-20, -16, 0], head: [16, 14, 0], uaL: [58, 26, -6], elL: [44], uaR: [10, 0, 22], elR: [74], thR: [-18, 0, 8], knR: [-16], ftR: [34], thL: [28, 0, -8], knL: [-36], ftL: [8], at: [0, -.07, 0] },
    guard: { torso: [-26, 16, 0], head: [22, -14, 0], uaL: [96, 20, 0], elL: [10], uaR: [-10, 0, 26], elR: [80], thR: [-30, 0, 8], knR: [-24], ftR: [54], thL: [42, 0, -8], knL: [-50], ftL: [8], at: [.1, -.14, 0] },
    bash1: { torso: [4, -44, 0], head: [6, 34, 0], uaL: [40, -30, -30], elL: [70], uaR: [20, 0, 26], elR: [80], thR: [-6, 0, 8], knR: [-30], ftR: [36], thL: [30, 0, -8], knL: [-46], ftL: [16], at: [-.3, -.08, 0] },
    bash2: { torso: [-34, 40, 0], head: [20, -28, 0], uaL: [124, 10, 0], elL: [0], uaR: [-40, 0, 30], elR: [70], thR: [-44, 0, 8], knR: [-8], ftR: [48], thL: [56, 0, -8], knL: [-54], ftL: [-2], at: [.7, -.16, 0] },
    cut1: { torso: [14, 34, 0], head: [2, -26, 0], uaR: [120, 0, 40], elR: [30], uaL: [70, 0, -34], elL: [60], thR: [-10, 0, 8], knR: [-30], ftR: [40], thL: [44, 0, -8], knL: [-50], ftL: [6], at: [-.34, -.1, 0] },
    cut2: { torso: [-40, 22, 0], head: [28, -16, 0], uaR: [132, 0, -6], elR: [0], uaL: [110, 0, 10], elL: [20], thR: [-50, 0, 8], knR: [-8], ftR: [50], thL: [62, 0, -8], knL: [-58], ftL: [-4], at: [1.0, -.24, 0] },
    stamp1: { torso: [18, 10, 0], head: [20, -10, 0], uaR: [186, 0, 12], elR: [16], uaL: [30, 0, -30], elL: [70], thR: [-8, 0, 8], knR: [-10], ftR: [18], thL: [16, 0, -8], knL: [-16], at: [-.1, .05, 0] },
    stamp2: { torso: [-50, 10, 0], head: [30, -6, 0], uaR: [84, 0, 4], elR: [4], uaL: [-20, 0, -36], elL: [50], thR: [-34, 0, 8], knR: [-24], ftR: [50], thL: [54, 0, -8], knL: [-66], ftL: [10], at: [.3, -.24, 0] },
    toss1: { torso: [24, -34, 0], head: [2, 30, 0], uaR: [-60, 0, 30], elR: [40], uaL: [90, 0, -10], elL: [20], thR: [-6, 0, 8], knR: [-30], ftR: [36], thL: [50, 0, -8], knL: [-50], ftL: [-6], at: [-.24, 0, 0] },
    toss2: { torso: [-36, 34, 0], head: [20, -26, 0], uaR: [130, 0, 4], elR: [4], uaL: [-20, 0, -30], elL: [40], thR: [-40, 0, 8], knR: [-10], ftR: [46], thL: [48, 0, -8], knL: [-44], ftL: [-4], at: [.34, -.1, 0] },
    clap: { torso: [6, 0, 0], head: [16, 0, 0], uaR: [168, 0, -24], elR: [20], uaL: [168, 0, 24], elL: [20], thR: [-8, 0, 8], ftR: [8], thL: [8, 0, -8], ftL: [-8] },
    sit: { torso: [10, 0, 0], head: [6, 0, 0], uaR: [40, 0, 24], elR: [40], uaL: [40, 0, -24], elL: [40], thR: [86, 0, 12], knR: [-84], ftR: [-2], thL: [86, 0, -12], knL: [-84], ftL: [-2], at: [-.1, .5, 0] },
    plop: { torso: [-30, 0, 0], head: [30, 0, 0], uaR: [90, 0, 50], elR: [10], uaL: [90, 0, -50], elL: [10], thR: [100, 0, 24], knR: [-20], ftR: [0], thL: [100, 0, -24], knL: [-20], at: [0, -.62, 0] },
    phone: { torso: [2, -10, 0], head: [-14, 14, 0], uaL: [44, 0, -4], elL: [96], uaR: [-10, 0, 30], elR: [60, 0, -40], thR: [-10, 0, 6], ftR: [10], thL: [10, 0, -6], knL: [-6] },
  });
  rig.track('smash', [[0, 'idle'], [.16, 'crouch', 's'], [.44, 'up1', 'b'], [.6, 'up1', 'l'], [.68, 'slam', 'o'], [1.0, 'slamR', 's'], [1.4, 'idle', 's']]);
  rig.track('bash', [[0, 'idle2'], [.3, 'bash1', 'b'], [.5, 'bash1', 'l'], [.57, 'bash2', 'o'], [.85, 'bash2', 'l'], [1.2, 'idle2', 's']]);
  rig.track('cut', [[0, 'idle2'], [.35, 'cut1', 'b'], [.65, 'cut1', 'l'], [.73, 'cut2', 'o'], [1.1, 'cut2', 'l'], [1.5, 'idle2', 's']]);
  rig.track('stamp', [[0, 'idle2'], [.25, 'stamp1', 'b'], [.6, 'stamp1', 'l'], [.68, 'stamp2', 'o'], [.9, 'stamp2', 'l'], [1.1, 'idle2', 's']]);
  rig.track('toss', [[0, 'idle2'], [.32, 'toss1', 'b'], [.45, 'toss1', 'l'], [.53, 'toss2', 'o'], [.72, 'toss2', 'l'], [.9, 'idle2', 's']]);
  rig.track('pie', [[0, 'idle'], [.18, 'draw', 'o'], [.85, 'draw', 'l'], [1.0, 'crouch', 's'], [1.12, 'push', 'o'], [1.4, 'push', 'l'], [1.7, 'idle', 's']]);
  rig.track('trip', [[0, 'ram'], [.24, 'trip', 'o'], [.46, 'flat', 'i'], [1.9, 'flat', 'l'], [2.25, 'getup', 's'], [2.6, 'idle', 's']]);
  rig.track('launch', [[0, 'hitA'], [.1, 'hitUp', 'o'], [.36, 'hitUp', 'l'], [.6, 'hitA', 's']]);

  /* ---------- 表情 ---------- */
  const F = { jaw: 1, brow: 0, bx: 0, by: 0, lid: 0 }, want = { jaw: 1, brow: 0, bx: 0, by: 0, lid: 0 };
  const face = {
    set(o) { want.jaw = o.jaw ?? .25; want.brow = o.brow ?? 12; want.bx = o.x ?? 0; want.by = o.y ?? 0; want.lid = o.lid ?? 0; const x = !!o.dead; for (let i = 0; i < 2; i++) { xeyes[i].visible = x; pupils[i].visible = !x; } anger.visible = !!o.angry; },
    jaw(v) { want.jaw = v; },
    update(dt) {
      F.jaw = damp(F.jaw, want.jaw, 30, dt); for (const k of ['brow', 'bx', 'by', 'lid']) F[k] = damp(F[k], want[k], 18, dt);
      jaw.position.y = (1 - F.jaw) * .56;
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1;
        brows[i].rotation.z = s * F.brow * D2R; brows[i].position.y = 3.8 - hy - Math.max(0, F.brow) * .004 + (F.brow < 0 ? .07 : 0);
        pupils[i].position.set(s * .42 + F.bx * .14, 3.49 - hy + F.by * .09, -1.26 - hz);
        lids[i].scale.y = Math.max(.001, F.lid); lids[i].visible = F.lid > .04;
      }
    },
  };
  face.set({});

  let look = 0;
  const api = {
    g, root, rig, B, face, hands, props, blades, low, comb, glareM, texts: [lcdM, phoneM],
    get look() { return look; },
    setLook(n) { look = n; looks[0].forEach(m => { m.visible = n === 0; }); looks[1].forEach(m => { m.visible = n === 1; }); },
    show(...names) { for (const n in props) props[n].visible = names.includes(n); },
    scissor(open) { blades[0].rotation.z = open * .55; blades[1].rotation.z = -open * .55; },
    setLow(b) { low.visible = b; root.visible = !b; },
    // 把目前姿勢壓成一個幾何（分身用，一個 draw call）
    bake() {
      g.updateMatrixWorld(true);
      const inv = g.matrixWorld.clone().invert(), M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), v = new THREE.Vector3(), out = { position: [], normal: [], color: [], aF: [], aE: [] }, idx = [];
      root.traverse(o => {
        if (!o.isMesh || o.material !== MBfix) return;
        for (let q = o; q && q !== g; q = q.parent) if (!q.visible) return;
        M.multiplyMatrices(inv, o.matrixWorld); N3.getNormalMatrix(M);
        const a = o.geometry.attributes, base = out.position.length / 3;
        for (let i = 0; i < a.position.count; i++) {
          v.fromBufferAttribute(a.position, i).applyMatrix4(M); out.position.push(v.x, v.y, v.z);
          v.fromBufferAttribute(a.normal, i).applyMatrix3(N3).normalize(); out.normal.push(v.x, v.y, v.z);
        }
        for (const k of ['color', 'aF', 'aE']) for (const q of a[k].array) out[k].push(q);
        for (const i of o.geometry.index.array) idx.push(i + base);
      });
      const r = new THREE.BufferGeometry();
      for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['aF', 4], ['aE', 1]]) r.setAttribute(k, new THREE.Float32BufferAttribute(out[k], n));
      r.setIndex(idx);
      return r;
    },
    part, // 給分身加料用
    dispose() { own.forEach(q => q.dispose()); g.traverse(o => { if (o.isMesh && o.material !== MBfix) { o.material.map?.dispose(); o.material.dispose(); } }); },
  };
  api.setLook(0); api.show('phone');
  rig.pose('idle'); rig.apply();
  return api;
}

/* ---------- AI 生成的分身：每秒 6 格的定格動畫，各有破綻 ---------- */
export function buildClones(bo) {
  const MJ = MBfix.clone(); MJ.onBeforeCompile = MBfix.onBeforeCompile; MJ.customProgramCacheKey = MBfix.customProgramCacheKey;
  const flaws = [
    { // 沒拿手機，手掌張開給你數
      name: '領帶綁在頭上、六根手指',
      make() {
        const t = bo.part([...moved(TIE1, .62, 1.72, -1.2), [2.2, .2, 1.84, 0, 1.76, -.24, TIE2]], bo.B.head), f = bo.part([rb(.12, .5, .15, .32, -.5, 0, 0, 0, -20, SK), rb(.12, .5, .15, -.34, -.5, 0, 0, 0, 20, SK)], bo.B.haL);
        bo.B.tie.visible = false; bo.show(); bo.hands.L('open');
        return () => { t.removeFromParent(); f.removeFromParent(); bo.B.tie.visible = true; };
      },
    },
    { // 手機螢幕是空白的
      name: '三隻手、耳朵長在頭頂',
      make() {
        const a = new THREE.Group(); a.position.set(-.1, .75, -.62); a.rotation.set(1.2, .3, -.5); bo.B.torso.add(a); bo.part([...UARM1, ...moved(FARM1, 0, -.52, 0), ...moved(OPEN(-1), 0, -1.04, 0)], a);
        const e = bo.part([[.5, .66, .2, 0, 2.3, -.3, SK2], [.26, .34, .24, 0, 2.3, -.3, SK]], bo.B.head), s = bo.part([[.8, 1.36, .02, 0, 0, -.39, '#9FE4F2', .5]], bo.props.phone);
        bo.show('phone'); bo.hands.L('fist'); bo.props.phone.scale.setScalar(.8); bo.props.phone.position.y = -.3; bo.props.phone.rotation.set(Math.PI * .5, 0, 0);
        return () => { a.removeFromParent(); e.removeFromParent(); s.removeFromParent(); };
      },
    },
  ];
  const frames = ['idle', 'laugh', 'up1', 'slam'];
  return flaws.map(f => {
    const undo = f.make(), geo = {};
    for (const n of frames) { bo.rig.pose(n); bo.rig.clear(); bo.rig.apply(); geo[n] = bo.bake(); }
    undo(); bo.hands.L('fist'); bo.show('phone');
    const g = new THREE.Group(), m = mesh(geo.idle, MJ), noise = new THREE.Mesh(geo.idle, new THREE.MeshBasicMaterial({ color: '#19F0FF', side: THREE.BackSide, transparent: true, opacity: .85 }));
    m.receiveShadow = false; noise.scale.setScalar(1.025);
    g.add(m, noise); g.visible = false; g.scale.setScalar(BS);
    return { name: f.name, g, m, noise, geo, pose(n) { m.geometry = noise.geometry = geo[n]; }, dispose() { for (const n in geo) geo[n].dispose(); noise.material.dispose(); } };
  });
}
