// Kyorugi arena world: raised 12m platform with an 8m octagonal contest area,
// LED perimeter boards, jumbotron, tiered crowd with glow sticks, truss lights,
// referee, two fighters and confetti.
import * as THREE from 'three';
import { Fighter } from './character.js';
import { createPostFX } from './postfx.js';
import { makeEnvironment } from './dojang.js';
import { rng, canvasTexture, makeGlowTexture, makeBeamTexture, FONT_ZH, FONT_KR } from './textures.js';
import { kyorugiPose, refereePose, endPose } from '../game/kyorugi-poses.js';
import { RING, gjPips } from '../game/kyorugi.js';
import { StaticBatch, placedMatrix, localMatrix } from './merge.js';

const PLATFORM_Y = 0.7;
// B8: one source of truth for the fill-spot base intensities (used by _buildLights
// and by the per-frame pulse in update(); they used to be 17/17/19 vs 380/380/420).
const LIGHT_BASE = { blue: 380, red: 380, back: 420 };
const damp = (cur, tgt, k, dt) => cur + (tgt - cur) * (1 - Math.exp(-k * dt));
// per-frame scratch (arena.update / aimBeam must not allocate)
const _basePos = new THREE.Vector3();
const _tgtTmp = new THREE.Vector3();
const _beamTo = new THREE.Vector3();
const _aimDir = new THREE.Vector3();
const _aimUp = new THREE.Vector3(0, 1, 0);

function octPath(g, cx, cy, rpx) {
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    const x = cx + Math.cos(a) * rpx, y = cy + Math.sin(a) * rpx;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
}

function makeMatCanvas() {
  const S = 2048, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const PPM = S / 12, cx = S / 2, cy = S / 2;
  const rnd = rng(4242);
  // safety area
  const bg = g.createRadialGradient(cx, cy, S * 0.1, cx, cy, S * 0.72);
  bg.addColorStop(0, '#1b2c5c'); bg.addColorStop(1, '#101a3a');
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  // mat tiles
  g.strokeStyle = 'rgba(200,215,255,0.045)'; g.lineWidth = 3;
  for (let i = 0; i <= 6; i++) {
    const v = i * 2 * PPM;
    g.beginPath(); g.moveTo(v, 0); g.lineTo(v, S); g.stroke();
    g.beginPath(); g.moveTo(0, v); g.lineTo(S, v); g.stroke();
  }
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,10,0.03)';
    g.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 6, 2 + rnd() * 6);
  }
  // boundary band (crimson, 60cm) — outer octagon r = 4.0m, inner r = 3.4m
  octPath(g, cx, cy, 4.0 * PPM); g.fillStyle = '#b4252f'; g.fill();
  const rgrad = g.createLinearGradient(0, cy - 4 * PPM, 0, cy + 4 * PPM);
  rgrad.addColorStop(0, 'rgba(255,255,255,0.10)'); rgrad.addColorStop(0.5, 'rgba(0,0,0,0)'); rgrad.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = rgrad; octPath(g, cx, cy, 4.0 * PPM); g.fill();
  // white guide line just inside the boundary
  g.strokeStyle = 'rgba(255,255,255,0.78)'; g.lineWidth = 7;
  octPath(g, cx, cy, 3.38 * PPM); g.stroke();
  // contest area
  octPath(g, cx, cy, 3.36 * PPM);
  const cg = g.createRadialGradient(cx - S * 0.06, cy - S * 0.08, 40, cx, cy, 3.5 * PPM);
  cg.addColorStop(0, '#2f5cb8'); cg.addColorStop(0.65, '#244a9a'); cg.addColorStop(1, '#1a3778');
  g.fillStyle = cg; g.fill();
  g.save(); octPath(g, cx, cy, 3.36 * PPM); g.clip();
  // subtle concentric ring & taegeuk watermark
  g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 5;
  for (const rr of [1.2, 1.9, 2.7]) { g.beginPath(); g.arc(cx, cy, rr * PPM, 0, Math.PI * 2); g.stroke(); }
  g.globalAlpha = 0.13;
  g.save(); g.translate(cx, cy); g.rotate(-0.52);
  const R = 1.25 * PPM;
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fillStyle = '#0a2f6a'; g.fill();
  g.fillStyle = '#e8e8f0'; g.beginPath(); g.moveTo(-R, 0); g.arc(0, 0, R, Math.PI, 0, true); g.arc(R / 2, 0, R / 2, 0, Math.PI, false); g.arc(-R / 2, 0, R / 2, Math.PI, 0, true); g.closePath(); g.fill();
  g.restore();
  g.globalAlpha = 1;
  // floor lettering
  g.fillStyle = 'rgba(255,255,255,0.20)'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `800 ${Math.round(0.42 * PPM)}px "Avenir Next", "Helvetica Neue", Arial, sans-serif`;
  g.fillText('T A E G E U K   A R E N A', cx, cy - 2.9 * PPM);
  g.font = `700 ${Math.round(0.3 * PPM)}px ${FONT_KR}`;
  g.fillText('겨루기 · KYORUGI · 8M CONTEST AREA', cx, cy + 2.95 * PPM);
  g.restore();
  // safety area lettering
  g.fillStyle = 'rgba(210,225,255,0.32)';
  g.font = `700 ${Math.round(0.34 * PPM)}px "Avenir Next", Arial, sans-serif`;
  g.fillText('S A F E T Y   A R E A', cx, S - 0.62 * PPM);
  g.font = `700 ${Math.round(0.26 * PPM)}px ${FONT_ZH}`;
  g.fillText('竞 赛 区 域  ·  独 立 同 人 教 学 作 品  ·  非 WT 官 方 赛 事', cx, 0.6 * PPM);
  return canvasTexture(c, { aniso: 8 });
}

