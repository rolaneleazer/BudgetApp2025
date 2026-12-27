import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Eye,
  History,
  Landmark,
  Layers,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { AreaChartCard, KpiCard } from '@/components/tremor/AnalyticsKit';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { GroupedRow } from '@/components/ui/ios-grouped';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { DataPagination, PageSizeSelect } from '@/components/ui/data-pagination';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import useInteractiveTable from '@/hooks/useInteractiveTable';
import {
  SortableFilterableHead,
  TableActiveControlsBar,
  TableDragCell,
  TableDragHead,
  getDragRowClassName,
} from '@/components/ui/DataTableControls';
import { saveTableOrderToBudgetData } from '@/lib/tableEngine';
import {
  calcAuditSnapshotBreakdown,
  calcPerAccountAuditSummary,
  cn,
  formatPeso,
  parseCurrencyInputValue,
} from '@/lib/utils';

const SECTIONS = [
  { id: 'reconcile', label: 'Reconcile' },
  { id: 'accounts', label: 'Per-Account Audit' },
  { id: 'history', label: 'Audit History' },
];

const CHART_RANGES = [
  { id: '3m', label: '3M', days: 92 },
  { id: '6m', label: '6M', days: 185 },
  { id: '1y', label: '1Y', days: 366 },
  { id: 'all', label: 'All', days: null },
];

function formatSignedPeso(val, masked = false) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
  const num = Number(val);
  if (Math.abs(num) < 0.01) return formatPeso(0, masked);
  const sign = num > 0 ? '+' : '-';
  return `${sign}${formatPeso(Math.abs(num), masked)}`;
}

