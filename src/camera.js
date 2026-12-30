// 主鏡頭：標題、選角、開場回頭、跑步跟拍、結尾繞拍。跟拍數值凍結。
import { THREE, cam, clamp, lerp, damp, ez } from './engine.js';
import { S, P } from './state.js';

const V3 = THREE.Vector3, cp = new V3(0, 3, 6), cl = new V3(0, 1, -6);
export const pick = { a: .4, to: .4, drag: false, thumbs: null }; // 選角畫面的轉盤角度
const jitter = k => (Math.random() - .5) * k;

function selectShot(dt) {
  const wide = innerWidth > 760, a = pick.a = damp(pick.a, pick.to, 5, dt);
  pick.to += pick.drag ? 0 : dt * .55;
  cam.layers.disable(1);
  cam.position.set(Math.sin(a) * 3.7, 1.55, -S.s - Math.cos(a) * 3.7); cam.lookAt(0, 1.0, -S.s);
  cam.fov = wide ? 44 : 58;
  cam.setViewOffset(innerWidth, innerHeight, wide ? -innerWidth * .2 : 0, wide ? 0 : innerHeight * .24, innerWidth, innerHeight);
  cp.set(0, P.ch, P.cd);
}
function titleShot() {
  const wide = cam.aspect > 1.1;
  cam.position.set((wide ? .5 : .2) + Math.sin(S.t * .3) * .25, .95, -S.s - 4.1); cam.lookAt(wide ? 1.55 : .2, 1.75, -S.s + 1);
  cam.fov = wide ? 52 : 72;
  cam.layers.enable(1);
  cp.set(0, P.ch, P.cd); cl.set(0, 1, -6);
}
function endShot(dt) { // 繞到前面，看老闆和主角
  const win = S.mode === 'fin', e = ez(clamp(S.endT / .9, 0, 1)), a = lerp(0, win ? Math.PI * .97 : Math.PI * .84, e);
  const r = lerp(P.cd, win ? 6.2 : 5.4, e), cx = win ? (S.x > 0 ? S.x - 1.1 : S.x + 1.1) : S.x;
  cam.layers.enable(1);
  cam.position.set(cx + Math.sin(a) * r, lerp(P.ch, 1.5, e), -S.s + Math.cos(a) * r);
  cam.lookAt(win ? cx : cx - .75 * e, win ? lerp(1.35, 1.5, e) : lerp(1.35, 2.1, e), -S.s + (win ? 0 : .8));
  cam.fov = damp(cam.fov, 52, 4, dt);
}
function introShot() { // 先看老闆，再甩回主角背後。回傳 true＝還在演
  S.lead = 16;
  const k = ez(clamp((1.15 - S.introT) / .5, 0, 1));
  if (k >= .98) return false;
  const a = lerp(Math.PI * .93, 0, k), r = lerp(2.6, P.cd, k), j = S.shake * S.shake * .5;
  cam.layers.enable(1);
  cam.position.set(Math.sin(a) * r + jitter(j), lerp(1.15, P.ch, k) + jitter(j), -S.s + Math.cos(a) * r);
  cam.lookAt(lerp(.45, 0, k), lerp(2.0, .95, k), -S.s + lerp(1.5, -6, k));
  cam.fov = lerp(62, P.fov, k);
  if (k > .4) cam.layers.disable(1);
  cp.set(0, P.ch, P.cd);
  return true;
}
function followShot(dt) {
  cp.x = damp(cp.x, S.x * .62, 1 / .12, dt);
  cp.y = damp(cp.y, P.ch + S.y * .42 - (S.slide > 0 ? .35 : 0), 1 / .16, dt);
  cp.z = damp(cp.z, P.cd + (S.rtx > 0 ? .7 : 0), 4, dt);
  cl.x = damp(cl.x, S.x * .8, 10, dt);
  cl.y = damp(cl.y, .95 + S.y * .32, 8, dt);
  const sh = S.shake * S.shake * .5;
  cam.position.set(cp.x + jitter(sh), cp.y + jitter(sh), -S.s + cp.z);
  cam.lookAt(cl.x, cl.y, -S.s - 6);
  S.camRoll = damp(S.camRoll, S.wall * -.1, 7, dt);
  cam.rotateZ(S.camRoll);
  cam.fov = damp(cam.fov, P.fov + (S.v - 10) * 1.3 + (S.rtx > 0 ? 7 : 0), 4, dt);
}
export function camera(dt) {
  const m = S.mode;
  if (m === 'select') { selectShot(dt); return; }
  if (cam.view?.enabled) cam.clearViewOffset();
  if (m === 'title') titleShot();
  else if (m === 'fin' || m === 'dead') endShot(dt);
  else { cam.layers.disable(1); if (m !== 'intro' || !introShot()) followShot(dt); }
  cam.updateProjectionMatrix();
}
