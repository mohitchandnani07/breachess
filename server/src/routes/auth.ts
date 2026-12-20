import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { env } from '../config/env.js';
import { db, sanitizeUser } from '../db/store.js';
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signSessionToken,
} from '../middleware/auth.js';
import { AppError, asyncHandler, validateBody } from '../middleware/error.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { generateOpaqueToken, sha256Hex } from '../utils/security.js';
import { sendEmail } from '../utils/email.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
  email: z.string().trim().email('Enter a valid email address.').max(180),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password is too long.')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
    .regex(/\d/, 'Password must contain at least one number.'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const emailOnlySchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(16, 'Reset token is required.'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
    .regex(/\d/, 'Password must contain at least one number.'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
    .regex(/\d/, 'Password must contain at least one number.'),
});

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  preferences: z
    .object({
      theme: z.enum(['dark', 'light', 'system']).optional(),
      emailAlerts: z.boolean().optional(),
      scanCompletionAlerts: z.boolean().optional(),
      securityDigest: z.boolean().optional(),
      saveScanHistory: z.boolean().optional(),
    })
    .optional(),
});

const passwordAuditMetaSchema = z.object({
  strengthCategory: z.enum(['weak', 'medium', 'strong', 'very-strong']),
  score: z.number().min(0).max(100),
  issuesCount: z.number().int().min(0).max(100),
  reusedDetected: z.boolean().default(false),
});

const recommendationToggleSchema = z.object({
  recommendationId: z.string().min(2).max(60),
  completed: z.boolean(),
});

// Public auth configuration (no secrets)
router.get('/config', (_req, res) => {
  res.json({
    success: true,
    googleOAuthEnabled: Boolean(env.googleClientId && env.googleClientSecret),
    smtpEnabled: Boolean(env.smtpHost && env.smtpUser && env.smtpPass),
  });
});

// POST /api/auth/register
router.post(
  '/register',
  authLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body as z.infer<typeof registerSchema>;
    const existing = await db.users.findByEmail(email);
    if (existing) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const verifyToken = generateOpaqueToken(32);
    const verifyTokenHash = sha256Hex(verifyToken);
    const verifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const user = await db.users.create({
      name,
      email,
      passwordHash,
      role: 'user',
      emailVerified: false,
      emailVerificationTokenHash: verifyTokenHash,
      emailVerificationExpires: verifyExpires,
    });

    const verifyUrl = `${env.clientUrl}/verify-email?token=${verifyToken}`;
    const emailResult = await sendEmail({
      to: user.email,
      subject: 'Verify your CYBERSHIELD account',
      text: `Welcome to CYBERSHIELD, ${user.name}. Verify your email address: ${verifyUrl}`,
      html: `<p>Welcome to <strong>CYBERSHIELD</strong>, ${user.name}.</p><p>Click below to verify your email address (expires in 24 hours):</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`,
    });

    await db.notifications.create({
      userId: user.id,
      title: 'Welcome to CYBERSHIELD',
      message: 'Your account is active. Complete email verification and run your first security scan to build your score.',
      category: 'account',
      link: '/dashboard',
    });

    await db.auditLogs.create({
      actorId: user.id,
      action: 'USER_REGISTERED',
      targetType: 'user',
      targetId: user.id,
      metadata: { emailVerified: false, smtpSent: emailResult.sent },
    });

    const token = signSessionToken(user);
    setSessionCookie(res, token);

    res.status(201).json({
      success: true,
      user: sanitizeUser(user),
      emailVerificationSent: emailResult.sent,
      ...(env.isProd || emailResult.sent ? {} : { devNote: 'SMTP is not configured. Verification emails are disabled in local mode.' }),
    });
  })
);

