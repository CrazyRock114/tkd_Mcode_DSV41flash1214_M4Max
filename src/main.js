// Taegeuk Arena — app shell: renderer, two 3D worlds (dojang / arena), hash router,
// top bar, modal + toast system, global audio wiring and the render loop.
import './styles.css';
import * as THREE from 'three';
import { DojangWorld } from './engine/dojang.js';
import { ArenaWorld } from './engine/arena.js';
import { FORMS } from './data/poomsae.js';
import { progress } from './game/progress.js';
import { audio } from './game/audio.js';
import { esc } from './ui/dom.js';
import { mountHome } from './ui/home.js';
import { mountPoomsaeList } from './ui/poomsae-list.js';
import { mountPoomsaeDetail } from './ui/poomsae-detail.js';
import { mountSparring } from './ui/sparring.js';
import { mountReplay } from './ui/replay.js';
import { mountRules } from './ui/rules.js';
import { mountProfile } from './ui/profile.js';
import { mountTrain } from './ui/train.js';
import {
  presetFor, dprForCap, AutoQuality, QUALITY_MODES,
} from './engine/quality.js';

const canvas = document.getElementById('gl');
const viewEl = document.getElementById('view');
const overlayEl = document.getElementById('overlay');
const toastsEl = document.getElementById('toasts');
const navEl = document.getElementById('nav');
const beltDot = document.getElementById('belt-dot');
const beltName = document.getElementById('belt-name');
const beltXp = document.getElementById('belt-xp');
const btnSfx = document.getElementById('btn-sfx');
const btnMusic = document.getElementById('btn-music');

let renderer = null;
const worlds = { dojang: null, arena: null };
let activeKey = 'dojang';
let currentView = null;
let modal = null;
const frameFns = new Set();
let lastT = 0;
let frameErrShown = false;

// ------------------------------------------------------- quality control ---
// B3/B10: adaptive quality (auto: 2 consecutive 1.5 s windows whose AVERAGE
// frame time exceeds AUTO_FRAME_MS → step down the chain; manual: high /
// medium / low) with ONE shared DPR cap for the renderer, the worlds and the
// post-processing composer. Decision logic lives in quality.js (unit-tested).
const SIM_STEP = 1 / 60;
let simAcc = 0;
const autoQ = new AutoQuality(0);
const qualityState = {
  mode: QUALITY_MODES.some((m) => m.id === progress.settings.quality) ? progress.settings.quality : 'auto',
  autoLevel: 0,
};
function currentQuality() { return presetFor(qualityState.mode, qualityState.autoLevel); }
function applyQuality() {
  const q = currentQuality();
  const pr = dprForCap(q.dprCap);
  document.body.dataset.quality = q.id;
  if (renderer) {
    // B10: re-apply the pixel ratio on every resize / DPR change, not only at boot
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }
  for (const key of ['dojang', 'arena']) {
    const w = worlds[key];
    if (w) { w.setQuality(q); w.setSize(window.innerWidth, window.innerHeight, pr); }
  }
}
function setQualityMode(mode) {
  const valid = QUALITY_MODES.some((m) => m.id === mode) ? mode : 'auto';
  qualityState.mode = valid;
  autoQ.reset();
  qualityState.autoLevel = 0;
  applyQuality();
}
function updateAutoQuality(rawDt) {
  if (!renderer || qualityState.mode !== 'auto') return;
  // AutoQuality ignores zero-length frames and tab-switch stalls (> 250 ms).
  const lvl = autoQ.feed(rawDt);
  if (lvl != null) {
    qualityState.autoLevel = lvl;
    applyQuality();
  }
}

// ------------------------------------------------------------------ worlds ---
function getDojang() {
  if (!worlds.dojang) {
    worlds.dojang = new DojangWorld(renderer);
    const q = currentQuality();
    worlds.dojang.setQuality(q);
    worlds.dojang.setSize(window.innerWidth, window.innerHeight, dprForCap(q.dprCap));
  }
  return worlds.dojang;
}
function getArena() {
  if (!worlds.arena) {
    worlds.arena = new ArenaWorld(renderer);
    const q = currentQuality();
    worlds.arena.setQuality(q);
    worlds.arena.setSize(window.innerWidth, window.innerHeight, dprForCap(q.dprCap));
  }
  return worlds.arena;
}
function showDojang(opts = {}) {
  const d = getDojang();
  activeKey = 'dojang';
  d.onEvent = null; d.onCountEnd = null; d.onLoop = null;
  d.playing = false; d.stopAt = null; d.loop = false;
  try { d.setBelt(progress.currentBelt()); } catch (err) { console.warn('[belt]', err); }
  if (opts.mode === 'poomsae' && opts.form) {
    d.setMode('poomsae');
    d.setForm(opts.form);
    d.setPreset('director');
    d.setSpeed(1);
    audio.setEnv('dojang');
  } else {
    d.setMode('home');
    d.setForm(FORMS[0]);
    audio.setEnv('home');
  }
  return d;
}
function showArena() {
  const a = getArena();
  activeKey = 'arena';
  audio.setEnv('arena');
  return a;
}

