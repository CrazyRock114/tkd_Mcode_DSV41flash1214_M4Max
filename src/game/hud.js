// Pure HUD text derivation for the sparring view (no DOM).
// Terminal state: once the match is finished, the HUD is frozen to 终了 /
// 比赛结束 and never shows a countdown clock or a round number again.
import { METHODS } from './kyorugi.js';

export const HUD_END_LABEL = '终了';
export const HUD_END_ROUND = '比赛结束';

export function fmtHudClock(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function isMatchEnded(m) {
  return !!(m && (m.finished || m.phase === 'matchEnd'));
}

export function hudMainView(m) {
  if (!m) return { ended: false, clock: '00:00', roundTxt: '', subTxt: '', low: false, golden: false };
  if (isMatchEnded(m)) {
    const res = m.result || {};
    const winner = res.winner === 'blue' ? '蓝方胜' : res.winner === 'red' ? '红方胜' : '';
    const method = res.method ? (METHODS[res.method]?.zh || res.method) : '';
    const detail = [res.golden ? '黄金局' : '', winner, method].filter(Boolean).join(' · ');
    return {
      ended: true,
      clock: HUD_END_LABEL,
      roundTxt: HUD_END_ROUND,
      subTxt: `终了${detail ? ` · ${detail}` : ''}`,
      low: false,
      golden: false,
    };
  }
  const t = Math.max(0, Math.ceil(m.time));
  const cfg = m.cfg || {};
  const roundTxt = m.isGolden ? '黄金局' : (cfg.singleRound ? '考核赛' : `第 ${m.round} 局`);
  const subTxt = m.isGolden ? 'GOLDEN ROUND · 1:00'
    : cfg.singleRound
      ? (m.phase === 'intro' ? 'EXAM · 预备' : `单局 1:00 · ${cfg.examMargin > 0 ? `净胜 ≥ ${cfg.examMargin}` : '取胜'}`)
      : (m.phase === 'intro' ? `ROUND ${m.round} · 预备` : `ROUND ${m.round} / 3`);
  return {
    ended: false,
    clock: fmtHudClock(t),
    roundTxt,
    subTxt,
    low: t <= 10 && (m.phase === 'fight' || m.phase === 'golden'),
    golden: !!m.isGolden,
  };
}
