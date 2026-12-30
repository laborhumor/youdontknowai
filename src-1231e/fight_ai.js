// 格鬥關老闆：出招表、反應、動畫。
// 每一招是一個物件：at(秒) 在那一瞬間成立一次；open＝可以被打斷；prep 是預備動作，全部 ≥0.45 秒。
import { THREE, clamp, damp, lerp } from './engine.js';
import { BS } from './fight_boss.js';
import { AI_BEATS } from './fight_hud.js';
import { F, p, b, X, snd, shake, slowmo, mood, pick, hurt, isPerfect, guarding, perfect, tip, first, gain } from './fight_core.js';
import { YAW } from './fight_player.js';
import { bow } from './gpu.js';

const D2 = () => Math.abs(b.x - p.x), ahead = () => (p.x - b.x) * b.face; // ahead：玩家在老闆正面多遠
const at = T => b.pat < T && b.at >= T;
const go = (st, t = 0) => { b.st = st; b.t = t; };
const say = (t, s, c) => X.hud.say(t, s, c);
const stepTo = (want, spd, dt) => { const d = D2(); b.vx = damp(b.vx, d > want ? b.face * spd : 0, 12, dt); };

const shout = t => X.hud.pop(t, 'big', b.x + b.face * 1.75, 2.75);   // 大跳字放在兩人中間，不要疊到老闆的對話框

/* ---------- 語錄 ---------- */
const TAUNTS = ['這個 AI 一下就好了吧？', '我兒子都會用。', '網路上說三秒就好。'];
const PIES = [['明年一定加薪', '升遷', '認股', '股東'], ['認股', '夢想', '願景', '空氣'], ['升遷', '年終', '尾牙', '抽獎']];
const HIT_SAY = ['咦？', '等一下！', '我還沒講完！', '這個可以談！'], P2_SAY = ['這樣很浪費！', '輕一點，會壞！', '這要花錢的！'];

