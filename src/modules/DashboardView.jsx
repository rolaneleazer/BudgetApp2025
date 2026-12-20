import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Wallet,
  CalendarRange,
  ArrowLeftRight,
  BarChart3,
  CreditCard,
  Handshake,
  Target,
} from 'lucide-react';
import {
  KpiCard,
  AreaChartCard,
  BarChartCard,
  DonutChartCard,
  BarList,
  CategoryBar,
} from '@/components/tremor/AnalyticsKit';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ChristmasLimitTrackerCard from '@/components/budget/ChristmasLimitTrackerCard';
import {
  calcChristmasYearAnalytics,
  calcCreditPortfolioSummary,
  calcMonth,
  classifyExpense,
  displayKey,
  formatPeso,
  getMonthKeys,
  getOtConfig,
  makeKey,
  parseKey,
  shortKey,
} from '@/lib/utils';

const ACCOUNT_TYPE_COLORS = {
  Investment: 'var(--chart-3)',
  Savings: 'var(--chart-1)',
  Checking: 'var(--chart-2)',
  Digital: 'var(--chart-4)',
};

const EXPENSE_CAT_COLORS = {
  Fixed: 'var(--chart-2)',
  Debt: 'var(--chart-5)',
  Investment: 'var(--chart-3)',
  Variable: 'var(--chart-4)',
  Christmas: 'var(--chart-1)',
};

