import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler, validateBody } from '../middleware/error.js';
import { db, getDbDriver, sanitizeUser } from '../db/store.js';
import { getIntegrationsStatus } from '../config/env.js';

const router = Router();

// Strictly protect every admin endpoint with BOTH auth and role verification on the server
router.use(requireAuth, requireAdmin);

router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [users, scans, auditLogs] = await Promise.all([
      db.users.listAll(),
      db.scans.listAll(500),
      db.auditLogs.listRecent(30),
    ]);

    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const activeUsers = users.filter(
      (u) => u.isActive && u.lastLoginAt && new Date(u.lastLoginAt).getTime() >= sevenDaysAgo
    ).length;

    const breachScans = scans.filter((s) => s.type === 'breach');
    const scanBreakdownMap = new Map<string, number>();
    for (const s of scans) {
      scanBreakdownMap.set(s.type, (scanBreakdownMap.get(s.type) || 0) + 1);
    }

    res.json({
      success: true,
      stats: {
        totalUsers: users.length,
        activeUsers,
        disabledUsers: users.filter((u) => !u.isActive).length,
        adminUsers: users.filter((u) => u.role === 'admin').length,
        totalScans: scans.length,
        breachChecks: breachScans.length,
        breachesFound: breachScans.filter((s) => s.status === 'danger').length,
        highRiskFindings: scans.filter((s) => s.riskLevel === 'high' || s.riskLevel === 'critical').length,
      },
      scanBreakdown: Array.from(scanBreakdownMap.entries()).map(([type, count]) => ({ type, count })),
      databaseDriver: getDbDriver(),
      apiHealth: getIntegrationsStatus(),
      recentReports: scans.slice(0, 20).map((s) => ({
        id: s.id,
        userId: s.userId,
        type: s.type,
        target: s.target,
        status: s.status,
        riskLevel: s.riskLevel,
        createdAt: s.createdAt,
      })),
      auditLogs,
    });
  })
);

router.get(
  '/users',
  asyncHandler(async (_req, res) => {
    const users = await db.users.listAll();
    res.json({
      success: true,
      users: users.map(sanitizeUser),
    });
  })
);

router.patch(
  '/users/:id',
  validateBody(
    z.object({
      role: z.enum(['user', 'admin']).optional(),
      isActive: z.boolean().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const targetId = req.params.id;
    const patch = req.body as { role?: 'user' | 'admin'; isActive?: boolean };
    if (targetId === req.authUser!.id && (patch.role === 'user' || patch.isActive === false)) {
      throw new AppError('Administrators cannot demote or deactivate their own account.', 400, 'SELF_LOCKOUT');
    }
    const updated = await db.users.update(targetId, patch);
    if (!updated) throw new AppError('User not found.', 404, 'NOT_FOUND');

    await db.auditLogs.create({
      actorId: req.authUser!.id,
      action: 'ADMIN_UPDATED_USER',
      targetType: 'user',
      targetId,
      metadata: patch,
    });

    res.json({ success: true, user: sanitizeUser(updated) });
  })
);

router.delete(
  '/users/:id',
  asyncHandler(async (req, res) => {
    if (req.params.id === req.authUser!.id) {
      throw new AppError('Use account settings to delete your own account.', 400, 'SELF_DELETE');
    }
    const deleted = await db.users.delete(req.params.id);
    if (!deleted) throw new AppError('User not found.', 404, 'NOT_FOUND');

    await db.auditLogs.create({
      actorId: req.authUser!.id,
      action: 'ADMIN_DELETED_USER',
      targetType: 'user',
      targetId: req.params.id,
      metadata: {},
    });

    res.json({ success: true });
  })
);

export default router;
