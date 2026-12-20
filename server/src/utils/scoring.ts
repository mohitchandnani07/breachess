import type { ScanRecord, UserRecord } from '../db/store.js';

export interface ScoreCategory {
  key: string;
  label: string;
  earned: number;
  max: number;
  status: 'good' | 'warning' | 'danger' | 'unscanned';
  detail: string;
  actionLink: string;
}

export interface SecurityScoreResult {
  overallScore: number;
  riskCategory: 'Strong' | 'Moderate' | 'Needs Attention' | 'High Risk' | 'Insufficient Data';
  coveragePercent: number;
  confirmedCategories: number;
  totalCategories: number;
  categories: ScoreCategory[];
  weakAreas: string[];
  recommendations: Array<{ id: string; title: string; priority: 'high' | 'medium' | 'low'; completed: boolean; link: string }>;
  methodology: string;
}

const CORE_RECOMMENDATIONS: Array<{ id: string; title: string; priority: 'high' | 'medium' | 'low'; link: string }> = [
  { id: 'enable-2fa', title: 'Enable 2FA (Authenticator app or Passkey) on primary accounts', priority: 'high', link: '/2fa-guide' },
  { id: 'password-manager', title: 'Store unique passwords in a reputable password manager', priority: 'high', link: '/passwords' },
  { id: 'backup-codes', title: 'Save offline 2FA recovery backup codes securely', priority: 'medium', link: '/2fa-guide' },
  { id: 'review-breaches', title: 'Run an email breach check and rotate exposed passwords', priority: 'high', link: '/breach-checker' },
  { id: 'complete-quiz', title: 'Complete a CYBERSHIELD phishing & fraud awareness quiz', priority: 'low', link: '/quiz' },
];

/**
 * Honest scoring engine:
 * - Missing / unscanned categories NEVER receive "safe" points.
 * - Score reflects confirmed safe hygiene across 5 weighted categories (total 100 pts).
 */
