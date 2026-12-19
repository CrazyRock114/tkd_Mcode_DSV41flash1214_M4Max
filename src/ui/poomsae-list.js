// Poomsae library — 基本动作 + 八套太极（逐动拆解 / 走位示意）+ 九套黑带品势（原位序列 3D 演示）.
import { ALL_FORMS, TAEGEUK_FORMS, BASIC_FORM, YUDANJA, YUDANJA_FORMS } from '../data/poomsae.js';
import { progress } from '../game/progress.js';
import { esc, starStr } from './dom.js';
import { kukkiwonVideoCardHTML } from './kukkiwon-video.js';

function yudanjaModalHTML(y) {
  return `
  <div class="yd-modal-body">
    <button type="button" class="modal-x" data-close-modal aria-label="关闭">×</button>
    <div class="eyebrow">YUDANJA POOMSAE · 유단자 품새</div>
    <div class="yd-modal-head">
      <div class="yd-hanja">${esc(y.hanja)}</div>
      <div>
        <h3>${esc(y.name)} <span class="ko">${esc(y.ko)}</span></h3>
        <div class="yd-meta"><span class="pill gold sm">${esc(y.dan)}</span><span class="pill sm">${esc(y.moves)}</span><span class="pill sm">气合 ${esc(y.kihap)}</span></div>
      </div>
    </div>
    <div class="yd-symbol">象征 · ${esc(y.symbol)}</div>
    <p class="yd-meaning">${esc(y.meaning)}</p>
    ${kukkiwonVideoCardHTML(y)}
    <p class="yd-note">知识卡说明：九套黑带品势（高丽 — 一如）的动作序列依据公开品势动作表整理，现已提供<b>原位 3D 序列演示与节奏演武</b>：因公开资料未给出完整走位方向与转向角度，3D 演示为<b>原地示范、近似序列</b>（不含走位与转向），部分手侧与复合技术为近似替代；不是国技院官方动作标准影像。</p>
    <div class="yd-modal-actions">
      <a class="btn btn-primary btn-sm" href="#/poomsae/${y.id}/teach" data-close-modal data-sfx="select">进入 3D 序列教学</a>
      <a class="btn btn-gold-soft btn-sm" href="#/poomsae/${y.id}/rhythm" data-close-modal data-sfx="select">节奏演武</a>
    </div>
  </div>`;
}

