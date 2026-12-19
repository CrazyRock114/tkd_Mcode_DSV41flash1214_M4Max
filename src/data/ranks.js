// Rank system: 10 geup (white 10th → red-black 1st) + 9 dan (black 1st → 9th).
//
// NOTE (disclosed in the UI): Kukkiwon unifies the dan/poom system and the
// Yudanja poomsae, but does NOT mandate one colour-belt order — each dojang
// sets its own geup colours and syllabus. The 10-colour ladder and the exam
// syllabus below are a common reference arrangement and GAME progression only;
// they are not an official rank certificate.

export const RANKS = [
  { id: 'g10', kind: 'geup', level: 10, name: '白带', ko: '흰띠', hanja: '白', color: '#f1ede2', ink: '#1b1a16', formId: 'basic' },
  { id: 'g9', kind: 'geup', level: 9, name: '白黄带', ko: '흰노란띠', hanja: '白黃', color: '#f1ede2', stripe: '#f0c23a', ink: '#1b1a16', formId: 'basic' },
  { id: 'g8', kind: 'geup', level: 8, name: '黄带', ko: '노란띠', hanja: '黃', color: '#f0c23a', ink: '#231c05', formId: 't1' },
  { id: 'g7', kind: 'geup', level: 7, name: '黄绿带', ko: '노란초록띠', hanja: '黃綠', color: '#f0c23a', stripe: '#3aa163', ink: '#231c05', formId: 't2' },
  { id: 'g6', kind: 'geup', level: 6, name: '绿带', ko: '초록띠', hanja: '綠', color: '#3aa163', ink: '#f4fff6', formId: 't3' },
  { id: 'g5', kind: 'geup', level: 5, name: '绿蓝带', ko: '초록파란띠', hanja: '綠藍', color: '#3aa163', stripe: '#3a74d6', ink: '#f4fff6', formId: 't4' },
  { id: 'g4', kind: 'geup', level: 4, name: '蓝带', ko: '파란띠', hanja: '藍', color: '#3a74d6', ink: '#f2f7ff', formId: 't5' },
  { id: 'g3', kind: 'geup', level: 3, name: '蓝红带', ko: '파란빨간띠', hanja: '藍紅', color: '#3a74d6', stripe: '#cf3a35', ink: '#f2f7ff', formId: 't6' },
  { id: 'g2', kind: 'geup', level: 2, name: '红带', ko: '빨간띠', hanja: '紅', color: '#cf3a35', ink: '#fff5f3', formId: 't7' },
  { id: 'g1', kind: 'geup', level: 1, name: '红黑带', ko: '빨간검은띠', hanja: '紅黑', color: '#cf3a35', stripe: '#22222a', ink: '#fff5f3', formId: 't8' },
  { id: 'd1', kind: 'dan', level: 1, name: '黑带一段', short: '黑带 1 段', ko: '검은띠 1단', color: '#20201f', dan: 1, ink: '#f4f0e4', formId: 'koryo' },
  { id: 'd2', kind: 'dan', level: 2, name: '黑带二段', short: '黑带 2 段', ko: '검은띠 2단', color: '#20201f', dan: 2, ink: '#f4f0e4', formId: 'keumgang' },
  { id: 'd3', kind: 'dan', level: 3, name: '黑带三段', short: '黑带 3 段', ko: '검은띠 3단', color: '#20201f', dan: 3, ink: '#f4f0e4', formId: 'taebaek' },
  { id: 'd4', kind: 'dan', level: 4, name: '黑带四段', short: '黑带 4 段', ko: '검은띠 4단', color: '#20201f', dan: 4, ink: '#f4f0e4', formId: 'pyongwon' },
  { id: 'd5', kind: 'dan', level: 5, name: '黑带五段', short: '黑带 5 段', ko: '검은띠 5단', color: '#20201f', dan: 5, ink: '#f4f0e4', formId: 'sipjin' },
  { id: 'd6', kind: 'dan', level: 6, name: '黑带六段', short: '黑带 6 段', ko: '검은띠 6단', color: '#20201f', dan: 6, ink: '#f4f0e4', formId: 'jitae' },
  { id: 'd7', kind: 'dan', level: 7, name: '黑带七段', short: '黑带 7 段', ko: '검은띠 7단', color: '#20201f', dan: 7, ink: '#f4f0e4', formId: 'cheonkwon' },
  { id: 'd8', kind: 'dan', level: 8, name: '黑带八段', short: '黑带 8 段', ko: '검은띠 8단', color: '#20201f', dan: 8, ink: '#f4f0e4', formId: 'hansu' },
  { id: 'd9', kind: 'dan', level: 9, name: '黑带九段', short: '黑带 9 段', ko: '검은띠 9단', color: '#20201f', dan: 9, ink: '#f4f0e4', formId: 'ilyeo' },
];