// ------------------------------------------------------------------ topbar ---
function refreshTopbar() {
  const b = progress.belt();
  beltDot.style.background = b.stripe
    ? `linear-gradient(135deg, ${b.color} 0 46%, ${b.stripe} 54% 100%)`
    : b.color;
  beltDot.style.boxShadow = `0 0 10px ${b.color}`;
  beltName.textContent = b.label;
  beltXp.textContent = `${progress.xp} XP`;
  btnSfx.classList.toggle('off', !progress.settings.sfx);
  btnMusic.classList.toggle('off', !progress.settings.music);
  btnSfx.setAttribute('aria-pressed', progress.settings.sfx ? 'true' : 'false');
  btnMusic.setAttribute('aria-pressed', progress.settings.music ? 'true' : 'false');
}
function applyAudioSettings() {
  audio.setEnabled(!!progress.settings.sfx);
  audio.setMusicEnabled(!!progress.settings.music);
  refreshTopbar();
}
btnSfx.addEventListener('click', () => {
  audio.unlock();
  const v = !progress.settings.sfx;
  progress.setSetting('sfx', v);
  audio.setEnabled(v);
  if (v) audio.ui();
  refreshTopbar();
});
btnMusic.addEventListener('click', () => {
  audio.unlock();
  const v = !progress.settings.music;
  progress.setSetting('music', v);
  audio.setMusicEnabled(v);
  audio.ui();
  refreshTopbar();
});

// audio unlock + delegated UI sounds
window.addEventListener('pointerdown', () => audio.unlock(), { capture: true, passive: true });
window.addEventListener('keydown', () => audio.unlock(), { capture: true });
document.addEventListener('click', (e) => {
  const el = e.target && e.target.closest && e.target.closest('[data-sfx]');
  if (!el) return;
  const k = el.getAttribute('data-sfx');
  if (k === 'none') return;
  if (k === 'select') audio.select();
  else if (k === 'back') audio.back();
  else audio.ui();
}, true);

// ------------------------------------------------------------------ modal ----
function openModal(content, opts = {}) {
  closeModal(true);
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  const card = document.createElement('div');
  card.className = `modal-card ${opts.className || ''}`;
  if (typeof content === 'string') card.innerHTML = content;
  else card.appendChild(content);
  back.appendChild(card);
  const entry = { back, card, opts };
  modal = entry;
  overlayEl.appendChild(back);
  if (!opts.locked) {
    back.addEventListener('pointerdown', (e) => { if (e.target === back) closeModal(); });
  }
  requestAnimationFrame(() => back.classList.add('show'));
  return entry;
}
function closeModal(force = false) {
  if (!modal) return;
  if (modal.opts.locked && !force) return;
  const m = modal;
  modal = null;
  m.back.classList.remove('show');
  setTimeout(() => m.back.remove(), 280);
  try { if (m.opts.onClose) m.opts.onClose(); } catch (err) { console.error(err); }
}
overlayEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-close-modal]');
  if (btn) {
    if (!btn.hasAttribute('data-sfx')) audio.back();
    closeModal();
  }
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modal && !modal.opts.locked) closeModal();
});

// ------------------------------------------------------------------ toast ----
function toast(msg, { kind = 'info', dur = 2600 } = {}) {
  if (!toastsEl) return;
  const t = document.createElement('div');
  t.className = `toast toast-${kind}`;
  t.innerHTML = `<i class="toast-dot"></i><span>${msg}</span>`;
  toastsEl.appendChild(t);
  while (toastsEl.children.length > 4) toastsEl.firstElementChild.remove();
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 280); }, dur);
}

