// Kyorugi (sparring) match simulation v2. Pure logic — no DOM, no three.js.
//
// Rules model follows WT Competition Rules in force 2026-06-01:
//   • 3 rounds x roundTime, rest between rounds, total-score system (Art. 7, 12.4)
//   • scores: punch trunk 1, kick trunk 2, kick head 3, turning kick trunk 4 / head 6 (Art. 12.3)
//   • each Gam-jeom = +1 to opponent; in the last 10 s of a round, passive-type
//     Gam-jeom (out of bounds / passivity / falling) = +2 to opponent (Art. 12.3.5.1)
//   • 10 Gam-jeom accumulated -> PUN (Art. 13.7)
//   • point gap 20 at end of R2 / during R3 -> PTG (Art. 16, Explanation #3)
//   • tie after 3 rounds -> 1:00 golden round, scores void, first to 2 pts or
//     opponent's 2 Gam-jeom wins; else superiority 4.1-4.5 (Art. 15)
//
// GAME MECHANICS on top of the rules (disclosed in the UI):
//   • 12 attacks with cancel windows → combos; steps / feints can cancel into attacks
//   • 9 steps (slides, steps, switch, diagonals); double-tap slides chain into 2x slide
//   • 3 guard lines (high / mid / low) + precise block (parry) pressed ≤ 0.16 s before impact
//   • feints (晃动) that bait the AI and cancel into attacks
//   • balance numbers (ranges, timing, stamina) are tuned for play, not measured sport science

export const ACTIONS = {
  punch: {
    id: 'punch', zh: '直拳', ko: '지르기', lane: 'mid', windup: 0.09, active: 0.07, recover: 0.17,
    range: 1.02, pts: 1, target: 'trunk', cost: 5, knock: 0.14, stun: 0.20, spin: false, guardBreak: false,
  },
  front: {
    id: 'front', zh: '前踢', ko: '앞차기', lane: 'low', windup: 0.15, active: 0.09, recover: 0.25,
    range: 1.32, pts: 2, target: 'trunk', cost: 9, knock: 0.26, stun: 0.24, spin: false, guardBreak: false,
  },
  push: {
    id: 'push', zh: '推踢', ko: '밀어차기', lane: 'low', windup: 0.13, active: 0.08, recover: 0.24,
    range: 1.50, pts: 1, target: 'trunk', cost: 8, knock: 0.62, stun: 0.22, spin: false, guardBreak: false,
  },
  round: {
    id: 'round', zh: '横踢', ko: '돌려차기', lane: 'mid', windup: 0.19, active: 0.10, recover: 0.29,
    range: 1.42, pts: 2, target: 'trunk', cost: 12, knock: 0.34, stun: 0.28, spin: false, guardBreak: false,
  },
  high: {
    id: 'high', zh: '高横踢', ko: '얼굴 돌려차기', lane: 'high', windup: 0.23, active: 0.10, recover: 0.33,
    range: 1.44, pts: 3, target: 'head', cost: 15, knock: 0.26, stun: 0.30, spin: false, guardBreak: false,
  },
  axe: {
    id: 'axe', zh: '下劈', ko: '내려차기', lane: 'high', windup: 0.28, active: 0.09, recover: 0.34,
    range: 1.36, pts: 3, target: 'head', cost: 15, knock: 0.30, stun: 0.32, spin: false, guardBreak: false,
  },
  side: {
    id: 'side', zh: '侧踢', ko: '옆차기', lane: 'mid', windup: 0.21, active: 0.10, recover: 0.30,
    range: 1.54, pts: 2, target: 'trunk', cost: 12, knock: 0.58, stun: 0.30, spin: false, guardBreak: false,
  },
  back: {
    id: 'back', zh: '后踢', ko: '뒤차기', lane: 'mid', windup: 0.36, active: 0.11, recover: 0.42,
    range: 1.48, pts: 4, target: 'trunk', cost: 20, knock: 0.66, stun: 0.36, spin: true, guardBreak: false,
  },
  hook: {
    id: 'hook', zh: '勾踢', ko: '후려차기', lane: 'high', windup: 0.25, active: 0.10, recover: 0.32,
    range: 1.40, pts: 3, target: 'head', cost: 15, knock: 0.28, stun: 0.30, spin: false, guardBreak: false,
  },
  narae: {
    id: 'narae', zh: '双飞', ko: '나래차기', lane: 'mid', windup: 0.27, active: 0.10, recover: 0.36,
    range: 1.36, pts: 2, target: 'trunk', cost: 20, knock: 0.30, stun: 0.30, spin: false, guardBreak: false,
    follow: { pts: 2, at: 0.13 }, // second leg: 2 + 2 = 4 pts
  },
  tornado: {
    id: 'tornado', zh: '旋风踢', ko: '돌개차기', lane: 'high', windup: 0.46, active: 0.12, recover: 0.44,
    range: 1.52, pts: 6, target: 'head', cost: 24, knock: 0.80, stun: 0.42, spin: true, guardBreak: false,
  },
  spin: {
    id: 'spin', zh: '后旋踢', ko: '뒤후려차기', lane: 'high', windup: 0.48, active: 0.12, recover: 0.48,
    range: 1.56, pts: 6, target: 'head', cost: 26, knock: 0.86, stun: 0.46, spin: true, guardBreak: true,
  },
};

export const ACTION_ORDER = ['punch', 'front', 'push', 'round', 'high', 'axe', 'side', 'back', 'hook', 'narae', 'tornado', 'spin'];
export const ACTION_IDS = ACTION_ORDER;
export const ACTION_INDEX = Object.fromEntries(ACTION_ORDER.map((id, i) => [id, i + 1]));

// Guard lines: high = head line, mid = trunk line, low = front/push kick line (game mapping, see UI/rules).
export const LINE_ZH = { high: '上段线（头）', mid: '中段线（躯干）', low: '下段线（前踢/推踢）' };
export const PARRY_WINDOW = 0.16;

// Steps are relative to the direction towards the opponent (deg: + = athlete's right).
export const STEPS = {
  frontslide: { id: 'frontslide', zh: '前滑步', deg: 0, dist: 0.50, travel: 0.14, recover: 0.10, cost: 6, kind: 'front' },
  backslide: { id: 'backslide', zh: '后滑步', deg: 180, dist: 0.50, travel: 0.14, recover: 0.10, cost: 6, kind: 'back' },
  frontstep: { id: 'frontstep', zh: '前上步', deg: 0, dist: 0.72, travel: 0.22, recover: 0.16, cost: 8, kind: 'front' },
  backstep: { id: 'backstep', zh: '后撤步', deg: 180, dist: 0.72, travel: 0.22, recover: 0.16, cost: 8, kind: 'back' },
  switch: { id: 'switch', zh: '跳换步', deg: 0, dist: 0.12, travel: 0.14, recover: 0.08, cost: 8, kind: 'switch', swap: true },
  diagfwdL: { id: 'diagfwdL', zh: '左斜上步', deg: -45, dist: 0.64, travel: 0.22, recover: 0.14, cost: 9, kind: 'diag' },
  diagfwdR: { id: 'diagfwdR', zh: '右斜上步', deg: 45, dist: 0.64, travel: 0.22, recover: 0.14, cost: 9, kind: 'diag' },
  diagbackL: { id: 'diagbackL', zh: '左斜撤步', deg: -135, dist: 0.64, travel: 0.22, recover: 0.14, cost: 9, kind: 'diag' },
  diagbackR: { id: 'diagbackR', zh: '右斜撤步', deg: 135, dist: 0.64, travel: 0.22, recover: 0.14, cost: 9, kind: 'diag' },
};
export const STEP_IDS = Object.keys(STEPS);

// Step advance profile over `travel` (0..1): symmetric ease. A symmetric curve
// keeps the root within leg reach while the other foot swings; the old
// ease-out front-loaded 75 % of the distance into the first half of travel,
// which forced the support foot to be dragged along the floor.
export const stepEase = (u) => {
  u = Math.max(0, Math.min(1, u));
  return u * u * (3 - 2 * u);
};

export const FEINT = { dur: 0.30, cancelAt: 0.10, cost: 5, cd: 0.45 };

// Hit-combo window (seconds) and the longest possible action duration (the
// upper bound for an attack-to-attack chain cancel). Shared with the replay
// event validator (src/game/replay-events.js) so both sides use one source.
export const HIT_COMBO_TIMEOUT = 1.8;
export const actionTotal = (A) => A.windup + A.active + (A.follow ? A.follow.at : 0) + A.recover;
export const CHAIN_MAX_GAP = Math.max(...Object.values(ACTIONS).map(actionTotal));