export const RANK_BY_ID = Object.fromEntries(RANKS.map((r, i) => [r.id, { ...r, idx: i }]));
export const rankIdx = (id) => Math.max(0, RANKS.findIndex((r) => r.id === id));
export const TOP_RANK = RANKS[RANKS.length - 1];

/** Belt style object understood by Fighter.setBelt({ color, stripe, dan }). */
export function beltStyleOf(rank) {
  if (!rank) return { color: '#f1ede2', stripe: null, dan: 0 };
  if (rank.kind === 'dan') return { color: '#1b1b20', stripe: null, dan: rank.dan };
  return { color: rank.color, stripe: rank.stripe || null, dan: 0 };
}

export function rankShort(rank) {
  if (!rank) return '';
  return rank.kind === 'dan' ? (rank.short || `黑带 ${rank.level} 段`) : `${rank.level} 级 · ${rank.name}`;
}

/**
 * Shared "next goal" descriptor used by the promote confirm modal and the
 * promotion celebration. Pass the rank that follows the one just reached
 * (or undefined when there is none) plus its poomsae name, if any.
 */
export function nextGoalOf(nextRank, formName = '') {
  if (!nextRank) return { top: true, rank: null, short: '已达最高段位', formName: '', text: '已达最高段位' };
  const short = rankShort(nextRank);
  return { top: false, rank: nextRank, short, formName, text: `${short}${formName ? ` · 品势《${formName}》` : ''}` };
}

// ---------------------------------------------------------------- subjects ---
export const SUBJECTS = [
  { id: 'kick', zh: '腿法', ko: '발차기', unit: '式', desc: '看 3D 示范，按 F（左腿）/ J（右腿）做出对应腿法' },
  { id: 'step', zh: '步伐', ko: '스텝', unit: '式', desc: '9 种实战步伐与 2 连滑步，按屏幕提示的方向键完成' },
  { id: 'guard', zh: '格挡', ko: '막기', unit: '式', desc: '上格挡 1 / 中格挡 2 / 下格挡 3，看示范后做出正确格挡' },
  { id: 'poomsae', zh: '品势', ko: '품새', unit: '演武', desc: '完成本段位对应的品势节奏演武（或用同品势的演武成绩）' },
  { id: 'theory', zh: '理论', ko: '이론', unit: '题', desc: '术语、竞赛规则与训练原理选择题' },
  { id: 'flex', zh: '柔韧', ko: '유연성', unit: '控腿', desc: '游戏内控腿节奏测试：在节奏点按键保持伸展（不测量真实身体）' },
  { id: 'fitness', zh: '体能', ko: '체력', unit: '击', desc: '游戏内限时连击反应测试：在规定时间内完成尽可能多的正确击打' },
  { id: 'etiquette', zh: '礼仪', ko: '예의', unit: '题', desc: '道场礼仪、跆拳道精神与训练安全常识' },
  { id: 'sparring', zh: '实战', ko: '겨루기', unit: '局', desc: '考核模式单局对战：按段位要求取胜并达到分差' },
];
export const SUBJECT_BY_ID = Object.fromEntries(SUBJECTS.map((s) => [s.id, s]));

