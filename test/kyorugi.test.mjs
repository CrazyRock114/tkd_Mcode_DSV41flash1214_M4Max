// Kyorugi rules regression: B2 PTG (cumulative gap) + golden round + B8 gjPips + B9 scoreDisplay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KyorugiMatch, gjPips, scoreDisplay, RING, ACTIONS } from '../src/game/kyorugi.js';

function fresh(extra = {}) {
  return new KyorugiMatch({ quick: true, aiLevel: 1, gapEnd: true, ...extra });
}

test('B2 A：第 2 局结束，累计 蓝20 : 红25（仅本局 20:0）→ 不判 PTG，不进入黄金局', () => {
  const m = fresh();
  m.round = 2; m.phase = 'fight'; m.time = 0.001; m.isGolden = false;
  m.blue.total = 20; m.red.total = 25;
  m.blue.rs.score = 20; m.red.rs.score = 0;
  m.roundLog.push({ round: 1, golden: false, blue: 0, red: 25, winner: 'red', blueGj: 0, redGj: 0 });
  m._timeUp();
  assert.equal(m.pendingEnd, null);
  assert.equal(m.pendingGolden, false);
  assert.equal(m.phase, 'roundEnd');
});

test('B2 B：第 2 局结束，累计 蓝30 : 红0（本局仅 5:0）→ 蓝方 PTG', () => {
  const m = fresh();
  m.round = 2; m.phase = 'fight'; m.time = 0.001; m.isGolden = false;
  m.blue.total = 30; m.red.total = 0;
  m.blue.rs.score = 5; m.red.rs.score = 0;
  m.roundLog.push({ round: 1, golden: false, blue: 25, red: 0, winner: 'blue', blueGj: 0, redGj: 0 });
  m._timeUp();
  assert.ok(m.pendingEnd);
  assert.equal(m.pendingEnd.winner, m.blue);
  assert.equal(m.pendingEnd.method, 'PTG');
  assert.equal(m.phase, 'roundEnd');
});

test('B2 C：第 3 局进行中，累计 蓝21 : 红0（本局 1:0）→ 蓝方 PTG 结束', () => {
  const m = fresh();
  m.round = 3; m.phase = 'fight'; m.time = 30; m.isGolden = false;
  m.blue.total = 21; m.red.total = 0;
  m.blue.rs.score = 1; m.red.rs.score = 0;
  m._checkEnd();
  assert.equal(m.finished, true);
  assert.equal(m.result.winner, 'blue');
  assert.equal(m.result.method, 'PTG');
  assert.equal(m.phase, 'matchEnd');
});

test('B2 D：第 3 局进行中，累计 蓝30 : 红25（本局 20:0）→ 不判 PTG', () => {
  const m = fresh();
  m.round = 3; m.phase = 'fight'; m.time = 30; m.isGolden = false;
  m.blue.total = 30; m.red.total = 25;
  m.blue.rs.score = 20; m.red.rs.score = 0;
  m._checkEnd();
  assert.equal(m.finished, false);
  assert.equal(m.result, null);
  assert.equal(m.phase, 'fight');
});

test('B2 E：黄金局先到 2 分 → GDP，总分冻结、goldenScore 记录', () => {
  const m = fresh();
  m.phase = 'golden'; m.isGolden = true; m.round = 3.001; m.time = 30;
  m.blue.total = 12; m.red.total = 12;
  m.blue.rs.score = 2; m.red.rs.score = 0;
  m._checkEnd();
  assert.equal(m.finished, true);
  assert.equal(m.result.winner, 'blue');
  assert.equal(m.result.method, 'GDP');
  assert.equal(m.result.golden, true);
  assert.deepEqual(m.result.total, [12, 12]);
  assert.deepEqual(m.result.goldenScore, [2, 0]);
  assert.deepEqual(m.result.displayScore, [2, 0]);
  // replay meta carries the same golden numbers (B9)
  assert.deepEqual(m.replay.meta.goldenScore, [2, 0]);
  assert.deepEqual(m.replay.meta.displayScore, [2, 0]);
  assert.equal(m.replay.meta.golden, true);
  assert.deepEqual(scoreDisplay(m.replay.meta).arr, [2, 0]);
});

test('黄金局：对手累计 2 次判罚 → 另一方 GDP 胜', () => {
  const m = fresh();
  m.phase = 'golden'; m.isGolden = true; m.time = 30;
  m.blue.rs.gj = 2;
  m._checkEnd();
  assert.equal(m.finished, true);
  assert.equal(m.result.winner, 'red');
  assert.equal(m.result.method, 'GDP');
});

