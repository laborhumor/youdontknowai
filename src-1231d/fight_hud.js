// 格鬥關 HUD：血條、時鐘、能量、連段、字卡、對話框、提示、跳字、觸控鍵。所有計時都跟著遊戲時間走，暫停就停。
import { THREE, cam, clamp } from './engine.js';
import { touch } from './state.js';

const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const V = new THREE.Vector3();
export const AI_LINE = '你不懂怎麼用 AI';                              // 指定台詞，不要改
export const AI_BEATS = [.10, .24, .38, .58, .70, .84, 0, 1.06, 1.24];   // 每個字落下的時間（秒），空格不算；配音照這個節奏
const HITS = AI_BEATS.filter(t => t > 0);

export function buildHud({ onKey }) {
  if (!document.querySelector('link[href*="fight.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../fight.css?v=1231d', import.meta.url).href; document.head.append(l); }
  document.getElementById('fight')?.remove();
  const root = el('', `
    <div class="ft-fx"></div><div class="ft-dark"></div>
    <div class="ft-top">
      <div class="ft-side ft-me"><canvas class="ft-face" width="96" height="96"></canvas><div class="ft-info">
        <div class="ft-bar"><div class="ft-track"><i class="ft-ghost"></i><i class="ft-fill"></i></div><b class="ft-label">FPS <span>90</span></b><div class="ft-inv" hidden><i></i><b></b></div></div>
        <div class="ft-row"><div class="ft-en"><i></i><b>RTX</b></div><div class="ft-lost"></div></div>
        <div class="ft-godk"><b>E</b>召喚 GPU 大神<small>一次</small></div>
        <div class="ft-junk" hidden><span>映像管</span><span>滑鼠</span><span>印表機</span></div>
      </div></div>
      <div class="ft-clock"><b>23:59</b><i>00</i></div>
      <div class="ft-side ft-boss"><div class="ft-info">
        <div class="ft-bar"><div class="ft-track"><i class="ft-ghost"></i><i class="ft-fill"></i></div><b class="ft-label">老闆的堅持</b></div>
        <div class="ft-row"><em class="ft-form"></em><div class="ft-pips"><i></i><i></i></div></div>
      </div><canvas class="ft-face" width="96" height="96"></canvas></div>
    </div>
    <div class="ft-combo"><b></b><span></span></div>
    <div class="ft-say"></div><div class="ft-ai"></div>
    <div class="ft-hint"><p></p><span></span></div>
    <div class="ft-card"><em></em><b></b><span></span></div>
    <div class="ft-list"></div>
    <div class="ft-bang">！</div>
    <div class="ft-pad"><div class="ft-padl"><button data-k="l" aria-label="往左走">◀</button><button data-k="r" aria-label="往右走">▶</button><button data-k="g" class="ft-call">召喚大神</button></div><div class="ft-padr"><button data-k="u">跳</button><button data-k="d">蹲<small>防禦</small></button><button data-k="f" class="ft-hit">攻擊</button></div></div>`);
  root.id = 'fight';
  if (touch) root.classList.add('ft-touch');
  (document.getElementById('fightui') || document.body).prepend(root); // 有主程式的容器就放進去，結算時跟著收起來
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const me = { fill: $('.ft-me .ft-fill'), ghost: $('.ft-me .ft-ghost'), num: $('.ft-me .ft-label span'), track: $('.ft-me .ft-track'), side: $('.ft-me') };
  const bo = { fill: $('.ft-boss .ft-fill'), ghost: $('.ft-boss .ft-ghost'), side: $('.ft-boss') };
  const en = $('.ft-en'), enI = $('.ft-en i'), enB = $('.ft-en b'), sec = $('.ft-clock i'), clock = $('.ft-clock'), junk = $$('.ft-junk span'), lost = $('.ft-lost');
  const say = $('.ft-say'), ai = $('.ft-ai'), hint = $('.ft-hint'), card = $('.ft-card'), combo = $('.ft-combo'), list = $('.ft-list'), bang = $('.ft-bang'), fx = $('.ft-fx'), pips = $$('.ft-pips i');
  const was = { hp: -1, g: -1, max: -1, en: -1, b: -1, bg: -1, sec: -1 }, T = { say: 0, ai: 0, hint: 0, card: 0, combo: 0, bang: 0, shakeMe: 0, shakeBo: 0 };
  let aiT = 0, aiN = 0, aiCh = [], ghostMe = 1, ghostBo = 1, ghostWait = 0, bossWait = 0, padT = 0;

  const pops = Array.from({ length: 9 }, () => { const e = el('ft-pop'); root.append(e); return { e, t: 0, x: 0, y: 0, z: 0 }; });
  let pn = 0;
  const edge = () => innerWidth < 700 ? innerWidth * .32 : 130;
  const again = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };
  function place(e, x, y, z, ox = 0, oy = 0, pad = 70, top = 132) {
    V.set(x, y, z).project(cam);
    const w = innerWidth, h = innerHeight, px = clamp((V.x + 1) / 2 * w + ox, pad, w - pad), py = clamp((1 - V.y) / 2 * h + oy, h > 480 ? top : top * .7, h - 60);
    e.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
  }

  /* ---------- 觸控鍵：支援同時多指、手指滑到隔壁鍵 ---------- */
  const pad = $('.ft-pad'), held = new Map();
  const keyAt = e => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.ft-pad button')?.dataset.k || null;
  const setKey = (id, k) => { const o = held.get(id); if (o === k) return; if (o) { held.delete(id); if (![...held.values()].includes(o)) { onKey(o, false); $(`[data-k=${o}]`).classList.remove('on'); } } if (k) { held.set(id, k); onKey(k, true); $(`[data-k=${k}]`).classList.add('on'); } };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId); setKey(e.pointerId, e.target.closest('button')?.dataset.k); });
  const mv = e => { if (held.has(e.pointerId)) { const k = keyAt(e); if (k && k !== 'g') setKey(e.pointerId, k); } }, up = e => { if (held.has(e.pointerId)) setKey(e.pointerId, null); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  pad.addEventListener('contextmenu', e => e.preventDefault());

  const api = {
    root,
    faces: { me: $('.ft-me canvas'), boss: $('.ft-boss canvas') },
    form(name, n) { $('.ft-form').textContent = name; root.classList.toggle('ft-p2', n === 2); pips[0].className = n === 2 ? 'gone' : ''; ghostBo = 1; was.b = was.bg = -1; },
    bars(hp, max, energy, bossK, dt) {
      const k = hp / 90, m = max / 90;
      if (ghostWait > 0) ghostWait -= dt; else ghostMe += (k - ghostMe) * Math.min(1, dt * 6);
      if (k > ghostMe) ghostMe = k;
      if (bossWait > 0) bossWait -= dt; else ghostBo += (bossK - ghostBo) * Math.min(1, dt * 6);
      if (bossK > ghostBo) ghostBo = bossK;
      if (was.max !== m) { was.max = m; me.track.style.width = m * 100 + '%'; was.hp = was.g = -1; }
      if (was.hp !== k) { if (k < was.hp) ghostWait = .5; was.hp = k; me.fill.style.transform = `scaleX(${clamp(k / m, 0, 1)})`; me.num.textContent = Math.max(0, Math.ceil(hp)); me.side.classList.toggle('low', hp < 27); }
      if (was.g !== ghostMe) { was.g = ghostMe; me.ghost.style.transform = `scaleX(${clamp(ghostMe / m, 0, 1)})`; }
      if (was.b !== bossK) { if (bossK < was.b) bossWait = .6; was.b = bossK; bo.fill.style.transform = `scaleX(${bossK})`; }
      if (was.bg !== ghostBo) { was.bg = ghostBo; bo.ghost.style.transform = `scaleX(${ghostBo})`; }
      const e = Math.floor(energy); if (was.en !== e) { was.en = e; enI.style.transform = `scaleX(${energy / 100})`; const f = energy >= 100; en.classList.toggle('full', f); enB.textContent = f ? (touch ? '長按 攻擊　RTX ON' : '長按 空白鍵　RTX ON') : 'RTX'; }
    },
    clock(s) { const v = Math.min(60, Math.floor(s)); if (v === was.sec) return; was.sec = v; if (v >= 60) { $('.ft-clock b').textContent = '24:00'; sec.textContent = '00'; } else { $('.ft-clock b').textContent = '23:59'; sec.textContent = String(v).padStart(2, '0'); } clock.classList.toggle('late', v >= 50); },
    hitMe() { again(me.side, 'bump'); }, hitBoss() { again(bo.side, 'bump'); },
    // 剪預算：血條被剪下來的那一截真的掉下去
    cut(from, to) {
      const r = $('.ft-me .ft-bar').getBoundingClientRect(), c = el('ft-chunk'), a = from / 90, b = to / 90;
      c.style.cssText = `left:${r.left + r.width * b}px;top:${r.top}px;width:${r.width * (a - b)}px;height:${r.height}px`;
      root.append(c); c.addEventListener('animationend', () => c.remove()); again(me.side, 'snip');
    },
    // 召喚：call＝閃一下提醒，used＝用掉了收起來
    god(s) { root.classList.toggle('ft-calling', s === 'call'); root.classList.toggle('ft-called', s === 'used'); },
    inv(k, sec) { const e = $('.ft-inv'); e.hidden = !(k > 0); if (k > 0) { e.firstElementChild.style.transform = `scaleX(${k})`; const t = `無敵 ${sec}`; if (e.lastElementChild.textContent !== t) e.lastElementChild.textContent = t; } },
    lost(text) { lost.textContent = text; },
    junk(list, show = true) { $('.ft-junk').hidden = !show; junk.forEach((s, i) => s.classList.toggle('on', !!list[i])); },
    combo(n, note = '') { if (n < 2) { T.combo = 0; combo.className = 'ft-combo'; return; } combo.firstElementChild.textContent = n; combo.lastElementChild.textContent = note || '連擊'; combo.className = 'ft-combo on' + (n >= 10 ? ' hot' : ''); again(combo.firstElementChild, 'punch'); T.combo = 1.6; },
    card(main, sub = '', top = '', sec = 1.6, cls = '') { card.children[0].textContent = top; card.children[1].textContent = main; card.children[2].textContent = sub; card.className = 'ft-card ' + cls; again(card, 'on'); T.card = sec; },
    endCard() { T.card = Math.min(T.card, .01); },
    say(text, sec = 1.6, cls = '') { ai.className = 'ft-ai'; T.ai = 0; say.textContent = text; say.className = 'ft-say ' + cls; again(say, 'on'); T.say = sec; },
    // 主打嘲諷：最大的一句，一個字一個字砸下來
    sayAI(sec = 2, right = true) { // right：老闆在畫面右邊，字就靠左放，不要遮到他的臉
      say.className = 'ft-say'; T.say = 0; const w = t => [...t].map(c => c === ' ' ? ' ' : `<i>${c}</i>`).join(''); ai.innerHTML = `<u>${w(AI_LINE.slice(0, 3))}</u><u>${w(AI_LINE.slice(3))}</u>`; aiCh = ai.querySelectorAll('i'); aiT = 0; aiN = 0; ai.className = 'ft-ai' + (right ? '' : ' atr'); again(ai, 'on'); T.ai = sec; },
    hush(now) { if (now) { T.ai = T.say = 0; ai.className = 'ft-ai'; say.className = 'ft-say'; return; } if (T.ai > 0) { again(ai, 'cutoff'); T.ai = .3; } T.say = Math.min(T.say, .01); },
    hint(keys, touchKeys, text, sec = 2.2, urgent = false) { hint.firstElementChild.innerHTML = (touch ? touchKeys : keys).map(k => k === '+' || k === '＋' ? '<i>＋</i>' : `<kbd>${k}</kbd>`).join(''); hint.lastElementChild.textContent = text; hint.className = 'ft-hint on' + (urgent ? ' now' : ''); T.hint = sec; },
    // 開場操作表：每個鍵下面寫用途
    keys(list, text, sec) { hint.firstElementChild.innerHTML = list.map(([k, t]) => `<span class="ft-key"><kbd>${k}</kbd><em>${t}</em></span>`).join(''); hint.lastElementChild.textContent = text; hint.className = 'ft-hint on keys'; T.hint = sec; },
    unhint() { T.hint = 0; hint.className = 'ft-hint'; },
    pop(text, cls, x, y, z = .4) { const p = pops[pn = (pn + 1) % pops.length]; p.e.innerHTML = ''; const s = document.createElement('span'); s.textContent = text; p.e.append(s); p.e.className = 'ft-pop ' + (cls || ''); p.t = .95; p.x = x; p.y = y; p.z = z; place(p.e, x, y, z, 0, 0, edge()); },
    bang(on) { bang.classList.toggle('on', on); },
    flash(c, a = .8, d = .18) { fx.style.transition = 'none'; fx.style.background = c; fx.style.opacity = a; void fx.offsetWidth; fx.style.transition = `opacity ${d}s ease-out`; fx.style.opacity = 0; },
    dark(b) { root.classList.toggle('ft-off', b); },
    cine(b) { root.classList.toggle('ft-cine', b); },
    rtx(b) { root.classList.toggle('ft-rtx', b); },
    approve(items) { list.innerHTML = `<h3>核准清單</h3>${items.map((t, i) => `<p style="animation-delay:${.25 + i * .32}s"><b>✓</b>${t}</p>`).join('')}`; again(list, 'on'); },
    // 每格：對話框跟著老闆的頭、跳字跟著世界座標
    update(dt, head, foe) {
      if (T.say > 0) { T.say -= dt; if (T.say <= 0) say.className = 'ft-say'; else place(say, head.x, head.y, head.z, 0, 0, Math.min(innerWidth * .3, 180), innerHeight > 480 ? 190 : 160); }
      if (T.ai > 0) { T.ai -= dt; aiT += dt; while (aiN < aiCh.length && aiT >= HITS[aiN]) aiCh[aiN++].className = 'on'; if (T.ai <= 0) ai.className = 'ft-ai'; }
      if (T.hint > 0) { T.hint -= dt; if (T.hint <= 0) hint.className = 'ft-hint'; }
      if (T.card > 0) { T.card -= dt; if (T.card <= 0) card.className = 'ft-card'; }
      if (T.combo > 0) { T.combo -= dt; if (T.combo <= 0) combo.className = 'ft-combo'; }
      if (bang.classList.contains('on')) place(bang, foe.x, foe.y, foe.z);
      for (const p of pops) if (p.t > 0) { p.t -= dt; p.y += dt * .5; if (p.t <= 0) p.e.className = 'ft-pop'; else place(p.e, p.x, p.y, p.z, 0, 0, edge()); }
    },
    dispose() { for (const k of new Set(held.values())) onKey(k, false); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); root.remove(); },
  };
  return api;
}
