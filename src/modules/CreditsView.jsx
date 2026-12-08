import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Plus, Handshake, Check, RotateCcw, Pencil, Trash2 } from 'lucide-react';
import { KpiCard } from '@/components/tremor/AnalyticsKit';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/primitives';
import { formatPeso } from '@/lib/utils';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { DataPagination, PageSizeSelect } from '@/components/ui/data-pagination';

export default function CreditsView({
  credits = [],
  setCredits,
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  canUpdate = true,
}) {
  const [view, setView] = useState('pending');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', amount: '' });

  const pending = useMemo(() => credits.filter((c) => !c.done), [credits]);
  const paid = useMemo(() => credits.filter((c) => c.done), [credits]);

  const outstandingTotal = pending.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const collectedTotal = paid.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const allTotal = outstandingTotal + collectedTotal;
  const collectionRate = allTotal > 0 ? (collectedTotal / allTotal) * 100 : 100;

  const list = view === 'pending' ? pending : paid;
  const creditsPagination = usePaginatedList(list, {
    defaultPageSize: 10,
    resetKey: view,
  });

  const openCreate = () => {
    setEditingId(null);
    setForm({ name: '', amount: '' });
    setDialogOpen(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({ name: item.name || '', amount: String(item.amount ?? 0) });
    setDialogOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (readOnly) return;
    const name = form.name.trim();
    const amount = Number(form.amount) || 0;
    if (!name) {
      toast.error('Please enter a borrower or receivable name.');
      return;
    }
    if (editingId) {
      setCredits((prev) => prev.map((c) => (c.id === editingId ? { ...c, name, amount } : c)));
      toast.success(`Updated ${name}`);
    } else {
      setCredits((prev) => [...prev, { id: Date.now(), name, amount, done: false }]);
      toast.success(`Added receivable for ${name}`);
    }
    setDialogOpen(false);
  };

  const togglePaid = (item) => {
    if (readOnly || !canUpdate) return;
    setCredits((prev) => prev.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c)));
    toast.success(item.done ? `Reopened ${item.name}` : `Marked ${item.name} as collected`);
  };

  const removeItem = (item) => {
    if (readOnly || !canUpdate) return;
    setCredits((prev) => prev.filter((c) => c.id !== item.id));
    toast.success(`Removed ${item.name}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
            Credits Owed to You
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            Track pending reimbursements, personal loans lent out, and collected payments
          </p>
        </div>
        {canWrite && !readOnly && (
          <Button onClick={openCreate} className="w-full sm:w-auto">
            <Plus className="h-4 w-4" />
            Add Receivable
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
        <KpiCard
          label="Outstanding"
          value={formatPeso(outstandingTotal, fakeMode)}
          subtext={`${pending.length} pending`}
          tone="warning"
        />
        <KpiCard
          label="Collected"
          value={formatPeso(collectedTotal, fakeMode)}
          subtext={`${paid.length} settled`}
          tone="positive"
        />
        <KpiCard
          label="Collection Rate"
          value={`${collectionRate.toFixed(0)}%`}
          subtext={`Of ${formatPeso(allTotal, fakeMode)} total`}
          progress={collectionRate}
        />
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Tabs value={view} onValueChange={setView}>
              <TabsList>
                <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
                <TabsTrigger value="paid">Collected ({paid.length})</TabsTrigger>
              </TabsList>
            </Tabs>
            <PageSizeSelect
              pageSize={creditsPagination.pageSize}
              onPageSizeChange={creditsPagination.setPageSize}
              options={creditsPagination.pageSizeOptions}
            />
          </div>
        </CardHeader>
        <CardContent>
          {list.length === 0 ? (
            <EmptyState
              icon={Handshake}
              title={view === 'pending' ? 'No pending receivables' : 'No collected history yet'}
              description={
                view === 'pending'
                  ? 'All money owed to you has been settled.'
                  : 'Items you mark as collected will appear here.'
              }
              action={
                view === 'pending' && canWrite && !readOnly && (
                  <Button size="sm" onClick={openCreate}>
                    <Plus className="h-4 w-4" />
                    Add Receivable
                  </Button>
                )
              }
            />
          ) : (
            <>
            <div className="divide-y divide-border">
              {creditsPagination.visibleItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-foreground truncate">{item.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {item.done ? 'Collected · Archived' : 'Awaiting repayment'}
                    </div>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="font-mono text-base font-semibold text-foreground tabular-nums">
                      {formatPeso(item.amount, fakeMode)}
                    </span>
                    {canUpdate && !readOnly && (
                      <div className="inline-flex items-center gap-1.5">
                        <Button variant="outline" size="sm" onClick={() => togglePaid(item)}>
                          {item.done ? <RotateCcw className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                          <span>{item.done ? 'Reopen' : 'Mark Paid'}</span>
                        </Button>
                        {!item.done && (
                          <Button variant="ghost" size="iconSm" onClick={() => openEdit(item)} aria-label={`Edit ${item.name}`}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="iconSm"
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => removeItem(item)}
                          aria-label={`Delete ${item.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <DataPagination pagination={creditsPagination} itemLabel="receivables" />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Receivable' : 'Add Receivable'}</DialogTitle>
            <DialogDescription>Record someone who owes you money or a pending reimbursement.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cred-name">Person / Description</Label>
              <Input
                id="cred-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Office travel reimbursement"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cred-amt">Amount (₱)</Label>
              <Input
                id="cred-amt"
                type="number"
                step="any"
                min="0"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                placeholder="0"
                required
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="w-full sm:w-auto">Cancel</Button>
              <Button type="submit" className="w-full sm:w-auto">{editingId ? 'Save Changes' : 'Add Receivable'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
