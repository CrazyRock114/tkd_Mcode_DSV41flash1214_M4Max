// Iteration C3: 3 daily tasks (pure functions + localStorage via Progress) and
// the lightweight in-game achievement certificate (must say 非官方段位).
// C3 review fix: the quiz task counts DISTINCT question ids answered correctly
// today (quizIds), not raw correct-answer clicks.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const KEY = 'taegeuk-arena-v1';
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
  clear: () => store.clear(),
};

const {
  DAILY_DEFS, DAILY_TASK_BY_ID, localDayKey, normalizeDaily, addDaily, addDailyQuiz,
  normalizeQuizId, dailyTaskView, claimDaily, MAX_QUIZ_ID_LEN, MAX_QUIZ_IDS,
} = await import('../src/game/daily.js');
const { Progress } = await import('../src/game/progress.js');
const { buildCertificate, certDateKey, CERT_DISCLAIMER } = await import('../src/game/certificate.js');
const { RANKS, rankShort } = await import('../src/data/ranks.js');

const ROOT = new URL('..', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const day = (y, m, d, hh = 12, mm = 0) => new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
const NOW = day(2026, 12, 17, 10, 0);
function fresh() { store.clear(); return new Progress(); }

test('每日任务定义：恰好 3 条，目标与奖励明确，答对题任务写明「不同题」', () => {
  assert.equal(DAILY_DEFS.length, 3);
  assert.deepEqual(DAILY_DEFS.map((t) => t.id), ['poomsae', 'sparring', 'quiz']);
  assert.deepEqual(DAILY_DEFS.map((t) => t.target), [1, 1, 3]);
  assert.deepEqual(DAILY_DEFS.map((t) => t.xp), [20, 30, 20]);
  assert.ok(DAILY_TASK_BY_ID.quiz.desc.includes('不同'), '规则馆任务说明应写明不同题');
  assert.ok(DAILY_TASK_BY_ID.quiz.desc.includes('同一题当日只计 1 次'));
  for (const t of DAILY_DEFS) {
    assert.ok(t.zh && t.desc, t.id);
    assert.equal(DAILY_TASK_BY_ID[t.id], t);
  }
});

test('localDayKey：按本地日历日 YYYY-MM-DD；跨本地 0 点即换天', () => {
  assert.equal(localDayKey(day(2026, 12, 17, 23, 59)), '2026-12-17');
  assert.equal(localDayKey(day(2026, 12, 18, 0, 1)), '2026-12-18');
  assert.equal(localDayKey(day(2026, 1, 5, 8, 0)), '2026-01-05');
});

test('normalizeDaily：空/跨日重置、计数钳制、伪造 claimed 需真实完成才成立', () => {
  const empty = normalizeDaily(null, NOW);
  assert.equal(empty.day, '2026-12-17');
  assert.deepEqual(empty.counts, { poomsae: 0, sparring: 0, quiz: 0 });
  assert.deepEqual(empty.claimed, { poomsae: false, sparring: false, quiz: false });
  assert.deepEqual(empty.quizIds, []);

  const old = {
    day: '2026-12-16', counts: { poomsae: 1, sparring: 1, quiz: 3 },
    claimed: { poomsae: true, sparring: true, quiz: true }, quizIds: ['q1', 'q2', 'q3'],
  };
  const rolled = normalizeDaily(old, NOW);
  assert.deepEqual(rolled.counts, { poomsae: 0, sparring: 0, quiz: 0 }, '跨日清零');
  assert.deepEqual(rolled.claimed, { poomsae: false, sparring: false, quiz: false }, '跨日清除领取');
  assert.deepEqual(rolled.quizIds, [], '跨日清空今日答对题号');

  const dirty = {
    day: '2026-12-17',
    counts: { poomsae: 9, sparring: -2, quiz: 99 },
    claimed: { poomsae: true, sparring: true, quiz: 'yes' },
    quizIds: ['q1', 'q2', 'q3'],
  };
  const norm = normalizeDaily(dirty, NOW);
  assert.deepEqual(norm.counts, { poomsae: 1, sparring: 0, quiz: 3 }, '钳制到 target / 拒绝负数 / quiz 由题号集合推导');
  assert.deepEqual(norm.claimed, { poomsae: true, sparring: false, quiz: true }, 'sparring 未完成，claimed 无效');

  const forged = normalizeDaily({ day: '2026-12-17', counts: {}, claimed: { poomsae: true } }, NOW);
  assert.equal(forged.claimed.poomsae, false);
  assert.deepEqual(normalizeDaily({ day: '2026-12-17', counts: { quiz: 'abc' } }, NOW).counts.quiz, 0);
  assert.equal(normalizeDaily('garbage', NOW).day, '2026-12-17');
});

test('normalizeDaily / quizIds：去重、trim、拒绝非法类型与超长、上限截断；伪造计数无效', () => {
  assert.equal(normalizeQuizId('q1'), 'q1');
  assert.equal(normalizeQuizId('  q2  '), 'q2');
  assert.equal(normalizeQuizId(''), null);
  assert.equal(normalizeQuizId('   '), null);
  assert.equal(normalizeQuizId('x'.repeat(MAX_QUIZ_ID_LEN + 1)), null);
  assert.ok(normalizeQuizId('x'.repeat(MAX_QUIZ_ID_LEN)), '等于长度上限仍合法');
  for (const bad of [null, undefined, 42, {}, [], true]) assert.equal(normalizeQuizId(bad), null);

  const forged = normalizeDaily({
    day: '2026-12-17',
    counts: { quiz: 99 },
    quizIds: ['q1', 'q1', '  ', 42, null, {}, 'x'.repeat(33), ' q2 ', 'q2', 'q3', 'q4', 'q5'],
  }, NOW);
  assert.deepEqual(forged.quizIds, ['q1', 'q2', 'q3', 'q4', 'q5'], '去重 + trim + 丢弃非法项');
  assert.equal(forged.counts.quiz, 3, '由集合大小推导并钳制到 target');

  const over = normalizeDaily({
    day: '2026-12-17',
    quizIds: Array.from({ length: MAX_QUIZ_IDS + 10 }, (_, i) => `q${i}`),
  }, NOW);
  assert.equal(over.quizIds.length, MAX_QUIZ_IDS, '超出上限截断');

  const onlyTwo = normalizeDaily({ day: '2026-12-17', quizIds: ['q1', 'q2'], claimed: { quiz: true } }, NOW);
  assert.equal(onlyTwo.counts.quiz, 2);
  assert.equal(onlyTwo.claimed.quiz, false, '只有 2 道不同题时伪造 claimed 无效');

  const three = normalizeDaily({ day: '2026-12-17', quizIds: ['q1', 'q2', 'q3'], claimed: { quiz: true } }, NOW);
  assert.equal(three.counts.quiz, 3);
  assert.equal(three.claimed.quiz, true, '真正完成 3 道不同题后 claimed 才成立');

  // legacy same-day save (before the distinct-question rule) only stored a
  // count with no ids: distinctness cannot be verified → starts from 0.
  const legacy = normalizeDaily({ day: '2026-12-17', counts: { quiz: 3 }, claimed: { quiz: true } }, NOW);
  assert.deepEqual(legacy.quizIds, []);
  assert.equal(legacy.counts.quiz, 0, '旧格式无题号，当日按 0 起算');
  assert.equal(legacy.claimed.quiz, false);

  assert.equal(normalizeDaily({ day: '2026-12-17', quizIds: 'q1q2q3' }, NOW).counts.quiz, 0, '非数组 quizIds 被忽略');
});

test('addDaily：纯函数递增并钳制到目标；未知任务/非正数不生效；quiz 数值增量被忽略；旧日期换天', () => {
  const a = addDaily(null, 'poomsae', 1, NOW);
  assert.equal(a.counts.poomsae, 1);
  const b = addDaily(a, 'poomsae', 5, NOW);
  assert.equal(b.counts.poomsae, 1, '不得超过 target');
  assert.equal(a.counts.poomsae, 1, '不修改入参');
  assert.deepEqual(addDaily(a, 'nope', 1, NOW), a, '未知任务忽略');
  assert.equal(addDaily(a, 'quiz', 2, NOW).counts.quiz, 0, 'quiz 只能通过题号集合计数');
  assert.equal(addDaily(a, 'quiz', 0, NOW).counts.quiz, 0);
  const rolled = addDaily(a, 'poomsae', 1, day(2026, 12, 18, 9, 0));
  assert.equal(rolled.day, '2026-12-18');
  assert.equal(rolled.counts.poomsae, 1, '旧日期自动换天，新的一天重新计数');
});

test('addDailyQuiz：今日不同题号去重计数；同题重复只计 1；答错不进入；非法题号忽略；跨日重置；不改入参', () => {
  const base = normalizeDaily(null, NOW);
  const a = addDailyQuiz(base, 'q1', NOW);
  assert.deepEqual(a.quizIds, ['q1']);
  assert.equal(a.counts.quiz, 1);
  assert.deepEqual(base.quizIds, [], '不修改入参');

  const again = addDailyQuiz(a, 'q1', NOW);
  assert.deepEqual(again.quizIds, ['q1'], '同一题当日只计 1 次');
  assert.equal(again.counts.quiz, 1);
  const trimmed = addDailyQuiz(a, '  q1  ', NOW);
  assert.equal(trimmed.counts.quiz, 1, '同题带空白仍视为同一题');

  const b = addDailyQuiz(a, 'q2', NOW);
  const c = addDailyQuiz(b, 'q3', NOW);
  assert.deepEqual(c.quizIds, ['q1', 'q2', 'q3']);
  assert.equal(c.counts.quiz, 3);
  const d = addDailyQuiz(c, 'q4', NOW);
  assert.equal(d.counts.quiz, 3, '钳制到 target，但题号集合仍记录');
  assert.deepEqual(d.quizIds, ['q1', 'q2', 'q3', 'q4']);

  for (const bad of [null, undefined, '', '   ', 42, 'x'.repeat(33)]) {
    assert.deepEqual(addDailyQuiz(b, bad, NOW).quizIds, ['q1', 'q2'], `非法题号 ${String(bad)} 忽略`);
  }
  // a wrong answer never reaches daily state (Progress only calls this on ok=true)

  const next = addDailyQuiz(c, 'q1', day(2026, 12, 18, 0, 5));
  assert.equal(next.day, '2026-12-18');
  assert.deepEqual(next.quizIds, ['q1'], '跨日后同一题重新计 1 次');
  assert.equal(next.counts.quiz, 1);
  assert.equal(next.counts.poomsae, 0);
});

test('dailyTaskView / claimDaily：完成后才能领、只能领一次、纯函数不改入参', () => {
  let st = normalizeDaily(null, NOW);
  let view = dailyTaskView(st, NOW);
  assert.equal(view.tasks.length, 3);
  assert.ok(view.tasks.every((t) => t.count === 0 && t.done === false && t.claimed === false));
  assert.equal(claimDaily(st, 'poomsae', NOW).ok, false, '未完成不可领');
  assert.equal(claimDaily(st, 'nope', NOW).ok, false, '未知任务');

  st = addDailyQuiz(addDailyQuiz(addDailyQuiz(st, 'q1', NOW), 'q2', NOW), 'q3', NOW);
  view = dailyTaskView(st, NOW);
  const quiz = view.tasks.find((t) => t.id === 'quiz');
  assert.equal(quiz.count, 3);
  assert.equal(quiz.done, true);
  assert.equal(quiz.claimed, false);
  const r1 = claimDaily(st, 'quiz', NOW);
  assert.equal(r1.ok, true);
  assert.equal(r1.xp, 20);
  assert.equal(r1.daily.claimed.quiz, true);
  assert.equal(st.claimed.quiz, false, '原状态不应被修改');
  const r2 = claimDaily(r1.daily, 'quiz', NOW);
  assert.equal(r2.ok, false, '同一每日任务只能领一次');
  assert.equal(r2.xp, 0);
  // next local day: rollover resets counts & claims
  const nextDay = dailyTaskView(r1.daily, day(2026, 12, 18, 0, 5));
  assert.ok(nextDay.tasks.every((t) => t.count === 0 && !t.claimed));
});

test('Progress 集成：演武 / 实战 / 规则馆答对不同题自动计数，领取加 XP 且仅一次，reset 清空', () => {
  const p = fresh();
  assert.deepEqual(p.dailyView().tasks.map((t) => t.count), [0, 0, 0]);

  p.recordPoomsae('t1', { total: 92, acc: 90, pres: 88, grade: 'A', stars: 2 });
  let v = p.dailyView();
  assert.equal(v.tasks.find((t) => t.id === 'poomsae').count, 1);
  assert.equal(v.tasks.find((t) => t.id === 'poomsae').done, true);

  p.recordSparring({ win: true, pf: 6, pa: 2, method: 'PTF', diff: 4, roundsWon: 1, bestCombo: 3, steps: 2, parries: 1, ai: 1 });
  v = p.dailyView();
  assert.equal(v.tasks.find((t) => t.id === 'sparring').count, 1);

  // q1 correct twice on the same day counts ONCE; q2 wrong does not count.
  p.recordQuiz('q1', true);
  p.recordQuiz('q2', false);
  p.recordQuiz('q1', true);
  assert.equal(p.dailyView().tasks.find((t) => t.id === 'quiz').count, 1, '同题重复答对只计 1，答错不计');
  assert.equal(p.dailyView().tasks.find((t) => t.id === 'quiz').done, false);
  p.recordQuiz('q2', true);
  assert.equal(p.dailyView().tasks.find((t) => t.id === 'quiz').count, 2, '不同题才 +1');
  p.recordQuiz('q3', true);
  assert.equal(p.dailyView().tasks.find((t) => t.id === 'quiz').count, 3);
  assert.equal(p.dailyView().tasks.find((t) => t.id === 'quiz').done, true);

  const xp0 = p.state.xp;
  const c1 = p.claimDailyTask('poomsae');
  assert.equal(c1.ok, true);
  assert.equal(c1.xp, 20);
  assert.equal(p.state.xp, xp0 + 20);
  const c2 = p.claimDailyTask('poomsae');
  assert.equal(c2.ok, false);
  assert.equal(p.state.xp, xp0 + 20, '重复领取不加 XP');
  const c3 = p.claimDailyTask('sparring');
  assert.equal(c3.ok, true);
  assert.equal(p.state.xp, xp0 + 50);

  // persisted to localStorage and reloaded by a new Progress instance
  const p2 = new Progress();
  const v2 = p2.dailyView();
  assert.deepEqual(v2.tasks.map((t) => t.claimed), [true, true, false]);
  assert.equal(v2.tasks.find((t) => t.id === 'quiz').count, 3);
  assert.deepEqual(p2.state.daily.quizIds, ['q1', 'q2', 'q3']);
  // numeric recordDaily('quiz', n) is a no-op — daily quiz progress is id-based
  p2.recordDaily('quiz', 1);
  assert.equal(p2.dailyView().tasks.find((t) => t.id === 'quiz').count, 3, '数值增量不会叠加到 quiz');
  assert.equal(new Progress().dailyView().tasks.find((t) => t.id === 'quiz').claimed, false);

  p2.reset();
  assert.deepEqual(p2.dailyView().tasks.map((t) => t.count), [0, 0, 0]);
  assert.equal(p2.state.xp, 0);
});

test('Progress 跨日：第二天同一题可重新计 1 次，前一日领取状态清零', () => {
  const p = fresh();
  p.recordQuiz('q1', true);
  p.recordQuiz('q1', true);
  assert.equal(p.dailyView().tasks.find((t) => t.id === 'quiz').count, 1);

  const realNow = Date.now;
  const t = new Date();
  const nextNoon = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 12, 0, 0, 0).getTime();
  try {
    Date.now = () => nextNoon;
    p.recordQuiz('q1', true);
    const v = p.dailyView();
    assert.equal(v.day, localDayKey(nextNoon));
    const quiz = v.tasks.find((x) => x.id === 'quiz');
    assert.equal(quiz.count, 1, '新的一天同一题重新计 1 次');
    assert.equal(quiz.claimed, false);
    assert.deepEqual(p.state.daily.quizIds, ['q1']);
  } finally {
    Date.now = realNow;
  }
});

