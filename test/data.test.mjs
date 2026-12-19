// Data-integrity regression tests (seed: audit 2026-12-17 §五.2 / §六 迭代 3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_FORMS, FORM_BY_ID, FORMS, TECHS, countLanes } from '../src/data/poomsae.js';
import { KICK_CODES, handsFor } from '../src/engine/poses.js';
import { buildTimeline } from '../src/engine/poomsae-animator.js';
import { createRhythmSession } from '../src/game/poomsae.js';
import { RANKS, EXAM_PLANS, nextGoalOf } from '../src/data/ranks.js';

const finite = (n) => typeof n === 'number' && Number.isFinite(n);

test('18 套品势 · 413 动（与首页口径一致）', () => {
  assert.equal(ALL_FORMS.length, 18);
  assert.equal(FORMS.length, 8);
  assert.equal(ALL_FORMS.reduce((s, f) => s + f.counts.length, 0), 413);
  assert.equal(ALL_FORMS[0].id, 'basic');
  assert.equal(ALL_FORMS[0].counts.length, 10);
  assert.deepEqual(FORMS.map((f) => f.counts.length), [18, 18, 20, 20, 20, 19, 25, 24]);
});

// 声明动数（太极版式 "国技院标准 N 动" / Yudanja 的 moves 字段）必须等于实际步序长度。
// 这是评审口径「declared === steps.length」在本数据模型里的等价断言：不允许“声明 N 动、
// 实际只有 M 步”的节选被当作完整品势展示。
function declaredCount(f) {
  if (typeof f.moves === 'number') return f.moves;
  const m = /(\d+)\s*动/.exec(f.version || '');
  return m ? Number(m[1]) : null;
}

test('每套品势声明动数 === counts.length（declared === steps 等价断言）', () => {
  const rows = ALL_FORMS.map((f) => ({ id: f.id, declared: declaredCount(f), len: f.counts.length }));
  for (const r of rows) {
    if (r.declared !== null) assert.equal(r.declared, r.len, `${r.id}: 声明 ${r.declared} 动，实际 ${r.len}`);
  }
  // 8 套太极 + 9 套 Yudanja 都有声明动数；basic 是 10 动的非官方入门组合
  const covered = rows.filter((r) => r.declared !== null);
  assert.equal(covered.length, 17);
  assert.deepEqual(FORMS.map((f) => declaredCount(f)), [18, 18, 20, 20, 20, 19, 25, 24]);
  assert.deepEqual(FORMS.map((f) => f.counts.length), [18, 18, 20, 20, 20, 19, 25, 24]);
  assert.equal(declaredCount(ALL_FORMS[0]), null);
  assert.equal(ALL_FORMS[0].counts.length, 10);
  assert.equal(covered.reduce((s, r) => s + r.len, 0), 403); // 413 − basic 10
});

test('技术码覆盖：70 个全部在 TECHS；handsFor 无缺失且数值有限；每动 lane 非空', () => {
  assert.equal(Object.keys(TECHS).length, 70);
  const used = new Set();
  const missingTech = [];
  const missingHand = [];
  const badNum = [];
  const emptyLanes = [];
  for (const f of ALL_FORMS) {
    for (const ct of f.counts) {
      for (const [code] of ct.parts) {
        used.add(code);
        if (!TECHS[code]) missingTech.push(`${f.id}:${code}`);
        if (!KICK_CODES.has(code)) {
          for (const hand of ['L', 'R', 'B']) {
            for (const ph of ['ch', 'fin']) {
              const r = handsFor(code, hand, ph);
              if (!r) { missingHand.push(`${code}/${hand}/${ph}`); continue; }
              for (const side of ['L', 'R']) {
                const hh = r[side];
                if (!hh) continue;
                const nums = [hh.rel ? hh.rel[0] : 0, hh.rel ? hh.rel[1] : 0, hh.rel ? hh.rel[2] : 0, hh.x || 0, hh.y || 0, hh.z || 0];
                if (!nums.every(finite)) badNum.push(`${code}/${hand}/${ph}/${side}`);
              }
            }
          }
        }
      }
      const lanes = countLanes(ct);
      if (!lanes || !lanes.length) emptyLanes.push(`${f.id}#${ct.index}`);
    }
  }
  assert.equal(used.size, 70);
  assert.deepEqual(missingTech, []);
  assert.deepEqual(missingHand, []);
  assert.deepEqual(badNum.slice(0, 5), []);
  assert.deepEqual(emptyLanes, []);
});

