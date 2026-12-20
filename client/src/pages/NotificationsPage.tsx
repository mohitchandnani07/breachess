import { useEffect, useState } from 'react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import type { NotificationItem } from '../types';
import { Button, EmptyState, GlassCard, PageHeader } from '../components/ui';
import { useToast } from '../contexts/ToastContext';

export function NotificationsPage() {
  const toast = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/notifications');
      setItems(res.notifications || []);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAll = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    toast.success('All notifications marked read.');
  };

  const remove = async (id: string) => {
    await apiRequest(`/notifications/${id}`, { method: 'DELETE' });
    setItems((prev) => prev.filter((n) => n.id !== id));
  };

  const unread = items.filter((i) => !i.read).length;

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Security alerts, scan warnings, and account updates."
        icon={<Bell className="w-5 h-5" />}
        actions={
          unread > 0 && (
            <Button variant="secondary" size="sm" onClick={markAll}>
              <CheckCheck className="w-4 h-4" /> Mark All Read ({unread})
            </Button>
          )
        }
      />

      <GlassCard>
        {loading ? (
          <div className="h-40 flex items-center justify-center text-sm text-slate-400">Loading notifications...</div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Bell className="w-6 h-6" />}
            title="You're all caught up"
            description="No notifications yet. High-risk scan alerts and account updates will appear here."
          />
        ) : (
          <div className="space-y-2.5">
            {items.map((n) => (
              <div
                key={n.id}
                className={`p-3.5 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  n.read
                    ? 'border-slate-500/15 bg-slate-500/5 opacity-80'
                    : 'border-cyan-500/35 bg-cyan-500/10'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    {!n.read && <span className="w-2 h-2 rounded-full bg-cyan-400" />}
                    <span className="text-[10px] font-bold uppercase text-cyan-400">{n.category}</span>
                    <span className="text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</span>
                  </div>
                  <div className="text-sm font-semibold">{n.title}</div>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--cs-text-muted)' }}>{n.message}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {n.link && (
                    <Link to={n.link} className="text-xs text-cyan-400 hover:underline px-2">View</Link>
                  )}
                  {!n.read && (
                    <Button variant="secondary" size="sm" onClick={() => markRead(n.id)}>Mark read</Button>
                  )}
                  <button
                    type="button"
                    onClick={() => remove(n.id)}
                    className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/15 cursor-pointer"
                    aria-label="Delete notification"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
