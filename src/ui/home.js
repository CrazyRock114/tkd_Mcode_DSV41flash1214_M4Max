// Home view — the dojo hall (home mode of DojangWorld plays a looping demo).
import { ALL_FORMS, TAEGEUK_FORMS, YUDANJA, BASIC_FORM } from '../data/poomsae.js';
import { RANKS } from '../data/ranks.js';
import { progress } from '../game/progress.js';
import { esc } from './dom.js';

export function mountHome(root, ctx) {
  ctx.showDojang({ mode: 'home' });
  const formTotal = ALL_FORMS.reduce((n, f) => n + f.counts.length, 0);
  const mastered = ALL_FORMS.filter((f) => progress.state.poomsae[f.id]).length;
  const learned = ALL_FORMS.reduce((n, f) => n + progress.learnedCount(f.id), 0);
  const belt = progress.belt();
  const info = progress.examInfo();
  const xp = progress.xp;
  const swatch = belt.stripe
    ? `linear-gradient(135deg, ${belt.color} 0 46%, ${belt.stripe} 54% 100%)`
    : belt.color;

  root.innerHTML = `
  <section class="home">
    <div class="home-main">
      <div class="eyebrow reveal" style="--d:.05s"><i class="eyebrow-dot"></i>国技院品势动作标准 · 世界跆拳道 2026 竞赛规则</div>
      <h1 class="home-title reveal" style="--d:.12s">太极<span>竞技场</span></h1>
      <div class="home-title-en reveal" style="--d:.18s">TAEGEUK <i>ARENA</i></div>
      <p class="home-lead reveal" style="--d:.24s">在光影道场里逐动拆解从基本动作、太极一至八章到高丽～一如九套黑带品势；按 10 级 + 9 段的考级体系，把腿法、步伐、格挡、理论、柔韧、体能、礼仪与实战逐科练熟；再登上赛台，用连招、滑步、撤步、晃动与上/中/下三线格挡打一场能<b>回放复盘</b>的实战。</p>

      <div class="home-cta reveal" style="--d:.3s">
        <a class="btn btn-primary btn-lg" href="#/train" data-sfx="select">开始考级训练<span class="arr">→</span></a>
        <a class="btn btn-ghost btn-lg" href="#/poomsae" data-sfx="select">品势修行<span class="arr">→</span></a>
        <a class="btn btn-ghost btn-lg" href="#/sparring" data-sfx="select">登上实战赛台<span class="arr">→</span></a>
      </div>

      <div class="home-stats reveal" style="--d:.36s">
        <div class="hs-item"><b>${ALL_FORMS.length}</b><span>套品势 · ${formTotal} 动<i>基本动作 ${BASIC_FORM.counts.length} + 太极 ${TAEGEUK_FORMS.length} 套 + 黑带 ${YUDANJA.length} 套</i></span></div>
        <div class="hs-item"><b>${RANKS.length}</b><span>级段考级路径<i>白带 10 级 → 红黑 1 级 → 黑带 1–9 段 · 每级 9 科</i></span></div>
        <div class="hs-item"><b>12</b><span>种实战腿法与拳法<i>连招取消 · 9 种步伐 · 2 连滑步 · 晃动</i></span></div>
        <div class="hs-item"><b>5</b><span>档 AI 对手<i>陪练 · 市队 · 精英 · 冠军 · 大师</i></span></div>
      </div>

      ${xp > 0 || info.done > 0 ? `
      <a class="home-progress reveal" style="--d:.42s" href="#/train" data-sfx="ui">
        <span class="hp-belt" style="${swatch}"></span>
        <span class="hp-text">
          <b>当前腰带 · ${esc(belt.label)}</b>
          <small>${xp} XP · ${info.isTop ? '已达黑带九段（游戏内最高段位）' : `下一目标 ${esc(belt.next.label)} 考核 ${info.done} / ${info.total} 科`} · 已演武 ${mastered} / ${ALL_FORMS.length} 套 · 已拆解 ${learned} / ${formTotal} 动</small>
        </span>
        <span class="hp-arr">→</span>
      </a>` : ''}
    </div>

    <div class="home-bottom">
      <div class="home-feats reveal" style="--d:.46s">
        <a class="feat-card" href="#/train" data-sfx="select">
          <span class="feat-ico">訓</span>
          <div class="feat-body">
            <b>训练考级 <small>TRAINING &amp; EXAM</small></b>
            <p>腿法、步伐、格挡、品势、理论、柔韧、体能、礼仪、实战 9 科；每科可自由练习或考核，九科通过晋升下一级段。</p>
          </div>
          <span class="feat-arr">→</span>
        </a>
        <a class="feat-card" href="#/poomsae" data-sfx="select">
          <span class="feat-ico">勢</span>
          <div class="feat-body">
            <b>品势修行 <small>POOMSAE</small></b>
            <p>基本动作 + 太极八章逐动 3D 拆解与走位示意；黑带九套（高丽～一如）提供原位序列 3D 演示、知识卡与节奏演武。</p>
          </div>
          <span class="feat-arr">→</span>
        </a>
        <a class="feat-card" href="#/sparring" data-sfx="select">
          <span class="feat-ico">鬥</span>
          <div class="feat-body">
            <b>实战竞技 <small>KYORUGI</small></b>
            <p>连招取消、9 种步伐（滑步/上步/撤步/换步/斜步）、晃动、上中下三线格挡与精准格挡、距离提示；赛后 2D 回放复盘。</p>
          </div>
          <span class="feat-arr">→</span>
        </a>
        <a class="feat-card" href="#/rules" data-sfx="select">
          <span class="feat-ico">則</span>
          <div class="feat-body">
            <b>规则馆 <small>RULES</small></b>
            <p>WT 2026-06 竞赛规则条款速查、体重级别表与 13 道判罚情境题，附原文冲突披露与游戏内机制说明。</p>
          </div>
          <span class="feat-arr">→</span>
        </a>
      </div>
      <p class="home-fine reveal" style="--d:.52s">非官方独立教学游戏 · 与国技院（Kukkiwon）及 World Taekwondo 无隶属关系 · 动作与规则依据公开资料交叉整理 · 走位为示意、非比例尺 · 高级品势为原位近似序列 · 腰带与考级为游戏内进度</p>
    </div>
  </section>`;
}
