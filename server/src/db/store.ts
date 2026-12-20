import mongoose from 'mongoose';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import {
  UserModel,
  ScanModel,
  NotificationModel,
  QuizAttemptModel,
  AuditLogModel,
} from './models.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const STORE_FILE = path.join(DATA_DIR, 'cybershield-db.json');

export type DbDriver = 'mongodb' | 'local-json-fallback';

export interface UserPreferences {
  theme: 'dark' | 'light' | 'system';
  emailAlerts: boolean;
  scanCompletionAlerts: boolean;
  securityDigest: boolean;
  saveScanHistory: boolean;
}

export interface PasswordAuditSummary {
  lastCheckedAt: string | null;
  strengthCategory: 'weak' | 'medium' | 'strong' | 'very-strong' | null;
  score: number | null;
  issuesCount: number;
  reusedDetected: boolean;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string | null;
  googleId: string | null;
  role: 'user' | 'admin';
  isActive: boolean;
  emailVerified: boolean;
  emailVerificationTokenHash: string | null;
  emailVerificationExpires: string | null;
  passwordResetTokenHash: string | null;
  passwordResetExpires: string | null;
  preferences: UserPreferences;
  completedRecommendations: string[];
  lastLoginAt: string | null;
  passwordAuditSummary: PasswordAuditSummary;
  createdAt: string;
  updatedAt: string;
}

export type ScanType =
  | 'breach'
  | 'url'
  | 'website'
  | 'ssl'
  | 'dns'
  | 'ip'
  | 'file'
  | 'phishing'
  | 'qr'
  | 'password-audit';

export type ScanStatus = 'safe' | 'warning' | 'danger' | 'unavailable' | 'info';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical' | 'unknown';

export interface ScanRecord {
  id: string;
  userId: string;
  type: ScanType;
  target: string;
  status: ScanStatus;
  riskLevel: RiskLevel;
  riskScore: number | null;
  summary: string;
  details: Record<string, unknown>;
  recommendations: string[];
  source: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: 'alert' | 'scan' | 'warning' | 'account';
  read: boolean;
  link: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QuizAttemptRecord {
  id: string;
  userId: string;
  topic: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  totalQuestions: number;
  correctAnswers: number;
  percentage: number;
  durationSeconds: number;
  passed: boolean;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

interface JsonDbShape {
  users: UserRecord[];
  scans: ScanRecord[];
  notifications: NotificationRecord[];
  quizAttempts: QuizAttemptRecord[];
  auditLogs: AuditLogRecord[];
}

let activeDriver: DbDriver = 'local-json-fallback';
let jsonCache: JsonDbShape = {
  users: [],
  scans: [],
  notifications: [],
  quizAttempts: [],
  auditLogs: [],
};
let writeQueue: Promise<void> = Promise.resolve();

function newId(): string {
  return crypto.randomBytes(12).toString('hex');
}

function defaultPrefs(): UserPreferences {
  return {
    theme: 'dark',
    emailAlerts: true,
    scanCompletionAlerts: true,
    securityDigest: true,
    saveScanHistory: true,
  };
}

function defaultAuditSummary(): PasswordAuditSummary {
  return {
    lastCheckedAt: null,
    strengthCategory: null,
    score: null,
    issuesCount: 0,
    reusedDetected: false,
  };
}

async function loadJsonStore(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<JsonDbShape>;
    jsonCache = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      scans: Array.isArray(parsed.scans) ? parsed.scans : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      await persistJsonStore();
    } else {
      throw err;
    }
  }
}

