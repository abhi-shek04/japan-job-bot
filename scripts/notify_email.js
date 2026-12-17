const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

const ROOT = path.join(__dirname, '..');

function loadEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

async function main() {
  loadEnv();
  const [company, role, url, fitScore, decision, outDir, lang = 'EN'] = process.argv.slice(2);
  if (!company || !outDir) {
    console.log('Usage: node scripts/notify_email.js "<company>" "<role>" "<url>" "<score>" "<decision>" "<output_folder>" [EN|JA]');
    process.exit(1);
  }

  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASS;
  const to = process.env.NOTIFY_TO || user;
  if (!user || !pass) {
    console.error('Missing GMAIL_USER or GMAIL_APP_PASS in .env');
    process.exit(1);
  }

  const pdfPath = path.join(ROOT, outDir, 'resume.pdf');
  const attachments = fs.existsSync(pdfPath)
    ? [{ filename: `${company.replace(/\s+/g, '_')}_${role.replace(/[^a-zA-Z0-9]+/g, '_')}.pdf`, path: pdfPath }]
    : [];

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass }
  });

  const badgeColor = decision === 'APPLY' ? '#16a34a' : '#dc2626';
  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;color:#111827;line-height:1.5;">
      <h2 style="margin:0 0 8px;color:#0f172a;">Japan Job Bot Update</h2>
      <p style="margin:0 0 12px;">
        <span style="background:${badgeColor};color:#fff;padding:3px 8px;border-radius:4px;font-weight:600;font-size:12px;">${decision}</span>
        <span style="margin-left:8px;font-weight:600;">Fit Score: ${fitScore}/10</span>
        <span style="margin-left:8px;color:#64748b;">Language: ${lang}</span>
      </p>
      <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
        <tr><td style="padding:4px 0;color:#64748b;width:90px;">Company</td><td style="padding:4px 0;font-weight:600;">${company}</td></tr>
        <tr><td style="padding:4px 0;color:#64748b;">Role</td><td style="padding:4px 0;font-weight:600;">${role}</td></tr>
        <tr><td style="padding:4px 0;color:#64748b;">Job Link</td><td style="padding:4px 0;"><a href="${url}" style="color:#2563eb;">Open Application</a></td></tr>
      </table>
      <p style="margin:0;color:#475569;font-size:13px;">Your tailored, ATS-friendly PDF resume is attached to this email.</p>
    </div>
  `;

  await transporter.sendMail({
    from: `Japan Job Bot <${user}>`,
    to,
    subject: `[${decision}] ${company} — ${role} (${fitScore}/10 | ${lang})`,
    html,
    attachments
  });

  console.log(`Clean HTML email sent to ${to} for ${company} — ${role}`);
}

main().catch(err => {
  console.error('Email failed:', err.message);
  process.exit(1);
});
