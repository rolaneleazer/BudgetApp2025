import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Plus,
  CreditCard,
  Pencil,
  Trash2,
  Check,
  X,
  DollarSign,
  Layers,
  CalendarCheck,
  Receipt,
  ArrowUpRight,
  CalendarClock,
} from 'lucide-react';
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
import {
  Progress,
  EmptyState,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/primitives';
import {
  MONTH_NAMES,
  applyCardChargeDeltaToBudget,
  applyCardChargeDeltaToDebts,
  buildStatementCutoffPresets,
  cn,
  computeCardStatementTotals,
  formatPeso,
  formatStatementCutoffLabel,
  getCardBudgetPlan,
  getNextMonthKey,
  makeDefaultMonthData,
  makeDefaultPeriod,
  makeKey,
  normalizeCardStatementTx,
  resolveCardBillingAmount,
  upsertCardIntoBudgetPeriod,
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
  const [cardForm, setCardForm] = useState({
    name: '',
    balance: '',
    limit: '',
    apr: '3.5',
    minPayment: '',
    includeInBudget: false,
    budgetPeriodKey: '20th',
    billingMode: 'statement',
    manualAmount: '',
    syncToCurrentMonth: false,
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [budgetPlanCard, setBudgetPlanCard] = useState(null);
  const [budgetPlanForm, setBudgetPlanForm] = useState({
    included: true,
    periodKey: '20th',
    billingMode: 'statement',
    manualAmount: '',
    syncToCurrentMonth: true,
  });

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

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const curMonthKey = makeKey(now.getFullYear(), now.getMonth());
  const curMonthShort = `${(MONTH_NAMES[now.getMonth()] || 'Jan').slice(0, 3)} ${now.getFullYear()}`;

  const [chargeDialogOpen, setChargeDialogOpen] = useState(false);
  const [editingChargeTx, setEditingChargeTx] = useState(null);
  const [chargeForm, setChargeForm] = useState({
    cardId: debts[0]?.id || '',
    description: '',
    amount: '',
    date: todayStr,
    note: '',
    billingCycle: 'current',
    billingMonthKey: curMonthKey,
    billingPeriod: '20th',
    syncToBudget: true,
  });
  const [stmtCycleFilter, setStmtCycleFilter] = useState('all');
  const [stmtCardFilter, setStmtCardFilter] = useState('all');
  const [confirmDeleteChargeId, setConfirmDeleteChargeId] = useState(null);

  const instPlans = budgetData?.installmentPlans || [];
  const ccHistory = budgetData?.ccHistory || [];

  const statementCharges = useMemo(() => {
    return (Array.isArray(ccHistory) ? ccHistory : [])
      .filter((tx) => tx && tx.type !== 'payment')
      .map((tx) => {
        const norm = normalizeCardStatementTx(tx, curMonthKey);
        const matchedCard =
          debts.find((d) => d.id === norm.cardId) ||
          debts.find(
            (d) =>
              String(d.name || '').trim().toLowerCase() ===
              String(norm.cardName || '').trim().toLowerCase()
          );
        const isChristmas =
          norm.type === 'christmas_charge' || Boolean(norm.linkedChristmasItemId);
        return {
          ...norm,
          cardName: norm.cardName || matchedCard?.name || 'Credit Card',
          sourceLabel: isChristmas ? 'Christmas' : 'Card Charge',
          cycleLabel: norm.billingCycle === 'future' ? 'Future' : 'Current',
          statementSortKey: `${norm.billingMonthKey || '0000-00'}-${norm.billingPeriod === '5th' ? '1' : '2'}`,
        };
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.timestamp || '').localeCompare(a.timestamp || ''));
  }, [ccHistory, curMonthKey, debts]);

  const filteredStatementCharges = useMemo(() => {
    return statementCharges.filter((tx) => {
      if (stmtCycleFilter !== 'all' && tx.billingCycle !== stmtCycleFilter) return false;
      if (stmtCardFilter !== 'all' && tx.cardId !== stmtCardFilter) return false;
      return true;
    });
  }, [statementCharges, stmtCycleFilter, stmtCardFilter]);

  const statementColumns = useMemo(
    () => [
      { key: 'date', label: 'Date', type: 'date', getValue: (tx) => tx.date || '' },
      { key: 'cardName', label: 'Card', type: 'select', getValue: (tx) => tx.cardName || '' },
      { key: 'description', label: 'Description', type: 'text', getValue: (tx) => tx.description || '' },
      { key: 'cycleLabel', label: 'Cycle', type: 'select', getValue: (tx) => tx.cycleLabel },
      {
        key: 'statementLabel',
        label: 'Statement',
        type: 'select',
        getValue: (tx) => tx.statementLabel,
        getSortValue: (tx) => tx.statementSortKey,
      },
      { key: 'sourceLabel', label: 'Source', type: 'select', getValue: (tx) => tx.sourceLabel },
      { key: 'amount', label: 'Amount', type: 'number', align: 'right', getValue: (tx) => tx.amount },
    ],
    []
  );

  const canReorderStatements = Boolean(canUpdate && !readOnly && filteredStatementCharges.length > 1);

  const statementTable = useInteractiveTable({
    tableId: 'debts-statements-table',
    rows: filteredStatementCharges,
    columns: statementColumns,
    getRowId: (tx) => String(tx.id),
    manualOrderIds: budgetData?.tableOrders?.['debts-statements-table'] || [],
    onSaveManualOrder: (ids) => {
      if (!setBudgetData) return;
      saveTableOrderToBudgetData(setBudgetData, 'debts-statements-table', ids);
      toast.success('Statement order saved', { id: 'stmt-order-saved' });
    },
    canReorder: canReorderStatements,
  });

  const debtsPagination = usePaginatedList(debts, {
    defaultPageSize: 20,
    resetKey: activeTab,
  });
  const instPagination = usePaginatedList(instPlans, {
    defaultPageSize: 20,
    resetKey: activeTab,
  });
  const stmtPagination = usePaginatedList(statementTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${activeTab}-${stmtCycleFilter}-${stmtCardFilter}-${statementTable.sortState?.key || ''}-${statementTable.sortState?.dir || ''}`,
  });
  const activePagination =
    activeTab === 'cards'
      ? debtsPagination
      : activeTab === 'installments'
        ? instPagination
        : stmtPagination;

  const cardMetricsById = useMemo(() => {
    const map = new Map();
    debts.forEach((card) => {
      map.set(card.id, computeCardStatementTotals(card, ccHistory, instPlans));
    });
    return map;
  }, [debts, ccHistory, instPlans]);

  const totals = useMemo(() => {
    const owed = debts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
    const limit = debts.reduce((s, d) => s + (Number(d.limit) || 0), 0);
    const minPay = debts.reduce((s, d) => s + (Number(d.minPayment) || 0), 0);
    const futureUnbilled = statementCharges
      .filter((tx) => tx.billingCycle === 'future')
      .reduce((s, tx) => s + tx.amount, 0);
    const futureCount = statementCharges.filter((tx) => tx.billingCycle === 'future').length;
    const currentLogged = statementCharges
      .filter((tx) => tx.billingCycle !== 'future')
      .reduce((s, tx) => s + tx.amount, 0);
    const instRemaining = instPlans.reduce((s, p) => {
      const total = Number(p.total) || 0;
      const months = Math.max(1, Number(p.months) || 12);
      const paid = Number(p.paidMonths) || 0;
      const monthly = Number(p.customMonthly) > 0 ? Number(p.customMonthly) : total / months;
      return s + Math.max(0, total - paid * monthly);
    }, 0);
    const effectiveUsed = owed + futureUnbilled + instRemaining;
    const available = Math.max(0, limit - effectiveUsed);
    const utilization = limit > 0 ? Math.min(100, (effectiveUsed / limit) * 100) : 0;
    return {
      owed,
      limit,
      minPay,
      futureUnbilled,
      futureCount,
      currentLogged,
      instRemaining,
      effectiveUsed,
      available,
      utilization,
    };
  }, [debts, instPlans, statementCharges]);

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
    setCardForm({
      name: '',
      balance: '',
      limit: '',
      apr: '3.5',
      minPayment: '',
      includeInBudget: true,
      budgetPeriodKey: '20th',
      billingMode: 'statement',
      manualAmount: '',
      syncToCurrentMonth: false,
    });
    setCardDialogOpen(true);
  };

  const openEditCard = (card) => {
    const plan = getCardBudgetPlan(card);
    setEditingCardId(card.id);
    setCardForm({
      name: card.name || '',
      balance: String(card.balance ?? 0),
      limit: String(card.limit ?? 0),
      apr: String(card.apr ?? 0),
      minPayment: String(card.minPayment ?? 0),
      includeInBudget: plan.included,
      budgetPeriodKey: plan.periodKey,
      billingMode: plan.billingMode,
      manualAmount: plan.manualAmount > 0 ? String(plan.manualAmount) : '',
      syncToCurrentMonth: false,
    });
    setCardDialogOpen(true);
  };

  const openBudgetPlanModal = (card) => {
    const plan = getCardBudgetPlan(card);
    const billing = resolveCardBillingAmount(card, instPlans);
    setBudgetPlanCard(card);
    setBudgetPlanForm({
      included: plan.included ? true : true,
      periodKey: plan.periodKey,
      billingMode: plan.billingMode,
      manualAmount:
        plan.manualAmount > 0
          ? String(plan.manualAmount)
          : String(billing.statement || billing.minimum || ''),
      syncToCurrentMonth: true,
    });
  };

  const syncCardToCurrentMonthBudget = (cardObj, prevPeriodKey = null) => {
    if (!setBudgetData) return { actionTaken: 'unchanged', amount: 0 };
    const plan = getCardBudgetPlan(cardObj);
    let outcome = { actionTaken: 'unchanged', amount: 0 };
    setBudgetData((prev) => {
      const md = prev[curMonthKey] || makeDefaultMonthData(false);
      let next5 = md['5th'] || makeDefaultPeriod(false);
      let next20 = md['20th'] || makeDefaultPeriod(false);

      if (!plan.included) {
        const targetP = prevPeriodKey || plan.periodKey;
        if (targetP === '5th') {
          const r = upsertCardIntoBudgetPeriod(next5, cardObj, instPlans, 'remove');
          next5 = r.nextPeriodData;
          outcome = r;
        } else {
          const r = upsertCardIntoBudgetPeriod(next20, cardObj, instPlans, 'remove');
          next20 = r.nextPeriodData;
          outcome = r;
        }
      } else {
        if (prevPeriodKey && prevPeriodKey !== plan.periodKey) {
          if (prevPeriodKey === '5th') {
            next5 = upsertCardIntoBudgetPeriod(next5, cardObj, instPlans, 'remove').nextPeriodData;
          } else {
            next20 = upsertCardIntoBudgetPeriod(next20, cardObj, instPlans, 'remove').nextPeriodData;
          }
        }
        if (plan.periodKey === '5th') {
          const r = upsertCardIntoBudgetPeriod(next5, cardObj, instPlans, 'upsert');
          next5 = r.nextPeriodData;
          outcome = r;
        } else {
          const r = upsertCardIntoBudgetPeriod(next20, cardObj, instPlans, 'upsert');
          next20 = r.nextPeriodData;
          outcome = r;
        }
      }

      return {
        ...prev,
        [curMonthKey]: {
          ...md,
          '5th': next5,
          '20th': next20,
        },
      };
    });
    return outcome;
  };

  const handleSaveCard = (e) => {
    e.preventDefault();
    if (readOnly) return;
    const name = cardForm.name.trim();
    if (!name) {
      toast.error('Please enter a card or loan name.');
      return;
    }
    const existing = editingCardId ? debts.find((d) => d.id === editingCardId) : null;
    const prevPlan = existing ? getCardBudgetPlan(existing) : null;
    const nextBudgetPlan = {
      included: Boolean(cardForm.includeInBudget),
      periodKey: cardForm.budgetPeriodKey === '5th' ? '5th' : '20th',
      billingMode: cardForm.billingMode || 'statement',
      manualAmount: Math.max(0, Number(cardForm.manualAmount) || 0),
    };
    const payload = {
      name,
      balance: Math.max(0, Number(cardForm.balance) || 0),
      limit: Math.max(0, Number(cardForm.limit) || 0),
      apr: Math.max(0, Number(cardForm.apr) || 0),
      minPayment: Math.max(0, Number(cardForm.minPayment) || 0),
      budgetPlan: nextBudgetPlan,
    };

    const nextCardId = editingCardId || `d-${Date.now()}`;
    const fullCard = { ...(existing || {}), id: nextCardId, ...payload };

    if (editingCardId) {
      setDebts((prev) => prev.map((d) => (d.id === editingCardId ? fullCard : d)));
    } else {
      setDebts((prev) => [...prev, fullCard]);
    }

    let syncSuffix = '';
    if (cardForm.syncToCurrentMonth) {
      const billing = resolveCardBillingAmount(fullCard, instPlans);
      syncCardToCurrentMonthBudget(fullCard, prevPlan?.periodKey);
      syncSuffix = nextBudgetPlan.included
        ? ` · Synced ${formatPeso(billing.resolvedAmount, fakeMode)} to ${curMonthShort} (${nextBudgetPlan.periodKey})`
        : ` · Removed from ${curMonthShort}`;
    }

    toast.success(`${editingCardId ? 'Updated' : 'Added'} ${name}${syncSuffix}`);
    setCardDialogOpen(false);
  };

  const handleSaveBudgetPlan = (e) => {
    e.preventDefault();
    if (!budgetPlanCard || readOnly || !canUpdate) return;
    const prevPlan = getCardBudgetPlan(budgetPlanCard);
    const nextBudgetPlan = {
      included: Boolean(budgetPlanForm.included),
      periodKey: budgetPlanForm.periodKey === '5th' ? '5th' : '20th',
      billingMode: budgetPlanForm.billingMode || 'statement',
      manualAmount: Math.max(0, Number(budgetPlanForm.manualAmount) || 0),
    };
    const updatedCard = { ...budgetPlanCard, budgetPlan: nextBudgetPlan };

    setDebts((prev) => prev.map((d) => (d.id === budgetPlanCard.id ? updatedCard : d)));

    const billing = resolveCardBillingAmount(updatedCard, instPlans);
    let syncMsg = '';
    if (budgetPlanForm.syncToCurrentMonth) {
      syncCardToCurrentMonthBudget(updatedCard, prevPlan.periodKey);
      syncMsg = nextBudgetPlan.included
        ? ` · Synced ${formatPeso(billing.resolvedAmount, fakeMode)} to ${curMonthShort} (${nextBudgetPlan.periodKey})`
        : ` · Removed from ${curMonthShort}`;
    }

    toast.success(
      nextBudgetPlan.included
        ? `${budgetPlanCard.name} set to ${nextBudgetPlan.periodKey} Payday · ${billing.modeLabel}${syncMsg}`
        : `Excluded ${budgetPlanCard.name} from Monthly Budget${syncMsg}`
    );
    setBudgetPlanCard(null);
  };

  const includedCardsCount = useMemo(
    () => debts.filter((d) => getCardBudgetPlan(d).included).length,
    [debts]
  );

  const budgetPlanPreview = useMemo(() => {
    if (!budgetPlanCard) return null;
    return resolveCardBillingAmount(
      budgetPlanCard,
      instPlans,
      budgetPlanForm.billingMode,
      budgetPlanForm.manualAmount
    );
  }, [budgetPlanCard, instPlans, budgetPlanForm.billingMode, budgetPlanForm.manualAmount]);

  const cardFormBillingPreview = useMemo(() => {
    const tempCard = {
      id: editingCardId || '',
      name: cardForm.name,
      balance: Number(cardForm.balance) || 0,
      minPayment: Number(cardForm.minPayment) || 0,
    };
    return resolveCardBillingAmount(
      tempCard,
      instPlans,
      cardForm.billingMode,
      cardForm.manualAmount
    );
  }, [editingCardId, cardForm.name, cardForm.balance, cardForm.minPayment, cardForm.billingMode, cardForm.manualAmount, instPlans]);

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

  const openLogChargeModal = (card = null, txToEdit = null) => {
    if (txToEdit) {
      const norm = normalizeCardStatementTx(txToEdit, curMonthKey);
      setEditingChargeTx(norm);
      setChargeForm({
        cardId: norm.cardId || card?.id || debts[0]?.id || '',
        description: norm.description || '',
        amount: String(norm.amount || ''),
        date: norm.date || todayStr,
        note: norm.note || '',
        billingCycle: norm.billingCycle,
        billingMonthKey: norm.billingMonthKey || curMonthKey,
        billingPeriod: norm.billingPeriod || '20th',
        syncToBudget: norm.syncToBudget || norm.syncedBudgetAmount > 0,
      });
      setChargeDialogOpen(true);
      return;
    }

    const targetCard = card || debts[0] || null;
    const plan = getCardBudgetPlan(targetCard || {});
    setEditingChargeTx(null);
    setChargeForm({
      cardId: targetCard?.id || '',
      description: '',
      amount: '',
      date: todayStr,
      note: '',
      billingCycle: 'current',
      billingMonthKey: curMonthKey,
      billingPeriod: plan.periodKey,
      syncToBudget: true,
    });
    setChargeDialogOpen(true);
  };

  const selectedChargeCard = useMemo(
    () => debts.find((d) => d.id === chargeForm.cardId) || debts[0] || null,
    [debts, chargeForm.cardId]
  );

  const chargePresets = useMemo(
    () => buildStatementCutoffPresets(selectedChargeCard || {}, curMonthKey),
    [selectedChargeCard, curMonthKey]
  );

  const chargePreview = useMemo(() => {
    if (!selectedChargeCard) return null;
    const amt = Math.max(0, Number(chargeForm.amount) || 0);
    const metrics =
      cardMetricsById.get(selectedChargeCard.id) ||
      computeCardStatementTotals(selectedChargeCard, ccHistory, instPlans);
    const isSameCardEdit = Boolean(editingChargeTx && editingChargeTx.cardId === selectedChargeCard.id);
    const prevBalContribution = isSameCardEdit ? editingChargeTx.syncedCardBalanceAmount || 0 : 0;
    const prevFutureContribution =
      isSameCardEdit && editingChargeTx.billingCycle === 'future' ? editingChargeTx.amount || 0 : 0;

    const nextBalance =
      chargeForm.billingCycle === 'current'
        ? Math.max(0, metrics.currentBalance - prevBalContribution + amt)
        : Math.max(0, metrics.currentBalance - prevBalContribution);
    const nextFuture =
      chargeForm.billingCycle === 'future'
        ? Math.max(0, metrics.futureUnbilled - prevFutureContribution + amt)
        : Math.max(0, metrics.futureUnbilled - prevFutureContribution);
    const nextUsed = nextBalance + nextFuture + metrics.installmentsRemaining;
    const nextAvailable = Math.max(0, metrics.limit - nextUsed);

    return {
      amt,
      currentBalance: metrics.currentBalance,
      nextBalance,
      currentFuture: metrics.futureUnbilled,
      nextFuture,
      currentAvailable: metrics.availableCredit,
      nextAvailable,
      statementLabel: formatStatementCutoffLabel(
        chargeForm.billingMonthKey,
        chargeForm.billingPeriod
      ),
    };
  }, [
    selectedChargeCard,
    chargeForm.amount,
    chargeForm.billingCycle,
    chargeForm.billingMonthKey,
    chargeForm.billingPeriod,
    cardMetricsById,
    ccHistory,
    instPlans,
    editingChargeTx,
  ]);

  const handleSaveCharge = (e) => {
    e.preventDefault();
    if (readOnly || (!canWrite && !editingChargeTx) || (!canUpdate && editingChargeTx)) return;

    const card = debts.find((d) => d.id === chargeForm.cardId);
    const desc = chargeForm.description.trim();
    const amt = Math.round(Math.max(0, Number(chargeForm.amount) || 0) * 100) / 100;

    if (!card) {
      toast.error('Please select a credit card.');
      return;
    }
    if (!desc) {
      toast.error('Please enter a merchant or charge description.');
      return;
    }
    if (amt <= 0) {
      toast.error('Please enter a valid charge amount.');
      return;
    }

    const billingCycle = chargeForm.billingCycle === 'future' ? 'future' : 'current';
    const billingMonthKey = chargeForm.billingMonthKey || curMonthKey;
    const billingPeriod = chargeForm.billingPeriod === '5th' ? '5th' : '20th';
    const syncToBudget = Boolean(chargeForm.syncToBudget);
    const txId = editingChargeTx?.id || `cc-${Date.now()}`;

    const draftTx = {
      ...(editingChargeTx || {}),
      id: txId,
      cardId: card.id,
      cardName: card.name,
      description: desc,
      amount: amt,
      date: chargeForm.date || todayStr,
      note: chargeForm.note.trim(),
      type: editingChargeTx?.type || 'charge',
      billingCycle,
      billingMonthKey,
      billingPeriod,
      syncToBudget,
      timestamp: editingChargeTx?.timestamp || new Date().toISOString(),
    };

    const { nextDebts, syncedCardBalanceAmount } = applyCardChargeDeltaToDebts(
      debts,
      editingChargeTx,
      draftTx
    );
    setDebts(nextDebts);

    if (setBudgetData) {
      setBudgetData((prev) => {
        const {
          nextBudgetData,
          syncedBudgetMonthKey,
          syncedBudgetPeriod,
          syncedBudgetAmount,
        } = applyCardChargeDeltaToBudget(prev, editingChargeTx, draftTx, card);

        const finalTx = {
          ...draftTx,
          syncedCardBalanceAmount,
          syncedBudgetMonthKey,
          syncedBudgetPeriod,
          syncedBudgetAmount,
        };

        const existingHistory = Array.isArray(nextBudgetData.ccHistory)
          ? nextBudgetData.ccHistory
          : [];
        const nextHistory = editingChargeTx
          ? existingHistory.map((row) => (row.id === txId ? finalTx : row))
          : [finalTx, ...existingHistory];

        // Keep linked Christmas item statement metadata in sync if edited from Debt Manager
        let updatedBd = {
          ...nextBudgetData,
          ccHistory: nextHistory,
        };
        if (
          finalTx.linkedChristmasItemId &&
          finalTx.linkedChristmasMonthKey &&
          updatedBd[finalTx.linkedChristmasMonthKey]?.christmas?.items
        ) {
          const xMk = finalTx.linkedChristmasMonthKey;
          const xMd = updatedBd[xMk];
          updatedBd = {
            ...updatedBd,
            [xMk]: {
              ...xMd,
              christmas: {
                ...xMd.christmas,
                items: xMd.christmas.items.map((it) =>
                  it.id === finalTx.linkedChristmasItemId
                    ? {
                        ...it,
                        cardId: card.id,
                        cardName: card.name,
                        cardBillingCycle: billingCycle,
                        cardBillingMonthKey: billingMonthKey,
                        cardBillingPeriod: billingPeriod,
                        cardSync: {
                          ...(it.cardSync || {}),
                          syncedCardId: card.id,
                          cardName: card.name,
                          syncedCardAmount: amt,
                          syncedCardBalanceAmount,
                          billingCycle,
                          billingMonthKey,
                          billingPeriod,
                          syncToBudget,
                          syncedBudgetMonthKey,
                          syncedBudgetPeriod,
                          syncedBudgetAmount,
                          ccTxId: txId,
                        },
                      }
                    : it
                ),
              },
            },
          };
        }

        return updatedBd;
      });
    }

    const stmtLabel = formatStatementCutoffLabel(billingMonthKey, billingPeriod);
    toast.success(
      `${editingChargeTx ? 'Updated' : 'Logged'} ${formatPeso(amt, fakeMode)} ${billingCycle === 'future' ? 'future' : 'current'} charge on ${card.name} (${stmtLabel})${syncToBudget ? ' · Budget synced' : ''}`
    );
    setChargeDialogOpen(false);
    setEditingChargeTx(null);
  };

  const handlePromoteFutureCharge = (tx) => {
    if (readOnly || !canUpdate || !tx || tx.billingCycle !== 'future') return;
    const promotedTx = {
      ...tx,
      billingCycle: 'current',
      postedAt: new Date().toISOString(),
    };
    const { nextDebts, syncedCardBalanceAmount } = applyCardChargeDeltaToDebts(
      debts,
      tx,
      promotedTx
    );
    setDebts(nextDebts);

    if (setBudgetData) {
      setBudgetData((prev) => {
        const nextHistory = (prev.ccHistory || []).map((row) =>
          row.id === tx.id
            ? {
                ...row,
                billingCycle: 'current',
                syncedCardBalanceAmount,
                postedAt: promotedTx.postedAt,
              }
            : row
        );
        let nextBd = { ...prev, ccHistory: nextHistory };
        if (
          tx.linkedChristmasItemId &&
          tx.linkedChristmasMonthKey &&
          nextBd[tx.linkedChristmasMonthKey]?.christmas?.items
        ) {
          const xMk = tx.linkedChristmasMonthKey;
          const xMd = nextBd[xMk];
          nextBd = {
            ...nextBd,
            [xMk]: {
              ...xMd,
              christmas: {
                ...xMd.christmas,
                items: xMd.christmas.items.map((it) =>
                  it.id === tx.linkedChristmasItemId
                    ? {
                        ...it,
                        cardBillingCycle: 'current',
                        cardSync: {
                          ...(it.cardSync || {}),
                          billingCycle: 'current',
                          syncedCardBalanceAmount,
                        },
                      }
                    : it
                ),
              },
            },
          };
        }
        return nextBd;
      });
    }

    toast.success(
      `Posted ${formatPeso(tx.amount, fakeMode)} to ${tx.cardName} current statement`
    );
  };

  const handleDeleteCharge = (tx) => {
    if (readOnly || !canUpdate || !tx) return;
    const { nextDebts } = applyCardChargeDeltaToDebts(debts, tx, null);
    setDebts(nextDebts);

    if (setBudgetData) {
      setBudgetData((prev) => {
        const { nextBudgetData } = applyCardChargeDeltaToBudget(prev, tx, null, {
          name: tx.cardName,
        });
        return {
          ...nextBudgetData,
          ccHistory: (nextBudgetData.ccHistory || []).filter((row) => row.id !== tx.id),
        };
      });
    }
    setConfirmDeleteChargeId(null);
    toast.success(`Removed ${tx.description} and reversed card & budget impact`);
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
            {debts.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => openLogChargeModal(debts[0])} className="whitespace-nowrap">
                <Receipt className="h-3.5 w-3.5" />
                Log Charge
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setInstDialogOpen(true)} className="whitespace-nowrap">
              <Layers className="h-3.5 w-3.5" />
              Add Installment
            </Button>
            <Button size="sm" onClick={openAddCard} className="whitespace-nowrap">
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
          subtext={
            totals.futureUnbilled > 0
              ? `Future ${formatPeso(totals.futureUnbilled, fakeMode)} · ${debts.length} cards`
              : `${debts.length} cards · ${includedCardsCount} in Monthly Budget`
          }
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
          subtext={
            totals.futureUnbilled > 0
              ? 'After balances, future & installments'
              : 'After installments & balances'
          }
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
          <TabsList className="w-full sm:w-auto overflow-x-auto">
            <TabsTrigger value="cards" className="whitespace-nowrap">
              Cards &amp; Loans ({debts.length})
            </TabsTrigger>
            <TabsTrigger value="statements" className="whitespace-nowrap">
              Statements ({statementCharges.length})
            </TabsTrigger>
            <TabsTrigger value="installments" className="whitespace-nowrap">
              Installments ({instPlans.length})
            </TabsTrigger>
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
                const metrics =
                  cardMetricsById.get(card.id) ||
                  computeCardStatementTotals(card, ccHistory, instPlans);
                const bal = metrics.currentBalance;
                const lim = metrics.limit;
                const util = metrics.utilizationPct;
                const isConfirming = confirmDeleteId === card.id;
                const plan = getCardBudgetPlan(card);
                const billing = resolveCardBillingAmount(card, instPlans);
                const curMonthExpenses = budgetData?.[curMonthKey]?.[plan.periodKey]?.expenses || [];
                const inCurrentMonth = curMonthExpenses.some(
                  (e) =>
                    e.linkedDebtId === card.id ||
                    String(e.name || '').trim().toLowerCase() === String(card.name || '').trim().toLowerCase()
                );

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
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="font-mono text-2xl font-semibold text-foreground tabular-nums">
                            {formatPeso(bal, fakeMode)}
                          </div>
                          {lim > 0 && (
                            <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                              Avail {formatPeso(metrics.availableCredit, fakeMode)}
                            </span>
                          )}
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

                      {/* Future Statement Unbilled Summary Line (Unboxed) */}
                      {metrics.futureUnbilled > 0 && (
                        <div className="border-t border-border/70 pt-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="inline-flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400 truncate max-w-full">
                              <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                Future statement{metrics.futureCount > 1 ? 's' : ''} ({metrics.futureCount})
                              </span>
                            </div>
                            {metrics.nextFutureLabel && (
                              <div className="text-[11px] text-muted-foreground truncate">
                                Next: {metrics.nextFutureLabel} · Limit reserved
                              </div>
                            )}
                          </div>
                          <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400 shrink-0">
                            {formatPeso(metrics.futureUnbilled, fakeMode)}
                          </span>
                        </div>
                      )}

                      {/* Monthly Budget Plan Status Line (Unboxed, Zero-Pill) */}
                      <div className="border-t border-border/70 pt-2.5 flex items-center justify-between gap-2 text-xs">
                        {plan.included ? (
                          <>
                            <div className="min-w-0">
                              <div className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400 truncate max-w-full">
                                <CalendarCheck className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">
                                  In Budget · {plan.periodKey} · {billing.modeShortLabel}
                                </span>
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {inCurrentMonth
                                  ? `Active in ${curMonthShort} & Master Template`
                                  : `Included in Master Template`}
                              </div>
                            </div>
                            <span className="font-mono font-semibold tabular-nums text-foreground shrink-0">
                              {formatPeso(billing.resolvedAmount, fakeMode)}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-muted-foreground">Not in Monthly Budget</span>
                            {canUpdate && !readOnly && (
                              <button
                                type="button"
                                onClick={() => openBudgetPlanModal(card)}
                                className="text-xs font-medium text-primary hover:underline cursor-pointer shrink-0"
                              >
                                Include
                              </button>
                            )}
                          </>
                        )}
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
                          <div className="space-y-2">
                            <div className="grid grid-cols-2 gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                className="w-full whitespace-nowrap"
                                onClick={() => openLogChargeModal(card)}
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                Log Charge
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="w-full whitespace-nowrap"
                                onClick={() => {
                                  setPayDialogCard(card);
                                  setPayAmount(String(card.minPayment || ''));
                                  setPayFromAccountId('none');
                                }}
                              >
                                <DollarSign className="h-3.5 w-3.5" />
                                Log Payment
                              </Button>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              className={cn(
                                'w-full whitespace-nowrap',
                                plan.included && 'border-emerald-500/35 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300'
                              )}
                              onClick={() => openBudgetPlanModal(card)}
                            >
                              <CalendarCheck className="h-3.5 w-3.5" />
                              Budget Plan
                            </Button>
                          </div>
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

        <TabsContent value="statements">
          <Card>
            <CardHeader className="pb-3 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <CardTitle>Credit Card Statement Ledger</CardTitle>
                  <CardDescription>
                    Current Logged {formatPeso(totals.currentLogged, fakeMode)} · Future Unbilled{' '}
                    {formatPeso(totals.futureUnbilled, fakeMode)} ({totals.futureCount})
                  </CardDescription>
                </div>
                {canWrite && !readOnly && debts.length > 0 && (
                  <Button
                    size="sm"
                    onClick={() => openLogChargeModal(debts[0])}
                    className="whitespace-nowrap shrink-0"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    Log Card Charge
                  </Button>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5 w-full sm:w-auto">
                  {[
                    { key: 'all', label: `All (${statementCharges.length})` },
                    {
                      key: 'current',
                      label: `Current (${statementCharges.filter((t) => t.billingCycle !== 'future').length})`,
                    },
                    { key: 'future', label: `Future (${totals.futureCount})` },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setStmtCycleFilter(opt.key)}
                      className={cn(
                        'flex-1 sm:flex-none rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                        stmtCycleFilter === opt.key
                          ? 'bg-card text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <NativeSelect
                  value={stmtCardFilter}
                  onChange={(e) => setStmtCardFilter(e.target.value)}
                  className="sm:w-48 h-8 text-xs"
                  aria-label="Filter statements by card"
                >
                  <option value="all">All Cards</option>
                  {debts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <TableActiveControlsBar table={statementTable} />

              {statementTable.displayRows.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Receipt}
                    title="No statement charges logged"
                    description="Log a credit card purchase to your Current Statement or schedule it for a Future Statement (e.g. Jan 20th)."
                    action={
                      canWrite && !readOnly && debts.length > 0 && (
                        <Button size="sm" onClick={() => openLogChargeModal(debts[0])}>
                          <Receipt className="h-4 w-4" />
                          Log Card Charge
                        </Button>
                      )
                    }
                  />
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden sm:block overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {canReorderStatements && <TableDragHead />}
                          <SortableFilterableHead col={statementColumns[0]} table={statementTable} />
                          <SortableFilterableHead col={statementColumns[1]} table={statementTable} />
                          <SortableFilterableHead col={statementColumns[2]} table={statementTable} />
                          <SortableFilterableHead col={statementColumns[3]} table={statementTable} />
                          <SortableFilterableHead col={statementColumns[4]} table={statementTable} />
                          <SortableFilterableHead col={statementColumns[5]} table={statementTable} />
                          <SortableFilterableHead col={statementColumns[6]} table={statementTable} />
                          {canUpdate && !readOnly && (
                            <TableHead className="text-right whitespace-nowrap">Actions</TableHead>
                          )}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {stmtPagination.visibleItems.map((tx, pageIdx) => {
                          const globalIdx = (stmtPagination.page - 1) * stmtPagination.pageSize + pageIdx;
                          const dragInfo = statementTable.getRowDragProps(tx, globalIdx);
                          const isFuture = tx.billingCycle === 'future';
                          const isConfirmingDel = confirmDeleteChargeId === tx.id;
                          return (
                            <TableRow
                              key={tx.id}
                              {...dragInfo.rowProps}
                              className={getDragRowClassName(dragInfo)}
                            >
                              {canReorderStatements && (
                                <TableDragCell handleProps={dragInfo.handleProps} />
                              )}
                              <TableCell className="font-mono text-xs tabular-nums text-muted-foreground whitespace-nowrap">
                                {tx.date || '—'}
                              </TableCell>
                              <TableCell className="text-xs font-medium text-foreground whitespace-nowrap">
                                {tx.cardName}
                              </TableCell>
                              <TableCell className="max-w-[240px]">
                                <div className="text-xs font-medium text-foreground truncate">
                                  {tx.description}
                                </div>
                                {(tx.note || tx.syncedBudgetAmount > 0) && (
                                  <div className="text-[11px] text-muted-foreground truncate">
                                    {[
                                      tx.note,
                                      tx.syncedBudgetAmount > 0
                                        ? `Budget synced (${formatStatementCutoffLabel(tx.syncedBudgetMonthKey, tx.syncedBudgetPeriod)})`
                                        : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                <span
                                  className={cn(
                                    'text-xs font-medium',
                                    isFuture
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                  )}
                                >
                                  {tx.cycleLabel}
                                </span>
                              </TableCell>
                              <TableCell className="font-mono text-xs tabular-nums text-foreground whitespace-nowrap">
                                {tx.statementLabel}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                {tx.sourceLabel}
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs font-semibold tabular-nums text-foreground whitespace-nowrap">
                                {formatPeso(tx.amount, fakeMode)}
                              </TableCell>
                              {canUpdate && !readOnly && (
                                <TableCell className="text-right whitespace-nowrap">
                                  {isConfirmingDel ? (
                                    <div className="inline-flex items-center justify-end gap-1">
                                      <Button
                                        variant="destructiveSolid"
                                        size="xs"
                                        onClick={() => handleDeleteCharge(tx)}
                                      >
                                        <Check className="h-3 w-3" />
                                        Delete
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="xs"
                                        onClick={() => setConfirmDeleteChargeId(null)}
                                      >
                                        <X className="h-3 w-3" />
                                      </Button>
                                    </div>
                                  ) : (
                                    <div className="inline-flex items-center justify-end gap-1">
                                      {isFuture && (
                                        <Button
                                          variant="outline"
                                          size="xs"
                                          onClick={() => handlePromoteFutureCharge(tx)}
                                          title="Move into current statement balance"
                                          className="whitespace-nowrap"
                                        >
                                          <ArrowUpRight className="h-3 w-3" />
                                          Post
                                        </Button>
                                      )}
                                      <Button
                                        variant="ghost"
                                        size="iconSm"
                                        onClick={() => openLogChargeModal(null, tx)}
                                        aria-label={`Edit ${tx.description}`}
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="iconSm"
                                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                        onClick={() => setConfirmDeleteChargeId(tx.id)}
                                        aria-label={`Delete ${tx.description}`}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  )}
                                </TableCell>
                              )}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Mobile Compact List */}
                  <div className="sm:hidden divide-y divide-border">
                    {stmtPagination.visibleItems.map((tx) => {
                      const isFuture = tx.billingCycle === 'future';
                      const isConfirmingDel = confirmDeleteChargeId === tx.id;
                      return (
                        <div key={tx.id} className="p-3.5 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-foreground truncate">
                                {tx.description}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {tx.cardName} · {tx.date || '—'} · {tx.sourceLabel}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono text-sm font-semibold tabular-nums text-foreground">
                                {formatPeso(tx.amount, fakeMode)}
                              </div>
                              <div
                                className={cn(
                                  'text-[11px] font-medium',
                                  isFuture
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                )}
                              >
                                {tx.cycleLabel} · {tx.statementLabel}
                              </div>
                            </div>
                          </div>
                          {canUpdate && !readOnly && (
                            <div className="flex items-center justify-end gap-1.5 pt-1">
                              {isConfirmingDel ? (
                                <>
                                  <Button
                                    variant="destructiveSolid"
                                    size="xs"
                                    onClick={() => handleDeleteCharge(tx)}
                                  >
                                    Confirm Delete
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="xs"
                                    onClick={() => setConfirmDeleteChargeId(null)}
                                  >
                                    Cancel
                                  </Button>
                                </>
                              ) : (
                                <>
                                  {isFuture && (
                                    <Button
                                      variant="outline"
                                      size="xs"
                                      onClick={() => handlePromoteFutureCharge(tx)}
                                    >
                                      <ArrowUpRight className="h-3 w-3" />
                                      Post to Current
                                    </Button>
                                  )}
                                  <Button
                                    variant="outline"
                                    size="xs"
                                    onClick={() => openLogChargeModal(null, tx)}
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="iconSm"
                                    className="text-destructive"
                                    onClick={() => setConfirmDeleteChargeId(tx.id)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="px-4 py-3 border-t border-border">
                    <DataPagination pagination={stmtPagination} itemLabel="charges" />
                  </div>
                </>
              )}
            </CardContent>
          </Card>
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
                  inputMode="decimal"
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
                  inputMode="decimal"
                  step="any"
                  value={cardForm.minPayment}
                  onChange={(e) => setCardForm((f) => ({ ...f, minPayment: e.target.value }))}
                  placeholder="0"
                />
              </div>
            </div>

            {/* Monthly Budget Inclusion & Billing Basis */}
            <div className="rounded-lg border border-border bg-secondary/25 p-3.5 space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <CalendarCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Include in Monthly Budget &amp; Master Template
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Automatically pulls the latest selected billing amount into Monthly Budget
                  </div>
                </div>
                <Switch
                  checked={cardForm.includeInBudget}
                  onCheckedChange={(checked) =>
                    setCardForm((f) => ({ ...f, includeInBudget: checked }))
                  }
                />
              </label>

              {cardForm.includeInBudget && (
                <div className="space-y-3 border-t border-border/70 pt-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="debt-budget-cutoff" className="text-[11px] text-muted-foreground">
                        Payday Cutoff
                      </Label>
                      <NativeSelect
                        id="debt-budget-cutoff"
                        value={cardForm.budgetPeriodKey}
                        onChange={(e) =>
                          setCardForm((f) => ({ ...f, budgetPeriodKey: e.target.value === '5th' ? '5th' : '20th' }))
                        }
                      >
                        <option value="5th">5th Payday</option>
                        <option value="20th">20th Payday</option>
                      </NativeSelect>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="debt-billing-mode" className="text-[11px] text-muted-foreground">
                        Billing Amount Source
                      </Label>
                      <NativeSelect
                        id="debt-billing-mode"
                        value={cardForm.billingMode}
                        onChange={(e) =>
                          setCardForm((f) => ({ ...f, billingMode: e.target.value }))
                        }
                      >
                        <option value="statement">
                          Statement Balance ({formatPeso(cardFormBillingPreview.statement, fakeMode)})
                        </option>
                        <option value="minimum">
                          Minimum Due ({formatPeso(cardFormBillingPreview.minimum, fakeMode)})
                        </option>
                        <option value="installments">
                          Active Installments ({formatPeso(cardFormBillingPreview.installments, fakeMode)})
                        </option>
                        <option value="manual">Manual Amount</option>
                      </NativeSelect>
                    </div>
                  </div>

                  {cardForm.billingMode === 'manual' && (
                    <div className="space-y-1">
                      <Label htmlFor="debt-manual-amt" className="text-[11px] text-muted-foreground">
                        Manual Monthly Budget Amount (₱)
                      </Label>
                      <Input
                        id="debt-manual-amt"
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        value={cardForm.manualAmount}
                        onChange={(e) =>
                          setCardForm((f) => ({ ...f, manualAmount: e.target.value }))
                        }
                        placeholder="0"
                        className="font-mono tabular-nums"
                      />
                    </div>
                  )}

                  <label className="flex items-center justify-between gap-2 text-xs cursor-pointer select-none">
                    <span className="text-muted-foreground">
                      Also sync <strong className="font-mono tabular-nums text-foreground">{formatPeso(cardFormBillingPreview.resolvedAmount, fakeMode)}</strong> to {curMonthShort} ({cardForm.budgetPeriodKey}) now
                    </span>
                    <Switch
                      checked={cardForm.syncToCurrentMonth}
                      onCheckedChange={(checked) =>
                        setCardForm((f) => ({ ...f, syncToCurrentMonth: checked }))
                      }
                    />
                  </label>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setCardDialogOpen(false)} className="w-full sm:w-auto">Cancel</Button>
              <Button type="submit" className="w-full sm:w-auto">{editingCardId ? 'Save Changes' : 'Add Card'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dedicated Card Monthly Budget Plan Sheet / Modal */}
      <Dialog open={Boolean(budgetPlanCard)} onOpenChange={(open) => !open && setBudgetPlanCard(null)}>
        <DialogContent className="p-0 pb-0 pt-2.5 sm:p-0 sm:max-w-[560px] max-h-[90dvh] sm:max-h-[86vh] flex flex-col overflow-hidden">
          <DialogHeader className="px-4 sm:px-6 pt-1 pb-3.5 sm:pt-5 sm:pb-4 mb-0 border-b border-border shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">Monthly Budget Plan — {budgetPlanCard?.name}</span>
            </DialogTitle>
            <DialogDescription>
              Choose how this credit card flows into your Monthly Budget and Master Template.
            </DialogDescription>
          </DialogHeader>

          {budgetPlanCard && budgetPlanPreview && (
            <form onSubmit={handleSaveBudgetPlan} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
                {/* Live Reference Figures */}
                <div className="grid grid-cols-3 divide-x divide-border rounded-lg border border-border bg-secondary/25 text-center">
                  <div className="p-3">
                    <div className="text-[11px] text-muted-foreground">Statement</div>
                    <div className="mt-0.5 font-mono text-xs sm:text-sm font-semibold tabular-nums text-foreground">
                      {formatPeso(budgetPlanPreview.statement, fakeMode)}
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] text-muted-foreground">Minimum Due</div>
                    <div className="mt-0.5 font-mono text-xs sm:text-sm font-semibold tabular-nums text-foreground">
                      {formatPeso(budgetPlanPreview.minimum, fakeMode)}
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] text-muted-foreground">Installments</div>
                    <div className="mt-0.5 font-mono text-xs sm:text-sm font-semibold tabular-nums text-foreground">
                      {formatPeso(budgetPlanPreview.installments, fakeMode)}
                    </div>
                  </div>
                </div>

                {/* Master Toggle */}
                <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/25 px-3.5 py-3 cursor-pointer select-none">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-foreground">
                      Include in Monthly Budget
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {budgetPlanForm.included
                        ? 'Appears in your Master Template and pulls the latest amount each month.'
                        : 'Card is tracked here only and excluded from your Monthly Budget template.'}
                    </div>
                  </div>
                  <Switch
                    checked={budgetPlanForm.included}
                    onCheckedChange={(checked) =>
                      setBudgetPlanForm((f) => ({ ...f, included: checked }))
                    }
                  />
                </label>

                {budgetPlanForm.included && (
                  <>
                    {/* Payday Cutoff Segmented Control */}
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold text-foreground">Target Payday Cutoff</Label>
                      <div className="grid grid-cols-2 gap-2">
                        {['5th', '20th'].map((pKey) => {
                          const active = budgetPlanForm.periodKey === pKey;
                          return (
                            <button
                              key={pKey}
                              type="button"
                              onClick={() => setBudgetPlanForm((f) => ({ ...f, periodKey: pKey }))}
                              className={cn(
                                'min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer',
                                active
                                  ? 'border-primary bg-primary/10 text-foreground'
                                  : 'border-border bg-background text-muted-foreground hover:text-foreground'
                              )}
                            >
                              {pKey} Payday
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 4-Option Billing Basis Grid */}
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold text-foreground">Billing Amount Source</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {[
                          {
                            key: 'statement',
                            title: 'Statement Balance',
                            sub: 'Latest full card balance',
                            val: formatPeso(budgetPlanPreview.statement, fakeMode),
                          },
                          {
                            key: 'minimum',
                            title: 'Minimum Due',
                            sub: 'Latest monthly minimum',
                            val: formatPeso(budgetPlanPreview.minimum, fakeMode),
                          },
                          {
                            key: 'installments',
                            title: 'Active Installments',
                            sub:
                              budgetPlanPreview.installmentCount > 0
                                ? `${budgetPlanPreview.installmentCount} active ${budgetPlanPreview.installmentCount === 1 ? 'plan' : 'plans'}`
                                : 'No active installments',
                            val: formatPeso(budgetPlanPreview.installments, fakeMode),
                          },
                          {
                            key: 'manual',
                            title: 'Manual Amount',
                            sub: 'Fixed custom peso input',
                            val: formatPeso(budgetPlanPreview.manual, fakeMode),
                          },
                        ].map((opt) => {
                          const active = budgetPlanForm.billingMode === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => setBudgetPlanForm((f) => ({ ...f, billingMode: opt.key }))}
                              className={cn(
                                'rounded-lg border p-3 text-left transition-colors cursor-pointer min-h-[60px]',
                                active
                                  ? 'border-primary bg-primary/10'
                                  : 'border-border bg-background hover:bg-secondary/30'
                              )}
                            >
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-xs font-semibold text-foreground">{opt.title}</span>
                                <span className="font-mono text-xs font-semibold tabular-nums text-foreground shrink-0">
                                  {opt.val}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-muted-foreground">{opt.sub}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {budgetPlanForm.billingMode === 'manual' && (
                      <div className="space-y-1.5">
                        <Label htmlFor="bp-manual-amount">Manual Monthly Amount</Label>
                        <div className="relative">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground"
                          >
                            ₱
                          </span>
                          <Input
                            id="bp-manual-amount"
                            type="number"
                            inputMode="decimal"
                            step="any"
                            min="0"
                            value={budgetPlanForm.manualAmount}
                            onChange={(e) =>
                              setBudgetPlanForm((f) => ({ ...f, manualAmount: e.target.value }))
                            }
                            className="pl-7 font-mono tabular-nums"
                            required
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Instant Current Month Sync Switch */}
                <label className="flex items-start justify-between gap-3 rounded-lg border border-border bg-secondary/25 px-3.5 py-3 text-xs cursor-pointer select-none">
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground">
                      {budgetPlanForm.included
                        ? `Also update ${curMonthShort} (${budgetPlanForm.periodKey} Payday) now`
                        : `Also remove from ${curMonthShort} budget`}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      {budgetPlanForm.included
                        ? `Sets ${budgetPlanCard.name} to ${formatPeso(budgetPlanPreview.resolvedAmount, fakeMode)} in this month's budget immediately.`
                        : `Removes ${budgetPlanCard.name} from this month's budget while keeping your card balance intact.`}
                    </div>
                  </div>
                  <Switch
                    checked={budgetPlanForm.syncToCurrentMonth}
                    onCheckedChange={(checked) =>
                      setBudgetPlanForm((f) => ({ ...f, syncToCurrentMonth: checked }))
                    }
                    className="mt-0.5 shrink-0"
                  />
                </label>
              </div>

              <div className="shrink-0 border-t border-border bg-card px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4">
                <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setBudgetPlanCard(null)}
                    className="w-full sm:w-auto order-2 sm:order-1"
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="w-full sm:w-auto order-1 sm:order-2">
                    Save Budget Plan
                  </Button>
                </div>
              </div>
            </form>
          )}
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

      {/* Log / Edit Credit Card Statement Charge Dialog */}
      <Dialog
        open={chargeDialogOpen}
        onOpenChange={(open) => {
          setChargeDialogOpen(open);
          if (!open) setEditingChargeTx(null);
        }}
      >
        <DialogContent className="p-0 pb-0 pt-2.5 sm:p-0 sm:max-w-[560px] max-h-[90dvh] sm:max-h-[88vh] flex flex-col overflow-hidden">
          <DialogHeader className="px-4 sm:px-6 pt-1 pb-3.5 sm:pt-5 sm:pb-4 mb-0 border-b border-border shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-primary shrink-0" />
              <span>{editingChargeTx ? 'Edit Card Charge' : 'Log Credit Card Charge'}</span>
            </DialogTitle>
            <DialogDescription>
              Assign this purchase to the Current Statement or schedule it into a Future Statement (e.g. next Jan 20th).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveCharge} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cc-charge-card">Credit Card</Label>
                  <NativeSelect
                    id="cc-charge-card"
                    value={chargeForm.cardId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const nextCard = debts.find((d) => d.id === nextId);
                      const plan = getCardBudgetPlan(nextCard || {});
                      setChargeForm((f) => ({
                        ...f,
                        cardId: nextId,
                        billingPeriod: editingChargeTx ? f.billingPeriod : plan.periodKey,
                      }));
                    }}
                  >
                    {debts.map((d) => {
                      const m = cardMetricsById.get(d.id);
                      return (
                        <option key={d.id} value={d.id}>
                          {d.name} · Avail {formatPeso(m?.availableCredit ?? 0, fakeMode)}
                        </option>
                      );
                    })}
                  </NativeSelect>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cc-charge-amount">Amount (₱)</Label>
                  <Input
                    id="cc-charge-amount"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0.01"
                    value={chargeForm.amount}
                    onChange={(e) => setChargeForm((f) => ({ ...f, amount: e.target.value }))}
                    placeholder="0"
                    className="font-mono tabular-nums"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cc-charge-desc">Merchant / Description</Label>
                  <Input
                    id="cc-charge-desc"
                    value={chargeForm.description}
                    onChange={(e) => setChargeForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="e.g. Shopee, Groceries, Flight"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cc-charge-date">Purchase Date</Label>
                  <Input
                    id="cc-charge-date"
                    type="date"
                    value={chargeForm.date}
                    onChange={(e) => setChargeForm((f) => ({ ...f, date: e.target.value }))}
                  />
                </div>
              </div>

              {/* Billing Statement Cycle Selector */}
              <div className="rounded-lg border border-border bg-secondary/25 p-3.5 space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-foreground">Billing Statement Cycle</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      {
                        key: 'current',
                        title: 'Current Statement',
                        sub: 'Adds to card balance now',
                      },
                      {
                        key: 'future',
                        title: 'Future Statement',
                        sub: 'Reserves limit · bills next cycle',
                      },
                    ].map((opt) => {
                      const active = chargeForm.billingCycle === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setChargeForm((f) => {
                              const nextMonth =
                                opt.key === 'future' && f.billingMonthKey === curMonthKey
                                  ? getNextMonthKey(curMonthKey, 1)
                                  : opt.key === 'current'
                                    ? curMonthKey
                                    : f.billingMonthKey;
                              return {
                                ...f,
                                billingCycle: opt.key,
                                billingMonthKey: nextMonth,
                              };
                            });
                          }}
                          className={cn(
                            'rounded-lg border p-2.5 text-left transition-colors cursor-pointer',
                            active
                              ? 'border-primary bg-primary/10'
                              : 'border-border bg-background hover:bg-secondary/30'
                          )}
                        >
                          <div className="text-xs font-semibold text-foreground">{opt.title}</div>
                          <div className="text-[11px] text-muted-foreground">{opt.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Presets */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-muted-foreground">Quick Statement Presets</div>
                  <div className="flex flex-wrap gap-1.5">
                    {chargePresets.map((preset) => {
                      const isMatch =
                        chargeForm.billingCycle === preset.billingCycle &&
                        chargeForm.billingMonthKey === preset.billingMonthKey &&
                        chargeForm.billingPeriod === preset.billingPeriod;
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() =>
                            setChargeForm((f) => ({
                              ...f,
                              billingCycle: preset.billingCycle,
                              billingMonthKey: preset.billingMonthKey,
                              billingPeriod: preset.billingPeriod,
                            }))
                          }
                          className={cn(
                            'rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer',
                            isMatch
                              ? 'border-primary bg-primary/10 text-foreground'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {preset.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Target Month & Payday Cutoff */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <Label htmlFor="cc-charge-month" className="text-[11px] text-muted-foreground">
                      Statement Month
                    </Label>
                    <Input
                      id="cc-charge-month"
                      type="month"
                      value={chargeForm.billingMonthKey}
                      onChange={(e) =>
                        setChargeForm((f) => ({
                          ...f,
                          billingMonthKey: e.target.value || curMonthKey,
                        }))
                      }
                      className="font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Payday Cutoff</Label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {['5th', '20th'].map((pKey) => (
                        <button
                          key={pKey}
                          type="button"
                          onClick={() => setChargeForm((f) => ({ ...f, billingPeriod: pKey }))}
                          className={cn(
                            'h-9 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                            chargeForm.billingPeriod === pKey
                              ? 'border-primary bg-primary/10 text-foreground'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {pKey} Payday
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="flex items-start justify-between gap-3 border-t border-border/70 pt-3 text-xs cursor-pointer select-none">
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground">
                      Sync to target Monthly Budget ({formatStatementCutoffLabel(chargeForm.billingMonthKey, chargeForm.billingPeriod)})
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      Adds this charge to {selectedChargeCard?.name || 'the card'}&apos;s bill in that statement&apos;s payday cutoff automatically.
                    </div>
                  </div>
                  <Switch
                    checked={chargeForm.syncToBudget}
                    onCheckedChange={(checked) =>
                      setChargeForm((f) => ({ ...f, syncToBudget: checked }))
                    }
                    className="mt-0.5 shrink-0"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cc-charge-note">Note (Optional)</Label>
                <Input
                  id="cc-charge-note"
                  value={chargeForm.note}
                  onChange={(e) => setChargeForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder="Receipt ref, store, or reminder"
                />
              </div>

              {/* Live Impact Preview */}
              {chargePreview && selectedChargeCard && (
                <div className="rounded-lg border border-border bg-secondary/20 p-3 space-y-1.5 text-xs">
                  <div className="font-semibold text-foreground">Live Statement &amp; Credit Impact</div>
                  <div className="flex items-center justify-between gap-2 text-muted-foreground">
                    <span>Current Statement Balance</span>
                    <span className="font-mono tabular-nums text-foreground">
                      {formatPeso(chargePreview.currentBalance, fakeMode)} →{' '}
                      <strong className="text-foreground">
                        {formatPeso(chargePreview.nextBalance, fakeMode)}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-muted-foreground">
                    <span>Future Unbilled ({selectedChargeCard.name})</span>
                    <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {formatPeso(chargePreview.currentFuture, fakeMode)} →{' '}
                      <strong>{formatPeso(chargePreview.nextFuture, fakeMode)}</strong>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-muted-foreground">
                    <span>Available Credit</span>
                    <span className="font-mono tabular-nums text-foreground">
                      {formatPeso(chargePreview.currentAvailable, fakeMode)} →{' '}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        {formatPeso(chargePreview.nextAvailable, fakeMode)}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="shrink-0 border-t border-border bg-card px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4">
              <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setChargeDialogOpen(false);
                    setEditingChargeTx(null);
                  }}
                  className="w-full sm:w-auto order-2 sm:order-1"
                >
                  Cancel
                </Button>
                <Button type="submit" className="w-full sm:w-auto order-1 sm:order-2">
                  {editingChargeTx ? 'Save Charge Changes' : 'Log Charge'}
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
