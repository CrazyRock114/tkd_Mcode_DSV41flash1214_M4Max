// Regression tests for the rig, joint stability, hand shapes / wrist twist and
// the kyorugi foot-planting system.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { Fighter, readyStance } from '../src/engine/character.js';
import { ALL_FORMS } from '../src/data/poomsae.js';
import { buildTimeline } from '../src/engine/poomsae-animator.js';
import { kyorugiPose } from '../src/game/kyorugi-poses.js';
import { ACTIONS, STEPS, stepEase } from '../src/game/kyorugi.js';
import { HAND_MIN_REACH, clampHandReach, shoulderLocal } from '../src/engine/poses.js';

const wp = (o) => o.getWorldPosition(new THREE.Vector3());
const deg = (r) => (r * 180) / Math.PI;
const ang = (a, b) => deg(Math.acos(Math.max(-1, Math.min(1, a.dot(b)))));
const UP = new THREE.Vector3(0, 1, 0);

function jointState(rig, side) {
  const leg = rig.legs[side], arm = rig.arms[side];
  const hip = wp(leg.hip), knee = wp(leg.knee), ankle = wp(leg.ankle);
  const sh = wp(arm.shoulder), el = wp(arm.elbow), wr = wp(arm.wrist);
  const kneeAngle = ang(hip.clone().sub(knee).normalize(), ankle.clone().sub(knee).normalize());
  const elbowAngle = ang(sh.clone().sub(el).normalize(), wr.clone().sub(el).normalize());
  const out = { knee, el, kneeAngle, elbowAngle, kPLen: 0, ePLen: 0, kDir: null, eDir: null };
  const invRoot = rig.root.getWorldQuaternion(new THREE.Quaternion()).invert();
  const kLine = ankle.clone().sub(hip).normalize();
  const kMid = hip.clone().add(ankle).multiplyScalar(0.5);
  const kOff = knee.clone().sub(kMid);
  const kPerp = kOff.clone().addScaledVector(kLine, -kOff.dot(kLine));
  out.kPLen = kPerp.length();
  if (out.kPLen > 1e-6) out.kDir = kPerp.clone().divideScalar(out.kPLen).applyQuaternion(invRoot);
  const eLine = wr.clone().sub(sh).normalize();
  const eMid = sh.clone().add(wr).multiplyScalar(0.5);
  const eOff = el.clone().sub(eMid);
  const ePerp = eOff.clone().addScaledVector(eLine, -eOff.dot(eLine));
  out.ePLen = ePerp.length();
  if (out.ePLen > 1e-6) out.eDir = ePerp.clone().divideScalar(out.ePLen).applyQuaternion(invRoot);
  return out;
}

function scanJoints(rig, sample, times) {
  const res = {
    minKnee: 999, maxKnee: 0, minElbow: 999, maxElbow: 0,
    maxKneeFlip: 0, maxElbowFlip: 0,
  };
  let prev = null;
  for (const t of times) {
    rig.apply(sample(t));
    rig.group.updateMatrixWorld(true);
    const cur = { L: jointState(rig, 'L'), R: jointState(rig, 'R') };
    for (const s of ['L', 'R']) {
      const c = cur[s], p = prev && prev[s];
      res.minKnee = Math.min(res.minKnee, c.kneeAngle);
      res.maxKnee = Math.max(res.maxKnee, c.kneeAngle);
      res.minElbow = Math.min(res.minElbow, c.elbowAngle);
      res.maxElbow = Math.max(res.maxElbow, c.elbowAngle);
      if (p) {
        if (c.kDir && p.kDir && c.kPLen > 0.025 && p.kPLen > 0.025) {
          res.maxKneeFlip = Math.max(res.maxKneeFlip, ang(c.kDir, p.kDir));
        }
        if (c.eDir && p.eDir && c.ePLen > 0.025 && p.ePLen > 0.025) {
          res.maxElbowFlip = Math.max(res.maxElbowFlip, ang(c.eDir, p.eDir));
        }
      }
    }
    prev = cur;
  }
  return res;
}

