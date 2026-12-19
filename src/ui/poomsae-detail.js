// Poomsae detail — three modes:
//   teach     : step-by-step 3D playback with camera presets, SVG floor path, count list
//   rhythm    : four-lane falling-note rhythm game synced with the 3D performer
//   knowledge : meaning, cues, commands, stances, technique glossary, Yudanja cards
import {
  TECHS, STANCE_ZH, ALL_FORMS, YUDANJA, buildPath, countTitle, LANE_KEYS, LANE_ZH,
} from '../data/poomsae.js';
import {
  createRhythmSession, rhythmCues, ACC_PENALTY, JUDGE_MS,
} from '../game/poomsae.js';
import { progress } from '../game/progress.js';
import { audio } from '../game/audio.js';
import { techPointsForForm } from '../data/tech-points.js';
import { esc, pad2, clamp, starStr } from './dom.js';
import { kukkiwonVideoCardHTML } from './kukkiwon-video.js';
import { techPointsHTML } from './tech-points.js';
import { handleSpeechClick, stopKoreanSpeech } from './speech.js';

const LANE_ORDER = ['block', 'strike', 'kick', 'kihap'];
const LANE_COLORS = { block: '#62b8ff', strike: '#ffc56b', kick: '#ff7d6e', kihap: '#b996ff' };
const LANE_DESC = {
  block: '格挡 / 防守手技的动，按 F',
  strike: '冲拳、手刀、肘击等攻击手技，按 J',
  kick: '前踢、侧踢、横踢、膝撞等腿法，按 K',
  kihap: '带气合的动，在最后一击时加按 Space',
};
const KEY_LANE = { KeyF: 'block', KeyJ: 'strike', KeyK: 'kick', Space: 'kihap' };
const SIDE_ZH = { L: '左手', R: '右手', B: '双手' };
const LEAD_MS = 4000;
const TABS = [
  { id: 'teach', zh: '教学演示', en: 'LEARN' },
  { id: 'rhythm', zh: '节奏演武', en: 'RHYTHM' },
  { id: 'knowledge', zh: '知识卡', en: 'CODEX' },
];

const mapCache = new Map();
function formPoints(form) {
  if (!mapCache.has(form.id)) mapCache.set(form.id, buildPath(form));
  return mapCache.get(form.id);
}

// ------------------------------------------------------------------ SVG map ---
function buildMapSvg(form, pts, cur, learnedSet) {
  const W = 320, H = 208, padX = 30, padY = 26;
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const spanX = Math.max(maxX - minX, 1.8), spanZ = Math.max(maxZ - minZ, 1.8);
  const s = Math.min((W - padX * 2) / spanX, (H - padY * 2) / spanZ);
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const P = (x, z) => [W / 2 + (x - cx) * s, H / 2 - (z - cz) * s];
  // counts that finish on the same floor point get a small horizontal offset
  const groups = new Map();
  pts.slice(1).forEach((p, i) => {
    const key = `${p.x.toFixed(2)},${p.z.toFixed(2)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  });
  const nodePos = [];
  for (const [key, arr] of groups) {
    const [x, z] = key.split(',').map(Number);
    const [bx, by] = P(x, z);
    arr.forEach((idx, j) => { nodePos[idx] = [bx + (j - (arr.length - 1) / 2) * 14, by]; });
  }
  let segs = '', ticks = '', nodes = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const a = P(pts[i].x, pts[i].z), b = P(pts[i + 1].x, pts[i + 1].z);
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len > 24) {
      const active = i === cur;
      const ux = dx / len, uy = dy / len;
      const x1 = a[0] + ux * 10, y1 = a[1] + uy * 10;
      const x2 = b[0] - ux * 10, y2 = b[1] - uy * 10;
      if (len > 34) {
        segs += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="map-seg${active ? ' on' : ''}"/>`;
        const mx = a[0] + dx * 0.56, my = a[1] + dy * 0.56;
        const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        segs += `<path d="M -4.4 -3.2 L 2.4 0 L -4.4 3.2" class="map-arrow${active ? ' on' : ''}" transform="translate(${mx.toFixed(1)} ${my.toFixed(1)}) rotate(${ang.toFixed(1)})"/>`;
      }
    }
  }
  const sp = P(pts[0].x, pts[0].z);
  const startNode = `<g class="map-start"><circle cx="${sp[0].toFixed(1)}" cy="${sp[1].toFixed(1)}" r="8.6" class="map-start-ring"/><text x="${sp[0].toFixed(1)}" y="${(sp[1] + 3.3).toFixed(1)}" text-anchor="middle" class="map-start-txt">起</text></g>`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i + 1];
    const [nx, ny] = nodePos[i];
    const active = i === cur;
    const learned = learnedSet && learnedSet.has(i);
    const tx = nx + Math.sin(p.yaw) * 17, ty = ny - Math.cos(p.yaw) * 17;
    ticks += `<line x1="${nx.toFixed(1)}" y1="${ny.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" class="map-tick${active ? ' on' : ''}"/>`;
    nodes += `<g class="map-node${active ? ' on' : ''}${learned ? ' learned' : ''}" data-map-jump="${i}" role="button" aria-label="第 ${i + 1} 动">
      <circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="14" class="map-hit"/>
      <circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="${active ? 11 : 9.2}" class="map-dot"/>
      <text x="${nx.toFixed(1)}" y="${(ny + 3.1).toFixed(1)}" text-anchor="middle" class="map-num">${i + 1}</text>
    </g>`;
  }
  const floor = `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="12" class="map-floor"/>
    <line x1="${W / 2}" y1="14" x2="${W / 2}" y2="${H - 14}" class="map-axis"/>
    <line x1="16" y1="${H / 2}" x2="${W - 16}" y2="${H / 2}" class="map-axis"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(form.name)}走位示意图，非比例尺">${floor}${ticks}${segs}${startNode}${nodes}</svg>`;
}

