// "国技院官方示范（外链）" knowledge-card block.
// Lazy by design: a thumbnail <img loading="lazy"> + a normal <a target="_blank"
// rel="noopener noreferrer"> link. No YouTube iframe is ever injected, so the
// page has 0 YouTube iframes and playback only happens on YouTube in a new tab.
import {
  kukkiwonVideo, KUKKIWON_CHANNEL, KUKKIWON_DISCLAIMER,
} from '../data/kukkiwon-videos.js';
import { esc } from './dom.js';

function safeThumb(videoId) {
  return /^[A-Za-z0-9_-]{11}$/.test(videoId) ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '';
}

export function kukkiwonVideoCardHTML(form) {
  const v = kukkiwonVideo(form.id);
  if (!v) {
    return `<div class="k-card k-video-note" data-kv-none="${esc(form.id)}">
      <h4>国技院官方示范（外链） <span class="ko">국기원 공식 영상</span></h4>
      <p class="k-note">本套「${esc(form.name)}」是本作的白带入门教学组合，<b>不是国技院官方品势</b>，因此没有也不硬配官方视频外链。</p>
    </div>`;
  }
  const thumb = safeThumb(v.videoId);
  const alt = `Kukkiwon 官方频道视频《${v.title}》缩略图`;
  return `<div class="k-card k-video" data-kv-card="${esc(form.id)}">
    <h4>国技院官方示范（外链） <span class="ko">국기원 공식 영상</span></h4>
    <a class="kv-thumb" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" data-kv-link="${esc(v.videoId)}" aria-label="在新窗口打开 Kukkiwon 官方频道视频《${esc(v.title)}》（YouTube 外链）">
      ${thumb ? `<img src="${thumb}" alt="${esc(alt)}" loading="lazy" decoding="async" width="480" height="360" referrerpolicy="no-referrer">` : ''}
      <span class="kv-play" aria-hidden="true">▶</span>
      <span class="kv-ext" aria-hidden="true">YouTube ↗</span>
    </a>
    <div class="kv-actions">
      <a class="btn btn-soft btn-sm" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" data-kv-link="${esc(v.videoId)}">在 YouTube 观看 <span class="arr">↗</span></a>
    </div>
    <dl class="kv-info">
      <div><dt>视频标题</dt><dd lang="ko">${esc(v.title)}</dd></div>
      <div><dt>来源频道</dt><dd>${esc(v.channel)}（${esc(KUKKIWON_CHANNEL.handle)}）</dd></div>
      <div><dt>核验日期</dt><dd>${esc(v.verifiedAt)} · oEmbed 校验通过</dd></div>
    </dl>
    <p class="k-note">${esc(KUKKIWON_DISCLAIMER)}。本作 3D 演示为依据公开资料交叉整理的教学近似（黑带品势为原位序列），并非官方影像；点击缩略图或按钮会在新窗口打开 YouTube，本页不嵌入播放器。需可访问 YouTube（缩略图来自 i.ytimg.com，视频在 YouTube 打开）；无法访问时不影响本页其他内容。</p>
  </div>`;
}
