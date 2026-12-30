// 三關＋每日挑戰的跑道資料。純資料，不 import 任何東西，node 也能直接讀（tools/check_levels.mjs）。
//
// 一列 = [距離, 代碼, 線道, 提示?]
//   線道：-1 左、0 中、1 右；±9 = 牆面上（只有收集物）；b2 用 ±.5 表示佔哪兩道
//   代碼：h 跳 / b1 b2 b3 滑 / r c 閃 / x 減面 / k 五個綠勾勾 / o 咖啡 / wl wr 蹬牆面（長 12 公尺）
//         pc 會往旁邊多佔一道（-1 往中、1 往中）/ tp 全寬，滑 / am 會跟著你換道，跳或晃過去
//         nt 便利貼，閃或滑 / cu 滾過來的游標，閃或跳 / mg 線道 = 杯把那一道，滑 / gd 佔該側＋中間，閃
//         zz 減面兩次 / iv 0 = 全寬，滑 / es cs pb rm 收集物 / gp 神級顯示卡（老闆跪拜） / ik 海軍藍墨水（印表機關底用）
//   理線（cables.js）：cr 走線，第五欄是路徑 [[0, 線道], [轉彎距離, 新線道], …, [總長, 終點線道]]，±9 走牆面；cb 亂線，減面，±.5 佔兩道
//   需求變更（enemies.js 實作，觸發時會 emit('changeRoute')）：
//         qm 左右相反、qs 全部往右挪一道：玩家跑到這個距離時，前方 26–43 公尺的障礙當場搬家
//         hb 三道護欄變橫樑（跳改滑）、bh 橫樑變護欄（滑改跳）：自己會變，不用另外觸發

export const SP = 44;                 // 一段跑道的長度
export const ROUTE = { from: 26, to: 43.5, time: .45 }; // 需求變更的影響範圍（觸發點往前）與搬家秒數

/* ---------- 教學（灰盒定案，不要動） ---------- */
const TUT = [
  [34, 'r', 0, 'lr'],
  [58, 'h', -1], [58, 'h', 0, 'up'], [58, 'h', 1],
  [82, 'b3', 0, 'dn'],
  [108, 'x', 0, 'fx'], [108, 'c', -1], [108, 'c', 1],
  [130, 'k', 1],
  [140, 'wr', 0, 'wl'], [148, 'r', -1], [148, 'c', 0], [148, 'r', 1],
];
const T0 = 172;                       // 教學結束、第一段開始