// Example combo recipes shown as hints in the HUD and detected by the replay coach.
export const COMBO_RECIPES = [
  { id: 'c1', name: '直拳 → 横踢', ids: ['punch', 'round'], pts: '1 + 2', lv: 1 },
  { id: 'c2', name: '前踢 → 横踢', ids: ['front', 'round'], pts: '2 + 2', lv: 1 },
  { id: 'c3', name: '横踢 → 高横踢', ids: ['round', 'high'], pts: '2 + 3', lv: 1 },
  { id: 'c4', name: '前踢 → 高横踢', ids: ['front', 'high'], pts: '2 + 3', lv: 2 },
  { id: 'c5', name: '推踢 → 横踢', ids: ['push', 'round'], pts: '1 + 2 · 控距', lv: 2 },
  { id: 'c6', name: '横踢 → 后踢', ids: ['round', 'back'], pts: '2 + 4', lv: 2 },
  { id: 'c7', name: '侧踢 → 勾踢', ids: ['side', 'hook'], pts: '2 + 3', lv: 2 },
  { id: 'c8', name: '双飞 → 高横踢', ids: ['narae', 'high'], pts: '4 + 3', lv: 3 },
  { id: 'c9', name: '横踢 → 旋风踢', ids: ['round', 'tornado'], pts: '2 + 6', lv: 3 },
  { id: 'c10', name: '勾踢 → 后旋踢', ids: ['hook', 'spin'], pts: '3 + 6 · 高难', lv: 3 },
];
export const SETUP_RECIPES = [
  { id: 's1', lead: 'step', ids: ['frontstep', 'round'], tail: ['high'], name: '前上步 → 横踢 → 高横踢', lv: 2 },
  { id: 's2', lead: 'step', ids: ['frontslide', 'front', 'round'], tail: [], name: '前滑步 → 前踢 → 横踢', lv: 1 },
  { id: 's3', lead: 'feint', ids: [], tail: ['round'], name: '晃动 → 横踢', lv: 1 },
  { id: 's4', lead: 'feint', ids: [], tail: ['high'], name: '晃动 → 高横踢', lv: 2 },
  { id: 's5', lead: 'step', ids: ['switch'], tail: ['high'], name: '跳换步 → 高横踢', lv: 2 },
  { id: 's6', lead: 'step', ids: ['backstep', 'round'], tail: [], name: '后撤步 → 横踢（反击）', lv: 2 },
];

// `accuracy` (default 1): probability that an AI strike in range is on target.
// Game-design parameter for the rookie level only — LV.2–5 keep accuracy 1 so
// their behaviour is unchanged. Not a WT rule (disclosed in the rules hall).
export const AI_LEVELS = {
  1: { zh: '道馆陪练', en: 'Rookie', guard: 0.22, react: 0.40, aggro: 0.42, combos: 0.04, feint: 0.02, steps: 0.15, head: 0.14, spin: 0.03, speed: 0.86, cool: [0.95, 1.75], dash: 0.04, parry: 0.0, lineIQ: 0.35, accuracy: 0.48 },
  2: { zh: '市队选手', en: 'Contender', guard: 0.44, react: 0.26, aggro: 0.58, combos: 0.20, feint: 0.08, steps: 0.40, head: 0.30, spin: 0.08, speed: 0.94, cool: [0.70, 1.30], dash: 0.12, parry: 0.04, lineIQ: 0.6, accuracy: 1 },
  3: { zh: '省队精英', en: 'Elite', guard: 0.62, react: 0.18, aggro: 0.70, combos: 0.42, feint: 0.16, steps: 0.64, head: 0.45, spin: 0.18, speed: 1.0, cool: [0.54, 0.98], dash: 0.24, parry: 0.12, lineIQ: 0.8, accuracy: 1 },
  4: { zh: '全国冠军', en: 'Champion', guard: 0.76, react: 0.13, aggro: 0.80, combos: 0.62, feint: 0.24, steps: 0.82, head: 0.58, spin: 0.28, speed: 1.04, cool: [0.42, 0.82], dash: 0.34, parry: 0.22, lineIQ: 0.9, accuracy: 1 },
  5: { zh: '世界大师', en: 'Master', guard: 0.86, react: 0.09, aggro: 0.88, combos: 0.80, feint: 0.32, steps: 0.95, head: 0.68, spin: 0.38, speed: 1.08, cool: [0.34, 0.68], dash: 0.44, parry: 0.34, lineIQ: 1.0, accuracy: 1 },
};
export const AI_MAX = 5;

