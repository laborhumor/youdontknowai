// 主程式：載入各部門模組、關卡流程、每格更新順序、輸入、繪製迴圈。
import {
  THREE, renderer, scene, canvas, cam, rear, view, lite, resize, applyEnv, moveSun, U, LW, FLOOR, H, D2R, clamp, lerp, damp, rnd,
  boxes, cads, tor, cyl, mesh, blockMat, textTex, MB, MC, MCmag, MBfix, decor, track, rep, clearReps, updReps, emptyGroup, puff, updParts,
} from './engine.js';
import { isFair, S, P, opt, G, obs, resetState, clearObs, emit, addFps, hit, pop, bossSay, clearTeach, stage } from './state.js';
import { act, move, anim, hero, me, dress, R } from './hero.js';
import './gpu.js';
import { guard, guardStart } from './guard.js';
import { boss, BB, hands, updBoss, grabTime, presence, hidePresence, animBoss, swipe, wordSample } from './boss.js';
import { spawn, updObs, doFix, KINDS } from './kinds.js';
import { lesson } from './lesson.js';
import { camera, pick } from './camera.js';
import { audio, sfx } from './audio.js';
import { progress, record, todayKey } from './board.js';
import * as ui from './ui.js';
import * as stubs from './stubs.js';

const { $ } = ui;

/* ---------- 各部門模組：載不到就用替身，不會整個掛掉 ---------- */
async function dept(file, stub) {
  try { return { ...stub, ...await import(file) }; } catch (e) { console.log('@用替身', file, String(e)); return stub; }
}
const [{ LEVELS, daily, grade }, { THEMES }, { FINALES }, , { FIGHT }] = await Promise.all([
  dept('./levels.js', stubs), dept('./themes.js', stubs), dept('./finales.js', stubs), dept('./enemies.js', {}), dept('./fight.js', stubs),
]);
if (!LEVELS.some(l => l.mode === 'fight')) LEVELS.push({ id: 'l4', time: '23:59', name: '今天還沒過完', sub: '跟老闆當面談', mode: 'fight', music: 'fight1', items: [], len: 1, v0: 10, lines: { win: '老闆說：「……那明天早上給我。」', fail: ['那今天做完再走。'] } });
const byId = id => id === 'daily' ? { ...daily(todayKey()), id: 'daily' } : LEVELS.find(l => l.id === id) || LEVELS[0];

/* ---------- 主題切換 ---------- */
let theme = null, themeName = '', stress = null;
function setTheme(name) {
  if (name === themeName) return;
  dropTheme();
  theme = THEMES[name] || THEMES.factory || stubs.THEMES.factory; themeName = name;
  theme.build();
  applyEnv(theme);
  if (opt.stress) setStress(true);
}
function dropTheme() {
  if (!theme) return;
  theme.dispose?.();
  clearReps(); emptyGroup(decor); emptyGroup(track); decor.position.z = 0;
  theme = null; themeName = ''; stress = null;
}

/* ---------- 飛散零件（CAD 側），每關都有 ---------- */
const air = new THREE.Group(), flyers = [];
scene.add(air);
{
  const shapes = [
    cads([[tor(.3, .1, 22)]]),
    cads([[new THREE.CylinderGeometry(.22, .22, .2, 6, 2)], [cyl(.1, .6, 14), 0, -.35, 0]]),
    cads([[tor(.22, .07, 18)], [cyl(.12, .3, 14), 0, 0, 0, H, 0, 0]]),
  ];
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(shapes[i % 3], i % 7 === 0 ? MCmag : MC);
    m.userData = { x: (rnd(i) - .5) * 17, y: 1.8 + rnd(i + 50) * 5, d: rnd(i + 90) * 46, r: rnd(i + 7) * 3 };
    m.scale.setScalar(.7 + rnd(i + 3) * 1.1);
    air.add(m); flyers.push(m);
  }
}
function updFlyers() {
  for (const f of flyers) {
    const u = f.userData, base = Math.floor((S.s + 16 - u.d) / 46 + 1) * 46 + u.d;
    f.position.set(u.x, u.y + Math.sin(S.t * 1.3 + u.r * 3) * .3, -base - 8);
    f.rotation.set(S.t * .8 + u.r, S.t * .6 + u.r, 0);
  }
}