test('黄金局得分不计入三局总分（Art. 15.2 清空口径）', () => {
  const m = fresh();
  m.phase = 'golden'; m.isGolden = true;
  m.blue.total = 12; m.red.total = 12;
  m._addPoints(m.blue, 2, 'golden');
  assert.equal(m.blue.rs.score, 2);
  assert.equal(m.blue.total, 12, 'golden points must not change the three-round total');
  m._addPoints(m.red, 1, 'fight');
  assert.equal(m.red.rs.score, 1);
  assert.equal(m.red.total, 13);
});

test('第 3 局打平（总分相同）→ 进入黄金局而非判定胜负', () => {
  const m = fresh();
  m.round = 3; m.phase = 'fight'; m.time = 0.001;
  m.blue.total = 12; m.red.total = 12;
  m.blue.rs.score = 4; m.red.rs.score = 4;
  m._timeUp();
  assert.equal(m.pendingEnd, null);
  assert.equal(m.pendingGolden, true);
  assert.equal(m.phase, 'roundEnd');
});

test('第 3 局结束总分不同 → PTF 领先者胜', () => {
  const m = fresh();
  m.round = 3; m.phase = 'fight'; m.time = 0.001;
  m.blue.total = 10; m.red.total = 8;
  m.blue.rs.score = 4; m.red.rs.score = 2;
  m._timeUp();
  assert.ok(m.pendingEnd);
  assert.equal(m.pendingEnd.winner, m.blue);
  assert.equal(m.pendingEnd.method, 'PTF');
});

test('PUN：累计 10 次 Gam-jeom → 对手主裁直权负', () => {
  const m = fresh();
  m.phase = 'fight'; m.isGolden = false; m.time = 30;
  for (let i = 0; i < 9; i++) m._gamjeom(m.blue, 'out');
  assert.equal(m.pendingEnd, null);
  m._gamjeom(m.blue, 'out');
  assert.equal(m.blue.gjTotal, 10);
  assert.ok(m.pendingEnd);
  assert.equal(m.pendingEnd.winner, m.red);
  assert.equal(m.pendingEnd.method, 'PUN');
  m._checkEnd();
  assert.equal(m.finished, true);
  assert.equal(m.result.winner, 'red');
  assert.equal(m.result.method, 'PUN');
});

test('B8 gjPips(gj, max)：0 → 全灭；1..10 递增；10 → 全亮；越界钳制；红蓝同规则', () => {
  assert.deepEqual(gjPips(0, 10), [false, false, false, false, false, false, false, false, false, false]);
  const lit = (g) => gjPips(g, 10).filter(Boolean).length;
  for (let g = 1; g <= 10; g++) {
    assert.equal(lit(g), g);
    assert.equal(gjPips(g, 10).length, 10);
    assert.ok(gjPips(g, 10).slice(0, g).every(Boolean));
    assert.ok(gjPips(g, 10).slice(g).every((v) => v === false));
  }
  assert.ok(gjPips(10, 10).every(Boolean));
  assert.equal(lit(12), 10);
  assert.equal(lit(-3), 0);
  assert.equal(lit(NaN), 0);
  assert.deepEqual(gjPips(7, 10), gjPips(7, 10));
  assert.equal(gjPips(3).length, 10);
});

test('B9 scoreDisplay：普通 / 黄金局 / 考核单局 三种口径', () => {
  const normal = scoreDisplay({ total: [28, 8], golden: false, goldenScore: null, singleRound: false, finalScore: null });
  assert.deepEqual(normal.arr, [28, 8]);
  assert.equal(normal.kind, 'total');
  assert.equal(normal.label, '总分');
  assert.equal(normal.main, '总分 28 : 8');
  assert.equal(normal.detail, '');

  const golden = scoreDisplay({ total: [12, 12], golden: true, goldenScore: [2, 0], singleRound: false, finalScore: null });
  assert.deepEqual(golden.arr, [2, 0]);
  assert.equal(golden.kind, 'golden');
  assert.equal(golden.label, '黄金局');
  assert.equal(golden.main, '黄金局 2 : 0');
  assert.equal(golden.detail, '三局总分 12 : 12');

  const exam = scoreDisplay({ total: [5, 3], golden: false, goldenScore: null, singleRound: true, finalScore: [5, 3] });
  assert.deepEqual(exam.arr, [5, 3]);
  assert.equal(exam.kind, 'exam');
  assert.equal(exam.label, '单局');
  assert.equal(exam.main, '单局 5 : 3');
  assert.equal(exam.detail, '');

  // replay meta from a real match (no result object): same function works on meta shape
  const meta = { total: [12, 12], golden: true, goldenScore: [2, 0], singleRound: false, finalScore: null };
  assert.deepEqual(scoreDisplay(meta), { arr: [2, 0], kind: 'golden', label: '黄金局', main: '黄金局 2 : 0', detail: '三局总分 12 : 12' });
});

