import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { db, type UserRecord } from '../db/store.js';
import { AppError } from './error.js';

export const SESSION_COOKIE_NAME = 'cs_session';

export interface AuthTokenPayload {
  sub: string;
  role: 'user' | 'admin';
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: UserRecord;
    }
  }
}

export function signSessionToken(user: UserRecord): string {
  const payload: AuthTokenPayload = {
    sub: user.id,
    role: user.role,
    email: user.email,
  };
  return jwt.sign(payload, env.jwtSecret, { expiresIn: '7d' });
}

export function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
    ...(env.cookieDomain ? { domain: env.cookieDomain } : {}),
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? 'none' : 'lax',
    path: '/',
    ...(env.cookieDomain ? { domain: env.cookieDomain } : {}),
  });
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) return cookieToken;
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractToken(req);
    if (!token) {
      return next(new AppError('Authentication required. Please sign in.', 401, 'UNAUTHORIZED'));
    }
    const decoded = jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
    const user = await db.users.findById(decoded.sub);
    if (!user) {
      return next(new AppError('Account no longer exists.', 401, 'UNAUTHORIZED'));
    }
    if (!user.isActive) {
      return next(new AppError('This account has been deactivated by an administrator.', 403, 'ACCOUNT_DISABLED'));
    }
    req.authUser = user;
    next();
  } catch {
    next(new AppError('Invalid or expired session. Please sign in again.', 401, 'UNAUTHORIZED'));
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.authUser) {
    return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
  }
  if (req.authUser.role !== 'admin') {
    return next(new AppError('Administrator privileges required.', 403, 'FORBIDDEN'));
  }
  next();
}
