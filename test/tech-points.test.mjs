// Iteration C2: 4-phase technique points (chamber / rotation / impact /
// rechamber) for the core 20–30 techniques, labelled as teaching notes (not
// official Kukkiwon text), plus gesture-triggered Korean speech synthesis.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  TECH_POINTS, TECH_POINT_IDS, TECH_POINT_NOTE, PHASES, DRILL_KICK_TECH,
  techPoint, techPointsForCodes, techPointsForForm, techPointsForKicks,
} from '../src/data/tech-points.js';
import { ALL_FORMS, FORM_BY_ID } from '../src/data/poomsae.js';
import { DRILL_KICK_ORDER } from '../src/data/ranks.js';
import { techPointsHTML } from '../src/ui/tech-points.js';
import {
  speechSupported, stopKoreanSpeech, speakKorean, speakFromButton, handleSpeechClick,
} from '../src/ui/speech.js';

const ROOT = new URL('..', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HANGUL = /[\uAC00-\uD7A3]/;
const PHASE_ZH = ['蓄势', '转体发力', '击打定格', '回收复位'];
const HANGUL_TECH_IDS = ['apchagi', 'dollyeochagi', 'yeopchagi'];

test('核心技法 30 项（20–30 范围内）：每项含中/韩/英名称与四阶段要点，四阶段互不相同', () => {
  assert.ok(TECH_POINT_IDS.length >= 20 && TECH_POINT_IDS.length <= 30, `数量 ${TECH_POINT_IDS.length}`);
  assert.equal(TECH_POINT_IDS.length, 30);
  assert.equal(new Set(TECH_POINT_IDS).size, 30);
  assert.equal(TECH_POINT_NOTE, '教学要点（非官方原文）');
  assert.deepEqual(PHASES.map((p) => p.id), ['chamber', 'rotation', 'impact', 'rechamber']);
  assert.deepEqual(PHASES.map((p) => p.zh), PHASE_ZH);
  for (const id of TECH_POINT_IDS) {
    const p = TECH_POINTS[id];
    for (const k of ['zh', 'ko', 'en', 'group', 'chamber', 'rotation', 'impact', 'rechamber']) {
      assert.equal(typeof p[k], 'string', `${id}.${k} 应为字符串`);
      assert.ok(p[k].trim().length >= 2, `${id}.${k} 不能为空`);
    }
    assert.match(p.ko, HANGUL, `${id}.ko 应为韩文`);
    const phases = PHASES.map((ph) => p[ph.id]);
    assert.equal(new Set(phases).size, 4, `${id} 四阶段要点不能重复`);
    assert.ok(phases.every((s) => s.length >= 6), `${id} 要点须有实际内容`);
  }
  for (const id of HANGUL_TECH_IDS) assert.ok(TECH_POINTS[id], `缺 ${id}`);
});

test('覆盖：18 套品势（含 basic）每套至少命中 1 项；10 项考级腿法全部映射到要点', () => {
  let empty = [];
  for (const form of ALL_FORMS) {
    const pts = techPointsForForm(form);
    if (!pts.length) empty.push(form.id);
    const ids = pts.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length, `${form.id} 去重`);
  }
  assert.deepEqual(empty, []);
  assert.equal(techPointsForForm(FORM_BY_ID.t1).length, 5);
  assert.equal(techPointsForForm(FORM_BY_ID.t8).length, 12);
  assert.ok(techPointsForForm(FORM_BY_ID.keumgang).some((p) => p.id === 'geumgangmakgi'));
  assert.deepEqual(techPointsForForm(null), []);

  assert.equal(DRILL_KICK_ORDER.length, 10);
  for (const kid of DRILL_KICK_ORDER) {
    const tech = DRILL_KICK_TECH[kid];
    assert.ok(tech && TECH_POINTS[tech], `腿法 ${kid} 未映射到要点`);
  }
  const kicks = techPointsForKicks(DRILL_KICK_ORDER);
  assert.equal(kicks.length, 10);
  assert.deepEqual(techPoint('__nope__'), null);
  assert.equal(techPointsForCodes(['punch', 'punch', 'not-a-tech', 'arae']).length, 2);
});

