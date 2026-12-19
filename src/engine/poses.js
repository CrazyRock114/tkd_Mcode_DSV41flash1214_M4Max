// Hand / body targets for every technique. Coordinates are root-local:
// +X = athlete's left, +Y = up (metres), +Z = forward.
//
// Hand targets are authored RELATIVE TO THE WORKING SHOULDER (`rel`), so the
// same technique keeps its elbow angle whatever stance (pelvis height / step
// length) it is performed from. The animator resolves `rel` to a root-local
// `pos` once the stance and torso twist are known.
// Single-hand poses are authored in the "primary hand = LEFT" convention and
// mirrored with s = -1 for right-hand techniques.

import { DIM } from './dims.js';

const h = (rx, ry, rz, shape = 'fist', elbow = [0.55, -0.75, -0.35], twist = 0) => ({
  rel: [rx, ry, rz], shape, elbow, twist,
});
const mir = (spec, s) => {
  if (s === 1) return spec;
  const o = { ...spec, elbow: [spec.elbow[0] * s, spec.elbow[1], spec.elbow[2]], twist: (spec.twist || 0) * s };
  if (spec.rel) o.rel = [spec.rel[0] * s, spec.rel[1], spec.rel[2]];
  if (spec.pos) o.pos = [spec.pos[0] * s, spec.pos[1], spec.pos[2]];
  return o;
};

const _applyYXZ = (v, x, y, z) => {
  // R = Ry(y) * Rx(x) * Rz(z)  (three.js Euler order 'YXZ')
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  const x1 = v[0] * cz - v[1] * sz, y1 = v[0] * sz + v[1] * cz, z1 = v[2];
  const x2 = x1, y2 = y1 * cx - z1 * sx, z2 = y1 * sx + z1 * cx;
  return [x2 * cy + z2 * sy, y2, -x2 * sy + z2 * cy];
};

// Root-local position of a shoulder joint for a pose (mirrors Fighter.apply:
// chest offset rotated by the waist, shoulder offset rotated by chest then waist).
export function shoulderLocal(pose, side) {
  const sx = side === 'L' ? 1 : -1;
  const P = pose.pelvis, T = pose.torso;
  const px = 0, py = P.y, pz = P.z || 0;
  const p = (P.pitch || 0), pyaw = (P.yaw || 0), pr = (P.roll || 0);
  const tp = (T.pitch || 0), ty = (T.yaw || 0), tr = (T.roll || 0);
  const tw = DIM.TWIST_WAIST;
  // shoulder offset in chest frame, rotated by the chest segment
  let o = _applyYXZ([DIM.SHOULDER[0] * sx, DIM.SHOULDER_Y, 0], tp * (1 - tw), ty * (1 - tw), tr * (1 - tw));
  // chest pivot (on the waist axis) far enough from the waist joint to matter for pitch/roll
  o[1] += DIM.CHEST_Y;
  // waist segment rotation carries the chest and shoulder offset
  o = _applyYXZ(o, tp * tw, ty * tw, tr * tw);
  o[1] += DIM.WAIST_Y;
  // pelvis segment
  o = _applyYXZ(o, p, pyaw, pr);
  return [px + o[0], py + o[1], pz + o[2]];
}

// Minimum shoulder→hand distance. Below it the elbow folds under ~30° and its
// swing direction becomes ill-conditioned (a hand target crossing the shoulder
// point makes the elbow "flip" through a huge arc in a single frame).
export const HAND_MIN_REACH = 0.20;

const smoothstep01 = (x) => {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
};

// Keep a hand target at least HAND_MIN_REACH from its shoulder. Near the
// singularity the target is pushed out along the chest's lateral axis, blended
// smoothly with the original direction so the arm naturally abducts around the
// shoulder instead of collapsing through it.
export function clampHandReach(pose, h, side) {
  if (!h || !h.pos) return h;
  const sh = shoulderLocal(pose, side);
  const dx = h.pos[0] - sh[0], dy = h.pos[1] - sh[1], dz = h.pos[2] - sh[2];
  const d = Math.hypot(dx, dy, dz);
  if (d >= HAND_MIN_REACH) return h;
  // chest lateral axis in root-local, pointing away from the body on `side`
  const shL = shoulderLocal(pose, 'L'), shR = shoulderLocal(pose, 'R');
  let ox = shL[0] - shR[0], oy = shL[1] - shR[1], oz = shL[2] - shR[2];
  const ol = Math.hypot(ox, oy, oz) || 1;
  const sx = side === 'L' ? 1 : -1;
  ox = (ox / ol) * sx; oy = (oy / ol) * sx; oz = (oz / ol) * sx;
  const w = d > 1e-4 ? smoothstep01(d / HAND_MIN_REACH) : 0;
  const ux = d > 1e-4 ? dx / d : 0, uy = d > 1e-4 ? dy / d : 0, uz = d > 1e-4 ? dz / d : 0;
  let nx = ox * (1 - w) + ux * w, ny = oy * (1 - w) + uy * w, nz = oz * (1 - w) + uz * w;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  return { ...h, pos: [sh[0] + nx * HAND_MIN_REACH, sh[1] + ny * HAND_MIN_REACH, sh[2] + nz * HAND_MIN_REACH] };
}

