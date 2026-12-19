// 训练考级 (Training & Exam centre)
// Nine exam subjects per rank transition (10 geup + 9 dan = 19 ranks):
//   kick / step / guard / poomsae / theory / flex / fitness / etiquette / sparring
// Every drill can be run as FREE PRACTICE (not recorded for the exam) or as
// EXAM (recorded as the best score of that subject). Promotion needs all nine
// subjects passed for the current target rank. All of this is GAME progress —
// not an official Kukkiwon rank or certificate.
import {
  RANKS, SUBJECTS, SUBJECT_BY_ID, STEPS, STEP_ORDER, BLOCKS, BLOCK_ORDER,
  DRILL_KICKS, DRILL_KICK_ORDER, beltStyleOf, rankShort, nextGoalOf,
} from '../data/ranks.js';
import { THEORY, ETIQUETTE, pickQuestions, shuffleQuestion, QUESTION_BANK_META } from '../data/curriculum.js';
import { getForm } from '../data/poomsae.js';
import { AI_LEVELS } from '../game/kyorugi.js';
import { progress, SUBJECT_IDS } from '../game/progress.js';
import { audio } from '../game/audio.js';
import {
  techPointsForForm, techPointsForKicks, techPointsForCodes, DRILL_KICK_TECH,
} from '../data/tech-points.js';
import { esc } from './dom.js';
import { techPointsHTML } from './tech-points.js';
import { handleSpeechClick, stopKoreanSpeech } from './speech.js';

const STEP_KEYS = {
  frontslide: 'KeyQ', backslide: 'KeyE', frontstep: 'KeyR', backstep: 'KeyF',
  switch: 'KeyC', diagfwdL: 'KeyZ', diagfwdR: 'KeyX', diagbackL: 'KeyV', diagbackR: 'KeyB',
};
const KEY_LABEL = {
  KeyQ: 'Q', KeyE: 'E', KeyR: 'R', KeyF: 'F', KeyC: 'C', KeyZ: 'Z', KeyX: 'X', KeyV: 'V', KeyB: 'B',
  Digit1: '1', Digit2: '2', Digit3: '3', Space: 'Space', KeyJ: 'J', KeyK: 'K', KeyL: 'L', KeyU: 'U', Enter: 'Enter',
};
const STEP_KEYSET = new Set(Object.values(STEP_KEYS));
const BLOCK_KEYSET = new Set(['Digit1', 'Digit2', 'Digit3']);
const BLOCK_BY_CODE = { Digit1: 'high', Digit2: 'mid', Digit3: 'low' };
const BLOCK_TECH = { high: 'eolgul', mid: 'an', low: 'arae' };
const KICK_DEMO_CODE = {
  apchagi: 'apchagi', dollyeochagi: 'dollyeochagi', naeryeochagi: 'naeryeochagi', yeopchagi: 'yeopchagi',
  mureup: 'mureup', dwichagi: 'dwichagi', huryeochagi: 'huryeochagi', ttwieoap: 'ttwieo-ap',
  dubaldangseong: 'dubaldangseong', pyojeok: 'pyojeok',
};
const FITNESS_KEYS = [
  { code: 'KeyJ', zh: '直拳', ko: '지르기' },
  { code: 'KeyK', zh: '横踢', ko: '돌려차기' },
  { code: 'KeyL', zh: '高横踢', ko: '얼굴 돌려차기' },
  { code: 'KeyU', zh: '转身踢', ko: '뒤돌아차기' },
];
const STEP_ARROW = {
  frontslide: '↑', backslide: '↓', frontstep: '↑', backstep: '↓', switch: '⇄',
  diagfwdL: '↖', diagfwdR: '↗', diagbackL: '↙', diagbackR: '↘', doubleslide: '↑↑ / ↓↓',
};
const STEP_FOOTNOTE = {
  frontslide: '向对手方向快速滑步（保持架式）', backslide: '向后快速滑步（保持架式）',
  frontstep: '前脚上步、缩短距离', backstep: '后脚后撤、拉开距离',
  switch: '原地跳换、交换左右架', diagfwdL: '向左前方 45° 上步', diagfwdR: '向右前方 45° 上步',
  diagbackL: '向左后方 45° 撤步', diagbackR: '向右后方 45° 撤步',
  doubleslide: '同一方向键快速连按两次：前滑 ×2 或后滑 ×2',
};

const SUBJECT_ICON = { kick: '踢', step: '步', guard: '防', poomsae: '勢', theory: '學', flex: '柔', fitness: '體', etiquette: '禮', sparring: '鬥' };

const rndPick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function normKey(code) {
  if (code === 'Numpad1') return 'Digit1';
  if (code === 'Numpad2') return 'Digit2';
  if (code === 'Numpad3') return 'Digit3';
  return code;
}
function tierForRank(rank) {
  if (!rank) return 1;
  if (rank.kind === 'dan') return rank.level <= 3 ? 3 : 4;
  if (rank.level >= 7) return 1;
  if (rank.level >= 2) return 2;
  return 3;
}
function formOfPlan(plan) {
  return plan && plan.formId ? getForm(plan.formId) : null;
}
const fmtScore = (n) => `${Math.round(n)}`;
const pct = (n) => `${Math.round(n)}%`;

// ------------------------------------------------------------------ drill specs ---
function kickCueCount(list) {
  const passes = list.length < 4 ? 2 : 1;
  return list.length * passes;
}

function buildSession(kind, exam) {
  const info = progress.examInfo();
  const plan = exam ? info.plan : null;
  const S = {
    kind, exam: !!exam, target: exam && info.next ? info.next.id : null,
    pass: plan ? plan.pass : 60,
    phase: 'intro', t: 0, pre: 0, t0: 0, results: [], score: 0, passed: false,
    detail: {}, title: '', cues: [], idx: 0, cueT: 0, resolved: false, resolveT: 0, ans: 0,
    lastTap: null,
  };
  if (kind === 'kick') {
    const list = plan ? plan.kicks.slice() : DRILL_KICK_ORDER.slice();
    const passes = plan ? (list.length < 4 ? 2 : 1) : 1;
    const cues = [];
    let li = 0;
    for (let p = 0; p < passes; p++) {
      for (const k of list) { cues.push({ kick: k, leg: li % 2 === 0 ? 'L' : 'R', dur: 2.0 }); li++; }
    }
    S.cues = cues;
    S.title = exam ? `腿法考核 · ${cues.length} 式` : '腿法训练 · 10 种腿法';
  } else if (kind === 'step') {
    const list = plan ? plan.steps.slice() : [...STEP_ORDER, 'doubleslide'];
    S.cues = list.map((id) => ({ step: id, dur: id === 'doubleslide' ? 1.9 : 1.7 }));
    S.title = exam ? `步伐考核 · ${list.length} 式` : '步伐训练 · 9 种步伐 + 2 连滑步';
  } else if (kind === 'guard') {
    const blocks = plan ? plan.blocks.slice() : BLOCK_ORDER.slice();
    let seqs;
    if (plan && plan.blockCombo) {
      seqs = [];
      for (const b of blocks) seqs.push([b]);
      for (let i = 0; i < 3; i++) {
        const a = rndPick(blocks);
        const b = rndPick(blocks.filter((x) => x !== a));
        seqs.push([a, b]);
      }
      let c = [rndPick(blocks)];
      c.push(rndPick(blocks.filter((x) => x !== c[0])));
      c.push(rndPick(blocks.filter((x) => x !== c[1])));
      seqs.push(c);
      shuffle(seqs);
    } else if (plan) {
      seqs = [];
      for (let r = 0; r < 2; r++) for (const b of blocks) seqs.push([b]);
    } else {
      seqs = [['high'], ['mid'], ['low'], ['high', 'low'], ['mid', 'high'], ['low', 'mid']];
    }
    S.cues = seqs.map((seq) => ({ seq, dur: seq.length === 1 ? 1.6 : 0.7 + 0.8 * seq.length }));
    S.title = exam ? `格挡考核 · ${seqs.length} 式` : '格挡训练 · 上 / 中 / 下格挡';
  } else if (kind === 'flex') {
    const cues = plan ? plan.flex.cues : 5;
    const gap = plan ? plan.flex.gap : 1.0;
    S.flex = { cues, gap, lead: 1.4, beats: [], states: [], judged: 0 };
    S.title = exam ? `柔韧考核 · 控腿节奏 ×${cues}` : '柔韧训练 · 控腿节奏';
  } else if (kind === 'fitness') {
    const need = plan ? plan.fitness.need : 12;
    const time = plan ? plan.fitness.time : 14;
    S.fit = { need, time, lead: 0.9, step: 0.45, win: 0.50, prompts: [], hits: 0, cur: null };
    S.title = exam ? `体能考核 · ${time} 秒 ${need} 击` : '体能训练 · 限时反应';
  }
  return S;
}

