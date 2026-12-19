// Iteration D: deployment metadata, security headers, CI and honest README.
// These tests only read repository files — no network, no browser, no dist/.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const exists = (p) => fs.existsSync(new URL(p, ROOT));

test('index.html：OG/Twitter 元数据齐全、绝对 URL 指向线上生产域名；无外链字体/脚本', () => {
  const html = read('index.html');
  const PROD = 'https://tkd-mcode-dsv41flash1214-m4max.vercel.app';
  assert.ok(html.includes('<html lang="zh-CN">'));
  assert.ok(html.includes('name="viewport"'));
  assert.ok(html.includes('name="description"'));
  for (const prop of ['og:type', 'og:site_name', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt']) {
    assert.ok(html.includes(`property="${prop}"`), `缺少 ${prop}`);
  }
  assert.ok(html.includes(`property="og:url" content="${PROD}/"`), 'og:url 应为线上绝对 URL');
  assert.ok(html.includes(`property="og:image" content="${PROD}/og-image.png"`), 'og:image 应为线上绝对 URL');
  assert.ok(html.includes('property="og:image:width" content="1200"'));
  assert.ok(html.includes('property="og:image:height" content="630"'));
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
  for (const name of ['twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt']) {
    assert.ok(html.includes(`name="${name}"`), `缺少 ${name}`);
  }
  assert.ok(html.includes(`name="twitter:image" content="${PROD}/og-image.png"`), 'twitter:image 应为线上绝对 URL');
  assert.ok(!html.includes('content="./og-image.png"'), 'og:image / twitter:image 不得残留相对路径');
  assert.ok(!html.includes('example.com'), 'index.html 不得残留占位域名');
  // no external scripts / stylesheets / fonts in the entry HTML
  assert.ok(!/<(?:script|link|img)[^>]+(?:src|href)="https?:\/\//i.test(html), '入口 HTML 不得引用外部脚本/样式/图片');
  assert.ok(!/fonts\.googleapis|fonts\.gstatic|@import/i.test(html), '不得引入外部字体或 @import');
  assert.ok(html.includes('<script type="module" src="/src/main.js"></script>'));
  assert.ok(/<a class="brand" href="#\/home" data-sfx="ui">/.test(html), '品牌链接直接以可见文字作为可访问名称（不用 aria-label 覆盖）');
});

test('public/og-image.png：存在、PNG 签名、1200×630、体积 ≤ 300 KB', () => {
  const buf = fs.readFileSync(new URL('public/og-image.png', ROOT));
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'PNG 签名');
  assert.equal(buf.readUInt32BE(16), 1200, '宽度');
  assert.equal(buf.readUInt32BE(20), 630, '高度');
  assert.ok(buf.length <= 300 * 1024, `og-image 体积 ${buf.length} 应 ≤ 300 KB`);
  assert.ok(buf.length > 10 * 1024, '不是空图');
});

test('public/sitemap.xml：单根 URL、指向线上生产域名、lastmod 为真实日期', () => {
  const xml = read('public/sitemap.xml');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locs.length, 1, 'hash 路由只有根地址一个可收录 URL');
  assert.equal(locs[0], 'https://tkd-mcode-dsv41flash1214-m4max.vercel.app/');
  assert.ok(!locs[0].includes('#'), '<loc> 不含 hash 片段');
  assert.match(locs[0], /^https:\/\/[^/]+\/$/, '<loc> 为绝对 URL');
  assert.ok(xml.includes('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.ok(!xml.includes('example.com'), 'sitemap 不得残留占位域名');
  assert.ok(xml.includes('<lastmod>2026-12-19</lastmod>'));
});

test('vercel.json：SPA rewrite 只匹配无扩展名路径；安全头 ≥3 且无通配 CORS；静态资源长缓存', () => {
  const cfg = JSON.parse(read('vercel.json'));
  assert.equal(cfg.outputDirectory, 'dist');
  assert.equal(cfg.buildCommand, 'npm run build');
  assert.ok(Array.isArray(cfg.rewrites));
  const src = cfg.rewrites[0].source;
  assert.equal(src, '/((?!.*\\.).*)');
  assert.equal(cfg.rewrites[0].destination, '/index.html');
  // simulate Vercel's source regex: extensionless paths fall back, static files are not swallowed
  const re = new RegExp(`^${src}$`);
  for (const p of ['/', '/unknown/route', '/some/deep/path']) assert.ok(re.test(p), `${p} 应回退 index.html`);
  for (const p of ['/robots.txt', '/llms.txt', '/sitemap.xml', '/og-image.png', '/assets/index-abc.js', '/assets/index-abc.css']) {
    assert.ok(!re.test(p), `${p} 是静态文件，不得被 rewrite 吞掉`);
  }

  const allHeaders = cfg.headers.flatMap((h) => h.headers.map((x) => ({ source: h.source, key: x.key.toLowerCase(), value: x.value })));
  const keys = new Set(allHeaders.map((h) => h.key));
  for (const k of ['x-content-type-options', 'referrer-policy', 'permissions-policy', 'x-frame-options', 'content-security-policy']) {
    assert.ok(keys.has(k), `缺少安全头 ${k}`);
  }
  assert.equal(allHeaders.find((h) => h.key === 'x-content-type-options').value, 'nosniff');
  assert.ok(allHeaders.find((h) => h.key === 'referrer-policy').value.length > 0);
  const csp = allHeaders.find((h) => h.key === 'content-security-policy').value;
  assert.ok(csp.includes("default-src 'self'"));
  assert.ok(csp.includes("script-src 'self'"));
  assert.ok(csp.includes("img-src 'self' data: https://i.ytimg.com"), 'CSP 图片源需放行懒加载缩略图域名');
  assert.ok(csp.includes("object-src 'none'"));
  assert.ok(!csp.includes("'unsafe-eval'"));
  assert.ok(!/https?:(?!\/\/)/.test(csp), 'CSP 不得使用裸协议通配（仅允许具体 https:// 来源）');
  assert.ok(!allHeaders.some((h) => h.key === 'access-control-allow-origin'), '不得设置 CORS 通配');
  const cache = allHeaders.find((h) => h.key === 'cache-control' && h.source === '/assets/(.*)');
  assert.ok(cache && cache.value.includes('immutable') && cache.value.includes('max-age=31536000'));
});

test('CI 工作流：checkout + setup-node + npm ci + npm test + build:check，并记录已在 GitHub Actions 实际运行', () => {
  const ci = read('.github/workflows/ci.yml');
  for (const s of ['actions/checkout@v4', 'actions/setup-node@v4', 'npm ci', 'npm test', 'npm run build:check']) {
    assert.ok(ci.includes(s), `CI 缺少 ${s}`);
  }
  assert.ok(ci.includes('已在 GitHub Actions 实际运行'), 'CI 应记录已在 GitHub Actions 实际运行');
  assert.ok(ci.includes('node-version: 24'));
});

test('README：含玩法/规则版本/资料出处/命令/结构/限制/部署清单/i18n 评估；许可证说明与 LICENSE 文件保持一致', () => {
  assert.ok(exists('README.md'), 'README.md 应存在');
  const md = read('README.md');
  for (const s of [
    'npm test', 'npm run build:check', 'npm run build', 'npm run preview',
    'WT 2026-06-01', 'WT Poomsae 2024-09-30',
    'research/wt_rules_2026-06', 'verification/kukkiwon-oembed-2026-12-17.json',
    '游戏内成就 · 非官方段位', '不嵌入播放器' /* 或部署说明 */,
    'YouTube', 'i.ytimg.com', '中国大陆',
    // 许可证文案不在这里无条件要求：它取决于是否存在 LICENSE（见下方 if/else）
    '未验证', '3D', '本地浏览器', 'i18n', '国际化',
    '部署清单', 'vercel.json', 'sitemap.xml', 'og-image.png', 'robots.txt', 'llms.txt',
    'GitHub Actions', 'FCP', 'Slow 4G', '未达',
  ]) {
    assert.ok(md.includes(s), `README 缺少关键内容：${s}`);
  }
  // Current state: no LICENSE file, README must say 许可证：待作者指定.
  // Future-proof: once the author picks a license and adds LICENSE, README
  // must no longer claim the license is still pending (so the test does not
  // turn red merely because a LICENSE file legitimately appeared).
  if (exists('LICENSE')) {
    assert.ok(!md.includes('许可证：待作者指定'), '已添加 LICENSE 时 README 不应仍写「许可证：待作者指定」');
  } else {
    assert.ok(md.includes('许可证：待作者指定'), '未添加 LICENSE 时 README 应写明「许可证：待作者指定」');
  }
});

test('构建配置红线：未调高 chunkSizeWarningLimit；three 仍分包；依赖仍仅 three + vite', () => {
  const vite = read('vite.config.js');
  const viteCode = vite.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/chunkSizeWarningLimit/.test(viteCode), '不得调高 chunkSizeWarningLimit（注释里的说明不算配置）');
  assert.ok(vite.includes('manualChunks'));
  for (const chunk of ["'three-core'", "'three'", "'postprocessing'", "'three-addons'"]) {
    assert.ok(vite.includes(chunk), `manualChunks 缺少 ${chunk}`);
  }
  const pkg = JSON.parse(read('package.json'));
  assert.deepEqual(Object.keys(pkg.dependencies), ['three']);
  assert.deepEqual(Object.keys(pkg.devDependencies), ['vite']);
  assert.equal(pkg.scripts.test, 'node --test');
  assert.equal(pkg.scripts['build:check'], 'vite build --outDir /tmp/taekwondo-build-check --emptyOutDir');
});

test('既有文件与静态入口未被破坏：robots（含 Sitemap）/llms 仍在且内容可读，research 的 WT 规则文本仍在', () => {
  const robots = read('public/robots.txt');
  assert.ok(robots.includes('User-agent: *') && robots.includes('Allow: /'));
  assert.ok(robots.includes('Sitemap: https://tkd-mcode-dsv41flash1214-m4max.vercel.app/sitemap.xml'), 'robots 应指向线上 sitemap');
  const llms = read('public/llms.txt');
  assert.ok(llms.includes('太极竞技场') && llms.includes('#/poomsae'));
  assert.ok(exists('research/wt_rules_2026-06.txt'));
  assert.ok(exists('verification/kukkiwon-oembed-2026-12-17.json'));
  assert.ok(exists('scripts/verify-kukkiwon-oembed.mjs'));
});