/* ---------- 終點：客戶 demo 會議室 ---------- */
const gate = new THREE.Group();
gate.visible = false;
scene.add(gate);
{
  const L = [[7.4, .4, .9, 0, 5.0, 0, '#3D6A9E']];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) L.push([.7, .98, .8, s * 3.1, FLOOR + .5 + i, 0, i % 2 ? '#FFB627' : '#3D6A9E']);
    L.push([2.4, 3.5, .14, s * 1.32, 1.7, -.4, '#EFE7D3'], [.14, .8, .3, s * .28, 1.6, -.25, '#33353E']);
  }
  const m = mesh(boxes(L), MBfix); m.receiveShadow = false;
  const sign = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.2, .3), blockMat({ wave: false, map: textTex('客戶 demo 會議室', 1024, 200, '#263F63', '#FFBE2E', '#F6F1E6') }));
  sign.position.set(0, 4.2, .4);
  gate.add(m, sign);
}
const placeGate = s => { gate.visible = Number.isFinite(s); if (gate.visible) gate.position.set(0, 0, -s); };

/* ---------- 流程 ---------- */
let level = LEVELS[0], next = 0, introDone = false, session = 0, dailyLevel = null;
// 格鬥關（fight.js）：跑酷專用的東西先收掉，畫面與鏡頭整個交給 FIGHT
const held = new Set();
let fighting = false;
function fightKey(k, down) { // 同一顆鍵只送一次按下、一次放開
  if (down === held.has(k)) return;
  if (down) held.add(k); else held.delete(k);
  FIGHT.input(k, down);
}
const dropKeys = () => { for (const k of [...held]) fightKey(k, false); };
function closeFight() {
  if (!fighting) return;
  dropKeys(); FIGHT.dispose(); fighting = false;
  air.visible = true; cam.layers.disable(1); cam.up.set(0, 1, 0);
  hero.scale.setScalar(1.12); hero.visible = true; boss.scale.setScalar(1.15); boss.visible = true; // 還原灰盒的尺寸
}
function startFight(lv) {
  dropTheme(); reset(lv);
  S.end = Infinity; placeGate(NaN); air.visible = false; hidePresence();
  decor.position.z = 0; U.uWave.value = 60; // 場上全部算「已轉換」
  cam.layers.enable(1); cam.clearViewOffset(); applyEnv({});
  ui.show('fightui'); clearTeach();
  S.mode = 'fight'; fighting = true;
  audio.music(lv.music || 'fight1');
  FIGHT.start(lv);
  emit('runStart', lv);
}
function fightStep(dt) {
  S.time += dt;
  FIGHT.update(dt, dt);
  if (S.mode === 'fight' && FIGHT.done) { S.mode = 'over'; dropKeys(); settleFight(FIGHT.done === 'win'); }
}
function settleFight(win) {
  const r = FIGHT.result || {}, first = win && !progress.best[level.id];
  S.score = r.score || 0; S.time = r.time ?? S.time; S.hits = r.hits ?? 0;
  const g = r.grade ?? ((r.fps ?? 0) > 60 ? 0 : FIGHT.done === 'win' ? 1 : 2);
  finishRun(win, g, first, r);
}
function closeFinale() { if (S.finale) { S.finale.dispose?.(); S.finale = null; } }
function reset(lv) {
  closeFight(); closeFinale();
  clearObs(); next = 0;
  level = lv;
  resetState(lv);
  S.end = lv.finale && FINALES[lv.finale] ? Infinity : lv.len;
  placeGate(S.end);
  BB.body.rotation.set(0, 0, 0); hero.rotation.set(0, 0, 0); boss.rotation.set(0, 0, 0);
}
// 標題、選角、行程表共用的背景：第一關的廠房
function idleScene(mode) { reset(LEVELS[0]); setTheme(LEVELS[0].theme); S.mode = mode; S.s = 40; S.lead = 60; U.uWave.value = 100; gate.visible = false; clearTeach(); updReps(S.s, true); }
function toTitle() { idleScene('title'); ui.show('title'); audio.music('title'); }
function openPick() { audio.init(); idleScene('select'); ui.show('pick'); ui.drawPicker(); audio.music('title'); }
function openSchedule() { audio.init(); idleScene('title'); if (dailyLevel?.date !== todayKey()) dailyLevel = byId('daily'); ui.show('sched'); ui.drawSchedule(LEVELS, dailyLevel); audio.music('title'); }

