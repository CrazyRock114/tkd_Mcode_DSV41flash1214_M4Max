// Procedural taekwondo athlete: segmented spine + two-bone IK for arms and legs.
// Root-local space: +X = athlete's left, +Y = up, +Z = forward.
//
// Rig layout (pelvis-relative heights):
//   pelvisG            hips, dobok skirt, belt
//   └ waistG   (y .07) lower abdomen  — carries 38 % of the torso rotation
//     └ chestG (y .13) ribcage, shoulders, hogu — carries 62 %
//       └ headG  (y .37) neck + head
// Spine twist / bend is distributed over the two segments so the body visibly
// rotates through the waist instead of a single rigid block.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { DIM } from './dims.js';
import { mergeRigidUnit } from './merge.js';
export { DIM };

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);

// Anatomical joint limits. Real knees/elbows never lock perfectly straight;
// keeping a small minimum flexion also keeps the IK pole well-conditioned.
const KNEE_MIN_FLEX = (10 * Math.PI) / 180;
const ELBOW_MIN_FLEX = (8 * Math.PI) / 180;
const LEG_MAX_REACH = 2 * DIM.THIGH * Math.sin((Math.PI - KNEE_MIN_FLEX) / 2);
const ARM_MAX_REACH = Math.sqrt(
  DIM.UARM * DIM.UARM + DIM.FARM * DIM.FARM
  - 2 * DIM.UARM * DIM.FARM * Math.cos(Math.PI - ELBOW_MIN_FLEX),
);
// Soft band (projected pole length) where the authored pole fades into the
// anatomical fallback. Below it the pole is nearly parallel to the bone and
// its perpendicular direction is unstable — the exact cause of the old
// single-frame knee "snap" during kick retraction.
const POLE_SOFT_MIN = 0.12;
const POLE_SOFT_MAX = 0.46;

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

const latheMesh = (pts, mat, segs = 22) => {
  const v = pts.map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.Mesh(new THREE.LatheGeometry(v, segs), mat);
};
const tubeMesh = (pts, radius, mat, segs = 22, radial = 6) => {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, radial, false), mat);
};
const rboxMesh = (w, h, d, rad, mat) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, rad), mat);
const ball = (r, mat, seg = 14) => new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.74))), mat);
const capsuleBetween = (a, b, r, mat, radial = 12) => {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.CapsuleGeometry(r, Math.max(0.002, len - r * 2), 4, radial);
  const m = new THREE.Mesh(g, mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
};
const place = (mesh, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.scale.set(sx, sy, sz);
  return mesh;
};

function solveIK(A, T, l1, l2, poleDir, fallbackDir, maxD, prevDir, outMid, outEnd, outBend) {
  // A: start joint, T: target, poleDir: authored bend hint (world),
  // fallbackDir: anatomical bend hint used when the pole degenerates and there
  // is no previous bend; prevDir: last frame's bend direction (continuity).
  _v1.subVectors(T, A);
  let d = _v1.length();
  if (d < 1e-5) { _v1.set(0, 0, 1); d = 1e-5; }
  const minD = Math.abs(l1 - l2) + 0.02;
  if (d > maxD) { _v1.multiplyScalar(maxD / d); d = maxD; }
  if (d < minD) { _v1.multiplyScalar(minD / d); d = minD; }
  _v1.divideScalar(d); // unit direction
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));

  // --- stable bend direction -------------------------------------------
  _v2.copy(poleDir).addScaledVector(_v1, -poleDir.dot(_v1));
  const rawLen = _v2.length();
  let w = 0;
  if (rawLen > 1e-4) {
    _v2.divideScalar(rawLen);
    w = smoothstep(POLE_SOFT_MIN, POLE_SOFT_MAX, rawLen);
  }
  if (w < 1) {
    let hasHint = false;
    if (prevDir) {
      _v3.copy(prevDir).addScaledVector(_v1, -prevDir.dot(_v1));
      if (_v3.lengthSq() > 0.0625) { _v3.normalize(); hasHint = true; }
    }
    if (!hasHint) {
      _v3.copy(fallbackDir).addScaledVector(_v1, -fallbackDir.dot(_v1));
      if (_v3.lengthSq() < 1e-6) {
        _v3.set(0, 0, 1).addScaledVector(_v1, -_v1.z);
        if (_v3.lengthSq() < 1e-8) _v3.set(1, 0, 0);
      }
      _v3.normalize();
    }
    if (w <= 0) _v2.copy(_v3);
    else {
      _v2.multiplyScalar(w).addScaledVector(_v3, 1 - w);
      if (_v2.lengthSq() < 1e-8) _v2.copy(_v3);
      else _v2.normalize();
    }
  }
  if (outBend) outBend.copy(_v2);
  outMid.copy(A).addScaledVector(_v1, along).addScaledVector(_v2, h);
  outEnd.copy(A).addScaledVector(_v1, d);
}

function boneQuat(dir, outQuat) {
  // quaternion that maps local -Y onto dir
  _v4.copy(dir).normalize();
  outQuat.setFromUnitVectors(DOWN, _v4);
  return outQuat;
}

export class Fighter {
  constructor({ suit = 'dobok', color = 'red', belt = '#f5f2ea' } = {}) {
    this.suit = suit;
    this.color = color;
    this.group = new THREE.Group();
    this.group.name = 'fighter';
    this.root = new THREE.Group();
    this.group.add(this.root);

    this.mats = this._makeMaterials(suit, color);
    this._buildBody();
    this._buildGear();
    this.setBelt(belt);
    this._optimizeRig();

    // scratch
    this._tmpQ = new THREE.Quaternion();
    this._tmpV = new THREE.Vector3();
    this._pole = new THREE.Vector3();
    this._mid = new THREE.Vector3();
    this._end = new THREE.Vector3();
    // per-frame IK scratch (apply() must not allocate)
    this._sk = {
      mid: new THREE.Vector3(),
      endP: new THREE.Vector3(),
      dirA: new THREE.Vector3(),
      dirB: new THREE.Vector3(),
      qA: new THREE.Quaternion(),
      qB: new THREE.Quaternion(),
      euler: new THREE.Euler(),
    };
  }

