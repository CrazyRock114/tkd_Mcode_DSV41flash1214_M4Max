// Sparring replay & review view (2D top-down map, timeline, distance curve,
// event timeline and a rule-based coach panel). Reads the v2 replay recorded
// by KyorugiMatch (sessionStorage, one most-recent match).
import {
  ACTIONS, ACTION_ORDER, STEPS, AI_LEVELS, METHODS, GJ_REASONS,
  COMBO_RECIPES, SETUP_RECIPES, LINE_ZH, REPLAY_DECODE, REPLAY_GUARD, distZone, RING, scoreDisplay,
} from '../game/kyorugi.js';
import { esc, fmtTime, clamp } from './dom.js';
import {
  trimReplayForStorage, byteLength, MAX_REPLAY_BYTES, deriveComboStats,
} from '../game/replay-events.js';

export const REPLAY_KEY = 'taekwondo-replay-v2';

// One match is stored as a single sessionStorage entry; trimReplayForStorage()
// guarantees the stored JSON is ≤ 300 KB (UTF-8) and never mutates `rp`.
export function saveReplay(rp, maxBytes = MAX_REPLAY_BYTES) {
  try {
    if (!rp || !rp.frames || !rp.frames.length) return false;
    const stored = trimReplayForStorage(rp, maxBytes);
    const json = JSON.stringify(stored);
    if (byteLength(json) > maxBytes) {
      console.warn('[replay save] replay exceeds storage budget after trim:', byteLength(json), maxBytes);
      return false;
    }
    sessionStorage.setItem(REPLAY_KEY, json);
    return true;
  } catch (err) {
    console.warn('[replay save]', err);
    return false;
  }
}

export function loadReplay() {
  try {
    const raw = sessionStorage.getItem(REPLAY_KEY);
    if (!raw) return null;
    const rp = JSON.parse(raw);
    if (!rp || rp.v !== 2 || !Array.isArray(rp.frames) || !rp.frames.length || !rp.meta) return null;
    return rp;
  } catch (err) {
    return null;
  }
}

// ---- frame columns (see KyorugiMatch._recordFrame) ----
const F_T = 0, F_BX = 1, F_BZ = 2, F_BYAW = 3, F_RX = 4, F_RZ = 5, F_RYAW = 6;
const F_BS = 7, F_RS = 8, F_BG = 9, F_RG = 10, F_BA = 11, F_RA = 12;
const F_BF = 13, F_RF = 14, F_BST = 15, F_RST = 16, F_BBOOST = 17, F_RBOOST = 18, F_DX = 19, F_DZ = 20;

const LANE_COLOR = { high: '#ffd166', mid: '#5ad1ff', low: '#7be495' };
const GUARD_SHORT = { high: '上段', mid: '中段', low: '下段' };
const TAG_ZH = { counter: '反击', intercept: '截击', first: '首发', combo: '连招' };
const C = { blue: '#6aa6ff', red: '#ff7f70', gold: '#e8b866' };

const pad2 = (n) => String(n).padStart(2, '0');
function fmtT(t) {
  const v = Math.max(0, t || 0);
  const m = Math.floor(v / 60), s = Math.floor(v % 60), d = Math.floor((v * 10) % 10);
  return `${pad2(m)}:${pad2(s)}.${d}`;
}
const actZh = (id) => (ACTIONS[id] ? ACTIONS[id].zh : id || '');
const stepZh = (id) => (STEPS[id] ? STEPS[id].zh : id || '');
const sideZh = (s) => (s === 'blue' ? '蓝方' : s === 'red' ? '红方' : '');
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

function zoneKey(d) {
  if (d < 0.85) return 'close';
  if (d < 1.12) return 'punch';
  if (d < 1.62) return 'kick';
  return 'far';
}
const zoneOf = (d) => ({ close: '贴身', punch: '拳距', kick: '腿距', far: '远距' }[zoneKey(d)]);

function frameAt(frames, t) {
  if (!frames.length) return null;
  let lo = 0, hi = frames.length - 1;
  if (t <= frames[0][F_T]) return frames[0];
  if (t >= frames[hi][F_T]) return frames[hi];
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid][F_T] <= t) lo = mid; else hi = mid;
  }
  return (t - frames[lo][F_T] <= frames[hi][F_T] - t) ? frames[lo] : frames[hi];
}
function lerpFrame(frames, t) {
  if (!frames.length) return null;
  let lo = 0, hi = frames.length - 1;
  if (t <= frames[0][F_T]) return frames[0];
  if (t >= frames[hi][F_T]) return frames[hi];
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid][F_T] <= t) lo = mid; else hi = mid;
  }
  const a = frames[lo], b = frames[hi];
  const span = b[F_T] - a[F_T];
  const k = span > 1e-4 ? clamp((t - a[F_T]) / span, 0, 1) : 0;
  const out = new Array(a.length);
  for (let i = 0; i < a.length; i++) {
    if (i === F_BG || i === F_RG || i === F_BA || i === F_RA || i === F_BF || i === F_RF || i === F_BBOOST || i === F_RBOOST || i === F_BS || i === F_RS) out[i] = a[i];
    else out[i] = a[i] + (b[i] - a[i]) * k;
  }
  return out;
}

// ------------------------------------------------------------ descriptions ---
function eventCat(e) {
  switch (e.type) {
    case 'score': return 'score';
    case 'block': case 'parry': case 'wrongBlock': case 'guardCrush': case 'guardBreak': case 'evade': return 'defense';
    case 'attack': case 'whiff': case 'dash': case 'tired': return 'offense';
    case 'step': case 'feint': case 'aiBite': return 'move';
    case 'gamjeom': case 'passiveWarn': case 'out': return 'penalty';
    case 'roundStart': case 'roundEnd': case 'timeUp': case 'rest': case 'roundIntro': return 'round';
    default: return 'other';
  }
}

