import mongoose, { Schema } from 'mongoose';

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, default: null },
    googleId: { type: String, default: null, index: true, sparse: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    isActive: { type: Boolean, default: true },
    emailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, default: null },
    emailVerificationExpires: { type: Date, default: null },
    passwordResetTokenHash: { type: String, default: null },
    passwordResetExpires: { type: Date, default: null },
    preferences: {
      theme: { type: String, enum: ['dark', 'light', 'system'], default: 'dark' },
      emailAlerts: { type: Boolean, default: true },
      scanCompletionAlerts: { type: Boolean, default: true },
      securityDigest: { type: Boolean, default: true },
      saveScanHistory: { type: Boolean, default: true },
    },
    completedRecommendations: { type: [String], default: [] },
    lastLoginAt: { type: Date, default: null },
    passwordAuditSummary: {
      lastCheckedAt: { type: Date, default: null },
      strengthCategory: {
        type: String,
        enum: ['weak', 'medium', 'strong', 'very-strong', null],
        default: null,
      },
      score: { type: Number, min: 0, max: 100, default: null },
      issuesCount: { type: Number, min: 0, default: 0 },
      reusedDetected: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

const ScanSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    type: {
      type: String,
      required: true,
      enum: ['breach', 'url', 'website', 'ssl', 'dns', 'ip', 'file', 'phishing', 'qr', 'password-audit'],
      index: true,
    },
    target: { type: String, required: true, maxlength: 500 },
    status: {
      type: String,
      required: true,
      enum: ['safe', 'warning', 'danger', 'unavailable', 'info'],
    },
    riskLevel: {
      type: String,
      required: true,
      enum: ['low', 'medium', 'high', 'critical', 'unknown'],
      default: 'unknown',
    },
    riskScore: { type: Number, min: 0, max: 100, default: null },
    summary: { type: String, required: true, maxlength: 1000 },
    details: { type: Schema.Types.Mixed, default: {} },
    recommendations: { type: [String], default: [] },
    source: { type: String, default: 'local' },
  },
  { timestamps: true }
);
ScanSchema.index({ userId: 1, createdAt: -1 });

const NotificationSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 600 },
    category: {
      type: String,
      enum: ['alert', 'scan', 'warning', 'account'],
      default: 'scan',
    },
    read: { type: Boolean, default: false, index: true },
    link: { type: String, default: null },
  },
  { timestamps: true }
);
NotificationSchema.index({ userId: 1, createdAt: -1 });

const QuizAttemptSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    topic: { type: String, required: true },
    difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced'], required: true },
    totalQuestions: { type: Number, required: true },
    correctAnswers: { type: Number, required: true },
    percentage: { type: Number, required: true },
    durationSeconds: { type: Number, default: 0 },
    passed: { type: Boolean, required: true },
  },
  { timestamps: true }
);

const AuditLogSchema = new Schema(
  {
    actorId: { type: String, default: null },
    action: { type: String, required: true },
    targetType: { type: String, default: 'system' },
    targetId: { type: String, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const ScanModel = mongoose.models.Scan || mongoose.model('Scan', ScanSchema);
export const NotificationModel =
  mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
export const QuizAttemptModel =
  mongoose.models.QuizAttempt || mongoose.model('QuizAttempt', QuizAttemptSchema);
export const AuditLogModel =
  mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
