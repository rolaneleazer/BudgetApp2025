import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Plus, Search, Pencil, Trash2, Wallet, Check, X } from 'lucide-react';
import { KpiCard, CategoryBar } from '@/components/tremor/AnalyticsKit';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  EmptyState,
} from '@/components/ui/primitives';
import { formatPeso, reorderArray } from '@/lib/utils';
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

const ACCOUNT_TYPES = ['Savings', 'Checking', 'Digital', 'Investment'];
const TYPE_COLORS = {
  Investment: 'var(--chart-3)',
  Savings: 'var(--chart-1)',
  Checking: 'var(--chart-2)',
  Digital: 'var(--chart-4)',
};

export default function AccountsView({
  accounts = [],
  setAccounts,
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  canUpdate = true,
}) {
  const [filterType, setFilterType] = useState('All');
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [form, setForm] = useState({ name: '', type: 'Savings', balance: '' });

  const totals = useMemo(() => {
    const total = accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const investments = accounts
      .filter((a) => a.type === 'Investment')
      .reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const liquid = total - investments;
    const digital = accounts
      .filter((a) => a.type === 'Digital')
      .reduce((s, a) => s + (Number(a.balance) || 0), 0);
    return { total, investments, liquid, digital };
  }, [accounts]);

  const segments = useMemo(() => {
    return ACCOUNT_TYPES.map((type) => ({
      label: type,
      value: accounts
        .filter((a) => (a.type || 'Savings') === type)
        .reduce((s, a) => s + (Number(a.balance) || 0), 0),
      color: TYPE_COLORS[type],
    })).filter((s) => s.value > 0);
  }, [accounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts
      .filter((a) => filterType === 'All' || (a.type || 'Savings') === filterType)
      .filter((a) => !q || `${a.name} ${a.type}`.toLowerCase().includes(q));
  }, [accounts, filterType, search]);

  const accountColumns = useMemo(
    () => [
      {
        key: 'name',
        label: 'Account Name',
        type: 'text',
        getValue: (a) => a.name || '',
      },
      {
        key: 'type',
        label: 'Category',
        type: 'select',
        getValue: (a) => a.type || 'Savings',
      },
      {
        key: 'share',
        label: 'Share',
        type: 'number',
        align: 'right',
        getValue: (a) => (totals.total > 0 ? ((Number(a.balance) || 0) / totals.total) * 100 : 0),
      },
      {
        key: 'balance',
        label: 'Balance',
        type: 'number',
        align: 'right',
        getValue: (a) => Number(a.balance) || 0,
      },
    ],
    [totals.total]
  );

  const canReorderAccounts = Boolean(canUpdate && !readOnly && filtered.length > 1);

  const accountsTable = useInteractiveTable({
    tableId: 'accounts-directory-table',
    rows: filtered,
    getRowId: (a) => String(a.id),
    columns: accountColumns,
    canReorder: canReorderAccounts,
    onReorderDirect: (fromVisIdx, toVisIdx) => {
      const fromAcc = filtered[fromVisIdx];
      const toAcc = filtered[toVisIdx];
      if (!fromAcc || !toAcc || typeof setAccounts !== 'function') return;
      setAccounts((prev) => {
        const list = Array.isArray(prev) ? prev : [];
        const realFrom = list.findIndex((a) => String(a.id) === String(fromAcc.id));
        const realTo = list.findIndex((a) => String(a.id) === String(toAcc.id));
        if (realFrom < 0 || realTo < 0 || realFrom === realTo) return prev;
        return reorderArray(list, realFrom, realTo);
      });
      toast.success('Account order saved', { id: 'account-order-saved' });
    },
  });

  const accountsPagination = usePaginatedList(accountsTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${filterType}|${search}|${accountsTable.sortState.key}|${accountsTable.sortState.dir}|${accountsTable.activeFilterCount}`,
  });

  const openCreate = () => {
    setEditingId(null);
    setForm({ name: '', type: 'Savings', balance: '' });
    setDialogOpen(true);
  };

  const openEdit = (acc) => {
    setEditingId(acc.id);
    setForm({
      name: acc.name || '',
      type: acc.type || 'Savings',
      balance: String(acc.balance ?? 0),
    });
    setDialogOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (readOnly) return;
    const name = form.name.trim();
    if (!name) {
      toast.error('Please enter an account name.');
      return;
    }
    const balance = Number(form.balance) || 0;
    if (editingId) {
      setAccounts((prev) =>
        prev.map((a) => (a.id === editingId ? { ...a, name, type: form.type, balance } : a))
      );
      toast.success(`Updated ${name}`);
    } else {
      const id = `acc-${Date.now()}`;
      setAccounts((prev) => [...prev, { id, name, type: form.type, balance }]);
      toast.success(`Added ${name}`);
    }
    setDialogOpen(false);
  };

  const handleDelete = (acc) => {
    if (!canUpdate || readOnly) return;
    setAccounts((prev) => prev.filter((a) => a.id !== acc.id));
    setConfirmDeleteId(null);
    toast.success(`Removed ${acc.name}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">Accounts</h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            Manage bank balances, digital wallets, and investment holdings
          </p>
        </div>
        {canWrite && !readOnly && (
          <Button onClick={openCreate} className="w-full sm:w-auto">
            <Plus className="h-4 w-4" />
            Add Account
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label="Total Holdings"
          value={formatPeso(totals.total, fakeMode)}
          subtext={`${accounts.length} active accounts`}
          tone="positive"
        />
        <KpiCard
          label="Liquid Cash"
          value={formatPeso(totals.liquid, fakeMode)}
          subtext="Checking, savings & digital"
          tone="info"
        />
        <KpiCard
          label="Investments"
          value={formatPeso(totals.investments, fakeMode)}
          subtext={
            totals.total > 0
              ? `${((totals.investments / totals.total) * 100).toFixed(1)}% of portfolio`
              : '0% of portfolio'
          }
        />
        <KpiCard
          label="Digital Wallets"
          value={formatPeso(totals.digital, fakeMode)}
          subtext="Instant liquidity"
        />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Allocation by Account Type</CardTitle>
          <CardDescription>Proportional split across all holdings</CardDescription>
        </CardHeader>
        <CardContent>
          <CategoryBar segments={segments} masked={fakeMode} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="gap-3 pb-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="overflow-x-auto no-scrollbar">
              <Tabs value={filterType} onValueChange={setFilterType}>
                <TabsList>
                  <TabsTrigger value="All">All ({accounts.length})</TabsTrigger>
                  {ACCOUNT_TYPES.map((type) => (
                    <TabsTrigger key={type} value={type}>
                      {type}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1 md:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search accounts..."
                  className="pl-9"
                />
              </div>
              <PageSizeSelect
                pageSize={accountsPagination.pageSize}
                onPageSizeChange={accountsPagination.setPageSize}
                options={accountsPagination.pageSizeOptions}
                className="shrink-0"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {filtered.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No matching accounts"
              description={
                search || filterType !== 'All'
                  ? 'Try clearing your search or switching the category filter.'
                  : 'Add your first bank, digital wallet, or investment account.'
              }
              action={
                search || filterType !== 'All' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch('');
                      setFilterType('All');
                    }}
                  >
                    Reset Filters
                  </Button>
                ) : (
                  canWrite && !readOnly && (
                    <Button size="sm" onClick={openCreate}>
                      <Plus className="h-4 w-4" />
                      Add Account
                    </Button>
                  )
                )
              }
            />
          ) : (
            <>
              <TableActiveControlsBar table={accountsTable} className="mb-3 rounded-lg border border-border" />
              {accountsTable.displayRows.length === 0 ? (
                <EmptyState
                  icon={Wallet}
                  title="No accounts match your column filters"
                  description="Clear or adjust active column filters to see all accounts."
                  action={
                    <Button variant="outline" size="sm" onClick={accountsTable.clearAllFilters}>
                      Clear Column Filters
                    </Button>
                  }
                />
              ) : (
              <>
              {/* Desktop High-Density Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {canReorderAccounts && <TableDragHead />}
                      {accountColumns.map((col) => (
                        <SortableFilterableHead key={col.key} col={col} table={accountsTable} />
                      ))}
                      {canUpdate && !readOnly && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {accountsPagination.visibleItems.map((acc, pageIdx) => {
                      const share = totals.total > 0 ? (((Number(acc.balance) || 0) / totals.total) * 100).toFixed(1) : '0.0';
                      const isConfirming = confirmDeleteId === acc.id;
                      const visiblePos = (accountsPagination.page - 1) * accountsPagination.pageSize + pageIdx;
                      const dragInfo = accountsTable.getRowDragProps(acc, visiblePos);
                      return (
                        <TableRow key={acc.id} {...dragInfo.rowProps} className={getDragRowClassName(dragInfo)}>
                          {canReorderAccounts && <TableDragCell handleProps={dragInfo.handleProps} />}
                          <TableCell className="font-medium">{acc.name}</TableCell>
                          <TableCell className="text-muted-foreground text-xs">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="h-2 w-2 rounded-xs"
                                style={{ backgroundColor: TYPE_COLORS[acc.type] || 'var(--chart-2)' }}
                              />
                              {acc.type || 'Savings'}
                            </span>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                            {share}%
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold tabular-nums">
                            {formatPeso(acc.balance, fakeMode)}
                          </TableCell>
                          {canUpdate && !readOnly && (
                            <TableCell className="text-right">
                              <div className="inline-flex items-center justify-end gap-1">
                                {isConfirming ? (
                                  <>
                                    <Button variant="destructiveSolid" size="xs" onClick={() => handleDelete(acc)}>
                                      <Check className="h-3.5 w-3.5" />
                                      Confirm
                                    </Button>
                                    <Button variant="ghost" size="iconSm" onClick={() => setConfirmDeleteId(null)} aria-label="Cancel">
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                ) : (
                                  <>
                                    <Button variant="ghost" size="xs" onClick={() => openEdit(acc)}>
                                      <Pencil className="h-3.5 w-3.5" />
                                      Edit
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="iconSm"
                                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                      onClick={() => setConfirmDeleteId(acc.id)}
                                      aria-label={`Delete ${acc.name}`}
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

              {/* Mobile iPhone 15 / 15 Pro Max Tap Rows */}
              <div className="md:hidden divide-y divide-border">
                {accountsPagination.visibleItems.map((acc) => {
                  const share = totals.total > 0 ? (((Number(acc.balance) || 0) / totals.total) * 100).toFixed(1) : '0.0';
                  const isConfirming = confirmDeleteId === acc.id;
                  return (
                    <div key={acc.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-foreground truncate">{acc.name}</div>
                          <div className="mt-0.5 text-xs text-muted-foreground">
                            {acc.type || 'Savings'} · {share}% of total
                          </div>
                        </div>
                        <div className="font-mono text-base font-semibold text-foreground tabular-nums shrink-0">
                          {formatPeso(acc.balance, fakeMode)}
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
                                onClick={() => handleDelete(acc)}
                              >
                                Confirm Remove
                              </Button>
                              <Button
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
                                variant="outline"
                                size="sm"
                                className="flex-1"
                                onClick={() => openEdit(acc)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Update Balance
                              </Button>
                              <Button
                                variant="destructive"
                                size="icon"
                                aria-label={`Delete ${acc.name}`}
                                onClick={() => setConfirmDeleteId(acc.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <DataPagination pagination={accountsPagination} itemLabel="accounts" />
              </>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Account Responsive Dialog / Mobile Bottom Sheet */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Account' : 'Add New Account'}</DialogTitle>
            <DialogDescription>
              Update your account details and current balance in Philippine Pesos.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="acc-name">Account Name</Label>
              <Input
                id="acc-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. BPI Savings, Maya Wallet, Pag-IBIG MP2"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="acc-type">Account Type</Label>
                <NativeSelect
                  id="acc-type"
                  value={form.type}
                  onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                >
                  {ACCOUNT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-balance">Current Balance (₱)</Label>
                <Input
                  id="acc-balance"
                  type="number"
                  step="any"
                  value={form.balance}
                  onChange={(e) => setForm((f) => ({ ...f, balance: e.target.value }))}
                  placeholder="0"
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="w-full sm:w-auto">
                Cancel
              </Button>
              <Button type="submit" className="w-full sm:w-auto">
                {editingId ? 'Save Changes' : 'Create Account'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