// -------------------------------------------------------------- canvas utils ---
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function rrect(g, x, y, w, h, r) {
  const q = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + q, y);
  g.arcTo(x + w, y, x + w, y + h, q);
  g.arcTo(x + w, y + h, x, y + h, q);
  g.arcTo(x, y + h, x, y, q);
  g.arcTo(x, y, x + w, y, q);
  g.closePath();
}
function fitText(g, text, maxW) {
  if (g.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && g.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s}…`;
}

// ------------------------------------------------------------------- mount ----
export function mountPoomsaeDetail(root, ctx, info) {
  const form = ALL_FORMS.find((f) => f.id === info.formId) || ALL_FORMS[0];
  const isSeq = !!form.sequence;
  const triTxt = form.trigram || form.hanja || '勢';
  const triName = form.trigramName || (form.yudanja ? '黑带品势 · 原位序列' : form.basic ? '入门教学组合' : '');
  const dojang = ctx.showDojang({ mode: 'poomsae', form });
  if (isSeq) dojang.pathGroup.visible = false;
  const tl = dojang.timeline;
  const total = form.counts.length;
  const pts = formPoints(form);
  const kihaps = form.counts.filter((c) => c.kihap).length;
  const initialTab = ['teach', 'rhythm', 'knowledge'].includes(info.tab) ? info.tab : 'teach';

  let tab = null;
  let cur = 0;
  let playState = 'idle'; // idle | playing | step | paused | ended
  let R = null;           // rhythm runtime
  let rSpeed = 1;
  let nowProgEl = null;
  let lastProgPct = -1;

  const best0 = progress.state.poomsae[form.id];

  root.innerHTML = `
  <div class="detail-shell">
    <aside class="detail-panel glass" aria-label="${esc(form.name)}">
      <div class="dp-scroll">
        <div class="dp-top">
          <a class="back-link" href="#/poomsae" data-sfx="back">‹ 品势列表</a>
          <span class="dp-ver">${esc(form.version)}</span>
        </div>
        <div class="dp-head">
          <div class="dp-trigram${form.yudanja ? ' yud' : ''}" aria-hidden="true">${esc(triTxt)}</div>
          <div class="dp-titles">
            <h2>${esc(form.name)} <span class="ko">${esc(form.ko)}</span></h2>
            <div class="dp-sub">${esc(form.hanja)} · ${esc(triName)} · <span class="gold">${esc(form.grade)}</span></div>
          </div>
        </div>
        <div class="dp-meta">
          <span class="pill sm">${total} 动</span>
          <span class="pill sm">气合 ×${kihaps}</span>
          <span class="pill sm gold" id="dp-best">${best0 ? `最佳 ${best0.best.toFixed(2)} ${starStr(best0.stars)}` : '尚无演武成绩'}</span>
        </div>
        <div class="dp-tabs" role="tablist" aria-label="品势学习模式">
          ${TABS.map((t) => `<button type="button" role="tab" class="tab-btn" data-tab="${t.id}" data-sfx="ui"><b>${t.zh}</b><span>${t.en}</span></button>`).join('')}
        </div>
        <div class="dp-body" id="tab-body"></div>
      </div>
    </aside>
    <div class="stage-hint" id="stage-hint" hidden>Space 播放 / 暂停　·　← → 切换动作　·　点击走位图可跳转</div>
  </div>`;

  const tabsEl = root.querySelector('.dp-tabs');
  const tabBody = root.querySelector('#tab-body');
  const stageHint = root.querySelector('#stage-hint');
  const dpBestEl = root.querySelector('#dp-best');

  // ---- reset world ----
  dojang.onEvent = null;
  dojang.onCountEnd = null;
  dojang.onLoop = null;
  dojang.playing = false;
  dojang.stopAt = null;
  dojang.loop = false;
  dojang.setSpeed(1);
  dojang.setPreset('director');
  dojang.seekCount(0);
  cur = 0;

  // ------------------------------------------------------------ teach mode ---
  function countListHTML() {
    const learned = new Set(progress.state.learn[form.id] || []);
    return form.counts.map((ct, i) => {
      const k = ct.kihap ? '<span class="ci-kihap">气</span>' : '';
      return `<button type="button" class="count-item${i === cur ? ' on' : ''}" data-act="jump" data-i="${i}" data-sfx="none">
        <b>${pad2(i + 1)}</b><span class="ci-txt">${esc(countTitle(ct))}</span>${k}<i class="ci-check${learned.has(i) ? ' on' : ''}">✓</i>
      </button>`;
    }).join('');
  }
  function nowCardHTML() {
    const c = tl.counts[cur];
    const ct = c.count;
    return `
      <div class="now-head"><span class="now-label">当前动作</span><span class="now-count"><b>${pad2(cur + 1)}</b><i>/ ${pad2(total)}</i></span></div>
      <h3 class="now-title">${esc(countTitle(ct))}</h3>
      <div class="now-tags">
        <span class="tag tag-stance">${esc(STANCE_ZH[ct.stance] || ct.stance)}</span>
        ${ct.kihap ? '<span class="tag tag-kihap">气合</span>' : ''}
      </div>
      <ul class="part-list">
        ${ct.parts.map(([code, hand]) => {
          const t = TECHS[code];
          return `<li><span class="lane-dot ${t.lane}"></span><div><b>${esc(t.zh)}</b><em>${esc(t.ko)}</em><small>${esc(t.en)} · ${SIDE_ZH[hand] || '双手'}</small></div></li>`;
        }).join('')}
      </ul>
      <div class="now-prog"><i id="now-prog" style="width:0%"></i></div>`;
  }
  function rebuildNow() {
    const card = tabBody.querySelector('#now-card');
    if (!card) return;
    card.innerHTML = nowCardHTML();
    nowProgEl = tabBody.querySelector('#now-prog');
    lastProgPct = -1;
    updateNowProg();
  }
  function updateNowProg() {
    if (!nowProgEl || tab !== 'teach') return;
    const c = tl.counts[cur];
    if (!c) return;
    const u = clamp((dojang.playTime - c.t0) / Math.max(1e-4, c.dur), 0, 1);
    const pct = Math.round(u * 100);
    if (pct !== lastProgPct) { lastProgPct = pct; nowProgEl.style.width = `${pct}%`; }
  }
  function rebuildMap() {
    if (isSeq) return;
    const el = tabBody.querySelector('#map-svg');
    if (!el) return;
    const learned = new Set(progress.state.learn[form.id] || []);
    el.innerHTML = buildMapSvg(form, pts, cur, learned);
  }
  function highlightCounts(scroll = true) {
    const list = tabBody.querySelector('#count-list');
    if (!list) return;
    let activeEl = null;
    list.querySelectorAll('.count-item').forEach((el) => {
      const on = Number(el.dataset.i) === cur;
      el.classList.toggle('on', on);
      if (on) activeEl = el;
    });
    if (activeEl && scroll) {
      const top = activeEl.offsetTop - list.clientHeight / 2 + activeEl.clientHeight / 2;
      list.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  }
  function syncPlayBtn() {
    const ico = tabBody.querySelector('#play-ico');
    const txt = tabBody.querySelector('#play-txt');
    if (!ico || !txt) return;
    if (dojang.playing) { ico.textContent = 'Ⅱ'; txt.textContent = '暂停'; }
    else if (playState === 'ended') { ico.textContent = '↻'; txt.textContent = '重播整套'; }
    else if (playState === 'paused') { ico.textContent = '▶'; txt.textContent = '继续播放'; }
    else { ico.textContent = '▶'; txt.textContent = '播放整套'; }
  }
  function markViewed(i) {
    const isNew = progress.markViewed(form.id, i);
    if (!isNew) return;
    const el = tabBody.querySelector(`.count-item[data-i="${i}"] .ci-check`);
    if (el) el.classList.add('on');
    const lc = tabBody.querySelector('#learn-count');
    if (lc) lc.textContent = `已拆解 ${progress.learnedCount(form.id)} / ${total}`;
    progress.addXp(6);
    ctx.refreshTopbar();
  }
  function renderTeach() {
    tabBody.innerHTML = `
    <section class="pane teach-pane">
      <div class="now-card" id="now-card"></div>
      <div class="play-row">
        <button type="button" class="btn btn-primary btn-play" data-act="play" data-sfx="ui"><span id="play-ico">▶</span> <span id="play-txt">播放整套</span></button>
        <button type="button" class="btn btn-soft" data-act="replay" data-sfx="ui">↻ 重播本动</button>
        <div class="play-nav">
          <button type="button" class="btn btn-soft btn-icon" data-act="prev" title="上一动（←）" aria-label="上一动">‹</button>
          <button type="button" class="btn btn-soft btn-icon" data-act="next" title="下一动（→）" aria-label="下一动">›</button>
        </div>
      </div>
      <div class="ctl-row">
        <div class="ctl-group"><span class="ctl-label">速度</span><div class="seg" id="seg-speed">
          ${[0.5, 0.75, 1].map((v) => `<button type="button" data-act="speed" data-v="${v}" class="${dojang.speed === v ? 'on' : ''}" data-sfx="ui">${v}×</button>`).join('')}
        </div></div>
        <div class="ctl-group"><span class="ctl-label">机位</span><div class="seg" id="seg-cam">
          ${[['director', '导演'], ['face', '正面'], ['side', '侧面'], ['top', '俯视']].map(([v, l]) => `<button type="button" data-act="cam" data-v="${v}" class="${dojang.preset === v ? 'on' : ''}" data-sfx="ui">${l}</button>`).join('')}
        </div></div>
      </div>
      ${isSeq ? `
      <div class="map-box map-seq">
        <div class="map-head"><span>序列说明</span><em>原位演示 · 未含走位与转向</em></div>
        <div class="seq-note">本套黑带品势以<b>原位 3D 序列</b>呈现：动作顺序、站姿、手法与腿法依据公开动作表整理；公开资料未给出完整的走位方向与转向角度，因此角色原地完成全部动作，部分手侧与复合技术为近似替代（详见知识卡与页脚）。</div>
      </div>` : `
      <div class="map-box">
        <div class="map-head"><span>走位示意</span><em>示意，非比例尺 · 点击数字跳到该动</em></div>
        <div class="map-svg" id="map-svg"></div>
        <div class="map-legend">
          <span><i class="ml-start"></i>起点（面向 +Z）</span>
          <span><i class="ml-node"></i>每动落点与朝向</span>
          <span><i class="ml-on"></i>当前动作</span>
        </div>
      </div>`}
      <div class="counts-box">
        <div class="counts-head"><span>动作列表 <em>拆解过的动作会计入进度</em></span><b id="learn-count">已拆解 ${progress.learnedCount(form.id)} / ${total}</b></div>
        <div class="count-list" id="count-list">${countListHTML()}</div>
      </div>
      <div class="cue-box"><b>要诀</b><p>${esc(form.cue)}</p></div>
      <p class="pane-note">动作演示为程序化 3D 重建（非真人动捕）；可用 0.5× 速度细看发力顺序。键盘：Space 播放 / 暂停，← → 切换动作。</p>
    </section>`;
    rebuildNow();
    rebuildMap();
    syncPlayBtn();
  }
  function onPlayToggle() {
    if (tab !== 'teach') return;
    if (dojang.playing) {
      dojang.setPlaying(false);
      playState = 'paused';
    } else if (playState === 'idle' || playState === 'ended' || dojang.playTime >= tl.duration - 0.001) {
      dojang.playTime = 0;
      cur = 0;
      dojang.setPlaying(true);
      playState = 'playing';
      rebuildNow();
      highlightCounts();
      rebuildMap();
    } else {
      dojang.setPlaying(true);
      playState = 'playing';
    }
    syncPlayBtn();
  }
  function onReplay() {
    if (tab !== 'teach') return;
    dojang.setPlaying(false);
    dojang.stepToCount(cur);
    playState = 'step';
    syncPlayBtn();
  }
  function jumpTo(i) {
    if (tab !== 'teach') return;
    cur = clamp(i, 0, total - 1);
    dojang.setPlaying(false);
    dojang.seekCount(cur);
    playState = 'paused';
    syncPlayBtn();
    rebuildNow();
    highlightCounts();
    rebuildMap();
    markViewed(cur);
  }
  function setSpeed(v) {
    dojang.setSpeed(v);
    tabBody.querySelectorAll('#seg-speed button').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === v));
  }
  function setCam(v) {
    dojang.setPreset(v);
    tabBody.querySelectorAll('#seg-cam button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  }

  function onDojangEvent(ev, countIndex) {
    if (tab !== 'teach') return;
    const T = TECHS[ev.code];
    if (ev.type === 'chamber') {
      audio.whoosh(T && T.lane === 'kick' ? 0.6 : 0.3);
    } else if (ev.type === 'kick') {
      audio.kickImpact(0.85);
      dojang.fx.flash('#ffd9a0', 0.05);
    } else if (ev.type === 'hit') {
      audio.snap(1.0);
      dojang.fx.flash('#ffe2b0', 0.04);
    }
    const c = tl.counts[countIndex];
    if (c && c.count.kihap && (ev.type === 'kick' || ev.type === 'hit')) {
      const kh = c.hits.find((h) => h.lane === 'kihap');
      if (kh && Math.abs(kh.t - ev.t) < 0.07) {
        audio.kihap();
        dojang.fx.flash('#ffd08a', 0.15);
      }
    }
  }
  function onDojangCountEnd() {
    if (tab !== 'teach') return;
    markViewed(cur);
    playState = 'paused';
    syncPlayBtn();
  }

  function teachFrame() {
    if (playState === 'playing' && dojang.playing && dojang.playTime >= tl.duration - 0.0005) {
      dojang.setPlaying(false);
      playState = 'ended';
      syncPlayBtn();
    }
    if (playState === 'playing' && dojang.playing) {
      const idx = tl.countAt(Math.min(dojang.playTime, tl.duration - 1e-4)).index;
      if (idx !== cur) {
        cur = idx;
        rebuildNow();
        highlightCounts();
        rebuildMap();
      }
    }
    updateNowProg();
  }

  // ----------------------------------------------------------- rhythm mode ---
  function rhythmSetupHTML() {
    const rec = progress.state.poomsae[form.id];
    return `
    <div class="rhythm-setup" id="rh-setup">
      <div class="rh-hero">
        <div class="rh-hero-left">
          <h3>节奏演武 <span>RHYTHM POOMSAE</span></h3>
          <p>跟随鼓点与后台 3D 示范，在音符落到判定线的瞬间按下对应轨道键。每一动要按哪些轨道，由这一动的动作类型决定；带气合的动多按一次 <kbd>Space</kbd>。</p>
        </div>
        <div class="rh-best">${rec
          ? `<span class="grade-badge g-${esc(rec.grade)}">${esc(rec.grade)}</span><div><b>${rec.best.toFixed(2)}</b><small>历史最佳 · ${starStr(rec.stars)}</small></div>`
          : '<div><b>—</b><small>尚无成绩，等待首次演武</small></div>'}</div>
      </div>
      <div class="rh-legend">
        ${LANE_ORDER.map((l) => `<div class="rl-item lane-${l}"><kbd>${LANE_KEYS[l]}</kbd><div><b>${esc(LANE_ZH[l])}</b><small>${LANE_DESC[l]}</small></div></div>`).join('')}
      </div>
      <div class="rh-notes">
        <div><b>判定窗口</b><span>Perfect ≤ ${JUDGE_MS.perfect} ms · Good ≤ ${JUDGE_MS.good} ms</span></div>
        <div><b>准确性 4.0</b><span>Good −${ACC_PENALTY.good} · Miss −${ACC_PENALTY.miss} · 误键 −${ACC_PENALTY.stray}</span></div>
        <div><b>表现力 6.0</b><span>节奏稳定 2.0 · 力道与连击 2.0 · 气合与气势 2.0</span></div>
      </div>
      <div class="rh-start-row">
        <div class="ctl-group"><span class="ctl-label">速度</span><div class="seg" id="seg-rspeed">
          ${[0.75, 1, 1.25].map((v) => `<button type="button" data-act="rspeed" data-v="${v}" class="${v === rSpeed ? 'on' : ''}" data-sfx="ui">${v}×</button>`).join('')}
        </div></div>
        <button type="button" class="btn btn-primary btn-lg" data-act="rstart" data-sfx="ui"><span class="arr-l">▶</span> 开始演武</button>
      </div>
      <p class="pane-note">共 ${total} 动。评分为「准确性 4.0 + 表现力 6.0」框架下的训练参考分，不是官方裁判评分。开始后，后台道场动作、鼓点与音符严格同步。</p>
    </div>`;
  }
  function rhythmPlayHTML() {
    return `
    <div class="rhythm-play" id="rh-play">
      <div class="rh-hud">
        <div class="rh-hud-item"><span>准确性</span><b id="rh-acc">4.00</b><i>/ 4.0</i></div>
        <div class="rh-hud-item rh-energy"><span>气势</span><div class="bar"><i id="rh-energy" style="width:35%"></i></div></div>
        <div class="rh-hud-item rh-combo"><span>连击</span><b id="rh-combo">×0</b></div>
        <button type="button" class="btn btn-text btn-xs" data-act="rgiveup" data-sfx="back">放弃本次</button>
      </div>
      <div class="rh-now"><span id="rh-now-idx">准备</span><b id="rh-now-title">—</b></div>
      <div class="rh-canvas-wrap" id="rh-wrap">
        <canvas id="rh-canvas" aria-label="节奏演武音符轨道"></canvas>
        <div class="rh-overlay" id="rh-overlay"></div>
        <div class="rh-floats" id="rh-floats"></div>
      </div>
      <div class="rh-keys">
        ${LANE_ORDER.map((l) => `<button type="button" class="rh-key lane-${l}" data-lane="${l}" tabindex="-1"><kbd>${LANE_KEYS[l]}</kbd><span>${esc(LANE_ZH[l])}</span></button>`).join('')}
      </div>
    </div>`;
  }
  function renderRhythm() {
    R = null;
    tabBody.innerHTML = `<section class="pane rhythm-pane">${rhythmSetupHTML()}<div class="pane-placeholder" id="rh-placeholder"></div></section>`;
  }
  function syncRSpeed() {
    tabBody.querySelectorAll('#seg-rspeed button').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === rSpeed));
  }
  function resizeRhythmCanvas() {
    if (!R || !R.canvas) return;
    const w = R.canvas.clientWidth || 360, h = R.canvas.clientHeight || 300;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (R.w === w && R.h === h && R.dpr === dpr) return;
    R.w = w; R.h = h; R.dpr = dpr;
    R.canvas.width = Math.round(w * dpr);
    R.canvas.height = Math.round(h * dpr);
  }
  function startRhythm() {
    audio.unlock();
    if (R && R.running) R.running = false;
    const setupEl = tabBody.querySelector('#rh-setup');
    if (setupEl) setupEl.hidden = true;
    const oldPlay = tabBody.querySelector('#rh-play'); if (oldPlay) oldPlay.remove();
    const oldRes = tabBody.querySelector('#rh-result'); if (oldRes) oldRes.remove();
    const pane = tabBody.querySelector('.rhythm-pane');
    const holder = document.createElement('div');
    holder.innerHTML = rhythmPlayHTML();
    const playEl = holder.firstElementChild;
    pane.insertBefore(playEl, pane.querySelector('#rh-placeholder'));
    const session = createRhythmSession(form, { speed: rSpeed, leadIn: LEAD_MS / 1000 });
    R = {
      speed: rSpeed, running: true, done: false,
      session, cues: rhythmCues(session), cueIdx: 0,
      startPerf: performance.now() + 180,
      canvas: playEl.querySelector('#rh-canvas'), g: null, w: 0, h: 0, dpr: 1,
      overlay: playEl.querySelector('#rh-overlay'), floatsEl: playEl.querySelector('#rh-floats'),
      accEl: playEl.querySelector('#rh-acc'), energyEl: playEl.querySelector('#rh-energy'),
      comboEl: playEl.querySelector('#rh-combo'),
      nowIdxEl: playEl.querySelector('#rh-now-idx'), nowTitleEl: playEl.querySelector('#rh-now-title'),
      bursts: [], lanePress: {}, laneJudge: {},
      lastAcc: '', lastEnergy: 35, lastCombo: 0, lastCountIdx: -9, lastOverlay: null,
    };
    R.g = R.canvas.getContext('2d');
    dojang.onEvent = null; dojang.onCountEnd = null; dojang.onLoop = null;
    dojang.playing = false; dojang.stopAt = null; dojang.loop = false;
    dojang.playTime = 0; dojang.setSpeed(rSpeed);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    resizeRhythmCanvas();
    drawRhythm(-9999, performance.now());
  }
  function addFloat(lane, text, cls) {
    if (!R || !R.floatsEl) return;
    const i = LANE_ORDER.indexOf(lane);
    const d = document.createElement('div');
    d.className = `rh-float ${cls}`;
    d.textContent = text;
    d.style.left = `${((i + 0.5) / 4) * 100}%`;
    R.floatsEl.appendChild(d);
    setTimeout(() => d.remove(), 700);
  }
  function drainFx() {
    if (!R) return;
    const S = R.session;
    const now = performance.now();
    for (const f of S.fx.splice(0)) {
      if (f.type === 'judge') {
        if (f.judge === 'perfect') {
          audio.perfect(); addFloat(f.lane, 'PERFECT', 'perfect');
          R.laneJudge[f.lane] = { at: now, kind: 'perfect' };
        } else if (f.judge === 'good') {
          audio.good(); addFloat(f.lane, 'GOOD', 'good');
          R.laneJudge[f.lane] = { at: now, kind: 'good' };
        } else {
          audio.miss(); addFloat(f.lane, 'MISS', 'miss');
          R.laneJudge[f.lane] = { at: now, kind: 'miss' };
        }
      } else if (f.type === 'stray') {
        audio.error(); addFloat(f.lane, '误键', 'stray');
        R.laneJudge[f.lane] = { at: now, kind: 'stray' };
      }
    }
  }
  function pressLane(lane) {
    if (!R || !R.running || R.done) return;
    const now = performance.now();
    const songMs = now - R.startPerf;
    R.lanePress[lane] = now;
    const keyEl = tabBody.querySelector(`.rh-key[data-lane="${lane}"]`);
    if (keyEl) {
      keyEl.classList.add('pressed');
      setTimeout(() => keyEl.classList.remove('pressed'), 130);
    }
    if (songMs < LEAD_MS - 320) return; // warm-up presses during the countdown are ignored
    R.session.press(lane, songMs);
    drainFx();
  }
  function updateRhythmHud(songMs) {
    const S = R.session;
    const acc = Math.max(0, S.acc).toFixed(2);
    if (acc !== R.lastAcc) { R.lastAcc = acc; R.accEl.textContent = acc; }
    const en = Math.round(clamp(S.energy, 0, 1) * 100);
    if (en !== R.lastEnergy) { R.lastEnergy = en; R.energyEl.style.width = `${en}%`; }
    if (S.combo !== R.lastCombo) {
      R.lastCombo = S.combo;
      R.comboEl.textContent = S.combo >= 2 ? `×${S.combo}` : '×0';
      R.comboEl.parentElement.classList.toggle('hot', S.combo >= 5);
    }
    const ci = S.countAt(songMs);
    if (ci.index >= 0 && ci.index !== R.lastCountIdx) {
      R.lastCountIdx = ci.index;
      const meta = S.counts[ci.index];
      R.nowIdxEl.textContent = `第 ${pad2(ci.index + 1)} 动`;
      R.nowTitleEl.textContent = meta.title;
    }
  }
  function updateRhythmOverlay(songMs) {
    let text = '', cls = '';
    if (songMs < 0) { text = '准备'; cls = 'prep'; }
    else if (songMs < LEAD_MS) {
      const remain = LEAD_MS - songMs;
      if (remain > 3000) { text = '准备'; cls = 'prep'; }
      else { text = String(Math.ceil(remain / 1000) % 60); cls = 'cd'; }
    } else if (songMs < LEAD_MS + 650) { text = '演武!'; cls = 'go'; }
    if (text === R.lastOverlay) return;
    R.lastOverlay = text;
    const ov = R.overlay;
    if (!text) { ov.className = 'rh-overlay'; ov.innerHTML = ''; return; }
    ov.className = `rh-overlay show ${cls}`;
    ov.innerHTML = `<span>${text}</span>`;
  }
  function drawNote(g, cx, cy, w, h, color, label, near) {
    const x = cx - w / 2, y = cy - h / 2;
    g.save();
    if (near) { g.shadowColor = hexA(color, 0.85); g.shadowBlur = 12; }
    rrect(g, x, y, w, h, 7);
    g.fillStyle = color; g.fill();
    g.shadowBlur = 0;
    const gl = g.createLinearGradient(0, y, 0, y + h);
    gl.addColorStop(0, 'rgba(255,255,255,0.45)'); gl.addColorStop(0.45, 'rgba(255,255,255,0.06)'); gl.addColorStop(1, 'rgba(0,0,0,0.18)');
    rrect(g, x, y, w, h, 7); g.fillStyle = gl; g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.62)'; g.lineWidth = 1;
    rrect(g, x + 0.5, y + 0.5, w - 1, h - 1, 7); g.stroke();
    g.fillStyle = '#0a0d16';
    g.font = '700 11px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(fitText(g, label, w - 12), cx, cy + 0.5);
    g.restore();
  }
  function drawRhythm(songMs, now) {
    if (!R || !R.g) return;
    const g = R.g, W = R.w, H = R.h;
    if (!W || !H) return;
    g.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const laneW = W / 4, judgeY = H - 62, approach = 1850;
    // backdrop
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, 'rgba(7,9,17,0.94)'); bg.addColorStop(0.72, 'rgba(11,13,24,0.9)'); bg.addColorStop(1, 'rgba(15,17,30,0.96)');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // lane columns
    for (let i = 0; i < 4; i++) {
      const l = LANE_ORDER[i], x = i * laneW, col = LANE_COLORS[l];
      const lg = g.createLinearGradient(0, 0, 0, H);
      lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.7, hexA(col, 0.06)); lg.addColorStop(1, hexA(col, 0.16));
      g.fillStyle = lg; g.fillRect(x + 2, 0, laneW - 4, H);
      if (i > 0) { g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, 8); g.lineTo(x, H - 8); g.stroke(); }
    }
    // press + judge glow
    for (let i = 0; i < 4; i++) {
      const l = LANE_ORDER[i], x = i * laneW, col = LANE_COLORS[l];
      const p = R.lanePress[l];
      if (p) {
        const a = 1 - (now - p) / 160;
        if (a > 0) { g.fillStyle = hexA(col, 0.18 * a); g.fillRect(x + 2, judgeY - 28, laneW - 4, 56); }
      }
      const j = R.laneJudge[l];
      if (j) {
        const dtj = now - j.at;
        const jc = (j.kind === 'miss' || j.kind === 'stray') ? '#ff5a4f' : j.kind === 'perfect' ? '#ffd479' : '#69d9a5';
        const a = Math.max(0, 1 - dtj / 340);
        if (a > 0) {
          const lg = g.createLinearGradient(0, judgeY - 76, 0, judgeY + 30);
          lg.addColorStop(0, hexA(jc, 0)); lg.addColorStop(1, hexA(jc, 0.34 * a));
          g.fillStyle = lg; g.fillRect(x + 3, judgeY - 76, laneW - 6, 106);
        }
      }
    }
    // notes
    for (const n of R.session.notes) {
      if (n.state !== 'pending') continue;
      const dtm = n.t - songMs;
      if (dtm > approach) continue;
      if (dtm < -JUDGE_MS.good - 100) continue;
      const li = LANE_ORDER.indexOf(n.lane);
      const cx = li * laneW + laneW / 2;
      const y = judgeY - (dtm / approach) * (judgeY - 14);
      const near = dtm <= JUDGE_MS.good && dtm >= -JUDGE_MS.good;
      // lane tether line
      g.strokeStyle = hexA(LANE_COLORS[n.lane], 0.22); g.lineWidth = 1;
      g.beginPath(); g.moveTo(cx, y + 14); g.lineTo(cx, judgeY + 10); g.stroke();
      drawNote(g, cx, y, laneW * 0.68, 23, LANE_COLORS[n.lane], n.label, near);
    }
    // bursts
    R.bursts = R.bursts.filter((b) => now - b.at < 340);
    for (const b of R.bursts) {
      const k = (now - b.at) / 340;
      const i = LANE_ORDER.indexOf(b.lane);
      const cx = i * laneW + laneW / 2;
      const col = b.kind === 'perfect' ? '#ffd479' : '#69d9a5';
      g.save();
      g.globalAlpha = 1 - k;
      g.strokeStyle = col; g.lineWidth = 3 * (1 - k) + 1;
      g.beginPath(); g.arc(cx, judgeY, 12 + k * 28, 0, Math.PI * 2); g.stroke();
      g.restore();
    }
    // judge line
    g.save();
    g.shadowColor = 'rgba(255,200,110,0.9)'; g.shadowBlur = 14;
    g.strokeStyle = 'rgba(255,216,145,0.95)'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(8, judgeY); g.lineTo(W - 8, judgeY); g.stroke();
    g.restore();
    g.fillStyle = 'rgba(4,5,10,0.55)'; g.fillRect(0, judgeY + 16, W, H - judgeY - 16);
    for (let i = 0; i < 4; i++) {
      const cx = i * laneW + laneW / 2;
      g.save(); g.translate(cx, judgeY); g.rotate(Math.PI / 4);
      g.fillStyle = 'rgba(10,12,20,0.96)'; g.strokeStyle = 'rgba(255,214,140,0.9)'; g.lineWidth = 2;
      g.fillRect(-5.5, -5.5, 11, 11); g.strokeRect(-5.5, -5.5, 11, 11);
      g.restore();
    }
  }
  function rhythmFrame() {
    if (!R || !R.running || R.done) return;
    const now = performance.now();
    const songMs = now - R.startPerf;
    resizeRhythmCanvas();
    const S = R.session;
    // schedule drum cues ~280 ms ahead on the WebAudio clock
    if (audio.ctx) {
      while (R.cueIdx < R.cues.length && R.cues[R.cueIdx].t <= songMs + 280) {
        const c = R.cues[R.cueIdx++];
        if (c.t >= songMs - 120) audio.drumHit(c.kind, Math.max(0, (R.startPerf + c.t - now) / 1000), c.gain);
      }
    } else { R.cueIdx = R.cues.length; }
    S.update(songMs);
    drainFx();
    dojang.playTime = clamp(((songMs - LEAD_MS) / 1000) * R.speed, 0, tl.duration);
    updateRhythmHud(songMs);
    updateRhythmOverlay(songMs);
    drawRhythm(songMs, now);
    if (songMs >= S.duration) finishRhythm();
  }
  function resultHTML(res, rec, xpGain) {
    const pct = (v, max) => Math.round(clamp(v / max, 0, 1) * 100);
    return `<div class="res-card grade-${esc(res.grade)}">
      <div class="res-hero">
        <div class="res-grade">
          <div class="res-letter">${esc(res.grade)}</div>
          <div class="res-stars">${starStr(res.stars)}</div>
          <div class="res-grade-zh">${esc(res.gradeZh)}</div>
        </div>
        <div class="res-total">
          <div class="res-num">${res.total.toFixed(2)}<span>/ 10.00</span></div>
          <div class="res-cap">训练参考分 · 非官方裁判评分</div>
          ${rec.isBest ? '<div class="best-flag">新纪录 · NEW BEST</div>' : `<div class="res-prev">历史最佳 ${rec.prevBest.toFixed(2)}</div>`}
        </div>
      </div>
      <div class="res-bars">
        <div class="res-bar-row">
          <div class="rb-head"><span>准确性 <em>Accuracy</em></span><b>${res.acc.toFixed(2)} <i>/ 4.0</i></b></div>
          <div class="bar blue"><i style="width:${pct(res.acc, 4)}%"></i></div>
        </div>
        <div class="res-bar-row">
          <div class="rb-head"><span>表现力 <em>Presentation</em></span><b>${res.pres.toFixed(2)} <i>/ 6.0</i></b></div>
          <div class="bar gold"><i style="width:${pct(res.pres, 6)}%"></i></div>
        </div>
        <div class="res-subbars">
          <div><span>节奏稳定</span><div class="bar sm"><i style="width:${pct(res.rhythm, 2)}%"></i></div><b>${res.rhythm.toFixed(2)}</b></div>
          <div><span>力道与连击</span><div class="bar sm"><i style="width:${pct(res.power, 2)}%"></i></div><b>${res.power.toFixed(2)}</b></div>
          <div><span>气合与气势</span><div class="bar sm"><i style="width:${pct(res.energy, 2)}%"></i></div><b>${res.energy.toFixed(2)}</b></div>
        </div>
      </div>
      <div class="res-stats">
        <div><b>${res.counts.perfect}</b><span>Perfect</span></div>
        <div><b>${res.counts.good}</b><span>Good</span></div>
        <div><b>${res.counts.miss}</b><span>Miss</span></div>
        <div><b>${res.counts.stray}</b><span>误键</span></div>
        <div><b>${res.maxCombo}</b><span>最大连击</span></div>
        <div><b>${res.kihap.hit}/${res.kihap.total}</b><span>气合</span></div>
      </div>
      <div class="res-xp">
        <span>获得 <b>+${xpGain}</b> XP</span>
        <small>${Math.round(res.total * 10)} 基础 + ${res.stars * 15} 星级${res.grade === 'S' ? ' + 30 神形兼备' : ''}</small>
      </div>
      <div class="res-actions">
        <button type="button" class="btn btn-primary" data-act="ragain" data-sfx="ui">↻ 再来一次</button>
        <button type="button" class="btn btn-soft" data-tab-go="teach" data-sfx="ui">回到教学演示</button>
        <button type="button" class="btn btn-text" data-tab-go="knowledge" data-sfx="back">看知识卡</button>
      </div>
      <p class="pane-note">评分映射：Good −${ACC_PENALTY.good} / Miss −${ACC_PENALTY.miss} / 误键 −${ACC_PENALTY.stray} 计入准确性 4.0；节奏稳定、力道与连击、气合与气势各 2.0 计入表现力 6.0。仅用于训练反馈。</p>
    </div>`;
  }
  function finishRhythm() {
    if (!R || R.done) return;
    R.done = true; R.running = false;
    const res = R.session.finalize();
    const xpGain = Math.round(res.total * 10) + res.stars * 15 + (res.grade === 'S' ? 30 : 0);
    const rec = progress.recordPoomsae(form.id, res);
    progress.addXp(xpGain);
    ctx.refreshTopbar();
    dojang.playTime = tl.duration;
    if (res.grade === 'S' || res.grade === 'A') audio.fanfare();
    else if (res.grade === 'B') audio.scoreChime(4);
    else audio.good();
    if (dpBestEl) dpBestEl.textContent = `最佳 ${rec.next.best.toFixed(2)} ${starStr(rec.next.stars)}`;
    const pane = tabBody.querySelector('.rhythm-pane');
    const playEl = tabBody.querySelector('#rh-play');
    if (playEl) playEl.hidden = true;
    const resEl = document.createElement('div');
    resEl.id = 'rh-result';
    resEl.className = 'rhythm-result';
    resEl.innerHTML = resultHTML(res, rec, xpGain);
    pane.appendChild(resEl);
    if (rec.isBest) ctx.toast(`新纪录！${res.total.toFixed(2)} 分 · ${res.grade} 级`, { kind: 'gold' });
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function giveUpRhythm() {
    if (!R) return;
    R.running = false; R.done = true; R = null;
    const playEl = tabBody.querySelector('#rh-play'); if (playEl) playEl.remove();
    const setupEl = tabBody.querySelector('#rh-setup'); if (setupEl) setupEl.hidden = false;
    dojang.playTime = 0;
    dojang.setSpeed(1);
  }

  // -------------------------------------------------------- knowledge mode ---
  function knowledgeHTML() {
    const stances = [...new Set(form.counts.map((c) => c.stance))].filter((s) => STANCE_ZH[s]);
    const techs = [];
    form.counts.forEach((c) => c.parts.forEach((p) => { if (!techs.includes(p[0])) techs.push(p[0]); }));
    const corePoints = techPointsForForm(form);
    return `<section class="pane know-pane">
      <div class="k-card">
        <h4>品势释义 <span class="ko">품새의 뜻</span></h4>
        <p>${esc(form.meaning)}</p>
      </div>
      <div class="k-card">
        <h4>要诀</h4>
        <p>${esc(form.cue)}</p>
      </div>
      ${kukkiwonVideoCardHTML(form)}
      <div class="k-card k-split">
        <div><h5>${form.yudanja ? '品势象征' : form.basic ? '定位' : '卦象'}</h5><p class="k-big">${esc(triTxt)} <span>${esc(triName)}</span></p></div>
        <div><h5>气合</h5><p>${esc(form.kihap)}</p><small>气合（기합 Kihap）：在最后一动发力瞬间以丹田发声聚气，是品势表现力的重要组成。</small></div>
      </div>
      <div class="k-card">
        <h4>口令与术语 <span class="ko">구령</span></h4>
        <ul class="term-list">
          <li><b>차렷</b><span>Charyeot</span><em>立正</em></li>
          <li><b>경례</b><span>Gyeongnye</span><em>敬礼</em></li>
          <li><b>준비</b><span>Junbi</span><em>准备</em></li>
          <li><b>시작</b><span>Sijak</span><em>开始</em></li>
          <li><b>기합</b><span>Kihap</span><em>气合</em></li>
          <li><b>끝</b><span>Kkeut</span><em>结束（道馆常用）</em></li>
        </ul>
        <p class="k-note">口令为韩语罗马字转写，各道馆实际口令与发音可能略有差异。</p>
      </div>
      <div class="k-card">
        <h4>本套站姿 <span class="ko">서기</span></h4>
        <ul class="chip-list">${stances.map((s) => `<li>${esc(STANCE_ZH[s])}</li>`).join('')}</ul>
      </div>
      <div class="k-card">
        <h4>本套动作术语 <span class="ko">기술</span>（${techs.length} 项）</h4>
        <table class="tech-table">
          <thead><tr><th>中文</th><th>韩文</th><th>英文</th></tr></thead>
          <tbody>${techs.map((code) => {
            const t = TECHS[code];
            return `<tr><td>${esc(t.zh)}</td><td class="kr">${esc(t.ko)}</td><td class="en">${esc(t.en)}</td></tr>`;
          }).join('')}</tbody>
        </table>
      </div>
      ${corePoints.length ? `<div class="k-card k-tech-points">
        <h4>核心技法四阶段要点 <span class="tp-note">教学要点（非官方原文）</span></h4>
        <p class="k-note">下列 ${corePoints.length} 项为本套出现的核心技法，按「蓄势 → 转体发力 → 击打定格 → 回收复位」四阶段拆解；可与上方 3D 逐动演示对照学习。文字为教学整理，非国技院官方教材原文；点击「韩语朗读」仅在手势后由浏览器语音合成朗读韩语名称。</p>
        ${techPointsHTML(corePoints, { heading: false })}
      </div>` : ''}
      <div class="k-card">
        <h4>黑带品势 <span class="ko">유단자 품새</span></h4>
        <p class="k-note">九套黑带品势（高丽 — 一如）已全部提供原位 3D 序列演示、知识页与节奏演武；因公开资料未给出完整走位方向与转向角度，3D 演示为原地近似序列，不是国技院官方动作标准影像。</p>
        <div class="yd-mini-list">
          ${YUDANJA.map((y) => `<div class="yd-mini"><div class="yd-mini-head"><b>${esc(y.name)}</b><span class="kr">${esc(y.ko)}</span><i>${esc(y.dan)}</i></div><p>${esc(y.meaning)}</p><small>${esc(y.moves)} · 气合 ${esc(y.kihap)} · 象征 ${esc(y.symbol)}</small></div>`).join('')}
        </div>
      </div>
      <p class="pane-note">动作与术语依据国技院公开品势资料及多方文字资料交叉整理；本作非国技院官方产品。</p>
    </section>`;
  }

  // ------------------------------------------------------------------ tabs ---
  function stopDojangCallbacks() {
    dojang.onEvent = null;
    dojang.onCountEnd = null;
    dojang.onLoop = null;
  }
  function updateTabsUI() {
    tabsEl.querySelectorAll('.tab-btn').forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  function enterTab(next) {
    stopKoreanSpeech();
    if (tab === 'rhythm' && R && R.running) { R.running = false; }
    if (tab === 'teach') dojang.setPlaying(false);
    stopDojangCallbacks();
    dojang.setPlaying(false);
    tab = next;
    tabBody.dataset.ready = next;
    stageHint.hidden = tab !== 'teach';
    updateTabsUI();
    if (tab === 'teach') {
      dojang.setSpeed(1);
      dojang.seekCount(cur);
      dojang.onEvent = onDojangEvent;
      dojang.onCountEnd = onDojangCountEnd;
      dojang.loop = false;
      if (playState === 'step') playState = 'paused';
      renderTeach();
    } else if (tab === 'rhythm') {
      dojang.playTime = 0; dojang.stopAt = null; dojang.loop = false;
      renderRhythm();
    } else {
      dojang.playTime = tl.duration; dojang.stopAt = null; dojang.loop = false;
      tabBody.innerHTML = knowledgeHTML();
    }
    const scroller = root.querySelector('.detail-panel');
    if (scroller) scroller.scrollTop = 0;
  }
  function openTab(next) {
    if (!['teach', 'rhythm', 'knowledge'].includes(next) || next === tab) return;
    enterTab(next);
    const newHash = `#/poomsae/${form.id}/${next}`;
    if (location.hash !== newHash) history.replaceState(null, '', newHash);
  }

  // -------------------------------------------------------------- listeners ---
  const onTabsClick = (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) openTab(b.dataset.tab);
  };
  const onBodyClick = (e) => {
    if (e.target.closest('[data-lane]')) return; // lanes use pointerdown
    if (handleSpeechClick(e.target)) return;
    const el = e.target.closest('[data-act]');
    if (el) {
      const act = el.dataset.act;
      if (act === 'play') { onPlayToggle(); return; }
      if (act === 'replay') { onReplay(); return; }
      if (act === 'prev') { jumpTo(cur - 1); return; }
      if (act === 'next') { jumpTo(cur + 1); return; }
      if (act === 'speed') { setSpeed(Number(el.dataset.v)); return; }
      if (act === 'cam') { setCam(el.dataset.v); return; }
      if (act === 'jump') { jumpTo(Number(el.dataset.i)); return; }
      if (act === 'rspeed') { rSpeed = Number(el.dataset.v); syncRSpeed(); return; }
      if (act === 'rstart' || act === 'ragain') { startRhythm(); return; }
      if (act === 'rgiveup') { giveUpRhythm(); return; }
      return;
    }
    const mapNode = e.target.closest('[data-map-jump]');
    if (mapNode) { jumpTo(Number(mapNode.dataset.mapJump)); return; }
    const tabGo = e.target.closest('[data-tab-go]');
    if (tabGo) openTab(tabGo.dataset.tabGo);
  };
  const onBodyPointerDown = (e) => {
    const el = e.target.closest('[data-lane]');
    if (!el) return;
    e.preventDefault();
    pressLane(el.dataset.lane);
  };
  const onKeyDown = (e) => {
    if (e.repeat) return;
    if (ctx.modalOpen()) return;
    if (tab === 'rhythm') {
      if (R && R.running && !R.done) {
        const lane = KEY_LANE[e.code];
        if (lane) { e.preventDefault(); pressLane(lane); }
        else if (e.code === 'Escape') { e.preventDefault(); giveUpRhythm(); }
      }
      return;
    }
    if (tab === 'teach') {
      const onCtl = e.target && e.target.closest && e.target.closest('button,a,input,select,textarea,[role="button"]');
      if ((e.code === 'Space' || e.code === 'Enter') && onCtl) return;
      if (e.code === 'Space') { e.preventDefault(); onPlayToggle(); }
      else if (e.code === 'ArrowRight') { e.preventDefault(); jumpTo(cur + 1); }
      else if (e.code === 'ArrowLeft') { e.preventDefault(); jumpTo(cur - 1); }
    }
  };
  tabsEl.addEventListener('click', onTabsClick);
  tabBody.addEventListener('click', onBodyClick);
  tabBody.addEventListener('pointerdown', onBodyPointerDown);
  window.addEventListener('keydown', onKeyDown);

  // initial
  enterTab(initialTab);

  const unsubFrame = ctx.onFrame(() => {
    if (tab === 'teach') teachFrame();
    else if (tab === 'rhythm') rhythmFrame();
  });

  return {
    unmount() {
      unsubFrame && unsubFrame();
      stopKoreanSpeech();
      if (R) { R.running = false; R.done = true; }
      stopDojangCallbacks();
      dojang.setPlaying(false);
      dojang.loop = false;
      dojang.stopAt = null;
      tabsEl.removeEventListener('click', onTabsClick);
      tabBody.removeEventListener('click', onBodyClick);
      tabBody.removeEventListener('pointerdown', onBodyPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}
