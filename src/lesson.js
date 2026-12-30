// 新手教學：障礙物上的按鍵牌、上方大按鍵提示、沒按對就慢動作等你。
import { LW, damp, marker } from './engine.js';
import { S, opt, obs, touch, compact, teach, clearTeach, pop } from './state.js';

// k 按鍵、g 觸控手勢、t 說明、d 幾公尺內開始慢動作、slow 慢到幾倍、ok 怎樣算做對
export const TEACH = {
  lr: { k: ['←', '→'], g: '左右滑', t: '換道，閃開機櫃', d: 10, slow: .1, h: 3.5, ok: o => Math.abs(S.lane * LW - o.x) > 1 },
  up: { k: ['↑'], g: '往上滑', t: '跳過護欄', d: 4.6, slow: .07, h: 1.7, ok: () => !S.ground || S.jbuf > 0 },
  dn: { k: ['↓'], g: '往下滑', t: '滑鏟，從下面鑽過去', d: 4.4, slow: .07, h: 2.7, ok: () => S.slide > 0 || S.sbuf > 0 },
  fx: { k: ['空白鍵'], g: '點一下', t: '減面！把爆面螺絲變成方塊，就能踩過去', d: 8, slow: .08, h: 2.5, ok: o => o.done || S.fq.length > 0 || Math.abs(S.lane * LW - o.x) > 1 },
  wl: { k: ['→'], g: '往右滑', t: '', d: 1.4, slow: .08, h: 2.6, ok: () => S.wall !== 0 },
  wd: { k: ['←', '→'], g: '左右滑', t: '老闆的話會砸下來，快閃開', d: 9, slow: .12, h: 2.2, ok: o => o.dead || !S.ground || Math.abs(S.lane * LW - o.x) > 1 },
};
const LEFT = { k: ['←'], g: '往左滑' };

export function hintOn(o, code) {
  const L = TEACH[code];
  if (!L) return;
  const K = code === 'wl' && o.wall < 0 ? LEFT : L;
  o.hint = code; o.my = L.h;
  o.mark = marker(touch ? K.g : K.k.join(' '));
  o.mark.position.y = L.h;
  if (o.wall) o.mark.position.set(-o.wall * .9, 2.6, -1.5);
  o.g.add(o.mark);
}

export function lesson(dt) { // 回傳時間倍率
  let sc = 1;
  S.teachT = (S.teachT || 0) - dt;
  if (S.tip > 0 && !obs.some(o => o.word)) { S.tip -= dt; teach(['空白鍵'], '點一下', '老闆衝刺了！按這個，讓他停下來回訊息', false); }
  for (const o of obs) {
    if (!o.hint || o.kn) continue;
    const L = TEACH[o.hint], ds = o.s - S.s, wall = o.hint === 'wl';
    if (ds > 30 || ds < (wall ? -7 : -.2)) continue;
    const ok = L.ok(o);
    if (o.mark) o.mark.visible = !ok && !(compact() && ds < 9);
    if (ok) {
      if (!o.learnt && ds < 16) { o.learnt = true; if (o.hint !== 'wd') pop(wall ? '蹬牆成功' : '就是這樣', 'top', S.x, S.y + 2.9); }
      continue;
    }
    if (o.learnt && o.hint === 'lr') continue;
    const now = opt.slow && ds < L.d, K = wall && o.wall < 0 ? LEFT : L;
    const text = wall ? (S.lane * o.wall < 1 ? `先靠到最${o.wall > 0 ? '右' : '左'}邊` : '再往外按一次，蹬上牆') : L.t;
    teach(K.k, K.g, text, now);
    if (now) sc = L.slow;
    break;
  }
  if (S.teachT <= 0) clearTeachOnce();
  S.ts = damp(S.ts, sc, sc < S.ts ? 16 : 9, dt);
  return S.ts;
}
const el = document.getElementById('teach');
function clearTeachOnce() { if (el.className) el.className = ''; }