export default function ReconcileView({
  accounts = [],
  setAccounts,
  balanceHistory = [],
  setBalanceHistory,
  budgetData = {},
  setBudgetData,
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  canUpdate = true,
}) {
  const [section, setSection] = useState('reconcile');
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [logBalances, setLogBalances] = useState({});
  const [logNote, setLogNote] = useState('');
  const [updateCurr, setUpdateCurr] = useState(true);
  const [accountSearch, setAccountSearch] = useState('');
  const [saveFeedback, setSaveFeedback] = useState(null);

  // Net worth chart range
  const [chartRange, setChartRange] = useState('all');

  // Per-account audit tab filters
  const [auditAccSearch, setAuditAccSearch] = useState('');
  const [auditAccType, setAuditAccType] = useState('all');
  const [auditAccSort, setAuditAccSort] = useState('variance');

  // History filters & delete confirmation
  const [filterSearch, setFilterSearch] = useState('');
  const [confirmDelDate, setConfirmDelDate] = useState(null);

  // Detail sheets
  const [inspectedAccountId, setInspectedAccountId] = useState(null);
  const [inspectedSnapshotDate, setInspectedSnapshotDate] = useState(null);

  const existingSnapshotForDate = useMemo(
    () => (balanceHistory || []).find((h) => h.date === logDate) || null,
    [balanceHistory, logDate]
  );

  // Seed draft balances & note whenever the selected snapshot date changes
  useEffect(() => {
    if (existingSnapshotForDate) {
      const nextBals = {};
      accounts.forEach((a) => {
        if (
          existingSnapshotForDate.balances &&
          Object.prototype.hasOwnProperty.call(existingSnapshotForDate.balances, a.id)
        ) {
          nextBals[a.id] = existingSnapshotForDate.balances[a.id];
        } else {
          nextBals[a.id] = Number(a.balance) || 0;
        }
      });
      setLogBalances(nextBals);
      setLogNote(existingSnapshotForDate.note || '');
    } else {
      const curr = {};
      accounts.forEach((a) => {
        curr[a.id] = Number(a.balance) || 0;
      });
      setLogBalances(curr);
      setLogNote('');
    }
  }, [logDate, existingSnapshotForDate, accounts]);

  const handleBalChange = (id, numericVal) => {
    setLogBalances((prev) => ({
      ...prev,
      [id]: numericVal === '' ? '' : Number(numericVal),
    }));
  };

  const handleMatchAllLive = () => {
    const next = {};
    accounts.forEach((a) => {
      next[a.id] = Number(a.balance) || 0;
    });
    setLogBalances(next);
  };

  const handleMatchSingleLive = (acc) => {
    setLogBalances((prev) => ({
      ...prev,
      [acc.id]: Number(acc.balance) || 0,
    }));
  };

  const handleSave = () => {
    if (!canWrite || readOnly) return;
    const newBals = {};
    accounts.forEach((a) => {
      const parsed = parseCurrencyInputValue(logBalances[a.id]);
      newBals[a.id] = parsed === '' ? 0 : Number(parsed);
    });
    const trimmedNote = logNote.trim();
    const nextEntry = trimmedNote
      ? { date: logDate, balances: newBals, note: trimmedNote }
      : { date: logDate, balances: newBals };

    setBalanceHistory((prev) => {
      const idx = prev.findIndex((h) => h.date === logDate);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = nextEntry;
        return updated;
      }
      return [...prev, nextEntry];
    });

    if (updateCurr && typeof setAccounts === 'function') {
      setAccounts((prev) =>
        prev.map((a) => ({
          ...a,
          balance: Object.prototype.hasOwnProperty.call(newBals, a.id) ? newBals[a.id] : a.balance,
        }))
      );
    }

    setSaveFeedback({
      date: logDate,
      updatedLive: updateCurr,
      wasOverwrite: Boolean(existingSnapshotForDate),
    });
    window.setTimeout(() => setSaveFeedback(null), 4500);
  };

  const loadSnapshotIntoEditor = (date) => {
    setLogDate(date);
    setInspectedAccountId(null);
    setInspectedSnapshotDate(null);
    setSection('reconcile');
  };

  // ─── ENRICHED SNAPSHOT HISTORY ─────────────────────────────────────────
  const sortedHistory = useMemo(() => {
    return [...(balanceHistory || [])]
      .filter((h) => h && typeof h.date === 'string')
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((log, i, arr) => {
        const bals = log.balances || {};
        const total = Object.values(bals).reduce((s, v) => s + (Number(v) || 0), 0);
        const prev = arr[i + 1];
        const prevTot = prev
          ? Object.values(prev.balances || {}).reduce((s, v) => s + (Number(v) || 0), 0)
          : null;
        return {
          ...log,
          note: typeof log.note === 'string' ? log.note : '',
          accountCount: Object.keys(bals).length,
          total,
          change: prevTot !== null ? total - prevTot : null,
        };
      });
  }, [balanceHistory]);

  const lastLog = sortedHistory[0] || null;
  const prevLog = sortedHistory[1] || null;
  const auditedNet = lastLog ? lastLog.total : 0;
  const prevNet = prevLog ? prevLog.total : 0;
  const liveTotal = useMemo(
    () => accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0),
    [accounts]
  );
  const variance = lastLog ? liveTotal - auditedNet : 0;
  const diffVsPrev = lastLog && prevLog ? auditedNet - prevNet : null;
  const isBalanced = !lastLog || Math.abs(variance) < 0.01;

  // ─── LIVE DRAFT METRICS ────────────────────────────────────────────────
  const draftSummary = useMemo(() => {
    let draftTotal = 0;
    let changedCount = 0;
    accounts.forEach((a) => {
      const liveVal = Number(a.balance) || 0;
      const parsed = parseCurrencyInputValue(logBalances[a.id]);
      const draftVal = parsed === '' ? 0 : Number(parsed);
      draftTotal += draftVal;
      if (Math.abs(draftVal - liveVal) >= 0.01) {
        changedCount += 1;
      }
    });
    return {
      draftTotal,
      draftVarianceVsLive: draftTotal - liveTotal,
      changedCount,
    };
  }, [accounts, logBalances, liveTotal]);

  const filteredEditorAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        (a.name || '').toLowerCase().includes(q) ||
        (a.type || '').toLowerCase().includes(q)
    );
  }, [accounts, accountSearch]);

  // ─── PER-ACCOUNT AUDIT ANALYTICS ───────────────────────────────────────
  const perAccountAudit = useMemo(
    () => calcPerAccountAuditSummary(accounts, balanceHistory),
    [accounts, balanceHistory]
  );

  const accountTypes = useMemo(() => {
    const set = new Set(accounts.map((a) => a.type || 'Savings'));
    return ['all', ...Array.from(set)];
  }, [accounts]);

  const filteredAuditAccounts = useMemo(() => {
    const q = auditAccSearch.trim().toLowerCase();
    const list = perAccountAudit.accounts.filter((item) => {
      if (auditAccType !== 'all' && item.type !== auditAccType) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.type.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const sorted = [...list];
    if (auditAccSort === 'variance') {
      sorted.sort((a, b) => Math.abs(b.variance ?? -1) - Math.abs(a.variance ?? -1));
    } else if (auditAccSort === 'balance') {
      sorted.sort((a, b) => b.liveBalance - a.liveBalance);
    } else if (auditAccSort === 'audits') {
      sorted.sort((a, b) => b.auditCount - a.auditCount);
    } else {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    }
    return sorted;
  }, [perAccountAudit.accounts, auditAccSearch, auditAccType, auditAccSort]);

  // ─── NET WORTH CHART DATA ──────────────────────────────────────────────
  const netWorthChartData = useMemo(() => {
    const asc = [...sortedHistory].reverse();
    const rangeMeta = CHART_RANGES.find((r) => r.id === chartRange);
    let sliced = asc;
    if (rangeMeta?.days && asc.length > 0) {
      const latestDate = new Date(asc[asc.length - 1].date);
      if (!Number.isNaN(latestDate.getTime())) {
        const cutoff = new Date(latestDate.getTime() - rangeMeta.days * 86400000);
        const within = asc.filter((item) => {
          const d = new Date(item.date);
          return !Number.isNaN(d.getTime()) && d >= cutoff;
        });
        if (within.length >= 2) sliced = within;
      }
    }
    return sliced.map((h) => ({
      date: h.date,
      label: h.date.slice(5),
      netWorth: Math.round(h.total),
    }));
  }, [sortedHistory, chartRange]);

  // ─── AUDIT HISTORY INTERACTIVE TABLE ───────────────────────────────────
  const filteredHistory = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    if (!q) return sortedHistory;
    return sortedHistory.filter(
      (h) => h.date.toLowerCase().includes(q) || (h.note || '').toLowerCase().includes(q)
    );
  }, [sortedHistory, filterSearch]);

  const auditColumns = useMemo(
    () => [
      { key: 'date', label: 'Date', type: 'date', getValue: (r) => r.date },
      { key: 'note', label: 'Audit Note', type: 'text', getValue: (r) => r.note || '' },
      { key: 'total', label: 'Audited Total', type: 'number', align: 'right', getValue: (r) => r.total },
      { key: 'change', label: 'Change', type: 'number', align: 'right', getValue: (r) => r.change },
      { key: 'accountCount', label: 'Accounts', type: 'number', align: 'right', getValue: (r) => r.accountCount },
    ],
    []
  );

  const auditTable = useInteractiveTable({
    tableId: 'reconcile-audit-table',
    rows: filteredHistory,
    getRowId: (r) => r.date,
    columns: auditColumns,
    manualOrderIds: budgetData?.tableOrders?.['reconcile-audit-table'] || [],
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, 'reconcile-audit-table', nextIds),
    canReorder: Boolean(canUpdate && !readOnly && setBudgetData),
  });

  const auditPagination = usePaginatedList(auditTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${filterSearch}-${auditTable.sortState?.key || ''}-${auditTable.sortState?.dir || ''}-${auditTable.activeFilterCount}`,
  });

  // ─── DETAIL SHEET MODELS ───────────────────────────────────────────────
  const inspectedAccount = useMemo(
    () => (inspectedAccountId ? perAccountAudit.byAccountId[inspectedAccountId] || null : null),
    [inspectedAccountId, perAccountAudit.byAccountId]
  );

  const inspectedSnapshot = useMemo(
    () =>
      inspectedSnapshotDate
        ? calcAuditSnapshotBreakdown(inspectedSnapshotDate, accounts, balanceHistory)
        : null,
    [inspectedSnapshotDate, accounts, balanceHistory]
  );

  // Accounts highlighted in Reconcile sidebar pulse (drifted first, then highest balance)
  const auditPulseAccounts = useMemo(() => {
    return [...perAccountAudit.accounts]
      .sort((a, b) => {
        const av = a.variance !== null ? Math.abs(a.variance) : -1;
        const bv = b.variance !== null ? Math.abs(b.variance) : -1;
        if (bv !== av) return bv - av;
        return b.liveBalance - a.liveBalance;
      })
      .slice(0, 5);
  }, [perAccountAudit.accounts]);

  return (
    <div className="space-y-5">
      {/* ─── TOP HEADER ──────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="hidden md:block text-lg md:text-xl font-bold tracking-tight text-foreground">
            Reconcile &amp; Audit
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            Verify bank statement balances, inspect per-account audit trails, and track net asset growth
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono tabular-nums">
          <span>{sortedHistory.length} snapshots</span>
          <span aria-hidden="true">·</span>
          <span>
            {perAccountAudit.balancedCount}/{accounts.length} balanced
          </span>
        </div>
      </div>

      {/* ─── 4-CARD EXECUTIVE KPI STRIP ──────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label="Last Audit Date"
          value={lastLog?.date || 'Not audited'}
          subtext={
            lastLog
              ? lastLog.note
                ? lastLog.note
                : `${lastLog.accountCount} accounts verified`
              : 'Record your first snapshot'
          }
          tone="info"
          onClick={lastLog ? () => setInspectedSnapshotDate(lastLog.date) : undefined}
        />
        <KpiCard
          label="Audited Net Assets"
          value={formatPeso(auditedNet, fakeMode)}
          subtext={
            diffVsPrev !== null
              ? `${formatSignedPeso(diffVsPrev, fakeMode)} vs ${prevLog.date}`
              : lastLog
                ? 'Initial audit baseline'
                : 'No snapshots yet'
          }
          tone={diffVsPrev !== null && diffVsPrev < 0 ? 'negative' : 'positive'}
          onClick={() => setSection('history')}
        />
        <KpiCard
          label="Live Ledger Total"
          value={formatPeso(liveTotal, fakeMode)}
          subtext={`${accounts.length} active accounts`}
          tone="neutral"
          onClick={() => setSection('accounts')}
        />
        <KpiCard
          label="Reconciliation Variance"
          value={lastLog ? formatSignedPeso(variance, fakeMode) : '—'}
          subtext={
            !lastLog
              ? 'Save a snapshot to compare'
              : isBalanced
                ? 'Balanced · Live matches last audit'
                : variance > 0
                  ? `Live is ${formatPeso(variance, fakeMode)} higher than last audit`
                  : `Live is ${formatPeso(Math.abs(variance), fakeMode)} lower than last audit`
          }
          tone={!lastLog ? 'neutral' : isBalanced ? 'positive' : 'warning'}
          onClick={() => setSection('accounts')}
        />
      </div>

      {/* ─── IOS SEGMENTED SECTION SWITCHER ──────────────────────────────── */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-border/75 pb-3">
        <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
          <div
            role="tablist"
            aria-label="Reconcile & Audit sections"
            className="inline-flex items-center gap-0.5 rounded-[11px] bg-secondary/85 p-[3px]"
          >
            {SECTIONS.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSection(item.id)}
                  className={cn(
                    'inline-flex items-center justify-center min-h-[34px] md:min-h-[28px] px-3.5 text-xs font-medium rounded-[8px] transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]',
                    active
                      ? 'bg-card text-foreground font-semibold shadow-xs border border-border/60'
                      : 'text-muted-foreground hover:text-foreground border border-transparent'
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-xs text-muted-foreground">
          {perAccountAudit.driftedCount > 0 ? (
            <button
              type="button"
              onClick={() => setSection('accounts')}
              className="font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
            >
              {perAccountAudit.driftedCount}{' '}
              {perAccountAudit.driftedCount === 1 ? 'account differs' : 'accounts differ'} from last audit
            </button>
          ) : (
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
              All audited accounts match live ledger
            </span>
          )}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 1: RECONCILE SNAPSHOT WORKSPACE
      ════════════════════════════════════════════════════════════════════ */}
      {section === 'reconcile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT: RECORD AUDIT SNAPSHOT FORM */}
          <Card className="lg:col-span-6 overflow-hidden">
            <CardHeader className="pb-3.5 border-b border-border/75">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Record Audit Snapshot</CardTitle>
                  <CardDescription className="mt-0.5">
                    {existingSnapshotForDate
                      ? `Editing existing snapshot from ${logDate}`
                      : 'Enter actual statement balances with automatic comma formatting'}
                  </CardDescription>
                </div>
                {canWrite && !readOnly && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleMatchAllLive}
                    className="gap-1.5 whitespace-nowrap"
                    title="Fill all fields with current live ledger balances"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Match Live</span>
                  </Button>
                )}
              </div>

              {/* Date + Optional Audit Note */}
              <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5 space-y-1">
                  <label
                    htmlFor="reconcile-snapshot-date"
                    className="text-xs font-medium text-muted-foreground flex items-center gap-1.5"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Snapshot Date
                  </label>
                  <Input
                    id="reconcile-snapshot-date"
                    type="date"
                    value={logDate}
                    onChange={(e) => setLogDate(e.target.value)}
                    disabled={readOnly}
                  />
                </div>
                <div className="sm:col-span-7 space-y-1">
                  <label
                    htmlFor="reconcile-snapshot-note"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Audit Note (optional)
                  </label>
                  <Input
                    id="reconcile-snapshot-note"
                    type="text"
                    value={logNote}
                    onChange={(e) => setLogNote(e.target.value)}
                    placeholder="e.g. Month-end bank statement check"
                    disabled={readOnly}
                  />
                </div>
              </div>

              {accounts.length > 4 && (
                <div className="mt-3 relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={accountSearch}
                    onChange={(e) => setAccountSearch(e.target.value)}
                    placeholder="Filter accounts..."
                    className="pl-9"
                  />
                </div>
              )}
            </CardHeader>

            <CardContent className="p-0">
              {accounts.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    icon={Landmark}
                    title="No accounts to audit"
                    description="Add your bank accounts or digital wallets first to start recording reconciliation snapshots."
                  />
                </div>
              ) : filteredEditorAccounts.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-muted-foreground">
                  No accounts match &ldquo;{accountSearch}&rdquo;.
                </div>
              ) : (
                <div className="divide-y divide-border/75 max-h-[470px] overflow-y-auto">
                  {filteredEditorAccounts.map((acc) => {
                    const liveVal = Number(acc.balance) || 0;
                    const rawDraft = logBalances[acc.id];
                    const parsedDraft = parseCurrencyInputValue(rawDraft);
                    const draftNum = parsedDraft === '' ? 0 : Number(parsedDraft);
                    const draftDiff = draftNum - liveVal;
                    const hasDraftChange = Math.abs(draftDiff) >= 0.01;
                    const accAudit = perAccountAudit.byAccountId[acc.id];

                    return (
                      <div
                        key={acc.id}
                        className={cn(
                          'flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3.5 transition-colors',
                          hasDraftChange && 'bg-amber-500/[0.04]'
                        )}
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => setInspectedAccountId(acc.id)}
                              className="text-[15px] md:text-sm font-semibold text-foreground hover:text-primary transition-colors truncate text-left cursor-pointer"
                              title="Inspect per-account audit history"
                            >
                              {acc.name}
                            </button>
                            <button
                              type="button"
                              onClick={() => setInspectedAccountId(acc.id)}
                              aria-label={`View audit history for ${acc.name}`}
                              className="inline-flex h-7 px-2 items-center gap-1 rounded-lg text-[11px] font-medium text-muted-foreground hover:text-primary hover:bg-secondary/80 transition-colors shrink-0 cursor-pointer"
                            >
                              <History className="h-3 w-3" />
                              <span>{accAudit?.auditCount || 0}</span>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                            <span>{acc.type || 'Savings'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Live {formatPeso(liveVal, fakeMode)}
                            </span>
                            <span aria-hidden="true">·</span>
                            {hasDraftChange ? (
                              <span
                                className={cn(
                                  'font-mono font-semibold tabular-nums',
                                  draftDiff > 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                )}
                              >
                                {formatSignedPeso(draftDiff, fakeMode)} vs live
                              </span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                Matched
                              </span>
                            )}
                            {hasDraftChange && canWrite && !readOnly && (
                              <button
                                type="button"
                                onClick={() => handleMatchSingleLive(acc)}
                                className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                              >
                                Reset
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 sm:w-44 shrink-0">
                          <CurrencyInput
                            value={rawDraft ?? ''}
                            onValueChange={(num) => handleBalChange(acc.id, num)}
                            disabled={!canWrite || readOnly}
                            aria-label={`Statement balance for ${acc.name}`}
                            className="w-full"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Draft Summary + Save Footer */}
              {accounts.length > 0 && (
                <div className="border-t border-border/75 bg-secondary/25 p-4 space-y-3.5">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-muted-foreground">Draft Snapshot Total</div>
                      <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-foreground">
                        {formatPeso(draftSummary.draftTotal, fakeMode)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-muted-foreground">
                        {draftSummary.changedCount > 0
                          ? `${draftSummary.changedCount} ${draftSummary.changedCount === 1 ? 'account' : 'accounts'} adjusted`
                          : 'Matches live ledger'}
                      </div>
                      <div
                        className={cn(
                          'mt-0.5 font-mono text-base font-bold tabular-nums',
                          Math.abs(draftSummary.draftVarianceVsLive) < 0.01
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : draftSummary.draftVarianceVsLive > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                        )}
                      >
                        {Math.abs(draftSummary.draftVarianceVsLive) < 0.01
                          ? '₱0 variance'
                          : formatSignedPeso(draftSummary.draftVarianceVsLive, fakeMode)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-border/60">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-foreground">
                        Also update live account balances
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Syncs your current ledger totals with these statement numbers on save
                      </div>
                    </div>
                    <Switch
                      checked={updateCurr}
                      onCheckedChange={setUpdateCurr}
                      disabled={!canWrite || readOnly}
                      aria-label="Also update live account balances"
                    />
                  </div>

                  {canWrite && !readOnly && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
                      <Button
                        type="button"
                        onClick={handleSave}
                        className="w-full sm:w-auto sm:min-w-[190px] h-11 md:h-9 gap-2"
                      >
                        <Save className="h-4 w-4" />
                        <span>
                          {existingSnapshotForDate ? 'Update Audit Snapshot' : 'Save Audit Snapshot'}
                        </span>
                      </Button>

                      {saveFeedback && (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>
                            {saveFeedback.wasOverwrite ? 'Updated' : 'Saved'} {saveFeedback.date}
                            {saveFeedback.updatedLive ? ' · Live balances synced' : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* RIGHT: NET WORTH TREND + PER-ACCOUNT AUDIT PULSE */}
          <div className="lg:col-span-6 space-y-4">
            <AreaChartCard
              title="Net Worth Over Time"
              description="Historical net assets across recorded audit checkpoints"
              data={netWorthChartData}
              index="label"
              masked={fakeMode}
              height={280}
              categories={[{ key: 'netWorth', label: 'Audited Net Assets', color: 'var(--chart-1)' }]}
              emptyMessage="Record at least 2 audit snapshots to visualize your net asset growth curve."
              headerAction={
                <div className="inline-flex items-center gap-0.5 rounded-[9px] bg-secondary/85 p-[2px]">
                  {CHART_RANGES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setChartRange(r.id)}
                      className={cn(
                        'px-2 py-1 text-[11px] font-medium rounded-[7px] transition-all cursor-pointer',
                        chartRange === r.id
                          ? 'bg-card text-foreground font-semibold shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              }
            />

            {/* Per-Account Audit Quick Access Card */}
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-3">
                <div>
                  <CardTitle className="text-base">Per-Account Audit Status</CardTitle>
                  <CardDescription>
                    Tap any account to view its audit trend and statement history
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSection('accounts')}
                  className="gap-1 whitespace-nowrap shrink-0"
                >
                  <span>All {accounts.length}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {auditPulseAccounts.length === 0 ? (
                  <div className="px-5 py-8 text-center text-xs text-muted-foreground">
                    No accounts available yet.
                  </div>
                ) : (
                  <div>
                    {auditPulseAccounts.map((acc, idx) => (
                      <GroupedRow
                        key={acc.id}
                        title={acc.name}
                        subtitle={
                          acc.lastAuditedDate
                            ? `Last audited ${acc.lastAuditedDate} · ${acc.auditCount} ${acc.auditCount === 1 ? 'audit' : 'audits'}`
                            : 'Never audited yet'
                        }
                        value={formatPeso(acc.liveBalance, fakeMode)}
                        valueSubtext={
                          acc.status === 'never'
                            ? 'No baseline'
                            : acc.status === 'balanced'
                              ? 'Balanced'
                              : `${formatSignedPeso(acc.variance, fakeMode)} variance`
                        }
                        valueClassName={
                          acc.status === 'balanced'
                            ? 'text-foreground'
                            : acc.status === 'higher'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : acc.status === 'lower'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-muted-foreground'
                        }
                        isLast={idx === auditPulseAccounts.length - 1}
                        showChevron
                        onClick={() => setInspectedAccountId(acc.id)}
                      />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 2: PER-ACCOUNT AUDIT EXPLORER
      ════════════════════════════════════════════════════════════════════ */}
      {section === 'accounts' && (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader className="pb-3.5 border-b border-border/75 space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">Per-Account Audit Ledger</CardTitle>
                  <CardDescription>
                    Select any account to open its individual balance trend chart and full audit trail
                  </CardDescription>
                </div>
                <div className="text-xs text-muted-foreground font-mono tabular-nums">
                  {perAccountAudit.balancedCount} balanced · {perAccountAudit.driftedCount} drifted ·{' '}
                  {perAccountAudit.neverAuditedCount} unaudited
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5 relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={auditAccSearch}
                    onChange={(e) => setAuditAccSearch(e.target.value)}
                    placeholder="Search account name..."
                    className="pl-9"
                  />
                </div>
                <div className="sm:col-span-3">
                  <NativeSelect
                    value={auditAccType}
                    onChange={(e) => setAuditAccType(e.target.value)}
                    aria-label="Filter by account type"
                  >
                    {accountTypes.map((t) => (
                      <option key={t} value={t}>
                        {t === 'all' ? 'All Account Types' : t}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="sm:col-span-4">
                  <NativeSelect
                    value={auditAccSort}
                    onChange={(e) => setAuditAccSort(e.target.value)}
                    aria-label="Sort accounts"
                  >
                    <option value="variance">Sort: Largest Variance</option>
                    <option value="balance">Sort: Highest Live Balance</option>
                    <option value="audits">Sort: Most Audited</option>
                    <option value="name">Sort: Account Name (A–Z)</option>
                  </NativeSelect>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {filteredAuditAccounts.length === 0 ? (
                <div className="px-5 py-10 text-center text-xs text-muted-foreground">
                  No accounts match your filter criteria.
                </div>
              ) : (
                <>
                  {/* Desktop High-Density Table */}
                  <div className="hidden md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Account</TableHead>
                          <TableHead className="text-right">Live Ledger</TableHead>
                          <TableHead className="text-right">Last Audited</TableHead>
                          <TableHead className="text-right">Variance</TableHead>
                          <TableHead className="text-right">Last Snapshot Δ</TableHead>
                          <TableHead className="text-right">Audits</TableHead>
                          <TableHead className="text-right">Inspect</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredAuditAccounts.map((acc) => (
                          <TableRow
                            key={acc.id}
                            onClick={() => setInspectedAccountId(acc.id)}
                            className="cursor-pointer hover:bg-secondary/45"
                          >
                            <TableCell>
                              <div className="font-semibold text-sm text-foreground">{acc.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {acc.type}
                                {acc.lastAuditedDate ? ` · Audited ${acc.lastAuditedDate}` : ' · Never audited'}
                              </div>
                            </TableCell>
                            <TableCell className="text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap">
                              {formatPeso(acc.liveBalance, fakeMode)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-sm tabular-nums text-muted-foreground whitespace-nowrap">
                              {acc.lastAuditedBalance !== null
                                ? formatPeso(acc.lastAuditedBalance, fakeMode)
                                : '—'}
                            </TableCell>
                            <TableCell className="text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap">
                              {acc.status === 'never' ? (
                                <span className="text-muted-foreground font-normal">Unaudited</span>
                              ) : acc.status === 'balanced' ? (
                                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                  <Check className="h-3.5 w-3.5" />
                                  Balanced
                                </span>
                              ) : (
                                <span
                                  className={
                                    acc.variance > 0
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }
                                >
                                  {formatSignedPeso(acc.variance, fakeMode)}
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                              {acc.lastDelta !== null ? (
                                <span
                                  className={
                                    acc.lastDelta >= 0
                                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                      : 'text-rose-600 dark:text-rose-400 font-semibold'
                                  }
                                >
                                  {formatSignedPeso(acc.lastDelta, fakeMode)}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                              {acc.auditCount}
                            </TableCell>
                            <TableCell className="text-right">
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                                Trail
                                <ChevronRight className="h-3.5 w-3.5" />
                              </span>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Mobile iOS Inset Grouped Rows */}
                  <div className="md:hidden">
                    {filteredAuditAccounts.map((acc, idx) => (
                      <GroupedRow
                        key={acc.id}
                        title={acc.name}
                        subtitle={
                          acc.lastAuditedDate
                            ? `${acc.type} · Last audit ${acc.lastAuditedDate} (${acc.auditCount})`
                            : `${acc.type} · Not yet audited`
                        }
                        value={formatPeso(acc.liveBalance, fakeMode)}
                        valueSubtext={
                          acc.status === 'never'
                            ? 'No audit yet'
                            : acc.status === 'balanced'
                              ? 'Balanced'
                              : `${formatSignedPeso(acc.variance, fakeMode)} vs audit`
                        }
                        valueClassName={
                          acc.status === 'balanced'
                            ? 'text-foreground'
                            : acc.status === 'higher'
                              ? 'text-amber-600 dark:text-amber-400'
                              : acc.status === 'lower'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-muted-foreground'
                        }
                        isLast={idx === filteredAuditAccounts.length - 1}
                        showChevron
                        onClick={() => setInspectedAccountId(acc.id)}
                      />
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 3: FULL AUDIT HISTORY TRAIL
      ════════════════════════════════════════════════════════════════════ */}
      {section === 'history' && (
        <Card className="overflow-hidden">
          <CardHeader className="pb-3.5 border-b border-border/75">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Audit History Trail</CardTitle>
                <CardDescription>
                  Inspect per-account breakdowns for any past checkpoint or load a snapshot back into the editor
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-52">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    placeholder="Filter date or note..."
                    className="pl-9"
                  />
                </div>
                <PageSizeSelect
                  value={auditPagination.pageSize}
                  onChange={auditPagination.setPageSize}
                  options={auditPagination.pageSizeOptions}
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {filteredHistory.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={History}
                  title="No audit snapshots found"
                  description="Record your first statement verification checkpoint in the Reconcile tab to start building your audit trail."
                  action={
                    <Button size="sm" onClick={() => setSection('reconcile')}>
                      Record First Snapshot
                    </Button>
                  }
                />
              </div>
            ) : (
              <>
                <TableActiveControlsBar table={auditTable} className="border-b" />

                {/* Desktop Table */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableDragHead />
                        {auditColumns.map((col) => (
                          <SortableFilterableHead key={col.key} col={col} table={auditTable} />
                        ))}
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {auditPagination.visibleItems.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={auditColumns.length + 2}
                            className="py-8 text-center text-xs text-muted-foreground"
                          >
                            No snapshots match your active filters.{' '}
                            <button
                              type="button"
                              onClick={auditTable.clearAllFilters}
                              className="text-primary font-medium hover:underline cursor-pointer"
                            >
                              Clear filters
                            </button>
                          </TableCell>
                        </TableRow>
                      ) : (
                        auditPagination.visibleItems.map((log, idx) => {
                          const isConfirm = confirmDelDate === log.date;
                          const absIdx = (auditPagination.page - 1) * auditPagination.pageSize + idx;
                          const drag = auditTable.getRowDragProps(log, absIdx);
                          return (
                            <TableRow
                              key={log.date}
                              {...drag.rowProps}
                              className={getDragRowClassName(drag)}
                            >
                              <TableDragCell handleProps={drag.handleProps} />
                              <TableCell className="font-mono text-xs font-semibold whitespace-nowrap">
                                {log.date}
                              </TableCell>
                              <TableCell className="max-w-[240px] truncate text-xs text-muted-foreground">
                                {log.note || '—'}
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                {formatPeso(log.total, fakeMode)}
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                                {log.change !== null ? (
                                  <span
                                    className={
                                      log.change >= 0
                                        ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                        : 'text-rose-600 dark:text-rose-400 font-semibold'
                                    }
                                  >
                                    {formatSignedPeso(log.change, fakeMode)}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                                {log.accountCount}
                              </TableCell>
                              <TableCell className="text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setInspectedSnapshotDate(log.date)}
                                    className="h-7 px-2 text-xs gap-1"
                                  >
                                    <Layers className="h-3.5 w-3.5" />
                                    Breakdown
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => loadSnapshotIntoEditor(log.date)}
                                    className="h-7 px-2 text-xs"
                                  >
                                    Load
                                  </Button>
                                  {canUpdate && !readOnly && (
                                    isConfirm ? (
                                      <>
                                        <Button
                                          type="button"
                                          variant="destructiveSolid"
                                          size="sm"
                                          onClick={() => {
                                            setBalanceHistory((p) =>
                                              p.filter((h) => h.date !== log.date)
                                            );
                                            setConfirmDelDate(null);
                                          }}
                                          className="h-7 px-2 text-xs"
                                        >
                                          Confirm
                                        </Button>
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          onClick={() => setConfirmDelDate(null)}
                                          className="h-7 px-2 text-xs"
                                        >
                                          Cancel
                                        </Button>
                                      </>
                                    ) : (
                                      <Button
                                        type="button"
                                        variant="destructive"
                                        size="sm"
                                        onClick={() => setConfirmDelDate(log.date)}
                                        className="h-7 px-2 text-xs"
                                        aria-label={`Delete snapshot ${log.date}`}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    )
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile iOS Inset Grouped History */}
                <div className="md:hidden divide-y divide-border/75">
                  {auditPagination.visibleItems.map((log) => {
                    const isConfirm = confirmDelDate === log.date;
                    return (
                      <div key={log.date} className="px-4 py-3.5 space-y-2.5">
                        <button
                          type="button"
                          onClick={() => setInspectedSnapshotDate(log.date)}
                          className="flex w-full items-start justify-between gap-3 text-left cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-mono text-[15px] font-semibold text-foreground">
                              {log.date}
                            </div>
                            <div className="mt-0.5 text-xs text-muted-foreground truncate">
                              {log.note ? `${log.note} · ` : ''}
                              {log.accountCount} accounts
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                              {formatPeso(log.total, fakeMode)}
                            </div>
                            {log.change !== null && (
                              <div
                                className={cn(
                                  'font-mono text-[11px] font-semibold tabular-nums',
                                  log.change >= 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                )}
                              >
                                {formatSignedPeso(log.change, fakeMode)}
                              </div>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center gap-2">
                          {isConfirm ? (
                            <>
                              <Button
                                variant="destructiveSolid"
                                size="sm"
                                className="flex-1 h-10"
                                onClick={() => {
                                  setBalanceHistory((p) => p.filter((h) => h.date !== log.date));
                                  setConfirmDelDate(null);
                                }}
                              >
                                Confirm Delete
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-10"
                                onClick={() => setConfirmDelDate(null)}
                              >
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                className="flex-1 h-10 gap-1.5"
                                onClick={() => setInspectedSnapshotDate(log.date)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Breakdown
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="flex-1 h-10"
                                onClick={() => loadSnapshotIntoEditor(log.date)}
                              >
                                Load
                              </Button>
                              {canUpdate && !readOnly && (
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  className="h-10 px-3"
                                  onClick={() => setConfirmDelDate(log.date)}
                                  aria-label={`Delete snapshot ${log.date}`}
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

                <div className="p-4 border-t border-border/75">
                  <DataPagination pagination={auditPagination} itemLabel="snapshots" />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL / IPHONE BOTTOM SHEET 1: PER-ACCOUNT AUDIT DETAIL
      ════════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(inspectedAccount)}
        onOpenChange={(open) => !open && setInspectedAccountId(null)}
      >
        <DialogContent className="sm:max-w-2xl">
          {inspectedAccount && (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle className="text-lg font-bold tracking-tight">
                  {inspectedAccount.name}
                </DialogTitle>
                <DialogDescription>
                  {inspectedAccount.type} · {inspectedAccount.auditCount}{' '}
                  {inspectedAccount.auditCount === 1 ? 'audit snapshot' : 'audit snapshots'} recorded
                  {inspectedAccount.lastAuditedDate
                    ? ` · Latest ${inspectedAccount.lastAuditedDate}`
                    : ''}
                </DialogDescription>
              </DialogHeader>

              {/* 4 Compact Account Audit Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-border/80 bg-secondary/40 p-3">
                  <div className="text-[11px] text-muted-foreground">Live Ledger</div>
                  <div className="mt-1 font-mono text-sm font-bold tabular-nums text-foreground">
                    {formatPeso(inspectedAccount.liveBalance, fakeMode)}
                  </div>
                </div>
                <div className="rounded-xl border border-border/80 bg-secondary/40 p-3">
                  <div className="text-[11px] text-muted-foreground">Last Audited</div>
                  <div className="mt-1 font-mono text-sm font-bold tabular-nums text-foreground">
                    {inspectedAccount.lastAuditedBalance !== null
                      ? formatPeso(inspectedAccount.lastAuditedBalance, fakeMode)
                      : '—'}
                  </div>
                </div>
                <div className="rounded-xl border border-border/80 bg-secondary/40 p-3">
                  <div className="text-[11px] text-muted-foreground">Variance vs. Live</div>
                  <div
                    className={cn(
                      'mt-1 font-mono text-sm font-bold tabular-nums',
                      inspectedAccount.status === 'balanced'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : inspectedAccount.status === 'higher'
                          ? 'text-amber-600 dark:text-amber-400'
                          : inspectedAccount.status === 'lower'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-muted-foreground'
                    )}
                  >
                    {inspectedAccount.status === 'never'
                      ? 'Unaudited'
                      : inspectedAccount.status === 'balanced'
                        ? 'Balanced'
                        : formatSignedPeso(inspectedAccount.variance, fakeMode)}
                  </div>
                </div>
                <div className="rounded-xl border border-border/80 bg-secondary/40 p-3">
                  <div className="text-[11px] text-muted-foreground">All-Time Change</div>
                  <div
                    className={cn(
                      'mt-1 font-mono text-sm font-bold tabular-nums',
                      inspectedAccount.allTimeDelta === null
                        ? 'text-muted-foreground'
                        : inspectedAccount.allTimeDelta >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {inspectedAccount.allTimeDelta !== null
                      ? formatSignedPeso(inspectedAccount.allTimeDelta, fakeMode)
                      : '—'}
                  </div>
                </div>
              </div>

              {/* Per-Account Balance Trend Chart */}
              <AreaChartCard
                title="Audited Balance Trend"
                description={`Historical statement balances recorded for ${inspectedAccount.name}`}
                data={inspectedAccount.chartPoints}
                index="label"
                masked={fakeMode}
                height={200}
                categories={[{ key: 'balance', label: inspectedAccount.name, color: 'var(--chart-1)' }]}
                emptyMessage="Save at least 2 audit snapshots containing this account to see its growth chart."
              />

              {/* Per-Account Chronological Audit Trail */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <h4 className="text-xs font-semibold text-muted-foreground">
                    Per-Account Audit Trail ({inspectedAccount.historyDesc.length})
                  </h4>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setInspectedAccountId(null);
                      setSection('reconcile');
                    }}
                    className="h-7 text-xs"
                  >
                    Record New Audit
                  </Button>
                </div>

                {inspectedAccount.historyDesc.length === 0 ? (
                  <div className="rounded-2xl border border-border/80 bg-secondary/25 px-4 py-8 text-center text-xs text-muted-foreground">
                    No audit checkpoints recorded for this account yet.
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-border/80 divide-y divide-border/75 max-h-[260px] overflow-y-auto">
                    {inspectedAccount.historyDesc.map((pt) => (
                      <div
                        key={pt.date}
                        className="flex items-center justify-between gap-3 px-4 py-3 bg-card hover:bg-secondary/35 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-foreground">
                              {pt.date}
                            </span>
                            {pt.deltaPct !== null && (
                              <span
                                className={cn(
                                  'font-mono text-[11px] tabular-nums',
                                  pt.deltaPct >= 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                )}
                              >
                                ({pt.deltaPct >= 0 ? '+' : ''}
                                {pt.deltaPct.toFixed(1)}%)
                              </span>
                            )}
                          </div>
                          {pt.note && (
                            <div className="mt-0.5 text-xs text-muted-foreground truncate">
                              {pt.note}
                            </div>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono text-sm font-semibold tabular-nums text-foreground">
                            {formatPeso(pt.balance, fakeMode)}
                          </div>
                          <div
                            className={cn(
                              'font-mono text-[11px] tabular-nums',
                              pt.delta === null
                                ? 'text-muted-foreground'
                                : pt.delta >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                            )}
                          >
                            {pt.delta !== null ? formatSignedPeso(pt.delta, fakeMode) : 'Baseline'}
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => loadSnapshotIntoEditor(pt.date)}
                          className="h-8 px-2.5 text-xs shrink-0"
                        >
                          Load
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL / IPHONE BOTTOM SHEET 2: SNAPSHOT PER-ACCOUNT BREAKDOWN
      ════════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(inspectedSnapshot)}
        onOpenChange={(open) => !open && setInspectedSnapshotDate(null)}
      >
        <DialogContent className="sm:max-w-xl">
          {inspectedSnapshot && (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle className="font-mono text-lg font-bold">
                  Snapshot · {inspectedSnapshot.date}
                </DialogTitle>
                <DialogDescription>
                  {inspectedSnapshot.note
                    ? `${inspectedSnapshot.note} · `
                    : ''}
                  {inspectedSnapshot.rows.length} accounts · Total{' '}
                  {formatPeso(inspectedSnapshot.total, fakeMode)}
                  {inspectedSnapshot.totalDelta !== null
                    ? ` (${formatSignedPeso(inspectedSnapshot.totalDelta, fakeMode)} vs ${inspectedSnapshot.prevDate})`
                    : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="overflow-hidden rounded-2xl border border-border/80 divide-y divide-border/75 max-h-[380px] overflow-y-auto">
                {inspectedSnapshot.rows.map((row) => (
                  <button
                    key={row.accountId}
                    type="button"
                    disabled={row.isArchived}
                    onClick={() => {
                      if (!row.isArchived) {
                        setInspectedSnapshotDate(null);
                        setInspectedAccountId(row.accountId);
                      }
                    }}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 px-4 py-3 text-left bg-card transition-colors',
                      !row.isArchived && 'hover:bg-secondary/45 cursor-pointer'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-foreground truncate">{row.name}</div>
                      <div className="text-xs text-muted-foreground">{row.type}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-semibold tabular-nums text-foreground">
                        {formatPeso(row.balance, fakeMode)}
                      </div>
                      <div
                        className={cn(
                          'font-mono text-[11px] tabular-nums',
                          row.delta === null
                            ? 'text-muted-foreground'
                            : row.delta >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                        )}
                      >
                        {row.delta !== null ? formatSignedPeso(row.delta, fakeMode) : 'Baseline'}
                      </div>
                    </div>
                    {!row.isArchived && (
                      <ChevronRight className="h-4 w-4 text-muted-foreground/60 shrink-0" />
                    )}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setInspectedSnapshotDate(null)}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => loadSnapshotIntoEditor(inspectedSnapshot.date)}
                >
                  Load into Editor
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
