const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PROFILE_PATH = path.join(ROOT, 'data', 'profile.json');
const PROFILE = fs.existsSync(PROFILE_PATH) ? JSON.parse(fs.readFileSync(PROFILE_PATH, 'utf8').replace(/^\uFEFF/, '')) : { daily_limit: 10 };
const TODAY = new Date().toISOString().slice(0, 10);
const JD_DIR = path.join(ROOT, 'jds', TODAY);

const DISQUALIFY_LANG = /(jlpt\s*n[12]|native\s*japanese|fluent\s*japanese|fluent\s*in\s*japanese|business([- ]level)?\s*japanese|kanji\s*proficiency|ÃƒÆ’Ã‚Â£Ãƒâ€ Ã¢â‚¬â„¢ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã‚Â£ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¸ÃƒÆ’Ã‚Â£Ãƒâ€ Ã¢â‚¬â„¢Ãƒâ€šÃ‚ÂÃƒÆ’Ã‚Â£ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¹ÃƒÆ’Ã‚Â£Ãƒâ€ Ã¢â‚¬â„¢Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â£Ãƒâ€ Ã¢â‚¬â„¢ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã‚Â£Ãƒâ€ Ã¢â‚¬â„¢Ãƒâ€šÃ‚Â«|ÃƒÆ’Ã‚Â£Ãƒâ€ Ã¢â‚¬â„¢Ãƒâ€šÃ‚ÂÃƒÆ’Ã‚Â£ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¤ÃƒÆ’Ã‚Â£Ãƒâ€ Ã¢â‚¬â„¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â£ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â£ÃƒÆ’Ã‚Â£Ãƒâ€ Ã¢â‚¬â„¢ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“)/i;
const DISQUALIFY_EXP = /([3-9]\+\s*years|10\+\s*years|minimum\s*[3-9]\s*years|at\s*least\s*[3-9]\s*years)/i;

const SIGNALS = [
  { regex: /(new grad|fresher|entry[- ]level|junior|intern|0-2 years|0ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œ2 years|graduate|2026|2027)/i, pts: 4, label: 'fresher/new-grad' },
  { regex: /(no japanese required|english[- ]speaking|english only|working proficiency in english)/i, pts: 3, label: 'english-ok' },
  { regex: /(n3|n4|conversational japanese|basic japanese|bilingual)/i, pts: 3, label: 'n3/n4/bilingual' },
  { regex: /(apply from abroad|visa sponsorship|relocation support)/i, pts: 3, label: 'visa-friendly' },
  { regex: /(ai|ml|machine learning|llm|nlp|computer vision|deep learning|data science)/i, pts: 2, label: 'ai/ml' },
  { regex: /(full[- ]?stack|react|node\.?js|next\.?js|typescript|javascript|python|web)/i, pts: 2, label: 'web/fullstack' },
  { regex: /(software engineer|backend|frontend|api|docker|kubernetes|aws|gcp|git)/i, pts: 1, label: 'swe-core' }
];

function scoreJob(job) {
  const text = `${job.title} ${job.meta} ${job.description}`;
  if (DISQUALIFY_LANG.test(text)) return { score: -1, reasons: ['requires N1/native/business/Kanji Japanese'] };
  if (DISQUALIFY_EXP.test(text)) return { score: -1, reasons: ['requires 3+ years experience'] };

  let score = 0;
  const reasons = [];
  for (const s of SIGNALS) {
    if (s.regex.test(text)) {
      score += s.pts;
      reasons.push(s.label);
    }
  }
  return { score, reasons };
}

function main() {
  if (!fs.existsSync(JD_DIR)) {
    console.error(`No JDs found at ${JD_DIR}. Run fetch_jobs.js first.`);
    process.exit(1);
  }

  const files = fs.readdirSync(JD_DIR).filter(f => f.endsWith('.json') && f !== 'shortlist.json');
  const ranked = [];

  for (const file of files) {
    const job = JSON.parse(fs.readFileSync(path.join(JD_DIR, file), 'utf8').replace(/^\uFEFF/, ''));
    const { score, reasons } = scoreJob(job);
    if (score >= 0) {
      const emails = Array.from(new Set((job.description || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [])).filter(e => !/(example\.com|sentry\.|noreply|no-reply)/i.test(e)).slice(0, 2);
      ranked.push({ file, company: job.company, title: job.title, language: job.language || 'EN', url: job.url, emails, score, reasons });
    } else {
      console.log(`  DROP: ${job.company} ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ${job.title} (${reasons.join(', ')})`);
    }
  }

  ranked.sort((a, b) => b.score - a.score);
  const top = ranked;

  const outPath = path.join(JD_DIR, 'shortlist.json');
  fs.writeFileSync(outPath, JSON.stringify(top, null, 2), 'utf8');

  console.log(`\n=== TOP ${top.length} SHORTLIST (${TODAY}) ===`);
  top.forEach((j, idx) => {
    console.log(`${idx + 1}. [Score ${j.score} | ${j.language}] ${j.company} ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ${j.title}`);
    console.log(`   Tags: ${j.reasons.join(', ')}`);
    console.log(`   URL:  ${j.url}`);
  });
  console.log(`\nSaved to ${outPath}`);
}

main();
