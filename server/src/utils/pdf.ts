import PDFDocument from 'pdfkit';
import type { Response } from 'express';
import type { ScanRecord, UserRecord } from '../db/store.js';
import type { SecurityScoreResult } from './scoring.js';

/**
 * Streams a branded CYBERSHIELD PDF security report.
 * Never includes plaintext passwords, password hashes, tokens, or API keys.
 */
export function streamSecurityReportPdf(
  res: Response,
  user: UserRecord,
  score: SecurityScoreResult,
  scans: ScanRecord[]
) {
  const doc = new PDFDocument({ margin: 48, size: 'A4' });
  const filename = `cybershield-report-${new Date().toISOString().slice(0, 10)}.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);

  // Header Banner
  doc.rect(0, 0, doc.page.width, 108).fill('#060b18');
  doc.fillColor('#00d4ff').fontSize(24).font('Helvetica-Bold').text('CYBERSHIELD', 48, 32);
  doc
    .fillColor('#94a3b8')
    .fontSize(10)
    .font('Helvetica')
    .text('AI-Powered Cybersecurity & Digital Privacy Protection Report', 48, 62);
  doc
    .fillColor('#cbd5e1')
    .fontSize(9)
    .text(`Generated: ${new Date().toUTCString()}`, 48, 78);

  doc.moveDown(3.5);
  doc.fillColor('#0f172a');

  // Account Summary
  doc.fontSize(13).font('Helvetica-Bold').text('Account Summary', 48, 130);
  doc.moveTo(48, 148).lineTo(547, 148).strokeColor('#cbd5e1').stroke();
  doc.fontSize(10).font('Helvetica').fillColor('#334155');
  doc.text(`Account Holder: ${user.name}`, 48, 158);
  doc.text(`Email: ${user.email}`, 48, 174);
  doc.text(`Email Verified: ${user.emailVerified ? 'Yes' : 'Pending'}`, 48, 190);
  doc.text(`Total Recorded Scans: ${scans.length}`, 320, 158);
  doc.text(`Assessment Coverage: ${score.coveragePercent}%`, 320, 174);
  doc.text(`Risk Category: ${score.riskCategory}`, 320, 190);

  // Security Score Box
  doc.roundedRect(48, 220, 499, 64, 8).fillAndStroke('#eff6ff', '#3b82f6');
  doc.fillColor('#1e3a8a').fontSize(11).font('Helvetica-Bold').text('OVERALL SECURITY SCORE', 66, 236);
  doc.fillColor('#0284c7').fontSize(26).font('Helvetica-Bold').text(`${score.overallScore} / 100`, 66, 252);
  doc
    .fillColor('#334155')
    .fontSize(9)
    .font('Helvetica')
    .text(score.methodology, 220, 236, { width: 310, lineGap: 2 });

  // Category Breakdown
  let y = 308;
  doc.fillColor('#0f172a').fontSize(13).font('Helvetica-Bold').text('Score Breakdown by Category', 48, y);
  y += 18;
  doc.moveTo(48, y).lineTo(547, y).strokeColor('#cbd5e1').stroke();
  y += 10;

  for (const cat of score.categories) {
    doc
      .fillColor('#0f172a')
      .fontSize(10)
      .font('Helvetica-Bold')
      .text(`${cat.label} — ${cat.earned}/${cat.max} pts (${cat.status.toUpperCase()})`, 48, y);
    y += 14;
    doc.fillColor('#475569').fontSize(9).font('Helvetica').text(cat.detail, 48, y, { width: 495 });
    y += 22;
  }

  // Password Audit Summary (Metadata Only)
  y += 8;
  if (y > 680) {
    doc.addPage();
    y = 48;
  }
  doc.fillColor('#0f172a').fontSize(13).font('Helvetica-Bold').text('Password Audit Summary (Metadata Only)', 48, y);
  y += 18;
  doc.moveTo(48, y).lineTo(547, y).strokeColor('#cbd5e1').stroke();
  y += 10;
  doc.fontSize(9.5).font('Helvetica').fillColor('#334155');
  const pwd = user.passwordAuditSummary;
  if (pwd?.lastCheckedAt) {
    doc.text(
      `Last Local Audit: ${new Date(pwd.lastCheckedAt).toUTCString()} | Rating: ${pwd.strengthCategory || 'N/A'} (${pwd.score ?? 'N/A'}/100) | Issues Found: ${pwd.issuesCount} | Reuse Detected: ${pwd.reusedDetected ? 'Yes' : 'No'}`,
      48,
      y,
      { width: 495 }
    );
  } else {
    doc.text('No local password hygiene audit metadata recorded yet.', 48, y);
  }
  y += 24;
  doc
    .fontSize(8.5)
    .fillColor('#64748b')
    .text('Privacy Guarantee: Plaintext passwords and API secrets are never stored or included in reports.', 48, y);

  // Recent Scans Table (up to 25)
  y += 28;
  if (y > 660) {
    doc.addPage();
    y = 48;
  }
  doc.fillColor('#0f172a').fontSize(13).font('Helvetica-Bold').text('Recent Security Scans', 48, y);
  y += 18;
  doc.moveTo(48, y).lineTo(547, y).strokeColor('#cbd5e1').stroke();
  y += 10;

  if (scans.length === 0) {
    doc.fontSize(9.5).font('Helvetica').fillColor('#64748b').text('No scan records available yet.', 48, y);
    y += 20;
  } else {
    for (const s of scans.slice(0, 25)) {
      if (y > 730) {
        doc.addPage();
        y = 48;
      }
      const dateStr = new Date(s.createdAt).toISOString().slice(0, 16).replace('T', ' ');
      doc
        .fillColor('#0f172a')
        .fontSize(9)
        .font('Helvetica-Bold')
        .text(`[${s.type.toUpperCase()}] ${s.target.slice(0, 62)}`, 48, y, { continued: false });
      doc
        .fillColor(s.status === 'danger' ? '#dc2626' : s.status === 'warning' ? '#d97706' : s.status === 'unavailable' ? '#64748b' : '#059669')
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .text(`${s.status.toUpperCase()} | Risk: ${s.riskLevel.toUpperCase()} | ${dateStr} UTC`, 48, y + 12);
      doc
        .fillColor('#475569')
        .fontSize(8.5)
        .font('Helvetica')
        .text(s.summary.slice(0, 180), 48, y + 24, { width: 495 });
      y += 42;
    }
  }

  // Recommendations
  if (y > 640) {
    doc.addPage();
    y = 48;
  } else {
    y += 14;
  }
  doc.fillColor('#0f172a').fontSize(13).font('Helvetica-Bold').text('Actionable Security Recommendations', 48, y);
  y += 18;
  doc.moveTo(48, y).lineTo(547, y).strokeColor('#cbd5e1').stroke();
  y += 10;
  for (const rec of score.recommendations) {
    doc
      .fillColor(rec.completed ? '#059669' : '#0f172a')
      .fontSize(9.5)
      .font('Helvetica')
      .text(`${rec.completed ? '[COMPLETED]' : '[ACTION]'} (${rec.priority.toUpperCase()}) ${rec.title}`, 48, y, {
        width: 495,
      });
    y += 16;
  }

  // Footer
  doc.fontSize(8).fillColor('#94a3b8').text(
    'Disclaimer: Automated scans and heuristics assist security awareness and cannot guarantee detection of every threat.',
    48,
    doc.page.height - 46,
    { width: 499, align: 'center' }
  );

  doc.end();
}
