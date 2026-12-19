// Official Kukkiwon channel (@kukkiwonpr) reference videos for the 17 official
// poomsae (8 Taegeuk + 9 Yudanja). `basic` is this app's own beginner routine
// and is deliberately NOT in this table.
//
// Every entry was verified on 2026-12-17 by scripts/verify-kukkiwon-oembed.mjs:
//   oEmbed HTTP 200 · author_url === KUKKIWON_CHANNEL.url · title === form.ko
// Raw responses are archived in verification/kukkiwon-oembed-2026-12-17.json.
// The link is a full-form demonstration on the official channel — it is NOT a
// frame-by-frame reference for this app's own 3D animation.

export const KUKKIWON_CHANNEL = {
  name: 'KUKKIWON WORLD TAEKWONDO HEADQUARTERS',
  handle: '@kukkiwonpr',
  url: 'https://www.youtube.com/@kukkiwonpr',
};

export const KUKKIWON_VERIFIED_AT = '2026-12-17';
export const KUKKIWON_DISCLAIMER = '外链 Kukkiwon 官方整套示范，不代表本作标准';
export const KUKKIWON_ARCHIVE = 'verification/kukkiwon-oembed-2026-12-17.json';

const CH = KUKKIWON_CHANNEL.name;
const VA = KUKKIWON_VERIFIED_AT;
const watch = (id) => `https://www.youtube.com/watch?v=${id}`;

export const KUKKIWON_VIDEOS = {
  // ---- 太极一章 — 八章 (Taegeuk 1–8) ----
  t1: { videoId: 'lKgP1DnC-Zk', url: watch('lKgP1DnC-Zk'), title: '태극 1장', channel: CH, verifiedAt: VA },
  t2: { videoId: 'KLEeB1H5PeM', url: watch('KLEeB1H5PeM'), title: '태극 2장', channel: CH, verifiedAt: VA },
  t3: { videoId: 'ZUKAsSi-ziA', url: watch('ZUKAsSi-ziA'), title: '태극 3장', channel: CH, verifiedAt: VA },
  t4: { videoId: 'FbqjsUndH2M', url: watch('FbqjsUndH2M'), title: '태극 4장', channel: CH, verifiedAt: VA },
  t5: { videoId: '1c5tRnshbwA', url: watch('1c5tRnshbwA'), title: '태극 5장', channel: CH, verifiedAt: VA },
  t6: { videoId: 'YkW4UY5HsKI', url: watch('YkW4UY5HsKI'), title: '태극 6장', channel: CH, verifiedAt: VA },
  t7: { videoId: '7OrejwNss6o', url: watch('7OrejwNss6o'), title: '태극 7장', channel: CH, verifiedAt: VA },
  t8: { videoId: '1u8PtE8Swdo', url: watch('1u8PtE8Swdo'), title: '태극 8장', channel: CH, verifiedAt: VA },
  // ---- 黑带九套 (Yudanja 1–9) ----
  koryo: { videoId: 'gvw-q7olP2c', url: watch('gvw-q7olP2c'), title: '고려', channel: CH, verifiedAt: VA },
  keumgang: { videoId: 'H-a_vSmZArw', url: watch('H-a_vSmZArw'), title: '금강', channel: CH, verifiedAt: VA },
  taebaek: { videoId: 'STTxw-O4uGg', url: watch('STTxw-O4uGg'), title: '태백', channel: CH, verifiedAt: VA },
  pyongwon: { videoId: 'aerq2aQREZs', url: watch('aerq2aQREZs'), title: '평원', channel: CH, verifiedAt: VA },
  sipjin: { videoId: 'vxKbiOF0a3Y', url: watch('vxKbiOF0a3Y'), title: '십진', channel: CH, verifiedAt: VA },
  jitae: { videoId: '9Bcc1WcECFM', url: watch('9Bcc1WcECFM'), title: '지태', channel: CH, verifiedAt: VA },
  cheonkwon: { videoId: 'K98PU9SxnDY', url: watch('K98PU9SxnDY'), title: '천권', channel: CH, verifiedAt: VA },
  hansu: { videoId: 'ue19TXG4H5c', url: watch('ue19TXG4H5c'), title: '한수', channel: CH, verifiedAt: VA },
  ilyeo: { videoId: 'DzwD9OgdoRw', url: watch('DzwD9OgdoRw'), title: '일여', channel: CH, verifiedAt: VA },
};

export function kukkiwonVideo(formId) {
  return KUKKIWON_VIDEOS[formId] || null;
}

export const KUKKIWON_VIDEO_IDS = Object.keys(KUKKIWON_VIDEOS);
