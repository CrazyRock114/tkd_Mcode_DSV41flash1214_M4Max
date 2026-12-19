// Lightweight in-game achievement certificate data builder (pure).
// The certificate is a local keepsake of GAME progress only — it must always
// carry 「游戏内成就 · 非官方段位」 and never look like an official Kukkiwon rank.
import { RANKS, rankShort } from '../data/ranks.js';
import { ALL_FORMS } from '../data/poomsae.js';

export const CERT_DISCLAIMER = '游戏内成就 · 非官方段位';

export function certDateKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function buildCertificate(state, now = Date.now()) {
  const st = state && typeof state === 'object' ? state : {};
  const rawIdx = Number.isInteger(st.rank) ? st.rank : 0;
  const rankIdx = Math.max(0, Math.min(RANKS.length - 1, rawIdx));
  const rank = RANKS[rankIdx];
  const history = Array.isArray(st.history) ? st.history : [];
  const poomsae = st.poomsae && typeof st.poomsae === 'object' ? st.poomsae : {};
  const learn = st.learn && typeof st.learn === 'object' ? st.learn : {};
  const sp = st.sparring && typeof st.sparring === 'object' ? st.sparring : {};
  const xp = Math.max(0, Math.round(Number(st.xp) || 0));
  const played = ALL_FORMS.filter((f) => !!poomsae[f.id]).length;
  const learned = Object.values(learn).reduce((n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0);
  const issuedAt = history.length ? (Number(history[history.length - 1].at) || now) : now;
  // Stable certificate number: rank + promotion count + issue date only.
  // XP is deliberately excluded — claiming daily-task XP used to change the
  // number of an otherwise identical certificate.
  const dateKey = certDateKey(issuedAt);
  const no = `TKD-${String(rankIdx + 1).padStart(2, '0')}-${String(history.length).padStart(2, '0')}-${dateKey.replace(/-/g, '')}`;
  return {
    title: '游戏内成就证书',
    disclaimer: CERT_DISCLAIMER,
    rankIdx,
    rankLabel: rankShort(rank),
    rankKo: rank.ko,
    rankKind: rank.kind,
    ranksTotal: RANKS.length,
    xp,
    promotions: history.length,
    formsPlayed: played,
    formsTotal: ALL_FORMS.length,
    learned,
    wins: Number(sp.wins) || 0,
    losses: Number(sp.losses) || 0,
    bestCombo: Number(sp.bestCombo) || 0,
    issuedAt,
    dateKey,
    no,
  };
}