function start(id = level.id) {
  audio.init(); guardStart();
  const lv = grade ? grade(byId(id), opt.diff) : byId(id);
  document.activeElement?.blur?.();
  if (lv.mode === 'fight') { startFight(lv); return; }
  setTheme(lv.theme);
  reset(lv);
  audio.music(lv.music || lv.id);
  ui.show('hud');
  $('hud').querySelectorAll('.yell,.pop').forEach(e => e.remove());
  $('introsay').className = ''; $('say').style.display = 'none'; clearTeach(); ui.hideCard();
  S.mode = 'run';
  if (!introDone) { introDone = true; S.mode = 'intro'; S.introT = 3.1; } else { swipe(1, .7); opening(); }
  $('intro').hidden = S.mode !== 'intro';
  $('hud').classList.toggle('cine', S.mode === 'intro');
  $('legend').hidden = session > 2;
  feed();
  updReps(0, true);
  compile(); // 這一關的地板、牆在開跑前先編好
  emit('runStart', lv);
}
function opening() { ui.levelCard(level); if (level.lines?.start) bossSay(level.lines.start, 3); }
function feed() { const it = level.items; while (next < it.length && it[next][0] < S.s + 100) spawn(it[next++]); }
const nextLevel = () => level.id === 'daily' ? null : LEVELS[LEVELS.findIndex(l => l.id === level.id) + 1] || null;

function finish() {
  S.mode = 'fin'; S.endT = 0; S.shown = false; S.slide = 0; S.wall = 0; S.y = 0; S.ground = true;
  sfx.win(); audio.music('win'); clearTeach();
  puff(S.x, 2, -S.s - 1, ['#FFB627', '#E2392A', '#2F9E8B', '#D1009A', '#fff'], { n: 60, v: 5, up: 9, s: .14, l: 1.6 });
  $('say').textContent = (level.lines?.win || '喔，其實明天也可以。').replace(/^老闆說：「(.*)」$/, '$1');
  setTimeout(() => { if (S.mode === 'fin') $('say').style.display = 'block'; }, 1100);
}
function crash() { S.mode = 'dead'; S.endT = 0; S.shown = false; S.slide = 0; S.wall = 0; S.ground = true; sfx.crash(); clearTeach(); }
function settle() { finishRun(S.mode === 'fin', ui.grade(), S.mode === 'fin' && !progress.best[level.id]); } // 演出結束，結算
function finishRun(win, g, first, fight = null) {
  const isDaily = level.id === 'daily', id = isDaily ? 'daily-' + (level.date || todayKey()) : level.id, fair = S.fair !== false && isFair();
  session++;
  S.score = Math.round(S.score * (level.scoreK ?? 1)); // 難度倍率
  ending = first && !isDaily && level.id === LEVELS.at(-1).id; // 第一次破最後一關：看結局
  const result = { id, win, score: Math.round(S.score), hits: S.hits, time: S.time, grade: ui.GRADES[g], x: level.diff || 'normal', fair };
  if (win) record(result);
  emit('runEnd', result);
  ui.showEnd(win, { next: win ? nextLevel() : null, isDaily, ending, g, fight, fair });
}
let ending = false;
function goNext() { if (leaveEnd()) return; const n = nextLevel(); if (n) start(n.id); }
function pause(b) {
  if (b && (S.mode === 'run' || S.mode === 'fight')) { dropKeys(); pausedFrom = S.mode; S.mode = 'pause'; $('pause').hidden = false; $('resume').focus({ preventScroll: true }); }
  else if (!b && S.mode === 'pause') { S.mode = pausedFrom; $('pause').hidden = true; document.activeElement?.blur?.(); }
}
let pausedFrom = 'run';
const leaveEnd = () => { if (ending) { ending = false; ui.showEnding(); return true; } return false; };

