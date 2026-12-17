const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const nodemailer = require('nodemailer');

const ROOT = path.join(__dirname, '..');
const TODAY = new Date().toISOString().slice(0, 10);

function loadEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

const PORTAL_GROUPS = [
  {
    title: 'Japan MNCs & Enterprises (Fujitsu, Rakuten, Accenture, Panasonic, Hitachi)',
    links: [
      ['Fujitsu Japan Careers', 'https://global.fujitsu/en-global/careers'],
      ['Rakuten Careers (Japan)', 'https://corp.rakuten.co.jp/careers/'],
      ['Accenture Japan Careers', 'https://www.accenture.com/jp-en/careers'],
      ['Panasonic Careers', 'https://careers.na.panasonic.com/'],
      ['Hitachi Careers (Japan)', 'https://careers.hitachi.com/search/jobs?q=Japan'],
      ['Sony Careers (Japan)', 'https://www.sony.com/en/SonyInfo/Careers/japan/'],
      ['NTT Data Japan', 'https://www.nttdata.com/global/en/careers']
    ]
  },
  {
    title: 'Japan Startups & English-Friendly Tech',
    links: [
      ['Japan Dev — Junior Jobs', 'https://japan-dev.com/junior-jobs-in-japan'],
      ['TokyoDev — No Japanese Required', 'https://www.tokyodev.com/jobs/no-japanese-required'],
      ['TokyoDev — Apply from Abroad', 'https://www.tokyodev.com/jobs/apply-from-abroad'],
      ['GaijinPot Jobs — IT / Engineer', 'https://jobs.gaijinpot.com/index/index/lang/en?category=1'],
      ['Daijob — Bilingual IT', 'https://www.daijob.com/en/jobs/search_result?job_types%5B%5D=100']
    ]
  },
  {
    title: 'India — Japanese Language IT Jobs (MNCs & Startups)',
    links: [
      ['LinkedIn — Japanese Language IT India (Last 24h)', 'https://www.linkedin.com/jobs/search/?keywords=japanese%20language%20engineer&location=India&f_TPR=r86400'],
      ['Naukri — Japanese Language Jobs India', 'https://www.naukri.com/japanese-language-jobs'],
      ['Rakuten India Careers', 'https://corp.rakuten.co.in/careers/'],
      ['Fujitsu India Careers', 'https://global.fujitsu/en-in/careers'],
      ['Hitachi India Careers', 'https://careers.hitachi.com/search/jobs?q=India+Japanese'],
      ['Accenture India — Japanese Roles', 'https://www.accenture.com/in-en/careers/jobsearch?jk=japanese']
    ]
  }
];

async function main() {
  loadEnv();
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASS;
  const to = process.env.NOTIFY_TO || user;
  if (!user || !pass) throw new Error('Missing GMAIL_USER or GMAIL_APP_PASS in .env');

  execFileSync('node', [path.join(ROOT, 'scripts', 'fetch_jobs.js')], { stdio: 'inherit' });
  execFileSync('node', [path.join(ROOT, 'scripts', 'filter_score.js')], { stdio: 'inherit' });

  const shortlistPath = path.join(ROOT, 'jds', TODAY, 'shortlist.json');
  const items = fs.existsSync(shortlistPath)
    ? JSON.parse(fs.readFileSync(shortlistPath, 'utf8').replace(/^\uFEFF/, ''))
    : [];

  const rows = items.length
    ? items.map((j, i) => `
        <tr style="border-bottom:1px solid #e2e8f0;">
          <td style="padding:8px;">${i + 1}</td>
          <td style="padding:8px;"><b>${j.company}</b><br>${j.title}</td>
          <td style="padding:8px;">${j.score} | ${j.language}</td>
          <td style="padding:8px;"><a href="${j.url}" style="color:#2563eb;">Apply</a></td>
        </tr>`).join('')
    : '<tr><td colspan="4" style="padding:10px;color:#64748b;">No new auto-fetched roles today — check the 1-click MNC & India portals below.</td></tr>';

  const portalHtml = PORTAL_GROUPS.map(g => `
    <h3 style="margin:16px 0 6px;font-size:14px;color:#0f172a;">${g.title}</h3>
    <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.7;">
      ${g.links.map(([name, url]) => `<li><a href="${url}" style="color:#2563eb;text-decoration:none;">${name}</a></li>`).join('')}
    </ul>
  `).join('');

  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:650px;color:#111827;">
      <h2 style="margin:0 0 6px;color:#0f172a;">Daily Japan & Japanese-Language Jobs (${TODAY})</h2>
      <p style="margin:0 0 12px;color:#475569;font-size:13px;">${items.length} auto-fetched role(s) passed the junior + N3/N4/English filter.</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:10px;">
        <thead>
          <tr style="background:#f1f5f9;text-align:left;">
            <th style="padding:8px;">#</th><th style="padding:8px;">Company / Role</th><th style="padding:8px;">Score</th><th style="padding:8px;">Link</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      ${portalHtml}
    </div>
  `;

  const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
  await transporter.sendMail({
    from: `Japan Job Bot <${user}>`,
    to,
    subject: `Daily Jobs (${TODAY}) — ${items.length} Auto-Fetched + MNC & India Links`,
    html
  });

  console.log(`Daily digest sent to ${to} (${items.length} auto-fetched + portal links).`);
}

main().catch(err => { console.error(err.message); process.exit(1); });