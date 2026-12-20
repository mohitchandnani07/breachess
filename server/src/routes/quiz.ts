import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, validateBody } from '../middleware/error.js';
import { db } from '../db/store.js';

const router = Router();

const attemptSchema = z.object({
  topic: z.string().min(2).max(60),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
  totalQuestions: z.number().int().min(1).max(50),
  correctAnswers: z.number().int().min(0).max(50),
  durationSeconds: z.number().int().min(0).max(3600).default(0),
});

router.get(
  '/attempts',
  requireAuth,
  asyncHandler(async (req, res) => {
    const attempts = await db.quizAttempts.listByUser(req.authUser!.id);
    res.json({ success: true, attempts });
  })
);

router.post(
  '/attempts',
  requireAuth,
  validateBody(attemptSchema),
  asyncHandler(async (req, res) => {
    const data = req.body as z.infer<typeof attemptSchema>;
    const correct = Math.min(data.correctAnswers, data.totalQuestions);
    const percentage = Math.round((correct / data.totalQuestions) * 100);
    const passed = percentage >= 70;

    const attempt = await db.quizAttempts.create({
      userId: req.authUser!.id,
      topic: data.topic,
      difficulty: data.difficulty,
      totalQuestions: data.totalQuestions,
      correctAnswers: correct,
      percentage,
      durationSeconds: data.durationSeconds,
      passed,
    });

    if (passed && !req.authUser!.completedRecommendations.includes('complete-quiz')) {
      await db.users.update(req.authUser!.id, {
        completedRecommendations: [...req.authUser!.completedRecommendations, 'complete-quiz'],
      });
    }

    await db.notifications.create({
      userId: req.authUser!.id,
      title: `Quiz Completed: ${percentage}%`,
      message: `You scored ${correct}/${data.totalQuestions} on "${data.topic}" (${data.difficulty}).`,
      category: 'scan',
      link: '/quiz',
    });

    res.status(201).json({ success: true, attempt });
  })
);

export default router;
