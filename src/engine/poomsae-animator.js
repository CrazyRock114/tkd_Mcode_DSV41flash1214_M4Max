// Turns a Taegeuk form definition into a keyframed 3D performance for the
// Fighter rig. Pure data (no three.js import) so it can be unit-tested in Node.
//
// Coordinate conventions (root-local): +X = athlete's left, +Y = up, +Z = front.
// yaw is always kept UNWRAPPED so 270-degree turns rotate the long way round.

import { TECHS, countLanes } from '../data/poomsae.js';
import { handsFor, guardHands, KICK_CODES, resolveHand, hipLocal } from './poses.js';
import { DIM, heelUpLift } from './dims.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeOut = (t) => { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); };
const easeIn = (t) => { t = clamp(t, 0, 1); return t * t; };
const EASES = { linear: (t) => clamp(t, 0, 1), smooth, out: easeOut, in: easeIn };

// ---------------------------------------------------------------- poses -----
const mkHand = (h) => {
  const o = {
    elbow: [h.elbow[0], h.elbow[1], h.elbow[2]],
    shape: h.shape || 'fist',
    twist: h.twist || 0,
  };
  if (h.rel) o.rel = [h.rel[0], h.rel[1], h.rel[2]];
  if (h.pos) o.pos = [h.pos[0], h.pos[1], h.pos[2]];
  if (!o.rel && !o.pos) o.rel = [0, -0.2, 0.2];
  return o;
};

// Resolve shoulder-relative hand targets (`rel`) against the finished pose.
function resolvePoseHands(pose) {
  const L = resolveHand(pose, pose.handL, 'L');
  const R = resolveHand(pose, pose.handR, 'R');
  pose.handL = { ...pose.handL, pos: L.pos };
  pose.handR = { ...pose.handR, pos: R.pos };
  return pose;
}

function guardPoseHands() {
  const g = guardHands();
  return { L: mkHand(g.L), R: mkHand(g.R) };
}

export function clonePose(p) {
  return {
    root: { ...p.root },
    pelvis: { ...p.pelvis },
    torso: { ...p.torso },
    head: { ...p.head },
    footL: { ...p.footL, pole: [...p.footL.pole] },
    footR: { ...p.footR, pole: [...p.footR.pole] },
    handL: mkHand(p.handL),
    handR: mkHand(p.handR),
  };
}

const _lerp3 = (a, b, t, out) => {
  out[0] = lerp(a[0], b[0], t); out[1] = lerp(a[1], b[1], t); out[2] = lerp(a[2], b[2], t);
  return out;
};

function lerpHand(a, b, t) {
  const o = {
    elbow: _lerp3(a.elbow, b.elbow, t, [0, 0, 0]),
    twist: lerp(a.twist || 0, b.twist || 0, t),
    shape: t >= 0.5 ? b.shape : a.shape,
  };
  if (a.rel && b.rel) o.rel = _lerp3(a.rel, b.rel, t, [0, 0, 0]);
  else o.pos = _lerp3(a.pos, b.pos, t, [0, 0, 0]);
  return o;
}

export function lerpPose(a, b, t) {
  const out = {
    root: { x: lerp(a.root.x, b.root.x, t), z: lerp(a.root.z, b.root.z, t), y: lerp(a.root.y || 0, b.root.y || 0, t), yaw: lerp(a.root.yaw, b.root.yaw, t) },
    pelvis: { y: lerp(a.pelvis.y, b.pelvis.y, t), z: lerp(a.pelvis.z, b.pelvis.z, t), pitch: lerp(a.pelvis.pitch || 0, b.pelvis.pitch || 0, t), yaw: lerp(a.pelvis.yaw || 0, b.pelvis.yaw || 0, t), roll: lerp(a.pelvis.roll || 0, b.pelvis.roll || 0, t) },
    torso: { pitch: lerp(a.torso.pitch || 0, b.torso.pitch || 0, t), yaw: lerp(a.torso.yaw || 0, b.torso.yaw || 0, t), roll: lerp(a.torso.roll || 0, b.torso.roll || 0, t) },
    head: { yaw: lerp(a.head.yaw || 0, b.head.yaw || 0, t), pitch: lerp(a.head.pitch || 0, b.head.pitch || 0, t) },
    footL: {
      x: lerp(a.footL.x, b.footL.x, t), y: lerp(a.footL.y || 0, b.footL.y || 0, t), z: lerp(a.footL.z, b.footL.z, t),
      yaw: lerp(a.footL.yaw, b.footL.yaw, t), pitch: lerp(a.footL.pitch || 0, b.footL.pitch || 0, t), roll: lerp(a.footL.roll || 0, b.footL.roll || 0, t),
      pole: _lerp3(a.footL.pole, b.footL.pole, t, [0, 0, 0]),
    },
    footR: {
      x: lerp(a.footR.x, b.footR.x, t), y: lerp(a.footR.y || 0, b.footR.y || 0, t), z: lerp(a.footR.z, b.footR.z, t),
      yaw: lerp(a.footR.yaw, b.footR.yaw, t), pitch: lerp(a.footR.pitch || 0, b.footR.pitch || 0, t), roll: lerp(a.footR.roll || 0, b.footR.roll || 0, t),
      pole: _lerp3(a.footR.pole, b.footR.pole, t, [0, 0, 0]),
    },
    handL: lerpHand(a.handL, b.handL, t),
    handR: lerpHand(a.handR, b.handR, t),
  };
  return resolvePoseHands(out);
}

