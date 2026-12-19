// Dojang (training hall) world: wooden floor, hanji lattice windows, taeguk
// emblem, 8 trigram banners, volumetric light shafts, dust, and the holographic
// path/count markers for poomsae playback.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Fighter } from './character.js';
import { createPostFX } from './postfx.js';
import { buildTimeline, readyPose } from './poomsae-animator.js';
import {
  makeWoodFloor, makePlaster, makeTaegukEmblem, makeBanner, makeGlowTexture,
  makeRingTexture, makeBeamTexture, makeCountMarker, canvasTexture, rng, FONT_ZH,
} from './textures.js';
import { FORMS, buildPath } from '../data/poomsae.js';
import { StaticBatch, placedMatrix, localMatrix } from './merge.js';

const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();

export function makeEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return env;
}

function hanjiTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(S * 0.5, S * 0.45, 10, S * 0.5, S * 0.5, S * 0.72);
  gr.addColorStop(0, '#fff1d6'); gr.addColorStop(0.55, '#f6d8a8'); gr.addColorStop(1, '#c79a62');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  const rnd = rng(11);
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(${120 + rnd() * 60},${90 + rnd() * 40},${50 + rnd() * 30},${0.05 + rnd() * 0.07})`;
    g.lineWidth = 1 + rnd() * 2;
    const x = rnd() * S, y = rnd() * S;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 40, y + (rnd() - 0.5) * 40); g.stroke();
  }
  return canvasTexture(c);
}

export class DojangWorld {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04050a);
    this.scene.fog = new THREE.FogExp2(0x070910, 0.02);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.08, 90);
    this.env = makeEnvironment(renderer);
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.3;
    this.fx = createPostFX(renderer, this.scene, this.camera, {
      bloomStrength: 0.4, bloomThreshold: 1.0, vignette: 0.68, grain: 0.03,
    });
    this.time = 0;
    this.mode = 'home';
    this.preset = 'director';
    this.orbit = { yaw: 0.36, el: 0.2, dist: 4.8 };
    this.camPos = new THREE.Vector3(-1.2, 1.6, 5.4);
    this.camTarget = new THREE.Vector3(0, 1.0, 0);
    this.focus = new THREE.Vector3(0, 0, 0);
    this.onEvent = null;
    this.onCountEnd = null;
    this.onLoop = null;
    this.playing = false;
    this.speed = 1;
    this.playTime = 0;
    this.stopAt = null;
    this.loop = false;
    this.form = FORMS[0];
    this.timeline = null;
    this.demoTl = buildTimeline(FORMS[0]);
    this.demoTime = 0;
    this.highlight = -1;
    this._buildRoom();
    this._buildLights();
    this._buildFighter();
    this._buildPath();
    this._buildAtmosphere();
    this._applyPose(readyPose(0, 0, 0));
  }

  // ------------------------------------------------------------- room -------
  _buildRoom() {
    const M = (o) => new THREE.MeshStandardMaterial(o);
    const wood = makeWoodFloor();
    this.tex = { wood };
    const woodDark = M({ color: 0x2a180e, roughness: 0.62, metalness: 0.05 });
    const woodBeam = M({ color: 0x1e130c, roughness: 0.7 });
    const plaster = makePlaster('#2b2119', 5);
    const plasterBack = makePlaster('#241c16', 9);
    const wallMat = M({ map: plaster, roughness: 0.95 });
    const wallMatBack = M({ map: plasterBack, roughness: 0.95 });
    this.mats = { woodDark, woodBeam, wallMat, wallMatBack };
    // static room geometry is collected per material and merged into a handful
    // of meshes at the end of _buildRoom (241 → ~60 draw calls on the home scene)
    const batch = new StaticBatch();

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(17, 21),
      M({ map: wood.map, bumpMap: wood.bumpMap, bumpScale: 0.012, roughness: 0.42, metalness: 0.08, envMapIntensity: 0.55, color: 0xffffff }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 2.5);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // skirting border around the floor
    batch.add(new THREE.BoxGeometry(15.2, 0.05, 19.2), M({ color: 0x16110d, roughness: 0.5 }), placedMatrix(0, 0.015, 2.5));

    // back wall (z = -6.5)
    batch.add(new THREE.PlaneGeometry(17, 5.6), wallMatBack, placedMatrix(0, 2.8, -6.5), { receiveShadow: true });
    batch.add(new THREE.BoxGeometry(17, 1.05, 0.14), woodDark, placedMatrix(0, 0.525, -6.42));
    const railMat = M({ color: 0x3a2415, roughness: 0.5 });
    batch.add(new THREE.BoxGeometry(17, 0.09, 0.2), railMat, placedMatrix(0, 1.07, -6.4));
    // pillars on the back wall
    for (const x of [-7.4, -4.55, 4.55, 7.4]) {
      batch.add(new THREE.BoxGeometry(0.34, 5.6, 0.3), woodDark, placedMatrix(x, 2.8, -6.32));
    }

    // side walls
    for (const s of [-1, 1]) {
      batch.add(new THREE.PlaneGeometry(21, 5.6), wallMat, placedMatrix(s * 8.5, 2.8, 2.5, 0, -s * Math.PI / 2, 0), { receiveShadow: true });
      batch.add(new THREE.BoxGeometry(0.14, 1.05, 21), woodDark, placedMatrix(s * 8.42, 0.525, 2.5));
      batch.add(new THREE.BoxGeometry(0.2, 0.09, 21), railMat, placedMatrix(s * 8.4, 1.07, 2.5));
    }

    // ceiling + beams
    batch.add(new THREE.PlaneGeometry(17, 21), M({ color: 0x0c0907, roughness: 0.95 }), placedMatrix(0, 5.6, 2.5, Math.PI / 2, 0, 0));
    for (const z of [-6.1, -3.3, -0.5, 2.3, 5.1]) {
      batch.add(new THREE.BoxGeometry(17, 0.34, 0.36), woodBeam, placedMatrix(0, 5.36, z));
    }
    for (const x of [-6.6, -2.2, 2.2, 6.6]) {
      batch.add(new THREE.BoxGeometry(0.26, 0.22, 21), woodBeam, placedMatrix(x, 5.45, 2.5));
    }

    // ----- hanji lattice windows (merged: all paper panes = 1 mesh, all bars = 1 mesh) -----
    this.hanjiTex = hanjiTexture();
    const paperMat = new THREE.MeshBasicMaterial({ map: this.hanjiTex, color: new THREE.Color(1.75, 1.42, 1.02) });
    this.mats.paper = paperMat;
    const barMat = M({ color: 0x1a0f08, roughness: 0.6 });
    const addWindow = (w, h, cols, rows, x, y, z, ry) => {
      const base = placedMatrix(x, y, z, 0, ry, 0);
      batch.add(new THREE.PlaneGeometry(w, h), paperMat, localMatrix(base, 0, 0, 0.01));
      // frame
      const fT = 0.13;
      for (const [bw, bh, bx, by] of [[w + fT * 2, fT, 0, h / 2 + fT / 2], [w + fT * 2, fT, 0, -h / 2 - fT / 2], [fT, h + fT * 2, -w / 2 - fT / 2, 0], [fT, h + fT * 2, w / 2 + fT / 2, 0]]) {
        batch.add(new THREE.BoxGeometry(bw, bh, 0.16), barMat, localMatrix(base, bx, by, 0.05));
      }
      // vertical bars
      for (let i = 1; i < cols; i++) {
        const bx = -w / 2 + (i * w) / cols;
        batch.add(new THREE.BoxGeometry(0.034, h, 0.05), barMat, localMatrix(base, bx, 0, 0.055));
      }
      // horizontal bars
      for (let j = 1; j < rows; j++) {
        const by = -h / 2 + (j * h) / rows;
        const thick = j === Math.floor(rows / 2) ? 0.06 : 0.034;
        batch.add(new THREE.BoxGeometry(w, thick, 0.05), barMat, localMatrix(base, 0, by, (j === Math.floor(rows / 2) ? 0.06 : 0.055)));
      }
    };
    // side wall windows
    for (const s of [-1, 1]) {
      for (const z of [-3.6, 0.1, 3.8]) {
        addWindow(2.5, 3.0, 5, 8, s * 8.44, 2.85, z, -s * Math.PI / 2);
      }
    }
    // back wall windows
    for (const x of [-5.95, 5.95]) {
      addWindow(2.3, 2.9, 5, 7, x, 2.9, -6.44, 0);
    }

    // ----- taeguk emblem -----
    this.emblemTex = makeTaegukEmblem(1024);
    const emblemMat = new THREE.MeshStandardMaterial({
      map: this.emblemTex, transparent: true, roughness: 0.55, metalness: 0.25,
      emissive: 0xffffff, emissiveMap: this.emblemTex, emissiveIntensity: 0.5, depthWrite: false,
    });
    const emblem = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9), emblemMat);
    emblem.position.set(0, 3.05, -6.3);
    this.scene.add(emblem);
    // gold halo ring behind the emblem
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(1.52, 1.56, 64),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, 0.45), side: THREE.DoubleSide }),
    );
    halo.position.set(0, 3.05, -6.34);
    this.scene.add(halo);
    // warm back glow behind emblem
    this.emblemLight = new THREE.PointLight(0xffc37a, 2.2, 8, 1.8);
    this.emblemLight.position.set(0, 3.1, -5.4);
    this.scene.add(this.emblemLight);

    // ----- 8 trigram banners -----
    this.banners = {};
    const xs = [-1.95, -2.62, -3.29, -3.96, 1.95, 2.62, 3.29, 3.96];
    for (let i = 0; i < 8; i++) {
      const num = i < 4 ? i + 1 : i + 1;
      const tex = makeBanner(num);
      const mat = new THREE.MeshStandardMaterial({
        map: tex, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide,
        emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22,
      });
      const pivot = new THREE.Group();
      pivot.position.set(xs[i], 3.42, -6.18);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 1.62), mat);
      cloth.position.y = -0.84;
      pivot.add(cloth);
      // rod is static (pivots only sway a few hundredths of a radian) → batched
      batch.add(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 8), woodDark, placedMatrix(xs[i], 3.42, -6.18, 0, 0, Math.PI / 2));
      this.scene.add(pivot);
      this.banners[num] = { pivot, mat, phase: i * 0.7, cloth };
    }

    // ----- training props -----
    // freestanding kicking pads
    const padGeo = new THREE.BoxGeometry(0.44, 0.58, 0.13);
    const padBase = M({ color: 0x1b1d22, roughness: 0.5, metalness: 0.6 });
    const padFace = M({ color: 0xf5efe2, roughness: 0.6 });
    const mkPad = (x, z, color, rotY) => {
      const base = placedMatrix(x, 0, z, 0, rotY, 0);
      batch.add(new THREE.CylinderGeometry(0.32, 0.36, 0.07, 20), padBase, localMatrix(base, 0, 0.035, 0), { castShadow: true });
      batch.add(new THREE.CylinderGeometry(0.035, 0.04, 1.25, 10), padBase, localMatrix(base, 0, 0.65, 0), { castShadow: true });
      batch.add(padGeo, M({ color, roughness: 0.55, metalness: 0.05 }), localMatrix(base, 0, 1.38, 0.03, -0.12, 0, 0), { castShadow: true });
      batch.add(new THREE.CircleGeometry(0.15, 24), padFace, localMatrix(base, 0, 1.36, 0.105, -0.12, 0, 0), { castShadow: true });
    };
    mkPad(-4.6, 1.6, 0xb8232f, 0.9);
    mkPad(4.7, 0.2, 0x1f4ea8, -0.8);

    // bench with rolled mats along the right wall
    const benchBase = placedMatrix(6.9, 0, 2.2);
    batch.add(new THREE.BoxGeometry(0.55, 0.08, 2.6), woodDark, localMatrix(benchBase, 0, 0.46, 0));
    for (const dz of [-1.05, 1.05]) {
      batch.add(new THREE.BoxGeometry(0.5, 0.44, 0.09), woodDark, localMatrix(benchBase, 0, 0.22, dz));
    }
    const matCols = [0x1f4ea8, 0xb8232f, 0xd7b067, 0x1f4ea8, 0xb8232f];
    const matMats = {};
    matCols.forEach((c, i) => {
      const mm = matMats[c] || (matMats[c] = M({ color: c, roughness: 0.8 }));
      batch.add(new THREE.CylinderGeometry(0.115, 0.115, 0.62, 16), mm,
        localMatrix(benchBase, (i % 2 ? 0.1 : -0.1) * 0.6, 0.5 + 0.115 + (i > 2 ? 0.22 : 0), -0.75 + i * 0.36, Math.PI / 2, 0, 0),
        { castShadow: true });
    });

    // a low wooden dummy / striking post on the left
    const postBase = placedMatrix(-6.4, 0, -2.2);
    const postWood = M({ color: 0x6b4423, roughness: 0.75 });
    batch.add(new THREE.CylinderGeometry(0.14, 0.17, 1.55, 14), postWood, localMatrix(postBase, 0, 0.775, 0), { castShadow: true });
    batch.add(new THREE.SphereGeometry(0.15, 14, 10), M({ color: 0x55351b, roughness: 0.75 }), localMatrix(postBase, 0, 1.56, 0));
    for (const [ry, rz] of [[0.7, 0.5], [-0.8, -0.55]]) {
      batch.add(new THREE.CylinderGeometry(0.045, 0.05, 0.72, 10), postWood,
        localMatrix(postBase, Math.sin(ry) * 0.3, 1.18, Math.cos(ry) * 0.3, 0, ry, Math.PI / 2 + rz),
        { castShadow: true });
    }

    // build all merged static meshes for the room
    batch.build(this.scene);
  }

  // ----------------------------------------------------------- lights -------
  _buildLights() {
    const hemi = new THREE.HemisphereLight(0x8fa4d8, 0x2a1a10, 0.55);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff0dc, 1.15);
    key.position.set(4.5, 9, 6);
    key.target.position.set(0.3, 0, 1.8);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -6.5; key.shadow.camera.right = 6.5;
    key.shadow.camera.top = 7.5; key.shadow.camera.bottom = -5.5;
    key.shadow.camera.near = 1; key.shadow.camera.far = 30;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    this.scene.add(key, key.target);
    this.keyLight = key;

    const mkSpot = (x, y, z, tx, ty, tz, color, intensity, angle = 0.55) => {
      const s = new THREE.SpotLight(color, intensity, 16, angle, 0.85, 1.5);
      s.position.set(x, y, z);
      s.target.position.set(tx, ty, tz);
      this.scene.add(s, s.target);
      return s;
    };
    mkSpot(-3.2, 5.2, 2.4, -3.2, 0, 1.6, 0xffd9a8, 13);
    mkSpot(3.4, 5.2, 2.4, 3.4, 0, 1.6, 0xffd9a8, 11);
    mkSpot(0, 5.2, 0.2, 0, 0, 0.8, 0xfff0dd, 8.5, 0.6);

    // follow spot over the athlete
    this.follow = new THREE.SpotLight(0xfff2dc, 17, 14, 0.5, 0.9, 1.7);
    this.follow.position.set(0.6, 5.2, 2.4);
    this.follow.target.position.set(0, 1.0, 0);
    this.scene.add(this.follow, this.follow.target);

    // hanging paper lanterns (geometry merged; only the point lights stay live)
    this.lanterns = [];
    const lanBatch = new StaticBatch();
    const lmat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.55, 1.05, 0.58) });
    const lcap = new THREE.MeshStandardMaterial({ color: 0x1a110b, roughness: 0.6 });
    for (const [x, z] of [[-4.2, -1.6], [4.2, -1.6], [-4.2, 3.2], [4.2, 3.2]]) {
      const base = placedMatrix(x, 4.25, z);
      lanBatch.add(new THREE.CylinderGeometry(0.2, 0.24, 0.5, 18, 1, false), lmat, base);
      for (const dy of [0.26, -0.26]) {
        lanBatch.add(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 14), lcap, localMatrix(base, 0, dy, 0));
      }
      lanBatch.add(new THREE.CylinderGeometry(0.008, 0.008, 1.2, 6), lcap, localMatrix(base, 0, 0.86, 0));
      const pl = new THREE.PointLight(0xffbf80, 3.2, 8.5, 1.8);
      pl.position.set(x, 4.1, z);
      this.scene.add(pl);
      this.lanterns.push({ pl, phase: x * 0.7 + z });
    }
    lanBatch.build(this.scene);
  }

  // ----------------------------------------------------------- fighter ------
  _buildFighter() {
    this.fighter = new Fighter({ suit: 'dobok', belt: '#f2c14e' });
    // keep the rig's own selective castShadow flags instead of forcing every mesh into the shadow pass
    this.fighter.group.traverse((o) => { if (o.isMesh) { o.receiveShadow = false; o.frustumCulled = false; } });
    this.scene.add(this.fighter.group);
  }

  _applyPose(pose) {
    this._pose = pose;
    this.fighter.apply(pose);
  }

  // --------------------------------------------------------- path / HUD -----
  _buildPath() {
    this.pathGroup = new THREE.Group();
    this.pathGroup.visible = false;
    this.scene.add(this.pathGroup);
    this.pathItems = [];
    this.ringTex = makeRingTexture();
    this.glowTex = makeGlowTexture();
    this.markerTexCache = {};
  }

  _clearPath() {
    for (const it of this.pathItems) {
      this.pathGroup.remove(it.obj);
      if (it.dispose) it.dispose();
    }
    this.pathItems = [];
  }

  _buildPathFor(form) {
    this._clearPath();
    const path = buildPath(form);
    // dedupe consecutive
    const pts = [];
    for (const p of path) {
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.z - last.z) > 1e-3) pts.push({ x: p.x, z: p.z });
    }
    if (pts.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, 0.05, p.z)), false, 'catmullrom', 0.18);
      const segs = Math.max(120, pts.length * 14);
      const tubeGeo = new THREE.TubeGeometry(curve, segs, 0.03, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.35, 1.25, 1.7), transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      this.pathGroup.add(tube);
      this.pathItems.push({ obj: tube, dispose: () => { tubeGeo.dispose(); tubeMat.dispose(); } });
      const haloGeo = new THREE.TubeGeometry(curve, Math.max(80, segs >> 1), 0.085, 6, false);
      const haloMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.12, 0.42, 0.62), transparent: true, opacity: 0.38,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      this.pathGroup.add(halo);
      this.pathItems.push({ obj: halo, dispose: () => { haloGeo.dispose(); haloMat.dispose(); } });
    }
    // start pad
    {
      const geo = new THREE.PlaneGeometry(1.15, 1.15);
      const mat = new THREE.MeshBasicMaterial({
        map: this.ringTex, color: new THREE.Color(0.45, 1.3, 1.2), transparent: true, opacity: 0.7,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(path[0].x, 0.045, path[0].z);
      this.pathGroup.add(m);
      this.pathItems.push({ obj: m, dispose: () => { geo.dispose(); mat.dispose(); } });
    }
    // count markers
    this.markers = [];
    for (let i = 0; i < form.counts.length; i++) {
      const p = path[i + 1];
      const isK = form.counts[i].kihap;
      const geo = new THREE.PlaneGeometry(0.62, 0.62);
      const col = isK ? new THREE.Color(1.6, 0.55, 0.42) : new THREE.Color(1.15, 0.82, 0.42);
      const mat = new THREE.MeshBasicMaterial({
        map: this.ringTex, color: col, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, 0.048, p.z);
      this.pathGroup.add(ring);
      let sprite = null, sgeo, smat;
      if (!this.markerTexCache[i + 1]) this.markerTexCache[i + 1] = makeCountMarker(i + 1);
      sgeo = new THREE.PlaneGeometry(0.0001, 0.0001); // placeholder geometry to dispose? use shared sprite material
      sgeo.dispose();
      smat = new THREE.SpriteMaterial({ map: this.markerTexCache[i + 1], transparent: true, depthWrite: false });
      sprite = new THREE.Sprite(smat);
      sprite.scale.set(0.34, 0.34, 1);
      sprite.position.set(p.x, 0.78, p.z);
      this.pathGroup.add(sprite);
      this.pathItems.push({ obj: ring, dispose: () => { geo.dispose(); mat.dispose(); } });
      this.pathItems.push({ obj: sprite, dispose: () => { smat.dispose(); } });
      this.markers.push({ ring, mat, sprite, smat, base: p, isK });
    }
    if (this.markers.length) this.markers[0].smat.color.setRGB(1.7, 1.3, 0.7);
  }

  // ------------------------------------------------------- atmosphere -------
  _buildAtmosphere() {
    // dust motes
    const N = 520;
    const rnd = rng(99);
    const pos = new Float32Array(N * 3), phase = new Float32Array(N), speed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (rnd() - 0.5) * 13;
      pos[i * 3 + 1] = 0.2 + rnd() * 4.4;
      pos[i * 3 + 2] = -6 + rnd() * 10;
      phase[i] = rnd() * 100;
      speed[i] = 0.04 + rnd() * 0.12;
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dm = new THREE.PointsMaterial({
      size: 0.045, map: this.glowTex, transparent: true, opacity: 0.42, color: 0xffe2b8,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    this.dust = new THREE.Points(dg, dm);
    this.dust.frustumCulled = false;
    this.dustBase = { base: pos.slice(), phase, speed, N };
    this.scene.add(this.dust);

    // volumetric shafts from the side-wall windows (merged into one mesh)
    const beamTex = makeBeamTexture();
    const shaftBatch = new StaticBatch();
    const shaftMat = new THREE.MeshBasicMaterial({
      map: beamTex, color: new THREE.Color(1.25, 0.98, 0.68), transparent: true, opacity: 0.26,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    this.mats.shaft = shaftMat;
    const up = new THREE.Vector3(0, 1, 0);
    for (const s of [-1, 1]) {
      for (const z of [-3.6, 0.1, 3.8]) {
        const from = new THREE.Vector3(s * 8.4, 4.15, z);
        const to = new THREE.Vector3(s * 2.6, 0.02, z + 0.4);
        const dir = new THREE.Vector3().subVectors(from, to);
        const len = dir.length();
        const geo = new THREE.PlaneGeometry(2.35, len);
        const pos = to.clone().addScaledVector(dir, 0.5);
        const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
        const mat4 = new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(1, 1, 1));
        shaftBatch.add(geo, shaftMat, mat4);
      }
    }
    shaftBatch.build(this.scene);
    this.dustT = 0;
  }

  // ------------------------------------------------------------- public -----
  setSize(w, h, pixelRatio) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fx.setSize(w, h, pixelRatio);
  }

  /** Apply a quality preset: toggle bloom and resize the key-light shadow map. */
  setQuality(q) {
    if (!q) return;
    this.fx.setBloomEnabled(!!q.bloom);
    const size = q.shadowSize;
    const light = this.keyLight;
    if (light && light.shadow && light.shadow.mapSize.x !== size) {
      light.shadow.mapSize.set(size, size);
      if (light.shadow.map) { light.shadow.map.dispose(); light.shadow.map = null; }
    }
  }

  setMode(mode) {
    this.mode = mode;
    this.pathGroup.visible = mode === 'poomsae' && !!this.timeline;
    if (mode === 'home') { this.demoTime = 0; }
  }

  setPreset(name) {
    this.preset = name;
    if (name === 'director') this.orbit = { yaw: 0.36, el: 0.2, dist: 4.8 };
    else if (name === 'face') this.orbit = { yaw: null, el: 0.14, dist: 4.4 };
    else if (name === 'side') this.orbit = { yaw: 1.45, el: 0.16, dist: 4.7 };
    else if (name === 'top') this.orbit = { yaw: 0.36, el: 0.95, dist: 5.2 };
  }

  setForm(form) {
    this.form = form;
    this.timeline = buildTimeline(form);
    this.playTime = 0;
    this.stopAt = null;
    this.loop = false;
    this._buildPathFor(form);
    this.pathGroup.visible = this.mode === 'poomsae';
    this.highlight = -1;
    // banner spotlight
    for (const k in this.banners) {
      const b = this.banners[k];
      const on = Number(k) === form.num;
      b.mat.emissiveIntensity = on ? 0.95 : 0.2;
      b.cloth.scale.setScalar(on ? 1.06 : 1);
    }
    this._applyPose(this.timeline.sample(0));
    this._updateMarkers(-1, 0);
  }

  setPlaying(v) { this.playing = v; if (v) this.stopAt = null; }
  setSpeed(s) { this.speed = s; }

  /** Sync the athlete's belt with the current rank (color / stripe / dan bars). */
  setBelt(style) { this.fighter.setBelt(style); }

  /**
   * Play a small demo form in drill mode (no floor path / markers).
   * Used by the training centre for kick / block / flex demonstrations.
   */
  playDrill(form, opts = {}) {
    this.form = form;
    this.timeline = buildTimeline(form);
    this.mode = 'drill';
    this.pathGroup.visible = false;
    this.playTime = 0;
    this.loop = !!opts.loop;
    this.speed = opts.speed ?? 1;
    this.stopAt = this.loop ? null : this.timeline.duration;
    this.playing = true;
    this.highlight = -1;
    this._applyPose(this.timeline.sample(0));
  }

  /** Freeze the athlete in the ready stance (drill idle). */
  showReady() {
    this.mode = 'drill';
    this.timeline = null;
    this.pathGroup.visible = false;
    this.playing = false;
    this.stopAt = null;
    this.loop = false;
    this.playTime = 0;
    this._applyPose(readyPose(0, 0, 0));
    this.focus.set(0, 0, 0);
  }

  // play one count from a short lead-in, then pause at its end
  stepToCount(i, lead = 0.18) {
    const c = this.timeline.counts[i];
    if (!c) return;
    this.playTime = Math.max(0, c.t0 - lead);
    this.stopAt = c.t1;
    this.playing = true;
    this.loop = false;
    this._emitTo(this.playTime);
  }

  seekCount(i) { // jump without animating (shows the count's final pose)
    const c = this.timeline.counts[i];
    this.playTime = c.t1;
    this.stopAt = null;
    this.playing = false;
    this._applyPose(this.timeline.sample(this.playTime));
    this._updateMarkers(i, 0);
    this._emitTo(this.playTime);
  }

  scrubTo(t) {
    this.time = Math.max(0, Math.min(t, this.timeline.duration));
    this._applyPose(this.timeline.sample(this.time));
  }

  _emitTo(t) {
    if (!this.timeline || !this.onEvent) return;
    const { index } = this.timeline.countAt(t);
    const c = this.timeline.counts[index];
    for (const ev of c.events) if (ev.t <= t + 1e-4) this.onEvent(ev, index);
  }

  _updateMarkers(active, t) {
    if (!this.markers) return;
    for (let i = 0; i < this.markers.length; i++) {
      const mk = this.markers[i];
      const on = i === active;
      const past = active >= 0 && i < active;
      const pulse = on ? 1 + 0.16 * Math.sin(t * 7) : 1;
      mk.ring.scale.setScalar(pulse * (on ? 1.28 : 1));
      mk.mat.opacity = on ? 1 : (past ? 0.28 : 0.5);
      mk.mat.color.setRGB(on ? 1.9 : (mk.isK ? 1.6 : 1.15), on ? 1.35 : (mk.isK ? 0.55 : 0.82), on ? 0.6 : (mk.isK ? 0.42 : 0.42));
      mk.smat.opacity = on ? 1 : (past ? 0.45 : 0.85);
      mk.sprite.scale.setScalar(on ? 0.44 : 0.34);
      mk.sprite.position.y = mk.base ? 0.78 + Math.sin(t * 2 + i) * 0.02 : 0.78;
    }
  }

  // ------------------------------------------------------------- update -----
  update(dt) {
    this.time += dt;
    const t = this.time;
    let pose;
    if (this.mode === 'home') {
      this.demoTime += dt * 0.8;
      const dur = this.demoTl.duration;
      if (this.demoTime > dur + 1.2) this.demoTime = 0;
      pose = this.demoTl.sample(Math.min(this.demoTime, dur));
      this._applyPose(pose);
      this.focus.set(0, 0, 0);
      this._updateMarkers(-1, t);
    } else if (this.timeline) {
      const prevT = this.playTime;
      if (this.playing) {
        this.playTime += dt * this.speed;
        // loop
        if (this.loop && this.playTime >= this.timeline.duration + 0.9) {
          this.playTime = 0;
          this.onLoop && this.onLoop();
        }
        if (this.stopAt !== null && this.playTime >= this.stopAt) {
          this.playTime = this.stopAt;
          this.playing = false;
          this.stopAt = null;
          this.onCountEnd && this.onCountEnd();
        }
        // audio / fx events
        if (this.onEvent) {
          for (const c of this.timeline.counts) {
            if (c.t1 < prevT - 0.5 || c.t0 > this.playTime + 0.01) continue;
            for (const ev of c.events) if (ev.t > prevT && ev.t <= this.playTime) this.onEvent(ev, c.index);
          }
        }
      }
      const sampleT = this.loop ? (this.playTime % (this.timeline.duration + 0.9)) : Math.min(this.playTime, this.timeline.duration);
      pose = this.timeline.sample(Math.min(sampleT, this.timeline.duration));
      this._applyPose(pose);
      const ci = this.timeline.countAt(Math.min(sampleT, this.timeline.duration - 1e-4));
      const active = this.playTime <= 0 ? -1 : ci.index;
      this._updateMarkers(active, t);
      this.focus.set(pose.root.x, 0, pose.root.z);
    }

    // ---- camera ----
    const cam = this.camera;
    const target = _camTarget;
    const desiredPos = _camDesired;
    if (this.mode === 'home') {
      const narrow = window.innerWidth < 900;
      const th = 0.28 + Math.sin(t * 0.07) * 0.4;
      const dist = narrow ? 5.6 : 4.5;
      const el = 0.13;
      // the showcase form travels across the dojang: track the athlete so it stays
      // framed in the right half of the screen (centred on narrow viewports)
      const rx = pose ? pose.root.x : 0, rz = pose ? pose.root.z : 0;
      const off = narrow ? 0 : 0.62;                       // metres to the right of the look axis
      const tx = rx - Math.cos(th) * off, tz = rz + Math.sin(th) * off;
      target.set(tx, 1.02, tz);
      desiredPos.set(tx + Math.sin(th) * Math.cos(el) * dist, 1.02 + Math.sin(el) * dist, tz + Math.cos(th) * Math.cos(el) * dist);
      const k = 1 - Math.exp(-2.2 * dt);
      this.camPos.lerp(desiredPos, k);
      this.camTarget.lerp(target, k);
    } else {
      const faceYaw = pose ? pose.root.yaw : 0;
      const narrow = window.innerWidth < 900;
      let yaw = this.orbit.yaw;
      if (this.preset === 'face') {
        // smoothed facing yaw (take the nearest equivalent to the current orbit angle)
        const cur = this.orbit.curYaw ?? faceYaw;
        let d = faceYaw - cur;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.orbit.curYaw = cur + d * (1 - Math.exp(-1.6 * dt));
        yaw = this.orbit.curYaw;
      }
      const dist = this.orbit.dist * (narrow ? 1.3 : 1);
      const el = this.orbit.el;
      target.set(this.focus.x, 1.02, this.focus.z);
      desiredPos.set(
        target.x + Math.sin(yaw) * Math.cos(el) * dist,
        target.y + Math.sin(el) * dist,
        target.z + Math.cos(yaw) * Math.cos(el) * dist,
      );
      const k = 1 - Math.exp(-3.2 * dt);
      this.camPos.lerp(desiredPos, k);
      this.camTarget.lerp(target, 1 - Math.exp(-4.5 * dt));
    }
    cam.position.copy(this.camPos);
    cam.lookAt(this.camTarget);

    // follow spot
    if (this.mode !== 'home') {
      this.follow.position.set(this.focus.x + 0.9, 5.2, this.focus.z + 2.2);
      this.follow.target.position.set(this.focus.x, 1.0, this.focus.z);
      this.follow.target.updateMatrixWorld();
    } else {
      const rx = pose ? pose.root.x : 0, rz = pose ? pose.root.z : 0;
      this.follow.position.set(rx + 0.9, 5.2, rz + 2.2);
      this.follow.target.position.set(rx, 1.0, rz);
      this.follow.target.updateMatrixWorld();
    }

    // dust drift — throttled to 30 Hz so the vertex buffer uploads at most 30×/s
    this.dustT -= dt;
    if (this.dustT <= 0) {
      this.dustT = 1 / 30;
      const db = this.dustBase;
      const arr = this.dust.geometry.attributes.position.array;
      for (let i = 0; i < db.N; i++) {
        const ph = db.phase[i];
        arr[i * 3] = db.base[i * 3] + Math.sin(t * 0.22 + ph) * 0.45;
        arr[i * 3 + 1] = 0.25 + ((db.base[i * 3 + 1] + t * db.speed[i] + ph) % 4.4);
        arr[i * 3 + 2] = db.base[i * 3 + 2] + Math.cos(t * 0.17 + ph * 1.3) * 0.35;
      }
      this.dust.geometry.attributes.position.needsUpdate = true;
    }

    // shafts & banners & lantern flicker
    const shOp = 0.22 + Math.sin(t * 0.5) * 0.025;
    this.mats.shaft.opacity = shOp;
    for (const k in this.banners) {
      const b = this.banners[k];
      b.pivot.rotation.x = Math.sin(t * 0.75 + b.phase) * 0.028;
      b.pivot.rotation.z = Math.cos(t * 0.55 + b.phase * 1.7) * 0.012;
    }
    for (const l of this.lanterns) {
      l.pl.intensity = 3.2 + Math.sin(t * 2.3 + l.phase) * 0.28 + Math.sin(t * 7.1 + l.phase) * 0.08;
    }
    this.emblemLight.intensity = 2.2 + Math.sin(t * 1.3) * 0.22;
    this.fx.uniforms.uTime.value = t;
    // fade flash
    const u = this.fx.uniforms.uFlash;
    if (u.value > 0.001) u.value *= Math.exp(-6 * dt);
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
