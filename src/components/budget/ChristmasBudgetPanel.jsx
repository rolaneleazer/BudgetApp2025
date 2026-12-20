import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Gift,
  Plus,
  Pencil,
  Trash2,
  BarChart3,
  Wallet,
  CreditCard,
  Sparkles,
  SlidersHorizontal,
  AlertTriangle,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  Checkbox,
  EmptyState,
} from '@/components/ui/primitives';
import { CategoryBar } from '@/components/tremor/AnalyticsKit';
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
import {
  CHRISTMAS_CATEGORIES,
  CHRISTMAS_FUNDING_SOURCES,
  MONTH_NAMES,
  applyCardChargeDeltaToBudget,
  applyCardChargeDeltaToDebts,
  buildStatementCutoffPresets,
  calcChristmasYearAnalytics,
  calcHolidayIncomePools,
  calcMonthChristmasSummary,
  cn,
  computeCardStatementTotals,
  evaluateBudgetLimitStatus,
  formatPeso,
  formatStatementCutoffLabel,
  getCardBudgetPlan,
  getChristmasCategoryDisplayLabel,
  getChristmasCategoryMeta,
  getChristmasFundingMeta,
  getChristmasItemEffectivePlanned,
  getChristmasItemFundingBreakdown,
  getNextMonthKey,
  reorderArray,
} from '@/lib/utils';