  /**
   * Collapse each rigid body segment to one mesh per material (B3 draw calls).
   * Visibility-toggled pieces (belt stripes/bars, hand shapes, guards, skirt)
   * and animated child groups (shoulder/elbow/wrist, hip/knee/ankle) stay separate.
   */
  _optimizeRig() {
    const a = this.arms, l = this.legs;
    mergeRigidUnit(this.headG, new Set([this.headgear]));
    mergeRigidUnit(this.headgear);
    mergeRigidUnit(this.chestG, new Set([this.hogu, a.L.shoulder, a.R.shoulder]));
    mergeRigidUnit(this.hogu);
    mergeRigidUnit(this.pelvisG, new Set([this.skirt, this.beltG]));
    mergeRigidUnit(this.skirt);
    const beltKeep = new Set([this.stripeBand]);
    for (const s of this.beltStrips) {
      beltKeep.add(s.tip);
      for (const b of s.bars) beltKeep.add(b);
    }
    mergeRigidUnit(this.beltG, beltKeep);
    for (const side of ['L', 'R']) {
      const arm = a[side];
      mergeRigidUnit(arm.shoulder, new Set([arm.elbow]));
      mergeRigidUnit(arm.elbow, new Set([arm.guard, arm.wrist]));
      mergeRigidUnit(arm.guard);
      mergeRigidUnit(arm.glove);
      for (const k of Object.keys(arm.hands)) mergeRigidUnit(arm.hands[k]);
    }
    for (const side of ['L', 'R']) {
      const leg = l[side];
      mergeRigidUnit(leg.knee, new Set([leg.ankle, ...leg.gear]));
      mergeRigidUnit(leg.ankle, new Set(leg.gear));
      mergeRigidUnit(leg.shinGuard);
    }
  }

  _makeMaterials(suit, color) {
    const M = (o) => new THREE.MeshStandardMaterial(o);
    const dobok = M({ color: 0xf2efe8, roughness: 0.82, metalness: 0.0 });
    const dobokShade = M({ color: 0xddd7ca, roughness: 0.86 });
    const skin = M({ color: 0xd9a37c, roughness: 0.62, metalness: 0.0 });
    const hair = M({ color: 0x15120f, roughness: 0.55 });
    const dark = M({ color: 0x14161a, roughness: 0.5 });
    const mouth = M({ color: 0x8a554c, roughness: 0.7 });
    const beltMat = M({ color: new THREE.Color('#f5f2ea'), roughness: 0.6 });
    const beltStripe = M({ color: 0xf0c23a, roughness: 0.55 });
    const gold = M({ color: 0xd8b36a, roughness: 0.35, metalness: 0.55 });
    const gearCol = color === 'red' ? 0xc41f2e : color === 'blue' ? 0x1f4fc4 : 0xc41f2e;
    const gear = M({ color: gearCol, roughness: 0.45, metalness: 0.05 });
    const gearDark = M({ color: color === 'red' ? 0x7e1019 : color === 'blue' ? 0x102a70 : 0x7e1019, roughness: 0.5 });
    const sole = M({ color: 0x2a2b2f, roughness: 0.8 });
    return { dobok, dobokShade, skin, hair, dark, mouth, belt: beltMat, beltStripe, gold, gear, gearDark, sole };
  }

  _buildBelt() {
    const m = this.mats;
    const L = (pts, mat, segs = 24) => latheMesh(pts, mat, segs);
    this.beltG = new THREE.Group();
    this.beltG.position.y = 0.068;
    this.pelvisG.add(this.beltG);
    // thick wrapped band (outer wall, top rim, inner wall, bottom rim)
    const band = L([
      [0.178, 0.037], [0.181, 0.066], [0.177, 0.099],
      [0.164, 0.099], [0.163, 0.090], [0.166, 0.046], [0.178, 0.037],
    ], m.belt, 32);
    band.scale.z = 0.74;
    band.castShadow = true;
    this.beltG.add(band);
    // coloured stripe running around the middle of the belt (half-colour geup belts)
    const stripeBand = L([
      [0.182, 0.056], [0.184, 0.068], [0.181, 0.080],
      [0.173, 0.080], [0.173, 0.056], [0.182, 0.056],
    ], m.beltStripe, 32);
    stripeBand.scale.z = 0.746;
    stripeBand.visible = false;
    this.stripeBand = stripeBand;
    this.beltG.add(stripeBand);
    const knot = new THREE.Mesh(new RoundedBoxGeometry(0.076, 0.058, 0.046, 2, 0.018), m.belt);
    knot.position.set(0.026, -0.002, 0.134);
    knot.castShadow = true;
    this.beltG.add(knot);
    this.beltStrips = [];
    for (const s of [-1, 1]) {
      const strip = new THREE.Mesh(new RoundedBoxGeometry(0.050, 0.22, 0.014, 2, 0.006), m.belt);
      strip.position.set(0.026 + s * 0.031, -0.105, 0.140);
      strip.rotation.z = s * 0.08;
      strip.rotation.x = -0.13;
      strip.castShadow = true;
      this.beltG.add(strip);
      // stripe tip at the loose end
      const tip = new THREE.Mesh(new RoundedBoxGeometry(0.051, 0.044, 0.017, 1, 0.006), m.beltStripe);
      tip.position.set(0, -0.090, 0);
      strip.add(tip);
      // dan rank bars embroidered near the tip
      const bars = [];
      for (let i = 0; i < 9; i++) {
        const bar = new THREE.Mesh(new RoundedBoxGeometry(0.052, 0.010, 0.019, 1, 0.004), m.gold);
        bar.position.set(0, -0.072 + i * 0.018, 0);
        bar.visible = false;
        strip.add(bar);
        bars.push(bar);
      }
      this.beltStrips.push({ strip, tip, bars });
    }
  }

