import { Link, Navigate } from 'react-router-dom';
import {
  ShieldCheck,
  MailWarning,
  KeyRound,
  MessageSquareWarning,
  Link2,
  Globe,
  FileSearch,
  QrCode,
  Award,
  ArrowRight,
  Lock,
  Smartphone,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { Button, GlassCard } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { Moon, Sun } from 'lucide-react';

const FEATURES = [
  { icon: <MailWarning className="w-5 h-5" />, title: 'Email Breach Checker', desc: 'Multi-email Have I Been Pwned API v3 integration with honest SAFE / BREACH / UNAVAILABLE verdicts.' },
  { icon: <KeyRound className="w-5 h-5" />, title: 'Local Password Lab', desc: 'Strength analyzer, CSPRNG generator, passphrases, and reuse audit — 100% in-browser, never transmitted.' },
  { icon: <MessageSquareWarning className="w-5 h-5" />, title: 'Phishing Email Detector', desc: 'Rule-based social engineering scanner with optional Gemini/OpenAI explanations.' },
  { icon: <Link2 className="w-5 h-5" />, title: 'URL & QR Safety', desc: 'SSRF-guarded redirect tracing, VirusTotal lookups, and local QR code payload decoding.' },
  { icon: <Globe className="w-5 h-5" />, title: 'Website, SSL & DNS Suite', desc: 'Security headers, cookie flags, TLS certificate validity, SPF, DMARC & DKIM checks.' },
  { icon: <FileSearch className="w-5 h-5" />, title: 'File & IP Threat Intel', desc: 'In-memory SHA-256 hashing with VirusTotal lookup and IPv4/IPv6 reputation checks.' },
  { icon: <Award className="w-5 h-5" />, title: 'Real Security Score', desc: 'Honest 0–100 scoring engine that never marks unscanned categories as safe.' },
  { icon: <QrCode className="w-5 h-5" />, title: 'Reports, Quiz & News', desc: 'Downloadable PDF reports, interactive awareness quiz with certificate, and live advisory feeds.' },
];

export function Landing() {
  const { user, loading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  if (!loading && user) return <Navigate to="/dashboard" replace />;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-20 border-b px-4 sm:px-8 h-16 flex items-center justify-between" style={{ background: 'var(--cs-surface)', borderColor: 'var(--cs-border)', backdropFilter: 'blur(14px)' }}>
        <BrandLogo size="sm" subtitle="AI Defense Platform" />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl hover:bg-slate-500/15 cursor-pointer"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
          </button>
          <Link to="/login">
            <Button variant="ghost" size="sm">Sign In</Button>
          </Link>
          <Link to="/register">
            <Button size="sm">Get Started</Button>
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-8 py-14 sm:py-20 w-full">
        <div className="text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1 text-xs font-semibold text-cyan-400 mb-6">
            <ShieldCheck className="w-3.5 h-3.5" />
            Zero-Fake-Results Cybersecurity & Privacy SaaS
          </div>
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.1]">
            Protect Your Digital Life with{' '}
            <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent">
              CYBERSHIELD
            </span>
          </h1>
          <p className="mt-5 text-base sm:text-lg leading-relaxed" style={{ color: 'var(--cs-text-muted)' }}>
            Real breach monitoring, local-only password auditing, phishing analysis, SSRF-protected URL/website/SSL/DNS scanners, live security advisories, and downloadable PDF reports — installable on mobile as a PWA.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link to="/register">
              <Button size="lg">
                Create Free Account
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <Link to="/login">
              <Button variant="secondary" size="lg">Sign In to Dashboard</Button>
            </Link>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-5 text-xs" style={{ color: 'var(--cs-text-subtle)' }}>
            <span className="flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-emerald-400" /> Passwords never leave your browser</span>
            <span className="flex items-center gap-1.5"><Smartphone className="w-3.5 h-3.5 text-cyan-400" /> Mobile-first PWA</span>
            <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-purple-400" /> SSRF-protected backend</span>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-16">
          {FEATURES.map((f) => (
            <GlassCard key={f.title} interactive>
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400 mb-3">
                {f.icon}
              </div>
              <h3 className="font-semibold text-sm">{f.title}</h3>
              <p className="text-xs mt-1.5 leading-relaxed" style={{ color: 'var(--cs-text-muted)' }}>
                {f.desc}
              </p>
            </GlassCard>
          ))}
        </div>
      </main>

      <footer className="border-t py-6 px-4 text-center text-xs" style={{ borderColor: 'var(--cs-border)', color: 'var(--cs-text-subtle)' }}>
        CYBERSHIELD — AI-Powered Cybersecurity &amp; Digital Privacy Protection Platform. Built with React, Vite, Express, TypeScript &amp; MongoDB/Mongoose.
      </footer>
    </div>
  );
}
