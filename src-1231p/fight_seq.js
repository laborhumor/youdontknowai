// 格鬥關過場：開場、必殺 RTX ON、型態轉換、勝利、失敗、時間到。
// 每一段是 step(t, dt)；on(秒) 在那一瞬間成立一次；shot() 指定鏡頭。t 走的是真實時間，和慢動作無關。
import { MBfix, applyEnv, clamp, damp, ez, lerp, mesh } from './engine.js';
import { G } from './state.js';
import { F, p, b, I, X, MV, TUNE, snd, shake, mood, hitBoss, comboEnd } from './fight_core.js';
import { dropAct, dizzy, worship } from './fight_ai.js';

const on = T => F.seq.pt < T && F.seq.t >= T;
const pinP = (n, k) => { p.pin = n; p.pinK = k || 14; }, pinB = (n, mug, k) => { b.pin = n; b.mug = mug; b.pinK = k || 12; };
const CALM = { jaw: .1, brow: -4, lid: .3 }, TALK = { talk: true, brow: -8, lid: .2 };
// 鏡頭：位置、看哪裡、視角；k=0 直接切過去，否則慢慢推
export function shot(px, py, pz, tx, ty, tz, fov, k = 0) { const c = X.cam; c.want = [px, py, pz, tx, ty, tz, fov]; c.k = k; if (!k) { c.now = [...c.want]; } }
const tall = () => innerWidth / innerHeight < .8;           // 直式螢幕鏡頭要退遠一點
const far = z => tall() ? z * 1.75 : z;

export const GOD = 5; // 召喚後無敵幾秒
export function play(name, arg) {
  const s = SEQ[name]; F.seq = { name, t: 0, pt: -1, arg, step: s.step, sim: s.sim ?? 0 };
  p.vx = b.vx = 0; X.hud.unhint(); X.hud.bang(false); I.fBuf = I.uBuf = 0;
  s.start?.(arg);
}
export function stepSeq(real) { const q = F.seq; q.pt = q.t; q.t += real; q.step(q.t, real); }
export function endSeq() { F.seq = null; p.pin = b.pin = b.mug = null; p.yawTo = b.yawTo = undefined; p.z = b.z = 0; p.glow = 0; X.hud.cine(false); X.cam.want = null; F.slow = 1; F.slowT = 0; }
export const canSkip = () => F.seq?.name === 'intro' && F.seq.t > .4 && F.seq.t < 4.3;
export function skip() { if (canSkip()) F.seq.t = 4.29; }

