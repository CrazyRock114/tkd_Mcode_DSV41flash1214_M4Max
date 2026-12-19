// Visual poses for the sparring fighters (v2). Pure data (same shape as Fighter.apply).
// Root-local frame: +X = athlete's left, +Y = up, +Z = forward.
//
// All poses are authored in the canonical orthodox stance (left side leads; +X = left)
// and mirrored across the facing plane when f.stance < 0 (southpaw after a switch step).

import { ACTIONS, STEPS, FEINT, stepEase } from './kyorugi.js';
import { shoulderLocal, clampHandReach, hipLocal } from '../engine/poses.js';
import { DIM } from '../engine/dims.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 2);
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const mixP = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
// Rotate a pole vector about +Y (same handedness as the root-local frame).
const rotY = (v, a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
};

// Hand targets below are authored as root-local points for the neutral guard
// torso. Converted to shoulder-relative offsets (via `SH0`) so they follow the
// shoulders when the torso twists / the root spins — previously the shoulder
// moved while the target stayed put, which folded elbows down to 10°.
const NEUTRAL_POSE = {
  pelvis: { y: 0.85, z: 0.02, pitch: 0.03, yaw: 0, roll: 0 },
  torso: { pitch: 0.08, yaw: -0.42, roll: 0 },
};
const SH0 = {
  L: shoulderLocal(NEUTRAL_POSE, 'L'),
  R: shoulderLocal(NEUTRAL_POSE, 'R'),
};

const mkHand = (pos, elbow, shape = 'fist', twist = 0) => ({ pos: [...pos], elbow: [...elbow], shape, twist });

function mirrorHand(h) {
  return {
    ...h,
    pos: [-h.pos[0], h.pos[1], h.pos[2]],
    elbow: [-(h.elbow ? h.elbow[0] : 0), h.elbow ? h.elbow[1] : 0, h.elbow ? h.elbow[2] : 0],
    twist: -(h.twist || 0),
  };
}

function mirrorPose(p, yawBase) {
  const fx = Math.sin(yawBase), fz = Math.cos(yawBase), lx = Math.cos(yawBase), lz = -Math.sin(yawBase);
  const rx = p.root.x, rz = p.root.z;
  const mf = (ft) => {
    const dx = ft.x - rx, dz = ft.z - rz;
    const F = dx * fx + dz * fz, L = dx * lx + dz * lz;
    return {
      ...ft,
      x: rx + fx * F - lx * L,
      z: rz + fz * F - lz * L,
      yaw: 2 * yawBase - ft.yaw,
      roll: -(ft.roll || 0),
      pole: [-(ft.pole ? ft.pole[0] : 0), ft.pole ? ft.pole[1] : 0, ft.pole ? ft.pole[2] : 1],
    };
  };
  return {
    root: { ...p.root, yaw: 2 * yawBase - p.root.yaw },
    pelvis: { ...p.pelvis, yaw: -(p.pelvis.yaw || 0), roll: -(p.pelvis.roll || 0) },
    torso: { ...p.torso, yaw: -(p.torso.yaw || 0), roll: -(p.torso.roll || 0) },
    head: { ...p.head, yaw: -(p.head.yaw || 0), roll: -(p.head.roll || 0) },
    footL: mf(p.footR),
    footR: mf(p.footL),
    handL: mirrorHand(p.handR),
    handR: mirrorHand(p.handL),
  };
}

// ---------------------------------------------------------- foot planting ----
// Every fighter keeps world-space anchors for both feet. A planted foot stays
// at its anchor (it can never skate across the floor); it only leaves the
// ground in a lifted swing arc to a new landing spot. Free movement / knockback
// trigger alternating auto-steps, the 9 scripted steps drive explicit
// moving-foot + support-foot swings, the switch step hops both feet, and feet
// the animation lifts (kicks, feint knee pop, dash leap) follow the animated
// target while airborne.
const FOOT_STATE = new WeakMap();
const AIR_EPS = 0.012;
const KNEE_LOCK = (10 * Math.PI) / 180;
const LEG_MAX = 2 * DIM.THIGH * Math.sin((Math.PI - KNEE_LOCK) / 2);

export function getFootState(f) {
  let st = FOOT_STATE.get(f);
  if (!st) {
    st = {
      t: null, px: 0, pz: 0, vx: 0, vz: 0,
      L: { ax: 0, az: 0, swing: null, outX: 0, outZ: 0 },
      R: { ax: 0, az: 0, swing: null, outX: 0, outZ: 0 },
      airL: false, airR: false,
      last: 'R', gap: 0,
      stepRef: null, stepPlan: null, dashRef: null,
    };
    FOOT_STATE.set(f, st);
  }
  return st;
}

function startSwing(st, side, opts) {
  const fs = st[side];
  if (fs.swing) { fs.ax = fs.outX; fs.az = fs.outZ; } // re-seed from where the foot is now
  fs.swing = {
    elapsed: 0,
    dur: opts.dur,
    fromX: fs.ax, fromZ: fs.az,
    lift: opts.lift || 0.04,
    tag: opts.tag || 'auto',
    mode: opts.mode || 'auto',
    ease: opts.ease || 'smooth',
    bias: opts.bias || 0,
  };
}

function targetFor(ctx, side, sw) {
  const { st, raw, plan, f, vx, vz } = ctx;
  if (sw.mode === 'script' && plan && f.step) {
    const e = stepEase(clamp(f.step.t / plan.travel, 0, 1));
    const rd = plan.dist * (1 - e);
    return { x: raw[side].x + plan.dirx * rd, z: raw[side].z + plan.dirz * rd };
  }
  if (sw.mode === 'follow') {
    return { x: ctx.home[side].x, z: ctx.home[side].z };
  }
  const rem = Math.max(0, sw.dur - sw.elapsed);
  return {
    x: ctx.home[side].x + vx * (rem * 0.85 + sw.bias),
    z: ctx.home[side].z + vz * (rem * 0.85 + sw.bias),
  };
}