test('渲染：四阶段列表、每项带 aria-label/aria-pressed 的韩语朗读按钮、标注「教学要点（非官方原文）」', () => {
  const pts = techPointsForForm(FORM_BY_ID.t1);
  const html = techPointsHTML(pts);
  assert.ok(html.includes('data-tp-block'));
  assert.ok(html.includes('教学要点（非官方原文）'));
  assert.ok(html.includes('<h4>四阶段要点'));
  const itemCount = (html.match(/class="tp-item"/g) || []).length;
  assert.equal(itemCount, pts.length);
  assert.equal((html.match(/<ol class="tp-phases">/g) || []).length, pts.length);
  for (const ph of PHASE_ZH) assert.ok(html.includes(ph), `缺阶段 ${ph}`);
  for (const p of pts) {
    assert.ok(html.includes(`data-tp-id="${p.id}"`));
    assert.ok(html.includes(`data-say-ko="${p.ko}"`), `${p.id} 朗读文本`);
    assert.ok(html.includes(`aria-label="韩语朗读：${p.zh}（${p.ko}）"`), `${p.id} aria-label`);
  }
  assert.equal((html.match(/aria-pressed="false"/g) || []).length, pts.length);
  assert.equal((html.match(/<li>/g) || []).length, pts.length * 4, '每项 4 个阶段');
  assert.ok(html.includes('speechSynthesis'), '说明朗读来源与降级');
  assert.ok(!html.includes('自动播放韩语'));
  const noHead = techPointsHTML(pts.slice(0, 1), { heading: false });
  assert.ok(!noHead.includes('<h4>'));
  assert.equal(techPointsHTML([]), '');
  assert.equal(techPointsHTML(null), '');
});

test('朗读：无 speechSynthesis 环境静默降级（不抛错、返回 false、aria-pressed 保持 false）', () => {
  assert.equal(typeof globalThis.window, 'undefined');
  assert.equal(speechSupported(), false);
  assert.equal(speakKorean('몸통 지르기'), false);
  assert.equal(speakKorean('몸통 지르기', null), false);
  const btn = fakeBtn('몸통 지르기');
  assert.equal(speakKorean('몸통 지르기', btn), false);
  assert.equal(btn.getAttribute('aria-pressed'), 'false');
  assert.equal(handleSpeechClick({ closest: () => btn }), true);
  assert.equal(btn.getAttribute('aria-pressed'), 'false');
  assert.equal(handleSpeechClick({ closest: () => null }), false);
  assert.equal(handleSpeechClick(null), false);
  assert.equal(speakFromButton(null), false);
  assert.doesNotThrow(() => stopKoreanSpeech());
});

function fakeBtn(text, pressed = 'false') {
  const attrs = { 'data-say-ko': text, 'aria-pressed': pressed };
  return {
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    setAttribute: (k, v) => { attrs[k] = String(v); },
  };
}

