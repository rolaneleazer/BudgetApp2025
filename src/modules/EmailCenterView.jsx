import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Clock,
  Code2,
  Eye,
  History,
  Mail,
  Monitor,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Smartphone,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { KpiCard } from '@/components/tremor/AnalyticsKit';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  EmptyState,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/primitives';
import {
  DEFAULT_EMAIL_TEMPLATE,
  EMAIL_TEMPLATE_VARIABLES,
  normalizeEmailTemplate,
  renderEmailReport,
} from '@/lib/emailTemplate';
import { cn } from '@/lib/utils';

const CENTER_TABS = [
  { id: 'schedules', label: 'Schedules' },
  { id: 'history', label: 'Delivery History' },
  { id: 'customizer', label: 'Content Customizer' },
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const REPORT_RANGE_LABELS = {
  current: 'Current Month',
  '3m': 'Last 3 Months',
  ytd: 'Year to Date',
  '12m': 'Last 12 Months',
};

const SECTION_TOGGLES = [
  { key: 'kpis', label: 'Executive KPI Summary', desc: 'Net Worth, Period Income, Outflows, and Savings Rate' },
  { key: 'accounts', label: 'Accounts & Live Balances', desc: 'List of bank, digital wallet, and investment balances' },
  { key: 'cashflow', label: 'Monthly Cashflow Table', desc: 'Income, outflows, and net savings by month' },
  { key: 'debts', label: 'Debts & Credit Cards', desc: 'Outstanding statement balances per card' },
  { key: 'receivables', label: 'Upcoming Receivables Preview', desc: 'Planned bonuses & TD interest (noted as excluded from Net Worth)' },
  { key: 'goals', label: 'Active Major Goals', desc: 'Target milestones currently in progress' },
];

function formatScheduleCadence(s) {
  if (!s) return '—';
  const tz = s.timezone || 'Asia/Manila';
  if (s.frequency === 'minutes') {
    return `Every ${s.day_of_month || 15} min`;
  }
  if (s.frequency === 'weekly') {
    const day = WEEKDAYS[Number(s.day_of_week ?? 1)] || 'Monday';
    return `Weekly · ${day} at ${s.time || '08:00'} (${tz})`;
  }
  if (s.frequency === 'monthly') {
    return `Monthly · Day ${s.day_of_month || 1} at ${s.time || '08:00'} (${tz})`;
  }
  return `Daily at ${s.time || '08:00'} (${tz})`;
}

function formatDateTime(iso) {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function EmailCenterView({
  session,
  isAdmin = false,
  users = [],
  budgetData = {},
  setBudgetData,
  accounts = [],
  debts = [],
  majorExpenses = [],
  credits = [],
  readOnly = false,
  canWrite = true,
  canUpdate = true,
}) {
  const [activeTab, setActiveTab] = useState('schedules');
  const [loading, setLoading] = useState(false);
  const [schedules, setSchedules] = useState([]);
  const [logs, setLogs] = useState([]);
  const [apiNotice, setApiNotice] = useState('');

  // Create Schedule modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [schedForm, setSchedForm] = useState({
    targetUserId: session?.user?.id || '',
    frequency: 'weekly',
    time: '08:00',
    day_of_week: 1,
    day_of_month: 1,
    interval_minutes: 30,
    report_range: 'current',
    timezone: 'Asia/Manila',
  });

  // Schedule actions state
  const [triggeringId, setTriggeringId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [schedSearch, setSchedSearch] = useState('');

  // Delivery history filters
  const [logStatusFilter, setLogStatusFilter] = useState('all'); // all | success | failure
  const [logUserFilter, setLogUserFilter] = useState('all');
  const [logSearch, setLogSearch] = useState('');

  // Content Customizer state
  const [templateTargetUserId, setTemplateTargetUserId] = useState(session?.user?.id || '');
  const [templateLoading, setTemplateLoading] = useState(false);
  const [templateSaving, setTemplateSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [previewRange, setPreviewRange] = useState('current');
  const [previewViewport, setPreviewViewport] = useState('desktop'); // desktop | mobile
  const [template, setTemplate] = useState(() =>
    normalizeEmailTemplate(budgetData?.emailTemplate)
  );
  const [remotePreviewData, setRemotePreviewData] = useState(null);

  const accessToken = session?.access_token || '';
  const currentUserId = session?.user?.id || '';

  // Unified user list for Admin selectors (always includes current signed-in user)
  const selectableUsers = useMemo(() => {
    const map = new Map();
    if (session?.user?.id) {
      map.set(session.user.id, {
        id: session.user.id,
        email: session.user.email || '',
        fullName:
          session.user.user_metadata?.full_name ||
          session.user.user_metadata?.name ||
          session.user.email?.split('@')[0] ||
          'Your Account',
        isSelf: true,
      });
    }
    (Array.isArray(users) ? users : []).forEach((u) => {
      if (!u?.id) return;
      if (!map.has(u.id)) {
        map.set(u.id, {
          id: u.id,
          email: u.email || '',
          fullName: u.fullName || u.email?.split('@')[0] || 'User',
          isSelf: u.id === currentUserId,
        });
      }
    });
    return Array.from(map.values());
  }, [session?.user, users, currentUserId]);

  useEffect(() => {
    if (currentUserId && !schedForm.targetUserId) {
      setSchedForm((f) => ({ ...f, targetUserId: currentUserId }));
    }
    if (currentUserId && !templateTargetUserId) {
      setTemplateTargetUserId(currentUserId);
    }
  }, [currentUserId, schedForm.targetUserId, templateTargetUserId]);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    }),
    [accessToken]
  );

  // ─── FETCH SCHEDULES & DELIVERY LOGS ───────────────────────────────────
  const fetchAllEmailData = useCallback(async () => {
    if (!accessToken) {
      setApiNotice('Sign in with a connected cloud account to manage server email schedules and logs.');
      return;
    }
    setLoading(true);
    setApiNotice('');
    try {
      const scopeParam = isAdmin ? 'scope=all' : '';
      const [schedRes, logRes] = await Promise.all([
        fetch(`/api/schedules${scopeParam ? `?${scopeParam}` : ''}`, { headers: authHeaders }),
        fetch(`/api/schedules?action=logs${scopeParam ? `&${scopeParam}` : ''}&limit=100`, {
          headers: authHeaders,
        }),
      ]);

      const schedJson = await schedRes.json().catch(() => ({}));
      const logJson = await logRes.json().catch(() => ({}));

      if (!schedRes.ok) {
        setApiNotice(schedJson.error || 'Could not load schedules from server.');
      } else {
        setSchedules(Array.isArray(schedJson.schedules) ? schedJson.schedules : []);
      }

      if (logRes.ok) {
        setLogs(Array.isArray(logJson.logs) ? logJson.logs : []);
      }
    } catch (err) {
      setApiNotice(err?.message || 'Unable to reach Email Scheduler API.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, isAdmin, authHeaders]);

  useEffect(() => {
    fetchAllEmailData();
  }, [fetchAllEmailData]);

  // Load selected user's saved email template when target user changes in Customizer
  useEffect(() => {
    const effectiveTarget = templateTargetUserId || currentUserId;
    if (!effectiveTarget) return;

    if (effectiveTarget === currentUserId && !accessToken) {
      setTemplate(normalizeEmailTemplate(budgetData?.emailTemplate));
      setRemotePreviewData(null);
      return;
    }

    if (!accessToken) return;
    let cancelled = false;
    setTemplateLoading(true);
    fetch(`/api/schedules?action=template&targetUserId=${encodeURIComponent(effectiveTarget)}`, {
      headers: authHeaders,
    })
      .then((res) => res.json().then((j) => ({ ok: res.ok, json: j })))
      .then(({ ok, json }) => {
        if (cancelled) return;
        if (ok && json.template) {
          setTemplate(normalizeEmailTemplate(json.template));
          setRemotePreviewData(
            effectiveTarget === currentUserId ? null : json.previewUserData || {}
          );
        } else if (effectiveTarget === currentUserId) {
          setTemplate(normalizeEmailTemplate(budgetData?.emailTemplate));
          setRemotePreviewData(null);
        }
      })
      .catch(() => {
        if (!cancelled && effectiveTarget === currentUserId) {
          setTemplate(normalizeEmailTemplate(budgetData?.emailTemplate));
        }
      })
      .finally(() => {
        if (!cancelled) setTemplateLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [templateTargetUserId, currentUserId, accessToken, authHeaders]);

  // ─── SCHEDULE ACTIONS ──────────────────────────────────────────────────
  const handleCreateSchedule = async (e) => {
    e.preventDefault();
    if (!accessToken || readOnly || !canWrite) return;
    setCreating(true);
    try {
      const payload = {
        frequency: schedForm.frequency,
        time: schedForm.frequency === 'minutes' ? '00:00' : schedForm.time,
        day_of_week: schedForm.frequency === 'weekly' ? Number(schedForm.day_of_week) : null,
        day_of_month:
          schedForm.frequency === 'monthly'
            ? Number(schedForm.day_of_month)
            : schedForm.frequency === 'minutes'
              ? Number(schedForm.interval_minutes)
              : null,
        report_range: schedForm.report_range,
        timezone: schedForm.timezone,
        ...(isAdmin && schedForm.targetUserId ? { targetUserId: schedForm.targetUserId } : {}),
      };

      const res = await fetch('/api/schedules', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to create email schedule.');
        return;
      }
      toast.success(
        `Scheduled ${payload.frequency} report for ${json.schedule?.user_email || 'selected account'}`
      );
      setCreateOpen(false);
      await fetchAllEmailData();
    } catch (err) {
      toast.error(err?.message || 'Network error creating schedule.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleSchedule = async (sched) => {
    if (!accessToken || readOnly || !canUpdate) return;
    setTogglingId(sched.id);
    try {
      const res = await fetch(`/api/schedules?id=${encodeURIComponent(sched.id)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ enabled: !sched.enabled }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to update schedule status.');
        return;
      }
      setSchedules((prev) =>
        prev.map((s) => (s.id === sched.id ? { ...s, enabled: !sched.enabled } : s))
      );
      toast.success(!sched.enabled ? 'Schedule enabled' : 'Schedule paused');
    } catch (err) {
      toast.error(err?.message || 'Error updating schedule.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleTriggerNow = async (sched) => {
    if (!accessToken || readOnly) return;
    setTriggeringId(sched.id);
    try {
      const res = await fetch(`/api/schedules?action=trigger&id=${encodeURIComponent(sched.id)}`, {
        method: 'POST',
        headers: authHeaders,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.status === 'failure') {
        toast.error(json.error || 'Email delivery failed — check Delivery History for details.');
      } else {
        toast.success(json.message || `Email delivered to ${sched.user_email || 'recipient'}`);
      }
      await fetchAllEmailData();
    } catch (err) {
      toast.error(err?.message || 'Error triggering email.');
    } finally {
      setTriggeringId(null);
    }
  };

  const handleDeleteSchedule = async (id) => {
    if (!accessToken || readOnly || !canUpdate) return;
    try {
      const res = await fetch(`/api/schedules?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast.error(json.error || 'Failed to delete schedule.');
        return;
      }
      setSchedules((prev) => prev.filter((s) => s.id !== id));
      setConfirmDeleteId(null);
      toast.success('Email schedule deleted');
    } catch (err) {
      toast.error(err?.message || 'Network error deleting schedule.');
    }
  };

  // ─── TEMPLATE CUSTOMIZER & TEST SEND ───────────────────────────────────
  const targetUserMeta = useMemo(
    () =>
      selectableUsers.find((u) => u.id === (templateTargetUserId || currentUserId)) ||
      selectableUsers[0] || {
        id: currentUserId,
        email: session?.user?.email || '',
        fullName: 'User',
      },
    [selectableUsers, templateTargetUserId, currentUserId, session?.user?.email]
  );

  const previewDataPayload = useMemo(() => {
    if (remotePreviewData && templateTargetUserId && templateTargetUserId !== currentUserId) {
      return remotePreviewData;
    }
    return {
      budget_data: budgetData,
      accounts,
      debts,
      major_expenses: majorExpenses,
      credits,
    };
  }, [
    remotePreviewData,
    templateTargetUserId,
    currentUserId,
    budgetData,
    accounts,
    debts,
    majorExpenses,
    credits,
  ]);

  const renderedPreview = useMemo(
    () =>
      renderEmailReport({
        userData: previewDataPayload,
        reportRange: previewRange,
        template,
        userName: targetUserMeta?.fullName || 'there',
      }),
    [previewDataPayload, previewRange, template, targetUserMeta?.fullName]
  );

  const handleCopyVisualToHtml = () => {
    const visualOnly = renderEmailReport({
      userData: previewDataPayload,
      reportRange: previewRange,
      template: { ...template, mode: 'visual' },
      userName: '{{userName}}',
    });
    setTemplate((t) => ({ ...t, mode: 'html', customHtml: visualOnly.html }));
    toast.success('Loaded visual email HTML into Custom HTML editor');
  };

  const handleInsertVariable = (token) => {
    setTemplate((t) => ({
      ...t,
      customHtml: `${t.customHtml || ''}${token}`,
    }));
  };

  const handleSaveTemplate = async () => {
    if (readOnly || !canUpdate) return;
    const effectiveTarget = templateTargetUserId || currentUserId;
    const normalized = normalizeEmailTemplate(template);

    // Sync local state immediately if editing own template
    if (effectiveTarget === currentUserId && typeof setBudgetData === 'function') {
      setBudgetData((prev) => ({ ...prev, emailTemplate: normalized }));
    }

    if (!accessToken) {
      toast.success('Saved email template locally (Demo Mode)');
      return;
    }

    setTemplateSaving(true);
    try {
      const res = await fetch('/api/schedules?action=template', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          targetUserId: effectiveTarget,
          template: normalized,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Could not save template to server.');
        return;
      }
      toast.success(`Saved email template for ${targetUserMeta?.email || 'account'}`);
    } catch (err) {
      toast.error(err?.message || 'Network error saving template.');
    } finally {
      setTemplateSaving(false);
    }
  };

  const handleSendTestEmail = async () => {
    if (!accessToken) {
      toast.error('Sign in to send a live test email.');
      return;
    }
    setSendingTest(true);
    try {
      const res = await fetch('/api/send-report', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          subject: renderedPreview.subject,
          html: renderedPreview.html,
          ...(isAdmin && templateTargetUserId ? { targetUserId: templateTargetUserId } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        toast.error(json.error || 'Test email failed — logged in Delivery History.');
      } else {
        toast.success(`Test email delivered to ${json.recipientEmail || targetUserMeta?.email}`);
      }
      await fetchAllEmailData();
    } catch (err) {
      toast.error(err?.message || 'Network error sending test email.');
    } finally {
      setSendingTest(false);
    }
  };

  // ─── DERIVED KPI & FILTERED LISTS ──────────────────────────────────────
  const kpis = useMemo(() => {
    const activeSchedules = schedules.filter((s) => s.enabled).length;
    const uniqueAccounts = new Set(
      schedules.filter((s) => s.enabled).map((s) => s.user_email || s.user_id)
    ).size;
    const totalLogs = logs.length;
    const successLogs = logs.filter((l) => l.status === 'success').length;
    const successRate = totalLogs > 0 ? (successLogs / totalLogs) * 100 : null;
    const latestLog = logs[0] || null;
    return {
      activeSchedules,
      totalSchedules: schedules.length,
      uniqueAccounts,
      totalLogs,
      successLogs,
      failedLogs: totalLogs - successLogs,
      successRate,
      latestLog,
    };
  }, [schedules, logs]);

  const filteredSchedules = useMemo(() => {
    const q = schedSearch.trim().toLowerCase();
    if (!q) return schedules;
    return schedules.filter(
      (s) =>
        (s.user_email || '').toLowerCase().includes(q) ||
        (s.user_name || '').toLowerCase().includes(q) ||
        (s.frequency || '').toLowerCase().includes(q)
    );
  }, [schedules, schedSearch]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (logStatusFilter !== 'all' && l.status !== logStatusFilter) return false;
      if (isAdmin && logUserFilter !== 'all' && l.user_id !== logUserFilter) return false;
      if (q) {
        const hay = `${l.recipient_email || ''} ${l.user_name || ''} ${l.error_message || ''} ${l.frequency || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, logStatusFilter, logUserFilter, logSearch, isAdmin]);

  return (
    <div className="space-y-5">
      {/* ─── TOP HEADER ──────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="hidden md:block text-lg md:text-xl font-bold tracking-tight text-foreground">
            Email Center
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            {isAdmin
              ? 'Manage scheduled reports for any user account, track delivery success/failures, and customize email content'
              : 'Manage automated email schedules, view delivery history, and customize your financial digest'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={fetchAllEmailData}
            disabled={loading}
            className="h-10 md:h-9 gap-1.5"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          {canWrite && !readOnly && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setSchedForm((f) => ({ ...f, targetUserId: currentUserId || f.targetUserId }));
                setCreateOpen(true);
              }}
              className="h-10 md:h-9 gap-1.5"
            >
              <Plus className="h-4 w-4" />
              <span>New Schedule</span>
            </Button>
          )}
        </div>
      </div>

      {apiNotice && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
          {apiNotice}
        </div>
      )}

      {/* ─── 4-CARD EXECUTIVE KPI STRIP ──────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label="Active Schedules"
          value={String(kpis.activeSchedules)}
          subtext={`${kpis.totalSchedules} total configured`}
          tone="info"
          onClick={() => setActiveTab('schedules')}
        />
        <KpiCard
          label="Scheduled Accounts"
          value={String(kpis.uniqueAccounts)}
          subtext={isAdmin ? 'Across all users' : 'Your account'}
          tone="neutral"
          onClick={() => setActiveTab('schedules')}
        />
        <KpiCard
          label="Delivery Success"
          value={kpis.successRate !== null ? `${kpis.successRate.toFixed(0)}%` : '—'}
          subtext={
            kpis.totalLogs > 0
              ? `${kpis.successLogs} delivered · ${kpis.failedLogs} failed`
              : 'No sends recorded yet'
          }
          tone={kpis.failedLogs > 0 ? 'warning' : 'positive'}
          progress={kpis.successRate ?? undefined}
          onClick={() => setActiveTab('history')}
        />
        <KpiCard
          label="Last Delivery"
          value={
            kpis.latestLog
              ? kpis.latestLog.status === 'success'
                ? 'Delivered'
                : 'Failed'
              : 'None'
          }
          subtext={
            kpis.latestLog
              ? `${kpis.latestLog.recipient_email || 'Account'} · ${formatDateTime(kpis.latestLog.triggered_at)}`
              : 'Send a test email or trigger a schedule'
          }
          tone={
            !kpis.latestLog
              ? 'neutral'
              : kpis.latestLog.status === 'success'
                ? 'positive'
                : 'negative'
          }
          onClick={() => setActiveTab('history')}
        />
      </div>

      {/* ─── IOS SEGMENTED TAB BAR ───────────────────────────────────────── */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-border/75 pb-3">
        <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
          <div
            role="tablist"
            aria-label="Email Center sections"
            className="inline-flex items-center gap-0.5 rounded-[11px] bg-secondary/85 p-[3px]"
          >
            {CENTER_TABS.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.id)}
                  className={cn(
                    'inline-flex items-center justify-center min-h-[34px] md:min-h-[28px] px-3.5 text-xs font-medium rounded-[8px] transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]',
                    active
                      ? 'bg-card text-foreground font-semibold shadow-xs border border-border/60'
                      : 'text-muted-foreground hover:text-foreground border border-transparent'
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-xs text-muted-foreground">
          {isAdmin ? 'Admin Scope · All user accounts' : `Account · ${session?.user?.email || 'Local'}`}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 1: SCHEDULED ACCOUNTS & ADMIN SCHEDULER
      ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'schedules' && (
        <Card className="overflow-hidden">
          <CardHeader className="pb-3.5 border-b border-border/75">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Scheduled Email Accounts</CardTitle>
                <CardDescription>
                  {isAdmin
                    ? 'All user accounts configured to receive automated email digests'
                    : 'Your active automated financial report schedules'}
                </CardDescription>
              </div>
              <div className="relative sm:w-60">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={schedSearch}
                  onChange={(e) => setSchedSearch(e.target.value)}
                  placeholder="Search email or frequency..."
                  className="pl-9"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {filteredSchedules.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Mail}
                  title="No email schedules configured"
                  description={
                    isAdmin
                      ? 'Create an automated report schedule for yourself or any user account.'
                      : 'Schedule daily, weekly, or monthly financial digests delivered straight to your inbox.'
                  }
                  action={
                    canWrite && !readOnly && (
                      <Button size="sm" onClick={() => setCreateOpen(true)}>
                        <Plus className="h-4 w-4" />
                        Create First Schedule
                      </Button>
                    )
                  }
                />
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Recipient Account</TableHead>
                        <TableHead>Schedule</TableHead>
                        <TableHead>Report Range</TableHead>
                        <TableHead>Last Sent</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredSchedules.map((s) => {
                        const isConfirm = confirmDeleteId === s.id;
                        return (
                          <TableRow key={s.id}>
                            <TableCell>
                              <div className="text-sm font-semibold text-foreground">
                                {s.user_name || s.user_email || 'Account'}
                              </div>
                              <div className="text-xs text-muted-foreground font-mono">
                                {s.user_email || s.user_id}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs text-foreground">
                              {formatScheduleCadence(s)}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {REPORT_RANGE_LABELS[s.report_range] || s.report_range || 'Current Month'}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground font-mono tabular-nums whitespace-nowrap">
                              {formatDateTime(s.last_sent_at)}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <Switch
                                  checked={Boolean(s.enabled)}
                                  onCheckedChange={() => handleToggleSchedule(s)}
                                  disabled={togglingId === s.id || readOnly || !canUpdate}
                                  aria-label={`Toggle schedule for ${s.user_email || 'account'}`}
                                />
                                <span
                                  className={cn(
                                    'text-xs font-medium',
                                    s.enabled
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-muted-foreground'
                                  )}
                                >
                                  {s.enabled ? 'Active' : 'Paused'}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={triggeringId === s.id || readOnly}
                                  onClick={() => handleTriggerNow(s)}
                                  className="h-8 px-2.5 text-xs gap-1"
                                >
                                  <Play className="h-3 w-3" />
                                  <span>{triggeringId === s.id ? 'Sending...' : 'Send Now'}</span>
                                </Button>
                                {canUpdate && !readOnly && (
                                  isConfirm ? (
                                    <>
                                      <Button
                                        type="button"
                                        variant="destructiveSolid"
                                        size="sm"
                                        onClick={() => handleDeleteSchedule(s.id)}
                                        className="h-8 px-2.5 text-xs"
                                      >
                                        Confirm
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="h-8 px-2 text-xs"
                                      >
                                        Cancel
                                      </Button>
                                    </>
                                  ) : (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="iconSm"
                                      onClick={() => setConfirmDeleteId(s.id)}
                                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                      aria-label={`Delete schedule for ${s.user_email}`}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  )
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile iOS Cards */}
                <div className="md:hidden divide-y divide-border/75">
                  {filteredSchedules.map((s) => {
                    const isConfirm = confirmDeleteId === s.id;
                    return (
                      <div key={s.id} className="px-4 py-3.5 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-[15px] font-semibold text-foreground truncate">
                              {s.user_name || s.user_email || 'Account'}
                            </div>
                            <div className="text-xs font-mono text-muted-foreground truncate">
                              {s.user_email || s.user_id}
                            </div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {formatScheduleCadence(s)} · {REPORT_RANGE_LABELS[s.report_range] || 'Current Month'}
                            </div>
                            <div className="mt-0.5 text-[11px] font-mono text-muted-foreground">
                              Last sent: {formatDateTime(s.last_sent_at)}
                            </div>
                          </div>
                          <Switch
                            checked={Boolean(s.enabled)}
                            onCheckedChange={() => handleToggleSchedule(s)}
                            disabled={togglingId === s.id || readOnly || !canUpdate}
                            aria-label={`Toggle schedule for ${s.user_email || 'account'}`}
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          {isConfirm ? (
                            <>
                              <Button
                                type="button"
                                variant="destructiveSolid"
                                size="sm"
                                className="flex-1 h-10"
                                onClick={() => handleDeleteSchedule(s.id)}
                              >
                                Confirm Delete
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-10"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="flex-1 h-10 gap-1.5"
                                disabled={triggeringId === s.id || readOnly}
                                onClick={() => handleTriggerNow(s)}
                              >
                                <Play className="h-3.5 w-3.5" />
                                <span>{triggeringId === s.id ? 'Sending...' : 'Send Now'}</span>
                              </Button>
                              {canUpdate && !readOnly && (
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  className="h-10 px-3"
                                  onClick={() => setConfirmDeleteId(s.id)}
                                  aria-label={`Delete schedule for ${s.user_email}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 2: DELIVERY HISTORY (SUCCESS / FAILURE LOGS)
      ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'history' && (
        <Card className="overflow-hidden">
          <CardHeader className="pb-3.5 border-b border-border/75 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Email Delivery History</CardTitle>
                <CardDescription>
                  Complete audit trail of scheduled and manual email sends with exact delivery status
                </CardDescription>
              </div>
              <div className="inline-flex items-center gap-0.5 rounded-[10px] bg-secondary/85 p-[3px] self-start">
                {[
                  { id: 'all', label: `All (${logs.length})` },
                  { id: 'success', label: `Delivered (${kpis.successLogs})` },
                  { id: 'failure', label: `Failed (${kpis.failedLogs})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setLogStatusFilter(f.id)}
                    className={cn(
                      'px-2.5 py-1 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap',
                      logStatusFilter === f.id
                        ? 'bg-card text-foreground font-semibold shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className={cn('relative', isAdmin ? 'sm:col-span-7' : 'sm:col-span-12')}>
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search recipient email or error message..."
                  className="pl-9"
                />
              </div>
              {isAdmin && (
                <div className="sm:col-span-5">
                  <NativeSelect
                    value={logUserFilter}
                    onChange={(e) => setLogUserFilter(e.target.value)}
                    aria-label="Filter logs by user account"
                  >
                    <option value="all">All User Accounts</option>
                    {selectableUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.email})
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {filteredLogs.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={History}
                  title="No delivery logs match"
                  description="Trigger a scheduled report or click Send Test Email in Content Customizer to record your first delivery status."
                />
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Sent At</TableHead>
                        <TableHead>Recipient</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Details</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredLogs.map((l, idx) => {
                        const isSuccess = l.status === 'success';
                        return (
                          <TableRow key={l.id || `${l.triggered_at}-${idx}`}>
                            <TableCell className="font-mono text-xs tabular-nums whitespace-nowrap text-muted-foreground">
                              {formatDateTime(l.triggered_at)}
                            </TableCell>
                            <TableCell>
                              <div className="text-xs font-semibold text-foreground">
                                {l.user_name || l.recipient_email || 'Account'}
                              </div>
                              <div className="font-mono text-[11px] text-muted-foreground">
                                {l.recipient_email || l.user_id}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground capitalize whitespace-nowrap">
                              {l.frequency === 'manual' ? 'Manual / Test' : `Scheduled (${l.frequency || 'auto'})`}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1.5 text-xs font-semibold',
                                  isSuccess
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                )}
                              >
                                {isSuccess ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5 shrink-0" />
                                )}
                                <span>{isSuccess ? 'Delivered' : 'Failed'}</span>
                              </span>
                            </TableCell>
                            <TableCell className="text-xs max-w-[320px]">
                              {isSuccess ? (
                                <span className="text-muted-foreground">Sent successfully via SMTP</span>
                              ) : (
                                <span className="text-rose-600 dark:text-rose-400 break-words">
                                  {l.error_message || 'Delivery failed'}
                                </span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile List */}
                <div className="md:hidden divide-y divide-border/75">
                  {filteredLogs.map((l, idx) => {
                    const isSuccess = l.status === 'success';
                    return (
                      <div key={l.id || `${l.triggered_at}-${idx}`} className="px-4 py-3.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-foreground truncate">
                              {l.recipient_email || l.user_name || 'Account'}
                            </div>
                            <div className="text-[11px] font-mono text-muted-foreground">
                              {formatDateTime(l.triggered_at)} ·{' '}
                              {l.frequency === 'manual' ? 'Manual / Test' : `Scheduled (${l.frequency || 'auto'})`}
                            </div>
                          </div>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 text-xs font-semibold shrink-0',
                              isSuccess
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            )}
                          >
                            {isSuccess ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" />
                            )}
                            {isSuccess ? 'Delivered' : 'Failed'}
                          </span>
                        </div>
                        {!isSuccess && l.error_message && (
                          <div className="text-xs text-rose-600 dark:text-rose-400 break-words">
                            {l.error_message}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 3: EMAIL CONTENT CUSTOMIZER & SANDBOXED LIVE PREVIEW
      ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'customizer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT: EDITOR CONTROLS */}
          <Card className="lg:col-span-5 overflow-hidden">
            <CardHeader className="pb-3.5 border-b border-border/75 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Email Content Customizer</CardTitle>
                  <CardDescription>
                    Customize subject, visible sections, theme, or raw HTML template
                  </CardDescription>
                </div>
                {templateLoading && <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" />}
              </div>

              {isAdmin && (
                <div className="space-y-1">
                  <Label htmlFor="tpl-target-user" className="text-xs flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    Customize Template For Account
                  </Label>
                  <NativeSelect
                    id="tpl-target-user"
                    value={templateTargetUserId || currentUserId}
                    onChange={(e) => setTemplateTargetUserId(e.target.value)}
                  >
                    {selectableUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.isSelf ? `Yourself (${u.email})` : `${u.fullName} (${u.email})`}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}

              {/* Builder Mode Segmented Control */}
              <div className="grid grid-cols-2 gap-1 rounded-[11px] bg-secondary/85 p-[3px]">
                <button
                  type="button"
                  onClick={() => setTemplate((t) => ({ ...t, mode: 'visual' }))}
                  className={cn(
                    'inline-flex items-center justify-center gap-1.5 min-h-[34px] md:min-h-[28px] rounded-[8px] text-xs font-medium transition-all cursor-pointer',
                    template.mode === 'visual'
                      ? 'bg-card text-foreground font-semibold shadow-xs border border-border/60'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Palette className="h-3.5 w-3.5" />
                  <span>Visual Builder</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTemplate((t) => ({ ...t, mode: 'html' }))}
                  className={cn(
                    'inline-flex items-center justify-center gap-1.5 min-h-[34px] md:min-h-[28px] rounded-[8px] text-xs font-medium transition-all cursor-pointer',
                    template.mode === 'html'
                      ? 'bg-card text-foreground font-semibold shadow-xs border border-border/60'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>Custom HTML</span>
                </button>
              </div>
            </CardHeader>

            <CardContent className="p-4 space-y-4">
              {/* Subject Line (Applies to both Visual and Custom HTML modes) */}
              <div className="space-y-1.5">
                <Label htmlFor="tpl-subject">Email Subject Line</Label>
                <Input
                  id="tpl-subject"
                  value={template.subject}
                  onChange={(e) => setTemplate((t) => ({ ...t, subject: e.target.value }))}
                  placeholder="Financial Digest — {{month}}"
                  disabled={readOnly}
                />
                <div className="text-[11px] text-muted-foreground">
                  Supports tokens like <span className="font-mono">{'{{month}}'}</span>,{' '}
                  <span className="font-mono">{'{{netWorth}}'}</span>,{' '}
                  <span className="font-mono">{'{{userName}}'}</span>
                </div>
              </div>

              {template.mode === 'visual' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="tpl-title">Header Title</Label>
                      <Input
                        id="tpl-title"
                        value={template.headerTitle}
                        onChange={(e) => setTemplate((t) => ({ ...t, headerTitle: e.target.value }))}
                        disabled={readOnly}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="tpl-theme">Email Theme</Label>
                      <NativeSelect
                        id="tpl-theme"
                        value={template.theme}
                        onChange={(e) => setTemplate((t) => ({ ...t, theme: e.target.value }))}
                        disabled={readOnly}
                      >
                        <option value="dark">Dark Finance</option>
                        <option value="light">Crisp Light</option>
                      </NativeSelect>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="tpl-subtitle">Header Subtitle</Label>
                    <Input
                      id="tpl-subtitle"
                      value={template.headerSubtitle}
                      onChange={(e) => setTemplate((t) => ({ ...t, headerSubtitle: e.target.value }))}
                      disabled={readOnly}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="tpl-greeting">Intro Greeting</Label>
                    <Textarea
                      id="tpl-greeting"
                      rows={2}
                      value={template.greeting}
                      onChange={(e) => setTemplate((t) => ({ ...t, greeting: e.target.value }))}
                      disabled={readOnly}
                    />
                  </div>

                  {/* Financial Section Toggles */}
                  <div className="space-y-2 pt-1">
                    <Label>Included Financial Sections</Label>
                    <div className="rounded-2xl border border-border/80 divide-y divide-border/75 overflow-hidden">
                      {SECTION_TOGGLES.map((sec) => (
                        <div
                          key={sec.key}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-card"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-foreground">{sec.label}</div>
                            <div className="text-[11px] text-muted-foreground">{sec.desc}</div>
                          </div>
                          <Switch
                            checked={Boolean(template.sections[sec.key])}
                            onCheckedChange={(checked) =>
                              setTemplate((t) => ({
                                ...t,
                                sections: { ...t.sections, [sec.key]: checked },
                              }))
                            }
                            disabled={readOnly}
                            aria-label={`Include ${sec.label}`}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="tpl-footer">Footer Note</Label>
                    <Input
                      id="tpl-footer"
                      value={template.footerNote}
                      onChange={(e) => setTemplate((t) => ({ ...t, footerNote: e.target.value }))}
                      disabled={readOnly}
                    />
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="tpl-html">Custom HTML Body</Label>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleCopyVisualToHtml}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      Load Visual HTML
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] text-muted-foreground">Tap a variable to insert:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {EMAIL_TEMPLATE_VARIABLES.map((v) => (
                        <button
                          key={v.token}
                          type="button"
                          onClick={() => handleInsertVariable(v.token)}
                          className="px-2 py-1 text-[11px] font-mono rounded-lg border border-border/80 bg-secondary/60 text-foreground hover:bg-secondary transition-colors cursor-pointer"
                          title={v.label}
                        >
                          {v.token}
                        </button>
                      ))}
                    </div>
                  </div>

                  <Textarea
                    id="tpl-html"
                    rows={12}
                    value={template.customHtml}
                    onChange={(e) => setTemplate((t) => ({ ...t, customHtml: e.target.value }))}
                    placeholder="<html><body><h1>Hi {{userName}}</h1><p>Net Worth: {{netWorth}}</p></body></html>"
                    className="font-mono text-xs leading-relaxed"
                    disabled={readOnly}
                  />
                </div>
              )}

              {/* Save & Reset Actions */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-border/75">
                {canUpdate && !readOnly && (
                  <Button
                    type="button"
                    onClick={handleSaveTemplate}
                    disabled={templateSaving}
                    className="flex-1 h-11 md:h-9 gap-1.5"
                  >
                    <Save className="h-4 w-4" />
                    <span>{templateSaving ? 'Saving...' : 'Save Template'}</span>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleSendTestEmail}
                  disabled={sendingTest || !accessToken}
                  className="flex-1 h-11 md:h-9 gap-1.5"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{sendingTest ? 'Sending...' : 'Send Test Email'}</span>
                </Button>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setTemplate({ ...DEFAULT_EMAIL_TEMPLATE })}
                  className="text-xs text-muted-foreground hover:text-foreground underline cursor-pointer"
                >
                  Reset to default template
                </button>
              </div>
            </CardContent>
          </Card>

          {/* RIGHT: SANDBOXED LIVE PREVIEW */}
          <Card className="lg:col-span-7 overflow-hidden">
            <CardHeader className="pb-3 border-b border-border/75 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-primary" />
                  <CardTitle className="text-base">Live Email Preview</CardTitle>
                </div>

                <div className="flex items-center gap-2">
                  <NativeSelect
                    value={previewRange}
                    onChange={(e) => setPreviewRange(e.target.value)}
                    aria-label="Preview report period"
                    className="h-8 text-xs w-36"
                  >
                    <option value="current">Current Month</option>
                    <option value="3m">Last 3 Months</option>
                    <option value="ytd">Year to Date</option>
                    <option value="12m">Last 12 Months</option>
                  </NativeSelect>

                  <div className="inline-flex items-center rounded-[9px] bg-secondary/85 p-[2px]">
                    <button
                      type="button"
                      onClick={() => setPreviewViewport('desktop')}
                      aria-label="Desktop email preview"
                      className={cn(
                        'inline-flex h-7 w-7 items-center justify-center rounded-[7px] transition-all cursor-pointer',
                        previewViewport === 'desktop'
                          ? 'bg-card text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <Monitor className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewViewport('mobile')}
                      aria-label="Mobile email preview"
                      className={cn(
                        'inline-flex h-7 w-7 items-center justify-center rounded-[7px] transition-all cursor-pointer',
                        previewViewport === 'mobile'
                          ? 'bg-card text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border/75 bg-secondary/35 px-3 py-2 text-xs space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground shrink-0">To:</span>
                  <span className="font-mono text-foreground truncate">
                    {targetUserMeta?.email || 'Not signed in'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground shrink-0">Subject:</span>
                  <span className="font-semibold text-foreground truncate">
                    {renderedPreview.subject}
                  </span>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-4 bg-secondary/25 flex justify-center">
              <div
                className={cn(
                  'w-full overflow-hidden rounded-xl border border-border/80 bg-background transition-[max-width] duration-200',
                  previewViewport === 'mobile' ? 'max-w-[375px]' : 'max-w-full'
                )}
              >
                <iframe
                  title="Email report live preview"
                  sandbox=""
                  srcDoc={renderedPreview.html}
                  className="w-full h-[580px] border-0 bg-transparent"
                />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          CREATE SCHEDULE DIALOG / IPHONE BOTTOM SHEET
      ════════════════════════════════════════════════════════════════════ */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New Email Schedule</DialogTitle>
            <DialogDescription>
              {isAdmin
                ? 'Choose any user account and set how often their financial digest is delivered.'
                : 'Configure automated delivery of your financial report.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSchedule} className="space-y-4">
            {isAdmin && (
              <div className="space-y-1.5">
                <Label htmlFor="sched-target-user">Target User Account</Label>
                <NativeSelect
                  id="sched-target-user"
                  value={schedForm.targetUserId}
                  onChange={(e) => setSchedForm((f) => ({ ...f, targetUserId: e.target.value }))}
                >
                  {selectableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.isSelf ? `Yourself (${u.email})` : `${u.fullName} (${u.email})`}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sched-freq">Frequency</Label>
                <NativeSelect
                  id="sched-freq"
                  value={schedForm.frequency}
                  onChange={(e) => setSchedForm((f) => ({ ...f, frequency: e.target.value }))}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="minutes">Every N Minutes</option>
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sched-range">Report Range</Label>
                <NativeSelect
                  id="sched-range"
                  value={schedForm.report_range}
                  onChange={(e) => setSchedForm((f) => ({ ...f, report_range: e.target.value }))}
                >
                  <option value="current">Current Month</option>
                  <option value="3m">Last 3 Months</option>
                  <option value="ytd">Year to Date</option>
                  <option value="12m">Last 12 Months</option>
                </NativeSelect>
              </div>
            </div>

            {schedForm.frequency === 'weekly' && (
              <div className="space-y-1.5">
                <Label htmlFor="sched-dow">Day of Week</Label>
                <NativeSelect
                  id="sched-dow"
                  value={schedForm.day_of_week}
                  onChange={(e) => setSchedForm((f) => ({ ...f, day_of_week: Number(e.target.value) }))}
                >
                  {WEEKDAYS.map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}

            {schedForm.frequency === 'monthly' && (
              <div className="space-y-1.5">
                <Label htmlFor="sched-dom">Day of Month (1–28)</Label>
                <Input
                  id="sched-dom"
                  type="number"
                  min={1}
                  max={28}
                  value={schedForm.day_of_month}
                  onChange={(e) => setSchedForm((f) => ({ ...f, day_of_month: Number(e.target.value) }))}
                />
              </div>
            )}

            {schedForm.frequency === 'minutes' ? (
              <div className="space-y-1.5">
                <Label htmlFor="sched-mins">Interval (Minutes)</Label>
                <NativeSelect
                  id="sched-mins"
                  value={schedForm.interval_minutes}
                  onChange={(e) => setSchedForm((f) => ({ ...f, interval_minutes: Number(e.target.value) }))}
                >
                  {[5, 10, 15, 20, 30, 45, 60].map((m) => (
                    <option key={m} value={m}>
                      Every {m} minutes
                    </option>
                  ))}
                </NativeSelect>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sched-time" className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    Send Time (24h)
                  </Label>
                  <Input
                    id="sched-time"
                    type="time"
                    value={schedForm.time}
                    onChange={(e) => setSchedForm((f) => ({ ...f, time: e.target.value }))}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sched-tz">Timezone</Label>
                  <NativeSelect
                    id="sched-tz"
                    value={schedForm.timezone}
                    onChange={(e) => setSchedForm((f) => ({ ...f, timezone: e.target.value }))}
                  >
                    <option value="Asia/Manila">Asia/Manila (PHT)</option>
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">America/New_York</option>
                    <option value="America/Los_Angeles">America/Los_Angeles</option>
                    <option value="Pacific/Auckland">Pacific/Auckland (NZ)</option>
                  </NativeSelect>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)} className="w-full sm:w-auto">
                Cancel
              </Button>
              <Button type="submit" disabled={creating} className="w-full sm:w-auto">
                {creating ? 'Creating...' : 'Create Schedule'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
