// @ts-nocheck
import { Router } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../config/env.js';
import { db, type RiskLevel, type ScanRecord, type ScanStatus, type ScanType } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler, validateBody } from '../middleware/error.js';
import { scanLimiter } from '../middleware/rateLimit.js';
import {
  analyzePhishingRuleBased,
  analyzeUrlHeuristics,
  assertSafePublicUrl,
  classifyIpRange,
  isPrivateOrReservedIp,
  normalizeDomain,
  safeFetchWithRedirects,
  sha256Hex,
} from '../utils/security.js';
import { calculateSecurityScore } from '../utils/scoring.js';
import { streamSecurityReportPdf } from '../utils/pdf.js';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max, kept in memory only, never saved or executed
});

async function recordScanIfAllowed(
  userId: string,
  saveHistory: boolean,
  input: {
    type: ScanType;
    target: string;
    status: ScanStatus;
    riskLevel: RiskLevel;
    riskScore?: number | null;
    summary: string;
    details?: Record<string, unknown>;
    recommendations?: string[];
    source?: string;
  },
  notifyIfAlert = true
): Promise<ScanRecord | null> {
  if (!saveHistory) return null;
  const saved = await db.scans.create({ userId, ...input });
  if (notifyIfAlert && (input.status === 'danger' || input.status === 'warning')) {
    await db.notifications.create({
      userId,
      title: `${input.type.toUpperCase()} Alert: ${input.riskLevel.toUpperCase()} Risk`,
      message: `${input.target} — ${input.summary.slice(0, 220)}`,
      category: input.status === 'danger' ? 'alert' : 'warning',
      link: '/history',
    });
  }
  return saved;
}

// ==================================================
// 1. EMAIL DATA BREACH CHECKER (HIBP v3)
// Never reports SAFE if API key missing or call fails!
// ==================================================
router.post(
  '/breach',
  scanLimiter,
  validateBody(
    z.object({
      emails: z
        .array(z.string().trim().email('Enter valid email address(es).'))
        .min(1, 'Provide at least one email address.')
        .max(10, 'Maximum 10 email addresses per request.'),
    })
  ),
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    const uniqueEmails = Array.from(
      new Set((req.body.emails as string[]).map((e) => e.trim().toLowerCase()))
    );

    const results: Array<{
      email: string;
      verdict: 'SAFE' | 'BREACH DETECTED' | 'CHECK UNAVAILABLE';
      breachCount: number;
      breaches: Array<{
        name: string;
        title: string;
        domain: string;
        breachDate: string;
        pwnCount: number;
        dataClasses: string[];
        description: string;
        isVerified: boolean;
      }>;
      message: string;
      recommendations: string[];
      source: string;
    }> = [];

    for (const email of uniqueEmails) {
      if (!env.hibpApiKey) {
        const message =
          'Have I Been Pwned API key (HIBP_API_KEY) is not configured on the server. Status cannot be confirmed as SAFE.';
        const recs = [
          'Configure HIBP_API_KEY in server/.env to enable live breach verification.',
          'Regardless, use unique passwords for every account and enable 2FA.',
        ];
        await recordScanIfAllowed(
          user.id,
          user.preferences.saveScanHistory,
          {
            type: 'breach',
            target: email,
            status: 'unavailable',
            riskLevel: 'unknown',
            riskScore: null,
            summary: message,
            details: { verdict: 'CHECK UNAVAILABLE', reason: 'API_KEY_MISSING' },
            recommendations: recs,
            source: 'hibp-unconfigured',
          },
          false
        );
        results.push({
          email,
          verdict: 'CHECK UNAVAILABLE',
          breachCount: 0,
          breaches: [],
          message,
          recommendations: recs,
          source: 'Have I Been Pwned API (not configured)',
        });
        continue;
      }

      try {
        const apiUrl = `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(
          email
        )}?truncateResponse=false`;
        const resp = await fetch(apiUrl, {
          headers: {
            'hibp-api-key': env.hibpApiKey,
            'user-agent': 'CYBERSHIELD-Security-Platform/1.0',
          },
        });

        if (resp.status === 404) {
          const message = 'No known breaches found in Have I Been Pwned database.';
          const recs = [
            'Continue using a unique, strong password for this email.',
            'Enable 2FA / passkeys to prevent credential stuffing.',
          ];
          await recordScanIfAllowed(user.id, user.preferences.saveScanHistory, {
            type: 'breach',
            target: email,
            status: 'safe',
            riskLevel: 'low',
            riskScore: 0,
            summary: message,
            details: { verdict: 'SAFE', breachCount: 0 },
            recommendations: recs,
            source: 'hibp-v3',
          });
          results.push({
            email,
            verdict: 'SAFE',
            breachCount: 0,
            breaches: [],
            message,
            recommendations: recs,
            source: 'Have I Been Pwned API v3',
          });
        } else if (resp.ok) {
          const data = (await resp.json()) as Array<any>;
          const breaches = data.map((b) => ({
            name: String(b.Name || 'Unknown'),
            title: String(b.Title || b.Name || 'Unknown Breach'),
            domain: String(b.Domain || 'N/A'),
            breachDate: String(b.BreachDate || 'Unknown'),
            pwnCount: Number(b.PwnCount || 0),
            dataClasses: Array.isArray(b.DataClasses) ? b.DataClasses.map(String) : [],
            description: String(b.Description || '').replace(/<[^>]*>/g, ''),
            isVerified: Boolean(b.IsVerified),
          }));
          const recs = [
            'Change passwords immediately on every affected service listed above.',
            'Replace any reused passwords across banking, email, and social accounts.',
            'Enable authenticator-based 2FA or passkeys on all accounts.',
            'Watch out for targeted phishing emails using exposed personal details.',
          ];
          const summary = `Found in ${breaches.length} known data breach(es): ${breaches
            .slice(0, 3)
            .map((b) => b.title)
            .join(', ')}.`;
          await recordScanIfAllowed(user.id, user.preferences.saveScanHistory, {
            type: 'breach',
            target: email,
            status: 'danger',
            riskLevel: breaches.length >= 3 ? 'critical' : 'high',
            riskScore: Math.min(100, 45 + breaches.length * 15),
            summary,
            details: { verdict: 'BREACH DETECTED', breachCount: breaches.length, breaches },
            recommendations: recs,
            source: 'hibp-v3',
          });
          results.push({
            email,
            verdict: 'BREACH DETECTED',
            breachCount: breaches.length,
            breaches,
            message: summary,
            recommendations: recs,
            source: 'Have I Been Pwned API v3',
          });
        } else {
          const errMsg =
            resp.status === 401
              ? 'HIBP API key was rejected (401 Unauthorized).'
              : resp.status === 429
              ? 'HIBP API rate limit reached (429). Wait briefly and retry.'
              : `HIBP API returned HTTP ${resp.status}.`;
          await recordScanIfAllowed(
            user.id,
            user.preferences.saveScanHistory,
            {
              type: 'breach',
              target: email,
              status: 'unavailable',
              riskLevel: 'unknown',
              summary: errMsg,
              details: { verdict: 'CHECK UNAVAILABLE', httpStatus: resp.status },
              source: 'hibp-v3',
            },
            false
          );
          results.push({
            email,
            verdict: 'CHECK UNAVAILABLE',
            breachCount: 0,
            breaches: [],
            message: `${errMsg} Result is NOT marked safe.`,
            recommendations: ['Retry shortly or verify your HIBP API subscription.'],
            source: 'Have I Been Pwned API v3',
          });
        }
      } catch (err) {
        const msg = `Breach lookup failed due to network error: ${(err as Error).message}`;
        results.push({
          email,
          verdict: 'CHECK UNAVAILABLE',
          breachCount: 0,
          breaches: [],
          message: `${msg} Result is NOT marked safe.`,
          recommendations: ['Check internet connectivity and retry.'],
          source: 'Have I Been Pwned API v3',
        });
      }
    }

    res.json({
      success: true,
      apiConfigured: Boolean(env.hibpApiKey),
      checkedAt: new Date().toISOString(),
      results,
    });
  })
);