  // ---- hand shapes (wrist-local: origin at the wrist, fingers toward -Y,
  // back of the hand +Z, thumb side -X on the left hand / +X on the right) ----
  _buildHands(sx, m) {
    const th = -sx; // thumb-side sign in the hand's local X
    const hands = {};
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const S = m.skin;
    // ---- fist (正拳): four curled fingers side by side, knuckle ridge, thumb locked across ----
    {
      const g = new THREE.Group();
      // palm: flattened ellipsoid from the wrist to the finger bases
      g.add(place(ball(0.040, S, 16), 0, -0.041, -0.002, 0, 0, 0, 1.0, 1.06, 0.64));
      // curled finger segments: four blocks tilted toward the palm
      for (const x of [-0.0292, -0.0098, 0.0098, 0.0292]) {
        g.add(place(rboxMesh(0.0190, 0.050, 0.034, 0.010, S), x, -0.082, -0.012, 0.50, 0, 0));
      }
      // folded fingertips tucked into the palm side
      g.add(place(rboxMesh(0.072, 0.036, 0.032, 0.013, S), 0, -0.066, -0.036));
      // knuckle ridge (MCP joints) on the back of the hand
      for (const x of [-0.0292, -0.0098, 0.0098, 0.0292]) {
        g.add(place(ball(0.0095, S, 12), x, -0.068, 0.0165, 0, 0, 0, 1.0, 0.95, 0.80));
      }
      // thumb: base pad on the radial side, folded across the front of the fingers
      g.add(place(ball(0.0165, S, 12), th * 0.033, -0.029, -0.013, 0, 0, 0, 0.85, 1.15, 0.9));
      g.add(capsuleBetween(V(th * 0.032, -0.032, -0.015), V(th * 0.013, -0.068, -0.041), 0.0130, S));
      g.add(capsuleBetween(V(th * 0.013, -0.068, -0.041), V(-th * 0.015, -0.075, -0.045), 0.0110, S));
      hands.fist = g;
    }
    // ---- knife hand (手刀): fingers straight and pressed together, thumb tucked along the palm edge ----
    {
      const g = new THREE.Group();
      g.add(place(ball(0.041, S, 16), 0, -0.040, 0.000, 0, 0, 0, 0.98, 1.02, 0.60));
      const fx = [th * 0.0285, th * 0.0096, -th * 0.0096, -th * 0.0285];
      const tips = [-0.166, -0.176, -0.168, -0.152];
      for (let i = 0; i < 4; i++) {
        g.add(capsuleBetween(V(fx[i], -0.062, 0.000), V(fx[i], tips[i], 0.001), 0.0097, S, 12));
      }
      g.add(place(ball(0.0150, S, 10), th * 0.030, -0.025, 0.002, 0, 0, 0, 0.85, 1.1, 0.78));
      g.add(capsuleBetween(V(th * 0.034, -0.029, 0.002), V(th * 0.035, -0.074, 0.004), 0.0110, S));
      hands.knife = g;
    }
    // ---- palm (掌): open hand, fingers together with a slight cup, thumb abducted ----
    {
      const g = new THREE.Group();
      g.add(place(ball(0.041, S, 16), 0, -0.040, 0.000, 0, 0, 0, 1.0, 1.02, 0.60));
      const fx = [th * 0.0290, th * 0.0098, -th * 0.0098, -th * 0.0290];
      const midY = -0.114;
      const tips = [-0.158, -0.168, -0.160, -0.144];
      for (let i = 0; i < 4; i++) {
        g.add(capsuleBetween(V(fx[i], -0.062, 0.000), V(fx[i], midY, -0.004), 0.0098, S, 12));
        g.add(capsuleBetween(V(fx[i], midY, -0.004), V(fx[i], tips[i], -0.015), 0.0094, S, 12));
      }
      g.add(place(ball(0.0155, S, 10), th * 0.029, -0.025, 0.000, 0, 0, 0, 0.85, 1.1, 0.78));
      g.add(capsuleBetween(V(th * 0.030, -0.029, 0.000), V(th * 0.049, -0.054, -0.004), 0.0120, S));
      g.add(capsuleBetween(V(th * 0.049, -0.054, -0.004), V(th * 0.056, -0.080, -0.010), 0.0110, S));
      hands.palm = g;
    }
    // ---- spear hand (贯手): fingers straight and tight, thumb folded into the palm ----
    {
      const g = new THREE.Group();
      g.add(place(ball(0.039, S, 16), 0, -0.040, 0.000, 0, 0, 0, 0.96, 1.02, 0.56));
      const fx = [th * 0.0262, th * 0.0088, -th * 0.0088, -th * 0.0262];
      const tips = [-0.178, -0.189, -0.181, -0.165];
      for (let i = 0; i < 4; i++) {
        g.add(capsuleBetween(V(fx[i], -0.062, 0.000), V(fx[i], tips[i], 0.001), 0.0088, S, 12));
      }
      g.add(place(ball(0.0145, S, 10), th * 0.027, -0.025, -0.004, 0, 0, 0, 0.85, 1.1, 0.8));
      g.add(capsuleBetween(V(th * 0.027, -0.027, -0.004), V(-th * 0.002, -0.056, -0.023), 0.0112, S));
      g.add(capsuleBetween(V(-th * 0.002, -0.056, -0.023), V(-th * 0.020, -0.068, -0.021), 0.0102, S));
      hands.spear = g;
    }
    return hands;
  }