// POST /api/auth/login
router.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const user = await db.users.findByEmail(email);
    if (!user || !user.passwordHash) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }
    if (!user.isActive) {
      throw new AppError('This account has been deactivated.', 403, 'ACCOUNT_DISABLED');
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const updated = await db.users.update(user.id, { lastLoginAt: new Date().toISOString() });
    const finalUser = updated || user;

    const token = signSessionToken(finalUser);
    setSessionCookie(res, token);

    res.json({
      success: true,
      user: sanitizeUser(finalUser),
    });
  })
);

// POST /api/auth/logout
router.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ success: true, message: 'Signed out successfully.' });
});

// GET /api/auth/me
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      user: sanitizeUser(req.authUser!),
    });
  })
);

// POST /api/auth/verify-email
router.post(
  '/verify-email',
  authLimiter,
  validateBody(z.object({ token: z.string().min(16) })),
  asyncHandler(async (req, res) => {
    const tokenHash = sha256Hex(req.body.token);
    const user = await db.users.findByVerificationTokenHash(tokenHash);
    if (!user || !user.emailVerificationExpires) {
      throw new AppError('Invalid or already used verification token.', 400, 'INVALID_TOKEN');
    }
    if (new Date(user.emailVerificationExpires).getTime() < Date.now()) {
      throw new AppError('Verification token has expired. Request a new link.', 400, 'TOKEN_EXPIRED');
    }
    await db.users.update(user.id, {
      emailVerified: true,
      emailVerificationTokenHash: null,
      emailVerificationExpires: null,
    });
    await db.notifications.create({
      userId: user.id,
      title: 'Email Verified',
      message: 'Your email address has been verified successfully.',
      category: 'account',
      link: '/settings',
    });
    res.json({ success: true, message: 'Email verified successfully.' });
  })
);

// POST /api/auth/resend-verification
router.post(
  '/resend-verification',
  requireAuth,
  authLimiter,
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    if (user.emailVerified) {
      return res.json({ success: true, message: 'Email is already verified.' });
    }
    const verifyToken = generateOpaqueToken(32);
    await db.users.update(user.id, {
      emailVerificationTokenHash: sha256Hex(verifyToken),
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    });
    const verifyUrl = `${env.clientUrl}/verify-email?token=${verifyToken}`;
    const emailResult = await sendEmail({
      to: user.email,
      subject: 'Verify your CYBERSHIELD account',
      text: `Verify your email address: ${verifyUrl}`,
      html: `<p>Verify your <strong>CYBERSHIELD</strong> email address:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`,
    });
    res.json({
      success: true,
      emailSent: emailResult.sent,
      message: emailResult.sent
        ? 'Verification email sent. Check your inbox.'
        : 'SMTP email delivery is not configured on this server. Configure SMTP_* environment variables to send verification emails.',
    });
  })
);

// POST /api/auth/forgot-password
router.post(
  '/forgot-password',
  authLimiter,
  validateBody(emailOnlySchema),
  asyncHandler(async (req, res) => {
    const { email } = req.body as z.infer<typeof emailOnlySchema>;
    const user = await db.users.findByEmail(email);
    let smtpConfigured = Boolean(env.smtpHost && env.smtpUser && env.smtpPass);

    if (user && user.isActive) {
      const resetToken = generateOpaqueToken(32);
      await db.users.update(user.id, {
        passwordResetTokenHash: sha256Hex(resetToken),
        passwordResetExpires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      });
      const resetUrl = `${env.clientUrl}/reset-password?token=${resetToken}`;
      const result = await sendEmail({
        to: user.email,
        subject: 'CYBERSHIELD Password Reset',
        text: `Reset your password within 1 hour: ${resetUrl}`,
        html: `<p>You requested a password reset for <strong>CYBERSHIELD</strong>.</p><p><a href="${resetUrl}">Reset Password</a> (valid for 1 hour).</p><p>If you did not request this, ignore this email.</p>`,
      });
      if (!result.sent && result.reason === 'SMTP_NOT_CONFIGURED') {
        smtpConfigured = false;
      }
    }

    // Never leak whether an account exists
    res.json({
      success: true,
      smtpConfigured,
      message: smtpConfigured
        ? 'If an account matches that email, a password reset link has been sent.'
        : 'Password reset token flow is active, but SMTP is not configured on this server to deliver emails.',
    });
  })
);