/* ---------- 每格更新 ---------- */
function introStep(dt) {
  const p = S.introT;
  S.introT -= dt;
  if (p > 2.9 && S.introT <= 2.9) { sfx.boss(); S.yell = 1; $('introsay').className = 'on'; }
  if (p > 1.05 && S.introT <= 1.05) { $('introsay').className = ''; swipe(1, .8); sfx.whoosh(); }
  if (S.introT <= 0) { S.mode = 'run'; $('intro').hidden = true; $('hud').classList.remove('cine'); opening(); }
}
const TIMERS = ['inv', 'cd', 'jbuf', 'sbuf', 'coy', 'mute', 'muteCd', 'stagger', 'white', 'lockFix'];
function runStep(dt) {
  const pr = clamp(S.s / level.len, 0, 1), base = P.v0 + (level.v0 ?? 10) - 10, top = P.v1 + (level.v1 ?? 13.5) - 13.5;
  let v = lerp(base, top, Math.min(1, pr * 1.25));
  if (S.rtx > 0) v += 2;
  S.stun = Math.max(0, S.stun - dt);
  if (S.stun > 0) v *= .55;
  S.v = damp(S.v, v, 8, dt);
  S.s += S.v * dt;
  S.time += dt;
  for (const k of TIMERS) S[k] = Math.max(0, S[k] - dt);
  S.shake = Math.max(0, S.shake - dt * 1.6);
  S.land = Math.max(0, S.land - dt * 5);
  if (S.rtx > 0) { S.rtx -= dt; if (S.rtx <= 0) { S.rtx = 0; S.fps = 60; } }
  S.score += S.v * dt * (S.rtx > 0 ? 2 : 1);
  S.poly = Math.max(12, 48e6 * (1 - pr) ** 1.4 - S.fixed * 2e5);
  for (let i = S.fq.length - 1; i >= 0; i--) if ((S.fq[i].t -= dt) <= 0) { const q = S.fq.splice(i, 1)[0]; doFix(q.o, q.perf); }
  move(dt);
  feed();
  updObs(dt);
  finaleStep(dt);
  updBoss(dt);
  if (S.s >= S.end - 13) finish(); else if (S.fps <= 0) crash();
  if (level.tutorial && !S.taught && S.s > S.T0 - 14) { S.taught = true; pop('教學結束，接下來靠你了', 'top', 0, 3.4); }
}
function finaleStep(dt) {
  if (!level.finale || S.finaleDone) return;
  if (!S.finale) {
    if (S.s < level.finaleAt || !FINALES[level.finale]) return;
    S.finale = FINALES[level.finale]; S.finale.done = false; S.finaleT = 0;
    S.finale.start(level); audio.finale?.(true);
  }
  S.finaleT += dt;
  S.finale.update(dt);
  if (S.finale.done || S.finaleT > 40) { // 40 秒是保險，不讓任何人卡在關底
    S.finaleDone = true; audio.finale?.(false);
    S.end = S.finale.ownGate ? S.s + 14 : S.s + 36; // 沒有自己的門就在前方 36 公尺放會議室大門
    if (!S.finale.ownGate) { placeGate(S.end); S.gateY = 9; }
  }
}
function endStep(dt) {
  S.endT += dt;
  S.v = damp(S.v, 0, 4, dt); S.s += S.v * dt;
  if (S.mode === 'fin') S.s = Math.min(S.s, S.end - 9.5);
  S.y = S.mode === 'dead' ? damp(S.y, S.endT > .35 ? 1.35 + Math.sin(S.t * 3) * .05 : 0, 6, dt) : Math.max(0, S.y - 5 * dt);
  S.x = damp(S.x, S.lane * LW, 8, dt);
  updObs(dt, true);
  if (S.finale) S.finale.update(dt);
  if (S.endT > (S.mode === 'fin' ? 2.9 : 1.7) && !S.shown) { S.shown = true; settle(); }
}
function waveStep(dt) {
  const calm = S.mode === 'title' || S.mode === 'select' || S.mode === 'fin';
  const lead = calm ? 60 : S.rtx > 0 ? 46 : lerp(P.w0, P.w1, clamp((S.fps - 10) / 80, 0, 1));
  S.lead = damp(S.lead, lead, 2.6, dt);
  U.uWave.value = S.s + S.lead;
  if (S.mode === 'run') for (let i = 0; i < 2; i++) if (Math.random() < dt * 45) { // 波前噴出的碎塊
    const x = (Math.random() - .5) * 17;
    puff(x, (Math.abs(x) < 2.6 ? .1 : FLOOR + .1) + Math.random() ** 2 * 4, -U.uWave.value + 1.2, SPARK, SPARK_OPT);
  }
}
const SPARK = ['#FF9A3C', '#FF9A3C', '#2F9E8B', '#F7EFD9', '#FFB627'], SPARK_OPT = { v: 1.2, up: 3, s: .13, l: .8, g: 5 };