// Resolve a hand spec to a root-local target position (needs the pose).
export function resolveHand(pose, spec, side) {
  if (!spec) return null;
  if (!spec.rel) return clampHandReach(pose, spec, side);
  const sh = shoulderLocal(pose, side);
  return clampHandReach(pose, { ...spec, pos: [sh[0] + spec.rel[0], sh[1] + spec.rel[1], sh[2] + spec.rel[2]] }, side);
}

// Root-local position of a hip joint for a pose (mirrors Fighter.apply).
export function hipLocal(pose, sideOrLegS) {
  const legS = typeof sideOrLegS === 'number' ? sideOrLegS : (sideOrLegS === 'L' ? 1 : -1);
  const P = pose.pelvis;
  const o = _applyYXZ([DIM.HIP[0] * legS, DIM.HIP[1], 0], P.pitch || 0, P.yaw || 0, P.roll || 0);
  return [o[0], P.y + o[1], (P.z || 0) + o[2]];
}

// ---- reusable non-working-hand targets (authored for the RIGHT hand) ----
const hipR = () => h(0.005, -0.29, -0.04, 'fist', [-0.75, -0.5, -0.45]);
const guardR = () => h(0.10, -0.04, 0.30, 'fist', [-0.6, -0.8, -0.2]);
const aimR = () => h(0.15, 0.02, 0.53, 'fist', [-0.6, -0.6, -0.3]);