// ------------------------------------------------------------- stances -----
// Local foot specs relative to the root (origin = floor projection of hips).
//   front / rear : the two feet of a long stance (front = side with `side`)
//   L / R        : explicit left/right feet for square stances
// Stance geometry is calibrated against the rig in dims.js (thigh = shin = 0.44):
//   walking  : both legs nearly straight (knee ~165°), short step
//   front    : rear leg straight (~167°), front knee bent (~121°, knee over toes)
//   back     : rear knee bent more (~115°) carrying ~70 % of the weight, rear foot ~83° out
//   tiger    : front foot only the ball on the floor (heel lifted via heelUpLift), ~90 % on rear leg
//   kkoa     : rear leg crossed behind, heel lifted, knees bent ~125°
//   horse    : low wide stance, knees ~102° pushed outward
//   closed / parallel : legs straight (knee ~167°), feet together / shoulder width
const STANCE_DEFS = {
  walking: (f) => ({
    front: { lx: f * 0.05, lz: 0.34, yawRel: 0 },
    rear: { lx: -f * 0.05, lz: -0.30, yawRel: -f * 0.42 },
    py: 0.905, pz: 0.02, tPitch: 0.02,
  }),
  front: (f) => ({
    front: { lx: f * 0.035, lz: 0.44, yawRel: 0 },
    rear: { lx: -f * 0.055, lz: -0.435, yawRel: -f * 0.55 },
    py: 0.78, pz: 0.106, tPitch: 0.06,
  }),
  back: (f) => ({
    front: { lx: f * 0.035, lz: 0.38, yawRel: 0 },
    rear: { lx: -f * 0.085, lz: -0.30, yawRel: -f * 1.45 },
    py: 0.782, pz: -0.02, tPitch: 0.03,
  }),
  tiger: (f) => ({
    front: { lx: f * 0.03, lz: 0.30, yawRel: 0, pitch: 0.44, ly: heelUpLift(0.44) },
    rear: { lx: -f * 0.07, lz: -0.30, yawRel: -f * 1.15 },
    py: 0.80, pz: -0.06, tPitch: 0.04,
  }),
  kkoa: (f) => ({
    front: { lx: f * 0.07, lz: 0.26, yawRel: 0 },
    rear: { lx: f * 0.17, lz: -0.28, yawRel: -f * 0.55, ly: heelUpLift(0.28), pitch: 0.28 },
    py: 0.82, pz: -0.02, tPitch: 0.04,
  }),
  horse: () => ({
    L: { lx: 0.30, lz: 0.0, yawRel: 0.30, pole: [0.82, 0.05, 0.5] },
    R: { lx: -0.30, lz: 0.0, yawRel: -0.30, pole: [-0.82, 0.05, 0.5] },
    py: 0.745, pz: 0, tPitch: 0.04,
  }),
  closed: () => ({
    L: { lx: 0.058, lz: 0.0, yawRel: 0.08 },
    R: { lx: -0.058, lz: 0.0, yawRel: -0.08 },
    py: 0.968, pz: 0, tPitch: 0.01,
  }),
  parallel: () => ({
    L: { lx: 0.135, lz: 0.0, yawRel: 0.10 },
    R: { lx: -0.135, lz: 0.0, yawRel: -0.10 },
    py: 0.968, pz: 0, tPitch: 0.02,
  }),
};

export function localToWorld(x, z, yaw, lx, lz) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: x + lx * c + lz * s, z: z - lx * s + lz * c };
}

function stanceFeetLocal(stance, side) {
  const f = side === 'L' ? 1 : -1;
  const d = (STANCE_DEFS[stance] || STANCE_DEFS.parallel)(f);
  const prep = (o) => ({ lx: o.lx, lz: o.lz, ly: o.ly || 0, yawRel: o.yawRel || 0, pitch: o.pitch || 0, pole: o.pole || null });
  let L, R;
  if (d.front) {
    if (side === 'L') { L = prep(d.front); R = prep(d.rear); }
    else { R = prep(d.front); L = prep(d.rear); }
  } else { L = prep(d.L); R = prep(d.R); }
  return { L, R, py: d.py, pz: d.pz, tPitch: d.tPitch || 0.02 };
}

// Rotate a root-local pole vector about +Y (same handedness as localToWorld).
function rotPole(v, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}

