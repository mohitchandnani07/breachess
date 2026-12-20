import dotenv from 'dotenv';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load server/.env first, then fallback to workspace root .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const isProd = process.env.NODE_ENV === 'production';

// Require explicit JWT_SECRET in production; generate ephemeral random secret for local dev only
let jwtSecret = process.env.JWT_SECRET?.trim() || '';
if (!jwtSecret) {
  if (isProd) {
    throw new Error('JWT_SECRET environment variable is required in production.');
  }
  jwtSecret = crypto.randomBytes(48).toString('hex');
  console.warn(
    '[CYBERSHIELD] JWT_SECRET is not set. Using an ephemeral development secret (sessions reset on restart).'
  );
}

const corsOriginsRaw = process.env.CORS_ORIGINS || process.env.CLIENT_URL || 'http://localhost:5173';
const corsOrigins = corsOriginsRaw
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  corsOrigins,
  jwtSecret,
  cookieDomain: process.env.COOKIE_DOMAIN?.trim() || undefined,
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  mongodbUri: process.env.MONGODB_URI?.trim() || '',

  adminSeedEmail: process.env.ADMIN_SEED_EMAIL?.trim().toLowerCase() || '',
  adminSeedPassword: process.env.ADMIN_SEED_PASSWORD || '',
  adminSeedName: process.env.ADMIN_SEED_NAME?.trim() || 'CyberShield Admin',

  hibpApiKey: process.env.HIBP_API_KEY?.trim() || '',
  virusTotalApiKey: process.env.VIRUSTOTAL_API_KEY?.trim() || '',
  abuseIpDbApiKey: process.env.ABUSEIPDB_API_KEY?.trim() || '',
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  openAiApiKey: process.env.OPENAI_API_KEY?.trim() || '',
  openAiModel: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
  newsApiKey: process.env.NEWS_API_KEY?.trim() || '',

  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || '',
  googleCallbackUrl:
    process.env.GOOGLE_CALLBACK_URL?.trim() || 'http://localhost:5000/api/auth/google/callback',

  smtpHost: process.env.SMTP_HOST?.trim() || '',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER?.trim() || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM?.trim() || 'CYBERSHIELD <no-reply@cybershield.local>',
};

export function getIntegrationsStatus() {
  return {
    hibp: {
      configured: Boolean(env.hibpApiKey),
      name: 'Have I Been Pwned API v3',
      purpose: 'Email data breach lookups',
    },
    virustotal: {
      configured: Boolean(env.virusTotalApiKey),
      name: 'VirusTotal API v3',
      purpose: 'URL reputation, IP intelligence & file SHA-256 lookups',
    },
    abuseipdb: {
      configured: Boolean(env.abuseIpDbApiKey),
      name: 'AbuseIPDB API v2',
      purpose: 'IP threat reputation checks',
    },
    ai: {
      configured: Boolean(env.geminiApiKey || env.openAiApiKey),
      provider: env.geminiApiKey ? 'gemini' : env.openAiApiKey ? 'openai' : null,
      name: 'AI Phishing Analysis',
      purpose: 'Enhanced natural-language phishing explanations',
    },
    news: {
      configured: true,
      mode: env.newsApiKey ? 'newsapi+rss' : 'public-rss',
      name: 'Cybersecurity News Feeds',
      purpose: 'Live security advisories & breach news',
    },
    googleOAuth: {
      configured: Boolean(env.googleClientId && env.googleClientSecret),
      name: 'Google OAuth 2.0',
      purpose: 'Sign in with Google',
    },
    smtp: {
      configured: Boolean(env.smtpHost && env.smtpUser && env.smtpPass),
      name: 'SMTP Email Delivery',
      purpose: 'Verification & password reset emails',
    },
  };
}