// ------------------------------------------------------------------- steps ---
// Key map shared by drills and sparring (single press; double-tap Q/E = 2x slide).
export const STEPS = {
  frontslide: { zh: '前滑步', ko: '앞 미끄러지기', en: 'Front Slide', key: 'Q', dir: 'fwd' },
  backslide: { zh: '后滑步', ko: '뒤 미끄러지기', en: 'Back Slide', key: 'E', dir: 'back' },
  frontstep: { zh: '前上步', ko: '앞 내디디기', en: 'Step Forward', key: 'R', dir: 'fwd' },
  backstep: { zh: '后撤步', ko: '뒤로 물러서기', en: 'Step Back', key: 'F', dir: 'back' },
  switch: { zh: '跳换步', ko: '바꿔서기', en: 'Switch Step', key: 'C', dir: 'switch' },
  diagfwdL: { zh: '左斜上步', ko: '왼쪽 대각 전진', en: 'Diagonal Step L', key: 'Z', dir: 'diagL' },
  diagfwdR: { zh: '右斜上步', ko: '오른쪽 대각 전진', en: 'Diagonal Step R', key: 'X', dir: 'diagR' },
  diagbackL: { zh: '左斜撤步', ko: '왼쪽 대각 후퇴', en: 'Diagonal Back L', key: 'V', dir: 'diagBL' },
  diagbackR: { zh: '右斜撤步', ko: '오른쪽 대각 후퇴', en: 'Diagonal Back R', key: 'B', dir: 'diagBR' },
  doubleslide: { zh: '2 连滑步', ko: '두 번 미끄러지기', en: 'Double Slide', key: 'Q/E ×2', dir: 'double', double: true },
};
export const STEP_ORDER = ['frontslide', 'backslide', 'frontstep', 'backstep', 'switch', 'diagfwdL', 'diagfwdR', 'diagbackL', 'diagbackR'];

// ---------------------------------------------------------------- blocks ----
export const BLOCKS = {
  high: { zh: '上格挡', ko: '얼굴 막기', en: 'High Block', key: '1', tech: 'eolgul', line: 'high' },
  mid: { zh: '中格挡', ko: '몸통 막기', en: 'Middle Block', key: '2', tech: 'an', line: 'mid' },
  low: { zh: '下格挡', ko: '아래 막기', en: 'Low Block', key: '3', tech: 'arae', line: 'low' },
};
export const BLOCK_ORDER = ['high', 'mid', 'low'];

// ----------------------------------------------------------------- kicks ----
// Drill kick ids resolve to KICK_SPEC in engine/poomsae-animator.js.
export const DRILL_KICKS = {
  apchagi: { zh: '前踢', ko: '앞차기', en: 'Front Kick' },
  dollyeochagi: { zh: '横踢', ko: '돌려차기', en: 'Roundhouse Kick' },
  naeryeochagi: { zh: '下劈', ko: '내려차기', en: 'Axe Kick' },
  yeopchagi: { zh: '侧踢', ko: '옆차기', en: 'Side Kick' },
  mureup: { zh: '膝撞', ko: '무릎차기', en: 'Knee Strike' },
  dwichagi: { zh: '后踢', ko: '뒤차기', en: 'Back Kick' },
  huryeochagi: { zh: '勾踢', ko: '후려차기', en: 'Hook Kick' },
  ttwieoap: { zh: '腾空前踢', ko: '뛰어앞차기', en: 'Jumping Front Kick' },
  dubaldangseong: { zh: '双飞前踢', ko: '두발당성', en: 'Double Front Kick' },
  pyojeok: { zh: '目标踢', ko: '표적차기', en: 'Target Kick' },
};
export const DRILL_KICK_ORDER = ['apchagi', 'dollyeochagi', 'naeryeochagi', 'yeopchagi', 'mureup', 'dwichagi', 'huryeochagi', 'ttwieoap', 'dubaldangseong', 'pyojeok'];

// ------------------------------------------------------------- exam plans ---
// One plan per grade transition: exam[targetRankId] is taken while holding
// the previous rank. Ordered from the first exam (白带→白黄带) to the last.
const K = (n) => DRILL_KICK_ORDER.slice(0, n);
const S = (n) => STEP_ORDER.slice(0, n);