/* ---------- 跑道段 ---------- */
export const CH = {
  // 灰盒定案的段落
  A: [[0, 'h', -1], [0, 'r', 0], [0, 'k', 1], [15, 'b3', 0], [30, 'r', 1], [30, 'h', 0], [30, 'k', -1]],
  B: [[2, 'x', 0], [2, 'c', 1], [2, 'c', -1], [20, 'h', -1], [20, 'h', 0], [20, 'h', 1], [34, 'r', -1], [34, 'r', 0], [34, 'k', 1]],
  C: [[6, 'wl', 0], [12, 'o', -9], [13, 'r', -1], [13, 'c', 0], [13, 'r', 1], [34, 'b3', 0]],
  D: [[0, 'b2', -.5], [0, 'r', 1], [16, 'h', 0], [16, 'c', -1], [16, 'c', 1], [32, 'x', 1], [32, 'r', 0], [32, 'k', -1]],
  E: [[0, 'r', 0], [0, 'c', 1], [0, 'k', -1], [14, 'c', -1], [14, 'r', 0], [14, 'k', 1], [28, 'r', 1], [28, 'c', 0], [28, 'o', -1]],
  F: [[4, 'x', -1], [4, 'x', 0], [4, 'x', 1], [24, 'h', -1], [24, 'h', 0], [24, 'h', 1], [36, 'b3', 0]],
  G: [[2, 'k', 0], [10, 'k', 1], [18, 'k', 0], [26, 'k', -1], [30, 'o', 0]],
  W: [[4, 'wr', 0], [10, 'o', 9], [11, 'c', -1], [11, 'r', 0], [11, 'c', 1], [27, 'h', 0], [27, 'r', -1], [27, 'h', 1]],

  // 第一關新東西
  pcA: [[4, 'k', 0], [22, 'pc', -1], [22, 'k', 1]],                                                   // 初見：右邊一直是空的
  mgA: [[4, 'k', 0], [22, 'mg', 1], [34, 'k', 1]],                                                    // 初見：從杯把鑽過去
  pcmg: [[2, 'pc', 1], [2, 'k', -1], [20, 'mg', -1], [36, 'h', -1], [36, 'h', 0], [36, 'r', 1]],

  // 走線（cable routing）：線走到哪，哪裡就安全
  crA: [[4, 'cr', 0, null, [[0, 0], [10, -1], [19, 0], [28, 1], [37, 1]]], [28, 'c', -1], [37, 'c', 0]],              // 初見：幾乎沒有障礙
  crB: [[2, 'cr', 0, null, [[0, 0], [9, -1], [18, 0], [27, 1], [37, 1]]], [15, 'r', 0], [15, 'r', 1], [24, 'c', -1], [24, 'r', 1], [34, 'r', 0], [34, 'c', -1]],
  crW: [[2, 'cr', 0, null, [[0, 0], [7, 1], [14, 9], [26, 1], [33, 0], [40, 0]]], [15, 'wr', 0], [22, 'r', -1], [22, 'c', 0], [22, 'r', 1]],   // 線帶你上牆
  cbA: [[4, 'k', 0], [22, 'cb', 0], [34, 'k', 0]],
  cbB: [[6, 'cb', -.5], [6, 'r', 1], [22, 'h', -1], [22, 'r', 0], [22, 'h', 1], [37, 'cb', .5], [37, 'pb', -1]],
  hbcb: [[6, 'cb', -.5], [6, 'k', 1], [18, 'es', 0], [30, 'hb', 0], [40, 'o', 0]],

  // 第二關：蹬牆連段
  wl1: [[4, 'wl', 0], [10, 'o', -9], [11, 'r', -1], [11, 'r', 0], [11, 'r', 1], [30, 'k', 0]],
  zzA: [[2, 'k', -1], [22, 'zz', 0], [34, 'k', 0]],
  zig: [[2, 'wl', 0], [8, 'o', -9], [9, 'r', -1], [9, 'r', 0], [9, 'c', 1], [28, 'wr', 0], [35, 'c', -1], [35, 'r', 0], [35, 'r', 1]],
  zag: [[2, 'wr', 0], [8, 'pb', 9], [9, 'r', -1], [9, 'c', 0], [9, 'r', 1], [28, 'wl', 0], [34, 'o', -9], [35, 'r', -1], [35, 'c', 0], [35, 'r', 1]],
  ivA: [[2, 'k', 1], [22, 'iv', 0], [34, 'k', 0]],
  cuA: [[4, 'k', 0], [30, 'cu', 0], [36, 'o', -1]],
  wriv: [[2, 'wr', 0], [8, 'pb', 9], [9, 'c', -1], [9, 'r', 0], [9, 'r', 1], [30, 'iv', 0]],
  zzw: [[2, 'zz', -1], [2, 'r', 0], [2, 'zz', 1], [22, 'h', -1], [22, 'r', 0], [22, 'h', 1], [34, 'k', 0], [38, 'es', 0]],
  cub2: [[14, 'cu', 0], [14, 'cu', 1], [18, 'k', -1], [30, 'b2', .5], [30, 'r', -1]],
  xiv: [[11, 'x', -1], [11, 'x', 0], [11, 'x', 1], [29, 'iv', 0], [40, 'o', 1]],
  rest2: [[2, 'k', 0], [10, 'k', -1], [18, 'k', 0], [26, 'pb', 1], [32, 'o', 0]],

  // 第三關：需求變更、T-pose、AMR、便利貼、玻璃門
  tpA: [[2, 'k', 0], [22, 'tp', 0], [34, 'k', 0]],
  ntA: [[4, 'k', -1], [22, 'nt', 0], [34, 'nt', -1], [34, 'k', 1]],
  qmA: [[0, 'qm', 0], [30, 'r', 0], [30, 'r', 1], [30, 'k', -1], [40, 'o', -1]],                     // 初見：空的那一道換邊
  amA: [[4, 'k', 0], [26, 'am', 0], [38, 'k', 0]],
  qsA: [[0, 'qs', 0], [14, 'o', 0], [28, 'r', -1], [28, 'c', 0], [28, 'k', 1], [42, 'h', 0], [42, 'r', 1], [42, 'r', -1]],
  gdA: [[4, 'k', 0], [26, 'gd', -1], [30, 'k', 1]],
  tph: [[2, 'tp', 0], [18, 'h', -1], [18, 'h', 0], [18, 'h', 1], [32, 'r', 0], [32, 'r', -1], [32, 'k', 1], [39, 'o', 1]],
  hbA: [[6, 'k', 0], [30, 'hb', 0], [40, 'o', 0]],
  wnt: [[2, 'wl', 0], [8, 'rm', -9], [9, 'r', -1], [9, 'r', 0], [9, 'c', 1], [33, 'nt', 0], [28, 'r', 1], [38, 'o', -1]],
  gdtp: [[4, 'gd', 1], [12, 'o', -1], [22, 'tp', 0], [36, 'x', 0], [36, 'c', -1], [36, 'k', 1]],
  qmB: [[0, 'qm', 0], [28, 'h', -1], [28, 'r', 0], [28, 'r', 1], [42, 'r', -1], [42, 'c', 1], [42, 'k', 0]],
  bham: [[8, 'bh', 0], [18, 'o', 0], [30, 'am', 0]],
  rest3: [[2, 'k', 0], [10, 'k', 1], [18, 'pb', 0], [24, 'pb', -1], [30, 'pb', 0], [36, 'o', 0]],
  es3: [[4, 'k', 1], [12, 'k', 0], [20, 'es', 0], [28, 'k', -1], [36, 'o', 0]],
  cs3: [[4, 'k', 1], [12, 'k', 0], [22, 'cs', 0], [32, 'o', 1]],
};