// POST /api/auth/reset-password
router.post(
  '/reset-password',
  authLimiter,
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const { token, newPassword } = req.body as z.infer<typeof resetPasswordSchema>;
    const user = await db.users.findByResetTokenHash(sha256Hex(token));
    if (!user || !user.passwordResetExpires) {
      throw new AppError('Invalid or expired password reset token.', 400, 'INVALID_TOKEN');
    }
    if (new Date(user.passwordResetExpires).getTime() < Date.now()) {
      throw new AppError('Password reset token has expired.', 400, 'TOKEN_EXPIRED');
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await db.users.update(user.id, {
      passwordHash,
      passwordResetTokenHash: null,
      passwordResetExpires: null,
    });
    await db.notifications.create({
      userId: user.id,
      title: 'Password Reset Complete',
      message: 'Your CYBERSHIELD account password was updated.',
      category: 'account',
      link: '/settings',
    });
    res.json({ success: true, message: 'Password updated successfully. You can now sign in.' });
  })
);

// POST /api/auth/change-password
router.post(
  '/change-password',
  requireAuth,
  authLimiter,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
    const user = req.authUser!;
    if (!user.passwordHash) {
      throw new AppError(
        'This account uses Google Sign-In and does not have a local password set.',
        400,
        'NO_LOCAL_PASSWORD'
      );
    }
    const match = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!match) {
      throw new AppError('Current password is incorrect.', 401, 'INVALID_CREDENTIALS');
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await db.users.update(user.id, { passwordHash });
    await db.notifications.create({
      userId: user.id,
      title: 'Password Changed',
      message: 'Your account password was changed successfully.',
      category: 'account',
      link: '/settings',
    });
    res.json({ success: true, message: 'Password changed successfully.' });
  })
);

// PATCH /api/auth/profile
router.patch(
  '/profile',
  requireAuth,
  validateBody(profileUpdateSchema),
  asyncHandler(async (req, res) => {
    const patch = req.body as z.infer<typeof profileUpdateSchema>;
    const updated = await db.users.update(req.authUser!.id, {
      ...(patch.name ? { name: patch.name } : {}),
      ...(patch.preferences
        ? {
            preferences: {
              ...req.authUser!.preferences,
              ...patch.preferences,
            },
          }
        : {}),
    });
    res.json({ success: true, user: sanitizeUser(updated || req.authUser!) });
  })
);

// POST /api/auth/password-audit-summary (METADATA ONLY - never receives passwords)
router.post(
  '/password-audit-summary',
  requireAuth,
  validateBody(passwordAuditMetaSchema),
  asyncHandler(async (req, res) => {
    const meta = req.body as z.infer<typeof passwordAuditMetaSchema>;
    const updated = await db.users.update(req.authUser!.id, {
      passwordAuditSummary: {
        lastCheckedAt: new Date().toISOString(),
        strengthCategory: meta.strengthCategory,
        score: meta.score,
        issuesCount: meta.issuesCount,
        reusedDetected: meta.reusedDetected,
      },
    });
    res.json({ success: true, user: sanitizeUser(updated || req.authUser!) });
  })
);

// POST /api/auth/recommendations
router.post(
  '/recommendations',
  requireAuth,
  validateBody(recommendationToggleSchema),
  asyncHandler(async (req, res) => {
    const { recommendationId, completed } = req.body as z.infer<typeof recommendationToggleSchema>;
    const current = new Set(req.authUser!.completedRecommendations || []);
    if (completed) current.add(recommendationId);
    else current.delete(recommendationId);
    const updated = await db.users.update(req.authUser!.id, {
      completedRecommendations: Array.from(current),
    });
    res.json({ success: true, user: sanitizeUser(updated || req.authUser!) });
  })
);

