import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Download, Printer } from 'lucide-react';
import {
  KpiCard,
  AreaChartCard,
  BarChartCard,
  DonutChartCard,
} from '@/components/tremor/AnalyticsKit';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/primitives';
import {
  calcMonth,
  classifyExpense,
  cn,
  displayKey,
  formatPeso,
  getMonthKeys,
  getOtConfig,
  shortKey,
} from '@/lib/utils';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { DataPagination, PageSizeSelect } from '@/components/ui/data-pagination';

const CAT_COLORS = {
  Fixed: 'var(--chart-2)',
  Debt: 'var(--chart-5)',
  Investment: 'var(--chart-3)',
  Variable: 'var(--chart-4)',
};

export default function ReportsView({
  budgetData = {},
  accounts = [],
  debts = [],
  fakeMode = false,
}) {
  const [range, setRange] = useState('6m');

  const allKeys = useMemo(() => getMonthKeys(budgetData), [budgetData]);
  const selectedKeys = useMemo(() => {
    const count = range === '3m' ? 3 : range === '6m' ? 6 : range === '12m' ? 12 : allKeys.length;
    return allKeys.slice(-Math.max(1, count));
  }, [allKeys, range]);

  const otConfig = useMemo(() => getOtConfig(budgetData), [budgetData]);

  const rows = useMemo(() => {
    let runningSavings = 0;
    return selectedKeys.map((k) => {
      const m = calcMonth(budgetData[k] || {}, otConfig);
      runningSavings += m.savings;
      return {
        key: k,
        label: shortKey(k),
        fullLabel: displayKey(k),
        income: Math.round(m.income),
        otIncome: Math.round(m.otIncome),
        expenses: Math.round(m.expenses),
        savings: Math.round(m.savings),
        savingsRate: m.savingsRate,
        cumulativeSavings: Math.round(runningSavings),
      };
    });
  }, [selectedKeys, budgetData, otConfig]);

  const reversedRows = useMemo(() => [...rows].reverse(), [rows]);
  const ledgerPagination = usePaginatedList(reversedRows, {
    defaultPageSize: 20,
    resetKey: range,
  });

  const totals = useMemo(() => {
    const income = rows.reduce((s, r) => s + r.income, 0);
    const expenses = rows.reduce((s, r) => s + r.expenses, 0);
    const savings = income - expenses;
    const avgRate = income > 0 ? (savings / income) * 100 : 0;
    const totalAssets = accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const totalDebt = debts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
    return { income, expenses, savings, avgRate, netWorth: totalAssets - totalDebt };
  }, [rows, accounts, debts]);

  const expenseMix = useMemo(() => {
    const map = { Fixed: 0, Debt: 0, Investment: 0, Variable: 0 };
    selectedKeys.forEach((k) => {
      const md = budgetData[k];
      if (!md) return;
      ['5th', '20th'].forEach((p) => {
        (md[p]?.expenses || []).forEach((e) => {
          const cat = classifyExpense(e.name);
          map[cat] = (map[cat] || 0) + (Number(e.amount) || 0);
        });
      });
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value, color: CAT_COLORS[name] }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [selectedKeys, budgetData]);

  const handleExportCsv = () => {
    const header = ['Month', 'Income (PHP)', 'Net OT (PHP)', 'Expenses (PHP)', 'Net Savings (PHP)', 'Savings Rate (%)'];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          `"${r.fullLabel}"`,
          r.income,
          r.otIncome,
          r.expenses,
          r.savings,
          r.savingsRate.toFixed(1),
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `budget-report-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV report downloaded');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
            Financial Reports &amp; Analytics
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            Multi-month cash flow performance, savings trajectory, and category distribution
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

          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()} className="hidden sm:inline-flex">
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard label="Period Income" value={formatPeso(totals.income, fakeMode)} subtext={`${rows.length} months`} tone="info" />
        <KpiCard label="Period Expenses" value={formatPeso(totals.expenses, fakeMode)} subtext="Combined outflows" />
        <KpiCard
          label="Net Savings"
          value={formatPeso(totals.savings, fakeMode)}
          subtext={`${totals.avgRate.toFixed(1)}% average rate`}
          tone={totals.savings >= 0 ? 'positive' : 'negative'}
        />
        <KpiCard
          label="Current Net Worth"
          value={formatPeso(totals.netWorth, fakeMode)}
          subtext="Assets minus liabilities"
          tone="positive"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7">
          <BarChartCard
            title="Monthly Income vs. Expenses"
            description="Side-by-side comparison across the selected timeframe"
            data={rows}
            index="label"
            masked={fakeMode}
            categories={[
              { key: 'income', label: 'Income', color: 'var(--chart-1)' },
              { key: 'expenses', label: 'Expenses', color: 'var(--chart-5)' },
            ]}
          />
        </div>
        <div className="lg:col-span-5">
          <DonutChartCard
            title="Period Expense Breakdown"
            description={`Category shares across ${rows.length} months`}
            data={expenseMix}
            masked={fakeMode}
            centerLabel="Total"
          />
        </div>
      </div>

      <AreaChartCard
        title="Cumulative Savings Growth"
        description="Running net cash surplus accumulated over the selected range"
        data={rows}
        index="label"
        masked={fakeMode}
        categories={[
          { key: 'cumulativeSavings', label: 'Cumulative Surplus', color: 'var(--chart-1)' },
          { key: 'savings', label: 'Monthly Surplus', color: 'var(--chart-2)' },
        ]}
      />

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 space-y-0 pb-3">
          <div>
            <CardTitle>Monthly Performance Ledger</CardTitle>
            <CardDescription>Tabular profit-and-loss summary per month</CardDescription>
          </div>
          <PageSizeSelect
            pageSize={ledgerPagination.pageSize}
            onPageSizeChange={ledgerPagination.setPageSize}
            options={ledgerPagination.pageSizeOptions}
          />
        </CardHeader>
        <CardContent>
          {/* Desktop Table */}
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">Income</TableHead>
                  <TableHead className="text-right">Net OT</TableHead>
                  <TableHead className="text-right">Expenses</TableHead>
                  <TableHead className="text-right">Net Savings</TableHead>
                  <TableHead className="text-right">Rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ledgerPagination.visibleItems.map((r) => (
                  <TableRow key={r.key}>
                    <TableCell className="font-medium">{r.fullLabel}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatPeso(r.income, fakeMode)}</TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {formatPeso(r.otIncome, fakeMode)}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatPeso(r.expenses, fakeMode)}</TableCell>
                    <TableCell
                      className={cn(
                        'text-right font-mono font-semibold tabular-nums',
                        r.savings >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      )}
                    >
                      {formatPeso(r.savings, fakeMode)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {r.savingsRate.toFixed(1)}%
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-border">
            {ledgerPagination.visibleItems.map((r) => (
              <div key={r.key} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-foreground">{r.fullLabel}</span>
                  <span
                    className={cn(
                      'font-mono text-sm font-semibold tabular-nums',
                      r.savings >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {formatPeso(r.savings, fakeMode)} ({r.savingsRate.toFixed(0)}%)
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground font-mono tabular-nums">
                  <span>In {formatPeso(r.income, fakeMode)}</span>
                  <span>Out {formatPeso(r.expenses, fakeMode)}</span>
                </div>
              </div>
            ))}
          </div>
          <DataPagination pagination={ledgerPagination} itemLabel="months" />
        </CardContent>
      </Card>
    </div>
  );
}