/* ---------- 第一型態 ---------- */
const ACT = {
  // 主打嘲諷：「你不懂怎麼用 AI」一字一拍。講完回血；講話中被打＝反擊加倍
  taunt: {
    dur: 2.5, open: () => true,
    start() { b.main = b.forceMain || Math.random() < .68; b.forceMain = false; b.line = pick(TAUNTS); tip('taunt', ['空白鍵'], ['攻擊'], '他在講話，趁現在打！反擊加倍', { max: 3, sec: 2.2 }); },
    step() {
      const end = b.main ? 1.95 : 1.7;
      if (at(.12)) { b.talk = true; if (b.main) { X.hud.sayAI(2.35, b.x > X.cam.now[0]); X.st.show('ai'); snd('taunt_ai', 'boss'); } else { say(b.line, 1.75); X.st.show('talk', b.line); snd('boss_talk', 'bossin'); } }
      if (b.main) { for (const q of AI_BEATS) if (q && at(.12 + q)) { shake(.13); X.fx.ring(b.x + b.face * .9, 2.1, .6, 2.6, .32, '#A56BEA'); b.beat = .11; F.punch = Math.max(F.punch, .22); } }
      else if (b.talk && Math.floor(b.at * 7) !== Math.floor(b.pat * 7)) b.beat = .08;
      if (at(end)) { b.talk = false; const h = b.max * .04; b.hp = Math.min(b.max, b.hp + h); snd('heal', 'relief'); X.hud.pop('自我感覺良好 +4%', 'good', b.x, 3.2); X.fx.cubes.emit(b.x, 1.4, .5, ['#8CF7C8', '#fff'], 14, { dy: 1, v: 3, sp: .7, g: -3, l: .9 }); mood(.3, .8); }
    },
    pose: t => t > (b.main ? 1.95 : 1.7) ? 'laugh' : 'point', stop() { b.talk = false; X.hud.hush(); },
  },
  // 手機重拍：舉高→砸下去
  smash: {
    dur: 1.45, open: t => t > .86, track: 'smash',
    start() { tip('smash', ['↓'], ['蹲'], '蹲下防禦。快打到的瞬間才按，就是「退件」', { max: 3, sec: 1.6 }); snd('phone_up', 'buzz'); },
    step(dt) {
      if (b.at < .46) stepTo(1.9, 4.2, dt); else b.vx = damp(b.vx, 0, 16, dt);
      if (at(.6)) X.fx.arc(b.x + b.face * .5, 2.0, .9, 2.2, 1.1, b.face, '#C9BDF2', { d: .24 });
      if (at(.68)) {
        const x = b.x + b.face * 1.55; snd('phone_slam', 'thud'); shake(.42); X.fx.ring(x, .05, 0, 4.6, .42, '#ffffff', true); X.fx.crack(x, 2.3); X.fx.cubes.emit(x, .1, .3, ['#8FB7B2', '#C9D8E6', '#9FE4F2'], 16, { dy: .8, v: 6, s: .12 });
        if (ahead() > -.5 && ahead() < 2.75 && p.y < 1.3) hurt({ dmg: 13, dir: b.face, text: '未接來電 99+　FPS −13' });
      }
    },
  },
  // 畫大餅：滾來用跳的、飛來用蹲的，靠近時出拳打破
  pie: {
    dur: 1.75, open: t => t < .85 || t > 1.35, track: 'pie',
    start() { b.kind = b.forceKind || pick(['roll', 'fly']); b.forceKind = ''; b.lab = PIES[b.n % 3]; b.twin = b.hp < b.max * .5 && Math.random() < .55; X.st.show('pie', b.lab[0]); snd('pie_draw', 'print'); X.bo.show('marker'); say(b.lab[0] + '！', 1.5); },
    step(dt) {
      const d = X.fx.drawing; b.vx = damp(b.vx, D2() < 2.6 ? -b.face * 2.6 : 0, 8, dt);
      if (b.at < 1.02) {
        const k = clamp((b.at - .12) / .66, 0, 1); d.visible = b.at > .1; X.fx.draw(k, b.lab[0]);
        const g = b.at > .85 ? (b.at - .85) / .17 : 0, s = lerp(1.9, 1.3, g) * (1 + Math.sin(b.at * 24) * .02);
        d.position.set(b.x + b.face * lerp(1.65, 1.3, g), lerp(2.35, b.kind === 'roll' ? .72 : 1.5, g), .75); d.scale.setScalar(s);
        if (Math.floor(b.at * 30) !== Math.floor(b.pat * 30) && k < 1) { const a = k * 6.28 - 1.57; X.fx.cubes.emit(d.position.x + Math.cos(a) * s * .48, d.position.y - Math.sin(a) * s * .48, .8, ['#7A3FC2', '#fff'], 1, { v: 1.5, s: .07, l: .4 }); }
      }
      if (at(1.02)) { d.visible = false; X.launchPie(b.kind, b.lab, first('pie' + b.kind) ? .82 : 1); if (b.kind === 'roll') tip('roll', ['↑'], ['跳'], '大餅滾過來了，跳！'); else tip('fly', ['↓'], ['蹲'], '大餅飛過來了，蹲低'); }
      if (at(1.5) && b.twin) X.launchPie(b.kind === 'roll' ? 'fly' : 'roll', PIES[(b.n + 1) % 3], 1);
    },
    stop() { X.fx.drawing.visible = false; X.bo.show('phone'); },
  },
  // 衝撞：掃腿絆倒、衝刺閃過、格擋
  charge: {
    dur: 2.6, open: () => false,
    start() { b.ram = false; b.ramHit = false; b.ramV = first('ram') ? 8.6 : 10.8; say('這個很急！', 1.0); tip('charge', ['↓', '＋', '空白鍵'], ['蹲', '＋', '攻擊'], '他衝過來時掃腿，絆倒他', { max: 3 }); snd('steam', 'suit'); },
    step(dt) {
      if (b.at < .75) { b.vx = damp(b.vx, -b.face * .9, 8, dt); if (Math.random() < dt * 40) for (const s of [-1, 1]) X.fx.cubes.emit(b.x - b.face * .3, 2.35, s * .5, ['#fff', '#E6ECF2'], 1, { dx: -b.face * .4, dy: .6, v: 3, sp: .3, s: .16, l: .5, g: -4 }); if (at(.3) || at(.55)) { snd('step', 'step', .7); shake(.1); X.fx.cubes.emit(b.x - b.face * .5, .1, .3, ['#8FB7B2'], 5, { dx: -b.face, v: 4 }); } return; }
      if (at(.75)) { b.ram = true; b.x0 = b.x; snd('charge_run', 'boss'); }
      if (!b.ram) { b.vx = damp(b.vx, 0, 6, dt); if (b.at > b.endAt) { endAct(.7); } return; }
      b.vx = damp(b.vx, b.face * b.ramV, 14, dt);
      if (Math.floor(b.at * 9) !== Math.floor(b.pat * 9)) { snd('step', 'step', .5); shake(.16); X.fx.cubes.emit(b.x, .1, .3, ['#8FB7B2', '#C9D8E6'], 4, { dx: -b.face, dy: .5, v: 4, s: .12 }); }
      if (!b.ramHit && Math.abs(p.x - b.x) < 1.05 && p.y < 2) {
        const r = hurt({ dmg: 15, dir: b.face, heavy: true, chip: .3, text: '被急件撞飛　FPS −15' });
        if (r !== 'inv') b.ramHit = true;
        if (r === 'hit' || r === 'block') { b.ram = false; b.endAt = b.at + .35; }
      }
      if (b.ram && Math.abs(b.x) > F.half - .15 && b.x * b.face > 0) { // 撞牆
        b.ram = false; b.x = clamp(b.x, -F.half, F.half); snd('wall_hit', 'boom'); shake(.6); X.fx.cubes.emit(b.x + b.face * .8, 1.6, .3, ['#4F8FA6', '#fff', '#FFBE2E'], 20, { dx: -b.face, v: 7 }); say('……誰把牆放在這裡？', 1.6); dizzy(1.5);
      }
    },
    pose: () => b.ram ? 'ram' : 'crouch', stop() { b.ram = false; },
  },
  // AI 分身：三個老闆只有一個是真的
  clones: {
    dur: 7.4, open: t => t > 1.5,
    start() { say('叫 AI 做就好了啊。', 1.5); X.st.show('clone'); snd('snap', 'clunk'); tip('clone', [], [], '有一個是真的。看手指、領帶、手的數量', { max: 2, sec: 3.4, urgent: false }); },
    step(dt) {
      b.vx = 0;
      if (at(.5)) X.cloneStart();
      if (b.at > .5) X.cloneStep(dt);
      if (at(7.3) && X.cloneOn) { X.cloneEnd(); say('……AI 額度用完了。', 1.5); }
    },
    pose: t => t < 1.4 ? 'snap' : b.hitting > 0 ? null : 'idle', stop() { if (X.cloneOn) X.cloneEnd(); },
  },

  /* ---------- 第二型態 ---------- */
  // 退回章：地上紅圈跟著你，鎖定後從天而降；蓋到就沒收一件裝備
  stamp: {
    dur: 9, open: t => t > b.nst * 1.3 + .15, track: 'stamp', loop: 1.3,
    start() { b.nst = b.hp < b.max * .5 ? 3 : 2; X.st.show('cost', '退回', '理由：格式不對'); say(pick(['退回！', '格式不對，退回！', '再省一點！']), 1.2); tip('stamp', ['←', '→'], ['◀', '▶'], '離開紅圈，被蓋到會沒收裝備', { max: 2 }); X.bo.show('calc', 'stamp'); },
    step(dt) {
      const i = Math.floor(b.at / 1.3), t = b.at - i * 1.3, w = X.fx.warn, T = X.fx.stamp; b.vx = damp(b.vx, D2() < 2.4 ? -b.face * 2 : 0, 8, dt);
      if (i < b.nst) {
        const on = q => at(i * 1.3 + q);
        if (on(.03)) { w.visible = true; w.position.set(p.x, .025, 0); snd('stamp_warn', 'locked'); }
        if (t < .55) w.position.x = damp(w.position.x, clamp(p.x + p.vx * .12, -F.half, F.half), 9, dt);
        w.scale.setScalar(2.3 * (t < .55 ? 1.25 - t * .45 : 1 + Math.sin(t * 60) * .03)); w.rotation.z += dt * 2; w.material.opacity = t < .55 ? .65 : 1;
        if (t > .7 && t < .92) { T.visible = true; T.position.set(w.position.x, 9 * (1 - (t - .7) / .22) ** 1.2, 0); T.scale.setScalar(1); }
        if (on(.92)) {
          T.position.y = 0; w.visible = false; snd('stamp_hit', 'stamp'); shake(.6); X.fx.ink(w.position.x); X.fx.ring(w.position.x, .06, 0, 5, .4, '#FF6A4A', true); X.fx.cubes.emit(w.position.x, .15, .3, ['#C0281B', '#8FB7B2', '#fff'], 18, { dy: .7, v: 7, s: .12 });
          if (Math.abs(p.x - w.position.x) < 1.2 && p.y < 2.6) {
            const r = hurt({ dmg: 11, dir: p.x < w.position.x ? -1 : 1, chip: .5, guard: false, text: '退回　FPS −11', word: '你才退件！' });
            if (r === 'hit') X.confiscate(); if (r === 'perfect') { T.visible = false; X.fx.cubes.emit(p.x, 2, .4, ['#C0281B', '#8A3A22'], 20, { dy: 1, v: 9, s: .2 }); }
          }
        }
        if (t > .92 && T.visible) { const q = t - .92; T.scale.set(1 + .16 * Math.max(0, 1 - q * 9), 1 - .3 * Math.max(0, 1 - q * 9), 1); if (q > .22) T.position.y = (q - .22) ** 2 * 90; }
      } else { if (at(b.nst * 1.3)) { T.visible = false; say('印泥……也要省。', 1.2); X.fx.warn.visible = false; } if (b.at > b.nst * 1.3 + 1.0) endAct(.5); }
    },
    stop() { X.fx.warn.visible = X.fx.stamp.visible = false; X.bo.show('calc'); },
  },
  // 剪預算：命中會把血條剪掉一截
  snip: {
    dur: 1.55, open: t => t > .92, track: 'cut',
    start() { X.st.show('cost', '預算 −30%', '其他部門：也 −30%'); say('這個預算，剪掉。', 1.2); tip('snip', ['↓'], ['蹲'], '剪刀來了，蹲低！', { max: 3 }); X.bo.show('scissors'); snd('scissor_open', 'reveal'); },
    step(dt) {
      if (b.at < .5) stepTo(2.9, 4.5, dt); else if (b.at < .73) b.vx = b.at > .64 ? D2() > 2.7 ? b.face * 7 : 0 : damp(b.vx, 0, 14, dt); else b.vx = damp(b.vx, 0, 14, dt);
      X.bo.scissor(b.at < .62 ? clamp(b.at / .35, 0, 1) + Math.sin(b.at * 40) * .05 : clamp(1 - (b.at - .68) / .05, 0, 1));
      if (at(.73)) {
        snd('snip', 'snap'); shake(.2); const x = b.x + b.face * 2.4; X.fx.star(x, 1.5, 1, 1.4, .14); X.fx.arc(b.x + b.face * 1.4, 1.5, .9, 1.7, .5, b.face, '#E8F4FF', { sy: .35, d: .2 });
        if (ahead() > -.4 && ahead() < 3.5 && p.y < 1.7) {
          if (guarding() && !isPerfect()) { X.hud.pop('剪到空氣', 'good', p.x, 2.2); gain(6); } // 蹲低就剪不到
          else { const r = hurt({ dmg: 9, dir: b.face, heavy: false, guard: false, text: '預算被剪　FPS −9' }); if (r === 'hit') X.cutBudget(); }
        }
      }
    },
    stop() { X.bo.show('calc'); },
  },
  // 先用舊的就好：丟三件舊設備，完美格擋＝接住
  junk: {
    dur: 2.9, open: t => t > 2.3, loop: .75, track: 'toss',
    start() { X.st.show('cost', '先用舊的就好', '還能開機就不算壞'); say('先用舊的就好。', 1.4); tip('junk', ['↓'], ['蹲'], '落下的瞬間按，接住舊設備。集滿三件有好事', { max: 3, sec: 2.6 }); X.bo.show(); X.hud.junk(p.junk); },
    step(dt) { b.vx = damp(b.vx, D2() < 3.2 ? -b.face * 3 : 0, 6, dt); for (let i = 0; i < 3; i++) if (at(.5 + i * .75)) X.toss(i); },
    stop() { X.bo.show('calc'); },
  },
  // 關燈省電：黑暗中只看得到眼鏡反光，出招前閃驚嘆號
  dark: {
    dur: 5.0, open: t => t > 4.6,
    start() { say('沒人的地方，燈關掉。', 1.4); X.bo.show('calc'); },
    step(dt) {
      if (at(.6)) { F.dark = true; X.st.light(0, 14); X.hud.dark(true); X.st.show('off'); snd('lights_off', 'clunk'); b.dk = 0; tip('dark', ['↓'], ['蹲'], '看到「！」就防禦', { max: 2, sec: 2.2, urgent: false }); }
      for (const [k, T0] of [[0, 1.15], [1, 2.75]]) {
        if (at(T0)) { const s = Math.random() < .6 ? -Math.sign(b.x - p.x || 1) : Math.sign(b.x - p.x || 1); b.x = clamp(p.x + s * 2.0, -F.half, F.half); if (Math.abs(b.x - p.x) < 1.2) b.x = p.x - s * 2.0; b.face = b.x > p.x ? -1 : 1; b.vx = 0; b.hitAt = T0 + (k ? .95 : 1.05); snd('creep', 'step', .3); }
        if (at(T0 + (k ? .4 : .5))) { X.hud.bang(true); snd('alert', 'locked'); }
      }
      if (b.hitAt && at(b.hitAt)) { X.hud.bang(false); snd('bash', 'thud'); shake(.35); X.fx.ring(b.x + b.face * 1.3, 1.3, .8, 2.2, .24, '#FFE08A'); if (ahead() > -.5 && ahead() < 2.7) hurt({ dmg: 12, dir: b.face, text: '摸黑加班　FPS −12' }); }
      if (at(4.5)) { F.dark = false; X.st.light(1, 9); X.hud.dark(false); snd('lights_on', 'ui'); X.st.show('cost', '本月省電 3 元', '電費單沒有變'); }
    },
    pose() { const q = b.at - (b.hitAt || 9); return b.hitAt && q > -.55 && q < .5 ? q < 0 ? 'bash1' : 'bash2' : 'idle2'; },
    stop() { b.hitAt = 0; if (F.dark) { F.dark = false; X.st.light(1, 9); X.hud.dark(false); } X.hud.bang(false); },
  },
  // 計算機盾：正面打不動，掃腿破盾；時間到會撞過來
  shield: {
    dur: 2.9, open: t => t > 2.35,
    start() { b.guard = true; X.st.show('cost', '不符成本', '正面意見一律不收'); say('這個，不符成本。', 1.3); X.bo.show('calc'); snd('calc', 'ck'); },
    step(dt) {
      if (b.at < 1.6) stepTo(1.7, 1.7, dt); else b.vx = b.at > 1.98 && b.at < 2.12 ? b.face * 8 : damp(b.vx, 0, 14, dt);
      if (at(1.6)) { b.guard = false; tip('bash', ['↓'], ['蹲'], '盾牌撞過來了，防禦', { max: 2 }); }
      if (at(2.12)) { snd('bash', 'thud'); shake(.3); X.fx.arc(b.x + b.face * .8, 1.4, .9, 1.5, .5, b.face, '#D8D2C2', { sy: .5 }); if (ahead() > -.4 && ahead() < 2.5 && p.y < 1.8) hurt({ dmg: 11, dir: b.face, text: '不符成本　FPS −11' }); }
    },
    pose: t => t < 1.6 ? 'guard' : t < 2.05 ? 'bash1' : t < 2.45 ? 'bash2' : 'idle2', stop() { b.guard = false; },
  },
  // 弱點：坐上那張一直不肯換的破椅子
  rest: {
    dur: 4.6, open: () => b.chair,
    start() { const c = X.st.chair; b.chair = false; b.vx = 0; c.visible = true; c.position.set(b.x - b.face * 7, 0, 0); c.rotation.set(0, 0, 0); c.userData.backr.rotation.set(0, 0, 0); c.userData.seat.rotation.set(0, 0, 0); c.userData.seat.position.y = 0; c.userData.backr.position.set(0, 1, .44); snd('chair_roll', 'slide'); X.bo.show(); },
    step(dt) {
      const c = X.st.chair; b.vx = 0;
      if (b.at < .55) c.position.x = lerp(b.x - b.face * 7, b.x, 1 - (1 - b.at / .55) ** 2);
      else c.position.x = b.x;
      c.rotation.y = -b.face * YAW;
      if (at(.6)) { b.chair = true; snd('chair_creak', 'locked'); say('這張還能坐。', 1.8); X.st.show('cost', '這張還能坐', '購入日期：上一任老闆'); tip('chair', ['空白鍵'], ['攻擊'], '弱點！打他的椅子', { max: 3 }); }
      if (b.chair && Math.floor(b.at * 2) !== Math.floor(b.pat * 2)) { b.hp = Math.min(b.max, b.hp + b.max * .008); snd('chair_creak', 'locked'); }
      if (at(4.1)) { b.chair = false; say('還能再坐十年。', 1.3); }
      if (b.at > 4.1) c.position.x -= b.face * dt * 9 * (b.at - 4.1) * 2;
    },
    pose: t => t < .6 || t > 4.1 ? 'idle2' : 'sit', stop() { b.chair = false; X.bo.show('calc'); if (!X.st.chair.userData.broke) X.st.chair.visible = false; },
  },
};