export function basePose(stance, side, x, z, yaw, hands) {
  const sf = stanceFeetLocal(stance, side);
  const g = hands ? { L: mkHand(hands.L), R: mkHand(hands.R) } : guardPoseHands();
  const mkFoot = (sp, sx) => {
    const w = localToWorld(x, z, yaw, sp.lx, sp.lz);
    // Default knee direction: slightly outward of the foot, then turned with the
    // foot's own yaw so the knee tracks the toes in turned-out stances.
    const pl = sp.pole || rotPole([sx * 0.25, 0, 1], sp.yawRel || 0);
    return { x: w.x, y: sp.ly, z: w.z, yaw: yaw + sp.yawRel, pitch: sp.pitch, roll: 0, pole: [pl[0], pl[1], pl[2]] };
  };
  return resolvePoseHands({
    root: { x, z, y: 0, yaw },
    pelvis: { y: sf.py, z: sf.pz, pitch: 0, yaw: 0, roll: 0 },
    torso: { pitch: sf.tPitch, yaw: 0, roll: 0 },
    head: { yaw: 0, pitch: 0 },
    footL: mkFoot(sf.L, 1),
    footR: mkFoot(sf.R, -1),
    handL: g.L,
    handR: g.R,
  });
}

export function readyPose(x = 0, z = 0, yaw = 0) {
  const p = basePose('parallel', 'L', x, z, yaw);
  p.pelvis.y = 0.962;
  p.torso.pitch = 0.02;
  p.handL = { rel: [-0.115, -0.30, 0.24], elbow: [0.6, -0.75, -0.25], shape: 'fist', twist: 0 };
  p.handR = { rel: [0.115, -0.30, 0.24], elbow: [-0.6, -0.75, -0.25], shape: 'fist', twist: 0 };
  return resolvePoseHands(p);
}

// Apply a technique's hand targets + torso extras onto a pose.
function applyPart(pose, code, hand, phase, baseTorsoPitch) {
  const hf = handsFor(code, hand, phase);
  if (!hf) return pose;
  if (hf.softOther) {
    if (hand === 'L' && hf.L) pose.handL = mkHand(hf.L);
    if (hand === 'R' && hf.R) pose.handR = mkHand(hf.R);
  } else {
    if (hf.L) pose.handL = mkHand(hf.L);
    if (hf.R) pose.handR = mkHand(hf.R);
  }
  const ex = hf.extra || {};
  if (ex.torsoYaw !== undefined) pose.torso.yaw = ex.torsoYaw;
  if (ex.pelvisYaw !== undefined) pose.pelvis.yaw = ex.pelvisYaw;
  if (ex.headYaw !== undefined) pose.head.yaw = ex.headYaw;
  pose.torso.pitch = baseTorsoPitch + (ex.torsoPitch || 0);
  if (ex.headPitch !== undefined) pose.head.pitch = ex.headPitch;
  return resolvePoseHands(pose);
}