/* ---------- 關底的固定跑道資料（會動的東西在 finales.js） ---------- */
const FIN = {
  screw: { len: 190, items: [] },
  printer: {
    len: 196, items: [
      [24, 'ik', 0], [30, 'wl', 0], [34, 'ik', -9], [38, 'ik', -9],
      [58, 'ik', 1], [70, 'wr', 0], [74, 'ik', 9], [78, 'ik', 9],
      [98, 'ik', -1], [110, 'wl', 0], [114, 'ik', -9], [118, 'ik', -9], [138, 'ik', 0],
    ],
  },
  bar: { len: 202, items: [] },
};

/* ---------- 組關卡 ---------- */
const sortS = l => l.sort((a, b) => a[0] - b[0]);
function assemble(def) { // def.seq = 段落名稱；def.t0 = 第一段的起點
  const items = [...(def.pre || [])];
  def.seq.forEach((c, i) => { for (const [d, ...rest] of CH[c]) items.push([def.t0 + i * SP + d, ...rest]); });
  const finaleAt = def.t0 + def.seq.length * SP + 6, f = FIN[def.finale];
  for (const [d, k, l] of f.items) items.push([finaleAt + d, k, l]);
  if (def.god) items.push([def.t0 + def.god[0] * SP + def.god[1], 'gp', def.god[2]]); // 神級顯示卡：每關一張
  const { pre, seq, t0, bossSeg, god, ...rest } = def;
  return { ...rest, seq, t0, items: sortS(items), bossAt: bossSeg.map(i => t0 + i * SP), finaleAt, len: finaleAt + f.len };
}

