import React, { useState } from 'react';
import { FileSearch, Upload, Copy, ShieldCheck, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { Banner, Button, GlassCard, PageHeader, RiskBadge, StatusBadge } from '../components/ui';
import { useToast } from '../contexts/ToastContext';
import type { RiskLevel, ScanStatus } from '../types';

interface FileResult {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  extension: string;
  isRiskyExtension: boolean;
  sha256: string;
  status: ScanStatus;
  riskLevel: RiskLevel;
  virusTotal: {
    configured: boolean;
    checked: boolean;
    found: boolean;
    malicious?: number;
    suspicious?: number;
    harmless?: number;
    undetected?: number;
    message: string;
  };
  recommendations: string[];
}

export function FileScanner() {
  const toast = useToast();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<FileResult | null>(null);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    if (selectedFile.size > 10 * 1024 * 1024) {
      setError('Maximum supported file size is 10 MB.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      const res = await apiRequest<{ result: FileResult }>('/scans/file', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
      setResult(res.result);
      toast.success('File hashed and analyzed safely in memory.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const copyHash = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.sha256);
      toast.success('SHA-256 hash copied.');
    } catch {
      toast.error('Copy failed.');
    }
  };

  return (
    <div>
      <PageHeader
        title="File Security Scanner"
        description="Compute SHA-256 checksums in memory and query VirusTotal threat intelligence by hash."
        icon={<FileSearch className="w-5 h-5" />}
      />

      <Banner tone="info" className="mb-5">
        Safe handling guarantee: Uploaded files are kept briefly in memory only to calculate their SHA-256 hash, never saved to disk, never exposed publicly, and never executed. Max size: 10 MB.
      </Banner>

      <GlassCard className="mb-6">
        <form onSubmit={handleAnalyze} className="space-y-4">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-cyan-500/35 rounded-2xl p-8 text-center cursor-pointer hover:bg-cyan-500/5 transition-colors">
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                setSelectedFile(e.target.files?.[0] || null);
                setResult(null);
                setError('');
              }}
            />
            <Upload className="w-9 h-9 text-cyan-400 mb-2" />
            <span className="font-semibold text-sm">
              {selectedFile ? selectedFile.name : 'Choose a file to inspect (max 10 MB)'}
            </span>
            {selectedFile && (
              <span className="text-xs text-slate-400 mt-1">
                {(selectedFile.size / 1024).toFixed(1)} KB · {selectedFile.type || 'application/octet-stream'}
              </span>
            )}
          </label>
          {error && <Banner tone="danger">{error}</Banner>}
          <div className="flex justify-end">
            <Button type="submit" disabled={!selectedFile} loading={loading}>
              <ShieldCheck className="w-4 h-4" /> Hash &amp; Analyze File
            </Button>
          </div>
        </form>
      </GlassCard>

      {result && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold break-all">{result.fileName}</h2>
              <p className="text-xs text-slate-400">
                {(result.sizeBytes / 1024).toFixed(1)} KB · {result.mimeType} · Extension: {result.extension}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={result.status} />
              <RiskBadge level={result.riskLevel} />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-500/10 border border-slate-500/20">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-bold uppercase text-cyan-400">SHA-256 Hash</span>
              <button type="button" onClick={copyHash} className="text-xs text-cyan-400 inline-flex items-center gap-1 cursor-pointer hover:underline">
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>
            <div className="font-mono text-xs break-all select-all">{result.sha256}</div>
          </div>

          {result.isRiskyExtension && (
            <div className="flex items-start gap-2 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Potentially executable or script file extension ({result.extension}) detected. Exercise extreme caution before opening.</span>
            </div>
          )}

          <Banner tone={result.virusTotal.malicious ? 'danger' : result.virusTotal.found ? 'success' : 'neutral'}>
            {result.virusTotal.message}
          </Banner>

          {result.virusTotal.found && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-red-500/10"><div className="text-slate-400">Malicious</div><div className="text-xl font-bold text-red-400">{result.virusTotal.malicious}</div></div>
              <div className="p-3 rounded-xl bg-amber-500/10"><div className="text-slate-400">Suspicious</div><div className="text-xl font-bold text-amber-400">{result.virusTotal.suspicious}</div></div>
              <div className="p-3 rounded-xl bg-emerald-500/10"><div className="text-slate-400">Harmless</div><div className="text-xl font-bold text-emerald-400">{result.virusTotal.harmless}</div></div>
              <div className="p-3 rounded-xl bg-slate-500/10"><div className="text-slate-400">Undetected</div><div className="text-xl font-bold">{result.virusTotal.undetected}</div></div>
            </div>
          )}

          <div>
            <h3 className="text-sm font-bold mb-1.5">Recommendations</h3>
            <ul className="space-y-1 text-xs" style={{ color: 'var(--cs-text-muted)' }}>
              {result.recommendations.map((r) => <li key={r}>• {r}</li>)}
            </ul>
          </div>
        </GlassCard>
      )}
    </div>
  );
}