// ------------------------------------------------------------- kicks -------
// Foot targets are authored RELATIVE TO THE KICKING HIP JOINT (`rel` =
// [side, up, forward] in metres, in the untwisted stance frame). Leg length is
// 0.88 m (thigh 0.44 + shin 0.44); every extension keeps d ≈ 0.86-0.876 so the
// leg is straight (knee ≈ 160-170°) without ever clipping the IK reach.
// Poles are authored in the BASE (untwisted stance) frame as the approximate
// THIGH direction (hip → knee) at chamber / extension: [outward * legS, up,
// forward]. solveIK() projects it perpendicular to the hip→ankle axis, which
// equals the true knee offset direction for a folded leg and stays well
// conditioned for a straight one (where the knee offset is tiny anyway).
// placeKickFoot() converts them into the twisted root frame apply() expects;
// before this the pole was applied un-rotated, so twisting kicks (yeop /
// dollyeo / huryeo / pyojeok) had their knee rotated by up to 90° and flipped.
const KICK_SPEC = {
  apchagi: {
    tw: 0, lean: -0.10, lift: 0.01,
    ch: { rel: [0.02, -0.42, 0.44], pitch: 0.55, poleX: 0.05, poleY: 0.30, poleZ: 0.95 },
    ex: { rel: [0.00, 0.36, 0.80], pitch: 0.95, poleX: 0.05, poleY: 0.45, poleZ: 0.90 },
  },
  // B7: keyed by the project-wide technique code 'ttwieo-ap' (was 'ttwieoap',
  // which made the single-kick lookup fall back to apchagi).
  'ttwieo-ap': {
    tw: 0, lean: -0.12, lift: 0.0,
    ch: { rel: [0.02, -0.40, 0.44], pitch: 0.55, poleX: 0.05, poleY: 0.30, poleZ: 0.95 },
    ex: { rel: [0.00, 0.55, 0.68], pitch: 0.95, poleX: 0.05, poleY: 0.55, poleZ: 0.83 },
  },
  yeopchagi: {
    tw: 1.57, lean: -0.04, roll: 0.42, lift: 0.0,
    ch: { rel: [0.18, -0.25, 0.42], pitch: 0.05, roll: 0.5, poleX: 0.75, poleY: 0.35, poleZ: 0.55 },
    ex: { rel: [0.06, 0.30, 0.82], pitch: 0.08, roll: 1.35, poleX: 0.15, poleY: 0.50, poleZ: 0.85 },
  },
  dollyeochagi: {
    tw: 1.0, lean: -0.16, roll: 0.16, lift: 0.02,
    ch: { rel: [0.34, -0.10, 0.40], pitch: 0.5, poleX: 0.60, poleY: 0.45, poleZ: 0.66 },
    ex: { rel: [-0.10, 0.35, 0.795], pitch: 1.15, roll: 0.35, poleX: 0.05, poleY: 0.45, poleZ: 0.89 },
  },
  naeryeochagi: {
    tw: 0, lean: -0.04, lift: 0.01,
    ch: { rel: [0.00, 0.78, 0.34], pitch: -0.25, poleX: 0.02, poleY: 0.95, poleZ: 0.30 },
    ex: { rel: [0.00, 0.42, 0.765], pitch: -0.10, poleX: 0.02, poleY: 0.50, poleZ: 0.87 },
  },
  dwichagi: {
    tw: 1.57, lean: 0.10, roll: 0.15, lift: 0.02,
    ch: { rel: [0.16, -0.20, 0.44], pitch: 0.3, poleX: 0.45, poleY: 0.35, poleZ: 0.82 },
    ex: { rel: [0.04, 0.26, 0.835], pitch: 0.3, roll: 0.5, poleX: 0.05, poleY: 0.32, poleZ: 0.95 },
  },
  huryeochagi: {
    tw: 1.15, lean: -0.10, roll: 0.20, lift: 0.02,
    ch: { rel: [0.30, -0.12, 0.42], pitch: 0.2, poleX: 0.55, poleY: 0.40, poleZ: 0.73 },
    ex: { rel: [0.12, 0.35, 0.79], pitch: 0.9, roll: 0.6, poleX: 0.15, poleY: 0.42, poleZ: 0.89 },
  },
  mureup: {
    tw: 0, lean: 0.06, lift: 0.10,
    ch: { rel: [0.03, -0.34, 0.28], pitch: 0.35, poleX: 0.05, poleY: 0.45, poleZ: 0.89 },
    ex: { rel: [0.00, -0.28, 0.44], pitch: 0.5, poleX: 0.04, poleY: 0.30, poleZ: 0.95 },
  },
  pyojeok: {
    tw: 1.1, lean: -0.12, roll: 0.52, lift: 0.03,
    ch: { rel: [0.20, -0.26, 0.40], pitch: 0.05, poleX: 0.62, poleY: 0.38, poleZ: 0.69 },
    ex: { rel: [0.04, 0.62, 0.615], pitch: 0.08, roll: 1.3, poleX: 0.15, poleY: 0.72, poleZ: 0.67 },
  },
};

// Legacy root-relative placement (used only where an explicit absolute target is needed).
function kickFoot(legS, yaw, rx, rz, rootY, o) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const lx = Math.cos(yaw), lz = -Math.sin(yaw);
  return {
    x: rx + fx * o.f + lx * o.s * legS,
    y: (o.y || 0) + rootY,
    z: rz + fz * o.f + lz * o.s * legS,
    yaw: yaw + (o.yaw || 0),
    pitch: o.pitch || 0,
    roll: (o.roll || 0) * legS,
    pole: [legS * (o.poleX ?? 0.15), o.poleY ?? 0.2, o.poleZ ?? 1],
  };
}

// Place a kicking foot hip-relative to a finished pose. `pose` carries the
// twisted root yaw (for the hip position); `baseYaw` is the untwisted stance
// yaw so the kick itself travels toward the intended target.
function placeKickFoot(pose, baseYaw, legS, o) {
  const hip = hipLocal(pose, legS);
  const hw = localToWorld(pose.root.x, pose.root.z, pose.root.yaw, hip[0], hip[2]);
  const dw = localToWorld(0, 0, baseYaw, o.rel[0] * legS, o.rel[2]);
  // Author the knee hint in the base frame, then express it in the twisted
  // root frame (apply() rotates foot.pole by the root yaw).
  const twist = pose.root.yaw - baseYaw;
  const poleBase = [legS * (o.poleX ?? 0.12), o.poleY ?? 0.60, o.poleZ ?? 0.80];
  return {
    x: hw.x + dw.x,
    y: hip[1] + o.rel[1] - DIM.ANKLE_H,
    z: hw.z + dw.z,
    yaw: baseYaw + (o.yaw || 0),
    pitch: o.pitch || 0,
    roll: (o.roll || 0) * legS,
    pole: rotPole(poleBase, -twist),
  };
}

// ---------------------------------------------------------- count build -----
function handPose(base, code, hand, phase, fromPose) {
  const p = clonePose(base);
  if (fromPose) {
    p.handL = mkHand(fromPose.handL);
    p.handR = mkHand(fromPose.handR);
  }
  applyPart(p, code, hand, phase, base.torso.pitch);
  return p;
}

