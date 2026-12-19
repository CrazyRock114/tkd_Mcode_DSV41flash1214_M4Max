// B1 regression: quiz bank answer distribution + runtime option shuffling.
import test from 'node:test';
import assert from 'node:assert/strict';
import { THEORY, ETIQUETTE, pickQuestions, shuffleQuestion } from '../src/data/curriculum.js';
import { QUIZ } from '../src/data/rules.js';

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALL = [...THEORY, ...ETIQUETTE];

test('题库结构：63 题、每题 4 选项、id 唯一、解析齐全', () => {
  assert.equal(THEORY.length, 42);
  assert.equal(ETIQUETTE.length, 21);
  const ids = new Set();
  for (const q of ALL) {
    assert.ok(!ids.has(q.id), `dup id ${q.id}`);
    ids.add(q.id);
    assert.equal(q.o.length, 4);
    assert.ok(Number.isInteger(q.a) && q.a >= 0 && q.a < 4);
    assert.ok(q.why && q.why.length > 0);
  }
});

test('答案位置分布：不再全部集中在 A（每个选项 ≥ 10 题）', () => {
  const dist = [0, 0, 0, 0];
  for (const q of ALL) dist[q.a]++;
  for (let i = 0; i < 4; i++) assert.ok(dist[i] >= 10, `选项 ${i}: ${dist[i]} 题`);
  assert.ok(Math.max(...dist) / ALL.length < 0.35, `dist=${JSON.stringify(dist)}`);
});

test('shuffleQuestion：保留正确选项文本、选项集合不变、题面元数据不变', () => {
  const rng = mulberry32(20261217);
  for (const q of ALL) {
    for (let k = 0; k < 20; k++) {
      const s = shuffleQuestion(q, rng);
      assert.equal(s.o[s.a], q.o[q.a], `${q.id} 正确选项文本改变`);
      assert.deepEqual([...s.o].sort(), [...q.o].sort(), `${q.id} 选项集合改变`);
      assert.equal(s.id, q.id);
      assert.equal(s.q, q.q);
      assert.equal(s.why, q.why);
      assert.equal(s.tier, q.tier);
    }
  }
});

test('shuffleQuestion：2000 次洗牌后“永远选 A”命中率 ≈ 25%', () => {
  const rng = mulberry32(987654);
  const dist = [0, 0, 0, 0];
  const N = 2000;
  for (let k = 0; k < N; k++) {
    const q = ALL[k % ALL.length];
    const s = shuffleQuestion(q, rng);
    dist[s.a]++;
    if (s.a === 0) {
      assert.equal(s.o[0], q.o[q.a]);
    }
  }
  for (const d of dist) {
    const share = d / N;
    assert.ok(share > 0.18 && share < 0.32, `dist=${JSON.stringify(dist)}`);
  }
});

test('规则馆 QUIZ（{options, answer} 结构）同样支持洗牌且保留正确答案文本', () => {
  assert.equal(QUIZ.length, 13);
  const rng = mulberry32(13579);
  for (const q of QUIZ) {
    assert.ok(Array.isArray(q.options) && q.options.length >= 2);
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length);
    for (let k = 0; k < 10; k++) {
      const s = shuffleQuestion(q, rng);
      assert.equal(s.options[s.answer], q.options[q.answer], `${q.id}`);
      assert.deepEqual([...s.options].sort(), [...q.options].sort());
    }
  }
});

test('pickQuestions：按 tier 优先抽取且不重复', () => {
  const rng = mulberry32(2468);
  for (const bank of [THEORY, ETIQUETTE]) {
    for (const tier of [1, 2, 3, 4]) {
      const picked = pickQuestions(bank, tier, 5, rng);
      assert.equal(picked.length, 5, `tier${tier}`);
      assert.equal(new Set(picked.map((q) => q.id)).size, 5);
      for (const q of picked) assert.ok(q.tier <= tier);
    }
  }
});