// GET /api/auth/export-data
router.get(
  '/export-data',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    const [scans, notifications, quizAttempts] = await Promise.all([
      db.scans.listByUser(user.id, { limit: 1000 }),
      db.notifications.listByUser(user.id, 500),
      db.quizAttempts.listByUser(user.id),
    ]);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="cybershield-personal-data-${new Date().toISOString().slice(0, 10)}.json"`
    );
    res.send(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          profile: sanitizeUser(user),
          scans,
          notifications,
          quizAttempts,
        },
        null,
        2
      )
    );
  })
);

// DELETE /api/auth/account
router.delete(
  '/account',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    await db.auditLogs.create({
      actorId: user.id,
      action: 'USER_DELETED_SELF',
      targetType: 'user',
      targetId: user.id,
      metadata: {},
    });
    await db.users.delete(user.id);
    clearSessionCookie(res);
    res.json({ success: true, message: 'Account and associated personal data permanently deleted.' });
  })
);

// Google OAuth 2.0 (only active when GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET are configured)
router.get('/google', (_req, res) => {
  if (!env.googleClientId || !env.googleClientSecret) {
    return res.status(501).json({
      success: false,
      error: 'Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env.',
      code: 'OAUTH_NOT_CONFIGURED',
    });
  }
  const state = generateOpaqueToken(16);
  res.cookie('cs_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    maxAge: 10 * 60 * 1000,
  });
  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: env.googleCallbackUrl,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'online',
    prompt: 'select_account',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

router.get(
  '/google/callback',
  asyncHandler(async (req, res) => {
    if (!env.googleClientId || !env.googleClientSecret) {
      return res.redirect(`${env.clientUrl}/login?error=oauth_not_configured`);
    }
    const { code, state } = req.query;
    const savedState = req.cookies?.cs_oauth_state;
    res.clearCookie('cs_oauth_state');

    if (!code || typeof code !== 'string' || !state || state !== savedState) {
      return res.redirect(`${env.clientUrl}/login?error=oauth_state_invalid`);
    }

    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        redirect_uri: env.googleCallbackUrl,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenResp.ok) {
      return res.redirect(`${env.clientUrl}/login?error=oauth_token_failed`);
    }
    const tokens = (await tokenResp.json()) as { access_token?: string };
    if (!tokens.access_token) {
      return res.redirect(`${env.clientUrl}/login?error=oauth_token_missing`);
    }

    const profileResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileResp.ok) {
      return res.redirect(`${env.clientUrl}/login?error=oauth_profile_failed`);
    }
    const profile = (await profileResp.json()) as {
      sub: string;
      email: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profile.email || !profile.sub) {
      return res.redirect(`${env.clientUrl}/login?error=oauth_email_missing`);
    }

    let user = await db.users.findByGoogleId(profile.sub);
    if (!user) {
      user = await db.users.findByEmail(profile.email);
      if (user) {
        user =
          (await db.users.update(user.id, {
            googleId: profile.sub,
            emailVerified: user.emailVerified || Boolean(profile.email_verified),
            lastLoginAt: new Date().toISOString(),
          })) || user;
      } else {
        user = await db.users.create({
          name: profile.name || profile.email.split('@')[0],
          email: profile.email,
          googleId: profile.sub,
          emailVerified: Boolean(profile.email_verified),
        });
      }
    } else {
      await db.users.update(user.id, { lastLoginAt: new Date().toISOString() });
    }

    if (!user.isActive) {
      return res.redirect(`${env.clientUrl}/login?error=account_disabled`);
    }

    const sessionToken = signSessionToken(user);
    setSessionCookie(res, sessionToken);
    res.redirect(`${env.clientUrl}/dashboard`);
  })
);

export default router;
