import { useState } from 'react';
import { Lock, Smartphone, Key, Fingerprint, FileKey2, ChevronDown, ChevronUp, CheckCircle2 } from 'lucide-react';
import { GlassCard, PageHeader, Button } from '../components/ui';
import { apiRequest } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type { User } from '../types';

const METHODS = [
  {
    icon: <Fingerprint className="w-5 h-5 text-emerald-400" />,
    title: 'Passkeys (Strongest Everyday Option)',
    strength: 'Phishing-Resistant',
    desc: 'Uses cryptographic key pairs synced to your device/password manager and unlocked with biometrics or PIN. Cannot be typed into a fake website.',
  },
  {
    icon: <Key className="w-5 h-5 text-cyan-400" />,
    title: 'Hardware Security Keys (FIDO2/WebAuthn)',
    strength: 'Maximum Security',
    desc: 'Physical USB/NFC keys (e.g., YubiKey, Titan) that verify the real domain origin. Ideal for email, banking, GitHub, and cloud admins.',
  },
  {
    icon: <Smartphone className="w-5 h-5 text-blue-400" />,
    title: 'Authenticator Apps (TOTP)',
    strength: 'Strong',
    desc: 'Apps like Ente Auth, Aegis, Bitwarden, Google Authenticator, or Microsoft Authenticator generate rotating 6-digit codes offline without SIM-swap risk.',
  },
  {
    icon: <FileKey2 className="w-5 h-5 text-purple-400" />,
    title: 'Backup / Recovery Codes',
    strength: 'Essential Safety Net',
    desc: 'One-time codes issued when enabling 2FA. Print or store them offline in an encrypted vault so you never lose access if your phone is lost.',
  },
];

const PLATFORMS = [
  {
    name: 'Google Account',
    steps: [
      'Open myaccount.google.com → Security.',
      'Select "2-Step Verification" and turn it on.',
      'Add a Passkey and an Authenticator app (avoid relying solely on SMS).',
      'Download and store your 10 Backup Codes offline.',
    ],
  },
  {
    name: 'GitHub',
    steps: [
      'Go to Settings → Password and authentication.',
      'Enable Two-factor authentication using an Authenticator app.',
      'Register a Passkey or hardware security key as an additional method.',
      'Save your recovery codes securely outside GitHub.',
    ],
  },
  {
    name: 'Microsoft / Outlook',
    steps: [
      'Visit account.microsoft.com/security → Advanced security options.',
      'Turn on Two-step verification.',
      'Add Microsoft Authenticator or another TOTP app + Passkey.',
      'Generate and record a recovery code.',
    ],
  },
  {
    name: 'Instagram & WhatsApp',
    steps: [
      'Instagram: Accounts Center → Password and security → Two-factor authentication → Authentication app.',
      'WhatsApp: Settings → Account → Two-step verification → Enable 6-digit PIN + recovery email.',
      'Never share any 6-digit verification code sent via SMS or chat.',
    ],
  },
  {
    name: 'Apple Account (iCloud)',
    steps: [
      'Open Settings → [Your Name] → Sign-In & Security → Two-Factor Authentication.',
      'Confirm trusted phone numbers and devices.',
      'Optionally add two Security Keys for hardware-backed protection.',
    ],
  },
];

export function TwoFactorGuide() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [saving, setSaving] = useState(false);

  const isCompleted = user?.completedRecommendations?.includes('enable-2fa') || false;

  const mark2faHabit = async () => {
    setSaving(true);
    try {
      const res = await apiRequest<{ user: User }>('/auth/recommendations', {
        method: 'POST',
        body: { recommendationId: 'enable-2fa', completed: !isCompleted },
      });
      setUser(res.user);
      toast.success(!isCompleted ? 'Marked 2FA habit complete — Security Score updated!' : 'Updated recommendation status.');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Two-Factor Authentication (2FA) Guide"
        description="Learn how authenticator apps, passkeys, security keys, and backup codes protect accounts even if passwords leak."
        icon={<Lock className="w-5 h-5" />}
        actions={
          <Button variant={isCompleted ? 'secondary' : 'primary'} size="sm" loading={saving} onClick={mark2faHabit}>
            <CheckCircle2 className="w-4 h-4" />
            {isCompleted ? '2FA Enabled (Completed)' : 'Mark 2FA Enabled'}
          </Button>
        }
      />

      <GlassCard className="mb-5">
        <h2 className="text-base font-bold mb-2">What is Two-Factor Authentication?</h2>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--cs-text-muted)' }}>
          Two-Factor Authentication (2FA) adds a second proof of identity beyond your password: something you <strong>know</strong> (password), something you <strong>have</strong> (authenticator app, phone, security key), or something you <strong>are</strong> (biometric fingerprint/face unlock). Even if an attacker steals your password in a data breach, 2FA stops them from signing in.
        </p>
      </GlassCard>

      <div className="grid sm:grid-cols-2 gap-4 mb-6">
        {METHODS.map((m) => (
          <GlassCard key={m.title} interactive>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-500/10 border border-slate-500/20 flex items-center justify-center shrink-0">
                {m.icon}
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">{m.strength}</span>
                <h3 className="text-sm font-bold mt-0.5">{m.title}</h3>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--cs-text-muted)' }}>{m.desc}</p>
              </div>
            </div>
          </GlassCard>
        ))}
      </div>

      <GlassCard>
        <h2 className="text-sm font-bold mb-3">Step-by-Step Platform Setup Guides</h2>
        <div className="space-y-2">
          {PLATFORMS.map((p, idx) => (
            <div key={p.name} className="rounded-xl border border-slate-500/20 overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
                className="w-full px-4 py-3 flex items-center justify-between text-left font-semibold text-sm hover:bg-slate-500/5 cursor-pointer"
              >
                <span>{p.name}</span>
                {openIdx === idx ? <ChevronUp className="w-4 h-4 text-cyan-400" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {openIdx === idx && (
                <ol className="px-4 pb-4 space-y-1.5 text-xs list-decimal list-inside" style={{ color: 'var(--cs-text-muted)' }}>
                  {p.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              )}
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}