test('18 套全部能建节奏会话（notes 13–46，时长 16.0–42.7 s，时间单调有限）', () => {
  for (const f of ALL_FORMS) {
    const s = createRhythmSession(f, { speed: 1, leadIn: 4 });
    assert.ok(s.notes.length >= 13 && s.notes.length <= 46, `${f.id} notes=${s.notes.length}`);
    assert.ok(s.duration >= 15900 && s.duration <= 42800, `${f.id} dur=${s.duration}`);
    let prev = -1;
    for (const n of s.notes) {
      // 同一动内可有多击同时刻（如双拳 + 气合），故为非递减而非严格递增
      assert.ok(finite(n.t) && n.t >= prev, `${f.id} note t=${n.t} prev=${prev}`);
      assert.ok(n.lane);
      assert.ok(n.t >= 0 && n.t <= s.duration, `${f.id} note t out of range`);
      prev = n.t;
    }
  }
});

test('18 套 buildTimeline 全部可建，413 动的关键帧有限且 u 递增', () => {
  let counts = 0;
  for (const f of ALL_FORMS) {
    const tl = buildTimeline(f);
    assert.equal(tl.counts.length, f.counts.length, f.id);
    for (const c of tl.counts) {
      counts++;
      let prevU = -1;
      for (const k of c.keys) {
        assert.ok(k.u >= prevU - 1e-9 && k.u <= 1 + 1e-9, `${f.id}#${c.index} u=${k.u}`);
        prevU = k.u;
        assert.ok(finite(k.pose.root.x) && finite(k.pose.root.y) && finite(k.pose.root.z) && finite(k.pose.root.yaw), `${f.id}#${c.index} root`);
        for (const fk of ['footL', 'footR']) {
          const p = k.pose[fk];
          assert.ok(finite(p.x) && finite(p.y) && finite(p.z), `${f.id}#${c.index} ${fk}`);
        }
        assert.ok(finite(k.pose.pelvis.y) && finite(k.pose.torso.pitch), `${f.id}#${c.index} body`);
      }
    }
  }
  assert.equal(counts, 413);
});

test('段位与考级计划：19 级（10 级 + 9 段），所有 formId 存在', () => {
  assert.equal(RANKS.length, 19);
  assert.equal(RANKS[0].id, 'g10');
  assert.equal(RANKS[9].id, 'g1');
  assert.equal(RANKS[10].id, 'd1');
  assert.equal(RANKS[18].id, 'd9');
  for (const r of RANKS) assert.ok(FORM_BY_ID[r.formId], `${r.id}->${r.formId}`);
  // 白带 g10 为起始级，无考级计划；其余 18 级（g9..g1, d1..d9）各有一份
  assert.equal(Object.keys(EXAM_PLANS).length, 18);
  assert.deepEqual(Object.keys(EXAM_PLANS), RANKS.slice(1).map((r) => r.id));
  for (const [id, pl] of Object.entries(EXAM_PLANS)) {
    assert.ok(FORM_BY_ID[pl.formId], `${id}->${pl.formId}`);
    assert.equal(pl.target, id);
    assert.ok(pl.formId === RANKS.find((r) => r.id === id).formId);
  }
});

test('B6 nextGoalOf：d1–d8 指向下一段位品势，d9 为最高段位', () => {
  const idx = (id) => RANKS.findIndex((r) => r.id === id);
  const formName = (rank) => FORM_BY_ID[rank.formId]?.name || '';
  const checks = [
    ['d1', 'd2', '黑带 2 段', '金刚'],
    ['d2', 'd3', '黑带 3 段', '太白'],
    ['d3', 'd4', '黑带 4 段', '平原'],
    ['d4', 'd5', '黑带 5 段', '十进'],
    ['d5', 'd6', '黑带 6 段', '地跆'],
    ['d6', 'd7', '黑带 7 段', '天拳'],
    ['d7', 'd8', '黑带 8 段', '汉水'],
    ['d8', 'd9', '黑带 9 段', '一如'],
  ];
  for (const [from, nextId, short, form] of checks) {
    const next = RANKS[idx(nextId)];
    const ng = nextGoalOf(next, formName(next));
    assert.equal(ng.top, false);
    assert.equal(ng.short, short, from);
    assert.equal(ng.formName, form, from);
    assert.equal(ng.text, `${short} · 品势《${form}》`);
    assert.ok(ng.text === nextGoalOf(next, formName(next)).text);
  }
  const top = nextGoalOf(RANKS[idx('d9') + 1], '');
  assert.equal(top.top, true);
  assert.equal(top.text, '已达最高段位');
  assert.ok(!top.text.includes('品势'));
  assert.equal(nextGoalOf(null).text, '已达最高段位');
});