function plan(target, o) {
  const dan = target.startsWith('d');
  return {
    target,
    pass: dan ? 70 : 60,
    formId: RANKS.find((r) => r.id === target).formId,
    ...o,
  };
}

export const EXAM_PLANS = {
  g9: plan('g9', {
    kicks: K(1), steps: ['frontslide', 'backslide'], blocks: ['low'],
    theory: 1, etiquette: 1, flex: { cues: 3, gap: 1.15 }, fitness: { need: 6, time: 14 },
    sparring: { ai: 1, margin: 0, rounds: 1 },
  }),
  g8: plan('g8', {
    kicks: K(2), steps: [...S(2), 'frontstep'], blocks: ['low', 'mid'],
    theory: 1, etiquette: 1, flex: { cues: 3, gap: 1.1 }, fitness: { need: 7, time: 14 },
    sparring: { ai: 1, margin: 0, rounds: 1 },
  }),
  g7: plan('g7', {
    kicks: K(3), steps: [...S(2), 'frontstep', 'backstep'], blocks: ['high', 'mid', 'low'],
    theory: 1, etiquette: 1, flex: { cues: 4, gap: 1.05 }, fitness: { need: 8, time: 14 },
    sparring: { ai: 2, margin: 0, rounds: 1 },
  }),
  g6: plan('g6', {
    kicks: K(4), steps: [...S(2), 'frontstep', 'backstep', 'switch'], blocks: ['high', 'mid', 'low'],
    theory: 2, etiquette: 1, flex: { cues: 4, gap: 1.0 }, fitness: { need: 9, time: 14 },
    sparring: { ai: 2, margin: 0, rounds: 1 },
  }),
  g5: plan('g5', {
    kicks: K(5), steps: [...S(2), 'frontstep', 'backstep', 'switch', 'diagfwdL', 'diagfwdR'], blocks: ['high', 'mid', 'low'],
    theory: 2, etiquette: 2, flex: { cues: 5, gap: 1.0 }, fitness: { need: 10, time: 14 },
    sparring: { ai: 2, margin: 0, rounds: 1 },
  }),
  g4: plan('g4', {
    kicks: K(6), steps: [...S(2), 'frontstep', 'backstep', 'switch', 'diagfwdL', 'diagfwdR', 'diagbackL', 'diagbackR'], blocks: ['high', 'mid', 'low'],
    theory: 2, etiquette: 2, flex: { cues: 5, gap: 0.95 }, fitness: { need: 11, time: 14 },
    sparring: { ai: 3, margin: 0, rounds: 1 },
  }),
  g3: plan('g3', {
    kicks: K(7), steps: [...STEP_ORDER, 'doubleslide'], blocks: ['high', 'mid', 'low'], blockCombo: true,
    theory: 2, etiquette: 2, flex: { cues: 6, gap: 0.95 }, fitness: { need: 12, time: 14 },
    sparring: { ai: 3, margin: 0, rounds: 1 },
  }),
  g2: plan('g2', {
    kicks: K(8), steps: [...STEP_ORDER, 'doubleslide'], blocks: ['high', 'mid', 'low'], blockCombo: true,
    theory: 3, etiquette: 2, flex: { cues: 6, gap: 0.92 }, fitness: { need: 13, time: 14 },
    sparring: { ai: 3, margin: 0, rounds: 1 },
  }),
  g1: plan('g1', {
    kicks: K(9), steps: [...STEP_ORDER, 'doubleslide'], blocks: ['high', 'mid', 'low'], blockCombo: true,
    theory: 3, etiquette: 2, flex: { cues: 6, gap: 0.9 }, fitness: { need: 14, time: 14 },
    sparring: { ai: 4, margin: 0, rounds: 1 },
  }),
  d1: plan('d1', {
    kicks: DRILL_KICK_ORDER.slice(), steps: [...STEP_ORDER, 'doubleslide'], blocks: ['high', 'mid', 'low'], blockCombo: true,
    theory: 3, etiquette: 3, flex: { cues: 7, gap: 0.9 }, fitness: { need: 15, time: 14 },
    sparring: { ai: 4, margin: 1, rounds: 1 },
  }),
  d2: plan('d2', {
    kicks: DRILL_KICK_ORDER.slice(), steps: [...STEP_ORDER, 'doubleslide'], blocks: ['high', 'mid', 'low'], blockCombo: true,
    theory: 3, etiquette: 3, flex: { cues: 7, gap: 0.88 }, fitness: { need: 15, time: 14 },
    sparring: { ai: 4, margin: 2, rounds: 1 },
  }),
  d3: plan('d3', {
    kicks: DRILL_KICK_ORDER.slice(), steps: [...STEP_ORDER, 'doubleslide'], blocks: ['high', 'mid', 'low'], blockCombo: true,
    theory: 3, etiquette: 3, flex: { cues: 7, gap: 0.86 }, fitness: { need: 16, time: 14 },
    sparring: { ai: 4, margin: 2, rounds: 1 },
  }),
  d4: plan('d4', {
    kicks: DRILL_KICK_ORDER.slice(), steps: [...STEP_ORDER, 'doubleslide'], blocks: ['high', 'mid', 'low'], blockCombo: true,
    theory: 4, etiquette: 3, flex: { cues: 8, gap: 0.86 }, fitness: { need: 16, time: 14 },
    sparring: { ai: 5, margin: 2, rounds: 1 },
  }),
  d5: plan('d5', {
    kicks: DRILL_KICK_ORDER.slice(), steps: [...STEP_ORDER, 'doubleslide'], blocks: ['high', 'mid', 'low'], blockCombo: true,
    theory: 4, etiquette: 4, flex: { cues: 8, gap: 0.84 }, fitness: { need: 17, time: 14 },
    sparring: { ai: 5, margin: 3, rounds: 1 },
  }),
  d6: plan('d6', {
    kicks: DRILL_KICK_ORDER.slice(), steps: [...STEP_ORDER, 'doubleslide'], blocks: ['high', 'mid', 'low'], blockCombo: true,
    theory: 4, etiquette: 4, flex: { cues: 8, gap: 0.82 }, fitness: { need: 17, time: 14 },
    sparring: { ai: 5, margin: 3, rounds: 1 },
  }),
  d7: plan('d7', {
    kicks: DRILL_KICK_ORDER.slice(), steps: [...STEP_ORDER, 'doubleslide'], blocks: ['high', 'mid', 'low'], blockCombo: true,
    theory: 4, etiquette: 4, flex: { cues: 9, gap: 0.82 }, fitness: { need: 18, time: 14 },
    sparring: { ai: 5, margin: 3, rounds: 1 },
  }),
  d8: plan('d8', {
    kicks: DRILL_KICK_ORDER.slice(), steps: [...STEP_ORDER, 'doubleslide'], blocks: ['high', 'mid', 'low'], blockCombo: true,
    theory: 4, etiquette: 4, flex: { cues: 9, gap: 0.8 }, fitness: { need: 18, time: 14 },
    sparring: { ai: 5, margin: 4, rounds: 1 },
  }),
  d9: plan('d9', {
    kicks: DRILL_KICK_ORDER.slice(), steps: [...STEP_ORDER, 'doubleslide'], blocks: ['high', 'mid', 'low'], blockCombo: true,
    theory: 4, etiquette: 4, flex: { cues: 10, gap: 0.8 }, fitness: { need: 19, time: 14 },
    sparring: { ai: 5, margin: 4, rounds: 1 },
  }),
};

/** Exam from RANKS[rankIndex] → RANKS[rankIndex + 1]; null at the top rank. */
export function nextExam(rankIndex) {
  const next = RANKS[rankIndex + 1];
  return next ? EXAM_PLANS[next.id] : null;
}

/** Number of exam plans total = RANKS.length - 1. */
export const EXAM_TOTAL = RANKS.length - 1;