export function calculateSecurityScore(user: UserRecord, scans: ScanRecord[]): SecurityScoreResult {
  const categories: ScoreCategory[] = [];
  let confirmed = 0;

  // 1. Email Breach Exposure (25 pts)
  const breachScans = scans.filter((s) => s.type === 'breach' && s.status !== 'unavailable');
  if (breachScans.length === 0) {
    categories.push({
      key: 'breach',
      label: 'Email Breach Hygiene',
      earned: 0,
      max: 25,
      status: 'unscanned',
      detail: 'No confirmed breach check completed yet (API unavailable or not yet scanned). Missing data is not counted as safe.',
      actionLink: '/breach-checker',
    });
  } else {
    confirmed++;
    const dangerCount = breachScans.filter((s) => s.status === 'danger').length;
    const latestByTarget = new Map<string, ScanRecord>();
    for (const b of breachScans) {
      if (!latestByTarget.has(b.target)) latestByTarget.set(b.target, b);
    }
    const activeBreached = Array.from(latestByTarget.values()).filter((s) => s.status === 'danger').length;
    const earned = activeBreached === 0 ? 25 : Math.max(4, 25 - activeBreached * 10);
    categories.push({
      key: 'breach',
      label: 'Email Breach Hygiene',
      earned,
      max: 25,
      status: activeBreached === 0 ? 'good' : activeBreached >= 2 ? 'danger' : 'warning',
      detail:
        activeBreached === 0
          ? `${latestByTarget.size} checked email(s) showed no known breaches.`
          : `${activeBreached} of ${latestByTarget.size} checked email(s) had breach detections (${dangerCount} total alerts).`,
      actionLink: '/breach-checker',
    });
  }

  // 2. Password Hygiene (25 pts - metadata only, never plaintext)
  const pwd = user.passwordAuditSummary;
  if (!pwd || pwd.score === null || !pwd.lastCheckedAt) {
    categories.push({
      key: 'password',
      label: 'Password Security',
      earned: 0,
      max: 25,
      status: 'unscanned',
      detail: 'Run a local-only password audit to assess strength hygiene without storing any passwords.',
      actionLink: '/passwords',
    });
  } else {
    confirmed++;
    let earned = Math.round((pwd.score / 100) * 25);
    if (pwd.reusedDetected) earned = Math.max(0, earned - 6);
    categories.push({
      key: 'password',
      label: 'Password Security',
      earned,
      max: 25,
      status: earned >= 20 ? 'good' : earned >= 12 ? 'warning' : 'danger',
      detail: `Last local audit rated ${pwd.strengthCategory || 'unknown'} (${pwd.score}/100)${pwd.reusedDetected ? ' — reuse detected.' : '.'}`,
      actionLink: '/passwords',
    });
  }

  // 3. URL Safety Checks (20 pts)
  const urlScans = scans.filter((s) => (s.type === 'url' || s.type === 'qr') && s.status !== 'unavailable');
  if (urlScans.length === 0) {
    categories.push({
      key: 'url',
      label: 'URL & Link Safety',
      earned: 0,
      max: 20,
      status: 'unscanned',
      detail: 'No URL or QR safety scans completed yet.',
      actionLink: '/url-scanner',
    });
  } else {
    confirmed++;
    const risky = urlScans.filter((s) => s.status === 'danger').length;
    const warnings = urlScans.filter((s) => s.status === 'warning').length;
    const ratio = Math.max(0, 1 - (risky * 0.3 + warnings * 0.1) / Math.max(1, urlScans.length));
    const earned = Math.round(ratio * 20);
    categories.push({
      key: 'url',
      label: 'URL & Link Safety',
      earned,
      max: 20,
      status: risky === 0 && warnings === 0 ? 'good' : risky > 0 ? 'danger' : 'warning',
      detail: `${urlScans.length} link scan(s): ${risky} high-risk, ${warnings} warning(s).`,
      actionLink: '/url-scanner',
    });
  }

  // 4. Website / SSL / DNS Security Checks (15 pts)
  const webScans = scans.filter(
    (s) => (s.type === 'website' || s.type === 'ssl' || s.type === 'dns') && s.status !== 'unavailable'
  );
  if (webScans.length === 0) {
    categories.push({
      key: 'website',
      label: 'Website & Domain Posture',
      earned: 0,
      max: 15,
      status: 'unscanned',
      detail: 'Run a Website, SSL, or DNS check on a domain you own or are authorized to inspect.',
      actionLink: '/website-scanner',
    });
  } else {
    confirmed++;
    const safeCount = webScans.filter((s) => s.status === 'safe').length;
    const earned = Math.max(5, Math.round((safeCount / webScans.length) * 15));
    categories.push({
      key: 'website',
      label: 'Website & Domain Posture',
      earned,
      max: 15,
      status: earned >= 12 ? 'good' : earned >= 8 ? 'warning' : 'danger',
      detail: `${safeCount} of ${webScans.length} domain/SSL/DNS checks passed cleanly.`,
      actionLink: '/website-scanner',
    });
  }

  // 5. Completed Security Practices (15 pts)
  const completedSet = new Set(user.completedRecommendations || []);
  const completedCount = CORE_RECOMMENDATIONS.filter((r) => completedSet.has(r.id)).length;
  const practiceEarned = Math.round((completedCount / CORE_RECOMMENDATIONS.length) * 15);
  if (completedCount > 0) confirmed++;
  categories.push({
    key: 'practices',
    label: 'Security Habits & 2FA',
    earned: practiceEarned,
    max: 15,
    status: completedCount >= 4 ? 'good' : completedCount >= 2 ? 'warning' : completedCount === 0 ? 'unscanned' : 'danger',
    detail: `${completedCount} of ${CORE_RECOMMENDATIONS.length} recommended security practices marked complete.`,
    actionLink: '/score',
  });

  const overallScore = categories.reduce((sum, c) => sum + c.earned, 0);
  const coveragePercent = Math.round((confirmed / categories.length) * 100);

  let riskCategory: SecurityScoreResult['riskCategory'];
  if (confirmed === 0) {
    riskCategory = 'Insufficient Data';
  } else if (overallScore >= 80) {
    riskCategory = 'Strong';
  } else if (overallScore >= 55) {
    riskCategory = 'Moderate';
  } else if (overallScore >= 30) {
    riskCategory = 'Needs Attention';
  } else {
    riskCategory = 'High Risk';
  }

  const weakAreas = categories
    .filter((c) => c.status === 'danger' || c.status === 'warning' || c.status === 'unscanned')
    .map((c) => `${c.label} (${c.earned}/${c.max} — ${c.status === 'unscanned' ? 'not yet assessed' : c.status})`);

  return {
    overallScore,
    riskCategory,
    coveragePercent,
    confirmedCategories: confirmed,
    totalCategories: categories.length,
    categories,
    weakAreas,
    recommendations: CORE_RECOMMENDATIONS.map((r) => ({
      ...r,
      completed: completedSet.has(r.id),
    })),
    methodology:
      'Score out of 100 = Email Breaches (25) + Password Hygiene Metadata (25) + URL & QR Safety (20) + Website/SSL/DNS Posture (15) + Security Habits & 2FA (15). Unscanned categories earn 0 points until verified — missing scans are never assumed safe.',
  };
}
