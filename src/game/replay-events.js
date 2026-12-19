// Replay event semantics + storage-size guard (pure, no DOM).
//
// 1) Combo/chain semantics: only `attack` events participate. Steps (`step`)
//    and feints (`feint`) never count and break the chain; being hit (the
//    opponent scores), being parried, going out, or the action window expiring
//    also reset the chain. A chained attack is only valid while the previous
//    action could still be cancelled (gap ≤ that action's total duration).
// 2) Hit-combo (`连击`) uses the shared HIT_COMBO_TIMEOUT (1.8 s) and resets
//    when the fighter gets hit or a new round starts.
// 3) trimReplayForStorage() guarantees a single stored replay is ≤ 300 KB:
//    decimate frames first, drop the spammy `tired` events next, then lower-
//    value events in a fixed order; never mutates the input object.
import {
  ACTIONS, STEPS, actionTotal, HIT_COMBO_TIMEOUT,
} from './kyorugi.js';

export const MAX_REPLAY_BYTES = 300 * 1024; // 307,200 bytes
export const TIME_EPS = 0.016; // tolerance for 2-decimal event times

export const ALL_EVENT_TYPES = new Set([
  'matchSetup', 'countdown', 'tick', 'roundIntro', 'roundStart', 'roundEnd',
  'timeUp', 'rest', 'attack', 'score', 'block', 'wrongBlock', 'guardCrush',
  'guardBreak', 'parry', 'evade', 'whiff', 'step', 'feint', 'dash', 'tired',
  'aiBite', 'gamjeom', 'out', 'passiveWarn', 'matchEnd',
]);
// Types that KyorugiMatch.emit() records into replay.events (others are live-only).
export const REPLAY_EVENT_TYPES = new Set([
  'roundIntro', 'roundStart', 'roundEnd', 'timeUp', 'rest', 'attack', 'score',
  'block', 'wrongBlock', 'guardCrush', 'guardBreak', 'parry', 'evade', 'whiff',
  'step', 'feint', 'dash', 'tired', 'aiBite', 'gamjeom', 'out', 'passiveWarn',
]);
export const SCORE_TAGS = ['first', 'counter', 'intercept', 'combo'];

export function byteLength(str) {
  return new TextEncoder().encode(String(str)).length;
}
export function replayBytes(rp) {
  return byteLength(JSON.stringify(rp));
}

const isBySideEvent = (type) => type === 'block' || type === 'wrongBlock' || type === 'guardCrush' || type === 'evade';
function actorSide(e) {
  return isBySideEvent(e.type) ? e.by : e.side;
}

/**
 * Derive combo/chain stats for one side strictly from replay events.
 * Returns { side, chains, maxChain, comboHits, maxCombo, violations }.
 */
export function deriveComboStats(events = [], side = 'blue', opts = {}) {
  const hitTimeout = opts.hitComboTimeout ?? HIT_COMBO_TIMEOUT;
  let chainActive = false;
  let chain = 0;
  let chains = 0;
  let maxChain = 0;
  let lastAttack = null; // { t, action }
  let combo = 0;
  let maxCombo = 0;
  let lastHitT = -Infinity;
  let comboHits = 0;
  const violations = [];
  const resetChain = () => { chainActive = false; chain = 0; };

  for (const e of events || []) {
    if (!e || typeof e !== 'object') { violations.push({ rule: 'bad-event' }); continue; }
    const ty = e.type;
    const t = Number(e.t) || 0;
    if (!REPLAY_EVENT_TYPES.has(ty)) {
      violations.push({ t, type: ty, rule: 'unknown-type' });
      continue;
    }
    if (ty === 'attack') {
      if (e.side !== side) continue;
      const prev = lastAttack;
      const prevTotal = prev && ACTIONS[prev.action] ? actionTotal(ACTIONS[prev.action]) : 0;
      const gapOK = !!prev && prevTotal > 0 && (t - prev.t) <= prevTotal + TIME_EPS;
      const wantsChain = e.chained === true;
      const valid = wantsChain && chainActive && gapOK;
      if (wantsChain && !valid) {
        violations.push({
          t, side, type: ty,
          rule: !chainActive ? 'chain-after-reset' : 'chain-timeout',
          action: e.action, chain: e.chain,
          gap: prev ? Math.round((t - prev.t) * 1000) / 1000 : null,
          prevAction: prev ? prev.action : null,
        });
      }
      if (valid) {
        chain += 1;
        chains += 1;
        if (e.chain !== chain) violations.push({ t, side, type: ty, rule: 'chain-count-mismatch', expected: chain, got: e.chain });
      } else {
        if (e.chain !== undefined && e.chain !== 1) violations.push({ t, side, type: ty, rule: 'chain-count-mismatch', expected: 1, got: e.chain });
        chain = 1;
      }
      chainActive = true;
      lastAttack = { t, action: e.action };
      if (chain > maxChain) maxChain = chain;
      continue;
    }
    if (ty === 'step' || ty === 'feint' || ty === 'out') {
      if (e.side === side) resetChain();
      continue;
    }
    if (ty === 'parry') {
      // `side` is the defender who parried; `by` is the attacker whose action is cut.
      if (e.by === side) resetChain();
      continue;
    }
    if (ty === 'roundStart' || ty === 'roundIntro') {
      resetChain();
      combo = 0;
      lastHitT = -Infinity;
      continue;
    }
    if (ty === 'roundEnd' || ty === 'timeUp' || ty === 'rest') {
      resetChain();
      continue;
    }
    if (ty === 'score') {
      if (e.side === side) {
        if (e.tag === 'combo') comboHits++;
        const gap = t - lastHitT;
        // Event times are rounded to 2 decimals, so a gap within ±0.01 s of the
        // 1.8 s timeout is ambiguous (the live match may already have reset).
        // Only in that narrow boundary band do we follow the recorded combo
        // value (1 or combo+1); everywhere else the strict rule decides.
        const boundary = gap > hitTimeout - 0.02 && gap <= hitTimeout + TIME_EPS;
        if (boundary && e.combo === 1) combo = 1;
        else combo = (gap <= hitTimeout + TIME_EPS) ? combo + 1 : 1;
        lastHitT = t;
        if (combo > maxCombo) maxCombo = combo;
        if (Number.isInteger(e.combo) && e.combo !== combo) {
          violations.push({ t, side, type: ty, rule: 'hit-combo-mismatch', expected: combo, got: e.combo });
        }
      } else {
        // this side got hit → chain and hit-combo reset
        resetChain();
        combo = 0;
        lastHitT = -Infinity;
      }
    }
  }
  return { side, chains, maxChain, comboHits, maxCombo, violations };
}