function reachRatio(pose, side, fx, fz, baseY) {
  const hip = hipLocal(pose, side);
  const ry = pose.root.yaw;
  const c = Math.cos(ry), s = Math.sin(ry);
  const wx = pose.root.x + hip[0] * c + hip[2] * s;
  const wz = pose.root.z - hip[0] * s + hip[2] * c;
  const hipY = (pose.root.y || 0) + hip[1];
  const dy = hipY - (baseY + DIM.ANKLE_H);
  const maxH = Math.sqrt(Math.max(0.02, LEG_MAX * LEG_MAX - dy * dy));
  return Math.hypot(fx - wx, fz - wz) / maxH;
}

function plantFeet(f, pose, time, baseY) {
  const st = getFootState(f);
  const raw = { L: pose.footL, R: pose.footR };
  let dt = st.t == null ? 0 : time - st.t;
  const reset = st.t == null || dt < 0 || dt > 0.25;
  if (reset) {
    dt = 0;
    st.vx = 0; st.vz = 0; st.px = f.x; st.pz = f.z;
    for (const s of ['L', 'R']) {
      const fs = st[s];
      fs.ax = raw[s].x; fs.az = raw[s].z; fs.swing = null;
      fs.outX = raw[s].x; fs.outZ = raw[s].z;
    }
    st.airL = raw.L.y - baseY > AIR_EPS;
    st.airR = raw.R.y - baseY > AIR_EPS;
    st.last = 'R'; st.gap = 0;
    st.stepRef = f.step || null; st.stepPlan = null; st.dashRef = null;
  }
  st.t = time;

  if (dt > 0) {
    const k = 1 - Math.exp(-dt * 14);
    st.vx += ((f.x - st.px) / dt - st.vx) * k;
    st.vz += ((f.z - st.pz) / dt - st.vz) * k;
    st.px = f.x; st.pz = f.z;
  }
  const v = Math.hypot(st.vx, st.vz);

  // ---- feet lifted by the animation (kicks, feint knee pop) ----
  const air = { L: raw.L.y - baseY > AIR_EPS, R: raw.R.y - baseY > AIR_EPS };
  for (const s of ['L', 'R']) {
    const was = s === 'L' ? st.airL : st.airR;
    if (air[s] !== was) {
      st[s].swing = null;
      if (!air[s]) { st[s].ax = raw[s].x; st[s].az = raw[s].z; }
      if (s === 'L') st.airL = air[s]; else st.airR = air[s];
    }
  }

  // ---- scripted step plan ----
  if (dt > 0) {
    if (f.step && f.step !== st.stepRef) {
      const S = STEPS[f.step.id];
      const lx = Math.cos(pose.root.yaw), lz = -Math.sin(pose.root.yaw);
      const sign = f.stance < 0 ? -1 : 1;
      const lead = sign > 0 ? 'L' : 'R', rear = sign > 0 ? 'R' : 'L';
      const latP = f.step.dx * lx + f.step.dz * lz;
      let mov = lead, sup = rear;
      if (S.kind === 'back') { mov = rear; sup = lead; }
      else if (S.kind === 'diag') { mov = latP >= 0 ? 'L' : 'R'; sup = mov === 'L' ? 'R' : 'L'; }
      for (const s of ['L', 'R']) {
        const fs = st[s];
        if (air[s]) continue;
        if (fs.swing) { fs.ax = fs.outX; fs.az = fs.outZ; fs.swing = null; }
      }
      st.stepPlan = {
        kind: S.kind, travel: S.travel, recover: S.recover, dist: S.dist,
        dirx: f.step.dx, dirz: f.step.dz, mov, sup,
        switch: S.kind === 'switch', movStarted: false, supStarted: false,
      };
    }
    if (!f.step) st.stepPlan = null;
    st.stepRef = f.step || null;
  }
  const plan = st.stepPlan;
  const planActive = !!(f.step && plan);

  // stance homes for auto steps (slightly narrowed while moving fast)
  const narrow = smooth(clamp((v - 0.2) / 1.6, 0, 1));
  const homeK = 1 - 0.32 * narrow;
  const ctx = {
    st, f, pose, raw, baseY, plan,
    vx: st.vx, vz: st.vz, v,
    home: {
      L: { x: f.x + (raw.L.x - f.x) * homeK, z: f.z + (raw.L.z - f.z) * homeK },
      R: { x: f.x + (raw.R.x - f.x) * homeK, z: f.z + (raw.R.z - f.z) * homeK },
    },
  };

  // ---- start planned swings ----
  if (dt > 0 && planActive) {
    const tt = f.step.t;
    if (plan.switch) {
      if (!plan.movStarted) {
        plan.movStarted = true; plan.supStarted = true;
        const dur = Math.max(0.10, plan.travel * 0.82);
        startSwing(st, 'L', { dur, lift: 0.10, tag: 'mov', mode: 'script' });
        startSwing(st, 'R', { dur, lift: 0.10, tag: 'mov', mode: 'script' });
      }
    } else {
      if (!plan.movStarted) {
        plan.movStarted = true;
        const slide = (plan.kind === 'front' || plan.kind === 'back') && plan.dist <= 0.55;
        startSwing(st, plan.mov, {
          dur: Math.max(0.085, plan.travel), lift: slide ? 0.045 : 0.08, tag: 'mov', mode: 'script',
        });
      }
      const supAt = plan.travel * 0.22;
      if (!plan.supStarted && tt >= supAt) {
        plan.supStarted = true;
        startSwing(st, plan.sup, {
          dur: Math.max(0.085, plan.travel - supAt + plan.recover * 0.55),
          lift: 0.05, tag: 'sup', mode: 'script', ease: 'out',
        });
      }
    }
  }

  // ---- advance swings ----
  if (dt > 0) {
    for (const s of ['L', 'R']) {
      if (air[s]) continue;
      const fs = st[s];
      const sw = fs.swing;
      if (!sw) continue;
      if (sw.mode === 'script' && !planActive) sw.mode = 'auto';
      sw.elapsed += dt;
      if (sw.elapsed >= sw.dur) {
        const tg = targetFor(ctx, s, sw);
        fs.ax = tg.x; fs.az = tg.z; fs.swing = null;
        st.last = s; st.gap = 0.008;
      }
    }
  }

  // ---- free-movement gait: dash leap + alternating auto steps ----
  if (dt > 0 && !planActive) {
    if (st.gap > 0) st.gap -= dt;
    if (f.dash) {
      if (f.dash !== st.dashRef) {
        st.dashRef = f.dash;
        if (!air.L) startSwing(st, 'L', { dur: 0.21, lift: 0.09, tag: 'dash', mode: 'follow' });
        if (!air.R) startSwing(st, 'R', { dur: 0.21, lift: 0.09, tag: 'dash', mode: 'follow' });
      }
    } else {
      st.dashRef = null;
    }
    if (!f.dash) {
      const swinging = (st.L.swing ? 1 : 0) + (st.R.swing ? 1 : 0);
      const order = st.last === 'L' ? ['R', 'L'] : ['L', 'R'];
      if (swinging === 0) {
        // 1) reach safety: a planted foot that would over-extend must step
        let forced = null;
        for (const s of order) {
          if (air[s]) continue;
          if (reachRatio(pose, s, st[s].ax, st[s].az, baseY) > 0.93) { forced = s; break; }
        }
        if (forced) {
          const dur = clamp(0.072 + 0.012 * v, 0.08, 0.10);
          startSwing(st, forced, {
            dur, lift: clamp(0.03 + 0.012 * v, 0.035, 0.06), tag: 'auto', mode: 'auto', bias: dur * 0.5,
          });
        } else if (st.gap <= 0) {
          // 2) stance home drifted away from the planted anchor
          const e0 = 0.115 + 0.03 * v;
          let pick = null, pickErr = 0;
          for (const s of order) {
            if (air[s]) continue;
            const fs = st[s], h = ctx.home[s];
            const err = Math.hypot(h.x - fs.ax, h.z - fs.az);
            if (err > e0 && err > pickErr) { pickErr = err; pick = s; }
          }
          if (pick) {
            const dur = clamp(0.07 + 0.014 * v, 0.078, 0.10);
            const lift = clamp(0.026 + 0.012 * v, 0.032, 0.055);
            startSwing(st, pick, { dur, lift, tag: 'auto', mode: 'auto', bias: dur * 0.45 });
          }
        }
      }
    }
  }

  // ---- write final foot positions ----
  for (const s of ['L', 'R']) {
    const fs = st[s], out = raw[s];
    if (air[s]) { fs.outX = out.x; fs.outZ = out.z; continue; }
    if (fs.swing) {
      const sw = fs.swing;
      const tg = targetFor(ctx, s, sw);
      const p = clamp(sw.elapsed / sw.dur, 0, 1);
      const e = sw.ease === 'out' ? 1 - Math.pow(1 - smooth(p), 1.7) : smooth(p);
      if (sw.mode === 'follow') {
        // stay with the moving body; only the initial offset decays (no lag)
        if (sw.fx0 === undefined) { sw.fx0 = tg.x - sw.fromX; sw.fz0 = tg.z - sw.fromZ; }
        fs.outX = tg.x - sw.fx0 * (1 - e);
        fs.outZ = tg.z - sw.fz0 * (1 - e);
      } else {
        fs.outX = lerp(sw.fromX, tg.x, e);
        fs.outZ = lerp(sw.fromZ, tg.z, e);
      }
      out.x = fs.outX; out.z = fs.outZ;
      out.y = baseY + sw.lift * Math.pow(Math.sin(Math.PI * p), 0.7);
    } else {
      fs.outX = fs.ax; fs.outZ = fs.az;
      out.x = fs.ax; out.z = fs.az;
      out.y = baseY;
    }
  }
}