function buildCount(ct, prev, cur, index) {
  const parts = ct.parts || [];
  const kicks = parts.filter((p) => KICK_CODES.has(p[0]));
  const handParts = parts.filter((p) => !KICK_CODES.has(p[0]));
  const turn = ct.turn || 0;
  const yaw0 = cur.yaw, yaw1 = yaw0 + turn * DEG;
  const x0 = cur.x, z0 = cur.z;
  const x1 = x0 + Math.sin(yaw1) * (ct.adv || 0);
  const z1 = z0 + Math.cos(yaw1) * (ct.adv || 0);
  const isKickOnly = ct.stance === 'kick';
  const nK = kicks.length, nH = handParts.length;
  const delayed = nK > 0 && turn !== 0 && !isKickOnly;

  // ----- duration -----
  let dur = 0.96 + 0.44 * Math.max(0, parts.length - 1) + (turn !== 0 ? 0.14 : 0);
  if (nK > 1) dur += 0.24;
  if (delayed) dur += 0.36;
  if (isKickOnly) dur = 1.5;
  dur = clamp(dur, 0.85, 3.0);

  // ----- kick schedule -----
  let uCh = 0.20, uImp = 0.31, uRt = 0.44, uLand = 0.56;
  let kickImpTimes = [uImp];
  let kickMode = nK > 0 ? 'single' : 'none';
  if (isKickOnly) { uCh = 0.30; uImp = 0.44; uRt = 0.60; uLand = 0.80; kickImpTimes = [0.44]; }
  if (nK === 1 && kicks[0][0] === 'ttwieo-ap') { uCh = 0.26; uImp = 0.38; uRt = 0.48; uLand = 0.62; kickImpTimes = [0.38]; }
  if (nK === 1 && kicks[0][0] === 'dubaldangseong') {
    kickMode = 'double'; uCh = 0.16; uImp = 0.36; uRt = 0.46; uLand = 0.60; kickImpTimes = [0.26, 0.36];
  }
  if (nK >= 2) { // two separate kicks (e.g. front kick + jumping front kick)
    kickMode = 'two'; uCh = 0.12; uImp = 0.46; uRt = 0.54; uLand = 0.64; kickImpTimes = [0.21, 0.46];
  }

  // ----- root window -----
  let rw0, rw1;
  if (nK > 0) {
    if (isKickOnly) { rw0 = 0.90; rw1 = 0.95; }
    else if (delayed) { rw0 = uRt - 0.02; rw1 = 0.70; }
    else { rw0 = 0.03; rw1 = Math.max(uLand - 0.02, 0.3); }
  } else { rw0 = 0.04; rw1 = 0.48; }

  // ----- hands schedule -----
  let hs = 0.20, he = 0.95;
  if (nK > 0) { hs = delayed ? 0.60 : Math.min(uLand - 0.01, 0.60); he = delayed ? 0.97 : 0.96; }
  const handSlots = [];
  if (nH > 0) {
    const slotW = (he - hs) / nH;
    const chFrac = nH === 1 ? 0.42 : 0.38;
    const stFrac = 0.44;
    for (let k = 0; k < nH; k++) {
      const s0 = hs + k * slotW;
      handSlots.push({ s0, uChEnd: s0 + slotW * chFrac, uFin: s0 + slotW * (chFrac + stFrac), end: s0 + slotW });
    }
  }

  // ----- end-of-count base pose -----
  let endBase;
  if (isKickOnly) {
    const kickSide = kicks[0][1];
    const suppSide = kickSide === 'L' ? 'R' : 'L';
    const legS = kickSide === 'L' ? 1 : -1;
    const sfk = suppSide === 'L' ? 'footL' : 'footR';
    const kfk = kickSide === 'L' ? 'footL' : 'footR';
    const sf = { ...prev[sfk], pole: [...prev[sfk].pole] };
    let dx = sf.x - x1, dz = sf.z - z1;
    const dd = Math.hypot(dx, dz);
    if (dd > 0.30) { sf.x = x1 + (dx / dd) * 0.30; sf.z = z1 + (dz / dd) * 0.30; }
    sf.y = 0; sf.pitch = 0; sf.roll = 0;
    const fx = Math.sin(yaw1), fz = Math.cos(yaw1), lx = Math.cos(yaw1), lz = -Math.sin(yaw1);
    const kf = {
      x: sf.x - fx * 0.20 + lx * legS * 0.10, y: 0, z: sf.z - fz * 0.20 + lz * legS * 0.10,
      yaw: yaw1 + legS * 0.12, pitch: 0, roll: 0, pole: [legS * 0.25, 0, 1],
    };
    const g = guardPoseHands();
    endBase = {
      root: { x: x1, z: z1, y: 0, yaw: yaw1 },
      pelvis: { y: 0.905, z: 0, pitch: 0, yaw: 0, roll: 0 },
      torso: { pitch: 0.03, yaw: 0, roll: 0 },
      head: { yaw: 0, pitch: 0 },
      footL: null, footR: null, handL: g.L, handR: g.R,
    };
    endBase[kfk] = kf;
    endBase[sfk] = sf;
    resolvePoseHands(endBase);
  } else {
    endBase = basePose(ct.stance, ct.side, x1, z1, yaw1);
  }

  // ----- key list -----
  const keys = [];
  const addKey = (u, pose, ease = 'smooth') => {
    u = clamp(u, 0, 1);
    if (keys.length) {
      const lastU = keys[keys.length - 1].u;
      if (u <= lastU + 1e-4) {
        if (u >= 0.995 && lastU >= 0.995) { keys[keys.length - 1] = { u: 1, pose, ease }; return; }
        return;
      }
    }
    keys.push({ u, pose, ease });
  };
  addKey(0, clonePose(prev), 'linear');

  const sRootAt = (u) => smooth((u - rw0) / Math.max(1e-4, rw1 - rw0));
  const rootAt = (u) => {
    const s = sRootAt(u);
    return { x: lerp(x0, x1, s), z: lerp(z0, z1, s), yaw: lerp(yaw0, yaw1, s), s };
  };
  const footAt = (u, fk) => {
    const s = sRootAt(u);
    const a = prev[fk], b = endBase[fk];
    return {
      x: lerp(a.x, b.x, s), y: lerp(a.y || 0, b.y || 0, s), z: lerp(a.z, b.z, s),
      yaw: lerp(a.yaw, b.yaw, s), pitch: lerp(a.pitch || 0, b.pitch || 0, s), roll: lerp(a.roll || 0, b.roll || 0, s),
      pole: [lerp(a.pole[0], b.pole[0], s), lerp(a.pole[1], b.pole[1], s), lerp(a.pole[2], b.pole[2], s)],
    };
  };
  const bodyAt = (u, adj = {}) => {
    const r = rootAt(u), s = r.s;
    const g = guardPoseHands();
    const twist = adj.twist || 0;
    return resolvePoseHands({
      root: { x: r.x, z: r.z, y: adj.rootY || 0, yaw: r.yaw + twist },
      pelvis: {
        y: lerp(prev.pelvis.y, endBase.pelvis.y, s) + (adj.py || 0),
        z: lerp(prev.pelvis.z, endBase.pelvis.z, s),
        pitch: adj.ppitch || 0, yaw: adj.pyaw || 0, roll: (adj.roll || 0) * 0.55,
      },
      torso: {
        pitch: lerp(prev.torso.pitch, endBase.torso.pitch, s) + (adj.tpitch || 0),
        yaw: adj.tyaw || 0, roll: (adj.roll || 0) * 0.45,
      },
      head: { yaw: adj.hyaw || 0, pitch: adj.hpitch || 0 },
      footL: adj.footL || footAt(u, 'footL'),
      footR: adj.footR || footAt(u, 'footR'),
      handL: adj.handL || g.L,
      handR: adj.handR || g.R,
    });
  };

  const events = []; // audio / fx cues within the count (u-space)
  const pushEv = (u, type, code) => events.push({ u, type, code });

  // ----- kick keys -----
  if (nK > 0) {
    // keep the previous hands at the start of the wind-up; guard is reached by the chamber key
    addKey(0.03, bodyAt(0.03, { handL: mkHand(prev.handL), handR: mkHand(prev.handR) }), 'smooth');
    if (kickMode === 'single' || isKickOnly) {
      const code = kicks[0][0];
      const leg = kicks[0][1];
      const legS = leg === 'L' ? 1 : -1;
      const spec = KICK_SPEC[code] || KICK_SPEC.apchagi;
      const tw = -spec.tw * legS;
      const rollAmt = (spec.roll || 0) * legS;
      const kfk = leg === 'L' ? 'footL' : 'footR';
      const sfk = leg === 'L' ? 'footR' : 'footL';
      // B7: jumping front kick lifts the root and the support foot off the floor
      // (same jump profile as the second kick of the 'two' branch below).
      const jumpKick = code === 'ttwieo-ap';
      const kickKey = (u, phase, k, ease, rootY = 0) => {
        const r = rootAt(u);
        const baseYaw = r.yaw;
        const sf = footAt(u, sfk);
        sf.yaw += tw * k * 0.7;
        const adj = {
          twist: tw * k, roll: rollAmt * k, tpitch: spec.lean * k, py: (spec.lift || 0) * k,
          rootY, ease,
        };
        adj[kfk] = { x: r.x, y: 0, z: r.z, yaw: baseYaw, pitch: 0, roll: 0, pole: [0, 0, 1] };
        if (jumpKick) {
          adj[sfk] = {
            ...endBase[sfk], y: 0.30 * k + rootY * 0.9,
            yaw: endBase[sfk].yaw + tw * k * 0.7,
            pole: [endBase[sfk].pole[0], 0.3, endBase[sfk].pole[2]], pitch: 0.45,
          };
        } else {
          adj[sfk] = isKickOnly ? { ...endBase[sfk], yaw: endBase[sfk].yaw + tw * k * 0.7, pole: [...endBase[sfk].pole] } : sf;
        }
        const pose = bodyAt(u, adj);
        const o = spec[phase];
        pose[kfk] = o.rel ? placeKickFoot(pose, baseYaw, legS, o) : kickFoot(legS, baseYaw, r.x, r.z, rootY, o);
        return pose;
      };
      addKey(uCh, kickKey(uCh, 'ch', 0.55, 'smooth', jumpKick ? 0.14 : 0), 'smooth');
      pushEv(uCh, 'chamber', code);
      addKey(uImp, kickKey(uImp, 'ex', 1, 'out', jumpKick ? 0.26 : 0), 'out');
      pushEv(uImp, 'kick', code);
      addKey(uRt, kickKey(uRt, 'ch', 0.45, 'smooth', jumpKick ? 0.08 : 0), 'smooth');
      addKey(uLand, clonePose(endBase), 'smooth');
    } else if (kickMode === 'double') {
      // Double front kick (두발당성차기): jump, right leg then left leg.
      const jY = 0.30;
      const mk = (u, rootY, oR, oL, ease) => {
        const r = rootAt(u);
        const adj = { rootY, ease, tpitch: -0.10, roll: 0 };
        const pose = bodyAt(u, adj);
        if (oR) adj.footR = oR.rel ? placeKickFoot(pose, r.yaw, -1, oR) : kickFoot(-1, r.yaw, r.x, r.z, rootY, oR);
        if (oL) adj.footL = oL.rel ? placeKickFoot(pose, r.yaw, 1, oL) : kickFoot(1, r.yaw, r.x, r.z, rootY, oL);
        return bodyAt(u, adj);
      };
      const tuck = { rel: [0.04, -0.38, 0.42], pitch: 0.5, poleX: 0.06, poleY: 0.35, poleZ: 0.93 };
      const chO = { rel: [0.03, -0.40, 0.42], pitch: 0.5, poleX: 0.06, poleY: 0.35, poleZ: 0.93 };
      addKey(0.16, mk(0.16, 0.14, { rel: [0.03, -0.36, 0.42], pitch: 0.5 }, { rel: [0.03, -0.38, 0.42], pitch: 0.5 }), 'smooth');
      pushEv(0.16, 'chamber', 'dubaldangseong');
      addKey(0.26, mk(0.26, jY, KICK_SPEC.apchagi.ex, tuck, 'out'), 'out');
      pushEv(0.26, 'kick', 'dubaldangseong');
      addKey(0.36, mk(0.36, jY, tuck, KICK_SPEC.apchagi.ex, 'out'), 'out');
      pushEv(0.36, 'kick', 'dubaldangseong');
      addKey(0.46, mk(0.46, 0.15, chO, chO), 'smooth');
      addKey(uLand, clonePose(endBase), 'smooth');
    } else if (kickMode === 'two') {
      // front kick with first leg, then jumping front kick with the other leg.
      const c1 = kicks[0][0], leg1 = kicks[0][1];
      const c2 = kicks[1][0], leg2 = kicks[1][1];
      const s1 = KICK_SPEC[c1] || KICK_SPEC.apchagi;
      const s2 = KICK_SPEC[c2] || KICK_SPEC['ttwieo-ap'];
      const l1 = leg1 === 'L' ? 1 : -1, l2 = leg2 === 'L' ? 1 : -1;
      const fk1 = leg1 === 'L' ? 'footL' : 'footR', sk1 = leg1 === 'L' ? 'footR' : 'footL';
      const fk2 = leg2 === 'L' ? 'footL' : 'footR', sk2 = leg2 === 'L' ? 'footR' : 'footL';
      const k1 = (u, phase, k, ease) => {
        const r = rootAt(u);
        const adj = { tpitch: s1.lean * k, ease };
        const sf = footAt(u, sk1);
        sf.yaw += (leg1 === 'L' ? -1 : 1) * s1.tw * k * 0.7;
        adj[sk1] = sf;
        adj[fk1] = { x: r.x, y: 0, z: r.z, yaw: r.yaw, pitch: 0, roll: 0, pole: [0, 0, 1] };
        const pose = bodyAt(u, adj);
        const o = s1[phase];
        pose[fk1] = o.rel ? placeKickFoot(pose, r.yaw, l1, o) : kickFoot(l1, r.yaw, r.x, r.z, 0, o);
        return pose;
      };
      addKey(0.12, k1(0.12, 'ch', 0.55, 'smooth'), 'smooth');
      pushEv(0.12, 'chamber', c1);
      addKey(0.21, k1(0.21, 'ex', 1, 'out'), 'out');
      pushEv(0.21, 'kick', c1);
      addKey(0.28, k1(0.28, 'ch', 0.45, 'smooth'), 'smooth');
      // jump: both feet off the ground
      const k2 = (u, phase, k, rootY, ease) => {
        const r = rootAt(u);
        const adj = { tpitch: s2.lean * k, rootY, ease };
        const sup = footAt(u, sk2);
        adj[sk2] = { ...sup, y: 0.30 + rootY * 0.9, pole: [sup.pole[0], 0.3, sup.pole[2]], pitch: 0.45 };
        adj[fk2] = { x: r.x, y: 0, z: r.z, yaw: r.yaw, pitch: 0, roll: 0, pole: [0, 0, 1] };
        const pose = bodyAt(u, adj);
        const o = s2[phase];
        pose[fk2] = o.rel ? placeKickFoot(pose, r.yaw, l2, o) : kickFoot(l2, r.yaw, r.x, r.z, rootY, o);
        return pose;
      };
      addKey(0.36, k2(0.36, 'ch', 0.5, 0.14, 'smooth'), 'smooth');
      pushEv(0.36, 'chamber', c2);
      addKey(0.46, k2(0.46, 'ex', 1, 0.26, 'out'), 'out');
      pushEv(0.46, 'kick', c2);
      addKey(0.54, k2(0.54, 'ch', 0.4, 0.08, 'smooth'), 'smooth');
      addKey(uLand, clonePose(endBase), 'smooth');
    }
  }

  // ----- hand keys -----
  let lastFin = null;
  if (nH > 0) {
    for (let k = 0; k < nH; k++) {
      const [code, hand] = handParts[k];
      const sl = handSlots[k];
      const chP = handPose(endBase, code, hand, 'ch', lastFin);
      addKey(sl.uChEnd, chP, 'smooth');
      pushEv(sl.uChEnd, 'chamber', code);
      const finP = handPose(endBase, code, hand, 'fin', chP);
      addKey(sl.uFin, finP, 'out');
      pushEv(sl.uFin, 'hit', code);
      lastFin = finP;
    }
    addKey(1.0, clonePose(lastFin), 'linear');
  } else if (nK > 0) {
    addKey(1.0, clonePose(endBase), 'linear');
  } else {
    // stance-only count (e.g. 모아서기 / 모듬발): step into the new stance when the feet move
    const moved = ['footL', 'footR'].some((fk) => Math.hypot(prev[fk].x - endBase[fk].x, prev[fk].z - endBase[fk].z) > 0.02);
    if (moved) {
      addKey(0.55, clonePose(endBase), 'smooth');
      addKey(1.0, clonePose(endBase), 'linear');
    } else {
      addKey(1.0, clonePose(prev), 'linear');
    }
  }

  // ----- required lanes + impact times -----
  const lanes = countLanes(ct);
  const laneU = {};
  const lastImpactU = handParts.length ? handSlots[handParts.length - 1].uFin : kickImpTimes[kickImpTimes.length - 1];
  for (const lane of lanes) {
    if (lane === 'kick') laneU.kick = kickImpTimes[kickImpTimes.length - 1];
    else if (lane === 'kihap') laneU.kihap = lastImpactU; // shout lands with the final technique
    else {
      let u = null;
      for (let k = 0; k < nH; k++) {
        if (TECHS[handParts[k][0]].lane === lane) u = handSlots[k].uFin;
      }
      laneU[lane] = u ?? 0.6;
    }
  }
  const hits = lanes.map((lane) => ({ lane, u: laneU[lane] }));

  const endPose = clonePose(keys[keys.length - 1].pose);
  return {
    index, count: ct, dur, keys, events, hits,
    startPose: clonePose(prev), endPose,
    end: { x: x1, z: z1, yaw: yaw1 },
  };
}

