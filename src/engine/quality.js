// Adaptive render-quality presets (see AUDIT_REPORT_2026-12-17 · B3/B10).
// One shared DPR cap is used by the renderer, every world's camera fill-rate
// (setSize) and the post-processing composer so they can never drift apart.

/** Unified render-resolution cap: start at 1.5× (instead of the old 2×). */
export const DPR_CAP = 1.5;
/** Lowest pixel ratio the auto chain will fall back to. */
export const DPR_MIN = 1.0;

/** User-selectable modes in 我的道场 → 设置. */
export const QUALITY_MODES = [
  { id: 'auto', label: '自动（按帧率逐级降级）' },
  { id: 'high', label: '高（泛光 + 2048 阴影 + 1.5× 像素比）' },
  { id: 'medium', label: '中（关闭泛光 + 1024 阴影 + 1.5× 像素比）' },
  { id: 'low', label: '低（关闭泛光 + 1024 阴影 + 1× 像素比）' },
];

/** Fixed presets for the manual modes. */
export const QUALITY_PRESETS = {
  high: { id: 'high', bloom: true, shadowSize: 2048, dprCap: DPR_CAP },
  medium: { id: 'medium', bloom: false, shadowSize: 1024, dprCap: DPR_CAP },
  low: { id: 'low', bloom: false, shadowSize: 1024, dprCap: DPR_MIN },
};

/**
 * AUTO mode degradation chain (monotonic within a session so the picture never
 * flip-flops): high → medium (bloom off + shadow 1024) → low (pixel ratio 1.5→1.0).
 * Mirrors the three manual presets so the final step always reaches DPR_MIN.
 */
export const AUTO_CHAIN = [
  { id: 'auto-0', bloom: true, shadowSize: 2048, dprCap: DPR_CAP },
  { id: 'auto-1', bloom: false, shadowSize: 1024, dprCap: DPR_CAP },
  { id: 'auto-2', bloom: false, shadowSize: 1024, dprCap: DPR_MIN },
];

/**
 * Average frame-time threshold (ms) above which a measurement window counts
 * as "slow". 21 ms ≈ 47.6 fps, just above the 45 fps acceptance line.
 *
 * AUTO now judges the AVERAGE frame time of each 1.5 s window and only steps
 * down after AUTO_SLOW_WINDOWS consecutive slow windows. A single long frame
 * (boot shader compile, first render of a scene, GC pause) can no longer
 * spike an EMA above the line and permanently downgrade a 60 fps session —
 * that false positive was measured during the iteration-A browser retest.
 */
export const AUTO_FRAME_MS = 21.0;
/** Measurement window length (s). */
export const AUTO_WINDOW_SEC = 1.5;
/** Consecutive slow windows required before stepping down one level. */
export const AUTO_SLOW_WINDOWS = 2;
/** Grace period (s) after a level change or reset before measuring again. */
export const AUTO_COOLDOWN_SEC = 0.6;
/** Frames longer than this (s) are tab-switch stalls and are ignored. */
export const AUTO_IGNORE_DT = 0.25;

/**
 * Pure auto-quality controller (no DOM / renderer dependency so it can be
 * unit-tested): feed raw frame times, get the new auto level when it steps down.
 */
export class AutoQuality {
  constructor(level = 0) {
    this.level = Math.max(0, Math.min(AUTO_CHAIN.length - 1, level | 0));
    this._resetWindow(AUTO_COOLDOWN_SEC);
  }
  _resetWindow(cooldown) {
    this.accT = 0; this.accMs = 0; this.accN = 0;
    this.slowStreak = 0; this.cooldown = cooldown;
  }
  /** Reset to auto-0 and start a fresh cooldown window. */
  reset() {
    this.level = 0;
    this._resetWindow(AUTO_COOLDOWN_SEC);
  }
  /**
   * Feed one frame's raw delta time (seconds).
   * Returns the new level (number) when a step-down happened, otherwise null.
   */
  feed(rawDt) {
    if (!(rawDt > 0) || rawDt > AUTO_IGNORE_DT) return null; // tab-switch stalls
    if (this.cooldown > 0) { this.cooldown -= rawDt; return null; }
    this.accT += rawDt;
    this.accMs += rawDt * 1000;
    this.accN++;
    if (this.accT < AUTO_WINDOW_SEC) return null;
    const avgMs = this.accMs / Math.max(1, this.accN);
    this.accT = 0; this.accMs = 0; this.accN = 0;
    if (avgMs > AUTO_FRAME_MS) this.slowStreak++;
    else this.slowStreak = 0;
    if (this.slowStreak >= AUTO_SLOW_WINDOWS && this.level < AUTO_CHAIN.length - 1) {
      this.level++;
      this.slowStreak = 0;
      this.cooldown = AUTO_COOLDOWN_SEC; // let the new level settle before measuring again
      return this.level;
    }
    return null;
  }
}

export function presetFor(mode, autoLevel = 0) {
  if (mode === 'high' || mode === 'medium' || mode === 'low') return QUALITY_PRESETS[mode];
  const lvl = Math.max(0, Math.min(AUTO_CHAIN.length - 1, autoLevel | 0));
  return AUTO_CHAIN[lvl];
}

export function dprForCap(cap) {
  return Math.max(0.5, Math.min(window.devicePixelRatio || 1, cap));
}
