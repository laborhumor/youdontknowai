// 所有 DOM 介面：HUD、選角、今天的行程、結算、排行榜、結局、暫停、調手感面板。流程由 main.js 傳進來的 flow 決定。
import { THREE, renderer, scene, canvas, U, env, applyEnv, view, resize, clamp, puff } from './engine.js';
import { S, P, PARAMS, opt, store, KINDS, touch } from './state.js';
import { hero, R, me, cfgOf, dress } from './hero.js';
import { pick } from './camera.js';
import { OPTS, PRE, BIO, SW } from './wardrobe.js';
import { audio, sfx } from './audio.js';
import { DIFFS } from './levels.js';
import { progress, skipQueue, bestOf, board, rows, standing, join, decline, todayKey, cleanName } from './board.js';

export const $ = id => document.getElementById(id);
const nf = new Intl.NumberFormat('zh-TW'), num = n => nf.format(Math.round(n));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const focus = e => e?.focus({ preventScroll: true });
let flow = {};

/* ---------- 畫面切換：同時只顯示一個 ---------- */
const SCREENS = ['title', 'pick', 'sched', 'hud', 'fightui', 'end', 'rank', 'ending'];
export function show(id) { for (const s of SCREENS) $(s).hidden = s !== id; $('pause').hidden = $('nickbox').hidden = true; }

if (touch) { // 觸控裝置：操作說明換成手勢
  const g = ['左右滑', '往上滑', '往下滑', '點一下'];
  document.querySelectorAll('#title .keys dt').forEach((e, i) => { e.textContent = g[i]; });
}

/* ---------- HUD ---------- */
let hudT = 0; const last = {};
const txt = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } }, css = (id, k, v) => { const q = id + k; if (last[q] !== v) { last[q] = v; $(id).style[k] = v; } }, cls = (id, v) => { if ($(id).className !== v) $(id).className = v; };
export function drawHud(dt) {
  const on = S.mode === 'run', f = S.fps, rx = S.rtx > 0;
  hudT -= dt;
  css('rear', 'display', on ? 'block' : 'none');
  if (hudT > 0) return;
  hudT = .06;
  css('fpsfill', 'width', Math.round(rx ? S.rtx / 6 * 100 : f / 90 * 100) + '%');
  css('fpsfill', 'background', rx ? '#FFBE2E' : f < 10 ? '#FFFFFF' : f < 30 ? '#E2392A' : '#2F9E8B');
  txt('fpsnum', rx ? 'FPS 90' : 'FPS ' + Math.ceil(f));
  const m = `老闆 ${(f / 10).toFixed(1)} 公尺`;
  txt('modet', S.worship > 0 ? `老闆在拜，拉開 ${Math.round(S.bossGap)} 公尺` : rx ? 'RTX ON，老闆看不到車尾燈' : S.mute > 0 ? m + '，在回訊息' : m);
  cls('mode', rx ? 'rx' : S.warn > 0 || f < 30 ? 'near' : f < 60 ? 'mid' : '');
  css('dreadv', 'opacity', on && !rx ? clamp((62 - f) / 55, 0, 1) * .9 : 0);
  cls('rear', f < 60 && !rx || S.bossT > 0 || S.worship > 0 ? 'big' : '');
  const goal = S.level?.finale ? S.level.finaleAt : S.end - 13;
  txt('dist', S.finale ? S.finaleDone ? '衝進會議室' : S.level.lines?.finale || '就差這一關' : `離客戶 demo ${Math.max(0, Math.round(goal - S.s))} 公尺`);
  txt('poly', `場景 ${num(S.poly)} 面`);
  txt('score', `${num(S.score)} 分`);
  const gear = [S.shield > 0 && `靜電環 ${S.shield}`, S.white > 0 && `無塵衣 ${S.white.toFixed(1)} 秒`, S.lockFix > 0 && '減面轉圈中'].filter(Boolean).join('　');
  $('gear').hidden = !gear; txt('gear', gear);
  css('frost', 'opacity', on && !rx ? clamp((14 - f) / 14, 0, 1) * .45 : 0);
  css('rtx', 'opacity', rx && on ? 1 : 0);
  txt('rearsay', S.sayT > 0 ? S.sayS : rx ? '……' : '老闆正在追你');
}
let cardT = 0;
export function levelCard(lv) { // 開跑時左下角滑出來的行程牌
  $('lvtime').textContent = lv.time || ''; $('lvname').textContent = lv.name;
  $('lvcard').className = 'on';
  clearTimeout(cardT); cardT = setTimeout(() => { $('lvcard').className = ''; }, 2400);
}
export function hideCard() { clearTimeout(cardT); $('lvcard').className = ''; }

