import { useMemo, useState } from 'react';
import { Gift, CalendarRange, Search } from 'lucide-react';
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
import {
  CHRISTMAS_CATEGORIES,
  CHRISTMAS_FUNDING_SOURCES,
  calcChristmasYearAnalytics,
  cn,
  formatPeso,
  getChristmasCategoryMeta,
  getChristmasFundingMeta,
  isChristmasSeasonEnabled,
} from '@/lib/utils';

export default function ChristmasAnalyticsView({
  budgetData = {},
  fakeMode = false,
  setTab,
}) {
  const nowYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(nowYear);
  const [catFilter, setCatFilter] = useState('all');
  const [fundingFilter, setFundingFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const seasonEnabled = isChristmasSeasonEnabled(budgetData);

  const analytics = useMemo(
    () => calcChristmasYearAnalytics(budgetData, selectedYear),
    [budgetData, selectedYear]
  );

  const cur = analytics.current;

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

  const filteredLedger = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cur.allItems.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (fundingFilter !== 'all' && item.fundingSource !== fundingFilter) return false;
      if (q) {
        const hay = `${item.name} ${item.recipient} ${item.note || ''} ${item.monthLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cur.allItems, catFilter, fundingFilter, searchQuery]);

  const primaryFundingLabel = useMemo(() => {
    const top = [...cur.byFunding].sort((a, b) => b.value - a.value)[0];
    if (!top || top.value <= 0) return 'No spend recorded yet';
    return `${top.label} leads (${top.sharePct.toFixed(0)}%)`;
  }, [cur.byFunding]);

  return (
    <div className="space-y-6">
      {/* ─── HEADER ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
            Christmas Analytics
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Dedicated holiday spending analytics across 13th Month, Other Income, Mixed Split, and Bank Accounts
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
          label={`Christmas Spend (${selectedYear})`}
          value={formatPeso(cur.totalActual, fakeMode)}
          subtext={
            cur.totalBudget > 0
              ? `Budget ${formatPeso(cur.totalBudget, fakeMode)} · ${
                  cur.variance >= 0
                    ? `${formatPeso(cur.variance, fakeMode)} under`
                    : `${formatPeso(Math.abs(cur.variance), fakeMode)} over`
                }`
              : `${cur.itemCount} ${cur.itemCount === 1 ? 'item' : 'items'} logged`
          }
          tone={cur.variance >= 0 ? 'info' : 'negative'}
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
          label="Holiday Paid Progress"
          value={formatPeso(cur.paidActual, fakeMode)}
          subtext={`${cur.paidCount} of ${cur.itemCount} items settled (${cur.paidPct.toFixed(0)}%)`}
          tone="positive"
          progress={cur.paidPct}
        />

        <KpiCard
          label="Other & Account Funding"
          value={formatPeso(cur.otherIncomeSpent + cur.accountSpent + cur.salarySplitSpent, fakeMode)}
          subtext={primaryFundingLabel}
          tone="neutral"
        />
      </div>

      {/* ─── FUNDING SOURCE ALLOCATION BAR & SUMMARY ─────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Funding Source Breakdown ({selectedYear})</CardTitle>
          <CardDescription>
            Exact split between 13th Month pay, Other Income, Regular Salary splits, and Bank Accounts
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <CategoryBar segments={cur.byFunding} masked={fakeMode} />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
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
          description={`Distribution across Gifts, Food, Aguinaldo, Travel, and Decor in ${selectedYear}`}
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

      {/* ─── RECIPIENTS & HOLIDAY PACE ROW ───────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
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
      </div>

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
                placeholder="Search item or recipient..."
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
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Month</TableHead>
                    <TableHead>Expense</TableHead>
                    <TableHead>Recipient</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Funding Source</TableHead>
                    <TableHead className="text-right">Budget</TableHead>
                    <TableHead className="text-right">Actual</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLedger.map((item) => {
                    const cat = getChristmasCategoryMeta(item.category);
                    const fund = getChristmasFundingMeta(item.fundingSource);
                    return (
                      <TableRow key={`${item.monthKey}-${item.id}`}>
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
                          {cat.shortLabel}
                        </TableCell>
                        <TableCell className="text-xs text-foreground whitespace-nowrap">
                          {fund.label}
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
        </CardContent>
      </Card>
    </div>
  );
}