test('关节稳定性：品势/实战中膝肘不反弓、弯折方向不翻转（120 Hz）', () => {
  const rig = new Fighter();
  const kickCodes = ['apchagi', 'yeopchagi', 'dollyeochagi', 'naeryeochagi', 'dwichagi', 'huryeochagi', 'mureup', 'pyojeok', 'dubaldangseong', 'ttwieo-ap'];
  let worstKnee = 999, worstKneeMax = 0, worstElbow = 999, worstElbowMax = 0;
  let maxKneeFlip = 0, maxElbowFlip = 0;

  for (const form of ALL_FORMS) {
    const tl = buildTimeline(form);
    for (const c of tl.counts) {
      const parts = c.count.parts || [];
      if (!parts.some((p) => kickCodes.includes(p[0]))) continue;
      const times = [];
      const n = Math.ceil(c.dur * 120);
      for (let i = 0; i <= n; i++) times.push(Math.min(c.t0 + i / 120, tl.duration - 1e-4));
      const r = scanJoints(rig, (t) => tl.sample(t), times);
      worstKnee = Math.min(worstKnee, r.minKnee);
      worstKneeMax = Math.max(worstKneeMax, r.maxKnee);
      worstElbow = Math.min(worstElbow, r.minElbow);
      worstElbowMax = Math.max(worstElbowMax, r.maxElbow);
      maxKneeFlip = Math.max(maxKneeFlip, r.maxKneeFlip);
      maxElbowFlip = Math.max(maxElbowFlip, r.maxElbowFlip);
    }
  }
  assert.ok(worstKnee >= 20, `品势膝最小夹角 ${worstKnee.toFixed(1)}°`);
  assert.ok(worstKneeMax <= 173, `品势膝不得反弓（最大 ${worstKneeMax.toFixed(1)}°）`);
  assert.ok(worstElbow >= 25, `品势肘最小夹角 ${worstElbow.toFixed(1)}°`);
  assert.ok(worstElbowMax <= 175, `品势肘最大夹角 ${worstElbowMax.toFixed(1)}°`);
  assert.ok(maxKneeFlip < 45, `品势膝弯折方向翻转 ${maxKneeFlip.toFixed(1)}°`);
  assert.ok(maxElbowFlip < 50, `品势肘弯折方向翻转 ${maxElbowFlip.toFixed(1)}°`);

  const mkF = () => ({ id: 'blue', x: 0, z: 0, yaw: 0, stance: 1, bob: 0, mvx: 0, mvz: 0, hp: 100, stun: 0, guard: false, guardLine: null, guardT: 0, dash: null, feint: null, step: null, act: null, kx: 0, kz: 0, boostT: 0 });
  let kyKneeFlip = 0, kyElbowFlip = 0, kyKneeMin = 999, kyKneeMax = 0, kyElbowMin = 999, kyElbowMax = 0;
  for (const id of Object.keys(ACTIONS)) {
    const A = ACTIONS[id];
    const T = A.windup + A.active + (A.follow ? A.follow.at : 0) + A.recover;
    const f = mkF();
    f.act = { id, t: 0, w: A.windup };
    const times = [];
    const n = Math.ceil(T * 120);
    for (let i = 0; i <= n; i++) times.push(i / 120);
    const r = scanJoints(rig, (t) => { f.act.t = t; f.bob = t; return kyorugiPose(f, t, 0); }, times);
    kyKneeFlip = Math.max(kyKneeFlip, r.maxKneeFlip);
    kyElbowFlip = Math.max(kyElbowFlip, r.maxElbowFlip);
    kyKneeMin = Math.min(kyKneeMin, r.minKnee);
    kyKneeMax = Math.max(kyKneeMax, r.maxKnee);
    kyElbowMin = Math.min(kyElbowMin, r.minElbow);
    kyElbowMax = Math.max(kyElbowMax, r.maxElbow);
  }
  assert.ok(kyKneeMin >= 20 && kyKneeMax <= 173, `实战膝夹角 ${kyKneeMin.toFixed(1)}–${kyKneeMax.toFixed(1)}°`);
  assert.ok(kyElbowMin >= 25 && kyElbowMax <= 175, `实战肘夹角 ${kyElbowMin.toFixed(1)}–${kyElbowMax.toFixed(1)}°`);
  assert.ok(kyKneeFlip < 45, `实战膝弯折方向翻转 ${kyKneeFlip.toFixed(1)}°`);
  assert.ok(kyElbowFlip < 50, `实战肘弯折方向翻转 ${kyElbowFlip.toFixed(1)}°`);
});

