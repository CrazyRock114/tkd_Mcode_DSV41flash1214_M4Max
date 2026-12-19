// Iteration C1: Kukkiwon official-channel video links on the 17 official forms.
// - every entry is oEmbed-verified (archive must agree with the runtime data)
// - `basic` is this app's own beginner routine and must NOT get a video link
// - cards are lazy (thumbnail + target=_blank link), never an embedded iframe,
//   and never claim to be a frame-synced reference for this app's animation.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  KUKKIWON_VIDEOS, KUKKIWON_CHANNEL, KUKKIWON_VERIFIED_AT, KUKKIWON_DISCLAIMER,
  KUKKIWON_ARCHIVE, KUKKIWON_VIDEO_IDS, kukkiwonVideo,
} from '../src/data/kukkiwon-videos.js';
import {
  ALL_FORMS, FORMS, YUDANJA, YUDANJA_FORMS, BASIC_FORM, FORM_BY_ID,
} from '../src/data/poomsae.js';
import { kukkiwonVideoCardHTML } from '../src/ui/kukkiwon-video.js';

const ROOT = new URL('..', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const archive = JSON.parse(read(KUKKIWON_ARCHIVE));
const cardSrc = read('src/ui/kukkiwon-video.js');

test('17 套官方品势（8 太极 + 9 黑带品势）各有一条外链；basic 不配视频', () => {
  const officialIds = [...FORMS.map((f) => f.id), ...YUDANJA_FORMS.map((f) => f.id)];
  assert.equal(officialIds.length, 17);
  assert.equal(KUKKIWON_VIDEO_IDS.length, 17);
  assert.deepEqual([...KUKKIWON_VIDEO_IDS].sort(), [...officialIds].sort());
  assert.equal(kukkiwonVideo('basic'), null);
  assert.equal(KUKKIWON_VIDEOS.basic, undefined);
  assert.equal(BASIC_FORM.id, 'basic');
});

test('每条数据：videoId 11 位且唯一、url 为 watch 链接、标题 === 品势韩文名、频道与核验日期正确', () => {
  const ids = new Set();
  for (const formId of KUKKIWON_VIDEO_IDS) {
    const v = KUKKIWON_VIDEOS[formId];
    const form = FORM_BY_ID[formId];
    assert.ok(form, `${formId} 应对应一个真实品势`);
    assert.match(v.videoId, /^[A-Za-z0-9_-]{11}$/, `${formId} videoId`);
    assert.ok(!ids.has(v.videoId), `${formId} 重复 videoId ${v.videoId}`);
    ids.add(v.videoId);
    assert.equal(v.url, `https://www.youtube.com/watch?v=${v.videoId}`, `${formId} url`);
    assert.equal(v.title, form.ko, `${formId} 标题必须与品势韩文名一致`);
    assert.equal(v.channel, KUKKIWON_CHANNEL.name, `${formId} channel`);
    assert.equal(v.verifiedAt, KUKKIWON_VERIFIED_AT, `${formId} verifiedAt`);
  }
  assert.equal(KUKKIWON_VERIFIED_AT, '2026-12-17');
  assert.equal(KUKKIWON_CHANNEL.handle, '@kukkiwonpr');
  assert.equal(KUKKIWON_CHANNEL.url, 'https://www.youtube.com/@kukkiwonpr');
  assert.equal(KUKKIWON_DISCLAIMER, '外链 Kukkiwon 官方整套示范，不代表本作标准');
});

test('oEmbed 原始校验存档与运行数据一致：17/17 通过、无失败项、逐条 200 + 官方频道 + 标题匹配', () => {
  assert.equal(archive.verifiedAt, KUKKIWON_VERIFIED_AT);
  assert.equal(archive.endpoint, 'https://www.youtube.com/oembed');
  assert.deepEqual(archive.channel, KUKKIWON_CHANNEL);
  assert.equal(archive.total, 17);
  assert.equal(archive.passed, 17);
  assert.deepEqual(archive.failed, []);
  assert.equal(archive.results.length, 17);
  const byForm = Object.fromEntries(archive.results.map((r) => [r.formId, r]));
  assert.deepEqual(Object.keys(byForm).sort(), [...KUKKIWON_VIDEO_IDS].sort());
  for (const formId of KUKKIWON_VIDEO_IDS) {
    const r = byForm[formId];
    const v = KUKKIWON_VIDEOS[formId];
    assert.equal(r.videoId, v.videoId, `${formId} 存档 videoId 与数据一致`);
    assert.equal(r.url, v.url, `${formId} 存档 url 与数据一致`);
    assert.equal(r.expectedTitle, v.title, `${formId} 存档标题与数据一致`);
    assert.equal(r.httpStatus, 200, `${formId} HTTP 200`);
    assert.equal(r.ok, true, `${formId} ok`);
    assert.deepEqual(r.checks, {
      status200: true, typeVideo: true, channelUrl: true, channelName: true, titleMatch: true,
    }, `${formId} checks`);
    assert.equal(r.response.type, 'video');
    assert.equal(r.response.author_url, KUKKIWON_CHANNEL.url, `${formId} author_url`);
    assert.equal(r.response.author_name, KUKKIWON_CHANNEL.name, `${formId} author_name`);
    assert.equal(r.response.title, v.title, `${formId} response.title === 数据 title`);
  }
  const script = read('scripts/verify-kukkiwon-oembed.mjs');
  assert.ok(script.includes('oembed'), '校验脚本走 oembed 接口');
  assert.ok(script.includes('author_url') && script.includes('author_name') && script.includes('title'));
});

test('知识卡：懒加载缩略图 + 新窗口外链，无 iframe、无同步对照式夸大，含免责声明与核验信息', () => {
  const v = KUKKIWON_VIDEOS.t1;
  const html = kukkiwonVideoCardHTML(FORM_BY_ID.t1);
  assert.ok(html.includes(`data-kv-card="t1"`));
  assert.ok(html.includes(`href="${v.url}"`));
  assert.ok(html.includes(`data-kv-link="${v.videoId}"`));
  assert.ok(html.includes('target="_blank"'));
  assert.ok(html.includes('rel="noopener noreferrer"'));
  assert.ok(html.includes('loading="lazy"'));
  assert.ok(html.includes('decoding="async"'));
  assert.ok(html.includes(`https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`));
  assert.ok(html.includes('lang="ko"') && html.includes(v.title), '显示视频标题（韩文）');
  assert.ok(html.includes('@kukkiwonpr'));
  assert.ok(html.includes('2026-12-17'));
  assert.ok(html.includes('oEmbed 校验通过'));
  assert.ok(html.includes(KUKKIWON_DISCLAIMER), '必须原样包含诚实的免责声明');
  assert.ok(html.includes('本页不嵌入播放器'));
  assert.ok(html.includes('需可访问 YouTube'), '应提示外链/缩略图需可访问 YouTube');
  assert.ok(html.includes('无法访问时不影响本页其他内容'));
  assert.ok(!html.includes('<iframe'), '不得嵌入 iframe 播放器');
  assert.ok(!html.includes('/embed/'));
  assert.ok(!html.includes('autoplay'));
  const disclaimers = fs.readdirSync(new URL('src/ui', ROOT)).filter((f) => f.endsWith('.js'))
    .map((f) => read(`src/ui/${f}`)).join('\n');
  for (const banned of ['同步对照', '原片同步', '同步对比', '逐帧对照']) {
    assert.ok(!disclaimers.includes(banned), `界面文案不应出现「${banned}」`);
    assert.ok(!cardSrc.includes(banned));
  }
  assert.ok(cardSrc.includes('loading="lazy"') && cardSrc.includes('target="_blank"'));
  assert.ok(!cardSrc.includes('<iframe'));
});

test('basic 品势：只给「不是官方品势、不硬配视频」说明卡，不含任何外链或视频 ID', () => {
  const html = kukkiwonVideoCardHTML(BASIC_FORM);
  assert.ok(html.includes('data-kv-none="basic"'));
  assert.ok(html.includes('不是国技院官方品势'));
  assert.ok(html.includes('不硬配官方视频外链'));
  assert.ok(!html.includes('data-kv-link'));
  assert.ok(!html.includes('data-kv-card'));
  assert.ok(!html.includes('youtube.com'));
  assert.ok(!html.includes('ytimg.com'));
  assert.ok(!html.includes('<iframe'));
});

test('全部 18 套品势：17 套渲染外链卡（无 iframe），basic 渲染说明卡；知识页与黑带品势弹窗均已接线', () => {
  assert.equal(ALL_FORMS.length, 18);
  let official = 0, basic = 0;
  for (const form of ALL_FORMS) {
    const html = kukkiwonVideoCardHTML(form);
    assert.ok(!html.includes('<iframe'), `${form.id} 不应含 iframe`);
    if (form.id === 'basic') {
      assert.ok(html.includes('data-kv-none="basic"'));
      basic++;
    } else {
      const m = html.match(/data-kv-link="/g) || [];
      assert.equal(m.length, 2, `${form.id}：缩略图与按钮两处外链`);
      assert.ok(html.includes(KUKKIWON_DISCLAIMER));
      assert.ok(html.includes(KUKKIWON_VIDEOS[form.id].url));
      official++;
    }
  }
  assert.equal(official, 17);
  assert.equal(basic, 1);

  const detail = read('src/ui/poomsae-detail.js');
  assert.ok(detail.includes("from './kukkiwon-video.js'"));
  assert.ok(detail.includes('kukkiwonVideoCardHTML(form)'));
  const list = read('src/ui/poomsae-list.js');
  assert.ok(list.includes("from './kukkiwon-video.js'"));
  assert.ok(list.includes('kukkiwonVideoCardHTML(y)'));
});

test('黑带品势知识卡弹窗数据（YUDANJA）与品势 id 一致：9 套都能打开并渲染外链卡（含天拳 천권 → cheonkwon）', () => {
  assert.equal(YUDANJA.length, 9);
  assert.equal(YUDANJA.find((y) => y.ko === '천권').id, 'cheonkwon');
  assert.equal(FORM_BY_ID.cheonkwon.ko, '천권');
  for (const y of YUDANJA) {
    const form = FORM_BY_ID[y.id];
    assert.ok(form, `YUDANJA id ${y.id} 应存在于 FORM_BY_ID`);
    assert.equal(form.ko, y.ko);
    const html = kukkiwonVideoCardHTML(y);
    assert.ok(html.includes(`data-kv-card="${y.id}"`), `${y.id} 弹窗卡片应渲染外链卡`);
    assert.ok(html.includes(`data-kv-link="${KUKKIWON_VIDEOS[y.id].videoId}"`), `${y.id} 外链`);
  }
});
