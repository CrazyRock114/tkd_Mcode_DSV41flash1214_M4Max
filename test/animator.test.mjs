// Poomsae animator regression: B7 jumping front kick (ttwieo-ap) + t8 double-kick.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeline } from '../src/engine/poomsae-animator.js';
import { FORM_BY_ID } from '../src/data/poomsae.js';

const kickDrill = (id, code) => ({
  id,
  counts: [{ turn: 0, adv: 0, stance: 'kick', side: 'R', parts: [[code, 'R']], kihap: false }],
});

function stats(tl) {
  let maxRootY = 0, maxFootY = 0, nan = 0;
  const evs = [];
  for (const c of tl.counts) {
    for (const k of c.keys) {
      const r = k.pose.root.y || 0;
      if (Number.isNaN(r)) nan++;
      if (r > maxRootY) maxRootY = r;
      for (const fk of ['footL', 'footR']) {
        const y = k.pose[fk].y || 0;
        if (!Number.isFinite(y)) nan++;
        if (y > maxFootY) maxFootY = y;
      }
    }
    for (const e of c.events) evs.push(`${e.type}@${e.u.toFixed(2)}${e.code ? ':' + e.code : ''}`);
  }
  return { dur: tl.counts[0].dur, maxRootY, maxFootY, nan, evs };
}

test('B7 腾空前踢单踢示范：有起跳（maxRootY > 0.1）且与普通前踢区分', () => {
  const jump = stats(buildTimeline(kickDrill('drill-ttwieoap', 'ttwieo-ap')));
  const plain = stats(buildTimeline(kickDrill('drill-apchagi', 'apchagi')));
  assert.equal(jump.nan, 0);
  assert.ok(jump.maxRootY > 0.1, `maxRootY=${jump.maxRootY}`);
  assert.ok(Math.abs(jump.maxRootY - 0.26) < 1e-6);
  assert.ok(jump.maxFootY > plain.maxFootY + 0.1, `jump=${jump.maxFootY} plain=${plain.maxFootY}`);
  assert.deepEqual(jump.evs, ['chamber@0.26:ttwieo-ap', 'kick@0.38:ttwieo-ap']);
  assert.equal(plain.maxRootY, 0);
  assert.deepEqual(plain.evs, ['chamber@0.30:apchagi', 'kick@0.44:apchagi']);
  assert.notEqual(jump.maxFootY, plain.maxFootY);
  assert.equal(jump.dur, 1.5);
  assert.equal(plain.dur, 1.5);
});

test('B7 回归：太极八章第 18 动（前踢 + 腾空前踢）保持不变', () => {
  const t8 = FORM_BY_ID.t8;
  const tl = buildTimeline(t8);
  const c18 = tl.counts[17];
  let maxRootY = 0, maxFootY = 0;
  for (const k of c18.keys) {
    maxRootY = Math.max(maxRootY, k.pose.root.y || 0);
    for (const fk of ['footL', 'footR']) maxFootY = Math.max(maxFootY, k.pose[fk].y || 0);
  }
  assert.ok(Math.abs(maxRootY - 0.26) < 1e-6, `maxRootY=${maxRootY}`);
  assert.ok(Math.abs(maxFootY - 1.2354) < 0.001, `maxFootY=${maxFootY}`);
  const evs = c18.events.map((e) => `${e.type}@${e.u.toFixed(2)}${e.code ? ':' + e.code : ''}`);
  assert.deepEqual(evs, [
    'chamber@0.12:apchagi', 'kick@0.21:apchagi',
    'chamber@0.36:ttwieo-ap', 'kick@0.46:ttwieo-ap',
    'chamber@0.67:an', 'hit@0.75:an',
    'chamber@0.85:double-punch', 'hit@0.93:double-punch',
  ]);
});