test('实战步伐：支撑脚零滑步、IK 贴地贴合、每次步伐为真实抬脚落步', () => {
  const rig = new Fighter();
  const mk = (extra = {}) => ({ id: 'blue', x: 0, z: 0, yaw: 0, stance: 1, bob: 0, mvx: 0, mvz: 0, stun: 0, guard: false, guardLine: null, guardT: 0, dash: null, feint: null, step: null, act: null, kx: 0, kz: 0, ...extra });

  function audit(f, T, tick) {
    const dt = 1 / 120;
    let prev = null, maxSlide = 0, maxErr = 0, lifts = 0;
    const prevY = { L: 0, R: 0 };
    for (let i = 0; i <= Math.round(T * 120); i++) {
      const t = i * dt;
      tick(f, t, dt);
      f.bob = t;
      const pose = kyorugiPose(f, t, 0);
      rig.apply(pose);
      rig.group.updateMatrixWorld(true);
      for (const s of ['L', 'R']) {
        const ft = s === 'L' ? pose.footL : pose.footR;
        const ankle = wp(rig.legs[s].ankle);
        const err = Math.hypot(ankle.x - ft.x, ankle.z - ft.z, ankle.y - (ft.y + 0.075));
        if (err > maxErr) maxErr = err;
        const cur = { x: ft.x, y: ft.y, z: ft.z };
        if (prev && prev[s] && cur.y <= 0.0005 && prev[s].y <= 0.0005) {
          maxSlide = Math.max(maxSlide, Math.hypot(cur.x - prev[s].x, cur.z - prev[s].z));
        }
        if (cur.y > 0.012 && prevY[s] <= 0.012 && t > 1e-6) lifts++;
        prevY[s] = cur.y;
        if (!prev) prev = {};
        prev[s] = cur;
      }
    }
    return { maxSlide, maxErr, lifts };
  }

  // free movement in four directions + idle
  for (const [mx, mz, dur] of [[0, 0, 0.8], [0, 1, 1.2], [0, -1, 1.2], [1, 0, 1.2], [0.707, 0.707, 1.2]]) {
    const f = mk();
    const r = audit(f, dur, (f, t, dt) => {
      const l = Math.hypot(mx, mz) || 1;
      f.x += (mx / l) * 2.08 * dt;
      f.z += (mz / l) * 2.08 * dt;
    });
    assert.ok(r.maxSlide <= 1e-4, `自由移动 (${mx},${mz}) 滑步 ${r.maxSlide}`);
    assert.ok(r.maxErr <= 0.01, `自由移动 (${mx},${mz}) IK 误差 ${r.maxErr}`);
    if (mx || mz) assert.ok(r.lifts >= 6, `自由移动 (${mx},${mz}) 抬脚次数 ${r.lifts}`);
  }

  // scripted steps: both feet leave the ground, no sliding, root travels the full distance
  for (const id of Object.keys(STEPS)) {
    const S = STEPS[id];
    const f = mk();
    const a = (S.deg * Math.PI) / 180;
    const dx = Math.sin(a), dz = Math.cos(a);
    let started = false;
    const r = audit(f, 0.2 + S.travel + S.recover + 0.4, (f, t, dt) => {
      if (t >= 0.2 && !started) {
        started = true;
        f.step = { id, t: 0, dx, dz };
        if (S.swap) f.stance = -f.stance;
      }
      if (f.step) {
        const prevT = f.step.t;
        f.step.t += dt;
        const adv = S.dist * (stepEase(f.step.t / S.travel) - stepEase(prevT / S.travel));
        f.x += f.step.dx * adv;
        f.z += f.step.dz * adv;
        if (f.step.t >= S.travel + S.recover) f.step = null;
      }
    });
    assert.ok(r.maxSlide <= 1e-4, `步伐 ${id} 滑步 ${r.maxSlide}`);
    assert.ok(r.maxErr <= 0.01, `步伐 ${id} IK 误差 ${r.maxErr}`);
    assert.equal(r.lifts, 2, `步伐 ${id} 应为双脚各抬起一次，实际 ${r.lifts}`);
    assert.ok(Math.abs(f.x - dx * S.dist) < 1e-6 && Math.abs(f.z - dz * S.dist) < 1e-6, `步伐 ${id} 位移应为 ${S.dist}`);
  }

  // dash: both feet hop, no sliding
  {
    const f = mk();
    let started = false;
    const r = audit(f, 0.8, (f, t, dt) => {
      if (t >= 0.2 && !started) { started = true; f.dash = { t: 0, dx: 0, dz: 1 }; }
      if (f.dash) {
        f.dash.t += dt;
        const u = f.dash.t / 0.24;
        const sp = 7.2 * (1 - 0.55 * Math.min(1, Math.max(0, u)));
        f.z += f.dash.dz * sp * dt;
        if (f.dash.t >= 0.24) f.dash = null;
      }
    });
    assert.ok(r.maxSlide <= 1e-4, `冲刺滑步 ${r.maxSlide}`);
    assert.ok(r.maxErr <= 0.01, `冲刺 IK 误差 ${r.maxErr}`);
    assert.ok(r.lifts >= 4, `冲刺应抬脚 ≥4 次，实际 ${r.lifts}`);
  }
});

