// Local progress store (localStorage).
// Rank progression = 10 geup + 9 dan (see src/data/ranks.js). Promotions are
// earned through the in-game exam (9 subjects), NOT through XP. Everything
// here is GAME progression and not an official Kukkiwon rank or certificate.

import { RANKS, EXAM_PLANS, beltStyleOf, rankShort } from '../data/ranks.js';
import { addDaily, addDailyQuiz, dailyTaskView, claimDaily, normalizeDaily } from './daily.js';

const KEY = 'taegeuk-arena-v1';
export const SUBJECT_IDS = ['kick', 'step', 'guard', 'poomsae', 'theory', 'flex', 'fitness', 'etiquette', 'sparring'];

const blank = () => ({
  v: 2,
  xp: 0,
  rank: 0, // index into RANKS (0 = 白带 10 级)
  exam: { for: 'g9', subjects: {} }, // current exam attempt: subjectId -> { best, passed, tries, at }
  history: [], // promotions [{ rank, at, scores }]
  drills: {}, // 'subject:examId' -> { best, passed, tries, at }
  lessons: {}, // onboarding / tutorial flags
  poomsae: {}, // t1..t8 -> { best, acc, pres, grade, stars, plays }
  learn: {}, // formId -> [countIndex...]
  sparring: { wins: 0, losses: 0, rounds: 0, bestCombo: 0, last: null, steps: 0, parries: 0 },
  quiz: { correct: {}, wrong: {} },
  settings: { sfx: true, music: true, gap20: true, quality: 'auto' },
  daily: null, // { day, counts: { poomsae, sparring, quiz }, claimed: {...}, quizIds: [...] } — normalized lazily
});

export class Progress {
  constructor() {
    this.state = blank();
    this.listeners = new Set();
    this._load();
  }

