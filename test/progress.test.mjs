// Exam-gate regression (iteration A item 3): checks live in the progress store,
// not only in UI hiding — only the next rank (+1) exam exists, only its 9
// subjects are accepted, a pass needs a score at/above the pass line, and a
// promotion always advances exactly one rank.
import test from 'node:test';
import assert from 'node:assert/strict';

const KEY = 'taegeuk-arena-v1';
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
  clear: () => store.clear(),
};

const { Progress, SUBJECT_IDS } = await import('../src/game/progress.js');
const { RANKS, EXAM_PLANS } = await import('../src/data/ranks.js');

function fresh() { store.clear(); return new Progress(); }
function passAll(p, score = 100) {
  for (const id of SUBJECT_IDS) p.recordSubject(id, score, score >= p.examInfo().pass);
}

test('考级目标始终是当前带位 +1：初始白带 10 级 → 只能考 g9（白黄带）', () => {
  const p = fresh();
  assert.equal(RANKS.length, 19);
  assert.equal(p.rankIndex, 0);
  assert.equal(SUBJECT_IDS.length, 9);
  const info = p.examInfo();
  assert.equal(info.cur.id, 'g10');
  assert.equal(info.next.id, 'g9');
  assert.equal(info.plan, EXAM_PLANS.g9);
  assert.equal(p.state.exam.for, 'g9');
  assert.equal(info.done, 0);
  assert.equal(info.isTop, false);
});

test('九科未全部通过时 promote() 返回 null 且不改 rank', () => {
  const p = fresh();
  for (const id of SUBJECT_IDS.slice(0, 8)) p.recordSubject(id, 100, true);
  assert.equal(p.examInfo().done, 8);
  assert.equal(p.promote(), null);
  assert.equal(p.rankIndex, 0);
  assert.equal(p.state.history.length, 0);
  p.recordSubject(SUBJECT_IDS[8], 100, true);
  assert.equal(p.examInfo().allPassed, true);
  const r = p.promote();
  assert.equal(r.id, 'g9');
  assert.equal(p.rankIndex, 1);
  assert.equal(p.state.history.length, 1);
});

test('通过后只升 1 级：重复 promote() 不会连跳，新考试重置为下一目标', () => {
  const p = fresh();
  passAll(p);
  assert.equal(p.promote().id, 'g9');
  assert.equal(p.rankIndex, 1);
  assert.equal(p.state.exam.for, 'g8');
  assert.deepEqual(p.state.exam.subjects, {});
  assert.equal(p.examInfo().done, 0);
  assert.equal(p.promote(), null);
  assert.equal(p.promote(), null);
  assert.equal(p.rankIndex, 1);
});

test('recordSubject 只接受 9 个考核科目 id，未知 id 被忽略', () => {
  const p = fresh();
  const info = p.recordSubject('hack', 100, true);
  assert.equal(info.subjects.hack, undefined);
  assert.equal(info.done, 0);
  p.recordSubject('kick', 100, true);
  assert.equal(p.examInfo().subjects.kick.best, 100);
});

test('recordSubject 不信任 passed 标志：低于及格线的分数不会记为通过', () => {
  const p = fresh();
  const pass = p.examInfo().pass;
  assert.equal(pass, 60);
  let info = p.recordSubject('kick', pass - 1, true); // UI 误传 passed=true
  assert.equal(info.subjects.kick.passed, false);
  assert.equal(info.subjects.kick.best, 59);
  assert.equal(info.done, 0);
  info = p.recordSubject('kick', pass, true);
  assert.equal(info.subjects.kick.passed, true);
  assert.equal(info.done, 1);
  // 之后再考低分不会把已通过的记录翻回未通过
  info = p.recordSubject('kick', 10, false);
  assert.equal(info.subjects.kick.passed, true);
  assert.equal(info.subjects.kick.best, 60);
  assert.equal(info.subjects.kick.tries, 3);
  // 未通过科目允许靠 passed=false 保留最高分
  info = p.recordSubject('step', 40, false);
  info = p.recordSubject('step', 50, false);
  assert.equal(info.subjects.step.best, 50);
  assert.equal(info.subjects.step.passed, false);
});

test('promote() 复核每科 best ≥ 及格线：被篡改的 passed 记录不能换来晋升', () => {
  const p = fresh();
  for (const id of SUBJECT_IDS.slice(1)) p.recordSubject(id, 100, true);
  // 直接改内存状态模拟异常/篡改：passed=true 但 best 低于及格线
  p.state.exam.subjects.kick = { best: 20, passed: true, tries: 1, at: Date.now() };
  assert.equal(p.examInfo().allPassed, false);
  assert.equal(p.examInfo().done, 8);
  assert.equal(p.promote(), null);
  assert.equal(p.rankIndex, 0);
});

test('加载存档时校验考试目标：rank=0 却带 d3 全套通过记录 → 重置为 g9 且不能跳级', () => {
  store.clear();
  const forged = {
    v: 2, xp: 999, rank: 0,
    exam: { for: 'd3', subjects: Object.fromEntries(SUBJECT_IDS.map((id) => [id, { best: 100, passed: true, tries: 1 }])) },
  };
  store.set(KEY, JSON.stringify(forged));
  const p = new Progress();
  assert.equal(p.rankIndex, 0);
  assert.equal(p.state.exam.for, 'g9');
  assert.deepEqual(p.state.exam.subjects, {});
  assert.equal(p.examInfo().done, 0);
  assert.equal(p.promote(), null);
  assert.equal(p.rankIndex, 0);
});

test('任意 level 下 examInfo().next 恒为 RANKS[rank+1]，plan 为对应 EXAM_PLANS', () => {
  const p = fresh();
  for (let i = 0; i < RANKS.length - 1; i++) {
    p.state.rank = i;
    const info = p.examInfo();
    assert.equal(info.cur.id, RANKS[i].id);
    assert.equal(info.next.id, RANKS[i + 1].id);
    assert.equal(info.plan, EXAM_PLANS[RANKS[i + 1].id]);
    assert.equal(p.state.exam.for, RANKS[i + 1].id);
  }
  p.state.rank = RANKS.length - 1;
  const top = p.examInfo();
  assert.equal(top.isTop, true);
  assert.equal(top.next, null);
  // 满级：recordSubject 无效、promote 返回 null
  const before = JSON.stringify(p.state.exam);
  p.recordSubject('kick', 100, true);
  assert.equal(JSON.stringify(p.state.exam), before);
  assert.equal(p.promote(), null);
  assert.equal(p.rankIndex, RANKS.length - 1);
});

test('完整链路：白带 10 级逐级考到黑带九段，共 18 次晋升且每次恰好 +1', () => {
  const p = fresh();
  for (let i = 0; i < RANKS.length - 1; i++) {
    assert.equal(p.rankIndex, i);
    const info = p.examInfo();
    assert.equal(info.next.id, RANKS[i + 1].id);
    passAll(p, 100);
    assert.equal(p.examInfo().allPassed, true);
    const r = p.promote();
    assert.equal(r.id, RANKS[i + 1].id);
    assert.equal(p.rankIndex, i + 1, '每次晋升只 +1');
  }
  assert.equal(p.rankIndex, 18);
  assert.equal(RANKS[p.rankIndex].id, 'd9');
  assert.equal(p.examInfo().isTop, true);
  assert.equal(p.promote(), null);
  assert.equal(p.state.history.length, 18);
});
