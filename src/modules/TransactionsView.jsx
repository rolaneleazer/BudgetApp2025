import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ArrowLeftRight,
  Check,
  X,
} from 'lucide-react';
import { KpiCard } from '@/components/tremor/AnalyticsKit';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  applyCardChargeDeltaToBudget,
  cn,
  formatPeso,
  makeDefaultMonthData,
  makeDefaultPeriod,
  normalizeCardStatementTx,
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

export default function TransactionsView({
  accounts = [],
  setAccounts,
  budgetData = {},
  setBudgetData,
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  canUpdate = true,
}) {
  const [filterSource, setFilterSource] = useState('all');
  const [filterAccount, setFilterAccount] = useState('all');
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    accountId: accounts[0]?.id || '',
    txType: 'debit',
    amount: '',
    description: '',
    date: todayStr,
    period: new Date().getDate() <= 15 ? '5th' : '20th',
    excludeFromBudget: false,
  });

  const allTx = useMemo(() => {
    const manual = (budgetData.debitHistory || []).map((d) => ({
      ...d,
      source: 'manual',
      sourceLabel: d.isCredit ? 'Manual Credit' : 'Manual Debit',
    }));
    const cc = (budgetData.ccHistory || []).map((d) => {
      const norm = normalizeCardStatementTx(d);
      const isFuture = norm.billingCycle === 'future';
      return {
        ...norm,
        accountName: norm.cardName || norm.accountName || 'Credit Card',
        source: 'cc',
        sourceLabel: isFuture ? 'Future Card Charge' : 'Card Charge',
        statementDetail: norm.billingMonthKey ? norm.statementLabel : '',
      };
    });
    const inst = (budgetData.installmentHistory || []).map((d) => ({
      ...d,
      source: 'installment',
      sourceLabel: 'Installment',
    }));
    return [...manual, ...cc, ...inst].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [budgetData]);

  const metrics = useMemo(() => {
    const now = new Date();
    const thisMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const last7Str = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const outflows = allTx.filter((t) => !t.isCredit);
    const inflows = allTx.filter((t) => t.isCredit);
    const thisMonthOut = outflows
      .filter((t) => (t.date || '').slice(0, 7) === thisMonthKey)
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const last7Out = outflows
      .filter((t) => (t.date || '') >= last7Str)
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const totalInflows = inflows.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const biggest = outflows.reduce((mx, t) => ((Number(t.amount) || 0) > (Number(mx?.amount) || 0) ? t : mx), null);
    return { thisMonthOut, last7Out, totalInflows, biggest };
  }, [allTx]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTx.filter((t) => {
      if (filterSource !== 'all' && t.source !== filterSource) return false;
      if (filterAccount !== 'all' && t.accountId !== filterAccount) return false;
      if (q && !`${t.description || ''} ${t.accountName || ''} ${t.sourceLabel}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allTx, filterSource, filterAccount, search]);

  const txColumns = useMemo(
    () => [
      {
        key: 'date',
        label: 'Date',
        type: 'date',
        getValue: (tx) => tx.date || '',
      },
      {
        key: 'description',
        label: 'Description',
        type: 'text',
        getValue: (tx) => tx.description || 'Untitled',
      },
      {
        key: 'accountName',
        label: 'Account',
        type: 'select',
        getValue: (tx) => tx.accountName || '—',
      },
      {
        key: 'sourceLabel',
        label: 'Type',
        type: 'select',
        getValue: (tx) => tx.sourceLabel || 'Manual Debit',
      },
      {
        key: 'amount',
        label: 'Amount',
        type: 'number',
        align: 'right',
        getValue: (tx) => {
          const amt = Number(tx.amount) || 0;
          return tx.isCredit ? amt : -amt;
        },
        getSortValue: (tx) => Number(tx.amount) || 0,
      },
    ],
    []
  );

  const canReorderTx = Boolean(canUpdate && !readOnly && filtered.length > 1);
  const txTable = useInteractiveTable({
    tableId: 'transactions-ledger',
    rows: filtered,
    getRowId: (tx) => `${tx.source}-${tx.id}`,
    columns: txColumns,
    manualOrderIds: budgetData?.tableOrders?.['transactions-ledger'] || [],
    canReorder: canReorderTx,
    onSaveManualOrder: (nextIds) => {
      saveTableOrderToBudgetData(setBudgetData, 'transactions-ledger', nextIds);
      toast.success('Transaction order saved', { id: 'tx-order-saved' });
    },
  });

  const txPagination = usePaginatedList(txTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${filterSource}|${filterAccount}|${search}|${txTable.sortState.key}|${txTable.sortState.dir}|${txTable.activeFilterCount}`,
  });

  const openCreate = () => {
    setEditingTx(null);
    setForm({
      accountId: accounts[0]?.id || '',
      txType: 'debit',
      amount: '',
      description: '',
      date: todayStr,
      period: new Date().getDate() <= 15 ? '5th' : '20th',
      excludeFromBudget: false,
    });
    setDialogOpen(true);
  };

  const openEdit = (tx) => {
    setEditingTx(tx);
    setForm({
      accountId: tx.accountId || accounts[0]?.id || '',
      txType: tx.isCredit ? 'credit' : 'debit',
      amount: String(tx.amount || ''),
      description: tx.description || '',
      date: tx.date || todayStr,
      period: tx.period || '5th',
      excludeFromBudget: Boolean(tx.excludeFromBudget),
    });
    setDialogOpen(true);
  };

  const handleDateChange = (val) => {
    const day = Number(val.split('-')[2]) || 1;
    setForm((f) => ({ ...f, date: val, period: day <= 15 ? '5th' : '20th' }));
  };

  const revertTransaction = (tx) => {
    if (tx.accountId && tx.accountId !== 'none') {
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === tx.accountId
            ? { ...a, balance: tx.isCredit ? a.balance - (Number(tx.amount) || 0) : a.balance + (Number(tx.amount) || 0) }
            : a
        )
      );
    }

    const oldKey = (tx.date || '').slice(0, 7);
    const oldExpName =
      tx.source === 'installment'
        ? `Installment: ${(tx.description || '').replace('Installment Payment: ', '')}`
        : tx.source === 'cc'
          ? `${tx.description} (CC)`
          : `${tx.description} (${tx.accountName})`;

    setBudgetData((prev) => {
      let next = { ...prev };
      if (tx.source === 'installment') {
        next.installmentHistory = (prev.installmentHistory || []).filter((h) => h.id !== tx.id);
      } else if (tx.source === 'cc') {
        if (Number(tx.syncedBudgetAmount) > 0) {
          next = applyCardChargeDeltaToBudget(next, tx, null, { name: tx.cardName || tx.accountName }).nextBudgetData;
        }
        next.ccHistory = (next.ccHistory || []).filter((h) => h.id !== tx.id);
      } else {
        next.debitHistory = (prev.debitHistory || []).filter((h) => h.id !== tx.id);
      }

      if (!tx.isCredit && !tx.excludeFromBudget && oldKey && tx.source !== 'cc') {
        const md = next[oldKey] || makeDefaultMonthData(false);
        const pd = md[tx.period || '5th'] || makeDefaultPeriod(false);
        next[oldKey] = {
          ...md,
          [tx.period || '5th']: {
            ...pd,
            expenses: (pd.expenses || []).filter((e) => !(e.name === oldExpName && Number(e.amount) === Number(tx.amount))),
          },
        };
      }
      return next;
    });
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (readOnly) return;
    const accId = form.accountId || accounts[0]?.id;
    const account = accounts.find((a) => a.id === accId);
    const amount = Number(form.amount) || 0;
    const desc = form.description.trim();

    if (!account) {
      toast.error('Please select an account.');
      return;
    }
    if (amount <= 0) {
      toast.error('Enter a valid amount greater than zero.');
      return;
    }
    if (!desc) {
      toast.error('Enter a short description.');
      return;
    }

    if (editingTx) {
      revertTransaction(editingTx);
    }

    const isCredit = form.txType === 'credit';
    const key = (form.date || todayStr).slice(0, 7);

    setAccounts((prev) =>
      prev.map((a) => (a.id === accId ? { ...a, balance: isCredit ? a.balance + amount : a.balance - amount } : a))
    );

    setBudgetData((prev) => {
      const newItem = {
        id: editingTx ? editingTx.id : `deb-${Date.now()}`,
        accountId: accId,
        accountName: account.name,
        amount,
        description: desc,
        date: form.date || todayStr,
        period: form.period,
        isCredit,
        excludeFromBudget: isCredit ? true : form.excludeFromBudget,
        timestamp: new Date().toISOString(),
      };

      if (!isCredit && !form.excludeFromBudget) {
        const md = prev[key] || makeDefaultMonthData(false);
        const pd = md[form.period] || makeDefaultPeriod(false);
        const newExpense = { name: `${desc} (${account.name})`, budget: amount, amount, done: true };
        return {
          ...prev,
          [key]: { ...md, [form.period]: { ...pd, expenses: [...(pd.expenses || []), newExpense] } },
          debitHistory: [newItem, ...(prev.debitHistory || []).filter((h) => h.id !== newItem.id)],
        };
      }

      return {
        ...prev,
        debitHistory: [newItem, ...(prev.debitHistory || []).filter((h) => h.id !== newItem.id)],
      };
    });

    toast.success(editingTx ? 'Transaction updated' : isCredit ? 'Credit logged' : 'Debit logged');
    setDialogOpen(false);
    setEditingTx(null);
  };

  const handleDelete = (tx) => {
    if (!canUpdate || readOnly) return;
    revertTransaction(tx);
    setConfirmDeleteId(null);
    toast.success('Transaction deleted and account balance adjusted');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
            Transactions Ledger
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            Unified feed of account debits, credits, card charges, and installments
          </p>
        </div>
        {canWrite && !readOnly && (
          <Button onClick={openCreate} className="w-full sm:w-auto">
            <Plus className="h-4 w-4" />
            Log Transaction
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label="This Month Outflows"
          value={formatPeso(metrics.thisMonthOut, fakeMode)}
          subtext="Spending this month"
          tone="negative"
        />
        <KpiCard
          label="Last 7 Days"
          value={formatPeso(metrics.last7Out, fakeMode)}
          subtext="Recent spend velocity"
        />
        <KpiCard
          label="Logged Credits"
          value={formatPeso(metrics.totalInflows, fakeMode)}
          subtext="Manual deposits & inflows"
          tone="positive"
        />
        <KpiCard
          label="Largest Outflow"
          value={metrics.biggest ? formatPeso(metrics.biggest.amount, fakeMode) : '₱0'}
          subtext={metrics.biggest?.description || 'No outflows yet'}
        />
      </div>

      <Card>
        <CardHeader className="gap-3 pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="overflow-x-auto no-scrollbar">
              <Tabs value={filterSource} onValueChange={setFilterSource}>
                <TabsList>
                  <TabsTrigger value="all">All ({allTx.length})</TabsTrigger>
                  <TabsTrigger value="manual">Manual</TabsTrigger>
                  <TabsTrigger value="cc">Card</TabsTrigger>
                  <TabsTrigger value="installment">Installment</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <NativeSelect
                aria-label="Filter by account"
                value={filterAccount}
                onChange={(e) => setFilterAccount(e.target.value)}
                className="sm:w-44"
              >
                <option value="all">All Accounts</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </NativeSelect>

              <div className="relative flex-1 sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search description..."
                  className="pl-9"
                />
              </div>
              <PageSizeSelect
                pageSize={txPagination.pageSize}
                onPageSizeChange={txPagination.setPageSize}
                options={txPagination.pageSizeOptions}
                className="shrink-0"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {filtered.length === 0 ? (
            <EmptyState
              icon={ArrowLeftRight}
              title="No transactions found"
              description={
                search || filterSource !== 'all' || filterAccount !== 'all'
                  ? 'No entries match your active filters.'
                  : 'Log your first debit or credit to keep balances synchronized.'
              }
              action={
                search || filterSource !== 'all' || filterAccount !== 'all' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch('');
                      setFilterSource('all');
                      setFilterAccount('all');
                    }}
                  >
                    Reset Filters
                  </Button>
                ) : (
                  canWrite && !readOnly && (
                    <Button size="sm" onClick={openCreate}>
                      <Plus className="h-4 w-4" />
                      Log Transaction
                    </Button>
                  )
                )
              }
            />
          ) : (
            <>
              <TableActiveControlsBar table={txTable} className="mb-3 rounded-lg border border-border" />
              {txTable.displayRows.length === 0 ? (
                <EmptyState
                  icon={ArrowLeftRight}
                  title="No transactions match your column filters"
                  description="Clear or adjust active column filters to see transactions."
                  action={
                    <Button variant="outline" size="sm" onClick={txTable.clearAllFilters}>
                      Clear Column Filters
                    </Button>
                  }
                />
              ) : (
              <>
              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {canReorderTx && <TableDragHead />}
                      {txColumns.map((col) => (
                        <SortableFilterableHead key={col.key} col={col} table={txTable} />
                      ))}
                      {canUpdate && !readOnly && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {txPagination.visibleItems.map((tx, pageIdx) => {
                      const isConfirming = confirmDeleteId === tx.id;
                      const visiblePos = (txPagination.page - 1) * txPagination.pageSize + pageIdx;
                      const dragInfo = txTable.getRowDragProps(tx, visiblePos);
                      return (
                        <TableRow
                          key={`${tx.source}-${tx.id}`}
                          {...dragInfo.rowProps}
                          className={getDragRowClassName(dragInfo)}
                        >
                          {canReorderTx && <TableDragCell handleProps={dragInfo.handleProps} />}
                          <TableCell className="font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                            {tx.date || '—'}
                          </TableCell>
                          <TableCell className="font-medium max-w-[260px] truncate">
                            {tx.description || 'Untitled'}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            {tx.accountName || '—'}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            <span className={cn(tx.billingCycle === 'future' && 'text-amber-600 dark:text-amber-400 font-medium')}>
                              {tx.sourceLabel}
                            </span>
                            {tx.statementDetail
                              ? ` · ${tx.statementDetail}`
                              : tx.period
                                ? ` · ${tx.period}`
                                : ''}
                          </TableCell>
                          <TableCell
                            className={cn(
                              'text-right font-mono font-semibold tabular-nums whitespace-nowrap',
                              tx.isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground'
                            )}
                          >
                            {tx.isCredit ? '+' : '-'}
                            {formatPeso(tx.amount, fakeMode)}
                          </TableCell>
                          {canUpdate && !readOnly && (
                            <TableCell className="text-right">
                              <div className="inline-flex items-center gap-1">
                                {isConfirming ? (
                                  <>
                                    <Button variant="destructiveSolid" size="xs" onClick={() => handleDelete(tx)}>
                                      <Check className="h-3.5 w-3.5" />
                                      Confirm
                                    </Button>
                                    <Button variant="ghost" size="iconSm" onClick={() => setConfirmDeleteId(null)} aria-label="Cancel">
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                ) : (
                                  <>
                                    {tx.source === 'manual' && (
                                      <Button variant="ghost" size="iconSm" onClick={() => openEdit(tx)} aria-label={`Edit ${tx.description}`}>
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                    )}
                                    <Button
                                      variant="ghost"
                                      size="iconSm"
                                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                      onClick={() => setConfirmDeleteId(tx.id)}
                                      aria-label={`Delete ${tx.description}`}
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

              {/* Mobile iPhone Tap Rows */}
              <div className="md:hidden divide-y divide-border">
                {txPagination.visibleItems.map((tx) => {
                  const isConfirming = confirmDeleteId === tx.id;
                  return (
                    <div key={tx.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-foreground truncate">
                            {tx.description || 'Untitled'}
                          </div>
                          <div className="mt-0.5 text-xs text-muted-foreground truncate">
                            {tx.accountName || 'Account'} · {tx.sourceLabel}
                            {tx.statementDetail ? ` (${tx.statementDetail})` : ''} · {tx.date || '—'}
                          </div>
                        </div>
                        <div
                          className={cn(
                            'font-mono text-sm font-semibold tabular-nums shrink-0',
                            tx.isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground'
                          )}
                        >
                          {tx.isCredit ? '+' : '-'}
                          {formatPeso(tx.amount, fakeMode)}
                        </div>
                      </div>
                      {canUpdate && !readOnly && (
                        <div className="flex items-center gap-2">
                          {isConfirming ? (
                            <>
                              <Button
                                variant="destructiveSolid"
                                size="sm"
                                className="flex-1"
                                onClick={() => handleDelete(tx)}
                              >
                                Refund &amp; Delete
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => setConfirmDeleteId(null)}>
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <>
                              {tx.source === 'manual' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="flex-1"
                                  onClick={() => openEdit(tx)}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Edit
                                </Button>
                              )}
                              <Button
                                variant="destructive"
                                size="sm"
                                className={tx.source === 'manual' ? undefined : 'flex-1'}
                                onClick={() => setConfirmDeleteId(tx.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </Button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <DataPagination pagination={txPagination} itemLabel="transactions" />
              </>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Log / Edit Transaction Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingTx ? 'Edit Transaction' : 'Log New Transaction'}</DialogTitle>
            <DialogDescription>
              Automatically updates the selected account balance and optionally records to Monthly Budget.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <Tabs value={form.txType} onValueChange={(v) => setForm((f) => ({ ...f, txType: v }))}>
              <TabsList className="grid grid-cols-2 w-full">
                <TabsTrigger value="debit">Debit (Outflow)</TabsTrigger>
                <TabsTrigger value="credit">Credit (Inflow)</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="space-y-1.5">
              <Label htmlFor="tx-desc">Description</Label>
              <Input
                id="tx-desc"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="e.g. Grocery run, Client payment, Grab ride"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="tx-amount">Amount (₱)</Label>
                <Input
                  id="tx-amount"
                  type="number"
                  step="any"
                  min="0"
                  value={form.amount}
                  onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                  placeholder="0"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tx-account">Account</Label>
                <NativeSelect
                  id="tx-account"
                  value={form.accountId}
                  onChange={(e) => setForm((f) => ({ ...f, accountId: e.target.value }))}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatPeso(a.balance, fakeMode)})
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="tx-date">Date</Label>
                <Input
                  id="tx-date"
                  type="date"
                  value={form.date}
                  onChange={(e) => handleDateChange(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tx-period">Budget Pay Period</Label>
                <NativeSelect
                  id="tx-period"
                  value={form.period}
                  onChange={(e) => setForm((f) => ({ ...f, period: e.target.value }))}
                >
                  <option value="5th">5th Payday</option>
                  <option value="20th">20th Payday</option>
                </NativeSelect>
              </div>
            </div>

            {form.txType === 'debit' && (
              <label className="flex items-center justify-between rounded-lg border border-border bg-secondary/35 px-3.5 py-2.5 text-sm cursor-pointer">
                <div>
                  <div className="font-medium text-foreground">Exclude from Monthly Budget</div>
                  <div className="text-xs text-muted-foreground">Deduct account balance only</div>
                </div>
                <Switch
                  checked={form.excludeFromBudget}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, excludeFromBudget: v }))}
                />
              </label>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="w-full sm:w-auto">
                Cancel
              </Button>
              <Button type="submit" className="w-full sm:w-auto">
                {editingTx ? 'Save Changes' : 'Save Transaction'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