export default function ChristmasBudgetPanel({
  monthKey,
  year,
  monthIdx,
  monthData,
  budgetData,
  setBudgetData,
  accounts = [],
  setAccounts,
  debts = [],
  setDebts,
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  canUpdate = true,
  onOpenAnalytics,
}) {
  const [catFilter, setCatFilter] = useState('all');
  const [fundingFilter, setFundingFilter] = useState('all');
  const [onlyUnpaid, setOnlyUnpaid] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [configOpen, setConfigOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    name: '',
    category: 'gifts',
    customCategoryLabel: '',
    recipient: '',
    budget: '',
    amount: '',
    done: false,
    fundingSource: '13th_month',
    thirteenthAmount: '',
    otherIncomeAmount: '',
    salaryAmount: '',
    accountAmount: '',
    cardAmount: '',
    accountId: '',
    syncToAccount: false,
    cardId: '',
    syncToCard: true,
    cardBillingCycle: 'current',
    cardBillingMonthKey: monthKey,
    cardBillingPeriod: '20th',
    date: new Date().toISOString().slice(0, 10),
    note: '',
  });

  const accountsById = useMemo(() => {
    const map = {};
    (accounts || []).forEach((a) => {
      if (a?.id) map[a.id] = a;
    });
    return map;
  }, [accounts]);

  const debtsById = useMemo(() => {
    const map = {};
    (debts || []).forEach((d) => {
      if (d?.id) map[d.id] = d;
    });
    return map;
  }, [debts]);

  const xmas = useMemo(() => calcMonthChristmasSummary(monthData), [monthData]);
  const yearAnalytics = useMemo(
    () => calcChristmasYearAnalytics(budgetData, year).current,
    [budgetData, year]
  );

  const categorySpentByKey = useMemo(() => {
    const map = {};
    (yearAnalytics.byCategory || []).forEach((c) => {
      map[c.key] = c.actual;
    });
    return map;
  }, [yearAnalytics.byCategory]);

  const categoryPlannedByKey = useMemo(() => {
    const map = {};
    (yearAnalytics.byCategory || []).forEach((c) => {
      map[c.key] = c.planned;
    });
    return map;
  }, [yearAnalytics.byCategory]);

  const monthPools = useMemo(
    () => calcHolidayIncomePools(budgetData, year, monthIdx),
    [budgetData, year, monthIdx]
  );
  const yearPools = useMemo(
    () => calcHolidayIncomePools(budgetData, year, null),
    [budgetData, year]
  );

  // Use month pools when available; surface year pool context if 13th month was logged in an adjacent month
  const activeThirteenthPool =
    monthPools.thirteenthPool > 0 ? monthPools.thirteenthPool : yearPools.thirteenthPool;
  const activeOtherPool =
    monthPools.otherIncomePool > 0 ? monthPools.otherIncomePool : yearPools.otherIncomePool;
  const usingYearThirteenthPool =
    monthPools.thirteenthPool === 0 && yearPools.thirteenthPool > 0;
  const usingYearOtherPool =
    monthPools.otherIncomePool === 0 && yearPools.otherIncomePool > 0;

  const thirteenthRemaining = activeThirteenthPool - xmas.thirteenthSpent;
  const otherRemaining = activeOtherPool - xmas.otherIncomeSpent;

  const filteredItems = useMemo(() => {
    return xmas.items.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (fundingFilter !== 'all' && item.fundingSource !== fundingFilter) return false;
      if (onlyUnpaid && item.done) return false;
      return true;
    });
  }, [xmas.items, catFilter, fundingFilter, onlyUnpaid]);

  const xmasTableColumns = useMemo(
    () => [
      {
        key: 'done',
        label: 'Paid',
        type: 'boolean',
        getValue: (item) => Boolean(item.done),
        getFilterLabel: (item) => (item.done ? 'Paid' : 'Unpaid'),
      },
      {
        key: 'name',
        label: 'Expense & Recipient',
        type: 'text',
        getValue: (item) => item.name || '',
        getFilterValue: (item) =>
          `${item.name || ''} ${item.recipient || ''} ${item.note || ''} ${item.customCategoryLabel || ''}`,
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
        key: 'variance',
        label: 'Variance',
        type: 'number',
        align: 'right',
        getValue: (item) => (Number(item.budget) || 0) - (Number(item.amount) || 0),
      },
    ],
    []
  );

  const canReorderChristmas = Boolean(!readOnly && canUpdate && filteredItems.length > 1);

  const xmasTable = useInteractiveTable({
    tableId: 'christmas-expenses-table',
    rows: filteredItems,
    getRowId: (item) => String(item.id),
    columns: xmasTableColumns,
    canReorder: canReorderChristmas,
    onReorderDirect: (fromVisIdx, toVisIdx) => {
      const fromItem = filteredItems[fromVisIdx];
      const toItem = filteredItems[toVisIdx];
      if (!fromItem || !toItem) return;
      updateMonthChristmas((cur) => {
        const list = Array.isArray(cur.items) ? cur.items : [];
        const realFrom = list.findIndex((it) => String(it.id) === String(fromItem.id));
        const realTo = list.findIndex((it) => String(it.id) === String(toItem.id));
        if (realFrom < 0 || realTo < 0 || realFrom === realTo) return cur;
        return { ...cur, items: reorderArray(list, realFrom, realTo) };
      });
      toast.success('Christmas item order saved', { id: 'xmas-order-saved' });
    },
  });

  const defaultAccountId = useMemo(() => {
    if (!accounts?.length) return '';
    return accounts[0].id || '';
  }, [accounts]);

  const defaultCardId = useMemo(() => {
    if (!debts?.length) return '';
    return debts[0].id || '';
  }, [debts]);

  const updateMonthChristmas = (updater) => {
    setBudgetData((prev) => {
      const md = prev?.[monthKey] || {};
      const curXmas =
        md.christmas && typeof md.christmas === 'object'
          ? md.christmas
          : { budgetCap: 0, items: [] };
      const nextXmas = updater(curXmas);
      return {
        ...(prev || {}),
        [monthKey]: {
          ...md,
          christmas: nextXmas,
        },
      };
    });
  };

  // Atomic Bank Account deduction / delta / reversal helper
  const reconcileChristmasAccountSync = ({
    prevItem,
    nextAccountId,
    nextAccountAmount,
    wantSync,
    itemLabel,
    categoryLabel,
    date,
    note,
  }) => {
    const prevFb = prevItem ? getChristmasItemFundingBreakdown(prevItem) : null;
    const prevSyncedAccId = prevFb?.isSynced ? prevFb.syncedAccountId : '';
    const prevSyncedAmt = prevFb?.isSynced ? prevFb.syncedAccountAmount : 0;
    const prevTxId = prevFb?.txId || '';

    const cleanAmt = wantSync && nextAccountId ? Math.max(0, Number(nextAccountAmount) || 0) : 0;
    const targetAcc = nextAccountId ? accountsById[nextAccountId] : null;

    if (typeof setAccounts === 'function') {
      const hasPrev = Boolean(prevSyncedAccId && prevSyncedAmt > 0);
      const hasNext = Boolean(cleanAmt > 0 && nextAccountId);

      if (hasPrev || hasNext) {
        setAccounts((prevAccs) =>
          (prevAccs || []).map((acc) => {
            let bal = Number(acc.balance) || 0;
            if (hasPrev && acc.id === prevSyncedAccId) {
              bal += prevSyncedAmt;
            }
            if (hasNext && acc.id === nextAccountId) {
              bal = Math.max(0, bal - cleanAmt);
            }
            return bal === acc.balance ? acc : { ...acc, balance: bal };
          })
        );
      }
    }

    const txId =
      cleanAmt > 0 && nextAccountId
        ? prevTxId || `xmas-tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        : '';

    const nextDebitEntry =
      cleanAmt > 0 && nextAccountId
        ? {
            id: txId,
            accountId: nextAccountId,
            accountName: targetAcc?.name || 'Account',
            type: 'debit',
            amount: cleanAmt,
            date: date || new Date().toISOString().slice(0, 10),
            note: `Christmas (${categoryLabel}) · ${itemLabel}${note ? ` — ${note}` : ''}`,
            source: 'christmas-expense',
          }
        : null;

    return {
      prevTxId,
      nextDebitEntry,
      syncMeta:
        cleanAmt > 0 && nextAccountId
          ? {
              syncedAccountId: nextAccountId,
              syncedAccountAmount: cleanAmt,
              accountName: targetAcc?.name || '',
              txId,
            }
          : null,
    };
  };

  const buildPrevCardTxFromItem = (item) => {
    if (!item) return null;
    const fb = item.breakdown || getChristmasItemFundingBreakdown(item);
    if (!fb.isCardSynced) return null;
    return {
      id: fb.ccTxId || '',
      cardId: fb.syncedCardId,
      cardName: fb.cardName || debtsById[fb.syncedCardId]?.name || 'Credit Card',
      amount: fb.syncedCardAmount,
      billingCycle: fb.cardBillingCycle,
      billingMonthKey: fb.cardBillingMonthKey,
      billingPeriod: fb.cardBillingPeriod || '20th',
      syncedCardBalanceAmount: fb.syncedCardBalanceAmount,
      syncedBudgetMonthKey: fb.syncedBudgetMonthKey,
      syncedBudgetPeriod: fb.syncedBudgetPeriod,
      syncedBudgetAmount: fb.syncedBudgetAmount,
    };
  };

  const openAddModal = (presetCategory = 'gifts') => {
    const defCard = defaultCardId ? debtsById[defaultCardId] : null;
    const defPeriod = getCardBudgetPlan(defCard || {}).periodKey;
    setEditingId(null);
    setForm({
      name: '',
      category: presetCategory,
      customCategoryLabel: '',
      recipient: '',
      budget: '',
      amount: '',
      done: false,
      fundingSource: yearAnalytics.config.defaultFundingSource || '13th_month',
      thirteenthAmount: '',
      otherIncomeAmount: '',
      salaryAmount: '',
      accountAmount: '',
      cardAmount: '',
      accountId: defaultAccountId,
      syncToAccount: false,
      cardId: defaultCardId,
      syncToCard: true,
      cardBillingCycle: 'current',
      cardBillingMonthKey: monthKey,
      cardBillingPeriod: defPeriod,
      date: new Date().toISOString().slice(0, 10),
      note: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    const fb = item.breakdown || getChristmasItemFundingBreakdown(item);
    const chosenCardId = fb.cardId || defaultCardId;
    const chosenCard = chosenCardId ? debtsById[chosenCardId] : null;
    const defaultPeriod = getCardBudgetPlan(chosenCard || {}).periodKey;
    setEditingId(item.id);
    setForm({
      name: item.name || '',
      category: item.category || 'gifts',
      customCategoryLabel: fb.customCategoryLabel || '',
      recipient: item.recipient || '',
      budget: item.budget > 0 ? String(item.budget) : '',
      amount: item.amount > 0 ? String(item.amount) : '',
      done: Boolean(item.done),
      fundingSource: fb.fundingSource,
      thirteenthAmount: fb.thirteenthAmount > 0 ? String(fb.thirteenthAmount) : '',
      otherIncomeAmount: fb.otherIncomeAmount > 0 ? String(fb.otherIncomeAmount) : '',
      salaryAmount: fb.salaryAmount > 0 ? String(fb.salaryAmount) : '',
      accountAmount: fb.accountAmount > 0 ? String(fb.accountAmount) : '',
      cardAmount: fb.cardAmount > 0 ? String(fb.cardAmount) : '',
      accountId: fb.accountId || defaultAccountId,
      syncToAccount: fb.isSynced,
      cardId: chosenCardId,
      syncToCard: fb.isCardSynced,
      cardBillingCycle: fb.cardBillingCycle || 'current',
      cardBillingMonthKey: fb.cardBillingMonthKey || monthKey,
      cardBillingPeriod: fb.cardBillingPeriod || defaultPeriod,
      date: item.date || new Date().toISOString().slice(0, 10),
      note: item.note || '',
    });
    setModalOpen(true);
  };

  const cardStatementPresets = useMemo(() => {
    const selCard = form.cardId ? debtsById[form.cardId] : null;
    return buildStatementCutoffPresets(selCard || {}, monthKey);
  }, [form.cardId, debtsById, monthKey]);

  const modalPreview = useMemo(() => {
    const enteredBudget = Math.max(0, Number(form.budget) || 0);
    const enteredActual = Math.max(0, Number(form.amount) || 0);
    const prevItem = editingId ? xmas.items.find((i) => i.id === editingId) : null;
    const prevFb = prevItem ? prevItem.breakdown || getChristmasItemFundingBreakdown(prevItem) : null;

    const draftItem = {
      budget: enteredBudget,
      amount: enteredActual,
      fundingSource: form.fundingSource,
      split: {
        thirteenthAmount: Number(form.thirteenthAmount) || 0,
        otherIncomeAmount: Number(form.otherIncomeAmount) || 0,
        salaryAmount: Number(form.salaryAmount) || 0,
        accountAmount: Number(form.accountAmount) || 0,
        cardAmount: Number(form.cardAmount) || 0,
      },
    };
    const nextFb = getChristmasItemFundingBreakdown(draftItem);
    const splitSum =
      Math.max(0, Number(form.thirteenthAmount) || 0) +
      Math.max(0, Number(form.otherIncomeAmount) || 0) +
      Math.max(0, Number(form.salaryAmount) || 0) +
      Math.max(0, Number(form.accountAmount) || 0) +
      Math.max(0, Number(form.cardAmount) || 0);

    const delta13th = nextFb.thirteenthAmount - (prevFb?.thirteenthAmount || 0);
    const deltaOther = nextFb.otherIncomeAmount - (prevFb?.otherIncomeAmount || 0);

    // Live Whole Season Limit & Per-Category Cap projection using Effective Planned (Actual if paid, else Budget)
    const prevEffectivePlanned = prevItem ? getChristmasItemEffectivePlanned(prevItem) : 0;
    const enteredEffectivePlanned = getChristmasItemEffectivePlanned(enteredBudget, enteredActual);
    const projectedYearPlanned = Math.max(
      0,
      yearAnalytics.totalPlanned - prevEffectivePlanned + enteredEffectivePlanned
    );
    const wholeLimit = yearAnalytics.config.effectiveWholeBudgetLimit || 0;
    const thresholdPct = yearAnalytics.config.warningThresholdPct || 80;
    const projectedWholeStatus = evaluateBudgetLimitStatus(
      projectedYearPlanned,
      wholeLimit,
      thresholdPct
    );

    const catLimit = yearAnalytics.config.categoryLimits?.[form.category] || 0;
    const curCatPlanned = categoryPlannedByKey[form.category] || 0;
    const prevSameCatPlanned =
      prevItem && prevItem.category === form.category ? prevEffectivePlanned : 0;
    const projectedCatPlanned = Math.max(
      0,
      curCatPlanned - prevSameCatPlanned + enteredEffectivePlanned
    );
    const projectedCatStatus = evaluateBudgetLimitStatus(
      projectedCatPlanned,
      catLimit,
      thresholdPct
    );

    // Live Credit Card Current vs. Future Statement Balance & Limit projection
    const selectedCard = form.cardId ? debtsById[form.cardId] : null;
    const cardMetrics = selectedCard
      ? computeCardStatementTotals(
          selectedCard,
          budgetData?.ccHistory || [],
          budgetData?.installmentPlans || []
        )
      : null;
    const curCardBalance = cardMetrics ? cardMetrics.currentBalance : 0;
    const curCardFuture = cardMetrics ? cardMetrics.futureUnbilled : 0;
    const cardLimit = cardMetrics ? cardMetrics.limit : 0;
    const prevSameCardBalSynced =
      prevFb?.isCardSynced && prevFb.syncedCardId === form.cardId
        ? prevFb.syncedCardBalanceAmount
        : 0;
    const prevSameCardFutureSynced =
      prevFb?.isCardSynced &&
      prevFb.syncedCardId === form.cardId &&
      prevFb.cardBillingCycle === 'future'
        ? prevFb.syncedCardAmount
        : 0;
    const nextCardCharge = form.syncToCard ? nextFb.cardAmount : 0;
    const isFutureCycle = form.cardBillingCycle === 'future';
    const projectedCardBalance = Math.max(
      0,
      curCardBalance - prevSameCardBalSynced + (isFutureCycle ? 0 : nextCardCharge)
    );
    const projectedCardFuture = Math.max(
      0,
      curCardFuture - prevSameCardFutureSynced + (isFutureCycle ? nextCardCharge : 0)
    );
    const curCardAvail = cardMetrics ? cardMetrics.availableCredit : 0;
    const projectedCardAvail =
      cardLimit > 0
        ? cardLimit -
          (projectedCardBalance + projectedCardFuture + (cardMetrics?.installmentsRemaining || 0))
        : 0;
    const statementLabel = formatStatementCutoffLabel(
      form.cardBillingMonthKey || monthKey,
      form.cardBillingPeriod || '20th'
    );

    return {
      enteredBudget,
      enteredActual,
      nextFb,
      splitSum,
      splitUnallocated: Math.max(0, enteredActual - splitSum),
      projectedThirteenthRemaining: thirteenthRemaining - delta13th,
      projectedOtherRemaining: otherRemaining - deltaOther,
      projectedYearPlanned,
      projectedWholeStatus,
      projectedCatPlanned,
      projectedCatStatus,
      selectedCard,
      curCardBalance,
      curCardFuture,
      cardLimit,
      projectedCardBalance,
      projectedCardFuture,
      curCardAvail,
      projectedCardAvail,
      isFutureCycle,
      statementLabel,
    };
  }, [
    form,
    editingId,
    xmas.items,
    thirteenthRemaining,
    otherRemaining,
    yearAnalytics,
    categoryPlannedByKey,
    debtsById,
    budgetData?.ccHistory,
    budgetData?.installmentPlans,
    monthKey,
  ]);

  const handleSaveItem = (e) => {
    e.preventDefault();
    if (readOnly || !canWrite) return;

    const cleanName = form.name.trim();
    if (!cleanName) {
      toast.error('Please enter an expense name.');
      return;
    }

    const cleanBudget = Math.max(0, Number(form.budget) || 0);
    const cleanActual = Math.max(0, Number(form.amount) || 0);
    const fundingSource = form.fundingSource;

    const rawAccountPortion =
      fundingSource === 'account'
        ? cleanActual
        : fundingSource === 'mixed'
          ? Math.max(0, Number(form.accountAmount) || 0)
          : 0;

    const rawCardPortion =
      fundingSource === 'credit_card'
        ? cleanActual
        : fundingSource === 'mixed'
          ? Math.max(0, Number(form.cardAmount) || 0)
          : 0;

    if (
      (fundingSource === 'account' || (fundingSource === 'mixed' && rawAccountPortion > 0)) &&
      form.syncToAccount &&
      !form.accountId
    ) {
      toast.error('Select a bank or e-wallet account to deduct from.');
      return;
    }

    if (
      (fundingSource === 'credit_card' || (fundingSource === 'mixed' && rawCardPortion > 0)) &&
      form.syncToCard &&
      !form.cardId
    ) {
      toast.error('Select a credit card to add the charge to.');
      return;
    }

    const prevItem = editingId ? xmas.items.find((i) => i.id === editingId) : null;
    const catMeta = getChristmasCategoryMeta(form.category);
    const customCategoryLabel = catMeta.key === 'other' ? form.customCategoryLabel.trim() : '';
    const displayCatLabel = getChristmasCategoryDisplayLabel(catMeta.key, customCategoryLabel);
    const itemId = editingId || `xmas-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // Compute normalized breakdown so synced amounts match proportional split scaling if any
    const draftBreakdown = getChristmasItemFundingBreakdown({
      budget: cleanBudget,
      amount: cleanActual,
      fundingSource,
      split:
        fundingSource === 'mixed'
          ? {
              thirteenthAmount: Math.max(0, Number(form.thirteenthAmount) || 0),
              otherIncomeAmount: Math.max(0, Number(form.otherIncomeAmount) || 0),
              salaryAmount: Math.max(0, Number(form.salaryAmount) || 0),
              accountAmount: Math.max(0, Number(form.accountAmount) || 0),
              cardAmount: Math.max(0, Number(form.cardAmount) || 0),
            }
          : undefined,
    });

    const { prevTxId, nextDebitEntry, syncMeta } = reconcileChristmasAccountSync({
      prevItem,
      nextAccountId: form.accountId,
      nextAccountAmount: draftBreakdown.accountAmount,
      wantSync: form.syncToAccount && draftBreakdown.accountAmount > 0,
      itemLabel: cleanName,
      categoryLabel: displayCatLabel,
      date: form.date,
      note: form.note.trim(),
    });

    const prevCardTx = buildPrevCardTxFromItem(prevItem);
    const prevCcTxId = prevCardTx?.id || '';
    const wantCardSync = Boolean(form.syncToCard && form.cardId && draftBreakdown.cardAmount > 0);
    const targetCard = form.cardId ? debtsById[form.cardId] : null;
    const cardBillingCycle = form.cardBillingCycle === 'future' ? 'future' : 'current';
    const cardBillingMonthKey = form.cardBillingMonthKey || monthKey;
    const cardBillingPeriod = form.cardBillingPeriod === '5th' ? '5th' : '20th';
    const ccTxId = wantCardSync
      ? prevCcTxId || `xmas-cc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      : '';
    const txDate = form.date || new Date().toISOString().slice(0, 10);

    const draftCardTx = wantCardSync
      ? {
          id: ccTxId,
          type: 'christmas_charge',
          cardId: form.cardId,
          cardName: targetCard?.name || 'Credit Card',
          accountName: targetCard?.name || 'Credit Card',
          amount: draftBreakdown.cardAmount,
          category: `Christmas · ${displayCatLabel}`,
          description: `Christmas (${displayCatLabel}) · ${cleanName}${form.note.trim() ? ` — ${form.note.trim()}` : ''}`,
          note: form.note.trim(),
          date: txDate,
          period: cardBillingPeriod,
          billingCycle: cardBillingCycle,
          billingMonthKey: cardBillingMonthKey,
          billingPeriod: cardBillingPeriod,
          syncToBudget: true,
          source: 'christmas-cc',
          linkedChristmasItemId: itemId,
          linkedChristmasMonthKey: monthKey,
          timestamp: new Date().toISOString(),
        }
      : null;

    let syncedCardBalanceAmount = 0;
    if (typeof setDebts === 'function' && (prevCardTx || draftCardTx)) {
      const debtResult = applyCardChargeDeltaToDebts(debts, prevCardTx, draftCardTx);
      syncedCardBalanceAmount = debtResult.syncedCardBalanceAmount;
      setDebts(debtResult.nextDebts);
    }

    const splitObj =
      fundingSource === 'mixed'
        ? {
            thirteenthAmount: Math.max(0, Number(form.thirteenthAmount) || 0),
            otherIncomeAmount: Math.max(0, Number(form.otherIncomeAmount) || 0),
            salaryAmount: Math.max(0, Number(form.salaryAmount) || 0),
            accountAmount: Math.max(0, Number(form.accountAmount) || 0),
            cardAmount: Math.max(0, Number(form.cardAmount) || 0),
          }
        : undefined;

    const hasCardPortion = fundingSource === 'credit_card' || rawCardPortion > 0;
    const hasAccountPortion = fundingSource === 'account' || rawAccountPortion > 0;

    setBudgetData((prev) => {
      const budgetResult = applyCardChargeDeltaToBudget(
        prev || {},
        prevCardTx,
        draftCardTx,
        targetCard || {}
      );
      const nextBd = budgetResult.nextBudgetData;

      const cardSyncMeta =
        wantCardSync && draftCardTx
          ? {
              syncedCardId: form.cardId,
              syncedCardAmount: draftBreakdown.cardAmount,
              syncedCardBalanceAmount,
              cardName: targetCard?.name || '',
              ccTxId,
              billingCycle: cardBillingCycle,
              billingMonthKey: cardBillingMonthKey,
              billingPeriod: cardBillingPeriod,
              syncToBudget: true,
              syncedBudgetMonthKey: budgetResult.syncedBudgetMonthKey,
              syncedBudgetPeriod: budgetResult.syncedBudgetPeriod,
              syncedBudgetAmount: budgetResult.syncedBudgetAmount,
            }
          : null;

      const nextCcEntry =
        wantCardSync && draftCardTx
          ? {
              ...draftCardTx,
              syncedCardBalanceAmount,
              syncedBudgetMonthKey: budgetResult.syncedBudgetMonthKey,
              syncedBudgetPeriod: budgetResult.syncedBudgetPeriod,
              syncedBudgetAmount: budgetResult.syncedBudgetAmount,
            }
          : null;

      const newItem = {
        id: itemId,
        name: cleanName,
        category: catMeta.key,
        ...(customCategoryLabel ? { customCategoryLabel } : {}),
        recipient: form.recipient.trim(),
        budget: cleanBudget,
        amount: cleanActual,
        done: Boolean(form.done),
        fundingSource,
        ...(splitObj ? { split: splitObj } : {}),
        accountId: hasAccountPortion ? form.accountId : '',
        accountName: hasAccountPortion ? accountsById[form.accountId]?.name || '' : '',
        sync: syncMeta,
        cardId: hasCardPortion ? form.cardId : '',
        cardName: hasCardPortion ? targetCard?.name || '' : '',
        ...(hasCardPortion
          ? {
              cardBillingCycle,
              cardBillingMonthKey,
              cardBillingPeriod,
            }
          : {}),
        cardSync: cardSyncMeta,
        date: txDate,
        note: form.note.trim(),
      };

      const md = nextBd?.[monthKey] || {};
      const curXmas =
        md.christmas && typeof md.christmas === 'object'
          ? md.christmas
          : { budgetCap: 0, items: [] };
      const list = Array.isArray(curXmas.items) ? [...curXmas.items] : [];
      const existingIdx = editingId ? list.findIndex((it) => it.id === editingId) : -1;
      if (existingIdx >= 0) {
        list[existingIdx] = newItem;
      } else {
        list.push(newItem);
      }

      let debitHistory = Array.isArray(nextBd?.debitHistory) ? [...nextBd.debitHistory] : [];
      if (prevTxId) {
        debitHistory = debitHistory.filter((tx) => tx.id !== prevTxId);
      }
      if (nextDebitEntry) {
        debitHistory = [nextDebitEntry, ...debitHistory];
      }

      let ccHistory = Array.isArray(nextBd?.ccHistory) ? [...nextBd.ccHistory] : [];
      if (prevCcTxId) {
        ccHistory = ccHistory.filter((tx) => tx.id !== prevCcTxId);
      }
      if (nextCcEntry) {
        ccHistory = [nextCcEntry, ...ccHistory];
      }

      return {
        ...nextBd,
        debitHistory,
        ccHistory,
        [monthKey]: {
          ...md,
          christmas: { ...curXmas, items: list },
        },
      };
    });

    setModalOpen(false);
    const syncNotes = [];
    if (syncMeta) syncNotes.push(`deducted from ${syncMeta.accountName}`);
    if (wantCardSync && targetCard) {
      const stmtText = formatStatementCutoffLabel(cardBillingMonthKey, cardBillingPeriod);
      syncNotes.push(
        `${cardBillingCycle === 'future' ? 'scheduled on' : 'charged to'} ${targetCard.name} (${stmtText})`
      );
    }
    toast.success(
      editingId
        ? syncNotes.length > 0
          ? `Updated "${cleanName}" (${syncNotes.join(' & ')})`
          : `Updated "${cleanName}"`
        : syncNotes.length > 0
          ? `Added "${cleanName}" and ${syncNotes.join(' & ')}`
          : `Added "${cleanName}" to Christmas Expenses`
    );
  };

  const togglePaid = (item) => {
    if (readOnly || !canUpdate) return;
    updateMonthChristmas((cur) => ({
      ...cur,
      items: (cur.items || []).map((it) =>
        it.id === item.id ? { ...it, done: !it.done } : it
      ),
    }));
  };

  const handleDeleteItem = (item) => {
    if (readOnly || !canUpdate) return;
    const catShort = getChristmasCategoryDisplayLabel(item);

    const { prevTxId } = reconcileChristmasAccountSync({
      prevItem: item,
      nextAccountId: '',
      nextAccountAmount: 0,
      wantSync: false,
      itemLabel: item.name,
      categoryLabel: catShort,
      date: item.date,
      note: item.note,
    });

    const prevCardTx = buildPrevCardTxFromItem(item);
    const prevCcTxId = prevCardTx?.id || '';
    if (typeof setDebts === 'function' && prevCardTx) {
      const { nextDebts } = applyCardChargeDeltaToDebts(debts, prevCardTx, null);
      setDebts(nextDebts);
    }

    setBudgetData((prev) => {
      const { nextBudgetData } = applyCardChargeDeltaToBudget(
        prev || {},
        prevCardTx,
        null,
        { name: prevCardTx?.cardName || '' }
      );
      const md = nextBudgetData?.[monthKey] || {};
      const curXmas =
        md.christmas && typeof md.christmas === 'object'
          ? md.christmas
          : { budgetCap: 0, items: [] };
      const list = (curXmas.items || []).filter((it) => it.id !== item.id);
      const debitHistory = prevTxId
        ? (nextBudgetData?.debitHistory || []).filter((tx) => tx.id !== prevTxId)
        : nextBudgetData?.debitHistory;
      const ccHistory = prevCcTxId
        ? (nextBudgetData?.ccHistory || []).filter((tx) => tx.id !== prevCcTxId)
        : nextBudgetData?.ccHistory;

      return {
        ...nextBudgetData,
        ...(debitHistory ? { debitHistory } : {}),
        ...(ccHistory ? { ccHistory } : {}),
        [monthKey]: {
          ...md,
          christmas: { ...curXmas, items: list },
        },
      };
    });
    setConfirmDeleteId(null);

    const fb = item.breakdown || getChristmasItemFundingBreakdown(item);
    const reversals = [];
    if (fb.isSynced) {
      reversals.push(
        `refunded ${formatPeso(fb.syncedAccountAmount, fakeMode)} to ${fb.accountName || 'account'}`
      );
    }
    if (fb.isCardSynced) {
      reversals.push(
        `reversed ${formatPeso(fb.syncedCardAmount, fakeMode)} on ${fb.cardName || 'card'}`
      );
    }
    toast.success(
      reversals.length > 0
        ? `Removed "${item.name}" and ${reversals.join(' · ')}`
        : `Removed "${item.name}"`
    );
  };

  const formatFundingDetail = (item) => {
    const fb = item.breakdown || getChristmasItemFundingBreakdown(item);
    if (fb.fundingSource === '13th_month') return '13th Month';
    if (fb.fundingSource === 'other_income') return 'Other Income';
    if (fb.fundingSource === 'account') {
      const acc = fb.accountName || accountsById[fb.accountId]?.name || 'Bank Account';
      return fb.isSynced ? `${acc} · Synced` : acc;
    }
    if (fb.fundingSource === 'credit_card') {
      const card = fb.cardName || debtsById[fb.cardId]?.name || 'Credit Card';
      const stmtSuffix = fb.cardBillingMonthKey
        ? ` · ${formatStatementCutoffLabel(fb.cardBillingMonthKey, fb.cardBillingPeriod)}${fb.cardBillingCycle === 'future' ? ' (Future)' : ''}`
        : fb.isCardSynced
          ? ' · Synced'
          : '';
      return `${card}${stmtSuffix}`;
    }
    const parts = [];
    if (fb.thirteenthAmount > 0) parts.push(`13th ${formatPeso(fb.thirteenthAmount, fakeMode)}`);
    if (fb.otherIncomeAmount > 0) parts.push(`Other ${formatPeso(fb.otherIncomeAmount, fakeMode)}`);
    if (fb.salaryAmount > 0) parts.push(`Salary ${formatPeso(fb.salaryAmount, fakeMode)}`);
    if (fb.accountAmount > 0) {
      const acc = fb.accountName || accountsById[fb.accountId]?.name || 'Account';
      parts.push(`${acc} ${formatPeso(fb.accountAmount, fakeMode)}`);
    }
    if (fb.cardAmount > 0) {
      const card = fb.cardName || debtsById[fb.cardId]?.name || 'Card';
      const stmtPart = fb.cardBillingMonthKey
        ? ` (${formatStatementCutoffLabel(fb.cardBillingMonthKey, fb.cardBillingPeriod)})`
        : '';
      parts.push(`${card} ${formatPeso(fb.cardAmount, fakeMode)}${stmtPart}`);
    }
    return parts.length > 0 ? `Split: ${parts.join(' + ')}` : 'Mixed Split';
  };

  const showCardControls =
    form.fundingSource === 'credit_card' ||
    (form.fundingSource === 'mixed' && Number(form.cardAmount) > 0);
  const showAccountControls =
    form.fundingSource === 'account' ||
    (form.fundingSource === 'mixed' && Number(form.accountAmount) > 0);

  return (
    <div className="space-y-4">
      {/* ─── CHRISTMAS FUNDING POOLS & SEASONAL OVERVIEW ─────────────────── */}
      <Card>
        <CardHeader className="pb-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 space-y-0">
          <div className="min-w-0">
            <CardTitle className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <Gift className="h-4 w-4 text-primary shrink-0" />
              <span>Christmas Expenses — {MONTH_NAMES[monthIdx]} {year}</span>
            </CardTitle>
            <CardDescription className="mt-0.5">
              Funded from 13th Month, Other Income, Credit Cards, Bank Accounts, or Mixed Split — preserved in Mixed &amp; Analytics even when seasonal mode is off
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!readOnly && canWrite && (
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
            {onOpenAnalytics && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenAnalytics}
                className="whitespace-nowrap"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Christmas Analytics
              </Button>
            )}
            {!readOnly && canWrite && (
              <Button
                type="button"
                size="sm"
                onClick={() => openAddModal('gifts')}
                className="whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Christmas Expense
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0 border-t border-border">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border">
            {/* 1. 13th Month Pool */}
            <div className="p-3.5 sm:p-4">
              <div className="text-[11px] font-medium text-muted-foreground">
                13th Month Pool {usingYearThirteenthPool ? `(${year})` : ''}
              </div>
              <div className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-foreground">
                {formatPeso(activeThirteenthPool, fakeMode)}
              </div>
              <div
                className={cn(
                  'mt-1 text-[11px] font-mono tabular-nums truncate',
                  thirteenthRemaining >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                )}
              >
                {activeThirteenthPool > 0
                  ? `${thirteenthRemaining >= 0 ? 'Left' : 'Over'} ${formatPeso(Math.abs(thirteenthRemaining), fakeMode)} · Spent ${formatPeso(xmas.thirteenthSpent, fakeMode)}`
                  : xmas.thirteenthSpent > 0
                    ? `Spent ${formatPeso(xmas.thirteenthSpent, fakeMode)} · log 13th month in Additional Income`
                    : 'Auto-reads 13th Month / Bonus entries'}
              </div>
            </div>

            {/* 2. Other Income Pool */}
            <div className="p-3.5 sm:p-4 border-l border-border lg:border-l-0">
              <div className="text-[11px] font-medium text-muted-foreground">
                Other Income Pool {usingYearOtherPool ? `(${year})` : ''}
              </div>
              <div className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-foreground">
                {formatPeso(activeOtherPool, fakeMode)}
              </div>
              <div
                className={cn(
                  'mt-1 text-[11px] font-mono tabular-nums truncate',
                  otherRemaining >= 0
                    ? 'text-muted-foreground'
                    : 'text-rose-600 dark:text-rose-400'
                )}
              >
                {activeOtherPool > 0
                  ? `${otherRemaining >= 0 ? 'Left' : 'Over'} ${formatPeso(Math.abs(otherRemaining), fakeMode)} · Spent ${formatPeso(xmas.otherIncomeSpent, fakeMode)}`
                  : xmas.otherIncomeSpent > 0
                    ? `Spent ${formatPeso(xmas.otherIncomeSpent, fakeMode)}`
                    : 'Tax refunds, reimbursements, side income'}
              </div>
            </div>

            {/* 3. Month Total Planned */}
            <div className="p-3.5 sm:p-4">
              <div className="text-[11px] font-medium text-muted-foreground">
                {MONTH_NAMES[monthIdx]} Total Planned
              </div>
              <div className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-foreground">
                {formatPeso(xmas.totalPlanned, fakeMode)}
              </div>
              <div className="mt-1 text-[11px] font-mono tabular-nums text-muted-foreground truncate">
                Actual {formatPeso(xmas.totalActual, fakeMode)} · Budget {formatPeso(xmas.totalBudget, fakeMode)}
              </div>
            </div>

            {/* 4. Credit Card Charges */}
            <div className="p-3.5 sm:p-4 border-l border-border lg:border-l-0">
              <div className="text-[11px] font-medium text-muted-foreground">
                Charged to Credit Cards
              </div>
              <div className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-foreground">
                {formatPeso(xmas.cardSpent, fakeMode)}
              </div>
              <div className="mt-1 text-[11px] font-mono tabular-nums text-muted-foreground truncate">
                {xmas.byCard.length > 0
                  ? `${xmas.byCard.length} ${xmas.byCard.length === 1 ? 'card' : 'cards'} · Synced ${formatPeso(xmas.syncedCardSpent, fakeMode)}`
                  : 'Assign any item to a specific card'}
              </div>
            </div>
          </div>

          {/* Funding Mix Bar */}
          {xmas.totalActual > 0 && (
            <div className="border-t border-border px-3.5 sm:px-4 py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">Funding Source Split</span>
                <span className="font-mono tabular-nums">
                  {xmas.paidCount} of {xmas.count} items settled · {formatPeso(xmas.totalActual, fakeMode)} total
                </span>
              </div>
              <CategoryBar segments={xmas.byFunding} masked={fakeMode} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* ─── WHOLE SEASON BUDGET LIMIT TRACKER ───────────────────────────── */}
      <ChristmasLimitTrackerCard
        year={year}
        config={yearAnalytics.config}
        limitStatus={yearAnalytics.limitStatus}
        actualLimitStatus={yearAnalytics.actualLimitStatus}
        totalBudget={yearAnalytics.totalBudget}
        totalActual={yearAnalytics.totalActual}
        totalPlanned={yearAnalytics.totalPlanned}
        unpaidPlanned={yearAnalytics.unpaidPlanned}
        byCategory={yearAnalytics.byCategory}
        fakeMode={fakeMode}
        canEdit={!readOnly && canWrite}
        onOpenConfig={() => setConfigOpen(true)}
        monthActual={xmas.totalActual}
        monthPlanned={xmas.totalPlanned}
        monthLabel={MONTH_NAMES[monthIdx]}
      />

      {/* ─── CHRISTMAS EXPENSES TABLE & FILTERS ──────────────────────────── */}
      <Card>
        <CardHeader className="pb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between space-y-0">
          <div>
            <CardTitle>Holiday Expense List</CardTitle>
            <CardDescription className="mt-0.5">
              {xmas.count > 0
                ? `${xmas.paidCount} of ${xmas.count} marked paid · Track gifts, Noche Buena, aguinaldo, travel, and card charges`
                : 'Add Christmas gifts, Noche Buena food, aguinaldo, or holiday travel'}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <NativeSelect
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              aria-label="Filter by Christmas category"
              className="h-9 sm:h-8 text-xs w-auto min-w-[130px]"
            >
              <option value="all">All Categories</option>
              {CHRISTMAS_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              value={fundingFilter}
              onChange={(e) => setFundingFilter(e.target.value)}
              aria-label="Filter by funding source"
              className="h-9 sm:h-8 text-xs w-auto min-w-[130px]"
            >
              <option value="all">All Sources</option>
              {CHRISTMAS_FUNDING_SOURCES.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </NativeSelect>
            <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none pl-1">
              <Switch checked={onlyUnpaid} onCheckedChange={setOnlyUnpaid} />
              <span>Unpaid only</span>
            </label>
          </div>
        </CardHeader>

        <CardContent className="p-0 border-t border-border">
          {filteredItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Gift}
                title={xmas.count === 0 ? 'No Christmas expenses yet' : 'No matching holiday items'}
                description={
                  xmas.count === 0
                    ? 'Start planning gifts, Noche Buena, aguinaldo, and travel funded from 13th Month, Other Income, Credit Cards, Bank Accounts, or Mixed Split.'
                    : 'Adjust your category, funding source, or unpaid filter to see items.'
                }
                action={
                  xmas.count === 0 && !readOnly && canWrite ? (
                    <Button type="button" onClick={() => openAddModal('gifts')}>
                      <Plus className="h-4 w-4" />
                      Add First Christmas Expense
                    </Button>
                  ) : xmas.count > 0 ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setCatFilter('all');
                        setFundingFilter('all');
                        setOnlyUnpaid(false);
                      }}
                    >
                      Clear Filters
                    </Button>
                  ) : null
                }
              />
            </div>
          ) : (
            <>
              <TableActiveControlsBar table={xmasTable} />
              {xmasTable.displayRows.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Gift}
                    title="No holiday items match your column filters"
                    description="Clear or adjust active column filters to see Christmas expenses."
                    action={
                      <Button type="button" variant="outline" onClick={xmasTable.clearAllFilters}>
                        Clear Column Filters
                      </Button>
                    }
                  />
                </div>
              ) : (
              <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {canReorderChristmas && <TableDragHead />}
                      <SortableFilterableHead col={xmasTableColumns[0]} table={xmasTable} className="w-16" />
                      <SortableFilterableHead col={xmasTableColumns[1]} table={xmasTable} />
                      <SortableFilterableHead col={xmasTableColumns[2]} table={xmasTable} />
                      <SortableFilterableHead col={xmasTableColumns[3]} table={xmasTable} />
                      <SortableFilterableHead col={xmasTableColumns[4]} table={xmasTable} />
                      <SortableFilterableHead col={xmasTableColumns[5]} table={xmasTable} />
                      <SortableFilterableHead col={xmasTableColumns[6]} table={xmasTable} />
                      {!readOnly && canUpdate && <TableHead className="text-right w-24">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {xmasTable.displayRows.map((item, visibleIdx) => {
                      const cat = getChristmasCategoryMeta(item.category);
                      const diff = item.budget - item.amount;
                      const isConfirming = confirmDeleteId === item.id;
                      const dragInfo = xmasTable.getRowDragProps(item, visibleIdx);

                      return (
                        <TableRow
                          key={item.id}
                          {...dragInfo.rowProps}
                          className={cn(item.done && 'opacity-75', getDragRowClassName(dragInfo))}
                        >
                          {canReorderChristmas && <TableDragCell handleProps={dragInfo.handleProps} />}
                          <TableCell>
                            <Checkbox
                              checked={item.done}
                              disabled={readOnly || !canUpdate}
                              onCheckedChange={() => togglePaid(item)}
                              aria-label={`Mark ${item.name} as paid`}
                            />
                          </TableCell>
                          <TableCell>
                            <div className={cn('font-medium text-foreground', item.done && 'line-through text-muted-foreground')}>
                              {item.name}
                            </div>
                            {(item.recipient || item.note) && (
                              <div className="text-[11px] text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5">
                                {item.recipient && <span>For {item.recipient}</span>}
                                {item.recipient && item.note && <span aria-hidden="true">·</span>}
                                {item.note && <span className="truncate max-w-[240px]">{item.note}</span>}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            {getChristmasCategoryDisplayLabel(item)}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">{formatFundingDetail(item)}</span>
                          </TableCell>
                          <TableCell className="text-right font-mono tabular-nums text-muted-foreground">
                            {formatPeso(item.budget, fakeMode)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold tabular-nums text-foreground">
                            {formatPeso(item.amount, fakeMode)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                            {item.budget === 0 ? (
                              <span className="text-muted-foreground">—</span>
                            ) : diff === 0 ? (
                              <span className="text-muted-foreground">On target</span>
                            ) : diff > 0 ? (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                +{formatPeso(diff, fakeMode)} saved
                              </span>
                            ) : (
                              <span className="text-rose-600 dark:text-rose-400">
                                {formatPeso(diff, fakeMode)} over
                              </span>
                            )}
                          </TableCell>
                          {!readOnly && canUpdate && (
                            <TableCell className="text-right">
                              {isConfirming ? (
                                <div className="inline-flex items-center gap-1">
                                  <Button
                                    type="button"
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => handleDeleteItem(item)}
                                    className="h-7 px-2 text-xs"
                                  >
                                    Remove
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="h-7 px-2 text-xs"
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    aria-label={`Edit ${item.name}`}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(item.id)}
                                    aria-label={`Delete ${item.name}`}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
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

              {/* Mobile Stacked Cards */}
              <div className="md:hidden divide-y divide-border">
                {xmasTable.displayRows.map((item) => {
                  const cat = getChristmasCategoryMeta(item.category);
                  const isConfirming = confirmDeleteId === item.id;
                  return (
                    <div key={item.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="pt-0.5">
                            <Checkbox
                              checked={item.done}
                              disabled={readOnly || !canUpdate}
                              onCheckedChange={() => togglePaid(item)}
                              aria-label={`Mark ${item.name} as paid`}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className={cn('text-sm font-medium text-foreground truncate', item.done && 'line-through text-muted-foreground')}>
                              {item.name}
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5">
                              <span>{getChristmasCategoryDisplayLabel(item)}</span>
                              {item.recipient && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>For {item.recipient}</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className="text-foreground">{formatFundingDetail(item)}</span>
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono text-sm font-semibold tabular-nums text-foreground">
                            {formatPeso(item.amount, fakeMode)}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-muted-foreground">
                            Bud {formatPeso(item.budget, fakeMode)}
                          </div>
                        </div>
                      </div>

                      {!readOnly && canUpdate && (
                        <div className="flex items-center justify-end gap-2 pt-1">
                          {isConfirming ? (
                            <>
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={() => handleDeleteItem(item)}
                                className="min-h-[38px]"
                              >
                                Remove
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[38px]"
                              >
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openEditModal(item)}
                                className="min-h-[38px]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="min-h-[38px] text-rose-600 dark:text-rose-400"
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
              </>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* ─── WHOLE SEASON BUDGET CONFIG MODAL ────────────────────────────── */}
      <ChristmasBudgetConfigModal
        open={configOpen}
        onOpenChange={setConfigOpen}
        year={year}
        budgetData={budgetData}
        setBudgetData={setBudgetData}
        yearSpent={yearAnalytics.totalActual}
        yearPlanned={yearAnalytics.totalPlanned}
        categorySpentByKey={categorySpentByKey}
        categoryPlannedByKey={categoryPlannedByKey}
        fakeMode={fakeMode}
        readOnly={readOnly}
        canWrite={canWrite}
      />

      {/* ─── ADD / EDIT CHRISTMAS EXPENSE MODAL ──────────────────────────── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-lg max-h-[90dvh] flex flex-col p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 pt-5 pb-3 border-b border-border shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              {editingId ? 'Edit Christmas Expense' : 'Add Christmas Expense'}
            </DialogTitle>
            <DialogDescription>
              Assign this holiday expense to 13th Month, Other Income, a specific Credit Card, a Bank Account, or a Mixed Split.
            </DialogDescription>
          </DialogHeader>

          <form
            id="christmas-expense-form"
            onSubmit={handleSaveItem}
            className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
          >
            {/* Category Selector */}
            <div className="space-y-1.5">
              <Label>Category</Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {CHRISTMAS_CATEGORIES.map((cat) => {
                  const isActive = form.category === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, category: cat.key }))}
                      className={cn(
                        'px-2.5 py-2 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap truncate',
                        isActive
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {cat.shortLabel}
                    </button>
                  );
                })}
              </div>
              {form.category === 'other' && (
                <div className="pt-1.5 space-y-1">
                  <Label htmlFor="xmas-custom-cat" className="text-[11px] text-muted-foreground">
                    Custom Category Label (Optional)
                  </Label>
                  <Input
                    id="xmas-custom-cat"
                    value={form.customCategoryLabel}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, customCategoryLabel: e.target.value }))
                    }
                    placeholder="e.g. Wrapping & Shipping, Outfit, Donation"
                    className="h-9 text-xs"
                  />
                </div>
              )}
            </div>

            {/* Name & Recipient */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="xmas-name">Expense Name</Label>
                <Input
                  id="xmas-name"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Mom's Watch, Noche Buena Ham"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="xmas-recipient">Recipient (Optional)</Label>
                <Input
                  id="xmas-recipient"
                  value={form.recipient}
                  onChange={(e) => setForm((f) => ({ ...f, recipient: e.target.value }))}
                  placeholder="e.g. Parents, Inaanak, Family"
                />
              </div>
            </div>

            {/* Budget & Actual */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="xmas-budget">Budget (₱)</Label>
                <Input
                  id="xmas-budget"
                  type="number"
                  min="0"
                  step="any"
                  value={form.budget}
                  onChange={(e) => setForm((f) => ({ ...f, budget: e.target.value }))}
                  placeholder="0"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="xmas-actual">Actual Spend (₱)</Label>
                <Input
                  id="xmas-actual"
                  type="number"
                  min="0"
                  step="any"
                  value={form.amount}
                  onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                  placeholder="0"
                  className="font-mono"
                />
              </div>
            </div>

            {/* Funding Source Selector */}
            <div className="space-y-1.5">
              <Label>Funding Source</Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {CHRISTMAS_FUNDING_SOURCES.map((src) => {
                  const isActive = form.fundingSource === src.key;
                  return (
                    <button
                      key={src.key}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, fundingSource: src.key }))}
                      className={cn(
                        'px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap truncate',
                        isActive
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {src.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mixed Split Inputs */}
            {form.fundingSource === 'mixed' && (
              <div className="rounded-lg border border-border bg-secondary/20 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground">Mixed Split Allocation</span>
                  <span className="font-mono tabular-nums text-muted-foreground">
                    Allocated {formatPeso(modalPreview.splitSum, fakeMode)} / {formatPeso(modalPreview.enteredActual, fakeMode)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label htmlFor="xmas-split-13th" className="text-[11px]">From 13th Month (₱)</Label>
                    <Input
                      id="xmas-split-13th"
                      type="number"
                      min="0"
                      step="any"
                      value={form.thirteenthAmount}
                      onChange={(e) => setForm((f) => ({ ...f, thirteenthAmount: e.target.value }))}
                      placeholder="0"
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="xmas-split-other" className="text-[11px]">From Other Income (₱)</Label>
                    <Input
                      id="xmas-split-other"
                      type="number"
                      min="0"
                      step="any"
                      value={form.otherIncomeAmount}
                      onChange={(e) => setForm((f) => ({ ...f, otherIncomeAmount: e.target.value }))}
                      placeholder="0"
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="xmas-split-card" className="text-[11px]">From Credit Card (₱)</Label>
                    <Input
                      id="xmas-split-card"
                      type="number"
                      min="0"
                      step="any"
                      value={form.cardAmount}
                      onChange={(e) => setForm((f) => ({ ...f, cardAmount: e.target.value }))}
                      placeholder="0"
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="xmas-split-account" className="text-[11px]">From Bank Account (₱)</Label>
                    <Input
                      id="xmas-split-account"
                      type="number"
                      min="0"
                      step="any"
                      value={form.accountAmount}
                      onChange={(e) => setForm((f) => ({ ...f, accountAmount: e.target.value }))}
                      placeholder="0"
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1 col-span-2">
                    <Label htmlFor="xmas-split-salary" className="text-[11px]">From Regular Salary (₱)</Label>
                    <Input
                      id="xmas-split-salary"
                      type="number"
                      min="0"
                      step="any"
                      value={form.salaryAmount}
                      onChange={(e) => setForm((f) => ({ ...f, salaryAmount: e.target.value }))}
                      placeholder="0"
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                </div>
                {modalPreview.splitUnallocated > 0 && modalPreview.enteredActual > 0 && (
                  <div className="text-[11px] text-amber-600 dark:text-amber-400">
                    Unallocated remainder ({formatPeso(modalPreview.splitUnallocated, fakeMode)}) will scale proportionally on save.
                  </div>
                )}
              </div>
            )}

            {/* Credit Card Selector, Billing Statement & Statement/Budget Sync */}
            {showCardControls && (
              <div className="rounded-lg border border-border bg-secondary/20 p-3.5 space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="xmas-card" className="flex items-center gap-1.5">
                    <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                    Credit Card
                  </Label>
                  {debts.length > 0 ? (
                    <NativeSelect
                      id="xmas-card"
                      value={form.cardId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const nextCard = nextId ? debtsById[nextId] : null;
                        const planPeriod = getCardBudgetPlan(nextCard || {}).periodKey;
                        setForm((f) => ({
                          ...f,
                          cardId: nextId,
                          cardBillingPeriod: editingId ? f.cardBillingPeriod : planPeriod,
                        }));
                      }}
                    >
                      <option value="">Select credit card...</option>
                      {debts.map((card) => {
                        const m = computeCardStatementTotals(
                          card,
                          budgetData?.ccHistory || [],
                          budgetData?.installmentPlans || []
                        );
                        return (
                          <option key={card.id} value={card.id}>
                            {card.name} · Bal {formatPeso(m.currentBalance, fakeMode)}
                            {m.limit > 0 ? ` · Avail ${formatPeso(m.availableCredit, fakeMode)}` : ''}
                          </option>
                        );
                      })}
                    </NativeSelect>
                  ) : (
                    <div className="text-xs text-muted-foreground rounded-md border border-border bg-card px-3 py-2">
                      No credit cards found in Debts yet. Add cards in the Debts module to pick a specific card.
                    </div>
                  )}
                </div>

                {debts.length > 0 && (
                  <>
                    {/* Billing Statement Selector (Current vs. Future e.g. Jan 20th) */}
                    <div className="space-y-2 border-t border-border/70 pt-2.5">
                      <Label className="text-xs font-medium text-foreground">
                        Billing Statement
                      </Label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { key: 'current', label: 'Current Statement', sub: 'Bills this cycle' },
                          { key: 'future', label: 'Future Statement', sub: 'e.g. Next Jan 20th' },
                        ].map((opt) => {
                          const active = form.cardBillingCycle === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() =>
                                setForm((f) => ({
                                  ...f,
                                  cardBillingCycle: opt.key,
                                  cardBillingMonthKey:
                                    opt.key === 'future' && f.cardBillingMonthKey === monthKey
                                      ? getNextMonthKey(monthKey, 1)
                                      : opt.key === 'current'
                                        ? monthKey
                                        : f.cardBillingMonthKey,
                                }))
                              }
                              className={cn(
                                'rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer',
                                active
                                  ? 'border-primary bg-primary/10'
                                  : 'border-border bg-card hover:bg-secondary/30'
                              )}
                            >
                              <div className="text-xs font-semibold text-foreground">{opt.label}</div>
                              <div className="text-[10px] text-muted-foreground">{opt.sub}</div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Quick Statement Presets */}
                      <div className="flex flex-wrap gap-1.5">
                        {cardStatementPresets.map((preset) => {
                          const active =
                            form.cardBillingCycle === preset.billingCycle &&
                            form.cardBillingMonthKey === preset.billingMonthKey &&
                            form.cardBillingPeriod === preset.billingPeriod;
                          return (
                            <button
                              key={preset.key}
                              type="button"
                              onClick={() =>
                                setForm((f) => ({
                                  ...f,
                                  cardBillingCycle: preset.billingCycle,
                                  cardBillingMonthKey: preset.billingMonthKey,
                                  cardBillingPeriod: preset.billingPeriod,
                                }))
                              }
                              className={cn(
                                'rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer',
                                active
                                  ? 'border-primary bg-primary/10 text-foreground'
                                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
                              )}
                            >
                              {preset.shortLabel}
                            </button>
                          );
                        })}
                      </div>

                      {/* Statement Month & Payday Cutoff */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label htmlFor="xmas-stmt-month" className="text-[11px] text-muted-foreground">
                            Statement Month
                          </Label>
                          <Input
                            id="xmas-stmt-month"
                            type="month"
                            value={form.cardBillingMonthKey}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                cardBillingMonthKey: e.target.value || monthKey,
                              }))
                            }
                            className="h-9 font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Payday Cutoff</Label>
                          <div className="grid grid-cols-2 gap-1">
                            {['5th', '20th'].map((pKey) => (
                              <button
                                key={pKey}
                                type="button"
                                onClick={() => setForm((f) => ({ ...f, cardBillingPeriod: pKey }))}
                                className={cn(
                                  'h-9 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                                  form.cardBillingPeriod === pKey
                                    ? 'border-primary bg-primary/10 text-foreground'
                                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
                                )}
                              >
                                {pKey}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-foreground">
                          Log in Card Statements &amp; sync to Monthly Budget
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {form.syncToCard
                            ? form.cardBillingCycle === 'future'
                              ? `Reserves credit limit, logs in Statements, and schedules into ${modalPreview.statementLabel} budget.`
                              : `Updates card balance, logs in Statements, and syncs to ${modalPreview.statementLabel} budget.`
                            : 'Budget-tracking only — keeps card Statements and target Monthly Budget unchanged.'}
                        </div>
                      </div>
                      <Switch
                        checked={form.syncToCard}
                        onCheckedChange={(v) => setForm((f) => ({ ...f, syncToCard: v }))}
                      />
                    </div>

                    {form.syncToCard && modalPreview.selectedCard && modalPreview.nextFb.cardAmount > 0 && (
                      <div className="pt-2 border-t border-border space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">
                            {modalPreview.selectedCard.name} Current Balance
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatPeso(modalPreview.curCardBalance, fakeMode)}{' '}
                            <span className="text-muted-foreground">→</span>{' '}
                            <span
                              className={cn(
                                'font-semibold',
                                modalPreview.cardLimit > 0 &&
                                  modalPreview.projectedCardBalance > modalPreview.cardLimit
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-foreground'
                              )}
                            >
                              {formatPeso(modalPreview.projectedCardBalance, fakeMode)}
                            </span>
                          </span>
                        </div>
                        {modalPreview.isFutureCycle && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">
                              Future Unbilled ({modalPreview.statementLabel})
                            </span>
                            <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                              {formatPeso(modalPreview.curCardFuture, fakeMode)}{' '}
                              <span className="text-muted-foreground">→</span>{' '}
                              <span className="font-semibold">
                                {formatPeso(modalPreview.projectedCardFuture, fakeMode)}
                              </span>
                            </span>
                          </div>
                        )}
                        {modalPreview.cardLimit > 0 && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">Available Credit</span>
                            <span className="font-mono tabular-nums">
                              {formatPeso(modalPreview.curCardAvail, fakeMode)}{' '}
                              <span className="text-muted-foreground">→</span>{' '}
                              <span
                                className={cn(
                                  'font-semibold',
                                  modalPreview.projectedCardAvail < 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                )}
                              >
                                {formatPeso(modalPreview.projectedCardAvail, fakeMode)}
                              </span>
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Bank Account Selector & Atomic Sync */}
            {showAccountControls && (
              <div className="rounded-lg border border-border bg-secondary/20 p-3.5 space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="xmas-account" className="flex items-center gap-1.5">
                    <Wallet className="h-3.5 w-3.5 text-muted-foreground" />
                    Bank / E-Wallet Account
                  </Label>
                  <NativeSelect
                    id="xmas-account"
                    value={form.accountId}
                    onChange={(e) => setForm((f) => ({ ...f, accountId: e.target.value }))}
                  >
                    <option value="">Select account...</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} · Bal {formatPeso(acc.balance, fakeMode)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-foreground">
                      Deduct from Account &amp; log in Transactions
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {form.syncToAccount
                        ? 'Deducts from account balance and logs a Christmas transaction automatically.'
                        : 'Budget-tracking only — keeps account balance unchanged.'}
                    </div>
                  </div>
                  <Switch
                    checked={form.syncToAccount}
                    onCheckedChange={(v) => setForm((f) => ({ ...f, syncToAccount: v }))}
                  />
                </div>
              </div>
            )}

            {/* Date, Note & Paid Switch */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="xmas-date">Date</Label>
                <Input
                  id="xmas-date"
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="xmas-note">Note (Optional)</Label>
                <Input
                  id="xmas-note"
                  value={form.note}
                  onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder="Store, delivery, or gift idea"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border px-3.5 py-2.5">
              <div>
                <div className="text-xs font-medium text-foreground">Mark as Paid</div>
                <div className="text-[11px] text-muted-foreground">Counts toward settled holiday progress</div>
              </div>
              <Switch
                checked={form.done}
                onCheckedChange={(v) => setForm((f) => ({ ...f, done: v }))}
              />
            </div>

            {/* Live Budget Limit & Pool Impact Preview */}
            <div className="rounded-lg border border-border bg-secondary/30 p-3.5 space-y-2 text-xs">
              <div className="font-medium text-foreground">Live Budget &amp; Funding Impact</div>

              {/* Whole Season Budget Limit Impact */}
              {modalPreview.projectedWholeStatus.limit > 0 && (
                <div className="space-y-1 pb-1.5 border-b border-border">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Whole {year} Planned Limit</span>
                    <span className="font-mono tabular-nums">
                      {formatPeso(yearAnalytics.totalPlanned, fakeMode)}{' '}
                      <span className="text-muted-foreground">→</span>{' '}
                      <span
                        className={cn(
                          'font-semibold',
                          modalPreview.projectedWholeStatus.status === 'over_limit'
                            ? 'text-rose-600 dark:text-rose-400'
                            : modalPreview.projectedWholeStatus.status === 'near_limit'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                        )}
                      >
                        {formatPeso(modalPreview.projectedYearPlanned, fakeMode)}
                      </span>
                      <span className="text-muted-foreground">
                        {' '}
                        / {formatPeso(modalPreview.projectedWholeStatus.limit, fakeMode)}
                      </span>
                    </span>
                  </div>

                  {modalPreview.projectedWholeStatus.status === 'over_limit' && (
                    <div className="flex items-start gap-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>
                        Over Limit by {formatPeso(modalPreview.projectedWholeStatus.overBy, fakeMode)} ({modalPreview.projectedWholeStatus.usedPct.toFixed(0)}%) — you can still save.
                      </span>
                    </div>
                  )}
                  {modalPreview.projectedWholeStatus.status === 'near_limit' && (
                    <div className="flex items-start gap-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>
                        Near Limit ({modalPreview.projectedWholeStatus.usedPct.toFixed(0)}% used · {formatPeso(modalPreview.projectedWholeStatus.remaining, fakeMode)} left).
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Optional Per-Category Cap Impact */}
              {modalPreview.projectedCatStatus.limit > 0 && (
                <div className="space-y-1 pb-1.5 border-b border-border">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      {getChristmasCategoryMeta(form.category).shortLabel} Planned Cap
                    </span>
                    <span className="font-mono tabular-nums">
                      <span
                        className={cn(
                          'font-semibold',
                          modalPreview.projectedCatStatus.status === 'over_limit'
                            ? 'text-rose-600 dark:text-rose-400'
                            : modalPreview.projectedCatStatus.status === 'near_limit'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                        )}
                      >
                        {formatPeso(modalPreview.projectedCatPlanned, fakeMode)}
                      </span>
                      <span className="text-muted-foreground">
                        {' '}
                        / {formatPeso(modalPreview.projectedCatStatus.limit, fakeMode)} ({modalPreview.projectedCatStatus.statusLabel})
                      </span>
                    </span>
                  </div>
                </div>
              )}

              {modalPreview.nextFb.thirteenthAmount > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">13th Month Remaining</span>
                  <span className="font-mono tabular-nums">
                    {formatPeso(thirteenthRemaining, fakeMode)}{' '}
                    <span className="text-muted-foreground">→</span>{' '}
                    <span
                      className={cn(
                        'font-semibold',
                        modalPreview.projectedThirteenthRemaining >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      )}
                    >
                      {formatPeso(modalPreview.projectedThirteenthRemaining, fakeMode)}
                    </span>
                  </span>
                </div>
              )}
              {modalPreview.nextFb.otherIncomeAmount > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Other Income Remaining</span>
                  <span className="font-mono tabular-nums">
                    {formatPeso(otherRemaining, fakeMode)}{' '}
                    <span className="text-muted-foreground">→</span>{' '}
                    <span
                      className={cn(
                        'font-semibold',
                        modalPreview.projectedOtherRemaining >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      )}
                    >
                      {formatPeso(modalPreview.projectedOtherRemaining, fakeMode)}
                    </span>
                  </span>
                </div>
              )}
              {modalPreview.nextFb.cardAmount > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">
                    Charged to {modalPreview.selectedCard?.name || 'Credit Card'} ({modalPreview.statementLabel})
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {formatPeso(modalPreview.nextFb.cardAmount, fakeMode)}
                    {form.syncToCard
                      ? modalPreview.isFutureCycle
                        ? ' · Future & Budget sync'
                        : ' · Statement & Budget sync'
                      : ' · Track only'}
                  </span>
                </div>
              )}
              {modalPreview.nextFb.salaryAmount > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Charged to Regular Salary</span>
                  <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                    {formatPeso(modalPreview.nextFb.salaryAmount, fakeMode)}
                  </span>
                </div>
              )}
              {modalPreview.nextFb.accountAmount > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">From Bank Account</span>
                  <span className="font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                    {formatPeso(modalPreview.nextFb.accountAmount, fakeMode)}
                  </span>
                </div>
              )}
            </div>
          </form>

          <div className="border-t border-border bg-card px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:py-3.5 shrink-0">
            <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                className="w-full sm:w-auto order-2 sm:order-1 min-h-[44px] sm:min-h-[38px]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="christmas-expense-form"
                className="w-full sm:w-auto order-1 sm:order-2 min-h-[44px] sm:min-h-[38px]"
              >
                {editingId ? 'Save Changes' : 'Save Christmas Expense'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