/* ---------- 出招順序：先照表教一輪，之後看距離隨機 ---------- */
const BOOK = [
  ['taunt!', 'smash', 'pie:roll', 'taunt', 'pie:fly', 'charge', 'clones', 'taunt!', 'smash'],
  ['junk', 'snip', 'rest', 'stamp', 'shield', 'dark', 'rest', 'junk', 'snip'],
];
const POOL = [
  { taunt: () => 3, smash: d => d < 3.4 ? 3.2 : 1, pie: d => d > 2.6 ? 3 : 1.2, charge: d => d > 2.4 ? 2 : .7, clones: () => b.hp < b.max * .65 && b.n - (b.lastClone || -9) > 6 ? 2.4 : 0 },
  { junk: d => d > 2.4 ? 2.4 : 1.4, snip: d => d < 4 ? 3 : 1.2, stamp: () => 2.2, shield: d => d < 3 ? 2 : .8, dark: () => b.n - (b.lastDark || -9) > 6 ? 1.8 : 0, rest: () => b.n - (b.lastRest || -9) > 3 ? 3.4 : 0 },
];
function choose() {
  const script = BOOK[F.phase - 1];
  if (b.n < script.length) return script[b.n];
  const pool = POOL[F.phase - 1], d = D2(); let sum = 0; const w = [];
  for (const k in pool) { const v = k === b.last ? 0 : pool[k](d); w.push([k, v]); sum += v; }
  let r = Math.random() * sum; for (const [k, v] of w) if ((r -= v) <= 0) return k;
  return w[0][0];
}
export function startAct(name) {
  if (name.endsWith('!')) { name = name.slice(0, -1); b.forceMain = true; }
  if (name.includes(':')) { const [n, k] = name.split(':'); name = n; b.forceKind = k; }
  b.act = ACT[name]; b.last = name; b.at = 0; b.pat = -1; b.hitAt = 0; b.chain = 0;
  if (name === 'clones') b.lastClone = b.n; if (name === 'dark') b.lastDark = b.n; if (name === 'rest') b.lastRest = b.n;
  b.sp = first('act_' + name) ? .84 : b.hp < b.max * .4 ? 1.1 : 1;          // 第一次出招放慢，殘血時加快
  b.face = p.x < b.x ? -1 : 1;
  go('act'); b.act.start();
}
export function endAct(wait) { b.act?.stop?.(); b.act = null; b.n++; go('idle'); b.wait = wait ?? lerp(.95, .5, 1 - b.hp / b.max) + Math.random() * .25; }
export function dropAct() { if (b.act) { b.act.stop?.(); b.act = null; b.n++; } b.talk = b.guard = false; }
export function dizzy(t) { dropAct(); go('dizzy'); b.stun = t; b.chain = 0; }
export function worship() { dropAct(); b.armor = 0; b.chair = b.plop = b.hop = b.ram = false; b.hitting = 0; b.chain = 0; go('worship'); }
export function wake() { if (b.st !== 'worship') return; go('idle'); b.wait = 1.0; b.armor = 0; say(pick(['……我剛剛在做什麼？', '土地公走了？那繼續。', '膝蓋好痛。']), 1.5); }
export function trip() { dropAct(); go('down'); b.stun = 2.5; b.vx = b.face * 5; snd('trip', 'boom'); X.st.cheer(5); }

