import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  Download,
  Gift,
  Handshake,
  Printer,
  Target,
} from 'lucide-react';
import {
  KpiCard,
  AreaChartCard,
  BarChartCard,
  DonutChartCard,
} from '@/components/tremor/AnalyticsKit';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
  EmptyState,
} from '@/components/ui/primitives';
import ChristmasLimitTrackerCard from '@/components/budget/ChristmasLimitTrackerCard';
import {
  calcChristmasYearAnalytics,
  calcCreditPortfolioSummary,
  calcMonth,
  classifyExpense,
  cn,
  displayKey,
  formatPeso,
  getMonthKeys,
  getOtConfig,
  parseKey,
  shortKey,
} from '@/lib/utils';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { DataPagination, PageSizeSelect } from '@/components/ui/data-pagination';
import useInteractiveTable from '@/hooks/useInteractiveTable';
import {
  SortableFilterableHead,
  TableActiveControlsBar,
  TableDragCell,
  TableDragHead,
  getDragRowClassName,
} from '@/components/ui/DataTableControls';
import { saveTableOrderToBudgetData } from '@/lib/tableEngine';

const CAT_COLORS = {
  Fixed: 'var(--chart-2)',
  Debt: 'var(--chart-5)',
  Investment: 'var(--chart-3)',
  Variable: 'var(--chart-4)',
  Christmas: 'var(--chart-1)',
};

const REPORT_SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'cashflow', label: 'Cashflow' },
  { id: 'cards', label: 'Cards & Debt' },
  { id: 'holiday', label: 'Holiday & Goals' },
];

function limitToneText(status) {
  if (status === 'over_limit') return 'text-rose-600 dark:text-rose-400';
  if (status === 'near_limit') return 'text-amber-600 dark:text-amber-400';
  if (status === 'on_track') return 'text-emerald-600 dark:text-emerald-400';
  return 'text-muted-foreground';
}

function limitToneBar(status) {
  if (status === 'over_limit') return 'bg-rose-500';
  if (status === 'near_limit') return 'bg-amber-500';
  return 'bg-emerald-500';
}

function limitToneSoftBar(status) {
  if (status === 'over_limit') return 'bg-rose-500/35';
  if (status === 'near_limit') return 'bg-amber-500/35';
  return 'bg-emerald-500/35';
}

