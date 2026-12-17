const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const TODAY = new Date().toISOString().slice(0, 10);
const OUT_ROOT = path.join(ROOT, 'output', TODAY);
const CSS = path.join(ROOT, 'templates', 'resume_ats.css');

if (!fs.existsSync(OUT_ROOT)) {
  console.log(`No output folder for ${TODAY} yet.`);
  process.exit(0);
}

for (const folder of fs.readdirSync(OUT_ROOT)) {
  const dir = path.join(OUT_ROOT, folder);
  if (!fs.statSync(dir).isDirectory()) continue;

  const mdPath = path.join(dir, 'resume.md');
  const reportPath = path.join(dir, 'match_report.md');
  if (!fs.existsSync(mdPath)) continue;

  // 1. Export locked 1-page A4 PDF
  console.log(`Converting ${folder}/resume.md -> PDF...`);
  execFileSync('npx', ['--yes', 'md-to-pdf', mdPath, '--stylesheet', CSS], { stdio: 'inherit', shell: true });

  // 2. Parse decision, score, language, URL from match_report.md
  const report = fs.existsSync(reportPath) ? fs.readFileSync(reportPath, 'utf8') : '';
  const isApply = /Decision:\s*APPLY/i.test(report);
  const scoreMatch = report.match(/Fit Score:\s*(\d+)/i);
  const langMatch = report.match(/Language Detected:\s*(EN|JA)/i);
  const urlMatch = report.match(/https?:\/\/\S+/);

  const decision = isApply ? 'APPLY' : 'SKIP';
  if (true) {
    const score = scoreMatch ? scoreMatch[1] : '?';
    const lang = langMatch ? langMatch[1] : 'EN';
    const url = urlMatch ? urlMatch[0] : '';
    const [company, ...rest] = folder.split('-');
    const role = rest.join(' ') || folder;
    execFileSync('node', [
      path.join(ROOT, 'scripts', 'notify_email.js'),
      company, role, url, score, decision, path.join('output', TODAY, folder), lang
    ], { stdio: 'inherit' });
  } else {
    console.log(`  Skipped email for ${folder} (not marked APPLY).`);
  }
}
console.log('Done.');