export const RING = { contestR: 4.0, safeR: 5.6, outR: 4.02 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const GUARD_CODES = { high: 1, mid: 2, low: 3 };
const GUARD_BY_CODE = ['', 'high', 'mid', 'low'];
const rndPick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function distZone(d) {
  if (d < 0.85) return { key: 'close', zh: '贴身', hint: '拳距内：直拳可及；后撤或贴靠' };
  if (d < 1.12) return { key: 'punch', zh: '拳距', hint: '直拳刚好够到；上步可接腿法' };
  if (d < 1.62) return { key: 'kick', zh: '腿距', hint: '多数腿法射程：横踢/高横踢/侧踢/后踢' };
  return { key: 'far', zh: '远距', hint: '超出射程：用滑步/前上步缩短距离' };
}

function mkStats() {
  return {
    attacks: 0, hits: 0, blocks: 0, parries: 0, wrongBlocks: 0, guardCrushed: 0,
    feints: 0, feintToAttack: 0, steps: 0, stepIds: {}, dashes: 0, evades: 0, whiffs: 0,
    maxCombo: 0, chains: 0, maxChain: 0, counters: 0, intercepts: 0, firstStrikes: 0,
    staminaUsed: 0, cleanHits: 0, points: 0,
  };
}

function mkFighter(id, x, z, yaw) {
  return {
    id, x, z, yaw, kx: 0, kz: 0, score: 0, total: 0, gjTotal: 0, stamina: 100,
    act: null, dash: null, dashCd: 0, stun: 0, guard: false, guardLine: null, guardT: 0, guardHeld: 0,
    _lastWantGuard: null, parryCd: 0, invuln: 0,
    step: null, stepCd: 0, bufStep: null, feint: null, feintCd: 0, feintToAtk: false, buf: null,
    boostT: 0, stance: 1, whiffT: 0,
    combo: 0, comboT: 0, maxCombo: 0, hits: 0, attacks: 0, lastAttackAt: -99, roundWins: 0,
    chain: 0, lastActId: null,
    rs: null, bob: 0, nearEdge: false, mvx: 0, mvz: 0, guarding: 0,
  };
}
const freshRS = () => ({ score: 0, spinPts: 0, headPts: 0, trunkPts: 0, punchPts: 0, hits: 0, attacks: 0, gj: 0, taken: 0, blocks: 0, parries: 0 });

function actCancelAt(f) {
  const a = f.act;
  if (!a) return Infinity;
  const A = ACTIONS[a.id];
  const frac = a.landed ? 0.25 : 0.65;
  return a.w + A.active + (A.follow ? A.follow.at + 0.03 : 0) + A.recover * frac;
}

export class KyorugiMatch {
  constructor(opts = {}) {
    this.quick = !!opts.quick;
    this.cfg = {
      roundTime: opts.roundTime ?? (this.quick ? 60 : 120),
      restTime: opts.restTime ?? 60,
      aiLevel: clamp(opts.aiLevel ?? 2, 1, AI_MAX),
      gapPts: 20,          // standard system: 20-point gap (Art. 16 Expl. #3)
      goldenTime: 60,
      gapEnd: opts.gapEnd !== false,
      singleRound: !!opts.singleRound, // exam mode: one round, no golden round
      examMargin: opts.examMargin || 0,
      name: opts.name || '训练赛',
    };
    this.onEvent = opts.onEvent || (() => {});
    this.blue = mkFighter('blue', -1.25, 0, Math.PI / 2);
    this.red = mkFighter('red', 1.25, 0, -Math.PI / 2);
    this.blue.rs = freshRS(); this.red.rs = freshRS();
    this.round = 1;
    this.isGolden = false;
    this.time = this.cfg.roundTime;
    this.phase = 'intro';
    this.phaseT = 0;
    this.elapsed = 0;
    this.wallTime = 0;
    this.restT = 0;
    this.passiveT = 0; this.passiveWarned = false;
    this._tickSec = Math.ceil(this.time);
    this._cd = 4;
    this.finished = false;
    this.result = null;
    this.roundLog = [];
    this.roundWinners = [];
    this.pendingGolden = false;
    this.pendingEnd = null;
    this.events = [];
    this.ai = this._freshAI();
    this.stats = { blue: mkStats(), red: mkStats() };
    this.paused = false;
    // replay (10 Hz snapshots + event timeline, all in fight-time seconds)
    this.replay = {
      v: 2, frames: [], events: [], rounds: [],
      meta: {
        aiLevel: this.cfg.aiLevel, aiName: AI_LEVELS[this.cfg.aiLevel].zh, quick: this.quick,
        singleRound: this.cfg.singleRound, examMargin: this.cfg.examMargin, roundTime: this.cfg.roundTime,
        date: Date.now(), name: this.cfg.name,
      },
    };
    this._recAcc = 0;
    this.emit('matchSetup', { roundTime: this.cfg.roundTime, rounds: this.cfg.singleRound ? 1 : 3, aiLevel: this.cfg.aiLevel, quick: this.quick, singleRound: this.cfg.singleRound });
    this._emitCountdown(4);
  }

  _freshAI() {
    return {
      cool: 0.8, plan: 'approach', planT: 0.4, sideDir: Math.random() < 0.5 ? 1 : -1,
      guardLine: null, guardUntil: 0, seenAct: null, seenFeint: null, pending: null, parryPress: false,
      evadeCd: 0, combo: null, lastActId: null, feintFollow: null, stepCd: 0,
    };
  }

  emit(type, data = {}) {
    const e = { type, ...data };
    this.events.push(e);
    if (type !== 'matchSetup' && type !== 'countdown' && type !== 'tick' && type !== 'matchEnd') {
      const ev = { t: r2(this.elapsed), r: this.round, g: this.isGolden ? 1 : 0, type };
      // keep every flat field the event carries (chained/fromStep/fromFeint/target/got/winner/method/tie/harsh…)
      for (const k of Object.keys(data)) {
        const v = data[k];
        if (v === undefined || v === null || typeof v === 'object') continue;
        if (k === 't' || k === 'r' || k === 'g' || k === 'type' || k === 'bs' || k === 'rs' || k === 'bt' || k === 'rt') continue;
        ev[k] = v;
      }
      if (ev.type === 'roundStart' || ev.type === 'roundEnd' || ev.type === 'timeUp' || ev.type === 'gamjeom') {
        ev.bs = this.blue.rs.score; ev.rs = this.red.rs.score; ev.bt = this.blue.total; ev.rt = this.red.total;
      }
      this.replay.events.push(ev);
    }
    this.onEvent(e);
  }
  drain() { const e = this.events; this.events = []; return e; }

  _emitCountdown(n) { this._cd = n; }

  _resetPositions() {
    const B = this.blue, R = this.red;
    B.x = -1.25; B.z = 0; R.x = 1.25; R.z = 0;
    B.yaw = Math.PI / 2; R.yaw = -Math.PI / 2;
    for (const f of [B, R]) {
      f.kx = f.kz = 0; f.act = null; f.dash = null; f.dashCd = 0; f.stun = 0; f.guard = false;
      f.guardLine = null; f.guardT = 0; f._lastWantGuard = null; f.parryCd = 0; f.invuln = 0;
      f.step = null; f.stepCd = 0; f.bufStep = null; f.feint = null; f.feintCd = 0; f.buf = null;
      f.boostT = 0; f.whiffT = 0; f.chain = 0; f.combo = 0; f.comboT = 0; f.lastActId = null;
      f.stamina = 100; f.mvx = f.mvz = 0; f.nearEdge = false; f.guarding = 0; f.guardHeld = 0;
    }
  }

  _startRound(n, golden) {
    this.round = n;
    this.isGolden = !!golden;
    this.time = golden ? this.cfg.goldenTime : this.cfg.roundTime;
    this._tickSec = Math.ceil(this.time);
    this.phase = 'intro';
    this.phaseT = 0;
    this._cd = 4;
    this.passiveT = 0; this.passiveWarned = false;
    this.pendingGolden = false; this.pendingEnd = null;
    this.blue.rs = freshRS(); this.red.rs = freshRS();
    if (!golden) { this.blue.score = 0; this.red.score = 0; }
    this._resetPositions();
    this.ai = this._freshAI();
    this.ai.cool = 0.9; this.ai.plan = 'approach';
    this.replay.rounds.push({ round: n, golden: !!golden, t0: r2(this.elapsed) });
    this.emit('roundIntro', { round: n, golden: !!golden, time: this.time });
  }

  // -------------------------------------------------------------- main -------
  update(dt, input) {
    if (this.paused || this.finished) return;
    dt = Math.min(dt, 0.05);
    this.phaseT += dt;

    if (this.phase === 'intro' || this.phase === 'goldenIntro') {
      const total = 3.2;
      const remain = total - this.phaseT;
      const c = Math.ceil(remain / 1.0);
      if (remain > 0 && c < this._cd && c >= 1 && c <= 3) { this._cd = c; this.emit('countdown', { n: c, golden: this.isGolden }); }
      if (this.phaseT >= total) {
        this.phase = this.isGolden ? 'golden' : 'fight';
        this._cd = 4;
        this.emit('roundStart', { round: this.round, golden: this.isGolden });
      }
      return;
    }
    if (this.phase === 'fight' || this.phase === 'golden') {
      this.elapsed += dt;
      this.wallTime += dt;
      this._fight(dt, input || {});
      return;
    }
    if (this.phase === 'roundEnd') {
      if (this.phaseT >= 3.4) this._afterRoundPause();
      return;
    }
    if (this.phase === 'rest') {
      this.restT -= dt;
      if (this.restT <= 0) this._afterRest();
    }
  }

  skipBreak() {
    if (this.phase === 'roundEnd') { this.phaseT = 99; this._afterRoundPause(); return; }
    if (this.phase === 'rest') { this.restT = 0; this._afterRest(); }
  }

  _afterRest() {
    if (this.pendingGolden) this._startRound(4, true);
    else this._startRound(this.round + 1, false);
  }

  _fight(dt, input) {
    const B = this.blue, R = this.red;
    // clock
    this.time -= dt;
    if (this.time <= 10 && this.time > 0) {
      const s = Math.ceil(this.time);
      if (s !== this._tickSec) { this._tickSec = s; this.emit('tick', { sec: s }); }
    }
    this._stepFighter(B, this._playerInput(input, B), dt, R);
    this._stepFighter(R, this._aiInput(dt, R, B), dt, B);
    this._resolve(B, R);
    this._resolve(R, B);
    this._separate(B, R);
    this._bounds(B); this._bounds(R);
    this._passivity(dt);
    this._recordFrame(dt);
    this._checkEnd();
  }

  _recordFrame(dt) {
    this._recAcc += dt;
    if (this._recAcc < 0.1) return;
    this._recAcc = 0;
    const B = this.blue, R = this.red;
    this.replay.frames.push([
      r2(this.elapsed), r2(B.x), r2(B.z), r2(B.yaw), r2(R.x), r2(R.z), r2(R.yaw),
      B.rs.score, R.rs.score,
      GUARD_CODES[B.guardLine] || 0, GUARD_CODES[R.guardLine] || 0,
      (B.act && ACTION_INDEX[B.act.id]) || 0, (R.act && ACTION_INDEX[R.act.id]) || 0,
      B.feint ? 1 : 0, R.feint ? 1 : 0, Math.round(B.stamina), Math.round(R.stamina),
      B.boostT > 0 ? 1 : 0, R.boostT > 0 ? 1 : 0,
      r2(B.x - R.x), r2(B.z - R.z),
    ]);
    if (this.replay.frames.length > 5200) this.replay.frames.splice(0, 200); // hard cap (~8 min of fight time)
  }

  _playerInput(input, f) {
    let mx = input.mx || 0, mz = input.mz || 0;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    return {
      mx, mz,
      guard: input.guard || null,
      guardPress: !!input.guardPress,
      attack: input.attack || null,
      step: input.step || null,
      feint: !!input.feint,
      dash: input.dash || null,
    };
  }

  _stepFighter(f, inp, dt, opp) {
    const st = this.stats[f.id];
    // ---- face the opponent (auto-facing) ----
    const fy = Math.atan2(opp.x - f.x, opp.z - f.z);
    let dAng = fy - f.yaw;
    dAng = Math.atan2(Math.sin(dAng), Math.cos(dAng));
    f.yaw += dAng * (1 - Math.exp(-16 * dt));

    // ---- timers ----
    if (f.dashCd > 0) f.dashCd -= dt;
    if (f.invuln > 0) f.invuln -= dt;
    if (f.stun > 0) f.stun -= dt;
    if (f.parryCd > 0) f.parryCd -= dt;
    if (f.feintCd > 0) f.feintCd -= dt;
    if (f.stepCd > 0) f.stepCd -= dt;
    if (f.boostT > 0) f.boostT -= dt;
    if (f.whiffT > 0) f.whiffT -= dt;
    if (f.comboT > 0) { f.comboT -= dt; if (f.comboT <= 0) f.combo = 0; }
    if (f.buf) { f.buf.ttl -= dt; if (f.buf.ttl <= 0) f.buf = null; }
    if (f.bufStep) { f.bufStep.ttl -= dt; if (f.bufStep.ttl <= 0) f.bufStep = null; }

    // ---- action clock ----
    if (f.act) {
      f.act.t += dt;
      const A = ACTIONS[f.act.id];
      const total = f.act.w + A.active + (A.follow ? A.follow.at : 0) + A.recover;
      if (f.act.t >= total) {
        if (!f.act.landed) { f.whiffT = Math.max(f.whiffT, 0.35); }
        f.act = null; f.chain = 0; f.lastActId = null;
      }
    }
    // ---- feint clock ----
    if (f.feint) {
      f.feint.t += dt;
      if (f.feint.t >= FEINT.dur) {
        if (f.feintToAtk) { st.feintToAttack++; f.feintToAtk = false; }
        f.feint = null;
      }
    }
    // ---- step clock ----
    if (f.step) {
      const S = STEPS[f.step.id];
      const prevT = f.step.t;
      f.step.t += dt;
      const adv = S.dist * (stepEase(f.step.t / S.travel) - stepEase(prevT / S.travel));
      f.x += f.step.dx * adv; f.z += f.step.dz * adv;
      if (f.step.t >= S.travel + S.recover) f.step = null;
    }
    // ---- dash clock ----
    if (f.dash) {
      f.dash.t += dt;
      const u = f.dash.t / 0.24;
      const sp = 7.2 * (1 - 0.55 * clamp(u, 0, 1));
      f.x += f.dash.dx * sp * dt; f.z += f.dash.dz * sp * dt;
      if (f.dash.t >= 0.24) f.dash = null;
    }
    // knockback decay & displacement
    f.x += f.kx * dt; f.z += f.kz * dt;
    const kd = Math.exp(-7.5 * dt); f.kx *= kd; f.kz *= kd;

    // ---- stunned: cannot act ----
    if (f.stun > 0) {
      f.guard = false; f.guardLine = null; f.guarding = 0;
      f.mvx = f.mvz = 0;
      f.stamina = Math.min(100, f.stamina + 4 * dt);
      f._lastWantGuard = null;
      return;
    }

    // ---- guard (3 lines) ----
    const wantG = inp.guard || null;
    const canGuard = !f.act && !f.dash && !f.step && !f.feint && f.stamina > 2;
    if (!canGuard || !wantG) {
      if (f.guard) st.blocks += 0; // (kept for clarity: releasing guard is not an event)
      f.guard = false; f.guardLine = null; f.guardT = 0; f.guarding = 0;
    } else {
      const prevLine = f.guardLine;
      if (prevLine !== wantG) { f.guardLine = wantG; f.guardT = 0; }
      else if (inp.guardPress) f.guardT = 0;
      else f.guardT += dt;
      f.guard = true;
      f.stamina = Math.max(0, f.stamina - 2.4 * dt);
      f.guarding += dt; f.guardHeld += dt;
      if (f.stamina <= 0.5) {
        f.guard = false; f.guardLine = null; f.stun = 0.32;
        this.emit('guardBreak', { side: f.id });
      }
    }
    f._lastWantGuard = wantG;

    // ---- buffer inputs ----
    if (inp.attack) f.buf = { id: inp.attack, ttl: 0.32 };
    if (inp.step) f.bufStep = { id: inp.step, ttl: 0.30 };

    // ---- start feint ----
    if (inp.feint && !f.act && !f.step && !f.dash && !f.feint && f.stun <= 0 && f.feintCd <= 0 && f.stamina >= FEINT.cost) {
      st.feints++;
      f.stamina -= FEINT.cost; st.staminaUsed += FEINT.cost;
      f.feintCd = FEINT.cd;
      f.feint = { t: 0 };
      f.feintToAtk = false;
      f.chain = 0; // feints never count toward (and always break) an attack chain
      f.guard = false; f.guardLine = null; f.guardT = 0;
      this.passiveT = 0; this.passiveWarned = false;
      this.emit('feint', { side: f.id });
    }

    // ---- start / cancel into step ----
    if (f.bufStep) {
      const S = STEPS[f.bufStep.id];
      const busy = f.act || f.dash;
      const stepOK = !f.step || (f.step.t >= STEPS[f.step.id].travel * 0.62 && f.step.t <= STEPS[f.step.id].travel + 0.02);
      const feintOK = !f.feint || f.feint.t >= FEINT.cancelAt;
      if (S && !busy && stepOK && feintOK && f.stepCd <= 0 && f.stamina >= S.cost) {
        const fromFeint = !!f.feint;
        const chained = !!f.step;
        if (f.feint) { f.feint = null; f.feintToAtk = false; }
        // direction relative to facing the opponent
        const dx = opp.x - f.x, dz = opp.z - f.z;
        const dl = Math.hypot(dx, dz) || 1;
        const fx = dx / dl, fz = dz / dl;
        const rx = -fz, rz = fx; // athlete's right
        const a = (S.deg * Math.PI) / 180;
        let sx = fx * Math.cos(a) + rx * Math.sin(a);
        let sz = fz * Math.cos(a) + rz * Math.sin(a);
        const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
        f.stamina -= S.cost; st.staminaUsed += S.cost;
        f.stepCd = 0.12;
        f.step = { id: S.id, t: 0, dx: sx, dz: sz, chained, fromFeint };
        f.chain = 0; // steps never count toward (and always break) an attack chain
        f.guard = false; f.guardLine = null; f.guardT = 0;
        if (S.swap) { f.stance = -f.stance; f.boostT = 1.0; }
        st.steps++; st.stepIds[S.id] = (st.stepIds[S.id] || 0) + 1;
        f.bufStep = null;
        this.passiveT = 0; this.passiveWarned = false;
        this.emit('step', { side: f.id, step: S.id, chained, fromFeint });
      }
    }

    // ---- start / cancel into attack ----
    if (f.buf) {
      let mul = 1, chained = false, fromStep = false, fromFeint = false;
      let ok = false;
      const A = ACTIONS[f.buf.id];
      if (A && !f.dash) {
        if (f.act) {
          if (f.act.t >= actCancelAt(f)) { ok = true; chained = true; mul *= 0.84; }
        } else if (f.step) {
          const S = STEPS[f.step.id];
          if (f.step.t >= S.travel * 0.55) { ok = true; fromStep = true; mul *= 0.86; }
        } else if (f.feint) {
          if (f.feint.t >= FEINT.cancelAt) { ok = true; fromFeint = true; mul *= 0.85; }
        } else { ok = true; }
      }
      if (ok) {
        const extra = chained ? 2 : 0;
        const cost = A.cost + extra;
        if (f.stamina >= cost) {
          if (fromStep) { f.step = null; }
          if (fromFeint) { f.feint = null; if (!f.feintToAtk) { /* counted below */ } }
          if (f.boostT > 0) mul *= 0.82;
          f.stamina -= cost; st.staminaUsed += cost;
          if (chained) {
            f.chain = (f.chain || 1) + 1;
            st.chains++;
            if (f.chain > st.maxChain) st.maxChain = f.chain;
          } else { f.chain = 1; }
          f.act = {
            id: A.id, t: 0, w: A.windup * clamp(mul, 0.62, 1), resolved: 0, landed: false,
            chained, fromStep, fromFeint, boost: f.boostT > 0,
          };
          if (fromFeint) st.feintToAttack++;
          f.guard = false; f.guardLine = null; f.guardT = 0;
          f.attacks++; st.attacks++; f.rs.attacks++;
          f.lastAttackAt = this.elapsed; f.lastActId = A.id; f.buf = null;
          this.passiveT = 0; this.passiveWarned = false;
          this.emit('attack', { side: f.id, action: A.id, chained, fromStep, fromFeint, chain: f.chain });
        } else if (!f.buf.warned) {
          f.buf.warned = true;
          this.emit('tired', { side: f.id });
        }
      }
    }

    // ---- start dash ----
    if (inp.dash && !f.act && !f.dash && !f.step && !f.feint && !f.guard && f.dashCd <= 0 && f.stamina >= 16) {
      let dx = inp.dash.x, dz = inp.dash.z;
      const l = Math.hypot(dx, dz);
      if (l < 0.15) { dx = 1; dz = 0; } else { dx /= l; dz /= l; }
      f.dash = { t: 0, dx, dz };
      f.dashCd = 0.55;
      f.stamina -= 16; st.dashes++; st.staminaUsed += 16;
      this.emit('dash', { side: f.id });
    }

    // ---- movement ----
    let sp = 2.08;
    if (f.guard) sp = 0.85;
    if (f.act || f.step || f.dash) sp = 0;
    else if (f.feint) sp *= 0.45;
    let mvx = inp.mx, mvz = inp.mz;
    const ml = Math.hypot(mvx, mvz);
    if (ml > 1) { mvx /= ml; mvz /= ml; }
    f.mvx = mvx; f.mvz = mvz;
    f.x += mvx * sp * dt; f.z += mvz * sp * dt;

    // ---- stamina regen ----
    if (!f.act && !f.step && !f.dash) {
      const moving = ml > 0.05;
      f.stamina = Math.min(100, f.stamina + (f.guard ? 0 : moving ? 7.5 : 11.5) * dt);
    }
    f.bob += dt;
  }

  _resolve(a, d) {
    const act = a.act;
    if (!act) return;
    const A = ACTIONS[act.id];
    const need = A.follow ? 2 : 1;
    while (act.resolved < need) {
      const isFollow = act.resolved === 1;
      const hitT = act.resolved === 0 ? act.w + A.active * 0.6 : act.w + A.active + A.follow.at;
      if (act.t < hitT) break;
      act.resolved++;
      this._strike(a, d, A, isFollow);
    }
  }

  _strike(a, d, A, isFollow) {
    const st = this.stats[a.id];
    const dx = d.x - a.x, dz = d.z - a.z;
    const dist = Math.hypot(dx, dz);
    const range = isFollow ? A.range * 0.94 : A.range;
    const pts = isFollow ? A.follow.pts : A.pts;
    // AI attack accuracy (game-design parameter, see AI_LEVELS): the rookie
    // AI (LV.1) sometimes misjudges distance and swings out of range.
    const acc = a === this.red ? (AI_LEVELS[this.cfg.aiLevel]?.accuracy ?? 1) : 1;
    const offTarget = acc < 1 && Math.random() > acc;
    if (dist > range + 0.02 || offTarget) {
      if (!isFollow) {
        a.whiffT = 0.42; st.whiffs++;
        this.emit('whiff', { side: a.id, action: A.id });
      }
      return;
    }
    const l = dist || 1;
    const ux = dx / l, uz = dz / l;
    const act = a.act;

    // ---- evasion 1: dash i-frames ----
    if (d.dash && d.dash.t < 0.2) {
      if (act) act.t = Math.min(act.t + 0.04, act.w + A.active + A.recover);
      a.whiffT = 0.35;
      this.emit('evade', { side: a.id, by: d.id, action: A.id, kind: 'dash' });
      this._stat(d.id, 'evades');
      return;
    }
    // ---- evasion 2: step travel ----
    if (d.step && d.step.t < STEPS[d.step.id].travel) {
      const S = STEPS[d.step.id];
      const linear = A.id === 'front' || A.id === 'push' || A.id === 'punch';
      const evade = (S.kind === 'back' && linear) || (S.kind === 'diag' && !A.spin && (A.lane === 'high' || A.id === 'punch')) || (S.kind === 'switch' && A.lane === 'low');
      if (evade) {
        if (act) act.t = Math.min(act.t + 0.04, act.w + A.active + A.recover);
        a.whiffT = 0.35;
        this.emit('evade', { side: a.id, by: d.id, action: A.id, kind: 'step', step: S.id });
        this._stat(d.id, 'evades');
        return;
      }
    }

    // ---- guard ----
    const guarding = d.guard && !d.act && d.stun <= 0 && d.guardLine;
    if (guarding && d.guardLine === A.lane) {
      // precise block (parry): pressed within PARRY_WINDOW of the impact
      if (d.guardT <= PARRY_WINDOW && d.parryCd <= 0) {
        d.parryCd = 0.5;
        d.stamina = Math.min(100, d.stamina + 5);
        this.stats[d.id].parries++;
        d.rs.parries++;
        a.act = null; a.chain = 0; a.lastActId = null; a.buf = null; a.whiffT = 0.4;
        a.stun = Math.max(a.stun, 0.30);
        this.emit('parry', { side: d.id, by: a.id, action: A.id, lane: A.lane, pts });
        return;
      }
      const cost = 3 + pts * 1.2;
      if (A.guardBreak) {
        // 后旋踢 crushes a normal block (parry still works)
        d.stamina = Math.max(0, d.stamina - 20);
        this.stats[d.id].guardCrushed++;
        this.emit('guardCrush', { side: a.id, by: d.id, action: A.id });
      } else {
        d.stamina = Math.max(0, d.stamina - cost);
        d.kx += ux * A.knock * 4.0; d.kz += uz * A.knock * 4.0;
        this.stats[d.id].blocks++;
        d.rs.blocks++;
        if (act) { act.landed = true; }
        this.emit('block', { side: a.id, by: d.id, action: A.id, lane: A.lane, cost: Math.round(cost), follow: isFollow });
        if (d.stamina <= 0.5) {
          d.guard = false; d.guardLine = null; d.guardT = 0; d.stun = Math.max(d.stun, 0.34);
          this.emit('guardBreak', { side: d.id });
        }
        return;
      }
    } else if (guarding && d.guardLine !== A.lane) {
      this.stats[d.id].wrongBlocks++;
      this.emit('wrongBlock', { side: a.id, by: d.id, action: A.id, lane: A.lane, got: d.guardLine });
    }

    // ---- clean hit ----
    let tag = 'first';
    const dAct = d.act ? ACTIONS[d.act.id] : null;
    if (dAct) {
      if (d.act.t < d.act.w + dAct.active * 0.5) tag = 'intercept';
      else tag = 'counter';
    } else if (d.whiffT > 0 || d.parryCd > 0.28) tag = 'counter';
    else if (act && act.chained) tag = 'combo';

    a.rs.hits++; a.hits++; st.hits++;
    if (tag === 'counter') st.counters++; else if (tag === 'intercept') st.intercepts++; else st.firstStrikes++;
    a.combo++; a.comboT = HIT_COMBO_TIMEOUT;
    if (a.combo > a.maxCombo) a.maxCombo = a.combo;
    if (a.combo > st.maxCombo) st.maxCombo = a.combo;
    d.combo = 0; d.comboT = 0;
    d.rs.taken += pts;
    st.points += pts;
    st.cleanHits++;
    if (A.target === 'head') a.rs.headPts += pts;
    else if (A.id === 'punch') a.rs.punchPts += pts;
    else a.rs.trunkPts += pts;
    if (A.spin) a.rs.spinPts += pts;
    this._addPoints(a, pts, this.isGolden ? 'golden' : 'normal');

    // stun & knockback (first hit of a two-hit move is lighter so the follow-up can land)
    const soft = A.follow && !isFollow;
    const stunAmt = (soft ? 0.10 : A.stun) + (tag === 'counter' ? 0.04 : 0);
    const knockAmt = soft ? A.knock * 0.3 : A.knock;
    d.stun = Math.max(d.stun, stunAmt);
    d.guard = false; d.guardLine = null; d.guardT = 0;
    d.act = null; d.dash = null; d.step = null; d.feint = null; d.buf = null; d.bufStep = null; d.chain = 0; d.lastActId = null;
    d.kx = ux * knockAmt * 7.5; d.kz = uz * knockAmt * 7.5;
    a.kx = -ux * 0.5; a.kz = -uz * 0.5;
    if (act) act.landed = true;
    this.lastScorer = a.id;
    this.emit('score', {
      side: a.id, pts, action: A.id, target: A.target, spin: !!A.spin, roundScore: a.rs.score,
      combo: a.combo, golden: this.isGolden, tag, lane: A.lane, follow: isFollow,
      chain: a.chain, dist: r2(dist),
    });
  }

  _stat(id, key) { this.stats[id][key] = (this.stats[id][key] || 0) + 1; }

  _addPoints(f, pts, ctx) {
    f.rs.score += pts;
    if (ctx !== 'golden') f.total += pts;
  }

  _gamjeom(f, reason) {
    const opp = f === this.blue ? this.red : this.blue;
    f.gjTotal++; f.rs.gj++;
    // Art. 12.3.5.1: passive-type Gam-jeom in the last 10 s of a round -> +2 to opponent
    const last10 = this.time <= 10 && (this.phase === 'fight' || this.phase === 'golden');
    const harsh = last10 && (reason === 'out' || reason === 'passive' || reason === 'fall');
    const pts = harsh ? 2 : 1;
    opp.rs.gjPts = (opp.rs.gjPts || 0) + pts;
    opp.rs.score += pts;
    if (!this.isGolden) opp.total += pts;
    this.emit('gamjeom', { side: f.id, reason, pts, harsh, gj: f.gjTotal, roundGj: f.rs.gj, oppScore: opp.rs.score });
    if (this.phase === 'golden' && f.rs.gj >= 2) return;
    if (this.phase !== 'golden' && f.gjTotal >= 10) { this.pendingEnd = { winner: opp, method: 'PUN' }; }
  }

  _bounds(f) {
    const r = Math.hypot(f.x, f.z);
    f.nearEdge = r > 3.45;
    if (r > RING.outR) {
      this.emit('out', { side: f.id });
      this._gamjeom(f, 'out');
      const k = 2.9 / r; f.x *= k; f.z *= k;
      f.kx = f.kz = 0; f.dash = null; f.act = null; f.chain = 0; f.guard = false; f.guardLine = null; f.step = null; f.feint = null;
      f.stun = Math.max(f.stun, 0.55);
    }
  }

  _separate(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const d = Math.hypot(dx, dz);
    const minD = 0.62;
    if (d < minD && d > 1e-4) {
      const push = (minD - d) / 2;
      const nx = dx / d, nz = dz / d;
      a.x -= nx * push; a.z -= nz * push;
      b.x += nx * push; b.z += nz * push;
    }
  }

  _passivity(dt) {
    if (this.phase !== 'fight' && this.phase !== 'golden') return;
    this.passiveT += dt;
    if (this.passiveT > 7.5 && !this.passiveWarned) {
      this.passiveWarned = true;
      this.emit('passiveWarn', {});
    }
    if (this.passiveT > 12.5) {
      this.passiveT = 0; this.passiveWarned = false;
      for (const f of [this.blue, this.red]) {
        if (this.elapsed - f.lastAttackAt > 8) this._gamjeom(f, 'passive');
      }
    }
  }

  _roundWinner() {
    const b = this.blue.rs, r = this.red.rs;
    if (b.score !== r.score) return b.score > r.score ? this.blue : this.red;
    return this._superiority(this.blue, this.red);
  }

  // Art. 15.5 style criteria for a tied round (also used for golden superiority 4.1-4.5)
  _superiority(b, r) {
    const cb = [b.rs.spinPts, b.rs.headPts, b.rs.trunkPts, b.rs.punchPts, b.rs.hits, -b.rs.gj, b.rs.attacks];
    const cr = [r.rs.spinPts, r.rs.headPts, r.rs.trunkPts, r.rs.punchPts, r.rs.hits, -r.rs.gj, r.rs.attacks];
    for (let i = 0; i < cb.length; i++) if (cb[i] !== cr[i]) return cb[i] > cr[i] ? b : r;
    return null; // still tied -> corner judges (not modelled)
  }

  _checkEnd() {
    if (this.phase !== 'fight' && this.phase !== 'golden') return;
    if (this.pendingEnd) { this._endMatch(this.pendingEnd.winner, this.pendingEnd.method); return; }
    const B = this.blue, R = this.red;
    if (this.phase === 'golden') {
      if (B.rs.score >= 2) return this._endMatch(B, 'GDP');
      if (R.rs.score >= 2) return this._endMatch(R, 'GDP');
      if (B.rs.gj >= 2) return this._endMatch(R, 'GDP');
      if (R.rs.gj >= 2) return this._endMatch(B, 'GDP');
    } else if (!this.cfg.singleRound) {
      if (this.cfg.gapEnd && this.round === 3) {
        // Art. 16 Expl. #3: point gap is measured on the cumulative match score (PTF).
        const diff = B.total - R.total;
        if (Math.abs(diff) >= this.cfg.gapPts) return this._endMatch(diff > 0 ? B : R, 'PTG');
      }
    }
    if (this.time <= 0) { this.time = 0; this._timeUp(); }
  }

  _timeUp() {
    const B = this.blue, R = this.red;
    this.emit('timeUp', { round: this.round });
    // ---- single-round exam mode: higher score wins, tie -> superiority ----
    if (this.cfg.singleRound) {
      let w = B.rs.score !== R.rs.score ? (B.rs.score > R.rs.score ? B : R) : this._superiority(B, R);
      let method = B.rs.score !== R.rs.score ? 'PTF' : 'SUP';
      if (!w) { const sup = this._goldenSuperiority(); w = sup.winner; method = 'SUP'; }
      this.roundWinners.push(w ? w.id : null);
      if (w) w.roundWins++;
      this.roundLog.push({ round: this.round, golden: false, blue: B.rs.score, red: R.rs.score, winner: w ? w.id : null, blueGj: B.rs.gj, redGj: R.rs.gj });
      this.phase = 'roundEnd'; this.phaseT = 0;
      this.pendingEnd = { winner: w, method };
      this.emit('roundEnd', { round: this.round, winner: w ? w.id : null, method });
      return this._endMatch(w, method);
    }
    const w = this._roundWinner();
    this.roundWinners.push(w ? w.id : null);
    if (w) w.roundWins++;
    this.roundLog.push({ round: this.round, golden: this.isGolden, blue: B.rs.score, red: R.rs.score, winner: w ? w.id : null, blueGj: B.rs.gj, redGj: R.rs.gj });

    if (this.isGolden) {
      // Art. 15.4 superiority
      const sup = this._goldenSuperiority();
      return this._endMatch(sup.winner, sup.method);
    }
    if (this.round === 3) {
      if (B.total !== R.total) {
        const win = B.total > R.total ? B : R;
        this.phase = 'roundEnd'; this.phaseT = 0; this.emit('roundEnd', { round: 3, winner: win.id, method: 'PTF' });
        this.pendingEnd = { winner: win, method: 'PTF' };
        return;
      }
      // tie -> golden round (Art. 15)
      this.phase = 'roundEnd'; this.phaseT = 0; this.pendingGolden = true;
      this.emit('roundEnd', { round: 3, winner: null, tie: true });
      return;
    }
    if (this.round === 2 && this.cfg.gapEnd) {
      // Art. 16 Expl. #3: at the end of round 2 the cumulative score gap decides PTG.
      const diff = B.total - R.total;
      if (Math.abs(diff) >= this.cfg.gapPts) {
        const win = diff > 0 ? B : R;
        this.phase = 'roundEnd'; this.phaseT = 0;
        this.emit('roundEnd', { round: 2, winner: win.id, method: 'PTG' });
        this.pendingEnd = { winner: win, method: 'PTG' };
        return;
      }
    }
    this.phase = 'roundEnd'; this.phaseT = 0;
    this.emit('roundEnd', { round: this.round, winner: w ? w.id : null });
  }

  _goldenSuperiority() {
    const B = this.blue, R = this.red;
    // 15.4.1 punch point in golden round
    if (B.rs.punchPts !== R.rs.punchPts) return { winner: B.rs.punchPts > R.rs.punchPts ? B : R, method: 'SUP' };
    // 15.4.2 more PSS hits in golden round
    if (B.rs.hits !== R.rs.hits) return { winner: B.rs.hits > R.rs.hits ? B : R, method: 'SUP' };
    // 15.4.3 more rounds won in the first three
    if (B.roundWins !== R.roundWins) return { winner: B.roundWins > R.roundWins ? B : R, method: 'SUP' };
    // 15.4.4 fewer gam-jeom across all four rounds
    if (B.gjTotal !== R.gjTotal) return { winner: B.gjTotal < R.gjTotal ? B : R, method: 'SUP' };
    // 15.4.5 referees' superiority: use activity (attacks) then golden aggression
    if (B.rs.attacks !== R.rs.attacks) return { winner: B.rs.attacks > R.rs.attacks ? B : R, method: 'SUP' };
    if (B.total + B.rs.score !== R.total + R.rs.score) return { winner: (B.total + B.rs.score) > (R.total + R.rs.score) ? B : R, method: 'SUP' };
    return { winner: B, method: 'SUP' };
  }

  _afterRoundPause() {
    if (this.pendingEnd) { this._endMatch(this.pendingEnd.winner, this.pendingEnd.method); return; }
    // Art. 7 / 15.1: a 1-minute rest precedes the next round and also the golden round.
    this.phase = 'rest';
    this.restT = this.cfg.restTime;
    this.emit('rest', { t: this.restT, nextRound: this.pendingGolden ? 'golden' : this.round + 1 });
    if (this.restT <= 0) this._afterRest();
  }

  _endMatch(winnerF, method) {
    if (this.finished) return;
    this.finished = true;
    this.phase = 'matchEnd';
    const B = this.blue, R = this.red;
    const win = winnerF === R ? 'red' : 'blue';
    this.result = {
      winner: win, method, golden: this.isGolden,
      total: [B.total, R.total],
      goldenScore: this.isGolden ? [B.rs.score, R.rs.score] : null,
      rounds: this.roundLog.slice(), roundsWon: [B.roundWins, R.roundWins], gj: [B.gjTotal, R.gjTotal],
      stats: JSON.parse(JSON.stringify(this.stats)), maxCombo: [B.maxCombo, R.maxCombo],
      duration: this.wallTime, aiLevel: this.cfg.aiLevel, quick: this.quick,
      singleRound: this.cfg.singleRound, examMargin: this.cfg.examMargin,
      timeLeft: this.cfg.singleRound ? Math.max(0, this.time) : null,
      finalScore: this.cfg.singleRound ? [B.rs.score, R.rs.score] : null,
    };
    // B9: unified display score (same rules as the replay header)
    this.result.displayScore = scoreDisplay(this.result).arr;
    // finalise replay
    const rp = this.replay;
    rp.meta.winner = win; rp.meta.method = method;
    rp.meta.total = this.result.total;
    rp.meta.goldenScore = this.result.goldenScore;
    rp.meta.displayScore = this.result.displayScore;
    rp.meta.finalScore = this.result.finalScore;
    rp.meta.stats = JSON.parse(JSON.stringify(this.stats));
    rp.meta.rounds = this.roundLog.slice();
    rp.meta.duration = r2(this.elapsed);
    rp.meta.aiLevel = this.cfg.aiLevel;
    rp.meta.maxCombo = [B.maxCombo, R.maxCombo];
    rp.meta.golden = this.isGolden;
    this.emit('matchEnd', this.result);
  }

  // ---------------------------------------------------------------- AI -------
  _pickAttack(dist, L, f, punish) {
    const can = (id) => f.stamina >= ACTIONS[id].cost + 4;
    const opts = [];
    const add = (id, w) => { if (can(id)) opts.push([id, w]); };
    if (dist < 1.05) { add('punch', 0.55); add('front', 0.18); add('round', 0.25); add('high', 0.1 + L.head * 0.3); }
    if (dist >= 1.0 && dist < 1.36) { add('front', 0.3); add('round', 0.32); add('push', 0.2); add('high', 0.12 + L.head * 0.3); add('axe', 0.06 + L.head * 0.12); }
    if (dist >= 1.30 && dist < 1.60) {
      add('round', 0.26); add('high', 0.14 + L.head * 0.35); add('side', 0.14); add('hook', 0.1 * L.head + 0.05); add('axe', 0.08);
      add('back', L.spin * 0.5); add('narae', L.combos * 0.3); add('tornado', L.spin * 0.3); add('spin', L.spin * 0.3);
    }
    if (dist < 1.40) { add('narae', L.combos * 0.2); }
    if (!opts.length) return null;
    let tot = 0; for (const o of opts) tot += o[1];
    let r = Math.random() * tot;
    for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; }
    return opts[opts.length - 1][0];
  }

  _aiComboPick(dist, L, f, punish) {
    const st = f.stamina;
    // try a planned combo first
    if (Math.random() < L.combos && st > 32) {
      const cands = [];
      for (const rec of COMBO_RECIPES) {
        const ids = rec.ids;
        const first = ACTIONS[ids[0]];
        if (dist > first.range - 0.02) continue;
        let cost = 0; let ok = true;
        for (const id of ids) { cost += ACTIONS[id].cost + 2; if (st < cost + 4) { ok = false; break; } }
        if (!ok) continue;
        let minR = 99; for (const id of ids) minR = Math.min(minR, ACTIONS[id].range);
        if (dist > minR + 0.22) continue; // follow-ups need the opponent to stay roughly in range
        cands.push(ids);
      }
      if (cands.length) return rndPick(cands);
    }
    const one = this._pickAttack(dist, L, f, punish);
    return one ? [one] : null;
  }

  _aiInput(dt, f, opp) {
    const L = AI_LEVELS[this.cfg.aiLevel] || AI_LEVELS[3];
    const ai = this.ai;
    const inp = { mx: 0, mz: 0, guard: null, attack: null, step: null, dash: null, feint: false, guardPress: false };
    const dx = opp.x - f.x, dz = opp.z - f.z;
    const dist = Math.hypot(dx, dz) || 1e-3;
    const nx = dx / dist, nz = dz / dist;
    const sx = -nz, sz = nx;

    ai.cool -= dt; ai.planT -= dt; ai.evadeCd -= dt; ai.stepCd -= dt;

    // ---- combo continuation (hit-confirm buffer) ----
    if (ai.combo && ai.combo.length) {
      if (f.act && f.act.id === ai.lastActId) {
        if (f.act.t >= actCancelAt(f) - 0.02) {
          const nextId = ai.combo[0];
          const A = ACTIONS[nextId];
          if (dist <= A.range + 0.22 && f.stamina >= A.cost + 4) {
            inp.attack = nextId;
            ai.combo.shift();
            ai.lastActId = nextId;
            if (!ai.combo.length) ai.combo = null;
          } else { ai.combo = null; }
        }
      } else if (!f.act) {
        // the previous action was interrupted or ended
        ai.combo = null;
      }
    }

    // ---- feint follow-up ----
    if (ai.feintFollow) {
      if (this.elapsed >= ai.feintFollow.at) {
        const id = ai.feintFollow.id;
        ai.feintFollow = null;
        if (f.feint && f.feint.t >= FEINT.cancelAt - 0.02 && f.stamina >= ACTIONS[id].cost + 2 && dist <= ACTIONS[id].range + 0.15) {
          inp.attack = id; ai.lastActId = id;
        }
      }
    }

    // ---- react to a newly started opponent attack ----
    if (opp.act && opp.act !== ai.seenAct) {
      ai.seenAct = opp.act;
      const A = ACTIONS[opp.act.id];
      const willReach = dist < A.range + 0.45;
      let kind = 'none', line = null;
      if (willReach) {
        const r = Math.random();
        const gChance = L.guard * (opp.act.chained ? 0.72 : 1) * (opp.act.w < A.windup ? 0.85 : 1);
        if (A.spin && r < L.dash * 0.9 && ai.evadeCd <= 0) kind = 'evade';
        else if (r < gChance) {
          const parryShare = L.parry / Math.max(0.05, L.guard);
          kind = Math.random() < parryShare ? 'parry' : 'guard';
          if (kind === 'parry') line = A.lane;
          else {
            if (Math.random() < L.lineIQ) line = A.lane;
            else { const others = ['high', 'mid', 'low'].filter((x) => x !== A.lane); line = rndPick(others); }
          }
        }
      }
      const reactAt = kind === 'parry'
        ? this.elapsed + Math.max(0.02, opp.act.w + A.active * 0.6 - PARRY_WINDOW * 0.55 - 0.02)
        : this.elapsed + L.react * rand(0.85, 1.25);
      ai.pending = { at: reactAt, kind, line, dir: Math.random() < 0.5 ? 1 : -1, action: A.id, lane: A.lane };
    }
    if (ai.pending && this.elapsed >= ai.pending.at) {
      const p = ai.pending; ai.pending = null;
      if (p.kind === 'guard' || p.kind === 'parry') {
        const A = ACTIONS[p.action];
        ai.guardLine = p.line;
        const hold = p.kind === 'parry' ? 0.24 : Math.max(0.24, (opp.act ? (opp.act.w + A.active + 0.12 - opp.act.t) : 0.3));
        ai.guardUntil = Math.max(ai.guardUntil, this.elapsed + hold);
        if (p.kind === 'parry') ai.parryPress = true;
      } else if (p.kind === 'evade') {
        const rr0 = Math.hypot(f.x, f.z) || 1;
        if (L.steps > 0.45 && rr0 < 2.6) {
          inp.step = 'backstep';
        } else {
          let dxv = sx * p.dir - nx * 0.35, dzv = sz * p.dir - nz * 0.35;
          if (rr0 > 2.5 && (dxv * f.x + dzv * f.z) / rr0 > 0.12) { dxv = -sx * p.dir - nx * 0.35; dzv = -sz * p.dir - nz * 0.35; }
          inp.dash = { x: dxv, z: dzv };
        }
        ai.evadeCd = 1.4;
        ai.guardUntil = 0;
      }
    }
    if (ai.guardUntil > this.elapsed) {
      inp.guard = ai.guardLine || 'mid';
      if (ai.parryPress) { inp.guardPress = true; ai.parryPress = false; }
    } else {
      ai.guardLine = null;
      ai.parryPress = false;
    }

    // ---- react to opponent feint (bite) ----
    if (opp.feint && opp.feint !== ai.seenFeint) {
      ai.seenFeint = opp.feint;
      const bite = clamp(0.42 - L.feint, 0.06, 0.42);
      if (Math.random() < bite && !f.act && f.stun <= 0 && f.stamina > 16) {
        const r = Math.random();
        if (r < 0.42) {
          ai.guardLine = rndPick(['high', 'mid', 'low']);
          ai.guardUntil = Math.max(ai.guardUntil, this.elapsed + 0.32);
        } else if (r < 0.72 && L.steps > 0.25) {
          inp.step = 'backslide';
        } else {
          const id = this._pickAttack(dist, L, f, false);
          if (id) { inp.attack = id; ai.lastActId = id; }
        }
        this.emit('aiBite', { side: f.id });
      }
    }

    // ---- punish / counter while the opponent is recovering or stunned ----
    const oppA = opp.act ? ACTIONS[opp.act.id] : null;
    const oppRecovering = opp.act && opp.act.t > opp.act.w + oppA.active - 0.02;
    const oppStunned = opp.stun > 0.05;
    const canAct = !f.act && !f.dash && !f.step && !f.feint && f.stun <= 0 && ai.cool <= 0 && f.stamina > 22 && !inp.guard && !inp.attack;
    if (canAct && (oppRecovering || oppStunned) && dist < 1.66) {
      const ids = this._aiComboPick(dist, L, f, true);
      if (ids) {
        inp.attack = ids[0];
        ai.combo = ids.length > 1 ? ids.slice(1) : null;
        ai.lastActId = ids[0];
        ai.cool = rand(L.cool[0], L.cool[1]) * 0.82;
        ai.guardUntil = 0;
      }
    }

    // ---- neutral game: plan movement / attacks / steps / feints ----
    if (!f.act && !f.dash && !f.step && !f.feint && f.stun <= 0 && !inp.attack && !inp.dash && !inp.step) {
      if (ai.cool <= 0 && !ai.pending) {
        ai.cool = rand(L.cool[0], L.cool[1]) * (1.25 - 0.45 * L.aggro);
        const r = Math.random();
        if (f.stamina < 26) { ai.plan = 'retreat'; ai.planT = 0.65; }
        else if (dist > 1.55) {
          if (Math.random() < L.steps * 0.6) {
            inp.step = dist > 2.15 ? (Math.random() < 0.45 ? 'frontstep' : 'frontslide') : 'frontslide';
            ai.plan = 'approach'; ai.planT = 0.28;
          } else { ai.plan = 'approach'; ai.planT = rand(0.3, 0.6); }
        } else if (r < L.aggro) {
          // occasionally feint right before an attack
          if (Math.random() < L.feint * 2.2 && f.stamina > 22) {
            inp.feint = true;
            const follow = this._pickAttack(dist, L, f, false);
            if (follow) ai.feintFollow = { at: this.elapsed + 0.13 + rand(0, 0.06), id: follow };
            ai.plan = 'hold'; ai.planT = 0.3;
          } else {
            const ids = this._aiComboPick(dist, L, f, false);
            if (ids) {
              inp.attack = ids[0];
              ai.combo = ids.length > 1 ? ids.slice(1) : null;
              ai.lastActId = ids[0];
              ai.guardUntil = 0; ai.plan = 'hold'; ai.planT = 0.25;
            }
          }
        } else if (r < L.aggro + 0.16 && Math.random() < L.steps * 0.55 && ai.stepCd <= 0) {
          const pick = Math.random();
          inp.step = pick < 0.34 ? 'switch' : pick < 0.68 ? (ai.sideDir > 0 ? 'diagbackR' : 'diagbackL') : 'backslide';
          ai.stepCd = 0.9;
        } else if (r < L.aggro + 0.36) { ai.plan = 'retreat'; ai.planT = rand(0.28, 0.52); }
        else { ai.plan = 'orbit'; ai.planT = rand(0.32, 0.56); ai.sideDir = Math.random() < 0.5 ? 1 : -1; }
      }
      let mvT = 0, mvS = 0;
      if (ai.plan === 'approach') { mvT = 1; mvS = 0.25 * ai.sideDir; }
      else if (ai.plan === 'retreat') { mvT = -1; mvS = 0.2 * ai.sideDir; }
      else if (ai.plan === 'orbit') { mvT = 0; mvS = ai.sideDir; }
      if (dist > 2.4 && ai.plan !== 'retreat') { mvT = Math.max(mvT, 0.85); }
      if (dist < 0.8 && ai.plan !== 'approach') { mvT = Math.min(mvT, -0.5); }
      const wantSpeed = L.speed * (inp.guard ? 0.55 : 1);
      inp.mx = (nx * mvT + sx * mvS) * wantSpeed;
      inp.mz = (nz * mvT + sz * mvS) * wantSpeed;
    }

    // ---- ring awareness: never walk out on your own ----
    const rr = Math.hypot(f.x, f.z);
    if (rr > 1e-3 && !f.dash && !inp.dash) {
      const ox = f.x / rr, oz = f.z / rr;
      // avoid a step that would carry the AI out of bounds
      if (inp.step) {
        const S = STEPS[inp.step];
        const a = (S.deg * Math.PI) / 180;
        const rxv = -nz, rzv = nx;
        const sdx = nx * Math.cos(a) + rxv * Math.sin(a), sdz = nz * Math.cos(a) + rzv * Math.sin(a);
        if ((f.x + sdx * S.dist) * ox + (f.z + sdz * S.dist) * oz > 3.85) inp.step = 'diagbackL';
      }
      let mx = inp.mx, mz = inp.mz;
      const outward = mx * ox + mz * oz;
      if (rr > 2.85 && outward > 0) { mx -= ox * outward; mz -= oz * outward; }
      if (rr > 3.05) {
        const w = Math.min(1, (rr - 3.05) / 0.4);
        mx = mx * (1 - w) - ox * w * 1.8; mz = mz * (1 - w) - oz * w * 1.8;
      }
      inp.mx = mx; inp.mz = mz;
    }
    return inp;
  }
}

