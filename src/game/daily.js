// Daily tasks — 3 lightweight goals stored inside Progress.state.daily
// (persisted in localStorage under the same key as the rest of the progress).
// Everything here is a pure function (no DOM, no storage access) so the rules
// are unit-testable; Progress wires the recording + XP claim in progress.js.
//
// Quiz task rule (C3 fix): 「规则馆答对 3 题」 counts DISTINCT question ids
// answered correctly today (`quizIds`), never raw correct-answer clicks —
// the rules quiz lets you jump between questions and replay the same one.

export const DAILY_DEFS = [
  {
    id: 'poomsae',
    zh: '完成 1 次节奏演武',
    desc: '在任意品势页完成一次节奏演武（自由练习即可）',
    target: 1,
    xp: 20,
  },
  {
    id: 'sparring',
    zh: '完成 1 场实战',
    desc: '自由实战或实战考核均可，结束后自动记入',
    target: 1,
    xp: 30,
  },
  {
    id: 'quiz',
    zh: '规则馆答对 3 题',
    desc: '在规则馆测验中答对 3 道不同的题（同一题当日只计 1 次）',
    target: 3,
    xp: 20,
  },
];
export const DAILY_TASK_BY_ID = Object.fromEntries(DAILY_DEFS.map((t) => [t.id, t]));

/** Bounds for stored quiz question ids (defensive: storage is user-editable). */
export const MAX_QUIZ_ID_LEN = 32;
export const MAX_QUIZ_IDS = 64;

/** Local calendar day key (YYYY-MM-DD) — resets at local midnight. */
export function localDayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Normalize one quiz question id: non-empty trimmed string, length bounded. */
export function normalizeQuizId(qid) {
  if (typeof qid !== 'string') return null;
  const s = qid.trim();
  if (!s || s.length > MAX_QUIZ_ID_LEN) return null;
  return s;
}

const emptyDay = (day) => ({
  day,
  counts: Object.fromEntries(DAILY_DEFS.map((t) => [t.id, 0])),
  claimed: Object.fromEntries(DAILY_DEFS.map((t) => [t.id, false])),
  quizIds: [],
});

/** Validate / clamp / roll over a stored daily object for `now`. */
export function normalizeDaily(daily, now = Date.now()) {
  const day = localDayKey(now);
  const out = emptyDay(day);
  if (!daily || typeof daily !== 'object' || daily.day !== day) return out;
  const counts = daily.counts && typeof daily.counts === 'object' ? daily.counts : {};
  const claimed = daily.claimed && typeof daily.claimed === 'object' ? daily.claimed : {};
  // quizIds: array of distinct question ids answered correctly today. Anything
  // else (wrong type, empty, non-string, over-long, duplicates) is dropped.
  // Legacy same-day saves from before this rule only stored a numeric count —
  // they carry no question ids, so distinctness cannot be verified and today's
  // quiz progress starts from 0 (one-time same-day reset on upgrade).
  const rawIds = Array.isArray(daily.quizIds) ? daily.quizIds : [];
  const ids = [];
  for (const raw of rawIds) {
    const id = normalizeQuizId(raw);
    if (id && !ids.includes(id)) ids.push(id);
    if (ids.length >= MAX_QUIZ_IDS) break;
  }
  out.quizIds = ids;
  for (const t of DAILY_DEFS) {
    if (t.id === 'quiz') {
      // count is derived from the distinct id set, never from stored counts.quiz
      out.counts.quiz = Math.min(t.target, ids.length);
    } else {
      const n = Number(counts[t.id]);
      out.counts[t.id] = Number.isFinite(n) && n > 0 ? Math.min(t.target, Math.floor(n)) : 0;
    }
    // a forged claimed flag only counts when the day's target is actually met
    out.claimed[t.id] = !!claimed[t.id] && out.counts[t.id] >= t.target;
  }
  return out;
}

/**
 * Pure numeric increment (clamped to target) for count-based tasks; unknown
 * ids and cross-day data are ignored. The `quiz` task is id-based (see
 * addDailyQuiz) — numeric increments for it are ignored so repeats of the same
 * question can never inflate today's count through this path.
 */
export function addDaily(daily, taskId, n = 1, now = Date.now()) {
  const st = normalizeDaily(daily, now);
  const task = DAILY_TASK_BY_ID[taskId];
  if (!task || taskId === 'quiz') return st;
  const inc = Number.isFinite(Number(n)) ? Math.max(0, Math.floor(Number(n))) : 0;
  st.counts[taskId] = Math.min(task.target, st.counts[taskId] + inc);
  return st;
}

/**
 * Pure quiz increment: record one correctly answered question id for today.
 * Same id twice on the same day counts once; a new id counts once more;
 * invalid ids are ignored; next local day resets the set.
 */
export function addDailyQuiz(daily, qid, now = Date.now()) {
  const st = normalizeDaily(daily, now);
  const id = normalizeQuizId(qid);
  if (!id) return st;
  if (st.quizIds.includes(id)) return st;
  if (st.quizIds.length >= MAX_QUIZ_IDS) return st;
  st.quizIds = [...st.quizIds, id];
  st.counts.quiz = Math.min(DAILY_TASK_BY_ID.quiz.target, st.quizIds.length);
  return st;
}

/** View model for the UI / tests: one row per task with progress + claim state. */
export function dailyTaskView(daily, now = Date.now()) {
  const st = normalizeDaily(daily, now);
  return {
    day: st.day,
    tasks: DAILY_DEFS.map((t) => {
      const count = st.counts[t.id] || 0;
      const done = count >= t.target;
      return { ...t, count, done, claimed: done && !!st.claimed[t.id] };
    }),
  };
}

/**
 * Claim a finished task's XP once per day. Pure: returns fresh state + xp.
 * Returns ok=false when the task is unknown, unfinished, or already claimed.
 */
export function claimDaily(daily, taskId, now = Date.now()) {
  const st = normalizeDaily(daily, now);
  const task = DAILY_TASK_BY_ID[taskId];
  if (!task) return { daily: st, xp: 0, ok: false };
  const done = st.counts[taskId] >= task.target;
  if (!done || st.claimed[taskId]) return { daily: st, xp: 0, ok: false };
  st.claimed[taskId] = true;
  return { daily: st, xp: task.xp, ok: true };
}
