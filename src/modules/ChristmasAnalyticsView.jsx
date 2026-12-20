import { useMemo, useState } from 'react';
import {
  Gift,
  CalendarRange,
  Search,
  SlidersHorizontal,
  CreditCard,
} from 'lucide-react';
import {
  KpiCard,
  BarChartCard,
  DonutChartCard,
  BarList,
  CategoryBar,
} from '@/components/tremor/AnalyticsKit';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  EmptyState,
} from '@/components/ui/primitives';
import ChristmasBudgetConfigModal from '@/components/budget/ChristmasBudgetConfigModal';
import ChristmasLimitTrackerCard from '@/components/budget/ChristmasLimitTrackerCard';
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
  CHRISTMAS_CATEGORIES,
  CHRISTMAS_FUNDING_SOURCES,
  calcChristmasYearAnalytics,
  cn,
  formatPeso,
  formatStatementCutoffLabel,
  getChristmasCategoryDisplayLabel,
  getChristmasCategoryMeta,
  getChristmasFundingMeta,
  getChristmasItemFundingBreakdown,
  isChristmasSeasonEnabled,
} from '@/lib/utils';

export default function ChristmasAnalyticsView({
  budgetData = {},
  setBudgetData,
  debts = [],
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  setTab,
}) {
  const nowYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(nowYear);
  const [catFilter, setCatFilter] = useState('all');
  const [fundingFilter, setFundingFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [configOpen, setConfigOpen] = useState(false);

  const seasonEnabled = isChristmasSeasonEnabled(budgetData);
  const canEditConfig = Boolean(!readOnly && canWrite && typeof setBudgetData === 'function');

  const debtsById = useMemo(() => {
    const map = {};
    (debts || []).forEach((d) => {
      if (d?.id) map[d.id] = d;
    });
    return map;
  }, [debts]);

  const analytics = useMemo(
    () => calcChristmasYearAnalytics(budgetData, selectedYear),
    [budgetData, selectedYear]
  );

  const cur = analytics.current;

  const categorySpentByKey = useMemo(() => {
    const map = {};
    cur.byCategory.forEach((c) => {
      map[c.key] = c.actual;
    });
    return map;
  }, [cur.byCategory]);

  const categoryPlannedByKey = useMemo(() => {
    const map = {};
    cur.byCategory.forEach((c) => {
      map[c.key] = c.planned;
    });
    return map;
  }, [cur.byCategory]);

  const categoryDonutData = useMemo(
    () =>
      cur.byCategory
        .filter((c) => c.actual > 0)
        .map((c) => ({
          name: c.shortLabel,
          value: c.actual,
          color: c.color,
        })),
    [cur.byCategory]
  );

  const categoryBarData = useMemo(
    () =>
      cur.byCategory.map((c) => ({
        label: c.shortLabel,
        budget: c.budget,
        actual: c.actual,
      })),
    [cur.byCategory]
  );

  const recipientBarItems = useMemo(
    () =>
      cur.byRecipient.slice(0, 8).map((r) => ({
        name: r.recipient,
        value: r.actual > 0 ? r.actual : r.budget,
        meta: `${r.paidCount}/${r.count} paid`,
      })),
    [cur.byRecipient]
  );

  const formatLedgerFunding = (item) => {
    const fb = item.breakdown || getChristmasItemFundingBreakdown(item);
    if (fb.fundingSource === 'credit_card') {
      const card = fb.cardName || debtsById[fb.cardId]?.name || 'Credit Card';
      const stmtSuffix = fb.cardBillingMonthKey
        ? ` · ${formatStatementCutoffLabel(fb.cardBillingMonthKey, fb.cardBillingPeriod)}${fb.cardBillingCycle === 'future' ? ' (Future)' : ''}`
        : fb.isCardSynced
          ? ' · Synced'
          : '';
      return `${card}${stmtSuffix}`;
    }
    if (fb.fundingSource === 'account') {
      const acc = fb.accountName || 'Bank Account';
      return fb.isSynced ? `${acc} · Synced` : acc;
    }
    if (fb.fundingSource === 'mixed') {
      const tags = [];
      if (fb.thirteenthAmount > 0) tags.push('13th');
      if (fb.otherIncomeAmount > 0) tags.push('Other');
      if (fb.cardAmount > 0) {
        const cLabel = fb.cardName || debtsById[fb.cardId]?.name || 'Card';
        const stmtPart = fb.cardBillingMonthKey
          ? ` ${formatStatementCutoffLabel(fb.cardBillingMonthKey, fb.cardBillingPeriod)}`
          : '';
        tags.push(`${cLabel}${stmtPart}`);
      }
      if (fb.accountAmount > 0) tags.push(fb.accountName || 'Account');
      if (fb.salaryAmount > 0) tags.push('Salary');
      return tags.length > 0 ? `Split (${tags.join(' + ')})` : 'Mixed Split';
    }
    return getChristmasFundingMeta(fb.fundingSource).label;
  };

  const filteredLedger = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cur.allItems.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (fundingFilter !== 'all' && item.fundingSource !== fundingFilter) return false;
      if (q) {
        const cardName = item.breakdown?.cardName || debtsById[item.breakdown?.cardId]?.name || '';
        const hay = `${item.name} ${item.recipient} ${item.note || ''} ${item.customCategoryLabel || ''} ${item.monthLabel} ${cardName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cur.allItems, catFilter, fundingFilter, searchQuery, debtsById]);

  const ledgerColumns = useMemo(
    () => [
      {
        key: 'month',
        label: 'Month',
        type: 'date',
        dateGranularity: 'month',
        getValue: (item) => item.monthKey,
        getSortValue: (item) => item.monthKey,
      },
      {
        key: 'name',
        label: 'Expense',
        type: 'text',
        getValue: (item) => item.name || '',
        getFilterValue: (item) => `${item.name || ''} ${item.note || ''}`,
      },
      {
        key: 'recipient',
        label: 'Recipient',
        type: 'text',
        getValue: (item) => item.recipient || '',
      },
      {
        key: 'category',
        label: 'Category',
        type: 'select',
        getValue: (item) => getChristmasCategoryMeta(item.category).shortLabel,
      },
      {
        key: 'fundingSource',
        label: 'Funding Source',
        type: 'select',
        getValue: (item) => getChristmasFundingMeta(item.fundingSource).label,
      },
      {
        key: 'budget',
        label: 'Budget',
        type: 'number',
        align: 'right',
        getValue: (item) => Number(item.budget) || 0,
      },
      {
        key: 'amount',
        label: 'Actual',
        type: 'number',
        align: 'right',
        getValue: (item) => Number(item.amount) || 0,
      },
      {
        key: 'status',
        label: 'Status',
        type: 'boolean',
        align: 'right',
        getValue: (item) => Boolean(item.done),
        getFilterLabel: (item) => (item.done ? 'Paid' : 'Pending'),
      },
    ],
    []
  );

  const ledgerOrderKey = `christmas-analytics-ledger-${selectedYear}`;
  const ledgerTable = useInteractiveTable({
    tableId: ledgerOrderKey,
    rows: filteredLedger,
    getRowId: (item) => `${item.monthKey}-${item.id}`,
    columns: ledgerColumns,
    manualOrderIds: budgetData?.tableOrders?.[ledgerOrderKey] || [],
    canReorder: canEditConfig,
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, ledgerOrderKey, nextIds),
  });

  const maxCardAmount = useMemo(
    () => cur.byCard.reduce((mx, c) => Math.max(mx, c.amount), 0),
    [cur.byCard]
  );

  return (
    <div className="space-y-6">
      {/* ─── HEADER ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
            Christmas Analytics
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Dedicated holiday analytics across Whole Season Limits, Credit Cards, 13th Month, Other Income, and Bank Accounts
            {!seasonEnabled && (
              <>
                <span aria-hidden="true"> · </span>
                <span>Seasonal tab currently hidden in Monthly Budget (all totals preserved)</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <NativeSelect
            value={String(selectedYear)}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            aria-label="Select holiday year"
            className="h-9 w-auto min-w-[100px] font-mono text-xs"
          >
            {analytics.availableYears.map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </NativeSelect>

          {canEditConfig && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfigOpen(true)}
              className="whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Budget Config
            </Button>
          )}

          {setTab && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setTab('budget')}
              className="whitespace-nowrap"
            >
              <CalendarRange className="h-3.5 w-3.5" />
              Manage in Monthly Budget
            </Button>
          )}
        </div>
      </div>

      {/* ─── EXECUTIVE KPI STRIP ─────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label={`Christmas Planned (${selectedYear})`}
          value={formatPeso(cur.totalPlanned, fakeMode)}
          subtext={
            cur.limitStatus.limit > 0
              ? `${cur.limitStatus.statusLabel} · ${cur.limitStatus.usedPct.toFixed(0)}% of ${formatPeso(cur.limitStatus.limit, fakeMode)} · Paid ${formatPeso(cur.totalActual, fakeMode)}`
              : cur.totalBudget > 0
                ? `Actual ${formatPeso(cur.totalActual, fakeMode)} · Budgeted ${formatPeso(cur.totalBudget, fakeMode)}`
                : `${cur.itemCount} ${cur.itemCount === 1 ? 'item' : 'items'} logged`
          }
          tone={
            cur.limitStatus.status === 'over_limit'
              ? 'negative'
              : cur.limitStatus.status === 'near_limit'
                ? 'warning'
                : 'info'
          }
        />

        <KpiCard
          label="13th Month Pool Remaining"
          value={formatPeso(cur.thirteenthRemaining, fakeMode)}
          subtext={
            cur.pools.thirteenthPool > 0
              ? `${cur.thirteenthUsagePct.toFixed(0)}% used of ${formatPeso(cur.pools.thirteenthPool, fakeMode)}`
              : cur.thirteenthSpent > 0
                ? `${formatPeso(cur.thirteenthSpent, fakeMode)} charged to 13th Month`
                : 'No 13th Month logged for this year'
          }
          tone={cur.thirteenthRemaining >= 0 ? 'positive' : 'negative'}
        />

        <KpiCard
          label="Charged to Credit Cards"
          value={formatPeso(cur.cardSpent, fakeMode)}
          subtext={
            cur.byCard.length > 0
              ? `${cur.byCard.length} ${cur.byCard.length === 1 ? 'card' : 'cards'} · Synced ${formatPeso(cur.syncedCardSpent, fakeMode)}`
              : 'No credit card charges logged'
          }
          tone="neutral"
        />

        <KpiCard
          label="Holiday Paid Progress"
          value={formatPeso(cur.paidActual, fakeMode)}
          subtext={`${cur.paidCount} of ${cur.itemCount} settled (${cur.paidPct.toFixed(0)}%) · Unpaid ${formatPeso(cur.unpaidPlanned, fakeMode)}`}
          tone="positive"
          progress={cur.paidPct}
        />
      </div>

      {/* ─── WHOLE SEASON BUDGET LIMIT & CATEGORY CAPS ───────────────────── */}
      <ChristmasLimitTrackerCard
        year={selectedYear}
        config={cur.config}
        limitStatus={cur.limitStatus}
        actualLimitStatus={cur.actualLimitStatus}
        totalBudget={cur.totalBudget}
        totalActual={cur.totalActual}
        totalPlanned={cur.totalPlanned}
        unpaidPlanned={cur.unpaidPlanned}
        byCategory={cur.byCategory}
        fakeMode={fakeMode}
        canEdit={canEditConfig}
        onOpenConfig={() => setConfigOpen(true)}
      />

      {/* ─── FUNDING SOURCE ALLOCATION BAR & SUMMARY (5 SOURCES) ─────────── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Funding Source Breakdown ({selectedYear})</CardTitle>
          <CardDescription>
            Exact split between 13th Month pay, Other Income, Credit Cards, Bank Accounts, and Regular Salary splits
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <CategoryBar segments={cur.byFunding} masked={fakeMode} />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
            {cur.byFunding.map((f) => (
              <div
                key={f.key}
                className="rounded-lg border border-border bg-secondary/20 px-3 py-2.5"
              >
                <div className="text-[11px] text-muted-foreground">{f.label}</div>
                <div className="mt-0.5 font-mono text-sm sm:text-base font-semibold tabular-nums text-foreground">
                  {formatPeso(f.value, fakeMode)}
                </div>
                <div className="mt-0.5 text-[11px] font-mono tabular-nums text-muted-foreground">
                  {f.sharePct.toFixed(1)}% of holiday spend
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ─── CATEGORY CHARTS ROW ─────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <DonutChartCard
          title="Spending by Holiday Category"
          description={`Distribution across Gifts, Food, Aguinaldo, Travel, Decor, and Other in ${selectedYear}`}
          data={categoryDonutData}
          masked={fakeMode}
          centerLabel="Actual"
          emptyMessage={`No Christmas spending recorded in ${selectedYear} yet.`}
        />

        <BarChartCard
          title="Budget vs. Actual by Category"
          description="Spot categories running under or over holiday target"
          data={cur.itemCount > 0 ? categoryBarData : []}
          index="label"
          masked={fakeMode}
          categories={[
            { key: 'budget', label: 'Budget', color: 'var(--chart-2)' },
            { key: 'actual', label: 'Actual', color: 'var(--chart-1)' },
          ]}
          emptyMessage={`Log Christmas expenses in Monthly Budget to compare categories for ${selectedYear}.`}
        />
      </div>

      {/* ─── CREDIT CARD CHARGES & TOP RECIPIENTS ROW ────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <Card className="flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-primary shrink-0" />
              <span>Credit Card Christmas Charges ({selectedYear})</span>
            </CardTitle>
            <CardDescription>
              Holiday charges broken down by specific credit card before statement bills arrive
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1">
            {cur.byCard.length === 0 ? (
              <div className="flex h-full min-h-[140px] items-center justify-center rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                No Christmas items charged to a credit card in {selectedYear} yet. Choose Credit Card or Mixed Split when adding an expense to track per-card charges here.
              </div>
            ) : (
              <div className="space-y-3">
                {cur.byCard.map((c) => {
                  const liveCard = c.cardId ? debtsById[c.cardId] : null;
                  const pctBar = maxCardAmount > 0 ? (c.amount / maxCardAmount) * 100 : 0;
                  return (
                    <div
                      key={c.cardId || c.cardName}
                      className="space-y-1.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-sm font-medium text-foreground truncate">
                            {liveCard?.name || c.cardName}
                          </span>
                          <span className="ml-2 text-[11px] font-mono tabular-nums text-muted-foreground">
                            {c.shareOfCardPct.toFixed(0)}% of card spend
                          </span>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-foreground shrink-0">
                          {formatPeso(c.amount, fakeMode)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${Math.max(4, Math.min(100, pctBar))}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted-foreground font-mono tabular-nums">
                        <span>
                          {c.count} {c.count === 1 ? 'charge' : 'charges'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {c.syncedAmount > 0
                            ? `Synced ${formatPeso(c.syncedAmount, fakeMode)}`
                            : 'Budget-tracked only'}
                        </span>
                        {liveCard && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Card bal {formatPeso(liveCard.balance, fakeMode)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle>Top Recipients ({selectedYear})</CardTitle>
            <CardDescription>
              Ranked by total gift and aguinaldo allocation across the holiday season
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1">
            <BarList
              items={recipientBarItems}
              masked={fakeMode}
              emptyMessage="Add optional Recipient names on Christmas items to track gift totals per person or group."
            />
          </CardContent>
        </Card>
      </div>

      {/* ─── SEASONAL PACE / YOY COMPARISON ──────────────────────────────── */}
      <BarChartCard
        title={
          analytics.yearComparison.length > 1
            ? 'Year-over-Year Holiday Spend'
            : `Monthly Holiday Pace (${selectedYear})`
        }
        description={
          analytics.yearComparison.length > 1
            ? 'Annual Christmas spend compared against available 13th Month pool'
            : 'Seasonal spending progression across holiday months'
        }
        data={
          analytics.yearComparison.length > 1
            ? analytics.yearComparison
            : cur.monthlyBreakdown
        }
        index="label"
        masked={fakeMode}
        categories={
          analytics.yearComparison.length > 1
            ? [
                { key: 'thirteenthPool', label: '13th Month Pool', color: 'var(--chart-2)' },
                { key: 'actual', label: 'Christmas Actual', color: 'var(--chart-1)' },
              ]
            : [
                { key: 'budget', label: 'Budget', color: 'var(--chart-2)' },
                { key: 'actual', label: 'Actual', color: 'var(--chart-1)' },
              ]
        }
        emptyMessage="No holiday months recorded yet."
      />

      {/* ─── FULL-YEAR AUDIT LEDGER ──────────────────────────────────────── */}
      <Card>
        <CardHeader className="pb-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between space-y-0">
          <div>
            <CardTitle>Christmas Audit Ledger ({selectedYear})</CardTitle>
            <CardDescription>
              Complete record of all seasonal items across {selectedYear} — remains accessible even when Monthly Budget seasonal mode is off
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item, recipient, card..."
                className="h-9 sm:h-8 pl-8 text-xs"
                aria-label="Search Christmas items"
              />
            </div>
            <NativeSelect
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              aria-label="Filter ledger by category"
              className="h-9 sm:h-8 text-xs w-auto min-w-[125px]"
            >
              <option value="all">All Categories</option>
              {CHRISTMAS_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.shortLabel}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              value={fundingFilter}
              onChange={(e) => setFundingFilter(e.target.value)}
              aria-label="Filter ledger by funding source"
              className="h-9 sm:h-8 text-xs w-auto min-w-[125px]"
            >
              <option value="all">All Sources</option>
              {CHRISTMAS_FUNDING_SOURCES.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </CardHeader>

        <CardContent className="p-0 border-t border-border">
          {filteredLedger.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Gift}
                title={cur.itemCount === 0 ? `No Christmas expenses in ${selectedYear}` : 'No matching ledger entries'}
                description={
                  cur.itemCount === 0
                    ? 'Enable the seasonal Christmas toggle inside Monthly Budget to log gifts, food, aguinaldo, and travel.'
                    : 'Try clearing your search or category filters.'
                }
                action={
                  cur.itemCount === 0 && setTab ? (
                    <Button type="button" onClick={() => setTab('budget')}>
                      Open Monthly Budget
                    </Button>
                  ) : null
                }
              />
            </div>
          ) : (
            <>
              <TableActiveControlsBar table={ledgerTable} />
              {ledgerTable.displayRows.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Gift}
                    title="No ledger entries match your column filters"
                    description="Clear or adjust active column filters to view all items."
                    action={
                      <Button type="button" variant="outline" onClick={ledgerTable.clearAllFilters}>
                        Clear Column Filters
                      </Button>
                    }
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {canEditConfig && <TableDragHead />}
                        {ledgerColumns.map((col) => (
                          <SortableFilterableHead key={col.key} col={col} table={ledgerTable} />
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ledgerTable.displayRows.map((item, visibleIdx) => {
                        const cat = getChristmasCategoryMeta(item.category);
                        const dragInfo = ledgerTable.getRowDragProps(item, visibleIdx);
                        return (
                          <TableRow
                            key={`${item.monthKey}-${item.id}`}
                            {...dragInfo.rowProps}
                            className={getDragRowClassName(dragInfo)}
                          >
                            {canEditConfig && <TableDragCell handleProps={dragInfo.handleProps} />}
                        <TableCell className="text-xs font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                          {item.monthLabel}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">{item.name}</div>
                          {item.note && (
                            <div className="text-[11px] text-muted-foreground truncate max-w-[240px]">
                              {item.note}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {item.recipient || '—'}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {getChristmasCategoryDisplayLabel(item)}
                        </TableCell>
                        <TableCell className="text-xs text-foreground whitespace-nowrap">
                          {formatLedgerFunding(item)}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums text-muted-foreground">
                          {formatPeso(item.budget, fakeMode)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold tabular-nums text-foreground">
                          {formatPeso(item.amount, fakeMode)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-medium whitespace-nowrap">
                          <span
                            className={cn(
                              item.done
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            )}
                          >
                            {item.done ? 'Paid' : 'Pending'}
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* ─── WHOLE SEASON BUDGET CONFIG MODAL ────────────────────────────── */}
      {canEditConfig && (
        <ChristmasBudgetConfigModal
          open={configOpen}
          onOpenChange={setConfigOpen}
          year={selectedYear}
          budgetData={budgetData}
          setBudgetData={setBudgetData}
          yearSpent={cur.totalActual}
          yearPlanned={cur.totalPlanned}
          categorySpentByKey={categorySpentByKey}
          categoryPlannedByKey={categoryPlannedByKey}
          fakeMode={fakeMode}
          readOnly={readOnly}
          canWrite={canWrite}
        />
      )}
    </div>
  );
}
