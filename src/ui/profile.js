// Profile / "我的道场" — rank ladder (10 geup + 9 dan), exam progress, poomsae records, sparring record, quiz mastery, settings.
import { ALL_FORMS } from '../data/poomsae.js';
import { QUIZ } from '../data/rules.js';
import { RANKS, SUBJECTS, SUBJECT_BY_ID, rankShort } from '../data/ranks.js';
import { progress, SUBJECT_IDS } from '../game/progress.js';
import { METHODS } from '../game/kyorugi.js';
import { buildCertificate } from '../game/certificate.js';
import { audio } from '../game/audio.js';
import { QUALITY_MODES } from '../engine/quality.js';
import { esc, starStr } from './dom.js';

const swatchStyle = (r) => (r.stripe
  ? `background:linear-gradient(135deg, ${r.color} 0 46%, ${r.stripe} 54% 100%)`
  : `background:${r.color}`);

export function mountProfile(root, ctx) {
  ctx.showDojang({ mode: 'home' });

  function nextGoals(learned, formTotal, quizMastered) {
    const goals = [];
    const info = progress.examInfo();
    if (!info.isTop) {
      const first = SUBJECT_IDS.find((id) => !(info.subjects[id] && info.subjects[id].passed));
      if (first) {
        const sub = SUBJECT_BY_ID[first];
        goals.push({ text: `考级：${sub.zh}（目标 ${rankShort(info.next)}）`, sub: `九科已通过 ${info.done} / ${info.total} · 点击前往训练考级`, href: '#/train', sfx: 'select' });
      } else {
        goals.push({ text: `九科全部通过，完成晋升考核 → ${rankShort(info.next)}`, sub: '在训练考级页面点击「完成晋升考核」', href: '#/train', sfx: 'select' });
      }
    }
    const noRec = ALL_FORMS.find((f) => !progress.state.poomsae[f.id]);
    if (noRec && goals.length < 3) goals.push({ text: `在节奏演武中完成《${noRec.name}》`, sub: '听完鼓点、踩准判定线', href: `#/poomsae/${noRec.id}/rhythm`, sfx: 'select' });
    if (learned < formTotal && goals.length < 3) goals.push({ text: `继续拆解动作（还差 ${formTotal - learned} 动）`, sub: '每拆解 1 动 +6 XP', href: '#/poomsae', sfx: 'select' });
    if (quizMastered < QUIZ.length && goals.length < 3) goals.push({ text: `规则测验还差 ${QUIZ.length - quizMastered} 题掌握`, sub: '首次答对 +15 XP', href: '#/rules', sfx: 'select' });
    const sp = progress.state.sparring;
    if (sp.wins + sp.losses === 0 && goals.length < 3) goals.push({ text: '登上赛台完成第一场实战', sub: '从道馆陪练开始，并可用复盘分析', href: '#/sparring', sfx: 'select' });
    if (!goals.length) goals.push({ text: '已达黑带九段 · 继续精进品势与实战复盘', sub: '回头把每套品势与实战细节打磨到极致', href: '#/poomsae', sfx: 'select' });
    return goals.slice(0, 3);
  }

  function render() {
    const st = progress.state;
    const xp = st.xp;
    const rank = progress.rankObj();
    const rIdx = progress.rankIndex;
    const info = progress.examInfo();
    const learned = ALL_FORMS.reduce((n, f) => n + progress.learnedCount(f.id), 0);
    const formTotal = ALL_FORMS.reduce((n, f) => n + f.counts.length, 0);
    const played = ALL_FORMS.filter((f) => st.poomsae[f.id]).length;
    const sMastered = ALL_FORMS.filter((f) => st.poomsae[f.id] && (st.poomsae[f.id].grade === 'S' || st.poomsae[f.id].grade === 'A')).length;
    const quizMastered = Object.keys(st.quiz.correct).length;
    const sp = st.sparring;
    const goals = nextGoals(learned, formTotal, quizMastered);
    const cert = buildCertificate(st);
    const daily = progress.dailyView();

    const certHTML = `<section class="cert-card glass reveal" style="--d:.08s" aria-label="游戏内成就证书（非官方段位）">
      <div class="cert-frame">
        <div class="cert-eyebrow">TAEGEUK ARENA · 游戏内成就证书</div>
        <h3 class="cert-title">游戏内成就 · 非官方段位</h3>
        <div class="cert-main">
          <div class="cert-swatch" style="${swatchStyle(rank)}" aria-hidden="true"></div>
          <div class="cert-rank">
            <b>${esc(cert.rankLabel)} <span class="kr">${esc(cert.rankKo)}</span></b>
            <span>游戏内第 ${cert.rankIdx + 1} / ${cert.ranksTotal} 级段 · ${cert.promotions} 次晋升 · ${cert.xp} XP</span>
          </div>
        </div>
        <p class="cert-body">本机游戏记录：已演武 ${cert.formsPlayed} / ${cert.formsTotal} 套品势 · 已拆解 ${cert.learned} 动 · 实战 ${cert.wins} 胜 ${cert.losses} 负 · 历史最大连击 ${cert.bestCombo}。</p>
        <div class="cert-foot">
          <span>编号 ${esc(cert.no)}</span>
          <span>签发 ${esc(cert.dateKey)}</span>
          <span>仅保存在本机浏览器</span>
        </div>
        <div class="cert-seal" aria-hidden="true">非官方</div>
      </div>
      <p class="cert-note">「${esc(cert.disclaimer)}」本卡是游戏内成就纪念卡，<b>不是国技院（Kukkiwon）或 World Taekwondo 颁发的段位 / 级位证书</b>，不具备任何官方效力。</p>
    </section>`;

    const dailyHTML = `<section class="daily-card glass reveal" style="--d:.12s" aria-label="每日任务">
      <div class="dc-head"><h3>每日任务 <span>DAILY · ${esc(daily.day)}</span></h3><span class="dc-note">本机时间 0 点重置 · 完成后可领取 XP（每项每日一次）</span></div>
      <ul class="daily-list">
        ${daily.tasks.map((t) => {
          const action = t.claimed
            ? '<span class="daily-ok">已领取</span>'
            : `<button type="button" class="btn btn-soft btn-sm" data-claim="${esc(t.id)}" ${t.done ? '' : 'disabled'} aria-label="领取每日任务奖励：${esc(t.zh)}（+${t.xp} XP）" data-sfx="select">领取 +${t.xp} XP</button>`;
          return `<li class="daily-item${t.done ? ' done' : ''}${t.claimed ? ' claimed' : ''}">
            <span class="daily-ico" aria-hidden="true">${t.done ? '✓' : '·'}</span>
            <div class="daily-txt"><b>${esc(t.zh)}</b><small>${esc(t.desc)}</small></div>
            <span class="daily-prog" aria-label="进度 ${t.count} / ${t.target}">${t.count} / ${t.target}</span>
            ${action}
          </li>`;
        }).join('')}
      </ul>
    </section>`;

    const ladder = RANKS.map((r, i) => `<div class="belt-step${i === rIdx ? ' on' : ''}${i < rIdx ? ' done' : ''}" title="${esc(rankShort(r))}">
      <i style="${swatchStyle(r)}"></i><span>${esc(rankShort(r))}</span><small>${i < rIdx ? '已获得' : i === rIdx ? '当前' : r.kind === 'dan' ? '段位' : '级位'}</small></div>`).join('');

    const recRows = ALL_FORMS.map((f) => {
      const rec = st.poomsae[f.id];
      const lr = progress.learnedCount(f.id);
      const tc = f.counts.length;
      const tri = f.trigram || f.hanja || '勢';
      return `<a class="rec-row${f.yudanja ? ' rec-y' : ''}" href="#/poomsae/${f.id}/teach" data-sfx="ui">
        <span class="rr-tri">${esc(tri)}</span>
        <span class="rr-name"><b>${esc(f.name)}</b><small>${esc(f.ko)} · ${esc(f.grade)}${f.sequence ? ' · 原位序列' : ''}</small></span>
        <span class="rr-score">${rec
          ? `<span class="grade-badge g-${esc(rec.grade)}">${esc(rec.grade)}</span><b>${rec.best.toFixed(2)}</b><i class="stars">${starStr(rec.stars)}</i>`
          : '<em class="rr-none">—</em>'}</span>
        <span class="rr-plays">${rec ? `演武 ${rec.plays} 次` : '未演武'}</span>
        <span class="rr-learn"><span class="bar sm"><i style="width:${Math.round((lr / tc) * 100)}%"></i></span><small>${lr} / ${tc}</small></span>
      </a>`;
    }).join('');

    const lastSpar = sp.last
      ? `<div class="last-spar ${sp.last.win ? 'win' : 'lose'}">
          <span class="ls-flag">${sp.last.win ? '胜' : '负'}</span>
          <div><b>${sp.last.pf} : ${sp.last.pa}　${esc(METHODS[sp.last.method]?.zh || sp.last.method || '')}</b>
          <small>${sp.last.win ? (sp.last.diff > 0 ? `净胜 ${sp.last.diff} 分` : '黄金局 / 优势判定获胜') : (sp.last.diff < 0 ? `净负 ${-sp.last.diff} 分` : '黄金局 / 优势判定告负')} · 游戏内战绩</small></div>
        </div>`
      : '<div class="last-spar empty">还没有实战记录。去赛台上打一场，系统会记住你的胜负方式与最大连击。</div>';

    const examRows = info.isTop
      ? '<li class="exam-done-li">已达黑带九段 · 游戏内最高段位，无下一阶段考核。</li>'
      : SUBJECTS.map((s) => {
          const rec = info.subjects[s.id];
          const ok = rec && rec.passed;
          return `<li class="${ok ? 'ok' : ''}"><span class="ei">${esc(s.zh)}</span><span class="es">${ok ? `已通过 · ${Math.round(rec.best)} 分` : rec ? `未通过 · 最佳 ${Math.round(rec.best)} 分` : '未考核'}</span><i>${ok ? '✓' : '—'}</i></li>`;
        }).join('');
    const total = SUBJECT_IDS.length;

    const histRows = (st.history || []).slice(-6).reverse().map((h) => {
      const rk = RANKS.find((r) => r.id === h.rank);
      const avg = h.scores ? Math.round(Object.values(h.scores).reduce((a, b) => a + b, 0) / Math.max(1, Object.values(h.scores).length)) : null;
      const d = new Date(h.at);
      const dateTxt = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return `<div class="hist-row"><i class="hist-dot" style="${rk ? swatchStyle(rk) : ''}"></i><b>${esc(rk ? rankShort(rk) : h.rank)}</b><span>${dateTxt}${avg !== null ? ` · 九科均分 ${avg}` : ''}</span></div>`;
    }).join('');

    root.innerHTML = `
    <div class="page profile-page">
      <header class="page-head reveal">
        <div class="eyebrow">MY DOJANG · 나의 도장</div>
        <h2 class="page-title">我的道场</h2>
        <p class="page-sub">训练记录只保存在这台设备的浏览器里（localStorage）。腰带、级位与段位都是<b>游戏内进度</b>，通过「训练考级」九科考核晋升，<b>不代表国技院官方段位或级位</b>，XP 仅为经验值。</p>
      </header>

      <section class="belt-hero glass reveal" style="--d:.06s">
        <div class="bh-left">
          <div class="bh-swatch" style="${swatchStyle(rank)}"></div>
          <div>
            <div class="bh-label">当前游戏腰带 · 第 ${rIdx + 1} / ${RANKS.length} 级段</div>
            <div class="bh-name">${esc(rankShort(rank))} <span class="kr">${esc(rank.ko)}</span></div>
            <div class="bh-xp"><b>${xp}</b> XP${info.next ? `　·　下一目标：${esc(rankShort(info.next))}（${rankShort(info.next)} 考核 ${info.done} / ${total} 科）` : '　·　已达最高游戏段位'}</div>
          </div>
        </div>
        <div class="bh-right">
          <div class="bar gold bh-bar"><i style="width:${Math.round((rIdx + (info.isTop ? 1 : info.done / total)) / RANKS.length * 100)}%"></i></div>
          <div class="bh-next">${info.isTop ? '黑带 9 段 · MAX' : `${esc(rankShort(info.next))} · ${info.done} / ${total} 科`}</div>
        </div>
        <div class="belt-steps">${ladder}</div>
      </section>

      ${certHTML}

      <section class="stat-grid reveal" style="--d:.1s">
        <div class="stat-card"><span class="sc-ico">勢</span><b>${played} <i>/ ${ALL_FORMS.length} 套</i></b><span>已有演武成绩的品势</span><small>拿到 S / A 级：${sMastered} 套</small></div>
        <div class="stat-card"><span class="sc-ico">學</span><b>${learned} <i>/ ${formTotal} 动</i></b><span>已拆解动作</span><small>每拆解 1 动 +6 XP</small></div>
        <div class="stat-card"><span class="sc-ico">鬥</span><b>${sp.wins} <i>胜</i> ${sp.losses} <i>负</i></b><span>实战战绩</span><small>历史最大连击 ${sp.bestCombo} · 胜局 ${sp.rounds} · 精准格挡 ${sp.parries || 0}</small></div>
        <div class="stat-card"><span class="sc-ico">則</span><b>${quizMastered} <i>/ ${QUIZ.length} 题</i></b><span>规则测验已掌握</span><small>首次答对每题 +15 XP</small></div>
      </section>

      ${dailyHTML}

      <div class="profile-cols">
        <section class="records-card glass reveal" style="--d:.14s">
          <div class="rc-head"><h3>品势成绩单 <span>POOMSAE RECORDS · ${ALL_FORMS.length} 套</span></h3><span class="rc-note">最佳成绩取历史最高总分（10 分制 · 训练参考分）</span></div>
          <div class="rec-list">${recRows}</div>
        </section>

        <div class="profile-side">
          <section class="side-card glass reveal" style="--d:.18s">
            <h3>当前考核 <span>${info.isTop ? 'TOP RANK' : `${esc(rankShort(rank))} → ${esc(rankShort(info.next))}`}</span></h3>
            <ul class="prof-exam-list">${examRows}</ul>
            <div class="bar gold" style="margin:10px 0 12px"><i style="width:${info.isTop ? 100 : Math.round((info.done / total) * 100)}%"></i></div>
            <a class="btn btn-soft btn-sm" href="#/train" data-sfx="select">前往训练考级 →</a>
          </section>
          <section class="side-card glass reveal" style="--d:.2s">
            <h3>最近实战 <span>LAST MATCH</span></h3>
            ${lastSpar}
            ${sp.last ? `<a class="btn btn-soft btn-sm" href="#/sparring" data-sfx="select">再去赛台 →</a>` : ''}
          </section>
          ${histRows ? `<section class="side-card glass reveal" style="--d:.22s">
            <h3>晋升记录 <span>PROMOTIONS</span></h3>
            <div class="hist-list">${histRows}</div>
          </section>` : ''}
          <section class="side-card glass reveal" style="--d:.24s">
            <h3>下一目标 <span>NEXT GOALS</span></h3>
            <ul class="goal-list">
              ${goals.map((g) => `<li><a href="${g.href}" data-sfx="${g.sfx}"><span><b>${esc(g.text)}</b><small>${esc(g.sub)}</small></span><i>→</i></a></li>`).join('')}
            </ul>
          </section>
        </div>
      </div>

      <section class="settings-card glass reveal" style="--d:.26s">
        <h3>设置 <span>SETTINGS</span></h3>
        <label class="switch-row">
          <input type="checkbox" id="set-sfx" ${st.settings.sfx ? 'checked' : ''} />
          <span class="switch" aria-hidden="true"></span>
          <div><b>音效</b><small>打击、鼓点、判定与界面音效。全部由 WebAudio 实时合成，不含录音采样。</small></div>
        </label>
        <label class="switch-row">
          <input type="checkbox" id="set-music" ${st.settings.music ? 'checked' : ''} />
          <span class="switch" aria-hidden="true"></span>
          <div><b>环境氛围音</b><small>道场、赛场与首页的环境声底噪与氛围音。</small></div>
        </label>
        <label class="switch-row">
          <input type="checkbox" id="set-gap" ${st.settings.gap20 ? 'checked' : ''} />
          <span class="switch" aria-hidden="true"></span>
          <div><b>实战 20 分差提前结束（PTG）</b><small>作为新比赛的默认选项。关闭后练习打满三局；规则条款本身不受影响。</small></div>
        </label>
        <label class="switch-row quality-row">
          <select id="set-quality" class="quality-select" aria-label="画面质量">
            ${QUALITY_MODES.map((m) => `<option value="${m.id}" ${(st.settings.quality || 'auto') === m.id ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
          </select>
          <div><b>画面质量</b><small>自动：帧率持续偏低（约 2 秒平均帧间隔超过 33 ms）时依次关闭泛光、把主灯阴影 2048→1024、像素比 1.5→1，只降不升以避免闪烁。高 / 中 / 低为固定档位，切换立即生效。</small></div>
        </label>
        <div class="danger-zone">
          <div><b>重置全部进度</b><small>清空本机浏览器保存的 XP、段位与考核记录、训练记录、品势成绩、拆解记录、实战战绩与测验掌握情况。不可撤销。</small></div>
          <button type="button" class="btn btn-danger-soft btn-sm" id="btn-reset-progress">重置进度…</button>
        </div>
      </section>

      <footer class="page-foot">
        <p>本作是非官方独立教学游戏，与国技院（Kukkiwon）及 World Taekwondo 无隶属关系。动作依据公开品势资料交叉整理，规则依据 WT 2026-06 与 WT 品势规则 2024-09-30（见规则馆「依据来源」与「原文冲突与口径披露」）。腰带色序为常见参考排列，各道馆可自定。</p>
      </footer>
    </div>`;
  }

  function confirmReset() {
    const m = ctx.openModal(`<div class="confirm-body">
      <button type="button" class="modal-x" data-close-modal aria-label="关闭">×</button>
      <div class="eyebrow danger">RESET PROGRESS</div>
      <h3>重置全部进度？</h3>
      <p>将清空本机保存的 <b>XP、段位与考核记录、${ALL_FORMS.length} 套品势成绩、拆解记录、训练记录、实战战绩与测验掌握情况</b>。此操作不可撤销。</p>
      <div class="confirm-actions">
        <button type="button" class="btn btn-soft" data-close-modal data-sfx="back">取消</button>
        <button type="button" class="btn btn-danger" id="btn-confirm-reset">确认重置</button>
      </div>
    </div>`, { className: 'confirm-modal' });
    const btn = m && m.card.querySelector('#btn-confirm-reset');
    if (btn) btn.addEventListener('click', () => {
      progress.reset();
      audio.setEnabled(!!progress.settings.sfx);
      audio.setMusicEnabled(!!progress.settings.music);
      ctx.refreshTopbar();
      ctx.closeModal(true);
      ctx.toast('进度已重置', { kind: 'info' });
      render();
    }, { once: true });
  }

  const onChange = (e) => {
    const t = e.target;
    if (!t || !t.id) return;
    if (t.id === 'set-sfx') {
      const v = !!t.checked;
      progress.setSetting('sfx', v);
      audio.unlock(); audio.setEnabled(v);
      if (v) audio.select();
      ctx.refreshTopbar();
    } else if (t.id === 'set-music') {
      const v = !!t.checked;
      progress.setSetting('music', v);
      audio.unlock(); audio.setMusicEnabled(v);
      ctx.refreshTopbar();
    } else if (t.id === 'set-gap') {
      progress.setSetting('gap20', !!t.checked);
    } else if (t.id === 'set-quality') {
      const v = QUALITY_MODES.some((m) => m.id === t.value) ? t.value : 'auto';
      progress.setSetting('quality', v);
      if (ctx.setQuality) ctx.setQuality(v);
    }
  };
  const onClick = (e) => {
    if (e.target.closest('#btn-reset-progress')) { confirmReset(); return; }
    const claim = e.target.closest('[data-claim]');
    if (claim) {
      const res = progress.claimDailyTask(claim.dataset.claim);
      if (res.ok) {
        audio.good();
        ctx.refreshTopbar();
        ctx.toast(`每日任务奖励 +${res.xp} XP`, { kind: 'gold' });
        render();
      }
      return;
    }
  };
  root.addEventListener('change', onChange);
  root.addEventListener('click', onClick);

  render();

  return {
    unmount() {
      root.removeEventListener('change', onChange);
      root.removeEventListener('click', onClick);
    },
  };
}