export default function DashboardView({
  budgetData = {},
  accounts = [],
  majorExpenses = [],
  credits = [],
  debts = [],
  balanceHistory = [],
  fakeMode = false,
  setTab,
}) {
  const [range, setRange] = useState('6m');
  const [maskedCards, setMaskedCards] = useState({});

  const toggleCardMask = (key) => {
    setMaskedCards((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isMasked = (key) => Boolean(fakeMode || maskedCards[key]);

  const now = new Date();
  const currentMonthKey = makeKey(now.getFullYear(), now.getMonth());
  const allMonthKeys = useMemo(() => getMonthKeys(budgetData), [budgetData]);
  const activeMonthKey = budgetData[currentMonthKey]
    ? currentMonthKey
    : allMonthKeys[allMonthKeys.length - 1] || currentMonthKey;

  const totalAssets = useMemo(
    () => accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0),
    [accounts]
  );

  const creditPortfolio = useMemo(
    () =>
      calcCreditPortfolioSummary(
        debts,
        budgetData?.ccHistory || [],
        budgetData?.installmentPlans || []
      ),
    [debts, budgetData?.ccHistory, budgetData?.installmentPlans]
  );

  const totalDebt = creditPortfolio.totalCurrentBalance;
  const creditUtilization = creditPortfolio.utilizationPct;
  const netWorth = totalAssets - totalDebt;

  const otConfig = useMemo(() => getOtConfig(budgetData), [budgetData]);

  const currentMonthStats = useMemo(
    () => calcMonth(budgetData[activeMonthKey] || {}, otConfig),
    [budgetData, activeMonthKey, otConfig]
  );

  const christmasYear = parseKey(activeMonthKey)?.year || now.getFullYear();
  const christmasSummary = useMemo(
    () => calcChristmasYearAnalytics(budgetData, christmasYear).current,
    [budgetData, christmasYear]
  );
  const showChristmasLimitCard =
    christmasSummary.itemCount > 0 ||
    christmasSummary.config.effectiveWholeBudgetLimit > 0;

  const cashFlowSeries = useMemo(() => {
    const count = range === '3m' ? 3 : range === '6m' ? 6 : range === '12m' ? 12 : allMonthKeys.length;
    const sliced = allMonthKeys.slice(-Math.max(1, count));
    return sliced.map((k) => {
      const m = calcMonth(budgetData[k] || {}, otConfig);
      return {
        label: shortKey(k),
        income: Math.round(m.income),
        planned: Math.round(m.plannedExpenses),
        expenses: Math.round(m.expenses),
        savings: Math.round(m.savings),
      };
    });
  }, [allMonthKeys, budgetData, range, otConfig]);

  const netWorthSeries = useMemo(() => {
    const pts = (balanceHistory || []).map((snap) => {
      const assets = Object.values(snap.balances || {}).reduce((s, v) => s + (Number(v) || 0), 0);
      return {
        label: (snap.date || '').slice(5),
        netWorth: Math.round(assets - totalDebt),
        assets: Math.round(assets),
      };
    });
    if (pts.length === 0 && totalAssets > 0) {
      pts.push({ label: 'Today', netWorth: Math.round(netWorth), assets: Math.round(totalAssets) });
    }
    return pts;
  }, [balanceHistory, totalDebt, totalAssets, netWorth]);

  const expenseBreakdown = useMemo(() => {
    const md = budgetData[activeMonthKey];
    if (!md) return [];
    const totals = { Fixed: 0, Debt: 0, Investment: 0, Variable: 0, Christmas: 0 };
    ['5th', '20th'].forEach((p) => {
      (md[p]?.expenses || []).forEach((e) => {
        const cat = classifyExpense(e.name);
        totals[cat] = (totals[cat] || 0) + (Number(e.amount) || 0);
      });
    });
    if (currentMonthStats.christmasExpensesIncluded > 0) {
      totals.Christmas = currentMonthStats.christmasExpensesIncluded;
    }
    return Object.entries(totals)
      .map(([name, value]) => ({ name, value, color: EXPENSE_CAT_COLORS[name] }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [budgetData, activeMonthKey, currentMonthStats.christmasExpensesIncluded]);

  const accountAllocation = useMemo(() => {
    const sums = {};
    accounts.forEach((a) => {
      const t = a.type || 'Savings';
      sums[t] = (sums[t] || 0) + (Number(a.balance) || 0);
    });
    return Object.entries(sums)
      .map(([label, value]) => ({
        label,
        value,
        color: ACCOUNT_TYPE_COLORS[label] || 'var(--chart-2)',
      }))
      .sort((a, b) => b.value - a.value);
  }, [accounts]);

  const topAccountsList = useMemo(() => {
    return [...accounts]
      .sort((a, b) => (Number(b.balance) || 0) - (Number(a.balance) || 0))
      .slice(0, 6)
      .map((a) => ({
        name: a.name,
        value: Number(a.balance) || 0,
        meta: a.type,
        color: ACCOUNT_TYPE_COLORS[a.type] || 'var(--chart-2)',
      }));
  }, [accounts]);

  const recentTransactions = useMemo(() => {
    const manual = (budgetData.debitHistory || []).map((d) => ({
      ...d,
      sourceLabel: d.isCredit ? 'Credit' : 'Debit',
    }));
    const cc = (budgetData.ccHistory || []).map((d) => ({ ...d, sourceLabel: 'Card' }));
    const inst = (budgetData.installmentHistory || []).map((d) => ({ ...d, sourceLabel: 'Installment' }));
    return [...manual, ...cc, ...inst]
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .slice(0, 6);
  }, [budgetData]);

  const outstandingCredits = useMemo(
    () => credits.filter((c) => !c.done).reduce((s, c) => s + (Number(c.amount) || 0), 0),
    [credits]
  );

  const activeGoals = useMemo(() => majorExpenses.filter((g) => !g.done), [majorExpenses]);
  const activeGoalsBudget = useMemo(
    () => activeGoals.reduce((s, g) => s + (Number(g.budget) || 0), 0),
    [activeGoals]
  );

  return (
    <div className="space-y-5">
      {/* ─── TOP CONTEXT & QUICK ACTIONS BAR ─────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
            Financial Overview
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            {displayKey(activeMonthKey)} · {accounts.length} accounts · {debts.length} active liabilities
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

          <Button size="sm" onClick={() => setTab('transactions')} className="gap-1.5">
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Log Activity</span>
          </Button>
        </div>
      </div>

      {/* ─── 4-COLUMN DESKTOP / 2-COLUMN MOBILE TREMOR KPI STRIP ─────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label="Net Worth"
          value={formatPeso(netWorth, isMasked('netWorth'))}
          subtext={`Assets ${formatPeso(totalAssets, isMasked('netWorth'))}`}
          tone="positive"
          masked={isMasked('netWorth')}
          onToggleMask={() => toggleCardMask('netWorth')}
          onClick={() => setTab('accounts')}
        />
        <KpiCard
          label="Monthly Income"
          value={formatPeso(currentMonthStats.income, isMasked('income'))}
          subtext={
            currentMonthStats.otIncome > 0
              ? `Includes ${formatPeso(currentMonthStats.otIncome, isMasked('income'))} net OT`
              : displayKey(activeMonthKey)
          }
          tone="info"
          masked={isMasked('income')}
          onToggleMask={() => toggleCardMask('income')}
          onClick={() => setTab('budget')}
        />
        <KpiCard
          label="Monthly Surplus"
          value={formatPeso(currentMonthStats.savings, isMasked('savings'))}
          subtext={
            currentMonthStats.unpaidPlannedExpenses > 0
              ? `Planned ${formatPeso(currentMonthStats.plannedSavings, isMasked('savings'))} · ${formatPeso(currentMonthStats.unpaidPlannedExpenses, isMasked('savings'))} unpaid`
              : `${currentMonthStats.savingsRate.toFixed(1)}% savings rate`
          }
          tone={
            currentMonthStats.savings < 0
              ? 'negative'
              : currentMonthStats.plannedSavings < 0
                ? 'warning'
                : 'positive'
          }
          masked={isMasked('savings')}
          onToggleMask={() => toggleCardMask('savings')}
          progress={Math.max(0, Math.min(100, currentMonthStats.savingsRate))}
          onClick={() => setTab('budget')}
        />
        <KpiCard
          label="Current Statement Debt"
          value={formatPeso(totalDebt, isMasked('debt'))}
          subtext={
            creditPortfolio.totalFutureUnbilled > 0
              ? `+${formatPeso(creditPortfolio.totalFutureUnbilled, isMasked('debt'))} future${creditPortfolio.nextFutureLabel ? ` (${creditPortfolio.nextFutureLabel})` : ''} · ${creditUtilization.toFixed(1)}% used`
              : `${creditUtilization.toFixed(1)}% utilization · ${formatPeso(creditPortfolio.totalAvailableCredit, isMasked('debt'))} avail`
          }
          tone={creditUtilization > 50 ? 'negative' : creditUtilization > 30 ? 'warning' : 'neutral'}
          masked={isMasked('debt')}
          onToggleMask={() => toggleCardMask('debt')}
          progress={creditUtilization}
          progressClassName={
            creditUtilization > 50
              ? 'bg-rose-500'
              : creditUtilization > 30
                ? 'bg-amber-500'
                : 'bg-blue-500'
          }
          onClick={() => setTab('debts')}
        />
      </div>

      {/* ─── CHRISTMAS SEASON BUDGET LIMIT TRACKER (WHEN ACTIVE) ─────────── */}
      {showChristmasLimitCard && (
        <ChristmasLimitTrackerCard
          year={christmasYear}
          config={christmasSummary.config}
          limitStatus={christmasSummary.limitStatus}
          actualLimitStatus={christmasSummary.actualLimitStatus}
          totalBudget={christmasSummary.totalBudget}
          totalActual={christmasSummary.totalActual}
          totalPlanned={christmasSummary.totalPlanned}
          unpaidPlanned={christmasSummary.unpaidPlanned}
          byCategory={christmasSummary.byCategory}
          fakeMode={fakeMode}
          onOpenAnalytics={setTab ? () => setTab('christmas-analytics') : undefined}
        />
      )}

      {/* ─── PRIMARY CHARTS ROW: NET WORTH + CASH FLOW ───────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6">
          <AreaChartCard
            title="Net Worth Trajectory"
            description="Portfolio assets minus outstanding credit balances"
            data={netWorthSeries}
            index="label"
            masked={fakeMode}
            categories={[
              { key: 'netWorth', label: 'Net Worth', color: 'var(--chart-1)' },
              { key: 'assets', label: 'Total Assets', color: 'var(--chart-2)' },
            ]}
            headerAction={
              <Button variant="ghost" size="sm" onClick={() => setTab('reports')}>
                Reports
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            }
          />
        </div>

        <div className="lg:col-span-6">
          <BarChartCard
            title="Income vs. Planned & Actual"
            description="Semi-monthly combined totals including unpaid planned bills"
            data={cashFlowSeries}
            index="label"
            masked={fakeMode}
            categories={[
              { key: 'income', label: 'Income', color: 'var(--chart-1)' },
              { key: 'planned', label: 'Planned', color: 'var(--chart-4)' },
              { key: 'expenses', label: 'Actual', color: 'var(--chart-5)' },
            ]}
            headerAction={
              <Button variant="ghost" size="sm" onClick={() => setTab('budget')}>
                Planner
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            }
          />
        </div>
      </div>

      {/* ─── SECONDARY ANALYTICS ROW: EXPENSE DONUT + ACCOUNT ALLOCATION ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5">
          <DonutChartCard
            title="Expense Mix"
            description={`${displayKey(activeMonthKey)} categorized spending`}
            data={expenseBreakdown}
            masked={fakeMode}
            centerLabel="Spent"
            emptyMessage="Add expenses in Monthly Budget to see category distribution."
          />
        </div>

        <div className="lg:col-span-7">
          <Card className="h-full">
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
              <div>
                <CardTitle>Accounts & Allocation</CardTitle>
                <CardDescription>Balance distribution across holdings</CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setTab('accounts')}>
                Manage
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <CategoryBar segments={accountAllocation} masked={fakeMode} />
              <BarList
                items={topAccountsList}
                masked={fakeMode}
                emptyMessage="No accounts added yet."
              />
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ─── OPERATIONAL ROW: RECENT ACTIVITY + LIABILITIES & GOALS ──────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest debits, credits, and card entries</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setTab('transactions')}>
              View All
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent>
            {recentTransactions.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                No transactions logged yet. Tap &ldquo;Log Activity&rdquo; to record your first entry.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentTransactions.map((tx, idx) => (
                  <div
                    key={tx.id || idx}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 min-h-[52px]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-foreground truncate">
                        {tx.description || 'Untitled transaction'}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {tx.accountName || 'Account'} · {tx.sourceLabel} · {tx.date || '—'}
                      </div>
                    </div>
                    <div
                      className={
                        tx.isCredit
                          ? 'font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0'
                          : 'font-mono text-sm font-semibold text-foreground tabular-nums shrink-0'
                      }
                    >
                      {tx.isCredit ? '+' : '-'}
                      {formatPeso(tx.amount, fakeMode)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle>Quick Shortcuts & Snapshots</CardTitle>
            <CardDescription>Jump directly to key planning views</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            <button
              type="button"
              onClick={() => setTab('debts')}
              className="flex w-full items-center justify-between gap-3 py-3 first:pt-0 text-left hover:opacity-85 transition-opacity min-h-[56px] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
                  <CreditCard className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground">Debts & Credit Cards</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {debts.length} cards · {creditUtilization.toFixed(0)}% used · Avail {formatPeso(creditPortfolio.totalAvailableCredit, fakeMode)}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono text-sm font-semibold text-foreground tabular-nums">
                  {formatPeso(totalDebt, fakeMode)}
                </div>
                {creditPortfolio.totalFutureUnbilled > 0 && (
                  <div className="font-mono text-[11px] text-amber-600 dark:text-amber-400 tabular-nums">
                    +{formatPeso(creditPortfolio.totalFutureUnbilled, fakeMode)} future
                  </div>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab('credits')}
              className="flex w-full items-center justify-between gap-3 py-3 text-left hover:opacity-85 transition-opacity min-h-[56px] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
                  <Handshake className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground">Credits Owed to You</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {credits.filter((c) => !c.done).length} pending receivables
                  </div>
                </div>
              </div>
              <span className="font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                {formatPeso(outstandingCredits, fakeMode)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('expenses')}
              className="flex w-full items-center justify-between gap-3 py-3 text-left hover:opacity-85 transition-opacity min-h-[56px] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
                  <Target className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground">Major Goals & Milestones</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {activeGoals.length} active milestones
                  </div>
                </div>
              </div>
              <span className="font-mono text-sm font-semibold text-foreground tabular-nums shrink-0">
                {formatPeso(activeGoalsBudget, fakeMode)}
              </span>
            </button>

            <div className="pt-3 grid grid-cols-3 gap-2">
              <Button variant="outline" size="sm" onClick={() => setTab('budget')} className="w-full">
                <CalendarRange className="h-3.5 w-3.5" />
                Budget
              </Button>
              <Button variant="outline" size="sm" onClick={() => setTab('accounts')} className="w-full">
                <Wallet className="h-3.5 w-3.5" />
                Accounts
              </Button>
              <Button variant="outline" size="sm" onClick={() => setTab('reports')} className="w-full">
                <BarChart3 className="h-3.5 w-3.5" />
                Reports
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