  _buildBody() {
    const m = this.mats;
    const D = DIM;
    const L = (pts, mat, segs = 24) => latheMesh(pts, mat, segs);

    // ---------- pelvis ----------
    this.pelvisG = new THREE.Group();
    this.root.add(this.pelvisG);
    // trouser seat / hips
    this.pelvisG.add(place(L([
      [0.090, -0.150], [0.140, -0.140], [0.168, -0.100], [0.180, -0.050],
      [0.181, 0.000], [0.176, 0.045], [0.166, 0.080],
    ], m.dobok, 26), 0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.80));
    // dobok hem (jacket skirt flaring over the hips, ending at upper thigh)
    this.skirt = new THREE.Group();
    const skirtMesh = L([
      [0.198, -0.140], [0.196, -0.126], [0.189, -0.095], [0.180, -0.050],
      [0.172, -0.005], [0.167, 0.040], [0.164, 0.078],
    ], m.dobok, 28);
    skirtMesh.material.side = THREE.DoubleSide;
    place(skirtMesh, 0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.78);
    this.skirt.add(skirtMesh);
    const hemMat = m.dobokShade.clone(); hemMat.side = THREE.DoubleSide;
    this.mats.skirtHem = hemMat;
    const hem = L([
      [0.2015, -0.148], [0.2005, -0.140], [0.198, -0.124], [0.195, -0.108],
    ], hemMat, 28);
    place(hem, 0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.78);
    this.skirt.add(hem);
    this.pelvisG.add(this.skirt);
    this._buildBelt();

    // ---------- waist (lower spine) — tucked inside the jacket ----------
    this.waistG = new THREE.Group();
    this.waistG.position.set(0, D.WAIST_Y, 0);
    this.pelvisG.add(this.waistG);
    this.waistG.add(place(L([
      [0.146, -0.075], [0.152, -0.030], [0.154, 0.020], [0.151, 0.060],
      [0.144, 0.095], [0.120, 0.125], [0.000, 0.135],
    ], m.dobok, 26), 0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.74));

    // ---------- chest (upper spine): one continuous jacket torso ----------
    this.chestG = new THREE.Group();
    this.chestG.position.set(0, D.CHEST_Y, 0);
    this.waistG.add(this.chestG);
    const chestPts = [
      [0.150, -0.120], [0.153, -0.060], [0.157, 0.000], [0.162, 0.050], [0.168, 0.100],
      [0.172, 0.140], [0.172, 0.168], [0.165, 0.200], [0.150, 0.230], [0.130, 0.256],
      [0.112, 0.278], [0.094, 0.296], [0.082, 0.308], [0.066, 0.316], [0.034, 0.322], [0.000, 0.324],
    ];
    const CZ = 0.72;
    this.chestG.add(place(L(chestPts, m.dobok, 28), 0, 0, 0, 0, 0, 0, 1.0, 1.0, CZ));
    // chest surface sampler so the lapels hug the jacket
    const rxAt = (y) => {
      if (y <= chestPts[0][1]) return chestPts[0][0];
      for (let i = 1; i < chestPts.length; i++) {
        const [r1, y1] = chestPts[i];
        const [r0, y0] = chestPts[i - 1];
        if (y <= y1) return r0 + (r1 - r0) * ((y - y0) / (y1 - y0));
      }
      return 0;
    };
    const cSurf = (x, y, lift = 0) => {
      const rx = Math.max(rxAt(y), Math.abs(x) / 0.97);
      const k = Math.min(1, Math.abs(x) / rx);
      return [x, y, rx * CZ * Math.sqrt(Math.max(0.0004, 1 - k * k)) + lift];
    };
    // dobok collar: one continuous band — right lapel (under) up to the neck,
    // around the back of the neck, then the left lapel (over) sweeping down to the belt
    const band = [
      [0.000, 0.190], [-0.002, 0.186], [-0.024, 0.214], [-0.043, 0.246],
      [-0.055, 0.278], [-0.057, 0.304], [-0.050, 0.324],
      [-0.048, 0.330, 0.014], [-0.042, 0.335, -0.024], [-0.023, 0.339, -0.044],
      [0.000, 0.340, -0.051], [0.023, 0.339, -0.044], [0.042, 0.335, -0.024],
      [0.048, 0.330, 0.014],
      [0.050, 0.324], [0.057, 0.304], [0.055, 0.278], [0.043, 0.246],
      [0.022, 0.210], [-0.008, 0.172], [-0.044, 0.134], [-0.078, 0.096],
      [-0.104, 0.050], [-0.122, 0.000], [-0.130, -0.050], [-0.128, -0.100],
    ].map(([x, y, z]) => (z === undefined ? cSurf(x, y, 0.0045) : [x, y, z]));
    this.chestG.add(tubeMesh(band, 0.0115, m.dobokShade, 64, 8));

    // ---------- head ----------
    this.headG = new THREE.Group();
    this.headG.position.set(0, D.HEAD_Y - D.CHEST_Y + 0.08, 0); // 0.40 above chest
    this.chestG.add(this.headG);
    // neck (top tucked inside the jaw)
    this.headG.add(place(new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.048, 0.19, 24), m.skin),
      0, -0.015, 0));
    // head: single smooth egg with a flat-ish jaw underside and an oval cross-section
    this.headG.add(place(L([
      [0.000, -0.036], [0.038, -0.034], [0.056, -0.026], [0.070, -0.012],
      [0.081, 0.010], [0.090, 0.034], [0.096, 0.062], [0.097, 0.092],
      [0.093, 0.120], [0.082, 0.144], [0.062, 0.163], [0.036, 0.176],
      [0.000, 0.180],
    ], m.skin, 28), 0, 0, 0, 0, 0, 0, 0.90, 1.0, 0.96));
    // short athletic hair: tilted cap following the cranium
    m.hair.side = THREE.DoubleSide;
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.100, 32, 22, 0, Math.PI * 2, 0, 1.62), m.hair);
    place(hair, 0, 0.082, -0.004, -0.50, 0, 0, 0.99, 1.06, 1.05);
    hair.castShadow = true;
    this.headG.add(hair);
    // eyes: sclera + dark iris, seated on the face surface
    const scleraMat = m.sclera || (m.sclera = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 }));
    for (const s of [-1, 1]) {
      const eye = place(ball(0.0125, scleraMat, 16), s * 0.033, 0.068, 0.0862, 0, 0, 0, 1.16, 0.66, 0.30);
      this.headG.add(eye);
      const iris = place(ball(0.0060, m.dark, 12), s * 0.033, 0.0675, 0.0855, 0, 0, 0, 1.0, 0.96, 1.0);
      this.headG.add(iris);
      const brow = place(rboxMesh(0.034, 0.0058, 0.010, 0.0028, m.hair),
        s * 0.035, 0.093, 0.0832, -0.15, 0, -s * 0.11);
      this.headG.add(brow);
      const ear = place(ball(0.020, m.skin, 12), s * 0.086, 0.066, -0.008, 0, 0, 0, 0.32, 0.82, 0.60);
      this.headG.add(ear);
    }
    // nose: slim bridge + rounded tip + nostril wings
    this.headG.add(place(ball(0.0080, m.skin, 12), 0, 0.060, 0.0845, 0.18, 0, 0, 0.70, 1.60, 0.75));
    this.headG.add(place(ball(0.0112, m.skin, 14), 0, 0.0405, 0.0902, 0, 0, 0, 0.95, 0.85, 0.95));
    this.headG.add(place(ball(0.0075, m.skin, 12), 0, 0.0362, 0.0895, 0, 0, 0, 1.35, 0.55, 0.70));
    // mouth
    this.headG.add(place(rboxMesh(0.030, 0.0046, 0.007, 0.0022, m.mouth), 0, 0.004, 0.0728));

    // ---------- arms ----------
    this.arms = {};
    for (const side of ['L', 'R']) {
      const sx = side === 'L' ? 1 : -1;
      const arm = {};
      arm.sx = sx;
      arm.shoulder = new THREE.Group();
      arm.shoulder.position.set(D.SHOULDER[0] * sx, D.SHOULDER[1] - D.CHEST_Y, 0);
      this.chestG.add(arm.shoulder);
      // deltoid cap
      arm.shoulder.add(place(ball(0.060, m.dobok, 18), 0, -0.006, 0, 0, 0, 0, 0.96, 1.0, 0.93));
      // upper sleeve (smooth taper, rounded into the shoulder)
      const up = L([
        [0.000, -D.UARM - 0.014], [0.022, -D.UARM - 0.010], [0.040, -D.UARM + 0.000],
        [0.047, -D.UARM + 0.016], [0.049, -0.280], [0.051, -0.230],
        [0.054, -0.170], [0.057, -0.110], [0.059, -0.050],
        [0.058, 0.000], [0.052, 0.028], [0.036, 0.046], [0.000, 0.052],
      ], m.dobok, 20);
      up.castShadow = true;
      arm.shoulder.add(up);
      arm.elbow = new THREE.Group();
      arm.elbow.position.y = -D.UARM;
      arm.shoulder.add(arm.elbow);
      // forearm sleeve: rounded elbow that matches the upper sleeve, closes into a cuff lip
      const fore = L([
        [0.0270, -D.FARM + 0.040], [0.0272, -D.FARM + 0.006], [0.0300, -D.FARM + 0.000],
        [0.0335, -D.FARM + 0.004], [0.0355, -D.FARM + 0.014], [0.0370, -D.FARM + 0.045],
        [0.0400, -0.250], [0.0435, -0.190], [0.0465, -0.130], [0.0490, -0.075],
        [0.0500, -0.035], [0.0480, -0.005], [0.0400, 0.020], [0.0240, 0.034], [0.0000, 0.037],
      ], m.dobok, 20);
      fore.castShadow = true;
      arm.elbow.add(fore);
      arm.wrist = new THREE.Group();
      arm.wrist.position.y = -D.FARM;
      arm.elbow.add(arm.wrist);
      // wrist (skin) emerging from the cuff
      arm.wrist.add(place(ball(0.028, m.skin, 16), 0, -0.006, 0, 0, 0, 0, 1.0, 1.32, 0.97));
      // hands: fist / knife / palm / spear
      arm.hands = this._buildHands(sx, m);
      for (const k of Object.keys(arm.hands)) {
        const g = arm.hands[k];
        g.visible = k === 'fist';
        arm.wrist.add(g);
      }
      arm.fist = arm.hands.fist;   // legacy alias
      arm.open = arm.hands.knife;  // legacy alias
      // gear: padded glove + forearm guard
      arm.glove = new THREE.Group();
      arm.glove.add(place(rboxMesh(0.104, 0.122, 0.104, 0.040, m.gear), 0, -0.066, 0.002));
      arm.glove.add(place(rboxMesh(0.108, 0.040, 0.070, 0.018, m.gearDark), 0, -0.122, 0.020));
      arm.glove.add(capsuleBetween(new THREE.Vector3(-sx * 0.046, -0.034, -0.016), new THREE.Vector3(-sx * 0.016, -0.092, -0.046), 0.021, m.gear));
      arm.glove.add(place(new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.051, 0.062, 16), m.gearDark), 0, -0.012, 0, 0, 0, 0, 1.0, 1.0, 0.95));
      arm.wrist.add(arm.glove);
      arm.glove.visible = false;
      arm.guard = new THREE.Group();
      arm.guard.add(place(L([
        [0.050, -0.255], [0.055, -0.245], [0.059, -0.190], [0.061, -0.110], [0.061, -0.055], [0.058, -0.045],
      ], m.gear, 18), 0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.94));
      arm.guard.add(place(new THREE.Mesh(new THREE.CylinderGeometry(0.0605, 0.0615, 0.018, 18), m.gearDark), 0, -0.215, 0, 0, 0, 0, 1.0, 1.0, 0.94));
      arm.guard.add(place(new THREE.Mesh(new THREE.CylinderGeometry(0.0615, 0.0585, 0.018, 18), m.gearDark), 0, -0.060, 0, 0, 0, 0, 1.0, 1.0, 0.94));
      arm.guard.visible = false;
      arm.elbow.add(arm.guard);
      this.arms[side] = arm;
    }

    // ---------- legs ----------
    this.legs = {};
    for (const side of ['L', 'R']) {
      const sx = side === 'L' ? 1 : -1;
      const leg = {};
      leg.sx = sx;
      leg.hip = new THREE.Group();
      leg.hip.position.set(D.HIP[0] * sx, D.HIP[1], 0);
      this.pelvisG.add(leg.hip);
      // baggy trouser thigh
      const thigh = L([
        [0.000, -D.THIGH - 0.016], [0.028, -D.THIGH - 0.012], [0.058, -D.THIGH - 0.002],
        [0.073, -D.THIGH + 0.020], [0.079, -D.THIGH + 0.060], [0.083, -0.290],
        [0.089, -0.200], [0.097, -0.110], [0.104, -0.030],
        [0.102, 0.020], [0.086, 0.052], [0.048, 0.068], [0.000, 0.072],
      ], m.dobok, 22);
      place(thigh, 0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.94);
      thigh.castShadow = true;
      leg.hip.add(thigh);
      leg.knee = new THREE.Group();
      leg.knee.position.y = -D.THIGH;
      leg.hip.add(leg.knee);
      // baggy trouser shin
      const shin = L([
        [0.062, -D.SHIN + 0.026], [0.066, -D.SHIN + 0.060], [0.068, -0.300],
        [0.071, -0.240], [0.075, -0.170], [0.078, -0.100],
        [0.079, -0.045], [0.077, -0.008], [0.070, 0.028],
        [0.052, 0.054], [0.026, 0.068], [0.000, 0.071],
      ], m.dobok, 22);
      place(shin, 0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.94);
      shin.castShadow = true;
      leg.knee.add(shin);
      // gathered trouser cuff closing onto the ankle
      const cuffMat = m.dobokShade.clone();
      this.mats.pantCuff = this.mats.pantCuff || cuffMat;
      const cuff = L([
        [0.036, -D.SHIN + 0.002], [0.044, -D.SHIN + 0.006], [0.056, -D.SHIN + 0.012],
        [0.067, -D.SHIN + 0.026], [0.071, -D.SHIN + 0.048], [0.070, -D.SHIN + 0.072],
        [0.062, -D.SHIN + 0.086],
      ], cuffMat, 22);
      place(cuff, 0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.94);
      leg.knee.add(cuff);
      leg.ankle = new THREE.Group();
      leg.ankle.position.y = -D.SHIN;
      leg.knee.add(leg.ankle);
      // bare ankle + foot (sole at y = -ANKLE_H, heel back z -0.085, toe tip z +0.155)
      leg.ankle.add(place(ball(0.036, m.skin, 14), 0, 0.006, 0, 0, 0, 0, 0.88, 1.05, 0.95));
      leg.ankle.add(place(ball(0.039, m.skin, 14), 0, -0.036, -0.044, 0, 0, 0, 0.92, 0.86, 1.05));
      leg.ankle.add(place(rboxMesh(0.078, 0.048, 0.120, 0.022, m.skin), 0, -0.050, 0.012));
      leg.ankle.add(place(ball(0.040, m.skin, 14), 0, -0.020, 0.030, 0, 0, 0, 0.86, 0.62, 1.30));
      leg.ankle.add(place(rboxMesh(0.084, 0.032, 0.070, 0.015, m.skin), 0, -0.058, 0.100));
      leg.ankle.add(place(ball(0.0165, m.skin, 10), -sx * 0.027, -0.060, 0.135, 0, 0, 0, 0.90, 0.80, 1.20));
      // gear: shin guard (rides the shin) + foot protector (rides the foot)
      leg.shinGuard = new THREE.Group();
      leg.shinGuard.add(place(L([
        [0.074, -0.400], [0.078, -0.385], [0.083, -0.300], [0.085, -0.180], [0.085, -0.090], [0.081, -0.060],
      ], m.gear, 20), 0, 0, 0.004, 0, 0, 0, 1.0, 1.0, 0.95));
      leg.shinGuard.add(place(new THREE.Mesh(new THREE.CylinderGeometry(0.0845, 0.0835, 0.020, 20), m.gearDark), 0, -0.362, 0.004, 0, 0, 0, 1.0, 1.0, 0.95));
      leg.shinGuard.add(place(new THREE.Mesh(new THREE.CylinderGeometry(0.0855, 0.0825, 0.020, 20), m.gearDark), 0, -0.083, 0.004, 0, 0, 0, 1.0, 1.0, 0.95));
      leg.shinGuard.visible = false;
      leg.knee.add(leg.shinGuard);
      const footGuard = rboxMesh(0.100, 0.058, 0.175, 0.026, m.gear);
      place(footGuard, 0, -0.030, 0.070);
      footGuard.visible = false;
      leg.ankle.add(footGuard);
      leg.gear = [leg.shinGuard, footGuard];
      this.legs[side] = leg;
    }
  }

  _buildGear() {
    const m = this.mats;
    const L = (pts, mat, segs = 24) => latheMesh(pts, mat, segs);
    // chest protector (hogu): padded vest around the chest + front / back plates
    this.hogu = new THREE.Group();
    const shell = L([
      [0.150, -0.075], [0.168, -0.040], [0.180, 0.020], [0.187, 0.090],
      [0.188, 0.150], [0.180, 0.200], [0.162, 0.232], [0.140, 0.250], [0.0, 0.254],
    ], m.gear, 28);
    place(shell, 0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.74);
    shell.castShadow = true;
    this.hogu.add(shell);
    this.hogu.add(place(rboxMesh(0.27, 0.25, 0.055, 0.028, m.gear), 0, 0.102, 0.128));
    this.hogu.add(place(rboxMesh(0.275, 0.032, 0.062, 0.012, m.gearDark), 0, 0.208, 0.128));
    this.hogu.add(place(rboxMesh(0.25, 0.23, 0.045, 0.022, m.gearDark), 0, 0.102, -0.118));
    this.chestG.add(this.hogu);
    // head gear
    this.headgear = new THREE.Group();
    const hg = new THREE.Mesh(new THREE.SphereGeometry(0.118, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.62), m.gear);
    place(hg, 0, 0.082, -0.002, -0.45, 0, 0, 0.95, 1.12, 1.02);
    hg.castShadow = true;
    this.headgear.add(hg);
    for (const s of [-1, 1]) {
      this.headgear.add(place(new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), m.gear),
        s * 0.096, 0.070, 0.004, 0, 0, 0, 0.55, 1.08, 0.95));
    }
    this.headG.add(this.headgear);
    this._setSuit(this.suit);
  }

  _setSuit(suit) {
    this.suit = suit;
    const spar = suit === 'hogu';
    this.hogu.visible = spar;
    this.headgear.visible = spar;
    for (const side of ['L', 'R']) {
      const a = this.arms[side], l = this.legs[side];
      a.glove.visible = spar;
      a.guard.visible = spar;
      for (const k of Object.keys(a.hands)) a.hands[k].visible = !spar && k === 'fist';
      l.gear.forEach((g) => (g.visible = spar));
    }
    this.skirt.visible = !spar;
  }

  setSuit(suit) { this._setSuit(suit); }

  /**
   * Belt style: a hex string (plain colour) or { color, stripe, dan }.
   *   stripe : second colour of a half-colour geup belt (white-yellow, etc.)
   *   dan    : 1-9 -> black belt with that many gold bars on each hanging end
   */
  setBelt(style) {
    const st = typeof style === 'string' ? { color: style } : (style || {});
    const color = st.color || '#f5f2ea';
    const stripe = st.stripe || null;
    const dan = Math.max(0, Math.min(9, st.dan || 0));
    this.mats.belt.color.set(color);
    this.mats.beltStripe.color.set(stripe || color);
    this.stripeBand.visible = !!stripe && dan === 0;
    for (const s of this.beltStrips) {
      s.tip.visible = !!stripe && dan === 0;
      for (let i = 0; i < 9; i++) s.bars[i].visible = dan > 0 && i < dan;
    }
    this._beltStyle = st;
  }

  setBeltColor(color) { this.setBelt(typeof color === 'string' ? { ...(this._beltStyle || {}), color } : color); }

  setPosition(x, z, yaw) {
    this.root.position.set(x, 0, z);
    this.root.rotation.y = yaw;
  }

  /**
   * Apply a full body state. Foot positions are world-space; hand targets are
   * root-local. Foot yaw is world yaw (radians).
   */
  apply(s) {
    const D = DIM;
    const root = this.root;
    root.position.set(s.root.x, s.root.y || 0, s.root.z);
    root.rotation.y = s.root.yaw;

    this.pelvisG.position.set(0, s.pelvis.y, s.pelvis.z || 0);
    this.pelvisG.rotation.set(s.pelvis.pitch || 0, s.pelvis.yaw || 0, s.pelvis.roll || 0, 'YXZ');
    const tw = D.TWIST_WAIST;
    const tp = s.torso.pitch || 0, ty = s.torso.yaw || 0, tr = s.torso.roll || 0;
    this.waistG.rotation.set(tp * tw, ty * tw, tr * tw, 'YXZ');
    this.chestG.rotation.set(tp * (1 - tw), ty * (1 - tw), tr * (1 - tw), 'YXZ');
    this.headG.rotation.set(s.head.pitch || 0, s.head.yaw || 0, s.head.roll || 0, 'YXZ');
    root.updateMatrixWorld(true);

    const q = this._qa || (this._qa = new THREE.Quaternion());
    const qb = this._qb || (this._qb = new THREE.Quaternion());
    const rootQ = (this._qroot || (this._qroot = new THREE.Quaternion())).setFromAxisAngle(UP, s.root.yaw);
    const rootQinv = (this._qrootInv || (this._qrootInv = new THREE.Quaternion())).copy(rootQ).invert();
    const pelvisWQ = this.pelvisG.getWorldQuaternion(this._qp || (this._qp = new THREE.Quaternion()));
    const chestWQ = this.chestG.getWorldQuaternion(this._qc || (this._qc = new THREE.Quaternion()));
    // Previous-frame joint bend directions (root-local) for IK continuity when
    // a pole vector sweeps parallel to the bone axis (fast kicks / spins).
    if (!this._bend) {
      this._bend = { legL: new THREE.Vector3(), legR: new THREE.Vector3(), armL: new THREE.Vector3(), armR: new THREE.Vector3() };
      this._bendOk = { legL: false, legR: false, armL: false, armR: false };
      this._bendW = new THREE.Vector3();
      this._prevB = new THREE.Vector3();
    }
    const bendW = this._bendW, prevB = this._prevB;

    // ----- legs -----
    const sk = this._sk;
    const mid = sk.mid, endP = sk.endP;
    const hipW = this._hipTmp || (this._hipTmp = new THREE.Vector3());
    const shW = this._shTmp || (this._shTmp = new THREE.Vector3());
    const target = this._tgtL || (this._tgtL = new THREE.Vector3());
    const pole = this._polL || (this._polL = new THREE.Vector3());
    const fb = this._fb || (this._fb = new THREE.Vector3());
    const fwd = this._fwd || (this._fwd = new THREE.Vector3());
    fwd.set(0, 0, 1).applyQuaternion(rootQ);
    for (const side of ['L', 'R']) {
      const leg = this.legs[side];
      const f = side === 'L' ? s.footL : s.footR;
      leg.hip.getWorldPosition(hipW);
      target.set(f.x, (f.y || 0) + D.ANKLE_H, f.z);
      pole.set(...(f.pole || (side === 'L' ? [0.25, 0, 1] : [-0.25, 0, 1]))).applyQuaternion(rootQ);
      // Anatomical fallback: a bent standing leg points the knee forward;
      // a lifted (horizontal) leg points the knee up.
      const dx = target.x - hipW.x, dy = target.y - hipW.y, dz = target.z - hipW.z;
      const dist = Math.hypot(dx, dy, dz) || 1e-6;
      const wFwd = smoothstep(0.30, 0.72, Math.abs(dy) / dist);
      fb.copy(UP).multiplyScalar(1 - wFwd).addScaledVector(fwd, wFwd);
      const bk = side === 'L' ? 'legL' : 'legR';
      solveIK(hipW, target, D.THIGH, D.SHIN, pole, fb, LEG_MAX_REACH,
        this._bendOk[bk] ? prevB.copy(this._bend[bk]).applyQuaternion(rootQ) : null, mid, endP, bendW);
      this._bend[bk].copy(bendW).applyQuaternion(rootQinv);
      this._bendOk[bk] = true;
      const thighDir = sk.dirA.subVectors(mid, hipW);
      boneQuat(thighDir, q);
      const thighWQ = sk.qA.copy(q);
      leg.hip.quaternion.copy(pelvisWQ).invert().multiply(thighWQ);
      const shinDir = sk.dirB.subVectors(endP, mid);
      boneQuat(shinDir, qb);
      const shinWQ = sk.qB.copy(qb);
      leg.knee.quaternion.copy(thighWQ).invert().multiply(shinWQ);
      const footDesired = (this._footQ || (this._footQ = new THREE.Quaternion())).setFromEuler(
        sk.euler.set(f.pitch || 0, f.yaw ?? s.root.yaw, f.roll || 0, 'YXZ'),
      );
      leg.ankle.quaternion.copy(shinWQ).invert().multiply(footDesired);
    }

    // ----- arms -----
    const tgtW = this._tgtA || (this._tgtA = new THREE.Vector3());
    const outW = this._outW || (this._outW = new THREE.Vector3());
    const fdir = this._fdir || (this._fdir = new THREE.Vector3());
    const pref = this._pref || (this._pref = new THREE.Vector3());
    const hx = this._hx || (this._hx = new THREE.Vector3());
    const hy = this._hy || (this._hy = new THREE.Vector3());
    const hz = this._hz || (this._hz = new THREE.Vector3());
    const hm = this._hm || (this._hm = new THREE.Matrix4());
    const handWQ = this._handQ || (this._handQ = new THREE.Quaternion());
    const qx = this._qx || (this._qx = new THREE.Quaternion());
    for (const side of ['L', 'R']) {
      const arm = this.arms[side];
      const h = side === 'L' ? s.handL : s.handR;
      arm.shoulder.getWorldPosition(shW);
      tgtW.set(h.pos[0], h.pos[1], h.pos[2]);
      root.localToWorld(tgtW);
      pole.set(...(h.elbow || (side === 'L' ? [0.55, -0.75, -0.35] : [-0.55, -0.75, -0.35]))).applyQuaternion(rootQ);
      outW.set(arm.sx, 0, 0).applyQuaternion(rootQ);
      // Anatomical fallback: elbows drop down-and-out.
      fb.copy(DOWN).multiplyScalar(0.85).addScaledVector(outW, 0.5);
      const bk = side === 'L' ? 'armL' : 'armR';
      solveIK(shW, tgtW, D.UARM, D.FARM, pole, fb, ARM_MAX_REACH,
        this._bendOk[bk] ? prevB.copy(this._bend[bk]).applyQuaternion(rootQ) : null, mid, endP, bendW);
      this._bend[bk].copy(bendW).applyQuaternion(rootQinv);
      this._bendOk[bk] = true;
      const upDir = sk.dirA.subVectors(mid, shW);
      boneQuat(upDir, q);
      const upperWQ = sk.qA.copy(q);
      arm.shoulder.quaternion.copy(chestWQ).invert().multiply(upperWQ);
      const foreDir = sk.dirB.subVectors(endP, mid);
      boneQuat(foreDir, qb);
      arm.elbow.quaternion.copy(upperWQ).invert().multiply(qb);
      // Hand orientation: fingers continue along the forearm; the back of the
      // hand prefers up when the forearm is horizontal (punch: palm down) and
      // faces outward when the arm hangs (relaxed: palm in). `twist` then
      // rotates the hand about the forearm axis (pronation / supination).
      fdir.copy(foreDir).normalize();
      const wUp = 1 - smoothstep(0.55, 0.92, Math.abs(fdir.y));
      pref.copy(UP).multiplyScalar(wUp).addScaledVector(outW, 1 - wUp);
      pref.addScaledVector(fdir, -pref.dot(fdir));
      if (pref.lengthSq() < 1e-5) {
        pref.copy(fwd).addScaledVector(fdir, -fwd.dot(fdir));
        if (pref.lengthSq() < 1e-5) pref.copy(outW).addScaledVector(fdir, -outW.dot(fdir));
      }
      pref.normalize();
      if (h.twist) pref.applyAxisAngle(fdir, h.twist);
      hy.copy(fdir).negate();
      hx.crossVectors(hy, pref).normalize();
      hz.crossVectors(hx, hy).normalize();
      hm.makeBasis(hx, hy, hz);
      handWQ.setFromRotationMatrix(hm);
      // Wrist flexion for open-hand shapes (palm-heel strike pulls fingers back).
      const shape = h.shape || 'fist';
      if (shape === 'palm') {
        qx.setFromAxisAngle(X_AXIS, -0.42);
        handWQ.multiply(qx);
      }
      arm.wrist.quaternion.copy(qb).invert().multiply(handWQ);
      // shapes
      const spar = this.suit === 'hogu';
      if (arm.hands) {
        for (const k of Object.keys(arm.hands)) arm.hands[k].visible = !spar && k === shape;
      } else {
        arm.fist.visible = !spar && shape === 'fist';
        arm.open.visible = !spar && shape !== 'fist';
      }
    }
  }

  /**
   * Measure the current world-space joint angles (degrees) and IK residuals.
   * Only used by audits / debugging — not in the frame loop.
   */
  measure() {
    this.group.updateMatrixWorld(true);
    const out = { elbow: {}, knee: {}, ankleY: {}, footErr: {}, handErr: {} };
    const wp = (o) => o.getWorldPosition(new THREE.Vector3());
    const ang = (a, b, c) => {
      const ba = new THREE.Vector3().subVectors(a, b).normalize();
      const bc = new THREE.Vector3().subVectors(c, b).normalize();
      return Math.acos(Math.max(-1, Math.min(1, ba.dot(bc)))) * 180 / Math.PI;
    };
    for (const side of ['L', 'R']) {
      const arm = this.arms[side], leg = this.legs[side];
      const sh = wp(arm.shoulder), el = wp(arm.elbow), wr = wp(arm.wrist);
      out.elbow[side] = ang(sh, el, wr);
      out.handW = out.handW || {};
      out.handW[side] = [wr.x, wr.y, wr.z];
      const hip = wp(leg.hip), kn = wp(leg.knee), an = wp(leg.ankle);
      out.knee[side] = ang(hip, kn, an);
      out.ankleY[side] = an.y;
    }
    return out;
  }

  // ---------- convenience: idle stance ----------
  makeState() {
    return {
      root: { x: 0, z: 0, y: 0, yaw: 0 },
      pelvis: { y: DIM.PELVIS_BASE - 0.02, z: 0, pitch: 0, yaw: 0, roll: 0 },
      torso: { pitch: 0.02, yaw: 0, roll: 0 },
      head: { yaw: 0, pitch: 0 },
      footL: { x: 0.11, y: 0, z: 0, yaw: 0.12, pitch: 0, roll: 0, pole: [0.2, 0, 1] },
      footR: { x: -0.11, y: 0, z: 0, yaw: -0.12, pitch: 0, roll: 0, pole: [-0.2, 0, 1] },
      handL: { pos: [0.13, 0.98, 0.10], elbow: [0.6, -0.7, -0.3], shape: 'fist', twist: 0 },
      handR: { pos: [-0.13, 0.98, 0.10], elbow: [-0.6, -0.7, -0.3], shape: 'fist', twist: 0 },
    };
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.isMesh) o.geometry?.dispose();
    });
    Object.values(this.mats).forEach((m) => m.dispose());
  }
}

// ready stance (junbi seogi): feet parallel, fists in front of the belt
export function readyStance(x = 0, z = 0, yaw = 0) {
  return {
    root: { x, z, y: 0, yaw },
    pelvis: { y: DIM.PELVIS_BASE - 0.035, z: 0, pitch: 0.01, yaw: 0, roll: 0 },
    torso: { pitch: 0.03, yaw: 0, roll: 0 },
    head: { yaw: 0, pitch: 0.02 },
    footL: { x: x + Math.cos(yaw) * 0.125, y: 0, z: z - Math.sin(yaw) * 0.125, yaw: yaw, pitch: 0, roll: 0, pole: [0.25, 0, 1] },
    footR: { x: x - Math.cos(yaw) * 0.125, y: 0, z: z + Math.sin(yaw) * 0.125, yaw: yaw, pitch: 0, roll: 0, pole: [-0.25, 0, 1] },
    handL: { pos: [0.13, DIM.PELVIS_BASE + 0.075, 0.215], elbow: [0.6, -0.75, -0.25], shape: 'fist', twist: 0 },
    handR: { pos: [-0.13, DIM.PELVIS_BASE + 0.075, 0.215], elbow: [-0.6, -0.75, -0.25], shape: 'fist', twist: 0 },
  };
}
