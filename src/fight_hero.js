// 格鬥關的主角：沿用 hero.js 的骨架，加上格鬥姿勢、電源線、被退回後的替代裝備（舊電扇、破襪子）。
import { THREE, MBfix, boxes, mesh } from './engine.js';
import { hero, R, MH } from './hero.js';
import { makeRig } from './fight_rig.js';

export const HS = 1.24; // 主角約 1.95 公尺，拳頭剛好打在老闆肚子上

export function buildFighter() {
  const names = ['pelvis', 'torso', 'head', 'loose', 'thR', 'knR', 'ftR', 'uaR', 'elR', 'thL', 'knL', 'ftL', 'uaL', 'elL'];
  // 記住原本的樣子，離開時還原
  const back = { p: hero.position.clone(), r: hero.rotation.clone(), s: hero.scale.clone(), v: hero.visible, rp: R.root.position.clone(), rr: R.root.rotation.clone(), f: R.face.visible, f2: R.face2.visible, bones: names.map(n => R[n].rotation.clone()) };
  const rig = makeRig(R.root, Object.fromEntries(names.map(n => [n, R[n]])));

  /* ---------- 替代裝備 ---------- */
  const own = [], part = (list, parent) => { const m = mesh(boxes(list), MBfix); m.receiveShadow = false; m.visible = false; parent.add(m); own.push(m); return m; };
  // 紙箱背著一台老電扇；扇面轉向鏡頭，側面也認得出來
  const fan = part([[.7, .6, .34, .02, .26, .25, '#B08A5A'], [.74, .1, .38, .02, .26, .25, '#D9C79A'], [.1, .4, .1, 0, .6, .3, '#8E8A7C']], R.torso), fanHead = new THREE.Group(), blade = new THREE.Group();
  fanHead.position.set(.04, .95, .3); fanHead.rotation.y = -.95; fan.add(fanHead); fanHead.add(blade); blade.position.z = -.06;
  for (const [list, to] of [[[[.84, .84, .06, 0, 0, .03, '#E9E4D6'], [.72, .72, .05, 0, 0, 0, '#3E7FA8'], [.84, .05, .03, 0, 0, -.1, '#E9E4D6'], [.05, .84, .03, 0, 0, -.1, '#E9E4D6']], fanHead], [[[.62, .15, .03, 0, 0, 0, '#F3EFE2'], [.15, .62, .03, 0, 0, 0, '#F3EFE2'], [.16, .16, .06, 0, 0, -.03, '#E2392A']], blade]]) { const m = mesh(boxes(list), MBfix, false); to.add(m); own.push(m); }
  const socks = ['ftR', 'ftL'].map(n => part([[.17, .14, .18, 0, -.03, 0, '#F4F1EA'], [.18, .1, .3, 0, -.08, -.06, '#F4F1EA'], [.185, .03, .19, 0, .02, 0, '#E2392A'], [.07, .05, .05, .04, -.07, -.2, '#EDB088']], R[n]));
  // 舉過頭的拼裝工作站、手上的電源線插頭
  const plug = part([[.16, .13, .2, 0, 0, 0, '#E2392A'], [.03, .09, .03, -.04, .1, 0, '#CFD6DC'], [.03, .09, .03, .04, .1, 0, '#CFD6DC']], R.elR); plug.position.set(0, -.36, 0);

  /* ---------- 姿勢（右手是靠鏡頭那一側） ---------- */
  rig.def({
    zero: {},
    stance: { torso: [-14, 22, 0], head: [10, -16, 0], thR: [-26, 0, 10], knR: [-26], ftR: [40], thL: [40, 0, -8], knL: [-46], ftL: [8], uaR: [30, 0, 18], elR: [112], uaL: [66, 10, -6], elL: [80], at: [0, -.045, 0] },
    walk: { torso: [-18, 18, 0], head: [12, -14, 0], thR: [0, 0, 6], knR: [-20], thL: [0, 0, -6], knL: [-20], uaR: [30, 0, 18], elR: [112], uaL: [62, 10, -6], elL: [84], at: [0, -.02, 0] },
    dash: { torso: [-52, 10, 0], head: [40, -8, 0], thR: [-56, 0, 6], knR: [-20], ftR: [30], thL: [70, 0, -6], knL: [-70], ftL: [10], uaR: [-70, 0, 26], elR: [20], uaL: [-60, 0, -30], elL: [24], at: [.1, -.08, 0] },
    back: { torso: [16, 10, 0], head: [-6, -8, 0], thR: [30, 0, 6], knR: [-60], thL: [56, 0, -6], knL: [-30], ftL: [-10], uaR: [60, 0, 30], elR: [70], uaL: [80, 0, -30], elL: [50], at: [-.06, .03, 0] },
    // 三連段
    jab0: { torso: [-6, -40, 0], head: [6, 34, 0], thR: [-20, 0, 10], knR: [-40], ftR: [46], thL: [36, 0, -8], knL: [-44], uaR: [-34, 0, 26], elR: [122], uaL: [70, 0, -6], elL: [70], at: [-.05, -.06, 0] },
    jab1: { torso: [-26, 36, 0], head: [18, -34, 0], thR: [-52, 0, 8], knR: [-6], ftR: [44], thL: [58, 0, -8], knL: [-54], ftL: [-2], uaR: [116, 0, 0], elR: [0], uaL: [20, 0, -20], elL: [124], at: [.24, -.08, 0] },
    hook0: { torso: [-20, 34, 0], head: [12, -30, 0], thR: [-40, 0, 8], knR: [-20], ftR: [46], thL: [50, 0, -8], knL: [-52], uaR: [40, 0, 16], elR: [116], uaL: [-20, 0, -50], elL: [84], at: [.16, -.08, 0] },
    hook1: { torso: [-26, -56, 0], head: [16, 46, 0], thR: [-46, 0, 8], knR: [-10], ftR: [46], thL: [60, 0, -8], knL: [-58], ftL: [-2], uaR: [10, 0, 30], elR: [124], uaL: [118, 14, 0], elL: [6], at: [.32, -.09, 0] },
    up0: { torso: [-44, -44, 0], head: [30, 36, 0], thR: [-10, 0, 12], knR: [-74], ftR: [70], thL: [66, 0, -10], knL: [-96], ftL: [26], uaR: [-56, 0, 30], elR: [60], uaL: [60, 0, -20], elL: [100], at: [.14, -.17, 0] },
    up1: { torso: [20, 46, 0], head: [30, -30, 0], thR: [-20, 0, 6], knR: [-6], ftR: [-40], thL: [34, 0, -6], knL: [-76], ftL: [-24], uaR: [188, 0, 4], elR: [2], uaL: [-20, 0, -30], elL: [80], at: [.34, .34, 0] },
    up2: { torso: [6, 26, 0], head: [16, -20, 0], thR: [20, 0, 6], knR: [-50], ftR: [-10], thL: [44, 0, -6], knL: [-70], ftL: [-10], uaR: [170, 0, 20], elR: [30], uaL: [10, 0, -30], elL: [70], at: [.3, .2, 0] },
    // 空中
    jump: { torso: [-20, 10, 0], head: [16, -8, 0], thR: [64, 0, 6], knR: [-84], ftR: [-10], thL: [20, 0, -6], knL: [-70], ftL: [-26], uaR: [120, 0, 24], elR: [40], uaL: [130, 0, -24], elL: [40] },
    fall: { torso: [-10, 10, 0], head: [-6, -8, 0], thR: [50, 0, 8], knR: [-40], ftR: [6], thL: [24, 0, -8], knL: [-46], ftL: [6], uaR: [140, 0, 44], elR: [20], uaL: [140, 0, -44], elL: [20] },
    kick: { torso: [10, -24, 0], head: [-6, 14, 0], thR: [96, 0, 0], knR: [0], ftR: [-6], thL: [54, 0, -10], knL: [-124], ftL: [-30], uaR: [-10, 0, 60], elR: [30], uaL: [50, 0, -60], elL: [60], at: [.1, .1, 0], rot: [4, 0, 0] },
    // 電源線掃腿
    sweep0: { torso: [-40, -60, 0], head: [26, 50, 0], thR: [30, 0, 20], knR: [-110], ftR: [60], thL: [70, 0, -20], knL: [-110], ftL: [30], uaR: [20, 0, 70], elR: [40], uaL: [40, 0, -30], elL: [80], at: [0, -.26, 0] },
    sweep1: { torso: [-46, 34, 0], head: [26, -34, 0], thR: [30, 0, 30], knR: [-120], ftR: [70], thL: [96, 0, -10], knL: [-8], ftL: [0], uaR: [96, 0, 0], elR: [4], uaL: [-30, 0, -50], elL: [30], at: [.16, -.31, 0] },
    // 防禦與受擊
    guard: { torso: [-30, 0, 0], head: [24, 0, 0], thR: [-4, 0, 14], knR: [-76], ftR: [60], thL: [70, 0, -12], knL: [-98], ftL: [26], uaR: [92, 24, 10], elR: [96, 0, 0], uaL: [92, -24, -10], elL: [96], at: [-.02, -.2, 0] },
    parry: { torso: [-20, 28, 0], head: [16, -24, 0], thR: [-40, 0, 12], knR: [-20], ftR: [44], thL: [60, 0, -10], knL: [-62], ftL: [2], uaR: [114, 0, 6], elR: [6], uaL: [30, 0, -40], elL: [90], at: [.14, -.12, 0] },
    hurt: { torso: [30, 20, 8], head: [26, -10, 12], thR: [-34, 0, 12], knR: [-20], ftR: [44], thL: [34, 0, -12], knL: [-20], ftL: [-10], uaR: [70, 0, 50], elR: [20], uaL: [80, 0, -50], elL: [30], at: [-.2, -.03, 0] },
    fly: { torso: [-30, 0, 0], head: [-20, 0, 0], thR: [80, 0, 14], knR: [-20], thL: [80, 0, -14], knL: [-30], uaR: [100, 0, 30], elR: [10], uaL: [100, 0, -30], elL: [10], at: [-.2, .5, 0], rot: [40, 0, 0] },
    down: { torso: [0, 0, 0], head: [10, 0, 10], thR: [16, 0, 20], knR: [-10], thL: [10, 0, -20], knL: [-6], uaR: [150, 0, 50], elR: [10], uaL: [160, 0, -60], elL: [10], at: [-.7, .24, 0], rot: [88, 0, 0] },
    rise: { torso: [-56, 0, 0], head: [30, 0, 0], thR: [0, 0, 8], knR: [-110], ftR: [-20], thL: [84, 0, -8], knL: [-90], ftL: [6], uaR: [70, 0, 10], elR: [10], uaL: [76, 0, -10], elL: [20], at: [0, -.22, 0] },
    slip: { torso: [-20, 0, 30], head: [10, 0, -30], thR: [30, 0, 40], knR: [-30], thL: [40, 0, -30], knL: [-60], uaR: [150, 0, 60], elR: [10], uaL: [110, 0, -60], elL: [10], at: [0, -.05, 0] },
    // 必殺
    charge: { torso: [-34, -34, 0], head: [22, 28, 0], thR: [-16, 0, 14], knR: [-66], ftR: [66], thL: [62, 0, -12], knL: [-88], ftL: [22], uaR: [-44, 0, 40], elR: [92], uaL: [50, 0, -30], elL: [110], at: [-.04, -.16, 0] },
    rtx: { torso: [16, 0, 0], head: [26, 0, 0], thR: [-14, 0, 22], knR: [-10], ftR: [20], thL: [14, 0, -22], knL: [-12], uaR: [40, 0, 74], elR: [40, 0, 30], uaL: [40, 0, -74], elL: [40, 0, -30], at: [0, .1, 0] },
    // 輸贏
    win: { torso: [16, 0, 0], head: [24, 0, 0], thR: [-10, 0, 14], ftR: [10], thL: [10, 0, -14], uaR: [176, 0, 24], elR: [6], uaL: [176, 0, -24], elL: [6], at: [0, .02, 0] },
    pant: { torso: [-44, 0, 0], head: [30, 0, 0], thR: [18, 0, 8], knR: [-26], ftR: [8], thL: [18, 0, -8], knL: [-26], ftL: [8], uaR: [66, 0, 10], elR: [12], uaL: [66, 0, -10], elL: [12], at: [0, -.03, 0] },
    beat: { torso: [-50, 0, 0], head: [-30, 0, 0], thR: [10, 0, 10], knR: [-100], ftR: [-60], thL: [10, 0, -10], knL: [-100], ftL: [-60], uaR: [50, 0, 10], elR: [10], uaL: [50, 0, -10], elL: [10], at: [0, -.27, 0] },
    drink: { torso: [14, 0, 0], head: [26, 0, 0], thR: [-14, 0, 10], ftR: [14], thL: [14, 0, -10], uaR: [116, -20, 0], elR: [76], uaL: [-16, 0, -40], elL: [70, 0, 40] },
  });
  rig.track('j1', [[0, 'jab0'], [.05, 'jab0', 'l'], [.085, 'jab1', 'o'], [.17, 'jab1', 'l'], [.34, 'stance', 's']]);
  rig.track('j2', [[0, 'hook0'], [.05, 'hook0', 'l'], [.09, 'hook1', 'o'], [.18, 'hook1', 'l'], [.36, 'stance', 's']]);
  rig.track('up', [[0, 'up0'], [.1, 'up0', 'l'], [.15, 'up1', 'o'], [.27, 'up2', 's'], [.42, 'guard', 'i'], [.56, 'stance', 's']]);
  rig.track('sweep', [[0, 'sweep0'], [.11, 'sweep0', 'l'], [.19, 'sweep1', 'o'], [.34, 'sweep1', 'l'], [.5, 'stance', 's']]);
  rig.track('down', [[0, 'hurt'], [.12, 'fly', 'o'], [.4, 'down', 'i'], [.86, 'down', 'l'], [1.1, 'rise', 's'], [1.3, 'stance', 's']]);

  let shoes = true, pack = true;
  const api = {
    rig, plug, fan,
    scared(b) { R.face.visible = !b; R.face2.visible = b; },
    // 退回裝備：背包→舊電扇、鞋子→破襪子
    setPack(b) { pack = b; fan.visible = !b; },
    setShoes(b) { shoes = b; socks.forEach((m, i) => { m.visible = !b; R[i ? 'ftL' : 'ftR'].children[0].visible = b; }); },
    get pack() { return pack; }, get shoes() { return shoes; },
    tint(v, e = 0) { MH.color.setScalar(v); MH.emissive.setRGB(e, e * .8, e * .35); },
    update(dt, t) { blade.rotation.z += dt * (4 + Math.sin(t * 9) * 3); },
    dispose() {
      api.setShoes(true);
      for (const m of own) { m.removeFromParent(); m.geometry.dispose(); }
      hero.position.copy(back.p); hero.rotation.copy(back.r); hero.scale.copy(back.s); hero.visible = back.v;
      R.root.position.copy(back.rp); R.root.rotation.copy(back.rr); R.root.scale.setScalar(1);
      R.face.visible = back.f; R.face2.visible = back.f2;
      names.forEach((n, i) => { R[n].rotation.copy(back.bones[i]); R[n].scale.setScalar(1); });
      MH.color.setScalar(1); MH.emissive.setScalar(0);
    },
  };
  rig.pose('stance'); rig.apply();
  return api;
}
