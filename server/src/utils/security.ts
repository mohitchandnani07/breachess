import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/**
 * Checks whether an IPv4 or IPv6 address falls inside private, loopback, link-local,
 * multicast, metadata, or otherwise non-routable ranges.
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // Loopback 127.0.0.0/8
    if (a === 169 && b === 254) return true; // Link-local & cloud metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0 && parts[2] === 0) return true;
    if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
    if (a === 198 && b === 51 && parts[2] === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && parts[2] === 113) return true; // TEST-NET-3
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (family === 6) {
    const normalized = ip.toLowerCase();
    // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1
    const v4Mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (v4Mapped) return isPrivateOrReservedIp(v4Mapped[1]);
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (/^fe[89ab]/.test(normalized)) return true; // Link-local fe80::/10
    if (normalized.startsWith('ff')) return true; // Multicast
    if (normalized.startsWith('2001:db8')) return true; // Documentation
    return false;
  }

  return true;
}

export function classifyIpRange(ip: string): string {
  const family = net.isIP(ip);
  if (family === 4) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 127) return 'Loopback';
    if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) {
      return 'Private (RFC 1918)';
    }
    if (a === 169 && b === 254) return 'Link-Local / Metadata';
    if (a === 100 && b >= 64 && b <= 127) return 'Carrier-Grade NAT';
    if (a >= 224 && a <= 239) return 'Multicast';
    if (a === 0 || a >= 240) return 'Reserved';
    return 'Public Routable IPv4';
  }
  if (family === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1') return 'Loopback';
    if (lower.startsWith('fc') || lower.startsWith('fd')) return 'Unique Local (Private IPv6)';
    if (/^fe[89ab]/.test(lower)) return 'Link-Local IPv6';
    if (lower.startsWith('ff')) return 'Multicast IPv6';
    if (lower.startsWith('2001:db8')) return 'Documentation Range';
    return 'Public Routable IPv6';
  }
  return 'Invalid';
}

export function normalizeDomain(input: string): string | null {
  let clean = input.trim().toLowerCase();
  if (!clean) return null;
  // Strip protocol if user pasted full URL
  try {
    if (clean.includes('://')) {
      clean = new URL(clean).hostname;
    } else {
      clean = clean.split('/')[0].split('?')[0].split('#')[0].split(':')[0];
    }
  } catch {
    return null;
  }
  clean = clean.replace(/\.$/, '');
  if (!clean || clean.length > 253) return null;
  if (clean === 'localhost' || clean.endsWith('.local') || clean.endsWith('.internal')) return null;
  if (net.isIP(clean)) return null;
  const domainRegex = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  return domainRegex.test(clean) ? clean : null;
}

export async function assertSafePublicUrl(rawUrl: string): Promise<{
  url: URL;
  resolvedIps: string[];
}> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format. Include http:// or https://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are permitted.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are blocked for security.');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.home.arpa')
  ) {
    throw new Error('Target host is blocked by SSRF protection (internal or loopback address).');
  }

  // Literal IP check
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Target IP is private, loopback, or reserved and blocked by SSRF protection.');
    }
    return { url: parsed, resolvedIps: [hostname] };
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error(`Could not resolve hostname "${hostname}". Verify the domain exists.`);
  }

  if (!addresses.length) {
    throw new Error(`Hostname "${hostname}" resolved to no IP addresses.`);
  }

  for (const addr of addresses) {
    if (isPrivateOrReservedIp(addr.address)) {
      throw new Error(
        `Target host "${hostname}" resolved to a private or reserved IP address and was blocked by SSRF protection.`
      );
    }
  }

  return {
    url: parsed,
    resolvedIps: Array.from(new Set(addresses.map((a) => a.address))),
  };
}

export async function safeFetchWithRedirects(
  rawUrl: string,
  options?: { method?: 'GET' | 'HEAD'; maxRedirects?: number; timeoutMs?: number }
): Promise<{
  finalUrl: string;
  status: number;
  headers: Headers;
  redirectChain: Array<{ url: string; status: number }>;
  resolvedIps: string[];
}> {
  const maxRedirects = options?.maxRedirects ?? 3;
  const timeoutMs = options?.timeoutMs ?? 8000;
  const method = options?.method ?? 'GET';
  const redirectChain: Array<{ url: string; status: number }> = [];

  let currentUrl = rawUrl;
  let lastResolvedIps: string[] = [];

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const { url, resolvedIps } = await assertSafePublicUrl(currentUrl);
    lastResolvedIps = resolvedIps;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url.toString(), {
        method,
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'CYBERSHIELD-SecurityScanner/1.0 (+https://cybershield.app)',
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.5',
        },
      });

      // Immediately cancel body so we never buffer or execute remote content
      if (response.body) {
        response.body.cancel().catch(() => {});
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        redirectChain.push({ url: url.toString(), status: response.status });
        if (!location || hop === maxRedirects) {
          return {
            finalUrl: url.toString(),
            status: response.status,
            headers: response.headers,
            redirectChain,
            resolvedIps: lastResolvedIps,
          };
        }
        currentUrl = new URL(location, url).toString();
        continue;
      }

      return {
        finalUrl: url.toString(),
        status: response.status,
        headers: response.headers,
        redirectChain,
        resolvedIps: lastResolvedIps,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Exceeded maximum safe redirect limit.');
}

const SUSPICIOUS_TLDS = [
  '.zip',
  '.mov',
  '.xyz',
  '.top',
  '.gq',
  '.ml',
  '.cf',
  '.tk',
  '.ga',
  '.click',
  '.work',
  '.support',
  '.rest',
  '.loan',
  '.country',
  '.kim',
];

const URL_SHORTENERS = [
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'buff.ly',
  'rb.gy',
  'cutt.ly',
  'shorturl.at',
];

const BRAND_IMPERSONATION_WORDS = [
  'paypal',
  'microsoft',
  'apple',
  'google',
  'amazon',
  'netflix',
  'bank',
  'chase',
  'wellsfargo',
  'coinbase',
  'binance',
  'metamask',
  'instagram',
  'facebook',
  'whatsapp',
  'linkedin',
  'dropbox',
  'docusign',
];

export interface UrlHeuristicResult {
  score: number; // 0 = clean, 100 = very suspicious
  findings: Array<{ severity: 'info' | 'warning' | 'danger'; title: string; description: string }>;
}

export function analyzeUrlHeuristics(rawUrl: string): UrlHeuristicResult {
  const findings: UrlHeuristicResult['findings'] = [];
  let score = 0;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      score: 60,
      findings: [{ severity: 'danger', title: 'Malformed URL', description: 'URL could not be parsed cleanly.' }],
    };
  }

  const host = parsed.hostname.toLowerCase();
  const full = parsed.toString().toLowerCase();

  if (parsed.protocol === 'http:') {
    score += 20;
    findings.push({
      severity: 'warning',
      title: 'Unencrypted HTTP connection',
      description: 'The URL does not use HTTPS, exposing traffic to interception or tampering.',
    });
  }

  if (net.isIP(host.replace(/^\[|\]$/g, ''))) {
    score += 28;
    findings.push({
      severity: 'danger',
      title: 'Raw IP address used instead of domain',
      description: 'Phishing and malware links frequently use IP addresses to obscure their identity.',
    });
  }

  if (host.includes('xn--')) {
    score += 25;
    findings.push({
      severity: 'danger',
      title: 'Punycode / IDN homograph indicator',
      description: 'Hostname contains "xn--" which can disguise visually similar characters from legitimate domains.',
    });
  }

  if (URL_SHORTENERS.some((s) => host === s || host.endsWith(`.${s}`))) {
    score += 18;
    findings.push({
      severity: 'warning',
      title: 'Shortened URL detected',
      description: 'URL shorteners mask the true destination until followed.',
    });
  }

  if (SUSPICIOUS_TLDS.some((tld) => host.endsWith(tld))) {
    score += 15;
    findings.push({
      severity: 'warning',
      title: 'Frequently abused top-level domain',
      description: `The domain uses a TLD (${host.slice(host.lastIndexOf('.'))}) commonly seen in spam or phishing campaigns.`,
    });
  }

  if (parsed.pathname.length + parsed.search.length > 140) {
    score += 10;
    findings.push({
      severity: 'warning',
      title: 'Unusually long URL path or query string',
      description: 'Long URLs can conceal redirects or tracking tokens.',
    });
  }

  const subdomainCount = host.split('.').length - 2;
  if (subdomainCount >= 3) {
    score += 16;
    findings.push({
      severity: 'warning',
      title: 'Excessive subdomains',
      description: `Detected ${subdomainCount} subdomains; attackers sometimes nest trusted brand names in subdomains.`,
    });
  }

  if (parsed.username || parsed.password || full.includes('@')) {
    score += 25;
    findings.push({
      severity: 'danger',
      title: '"@" symbol present in URL',
      description: 'Attackers use "@" to make the first portion look like a legitimate domain while routing elsewhere.',
    });
  }

  if (
    parsed.port &&
    parsed.port !== '80' &&
    parsed.port !== '443'
  ) {
    score += 12;
    findings.push({
      severity: 'warning',
      title: `Non-standard port (${parsed.port})`,
      description: 'Legitimate consumer web services typically operate on ports 80 or 443.',
    });
  }

  const suspiciousWords = ['login', 'verify', 'secure', 'update', 'signin', 'account', 'suspend', 'wallet', 'bonus', 'claim'];
  const matchedWords = suspiciousWords.filter((w) => parsed.pathname.toLowerCase().includes(w) || host.includes(w));
  if (matchedWords.length >= 2) {
    score += 18;
    findings.push({
      severity: 'warning',
      title: 'Credential-harvesting keywords',
      description: `Found multiple sensitive keywords in URL: ${matchedWords.join(', ')}.`,
    });
  }

  const matchedBrands = BRAND_IMPERSONATION_WORDS.filter((b) => host.includes(b));
  if (matchedBrands.length > 0 && subdomainCount >= 1) {
    // Check if brand is not the registrable base domain
    const labels = host.split('.');
    const baseLabel = labels.length >= 2 ? labels[labels.length - 2] : host;
    const isSubdomainImpersonation = matchedBrands.some((b) => !baseLabel.includes(b));
    if (isSubdomainImpersonation) {
      score += 28;
      findings.push({
        severity: 'danger',
        title: 'Possible brand impersonation in subdomain',
        description: `Brand keyword(s) (${matchedBrands.join(', ')}) appear outside the main registered domain "${baseLabel}".`,
      });
    }
  }

  return {
    score: Math.min(100, score),
    findings,
  };
}

export interface PhishingAnalysisResult {
  riskScore: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  indicators: Array<{ category: string; severity: 'info' | 'warning' | 'danger'; title: string; evidence: string }>;
  extractedUrls: string[];
  explanation: string;
  recommendations: string[];
}

export function analyzePhishingRuleBased(input: {
  sender?: string;
  subject?: string;
  body: string;
}): PhishingAnalysisResult {
  const sender = (input.sender || '').trim();
  const subject = (input.subject || '').trim();
  const body = input.body.trim();
  const combined = `${sender}\n${subject}\n${body}`.toLowerCase();

  const indicators: PhishingAnalysisResult['indicators'] = [];
  let score = 0;

  // Extract URLs
  const urlMatches = body.match(/https?:\/\/[^\s<>"')]+/gi) || [];
  const extractedUrls = Array.from(new Set(urlMatches)).slice(0, 15);

  // 1. Urgency & fear language
  const urgencyPatterns = [
    /urgent/i,
    /immediately/i,
    /within\s+\d+\s+(hour|hours|hr|hrs|minute|minutes)/i,
    /account\s+(has been|will be)\s+(suspended|locked|terminated|closed|disabled)/i,
    /final\s+(warning|notice)/i,
    /act\s+now/i,
    /unauthorized\s+(access|activity|login|transaction)/i,
    /limited\s+time/i,
  ];
  const urgencyHits = urgencyPatterns.filter((rx) => rx.test(combined));
  if (urgencyHits.length > 0) {
    const pts = Math.min(24, 10 + urgencyHits.length * 5);
    score += pts;
    indicators.push({
      category: 'Urgency & Pressure',
      severity: urgencyHits.length >= 2 ? 'danger' : 'warning',
      title: 'High-pressure or urgent language detected',
      evidence: `Matched ${urgencyHits.length} urgency/threat pattern(s) commonly used to rush victims past careful verification.`,
    });
  }

  // 2. Credential / login requests
  const loginPatterns = [
    /verify\s+your\s+(account|identity|email|password|login)/i,
    /confirm\s+your\s+(password|credentials|account)/i,
    /reset\s+your\s+password\s+(now|here|immediately)/i,
    /sign\s*in\s+(to\s+avoid|to\s+restore|below|here)/i,
    /click\s+(here|below|the\s+link)\s+to\s+(verify|login|unlock|confirm|claim)/i,
  ];
  const loginHits = loginPatterns.filter((rx) => rx.test(combined));
  if (loginHits.length > 0) {
    score += Math.min(26, 12 + loginHits.length * 6);
    indicators.push({
      category: 'Fake Login Request',
      severity: 'danger',
      title: 'Direct request to verify credentials or sign in via link',
      evidence: `Matched ${loginHits.length} credential-verification phrase(s).`,
    });
  }

  // 3. Requests for sensitive information
  const sensitivePatterns = [
    /social\s+security|ssn/i,
    /credit\s+card|debit\s+card|cvv|card\s+number|bank\s+account|routing\s+number/i,
    /one[- ]time\s+(password|code)|otp|verification\s+code|2fa\s+code/i,
    /seed\s+phrase|recovery\s+phrase|private\s+key/i,
    /gift\s+card|wire\s+transfer|crypto|bitcoin|usdt/i,
  ];
  const sensitiveHits = sensitivePatterns.filter((rx) => rx.test(combined));
  if (sensitiveHits.length > 0) {
    score += Math.min(30, 18 + sensitiveHits.length * 6);
    indicators.push({
      category: 'Sensitive Data Request',
      severity: 'danger',
      title: 'Requests sensitive financial, identity, or authentication secrets',
      evidence: `Detected ${sensitiveHits.length} high-risk request category(ies) (e.g. OTP, card, SSN, seed phrase, or gift card).`,
    });
  }

  // 4. Social engineering / prize / generic greeting
  const socialPatterns = [
    /dear\s+(customer|user|valued\s+member|account\s+holder|sir\/madam)/i,
    /you\s+(have\s+)?won|lottery|congratulations!|claim\s+your\s+(prize|reward|refund|bonus)/i,
    /tax\s+refund|irs\s+notice|package\s+delivery\s+failed|customs\s+fee/i,
    /keep\s+this\s+confidential|do\s+not\s+share\s+this\s+with\s+anyone/i,
  ];
  const socialHits = socialPatterns.filter((rx) => rx.test(combined));
  if (socialHits.length > 0) {
    score += Math.min(18, socialHits.length * 8);
    indicators.push({
      category: 'Social Engineering',
      severity: 'warning',
      title: 'Common social engineering cues detected',
      evidence: `Found ${socialHits.length} generic greeting, lure, or secrecy cue(s).`,
    });
  }

  // 5. Sender analysis & impersonation
  if (sender) {
    const senderLower = sender.toLowerCase();
    const emailMatch = senderLower.match(/([a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,}))/);
    const senderDomain = emailMatch?.[2] || '';
    const freeMailDomains = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'proton.me', 'aol.com', 'yandex.com', 'mail.com'];
    const mentionedBrand = BRAND_IMPERSONATION_WORDS.find(
      (b) => senderLower.includes(b) || subject.toLowerCase().includes(b) || body.toLowerCase().includes(b)
    );
    if (mentionedBrand && senderDomain && freeMailDomains.includes(senderDomain)) {
      score += 24;
      indicators.push({
        category: 'Sender Impersonation',
        severity: 'danger',
        title: `Free email domain used while referencing "${mentionedBrand}"`,
        evidence: `Sender domain "${senderDomain}" does not belong to an official ${mentionedBrand} corporate domain.`,
      });
    } else if (senderDomain && SUSPICIOUS_TLDS.some((tld) => senderDomain.endsWith(tld))) {
      score += 18;
      indicators.push({
        category: 'Suspicious Sender',
        severity: 'warning',
        title: 'Sender uses a high-risk top-level domain',
        evidence: `Sender domain "${senderDomain}" ends with a TLD frequently used in phishing.`,
      });
    } else if (senderDomain && senderDomain.includes('xn--')) {
      score += 22;
      indicators.push({
        category: 'Sender Impersonation',
        severity: 'danger',
        title: 'Sender domain uses Punycode (homograph risk)',
        evidence: `Sender domain "${senderDomain}" contains "xn--".`,
      });
    }

    if (senderDomain && /\d{2,}|-support|-secure|-verify|-alert/.test(senderDomain)) {
      score += 12;
      indicators.push({
        category: 'Suspicious Sender',
        severity: 'warning',
        title: 'Lookalike sender domain naming pattern',
        evidence: `Sender domain "${senderDomain}" contains suspicious hyphenated or numeric patterns.`,
      });
    }
  }

  // 6. Embedded URL heuristics
  let worstUrlScore = 0;
  for (const u of extractedUrls) {
    const res = analyzeUrlHeuristics(u);
    if (res.score > worstUrlScore) worstUrlScore = res.score;
    if (res.score >= 25) {
      indicators.push({
        category: 'Suspicious Link',
        severity: res.score >= 50 ? 'danger' : 'warning',
        title: `Suspicious embedded URL (heuristic ${res.score}/100)`,
        evidence: `${u.slice(0, 100)} — ${res.findings.map((f) => f.title).slice(0, 2).join('; ')}`,
      });
    }
  }
  if (worstUrlScore >= 25) {
    score += Math.min(28, Math.round(worstUrlScore * 0.4));
  }

  // 7. Excessive punctuation / all-caps urgency
  if (/!{3,}/.test(body) || (subject && subject.length > 10 && subject === subject.toUpperCase())) {
    score += 6;
    indicators.push({
      category: 'Formatting Signal',
      severity: 'info',
      title: 'Aggressive formatting (excessive punctuation or ALL CAPS)',
      evidence: 'Legitimate transactional messages usually avoid shouting subject lines or repeated exclamation marks.',
    });
  }

  const finalScore = Math.min(100, score);
  const riskLevel: PhishingAnalysisResult['riskLevel'] =
    finalScore >= 70 ? 'critical' : finalScore >= 45 ? 'high' : finalScore >= 22 ? 'medium' : 'low';

  const explanation =
    indicators.length === 0
      ? 'No strong automated phishing indicators were detected in the supplied text. Always verify the sender independently before clicking links or sharing information.'
      : `Detected ${indicators.length} potential phishing indicator(s) yielding a risk score of ${finalScore}/100 (${riskLevel.toUpperCase()}). ${
          riskLevel === 'critical' || riskLevel === 'high'
            ? 'Treat this message as likely phishing until verified out-of-band.'
            : 'Exercise caution and confirm authenticity via an official channel.'
        }`;

  const recommendations = [
    'Do not click links or download attachments inside unexpected messages.',
    'Navigate directly to the official website or app by typing the address manually.',
    'Never share passwords, OTP/2FA codes, card details, or seed phrases via email.',
    'Contact the sender using a known, independently verified phone number or email address.',
    'Report suspected phishing to your email provider and delete the message.',
  ];

  return {
    riskScore: finalScore,
    riskLevel,
    indicators,
    extractedUrls,
    explanation,
    recommendations,
  };
}
