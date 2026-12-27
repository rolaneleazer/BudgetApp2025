import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Coins,
  Gift,
  Landmark,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { BarChartCard, KpiCard } from '@/components/tremor/AnalyticsKit';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState, Switch } from '@/components/ui/primitives';
import {
  RECEIVABLE_CATEGORIES,
  calcReceivablesSummary,
  calcTimeDepositInterest,
  cn,
  formatPeso,
  parseCurrencyInputValue,
} from '@/lib/utils';

const VIEW_TABS = [
  { id: 'timeline', label: 'Timeline & Plan' },
  { id: 'planned', label: 'All Planned' },
  { id: 'received', label: 'Received' },
];

const CATEGORY_META = {
  bonus: {
    label: 'Bonus',
    icon: Gift,
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    iconBgClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  },
  time_deposit: {
    label: 'Time Deposit Interest',
    icon: Landmark,
    colorClass: 'text-sky-600 dark:text-sky-400',
    iconBgClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
  },
  other: {
    label: 'Other Payout',
    icon: Coins,
    colorClass: 'text-amber-600 dark:text-amber-400',
    iconBgClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  },
};

function formatCountdown(daysUntil) {
  if (daysUntil === null || daysUntil === undefined) return 'Date TBD';
  if (daysUntil < 0) {
    const abs = Math.abs(daysUntil);
    return `${abs} ${abs === 1 ? 'day' : 'days'} past expected`;
  }
  if (daysUntil === 0) return 'Expected today';
  if (daysUntil === 1) return 'Tomorrow';
  return `In ${daysUntil} days`;
}

const EMPTY_FORM = () => ({
  title: '',
  category: 'bonus',
  amount: '',
  expectedDate: new Date().toISOString().slice(0, 10),
  source: '',
  notes: '',
  tdPrincipal: '',
  tdRatePct: '5.5',
  tdTermDays: '30',
  tdApplyTax: true,
});

