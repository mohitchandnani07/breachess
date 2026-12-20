import { useEffect, useMemo, useState } from 'react';
import { GraduationCap, Clock, Award, CheckCircle2, XCircle, Printer, RotateCcw } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Button, GlassCard, PageHeader } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

type Difficulty = 'beginner' | 'intermediate' | 'advanced';

interface Question {
  topic: string;
  difficulty: Difficulty;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const QUESTION_BANK: Question[] = [
  {
    topic: 'Phishing',
    difficulty: 'beginner',
    prompt: 'You receive an urgent email saying your bank account will be locked in 2 hours unless you click a link to verify your password. What should you do?',
    options: ['Click the link and sign in quickly', 'Reply asking for proof', 'Ignore the link and open your bank app or type the official URL directly', 'Forward it to friends to check'],
    correctIndex: 2,
    explanation: 'Urgency and unexpected login links are classic phishing tactics. Always verify independently via the official site or app.',
  },
  {
    topic: 'Phishing',
    difficulty: 'intermediate',
    prompt: 'Which sender address is most likely a brand-impersonation phishing attempt for PayPal?',
    options: ['service@paypal.com', 'security@paypal-verify-alert.xyz', 'noreply@intl.paypal.com', 'billing@paypal.co.uk'],
    correctIndex: 1,
    explanation: 'Attackers place trusted brand names inside lookalike domains with suspicious TLDs like ".xyz".',
  },
  {
    topic: 'Phishing',
    difficulty: 'advanced',
    prompt: 'What is a Punycode / IDN homograph attack in phishing links?',
    options: ['Encrypting emails with HTTPS', 'Using visually similar Unicode characters (encoded as xn--) to spoof a real domain', 'Sending oversized attachments', 'Using IPv6 addresses for websites'],
    correctIndex: 1,
    explanation: 'Homograph attacks replace Latin letters with lookalike Cyrillic/Greek characters, appearing in DNS as "xn--" prefixes.',
  },
  {
    topic: 'Password Security',
    difficulty: 'beginner',
    prompt: 'Which password habit offers the strongest everyday protection?',
    options: ['Using one complex password everywhere', 'Adding "2026!" to your birth year', 'Using a unique, long password per site stored in a password manager', 'Changing the same password by one number each month'],
    correctIndex: 2,
    explanation: 'Unique passwords stop credential stuffing when a single service suffers a breach.',
  },
  {
    topic: 'Password Security',
    difficulty: 'intermediate',
    prompt: 'Why is a 5-word random passphrase often stronger than an 8-character password with symbols?',
    options: ['It looks nicer', 'Length dramatically increases entropy and total combinations against brute-force guessing', 'Symbols are ignored by servers', 'Computers cannot crack hyphens'],
    correctIndex: 1,
    explanation: 'Entropy scales with length and randomness; longer random passphrases resist offline cracking far better than short leet-speak.',
  },
  {
    topic: 'Password Security',
    difficulty: 'advanced',
    prompt: 'Which password hashing approach best slows offline cracking after a database breach?',
    options: ['Unsalted SHA-256', 'MD5 with uppercase conversion', 'Memory-hard slow algorithms like Argon2id or bcrypt with per-user salts', 'Base64 encoding'],
    correctIndex: 2,
    explanation: 'Argon2id and bcrypt are intentionally slow and salted, drastically raising attacker GPU cracking cost.',
  },
  {
    topic: 'Online Fraud',
    difficulty: 'beginner',
    prompt: 'A caller claiming to be from tech support asks for the 6-digit OTP sent to your phone to "cancel a fake charge." What should you do?',
    options: ['Read the OTP immediately', 'Hang up — legitimate support never asks for OTP/2FA codes', 'Share only the first 3 digits', 'Install their remote-access app'],
    correctIndex: 1,
    explanation: 'Sharing an OTP lets fraudsters bypass 2FA and authorize logins or financial transfers.',
  },
  {
    topic: 'Online Fraud',
    difficulty: 'intermediate',
    prompt: 'Why should you be cautious when scanning unexpected QR codes ("quishing") in parking lots or emails?',
    options: ['QR codes drain phone batteries', 'QR codes can hide malicious payment or phishing URLs until decoded', 'Cameras automatically get viruses', 'QR codes only work on Wi-Fi'],
    correctIndex: 1,
    explanation: 'Always preview the decoded URL inside a QR scanner before visiting or paying.',
  },
  {
    topic: 'Social Engineering',
    difficulty: 'beginner',
    prompt: 'An attacker pretends to be an IT technician to trick an employee into resetting MFA. What is this called?',
    options: ['Encryption', 'Pretexting', 'Load balancing', 'DNS caching'],
    correctIndex: 1,
    explanation: 'Pretexting relies on inventing a plausible story (pretext) to manipulate people into granting access or sharing secrets.',
  },
  {
    topic: 'Social Engineering',
    difficulty: 'intermediate',
    prompt: 'What is Business Email Compromise (BEC)?',
    options: ['Installing antivirus software', 'Impersonating an executive or vendor to redirect invoices or wire transfers', 'Encrypting laptop hard drives', 'Backing up email folders'],
    correctIndex: 1,
    explanation: 'BEC exploits trust and authority rather than malware links, so out-of-band phone verification is essential for payment changes.',
  },
  {
    topic: 'Data Privacy',
    difficulty: 'beginner',
    prompt: 'What is the safest approach when connecting to public airport or cafe Wi-Fi?',
    options: ['Disable device locks', 'Stick to HTTPS sites, avoid sensitive banking without a trusted VPN, and turn off auto-connect', 'Share files openly on local network', 'Click every pop-up asking to install a certificate'],
    correctIndex: 1,
    explanation: 'HTTPS protects content in transit, and a reputable VPN adds network-layer privacy on untrusted Wi-Fi.',
  },
  {
    topic: 'Data Privacy',
    difficulty: 'intermediate',
    prompt: 'Why should apps follow the principle of least privilege?',
    options: ['To show more ads', 'To minimize damage if an account, token, or app is compromised', 'To slow down downloads', 'To disable encryption'],
    correctIndex: 1,
    explanation: 'Granting only necessary permissions reduces the blast radius of any breach or malicious update.',
  },
  {
    topic: 'Malware Awareness',
    difficulty: 'beginner',
    prompt: 'Which email attachment type carries the highest immediate malware execution risk on Windows?',
    options: ['Plain .txt note', 'Uncompressed .png photo', 'Unexpected .exe, .scr, .bat, or macro-enabled .docm file', 'Simple .csv table opened in Notepad'],
    correctIndex: 2,
    explanation: 'Executables, scripts, and macro-enabled documents can run code directly when opened.',
  },
  {
    topic: 'Malware Awareness',
    difficulty: 'advanced',
    prompt: 'What is the primary defense that guarantees recovery from ransomware attacks?',
    options: ['Paying the ransom quickly', 'Maintaining regular offline/immutable backups and testing restores', 'Hiding file extensions', 'Disabling OS updates'],
    correctIndex: 1,
    explanation: 'Offline, immutable (3-2-1) backups let organizations recover cleanly without funding attackers.',
  },
];

const TOPICS = ['All Topics', 'Phishing', 'Password Security', 'Online Fraud', 'Social Engineering', 'Data Privacy', 'Malware Awareness'];

export function QuizPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [topic, setTopic] = useState('All Topics');
  const [difficulty, setDifficulty] = useState<Difficulty>('beginner');
  const [timerEnabled, setTimerEnabled] = useState(true);