test('场地常量与基础配置未被意外改动', () => {
  assert.deepEqual(RING, { contestR: 4, safeR: 5.6, outR: 4.02 });
});

// ---------------------------------------------------------------- B2 等值断言 ---

test('分值表等值断言：转身击头 6 分（躯干 4 分）、头部腿法 3 分、躯干腿法 2 分、拳 1 分', () => {
  assert.equal(ACTIONS.punch.pts, 1);
  assert.equal(ACTIONS.push.pts, 1);
  assert.equal(ACTIONS.front.pts, 2);
  assert.equal(ACTIONS.round.pts, 2);
  assert.equal(ACTIONS.side.pts, 2);
  assert.equal(ACTIONS.narae.pts, 2);
  assert.equal(ACTIONS.narae.follow.pts, 2);
  assert.equal(ACTIONS.high.pts, 3);
  assert.equal(ACTIONS.axe.pts, 3);
  assert.equal(ACTIONS.hook.pts, 3);
  assert.equal(ACTIONS.back.pts, 4);
  assert.equal(ACTIONS.tornado.pts, 6);
  assert.equal(ACTIONS.spin.pts, 6);
  // 转身踢标记：后踢 / 旋风踢 / 后旋踢
  assert.deepEqual(['back', 'tornado', 'spin'].filter((id) => ACTIONS[id].spin), ['back', 'tornado', 'spin']);
  assert.equal(ACTIONS.back.target, 'trunk');
  assert.equal(ACTIONS.tornado.target, 'head');
  assert.equal(ACTIONS.spin.target, 'head');
});

test('真实 _strike 计分：转身踢头 6 / 转身踢躯干 4 / 高横踢 3 / 横踢 2 / 拳 1', () => {
  const hit = (id, follow = false) => {
    const m = fresh();
    m.blue.x = 0; m.blue.z = 0; m.red.x = 1.0; m.red.z = 0;
    const A = ACTIONS[id];
    m.blue.act = { id, t: 0, w: A.windup, resolved: follow ? 1 : 0, landed: false, chained: false };
    m._strike(m.blue, m.red, A, follow);
    m.blue.act = null;
    return m;
  };
  const tornado = hit('tornado');
  assert.equal(tornado.blue.rs.score, 6);
  assert.equal(tornado.blue.total, 6);
  assert.equal(tornado.blue.rs.headPts, 6);
  assert.equal(tornado.blue.rs.spinPts, 6);
  assert.equal(tornado.red.rs.taken, 6);
  assert.equal(tornado.stats.blue.hits, 1);

  const back = hit('back');
  assert.equal(back.blue.rs.score, 4);
  assert.equal(back.blue.rs.trunkPts, 4);
  assert.equal(back.blue.rs.spinPts, 4);

  const high = hit('high');
  assert.equal(high.blue.rs.score, 3);
  assert.equal(high.blue.rs.headPts, 3);
  assert.equal(high.blue.rs.spinPts, 0);

  const round = hit('round');
  assert.equal(round.blue.rs.score, 2);
  assert.equal(round.blue.rs.trunkPts, 2);

  const punch = hit('punch');
  assert.equal(punch.blue.rs.score, 1);
  assert.equal(punch.blue.rs.punchPts, 1);

  const narae2 = hit('narae', true);
  assert.equal(narae2.blue.rs.score, 2, '双飞第二腿 2 分');
});

test('gapPts = 20 等值断言 + 边界：19 分差不判 PTG、20 分差判 PTG（第 2 局结束 / 第 3 局中）', () => {
  assert.equal(fresh().cfg.gapPts, 20);

  // 第 2 局结束，分差 19 → 不判 PTG
  let m = fresh();
  m.round = 2; m.phase = 'fight'; m.time = 0.001;
  m.blue.total = 19; m.red.total = 0; m.blue.rs.score = 19;
  m._timeUp();
  assert.equal(m.pendingEnd, null);
  assert.equal(m.pendingGolden, false);

  // 第 2 局结束，分差 20 → PTG
  m = fresh();
  m.round = 2; m.phase = 'fight'; m.time = 0.001;
  m.blue.total = 20; m.red.total = 0; m.blue.rs.score = 5;
  m._timeUp();
  assert.ok(m.pendingEnd);
  assert.equal(m.pendingEnd.method, 'PTG');
  assert.equal(m.pendingEnd.winner, m.blue);

  // 第 3 局进行中：19 分差继续、20 分差立即结束
  m = fresh();
  m.round = 3; m.phase = 'fight'; m.time = 30; m.isGolden = false;
  m.blue.total = 19; m.red.total = 0; m.blue.rs.score = 4;
  m._checkEnd();
  assert.equal(m.finished, false);
  m.blue.total = 20; m.blue.rs.score = 5;
  m._checkEnd();
  assert.equal(m.finished, true);
  assert.equal(m.result.method, 'PTG');
  assert.equal(m.result.winner, 'blue');
});

