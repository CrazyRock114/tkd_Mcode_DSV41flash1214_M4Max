// Sparring (kyorugi) view v2 — wraps KyorugiMatch v2 + ArenaWorld with HUD,
// keyboard/touch input (12 attacks, 9 steps, feint, 3 guard lines), distance
// meter, exam mode (?exam=1, single round vs the grade's AI) and result/replay.
import {
  KyorugiMatch, AI_LEVELS, AI_MAX, ACTIONS, ACTION_ORDER, STEPS, STEP_IDS, FEINT,
  METHODS, GJ_REASONS, LINE_ZH, PARRY_WINDOW, COMBO_RECIPES, SETUP_RECIPES, distZone, scoreDisplay,
} from '../game/kyorugi.js';
import { progress } from '../game/progress.js';
import { hudMainView } from '../game/hud.js';
import { rankShort } from '../data/ranks.js';
import { audio } from '../game/audio.js';
import { esc, fmtTime, clamp } from './dom.js';
import { saveReplay, loadReplay } from './replay.js';

const AI_DESC = {
  1: '动作慢、很少反击，会格挡但常挡错线；适合熟悉 12 招、步法与距离。',
  2: '会格挡也会反击，开始用滑步与简单连招，会抓你的收招硬直。',
  3: '反应快，会用晃动与组合腿法，偶尔精准格挡并冲刺闪身。',
  4: '全国冠军强度：步法灵活、连招熟练、格挡线路判断准，重击后能接追击。',
  5: '世界大师：极少失误，会读晃动、抓截击、用后旋踢破防，几乎每招都有后续。',
};

const KEY_ATTACK = {
  KeyJ: 'punch', KeyY: 'front', KeyT: 'push', KeyK: 'round', KeyL: 'high', KeyP: 'axe',
  KeyI: 'side', KeyH: 'back', KeyO: 'hook', KeyN: 'narae', KeyM: 'tornado', KeyU: 'spin',
};
const ATTACK_KEY = {
  punch: 'J', front: 'Y', push: 'T', round: 'K', high: 'L', axe: 'P',
  side: 'I', back: 'H', hook: 'O', narae: 'N', tornado: 'M', spin: 'U',
};
const KEY_STEP = {
  KeyQ: 'frontslide', KeyE: 'backslide', KeyR: 'frontstep', KeyF: 'backstep', KeyC: 'switch',
  KeyZ: 'diagfwdL', KeyX: 'diagfwdR', KeyV: 'diagbackL', KeyB: 'diagbackR',
};
const STEP_KEY = {
  frontslide: 'Q', backslide: 'E', frontstep: 'R', backstep: 'F', switch: 'C',
  diagfwdL: 'Z', diagfwdR: 'X', diagbackL: 'V', diagbackR: 'B',
};
const GUARD_CODE = {
  Digit1: 'high', Numpad1: 'high', Digit2: 'mid', Numpad2: 'mid', Digit3: 'low', Numpad3: 'low',
};
const GUARD_SHORT = { high: '上段', mid: '中段', low: '下段' };
const LANE_ZH = { high: '上段线', mid: '中段线', low: '下段线' };
const LANE_CLS = { high: 'l-high', mid: 'l-mid', low: 'l-low' };

/**
 * B9: pure builder for the result-card header (score line + golden detail).
 * Used by showResult and exported so the golden-round wording can be checked
 * against the replay page without playing a full match.
 */
export function resultHeadHTML(res, win, data) {
  const isExam = !!data.exam;
  const m = METHODS[res.method];
  const sd = scoreDisplay(res);
  const pf = sd.arr[0], pa = sd.arr[1], diff = pf - pa;
  const scoreLine = isExam ? `单局 ${pf} : ${pa} · 净胜 ${diff >= 0 ? '+' : ''}${diff} 分` : sd.main;
  const scoreDetail = sd.detail ? `<div class="rs-score-sub">${esc(sd.detail)}</div>` : '';
  if (isExam) {
    return `<div class="eyebrow">${data.passed ? 'EXAM PASSED · 합격' : 'EXAM FAILED · 불합격'}</div>
        <h2>${data.passed ? '考核通过' : '考核未通过'}</h2>
        <div class="rs-method"><b>${data.passed ? '实战科目通过' : '实战科目未通过'}</b><span>${m ? `${esc(res.method)} · ${esc(m.en)}` : esc(res.method)}</span></div>
        <div class="rs-score">${scoreLine}</div>${scoreDetail}`;
  }
  return `<div class="eyebrow">${win ? 'VICTORY · 승' : 'DEFEAT · 패'}</div>
        <h2>${win ? '胜 利' : '惜 败'}</h2>
        <div class="rs-method">${m ? `<b>${esc(m.zh)}</b><span>${esc(res.method)} · ${esc(m.en)}</span>` : `<b>${esc(res.method)}</b>`}</div>
        <div class="rs-score">${esc(scoreLine)}</div>${scoreDetail}`;
}

