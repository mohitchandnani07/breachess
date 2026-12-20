import jsQR from 'jsqr';

export interface QrDecodeResult {
  content: string;
  isUrl: boolean;
  riskScore: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  warnings: string[];
  summary: string;
}

export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
    image.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const maxDim = 1200;
  let w = img.width;
  let h = img.height;
  if (w > maxDim || h > maxDim) {
    const ratio = Math.min(maxDim / w, maxDim / h);
    w = Math.round(w * ratio);
    h = Math.round(h * ratio);
  }
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');
  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'attemptBoth' });
  return code?.data || null;
}

export function analyzeQrContentLocal(content: string): QrDecodeResult {
  const trimmed = content.trim();
  const warnings: string[] = [];
  let riskScore = 0;
  let isUrl = false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      isUrl = true;
      const host = parsed.hostname.toLowerCase();
      if (parsed.protocol === 'http:') {
        riskScore += 20;
        warnings.push('Embedded URL uses unencrypted HTTP instead of HTTPS.');
      }
      if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
        riskScore += 30;
        warnings.push('QR points directly to a raw IP address instead of a domain name.');
      }
      if (['bit.ly', 'tinyurl.com', 't.co', 'rb.gy', 'cutt.ly', 'is.gd', 'shorturl.at'].some((s) => host === s || host.endsWith(`.${s}`))) {
        riskScore += 22;
        warnings.push('QR uses a URL shortener that hides the true final destination.');
      }
      if (host.includes('xn--')) {
        riskScore += 28;
        warnings.push('Hostname contains Punycode (possible lookalike homograph attack).');
      }
      if (trimmed.includes('@')) {
        riskScore += 25;
        warnings.push('URL contains "@" symbol which can disguise the destination host.');
      }
      if (['.zip', '.xyz', '.top', '.gq', '.ml', '.tk', '.click', '.loan'].some((tld) => host.endsWith(tld))) {
        riskScore += 18;
        warnings.push('Domain uses a top-level domain frequently abused in QR phishing ("quishing").');
      }
      if (/login|verify|secure|payment|wallet|claim|update/i.test(parsed.pathname)) {
        riskScore += 15;
        warnings.push('URL path contains credential or payment-related keywords.');
      }
    } else if (/^(javascript|data|vbscript):/i.test(trimmed)) {
      riskScore += 80;
      warnings.push(`Potentially dangerous URI scheme (${parsed.protocol}) detected.`);
    } else if (/^(upi|bitcoin|ethereum|tel|sms|mailto):/i.test(trimmed)) {
      riskScore += 15;
      warnings.push(`Action URI (${parsed.protocol}) can initiate payments, calls, or messages. Verify recipient first.`);
    }
  } catch {
    // Plain text QR (e.g. Wi-Fi config or note)
    if (/^WIFI:/i.test(trimmed)) {
      riskScore += 12;
      warnings.push('QR encodes Wi-Fi network credentials. Only join networks you trust.');
    }
  }

  riskScore = Math.min(100, riskScore);
  const riskLevel: QrDecodeResult['riskLevel'] =
    riskScore >= 65 ? 'critical' : riskScore >= 40 ? 'high' : riskScore >= 18 ? 'medium' : 'low';

  const summary =
    warnings.length === 0
      ? isUrl
        ? 'No suspicious QR URL patterns detected locally. Still verify the domain before visiting.'
        : 'Plain text QR decoded with no immediate suspicious URI schemes.'
      : `Detected ${warnings.length} warning(s) inside QR payload (risk ${riskScore}/100).`;

  return { content: trimmed, isUrl, riskScore, riskLevel, warnings, summary };
}
