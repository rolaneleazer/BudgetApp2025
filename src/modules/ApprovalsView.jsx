import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { KpiCard } from '@/components/tremor/AnalyticsKit';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/primitives';
import { cn, formatPeso } from '@/lib/utils';
import { FUND_REQUEST_STATUSES, FUND_REQUEST_TYPES } from '@/lib/fundRequestsEngine';
import { fetchFundRequests, reviewFundRequest } from '@/lib/fundRequestsClient';
import WithdrawTransferSheet from '@/components/fund-requests/WithdrawTransferSheet';
import RequestTrailSheet, {
  formatRequestTimestamp,
  getStatusMeta,
} from '@/components/fund-requests/RequestTrailSheet';

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: FUND_REQUEST_STATUSES.PENDING, label: 'Pending' },
  { id: FUND_REQUEST_STATUSES.APPROVED, label: 'Approved' },
  { id: FUND_REQUEST_STATUSES.REJECTED, label: 'Rejected' },
  { id: FUND_REQUEST_STATUSES.CANCELLED, label: 'Cancelled' },
];

export default function ApprovalsView({
  session,
  isAdmin = false,
  viewingUserId = null,
  accounts = [],
  setAccounts,
  budgetData = {},
  setBudgetData,
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  onSyncFundRequests,
}) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Quick inline confirmation on card: { id, action: 'approve' | 'reject' }
  const [quickConfirm, setQuickConfirm] = useState(null);
  const [quickNote, setQuickNote] = useState('');
  const [processingId, setProcessingId] = useState(null);

  // Sheets
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState(FUND_REQUEST_TYPES.WITHDRAW);
  const [selectedRequest, setSelectedRequest] = useState(null);

  const fmt = (v) => formatPeso(v, fakeMode);
  const canRequestFunds = !readOnly && canWrite && accounts.length > 0;

  const loadRequests = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await fetchFundRequests({
          session,
          isAdmin,
          localBudgetData: budgetData,
        });
        setRequests(Array.isArray(res.requests) ? res.requests : []);
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || 'Could not load withdrawal & transfer requests.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [session, isAdmin, budgetData]
  );

  useEffect(() => {
    loadRequests({ silent: true });
  }, [loadRequests]);

  // Keep selected trail sheet in sync if request updates
  useEffect(() => {
    if (!selectedRequest) return;
    const latest = requests.find((r) => r.id === selectedRequest.id);
    if (latest && latest !== selectedRequest) {
      setSelectedRequest(latest);
    }
  }, [requests, selectedRequest]);

  const counts = useMemo(() => {
    let pending = 0;
    let pendingVolume = 0;
    let approved = 0;
    let approvedVolume = 0;
    let closed = 0;

    requests.forEach((r) => {
      const amt = Number(r.amount) || 0;
      if (r.status === FUND_REQUEST_STATUSES.PENDING) {
        pending += 1;
        pendingVolume += amt;
      } else if (r.status === FUND_REQUEST_STATUSES.APPROVED) {
        approved += 1;
        approvedVolume += amt;
      } else {
        closed += 1;
      }
    });

    return {
      total: requests.length,
      pending,
      pendingVolume,
      approved,
      approvedVolume,
      closed,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (!q) return true;
      return (
        String(r.referenceCode || '').toLowerCase().includes(q) ||
        String(r.fromAccountName || '').toLowerCase().includes(q) ||
        String(r.toAccountName || '').toLowerCase().includes(q) ||
        String(r.destinationLabel || '').toLowerCase().includes(q) ||
        String(r.requesterEmail || '').toLowerCase().includes(q) ||
        String(r.requesterName || '').toLowerCase().includes(q) ||
        String(r.note || '').toLowerCase().includes(q)
      );
    });

    // Put pending requests at the very top when viewing All so admin reviews them first
    return [...list].sort((a, b) => {
      if (statusFilter === 'all') {
        const aPend = a.status === FUND_REQUEST_STATUSES.PENDING ? 0 : 1;
        const bPend = b.status === FUND_REQUEST_STATUSES.PENDING ? 0 : 1;
        if (aPend !== bPend) return aPend - bPend;
      }
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  }, [requests, statusFilter, typeFilter, searchQuery]);

  const handleQuickDecision = async (reqItem, action) => {
    setProcessingId(reqItem.id);
    try {
      const res = await reviewFundRequest({
        session,
        request: reqItem,
        action,
        reviewNote: quickNote.trim(),
        activeViewingUserId: viewingUserId,
        accounts,
        setAccounts,
        budgetData,
        setBudgetData,
        onSyncFundRequests,
      });

      if (action === 'approve') {
        const emailNote =
          res.requesterEmailStatus?.status === 'sent'
            ? 'Confirmation email sent to requester.'
            : 'Account balances and passbook logs updated.';
        toast.success(`Approved ${reqItem.referenceCode}`, { description: emailNote });
      } else {
        toast.success(`Rejected ${reqItem.referenceCode}`, {
          description: 'No balances were changed.',
        });
      }

      setQuickConfirm(null);
      setQuickNote('');
      await loadRequests({ silent: true });
    } catch (err) {
      toast.error(err?.message || `Could not ${action} request.`);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-4 md:space-y-5 pb-6">
      {/* ─── HEADER ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary shrink-0" />
            {isAdmin ? 'Approvals & Audit Trail' : 'My Withdrawal & Transfer Requests'}
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
            {isAdmin
              ? 'Review every withdrawal and transfer request before account balances update.'
              : 'Track your submitted withdrawal and transfer requests and admin approval trail.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => loadRequests()}
            disabled={refreshing}
            className="min-h-[42px] md:min-h-[36px] gap-1.5"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
            Refresh
          </Button>
          {canRequestFunds && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSheetMode(FUND_REQUEST_TYPES.WITHDRAW);
                  setSheetOpen(true);
                }}
                className="min-h-[42px] md:min-h-[36px] gap-1.5 border-rose-500/35 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                Withdraw
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={accounts.length < 2}
                onClick={() => {
                  setSheetMode(FUND_REQUEST_TYPES.TRANSFER);
                  setSheetOpen(true);
                }}
                className="min-h-[42px] md:min-h-[36px] gap-1.5"
              >
                <ArrowDownUp className="h-3.5 w-3.5" />
                Transfer
              </Button>
            </>
          )}
        </div>
      </div>

      {/* ─── KPI SUMMARY STRIP ───────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Pending Approval"
          value={String(counts.pending)}
          subtext={counts.pending > 0 ? 'Waiting for sign-off' : 'All caught up'}
          tone={counts.pending > 0 ? 'warning' : 'positive'}
        />
        <KpiCard
          label="Pending Volume"
          value={fmt(counts.pendingVolume)}
          subtext="Held until approved"
          tone="warning"
        />
        <KpiCard
          label="Approved & Executed"
          value={fmt(counts.approvedVolume)}
          subtext={`${counts.approved} completed ${counts.approved === 1 ? 'request' : 'requests'}`}
          tone="positive"
        />
        <KpiCard
          label="Rejected / Cancelled"
          value={String(counts.closed)}
          subtext={`${counts.total} total trail records`}
          tone="info"
        />
      </div>

      {/* ─── FILTER BAR (MOBILE-FIRST THUMB CONTROLS) ────────────────────── */}
      <Card>
        <CardContent className="p-3.5 md:p-4 space-y-3">
          {/* Status tabs — horizontally scrollable on narrow phones */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-0.5 px-0.5">
            {STATUS_TABS.map((t) => {
              const active = statusFilter === t.id;
              const badgeCount =
                t.id === 'all'
                  ? counts.total
                  : t.id === FUND_REQUEST_STATUSES.PENDING
                    ? counts.pending
                    : requests.filter((r) => r.status === t.id).length;

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStatusFilter(t.id)}
                  className={cn(
                    'min-h-[40px] shrink-0 rounded-xl px-3.5 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5',
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'bg-secondary/75 text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span>{t.label}</span>
                  <span
                    className={cn(
                      'font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md',
                      active
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : t.id === FUND_REQUEST_STATUSES.PENDING && badgeCount > 0
                          ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          : 'bg-background/60 text-muted-foreground'
                    )}
                  >
                    {badgeCount}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search + Type Filter */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reference, account, requester, or note..."
                className="pl-9 min-h-[44px]"
              />
            </div>
            <NativeSelect
              aria-label="Filter by request type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="min-h-[44px]"
            >
              <option value="all">All Types</option>
              <option value={FUND_REQUEST_TYPES.WITHDRAW}>Withdrawals Only</option>
              <option value={FUND_REQUEST_TYPES.TRANSFER}>Transfers Only</option>
            </NativeSelect>
          </div>
        </CardContent>
      </Card>

      {/* ─── REQUEST QUEUE & AUDIT CARDS ─────────────────────────────────── */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 rounded-2xl border border-border bg-card animate-pulse" />
          ))}
        </div>
      ) : filteredRequests.length === 0 ? (
        <Card>
          <CardContent className="p-6">
            <EmptyState
              icon={ShieldCheck}
              title={
                requests.length === 0
                  ? 'No withdrawal or transfer requests yet'
                  : 'No requests match your filters'
              }
              description={
                requests.length === 0
                  ? 'Start a withdrawal or account transfer to log a full audit trail and notify the admin for sign-off.'
                  : 'Try switching the status tab or clearing your search query.'
              }
              action={
                requests.length === 0 && canRequestFunds ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      setSheetMode(FUND_REQUEST_TYPES.WITHDRAW);
                      setSheetOpen(true);
                    }}
                  >
                    <ArrowUpRight className="h-4 w-4" />
                    New Request
                  </Button>
                ) : null
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredRequests.map((reqItem) => {
            const isPending = reqItem.status === FUND_REQUEST_STATUSES.PENDING;
            const isTransfer = reqItem.type === FUND_REQUEST_TYPES.TRANSFER;
            const meta = getStatusMeta(reqItem.status);
            const StatusIcon = meta.icon;
            const isConfirming = quickConfirm?.id === reqItem.id;
            const isBusy = processingId === reqItem.id;
            const trailCount = Array.isArray(reqItem.trail) ? reqItem.trail.length : 0;
            const adminAlertStatus = reqItem.emailNotifications?.adminAlert?.status;

            return (
              <Card
                key={reqItem.id}
                className={cn(
                  'overflow-hidden transition-colors',
                  isPending && 'border-amber-500/45 bg-amber-500/[0.03]'
                )}
              >
                <CardContent className="p-4 space-y-3">
                  {/* Top Row: Type + Reference + Status */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          'inline-flex h-8 w-8 items-center justify-center rounded-xl shrink-0',
                          isTransfer
                            ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        )}
                      >
                        {isTransfer ? (
                          <ArrowDownUp className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-foreground">
                            {isTransfer ? 'Account Transfer' : 'Cash Withdrawal'}
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            {reqItem.referenceCode}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {reqItem.requesterName || reqItem.requesterEmail} ·{' '}
                          {formatRequestTimestamp(reqItem.createdAt)}
                        </div>
                      </div>
                    </div>

                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold shrink-0',
                        meta.bgClass,
                        meta.textClass
                      )}
                    >
                      <StatusIcon className="h-3.5 w-3.5" />
                      {meta.shortLabel}
                    </span>
                  </div>

                  {/* Amount & Route */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl bg-secondary/45 px-3.5 py-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-foreground">
                        <span className="truncate">{reqItem.fromAccountName}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate">
                          {isTransfer ? reqItem.toAccountName : reqItem.destinationLabel}
                        </span>
                      </div>
                      {reqItem.note && (
                        <p className="text-xs text-muted-foreground line-clamp-2">{reqItem.note}</p>
                      )}
                    </div>
                    <div className="font-mono tabular-nums text-xl font-bold text-foreground shrink-0">
                      {fmt(reqItem.amount)}
                    </div>
                  </div>

                  {/* Audit & Email Status Meta Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3 w-3" />
                        Admin alert:{' '}
                        <strong
                          className={cn(
                            'font-semibold',
                            adminAlertStatus === 'sent'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : adminAlertStatus === 'failed'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-foreground'
                          )}
                        >
                          {adminAlertStatus === 'sent'
                            ? 'Emailed'
                            : adminAlertStatus === 'failed'
                              ? 'In-App Only'
                              : 'Logged'}
                        </strong>
                      </span>
                      <span>
                        {trailCount} trail {trailCount === 1 ? 'event' : 'events'}
                      </span>
                    </div>
                    {reqItem.decisionNote && (
                      <span className="truncate max-w-full sm:max-w-[280px] text-foreground/80">
                        Review note: &ldquo;{reqItem.decisionNote}&rdquo;
                      </span>
                    )}
                  </div>

                  {/* Inline Confirm Bar (Admin Quick Decision without window.confirm) */}
                  {isAdmin && isPending && isConfirming ? (
                    <div className="rounded-xl border border-primary/35 bg-card p-3 space-y-2.5">
                      <div className="text-xs font-semibold text-foreground">
                        {quickConfirm.action === 'approve'
                          ? `Approve ${fmt(reqItem.amount)}? Account balances and passbook logs will update immediately.`
                          : `Reject ${reqItem.referenceCode}? No account balances will change.`}
                      </div>
                      <Input
                        value={quickNote}
                        onChange={(e) => setQuickNote(e.target.value)}
                        maxLength={240}
                        placeholder="Optional review note (emailed to requester)"
                        className="min-h-[42px] text-xs"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="touch"
                          disabled={isBusy}
                          onClick={() => {
                            setQuickConfirm(null);
                            setQuickNote('');
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          variant={quickConfirm.action === 'approve' ? 'default' : 'destructive'}
                          size="touch"
                          disabled={isBusy}
                          onClick={() => handleQuickDecision(reqItem, quickConfirm.action)}
                        >
                          {isBusy
                            ? 'Processing...'
                            : quickConfirm.action === 'approve'
                              ? 'Confirm Approve'
                              : 'Confirm Reject'}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {isAdmin && isPending && (
                        <>
                          <Button
                            type="button"
                            size="touch"
                            disabled={isBusy}
                            onClick={() => {
                              setQuickNote('');
                              setQuickConfirm({ id: reqItem.id, action: 'approve' });
                            }}
                            className="flex-1 min-w-[120px] gap-1.5"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Approve
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="touch"
                            disabled={isBusy}
                            onClick={() => {
                              setQuickNote('');
                              setQuickConfirm({ id: reqItem.id, action: 'reject' });
                            }}
                            className="flex-1 min-w-[110px] gap-1.5"
                          >
                            <XCircle className="h-4 w-4" />
                            Reject
                          </Button>
                        </>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="touch"
                        onClick={() => setSelectedRequest(reqItem)}
                        className={cn(
                          'gap-1.5',
                          isAdmin && isPending ? 'w-full sm:w-auto' : 'w-full sm:w-auto ml-auto'
                        )}
                      >
                        View Full Trail
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* ─── BOTTOM SHEETS ───────────────────────────────────────────────── */}
      <WithdrawTransferSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        initialMode={sheetMode}
        accounts={accounts}
        budgetData={budgetData}
        setBudgetData={setBudgetData}
        session={session}
        targetUserId={viewingUserId}
        fakeMode={fakeMode}
        onSubmitted={() => loadRequests({ silent: true })}
        onSyncFundRequests={onSyncFundRequests}
      />

      <RequestTrailSheet
        request={selectedRequest}
        open={Boolean(selectedRequest)}
        onOpenChange={(open) => {
          if (!open) setSelectedRequest(null);
        }}
        isAdmin={isAdmin}
        session={session}
        activeViewingUserId={viewingUserId}
        accounts={accounts}
        setAccounts={setAccounts}
        budgetData={budgetData}
        setBudgetData={setBudgetData}
        fakeMode={fakeMode}
        onUpdated={() => loadRequests({ silent: true })}
        onSyncFundRequests={onSyncFundRequests}
      />
    </div>
  );
}