/** Validate the recorded event/frame schema for a v2 replay. */
export function validateReplay(rp) {
  const issues = [];
  if (!rp || typeof rp !== 'object') return { ok: false, issues: [{ rule: 'not-object' }], combos: null };
  if (rp.v !== 2) issues.push({ rule: 'version', got: rp.v });
  if (!rp.meta || typeof rp.meta !== 'object') issues.push({ rule: 'meta-missing' });
  if (!Array.isArray(rp.frames) || !rp.frames.length) issues.push({ rule: 'frames-missing' });
  if (!Array.isArray(rp.events)) issues.push({ rule: 'events-missing' });

  let prevF = -Infinity;
  (rp.frames || []).forEach((f, i) => {
    if (!Array.isArray(f) || f.length !== 21) { issues.push({ rule: 'frame-shape', i }); return; }
    if (!f.every((n) => typeof n === 'number' && Number.isFinite(n))) issues.push({ rule: 'frame-nonfinite', i });
    if (f[0] < prevF - TIME_EPS) issues.push({ rule: 'frame-time-order', i, t: f[0], prev: prevF });
    if (f[0] > prevF) prevF = f[0];
  });

  let prevE = -Infinity;
  for (const e of rp.events || []) {
    if (!e || typeof e !== 'object') { issues.push({ rule: 'event-shape' }); continue; }
    if (!REPLAY_EVENT_TYPES.has(e.type)) issues.push({ rule: 'event-type', type: e.type });
    if (typeof e.t !== 'number' || !Number.isFinite(e.t)) issues.push({ rule: 'event-time', type: e.type });
    else {
      if (e.t < prevE - TIME_EPS) issues.push({ rule: 'event-time-order', t: e.t, type: e.type, prev: prevE });
      if (e.t > prevE) prevE = e.t;
    }
    if (e.type === 'attack') {
      if (typeof e.chained !== 'boolean') issues.push({ rule: 'attack-chained-bool', t: e.t });
      if (!ACTIONS[e.action]) issues.push({ rule: 'attack-action', t: e.t, action: e.action });
      if (!Number.isInteger(e.chain) || e.chain < 1) issues.push({ rule: 'attack-chain', t: e.t, chain: e.chain });
      if (e.side !== 'blue' && e.side !== 'red') issues.push({ rule: 'attack-side', t: e.t, side: e.side });
    }
    if (e.type === 'score') {
      if (!Number.isFinite(e.pts) || e.pts <= 0) issues.push({ rule: 'score-pts', t: e.t });
      if (!Number.isInteger(e.combo) || e.combo < 1) issues.push({ rule: 'score-combo', t: e.t });
      if (!SCORE_TAGS.includes(e.tag)) issues.push({ rule: 'score-tag', t: e.t, tag: e.tag });
      if (e.side !== 'blue' && e.side !== 'red') issues.push({ rule: 'score-side', t: e.t, side: e.side });
    }
    if (e.type === 'step' && !STEPS[e.step]) issues.push({ rule: 'step-id', t: e.t, step: e.step });
  }
  const blue = deriveComboStats(rp.events || [], 'blue');
  const red = deriveComboStats(rp.events || [], 'red');
  for (const v of [...blue.violations, ...red.violations]) issues.push({ source: 'combo', ...v });
  return { ok: issues.length === 0, issues, combos: { blue, red } };
}

