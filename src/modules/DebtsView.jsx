import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Plus, CreditCard, Pencil, Trash2, Check, X, DollarSign, Layers } from 'lucide-react';
import { KpiCard, CategoryBar } from '@/components/tremor/AnalyticsKit';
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
import { Progress, EmptyState } from '@/components/ui/primitives';
import { cn, formatPeso } from '@/lib/utils';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { DataPagination, PageSizeSelect } from '@/components/ui/data-pagination';

const CARD_COLORS = ['var(--chart-5)', 'var(--chart-4)', 'var(--chart-3)', 'var(--chart-2)', 'var(--chart-1)'];

export default function DebtsView({
  debts = [],
  setDebts,
  accounts = [],
  setAccounts = () => {},
  budgetData = {},
  setBudgetData,
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  canUpdate = true,
}) {
  const [activeTab, setActiveTab] = useState('cards');
  const [cardDialogOpen, setCardDialogOpen] = useState(false);
  const [editingCardId, setEditingCardId] = useState(null);
  const [cardForm, setCardForm] = useState({ name: '', balance: '', limit: '', apr: '3.5', minPayment: '' });
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [payDialogCard, setPayDialogCard] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payFromAccountId, setPayFromAccountId] = useState('none');

  const [instDialogOpen, setInstDialogOpen] = useState(false);
  const [instForm, setInstForm] = useState({
    cardId: debts[0]?.id || '',
    item: '',
    total: '',
    months: '12',
    customMonthly: '',
  });

  const instPlans = budgetData?.installmentPlans || [];
  const debtsPagination = usePaginatedList(debts, {
    defaultPageSize: 10,
    resetKey: activeTab,
  });
  const instPagination = usePaginatedList(instPlans, {
    defaultPageSize: 10,
    resetKey: activeTab,
  });
  const activePagination = activeTab === 'cards' ? debtsPagination : instPagination;

  const totals = useMemo(() => {
    const owed = debts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
    const limit = debts.reduce((s, d) => s + (Number(d.limit) || 0), 0);
    const minPay = debts.reduce((s, d) => s + (Number(d.minPayment) || 0), 0);
    const instRemaining = instPlans.reduce((s, p) => {
      const total = Number(p.total) || 0;
      const months = Math.max(1, Number(p.months) || 12);
      const paid = Number(p.paidMonths) || 0;
      const monthly = Number(p.customMonthly) > 0 ? Number(p.customMonthly) : total / months;
      return s + Math.max(0, total - paid * monthly);
    }, 0);
    const effectiveUsed = owed + instRemaining;
    const available = Math.max(0, limit - effectiveUsed);
    const utilization = limit > 0 ? Math.min(100, (effectiveUsed / limit) * 100) : 0;
    return { owed, limit, minPay, instRemaining, effectiveUsed, available, utilization };
  }, [debts, instPlans]);

  const segments = useMemo(() => {
    return debts
      .filter((d) => (Number(d.balance) || 0) > 0)
      .map((d, i) => ({
        label: d.name,
        value: Number(d.balance) || 0,
        color: CARD_COLORS[i % CARD_COLORS.length],
      }));
  }, [debts]);

  const openAddCard = () => {
    setEditingCardId(null);
    setCardForm({ name: '', balance: '', limit: '', apr: '3.5', minPayment: '' });
    setCardDialogOpen(true);
  };

  const openEditCard = (card) => {
    setEditingCardId(card.id);
    setCardForm({
      name: card.name || '',
      balance: String(card.balance ?? 0),
      limit: String(card.limit ?? 0),
      apr: String(card.apr ?? 0),
      minPayment: String(card.minPayment ?? 0),
    });
    setCardDialogOpen(true);
  };

  const handleSaveCard = (e) => {
    e.preventDefault();
    if (readOnly) return;
    const name = cardForm.name.trim();
    if (!name) {
      toast.error('Please enter a card or loan name.');
      return;
    }
    const payload = {
      name,
      balance: Math.max(0, Number(cardForm.balance) || 0),
      limit: Math.max(0, Number(cardForm.limit) || 0),
      apr: Math.max(0, Number(cardForm.apr) || 0),
      minPayment: Math.max(0, Number(cardForm.minPayment) || 0),
    };
    if (editingCardId) {
      setDebts((prev) => prev.map((d) => (d.id === editingCardId ? { ...d, ...payload } : d)));
      toast.success(`Updated ${name}`);
    } else {
      setDebts((prev) => [...prev, { id: `d-${Date.now()}`, ...payload }]);
      toast.success(`Added ${name}`);
    }
    setCardDialogOpen(false);
  };

  const handleLogPayment = (e) => {
    e.preventDefault();
    if (!payDialogCard || readOnly || !canUpdate) return;
    const amt = Number(payAmount) || 0;
    if (amt <= 0) {
      toast.error('Enter a valid payment amount.');
      return;
    }

    setDebts((prev) =>
      prev.map((d) =>
        d.id === payDialogCard.id ? { ...d, balance: Math.max(0, (Number(d.balance) || 0) - amt) } : d
      )
    );

    if (payFromAccountId && payFromAccountId !== 'none') {
      const acc = accounts.find((a) => a.id === payFromAccountId);
      setAccounts((prev) =>
        prev.map((a) => (a.id === payFromAccountId ? { ...a, balance: (Number(a.balance) || 0) - amt } : a))
      );
      if (acc) {
        const today = new Date().toISOString().slice(0, 10);
        setBudgetData((prev) => ({
          ...prev,
          debitHistory: [
            {
              id: `deb-pay-${Date.now()}`,
              accountId: acc.id,
              accountName: acc.name,
              amount: amt,
              description: `Debt Payment: ${payDialogCard.name}`,
              date: today,
              period: new Date().getDate() <= 15 ? '5th' : '20th',
              isCredit: false,
              excludeFromBudget: true,
              timestamp: new Date().toISOString(),
            },
            ...(prev.debitHistory || []),
          ],
        }));
      }
    }

    toast.success(`Logged ${formatPeso(amt)} payment to ${payDialogCard.name}`);
    setPayDialogCard(null);
    setPayAmount('');
    setPayFromAccountId('none');
  };

  const handleAddInstallment = (e) => {
    e.preventDefault();
    if (readOnly || !canWrite) return;
    const item = instForm.item.trim();
    const total = Number(instForm.total) || 0;
    const months = Math.max(1, Number(instForm.months) || 12);
    if (!item || total <= 0) {
      toast.error('Enter an item name and valid total amount.');
      return;
    }
    const card = debts.find((d) => d.id === instForm.cardId) || debts[0];
    const plan = {
      id: `inst-${Date.now()}`,
      cardId: card?.id || '',
      cardName: card?.name || 'General Card',
      item,
      total,
      months,
      startMonth: new Date().toISOString().slice(0, 7),
      paidMonths: 0,
      customMonthly: Number(instForm.customMonthly) || 0,
      payments: [],
    };
    setBudgetData((prev) => ({
      ...prev,
      installmentPlans: [plan, ...(prev.installmentPlans || [])],
    }));
    toast.success(`Added installment plan: ${item}`);
    setInstDialogOpen(false);
    setInstForm({ cardId: debts[0]?.id || '', item: '', total: '', months: '12', customMonthly: '' });
  };

  const incrementInstallmentPaid = (plan) => {
    if (readOnly || !canUpdate) return;
    const nextPaid = Math.min(Number(plan.months) || 12, (Number(plan.paidMonths) || 0) + 1);
    setBudgetData((prev) => ({
      ...prev,
      installmentPlans: (prev.installmentPlans || []).map((p) =>
        p.id === plan.id ? { ...p, paidMonths: nextPaid } : p
      ),
    }));
    toast.success(`Marked month ${nextPaid}/${plan.months} paid for ${plan.item}`);
  };

  const deleteInstallment = (planId) => {
    if (readOnly || !canUpdate) return;
    setBudgetData((prev) => ({
      ...prev,
      installmentPlans: (prev.installmentPlans || []).filter((p) => p.id !== planId),
    }));
    toast.success('Installment plan removed');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
            Debts &amp; Credit Cards
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            Monitor balances, credit utilization, monthly minimums, and installment plans
          </p>
        </div>
        {canWrite && !readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setInstDialogOpen(true)}>
              <Layers className="h-3.5 w-3.5" />
              Add Installment
            </Button>
            <Button size="sm" onClick={openAddCard}>
              <Plus className="h-3.5 w-3.5" />
              Add Card / Loan
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label="Statement Balances"
          value={formatPeso(totals.owed, fakeMode)}
          subtext={`${debts.length} tracked accounts`}
          tone="negative"
        />
        <KpiCard
          label="Credit Utilization"
          value={`${totals.utilization.toFixed(1)}%`}
          subtext={`Limit ${formatPeso(totals.limit, fakeMode)}`}
          tone={totals.utilization > 50 ? 'negative' : totals.utilization > 30 ? 'warning' : 'positive'}
          progress={totals.utilization}
          progressClassName={
            totals.utilization > 50
              ? 'bg-rose-500'
              : totals.utilization > 30
                ? 'bg-amber-500'
                : 'bg-emerald-500'
          }
        />
        <KpiCard
          label="Available Credit"
          value={formatPeso(totals.available, fakeMode)}
          subtext="After installments & balances"
          tone="positive"
        />
        <KpiCard
          label="Monthly Minimums"
          value={formatPeso(totals.minPay, fakeMode)}
          subtext={
            totals.instRemaining > 0
              ? `Installments rem. ${formatPeso(totals.instRemaining, fakeMode)}`
              : 'Across active cards'
          }
        />
      </div>

      {segments.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Debt Distribution</CardTitle>
            <CardDescription>Share of total balance across cards and credit lines</CardDescription>
          </CardHeader>
          <CardContent>
            <CategoryBar segments={segments} masked={fakeMode} />
          </CardContent>
        </Card>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="cards">Cards &amp; Loans ({debts.length})</TabsTrigger>
            <TabsTrigger value="installments">Installments ({instPlans.length})</TabsTrigger>
          </TabsList>
          <PageSizeSelect
            pageSize={activePagination.pageSize}
            onPageSizeChange={activePagination.setPageSize}
            options={activePagination.pageSizeOptions}
          />
        </div>

        <TabsContent value="cards">
          {debts.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="No debts tracked"
              description="Add a credit card or loan to monitor utilization and log payments."
              action={
                canWrite && !readOnly && (
                  <Button size="sm" onClick={openAddCard}>
                    <Plus className="h-4 w-4" />
                    Add Card / Loan
                  </Button>
                )
              }
            />
          ) : (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {debtsPagination.visibleItems.map((card) => {
                const bal = Number(card.balance) || 0;
                const lim = Number(card.limit) || 0;
                const util = lim > 0 ? Math.min(100, (bal / lim) * 100) : 0;
                const isConfirming = confirmDeleteId === card.id;
                return (
                  <Card key={card.id}>
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <CardTitle className="truncate">{card.name}</CardTitle>
                          <CardDescription>
                            APR {Number(card.apr || 0).toFixed(1)}% · Min {formatPeso(card.minPayment || 0, fakeMode)}/mo
                          </CardDescription>
                        </div>
                        {canUpdate && !readOnly && (
                          <div className="inline-flex items-center gap-1 shrink-0">
                            <Button variant="ghost" size="iconSm" onClick={() => openEditCard(card)} aria-label={`Edit ${card.name}`}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="iconSm"
                              className="text-destructive hover:text-destructive hover:bg-destructive/10"
                              onClick={() => setConfirmDeleteId(card.id)}
                              aria-label={`Delete ${card.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3.5">
                      <div>
                        <div className="font-mono text-2xl font-semibold text-foreground tabular-nums">
                          {formatPeso(bal, fakeMode)}
                        </div>
                        <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                          <span>Utilization</span>
                          <span className="font-mono tabular-nums">
                            {util.toFixed(1)}% of {formatPeso(lim, fakeMode)}
                          </span>
                        </div>
                        <Progress
                          value={util}
                          className="mt-1.5 h-2"
                          indicatorClassName={
                            util > 60 ? 'bg-rose-500' : util > 30 ? 'bg-amber-500' : 'bg-emerald-500'
                          }
                        />
                      </div>

                      {isConfirming ? (
                        <div className="flex items-center gap-2 pt-1">
                          <Button
                            variant="destructiveSolid"
                            size="sm"
                            className="flex-1"
                            onClick={() => {
                              setDebts((prev) => prev.filter((d) => d.id !== card.id));
                              setConfirmDeleteId(null);
                              toast.success(`Removed ${card.name}`);
                            }}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Confirm Delete
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => setConfirmDeleteId(null)}>
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : (
                        canUpdate && !readOnly && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            onClick={() => {
                              setPayDialogCard(card);
                              setPayAmount(String(card.minPayment || ''));
                              setPayFromAccountId('none');
                            }}
                          >
                            <DollarSign className="h-3.5 w-3.5" />
                            Log Payment
                          </Button>
                        )
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
            <DataPagination pagination={debtsPagination} itemLabel="cards" />
            </>
          )}
        </TabsContent>

        <TabsContent value="installments">
          {instPlans.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No installment plans"
              description="Track 0% or add-on interest monthly card installments here."
              action={
                canWrite && !readOnly && (
                  <Button size="sm" onClick={() => setInstDialogOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Add Installment
                  </Button>
                )
              }
            />
          ) : (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {instPagination.visibleItems.map((plan) => {
                const months = Math.max(1, Number(plan.months) || 12);
                const paid = Number(plan.paidMonths) || 0;
                const pct = Math.min(100, (paid / months) * 100);
                const monthly = Number(plan.customMonthly) > 0 ? Number(plan.customMonthly) : (Number(plan.total) || 0) / months;
                const remaining = Math.max(0, (Number(plan.total) || 0) - paid * monthly);
                const done = paid >= months;

                return (
                  <Card key={plan.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <CardTitle className="truncate">{plan.item}</CardTitle>
                          <CardDescription>
                            {plan.cardName || 'Card'} · {formatPeso(monthly, fakeMode)}/mo · Started {plan.startMonth || '—'}
                          </CardDescription>
                        </div>
                        {canUpdate && !readOnly && (
                          <Button
                            variant="ghost"
                            size="iconSm"
                            className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                            onClick={() => deleteInstallment(plan.id)}
                            aria-label={`Delete ${plan.item}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="text-muted-foreground">
                          Paid <strong className="text-foreground font-mono">{paid}/{months}</strong> months
                        </span>
                        <span className="font-mono font-semibold text-foreground tabular-nums">
                          {done ? 'Paid Off' : `${formatPeso(remaining, fakeMode)} left`}
                        </span>
                      </div>
                      <Progress value={pct} className="h-2" />
                      {canUpdate && !readOnly && !done && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full"
                          onClick={() => incrementInstallmentPaid(plan)}
                        >
                          <Check className="h-3.5 w-3.5" />
                          Record Monthly Installment ({paid + 1}/{months})
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
            <DataPagination pagination={instPagination} itemLabel="installments" />
            </>
          )}
        </TabsContent>
      </Tabs>

      {/* Add / Edit Card Dialog */}
      <Dialog open={cardDialogOpen} onOpenChange={setCardDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingCardId ? 'Edit Card / Loan' : 'Add Credit Card or Loan'}</DialogTitle>
            <DialogDescription>Keep credit limits and monthly minimums up to date.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCard} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="debt-name">Card / Lender Name</Label>
              <Input
                id="debt-name"
                value={cardForm.name}
                onChange={(e) => setCardForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. RCBC Gold, BPI Amore, Atome"
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="debt-bal">Current Balance (₱)</Label>
                <Input
                  id="debt-bal"
                  type="number"
                  step="any"
                  value={cardForm.balance}
                  onChange={(e) => setCardForm((f) => ({ ...f, balance: e.target.value }))}
                  placeholder="0"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="debt-lim">Credit Limit (₱)</Label>
                <Input
                  id="debt-lim"
                  type="number"
                  step="any"
                  value={cardForm.limit}
                  onChange={(e) => setCardForm((f) => ({ ...f, limit: e.target.value }))}
                  placeholder="0"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="debt-apr">Monthly Interest / APR (%)</Label>
                <Input
                  id="debt-apr"
                  type="number"
                  step="0.1"
                  value={cardForm.apr}
                  onChange={(e) => setCardForm((f) => ({ ...f, apr: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="debt-min">Minimum Payment (₱)</Label>
                <Input
                  id="debt-min"
                  type="number"
                  step="any"
                  value={cardForm.minPayment}
                  onChange={(e) => setCardForm((f) => ({ ...f, minPayment: e.target.value }))}
                  placeholder="0"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCardDialogOpen(false)} className="w-full sm:w-auto">Cancel</Button>
              <Button type="submit" className="w-full sm:w-auto">{editingCardId ? 'Save Changes' : 'Add Card'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Log Payment Dialog */}
      <Dialog open={Boolean(payDialogCard)} onOpenChange={(open) => !open && setPayDialogCard(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log Payment — {payDialogCard?.name}</DialogTitle>
            <DialogDescription>
              Current balance: {formatPeso(payDialogCard?.balance || 0, fakeMode)}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleLogPayment} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pay-amt">Payment Amount (₱)</Label>
              <Input
                id="pay-amt"
                type="number"
                step="any"
                min="1"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-acc">Deduct From Bank Account (Optional)</Label>
              <NativeSelect
                id="pay-acc"
                value={payFromAccountId}
                onChange={(e) => setPayFromAccountId(e.target.value)}
              >
                <option value="none">Do not deduct from any account</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatPeso(a.balance, fakeMode)})
                  </option>
                ))}
              </NativeSelect>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPayDialogCard(null)} className="w-full sm:w-auto">Cancel</Button>
              <Button type="submit" className="w-full sm:w-auto">Apply Payment</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Installment Dialog */}
      <Dialog open={instDialogOpen} onOpenChange={setInstDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Installment Plan</DialogTitle>
            <DialogDescription>Track recurring monthly credit card installments.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddInstallment} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="inst-card">Credit Card</Label>
              <NativeSelect
                id="inst-card"
                value={instForm.cardId}
                onChange={(e) => setInstForm((f) => ({ ...f, cardId: e.target.value }))}
              >
                {debts.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inst-item">Item Description</Label>
              <Input
                id="inst-item"
                value={instForm.item}
                onChange={(e) => setInstForm((f) => ({ ...f, item: e.target.value }))}
                placeholder="e.g. iPhone 15 Pro Max, Laptop"
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="inst-total">Total Amount (₱)</Label>
                <Input
                  id="inst-total"
                  type="number"
                  step="any"
                  value={instForm.total}
                  onChange={(e) => setInstForm((f) => ({ ...f, total: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inst-months">Term (Months)</Label>
                <Input
                  id="inst-months"
                  type="number"
                  min="1"
                  value={instForm.months}
                  onChange={(e) => setInstForm((f) => ({ ...f, months: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inst-monthly">Monthly (Optional)</Label>
                <Input
                  id="inst-monthly"
                  type="number"
                  step="any"
                  value={instForm.customMonthly}
                  onChange={(e) => setInstForm((f) => ({ ...f, customMonthly: e.target.value }))}
                  placeholder="Auto"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setInstDialogOpen(false)} className="w-full sm:w-auto">Cancel</Button>
              <Button type="submit" className="w-full sm:w-auto">Add Plan</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