async function persistJsonStore(): Promise<void> {
  const snapshot = JSON.stringify(jsonCache, null, 2);
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${STORE_FILE}.${Date.now()}.tmp`;
    await fs.writeFile(tmp, snapshot, 'utf8');
    await fs.rename(tmp, STORE_FILE);
  });
  return writeQueue;
}

function toUserRecord(doc: Record<string, any>): UserRecord {
  return {
    id: String(doc._id ?? doc.id),
    name: doc.name,
    email: doc.email,
    passwordHash: doc.passwordHash ?? null,
    googleId: doc.googleId ?? null,
    role: doc.role === 'admin' ? 'admin' : 'user',
    isActive: doc.isActive !== false,
    emailVerified: Boolean(doc.emailVerified),
    emailVerificationTokenHash: doc.emailVerificationTokenHash ?? null,
    emailVerificationExpires: doc.emailVerificationExpires
      ? new Date(doc.emailVerificationExpires).toISOString()
      : null,
    passwordResetTokenHash: doc.passwordResetTokenHash ?? null,
    passwordResetExpires: doc.passwordResetExpires
      ? new Date(doc.passwordResetExpires).toISOString()
      : null,
    preferences: { ...defaultPrefs(), ...(doc.preferences || {}) },
    completedRecommendations: Array.isArray(doc.completedRecommendations)
      ? doc.completedRecommendations
      : [],
    lastLoginAt: doc.lastLoginAt ? new Date(doc.lastLoginAt).toISOString() : null,
    passwordAuditSummary: {
      ...defaultAuditSummary(),
      ...(doc.passwordAuditSummary || {}),
      lastCheckedAt: doc.passwordAuditSummary?.lastCheckedAt
        ? new Date(doc.passwordAuditSummary.lastCheckedAt).toISOString()
        : null,
    },
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function toScanRecord(doc: Record<string, any>): ScanRecord {
  return {
    id: String(doc._id ?? doc.id),
    userId: String(doc.userId),
    type: doc.type,
    target: doc.target,
    status: doc.status,
    riskLevel: doc.riskLevel,
    riskScore: typeof doc.riskScore === 'number' ? doc.riskScore : null,
    summary: doc.summary,
    details: doc.details || {},
    recommendations: Array.isArray(doc.recommendations) ? doc.recommendations : [],
    source: doc.source || 'local',
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function toNotificationRecord(doc: Record<string, any>): NotificationRecord {
  return {
    id: String(doc._id ?? doc.id),
    userId: String(doc.userId),
    title: doc.title,
    message: doc.message,
    category: doc.category || 'scan',
    read: Boolean(doc.read),
    link: doc.link ?? null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function toQuizRecord(doc: Record<string, any>): QuizAttemptRecord {
  return {
    id: String(doc._id ?? doc.id),
    userId: String(doc.userId),
    topic: doc.topic,
    difficulty: doc.difficulty,
    totalQuestions: doc.totalQuestions,
    correctAnswers: doc.correctAnswers,
    percentage: doc.percentage,
    durationSeconds: doc.durationSeconds || 0,
    passed: Boolean(doc.passed),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

function toAuditRecord(doc: Record<string, any>): AuditLogRecord {
  return {
    id: String(doc._id ?? doc.id),
    actorId: doc.actorId ?? null,
    action: doc.action,
    targetType: doc.targetType || 'system',
    targetId: doc.targetId ?? null,
    metadata: doc.metadata || {},
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

export function sanitizeUser(user: UserRecord) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    emailVerified: user.emailVerified,
    hasPassword: Boolean(user.passwordHash),
    hasGoogleLink: Boolean(user.googleId),
    preferences: user.preferences,
    completedRecommendations: user.completedRecommendations,
    passwordAuditSummary: user.passwordAuditSummary,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

export function getDbDriver(): DbDriver {
  return activeDriver;
}

export async function connectDatabase(): Promise<DbDriver> {
  if (env.mongodbUri) {
    try {
      await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
      activeDriver = 'mongodb';
      console.log('[CYBERSHIELD] Connected to MongoDB via Mongoose.');
      await seedAdminIfConfigured();
      return activeDriver;
    } catch (err) {
      if (env.isProd) {
        throw err;
      }
      console.warn(
        '[CYBERSHIELD] MongoDB connection failed in development; falling back to persistent local JSON store:',
        (err as Error).message
      );
    }
  } else {
    console.warn(
      '[CYBERSHIELD] MONGODB_URI not configured. Using persistent local JSON store (server/data/cybershield-db.json). Set MONGODB_URI for MongoDB Atlas.'
    );
  }

  await loadJsonStore();
  activeDriver = 'local-json-fallback';
  await seedAdminIfConfigured();
  return activeDriver;
}

async function seedAdminIfConfigured() {
  if (!env.adminSeedEmail || !env.adminSeedPassword) return;
  const existing = await db.users.findByEmail(env.adminSeedEmail);
  if (existing) return;
  const passwordHash = await bcrypt.hash(env.adminSeedPassword, 12);
  await db.users.create({
    name: env.adminSeedName,
    email: env.adminSeedEmail,
    passwordHash,
    role: 'admin',
    emailVerified: true,
  });
  console.log(`[CYBERSHIELD] Seeded initial admin user: ${env.adminSeedEmail}`);
}

export const db = {
  users: {
    async findById(id: string): Promise<UserRecord | null> {
      if (activeDriver === 'mongodb') {
        if (!mongoose.isValidObjectId(id)) return null;
        const doc = await UserModel.findById(id).lean();
        return doc ? toUserRecord(doc as Record<string, any>) : null;
      }
      return jsonCache.users.find((u) => u.id === id) || null;
    },

    async findByEmail(email: string): Promise<UserRecord | null> {
      const normalized = email.trim().toLowerCase();
      if (activeDriver === 'mongodb') {
        const doc = await UserModel.findOne({ email: normalized }).lean();
        return doc ? toUserRecord(doc as Record<string, any>) : null;
      }
      return jsonCache.users.find((u) => u.email === normalized) || null;
    },

    async findByGoogleId(googleId: string): Promise<UserRecord | null> {
      if (activeDriver === 'mongodb') {
        const doc = await UserModel.findOne({ googleId }).lean();
        return doc ? toUserRecord(doc as Record<string, any>) : null;
      }
      return jsonCache.users.find((u) => u.googleId === googleId) || null;
    },

    async findByVerificationTokenHash(hash: string): Promise<UserRecord | null> {
      if (activeDriver === 'mongodb') {
        const doc = await UserModel.findOne({ emailVerificationTokenHash: hash }).lean();
        return doc ? toUserRecord(doc as Record<string, any>) : null;
      }
      return jsonCache.users.find((u) => u.emailVerificationTokenHash === hash) || null;
    },

    async findByResetTokenHash(hash: string): Promise<UserRecord | null> {
      if (activeDriver === 'mongodb') {
        const doc = await UserModel.findOne({ passwordResetTokenHash: hash }).lean();
        return doc ? toUserRecord(doc as Record<string, any>) : null;
      }
      return jsonCache.users.find((u) => u.passwordResetTokenHash === hash) || null;
    },

    async create(input: {
      name: string;
      email: string;
      passwordHash?: string | null;
      googleId?: string | null;
      role?: 'user' | 'admin';
      emailVerified?: boolean;
      emailVerificationTokenHash?: string | null;
      emailVerificationExpires?: string | null;
    }): Promise<UserRecord> {
      const now = new Date().toISOString();
      if (activeDriver === 'mongodb') {
        const doc = await UserModel.create({
          name: input.name.trim(),
          email: input.email.trim().toLowerCase(),
          passwordHash: input.passwordHash ?? null,
          googleId: input.googleId ?? null,
          role: input.role || 'user',
          emailVerified: Boolean(input.emailVerified),
          emailVerificationTokenHash: input.emailVerificationTokenHash ?? null,
          emailVerificationExpires: input.emailVerificationExpires
            ? new Date(input.emailVerificationExpires)
            : null,
          preferences: defaultPrefs(),
          passwordAuditSummary: defaultAuditSummary(),
        });
        return toUserRecord(doc.toObject());
      }
      const user: UserRecord = {
        id: newId(),
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        passwordHash: input.passwordHash ?? null,
        googleId: input.googleId ?? null,
        role: input.role || 'user',
        isActive: true,
        emailVerified: Boolean(input.emailVerified),
        emailVerificationTokenHash: input.emailVerificationTokenHash ?? null,
        emailVerificationExpires: input.emailVerificationExpires ?? null,
        passwordResetTokenHash: null,
        passwordResetExpires: null,
        preferences: defaultPrefs(),
        completedRecommendations: [],
        lastLoginAt: null,
        passwordAuditSummary: defaultAuditSummary(),
        createdAt: now,
        updatedAt: now,
      };
      jsonCache.users.push(user);
      await persistJsonStore();
      return user;
    },

    async update(id: string, patch: Partial<Omit<UserRecord, 'id' | 'createdAt'>>): Promise<UserRecord | null> {
      const now = new Date().toISOString();
      if (activeDriver === 'mongodb') {
        if (!mongoose.isValidObjectId(id)) return null;
        const doc = await UserModel.findByIdAndUpdate(
          id,
          { $set: { ...patch, updatedAt: new Date(now) } },
          { new: true }
        ).lean();
        return doc ? toUserRecord(doc as Record<string, any>) : null;
      }
      const idx = jsonCache.users.findIndex((u) => u.id === id);
      if (idx === -1) return null;
      const current = jsonCache.users[idx];
      const updated: UserRecord = {
        ...current,
        ...patch,
        preferences: patch.preferences
          ? { ...current.preferences, ...patch.preferences }
          : current.preferences,
        passwordAuditSummary: patch.passwordAuditSummary
          ? { ...current.passwordAuditSummary, ...patch.passwordAuditSummary }
          : current.passwordAuditSummary,
        updatedAt: now,
      };
      jsonCache.users[idx] = updated;
      await persistJsonStore();
      return updated;
    },

    async delete(id: string): Promise<boolean> {
      if (activeDriver === 'mongodb') {
        if (!mongoose.isValidObjectId(id)) return false;
        const res = await UserModel.deleteOne({ _id: id });
        await Promise.all([
          ScanModel.deleteMany({ userId: id }),
          NotificationModel.deleteMany({ userId: id }),
          QuizAttemptModel.deleteMany({ userId: id }),
        ]);
        return res.deletedCount > 0;
      }
      const before = jsonCache.users.length;
      jsonCache.users = jsonCache.users.filter((u) => u.id !== id);
      jsonCache.scans = jsonCache.scans.filter((s) => s.userId !== id);
      jsonCache.notifications = jsonCache.notifications.filter((n) => n.userId !== id);
      jsonCache.quizAttempts = jsonCache.quizAttempts.filter((q) => q.userId !== id);
      if (jsonCache.users.length !== before) {
        await persistJsonStore();
        return true;
      }
      return false;
    },

    async listAll(): Promise<UserRecord[]> {
      if (activeDriver === 'mongodb') {
        const docs = await UserModel.find().sort({ createdAt: -1 }).lean();
        return docs.map((d) => toUserRecord(d as Record<string, any>));
      }
      return [...jsonCache.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async count(): Promise<number> {
      if (activeDriver === 'mongodb') return UserModel.countDocuments();
      return jsonCache.users.length;
    },
  },

  scans: {
    async create(input: {
      userId: string;
      type: ScanType;
      target: string;
      status: ScanStatus;
      riskLevel: RiskLevel;
      riskScore?: number | null;
      summary: string;
      details?: Record<string, unknown>;
      recommendations?: string[];
      source?: string;
    }): Promise<ScanRecord> {
      const now = new Date().toISOString();
      if (activeDriver === 'mongodb') {
        const doc = await ScanModel.create({
          userId: input.userId,
          type: input.type,
          target: input.target.slice(0, 500),
          status: input.status,
          riskLevel: input.riskLevel,
          riskScore: input.riskScore ?? null,
          summary: input.summary.slice(0, 1000),
          details: input.details || {},
          recommendations: input.recommendations || [],
          source: input.source || 'local',
        });
        return toScanRecord(doc.toObject());
      }
      const record: ScanRecord = {
        id: newId(),
        userId: input.userId,
        type: input.type,
        target: input.target.slice(0, 500),
        status: input.status,
        riskLevel: input.riskLevel,
        riskScore: input.riskScore ?? null,
        summary: input.summary.slice(0, 1000),
        details: input.details || {},
        recommendations: input.recommendations || [],
        source: input.source || 'local',
        createdAt: now,
        updatedAt: now,
      };
      jsonCache.scans.push(record);
      await persistJsonStore();
      return record;
    },

    async listByUser(
      userId: string,
      opts?: { type?: string; from?: string; to?: string; limit?: number }
    ): Promise<ScanRecord[]> {
      if (activeDriver === 'mongodb') {
        const query: Record<string, any> = { userId };
        if (opts?.type && opts.type !== 'all') query.type = opts.type;
        if (opts?.from || opts?.to) {
          query.createdAt = {};
          if (opts.from) query.createdAt.$gte = new Date(opts.from);
          if (opts.to) {
            const end = new Date(opts.to);
            end.setHours(23, 59, 59, 999);
            query.createdAt.$lte = end;
          }
        }
        const docs = await ScanModel.find(query)
          .sort({ createdAt: -1 })
          .limit(opts?.limit || 200)
          .lean();
        return docs.map((d) => toScanRecord(d as Record<string, any>));
      }
      let rows = jsonCache.scans.filter((s) => s.userId === userId);
      if (opts?.type && opts.type !== 'all') rows = rows.filter((s) => s.type === opts.type);
      if (opts?.from) {
        const fromMs = new Date(opts.from).getTime();
        rows = rows.filter((s) => new Date(s.createdAt).getTime() >= fromMs);
      }
      if (opts?.to) {
        const end = new Date(opts.to);
        end.setHours(23, 59, 59, 999);
        rows = rows.filter((s) => new Date(s.createdAt).getTime() <= end.getTime());
      }
      rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return rows.slice(0, opts?.limit || 200);
    },

    async listAll(limit = 200): Promise<ScanRecord[]> {
      if (activeDriver === 'mongodb') {
        const docs = await ScanModel.find().sort({ createdAt: -1 }).limit(limit).lean();
        return docs.map((d) => toScanRecord(d as Record<string, any>));
      }
      return [...jsonCache.scans]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
    },

    async deleteForUser(userId: string, scanId: string): Promise<boolean> {
      if (activeDriver === 'mongodb') {
        if (!mongoose.isValidObjectId(scanId)) return false;
        const res = await ScanModel.deleteOne({ _id: scanId, userId });
        return res.deletedCount > 0;
      }
      const before = jsonCache.scans.length;
      jsonCache.scans = jsonCache.scans.filter((s) => !(s.id === scanId && s.userId === userId));
      if (jsonCache.scans.length !== before) {
        await persistJsonStore();
        return true;
      }
      return false;
    },

    async clearForUser(userId: string): Promise<number> {
      if (activeDriver === 'mongodb') {
        const res = await ScanModel.deleteMany({ userId });
        return res.deletedCount || 0;
      }
      const before = jsonCache.scans.length;
      jsonCache.scans = jsonCache.scans.filter((s) => s.userId !== userId);
      const removed = before - jsonCache.scans.length;
      if (removed > 0) await persistJsonStore();
      return removed;
    },

    async count(): Promise<number> {
      if (activeDriver === 'mongodb') return ScanModel.countDocuments();
      return jsonCache.scans.length;
    },
  },

  notifications: {
    async create(input: {
      userId: string;
      title: string;
      message: string;
      category?: 'alert' | 'scan' | 'warning' | 'account';
      link?: string | null;
    }): Promise<NotificationRecord> {
      const now = new Date().toISOString();
      if (activeDriver === 'mongodb') {
        const doc = await NotificationModel.create({
          userId: input.userId,
          title: input.title.slice(0, 160),
          message: input.message.slice(0, 600),
          category: input.category || 'scan',
          read: false,
          link: input.link ?? null,
        });
        return toNotificationRecord(doc.toObject());
      }
      const record: NotificationRecord = {
        id: newId(),
        userId: input.userId,
        title: input.title.slice(0, 160),
        message: input.message.slice(0, 600),
        category: input.category || 'scan',
        read: false,
        link: input.link ?? null,
        createdAt: now,
        updatedAt: now,
      };
      jsonCache.notifications.push(record);
      await persistJsonStore();
      return record;
    },

    async listByUser(userId: string, limit = 100): Promise<NotificationRecord[]> {
      if (activeDriver === 'mongodb') {
        const docs = await NotificationModel.find({ userId })
          .sort({ createdAt: -1 })
          .limit(limit)
          .lean();
        return docs.map((d) => toNotificationRecord(d as Record<string, any>));
      }
      return jsonCache.notifications
        .filter((n) => n.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
    },

    async markRead(userId: string, id: string): Promise<boolean> {
      if (activeDriver === 'mongodb') {
        if (!mongoose.isValidObjectId(id)) return false;
        const res = await NotificationModel.updateOne({ _id: id, userId }, { $set: { read: true } });
        return res.modifiedCount > 0 || res.matchedCount > 0;
      }
      const item = jsonCache.notifications.find((n) => n.id === id && n.userId === userId);
      if (!item) return false;
      item.read = true;
      item.updatedAt = new Date().toISOString();
      await persistJsonStore();
      return true;
    },

    async markAllRead(userId: string): Promise<number> {
      if (activeDriver === 'mongodb') {
        const res = await NotificationModel.updateMany({ userId, read: false }, { $set: { read: true } });
        return res.modifiedCount || 0;
      }
      let count = 0;
      const now = new Date().toISOString();
      for (const n of jsonCache.notifications) {
        if (n.userId === userId && !n.read) {
          n.read = true;
          n.updatedAt = now;
          count++;
        }
      }
      if (count > 0) await persistJsonStore();
      return count;
    },

    async deleteForUser(userId: string, id: string): Promise<boolean> {
      if (activeDriver === 'mongodb') {
        if (!mongoose.isValidObjectId(id)) return false;
        const res = await NotificationModel.deleteOne({ _id: id, userId });
        return res.deletedCount > 0;
      }
      const before = jsonCache.notifications.length;
      jsonCache.notifications = jsonCache.notifications.filter(
        (n) => !(n.id === id && n.userId === userId)
      );
      if (jsonCache.notifications.length !== before) {
        await persistJsonStore();
        return true;
      }
      return false;
    },
  },

  quizAttempts: {
    async create(input: Omit<QuizAttemptRecord, 'id' | 'createdAt'>): Promise<QuizAttemptRecord> {
      const now = new Date().toISOString();
      if (activeDriver === 'mongodb') {
        const doc = await QuizAttemptModel.create(input);
        return toQuizRecord(doc.toObject());
      }
      const rec: QuizAttemptRecord = { ...input, id: newId(), createdAt: now };
      jsonCache.quizAttempts.push(rec);
      await persistJsonStore();
      return rec;
    },

    async listByUser(userId: string): Promise<QuizAttemptRecord[]> {
      if (activeDriver === 'mongodb') {
        const docs = await QuizAttemptModel.find({ userId }).sort({ createdAt: -1 }).limit(50).lean();
        return docs.map((d) => toQuizRecord(d as Record<string, any>));
      }
      return jsonCache.quizAttempts
        .filter((q) => q.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 50);
    },
  },

  auditLogs: {
    async create(input: Omit<AuditLogRecord, 'id' | 'createdAt'>): Promise<AuditLogRecord> {
      const now = new Date().toISOString();
      if (activeDriver === 'mongodb') {
        const doc = await AuditLogModel.create(input);
        return toAuditRecord(doc.toObject());
      }
      const rec: AuditLogRecord = { ...input, id: newId(), createdAt: now };
      jsonCache.auditLogs.push(rec);
      if (jsonCache.auditLogs.length > 1000) {
        jsonCache.auditLogs = jsonCache.auditLogs.slice(-1000);
      }
      await persistJsonStore();
      return rec;
    },

    async listRecent(limit = 50): Promise<AuditLogRecord[]> {
      if (activeDriver === 'mongodb') {
        const docs = await AuditLogModel.find().sort({ createdAt: -1 }).limit(limit).lean();
        return docs.map((d) => toAuditRecord(d as Record<string, any>));
      }
      return [...jsonCache.auditLogs]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
    },
  },
};
