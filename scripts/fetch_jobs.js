const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TRACKER_PATH = path.join(ROOT, 'data', 'tracker.csv');
const TODAY = new Date().toISOString().slice(0, 10);
const OUT_DIR = path.join(ROOT, 'jds', TODAY);

const GREENHOUSE_BOARDS = [
  'mercari', 'stripe', 'cloudflare', 'databricks', 'twilio',
  'datadog', 'elastic', 'mongodb', 'gitlab', 'figma',
  'notion', 'vercel', 'anthropic', 'openai', 'scaleai',
  'hubspot', 'airtable', 'coinbase', 'canonical', 'adyen'
];
const LEVER_BOARDS = ['grab', 'gojek', 'spotify', 'palantir', 'zoox'];
const ASHBY_BOARDS = ['openai', 'notion', 'linear', 'cursor', 'cohere', 'perplexity'];

const JAPAN_LOC = /(japan|tokyo|osaka|fukuoka|kyoto|yokohama|remote.*japan)/i;
const INCLUDE_ROLE = /(software|engineer|developer|full[- ]?stack|front[- ]?end|back[- ]?end|web|ai|ml|machine learning|data|bilingual|intern|new grad|graduate|junior|entry)/i;
const EXCLUDE_TITLE = /(senior|sr\.|staff|principal|lead|manager|director|head of|vp |architect|designer|recruiter|sales|marketing|account executive|legal|finance|support engineer|solutions architect|customer success|forward deployed)/i;

function loadSeenUrls() {
  if (!fs.existsSync(TRACKER_PATH)) return new Set();
  const lines = fs.readFileSync(TRACKER_PATH, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).slice(1);
  const urls = new Set();
  for (const line of lines) {
    if (!line.trim()) continue;
    const cols = line.split(',');
    if (cols[4]) urls.add(cols[4].trim());
  }
  return urls;
}

function slugify(str) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
}

function stripHtml(html) {
  return (html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}

function detectLanguage(text) {
  const jaChars = (text.match(/[\u3040-\u30ff\u4e00-\u9faf]/g) || []).length;
  return jaChars > 40 ? 'JA' : 'EN';
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'japan-job-bot/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchGreenhouse(board, seen) {
  const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`);
  const matches = [];
  for (const job of data.jobs || []) {
    const loc = job.location?.name || '';
    const title = job.title || '';
    const jobUrl = job.absolute_url || '';
    if (!JAPAN_LOC.test(loc) || EXCLUDE_TITLE.test(title) || !INCLUDE_ROLE.test(title) || seen.has(jobUrl)) continue;
    const desc = stripHtml(job.content).slice(0, 8000);
    matches.push({
      date: TODAY, source: `greenhouse:${board}`, company: board, title,
      location: loc, language: detectLanguage(`${title} ${desc}`),
      url: jobUrl, meta: `${loc} | ${board}`, description: desc
    });
  }
  return matches;
}

async function fetchLever(board, seen) {
  const data = await fetchJson(`https://api.lever.co/v0/postings/${board}?mode=json`);
  const matches = [];
  for (const job of Array.isArray(data) ? data : []) {
    const loc = job.categories?.location || '';
    const title = job.text || '';
    const jobUrl = job.hostedUrl || '';
    if (!JAPAN_LOC.test(loc) || EXCLUDE_TITLE.test(title) || !INCLUDE_ROLE.test(title) || seen.has(jobUrl)) continue;
    const desc = stripHtml(job.descriptionPlain || job.description).slice(0, 8000);
    matches.push({
      date: TODAY, source: `lever:${board}`, company: board, title,
      location: loc, language: detectLanguage(`${title} ${desc}`),
      url: jobUrl, meta: `${loc} | ${board}`, description: desc
    });
  }
  return matches;
}

async function fetchAshby(board, seen) {
  const data = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${board}`);
  const matches = [];
  for (const job of data.jobs || []) {
    const loc = job.location || '';
    const title = job.title || '';
    const jobUrl = job.jobUrl || '';
    if (!JAPAN_LOC.test(loc) || EXCLUDE_TITLE.test(title) || !INCLUDE_ROLE.test(title) || seen.has(jobUrl)) continue;
    const desc = stripHtml(job.descriptionPlain || job.descriptionHtml || '').slice(0, 8000);
    matches.push({
      date: TODAY, source: `ashby:${board}`, company: board, title,
      location: loc, language: detectLanguage(`${title} ${desc}`),
      url: jobUrl, meta: `${loc} | ${board}`, description: desc
    });
  }
  return matches;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const seen = loadSeenUrls();
  let total = 0;

  const groups = [
    ['greenhouse', GREENHOUSE_BOARDS, fetchGreenhouse],
    ['lever', LEVER_BOARDS, fetchLever],
    ['ashby', ASHBY_BOARDS, fetchAshby]
  ];

  for (const [label, boards, fn] of groups) {
    for (const board of boards) {
      try {
        const jobs = await fn(board, seen);
        if (jobs.length > 0) {
          console.log(`[${label}:${board}] ${jobs.length} matches`);
          for (const job of jobs) {
            fs.writeFileSync(path.join(OUT_DIR, `${slugify(job.company)}__${slugify(job.title)}.json`), JSON.stringify(job, null, 2), 'utf8');
            total++;
          }
        }
      } catch (e) { /* skip unavailable boards silently */ }
    }
  }

  console.log(`\nDone. Saved ${total} fresh Japan IT JDs to ${OUT_DIR}`);
}

main().catch(err => { console.error(err); process.exit(1); });
