// 格鬥關的姿勢系統。姿勢＝{ 骨頭:[x,y,z 度], at:[前,上,側 公尺], rot:[x,y,z 度] }，沒寫的骨頭回到 0。
// 招式是一串關鍵格：[[秒, 姿勢, 緩動], …]。全部先攤平成 Float32Array，播放時不配置記憶體。
import { THREE, D2R } from './engine.js';

const EASE = {
  l: k => k,
  s: k => k * k * (3 - 2 * k),
  i: k => k * k * k,                                   // 蓄力：慢→快
  o: k => 1 - (1 - k) ** 3,                            // 出招：快→慢
  b: k => { const c = 1.9, q = k - 1; return 1 + (c + 1) * q * q * q + c * q * q; }, // 衝過頭再回來
};

export function makeRig(root, bones) {
  const names = Object.keys(bones), N = names.length, SIZE = N * 3 + 6;
  const cur = new Float32Array(SIZE), tmp = new Float32Array(SIZE), add = new Float32Array(SIZE);
  const slot = Object.fromEntries(names.map((n, i) => [n, i * 3]));
  slot.at = N * 3; slot.rot = N * 3 + 3;

  const pack = p => {
    const a = new Float32Array(SIZE);
    for (const k in p) { const i = slot[k]; if (i === undefined) throw Error('沒有這根骨頭 ' + k); a[i] = p[k][0] || 0; a[i + 1] = p[k][1] || 0; a[i + 2] = p[k][2] || 0; }
    return a;
  };
  const poses = {}, tracks = {};
  function sample(track, t) { // 結果寫進 tmp
    let i = 0;
    while (i < track.length - 1 && t >= track[i + 1][0]) i++;
    const A = track[i], B = track[i + 1];
    if (!B) { tmp.set(A[1]); return; }
    const k = EASE[B[2] || 's'](Math.min(1, Math.max(0, (t - A[0]) / (B[0] - A[0]))));
    for (let j = 0; j < SIZE; j++) tmp[j] = A[1][j] + (B[1][j] - A[1][j]) * k;
  }
  return {
    bones, cur, poses,
    def(list) { for (const k in list) poses[k] = pack(list[k]); },
    // 一個姿勢加上修改，做出變化版
    vary(name, from, p) { const a = pack(p); const b = poses[from].slice(); for (const k in p) { const i = slot[k]; b[i] = a[i]; b[i + 1] = a[i + 1]; b[i + 2] = a[i + 2]; } poses[name] = b; },
    track(name, list) { tracks[name] = list.map(([t, p, e]) => { if (!poses[p]) throw Error('沒有姿勢 ' + p); return [t, poses[p], e]; }); },
    has: n => !!tracks[n],
    length: n => tracks[n][tracks[n].length - 1][0],
    // 往某個姿勢／招式的第 t 秒靠過去；k 越大越黏
    pose(name, k = 1) { const p = poses[name]; for (let j = 0; j < SIZE; j++) cur[j] += (p[j] - cur[j]) * k; },
    play(name, t, k = 1) { sample(tracks[name], t); for (let j = 0; j < SIZE; j++) cur[j] += (tmp[j] - cur[j]) * k; },
    // 疊加：呼吸、走路、發抖。每格 clear 一次
    clear() { add.fill(0); },
    add(bone, x = 0, y = 0, z = 0) { const i = slot[bone]; add[i] += x; add[i + 1] += y; add[i + 2] += z; },
    apply() {
      for (let n = 0; n < N; n++) { const r = bones[names[n]].rotation, i = n * 3; r.set((cur[i] + add[i]) * D2R, (cur[i + 1] + add[i + 1]) * D2R, (cur[i + 2] + add[i + 2]) * D2R); }
      const a = slot.at, r = slot.rot;
      root.position.set(cur[a + 2] + add[a + 2], cur[a + 1] + add[a + 1], -(cur[a] + add[a]));
      root.rotation.set((cur[r] + add[r]) * D2R, (cur[r + 1] + add[r + 1]) * D2R, (cur[r + 2] + add[r + 2]) * D2R);
    },
  };
}

// 帶角度的方塊（給 boxes 用）
const Q = new THREE.Quaternion(), E = new THREE.Euler();
export const rb = (sx, sy, sz, x, y, z, rx, ry, rz, hex) => { Q.setFromEuler(E.set(rx * D2R, ry * D2R, rz * D2R)); return [sx, sy, sz, x, y, z, Q.x, Q.y, Q.z, Q.w, hex]; };
export const moved = (list, x, y, z) => list.map(b => { b = b.slice(); b[3] += x; b[4] += y; b[5] += z; return b; });