// ------------------------------------------------------------- timeline -----
function sampleKeys(keys, u) {
  if (u <= keys[0].u) return clonePose(keys[0].pose);
  const last = keys[keys.length - 1];
  if (u >= last.u) return clonePose(last.pose);
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].u < u) i++;
  const a = keys[i], b = keys[i + 1];
  const raw = (u - a.u) / Math.max(1e-6, b.u - a.u);
  const e = (EASES[b.ease] || smooth)(raw);
  return lerpPose(a.pose, b.pose, e);
}

export function buildTimeline(form) {
  const counts = [];
  let prev = readyPose(0, 0, 0);
  let cur = { x: 0, z: 0, yaw: 0 };
  let t = 0;
  for (let i = 0; i < form.counts.length; i++) {
    const res = buildCount(form.counts[i], prev, cur, i);
    res.t0 = t;
    t += res.dur;
    res.t1 = t;
    for (const h of res.hits) h.t = res.t0 + h.u * res.dur;
    for (const e of res.events) e.t = res.t0 + e.u * res.dur;
    counts.push(res);
    prev = res.endPose;
    cur = res.end;
  }

  function countAt(time) {
    if (time <= 0) return { index: 0, u: 0 };
    if (time >= t) return { index: counts.length - 1, u: 1 };
    let lo = 0, hi = counts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (counts[mid].t1 <= time) lo = mid + 1; else hi = mid;
    }
    const c = counts[lo];
    return { index: lo, u: (time - c.t0) / c.dur, local: time - c.t0 };
  }

  function sample(time) {
    if (time <= 0) return clonePose(counts[0].startPose);
    if (time >= t) return clonePose(counts[counts.length - 1].endPose);
    const { index, u } = countAt(time);
    return sampleKeys(counts[index].keys, u);
  }

  const hitsFlat = [];
  for (const c of counts) for (const h of c.hits) hitsFlat.push({ ...h, t: h.t, count: c.index });

  return { form, counts, duration: t, hits: hitsFlat, sample, countAt };
}
