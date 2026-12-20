import { useState } from 'react';
import { FileText, Download, ShieldCheck, Lock } from 'lucide-react';
import { getApiDownloadUrl } from '../lib/api';
import { Banner, Button, GlassCard, PageHeader } from '../components/ui';
import { useToast } from '../contexts/ToastContext';

export function ReportsPage() {
  const toast = useToast();
  const [downloading, setDownloading] = useState(false);

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const resp = await fetch(getApiDownloadUrl('/scans/report/pdf'), { credentials: 'include' });
      if (!resp.ok) throw new Error('Failed to generate PDF report.');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cybershield-security-report-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Security report PDF downloaded.');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Security Report Generator"
        description="Generate a branded, downloadable PDF summary of your CYBERSHIELD security posture and scan results."
        icon={<FileText className="w-5 h-5" />}
      />

      <GlassCard className="max-w-2xl space-y-5">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-purple-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold">Executive Cybersecurity Assessment (PDF)</h2>
            <p className="text-sm mt-1" style={{ color: 'var(--cs-text-muted)' }}>
              Built dynamically from your live account data, ready for portfolio demos, audits, or personal record keeping.
            </p>
          </div>
        </div>

        <ul className="grid sm:grid-cols-2 gap-2 text-xs" style={{ color: 'var(--cs-text-muted)' }}>
          <li>• CYBERSHIELD branded cover header</li>
          <li>• Overall Security Score &amp; coverage %</li>
          <li>• Category-by-category breakdown</li>
          <li>• Breach check findings &amp; dates</li>
          <li>• Password audit metadata summary</li>
          <li>• Recent URL/Website/SSL/DNS scans</li>
          <li>• Actionable recommendations checklist</li>
          <li>• Privacy &amp; disclaimer footer</li>
        </ul>

        <Banner tone="success">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            Plaintext passwords, hashes, session tokens, and API secrets are never included in exported reports.
          </span>
        </Banner>

        <Button onClick={handleDownloadPdf} loading={downloading} size="lg">
          <Download className="w-4 h-4" /> Generate &amp; Download PDF Report
        </Button>
      </GlassCard>
    </div>
  );
}
