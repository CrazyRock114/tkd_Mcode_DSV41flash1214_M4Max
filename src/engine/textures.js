// Procedural canvas textures — no external image assets are shipped.
import * as THREE from 'three';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function canvasTexture(c, { repeat = null, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

export const FONT_ZH = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif';
export const FONT_KR = '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "PingFang SC", sans-serif';
export const FONT_SERIF = '"Songti SC", "STSong", "Noto Serif SC", "SimSun", Georgia, serif';

// ------------------------------------------------------------------ wood -----
export function makeWoodFloor() {
  const W = 1024, H = 1024;
  const c = mkCanvas(W, H), g = c.getContext('2d');
  const cb = mkCanvas(W, H), gb = cb.getContext('2d');
  const rnd = rng(20261215);
  g.fillStyle = '#5b3418'; g.fillRect(0, 0, W, H);
  gb.fillStyle = '#7c7c7c'; gb.fillRect(0, 0, W, H);
  const rows = 8, ph = H / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = r * ph;
    let x = -(rnd() * 260);
    while (x < W) {
      const len = 400 + rnd() * 360;
      const hue = 23 + rnd() * 9, sat = 44 + rnd() * 12, lig = 25 + rnd() * 9;
      const grad = g.createLinearGradient(0, y0, 0, y0 + ph);
      grad.addColorStop(0, `hsl(${hue}, ${sat}%, ${lig + 2}%)`);
      grad.addColorStop(0.5, `hsl(${hue}, ${sat}%, ${lig + 5}%)`);
      grad.addColorStop(1, `hsl(${hue}, ${sat}%, ${lig}%)`);
      g.fillStyle = grad; g.fillRect(x, y0, len, ph);
      // grain lines
      for (let i = 0; i < 22; i++) {
        const gy = y0 + 6 + rnd() * (ph - 12);
        const light = rnd() > 0.5;
        g.strokeStyle = `hsla(${hue - 3}, ${sat}%, ${clamp255(lig + (light ? 12 : -9))}%, ${(0.10 + rnd() * 0.16).toFixed(3)})`;
        g.lineWidth = 0.8 + rnd() * 2.2;
        g.beginPath();
        const amp = 1 + rnd() * 4.5, fq = 0.008 + rnd() * 0.01, p0 = rnd() * 6;
        for (let k = 0; k <= 12; k++) {
          const xx = x + (k / 12) * len;
          const yy = gy + Math.sin(xx * fq * 6 + p0) * amp;
          if (k === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
        }
        g.stroke();
        gb.strokeStyle = light ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.09)';
        gb.lineWidth = 1.2; gb.beginPath(); gb.moveTo(x, gy); gb.lineTo(x + len, gy); gb.stroke();
      }
      // knot
      if (rnd() < 0.3) {
        const kx = x + len * (0.2 + rnd() * 0.6), ky = y0 + ph * (0.3 + rnd() * 0.4);
        for (let q = 0; q < 4; q++) {
          g.strokeStyle = `hsla(${hue - 5}, ${sat}%, ${clamp255(lig - 12)}%, 0.32)`;
          g.lineWidth = 1.8;
          g.beginPath(); g.ellipse(kx, ky, 7 + q * 7, 3.5 + q * 3, 0.15, 0, Math.PI * 2); g.stroke();
        }
        gb.fillStyle = 'rgba(0,0,0,0.25)';
        gb.beginPath(); gb.ellipse(kx, ky, 16, 9, 0.15, 0, Math.PI * 2); gb.fill();
      }
      // plank end seam
      g.fillStyle = 'rgba(14,7,3,0.6)'; g.fillRect(x, y0, 2.5, ph);
      gb.fillStyle = '#2a2a2a'; gb.fillRect(x, y0, 2.5, ph);
      x += len;
    }
    g.fillStyle = 'rgba(10,5,2,0.62)'; g.fillRect(0, y0, W, 3);
    gb.fillStyle = '#161616'; gb.fillRect(0, y0, W, 3);
  }
  // long sheen variation
  const sheen = g.createLinearGradient(0, 0, W, H);
  sheen.addColorStop(0, 'rgba(255,220,170,0.06)');
  sheen.addColorStop(0.45, 'rgba(0,0,0,0.0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = sheen; g.fillRect(0, 0, W, H);
  const map = canvasTexture(c, { repeat: [4, 4] });
  const bumpMap = canvasTexture(cb, { srgb: false, repeat: [4, 4] });
  return { map, bumpMap };
}

function clamp255(v) { return Math.max(0, Math.min(100, v)); }

// --------------------------------------------------------------- plaster -----
export function makePlaster(base = '#2a2118', seed = 7) {
  const S = 256, c = mkCanvas(S, S), g = c.getContext('2d');
  const rnd = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 1400; i++) {
    const a = rnd() * 0.06;
    g.fillStyle = rnd() > 0.5 ? `rgba(255,240,215,${a})` : `rgba(0,0,0,${a + 0.02})`;
    const r = 4 + rnd() * 26;
    g.beginPath(); g.arc(rnd() * S, rnd() * S, r, 0, Math.PI * 2); g.fill();
  }
  return canvasTexture(c, { repeat: [4, 2] });
}

// --------------------------------------------------------------- taeguk -----
// lines: bottom -> top (1 = solid bar, 0 = broken bar)
export const TRIGRAM_LINES = {
  1: [1, 1, 1], // ☰ 乾 heaven
  2: [1, 1, 0], // ☱ 兑 lake
  3: [1, 0, 1], // ☲ 离 fire
  4: [1, 0, 0], // ☳ 震 thunder
  5: [0, 1, 1], // ☴ 巽 wind
  6: [0, 1, 0], // ☵ 坎 water
  7: [0, 0, 1], // ☶ 艮 mountain
  8: [0, 0, 0], // ☷ 坤 earth
};
export const TRIGRAM_SYMBOL = { 1: '☰', 2: '☱', 3: '☲', 4: '☳', 5: '☴', 6: '☵', 7: '☶', 8: '☷' };
export const TRIGRAM_INFO = {
  1: { hanja: '乾', ko: '태극 1장', kr: '하늘', zh: '天', roman: 'TAEGEUK IL JANG' },
  2: { hanja: '兌', ko: '태극 2장', kr: '못', zh: '泽', roman: 'TAEGEUK EE JANG' },
  3: { hanja: '離', ko: '태극 3장', kr: '불', zh: '火', roman: 'TAEGEUK SAM JANG' },
  4: { hanja: '震', ko: '태극 4장', kr: '우레', zh: '雷', roman: 'TAEGEUK SA JANG' },
  5: { hanja: '巽', ko: '태극 5장', kr: '바람', zh: '风', roman: 'TAEGEUK O JANG' },
  6: { hanja: '坎', ko: '태극 6장', kr: '물', zh: '水', roman: 'TAEGEUK YUK JANG' },
  7: { hanja: '艮', ko: '태극 7장', kr: '산', zh: '山', roman: 'TAEGEUK CHIL JANG' },
  8: { hanja: '坤', ko: '태극 8장', kr: '땅', zh: '地', roman: 'TAEGEUK PAL JANG' },
};

export function drawTrigram(g, lines, cx, cy, w, h, color, gap) {
  // draws 3 bars: lines[0] is bottom
  const bh = h / 3;
  for (let r = 0; r < 3; r++) {
    const solid = lines[r] === 1;
    const y = cy + (1 - r) * bh - bh / 2 - gap / 2;
    g.fillStyle = color;
    if (solid) {
      g.fillRect(cx - w / 2, y, w, bh - gap);
    } else {
      const seg = (w - gap * 2.2) / 2;
      g.fillRect(cx - w / 2, y, seg, bh - gap);
      g.fillRect(cx + w / 2 - seg, y, seg, bh - gap);
    }
  }
}

export function makeTaegukEmblem(size = 1024) {
  const c = mkCanvas(size, size), g = c.getContext('2d');
  drawTaegukEmblemFinal(g, size);
  return canvasTexture(c, { aniso: 8 });
}

function drawTaegukEmblemFinal(g, S) {
  const cx = S / 2, cy = S / 2, R = S * 0.36;
  let bg = g.createRadialGradient(cx, cy, R * 0.6, cx, cy, S * 0.5);
  bg.addColorStop(0, '#1f1810'); bg.addColorStop(0.8, '#0f0b07'); bg.addColorStop(1, 'rgba(8,6,4,0)');
  g.fillStyle = bg; g.beginPath(); g.arc(cx, cy, S * 0.5, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#c9a25e'; g.lineWidth = S * 0.012;
  g.beginPath(); g.arc(cx, cy, R * 1.14, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(201,162,94,0.5)'; g.lineWidth = S * 0.004;
  g.beginPath(); g.arc(cx, cy, R * 1.19, 0, Math.PI * 2); g.stroke();
  const order = [1, 2, 3, 4, 5, 6, 7, 8];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const rr = R * 1.37;
    g.save();
    g.translate(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    g.rotate(a + Math.PI / 2);
    drawTrigram(g, TRIGRAM_LINES[order[i]], 0, 0, S * 0.072, S * 0.06, '#e2b972', S * 0.007);
    g.restore();
  }
  // --- the taegeuk: red top half with a red lobe dipping below on the left,
  //     blue bottom half with a blue lobe rising above on the right (canvas y is down).
  g.save();
  g.translate(cx, cy);
  g.rotate(-0.52);
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#0b4da2'; g.fillRect(-R - 2, -R - 2, R * 2 + 4, R * 2 + 4);
  g.fillStyle = '#d0182b';
  g.beginPath();
  g.moveTo(-R, 0);
  g.arc(0, 0, R, Math.PI, 0, true);          // along the top outer boundary: (-R,0) -> (0,-R) -> (R,0)
  g.arc(R / 2, 0, R / 2, 0, Math.PI, false); // small circle (right): (R,0) -> (R/2,R/2) -> (0,0) [red lobe dips down]
  g.arc(-R / 2, 0, R / 2, Math.PI, 0, false); // small circle (left): (0,0) -> (-R/2,-R/2) -> (-R,0) [blue lobe rises up]
  g.closePath();
  g.fill();
  // glossy sheen
  const sh = g.createLinearGradient(-R, -R, R, R);
  sh.addColorStop(0, 'rgba(255,255,255,0.20)'); sh.addColorStop(0.4, 'rgba(255,255,255,0.02)'); sh.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = sh; g.fillRect(-R, -R, R * 2, R * 2);
  g.restore();
  // rim
  g.strokeStyle = 'rgba(255,220,160,0.55)'; g.lineWidth = S * 0.006;
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
}

// ---------------------------------------------------------------- banner -----
export function makeBanner(num, { w = 384, h = 1024 } = {}) {
  const info = TRIGRAM_INFO[num];
  const c = mkCanvas(w, h), g = c.getContext('2d');
  // cloth
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#151018'); bg.addColorStop(0.5, '#0f0c14'); bg.addColorStop(1, '#1a1118');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  // woven lines
  g.globalAlpha = 0.05; g.fillStyle = '#e6c98f';
  for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 1);
  g.globalAlpha = 1;
  // border
  g.strokeStyle = '#b8894a'; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28);
  g.strokeStyle = 'rgba(184,137,74,0.5)'; g.lineWidth = 2; g.strokeRect(26, 26, w - 52, h - 52);
  // trigram
  drawTrigram(g, TRIGRAM_LINES[num], w / 2, 156, w * 0.44, h * 0.14, '#eccb8f', 14);
  // divider
  g.fillStyle = 'rgba(236,203,143,0.55)'; g.fillRect(w * 0.25, 300, w * 0.5, 2);
  // hanja
  g.fillStyle = '#f0d296'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${Math.round(w * 0.5)}px ${FONT_SERIF}`;
  g.fillText(info.hanja, w / 2, 440);
  // vertical korean
  g.fillStyle = '#e8d7b4';
  g.font = `600 ${Math.round(w * 0.175)}px ${FONT_KR}`;
  [...info.ko].forEach((ch, i) => g.fillText(ch, w / 2, 630 + i * w * 0.21));
  // roman
  g.fillStyle = 'rgba(214,184,130,0.85)';
  g.font = `600 ${Math.round(w * 0.058)}px Georgia, serif`;
  g.fillText(info.roman, w / 2, h - 88);
  g.fillStyle = 'rgba(214,184,130,0.55)';
  g.font = `500 ${Math.round(w * 0.07)}px ${FONT_KR}`;
  g.fillText(info.kr, w / 2, h - 44);
  return canvasTexture(c, { aniso: 8 });
}

// ------------------------------------------------------------- sprites ------
export function makeGlowTexture(size = 128) {
  const c = mkCanvas(size, size), g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return canvasTexture(c, { srgb: false });
}

export function makeRingTexture(size = 256) {
  const c = mkCanvas(size, size), g = c.getContext('2d');
  const cx = size / 2;
  g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = size * 0.045;
  g.shadowColor = 'rgba(255,255,255,0.9)'; g.shadowBlur = size * 0.06;
  g.beginPath(); g.arc(cx, cx, size * 0.38, 0, Math.PI * 2); g.stroke();
  g.shadowBlur = 0;
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = size * 0.012;
  g.beginPath(); g.arc(cx, cx, size * 0.46, 0, Math.PI * 2); g.stroke();
  return canvasTexture(c, { srgb: false });
}

export function makeBeamTexture() {
  const w = 128, h = 256, c = mkCanvas(w, h), g = c.getContext('2d');
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1), v = y / (h - 1);
      const horiz = Math.pow(Math.sin(u * Math.PI), 1.6);
      const vert = Math.pow(1 - v, 1.3) * Math.min(1, v * 8);
      const a = Math.max(0, Math.min(1, horiz * vert));
      const i = (y * w + x) * 4;
      img.data[i] = 255; img.data[i + 1] = 224; img.data[i + 2] = 170; img.data[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  return canvasTexture(c, { srgb: false });
}

export function makeTextTexture(text, { w = 256, h = 256, font = `700 150px ${FONT_ZH}`, color = '#fff', stroke = null } = {}) {
  const c = mkCanvas(w, h), g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = 14; g.font = font; g.strokeText(text, w / 2, h / 2); }
  g.fillStyle = color; g.font = font; g.fillText(text, w / 2, h / 2);
  return canvasTexture(c);
}

export function makeCountMarker(n) {
  // round badge with the count number, transparent background
  const S = 256, c = mkCanvas(S, S), g = c.getContext('2d');
  g.beginPath(); g.arc(S / 2, S / 2, S * 0.36, 0, Math.PI * 2);
  g.fillStyle = 'rgba(10,14,26,0.86)'; g.fill();
  g.lineWidth = S * 0.05; g.strokeStyle = '#f2c879'; g.shadowColor = '#f2c879'; g.shadowBlur = S * 0.08; g.stroke();
  g.shadowBlur = 0;
  g.fillStyle = '#ffe9bf'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `800 ${S * 0.4}px ${FONT_ZH}`;
  g.fillText(String(n), S / 2, S / 2 + S * 0.02);
  return canvasTexture(c);
}

// ------------------------------------------------------------ equirect env ---
// (RoomEnvironment is used for PBR reflections; nothing else needed here)
