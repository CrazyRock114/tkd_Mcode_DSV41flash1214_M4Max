// Iteration C4: replay semantics + storage guard + terminal HUD.
// - chains count ONLY attack events (steps / feints / being scored on /
//   parries / going out / expired cancel window reset the chain)
// - hit-combo (1.8 s window, resets when hit) is derived from events
// - one stored replay is guaranteed ≤ 300 KB (input never mutated)
// - once a match ends the HUD shows 终了 / 比赛结束 and no countdown.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  KyorugiMatch, ACTIONS, STEPS, METHODS, HIT_COMBO_TIMEOUT, actionTotal, CHAIN_MAX_GAP,
} from '../src/game/kyorugi.js';
import {
  MAX_REPLAY_BYTES, TIME_EPS, ALL_EVENT_TYPES, REPLAY_EVENT_TYPES, DROP_PRIORITY,
  byteLength, replayBytes, deriveComboStats, validateReplay, trimReplayForStorage,
} from '../src/game/replay-events.js';
import { HUD_END_LABEL, HUD_END_ROUND, hudMainView, isMatchEnded } from '../src/game/hud.js';

const ROOT = new URL('..', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

const atk = (t, extra = {}) => ({ t, type: 'attack', side: 'blue', action: 'round', chained: false, chain: 1, ...extra });
const score = (t, side, combo, extra = {}) => ({
  t, type: 'score', side, pts: 2, action: 'round', target: 'trunk', spin: false, combo, tag: 'first', ...extra,
});

// ---------------------------------------------------------------- derive ------

test('常量：命中连击窗口 1.8 s；连段上限 = 最长招式总时长；事件类型表一致', () => {
  assert.equal(HIT_COMBO_TIMEOUT, 1.8);
  assert.ok(Math.abs(actionTotal(ACTIONS.punch) - 0.33) < 1e-9);
  assert.ok(Math.abs(actionTotal(ACTIONS.round) - 0.58) < 1e-9);
  assert.equal(CHAIN_MAX_GAP, Math.max(...Object.values(ACTIONS).map(actionTotal)));
  assert.ok(CHAIN_MAX_GAP > actionTotal(ACTIONS.round) && CHAIN_MAX_GAP <= 1.2);
  assert.equal(TIME_EPS, 0.016);
  assert.equal(MAX_REPLAY_BYTES, 300 * 1024);
  assert.equal(MAX_REPLAY_BYTES, 307200);
  assert.equal(REPLAY_EVENT_TYPES.size, 22);
  for (const ty of REPLAY_EVENT_TYPES) assert.ok(ALL_EVENT_TYPES.has(ty), ty);
  for (const live of ['matchSetup', 'countdown', 'tick', 'matchEnd']) {
    assert.ok(ALL_EVENT_TYPES.has(live));
    assert.ok(!REPLAY_EVENT_TYPES.has(live), `${live} 不写入 replay.events`);
  }
  assert.equal(DROP_PRIORITY[0], 'tired');
  assert.equal(DROP_PRIORITY[DROP_PRIORITY.length - 1], 'attack');
});

test('连段只计攻击技：合法连段 3 连 → chains 2 / maxChain 3，无违规', () => {
  const ev = [
    atk(0),
    atk(0.3, { chained: true, chain: 2 }),
    atk(0.59, { chained: true, chain: 3 }), // 0.59 - 0.3 = 0.29 ≤ 0.58
  ];
  const d = deriveComboStats(ev, 'blue');
  assert.equal(d.chains, 2);
  assert.equal(d.maxChain, 3);
  assert.deepEqual(d.violations, []);
  assert.equal(d.maxCombo, 0);
});

test('步法 / 假动作 / 出界不计数且打断连段：后续 chained 攻击记违规且不计入连段', () => {
  for (const breaker of [
    { t: 0.2, type: 'step', side: 'blue', step: 'frontslide' },
    { t: 0.2, type: 'feint', side: 'blue' },
    { t: 0.2, type: 'out', side: 'blue' },
  ]) {
    const d = deriveComboStats([atk(0), breaker, atk(0.3, { chained: true, chain: 2 })], 'blue');
    assert.equal(d.chains, 0, breaker.type);
    assert.equal(d.maxChain, 1, breaker.type);
    assert.ok(d.violations.some((v) => v.rule === 'chain-after-reset'), `${breaker.type} 应报 chain-after-reset`);
  }
  // A step by the OPPONENT or a step after the chain does not affect blue's chain
  const d2 = deriveComboStats([
    atk(0), { t: 0.1, type: 'step', side: 'red', step: 'frontslide' },
    atk(0.2, { chained: true, chain: 2 }),
  ], 'blue');
  assert.equal(d2.chains, 1);
  assert.equal(d2.maxChain, 2);
  assert.deepEqual(d2.violations, []);
  // a step AFTER a completed chain does not erase the recorded chain
  const d3 = deriveComboStats([
    atk(0), atk(0.2, { chained: true, chain: 2 }),
    { t: 0.5, type: 'step', side: 'blue', step: 'backstep' },
    atk(0.7, { chained: false, chain: 1 }),
  ], 'blue');
  assert.equal(d3.chains, 1);
  assert.equal(d3.maxChain, 2);
  assert.deepEqual(d3.violations, []);
});

test('超时重置：间隔超过上一招总时长 + 容差 → chain-timeout，不计入连段；边界内仍有效', () => {
  const total = actionTotal(ACTIONS.round); // 0.58
  const late = deriveComboStats([atk(0), atk(Number((total + 0.05).toFixed(2)), { chained: true, chain: 2 })], 'blue');
  assert.equal(late.chains, 0);
  assert.equal(late.maxChain, 1);
  assert.ok(late.violations.some((v) => v.rule === 'chain-timeout'));
  const edge = deriveComboStats([atk(0), atk(Number((total + 0.01).toFixed(2)), { chained: true, chain: 2 })], 'blue');
  assert.equal(edge.chains, 1);
  assert.deepEqual(edge.violations, []);
  // expiry is relative to the PREVIOUS action, not a global 1.08 s maximum
  const longPrev = deriveComboStats([
    atk(0, { action: 'punch' }), // total 0.33
    atk(0.5, { action: 'round', chained: true, chain: 2 }),
  ], 'blue');
  assert.equal(longPrev.chains, 0);
  assert.ok(longPrev.violations.some((v) => v.rule === 'chain-timeout'));
});

test('受击 / 被精准格挡重置连段；连段计数与事件不一致时报 chain-count-mismatch', () => {
  const hitReset = deriveComboStats([
    atk(0), score(0.1, 'red', 1), atk(0.2, { chained: true, chain: 2 }),
  ], 'blue');
  assert.equal(hitReset.chains, 0);
  assert.ok(hitReset.violations.some((v) => v.rule === 'chain-after-reset'));

  const parryReset = deriveComboStats([
    atk(0), { t: 0.1, type: 'parry', side: 'red', by: 'blue' }, atk(0.2, { chained: true, chain: 2 }),
  ], 'blue');
  assert.equal(parryReset.chains, 0);
  assert.ok(parryReset.violations.some((v) => v.rule === 'chain-after-reset'));
  // parry of the opponent's attack (side blue, by red) must NOT reset blue's chain
  const parryMine = deriveComboStats([
    atk(0), { t: 0.1, type: 'parry', side: 'blue', by: 'red' }, atk(0.2, { chained: true, chain: 2 }),
  ], 'blue');
  assert.equal(parryMine.chains, 1);

  const badCount = deriveComboStats([atk(0), atk(0.2, { chained: true, chain: 5 })], 'blue');
  assert.equal(badCount.chains, 1);
  assert.ok(badCount.violations.some((v) => v.rule === 'chain-count-mismatch' && v.expected === 2 && v.got === 5));
  const badFirst = deriveComboStats([atk(0, { chain: 2 })], 'blue');
  assert.ok(badFirst.violations.some((v) => v.rule === 'chain-count-mismatch' && v.expected === 1 && v.got === 2));
  // other side's events never touch blue's counters
  const redOnly = deriveComboStats([atk(0, { side: 'red' }), atk(0.2, { side: 'red', chained: true, chain: 2 })], 'blue');
  assert.equal(redOnly.chains, 0);
  assert.equal(redOnly.maxChain, 0);
});

test('命中连击：1.8 s 内累计、超时重置、被击中重置；combo 不一致报 hit-combo-mismatch', () => {
  const ev = [
    score(10, 'blue', 1),
    score(11.1, 'blue', 2),
    score(12.2, 'blue', 3, { tag: 'combo' }),
    score(14.1, 'blue', 1), // 1.9 s after 12.2 → reset
    score(15, 'red', 1),
    score(15.4, 'blue', 1), // after being scored on → reset
  ];
  const d = deriveComboStats(ev, 'blue');
  assert.equal(d.maxCombo, 3);
  assert.equal(d.comboHits, 1);
  assert.deepEqual(d.violations, []);

  const mismatch = deriveComboStats([score(20, 'blue', 1), score(20.5, 'blue', 3)], 'blue');
  assert.equal(mismatch.maxCombo, 2);
  assert.ok(mismatch.violations.some((v) => v.rule === 'hit-combo-mismatch' && v.expected === 2 && v.got === 3));

  // 2-decimal rounding at the 1.8 s boundary: recorded reset (combo 1) is accepted, no violation
  const edgeReset = deriveComboStats([score(30, 'blue', 1), score(31.8, 'blue', 1)], 'blue');
  assert.equal(edgeReset.maxCombo, 1);
  assert.deepEqual(edgeReset.violations, []);
  // just outside the boundary band a forged combo 1 is still flagged
  const forged = deriveComboStats([score(40, 'blue', 1), score(41.5, 'blue', 1)], 'blue');
  assert.ok(forged.violations.some((v) => v.rule === 'hit-combo-mismatch' && v.expected === 2 && v.got === 1));
  // genuine continuation near the boundary still counts
  const edgeKeep = deriveComboStats([score(50, 'blue', 1), score(51.79, 'blue', 2)], 'blue');
  assert.equal(edgeKeep.maxCombo, 2);
  assert.deepEqual(edgeKeep.violations, []);
});

test('回合边界：roundStart 重置连段与命中连击；未知事件类型记违规', () => {
  const ev = [
    atk(0), score(0.1, 'blue', 1),
    { t: 0.2, type: 'roundEnd', round: 1, winner: 'blue' },
    { t: 0.3, type: 'rest', t2: 60 },
    { t: 0.4, type: 'roundIntro', round: 2, golden: false },
    { t: 0.5, type: 'roundStart', round: 2, golden: false },
    atk(0.6, { chained: true, chain: 2 }), // after roundStart → chain reset violation
    score(0.7, 'blue', 1), // combo reset → 1 matches
  ];
  const d = deriveComboStats(ev, 'blue');
  assert.equal(d.maxCombo, 1);
  assert.equal(d.chains, 0);
  assert.ok(d.violations.some((v) => v.rule === 'chain-after-reset'));
  assert.ok(!d.violations.some((v) => v.rule === 'hit-combo-mismatch'));
  const bad = deriveComboStats([{ t: 1, type: 'bogus' }], 'blue');
  assert.equal(bad.violations[0].rule, 'unknown-type');
});

// ------------------------------------------------------------- validation ----

const frameRow = (t) => [t, -1.25, 0, 1.57, 1.25, 0, -1.57, 0, 0, 0, 0, 0, 0, 0, 0, 100, 100, 0, 0, -2.5, 0];

function tinyEvents() {
  return [
    { t: 0, r: 1, g: 0, type: 'roundIntro', round: 1, golden: false, time: 120 },
    { t: 0.05, r: 1, g: 0, type: 'roundStart', round: 1, golden: false },
    { t: 0.2, r: 1, g: 0, type: 'step', side: 'blue', step: 'frontslide', chained: false, fromFeint: false },
    { t: 0.5, r: 1, g: 0, type: 'attack', side: 'blue', action: 'round', chained: false, fromStep: true, fromFeint: false, chain: 1 },
    { t: 0.62, r: 1, g: 0, type: 'attack', side: 'blue', action: 'high', chained: true, fromStep: false, fromFeint: false, chain: 2 },
    { t: 0.78, r: 1, g: 0, type: 'score', side: 'blue', pts: 3, action: 'high', target: 'head', spin: false, roundScore: 3, combo: 1, golden: false, tag: 'combo', lane: 'high', follow: false, chain: 2, dist: 1.2 },
  ];
}
function tinyReplay(events = tinyEvents()) {
  return {
    v: 2,
    frames: [frameRow(0), frameRow(0.1), frameRow(0.5), frameRow(0.78), frameRow(1.0)],
    events,
    meta: {
      stats: { blue: { chains: 1, maxChain: 2, maxCombo: 1, attacks: 2, hits: 1, steps: 1, feints: 0, feintToAttack: 0 } },
      maxCombo: [1, 0],
    },
  };
}

test('validateReplay：合法合成回放通过；缺字段/错帧/未知类型/非法步法/非布尔 chained 等都会被报出', () => {
  const good = tinyReplay();
  const v = validateReplay(good);
  assert.equal(v.ok, true);
  assert.deepEqual(v.issues, []);
  assert.equal(v.combos.blue.chains, 1);
  assert.equal(v.combos.blue.maxChain, 2);

  const issuesOf = (rp) => validateReplay(rp).issues.map((i) => i.rule);
  assert.ok(issuesOf(null).includes('not-object'));
  assert.ok(issuesOf({ ...good, v: 1 }).includes('version'));
  assert.ok(issuesOf({ ...good, meta: null }).includes('meta-missing'));
  assert.ok(issuesOf({ ...good, frames: [] }).includes('frames-missing'));
  assert.ok(issuesOf({ ...good, events: 'nope' }).includes('events-missing'));

  const badFrame = tinyReplay();
  badFrame.frames[1] = badFrame.frames[1].slice(0, 20);
  assert.ok(issuesOf(badFrame).includes('frame-shape'));
  const nanFrame = tinyReplay();
  nanFrame.frames[1][3] = NaN;
  assert.ok(issuesOf(nanFrame).includes('frame-nonfinite'));
  const rev = tinyReplay();
  rev.frames[2][0] = 0.05;
  assert.ok(issuesOf(rev).includes('frame-time-order'));

  const mk = (mut) => { const r = tinyReplay(); mut(r.events); return issuesOf(r); };
  assert.ok(mk((e) => { e[2].type = 'warp'; }).includes('event-type'));
  assert.ok(mk((e) => { e[2].step = 'moonwalk'; }).includes('step-id'));
  assert.ok(mk((e) => { e[3].chained = 'yes'; }).includes('attack-chained-bool'));
  assert.ok(mk((e) => { e[3].action = 'kickflip'; }).includes('attack-action'));
  assert.ok(mk((e) => { e[3].chain = 0; }).includes('attack-chain'));
  assert.ok(mk((e) => { e[3].side = 'green'; }).includes('attack-side'));
  assert.ok(mk((e) => { e[5].pts = 0; }).includes('score-pts'));
  assert.ok(mk((e) => { e[5].combo = 0; }).includes('score-combo'));
  assert.ok(mk((e) => { e[5].tag = 'lucky'; }).includes('score-tag'));
  assert.ok(mk((e) => { e[5].t = 0.1; }).includes('event-time-order'));
  assert.ok(mk((e) => { e[4].chain = 9; }).includes('chain-count-mismatch'));
  // fake chained attack right after a step is reported as a combo violation
  assert.ok(mk((e) => { const s = { t: 0.4, r: 1, g: 0, type: 'step', side: 'blue', step: 'backstep', chained: false, fromFeint: false }; e.splice(4, 0, s); e[5].chained = true; e[5].chain = 2; }).includes('chain-after-reset'));
});

// Real match simulation (deterministic seed) -------------------------------
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ACT_IDS = ['round', 'high', 'front', 'punch', 'tornado', 'narae', 'side', 'back', 'hook', 'spin', 'axe', 'push'];
function simMatch(seed, aiLevel, mode) {
  const realRandom = Math.random;
  Math.random = mulberry32(seed);
  try {
    const m = new KyorugiMatch({ aiLevel, quick: false, gapEnd: false, restTime: 60, name: 'test-probe' });
    const DT = 1 / 60;
    for (let i = 0; i < 60 * 1500 && !m.finished; i++) {
      const t = i * DT;
      const inp = { mx: 0, mz: 0 };
      if (mode === 'spam') {
        inp.guard = ['high', 'mid', 'low'][Math.floor(t / 0.7) % 3];
        if (i % 18 === 5) inp.attack = ACT_IDS[Math.floor(t) % ACT_IDS.length];
        if (i % 120 === 0) inp.step = 'frontslide';
        if (i % 200 === 77) inp.feint = true;
      } else if (mode === 'chainer') {
        if (i % 9 === 0) inp.attack = ['round', 'high', 'front'][Math.floor(i / 9) % 3];
        if (i % 75 === 0) inp.step = ['frontslide', 'backstep', 'switch'][Math.floor(i / 75) % 3];
        if (i % 150 === 33) inp.guard = ['high', 'mid', 'low'][Math.floor(i / 150) % 3];
      }
      m.update(DT, inp);
      if (m.phase === 'rest' || m.phase === 'roundEnd') m.skipBreak();
    }
    return m;
  } finally {
    Math.random = realRandom;
  }
}

let BIG = null; // shared 3-round match replay (~360 KB) for trim/save tests
function bigReplay() {
  if (!BIG) {
    const m = simMatch(7, 3, 'spam');
    assert.ok(m.finished, '模拟比赛应正常结束');
    BIG = m.replay;
  }
  return BIG;
}

test('真实 3 局模拟：validateReplay 通过，事件推导的连段/连击与比赛内统计完全一致', () => {
  for (const [seed, lv, mode] of [[7, 3, 'spam'], [99, 3, 'chainer'], [11, 4, 'chainer'], [5, 1, 'idle']]) {
    const m = simMatch(seed, lv, mode);
    const rp = m.replay;
    const v = validateReplay(rp);
    assert.equal(v.ok, true, `${seed}/${lv}/${mode} 应无校验问题: ${JSON.stringify(v.issues.slice(0, 3))}`);
    assert.deepEqual(v.issues, []);
    const st = rp.meta.stats.blue;
    const b = v.combos.blue;
    assert.equal(b.chains, st.chains, `${seed} chains`);
    assert.equal(b.maxChain, st.maxChain, `${seed} maxChain`);
    assert.equal(b.maxCombo, rp.meta.maxCombo[0], `${seed} maxCombo`);
    assert.equal(b.comboHits, rp.events.filter((e) => e.type === 'score' && e.side === 'blue' && e.tag === 'combo').length);
    // sanity: the replay really has 21-column frames and attack events
    assert.ok(rp.frames.length > 500);
    assert.ok(rp.frames.every((f) => f.length === 21));
  }
});

// --------------------------------------------------------------- trimming -----

test('trimReplayForStorage：已 ≤ 上限时原样返回；真实满场 > 300 KB 被压到 ≤ 300 KB 且不改动入参', () => {
  const small = tinyReplay();
  assert.equal(trimReplayForStorage(small), small, '未超限时返回同一引用');

  const rp = bigReplay();
  const beforeBytes = replayBytes(rp);
  const beforeFrames = rp.frames.length;
  const beforeEvents = rp.events.length;
  assert.ok(beforeBytes > MAX_REPLAY_BYTES, `样例回放应超过 300 KB（实际 ${beforeBytes}）`);
  assert.equal(rp.meta.trimmed, undefined);

  const out = trimReplayForStorage(rp);
  assert.notEqual(out, rp);
  const afterBytes = replayBytes(out);
  assert.ok(afterBytes <= MAX_REPLAY_BYTES, `压后应 ≤ 307200，实际 ${afterBytes}`);
  assert.equal(out.meta.trimmed, true);
  assert.equal(out.meta.originalBytes, beforeBytes);
  assert.equal(out.meta.originalFrames, beforeFrames);
  assert.equal(out.meta.originalEvents, beforeEvents);
  assert.equal(out.meta.trimmedFrames, out.frames.length);
  assert.equal(out.meta.trimmedEvents, out.events.length);
  assert.ok(out.frames.length < beforeFrames, '帧应被抽稀');
  assert.equal(out.frames[0], rp.frames[0]);
  assert.equal(out.frames[out.frames.length - 1], rp.frames[beforeFrames - 1]);
  // input untouched (no partial rewrite, meta intact, same bytes)
  assert.equal(rp.frames.length, beforeFrames);
  assert.equal(rp.events.length, beforeEvents);
  assert.equal(rp.meta.trimmed, undefined);
  assert.equal(rp.meta.droppedEvents, undefined);
  assert.equal(replayBytes(rp), beforeBytes);
  // trimmed replay still validates cleanly and derives the same chains
  const v = validateReplay(out);
  assert.equal(v.ok, true, JSON.stringify(v.issues.slice(0, 3)));
  assert.equal(v.combos.blue.chains, rp.meta.stats.blue.chains);
  assert.equal(v.combos.blue.maxChain, rp.meta.stats.blue.maxChain);
  assert.equal(v.combos.blue.maxCombo, rp.meta.maxCombo[0]);
});

function denseReplay() {
  // 240 frames (~18 KB) + ~300 low/medium value events: with a 12 KB budget the
  // trimmer must decimate frames AND drop events (tired first, then by DROP_PRIORITY).
  const events = [];
  const push = (t, e) => events.push({ t: Number(t.toFixed(2)), r: 1, g: 0, ...e });
  push(0, { type: 'roundIntro', round: 1, golden: false, time: 120 });
  push(0.04, { type: 'roundStart', round: 1, golden: false });
  let t = 0.1;
  const add = (n, gap, fn) => { for (let i = 0; i < n; i++) { t += gap; push(t, fn(i)); } };
  add(35, 0.02, (i) => ({ type: 'attack', side: i % 3 === 0 ? 'red' : 'blue', action: ACT_IDS[i % 5], chained: false, chain: 1 }));
  add(120, 0.01, () => ({ type: 'tired', side: 'blue' }));
  add(40, 0.01, () => ({ type: 'tired', side: 'red' }));
  add(12, 0.02, () => ({ type: 'whiff', side: 'blue', action: 'round' }));
  add(3, 0.02, () => ({ type: 'whiff', side: 'red', action: 'round' }));
  add(5, 0.02, () => ({ type: 'aiBite', side: 'red' }));
  add(4, 0.02, () => ({ type: 'feint', side: 'blue' }));
  add(2, 0.02, () => ({ type: 'feint', side: 'red' }));
  add(15, 0.01, () => ({ type: 'block', side: 'red', by: 'blue', action: 'round', lane: 'mid', cost: 5 }));
  add(10, 0.01, () => ({ type: 'block', side: 'blue', by: 'red', action: 'round', lane: 'mid', cost: 5 }));
  add(6, 0.01, () => ({ type: 'wrongBlock', side: 'red', by: 'blue', action: 'round', lane: 'high' }));
  add(3, 0.01, () => ({ type: 'wrongBlock', side: 'blue', by: 'red', action: 'round', lane: 'high' }));
  add(3, 0.01, () => ({ type: 'guardCrush', side: 'red', by: 'blue', action: 'spin' }));
  add(2, 0.01, () => ({ type: 'guardCrush', side: 'blue', by: 'red', action: 'spin' }));
  add(3, 0.02, () => ({ type: 'guardBreak', side: 'blue' }));
  add(2, 0.02, () => ({ type: 'guardBreak', side: 'red' }));
  add(4, 0.02, () => ({ type: 'evade', side: 'red', by: 'blue', action: 'round', kind: 'dash' }));
  add(2, 0.02, () => ({ type: 'evade', side: 'blue', by: 'red', action: 'round', kind: 'dash' }));
  add(3, 0.02, () => ({ type: 'parry', side: 'blue', by: 'red', action: 'round', lane: 'mid' }));
  add(2, 0.02, () => ({ type: 'parry', side: 'red', by: 'blue', action: 'round', lane: 'mid' }));
  add(12, 0.02, (i) => ({ type: 'step', side: i % 2 ? 'blue' : 'blue', step: STEPS.frontslide ? 'frontslide' : 'frontslide' }));
  add(6, 0.02, () => ({ type: 'step', side: 'red', step: 'backstep' }));
  add(6, 0.03, (i) => ({ type: 'score', side: 'blue', pts: 2, action: 'round', target: 'trunk', spin: false, combo: 1, tag: 'first' }));
  add(5, 0.03, () => ({ type: 'score', side: 'red', pts: 2, action: 'round', target: 'trunk', spin: false, combo: 1, tag: 'first' }));
  const frames = [];
  for (let i = 0; i < 240; i++) frames.push(frameRow(Number((i * 0.25).toFixed(2))));
  return { v: 2, frames, events, meta: { stats: { blue: { attacks: 27, hits: 6 } } } };
}

test('trimReplayForStorage：事件超限时按优先级丢事件并记录 droppedEvents，仍 ≤ 预算且入参不变', () => {
  const input = denseReplay();
  const budget = 12 * 1024;
  const beforeBytes = replayBytes(input);
  const beforeEvents = input.events.length;
  const beforeFrames = input.frames.length;
  assert.ok(beforeBytes > budget, `合成样例应超过预算（实际 ${beforeBytes}）`);

  const out = trimReplayForStorage(input, budget);
  const outBytes = replayBytes(out);
  assert.ok(outBytes <= budget, `压后 ${outBytes} 应 ≤ ${budget}`);
  assert.equal(out.meta.trimmed, true);
  assert.equal(out.meta.originalBytes, beforeBytes);
  assert.equal(out.meta.originalEvents, beforeEvents);
  assert.equal(out.meta.originalFrames, beforeFrames);
  assert.ok(out.meta.droppedEvents && Object.keys(out.meta.droppedEvents).length > 0, '应记录 droppedEvents');
  assert.equal(out.meta.droppedEvents.tired.blue, 120, 'tired 应最先被丢弃并完整计数');
  assert.equal(out.meta.droppedEvents.tired.red, 40);
  // conservation: every removed event is accounted for in droppedEvents
  const droppedTotal = Object.values(out.meta.droppedEvents)
    .reduce((n, c) => n + (c.blue || 0) + (c.red || 0) + (c.other || 0), 0);
  assert.equal(droppedTotal, beforeEvents - out.events.length, '丢弃计数应与事件差一致');
  assert.ok(out.events.length < beforeEvents);
  // output frames/events are drawn from the input, in order
  const frameSet = new Set(input.frames);
  for (const f of out.frames) assert.ok(frameSet.has(f), '帧必须是输入帧的子集');
  assert.equal(out.frames[0], input.frames[0]);
  assert.equal(out.frames[out.frames.length - 1], input.frames[beforeFrames - 1]);
  let cursor = 0;
  for (const e of out.events) {
    let found = -1;
    for (let i = cursor; i < input.events.length; i++) if (input.events[i] === e) { found = i; break; }
    assert.ok(found >= 0, '保留事件应按原顺序来自输入');
    cursor = found + 1;
  }
  // input untouched
  assert.equal(input.events.length, beforeEvents);
  assert.equal(input.frames.length, beforeFrames);
  assert.equal(input.meta.trimmed, undefined);
  assert.equal(input.meta.droppedEvents, undefined);
  assert.equal(replayBytes(input), beforeBytes);
});

// ------------------------------------------------- saveReplay / analyzeReplay --

const store = new Map();
globalThis.sessionStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
  clear: () => store.clear(),
};
const { saveReplay, loadReplay, analyzeReplay, REPLAY_KEY } = await import('../src/ui/replay.js');

