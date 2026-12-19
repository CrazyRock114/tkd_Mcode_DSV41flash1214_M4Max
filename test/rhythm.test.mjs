// Rhythm scoring regression (seed: audit 2026-12-17 appendix A.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { FORM_BY_ID } from '../src/data/poomsae.js';
import { createRhythmSession } from '../src/game/poomsae.js';

const PERFECT_FORMS = ['basic', 't1', 't8', 'koryo', 'keumgang', 'ilyeo'];
const SPEEDS = [0.75, 1, 1.25];

function perfectRun(form, speed) {
  const s = createRhythmSession(form, { speed, leadIn: 4 });
  for (const n of s.notes) {
    s.update(n.t - 1);
    s.press(n.lane, n.t + 30);
  }
  s.update(s.duration + 1);
  return s.finalize();
}

test('完美判定（±30 ms）→ 10.00 分 / S / 3 星（6 套 × 3 速度）', () => {
  for (const id of PERFECT_FORMS) {
    for (const speed of SPEEDS) {
      const res = perfectRun(FORM_BY_ID[id], speed);
      assert.equal(res.total.toFixed(2), '10.00', `${id}@${speed}`);
      assert.equal(res.acc.toFixed(2), '4.00', `${id}@${speed}`);
      assert.equal(res.pres.toFixed(2), '6.00', `${id}@${speed}`);
      assert.equal(res.grade, 'S', `${id}@${speed}`);
      assert.equal(res.stars, 3, `${id}@${speed}`);
      assert.ok(res.counts.perfect >= 13, `${id}@${speed} perfect=${res.counts.perfect}`);
      assert.equal(res.counts.good, 0, `${id}@${speed}`);
      assert.equal(res.counts.miss, 0, `${id}@${speed}`);
      assert.equal(res.counts.stray, 0, `${id}@${speed}`);
      assert.equal(res.kihap.hit, res.kihap.total, `${id}@${speed} kihap`);
    }
  }
});

test('全失 → basic 0.10 D、其余 0.00 D，无 NaN', () => {
  for (const id of PERFECT_FORMS) {
    const s = createRhythmSession(FORM_BY_ID[id], { speed: 1, leadIn: 4 });
    s.update(s.duration + 1);
    const res = s.finalize();
    const want = id === 'basic' ? '0.10' : '0.00';
    assert.equal(res.total.toFixed(2), want, id);
    assert.equal(res.grade, 'D', id);
    assert.ok(Number.isFinite(res.acc) && Number.isFinite(res.pres) && Number.isFinite(res.energy), id);
    assert.equal(res.counts.perfect + res.counts.good, 0, id);
  }
});

test('全部 Good（+180 ms）→ 预期分数与等级', () => {
  const expected = {
    basic: ['8.31', 'A'],
    t1: ['7.91', 'B'],
    t8: ['7.36', 'B'],
    koryo: ['6.66', 'C'],
    keumgang: ['7.51', 'B'],
    ilyeo: ['7.51', 'B'],
  };
  for (const id of PERFECT_FORMS) {
    const s = createRhythmSession(FORM_BY_ID[id], { speed: 1, leadIn: 4 });
    for (const n of s.notes.slice()) s.press(n.lane, n.t + 180);
    s.update(s.duration + 1);
    const res = s.finalize();
    assert.equal(res.total.toFixed(2), expected[id][0], id);
    assert.equal(res.grade, expected[id][1], id);
    assert.equal(res.counts.good, s.notes.length, id);
    assert.equal(res.counts.miss, 0, id);
  }
});