test('旧存档兼容：缺 daily / daily 损坏时不崩，正常补齐为当天空任务；旧同日计数按 0 起算', () => {
  store.clear();
  store.set(KEY, JSON.stringify({ v: 2, xp: 120, rank: 2, poomsae: {}, quiz: {}, sparring: {} }));
  const p = new Progress();
  assert.equal(p.state.xp, 120);
  assert.deepEqual(p.dailyView().tasks.map((t) => t.count), [0, 0, 0]);
  p.recordQuiz('q9', true);
  assert.equal(p.dailyView().tasks.find((t) => t.id === 'quiz').count, 1);

  store.clear();
  store.set(KEY, JSON.stringify({ v: 2, xp: 50, daily: 'corrupted' }));
  const p2 = new Progress();
  assert.equal(p2.state.xp, 50);
  assert.doesNotThrow(() => p2.dailyView());
  assert.deepEqual(p2.dailyView().tasks.map((t) => t.count), [0, 0, 0]);

  // legacy same-day daily: numeric quiz count without quizIds → 0 under the new rule
  store.clear();
  const todayKey = localDayKey();
  store.set(KEY, JSON.stringify({
    v: 2, xp: 80, rank: 0, poomsae: {}, quiz: {}, sparring: {},
    daily: { day: todayKey, counts: { poomsae: 0, sparring: 0, quiz: 3 }, claimed: { quiz: true } },
  }));
  const p3 = new Progress();
  const v3 = p3.dailyView();
  assert.equal(v3.tasks.find((t) => t.id === 'quiz').count, 0, '旧存档无题号 → 当日从 0 起算');
  assert.equal(v3.tasks.find((t) => t.id === 'quiz').claimed, false);
  p3.recordQuiz('q7', true);
  assert.equal(p3.dailyView().tasks.find((t) => t.id === 'quiz').count, 1);
});