test('saveReplay：单场存储 JSON 的 UTF-8 字节 ≤ 300 KB；空回放/配额异常返回 false；loadReplay 可读回', () => {
  store.clear();
  assert.equal(saveReplay(null), false);
  assert.equal(saveReplay({ frames: [] }), false);
  assert.equal(store.size, 0);

  assert.equal(saveReplay(tinyReplay()), true);
  const rawSmall = store.get(REPLAY_KEY);
  assert.ok(rawSmall && byteLength(rawSmall) <= MAX_REPLAY_BYTES);
  const back = loadReplay();
  assert.equal(back.v, 2);
  assert.equal(back.events.length, tinyReplay().events.length);

  store.clear();
  const rp = bigReplay();
  const before = replayBytes(rp);
  assert.ok(before > MAX_REPLAY_BYTES);
  assert.equal(saveReplay(rp), true);
  const raw = store.get(REPLAY_KEY);
  assert.ok(raw, '应写入 sessionStorage');
  assert.ok(byteLength(raw) <= MAX_REPLAY_BYTES, `存入字节 ${byteLength(raw)} 应 ≤ 307200`);
  const parsed = JSON.parse(raw);
  assert.equal(parsed.meta.trimmed, true);
  assert.ok(parsed.meta.originalBytes === before);
  assert.equal(replayBytes(rp), before, 'saveReplay 不得改动传入的 replay');

  // storage quota error → false, no throw
  const prevWarn = console.warn;
  console.warn = () => {};
  try {
    const original = globalThis.sessionStorage.setItem;
    globalThis.sessionStorage.setItem = () => { throw new Error('QuotaExceededError'); };
    try {
      assert.equal(saveReplay(tinyReplay()), false);
    } finally {
      globalThis.sessionStorage.setItem = original;
    }
  } finally {
    console.warn = prevWarn;
  }
});

