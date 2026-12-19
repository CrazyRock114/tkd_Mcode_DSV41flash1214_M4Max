// "节奏演武" — rhythm scoring model for poomsae.
// Maps the WT framework (Accuracy 4.0 + Presentation 6.0) onto key timing:
//   Accuracy  : Perfect +0, Good −0.05, Miss −0.3, stray key −0.1  (floor 0)
//   Presentation (6.0): rhythm/timing 2.0 + speed/power/combo 2.0 + energy (kihap) 2.0
// This is a TRAINING SCORE, not an official judges' score.

import { TECHS, LANE_KEYS, countTitle } from '../data/poomsae.js';
import { buildTimeline } from '../engine/poomsae-animator.js';

export const JUDGE_MS = { perfect: 110, good: 220 };
export const LANE_ORDER = ['block', 'strike', 'kick', 'kihap'];
export const ACC_PENALTY = { good: 0.05, miss: 0.3, stray: 0.1 };

export const GRADES = [
  { min: 9.2, grade: 'S', stars: 3, zh: '神形兼备', en: 'Mastery' },
  { min: 8.3, grade: 'A', stars: 3, zh: '气韵生动', en: 'Excellent' },
  { min: 7.0, grade: 'B', stars: 2, zh: '中规中矩', en: 'Solid' },
  { min: 5.5, grade: 'C', stars: 1, zh: '尚需打磨', en: 'Developing' },
  { min: 0, grade: 'D', stars: 0, zh: '重新站桩', en: 'Needs practice' },
];

export function gradeFor(total) {
  return GRADES.find((g) => total >= g.min) || GRADES[GRADES.length - 1];
}