/* ---------- 選角 ---------- */
const lens = new THREE.PerspectiveCamera(22, 1, .1, 30);
lens.position.set(.5, 1.62, -3.1); lens.lookAt(0, 1.46, 0);
const FACE_BG = ['#9FE8DB', '#FFD98A', '#F7B7A6', '#C9BDF2'];
// 用遊戲裡的主角現場拍大頭照。list = [[cfg, 底色], …]，回傳圖片網址。畫在畫布一角、抄走、再把原畫面畫回來
function portraits(list, size = 200) {
  const pos = hero.position.clone(), rot = hero.rotation.clone(), seen = hero.visible, wave = U.uWave.value, theme = env.now, out = [];
  const hidden = scene.children.filter(o => o !== hero && !o.isLight).map(o => [o, o.visible]), css = size / renderer.getPixelRatio();
  hidden.forEach(([o]) => { o.visible = false; });
  const bones = Object.values(R).map(b => [b, b.rotation.clone(), b.visible]); // 先立正站好，不然喘氣姿勢會拍到頭頂
  bones.forEach(([b]) => b.rotation.set(0, 0, 0));
  R.root.position.y = 0; R.face.visible = true; R.face2.visible = false;
  applyEnv({});
  const fog = scene.fog, bg = scene.background;
  scene.fog = null; U.uWave.value = 99;
  hero.visible = true; hero.position.set(0, 0, 0); hero.rotation.set(0, 0, 0); hero.updateMatrixWorld(true);
  renderer.setScissorTest(true); renderer.setScissor(0, 0, css, css); renderer.setViewport(0, 0, css, css);
  for (const [cfg, color] of list) {
    dress(cfg); scene.background = new THREE.Color(color);
    renderer.render(scene, lens);
    const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d').drawImage(canvas, 0, canvas.height - size, size, size, 0, 0, size, size);
    out.push(c.toDataURL('image/png'));
  }
  renderer.setScissorTest(false);
  scene.fog = fog; scene.background = bg; U.uWave.value = wave;
  hidden.forEach(([o, v]) => { o.visible = v; });
  applyEnv(theme);
  bones.forEach(([b, r, v]) => { b.rotation.copy(r); b.visible = v; });
  hero.visible = seen; hero.position.copy(pos); hero.rotation.copy(rot);
  dress(cfgOf(me.who));
  flow.redraw?.();
  return out;
}
const thumbs = () => { const k = ['f', 'm', 'o', 'x'], p = portraits(k.map((w, i) => [cfgOf(w), FACE_BG[i]])); return Object.fromEntries(k.map((w, i) => [w, p[i]])); };