function describeEvent(e) {
  const who = sideZh(e.side);
  const other = (s) => sideZh(s === 'blue' ? 'red' : 'blue');
  switch (e.type) {
    case 'attack': {
      const flags = [];
      if (e.chained) flags.push(`连段 ×${e.chain || 2}`);
      if (e.fromStep) flags.push('步法接招');
      if (e.fromFeint) flags.push('晃动接招');
      return [e.side === 'blue' ? `<b>${who}</b> 出招 ${esc(actZh(e.action))}${flags.length ? ` <em>${flags.join(' · ')}</em>` : ''}` : `<b>${who}</b> 出招 ${esc(actZh(e.action))}${flags.length ? ` <em>${flags.join(' · ')}</em>` : ''}`, ''];
    }
    case 'score': {
      const flags = [];
      if (e.tag && e.tag !== 'first') flags.push(TAG_ZH[e.tag] || e.tag);
      if (e.follow) flags.push('第二腿');
      if (e.golden) flags.push('黄金局');
      if (e.combo >= 2) flags.push(`连击 ×${e.combo}`);
      const target = e.target === 'head' ? '头部' : (e.action === 'punch' ? '躯干（拳）' : '躯干');
      return [`<b>${who}</b> ${esc(actZh(e.action))} 命中${target} <strong>+${e.pts}</strong>${flags.length ? ` <em>${flags.join(' · ')}</em>` : ''}`, e.side === 'blue' ? 'blue' : 'red'];
    }
    case 'block':
      return [`<b>${sideZh(e.by)}</b> 挡下 ${esc(actZh(e.action))}（${GUARD_SHORT[e.lane] || e.lane || ''}线，体力 −${e.cost ?? 0}）`, 'muted'];
    case 'parry':
      return [`<b>${who}</b> 精准格挡 ${esc(actZh(e.action))}！对手失衡 <em>parry</em>`, 'gold'];
    case 'wrongBlock':
      return [`<b>${sideZh(e.by)}</b> 错线格挡：应为 <em>${esc(GUARD_SHORT[e.lane] || e.lane || '')}</em>，出的是 ${esc(GUARD_SHORT[e.got] || e.got || '')}`, 'warn'];
    case 'guardCrush':
      return [`<b>${who}</b> ${esc(actZh(e.action))} 击破普通格挡！`, 'warn'];
    case 'guardBreak':
      return [`<b>${who}</b> 体力耗尽 · 防御崩溃`, 'warn'];
    case 'whiff':
      return [`<b>${who}</b> ${esc(actZh(e.action))} 落空`, 'muted'];
    case 'evade':
      return [`<b>${sideZh(e.by)}</b> ${e.kind === 'step' ? esc(stepZh(e.step)) : '冲刺'}闪开 ${who} ${esc(actZh(e.action))}`, e.by === 'blue' ? 'blue' : 'muted'];
    case 'step':
      return [`<b>${who}</b> ${esc(stepZh(e.step))}${e.chained ? ' <em>连步</em>' : ''}${e.fromFeint ? ' <em>晃动后</em>' : ''}`, 'muted'];
    case 'feint':
      return [`<b>${who}</b> 晃动`, 'muted'];
    case 'aiBite':
      return [`<b>${who}</b> 被晃动骗到`, 'gold'];
    case 'dash':
      return [`<b>${who}</b> 冲刺`, 'muted'];
    case 'tired':
      return [`<b>${who}</b> 体力不足，出招失败`, 'warn'];
    case 'gamjeom':
      return [`<b>${who}</b> Gam-jeom · ${esc(GJ_REASONS[e.reason] || e.reason || '')}（对手 +${e.pts ?? 1}）${e.harsh ? ' · 最后 10 秒加重' : ''}`, 'warn'];
    case 'passiveWarn':
      return ['裁判警告：消极比赛（7.5 秒未进攻）', 'warn'];
    case 'out':
      return [`<b>${who}</b> 越出边界线`, 'warn'];
    case 'timeUp':
      return [`时间到 · 第 ${e.round} 局`, 'info'];
    case 'roundStart':
      return [e.golden ? '黄金局开始' : `第 ${e.round} 局开始`, 'gold'];
    case 'roundEnd': {
      const w = e.winner ? (e.winner === 'blue' ? '蓝方' : '红方') : '';
      const m = e.method && METHODS[e.method] ? METHODS[e.method].zh : '';
      if (e.tie) return [`第 ${e.round} 局结束 · 平局进入黄金局`, 'gold'];
      return [`第 ${e.round} 局结束${w ? ` · ${w}${m ? ` ${m}` : ' 胜'}` : ''}`, 'info'];
    }
    case 'rest': return ['局间休息', 'info'];
    case 'roundIntro': return [e.golden ? '黄金局准备' : `第 ${e.round} 局准备`, 'info'];
    default: return ['', 'muted'];
  }
}

