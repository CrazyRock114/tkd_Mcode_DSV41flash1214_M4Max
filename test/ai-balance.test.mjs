// Iteration B4: AI balance baseline — LV.1 vs an idle player ("空操作"), fixed
// seeds 1–10, aggregated assertions only (never per-match expectations).
//
// Acceptance criteria fixed by the review:
//   • Free match (20-point cumulative PTG): match duration >= 40 s, and round 1
//     must not end by PTG within the first 25 s.
//   • Exam single round (60 s, no PTG): idle player's opponent (red) average
//     score <= 15, max <= 20.
//   • AI hit rate (hits / attacks) < 65% in BOTH free match and exam single round.
//
// Engine rule note: PTG is only evaluated at the end of round 2 or during
// round 3 (WT 2026-06 Art. 16 Expl. #3), so round 1 can never end by PTG; the
// test additionally checks that round 1 lasts >= 25 s and that the earliest
// moment a 20-point gap exists ("才可能被 PTG") is >= 25 s.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KyorugiMatch, AI_LEVELS } from '../src/game/kyorugi.js';

const DT = 1 / 60;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const MAX_SIM = 60 * 12; // hard cap of 12 simulated minutes per match

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function runMatch(seed, opts) {
  Math.random = mulberry32(seed);
  const m = new KyorugiMatch(opts);
  let firstRoundEndAt = null;
  let firstGap20At = null;
  let r1done = false;
  for (let i = 0; i < MAX_SIM / DT && !m.finished; i++) {
    m.update(DT, {});
    if (!r1done && (m.phase === 'roundEnd' || m.phase === 'matchEnd')) {
      r1done = true;
      firstRoundEndAt = m.elapsed;
    }
    if (firstGap20At === null && (m.phase === 'roundEnd' || m.phase === 'matchEnd')) {
      if (m.red.total - m.blue.total >= m.cfg.gapPts) firstGap20At = m.elapsed;
    }
  }
  const st = m.stats.red;
  const res = m.result;
  const redScore = res ? (Array.isArray(res.finalScore) ? res.finalScore[1] : res.total[1]) : m.red.total;
  return {
    seed,
    finished: m.finished,
    method: res ? res.method : null,
    winner: res ? res.winner : null,
    duration: res ? res.duration : m.wallTime,
    endElapsed: m.elapsed,
    redScore,
    blueScore: res ? (Array.isArray(res.finalScore) ? res.finalScore[0] : res.total[0]) : m.blue.total,
    redAttacks: st.attacks,
    redHits: st.hits,
    firstRoundEndAt,
    firstGap20At,
  };
}

const sum = (rows, f) => rows.reduce((s, r) => s + f(r), 0);

// "简单脚本"对手不是本基线的断言对象；基线只锚定 LV.1 对空操作 + 参数存在性。
test('AI 平衡参数：LV.1 有 accuracy < 1；LV.2–5 保持 accuracy = 1（其余等级行为不变）', () => {
  assert.equal(AI_LEVELS[1].accuracy, 0.48);
  for (const lv of [2, 3, 4, 5]) assert.equal(AI_LEVELS[lv].accuracy, 1, `LV.${lv}`);
  // 其余 LV.1 参数与上一轮一致（本轮只新增/调整 accuracy）
  assert.equal(AI_LEVELS[1].aggro, 0.42);
  assert.equal(AI_LEVELS[1].guard, 0.22);
  assert.equal(AI_LEVELS[1].react, 0.40);
  assert.equal(AI_LEVELS[1].speed, 0.86);
});

test('AI 基线 · 自由赛 LV.1 对空操作（种子 1–10）：整场 ≥ 40 s、前 25 s 不得因 PTG 结束、命中率 < 65%', () => {
  const rows = SEEDS.map((s) => runMatch(s, { aiLevel: 1, quick: true, gapEnd: true, restTime: 60, name: '训练赛' }));
  assert.ok(rows.every((r) => r.finished), `存在未结束的比赛: ${rows.filter((r) => !r.finished).map((r) => r.seed)}`);

  // 整场时长（fight 时间；不含开场/休息）≥ 40 s
  const minDuration = Math.min(...rows.map((r) => r.duration));
  assert.ok(minDuration >= 40, `整场最短 ${minDuration.toFixed(2)} s < 40 s`);
  // 首局结束时间 ≥ 25 s，且 PTG 判定时已进行 ≥ 25 s
  const minRound1 = Math.min(...rows.map((r) => r.firstRoundEndAt ?? Infinity));
  assert.ok(minRound1 >= 25, `首局最早在第 ${minRound1.toFixed(2)} s 结束`);
  for (const r of rows) {
    if (r.method === 'PTG') assert.ok(r.endElapsed >= 25, `seed ${r.seed} PTG at ${r.endElapsed}`);
    assert.notEqual(r.method, 'PUN', `空操作玩家不应被判 PUN（seed ${r.seed}）`);
  }
  // 最早出现 20 分差的时刻 ≥ 25 s（“才可能被 PTG”的下界）
  const minGap20 = Math.min(...rows.map((r) => r.firstGap20At ?? Infinity));
  assert.ok(minGap20 >= 25, `最早达到 20 分差在 ${minGap20.toFixed(2)} s < 25 s`);

  // 命中率聚合（全部场次合计）
  const att = sum(rows, (r) => r.redAttacks);
  const hit = sum(rows, (r) => r.redHits);
  assert.ok(att > 0, 'AI 完全没有出手');
  assert.ok(hit / att < 0.65, `自由赛 AI 命中率 ${(hit / att * 100).toFixed(1)}% (${hit}/${att}) ≥ 65%`);
});

test('AI 基线 · 考核单局 LV.1 对空操作（种子 1–10）：60 s 红方平均 ≤ 15、最高 ≤ 20、命中率 < 65%', () => {
  const rows = SEEDS.map((s) => runMatch(s, { aiLevel: 1, quick: true, gapEnd: false, restTime: 0, singleRound: true, examMargin: 0, roundTime: 60, name: '考级实战考核' }));
  assert.ok(rows.every((r) => r.finished));
  assert.ok(rows.every((r) => r.method !== 'PTG'), '考核单局不应有 PTG');
  assert.ok(rows.every((r) => Math.abs(r.duration - 60) <= 0.2), '考核单局应打满 60 s');

  const scores = rows.map((r) => r.redScore);
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  const max = Math.max(...scores);
  assert.ok(avg <= 15, `红方得分平均 ${avg.toFixed(2)} > 15（${JSON.stringify(scores)}）`);
  assert.ok(max <= 20, `红方得分最高 ${max} > 20（${JSON.stringify(scores)}）`);

  const att = sum(rows, (r) => r.redAttacks);
  const hit = sum(rows, (r) => r.redHits);
  assert.ok(att > 0);
  assert.ok(hit / att < 0.65, `考核单局 AI 命中率 ${(hit / att * 100).toFixed(1)}% (${hit}/${att}) ≥ 65%`);
});
