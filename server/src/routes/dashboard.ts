import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import { db } from '../db/store.js';
import { calculateSecurityScore } from '../utils/scoring.js';
import { getIntegrationsStatus } from '../config/env.js';

const router = Router();

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    const [scans, notifications, quizAttempts] = await Promise.all([
      db.scans.listByUser(user.id, { limit: 500 }),
      db.notifications.listByUser(user.id, 20),
      db.quizAttempts.listByUser(user.id),
    ]);

    const score = calculateSecurityScore(user, scans);
    const integrations = getIntegrationsStatus();

    const breachScans = scans.filter((s) => s.type === 'breach');
    const emailsChecked = new Set(breachScans.map((s) => s.target.toLowerCase())).size;
    const breachesDetected = breachScans.filter((s) => s.status === 'danger').length;
    const urlsScanned = scans.filter((s) => s.type === 'url' || s.type === 'qr').length;
    const totalChecks = scans.length;

    // Group scans by type for chart
    const typeCountsMap = new Map<string, number>();
    for (const s of scans) {
      typeCountsMap.set(s.type, (typeCountsMap.get(s.type) || 0) + 1);
    }
    const scansByType = Array.from(typeCountsMap.entries()).map(([type, count]) => ({
      type,
      count,
    }));

    // Daily scan trend for last 14 days (strictly real user data)
    const now = new Date();
    const dailyMap = new Map<string, { date: string; total: number; alerts: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key.slice(5), total: 0, alerts: 0 });
    }
    for (const s of scans) {
      const key = s.createdAt.slice(0, 10);
      const entry = dailyMap.get(key);
      if (entry) {
        entry.total++;
        if (s.status === 'danger' || s.status === 'warning') entry.alerts++;
      }
    }

    const alerts = scans
      .filter((s) => s.status === 'danger' || s.status === 'warning')
      .slice(0, 6)
      .map((s) => ({
        id: s.id,
        type: s.type,
        target: s.target,
        riskLevel: s.riskLevel,
        summary: s.summary,
        createdAt: s.createdAt,
      }));

    res.json({
      success: true,
      stats: {
        overallScore: score.overallScore,
        riskCategory: score.riskCategory,
        coveragePercent: score.coveragePercent,
        emailsChecked,
        breachesDetected,
        urlsScanned,
        totalChecks,
        unreadNotifications: notifications.filter((n) => !n.read).length,
        quizCompletedCount: quizAttempts.length,
        bestQuizScore: quizAttempts.reduce((max, q) => Math.max(max, q.percentage), 0),
        passwordAudit: user.passwordAuditSummary,
      },
      scoreBreakdown: score,
      charts: {
        scansByType,
        activityTrend: Array.from(dailyMap.values()),
        statusDistribution: [
          { name: 'Safe', value: scans.filter((s) => s.status === 'safe').length, color: '#10b981' },
          { name: 'Warning', value: scans.filter((s) => s.status === 'warning').length, color: '#f59e0b' },
          { name: 'Danger', value: scans.filter((s) => s.status === 'danger').length, color: '#ef4444' },
          { name: 'Unavailable', value: scans.filter((s) => s.status === 'unavailable').length, color: '#64748b' },
        ].filter((item) => item.value > 0),
      },
      recentScans: scans.slice(0, 8),
      alerts,
      integrations: {
        hibp: integrations.hibp.configured,
        virustotal: integrations.virustotal.configured,
        abuseipdb: integrations.abuseipdb.configured,
        ai: integrations.ai.configured,
      },
    });
  })
);

export default router;
