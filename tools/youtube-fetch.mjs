#!/usr/bin/env node
// Finds tutorial videos on YouTube through the OFFICIAL YouTube Data API v3 (no scraping).
//
//   YOUTUBE_API_KEY=xxxx node tools/youtube-fetch.mjs
//   YOUTUBE_API_KEY=xxxx node tools/youtube-fetch.mjs --per-topic 3 --only esp32-blink-arduino-ide
//
// Input : catalog/tutorial-topics.json   (one "query" per topic)
// Output: catalog/tutorials.generated.json  (candidates per topic + "chosen" index -> open it and change
//         "chosen" if the first video is not the one you want, then run tools/import-catalog.mjs)
//
// Quota: search.list costs 100 units, videos.list costs 1 unit; the default daily quota is 10,000 units
// (check yours in Google Cloud Console > APIs & Services > YouTube Data API v3 > Quotas).
// 17 topics = about 1,720 units. Topics already in the output file are skipped (use --force to redo).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOPICS = path.join(ROOT, 'catalog', 'tutorial-topics.json');
const OUT = path.join(ROOT, 'catalog', 'tutorials.generated.json');
const API = process.env.YOUTUBE_API_BASE || 'https://www.googleapis.com/youtube/v3'; // override only for tests

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

const key = process.env.YOUTUBE_API_KEY;
if (!key) {
  console.error('Set YOUTUBE_API_KEY first (Google Cloud Console > Credentials > API key).');
  process.exit(1);
}
const perTopic = Math.max(1, Math.min(5, Number(opt('per-topic', 3))));
const minSec = Number(opt('min-minutes', 2)) * 60;
const maxSec = Number(opt('max-minutes', 45)) * 60;
const only = opt('only', '') ? opt('only').split(',').map((s) => s.trim()) : null;
const lang = opt('lang', 'vi');
let units = 0;

class QuotaError extends Error {}

async function call(endpoint, params, cost) {
  const url = new URL(`${API}/${endpoint}`);
  for (const [k, v] of Object.entries({ ...params, key })) url.searchParams.set(k, v);
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = body?.error?.errors?.[0]?.reason || '';
    if (res.status === 403 && /quota/i.test(reason)) throw new QuotaError('YouTube daily quota used up');
    throw new Error(`YouTube ${endpoint} failed (HTTP ${res.status})`);
  }
  units += cost;
  return body;
}

// ISO 8601 duration "PT1H2M3S" -> seconds
function seconds(iso) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '');
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0;
}

async function findCandidates(query) {
  const found = await call('search', {
    part: 'snippet', type: 'video', q: query, maxResults: 10, order: 'relevance',
    videoEmbeddable: 'true', videoSyndicated: 'true', safeSearch: 'strict',
    relevanceLanguage: lang, regionCode: 'VN',
  }, 100);
  const ids = (found.items || []).map((i) => i.id?.videoId).filter(Boolean);
  if (!ids.length) return [];
  const details = await call('videos', { part: 'contentDetails,statistics,status,snippet', id: ids.join(',') }, 1);

  return (details.items || [])
    .filter((v) => v.status?.embeddable && v.status?.privacyStatus === 'public')
    .map((v) => {
      const sec = seconds(v.contentDetails?.duration);
      const views = Number(v.statistics?.viewCount || 0);
      const likes = Number(v.statistics?.likeCount || 0);
      return {
        videoId: v.id,
        url: `https://www.youtube.com/watch?v=${v.id}`,
        title: v.snippet?.title || '',
        channel: v.snippet?.channelTitle || '',
        publishedAt: v.snippet?.publishedAt || '',
        durationSec: sec,
        views,
        thumbnail: v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.medium?.url || v.snippet?.thumbnails?.default?.url || null,
        // simple ranking: popular, liked, and not too short / too long
        score: Math.log10(views + 1) + (views ? (likes / views) * 20 : 0) + (sec >= minSec && sec <= maxSec ? 2 : -3),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, perTopic)
    .map(({ score, ...rest }) => rest);
}

const topics = JSON.parse(await fs.readFile(TOPICS, 'utf8'));
let results = [];
try { results = JSON.parse(await fs.readFile(OUT, 'utf8')); } catch { /* first run */ }
const done = new Map(results.map((r) => [r.slug, r]));

const save = () => fs.writeFile(OUT, JSON.stringify([...done.values()], null, 2), 'utf8');

try {
  for (const topic of topics) {
    if (only && !only.includes(topic.slug)) continue;
    if (done.has(topic.slug) && !flag('force')) {
      console.log(`skip     ${topic.slug} (already fetched)`);
      continue;
    }
    const candidates = await findCandidates(topic.query);
    done.set(topic.slug, { slug: topic.slug, query: topic.query, chosen: candidates.length ? 0 : null, candidates });
    console.log(`${candidates.length ? 'ok      ' : 'NO VIDEO'} ${topic.slug} (${candidates.length} candidates)`);
    await save();
  }
} catch (err) {
  await save();
  console.error(err instanceof QuotaError ? `\nStopped: ${err.message}. Progress saved; run again tomorrow.` : `\nStopped: ${err.message}`);
  process.exitCode = 1;
}
await save();
console.log(`\nWrote ${OUT}\nQuota used this run: about ${units} units.\nOpen the file, check each "chosen" video, then run tools/import-catalog.mjs`);