function step(dt) {
  if (S.mode === 'fight' || S.mode === 'over') { // 格鬥關自己管鏡頭和動作
    S.t += dt;
    if (S.mode === 'fight') fightStep(dt); else FIGHT.idle?.(dt);
    if (fighting) FIGHT.camera(dt);
    updReps(S.s); updParts(dt); moveSun(S.s);
    return;
  }
  if (S.mode === 'intro') introStep(dt);
  const real = dt;
  if (S.mode === 'run') { dt *= lesson(real) * grabTime(real); S.warn = Math.max(0, S.warn - real); S.sayT -= real; }
  S.t += dt;
  const m = S.mode, run = m === 'run';
  if (run) runStep(dt);
  else if (m === 'intro') {
    S.v = P.v0; S.ph += dt * 15; S.lead = P.w0 + 6; S.stepT -= dt;
    if (S.stepT <= 0) { S.stepT = .36; sfx.step(.7); S.shake = .22; }
    S.shake = Math.max(0, S.shake - dt * 1.6);
  } else if (m === 'title' || m === 'select') { S.s += (m === 'title' ? 8 : 5) * dt; S.v = 8; S.ph += dt * 13; S.x = 0; S.y = 0; }
  else if (m === 'fin' || m === 'dead') endStep(dt);
  waveStep(dt);
  // 幻燈片模式：FPS 太低時，只有背景掉到每秒 8 格
  if (run && S.fps < 30 && S.rtx <= 0) { S.holdT -= dt; if (S.holdT <= 0) { S.holdT = .125; S.holdS = S.s; } decor.position.z = -(S.s - S.holdS); } else { decor.position.z = 0; S.holdT = 0; }
  air.position.z = decor.position.z;
  if (S.gateY > 0) { S.gateY = Math.max(0, S.gateY - dt * 22); gate.position.y = S.gateY; if (!S.gateY) { sfx.thud(); S.shake = Math.max(S.shake, .3); } } else gate.position.y = 0;
  updReps(S.s);
  theme?.update?.(dt, S.s);
  updFlyers();
  updParts(dt);
  presence(dt, real); anim(dt); animBoss(dt); camera(dt); moveSun(S.s);
}