const SEQ = {
  /* 開場：先看會議室，他在講電話；你衝進來；字卡；面對面 */
  intro: {
    start() { p.x = -8.4; b.x = 2.5; b.face = -1; p.face = 1; X.hud.cine(true); X.st.show('open'); X.bo.show('phone'); pinB('phone', TALK); pinP('walk'); X.hud.flash('#05080D', 1, .7); snd('fight_in', 'door'); b.yawTo = 2.5; },
    step(t, dt) {
      const ox = tall() ? 1.2 : 0; if (on(0)) shot(-3.6 + ox, 3.7, far(9.6), ox, 2.4, -3, 44); if (on(.03)) shot(-1.0 + ox, 2.5, far(8.2), .3 + ox * .7, 1.8, -1, 40, .8);
      if (on(.25)) X.hud.card('今天還沒過完', '跟老闆當面談', '23:59', 1.75);
      if (t > .7 && t < 1.8) { p.x = lerp(-8.4, -2.6, ez(clamp((t - .7) / 1.05, 0, 1))); p.ph += dt * 17; p.vx = 5; if (Math.floor(t * 9) !== Math.floor((t - dt) * 9)) snd('step', 'step', .25); } else p.vx = 0;
      if (on(1.8)) { pinP('pant'); X.fx.cubes.emit(p.x + .4, .1, .3, ['#8FB7B2'], 8, { dx: 1, v: 3 }); }
      if (on(2.1)) { shot(b.x - 2.6, 1.0, far(3.6), b.x - .2, 2.15, 0, 42); X.st.show('p1'); b.yawTo = 1.9; }
      if (on(2.15)) shot(b.x - 2.2, 1.15, far(3.3), b.x - .1, 2.2, 0, 40, 1.4);
      if (on(2.2)) { X.hud.say('你來了。坐。', .95); snd('boss_talk', 'bossin'); pinB('idle', TALK); }
      if (on(3.2)) { X.hud.say('不用坐，很快。', 1.0); snd('boss_talk', 'bossin'); pinB('point', TALK); }
      if (on(4.3)) { b.yawTo = undefined; pinP(null); pinB(null); p.x = -2.6; p.vx = 0; p.st = 'free'; b.st = 'idle'; b.wait = 2.6; F.live = true; X.hud.form('第一型態　願景型', 1); endSeq(); X.hud.card('會談開始', '', '第一型態　願景型', 1.1, 'boss'); snd('bell', 'full'); X.keys(3.4); }
    },
  },

  /* 必殺：RTX ON。拳拳都在減面，最後把老闆減到剩 12 面 */
  rtx: {
    start() { p.en = 0; p.junk.fill(false); F.dark = false; X.st.light(.18, 12); X.hud.dark(false); X.hud.rtx(true); X.hud.cine(true); dropAct(); b.st = 'lock'; p.st = 'lock'; X.fx.cord.visible = false; p.vy = 0; p.y = 0; F.sp = X.st.slide; X.hud.hush(true);
      pinP('charge', 30); pinB(F.phase === 1 ? 'dizzy' : 'guard', { jaw: .6, brow: -22 }); X.hud.flash('#FFF3C8', .9, .3); snd('rtx', 'rtx'); X.st.show('rtx'); b.face = p.x < b.x ? -1 : 1; p.face = -b.face; X.fx.rays.visible = true; F.rn = 0; F.rdmg = 0; },
    step(t, dt) {
      const f = p.face, R = X.fx.rays;
      if (on(0)) shot(p.x + f * 2.0, .75, far(3.0), p.x, 1.45, 0, 44); if (on(.03)) shot(p.x + f * 1.5, .85, far(2.5), p.x, 1.5, 0, 40, 2);
      R.position.set(p.x, 1.5, -.9); R.scale.setScalar(6.5 + Math.sin(t * 20) * .4); R.material.opacity = t < .9 ? 1 : .4; p.glow = .16 + Math.sin(t * 50) * .08;
      if (on(.18)) { pinP('rtx', 20); X.hud.card('RTX ON', '', '', .72, 'gold'); X.fx.ring(p.x, 1.4, .5, 7, .5, '#FFBE2E'); X.fx.cubes.emit(p.x, 1.2, 0, ['#FFBE2E', '#FFF3C8', '#fff'], 34, { dy: .6, v: 9, s: .13, g: 2, l: .8 }); shake(.4); X.st.glow(24, '#FFBE2E', p.x, 1.6, 1.2); }
      if (on(.9)) { const x = clamp(b.x - f * 1.5, -F.half, F.half); shot((x + b.x) / 2 - f * .6, 1.5, far(5.6), (x + b.x) / 2, 1.55, 0, 42, 9); }
      if (t > .9 && t < 1.0) { p.x = damp(p.x, b.x - f * 1.5, 30, dt); pinP('dash', 40); }
      const n = 9, k = Math.floor((t - 1.0) / .085);
      if (t > 1.0 && k < n && k >= F.rn) { // 九連打
        F.rn = k + 1; p.x = b.x - f * 1.5; pinP(k % 2 ? 'hook1' : 'jab1', 60); b.side ^= 1; pinB(k % 2 ? 'hitA' : 'hitB', { jaw: 1, brow: -24, dead: true }, 50);
        hitBoss({ ...MV.j1, dmg: 4.4, stop: .02, push: 0, snd: k % 2 ? ['punch2', 'fix'] : ['punch1', 'fix'] }, { force: true }); F.stop = 0; shake(.3); X.st.glow(20, k % 2 ? '#FFBE2E' : '#8FE8FF', b.x - f, 1.6, 1.2);
        X.fx.tris.emit(b.x, 1.7, .4, ['#3E6FD0', '#D3DDF6', '#8FE8FF', '#FFBE2E'], 10, { dx: f, dy: .4, v: 9, sp: 1, s: .22, l: .7, g: 5 });
      }
      if (on(1.8)) { pinP('up0', 40); shot(b.x - f * .9, .7, far(4.2), b.x - f * .3, 1.9, 0, 46, 14); }
      if (on(1.95)) {
        pinP('up1', 70); hitBoss({ ...MV.up, dmg: 30, stop: .2, push: 0, snd: ['rtx_hit', 'boom'] }, { force: true }); shake(.9); X.hud.flash('#ffffff', .8, .3);
        X.bo.setLow(true); b.pin = null; X.fx.tris.emit(b.x, 2, .3, ['#3E6FD0', '#D3DDF6', '#8FE8FF', '#ffffff'], 60, { dx: f * .5, dy: 1, v: 12, sp: 1.1, s: .28, l: 1.1, g: 9 }); X.fx.ring(b.x, 1.8, .6, 9, .6, '#FFBE2E'); X.fx.star(b.x - f * .4, 1.9, 1.0, 3, .3); F.vy = 7.5; b.y = .01; b.spin = 0;
        X.hud.pop('48,216 面 → 12 面', 'big', b.x, 3.6);
      }
      if (t > 1.95 && b.y > 0) { const q = dt * (t < 2.3 ? .4 : 1); F.vy -= 18 * q; b.y = Math.max(0, b.y + F.vy * q); b.x = clamp(b.x + f * 2.4 * q, -F.half, F.half); b.spin += q * 7; if (b.y <= 0) { snd('low_land', 'thud'); shake(.5); b.spin = 0; X.fx.cubes.emit(b.x, .1, .3, ['#8FB7B2', '#E3A47E'], 14, { dy: .5, v: 5 }); } }
      X.bo.low.rotation.x = b.spin || 0;
      if (on(2.35)) { pinP('up2', 10); shot(b.x - f * 1.4, 1.5, far(6.4), b.x - f * .6, 1.6, 0, 42, 4); }
      if (on(3.0)) { // 還原
        X.fx.rays.visible = false; X.hud.rtx(false); X.st.light(1, 6); X.st.glow(0, '#FFBE2E', 0, 0, 0); X.st.show(F.phase === 1 ? 'p1' : 'p2'); b.y = 0; b.spin = 0; X.bo.low.rotation.x = 0; p.st = 'free'; p.inv = .8; endSeq(); dizzy(1.6); b.hop = true;
        if (b.hp <= 0) return; b.lowT = 1.1; X.hud.say('我怎麼變方的？', 1.2);
      }
    },
  },

  /* 召喚 CEO（一場一次）：我方補滿、五秒無敵，老闆跪下來拜 */
  summon: {
    start() { X.clearShots(); dropAct(); comboEnd(); F.dark = false; X.hud.dark(false); X.bo.setLow(false); b.lowT = 0; b.y = 0; b.chair = b.plop = false; X.st.chair.visible = false; X.bo.show(F.phase === 1 ? 'phone' : 'calc'); X.hud.rtx(false); X.fx.rays.visible = false; X.fx.cord.visible = false;
      b.st = p.st = 'lock'; p.mv = null; p.y = p.vy = 0; p.inv = 0; b.face = p.x < b.x ? -1 : 1; p.face = -b.face; X.hud.cine(true); X.hud.hush(true); X.hud.god('used'); X.st.light(.3, 10); X.hud.flash('#FFF3C8', .85, .35); pinP('charge', 30); pinB('look', { jaw: .4, brow: -14 }); snd('god', 'full'); F.gx = clamp(p.x - p.face * 1.9, -F.half - .6, F.half + .6); },
    step(t) {
      const f = p.face, R = X.fx.rays, cx = F.gx * .62 + p.x * .38; // 鏡頭看大神和主角中間
      if (on(0)) shot(p.x + f * 2.1, .7, far(3.3), p.x, 1.5, 0, 46); if (on(.03)) shot(p.x + f * 1.8, .75, far(2.9), p.x, 1.7, 0, 42, 2);
      if (on(.34)) { pinP('win', 26); X.god.show(F.gx); R.visible = true; X.st.glow(9, '#FFBE2E', F.gx, 2.6, -1); shake(.35); mood(2, 7); X.st.cheer(5); shot(cx + f * .5, 1.0, far(7.0), cx + f * .2, 1.75, -1.5, 48); }
      if (t > .34) { R.position.set(F.gx, 2.9, -3.7); R.scale.setScalar(11 + Math.sin(t * 9) * .5); R.material.opacity = t < 1.3 ? .8 : .4; p.glow = .06 + Math.sin(t * 30) * .03; }
      if (on(.36)) shot(cx + f * .2, 1.1, far(6.2), cx, 1.75, -1.5, 46, 1.4);
      if (on(.55)) { X.hud.card('CEO 降臨', 'FPS 補滿　無敵 5 秒', '「效益報告好了嗎？」', 1.4, 'gold god'); X.fx.ring(p.x, .05, .4, 7, .6, '#FFBE2E', true); X.fx.cubes.emit(F.gx, 3, -1.5, ['#FFBE2E', '#FFF3C8', '#8CF7DE'], 46, { dy: .4, v: 9, s: .15, g: 2, l: 1 }); }
      if (on(.8)) { p.max = TUNE.fps; p.hp = p.max; p.cuts = 0; p.noPack = p.noShoes = 0; X.hud.pop('FPS 補滿', 'good', p.x, 2.7); snd('cof', 'cof'); }
      if (on(1.3)) { shot(b.x + b.face * 2.6, 1.3, far(5.0), b.x + b.face * .5, 1.35, 0, 42); pinB('kneel', { jaw: 1, brow: -26 }, 22); snd('kneel', 'thud'); shake(.3); X.hud.say('執……執行長！', 1.1); X.fx.cubes.emit(b.x, .1, .3, ['#8FB7B2', '#fff'], 14, { dy: .5, v: 5 }); }
      if (on(2.05)) { p.st = 'free'; endSeq(); worship(); F.godT = GOD; X.st.light(.78, 5); X.hud.unhint(); X.hud.hint(['空白鍵'], ['攻擊'], '他沒有防備，盡量打', 1.8, true); }
    },
  },

  /* 型態轉換：願景破滅→脫外套→老花眼鏡、袖套、計算機 */
  phase2: {
    start() { dropAct(); b.st = p.st = 'lock'; comboEnd(); X.bo.setLow(false); b.lowT = 0; X.fx.rays.visible = false; X.clearShots(); snd('ko', 'burst'); X.hud.flash('#ffffff', .9, .4); shake(.7); X.hud.cine(true); X.hud.hush(true); X.hud.dark(false); F.dark = false; X.st.light(1); pinB('hitUp', { jaw: 1, brow: -24, dead: true }, 40); F.slow = .2; b.k0 = b.x; X.st.cheer(5); mood(2, 2); if (Math.abs(p.x - b.x) > 4) p.x = b.x + (p.x < b.x ? -3 : 3); p.y = 0; },
    step(t, dt) {
      const f = b.face, side = b.x > 0 ? -1 : 1;
      if (on(0)) shot(b.x + f * 1.8, .8, far(4.4), b.x + f * .2, 1.7, 0, 44); if (on(.03)) shot(b.x + f * 1.4, .9, far(3.9), b.x, 1.6, 0, 42, 1);
      if (t < .9) b.x = clamp(b.k0 - f * ez(t / .9) * 1.0, -F.half, F.half);
      if (on(.5)) X.hud.card('願景破滅', '', 'K.O.？', 1.15, 'boss');
      if (on(.55)) pinP('win', 8);
      if (on(.75)) { F.slow = 1; pinB('flat', { jaw: 1, dead: true }, 9); } if (on(1.0)) { snd('fall', 'boom'); shake(.5); X.fx.cubes.emit(b.x, .1, .3, ['#8FB7B2', '#fff'], 18, { dy: .5, v: 6 }); }
      if (on(1.75)) { shot(b.x + f * 2.0, 1.5, far(5.0), b.x, 1.7, 0, 40, 2.4); pinB('getup', { jaw: .1, brow: 16 }, 7); pinP('stance', 6); X.st.show('cost', '預算檢討', '請稍候'); mood(.3, 2); }
      if (on(2.3)) { X.bo.show(); pinB('coat1', { jaw: .1, brow: 20 }, 9); b.yawTo = 2.6; X.hud.say('好。', .8); snd('boss_low', 'bossin'); }
      if (on(3.0)) { // 外套飛出去
        const J = X.fx.jacket; J.visible = true; J.position.set(b.x, 1.6, .3); F.jv = [f * -2.2, 4.4, 6.4]; pinB('coat2', { jaw: .9, brow: 24, angry: true }, 40); X.bo.setLook(1); X.bo.show(); snd('jacket', 'suit'); shake(.4); X.hud.flash('#ffffff', .7, .2); X.fx.ring(b.x, 1.5, .5, 5, .4, '#4FB08B'); X.fx.cubes.emit(b.x, 1.5, .4, ['#46507A', '#fff', '#9AA0A8'], 26, { dy: .5, v: 8, s: .13 });
        applyEnv({ ...X.env, ...X.env2 }); X.relight();
      }
      if (F.jv && X.fx.jacket.visible) { const J = X.fx.jacket; F.jv[1] -= 9 * dt; J.position.x += F.jv[0] * dt; J.position.y += F.jv[1] * dt; J.position.z += F.jv[2] * dt; J.rotation.x += dt * 5; J.rotation.z += dt * 4; if (J.position.y < -1) J.visible = false; }
      if (on(3.6)) { shot(b.x - .1 + f * .9, 2.0, far(4.0), b.x, 2.1, 0, 38); pinB('specs', { jaw: .1, brow: 14 }, 12); }
      if (on(3.65)) shot(b.x - .1 + f * .6, 2.1, far(3.4), b.x, 2.2, 0, 36, 1.6);
      if (on(4.05)) { b.glare = 1; snd('glasses', 'reveal'); X.fx.star(b.x + f * .42, 2.6, .75, .8, .3); X.hud.say('那我們來談成本。', 1.7); snd('boss_low', 'bossin'); b.mug = { talk: true, brow: 16 }; }
      if (on(5.0)) b.glare = 0;
      if (on(5.75)) { shot(b.x + f * 2.0, 1.2, far(5.6), b.x + f * .3, 1.5, 0, 42); pinB('guard', { jaw: .3, brow: 20, lid: .2 }, 26); X.bo.show('calc'); snd('calc', 'print'); shake(.35); X.hud.card('Cost Down 型', '省到底，連你也省', '第二型態', 1.3, 'boss low'); X.st.show('p2'); X.fx.ring(b.x + f * .8, 1.4, 1, 4, .4, '#4FB08B'); }
      if (on(5.8)) shot(b.x + f * 1.7, 1.2, far(5.1), b.x + f * .25, 1.5, 0, 40, 1.2);
      if (on(7.1)) { // 同事偷塞咖啡
        b.yawTo = undefined; shot(p.x + 1.2, 1.2, far(3.8), p.x + .1, 1.4, 0, 42); const c = X.cup; c.visible = true; F.cup = 0; F.cx = p.x; snd('toss', 'whoosh'); X.st.cheer(4);
      }
      if (F.cup !== undefined && F.cup < 1) { F.cup = Math.min(1, F.cup + dt / .45); const k = F.cup, c = X.cup; c.position.set(lerp(p.x + 3, p.x + p.face * .34, k), lerp(1.6, 1.78, k) + Math.sin(k * Math.PI) * 1.2, lerp(-3, 1.0, k)); c.rotation.z = (1 - k) * 9 + .5 * p.face * k; if (k >= 1) { snd('cof', 'cof'); pinP('drink', 16); p.hp = Math.min(p.max, p.hp + 30); X.hud.pop('同事偷塞咖啡　FPS +30', 'good', p.x, 2.7); X.fx.cubes.emit(p.x + p.face * .4, 1.7, .4, ['#8CF7C8', '#fff'], 12, { dy: 1, v: 3, g: -2 }); mood(1.6, 2); } }
      if (on(8.35)) {
        X.cup.visible = false; F.cup = undefined; F.jv = null; const b2 = TUNE.boss[1] * F.bossK; F.phase = 2; b.hp = b.max = b2; b.n = 0; b.last = ''; b.armor = 0; p.st = 'free'; b.st = 'idle'; b.wait = 1.3; p.inv = 1; X.hud.form('第二型態　Cost Down 型', 2); X.hud.junk(p.junk); endSeq(); X.music('fight2'); X.hud.card('繼續談', '', '', .8, 'boss'); snd('bell', 'full');
      }
    },
  },

  /* 贏了：最後一擊慢動作→跪在請購單前→核准→歡呼→清單 */
  win: {
    start(o) { const f = p.x < b.x ? 1 : -1; dropAct(); X.clearShots(); b.st = p.st = 'lock'; b.lowT = 0; X.bo.setLow(false); F.dark = false; X.hud.dark(false); X.hud.rtx(false); X.fx.rays.visible = false; X.st.light(1); X.hud.cine(true); X.hud.hush(true); p.face = f; b.face = -f; p.y = 0; F.late = !!o?.late; X.bo.show(); X.st.chair.visible = false;
      if (F.late) { F.seq.t = F.seq.pt = 1.55; pinB('look', CALM); pinP('stance'); return; }
      F.slow = .12; pinP('up1', 60); pinB('hitUp', { jaw: 1, brow: -24, dead: true }, 40); snd('ko', 'burst'); X.hud.flash('#ffffff', .75, .4); shake(.8); b.k0 = b.x; p.x = clamp(b.x - f * 1.5, -F.half, F.half); X.fx.tris.emit(b.x, 1.8, .4, ['#3E6FD0', '#fff', '#8FE8FF', '#FFBE2E'], 50, { dx: f, dy: .7, v: 9, s: .24, l: 1.2, g: 6 }); X.fx.star(b.x - f * .6, 1.8, .9, 2, .5); },
    step(t, dt) {
      const f = p.face;
      if (on(0)) shot(b.x - f * 2.3, .6, far(3.0), b.x - f * .3, 1.8, 0, 46); if (on(.03)) shot(b.x - f * 1.9, .75, far(2.6), b.x - f * .2, 1.9, 0, 40, 1.2);
      if (t < 1.3 && !F.late) b.x = clamp(b.k0 + f * ez(t / 1.3) * .9, -F.half, F.half);
      if (on(1.25)) { F.slow = 1; pinB('kneel', { jaw: .6, brow: -22, dead: false }, 8); snd('kneel', 'thud'); shake(.25); }
      if (on(1.6)) { // 走到請購單前面
        const c = clamp(b.x, -3.4, 3.4); b.x = c + f * .9; p.x = c - f * 1.7; X.fx.paintForm(false); X.fx.form.visible = true; X.fx.form.position.set(b.x - f * 1.15, .03, .25); b.yawTo = 2.35; pinB('kneel', { jaw: .15, brow: -20 }, 10); pinP('stance', 10); X.bo.show('stamp'); X.st.show('cost', '請購單', '主管簽核：＿＿＿＿');
        shot(b.x - f * 1.9, 1.5, far(5.0), b.x - f * .5, 1.15, 0, 42); mood(.2, 2);
      }
      if (on(1.65)) shot(b.x - f * 1.6, 1.2, far(4.3), b.x - f * .45, 1.15, 0, 40, 1);
      if (on(2.3)) { X.hud.say(F.late ? '……已經明天了？' : '……好啦。', 1.3); snd('boss_low', 'bossin'); b.mug = { talk: true, brow: -20 }; }
      if (on(3.3)) { pinB('sign1', { jaw: .3, brow: -10 }, 9); snd('swing', 'whoosh'); }
      if (on(3.95)) { pinB('sign2', { jaw: .5, brow: 10 }, 60); }
      if (on(4.05)) { X.fx.paintForm(true); snd('approve', 'stamp'); shake(.6); X.hud.flash('#fff', .5, .2); X.hud.card('核准', '', '', 1.5, 'stamp'); X.fx.ring(b.x - f * 1.15, .06, .3, 5, .5, '#E2392A', true); X.fx.cubes.emit(b.x - f * 1.15, .2, .3, ['#E2392A', '#fff'], 20, { dy: 1, v: 6 }); X.st.show('win'); X.st.cheer(5.5); mood(2.4, 9); snd('crowd_win', 'win'); X.music('win'); }
      if (on(5.3)) { { const T = tall(), o = T ? 0 : 1.0; shot(b.x - f * 1.05 + o, 1.7, T ? 11.4 : 6.8, b.x - f * 1.05 + o, T ? .1 : 1.6, 0, 42, 2.2); } pinB('look', { talk: true, brow: -14, lid: .2 }, 8); X.hud.say('那明天早上給我。', 2.4, 'big'); snd('boss_low', 'bossin'); pinP('win', 14); }
      if (t > 4.1 && Math.random() < dt * 26) X.fx.cubes.emit(b.x - f * 1 + (Math.random() - .5) * 9, 5.4, -1.5 + Math.random() * 2.5, ['#FFBE2E', '#E2392A', '#2F9E8B', '#D1009A', '#fff', '#8CC4EA'], 1, { dy: -.1, v: 1.5, s: .15, l: 2.6, g: 2.4 });
      if (t > 5.3) { const q = Math.abs(Math.sin((t - 5.3) * 6)); p.y = q * .42; if (Math.floor((t - 5.3) * 1.9) !== Math.floor((t - dt - 5.3) * 1.9)) X.st.cheer(4.5); }
      // 下一行的 Amsys、機械腳臂、Abobe 是故意寫錯的梗，不要改正
      if (on(6.2)) { X.hud.approve(['新螢幕', '椅子 12 張', '咖啡機一台', 'Amsys', '機械腳臂', 'Abobe']); snd('list', 'cof'); }
      if (on(9.4)) X.finish('win');
    },
  },

  /* 輸了：燈全暗，一盞一盞亮回來 */
  lose: {
    start() { dropAct(); X.clearShots(); b.st = p.st = 'lock'; b.lowT = 0; X.bo.setLow(false); F.dark = false; X.hud.rtx(false); X.hud.dark(false); X.hud.cine(true); X.hud.hush(true); X.fx.rays.visible = false; F.slow = .25; snd('ko', 'crash'); X.hud.flash('#E2392A', .6, .5); pinP('fly', 40); shake(.7); b.face = p.x < b.x ? -1 : 1; p.face = -b.face; p.y = 0; X.bo.show(F.phase === 1 ? 'phone' : 'calc'); X.st.chair.visible = false; pinB(F.phase === 1 ? 'idle' : 'idle2', CALM); },
    step(t, dt) {
      const f = p.face;
      if (on(0)) shot(p.x - f * 1.2, .9, far(3.6), p.x + f * .3, 1.2, 0, 44); if (on(.03)) shot(p.x - f * .9, 1.0, far(3.2), p.x + f * .2, .9, 0, 42, 1.4);
      if (on(.55)) { F.slow = 1; pinP('down', 10); } if (on(.9)) { snd('fall', 'thud'); shake(.35); }
      if (on(1.2)) { for (let i = 0; i < 4; i++) X.st.lamp(i, 0); X.st.light(0, 7); X.music('none'); snd('lights_off', 'clunk'); X.st.show('off'); }
      if (on(1.9)) { p.x = clamp(p.x, -2.6, 2.6); b.x = p.x + f * 2.3; pinP('beat', 30); b.yawTo = 2.2; shot(p.x + f * .9, 1.7, far(6.6), p.x + f * 1.1, 1.45, 0, 42); pinB('phone', CALM, 30); X.bo.show('phone'); }
      for (let i = 0; i < 4; i++) if (on(2.1 + i * .38)) { X.st.light([.45, .6, .8, 1][i], 14); for (let j = 0; j <= i; j++) X.st.lamp([1, 2, 0, 3][j], 1); snd('lamp', 'ui'); shake(.06); }
      if (on(1.95)) shot(p.x + f * .9, 1.4, far(5.9), p.x + f * 1.1, 1.42, 0, 40, .7);
      if (on(3.5)) { X.st.show('lose'); X.hud.say('那今天做完再走。', 2.4, 'big'); snd('boss_low', 'boss'); pinB(F.phase === 1 ? 'laugh' : 'idle2', { talk: true, brow: -12, lid: .35 }, 10); mood(.1, 9); }
      if (on(6.1)) X.finish('lose');
    },
  },

  /* 24:00：今天過完了，看誰剩得多 */
  timeup: {
    start() { dropAct(); X.clearShots(); b.st = p.st = 'lock'; p.y = 0; X.hud.cine(true); X.hud.hush(true); X.st.light(1); F.dark = false; X.hud.dark(false); snd('midnight', 'full'); X.hud.flash('#ffffff', .7, .5); pinP('stance'); pinB(F.phase === 1 ? 'phone' : 'idle2', { jaw: .3, brow: -20 }); X.hud.card('今天過完了', '', '24:00', 2.0); shot((p.x + b.x) / 2, 2.0, far(9), (p.x + b.x) / 2, 1.8, 0, 42, 2); },
    step(t) { if (on(2.2)) { const total = F.phase === 1 ? b.hp + TUNE.boss[1] * F.bossK : b.hp, k = total / ((TUNE.boss[0] + TUNE.boss[1]) * F.bossK); if (p.hp / TUNE.fps >= k) play('win', { late: true }); else play('lose'); } },
  },
};
export function makeCup(parent) { const m = mesh(G.cup, MBfix); m.visible = false; m.scale.setScalar(.9); parent.add(m); return m; }