test('GJ 阈值：平时 +1、每局最后 10 秒消极 +2（仍记 1 次 GJ）、累计 10 次 PUN', () => {
  const m = fresh();
  m.round = 1; m.phase = 'fight'; m.isGolden = false; m.time = 30;
  m._gamjeom(m.blue, 'out');
  assert.equal(m.blue.gjTotal, 1);
  assert.equal(m.red.total, 1);
  assert.equal(m.red.rs.score, 1);

  m.time = 10.5; // 10 秒之外 → +1
  m._gamjeom(m.blue, 'out');
  assert.equal(m.blue.gjTotal, 2);
  assert.equal(m.red.total, 2);

  m.time = 9.9; // 最后 10 秒内、消极类 → +2、只记 1 次 GJ
  m._gamjeom(m.blue, 'out');
  assert.equal(m.blue.gjTotal, 3);
  assert.equal(m.red.total, 4);

  m.time = 30;
  for (let i = 0; i < 6; i++) m._gamjeom(m.blue, 'fall'); // 累计 9 次
  assert.equal(m.blue.gjTotal, 9);
  assert.equal(m.pendingEnd, null);
  m._gamjeom(m.blue, 'fall'); // 第 10 次
  assert.equal(m.blue.gjTotal, 10);
  assert.ok(m.pendingEnd);
  assert.equal(m.pendingEnd.method, 'PUN');
  assert.equal(m.pendingEnd.winner, m.red);
});

test('黄金局规则：60 秒、先到 2 分 GDP、对手 2 次 GJ GDP、前三局得分清零、优势顺位 4.1→4.2→4.3', () => {
  const base = fresh();
  assert.equal(base.cfg.goldenTime, 60);
  assert.equal(base.cfg.gapPts, 20);

  // 先到 2 分 → GDP（1 分尚不结束）
  let g = fresh();
  g.phase = 'golden'; g.isGolden = true; g.time = 30; g.blue.total = 12; g.red.total = 12;
  g.blue.rs.score = 1;
  g._checkEnd();
  assert.equal(g.finished, false);
  g.blue.rs.score = 2;
  g._checkEnd();
  assert.equal(g.finished, true);
  assert.equal(g.result.method, 'GDP');
  assert.equal(g.result.winner, 'blue');
  assert.deepEqual(g.result.total, [12, 12], '黄金局得分不改三局总分');

  // 黄金局对手 2 次 GJ → 另一方 GDP
  g = fresh();
  g.round = 3.001; g.phase = 'golden'; g.isGolden = true; g.time = 30;
  g._gamjeom(g.blue, 'out');
  g._checkEnd();
  assert.equal(g.finished, false);
  g._gamjeom(g.blue, 'out');
  g._checkEnd();
  assert.equal(g.finished, true);
  assert.equal(g.result.winner, 'red');
  assert.equal(g.result.method, 'GDP');

  // 4.1 黄金局拳法得分 → SUP
  g = fresh();
  g.phase = 'golden'; g.isGolden = true; g.time = 0.001; g.blue.total = 12; g.red.total = 12;
  g.blue.rs.punchPts = 1; g.red.rs.punchPts = 0;
  g._timeUp();
  assert.equal(g.finished, true);
  assert.equal(g.result.method, 'SUP');
  assert.equal(g.result.winner, 'blue');

  // 4.2 拳法相同 → 黄金局 PSS 命中数多者
  g = fresh();
  g.phase = 'golden'; g.isGolden = true; g.time = 0.001; g.blue.total = 12; g.red.total = 12;
  g.blue.rs.hits = 3; g.red.rs.hits = 2;
  g._timeUp();
  assert.equal(g.result.method, 'SUP');
  assert.equal(g.result.winner, 'blue');

  // 4.3 命中数相同 → 前三局胜局数多者
  g = fresh();
  g.phase = 'golden'; g.isGolden = true; g.time = 0.001; g.blue.total = 12; g.red.total = 12;
  g.blue.roundWins = 2; g.red.roundWins = 1;
  g._timeUp();
  assert.equal(g.result.method, 'SUP');
  assert.equal(g.result.winner, 'blue');
});