/* ---------- 碰撞框與壓力測試 ---------- */
const colBox = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#00C853', depthTest: false }));
colBox.frustumCulled = false; colBox.renderOrder = 9; colBox.visible = false;
scene.add(colBox);
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
function drawCol() {
  const a = [], box = (x0, y0, z0, x1, y1, z1) => { const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]; for (const [i, j] of EDGES) a.push(...c[i], ...c[j]); };
  box(S.x - .24, S.y, -S.s - .18, S.x + .24, S.y + (S.slide > 0 ? .7 : 1.45), -S.s + .18);
  for (const o of obs) if (!o.pick && !o.wall && !o.kn && o.s < S.s + 40) { const y = o.beam ? [1.02, 1.85] : o.word ? [o.fy, o.fy + .72] : [0, o.top || .9]; box(o.x - o.hw, y[0], -o.s - o.d, o.x + o.hw, y[1], -o.s + o.d); }
  colBox.geometry.dispose();
  colBox.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
}
function setStress(b) {
  opt.stress = b;
  if (b && !stress) {
    stress = new THREE.Group(); decor.add(stress);
    for (const s of [-1, 1]) rep(stress, G.rack0, G.rackC, 1.12, 100, k => [s * (7.9 + (((k % 5) + 5) % 5) * 1.15), FLOOR, -s * H, 1.12, 0], { back: 6, far: true });
  }
  if (stress) stress.visible = b;
  updReps(S.s, true);
}

/* ---------- 繪製 ---------- */
// 後照鏡：每三格更新一次，畫到小貼圖再貼上去
const rt = new THREE.WebGLRenderTarget(lite ? 216 : 330, lite ? 144 : 220, { type: THREE.HalfFloatType, samples: 0 });
const mirror = new THREE.Scene(), flat = new THREE.Camera();
{
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { t: { value: rt.texture } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: 'uniform sampler2D t;varying vec2 u;void main(){gl_FragColor=texture2D(t,u);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    depthTest: false, depthWrite: false,
  }));
  q.frustumCulled = false; mirror.add(q);
}
for (const h of hands) h.g.traverse(o => o.layers.set(2)); // 大手不出現在後照鏡
let rf = 0, rearAt = null, prayed = false;
function drawMirror(r) {
  const shadows = renderer.shadowMap.autoUpdate, near = clamp((6 - S.bossGap) / 4.5, 0, 1), sh = S.shake * .16;
  renderer.shadowMap.autoUpdate = false;
  rear.aspect = r.width / r.height;
  rear.position.set(S.x * .5 + .5 + (Math.random() - .5) * sh, 1.5 + (Math.random() - .5) * sh, -S.s - 3.3);
  rear.lookAt(S.x * .6 - .25, lerp(1.75, 2.35, near), -S.s + 3);
  rear.fov = lerp(54, 66, near); rear.updateProjectionMatrix();
  const pray = S.worship > 0; if (pray !== prayed) { prayed = pray; rear.layers.set(pray ? 1 : 0); if (!pray) { rear.layers.enable(1); rear.layers.enable(3); } } // 膜拜時只拍老闆和神卡，不會被別的東西擋住
  if (pray) { const b = boss.position; rear.position.set(b.x - 7.6, 4.0, b.z - 9.2); rear.lookAt(b.x - .1, 1.25, b.z - 1.5); rear.fov = 42; rear.updateProjectionMatrix(); } // 轉播他膜拜的樣子
  if (lite) decor.visible = false; // 手機的後照鏡只畫跑道和老闆
  renderer.setRenderTarget(rt); renderer.render(scene, rear); renderer.setRenderTarget(null);
  decor.visible = true;
  renderer.shadowMap.autoUpdate = shadows;
}
function draw(dt) {
  if (opt.col) drawCol();
  ui.drawHud(dt);
  renderer.info.reset();
  renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
  renderer.render(scene, cam);
  draw.tri = renderer.info.render.triangles; draw.calls = renderer.info.render.calls;
  if (S.mode !== 'run') return;
  if (!lite || !(rf & 3) || !rearAt) rearAt = $('rear').getBoundingClientRect(); // 手機每四格才量一次位置，省掉重新排版
  const r = rearAt, y = innerHeight - r.bottom;
  if (!r.width) { rearAt = null; return; }
  if (rf++ % (lite ? 4 : 3) === 0) drawMirror(r);
  renderer.setScissorTest(true); renderer.setScissor(r.left, y, r.width, r.height); renderer.setViewport(r.left, y, r.width, r.height);
  renderer.autoClear = false; renderer.render(mirror, flat); renderer.autoClear = true;
  renderer.setScissorTest(false);
}

