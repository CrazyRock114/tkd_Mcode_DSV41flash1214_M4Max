#!/usr/bin/env node
// Verify every Kukkiwon video link with YouTube's public oEmbed endpoint.
//
//   node scripts/verify-kukkiwon-oembed.mjs            # check only (prints summary)
//   node scripts/verify-kukkiwon-oembed.mjs --write    # check + write raw archive JSON
//
// Pass criteria for each entry: HTTP 200, type "video",
// author_name === KUKKIWON_CHANNEL.name, author_url === KUKKIWON_CHANNEL.url,
// and title === the expected Korean form name stored in the data module.
// The raw responses are archived to verification/kukkiwon-oembed-<verifiedAt>.json.
// No browser, no cookies, no API key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  KUKKIWON_VIDEOS, KUKKIWON_CHANNEL, KUKKIWON_VERIFIED_AT, KUKKIWON_ARCHIVE,
} from '../src/data/kukkiwon-videos.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, KUKKIWON_ARCHIVE);
const ENDPOINT = 'https://www.youtube.com/oembed';
const TIMEOUT_MS = 20000;
const WRITE = process.argv.includes('--write');

async function checkOne(formId, entry, fetchImpl) {
  const oembedUrl = `${ENDPOINT}?url=${encodeURIComponent(entry.url)}&format=json`;
  const rec = {
    formId,
    videoId: entry.videoId,
    url: entry.url,
    expectedTitle: entry.title,
    requestedAt: new Date().toISOString(),
    httpStatus: null,
    ok: false,
    checks: { status200: false, typeVideo: false, channelUrl: false, channelName: false, titleMatch: false },
    response: null,
    error: null,
  };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let res;
    try {
      res = await fetchImpl(oembedUrl, {
        headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (taegeuk-arena oembed verifier)' },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    rec.httpStatus = res.status;
    rec.checks.status200 = res.status === 200;
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (err) { rec.error = `非 JSON 响应（${text.slice(0, 80)}）`; }
    if (json) {
      rec.response = {
        title: json.title,
        author_name: json.author_name,
        author_url: json.author_url,
        type: json.type,
        provider_name: json.provider_name,
        provider_url: json.provider_url,
        thumbnail_url: json.thumbnail_url,
        html: json.html,
      };
      rec.checks.typeVideo = json.type === 'video';
      rec.checks.channelUrl = json.author_url === KUKKIWON_CHANNEL.url;
      rec.checks.channelName = json.author_name === KUKKIWON_CHANNEL.name;
      rec.checks.titleMatch = json.title === entry.title;
    }
  } catch (err) {
    rec.error = String(err && err.message ? err.message : err);
  }
  rec.ok = Object.values(rec.checks).every(Boolean);
  return rec;
}

async function main() {
  const fetchImpl = globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    console.error('需要 Node 18+（内置 fetch）');
    process.exit(2);
  }
  const entries = Object.entries(KUKKIWON_VIDEOS);
  const results = [];
  for (const [formId, entry] of entries) {
    const r = await checkOne(formId, entry, fetchImpl);
    results.push(r);
    const flag = r.ok ? 'PASS' : 'FAIL';
    const title = r.response ? r.response.title : '—';
    const author = r.response ? r.response.author_url : '—';
    console.log(`${flag} ${formId.padEnd(9)} ${r.videoId} http=${r.httpStatus ?? 'ERR'} "${title}" ${author}${r.error ? ` ERR=${r.error}` : ''}`);
  }
  const passed = results.filter((r) => r.ok).length;
  const total = results.length;
  console.log(`\nKukkiwon oEmbed verification: ${passed}/${total} passed`);
  const archive = {
    verifiedAt: KUKKIWON_VERIFIED_AT,
    checkedAt: new Date().toISOString(),
    endpoint: ENDPOINT,
    channel: KUKKIWON_CHANNEL,
    criteria: 'HTTP 200 + type video + author_url === channel.url + author_name === channel.name + title === expectedTitle',
    total,
    passed,
    failed: results.filter((r) => !r.ok).map((r) => r.formId),
    results,
  };
  if (WRITE) {
    fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
    fs.writeFileSync(OUT_FILE, JSON.stringify(archive, null, 2) + '\n');
    console.log(`archive written: ${path.relative(ROOT, OUT_FILE)}`);
  }
  if (passed !== total) process.exit(1);
}

main().catch((err) => { console.error(err); process.exit(1); });
