// 音效與音樂：全部 WebAudio 現場合成。音樂分四層，FPS 越高層數越多；老闆越近，低通濾波越悶。
let AC = null, master, musicBus, musicFilter, out = null, noiseBuf = null, muted = false;
const now = () => AC.currentTime;
const midi = n => 440 * 2 ** ((n - 69) / 12);

/* ---------- 發聲元件 ---------- */
function tone(f, t, d, { type = 'square', v = .12, f2 = f, at = .004 } = {}) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2 !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + at);
  g.gain.exponentialRampToValueAtTime(.0008, t + d);
  o.connect(g); g.connect(out || master);
  o.start(t); o.stop(t + d + .02);
}
function noise(t, d, v, hp = 2000, lp = 0) {
  if (!noiseBuf) {
    noiseBuf = AC.createBuffer(1, AC.sampleRate * .5, AC.sampleRate);
    const a = noiseBuf.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  }
  const s = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter();
  s.buffer = noiseBuf; s.loop = d > .5;
  f.type = lp ? 'bandpass' : 'highpass'; f.frequency.value = lp || hp;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d);
  s.connect(f); f.connect(g); g.connect(out || master);
  s.start(t); s.stop(t + d);
}
// 一串音符：每個音差 gap 秒
const arp = (notes, gap, d, o) => { const t = now(); notes.forEach((f, i) => tone(f, t + i * gap, d, o)); };