export default function ReportsView({
  budgetData = {},
  setBudgetData,
  accounts = [],
  debts = [],
  credits = [],
  majorExpenses = [],
  fakeMode = false,
  readOnly = false,
  canUpdate = true,
  setTab,
}) {
  const [range, setRange] = useState('6m');
  const [section, setSection] = useState('overview');

  const allKeys = useMemo(() => getMonthKeys(budgetData), [budgetData]);
  const latestYear = useMemo(() => {
    const lastKey = allKeys[allKeys.length - 1];
    return parseKey(lastKey)?.year || new Date().getFullYear();
  }, [allKeys]);
  const [holidayYear, setHolidayYear] = useState(latestYear);

  const selectedKeys = useMemo(() => {
    const count = range === '3m' ? 3 : range === '6m' ? 6 : range === '12m' ? 12 : allKeys.length;
    return allKeys.slice(-Math.max(1, count));
  }, [allKeys, range]);

  const otConfig = useMemo(() => getOtConfig(budgetData), [budgetData]);

  // ─── MONTHLY CASHFLOW (PLANNED VS ACTUAL + CHRISTMAS) ──────────────────
  const rows = useMemo(() => {
    let runningActualSavings = 0;
    let runningPlannedSavings = 0;
    return selectedKeys.map((k) => {
      const m = calcMonth(budgetData[k] || {}, otConfig);
      runningActualSavings += m.savings;
      runningPlannedSavings += m.plannedSavings;
      return {
        key: k,
        label: shortKey(k),
        fullLabel: displayKey(k),
        income: Math.round(m.income),
        otIncome: Math.round(m.otIncome),
        plannedExpenses: Math.round(m.plannedExpenses),
        expenses: Math.round(m.expenses),
        unpaidPlanned: Math.round(m.unpaidPlannedExpenses),
        christmasPlanned: Math.round(m.christmasPlannedIncluded || 0),
        christmasActual: Math.round(m.christmasExpensesIncluded || 0),
        savings: Math.round(m.savings),
        plannedSavings: Math.round(m.plannedSavings),
        savingsRate: m.savingsRate,
        plannedSavingsRate: m.plannedSavingsRate,
        cumulativeSavings: Math.round(runningActualSavings),
        cumulativePlannedSavings: Math.round(runningPlannedSavings),
      };
    });
  }, [selectedKeys, budgetData, otConfig]);

  const reversedRows = useMemo(() => [...rows].reverse(), [rows]);

  // ─── CREDIT CARD PORTFOLIO (CURRENT VS FUTURE STATEMENTS) ──────────────
  const creditPortfolio = useMemo(
    () =>
      calcCreditPortfolioSummary(
        debts,
        budgetData?.ccHistory || [],
        budgetData?.installmentPlans || []
      ),
    [debts, budgetData?.ccHistory, budgetData?.installmentPlans]
  );

  // ─── CHRISTMAS SEASON ANALYTICS ────────────────────────────────────────
  const christmasAnalytics = useMemo(
    () => calcChristmasYearAnalytics(budgetData, holidayYear),
    [budgetData, holidayYear]
  );
  const xmasCur = christmasAnalytics.current;

  const christmasCategoryBarData = useMemo(
    () =>
      (xmasCur.byCategory || []).map((c) => ({
        label: c.shortLabel,
        planned: Math.round(c.planned || 0),
        actual: Math.round(c.actual || 0),
      })),
    [xmasCur.byCategory]
  );

  // ─── RECEIVABLES & MAJOR GOALS SUMMARY ─────────────────────────────────
  const receivablesSummary = useMemo(() => {
    const safeCredits = Array.isArray(credits) ? credits : [];
    const open = safeCredits.filter((c) => !c.done);
    const settled = safeCredits.filter((c) => Boolean(c.done));
    const openTotal = open.reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const settledTotal = settled.reduce((s, c) => s + (Number(c.amount) || 0), 0);
    return {
      open,
      openCount: open.length,
      settledCount: settled.length,
      openTotal,
      settledTotal,
    };
  }, [credits]);

  const goalsSummary = useMemo(() => {
    const safeGoals = Array.isArray(majorExpenses) ? majorExpenses : [];
    const active = safeGoals.filter((g) => !g.done);
    const completed = safeGoals.filter((g) => Boolean(g.done));
    const activeBudget = active.reduce((s, g) => s + (Number(g.budget) || 0), 0);
    const activeSaved = active.reduce((s, g) => s + (Number(g.saved) || 0), 0);
    const progressPct =
      activeBudget > 0 ? Math.min(100, (activeSaved / activeBudget) * 100) : 0;
    return {
      active,
      activeCount: active.length,
      completedCount: completed.length,
      activeBudget,
      activeSaved,
      progressPct,
    };
  }, [majorExpenses]);

  // ─── PERIOD TOTALS & EXPENSE MIX ───────────────────────────────────────
  const totals = useMemo(() => {
    const income = rows.reduce((s, r) => s + r.income, 0);
    const expenses = rows.reduce((s, r) => s + r.expenses, 0);
    const plannedExpenses = rows.reduce((s, r) => s + r.plannedExpenses, 0);
    const unpaidPlanned = Math.max(0, plannedExpenses - expenses);
    const savings = income - expenses;
    const plannedSavings = income - plannedExpenses;
    const avgRate = income > 0 ? (savings / income) * 100 : 0;
    const plannedRate = income > 0 ? (plannedSavings / income) * 100 : 0;
    const totalAssets = accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const totalCurrentDebt = creditPortfolio.totalCurrentBalance;
    return {
      income,
      expenses,
      plannedExpenses,
      unpaidPlanned,
      savings,
      plannedSavings,
      avgRate,
      plannedRate,
      totalAssets,
      totalCurrentDebt,
      netWorth: totalAssets - totalCurrentDebt,
    };
  }, [rows, accounts, creditPortfolio.totalCurrentBalance]);

  const expenseMix = useMemo(() => {
    const map = { Fixed: 0, Debt: 0, Investment: 0, Variable: 0, Christmas: 0 };
    selectedKeys.forEach((k) => {
      const md = budgetData[k];
      if (!md) return;
      ['5th', '20th'].forEach((p) => {
        (md[p]?.expenses || []).forEach((e) => {
          const cat = classifyExpense(e.name);
          map[cat] = (map[cat] || 0) + (Number(e.amount) || 0);
        });
      });
      const m = calcMonth(md, otConfig);
      if (m.christmasExpensesIncluded > 0) {
        map.Christmas += m.christmasExpensesIncluded;
      }
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value, color: CAT_COLORS[name] }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [selectedKeys, budgetData, otConfig]);

  // ─── INTERACTIVE TABLE 1: MONTHLY PERFORMANCE LEDGER ───────────────────
  const ledgerColumns = useMemo(
    () => [
      { key: 'key', label: 'Month', type: 'date', dateGranularity: 'month', getValue: (r) => r.key },
      { key: 'income', label: 'Income', type: 'number', align: 'right', getValue: (r) => r.income },
      { key: 'otIncome', label: 'Net OT', type: 'number', align: 'right', getValue: (r) => r.otIncome },
      { key: 'plannedExpenses', label: 'Planned Out', type: 'number', align: 'right', getValue: (r) => r.plannedExpenses },
      { key: 'expenses', label: 'Actual Out', type: 'number', align: 'right', getValue: (r) => r.expenses },
      { key: 'christmasPlanned', label: 'Christmas', type: 'number', align: 'right', getValue: (r) => r.christmasPlanned },
      { key: 'savings', label: 'Net Savings', type: 'number', align: 'right', getValue: (r) => r.savings },
      { key: 'savingsRate', label: 'Rate', type: 'number', align: 'right', getValue: (r) => r.savingsRate },
    ],
    []
  );

  const ledgerTable = useInteractiveTable({
    tableId: 'reports-monthly-ledger',
    rows: reversedRows,
    getRowId: (r) => r.key,
    columns: ledgerColumns,
    manualOrderIds: budgetData?.tableOrders?.['reports-monthly-ledger'] || [],
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, 'reports-monthly-ledger', nextIds),
    canReorder: Boolean(canUpdate && !readOnly && setBudgetData),
  });

  const ledgerPagination = usePaginatedList(ledgerTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${range}-${ledgerTable.sortState?.key || ''}-${ledgerTable.sortState?.dir || ''}-${ledgerTable.activeFilterCount}`,
  });

  // ─── INTERACTIVE TABLE 2: CARD-BY-CARD STATEMENT SUMMARY ───────────────
  const cardColumns = useMemo(
    () => [
      { key: 'name', label: 'Card', type: 'text', getValue: (c) => c.name || '' },
      { key: 'currentBalance', label: 'Current Statement', type: 'number', align: 'right', getValue: (c) => c.currentBalance },
      { key: 'futureUnbilled', label: 'Future Unbilled', type: 'number', align: 'right', getValue: (c) => c.futureUnbilled },
      { key: 'installmentsRemaining', label: 'Installments', type: 'number', align: 'right', getValue: (c) => c.installmentsRemaining },
      { key: 'limit', label: 'Credit Limit', type: 'number', align: 'right', getValue: (c) => c.limit },
      { key: 'availableCredit', label: 'Available', type: 'number', align: 'right', getValue: (c) => c.availableCredit },
      { key: 'utilizationPct', label: 'Utilization', type: 'number', align: 'right', getValue: (c) => c.utilizationPct },
    ],
    []
  );

  const cardsTable = useInteractiveTable({
    tableId: 'reports-cards-summary',
    rows: creditPortfolio.perCard,
    getRowId: (c) => String(c.id),
    columns: cardColumns,
    manualOrderIds: budgetData?.tableOrders?.['reports-cards-summary'] || [],
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, 'reports-cards-summary', nextIds),
    canReorder: Boolean(canUpdate && !readOnly && setBudgetData),
  });

  // ─── CSV EXPORT ────────────────────────────────────────────────────────
  const handleExportCsv = () => {
    const header = [
      'Month',
      'Income (PHP)',
      'Net OT (PHP)',
      'Planned Outflows (PHP)',
      'Actual Outflows (PHP)',
      'Unpaid Planned (PHP)',
      'Christmas Planned (PHP)',
      'Christmas Actual (PHP)',
      'Actual Savings (PHP)',
      'Planned Savings (PHP)',
      'Savings Rate (%)',
    ];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          `"${r.fullLabel}"`,
          r.income,
          r.otIncome,
          r.plannedExpenses,
          r.expenses,
          r.unpaidPlanned,
          r.christmasPlanned,
          r.christmasActual,
          r.savings,
          r.plannedSavings,
          r.savingsRate.toFixed(1),
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `financial-report-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Financial report CSV downloaded');
  };

  // Compact Christmas bar percentages for Overview digest
  const xmasHasLimit = xmasCur.limitStatus && xmasCur.limitStatus.limit > 0;
  const xmasPlannedPct = xmasHasLimit
    ? Math.max(0, Math.min(100, xmasCur.limitStatus.barPct))
    : 0;
  const xmasActualPct = xmasHasLimit
    ? Math.max(0, Math.min(100, xmasCur.actualLimitStatus?.barPct || 0))
    : 0;

  return (
    <div className="space-y-5">
      {/* ─── TOP HEADER & GLOBAL CONTROLS ────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="hidden md:block text-lg md:text-xl font-bold tracking-tight text-foreground">
            Financial Reports &amp; Analytics
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            Planned vs. actual cashflow, credit card statement schedules, holiday limits, and goal tracking
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={range} onValueChange={setRange}>
            <TabsList>
              <TabsTrigger value="3m">3M</TabsTrigger>
              <TabsTrigger value="6m">6M</TabsTrigger>
              <TabsTrigger value="12m">12M</TabsTrigger>
              <TabsTrigger value="all">All</TabsTrigger>
            </TabsList>
          </Tabs>

          <Button variant="outline" size="sm" onClick={handleExportCsv} className="whitespace-nowrap">
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="hidden sm:inline-flex whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
        </div>
      </div>

      {/* ─── QUICK REPORT SECTION TABS (iOS SEGMENTED CONTROL) ───────────── */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-border/75 pb-3">
        <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
          <div
            role="tablist"
            aria-label="Financial report sections"
            className="inline-flex items-center gap-0.5 rounded-[11px] bg-secondary/85 p-[3px]"
          >
            {REPORT_SECTIONS.map((tab) => {
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSection(tab.id)}
                  className={cn(
                    'inline-flex items-center justify-center min-h-[34px] md:min-h-[28px] px-3.5 text-xs font-medium rounded-[8px] transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]',
                    active
                      ? 'bg-card text-foreground font-semibold shadow-xs border border-border/60'
                      : 'text-muted-foreground hover:text-foreground border border-transparent'
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-xs text-muted-foreground font-mono tabular-nums">
          {rows.length} {rows.length === 1 ? 'month' : 'months'} in view · {creditPortfolio.cardCount} cards
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 1: UNIFIED EXECUTIVE OVERVIEW
      ════════════════════════════════════════════════════════════════════ */}
      {section === 'overview' && (
        <div className="space-y-5">
          {/* 4-Card Executive KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            <KpiCard
              label="Period Income"
              value={formatPeso(totals.income, fakeMode)}
              subtext={`${rows.length} ${rows.length === 1 ? 'month' : 'months'} combined`}
              tone="info"
            />
            <KpiCard
              label="Period Outflows"
              value={formatPeso(totals.expenses, fakeMode)}
              subtext={
                totals.unpaidPlanned > 0
                  ? `Planned ${formatPeso(totals.plannedExpenses, fakeMode)} · ${formatPeso(totals.unpaidPlanned, fakeMode)} unpaid`
                  : 'All budgeted outflows settled'
              }
              tone={totals.unpaidPlanned > 0 ? 'warning' : 'neutral'}
            />
            <KpiCard
              label="Net Savings"
              value={formatPeso(totals.savings, fakeMode)}
              subtext={
                totals.unpaidPlanned > 0
                  ? `Planned ${formatPeso(totals.plannedSavings, fakeMode)} · ${totals.avgRate.toFixed(1)}% rate`
                  : `${totals.avgRate.toFixed(1)}% average rate`
              }
              tone={
                totals.savings < 0
                  ? 'negative'
                  : totals.plannedSavings < 0
                    ? 'warning'
                    : 'positive'
              }
            />
            <KpiCard
              label="Current Net Worth"
              value={formatPeso(totals.netWorth, fakeMode)}
              subtext={
                creditPortfolio.totalFutureUnbilled > 0
                  ? `Current debt ${formatPeso(totals.totalCurrentDebt, fakeMode)} · +${formatPeso(creditPortfolio.totalFutureUnbilled, fakeMode)} future`
                  : `Assets ${formatPeso(totals.totalAssets, fakeMode)} · Debt ${formatPeso(totals.totalCurrentDebt, fakeMode)}`
              }
              tone={totals.netWorth >= 0 ? 'positive' : 'negative'}
            />
          </div>

          {/* Primary Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7">
              <BarChartCard
                title="Monthly Income vs. Planned & Actual"
                description="Compare total income against planned budgets and paid outflows"
                data={rows}
                index="label"
                masked={fakeMode}
                categories={[
                  { key: 'income', label: 'Income', color: 'var(--chart-1)' },
                  { key: 'plannedExpenses', label: 'Planned', color: 'var(--chart-4)' },
                  { key: 'expenses', label: 'Actual', color: 'var(--chart-5)' },
                ]}
                headerAction={
                  <Button variant="ghost" size="sm" onClick={() => setSection('cashflow')} className="whitespace-nowrap">
                    Cashflow Ledger
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                }
              />
            </div>
            <div className="lg:col-span-5">
              <DonutChartCard
                title="Period Expense Breakdown"
                description={`Category shares across ${rows.length} months (including Christmas)`}
                data={expenseMix}
                masked={fakeMode}
                centerLabel="Actual"
              />
            </div>
          </div>

          {/* 3-Column Executive Commitments & Headroom Digest */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* 1. Credit Cards & Future Statements Digest */}
            <Card className="flex flex-col">
              <CardHeader className="pb-3 flex flex-row items-start justify-between gap-2 space-y-0">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
                    <CreditCard className="h-4 w-4 text-primary shrink-0" />
                    <span>Credit Card Statements</span>
                  </CardTitle>
                  <CardDescription className="mt-0.5">
                    Current balance vs. future unbilled schedule
                  </CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSection('cards')}
                  className="whitespace-nowrap shrink-0"
                >
                  Details
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </CardHeader>
              <CardContent className="flex-1 space-y-3 border-t border-border pt-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-[11px] text-muted-foreground">Current Statement</div>
                    <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
                      {formatPeso(creditPortfolio.totalCurrentBalance, fakeMode)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Future Unbilled</div>
                    <div
                      className={cn(
                        'mt-0.5 font-mono text-base font-semibold tabular-nums',
                        creditPortfolio.totalFutureUnbilled > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-foreground'
                      )}
                    >
                      {formatPeso(creditPortfolio.totalFutureUnbilled, fakeMode)}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-muted-foreground">Effective Utilization</span>
                    <span
                      className={cn(
                        'font-semibold',
                        creditPortfolio.utilizationPct > 50
                          ? 'text-rose-600 dark:text-rose-400'
                          : creditPortfolio.utilizationPct > 30
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      )}
                    >
                      {creditPortfolio.utilizationPct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        creditPortfolio.utilizationPct > 50
                          ? 'bg-rose-500'
                          : creditPortfolio.utilizationPct > 30
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      )}
                      style={{ width: `${Math.min(100, creditPortfolio.utilizationPct)}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono tabular-nums text-muted-foreground">
                    <span>Avail {formatPeso(creditPortfolio.totalAvailableCredit, fakeMode)}</span>
                    <span>
                      {creditPortfolio.nextFutureLabel
                        ? `Next: ${creditPortfolio.nextFutureLabel}`
                        : `Limit ${formatPeso(creditPortfolio.totalCreditLimit, fakeMode)}`}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 2. Christmas Season Limit Digest */}
            <Card className="flex flex-col">
              <CardHeader className="pb-3 flex flex-row items-start justify-between gap-2 space-y-0">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
                    <Gift className="h-4 w-4 text-primary shrink-0" />
                    <span>Christmas Limit ({holidayYear})</span>
                  </CardTitle>
                  <CardDescription className="mt-0.5">
                    Total planned (actual paid + unpaid budgets)
                  </CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSection('holiday')}
                  className="whitespace-nowrap shrink-0"
                >
                  Details
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </CardHeader>
              <CardContent className="flex-1 space-y-3 border-t border-border pt-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-muted-foreground">Total Planned</div>
                    <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
                      {formatPeso(xmasCur.totalPlanned, fakeMode)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-muted-foreground">
                      {xmasHasLimit ? `Limit ${formatPeso(xmasCur.limitStatus.limit, fakeMode)}` : 'No season cap'}
                    </div>
                    <div
                      className={cn(
                        'mt-0.5 text-xs font-semibold font-mono tabular-nums',
                        xmasHasLimit ? limitToneText(xmasCur.limitStatus.status) : 'text-muted-foreground'
                      )}
                    >
                      {xmasHasLimit
                        ? `${xmasCur.limitStatus.statusLabel} (${xmasCur.limitStatus.usedPct.toFixed(0)}%)`
                        : `${xmasCur.itemCount} items`}
                    </div>
                  </div>
                </div>

                {xmasHasLimit && (
                  <div className="relative h-2 w-full rounded-full bg-secondary overflow-hidden">
                    <div
                      className={cn(
                        'absolute inset-y-0 left-0 rounded-full transition-all',
                        limitToneSoftBar(xmasCur.limitStatus.status)
                      )}
                      style={{ width: `${xmasPlannedPct}%` }}
                    />
                    <div
                      className={cn(
                        'relative h-full rounded-full transition-all',
                        limitToneBar(xmasCur.limitStatus.status)
                      )}
                      style={{ width: `${xmasActualPct}%` }}
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono tabular-nums text-muted-foreground">
                  <span>Actual {formatPeso(xmasCur.totalActual, fakeMode)}</span>
                  <span>Unpaid {formatPeso(xmasCur.unpaidPlanned, fakeMode)}</span>
                </div>
              </CardContent>
            </Card>

            {/* 3. Receivables & Major Goals Digest */}
            <Card className="flex flex-col">
              <CardHeader className="pb-3 flex flex-row items-start justify-between gap-2 space-y-0">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
                    <Target className="h-4 w-4 text-primary shrink-0" />
                    <span>Receivables &amp; Goals</span>
                  </CardTitle>
                  <CardDescription className="mt-0.5">
                    Pending credits owed to you and active milestones
                  </CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSection('holiday')}
                  className="whitespace-nowrap shrink-0"
                >
                  Details
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </CardHeader>
              <CardContent className="flex-1 space-y-3 border-t border-border pt-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-foreground">Credits Owed to You</div>
                    <div className="text-[11px] text-muted-foreground">
                      {receivablesSummary.openCount} pending · {receivablesSummary.settledCount} settled
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                    {formatPeso(receivablesSummary.openTotal, fakeMode)}
                  </span>
                </div>

                <div className="border-t border-border pt-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-foreground">Major Goals Target</div>
                    <div className="text-[11px] text-muted-foreground">
                      {goalsSummary.activeCount} active · {goalsSummary.completedCount} completed
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-foreground shrink-0">
                    {formatPeso(goalsSummary.activeBudget, fakeMode)}
                  </span>
                </div>

                {setTab && (
                  <div className="pt-1 flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setTab('credits')}
                      className="flex-1 text-xs whitespace-nowrap"
                    >
                      Credits
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setTab('expenses')}
                      className="flex-1 text-xs whitespace-nowrap"
                    >
                      Goals
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 2: CASHFLOW (PLANNED VS ACTUAL + MONTHLY LEDGER)
      ════════════════════════════════════════════════════════════════════ */}
      {section === 'cashflow' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            <KpiCard
              label="Period Income"
              value={formatPeso(totals.income, fakeMode)}
              subtext={`${rows.length} ${rows.length === 1 ? 'month' : 'months'}`}
              tone="info"
            />
            <KpiCard
              label="Total Planned Outflows"
              value={formatPeso(totals.plannedExpenses, fakeMode)}
              subtext={`Includes ${formatPeso(totals.unpaidPlanned, fakeMode)} unpaid planned`}
              tone={totals.unpaidPlanned > 0 ? 'warning' : 'neutral'}
            />
            <KpiCard
              label="Actual Paid Outflows"
              value={formatPeso(totals.expenses, fakeMode)}
              subtext={`${totals.plannedExpenses > 0 ? ((totals.expenses / totals.plannedExpenses) * 100).toFixed(0) : 0}% of planned paid`}
            />
            <KpiCard
              label="Planned Net Surplus"
              value={formatPeso(totals.plannedSavings, fakeMode)}
              subtext={`${totals.plannedRate.toFixed(1)}% planned rate · Actual ${formatPeso(totals.savings, fakeMode)}`}
              tone={totals.plannedSavings >= 0 ? 'positive' : 'negative'}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7">
              <BarChartCard
                title="Monthly Income vs. Planned & Actual"
                description="Side-by-side comparison including unpaid budgeted bills and Christmas"
                data={rows}
                index="label"
                masked={fakeMode}
                categories={[
                  { key: 'income', label: 'Income', color: 'var(--chart-1)' },
                  { key: 'plannedExpenses', label: 'Planned Outflows', color: 'var(--chart-4)' },
                  { key: 'expenses', label: 'Actual Outflows', color: 'var(--chart-5)' },
                ]}
              />
            </div>
            <div className="lg:col-span-5">
              <DonutChartCard
                title="Period Expense Breakdown"
                description={`Category shares across ${rows.length} months`}
                data={expenseMix}
                masked={fakeMode}
                centerLabel="Actual"
              />
            </div>
          </div>

          <AreaChartCard
            title="Cumulative Savings Growth (Actual vs. Planned)"
            description="Running cash surplus accumulated over the selected range"
            data={rows}
            index="label"
            masked={fakeMode}
            categories={[
              { key: 'cumulativeSavings', label: 'Cumulative Actual Surplus', color: 'var(--chart-1)' },
              { key: 'cumulativePlannedSavings', label: 'Cumulative Planned Surplus', color: 'var(--chart-2)' },
            ]}
          />

          {/* Interactive Monthly Performance Ledger */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 space-y-0 pb-3">
              <div>
                <CardTitle>Monthly Performance Ledger</CardTitle>
                <CardDescription>
                  Profit-and-loss summary per month with planned vs. actual outflows and Christmas totals
                </CardDescription>
              </div>
              <PageSizeSelect
                pageSize={ledgerPagination.pageSize}
                onPageSizeChange={ledgerPagination.setPageSize}
                options={ledgerPagination.pageSizeOptions}
              />
            </CardHeader>
            <CardContent>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <TableActiveControlsBar table={ledgerTable} className="rounded-t-lg border-x border-t" />
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableDragHead />
                      {ledgerColumns.map((col) => (
                        <SortableFilterableHead key={col.key} col={col} table={ledgerTable} />
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ledgerPagination.visibleItems.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={ledgerColumns.length + 1}
                          className="py-8 text-center text-xs text-muted-foreground"
                        >
                          No months match the active column filters.{' '}
                          <button
                            type="button"
                            onClick={ledgerTable.clearAllFilters}
                            className="text-primary font-medium hover:underline cursor-pointer"
                          >
                            Clear column filters
                          </button>
                        </TableCell>
                      </TableRow>
                    ) : (
                      ledgerPagination.visibleItems.map((r, idx) => {
                        const absIdx = (ledgerPagination.page - 1) * ledgerPagination.pageSize + idx;
                        const drag = ledgerTable.getRowDragProps(r, absIdx);
                        return (
                          <TableRow
                            key={r.key}
                            {...drag.rowProps}
                            className={getDragRowClassName(drag)}
                          >
                            <TableDragCell handleProps={drag.handleProps} />
                            <TableCell className="font-medium whitespace-nowrap">{r.fullLabel}</TableCell>
                            <TableCell className="text-right font-mono tabular-nums">
                              {formatPeso(r.income, fakeMode)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                              {formatPeso(r.otIncome, fakeMode)}
                            </TableCell>
                            <TableCell className="text-right font-mono tabular-nums text-muted-foreground">
                              {formatPeso(r.plannedExpenses, fakeMode)}
                            </TableCell>
                            <TableCell className="text-right font-mono tabular-nums">
                              {formatPeso(r.expenses, fakeMode)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground whitespace-nowrap">
                              {r.christmasPlanned > 0 || r.christmasActual > 0
                                ? `${formatPeso(r.christmasPlanned, fakeMode)} / ${formatPeso(r.christmasActual, fakeMode)}`
                                : '—'}
                            </TableCell>
                            <TableCell
                              className={cn(
                                'text-right font-mono font-semibold tabular-nums',
                                r.savings >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              )}
                            >
                              {formatPeso(r.savings, fakeMode)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">
                              {r.savingsRate.toFixed(1)}%
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-border">
                {ledgerPagination.visibleItems.map((r) => (
                  <div key={r.key} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">{r.fullLabel}</span>
                      <span
                        className={cn(
                          'font-mono text-sm font-semibold tabular-nums',
                          r.savings >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        )}
                      >
                        {formatPeso(r.savings, fakeMode)} ({r.savingsRate.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground font-mono tabular-nums">
                      <span>In {formatPeso(r.income, fakeMode)}</span>
                      <span>Plan {formatPeso(r.plannedExpenses, fakeMode)}</span>
                      <span>Act {formatPeso(r.expenses, fakeMode)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <DataPagination pagination={ledgerPagination} itemLabel="months" />
            </CardContent>
          </Card>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 3: CARDS & DEBT (CURRENT VS FUTURE STATEMENTS + SCHEDULE)
      ════════════════════════════════════════════════════════════════════ */}
      {section === 'cards' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            <KpiCard
              label="Current Statement Balances"
              value={formatPeso(creditPortfolio.totalCurrentBalance, fakeMode)}
              subtext={`${creditPortfolio.cardCount} cards · Min ${formatPeso(creditPortfolio.totalMinPayment, fakeMode)}/mo`}
              tone="neutral"
            />
            <KpiCard
              label="Future Unbilled Charges"
              value={formatPeso(creditPortfolio.totalFutureUnbilled, fakeMode)}
              subtext={
                creditPortfolio.totalFutureCount > 0
                  ? `${creditPortfolio.totalFutureCount} ${creditPortfolio.totalFutureCount === 1 ? 'charge' : 'charges'} · Next ${creditPortfolio.nextFutureLabel || 'scheduled'}`
                  : 'No future statement charges'
              }
              tone={creditPortfolio.totalFutureUnbilled > 0 ? 'warning' : 'neutral'}
            />
            <KpiCard
              label="Effective Utilization"
              value={`${creditPortfolio.utilizationPct.toFixed(1)}%`}
              subtext={`Limit ${formatPeso(creditPortfolio.totalCreditLimit, fakeMode)} (incl. future & inst.)`}
              tone={
                creditPortfolio.utilizationPct > 50
                  ? 'negative'
                  : creditPortfolio.utilizationPct > 30
                    ? 'warning'
                    : 'positive'
              }
              progress={creditPortfolio.utilizationPct}
              progressClassName={
                creditPortfolio.utilizationPct > 50
                  ? 'bg-rose-500'
                  : creditPortfolio.utilizationPct > 30
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
              }
            />
            <KpiCard
              label="Available Credit"
              value={formatPeso(creditPortfolio.totalAvailableCredit, fakeMode)}
              subtext={
                creditPortfolio.totalInstallmentsRemaining > 0
                  ? `After ${formatPeso(creditPortfolio.totalInstallmentsRemaining, fakeMode)} installments`
                  : 'After current & future statements'
              }
              tone="positive"
            />
          </div>

          {/* Upcoming Statement Cutoff Schedule */}
          <Card>
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-primary shrink-0" />
                  <span>Statement Billing Schedule</span>
                </CardTitle>
                <CardDescription className="mt-0.5">
                  Logged current and future statement charges grouped by billing cutoff date
                </CardDescription>
              </div>
              {setTab && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setTab('debts')}
                  className="whitespace-nowrap shrink-0"
                >
                  Open Debt Manager
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              )}
            </CardHeader>
            <CardContent className="border-t border-border pt-4">
              {creditPortfolio.upcomingStatements.length === 0 ? (
                <EmptyState
                  icon={CreditCard}
                  title="No statement charges logged yet"
                  description="Log Current or Future statement charges in Debt Manager or assign a Christmas expense to a credit card cutoff to forecast upcoming bills here."
                  action={
                    setTab ? (
                      <Button type="button" onClick={() => setTab('debts')}>
                        Manage Credit Cards
                      </Button>
                    ) : null
                  }
                />
              ) : (
                <div className="divide-y divide-border">
                  {creditPortfolio.upcomingStatements.map((stmt) => (
                    <div
                      key={stmt.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                          <span className="font-semibold text-foreground">{stmt.statementLabel}</span>
                          <span aria-hidden="true" className="text-muted-foreground">·</span>
                          <span
                            className={cn(
                              'text-xs font-medium',
                              stmt.billingCycle === 'future'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            )}
                          >
                            {stmt.billingCycle === 'future' ? 'Future Statement' : 'Current Statement'}
                          </span>
                          <span aria-hidden="true" className="text-muted-foreground">·</span>
                          <span className="text-xs text-muted-foreground font-mono tabular-nums">
                            {stmt.count} {stmt.count === 1 ? 'charge' : 'charges'}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground font-mono tabular-nums truncate">
                          {stmt.cards
                            .map((c) => `${c.cardName} ${formatPeso(c.amount, fakeMode)}`)
                            .join(' · ')}
                        </div>
                      </div>
                      <div className="text-left sm:text-right shrink-0">
                        <div className="font-mono text-sm font-semibold tabular-nums text-foreground">
                          {formatPeso(stmt.totalAmount, fakeMode)}
                        </div>
                        {stmt.syncedBudgetCount > 0 && (
                          <div className="text-[11px] text-muted-foreground">
                            Synced to Monthly Budget
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Card-by-Card Statement & Limit Summary Interactive Table */}
          <Card>
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 space-y-0">
              <div>
                <CardTitle>Card-by-Card Liability &amp; Headroom</CardTitle>
                <CardDescription>
                  Separate view of current balances, future unbilled charges, installments, and available credit per card
                </CardDescription>
              </div>
              {setTab && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setTab('debts')}
                  className="whitespace-nowrap shrink-0"
                >
                  Log Payment or Charge
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {creditPortfolio.perCard.length === 0 ? (
                <EmptyState
                  icon={CreditCard}
                  title="No credit cards configured"
                  description="Add credit cards or credit lines in Debt Manager to track statement balances and credit utilization."
                />
              ) : (
                <>
                  <div className="hidden md:block overflow-x-auto">
                    <TableActiveControlsBar table={cardsTable} className="rounded-t-lg border-x border-t" />
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableDragHead />
                          {cardColumns.map((col) => (
                            <SortableFilterableHead key={col.key} col={col} table={cardsTable} />
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {cardsTable.displayRows.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={cardColumns.length + 1}
                              className="py-8 text-center text-xs text-muted-foreground"
                            >
                              No cards match the active column filters.{' '}
                              <button
                                type="button"
                                onClick={cardsTable.clearAllFilters}
                                className="text-primary font-medium hover:underline cursor-pointer"
                              >
                                Clear column filters
                              </button>
                            </TableCell>
                          </TableRow>
                        ) : (
                          cardsTable.displayRows.map((c, idx) => {
                            const drag = cardsTable.getRowDragProps(c, idx);
                            return (
                              <TableRow
                                key={c.id}
                                {...drag.rowProps}
                                className={getDragRowClassName(drag)}
                              >
                                <TableDragCell handleProps={drag.handleProps} />
                                <TableCell>
                                  <div className="font-medium text-foreground">{c.name}</div>
                                  {c.nextFutureLabel && (
                                    <div className="text-[11px] text-amber-600 dark:text-amber-400">
                                      Next future: {c.nextFutureLabel}
                                    </div>
                                  )}
                                </TableCell>
                                <TableCell className="text-right font-mono font-semibold tabular-nums">
                                  {formatPeso(c.currentBalance, fakeMode)}
                                </TableCell>
                                <TableCell
                                  className={cn(
                                    'text-right font-mono tabular-nums',
                                    c.futureUnbilled > 0
                                      ? 'font-semibold text-amber-600 dark:text-amber-400'
                                      : 'text-muted-foreground'
                                  )}
                                >
                                  {formatPeso(c.futureUnbilled, fakeMode)}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                                  {formatPeso(c.installmentsRemaining, fakeMode)}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                                  {formatPeso(c.limit, fakeMode)}
                                </TableCell>
                                <TableCell className="text-right font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                                  {formatPeso(c.availableCredit, fakeMode)}
                                </TableCell>
                                <TableCell
                                  className={cn(
                                    'text-right font-mono text-xs font-semibold tabular-nums',
                                    c.utilizationPct > 50
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : c.utilizationPct > 30
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-foreground'
                                  )}
                                >
                                  {c.utilizationPct.toFixed(1)}%
                                </TableCell>
                              </TableRow>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Mobile Card List */}
                  <div className="md:hidden divide-y divide-border">
                    {cardsTable.displayRows.map((c) => (
                      <div key={c.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">{c.name}</span>
                          <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                            {formatPeso(c.currentBalance, fakeMode)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-muted-foreground">
                          <span className={c.futureUnbilled > 0 ? 'text-amber-600 dark:text-amber-400' : ''}>
                            Future {formatPeso(c.futureUnbilled, fakeMode)}
                          </span>
                          <span>Avail {formatPeso(c.availableCredit, fakeMode)}</span>
                          <span>{c.utilizationPct.toFixed(1)}% used</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 4: HOLIDAY & GOALS (CHRISTMAS LIMITS, RECEIVABLES, MAJOR GOALS)
      ════════════════════════════════════════════════════════════════════ */}
      {section === 'holiday' && (
        <div className="space-y-5">
          {/* Holiday Year Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-semibold text-foreground">
                Christmas Season Budget &amp; Limits ({holidayYear})
              </h3>
              <p className="text-xs text-muted-foreground">
                Evaluates Total Planned (Actual Paid + Unpaid Budgeted) against your whole-season ceiling
              </p>
            </div>
            <div className="flex items-center gap-2">
              <NativeSelect
                value={String(holidayYear)}
                onChange={(e) => setHolidayYear(Number(e.target.value))}
                aria-label="Select holiday report year"
                className="h-8 w-auto min-w-[92px] font-mono text-xs"
              >
                {christmasAnalytics.availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
              </NativeSelect>
              {setTab && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setTab('christmas-analytics')}
                  className="whitespace-nowrap"
                >
                  Open Christmas Analytics
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>

          {/* Full Dual-Layer Whole Season Limit Card */}
          <ChristmasLimitTrackerCard
            year={holidayYear}
            config={xmasCur.config}
            limitStatus={xmasCur.limitStatus}
            actualLimitStatus={xmasCur.actualLimitStatus}
            totalBudget={xmasCur.totalBudget}
            totalActual={xmasCur.totalActual}
            totalPlanned={xmasCur.totalPlanned}
            unpaidPlanned={xmasCur.unpaidPlanned}
            byCategory={xmasCur.byCategory}
            fakeMode={fakeMode}
            onOpenAnalytics={setTab ? () => setTab('christmas-analytics') : undefined}
          />

          {/* Christmas Planned vs Actual by Category (incl. Other) */}
          <BarChartCard
            title={`Christmas Planned vs. Actual by Category (${holidayYear})`}
            description="Covers Gifts, Food, Aguinaldo, Travel, Decor, and Other categories"
            data={xmasCur.itemCount > 0 ? christmasCategoryBarData : []}
            index="label"
            masked={fakeMode}
            categories={[
              { key: 'planned', label: 'Total Planned', color: 'var(--chart-4)' },
              { key: 'actual', label: 'Actual Paid', color: 'var(--chart-1)' },
            ]}
            emptyMessage={`No Christmas items logged for ${holidayYear} yet.`}
          />

          {/* Receivables & Major Goals 2-Column Split */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            {/* Credits Owed to You */}
            <Card className="flex flex-col">
              <CardHeader className="pb-3 flex flex-row items-start justify-between gap-2 space-y-0">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Handshake className="h-4 w-4 text-primary shrink-0" />
                    <span>Credits Owed to You</span>
                  </CardTitle>
                  <CardDescription className="mt-0.5">
                    {receivablesSummary.openCount} pending · {receivablesSummary.settledCount} settled
                  </CardDescription>
                </div>
                {setTab && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setTab('credits')}
                    className="whitespace-nowrap shrink-0"
                  >
                    Manage
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </CardHeader>
              <CardContent className="flex-1 space-y-3 border-t border-border pt-3.5">
                <div className="grid grid-cols-2 gap-3 pb-2 border-b border-border">
                  <div>
                    <div className="text-[11px] text-muted-foreground">Pending Receivables</div>
                    <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatPeso(receivablesSummary.openTotal, fakeMode)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Collected / Settled</div>
                    <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
                      {formatPeso(receivablesSummary.settledTotal, fakeMode)}
                    </div>
                  </div>
                </div>

                {receivablesSummary.open.length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted-foreground">
                    No pending receivables right now.
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {receivablesSummary.open.slice(0, 6).map((c, idx) => (
                      <div
                        key={c.id || idx}
                        className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-foreground truncate">
                            {c.person || c.name || 'Receivable'}
                          </div>
                          <div className="text-xs text-muted-foreground truncate">
                            {c.note || c.reason || 'Pending collection'}
                            {c.dueDate ? ` · Due ${c.dueDate}` : ''}
                          </div>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                          {formatPeso(c.amount, fakeMode)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Major Goals & Milestones */}
            <Card className="flex flex-col">
              <CardHeader className="pb-3 flex flex-row items-start justify-between gap-2 space-y-0">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Target className="h-4 w-4 text-primary shrink-0" />
                    <span>Major Goals &amp; Milestones</span>
                  </CardTitle>
                  <CardDescription className="mt-0.5">
                    {goalsSummary.activeCount} active · {goalsSummary.completedCount} completed
                  </CardDescription>
                </div>
                {setTab && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setTab('expenses')}
                    className="whitespace-nowrap shrink-0"
                  >
                    Manage
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </CardHeader>
              <CardContent className="flex-1 space-y-3 border-t border-border pt-3.5">
                <div className="grid grid-cols-2 gap-3 pb-2 border-b border-border">
                  <div>
                    <div className="text-[11px] text-muted-foreground">Active Target Budget</div>
                    <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
                      {formatPeso(goalsSummary.activeBudget, fakeMode)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Saved Toward Goals</div>
                    <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
                      {formatPeso(goalsSummary.activeSaved, fakeMode)}
                      {goalsSummary.activeBudget > 0 && (
                        <span className="ml-1.5 text-xs text-muted-foreground">
                          ({goalsSummary.progressPct.toFixed(0)}%)
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {goalsSummary.active.length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted-foreground">
                    No active major goals or milestones logged yet.
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {goalsSummary.active.slice(0, 6).map((g, idx) => {
                      const target = Math.max(0, Number(g.budget) || 0);
                      const saved = Math.max(0, Number(g.saved) || 0);
                      const pct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
                      return (
                        <div
                          key={g.id || idx}
                          className="py-2.5 first:pt-0 last:pb-0 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-foreground truncate">
                                {g.name || 'Major Goal'}
                              </div>
                              <div className="text-xs text-muted-foreground truncate">
                                {g.targetDate ? `Target ${g.targetDate}` : g.category || 'Milestone'}
                                {saved > 0 ? ` · Saved ${formatPeso(saved, fakeMode)}` : ''}
                              </div>
                            </div>
                            <span className="font-mono text-sm font-semibold tabular-nums text-foreground shrink-0">
                              {formatPeso(target, fakeMode)}
                            </span>
                          </div>
                          {saved > 0 && target > 0 && (
                            <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-500 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