/* ---------- 輸入 ---------- */
ui.bind({
  openPick, toTitle, start, pause,
  openSchedule: () => { if (!leaveEnd()) openSchedule(); },
  openRank(from) { audio.init(); ui.openRank(LEVELS, from); },
  leaveRank(from) { if (from === 'sched') openSchedule(); else ui.show('title'); },
  redraw: () => draw(0),
  retry: () => start(level.id),
  next: goNext,
  showColliders(b) { opt.col = b; colBox.visible = b; },
  stress: setStress,
});
const KEY = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'f', KeyE: 'g', KeyG: 'g' };
addEventListener('keyup', e => { const k = KEY[e.code]; if (k && held.has(k)) fightKey(k, false); });
addEventListener('blur', () => dropKeys());
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.('input:not([type=range]):not([type=checkbox])')) return;
  const play = S.mode === 'run' || S.mode === 'intro', k = KEY[e.code];
  if (S.mode === 'fight' && k) { e.preventDefault(); if (!e.repeat) fightKey(k, true); return; }
  if (play && k && k !== 'g' && !e.target.matches?.('input[type=range]')) { e.preventDefault(); if (!e.repeat) act(k); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') { if (!$('tune').hidden) ui.tuneOpen(false); else pause(S.mode !== 'pause'); }
  else if (e.code === 'KeyT') ui.tuneOpen($('tune').hidden);
  else if (e.code === 'KeyM') ui.toggleMute();
  else if ((e.code === 'Enter' || e.code === 'Space') && !e.target.matches?.('input,summary,button') && !$('title').hidden) { e.preventDefault(); openPick(); }
});
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, done: false }; canvas.setPointerCapture?.(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!drag || drag.done) return;
  if (S.mode === 'select') { pick.drag = true; pick.to += (e.clientX - drag.x) * -.012; drag.x = e.clientX; return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 26) { drag.done = true; swipeKey(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'l' : 'r') : dy < 0 ? 'u' : 'd'); }
});
function swipeKey(k) { // 觸控：跑酷直接動作；格鬥關當成按住，手指離開才放開（fight.js 自己有按鈕就不送）
  if (S.mode !== 'fight') act(k); else if (!FIGHT.ownTouch) fightKey(k, true);
}
canvas.addEventListener('pointerup', () => {
  pick.drag = false;
  if (drag && !drag.done) { if (S.mode !== 'fight') act('f'); else if (!FIGHT.ownTouch) { fightKey('f', true); setTimeout(() => fightKey('f', false), 80); } }
  else if (!FIGHT.ownTouch) dropKeys();
  drag = null;
});
canvas.addEventListener('pointercancel', () => { pick.drag = false; drag = null; dropKeys(); });
guard({ pause });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