// ---------------------------------------------------------------- analysis ---
function analyze(rp) {
  const ev = rp.events || [];
  const frames = rp.frames || [];
  const meta = rp.meta || {};
  const st = (meta.stats && meta.stats.blue) || {};
  const stRed = (meta.stats && meta.stats.red) || {};

  // --- distance stats from frames ---
  let sumD = 0, nD = 0, minStam = 100, lowStamT = 0;
  const zoneN = { close: 0, punch: 0, kick: 0, far: 0 };
  for (const f of frames) {
    const d = Math.hypot(f[F_DX], f[F_DZ]);
    sumD += d; nD++; zoneN[zoneKey(d)]++;
    const s = f[F_BST];
    if (s < minStam) minStam = s;
    if (s < 20) lowStamT += 0.1;
  }
  const avgD = nD ? sumD / nD : 0;

  // --- event-derived stats ---
  const stepsB = [], stepKinds = {}, blueAttacks = [], scoreB = [], scoreR = [], blueScores = { events: [] };
  let parries = 0, blocks = 0, wrongBlocks = 0, guardCrushed = 0, guardBreakB = 0, evadesB = 0, evadesStepB = 0;
  let aiBites = 0, feintsB = 0, feintAtkB = 0, whiffsB = 0, tiredB = 0, outOfRange = [];
  let tagB = { counter: 0, intercept: 0, first: 0, combo: 0 }, tagR = { counter: 0, intercept: 0, first: 0, combo: 0 };
  let comboHits = {}; // recipe id -> times[]
  let recentStep = null, lastBlueAtk = null, recentFeint = null;
  const scoreBreak = { head: 0, trunk: 0, punch: 0, spin: 0, total: 0, headN: 0, trunkN: 0, punchN: 0 };

  const addHit = (rec, t) => {
    if (!comboHits[rec.id]) comboHits[rec.id] = { rec, times: [] };
    comboHits[rec.id].times.push(t);
  };

  for (const e of ev) {
    const ty = e.type, t = e.t || 0;
    if (ty === 'step' && e.side === 'blue') {
      stepsB.push(e.step);
      stepKinds[e.step] = (stepKinds[e.step] || 0) + 1;
      recentStep = { id: e.step, t };
    } else if (ty === 'feint' && e.side === 'blue') {
      feintsB++;
      recentFeint = { t };
    } else if (ty === 'aiBite' && e.side === 'red') {
      aiBites++;
    } else if (ty === 'whiff' && e.side === 'blue') {
      whiffsB++;
    } else if (ty === 'tired' && e.side === 'blue') {
      tiredB++;
    } else if (ty === 'step' && e.side === 'red') {
      // (AI steps are not counted for the player)
    } else if (ty === 'parry' && e.side === 'blue') parries++;
    else if (ty === 'block' && e.by === 'blue') blocks++;
    else if (ty === 'wrongBlock' && e.by === 'blue') wrongBlocks++;
    else if (ty === 'guardCrush' && e.by === 'blue') guardCrushed++;
    else if (ty === 'guardBreak' && e.side === 'blue') guardBreakB++;
    else if (ty === 'evade' && e.by === 'blue') { evadesB++; if (e.kind === 'step') evadesStepB++; }
    else if (ty === 'score') {
      if (e.side === 'blue') {
        scoreB.push(e);
        blueScores.events.push(e);
        tagB[e.tag || 'first'] = (tagB[e.tag || 'first'] || 0) + 1;
        scoreBreak.total += e.pts || 0;
        if (e.target === 'head') { scoreBreak.head += e.pts || 0; scoreBreak.headN++; }
        else if (e.action === 'punch') { scoreBreak.punch += e.pts || 0; scoreBreak.punchN++; }
        else { scoreBreak.trunk += e.pts || 0; scoreBreak.trunkN++; }
        if (e.spin) scoreBreak.spin += e.pts || 0;
      } else if (e.side === 'red') {
        scoreR.push(e);
        tagR[e.tag || 'first'] = (tagR[e.tag || 'first'] || 0) + 1;
      }
    } else if (ty === 'attack' && e.side === 'blue') {
      const A = ACTIONS[e.action];
      blueAttacks.push(e);
      if (e.fromFeint) feintAtkB++;
      // ---- combo recipe (chained pair) ----
      if (e.chained && lastBlueAtk) {
        const rec = COMBO_RECIPES.find((r) => r.ids.length === 2 && r.ids[0] === lastBlueAtk.id && r.ids[1] === e.action);
        if (rec) addHit(rec, t);
        // 3-part setup: step -> front -> round (s2)
        if (lastBlueAtk.fromStep && lastBlueAtk.id === 'front' && e.action === 'round') {
          const rec2 = SETUP_RECIPES.find((r) => r.id === 's2');
          if (rec2) addHit(rec2, t);
        }
        // 3-part setup: frontstep -> round -> high (s1), all chained
        if (lastBlueAtk.fromStepId === 'frontstep' && lastBlueAtk.id === 'round' && e.action === 'high') {
          const rec1 = SETUP_RECIPES.find((r) => r.id === 's1');
          if (rec1) addHit(rec1, t);
        }
      }
      // ---- setup recipes: step -> attack ----
      if (recentStep && t - recentStep.t <= 0.95) {
        for (const r of SETUP_RECIPES) {
          if (r.lead !== 'step' || r.id === 's1') continue;
          if (r.ids.length === 2 && r.ids[0] === recentStep.id && r.ids[1] === e.action) addHit(r, t);
          if (r.ids.length === 3 && r.ids[0] === recentStep.id && r.id !== 's2' && r.ids[1] === e.action) addHit(r, t);
          if (r.id === 's5' && recentStep.id === 'switch' && r.tail.includes(e.action)) addHit(r, t);
        }
      }
      // ---- feint -> attack ----
      if (e.fromFeint && recentFeint && t - recentFeint.t <= 0.6) {
        for (const r of SETUP_RECIPES) {
          if (r.lead === 'feint' && r.tail.includes(e.action)) addHit(r, t);
        }
      }
      // distance at attack start
      const fr = frameAt(frames, t);
      if (fr && A) {
        const d = Math.hypot(fr[F_DX], fr[F_DZ]);
        if (d > A.range + 0.02) outOfRange.push({ t, action: e.action, d });
      }
      lastBlueAtk = { id: e.action, fromStep: !!e.fromStep, fromStepId: e.fromStep && recentStep ? recentStep.id : null, t };
      if (e.fromStep) recentStep = null;
    }
  }

  // --- storage-trim compensation -------------------------------------------
  // When a replay was trimmed for storage (meta.droppedEvents), add the
  // removed events back to the event-derived counters so the review numbers
  // don't silently shrink. (trimReplayForStorage counts block/wrongBlock/
  // guardCrush/evade by e.by, everything else by e.side — same actor side the
  // loop above uses.)
  const dropped = (meta.droppedEvents && typeof meta.droppedEvents === 'object') ? meta.droppedEvents : {};
  const dropN = (ty, who) => (dropped[ty] && dropped[ty][who]) || 0;
  parries += dropN('parry', 'blue');
  blocks += dropN('block', 'blue');
  wrongBlocks += dropN('wrongBlock', 'blue');
  guardCrushed += dropN('guardCrush', 'blue');
  guardBreakB += dropN('guardBreak', 'blue');
  evadesB += dropN('evade', 'blue');
  aiBites += dropN('aiBite', 'red');
  feintsB += dropN('feint', 'blue');
  whiffsB += dropN('whiff', 'blue');
  tiredB += dropN('tired', 'blue');

  // de-duplicate recipe hits by time (avoid double counting a single attack from two rules)
  const recipes = [];
  for (const [id, v] of Object.entries(comboHits)) {
    const times = Array.from(new Set(v.times.map((x) => Math.round(x * 100) / 100))).sort((a, b) => a - b);
    recipes.push({ id, rec: v.rec, times });
  }
  recipes.sort((a, b) => (b.rec.lv || 0) - (a.rec.lv || 0) || a.rec.id.localeCompare(b.rec.id));

  const attacksN = st.attacks ?? blueAttacks.length;
  const hitsN = st.hits ?? scoreB.length;
  const acc = attacksN ? Math.round((hitsN / attacksN) * 100) : 0;
  const totalPts = scoreB.reduce((a, e) => a + (e.pts || 0), 0);
  const zonePct = {
    close: pct(zoneN.close, nD), punch: pct(zoneN.punch, nD), kick: pct(zoneN.kick, nD), far: pct(zoneN.far, nD),
  };
  const stepTotal = st.steps ?? stepsB.length;
  const stepKindsN = Object.keys(stepKinds).length;
  const feints = st.feints ?? feintsB;
  const feintToAtk = st.feintToAttack ?? feintAtkB;
  // C4: chain / hit-combo stats are derived strictly from replay events
  // (only attacks count; steps, feints, being scored on, parries, out and
  // expired cancel windows reset the chain). Only when storage trimming
  // actually dropped attack/score events do we fall back to the live-match
  // stats recorded in meta.stats / meta.maxCombo.
  const derived = deriveComboStats(ev, 'blue');
  const attacksDropped = dropN('attack', 'blue');
  const scoresDropped = dropN('score', 'blue') + dropN('score', 'red');
  const comboFromMeta = attacksDropped > 0 || scoresDropped > 0;
  const chains = comboFromMeta ? (st.chains ?? derived.chains) : derived.chains;
  const maxChain = comboFromMeta ? (st.maxChain ?? derived.maxChain) : derived.maxChain;
  const maxCombo = comboFromMeta
    ? Math.max((meta.maxCombo && meta.maxCombo[0]) || 0, st.maxCombo || 0, derived.maxCombo)
    : derived.maxCombo;
  const defenseN = parries + blocks + wrongBlocks + guardCrushed;
  const parryRate = pct(parries, defenseN);
  const chainHits = tagB.combo || 0;
  const farAttacks = outOfRange.length;

  return {
    frames, ev, meta, st, stRed, scoreB, scoreR, blueAttacks, recipes,
    dist: { avgD, zonePct, zoneN, nD, minStam, lowStamT },
    defense: { parries, blocks, wrongBlocks, guardCrushed, guardBreakB, evadesB, evadesStepB, defenseN, parryRate },
    moves: { stepTotal, stepKinds, stepKindsN, stepsB, feints, feintToAtk, aiBites, evadesB },
    timing: { tagB, tagR, whiffsB, tiredB, outOfRange, farAttacks },
    combo: { chains, maxChain, maxCombo, chainHits, recipes, derived: !comboFromMeta, violations: comboFromMeta ? [] : derived.violations },
    score: { totalPts, attacksN, hitsN, acc, break: scoreBreak },
  };
}

// Exported for tests (the report logic above must stay pure and DOM-free).
export function analyzeReplay(rp) {
  return analyze(rp);
}

