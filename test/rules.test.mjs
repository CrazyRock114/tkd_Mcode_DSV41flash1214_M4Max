// Iteration B: rules data provenance — version, review date, and a checkable
// clause reference (`ref`) on every rule card and every quiz question.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RULE_SOURCES, RULE_SECTIONS, QUIZ, RULES_META } from '../src/data/rules.js';
import { QUESTION_BANK_META, THEORY, ETIQUETTE, shuffleQuestion } from '../src/data/curriculum.js';

const ROOT = new URL('..', import.meta.url);
const RULES_TXT = fs.readFileSync(new URL('research/wt_rules_2026-06.txt', ROOT), 'utf8').split('\n');
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WT_VERSION = 'WT 2026-06-01';
const POOMSAE_VERSION = 'WT Poomsae 2024-09-30';

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// every `wt_rules_2026-06.txt:<start>[-<end>]` locator inside a string
function lineRefs(str) {
  const out = [];
  const re = /wt_rules_2026-06\.txt:(\d+)(?:-(\d+))?/g;
  let m;
  while ((m = re.exec(str))) out.push({ a: Number(m[1]), b: Number(m[2] || m[1]) });
  return out;
}

test('RULES_META：rulesVersion = WT 2026-06-01、reviewedAt 为有效日期', () => {
  assert.equal(RULES_META.rulesVersion, WT_VERSION);
  assert.equal(RULES_META.poomsaeVersion, POOMSAE_VERSION);
  assert.match(RULES_META.reviewedAt, DATE_RE);
  for (const s of RULE_SOURCES) {
    assert.ok(s.label && s.date && s.file, s.id);
    assert.ok(s.version, `source ${s.id} 缺 version`);
    assert.match(s.reviewedAt, DATE_RE, `source ${s.id} reviewedAt`);
  }
  assert.equal(RULE_SOURCES.find((s) => s.id === 'wt').version, WT_VERSION);
});

test('规则卡 29 张：每张都带 source + ref + rulesVersion + reviewedAt，id 唯一', () => {
  const items = RULE_SECTIONS.flatMap((s) => s.items);
  assert.equal(RULE_SECTIONS.length, 5);
  assert.equal(items.length, 29);
  const ids = new Set();
  for (const it of items) {
    assert.ok(!ids.has(it.id), `dup id ${it.id}`);
    ids.add(it.id);
    assert.ok(it.art && it.title && it.body, it.id);
    assert.ok(it.source && it.source.length > 0, `${it.id} source`);
    assert.ok(it.ref && it.ref.length > 0, `${it.id} ref`);
    assert.match(it.reviewedAt, DATE_RE, `${it.id} reviewedAt`);
    assert.ok(it.rulesVersion, `${it.id} rulesVersion`);
  }
  const wt = items.filter((it) => it.rulesVersion === WT_VERSION);
  const poom = items.filter((it) => it.rulesVersion === POOMSAE_VERSION);
  const game = items.filter((it) => it.rulesVersion === '本作说明');
  assert.equal(wt.length, 24);
  assert.equal(poom.length, 4);
  assert.equal(game.length, 1);
  // every WT rule card points at a line range in the local rules text
  for (const it of wt) {
    const refs = lineRefs(it.ref);
    assert.ok(refs.length >= 1, `${it.id} ref 未指向本地规则文本行号: ${it.ref}`);
    for (const r of refs) {
      assert.ok(r.a >= 1 && r.b >= r.a && r.b <= RULES_TXT.length, `${it.id} 行号越界 ${r.a}-${r.b}`);
    }
  }
  // poomsae cards are honest about being a secondary source without verified clause numbers
  for (const it of poom) {
    assert.match(it.ref, /2024-09-30/, it.id);
    assert.match(it.ref, /二手|未核/, `${it.id} 应标明二手来源/条号未核`);
  }
  assert.match(game[0].ref, /非 WT 规则/);
});

test('规则卡引用的行号确实包含对应条文（关键 6 处内容回查）', () => {
  const lines = (a, b) => RULES_TXT.slice(a - 1, b).join('\n');
  const item = (id) => RULE_SECTIONS.flatMap((s) => s.items).find((x) => x.id === id);
  // 转身踢头 6 分 / 躯干 4 分
  assert.match(lines(2517, 2519), /six \(6\) points for a valid turning kick to the head/);
  assert.match(lines(2517, 2519), /four \(4\) points for a valid turning kick to the trunk protector/);
  assert.match(item('points').ref, /2517-2519|2509-2519/);
  // gapPts 20
  assert.match(lines(3513, 3514), /twenty \(20\) points difference/);
  assert.match(item('win-ptg').ref, /3512-3519/);
  // PUN 10 GJ / 5 GJ
  assert.match(lines(2795, 2798), /ten \(10\) “Gam-jeom”/);
  assert.match(lines(2795, 2798), /five \(5\) “ Gam-jeom”/);
  assert.match(item('gj-10').ref, /2794-2801/);
  // golden round: 2 points or opponent 2 Gam-jeom
  assert.match(lines(3176, 3177), /two \(2\) or more points/);
  assert.match(lines(3176, 3177), /two “Gam-jeoms”/);
  assert.match(item('win-golden').ref, /3168-3177/);
  // tie-break superiority order
  assert.match(lines(3198, 3208), /superiority based on following criteria/);
  assert.match(lines(3198, 3208), /Most points scored by turning or spinning kick/);
  assert.match(item('win-sup').ref, /3197-3208/);
  // last 10 s passive Gam-jeom = +2
  assert.match(lines(2522, 2523), /two \(2\) points shall be awarded/);
  assert.match(lines(2742, 2743), /two \(2\) points shall be awarded/);
  assert.match(item('gjpoint').ref, /2520-2527/);
});