export function kyorugiPose(f, time, baseY = 0) {
  const bob = Math.sin((f.bob || 0) * 9.2) * 0.012;
  const yawBase = f.yaw;
  const fx = Math.sin(yawBase), fz = Math.cos(yawBase), lx = Math.cos(yawBase), lz = -Math.sin(yawBase);
  const sign = f.stance < 0 ? -1 : 1;
  let rootYaw = yawBase;
  let rootY = 0;

  // ---- base fighting stance (orthodox: left foot & left hand lead) ----
  // foot local specs: lx (left+), lz (fwd+), y, yawRel, pitch, roll
  let footL = { lx: 0.10, lz: 0.32, y: 0, yawRel: 0.06, pitch: 0, roll: 0 };
  let footR = { lx: -0.15, lz: -0.30, y: 0, yawRel: -0.85, pitch: 0, roll: 0 };
  let pelvis = { y: 0.85 + bob, z: 0.02, pitch: 0.03, yaw: 0, roll: 0 };
  let torso = { pitch: 0.08, yaw: -0.42, roll: 0 };
  let head = { yaw: 0.38, pitch: 0.02, roll: 0 };
  let handL = mkHand([0.13, 1.40 + bob, 0.31], [0.55, -0.75, 0.1]);
  let handR = mkHand([-0.06, 1.34 + bob, 0.23], [-0.55, -0.8, 0.0]);
  let footLWorld = null, footRWorld = null;

  // world point from the facing frame: F forward, L left, Y height above platform
  const W = (F, L, Y) => ({ x: f.x + fx * F + lx * L, y: baseY + Y, z: f.z + fz * F + lz * L });
  // three-point kick path: start (ground) -> chamber -> extension
  const kickPath = (sF, sL, cF, cL, cY, eF, eL, eY, kc, ke, lift = 0) => {
    const s = W(sF, sL, 0), c = W(cF, cL, cY + lift), e = W(eF, eL, eY + lift);
    const a = mixP([s.x, s.y, s.z], [c.x, c.y, c.z], kc);
    const b = mixP(a, [e.x, e.y, e.z], ke);
    return { x: b[0], y: b[1], z: b[2] };
  };
  const guardedHands = (k = 1, high = 0) => {
    handL = mkHand(mix3(handL.pos, [0.13, 1.43 + bob + high, 0.28], k), [0.55, -0.65, 0.1]);
    handR = mkHand(mix3(handR.pos, [-0.06, 1.38 + bob + high, 0.22], k), [-0.55, -0.7, 0.0]);
  };

  // ---- hit stun ----
  if (f.stun > 0) {
    const k = clamp(f.stun / 0.34, 0, 1);
    torso.pitch = lerp(0.08, -0.24, k);
    torso.yaw = lerp(-0.42, -0.15, k);
    head.pitch = lerp(0.02, -0.18, k);
    head.yaw = 0.38;
    handL = mkHand(mix3(handL.pos, [0.38, 1.10, 0.18], k), [0.6, -0.7, 0.0]);
    handR = mkHand(mix3(handR.pos, [-0.38, 1.08, 0.14], k), [-0.6, -0.7, 0.0]);
    footL.lx += 0.06 * k; footL.lz -= 0.08 * k; footR.lz -= 0.10 * k;
    pelvis.y -= 0.04 * k;
    pelvis.z = 0.02 - 0.05 * k;
  } else if (f.guard && f.guardLine) {
    // ---- three guard lines ----
    const line = f.guardLine;
    const tight = f.guardT <= 0.16 ? 1 : 0; // parry window: tighter, heads-up pose
    if (line === 'high') {
      torso.pitch = 0.05; torso.yaw = -0.34;
      pelvis.y -= 0.02;
      head.pitch = 0.0;
      handL = mkHand([0.09 - 0.02 * tight, 1.55 + bob, 0.27], [0.6, -0.2, 0.2]);
      handR = mkHand([-0.07 + 0.02 * tight, 1.50 + bob, 0.23], [-0.6, -0.2, 0.2]);
      footL.lz = 0.30; footR.lz = -0.32;
    } else if (line === 'mid') {
      torso.pitch = 0.14; torso.yaw = -0.30;
      pelvis.y -= 0.045;
      head.pitch = 0.06;
      handL = mkHand([0.04, 1.26 + bob, 0.35], [0.45, -0.35, 0.25]);
      handR = mkHand([-0.04, 1.22 + bob, 0.34], [-0.45, -0.35, 0.25]);
      footL.lz = 0.30; footR.lz = -0.33;
      footL.lx = 0.13; footR.lx = -0.17;
    } else {
      // low line: drop the frame to smother front / push kicks
      torso.pitch = 0.22; torso.yaw = -0.26;
      pelvis.y -= 0.07;
      head.pitch = 0.12;
      handL = mkHand([0.07, 0.94 + bob, 0.36], [0.5, -0.45, 0.15]);
      handR = mkHand([-0.06, 0.90 + bob, 0.32], [-0.5, -0.45, 0.15]);
      footL.lz = 0.28; footR.lz = -0.36;
      footL.lx = 0.14; footR.lx = -0.18;
    }
  }

  // ---- dash ----
  if (f.dash) {
    const k = Math.sin(clamp(f.dash.t / 0.24, 0, 1) * Math.PI);
    const dF = f.dash.dx * fx + f.dash.dz * fz;
    const dL = (f.dash.dx * lx + f.dash.dz * lz) * sign;
    torso.pitch = lerp(torso.pitch, 0.30, k * Math.max(0, dF));
    torso.roll += 0.20 * dL * k;
    pelvis.y -= 0.05 * k;
    pelvis.z += 0.05 * dF * k;
    footL.lz = 0.22; footR.lz = -0.16; footL.lx = 0.09; footR.lx = -0.09;
    handL = mkHand([0.36, 1.10, 0.12], [0.6, -0.8, 0]);
    handR = mkHand([-0.34, 1.12, 0.10], [-0.6, -0.8, 0]);
  }

  // ---- feint (晃动): quick lead-knee / lead-hand twitch with a body sway ----
  if (f.feint) {
    const u = clamp(f.feint.t / FEINT.dur, 0, 1);
    const k = Math.sin(u * Math.PI);
    const sway = Math.sin(u * Math.PI * 2);
    torso.pitch += 0.15 * k;
    torso.roll += 0.10 * sway * k;
    torso.yaw += 0.10 * k;
    pelvis.y -= 0.045 * k;
    pelvis.z += 0.04 * k;
    head.yaw -= 0.06 * k;
    handL = mkHand(mix3(handL.pos, [0.10, 1.40, 0.44], k), [0.55, -0.6, 0.1]);
    handR = mkHand(mix3(handR.pos, [-0.08, 1.34, 0.26], k), [-0.55, -0.75, 0.0]);
    footL.lz += 0.10 * k;
    footL.y = 0.11 * k; // lead knee pops up (fake front kick)
    footL.pitch = 0.25 * k;
  }

  // ---- steps (9 kinds): upper body + weight shift. Foot paths live in
  // plantFeet(): the moving foot swings to its new home during `travel`, the
  // support foot stays planted and catches up during `recover`. ----
  if (f.step) {
    const S = STEPS[f.step.id];
    const tt = f.step.t;
    const u = clamp(tt / S.travel, 0, 1);
    const v = clamp((tt - S.travel) / S.recover, 0, 1);
    const sF = f.step.dx * fx + f.step.dz * fz;
    const sL = (f.step.dx * lx + f.step.dz * lz) * sign;
    const kU = smooth(u);
    if (S.kind === 'switch') {
      // 跳换步：双脚同时离地小跳，落位后已换架（stance 已翻转）
      const hop = Math.sin(clamp(tt / (S.travel + S.recover), 0, 1) * Math.PI);
      pelvis.y += 0.035 * hop;
      torso.pitch += 0.04 * hop;
    } else {
      const kR = smooth(v);
      torso.pitch += 0.10 * sF * kU * (1 - 0.4 * kR);
      torso.roll += 0.14 * sL * kU * (1 - 0.4 * kR);
      torso.yaw += 0.08 * sL * kU;
      pelvis.y -= 0.065 * kU * (1 - kR);
      pelvis.z += 0.03 * sF * kU;
    }
    guardedHands(0.6);
  }

  // ---- attacks (12 actions) ----
  if (f.act) {
    const A = ACTIONS[f.act.id];
    const t = f.act.t;
    const wEnd = f.act.w || A.windup;
    const aEnd = wEnd + A.active;
    const rEnd = aEnd + (A.follow ? A.follow.at : 0) + A.recover;
    const kCh = smooth(clamp(t / wEnd, 0, 1));
    const kEx = t <= wEnd ? 0 : t <= aEnd
      ? easeOut((t - wEnd) / A.active)
      : 1 - smooth(clamp((t - aEnd) / (rEnd - aEnd), 0, 1));
    const id = A.id;

    if (id === 'punch') {
      const ch = [-0.20, 1.06, 0.04];
      const ex = [-0.02, 1.36, 0.60];
      handR = mkHand(mix3(mix3([-0.06, 1.34 + bob, 0.23], ch, kCh), ex, kEx),
        mix3([-0.55, -0.8, 0], [-0.5, -0.6, -0.2], kEx), 'fist', 0.3 * kEx);
      handL = mkHand([lerp(0.13, 0.04, kEx), 1.40 - 0.08 * kEx + bob, lerp(0.31, 0.18, kEx)], [0.55, -0.75, 0]);
      torso.yaw = lerp(-0.42, 0.5, kEx) - 0.12 * kCh * (1 - kEx);
      torso.pitch = 0.1 + 0.05 * kEx;
      torso.roll = 0;
      pelvis.yaw = 0.10 * kEx;
      pelvis.z = 0.02 + 0.07 * kEx;
      footL.lz = 0.32 + 0.05 * kEx;
      head.yaw = 0.38 - 0.25 * kEx;
    } else if (id === 'front' || id === 'push') {
      // lead-leg linear kick (front kick to trunk / push kick to push the opponent back)
      const isPush = id === 'push';
      const s = [0.32, 0.10];
      const ch = isPush ? [0.40, 0.08, 0.46] : [0.36, 0.08, 0.44];
      const ex = isPush ? [0.90, 0.02, 1.00] : [0.86, 0.02, 1.02];
      const p = kickPath(s[0], s[1], ch[0], ch[1], ch[2], ex[0], ex[1], ex[2], kCh, kEx);
      footLWorld = {
        ...p, yaw: yawBase, pitch: lerp(isPush ? -0.35 : 0.25, isPush ? -0.35 : 0.5, kEx), roll: 0,
        pole: mix3([0.02, 0.05, 1.0], [-0.08, 0.20, 0.98], kEx),
      };
      rootYaw = yawBase + (isPush ? 0.25 : 0.10) * kEx;
      torso.pitch = 0.08 - (isPush ? 0.22 : 0.18) * kEx;
      torso.yaw = lerp(-0.42, -0.18, kEx);
      torso.roll = 0;
      pelvis.y += 0.025 * kEx;
      pelvis.z = 0.02 - (isPush ? 0.05 : 0.02) * kEx;
      handL = mkHand(mix3([0.13, 1.40 + bob, 0.31], [0.24, 1.08, 0.32], kEx), [0.55, -0.7, 0]);
      handR = mkHand(mix3([-0.06, 1.34 + bob, 0.23], [-0.02, 1.42, 0.24], kEx), [-0.55, -0.75, 0]);
      head.yaw = 0.38 - 0.2 * kEx;
    } else if (id === 'round' || id === 'high') {
      // rear-leg roundhouse (trunk / head)
      const high = id === 'high';
      const tw = high ? 1.16 : 1.0;
      const rollAmt = high ? 0.26 : 0.16;
      const ch = [0.18, -0.32, 0.50];
      const ex = high ? [0.49, 0.01, 1.55] : [0.86, 0.01, 0.95];
      const p = kickPath(-0.30, -0.15, ch[0], ch[1], ch[2], ex[0], ex[1], ex[2], kCh, kEx);
      rootYaw = yawBase + tw * kEx;
      footRWorld = {
        ...p, yaw: yawBase, pitch: lerp(0.5, high ? 0.6 : 1.1, kEx), roll: 0.35 * kEx,
        pole: mix3([-0.35, 0.20, 0.92], high ? [0.12, 0.83, 0.55] : [0.12, 0.14, 0.98], kEx),
      };
      footL.yawRel = 0.06 - 0.3 * tw * kEx;
      footL.lx = 0.08; footL.lz = 0.30;
      pelvis.y += (high ? 0.08 : 0.02) * kEx;
      pelvis.yaw = 0;
      pelvis.roll = rollAmt * kEx;
      torso.roll = rollAmt * 0.9 * kEx;
      torso.yaw = lerp(-0.42, 0.25, kEx);
      torso.pitch = lerp(0.08, high ? -0.28 : -0.2, kEx);
      head.yaw = 0.38 - 0.18 * kEx;
      head.pitch = -0.08 * kEx;
      handL = mkHand(mix3(handL.pos, [0.20, 1.26 + bob, 0.40], kCh), [0.55, -0.75, 0]);
      handR = mkHand(mix3(handR.pos, [-0.30, 1.08 + bob, 0.12], kCh), [-0.6, -0.7, 0]);
    } else if (id === 'axe') {
      // axe kick: rear leg lifts high then chops down on the head line
      const s = W(-0.30, -0.15, 0), chP = W(0.25, -0.02, 0.72), hiP = W(0.37, 0.0, 1.65), exP = W(0.75, -0.02, 0.95);
      const up = smooth(clamp(t / (wEnd * 0.55), 0, 1));
      const top = t <= wEnd * 0.55 ? 0 : smooth(clamp((t - wEnd * 0.55) / (wEnd * 0.45), 0, 1));
      const chop = t <= wEnd ? 0 : smooth(clamp((t - wEnd) / A.active, 0, 1));
      const ret = t <= aEnd ? 0 : smooth(clamp((t - aEnd) / A.recover, 0, 1));
      let q = [s.x, s.y, s.z];
      q = mixP(q, [chP.x, chP.y, chP.z], up);
      q = mixP(q, [hiP.x, hiP.y, hiP.z], top);
      q = mixP(q, [exP.x, exP.y, exP.z], chop);
      q = mixP(q, [s.x, s.y, s.z], ret);
      footRWorld = {
        x: q[0], y: q[1], z: q[2], yaw: yawBase,
        pitch: lerp(lerp(-0.35, 0.35, top), 1.1, chop) * (1 - ret * 0.9),
        roll: 0, pole: [-0.30, 0.62, 0.72],
      };
      footL.lx = 0.08; footL.lz = 0.30; footL.yawRel = 0.06 - 0.25 * kCh;
      rootYaw = yawBase + 0.25 * kCh * (1 - chop * 0.4);
      torso.pitch = 0.08 - 0.26 * top * (1 - chop) + 0.30 * chop * (1 - ret);
      torso.yaw = lerp(-0.42, 0.10, kCh * (1 - chop * 0.5));
      torso.roll = 0;
      pelvis.y += 0.05 * top * (1 - chop) - 0.02 * chop;
      head.yaw = 0.34;
      head.pitch = -0.10 * top * (1 - chop);
      guardedHands(0.8);
    } else if (id === 'side') {
      // side kick: body turns side-on, rear leg thrusts straight to the trunk
      rootYaw = yawBase + 1.45 * kEx;
      const s = [0.32, 0.10];
      const ch = [0.25, -0.30, 0.60];
      const ex = [0.86, -0.02, 0.99];
      const p = kickPath(-0.30, -0.15, ch[0], ch[1], ch[2], ex[0], ex[1], ex[2], kCh, kEx);
      footRWorld = {
        ...p, yaw: yawBase, pitch: 0.05, roll: -1.1 * kEx, pole: mix3([-0.40, 0.55, 0.73], [0.08, 0.16, 0.98], kEx),
      };
      const sp = W(s[0], s[1], 0);
      footLWorld = { x: sp.x, y: sp.y, z: sp.z, yaw: yawBase + 0.5 * kEx, pitch: 0, roll: 0, pole: rotY([0.25, 0, 1], 0.5 * kEx) };
      pelvis.y += 0.04 * kEx;
      pelvis.roll = 0.30 * kEx;
      torso.roll = 0.36 * kEx;
      torso.yaw = lerp(-0.42, -0.10, kEx);
      torso.pitch = 0.06 - 0.10 * kEx;
      head.yaw = 0.38 - 0.85 * kEx;
      handL = mkHand(mix3([0.13, 1.40 + bob, 0.31], [0.26, 1.24, 0.20], kCh), [0.6, -0.6, 0]);
      handR = mkHand(mix3([-0.06, 1.34 + bob, 0.23], [-0.16, 1.18, 0.10], kCh), [-0.6, -0.7, 0]);
    } else if (id === 'back') {
      // turning back kick: full spin, heel thrusts back along the facing line at the trunk
      const T = wEnd + A.active + A.recover;
      const spinA = Math.PI * 2 * smooth(clamp(t / (T * 0.92), 0, 1));
      rootYaw = yawBase + spinA;
      const p = kickPath(-0.30, -0.15, 0.18, -0.16, 0.56, 0.86, -0.02, 0.97, kCh, kEx);
      footRWorld = {
        ...p, yaw: yawBase, pitch: lerp(0.4, 0.95, kEx), roll: 0, pole: mix3([-0.25, 0.45, 0.86], [0.08, 0.14, 0.99], kEx),
      };
      const sp = W(0.32, 0.10, 0);
      footLWorld = {
        x: sp.x, y: sp.y, z: sp.z,
        yaw: yawBase + Math.sin(clamp(t / T, 0, 1) * Math.PI) * 1.5,
        pitch: 0, roll: 0, pole: rotY([0.25, 0, 1], Math.sin(clamp(t / T, 0, 1) * Math.PI) * 1.5),
      };
      pelvis.y += 0.02 * kEx;
      torso.pitch = 0.08 + 0.38 * kEx * (1 - 0.3 * kCh) * (1 - kEx * 0.2) + 0.10 * kCh * (1 - kEx);
      torso.yaw = lerp(-0.42, -0.2, kCh);
      torso.roll = 0;
      head.yaw = 0.38 - 0.85 * kCh * (1 - kEx * 0.5);
      handL = mkHand(mix3(handL.pos, [0.24, 1.12 + bob, 0.36], kEx), [0.6, -0.6, 0]);
      handR = mkHand(mix3(handR.pos, [-0.20, 1.10 + bob, 0.24], kEx), [-0.6, -0.6, 0]);
    } else if (id === 'hook') {
      // high hook kick: rear leg sweeps from outside to inside at head height
      const tw = 1.35;
      rootYaw = yawBase + tw * kEx;
      const ch = [0.36, -0.36, 1.26];
      const ex = [0.52, 0.20, 1.38];
      const p = kickPath(-0.30, -0.15, ch[0], ch[1], ch[2], ex[0], ex[1], ex[2], kCh, kEx);
      footRWorld = {
        ...p, yaw: yawBase, pitch: lerp(0.5, 0.25, kEx), roll: 0.45 * kEx, pole: mix3([-0.05, 0.95, 0.25], [0.35, 0.68, 0.65], kEx),
      };
      footL.lx = 0.08; footL.lz = 0.30; footL.yawRel = 0.06 - 0.3 * tw * kEx;
      pelvis.y += 0.06 * kEx;
      pelvis.roll = 0.24 * kEx;
      torso.roll = 0.32 * kEx;
      torso.yaw = lerp(-0.42, 0.34, kEx);
      torso.pitch = lerp(0.08, -0.24, kEx);
      head.yaw = 0.38 - 0.5 * kEx;
      handL = mkHand(mix3(handL.pos, [0.22, 1.24 + bob, 0.40], kCh), [0.55, -0.75, 0]);
      handR = mkHand(mix3(handR.pos, [-0.30, 1.08 + bob, 0.16], kCh), [-0.6, -0.7, 0]);
    } else if (id === 'narae') {
      // double kick (双飞): rear leg then lead leg, body briefly airborne
      const T = wEnd + A.active + A.follow.at + A.recover;
      const t1 = wEnd + A.active;
      const t2 = t1 + A.follow.at;
      const hop = Math.sin(clamp(t / T, 0, 1) * Math.PI) * 0.07;
      rootY = hop;
      const k1ex = t <= wEnd ? 0 : easeOut(clamp((t - wEnd) / A.active, 0, 1));
      const k1ret = t <= t1 ? 0 : smooth(clamp((t - t1) / 0.16, 0, 1));
      const k2ch = smooth(clamp((t - wEnd * 0.5) / (wEnd * 0.5 + A.active), 0, 1));
      const k2ex = t <= t1 ? 0 : easeOut(clamp((t - t1) / A.follow.at, 0, 1));
      const k2ret = t <= t2 ? 0 : smooth(clamp((t - t2) / A.recover, 0, 1));
      // right (rear) leg first
      const p1 = kickPath(-0.30, -0.15, 0.28, -0.30, 0.72, 0.82, 0.02, 1.05, kCh, k1ex, hop);
      const r0 = W(-0.30, -0.15, 0);
      const p1b = { x: lerp(p1.x, r0.x, k1ret), y: lerp(p1.y, r0.y, k1ret), z: lerp(p1.z, r0.z, k1ret) };
      footRWorld = {
        ...p1b, yaw: yawBase, pitch: lerp(0.4, 1.05, k1ex), roll: 0.3 * k1ex, pole: mix3([-0.42, 0.70, 0.58], [0.13, 0.24, 0.96], k1ex * (1 - k1ret)),
      };
      // left (lead) leg second
      const p2 = kickPath(0.32, 0.10, 0.26, 0.28, 0.74, 0.82, -0.04, 1.05, k2ch, k2ex, hop);
      const l0 = W(0.32, 0.10, 0);
      const p2b = { x: lerp(p2.x, l0.x, k2ret), y: lerp(p2.y, l0.y + hop, k2ret), z: lerp(p2.z, l0.z, k2ret) };
      footLWorld = {
        ...p2b, yaw: yawBase, pitch: lerp(0.3, 1.0, k2ex), roll: -0.3 * k2ex, pole: mix3([0.42, 0.70, 0.58], [-0.13, 0.24, 0.96], k2ex * (1 - k2ret)),
      };
      rootYaw = yawBase + 0.5 * k1ex * (1 - k1ret) - 0.45 * k2ex * (1 - k2ret);
      pelvis.y += 0.03 + hop;
      pelvis.roll = 0.16 * k1ex * (1 - k1ret) - 0.14 * k2ex * (1 - k2ret);
      torso.roll = 0.2 * k1ex * (1 - k1ret) - 0.18 * k2ex * (1 - k2ret);
      torso.yaw = lerp(-0.42, 0.2, k1ex * (1 - k1ret)) + lerp(0, -0.3, k2ex * (1 - k2ret));
      torso.pitch = 0.08 - 0.15 * Math.max(k1ex * (1 - k1ret), k2ex * (1 - k2ret));
      head.yaw = 0.34 - 0.16 * k1ex * (1 - k1ret) + 0.16 * k2ex * (1 - k2ret);
      guardedHands(0.9);
    } else if (id === 'tornado' || id === 'spin') {
      // full-spin kicks: tornado = spinning roundhouse (high), spin = back spinning hook (high, breaks guard)
      const isSpin = id === 'spin';
      const T = wEnd + A.active + A.recover;
      const spinA = Math.PI * 2 * smooth(clamp(t / (wEnd + A.active * 0.72), 0, 1));
      rootYaw = yawBase + spinA;
      const ch = isSpin ? [0.10, -0.44, 1.28] : [0.18, -0.30, 0.52];
      const ex = isSpin ? [0.48, 0.26, 1.40] : [0.40, 0.02, 1.58];
      const p = kickPath(-0.30, -0.15, ch[0], ch[1], ch[2], ex[0], ex[1], ex[2], kCh, kEx);
      footRWorld = {
        ...p, yaw: yawBase, pitch: lerp(0.5, isSpin ? 0.2 : 0.45, kEx),
        roll: (isSpin ? -0.9 : -0.6) * kEx, pole: isSpin ? mix3([-0.15, 0.92, 0.35], [0.42, 0.70, 0.58], kEx) : mix3([-0.35, 0.20, 0.92], [0.12, 0.86, 0.50], kEx),
      };
      const hop = Math.sin(clamp(t / T, 0, 1) * Math.PI);
      const sp = W(0.26, 0.06, 0);
      footLWorld = {
        x: sp.x, y: sp.y + 0.05 * hop, z: sp.z,
        yaw: yawBase + 0.9 * hop, pitch: 0.3 * hop, roll: 0, pole: rotY([0.25, 0, 1], 0.9 * hop),
      };
      pelvis.y += 0.10 * kEx;
      pelvis.roll = (isSpin ? 0.3 : 0.26) * kEx;
      torso.roll = (isSpin ? 0.4 : 0.32) * kEx;
      torso.yaw = lerp(-0.3, -0.15, kCh);
      torso.pitch = lerp(0.08, -0.24, kEx);
      head.yaw = 0.2 - 0.1 * kEx;
      head.pitch = -0.08 * kEx;
      handL = mkHand(mix3(handL.pos, [0.22, 1.24 + bob, 0.40], kCh), [0.6, -0.7, 0]);
      handR = mkHand(mix3(handR.pos, [-0.30, 1.10 + bob, 0.18], kCh), [-0.6, -0.6, 0]);
    }
  }

  // ---- foot targets ----
  // Knee hints are authored in the base facing frame; apply() rotates foot.pole
  // by the root yaw (which includes the spin / twist), so convert to root-local.
  const poleToRoot = (p) => rotY(p, yawBase - rootYaw);
  const mkFoot = (sp, rYaw, sx) => {
    const fxr = Math.sin(rYaw), fzr = Math.cos(rYaw), lxr = Math.cos(rYaw), lzr = -Math.sin(rYaw);
    // Default knee direction turns with the foot's own yaw so it tracks the toes.
    const basePole = sp.pole || rotY([sx * 0.25, 0, 1], sp.yawRel || 0);
    return {
      x: f.x + lxr * sp.lx + fxr * sp.lz, y: (sp.y || 0) + baseY, z: f.z + lzr * sp.lx + fzr * sp.lz,
      yaw: rYaw + (sp.yawRel || 0), pitch: sp.pitch || 0, roll: sp.roll || 0,
      pole: poleToRoot(basePole),
    };
  };
  const FL = footLWorld ? { ...footLWorld, pole: poleToRoot(footLWorld.pole) } : mkFoot(footL, rootYaw, 1);
  const FR = footRWorld ? { ...footRWorld, pole: poleToRoot(footRWorld.pole) } : mkFoot(footR, rootYaw, -1);

  const pose = {
    root: { x: f.x, y: baseY + rootY, z: f.z, yaw: rootYaw },
    pelvis,
    torso, head,
    footL: FL, footR: FR,
    handL, handR,
  };
  // ---- hands follow the shoulders ----
  // Targets are authored against the neutral guard torso; shift them by how far
  // the actual shoulder moved (torso twist / lean / root spin) so the arm shape
  // is preserved instead of collapsing when the shoulder swings past the target.
  const shL = shoulderLocal(pose, 'L'), shR = shoulderLocal(pose, 'R');
  pose.handL = clampHandReach(pose, {
    ...handL,
    pos: [handL.pos[0] + shL[0] - SH0.L[0], handL.pos[1] + shL[1] - SH0.L[1], handL.pos[2] + shL[2] - SH0.L[2]],
  }, 'L');
  pose.handR = clampHandReach(pose, {
    ...handR,
    pos: [handR.pos[0] + shR[0] - SH0.R[0], handR.pos[1] + shR[1] - SH0.R[1], handR.pos[2] + shR[2] - SH0.R[2]],
  }, 'R');
  const out = f.stance < 0 ? mirrorPose(pose, yawBase) : pose;
  plantFeet(f, out, time, baseY);
  return out;
}

