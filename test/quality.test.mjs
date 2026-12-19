// Auto-quality controller regression (iteration A): sustained slowness must
// step down, isolated long frames (boot / scene switch / GC) must NOT.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AutoQuality, AUTO_CHAIN, AUTO_FRAME_MS, AUTO_WINDOW_SEC, AUTO_SLOW_WINDOWS,
  QUALITY_PRESETS, presetFor, dprForCap, DPR_CAP, DPR_MIN,
} from '../src/engine/quality.js';

const F60 = 1 / 60;       // 16.67 ms → 60 fps
const F30 = 1 / 30;       // 33.3 ms → 30 fps (below the 45 fps line)

function feedFor(q, dt, seconds) {
  const steps = Math.round(seconds / dt);
  const changes = [];
  for (let i = 0; i < steps; i++) {
    const lvl = q.feed(dt);
    if (lvl != null) changes.push(lvl);
  }
  return changes;
}

test('常量与档位：阈值 21 ms、窗口 1.5 s、连续 2 个慢窗口；auto 链 dprCap 1.5→1.5→1.0', () => {
  assert.equal(AUTO_FRAME_MS, 21.0);
  assert.equal(AUTO_WINDOW_SEC, 1.5);
  assert.equal(AUTO_SLOW_WINDOWS, 2);
  assert.equal(DPR_CAP, 1.5);
  assert.equal(DPR_MIN, 1.0);
  assert.deepEqual(AUTO_CHAIN.map((p) => [p.id, p.bloom, p.shadowSize, p.dprCap]), [
    ['auto-0', true, 2048, 1.5],
    ['auto-1', false, 1024, 1.5],
    ['auto-2', false, 1024, 1.0],
  ]);
  assert.equal(presetFor('auto', 0).id, 'auto-0');
  assert.equal(presetFor('auto', 2).id, 'auto-2');
  assert.equal(presetFor('auto', 99).id, 'auto-2', '越界自动档位钳制到最低档');
  assert.equal(presetFor('auto', -5).id, 'auto-0', '越界自动档位钳制到最高档');
  assert.equal(presetFor('low').dprCap, 1.0);
  assert.equal(presetFor('high').bloom, true);
  assert.equal(QUALITY_PRESETS.medium.bloom, false);
  assert.equal(QUALITY_PRESETS.medium.dprCap, 1.5);
  // dprForCap: DPR 2 → cap 1.5；DPR 1 → 1；DPR 3 → cap 1.5
  const prevWindow = globalThis.window;
  try {
    globalThis.window = { devicePixelRatio: 2 };
    assert.equal(dprForCap(1.5), 1.5);
    globalThis.window = { devicePixelRatio: 1 };
    assert.equal(dprForCap(1.5), 1);
    globalThis.window = { devicePixelRatio: 3 };
    assert.equal(dprForCap(1.5), 1.5);
    assert.equal(dprForCap(1.0), 1);
  } finally {
    if (prevWindow === undefined) delete globalThis.window; else globalThis.window = prevWindow;
  }
});

test('稳态 60 fps 运行 10 s：从不降档', () => {
  const q = new AutoQuality(0);
  assert.deepEqual(feedFor(q, F60, 10), []);
  assert.equal(q.level, 0);
});

test('单帧长卡顿（如 boot 编译 / 场景切换 / GC 0.22 s）不会再误触发降档', () => {
  const q = new AutoQuality(0);
  assert.deepEqual(feedFor(q, F60, 2), []);
  assert.equal(q.feed(0.22), null, '单帧 220 ms 不计为一次降档');
  assert.deepEqual(feedFor(q, F60, 8), []);
  assert.equal(q.level, 0);
});

test('同一窗口内两次 200 ms 卡顿只算 1 个慢窗口，下一窗口恢复即清零', () => {
  const q = new AutoQuality(0);
  // 先把首个 cooldown 走完
  assert.deepEqual(feedFor(q, F60, 0.7), []);
  q.feed(0.2);                  // 卡顿 1
  feedFor(q, F60, 0.35);        // 正常帧
  q.feed(0.2);                  // 卡顿 2
  const ch = feedFor(q, F60, 0.85); // 凑满该窗口（平均帧时仍 > 21 ms → 1 个慢窗口）
  assert.deepEqual(ch, [], '单个慢窗口不足以降档');
  assert.equal(q.level, 0);
  assert.deepEqual(feedFor(q, F60, 3), [], '下一窗口 60 fps → slowStreak 清零');
  assert.equal(q.slowStreak, 0);
  assert.equal(q.level, 0);
});

test('持续 30 fps（33 ms 帧）：连续慢窗口后逐级降档 0→1→2，封底 auto-2', () => {
  const q = new AutoQuality(0);
  const changes = feedFor(q, F30, 25);
  assert.deepEqual(changes, [1, 2]);
  assert.equal(q.level, 2);
  assert.deepEqual(feedFor(q, F30, 10), [], '已到最低档 auto-2，不再越界');
  assert.equal(q.level, AUTO_CHAIN.length - 1);
});

test('降档单调：降到 auto-2 后恢复 60 fps 也不回升', () => {
  const q = new AutoQuality(0);
  feedFor(q, F30, 5); // 约 3.6 s 处第一次降档
  assert.equal(q.level, 1);
  feedFor(q, F30, 10); // 约 7.2 s 处第二次降档
  assert.equal(q.level, 2);
  assert.deepEqual(feedFor(q, F60, 10), []);
  assert.equal(q.level, 2);
});

test('超长帧（> 250 ms，切标签页归来）被忽略：不计入窗口、不降档', () => {
  const q = new AutoQuality(0);
  feedFor(q, F60, 1);
  for (let i = 0; i < 5; i++) assert.equal(q.feed(0.5), null);
  assert.deepEqual(feedFor(q, F60, 5), []);
  assert.equal(q.level, 0);
});

test('reset()：回到 auto-0 并重新计时（手动切回「自动」时生效）', () => {
  const q = new AutoQuality(0);
  feedFor(q, F30, 20);
  assert.equal(q.level, 2);
  q.reset();
  assert.equal(q.level, 0);
  assert.deepEqual(feedFor(q, F60, 4), []);
  assert.equal(q.level, 0);
  assert.deepEqual(feedFor(q, F30, 25), [1, 2]);
  assert.equal(q.level, 2);
});