test('朗读（模拟浏览器）：点击才 speak、ko-KR、cancel 先于 speak、结束复位；speak 抛错静默失败；再点同一按钮取消', () => {
  const calls = { cancel: 0, speak: [], utterances: [], timers: [] };
  const prevWindow = globalThis.window;
  const prevSetTimeout = globalThis.setTimeout;
  try {
    globalThis.window = {
      speechSynthesis: {
        cancel() { calls.cancel++; },
        speak(u) {
          if (calls.throwOnSpeak) throw new Error('boom');
          calls.speak.push(u);
        },
      },
      SpeechSynthesisUtterance: class {
        constructor(text) { this.text = text; calls.utterances.push(this); }
      },
    };
    globalThis.setTimeout = (fn, ms) => { calls.timers.push({ fn, ms }); return 0; };

    assert.equal(speechSupported(), true);
    const btn = fakeBtn('몸통 지르기');
    assert.equal(calls.speak.length, 0, '模块加载/创建按钮时不自动播放');
    assert.equal(speakKorean('몸통 지르기', btn), true);
    assert.equal(calls.cancel, 1);
    assert.equal(calls.speak.length, 1);
    const u = calls.speak[0];
    assert.equal(u.text, '몸통 지르기');
    assert.equal(u.lang, 'ko-KR');
    assert.equal(u.rate, 0.85);
    assert.equal(btn.getAttribute('aria-pressed'), 'true');
    assert.equal(typeof u.onend, 'function');
    assert.equal(typeof u.onerror, 'function');
    assert.equal(calls.timers.length, 1);
    assert.equal(calls.timers[0].ms, 4500, '兜底复位定时器');
    u.onend();
    assert.equal(btn.getAttribute('aria-pressed'), 'false');

    // delegated click on a real [data-say-ko] button triggers speech
    assert.equal(handleSpeechClick({ closest: (sel) => (sel === '[data-say-ko]' ? btn : null) }), true);
    assert.equal(calls.speak.length, 2);
    assert.equal(btn.getAttribute('aria-pressed'), 'true');
    // clicking again while pressed stops (cancel) instead of re-speaking
    const before = calls.speak.length;
    assert.equal(handleSpeechClick({ closest: () => btn }), true);
    assert.equal(calls.speak.length, before);
    assert.equal(calls.cancel, 3);
    assert.equal(btn.getAttribute('aria-pressed'), 'false');

    // speechSynthesis.speak throws → silent false, pressed reset
    calls.throwOnSpeak = true;
    const btn2 = fakeBtn('돌려차기');
    assert.doesNotThrow(() => speakKorean('돌려차기', btn2));
    assert.equal(speakKorean('돌려차기', btn2), false);
    assert.equal(btn2.getAttribute('aria-pressed'), 'false');
    calls.throwOnSpeak = false;

    // stop cancels
    stopKoreanSpeech();
    assert.equal(calls.cancel, 6);
    // non-string / empty input never speaks
    assert.equal(speakKorean(''), false);
    assert.equal(speakKorean(null), false);
  } finally {
    if (prevWindow === undefined) delete globalThis.window; else globalThis.window = prevWindow;
    globalThis.setTimeout = prevSetTimeout;
  }
});

test('界面接线：品势知识卡含四阶段卡与朗读拦截，考级首页含「考级讲解 · 四阶段要点」，考核说明页含本项要点', () => {
  const detail = read('src/ui/poomsae-detail.js');
  assert.ok(detail.includes("from './tech-points.js'"));
  assert.ok(detail.includes("from './speech.js'"));
  assert.ok(detail.includes('techPointsHTML(corePoints'));
  assert.ok(detail.includes('k-tech-points'));
  assert.ok(detail.includes('handleSpeechClick(e.target)'));
  assert.ok(detail.includes('stopKoreanSpeech()'));

  const train = read('src/ui/train.js');
  assert.ok(train.includes('examPlanPoints'));
  assert.ok(train.includes('考级讲解 · 四阶段要点'));
  assert.ok(train.includes('techPointsHTML(examPoints'));
  assert.ok(train.includes('本项腿法 · 四阶段要点'));
  assert.ok(train.includes('本项格挡 · 四阶段要点'));
  assert.ok(train.includes('handleSpeechClick(e.target)'));
  assert.ok(train.includes('stopKoreanSpeech()'));

  const ui = read('src/ui/tech-points.js');
  assert.ok(ui.includes('aria-label="韩语朗读：'));
  assert.ok(ui.includes('aria-pressed="false"'));
  assert.ok(ui.includes('data-say-ko'));
  assert.ok(ui.includes('TECH_POINT_NOTE'));
});