// Referee idle pose (standing at the back of the court, hands ready)
export function refereePose(time, baseY = 0, x = 0, z = -4.4) {
  const bob = Math.sin(time * 1.4) * 0.008;
  return {
    root: { x, y: baseY, z, yaw: 0 },
    pelvis: { y: 0.925 + bob, z: 0, pitch: 0, yaw: 0, roll: 0 },
    torso: { pitch: 0.03, yaw: 0, roll: 0 },
    head: { yaw: Math.sin(time * 0.5) * 0.15, pitch: 0.02 },
    footL: { x: x + 0.14, y: baseY, z, yaw: 0.12, pitch: 0, roll: 0, pole: [0.25, 0, 1] },
    footR: { x: x - 0.14, y: baseY, z, yaw: -0.12, pitch: 0, roll: 0, pole: [-0.25, 0, 1] },
    handL: { pos: [0.24, 1.04, 0.18], elbow: [0.6, -0.7, -0.2], shape: 'fist', twist: 0 },
    handR: { pos: [-0.24, 1.04, 0.18], elbow: [-0.6, -0.6, -0.1], shape: 'fist', twist: 0 },
  };
}

// Victory / defeat pose after the match (winner raises both arms, loser hands on knees)
export function endPose(f, win, time, baseY = 0) {
  const yaw = f.yaw;
  const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
  const W = (ax, az) => ({ x: f.x + lx * ax + fx * az, z: f.z + lz * ax + fz * az });
  const bob = win ? Math.sin(time * 5) * 0.03 : Math.sin(time * 2.2) * 0.008;
  if (win) {
    const arm = 2.35 + Math.sin(time * 6) * 0.08;
    return {
      root: { x: f.x, y: baseY + Math.abs(Math.sin(time * 5)) * 0.03, z: f.z, yaw },
      pelvis: { y: 0.9 + bob * 0.4, z: 0, pitch: 0, yaw: 0, roll: 0 },
      torso: { pitch: -0.06, yaw: 0, roll: 0 },
      head: { yaw: 0, pitch: -0.18 },
      footL: { x: W(0.14, 0.02).x, y: baseY, z: W(0.14, 0.02).z, yaw: yaw + 0.1, pitch: 0, roll: 0, pole: [0.25, 0, 1] },
      footR: { x: W(-0.14, 0.02).x, y: baseY, z: W(-0.14, 0.02).z, yaw: yaw - 0.1, pitch: 0, roll: 0, pole: [-0.25, 0, 1] },
      handL: { pos: [0.44, 1.66 + bob, 0.1], elbow: [0.9, 0.15, 0.1], shape: 'fist', twist: 0 },
      handR: { pos: [-0.44, 1.66 + bob, 0.1], elbow: [-0.9, 0.15, 0.1], shape: 'fist', twist: 0 },
    };
  }
  return {
    root: { x: f.x, y: baseY, z: f.z, yaw },
    pelvis: { y: 0.8, z: 0.05, pitch: 0.12, yaw: 0, roll: 0 },
    torso: { pitch: 0.42, yaw: 0, roll: 0 + bob * 3 },
    head: { yaw: 0, pitch: 0.25 },
    footL: { x: W(0.16, 0.34).x, y: baseY, z: W(0.16, 0.34).z, yaw: yaw + 0.05, pitch: 0, roll: 0, pole: [0.25, 0, 1] },
    footR: { x: W(-0.16, 0.30).x, y: baseY, z: W(-0.16, 0.30).z, yaw: yaw - 0.05, pitch: 0, roll: 0, pole: [-0.25, 0, 1] },
    handL: { pos: [0.20, 0.86, 0.42], elbow: [0.6, -0.2, -0.4], shape: 'fist', twist: 0 },
    handR: { pos: [-0.20, 0.86, 0.42], elbow: [-0.6, -0.2, -0.4], shape: 'fist', twist: 0 },
  };
}