// Labels for match-end methods
export const METHODS = {
  PTF: { zh: '最终得分胜', en: 'Win by Final Score' },
  PTG: { zh: '分差胜', en: 'Win by Point Gap' },
  PUN: { zh: '主裁直权负', en: 'Win by Referee Punitive Declaration' },
  GDP: { zh: '黄金局得分胜', en: 'Win by Golden Point' },
  SUP: { zh: '优势判定胜', en: 'Win by Superiority' },
  RSC: { zh: '主裁中止比赛', en: 'Referee Stops Contest' },
  WDR: { zh: '弃权胜', en: 'Win by Withdrawal' },
};

export const GJ_REASONS = {
  out: '越出边界线', passive: '消极（逃避/拖延）', fall: '倒地',
};

/**
 * B8: which penalty pips are lit for `gj` accumulated Gam-jeom.
 * 10 GJ = PUN (Art. 13.7), so the default scale is 10 pips per athlete.
 * Returns an array of booleans (length `max`); index i is lit when i < gj.
 * Same function for blue and red — the jumbotron just draws one array on
 * the left and the other on the right (mirrored).
 */
export function gjPips(gj, max = 10) {
  const lit = Math.max(0, Math.floor(Number(gj) || 0));
  const out = [];
  for (let i = 0; i < max; i++) out.push(i < lit);
  return out;
}