export function createRhythmSession(form, opts = {}) {
  const speed = opts.speed ?? 1;
  const leadIn = (opts.leadIn ?? 4.2) * 1000;
  const tl = buildTimeline(form);
  const notes = [];
  const counts = [];
  tl.counts.forEach((c, i) => {
    const meta = {
      index: i, count: c, title: countTitle(c.count),
      start: leadIn + (c.t0 / speed) * 1000, end: leadIn + (c.t1 / speed) * 1000, hits: [],
    };
    counts.push(meta);
    for (const h of c.hits) {
      let label = '气合';
      if (h.lane !== 'kihap') {
        let last = null;
        for (const p of c.count.parts) if (TECHS[p[0]].lane === h.lane) last = p;
        if (last) label = TECHS[last[0]].zh + (last[1] === 'L' ? '（左）' : last[1] === 'R' ? '（右）' : '');
      }
      const n = {
        lane: h.lane, key: LANE_KEYS[h.lane], t: leadIn + (h.t / speed) * 1000,
        count: i, state: 'pending', delta: 0, judge: null, quality: 0, label,
      };
      notes.push(n);
      meta.hits.push(n);
    }
  });
  notes.sort((a, b) => a.t - b.t);
  const totalNotes = notes.length;
  const kihapNotes = notes.filter((n) => n.lane === 'kihap');

  const S = {
    tl, form, speed, leadIn, notes, counts, totalNotes,
    duration: leadIn + (tl.duration / speed) * 1000 + 1500,
    acc: 4.0, energy: 0.35, combo: 0, maxCombo: 0,
    cnt: { perfect: 0, good: 0, miss: 0, stray: 0 },
    qualitySum: 0, timingSum: 0, kihapQ: [],
    finished: false, result: null, fx: [],
    cursor: 0,
  };

  const fx = (type, data) => S.fx.push({ type, ...data });

  S.countAt = (songMs) => {
    if (songMs < counts[0].start - 600) return { index: -1, progress: 0 };
    if (songMs >= counts[counts.length - 1].end) return { index: counts.length - 1, progress: 1 };
    let lo = 0, hi = counts.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (counts[mid].end <= songMs) lo = mid + 1; else hi = mid; }
    const c = counts[lo];
    return { index: lo, progress: Math.max(0, Math.min(1, (songMs - c.start) / (c.end - c.start))) };
  };

  S._judge = (n, judge, delta) => {
    n.judge = judge; n.delta = delta; n.state = 'hit';
    const ad = Math.abs(delta);
    if (judge === 'perfect') { n.quality = 1; S.cnt.perfect++; S.energy += n.lane === 'kihap' ? 0.15 : 0.085; S.acc = Math.min(4, S.acc); }
    else { n.quality = 0.72; S.cnt.good++; S.energy += n.lane === 'kihap' ? 0.08 : 0.05; S.acc -= ACC_PENALTY.good; }
    const tq = judge === 'perfect' ? 1 : 1 - 0.55 * Math.min(1, (ad - JUDGE_MS.perfect) / (JUDGE_MS.good - JUDGE_MS.perfect));
    S.timingSum += tq; S.qualitySum += n.quality;
    S.combo++; S.maxCombo = Math.max(S.maxCombo, S.combo);
    if (n.lane === 'kihap') S.kihapQ.push(n.quality);
    S.energy = Math.min(1, S.energy);
    fx('judge', { judge, lane: n.lane, count: n.count, label: n.label });
  };

  // Evaluate a key press in a lane at session time songMs.
  S.press = (lane, songMs) => {
    if (S.finished) return null;
    // expire missed notes first
    S.update(songMs);
    let best = null;
    for (const n of notes) {
      if (n.lane !== lane || n.state !== 'pending') continue;
      if (n.t < songMs - JUDGE_MS.good) continue;
      if (n.t > songMs + JUDGE_MS.good) break; // sorted by t
      if (!best || Math.abs(n.t - songMs) < Math.abs(best.t - songMs)) best = n;
    }
    if (best) {
      const d = songMs - best.t;
      const ad = Math.abs(d);
      S._judge(best, ad <= JUDGE_MS.perfect ? 'perfect' : 'good', d);
      return best;
    }
    // stray key
    S.cnt.stray++; S.acc -= ACC_PENALTY.stray; S.combo = 0; S.energy = Math.max(0, S.energy - 0.08);
    fx('stray', { lane });
    return null;
  };

  // Advance the clock: mark overdue notes as missed. Returns the current combo etc.
  S.update = (songMs) => {
    if (S.finished) return;
    for (const n of notes) {
      if (n.state !== 'pending') continue;
      if (n.t > songMs - JUDGE_MS.good) break;
      n.state = 'miss'; n.judge = 'miss'; n.delta = songMs - n.t; n.quality = 0;
      S.cnt.miss++; S.acc -= ACC_PENALTY.miss; S.combo = 0; S.energy = Math.max(0, S.energy - 0.12);
      fx('judge', { judge: 'miss', lane: n.lane, count: n.count, label: n.label });
    }
  };

  S.finalize = () => {
    if (S.finished) return S.result;
    S.finished = true;
    S.acc = Math.max(0, Math.min(4, S.acc));
    const N = Math.max(1, totalNotes);
    const rhythm = 2.0 * Math.max(0, Math.min(1, S.timingSum / N));
    const power = 2.0 * Math.max(0, Math.min(1, 0.6 * (S.qualitySum / N) + 0.4 * (S.maxCombo / N)));
    const energy = 2.0 * Math.max(0, Math.min(1, S.energy));
    const pres = rhythm + power + energy;
    const total = Math.round((S.acc + pres) * 100) / 100;
    const g = gradeFor(total);
    S.result = {
      formId: form.id, total, acc: Math.round(S.acc * 100) / 100, pres: Math.round(pres * 100) / 100,
      rhythm: Math.round(rhythm * 100) / 100, power: Math.round(power * 100) / 100, energy: Math.round(energy * 100) / 100,
      grade: g.grade, stars: g.stars, gradeZh: g.zh, gradeEn: g.en,
      counts: { ...S.cnt }, totalNotes, maxCombo: S.maxCombo, kihap: { hit: S.kihapQ.length, total: kihapNotes.length },
    };
    return S.result;
  };

  return S;
}

// Drum cues for the rhythm mode, in session-ms offsets from the lead-in start.
export function rhythmCues(session) {
  const cues = [];
  cues.push({ t: 0, kind: 'G', gain: 0.9, label: 'start' });
  for (const c of session.counts) {
    const ct = c.count;
    const strong = ct.kihap || c.hits.length >= 2;
    cues.push({ t: c.start, kind: strong ? 'T' : 'K', gain: 0.85 });
    cues.push({ t: c.end - 40, kind: 'H', gain: 0.8 });
    for (const n of c.hits) {
      if (n.lane === 'kihap') cues.push({ t: n.t, kind: 'G', gain: 1.0 });
      else cues.push({ t: n.t, kind: 'R', gain: 0.7 });
    }
  }
  cues.sort((a, b) => a.t - b.t);
  return cues;
}