// ==================================================
// 2. PHISHING EMAIL DETECTOR (Rule-based + Optional AI)
// ==================================================
async function getOptionalAiPhishingNote(payload: {
  sender?: string;
  subject?: string;
  body: string;
  ruleScore: number;
}): Promise<{ used: boolean; provider: string | null; note: string | null }> {
  const prompt = `Analyze this email for phishing indicators concisely in 3-4 sentences. Do NOT guarantee safety. Highlight the single biggest red flag or caution.
Sender: ${payload.sender || '(not provided)'}
Subject: ${payload.subject || '(not provided)'}
Rule-based heuristic risk score: ${payload.ruleScore}/100
Message excerpt:
${payload.body.slice(0, 1800)}`;

  try {
    if (env.geminiApiKey) {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          env.geminiApiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        }
      );
      if (resp.ok) {
        const data = (await resp.json()) as any;
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return { used: true, provider: 'Google Gemini', note: String(text).trim() };
      }
    } else if (env.openAiApiKey) {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.openAiApiKey}`,
        },
        body: JSON.stringify({
          model: env.openAiModel,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 240,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as any;
        const text = data?.choices?.[0]?.message?.content;
        if (text) return { used: true, provider: `OpenAI (${env.openAiModel})`, note: String(text).trim() };
      }
    }
  } catch (err) {
    console.warn('[CYBERSHIELD AI] Optional phishing AI call failed:', (err as Error).message);
  }
  return { used: false, provider: null, note: null };
}

router.post(
  '/phishing',
  scanLimiter,
  validateBody(
    z.object({
      sender: z.string().max(200).optional(),
      subject: z.string().max(250).optional(),
      body: z.string().trim().min(10, 'Paste at least 10 characters of email content.').max(15000),
      useAi: z.boolean().optional().default(true),
    })
  ),
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    const { sender, subject, body, useAi } = req.body as {
      sender?: string;
      subject?: string;
      body: string;
      useAi: boolean;
    };

    const ruleResult = analyzePhishingRuleBased({ sender, subject, body });
    const aiResult = useAi
      ? await getOptionalAiPhishingNote({
          sender,
          subject,
          body,
          ruleScore: ruleResult.riskScore,
        })
      : { used: false, provider: null, note: null };

    const status: ScanStatus =
      ruleResult.riskScore >= 45 ? 'danger' : ruleResult.riskScore >= 22 ? 'warning' : 'safe';

    const targetLabel = (subject || sender || 'Email content analysis').slice(0, 100);
    await recordScanIfAllowed(user.id, user.preferences.saveScanHistory, {
      type: 'phishing',
      target: targetLabel,
      status,
      riskLevel: ruleResult.riskLevel,
      riskScore: ruleResult.riskScore,
      summary: ruleResult.explanation,
      details: {
        indicatorCount: ruleResult.indicators.length,
        extractedUrls: ruleResult.extractedUrls,
        aiUsed: aiResult.used,
      },
      recommendations: ruleResult.recommendations,
      source: aiResult.used ? `rule-engine+${aiResult.provider}` : 'rule-engine',
    });

    res.json({
      success: true,
      result: {
        ...ruleResult,
        aiAnalysis: aiResult,
        aiConfigured: Boolean(env.geminiApiKey || env.openAiApiKey),
        disclaimer:
          'Automated phishing detection reduces risk but is NOT guaranteed to identify every phishing, spear-phishing, or business email compromise attempt.',
      },
    });
  })
);

// ==================================================
// 3. MALICIOUS URL SCANNER (SSRF-safe + optional VT)
// ==================================================
router.post(
  '/url',
  scanLimiter,
  validateBody(
    z.object({
      url: z.string().trim().min(4).max(2048),
      followRedirects: z.boolean().optional().default(true),
    })
  ),
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    let rawUrl = (req.body.url as string).trim();
    if (!/^https?:\/\//i.test(rawUrl)) {
      rawUrl = `https://${rawUrl}`;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new AppError('Invalid URL format.', 400, 'INVALID_URL');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new AppError('Only HTTP and HTTPS URLs can be scanned.', 400, 'INVALID_PROTOCOL');
    }

    const heuristics = analyzeUrlHeuristics(parsed.toString());

    // Safe SSRF-guarded reachability & redirect inspection
    let connectivity: {
      checked: boolean;
      blockedReason?: string;
      finalUrl?: string;
      status?: number;
      redirectChain: Array<{ url: string; status: number }>;
      resolvedIps: string[];
    } = { checked: false, redirectChain: [], resolvedIps: [] };

    if (req.body.followRedirects) {
      try {
        const fetched = await safeFetchWithRedirects(parsed.toString(), {
          method: 'HEAD',
          maxRedirects: 3,
          timeoutMs: 6000,
        });
        connectivity = {
          checked: true,
          finalUrl: fetched.finalUrl,
          status: fetched.status,
          redirectChain: fetched.redirectChain,
          resolvedIps: fetched.resolvedIps,
        };
      } catch (err) {
        connectivity.blockedReason = (err as Error).message;
      }
    }

    // Optional VirusTotal URL reputation check
    let virusTotal: {
      configured: boolean;
      checked: boolean;
      malicious?: number;
      suspicious?: number;
      harmless?: number;
      undetected?: number;
      message?: string;
    } = { configured: Boolean(env.virusTotalApiKey), checked: false };

    if (env.virusTotalApiKey) {
      try {
        const urlId = Buffer.from(parsed.toString()).toString('base64url').replace(/=+$/, '');
        const vtResp = await fetch(`https://www.virustotal.com/api/v3/urls/${urlId}`, {
          headers: { 'x-apikey': env.virusTotalApiKey },
        });
        if (vtResp.ok) {
          const data = (await vtResp.json()) as any;
          const stats = data?.data?.attributes?.last_analysis_stats;
          if (stats) {
            virusTotal = {
              configured: true,
              checked: true,
              malicious: Number(stats.malicious || 0),
              suspicious: Number(stats.suspicious || 0),
              harmless: Number(stats.harmless || 0),
              undetected: Number(stats.undetected || 0),
            };
          }
        } else if (vtResp.status === 404) {
          virusTotal.message = 'No prior VirusTotal report exists for this exact URL.';
        } else {
          virusTotal.message = `VirusTotal lookup returned HTTP ${vtResp.status}.`;
        }
      } catch (err) {
        virusTotal.message = `VirusTotal lookup failed: ${(err as Error).message}`;
      }
    } else {
      virusTotal.message = 'VIRUSTOTAL_API_KEY not configured; heuristic analysis only.';
    }

    let combinedScore = heuristics.score;
    if ((virusTotal.malicious || 0) > 0) {
      combinedScore = Math.max(combinedScore, Math.min(100, 60 + (virusTotal.malicious || 0) * 10));
    } else if ((virusTotal.suspicious || 0) > 0) {
      combinedScore = Math.max(combinedScore, 45);
    }
    if (connectivity.redirectChain.length >= 2) {
      combinedScore = Math.min(100, combinedScore + 12);
    }

    const riskLevel: RiskLevel =
      combinedScore >= 65 ? 'critical' : combinedScore >= 40 ? 'high' : combinedScore >= 18 ? 'medium' : 'low';
    const status: ScanStatus =
      combinedScore >= 40 ? 'danger' : combinedScore >= 18 ? 'warning' : 'safe';

    const summary =
      (virusTotal.malicious || 0) > 0
        ? `Flagged malicious by ${virusTotal.malicious} VirusTotal engine(s) (risk ${combinedScore}/100).`
        : heuristics.findings.length > 0
        ? `${heuristics.findings.length} URL heuristic warning(s) detected (risk ${combinedScore}/100).`
        : virusTotal.checked
        ? `No heuristic red flags and 0 VirusTotal malicious detections.`
        : `No heuristic red flags detected. Configure VirusTotal API for full reputation verification.`;

    const recommendations =
      status === 'danger'
        ? [
            'Do NOT visit this link or enter any personal credentials.',
            'Block the domain or report it to your IT/security provider.',
          ]
        : status === 'warning'
        ? [
            'Verify the destination domain carefully before visiting.',
            'Avoid submitting passwords or payments unless authenticity is confirmed.',
          ]
        : [
            'Even clean links should be checked for HTTPS padlock and correct domain spelling.',
            'Never download unexpected executables from links.',
          ];

    await recordScanIfAllowed(user.id, user.preferences.saveScanHistory, {
      type: 'url',
      target: parsed.toString(),
      status,
      riskLevel,
      riskScore: combinedScore,
      summary,
      details: {
        https: parsed.protocol === 'https:',
        findings: heuristics.findings,
        redirectCount: connectivity.redirectChain.length,
        virusTotal,
      },
      recommendations,
      source: virusTotal.checked ? 'heuristics+virustotal' : 'heuristics-only',
    });

    res.json({
      success: true,
      result: {
        url: parsed.toString(),
        hostname: parsed.hostname,
        usesHttps: parsed.protocol === 'https:',
        riskScore: combinedScore,
        riskLevel,
        status,
        summary,
        findings: heuristics.findings,
        connectivity,
        virusTotal,
        recommendations,
      },
    });
  })
);