function halveFrames(frames) {
  if (!Array.isArray(frames) || frames.length <= 3) return frames;
  const out = [];
  for (let i = 0; i < frames.length; i += 2) out.push(frames[i]);
  if (out[out.length - 1] !== frames[frames.length - 1]) out.push(frames[frames.length - 1]);
  return out;
}

const KEEP_KEY_EVENTS = new Set([
  'score', 'roundStart', 'roundEnd', 'roundIntro', 'timeUp', 'rest', 'gamjeom',
  'out', 'passiveWarn', 'parry', 'guardCrush', 'guardBreak',
]);
// Fixed drop priority after frames are decimated: lowest-value/spammiest first.
export const DROP_PRIORITY = ['tired', 'dash', 'aiBite', 'feint', 'whiff', 'block', 'wrongBlock', 'evade', 'step', 'attack'];

/**
 * Return a replay guaranteed to serialize to ≤ maxBytes (UTF-8), or the input
 * unchanged when it already fits. The input object is never mutated.
 */
export function trimReplayForStorage(rp, maxBytes = MAX_REPLAY_BYTES) {
  if (!rp || typeof rp !== 'object' || !Array.isArray(rp.frames)) return rp;
  const originalBytes = replayBytes(rp);
  if (originalBytes <= maxBytes) return rp;
  const originalFrames = rp.frames.length;
  const originalEvents = Array.isArray(rp.events) ? rp.events.length : 0;
  const out = {
    ...rp,
    frames: rp.frames.slice(),
    events: Array.isArray(rp.events) ? rp.events.slice() : [],
    meta: { ...(rp.meta || {}), trimmed: true, originalBytes, originalFrames, originalEvents },
  };
  let dropped = null;
  const dropEvents = (predicate) => {
    const kept = [];
    const counts = {};
    for (const e of out.events) {
      if (predicate(e)) {
        const ty = (e && e.type) || 'unknown';
        const who = actorSide(e || {}) === 'red' ? 'red' : actorSide(e || {}) === 'blue' ? 'blue' : 'other';
        if (!counts[ty]) counts[ty] = { blue: 0, red: 0, other: 0 };
        counts[ty][who] = (counts[ty][who] || 0) + 1;
      } else kept.push(e);
    }
    out.events = kept;
    for (const [ty, c] of Object.entries(counts)) {
      if (!dropped) dropped = {};
      dropped[ty] = dropped[ty] || { blue: 0, red: 0, other: 0 };
      for (const k of ['blue', 'red', 'other']) dropped[ty][k] = (dropped[ty][k] || 0) + (c[k] || 0);
    }
  };

  // 1) decimate frames (10 Hz → 5 Hz → …) down to ≥ 120 frames
  while (replayBytes(out) > maxBytes && out.frames.length > 120) out.frames = halveFrames(out.frames);
  // 2) drop the spammiest event type (tired) and remember the counts
  if (replayBytes(out) > maxBytes) dropEvents((e) => e && e.type === 'tired');
  // 3) more frame decimation down to ≥ 30 frames
  while (replayBytes(out) > maxBytes && out.frames.length > 30) out.frames = halveFrames(out.frames);
  // 4) drop remaining low-value types in a fixed order
  for (const ty of DROP_PRIORITY) {
    if (replayBytes(out) <= maxBytes) break;
    dropEvents((e) => e && e.type === ty);
  }
  // 5) keep only key events (scores, rounds, penalties, defense)
  if (replayBytes(out) > maxBytes) dropEvents((e) => !e || !KEEP_KEY_EVENTS.has(e.type));
  // 6) last resort: first/last frame + score/round events only
  if (replayBytes(out) > maxBytes) {
    out.frames = out.frames.length > 2 ? [out.frames[0], out.frames[out.frames.length - 1]] : out.frames;
    dropEvents((e) => !e || !['score', 'roundStart', 'roundEnd', 'timeUp', 'roundIntro'].includes(e.type));
  }
  if (replayBytes(out) > maxBytes) {
    dropEvents(() => true);
    out.frames = out.frames.slice(0, 2);
  }
  if (dropped) out.meta.droppedEvents = dropped;
  out.meta.trimmedFrames = out.frames.length;
  out.meta.trimmedEvents = out.events.length;
  return out;
}
