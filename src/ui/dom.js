// Tiny DOM / formatting helpers shared by the UI views (no framework).

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function pad2(n) { return String(n).padStart(2, '0'); }

export function fmtTime(sec) {
  const s = Math.max(0, Math.round(sec));
  return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
}

export function starStr(n, max = 3) {
  let out = '';
  for (let i = 0; i < max; i++) out += i < n ? '★' : '☆';
  return out;
}

export function on(target, type, fn, opts) {
  target.addEventListener(type, fn, opts);
  return () => target.removeEventListener(type, fn, opts);
}