// ==================================================
// 4. WEBSITE SECURITY SCANNER (Headers, Cookies, SSL, SSRF-safe)
// ==================================================
function fetchTlsInfo(hostname: string, port = 443): Promise<{
  valid: boolean;
  authorized: boolean;
  authorizationError: string | null;
  subject: string;
  issuer: string;
  validFrom: string;
  validTo: string;
  daysRemaining: number;
  serialNumber: string;
  fingerprint256: string;
  subjectAltNames: string[];
  protocol: string | null;
  domainMatched: boolean;
}> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      { host: hostname, port, servername: hostname, rejectUnauthorized: false, timeout: 7000 },
      () => {
        try {
          const cert = socket.getPeerCertificate();
          const protocol = socket.getProtocol();
          const authorized = socket.authorized;
          const authErr = socket.authorizationError ? String(socket.authorizationError) : null;
          socket.end();

          if (!cert || Object.keys(cert).length === 0) {
            return reject(new Error('No SSL/TLS certificate presented by the server.'));
          }

          const validToDate = new Date(cert.valid_to);
          const daysRemaining = Math.floor((validToDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
          const sanRaw = cert.subjectaltname || '';
          const sans = sanRaw
            .split(',')
            .map((s) => s.trim().replace(/^DNS:/i, '').toLowerCase())
            .filter(Boolean);

          const lowerHost = hostname.toLowerCase();
          const asStr = (val: string | string[] | undefined): string =>
            Array.isArray(val) ? val.join(', ') : val || '';
          const subjectCn = asStr(cert.subject?.CN);
          const issuerName = asStr(cert.issuer?.O) || asStr(cert.issuer?.CN) || 'Unknown Issuer';
          const domainMatched =
            sans.some((san) => {
              if (san === lowerHost) return true;
              if (san.startsWith('*.')) {
                const base = san.slice(2);
                return (
                  lowerHost.endsWith(`.${base}`) &&
                  lowerHost.split('.').length === base.split('.').length + 1
                );
              }
              return false;
            }) || subjectCn.toLowerCase() === lowerHost;

          const valid = authorized && daysRemaining > 0;
          resolve({
            valid,
            authorized,
            authorizationError: authErr,
            subject: subjectCn || JSON.stringify(cert.subject),
            issuer: issuerName,
            validFrom: cert.valid_from,
            validTo: cert.valid_to,
            daysRemaining,
            serialNumber: cert.serialNumber || 'N/A',
            fingerprint256: cert.fingerprint256 || 'N/A',
            subjectAltNames: sans.slice(0, 20),
            protocol,
            domainMatched,
          });
        } catch (err) {
          socket.end();
          reject(err);
        }
      }
    );
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error('TLS handshake timed out.'));
    });
    socket.on('error', (err) => {
      reject(new Error(`TLS connection failed: ${err.message}`));
    });
  });
}