/* ---------- 音效 ---------- */
const bank = {
  // 灰盒既有
  step(v) { const t = now(); tone(78, t, .2, { type: 'sine', f2: 30, v: .75 * v }); noise(t, .07, .16 * v, 180); },
  snap() { const t = now(); noise(t, .05, .5, 2500); tone(900, t, .12, { f2: 160, v: .16 }); },
  smash(k) { noise(now(), .2, .3 * k, 400); tone(110, now(), .18, { type: 'sawtooth', f2: 40, v: .2 * k }); },
  whoosh() { noise(now(), .22, .16, 700); },
  buzz() { const t = now(); for (const d of [0, .22]) tone(148, t + d, .15, { f2: 150, v: .05, at: .01 }); },
  relief() { arp([392, 523, 659], .07, .22, { type: 'triangle', v: .12 }); },
  jump() { tone(300, now(), .16, { f2: 720, v: .1 }); },
  land() { tone(120, now(), .1, { type: 'sine', f2: 50, v: .3 }); },
  slide() { noise(now(), .3, .12, 1200); },
  lane() { noise(now(), .06, .06, 3000); },
  fix(perfect) { const t = now(); tone(180, t, .09, { type: 'sine', f2: 900, v: .35 }); [0, 4, 7, 12].slice(0, perfect ? 4 : 2).forEach((n, i) => tone(660 * 2 ** (n / 12), t + .05 + i * .05, .16, { type: 'triangle', v: .14 })); },
  miss() { tone(200, now(), .08, { v: .05 }); },
  hit() { const t = now(); noise(t, .28, .4, 300); tone(160, t, .3, { type: 'sawtooth', f2: 40, v: .3 }); },
  ck() { const t = now(); tone(1318, t, .07, { type: 'triangle', v: .07 }); tone(1760, t + .05, .1, { type: 'triangle', v: .07 }); },
  cof() { arp([523, 659, 784, 1046], .06, .14, { type: 'triangle', v: .14 }); },
  boss() { // 「我今天就要」五個音節的抑揚頓挫
    let t = now();
    for (const [f, g, d] of [[150, 130, .13], [235, 235, .13], [240, 240, .14], [260, 150, .14], [270, 120, .3]]) {
      tone(f, t, d, { type: 'sawtooth', f2: g, v: .16, at: .02 }); tone(f * 3.1, t, d, { f2: g * 2.6, v: .035, at: .02 });
      t += d + .02;
    }
  },
  thud() { const t = now(); tone(90, t, .3, { type: 'sine', f2: 30, v: .5 }); noise(t, .12, .2, 500); },
  rtx() { arp([0, 4, 7, 11, 14, 19].map(n => 440 * 2 ** (n / 12)), .055, .4, { type: 'triangle', v: .14 }); },
  crash() { arp([440, 415, 392, 370], .22, .3, { v: .12 }); },
  win() { arp([523, 659, 784, 1046, 1318], .11, .4, { type: 'triangle', v: .16 }); },

  // 介面與狀態
  ui() { tone(880, now(), .05, { type: 'triangle', v: .1 }); },
  stamp() { const t = now(); tone(110, t, .12, { type: 'sine', f2: 45, v: .5 }); noise(t, .05, .3, 900); },
  shield() { const t = now(); tone(1400, t, .25, { type: 'triangle', f2: 500, v: .2 }); noise(t, .1, .2, 5000); },
  locked() { const t = now(); for (const d of [0, .09]) tone(170, t + d, .06, { v: .08 }); },

  // 敵人與障礙
  clone() { arp([520, 520, 780], .06, .07, { v: .08 }); },
  pop() { tone(420, now(), .07, { type: 'sine', f2: 900, v: .2 }); },
  beep() { arp([1046, 1318], .09, .08, { type: 'sine', v: .12 }); },
  paper() { const t = now(); noise(t, .12, .28, 3200); noise(t + .08, .16, .16, 1800); },
  freeze() { const t = now(); tone(740, t, .5, { type: 'triangle', f2: 180, v: .16 }); for (const d of [0, .14, .28, .42]) tone(1500, t + d, .03, { v: .05 }); },
  door() { const t = now(); noise(t, .3, .14, 0, 900); arp([659, 523], .16, .3, { type: 'sine', v: .2 }); },
  reveal() { arp([330, 494, 740], .045, .14, { type: 'triangle', v: .14 }); },
  notify() { arp([880, 1174, 880], .08, .12, { type: 'sine', v: .16 }); },
  change() { const t = now(); tone(260, t, .3, { type: 'sawtooth', f2: 780, v: .1 }); tone(780, t + .16, .3, { type: 'sawtooth', f2: 260, v: .1 }); noise(t, .4, .1, 1200); },

  // 收集物
  esd() { const t = now(); for (let i = 0; i < 5; i++) noise(t + i * .035, .025, .3, 5000); tone(523, t, .3, { type: 'triangle', f2: 1046, v: .16 }); },
  suit() { const t = now(); noise(t, .5, .16, 0, 2400); arp([523, 784, 1046, 1568], .08, .3, { type: 'sine', v: .14 }); },
  orb() { arp([784, 1174], .06, .16, { type: 'triangle', v: .14 }); },
  secret() { arp([523, 622, 784, 932, 1046, 1244], .07, .22, { type: 'triangle', v: .14 }); },

  // 理線
  velcro() { const t = now(); noise(t, .06, .26, 2600); noise(t + .05, .05, .2, 4200); },
  plug() { const t = now(); noise(t, .03, .3, 1800); tone(180, t, .09, { type: 'sine', f2: 90, v: .35 }); arp([784, 1046], .07, .16, { type: 'triangle', v: .14 }); },
  unplug() { const t = now(); tone(420, t, .12, { type: 'triangle', f2: 160, v: .16 }); noise(t, .05, .14, 1600); },
  ledwave() { arp([523, 587, 659, 784, 880, 1046, 1174, 1318], .045, .14, { type: 'sine', v: .09 }); },

  // 關底
  bossin() { const t = now(); [110, 116.5, 110].forEach((f, i) => tone(f, t + i * .22, .3, { type: 'sawtooth', f2: f * .75, v: .2, at: .02 })); },
  boom() { const t = now(); tone(80, t, .6, { type: 'sine', f2: 24, v: .8 }); noise(t, .35, .4, 120); },
  clunk() { const t = now(); tone(140, t, .08, { f2: 70, v: .14 }); noise(t, .04, .14, 1200); },
  drop() { tone(900, now(), .2, { type: 'triangle', f2: 220, v: .12 }); },
  crunch() { const t = now(); for (let i = 0; i < 4; i++) noise(t + i * .03, .05, .3 - i * .05, 700 + i * 500); tone(220, t, .15, { type: 'sawtooth', f2: 60, v: .2 }); },
  bonk() { const t = now(); tone(320, t, .22, { type: 'triangle', f2: 120, v: .4 }); tone(640, t, .1, { type: 'sine', f2: 300, v: .2 }); },
  ink() { const t = now(); tone(260, t, .1, { type: 'sine', f2: 620, v: .2 }); tone(740, t + .06, .1, { type: 'triangle', v: .12 }); },
  gulp() { const t = now(); tone(360, t, .08, { type: 'sine', f2: 140, v: .3 }); tone(220, t + .09, .1, { type: 'sine', f2: 420, v: .24 }); },
  print() { const t = now(); for (let i = 0; i < 12; i++) tone(i % 2 ? 330 : 247, t + i * .06, .05, { v: .08 }); noise(t, .75, .12, 0, 1800); },
  jam() { const t = now(); noise(t, .35, .3, 0, 600); tone(200, t, .4, { type: 'sawtooth', f2: 50, v: .2 }); },
  glitch() { const t = now(); for (let i = 0; i < 6; i++) tone(200 + (i * 7 % 5) * 260, t + i * .03, .028, { v: .1 }); },
  sync() { arp([392, 523, 659, 784], .045, .12, { type: 'triangle', v: .14 }); },
  full() { arp([523, 659, 784, 1046, 1318, 1568], .06, .35, { type: 'triangle', v: .15 }); },
  burst() { const t = now(); noise(t, .4, .45, 250); tone(150, t, .4, { type: 'sawtooth', f2: 35, v: .3 }); tone(2100, t + .05, .25, { type: 'triangle', f2: 900, v: .06 }); },

  // 格鬥：主角
  swing() { noise(now(), .11, .2, 0, 1900); },
  swing_big() { const t = now(); noise(t, .2, .3, 0, 1100); tone(170, t, .18, { type: 'sine', f2: 420, v: .12 }); },
  cord() { const t = now(); noise(t, .16, .24, 0, 2600); tone(900, t + .1, .05, { f2: 300, v: .09 }); },
  punch1() { const t = now(); tone(190, t, .1, { type: 'sine', f2: 55, v: .6 }); noise(t, .05, .4, 1200); },
  punch2() { const t = now(); tone(230, t, .1, { type: 'sine', f2: 62, v: .6 }); noise(t, .06, .4, 1700); },
  kick() { const t = now(); tone(150, t, .16, { type: 'sine', f2: 42, v: .75 }); noise(t, .09, .4, 700); },
  uppercut() { const t = now(); tone(120, t, .28, { type: 'sine', f2: 34, v: .85 }); noise(t, .16, .45, 420); tone(420, t + .03, .22, { type: 'triangle', f2: 1250, v: .16 }); },
  sweep_hit() { const t = now(); noise(t, .05, .45, 3000); tone(130, t, .15, { type: 'sine', f2: 45, v: .6 }); },
  dash() { const t = now(); noise(t, .16, .26, 0, 1500); tone(260, t, .12, { type: 'triangle', f2: 640, v: .08 }); },
  hurt() { const t = now(); tone(210, t, .22, { type: 'sawtooth', f2: 60, v: .26 }); noise(t, .16, .4, 500); },
  block() { const t = now(); tone(330, t, .09, { f2: 210, v: .15 }); noise(t, .06, .3, 1400); },
  parry() { const t = now(); noise(t, .04, .5, 4200); for (const [f, d] of [[1568, .5], [2093, .42], [3136, .3]]) tone(f, t, d, { type: 'triangle', v: .13 }); tone(95, t, .2, { type: 'sine', f2: 40, v: .6 }); },
  ready() { arp([659, 880, 1318], .07, .2, { type: 'triangle', v: .14 }); },
  charge_up() { const t = now(); tone(110, t, .5, { type: 'sawtooth', f2: 660, v: .12, at: .1 }); noise(t, .5, .08, 0, 3000); },
  rtx_hit() { const t = now(); tone(62, t, .9, { type: 'sine', f2: 22, v: .95 }); noise(t, .6, .5, 160); arp([1046, 1318, 1568, 2093], .05, .5, { type: 'triangle', v: .1 }); },
  catch() { const t = now(); noise(t, .05, .26, 1500); arp([523, 784], .06, .16, { type: 'triangle', v: .16 }); },
  god() { const t = now(); tone(98, t, 1.1, { type: 'sine', f2: 65, v: .5 }); arp([392, 494, 587, 784, 988, 1174, 1568], .075, .7, { type: 'triangle', v: .13 }); for (const f of [392, 494, 587]) tone(f, t + .55, 1.3, { type: 'sine', v: .09, at: .2 }); }, // 大神降臨
  god_bye() { arp([1174, 988, 784, 587], .07, .4, { type: 'triangle', v: .1 }); },
  pray() { const t = now(); tone(120, t, .16, { type: 'sine', f2: 50, v: .4 }); noise(t, .05, .14, 400); tone(1318, t + .02, .5, { type: 'sine', v: .05 }); }, // 磕頭＋一聲磬
  assemble() { const t = now(); for (let i = 0; i < 5; i++) noise(t + i * .07, .04, .3, 1200 + i * 500); arp([392, 523, 659, 784, 1046], .07, .3, { type: 'triangle', v: .13 }); },
  fall() { const t = now(); tone(85, t, .26, { type: 'sine', f2: 28, v: .7 }); noise(t, .16, .26, 260); },
  trip() { const t = now(); tone(500, t, .16, { type: 'triangle', f2: 150, v: .16 }); tone(66, t + .14, .4, { type: 'sine', f2: 24, v: .85 }); noise(t + .14, .22, .35, 200); },

  // 格鬥：老闆第一型態（畫大餅、嘲諷）
  boss_talk() { let t = now(); for (const [f, g, d] of [[170, 150, .1], [205, 190, .1], [160, 210, .13], [230, 140, .2]]) { tone(f, t, d, { type: 'sawtooth', f2: g, v: .13, at: .02 }); tone(f * 3, t, d, { f2: g * 2.7, v: .025, at: .02 }); t += d + .03; } },
  boss_low() { const t = now(); tone(96, t, .7, { type: 'sawtooth', f2: 62, v: .22, at: .05 }); tone(290, t, .6, { f2: 170, v: .03, at: .05 }); },
  taunt_ai() { // 你不懂怎麼用 AI：八個音節，秒數同 fight_hud.js 的 AI_BEATS
    const t = now();
    for (const [s, f, g, d] of [[.10, 165, 150, .12], [.24, 262, 165, .12], [.38, 140, 220, .16], [.58, 150, 140, .1], [.70, 185, 180, .1], [.84, 270, 150, .18], [1.06, 300, 330, .15], [1.24, 330, 440, .36]]) {
      tone(f, t + s, d, { type: 'sawtooth', f2: g, v: .16, at: .015 }); tone(f * 3.1, t + s, d, { f2: g * 2.6, v: .035, at: .015 });
    }
  },
  heal() { arp([392, 494, 587, 784], .06, .22, { type: 'sine', v: .12 }); },
  boss_hop() { const t = now(); tone(150, t, .22, { type: 'sine', f2: 330, v: .2 }); noise(t, .1, .14, 600); },
  phone_up() { const t = now(); for (const d of [0, .14, .28]) tone(155, t + d, .09, { v: .08, at: .01 }); tone(200, t, .4, { type: 'sine', f2: 520, v: .08 }); },
  phone_slam() { const t = now(); tone(74, t, .42, { type: 'sine', f2: 26, v: .9 }); noise(t, .22, .42, 300); noise(t + .02, .06, .3, 3800); },
  pie_draw() { const t = now(); for (let i = 0; i < 5; i++) noise(t + i * .13, .1, .12, 0, 2400 + (i % 2) * 900); },
  pie_roll() { const t = now(); for (let i = 0; i < 4; i++) tone(92, t + i * .12, .1, { type: 'sine', f2: 58, v: .3 }); },
  pie_fly() { const t = now(); tone(520, t, .35, { type: 'sine', f2: 300, v: .14 }); noise(t, .3, .12, 0, 1200); },
  pie_break() { const t = now(); noise(t, .22, .42, 900); tone(330, t, .1, { type: 'triangle', f2: 110, v: .2 }); tone(262, t + .16, .3, { type: 'sine', f2: 131, v: .12 }); },
  steam() { const t = now(); for (const d of [0, .26]) noise(t + d, .22, .2, 3400); },
  charge_run() { const t = now(); tone(120, t, .5, { type: 'sawtooth', f2: 300, v: .2, at: .03 }); noise(t, .4, .16, 300); },
  wall_hit() { const t = now(); tone(58, t, .6, { type: 'sine', f2: 22, v: .95 }); noise(t, .35, .45, 220); for (let i = 0; i < 4; i++) noise(t + .15 + i * .07, .05, .14, 2800); },
  clone_in() { const t = now(); for (let i = 0; i < 8; i++) tone(300 + (i * 5 % 7) * 190, t + i * .035, .03, { v: .09 }); tone(220, t, .3, { type: 'sawtooth', f2: 880, v: .08 }); },
  clone_ready() { arp([660, 660, 990], .07, .1, { v: .08 }); },
  clone_pop() { const t = now(); noise(t, .16, .34, 2200); tone(1200, t, .22, { f2: 90, v: .12 }); },
  glasses() { const t = now(); tone(1760, t, .4, { type: 'triangle', f2: 2640, v: .1 }); },
  jacket() { const t = now(); noise(t, .24, .26, 0, 900); noise(t + .2, .1, .2, 0, 1800); },
  hi_poly() { arp([1046, 1318, 1568, 2093, 2637], .03, .08, { type: 'triangle', v: .08 }); },
  low_land() { const t = now(); tone(210, t, .07, { f2: 120, v: .16 }); tone(80, t, .2, { type: 'sine', f2: 36, v: .5 }); },

  // 格鬥：老闆第二型態（省成本）
  stamp_warn() { arp([880, 880], .1, .05, { v: .07 }); },
  stamp_hit() { const t = now(); tone(56, t, .5, { type: 'sine', f2: 24, v: .95 }); noise(t, .14, .5, 500); tone(300, t + .04, .08, { f2: 140, v: .14 }); },
  confiscate() { arp([523, 392, 262], .08, .16, { v: .09 }); },
  scissor_open() { const t = now(); noise(t, .06, .26, 5200); tone(2200, t, .16, { type: 'triangle', f2: 2900, v: .06 }); },
  snip() { const t = now(); noise(t, .035, .5, 4600); noise(t + .07, .05, .5, 3600); tone(1500, t + .07, .08, { f2: 700, v: .09 }); },
  bar_drop() { const t = now(); tone(440, t, .35, { type: 'triangle', f2: 110, v: .16 }); noise(t + .32, .08, .26, 700); },
  toss() { tone(260, now(), .26, { type: 'sine', f2: 560, v: .13 }); },
  junk_break(k = 1) { const t = now(); noise(t, .2, .36 * k, 800); for (let i = 0; i < 4; i++) tone(700 - i * 110, t + i * .04, .05, { v: .06 * k }); },
  lights_off() { const t = now(); noise(t, .03, .4, 1500); tone(120, t + .04, .6, { type: 'sine', f2: 45, v: .3 }); },
  lights_on() { const t = now(); noise(t, .03, .3, 2200); for (const d of [.05, .13, .19]) tone(120, t + d, .04, { v: .06 }); },
  alert() { arp([1174, 1174], .08, .06, { v: .11 }); },
  creep(k = 1) { const t = now(); tone(64, t, .16, { type: 'sine', f2: 40, v: k }); tone(64, t + .24, .16, { type: 'sine', f2: 40, v: k }); },
  bash() { const t = now(); tone(100, t, .24, { type: 'sine', f2: 34, v: .8 }); tone(520, t, .1, { f2: 260, v: .12 }); noise(t, .1, .36, 900); },
  calc() { const t = now(); for (let i = 0; i < 5; i++) tone(1200 + (i * 3 % 4) * 160, t + i * .055, .035, { v: .06 }); },
  clank() { const t = now(); tone(1250, t, .18, { type: 'triangle', f2: 1180, v: .16 }); tone(1870, t, .12, { type: 'triangle', v: .08 }); noise(t, .04, .3, 3000); },
  guard_break() { const t = now(); noise(t, .3, .45, 1500); tone(900, t, .3, { type: 'sawtooth', f2: 90, v: .16 }); },
  approve() { const t = now(); tone(70, t, .24, { type: 'sine', f2: 30, v: .7 }); noise(t, .06, .4, 900); arp([523, 659, 784], .08, .24, { type: 'triangle', v: .14 }); },
  list() { arp([392, 440, 523], .06, .1, { type: 'triangle', v: .1 }); },
  chair_roll() { const t = now(); for (let i = 0; i < 6; i++) tone(180 + (i % 2) * 40, t + i * .07, .05, { type: 'triangle', v: .1 }); noise(t, .45, .08, 0, 700); },
  chair_creak() { const t = now(); tone(340, t, .3, { type: 'sawtooth', f2: 420, v: .04, at: .08 }); tone(500, t + .18, .22, { type: 'sawtooth', f2: 380, v: .035, at: .06 }); },
  chair_break() { const t = now(); noise(t, .1, .5, 700); tone(240, t, .16, { type: 'sawtooth', f2: 60, v: .22 }); for (let i = 0; i < 3; i++) noise(t + .16 + i * .09, .05, .2, 1800); },
  counter() { const t = now(); tone(90, t, .3, { type: 'sine', f2: 30, v: .85 }); noise(t, .12, .5, 1000); arp([880, 1318], .05, .2, { type: 'triangle', v: .14 }); },

  // 格鬥：過場
  fight_in() { const t = now(); noise(t, .4, .16, 0, 500); [131, 131, 156].forEach((f, i) => tone(f, t + .1 + i * .2, .3, { type: 'sawtooth', v: .15, at: .02 })); },
  bell() { const t = now(); for (const d of [0, .3]) for (const [f, v] of [[880, .2], [1320, .1], [2217, .07]]) tone(f, t + d, .7, { type: 'triangle', v }); },
  lamp() { const t = now(); noise(t, .03, .24, 2600); tone(620, t, .05, { type: 'triangle', v: .08 }); },
  crowd() { const t = now(); noise(t, .5, .14, 0, 1300); noise(t + .08, .45, .1, 0, 2100); },
  crowd_win() { const t = now(); for (let i = 0; i < 4; i++) noise(t + i * .16, .5, .13, 0, 1100 + i * 350); arp([523, 659, 784, 1046, 1318, 1568], .1, .4, { type: 'triangle', v: .13 }); },
  ko() { const t = now(); tone(52, t, 1.1, { type: 'sine', f2: 20, v: 1 }); noise(t, .5, .5, 180); tone(1568, t + .04, .7, { type: 'triangle', f2: 392, v: .12 }); },
  kneel() { const t = now(); for (const d of [0, .18]) tone(78, t + d, .22, { type: 'sine', f2: 32, v: .6 }); noise(t, .1, .16, 300); },
  midnight() { const t = now(); for (let i = 0; i < 4; i++) { tone(392, t + i * .42, .9, { type: 'triangle', v: .15 }); tone(784, t + i * .42, .5, { type: 'sine', v: .06 }); } },
};