/* ---------- 預熱 ---------- */
// 卡頓的主因：每種東西第一次出現時，顯示卡才開始編譯它的材質。所以開場先把全部障礙、關底、老闆各做一份，畫一次再丟掉
const compileBoth = fn => { const a = fn(scene, cam); renderer.setRenderTarget(rt); const b = fn(scene, rear); renderer.setRenderTarget(null); return [a, b]; };
const compile = () => compileBoth((s, c) => renderer.compile(s, c));
async function prewarm() {
  const keep = { ...S }, tick = () => new Promise(r => setTimeout(r, 0));
  for (const f of Object.values(FINALES)) { try { f.start(LEVELS[0]); compile(); f.dispose?.(); } catch (e) { console.log('@預熱', String(e)); } await tick(); }
  let z = S.s + 12;
  for (const k of Object.keys(KINDS)) { if (!KINDS[k].make || k === 'k') continue; try { spawn(k === 'cr' ? [z, k, 0, null, [[0, 0], [9, -1], [18, 0]]] : [z, k, 0]); } catch (e) { console.log('@預熱', k, String(e)); } z += .7; }
  const extra = wordSample(); extra.position.z = -z; scene.add(extra);
  await Promise.race([Promise.all(compileBoth((s, c) => renderer.compileAsync(s, c))), new Promise(r => setTimeout(r, 6000))]);
  // 真的畫一次（藏起來的也畫），驅動程式才會把管線準備好。畫在同一格裡，畫面上看不到
  const was = []; scene.traverse(o => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
  const cl = cam.layers.mask, rl = rear.layers.mask; cam.layers.enableAll(); rear.layers.enableAll();
  renderer.setScissorTest(true); renderer.setScissor(0, 0, 4, 4); renderer.render(scene, cam); renderer.autoClear = false; renderer.render(mirror, flat); renderer.autoClear = true; renderer.setScissorTest(false);
  renderer.setRenderTarget(rt); renderer.render(scene, rear); renderer.setRenderTarget(null);
  cam.layers.mask = cl; rear.layers.mask = rl; for (const [o, v, c] of was) { o.visible = v; o.frustumCulled = c; }
  scene.remove(extra); clearObs(); next = 0; for (const k of Object.keys(S)) delete S[k]; Object.assign(S, keep);
  $('hud').querySelectorAll('.pop,.yell').forEach(e => e.remove());
}

/* ---------- 迴圈 ---------- */
let lastT = 0, slow = 0, perfT = 0;
const ft = [];
function frame(t) {
  requestAnimationFrame(frame);
  if (lite && t - lastT < 10.5) return; // 120Hz 手機只畫一半，手機不發燙、速度才穩
  let dt = (t - lastT) / 1000;
  lastT = t;
  if (dt > .5) dt = .016;
  ft.push(dt); if (ft.length > 90) ft.shift();
  const sim = Math.min(dt, .05), n = sim > .02 ? 2 : 1;
  if (S.mode !== 'pause') for (let i = 0; i < n; i++) step(sim / n);
  audio.tick({ mode: S.mode, stage: stage(), rtx: S.rtx > 0, fps: S.mode === 'fight' ? FIGHT.musicFps ?? 90 : S.fps });
  draw(sim);
  perfT -= dt;
  if (perfT > 0) return;
  perfT = .5;
  ui.drawPerf(ft, draw.tri, draw.calls);
  if (document.visibilityState !== 'visible' || S.mode === 'pause') { slow = 0; return; }
  govern();
}
// 撐不住就自動降解析度。用中位數看，偶爾一格慢不算；降了兩次都沒有比較快，就是別的原因，還原畫質
const low = lite ? .85 : .75, tried = []; let locked = false;
function govern() {
  if (locked || ft.length < 25) return;
  const mid = [...ft].sort((a, b) => a - b)[ft.length >> 1];
  if (mid <= (lite ? .0195 : .024)) { slow = 0; return; }
  if (++slow < (lite ? 3 : 6) || view.dpr <= low) return;
  slow = 0; tried.push([view.dpr, mid]);
  if (tried.length === 3 && mid > tried[0][1] * .92) { view.dpr = tried[0][0]; locked = true; } else view.dpr = Math.max(low, view.dpr - (lite ? .2 : .25));
  ft.length = 0; resize();
  if (lite) try { localStorage.setItem('mtjy-dpr', view.dpr); } catch { /* 無痕模式 */ }
}
resize();
toTitle();
await prewarm().catch(e => console.log('@預熱失敗', String(e)));
$('load').remove();
window.__g = {
  S, P, opt, G, U, R, obs, LEVELS, THEMES, FINALES, KINDS, cam, hero, me, pick, renderer, progress,
  FIGHT, fightKey, start, step, draw, act, hit, dress, openPick, openSchedule, toTitle, chooseWho: ui.chooseWho, setTheme, byId,
};
requestAnimationFrame(t => { lastT = t; frame(t); });
