// Post-processing chain: RenderPass -> UnrealBloom -> film grade -> OutputPass.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { DPR_CAP } from './quality.js';

const GradeShader = {
  name: 'ArenaGrade',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.62 },
    uGrain: { value: 0.028 },
    uSat: { value: 1.06 },
    uContrast: { value: 1.04 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1.0, 0.82, 0.5) },
    uDim: { value: 1.0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uSat, uContrast, uFlash, uDim;
    uniform vec3 uFlashColor;
    varying vec2 vUv;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = max(c.rgb, vec3(0.0));
      // split-tone: cool shadows, warm highlights
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 cool = col * vec3(0.95, 0.985, 1.05);
      vec3 warm = col * vec3(1.045, 1.0, 0.945);
      col = mix(cool, warm, smoothstep(0.08, 0.85, l));
      // contrast around mid grey + saturation
      col = (col - 0.18) * uContrast + 0.18;
      float g = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(g), col, uSat);
      col *= uDim;
      // vignette
      vec2 q = vUv - 0.5;
      float v = smoothstep(0.92, 0.30, length(q * vec2(1.0, 0.94)));
      col *= mix(1.0, v, uVignette);
      // film grain (animated)
      float n = hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 137.0) - 0.5;
      col += n * uGrain * (1.0 - l * 0.5);
      // hit / kihap flash
      col = mix(col, uFlashColor, clamp(uFlash, 0.0, 1.0));
      gl_FragColor = vec4(max(col, vec3(0.0)), c.a);
    }`,
};

export function createPostFX(renderer, scene, camera, opts = {}) {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(1, 1),
    opts.bloomStrength ?? 0.42,
    opts.bloomRadius ?? 0.55,
    opts.bloomThreshold ?? 0.82,
  );
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.uVignette.value = opts.vignette ?? 0.62;
  grade.uniforms.uGrain.value = opts.grain ?? 0.028;
  const output = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloom);
  composer.addPass(grade);
  composer.addPass(output);
  const clampPR = (pr) => Math.max(0.5, Math.min(DPR_CAP, Number(pr) || 1));
  let pixelRatio = clampPR(window.devicePixelRatio || 1);
  composer.setPixelRatio(pixelRatio);
  return {
    composer, bloom, grade, uniforms: grade.uniforms,
    render() { composer.render(); },
    /** Bloom is toggled by the adaptive-quality chain (B3). */
    setBloomEnabled(on) { bloom.enabled = !!on; },
    bloomEnabled() { return bloom.enabled; },
    /** Keep the composer's internal render targets in lock-step with the renderer DPR. */
    setPixelRatio(pr) {
      pixelRatio = clampPR(pr);
      composer.setPixelRatio(pixelRatio);
    },
    setSize(w, h, pr) {
      if (pr != null) { pixelRatio = clampPR(pr); composer.setPixelRatio(pixelRatio); }
      else composer.setPixelRatio(pixelRatio);
      composer.setSize(w, h);
      bloom.setSize(w, h);
    },
    flash(color, amount = 1) {
      if (color) grade.uniforms.uFlashColor.value.set(color);
      grade.uniforms.uFlash.value = amount;
    },
  };
}
