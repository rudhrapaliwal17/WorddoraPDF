import { AlertCircle, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import type {
  AdminAuditLog,
  AdminOverviewData,
  AppSettings,
  FeedbackItem,
  ToolDefinition,
} from '../types/pdf';

interface AdminPageProps {
  onCatalogRefresh: () => Promise<void>;
  onNavigate: (path: string) => void;
}

export function AdminPage({ onCatalogRefresh, onNavigate }: AdminPageProps) {
  const { ready, user, session, isAdmin, ownerEmail } = useAuth();
  const [tab, setTab] = useState<'overview' | 'tools' | 'feedback' | 'settings' | 'logs'>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [tools, setTools] = useState<ToolDefinition[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  const [fbCategoryFilter, setFbCategoryFilter] = useState('All');
  const [fbStatusFilter, setFbStatusFilter] = useState('All');

  const fetchDashboard = useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load admin dashboard.');
      setOverview(data.overview);
      setTools(data.tools);
      setSettings(data.settings);
      setFeedback(data.feedback || []);
      setAuditLogs(data.auditLogs || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Access denied.');
    } finally {
      setLoading(false);
    }
  }, [session?.access_token]);

  useEffect(() => {
    if (ready && isAdmin && session?.access_token) {
      fetchDashboard();
    } else if (ready) {
      setLoading(false);
    }
  }, [ready, isAdmin, session?.access_token, fetchDashboard]);

  const updateTool = async (slug: string, patch: Partial<ToolDefinition>) => {
    if (!session?.access_token) return;
    setToast('');
    const res = await fetch(`/api/admin/tools/${slug}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setTools(data.tools);
      setToast(`Updated "${slug}".`);
      await onCatalogRefresh();
    }
  };

  const saveGlobalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.access_token || !settings) return;
    setToast('');
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      setToast('Global limits and maintenance settings saved.');
      await onCatalogRefresh();
    }
  };

  const updateFeedbackStatus = async (id: string, status: FeedbackItem['status']) => {
    if (!session?.access_token) return;
    const res = await fetch(`/api/admin/feedback/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const data = await res.json();
      setFeedback(data.feedback);
      setToast('Feedback status updated.');
    }
  };

  if (!ready || loading) {
    return (
      <div className="bg-[#F8FAFC] min-h-[calc(100vh-8rem)] flex items-center justify-center gap-2 text-sm text-slate-600">
        <Loader2 className="w-4 h-4 animate-spin text-emerald-700" aria-hidden="true" />
        <span>Verifying admin permissions...</span>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="bg-[#F8FAFC] min-h-[calc(100vh-8rem)] py-16 px-4">
        <div className="max-w-lg mx-auto border border-slate-200 rounded-lg p-6 sm:p-8 bg-white text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-red-700 mx-auto" aria-hidden="true" />
          <h1 className="font-display font-bold text-2xl text-[#0F172A]">Owner Admin Access Required</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            This dashboard is restricted to the verified owner account ({ownerEmail}). Standard user accounts cannot access admin routes.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-md min-h-[42px]"
            >
              Sign In as Owner
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-5 py-2.5 text-sm font-semibold text-slate-700 border border-slate-300 rounded-md min-h-[42px]"
            >
              Back Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const filteredFeedback = feedback.filter((f) => {
    const catOk = fbCategoryFilter === 'All' || f.category === fbCategoryFilter;
    const statusOk = fbStatusFilter === 'All' || f.status === fbStatusFilter;
    return catOk && statusOk;
  });

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-8rem)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F172A]">Owner Admin Dashboard</h1>
            <p className="text-sm text-slate-600 mt-1">
              Signed in as verified owner <span className="font-mono text-xs">{user.email}</span>
            </p>
          </div>
          {toast && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              <span>{toast}</span>
            </div>
          )}
        </div>

        {error && (
          <div className="p-4 rounded-md bg-red-50 border border-red-200 text-sm text-red-900 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-slate-200">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'tools', label: 'PDF Tools' },
            { id: 'feedback', label: `Feedback (${feedback.length})` },
            { id: 'settings', label: 'Limits & Maintenance' },
            { id: 'logs', label: 'Audit Log' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-4 py-2 text-sm font-medium rounded-md whitespace-nowrap shrink-0 min-h-[40px] ${
                tab === item.id ? 'bg-[#0F172A] text-white' : 'text-slate-600 hover:bg-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Overview Tab */}
        {tab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="border border-slate-200 rounded-lg p-5 bg-white">
                <p className="text-xs text-slate-500">Registered Users</p>
                <p className="font-mono text-2xl font-bold text-[#0F172A] mt-1">
                  {overview.registeredUsersCount !== null ? overview.registeredUsersCount : '—'}
                </p>
              </div>
              <div className="border border-slate-200 rounded-lg p-5 bg-white">
                <p className="text-xs text-slate-500">Successful Conversions</p>
                <p className="font-mono text-2xl font-bold text-emerald-700 mt-1">
                  {overview.totalProcessedJobs}
                </p>
              </div>
              <div className="border border-slate-200 rounded-lg p-5 bg-white">
                <p className="text-xs text-slate-500">Failed Jobs</p>
                <p className="font-mono text-2xl font-bold text-red-700 mt-1">
                  {overview.totalFailedJobs}
                </p>
              </div>
              <div className="border border-slate-200 rounded-lg p-5 bg-white">
                <p className="text-xs text-slate-500">Active Temporary Outputs</p>
                <p className="font-mono text-2xl font-bold text-[#0F172A] mt-1">
                  {overview.activeTempJobs}
                </p>
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="font-display font-bold text-base text-[#0F172A]">
                  Aggregate Tool Usage (Totals Only — Zero Filenames Stored)
                </h2>
              </div>
              {overview.usageByTool.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No conversions recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Tool</th>
                        <th className="px-5 py-3 font-semibold text-right">Succeeded</th>
                        <th className="px-5 py-3 font-semibold text-right">Failed</th>
                        <th className="px-5 py-3 font-semibold text-right">Last Used</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.usageByTool.map((row) => (
                        <tr key={row.tool_slug}>
                          <td className="px-5 py-3 font-medium text-[#0F172A]">{row.tool_slug}</td>
                          <td className="px-5 py-3 text-right font-mono text-emerald-700">
                            {row.success_count}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-red-700">
                            {row.failure_count}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-slate-500">
                            {row.last_used_at ? new Date(row.last_used_at).toLocaleString() : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tools Tab */}
        {tab === 'tools' && (
          <div className="border border-slate-200 rounded-lg bg-white overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">Tool Title & Category</th>
                  <th className="px-4 py-3 font-semibold">Max MB</th>
                  <th className="px-4 py-3 font-semibold">Max Pages</th>
                  <th className="px-4 py-3 font-semibold text-right">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tools.map((t) => (
                  <tr key={t.slug}>
                    <td className="px-4 py-3 font-mono w-20">
                      <input
                        type="number"
                        min={1}
                        max={99}
                        defaultValue={t.sortOrder}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (val !== t.sortOrder) updateTool(t.slug, { sortOrder: val });
                        }}
                        className="w-16 px-2 py-1 border border-slate-300 rounded text-xs"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0F172A]">{t.title}</p>
                      <p className="text-xs text-slate-500">{t.category}</p>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <input
                        type="number"
                        min={1}
                        max={25}
                        defaultValue={t.maxFileSizeMb}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (val !== t.maxFileSizeMb) updateTool(t.slug, { maxFileSizeMb: val });
                        }}
                        className="w-16 px-2 py-1 border border-slate-300 rounded text-xs"
                      />
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        defaultValue={t.maxPages}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (val !== t.maxPages) updateTool(t.slug, { maxPages: val });
                        }}
                        className="w-16 px-2 py-1 border border-slate-300 rounded text-xs"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => updateTool(t.slug, { enabled: !t.enabled })}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                          t.enabled
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {t.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Feedback Tab */}
        {tab === 'feedback' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <select
                value={fbCategoryFilter}
                onChange={(e) => setFbCategoryFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="All">All Categories</option>
                <option value="Suggestion">Suggestion</option>
                <option value="Bug Report">Bug Report</option>
                <option value="Conversion Problem">Conversion Problem</option>
                <option value="General Feedback">General Feedback</option>
              </select>
              <select
                value={fbStatusFilter}
                onChange={(e) => setFbStatusFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="All">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Reviewed">Reviewed</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>

            {filteredFeedback.length === 0 ? (
              <div className="border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500 bg-white">
                No feedback matches the selected filters.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredFeedback.map((fb) => (
                  <div
                    key={fb.id}
                    className="border border-slate-200 rounded-lg p-5 bg-white flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <p className="text-xs text-slate-500 font-mono">
                        {fb.category} · Rating {fb.rating}/5 · {new Date(fb.created_at).toLocaleString()}
                      </p>
                      <p className="text-sm text-[#0F172A] leading-relaxed">{fb.message}</p>
                    </div>
                    <select
                      value={fb.status}
                      onChange={(e) => updateFeedbackStatus(fb.id, e.target.value as FeedbackItem['status'])}
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-md bg-white shrink-0"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Reviewed">Reviewed</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Global Settings Tab */}
        {tab === 'settings' && settings && (
          <form onSubmit={saveGlobalSettings} className="border border-slate-200 rounded-lg p-6 bg-white max-w-2xl space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-[#0F172A] mb-1">Global max file size (MB)</label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={settings.maxFileSizeMb}
                  onChange={(e) => setSettings({ ...settings, maxFileSizeMb: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#0F172A] mb-1">Global max pages</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={settings.maxPages}
                  onChange={(e) => setSettings({ ...settings, maxPages: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#0F172A] mb-1">Max batch files</label>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={settings.maxBatchFiles}
                  onChange={(e) => setSettings({ ...settings, maxBatchFiles: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#0F172A] mb-1">Rate limit (jobs / min)</label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={settings.rateLimitPerMin}
                  onChange={(e) => setSettings({ ...settings, rateLimitPerMin: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-[#0F172A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.maintenanceEnabled}
                  onChange={(e) => setSettings({ ...settings, maintenanceEnabled: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span>Enable site-wide maintenance pause</span>
              </label>
              <input
                type="text"
                value={settings.maintenanceNotice}
                onChange={(e) => setSettings({ ...settings, maintenanceNotice: e.target.value })}
                placeholder="Optional maintenance notice banner..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md min-h-[42px]"
            >
              Save Settings
            </button>
          </form>
        )}

        {/* Audit Logs Tab */}
        {tab === 'logs' && (
          <div className="border border-slate-200 rounded-lg bg-white overflow-x-auto">
            {auditLogs.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No admin actions logged yet.</p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Timestamp</th>
                    <th className="px-4 py-3 font-semibold">Admin</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                    <th className="px-4 py-3 font-semibold">Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{log.admin_email}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[#0F172A]">{log.action}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{log.target}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