// ------------------------------------------------------------------- mount ---
export function mountTrain(root, ctx, route) {
  let dojang = ctx.showDojang({ mode: 'home' });
  let state = 'home'; // home | drill
  let S = null;
  let quiz = null;
  let els = {};
  let lastFrameKey = '';
  let concMode = false;

  // ============================================================ HOME PAGE ===
  function subjectReq(id, plan) {
    if (!plan) return '';
    switch (id) {
      case 'kick': return `${plan.kicks.length} 种腿法 · 共 ${kickCueCount(plan.kicks)} 式（左右交替）· 正确率 ≥ ${plan.pass}%`;
      case 'step': return `${plan.steps.length} 种实战步伐 · 正确率 ≥ ${plan.pass}%`;
      case 'guard': return `${plan.blocks.length} 种格挡${plan.blockCombo ? ' + 2–3 连格挡组合' : ''} · 正确率 ≥ ${plan.pass}%`;
      case 'poomsae': {
        const f = formOfPlan(plan);
        return `《${f ? f.name : plan.formId}》节奏演武 · 总分 ≥ ${(plan.pass / 10).toFixed(1)} / 10`;
      }
      case 'theory': return `${plan.theory} 题 · 正确率 ≥ ${plan.pass}%`;
      case 'flex': return `${plan.flex.cues} 个节奏点 · 间隔 ${plan.flex.gap.toFixed(2)} 秒 · 命中率 ≥ ${plan.pass}%`;
      case 'fitness': return `${plan.fitness.time} 秒内命中 ≥ ${plan.fitness.need} 次`;
      case 'etiquette': return `${plan.etiquette} 题 · 正确率 ≥ ${plan.pass}%`;
      case 'sparring': return `单局 1:00 · 对手「${AI_LEVELS[plan.sparring.ai]?.zh || 'AI'}」· ${plan.sparring.margin > 0 ? `净胜 ≥ ${plan.sparring.margin} 分` : '取胜'}`;
      default: return '';
    }
  }

  function subjectExamAction(id, plan) {
    if (id === 'poomsae') {
      const f = formOfPlan(plan);
      return `<a class="btn btn-gold-soft btn-sm" href="#/poomsae/${f.id}/rhythm" data-sfx="select">去演武考核</a>`;
    }
    if (id === 'sparring') {
      return `<a class="btn btn-gold-soft btn-sm" href="#/sparring?exam=1" data-sfx="select">进入考核赛</a>`;
    }
    return `<button type="button" class="btn btn-gold-soft btn-sm" data-exam="${id}" data-sfx="select">开始考核</button>`;
  }

  function examRowsHTML(info) {
    const plan = info.plan;
    return SUBJECT_IDS.map((id) => {
      const sub = SUBJECT_BY_ID[id];
      const rec = info.subjects[id];
      const passed = !!(rec && rec.passed);
      return `<div class="ex-row${passed ? ' passed' : ''}">
        <span class="ex-ico">${SUBJECT_ICON[id]}</span>
        <span class="ex-main">
          <b>${esc(sub.zh)} <em>${esc(sub.ko)}</em></b>
          <small>${esc(subjectReq(id, plan))}</small>
        </span>
        <span class="ex-state">${rec
          ? `<b class="${passed ? 'ok' : 'no'}">${passed ? '已通过' : '未通过'}</b><small>最佳 ${fmtScore(rec.best)} · 第 ${rec.tries} 次</small>`
          : '<b class="no">未考核</b><small>尚无成绩</small>'}</span>
        <span class="ex-act">${subjectExamAction(id, plan)}</span>
      </div>`;
    }).join('');
  }

  function examCardHTML() {
    const info = progress.examInfo();
    const cur = info.cur;
    const next = info.next;
    const swatch = (r) => `<i class="rk-swatch" style="background:${r.stripe ? `linear-gradient(135deg, ${r.color} 0 46%, ${r.stripe} 54% 100%)` : r.color}"></i>`;
    if (info.isTop) {
      return `<section class="exam-card glass reveal">
        <div class="exam-top">
          <div class="exam-cur">${swatch(cur)}<div><span class="eyebrow">CURRENT RANK · 게임 내 최고 단</span><h3>${esc(rankShort(cur))} <span class="kr">${esc(cur.ko)}</span></h3><p>已达黑带九段 —— 游戏内最高段位。可以继续自由训练，或去复盘实战。</p></div></div>
          <div class="exam-prog"><div class="bar gold"><i style="width:100%"></i></div><span>MAX · 19 / 19 级段</span></div>
        </div>
      </section>`;
    }
    const nextPlan = info.plan;
    const form = formOfPlan(nextPlan);
    return `<section class="exam-card glass reveal">
      <div class="exam-top">
        <div class="exam-cur">${swatch(cur)}<div>
          <span class="eyebrow">CURRENT BELT · 当前游戏腰带</span>
          <h3>${esc(rankShort(cur))} <span class="kr">${esc(cur.ko)}</span></h3>
          <p>目标：${swatch(next)} <b>${esc(rankShort(next))}</b>　·　对应品势 <b>${esc(form ? form.name : '—')}</b>　·　及格线 ${nextPlan.pass} 分（${next.kind === 'dan' ? '段位' : '级位'}）</p>
        </div></div>
        <div class="exam-prog"><div class="bar gold"><i style="width:${Math.round((info.done / info.total) * 100)}%"></i></div><span>已通过 ${info.done} / ${info.total} 科</span></div>
      </div>
      <div class="exam-rows">${examRowsHTML(info)}</div>
      <div class="exam-foot">
        <p class="sp-hint">每次只考「当前腰带 → 下一级/段」的 9 个科目；各科保留历史最高分，通过标记长期有效。九科全部通过后即可晋升。</p>
        ${info.allPassed
          ? `<button type="button" class="btn btn-primary btn-lg" data-promote="1" data-sfx="select">全部通过 · 完成晋升考核 → ${esc(rankShort(next))}</button>`
          : `<span class="exam-need">还需通过 ${info.total - info.done} 科</span>`}
      </div>
    </section>`;
  }

  function freeCardsHTML() {
    const info = progress.examInfo();
    const isExamSubject = (id) => !info.isTop && info.plan && SUBJECT_IDS.includes(id);
    return SUBJECTS.map((sub) => {
      const rec = progress.drillBest(sub.id, 'free');
      const examRec = !info.isTop && info.subjects[sub.id];
      const special = sub.id === 'poomsae' || sub.id === 'sparring';
      const form = sub.id === 'poomsae' && !info.isTop ? formOfPlan(info.plan) : null;
      let btn;
      if (sub.id === 'poomsae') btn = `<a class="btn btn-soft btn-sm" href="#/poomsae/${form ? form.id : 't1'}/rhythm" data-sfx="select">节奏演武（自由）</a>`;
      else if (sub.id === 'sparring') btn = `<a class="btn btn-soft btn-sm" href="#/sparring" data-sfx="select">自由实战</a>`;
      else btn = `<button type="button" class="btn btn-soft btn-sm" data-free="${sub.id}" data-sfx="select">开始练习</button>`;
      return `<article class="tr-card glass reveal">
        <div class="tr-ico">${SUBJECT_ICON[sub.id]}</div>
        <div class="tr-body">
          <b>${esc(sub.zh)} <em>${esc(sub.ko)}</em></b>
          <p>${esc(sub.desc)}</p>
          <div class="tr-meta">
            <span>自由训练最佳：<b>${rec ? `${fmtScore(rec.best)} 分` : '—'}</b>${rec && rec.tries ? `（${rec.tries} 次）` : ''}</span>
            ${isExamSubject(sub.id) ? `<span class="tr-exam">考核成绩：<b>${examRec ? `${fmtScore(examRec.best)} 分 · ${examRec.passed ? '已通过' : '未通过'}` : '未考核'}</b></span>` : ''}
          </div>
        </div>
        <div class="tr-act">${btn}</div>
      </article>`;
    }).join('');
  }

  // 考级讲解：当前考核目标涉及的品势核心技法 + 腿法 + 格挡（去重、保持顺序）
  function examPlanPoints() {
    const info = progress.examInfo();
    const codes = [];
    const pushKicks = (list) => (list || []).forEach((k) => codes.push(DRILL_KICK_TECH[k] || k));
    const pushBlocks = (list) => (list || []).forEach((b) => { if (BLOCKS[b]) codes.push(BLOCKS[b].tech); });
    if (info.isTop) {
      pushKicks(DRILL_KICK_ORDER);
      pushBlocks(BLOCK_ORDER);
      return techPointsForCodes(codes);
    }
    const form = formOfPlan(info.plan);
    if (form) techPointsForForm(form).forEach((p) => codes.push(p.id));
    pushKicks(info.plan.kicks);
    pushBlocks(info.plan.blocks);
    return techPointsForCodes(codes);
  }

  function homeHTML() {
    const info = progress.examInfo();
    const examPoints = examPlanPoints();
    const rankIdx = progress.rankIndex;
    const ladder = RANKS.map((r, i) => `<span class="ladder-node${i === rankIdx ? ' on' : ''}${i < rankIdx ? ' done' : ''}" title="${esc(rankShort(r))}">
      <i style="background:${r.stripe ? `linear-gradient(135deg, ${r.color} 0 46%, ${r.stripe} 54% 100%)` : r.color}"></i>
      <em>${r.kind === 'dan' ? `${r.level}段` : `${r.level}级`}</em></span>`).join('<span class="ladder-sep"></span>');
    return `
    <div class="page train-page">
      <header class="page-head reveal">
        <div class="eyebrow">TRAINING &amp; EXAM · 수련과 심사</div>
        <h2 class="page-title">训练考级</h2>
        <p class="page-sub">从白带 10 级到黑带 9 段，共 19 级段。每个级段考 9 个科目：腿法、步伐、格挡、品势、理论、柔韧、体能、礼仪、实战 —— 先在「自由训练」把基本动作练熟，再在「考核」里记录成绩，九科全部通过即可晋升。</p>
      </header>

      <section class="ladder-card glass reveal" style="--d:.05s" aria-label="19 级段腰带阶梯">
        <div class="ladder-head"><b>腰带阶梯 <span>10 级 + 9 段</span></b><em>当前：${esc(rankShort(progress.rankObj()))}</em></div>
        <div class="ladder">${ladder}</div>
        <p class="ladder-note">腰带颜色顺序（白 → 白黄 → 黄 → 黄绿 → 绿 → 绿蓝 → 蓝 → 蓝红 → 红 → 红黑 → 黑带 1–9 段）为常见参考排列：国技院统一段/品体系与高级品势，但色带颜色与级位划分由各道馆自定，本表为<b>游戏内进度</b>，不代表官方级位证书。</p>
      </section>

      <div class="exam-wrap reveal" style="--d:.09s">${examCardHTML()}</div>

      ${examPoints.length ? `<section class="train-sec exam-points-sec glass reveal" style="--d:.12s">
        <div class="sec-head"><h3>考级讲解 · 四阶段要点 <span class="ko">수련 포인트</span></h3><p>${info.isTop ? '黑带九段 · 全部考核腿法与上 / 中 / 下格挡' : `当前考核目标（${esc(rankShort(info.next))}）涉及的品势核心技法、腿法与格挡`} · 按「蓄势 → 转体发力 → 击打定格 → 回收复位」拆解 · ${esc('教学要点（非官方原文）')}</p></div>
        ${techPointsHTML(examPoints, { heading: false, compact: true })}
      </section>` : ''}

      <section class="train-sec">
        <div class="sec-head"><h3>自由训练 <span class="ko">자유 수련</span></h3><p>不计入考核成绩，可反复练习；示范由 3D 角色完成</p></div>
        <div class="tr-grid">${freeCardsHTML()}</div>
      </section>

      <footer class="page-foot">
        <p>考级大纲为游戏内设计的参考教学顺序（非国技院或 WT 官方考试大纲）。柔韧（控腿节奏）与体能（限时反应）为游戏内模拟，不测量真实身体柔韧度或体能；理论与礼仪为选择题。</p>
        <p>本作非国技院（Kukkiwon）或 World Taekwondo 官方产品。</p>
      </footer>
    </div>`;
  }

  function renderHome() {
    state = 'home';
    S = null;
    root.innerHTML = homeHTML();
    dojang = ctx.showDojang({ mode: 'home' });
    if (route && route.exam) {
      const ex = root.querySelector('.exam-wrap');
      if (ex) ex.scrollIntoView({ block: 'start' });
    }
  }

  // ============================================================ DRILL UI ===
  function legendHTML(kind) {
    let items = [];
    if (kind === 'kick') {
      items = [
        { key: 'KeyF', zh: '左腿' }, { key: 'KeyJ', zh: '右腿' },
      ];
      return `<div class="dk-row"><span class="dk-tip">提示：看示范或读名称，按对应腿的按键</span>${items.map((it) => `<button type="button" class="dk" data-key="${it.key}"><kbd>${KEY_LABEL[it.key]}</kbd><span>${it.zh}</span></button>`).join('')}</div>`;
    }
    if (kind === 'step') {
      items = [...STEP_ORDER.map((id) => ({ key: STEP_KEYS[id], zh: STEPS[id].zh })), { key: 'KeyQ', zh: '2 连滑步（Q Q / E E）', dbl: true }];
      return `<div class="dk-grid">${items.map((it) => `<button type="button" class="dk${it.dbl ? ' dbl' : ''}" data-key="${it.key}"${it.dbl ? '' : ` data-step-key="1"`}><kbd>${it.key === 'KeyQ' && it.dbl ? 'Q/E' : KEY_LABEL[it.key]}</kbd><span>${esc(it.zh)}</span></button>`).join('')}</div>`;
    }
    if (kind === 'guard') {
      items = [{ key: 'Digit1', zh: '上格挡' }, { key: 'Digit2', zh: '中格挡' }, { key: 'Digit3', zh: '下格挡' }];
      return `<div class="dk-row"><span class="dk-tip">提示：按对应数字键格挡</span>${items.map((it) => `<button type="button" class="dk" data-key="${it.key}"><kbd>${KEY_LABEL[it.key]}</kbd><span>${it.zh}</span></button>`).join('')}</div>`;
    }
    if (kind === 'flex') {
      return `<div class="dk-row"><span class="dk-tip">提示：每个节奏点按一次 Space</span><button type="button" class="dk" data-key="Space"><kbd>Space</kbd><span>控腿定势</span></button></div>`;
    }
    if (kind === 'fitness') {
      return `<div class="dk-grid">${FITNESS_KEYS.map((it) => `<button type="button" class="dk" data-key="${it.code}"><kbd>${KEY_LABEL[it.code]}</kbd><span>${esc(it.zh)}</span></button>`).join('')}</div>`;
    }
    return '';
  }

  function drillIntroHTML() {
    const info = progress.examInfo();
    const plan = S.exam ? info.plan : null;
    let desc = '', extra = '';
    if (S.kind === 'kick') {
      desc = `屏幕上会依次出现 ${S.cues.length} 个腿法提示（标注左腿 / 右腿），3D 角色会示范对应腿法。看到提示后按 <kbd>F</kbd>（左腿）或 <kbd>J</kbd>（右腿）—— 按得越快越准，得分越高。`;
      extra = `<p class="drill-keyline">考核范围：${(plan ? plan.kicks : DRILL_KICK_ORDER).map((k) => DRILL_KICKS[k].zh).join('、')}</p>`;
    } else if (S.kind === 'step') {
      desc = `屏幕上会出现 ${S.cues.length} 个实战步伐名称，面板会显示方向示意，请按下方按键图例按下对应按键${S.cues.some((c) => c.step === 'doubleslide') ? '；「2 连滑步」需要把 <kbd>Q</kbd> 或 <kbd>E</kbd> 快速连按两次' : ''}。`;
      extra = `<p class="drill-keyline">考核范围：${(plan ? plan.steps : [...STEP_ORDER, 'doubleslide']).map((s) => STEPS[s].zh).join('、')}</p>`;
    } else if (S.kind === 'guard') {
      desc = `屏幕会显示 ${S.cues.length} 组格挡（上 / 中 / 下格挡${plan && plan.blockCombo ? '，高段位包含 2–3 连组合' : ''}），3D 角色同步示范。请按 <kbd>1</kbd>（上格挡）/ <kbd>2</kbd>（中格挡）/ <kbd>3</kbd>（下格挡）；组合格挡要按顺序连续按对。`;
      extra = `<p class="drill-keyline">考核范围：${(plan ? plan.blocks : BLOCK_ORDER).map((b) => BLOCKS[b].zh).join('、')}${plan && plan.blockCombo ? '（含 2–3 连组合）' : ''}</p>`;
    } else if (S.kind === 'flex') {
      desc = `游戏内控腿节奏测试：共 ${S.flex.cues} 个节奏点，间隔 ${S.flex.gap.toFixed(2)} 秒。光点到达中心标记时按 <kbd>Space</kbd>，越贴近中心节奏越好。3D 角色会缓慢做侧踢控腿示范。 <b>本测试只测节奏反应，不测量真实身体柔韧度。</b>`;
    } else if (S.kind === 'fitness') {
      desc = `${S.fit.time} 秒限时反应测试：屏幕会快速弹出 ${FITNESS_KEYS.map((k) => `${k.zh}（<kbd>${KEY_LABEL[k.code]}</kbd>）`).join(' / ')}，弹出后立刻按对应按键。<b>目标：命中 ≥ ${S.fit.need} 次。</b>本测试为游戏内反应模拟，不测量真实体能。`;
    }
    let pointsHTML = '';
    if (S.kind === 'kick') {
      const list = plan ? plan.kicks : DRILL_KICK_ORDER;
      pointsHTML = techPointsHTML(techPointsForKicks(list), { title: '本项腿法 · 四阶段要点', compact: true });
    } else if (S.kind === 'guard') {
      const list = plan ? plan.blocks : BLOCK_ORDER;
      pointsHTML = techPointsHTML(techPointsForCodes(list.map((b) => BLOCKS[b].tech)), { title: '本项格挡 · 四阶段要点', compact: true });
    }
    return `
      <div class="drill-intro">
        <div class="eyebrow">${S.exam ? 'EXAM BRIEFING · 考核说明' : 'PRACTICE BRIEFING · 训练说明'}</div>
        <h3>${esc(S.title)}</h3>
        <p class="drill-desc">${desc}</p>
        ${extra}
        ${pointsHTML ? `<div class="drill-points">${pointsHTML}</div>` : ''}
        <div class="drill-rules">
          <span><b>${S.exam ? `及格线 ${S.pass} 分` : '自由训练'}</b></span>
          <span>${S.exam ? '成绩计入当前考核科目（保留最高分）' : '成绩只记入自由训练最佳，不影响考核'}</span>
        </div>
        <div class="drill-legend">${legendHTML(S.kind)}</div>
        <button type="button" class="btn btn-primary btn-lg" data-drill="start" data-sfx="select">开始 · <kbd>Enter</kbd></button>
        <p class="drill-esc">按 <kbd>Esc</kbd> 可随时退出</p>
      </div>`;
  }

  function drillChromeHTML() {
    return `
    <div class="detail-shell drill-shell">
      <aside class="detail-panel glass drill-panel" aria-label="${esc(S.title)}">
        <div class="dp-scroll">
          <div class="dp-top">
            <button type="button" class="back-link" data-drill="quit" data-sfx="back">‹ 退出</button>
            <span class="dp-ver">${S.exam ? '考核模式 · 计入成绩' : '自由训练 · 不计入考核'}</span>
          </div>
          <div class="drill-head">
            <div class="eyebrow">${S.exam ? 'EXAM' : 'PRACTICE'} · ${S.kind === 'kick' ? '발차기' : S.kind === 'step' ? '스텝' : S.kind === 'guard' ? '막기' : S.kind === 'flex' ? '유연성' : '체력'}</div>
            <h2>${esc(S.title)}</h2>
          </div>
          <div id="drill-stage" class="drill-stage"></div>
          <div id="drill-result" class="drill-result" hidden></div>
        </div>
      </aside>
      <div class="stage-hint">动作示范为程序化 3D 角色 · 可在左侧面板点击按键按钮代键盘</div>
    </div>`;
  }

  function cacheDrillEls() {
    els = {
      stage: root.querySelector('#drill-stage'),
      result: root.querySelector('#drill-result'),
      head: root.querySelector('.drill-head'),
    };
  }

  let promptEls = {};

  function renderDrillIntro() {
    els.result.hidden = true;
    els.result.innerHTML = '';
    els.stage.hidden = false;
    els.stage.innerHTML = drillIntroHTML();
    promptEls = {};
  }

  function cueDotsHTML() {
    if (S.kind === 'flex' || S.kind === 'fitness') return '';
    return `<div class="cue-dots">${S.cues.map((c, i) => {
      const r = S.results[i];
      const cls = i === S.idx ? 'on' : r ? (r.q >= 0.7 ? 'ok' : r.q > 0 ? 'mid' : 'bad') : '';
      return `<i class="${cls}"></i>`;
    }).join('')}</div>`;
  }

  function renderCueStage() {
    els.stage.innerHTML = `
      <div class="cue-top">
        <span class="cue-num" id="cue-num"></span>
        <span class="cue-prog"><i id="cue-bar"></i></span>
      </div>
      <div class="cue-card" id="cue-card" aria-live="polite"></div>
      <div class="cue-feedback" id="cue-feedback"></div>
      <div class="drill-legend" id="cue-legend">${legendHTML(S.kind)}</div>`;
    promptEls = {
      num: els.stage.querySelector('#cue-num'),
      bar: els.stage.querySelector('#cue-bar'),
      card: els.stage.querySelector('#cue-card'),
      fb: els.stage.querySelector('#cue-feedback'),
    };
  }

  function renderPrompt() {
    const cue = S.cues[S.idx];
    if (!promptEls.card) return;
    if (S.kind === 'kick') {
      const k = DRILL_KICKS[cue.kick];
      promptEls.card.innerHTML = `
        <div class="cue-kicker">${esc(k.ko)} · ${esc(k.en)}</div>
        <div class="cue-big">${esc(k.zh)}</div>
        <div class="cue-sub"><span class="leg-chip ${cue.leg}">${cue.leg === 'L' ? '左腿' : '右腿'}</span></div>`;
      promptEls.card.className = 'cue-card';
    } else if (S.kind === 'step') {
      const st = STEPS[cue.step];
      promptEls.card.innerHTML = `
        <div class="cue-kicker">${esc(st.ko)} · ${esc(st.en)}</div>
        <div class="cue-big">${esc(st.zh)}</div>
        <div class="step-diagram">${STEP_ARROW[cue.step]}</div>
        <div class="cue-sub">${esc(STEP_FOOTNOTE[cue.step])}</div>`;
      promptEls.card.className = 'cue-card';
    } else if (S.kind === 'guard') {
      const seq = cue.seq;
      promptEls.card.innerHTML = `
        <div class="cue-kicker">막기 · BLOCK</div>
        <div class="cue-seq">${seq.map((b, i) => `<span class="seq-chip${i < S.ans ? ' done' : i === S.ans ? ' on' : ''}">${esc(BLOCKS[b].zh)}<small>${esc(BLOCKS[b].ko)}</small></span>${i < seq.length - 1 ? '<i class="seq-arr">→</i>' : ''}`).join('')}</div>
        <div class="cue-sub">${seq.length > 1 ? '按顺序连续按对' : '看示范或名称，按下对应数字键'}</div>`;
      promptEls.card.className = 'cue-card';
    }
    if (promptEls.num) promptEls.num.textContent = `第 ${S.idx + 1} / ${S.cues.length} 式`;
  }

  function setFeedback(kind, title, sub) {
    if (!promptEls.fb) return;
    promptEls.fb.className = `cue-feedback show ${kind}`;
    promptEls.fb.innerHTML = `<b>${esc(title)}</b><span>${esc(sub || '')}</span>`;
  }

  function playKickDemo(kickId, leg) {
    if (!dojang) return;
    const code = KICK_DEMO_CODE[kickId] || 'apchagi';
    let form;
    if (kickId === 'dubaldangseong') {
      form = { id: 'drill-dbl', counts: [{ turn: 0, adv: 0, stance: 'walking', side: 'R', parts: [[code, 'R']], kihap: false }] };
    } else {
      form = { id: `drill-${kickId}`, counts: [{ turn: 0, adv: 0, stance: 'kick', side: leg, parts: [[code, leg]], kihap: false }] };
    }
    dojang.playDrill(form, { speed: kickId === 'dubaldangseong' ? 1.15 : 1.3 });
  }

  function playGuardDemo(seq) {
    if (!dojang) return;
    const parts = seq.map((b) => [BLOCK_TECH[b], 'L']);
    const form = { id: 'drill-guard', counts: [{ turn: 0, adv: 0, stance: 'parallel', side: 'L', parts, kihap: false }] };
    dojang.playDrill(form, { speed: 1.1 });
  }

  // ------------------------------------------------------------ run control ---
  function startDrill(kind, exam) {
    const info = progress.examInfo();
    if (exam && info.isTop) { ctx.toast('已达黑带九段 · 无更高考核', { kind: 'gold' }); return; }
    audio.unlock();
    S = buildSession(kind, exam);
    state = 'drill';
    dojang = ctx.showDojang({ mode: 'home' });
    dojang.setPreset('director');
    dojang.showReady();
    root.innerHTML = drillChromeHTML();
    cacheDrillEls();
    renderDrillIntro();
    refreshDrillHead();
  }

  function refreshDrillHead() {
    if (!els.head) return;
    const k = S.kind;
    if (k === 'kick' || k === 'step' || k === 'guard') {
      els.head.innerHTML = `<div class="eyebrow">${S.exam ? 'EXAM' : 'PRACTICE'}</div><h2>${esc(S.title)}</h2>${cueDotsHTML()}`;
    } else if (S.phase !== 'intro') {
      els.head.innerHTML = `<div class="eyebrow">${S.exam ? 'EXAM' : 'PRACTICE'}</div><h2>${esc(S.title)}</h2>`;
    }
  }

  function startRun() {
    if (!S || S.phase !== 'intro') return;
    S.phase = 'pre';
    S.pre = 2.4;
    S.t = 0;
    els.stage.innerHTML = `<div class="drill-count"><b id="pre-num">3</b><span>准备… 放松肩颈，注意站姿</span></div>`;
    if (S.kind === 'kick' || S.kind === 'guard') dojang.showReady();
    audio.tick(false);
  }

  function onRunStart() {
    S.t0 = S.t;
    lastFrameKey = '';
    if (S.kind === 'kick' || S.kind === 'step' || S.kind === 'guard') {
      renderCueStage();
      beginCue(0);
    } else if (S.kind === 'flex') {
      dojang.playDrill(
        { id: 'drill-flex', counts: [{ turn: 0, adv: 0, stance: 'kick', side: 'R', parts: [['yeopchagi', 'R']], kihap: false }] },
        { speed: 0.55, loop: true },
      );
      renderFlexStage();
    } else if (S.kind === 'fitness') {
      dojang.showReady();
      const n = Math.max(1, Math.floor((S.fit.time - S.fit.lead - 0.3) / S.fit.step));
      S.fit.prompts = [];
      let prev = null;
      for (let i = 0; i < n; i++) {
        let it = rndPick(FITNESS_KEYS);
        let guard = 0;
        while (prev && it.code === prev.code && guard++ < 6) it = rndPick(FITNESS_KEYS);
        prev = it;
        S.fit.prompts.push({ at: S.fit.lead + i * S.fit.step, code: it.code, zh: it.zh, ko: it.ko, shown: false, answered: false, ok: false });
      }
      renderFitnessStage();
    }
  }

  // ---- shared cue drills ----
  function beginCue(i) {
    S.idx = i;
    S.cueT = 0;
    S.resolved = false;
    S.resolveT = 0;
    S.ans = 0;
    S.lastTap = null;
    refreshDrillHead();
    if (S.kind === 'kick') playKickDemo(S.cues[i].kick, S.cues[i].leg);
    else if (S.kind === 'guard') playGuardDemo(S.cues[i].seq);
    renderPrompt();
    if (promptEls.fb) { promptEls.fb.className = 'cue-feedback'; promptEls.fb.innerHTML = ''; }
    audio.tick(false);
  }

  function resolveCue(q, label, ok) {
    S.resolved = true;
    S.resolveT = S.cueT + 0.55;
    S.results[S.idx] = { q };
    if (ok) {
      if (q >= 1) audio.perfect(); else if (q >= 0.8) audio.good(); else audio.good();
      setFeedback('ok', label || (q >= 1 ? '漂亮！' : '正确'), `本式 ${(q * 100).toFixed(0)} 分`);
      dojang.fx.flash('#7fe0b0', 0.10);
    } else {
      audio.miss();
      setFeedback('bad', label || '未命中', '下一式继续');
      dojang.fx.flash('#ff7a6c', 0.12);
    }
    refreshDrillHead();
  }

  function rtfQuality(rt, th) {
    if (rt <= th[0]) return 1;
    if (rt <= th[1]) return 0.85;
    if (rt <= th[2]) return 0.7;
    return 0.5;
  }

  function handleCueKey(code) {
    if (S.resolved) return;
    const cue = S.cues[S.idx];
    if (!cue) return;
    if (S.kind === 'kick') {
      if (code !== 'KeyF' && code !== 'KeyJ') return;
      const correct = cue.leg === 'L' ? 'KeyF' : 'KeyJ';
      if (code === correct) resolveCue(rtfQuality(S.cueT, [0.65, 1.15, 1.6]), '正确', true);
      else resolveCue(0, `应出${cue.leg === 'L' ? '左腿 F' : '右腿 J'}`, false);
    } else if (S.kind === 'step') {
      if (cue.step === 'doubleslide') {
        if (code !== 'KeyQ' && code !== 'KeyE') {
          if (STEP_KEYSET.has(code)) resolveCue(0, '2 连滑步需要双击 Q 或 E', false);
          return;
        }
        if (S.lastTap && S.lastTap.code === code && S.t - S.lastTap.t <= 0.40) {
          S.lastTap = null;
          resolveCue(rtfQuality(S.cueT, [0.8, 1.25, 1.6]), '双击成立 · 2 连滑步', true);
        } else {
          S.lastTap = { code, t: S.t };
          setFeedback('info', code === 'KeyQ' ? '再按一次 Q' : '再按一次 E', '快速双击完成 2 连滑步');
        }
        return;
      }
      if (!STEP_KEYSET.has(code)) return;
      if (code === STEP_KEYS[cue.step]) resolveCue(rtfQuality(S.cueT, [0.6, 1.0, 1.35]), '正确', true);
      else resolveCue(0, `正确按键：${KEY_LABEL[STEP_KEYS[cue.step]]} · ${STEPS[cue.step].zh}`, false);
    } else if (S.kind === 'guard') {
      if (!BLOCK_KEYSET.has(code)) return;
      const want = cue.seq[S.ans];
      if (BLOCK_BY_CODE[code] === want) {
        S.ans++;
        audio.good();
        if (S.ans >= cue.seq.length) {
          const q = S.cueT <= cue.dur * 0.78 ? 1 : 0.85;
          resolveCue(q, '正确', true);
        } else {
          renderPrompt();
          setFeedback('info', '对！继续下一拍', '按提示顺序继续');
        }
      } else {
        resolveCue(0, `应接「${BLOCKS[want].zh}」（${want === 'high' ? '1' : want === 'mid' ? '2' : '3'}）`, false);
      }
    }
  }

  function tickCue(d) {
    if (!promptEls.bar) return;
    const cue = S.cues[S.idx];
    if (!cue) return;
    S.cueT += d;
    const u = Math.min(1, S.cueT / cue.dur);
    promptEls.bar.style.width = `${(u * 100).toFixed(1)}%`;
    if (!S.resolved && S.cueT >= cue.dur) {
      if (S.kind === 'guard' && S.ans > 0) resolveCue(0.4 * (S.ans / cue.seq.length), `超时（答对 ${S.ans} / ${cue.seq.length}）`, false);
      else resolveCue(0, '超时未答', false);
      promptEls.bar.style.width = '100%';
    }
    if (S.resolved && S.cueT >= S.resolveT) {
      if (S.idx + 1 >= S.cues.length) completeDrill();
      else beginCue(S.idx + 1);
    }
  }

  // ---- flex (控腿节奏) ----
  function renderFlexStage() {
    const f = S.flex;
    const total = f.lead + (f.cues - 1) * f.gap + 0.8;
    const marks = [];
    for (let i = 0; i < f.cues; i++) {
      const left = ((f.lead + i * f.gap) / total) * 100;
      marks.push(`<i class="flex-beat" data-beat="${i}" style="left:${left.toFixed(2)}%"></i>`);
    }
    els.stage.innerHTML = `
      <div class="flex-stage">
        <div class="flex-hud"><span>节奏点 <b id="flex-n">0</b> / ${f.cues}</span><span class="flex-timer" id="flex-timer">0.0s</span></div>
        <div class="flex-track" id="flex-track">
          <div class="flex-zone"></div>
          ${marks.join('')}
          <div class="flex-marker" id="flex-marker" style="left:0%"></div>
        </div>
        <div class="flex-hint" id="flex-hint">光点进入中心区时按 <kbd>Space</kbd></div>
        <div class="flex-judges" id="flex-judges">${f.states.map((s) => `<span class="fj ${s === 1 ? 'perfect' : s === 0.7 ? 'good' : s === 0 ? 'miss' : ''}"></span>`).join('')}</div>
        <div class="flex-press"><button type="button" class="btn btn-primary btn-xl" data-key="Space"><kbd>Space</kbd> 定势</button></div>
      </div>`;
    promptEls = {
      track: els.stage.querySelector('#flex-track'),
      marker: els.stage.querySelector('#flex-marker'),
      n: els.stage.querySelector('#flex-n'),
      timer: els.stage.querySelector('#flex-timer'),
      hint: els.stage.querySelector('#flex-hint'),
      judges: els.stage.querySelector('#flex-judges'),
      beats: Array.from(els.stage.querySelectorAll('.flex-beat')),
    };
  }
  function flexBeatTime(i) { return S.t0 + S.flex.lead + i * S.flex.gap; }
  function tickFlex(d) {
    const f = S.flex;
    const total = f.lead + (f.cues - 1) * f.gap + 0.8;
    const rel = S.t - S.t0;
    const u = Math.min(1, Math.max(0, rel / total));
    if (promptEls.marker) promptEls.marker.style.left = `${(u * 100).toFixed(2)}%`;
    if (promptEls.timer) promptEls.timer.textContent = `${Math.max(0, f.cues * f.gap - rel).toFixed(1)}s`;
    // beat tick sound + miss expiry
    let changed = false;
    for (let i = 0; i < f.cues; i++) {
      const bt = flexBeatTime(i);
      if (rel >= bt - 0.02 && f.beats[i] !== 'ticked') {
        if (f.beats[i] === undefined) { audio.drumHit('K', 0, 0.5); }
        f.beats[i] = f.states[i] !== undefined ? 'ticked' : 'ticked';
      }
      if (f.states[i] === undefined && rel > bt + f.gap * 0.30) {
        f.states[i] = 0; changed = true;
      }
    }
    if (changed) syncFlexJudges();
    if (rel >= total) finishFlex();
  }
  function syncFlexJudges() {
    const f = S.flex;
    if (!promptEls.judges) return;
    let done = 0;
    for (let i = 0; i < f.cues; i++) {
      const el = promptEls.judges.children[i];
      if (!el) continue;
      const s = f.states[i];
      el.className = `fj ${s === 1 ? 'perfect' : s === 0.7 ? 'good' : s === 0 ? 'miss' : ''}`;
      if (s !== undefined) done++;
    }
    if (promptEls.n) promptEls.n.textContent = String(done);
  }
  function handleFlexKey(code) {
    if (code !== 'Space') return;
    const f = S.flex;
    const rel = S.t - S.t0;
    let best = -1, bestAbs = 1e9;
    for (let i = 0; i < f.cues; i++) {
      if (f.states[i] !== undefined) continue;
      const dt = Math.abs(rel - (f.lead + i * f.gap));
      if (dt < bestAbs) { bestAbs = dt; best = i; }
    }
    if (best < 0 || bestAbs > f.gap * 0.30) { audio.error(); return; }
    f.states[best] = bestAbs <= f.gap * 0.15 ? 1 : 0.7;
    syncFlexJudges();
    if (f.states[best] === 1) { audio.perfect(); dojang.fx.flash('#7fe0b0', 0.08); } else audio.good();
    if (promptEls.hint) promptEls.hint.textContent = f.states[best] === 1 ? '完美定势！' : '不错，再稳一点';
  }
  function finishFlex() {
    const f = S.flex;
    const sum = f.states.reduce((n, s) => n + (s || 0), 0);
    const hits = f.states.filter((s) => s > 0).length;
    const perfect = f.states.filter((s) => s === 1).length;
    S.score = Math.round((sum / f.cues) * 100);
    S.passed = S.score >= S.pass;
    S.detail = { text: `命中 ${hits} / ${f.cues} 个节奏点（完美 ${perfect}）` };
    completeDrill();
  }

  // ---- fitness (限时反应) ----
  function renderFitnessStage() {
    const f = S.fit;
    els.stage.innerHTML = `
      <div class="fit-stage">
        <div class="fit-hud">
          <span>命中 <b id="fit-hits">0</b> / 目标 ${f.need}</span>
          <span class="fit-timer" id="fit-timer">${f.time.toFixed(1)}s</span>
        </div>
        <div class="fit-bar"><i id="fit-bar" style="width:100%"></i></div>
        <div class="fit-prompt" id="fit-prompt"><span class="fit-wait">准备…</span></div>
        <div class="fit-legend">${legendHTML('fitness')}</div>
      </div>`;
    promptEls = {
      hits: els.stage.querySelector('#fit-hits'),
      timer: els.stage.querySelector('#fit-timer'),
      bar: els.stage.querySelector('#fit-bar'),
      prompt: els.stage.querySelector('#fit-prompt'),
    };
  }
  function tickFitness(d) {
    const f = S.fit;
    const rel = S.t - S.t0;
    const left = Math.max(0, f.time - rel);
    if (promptEls.timer) promptEls.timer.textContent = `${left.toFixed(1)}s`;
    if (promptEls.bar) promptEls.bar.style.width = `${((left / f.time) * 100).toFixed(1)}%`;
    let cur = null;
    for (const p of f.prompts) {
      if (rel >= p.at) { cur = p; } else break;
    }
    if (cur && cur !== f.cur) {
      if (f.cur && !f.cur.answered) f.cur.answered = true;
      if (!cur.shown) cur.shown = true;
      f.cur = cur;
      if (!cur.answered) {
        if (promptEls.prompt) {
          promptEls.prompt.className = 'fit-prompt show';
          promptEls.prompt.innerHTML = `<b>${esc(cur.zh)}</b><small>${esc(cur.ko)}</small>`;
        }
        audio.tick(false);
      }
    }
    if (cur && cur.answered && promptEls.prompt && !promptEls.prompt.classList.contains('done')) {
      promptEls.prompt.classList.add('done');
      promptEls.prompt.innerHTML = cur.ok ? '<b class="ok">命中 +1</b>' : '<b class="no">错过 / 按错</b>';
    }
    if (rel >= f.time) finishFitness();
  }
  function handleFitnessKey(code) {
    const f = S.fit;
    const cur = f.cur;
    if (!cur || cur.answered) return;
    const rel = S.t - S.t0;
    if (rel > cur.at + f.win) return;
    cur.answered = true;
    if (code === cur.code) {
      cur.ok = true;
      f.hits++;
      audio.good();
      dojang.fx.flash('#7fe0b0', 0.06);
      if (promptEls.hits) promptEls.hits.textContent = String(f.hits);
      if (promptEls.prompt) { promptEls.prompt.className = 'fit-prompt show done'; promptEls.prompt.innerHTML = '<b class="ok">命中 +1</b>'; }
    } else if (FITNESS_KEYS.some((k) => k.code === code)) {
      audio.miss();
      if (promptEls.prompt) { promptEls.prompt.className = 'fit-prompt show done'; promptEls.prompt.innerHTML = '<b class="no">按错</b>'; }
    } else {
      cur.answered = false; // unrelated key: ignore
    }
  }
  function finishFitness() {
    const f = S.fit;
    S.score = Math.round(Math.min(100, (f.hits / f.need) * 100));
    S.passed = f.hits >= f.need;
    S.detail = { text: `命中 ${f.hits} 次 · 目标 ${f.need} 次（共出现 ${f.prompts.length} 个提示）` };
    completeDrill();
  }

  // ------------------------------------------------------------ finish ----
  function completeDrill() {
    S.phase = 'done';
    if (S.kind !== 'flex' && S.kind !== 'fitness') {
      const n = S.results.length || S.cues.length;
      const sum = S.results.reduce((acc, r) => acc + (r ? r.q : 0), 0);
      S.score = Math.round((sum / n) * 100);
      S.passed = S.score >= S.pass;
      const okN = S.results.filter((r) => r && r.q >= 0.7).length;
      S.detail = { text: `达标 ${okN} / ${n} 式` };
    }
    const xp = S.exam ? 20 : 8;
    progress.addXp(xp);
    if (S.exam) progress.recordSubject(S.kind, S.score, S.passed);
    else progress.recordDrill(S.kind, 'free', { score: S.score, passed: S.passed });
    ctx.refreshTopbar();
    renderDrillResult(xp);
  }

  function renderDrillResult(xp) {
    if (!els.stage) return;
    els.stage.hidden = true;
    els.result.hidden = false;
    if (els.head) els.head.innerHTML = `<div class="eyebrow">${S.exam ? 'EXAM' : 'PRACTICE'} · RESULT</div><h2>${esc(S.title)}</h2>`;
    const info = progress.examInfo();
    const rec = S.exam ? info.subjects[S.kind] : progress.drillBest(S.kind, 'free');
    const sub = SUBJECT_BY_ID[S.kind];
    const bestTxt = rec ? `历史最佳 ${fmtScore(rec.best)} 分${rec.tries ? ` · 共 ${rec.tries} 次` : ''}` : '';
    let promoteNote = '';
    if (S.exam && info.allPassed) promoteNote = `<div class="dr-promote">🎉 九科全部通过！返回训练考级页面点击「完成晋升考核」即可晋升为 <b>${esc(rankShort(info.next))}</b>。</div>`;
    else if (S.exam && S.passed) promoteNote = `<div class="dr-note ok">已记入考核：${esc(rankShort(info.next))} 考核 · ${esc(sub.zh)} ✓（还差 ${info.total - info.done} 科）</div>`;
    else if (S.exam && !S.passed) promoteNote = `<div class="dr-note no">未达及格线 ${S.pass} 分，本次成绩已记录（保留更高分的历史成绩），可再练一次。</div>`;
    els.result.innerHTML = `
      <div class="dr-card ${S.passed ? 'pass' : 'fail'}">
        <div class="dr-flag">${S.passed ? '达标 PASS' : '未达标 TRY AGAIN'}</div>
        <div class="dr-score"><b>${S.score}</b><span>/ 100</span></div>
        <div class="dr-detail">${esc(S.detail.text || '')}</div>
        <div class="dr-best">${esc(bestTxt)}</div>
        ${S.exam ? `<div class="dr-passline">及格线 ${S.pass} 分</div>` : ''}
        ${promoteNote}
        <div class="dr-xp">获得 +${xp} XP</div>
        <div class="dr-actions">
          <button type="button" class="btn btn-primary" data-drill="retry" data-sfx="select">再来一次</button>
          <button type="button" class="btn btn-soft" data-drill="quit" data-sfx="ui">返回训练考级</button>
        </div>
      </div>`;
  }

  function quitDrill() {
    audio.stopBeat();
    S = null;
    root.innerHTML = '';
    dojang = ctx.showDojang({ mode: 'home' });
    renderHome();
  }

  // ============================================================ QUIZ ===
  function openQuiz(subjectId, exam) {
    const info = progress.examInfo();
    if (exam && info.isTop) { ctx.toast('已达最高段位', { kind: 'gold' }); return; }
    const plan = info.plan;
    const bank = subjectId === 'theory' ? THEORY : ETIQUETTE;
    const count = exam ? (subjectId === 'theory' ? plan.theory : plan.etiquette) : 4;
    const tier = exam ? tierForRank(info.next) : 1;
    const qs = pickQuestions(bank, tier, count).map((q) => shuffleQuestion(q));
    const pass = exam ? plan.pass : 60;
    quiz = { subjectId, exam, qs, sel: new Array(qs.length).fill(-1), submitted: false, pass, score: 0, passed: false };
    const title = subjectId === 'theory' ? '理论' : '礼仪';
    const intro = `<div class="eyebrow">${exam ? 'EXAM' : 'PRACTICE'} · ${subjectId === 'theory' ? '이론' : '예의'} QUIZ</div>
      <h3>${title}${exam ? '考核' : '练习'} <span class="qz-count">${qs.length} 题 · ${exam ? `正确率 ≥ ${pass}% 通过` : '自由练习不计入考核'}</span></h3>
      <p class="qz-src-note">题库版本 ${esc(QUESTION_BANK_META.version)} · 复核 ${esc(QUESTION_BANK_META.reviewedAt)} · 解析与出处逐题标注</p>`;
    const m = ctx.openModal(quizHTML(intro), { className: 'quiz-modal' });
    if (!m) return;
    m.card.addEventListener('click', (e) => {
      if (!quiz) return;
      if (e.target.closest('[data-close-modal]')) return;
      const opt = e.target.closest('.q-opt');
      if (opt && !quiz.submitted) {
        const qi = Number(opt.dataset.q), oi = Number(opt.dataset.o);
        quiz.sel[qi] = oi;
        audio.ui();
        const qEl = opt.closest('.q-item');
        qEl.querySelectorAll('.q-opt').forEach((b) => b.classList.toggle('sel', b === opt));
        const sub = m.card.querySelector('#qz-submit');
        if (sub) sub.disabled = quiz.sel.some((v) => v < 0);
        return;
      }
      const act = e.target.closest('[data-qz]');
      if (!act) return;
      const k = act.dataset.qz;
      if (k === 'submit') submitQuiz(m);
      else if (k === 'again') { quiz = null; ctx.closeModal(true); openQuiz(subjectId, exam); }
      else if (k === 'done') { quiz = null; ctx.closeModal(true); if (state === 'home') renderHome(); }
    });
  }
  function quizHTML(intro) {
    const { qs, sel } = quiz;
    return `<div class="qz-body">
      <button type="button" class="modal-x" data-close-modal aria-label="关闭">×</button>
      ${intro}
      <div class="qz-list">
        ${qs.map((q, i) => `<div class="q-item" data-q="${i}">
          <div class="q-q"><b>${i + 1}</b><span>${esc(q.q)}</span></div>
          <div class="q-opts">${q.o.map((o, j) => `<button type="button" class="q-opt${sel[i] === j ? ' sel' : ''}" data-q="${i}" data-o="${j}"><i>${'ABCD'[j]}</i><span>${esc(o)}</span></button>`).join('')}</div>
        </div>`).join('')}
      </div>
      <div class="qz-foot">
        <span class="qz-hint" id="qz-hint">请作答全部 ${qs.length} 题</span>
        <button type="button" class="btn btn-primary" id="qz-submit" data-qz="submit" data-sfx="select" disabled>提交答案</button>
      </div>
    </div>`;
  }
  function submitQuiz(m) {
    if (!quiz || quiz.submitted) return;
    const { qs, sel, subjectId, exam } = quiz;
    let correct = 0;
    qs.forEach((q, i) => { if (sel[i] === q.a) correct++; });
    const score = Math.round((correct / qs.length) * 100);
    const passed = score >= quiz.pass;
    quiz.submitted = true;
    quiz.score = score;
    quiz.passed = passed;
    if (exam) progress.recordSubject(subjectId, score, passed);
    else progress.recordDrill(subjectId, 'free', { score, passed });
    progress.addXp(exam ? 20 : 8);
    ctx.refreshTopbar();
    if (passed) audio.perfect(); else audio.error();
    const info = progress.examInfo();
    const rec = exam ? info.subjects[subjectId] : progress.drillBest(subjectId, 'free');
    const title = subjectId === 'theory' ? '理论' : '礼仪';
    m.card.innerHTML = `<div class="qz-body">
      <button type="button" class="modal-x" data-close-modal aria-label="关闭">×</button>
      <div class="eyebrow">${exam ? 'EXAM' : 'PRACTICE'} · RESULT</div>
      <h3>${title}${exam ? '考核' : '练习'}结果 <span class="qz-count ${passed ? 'ok' : 'no'}">${passed ? '达标 PASS' : '未达标'}</span></h3>
      <div class="qz-result"><b>${correct} / ${qs.length}</b><span>正确率 ${score}% · ${exam ? `及格线 ${quiz.pass}%` : '自由练习'}</span>${rec ? `<small>历史最佳 ${fmtScore(rec.best)} 分</small>` : ''}</div>
      ${exam && info.allPassed ? `<div class="dr-promote">🎉 九科全部通过！返回训练考级页面完成晋升。</div>` : ''}
      <div class="qz-list reviewed">
        ${qs.map((q, i) => {
          const ok = sel[i] === q.a;
          return `<div class="q-item ${ok ? 'ok' : 'bad'}">
            <div class="q-q"><b>${i + 1}</b><span>${esc(q.q)}</span><i class="q-mark">${ok ? '✓' : '✕'}</i></div>
            <div class="q-opts">${q.o.map((o, j) => `<div class="q-opt ro${j === q.a ? ' right' : j === sel[i] && !ok ? ' wrong' : ''}"><i>${'ABCD'[j]}</i><span>${esc(o)}</span></div>`).join('')}</div>
            <div class="q-why"><b>解析</b>${esc(q.why)}</div>
            <div class="q-src">出处：${esc(q.src)}（题库 ${esc(QUESTION_BANK_META.version)}）</div>
          </div>`;
        }).join('')}
      </div>
      <div class="qz-foot">
        <span class="qz-hint">${exam ? `成绩已记录（保留最高分）` : '本次未计入考核'}</span>
        <button type="button" class="btn btn-soft" data-qz="again" data-sfx="ui">再来一组</button>
        <button type="button" class="btn btn-primary" data-qz="done" data-sfx="select">完成</button>
      </div>
    </div>`;
  }

  // ============================================================ PROMOTE ===
  // Shared "what comes after" descriptor for the promote confirm + celebration
  // modals (pass RANKS[index] of the rank that will follow the one just reached).
  function nextGoalInfo(nextRank) {
    return nextGoalOf(nextRank, nextRank ? getForm(nextRank.formId)?.name || '' : '');
  }

  function openPromote() {
    const info = progress.examInfo();
    if (info.isTop || !info.allPassed) { ctx.toast('还有科目未通过', { kind: 'warn' }); return; }
    const next = info.next;
    const cur = info.cur;
    const sw = (r) => `<i class="rk-swatch lg" style="background:${r.stripe ? `linear-gradient(135deg, ${r.color} 0 46%, ${r.stripe} 54% 100%)` : r.color}"></i>`;
    const m = ctx.openModal(`<div class="confirm-body promote-body">
      <button type="button" class="modal-x" data-close-modal aria-label="关闭">×</button>
      <div class="eyebrow gold">PROMOTION EXAM · 승급</div>
      <h3>完成晋升考核？</h3>
      <div class="promote-duel">${sw(cur)}<span>→</span>${sw(next)}</div>
      <p>通过九科考核，游戏内腰带将从 <b>${esc(rankShort(cur))}</b> 晋升为 <b>${esc(rankShort(next))}</b>。</p>
      <p class="promote-sub">晋升后下一阶段考核目标：${esc(nextGoalInfo(RANKS[progress.rankIndex + 2]).text)}。</p>
      <div class="confirm-actions">
        <button type="button" class="btn btn-soft" data-close-modal data-sfx="back">再等等</button>
        <button type="button" class="btn btn-primary" id="btn-confirm-promote" data-sfx="select">确认晋升</button>
      </div>
    </div>`, { className: 'confirm-modal' });
    const btn = m && m.card.querySelector('#btn-confirm-promote');
    if (btn) btn.addEventListener('click', () => {
      const r = progress.promote();
      if (!r) { ctx.closeModal(true); return; }
      ctx.refreshTopbar();
      audio.fanfare();
      try { dojang.setBelt(progress.currentBelt()); } catch (e) { /* ignore */ }
      ctx.closeModal(true);
      renderHome();
      showPromoteCelebration(r);
    }, { once: true });
  }

  function showPromoteCelebration(r) {
    const sw = `<i class="rk-swatch xl" style="background:${r.stripe ? `linear-gradient(135deg, ${r.color} 0 46%, ${r.stripe} 54% 100%)` : r.color}"></i>`;
    const ng = nextGoalInfo(RANKS[progress.rankIndex + 1]);
    const body = r.kind === 'dan'
      ? (ng.top
        ? `恭喜进入黑带 <b>${r.dan} 段</b>（游戏内段位）。已达黑带九段 · 游戏内最高段位，继续自由训练或复盘。`
        : `恭喜进入黑带 <b>${r.dan} 段</b>（游戏内段位）。下一段位品势：<b>${esc(ng.formName)}</b>。`)
      : `当前游戏腰带：<b>${esc(rankShort(r))}</b>。下一目标：<b>${esc(ng.short)}</b>。`;
    const m = ctx.openModal(`<div class="confirm-body promote-body celebrate">
      <button type="button" class="modal-x" data-close-modal aria-label="关闭">×</button>
      <div class="eyebrow gold">RANK UP · 승급</div>
      <div class="promote-swatch">${sw}</div>
      <h3>晋升成功 · ${esc(rankShort(r))}</h3>
      <p>${body}</p>
      <p class="promote-sub">这是游戏内进度记录，不是国技院或任何组织的官方级位/段位证书。</p>
      <div class="confirm-actions"><button type="button" class="btn btn-primary" data-close-modal data-sfx="select">继续修行</button></div>
    </div>`, { className: 'confirm-modal' });
    if (m) { /* modal */ }
  }

  // ============================================================ EVENTS ===
  const onRootClick = (e) => {
    if (handleSpeechClick(e.target)) return;
    const ex = e.target.closest('[data-exam]');
    if (ex) {
      const id = ex.dataset.exam;
      if (id === 'theory' || id === 'etiquette') openQuiz(id, true);
      else startDrill(id, true);
      return;
    }
    const fr = e.target.closest('[data-free]');
    if (fr) {
      const id = fr.dataset.free;
      if (id === 'theory' || id === 'etiquette') openQuiz(id, false);
      else startDrill(id, false);
      return;
    }
    const pr = e.target.closest('[data-promote]');
    if (pr) { openPromote(); return; }
    const d = e.target.closest('[data-drill]');
    if (d && state === 'drill' && S) {
      const k = d.dataset.drill;
      if (k === 'quit') quitDrill();
      else if (k === 'start') startRun();
      else if (k === 'retry') {
        const kind = S.kind, exam = S.exam;
        S = null;
        startDrill(kind, exam);
      }
      return;
    }
  };

  const onRootPointerDown = (e) => {
    const k = e.target.closest('[data-key]');
    if (!k || state !== 'drill' || !S) return;
    e.preventDefault();
    onDrillKey(normKey(k.dataset.key));
  };

  const onKeyDown = (e) => {
    if (ctx.modalOpen()) return;
    if (state !== 'drill' || !S) return;
    if (e.code === 'Escape') { e.preventDefault(); quitDrill(); return; }
    if (S.phase === 'intro') {
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startRun(); }
      return;
    }
    if (S.phase === 'done') {
      if (e.code === 'Enter') { e.preventDefault(); const kind = S.kind, exam = S.exam; S = null; startDrill(kind, exam); }
      return;
    }
    if (S.phase !== 'run' || e.repeat) return;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') e.preventDefault();
    onDrillKey(normKey(e.code));
  };

  function onDrillKey(code) {
    if (!S) return;
    if (S.phase === 'intro' && code === 'Enter') { startRun(); return; }
    if (S.phase !== 'run') return;
    if (S.kind === 'kick' || S.kind === 'step' || S.kind === 'guard') handleCueKey(code);
    else if (S.kind === 'flex') handleFlexKey(code);
    else if (S.kind === 'fitness') handleFitnessKey(code);
  }

  // ------------------------------------------------------------ frame loop ---
  function frame(dt) {
    if (state !== 'drill' || !S) return;
    if (document.hidden) return;
    const d = Math.min(dt, 0.06);
    if (S.phase === 'pre' || S.phase === 'intro' || S.phase === 'done') {
      if (S.phase === 'pre') {
        S.pre -= d;
        const n = Math.max(1, Math.ceil(S.pre / 0.8));
        const el = els.stage && els.stage.querySelector('#pre-num');
        if (el && el.textContent !== String(n)) { el.textContent = String(n); audio.tick(false); }
        if (S.pre <= 0) {
          S.phase = 'run';
          onRunStart();
        }
      }
      return;
    }
    S.t += d;
    if (S.kind === 'kick' || S.kind === 'step' || S.kind === 'guard') tickCue(d);
    else if (S.kind === 'flex') tickFlex(d);
    else if (S.kind === 'fitness') tickFitness(d);
  }

  root.addEventListener('click', onRootClick);
  root.addEventListener('pointerdown', onRootPointerDown);
  window.addEventListener('keydown', onKeyDown);
  const unsubFrame = ctx.onFrame(frame);

  renderHome();

  return {
    unmount() {
      unsubFrame && unsubFrame();
      stopKoreanSpeech();
      root.removeEventListener('click', onRootClick);
      root.removeEventListener('pointerdown', onRootPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      try { audio.stopBeat(); } catch (e) { /* ignore */ }
      S = null; quiz = null; state = 'home';
    },
  };
}
