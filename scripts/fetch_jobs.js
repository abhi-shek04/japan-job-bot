const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TODAY = new Date().toISOString().slice(0, 10);
const OUT_DIR = path.join(ROOT, 'jds', TODAY);

const GREENHOUSE_BOARDS = [
  'mercari', 'stripe', 'cloudflare', 'databricks', 'twilio',
  'datadog', 'elastic', 'mongodb', 'gitlab', 'figma',
  'notion', 'vercel', 'anthropic', 'scaleai', 'hubspot',
  'airtable', 'coinbase', 'canonical', 'adyen', 'okta',
  'zendesk', 'twilio', 'asana', 'intercom', 'sentry'
];
const LEVER_BOARDS = ['grab', 'gojek', 'spotify', 'palantir', 'zoox', 'paypay'];
const ASHBY_BOARDS = ['openai', 'notion', 'linear', 'cursor', 'cohere', 'perplexity', 'vanta', 'ramp'];

const JAPAN_LOC = /(japan|tokyo|osaka|fukuoka|kyoto|yokohama|apac)/i;
const JAPANESE_LANG = /(japanese|bilingual.*jp|jp.*bilingual|jlpt|nat[- ]?test|日本語)/i;
const INCLUDE_ROLE = /(software|engineer|developer|full[- ]?stack|front[- ]?end|back[- ]?end|web|ai|ml|machine learning|data|bilingual|intern|new grad|graduate|junior|entry|japanese|analyst|associate|support|qa|test|cloud|devops)/i;
const EXCLUDE_TITLE = /(senior|sr\.|staff|principal|lead|manager|director|head of|vp |architect|recruiter|legal|account executive|enterprise sales)/i;

function slugify(str) {
  return (str || 'job').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
}

function stripHtml(html) {
  return (html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}

function detectLanguage(text) {
  return ((text.match(/[\u3040-\u30ff\u4e00-\u9faf]/g) || []).length > 40) ? 'JA' : 'EN';
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'japan-job-bot/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function matchesScope(loc, title, desc) {
  if (EXCLUDE_TITLE.test(title) || !INCLUDE_ROLE.test(title)) return false;
  return JAPAN_LOC.test(loc) || JAPANESE_LANG.test(`${title} ${desc}`);
}

function saveJob(seen, results, job) {
  if (!job.url || seen.has(job.url)) return;
  seen.add(job.url);
  results.push(job);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const seen = new Set();
  const results = [];

  // 1. Arbeitnow public API
  try {
    const data = await fetchJson('https://www.arbeitnow.com/api/job-board-api');
    for (const j of data.data || []) {
      const loc = j.location || '';
      const title = j.title || '';
      const desc = stripHtml(j.description).slice(0, 6000);
      if (!matchesScope(loc, title, desc)) continue;
      saveJob(seen, results, { date: TODAY, source: 'arbeitnow', company: j.company_name || 'Unknown', title, location: loc, language: detectLanguage(`${title} ${desc}`), url: j.url, meta: `${loc} | Arbeitnow`, description: desc });
    }
  } catch (e) {}

  // 2. Remotive public API (search Japanese & Japan)
  for (const q of ['japanese', 'japan']) {
    try {
      const data = await fetchJson(`https://remotive.com/api/remote-jobs?search=${q}`);
      for (const j of data.jobs || []) {
        const loc = j.candidate_required_location || 'Remote';
        const title = j.title || '';
        const desc = stripHtml(j.description).slice(0, 6000);
        if (EXCLUDE_TITLE.test(title)) continue;
        saveJob(seen, results, { date: TODAY, source: 'remotive', company: j.company_name || 'Unknown', title, location: loc, language: detectLanguage(`${title} ${desc}`), url: j.url, meta: `${loc} | Remotive`, description: desc });
      }
    } catch (e) {}
  }

  // 3. Jobicy public API (APAC & Japan)
  for (const tag of ['japanese', 'japan', 'apac']) {
    try {
      const data = await fetchJson(`https://jobicy.com/api/v2/remote-jobs?count=50&tag=${tag}`);
      for (const j of data.jobs || []) {
        const loc = j.jobGeo || 'Remote';
        const title = j.jobTitle || '';
        const desc = stripHtml(j.jobDescription || j.jobExcerpt).slice(0, 6000);
        if (!matchesScope(loc, title, desc)) continue;
        saveJob(seen, results, { date: TODAY, source: 'jobicy', company: j.companyName || 'Unknown', title, location: loc, language: detectLanguage(`${title} ${desc}`), url: j.url, meta: `${loc} | Jobicy`, description: desc });
      }
    } catch (e) {}
  }

  // 4. Greenhouse boards
  for (const board of GREENHOUSE_BOARDS) {
    try {
      const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`);
      for (const j of data.jobs || []) {
        const loc = j.location?.name || '';
        const title = j.title || '';
        const desc = stripHtml(j.content).slice(0, 6000);
        if (!matchesScope(loc, title, desc)) continue;
        saveJob(seen, results, { date: TODAY, source: `greenhouse:${board}`, company: board, title, location: loc, language: detectLanguage(`${title} ${desc}`), url: j.absolute_url, meta: `${loc} | ${board}`, description: desc });
      }
    } catch (e) {}
  }

  // 5. Lever boards
  for (const board of LEVER_BOARDS) {
    try {
      const data = await fetchJson(`https://api.lever.co/v0/postings/${board}?mode=json`);
      for (const j of Array.isArray(data) ? data : []) {
        const loc = j.categories?.location || '';
        const title = j.text || '';
        const desc = stripHtml(j.descriptionPlain || j.description).slice(0, 6000);
        if (!matchesScope(loc, title, desc)) continue;
        saveJob(seen, results, { date: TODAY, source: `lever:${board}`, company: board, title, location: loc, language: detectLanguage(`${title} ${desc}`), url: j.hostedUrl, meta: `${loc} | ${board}`, description: desc });
      }
    } catch (e) {}
  }

  // 6. Ashby boards
  for (const board of ASHBY_BOARDS) {
    try {
      const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${board}`);
      for (const j of data.jobs || []) {
        const loc = j.location || '';
        const title = j.title || '';
        const desc = stripHtml(j.descriptionPlain || j.descriptionHtml || '').slice(0, 6000);
        if (!matchesScope(loc, title, desc)) continue;
        saveJob(seen, results, { date: TODAY, source: `ashby:${board}`, company: board, title, location: loc, language: detectLanguage(`${title} ${desc}`), url: j.jobUrl, meta: `${loc} | ${board}`, description: desc });
      }
    } catch (e) {}
  }

  for (const job of results) {
    fs.writeFileSync(path.join(OUT_DIR, `${slugify(job.company)}__${slugify(job.title)}.json`), JSON.stringify(job, null, 2), 'utf8');
  }

  console.log(`Saved ${results.length} real, direct job postings to ${OUT_DIR}`);
}

main().catch(err => { console.error(err); process.exit(1); });