test('手部：四种手型显隐、手腕无 NaN、twist 绕前臂轴旋转、hogu 隐藏裸手', () => {
  const rig = new Fighter({ suit: 'dobok', color: 'red' });
  const base = readyStance(0, 0, 0);
  const mkState = (shapeL, shapeR, twistL = 0, twistR = 0) => ({
    ...base,
    handL: { pos: [0.20, 1.30, 0.52], elbow: [0.5, -0.8, -0.1], shape: shapeL, twist: twistL },
    handR: { pos: [-0.20, 1.30, 0.52], elbow: [-0.5, -0.8, -0.1], shape: shapeR, twist: twistR },
  });
  const shapeKeys = ['fist', 'knife', 'palm', 'spear'];
  assert.deepEqual(Object.keys(rig.arms.L.hands), shapeKeys);

  for (const shape of shapeKeys) {
    rig.apply(mkState(shape, 'fist'));
    rig.group.updateMatrixWorld(true);
    for (const side of ['L', 'R']) {
      const arm = rig.arms[side];
      const want = side === 'L' ? shape : 'fist';
      for (const k of shapeKeys) {
        assert.equal(arm.hands[k].visible, k === want, `${side} 手在 ${shape} 下 ${k}.visible`);
      }
      const q = arm.wrist.getWorldQuaternion(new THREE.Quaternion());
      assert.ok([q.x, q.y, q.z, q.w].every(Number.isFinite), `${side} 手腕四元数不得有 NaN`);
    }
  }

  // forearm horizontal forward: dorsal (local +Z) faces up at twist 0, and rotates ~90° about the forearm axis at twist π/2
  rig.apply(mkState('fist', 'fist', 0, 0));
  rig.group.updateMatrixWorld(true);
  const q0 = rig.arms.L.wrist.getWorldQuaternion(new THREE.Quaternion());
  const z0 = new THREE.Vector3(0, 0, 1).applyQuaternion(q0);
  const y0 = new THREE.Vector3(0, 1, 0).applyQuaternion(q0);
  const fore = wp(rig.arms.L.wrist).sub(wp(rig.arms.L.elbow)).normalize();
  assert.ok(z0.dot(UP) > 0.85, `正拳手背应朝上，实际 dot=${z0.dot(UP).toFixed(3)}`);
  assert.ok(y0.dot(fore) < -0.95, `手指应沿前臂向前，dot=${y0.dot(fore).toFixed(3)}`);

  rig.apply(mkState('fist', 'fist', Math.PI / 2, 0));
  rig.group.updateMatrixWorld(true);
  const q1 = rig.arms.L.wrist.getWorldQuaternion(new THREE.Quaternion());
  const z1 = new THREE.Vector3(0, 0, 1).applyQuaternion(q1);
  const twist = ang(z0, z1);
  assert.ok(Math.abs(twist - 90) < 8, `twist=π/2 应使手绕前臂轴转 90°，实际 ${twist.toFixed(1)}°`);
  assert.ok(Math.abs(z1.dot(fore)) < 0.15, 'twist 后手背方向应垂直前臂轴');

  // palm shape flexes the wrist (dorsal tilts back relative to fist)
  rig.apply(mkState('palm', 'fist', 0, 0));
  rig.group.updateMatrixWorld(true);
  const qp = rig.arms.L.wrist.getWorldQuaternion(new THREE.Quaternion());
  const zp = new THREE.Vector3(0, 0, 1).applyQuaternion(qp);
  const flex = ang(z0, zp);
  assert.ok(flex > 15 && flex < 40, `掌型手腕应背伸约 24°，实际 ${flex.toFixed(1)}°`);

  // hogu suit hides bare hands and shows glove / guard / gear / headgear / hogu
  rig.setSuit('hogu');
  rig.apply(mkState('knife', 'palm'));
  for (const side of ['L', 'R']) {
    const a = rig.arms[side], l = rig.legs[side];
    for (const k of shapeKeys) assert.equal(a.hands[k].visible, false);
    assert.equal(a.glove.visible, true);
    assert.equal(a.guard.visible, true);
    assert.equal(l.shinGuard.visible, true);
  }
  assert.equal(rig.hogu.visible, true);
  assert.equal(rig.headgear.visible, true);
  assert.equal(rig.skirt.visible, false);
  rig.setSuit('dobok');
  assert.equal(rig.skirt.visible, true);
  assert.equal(rig.hogu.visible, false);
});