export function mountSparring(root, ctx) {
  const arena = ctx.showArena();
  const examMode = /[?&]exam=1\b/.test(location.hash || '');
  const opts = { aiLevel: 2, quick: true, gapEnd: progress.settings.gap20 !== false };

  let state = 'setup'; // setup | fight | result
  let match = null;
  let paused = false;
  const keys = new Set();
  const touchSet = new Set();
  const guardKeys = []; // held guard lines, last = active
  let guardTouch = null;
  let queue = { attack: null, step: null, feint: false, dash: null, guardPress: false };
  let els = {};
  let bannerTimer = 0, calloutTimer = 0, resultTimer = 0;
  let hudCache = {};

  // ------------------------------------------------------------- helpers -----
  function examInfoSafe() {
    const info = progress.examInfo();
    if (info.isTop || !info.plan || !info.plan.sparring) return null;
    return { info, sp: info.plan.sparring };
  }

  function controlsRefHTML() {
    const guardRows = Object.keys(GUARD_SHORT).map((k) => `<div class="kg-row"><kbd>${k === 'high' ? '1' : k === 'mid' ? '2' : '3'}</kbd><span>${LANE_ZH[k]}格挡（${k === 'high' ? '头' : k === 'mid' ? '躯干' : '前踢/推踢'}）</span></div>`).join('');
    const stepRows = STEP_IDS.map((id) => {
      const S = STEPS[id];
      const k = STEP_KEY[id];
      const hint = S.kind === 'back' ? '闪前踢/推踢/直拳' : S.kind === 'diag' ? '闪高线/直拳' : S.kind === 'switch' ? '换架·闪下段线' : '抢距离';
      return `<div class="kg-row"><kbd>${k}</kbd><span>${S.zh} <em>${hint}</em></span></div>`;
    }).join('');
    const atkRows = ACTION_ORDER.map((id) => {
      const A = ACTIONS[id];
      return `<div class="kg-row"><kbd>${ATTACK_KEY[id]}</kbd><span>${A.zh} <em>${A.pts} 分 · ${LANE_ZH[A.lane]}</em></span></div>`;
    }).join('');
    return `<div class="kg-cols">
      <div class="kg-col">
        <div class="kg-h">移动与防守</div>
        <div class="kg-row"><span class="kg-keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span>移动（自动面向对手）</span></div>
        ${guardRows}
        <div class="kg-row"><kbd>G</kbd><span>晃动 <em>0.10s 后可接招/步法</em></span></div>
        <div class="kg-row"><kbd>Shift</kbd><span>冲刺闪避 <em>前 0.2s 无敌</em></span></div>
        <div class="kg-row"><kbd>Esc</kbd><span>暂停</span></div>
      </div>
      <div class="kg-col">
        <div class="kg-h">步伐 <small>Q / E 快速连按 = 2 连滑步</small></div>
        ${stepRows}
      </div>
      <div class="kg-col">
        <div class="kg-h">攻击 <small>命中或被挡后收招 25% 即可取消接招</small></div>
        ${atkRows}
      </div>
    </div>`;
  }

  function limitsHTML() {
    return `<details class="sp-limits">
      <summary>规则模拟范围与游戏化机制披露（如实说明）</summary>
      <ul>
        <li><b>赛制</b>：自由实战为三局总分 + 黄金局 + 20 分差 PTG + 10 次 Gam-jeom 判 PUN；未实现 WT「三局两胜制」的逐局胜负流程。考核模式为单局 1:00：总分高者胜（PTF），平局按优势判定（SUP），无黄金局。</li>
        <li><b>分值</b>：拳 1 分、踢躯干 2 分、踢头 3 分；转身踢躯干 4 分（后踢等）、转身踢头 6 分（旋风踢 / 后旋踢）；双飞两段各 2 分；勾踢 / 下劈 / 高横踢按头部 3 分。转身踢头部得分要求转身动作完整（本作按动作表判定）。</li>
        <li><b>游戏化机制（非 WT 竞赛规则）</b>：12 招、9 种步伐、2 连滑步、晃动、三线格挡与精准格挡均为可玩性设计；射程、起手 / 收招时间、体力消耗、AI 概率参数为游戏内调校，不是运动科学测量。</li>
        <li><b>三线格挡映射</b>：上段线 = 高横踢 / 下劈 / 勾踢 / 旋风踢 / 后旋踢；中段线 = 直拳 / 横踢 / 侧踢 / 后踢 / 双飞；下段线 = 前踢 / 推踢。真实竞技中躯干以下不计分，本项目为可玩性把前踢 / 推踢划为下段线。</li>
        <li><b>精准格挡</b>：在命中前 ≤ ${PARRY_WINDOW.toFixed(2)} 秒内按下正确线路的格挡 → 打断对手（失衡 0.30 秒）并回复 5 体力；普通正确线格挡消耗体力 3 + 分值 × 1.2；后旋踢可击破普通格挡（耗 20 体力后仍命中），精准格挡仍可挡下。</li>
        <li><b>步法闪避（游戏化判定）</b>：处于步法移动阶段时，后滑 / 后撤 / 斜撤类闪开前踢、推踢、直拳；斜上 / 斜撤类闪开非转身的高段线或直拳；跳换步闪开下段线；冲刺前 0.2 秒无敌。步法期间被命中不享受闪避。</li>
        <li><b>连招取消</b>：命中或被挡后收招进行到 25% 即可取消接下一招（空击为 65%）；连段每段起手 ×0.84、体力 +2；步法接招 ×0.86；晃动接招 ×0.85；跳换步后 1 秒内 ×0.82。收到输入指令后最多缓冲 0.32 秒（步法 0.30 秒）。</li>
        <li><b>电子护具（PSS）简化</b>：进入攻击范围且未被格挡 / 闪避 / 冲刺无敌即得分，不模拟击打力度，也不模拟边裁判分。</li>
        <li><b>Gam-jeom</b>：仅越出边界线（引擎按半径 ${4.0} m 圆形判定；真实竞赛区为 8m × 8m 方形 + 安全区）、消极（7.5 秒警告、12.5 秒判罚）；倒地、抓抱、举腿阻挡等其余禁止行为未纳入。最后 10 秒内出界 / 消极判罚对对手 +2 分（12.3.5.1）；黄金局先得 2 分或对手 2 次判罚者胜，打满 1 分钟按 15.4 条优势判定。</li>
        <li><b>复盘</b>：10Hz 位置 / 动作快照 + 事件时间轴，仅保留最近一场于本次浏览器会话；教练式建议由规则脚本自动生成，仅供参考。腰带、XP、考级为游戏内进度，不代表国技院官方段位；本作非 WT 官方赛事模拟器。</li>
      </ul>
    </details>`;
  }

  // ------------------------------------------------------------- templates ---
  function examSetupHTML() {
    const ex = examInfoSafe();
    if (!ex) {
      return `<div class="sp-setup">
        <div class="sp-setup-inner glass-strong">
          <div class="eyebrow">EXAM · 겨루기</div>
          <h2 class="sp-title">暂无实战考核</h2>
          <p class="sp-sub">当前没有可考的实战科目（可能已达黑带九段，或考级数据未初始化）。可以回到考级页查看九科考核，或直接进行自由实战。</p>
          <div class="sp-start-row">
            <a class="btn btn-primary" href="#/train" data-sfx="select">返回考级</a>
            <a class="btn btn-soft" href="#/sparring" data-sfx="ui">自由实战</a>
          </div>
        </div>
      </div>`;
    }
    const { info, sp } = ex;
    const ai = clamp(sp.ai, 1, AI_MAX);
    const L = AI_LEVELS[ai];
    const margin = sp.margin || 0;
    const subj = info.subjects.sparring;
    return `<div class="sp-setup sp-exam">
      <div class="sp-setup-inner glass-strong">
        <div class="eyebrow">EXAM · 겨루기 · 考级实战考核</div>
        <h2 class="sp-title">实战考核</h2>
        <p class="sp-sub">${esc(rankShort(info.cur))} → ${esc(rankShort(info.next))} · 九科之「实战」${subj && subj.passed ? '（已通过，可重考刷新最佳）' : ''}</p>
        <div class="exam-brief">
          <div class="eb-row"><span>赛制</span><b>单局 1:00 · 无黄金局</b></div>
          <div class="eb-row"><span>对手</span><b>${esc(L.zh)}（LV.${ai} · ${esc(L.en)}）</b></div>
          <div class="eb-row"><span>通过条件</span><b>${margin > 0 ? `蓝方取胜且净胜 ≥ ${margin} 分` : '蓝方取胜（平局按优势判定 SUP）'}</b></div>
          <div class="eb-row"><span>判定</span><b>单局总分高者胜（PTF）；平局按优势判定（SUP）</b></div>
          <div class="eb-row"><span>当前科目</span><b>${subj && subj.passed ? `已通过 · 最佳 ${subj.best} 分` : '尚未通过'} · 本考核已通过 ${info.done}/9 科</b></div>
        </div>
        ${controlsRefHTML()}
        ${limitsHTML()}
        <div class="sp-start-row">
          <button type="button" class="btn btn-primary btn-xl" data-sp="start" data-sfx="select">开始考核赛 <span class="arr">→</span></button>
          <a class="btn btn-soft" href="#/train" data-sfx="back">返回考级</a>
        </div>
        <p class="sp-foot">考核结果会自动记入「考级训练 → 实战」科目；非官方独立教学游戏。</p>
      </div>
    </div>`;
  }

  function setupHTML() {
    if (examMode) return examSetupHTML();
    const sp = progress.state.sparring;
    const hasReplay = !!loadReplay();
    return `
    <div class="sp-setup">
      <div class="sp-setup-inner glass-strong">
        <div class="eyebrow">KYORUGI · 겨루기 · WT RULES 2026-06</div>
        <h2 class="sp-title">实战竞技</h2>
        <p class="sp-sub">三局总分制（战平进入 1 分钟黄金局）。12 种拳腿、9 种步伐、2 连滑步、晃动、上 / 中 / 下三线格挡与精准格挡——先控距离与时机，再用连招拿分。</p>

        <div class="sp-block">
          <div class="sp-label">选择对手 <em>AI 难度（5 档）</em></div>
          <div class="ai-grid ai-grid-5">
            ${Array.from({ length: AI_MAX }, (_, i) => i + 1).map((lv) => {
              const L = AI_LEVELS[lv];
              return `<button type="button" class="ai-card${opts.aiLevel === lv ? ' on' : ''}" data-ai="${lv}" data-sfx="ui" aria-pressed="${opts.aiLevel === lv}">
                <div class="ai-top"><span class="ai-lv">LV.${lv}</span><span class="ai-en">${L.en}</span></div>
                <b class="ai-name">${L.zh}</b>
                <p>${AI_DESC[lv]}</p>
                <div class="ai-bars">
                  <div><span>格挡</span><i><u style="width:${Math.round(L.guard * 100)}%"></u></i></div>
                  <div><span>反应</span><i><u style="width:${Math.round((1 - L.react) * 100)}%"></u></i></div>
                  <div><span>进攻</span><i><u style="width:${Math.round(L.aggro * 100)}%"></u></i></div>
                  <div><span>连招</span><i><u style="width:${Math.round(L.combos * 100)}%"></u></i></div>
                  <div><span>步法</span><i><u style="width:${Math.round(L.steps * 100)}%"></u></i></div>
                  <div><span>精准</span><i><u style="width:${Math.round(L.parry * 100)}%"></u></i></div>
                </div>
              </button>`;
            }).join('')}
          </div>
        </div>

        <div class="sp-row2">
          <div class="sp-block">
            <div class="sp-label">比赛时长</div>
            <div class="seg seg-big">
              <button type="button" data-len="quick" class="${opts.quick ? 'on' : ''}" data-sfx="ui"><b>快速赛</b><span>1:00 × 3 局</span></button>
              <button type="button" data-len="std" class="${!opts.quick ? 'on' : ''}" data-sfx="ui"><b>标准赛</b><span>2:00 × 3 局</span></button>
            </div>
            <p class="sp-hint">每局间休息 1:00。依据 WT 规则第 7.2 条，技术代表可将每局调整为 1 分钟——快速赛据此设置。</p>
          </div>
          <div class="sp-block">
            <div class="sp-label">规则选项</div>
            <label class="switch-row">
              <input type="checkbox" id="chk-gap" ${opts.gapEnd ? 'checked' : ''} />
              <span class="switch" aria-hidden="true"></span>
              <div><b>20 分差提前结束（PTG）</b><small>第 2 局结束或第 3 局中分差达到 20 分即判分差胜。关闭仅用于练习打满三局。</small></div>
            </label>
            <div class="sp-record">战绩：<b>${sp.wins}</b> 胜 <b>${sp.losses}</b> 负 · 最佳连击 ${sp.bestCombo} · 步法累计 ${sp.steps || 0} 次 · 精准格挡 ${sp.parries || 0} 次${sp.last ? ` · 上一场 ${sp.last.win ? '胜' : '负'} ${sp.last.pf}:${sp.last.pa}（${esc(METHODS[sp.last.method]?.zh || sp.last.method || '')}）` : ''}</div>
            ${hasReplay ? `<a class="sp-replay-link" href="#/replay" data-sfx="select">查看上一场复盘分析 <span class="arr">→</span></a>` : ''}
          </div>
        </div>

        <div class="sp-controls-ref">
          <div class="sp-label">操作方式 <em>键盘 · 触屏自动显示按键面板</em></div>
          ${controlsRefHTML()}
        </div>

        <details class="sp-combos">
          <summary>连招与接招示例（命中或被挡后可取消接下一招）</summary>
          <div class="combo-cols">
            <div>
              <div class="kg-h">腿法 / 拳法连招</div>
              <ul>${COMBO_RECIPES.map((r) => `<li><b>${esc(r.name)}</b><span>${esc(r.pts)} · 建议 ${r.lv} 级</span></li>`).join('')}</ul>
            </div>
            <div>
              <div class="kg-h">步法 / 晃动接招</div>
              <ul>${SETUP_RECIPES.map((r) => `<li><b>${esc(r.name)}</b></li>`).join('')}</ul>
              <p class="combo-tip">要点：命中/被挡后收招进行到 25% 即可取消（空击 65%）；晃动 0.10 秒后可取消接招；步法移动后段可取消接招；跳换步后 1 秒内起手更快。</p>
            </div>
          </div>
        </details>

        ${limitsHTML()}

        <div class="sp-start-row">
          <button type="button" class="btn btn-primary btn-xl" data-sp="start" data-sfx="select">开始比赛 <span class="arr">→</span></button>
          <span class="sp-foot">非官方独立教学游戏 · 规则依据 WT 2026-06 · 黄金局前同样有 1:00 休息（可跳过）</span>
        </div>
      </div>
    </div>`;
  }

  function fightHTML() {
    const sideHTML = (id, name, sub) => `
      <div class="sb-side ${id}" id="${id}-side">
        <div class="sb-name"><i class="sb-dot"></i><b>${name}</b><span>${sub}</span></div>
        <div class="sb-main">
          <div class="sb-rs"><b id="${id}-rs">0</b><span>本局</span></div>
          <div class="sb-tot"><em id="${id}-total-label">总分</em><b id="${id}-total">0</b></div>
        </div>
        <div class="sb-stam" id="${id}-stam-wrap"><i id="${id}-stam" style="width:100%"></i><span class="sb-stam-lbl">体力</span></div>
        <div class="sb-gj"><span>判罚 GJ</span><div class="gj-pips" id="${id}-gj"></div></div>
        <div class="sb-pop" id="${id}-pop"></div>
      </div>`;
    const atkTouch = ACTION_ORDER.map((id) => {
      const A = ACTIONS[id];
      return `<button type="button" class="tb tb-atk ${LANE_CLS[A.lane]}" data-touch-attack="${id}">${A.zh}<small>${A.pts}</small></button>`;
    }).join('');
    const stepTouch = STEP_IDS.map((id) => `<button type="button" class="tb tb-step" data-touch-step="${id}">${STEPS[id].zh}</button>`).join('');
    return `
    <div class="sp-fight" id="sp-fight">
      <div class="sb-hud">
        ${sideHTML('blue', '蓝方', 'YOU · 청')}
        <div class="sb-center">
          <div class="sb-round" id="sb-round">第 1 局</div>
          <div class="sb-clock" id="sb-clock">01:00</div>
          <div class="sb-sub" id="sb-sub">ROUND 1 / 3</div>
        </div>
        ${sideHTML('red', '红方', 'AI · <em id="red-ai-name">市队选手</em>')}
      </div>
      <div class="sb-banner" id="sb-banner" aria-live="polite"><b></b><span></span></div>
      <div class="sb-callout" id="sb-callout" aria-hidden="true"><b></b><span></span></div>
      <div class="sb-feed" id="sb-feed" aria-live="polite"></div>

      <div class="sb-widgets">
        <div class="sb-dist" id="sb-dist" data-zone="far">
          <div class="sbd-top">
            <span class="sbd-lbl">距离</span><b id="sb-dist-v">2.50 m</b><em id="sb-dist-zone">远距</em>
          </div>
          <div class="sbd-bar">
            <i class="z-close"></i><i class="z-punch"></i><i class="z-kick"></i><i class="z-far"></i>
            <u id="sb-dist-mark"></u>
          </div>
          <div class="sbd-reach" id="sb-dist-reach"></div>
          <div class="sbd-hint" id="sb-dist-hint"></div>
        </div>
        <div class="sb-gline" id="sb-gline">
          <span class="sbg-lbl">格挡</span>
          <i data-gl="high">上<kbd>1</kbd></i>
          <i data-gl="mid">中<kbd>2</kbd></i>
          <i data-gl="low">下<kbd>3</kbd></i>
          <em id="sb-gline-tip">1 上 · 2 中 · 3 下 · 临击瞬间按下 = 精准格挡</em>
        </div>
        <div class="sb-combo" id="sb-combo"></div>
      </div>

      <div class="sb-hints">
        <span><kbd>WASD</kbd> 移动</span>
        <span><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> 上/中/下格挡</span>
        <span><kbd>G</kbd> 晃动</span>
        <span><kbd>Q</kbd><kbd>E</kbd> 前后滑步（连按=2连滑）</span>
        <span><kbd>R</kbd><kbd>F</kbd> 前上/后撤</span>
        <span><kbd>C</kbd> 跳换步</span>
        <span><kbd>Z</kbd><kbd>X</kbd><kbd>V</kbd><kbd>B</kbd> 斜步</span>
        <span><kbd>Shift</kbd> 冲刺</span>
        <span><kbd>Esc</kbd> 暂停</span>
      </div>

      <div class="sb-touch" id="sb-touch">
        <div class="sbt-top">
          <div class="sb-dpad">
            <button type="button" class="tp tp-up" data-move="up" aria-label="远侧移动">▲</button>
            <button type="button" class="tp tp-left" data-move="left" aria-label="向左移动">◀</button>
            <button type="button" class="tp tp-right" data-move="right" aria-label="向右移动">▶</button>
            <button type="button" class="tp tp-down" data-move="down" aria-label="近侧移动">▼</button>
          </div>
          <div class="sbt-def">
            <div class="sbt-guards">
              <button type="button" class="tb tb-guard tg-high" data-touch-guard="high">上挡</button>
              <button type="button" class="tb tb-guard tg-mid" data-touch-guard="mid">中挡</button>
              <button type="button" class="tb tb-guard tg-low" data-touch-guard="low">下挡</button>
            </div>
            <div class="sbt-util">
              <button type="button" class="tb tb-feint" data-touch="feint">晃动</button>
              <button type="button" class="tb tb-dash" data-touch="dash">冲刺</button>
            </div>
          </div>
        </div>
        <div class="sbt-scroll sbt-attacks">${atkTouch}</div>
        <div class="sbt-scroll sbt-steps">${stepTouch}</div>
      </div>

      <div class="sb-rest" id="sb-rest" hidden></div>
      <div class="sb-pause" id="sb-pause" hidden>
        <div class="pause-card glass-strong">
          <div class="eyebrow">PAUSED · 일시정지</div>
          <h3>比赛暂停</h3>
          <p>比赛时钟与对手都已暂停。</p>
          <div class="pause-actions">
            <button type="button" class="btn btn-primary" data-pause="resume" data-sfx="ui">继续比赛 <kbd>Esc</kbd></button>
            <button type="button" class="btn btn-soft" data-pause="restart" data-sfx="ui">重新开始</button>
            <button type="button" class="btn btn-text danger" data-pause="quit" data-sfx="back">${examMode ? '退出考核' : '退出比赛'}</button>
          </div>
        </div>
      </div>
      <div class="sb-result-wrap" id="sb-result-wrap" hidden></div>
    </div>`;
  }

  function cacheEls() {
    const q = (id) => root.querySelector(`#${id}`);
    els = {
      fight: q('sp-fight'),
      blueSide: q('blue-side'), redSide: q('red-side'),
      blueRs: q('blue-rs'), redRs: q('red-rs'),
      blueTotal: q('blue-total'), redTotal: q('red-total'),
      blueTotalLabel: q('blue-total-label'), redTotalLabel: q('red-total-label'),
      blueStam: q('blue-stam'), redStam: q('red-stam'),
      blueStamWrap: q('blue-stam-wrap'), redStamWrap: q('red-stam-wrap'),
      blueGj: q('blue-gj'), redGj: q('red-gj'),
      bluePop: q('blue-pop'), redPop: q('red-pop'),
      round: q('sb-round'), clock: q('sb-clock'), sub: q('sb-sub'),
      banner: q('sb-banner'), callout: q('sb-callout'), feed: q('sb-feed'),
      rest: q('sb-rest'), pause: q('sb-pause'), resultWrap: q('sb-result-wrap'),
      redAiName: q('red-ai-name'),
      distWrap: q('sb-dist'), distV: q('sb-dist-v'), distZone: q('sb-dist-zone'),
      distMark: q('sb-dist-mark'), distReach: q('sb-dist-reach'), distHint: q('sb-dist-hint'),
      gline: q('sb-gline'), glineTip: q('sb-gline-tip'),
      combo: q('sb-combo'),
    };
  }
  function clearEls() { els = {}; }

  // ------------------------------------------------------------- HUD utils ---
  function setText(el, v) {
    if (!el) return;
    const s = String(v);
    if (el.textContent !== s) el.textContent = s;
  }
  function toggleCls(el, cls, on) {
    if (!el) return;
    if (el.classList.contains(cls) !== !!on) el.classList.toggle(cls, !!on);
  }
  function renderPips(el, n) {
    if (!el) return;
    let html = '';
    for (let i = 0; i < 10; i++) html += `<i class="${i < n ? 'on' : ''}"></i>`;
    el.innerHTML = html;
    el.classList.toggle('danger', n >= 8);
  }
  function updateHud() {
    if (!match || !els.round) return;
    const m = match;
    const view = hudMainView(m);
    setText(els.clock, view.clock);
    toggleCls(els.clock, 'low', view.low);
    setText(els.round, view.roundTxt);
    toggleCls(els.round, 'golden', view.golden);
    setText(els.sub, view.subTxt);
    setText(els.blueRs, m.blue.rs.score); setText(els.redRs, m.red.rs.score);
    setText(els.blueTotal, m.blue.total); setText(els.redTotal, m.red.total);
    const totLabel = (m.isGolden || m.cfg.singleRound) ? '总分' : '总分';
    setText(els.blueTotalLabel, totLabel); setText(els.redTotalLabel, totLabel);
    // stamina
    const bs = Math.round(Math.max(0, m.blue.stamina));
    if (bs !== hudCache.blueStam) {
      hudCache.blueStam = bs;
      if (els.blueStam) els.blueStam.style.width = `${bs}%`;
      toggleCls(els.blueStamWrap, 'low', bs < 25);
    }
    const rs = Math.round(Math.max(0, m.red.stamina));
    if (rs !== hudCache.redStam) {
      hudCache.redStam = rs;
      if (els.redStam) els.redStam.style.width = `${rs}%`;
      toggleCls(els.redStamWrap, 'low', rs < 25);
    }
    if (m.blue.gjTotal !== hudCache.bluePips) { hudCache.bluePips = m.blue.gjTotal; renderPips(els.blueGj, m.blue.gjTotal); }
    if (m.red.gjTotal !== hudCache.redPips) { hudCache.redPips = m.red.gjTotal; renderPips(els.redGj, m.red.gjTotal); }
    toggleCls(els.blueSide, 'guarding', !!m.blue.guard);
    toggleCls(els.redSide, 'guarding', !!m.red.guard);
    toggleCls(els.blueSide, 'lowstam', m.blue.stamina < 25);
    toggleCls(els.redSide, 'lowstam', m.red.stamina < 25);

    // ---- guard line indicator ----
    const gl = m.blue.guard && m.blue.guardLine ? m.blue.guardLine : null;
    const gKey = gl || '-';
    if (hudCache.gline !== gKey) {
      hudCache.gline = gKey;
      if (els.gline) els.gline.querySelectorAll('i[data-gl]').forEach((i) => i.classList.toggle('on', i.dataset.gl === gl));
    }
    const parryWin = !!(gl && m.blue.guardT <= PARRY_WINDOW && m.parryCd <= 0);
    toggleCls(els.gline, 'parry', parryWin);
    if (hudCache.gtip !== (parryWin ? 'p' : gl || '')) {
      hudCache.gtip = parryWin ? 'p' : gl || '';
      setText(els.glineTip, parryWin ? '精准格挡时机！' : (gl ? `已架 ${GUARD_SHORT[gl]}线 · 命中前 ${PARRY_WINDOW.toFixed(2)}s 按下 = 精准` : `1 上 · 2 中 · 3 下 · 临击瞬间按下 = 精准格挡`));
    }

    // ---- distance meter ----
    const d = Math.hypot(m.blue.x - m.red.x, m.blue.z - m.red.z);
    const dz = distZone(d);
    const dKey = `${d.toFixed(2)}|${dz.key}`;
    if (hudCache.dist !== dKey) {
      hudCache.dist = dKey;
      setText(els.distV, `${d.toFixed(2)} m`);
      setText(els.distZone, dz.zh);
      setText(els.distHint, dz.hint);
      if (els.distMark) els.distMark.style.left = `${clamp(d / 2.4, 0, 1) * 100}%`;
      if (els.distWrap) els.distWrap.dataset.zone = dz.key;
      if (els.distReach) {
        const reach = ACTION_ORDER.filter((id) => ACTIONS[id].range >= d + 0.02).map((id) => ACTIONS[id].zh);
        els.distReach.textContent = reach.length ? `可及：${reach.slice(0, 6).join(' / ')}${reach.length > 6 ? ' …' : ''}` : '当前距超出全部招式射程';
      }
    }

    // ---- combo / chain (cleared once the match is over) ----
    const cb = (!view.ended && m.blue.combo >= 2) ? m.blue.combo : 0;
    const ch = (!view.ended && m.blue.chain >= 2 && m.blue.act) ? m.blue.chain : 0;
    const cKey = `${cb}|${ch}`;
    if (hudCache.combo !== cKey) {
      hudCache.combo = cKey;
      if (els.combo) {
        els.combo.innerHTML = `${cb ? `<b>连击 ×${cb}</b>` : ''}${ch ? `<b class="chain">连段 ×${ch}</b>` : ''}`;
        els.combo.classList.toggle('show', !!(cb || ch));
      }
    }
  }
  function showBanner(main, sub = '', ms = 1200, cls = '') {
    const b = els.banner;
    if (!b) return;
    clearTimeout(bannerTimer);
    b.className = 'sb-banner';
    b.querySelector('b').textContent = main;
    b.querySelector('span').textContent = sub;
    void b.offsetWidth;
    b.className = `sb-banner show ${cls}`;
    if (ms > 0) bannerTimer = setTimeout(() => { if (els.banner === b) b.classList.remove('show'); }, ms);
  }
  function showCallout(main, sub, side) {
    const c = els.callout;
    if (!c) return;
    clearTimeout(calloutTimer);
    c.className = 'sb-callout';
    c.querySelector('b').textContent = main;
    c.querySelector('span').textContent = sub;
    void c.offsetWidth;
    c.className = `sb-callout show ${side}`;
    calloutTimer = setTimeout(() => { if (els.callout === c) c.classList.remove('show'); }, 950);
  }
  function popScore(side, txt) {
    const p = side === 'blue' ? els.bluePop : els.redPop;
    if (!p) return;
    p.textContent = txt;
    p.classList.remove('show');
    void p.offsetWidth;
    p.classList.add('show');
  }
  function flashStam(side) {
    const w = side === 'blue' ? els.blueStamWrap : els.redStamWrap;
    if (!w) return;
    w.classList.remove('shake');
    void w.offsetWidth;
    w.classList.add('shake');
    setTimeout(() => w.classList.remove('shake'), 420);
  }
  function addFeed(text, cls = 'info', dur = 2200) {
    const f = els.feed;
    if (!f) return;
    const d = document.createElement('div');
    d.className = `sb-feed-item ${cls}`;
    d.textContent = text;
    f.prepend(d);
    while (f.children.length > 4) f.lastElementChild.remove();
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 260); }, dur);
  }

  // ---------------------------------------------------------------- rest -----
  function showRest(e) {
    if (!els.rest) return;
    const goldenNext = e.nextRound === 'golden';
    els.rest.hidden = false;
    els.rest.innerHTML = `<div class="rest-card glass-strong">
      <div class="eyebrow">BREAK · 휴식</div>
      <h3>${goldenNext ? '三局战平 · 黄金局前休息' : '局间休息'}</h3>
      <div class="rest-time" id="rest-time">${fmtTime(Math.ceil(e.t))}</div>
      <p>${goldenNext
        ? '黄金局 1:00：前三局得分清零，先得 2 分或对手 2 次 Gam-jeom 者胜；打满 1 分钟按第 15.4 条优势判定。'
        : `下一局：第 ${e.nextRound} 局。每局开始时体力与站位重置。`}</p>
      <button type="button" class="btn btn-soft" data-act="skip-rest" data-sfx="ui">跳过休息 <kbd>Enter</kbd></button>
    </div>`;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function hideRest() {
    if (els.rest && !els.rest.hidden) { els.rest.hidden = true; els.rest.innerHTML = ''; }
  }
  function skipRest() {
    if (!match) return;
    if (match.phase === 'rest' || match.phase === 'roundEnd') {
      match.skipBreak();
      hideRest();
      processEvents(match.drain());
    }
  }

  // ------------------------------------------------------------- events ------
  function processEvents(list) { for (const e of list) handleEvent(e); }
  const nm = (id) => (ACTIONS[id] ? ACTIONS[id].zh : '攻击');

  function handleEvent(e) {
    switch (e.type) {
      case 'matchSetup': break;
      case 'roundIntro':
        if (e.golden) {
          audio.gong();
          addFeed('黄金局开始 · 前三局得分清零', 'gold', 3200);
        } else if (e.round > 1) {
          addFeed(`第 ${e.round} 局准备`, 'info', 1800);
        }
        hideRest();
        break;
      case 'countdown':
        showBanner(String(e.n), e.golden ? '黄金局 · GOLDEN ROUND' : (match.cfg.singleRound ? '考核赛 · 预备' : `第 ${match.round} 局 · ROUND ${match.round}`), 860, 'count');
        audio.tick(false);
        break;
      case 'roundStart':
        showBanner('开始', 'SHI-JAK · 시작', 900, 'go');
        audio.bell(1);
        hideRest();
        break;
      case 'attack':
        if (e.side === 'blue') {
          audio.whoosh(e.action === 'punch' ? 0.5 : (ACTIONS[e.action] && ACTIONS[e.action].spin ? 1.0 : 0.85));
          if (e.fromFeint) addFeed(`晃动接招 · ${nm(e.action)}`, 'gold', 1100);
          else if (e.chained) addFeed(`连段 ×${e.chain || 2} · ${nm(e.action)}`, 'blue', 1100);
          else if (e.fromStep) addFeed(`步法接招 · ${nm(e.action)}`, 'blue', 1000);
        } else if (e.action === 'spin' || e.action === 'tornado') audio.whoosh(0.5);
        break;
      case 'step':
        if (e.side === 'blue') {
          if (e.chained) addFeed(`连步 · ${STEPS[e.step]?.zh || ''}`, 'blue', 900);
          else if (e.fromFeint) addFeed(`晃动接步 · ${STEPS[e.step]?.zh || ''}`, 'gold', 900);
          audio.whoosh(0.32);
        }
        break;
      case 'feint':
        if (e.side === 'blue') { audio.whoosh(0.35); addFeed('晃动', 'muted', 800); }
        break;
      case 'aiBite':
        if (e.side === 'red') { addFeed('对手被晃动骗到！', 'gold', 1500); audio.good(); }
        break;
      case 'tired':
        if (e.side === 'blue') { flashStam('blue'); addFeed('体力不足，无法出招', 'warn', 1400); }
        break;
      case 'dash':
        if (e.side === 'blue') audio.whoosh(0.7);
        break;
      case 'score': {
        const mine = e.side === 'blue';
        const tag = e.tag === 'counter' ? ' · 反击' : e.tag === 'intercept' ? ' · 截击' : e.tag === 'combo' ? ' · 连招' : '';
        addFeed(`${mine ? '蓝方' : '红方'} ${nm(e.action)} 命中${e.target === 'head' ? '头部' : '躯干'} · +${e.pts}${e.spin ? ' · 转身踢' : ''}${e.follow ? ' · 第二腿' : ''}${tag}${e.golden ? '（黄金局）' : ''}`, mine ? 'blue' : 'red', 2400);
        popScore(e.side, `+${e.pts}`);
        if (mine) {
          if (e.pts >= 4) audio.hitHeavy(); else audio.hitMid();
          audio.scoreChime(e.pts);
          audio.cheer(e.pts >= 4 ? 0.7 : 0.35);
        } else {
          audio.hitLight();
          audio.ooh();
        }
        arena.shakeCam(e.pts >= 4 ? 1.3 : 0.6);
        arena.flash(mine ? '#7fb4ff' : '#ff7a6c', e.pts >= 4 ? 0.26 : 0.12);
        if (e.pts >= 4) {
          const main = e.follow ? '双飞命中！' : (e.spin ? '转身踢命中！' : '重击命中！');
          showCallout(main, `+${e.pts}${e.tag === 'counter' ? ' · 反击' : ''}`, mine ? 'blue' : 'red');
        }
        break;
      }
      case 'block': {
        const by = e.by === 'blue' ? '蓝方' : '红方';
        audio.blockHit();
        addFeed(`${by} 挡下 ${nm(e.action)}（${GUARD_SHORT[e.lane] || ''}线，−${e.cost ?? 0} 体力）`, e.by === 'blue' ? 'blue' : 'red', 1200);
        if (e.by === 'blue') flashStam('blue');
        break;
      }
      case 'parry': {
        const who = e.side === 'blue' ? '蓝方' : '红方';
        audio.blockHit(); audio.perfect();
        addFeed(`${who} 精准格挡 ${nm(e.action)}！对手失衡`, e.side === 'blue' ? 'gold' : 'warn', 1900);
        if (e.side === 'blue') { arena.flash('#ffe9a8', 0.16); showCallout('精准格挡！', `接 → 反击`, 'blue'); }
        break;
      }
      case 'wrongBlock': {
        const who = e.by === 'blue' ? '蓝方' : '红方';
        addFeed(`${who} 错线格挡：应为 ${GUARD_SHORT[e.lane] || ''}线，出的是 ${GUARD_SHORT[e.got] || ''}线`, e.by === 'blue' ? 'warn' : 'muted', 1600);
        break;
      }
      case 'guardCrush': {
        const who = e.side === 'blue' ? '蓝方' : '红方';
        audio.blockHit(); audio.hitHeavy();
        arena.shakeCam(1.0);
        addFeed(`${who} ${nm(e.action)} 击破普通格挡！`, e.side === 'blue' ? 'gold' : 'warn', 2000);
        break;
      }
      case 'guardBreak':
        if (e.side === 'blue') { addFeed('体力耗尽 · 防御崩溃', 'warn', 2000); audio.gamjeom(); }
        else addFeed('对手防御崩溃', 'gold', 1800);
        break;
      case 'evade': {
        const by = e.by === 'blue' ? '蓝方' : '红方';
        const atk = e.side === 'blue' ? '蓝方' : '红方';
        const how = e.kind === 'step' ? (STEPS[e.step]?.zh || '步法') : '冲刺';
        addFeed(`${by} ${how}闪开 ${atk} ${nm(e.action)}`, e.by === 'blue' ? 'blue' : 'muted', 1300);
        if (e.by === 'blue') audio.whoosh(0.4);
        break;
      }
      case 'whiff':
        if (e.side === 'blue') addFeed(`${nm(e.action)} 落空（距离不足）`, 'muted', 900);
        break;
      case 'gamjeom': {
        const who = e.side === 'blue' ? '蓝方' : '红方';
        const why = GJ_REASONS[e.reason] || e.reason;
        addFeed(`${who} Gam-jeom · ${why}（对手 +${e.pts}）${e.harsh ? ' · 最后 10 秒加重' : ''}`, 'warn', 3600);
        showBanner('Gam-jeom', `${who} · ${why}`, 1100, 'gj');
        audio.gamjeom();
        arena.flash('#ffb64d', 0.18);
        break;
      }
      case 'out': break; // 'gamjeom' follows immediately
      case 'passiveWarn':
        addFeed('裁判警告：消极比赛 · 请主动进攻（12.5 秒未进攻将判 Gam-jeom）', 'warn', 3200);
        audio.tick(true);
        break;
      case 'tick':
        audio.tick(e.sec <= 1);
        break;
      case 'timeUp':
        audio.whistle(true);
        showBanner('时间到', 'KEO-MAN · END OF ROUND', 1300, 'time');
        hideRest();
        break;
      case 'roundEnd': {
        const who = e.winner === 'blue' ? '蓝方' : '红方';
        if (e.tie) addFeed('三局战平 · 进入黄金局', 'gold', 3000);
        else if (e.method && !match.cfg.singleRound) addFeed(`第 ${e.round} 局结束 · ${who} ${METHODS[e.method]?.zh || e.method}`, 'gold', 3000);
        else if (!match.cfg.singleRound) addFeed(`第 ${e.round} 局结束 · ${who} 赢得本局`, 'info', 2600);
        break;
      }
      case 'rest':
        showRest(e);
        break;
      case 'matchEnd':
        onMatchEnd(e);
        break;
      default: break;
    }
  }

  // --------------------------------------------------------------- match -----
  function readMove() {
    let mx = 0, mz = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft') || touchSet.has('left')) mx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight') || touchSet.has('right')) mx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp') || touchSet.has('up')) mz -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown') || touchSet.has('down')) mz += 1;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    return { mx, mz };
  }
  function activeGuardLine() {
    if (guardTouch) return guardTouch;
    return guardKeys.length ? guardKeys[guardKeys.length - 1] : null;
  }
  function triggerDash() {
    if (!match || paused || match.finished) return;
    const mv = readMove();
    if (Math.abs(mv.mx) > 0.05 || Math.abs(mv.mz) > 0.05) {
      queue.dash = { x: mv.mx, z: mv.mz };
    } else {
      const dx = match.red.x - match.blue.x, dz = match.red.z - match.blue.z;
      const l = Math.hypot(dx, dz) || 1;
      queue.dash = { x: -dx / l, z: -dz / l };
    }
  }
  function resetInput() {
    keys.clear(); touchSet.clear(); guardKeys.length = 0; guardTouch = null;
    queue = { attack: null, step: null, feint: false, dash: null, guardPress: false };
    root.querySelectorAll('.sb-touch .on').forEach((x) => x.classList.remove('on'));
  }
  function setPaused(v) {
    if (state !== 'fight' || !match || match.finished) return;
    paused = v;
    match.paused = v;
    if (els.pause) els.pause.hidden = !v;
    resetInput();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function startMatch() {
    clearTimeout(resultTimer); clearTimeout(bannerTimer); clearTimeout(calloutTimer);
    paused = false; resetInput();
    audio.unlock();
    root.innerHTML = fightHTML();
    cacheEls();
    state = 'fight';
    hudCache = {};
    const ex = examMode ? examInfoSafe() : null;
    if (examMode && !ex) { toSetup(); return; }
    const sp = ex ? ex.sp : null;
    if (ex) {
      match = new KyorugiMatch({
        aiLevel: clamp(sp.ai, 1, AI_MAX), quick: true, gapEnd: false, restTime: 0,
        singleRound: true, examMargin: sp.margin || 0, roundTime: 60, name: '考级实战考核',
      });
    } else {
      match = new KyorugiMatch({ aiLevel: opts.aiLevel, quick: opts.quick, gapEnd: opts.gapEnd, restTime: 60, name: '训练赛' });
    }
    arena.setMatch(match);
    els.redAiName.textContent = AI_LEVELS[match.cfg.aiLevel]?.zh || 'AI';
    updateHud();
    processEvents(match.drain());
    audio.gong();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function toSetup() {
    clearTimeout(resultTimer); clearTimeout(bannerTimer); clearTimeout(calloutTimer);
    if (match) match.paused = true;
    match = null; state = 'setup'; paused = false;
    resetInput();
    clearEls();
    arena.clearMatch();
    root.innerHTML = setupHTML();
  }

  function onMatchEnd(res) {
    if (state !== 'fight') return;
    state = 'result';
    paused = false;
    hideRest();
    if (els.pause) els.pause.hidden = true;
    const savedReplay = match && match.replay ? saveReplay(match.replay) : false;
    const win = res.winner === 'blue';
    arena.celebrate(res.winner);
    arena.flash(win ? '#ffd98f' : '#ff8a7a', 0.3);
    showBanner(win ? '胜 利' : '惜 败', win ? 'SEUNG-RI · 蓝方获胜' : '红方获胜 · 再接再厉', 2500, win ? 'win' : 'lose');
    audio.bell(2); audio.cheer(1);
    if (win) audio.fanfare(); else audio.defeat();

    const isExam = !!match.cfg.singleRound;
    // B9: same score rule as the replay header (scoreDisplay in kyorugi.js)
    const sd = scoreDisplay(res);
    const scoreArr = sd.arr;
    const pf = scoreArr[0], pa = scoreArr[1], diff = pf - pa;
    const blue = res.stats.blue || {};
    let resultData = null;

    if (isExam) {
      const ex = examInfoSafe();
      const margin = (ex && ex.sp.margin) || res.examMargin || 0;
      const passed = win && diff >= margin;
      const score = passed ? 100 : clamp(Math.round(55 + diff * 6), 0, 99);
      const before = progress.examInfo();
      progress.recordSubject('sparring', score, passed);
      progress.recordSparring({
        win, pf, pa, method: res.method, diff, roundsWon: win ? 1 : 0,
        bestCombo: blue.maxCombo || 0, steps: blue.steps || 0, parries: blue.parries || 0, ai: res.aiLevel,
      });
      const xpGain = (passed ? 80 : 25) + pf * 2;
      progress.addXp(xpGain);
      const after = progress.examInfo();
      resultData = { exam: true, passed, margin, score, pBefore: before.done, pAfter: after.done, allPassed: after.allPassed, nextLabel: after.next ? rankShort(after.next) : '', xpGain, pf };
    } else {
      const baseXp = win ? 120 + 30 * res.aiLevel : 30 + 10 * res.aiLevel;
      // B9: free-match XP uses the three-round total (a golden-round 2:0 win
      // still scored 12 points over three rounds); exam uses its single round.
      const xpScore = Array.isArray(res.total) ? res.total[0] : pf;
      const xpGain = baseXp + xpScore * 4;
      progress.recordSparring({
        win, pf, pa, method: res.method, diff, roundsWon: res.roundsWon ? res.roundsWon[0] || 0 : 0,
        bestCombo: blue.maxCombo || 0, steps: blue.steps || 0, parries: blue.parries || 0, ai: res.aiLevel,
      });
      progress.addXp(xpGain);
      resultData = { exam: false, baseXp, xpGain, xpScore };
    }
    ctx.refreshTopbar();
    updateHud();
    clearTimeout(resultTimer);
    resultTimer = setTimeout(() => {
      if (state === 'result' && match && match.finished) showResult(res, win, pf, pa, diff, resultData, savedReplay);
    }, 1500);
  }

  function statsRows(res) {
    const b = res.stats.blue || {}, r = res.stats.red || {};
    const acc = (s) => (s.attacks ? `${Math.round((s.hits / s.attacks) * 100)}%` : '—');
    const rows = [
      ['出招', b.attacks || 0, r.attacks || 0],
      ['有效命中', b.hits || 0, r.hits || 0],
      ['命中率', acc(b), acc(r)],
      ['最大连击', res.maxCombo ? res.maxCombo[0] : (b.maxCombo || 0), res.maxCombo ? res.maxCombo[1] : (r.maxCombo || 0)],
      ['最大连段', b.maxChain || 0, r.maxChain || 0],
      ['步法次数', b.steps || 0, r.steps || 0],
      ['精准格挡', b.parries || 0, r.parries || 0],
      ['普通格挡', b.blocks || 0, r.blocks || 0],
      ['错线格挡', b.wrongBlocks || 0, r.wrongBlocks || 0],
      ['晃动 / 接招', `${b.feints || 0} / ${b.feintToAttack || 0}`, `${r.feints || 0} / ${r.feintToAttack || 0}`],
      ['冲刺 / 闪避', `${b.dashes || 0} / ${b.evades || 0}`, `${r.dashes || 0} / ${r.evades || 0}`],
      ['反击 / 截击', `${b.counters || 0} / ${b.intercepts || 0}`, `${r.counters || 0} / ${r.intercepts || 0}`],
      ['空击', b.whiffs || 0, r.whiffs || 0],
    ];
    return rows.map(([k, bv, rv]) => `<tr><td>${k}</td><td class="b">${bv}</td><td class="r">${rv}</td></tr>`).join('');
  }

  function showResult(res, win, pf, pa, diff, data, savedReplay) {
    const wrap = els.resultWrap;
    if (!wrap) return;
    const isExam = !!data.exam;
    const replayBtn = savedReplay ? `<button type="button" class="btn btn-primary" data-res="replay" data-sfx="select">查看复盘分析 <span class="arr">→</span></button>` : '';
    let bodyExtra = '', actions = '', xpHTML = '';
    // B9: head (score line + golden detail) comes from the shared pure builder
    const headHTML = resultHeadHTML(res, win, data);

    if (isExam) {
      const okCls = data.passed ? 'win' : 'lose';
      bodyExtra = `<div class="rs-exam ${okCls}">
        <div class="rs-exam-row"><span>通过条件</span><b>${data.margin > 0 ? `取胜且净胜 ≥ ${data.margin} 分` : '取胜（平局按优势判定）'}</b></div>
        <div class="rs-exam-row"><span>本场结果</span><b>${win ? '蓝方胜' : '红方胜'} · 净胜 ${diff >= 0 ? '+' : ''}${diff}</b></div>
        <div class="rs-exam-row"><span>科目得分</span><b>${data.score} / 100${data.passed ? ' · 已记入考核' : ' · 未通过，可再考'}</b></div>
        <div class="rs-exam-row"><span>考核进度</span><b>已通过 ${data.pAfter} / 9 科${data.allPassed && data.nextLabel ? ` · 九科全部通过！回考级页可晋升「${esc(data.nextLabel)}」` : ''}</b></div>
      </div>`;
      xpHTML = `<div class="rs-xp"><span>获得 <b>+${data.xpGain}</b> XP</span><small>${data.passed ? '考核通过奖励 80' : '参与奖励 25'} + 得分 ${pf} × 2</small></div>`;
      actions = `<div class="rs-actions">
        ${replayBtn}
        <button type="button" class="btn btn-soft" data-res="rematch" data-sfx="select">再考一次</button>
        <a class="btn btn-soft" href="#/train" data-sfx="back">返回考级</a>
        <a class="btn btn-text" href="#/home" data-sfx="back">道场大厅</a>
      </div>`;
    } else {
      xpHTML = `<div class="rs-xp"><span>获得 <b>+${data.xpGain}</b> XP</span><small>${win ? '胜利' : '参与'}基础 ${data.baseXp} + 得分 ${data.xpScore ?? pf} × 4</small></div>`;
      actions = `<div class="rs-actions">
        ${replayBtn}
        <button type="button" class="btn ${savedReplay ? 'btn-soft' : 'btn-primary'}" data-res="rematch" data-sfx="select">再战一场</button>
        <button type="button" class="btn btn-soft" data-res="setup" data-sfx="ui">更换对手 / 赛制</button>
        <a class="btn btn-text" href="#/home" data-sfx="back">返回道场大厅</a>
      </div>`;
    }

    const logRows = (res.rounds || []).map((r) => `<tr class="${r.golden ? 'golden' : ''}">
      <td>${r.golden ? '黄金局' : `第 ${r.round} 局`}</td><td class="b">${r.blue}</td><td class="r">${r.red}</td>
      <td>${r.winner === 'blue' ? '蓝方' : r.winner === 'red' ? '红方' : '平'}</td></tr>`).join('');

    wrap.hidden = false;
    wrap.innerHTML = `<div class="rs-card glass-strong ${win ? 'win' : 'lose'}">
      <div class="rs-head">${headHTML}</div>
      <div class="rs-body">
        <div class="rs-col">
          ${isExam ? '' : `<h4>逐局比分</h4>
          <table class="rs-log">
            <thead><tr><th>局</th><th class="b">蓝方</th><th class="r">红方</th><th>本局胜</th></tr></thead>
            <tbody>${logRows}</tbody>
          </table>`}
          ${bodyExtra}
          <div class="rs-gj">判罚次数：蓝方 ${res.gj[0]} · 红方 ${res.gj[1]}　|　对手：${esc(AI_LEVELS[res.aiLevel]?.zh || '')} · LV.${res.aiLevel}${isExam ? ' · 考核单局 1:00' : (res.quick ? ' · 快速赛 1:00' : ' · 标准赛 2:00')}</div>
          ${isExam ? '' : `<div class="rs-note-line">${savedReplay ? '本场已保存到复盘（仅本次浏览器会话保留最近一场）。' : '本场复盘保存失败（会话存储不可用）。'}</div>`}
        </div>
        <div class="rs-col">
          <h4>技术统计 <small>蓝方（你） / 红方（AI）</small></h4>
          <table class="rs-stats">
            <thead><tr><th></th><th class="b">蓝方</th><th class="r">红方</th></tr></thead>
            <tbody>${statsRows(res)}</tbody>
          </table>
        </div>
      </div>
      ${xpHTML}
      ${actions}
      <p class="rs-note">腰带、XP 与考级为游戏内进度，不代表国技院官方段位；本作非 WT 官方赛事模拟器。</p>
    </div>`;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (isExam) {
      ctx.toast(data.passed ? `实战考核通过 · 已记入考核（${data.pAfter}/9 科）` : `实战考核未通过：净胜 ${diff >= 0 ? '+' : ''}${diff} 分${data.margin > 0 ? `（要求 ≥ ${data.margin}）` : ''}`, { kind: data.passed ? 'gold' : 'warn', dur: 3600 });
    }
  }

  // ---------------------------------------------------------------- frame ----
  function frame(dt) {
    if (state !== 'fight' || !match) return;
    if (!paused && !match.finished) {
      const mv = readMove();
      match.update(dt, {
        mx: mv.mx, mz: mv.mz,
        guard: activeGuardLine(),
        guardPress: queue.guardPress,
        attack: queue.attack, step: queue.step, feint: queue.feint, dash: queue.dash,
      });
    }
    queue.attack = null; queue.step = null; queue.feint = false; queue.dash = null; queue.guardPress = false;
    processEvents(match.drain());
    if (state !== 'fight') return;
    updateHud();
    if (els.rest && !els.rest.hidden) {
      if (match.phase === 'rest') {
        const rT = els.rest.querySelector('#rest-time');
        if (rT) setText(rT, fmtTime(Math.max(0, Math.ceil(match.restT))));
      } else hideRest();
    }
  }

  // ------------------------------------------------------------- listeners ---
  const onRootClick = (e) => {
    if (state === 'setup') {
      const ai = e.target.closest('[data-ai]');
      if (ai) { opts.aiLevel = Number(ai.dataset.ai); root.innerHTML = setupHTML(); return; }
      const len = e.target.closest('[data-len]');
      if (len) { opts.quick = len.dataset.len === 'quick'; root.innerHTML = setupHTML(); return; }
      if (e.target.closest('[data-sp="start"]')) startMatch();
      return;
    }
    if (state === 'fight') {
      const ta = e.target.closest('[data-touch-attack]');
      if (ta) {
        if (!paused) queue.attack = ta.dataset.touchAttack;
        ta.classList.add('on'); setTimeout(() => ta.classList.remove('on'), 130);
        return;
      }
      const ts = e.target.closest('[data-touch-step]');
      if (ts) {
        if (!paused) queue.step = ts.dataset.touchStep;
        ts.classList.add('on'); setTimeout(() => ts.classList.remove('on'), 130);
        return;
      }
      const tb = e.target.closest('[data-touch]');
      if (tb) {
        if (!paused) {
          if (tb.dataset.touch === 'feint') queue.feint = true;
          else if (tb.dataset.touch === 'dash') triggerDash();
        }
        tb.classList.add('on'); setTimeout(() => tb.classList.remove('on'), 130);
        return;
      }
      const p = e.target.closest('[data-pause]');
      if (p) {
        const k = p.dataset.pause;
        if (k === 'resume') setPaused(false);
        else if (k === 'restart') startMatch();
        else if (k === 'quit') { if (examMode) ctx.go('#/train'); else toSetup(); }
        return;
      }
      if (e.target.closest('[data-act="skip-rest"]')) skipRest();
      return;
    }
    if (state === 'result') {
      const r = e.target.closest('[data-res]');
      if (!r) return;
      const k = r.dataset.res;
      if (k === 'rematch') startMatch();
      else if (k === 'setup') toSetup();
      else if (k === 'replay') ctx.go('#/replay');
    }
  };
  const onRootChange = (e) => {
    if (e.target && e.target.id === 'chk-gap') {
      opts.gapEnd = !!e.target.checked;
      progress.setSetting('gap20', opts.gapEnd);
    }
  };
  const onRootPointerDown = (e) => {
    if (state !== 'fight') return;
    const mv = e.target.closest('[data-move]');
    if (mv) {
      e.preventDefault();
      touchSet.add(mv.dataset.move);
      mv.classList.add('on');
      try { mv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      return;
    }
    const gd = e.target.closest('[data-touch-guard]');
    if (gd) {
      e.preventDefault();
      try { gd.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (paused) return;
      guardTouch = gd.dataset.touchGuard;
      queue.guardPress = true;
      gd.classList.add('on');
      return;
    }
  };
  const onRootPointerEnd = (e) => {
    if (state !== 'fight') return;
    const mv = e.target.closest('[data-move]');
    if (mv) { touchSet.delete(mv.dataset.move); mv.classList.remove('on'); }
    const gd = e.target.closest('[data-touch-guard]');
    if (gd) {
      if (guardTouch === gd.dataset.touchGuard) guardTouch = null;
      gd.classList.remove('on');
    }
  };
  const onKeyDown = (e) => {
    if (ctx.modalOpen()) return;
    if (state !== 'fight' || !match) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      if (paused) setPaused(false);
      else if (!match.finished) setPaused(true);
      return;
    }
    if (paused) {
      if (e.code === 'Enter') { e.preventDefault(); setPaused(false); }
      return;
    }
    if (match.finished) return;
    if (match.phase === 'rest' || match.phase === 'roundEnd') {
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); skipRest(); }
      return;
    }
    if (e.repeat) return;
    const gline = GUARD_CODE[e.code];
    if (gline) {
      e.preventDefault();
      if (!guardKeys.includes(gline)) guardKeys.push(gline);
      queue.guardPress = true;
      return;
    }
    const atk = KEY_ATTACK[e.code];
    if (atk) { e.preventDefault(); queue.attack = atk; return; }
    const stp = KEY_STEP[e.code];
    if (stp) { e.preventDefault(); queue.step = stp; return; }
    switch (e.code) {
      case 'KeyG': queue.feint = true; break;
      case 'ShiftLeft': case 'ShiftRight': triggerDash(); break;
      case 'KeyW': case 'KeyA': case 'KeyS': case 'KeyD': keys.add(e.code); break;
      case 'ArrowUp': case 'ArrowDown': case 'ArrowLeft': case 'ArrowRight': e.preventDefault(); keys.add(e.code); break;
      default: break;
    }
  };
  const onKeyUp = (e) => {
    keys.delete(e.code);
    const gline = GUARD_CODE[e.code];
    if (gline) {
      const i = guardKeys.indexOf(gline);
      if (i >= 0) guardKeys.splice(i, 1);
    }
  };
  const onBlur = () => {
    keys.clear(); touchSet.clear(); guardKeys.length = 0; guardTouch = null;
    queue.attack = null; queue.step = null; queue.feint = false; queue.dash = null; queue.guardPress = false;
  };
  const onVis = () => {
    if (document.hidden && state === 'fight' && match && !match.finished && !paused
      && ['intro', 'fight', 'golden', 'roundEnd'].includes(match.phase)) setPaused(true);
  };

  root.addEventListener('click', onRootClick);
  root.addEventListener('change', onRootChange);
  root.addEventListener('pointerdown', onRootPointerDown);
  root.addEventListener('pointerup', onRootPointerEnd);
  root.addEventListener('pointercancel', onRootPointerEnd);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVis);

  root.innerHTML = setupHTML();
  const unsubFrame = ctx.onFrame(frame);

  return {
    unmount() {
      unsubFrame && unsubFrame();
      clearTimeout(resultTimer); clearTimeout(bannerTimer); clearTimeout(calloutTimer);
      root.removeEventListener('click', onRootClick);
      root.removeEventListener('change', onRootChange);
      root.removeEventListener('pointerdown', onRootPointerDown);
      root.removeEventListener('pointerup', onRootPointerEnd);
      root.removeEventListener('pointercancel', onRootPointerEnd);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      if (match) match.paused = true;
      match = null;
      arena.clearMatch();
    },
  };
}