/* ---------- 被打的反應 ---------- */
export function hookReact() {
  b.react = (m, talk, dir) => {
    b.vx = dir * m.push; const open = !b.act || b.act.open(b.at), low = b.hp <= 0;
    if (low) return;
    if (b.st === 'worship') { b.vx = dir * m.push * .3; return; } // 在拜大神：不擋、不躲、不硬撐，也打不醒
    if (X.cloneOn) { X.cloneEnd(); say('……你怎麼認出來的？', 1.5); shout('本尊！'); gain(12); slowmo(.45, .25); dizzy(1.7); return; }
    if (b.chair) { breakChair(); return; }
    if (m.low && b.ram) { say('線！誰的線！', 1.4); slowmo(.4, .4); shout('絆倒！'); gain(12); trip(); return; }
    if (b.guard && m.low) { b.guard = false; snd('guard_break', 'crunch'); shout('破盾！'); X.fx.cubes.emit(b.x + b.face * .8, 1.3, .5, ['#D8D2C2', '#E2392A', '#fff'], 20, { dx: dir, dy: .7, v: 7, s: .13 }); say('啊，歸零了。', 1.3); gain(10); dizzy(1.7); return; }
    if (talk) { dropAct(); go('stagger'); b.stun = .95; shout('反擊 ×2'); snd('counter', 'crunch'); slowmo(.45, .22); say('呃——', .8); mood(1.8, 1.2); return; }
    if (b.st === 'dizzy' || b.st === 'down') { if (m.heavy && b.st === 'dizzy') { b.hop = true; b.stun = Math.min(b.stun, .55); } return; } // 暈眩時吃滿一套就會醒
    if (!open || b.armor > 0) return;                                     // 霸體：照樣扣血，但不會被打斷
    if (b.act) dropAct();
    if (m.heavy) { go('stagger'); b.stun = .62; b.armor = 2.4; b.hop = true; if (Math.random() < .35) say(pick(F.phase === 1 ? HIT_SAY : P2_SAY), 1); }
    else if (++b.chain > 4) { b.armor = 2; b.hop = true; b.wait = 0; go('idle'); } // 被連打太久就硬撐出招
    else { go('flinch'); b.stun = m.air || m.low ? .42 : .34; }
  };
  b.parried = o => { if (o.name === 'pie') return; b.vx = p.face * 5; dizzy(1.25); };
}
function breakChair() {
  const c = X.st.chair, u = c.userData; u.broke = true; dropAct(); b.chair = false; go('dizzy'); b.stun = 3.0; b.plop = true;
  snd('chair_break', 'crunch'); shake(.5); slowmo(.4, .45); shout('椅子垮了！'); say('……報修單呢？', 1.9); gain(15); X.st.cheer(5);
  X.fx.cubes.emit(b.x, .8, .4, ['#5C6470', '#E8C36A', '#33353E', '#B9BEC6'], 26, { dy: .8, v: 7, s: .15 }); u.t = 3;
}

