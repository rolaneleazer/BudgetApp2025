import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  Trash2,
  Pencil,
  CalendarRange,
  Copy,
  X,
} from 'lucide-react';
import { KpiCard, BarChartCard } from '@/components/tremor/AnalyticsKit';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Switch,
  EmptyState,
} from '@/components/ui/primitives';
import {
  MONTH_NAMES,
  OT_RATES,
  calcMonth,
  calcSummary,
  classifyExpense,
  cn,
  formatPeso,
  makeDefaultMonthData,
  makeDefaultPeriod,
  makeKey,
} from '@/lib/utils';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { DataPagination, PageSizeSelect } from '@/components/ui/data-pagination';

export default function BudgetView({
  budgetData = {},
  setBudgetData,
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  canUpdate = true,
}) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [monthIdx, setMonthIdx] = useState(now.getMonth());
  const [activeTab, setActiveTab] = useState(now.getDate() <= 15 ? '5th' : '20th');
  const [onlyUnpaid, setOnlyUnpaid] = useState(false);
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [editingIdx, setEditingIdx] = useState(null);
  const [expenseForm, setExpenseForm] = useState({ name: '', budget: '', amount: '', done: false });
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState(null);

  const monthKey = makeKey(year, monthIdx);
  const monthData = budgetData[monthKey] || makeDefaultMonthData(false);
  const periodKey = activeTab === '20th' ? '20th' : '5th';
  const periodData = monthData[periodKey] || makeDefaultPeriod(false);

  const monthStats = useMemo(() => calcMonth(monthData), [monthData]);
  const periodStats = useMemo(() => calcSummary(periodData), [periodData]);

  const activeStats = activeTab === 'overview'
    ? {
        income: monthStats.income,
        expenses: monthStats.expenses,
        paid: monthStats.s5.paidExpenses + monthStats.s20.paidExpenses,
        savings: monthStats.savings,
        savingsRate: monthStats.savingsRate,
      }
    : {
        income: periodStats.totalIncome,
        expenses: periodStats.totalExpenses,
        paid: periodStats.paidExpenses,
        savings: periodStats.netSavings,
        savingsRate: periodStats.totalIncome > 0 ? (periodStats.netSavings / periodStats.totalIncome) * 100 : 0,
      };

  const paidPct = activeStats.expenses > 0 ? Math.min(100, (activeStats.paid / activeStats.expenses) * 100) : 0;

  const updatePeriod = (updater) => {
    if (readOnly) return;
    setBudgetData((prev) => {
      const md = prev[monthKey] || makeDefaultMonthData(false);
      const pd = md[periodKey] || makeDefaultPeriod(false);
      const nextPd = typeof updater === 'function' ? updater(pd) : updater;
      return {
        ...prev,
        [monthKey]: {
          ...md,
          [periodKey]: nextPd,
        },
      };
    });
  };

  const handlePrevMonth = () => {
    if (monthIdx === 0) {
      setYear((y) => y - 1);
      setMonthIdx(11);
    } else {
      setMonthIdx((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (monthIdx === 11) {
      setYear((y) => y + 1);
      setMonthIdx(0);
    } else {
      setMonthIdx((m) => m + 1);
    }
  };

  const handleCopyPreviousMonth = () => {
    if (readOnly || !canWrite) return;
    const prevYear = monthIdx === 0 ? year - 1 : year;
    const prevMi = monthIdx === 0 ? 11 : monthIdx - 1;
    const prevKey = makeKey(prevYear, prevMi);
    const source = budgetData[prevKey];
    if (!source) {
      toast.error(`No saved budget found for ${MONTH_NAMES[prevMi]} ${prevYear}.`);
      return;
    }
    setBudgetData((prev) => ({
      ...prev,
      [monthKey]: {
        '5th': {
          salary: source['5th']?.salary || 0,
          ot: { weekday: 0, weekend: 0 },
          expenses: (source['5th']?.expenses || []).map((e) => ({ ...e, done: false })),
        },
        '20th': {
          salary: source['20th']?.salary || 0,
          ot: { weekday: 0, weekend: 0 },
          expenses: (source['20th']?.expenses || []).map((e) => ({ ...e, done: false })),
        },
      },
    }));
    toast.success(`Copied template from ${MONTH_NAMES[prevMi]} ${prevYear}`);
  };

  const openAddExpense = () => {
    setEditingIdx(null);
    setExpenseForm({ name: '', budget: '', amount: '', done: false });
    setExpenseDialogOpen(true);
  };

  const openEditExpense = (exp, idx) => {
    setEditingIdx(idx);
    setExpenseForm({
      name: exp.name || '',
      budget: String(exp.budget ?? 0),
      amount: String(exp.amount ?? 0),
      done: Boolean(exp.done),
    });
    setExpenseDialogOpen(true);
  };

  const handleSaveExpense = (e) => {
    e.preventDefault();
    if (readOnly) return;
    const name = expenseForm.name.trim();
    if (!name) {
      toast.error('Please enter an expense label.');
      return;
    }
    const budget = Number(expenseForm.budget) || 0;
    const amount = expenseForm.amount === '' ? budget : Number(expenseForm.amount) || 0;
    const entry = { name, budget, amount, done: Boolean(expenseForm.done) };

    updatePeriod((pd) => {
      const list = [...(pd.expenses || [])];
      if (editingIdx !== null && editingIdx >= 0 && editingIdx < list.length) {
        list[editingIdx] = entry;
      } else {
        list.push(entry);
      }
      return { ...pd, expenses: list };
    });

    toast.success(editingIdx !== null ? `Updated ${name}` : `Added ${name}`);
    setExpenseDialogOpen(false);
  };

  const toggleExpensePaid = (idx) => {
    if (readOnly || !canUpdate) return;
    updatePeriod((pd) => ({
      ...pd,
      expenses: (pd.expenses || []).map((e, i) => (i === idx ? { ...e, done: !e.done } : e)),
    }));
  };

  const deleteExpense = (idx) => {
    if (readOnly || !canUpdate) return;
    updatePeriod((pd) => ({
      ...pd,
      expenses: (pd.expenses || []).filter((_, i) => i !== idx),
    }));
    setConfirmDeleteIdx(null);
    toast.success('Expense removed');
  };

  const visibleExpenses = useMemo(() => {
    return (periodData.expenses || [])
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => !onlyUnpaid || !item.done);
  }, [periodData.expenses, onlyUnpaid]);

  const expensesPagination = usePaginatedList(visibleExpenses, {
    defaultPageSize: 10,
    resetKey: `${monthKey}|${periodKey}|${onlyUnpaid}`,
  });

  const overviewChartData = useMemo(() => {
    const cats = { Fixed: { b: 0, a: 0 }, Debt: { b: 0, a: 0 }, Investment: { b: 0, a: 0 }, Variable: { b: 0, a: 0 } };
    ['5th', '20th'].forEach((p) => {
      (monthData[p]?.expenses || []).forEach((e) => {
        const c = classifyExpense(e.name);
        cats[c].b += Number(e.budget) || 0;
        cats[c].a += Number(e.amount) || 0;
      });
    });
    return Object.entries(cats).map(([label, v]) => ({
      label,
      budgeted: Math.round(v.b),
      actual: Math.round(v.a),
    }));
  }, [monthData]);

  return (
    <div className="space-y-5">
      {/* ─── HEADER & MONTH SELECTOR ─────────────────────────────────────── */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
            Monthly Budget
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            Semi-monthly 5th &amp; 20th salary, overtime tax, and bill tracking
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-border bg-card p-1">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handlePrevMonth} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <NativeSelect
              aria-label="Select month"
              value={monthIdx}
              onChange={(e) => setMonthIdx(Number(e.target.value))}
              className="min-h-[32px] h-8 border-0 bg-transparent py-0 px-2 text-xs md:text-sm font-semibold w-auto"
            >
              {MONTH_NAMES.map((m, i) => (
                <option key={m} value={i}>
                  {m}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="Select year"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="min-h-[32px] h-8 border-0 bg-transparent py-0 px-1.5 text-xs md:text-sm font-mono font-semibold w-auto"
            >
              {[year - 2, year - 1, year, year + 1, year + 2].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </NativeSelect>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleNextMonth} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {canWrite && !readOnly && (
            <Button variant="outline" size="sm" onClick={handleCopyPreviousMonth} title="Copy previous month expenses">
              <Copy className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Copy Prev Month</span>
            </Button>
          )}
        </div>
      </div>

      {/* ─── KPI STRIP ───────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label={activeTab === 'overview' ? 'Monthly Income' : `${periodKey} Pay Income`}
          value={formatPeso(activeStats.income, fakeMode)}
          subtext={
            activeTab === 'overview'
              ? `OT net ${formatPeso(monthStats.otIncome, fakeMode)}`
              : `OT net ${formatPeso(periodStats.otCalc.net, fakeMode)}`
          }
          tone="info"
        />
        <KpiCard
          label="Total Expenses"
          value={formatPeso(activeStats.expenses, fakeMode)}
          subtext={`${(periodData.expenses || []).length} items in ${periodKey}`}
        />
        <KpiCard
          label="Paid Progress"
          value={formatPeso(activeStats.paid, fakeMode)}
          subtext={`${paidPct.toFixed(0)}% settled`}
          tone="positive"
          progress={paidPct}
        />
        <KpiCard
          label="Net Savings"
          value={formatPeso(activeStats.savings, fakeMode)}
          subtext={`${activeStats.savingsRate.toFixed(1)}% savings rate`}
          tone={activeStats.savings >= 0 ? 'positive' : 'negative'}
        />
      </div>

      {/* ─── PAY PERIOD TABS ─────────────────────────────────────────────── */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex">
            <TabsTrigger value="5th">5th Payday</TabsTrigger>
            <TabsTrigger value="20th">20th Payday</TabsTrigger>
            <TabsTrigger value="overview">Full Month</TabsTrigger>
          </TabsList>

          {activeTab !== 'overview' && canWrite && !readOnly && (
            <Button onClick={openAddExpense} size="touch" className="w-full sm:w-auto sm:min-h-[38px]">
              <Plus className="h-4 w-4" />
              Add Expense
            </Button>
          )}
        </div>

        {/* 5th & 20th Pay Period Views */}
        {['5th', '20th'].map((pKey) => (
          <TabsContent key={pKey} value={pKey} className="space-y-4">
            {/* Salary & Overtime Panel */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>Income &amp; Overtime Calculator ({pKey} Payday)</CardTitle>
                <CardDescription>
                  Weekday OT ₱{OT_RATES.weekday}/hr · Weekend OT ₱{OT_RATES.weekend}/hr · 20% withholding tax applied automatically
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 items-end">
                  <div className="space-y-1.5">
                    <Label htmlFor={`salary-${pKey}`}>Base Salary (₱)</Label>
                    <Input
                      id={`salary-${pKey}`}
                      type="number"
                      step="any"
                      disabled={readOnly}
                      value={periodData.salary ?? ''}
                      onChange={(e) =>
                        updatePeriod((pd) => ({ ...pd, salary: Number(e.target.value) || 0 }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`ot-wd-${pKey}`}>Weekday OT (hrs)</Label>
                    <Input
                      id={`ot-wd-${pKey}`}
                      type="number"
                      step="0.5"
                      min="0"
                      disabled={readOnly}
                      value={periodData.ot?.weekday ?? ''}
                      onChange={(e) =>
                        updatePeriod((pd) => ({
                          ...pd,
                          ot: { ...(pd.ot || {}), weekday: Number(e.target.value) || 0 },
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`ot-we-${pKey}`}>Weekend OT (hrs)</Label>
                    <Input
                      id={`ot-we-${pKey}`}
                      type="number"
                      step="0.5"
                      min="0"
                      disabled={readOnly}
                      value={periodData.ot?.weekend ?? ''}
                      onChange={(e) =>
                        updatePeriod((pd) => ({
                          ...pd,
                          ot: { ...(pd.ot || {}), weekend: Number(e.target.value) || 0 },
                        }))
                      }
                    />
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 px-3.5 py-2.5 text-xs space-y-0.5">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Gross OT</span>
                      <span className="font-mono tabular-nums">{formatPeso(periodStats.otCalc.gross, fakeMode)}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Tax (20%)</span>
                      <span className="font-mono tabular-nums">-{formatPeso(periodStats.otCalc.tax, fakeMode)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-emerald-600 dark:text-emerald-400 pt-0.5">
                      <span>Net OT</span>
                      <span className="font-mono tabular-nums">{formatPeso(periodStats.otCalc.net, fakeMode)}</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Expense Checklist */}
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 space-y-0 pb-3">
                <div>
                  <CardTitle>Planned Bills &amp; Expenses</CardTitle>
                  <CardDescription>
                    {(periodData.expenses || []).filter((e) => e.done).length} of {(periodData.expenses || []).length} marked paid
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer">
                    <Switch checked={onlyUnpaid} onCheckedChange={setOnlyUnpaid} />
                    <span>Unpaid only</span>
                  </label>
                  <PageSizeSelect
                    value={expensesPagination.pageSize}
                    onChange={expensesPagination.setPageSize}
                    options={expensesPagination.pageSizeOptions}
                  />
                </div>
              </CardHeader>
              <CardContent>
                {visibleExpenses.length === 0 ? (
                  <EmptyState
                    icon={CalendarRange}
                    title={onlyUnpaid ? 'All expenses settled' : 'No expenses for this period'}
                    description={
                      onlyUnpaid
                        ? 'Every planned item in this pay period is marked as paid.'
                        : 'Add your first bill or copy last month’s budget template.'
                    }
                    action={
                      !onlyUnpaid && canWrite && !readOnly && (
                        <Button size="sm" onClick={openAddExpense}>
                          <Plus className="h-4 w-4" />
                          Add Expense
                        </Button>
                      )
                    }
                  />
                ) : (
                  <>
                    {/* Desktop Table */}
                    <div className="hidden md:block">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-12">Paid</TableHead>
                            <TableHead>Expense</TableHead>
                            <TableHead>Category</TableHead>
                            <TableHead className="text-right">Budget</TableHead>
                            <TableHead className="text-right">Actual</TableHead>
                            <TableHead className="text-right">Variance</TableHead>
                            {canUpdate && !readOnly && <TableHead className="text-right">Actions</TableHead>}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {expensesPagination.visibleItems.map(({ item, idx }) => {
                            const diff = (Number(item.budget) || 0) - (Number(item.amount) || 0);
                            const isConfirming = confirmDeleteIdx === idx;
                            return (
                              <TableRow key={`${item.name}-${idx}`} className={cn(item.done && 'opacity-65')}>
                                <TableCell>
                                  <button
                                    type="button"
                                    disabled={readOnly || !canUpdate}
                                    onClick={() => toggleExpensePaid(idx)}
                                    aria-label={`Mark ${item.name} as ${item.done ? 'unpaid' : 'paid'}`}
                                    className={cn(
                                      'inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors cursor-pointer',
                                      item.done
                                        ? 'border-primary bg-primary text-primary-foreground'
                                        : 'border-input bg-background hover:border-primary/60'
                                    )}
                                  >
                                    {item.done && <Check className="h-3.5 w-3.5" />}
                                  </button>
                                </TableCell>
                                <TableCell className={cn('font-medium', item.done && 'line-through')}>
                                  {item.name}
                                </TableCell>
                                <TableCell className="text-xs text-muted-foreground">
                                  {classifyExpense(item.name)}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                                  {formatPeso(item.budget, fakeMode)}
                                </TableCell>
                                <TableCell className="text-right font-mono font-semibold tabular-nums">
                                  {formatPeso(item.amount, fakeMode)}
                                </TableCell>
                                <TableCell
                                  className={cn(
                                    'text-right font-mono text-xs font-medium tabular-nums',
                                    diff < 0
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : diff > 0
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-muted-foreground'
                                  )}
                                >
                                  {diff === 0 ? 'On target' : `${diff > 0 ? '+' : ''}${formatPeso(diff, fakeMode)}`}
                                </TableCell>
                                {canUpdate && !readOnly && (
                                  <TableCell className="text-right">
                                    <div className="inline-flex items-center gap-1">
                                      {isConfirming ? (
                                        <>
                                          <Button variant="destructiveSolid" size="sm" onClick={() => deleteExpense(idx)}>
                                            Confirm
                                          </Button>
                                          <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteIdx(null)}>
                                            <X className="h-3.5 w-3.5" />
                                          </Button>
                                        </>
                                      ) : (
                                        <>
                                          <Button variant="ghost" size="sm" onClick={() => openEditExpense(item, idx)}>
                                            <Pencil className="h-3.5 w-3.5" />
                                          </Button>
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            className="text-destructive hover:text-destructive"
                                            onClick={() => setConfirmDeleteIdx(idx)}
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </Button>
                                        </>
                                      )}
                                    </div>
                                  </TableCell>
                                )}
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>

                    {/* Mobile iPhone Tap Cards */}
                    <div className="md:hidden divide-y divide-border">
                      {expensesPagination.visibleItems.map(({ item, idx }) => {
                        const isConfirming = confirmDeleteIdx === idx;
                        return (
                          <div key={`${item.name}-${idx}`} className="py-3 first:pt-0 last:pb-0 space-y-2">
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                disabled={readOnly || !canUpdate}
                                onClick={() => toggleExpensePaid(idx)}
                                aria-label={`Toggle ${item.name} paid`}
                                className={cn(
                                  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer',
                                  item.done
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-input bg-background text-muted-foreground'
                                )}
                              >
                                <Check className={cn('h-5 w-5', !item.done && 'opacity-30')} />
                              </button>
                              <button
                                type="button"
                                onClick={() => canUpdate && !readOnly && openEditExpense(item, idx)}
                                className="min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <div className={cn('text-sm font-semibold text-foreground truncate', item.done && 'line-through text-muted-foreground')}>
                                  {item.name}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {classifyExpense(item.name)} · Budget {formatPeso(item.budget, fakeMode)}
                                </div>
                              </button>
                              <div className="text-right shrink-0">
                                <div className="font-mono text-sm font-semibold text-foreground tabular-nums">
                                  {formatPeso(item.amount, fakeMode)}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  {item.done ? 'Paid' : 'Pending'}
                                </div>
                              </div>
                            </div>

                            {canUpdate && !readOnly && isConfirming && (
                              <div className="flex items-center gap-2 pl-14">
                                <Button
                                  variant="destructiveSolid"
                                  size="sm"
                                  className="flex-1 min-h-[38px]"
                                  onClick={() => deleteExpense(idx)}
                                >
                                  Remove Item
                                </Button>
                                <Button variant="outline" size="sm" onClick={() => setConfirmDeleteIdx(null)}>
                                  Cancel
                                </Button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <DataPagination pagination={expensesPagination} itemLabel="expenses" />
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        ))}

        {/* Full Month Overview Tab */}
        <TabsContent value="overview" className="space-y-4">
          <BarChartCard
            title={`Budget vs. Actual — ${MONTH_NAMES[monthIdx]} ${year}`}
            description="Combined 5th and 20th pay periods grouped by category"
            data={overviewChartData}
            index="label"
            masked={fakeMode}
            categories={[
              { key: 'budgeted', label: 'Budgeted', color: 'var(--chart-2)' },
              { key: 'actual', label: 'Actual', color: 'var(--chart-1)' },
            ]}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['5th', '20th']).map((p) => {
              const s = p === '5th' ? monthStats.s5 : monthStats.s20;
              return (
                <Card key={p}>
                  <CardHeader className="pb-2">
                    <CardTitle>{p} Pay Period Summary</CardTitle>
                    <CardDescription>{MONTH_NAMES[monthIdx]} {year}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Total Income</span>
                      <span className="font-mono font-semibold tabular-nums">{formatPeso(s.totalIncome, fakeMode)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Total Expenses</span>
                      <span className="font-mono font-semibold tabular-nums">{formatPeso(s.totalExpenses, fakeMode)}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-border">
                      <span className="font-medium text-foreground">Net Surplus</span>
                      <span
                        className={cn(
                          'font-mono font-semibold tabular-nums',
                          s.netSavings >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        )}
                      >
                        {formatPeso(s.netSavings, fakeMode)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>

      {/* Add / Edit Expense Dialog */}
      <Dialog open={expenseDialogOpen} onOpenChange={setExpenseDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingIdx !== null ? 'Edit Expense Item' : `Add ${periodKey} Payday Expense`}</DialogTitle>
            <DialogDescription>
              Track budgeted and actual amounts for {MONTH_NAMES[monthIdx]} {year}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveExpense} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="exp-name">Expense Name</Label>
              <Input
                id="exp-name"
                value={expenseForm.name}
                onChange={(e) => setExpenseForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Rent, Electricity, RCBC CC, Grocery"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="exp-budget">Budgeted (₱)</Label>
                <Input
                  id="exp-budget"
                  type="number"
                  step="any"
                  value={expenseForm.budget}
                  onChange={(e) => setExpenseForm((f) => ({ ...f, budget: e.target.value }))}
                  placeholder="0"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-actual">Actual Amount (₱)</Label>
                <Input
                  id="exp-actual"
                  type="number"
                  step="any"
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm((f) => ({ ...f, amount: e.target.value }))}
                  placeholder="Same as budget"
                />
              </div>
            </div>

            <label className="flex items-center justify-between rounded-lg border border-border bg-secondary/35 px-3.5 py-2.5 text-sm cursor-pointer">
              <span className="font-medium text-foreground">Mark as paid</span>
              <Switch
                checked={expenseForm.done}
                onCheckedChange={(checked) => setExpenseForm((f) => ({ ...f, done: checked }))}
              />
            </label>

            <DialogFooter>
              {editingIdx !== null && canUpdate && !readOnly && (
                <Button
                  variant="destructive"
                  onClick={() => {
                    deleteExpense(editingIdx);
                    setExpenseDialogOpen(false);
                  }}
                  className="sm:mr-auto"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              )}
              <Button variant="outline" onClick={() => setExpenseDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">{editingIdx !== null ? 'Save Changes' : 'Add Expense'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
