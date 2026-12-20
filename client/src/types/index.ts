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

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  isActive: boolean;
  emailVerified: boolean;
  hasPassword: boolean;
  hasGoogleLink: boolean;
  preferences: UserPreferences;
  completedRecommendations: string[];
  passwordAuditSummary: PasswordAuditSummary;
  lastLoginAt: string | null;
  createdAt: string;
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
  details: Record<string, any>;
  recommendations: string[];
  source: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'alert' | 'scan' | 'warning' | 'account';
  read: boolean;
  link: string | null;
  createdAt: string;
}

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
  recommendations: Array<{
    id: string;
    title: string;
    priority: 'high' | 'medium' | 'low';
    completed: boolean;
    link: string;
  }>;
  methodology: string;
}

export interface DashboardResponse {
  success: boolean;
  stats: {
    overallScore: number;
    riskCategory: SecurityScoreResult['riskCategory'];
    coveragePercent: number;
    emailsChecked: number;
    breachesDetected: number;
    urlsScanned: number;
    totalChecks: number;
    unreadNotifications: number;
    quizCompletedCount: number;
    bestQuizScore: number;
    passwordAudit: PasswordAuditSummary;
  };
  scoreBreakdown: SecurityScoreResult;
  charts: {
    scansByType: Array<{ type: string; count: number }>;
    activityTrend: Array<{ date: string; total: number; alerts: number }>;
    statusDistribution: Array<{ name: string; value: number; color: string }>;
  };
  recentScans: ScanRecord[];
  alerts: Array<{
    id: string;
    type: ScanType;
    target: string;
    riskLevel: RiskLevel;
    summary: string;
    createdAt: string;
  }>;
  integrations: {
    hibp: boolean;
    virustotal: boolean;
    abuseipdb: boolean;
    ai: boolean;
  };
}