test('规则馆 QUIZ 13 题：每题带条款号 ref + rulesVersion + reviewedAt；行号有效', () => {
  assert.equal(QUIZ.length, 13);
  const ids = new Set();
  for (const q of QUIZ) {
    assert.ok(!ids.has(q.id), `dup ${q.id}`);
    ids.add(q.id);
    assert.ok(Array.isArray(q.options) && Number.isInteger(q.answer), q.id);
    assert.ok(q.ref && q.ref.length > 0, `${q.id} ref`);
    assert.ok(q.rulesVersion, `${q.id} rulesVersion`);
    assert.match(q.reviewedAt, DATE_RE, `${q.id} reviewedAt`);
    if (q.rulesVersion === WT_VERSION) {
      assert.match(q.ref, /Art\./, `${q.id} 应有条款号`);
      const refs = lineRefs(q.ref);
      assert.ok(refs.length >= 1, `${q.id} 应含行号: ${q.ref}`);
      for (const r of refs) assert.ok(r.a >= 1 && r.b >= r.a && r.b <= RULES_TXT.length, `${q.id} 行号越界`);
    } else {
      assert.equal(q.rulesVersion, POOMSAE_VERSION, q.id);
      assert.match(q.ref, /2024-09-30/, q.id);
      assert.match(q.ref, /二手|未核/, `${q.id} 品势题应标明二手来源`);
    }
  }
  const wtQ = QUIZ.filter((q) => q.rulesVersion === WT_VERSION);
  assert.equal(wtQ.length, 11);
  assert.equal(QUIZ.filter((q) => q.rulesVersion === POOMSAE_VERSION).length, 2);
  // answers in the static data are not all at one position
  assert.ok(new Set(QUIZ.map((q) => q.answer)).size >= 3);
});

test('理论/礼仪 63 题：每题带 src 出处；题库元数据含 version + reviewedAt', () => {
  assert.match(QUESTION_BANK_META.version, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(QUESTION_BANK_META.reviewedAt, DATE_RE);
  const all = [...THEORY, ...ETIQUETTE];
  assert.equal(all.length, 63);
  for (const q of all) {
    assert.ok(q.src && q.src.length >= 6, `${q.id} 缺 src`);
    assert.match(q.src, /v?2026-12-17|2026-06|2024-09-30|research\//, `${q.id} src 应带版本或来源定位: ${q.src}`);
    for (const r of lineRefs(q.src)) {
      assert.ok(r.a >= 1 && r.b >= r.a && r.b <= RULES_TXT.length, `${q.id} 行号越界`);
    }
  }
  // any WT rule question must point at an article + local line numbers
  const wtQs = all.filter((q) => q.src.startsWith('WT Rules 2026-06'));
  assert.deepEqual(wtQs.map((q) => q.id), ['th15', 'th16', 'th17', 'th30', 'th32', 'th36', 'th37', 'th41', 'th42']);
  for (const q of wtQs) {
    assert.match(q.src, /Art\./, q.id);
    assert.ok(lineRefs(q.src).length >= 1, `${q.id} 缺行号`);
  }
  // poomsae rules questions are marked as secondary source
  const poomQs = all.filter((q) => q.src.startsWith('WT Poomsae'));
  assert.deepEqual(poomQs.map((q) => q.id), ['th28', 'th29', 'th33', 'th40']);
  for (const q of poomQs) assert.match(q.src, /二手|未核/, q.id);
});

test('界面接线：规则馆顶部展示版本与复核日期，题面展示出处；题库弹窗展示版本与 src', () => {
  const rulesUI = fs.readFileSync(new URL('src/ui/rules.js', ROOT), 'utf8');
  assert.match(rulesUI, /RULES_META\.rulesVersion/);
  assert.match(rulesUI, /RULES_META\.poomsaeVersion/);
  assert.match(rulesUI, /RULES_META\.reviewedAt/);
  assert.match(rulesUI, /it\.ref/);
  assert.match(rulesUI, /q\.rulesVersion/);
  // 规则馆题目渲染前必须洗牌（禁止直接渲染静态 QUIZ 顺序/答案位置）
  assert.match(rulesUI, /QUIZ\.map\(\(q\) => shuffleQuestion\(q\)\)/);
  const trainUI = fs.readFileSync(new URL('src/ui/train.js', ROOT), 'utf8');
  assert.match(trainUI, /QUESTION_BANK_META\.version/);
  assert.match(trainUI, /QUESTION_BANK_META\.reviewedAt/);
  assert.match(trainUI, /q\.src/);
  // 理论/礼仪抽题后必须逐题洗牌
  assert.match(trainUI, /pickQuestions\(bank, tier, count\)\.map\(\(q\) => shuffleQuestion\(q\)\)/);
});

test('洗牌：规则馆 QUIZ 2000 次洗牌后“永远选 A”命中率 ≈ 25%', () => {
  const rng = mulberry32(424242);
  const dist = [0, 0, 0, 0];
  const N = 2000;
  for (let k = 0; k < N; k++) {
    const q = QUIZ[k % QUIZ.length];
    const s = shuffleQuestion(q, rng);
    dist[s.answer]++;
    if (s.answer === 0) assert.equal(s.options[0], q.options[q.answer]);
    assert.equal(s.options[s.answer], q.options[q.answer]);
  }
  for (const d of dist) {
    const share = d / N;
    assert.ok(share > 0.18 && share < 0.32, `dist=${JSON.stringify(dist)}`);
  }
});