  const [started, setStarted] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Array<{ q: Question; picked: number; ok: boolean }>>([]);
  const [elapsed, setElapsed] = useState(0);
  const [finished, setFinished] = useState(false);
  const [history, setHistory] = useState<Array<any>>([]);

  const filteredPool = useMemo(() => {
    const byTopic = topic === 'All Topics' ? QUESTION_BANK : QUESTION_BANK.filter((q) => q.topic === topic);
    const byDiff = byTopic.filter((q) => q.difficulty === difficulty);
    return byDiff.length >= 3 ? byDiff : byTopic;
  }, [topic, difficulty]);

  useEffect(() => {
    apiRequest<{ attempts: any[] }>('/quiz/attempts')
      .then((res) => setHistory(res.attempts || []))
      .catch(() => {});
  }, [finished]);

  useEffect(() => {
    if (!started || finished || !timerEnabled) return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [started, finished, timerEnabled]);

  const startQuiz = () => {
    const shuffled = [...filteredPool].sort(() => Math.random() - 0.5).slice(0, 6);
    setQuestions(shuffled);
    setIndex(0);
    setSelected(null);
    setAnswers([]);
    setElapsed(0);
    setFinished(false);
    setStarted(true);
  };

  const submitAnswer = async () => {
    if (selected === null) return;
    const current = questions[index];
    const ok = selected === current.correctIndex;
    const nextAnswers = [...answers, { q: current, picked: selected, ok }];
    setAnswers(nextAnswers);

    if (index + 1 >= questions.length) {
      setFinished(true);
      const correctCount = nextAnswers.filter((a) => a.ok).length;
      try {
        await apiRequest('/quiz/attempts', {
          method: 'POST',
          body: {
            topic,
            difficulty,
            totalQuestions: questions.length,
            correctAnswers: correctCount,
            durationSeconds: elapsed,
          },
        });
        toast.success('Quiz result saved to your profile.');
      } catch {
        // non-blocking
      }
    }
  };

  const nextQuestion = () => {
    setIndex((i) => i + 1);
    setSelected(null);
  };

  const currentAnswer = answers[index];
  const scoreCount = answers.filter((a) => a.ok).length;
  const percentage = questions.length ? Math.round((scoreCount / questions.length) * 100) : 0;

  return (
    <div>
      <PageHeader
        title="Cybersecurity Awareness Quiz"
        description="Test your skills across phishing, passwords, online fraud, social engineering, privacy, and malware."
        icon={<GraduationCap className="w-5 h-5" />}
      />

      {!started && (
        <div className="grid lg:grid-cols-3 gap-5">
          <GlassCard className="lg:col-span-2 space-y-4">
            <h2 className="text-base font-bold">Configure Your Quiz</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold block mb-1.5">Topic</label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full rounded-xl border border-slate-500/25 bg-slate-500/5 px-3 py-2.5 text-sm outline-none focus:border-cyan-400"
                >
                  {TOPICS.map((t) => <option key={t} value={t} className="bg-slate-900">{t}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1.5">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                  className="w-full rounded-xl border border-slate-500/25 bg-slate-500/5 px-3 py-2.5 text-sm outline-none focus:border-cyan-400"
                >
                  <option value="beginner" className="bg-slate-900">Beginner</option>
                  <option value="intermediate" className="bg-slate-900">Intermediate</option>
                  <option value="advanced" className="bg-slate-900">Advanced</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={timerEnabled} onChange={(e) => setTimerEnabled(e.target.checked)} className="accent-cyan-400" />
              <Clock className="w-3.5 h-3.5 text-cyan-400" /> Enable elapsed timer
            </label>
            <Button onClick={startQuiz} size="lg">
              Start Quiz ({Math.min(6, filteredPool.length)} Questions)
            </Button>
          </GlassCard>

          <GlassCard>
            <h3 className="text-sm font-bold mb-3">Your Past Attempts</h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-400">No attempts recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {history.slice(0, 8).map((h) => (
                  <div key={h.id} className="p-2.5 rounded-xl bg-slate-500/10 text-xs flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{h.topic}</div>
                      <div className="text-[11px] text-slate-400">{h.difficulty} · {new Date(h.createdAt).toLocaleDateString()}</div>
                    </div>
                    <span className={`font-bold ${h.passed ? 'text-emerald-400' : 'text-amber-400'}`}>{h.percentage}%</span>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      )}

      {started && !finished && questions[index] && (
        <GlassCard className="max-w-3xl mx-auto space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Question {index + 1} of {questions.length} · <strong className="text-cyan-400">{questions[index].topic}</strong></span>
            {timerEnabled && <span className="font-mono inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {elapsed}s</span>}
          </div>
          <div className="w-full h-2 rounded-full bg-slate-500/20 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-cyan-400 to-purple-500 transition-all" style={{ width: `${((index + 1) / questions.length) * 100}%` }} />
          </div>
          <h2 className="text-base sm:text-lg font-bold leading-snug">{questions[index].prompt}</h2>
          <div className="space-y-2.5">
            {questions[index].options.map((opt, idx) => {
              const locked = Boolean(currentAnswer);
              const isCorrect = idx === questions[index].correctIndex;
              const isPicked = selected === idx;
              let cls = 'border-slate-500/25 hover:border-cyan-400/50 bg-slate-500/5';
              if (locked) {
                if (isCorrect) cls = 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200';
                else if (isPicked && !isCorrect) cls = 'border-red-500/60 bg-red-500/15 text-red-200';
              } else if (isPicked) {
                cls = 'border-cyan-400 bg-cyan-500/15';
              }
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={locked}
                  onClick={() => setSelected(idx)}
                  className={`w-full text-left p-3.5 rounded-xl border text-sm transition-all cursor-pointer flex items-center justify-between gap-2 ${cls}`}
                >
                  <span>{opt}</span>
                  {locked && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                  {locked && isPicked && !isCorrect && <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
                </button>
              );
            })}
          </div>
          {currentAnswer && (
            <div className="p-3.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-xs leading-relaxed">
              <strong className={currentAnswer.ok ? 'text-emerald-400' : 'text-amber-400'}>
                {currentAnswer.ok ? 'Correct! ' : 'Not quite. '}
              </strong>
              {questions[index].explanation}
            </div>
          )}
          <div className="flex justify-end gap-2">
            {!currentAnswer ? (
              <Button onClick={submitAnswer} disabled={selected === null}>Check Answer</Button>
            ) : (
              <Button onClick={nextQuestion}>{index + 1 >= questions.length ? 'View Result' : 'Next Question'}</Button>
            )}
          </div>
        </GlassCard>
      )}

      {finished && (
        <GlassCard className="max-w-2xl mx-auto text-center p-8 border-2 border-cyan-500/40 space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-cyan-500/20 to-purple-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
            <Award className="w-9 h-9" />
          </div>
          <div className="text-xs font-bold uppercase tracking-widest text-cyan-400">
            CYBERSHIELD Awareness Certificate
          </div>
          <h2 className="text-2xl font-extrabold">{user?.name || 'Cyber Defender'}</h2>
          <p className="text-sm" style={{ color: 'var(--cs-text-muted)' }}>
            Completed the <strong>{topic}</strong> ({difficulty}) cybersecurity assessment with a score of{' '}
            <strong className="text-cyan-400">{scoreCount}/{questions.length} ({percentage}%)</strong>
            {timerEnabled ? ` in ${elapsed}s.` : '.'}
          </p>
          <div className={`inline-block px-4 py-1.5 rounded-full text-xs font-bold border ${percentage >= 70 ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400' : 'border-amber-500/40 bg-amber-500/15 text-amber-400'}`}>
            {percentage >= 70 ? 'PASSED — EXCELLENT AWARENESS' : 'KEEP PRACTICING — RETRY FOR 70%+'}
          </div>
          <div className="text-[11px] text-slate-400">Issued {new Date().toLocaleDateString()}</div>
          <div className="flex flex-wrap justify-center gap-3 pt-2 no-print">
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="w-4 h-4" /> Print Certificate
            </Button>
            <Button onClick={() => setStarted(false)}>
              <RotateCcw className="w-4 h-4" /> Take Another Quiz
            </Button>
          </div>
        </GlassCard>
      )}
    </div>
  );
}