test('证书数据：必含「游戏内成就 · 非官方段位」，空状态/越界段位安全，编号仅由段位+晋升次数+签发日期决定（不含 XP）', () => {
  assert.equal(CERT_DISCLAIMER, '游戏内成就 · 非官方段位');
  const issued = day(2026, 12, 17, 18, 30);
  const c0 = buildCertificate({}, issued);
  assert.equal(c0.disclaimer, CERT_DISCLAIMER);
  assert.equal(c0.title, '游戏内成就证书');
  assert.equal(c0.rankIdx, 0);
  assert.equal(c0.rankLabel, rankShort(RANKS[0]));
  assert.equal(c0.rankKo, RANKS[0].ko);
  assert.equal(c0.ranksTotal, 19);
  assert.equal(c0.formsTotal, 18);
  assert.equal(c0.promotions, 0);
  assert.equal(c0.xp, 0);
  assert.equal(c0.formsPlayed, 0);
  assert.equal(c0.learned, 0);
  assert.equal(c0.wins, 0);
  assert.equal(c0.losses, 0);
  assert.equal(c0.bestCombo, 0);
  assert.equal(c0.no, 'TKD-01-00-20261217');
  assert.equal(c0.issuedAt, issued);
  assert.equal(c0.dateKey, '2026-12-17');
  assert.match(c0.dateKey, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(c0.no, /^TKD-\d{2}-\d{2}-\d{8}$/);

  const st = {
    rank: 3,
    xp: 1234.6,
    history: [{ at: day(2026, 3, 1) }, { at: issued }],
    poomsae: { t1: { plays: 2 }, t8: { plays: 1 } },
    learn: { t1: ['a', 'b', 'c'], t2: ['d'] },
    sparring: { wins: 2, losses: 1, bestCombo: 5 },
  };
  const c = buildCertificate(st, day(2026, 12, 20));
  assert.equal(c.rankIdx, 3);
  assert.equal(c.rankLabel, rankShort(RANKS[3]));
  assert.equal(c.promotions, 2);
  assert.equal(c.xp, 1235);
  assert.equal(c.formsPlayed, 2);
  assert.equal(c.learned, 4);
  assert.equal(c.wins, 2);
  assert.equal(c.losses, 1);
  assert.equal(c.bestCombo, 5);
  assert.equal(c.issuedAt, issued, '签发日期取最近一次晋升时间');
  assert.equal(c.no, 'TKD-04-02-20261217');
  assert.equal(c.dateKey, certDateKey(issued));
  assert.equal(certDateKey(day(2026, 1, 2, 0, 0)), '2026-01-02');

  // XP changes (e.g. claiming daily-task XP) must NOT change the certificate number
  assert.equal(buildCertificate({ ...st, xp: 0 }, day(2026, 12, 20)).no, c.no);
  assert.equal(buildCertificate({ ...st, xp: 99999 }, day(2026, 12, 20)).no, c.no);
  // no history yet: issue date is `now`, so the number still encodes that date
  assert.equal(buildCertificate({ rank: 3, xp: 500 }, issued).no, 'TKD-04-00-20261217');

  // out-of-range ranks are clamped, never NaN / undefined
  assert.equal(buildCertificate({ rank: 999 }, issued).rankIdx, 18);
  assert.equal(buildCertificate({ rank: -5 }, issued).rankIdx, 0);
  assert.equal(buildCertificate({ rank: 2.5 }, issued).rankIdx, 0);
  assert.equal(buildCertificate(null, issued).rankIdx, 0);
});

test('界面接线：「我的道场」渲染证书卡（非官方声明）与每日任务（领取按钮/已领取），规则馆答对才计任务', () => {
  const profile = read('src/ui/profile.js');
  assert.ok(profile.includes("from '../game/certificate.js'"));
  assert.ok(profile.includes('buildCertificate(st)'));
  assert.ok(profile.includes('游戏内成就 · 非官方段位'));
  assert.ok(profile.includes('不是国技院（Kukkiwon）或 World Taekwondo 颁发的段位 / 级位证书'));
  assert.ok(profile.includes('游戏内成就证书（非官方段位）'));
  assert.ok(profile.includes('每日任务'));
  assert.ok(profile.includes('data-claim='));
  assert.ok(profile.includes('已领取'));
  assert.ok(profile.includes('claimDailyTask'));
  assert.ok(profile.includes('dailyView()'));
  assert.ok(profile.includes('aria-label="领取每日任务奖励：'));

  const rules = read('src/ui/rules.js');
  assert.ok(rules.includes('progress.recordQuiz(q.id, correct)'));
  const trainUi = read('src/ui/train.js');
  assert.ok(!trainUi.includes('recordQuiz'), '每日任务「规则馆答对 3 题」只由规则馆计数');
  const progressSrc = read('src/game/progress.js');
  assert.ok(progressSrc.includes("addDaily(this.state.daily, 'poomsae'"));
  assert.ok(progressSrc.includes("addDaily(this.state.daily, 'sparring'"));
  assert.ok(progressSrc.includes('addDailyQuiz(this.state.daily, qid)'), 'recordQuiz 按题号去重计入每日任务');
  assert.ok(!progressSrc.includes("addDaily(this.state.daily, 'quiz'"), 'quiz 不再走数值 addDaily');
  assert.ok(progressSrc.includes('claimDailyTask'));
});