export const LEVELS = [
  assemble({
    id: 'l1', time: '08:55', name: 'STEP by STEP', sub: '收檔、減面', theme: 'factory', music: 'l1',
    tutorial: true, v0: 10, v1: 13.5, drain: 1.25,
    pre: TUT, t0: T0,
    // 緊（灰盒節奏）→ pc 初見 → 鬆 → mg 初見 → 走線初見 → 更緊 → 螺絲
    seq: ['A', 'G', 'B', 'C', 'E', 'pcA', 'G', 'mgA', 'crA', 'W', 'pcmg', 'F'],
    bossSeg: [1, 5.534, 10.89], finale: 'screw', god: [6, 22, 1],
    lines: {
      start: '客戶寄檔案來了。一個 STEP，1,200 萬面。',
      win: '客戶說：「檔案收到了，我們明天會再寄一版。」',
      fail: ['檔案還在轉。你也是。', '老闆說他只是路過。', '下次先問：這顆螺絲需要螺牙嗎？'],
    },
  }),
  assemble({
    id: 'l2', time: '13:30', name: '海軍藍的午後', sub: '補貼圖、理線', theme: 'canyon', music: 'l2',
    tutorial: false, v0: 10.5, v1: 14, drain: 1.25,
    t0: 30,
    // 蹬牆暖身 → 走線 → zz 初見 → 連段 → 亂線初見 → 走線穿機櫃 → iv 初見 → 鬆 → 走線上牆 → 更緊 → 印表機
    seq: ['wl1', 'crA', 'zzA', 'zig', 'cbA', 'crB', 'ivA', 'rest2', 'wriv', 'cuA', 'crW', 'xiv', 'zzw', 'cbB', 'zig'],
    bossSeg: [2.55, 6.6, 11.72], finale: 'printer', god: [7, 22, 1],
    lines: {
      start: '午休結束，貼圖路徑全斷了。',
      win: '老闆說：「這個藍色不是我要的藍色。」',
      fail: ['路徑：C:\\Users\\離職同事\\Desktop\\新增資料夾 (3)', '材質遺失，人也快了。', '老闆說：「為什麼是粉紅色的？」'],
    },
  }),
  assemble({
    id: 'l3', time: '17:55', name: '可以左右相反嗎', sub: '客戶 demo', theme: 'showroom', music: 'l3',
    tutorial: false, v0: 11, v1: 14.5, drain: 1.25,
    t0: 30,
    // tp 初見 → nt 初見 → 需求變更初見 → 鬆 → am 初見 → 變更加碼 → gd 初見 → 更緊 → 進度條
    seq: ['tpA', 'B', 'ntA', 'qmA', 'rest3', 'E', 'amA', 'qsA', 'gdA', 'tph', 'crB', 'G', 'wnt', 'hbcb', 'gdtp', 'qmB'],
    bossSeg: [.6, 3.65, 10.9], finale: 'bar', god: [11, 22, 1],
    lines: {
      start: '離下班剩五分鐘，客戶想先看一下。',
      win: '老闆說：「demo 很順。你留一下，我們聊聊。」',
      fail: ['客戶說沒關係，他們也還沒準備好。', '會議改到明天早上八點。', '進度條還是 99%。'],
    },
  }),
];