test('analyzeReplay：连招/连击来自事件；droppedEvents 能补回防守/时机计数；攻击被丢时回退 meta 统计', () => {
  const base = tinyReplay();
  const a0 = analyzeReplay(base);
  assert.equal(a0.combo.chains, 1);
  assert.equal(a0.combo.maxChain, 2);
  assert.equal(a0.combo.maxCombo, 1);
  assert.equal(a0.combo.chainHits, 1);
  assert.equal(a0.combo.derived, true);
  assert.deepEqual(a0.combo.violations, []);
  assert.equal(a0.moves.stepTotal, 1);
  assert.equal(a0.defense.parries, 0);
  assert.equal(a0.timing.whiffsB, 0);

  // a replay whose attacks were trimmed away → fall back to meta.stats / meta.maxCombo
  const droppedAttacks = tinyReplay();
  droppedAttacks.meta.droppedEvents = { attack: { blue: 4, red: 0, other: 0 } };
  droppedAttacks.meta.stats.blue = { chains: 9, maxChain: 5, maxCombo: 4, attacks: 10, hits: 4, steps: 1, feints: 0 };
  droppedAttacks.meta.maxCombo = [4, 0];
  const aMeta = analyzeReplay(droppedAttacks);
  assert.equal(aMeta.combo.derived, false);
  assert.equal(aMeta.combo.chains, 9);
  assert.equal(aMeta.combo.maxChain, 5);
  assert.equal(aMeta.combo.maxCombo, 4);
  assert.deepEqual(aMeta.combo.violations, []);

  // dropped defense / timing events are added back (no attack/score drops)
  const dropped = tinyReplay();
  dropped.meta.stats.blue = { attacks: 2, hits: 1 }; // no feints/steps mirror → falls back to event counts
  dropped.meta.droppedEvents = {
    parry: { blue: 1, red: 2, other: 0 },
    block: { blue: 2, red: 1, other: 0 },
    wrongBlock: { blue: 1, red: 0, other: 0 },
    guardCrush: { blue: 1, red: 0, other: 0 },
    guardBreak: { blue: 1, red: 0, other: 0 },
    evade: { blue: 2, red: 0, other: 0 },
    aiBite: { blue: 0, red: 3, other: 0 },
    feint: { blue: 2, red: 0, other: 0 },
    whiff: { blue: 4, red: 0, other: 0 },
    tired: { blue: 5, red: 1, other: 0 },
  };
  const aComp = analyzeReplay(dropped);
  assert.equal(aComp.defense.parries, 1);
  assert.equal(aComp.defense.blocks, 2);
  assert.equal(aComp.defense.wrongBlocks, 1);
  assert.equal(aComp.defense.guardCrushed, 1);
  assert.equal(aComp.defense.guardBreakB, 1);
  assert.equal(aComp.defense.evadesB, 2);
  assert.equal(aComp.moves.aiBites, 3);
  assert.equal(aComp.moves.feints, 2);
  assert.equal(aComp.timing.whiffsB, 4);
  assert.equal(aComp.timing.tiredB, 5);
  assert.equal(aComp.combo.derived, true);
  assert.equal(aComp.combo.chains, 1);

  // real trimmed replay: same counter values as the untrimmed one
  const rp = bigReplay();
  const trimmed = trimReplayForStorage(rp);
  const aOrig = analyzeReplay(rp);
  const aTrim = analyzeReplay(trimmed);
  assert.equal(aTrim.combo.chains, rp.meta.stats.blue.chains);
  assert.equal(aTrim.combo.maxChain, rp.meta.stats.blue.maxChain);
  assert.equal(aTrim.combo.maxCombo, rp.meta.maxCombo[0]);
  assert.deepEqual(aTrim.defense, aOrig.defense);
  // frame decimation shifts the distance-at-attack lookup slightly, so compare
  // only the event-derived timing fields (outOfRange depends on frame sampling)
  for (const k of ['whiffsB', 'tiredB']) assert.equal(aTrim.timing[k], aOrig.timing[k], `timing.${k}`);
  assert.deepEqual(aTrim.timing.tagB, aOrig.timing.tagB);
  assert.deepEqual(aTrim.timing.tagR, aOrig.timing.tagR);
  assert.equal(aTrim.moves.feints, aOrig.moves.feints);
  assert.equal(aTrim.moves.aiBites, aOrig.moves.aiBites);

  // dense trimmed replay: counters survive even when events were dropped
  const dense = denseReplay();
  const denseOut = trimReplayForStorage(dense, 12 * 1024);
  const dOrig = analyzeReplay(dense);
  const dOut = analyzeReplay(denseOut);
  assert.ok(denseOut.meta.droppedEvents);
  for (const k of ['parries', 'blocks', 'wrongBlocks', 'guardCrushed', 'guardBreakB', 'evadesB']) {
    assert.equal(dOut.defense[k], dOrig.defense[k], `defense.${k}`);
  }
  for (const k of ['whiffsB', 'tiredB']) {
    assert.equal(dOut.timing[k], dOrig.timing[k], `timing.${k}`);
  }
  assert.equal(dOut.moves.feints, dOrig.moves.feints);
  assert.equal(dOut.moves.aiBites, dOrig.moves.aiBites);
});

