// 別的部門還沒交件時的替身：灰盒的關卡與廠房。levels.js／themes.js 就位後不會用到。
import { THREE, decor, track, rep, xf, blockMat, cadMat, MB16, MCmag, FLOOR, H, rnd } from './engine.js';
import { G } from './state.js';

const CH = {
  A: [[0, 'h', -1], [0, 'r', 0], [0, 'k', 1], [15, 'b3', 0], [30, 'r', 1], [30, 'h', 0], [30, 'k', -1]],
  B: [[2, 'x', 0], [2, 'c', 1], [2, 'c', -1], [20, 'h', -1], [20, 'h', 0], [20, 'h', 1], [34, 'r', -1], [34, 'r', 0], [34, 'k', 1]],
  C: [[6, 'wl', 0], [13, 'r', -1], [13, 'c', 0], [13, 'r', 1], [12, 'o', -9], [34, 'b3', 0]],
  D: [[0, 'b2', -.5], [0, 'r', 1], [16, 'h', 0], [16, 'c', -1], [16, 'c', 1], [32, 'x', 1], [32, 'r', 0], [32, 'k', -1]],
  E: [[0, 'r', 0], [0, 'c', 1], [0, 'k', -1], [14, 'c', -1], [14, 'r', 0], [14, 'k', 1], [28, 'r', 1], [28, 'c', 0], [28, 'o', -1]],
  F: [[4, 'x', -1], [4, 'x', 0], [4, 'x', 1], [24, 'h', -1], [24, 'h', 0], [24, 'h', 1], [36, 'b3', 0]],
  G: [[2, 'k', 0], [10, 'k', 1], [18, 'k', 0], [26, 'k', -1], [30, 'o', 0]],
  W: [[4, 'wr', 0], [11, 'c', -1], [11, 'r', 0], [11, 'c', 1], [10, 'o', 9], [27, 'h', 0], [27, 'r', -1], [27, 'h', 1]],
};
const TUT = [[34, 'r', 0, 'lr'], [58, 'h', -1], [58, 'h', 0, 'up'], [58, 'h', 1], [82, 'b3', 0, 'dn'], [108, 'x', 0, 'fx'], [108, 'c', -1], [108, 'c', 1], [130, 'k', 1], [140, 'wr', 0, 'wl'], [148, 'r', -1], [148, 'c', 0], [148, 'r', 1]];
const SEQ = 'AGBCEDGWFABDC'.split(''), SP = 44, T0 = 172, LEN = T0 + SEQ.length * SP + 30;
const items = [...TUT, ...SEQ.flatMap((c, i) => CH[c].map(o => [T0 + i * SP + o[0], ...o.slice(1)]))].sort((a, b) => a[0] - b[0]);

export const LEVELS = [{ id: 'l1', time: '08:55', name: 'STEP by STEP', sub: '收檔、減面', theme: 'factory', music: 'l1', tutorial: true, v0: 10, v1: 13.5, drain: 1.25, items, bossAt: [T0 + SP, T0 + SP * 6 - 6, LEN - 130], len: LEN, lines: {} }];
export const daily = () => ({ ...LEVELS[0], id: 'daily', tutorial: false, name: '今日客戶需求' });

let floorB, floorC;
export const THEMES = {
  factory: {
    sky: '#CFE0F5', fog: [34, 104], hemi: ['#DCEBFF', '#C9B48E', 1.75], sun: { color: '#FFEBC4', intensity: 3.1, offset: [-7, 17, 9] }, exposure: 1.16,
    build() {
      rep(track, G.belt, G.beltC, 8, 15, () => [0, 0, 0, 1], { mat: MB16, len: 8 });
      rep(decor, G.wall, G.wallC, 6, 20, () => [0, 0, 0, 1], { mat: MB16, len: 6 });
      rep(decor, G.trussB, null, 6, 9, () => [0, 0, 0, 1], { mat: MB16, shadow: true });
      for (const s of [-1, 1]) {
        const grp = k => ((k % 9) + 9) % 9;
        rep(decor, G.rack0, G.rackC, 1.12, 96, k => grp(k + (s > 0 ? 4 : 0)) < 5 && rnd(k * 3 + s) > .5 ? [s * 6.6, FLOOR, -s * H, 1.12] : null, { far: true });
        rep(decor, G.rack1, G.rackC, 1.12, 96, k => grp(k + (s > 0 ? 4 : 0)) < 5 && rnd(k * 3 + s) <= .5 ? [s * 6.6, FLOOR, -s * H, 1.12] : null, { far: true });
        rep(decor, xf(G.robot, 1), G.robotC, 1.12 * 9, 11, k => [s * 5.6, FLOOR, s * (H - .3 + rnd(k + s) * .5), 1.5, s > 0 ? -2.0 : -7.0], { shadow: true, far: true });
      }
      rep(decor, G.amr2, null, 17, 7, k => [(k % 2 ? 1 : -1) * 4.4, FLOOR, 0, 1.1, 3], { shadow: true });
      rep(decor, G.fork, null, 41, 4, k => [(k % 2 ? 1 : -1) * 8.6, FLOOR, .6, 1.1, -6], { far: true });
      rep(decor, new THREE.BufferGeometry(), G.robotC, 23, 5, k => [(k % 2 ? 1 : -1) * 8.4, FLOOR, k, 1.7, 0], { matC: MCmag, recv: false, far: true });
      const fl = new THREE.PlaneGeometry(44, 150).rotateX(-H);
      floorB = new THREE.Mesh(fl, blockMat({ floor: true })); floorC = new THREE.Mesh(fl, cadMat({ floor: true, wire: '#5A6CA0' }));
      floorB.receiveShadow = true;
      track.add(floorB, floorC);
    },
    update(dt, s) { const sn = Math.floor(s / 2) * 2; floorB.position.set(0, FLOOR, -sn - 50); floorC.position.set(0, FLOOR - .01, -sn - 50); },
    dispose() { floorB.material.dispose(); floorC.material.dispose(); },
  },
};
export const FINALES = {};

// 格鬥關替身：五秒後自動贏，按減面鍵加分
export const FIGHT = {
  done: null, result: null,
  start() { this.t = 0; this.done = null; this.result = { score: 1000, fps: 60, parry: 0, combo: 0, hits: 0 }; },
  update(dt) { this.t += dt; if (this.t > 5) this.done = 'win'; },
  camera() { },
  input(k, down) { if (k === 'f' && down) this.result.score += 100; },
  dispose() { },
};