/* ---------- 每格 ---------- */
export function stepBoss(dt) {
  b.t += dt; b.armor = Math.max(0, b.armor - dt); b.white = Math.max(0, b.white - dt); b.beat = Math.max(0, (b.beat || 0) - dt);
  const c = X.st.chair, u = c.userData;
  if (u.broke) { u.t -= dt; u.backr.rotation.x = damp(u.backr.rotation.x, 1.45, 9, dt); u.backr.position.y = damp(u.backr.position.y, .2, 9, dt); u.seat.rotation.z = damp(u.seat.rotation.z, .5, 9, dt); u.seat.position.y = damp(u.seat.position.y, -.5, 9, dt); if (u.t < 0) { u.broke = false; c.visible = false; } }
  if (b.st === 'act') {
    b.pat = b.at; b.at += dt * b.sp; if (b.pat < 0) b.pat = 0;
    b.act.step(dt);
    if (b.st === 'act' && b.act && b.at >= b.act.dur) endAct();
  } else if (b.st === 'idle') {
    b.face = p.x < b.x ? -1 : 1; b.wait -= dt;
    const d = D2(), want = F.phase === 1 ? 2.7 : 2.9, k = d > want + .5 ? 1 : d < want - .7 ? -.7 : 0;
    b.vx = damp(b.vx, k * b.face * 2.5, 6, dt); b.ph += dt * Math.abs(b.vx) * 3.4;
    if (b.wait <= 0 && F.live && p.st !== 'down') startAct(choose());
  } else if (b.st === 'worship') { // 時間到由 fight.js 叫醒
    b.vx = damp(b.vx, 0, 7, dt); const q = Math.floor((b.t - .35) / .72); if (q !== b.bowN) { b.bowN = q; if (q >= 0) { snd('pray', 'thud'); if (q === 1 || q === 4) say(q === 1 ? '請收下我的膝蓋！' : '土地公賜我算力！', 1.5); } }
  } else {
    b.vx = damp(b.vx, 0, b.st === 'down' ? 4 : 7, dt); b.stun -= dt;
    if (b.st === 'dizzy' && Math.random() < dt * 6) X.fx.cubes.emit(b.x + (Math.random() - .5) * 1.4, b.plop ? 2.5 : 3.1, .5, ['#FFBE2E'], 1, { v: 1.6, s: .12, l: .5, g: 3 });
    if (b.stun <= 0) { const was = b.st; b.plop = false; go('idle'); if (was !== 'flinch') { b.armor = Math.max(b.armor, 1.4); b.wait = .45; if (b.hop) { b.hop = false; b.vx = -b.face * 11; snd('boss_hop', 'whoosh'); X.fx.cubes.emit(b.x, .1, .3, ['#8FB7B2', '#C9D8E6'], 8, { dx: b.face, dy: .4, v: 5 }); } } else b.wait = Math.max(b.wait, .12); }
  }
  b.x += b.vx * dt;
  if (!b.ram) b.x = clamp(b.x, -F.half, F.half);
  // 兩人不重疊（衝刺、衝撞、分身時可以穿過）
  const d = b.x - p.x, min = 1.18;
  if (Math.abs(d) < min && !b.ram && !X.cloneOn && p.st !== 'dash' && p.y < 1.2) {
    const s = d >= 0 ? 1 : -1, push = (min - Math.abs(d)) * Math.min(1, dt * 14);
    b.x += s * push * .5; p.x -= s * push * .5;
    if (Math.abs(b.x) > F.half) { b.x = clamp(b.x, -F.half, F.half); p.x = b.x - s * Math.max(Math.abs(b.x - p.x), Math.abs(d)); }
    p.x = clamp(p.x, -F.half, F.half);
  }
}