router.post(
  '/website',
  scanLimiter,
  validateBody(
    z.object({
      target: z.string().trim().min(3).max(300),
      authorizedConfirmed: z.boolean().refine((v) => v === true, {
        message: 'Confirm you own or have permission to inspect this website.',
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    let rawUrl = (req.body.target as string).trim();
    if (!/^https?:\/\//i.test(rawUrl)) rawUrl = `https://${rawUrl}`;

    // SSRF guard before any outbound request
    let safeTarget: { url: URL; resolvedIps: string[] };
    try {
      safeTarget = await assertSafePublicUrl(rawUrl);
    } catch (err) {
      throw new AppError((err as Error).message, 400, 'SSRF_BLOCKED');
    }

    const fetchRes = await safeFetchWithRedirects(safeTarget.url.toString(), {
      method: 'GET',
      maxRedirects: 3,
      timeoutMs: 8000,
    });

    const finalParsed = new URL(fetchRes.finalUrl);
    const h = fetchRes.headers;
    const headerChecks = [
      { name: 'Strict-Transport-Security', value: h.get('strict-transport-security'), recommendation: 'Enable HSTS (max-age=31536000; includeSubDomains) to enforce HTTPS.' },
      { name: 'Content-Security-Policy', value: h.get('content-security-policy'), recommendation: 'Add a Content-Security-Policy header to mitigate XSS and data injection.' },
      { name: 'X-Frame-Options', value: h.get('x-frame-options'), recommendation: 'Set X-Frame-Options: DENY or SAMEORIGIN (or CSP frame-ancestors) to block clickjacking.' },
      { name: 'X-Content-Type-Options', value: h.get('x-content-type-options'), recommendation: 'Set X-Content-Type-Options: nosniff to prevent MIME-type sniffing.' },
      { name: 'Referrer-Policy', value: h.get('referrer-policy'), recommendation: 'Set Referrer-Policy: strict-origin-when-cross-origin.' },
      { name: 'Permissions-Policy', value: h.get('permissions-policy'), recommendation: 'Restrict browser features (camera, microphone, geolocation) via Permissions-Policy.' },
    ].map((item) => ({ ...item, present: Boolean(item.value) }));

    // Cookie attributes check
    const rawSetCookies: string[] =
      typeof (h as any).getSetCookie === 'function'
        ? (h as any).getSetCookie()
        : h.get('set-cookie')
        ? [h.get('set-cookie') as string]
        : [];
    const cookies = rawSetCookies.map((c) => {
      const name = c.split('=')[0]?.trim() || 'cookie';
      const lower = c.toLowerCase();
      return {
        name,
        secure: lower.includes('; secure'),
        httpOnly: lower.includes('; httponly'),
        sameSite: lower.match(/;\s*samesite=([a-z]+)/)?.[1] || 'not set',
      };
    });

    // TLS info
    let ssl: Awaited<ReturnType<typeof fetchTlsInfo>> | null = null;
    let sslError: string | null = null;
    if (finalParsed.protocol === 'https:') {
      try {
        ssl = await fetchTlsInfo(finalParsed.hostname, Number(finalParsed.port) || 443);
      } catch (err) {
        sslError = (err as Error).message;
      }
    }

    const presentHeadersCount = headerChecks.filter((x) => x.present).length;
    const score = Math.round(
      (finalParsed.protocol === 'https:' ? 25 : 0) +
        (ssl?.valid ? 25 : 0) +
        (presentHeadersCount / headerChecks.length) * 40 +
        (cookies.every((c) => c.secure && c.httpOnly) ? 10 : 4)
    );

    const status: ScanStatus = score >= 75 ? 'safe' : score >= 45 ? 'warning' : 'danger';
    const riskLevel: RiskLevel = score >= 75 ? 'low' : score >= 45 ? 'medium' : 'high';
    const recommendations = headerChecks.filter((c) => !c.present).map((c) => c.recommendation);
    if (finalParsed.protocol !== 'https:') recommendations.unshift('Serve the website over HTTPS with a valid TLS certificate.');
    if (ssl && !ssl.valid) recommendations.unshift('Renew or fix the TLS certificate configuration immediately.');

    const summary = `Security config score ${score}/100 — HTTPS: ${finalParsed.protocol === 'https:' ? 'Yes' : 'No'}, Headers: ${presentHeadersCount}/${headerChecks.length}, HTTP ${fetchRes.status}.`;
    await recordScanIfAllowed(user.id, user.preferences.saveScanHistory, {
      type: 'website',
      target: finalParsed.hostname,
      status,
      riskLevel,
      riskScore: 100 - score,
      summary,
      details: { score, httpStatus: fetchRes.status, presentHeadersCount, totalHeaders: headerChecks.length, sslValid: ssl?.valid ?? false },
      recommendations,
      source: 'passive-header-check',
    });

    res.json({
      success: true,
      result: {
        target: finalParsed.hostname,
        finalUrl: fetchRes.finalUrl,
        httpStatus: fetchRes.status,
        serverHeader: h.get('server'),
        poweredBy: h.get('x-powered-by'),
        usesHttps: finalParsed.protocol === 'https:',
        securityScore: score,
        status,
        riskLevel,
        headers: headerChecks,
        cookies,
        ssl,
        sslError,
        resolvedIps: fetchRes.resolvedIps,
        redirectChain: fetchRes.redirectChain,
        recommendations,
      },
    });
  })
);

// ==================================================
// 5. SSL CERTIFICATE CHECKER
// ==================================================
router.post(
  '/ssl',
  scanLimiter,
  validateBody(z.object({ domain: z.string().trim().min(3).max(255) })),
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    const domain = normalizeDomain(req.body.domain);
    if (!domain) {
      throw new AppError('Enter a valid public domain name (e.g., example.com).', 400, 'INVALID_DOMAIN');
    }

    // SSRF guard via DNS check
    await assertSafePublicUrl(`https://${domain}`).catch((err) => {
      throw new AppError((err as Error).message, 400, 'SSRF_BLOCKED');
    });

    try {
      const cert = await fetchTlsInfo(domain, 443);
      const status: ScanStatus =
        !cert.valid || !cert.domainMatched
          ? 'danger'
          : cert.daysRemaining < 21
          ? 'warning'
          : 'safe';
      const riskLevel: RiskLevel =
        status === 'danger' ? 'high' : status === 'warning' ? 'medium' : 'low';

      const recommendations: string[] = [];
      if (!cert.authorized) recommendations.push(`Certificate trust error: ${cert.authorizationError || 'Untrusted chain'}.`);
      if (!cert.domainMatched) recommendations.push('Certificate SAN/CN does not match the requested domain name.');
      if (cert.daysRemaining <= 0) recommendations.push('Certificate is EXPIRED. Renew immediately.');
      else if (cert.daysRemaining < 30) recommendations.push(`Certificate expires in ${cert.daysRemaining} day(s). Renew soon or enable auto-renewal.`);
      if (recommendations.length === 0) {
        recommendations.push('Certificate is valid and matches the domain. Keep automated renewal (e.g., ACME/Let’s Encrypt) active.');
      }

      const summary = cert.valid
        ? `Valid certificate issued by ${cert.issuer}; expires in ${cert.daysRemaining} day(s).`
        : `Certificate issue detected (${cert.authorizationError || `${cert.daysRemaining} days left`}).`;

      await recordScanIfAllowed(user.id, user.preferences.saveScanHistory, {
        type: 'ssl',
        target: domain,
        status,
        riskLevel,
        riskScore: status === 'danger' ? 75 : status === 'warning' ? 35 : 5,
        summary,
        details: cert,
        recommendations,
        source: 'tls-inspect',
      });

      res.json({ success: true, result: { domain, status, riskLevel, ...cert, recommendations } });
    } catch (err) {
      const message = (err as Error).message;
      await recordScanIfAllowed(
        user.id,
        user.preferences.saveScanHistory,
        {
          type: 'ssl',
          target: domain,
          status: 'unavailable',
          riskLevel: 'unknown',
          summary: `SSL certificate unavailable: ${message}`,
          source: 'tls-inspect',
        },
        false
      );
      throw new AppError(`Could not retrieve SSL certificate for ${domain}: ${message}`, 502, 'SSL_UNAVAILABLE');
    }
  })
);

// ==================================================
// 6. DNS SECURITY CHECKER (A, AAAA, MX, TXT, NS, SPF, DMARC, optional DKIM)
// ==================================================
router.post(
  '/dns',
  scanLimiter,
  validateBody(
    z.object({
      domain: z.string().trim().min(3).max(255),
      dkimSelector: z.string().trim().max(64).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    const domain = normalizeDomain(req.body.domain);
    if (!domain) {
      throw new AppError('Enter a valid domain name (e.g., example.com).', 400, 'INVALID_DOMAIN');
    }
    const selector = (req.body.dkimSelector || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');

    const safeResolve = async <T>(fn: () => Promise<T>): Promise<T | null> => {
      try {
        return await fn();
      } catch {
        return null;
      }
    };

    const [aRecords, aaaaRecords, mxRecords, txtRaw, nsRecords, dmarcRaw, dkimRaw] = await Promise.all([
      safeResolve(() => dns.resolve4(domain)),
      safeResolve(() => dns.resolve6(domain)),
      safeResolve(() => dns.resolveMx(domain)),
      safeResolve(() => dns.resolveTxt(domain)),
      safeResolve(() => dns.resolveNs(domain)),
      safeResolve(() => dns.resolveTxt(`_dmarc.${domain}`)),
      selector ? safeResolve(() => dns.resolveTxt(`${selector}._domainkey.${domain}`)) : Promise.resolve(null),
    ]);

    const txtRecords = (Array.isArray(txtRaw) ? txtRaw : []).map((chunks: any) =>
    Array.isArray(chunks) ? chunks.join('') : String(chunks)
    );
    const spfRecord = txtRecords.find((r: string) => r.toLowerCase().startsWith('v=spf1')) || null;
    const dmarcRecords = (Array.isArray(dmarcRaw) ? dmarcRaw : []).map((chunks: any) =>
    Array.isArray(chunks) ? chunks.join('') : String(chunks)
    );
    const dmarcRecord = dmarcRecords.find((r: string) => r.toLowerCase().startsWith('v=dmarc1')) || null;
    const dkimRecord = Array.isArray(dkimRaw)
    ? dkimRaw.map((chunks: any) => (Array.isArray(chunks) ? chunks.join('') : String(chunks))).join(' ')
    : null;

    const warnings: string[] = [];
    const recommendations: string[] = [];

    if (!spfRecord) {
      warnings.push('Missing SPF record — attackers can more easily spoof emails claiming to be from this domain.');
      recommendations.push('Publish a v=spf1 TXT record listing authorized mail servers.');
    } else if (spfRecord.includes('+all')) {
      warnings.push('SPF record ends with "+all", which allows ANY server to send mail as your domain.');
      recommendations.push('Change "+all" in your SPF record to "~all" (softfail) or "-all" (hardfail).');
    }

    if (!dmarcRecord) {
      warnings.push('Missing DMARC record (_dmarc).' );
      recommendations.push('Publish a _dmarc TXT record starting with v=DMARC1; p=quarantine; or p=reject;.');
    } else if (/p=none/i.test(dmarcRecord)) {
      warnings.push('DMARC policy is set to "p=none" (monitoring only, does not block spoofed emails).');
      recommendations.push('Gradually tighten DMARC policy from p=none to p=quarantine and p=reject.');
    }

    if (selector && !dkimRecord) {
      warnings.push(`No DKIM record found at ${selector}._domainkey.${domain}.`);
      recommendations.push('Verify the selector name with your email provider and ensure DKIM signing is enabled.');
    }

    const status: ScanStatus =
      warnings.length === 0 ? 'safe' : !spfRecord && !dmarcRecord ? 'danger' : 'warning';
    const riskLevel: RiskLevel =
      status === 'danger' ? 'high' : status === 'warning' ? 'medium' : 'low';
    const summary = `SPF: ${spfRecord ? 'Present' : 'Missing'}, DMARC: ${dmarcRecord ? 'Present' : 'Missing'}${
      selector ? `, DKIM (${selector}): ${dkimRecord ? 'Present' : 'Missing'}` : ''
    }.`;

    await recordScanIfAllowed(user.id, user.preferences.saveScanHistory, {
      type: 'dns',
      target: domain,
      status,
      riskLevel,
      riskScore: warnings.length * 25,
      summary,
      details: {
        aCount: Array.isArray(aRecords) ? aRecords.length : 0,
        mxCount: Array.isArray(mxRecords) ? mxRecords.length : 0,
      },
      recommendations,
      source: 'node-dns',
    });

    res.json({
      success: true,
      result: {
        domain,
        status,
        riskLevel,
        records: {
          A: aRecords || [],
          AAAA: aaaaRecords || [],
         MX: (Array.isArray(mxRecords) ? [...mxRecords] : []).sort(
  (a: any, b: any) => (a?.priority ?? 0) - (b?.priority ?? 0)
),
          NS: nsRecords || [],
          TXT: txtRecords,
        },
        emailAuth: {
          spf: { found: Boolean(spfRecord), record: spfRecord },
          dmarc: { found: Boolean(dmarcRecord), record: dmarcRecord },
          dkim: selector
            ? { checked: true, selector, found: Boolean(dkimRecord), record: dkimRecord }
            : { checked: false, selector: null, found: false, record: null },
        },
        warnings,
        recommendations: recommendations.length
          ? recommendations
          : ['Email authentication records (SPF/DMARC) are configured. Review DMARC aggregate reports periodically.'],
      },
    });
  })
);

// ==================================================
// 7. IP REPUTATION CHECKER (IPv4/IPv6 + AbuseIPDB / VirusTotal)
// Never labels an IP malicious without supporting evidence!
// ==================================================
router.post(
  '/ip',
  scanLimiter,
  validateBody(z.object({ ip: z.string().trim().min(2).max(64) })),
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    const ip = (req.body.ip as string).trim();
    const version = net.isIP(ip);
    if (!version) {
      throw new AppError('Enter a valid IPv4 or IPv6 address.', 400, 'INVALID_IP');
    }

    const rangeClass = classifyIpRange(ip);
    const isPrivate = isPrivateOrReservedIp(ip);

    let reverseHostnames: string[] = [];
    if (!isPrivate) {
      try {
        reverseHostnames = await dns.reverse(ip);
      } catch {
        reverseHostnames = [];
      }
    }

    let reputation: {
      source: string;
      checked: boolean;
      abuseConfidenceScore: number | null;
      totalReports: number | null;
      countryCode: string | null;
      isp: string | null;
      usageType: string | null;
      lastReportedAt: string | null;
      maliciousEngines: number | null;
      message: string;
    } = {
      source: 'None configured',
      checked: false,
      abuseConfidenceScore: null,
      totalReports: null,
      countryCode: null,
      isp: null,
      usageType: null,
      lastReportedAt: null,
      maliciousEngines: null,
      message: isPrivate
        ? 'Private/reserved IP addresses are not routable on the public internet and have no external threat reputation.'
        : 'No threat intelligence API key (ABUSEIPDB_API_KEY or VIRUSTOTAL_API_KEY) is configured. Reputation cannot be verified.',
    };

    if (!isPrivate && env.abuseIpDbApiKey) {
      try {
        const resp = await fetch(
          `https://api.abuseipdb.com/api/v2/check?ipAddress=${encodeURIComponent(ip)}&maxAgeInDays=90`,
          { headers: { Key: env.abuseIpDbApiKey, Accept: 'application/json' } }
        );
        if (resp.ok) {
          const data = (await resp.json()) as any;
          const d = data?.data || {};
          reputation = {
            source: 'AbuseIPDB API v2',
            checked: true,
            abuseConfidenceScore: Number(d.abuseConfidenceScore ?? 0),
            totalReports: Number(d.totalReports ?? 0),
            countryCode: d.countryCode || null,
            isp: d.isp || null,
            usageType: d.usageType || null,
            lastReportedAt: d.lastReportedAt || null,
            maliciousEngines: null,
            message:
              Number(d.totalReports || 0) > 0
                ? `${d.totalReports} abuse report(s) in the last 90 days (confidence ${d.abuseConfidenceScore}%).`
                : 'No abuse reports recorded in AbuseIPDB during the last 90 days.',
          };
        } else {
          reputation.message = `AbuseIPDB returned HTTP ${resp.status}.`;
        }
      } catch (err) {
        reputation.message = `AbuseIPDB lookup error: ${(err as Error).message}`;
      }
    } else if (!isPrivate && env.virusTotalApiKey) {
      try {
        const resp = await fetch(`https://www.virustotal.com/api/v3/ip_addresses/${encodeURIComponent(ip)}`, {
          headers: { 'x-apikey': env.virusTotalApiKey },
        });
        if (resp.ok) {
          const data = (await resp.json()) as any;
          const attrs = data?.data?.attributes || {};
          const stats = attrs.last_analysis_stats || {};
          const malicious = Number(stats.malicious || 0);
          reputation = {
            source: 'VirusTotal API v3',
            checked: true,
            abuseConfidenceScore: null,
            totalReports: malicious + Number(stats.suspicious || 0),
            countryCode: attrs.country || null,
            isp: attrs.as_owner || null,
            usageType: null,
            lastReportedAt: null,
            maliciousEngines: malicious,
            message:
              malicious > 0
                ? `${malicious} security vendor(s) flagged this IP.`
                : 'No security vendors flagged this IP on VirusTotal.',
          };
        } else {
          reputation.message = `VirusTotal returned HTTP ${resp.status}.`;
        }
      } catch (err) {
        reputation.message = `VirusTotal IP lookup error: ${(err as Error).message}`;
      }
    }

    let status: ScanStatus = 'unavailable';
    let riskLevel: RiskLevel = 'unknown';
    if (isPrivate) {
      status = 'info';
      riskLevel = 'low';
    } else if (reputation.checked) {
      const score =
        reputation.abuseConfidenceScore !== null
          ? reputation.abuseConfidenceScore
          : (reputation.maliciousEngines || 0) * 20;
      if (score >= 50) {
        status = 'danger';
        riskLevel = score >= 80 ? 'critical' : 'high';
      } else if (score >= 15) {
        status = 'warning';
        riskLevel = 'medium';
      } else {
        status = 'safe';
        riskLevel = 'low';
      }
    }

    await recordScanIfAllowed(
      user.id,
      user.preferences.saveScanHistory,
      {
        type: 'ip',
        target: ip,
        status,
        riskLevel,
        riskScore: reputation.abuseConfidenceScore,
        summary: `${rangeClass} — ${reputation.message}`,
        details: { version: `IPv${version}`, rangeClass, isPrivate, reverseHostnames, reputation },
        source: reputation.source,
      },
      status === 'danger' || status === 'warning'
    );

    res.json({
      success: true,
      result: {
        ip,
        version: `IPv${version}`,
        rangeClass,
        isPrivate,
        reverseHostnames,
        status,
        riskLevel,
        checkedAt: new Date().toISOString(),
        reputation,
      },
    });
  })
);

// ==================================================
// 8. FILE SECURITY SCANNER (SHA-256 in memory + optional VirusTotal hash lookup)
// Never saves to disk, never executes, never exposes uploaded files!
// ==================================================
router.post(
  '/file',
  scanLimiter,
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    if (!req.file) {
      throw new AppError('Select a file to analyze (maximum 10 MB).', 400, 'FILE_REQUIRED');
    }

    const { originalname, mimetype, size, buffer } = req.file;
    const sha256 = sha256Hex(buffer);
    const ext = originalname.includes('.') ? originalname.slice(originalname.lastIndexOf('.')).toLowerCase() : '';
    const riskyExtensions = ['.exe', '.bat', '.cmd', '.scr', '.ps1', '.vbs', '.js', '.jar', '.msi', '.hta', '.apk', '.dll'];
    const isRiskyExt = riskyExtensions.includes(ext);

    let virusTotal: {
      configured: boolean;
      checked: boolean;
      found: boolean;
      malicious?: number;
      suspicious?: number;
      harmless?: number;
      undetected?: number;
      message: string;
    } = {
      configured: Boolean(env.virusTotalApiKey),
      checked: false,
      found: false,
      message: 'VIRUSTOTAL_API_KEY not configured. Local SHA-256 hash & metadata analysis completed.',
    };

    if (env.virusTotalApiKey) {
      try {
        const resp = await fetch(`https://www.virustotal.com/api/v3/files/${sha256}`, {
          headers: { 'x-apikey': env.virusTotalApiKey },
        });
        if (resp.ok) {
          const data = (await resp.json()) as any;
          const stats = data?.data?.attributes?.last_analysis_stats || {};
          const mal = Number(stats.malicious || 0);
          virusTotal = {
            configured: true,
            checked: true,
            found: true,
            malicious: mal,
            suspicious: Number(stats.suspicious || 0),
            harmless: Number(stats.harmless || 0),
            undetected: Number(stats.undetected || 0),
            message:
              mal > 0
                ? `Flagged malicious by ${mal} VirusTotal antivirus engine(s).`
                : 'File hash exists in VirusTotal with 0 malicious detections.',
          };
        } else if (resp.status === 404) {
          virusTotal = {
            configured: true,
            checked: true,
            found: false,
            message: 'SHA-256 hash was not found in VirusTotal database (unknown file; does not prove it is safe).',
          };
        } else {
          virusTotal.message = `VirusTotal lookup returned HTTP ${resp.status}.`;
        }
      } catch (err) {
        virusTotal.message = `VirusTotal hash lookup failed: ${(err as Error).message}`;
      }
    }

    const status: ScanStatus =
      (virusTotal.malicious || 0) > 0
        ? 'danger'
        : isRiskyExt
        ? 'warning'
        : virusTotal.found
        ? 'safe'
        : 'info';
    const riskLevel: RiskLevel =
      status === 'danger' ? 'critical' : status === 'warning' ? 'medium' : status === 'safe' ? 'low' : 'unknown';

    const recommendations = [
      'Uploaded files are processed in memory for hashing only and immediately discarded.',
      ...(isRiskyExt
        ? [`Executable/script extension (${ext}) carries higher risk — only open if obtained from a verified, trusted source.`]
        : []),
      ...((virusTotal.malicious || 0) > 0
        ? ['Delete this file immediately and run a full endpoint antivirus scan if it was opened.']
        : ['Verify software signatures and download files exclusively from official sources.']),
    ];

    const summary =
      (virusTotal.malicious || 0) > 0
        ? `VirusTotal flagged ${originalname} (${virusTotal.malicious} malicious detections).`
        : `SHA-256 generated for ${originalname}. ${virusTotal.message}`;

    await recordScanIfAllowed(user.id, user.preferences.saveScanHistory, {
      type: 'file',
      target: originalname,
      status,
      riskLevel,
      riskScore: (virusTotal.malicious || 0) > 0 ? 90 : isRiskyExt ? 45 : null,
      summary,
      details: { sha256, size, mimetype, extension: ext || '(none)', virusTotal },
      recommendations,
      source: virusTotal.checked ? 'sha256+virustotal' : 'sha256-local',
    });

    res.json({
      success: true,
      result: {
        fileName: originalname,
        mimeType: mimetype,
        sizeBytes: size,
        extension: ext || '(none)',
        isRiskyExtension: isRiskyExt,
        sha256,
        status,
        riskLevel,
        virusTotal,
        recommendations,
      },
    });
  })
);

