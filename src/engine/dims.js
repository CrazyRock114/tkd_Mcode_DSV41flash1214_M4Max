// Shared body dimensions (metres) used by the rig, the IK target authoring and
// the offline pose audit. Root-local axes: +X = athlete's left, +Y = up, +Z = forward.
export const DIM = {
  ANKLE_H: 0.075,
  THIGH: 0.44,
  SHIN: 0.44,
  PELVIS_BASE: 0.94,
  UARM: 0.32,
  FARM: 0.31,
  SHOULDER: [0.185, 0.325, 0],   // relative to pelvis origin (waist + chest included)
  HIP: [0.092, -0.02, 0],
  HEAD_Y: 0.45,
  WAIST_Y: 0.07,                  // waist pivot above pelvis origin
  CHEST_Y: 0.13,                  // chest pivot above waist pivot
  SHOULDER_Y: 0.195,              // shoulder joint above chest pivot (0.325 - 0.13)
  TWIST_WAIST: 0.38,              // share of torso rotation carried by the waist segment
};

// Foot sole geometry (used to lift the ankle when the heel is raised)
export const FOOT = { LEN_FWD: 0.157, LEN_BACK: 0.10, SOLE: 0.075 };

export function heelUpLift(pitch) {
  // extra foot.y needed so the toe tip stays on the floor when the foot pitches toes-down
  return Math.max(0, FOOT.SOLE * Math.cos(pitch) + FOOT.LEN_FWD * Math.sin(pitch) - FOOT.SOLE);
}