  _load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return;
      const b = blank();
      const st = { ...b, ...data };
      st.sparring = { ...b.sparring, ...(data.sparring || {}) };
      st.quiz = { ...b.quiz, ...(data.quiz || {}) };
      st.settings = { ...b.settings, ...(data.settings || {}) };
      st.drills = data.drills && typeof data.drills === 'object' ? data.drills : {};
      st.lessons = data.lessons && typeof data.lessons === 'object' ? data.lessons : {};
      st.history = Array.isArray(data.history) ? data.history : [];
      st.poomsae = data.poomsae && typeof data.poomsae === 'object' ? data.poomsae : {};
      st.learn = data.learn && typeof data.learn === 'object' ? data.learn : {};
      st.daily = data.daily && typeof data.daily === 'object' ? data.daily : null;
      // v1 saves had no rank: keep XP/records, start at white belt (10 geup).
      st.rank = Number.isInteger(data.rank) ? Math.max(0, Math.min(RANKS.length - 1, data.rank)) : 0;
      st.v = 2;
      const next = RANKS[st.rank + 1];
      if (next) {
        if (!data.exam || data.exam.for !== next.id || typeof data.exam.subjects !== 'object') {
          st.exam = { for: next.id, subjects: {} };
        }
      } else {
        st.exam = null;
      }
      this.state = st;
    } catch (e) {
      /* corrupted storage: start fresh */
    }
  }

  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (e) { /* quota / private mode */ }
    this.listeners.forEach((fn) => { try { fn(this.state); } catch (e) { /* listener */ } });
  }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  get xp() { return this.state.xp; }
  get rankIndex() { return Math.max(0, Math.min(RANKS.length - 1, this.state.rank | 0)); }
  rankObj() { return RANKS[this.rankIndex]; }
  currentBelt() { return beltStyleOf(this.rankObj()); }

  /** TOPBAR/LEGACY COMPATIBLE BELT DESCRIPTOR (rank-driven, not XP-driven). */
  belt() {
    const idx = this.rankIndex;
    const cur = RANKS[idx];
    const next = RANKS[idx + 1] || null;
    const info = this.examInfo();
    return {
      ...cur,
      idx,
      name: cur.name,
      label: rankShort(cur),
      color: cur.color,
      stripe: cur.stripe || null,
      next: next ? { ...next, name: next.name, label: rankShort(next) } : null,
      progress: next ? info.done / info.total : 1,
      toNext: next ? info.total - info.done : 0,
      style: beltStyleOf(cur),
    };
  }

  /** Current exam: from RANKS[rank] to RANKS[rank + 1] (9 subjects). */
  examInfo() {
    const st = this.state;
    const idx = this.rankIndex;
    const cur = RANKS[idx];
    const next = RANKS[idx + 1] || null;
    if (!next) {
      return { cur, next: null, plan: null, subjects: {}, allPassed: false, done: 0, total: SUBJECT_IDS.length, isTop: true, pass: 0 };
    }
    if (!st.exam || st.exam.for !== next.id || typeof st.exam.subjects !== 'object') {
      st.exam = { for: next.id, subjects: {} };
    }
    const plan = EXAM_PLANS[next.id];
    const subs = st.exam.subjects;
    let done = 0;
    for (const id of SUBJECT_IDS) {
      const r = subs[id];
      // store-level gate: a passed flag only counts when the best score also reaches the plan's pass line
      if (r && r.passed && plan && r.best >= plan.pass) done++;
    }
    return { cur, next, plan, subjects: subs, allPassed: done === SUBJECT_IDS.length, done, total: SUBJECT_IDS.length, isTop: false, pass: plan.pass };
  }

  /** Record one exam subject result (keeps the best score; pass is sticky). */
  recordSubject(id, score, passed) {
    const info = this.examInfo();
    if (info.isTop) return info;
    // store-level gate: only the 9 exam subjects of the current target rank (+1) are accepted
    if (!SUBJECT_IDS.includes(id)) return info;
    const prev = info.subjects[id] || { best: 0, passed: false, tries: 0 };
    const sc = Math.max(0, Math.min(100, Math.round(score)));
    // store-level gate: `passed` can only be true when the score reaches the pass line
    const passNow = !!passed && sc >= info.pass;
    info.subjects[id] = {
      best: Math.max(prev.best, sc),
      passed: (!!prev.passed && prev.best >= info.pass) || passNow,
      tries: (prev.tries || 0) + 1,
      at: Date.now(),
    };
    this.state.exam.subjects = info.subjects;
    this.save();
    return this.examInfo();
  }

  /** Promote to the next rank once all 9 subjects are passed. Returns the new rank or null. */
  promote() {
    const info = this.examInfo();
    if (info.isTop || !info.allPassed) return null;
    // store-level gate: every subject must be passed AND at/above the pass line (never trust UI state)
    for (const id of SUBJECT_IDS) {
      const rec = info.subjects[id];
      if (!rec || !rec.passed || !(rec.best >= info.pass)) return null;
    }
    const scores = {};
    for (const id of SUBJECT_IDS) scores[id] = info.subjects[id].best;
    this.state.rank = this.rankIndex + 1; // always exactly +1, to RANKS[current + 1]
    const r = RANKS[this.state.rank];
    this.state.history.push({ rank: r.id, at: Date.now(), scores });
    const nxt = RANKS[this.state.rank + 1];
    this.state.exam = nxt ? { for: nxt.id, subjects: {} } : null;
    this.save();
    return r;
  }

  // ---- free-training drill bests (per exam target id) ----
  _dk(subject, key) { return `${subject}:${key}`; }
  recordDrill(subject, key, res) {
    const k = this._dk(subject, key);
    const prev = this.state.drills[k] || { best: 0, passed: false, tries: 0 };
    const sc = Math.max(0, Math.min(100, Math.round(res.score ?? 0)));
    const next = { best: Math.max(prev.best, sc), passed: !!prev.passed || !!res.passed, tries: (prev.tries || 0) + 1, at: Date.now() };
    this.state.drills[k] = next;
    this.save();
    return next;
  }
  drillBest(subject, key) { return this.state.drills[this._dk(subject, key)] || null; }

  addXp(n) {
    this.state.xp = Math.max(0, this.state.xp + Math.round(n));
    this.save();
    return { xp: this.state.xp };
  }

  recordPoomsae(formId, res) {
    const prev = this.state.poomsae[formId] || { best: 0, acc: 0, pres: 0, grade: '', stars: 0, plays: 0 };
    const next = {
      best: Math.max(prev.best, res.total),
      acc: res.total >= prev.best ? res.acc : prev.acc,
      pres: res.total >= prev.best ? res.pres : prev.pres,
      grade: res.total >= prev.best ? res.grade : prev.grade,
      stars: Math.max(prev.stars, res.stars),
      plays: prev.plays + 1,
    };
    this.state.poomsae[formId] = next;
    this.state.daily = addDaily(this.state.daily, 'poomsae', 1);
    // exam subject 'poomsae' is synced automatically when the form matches
    const info = this.examInfo();
    if (!info.isTop && info.plan.formId === formId) {
      const score = Math.round(res.total * 10);
      this.recordSubject('poomsae', score, score >= info.pass);
    } else {
      this.save();
    }
    return { prevBest: prev.best, isBest: res.total > prev.best, next };
  }

  markViewed(formId, countIndex) {
    const arr = this.state.learn[formId] || (this.state.learn[formId] = []);
    if (!arr.includes(countIndex)) { arr.push(countIndex); this.save(); return true; }
    return false;
  }

  learnedCount(formId) { return (this.state.learn[formId] || []).length; }

  recordSparring(res) {
    const s = this.state.sparring;
    if (res.win) s.wins++; else s.losses++;
    s.rounds += res.roundsWon || 0;
    s.bestCombo = Math.max(s.bestCombo, res.bestCombo || 0);
    s.steps = (s.steps || 0) + (res.steps || 0);
    s.parries = (s.parries || 0) + (res.parries || 0);
    s.last = { win: res.win, pf: res.pf, pa: res.pa, method: res.method, diff: res.diff, ai: res.ai || 1 };
    this.state.daily = addDaily(this.state.daily, 'sparring', 1);
    this.save();
  }

  recordQuiz(qid, ok) {
    const q = this.state.quiz;
    // Daily quiz task counts DISTINCT question ids answered correctly today:
    // answering the same question again on the same day does not add another.
    if (ok) { q.correct[qid] = true; delete q.wrong[qid]; this.state.daily = addDailyQuiz(this.state.daily, qid); } else { q.wrong[qid] = true; }
    this.save();
  }

  // ---- daily tasks (3 lightweight goals, reset at local midnight) ----
  // Numeric helper for count-based tasks; 'quiz' is id-based via addDailyQuiz
  // so a numeric increment for it is a no-op.
  recordDaily(taskId, n = 1) {
    this.state.daily = addDaily(this.state.daily, taskId, n);
    this.save();
    return this.dailyView();
  }
  dailyView() {
    this.state.daily = normalizeDaily(this.state.daily);
    return dailyTaskView(this.state.daily);
  }
  claimDailyTask(taskId) {
    const res = claimDaily(this.state.daily, taskId);
    if (res.ok) {
      this.state.daily = res.daily;
      this.state.xp = Math.max(0, this.state.xp + res.xp);
      this.save();
    }
    return res;
  }

  quizMastery(total) {
    const n = Object.keys(this.state.quiz.correct).length;
    return { correct: n, total, pct: total ? n / total : 0 };
  }

  markSeen(k) { this.state.lessons[k] = Date.now(); this.save(); }
  seen(k) { return !!this.state.lessons[k]; }

  setSetting(k, v) { this.state.settings[k] = v; this.save(); }
  get settings() { return this.state.settings; }

  reset() {
    this.state = blank();
    this.save();
  }
}

export const progress = new Progress();