test('手部最小可达距离：clampHandReach 把贴近肩部的手目标平滑推出到 HAND_MIN_REACH', () => {
  const pose = {
    pelvis: { y: 0.905, z: 0, pitch: 0, yaw: 0, roll: 0 },
    torso: { pitch: 0, yaw: 0, roll: 0 },
  };
  for (const side of ['L', 'R']) {
    const sh = shoulderLocal(pose, side);
    for (const off of [[0, 0, 0], [0.02, -0.03, 0.04], [0.004, 0, 0], [0.09, -0.05, 0.09]]) {
      const res = clampHandReach(pose, { pos: [sh[0] + off[0], sh[1] + off[1], sh[2] + off[2]] }, side);
      const d = Math.hypot(res.pos[0] - sh[0], res.pos[1] - sh[1], res.pos[2] - sh[2]);
      assert.ok(Math.abs(d - HAND_MIN_REACH) < 1e-6, `${side} 手目标应被推到 ${HAND_MIN_REACH} m，实际 ${d.toFixed(4)}`);
      if (Math.hypot(...off) < 0.06) {
        const sx = side === 'L' ? 1 : -1;
        assert.ok(res.pos[0] * sx > sh[0] * sx, `${side} 手应被推向身体外侧`);
      }
    }
    // pushing is continuous: a target just inside the limit moves only slightly
    const justIn = [sh[0], sh[1] - 0.19, sh[2]];
    const r1 = clampHandReach(pose, { pos: justIn }, side);
    const moved = Math.hypot(r1.pos[0] - justIn[0], r1.pos[1] - justIn[1], r1.pos[2] - justIn[2]);
    assert.ok(moved < 0.015, `${side} 临界目标应平滑微调，实际移动 ${moved.toFixed(4)} m`);
    // far enough targets are left untouched
    const far = [sh[0] + 0.1 * (side === 'L' ? 1 : -1), sh[1] - 0.2, sh[2] + 0.25];
    const res = clampHandReach(pose, { pos: far }, side);
    assert.deepEqual(res.pos, far);
  }
});

test('模型结构：手型/裙摆/护胫挂载正确，readyStance 下 IK 贴合且无 NaN', () => {
  const rig = new Fighter({ suit: 'dobok', color: 'red', belt: { color: '#161616', dan: 2 } });
  assert.equal(rig.skirt.children.length, 2, '裙摆含布面 + 下摆压边');
  for (const side of ['L', 'R']) {
    const l = rig.legs[side];
    // regression: shin guard used to be mounted on the ankle group (floating below the knee)
    assert.equal(l.shinGuard.parent, l.knee, '护胫应挂在膝关节段（小腿）上');
    assert.equal(l.knee.parent, l.hip);
    assert.equal(rig.arms[side].wrist.parent, rig.arms[side].elbow);
  }
  rig.apply(readyStance(0, 0, 0));
  rig.group.updateMatrixWorld(true);
  const m = rig.measure();
  assert.ok(Math.abs(m.ankleY.L - 0.075) < 0.002 && Math.abs(m.ankleY.R - 0.075) < 0.002, 'readyStance 双脚贴地');
  assert.ok(Math.abs(m.handW.L[0] - 0.13) < 0.01 && Math.abs(m.handW.L[2] - 0.215) < 0.01, 'readyStance 左拳到位');
  assert.ok(Math.abs(m.handW.R[0] + 0.13) < 0.01 && Math.abs(m.handW.R[2] - 0.215) < 0.01, 'readyStance 右拳到位');
  assert.ok(m.elbow.L > 30 && m.elbow.L < 160, `readyStance 肘角 ${m.elbow.L.toFixed(1)}°`);
  let nan = 0;
  rig.group.traverse((o) => {
    for (const v of o.matrixWorld.elements) if (!Number.isFinite(v)) nan++;
  });
  assert.equal(nan, 0, '世界矩阵不得含 NaN/Infinity');
});