// -------------------------------------------------------------------- HUD -----

test('hudMainView：进行中显示倒计时/局数；终局冻结为「终了 / 比赛结束」，无数字倒计时', () => {
  assert.equal(HUD_END_LABEL, '终了');
  assert.equal(HUD_END_ROUND, '比赛结束');
  assert.equal(isMatchEnded({ finished: true }), true);
  assert.equal(isMatchEnded({ phase: 'matchEnd' }), true);
  assert.equal(isMatchEnded({ phase: 'fight' }), false);
  assert.equal(isMatchEnded(null), false);
  assert.equal(hudMainView(null).ended, false);

  const running = hudMainView({ finished: false, phase: 'fight', time: 42.2, round: 2, isGolden: false, cfg: { singleRound: false } });
  assert.equal(running.ended, false);
  assert.equal(running.clock, '00:43');
  assert.equal(running.roundTxt, '第 2 局');
  assert.equal(running.subTxt, 'ROUND 2 / 3');
  assert.equal(running.low, false);
  assert.equal(running.golden, false);

  const low = hudMainView({ phase: 'fight', time: 9.2, round: 3, isGolden: false, cfg: { singleRound: false } });
  assert.equal(low.clock, '00:10');
  assert.equal(low.low, true);
  const intro = hudMainView({ phase: 'intro', time: 120, round: 1, isGolden: false, cfg: { singleRound: false } });
  assert.equal(intro.subTxt, 'ROUND 1 · 预备');

  const golden = hudMainView({ phase: 'golden', time: 33, round: 4, isGolden: true, cfg: { singleRound: false } });
  assert.equal(golden.roundTxt, '黄金局');
  assert.equal(golden.subTxt, 'GOLDEN ROUND · 1:00');
  assert.equal(golden.golden, true);

  const exam = hudMainView({ phase: 'fight', time: 50, round: 1, isGolden: false, cfg: { singleRound: true, examMargin: 4 } });
  assert.equal(exam.roundTxt, '考核赛');
  assert.equal(exam.subTxt, '单局 1:00 · 净胜 ≥ 4');
  const examZero = hudMainView({ phase: 'fight', time: 50, round: 1, isGolden: false, cfg: { singleRound: true, examMargin: 0 } });
  assert.equal(examZero.subTxt, '单局 1:00 · 取胜');

  const ended = hudMainView({
    finished: true, phase: 'matchEnd', time: 29, round: 2, isGolden: false,
    result: { winner: 'blue', method: 'PTF', golden: false }, cfg: { singleRound: false },
  });
  assert.equal(ended.ended, true);
  assert.equal(ended.clock, '终了');
  assert.equal(ended.clock, HUD_END_LABEL);
  assert.equal(ended.roundTxt, '比赛结束');
  assert.equal(ended.roundTxt, HUD_END_ROUND);
  assert.equal(ended.subTxt, `终了 · 蓝方胜 · ${METHODS.PTF.zh}`);
  assert.equal(ended.low, false);
  assert.equal(ended.golden, false);
  assert.ok(!/\d{1,2}:\d{2}/.test(ended.clock + ended.roundTxt + ended.subTxt), '终局不应再出现任何倒计时数字');

  const endedGolden = hudMainView({
    finished: true, phase: 'matchEnd', time: 0.4, round: 4, isGolden: true,
    result: { winner: 'red', method: 'GDP', golden: true }, cfg: { singleRound: false },
  });
  assert.equal(endedGolden.clock, '终了');
  assert.equal(endedGolden.subTxt, `终了 · 黄金局 · 红方胜 · ${METHODS.GDP.zh}`);
  assert.equal(endedGolden.golden, false, '终局不再标黄金局倒计时色');
  // minimal ended result must still be safe
  const endedBare = hudMainView({ phase: 'matchEnd', finished: true, result: null });
  assert.equal(endedBare.ended, true);
  assert.equal(endedBare.clock, '终了');
  assert.equal(endedBare.subTxt, '终了');
});

test('接线：实战 HUD 用 hudMainView 并隐藏终局连击提示；复盘用事件推导 + trim；回放页显示压缩说明', () => {
  const sparring = read('src/ui/sparring.js');
  assert.ok(sparring.includes("from '../game/hud.js'"));
  assert.ok(sparring.includes('const view = hudMainView(m)'));
  assert.ok(sparring.includes('!view.ended'), '终局不显示连击/连段提示');
  const replay = read('src/ui/replay.js');
  assert.ok(replay.includes("from '../game/replay-events.js'"));
  assert.ok(replay.includes('trimReplayForStorage(rp, maxBytes)'));
  assert.ok(replay.includes('byteLength(json) > maxBytes'));
  assert.ok(replay.includes('deriveComboStats(ev'));
  assert.ok(replay.includes('meta.droppedEvents'));
  assert.ok(replay.includes('export function analyzeReplay'));
  assert.ok(replay.includes('rp-trim'));
});