export default function ReceivablesView({
  budgetData = {},
  setBudgetData,
  accounts = [],
  setAccounts,
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  canUpdate = true,
}) {
  const [viewTab, setViewTab] = useState('timeline');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Add / Edit modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  // Mark Received modal state
  const [receiveTarget, setReceiveTarget] = useState(null);
  const [receiveAmount, setReceiveAmount] = useState('');
  const [receiveDate, setReceiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [depositToAccount, setDepositToAccount] = useState(true);
  const [targetAccountId, setTargetAccountId] = useState('');

  const receivables = useMemo(
    () => (Array.isArray(budgetData?.receivables) ? budgetData.receivables : []),
    [budgetData?.receivables]
  );

  const summary = useMemo(() => calcReceivablesSummary(receivables), [receivables]);

  const filteredPlanned = useMemo(() => {
    if (categoryFilter === 'all') return summary.planned;
    return summary.planned.filter((item) => item.category === categoryFilter);
  }, [summary.planned, categoryFilter]);

  const filteredTimelineGroups = useMemo(() => {
    if (categoryFilter === 'all') return summary.timelineGroups;
    return summary.timelineGroups
      .map((group) => {
        const items = group.items.filter((i) => i.category === categoryFilter);
        return {
          ...group,
          items,
          total: items.reduce((s, i) => s + i.amount, 0),
        };
      })
      .filter((g) => g.items.length > 0);
  }, [summary.timelineGroups, categoryFilter]);

  // Live Time Deposit Interest Estimator inside Add/Edit sheet
  const tdCalc = useMemo(() => {
    if (form.category !== 'time_deposit') return null;
    return calcTimeDepositInterest({
      principal: parseCurrencyInputValue(form.tdPrincipal) || 0,
      annualRatePct: Number(form.tdRatePct) || 0,
      termDays: Number(form.tdTermDays) || 0,
      applyWithholdingTax: form.tdApplyTax,
    });
  }, [form.category, form.tdPrincipal, form.tdRatePct, form.tdTermDays, form.tdApplyTax]);

  const updateReceivables = (updater) => {
    if (readOnly || typeof setBudgetData !== 'function') return;
    setBudgetData((prev) => {
      const current = Array.isArray(prev?.receivables) ? prev.receivables : [];
      const next = typeof updater === 'function' ? updater(current) : updater;
      return { ...prev, receivables: next };
    });
  };

  const openCreate = (presetCategory = 'bonus') => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM(), category: presetCategory });
    setEditorOpen(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({
      title: item.title || '',
      category: item.category || 'bonus',
      amount: item.amount ?? '',
      expectedDate: item.expectedDate || new Date().toISOString().slice(0, 10),
      source: item.source || '',
      notes: item.notes || '',
      tdPrincipal: item.tdPrincipal ?? '',
      tdRatePct: item.tdRatePct !== undefined && item.tdRatePct !== null ? String(item.tdRatePct) : '5.5',
      tdTermDays: item.tdTermDays !== undefined && item.tdTermDays !== null ? String(item.tdTermDays) : '30',
      tdApplyTax: item.tdApplyTax !== false,
    });
    setEditorOpen(true);
  };

  const handleSaveReceivable = (e) => {
    e.preventDefault();
    if (readOnly || !canWrite) return;
    const title = form.title.trim();
    const amount = Number(parseCurrencyInputValue(form.amount)) || 0;
    if (!title) {
      toast.error('Please enter a title for this receivable.');
      return;
    }
    if (amount <= 0) {
      toast.error('Please enter an expected payout amount greater than ₱0.');
      return;
    }

    const tdFields =
      form.category === 'time_deposit'
        ? {
            tdPrincipal: Number(parseCurrencyInputValue(form.tdPrincipal)) || 0,
            tdRatePct: Number(form.tdRatePct) || 0,
            tdTermDays: Number(form.tdTermDays) || 0,
            tdApplyTax: Boolean(form.tdApplyTax),
          }
        : {
            tdPrincipal: null,
            tdRatePct: null,
            tdTermDays: null,
            tdApplyTax: null,
          };

    const payload = {
      title,
      category: form.category,
      amount,
      expectedDate: form.expectedDate || '',
      source: form.source.trim(),
      notes: form.notes.trim(),
      ...tdFields,
    };

    if (editingId) {
      updateReceivables((list) =>
        list.map((r) => (r.id === editingId ? { ...r, ...payload } : r))
      );
      toast.success(`Updated "${title}"`);
    } else {
      updateReceivables((list) => [
        ...list,
        {
          id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          ...payload,
          status: 'planned',
          createdAt: new Date().toISOString(),
        },
      ]);
      toast.success(`Planned "${title}" (${formatPeso(amount, fakeMode)})`);
    }
    setEditorOpen(false);
  };

  const openReceiveSheet = (item) => {
    setReceiveTarget(item);
    setReceiveAmount(item.amount ?? '');
    setReceiveDate(new Date().toISOString().slice(0, 10));
    const hasAccs = accounts.length > 0;
    setDepositToAccount(hasAccs);
    setTargetAccountId(accounts[0]?.id || '');
  };

  const handleConfirmReceive = (e) => {
    e.preventDefault();
    if (!receiveTarget || readOnly || !canUpdate) return;

    const actualAmt = Number(parseCurrencyInputValue(receiveAmount)) || 0;
    if (actualAmt <= 0) {
      toast.error('Enter the actual amount received.');
      return;
    }

    const shouldDeposit = depositToAccount && Boolean(targetAccountId) && typeof setAccounts === 'function';
    const chosenAcc = shouldDeposit ? accounts.find((a) => a.id === targetAccountId) : null;
    const txId = chosenAcc ? `rec_tx_${Date.now()}` : null;

    if (chosenAcc) {
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === chosenAcc.id
            ? { ...a, balance: Math.round(((Number(a.balance) || 0) + actualAmt) * 100) / 100 }
            : a
        )
      );
    }

    setBudgetData((prev) => {
      const curRecs = Array.isArray(prev?.receivables) ? prev.receivables : [];
      const nextRecs = curRecs.map((r) =>
        r.id === receiveTarget.id
          ? {
              ...r,
              status: 'received',
              receivedDate: receiveDate,
              receivedAmount: actualAmt,
              depositedAccountId: chosenAcc ? chosenAcc.id : null,
              depositedAccountName: chosenAcc ? chosenAcc.name : null,
              linkedTxId: txId,
            }
          : r
      );

      let nextDebitHistory = Array.isArray(prev?.debitHistory) ? prev.debitHistory : [];
      if (chosenAcc && txId) {
        const catLabel = CATEGORY_META[receiveTarget.category]?.label || 'Receivable';
        nextDebitHistory = [
          {
            id: txId,
            date: receiveDate,
            description: `${receiveTarget.title} (${catLabel})`,
            amount: actualAmt,
            accountId: chosenAcc.id,
            accountName: chosenAcc.name,
            isCredit: true,
            source: 'receivable',
          },
          ...nextDebitHistory,
        ];
      }

      return {
        ...prev,
        receivables: nextRecs,
        debitHistory: nextDebitHistory,
      };
    });

    toast.success(
      chosenAcc
        ? `Marked received & deposited ${formatPeso(actualAmt, fakeMode)} into ${chosenAcc.name}`
        : `Marked "${receiveTarget.title}" as received`
    );
    setReceiveTarget(null);
  };

  const handleReopen = (item) => {
    if (readOnly || !canUpdate) return;
    // Reverse account deposit if this item was previously deposited into a live account
    if (item.depositedAccountId && Number(item.receivedAmount) > 0 && typeof setAccounts === 'function') {
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === item.depositedAccountId
            ? { ...a, balance: Math.round(((Number(a.balance) || 0) - Number(item.receivedAmount)) * 100) / 100 }
            : a
        )
      );
    }

    setBudgetData((prev) => {
      const curRecs = Array.isArray(prev?.receivables) ? prev.receivables : [];
      const nextRecs = curRecs.map((r) =>
        r.id === item.id
          ? {
              ...r,
              status: 'planned',
              receivedDate: null,
              receivedAmount: null,
              depositedAccountId: null,
              depositedAccountName: null,
              linkedTxId: null,
            }
          : r
      );
      const nextDebitHistory = item.linkedTxId
        ? (prev?.debitHistory || []).filter((tx) => tx.id !== item.linkedTxId)
        : prev?.debitHistory || [];
      return {
        ...prev,
        receivables: nextRecs,
        debitHistory: nextDebitHistory,
      };
    });

    toast.success(
      item.depositedAccountName
        ? `Reopened "${item.title}" & reversed ${item.depositedAccountName} deposit`
        : `Reopened "${item.title}"`
    );
  };

  const handleDelete = (item) => {
    if (readOnly || !canUpdate) return;
    updateReceivables((list) => list.filter((r) => r.id !== item.id));
    setConfirmDeleteId(null);
    toast.success(`Removed "${item.title}"`);
  };

  return (
    <div className="space-y-5">
      {/* ─── TOP HEADER ──────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="hidden md:block text-lg md:text-xl font-bold tracking-tight text-foreground">
            Receivables &amp; Payouts
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            Plan incoming bonuses and time deposit interest on a timeline · Excluded from live Net Worth until received
          </p>
        </div>

        {canWrite && !readOnly && (
          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => openCreate('time_deposit')}
              className="h-10 md:h-9 gap-1.5 whitespace-nowrap"
            >
              <Landmark className="h-3.5 w-3.5" />
              <span>Add TD Interest</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => openCreate('bonus')}
              className="h-10 md:h-9 gap-1.5 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Add Receivable</span>
            </Button>
          </div>
        )}
      </div>

      {/* ─── 4-CARD KPI STRIP (SEPARATE FROM NET WORTH) ──────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label="Expected Receivables"
          value={formatPeso(summary.totalExpected, fakeMode)}
          subtext={`${summary.plannedCount} planned · Not in Net Worth`}
          tone="warning"
        />
        <KpiCard
          label="Next 30 Days"
          value={formatPeso(summary.next30DaysTotal, fakeMode)}
          subtext={
            summary.nextPayout
              ? `Next: ${summary.nextPayout.expectedDate || 'TBD'} (${formatCountdown(summary.nextPayout.daysUntil)})`
              : 'No payouts within 30 days'
          }
          tone="info"
        />
        <KpiCard
          label="Time Deposit Interest"
          value={formatPeso(summary.timeDepositTotal, fakeMode)}
          subtext={`Bonuses ${formatPeso(summary.bonusTotal, fakeMode)}`}
          tone="neutral"
        />
        <KpiCard
          label="Received This Year"
          value={formatPeso(summary.receivedYtdTotal, fakeMode)}
          subtext={`${summary.receivedCount} total completed`}
          tone="positive"
        />
      </div>

      {/* ─── SEGMENTED VIEW SWITCHER + CATEGORY FILTER ───────────────────── */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-b border-border/75 pb-3">
        <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
          <div
            role="tablist"
            aria-label="Receivables view"
            className="inline-flex items-center gap-0.5 rounded-[11px] bg-secondary/85 p-[3px]"
          >
            {VIEW_TABS.map((t) => {
              const active = viewTab === t.id;
              const badge =
                t.id === 'planned'
                  ? ` (${summary.plannedCount})`
                  : t.id === 'received'
                    ? ` (${summary.receivedCount})`
                    : '';
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewTab(t.id)}
                  className={cn(
                    'inline-flex items-center justify-center min-h-[34px] md:min-h-[28px] px-3.5 text-xs font-medium rounded-[8px] transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]',
                    active
                      ? 'bg-card text-foreground font-semibold shadow-xs border border-border/60'
                      : 'text-muted-foreground hover:text-foreground border border-transparent'
                  )}
                >
                  {t.label}
                  {badge}
                </button>
              );
            })}
          </div>
        </div>

        {viewTab !== 'received' && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'All Types' },
              ...RECEIVABLE_CATEGORIES.map((c) => ({ id: c.id, label: c.shortLabel })),
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={cn(
                  'px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  categoryFilter === cat.id
                    ? 'bg-primary/14 text-primary font-semibold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60'
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 1: TIMELINE & INFLOW PROJECTION CHART
      ════════════════════════════════════════════════════════════════════ */}
      {viewTab === 'timeline' && (
        <div className="space-y-4">
          <BarChartCard
            title="Receivable Cashflow Timeline"
            description="Monthly expected payouts grouped by Bonuses, Time Deposit Interest, and Other inflows"
            data={summary.monthlySeries}
            index="label"
            masked={fakeMode}
            height={250}
            categories={[
              { key: 'bonus', label: 'Bonus', color: 'var(--chart-1)' },
              { key: 'timeDeposit', label: 'TD Interest', color: 'var(--chart-2)' },
              { key: 'other', label: 'Other Payout', color: 'var(--chart-4)' },
            ]}
            emptyMessage="Add your first incoming bonus or time deposit maturity interest to plot your receivable timeline."
          />

          {filteredTimelineGroups.length === 0 ? (
            <Card>
              <CardContent className="p-6">
                <EmptyState
                  icon={CalendarClock}
                  title="No upcoming receivables plotted"
                  description="Record expected bonuses, 13th month pay, or time deposit maturity interest to visualize when cash arrives—without inflating today's Net Worth."
                  action={
                    canWrite && !readOnly && (
                      <Button size="sm" onClick={() => openCreate('bonus')}>
                        <Plus className="h-4 w-4" />
                        Plan First Receivable
                      </Button>
                    )
                  }
                />
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredTimelineGroups.map((group) => (
                <Card key={group.monthKey} className="overflow-hidden">
                  <CardHeader className="py-3 px-4 border-b border-border/75 bg-secondary/25 flex flex-row items-center justify-between gap-2 space-y-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <CalendarClock className="h-4 w-4 text-primary shrink-0" />
                      <CardTitle className="text-sm font-semibold">{group.label}</CardTitle>
                      <span className="text-xs text-muted-foreground">
                        · {group.items.length} {group.items.length === 1 ? 'payout' : 'payouts'}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-bold tabular-nums text-foreground shrink-0">
                      {formatPeso(group.total, fakeMode)}
                    </span>
                  </CardHeader>
                  <CardContent className="p-0 divide-y divide-border/75">
                    {group.items.map((item) => {
                      const meta = CATEGORY_META[item.category] || CATEGORY_META.other;
                      const Icon = meta.icon;
                      const isConfirm = confirmDeleteId === item.id;
                      const isPastDue = item.daysUntil !== null && item.daysUntil < 0;

                      return (
                        <div
                          key={item.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div
                              className={cn(
                                'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                                meta.iconBgClass
                              )}
                            >
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-[15px] md:text-sm font-semibold text-foreground truncate">
                                {item.title}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                                <span className={cn('font-medium', meta.colorClass)}>{meta.label}</span>
                                {item.source && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{item.source}</span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {item.expectedDate || 'No date'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={cn(
                                    'font-medium',
                                    isPastDue
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : item.daysUntil === 0
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-muted-foreground'
                                  )}
                                >
                                  {formatCountdown(item.daysUntil)}
                                </span>
                              </div>
                              {item.category === 'time_deposit' && Number(item.tdPrincipal) > 0 && (
                                <div className="mt-1 text-[11px] font-mono tabular-nums text-muted-foreground">
                                  Principal {formatPeso(item.tdPrincipal, fakeMode)} · {item.tdRatePct || 0}% p.a. ·{' '}
                                  {item.tdTermDays || 0}d{item.tdApplyTax !== false ? ' (net of 20% tax)' : ' (gross)'}
                                </div>
                              )}
                              {item.notes && (
                                <div className="mt-1 text-xs text-muted-foreground/90 truncate">
                                  {item.notes}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-2.5 pl-12 sm:pl-0 shrink-0">
                            <span className="font-mono text-base font-bold tabular-nums text-foreground">
                              {formatPeso(item.amount, fakeMode)}
                            </span>

                            {canUpdate && !readOnly && (
                              <div className="inline-flex items-center gap-1.5">
                                {isConfirm ? (
                                  <>
                                    <Button
                                      type="button"
                                      variant="destructiveSolid"
                                      size="sm"
                                      onClick={() => handleDelete(item)}
                                    >
                                      Confirm
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => setConfirmDeleteId(null)}
                                    >
                                      Cancel
                                    </Button>
                                  </>
                                ) : (
                                  <>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => openReceiveSheet(item)}
                                      className="gap-1 whitespace-nowrap"
                                    >
                                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                      <span>Received</span>
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="iconSm"
                                      onClick={() => openEdit(item)}
                                      aria-label={`Edit ${item.title}`}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="iconSm"
                                      onClick={() => setConfirmDeleteId(item.id)}
                                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                      aria-label={`Delete ${item.title}`}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 2: ALL PLANNED LIST
      ════════════════════════════════════════════════════════════════════ */}
      {viewTab === 'planned' && (
        <Card className="overflow-hidden">
          <CardHeader className="pb-3 border-b border-border/75">
            <CardTitle className="text-base">All Planned Receivables</CardTitle>
            <CardDescription>
              Sorted chronologically by expected payout date · Excluded from live Net Worth
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {filteredPlanned.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Coins}
                  title="No planned receivables"
                  description="Add an incoming bonus, time deposit maturity interest, or scheduled payout."
                />
              </div>
            ) : (
              <div className="divide-y divide-border/75">
                {filteredPlanned.map((item) => {
                  const meta = CATEGORY_META[item.category] || CATEGORY_META.other;
                  const Icon = meta.icon;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', meta.iconBgClass)}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-foreground truncate">{item.title}</div>
                          <div className="text-xs text-muted-foreground truncate">
                            {meta.label}
                            {item.source ? ` · ${item.source}` : ''} · {item.expectedDate || 'Date TBD'} ·{' '}
                            {formatCountdown(item.daysUntil)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-2.5 pl-12 sm:pl-0">
                        <span className="font-mono text-sm font-bold tabular-nums text-foreground">
                          {formatPeso(item.amount, fakeMode)}
                        </span>
                        {canUpdate && !readOnly && (
                          <div className="inline-flex items-center gap-1.5">
                            <Button variant="outline" size="sm" onClick={() => openReceiveSheet(item)}>
                              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Received</span>
                            </Button>
                            <Button variant="ghost" size="iconSm" onClick={() => openEdit(item)} aria-label={`Edit ${item.title}`}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 3: RECEIVED HISTORY
      ════════════════════════════════════════════════════════════════════ */}
      {viewTab === 'received' && (
        <Card className="overflow-hidden">
          <CardHeader className="pb-3 border-b border-border/75">
            <CardTitle className="text-base">Received Payout History</CardTitle>
            <CardDescription>
              Completed bonuses and time deposit interest payouts
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {summary.received.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={CheckCircle2}
                  title="No received payouts yet"
                  description="When a planned receivable arrives, mark it received to log it here and optionally credit a live account."
                />
              </div>
            ) : (
              <div className="divide-y divide-border/75">
                {summary.received.map((item) => {
                  const meta = CATEGORY_META[item.category] || CATEGORY_META.other;
                  const isConfirm = confirmDeleteId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-foreground truncate">{item.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {meta.label} · Received {item.receivedDate || item.expectedDate || '—'}
                          {item.depositedAccountName
                            ? ` · Deposited to ${item.depositedAccountName}`
                            : ' · Marked received only'}
                        </div>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-2.5">
                        <span className="font-mono text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                          +{formatPeso(item.receivedAmount ?? item.amount, fakeMode)}
                        </span>
                        {canUpdate && !readOnly && (
                          <div className="inline-flex items-center gap-1.5">
                            {isConfirm ? (
                              <>
                                <Button variant="destructiveSolid" size="sm" onClick={() => handleDelete(item)}>
                                  Confirm
                                </Button>
                                <Button variant="outline" size="sm" onClick={() => setConfirmDeleteId(null)}>
                                  Cancel
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button variant="outline" size="sm" onClick={() => handleReopen(item)} className="gap-1">
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  <span>Reopen</span>
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="iconSm"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                  aria-label={`Delete ${item.title}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          ADD / EDIT RECEIVABLE SHEET
      ════════════════════════════════════════════════════════════════════ */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Receivable' : 'Plan Incoming Receivable'}</DialogTitle>
            <DialogDescription>
              Schedule an expected bonus, time deposit interest payout, or upcoming inflow. Planned amounts stay separate from live Net Worth.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveReceivable} className="space-y-4">
            {/* Category Segmented Picker */}
            <div className="space-y-1.5">
              <Label>Payout Type</Label>
              <div className="grid grid-cols-3 gap-1 rounded-[11px] bg-secondary/85 p-[3px]">
                {RECEIVABLE_CATEGORIES.map((c) => {
                  const active = form.category === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, category: c.id }))}
                      className={cn(
                        'min-h-[34px] md:min-h-[30px] rounded-[8px] px-2 text-xs font-medium transition-all cursor-pointer',
                        active
                          ? 'bg-card text-foreground font-semibold shadow-xs border border-border/60'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {c.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rec-title">Title / Description</Label>
              <Input
                id="rec-title"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder={
                  form.category === 'bonus'
                    ? 'e.g. Year-End Performance Bonus / 13th Month'
                    : form.category === 'time_deposit'
                      ? 'e.g. Maya 6-Month Time Deposit Maturity'
                      : 'e.g. Quarterly Dividend / Client Payout'
                }
                required
              />
            </div>

            {/* Built-in Time Deposit Interest Calculator */}
            {form.category === 'time_deposit' && (
              <div className="rounded-2xl border border-border/80 bg-secondary/30 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    Time Deposit Interest Estimator
                  </div>
                  {tdCalc && tdCalc.netInterest > 0 && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setForm((f) => ({ ...f, amount: tdCalc.netInterest }))}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      Apply {formatPeso(tdCalc.netInterest, fakeMode)}
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <Label htmlFor="td-principal" className="text-[11px]">Principal</Label>
                    <CurrencyInput
                      id="td-principal"
                      value={form.tdPrincipal}
                      onValueChange={(v) => setForm((f) => ({ ...f, tdPrincipal: v }))}
                      placeholder="100,000"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="td-rate" className="text-[11px]">Annual Rate (%)</Label>
                    <Input
                      id="td-rate"
                      type="number"
                      step="any"
                      min="0"
                      value={form.tdRatePct}
                      onChange={(e) => setForm((f) => ({ ...f, tdRatePct: e.target.value }))}
                      placeholder="6.0"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="td-days" className="text-[11px]">Term (Days)</Label>
                    <Input
                      id="td-days"
                      type="number"
                      min="1"
                      value={form.tdTermDays}
                      onChange={(e) => setForm((f) => ({ ...f, tdTermDays: e.target.value }))}
                      placeholder="180"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-muted-foreground">Deduct 20% withholding tax</span>
                  <Switch
                    checked={form.tdApplyTax}
                    onCheckedChange={(checked) => setForm((f) => ({ ...f, tdApplyTax: checked }))}
                    aria-label="Deduct 20 percent withholding tax"
                  />
                </div>

                {tdCalc && tdCalc.principal > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs font-mono tabular-nums">
                    <span className="text-muted-foreground">
                      Gross {formatPeso(tdCalc.grossInterest, fakeMode)}
                      {form.tdApplyTax ? ` · Tax -${formatPeso(tdCalc.taxAmount, fakeMode)}` : ''}
                    </span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      Net Interest {formatPeso(tdCalc.netInterest, fakeMode)}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="rec-amount">Expected Payout Amount</Label>
                <CurrencyInput
                  id="rec-amount"
                  value={form.amount}
                  onValueChange={(v) => setForm((f) => ({ ...f, amount: v }))}
                  placeholder="50,000"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-date">Expected Payout Date</Label>
                <Input
                  id="rec-date"
                  type="date"
                  value={form.expectedDate}
                  onChange={(e) => setForm((f) => ({ ...f, expectedDate: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rec-source">Source / Bank / Employer (optional)</Label>
              <Input
                id="rec-source"
                value={form.source}
                onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                placeholder="e.g. Company Payroll, Maya Bank, Security Bank"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rec-notes">Planning Notes (optional)</Label>
              <Textarea
                id="rec-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="e.g. Allocate 50% to sinking fund, 50% to MP2"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)} className="w-full sm:w-auto">
                Cancel
              </Button>
              <Button type="submit" className="w-full sm:w-auto">
                {editingId ? 'Save Changes' : 'Save Receivable'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════
          MARK RECEIVED & OPTIONAL ACCOUNT DEPOSIT SHEET
      ════════════════════════════════════════════════════════════════════ */}
      <Dialog open={Boolean(receiveTarget)} onOpenChange={(open) => !open && setReceiveTarget(null)}>
        <DialogContent className="sm:max-w-md">
          {receiveTarget && (
            <>
              <DialogHeader>
                <DialogTitle>Mark Receivable as Received</DialogTitle>
                <DialogDescription>
                  Confirm actual payout for &ldquo;{receiveTarget.title}&rdquo;.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleConfirmReceive} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="recv-amount">Actual Amount Received</Label>
                    <CurrencyInput
                      id="recv-amount"
                      value={receiveAmount}
                      onValueChange={setReceiveAmount}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="recv-date">Date Received</Label>
                    <Input
                      id="recv-date"
                      type="date"
                      value={receiveDate}
                      onChange={(e) => setReceiveDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {accounts.length > 0 && (
                  <div className="rounded-2xl border border-border/80 bg-secondary/30 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-foreground">
                          Deposit into a live account
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Adds this payout to the chosen account balance and transaction log
                        </div>
                      </div>
                      <Switch
                        checked={depositToAccount}
                        onCheckedChange={setDepositToAccount}
                        aria-label="Deposit into a live account"
                      />
                    </div>

                    {depositToAccount && (
                      <div className="space-y-1">
                        <Label htmlFor="recv-account" className="text-xs">Destination Account</Label>
                        <NativeSelect
                          id="recv-account"
                          value={targetAccountId}
                          onChange={(e) => setTargetAccountId(e.target.value)}
                        >
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({formatPeso(a.balance, fakeMode)})
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                    )}
                  </div>
                )}

                <DialogFooter>
                  <Button type="button" variant="secondary" onClick={() => setReceiveTarget(null)} className="w-full sm:w-auto">
                    Cancel
                  </Button>
                  <Button type="submit" className="w-full sm:w-auto gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Confirm Received</span>
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