// 沒定義的名字安靜略過，任何一個音效都不會讓遊戲當掉
export const sfx = new Proxy(bank, { get: (b, k) => (...a) => { if (AC && b[k]) try { b[k](...a); } catch { /* 聲音壞了就安靜 */ } } });

/* ---------- 音樂 ---------- */
// 每首歌一張表：16 分音符一格的鼓點、四小節根音、旋律。層次門檻同灰盒：越順層數越多。l1 與灰盒逐音相同。
// roots 是 MIDI 音高；lead 八個音差每格走一個；bell 四個音差每拍一個；stab＝和弦刺（格）；drive＝整段八分音低音
const SONGS = {
  l1: { bpm: 138, roots: [45, 45, 41, 43], kick: 'x...x...x...x...', snare: '....x.......x...', bass: '..x...xx..x...xx', hat: 'x.x.x.x.x.x.x.x.', lead: [0, 7, 12, 16, 12, 7, 19, 12], bell: [0, 4, 7, 11] },
  // 午後：小調、切分低音，像沒睡飽
  l2: { bpm: 134, roots: [40, 43, 38, 41], kick: 'x.....x.x.....x.', snare: '....x.......x..x', bass: 'x..x..x..x..x.x.', hat: 'x.xxx.x.x.xxx.x.', lead: [0, 3, 7, 10, 15, 10, 7, 3], bell: [12, 10, 7, 3], bassType: 'square', bassV: .07 },
  // 黃昏趕場：快、四拍全踩，旋律往上爬
  l3: { bpm: 146, roots: [41, 45, 43, 48], kick: 'x...x...x...x...', snare: '....x.......x.x.', bass: 'x.x.x.x.x.x.x.x.', hat: '..x...x...x...x.', lead: [0, 4, 7, 12, 16, 19, 16, 12], bell: [7, 11, 12, 16], bassV: .075 },
  daily: { bpm: 142, roots: [45, 43, 41, 40], kick: 'x...x..xx...x...', snare: '....x.......x...', bass: '..x.x.x...x.x.x.', hat: 'x.x.x.x.x.x.x.xx', lead: [0, 5, 7, 12, 7, 5, 17, 12], bell: [0, 7, 5, 12] },
  // 標題：電梯音樂，等人上班
  title: { bpm: 92, roots: [48, 45, 50, 43], kick: '................', snare: '................', bass: 'x.....x...x.....', hat: '....x.......x...', lead: null, bell: [12, 16, 19, 23], bassType: 'triangle', bassV: .16, bellV: .05, stab: '..x.......x.....', chord: [12, 16, 19], level: 90 },
  win: { bpm: 120, roots: [48, 53, 55, 48], kick: 'x.......x.......', snare: '....x.......x...', bass: 'x..x..x.x..x..x.', hat: 'x.x.x.x.x.x.x.x.', lead: [12, 16, 19, 24, 19, 16, 12, 16], bell: [12, 16, 19, 24], bassType: 'triangle', bassV: .14, level: 90 },
  // 格鬥第一型態：嘲諷、大搖大擺，慢半拍的放克
  fight1: { bpm: 112, roots: [38, 38, 41, 36], kick: 'x..x..x...x.....', snare: '....x.......x..x', bass: 'x..xx.x..x.xx.x.', hat: 'x.xxx.xxx.xxx.xx', lead: null, bell: [12, 15, 18, 17], stab: '......x.......x.', chord: [24, 27, 31], stabType: 'sawtooth', bassV: .11, bellV: .045 },
  // 格鬥第二型態：省成本的狠勁，全速、半音往上逼
  fight2: { bpm: 156, roots: [33, 34, 33, 36], kick: 'x.x...x.x.x...x.', snare: '....x.......x.xx', bass: 'x.xxx.xxx.xxx.xx', hat: 'xxxxxxxxxxxxxxxx', lead: [12, 12, 15, 12, 18, 17, 15, 13], bell: [24, 30, 24, 31], stab: 'x...............', chord: [12, 18, 24], stabType: 'sawtooth', leadV: .028, bassV: .09 },
};
let song = 'title', beat = 0, nextT = 0;
function sixteenth(m, b, t, f) {
  const r = m.roots[(beat >> 4) % 4], on = p => p && p[b] === 'x';
  if (on(m.kick)) tone(150, t, .14, { type: 'sine', f2: 42, v: .42 });
  if (on(m.snare)) noise(t, .12, .16, 1500);
  if (f >= 20 && on(m.bass)) tone(midi(r), t, .15, { type: m.bassType || 'sawtooth', v: m.bassV || .1 });
  if (f >= 45 && on(m.hat)) noise(t, .03, .06, 7000);
  if (f >= 45 && on(m.stab)) for (const n of m.chord) tone(midi(r + n), t, .16, { type: m.stabType || 'triangle', v: .04 });
  if (f >= 62 && m.lead) tone(midi(r + 24 + m.lead[(beat >> 1) % 8] ), t, .1, { v: m.leadV || .035 });
  if (f >= 78 && b % 4 === 0) tone(midi(r + (m.stab ? 24 : 36) + m.bell[(beat >> 2) % 4]), t, .3, { type: 'triangle', v: m.bellV || .06 });
}