// ------------------------------------------------------------------ router ---
function parseHash() {
  const raw = (location.hash || '#/home').replace(/^#\/?/, '');
  const path = raw.split('?')[0];
  const segs = path.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch (e) { return s; } });
  const name = segs[0] || 'home';
  if (name === 'poomsae') {
    if (segs[1]) return { view: 'poomsae-detail', route: 'poomsae', formId: segs[1], tab: segs[2] || 'teach' };
    return { view: 'poomsae', route: 'poomsae' };
  }
  if (['home', 'sparring', 'rules', 'profile', 'train', 'replay'].includes(name)) return { view: name, route: name };
  if (name === 'exam') return { view: 'train', route: 'train', exam: true };
  return { view: 'home', route: 'home' };
}
const VIEWS = {
  home: mountHome,
  poomsae: mountPoomsaeList,
  'poomsae-detail': mountPoomsaeDetail,
  sparring: mountSparring,
  replay: mountReplay,
  rules: mountRules,
  profile: mountProfile,
  train: mountTrain,
};
function updateNav(route) {
  navEl.querySelectorAll('a[data-nav]').forEach((a) => {
    const on = a.dataset.nav === route;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

const ctx = {
  go(hash) { if (location.hash === hash) navigate(); else location.hash = hash; },
  showDojang, showArena,
  onFrame(fn) { frameFns.add(fn); return () => frameFns.delete(fn); },
  openModal, closeModal,
  modalOpen() { return !!modal; },
  toast, refreshTopbar,
  setQuality: setQualityMode,
};

function navigate() {
  const info = parseHash();
  if (currentView && currentView.unmount) {
    try { currentView.unmount(); } catch (err) { console.error('[view unmount]', err); }
  }
  currentView = null;
  closeModal(true);
  frameFns.clear();
  document.body.dataset.scene = info.view;
  viewEl.innerHTML = '';
  viewEl.scrollTop = 0;
  viewEl.dataset.view = info.view;
  updateNav(info.route);
  const fn = VIEWS[info.view] || mountHome;
  try {
    currentView = fn(viewEl, ctx, info) || null;
  } catch (err) {
    console.error('[view mount]', err);
    viewEl.innerHTML = `<div class="fatal">
      <div class="eyebrow danger">RENDER ERROR</div>
      <h2>页面加载出错</h2>
      <p>${esc(err && err.message ? err.message : String(err))}</p>
      <p class="fatal-sub">可以回到 <a href="#/home">道场大厅</a> 重试；若问题持续，请打开浏览器控制台查看报错详情。</p>
    </div>`;
  }
}

// ------------------------------------------------------------------ resize ---
// B10: applyQuality() re-applies renderer.setPixelRatio(min(devicePixelRatio, cap))
// together with setSize() and resizes both worlds + their composers consistently.
function onResize() {
  applyQuality();
}
window.addEventListener('resize', onResize);

// ------------------------------------------------------------------ frame ----
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = Math.max(0, (now - lastT) / 1000);
  lastT = now;
  // B3: allow up to 0.1 s per frame (was 0.05 → 0.75× slow-motion at 15 fps) and
  // advance simulations in fixed 1/60 s sub-steps so clocks/replay track wall time.
  const dt = Math.min(0.1, rawDt);
  try {
    // The replay view hides the WebGL canvas (display:none), so skip 3D
    // update/render entirely there — keeps replay playback smooth and light.
    const scene = document.body.dataset.scene;
    const w = worlds[activeKey];
    if (w && scene !== 'replay') { w.update(dt); w.render(); }
    if (frameFns.size) {
      simAcc = Math.min(simAcc + dt, 0.1);
      let steps = 0;
      while (simAcc >= SIM_STEP && steps < 6) {
        simAcc -= SIM_STEP;
        steps++;
        for (const fn of Array.from(frameFns)) fn(SIM_STEP, now);
      }
    } else {
      simAcc = 0;
    }
  } catch (err) {
    if (!frameErrShown) {
      frameErrShown = true;
      console.error('[frame]', err);
      toast('运行时出现异常，已写入浏览器控制台。', { kind: 'warn', dur: 4200 });
    }
  }
  updateAutoQuality(rawDt);
}

// ------------------------------------------------------------------- boot ----
function hideBoot() {
  const el = document.getElementById('boot');
  if (!el) return;
  el.classList.add('done');
  setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 750);
}
function failBoot(title, err) {
  console.error(`[boot] ${title}`, err);
  const el = document.getElementById('boot');
  if (!el) return;
  el.classList.remove('done');
  el.classList.add('failed');
  el.innerHTML = `<div class="boot-inner">
    <div class="boot-title">无法启动 3D 场景</div>
    <div class="boot-sub">WEBGL INIT FAILED</div>
    <p class="boot-err">${esc(title)}</p>
    <p class="boot-errsub">${esc(err && err.message ? err.message : String(err || ''))}</p>
    <p class="boot-hint">请使用支持 WebGL2 的现代浏览器（Chrome / Edge / Safari 16+ / Firefox），并确认已开启硬件加速后刷新重试。</p>
  </div>`;
}

function boot() {
  refreshTopbar();
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x04050a, 1);
    applyQuality(); // sets pixel ratio (≤ DPR_CAP) + size
  } catch (err) {
    failBoot('无法创建 WebGL 渲染上下文', err);
    return;
  }
  applyAudioSettings();
  window.addEventListener('hashchange', navigate);
  try {
    navigate();
  } catch (err) {
    failBoot('道场场景初始化失败', err);
    return;
  }
  lastT = performance.now();
  requestAnimationFrame((t) => { lastT = t; requestAnimationFrame(frame); });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    hideBoot();
    // warm up the arena world in the background so the first sparring visit doesn't hitch
    setTimeout(() => {
      if (worlds.arena) return;
      try {
        worlds.arena = new ArenaWorld(renderer);
        const q = currentQuality();
        worlds.arena.setQuality(q);
        worlds.arena.setSize(window.innerWidth, window.innerHeight, dprForCap(q.dprCap));
      } catch (err) { console.warn('[prewarm arena]', err); }
    }, 700);
  }));
}

boot();