// ==================================================
// 9. QR SCAN RECORD (decoded locally in browser; optional history log)
// ==================================================
router.post(
  '/qr/record',
  scanLimiter,
  validateBody(
    z.object({
      content: z.string().trim().min(1).max(1500),
      riskScore: z.number().min(0).max(100),
      isUrl: z.boolean(),
      summary: z.string().max(500),
    })
  ),
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    const { content, riskScore, isUrl, summary } = req.body;
    const status: ScanStatus = riskScore >= 40 ? 'danger' : riskScore >= 18 ? 'warning' : isUrl ? 'safe' : 'info';
    const riskLevel: RiskLevel =
      riskScore >= 65 ? 'critical' : riskScore >= 40 ? 'high' : riskScore >= 18 ? 'medium' : 'low';
    await recordScanIfAllowed(user.id, user.preferences.saveScanHistory, {
      type: 'qr',
      target: content.slice(0, 200),
      status,
      riskLevel,
      riskScore,
      summary,
      source: 'local-qr-decoder',
    });
    res.json({ success: true });
  })
);

// ==================================================
// 10. SECURITY SCORE, HISTORY & PDF REPORT
// ==================================================
router.get(
  '/score',
  asyncHandler(async (req, res) => {
    const scans = await db.scans.listByUser(req.authUser!.id, { limit: 500 });
    const score = calculateSecurityScore(req.authUser!, scans);
    res.json({ success: true, score });
  })
);

router.get(
  '/history',
  asyncHandler(async (req, res) => {
    const type = typeof req.query.type === 'string' ? req.query.type : 'all';
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const scans = await db.scans.listByUser(req.authUser!.id, { type, from, to, limit: 250 });
    res.json({ success: true, scans });
  })
);

router.delete(
  '/history/:id',
  asyncHandler(async (req, res) => {
    const ok = await db.scans.deleteForUser(req.authUser!.id, req.params.id);
    if (!ok) throw new AppError('Scan record not found.', 404, 'NOT_FOUND');
    res.json({ success: true });
  })
);

router.delete(
  '/history',
  asyncHandler(async (req, res) => {
    const removed = await db.scans.clearForUser(req.authUser!.id);
    res.json({ success: true, removed });
  })
);

router.get(
  '/report/pdf',
  asyncHandler(async (req, res) => {
    const scans = await db.scans.listByUser(req.authUser!.id, { limit: 200 });
    const score = calculateSecurityScore(req.authUser!, scans);
    streamSecurityReportPdf(res, req.authUser!, score, scans);
  })
);

export default router;