/**
 * B9: one source of truth for the score shown by the result card and the
 * replay header. Works with a match `result` object and with a replay `meta`
 * object (both carry singleRound / finalScore / golden / goldenScore / total).
 *   arr    – the score that decides/shows the match: exam single round →
 *            finalScore, golden round → goldenScore, otherwise three-round total
 *   kind   – 'exam' | 'golden' | 'total'
 *   label  – short label for the big score
 *   main   – labelled line for the result card
 *   detail – secondary line (三局总分 …) when a golden round was played
 */
export function scoreDisplay(res = {}) {
  const total = Array.isArray(res.total) ? res.total : [0, 0];
  if (res.singleRound && Array.isArray(res.finalScore)) {
    const fs = res.finalScore;
    return { arr: [fs[0], fs[1]], kind: 'exam', label: '单局', main: `单局 ${fs[0]} : ${fs[1]}`, detail: '' };
  }
  if (res.golden && Array.isArray(res.goldenScore)) {
    const gs = res.goldenScore;
    return { arr: [gs[0], gs[1]], kind: 'golden', label: '黄金局', main: `黄金局 ${gs[0]} : ${gs[1]}`, detail: `三局总分 ${total[0]} : ${total[1]}` };
  }
  return { arr: [total[0], total[1]], kind: 'total', label: '总分', main: `总分 ${total[0]} : ${total[1]}`, detail: '' };
}

// Replay frame decode helpers (shared by the replay UI)
export const REPLAY_GUARD = GUARD_BY_CODE;
export const REPLAY_DECODE = {
  guard(code) { return GUARD_BY_CODE[code] || null; },
  action(code) { return ACTION_ORDER[code - 1] || null; },
};