/* 排行榜頭像：同樣造型只拍一次，一次拍幾張，跑步中不拍 */
const faces = new Map(), waiting = new Map();
let shooting = 0;
function faceInto(img, cfg) {
  const c = cfg || PRE.f[1], key = JSON.stringify(c);
  if (faces.has(key)) { img.src = faces.get(key); return; }
  if (!waiting.has(key)) waiting.set(key, { c, imgs: [] });
  waiting.get(key).imgs.push(img);
  if (!shooting) shooting = setTimeout(shoot, 30);
}
function shoot() {
  shooting = 0;
  if (S.mode === 'run' || S.mode === 'intro' || S.mode === 'pause') { waiting.clear(); return; }
  const batch = [...waiting].slice(0, 4);
  try {
    const pics = portraits(batch.map(([key, { c }]) => [c, FACE_BG[key.length % 4]]), 96);
    batch.forEach(([key, { imgs }], i) => { faces.set(key, pics[i]); for (const img of imgs) img.src = pics[i]; waiting.delete(key); });
  } catch (e) { console.log('頭像拍不出來', e); waiting.clear(); }
  if (faces.size > 300) faces.delete(faces.keys().next().value);
  if (waiting.size) shooting = setTimeout(shoot, 30);
}
function drawPick() {
  const who = me.who, mine = me.mine;
  $('cards').innerHTML = ['f', 'm', 'o', 'x'].map(w => `<button type="button" data-w="${w}" aria-pressed="${w === who}"><img alt="" src="${pick.thumbs[w]}">${w === 'x' ? '自創角色' : PRE[w][0]}</button>`).join('');
  $('custom').hidden = $('dice').hidden = who !== 'x';
  $('bio').hidden = who === 'x';
  if (who !== 'x') { const b = BIO[who]; $('bio').innerHTML = `<dt>職稱</dt><dd>${b[0]}</dd><dt>裝備</dt><dd>${b[1]}</dd><dt>口頭禪</dt><dd class="q">「${b[2]}」</dd>`; return; }
  const group = (label, inner) => `<div role="group" aria-label="${label}"><span>${label}</span><p>${inner}</p></div>`;
  $('custom').innerHTML = ['hair', 'hc', 'skin', 'glass', 'face', 'body', 'shirt', 'pants', 'pack'].map(k => OPTS[k]
    ? group(OPTS[k][0], Object.entries(OPTS[k][1]).map(([v, o]) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${mine[k] === v}">${o[0]}</button>`).join(''))
    : group(SW[k][0], SW[k][1].map((v, i) => `<button type="button" class="sw" style="background:${v}" aria-label="${SW[k][0]} ${i + 1}" data-k="${k}" data-v="${v}" aria-pressed="${mine[k] === v}"></button>`).join(''))).join('');
}
export function drawPicker() {
  if (!pick.thumbs) pick.thumbs = thumbs();
  pick.a = pick.to = -.5;
  drawPick();
  focus($('cards').querySelector('[aria-pressed=true]'));
}
export function chooseWho(w) {
  me.who = w; store.set('mtjy-who', w); dress(cfgOf(w));
  pick.to = pick.a = -.5;
  puff(0, 1, -S.s, ['#FFBE2E', '#F6F1E6', '#2F9E8B'], { n: 16, v: 3, up: 4, s: .09 });
  sfx.fix(false); drawPick();
  focus($('cards').querySelector(`[data-w=${w}]`));
}
function leavePick() { if (me.who === 'x') pick.thumbs = null; }
$('cards').onclick = e => { const b = e.target.closest('button'); if (b) chooseWho(b.dataset.w); };
$('custom').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const { k, v } = b.dataset;
  me.mine[k] = v; store.set('mtjy-mine', me.mine); dress(me.mine); sfx.lane();
  const top = $('pickscroll').scrollTop;
  drawPick();
  $('pickscroll').scrollTop = top;
  focus($('custom').querySelector(`[data-k="${k}"][data-v="${v}"]`));
};
$('dice').onclick = () => {
  const any = a => a[Math.random() * a.length | 0];
  for (const k in OPTS) me.mine[k] = any(Object.keys(OPTS[k][1]));
  for (const k in SW) me.mine[k] = any(SW[k][1]);
  store.set('mtjy-mine', me.mine); dress(me.mine); sfx.fix(true); drawPick();
};

/* ---------- 難度 ---------- */
export function drawDiff() {
  for (const e of document.querySelectorAll('.diff')) { for (const b of e.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.d === opt.diff); e.querySelector('p').textContent = DIFFS[opt.diff].note; }
}
for (const e of document.querySelectorAll('.diff')) {
  e.innerHTML = Object.entries(DIFFS).map(([k, d]) => `<button type="button" data-d="${k}">${d.name}</button>`).join('') + '<p></p>';
  e.onclick = q => { const b = q.target.closest('button'); if (!b) return; opt.diff = b.dataset.d; store.set('mtjy-diff', opt.diff); sfx.ui(); drawDiff(); };
}
if (!DIFFS[opt.diff]) opt.diff = 'normal';
drawDiff();

/* ---------- 今天的行程 ---------- */
const rankText = (key, best) => { const r = standing(key, best); return `第 ${r.rank} 名，共 ${r.total} 人`; };
function rankTag(key, best) { const e = el('span', 'slot-rank', rankText(key, best)); e.dataset.key = key; return e; }
export function drawSchedule(levels, daily) {
  const box = $('slots');
  box.textContent = '';
  levels.forEach((lv, i) => {
    const open = i < progress.unlocked, best = progress.best[lv.id], b = el('button', 'slot' + (open ? best ? ' done' : ' next' : ' locked'));
    b.type = 'button'; b.dataset.id = lv.id; b.disabled = !open;
    b.append(el('span', 'slot-time', lv.time), el('b', 'slot-name', open ? lv.name : '尚未排入'), el('span', 'slot-sub', open ? lv.sub || '' : '先把前一場開完'));
    if (best) b.append(el('span', 'slot-stamp', best.grade || '準時'));
    b.append(el('span', 'slot-best', best ? `最佳 ${num(best.s)} 分，${HITS(lv.id)} ${best.h} 次` : open ? '還沒跑過' : ''));
    if (best) b.append(rankTag(lv.id, best));
    box.append(b);
  });
  if (daily) {
    const b = el('button', 'slot daily'), best = bestOf('daily');
    b.type = 'button'; b.dataset.id = 'daily';
    b.append(el('span', 'slot-time', '臨時'), el('b', 'slot-name', '今日客戶需求'), el('span', 'slot-sub', `「${daily.name}」`), el('span', 'slot-best', best ? `今天最佳 ${num(best.s)} 分` : `${todayKey()}，還沒交`));
    if (best) b.append(rankTag('daily', best));
    box.append(b);
  }
  $('schedskip').hidden = progress.unlocked >= levels.length;
  $('schedskip').onclick = () => { sfx.ui(); skipQueue(); drawSchedule(levels, daily); };
  focus(box.querySelector('.next') || box.querySelector('.slot:not(.locked)'));
}
$('slots').onclick = e => { const b = e.target.closest('.slot'); if (b && !b.disabled) { sfx.ui(); flow.start(b.dataset.id); } };

/* ---------- 結算 ---------- */
const FILES = ['demo_final', 'demo_final_v2', 'demo_final_v3', 'demo_final_v3_真的final', 'demo_final_v3_真的final_改', 'demo_真的final_這次不騙你', 'demo_真的final_這次不騙你_老闆改過'];
let runs = store.get('mtjy-runs', []);
if (!Array.isArray(runs)) runs = [];
let runNo = runs.at(-1)?.n || 0;
const fileName = () => FILES[Math.min(FILES.length, Math.max(1, runNo)) - 1];
export const GRADES = ["SimReady","條件允收","退件重做"];
const GRADE = [['SimReady', '#1E7F6E'], ['條件允收', '#B06A00'], ['退件重做', '#E2392A']];
export function grade() { // 減面 45、綠勾勾 25、撞擊 30
  const g = S.fixed / Math.max(1, S.fixN) * 45 + S.ck / Math.max(1, S.ckN) * 25 + Math.max(0, 30 - S.hits * 8);
  return g > 84 ? 0 : g > 50 ? 1 : 2;
}
export function showEnd(win, { next, isDaily, ending, g = grade(), fight = null, fair = true }) {
  const lv = S.level, cause = KINDS[S.last], checks = Math.round(S.ck / Math.max(1, S.ckN) * 100), meters = Math.round(S.s);
  runNo++;
  runs.push({ n: runNo, l: lv.time || lv.id, r: win ? '準時' : '沒趕上', d: fight ? '' : meters, h: S.hits, f: fight ? '' : `${S.fixed}/${S.fixN}`, s: Math.round(S.score) });
  runs = runs.slice(-30);
  store.set('mtjy-runs', runs);
  $('say').style.display = 'none';
  show('end');
  $('end').classList.toggle('win', win); $('end').classList.toggle('lose', !win);
  $('endbar').textContent = `${win ? 'QA checklist' : '錯誤回報'}　${lv.time || ''}`;
  $('endh').textContent = win ? lv.lines?.win || '客戶說：「很好，那我們用第一版。」' : fight ? '您已被老闆說服' : cause ? `您已被${cause.name}${cause.verb || '擊敗'}` : '您已被「我今天就要」追上';
  const fails = lv.lines?.fail || [], quip = fails.length ? fails[runNo % fails.length] : '';
  $('endp').textContent = win ? fight ? '會談結束，會議紀錄沒有人寫。' : `${lv.name}，準時交件。` : fight ? `老闆說：「${quip || '那今天做完再走。'}」` : `${cause ? `${cause.unit || '面數'}：${cause.faces}。` : ''}剩餘時間：今天。${quip}`;
  const [name, color] = GRADE[g], st = $('stamp');
  st.hidden = !win; st.textContent = name; st.style.color = st.style.borderColor = color;
  $('file').textContent = fileName() + '.usd';
  const table = fight ? [['分數', num(S.score)], ['剩餘 FPS', fight.fps], ['完美格擋', fight.parry, ' 次'], ['最大連段', fight.combo, ' 下'], ['被打', fight.hits, ' 次'], ['會談', S.time.toFixed(1), ' 秒']].filter(r => r[1] != null).map(([k, v, unit = '']) => [k, (typeof v === 'number' ? num(v) : v) + unit])
    : [['分數', num(S.score)], ['減面', `${S.fixed} / ${S.fixN}，完美 ${S.perfect}`], ['撞擊', S.hits + ' 次'], ['綠勾勾', checks + '%'], ['咖啡', S.cof + ' 杯'], ['跑了', `${meters} 公尺，${S.time.toFixed(1)} 秒`]];
  const df = DIFFS[lv.diff] || DIFFS.normal; table.splice(1, 0, ['難度', df.score === 1 ? df.name : `${df.name}，分數 ×${df.score}`]);
  if (win && !fair) table.push(['排行榜', '開過無敵或調過手感，這次不計分']);
  $('qa').innerHTML = table.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  drawLog();
  $('nextlv').hidden = !next && !ending; $('nextlv').textContent = ending ? '下班' : next ? `下一關 ${next.time}` : '';
  $('again').textContent = win ? '再跑一次' : '重試'; $('again').className = next || ending ? 'plain' : '';
  lastRun = win && fair ? { key: isDaily ? 'daily' : lv.id, level: lv, run: { s: Math.round(S.score), t: S.time, h: S.hits, x: lv.diff } } : null;
  $('rankbox').hidden = $('sharebtn').hidden = !lastRun;
  if (win) board.refresh();
  drawEndRank();
  $('end').querySelector('main').scrollTop = $('end').scrollTop = 0;
  if (lastRun && board.mustAsk) askName(); else focus($('nextlv').hidden ? $('again') : $('nextlv'));
}
function drawLog() {
  const t = $('log');
  t.innerHTML = '<tr><th>第幾次</th><th>行程</th><th>結果</th><th>距離</th><th>撞擊</th><th>減面</th><th>分數</th></tr>';
  for (const r of runs.slice(-8).reverse()) { const tr = el('tr'); for (const v of [r.n, r.l || '', r.r, r.d, r.h, r.f, r.s]) tr.append(el('td', '', v)); t.append(tr); }
}

/* ---------- 排行榜 ---------- */
let lastRun = null, tab = 'l1', from = 'title', tabNames = {}, levelList = [];
const HERE = touch ? '這台手機' : '這台電腦', WHOSE = () => board.kind === 'all' ? '所有玩家的排行榜' : '全團隊共用榜';
const NOTE = () => !board.shared ? board.kind === 'all' ? `現在連不上排行榜，先顯示${HERE}的紀錄` : `只有${HERE}的紀錄`
  : board.pending ? `${WHOSE()}。你的成績還沒送出，連上網路會自動補送` : !board.canJoin ? `${WHOSE()}。你目前只能看，不能上榜` : board.joined ? WHOSE() : `${WHOSE()}，你的成績還沒上榜`;
const LV = x => x && x !== 'normal' && DIFFS[x] ? DIFFS[x].name + '，' : '';
const HITS = key => key === 'l4' ? '被打' : '撞';
function rowOf(r, key) { // 名字和數字都是別人寫的，一律用 textContent
  const li = el('li', (r.me ? 'me ' : '') + (r.rank <= 3 ? 'top' + r.rank : '')), img = el('img', 'face');
  img.alt = ''; img.width = img.height = 48;
  faceInto(img, r.cfg);
  li.append(el('span', 'rank', r.rank), img, el('span', 'who', r.name), el('b', 'pts', `${num(r.s)} 分`), el('span', 'meta', `${LV(r.x)}${r.t.toFixed(1)} 秒，${HITS(key)} ${r.h} 次${r.me ? '，這是你' : ''}`));
  if (r.me) li.setAttribute('aria-current', 'true');
  return li;
}
function drawEndRank() {
  if (!lastRun) return;
  const st = standing(lastRun.key, lastRun.run), best = bestOf(lastRun.key);
  $('rankline').textContent = `這次第 ${st.rank} 名，共 ${st.total} 人`;
  $('rankgap').textContent = (st.above ? st.above.s === lastRun.run.s ? `跟第 ${st.rank - 1} 名同分，輸在時間。` : `離第 ${st.rank - 1} 名差 ${num(st.above.s - lastRun.run.s)} 分。` : st.total > 1 ? '目前第一，今天先不要更新檔案。' : '目前只有你交件。') + (best && best.s > lastRun.run.s ? `你的最佳是 ${num(best.s)} 分。` : '');
  $('endboard').replaceChildren(...st.near.map(r => rowOf(r, lastRun.key)));
  $('endnote').textContent = NOTE();
}
export function openRank(levels, back = 'title', key) {
  from = back; levelList = levels; tabNames = { ...Object.fromEntries(levels.map(l => [l.id, l.time])), daily: '今日客戶需求' };
  tab = key || tab;
  show('rank'); drawRank(); board.refresh();
  focus($('ranktabs').querySelector('[aria-selected=true]'));
}
function drawRank() {
  $('ranktabs').replaceChildren(...Object.entries(tabNames).map(([k, name]) => { const b = el('button', '', name); b.type = 'button'; b.role = 'tab'; b.dataset.key = k; b.setAttribute('aria-selected', k === tab); return b; }));
  const list = rows(tab), top = list.slice(0, 50), mine = list.find(r => r.me), box = $('rankboard'), y = box.scrollTop;
  box.replaceChildren(...top.map(r => rowOf(r, tab)));
  if (mine && mine.rank > 50) box.append(el('li', 'gap', '……'), rowOf(mine, tab));
  if (!list.length) box.append(el('li', 'empty', tab === 'daily' ? '今天還沒有人交件，你可以是第一個' : '還沒有人交件，你可以是第一個'));
  box.scrollTop = y;
  $('ranknote').textContent = NOTE();
  $('rankcopy').hidden = !bestOf(tab);
  $('rankname').textContent = board.joined ? '改暱稱' : '我要上榜';
  $('rankname').hidden = !(board.canJoin && (board.shared || board.joined));
  $('rankleave').hidden = !(board.canJoin && board.shared && board.joined);
}
$('ranktabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.key; sfx.ui(); $('rankboard').scrollTop = 0; drawRank(); focus($('ranktabs').querySelector('[aria-selected=true]')); };
$('ranktabs').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const k = Object.keys(tabNames); tab = k[(k.indexOf(tab) + d + k.length) % k.length]; drawRank(); focus($('ranktabs').querySelector('[aria-selected=true]')); };
board.onChange(() => { // 榜單有新資料：只更新正在看的那一塊
  if (!$('rank').hidden) { const had = $('ranktabs').contains(document.activeElement); drawRank(); if (had) focus($('ranktabs').querySelector('[aria-selected=true]')); }
  if (!$('end').hidden) drawEndRank();
  if (!$('sched').hidden) for (const e of $('slots').querySelectorAll('.slot-rank')) { const b = bestOf(e.dataset.key); if (b) e.textContent = rankText(e.dataset.key, b); }
});
// 純文字成績，貼到群組用
function shareText(key, name, run) {
  const st = standing(key, run);
  return `《明天就要》${name}\n${num(run.s)} 分，${run.t.toFixed(1)} 秒，${HITS(key)} ${run.h} 次\n${board.shared ? `${board.kind === 'all' ? '全部玩家' : '全團隊'}第 ${st.rank} 名，共 ${st.total} 人` : `${HERE}第 ${st.rank} 名`}\n存檔：${fileName()}.usd`;
}
$('sharebtn').onclick = e => lastRun && copy(shareText(lastRun.key, `${lastRun.level.time} ${lastRun.level.name}`, lastRun.run), e.currentTarget);
$('rankcopy').onclick = e => { const b = bestOf(tab), lv = levelList.find(l => l.id === tab); if (b) copy(shareText(tab, tab === 'daily' ? `今日客戶需求 ${todayKey()}` : `${tabNames[tab]} ${lv?.name || ''}`.trim(), b), e.currentTarget); };
$('rankback').onclick = () => flow.leaveRank(from);
$('rankleave').onclick = () => { decline(); drawRank(); };
$('rankname').onclick = () => askName();

function askName() { $('nick').value = board.name; $('nickno').textContent = board.joined ? '取消' : '不上榜'; $('nickbox').hidden = false; focus($('nick')); }
function closeName() { $('nickbox').hidden = true; if (!$('end').hidden) { drawEndRank(); focus($('nextlv').hidden ? $('again') : $('nextlv')); } if (!$('rank').hidden) { drawRank(); focus($('rankname')); } }
$('nickform').onsubmit = e => { e.preventDefault(); if (!cleanName($('nick').value)) { focus($('nick')); return; } join($('nick').value); closeName(); };
$('nickno').onclick = () => { if (!board.joined) decline(); closeName(); };

/* ---------- 結局 ---------- */
export function showEnding() {
  const sum = ['l1', 'l2', 'l3', 'l4'].reduce((a, k) => a + (progress.best[k]?.s || 0), 0);
  $('endingp').textContent = '00:00，今天過完了。老闆看了看手機。';
  $('endings').textContent = `四場行程合計 ${num(sum)} 分。你的檔名停在 ${fileName()}。`;
  show('ending');
  focus($('endinggo'));
}

/* ---------- 調手感面板 ---------- */
export const tuneOpen = b => { $('tune').hidden = !b; if (b) focus($('sliders').querySelector('input')); };
function sliders() {
  $('sliders').innerHTML = PARAMS.map(([k, n, a, b, st]) => `<label for="p-${k}">${n}<b id="v-${k}"></b><input type="range" id="p-${k}" min="${a}" max="${b}" step="${st}"></label>`).join('');
  for (const [k, , , , , , u] of PARAMS) {
    const i = $('p-' + k), label = () => { $('v-' + k).textContent = `${+(+P[k]).toFixed(2)} ${u}`; };
    i.value = P[k]; label();
    i.oninput = () => {
      P[k] = +i.value; S.fair = false;
      if (k === 'w0' && P.w1 < P.w0) { P.w1 = P.w0; $('p-w1').value = P.w1; $('p-w1').oninput(); }
      label(); store.set('mtjy-params', P);
    };
  }
}
sliders();
$('resetp').onclick = () => { for (const [k, , , , , d] of PARAMS) P[k] = d; store.set('mtjy-params', P); sliders(); };
async function copy(text, b) {
  const was = b.textContent;
  try { await navigator.clipboard.writeText(text); b.textContent = '已複製'; } catch { b.textContent = '無法複製'; }
  setTimeout(() => { b.textContent = was; }, 1400);
}
$('copyp').onclick = e => copy('明天就要 手感參數\n' + PARAMS.map(([k, n, , , , d, u]) => `${n} ${P[k]} ${u}${P[k] !== d ? `（原本 ${d}）` : ''}`).join('\n'), e.currentTarget);
$('copylog').onclick = e => copy('第幾次\t行程\t結果\t距離\t撞擊\t減面\t分數\n' + runs.map(r => [r.n, r.l || '', r.r, r.d, r.h, r.f, r.s].join('\t')).join('\n'), e.currentTarget);

let muted = store.get('mtjy-mute', false);
export function setMuted(b) { muted = b; store.set('mtjy-mute', b); audio.setMuted(b); $('opt-mute').checked = b; $('mutebtn').setAttribute('aria-pressed', b); $('mutebtn').textContent = b ? '開聲音' : '靜音'; }
export const toggleMute = () => setMuted(!muted);
setMuted(muted);
$('opt-mute').onchange = e => setMuted(e.target.checked);
$('mutebtn').onclick = toggleMute;
$('opt-god').onchange = e => { opt.god = e.target.checked; if (opt.god) S.fair = false; };
$('opt-slow').onchange = e => { opt.slow = e.target.checked; };

export function drawPerf(ft, tri, calls) {
  if ($('tune').hidden) return;
  const avg = ft.reduce((x, y) => x + y, 0) / ft.length;
  $('perf').textContent = `實際 ${Math.round(1 / avg)} FPS，最慢一格 ${Math.round(Math.max(...ft) * 1000)} ms\n${nf.format(tri)} 三角面，${calls} 個 draw call\n畫面 ${Math.round(innerWidth * view.dpr)} × ${Math.round(innerHeight * view.dpr)}`;
}

/* ---------- 按鈕接線 ---------- */
export function bind(f) {
  flow = f;
  $('start').onclick = f.openPick;
  $('go').onclick = () => { leavePick(); f.openSchedule(); };
  $('back').onclick = () => { leavePick(); f.toTitle(); };
  $('schedwho').onclick = $('swap').onclick = f.openPick;
  $('rankbtn').onclick = () => f.openRank('title');
  $('schedrank').onclick = () => f.openRank('sched');
  $('schedback').onclick = $('ignore').onclick = f.toTitle;
  $('tosched').onclick = $('quit').onclick = $('endinggo').onclick = f.openSchedule;
  $('again').onclick = $('restart').onclick = f.retry;
  $('nextlv').onclick = f.next;
  $('resume').onclick = () => f.pause(false);
  $('pausebtn').onclick = $('fightpause').onclick = () => f.pause(true);
  $('tune2').onclick = () => tuneOpen(true);
  $('closet').onclick = () => tuneOpen(false);
  $('opt-col').onchange = e => f.showColliders(e.target.checked);
  $('opt-stress').onchange = e => f.stress(e.target.checked);
}
