import React, { useState } from 'react';
import { QrCode, Upload, Copy, AlertTriangle, ShieldCheck } from 'lucide-react';
import { analyzeQrContentLocal, decodeQrFromImageFile, type QrDecodeResult } from '../lib/qr';
import { Banner, Button, GlassCard, PageHeader, RiskBadge } from '../components/ui';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../lib/api';

export function QrScanner() {
  const toast = useToast();
  const [decoding, setDecoding] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<QrDecodeResult | null>(null);
  const [error, setError] = useState('');

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid image file (PNG, JPG, WebP, etc.).');
      return;
    }
    setError('');
    setResult(null);
    setPreview(URL.createObjectURL(file));
    setDecoding(true);
    try {
      const decoded = await decodeQrFromImageFile(file);
      if (!decoded) {
        setError('No readable QR code was found in this image. Try a clearer, well-lit image.');
        return;
      }
      const analysis = analyzeQrContentLocal(decoded);
      setResult(analysis);
      // Save scan record without auto-opening
      apiRequest('/scans/qr/record', {
        method: 'POST',
        body: {
          content: analysis.content,
          riskScore: analysis.riskScore,
          isUrl: analysis.isUrl,
          summary: analysis.summary,
        },
      }).catch(() => {});
      toast.success('QR code decoded safely.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDecoding(false);
    }
  };

  const copyPayload = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.content);
      toast.success('Extracted payload copied.');
    } catch {
      toast.error('Copy failed.');
    }
  };

  return (
    <div>
      <PageHeader
        title="QR Code Safety Scanner"
        description="Decode QR images locally in your browser and inspect URLs without automatically opening them."
        icon={<QrCode className="w-5 h-5" />}
      />

      <div className="grid lg:grid-cols-2 gap-5">
        <GlassCard>
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-cyan-500/35 rounded-2xl p-8 text-center cursor-pointer hover:bg-cyan-500/5 transition-colors">
            <input type="file" accept="image/*" className="hidden" onChange={handleFile} />
            {preview ? (
              <img src={preview} alt="Uploaded QR preview" className="max-h-56 rounded-xl mb-4 border border-slate-500/20" />
            ) : (
              <Upload className="w-10 h-10 text-cyan-400 mb-3" />
            )}
            <span className="font-semibold text-sm">{decoding ? 'Decoding QR code...' : 'Upload QR Code Image'}</span>
            <span className="text-xs text-slate-400 mt-1">Processed 100% locally using jsQR. PNG, JPG, WebP supported.</span>
          </label>
          {error && <Banner tone="danger" className="mt-4">{error}</Banner>}
        </GlassCard>

        <GlassCard>
          <h2 className="text-sm font-bold mb-3">Decoded Payload &amp; Risk Analysis</h2>
          {!result ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              Upload a QR code image to inspect its embedded link or text safely. Extracted links are never opened automatically.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs uppercase font-bold text-slate-400">
                  {result.isUrl ? 'Extracted URL' : 'Decoded Content'}
                </span>
                <RiskBadge level={result.riskLevel} />
              </div>
              <div className="p-3 rounded-xl bg-slate-500/10 border border-slate-500/20 font-mono text-xs break-all select-all">
                {result.content}
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={copyPayload}>
                  <Copy className="w-3.5 h-3.5" /> Copy Safely
                </Button>
                <span className="text-xs text-slate-400">Risk Score: {result.riskScore}/100</span>
              </div>
              <p className="text-xs" style={{ color: 'var(--cs-text-muted)' }}>{result.summary}</p>
              {result.warnings.length > 0 ? (
                <div className="space-y-1.5">
                  {result.warnings.map((w) => (
                    <div key={w} className="flex items-start gap-2 text-xs p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs text-emerald-400">
                  <ShieldCheck className="w-4 h-4" /> No immediate red flags in local pattern analysis.
                </div>
              )}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