export const audio = {
  init() {
    if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain(); master.gain.value = muted ? 0 : .5;
      musicFilter = AC.createBiquadFilter(); musicFilter.type = 'lowpass'; musicFilter.frequency.value = 18000;
      musicBus = AC.createGain(); musicBus.connect(musicFilter); musicFilter.connect(master);
      const c = AC.createDynamicsCompressor(); master.connect(c); c.connect(AC.destination);
      nextT = now() + .1;
    } catch { AC = null; }
  },
  setMuted(b) { muted = b; if (master) master.gain.value = b ? 0 : .5; },
  music(id) { if (id !== song && (SONGS[id] || id === 'none')) { song = id; beat = 0; } }, // 'none'＝安靜
  tick({ mode, stage, rtx, fps }) {
    if (!AC) return;
    if (song === 'none') { nextT = Math.max(nextT, now() + .05); return; }
    const play = mode === 'run' || mode === 'fight', menu = song === 'title' || song === 'win'; // 開場、被抓、暫停時不放音樂
    if (!play && !menu || mode === 'pause' || mode === 'dead') { nextT = Math.max(nextT, now() + .05); return; }
    const m = SONGS[song], f = m.level || (rtx ? 99 : fps), sl = 60 / m.bpm / 4;
    musicFilter.frequency.setTargetAtTime(mode === 'run' ? [18000, 18000, 5200, 1500, 420][stage] : 18000, now(), .18);
    out = musicBus;
    while (nextT < now() + .12) {
      if (!(f < 30 && Math.random() < .35)) sixteenth(m, beat % 16, nextT, f); // 快斷線時音樂也會掉格
      nextT += sl; beat++;
    }
    out = null;
  },
};