// Every entry: () => { ch: {a, b}, fin: {a, b}, extra? }
// a = primary hand (the working hand), b = the other hand. Authored for primary = LEFT.
const P = {
  // ---------------- blocks ----------------
  arae: () => ({
    ch: { a: h(-0.22, 0.05, 0.14, 'fist', [0.7, -0.1, 0.35]), b: aimR() },
    fin: { a: h(-0.165, -0.475, 0.385, 'fist', [0.45, -0.25, -0.35]), b: hipR() },
  }),
  eolgul: () => ({
    ch: { a: h(-0.12, -0.30, 0.20, 'fist', [0.6, -0.7, -0.2]), b: h(0.10, 0.0, 0.30, 'fist', [-0.5, -0.8, -0.2]) },
    fin: { a: h(-0.145, 0.385, 0.215, 'fist', [0.95, 0.25, 0.15], 1.6), b: hipR() },
  }),
  an: () => ({
    ch: { a: h(0.24, 0.04, 0.26, 'fist', [0.2, -0.5, -0.55]), b: aimR() },
    fin: { a: h(-0.13, 0.055, 0.44, 'fist', [0.25, -0.85, -0.15], 0.6), b: hipR() },
  }),
  bakkat: () => ({
    ch: { a: h(-0.06, 0.02, 0.28, 'fist', [0.6, -0.5, 0.15]), b: hipR() },
    fin: { a: h(0.16, 0.10, 0.42, 'fist', [0.35, -0.85, -0.25], 0.5), b: hipR() },
  }),
  'sonnal-bakkat': () => ({
    ch: { a: h(-0.14, 0.10, 0.20, 'knife', [0.7, 0.0, -0.2], 1.2), b: guardR() },
    fin: { a: h(0.22, 0.05, 0.54, 'knife', [0.3, -0.6, -0.35], 1.3), b: guardR() },
  }),
  'sonnal-geodeureo': () => ({
    ch: { a: h(-0.20, -0.18, 0.06, 'knife', [0.7, -0.5, -0.3], 1.4), b: h(0.22, 0.06, 0.12, 'knife', [-0.6, -0.4, -0.2], -1.4) },
    fin: { a: h(-0.09, 0.06, 0.615, 'knife', [0.25, -0.55, -0.35], 1.4), b: h(0.19, -0.09, 0.34, 'knife', [-0.4, -0.7, -0.2], -1.4) },
  }),
  'sonnal-biteureo': () => ({
    ch: { a: h(-0.20, -0.18, 0.08, 'knife', [0.7, -0.5, -0.3], 1.4), b: guardR() },
    fin: { a: h(-0.10, 0.41, 0.28, 'knife', [0.95, 0.35, 0.1], 1.5), b: guardR() },
  }),
  'sonnal-low': () => ({
    ch: { a: h(-0.16, 0.10, 0.16, 'knife', [0.7, 0.0, -0.2], 1.2), b: h(0.16, 0.06, 0.10, 'knife', [-0.5, -0.5, -0.2], -1.2) },
    fin: { a: h(-0.12, -0.36, 0.49, 'knife', [0.3, -0.4, -0.4], 1.3), b: h(0.19, -0.14, 0.32, 'knife', [-0.3, -0.7, -0.2], -1.3) },
  }),
  'batangson-an': () => ({
    ch: { a: h(0.10, -0.26, 0.08, 'palm', [0.7, -0.5, -0.3], 0.6), b: aimR() },
    fin: { a: h(-0.13, 0.02, 0.42, 'palm', [0.35, -0.9, -0.1], 0.2), b: hipR() },
  }),
  'batangson-geodeureo': () => ({
    ch: { a: h(0.10, -0.26, 0.08, 'palm', [0.7, -0.5, -0.3], 0.6), b: aimR() },
    fin: { a: h(-0.13, 0.02, 0.42, 'palm', [0.35, -0.9, -0.1], 0.2), b: h(0.18, -0.12, 0.34, 'fist', [-0.3, -0.8, -0.2]) },
  }),
  'palmok-oesan': () => ({
    ch: { a: h(-0.02, -0.30, 0.10, 'fist', [0.7, -0.5, -0.3]), b: null },
    fin: { a: h(0.06, 0.34, 0.16, 'fist', [0.95, 0.55, 0.1], 0.9), b: null },
    softOther: true,
  }),
  gawi: () => ({
    ch: { a: h(0.06, -0.26, 0.08, 'fist', [0.7, -0.4, 0.2]), b: h(-0.10, 0.06, 0.08, 'fist', [-0.6, 0.1, 0.2]) },
    fin: { a: h(-0.17, -0.50, 0.34, 'fist', [0.45, -0.25, -0.35]), b: h(0.145, 0.39, 0.20, 'fist', [-0.95, 0.25, 0.15], 1.5) },
    extra: { ch: { headPitch: 0.15, torsoPitch: 0.08 }, fin: { headPitch: 0.05, torsoPitch: 0.02 } },
  }),
  eotgeoreo: () => ({
    ch: { a: h(-0.20, -0.18, 0.10, 'fist', [0.7, -0.4, -0.2]), b: h(0.20, -0.18, 0.10, 'fist', [-0.7, -0.4, -0.2]) },
    fin: { a: h(-0.22, -0.44, 0.40, 'fist', [0.3, -0.3, -0.4]), b: h(0.22, -0.44, 0.40, 'fist', [-0.3, -0.3, -0.4]) },
  }),
  'hecheo-bakkat': () => ({
    ch: { a: h(-0.12, -0.04, 0.28, 'fist', [0.7, -0.5, 0.1]), b: h(0.12, -0.04, 0.28, 'fist', [-0.7, -0.5, 0.1]) },
    fin: { a: h(0.30, 0.05, 0.38, 'fist', [0.4, -0.8, -0.2]), b: h(-0.30, 0.05, 0.38, 'fist', [-0.4, -0.8, -0.2]) },
  }),
  'hecheo-arae': () => ({
    ch: { a: h(-0.05, -0.06, 0.28, 'fist', [0.7, -0.5, 0.1]), b: h(0.05, -0.06, 0.28, 'fist', [-0.7, -0.5, 0.1]) },
    fin: { a: h(0.16, -0.42, 0.44, 'fist', [0.45, -0.25, -0.3]), b: h(-0.16, -0.42, 0.44, 'fist', [-0.45, -0.25, -0.3]) },
  }),
  'geodeureo-arae': () => ({
    ch: { a: h(-0.22, 0.05, 0.14, 'fist', [0.7, -0.1, 0.35]), b: aimR() },
    fin: { a: h(-0.165, -0.475, 0.385, 'fist', [0.4, -0.25, -0.35]), b: h(0.20, -0.26, 0.30, 'fist', [-0.4, -0.8, -0.2]) },
  }),
  'geodeureo-bakkat': () => ({
    ch: { a: h(-0.06, 0.02, 0.26, 'fist', [0.6, -0.5, 0.15]), b: hipR() },
    fin: { a: h(0.16, 0.10, 0.42, 'fist', [0.35, -0.85, -0.25], 0.5), b: h(0.19, -0.16, 0.30, 'fist', [-0.4, -0.8, -0.2]) },
  }),
  bojumeok: () => ({
    ch: { a: h(-0.10, -0.06, 0.12, 'fist', [0.7, -0.5, -0.2]), b: h(0.10, -0.06, 0.12, 'fist', [-0.7, -0.5, -0.2]) },
    fin: { a: h(-0.10, -0.02, 0.33, 'palm', [0.7, -0.7, -0.1], 0.5), b: h(0.10, -0.02, 0.31, 'fist', [-0.7, -0.7, -0.1]) },
    extra: { ch: { headPitch: 0.15, torsoPitch: 0.08 }, fin: { headPitch: 0.05, torsoPitch: 0.02 } },
  }),
  'sonnal-yeop': () => ({
    ch: { a: h(-0.14, 0.10, 0.20, 'knife', [0.7, 0.0, -0.2], 1.2), b: guardR() },
    fin: { a: h(0.58, 0.02, 0.12, 'knife', [0.25, -0.5, -0.4], 1.2), b: h(0.10, -0.04, 0.30, 'knife', [-0.4, -0.7, -0.2], -1.2) },
    extra: { fin: { torsoYaw: 0.55, headYaw: 0.75 }, ch: { torsoYaw: 0.1, headYaw: 0.3 } },
  }),
  // ---------------- strikes ----------------
  punch: () => ({
    ch: { a: h(-0.12, -0.28, 0.02, 'fist', [0.75, -0.5, -0.45]), b: aimR() },
    fin: { a: h(-0.165, 0.0, 0.605, 'fist', [0.5, -0.45, -0.55], 0.3), b: hipR() },
    extra: { fin: { torsoYaw: 0.35, pelvisYaw: 0.06 }, ch: { torsoYaw: 0.05 } },
  }),
  'high-punch': () => ({
    ch: { a: h(-0.12, -0.26, 0.0, 'fist', [0.75, -0.5, -0.45]), b: aimR() },
    fin: { a: h(-0.165, 0.22, 0.565, 'fist', [0.45, -0.15, -0.55], 0.4), b: hipR() },
    extra: { fin: { torsoYaw: 0.32 }, ch: { torsoYaw: 0.05 } },
  }),
  'double-punch': () => ({
    ch: { a: h(-0.12, -0.28, 0.02, 'fist', [0.75, -0.5, -0.45]), b: aimR() },
    fin: { a: h(-0.165, 0.0, 0.605, 'fist', [0.5, -0.45, -0.55], 0.3), b: h(0.165, 0.0, 0.605, 'fist', [-0.5, -0.45, -0.55], 0.3) },
    extra: { fin: { torsoYaw: 0.3 } },
  }),
  'sonnal-anchigi': () => ({
    ch: { a: h(0.16, 0.28, -0.02, 'knife', [0.85, 0.3, -0.2], 1.3), b: guardR() },
    fin: { a: h(-0.12, 0.14, 0.585, 'knife', [0.35, -0.35, -0.25], 1.4), b: guardR() },
    extra: { fin: { torsoYaw: 0.3 } },
  }),
  jebipum: () => ({
    ch: { a: h(0.14, 0.30, 0.0, 'knife', [0.85, 0.3, -0.2], 1.3), b: h(0.10, -0.24, 0.08, 'knife', [-0.7, -0.4, -0.2], 1.2) },
    fin: { a: h(-0.12, 0.14, 0.58, 'knife', [0.35, -0.35, -0.25], 1.4), b: h(0.12, 0.36, 0.12, 'knife', [-0.95, 0.35, 0.1], 1.5) },
    extra: { fin: { torsoYaw: 0.28 } },
  }),
  deungjumeok: () => ({
    ch: { a: h(-0.20, 0.12, 0.14, 'fist', [0.7, 0.0, 0.3]), b: hipR() },
    fin: { a: h(-0.14, 0.28, 0.45, 'fist', [0.8, 0.15, 0.25], 0.8), b: hipR() },
    extra: { fin: { torsoYaw: 0.22 }, ch: { torsoYaw: -0.08 } },
  }),
  'deungjumeok-bakkat': () => ({
    ch: { a: h(-0.22, 0.14, 0.12, 'fist', [0.7, 0.1, 0.25]), b: hipR() },
    fin: { a: h(0.26, 0.26, 0.42, 'fist', [0.55, 0.0, 0.2], 0.9), b: hipR() },
    extra: { fin: { torsoYaw: 0.15 } },
  }),
  palkkumchi: () => ({
    ch: { a: h(-0.16, 0.14, 0.10, 'fist', [0.65, -0.2, 0.4]), b: h(0.12, -0.10, 0.28, 'palm', [-0.5, -0.7, -0.1]) },
    fin: { a: h(-0.14, -0.02, 0.10, 'fist', [0.1, -0.15, 1.0]), b: h(0.14, 0.0, 0.30, 'palm', [-0.4, -0.75, -0.05]) },
    extra: { fin: { torsoYaw: 0.45 } },
  }),
  'palkkumchi-target': () => ({
    ch: { a: h(-0.06, 0.06, 0.16, 'fist', [0.2, -0.2, 0.7]), b: h(0.15, 0.0, 0.42, 'palm', [-0.4, -0.6, -0.3]) },
    fin: { a: h(-0.12, 0.0, 0.13, 'fist', [0.0, -0.15, 1.0]), b: h(0.15, 0.0, 0.40, 'palm', [-0.4, -0.6, -0.3]) },
    extra: { fin: { torsoYaw: 0.4 } },
  }),
  mejumeok: () => ({
    ch: { a: h(-0.02, 0.42, 0.08, 'fist', [0.9, 0.4, 0.1]), b: aimR() },
    fin: { a: h(-0.13, -0.30, 0.50, 'fist', [0.45, -0.35, -0.3]), b: h(0.02, 0.16, 0.16, 'fist', [-0.55, -0.3, 0.25]) },
  }),
  pyeonsonkkeut: () => ({
    ch: { a: h(-0.10, -0.12, 0.10, 'spear', [0.7, -0.5, -0.3], 1.4), b: h(0.10, 0.0, 0.30, 'palm', [-0.5, -0.7, -0.2], 1.4) },
    fin: { a: h(-0.165, 0.10, 0.60, 'spear', [0.35, -0.4, -0.55], 1.57), b: h(0.16, 0.02, 0.42, 'palm', [-0.4, -0.7, -0.2], 1.3) },
    extra: { fin: { torsoYaw: 0.25 } },
  }),
  jeocheo: () => ({
    ch: { a: h(-0.12, -0.28, 0.04, 'fist', [0.75, -0.5, -0.4]), b: h(0.12, -0.28, 0.04, 'fist', [-0.75, -0.5, -0.4]) },
    fin: { a: h(-0.215, 0.20, 0.36, 'fist', [0.35, -0.7, -0.25], 1.2), b: h(0.215, 0.20, 0.36, 'fist', [-0.35, -0.7, -0.25], -1.2) },
    extra: { fin: { torsoPitch: -0.12 } },
  }),
  teok: () => ({
    ch: { a: h(-0.08, -0.25, 0.05, 'fist', [0.7, -0.5, -0.4]), b: h(0.16, 0.12, 0.44, 'fist', [-0.4, -0.5, -0.4]) },
    fin: { a: h(-0.14, 0.24, 0.40, 'fist', [0.35, -0.75, -0.2], 1.3), b: h(0.10, -0.28, 0.02, 'fist', [-0.7, -0.5, -0.3]) },
    extra: { fin: { torsoYaw: 0.3 } },
  }),
  yeopjireugi: () => ({
    ch: { a: h(-0.12, -0.28, 0.02, 'fist', [0.75, -0.5, -0.45]), b: h(0.12, 0.0, 0.30, 'fist', [0.6, -0.7, -0.2]) },
    fin: { a: h(0.622, 0.0, 0.04, 'fist', [0.2, -0.4, -0.8], 0.4), b: hipR() },
    extra: { fin: { torsoYaw: 1.15, headYaw: -0.75, pelvisYaw: 0.1 }, ch: { torsoYaw: -0.15, headYaw: -0.5 } },
  }),
  // ---------------- high-grade (Yudanja) hand techniques ----------------
  tongmilgi: () => ({
    ch: { a: h(-0.13, 0.02, 0.22, 'palm', [0.7, -0.5, -0.3], 0.8), b: h(0.13, 0.02, 0.22, 'palm', [-0.7, -0.5, -0.3], 0.8) },
    fin: { a: h(-0.13, 0.08, 0.46, 'palm', [0.35, -0.7, -0.2], 0.8), b: h(0.13, 0.08, 0.46, 'palm', [-0.35, -0.7, -0.2], 0.8) },
  }),
  gyeopson: () => ({
    ch: { a: h(-0.08, -0.06, 0.20, 'knife', [0.7, -0.5, -0.3], 1.2), b: h(0.08, -0.06, 0.20, 'knife', [-0.7, -0.5, -0.3], -1.2) },
    fin: { a: h(-0.06, -0.04, 0.24, 'knife', [0.6, -0.7, -0.2], 1.2), b: h(0.06, -0.04, 0.24, 'knife', [-0.6, -0.7, -0.2], -1.2) },
  }),
  nalgae: () => ({
    ch: { a: h(0.20, 0.0, 0.18, 'knife', [0.6, -0.5, -0.3], -1.2), b: h(-0.20, 0.0, 0.18, 'knife', [-0.6, -0.5, -0.3], 1.2) },
    fin: { a: h(0.56, 0.06, 0.12, 'knife', [0.35, -0.4, -0.4], -1.2), b: h(-0.56, 0.06, 0.12, 'knife', [-0.35, -0.4, -0.4], 1.2) },
  }),
  'sonnal-eolgul-hecheo': () => ({
    ch: { a: h(-0.06, 0.16, 0.20, 'knife', [0.7, 0.2, -0.2], 1.4), b: h(0.06, 0.16, 0.20, 'knife', [-0.7, 0.2, -0.2], -1.4) },
    fin: { a: h(0.18, 0.35, 0.14, 'knife', [0.9, 0.4, 0.1], 1.4), b: h(-0.18, 0.35, 0.14, 'knife', [-0.9, 0.4, 0.1], -1.4) },
  }),
  'du-bamjumeok': () => ({
    ch: { a: h(-0.10, -0.20, 0.10, 'fist', [0.7, -0.5, -0.3], 1.2), b: h(0.10, -0.20, 0.10, 'fist', [-0.7, -0.5, -0.3], -1.2) },
    fin: { a: h(-0.14, 0.17, 0.42, 'fist', [0.35, -0.75, -0.2], 1.3), b: h(0.14, 0.17, 0.42, 'fist', [-0.35, -0.75, -0.2], -1.3) },
  }),
  'hansonnal-biteureo': () => ({
    ch: { a: h(-0.16, 0.02, 0.18, 'knife', [0.7, -0.1, -0.2], 1.3), b: guardR() },
    fin: { a: h(0.20, 0.28, 0.46, 'knife', [0.65, 0.2, -0.1], 1.4), b: guardR() },
  }),
  'hansonnal-arae': () => ({
    ch: { a: h(-0.10, 0.14, 0.14, 'knife', [0.7, 0.0, -0.2], 1.2), b: guardR() },
    fin: { a: h(-0.13, -0.40, 0.46, 'knife', [0.3, -0.35, -0.4], 1.3), b: guardR() },
  }),
  'anpalmok-geodeureo-bakkat': () => ({
    ch: { a: h(-0.06, 0.02, 0.26, 'fist', [0.6, -0.5, 0.15]), b: h(0.12, 0.0, 0.24, 'fist', [-0.6, -0.6, -0.1]) },
    fin: { a: h(0.16, 0.10, 0.42, 'fist', [0.35, -0.85, -0.25], 0.5), b: h(0.19, -0.16, 0.30, 'fist', [-0.4, -0.8, -0.2]) },
  }),
  'anpalmok-hecheo': () => ({
    ch: { a: h(-0.10, -0.06, 0.20, 'fist', [0.7, -0.5, 0.1]), b: h(0.10, -0.06, 0.20, 'fist', [-0.7, -0.5, 0.1]) },
    fin: { a: h(0.28, 0.04, 0.40, 'fist', [0.4, -0.8, -0.2]), b: h(-0.28, 0.04, 0.40, 'fist', [-0.4, -0.8, -0.2]) },
  }),
  'hwidulleo-makgi': () => ({
    ch: { a: h(0.10, 0.04, 0.26, 'knife', [0.6, -0.4, -0.2], 1.2), b: guardR() },
    fin: { a: h(-0.24, 0.02, 0.36, 'knife', [0.35, -0.8, -0.2], 1.2), b: guardR() },
    extra: { fin: { torsoYaw: 0.35 } },
  }),
  'hwidulleo-jabadanggi': () => ({
    ch: { a: h(-0.16, 0.08, 0.30, 'fist', [0.6, -0.5, -0.2]), b: h(0.16, 0.08, 0.30, 'fist', [-0.6, -0.5, -0.2]) },
    fin: { a: h(-0.14, -0.06, 0.05, 'fist', [0.7, -0.4, -0.3]), b: h(0.15, -0.26, -0.03, 'fist', [-0.75, -0.5, -0.45]) },
    extra: { fin: { torsoYaw: 0.2 } },
  }),
  'geumgang-yeopjireugi': () => ({
    ch: { a: h(-0.12, -0.20, 0.06, 'fist', [0.7, -0.5, -0.45]), b: h(0.12, -0.10, 0.24, 'palm', [-0.5, -0.7, -0.2]) },
    fin: { a: h(0.622, 0.0, 0.04, 'fist', [0.2, -0.4, -0.8], 0.4), b: h(0.10, 0.0, 0.30, 'palm', [-0.4, -0.75, -0.05]) },
    extra: { fin: { torsoYaw: 1.1, headYaw: -0.7, pelvisYaw: 0.1 } },
  }),
  'mok-sonnal-bakkat': () => ({
    ch: { a: h(-0.14, 0.16, 0.16, 'knife', [0.8, 0.2, -0.2], 1.4), b: hipR() },
    fin: { a: h(0.20, 0.10, 0.56, 'knife', [0.3, -0.5, -0.4], 1.3), b: hipR() },
    extra: { fin: { torsoYaw: 0.32, headYaw: -0.15 } },
  }),
  'mureup-nulleo': () => ({
    ch: { a: h(-0.08, 0.18, 0.12, 'palm', [0.7, 0.0, -0.2], 0.5), b: h(0.08, 0.18, 0.12, 'palm', [-0.7, 0.0, -0.2], -0.5) },
    fin: { a: h(-0.10, -0.40, 0.40, 'palm', [0.4, -0.5, -0.3], 1.0), b: h(0.10, -0.40, 0.40, 'palm', [-0.4, -0.5, -0.3], -1.0) },
  }),
  'batangson-nulleo': () => ({
    ch: { a: h(-0.10, 0.06, 0.20, 'palm', [0.7, -0.2, -0.2], 0.8), b: guardR() },
    fin: { a: h(-0.10, -0.38, 0.48, 'palm', [0.3, -0.55, -0.3], 1.0), b: guardR() },
  }),
  'arae-jeocheo': () => ({
    ch: { a: h(-0.10, -0.10, 0.10, 'spear', [0.7, -0.5, -0.3], 1.4), b: h(0.10, 0.0, 0.26, 'spear', [-0.5, -0.7, -0.2], 1.4) },
    fin: { a: h(-0.15, -0.26, 0.54, 'spear', [0.3, -0.4, -0.5], 1.5), b: h(0.14, 0.06, 0.30, 'palm', [-0.4, -0.7, -0.2], 1.2) },
  }),
  ageumson: () => ({
    ch: { a: h(0.14, 0.28, 0.0, 'knife', [0.85, 0.3, -0.2], 1.3), b: guardR() },
    fin: { a: h(-0.12, 0.12, 0.58, 'knife', [0.35, -0.35, -0.25], 1.4), b: guardR() },
    extra: { fin: { torsoYaw: 0.3 } },
  }),
  'palkkumchi-yeop': () => ({
    ch: { a: h(-0.14, 0.10, 0.08, 'fist', [0.65, -0.2, 0.4]), b: h(0.12, -0.06, 0.26, 'palm', [-0.5, -0.7, -0.1]) },
    fin: { a: h(0.14, 0.0, 0.12, 'fist', [0.0, -0.15, 1.0]), b: h(0.12, 0.0, 0.28, 'palm', [-0.4, -0.75, -0.05]) },
    extra: { fin: { torsoYaw: 0.9, headYaw: -0.5 } },
  }),
  'doljjeogwi': () => ({
    ch: { a: h(0.10, 0.20, 0.16, 'fist', [0.7, 0.1, -0.2]), b: h(0.12, 0.10, 0.22, 'fist', [-0.5, -0.6, -0.2]) },
    fin: { a: h(-0.14, 0.02, 0.44, 'fist', [0.35, -0.8, -0.2]), b: h(0.16, 0.0, 0.30, 'fist', [-0.4, -0.7, -0.2]) },
    extra: { fin: { torsoYaw: 0.25 } },
  }),
  oesanmakgi: () => ({
    ch: { a: h(-0.10, 0.20, 0.12, 'knife', [0.8, 0.2, -0.2], 1.4), b: h(0.10, 0.20, 0.12, 'knife', [-0.8, 0.2, -0.2], -1.4) },
    fin: { a: h(-0.14, 0.42, 0.20, 'knife', [0.9, 0.45, 0.1], 1.4), b: h(0.14, 0.38, 0.24, 'knife', [-0.9, 0.45, 0.1], -1.4) },
  }),
  taesanmilgi: () => ({
    ch: { a: h(-0.10, 0.06, 0.22, 'palm', [0.7, -0.4, -0.2], 0.8), b: h(0.10, 0.06, 0.22, 'palm', [-0.7, -0.4, -0.2], -0.8) },
    fin: { a: h(-0.12, 0.02, 0.50, 'palm', [0.35, -0.7, -0.2], 0.8), b: h(0.12, 0.02, 0.50, 'palm', [-0.35, -0.7, -0.2], -0.8) },
  }),
  'sonnal-arae-ssitgi': () => ({
    ch: { a: h(0.10, 0.24, 0.10, 'knife', [0.85, 0.3, -0.2], 1.4), b: guardR() },
    fin: { a: h(-0.04, -0.44, 0.42, 'knife', [0.25, -0.4, -0.4], 1.4), b: guardR() },
    extra: { fin: { torsoYaw: 0.25, torsoPitch: 0.15 } },
  }),
  // ---------------- extra Yudanja (black-belt forms) hand techniques ----------------
  geumgangmakgi: () => ({ // diamond block: one high block + one low guard forming a diamond
    ch: { a: h(-0.10, 0.10, 0.18, 'fist', [0.7, 0.0, -0.2], 1.0), b: h(0.10, -0.04, 0.18, 'fist', [-0.7, 0.0, -0.2], -1.0) },
    fin: { a: h(-0.16, 0.36, 0.28, 'fist', [0.9, 0.35, 0.1], 1.2), b: h(0.14, 0.06, 0.36, 'fist', [-0.4, -0.8, -0.2], -0.6) },
  }),
  'hansonnal-an': () => ({ // knifehand inward block (rear hand)
    ch: { a: h(0.22, 0.08, 0.26, 'knife', [0.2, -0.5, -0.55], 1.2), b: guardR() },
    fin: { a: h(-0.14, 0.14, 0.42, 'knife', [0.3, -0.8, -0.2], 1.4), b: hipR() },
  }),
  'batangson-ap': () => ({ // palmheel jaw strike forward
    ch: { a: h(-0.10, -0.10, 0.22, 'palm', [0.7, -0.45, -0.3], 0.5), b: aimR() },
    fin: { a: h(-0.10, 0.30, 0.50, 'palm', [0.45, -0.7, -0.2], 0.4), b: hipR() },
    extra: { fin: { torsoYaw: 0.3 } },
  }),
  taesanmakgi: () => ({ // mountain block: both palms pressed up/forward, elbows ~120°
    ch: { a: h(-0.10, 0.06, 0.16, 'palm', [0.7, -0.4, -0.2], 0.8), b: h(0.10, 0.06, 0.16, 'palm', [-0.7, -0.4, -0.2], -0.8) },
    fin: { a: h(-0.17, 0.38, 0.35, 'palm', [0.85, 0.3, 0.1], 0.8), b: h(0.17, 0.38, 0.35, 'palm', [-0.85, 0.3, 0.1], -0.8) },
  }),
  meongechigi: () => ({ // double elbow side strike
    ch: { a: h(-0.10, -0.06, 0.16, 'fist', [0.6, -0.5, -0.2]), b: h(0.10, -0.06, 0.16, 'fist', [-0.6, -0.5, -0.2]) },
    fin: { a: h(0.30, 0.04, 0.10, 'fist', [0.0, -0.1, 1.0], 0.5), b: h(-0.30, 0.04, 0.10, 'fist', [0.0, -0.1, 1.0], -0.5) },
  }),
  hwangsomakgi: () => ({ // bull block: one high block + one low block
    ch: { a: h(-0.10, 0.10, 0.16, 'fist', [0.7, 0.0, -0.2]), b: h(0.12, -0.10, 0.16, 'fist', [-0.7, 0.0, -0.2]) },
    fin: { a: h(-0.16, 0.38, 0.22, 'fist', [0.95, 0.35, 0.1], 1.2), b: h(0.16, -0.42, 0.36, 'fist', [-0.45, -0.25, -0.35]) },
  }),
  'eotgeoreo-eolgul': () => ({ // high cross (X) block at face height
    ch: { a: h(-0.12, -0.06, 0.16, 'knife', [0.7, -0.4, -0.2], 1.3), b: h(0.12, -0.06, 0.16, 'knife', [-0.7, -0.4, -0.2], -1.3) },
    fin: { a: h(0.14, 0.36, 0.22, 'knife', [0.85, 0.35, 0.1], 1.3), b: h(-0.14, 0.36, 0.22, 'knife', [-0.85, 0.35, 0.1], -1.3) },
  }),
  'dujumeok-heori': () => ({ // twin fists at the waist
    ch: { a: h(-0.12, -0.14, 0.20, 'fist', [0.7, -0.5, -0.3], 0.3), b: h(0.12, -0.14, 0.20, 'fist', [-0.7, -0.5, -0.3], -0.3) },
    fin: { a: h(-0.11, -0.30, 0.02, 'fist', [0.75, -0.5, -0.3], 0.3), b: h(0.11, -0.30, 0.02, 'fist', [-0.75, -0.5, -0.3], -0.3) },
  }),
  eopeojjireugi: () => ({ // horizontal fingertip thrust
    ch: { a: h(-0.10, -0.12, 0.10, 'spear', [0.7, -0.5, -0.3], 1.4), b: h(0.10, 0.0, 0.26, 'palm', [-0.5, -0.7, -0.2], 1.4) },
    fin: { a: h(-0.165, 0.10, 0.60, 'spear', [0.35, -0.4, -0.55], 1.57), b: h(0.14, 0.02, 0.34, 'palm', [-0.4, -0.7, -0.2], 1.3) },
    extra: { fin: { torsoYaw: 0.25 } },
  }),
  // ---------------- kicks: hands only (legs handled by the animator) ----------------
  apchagi: () => ({
    ch: { a: h(0.0, -0.12, 0.26), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
    fin: { a: h(0.0, -0.12, 0.26), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
  }),
  yeopchagi: () => ({
    ch: { a: h(0.0, -0.12, 0.26), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
    fin: { a: h(0.0, -0.12, 0.26), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
  }),
  dollyeochagi: () => ({
    ch: { a: h(0.0, -0.10, 0.26), b: h(0.0, -0.06, 0.30, 'fist', [-0.6, -0.8, -0.2]) },
    fin: { a: h(0.0, -0.10, 0.26), b: h(0.0, -0.06, 0.30, 'fist', [-0.6, -0.8, -0.2]) },
  }),
  naeryeochagi: () => ({
    ch: { a: h(0.0, -0.06, 0.30), b: h(0.0, -0.06, 0.30, 'fist', [-0.6, -0.8, -0.2]) },
    fin: { a: h(0.0, -0.12, 0.26), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
  }),
  dwichagi: () => ({
    ch: { a: h(0.0, -0.12, 0.26), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
    fin: { a: h(0.0, -0.12, 0.26), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
  }),
  huryeochagi: () => ({
    ch: { a: h(0.0, -0.08, 0.28), b: h(0.0, -0.08, 0.28, 'fist', [-0.6, -0.8, -0.2]) },
    fin: { a: h(0.0, -0.04, 0.30), b: h(0.0, -0.04, 0.30, 'fist', [-0.6, -0.8, -0.2]) },
  }),
  mureup: () => ({
    ch: { a: h(0.0, 0.12, 0.26, 'fist', [0.6, -0.3, -0.3]), b: h(0.0, 0.12, 0.26, 'fist', [-0.6, -0.3, -0.3]) },
    fin: { a: h(0.0, -0.16, 0.14, 'fist', [0.6, -0.6, -0.3]), b: h(0.0, -0.16, 0.14, 'fist', [-0.6, -0.6, -0.3]) },
  }),
  pyojeok: () => ({
    ch: { a: h(-0.04, 0.20, 0.30, 'palm', [0.5, -0.4, -0.2], 0.6), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
    fin: { a: h(-0.08, 0.20, 0.36, 'palm', [0.4, -0.4, -0.2], 0.6), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
  }),
  dubaldangseong: () => ({
    ch: { a: h(0.0, -0.12, 0.26), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
    fin: { a: h(0.0, -0.12, 0.26), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
  }),
  'ttwieo-ap': () => ({
    ch: { a: h(0.0, -0.12, 0.26), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
    fin: { a: h(0.0, -0.12, 0.26), b: h(0.0, -0.12, 0.26, 'fist', [-0.6, -0.8, -0.2]) },
  }),
};

P.chetdarijireugi = P['double-punch'];

export const KICK_CODES = new Set([
  'apchagi', 'yeopchagi', 'dollyeochagi', 'naeryeochagi', 'dwichagi', 'huryeochagi',
  'mureup', 'pyojeok', 'dubaldangseong', 'ttwieo-ap',
]);

// Techniques whose torso/head turn toward the SAME side as the working hand
// (side block / side punch). Every other technique turns the torso so the
// working shoulder advances (+yaw brings the right shoulder forward).
const SAME_SIDE_TURN = new Set(['sonnal-yeop', 'yeopjireugi', 'geumgang-yeopjireugi']);

function extraFor(code, ex, s) {
  if (!ex) return {};
  const out = { ...ex };
  const same = SAME_SIDE_TURN.has(code);
  const m = same ? s : -s;
  for (const k of ['torsoYaw', 'pelvisYaw', 'headYaw']) {
    if (out[k] !== undefined) out[k] = out[k] * m;
  }
  return out;
}

// Returns hand targets {L, R, extra} for a technique and phase ('ch' | 'fin').
export function handsFor(code, hand, phase) {
  const fn = P[code];
  if (!fn) return null;
  const isBoth = hand === 'B' || hand === undefined;
  if (isBoth) {
    const p = fn(1);
    return { L: p[phase].a, R: p[phase].b, extra: extraFor(code, p.extra?.[phase], 1), softOther: false };
  }
  const s = hand === 'L' ? 1 : -1;
  const p = fn(s);
  const a = mir(p[phase].a, s);
  const b = p[phase].b ? mir(p[phase].b, s) : null;
  const ex = extraFor(code, p.extra?.[phase], s);
  if (hand === 'L') return { L: a, R: b, extra: ex, softOther: !!p.softOther };
  return { L: b, R: a, extra: ex, softOther: !!p.softOther };
}

// Guard / chamber hands both fists at the belt (used during turns and set-ups).
export function guardHands(high = 0) {
  return {
    L: h(-0.085, -0.25 + high, 0.22, 'fist', [0.6, -0.8, -0.2]),
    R: h(0.085, -0.25 + high, 0.22, 'fist', [-0.6, -0.8, -0.2]),
  };
}

export const TECH_NAMES = Object.keys(P);