export function mountPoomsaeList(root, ctx) {
  ctx.showDojang({ mode: 'home' });
  const formTotal = ALL_FORMS.reduce((n, f) => n + f.counts.length, 0);
  const totalLearned = ALL_FORMS.reduce((n, f) => n + progress.learnedCount(f.id), 0);
  const mastered = ALL_FORMS.filter((f) => progress.state.poomsae[f.id]).length;
  const basicLearned = BASIC_FORM.counts.filter((_, i) => (progress.state.learn[BASIC_FORM.id] || []).includes(i)).length;

  const card = (f, i) => {
    const rec = progress.state.poomsae[f.id];
    const learned = progress.learnedCount(f.id);
    const total = f.counts.length;
    const pct = Math.round((learned / total) * 100);
    const kihaps = f.counts.filter((c) => c.kihap).length;
    const idxTxt = f.basic ? '入门' : `第${'一二三四五六七八'[i - 1]}章`;
    return `
    <article class="form-card reveal${f.basic ? ' form-basic' : ''}" style="--d:${(0.04 + i * 0.04).toFixed(2)}s" data-href="#/poomsae/${f.id}/teach" data-sfx="select" tabindex="0" role="link" aria-label="${esc(f.name)}，${esc(f.grade)}">
      <div class="fc-top">
        <div class="fc-trigram" aria-hidden="true">${f.trigram}</div>
        <div class="fc-index">${idxTxt}</div>
        <div class="fc-grade">${esc(f.grade)}</div>
      </div>
      <div class="fc-names">
        <h3>${esc(f.name)}</h3>
        <span class="fc-ko">${esc(f.ko)}</span>
        <span class="fc-hanja">${esc(f.hanja)}</span>
      </div>
      <div class="fc-tri">${esc(f.trigramName)}${f.basic ? ' · 非官方品势' : ''}</div>
      <p class="fc-meaning">${esc(f.meaning)}</p>
      <div class="fc-meta">
        <span>${total} 动</span><i>·</i><span>气合 ×${kihaps}</span><i>·</i><span>${esc(f.line)}</span>
      </div>
      <div class="fc-learn">
        <div class="fc-learn-row"><span>拆解进度</span><b>${learned} / ${total}</b></div>
        <div class="bar"><i style="width:${pct}%"></i></div>
      </div>
      <div class="fc-record">
        ${rec
          ? `<span class="grade-badge g-${esc(rec.grade)}">${esc(rec.grade)}</span><span class="rec-score">${rec.best.toFixed(2)}</span><span class="stars">${starStr(rec.stars)}</span><span class="rec-plays">演武 ${rec.plays} 次</span>`
          : `<span class="fc-noscore">尚无演武成绩 · 最高 10.00</span>`}
      </div>
      <div class="fc-actions">
        <button type="button" class="btn btn-soft btn-sm" data-go="#/poomsae/${f.id}/teach" data-sfx="select">教学演示</button>
        <button type="button" class="btn btn-gold-soft btn-sm" data-go="#/poomsae/${f.id}/rhythm" data-sfx="select">节奏演武</button>
      </div>
    </article>`;
  };

  const yCard = (f, i) => {
    const rec = progress.state.poomsae[f.id];
    const learned = progress.learnedCount(f.id);
    const total = f.counts.length;
    const pct = Math.round((learned / total) * 100);
    return `
    <article class="form-card form-yudanja reveal" style="--d:${(0.04 + i * 0.04).toFixed(2)}s" data-href="#/poomsae/${f.id}/teach" data-sfx="select" tabindex="0" role="link" aria-label="${esc(f.name)}，${esc(f.grade)}">
      <div class="fc-top">
        <div class="fc-trigram yud" aria-hidden="true">${esc(f.hanja)}</div>
        <div class="fc-index">${esc(f.dan)}</div>
        <div class="fc-grade yud">${esc(f.grade)}</div>
      </div>
      <div class="fc-names">
        <h3>${esc(f.name)}</h3>
        <span class="fc-ko">${esc(f.ko)}</span>
        <span class="fc-hanja">${esc(f.hanja)}</span>
      </div>
      <div class="fc-tri">演武线 ${esc(f.line)} · 原位序列</div>
      <p class="fc-meaning">${esc(f.meaning)}</p>
      <div class="fc-meta">
        <span>${total} 动</span><i>·</i><span>气合 ×${f.kihapCount ?? f.counts.filter((c) => c.kihap).length}</span><i>·</i><span>原位 3D 序列</span>
      </div>
      <div class="fc-learn">
        <div class="fc-learn-row"><span>拆解进度</span><b>${learned} / ${total}</b></div>
        <div class="bar"><i style="width:${pct}%"></i></div>
      </div>
      <div class="fc-record">
        ${rec
          ? `<span class="grade-badge g-${esc(rec.grade)}">${esc(rec.grade)}</span><span class="rec-score">${rec.best.toFixed(2)}</span><span class="stars">${starStr(rec.stars)}</span><span class="rec-plays">演武 ${rec.plays} 次</span>`
          : `<span class="fc-noscore">尚无演武成绩 · 最高 10.00</span>`}
      </div>
      <div class="fc-actions">
        <button type="button" class="btn btn-soft btn-sm" data-go="#/poomsae/${f.id}/teach" data-sfx="select">3D 序列教学</button>
        <button type="button" class="btn btn-gold-soft btn-sm" data-go="#/poomsae/${f.id}/rhythm" data-sfx="select">节奏演武</button>
        <button type="button" class="btn btn-text btn-sm" data-yd="${f.id}" data-sfx="ui">知识卡</button>
      </div>
    </article>`;
  };

  root.innerHTML = `
  <div class="page poomsae-page">
    <header class="page-head reveal">
      <div class="eyebrow">POOMSAE · 기본동작 · 태극 1–8장 · 유단자 9套</div>
      <h2 class="page-title">品势修行</h2>
      <p class="page-sub">从基本动作与八套太极品势，到黑带九套（高丽～一如），共 ${ALL_FORMS.length} 套 ${formTotal} 个动作。太极与基本动作提供逐动 3D 拆解、走位示意与四轨节奏演武；黑带品势提供原位序列 3D 演示、知识卡与节奏演武。</p>
      <div class="page-meta-row">
        <span class="pill gold">已演武 <b>${mastered}</b> / ${ALL_FORMS.length} 套</span>
        <span class="pill">已拆解动作 <b>${totalLearned}</b> / ${formTotal}</span>
        <span class="pill">基本动作已拆解 <b>${basicLearned}</b> / ${BASIC_FORM.counts.length}</span>
        <span class="pill muted">动作依据公开品势资料交叉整理 · 详见页脚</span>
      </div>
    </header>

    <section>
      <div class="sec-head">
        <h3>基本动作与太极品势 <span class="ko">기본동작 · 태극 1–8장</span></h3>
        <p>${BASIC_FORM.counts.length} 动入门组合 + 八套太极共 ${TAEGEUK_FORMS.reduce((n, f) => n + f.counts.length, 0)} 动 · 逐动 3D 拆解与走位示意（示意，非比例尺）</p>
      </div>
      <div class="forms-grid">
        ${card(BASIC_FORM, 0)}
        ${TAEGEUK_FORMS.map((f, i) => card(f, i + 1)).join('')}
      </div>
    </section>

    <section class="yudanja-sec">
      <div class="sec-head">
        <h3>黑带品势 <span class="ko">유단자 품새 · 高丽 — 一如</span></h3>
        <p>九套黑带品势 · 原位序列 3D 演示与节奏演武（未含走位方向与转向，部分手侧/复合技术为近似替代）</p>
      </div>
      <div class="forms-grid yudanja-grid">
        ${YUDANJA_FORMS.map((f, i) => yCard(f, i)).join('')}
      </div>
    </section>

    <footer class="page-foot">
      <p>动作顺序、站姿、手法与腿法依据国技院公开品势资料及多方文字资料交叉整理（Snapkick、Lehigh Valley TKD、taekwondo-ai、Taekwondo Wiki 等）。太极八章按 24 动版本呈现（部分流派细分 27 动）；「基本动作」为入门教学组合、非官方品势；黑带品势 3D 序列为原位近似（公开动作表未给出完整走位/转向），部分手侧根据站姿文字推导。</p>
      <p>本作非国技院（Kukkiwon）或 World Taekwondo 官方产品。</p>
    </footer>
  </div>`;

  const openYd = (id) => {
    const y = YUDANJA.find((v) => v.id === id);
    if (y) ctx.openModal(yudanjaModalHTML(y), { className: 'yd-modal', closable: true });
  };

  const onClick = (e) => {
    const goEl = e.target.closest('[data-go]');
    if (goEl) { e.stopPropagation(); ctx.go(goEl.getAttribute('data-go')); return; }
    const yd = e.target.closest('[data-yd]');
    if (yd) { e.stopPropagation(); openYd(yd.getAttribute('data-yd')); return; }
    const cardEl = e.target.closest('.form-card[data-href]');
    if (cardEl) ctx.go(cardEl.getAttribute('data-href'));
  };
  const onKey = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const cardEl = e.target.closest && e.target.closest('.form-card[data-href]');
    if (cardEl && e.target === cardEl) { e.preventDefault(); ctx.go(cardEl.getAttribute('data-href')); }
  };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  return {
    unmount() {
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKey);
    },
  };
}