/* ---------- 難度 ---------- */
// gap：障礙和障礙之間的空檔放大幾倍；v0 v1：跑速加減；drain hit：老闆追近的速度、撞到扣多少；score：分數倍率；boss dmg：格鬥關老闆血量和傷害
export const DIFFS = {
  easy: { name: '輕鬆玩', note: '障礙隔很開，老闆慢一點，分數 0.7 倍', gap: 1.5, v0: -1, v1: -1.8, drain: .7, hit: .65, score: .7, boss: .8, dmg: .65 },
  normal: { name: '普通', note: '正常上班的節奏', gap: 1, v0: 0, v1: 0, drain: 1, hit: 1, score: 1, boss: 1, dmg: 1 },
  hard: { name: '難', note: '障礙更密、跑更快，撞到更痛，分數 1.5 倍', gap: .72, v0: .7, v1: 1, drain: 1.15, hit: 1.15, score: 1.5, boss: 1.2, dmg: 1.2 },
};
const TIGHT = 11.8, OFFWALL = 16, LOOSE = 34; // 再難也至少留 11.8 公尺（剛從牆上下來留 16）；再輕鬆，超過 34 公尺的空檔就不再拉長，免得整關太長
// 把整關的空檔拉開或壓緊。牆、走線、需求變更這種有固定長度的東西整組一起搬，不會被拉壞；教學不動
export function grade(lv, key) {
  const d = DIFFS[key] || DIFFS.normal, out = { ...lv, diff: DIFFS[key] ? key : 'normal', hitK: d.hit, scoreK: d.score, bossK: d.boss, dmgK: d.dmg };
  if (lv.mode === 'fight' || d.gap === 1) return out;
  const from = lv.tutorial ? T0 : 0, body = lv.items.filter(i => i[0] >= from && i[0] < lv.finaleAt), blocks = [];
  const reach = i => i[1] === 'cr' ? i[4].at(-1)[0] : i[1] === 'wl' || i[1] === 'wr' ? 13 : i[1] === 'qm' || i[1] === 'qs' ? ROUTE.to : 0;
  for (const i of body) {
    const c = blocks.at(-1), e = i[0] + reach(i), hz = HAZ(i[1]);
    const off = i[1][0] === 'w' || i[1] === 'cr';
    if (c && i[0] <= c.b + 2) { c.b = Math.max(c.b, e); c.hz ||= hz; c.off ||= off; c.zz ||= i[1] === 'zz'; } else blocks.push({ a: i[0], b: e, hz: hz || i[1] === 'cr', off, zz: i[1] === 'zz' });
  }
  // 新位置：一塊一塊往後排。壓緊時，障礙塊之間不小於 TIGHT（原本就更近的維持原樣）
  let lastHz = null;
  blocks.forEach((c, i) => {
    if (!i) c.to = c.a; else {
      const p = blocks[i - 1], n = blocks.slice(i).find(q => q.hz), wide = lastHz && n ? n.a - lastHz.b : 99;
      c.to = p.to + (p.b - p.a) + (c.a - p.b) * (d.gap > 1 ? Math.max(1, Math.min(d.gap, LOOSE / wide)) : d.gap);
    }
    if (c.hz) { if (lastHz) c.to = Math.max(c.to, lastHz.to + (lastHz.b - lastHz.a) + Math.min(lastHz.off || c.zz ? OFFWALL : TIGHT, c.a - lastHz.b)); lastHz = c; }
  });
  const map = s => { if (s <= blocks[0].a) return s; let c = blocks[0]; for (const q of blocks) { if (q.a > s) break; c = q; } const n = blocks[blocks.indexOf(c) + 1], w = c.b - c.a; if (s <= c.b) return c.to + s - c.a; const g = n ? (n.to - c.to - w) / (n.a - c.b) : 1; return c.to + w + (s - c.b) * g; };
  const r1 = v => Math.round(v * 10) / 10, shift = map(lv.finaleAt) - lv.finaleAt;
  out.items = sortS(lv.items.map(i => [r1(i[0] < from ? i[0] : i[0] < lv.finaleAt ? map(i[0]) : i[0] + shift), ...i.slice(1)]));
  out.finaleAt = r1(lv.finaleAt + shift); out.len = r1(lv.len + shift);
  out.v0 = lv.v0 + d.v0; out.v1 = lv.v1 + d.v1; out.drain = lv.drain * d.drain;
  // 老闆衝刺：搬到附近最不忙的地方
  const near = [...Array(46)].map((_, i) => (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 4), at = [];
  for (const s of lv.bossAt) {
    const m = map(s); let best = 0, c0 = d.gap < 1 ? 2 : 1; // 難：衝刺時允許有一個要專心看的東西
    for (const o of near) { const q = m + o; if (q < (lv.tutorial ? T0 : 6) || q > out.finaleAt - 20 || at.some(x => Math.abs(x - q) < 105)) continue; const v = out.v0 + (out.v1 - out.v0) * Math.min(1, q / out.len * 1.25), c = sprintBusy(out.items, q, q + SPRINT * v); if (c < c0) { c0 = c; best = q; } }
    if (best) at.push(r1(best)); // 找不到空檔就少衝一次
  }
  out.bossAt = at.sort((a, b) => a - b);
  return out;
}

/* ---------- 今日客戶需求 ---------- */
const POOL = { // 難度階梯：同一天每個人抽到的都一樣
  easy: ['A', 'wl1', 'tpA', 'pcA', 'ivA', 'zzA', 'mgA', 'cuA', 'cbA'],
  mid: ['B', 'C', 'D', 'E', 'W', 'zig', 'ntA', 'amA', 'gdA', 'qmA', 'hbA'],
  cable: ['crA', 'crB', 'crW'],          // 每天一定有一條走線
  rest: ['G', 'rest2', 'rest3', 'es3', 'cs3'],
  hard: ['F', 'cbB', 'pcmg', 'zag', 'zzw', 'wriv', 'cub2', 'xiv', 'qsA', 'tph', 'wnt', 'gdtp', 'qmB', 'bham'],
};
const PLAN = ['easy', 'easy', 'mid', 'cable', 'rest', 'mid', 'hard', 'mid', 'hard', 'rest', 'hard', 'hard', 'hard', 'rest'];
const ASK = [
  ['Logo 可以大一點嗎', '客戶說 Logo 還是太小'], ['我要那種感覺', '客戶說不出是哪種感覺'], ['先做三個版本', '客戶說還是喜歡第零版'],
  ['可以像電影那樣嗎', '客戶說預算不變'], ['跟上次一樣就好', '沒有人記得上次'], ['有沒有更有科技感的藍', '客戶說這個藍太藍'],
  ['再活潑一點，但要穩重', '客戶說方向對了'], ['這很簡單吧', '客戶說他姪子也會'], ['我們老闆想看會動的', '老闆的老闆也想看'],
  ['可以先不要卡嗎', '客戶用的是文書機'], ['文件上有寫', '文件是空白的'], ['下班前給我就好', '沒說是誰的下班'],
];
const THEMES_ = ['factory', 'canyon', 'showroom'], FINS = ['screw', 'printer', 'bar'];

function rng(str) { // 字串當種子，跨瀏覽器結果一致
  let h = 2166136261; for (const c of String(str)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// 前一段結尾到下一段開頭至少要有這麼多公尺，不夠就換一段
const HAZ = k => !['k', 'o', 'es', 'cs', 'pb', 'rm', 'ik', 'gp', 'qm', 'qs', 'cr'].includes(k);
const near = i => i[0] - (i[1] === 'cu' ? 10 : i[1] === 'nt' ? 6 : 0);   // 會滾過來的，實際遇到的位置比較近
const head = c => Math.min(...CH[c].filter(i => HAZ(i[1])).map(near), 99);
const tail = c => Math.max(...CH[c].filter(i => HAZ(i[1])).map(i => i[0] + (i[1][0] === 'w' ? 12 : 0)), 0);
const GAP = 13;

// 老闆衝刺時會一直掉字，那 90 公尺裡不能有需要專心看的東西
export const BUSY = new Set(['pc', 'mg', 'gd', 'am', 'tp', 'hb', 'bh', 'qm', 'qs', 'iv', 'cr']);
export const SPRINT = 6.6;            // 衝刺 5 秒＋最後一個字的提前量
export function sprintBusy(items, from, to) { return items.filter(i => BUSY.has(i[1]) && i[0] > from - 1 && i[0] < to + 5 + (i[1] === 'am' ? 28 : 0)).length; }
function sprints(seq) {
  const items = seq.flatMap((c, i) => CH[c].map(o => [i * SP + o[0], o[1]])), at = [];
  for (const goal of [1.8, 6, 10.4]) {
    let best = null;
    for (let k = goal - 1.8; k <= goal + 2; k += .1) { const s = Math.round(k * SP), v = 11 + 3.5 * Math.min(1, (s + 30) / 660), c = sprintBusy(items, s, s + SPRINT * v) * 100 + Math.abs(k - goal); if (s >= 6 && (!at.length || s / SP - at.at(-1) > 2.4) && (!best || c < best.c)) best = { c, k: s / SP }; }
    if (best && best.c < 200) at.push(best.k);
  }
  return at;
}

export function daily(dateString) {
  const r = rng('明天就要' + dateString), pickOne = a => a[Math.floor(r() * a.length)];
  const seq = [];
  for (const tier of PLAN) {
    const pool = POOL[tier], ok = pool.filter(c => !seq.includes(c) && (!seq.length || SP - tail(seq.at(-1)) + head(c) >= GAP));
    seq.push(pickOne(ok.length ? ok : POOL.rest));
  }
  const [name, win] = pickOne(ASK);
  return assemble({
    id: 'daily', date: dateString, time: '今日', name, sub: '今日客戶需求', theme: pickOne(THEMES_), music: 'daily',
    tutorial: false, v0: 11, v1: 14.5, drain: 1.25, t0: 30, seq,
    bossSeg: sprints(seq), finale: pickOne(FINS), god: [9, 22, 1],
    lines: { start: `客戶說：「${name}？」`, win: `${win}。`, fail: ['客戶說明天會有新的需求。', '全團隊都卡在這一題。', '老闆說：「別人都交了。」'] },
  });
}

/* ---------- 每種障礙在每一道要怎麼過（檢查工具與機器人共用） ---------- */
// 回傳 null（這道沒事）或 'jump' | 'slide' | 'fix' | 'fix2' | 'swerve' | 'block'
export function need(code, itemLane, lane) {
  const same = itemLane === lane;
  switch (code) {
    case 'h': case 'cu': return same ? 'jump' : null;
    case 'b1': return same ? 'slide' : null;
    case 'b2': return Math.abs(itemLane - lane) <= .5 ? 'slide' : null;
    case 'b3': case 'tp': case 'hb': return 'slide';
    case 'iv': return itemLane === 0 || same ? 'slide' : null;
    case 'bh': return 'jump';
    case 'nt': return same ? 'slide' : null;
    case 'r': case 'c': return same ? 'block' : null;
    case 'x': return same ? 'fix' : null;
    case 'zz': return same ? 'fix2' : null;
    case 'cb': return Math.abs(itemLane - lane) <= .5 ? 'fix' : null;
    case 'pc': return same || lane === itemLane + pcSide(itemLane) ? 'fix' : null;
    case 'mg': return same ? 'slide' : 'block';
    case 'gd': return same || lane === 0 ? 'block' : null;
    case 'am': return 'swerve';
    default: return null;
  }
}
export const CLEAN = { tp: 3, iv: 3, mg: 3, am: 3, hb: 3, bh: 3, gd: 3 }; // 不能減面的新東西，沒被碰到就加 FPS
// 走線在 d 公尺處該在哪一道（±9＝牆面）
export function cableLane(path, d) { let l = path[0][1]; for (const [at, lane] of path) if (d >= at) l = lane; return l; }
export const pcSide = l => l > 0 ? -1 : 1;         // pasted__pCube1 往哪一邊多佔一道
export const ROLL = { cu: 5, nt: 2.5 };            // 會朝玩家移動的東西，每秒幾公尺
export const ROLL_AT = 34;                          // 進入這個距離才開始動
// 會動的東西最晚在「還有幾秒」時定位完畢，之後不再改變佔用的道
export const SETTLE = { pc: 1.35, gd: 1.35, am: 1.25, hb: 1.45, bh: 1.45 };
// 需求變更：把一個障礙搬到新的線道
export const reroute = (op, lane) => op === 'qm' ? -lane || 0 : lane === 1 ? -1 : lane + 1;