/* ---------- 動畫與表情 ---------- */
const M = {}, mug = (jaw, brow, lid = 0, dead = false, angry = false, x = 0) => { M.jaw = jaw; M.brow = brow; M.lid = lid; M.dead = dead; M.angry = angry; M.x = x; return M; }; // 同一個物件重複用，不製造垃圾
const Qa = new THREE.Quaternion(), Qb = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), HOLD = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
function aim(o, ang) { // 讓道具在老闆的座標裡保持直立、正面轉 ang；null＝跟著手
  if (ang === null) { o.quaternion.slerp(HOLD, .4); return; }
  Qa.identity(); for (let q = o.parent; q && q !== X.bo.g; q = q.parent) Qa.premultiply(q.quaternion);
  o.quaternion.copy(Qa.invert()).multiply(Qb.setFromAxisAngle(UP, ang));
}
export function animBoss(dt, real) {
  const { rig, face, g, glareM } = X.bo, K = r => 1 - Math.exp(-r * dt), T = F.t, one = F.phase === 1, base = one ? 'idle' : 'idle2';
  rig.clear();
  let e = one ? mug(.12, -6, .32) : mug(.1, 14, .2);
  if (b.pin) { rig.pose(b.pin, K(b.pinK || 12));  }
  else if (b.st === 'act' && b.act) {
    const a = b.act, t = b.at, pn = a.pose?.(t);
    if (pn) rig.pose(pn, K(pn === 'bash2' || pn === 'point' ? 40 : 18));
    else if (a.track) rig.play(a.track, a.loop ? t % a.loop : t, K(44));
    else if (b.hitting > 0) rig.play('smash', 1.3 - b.hitting, K(40));
    if (b.last === 'taunt') { e = b.talk ? mug(b.beat > 0 ? 1 : .25, -14, .45, false, false, -.4) : mug(.95, -16, .5); if (b.talk) { const q = Math.sin(T * 20); rig.add('uaL', q * 6, 0); rig.add('head', 0, 0, Math.sin(T * 9) * 6); } else rig.add('torso', Math.sin(T * 34) * 5); }
    else if (b.last === 'smash') e = mug(t > .4 ? 1 : .4, 22, 0, false, true);
    else if (b.last === 'charge') { e = mug(1, 24, 0, false, true); if (b.ram) { b.ph += dt * 24; const q = Math.sin(b.ph); rig.add('thR', q * 58); rig.add('thL', -q * 58); rig.add('knR', -36 * Math.max(0, Math.cos(b.ph))); rig.add('knL', -36 * Math.max(0, -Math.cos(b.ph))); rig.add('at', 0, Math.abs(q) * .12); } else { rig.add('torso', Math.sin(T * 50) * 1.6); rig.add('thR', Math.max(0, Math.sin(T * 14)) * -30); } }
    else if (b.last === 'pie') { e = mug(.6, -18); if (t > .12 && t < .85) { const a2 = (t - .12) / .66 * 6.28; rig.add('uaR', Math.cos(a2) * 20, Math.sin(a2) * 22); } }
    else if (b.last === 'rest') e = mug(.3, -10, b.chair ? .8 : .2);
    else if (b.last === 'dark') e = mug(.5, 20);
    else e = mug(.5, 18);
    if (b.chair) rig.add('torso', Math.sin(T * 3) * 3, 0, Math.sin(T * 2) * 3);
  }
  else if (b.st === 'flinch') { rig.pose(b.side ? 'hitA' : 'hitB', K(48)); e = mug(.9, -20, 0, b.t < .2); }
  else if (b.st === 'stagger') { rig.play('launch', b.t, K(48)); e = mug(1, -24, 0, b.t < .5); }
  else if (b.st === 'dizzy') { rig.pose(b.plop ? 'plop' : 'dizzy', K(b.plop ? 20 : 14)); const q = Math.sin(T * 5); rig.add('torso', 0, q * 8, q * 7); rig.add('head', 0, q * -14, Math.cos(T * 5) * 12); e = mug(.75, -20, 0, true); }
  else if (b.st === 'worship') { rig.pose('kneel', K(16)); const q = bow(b.t); rig.add('torso', 14 - q * 62); rig.add('head', 10 - q * 6, 0, b.white > 0 ? 14 : 0); rig.add('uaR', 128 - q * 24); rig.add('uaL', 128 - q * 24); e = mug(.55 + Math.abs(Math.sin(T * 9)) * .4, -26, 0); }
  else if (b.st === 'down') { rig.play('trip', b.t, K(40)); e = mug(1, -20, 0, b.t > .2 && b.t < 1.8); }
  else {
    rig.pose(base, K(13)); const v = Math.abs(b.vx);
    if (v > .4) { const q = Math.sin(b.ph), s = Math.sign(b.vx * b.face); rig.add('thR', q * 26 * s); rig.add('thL', -q * 26 * s); rig.add('at', 0, Math.abs(Math.cos(b.ph)) * .07); rig.add('torso', 0, 0, q * 4); rig.add('head', 0, 0, -q * 4); }
    if (!one) rig.add('uaR', 0, 0, Math.sin(T * 4) * 3);
  }
  const br = Math.sin(T * 3.2); rig.add('torso', br * 1.2); rig.add('at', 0, br * .012); rig.add('tie', Math.sin(T * 4) * 4 + clamp(b.vx * b.face * -5, -30, 30)); rig.add('comb', 0, 0, b.st === 'stagger' || b.white > 0 || b.st === 'flinch' ? -26 : 0);
  if (b.pin && b.mug) { const q = b.mug; e = mug(q.talk ? .2 + Math.abs(Math.sin(T * 17)) * .7 : q.jaw ?? .25, q.brow ?? 12, q.lid ?? 0, !!q.dead, !!q.angry); }
  rig.add('head', 0, 16);
  face.set(e); face.update(Math.max(dt, real * .3));
  rig.apply();
  // 手機、計算機盾平常把正面朝向鏡頭；重拍時整支手機當榔頭
  const { phone, calc } = X.bo.props, club = b.last === 'smash' && b.st === 'act' || b.hitting > 0 || b.pin === 'phone';
  if (phone.visible) { phone.position.y = damp(phone.position.y, club ? -.66 : -.3, 14, real); phone.scale.setScalar(club ? 1 : .8); aim(phone, club ? null : .85); }
  if (calc.visible) { aim(calc, .5); calc.scale.setScalar(damp(calc.scale.x, b.guard || b.at > 1.6 && b.last === 'shield' && b.st === 'act' ? 1.12 : .76, 14, real)); }

  if (b.flip !== b.face) { b.flip = b.face; b.yaw = Math.PI * .98; }
  b.yaw = damp(b.yaw, b.yawTo ?? YAW, 14, dt || real * .2);
  const jit = F.stop > 0 && F.who === 2 ? Math.sin(F.real * 150) * .07 : 0;
  g.position.set(b.x + jit, b.y || 0, -.4 + (b.z || 0)); g.rotation.set(0, -b.face * b.yaw, 0);
  const w = b.white > 0 ? 1.03 : 1; g.scale.set(-b.face * BS * w, BS * w, BS * w);
  for (const m of X.bo.texts) m.scale.x = -b.face;                 // 鏡像時字不要反
  glareM.opacity = damp(glareM.opacity, F.dark ? .95 : b.glare || .24, 10, real);
}
