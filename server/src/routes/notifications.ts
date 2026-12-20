import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/error.js';
import { db } from '../db/store.js';

const router = Router();

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const items = await db.notifications.listByUser(req.authUser!.id, 100);
    res.json({
      success: true,
      notifications: items,
      unreadCount: items.filter((n) => !n.read).length,
    });
  })
);

router.patch(
  '/:id/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    const ok = await db.notifications.markRead(req.authUser!.id, req.params.id);
    if (!ok) throw new AppError('Notification not found.', 404, 'NOT_FOUND');
    res.json({ success: true });
  })
);

router.post(
  '/read-all',
  requireAuth,
  asyncHandler(async (req, res) => {
    const count = await db.notifications.markAllRead(req.authUser!.id);
    res.json({ success: true, marked: count });
  })
);

router.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const ok = await db.notifications.deleteForUser(req.authUser!.id, req.params.id);
    if (!ok) throw new AppError('Notification not found.', 404, 'NOT_FOUND');
    res.json({ success: true });
  })
);

export default router;
