// Rules hall — WT 2026-06 competition rules, weight classes, sources & the 13-question quiz.
import { RULE_SOURCES, RULE_SECTIONS, WEIGHT_TABLE, QUIZ, RULES_META } from '../data/rules.js';
import { shuffleQuestion } from '../data/curriculum.js';
import { progress } from '../game/progress.js';
import { audio } from '../game/audio.js';
import { esc } from './dom.js';

const LETTERS = ['A', 'B', 'C', 'D'];

function ruleCardHTML(it) {
  return `<article class="rule-card">
    <div class="rc-top"><span class="rc-art">${esc(it.art)}</span><h4>${esc(it.title)}</h4></div>
    ${it.table ? `<div class="rc-table">${it.table.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
    <p class="rc-body">${esc(it.body)}</p>
    ${it.note ? `<div class="rc-note"><b>披露</b>${esc(it.note)}</div>` : ''}
    <div class="rc-src">出处：${esc(it.source)}</div>
    ${it.ref ? `<div class="rc-ref">原文定位：${esc(it.ref)}</div>` : ''}
  </article>`;
}

function weightCardHTML(title, sub, table) {
  const row = (label, cls, arr) => `<div class="wg-row"><span class="wg-gender ${cls}">${label}</span><div class="wg-chips">${arr.map((v) => `<span class="wg-chip${v.startsWith('+') ? ' plus' : ''}">${esc(v)} kg</span>`).join('')}</div></div>`;
  return `<div class="weight-card">
    <div class="wc-head"><h4>${esc(title)}</h4><span>${esc(sub)}</span></div>
    ${row('男子', 'men', table.men)}
    ${row('女子', 'women', table.women)}
  </div>`;
}

export function mountRules(root, ctx) {
  ctx.showDojang({ mode: 'home' });
  let sec = 'all';
  let answered = null;
  let finished = false;
  // Per-question latest result keyed by qid: re-answering the same question
  // overwrites its entry instead of stacking, so the round score is deduped.
  let session = new Map();
  // Options are shuffled per visit (shared Fisher–Yates helper) so the answer
  // letter never leaks from the static data order.
  let shown = QUIZ.map((q) => shuffleQuestion(q));
  const sessionSummary = () => {
    const entries = [...session.entries()];
    const correctN = entries.filter(([, ok]) => ok).length;
    const wrongList = entries.filter(([, ok]) => !ok).map(([id]) => QUIZ.find((q) => q.id === id)).filter(Boolean);
    return { correctN, wrongList };
  };

  const masteredNow = () => Object.keys(progress.state.quiz.correct).length;
  const firstUnmastered = () => {
    const set = new Set(Object.keys(progress.state.quiz.correct));
    const i = QUIZ.findIndex((q) => !set.has(q.id));
    return i < 0 ? 0 : i;
  };
  let qi = firstUnmastered();

  root.innerHTML = `
  <div class="page rules-page">
    <header class="page-head reveal">
      <div class="eyebrow">COMPETITION RULES · WT 2026-06 · POOMSAE 2024-09</div>
      <h2 class="page-title">规则馆</h2>
      <p class="page-sub">把世界跆拳道（World Taekwondo）竞赛与解释（2026-06-01 生效）和 WT 品势规则（2024-09-30 生效）拆成能查、能练的条款卡，再用 13 道判罚情境题检验自己。</p>
      <div class="page-meta-row">
        <span class="pill gold">规则版本 <b>${esc(RULES_META.rulesVersion)}</b></span>
        <span class="pill">品势规则 <b>${esc(RULES_META.poomsaeVersion)}</b></span>
        <span class="pill">复核日期 <b>${esc(RULES_META.reviewedAt)}</b></span>
        <span class="pill">条款 <b>${RULE_SECTIONS.reduce((n, s) => n + s.items.length, 0)}</b> 张</span>
        <span class="pill">体重级别表 · 世锦赛 8 级 / 奥运 4 级</span>
        <span class="pill">判罚情境 <b>${QUIZ.length}</b> 题</span>
      </div>
    </header>

    <div class="sec-pills reveal" id="sec-pills" role="tablist" aria-label="规则分类"></div>
    <div id="rules-content"></div>

    <section class="quiz-sec" id="quiz">
      <div class="quiz-head">
        <div>
          <div class="eyebrow">SCENARIO QUIZ · 판정 퀴즈</div>
          <h3>判罚情境挑战</h3>
          <p>每题对应一条 2026-06 规则或品势规则；答对即掌握，首次掌握 +15 XP。</p>
        </div>
        <div class="quiz-mastery">
          <div class="qm-num"><b id="qm-count">${masteredNow()}</b><span>/ ${QUIZ.length}</span></div>
          <div class="qm-right"><span>已掌握</span><div class="bar gold"><i id="qm-bar" style="width:${Math.round((masteredNow() / QUIZ.length) * 100)}%"></i></div></div>
        </div>
      </div>
      <div class="quiz-dots" id="quiz-dots"></div>
      <div id="quiz-body"></div>
    </section>

    <footer class="page-foot">
      <p>以上条款为规则摘要转述，并非逐字原文；正式比赛、教练员与裁判员考试请以 World Taekwondo 官方原文为准。本作非 World Taekwondo 或国技院官方产品。</p>
    </footer>
  </div>`;

  const pillsEl = root.querySelector('#sec-pills');
  const contentEl = root.querySelector('#rules-content');
  const qbEl = root.querySelector('#quiz-body');
  const dotsEl = root.querySelector('#quiz-dots');
  const qmCount = root.querySelector('#qm-count');
  const qmBar = root.querySelector('#qm-bar');

  // ------------------------------------------------------------- sections ---
  function renderPills() {
    const list = [{ id: 'all', title: '全部条款', icon: '卷' }, ...RULE_SECTIONS];
    pillsEl.innerHTML = list.map((s) => `<button type="button" role="tab" class="sec-pill${sec === s.id ? ' on' : ''}" data-sec="${s.id}" aria-selected="${sec === s.id}" data-sfx="ui">
      <span class="sp-ico">${s.icon}</span><b>${esc(s.title)}</b><em>${esc(s.sub || 'ALL')}</em>
    </button>`).join('');
  }
  function disclosureHTML() {
    return `<section class="rule-sec disclosure-sec">
      <div class="sec-head"><h3>原文冲突与口径披露</h3><p>发稿前的自查结果，一并列出便于核对</p></div>
      <div class="disc-grid">
        <article class="disc-card warn">
          <b>PTG 分差条款的原文冲突</b>
          <p>同一份 WT 2026-06 规则中，Explanation #3 写明：常规赛制 20 分差、三局两胜制单局 15 分差；但第 48 页 Explanation #8(ii) 仍残留「单局 12 分差」的旧版表述。本作：常规赛制采用 20 分，三局两胜制描述与测验采用 15 分，并保留此冲突说明。</p>
        </article>
        <article class="disc-card">
          <b>赛制口径：常规赛制 vs 三局两胜制</b>
          <p>2026-06 规则同时列出两套体系。常规赛制（本作实战模式所实现）：3 局 × 2 分钟、总分相加（PTF）、三局平进 1 分钟黄金局（前三局得分清零）、20 分差 PTG、累计 10 次 Gam-jeom 判 PUN。三局两胜制（本作未实现逐局流程）：按获胜局数定胜负、单局平按第 15.5 条优势判定、单局 15 分差 PTG、单局 5 次 Gam-jeom 该局负。模拟器仅覆盖常规赛制。</p>
        </article>
        <article class="disc-card">
          <b>品势评分来源与核对程度</b>
          <p>品势评分（准确性 4.0 + 表现力 6.0；自由品势 技术 6.0 + 表现力 4.0）依据 WT Poomsae Competition Rules（2024-09-30 生效）的 Taekwondo Compendium 转载页面，并与 Paak、Taekwondoking 等公开摘要交叉核对；未与官方原 PDF 逐字比对。</p>
        </article>
        <article class="disc-card">
          <b>实战模拟：已实现与未实现</b>
          <p>已实现：拳 1 / 踢躯干 2 / 踢头 3、<b>转身踢躯干 4（后踢）</b>、转身踢头 6（旋风踢 / 后旋踢）；出界与消极判罚、最后 10 秒加重、10 次 PUN、20 分差 PTG、黄金局及其优势判定顺序。<b>未实现</b>：三局两胜制逐局流程、击打力度（PSS）、倒地 / 举腿阻挡 / 抓抱等其余禁止行为、教练黄牌与 IVR。三线格挡（上 / 中 / 下）、精准格挡窗口 0.16 秒、步法闪避规则、体力、晃动、12 招 / 9 步法、连招取消窗口、射程与 AI 参数（含 LV.1 出手精度 accuracy）均为本作可玩性设计，不是 WT 竞赛规则；上段线 = 头、中段线 = 躯干、下段线 = 前踢 / 推踢（真实竞技中躯干以下不计分），后旋踢可破普通格挡，均为游戏化映射。</p>
        </article>
        <article class="disc-card">
          <b>腰带、考级与品势口径</b>
          <p>腰带采用常见的 10 级 + 9 段体系：白带（10 级）→ 白黄（9 级）→ 黄带（8 级）→ 黄绿（7 级）→ 绿带（6 级）→ 绿蓝（5 级）→ 蓝带（4 级）→ 蓝红（3 级）→ 红带（2 级）→ 红黑（1 级）→ 黑带 1–9 段；色带方案并非国技院强制统一标准，游戏内腰带、XP 与考级不代表官方段位。品势含太极 1–8 章与高级品势 9 套（高丽 ~ 一如）；9 级无正式太极品势，考级以基本动作为主。高级品势 3D 演示为原地动作序列近似，未包含走位方向与转向；考级的理论、柔韧、体能、礼仪、实战为游戏内模拟或知识题，不测量真实身体条件。品势评分、考级得分与实战判定均为训练参考，非官方裁判评分。</p>
        </article>
      </div>
    </section>`;
  }
  function sourcesHTML() {
    return `<section class="rule-sec sources-sec">
      <div class="sec-head"><h3>依据来源</h3><p>规则馆数据均标注到条款</p></div>
      <ul class="source-list">
        ${RULE_SOURCES.map((s) => `<li><b>${esc(s.label)}</b><span>${esc(s.date)} · 版本 ${esc(s.version)} · 复核 ${esc(s.reviewedAt)}</span><code>${esc(s.file)}</code></li>`).join('')}
      </ul>
      <p class="k-note">品势动作顺序、站姿与术语另经 Snapkick、Lehigh Valley TKD、taekwondo-ai.com、Taekwondo Wiki 等公开文字资料交叉整理；存在口径差异处在对应页面标明（如太极七章 25 动、太极八章按 24 动版本）。</p>
    </section>`;
  }
  function renderSections() {
    let html = '';
    const secs = sec === 'all' ? RULE_SECTIONS : RULE_SECTIONS.filter((s) => s.id === sec);
    for (const s of secs) {
      html += `<section class="rule-sec" id="sec-${s.id}">
        <div class="sec-head">
          <span class="sec-ico">${s.icon}</span>
          <div><h3>${esc(s.title)} <em>${esc(s.sub)}</em></h3><p>${s.items.length} 条 · 依据 WT 规则原文摘要</p></div>
        </div>
        <div class="rule-grid">${s.items.map(ruleCardHTML).join('')}</div>
      </section>`;
    }
    if (sec === 'all' || sec === 'format') {
      html += `<section class="rule-sec">
        <div class="sec-head"><span class="sec-ico">重</span><div><h3>体重级别 <em>WEIGHT CATEGORIES</em></h3><p>WT Rules 2026-06 · Art. 5</p></div></div>
        <div class="weight-grid">
          ${weightCardHTML('世锦赛体重级别（8 级）', 'Art. 5.1', WEIGHT_TABLE.wc8)}
          ${weightCardHTML('奥运体重级别（4 级）', 'Art. 5.2', WEIGHT_TABLE.olympic)}
        </div>
        <p class="k-note">另设 6 级体系：男子 -54 / -60 / -67 / -74 / -82 / +82；女子 -46 / -51 / -57 / -63 / -70 / +70（Art. 5.1）。</p>
      </section>`;
    }
    if (sec === 'all') html += disclosureHTML() + sourcesHTML();
    contentEl.innerHTML = html;
  }

  // ----------------------------------------------------------------- quiz ---
  function renderDots() {
    const mastered = new Set(Object.keys(progress.state.quiz.correct));
    dotsEl.innerHTML = QUIZ.map((q, i) => {
      const cls = ['qdot'];
      if (mastered.has(q.id)) cls.push('ok');
      if (!finished && i === qi) cls.push('cur');
      return `<button type="button" class="${cls.join(' ')}" data-qjump="${i}" title="第 ${i + 1} 题${mastered.has(q.id) ? ' · 已掌握' : ''}" data-sfx="ui">${i + 1}</button>`;
    }).join('');
  }
  function quizBodyHTML() {
    if (finished) {
      const n = QUIZ.length;
      const { correctN, wrongList } = sessionSummary();
      return `<div class="quiz-summary glass">
        <div class="qs-score"><b>${correctN}</b><span>/ ${n}</span></div>
        <h4>本轮完成 · 答对 ${correctN} / ${n} 题</h4>
        <p>累计已掌握 ${masteredNow()} / ${n} 题（同一题多次答对只计一次）。</p>
        ${wrongList.length ? `<div class="qs-wrong"><b>本轮答错的题</b><ul>${wrongList.map((q) => `<li>${esc(q.q)}</li>`).join('')}</ul></div>` : '<div class="qs-perfect">全部答对 · 判罚规则已经拿捏住了。</div>'}
        <div class="qs-actions">
          <button type="button" class="btn btn-primary" data-quiz="restart" data-sfx="select">再挑战一轮</button>
          <button type="button" class="btn btn-text" data-quiz="back" data-sfx="back">返回题号列表</button>
        </div>
      </div>`;
    }
    const q = shown[qi];
    const isRight = answered === q.answer;
    return `<div class="quiz-card glass">
      <div class="q-top">
        <span class="q-tag">${esc(q.tag)}</span>
        <span class="q-idx">第 ${qi + 1} / ${QUIZ.length} 题</span>
      </div>
      <h3 class="q-text">${esc(q.q)}</h3>
      <div class="q-opts">
        ${q.options.map((opt, i) => {
          let cls = '';
          if (answered !== null) {
            if (i === q.answer) cls = 'correct';
            else if (i === answered) cls = 'wrong';
            else cls = 'dim';
          }
          return `<button type="button" class="q-opt ${cls}" data-opt="${i}" ${answered !== null ? 'disabled' : ''} data-sfx="ui"><i>${LETTERS[i]}</i><span>${esc(opt)}</span></button>`;
        }).join('')}
      </div>
      ${answered !== null ? `<div class="q-explain ${isRight ? 'ok' : 'bad'}">
        <div class="q-res">${isRight ? '✓ 回答正确' : '✕ 回答错误'}　·　正确答案 ${LETTERS[q.answer]}</div>
        <p>${esc(q.explain)}</p>
        <div class="q-ref">出处：${esc(q.ref)}（版本 ${esc(q.rulesVersion)} · 复核 ${esc(q.reviewedAt)}）</div>
        <div class="q-actions">
          <button type="button" class="btn btn-primary" data-quiz="next" data-sfx="select">${qi === QUIZ.length - 1 ? '查看本轮结果' : '下一题'} <span class="arr">→</span></button>
        </div>
      </div>` : '<p class="q-hint">选择一个选项后立即判定并显示规则依据。</p>'}
    </div>`;
  }
  function refreshMastery() {
    const n = masteredNow();
    if (qmCount) qmCount.textContent = String(n);
    if (qmBar) qmBar.style.width = `${Math.round((n / QUIZ.length) * 100)}%`;
  }
  function renderQuiz() {
    renderDots();
    qbEl.innerHTML = quizBodyHTML();
    refreshMastery();
  }

  // ------------------------------------------------------------ listeners ---
  const onClick = (e) => {
    const pill = e.target.closest('[data-sec]');
    if (pill) {
      sec = pill.dataset.sec;
      renderPills();
      renderSections();
      return;
    }
    const dot = e.target.closest('[data-qjump]');
    if (dot) {
      qi = Number(dot.dataset.qjump);
      answered = null;
      finished = false;
      renderQuiz();
      qbEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    const opt = e.target.closest('[data-opt]');
    if (opt) {
      if (answered !== null) return;
      const q = shown[qi];
      const choice = Number(opt.dataset.opt);
      answered = choice;
      const correct = choice === q.answer;
      const had = !!progress.state.quiz.correct[q.id];
      if (correct) {
        audio.perfect();
      } else {
        audio.error();
      }
      session.set(q.id, correct);
      progress.recordQuiz(q.id, correct);
      if (correct && !had) {
        progress.addXp(15);
        ctx.refreshTopbar();
        ctx.toast('掌握 +1 · 获得 15 XP', { kind: 'good', dur: 1800 });
      }
      renderQuiz();
      return;
    }
    const qbtn = e.target.closest('[data-quiz]');
    if (qbtn) {
      const act = qbtn.dataset.quiz;
      if (act === 'next') {
        if (qi >= QUIZ.length - 1) { finished = true; answered = null; }
        else { qi++; answered = null; }
        renderQuiz();
        qbEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else if (act === 'restart') {
        qi = firstUnmastered();
        answered = null; finished = false;
        session = new Map();
        shown = QUIZ.map((q) => shuffleQuestion(q));
        renderQuiz();
      } else if (act === 'back') {
        finished = false; answered = null;
        renderQuiz();
      }
    }
  };
  root.addEventListener('click', onClick);

  renderPills();
  renderSections();
  renderQuiz();

  return {
    unmount() {
      root.removeEventListener('click', onClick);
    },
  };
}