function makeLedBoard() {
  const W = 2048, H = 160, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0a1230'); bg.addColorStop(0.5, '#122058'); bg.addColorStop(1, '#0a1230');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = '#63d8ff'; g.textBaseline = 'middle'; g.textAlign = 'center';
  const msg = 'TAEGEUK ARENA   ◆   겨루기 KYORUGI   ◆   WORLD-STYLE RULES 2026';
  // fit exactly one message to the 11.6 m board face (no mid-word wrap at the edge)
  g.font = `800 100px "Avenir Next", "Helvetica Neue", Arial, sans-serif`;
  const w100 = g.measureText(msg).width;
  const size = Math.min(82, Math.floor((100 * (W - 150)) / w100));
  g.font = `800 ${size}px "Avenir Next", "Helvetica Neue", Arial, sans-serif`;
  g.fillText(msg, W / 2, H / 2 + 4);
  return canvasTexture(c);
}

export class ArenaWorld {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04050a);
    this.scene.fog = new THREE.FogExp2(0x05060c, 0.016);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 140);
    this.env = makeEnvironment(renderer);
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.22;
    this.fx = createPostFX(renderer, this.scene, this.camera, { bloomStrength: 0.4, bloomThreshold: 0.94, vignette: 0.55, grain: 0.03 });
    this.time = 0;
    this.match = null;
    this.shake = 0;
    this.mode = 'none'; // 'match' | 'end'
    this.camPos = new THREE.Vector3(0, 3.5, 9.8);
    this.camTgt = new THREE.Vector3(0, 1.75, 0);
    // one shared static batch for hall / platform / crowd risers / jumbotron frame
    this.staticBatch = new StaticBatch();
    this._buildHall();
    this._buildPlatform();
    this._buildLights();
    this._buildCrowd();
    this._buildJumbo();
    this.staticBatch.build(this.scene);
    this.staticBatch = null;
    this._buildActors();
    this._buildConfetti();
  }

  // ------------------------------------------------------------- hall --------
  _buildHall() {
    const M = (o) => new THREE.MeshStandardMaterial(o);
    const batch = this.staticBatch;
    this.mats = {};
    // hall floor + far walls (one merged mesh per material)
    batch.add(new THREE.PlaneGeometry(90, 90), M({ color: 0x07080d, roughness: 0.92 }), placedMatrix(0, 0, 0, -Math.PI / 2, 0, 0));
    const wallMat = M({ color: 0x080a12, roughness: 0.95 });
    for (const [x, z, ry, w] of [[0, -26, 0, 70], [-30, 0, Math.PI / 2, 70], [30, 0, -Math.PI / 2, 70]]) {
      batch.add(new THREE.PlaneGeometry(w, 22), wallMat, placedMatrix(x, 11, z, 0, ry, 0));
    }
    // truss towers + beams (all bars merged into the shared metal mesh)
    const metal = M({ color: 0x3a3f4a, roughness: 0.4, metalness: 0.85 });
    this.mats.metal = metal;
    const tower = (x, z, h = 8.4) => {
      for (const dx of [-0.22, 0.22]) for (const dz of [-0.22, 0.22]) {
        batch.add(new THREE.BoxGeometry(0.07, h, 0.07), metal, placedMatrix(x + dx, h / 2, z + dz));
      }
      for (let y = 0.6; y < h; y += 0.9) {
        batch.add(new THREE.BoxGeometry(0.5, 0.05, 0.05), metal, placedMatrix(x, y, z + 0.22));
        batch.add(new THREE.BoxGeometry(0.05, 0.05, 0.5), metal, placedMatrix(x + 0.22, y, z));
      }
    };
    for (const x of [-8.9, 8.9]) { tower(x, -5.6); tower(x, 5.0, 8.8); }
    batch.add(new THREE.BoxGeometry(18.6, 0.42, 0.42), metal, placedMatrix(0, 7.9, -5.6));
    batch.add(new THREE.BoxGeometry(18.6, 0.42, 0.42), metal, placedMatrix(0, 8.3, 5.0));

    // moving head fixtures (glowing lenses stay individual: their colour pulses)
    this.fixtures = [];
    const addFixture = (x, y, z, color, beam) => {
      batch.add(new THREE.CylinderGeometry(0.16, 0.2, 0.34, 12), metal, placedMatrix(x, y, z));
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.15, 16), new THREE.MeshBasicMaterial({ color }));
      lens.position.set(x, y - 0.18, z + 0.02);
      lens.rotation.x = Math.PI / 2;
      this.scene.add(lens);
      this.fixtures.push({ lens, base: color.clone(), phase: x * 0.3 + z });
      if (beam) {
        const tex = this.beamTex || (this.beamTex = makeBeamTexture());
        const geo = new THREE.PlaneGeometry(1.8, 12.6);
        const mat = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        const m = new THREE.Mesh(geo, mat);
        const P = new THREE.Vector3(x, y - 0.2, z);
        this.aimBeam(m, P, new THREE.Vector3(x * 0.5, PLATFORM_Y, z * 0.2 + (z < 0 ? 1.2 : 0)));
        this.scene.add(m);
        this.beams = this.beams || [];
        this.beams.push({ m, mat, P, phase: x * 0.2 + z * 0.1, baseOp: 0.2 });
      }
    };
    const C = (r, g, b) => new THREE.Color().setRGB(r, g, b);
    addFixture(-6.5, 7.4, -5.6, C(0.45, 0.75, 1.7), true);
    addFixture(-2.2, 7.4, -5.6, C(1.6, 1.15, 0.7), true);
    addFixture(2.2, 7.4, -5.6, C(1.7, 0.6, 0.5), true);
    addFixture(6.5, 7.4, -5.6, C(0.45, 0.75, 1.7), true);
    addFixture(-5.5, 7.8, 5.0, C(1.5, 1.1, 0.75), false);
    addFixture(0, 7.8, 5.0, C(1.7, 1.45, 1.0), false);
    addFixture(5.5, 7.8, 5.0, C(0.5, 0.7, 1.6), false);
  }

  aimBeam(m, from, to) {
    _aimDir.subVectors(from, to);
    const len = _aimDir.length();
    m.scale.set(1, len / 12.6, 1);
    m.position.copy(to).addScaledVector(_aimDir, 0.5);
    _aimDir.divideScalar(len || 1);
    m.quaternion.setFromUnitVectors(_aimUp, _aimDir);
  }

  // ---------------------------------------------------------- platform -------
  _buildPlatform() {
    const M = (o) => new THREE.MeshStandardMaterial(o);
    const batch = this.staticBatch;
    const sideMat = M({ color: 0x0d1018, roughness: 0.55, metalness: 0.35 });
    const plat = new THREE.Mesh(new THREE.BoxGeometry(12, PLATFORM_Y, 12), sideMat);
    plat.position.set(0, PLATFORM_Y / 2, 0);
    plat.receiveShadow = true;
    plat.castShadow = true;
    this.scene.add(plat);
    // gold trim (4 bars → 1 merged mesh)
    const trimMat = M({ color: 0xc9a25e, roughness: 0.35, metalness: 0.8, emissive: 0x5a3f18, emissiveIntensity: 0.6 });
    for (const [w, d, x, z] of [[12.08, 0.08, 0, 6.02], [12.08, 0.08, 0, -6.02], [0.08, 12.08, 6.02, 0], [0.08, 12.08, -6.02, 0]]) {
      batch.add(new THREE.BoxGeometry(w, 0.07, d), trimMat, placedMatrix(x, PLATFORM_Y - 0.035, z));
    }
    // mat top
    this.matTex = makeMatCanvas();
    const mat = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 12),
      new THREE.MeshStandardMaterial({ map: this.matTex, roughness: 0.62, metalness: 0.02, envMapIntensity: 0.35 }),
    );
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(0, PLATFORM_Y + 0.004, 0);
    mat.receiveShadow = true;
    this.scene.add(mat);

    // LED perimeter boards: back + left + right (front left open for the camera) — merged
    const ledTex = makeLedBoard();
    ledTex.wrapS = THREE.RepeatWrapping;
    this.ledMat = new THREE.MeshBasicMaterial({ map: ledTex, color: new THREE.Color(1.15, 1.15, 1.25) });
    const mkBoard = (w, x, z, ry) => {
      batch.add(new THREE.BoxGeometry(w, 0.82, 0.1), this.ledMat, placedMatrix(x, PLATFORM_Y + 0.46, z, 0, ry, 0));
      batch.add(new THREE.BoxGeometry(w + 0.06, 0.06, 0.16), this.mats.metal, placedMatrix(x, PLATFORM_Y + 0.9, z, 0, ry, 0));
    };
    mkBoard(11.6, 0, -5.72, 0);
    mkBoard(11.6, -5.72, 0, Math.PI / 2);
    mkBoard(11.6, 5.72, 0, -Math.PI / 2);
  }

  // ------------------------------------------------------------ lights -------
  _buildLights() {
    this.scene.add(new THREE.HemisphereLight(0x3a4c86, 0x0b0a12, 0.45));
    const key = new THREE.SpotLight(0xfff1de, 30, 30, 0.64, 0.55, 1.45);
    key.position.set(0.6, 10.2, 8.8);
    key.target.position.set(0, 1.3, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0005;
    key.shadow.camera.near = 2; key.shadow.camera.far = 30;
    this.scene.add(key, key.target);
    this.key = key;
    const fill = (x, y, z, tx, ty, tz, color, intensity, angle = 0.7) => {
      const s = new THREE.SpotLight(color, intensity, 26, angle, 0.8, 1.5);
      s.position.set(x, y, z); s.target.position.set(tx, ty, tz);
      this.scene.add(s, s.target);
      return s;
    };
    this.blueLight = fill(-7.5, 7.6, 5.6, -1.6, 1.5, 0, 0x6b96ff, LIGHT_BASE.blue);
    this.redLight = fill(7.5, 7.6, 5.6, 1.6, 1.5, 0, 0xff7462, LIGHT_BASE.red);
    this.backLight = fill(0, 9.4, -7.2, 0, 1.2, 0, 0xffc46a, LIGHT_BASE.back, 0.72);
    const crowdGlow = new THREE.PointLight(0x3d5cff, 28, 30, 2.0);
    crowdGlow.position.set(0, 5.5, -11);
    this.scene.add(crowdGlow);
  }

  // ------------------------------------------------------------- crowd -------
  _buildCrowd() {
    const rnd = rng(88123);
    const dummy = new THREE.Object3D();
    const bodyCols = [0x1a2033, 0x252a3c, 0x2c2233, 0x16242e, 0x30282a, 0x1e1e28, 0x2a3148];
    // ---- bodies ----
    const riserMat = new THREE.MeshStandardMaterial({ color: 0x0b0e17, roughness: 0.95, side: THREE.BackSide });
    const rows = 6, perRow = 74;
    const bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.56, 0.3), new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.0 }), rows * perRow);
    bodies.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(rows * perRow * 3), 3);
    let bi = 0;
    const seat = [];
    for (let r = 0; r < rows; r++) {
      const rad = 10.4 + r * 0.95;
      const y = PLATFORM_Y + 0.26 + r * 0.52;
      for (let i = 0; i < perRow; i++) {
        const a = -Math.PI * 0.5 + (i + rnd() * 0.6) / perRow * Math.PI * 2; // full circle
        const x = Math.sin(a) * rad, z = Math.cos(a) * rad;
        // keep the camera corridor (front, |x| small & z > 6) clear
        if (z > 5 && Math.abs(x) < 5.2) { dummy.position.set(x, -50, z); dummy.scale.setScalar(0.001); }
        else { dummy.position.set(x, y + rnd() * 0.08, z); dummy.scale.set(1, 0.9 + rnd() * 0.25, 1); dummy.rotation.y = rnd() * 6.28; }
        dummy.updateMatrix();
        bodies.setMatrixAt(bi, dummy.matrix);
        const c = new THREE.Color(bodyCols[Math.floor(rnd() * bodyCols.length)]);
        c.multiplyScalar(0.75 + rnd() * 0.5);
        bodies.setColorAt(bi, c);
        if (dummy.position.y > -40) seat.push({ x, y: y + 0.42, z, a });
        bi++;
      }
      // tier risers → accumulated into the shared static batch (merged after _buildPlatform)
      this.staticBatch.add(new THREE.CylinderGeometry(rad - 0.5, rad - 0.5, 0.52, 48, 1, true), riserMat, placedMatrix(0, y - 0.42, 0));
    }
    bodies.instanceMatrix.needsUpdate = true;
    bodies.instanceColor.needsUpdate = true;
    bodies.frustumCulled = false;
    this.scene.add(bodies);

    // ---- glow sticks ----
    const N = 430;
    const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.42, 0.055), new THREE.MeshBasicMaterial({}), N);
    lights.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    const palette = [[0.35, 1.9, 2.4], [2.4, 1.75, 0.5], [2.3, 0.6, 1.9], [2.1, 2.1, 2.3], [2.4, 0.55, 0.5], [0.55, 0.95, 2.5]];
    this.sticks = [];
    for (let i = 0; i < N; i++) {
      const s = seat[Math.floor(rnd() * seat.length)];
      const jitter = 0.18;
      const col = palette[Math.floor(rnd() * palette.length)];
      const c = new THREE.Color(col[0], col[1], col[2]);
      lights.setColorAt(i, c);
      this.sticks.push({
        x: s.x + (rnd() - 0.5) * 0.3 + Math.sin(s.a) * jitter, y: s.y + 0.22 + rnd() * 0.14, z: s.z + (rnd() - 0.5) * 0.3 + Math.cos(s.a) * jitter,
        ph: rnd() * 6.28, sp: 1.4 + rnd() * 2.2, amp: 0.06 + rnd() * 0.12, tilt: (rnd() - 0.5) * 0.5,
      });
    }
    lights.instanceColor.needsUpdate = true;
    lights.frustumCulled = false;
    this.scene.add(lights);
    this.stickMesh = lights;
    this.dummy = dummy;
  }

  // ---------------------------------------------------------- jumbotron ------
  _buildJumbo() {
    this.jumboCanvas = document.createElement('canvas');
    this.jumboCanvas.width = 1024; this.jumboCanvas.height = 360;
    this.jumboTex = new THREE.CanvasTexture(this.jumboCanvas);
    this.jumboTex.colorSpace = THREE.SRGBColorSpace;
    this.jumboTex.anisotropy = 8;
    const mat = new THREE.MeshBasicMaterial({ map: this.jumboTex, color: new THREE.Color(1.25, 1.25, 1.3) });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.7), mat);
    scr.position.set(0, 5.6, -10.2);
    scr.rotation.x = -0.12;
    this.scene.add(scr);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(7.95, 3.05, 0.25), new THREE.MeshStandardMaterial({ color: 0x0c0e14, roughness: 0.5, metalness: 0.6 }));
    frame.position.set(0, 5.6, -10.36);
    frame.rotation.x = -0.12;
    this.scene.add(frame);
    // hanger → shared metal batch
    for (const x of [-3.2, 3.2]) {
      this.staticBatch.add(new THREE.BoxGeometry(0.08, 2.4, 0.08), this.mats.metal, placedMatrix(x, 8.3, -10.3));
    }
    this.jumboTimer = 0;
    this._drawJumbo(null);
  }

  _drawJumbo(m) {
    const g = this.jumboCanvas.getContext('2d');
    const W = 1024, H = 360;
    g.fillStyle = '#05070f'; g.fillRect(0, 0, W, H);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a1024'); bg.addColorStop(1, '#04060d');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // side color bands
    g.fillStyle = '#1b48b8'; g.fillRect(0, 0, 34, H);
    g.fillStyle = '#b8232f'; g.fillRect(W - 34, 0, 34, H);
    const bs = m ? m.blue.rs.score : 0, rs = m ? m.red.rs.score : 0;
    const totalB = m ? m.blue.total : 0, totalR = m ? m.red.total : 0;
    const golden = m && m.isGolden;
    // names
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#7fb4ff'; g.font = `800 40px ${FONT_ZH}`; g.fillText('蓝方  청', 62, 48);
    g.fillStyle = '#ff8d7d'; g.font = `800 40px ${FONT_ZH}`; g.textAlign = 'right'; g.fillText('홍 红方', W - 62, 48);
    // scores
    g.textAlign = 'center';
    g.fillStyle = '#eaf3ff'; g.font = `900 168px "Avenir Next", "Helvetica Neue", Arial, sans-serif`;
    g.fillText(String(bs), 250, 182);
    g.fillStyle = '#ffece8'; g.fillText(String(rs), W - 250, 182);
    // total
    g.font = `700 30px ${FONT_ZH}`; g.fillStyle = 'rgba(200,220,255,0.72)';
    g.fillText(golden ? '总分冻结' : `总分 ${totalB}`, 250, 302);
    g.fillStyle = 'rgba(255,215,210,0.72)';
    g.fillText(golden ? '总分冻结' : `总分 ${totalR}`, W - 250, 302);
    // center panel
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(W / 2 - 170, 22, 340, H - 44);
    g.strokeStyle = golden ? '#ffd070' : 'rgba(255,255,255,0.16)'; g.lineWidth = 3; g.strokeRect(W / 2 - 170, 22, 340, H - 44);
    const t = m ? Math.max(0, Math.ceil(m.time)) : 0;
    const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0');
    g.fillStyle = golden ? '#ffd070' : (t <= 10 && m && (m.phase === 'fight' || m.phase === 'golden') ? '#ff6b5c' : '#ffe9c2');
    g.font = `900 132px "Avenir Next", "Helvetica Neue", Arial, sans-serif`;
    g.fillText(`${mm}:${ss}`, W / 2, 128);
    g.font = `800 34px ${FONT_ZH}`; g.fillStyle = '#d6b98a';
    const label = !m ? 'KYORUGI' : golden ? '黄金局 · GOLDEN ROUND' : `第 ${m.round} 局 · ROUND ${m.round}`;
    g.fillText(label, W / 2, 222);
    // gam-jeom pips — B8: 10 per athlete (10 GJ = PUN), blue left / red right,
    // two rows of 5 each, lit from gjPips(gj, 10) so both sides share one rule.
    g.font = `700 22px ${FONT_ZH}`; g.fillStyle = 'rgba(255,255,255,0.6)';
    g.textAlign = 'center';
    g.fillText('判罚 GJ', W / 2, 262);
    const pip = (x, y, on, col) => { g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.fillStyle = on ? col : 'rgba(255,255,255,0.14)'; g.fill(); };
    const gb = m ? m.blue.gjTotal : 0, gr = m ? m.red.gjTotal : 0;
    const sidePips = [gjPips(gb, 10), gjPips(gr, 10)];
    for (let s = 0; s < 2; s++) {
      const baseX = s === 0 ? W / 2 - 140 : W / 2 + 40;
      const col = s === 0 ? '#ffb14d' : '#ff7a5c';
      for (let i = 0; i < sidePips[s].length; i++) {
        pip(baseX + (i % 5) * 25, 296 + Math.floor(i / 5) * 26, sidePips[s][i], col);
      }
    }
    g.textAlign = 'left';
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.font = `700 22px ${FONT_ZH}`;
    g.textAlign = 'left'; g.fillText(`GJ ${gb}`, 64, 304); g.textAlign = 'right'; g.fillText(`GJ ${gr}`, W - 64, 304);
    this.jumboTex.needsUpdate = true;
  }

  // ------------------------------------------------------------- actors ------
  _buildActors() {
    this.blueF = new Fighter({ suit: 'hogu', color: 'blue', belt: '#111' });
    this.redF = new Fighter({ suit: 'hogu', color: 'red', belt: '#111' });
    this.refF = new Fighter({ suit: 'dobok', color: 'red', belt: '#141414' });
    for (const f of [this.blueF, this.redF, this.refF]) {
      // keep the rig's selective castShadow flags (forcing every mesh into the shadow pass doubled draw calls)
      f.group.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      this.scene.add(f.group);
    }
    this.glowTex = makeGlowTexture();
  }

  _buildConfetti() {
    const N = 360;
    const geo = new THREE.PlaneGeometry(0.075, 0.12);
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.confetti = new THREE.InstancedMesh(geo, mat, N);
    this.confetti.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    this.confetti.frustumCulled = false;
    this.confetti.visible = false;
    this.scene.add(this.confetti);
    this.confParts = [];
    this.confActive = false;
  }

  celebrate(side = 'blue') {
    const rnd = rng(Math.floor(Math.random() * 1e9));
    const cols = [[1.4, 0.3, 0.3], [0.4, 0.8, 1.5], [1.5, 1.2, 0.4], [0.5, 1.4, 0.7], [1.4, 0.5, 1.4], [1.5, 1.5, 1.5]];
    // B8: the winner's side biases the confetti palette + drop zone (blue = left / red = right).
    const red = side === 'red';
    const winCols = red ? [[1.6, 0.35, 0.3], [1.7, 0.75, 0.45]] : [[0.35, 0.8, 1.7], [0.55, 1.3, 1.7]];
    const xBias = red ? 1.8 : -1.8;
    const parts = [];
    for (let i = 0; i < 360; i++) {
      const c = rnd() < 0.4 ? winCols[Math.floor(rnd() * winCols.length)] : cols[Math.floor(rnd() * cols.length)];
      this.confetti.setColorAt(i, new THREE.Color(c[0], c[1], c[2]));
      parts.push({
        x: xBias + (rnd() - 0.5) * 14, y: 7.5 + rnd() * 3.5, z: (rnd() - 0.5) * 12,
        vx: (rnd() - 0.5) * 1.2, vy: -1.2 - rnd() * 1.8, vz: (rnd() - 0.5) * 1.2,
        rx: rnd() * 6.28, ry: rnd() * 6.28, sx: (rnd() - 0.5) * 8, sy: (rnd() - 0.5) * 8, delay: rnd() * 1.2,
      });
    }
    this.confetti.instanceColor.needsUpdate = true;
    this.confParts = parts;
    this.confActive = true;
    this.confetti.visible = true;
    this.confTime = 0;
  }

  // ------------------------------------------------------------- public ------
  setSize(w, h, pixelRatio) {
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1.25 ? 48 : 40;
    this.camera.updateProjectionMatrix();
    this.fx.setSize(w, h, pixelRatio);
  }

  /** Apply a quality preset: toggle bloom and resize the key-light shadow map. */
  setQuality(q) {
    if (!q) return;
    this.fx.setBloomEnabled(!!q.bloom);
    const size = q.shadowSize;
    if (this.key && this.key.shadow && this.key.shadow.mapSize.x !== size) {
      this.key.shadow.mapSize.set(size, size);
      if (this.key.shadow.map) { this.key.shadow.map.dispose(); this.key.shadow.map = null; }
    }
  }

  setMatch(match) {
    this.match = match;
    this.mode = 'match';
    this.confActive = false; this.confetti.visible = false;
    this.endTime = 0;
    this.fx.uniforms.uFlash.value = 0.0;
    this._drawJumbo(match);
  }

  clearMatch() { this.match = null; this.mode = 'none'; this.confActive = false; this.confetti.visible = false; }
  shakeCam(power = 1) { this.shake = Math.min(1.2, this.shake + 0.35 * power); }
  flash(color, amt = 0.35) { this.fx.flash(color, amt); }

  update(dt) {
    this.time += dt;
    const t = this.time;
    const m = this.match;
    const cam = this.camera;
    const narrow = window.innerWidth < 900;

    // ---- actors ----
    if (m) {
      if (m.finished && m.result) {
        this.endTime += dt;
        for (const [f, rig, side] of [[m.blue, this.blueF, 'blue'], [m.red, this.redF, 'red']]) {
          const win = m.result.winner === side;
          rig.apply(endPose(f, win, t, PLATFORM_Y));
        }
      } else {
        for (const [f, rig] of [[m.blue, this.blueF], [m.red, this.redF]]) {
          rig.apply(kyorugiPose(f, t, PLATFORM_Y));
        }
      }
      this.refF.apply(refereePose(t, PLATFORM_Y, 0.2 + Math.sin(t * 0.3) * 0.5, -4.9));
      // jumbotron @ 10 Hz
      this.jumboTimer -= dt;
      if (this.jumboTimer <= 0) { this.jumboTimer = 0.1; this._drawJumbo(m); }
    } else {
      this.blueF.apply(refereePose(t, PLATFORM_Y, -1.3, 0.2));
      this.redF.apply(refereePose(t, PLATFORM_Y, 1.3, 0.2));
      this.refF.apply(refereePose(t, PLATFORM_Y, 0, -4.9));
    }

    // ---- camera ----
    const basePos = narrow ? _basePos.set(0, 4.3, 13.2) : _basePos.set(0, 3.55, 9.9);
    if (m) {
      const mid = (m.blue.x + m.red.x) * 0.5;
      basePos.x += Math.max(-1.6, Math.min(1.6, mid * 0.35));
    }
    basePos.x += Math.sin(t * 0.31) * 0.22;
    basePos.y += Math.sin(t * 0.23) * 0.06;
    if (m && m.finished) {
      // slow push-in
      const k = Math.min(1, this.endTime / 6);
      basePos.z = damp(basePos.z, basePos.z - 1.6, 0.8, k);
    }
    const k = 1 - Math.exp(-3.2 * dt);
    this.camPos.lerp(basePos, k);
    const tgt = _tgtTmp.set(narrow ? 0 : basePos.x * 0.35, 1.72, 0);
    if (m && m.finished) tgt.y = 1.95;
    this.camTgt.lerp(tgt, 1 - Math.exp(-3.6 * dt));
    // shake
    this.shake *= Math.exp(-6 * dt);
    const sh = this.shake;
    cam.position.set(
      this.camPos.x + (Math.sin(t * 71) * 0.06 + Math.sin(t * 43) * 0.04) * sh,
      this.camPos.y + (Math.sin(t * 83) * 0.05) * sh,
      this.camPos.z,
    );
    cam.lookAt(this.camTgt);

    // ---- crowd sticks ----
    const dm = this.dummy;
    const amp = m && m.finished ? 1.8 : 1;
    for (let i = 0; i < this.sticks.length; i++) {
      const s = this.sticks[i];
      const sway = Math.sin(t * s.sp + s.ph);
      dm.position.set(s.x + sway * 0.09, s.y + sway * s.amp * amp, s.z);
      dm.rotation.set(0.25 + sway * 0.35 * s.tilt, 0, sway * 0.35 * s.tilt + 0.15);
      dm.scale.setScalar(1);
      dm.updateMatrix();
      this.stickMesh.setMatrixAt(i, dm.matrix);
    }
    this.stickMesh.instanceMatrix.needsUpdate = true;

    // ---- fixtures & beams ----
    for (const f of this.fixtures) {
      const k2 = 0.85 + Math.sin(t * 1.6 + f.phase) * 0.15;
      f.lens.material.color.copy(f.base).multiplyScalar(k2);
    }
    if (this.beams) {
      for (const b of this.beams) {
        const ang = Math.sin(t * 0.42 + b.phase) * 0.5;
        _beamTo.set(b.P.x * 0.55 + Math.cos(ang) * 1.8, PLATFORM_Y, b.P.z * 0.25 + 1.0 + Math.sin(ang) * 1.4);
        this.aimBeam(b.m, b.P, _beamTo);
        b.mat.opacity = b.baseOp * (0.8 + 0.2 * Math.sin(t * 0.9 + b.phase));
      }
    }
    this.ledMat.color.setRGB(1.1 + Math.sin(t * 1.1) * 0.12, 1.12, 1.25 + Math.sin(t * 0.8) * 0.1);
    // NB: jumboTex.needsUpdate is set inside _drawJumbo() only (10 Hz / match only) —
    // it used to be flagged every frame, causing a 1024×360 canvas upload per frame.

    // ---- confetti ----
    if (this.confActive) {
      this.confTime += dt;
      let alive = 0;
      for (let i = 0; i < this.confParts.length; i++) {
        const p = this.confParts[i];
        if (this.confTime < p.delay) { dm.position.set(0, -60, 0); dm.scale.setScalar(0.001); dm.updateMatrix(); this.confetti.setMatrixAt(i, dm.matrix); alive++; continue; }
        p.vy -= 1.9 * dt;
        p.vx += Math.sin(t * 2 + i) * 0.5 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.rx += p.sx * dt; p.ry += p.sy * dt;
        if (p.y < PLATFORM_Y + 0.02) { p.y = PLATFORM_Y + 0.02; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; p.sx *= 0.7; p.sy *= 0.7; }
        dm.position.set(p.x, p.y, p.z);
        dm.rotation.set(p.rx, p.ry, p.rx * 0.6);
        dm.scale.setScalar(1);
        dm.updateMatrix();
        this.confetti.setMatrixAt(i, dm.matrix);
        alive++;
      }
      this.confetti.instanceMatrix.needsUpdate = true;
      void alive;
    }

    // lights subtle pulse (same base intensities the scene is built with)
    this.blueLight.intensity = LIGHT_BASE.blue + Math.sin(t * 1.7) * 40;
    this.redLight.intensity = LIGHT_BASE.red + Math.sin(t * 1.9 + 1) * 40;
    this.backLight.intensity = LIGHT_BASE.back + Math.sin(t * 1.1 + 2) * 50;

    const u = this.fx.uniforms.uFlash;
    if (u.value > 0.001) u.value *= Math.exp(-7 * dt);
    this.fx.uniforms.uTime.value = t;
  }

  render() { this.fx.render(); }

  dispose() {
    this.scene.traverse((o) => {
      if (o.isMesh || o.isPoints) {
        o.geometry?.dispose?.();
        const m = o.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose()); else m?.dispose?.();
      }
    });
    this.env?.dispose?.();
  }
}