function buildFindings(a) {
  const out = [];
  const add = (status, title, html) => out.push({ status, title, html });

  // 1 步法
  {
    const kinds = Object.entries(a.moves.stepKinds).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${stepZh(k)} ×${n}`);
    if (a.moves.stepTotal === 0) {
      add('warn', '步伐', '整场没有使用滑步/上步/撤步/斜步/跳换步。只用 WASD 移动速度只有 2.08 m/s，抢不到距离也无法用步法闪避。可先到 <b>考级训练 → 步伐</b> 熟悉 Q/E/R/F/C/Z/X/V/B。');
    } else if (a.moves.stepKindsN < 2) {
      add('warn', '步伐', `使用步法 <b>${a.moves.stepTotal}</b> 次，但只有 1 种（${kinds.join('、')}）。加入前滑步接近、后撤步拉开、跳换步变架，能让节奏更难被读。`);
    } else {
      add('ok', '步伐', `使用步法 <b>${a.moves.stepTotal}</b> 次 / ${a.moves.stepKindsN} 种：${kinds.join('、')}。步法/冲刺闪避成功 <b>${a.moves.evadesB}</b> 次${a.moves.evadesStepB ? `（其中步法闪避 ${a.moves.evadesStepB} 次）` : ''}。`);
    }
  }
  // 2 晃动
  {
    const rate = pct(a.moves.feintToAtk, a.moves.feints);
    if (a.moves.feints === 0) {
      add('warn', '晃动', '没有使用晃动（G）。晃动会让对手有概率提前格挡/后滑/出招，你再接腿法即可打时间差（AI 的「连招/晃动判断」越高越不容易被骗）。');
    } else if (a.moves.feintToAtk === 0) {
      add('warn', '晃动', `晃动 <b>${a.moves.feints}</b> 次，但一次都没有接上招。晃动 0.10 秒后就能按腿法取消（晃动 → 腿法伤害不降，起手更快）；骗到对手 <b>${a.moves.aiBites}</b> 次。`);
    } else {
      add(rate >= 40 ? 'ok' : 'info', '晃动', `晃动 <b>${a.moves.feints}</b> 次，其中 <b>${a.moves.feintToAtk}</b> 次接上腿法（${rate}%），骗到对手 <b>${a.moves.aiBites}</b> 次。`);
    }
  }
  // 3 连招
  {
    const recTxt = a.combo.recipes.length
      ? `打出组合：${a.combo.recipes.slice(0, 6).map((r) => `<button type="button" class="rp-link" data-seek="${r.times[0].toFixed(2)}">${esc(r.rec.name)}${r.times.length > 1 ? ` ×${r.times.length}` : ''}</button>`).join(' · ')}`
      : '没有检测到示例连招/步法接招组合。';
    if ((a.combo.maxChain || 0) <= 1) {
      add('warn', '连招衔接', `没有形成连段（最大连段 ${Math.max(0, a.combo.maxChain || 0)}）。命中或被挡后收招取消窗口为 25%，空击为 65%，在窗口内按下一招即可取消收招；例如 <b>直拳 → 横踢</b>、<b>前踢 → 高横踢</b>。${recTxt}`);
    } else {
      add('ok', '连招衔接', `形成连段 <b>${a.combo.chains}</b> 次，最长 <b>${a.combo.maxChain}</b> 连；其中连招命中 <b>${a.combo.chainHits}</b> 次，最高连击 ×${a.combo.maxCombo}。${recTxt}`);
    }
  }
  // 4 格挡
  {
    const d = a.defense;
    if (d.defenseN === 0) {
      add('warn', '三线格挡', '整场没有用上/中/下格挡（1/2/3）。上段线挡头、中段线挡躯干、下段线挡前踢/推踢；在命中前 0.16 秒内按下正确线路 = 精准格挡，能直接打断对手。');
    } else {
      const notes = [];
      if (d.wrongBlocks > 0) notes.push(`错线 ${d.wrongBlocks} 次（看对手起腿的线路出 1/2/3）`);
      if (d.guardCrushed > 0) notes.push(`被后旋踢破防 ${d.guardCrushed} 次（普通格挡挡不住，需要精准格挡或闪避）`);
      if (d.guardBreakB > 0) notes.push(`体力耗尽防御崩溃 ${d.guardBreakB} 次`);
      add(d.parries > 0 ? 'ok' : (d.wrongBlocks > 0 || d.guardCrushed > 0 ? 'warn' : 'info'), '三线格挡',
        `精准格挡 <b>${d.parries}</b> 次（占防守 ${d.parryRate}%）· 普通格挡 ${d.blocks} 次 · 错线 ${d.wrongBlocks} 次 · 被破防 ${d.guardCrushed} 次。${notes.length ? `注意：${notes.join('；')}。` : ''}`);
    }
  }
  // 5 时机
  {
    const t = a.timing;
    const counters = (t.tagB.counter || 0) + (t.tagB.intercept || 0);
    const hitTxt = `命中构成：首发 ${t.tagB.first || 0} · 反击 ${t.tagB.counter || 0} · 截击 ${t.tagB.intercept || 0} · 连招 ${t.tagB.combo || 0}`;
    if (counters === 0) {
      add('info', '时机把握', `${hitTxt}。没有反击/截击命中：在对手出招的起手或收招阶段命中会记为反击/截击并延长硬直 0.04 秒；也可用后撤步/斜步闪开第一脚后立刻反击。`);
    } else {
      add('ok', '时机把握', `${hitTxt}。被对手反击/截击 ${(t.tagR.counter || 0) + (t.tagR.intercept || 0)} 次；空击（出招落空）${a.timing.whiffsB} 次${t.tiredB ? `，体力不足导致出招失败 ${t.tiredB} 次` : ''}。`);
    }
  }
  // 6 距离
  {
    const d = a.dist;
    const oz = a.timing.outOfRange;
    if (oz.length > 0) {
      const sample = oz.slice(0, 4).map((o) => `<button type="button" class="rp-link" data-seek="${o.t.toFixed(2)}">${esc(actZh(o.action))}@${o.d.toFixed(2)}m</button>`).join(' · ');
      add(oz.length / Math.max(1, a.score.attacksN) >= 0.25 ? 'warn' : 'info', '距离控制',
        `平均交战距离 <b>${d.avgD.toFixed(2)} m</b>；时间占比：贴身 ${d.zonePct.close}% · 拳距 ${d.zonePct.punch}% · 腿距 ${d.zonePct.kick}% · 远距 ${d.zonePct.far}%。<b>${oz.length}</b> 次起招时距离已超出该招射程（${sample}）——按招前先看距离条，远距先用前滑步/前上步缩短。`);
    } else {
      add('ok', '距离控制', `平均交战距离 <b>${d.avgD.toFixed(2)} m</b>；时间占比：贴身 ${d.zonePct.close}% · 拳距 ${d.zonePct.punch}% · 腿距 ${d.zonePct.kick}% · 远距 ${d.zonePct.far}%。所有起招都在该招射程内。${d.zonePct.far > 35 ? '远距占比偏高，多用滑步/上步主动抢距离。' : ''}`);
    }
  }
  // 7 得分构成
  {
    const s = a.score.break;
    add('info', '得分构成', `共得 <b>${a.score.totalPts}</b> 分（${a.score.hitsN}/${a.score.attacksN} 招命中，命中率 ${a.score.acc}%）：躯干踢 ${s.trunk} 分（${s.trunkN} 次）· 头部 ${s.head} 分（${s.headN} 次）· 直拳 ${s.punch} 分（${s.punchN} 次）· 转身踢 ${s.spin} 分。`);
  }
  // 8 体力
  if (a.dist.minStam < 20 || a.timing.tiredB > 0) {
    add('warn', '体力管理', `最低体力 <b>${Math.round(a.dist.minStam)}</b>，低于 20 的累计时间约 ${a.dist.lowStamT.toFixed(1)} 秒，出现「体力不足」提示 ${a.timing.tiredB} 次。格挡、晃动、连段（连招每段额外 +2 体力）和冲刺都耗体力；体力低时先拉开距离回气。`);
  } else {
    add('ok', '体力管理', `最低体力 <b>${Math.round(a.dist.minStam)}</b>，没有出现体力不足提示。`);
  }
  return out;
}

// ------------------------------------------------------------------ mount ---
export function mountReplay(root, ctx) {
  const rp = loadReplay();
  const head = `
    <div class="rp-head">
      <div class="page-head rp-titlebar">
        <div>
          <div class="eyebrow"><i class="eyebrow-dot"></i>REPLAY · 복기 · 复盘分析</div>
          <h1 class="page-title">实战复盘</h1>
          <p class="page-sub">用俯视走位图、距离曲线与事件时间轴，回看步伐、晃动、连招时机、格挡与距离细节。</p>
        </div>
        <div class="rp-head-actions">
          <a class="btn btn-soft btn-sm" href="#/sparring" data-sfx="back">返回实战</a>
          <a class="btn btn-text btn-sm" href="#/home" data-sfx="back">道场大厅</a>
        </div>
      </div>
    </div>`;

  if (!rp) {
    root.innerHTML = `<section class="replay-page">${head}
      <div class="rp-empty glass-strong">
        <div class="eyebrow">NO REPLAY</div>
        <h3>还没有可复盘的比赛</h3>
        <p>完成一场实战（自由实战或实战考核）后，系统会自动把最近一场的 10Hz 位置/动作轨迹与事件时间轴保存到本次会话，结束后点「查看复盘」或回到这里即可分析。</p>
        <div class="rp-empty-actions">
          <a class="btn btn-primary" href="#/sparring" data-sfx="select">去打一场 <span class="arr">→</span></a>
          <a class="btn btn-soft" href="#/train" data-sfx="ui">回到考级训练</a>
        </div>
      </div>
    </section>`;
    return { unmount() {} };
  }

  const meta = rp.meta;
  const a = analyze(rp);
  const findings = buildFindings(a);
  const win = meta.winner === 'blue';
  const duration = Math.max(0.1, meta.duration ?? (rp.frames[rp.frames.length - 1][F_T] || 0.1));
  const isScoreMode = !!meta.singleRound;
  // B9: shared with the result card — golden round shows the golden score and
  // keeps the three-round total right next to it.
  const sd = scoreDisplay(meta);
  const scoreArr = sd.arr;
  const method = METHODS[meta.method] || { zh: meta.method || '', en: '' };
  const aiName = (AI_LEVELS[meta.aiLevel] && AI_LEVELS[meta.aiLevel].zh) || meta.aiName || 'AI';
  const dateStr = meta.date ? new Date(meta.date).toLocaleString('zh-CN', { hour12: false }) : '';

  // events -> list rows (skip noisy setup / rest / matchEnd)
  const SKIP_EV = new Set(['matchSetup', 'countdown', 'tick', 'rest', 'roundIntro', 'matchEnd', 'out']);
  const evRows = [];
  for (let i = 0; i < (rp.events || []).length; i++) {
    const e = rp.events[i];
    if (SKIP_EV.has(e.type)) continue;
    const cat = eventCat(e);
    const [html, tone] = describeEvent(e);
    evRows.push({ e, cat, html, tone, idx: i });
  }
  const EV_FILTERS = [
    ['all', '全部'], ['score', '得分'], ['defense', '格挡/闪避'], ['offense', '出招'], ['move', '步法/晃动'], ['penalty', '判罚'], ['round', '回合'],
  ];
  let evFilter = 'all';

  const roundChips = (meta.rounds || []).map((r) => `<span class="rp-rc">${r.golden ? '黄金局' : `第 ${r.round} 局`} <b>${r.blue}</b> : <b>${r.red}</b>${r.winner ? ` · ${sideZh(r.winner)}胜` : ''}</span>`).join('');

  const summaryStats = [
    ['得分', `${a.score.totalPts}`, `${a.score.hitsN}/${a.score.attacksN} 命中 · ${a.score.acc}%`],
    ['最大连击 / 连段', `${a.combo.maxCombo} / ${a.combo.maxChain || 0}`, `连段 ${a.combo.chains} 次`],
    ['步法', `${a.moves.stepTotal}`, `${a.moves.stepKindsN} 种 · 闪避 ${a.moves.evadesB}`],
    ['晃动', `${a.moves.feints}`, `接招 ${a.moves.feintToAtk} · 骗到 ${a.moves.aiBites}`],
    ['格挡', `${a.defense.parries + a.defense.blocks}`, `精准 ${a.defense.parries} · 错线 ${a.defense.wrongBlocks}`],
    ['空击 / 反击', `${a.timing.whiffsB} / ${(a.timing.tagB.counter || 0) + (a.timing.tagB.intercept || 0)}`, `被反击 ${(a.timing.tagR.counter || 0) + (a.timing.tagR.intercept || 0)}`],
  ];

  root.innerHTML = `<section class="replay-page">
    ${head}
    <div class="rp-summary glass-strong ${win ? 'win' : 'lose'}">
      <div class="rp-res">
        <span class="rp-badge">${win ? '蓝方胜' : '红方胜'}</span>
        <span class="rp-slabel">${esc(sd.label)}</span>
        <b class="rp-score">${scoreArr[0]} : ${scoreArr[1]}</b>
        <span class="rp-method">${esc(method.zh || meta.method || '')}${method.en ? ` · ${esc(meta.method)}` : ''}</span>
      </div>
      <div class="rp-meta">
        <span>对手：<b>${esc(aiName)}</b>（LV.${meta.aiLevel || '?'}）</span>
        <span>${isScoreMode ? `考核单局 ${fmtTime(meta.roundTime || 60)}${meta.examMargin ? ` · 净胜要求 ≥ ${meta.examMargin}` : ' · 取胜要求'}` : `${meta.quick ? '快速赛' : '标准赛'} ${fmtTime(meta.roundTime || (meta.quick ? 60 : 120))} × 3 局`}</span>
        <span>有效时长 ${fmtTime(duration)}</span>
        ${sd.detail ? `<span>${esc(sd.detail)}</span>` : ''}
        ${dateStr ? `<span>${esc(dateStr)}</span>` : ''}
        ${meta.trimmed ? `<span class="rp-trim">已压缩存储 ≤ 300 KB：帧 ${rp.frames.length}${meta.originalFrames != null ? ` / ${meta.originalFrames}` : ''} · 事件 ${(rp.events || []).length}${meta.originalEvents != null ? ` / ${meta.originalEvents}` : ''}${meta.droppedEvents && meta.droppedEvents.attack && meta.droppedEvents.attack.blue ? ' · 部分出招事件已丢弃，连段/连击回退为比赛内统计' : ''}</span>` : ''}
      </div>
      ${roundChips ? `<div class="rp-rounds">${roundChips}</div>` : ''}
      <div class="rp-sumstats">
        ${summaryStats.map(([k, v, s]) => `<div class="rp-ss"><span>${k}</span><b>${v}</b><small>${s}</small></div>`).join('')}
      </div>
    </div>

    <div class="rp-grid">
      <div class="rp-left">
        <div class="rp-stage glass-strong">
          <div class="rp-map-wrap"><canvas id="rp-map" aria-label="俯视走位图"></canvas></div>
          <div class="rp-legend">
            <span><i style="background:${C.blue}"></i>蓝方（你）</span>
            <span><i style="background:${C.red}"></i>红方（AI）</span>
            <span><i style="background:${LANE_COLOR.high}"></i>上段线</span>
            <span><i style="background:${LANE_COLOR.mid}"></i>中段线</span>
            <span><i style="background:${LANE_COLOR.low}"></i>下段线</span>
            <span class="rp-legend-note">俯视示意 · 非比例尺 · 圆圈 = 引擎判定边界 R≈4.0m</span>
          </div>
        </div>
        <div class="rp-controls glass-strong">
          <button type="button" class="rp-play" id="rp-play" aria-label="播放/暂停">▶</button>
          <div class="rp-time"><b id="rp-cur">00:00.0</b><span>/ ${fmtTime(duration)}</span></div>
          <input type="range" id="rp-seek" class="rp-seek" min="0" max="${duration.toFixed(2)}" step="0.02" value="0" aria-label="时间轴" />
          <div class="rp-speeds" role="group" aria-label="播放速度">
            ${[0.5, 1, 2].map((s) => `<button type="button" data-speed="${s}" class="${s === 1 ? 'on' : ''}">${s}×</button>`).join('')}
          </div>
        </div>
        <div class="rp-curve glass-strong">
          <div class="rp-curve-head">
            <span>交战距离曲线</span>
            <span class="rp-curve-zones">
              <i class="z-close">贴身 &lt;0.85m</i><i class="z-punch">拳距</i><i class="z-kick">腿距 &lt;1.62m</i><i class="z-far">远距</i>
            </span>
          </div>
          <canvas id="rp-dist" aria-label="距离曲线"></canvas>
          <p class="rp-curve-note">点击/拖动曲线可跳转时间；金点 = 蓝方得分时刻。距离为两位选手中心点间距。</p>
        </div>
      </div>

      <div class="rp-right">
        <div class="rp-panel rp-coach glass-strong">
          <div class="rp-panel-head"><h3>教练式复盘</h3><span>基于统计与事件自动生成 · 仅供参考</span></div>
          <div class="rp-findings">
            ${findings.map((f) => `<div class="rp-finding ${f.status}">
              <div class="rp-f-t"><i></i>${esc(f.title)}</div>
              <p>${f.html}</p>
            </div>`).join('')}
          </div>
          ${a.combo.recipes.length ? `
          <div class="rp-recipes">
            <div class="rp-sub">本场打出的组合 / 接招（点击跳到时刻）</div>
            ${a.combo.recipes.map((r) => `<div class="rp-recipe">
              <b>${esc(r.rec.name)}</b>
              <span>${r.times.map((t) => `<button type="button" class="rp-link" data-seek="${t.toFixed(2)}">${fmtT(t)}</button>`).join(' ')}</span>
            </div>`).join('')}
          </div>` : ''}
        </div>

        <div class="rp-panel rp-events glass-strong">
          <div class="rp-panel-head"><h3>事件时间轴</h3><span id="rp-ev-count">${evRows.length} 条</span></div>
          <div class="rp-filters" id="rp-filters">
            ${EV_FILTERS.map(([k, v]) => `<button type="button" data-evfilter="${k}" class="${k === 'all' ? 'on' : ''}">${v}</button>`).join('')}
          </div>
          <div class="rp-evlist" id="rp-evlist"></div>
        </div>
      </div>
    </div>
  </section>`;

  // ------------------------------------------------------------ state --------
  let curT = 0, playing = false, speed = 1, dirty = true;
  let curEvHighlight = -1;
  let draggingCurve = false;
  const els = {
    map: root.querySelector('#rp-map'),
    dist: root.querySelector('#rp-dist'),
    play: root.querySelector('#rp-play'),
    cur: root.querySelector('#rp-cur'),
    seek: root.querySelector('#rp-seek'),
    evlist: root.querySelector('#rp-evlist'),
    evCount: root.querySelector('#rp-ev-count'),
  };
  const mctx = els.map.getContext('2d');
  const dctx = els.dist.getContext('2d');
  let mapSize = { w: 0, h: 0, dpr: 1 }, distSize = { w: 0, h: 0, dpr: 1 };

  function fitCanvas(cv, ctx2, prev) {
    const r = cv.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (prev.w !== w || prev.h !== h || prev.dpr !== dpr) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      prev.w = w; prev.h = h; prev.dpr = dpr;
    }
    ctx2.setTransform(dpr, 0, 0, dpr, 0, 0);
    return prev;
  }

  // ------------------------------------------------------------ event list ---
  function renderEvList() {
    const rows = evRows.filter((r) => evFilter === 'all' || r.cat === evFilter);
    els.evlist.innerHTML = rows.map((r) => `<button type="button" class="rp-ev ${r.tone || ''}" data-ev="${r.idx}" data-evtime="${(r.e.t || 0).toFixed(2)}">
      <span class="rp-ev-t">${fmtT(r.e.t || 0)}</span>
      <span class="rp-ev-x">${r.html || esc(r.e.type)}</span>
    </button>`).join('') || '<div class="rp-ev-empty">该分类下没有事件。</div>';
    els.evCount.textContent = `${rows.length} 条`;
    curEvHighlight = -1;
  }
  function highlightEvents() {
    const items = els.evlist.querySelectorAll('.rp-ev');
    let bestI = -1, bestD = 0.35;
    for (const it of items) {
      const et = parseFloat(it.dataset.evtime || '0');
      const dd = Math.abs(et - curT);
      if (dd < bestD) { bestD = dd; bestI = it.dataset.ev; }
    }
    if (bestI === curEvHighlight) return;
    curEvHighlight = bestI;
    items.forEach((it) => it.classList.toggle('now', it.dataset.ev === bestI));
  }

  // ------------------------------------------------------------ drawing ------
  function drawMap(t) {
    fitCanvas(els.map, mctx, mapSize);
    const W = mapSize.w, H = mapSize.h;
    const g = mctx;
    g.clearRect(0, 0, W, H);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a1226'); bg.addColorStop(1, '#05070f');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2;
    const ppm = Math.max(10, Math.min((W - 30) / 12.4, (H - 26) / 11.8));
    const SX = (x) => cx + x * ppm, SZ = (z) => cy + z * ppm;

    // safety area + boundary
    g.save();
    g.beginPath(); g.arc(cx, cy, RING.safeR * ppm, 0, Math.PI * 2);
    g.fillStyle = 'rgba(120, 150, 220, 0.055)'; g.fill();
    g.setLineDash([4, 5]); g.lineWidth = 1; g.strokeStyle = 'rgba(160, 185, 235, 0.22)'; g.stroke();
    g.setLineDash([]);
    g.beginPath(); g.arc(cx, cy, RING.contestR * ppm, 0, Math.PI * 2);
    g.fillStyle = 'rgba(40, 92, 180, 0.16)'; g.fill();
    g.lineWidth = 2; g.strokeStyle = 'rgba(232, 184, 102, 0.55)'; g.stroke();
    // center cross + 1m rings
    g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1;
    for (const rr of [1, 2, 3]) { g.beginPath(); g.arc(cx, cy, rr * ppm, 0, Math.PI * 2); g.stroke(); }
    g.beginPath(); g.moveTo(cx - 12, cy); g.lineTo(cx + 12, cy); g.moveTo(cx, cy - 12); g.lineTo(cx, cy + 12); g.stroke();
    g.restore();

    // trail of blue (last 2.5 s)
    const frames = rp.frames;
    const trail = [];
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      if (f[F_T] < t - 2.5) break;
      if (f[F_T] > t) continue;
      trail.push(f);
    }
    if (trail.length > 1) {
      g.beginPath();
      let started = false, prevT = null;
      for (let i = trail.length - 1; i >= 0; i--) {
        const f = trail[i];
        if (prevT !== null && f[F_T] - prevT > 0.45) started = false; // round break
        const sx = SX(f[F_BX]), sy = SZ(f[F_BZ]);
        if (!started) { g.moveTo(sx, sy); started = true; } else g.lineTo(sx, sy);
        prevT = f[F_T];
      }
      g.strokeStyle = 'rgba(106, 166, 255, 0.36)'; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
    }

    const fr = lerpFrame(frames, t);
    if (fr) {
      drawFighter(g, SX, SZ, ppm, fr[F_BX], fr[F_BZ], fr[F_BYAW], REPLAY_GUARD[fr[F_BG]], REPLAY_DECODE.action(fr[F_BA]), !!fr[F_BF], !!fr[F_BBOOST], C.blue, '蓝');
      drawFighter(g, SX, SZ, ppm, fr[F_RX], fr[F_RZ], fr[F_RYAW], REPLAY_GUARD[fr[F_RG]], REPLAY_DECODE.action(fr[F_RA]), !!fr[F_RF], !!fr[F_RBOOST], C.red, '红');
      // distance line
      const bx = SX(fr[F_BX]), by = SZ(fr[F_BZ]), rx = SX(fr[F_RX]), ry = SZ(fr[F_RZ]);
      const d = Math.hypot(fr[F_DX], fr[F_DZ]);
      g.save();
      g.setLineDash([3, 4]); g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(rx, ry); g.stroke();
      g.setLineDash([]);
      const mx = (bx + rx) / 2, my = (by + ry) / 2;
      const zc = zoneKey(d);
      const col = zc === 'far' ? '#9aa4b8' : zc === 'close' ? '#ff9b6b' : zc === 'punch' ? '#ffd166' : '#7fd4ff';
      g.font = '700 11px "Avenir Next", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const lbl = `${d.toFixed(2)}m · ${zoneOf(d)}`;
      const tw = g.measureText(lbl).width + 10;
      g.fillStyle = 'rgba(5,8,16,0.78)'; g.fillRect(mx - tw / 2, my - 9, tw, 18);
      g.fillStyle = col; g.fillText(lbl, mx, my + 0.5);
      g.restore();
    }

    // recent event pings
    for (const e of rp.events || []) {
      const dt = t - (e.t || 0);
      if (dt < -0.02 || dt > 0.45) continue;
      if (e.type !== 'score' && e.type !== 'parry' && e.type !== 'gamjeom') continue;
      const who = e.type === 'score' ? e.side : (e.type === 'parry' ? e.side : e.side);
      if (!fr) continue;
      const px = SX(who === 'blue' ? fr[F_BX] : fr[F_RX]);
      const py = SZ(who === 'blue' ? fr[F_BZ] : fr[F_RZ]);
      const k = clamp(dt / 0.45, 0, 1);
      const rr = (10 + 26 * k) * (ppm / 38);
      g.beginPath(); g.arc(px, py, rr, 0, Math.PI * 2);
      g.lineWidth = 2.5; g.strokeStyle = e.type === 'gamjeom' ? `rgba(255,177,77,${1 - k})` : (who === 'blue' ? `rgba(106,166,255,${1 - k})` : `rgba(255,127,112,${1 - k})`);
      g.stroke();
    }
    // watermark
    g.font = '600 10px "PingFang SC", sans-serif'; g.textAlign = 'right'; g.textBaseline = 'bottom';
    g.fillStyle = 'rgba(255,255,255,0.28)';
    g.fillText('TOP VIEW · 俯视示意', W - 10, H - 8);
  }

  function drawFighter(g, SX, SZ, ppm, x, z, yaw, guard, act, feint, boost, color, label) {
    const px = SX(x), py = SZ(z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const R = Math.max(9, 0.24 * ppm);
    // attack reach sector
    if (act && ACTIONS[act]) {
      const A = ACTIONS[act];
      const col = LANE_COLOR[A.lane] || '#fff';
      g.save();
      g.beginPath();
      g.moveTo(px, py);
      g.arc(px, py, Math.max(A.range * ppm, R + 6), Math.atan2(fx, fz) - Math.PI / 2, Math.atan2(fx, fz) + Math.PI / 2);
      g.closePath();
      g.fillStyle = hexA(col, 0.10); g.fill();
      g.strokeStyle = hexA(col, 0.55); g.lineWidth = 1.5; g.stroke();
      g.restore();
    }
    // guard arc (front 110 deg)
    if (guard) {
      const col = LANE_COLOR[guard] || '#fff';
      g.save();
      g.lineCap = 'round';
      g.beginPath();
      g.arc(px, py, R + 7, Math.atan2(fx, fz) - 0.95, Math.atan2(fx, fz) + 0.95);
      g.strokeStyle = hexA(col, 0.95); g.lineWidth = 5; g.stroke();
      g.restore();
    }
    // boost ring
    if (boost) {
      g.beginPath(); g.arc(px, py, R + 6, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(232,184,102,0.75)'; g.lineWidth = 2; g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]);
    }
    // body
    g.beginPath(); g.arc(px, py, R, 0, Math.PI * 2);
    g.fillStyle = color; g.fill();
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.stroke();
    // facing wedge
    const ex = px + fx * (R + 9), ey = py + fz * (R + 9);
    g.beginPath(); g.moveTo(px + fx * R, py + fz * R); g.lineTo(ex, ey);
    g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.lineCap = 'round'; g.stroke();
    // label
    g.font = `800 ${Math.round(R * 0.95)}px "PingFang SC", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(6,9,16,0.92)'; g.fillText(label, px, py + 0.5);
    // feint dashed ring
    if (feint) {
      g.beginPath(); g.arc(px, py, R + 13, 0, Math.PI * 2);
      g.setLineDash([3, 4]); g.strokeStyle = 'rgba(232,184,102,0.9)'; g.lineWidth = 2; g.stroke(); g.setLineDash([]);
    }
  }

  function hexA(hex, al) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${al})`;
  }

  function drawCurve(t) {
    fitCanvas(els.dist, dctx, distSize);
    const W = distSize.w, H = distSize.h;
    const g = dctx;
    g.clearRect(0, 0, W, H);
    const L = 36, Rm = 10, T = 10, B = 18;
    const pw = Math.max(10, W - L - Rm), ph = Math.max(10, H - T - B);
    const yMax = 3.0;
    const X = (tt) => L + clamp(tt / duration, 0, 1) * pw;
    const Y = (dd) => T + (1 - clamp(dd / yMax, 0, 1)) * ph;
    const frames = rp.frames;
    // zone bands
    const bands = [
      [0, 0.85, 'rgba(255,155,107,0.13)'],
      [0.85, 1.12, 'rgba(255,209,102,0.12)'],
      [1.12, 1.62, 'rgba(127,212,255,0.12)'],
      [1.62, yMax, 'rgba(255,255,255,0.02)'],
    ];
    for (const [a0, a1, col] of bands) {
      g.fillStyle = col; g.fillRect(L, Y(a1), pw, Math.max(1, Y(a0) - Y(a1)));
    }
    // grid
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1;
    for (const m of [1, 2, 3]) {
      g.beginPath(); g.moveTo(L, Y(m)); g.lineTo(L + pw, Y(m)); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.42)'; g.font = '600 10px "Avenir Next", Arial, sans-serif';
      g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(`${m}m`, L - 5, Y(m));
    }
    g.fillStyle = 'rgba(255,255,255,0.42)'; g.textAlign = 'center'; g.textBaseline = 'top';
    for (let sec = 0; sec <= duration + 0.001; sec += (duration > 120 ? 30 : 15)) {
      const x = L + clamp(sec / duration, 0, 1) * pw;
      g.fillText(fmtTime(sec), x, H - B + 4);
      g.strokeStyle = 'rgba(255,255,255,0.07)';
      g.beginPath(); g.moveTo(x, T); g.lineTo(x, T + ph); g.stroke();
    }
    // distance line (decimate long fights)
    const step = Math.max(1, Math.ceil(frames.length / 1400));
    g.beginPath();
    let started = false, prevT = null;
    for (let i = 0; i < frames.length; i += step) {
      const f = frames[i];
      if (f[F_T] > t) break;
      if (prevT !== null && f[F_T] - prevT > 1.0) started = false;
      const x = X(f[F_T]), y = Y(Math.hypot(f[F_DX], f[F_DZ]));
      if (!started) { g.moveTo(x, y); started = true; } else g.lineTo(x, y);
      prevT = f[F_T];
    }
    const fNow = frameAt(frames, t);
    if (fNow && started) { g.lineTo(X(Math.min(t, fNow[F_T])), Y(Math.hypot(fNow[F_DX], fNow[F_DZ]))); }
    g.strokeStyle = 'rgba(214,226,245,0.85)'; g.lineWidth = 1.5; g.lineJoin = 'round'; g.stroke();
    // blue score dots
    for (const e of a.scoreB) {
      const f = frameAt(frames, e.t || 0);
      if (!f) continue;
      const x = X(e.t || 0), y = Y(Math.hypot(f[F_DX], f[F_DZ]));
      g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2);
      g.fillStyle = C.gold; g.fill();
    }
    // cursor
    const cx = X(t);
    g.strokeStyle = '#ffd98f'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(cx, T); g.lineTo(cx, T + ph); g.stroke();
    const fcur = frameAt(frames, t);
    if (fcur) {
      const d = Math.hypot(fcur[F_DX], fcur[F_DZ]);
      g.beginPath(); g.arc(cx, Y(d), 4, 0, Math.PI * 2);
      g.fillStyle = '#ffd98f'; g.fill();
    }
  }

  // ------------------------------------------------------------ controls -----
  function setPlayIcon() { if (els.play) { els.play.textContent = playing ? '❚❚' : '▶'; els.play.classList.toggle('playing', playing); } }
  function syncTimeUI() {
    if (els.cur) els.cur.textContent = fmtT(curT);
    if (els.seek && document.activeElement !== els.seek) els.seek.value = String(curT);
    else if (els.seek) els.seek.value = String(curT);
  }
  function seek(t, pause = true) {
    curT = clamp(t, 0, duration);
    if (pause) { playing = false; setPlayIcon(); }
    syncTimeUI(); highlightEvents();
    dirty = true;
  }
  function togglePlay() {
    if (curT >= duration - 0.02) curT = 0;
    playing = !playing;
    setPlayIcon(); dirty = true;
  }

  // ------------------------------------------------------------ listeners ----
  const onResize = () => { dirty = true; };
  const onRootClick = (e) => {
    if (e.target.closest('#rp-play')) { togglePlay(); return; }
    const sp = e.target.closest('[data-speed]');
    if (sp) {
      speed = parseFloat(sp.dataset.speed) || 1;
      root.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('on', b === sp));
      return;
    }
    const fl = e.target.closest('[data-evfilter]');
    if (fl) {
      evFilter = fl.dataset.evfilter;
      root.querySelectorAll('[data-evfilter]').forEach((b) => b.classList.toggle('on', b === fl));
      renderEvList();
      return;
    }
    const ev = e.target.closest('[data-ev]');
    if (ev) { seek(parseFloat(ev.dataset.evtime || '0') + 0.01); return; }
    const sk = e.target.closest('[data-seek]');
    if (sk) { seek(parseFloat(sk.dataset.seek || '0')); return; }
  };
  const onSeekInput = () => {
    if (!els.seek) return;
    curT = clamp(parseFloat(els.seek.value) || 0, 0, duration);
    playing = false; setPlayIcon();
    syncTimeUI(); highlightEvents(); dirty = true;
  };
  const curveSeekFromEvent = (e) => {
    const r = els.dist.getBoundingClientRect();
    const L = 36, Rm = 10;
    const pw = Math.max(10, r.width - L - Rm);
    const x = e.clientX - r.left;
    seek(clamp((x - L) / pw, 0, 1) * duration);
  };
  const onDistDown = (e) => { draggingCurve = true; try { els.dist.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } curveSeekFromEvent(e); };
  const onDistMove = (e) => { if (draggingCurve) curveSeekFromEvent(e); };
  const onDistUp = () => { draggingCurve = false; };
  const onKeyDown = (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (ctx.modalOpen && ctx.modalOpen()) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.code === 'ArrowLeft') { e.preventDefault(); seek(curT - 2); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); seek(curT + 2); }
    else if (e.code === 'Home') { e.preventDefault(); seek(0); }
    else if (e.code === 'End') { e.preventDefault(); seek(duration); }
  };

  root.addEventListener('click', onRootClick);
  if (els.seek) els.seek.addEventListener('input', onSeekInput);
  els.dist.addEventListener('pointerdown', onDistDown);
  els.dist.addEventListener('pointermove', onDistMove);
  els.dist.addEventListener('pointerup', onDistUp);
  els.dist.addEventListener('pointercancel', onDistUp);
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKeyDown);

  renderEvList();
  syncTimeUI();

  const unsub = ctx.onFrame((dt) => {
    if (playing) {
      curT = Math.min(duration, curT + dt * speed);
      if (curT >= duration) { playing = false; setPlayIcon(); }
      syncTimeUI(); highlightEvents();
      dirty = true;
    }
    if (dirty) {
      drawMap(curT);
      drawCurve(curT);
      dirty = false;
    }
  });
  // first paint
  requestAnimationFrame(() => { dirty = true; drawMap(curT); drawCurve(curT); dirty = false; });

  return {
    unmount() {
      unsub && unsub();
      root.removeEventListener('click', onRootClick);
      if (els.seek) els.seek.removeEventListener('input', onSeekInput);
      els.dist.removeEventListener('pointerdown', onDistDown);
      els.dist.removeEventListener('pointermove', onDistMove);
      els.dist.removeEventListener('pointerup', onDistUp);
      els.dist.removeEventListener('pointercancel', onDistUp);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}
