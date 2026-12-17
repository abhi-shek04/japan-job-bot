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

  if (items.length === 0) {
    console.log('0 direct matching jobs today â€” skipping email to keep your inbox clean.');
    return;
  }

  const rows = items.map((j, i) => `
    <tr style="border-bottom:1px solid #e2e8f0;">
      <td style="padding:8px;vertical-align:top;">${i + 1}</td>
      <td style="padding:8px;"><b>${j.company}</b><br><span style="color:#1e293b;">${j.title}</span>${(j.emails && j.emails.length) ? `<br><span style="font-size:11px;color:#059669;">HR/Contact: ${j.emails.join(', ')}</span>` : ''}</td>
      <td style="padding:8px;white-space:nowrap;">${j.score} | ${j.language}</td>
      <td style="padding:8px;white-space:nowrap;"><a href="${j.url}" style="background:#2563eb;color:#fff;padding:5px 10px;border-radius:4px;text-decoration:none;font-weight:600;font-size:12px;">Apply</a></td>
    </tr>`).join('');

  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:680px;color:#111827;">
      <h2 style="margin:0 0 6px;color:#0f172a;">Direct Job Applications (${TODAY})</h2>
      <p style="margin:0 0 12px;color:#475569;font-size:13px;">${items.length} direct Japan &amp; Japanese-language job posting(s) â€” zero generic career pages.</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <thead>
          <tr style="background:#f1f5f9;text-align:left;">
            <th style="padding:8px;">#</th><th style="padding:8px;">Company / Role</th><th style="padding:8px;">Score</th><th style="padding:8px;">Direct Link</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;

  const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
  await transporter.sendMail({
    from: `Japan Job Bot <${user}>`,
    to,
    subject: `Direct Jobs (${TODAY}) â€” ${items.length} Japan & Japanese-Language Role(s)`,
    html
  });

  console.log(`Sent ${items.length} direct job application links to ${to}.`);
}

main().catch(err => { console.error(err.message); process.exit(1); });