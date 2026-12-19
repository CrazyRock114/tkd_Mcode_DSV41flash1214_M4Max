// Render the 4-phase study points (chamber / rotation / impact / rechamber)
// for a list of technique-point records from src/data/tech-points.js.
import { PHASES, TECH_POINT_NOTE } from '../data/tech-points.js';
import { esc } from './dom.js';

export function techPointsHTML(points, opts = {}) {
  if (!points || !points.length) return '';
  const title = opts.title || '四阶段要点';
  const heading = opts.heading === false
    ? ''
    : `<h4>${esc(title)} <span class="tp-note">${esc(TECH_POINT_NOTE)}</span></h4>`;
  return `<div class="tp-block${opts.compact ? ' compact' : ''}" data-tp-block>
    ${heading}
    <div class="tp-list">
      ${points.map((p) => `<article class="tp-item" data-tp-id="${esc(p.id)}">
        <div class="tp-head">
          <b>${esc(p.zh)}</b>
          <span class="tp-ko" lang="ko">${esc(p.ko)}</span>
          <em>${esc(p.en)}</em>
          <button type="button" class="tp-say" data-say-ko="${esc(p.ko)}" aria-label="韩语朗读：${esc(p.zh)}（${esc(p.ko)}）" aria-pressed="false" title="点击用浏览器语音朗读韩语名称（不自动播放）">韩语朗读</button>
        </div>
        <ol class="tp-phases">
          ${PHASES.map((ph) => `<li><b>${esc(ph.zh)} <small>${esc(ph.en)}</small></b><span>${esc(p[ph.id] || '')}</span></li>`).join('')}
        </ol>
      </article>`).join('')}
    </div>
    <p class="tp-foot">${esc(TECH_POINT_NOTE)} · 韩语朗读由浏览器 speechSynthesis 在本机合成，仅在点击按钮后触发；不支持的环境不会报错，按钮保持静默。</p>
  </div>`;
}
