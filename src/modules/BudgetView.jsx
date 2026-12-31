import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Trash2,
  Pencil,
  CalendarRange,
  Copy,
  X,
  ArrowDown,
  ArrowRightLeft,
  ArrowRight,
  ArrowUp,
  CreditCard,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  Clock,
  SlidersHorizontal,
  RotateCcw,
  Wallet,
  LayoutTemplate,
  RefreshCw,
  Download,
  GripVertical,
  Gift,
} from 'lucide-react';
import ChristmasBudgetPanel from '@/components/budget/ChristmasBudgetPanel';
import {
  FullMonthTemplateEditor,
  ApplyMonthOverridesPanel,
} from '@/components/budget/FullMonthTemplateSection';
import {
  SPLIT_MODES,
  applyOverridesToMonthlyItems,
  computeCutoffSplit,
  materializeCutoffListsFromMonthly,
  mergeCutoffListsToMonthlyItems,
  normalizeMonthlyTemplateItem,
  removeMonthlyItemFromCutoff,
  updateMonthlyItemFromCutoffEdit,
} from '@/lib/budgetTemplateEngine';
import useInteractiveTable from '@/hooks/useInteractiveTable';
import {
  SortableFilterableHead,
  TableActiveControlsBar,
  TableDragCell,
  TableDragHead,
  getDragRowClassName,
} from '@/components/ui/DataTableControls';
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
  Checkbox,
  Progress,
  EmptyState,
} from '@/components/ui/primitives';
import {
  DEFAULT_OT_CONFIG,
  EXTRA_INCOME_CATEGORIES,
  INCOME_VIEW_MODES,
  MONTH_NAMES,
  applyMasterTemplateToMonth,
  buildCutoffInfo,
  buildMasterTemplateSnapshot,
  calcCutoffInsights,
  calcIncomeViewComparisons,
  calcMonth,
  calcMonthlyHealth,
  calcSummary,
  classifyExpense,
  cn,
  computeDoleRates,
  computeOffsetSplitPreview,
  cutoffToOrdinal,
  describeCutoffDistance,
  formatPeso,
  getCardBudgetPlan,
  getExpenseBalanceMeta,
  getExpenseOffsetMeta,
  getExtraIncomeCategoryLabel,
  getExtraIncomeSummary,
  getMasterTemplate,
  getNextCutoff,
  getNextMonthSameCutoff,
  getOtConfig,
  isChristmasSeasonEnabled,
  makeDefaultMonthData,
  makeDefaultPeriod,
  makeKey,
  matchDebtByName,
  normalizeIncomeViewMode,
  parseKey,
  reorderArray,
  resolveCardBillingAmount,
} from '@/lib/utils';

const INCOME_VIEW_STORAGE_KEY = 'budget_income_view_mode';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { DataPagination, PageSizeSelect } from '@/components/ui/data-pagination';

function formatCarryOverBreakdown(cf, fakeMode) {
  if (!cf) return '';
  const parts = [];
  if ((Number(cf.remaining) || 0) > 0) parts.push(`${formatPeso(cf.remaining, fakeMode)} rem`);
  if ((Number(cf.interest) || 0) > 0) {
    const rateTxt = cf.interestRate > 0 ? ` (${cf.interestRate}%)` : '';
    parts.push(`+${formatPeso(cf.interest, fakeMode)} int${rateTxt}`);
  }
  if ((Number(cf.newCharges) || 0) > 0) parts.push(`+${formatPeso(cf.newCharges, fakeMode)} new`);
  const summary = parts.join(' ');
  const noteTxt = cf.note ? ` · ${cf.note}` : '';
  return `From ${cf.sourceLabel || 'prev cutoff'}${summary ? `: ${summary}` : ''}${noteTxt}`;
}

function dtiToneClass(status) {
  if (status === 'High') return 'text-rose-600 dark:text-rose-400';
  if (status === 'Watch') return 'text-amber-600 dark:text-amber-400';
  return 'text-emerald-600 dark:text-emerald-400';
}

function formatMomDelta(delta, invertGood = false) {
  if (delta === null || delta === undefined || Number.isNaN(delta)) return null;
  const rounded = Math.abs(delta).toFixed(1);
  const sign = delta > 0 ? '+' : delta < 0 ? '-' : '';
  const isPositiveOutcome = invertGood ? delta <= 0 : delta >= 0;
  return {
    text: `${sign}${rounded}%`,
    isPositiveOutcome,
    isUp: delta > 0,
  };
}

export default function BudgetView({
  budgetData = {},
  setBudgetData,
  debts = [],
  setDebts = () => {},
  accounts = [],
  setAccounts = () => {},
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  canUpdate = true,
  setTab,
}) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [monthIdx, setMonthIdx] = useState(now.getMonth());
  const [activeTab, setActiveTab] = useState(now.getDate() <= 15 ? '5th' : '20th');
  const [onlyUnpaid, setOnlyUnpaid] = useState(false);
  const [onlyOffset, setOnlyOffset] = useState(false);

  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [editingIdx, setEditingIdx] = useState(null);
  const [expenseForm, setExpenseForm] = useState({
    name: '',
    budget: '',
    amount: '',
    done: false,
    linkedDebtId: '',
    billingMode: 'manual',
    syncToDebt: false,
    offsetAccountId: '',
    offsetAmount: '',
    offsetNote: '',
    syncOffsetToAccount: false,
  });
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState(null);

  const [offsetModalOpen, setOffsetModalOpen] = useState(false);
  const [offsetIdx, setOffsetIdx] = useState(null);
  const [offsetForm, setOffsetForm] = useState({
    accountId: '',
    amount: '',
    note: '',
    syncToAccount: false,
    markPaid: false,
    markPaidTouched: false,
  });

  const [carryOverOpen, setCarryOverOpen] = useState(false);
  const [carryOverIdx, setCarryOverIdx] = useState(null);
  const [carryOverForm, setCarryOverForm] = useState({
    destPreset: 'next-cutoff',
    targetYear: now.getFullYear(),
    targetMonthIdx: now.getMonth(),
    targetPeriodKey: '20th',
    remaining: '0',
    interestMode: 'percent',
    interestRate: '0',
    interestFlat: '0',
    newCharges: '0',
    note: '',
    mergeMode: 'add',
    sourceAction: 'keep',
    includeInTargetActual: true,
    markCurrentPaid: true,
    linkedDebtId: '',
    syncToDebt: false,
  });

  const [otConfigOpen, setOtConfigOpen] = useState(false);
  const [doleCalcExpanded, setDoleCalcExpanded] = useState(false);
  const [otConfigForm, setOtConfigForm] = useState({
    monthlyBaseSalary: String(DEFAULT_OT_CONFIG.monthlyBaseSalary),
    workHoursPerMonth: String(DEFAULT_OT_CONFIG.workHoursPerMonth),
    weekdayRate: String(DEFAULT_OT_CONFIG.weekdayRate),
    weekendRate: String(DEFAULT_OT_CONFIG.weekendRate),
    weekendOtRate: String(DEFAULT_OT_CONFIG.weekendOtRate),
    taxRatePct: String(DEFAULT_OT_CONFIG.taxRatePct),
  });

  // Master Monthly Budget Template Modal State
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateModalTab, setTemplateModalTab] = useState('edit');
  const [templateEditPeriod, setTemplateEditPeriod] = useState('full');
  const [templateDraft, setTemplateDraft] = useState({
    salary5th: '',
    salary20th: '',
    monthlyItems: [],
  });
  const [templateCardPlans, setTemplateCardPlans] = useState({});
  const [applyOverrides, setApplyOverrides] = useState({});
  const [newTplItem, setNewTplItem] = useState({
    name: '',
    budget: '',
    splitMode: SPLIT_MODES.FIFTY_FIFTY,
    defaultActualMode: 'same',
  });
  const [applyOptions, setApplyOptions] = useState({
    mode: 'merge',
    refreshLinkedCards: true,
    preserveRollovers: true,
  });

  // Additional / Unexpected Income Modal State
  const [extraIncomeDialogOpen, setExtraIncomeDialogOpen] = useState(false);
  const [editingExtraIncomeId, setEditingExtraIncomeId] = useState(null);
  const [confirmDeleteExtraId, setConfirmDeleteExtraId] = useState(null);
  const [extraIncomeForm, setExtraIncomeForm] = useState({
    label: '',
    category: 'tax-refund',
    amount: '',
    date: new Date().toISOString().slice(0, 10),
    note: '',
    syncToAccount: false,
    accountId: '',
  });

  // Planned Bills & Expenses drag-and-drop & manual reorder state
  const [armedExpenseIdx, setArmedExpenseIdx] = useState(null);
  const [draggingExpenseIdx, setDraggingExpenseIdx] = useState(null);
  const [dragOverExpenseIdx, setDragOverExpenseIdx] = useState(null);

  // Active Income Dashboard Lens ('base' | 'salary_ot' | 'mixed') — remembered across visits
  const [incomeViewMode, setIncomeViewModeState] = useState(() => {
    try {
      const saved = window.localStorage.getItem(INCOME_VIEW_STORAGE_KEY);
      return normalizeIncomeViewMode(saved, 'salary_ot');
    } catch {
      return 'salary_ot';
    }
  });

  const setIncomeViewMode = (nextMode) => {
    const normalized = normalizeIncomeViewMode(nextMode, 'salary_ot');
    setIncomeViewModeState(normalized);
    try {
      window.localStorage.setItem(INCOME_VIEW_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage write errors in restricted browsing contexts
    }
  };

  const activeIncomeMeta = useMemo(
    () => INCOME_VIEW_MODES.find((m) => m.key === incomeViewMode) || INCOME_VIEW_MODES[1],
    [incomeViewMode]
  );

  const otConfig = useMemo(() => getOtConfig(budgetData), [budgetData]);
  const instPlans = useMemo(
    () => (Array.isArray(budgetData?.installmentPlans) ? budgetData.installmentPlans : []),
    [budgetData?.installmentPlans]
  );
  const masterTemplate = useMemo(() => getMasterTemplate(budgetData), [budgetData]);

  const monthKey = makeKey(year, monthIdx);
  const monthData = budgetData[monthKey] || makeDefaultMonthData(false);
  const periodKey = activeTab === '20th' ? '20th' : '5th';
  const periodData = monthData[periodKey] || makeDefaultPeriod(false);

  const nextCutoff = useMemo(
    () => getNextCutoff(year, monthIdx, periodKey),
    [year, monthIdx, periodKey]
  );

  const nextMonthSameCutoff = useMemo(
    () => getNextMonthSameCutoff(year, monthIdx, periodKey),
    [year, monthIdx, periodKey]
  );

  const currentCutoffLabel = useMemo(
    () => `${(MONTH_NAMES[monthIdx] || 'Jan').slice(0, 3)} ${periodKey}`,
    [monthIdx, periodKey]
  );

  const debtsById = useMemo(() => {
    const map = {};
    (debts || []).forEach((d) => {
      if (d?.id) map[d.id] = d;
    });
    return map;
  }, [debts]);

  const accountsById = useMemo(() => {
    const map = {};
    (accounts || []).forEach((a) => {
      if (a?.id) map[a.id] = a;
    });
    return map;
  }, [accounts]);

  const monthStats = useMemo(
    () => calcMonth(monthData, otConfig, incomeViewMode),
    [monthData, otConfig, incomeViewMode]
  );
  const periodStats = useMemo(
    () => calcSummary(periodData, otConfig, incomeViewMode),
    [periodData, otConfig, incomeViewMode]
  );

  const cutoffInsights = useMemo(
    () => calcCutoffInsights(periodData, budgetData, year, monthIdx, periodKey, incomeViewMode),
    [periodData, budgetData, year, monthIdx, periodKey, incomeViewMode]
  );

  const salaryRunway = cutoffInsights.salaryRunway;
  const extraIncomeSummary = useMemo(() => getExtraIncomeSummary(periodData), [periodData]);

  const christmasEnabled = useMemo(() => isChristmasSeasonEnabled(budgetData), [budgetData]);
  const isMonthScope = activeTab === 'overview' || activeTab === 'christmas';

  const handleToggleChristmasSeason = (nextEnabled) => {
    if (readOnly || !canWrite) return;
    setBudgetData((prev) => ({
      ...(prev || {}),
      seasonalConfig: {
        ...(prev?.seasonalConfig || {}),
        christmasEnabled: Boolean(nextEnabled),
      },
    }));
    if (!nextEnabled && activeTab === 'christmas') {
      setActiveTab('5th');
    }
    toast.success(
      nextEnabled
        ? 'Seasonal Christmas tab enabled in Monthly Budget'
        : 'Christmas tab hidden — all recorded holiday totals stay accounted for in Mixed & Christmas Analytics'
    );
  };

  const incomeComparisons = useMemo(
    () =>
      calcIncomeViewComparisons({
        activeTab: isMonthScope ? 'overview' : activeTab,
        periodData,
        budgetData,
        year,
        monthIdx,
        periodKey,
      }),
    [isMonthScope, activeTab, periodData, budgetData, year, monthIdx, periodKey]
  );

  const extraIncomeImpactPreview = useMemo(() => {
    const enteredAmount = Math.max(0, Number(extraIncomeForm.amount) || 0);
    const prevEntry = editingExtraIncomeId
      ? extraIncomeSummary.items.find((it) => it.id === editingExtraIncomeId)
      : null;
    const prevAmount = prevEntry ? prevEntry.amount : 0;
    const delta = enteredAmount - prevAmount;
    const currentTakeHome = salaryRunway.mixedTakeHome;
    const projectedTakeHome = Math.max(0, currentTakeHome + delta);
    const currentRemaining = currentTakeHome - salaryRunway.totalSalaryFunded;
    const projectedRemaining = currentRemaining + delta;
    return {
      enteredAmount,
      delta,
      currentTakeHome,
      projectedTakeHome,
      currentRemaining,
      projectedRemaining,
    };
  }, [
    extraIncomeForm.amount,
    editingExtraIncomeId,
    extraIncomeSummary.items,
    salaryRunway.mixedTakeHome,
    salaryRunway.totalSalaryFunded,
  ]);

  const monthlyHealth = useMemo(
    () => calcMonthlyHealth(budgetData, year, monthIdx, incomeViewMode),
    [budgetData, year, monthIdx, incomeViewMode]
  );

  const activeStats = isMonthScope
    ? {
        income: monthStats.income,
        expenses: monthStats.expenses,
        paid: monthStats.paidExpenses ?? (monthStats.s5.paidExpenses + monthStats.s20.paidExpenses),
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

  const renderIncomeModeSwitcher = (ariaLabel = 'Select income dashboard view') => (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex items-center rounded-lg border border-border bg-secondary/45 p-0.5 max-w-full overflow-x-auto"
    >
      {INCOME_VIEW_MODES.map((m) => {
        const isActive = incomeViewMode === m.key;
        return (
          <button
            key={m.key}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => setIncomeViewMode(m.key)}
            className={cn(
              'px-2.5 py-1.5 sm:py-1 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
              isActive
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {m.shortLabel}
          </button>
        );
      })}
    </div>
  );

  const unrolledRemainingItems = useMemo(() => {
    return (periodData.expenses || [])
      .map((item, idx) => ({ item, idx, meta: getExpenseBalanceMeta(item) }))
      .filter(({ item, meta }) => meta.isObligation && meta.remaining > 0 && !item.carryOverTo);
  }, [periodData.expenses]);

  const totalUnrolledRemaining = useMemo(
    () => unrolledRemainingItems.reduce((s, r) => s + r.meta.remaining, 0),
    [unrolledRemainingItems]
  );

  const openOtConfigModal = () => {
    setOtConfigForm({
      monthlyBaseSalary: String(otConfig.monthlyBaseSalary),
      workHoursPerMonth: String(otConfig.workHoursPerMonth),
      weekdayRate: String(otConfig.weekdayRate),
      weekendRate: String(otConfig.weekendRate),
      weekendOtRate: String(otConfig.weekendOtRate),
      taxRatePct: String(otConfig.taxRatePct),
    });
    setDoleCalcExpanded(false);
    setOtConfigOpen(true);
  };

  const applyDoleRatesToForm = () => {
    const dole = computeDoleRates(otConfigForm.monthlyBaseSalary, otConfigForm.workHoursPerMonth);
    setOtConfigForm((f) => ({
      ...f,
      weekdayRate: String(dole.weekdayRate),
      weekendRate: String(dole.weekendRate),
      weekendOtRate: String(dole.weekendOtRate),
    }));
    toast.success('Calculated DOLE rates from your monthly base salary');
  };

  const resetOtConfigFormToDefaults = () => {
    setOtConfigForm({
      monthlyBaseSalary: String(DEFAULT_OT_CONFIG.monthlyBaseSalary),
      workHoursPerMonth: String(DEFAULT_OT_CONFIG.workHoursPerMonth),
      weekdayRate: String(DEFAULT_OT_CONFIG.weekdayRate),
      weekendRate: String(DEFAULT_OT_CONFIG.weekendRate),
      weekendOtRate: String(DEFAULT_OT_CONFIG.weekendOtRate),
      taxRatePct: String(DEFAULT_OT_CONFIG.taxRatePct),
    });
  };

  const handleSaveOtConfig = (e) => {
    e.preventDefault();
    if (readOnly) return;
    const nextConfig = {
      monthlyBaseSalary: Math.max(0, Number(otConfigForm.monthlyBaseSalary) || 0),
      workHoursPerMonth: Math.max(1, Number(otConfigForm.workHoursPerMonth) || 174),
      weekdayRate: Math.max(0, Number(otConfigForm.weekdayRate) || 0),
      weekendRate: Math.max(0, Number(otConfigForm.weekendRate) || 0),
      weekendOtRate: Math.max(0, Number(otConfigForm.weekendOtRate) || 0),
      taxRatePct: Math.min(100, Math.max(0, Number(otConfigForm.taxRatePct) || 0)),
    };
    setBudgetData((prev) => ({
      ...prev,
      otConfig: nextConfig,
    }));
    setOtConfigOpen(false);
    toast.success('Overtime rates and tax settings saved');
  };

  const otConfigPreview = useMemo(() => {
    const dole = computeDoleRates(otConfigForm.monthlyBaseSalary, otConfigForm.workHoursPerMonth);
    const wdRate = Math.max(0, Number(otConfigForm.weekdayRate) || 0);
    const weRate = Math.max(0, Number(otConfigForm.weekendRate) || 0);
    const weOtRate = Math.max(0, Number(otConfigForm.weekendOtRate) || 0);
    const taxPct = Math.min(100, Math.max(0, Number(otConfigForm.taxRatePct) || 0));
    const taxMul = taxPct / 100;
    const makeRow = (label, shortLabel, rate) => ({
      label,
      shortLabel,
      gross: rate,
      tax: rate * taxMul,
      net: rate * (1 - taxMul),
    });
    return {
      hourlyRate: dole.hourlyRate,
      baseSalaryNum: Math.max(0, Number(otConfigForm.monthlyBaseSalary) || 0),
      taxPct,
      rows: [
        makeRow('Weekday OT', 'Weekday OT', wdRate),
        makeRow('Weekend / Rest Day', 'Weekend', weRate),
        makeRow('Rest Day >8h', 'Rest Day >8h', weOtRate),
      ],
    };
  }, [otConfigForm]);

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

  const jumpToCutoff = (targetMonthKey, targetPeriodKey) => {
    const parsed = parseKey(targetMonthKey);
    setYear(parsed.year);
    setMonthIdx(parsed.monthIdx);
    setActiveTab(targetPeriodKey === '20th' ? '20th' : '5th');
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
    const cleanTemplateItem = (e) => {
      const { carryOverTo, carryOverFrom, syncedDebtPaid, offset, ...rest } = e;
      return { ...rest, done: false };
    };
    setBudgetData((prev) => ({
      ...prev,
      [monthKey]: {
        '5th': {
          salary: source['5th']?.salary || 0,
          ot: { weekday: 0, weekend: 0, weekendOt: 0 },
          extraIncomes: [],
          expenses: (source['5th']?.expenses || []).map(cleanTemplateItem),
        },
        '20th': {
          salary: source['20th']?.salary || 0,
          ot: { weekday: 0, weekend: 0, weekendOt: 0 },
          extraIncomes: [],
          expenses: (source['20th']?.expenses || []).map(cleanTemplateItem),
        },
      },
    }));
    toast.success(`Copied template from ${MONTH_NAMES[prevMi]} ${prevYear}`);
  };

  const applyDebtDeltaSync = (debtId, previousSyncedPaid, newPaidAmount) => {
    if (!debtId || !setDebts) return { synced: false, delta: 0, cardName: '' };
    const card = debtsById[debtId];
    if (!card) return { synced: false, delta: 0, cardName: '' };
    const prevVal = Math.max(0, Number(previousSyncedPaid) || 0);
    const nextVal = Math.max(0, Number(newPaidAmount) || 0);
    const delta = nextVal - prevVal;
    if (delta === 0) return { synced: true, delta: 0, cardName: card.name };
    setDebts((prev) =>
      prev.map((d) =>
        d.id === debtId
          ? { ...d, balance: Math.max(0, (Number(d.balance) || 0) - delta) }
          : d
      )
    );
    return { synced: true, delta, cardName: card.name };
  };

  const applyDebitHistoryMutation = (prevHistory, txMutation) => {
    if (!txMutation) return prevHistory;
    const list = Array.isArray(prevHistory) ? [...prevHistory] : [];
    if (txMutation.action === 'remove') {
      return list.filter((t) => t.id !== txMutation.txId);
    }
    if (txMutation.action === 'upsert' && txMutation.entry) {
      const idx = list.findIndex((t) => t.id === txMutation.entry.id);
      if (idx >= 0) {
        list[idx] = txMutation.entry;
        return list;
      }
      return [txMutation.entry, ...list];
    }
    return list;
  };

  const reconcileAccountOffset = ({
    prevOffset,
    nextAccountId,
    nextAmount,
    wantSync,
    expenseName,
    note = '',
  }) => {
    const prevSyncedAccId = prevOffset?.syncedAccountId || '';
    const prevSyncedAmt = Math.max(0, Number(prevOffset?.syncedAccountAmount) || 0);
    const prevTxId = prevOffset?.txId || '';

    const nextAcc = nextAccountId ? accountsById[nextAccountId] : null;
    const cleanAmount = Math.max(0, Number(nextAmount) || 0);
    const hasNextOffset = Boolean(nextAcc && cleanAmount > 0);
    const shouldSync = Boolean(hasNextOffset && wantSync);

    const deltas = {};
    let nextSyncedAccId = '';
    let nextSyncedAmt = 0;
    let nextTxId = '';
    let txMutation = null;
    let syncToastNote = '';

    const todayStr = new Date().toISOString().slice(0, 10);
    const cleanNote = String(note || '').trim();

    if (!shouldSync) {
      if (prevSyncedAccId && prevSyncedAmt > 0) {
        deltas[prevSyncedAccId] = (deltas[prevSyncedAccId] || 0) + prevSyncedAmt;
        const oldName = accountsById[prevSyncedAccId]?.name || prevOffset?.accountName || 'account';
        syncToastNote = ` · Refunded ${formatPeso(prevSyncedAmt, fakeMode)} to ${oldName}`;
      }
      if (prevTxId) {
        txMutation = { action: 'remove', txId: prevTxId };
      }
    } else {
      if (prevSyncedAccId && prevSyncedAccId === nextAccountId) {
        const diff = cleanAmount - prevSyncedAmt;
        if (diff !== 0) {
          deltas[nextAccountId] = (deltas[nextAccountId] || 0) - diff;
          syncToastNote =
            diff > 0
              ? ` · Deducted ${formatPeso(diff, fakeMode)} from ${nextAcc.name}`
              : ` · Refunded ${formatPeso(Math.abs(diff), fakeMode)} to ${nextAcc.name}`;
        }
      } else {
        if (prevSyncedAccId && prevSyncedAmt > 0) {
          deltas[prevSyncedAccId] = (deltas[prevSyncedAccId] || 0) + prevSyncedAmt;
        }
        deltas[nextAccountId] = (deltas[nextAccountId] || 0) - cleanAmount;
        syncToastNote = ` · Deducted ${formatPeso(cleanAmount, fakeMode)} from ${nextAcc.name}`;
      }
      nextSyncedAccId = nextAccountId;
      nextSyncedAmt = cleanAmount;
      nextTxId = prevTxId || `off-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      txMutation = {
        action: 'upsert',
        entry: {
          id: nextTxId,
          accountId: nextAccountId,
          accountName: nextAcc.name,
          amount: cleanAmount,
          description: `Bill Offset: ${expenseName} (${currentCutoffLabel})${cleanNote ? ` · ${cleanNote}` : ''}`,
          date: prevOffset?.date || todayStr,
          period: periodKey,
          isCredit: false,
          excludeFromBudget: true,
          budgetOffsetMeta: {
            monthKey,
            periodKey,
            expenseName,
          },
          timestamp: new Date().toISOString(),
        },
      };
    }

    const deltaKeys = Object.keys(deltas);
    if (deltaKeys.length > 0 && setAccounts) {
      setAccounts((prev) =>
        (prev || []).map((a) =>
          Object.prototype.hasOwnProperty.call(deltas, a.id)
            ? { ...a, balance: Math.max(0, (Number(a.balance) || 0) + deltas[a.id]) }
            : a
        )
      );
    }

    const nextOffsetObj = hasNextOffset
      ? {
          accountId: nextAccountId,
          accountName: nextAcc.name,
          amount: cleanAmount,
          note: cleanNote,
          date: prevOffset?.date || todayStr,
          syncedAccountId: nextSyncedAccId || undefined,
          syncedAccountAmount: nextSyncedAmt > 0 ? nextSyncedAmt : undefined,
          txId: nextTxId || undefined,
        }
      : undefined;

    return { nextOffsetObj, txMutation, syncToastNote };
  };

  const reconcileExtraIncomeDeposit = ({
    prevDeposit,
    nextAccountId,
    nextAmount,
    wantSync,
    label,
    category,
    date,
    note = '',
  }) => {
    const prevSyncedAccId = prevDeposit?.syncedAccountId || '';
    const prevSyncedAmt = Math.max(0, Number(prevDeposit?.syncedAccountAmount) || 0);
    const prevTxId = prevDeposit?.txId || '';

    const nextAcc = nextAccountId ? accountsById[nextAccountId] : null;
    const cleanAmount = Math.max(0, Number(nextAmount) || 0);
    const shouldSync = Boolean(wantSync && nextAcc && cleanAmount > 0);

    const deltas = {};
    let nextSyncedAccId = '';
    let nextSyncedAmt = 0;
    let nextTxId = '';
    let txMutation = null;
    let syncToastNote = '';

    const todayStr = new Date().toISOString().slice(0, 10);
    const cleanDate = date || prevDeposit?.date || todayStr;
    const cleanNote = String(note || '').trim();

    if (!shouldSync) {
      if (prevSyncedAccId && prevSyncedAmt > 0) {
        deltas[prevSyncedAccId] = (deltas[prevSyncedAccId] || 0) - prevSyncedAmt;
        const oldName = accountsById[prevSyncedAccId]?.name || prevDeposit?.accountName || 'account';
        syncToastNote = ` · Reversed ${formatPeso(prevSyncedAmt, fakeMode)} from ${oldName}`;
      }
      if (prevTxId) {
        txMutation = { action: 'remove', txId: prevTxId };
      }
    } else {
      if (prevSyncedAccId && prevSyncedAccId === nextAccountId) {
        const diff = cleanAmount - prevSyncedAmt;
        if (diff !== 0) {
          deltas[nextAccountId] = (deltas[nextAccountId] || 0) + diff;
          syncToastNote =
            diff > 0
              ? ` · Credited +${formatPeso(diff, fakeMode)} to ${nextAcc.name}`
              : ` · Adjusted -${formatPeso(Math.abs(diff), fakeMode)} on ${nextAcc.name}`;
        }
      } else {
        if (prevSyncedAccId && prevSyncedAmt > 0) {
          deltas[prevSyncedAccId] = (deltas[prevSyncedAccId] || 0) - prevSyncedAmt;
        }
        deltas[nextAccountId] = (deltas[nextAccountId] || 0) + cleanAmount;
        syncToastNote = ` · Deposited ${formatPeso(cleanAmount, fakeMode)} to ${nextAcc.name}`;
      }
      nextSyncedAccId = nextAccountId;
      nextSyncedAmt = cleanAmount;
      nextTxId = prevTxId || `inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      txMutation = {
        action: 'upsert',
        entry: {
          id: nextTxId,
          accountId: nextAccountId,
          accountName: nextAcc.name,
          amount: cleanAmount,
          description: `Extra Income: ${label} (${currentCutoffLabel})${cleanNote ? ` · ${cleanNote}` : ''}`,
          date: cleanDate,
          period: periodKey,
          isCredit: true,
          excludeFromBudget: true,
          budgetExtraIncomeMeta: {
            monthKey,
            periodKey,
            label,
            category,
          },
          timestamp: new Date().toISOString(),
        },
      };
    }

    const deltaKeys = Object.keys(deltas);
    if (deltaKeys.length > 0 && setAccounts) {
      setAccounts((prev) =>
        (prev || []).map((a) =>
          Object.prototype.hasOwnProperty.call(deltas, a.id)
            ? { ...a, balance: Math.max(0, (Number(a.balance) || 0) + deltas[a.id]) }
            : a
        )
      );
    }

    const nextDepositObj = shouldSync
      ? {
          accountId: nextAccountId,
          accountName: nextAcc.name,
          date: cleanDate,
          syncedAccountId: nextSyncedAccId,
          syncedAccountAmount: nextSyncedAmt,
          txId: nextTxId,
        }
      : undefined;

    return { nextDepositObj, txMutation, syncToastNote };
  };

  const openAddExtraIncome = (presetCategory = 'tax-refund') => {
    const presetMeta = EXTRA_INCOME_CATEGORIES.find((c) => c.key === presetCategory);
    setEditingExtraIncomeId(null);
    setExtraIncomeForm({
      label: presetCategory === 'tax-refund' ? 'Tax Refund' : (presetMeta?.label || ''),
      category: presetCategory,
      amount: '',
      date: new Date().toISOString().slice(0, 10),
      note: '',
      syncToAccount: false,
      accountId: accounts[0]?.id || '',
    });
    setExtraIncomeDialogOpen(true);
  };

  const openEditExtraIncome = (item) => {
    const isSynced = Boolean(
      item.deposit && item.deposit.syncedAccountId && Number(item.deposit.syncedAccountAmount) > 0
    );
    setEditingExtraIncomeId(item.id);
    setExtraIncomeForm({
      label: item.label || '',
      category: item.category || 'other',
      amount: String(item.amount ?? ''),
      date: item.date || new Date().toISOString().slice(0, 10),
      note: item.note || '',
      syncToAccount: isSynced,
      accountId: item.deposit?.accountId || accounts[0]?.id || '',
    });
    setExtraIncomeDialogOpen(true);
  };

  const handleSaveExtraIncome = (e) => {
    e.preventDefault();
    if (readOnly) return;
    if (editingExtraIncomeId ? !canUpdate : !canWrite) return;

    const cleanLabel = extraIncomeForm.label.trim();
    const cleanAmount = Math.max(0, Number(extraIncomeForm.amount) || 0);
    if (!cleanLabel) {
      toast.error('Please enter an income label (e.g. Tax Refund).');
      return;
    }
    if (cleanAmount <= 0) {
      toast.error('Please enter an amount greater than ₱0.');
      return;
    }
    if (extraIncomeForm.syncToAccount && !extraIncomeForm.accountId) {
      toast.error('Select an account to deposit this income into, or turn off account deposit.');
      return;
    }

    const prevItem = editingExtraIncomeId
      ? extraIncomeSummary.items.find((it) => it.id === editingExtraIncomeId)
      : null;

    const { nextDepositObj, txMutation, syncToastNote } = reconcileExtraIncomeDeposit({
      prevDeposit: prevItem?.deposit,
      nextAccountId: extraIncomeForm.accountId,
      nextAmount: cleanAmount,
      wantSync: extraIncomeForm.syncToAccount,
      label: cleanLabel,
      category: extraIncomeForm.category,
      date: extraIncomeForm.date,
      note: extraIncomeForm.note,
    });

    const entryId =
      editingExtraIncomeId || `xinc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextItem = {
      id: entryId,
      label: cleanLabel,
      category: extraIncomeForm.category || 'other',
      amount: cleanAmount,
      date: extraIncomeForm.date || new Date().toISOString().slice(0, 10),
      note: String(extraIncomeForm.note || '').trim(),
      ...(nextDepositObj ? { deposit: nextDepositObj } : {}),
    };

    setBudgetData((prev) => {
      const md = prev[monthKey] || makeDefaultMonthData(false);
      const pd = md[periodKey] || makeDefaultPeriod(false);
      const list = Array.isArray(pd.extraIncomes) ? [...pd.extraIncomes] : [];
      if (editingExtraIncomeId) {
        const idx = list.findIndex((it) => it.id === editingExtraIncomeId);
        if (idx >= 0) list[idx] = nextItem;
        else list.push(nextItem);
      } else {
        list.push(nextItem);
      }
      const nextState = {
        ...prev,
        [monthKey]: {
          ...md,
          [periodKey]: { ...pd, extraIncomes: list },
        },
      };
      if (txMutation) {
        nextState.debitHistory = applyDebitHistoryMutation(prev.debitHistory, txMutation);
      }
      return nextState;
    });

    toast.success(
      `${editingExtraIncomeId ? 'Updated' : 'Added'} ${cleanLabel} (+${formatPeso(cleanAmount, fakeMode)})${syncToastNote}`
    );
    setExtraIncomeDialogOpen(false);
  };

  const handleDeleteExtraIncome = (item) => {
    if (readOnly || !canUpdate || !item) return;
    const { txMutation, syncToastNote } = reconcileExtraIncomeDeposit({
      prevDeposit: item.deposit,
      nextAccountId: '',
      nextAmount: 0,
      wantSync: false,
      label: item.label,
      category: item.category,
      date: item.date,
      note: item.note,
    });

    setBudgetData((prev) => {
      const md = prev[monthKey] || makeDefaultMonthData(false);
      const pd = md[periodKey] || makeDefaultPeriod(false);
      const list = (Array.isArray(pd.extraIncomes) ? pd.extraIncomes : []).filter(
        (it) => it.id !== item.id
      );
      const nextState = {
        ...prev,
        [monthKey]: {
          ...md,
          [periodKey]: { ...pd, extraIncomes: list },
        },
      };
      if (txMutation) {
        nextState.debitHistory = applyDebitHistoryMutation(prev.debitHistory, txMutation);
      }
      return nextState;
    });

    setConfirmDeleteExtraId(null);
    toast.success(`Removed ${item.label}${syncToastNote}`);
  };

  const openMasterTemplateModal = (initialTab = 'edit') => {
    const tpl = getMasterTemplate(budgetData);
    setTemplateDraft({
      salary5th: tpl['5th'].salary > 0 ? String(tpl['5th'].salary) : '',
      salary20th: tpl['20th'].salary > 0 ? String(tpl['20th'].salary) : '',
      monthlyItems: (tpl.monthlyItems || []).map((it, idx) => {
        const normalized = normalizeMonthlyTemplateItem(it, idx);
        return {
          ...normalized,
          monthlyTotalInput: String(normalized.monthlyTotal),
        };
      }),
    });
    const planMap = {};
    (debts || []).forEach((card) => {
      const p = getCardBudgetPlan(card);
      planMap[card.id] = {
        included: p.included,
        periodKey: p.periodKey,
        billingMode: p.billingMode,
        manualAmount: p.manualAmount > 0 ? String(p.manualAmount) : '',
      };
    });
    setTemplateCardPlans(planMap);
    setApplyOverrides({});
    setNewTplItem({
      name: '',
      budget: '',
      splitMode: SPLIT_MODES.FIFTY_FIFTY,
      defaultActualMode: 'same',
    });
    setTemplateEditPeriod('full');
    const existingCount =
      (monthData['5th']?.expenses?.length || 0) + (monthData['20th']?.expenses?.length || 0);
    setApplyOptions({
      mode: existingCount > 0 ? 'merge' : 'replace',
      refreshLinkedCards: true,
      preserveRollovers: true,
    });
    setTemplateModalTab(initialTab);
    setTemplateModalOpen(true);
  };

  const handleCaptureCurrentMonthToTemplate = () => {
    const nextCardPlans = { ...templateCardPlans };
    const extractPeriod = (pKey) => {
      const pd = monthData[pKey] || makeDefaultPeriod(false);
      const fixedRows = [];
      (pd.expenses || []).forEach((exp, idx) => {
        const matchedDebt = exp.linkedDebtId
          ? debtsById[exp.linkedDebtId]
          : matchDebtByName(exp.name, debts);
        if (matchedDebt) {
          const curPlan = nextCardPlans[matchedDebt.id] || getCardBudgetPlan(matchedDebt);
          nextCardPlans[matchedDebt.id] = {
            included: true,
            periodKey: pKey,
            billingMode: exp.billingMode || curPlan.billingMode || 'statement',
            manualAmount:
              (exp.billingMode || curPlan.billingMode) === 'manual'
                ? String(Math.max(0, Number(exp.budget) || 0))
                : curPlan.manualAmount
                  ? String(curPlan.manualAmount)
                  : '',
          };
          return;
        }
        const budgetNum = Math.max(0, Number(exp.budget) || 0);
        const actualNum = Math.max(0, Number(exp.amount) || 0);
        fixedRows.push({
          id: `tpl-${pKey}-${Date.now()}-${idx}`,
          name: String(exp.name || '').trim(),
          budget: budgetNum,
          defaultActualMode: actualNum === 0 && budgetNum > 0 ? 'zero' : 'same',
        });
      });
      return {
        salary: Number(pd.salary) > 0 ? String(Number(pd.salary)) : '',
        items: fixedRows.filter((r) => r.name),
      };
    };

    const p5 = extractPeriod('5th');
    const p20 = extractPeriod('20th');
    const mergedMonthly = mergeCutoffListsToMonthlyItems(p5.items, p20.items).map((it) => ({
      ...it,
      monthlyTotalInput: String(it.monthlyTotal),
    }));

    setTemplateDraft({
      salary5th: p5.salary,
      salary20th: p20.salary,
      monthlyItems: mergedMonthly,
    });
    setTemplateCardPlans(nextCardPlans);
    setApplyOverrides({});
    toast.success(`Captured ${MONTH_NAMES[monthIdx]} ${year} into Full-Month template draft`);
  };

  const buildDraftMasterTemplateObj = (overridesMap = null) => {
    const cleanMonthly = (templateDraft.monthlyItems || [])
      .filter((it) => String(it?.name || '').trim())
      .map((it, idx) => normalizeMonthlyTemplateItem(it, idx));

    const effectiveMonthly = overridesMap
      ? applyOverridesToMonthlyItems(cleanMonthly, overridesMap)
      : cleanMonthly;
    const materialized = materializeCutoffListsFromMonthly(effectiveMonthly);

    return {
      '5th': {
        salary: Math.max(0, Number(templateDraft.salary5th) || 0),
        items: materialized['5th'],
      },
      '20th': {
        salary: Math.max(0, Number(templateDraft.salary20th) || 0),
        items: materialized['20th'],
      },
      monthlyItems: cleanMonthly,
      updatedAt: new Date().toISOString(),
    };
  };

  const buildDraftDebtsWithPlans = () =>
    (debts || []).map((card) => {
      const p = templateCardPlans[card.id];
      if (!p) return card;
      return {
        ...card,
        budgetPlan: {
          included: Boolean(p.included),
          periodKey: p.periodKey === '5th' ? '5th' : '20th',
          billingMode: p.billingMode || 'statement',
          manualAmount: Math.max(0, Number(p.manualAmount) || 0),
        },
      };
    });

  const handleUpdateMonthlyTemplateItem = (itemId, patch) => {
    setTemplateDraft((prev) => ({
      ...prev,
      monthlyItems: (prev.monthlyItems || []).map((it) =>
        it.id === itemId ? { ...it, ...patch } : it
      ),
    }));
  };

  const handleRemoveMonthlyTemplateItem = (itemId) => {
    setTemplateDraft((prev) => ({
      ...prev,
      monthlyItems: (prev.monthlyItems || []).filter((it) => it.id !== itemId),
    }));
    setApplyOverrides((prev) => {
      if (!prev[itemId]) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  const handleAddTemplateFixedItem = () => {
    const name = newTplItem.name.trim();
    if (!name) {
      toast.error('Enter a fixed bill name to add.');
      return;
    }
    const targetSplitMode =
      templateEditPeriod === '5th'
        ? SPLIT_MODES.FIFTH_ONLY
        : templateEditPeriod === '20th'
          ? SPLIT_MODES.TWENTIETH_ONLY
          : newTplItem.splitMode || SPLIT_MODES.FIFTY_FIFTY;

    const total = Math.max(0, Number(newTplItem.budget) || 0);
    const split = computeCutoffSplit({
      monthlyTotal: total,
      splitMode: targetSplitMode,
      pct5th: 50,
    });
    const item = {
      id: `tpl-m-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      ...split,
      monthlyTotalInput: String(split.monthlyTotal),
      defaultActualMode: newTplItem.defaultActualMode === 'zero' ? 'zero' : 'same',
    };

    setTemplateDraft((prev) => ({
      ...prev,
      monthlyItems: [...(prev.monthlyItems || []), item],
    }));
    setNewTplItem({
      name: '',
      budget: '',
      splitMode: targetSplitMode === SPLIT_MODES.FIFTY_FIFTY ? SPLIT_MODES.FIFTY_FIFTY : newTplItem.splitMode || SPLIT_MODES.FIFTY_FIFTY,
      defaultActualMode: 'same',
    });
  };

  const handleSaveMasterTemplate = (switchToApply = false) => {
    if (readOnly || !canWrite) return;
    const savedTemplate = buildDraftMasterTemplateObj(null);
    const updatedDebts = buildDraftDebtsWithPlans();

    setBudgetData((prev) => ({
      ...prev,
      masterTemplate: savedTemplate,
    }));
    if (setDebts && updatedDebts.length > 0) {
      setDebts(updatedDebts);
    }

    if (switchToApply) {
      setTemplateModalTab('apply');
      toast.success('Master template saved — review or adjust for this month below');
    } else {
      setTemplateModalOpen(false);
      toast.success('Master Monthly Budget template saved');
    }
  };

  const handleApplyMasterTemplate = () => {
    if (readOnly || !canWrite) return;
    const savedTemplate = buildDraftMasterTemplateObj(null);
    const applyTemplate = buildDraftMasterTemplateObj(applyOverrides);
    const updatedDebts = buildDraftDebtsWithPlans();
    const snapshot = buildMasterTemplateSnapshot(applyTemplate, updatedDebts, instPlans);

    if (snapshot.totalItems === 0 && snapshot['5th'].salary === 0 && snapshot['20th'].salary === 0) {
      toast.error('Your Master Template is empty. Add fixed bills or include credit cards first.');
      setTemplateModalTab('edit');
      return;
    }

    const { nextMonthData, stats } = applyMasterTemplateToMonth(monthData, snapshot, applyOptions);

    setBudgetData((prev) => ({
      ...prev,
      masterTemplate: savedTemplate,
      [monthKey]: nextMonthData,
    }));
    if (setDebts && updatedDebts.length > 0) {
      setDebts(updatedDebts);
    }

    const overrideCount = Object.keys(applyOverrides || {}).length;
    const parts = [];
    if (stats.addedFixed > 0) parts.push(`${stats.addedFixed} fixed`);
    if (stats.addedCards > 0) parts.push(`${stats.addedCards} live ${stats.addedCards === 1 ? 'card' : 'cards'}`);
    if (stats.updatedCards > 0) parts.push(`${stats.updatedCards} ${stats.updatedCards === 1 ? 'card' : 'cards'} refreshed`);
    if (stats.preservedRollovers > 0) parts.push(`${stats.preservedRollovers} rolled kept`);
    if (overrideCount > 0) parts.push(`${overrideCount} custom for ${MONTH_NAMES[monthIdx].slice(0, 3)}`);

    toast.success(
      `Applied Master Template to ${MONTH_NAMES[monthIdx]} ${year}${parts.length ? ` (${parts.join(' · ')})` : ''}`
    );
    setTemplateModalOpen(false);
  };

  const handleSyncSingleCardBill = (idx, linkedCard, billingMode) => {
    if (readOnly || !canUpdate || !linkedCard) return;
    const billing = resolveCardBillingAmount(linkedCard, instPlans, billingMode);
    const liveAmt = billing.resolvedAmount;
    updatePeriod((pd) => {
      const list = [...(pd.expenses || [])];
      const cur = list[idx];
      if (!cur) return pd;
      const prevBudget = Math.max(0, Number(cur.budget) || 0);
      const prevActual = Math.max(0, Number(cur.amount) || 0);
      const shouldMatchActual = prevActual === prevBudget || prevActual === 0;
      list[idx] = {
        ...cur,
        budget: liveAmt,
        amount: shouldMatchActual ? liveAmt : prevActual,
      };
      return { ...pd, expenses: list };
    });
    toast.success(`Synced ${linkedCard.name} to latest ${billing.modeLabel} (${formatPeso(liveAmt, fakeMode)})`);
  };

  const openAddExpense = () => {
    setEditingIdx(null);
    setExpenseForm({
      name: '',
      budget: '',
      amount: '',
      done: false,
      linkedDebtId: '',
      billingMode: 'manual',
      syncToDebt: false,
      offsetAccountId: '',
      offsetAmount: '',
      offsetNote: '',
      syncOffsetToAccount: false,
    });
    setExpenseDialogOpen(true);
  };

  const openEditExpense = (exp, idx) => {
    const om = getExpenseOffsetMeta(exp);
    const linkedCard = exp.linkedDebtId ? debtsById[exp.linkedDebtId] : null;
    const defaultBillingMode =
      exp.billingMode || (linkedCard ? getCardBudgetPlan(linkedCard).billingMode : 'manual');
    setEditingIdx(idx);
    setExpenseForm({
      name: exp.name || '',
      budget: String(exp.budget ?? 0),
      amount: String(exp.amount ?? 0),
      done: Boolean(exp.done),
      linkedDebtId: exp.linkedDebtId || '',
      billingMode: defaultBillingMode,
      syncToDebt: false,
      offsetAccountId: om.accountId || '',
      offsetAmount: om.hasOffset ? String(om.offsetAmount) : '',
      offsetNote: om.note || '',
      syncOffsetToAccount: om.isSynced,
    });
    setExpenseDialogOpen(true);
  };

  const openOffsetModal = (exp, idx) => {
    const meta = getExpenseBalanceMeta(exp);
    const om = getExpenseOffsetMeta(exp);
    const defaultAccId = om.accountId || accounts[0]?.id || '';
    const prevOrigActual =
      exp.offset?.origActualBeforeOffset !== undefined
        ? exp.offset.origActualBeforeOffset
        : null;
    const basePreview = computeOffsetSplitPreview({
      budget: meta.budget,
      actual: meta.actual,
      prevOffsetAmount: om.hasOffset ? om.offsetAmount : 0,
      prevOrigActual,
      enteredOffset: 0,
    });
    const initialAmt = om.hasOffset ? om.offsetAmount : basePreview.defaultOffset;
    const initPreview = computeOffsetSplitPreview({
      budget: meta.budget,
      actual: meta.actual,
      prevOffsetAmount: om.hasOffset ? om.offsetAmount : 0,
      prevOrigActual,
      enteredOffset: initialAmt,
    });
    setOffsetIdx(idx);
    setOffsetForm({
      accountId: defaultAccId,
      amount: initialAmt > 0 ? String(initialAmt) : '',
      note: om.note || '',
      syncToAccount: om.isSynced,
      markPaid: initPreview.isFullyCovered ? true : Boolean(exp.done),
      markPaidTouched: false,
    });
    setOffsetModalOpen(true);
  };

  const handleSaveOffsetModal = (e) => {
    e.preventDefault();
    if (readOnly || !canUpdate || offsetIdx === null) return;
    const targetItem = (periodData.expenses || [])[offsetIdx];
    if (!targetItem) return;

    const meta = getExpenseBalanceMeta(targetItem);
    const prevOm = getExpenseOffsetMeta(targetItem);
    const prevOrigActual =
      targetItem.offset?.origActualBeforeOffset !== undefined
        ? targetItem.offset.origActualBeforeOffset
        : null;
    const split = computeOffsetSplitPreview({
      budget: meta.budget,
      actual: meta.actual,
      prevOffsetAmount: prevOm.hasOffset ? prevOm.offsetAmount : 0,
      prevOrigActual,
      enteredOffset: offsetForm.amount,
    });
    const clampedAmt = split.clampedOffset;

    if (!offsetForm.accountId || clampedAmt <= 0) {
      toast.error('Select an account and enter an offset amount greater than ₱0.');
      return;
    }

    const { nextOffsetObj, txMutation, syncToastNote } = reconcileAccountOffset({
      prevOffset: targetItem.offset,
      nextAccountId: offsetForm.accountId,
      nextAmount: clampedAmt,
      wantSync: offsetForm.syncToAccount,
      expenseName: targetItem.name,
      note: offsetForm.note,
    });

    const enrichedOffsetObj = nextOffsetObj
      ? {
          ...nextOffsetObj,
          origActualBeforeOffset: split.baseSalaryPortion,
        }
      : undefined;

    setBudgetData((prev) => {
      const md = prev[monthKey] || makeDefaultMonthData(false);
      const pd = md[periodKey] || makeDefaultPeriod(false);
      const list = [...(pd.expenses || [])];
      if (offsetIdx >= 0 && offsetIdx < list.length) {
        const updated = {
          ...list[offsetIdx],
          amount: split.nextActual,
          done: Boolean(offsetForm.markPaid),
          offset: enrichedOffsetObj,
        };
        if (!enrichedOffsetObj) delete updated.offset;
        if (split.nextActual >= meta.budget && meta.budget > 0 && updated.carryOverTo) {
          delete updated.carryOverTo;
        }
        list[offsetIdx] = updated;
      }
      const nextState = {
        ...prev,
        [monthKey]: {
          ...md,
          [periodKey]: { ...pd, expenses: list },
        },
      };
      if (txMutation) {
        nextState.debitHistory = applyDebitHistoryMutation(prev.debitHistory, txMutation);
      }
      return nextState;
    });

    const accName = accountsById[offsetForm.accountId]?.name || 'account';
    const paidTag = offsetForm.markPaid && !targetItem.done ? ' · Marked Paid' : '';
    toast.success(
      `Offset ${formatPeso(clampedAmt, fakeMode)} of ${targetItem.name} via ${accName}${paidTag}${syncToastNote}`
    );
    setOffsetModalOpen(false);
  };

  const handleClearOffsetModal = () => {
    if (readOnly || !canUpdate || offsetIdx === null) return;
    const targetItem = (periodData.expenses || [])[offsetIdx];
    if (!targetItem) return;

    const restoredActual =
      targetItem.offset?.origActualBeforeOffset !== undefined
        ? Math.max(0, Number(targetItem.offset.origActualBeforeOffset) || 0)
        : Math.max(0, Number(targetItem.amount) || 0);

    const { txMutation, syncToastNote } = reconcileAccountOffset({
      prevOffset: targetItem.offset,
      nextAccountId: '',
      nextAmount: 0,
      wantSync: false,
      expenseName: targetItem.name,
      note: '',
    });

    setBudgetData((prev) => {
      const md = prev[monthKey] || makeDefaultMonthData(false);
      const pd = md[periodKey] || makeDefaultPeriod(false);
      const list = [...(pd.expenses || [])];
      if (offsetIdx >= 0 && offsetIdx < list.length) {
        const { offset: _removed, ...rest } = list[offsetIdx];
        list[offsetIdx] = {
          ...rest,
          amount: restoredActual,
        };
      }
      const nextState = {
        ...prev,
        [monthKey]: {
          ...md,
          [periodKey]: { ...pd, expenses: list },
        },
      };
      if (txMutation) {
        nextState.debitHistory = applyDebitHistoryMutation(prev.debitHistory, txMutation);
      }
      return nextState;
    });

    toast.success(`Removed account offset from ${targetItem.name}${syncToastNote}`);
    setOffsetModalOpen(false);
  };

  const saveExpenseItem = (openCarryAfter = false) => {
    if (readOnly) return;
    const name = expenseForm.name.trim();
    if (!name) {
      toast.error('Please enter an expense label.');
      return;
    }
    const budget = Math.max(0, Number(expenseForm.budget) || 0);
    const amount = expenseForm.amount === '' ? budget : Math.max(0, Number(expenseForm.amount) || 0);
    const existing = editingIdx !== null ? (periodData.expenses || [])[editingIdx] : null;
    const linkedDebtId = expenseForm.linkedDebtId || '';

    const prevSyncedForCard =
      existing && existing.linkedDebtId === linkedDebtId
        ? Math.max(0, Number(existing.syncedDebtPaid) || 0)
        : 0;

    let nextSyncedPaid = prevSyncedForCard;
    let syncNote = '';
    if (expenseForm.syncToDebt && linkedDebtId && amount > 0) {
      const res = applyDebtDeltaSync(linkedDebtId, prevSyncedForCard, amount);
      if (res.synced) {
        nextSyncedPaid = amount;
        if (res.delta > 0) {
          syncNote = ` · Deducted ${formatPeso(res.delta, fakeMode)} from ${res.cardName}`;
        } else if (res.delta < 0) {
          syncNote = ` · Adjusted ${res.cardName} by +${formatPeso(Math.abs(res.delta), fakeMode)}`;
        }
      }
    }

    const billCapForInlineOffset = Math.max(budget, amount);
    const rawOffsetAmt = expenseForm.offsetAccountId
      ? expenseForm.offsetAmount === ''
        ? billCapForInlineOffset
        : Math.max(0, Number(expenseForm.offsetAmount) || 0)
      : 0;
    const clampedOffsetAmt = billCapForInlineOffset > 0 ? Math.min(billCapForInlineOffset, rawOffsetAmt) : 0;
    const finalAmountWithOffset =
      clampedOffsetAmt > amount && billCapForInlineOffset > amount
        ? Math.min(billCapForInlineOffset, amount + clampedOffsetAmt)
        : amount;

    const { nextOffsetObj, txMutation, syncToastNote } = reconcileAccountOffset({
      prevOffset: existing?.offset,
      nextAccountId: expenseForm.offsetAccountId || '',
      nextAmount: clampedOffsetAmt,
      wantSync: expenseForm.syncOffsetToAccount,
      expenseName: name,
      note: expenseForm.offsetNote,
    });

    const entry = {
      ...(existing || {}),
      name,
      budget,
      amount: finalAmountWithOffset,
      done: Boolean(expenseForm.done),
      linkedDebtId: linkedDebtId || undefined,
      billingMode: linkedDebtId ? expenseForm.billingMode || 'manual' : undefined,
      syncedDebtPaid: linkedDebtId ? nextSyncedPaid : undefined,
      offset: nextOffsetObj
        ? {
            ...nextOffsetObj,
            origActualBeforeOffset:
              existing?.offset?.origActualBeforeOffset !== undefined
                ? existing.offset.origActualBeforeOffset
                : amount,
          }
        : undefined,
    };

    if (!linkedDebtId) {
      delete entry.billingMode;
    }
    if (!nextOffsetObj) {
      delete entry.offset;
    }

    if (amount >= budget && entry.carryOverTo) {
      delete entry.carryOverTo;
    }

    let savedIdx = editingIdx;
    setBudgetData((prev) => {
      const md = prev[monthKey] || makeDefaultMonthData(false);
      const pd = md[periodKey] || makeDefaultPeriod(false);
      const list = [...(pd.expenses || [])];
      if (editingIdx !== null && editingIdx >= 0 && editingIdx < list.length) {
        list[editingIdx] = entry;
      } else {
        savedIdx = list.length;
        list.push(entry);
      }
      const nextState = {
        ...prev,
        [monthKey]: {
          ...md,
          [periodKey]: { ...pd, expenses: list },
        },
      };
      if (txMutation) {
        nextState.debitHistory = applyDebitHistoryMutation(prev.debitHistory, txMutation);
      }
      return nextState;
    });

    toast.success(`${editingIdx !== null ? 'Updated' : 'Added'} ${name}${syncNote}${syncToastNote}`);
    setExpenseDialogOpen(false);

    if (openCarryAfter && budget > amount) {
      openCarryOverModal(entry, savedIdx);
    }
  };

  const handleSaveExpense = (e) => {
    e.preventDefault();
    saveExpenseItem(false);
  };

  const openCarryOverModal = (exp, idx) => {
    const meta = getExpenseBalanceMeta(exp);
    const budget = meta.budget;
    const actual = meta.actual;
    const defaultRemaining = Math.max(0, budget - actual);
    const linkedId = exp.linkedDebtId || '';
    const linkedCard = linkedId ? debtsById[linkedId] : null;
    const prevCarry = exp.carryOverTo;

    // Resolve initial destination target (restore prior rollover target if editing)
    let initPreset = 'next-cutoff';
    let initYear = nextCutoff.year;
    let initMonthIdx = nextCutoff.monthIdx;
    let initPeriodKey = nextCutoff.periodKey;

    if (prevCarry?.monthKey && prevCarry?.periodKey) {
      const parsedPrev = parseKey(prevCarry.monthKey);
      initYear = parsedPrev.year;
      initMonthIdx = parsedPrev.monthIdx;
      initPeriodKey = prevCarry.periodKey === '20th' ? '20th' : '5th';
      if (prevCarry.monthKey === nextCutoff.monthKey && initPeriodKey === nextCutoff.periodKey) {
        initPreset = 'next-cutoff';
      } else if (
        prevCarry.monthKey === nextMonthSameCutoff.monthKey &&
        initPeriodKey === nextMonthSameCutoff.periodKey
      ) {
        initPreset = 'next-month';
      } else {
        initPreset = 'custom';
      }
    }

    const initTargetKey = makeKey(initYear, initMonthIdx);
    const targetExpenses = budgetData[initTargetKey]?.[initPeriodKey]?.expenses || [];
    const existingTarget = targetExpenses.find(
      (e) => (e.name || '').trim().toLowerCase() === (exp.name || '').trim().toLowerCase()
    );
    const existingTargetHasBudget = existingTarget && (Number(existingTarget.budget) || 0) > 0;
    const isUntouchedDiscretionary = actual === 0 && meta.isDiscretionary;

    setCarryOverIdx(idx);
    setCarryOverForm({
      destPreset: initPreset,
      targetYear: initYear,
      targetMonthIdx: initMonthIdx,
      targetPeriodKey: initPeriodKey,
      remaining: String(defaultRemaining),
      interestMode: prevCarry?.interestMode || 'percent',
      interestRate:
        prevCarry?.interestRate !== undefined
          ? String(prevCarry.interestRate)
          : !meta.isDiscretionary && linkedCard && Number(linkedCard.apr) > 0
            ? String(linkedCard.apr)
            : '0',
      interestFlat: prevCarry?.interestFlat !== undefined ? String(prevCarry.interestFlat) : '0',
      newCharges: prevCarry?.newCharges !== undefined ? String(prevCarry.newCharges) : '0',
      note: prevCarry?.note || '',
      mergeMode: prevCarry && existingTargetHasBudget ? 'replace' : 'add',
      sourceAction: isUntouchedDiscretionary && !prevCarry ? 'move' : 'keep',
      includeInTargetActual: !isUntouchedDiscretionary,
      markCurrentPaid: actual > 0,
      linkedDebtId: linkedId,
      syncToDebt: false,
    });
    setCarryOverOpen(true);
  };

  const selectCarryPreset = (preset) => {
    if (preset === 'next-cutoff') {
      setCarryOverForm((f) => ({
        ...f,
        destPreset: 'next-cutoff',
        targetYear: nextCutoff.year,
        targetMonthIdx: nextCutoff.monthIdx,
        targetPeriodKey: nextCutoff.periodKey,
      }));
    } else if (preset === 'next-month') {
      setCarryOverForm((f) => ({
        ...f,
        destPreset: 'next-month',
        targetYear: nextMonthSameCutoff.year,
        targetMonthIdx: nextMonthSameCutoff.monthIdx,
        targetPeriodKey: nextMonthSameCutoff.periodKey,
      }));
    } else {
      setCarryOverForm((f) => ({ ...f, destPreset: 'custom' }));
    }
  };

  const carryOverTarget = useMemo(
    () =>
      buildCutoffInfo(
        Number(carryOverForm.targetYear) || nextCutoff.year,
        Number(carryOverForm.targetMonthIdx) ?? nextCutoff.monthIdx,
        carryOverForm.targetPeriodKey,
        year
      ),
    [carryOverForm.targetYear, carryOverForm.targetMonthIdx, carryOverForm.targetPeriodKey, nextCutoff, year]
  );

  const cutoffsAhead = useMemo(() => {
    const srcOrd = cutoffToOrdinal(year, monthIdx, periodKey);
    const tgtOrd = cutoffToOrdinal(
      carryOverTarget.year,
      carryOverTarget.monthIdx,
      carryOverTarget.periodKey
    );
    return tgtOrd - srcOrd;
  }, [year, monthIdx, periodKey, carryOverTarget]);

  const carryOverSourceItem =
    carryOverIdx !== null ? (periodData.expenses || [])[carryOverIdx] || null : null;

  const carryOverSourceMeta = useMemo(
    () => (carryOverSourceItem ? getExpenseBalanceMeta(carryOverSourceItem) : null),
    [carryOverSourceItem]
  );

  const carryOverCalc = useMemo(() => {
    const remaining = Math.max(0, Number(carryOverForm.remaining) || 0);
    const interestRate = Math.max(0, Number(carryOverForm.interestRate) || 0);
    const interestFlat = Math.max(0, Number(carryOverForm.interestFlat) || 0);
    const interest =
      carryOverForm.interestMode === 'percent'
        ? Math.round((remaining * interestRate) / 100)
        : Math.round(interestFlat);
    const newCharges = Math.max(0, Number(carryOverForm.newCharges) || 0);
    const carryTotal = remaining + interest + newCharges;

    const targetExpenses =
      budgetData[carryOverTarget.monthKey]?.[carryOverTarget.periodKey]?.expenses || [];
    const existingTargetIdx = carryOverSourceItem
      ? targetExpenses.findIndex(
          (e) =>
            (e.name || '').trim().toLowerCase() ===
            (carryOverSourceItem.name || '').trim().toLowerCase()
        )
      : -1;
    const existingTarget = existingTargetIdx >= 0 ? targetExpenses[existingTargetIdx] : null;
    const existingTargetBudget = existingTarget ? Math.max(0, Number(existingTarget.budget) || 0) : 0;
    const finalNextBudget =
      existingTarget && existingTargetBudget > 0 && carryOverForm.mergeMode === 'add'
        ? existingTargetBudget + carryTotal
        : carryTotal;

    return {
      remaining,
      interestRate,
      interest,
      newCharges,
      carryTotal,
      existingTargetIdx,
      existingTarget,
      existingTargetBudget,
      finalNextBudget,
    };
  }, [carryOverForm, budgetData, carryOverTarget, carryOverSourceItem]);

  const handleConfirmCarryOver = (e) => {
    e.preventDefault();
    if (readOnly || !canUpdate || !carryOverSourceItem || carryOverIdx === null) return;
    if (cutoffsAhead <= 0) {
      toast.error(`Please select a future month and cutoff after ${currentCutoffLabel}.`);
      return;
    }
    if (carryOverCalc.carryTotal <= 0) {
      toast.error('Enter a remaining balance or charge greater than ₱0 to carry over.');
      return;
    }

    const srcActual = Math.max(0, Number(carryOverSourceItem.amount) || 0);
    const linkedDebtId = carryOverForm.linkedDebtId || '';
    const prevSyncedForCard =
      carryOverSourceItem.linkedDebtId === linkedDebtId
        ? Math.max(0, Number(carryOverSourceItem.syncedDebtPaid) || 0)
        : 0;

    let nextSyncedPaid = prevSyncedForCard;
    let debtSyncMsg = '';
    if (carryOverForm.syncToDebt && linkedDebtId && srcActual > 0) {
      const res = applyDebtDeltaSync(linkedDebtId, prevSyncedForCard, srcActual);
      if (res.synced) {
        nextSyncedPaid = srcActual;
        if (res.delta > 0) {
          debtSyncMsg = ` and deducted ${formatPeso(res.delta, fakeMode)} from ${res.cardName}`;
        }
      }
    }

    const carryMetaTo = {
      monthKey: carryOverTarget.monthKey,
      periodKey: carryOverTarget.periodKey,
      targetLabel: carryOverTarget.label,
      amount: carryOverCalc.carryTotal,
      remaining: carryOverCalc.remaining,
      interestMode: carryOverForm.interestMode,
      interestRate: carryOverForm.interestMode === 'percent' ? carryOverCalc.interestRate : 0,
      interestFlat: carryOverForm.interestMode === 'flat' ? carryOverCalc.interest : 0,
      interest: carryOverCalc.interest,
      newCharges: carryOverCalc.newCharges,
      note: carryOverForm.note.trim(),
    };

    const sourceLabelForTarget =
      carryOverTarget.year !== year
        ? `${currentCutoffLabel}, ${year}`
        : currentCutoffLabel;

    const carryMetaFrom = {
      monthKey,
      periodKey,
      sourceLabel: sourceLabelForTarget,
      remaining: carryOverCalc.remaining,
      interest: carryOverCalc.interest,
      interestRate: carryOverForm.interestMode === 'percent' ? carryOverCalc.interestRate : 0,
      newCharges: carryOverCalc.newCharges,
      note: carryOverForm.note.trim(),
    };

    const isMovingOut = carryOverForm.sourceAction === 'move' && srcActual === 0;

    setBudgetData((prev) => {
      const srcMonth = prev[monthKey] || makeDefaultMonthData(false);
      const srcPeriod = srcMonth[periodKey] || makeDefaultPeriod(false);
      const srcExpenses = [...(srcPeriod.expenses || [])];
      if (carryOverIdx >= 0 && carryOverIdx < srcExpenses.length) {
        if (isMovingOut) {
          srcExpenses.splice(carryOverIdx, 1);
        } else {
          srcExpenses[carryOverIdx] = {
            ...srcExpenses[carryOverIdx],
            done: carryOverForm.markCurrentPaid ? true : Boolean(srcExpenses[carryOverIdx].done),
            linkedDebtId: linkedDebtId || undefined,
            syncedDebtPaid: linkedDebtId ? nextSyncedPaid : undefined,
            carryOverTo: carryMetaTo,
          };
        }
      }

      const updatedSrcMonth = {
        ...srcMonth,
        [periodKey]: { ...srcPeriod, expenses: srcExpenses },
      };

      const sameMonth = carryOverTarget.monthKey === monthKey;
      const tgtMonth = sameMonth
        ? updatedSrcMonth
        : (prev[carryOverTarget.monthKey] || makeDefaultMonthData(false));
      const tgtPeriod = tgtMonth[carryOverTarget.periodKey] || makeDefaultPeriod(false);
      const tgtExpenses = [...(tgtPeriod.expenses || [])];

      const matchIdx = tgtExpenses.findIndex(
        (item) =>
          (item.name || '').trim().toLowerCase() ===
          (carryOverSourceItem.name || '').trim().toLowerCase()
      );

      if (matchIdx >= 0) {
        const existingTgt = tgtExpenses[matchIdx];
        const prevBudget = Math.max(0, Number(existingTgt.budget) || 0);
        const prevAmount = Math.max(0, Number(existingTgt.amount) || 0);
        const shouldAdd = prevBudget > 0 && carryOverForm.mergeMode === 'add';
        const nextBudget = shouldAdd ? prevBudget + carryOverCalc.carryTotal : carryOverCalc.carryTotal;
        const nextAmount = carryOverForm.includeInTargetActual
          ? shouldAdd
            ? (prevAmount > 0 ? prevAmount + carryOverCalc.carryTotal : nextBudget)
            : nextBudget
          : shouldAdd
            ? prevAmount
            : 0;

        tgtExpenses[matchIdx] = {
          ...existingTgt,
          budget: nextBudget,
          amount: nextAmount,
          done: false,
          linkedDebtId: linkedDebtId || existingTgt.linkedDebtId || undefined,
          carryOverFrom: carryMetaFrom,
        };
      } else {
        tgtExpenses.push({
          name: carryOverSourceItem.name,
          budget: carryOverCalc.carryTotal,
          amount: carryOverForm.includeInTargetActual ? carryOverCalc.carryTotal : 0,
          done: false,
          linkedDebtId: linkedDebtId || undefined,
          carryOverFrom: carryMetaFrom,
        });
      }

      const updatedTgtMonth = {
        ...tgtMonth,
        [carryOverTarget.periodKey]: { ...tgtPeriod, expenses: tgtExpenses },
      };

      if (sameMonth) {
        return { ...prev, [monthKey]: updatedTgtMonth };
      }
      return {
        ...prev,
        [monthKey]: updatedSrcMonth,
        [carryOverTarget.monthKey]: updatedTgtMonth,
      };
    });

    toast.success(
      `${isMovingOut ? 'Moved' : 'Carried'} ${formatPeso(carryOverCalc.carryTotal, fakeMode)} for ${carryOverSourceItem.name} to ${carryOverTarget.label}${debtSyncMsg}`
    );
    setCarryOverOpen(false);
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
    const targetItem = (periodData.expenses || [])[idx];
    let syncToastNote = '';
    let txMutation = null;

    if (targetItem?.offset?.syncedAccountId && (Number(targetItem.offset.syncedAccountAmount) || 0) > 0) {
      const res = reconcileAccountOffset({
        prevOffset: targetItem.offset,
        nextAccountId: '',
        nextAmount: 0,
        wantSync: false,
        expenseName: targetItem.name || 'Expense',
        note: '',
      });
      txMutation = res.txMutation;
      syncToastNote = res.syncToastNote;
    }

    setBudgetData((prev) => {
      const md = prev[monthKey] || makeDefaultMonthData(false);
      const pd = md[periodKey] || makeDefaultPeriod(false);
      const nextState = {
        ...prev,
        [monthKey]: {
          ...md,
          [periodKey]: {
            ...pd,
            expenses: (pd.expenses || []).filter((_, i) => i !== idx),
          },
        },
      };
      if (txMutation) {
        nextState.debitHistory = applyDebitHistoryMutation(prev.debitHistory, txMutation);
      }
      return nextState;
    });

    setConfirmDeleteIdx(null);
    toast.success(`Expense removed${syncToastNote}`);
  };

  const visibleExpenses = useMemo(() => {
    return (periodData.expenses || [])
      .map((item, idx) => ({
        item,
        idx,
        meta: getExpenseBalanceMeta(item),
        offsetMeta: getExpenseOffsetMeta(item),
      }))
      .filter(({ item, offsetMeta }) => {
        if (onlyUnpaid && item.done) return false;
        if (onlyOffset && !offsetMeta.hasOffset) return false;
        return true;
      });
  }, [periodData.expenses, onlyUnpaid, onlyOffset]);

  const expenseTableColumns = useMemo(
    () => [
      {
        key: 'done',
        label: 'Paid',
        type: 'boolean',
        getValue: (r) => Boolean(r.item.done),
        getFilterLabel: (r) => (r.item.done ? 'Paid' : 'Unpaid'),
      },
      {
        key: 'name',
        label: 'Expense',
        type: 'text',
        getValue: (r) => r.item.name || '',
        getFilterValue: (r) => `${r.item.name || ''} ${r.item.note || ''}`,
      },
      {
        key: 'category',
        label: 'Category',
        type: 'select',
        getValue: (r) => r.meta.category,
      },
      {
        key: 'budget',
        label: 'Budget',
        type: 'number',
        align: 'right',
        getValue: (r) => r.meta.budget,
      },
      {
        key: 'actual',
        label: 'Actual',
        type: 'number',
        align: 'right',
        getValue: (r) => r.meta.actual,
      },
      {
        key: 'variance',
        label: 'Status / Variance',
        type: 'number',
        align: 'right',
        getValue: (r) => r.meta.diff,
      },
    ],
    []
  );

  const canReorderExpenses = Boolean(canUpdate && !readOnly && visibleExpenses.length > 1);

  const handleReorderExpenses = (fromIdx, toIdx) => {
    if (!canReorderExpenses || fromIdx === toIdx || fromIdx === null || toIdx === null) return;
    updatePeriod((pd) => ({
      ...pd,
      expenses: reorderArray(pd.expenses || [], fromIdx, toIdx),
    }));
    setConfirmDeleteIdx(null);
    toast.success('Bill order saved', { id: 'bill-order-saved' });
  };

  const expensesTable = useInteractiveTable({
    tableId: 'monthly-budget-expenses',
    rows: visibleExpenses,
    getRowId: (r) => String(r.idx),
    columns: expenseTableColumns,
    canReorder: canReorderExpenses,
    onReorderDirect: (fromVisIdx, toVisIdx) => {
      const fromEntry = visibleExpenses[fromVisIdx];
      const toEntry = visibleExpenses[toVisIdx];
      if (fromEntry && toEntry) {
        handleReorderExpenses(fromEntry.idx, toEntry.idx);
      }
    },
  });

  const expensesPagination = usePaginatedList(expensesTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${monthKey}|${periodKey}|${onlyUnpaid}|${onlyOffset}|${expensesTable.sortState.key}|${expensesTable.sortState.dir}|${expensesTable.activeFilterCount}`,
  });

  const handleStepVisibleExpense = (visiblePos, delta) => {
    if (!canReorderExpenses || !expensesTable.isManualOrder) return;
    const currentEntry = expensesTable.displayRows[visiblePos];
    const targetEntry = expensesTable.displayRows[visiblePos + delta];
    if (!currentEntry || !targetEntry) return;
    handleReorderExpenses(currentEntry.idx, targetEntry.idx);
  };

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

  // Live edit form helpers
  const editBudgetNum = Math.max(0, Number(expenseForm.budget) || 0);
  const editActualNum = expenseForm.amount === '' ? editBudgetNum : Math.max(0, Number(expenseForm.amount) || 0);
  const editRemainingNum = editBudgetNum > editActualNum ? editBudgetNum - editActualNum : 0;
  const editSuggestedDebt = useMemo(
    () => (!expenseForm.linkedDebtId ? matchDebtByName(expenseForm.name, debts) : null),
    [expenseForm.name, expenseForm.linkedDebtId, debts]
  );
  const editLinkedCard = expenseForm.linkedDebtId ? debtsById[expenseForm.linkedDebtId] : null;
  const editExistingItem = editingIdx !== null ? (periodData.expenses || [])[editingIdx] : null;
  const editPrevSynced =
    editExistingItem && editExistingItem.linkedDebtId === expenseForm.linkedDebtId
      ? Math.max(0, Number(editExistingItem.syncedDebtPaid) || 0)
      : 0;
  const editSyncDelta = editActualNum - editPrevSynced;

  // Live edit form offset preview
  const editOffsetAcc = expenseForm.offsetAccountId ? accountsById[expenseForm.offsetAccountId] : null;
  const editRawOffsetAmt = expenseForm.offsetAccountId
    ? expenseForm.offsetAmount === ''
      ? editActualNum
      : Math.max(0, Number(expenseForm.offsetAmount) || 0)
    : 0;
  const editOffsetClamped = editActualNum > 0 ? Math.min(editActualNum, editRawOffsetAmt) : 0;
  const editSalaryPortion = Math.max(0, editActualNum - editOffsetClamped);
  const editPrevOffsetMeta = editExistingItem ? getExpenseOffsetMeta(editExistingItem) : null;
  const editOffsetPreviewBal = (() => {
    if (!editOffsetAcc) return null;
    const curBal = Number(editOffsetAcc.balance) || 0;
    const prevSame =
      editPrevOffsetMeta?.isSynced && editPrevOffsetMeta.syncedAccountId === editOffsetAcc.id
        ? editPrevOffsetMeta.syncedAccountAmount
        : 0;
    const delta = expenseForm.syncOffsetToAccount ? editOffsetClamped - prevSame : -prevSame;
    return { curBal, nextBal: Math.max(0, curBal - delta), delta };
  })();

  // Dedicated Offset Bill modal live preview
  const offsetSourceItem =
    offsetIdx !== null ? (periodData.expenses || [])[offsetIdx] || null : null;
  const offsetSourceMeta = useMemo(
    () => (offsetSourceItem ? getExpenseBalanceMeta(offsetSourceItem) : null),
    [offsetSourceItem]
  );
  const offsetPrevMeta = useMemo(
    () => (offsetSourceItem ? getExpenseOffsetMeta(offsetSourceItem) : null),
    [offsetSourceItem]
  );
  const offsetTargetAcc = offsetForm.accountId ? accountsById[offsetForm.accountId] : null;
  const offsetSplit = useMemo(() => {
    if (!offsetSourceMeta || !offsetSourceItem) {
      return computeOffsetSplitPreview({});
    }
    const prevOrigActual =
      offsetSourceItem.offset?.origActualBeforeOffset !== undefined
        ? offsetSourceItem.offset.origActualBeforeOffset
        : null;
    return computeOffsetSplitPreview({
      budget: offsetSourceMeta.budget,
      actual: offsetSourceMeta.actual,
      prevOffsetAmount: offsetPrevMeta?.hasOffset ? offsetPrevMeta.offsetAmount : 0,
      prevOrigActual,
      enteredOffset: offsetForm.amount,
    });
  }, [offsetSourceItem, offsetSourceMeta, offsetPrevMeta, offsetForm.amount]);

  const offsetAmtClamped = offsetSplit.clampedOffset;
  const offsetSalaryLeft = offsetSplit.nextSalaryPortion;

  const handleOffsetAmountChange = (nextValStr) => {
    setOffsetForm((f) => {
      if (f.markPaidTouched || !offsetSourceMeta || !offsetSourceItem) {
        return { ...f, amount: nextValStr };
      }
      const prevOrigActual =
        offsetSourceItem.offset?.origActualBeforeOffset !== undefined
          ? offsetSourceItem.offset.origActualBeforeOffset
          : null;
      const nextSplit = computeOffsetSplitPreview({
        budget: offsetSourceMeta.budget,
        actual: offsetSourceMeta.actual,
        prevOffsetAmount: offsetPrevMeta?.hasOffset ? offsetPrevMeta.offsetAmount : 0,
        prevOrigActual,
        enteredOffset: nextValStr,
      });
      return {
        ...f,
        amount: nextValStr,
        markPaid: nextSplit.isFullyCovered ? true : Boolean(offsetSourceItem.done),
      };
    });
  };

  const offsetBalPreview = (() => {
    if (!offsetTargetAcc) return null;
    const curBal = Number(offsetTargetAcc.balance) || 0;
    const prevSameAcc =
      offsetPrevMeta?.isSynced && offsetPrevMeta.syncedAccountId === offsetTargetAcc.id
        ? offsetPrevMeta.syncedAccountAmount
        : 0;
    const delta = offsetForm.syncToAccount ? offsetAmtClamped - prevSameAcc : -prevSameAcc;
    const switchedFromName =
      offsetPrevMeta?.isSynced &&
      offsetPrevMeta.syncedAccountId &&
      offsetPrevMeta.syncedAccountId !== offsetTargetAcc.id
        ? accountsById[offsetPrevMeta.syncedAccountId]?.name || offsetPrevMeta.accountName || 'previous account'
        : '';
    return {
      curBal,
      nextBal: Math.max(0, curBal - delta),
      delta,
      switchedFromName,
      switchedRefundAmt: switchedFromName ? offsetPrevMeta.syncedAccountAmount : 0,
    };
  })();

  const carryLinkedCard = carryOverForm.linkedDebtId ? debtsById[carryOverForm.linkedDebtId] : null;
  const carrySuggestedDebt = useMemo(
    () =>
      !carryOverForm.linkedDebtId && carryOverSourceItem
        ? matchDebtByName(carryOverSourceItem.name, debts)
        : null,
    [carryOverForm.linkedDebtId, carryOverSourceItem, debts]
  );
  const carrySrcActual = carryOverSourceItem ? Math.max(0, Number(carryOverSourceItem.amount) || 0) : 0;
  const carryPrevSynced =
    carryOverSourceItem && carryOverSourceItem.linkedDebtId === carryOverForm.linkedDebtId
      ? Math.max(0, Number(carryOverSourceItem.syncedDebtPaid) || 0)
      : 0;
  const carrySyncDelta = carrySrcActual - carryPrevSynced;

  const editLinkedCardBilling = useMemo(() => {
    if (!editLinkedCard) return null;
    return resolveCardBillingAmount(editLinkedCard, instPlans, expenseForm.billingMode);
  }, [editLinkedCard, instPlans, expenseForm.billingMode]);

  const templateCutoffItems = useMemo(
    () => materializeCutoffListsFromMonthly(templateDraft.monthlyItems || []),
    [templateDraft.monthlyItems]
  );

  const templateDraftSnapshot = useMemo(() => {
    if (!templateModalOpen) return null;
    const draftTpl = buildDraftMasterTemplateObj(
      templateModalTab === 'apply' ? applyOverrides : null
    );
    const draftDebts = buildDraftDebtsWithPlans();
    return buildMasterTemplateSnapshot(draftTpl, draftDebts, instPlans);
  }, [templateModalOpen, templateModalTab, templateDraft, applyOverrides, templateCardPlans, debts, instPlans]);

  const targetMonthExistingCount =
    (monthData['5th']?.expenses?.length || 0) + (monthData['20th']?.expenses?.length || 0);
  const targetMonthRolloverCount =
    (monthData['5th']?.expenses || []).filter((e) => Boolean(e.carryOverFrom)).length +
    (monthData['20th']?.expenses || []).filter((e) => Boolean(e.carryOverFrom)).length;

  const billingCyclesAhead = cutoffsAhead >= 3 ? Math.round(cutoffsAhead / 2) : 0;
  const baseMonthlyRateForHint =
    carryLinkedCard && Number(carryLinkedCard.apr) > 0 ? Number(carryLinkedCard.apr) : 3;
  const multiCycleSuggestedRate =
    billingCyclesAhead >= 2 ? Number((baseMonthlyRateForHint * billingCyclesAhead).toFixed(1)) : 0;

  return (
    <div className="space-y-5">
      {/* ─── HEADER & MONTH SELECTOR ─────────────────────────────────────── */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
            Monthly Budget
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            Semi-monthly 5th &amp; 20th salary, overtime tax, bill tracking, and debt carryovers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
            <Button variant="ghost" size="iconSm" onClick={handlePrevMonth} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <NativeSelect
              aria-label="Select month"
              value={monthIdx}
              onChange={(e) => setMonthIdx(Number(e.target.value))}
              className="h-9 md:h-7 border-0 bg-transparent py-0 px-2 text-xs md:text-sm font-semibold w-auto"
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
              className="h-9 md:h-7 border-0 bg-transparent py-0 px-1.5 text-xs md:text-sm font-mono font-semibold w-auto"
            >
              {[year - 2, year - 1, year, year + 1, year + 2].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </NativeSelect>
            <Button variant="ghost" size="iconSm" onClick={handleNextMonth} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {canWrite && !readOnly && (
            <>
              <label
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 h-9 md:h-8 text-xs font-medium text-foreground cursor-pointer select-none whitespace-nowrap"
                title="Toggle seasonal Christmas Expenses tab (totals stay accounted in Mixed & Christmas Analytics when off)"
              >
                <Gift className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Christmas</span>
                <Switch
                  checked={christmasEnabled}
                  onCheckedChange={handleToggleChristmasSeason}
                  aria-label="Toggle seasonal Christmas Expenses feature"
                />
              </label>
              <Button
                variant="outline"
                size="sm"
                onClick={() => openMasterTemplateModal('edit')}
                title="Edit your Master Monthly Budget template or apply it to this month"
              >
                <LayoutTemplate className="h-3.5 w-3.5" />
                <span>Template</span>
              </Button>
              <Button variant="outline" size="sm" onClick={handleCopyPreviousMonth} title="Copy previous month expenses">
                <Copy className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Copy Prev Month</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Subtle off-season accounting notice when Christmas tab is hidden but month has Christmas data */}
      {!christmasEnabled && (monthStats.christmas?.count || 0) > 0 && (
        <div className="rounded-lg border border-border bg-secondary/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <Gift className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <span>
              {MONTH_NAMES[monthIdx]} {year} includes{' '}
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {formatPeso(monthStats.christmas.totalActual, fakeMode)}
              </span>{' '}
              across {monthStats.christmas.count} Christmas{' '}
              {monthStats.christmas.count === 1 ? 'item' : 'items'} (seasonal tab off — preserved in Mixed &amp; Analytics).
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {setTab && (
              <button
                type="button"
                onClick={() => setTab('christmas-analytics')}
                className="font-medium text-primary hover:underline cursor-pointer whitespace-nowrap"
              >
                Open Analytics
              </button>
            )}
            {canWrite && !readOnly && (
              <button
                type="button"
                onClick={() => handleToggleChristmasSeason(true)}
                className="font-medium text-foreground hover:underline cursor-pointer whitespace-nowrap"
              >
                Turn On
              </button>
            )}
          </div>
        </div>
      )}

      {/* ─── THREE-LENS INCOME DASHBOARD COMPARISON STRIP ────────────────── */}
      <section aria-label="Income dashboard comparison" className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-xs font-medium text-muted-foreground">
            Income Dashboards
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span className="text-foreground">
              {isMonthScope ? `Full Month (${MONTH_NAMES[monthIdx]} ${year})` : `${periodKey} Payday`}
            </span>
          </div>
          <div className="text-[11px] text-muted-foreground">
            Select a lens to switch KPIs, Salary Monitor &amp; Health metrics
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Income dashboard comparison cards"
          className="grid grid-cols-1 md:grid-cols-3 gap-3"
        >
          {incomeComparisons.map((card) => {
            const isActive = incomeViewMode === card.key;
            const isSurplus = card.remaining >= 0;
            const excludedParts = [];
            if (card.excludedOtNet > 0) {
              excludedParts.push(`OT ${formatPeso(card.excludedOtNet, fakeMode)}`);
            }
            if (card.excludedExtraIncome > 0) {
              excludedParts.push(`Extra ${formatPeso(card.excludedExtraIncome, fakeMode)}`);
            }
            const dtiDisplay =
              !card.hasIncome && card.dtiStatus === 'High'
                ? 'N/A'
                : `${card.dtiPct.toFixed(0)}%`;

            return (
              <button
                key={card.key}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => setIncomeViewMode(card.key)}
                className={cn(
                  'group text-left rounded-xl border bg-card p-4 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                  isActive
                    ? 'border-primary/70 ring-1 ring-primary/30 bg-primary/[0.03]'
                    : 'border-border hover:border-foreground/25'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-foreground leading-tight">
                      {card.label}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                      {card.subtitle}
                      <span aria-hidden="true"> · </span>
                      {card.detail}
                    </div>
                  </div>
                  <span
                    className={cn(
                      'text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors',
                      isActive
                        ? 'text-primary font-semibold'
                        : 'text-muted-foreground group-hover:text-foreground'
                    )}
                  >
                    {isActive ? 'Active' : 'Select'}
                  </span>
                </div>

                {/* Primary Balance / Runway Readout */}
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <div
                    className={cn(
                      'font-mono text-lg sm:text-xl font-semibold tabular-nums tracking-tight',
                      isSurplus
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {card.remaining > 0 ? '+' : ''}
                    {formatPeso(card.remaining, fakeMode)}
                  </div>
                  <span
                    className={cn(
                      'text-[11px] font-medium font-mono tabular-nums whitespace-nowrap shrink-0',
                      isSurplus
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {isSurplus
                      ? `Surplus · ${Math.max(0, card.freePct).toFixed(0)}% free`
                      : 'Shortfall'}
                  </span>
                </div>

                {/* Allocation Progress Bar */}
                <div className="mt-2.5 h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, Math.max(0, card.allocationPct))}%` }}
                    className={cn(
                      'h-full transition-all duration-150',
                      isSurplus ? 'bg-emerald-500' : 'bg-rose-500'
                    )}
                  />
                </div>

                {/* Income vs Bills Pair */}
                <div className="mt-3 pt-2.5 border-t border-border/70 grid grid-cols-2 gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted-foreground">Income</div>
                    <div className="font-mono font-semibold tabular-nums text-foreground mt-0.5 truncate">
                      {formatPeso(card.income, fakeMode)}
                    </div>
                  </div>
                  <div className="min-w-0 text-right">
                    <div className="text-[11px] text-muted-foreground">
                      {card.offsetTotal > 0 ? 'Salary-Funded Bills' : 'Expenses'}
                    </div>
                    <div className="font-mono font-semibold tabular-nums text-foreground mt-0.5 truncate">
                      {formatPeso(card.salaryFunded, fakeMode)}
                    </div>
                  </div>
                </div>

                {/* Quiet Unboxed Footer Metadata */}
                <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span className="truncate">
                    {excludedParts.length > 0
                      ? `Excludes ${excludedParts.join(' · ')}`
                      : card.key === 'mixed'
                        ? 'Includes all logged income'
                        : 'No excluded income'}
                  </span>
                  <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                    DTI {dtiDisplay}{' '}
                    <span className={cn('font-sans font-medium', dtiToneClass(card.dtiStatus))}>
                      {card.dtiStatus}
                    </span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ─── CORE KPI STRIP ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label={
            isMonthScope
              ? `Monthly Income · ${activeIncomeMeta.shortLabel}`
              : `${periodKey} Income · ${activeIncomeMeta.shortLabel}`
          }
          value={formatPeso(activeStats.income, fakeMode)}
          subtext={
            isMonthScope
              ? incomeViewMode === 'base'
                ? monthStats.excludedOtNet > 0 || monthStats.excludedExtraIncome > 0
                  ? 'Base pay only · excludes OT & extra'
                  : 'Base pay only (5th + 20th)'
                : incomeViewMode === 'salary_ot'
                  ? monthStats.excludedExtraIncome > 0
                    ? `Base ${formatPeso(monthStats.baseSalary, fakeMode)} + OT ${formatPeso(monthStats.otIncome, fakeMode)} · excl. extra`
                    : `Base ${formatPeso(monthStats.baseSalary, fakeMode)} + OT ${formatPeso(monthStats.otIncome, fakeMode)}`
                  : monthStats.extraIncome > 0
                    ? `OT ${formatPeso(monthStats.otIncome, fakeMode)} · Extra +${formatPeso(monthStats.extraIncome, fakeMode)}`
                    : `OT net ${formatPeso(monthStats.otIncome, fakeMode)}`
              : incomeViewMode === 'base'
                ? periodStats.excludedOtNet > 0 || periodStats.excludedExtraIncome > 0
                  ? 'Base pay only · excludes OT & extra'
                  : 'Base salary only'
                : incomeViewMode === 'salary_ot'
                  ? periodStats.excludedExtraIncome > 0
                    ? `Base ${formatPeso(periodStats.baseSalary, fakeMode)} + OT ${formatPeso(periodStats.otCalc.net, fakeMode)} · excl. extra`
                    : `Base ${formatPeso(periodStats.baseSalary, fakeMode)} + OT ${formatPeso(periodStats.otCalc.net, fakeMode)}`
                  : periodStats.extraIncomeTotal > 0
                    ? `OT ${formatPeso(periodStats.otCalc.net, fakeMode)} · Extra +${formatPeso(periodStats.extraIncomeTotal, fakeMode)}`
                    : `OT net ${formatPeso(periodStats.otCalc.net, fakeMode)}`
          }
          tone="info"
        />
        <KpiCard
          label="Total Expenses"
          value={formatPeso(activeStats.expenses, fakeMode)}
          subtext={
            isMonthScope
              ? monthStats.christmasExpensesIncluded > 0
                ? `Incl. Christmas ${formatPeso(monthStats.christmasExpensesIncluded, fakeMode)} · ${(monthData['5th']?.expenses?.length || 0) + (monthData['20th']?.expenses?.length || 0) + (monthStats.christmas?.count || 0)} items`
                : `${(monthData['5th']?.expenses?.length || 0) + (monthData['20th']?.expenses?.length || 0)} items across month`
              : `${(periodData.expenses || []).length} items in ${periodKey}`
          }
        />
        <KpiCard
          label="Paid Progress"
          value={formatPeso(activeStats.paid, fakeMode)}
          subtext={`${paidPct.toFixed(0)}% settled`}
          tone="positive"
          progress={paidPct}
        />
        <KpiCard
          label={`Net Savings · ${activeIncomeMeta.shortLabel}`}
          value={formatPeso(activeStats.savings, fakeMode)}
          subtext={
            activeStats.income <= 0 && activeStats.expenses > 0
              ? `No income in ${activeIncomeMeta.shortLabel} view`
              : `${activeStats.savingsRate.toFixed(1)}% savings rate`
          }
          tone={activeStats.savings >= 0 ? 'positive' : 'negative'}
        />
      </div>

      {/* ─── PAY PERIOD TABS ─────────────────────────────────────────────── */}
      <Tabs value={christmasEnabled ? activeTab : activeTab === 'christmas' ? '5th' : activeTab} onValueChange={setActiveTab}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList
            className={cn(
              'w-full sm:w-auto grid sm:inline-flex',
              christmasEnabled ? 'grid-cols-4' : 'grid-cols-3'
            )}
          >
            <TabsTrigger value="5th">5th Payday</TabsTrigger>
            <TabsTrigger value="20th">20th Payday</TabsTrigger>
            <TabsTrigger value="overview">Full Month</TabsTrigger>
            {christmasEnabled && (
              <TabsTrigger value="christmas" className="gap-1.5">
                <Gift className="h-3.5 w-3.5 hidden sm:inline shrink-0" />
                <span>Christmas</span>
              </TabsTrigger>
            )}
          </TabsList>

          {!isMonthScope && canWrite && !readOnly && (
            <Button onClick={openAddExpense} className="w-full sm:w-auto">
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
              <CardHeader className="pb-3 flex flex-row items-start justify-between gap-3 space-y-0">
                <div className="min-w-0">
                  <CardTitle className="truncate">
                    Income &amp; Overtime ({pKey} Payday)
                  </CardTitle>
                  <CardDescription className="mt-1 text-xs font-mono tabular-nums leading-relaxed">
                    WD ₱{otConfig.weekdayRate.toLocaleString('en-PH')} · WE ₱{otConfig.weekendRate.toLocaleString('en-PH')} · &gt;8h ₱{otConfig.weekendOtRate.toLocaleString('en-PH')} · {otConfig.taxRatePct}% tax
                  </CardDescription>
                </div>
                {!readOnly && (
                  <div className="flex items-center gap-2 shrink-0">
                    {canWrite && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openAddExtraIncome('tax-refund')}
                        className="shrink-0 whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span className="sm:hidden">Income</span>
                        <span className="hidden sm:inline">Add Income</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={openOtConfigModal}
                      className="shrink-0 whitespace-nowrap"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span className="sm:hidden">Rates</span>
                      <span className="hidden sm:inline">Configure OT Rates</span>
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5 items-end">
                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor={`salary-${pKey}`} className="truncate">
                      Base Salary ({pKey})
                    </Label>
                    <div className="relative">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground"
                      >
                        ₱
                      </span>
                      <Input
                        id={`salary-${pKey}`}
                        type="number"
                        inputMode="decimal"
                        step="any"
                        disabled={readOnly}
                        value={periodData.salary ?? ''}
                        onChange={(e) =>
                          updatePeriod((pd) => ({ ...pd, salary: Number(e.target.value) || 0 }))
                        }
                        className="pl-7 font-mono tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <Label htmlFor={`ot-wd-${pKey}`} className="truncate">
                        Weekday OT
                      </Label>
                      <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                        ₱{otConfig.weekdayRate.toLocaleString('en-PH')}/h
                      </span>
                    </div>
                    <div className="relative">
                      <Input
                        id={`ot-wd-${pKey}`}
                        type="number"
                        inputMode="decimal"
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
                        className="pr-10 font-mono tabular-nums"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-muted-foreground"
                      >
                        hrs
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <Label htmlFor={`ot-we-${pKey}`} className="truncate">
                        <span className="sm:hidden">Weekend (≤8h)</span>
                        <span className="hidden sm:inline">Weekend / Rest Day</span>
                      </Label>
                      <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                        ₱{otConfig.weekendRate.toLocaleString('en-PH')}/h
                      </span>
                    </div>
                    <div className="relative">
                      <Input
                        id={`ot-we-${pKey}`}
                        type="number"
                        inputMode="decimal"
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
                        className="pr-10 font-mono tabular-nums"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-muted-foreground"
                      >
                        hrs
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <Label htmlFor={`ot-we-excess-${pKey}`} className="truncate">
                        Rest Day &gt;8h
                      </Label>
                      <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                        ₱{otConfig.weekendOtRate.toLocaleString('en-PH')}/h
                      </span>
                    </div>
                    <div className="relative">
                      <Input
                        id={`ot-we-excess-${pKey}`}
                        type="number"
                        inputMode="decimal"
                        step="0.5"
                        min="0"
                        disabled={readOnly}
                        value={periodData.ot?.weekendOt ?? ''}
                        onChange={(e) =>
                          updatePeriod((pd) => ({
                            ...pd,
                            ot: { ...(pd.ot || {}), weekendOt: Number(e.target.value) || 0 },
                          }))
                        }
                        className="pr-10 font-mono tabular-nums"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-muted-foreground"
                      >
                        hrs
                      </span>
                    </div>
                  </div>
                </div>

                {/* Desktop Separated Weekday vs. Weekend Gross / Tax / Net Table */}
                <div className="hidden md:block rounded-lg border border-border bg-secondary/25 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border text-[11px] font-medium text-muted-foreground">
                        <th className="text-left font-medium py-2.5 px-3.5">Overtime Breakdown</th>
                        <th className="text-right font-medium py-2.5 px-3.5">Hours</th>
                        <th className="text-right font-medium py-2.5 px-3.5">Gross (Before Tax)</th>
                        <th className="text-right font-medium py-2.5 px-3.5">Tax ({otConfig.taxRatePct}%)</th>
                        <th className="text-right font-medium py-2.5 px-3.5">Net (After Tax)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      <tr className={cn(periodStats.otCalc.weekdayHours === 0 && 'text-muted-foreground')}>
                        <td className="py-2.5 px-3.5 font-medium">Weekday OT</td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                          {periodStats.otCalc.weekdayHours}h
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                          {formatPeso(periodStats.otCalc.weekdayGross, fakeMode)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-rose-600/85 dark:text-rose-400/85">
                          -{formatPeso(periodStats.otCalc.weekdayTax, fakeMode)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-semibold tabular-nums">
                          {formatPeso(periodStats.otCalc.weekdayNet, fakeMode)}
                        </td>
                      </tr>
                      <tr className={cn(periodStats.otCalc.weekendHours === 0 && 'text-muted-foreground')}>
                        <td className="py-2.5 px-3.5 font-medium">Weekend / Rest Day (≤8h)</td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                          {periodStats.otCalc.weekendHours}h
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                          {formatPeso(periodStats.otCalc.weekendBaseGross, fakeMode)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-rose-600/85 dark:text-rose-400/85">
                          -{formatPeso(periodStats.otCalc.weekendBaseTax, fakeMode)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-semibold tabular-nums">
                          {formatPeso(periodStats.otCalc.weekendBaseNet, fakeMode)}
                        </td>
                      </tr>
                      <tr className={cn(periodStats.otCalc.weekendOtHours === 0 && 'text-muted-foreground')}>
                        <td className="py-2.5 px-3.5 font-medium">Rest Day Excess OT (&gt;8h)</td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                          {periodStats.otCalc.weekendOtHours}h
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                          {formatPeso(periodStats.otCalc.weekendExcessGross, fakeMode)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-rose-600/85 dark:text-rose-400/85">
                          -{formatPeso(periodStats.otCalc.weekendExcessTax, fakeMode)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-semibold tabular-nums">
                          {formatPeso(periodStats.otCalc.weekendExcessNet, fakeMode)}
                        </td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-border bg-secondary/45 font-semibold">
                        <td className="py-2.5 px-3.5 text-foreground">Total Overtime</td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-foreground">
                          {periodStats.otCalc.totalHours}h
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-foreground">
                          {formatPeso(periodStats.otCalc.gross, fakeMode)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                          -{formatPeso(periodStats.otCalc.tax, fakeMode)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatPeso(periodStats.otCalc.net, fakeMode)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Mobile iPhone 15 Pro Zero-Scroll Stacked Breakdown */}
                <div className="md:hidden rounded-lg border border-border bg-secondary/25 divide-y divide-border/70">
                  {[
                    {
                      label: 'Weekday OT',
                      hours: periodStats.otCalc.weekdayHours,
                      gross: periodStats.otCalc.weekdayGross,
                      tax: periodStats.otCalc.weekdayTax,
                      net: periodStats.otCalc.weekdayNet,
                    },
                    {
                      label: 'Weekend / Rest Day (≤8h)',
                      hours: periodStats.otCalc.weekendHours,
                      gross: periodStats.otCalc.weekendBaseGross,
                      tax: periodStats.otCalc.weekendBaseTax,
                      net: periodStats.otCalc.weekendBaseNet,
                    },
                    {
                      label: 'Rest Day Excess (>8h)',
                      hours: periodStats.otCalc.weekendOtHours,
                      gross: periodStats.otCalc.weekendExcessGross,
                      tax: periodStats.otCalc.weekendExcessTax,
                      net: periodStats.otCalc.weekendExcessNet,
                    },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className={cn(
                        'px-3.5 py-2.5 space-y-0.5',
                        row.hours === 0 && 'opacity-65'
                      )}
                    >
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-medium text-foreground truncate">
                          {row.label}{' '}
                          <span className="font-mono tabular-nums text-muted-foreground">
                            · {row.hours}h
                          </span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-foreground shrink-0">
                          {formatPeso(row.net, fakeMode)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-muted-foreground">
                        <span>Gross {formatPeso(row.gross, fakeMode)}</span>
                        <span className="text-rose-600/85 dark:text-rose-400/85">
                          Tax ({otConfig.taxRatePct}%) -{formatPeso(row.tax, fakeMode)}
                        </span>
                      </div>
                    </div>
                  ))}
                  <div className="px-3.5 py-2.5 bg-secondary/45 space-y-0.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs font-semibold">
                      <span className="text-foreground">
                        Total Overtime{' '}
                        <span className="font-mono tabular-nums text-muted-foreground font-medium">
                          · {periodStats.otCalc.totalHours}h
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                        {formatPeso(periodStats.otCalc.net, fakeMode)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-muted-foreground">
                      <span>Gross {formatPeso(periodStats.otCalc.gross, fakeMode)}</span>
                      <span className="text-rose-600 dark:text-rose-400">
                        Tax -{formatPeso(periodStats.otCalc.tax, fakeMode)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Additional / Unexpected Income (Tax Refund, Bonus, Reimbursements, Side Income) */}
                <div className="border-t border-border pt-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground">
                        Additional Income ({pKey} Cutoff)
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {extraIncomeSummary.count > 0 ? (
                          incomeViewMode === 'mixed' ? (
                            `${extraIncomeSummary.count} ${extraIncomeSummary.count === 1 ? 'entry' : 'entries'} included in Mixed ${pKey} Take-Home & Remaining Salary`
                          ) : (
                            <>
                              Excluded from active {activeIncomeMeta.label} view
                              <span aria-hidden="true"> · </span>
                              <button
                                type="button"
                                onClick={() => setIncomeViewMode('mixed')}
                                className="font-medium text-primary hover:underline cursor-pointer"
                              >
                                Switch to Mixed
                              </button>
                            </>
                          )
                        ) : (
                          'Tax refund, bonus, reimbursement, or unexpected cash for this cutoff'
                        )}
                      </div>
                    </div>
                    {!readOnly && canWrite && extraIncomeSummary.count > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openAddExtraIncome('tax-refund')}
                        className="shrink-0 whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Income
                      </Button>
                    )}
                  </div>

                  {extraIncomeSummary.count === 0 ? (
                    <div className="rounded-lg border border-dashed border-border/80 bg-secondary/15 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <span className="text-xs text-muted-foreground">
                        No additional income logged for {currentCutoffLabel} yet.
                      </span>
                      {!readOnly && canWrite && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openAddExtraIncome('tax-refund')}
                          className="w-full sm:w-auto shrink-0 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Tax Refund / Extra Income
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-border bg-secondary/20 divide-y divide-border/70 overflow-hidden">
                      {extraIncomeSummary.items.map((item) => {
                        const isDeposited = Boolean(
                          item.deposit?.syncedAccountId && Number(item.deposit?.syncedAccountAmount) > 0
                        );
                        const depositAccName =
                          accountsById[item.deposit?.syncedAccountId]?.name ||
                          item.deposit?.accountName ||
                          '';
                        const isConfirming = confirmDeleteExtraId === item.id;
                        return (
                          <div
                            key={item.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-xs sm:text-sm font-medium text-foreground truncate">
                                {item.label}
                              </div>
                              <div className="mt-0.5 text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                <span>{getExtraIncomeCategoryLabel(item.category)}</span>
                                {item.date && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">{item.date}</span>
                                  </>
                                )}
                                {isDeposited && depositAccName && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-sky-600 dark:text-sky-400 font-medium">
                                      Deposited to {depositAccName}
                                    </span>
                                  </>
                                )}
                                {item.note && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="truncate max-w-[220px]">{item.note}</span>
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                              <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                                +{formatPeso(item.amount, fakeMode)}
                              </span>
                              {!readOnly && canUpdate && (
                                isConfirming ? (
                                  <div className="flex items-center gap-1">
                                    <Button
                                      type="button"
                                      variant="destructive"
                                      size="sm"
                                      onClick={() => handleDeleteExtraIncome(item)}
                                      className="h-8 px-2.5 text-xs"
                                    >
                                      Remove
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setConfirmDeleteExtraId(null)}
                                      className="h-8 px-2 text-xs"
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                ) : (
                                  <div className="flex items-center">
                                    <button
                                      type="button"
                                      onClick={() => openEditExtraIncome(item)}
                                      aria-label={`Edit ${item.label}`}
                                      className="min-h-[40px] min-w-[36px] sm:min-h-[32px] sm:min-w-[32px] inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteExtraId(item.id)}
                                      aria-label={`Delete ${item.label}`}
                                      className="min-h-[40px] min-w-[36px] sm:min-h-[32px] sm:min-w-[32px] inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-secondary transition-colors"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                )
                              )}
                            </div>
                          </div>
                        );
                      })}
                      <div className="px-3.5 py-2.5 bg-secondary/45 flex items-center justify-between gap-2 text-xs font-semibold">
                        <span className="text-foreground">Total Additional Income</span>
                        <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          +{formatPeso(extraIncomeSummary.total, fakeMode)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* ─── LIVE REMAINING SALARY MONITOR CARD ──────────────────── */}
            <Card>
              <CardHeader className="pb-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 space-y-0">
                <div className="min-w-0">
                  <CardTitle className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <Wallet className="h-4 w-4 text-primary shrink-0" />
                    <span className="truncate">Salary Monitor ({pKey} Payday)</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      · {activeIncomeMeta.label}
                    </span>
                  </CardTitle>
                  <CardDescription className="mt-0.5">
                    {incomeViewMode === 'base'
                      ? 'Pure base salary runway — excludes overtime and extra income'
                      : incomeViewMode === 'salary_ot'
                        ? 'Regular payroll runway (Base + OT) — excludes 13th month and extra income'
                        : 'Combined paycheck runway across base salary, overtime, extra income, and account offsets'}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 shrink-0">
                  {renderIncomeModeSwitcher(`Switch ${pKey} Payday Salary Monitor view`)}
                  <div className="text-right shrink-0">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      Cash on hand today
                    </div>
                    <div
                      className={cn(
                        'font-mono text-sm sm:text-base font-semibold tabular-nums',
                        salaryRunway.cashOnHandToday >= 0
                          ? 'text-foreground'
                          : 'text-rose-600 dark:text-rose-400'
                      )}
                    >
                      {formatPeso(salaryRunway.cashOnHandToday, fakeMode)}
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0 border-t border-border">
                <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border">
                  {/* 1. Cutoff Take-Home */}
                  <div className="p-3.5 sm:p-4">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      {incomeViewMode === 'base'
                        ? 'Pure Base Salary'
                        : incomeViewMode === 'salary_ot'
                          ? 'Salary + OT Take-Home'
                          : 'Cutoff Take-Home (Mixed)'}
                    </div>
                    <div className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-foreground">
                      {formatPeso(salaryRunway.takeHome, fakeMode)}
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground font-mono tabular-nums truncate">
                      {incomeViewMode === 'base'
                        ? salaryRunway.excludedOtNet > 0 || salaryRunway.excludedExtraIncome > 0
                          ? `Base only · excl. OT & extra`
                          : `Base ${formatPeso(salaryRunway.baseSalary, fakeMode)}`
                        : incomeViewMode === 'salary_ot'
                          ? `Base ${formatPeso(salaryRunway.baseSalary, fakeMode)} + OT ${formatPeso(salaryRunway.includedOtNet, fakeMode)}${
                              salaryRunway.excludedExtraIncome > 0 ? ' · excl. extra' : ''
                            }`
                          : `Base ${formatPeso(salaryRunway.baseSalary, fakeMode)} + OT ${formatPeso(salaryRunway.includedOtNet, fakeMode)}${
                              salaryRunway.includedExtraIncome > 0
                                ? ` + Extra ${formatPeso(salaryRunway.includedExtraIncome, fakeMode)}`
                                : ''
                            }`}
                    </div>
                  </div>

                  {/* 2. Paid from Salary */}
                  <div className="p-3.5 sm:p-4 border-l border-border lg:border-l-0">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      Paid from Salary
                    </div>
                    <div className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatPeso(salaryRunway.paidFromSalary, fakeMode)}
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground font-mono tabular-nums truncate">
                      {salaryRunway.paidSalaryCount} {salaryRunway.paidSalaryCount === 1 ? 'bill' : 'bills'} settled
                    </div>
                  </div>

                  {/* 3. Pending (Salary) */}
                  <div className="p-3.5 sm:p-4">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      Pending (Salary)
                    </div>
                    <div
                      className={cn(
                        'mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums',
                        salaryRunway.pendingFromSalary > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-foreground'
                      )}
                    >
                      {formatPeso(salaryRunway.pendingFromSalary, fakeMode)}
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground font-mono tabular-nums truncate">
                      {salaryRunway.pendingSalaryCount} {salaryRunway.pendingSalaryCount === 1 ? 'bill' : 'bills'} unpaid
                    </div>
                  </div>

                  {/* 4. Remaining Salary */}
                  <div className="p-3.5 sm:p-4 border-l border-border lg:border-l-0">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      {salaryRunway.shortfall > 0 ? 'Salary Shortfall' : 'Remaining Salary'}
                    </div>
                    <div
                      className={cn(
                        'mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums',
                        salaryRunway.remainingSalary >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      )}
                    >
                      {salaryRunway.remainingSalary > 0 ? '+' : ''}
                      {formatPeso(salaryRunway.remainingSalary, fakeMode)}
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground font-mono tabular-nums truncate">
                      {salaryRunway.shortfall > 0
                        ? incomeViewMode === 'base' && (salaryRunway.excludedOtNet > 0 || salaryRunway.excludedExtraIncome > 0)
                          ? 'Shortfall on pure base pay'
                          : incomeViewMode === 'salary_ot' && salaryRunway.excludedExtraIncome > 0
                            ? 'Shortfall without extra income'
                            : 'Shortfall · offset or roll over'
                        : `${Math.max(0, salaryRunway.freePctOfTakeHome).toFixed(1)}% of paycheck free`}
                    </div>
                  </div>
                </div>

                {/* Stacked Salary Allocation Bar */}
                <div className="border-t border-border px-3.5 sm:px-4 py-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="font-medium text-foreground">Salary Allocation</span>
                    <span className="font-mono tabular-nums">
                      {formatPeso(salaryRunway.totalSalaryFunded, fakeMode)} salary-funded / {formatPeso(salaryRunway.takeHome, fakeMode)} take-home
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-secondary overflow-hidden flex">
                    {salaryRunway.paidPctOfBar > 0 && (
                      <div
                        style={{ width: `${salaryRunway.paidPctOfBar}%` }}
                        className="h-full bg-emerald-500 transition-all duration-200"
                        title={`Paid from Salary: ${formatPeso(salaryRunway.paidFromSalary, fakeMode)}`}
                      />
                    )}
                    {salaryRunway.pendingPctOfBar > 0 && (
                      <div
                        style={{ width: `${salaryRunway.pendingPctOfBar}%` }}
                        className={cn(
                          'h-full transition-all duration-200',
                          salaryRunway.shortfall > 0 ? 'bg-rose-500/85' : 'bg-amber-500'
                        )}
                        title={`Pending from Salary: ${formatPeso(salaryRunway.pendingFromSalary, fakeMode)}`}
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-xs bg-emerald-500 shrink-0" aria-hidden="true" />
                      <span className="font-medium text-foreground">Paid</span>
                      <span className="font-mono tabular-nums">{formatPeso(salaryRunway.paidFromSalary, fakeMode)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={cn(
                          'h-2 w-2 rounded-xs shrink-0',
                          salaryRunway.shortfall > 0 ? 'bg-rose-500/85' : 'bg-amber-500'
                        )}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-foreground">Pending</span>
                      <span className="font-mono tabular-nums">{formatPeso(salaryRunway.pendingFromSalary, fakeMode)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={cn(
                          'h-2 w-2 rounded-xs shrink-0',
                          salaryRunway.shortfall > 0 ? 'bg-rose-600' : 'bg-muted-foreground/35'
                        )}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-foreground">
                        {salaryRunway.shortfall > 0 ? 'Shortfall' : 'Remaining'}
                      </span>
                      <span
                        className={cn(
                          'font-mono tabular-nums font-medium',
                          salaryRunway.shortfall > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        )}
                      >
                        {formatPeso(
                          salaryRunway.shortfall > 0 ? salaryRunway.shortfall : salaryRunway.remainingSalary,
                          fakeMode
                        )}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Per-Account Offset Audit Row */}
                {salaryRunway.offsetCount > 0 && (
                  <div className="border-t border-border bg-secondary/20 px-3.5 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                      <span className="inline-flex items-center gap-1.5 font-medium text-sky-700 dark:text-sky-300 shrink-0">
                        <Wallet className="h-3.5 w-3.5" />
                        Offset by Accounts:
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-foreground">
                        {formatPeso(salaryRunway.offsetTotal, fakeMode)}
                      </span>
                      <span className="text-muted-foreground">
                        across {salaryRunway.offsetCount} {salaryRunway.offsetCount === 1 ? 'bill' : 'bills'}
                      </span>
                      {salaryRunway.byAccount.map((acc) => (
                        <span
                          key={acc.accountId || acc.accountName}
                          className="text-[11px] font-mono tabular-nums text-muted-foreground"
                        >
                          · <span className="text-foreground font-sans font-medium">{acc.accountName}</span>{' '}
                          {formatPeso(acc.amount, fakeMode)}
                        </span>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setOnlyOffset((v) => !v)}
                      className="text-[11px] font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300 hover:underline self-start sm:self-auto shrink-0 cursor-pointer"
                    >
                      {onlyOffset ? 'Show all bills' : 'Filter offset bills'}
                    </button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* ─── COMPACT PAYDAY INSIGHTS & CATEGORY MIX STRIP ────────── */}
            <Card>
              <CardContent className="p-0">
                <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border">
                  {/* 1. Safe-to-Spend */}
                  <div className="p-3.5 sm:p-4">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      Safe-to-Spend
                    </div>
                    <div
                      className={cn(
                        'mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums',
                        cutoffInsights.safeToSpend >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      )}
                    >
                      {formatPeso(cutoffInsights.safeToSpend, fakeMode)}
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground font-mono tabular-nums truncate">
                      {salaryRunway.offsetCount > 0
                        ? `After ${formatPeso(salaryRunway.offsetTotal, fakeMode)} offset`
                        : `Cash left today ${formatPeso(cutoffInsights.cashLeftToday, fakeMode)}`}
                    </div>
                  </div>

                  {/* 2. Debt-to-Income */}
                  <div className="p-3.5 sm:p-4 border-l border-border lg:border-l-0">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      Debt-to-Income ({activeIncomeMeta.shortLabel})
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="font-mono text-base sm:text-lg font-semibold tabular-nums text-foreground">
                        {!cutoffInsights.hasIncome && cutoffInsights.debtTotal > 0
                          ? '—'
                          : `${cutoffInsights.dtiPct.toFixed(1)}%`}
                      </span>
                      <span className={cn('text-[11px] font-semibold', dtiToneClass(cutoffInsights.dtiStatus))}>
                        {cutoffInsights.dtiStatus}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground font-mono tabular-nums truncate">
                      {formatPeso(cutoffInsights.debtTotal, fakeMode)} debt spend
                    </div>
                  </div>

                  {/* 3. Carryover Drag */}
                  <div className="p-3.5 sm:p-4">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      Carryover Drag
                    </div>
                    <div
                      className={cn(
                        'mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums',
                        cutoffInsights.carryoverInTotal > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-foreground'
                      )}
                    >
                      {formatPeso(cutoffInsights.carryoverInTotal, fakeMode)}
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground font-mono tabular-nums truncate">
                      {cutoffInsights.carryoverInCount > 0
                        ? `${cutoffInsights.carryoverDragPct.toFixed(0)}% of bills · ${cutoffInsights.carryoverInCount} rolled`
                        : 'Clean slate · no rolled bills'}
                    </div>
                  </div>

                  {/* 4. Queued Next Cutoff */}
                  <div className="p-3.5 sm:p-4 border-l border-border lg:border-l-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-muted-foreground truncate">
                        Queued ({cutoffInsights.queuedNextCutoff.cutoff.shortLabel})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          jumpToCutoff(
                            cutoffInsights.queuedNextCutoff.cutoff.monthKey,
                            cutoffInsights.queuedNextCutoff.cutoff.periodKey
                          )
                        }
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300 hover:underline shrink-0 cursor-pointer"
                      >
                        View
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-foreground">
                      {formatPeso(cutoffInsights.queuedNextCutoff.total, fakeMode)}
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground font-mono tabular-nums truncate">
                      {cutoffInsights.queuedNextCutoff.count > 0
                        ? `${cutoffInsights.queuedNextCutoff.count} rolled ${cutoffInsights.queuedNextCutoff.count === 1 ? 'bill' : 'bills'} ahead`
                        : 'No rolled bills queued'}
                    </div>
                  </div>
                </div>

                {/* Cutoff Category Mix Bar */}
                <div className="border-t border-border px-3.5 sm:px-4 py-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="font-medium text-foreground">Category Spend Share ({pKey} Payday)</span>
                    <span className="font-mono tabular-nums">
                      {formatPeso(cutoffInsights.summary.totalExpenses, fakeMode)} total
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-secondary overflow-hidden flex">
                    {cutoffInsights.summary.totalExpenses > 0 ? (
                      cutoffInsights.categories.map((c) =>
                        c.pct > 0 ? (
                          <div
                            key={c.key}
                            style={{ width: `${c.pct}%`, backgroundColor: c.color }}
                            className="h-full transition-all duration-200"
                            title={`${c.label}: ${formatPeso(c.amount, fakeMode)} (${c.pct.toFixed(1)}%)`}
                          />
                        ) : null
                      )
                    ) : (
                      <div className="h-full w-full bg-secondary" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                    {cutoffInsights.categories.map((c) => (
                      <div key={c.key} className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <span
                          className="h-2 w-2 rounded-xs shrink-0"
                          style={{ backgroundColor: c.color }}
                          aria-hidden="true"
                        />
                        <span className="font-medium text-foreground">{c.label}</span>
                        <span className="font-mono tabular-nums">
                          {formatPeso(c.amount, fakeMode)} ({c.pct.toFixed(0)}%)
                        </span>
                      </div>
                    ))}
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
                    {canReorderExpenses ? ' · Drag handle to reorder (auto-saved)' : ''}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
                  {salaryRunway.offsetCount > 0 && (
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer select-none">
                      <Switch checked={onlyOffset} onCheckedChange={setOnlyOffset} />
                      <span>Offset only</span>
                    </label>
                  )}
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer select-none">
                    <Switch checked={onlyUnpaid} onCheckedChange={setOnlyUnpaid} />
                    <span>Unpaid only</span>
                  </label>
                  <PageSizeSelect
                    pageSize={expensesPagination.pageSize}
                    onPageSizeChange={expensesPagination.setPageSize}
                    options={expensesPagination.pageSizeOptions}
                  />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Unrolled Partial Debt / Bill Callout */}
                {unrolledRemainingItems.length > 0 && canUpdate && !readOnly && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5">
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                      <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                      <div className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                        <span className="font-semibold font-mono tabular-nums">
                          {formatPeso(totalUnrolledRemaining, fakeMode)}
                        </span>{' '}
                        unpaid remaining across{' '}
                        <span className="font-semibold">
                          {unrolledRemainingItems.length === 1
                            ? unrolledRemainingItems[0].item.name
                            : `${unrolledRemainingItems.length} bills`}
                        </span>
                        . Carry over to <span className="font-semibold">{nextCutoff.label}</span>, next month, or any future cutoff.
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="xs"
                      className="shrink-0 border-amber-500/40 bg-background/80 text-amber-700 hover:bg-amber-500/15 hover:text-amber-800 dark:text-amber-300 dark:hover:text-amber-200 w-full sm:w-auto"
                      onClick={() =>
                        openCarryOverModal(
                          unrolledRemainingItems[0].item,
                          unrolledRemainingItems[0].idx
                        )
                      }
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      Carry Over {unrolledRemainingItems.length === 1 ? '' : unrolledRemainingItems[0].item.name}
                    </Button>
                  </div>
                )}

                {visibleExpenses.length === 0 ? (
                  <EmptyState
                    icon={CalendarRange}
                    title={
                      onlyOffset
                        ? 'No offset bills match'
                        : onlyUnpaid
                          ? 'All expenses settled'
                          : 'No expenses for this period'
                    }
                    description={
                      onlyOffset
                        ? 'Clear the offset filter or assign an account offset to any bill.'
                        : onlyUnpaid
                          ? 'Every planned item in this pay period is marked as paid.'
                          : 'Add your first bill or copy last month’s budget template.'
                    }
                    action={
                      onlyOffset ? (
                        <Button size="sm" variant="outline" onClick={() => setOnlyOffset(false)}>
                          Show all bills
                        </Button>
                      ) : !onlyUnpaid && canWrite && !readOnly ? (
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <Button
                            size="sm"
                            onClick={() =>
                              openMasterTemplateModal(
                                masterTemplate.hasSavedTemplate ||
                                  debts.some((d) => getCardBudgetPlan(d).included)
                                  ? 'apply'
                                  : 'edit'
                              )
                            }
                          >
                            <LayoutTemplate className="h-4 w-4" />
                            Apply Master Template
                          </Button>
                          <Button size="sm" variant="outline" onClick={openAddExpense}>
                            <Plus className="h-4 w-4" />
                            Add Expense
                          </Button>
                        </div>
                      ) : null
                    }
                  />
                ) : (
                  <>
                    <TableActiveControlsBar table={expensesTable} className="rounded-lg border border-border" />
                    {expensesTable.displayRows.length === 0 ? (
                      <EmptyState
                        icon={CalendarRange}
                        title="No bills match your column filters"
                        description="Adjust or clear your active column filters to see planned expenses."
                        action={
                          <Button size="sm" variant="outline" onClick={expensesTable.clearAllFilters}>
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
                            {canReorderExpenses && <TableDragHead />}
                            <SortableFilterableHead col={expenseTableColumns[0]} table={expensesTable} className="w-16" />
                            <SortableFilterableHead col={expenseTableColumns[1]} table={expensesTable} />
                            <SortableFilterableHead col={expenseTableColumns[2]} table={expensesTable} />
                            <SortableFilterableHead col={expenseTableColumns[3]} table={expensesTable} />
                            <SortableFilterableHead col={expenseTableColumns[4]} table={expensesTable} />
                            <SortableFilterableHead col={expenseTableColumns[5]} table={expensesTable} />
                            {canUpdate && !readOnly && <TableHead className="text-right">Actions</TableHead>}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {expensesPagination.visibleItems.map((rowEntry, pageRowIdx) => {
                            const { item, idx, meta, offsetMeta } = rowEntry;
                            const visiblePos = (expensesPagination.page - 1) * expensesPagination.pageSize + pageRowIdx;
                            const isConfirming = confirmDeleteIdx === idx;
                            const dragInfo = expensesTable.getRowDragProps(rowEntry, visiblePos);
                            const linkedCard = item.linkedDebtId ? debtsById[item.linkedDebtId] : null;
                            const rolledInfo = item.carryOverTo;
                            const carriedFromInfo = item.carryOverFrom;
                            const liveCardBilling =
                              linkedCard && item.billingMode && item.billingMode !== 'manual'
                                ? resolveCardBillingAmount(linkedCard, instPlans, item.billingMode)
                                : null;
                            const hasStaleCardBill = Boolean(
                              liveCardBilling &&
                                !item.done &&
                                !carriedFromInfo &&
                                liveCardBilling.resolvedAmount !== meta.budget
                            );

                            return (
                              <TableRow
                                key={`${item.name}-${idx}`}
                                {...dragInfo.rowProps}
                                className={cn(
                                  item.done && !meta.isPartial && 'opacity-65',
                                  getDragRowClassName(dragInfo)
                                )}
                              >
                                {canReorderExpenses && <TableDragCell handleProps={dragInfo.handleProps} />}
                                <TableCell className="w-12">
                                  <Checkbox
                                    checked={Boolean(item.done)}
                                    disabled={readOnly || !canUpdate}
                                    onCheckedChange={() => toggleExpensePaid(idx)}
                                    aria-label={`Mark ${item.name} as ${item.done ? 'unpaid' : 'paid'}`}
                                  />
                                </TableCell>
                                <TableCell className="max-w-[320px]">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={cn(
                                        'font-medium text-foreground',
                                        item.done && !meta.isPartial && 'line-through text-muted-foreground'
                                      )}
                                    >
                                      {item.name}
                                    </span>
                                    {linkedCard && (
                                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                        <span aria-hidden="true">·</span>
                                        <CreditCard className="h-3 w-3" />
                                        {linkedCard.name}
                                        {liveCardBilling ? ` · ${liveCardBilling.modeShortLabel}` : ''}
                                      </span>
                                    )}
                                  </div>
                                  {hasStaleCardBill && canUpdate && !readOnly && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSyncSingleCardBill(idx, linkedCard, item.billingMode)
                                      }
                                      className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300 hover:underline cursor-pointer leading-snug"
                                    >
                                      <RefreshCw className="h-3 w-3 shrink-0" />
                                      <span>
                                        Sync latest {liveCardBilling.modeShortLabel}:{' '}
                                        {formatPeso(liveCardBilling.resolvedAmount, fakeMode)}
                                      </span>
                                    </button>
                                  )}
                                  {offsetMeta.hasOffset && (
                                    <button
                                      type="button"
                                      onClick={() => canUpdate && !readOnly && openOffsetModal(item, idx)}
                                      className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300 hover:underline text-left cursor-pointer leading-snug"
                                    >
                                      <Wallet className="h-3 w-3 shrink-0" />
                                      <span>
                                        {offsetMeta.isFullOffset
                                          ? `Offset via ${offsetMeta.accountName} · ${formatPeso(offsetMeta.offsetAmount, fakeMode)}`
                                          : `Split: ${formatPeso(offsetMeta.offsetAmount, fakeMode)} via ${offsetMeta.accountName} · ${formatPeso(offsetMeta.salaryPortion, fakeMode)} Salary`}
                                        {offsetMeta.isSynced ? ' · Synced' : ''}
                                      </span>
                                    </button>
                                  )}
                                  {carriedFromInfo && (
                                    <div className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400/90 leading-snug">
                                      {formatCarryOverBreakdown(carriedFromInfo, fakeMode)}
                                    </div>
                                  )}
                                  {rolledInfo && (
                                    <button
                                      type="button"
                                      onClick={() => jumpToCutoff(rolledInfo.monthKey, rolledInfo.periodKey)}
                                      className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300 hover:underline cursor-pointer"
                                    >
                                      <span>
                                        Rolled {formatPeso(rolledInfo.amount, fakeMode)} → {rolledInfo.targetLabel}
                                      </span>
                                      <ArrowRight className="h-3 w-3" />
                                    </button>
                                  )}
                                </TableCell>
                                <TableCell className="text-xs text-muted-foreground">
                                  {meta.category}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                                  {formatPeso(meta.budget, fakeMode)}
                                </TableCell>
                                <TableCell className="text-right font-mono font-semibold tabular-nums">
                                  {formatPeso(meta.actual, fakeMode)}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs font-medium tabular-nums">
                                  {meta.diff < 0 ? (
                                    <span className="text-rose-600 dark:text-rose-400">
                                      {formatPeso(meta.diff, fakeMode)}
                                    </span>
                                  ) : meta.remaining > 0 ? (
                                    rolledInfo ? (
                                      <span className="text-sky-600 dark:text-sky-400">
                                        Partial · {formatPeso(meta.remaining, fakeMode)} rolled
                                      </span>
                                    ) : (
                                      <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                        {formatPeso(meta.remaining, fakeMode)} left
                                      </span>
                                    )
                                  ) : meta.diff > 0 ? (
                                    rolledInfo ? (
                                      <span className="text-sky-600 dark:text-sky-400">
                                        Passed · {formatPeso(meta.diff, fakeMode)}
                                      </span>
                                    ) : (
                                      <span className="text-emerald-600 dark:text-emerald-400">
                                        +{formatPeso(meta.diff, fakeMode)}
                                      </span>
                                    )
                                  ) : (
                                    <span className="text-muted-foreground">On target</span>
                                  )}
                                </TableCell>
                                {canUpdate && !readOnly && (
                                  <TableCell className="text-right">
                                    <div className="inline-flex items-center gap-1">
                                      {isConfirming ? (
                                        <>
                                          <Button variant="destructiveSolid" size="xs" onClick={() => deleteExpense(idx)}>
                                            Confirm
                                          </Button>
                                          <Button variant="ghost" size="iconSm" onClick={() => setConfirmDeleteIdx(null)} aria-label="Cancel delete">
                                            <X className="h-3.5 w-3.5" />
                                          </Button>
                                        </>
                                      ) : (
                                        <>
                                          {accounts.length > 0 && (meta.budget > 0 || meta.actual > 0) && (
                                            <Button
                                              variant="outline"
                                              size="xs"
                                              className={cn(
                                                offsetMeta.hasOffset
                                                  ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 hover:bg-sky-500/15 dark:text-sky-300'
                                                  : 'text-muted-foreground hover:text-foreground'
                                              )}
                                              onClick={() => openOffsetModal(item, idx)}
                                              title="Offset this bill fully or partially using a bank or savings account"
                                            >
                                              <Wallet className="h-3 w-3" />
                                              Offset
                                            </Button>
                                          )}
                                          {meta.canCarryOver && (
                                            <Button
                                              variant="outline"
                                              size="xs"
                                              className={cn(
                                                'mr-0.5',
                                                rolledInfo
                                                  ? 'border-sky-500/35 text-sky-700 hover:bg-sky-500/10 dark:text-sky-300'
                                                  : meta.isDiscretionary
                                                    ? 'border-sky-500/35 text-sky-700 hover:bg-sky-500/10 dark:text-sky-300'
                                                    : 'border-amber-500/40 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300'
                                              )}
                                              onClick={() => openCarryOverModal(item, idx)}
                                              title={
                                                meta.isDiscretionary
                                                  ? 'Pass or move this budgeted item to another month or cutoff'
                                                  : 'Carry over remaining balance to another month or cutoff'
                                              }
                                            >
                                              <ArrowRightLeft className="h-3 w-3" />
                                              {rolledInfo
                                                ? 'Adjust'
                                                : meta.isDiscretionary
                                                  ? 'Pass / Move'
                                                  : 'Carry Over'}
                                            </Button>
                                          )}
                                          <Button variant="ghost" size="iconSm" onClick={() => openEditExpense(item, idx)} aria-label={`Edit ${item.name}`}>
                                            <Pencil className="h-3.5 w-3.5" />
                                          </Button>
                                          <Button
                                            variant="ghost"
                                            size="iconSm"
                                            className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                            onClick={() => setConfirmDeleteIdx(idx)}
                                            aria-label={`Delete ${item.name}`}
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
                      {expensesPagination.visibleItems.map(({ item, idx, meta, offsetMeta }, pageRowIdx) => {
                        const visiblePos = (expensesPagination.page - 1) * expensesPagination.pageSize + pageRowIdx;
                        const isFirstVisible = visiblePos <= 0;
                        const isLastVisible = visiblePos >= visibleExpenses.length - 1;
                        const isConfirming = confirmDeleteIdx === idx;
                        const linkedCard = item.linkedDebtId ? debtsById[item.linkedDebtId] : null;
                        const rolledInfo = item.carryOverTo;
                        const carriedFromInfo = item.carryOverFrom;
                        const canOffsetRow = accounts.length > 0 && (meta.budget > 0 || meta.actual > 0);
                        const liveCardBilling =
                          linkedCard && item.billingMode && item.billingMode !== 'manual'
                            ? resolveCardBillingAmount(linkedCard, instPlans, item.billingMode)
                            : null;
                        const hasStaleCardBill = Boolean(
                          liveCardBilling &&
                            !item.done &&
                            !carriedFromInfo &&
                            liveCardBilling.resolvedAmount !== meta.budget
                        );

                        return (
                          <div key={`${item.name}-${idx}`} className="py-3 first:pt-0 last:pb-0 space-y-2">
                            <div className="flex items-start gap-2.5">
                              <Checkbox
                                checked={Boolean(item.done)}
                                touchWrapper
                                disabled={readOnly || !canUpdate}
                                onCheckedChange={() => toggleExpensePaid(idx)}
                                aria-label={`Toggle ${item.name} paid`}
                              />
                              <button
                                type="button"
                                onClick={() => canUpdate && !readOnly && openEditExpense(item, idx)}
                                className="min-w-0 flex-1 py-1 text-left cursor-pointer"
                              >
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={cn(
                                      'text-sm font-semibold text-foreground truncate',
                                      item.done && !meta.isPartial && 'line-through text-muted-foreground'
                                    )}
                                  >
                                    {item.name}
                                  </span>
                                  {linkedCard && (
                                    <span className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground shrink-0">
                                      <CreditCard className="h-2.5 w-2.5" />
                                      {linkedCard.name}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {meta.category} · Budget {formatPeso(meta.budget, fakeMode)}
                                </div>
                                {offsetMeta.hasOffset && (
                                  <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 leading-snug">
                                    <Wallet className="h-3 w-3 shrink-0" />
                                    <span>
                                      {offsetMeta.isFullOffset
                                        ? `Offset via ${offsetMeta.accountName} · ${formatPeso(offsetMeta.offsetAmount, fakeMode)}`
                                        : `Split: ${formatPeso(offsetMeta.offsetAmount, fakeMode)} ${offsetMeta.accountName} · ${formatPeso(offsetMeta.salaryPortion, fakeMode)} Salary`}
                                      {offsetMeta.isSynced ? ' · Synced' : ''}
                                    </span>
                                  </div>
                                )}
                                {carriedFromInfo && (
                                  <div className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400/90 leading-snug">
                                    {formatCarryOverBreakdown(carriedFromInfo, fakeMode)}
                                  </div>
                                )}
                              </button>
                              <div className="text-right shrink-0 pt-1">
                                <div className="font-mono text-sm font-semibold text-foreground tabular-nums">
                                  {formatPeso(meta.actual, fakeMode)}
                                </div>
                                {meta.remaining > 0 ? (
                                  <div
                                    className={cn(
                                      'text-[11px] font-mono font-medium tabular-nums',
                                      rolledInfo
                                        ? 'text-sky-600 dark:text-sky-400'
                                        : 'text-amber-600 dark:text-amber-400'
                                    )}
                                  >
                                    {rolledInfo
                                      ? `Rolled → ${rolledInfo.targetLabel}`
                                      : `${formatPeso(meta.remaining, fakeMode)} left`}
                                  </div>
                                ) : meta.unspent > 0 ? (
                                  <div
                                    className={cn(
                                      'text-[11px] font-mono font-medium tabular-nums',
                                      rolledInfo
                                        ? 'text-sky-600 dark:text-sky-400'
                                        : 'text-emerald-600 dark:text-emerald-400'
                                    )}
                                  >
                                    {rolledInfo
                                      ? `Passed → ${rolledInfo.targetLabel}`
                                      : `+${formatPeso(meta.unspent, fakeMode)} unspent`}
                                  </div>
                                ) : (
                                  <div className="text-[11px] text-muted-foreground">
                                    {item.done ? 'Paid' : 'Pending'}
                                  </div>
                                )}
                              </div>
                            </div>

                            {hasStaleCardBill && canUpdate && !readOnly && !isConfirming && (
                              <div className="pl-11">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="w-full min-h-[36px] text-xs border-amber-500/40 bg-amber-500/5 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
                                  onClick={() =>
                                    handleSyncSingleCardBill(idx, linkedCard, item.billingMode)
                                  }
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  Sync latest {liveCardBilling.modeShortLabel}:{' '}
                                  {formatPeso(liveCardBilling.resolvedAmount, fakeMode)}
                                </Button>
                              </div>
                            )}

                            {canUpdate && !readOnly && !isConfirming && (meta.canCarryOver || canOffsetRow || canReorderExpenses) && (
                              <div className="pl-11 flex flex-wrap items-center gap-2">
                                {canReorderExpenses && (
                                  <div className="inline-flex items-center rounded-md border border-border bg-secondary/25 shrink-0">
                                    <button
                                      type="button"
                                      disabled={isFirstVisible}
                                      onClick={() => handleStepVisibleExpense(visiblePos, -1)}
                                      aria-label={`Move ${item.name} up`}
                                      className="inline-flex h-9 w-9 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors"
                                    >
                                      <ArrowUp className="h-3.5 w-3.5" />
                                    </button>
                                    <span className="h-4 w-px bg-border" aria-hidden="true" />
                                    <button
                                      type="button"
                                      disabled={isLastVisible}
                                      onClick={() => handleStepVisibleExpense(visiblePos, 1)}
                                      aria-label={`Move ${item.name} down`}
                                      className="inline-flex h-9 w-9 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors"
                                    >
                                      <ArrowDown className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                )}
                                {canOffsetRow && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className={cn(
                                      'min-h-[36px] text-xs',
                                      meta.canCarryOver ? 'shrink-0' : 'flex-1',
                                      offsetMeta.hasOffset
                                        ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 hover:bg-sky-500/15 dark:text-sky-300'
                                        : 'text-muted-foreground hover:text-foreground'
                                    )}
                                    onClick={() => openOffsetModal(item, idx)}
                                  >
                                    <Wallet className="h-3.5 w-3.5" />
                                    {offsetMeta.hasOffset ? 'Edit Offset' : 'Offset'}
                                  </Button>
                                )}
                                {meta.canCarryOver && (
                                  rolledInfo ? (
                                    <>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        className="flex-1 min-h-[36px] text-xs border-sky-500/35 text-sky-700 dark:text-sky-300"
                                        onClick={() => jumpToCutoff(rolledInfo.monthKey, rolledInfo.periodKey)}
                                      >
                                        <span>View {formatPeso(rolledInfo.amount, fakeMode)} in {rolledInfo.targetLabel}</span>
                                        <ArrowRight className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        className="min-h-[36px] text-xs"
                                        onClick={() => openCarryOverModal(item, idx)}
                                      >
                                        Adjust
                                      </Button>
                                    </>
                                  ) : (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className={cn(
                                        'flex-1 min-h-[36px] text-xs',
                                        meta.isDiscretionary
                                          ? 'border-sky-500/35 bg-sky-500/5 text-sky-700 hover:bg-sky-500/15 dark:text-sky-300'
                                          : 'border-amber-500/40 bg-amber-500/5 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300'
                                      )}
                                      onClick={() => openCarryOverModal(item, idx)}
                                    >
                                      <ArrowRightLeft className="h-3.5 w-3.5" />
                                      {meta.isDiscretionary
                                        ? `Pass / Move ${formatPeso(meta.unspent, fakeMode)}`
                                        : `Carry Over ${formatPeso(meta.remaining, fakeMode)}`}
                                    </Button>
                                  )
                                )}
                              </div>
                            )}

                            {canUpdate && !readOnly && isConfirming && (
                              <div className="flex items-center gap-2 pl-11">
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
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        ))}

        {/* ─── FULL MONTH OVERVIEW TAB ───────────────────────────────────── */}
        <TabsContent value="overview" className="space-y-4">
          {/* Month-over-Month Comparison Strip */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <CardTitle className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>Month-over-Month Performance</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      · {activeIncomeMeta.label}
                    </span>
                  </CardTitle>
                  <CardDescription>
                    {monthlyHealth.hasPrevData
                      ? `${MONTH_NAMES[monthIdx]} ${year} compared against ${monthlyHealth.prevMonthLabel} using ${activeIncomeMeta.label}`
                      : `No saved data for ${monthlyHealth.prevMonthLabel} to compare yet`}
                  </CardDescription>
                </div>
                {renderIncomeModeSwitcher('Switch Full Month performance view')}
              </div>
            </CardHeader>
            <CardContent className="p-0 border-t border-border mt-2">
              <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border">
                {[
                  {
                    label: `Monthly Income (${activeIncomeMeta.shortLabel})`,
                    value: formatPeso(monthlyHealth.curStats.income, fakeMode),
                    delta: formatMomDelta(monthlyHealth.mom.income, false),
                  },
                  {
                    label: 'Total Expenses',
                    value: formatPeso(monthlyHealth.curStats.expenses, fakeMode),
                    delta: formatMomDelta(monthlyHealth.mom.expenses, true),
                  },
                  {
                    label: 'Monthly Debt Spend',
                    value: formatPeso(monthlyHealth.monthlyDebtTotal, fakeMode),
                    delta: formatMomDelta(monthlyHealth.mom.debt, true),
                  },
                  {
                    label: `Net Savings (${activeIncomeMeta.shortLabel})`,
                    value: formatPeso(monthlyHealth.curStats.savings, fakeMode),
                    delta: formatMomDelta(monthlyHealth.mom.savings, false),
                  },
                ].map((m, idx) => (
                  <div
                    key={m.label}
                    className={cn(
                      'p-3.5 sm:p-4',
                      idx % 2 === 1 && 'border-l border-border lg:border-l-0'
                    )}
                  >
                    <div className="text-[11px] font-medium text-muted-foreground">{m.label}</div>
                    <div className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-foreground">
                      {m.value}
                    </div>
                    <div className="mt-1 text-[11px] font-mono tabular-nums">
                      {m.delta ? (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 font-medium',
                            m.delta.isPositiveOutcome
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          )}
                        >
                          {m.delta.isUp ? (
                            <TrendingUp className="h-3 w-3" />
                          ) : (
                            <TrendingDown className="h-3 w-3" />
                          )}
                          {m.delta.text} vs {monthlyHealth.prevMonthLabel}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Baseline month</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Overtime Dependency & Debt Rollover Health */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            <Card className="flex flex-col">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                  Base Salary Coverage &amp; OT Dependency
                </CardTitle>
                <CardDescription>
                  Measures whether base pay alone covers monthly expenses without overtime
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-muted-foreground">Base Salary Coverage</span>
                    <span
                      className={cn(
                        'font-mono font-semibold tabular-nums',
                        monthlyHealth.baseCoveragePct >= 100
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      )}
                    >
                      {monthlyHealth.baseCoveragePct.toFixed(0)}% of bills
                    </span>
                  </div>
                  <Progress value={Math.min(100, monthlyHealth.baseCoveragePct)} className="h-2" />
                  <div
                    className={cn(
                      'grid gap-3 pt-1 text-xs',
                      monthlyHealth.extraIncomeTotal > 0 ? 'grid-cols-3' : 'grid-cols-2'
                    )}
                  >
                    <div>
                      <div className="text-muted-foreground">Base Salary (5th + 20th)</div>
                      <div className="font-mono font-semibold tabular-nums text-foreground mt-0.5">
                        {formatPeso(monthlyHealth.baseSalaryTotal, fakeMode)}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Net Overtime Earned</div>
                      <div className="font-mono font-semibold tabular-nums text-foreground mt-0.5">
                        {formatPeso(monthlyHealth.otNetTotal, fakeMode)}
                      </div>
                    </div>
                    {monthlyHealth.extraIncomeTotal > 0 && (
                      <div>
                        <div className="text-muted-foreground">Additional Income</div>
                        <div className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                          +{formatPeso(monthlyHealth.extraIncomeTotal, fakeMode)}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div
                  className={cn(
                    'rounded-lg border px-3 py-2 text-xs',
                    monthlyHealth.otNeededForBills > 0
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                      : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                  )}
                >
                  {monthlyHealth.otNeededForBills > 0 ? (
                    <>
                      Planned expenses exceed base pay by{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {formatPeso(monthlyHealth.otNeededForBills, fakeMode)}
                      </span>{' '}
                      — relying on {monthlyHealth.extraIncomeTotal > 0 ? 'overtime & extra income' : 'overtime'} to bridge monthly bills.
                    </>
                  ) : (
                    <>
                      Base salary covers 100% of planned expenses
                      {monthlyHealth.otNetTotal > 0
                        ? ` — OT contributes ${monthlyHealth.otShareOfSavingsPct.toFixed(0)}% of your net savings.`
                        : '.'}
                    </>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="flex flex-col">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  Monthly Debt &amp; Rollover Summary
                </CardTitle>
                <CardDescription>
                  Combined 5th &amp; 20th debt load, absorbed interest, and balances rolled forward
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-sm flex-1 flex flex-col justify-between">
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between py-1 border-b border-border/60">
                    <span className="text-muted-foreground">
                      Full-Month Debt-to-Income ({activeIncomeMeta.shortLabel})
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      {!monthlyHealth.hasIncome && monthlyHealth.monthlyDebtTotal > 0
                        ? '—'
                        : `${monthlyHealth.monthlyDtiPct.toFixed(1)}%`}{' '}
                      <span className={cn('ml-1', dtiToneClass(monthlyHealth.monthlyDtiStatus))}>
                        ({monthlyHealth.monthlyDtiStatus})
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-border/60">
                    <span className="text-muted-foreground">Carryover Interest Absorbed</span>
                    <span className="font-mono font-semibold tabular-nums text-foreground">
                      {formatPeso(monthlyHealth.monthlyInterestIn, fakeMode)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-border/60">
                    <span className="text-muted-foreground">Rolled Out to Future Cutoffs</span>
                    <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                      {formatPeso(monthlyHealth.monthlyRolledOut, fakeMode)}
                      {monthlyHealth.monthlyRolledOutCount > 0 && (
                        <span className="text-muted-foreground font-normal ml-1">
                          ({monthlyHealth.monthlyRolledOutCount}{' '}
                          {monthlyHealth.monthlyRolledOutCount === 1 ? 'item' : 'items'})
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-border/60">
                    <span className="text-muted-foreground">Bills Offset by Accounts</span>
                    <span className="font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                      {formatPeso(monthlyHealth.monthlyOffsetTotal, fakeMode)}
                      {monthlyHealth.monthlyOffsetCount > 0 && (
                        <span className="text-muted-foreground font-normal ml-1">
                          ({monthlyHealth.monthlyOffsetCount}{' '}
                          {monthlyHealth.monthlyOffsetCount === 1 ? 'bill' : 'bills'})
                        </span>
                      )}
                    </span>
                  </div>
                  {monthlyHealth.christmasTotal > 0 && (
                    <div className="flex items-center justify-between py-1 border-b border-border/60">
                      <span className="text-muted-foreground">
                        Christmas Spend ({christmasEnabled ? 'Seasonal On' : 'Hidden · Accounted'})
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-foreground">
                        {formatPeso(monthlyHealth.christmasTotal, fakeMode)}
                        <span className="text-muted-foreground font-normal ml-1">
                          ({monthlyHealth.christmasCount} {monthlyHealth.christmasCount === 1 ? 'item' : 'items'})
                        </span>
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between py-1">
                    <span className="text-muted-foreground">
                      Remaining Monthly Salary ({activeIncomeMeta.shortLabel})
                    </span>
                    <span
                      className={cn(
                        'font-mono font-semibold tabular-nums',
                        monthlyHealth.monthlyRemainingSalary >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      )}
                    >
                      {monthlyHealth.monthlyRemainingSalary > 0 ? '+' : ''}
                      {formatPeso(monthlyHealth.monthlyRemainingSalary, fakeMode)}
                    </span>
                  </div>
                </div>

                <div className="text-[11px] text-muted-foreground pt-1">
                  Target guideline: keep Debt-to-Income under 25% for comfortable cash-flow headroom.
                </div>
              </CardContent>
            </Card>
          </div>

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
                    <CardDescription>
                      {MONTH_NAMES[monthIdx]} {year} · {activeIncomeMeta.label}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Income ({activeIncomeMeta.shortLabel})
                      </span>
                      <span className="font-mono font-semibold tabular-nums">{formatPeso(s.totalIncome, fakeMode)}</span>
                    </div>
                    {incomeViewMode === 'mixed' && s.includedExtraIncome > 0 && (
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Includes Additional Income</span>
                        <span className="font-mono font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                          +{formatPeso(s.includedExtraIncome, fakeMode)}
                        </span>
                      </div>
                    )}
                    {incomeViewMode !== 'mixed' && (s.excludedOtNet > 0 || s.excludedExtraIncome > 0) && (
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Excluded in {activeIncomeMeta.shortLabel}</span>
                        <span className="font-mono tabular-nums">
                          {[
                            s.excludedOtNet > 0 ? `OT ${formatPeso(s.excludedOtNet, fakeMode)}` : null,
                            s.excludedExtraIncome > 0 ? `Extra ${formatPeso(s.excludedExtraIncome, fakeMode)}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Total Expenses</span>
                      <span className="font-mono font-semibold tabular-nums">{formatPeso(s.totalExpenses, fakeMode)}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-border">
                      <span className="font-medium text-foreground">
                        {s.netSavings >= 0 ? 'Net Surplus' : 'Net Shortfall'}
                      </span>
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

        {/* ─── SEASONAL CHRISTMAS EXPENSES TAB ────────────────────────────── */}
        {christmasEnabled && (
          <TabsContent value="christmas" className="space-y-4">
            <ChristmasBudgetPanel
              monthKey={monthKey}
              year={year}
              monthIdx={monthIdx}
              monthData={monthData}
              budgetData={budgetData}
              setBudgetData={setBudgetData}
              accounts={accounts}
              setAccounts={setAccounts}
              debts={debts}
              setDebts={setDebts}
              fakeMode={fakeMode}
              readOnly={readOnly}
              canWrite={canWrite}
              canUpdate={canUpdate}
              onOpenAnalytics={setTab ? () => setTab('christmas-analytics') : undefined}
            />
          </TabsContent>
        )}
      </Tabs>

      {/* ─── ADD / EDIT EXPENSE DIALOG ───────────────────────────────────── */}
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
                <Label htmlFor="exp-budget">Budgeted / Bill Due (₱)</Label>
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
                <Label htmlFor="exp-actual">Actual Paid (₱)</Label>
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

            {/* Live Partial Payment Hint inside Edit Modal */}
            {editRemainingNum > 0 && (
              <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-amber-900 dark:text-amber-200">
                    Unpaid remaining balance
                  </span>
                  <span className="font-mono font-bold tabular-nums text-amber-700 dark:text-amber-300">
                    {formatPeso(editRemainingNum, fakeMode)}
                  </span>
                </div>
                {canUpdate && !readOnly && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    className="w-full border-amber-500/40 bg-background/80 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
                    onClick={() => saveExpenseItem(true)}
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    Save &amp; Carry Over to Future Cutoff
                  </Button>
                )}
              </div>
            )}

            {/* Optional Link to Debt / Credit Card */}
            {debts.length > 0 && (
              <div className="space-y-2 rounded-lg border border-border bg-secondary/25 p-3">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="exp-debt-link" className="text-xs font-medium flex items-center gap-1.5">
                    <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                    Link to Debt / Credit Card (Optional)
                  </Label>
                  {editSuggestedDebt && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpenseForm((f) => ({ ...f, linkedDebtId: editSuggestedDebt.id }))
                      }
                      className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                    >
                      Match “{editSuggestedDebt.name}”
                    </button>
                  )}
                </div>
                <NativeSelect
                  id="exp-debt-link"
                  value={expenseForm.linkedDebtId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const card = nextId ? debtsById[nextId] : null;
                    const cardPlan = card ? getCardBudgetPlan(card) : null;
                    setExpenseForm((f) => ({
                      ...f,
                      linkedDebtId: nextId,
                      billingMode: cardPlan ? cardPlan.billingMode : 'manual',
                      syncToDebt: false,
                    }));
                  }}
                >
                  <option value="">Not linked to a card</option>
                  {debts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} · Bal {formatPeso(d.balance, fakeMode)} · {Number(d.apr) || 0}%/mo
                    </option>
                  ))}
                </NativeSelect>

                {editLinkedCard && editLinkedCardBilling && (
                  <div className="space-y-2 pt-1">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      Pull Billing From {editLinkedCard.name} (or enter manually above)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {[
                        { key: 'statement', label: 'Statement', amt: editLinkedCardBilling.statement },
                        { key: 'minimum', label: 'Minimum', amt: editLinkedCardBilling.minimum },
                        { key: 'installments', label: 'Installments', amt: editLinkedCardBilling.installments },
                        { key: 'manual', label: 'Manual', amt: null },
                      ].map((opt) => {
                        const active = expenseForm.billingMode === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => {
                              setExpenseForm((f) => {
                                if (opt.key === 'manual') {
                                  return { ...f, billingMode: 'manual' };
                                }
                                const nextStr = String(opt.amt);
                                const prevMatches = f.amount === '' || f.amount === f.budget;
                                return {
                                  ...f,
                                  billingMode: opt.key,
                                  budget: nextStr,
                                  amount: prevMatches ? nextStr : f.amount,
                                };
                              });
                            }}
                            className={cn(
                              'rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer',
                              active
                                ? 'border-primary bg-primary/10 text-foreground'
                                : 'border-border bg-background text-muted-foreground hover:text-foreground'
                            )}
                          >
                            <div className="text-[11px] font-semibold truncate">{opt.label}</div>
                            <div className="font-mono text-[10px] tabular-nums truncate">
                              {opt.amt !== null ? formatPeso(opt.amt, fakeMode) : 'Custom ₱'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {editLinkedCard && editActualNum > 0 && (
                  <label className="flex items-center justify-between gap-3 pt-1 text-xs cursor-pointer select-none">
                    <div className="min-w-0">
                      <div className="font-medium text-foreground">
                        {editSyncDelta === 0
                          ? `Already synced ${formatPeso(editPrevSynced, fakeMode)} to ${editLinkedCard.name}`
                          : editSyncDelta > 0
                            ? `Deduct ${formatPeso(editSyncDelta, fakeMode)} from ${editLinkedCard.name}`
                            : `Adjust ${editLinkedCard.name} balance by +${formatPeso(Math.abs(editSyncDelta), fakeMode)}`}
                      </div>
                      {editSyncDelta !== 0 && (
                        <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                          Card balance: {formatPeso(editLinkedCard.balance, fakeMode)} →{' '}
                          {formatPeso(Math.max(0, (Number(editLinkedCard.balance) || 0) - editSyncDelta), fakeMode)}
                        </div>
                      )}
                    </div>
                    <Switch
                      checked={expenseForm.syncToDebt}
                      disabled={editSyncDelta === 0}
                      onCheckedChange={(checked) =>
                        setExpenseForm((f) => ({ ...f, syncToDebt: checked }))
                      }
                    />
                  </label>
                )}
              </div>
            )}

            {/* Optional Offset with Account inside Add/Edit Expense */}
            {accounts.length > 0 && (
              <div className="space-y-2.5 rounded-lg border border-border bg-secondary/25 p-3">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="exp-offset-acc" className="text-xs font-medium flex items-center gap-1.5">
                    <Wallet className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                    Offset with Account (Optional)
                  </Label>
                  {expenseForm.offsetAccountId && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpenseForm((f) => ({
                          ...f,
                          offsetAccountId: '',
                          offsetAmount: '',
                          offsetNote: '',
                          syncOffsetToAccount: false,
                        }))
                      }
                      className="text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <NativeSelect
                  id="exp-offset-acc"
                  value={expenseForm.offsetAccountId}
                  onChange={(e) => {
                    const nextAccId = e.target.value;
                    setExpenseForm((f) => ({
                      ...f,
                      offsetAccountId: nextAccId,
                      offsetAmount:
                        nextAccId && !f.offsetAmount && editActualNum > 0
                          ? String(editActualNum)
                          : nextAccId
                            ? f.offsetAmount
                            : '',
                      syncOffsetToAccount: nextAccId ? f.syncOffsetToAccount : false,
                    }));
                  }}
                >
                  <option value="">Pay from Salary (No account offset)</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} · Bal {formatPeso(a.balance, fakeMode)}
                    </option>
                  ))}
                </NativeSelect>

                {editOffsetAcc && (
                  <div className="space-y-2.5 pt-0.5">
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="flex-1 min-w-[140px] space-y-1">
                        <Label htmlFor="exp-offset-amt" className="text-[11px] text-muted-foreground">
                          Offset Amount (₱)
                        </Label>
                        <Input
                          id="exp-offset-amt"
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min="0"
                          max={editActualNum || undefined}
                          value={expenseForm.offsetAmount}
                          onChange={(e) =>
                            setExpenseForm((f) => ({ ...f, offsetAmount: e.target.value }))
                          }
                          placeholder={String(editActualNum)}
                          className="font-mono tabular-nums"
                        />
                      </div>
                      {editActualNum > 0 && (
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() =>
                              setExpenseForm((f) => ({ ...f, offsetAmount: String(editActualNum) }))
                            }
                          >
                            Full
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() =>
                              setExpenseForm((f) => ({
                                ...f,
                                offsetAmount: String(Math.round(editActualNum / 2)),
                              }))
                            }
                          >
                            50%
                          </Button>
                        </div>
                      )}
                    </div>

                    {editActualNum > 0 && (
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-muted-foreground">
                        <span>
                          Account: <strong className="text-sky-600 dark:text-sky-400">{formatPeso(editOffsetClamped, fakeMode)}</strong>
                        </span>
                        <span>
                          Salary: <strong className="text-foreground">{formatPeso(editSalaryPortion, fakeMode)}</strong>
                        </span>
                      </div>
                    )}

                    <label className="flex items-center justify-between gap-3 pt-1 text-xs cursor-pointer select-none">
                      <div className="min-w-0">
                        <div className="font-medium text-foreground">
                          Deduct from {editOffsetAcc.name} &amp; log transaction
                        </div>
                        {editOffsetPreviewBal && (
                          <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                            {expenseForm.syncOffsetToAccount
                              ? `Balance: ${formatPeso(editOffsetPreviewBal.curBal, fakeMode)} → ${formatPeso(editOffsetPreviewBal.nextBal, fakeMode)}`
                              : editPrevOffsetMeta?.isSynced
                                ? `Turning off refunds ${formatPeso(editPrevOffsetMeta.syncedAccountAmount, fakeMode)}`
                                : 'Budget tracking only (no balance change)'}
                          </div>
                        )}
                      </div>
                      <Switch
                        checked={expenseForm.syncOffsetToAccount}
                        onCheckedChange={(checked) =>
                          setExpenseForm((f) => ({ ...f, syncOffsetToAccount: checked }))
                        }
                      />
                    </label>
                  </div>
                )}
              </div>
            )}

            <label className="flex items-center justify-between rounded-lg border border-border bg-secondary/35 px-3.5 py-2.5 text-sm cursor-pointer select-none">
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
                  className="w-full sm:w-auto sm:mr-auto"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              )}
              <Button variant="outline" onClick={() => setExpenseDialogOpen(false)} className="w-full sm:w-auto">
                Cancel
              </Button>
              <Button type="submit" className="w-full sm:w-auto">
                {editingIdx !== null ? 'Save Changes' : 'Add Expense'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── FLEXIBLE CARRY OVER / PASS BUDGET DIALOG ────────────────────── */}
      <Dialog open={carryOverOpen} onOpenChange={setCarryOverOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowRightLeft
                className={cn(
                  'h-4 w-4',
                  carryOverSourceMeta?.isDiscretionary ? 'text-sky-500' : 'text-amber-500'
                )}
              />
              {carryOverSourceMeta?.isDiscretionary
                ? `Pass Budget to ${carryOverTarget.label}`
                : `Carry Over to ${carryOverTarget.label}`}
            </DialogTitle>
            <DialogDescription>
              {carryOverSourceMeta?.isDiscretionary ? (
                <>
                  Pass or move the unspent budget of{' '}
                  <span className="font-semibold text-foreground">{carryOverSourceItem?.name}</span> from{' '}
                  {currentCutoffLabel} to another month or salary cutoff.
                </>
              ) : (
                <>
                  Move the unpaid balance of{' '}
                  <span className="font-semibold text-foreground">{carryOverSourceItem?.name}</span> from{' '}
                  {currentCutoffLabel} to any future month and salary cutoff.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {carryOverSourceItem && (
            <form onSubmit={handleConfirmCarryOver} className="space-y-4">
              {/* Source Cutoff Context Strip */}
              <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-secondary/35 p-3 text-center">
                <div>
                  <div className="text-[11px] text-muted-foreground">
                    {carryOverSourceMeta?.isDiscretionary ? 'Budgeted' : 'Budget Due'}
                  </div>
                  <div className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-foreground">
                    {formatPeso(carryOverSourceItem.budget, fakeMode)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">
                    {carryOverSourceMeta?.isDiscretionary ? `Spent (${periodKey})` : `Paid (${periodKey})`}
                  </div>
                  <div className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatPeso(carryOverSourceItem.amount, fakeMode)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">
                    {carryOverSourceMeta?.isDiscretionary ? 'Unspent Budget' : 'Unpaid Left'}
                  </div>
                  <div
                    className={cn(
                      'font-mono text-xs sm:text-sm font-semibold tabular-nums',
                      carryOverSourceMeta?.isDiscretionary
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-amber-600 dark:text-amber-400'
                    )}
                  >
                    {formatPeso(
                      Math.max(0, (Number(carryOverSourceItem.budget) || 0) - (Number(carryOverSourceItem.amount) || 0)),
                      fakeMode
                    )}
                  </div>
                </div>
              </div>

              {/* Current Cutoff Action (only when Actual === 0) */}
              {carrySrcActual === 0 && (
                <div className="space-y-2 rounded-lg border border-border bg-secondary/20 p-3 text-xs">
                  <div className="font-semibold text-foreground">
                    Action in {currentCutoffLabel} (₱0 spent)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCarryOverForm((f) => ({ ...f, sourceAction: 'move' }))}
                      className={cn(
                        'rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer',
                        carryOverForm.sourceAction === 'move'
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-background text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <div className="font-semibold">Move out of this cutoff</div>
                      <div className="text-[11px] text-muted-foreground">
                        Removes row from {currentCutoffLabel}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCarryOverForm((f) => ({ ...f, sourceAction: 'keep' }))}
                      className={cn(
                        'rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer',
                        carryOverForm.sourceAction === 'keep'
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-background text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <div className="font-semibold">Keep record here</div>
                      <div className="text-[11px] text-muted-foreground">
                        Shows link → {carryOverTarget.shortLabel}
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Destination Month & Cutoff Selector */}
              <div className="space-y-2.5 rounded-lg border border-border bg-secondary/20 p-3">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <Label className="text-xs font-semibold text-foreground">Destination Payday</Label>
                  <span
                    className={cn(
                      'text-[11px] font-mono tabular-nums',
                      cutoffsAhead > 0
                        ? 'text-muted-foreground'
                        : 'text-rose-600 dark:text-rose-400 font-medium'
                    )}
                  >
                    {describeCutoffDistance(cutoffsAhead)}
                  </span>
                </div>

                {/* Quick Presets + Custom Toggle */}
                <div className="grid grid-cols-3 gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant={carryOverForm.destPreset === 'next-cutoff' ? 'default' : 'outline'}
                    onClick={() => selectCarryPreset('next-cutoff')}
                    className="whitespace-nowrap truncate"
                  >
                    Next ({nextCutoff.shortLabel})
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant={carryOverForm.destPreset === 'next-month' ? 'default' : 'outline'}
                    onClick={() => selectCarryPreset('next-month')}
                    className="whitespace-nowrap truncate"
                  >
                    Next Mo ({nextMonthSameCutoff.shortLabel})
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant={carryOverForm.destPreset === 'custom' ? 'default' : 'outline'}
                    onClick={() => selectCarryPreset('custom')}
                    className="whitespace-nowrap"
                  >
                    Custom Date
                  </Button>
                </div>

                {/* Custom Month, Year & Cutoff Controls */}
                {carryOverForm.destPreset === 'custom' && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div className="space-y-1">
                      <Label htmlFor="co-target-month" className="text-[11px] text-muted-foreground">
                        Month
                      </Label>
                      <NativeSelect
                        id="co-target-month"
                        value={carryOverForm.targetMonthIdx}
                        onChange={(e) =>
                          setCarryOverForm((f) => ({
                            ...f,
                            targetMonthIdx: Number(e.target.value),
                          }))
                        }
                        className="h-9 md:h-8 text-xs"
                      >
                        {MONTH_NAMES.map((m, i) => (
                          <option key={m} value={i}>
                            {m.slice(0, 3)}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="co-target-year" className="text-[11px] text-muted-foreground">
                        Year
                      </Label>
                      <NativeSelect
                        id="co-target-year"
                        value={carryOverForm.targetYear}
                        onChange={(e) =>
                          setCarryOverForm((f) => ({
                            ...f,
                            targetYear: Number(e.target.value),
                          }))
                        }
                        className="h-9 md:h-8 text-xs font-mono"
                      >
                        {[year, year + 1, year + 2].map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="co-target-period" className="text-[11px] text-muted-foreground">
                        Cutoff
                      </Label>
                      <NativeSelect
                        id="co-target-period"
                        value={carryOverForm.targetPeriodKey}
                        onChange={(e) =>
                          setCarryOverForm((f) => ({
                            ...f,
                            targetPeriodKey: e.target.value === '20th' ? '20th' : '5th',
                          }))
                        }
                        className="h-9 md:h-8 text-xs"
                      >
                        <option value="5th">5th Payday</option>
                        <option value="20th">20th Payday</option>
                      </NativeSelect>
                    </div>
                  </div>
                )}

                {cutoffsAhead <= 0 && (
                  <div className="text-[11px] text-rose-600 dark:text-rose-400">
                    Destination must be after {currentCutoffLabel}, {year}.
                  </div>
                )}
              </div>

              {/* Remaining / Amount to Pass */}
              <div className="space-y-1.5">
                <Label htmlFor="co-remaining">
                  {carryOverSourceMeta?.isDiscretionary
                    ? 'Budget Amount to Pass / Move (₱)'
                    : 'Unpaid Remaining to Carry Over (₱)'}
                </Label>
                <Input
                  id="co-remaining"
                  type="number"
                  step="any"
                  min="0"
                  value={carryOverForm.remaining}
                  onChange={(e) => setCarryOverForm((f) => ({ ...f, remaining: e.target.value }))}
                  required
                />
              </div>

              {/* Optional Linked Card (for Debt / Fixed obligations) */}
              {debts.length > 0 && !carryOverSourceMeta?.isDiscretionary && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="co-debt-link" className="text-xs font-medium">
                      Linked Card in Debts (Optional — pulls monthly APR)
                    </Label>
                    {carrySuggestedDebt && (
                      <button
                        type="button"
                        onClick={() =>
                          setCarryOverForm((f) => ({
                            ...f,
                            linkedDebtId: carrySuggestedDebt.id,
                            interestMode: 'percent',
                            interestRate: String(Number(carrySuggestedDebt.apr) || 0),
                          }))
                        }
                        className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        Match “{carrySuggestedDebt.name}” ({Number(carrySuggestedDebt.apr) || 0}%)
                      </button>
                    )}
                  </div>
                  <NativeSelect
                    id="co-debt-link"
                    value={carryOverForm.linkedDebtId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const card = nextId ? debtsById[nextId] : null;
                      setCarryOverForm((f) => ({
                        ...f,
                        linkedDebtId: nextId,
                        syncToDebt: false,
                        interestRate:
                          card && Number(card.apr) > 0 && f.interestMode === 'percent'
                            ? String(card.apr)
                            : f.interestRate,
                      }));
                    }}
                  >
                    <option value="">No linked card</option>
                    {debts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} · Bal {formatPeso(d.balance, fakeMode)} · {Number(d.apr) || 0}%/mo
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}

              {/* Optional Interest / Finance Charge (for Debt / Fixed obligations) */}
              {!carryOverSourceMeta?.isDiscretionary && (
              <div className="space-y-2 rounded-lg border border-border bg-secondary/20 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs font-semibold text-foreground">
                    Estimated Interest / Finance Charge (Optional)
                  </Label>
                  <div className="inline-flex rounded-md border border-border bg-background p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setCarryOverForm((f) => ({ ...f, interestMode: 'percent' }))}
                      className={cn(
                        'rounded px-2 py-0.5 font-medium transition-colors cursor-pointer',
                        carryOverForm.interestMode === 'percent'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      Rate (%)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCarryOverForm((f) => ({ ...f, interestMode: 'flat' }))}
                      className={cn(
                        'rounded px-2 py-0.5 font-medium transition-colors cursor-pointer',
                        carryOverForm.interestMode === 'flat'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      Flat (₱)
                    </button>
                  </div>
                </div>

                {carryOverForm.interestMode === 'percent' ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: '0%', val: '0' },
                        { label: '1.5%', val: '1.5' },
                        { label: '3%', val: '3' },
                        ...(carryLinkedCard && Number(carryLinkedCard.apr) > 0
                          ? [{ label: `Card ${carryLinkedCard.apr}%`, val: String(carryLinkedCard.apr) }]
                          : []),
                        ...(multiCycleSuggestedRate > 0
                          ? [
                              {
                                label: `${billingCyclesAhead}-mo est. (${multiCycleSuggestedRate}%)`,
                                val: String(multiCycleSuggestedRate),
                              },
                            ]
                          : []),
                      ].map((preset) => (
                        <Button
                          key={preset.label}
                          type="button"
                          variant={carryOverForm.interestRate === preset.val ? 'secondary' : 'outline'}
                          size="xs"
                          onClick={() => setCarryOverForm((f) => ({ ...f, interestRate: preset.val }))}
                        >
                          {preset.label}
                        </Button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        id="co-interest-rate"
                        type="number"
                        step="0.1"
                        min="0"
                        value={carryOverForm.interestRate}
                        onChange={(e) => setCarryOverForm((f) => ({ ...f, interestRate: e.target.value }))}
                        placeholder="0"
                        className="flex-1"
                      />
                      <span className="text-xs font-mono font-medium tabular-nums text-muted-foreground shrink-0">
                        = +{formatPeso(carryOverCalc.interest, fakeMode)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <Input
                    id="co-interest-flat"
                    type="number"
                    step="any"
                    min="0"
                    value={carryOverForm.interestFlat}
                    onChange={(e) => setCarryOverForm((f) => ({ ...f, interestFlat: e.target.value }))}
                    placeholder="0"
                  />
                )}
              </div>
              )}

              {/* Optional New Charges / Additional Bill */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="co-new-charges">New Bill / Extra Charges (₱)</Label>
                  <Input
                    id="co-new-charges"
                    type="number"
                    step="any"
                    min="0"
                    value={carryOverForm.newCharges}
                    onChange={(e) => setCarryOverForm((f) => ({ ...f, newCharges: e.target.value }))}
                    placeholder="0"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="co-note">Note (Optional)</Label>
                  <Input
                    id="co-note"
                    value={carryOverForm.note}
                    onChange={(e) => setCarryOverForm((f) => ({ ...f, note: e.target.value }))}
                    placeholder="e.g. Installment, grocery swipe"
                  />
                </div>
              </div>

              {/* Existing Target Row Merge Option */}
              {carryOverCalc.existingTarget && carryOverCalc.existingTargetBudget > 0 && (
                <div className="rounded-lg border border-border bg-secondary/25 p-3 space-y-2 text-xs">
                  <div className="font-medium text-foreground">
                    {carryOverTarget.label} already has{' '}
                    <span className="font-semibold">{carryOverCalc.existingTarget.name}</span> with budget{' '}
                    <span className="font-mono tabular-nums">
                      {formatPeso(carryOverCalc.existingTargetBudget, fakeMode)}
                    </span>
                    :
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCarryOverForm((f) => ({ ...f, mergeMode: 'add' }))}
                      className={cn(
                        'rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer',
                        carryOverForm.mergeMode === 'add'
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-background text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <div className="font-semibold">Add to existing</div>
                      <div className="font-mono text-[11px] tabular-nums">
                        New total: {formatPeso(carryOverCalc.existingTargetBudget + carryOverCalc.carryTotal, fakeMode)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCarryOverForm((f) => ({ ...f, mergeMode: 'replace' }))}
                      className={cn(
                        'rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer',
                        carryOverForm.mergeMode === 'replace'
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-background text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <div className="font-semibold">Replace existing</div>
                      <div className="font-mono text-[11px] tabular-nums">
                        Set to: {formatPeso(carryOverCalc.carryTotal, fakeMode)}
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Live Breakdown Preview Card */}
              <div
                className={cn(
                  'rounded-lg border p-3.5 space-y-1.5 text-xs',
                  carryOverSourceMeta?.isDiscretionary
                    ? 'border-sky-500/30 bg-sky-500/5'
                    : 'border-amber-500/30 bg-amber-500/5'
                )}
              >
                <div
                  className={cn(
                    'text-[11px] font-semibold uppercase tracking-wide mb-1',
                    carryOverSourceMeta?.isDiscretionary
                      ? 'text-sky-700 dark:text-sky-300'
                      : 'text-amber-700 dark:text-amber-300'
                  )}
                >
                  Breakdown Preview → {carryOverTarget.label}
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>
                    {carryOverSourceMeta?.isDiscretionary ? 'Budget Passed / Moved' : 'Unpaid Remaining'}
                  </span>
                  <span className="font-mono tabular-nums text-foreground">
                    {formatPeso(carryOverCalc.remaining, fakeMode)}
                  </span>
                </div>
                {!carryOverSourceMeta?.isDiscretionary && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>
                      Estimated Interest
                      {carryOverForm.interestMode === 'percent' && carryOverCalc.interestRate > 0
                        ? ` (${carryOverCalc.interestRate}%)`
                        : ''}
                    </span>
                    <span className="font-mono tabular-nums text-foreground">
                      +{formatPeso(carryOverCalc.interest, fakeMode)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-muted-foreground">
                  <span>New Charges / Extra Bill</span>
                  <span className="font-mono tabular-nums text-foreground">
                    +{formatPeso(carryOverCalc.newCharges, fakeMode)}
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-2 mt-1 border-t border-border text-sm font-bold">
                  <span className="text-foreground">
                    {carryOverCalc.existingTarget &&
                    carryOverCalc.existingTargetBudget > 0 &&
                    carryOverForm.mergeMode === 'add'
                      ? `Updated ${carryOverTarget.label} Budget`
                      : `Target Budget (${carryOverTarget.label})`}
                  </span>
                  <span
                    className={cn(
                      'font-mono tabular-nums',
                      carryOverSourceMeta?.isDiscretionary
                        ? 'text-sky-700 dark:text-sky-300'
                        : 'text-amber-700 dark:text-amber-300'
                    )}
                  >
                    {formatPeso(carryOverCalc.finalNextBudget, fakeMode)}
                  </span>
                </div>
              </div>

              {/* Settlement, Target Deduction & Optional Debt Sync Toggles */}
              <div className="space-y-2">
                {carryOverSourceMeta?.isDiscretionary && (
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/30 px-3.5 py-2.5 text-xs cursor-pointer select-none">
                    <div>
                      <div className="font-medium text-foreground">
                        Pre-allocate in {carryOverTarget.label} Actual deductions
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {carryOverForm.includeInTargetActual
                          ? `Counts ${formatPeso(carryOverCalc.carryTotal, fakeMode)} toward ${carryOverTarget.label} expenses right away.`
                          : `Adds to ${carryOverTarget.label} Budget only (Actual stays ₱0 until spent).`}
                      </div>
                    </div>
                    <Switch
                      checked={carryOverForm.includeInTargetActual}
                      onCheckedChange={(checked) =>
                        setCarryOverForm((f) => ({ ...f, includeInTargetActual: checked }))
                      }
                    />
                  </label>
                )}

                {!(carryOverForm.sourceAction === 'move' && carrySrcActual === 0) && (
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/30 px-3.5 py-2.5 text-xs cursor-pointer select-none">
                    <div>
                      <div className="font-medium text-foreground">
                        Mark {currentCutoffLabel} ({formatPeso(carryOverSourceItem.amount, fakeMode)} paid) as settled
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Keeps this cutoff&apos;s cash flow at {formatPeso(carryOverSourceItem.amount, fakeMode)} and tracks the rest in {carryOverTarget.label}.
                      </div>
                    </div>
                    <Switch
                      checked={carryOverForm.markCurrentPaid}
                      onCheckedChange={(checked) =>
                        setCarryOverForm((f) => ({ ...f, markCurrentPaid: checked }))
                      }
                    />
                  </label>
                )}

                {carryLinkedCard && carrySrcActual > 0 && (
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/30 px-3.5 py-2.5 text-xs cursor-pointer select-none">
                    <div className="min-w-0">
                      <div className="font-medium text-foreground">
                        {carrySyncDelta === 0
                          ? `${formatPeso(carryPrevSynced, fakeMode)} already deducted from ${carryLinkedCard.name}`
                          : `Deduct ${formatPeso(carrySyncDelta, fakeMode)} paid from ${carryLinkedCard.name} in Debts`}
                      </div>
                      {carrySyncDelta > 0 && (
                        <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                          Card balance: {formatPeso(carryLinkedCard.balance, fakeMode)} →{' '}
                          {formatPeso(Math.max(0, (Number(carryLinkedCard.balance) || 0) - carrySyncDelta), fakeMode)}
                        </div>
                      )}
                    </div>
                    <Switch
                      checked={carryOverForm.syncToDebt}
                      disabled={carrySyncDelta <= 0}
                      onCheckedChange={(checked) =>
                        setCarryOverForm((f) => ({ ...f, syncToDebt: checked }))
                      }
                    />
                  </label>
                )}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setCarryOverOpen(false)} className="w-full sm:w-auto">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={cutoffsAhead <= 0}
                  className="w-full sm:w-auto"
                >
                  <ArrowRightLeft className="h-4 w-4" />
                  {carryOverForm.sourceAction === 'move' && carrySrcActual === 0
                    ? `Move to ${carryOverTarget.label}`
                    : carryOverSourceMeta?.isDiscretionary
                      ? `Pass to ${carryOverTarget.label}`
                      : `Carry Over to ${carryOverTarget.label}`}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* ─── OVERTIME RATES & TAX CONFIGURATION DIALOG ───────────────────── */}
      <Dialog open={otConfigOpen} onOpenChange={setOtConfigOpen}>
        <DialogContent className="p-0 pb-0 pt-2.5 sm:p-0 sm:max-w-[600px] max-h-[90dvh] sm:max-h-[86vh] flex flex-col overflow-hidden">
          {/* Fixed Modal Header */}
          <DialogHeader className="px-4 sm:px-6 pt-1 pb-3.5 sm:pt-5 sm:pb-4 mb-0 border-b border-border shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-primary shrink-0" />
              <span className="truncate">Overtime Rates &amp; Tax</span>
            </DialogTitle>
            <DialogDescription>
              Match hourly overtime rates and withholding tax to your actual payslip. Applies across all pay periods.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSaveOtConfig}
            className="flex flex-col flex-1 min-h-0 overflow-hidden"
          >
            {/* Independently Scrollable Form Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
              {/* 1. Compact Collapsible DOLE Base Salary Auto-Calculator */}
              <div className="rounded-lg border border-border bg-secondary/25 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setDoleCalcExpanded((v) => !v)}
                  aria-expanded={doleCalcExpanded}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-secondary/45 cursor-pointer min-h-[44px]"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-foreground">
                      DOLE Auto-Calculator
                    </div>
                    <div className="text-[11px] text-muted-foreground font-mono tabular-nums truncate">
                      Base ₱{otConfigPreview.baseSalaryNum.toLocaleString('en-PH')}/mo · Regular ₱
                      {otConfigPreview.hourlyRate.toLocaleString('en-PH', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                      /hr
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-primary shrink-0 whitespace-nowrap">
                    <span>{doleCalcExpanded ? 'Hide' : 'Adjust Base'}</span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 transition-transform duration-150',
                        doleCalcExpanded && 'rotate-180'
                      )}
                    />
                  </span>
                </button>

                {doleCalcExpanded && (
                  <div className="border-t border-border/70 px-3.5 py-3.5 space-y-3.5 bg-background/40">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                      <div className="space-y-1.5 min-w-0">
                        <Label htmlFor="ot-cfg-base" className="whitespace-nowrap">
                          Monthly Base Salary
                        </Label>
                        <div className="relative">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground"
                          >
                            ₱
                          </span>
                          <Input
                            id="ot-cfg-base"
                            type="number"
                            inputMode="decimal"
                            step="any"
                            min="0"
                            value={otConfigForm.monthlyBaseSalary}
                            onChange={(e) =>
                              setOtConfigForm((f) => ({ ...f, monthlyBaseSalary: e.target.value }))
                            }
                            className="pl-7 font-mono tabular-nums"
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5 min-w-0">
                        <Label htmlFor="ot-cfg-hours" className="whitespace-nowrap">
                          Work Hours / Month
                        </Label>
                        <NativeSelect
                          id="ot-cfg-hours"
                          value={otConfigForm.workHoursPerMonth}
                          onChange={(e) =>
                            setOtConfigForm((f) => ({ ...f, workHoursPerMonth: e.target.value }))
                          }
                          className="font-mono text-sm md:text-xs"
                        >
                          <option value="174">174 hrs · 21.75d (DOLE)</option>
                          <option value="176">176 hrs · 22 days</option>
                          <option value="160">160 hrs · 20 days</option>
                          <option value="208">208 hrs · 26 days</option>
                        </NativeSelect>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-0.5">
                      <span className="text-[11px] text-muted-foreground">
                        125% Weekday · 130% Rest Day · 169% Excess (&gt;8h)
                      </span>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={applyDoleRatesToForm}
                        className="w-full sm:w-auto whitespace-nowrap shrink-0"
                      >
                        Apply DOLE Rates
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Hourly Overtime Rates (Strict Single-Line Labels & Baseline Alignment) */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="text-xs font-semibold text-foreground">
                    Hourly Overtime Rates
                  </h4>
                  <span className="text-[11px] text-muted-foreground">
                    Override any rate directly
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="ot-cfg-wd" className="whitespace-nowrap">
                      Weekday OT
                    </Label>
                    <div className="relative">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground"
                      >
                        ₱
                      </span>
                      <Input
                        id="ot-cfg-wd"
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        value={otConfigForm.weekdayRate}
                        onChange={(e) =>
                          setOtConfigForm((f) => ({ ...f, weekdayRate: e.target.value }))
                        }
                        className="pl-7 pr-10 font-mono tabular-nums"
                        required
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-muted-foreground"
                      >
                        /hr
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="ot-cfg-we" className="whitespace-nowrap">
                      Weekend / Rest Day
                    </Label>
                    <div className="relative">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground"
                      >
                        ₱
                      </span>
                      <Input
                        id="ot-cfg-we"
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        value={otConfigForm.weekendRate}
                        onChange={(e) =>
                          setOtConfigForm((f) => ({ ...f, weekendRate: e.target.value }))
                        }
                        className="pl-7 pr-10 font-mono tabular-nums"
                        required
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-muted-foreground"
                      >
                        /hr
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="ot-cfg-we-ot" className="whitespace-nowrap">
                      Rest Day &gt;8h
                    </Label>
                    <div className="relative">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground"
                      >
                        ₱
                      </span>
                      <Input
                        id="ot-cfg-we-ot"
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        value={otConfigForm.weekendOtRate}
                        onChange={(e) =>
                          setOtConfigForm((f) => ({ ...f, weekendOtRate: e.target.value }))
                        }
                        className="pl-7 pr-10 font-mono tabular-nums"
                        required
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-muted-foreground"
                      >
                        /hr
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Withholding Tax Rate */}
              <div className="border-t border-border pt-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="ot-cfg-tax" className="text-xs font-semibold text-foreground">
                    Withholding Tax
                  </Label>
                  <div className="inline-flex items-center rounded-lg border border-border bg-secondary/40 p-0.5">
                    {['0', '20', '25', '30'].map((pct) => {
                      const isActive = String(Number(otConfigForm.taxRatePct)) === pct;
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setOtConfigForm((f) => ({ ...f, taxRatePct: pct }))}
                          className={cn(
                            'px-2.5 h-8 md:h-7 rounded-md text-xs font-mono font-medium transition-colors cursor-pointer whitespace-nowrap',
                            isActive
                              ? 'bg-background text-foreground shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {pct}%
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="relative">
                  <Input
                    id="ot-cfg-tax"
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min="0"
                    max="100"
                    value={otConfigForm.taxRatePct}
                    onChange={(e) =>
                      setOtConfigForm((f) => ({ ...f, taxRatePct: e.target.value }))
                    }
                    className="pr-9 font-mono tabular-nums"
                    required
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground"
                  >
                    %
                  </span>
                </div>
              </div>

              {/* 4. Structured Tabular Live Per-Hour Take-Home Preview */}
              <div className="border-t border-border pt-4 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="text-xs font-semibold text-foreground">
                    Per-Hour Take-Home Preview
                  </h4>
                  <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                    1 hr @ {otConfigPreview.taxPct}% tax
                  </span>
                </div>

                <div className="rounded-lg border border-border bg-secondary/20 overflow-hidden">
                  <div className="grid grid-cols-[minmax(0,1.35fr)_repeat(3,minmax(0,1fr))] gap-2 px-3 py-2 border-b border-border text-[11px] font-medium text-muted-foreground">
                    <span className="truncate">Rate Type</span>
                    <span className="text-right whitespace-nowrap">Gross</span>
                    <span className="text-right whitespace-nowrap">Tax</span>
                    <span className="text-right whitespace-nowrap">Net</span>
                  </div>
                  <div className="divide-y divide-border/60">
                    {otConfigPreview.rows.map((row) => (
                      <div
                        key={row.label}
                        className="grid grid-cols-[minmax(0,1.35fr)_repeat(3,minmax(0,1fr))] gap-2 px-3 py-2 text-xs items-center"
                      >
                        <span className="font-medium text-foreground truncate">
                          <span className="sm:hidden">{row.shortLabel}</span>
                          <span className="hidden sm:inline">{row.label}</span>
                        </span>
                        <span className="text-right font-mono tabular-nums text-foreground whitespace-nowrap">
                          ₱{row.gross.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span className="text-right font-mono tabular-nums text-rose-600/90 dark:text-rose-400/90 whitespace-nowrap">
                          -₱{row.tax.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span className="text-right font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          ₱{row.net.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Sticky Thumb-Zone Footer (iPhone Safe-Area + Balanced Web Alignment) */}
            <div className="shrink-0 border-t border-border bg-card px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4">
              {/* Mobile Layout: Primary full-width CTA on top, Reset + Cancel side-by-side */}
              <div className="flex flex-col gap-2 sm:hidden">
                <Button type="submit" className="w-full">
                  Save Rates
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={resetOtConfigFormToDefaults}
                    className="w-full text-muted-foreground"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Defaults
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setOtConfigOpen(false)}
                    className="w-full"
                  >
                    Cancel
                  </Button>
                </div>
              </div>

              {/* Desktop Layout: Left subtle Reset, Right Cancel + Primary Save */}
              <div className="hidden sm:flex items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetOtConfigFormToDefaults}
                  className="text-muted-foreground"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Defaults
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOtConfigOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit">
                    Save Rates
                  </Button>
                </div>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── OFFSET BILL WITH ACCOUNT DIALOG ─────────────────────────────── */}
      <Dialog open={offsetModalOpen} onOpenChange={setOffsetModalOpen}>
        <DialogContent className="p-0 pb-0 pt-2.5 sm:p-0 sm:max-w-[560px] max-h-[90dvh] sm:max-h-[86vh] flex flex-col overflow-hidden">
          <DialogHeader className="px-4 sm:px-6 pt-1 pb-3.5 sm:pt-5 sm:pb-4 mb-0 border-b border-border shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <span className="truncate">
                Offset Bill{offsetSourceItem ? ` — ${offsetSourceItem.name}` : ''}
              </span>
            </DialogTitle>
            <DialogDescription>
              Fund this bill fully or partially from a specific account and track what stays on your {periodKey} salary.
            </DialogDescription>
          </DialogHeader>

          {offsetSourceItem && (
            <form
              onSubmit={handleSaveOffsetModal}
              className="flex flex-col flex-1 min-h-0 overflow-hidden"
            >
              <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
                {/* Live 4-Metric Split Summary (2x2 Mobile / 4-Col Desktop) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border rounded-lg border border-border bg-secondary/25 text-center">
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-muted-foreground">Total Bill</div>
                    <div className="mt-0.5 font-mono text-xs sm:text-sm font-semibold tabular-nums text-foreground">
                      {formatPeso(offsetSplit.billCap, fakeMode)}
                    </div>
                  </div>
                  <div className="p-3 border-l border-border sm:border-l-0">
                    <div className="text-[11px] font-medium text-muted-foreground">From Salary</div>
                    <div
                      className={cn(
                        'mt-0.5 font-mono text-xs sm:text-sm font-semibold tabular-nums',
                        offsetSalaryLeft === 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-foreground'
                      )}
                    >
                      {formatPeso(offsetSalaryLeft, fakeMode)}
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-muted-foreground">From Account</div>
                    <div className="mt-0.5 font-mono text-xs sm:text-sm font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                      {formatPeso(offsetAmtClamped, fakeMode)}
                    </div>
                  </div>
                  <div className="p-3 border-l border-border sm:border-l-0">
                    <div className="text-[11px] font-medium text-muted-foreground">Still Left</div>
                    <div
                      className={cn(
                        'mt-0.5 font-mono text-xs sm:text-sm font-semibold tabular-nums',
                        offsetSplit.stillLeft === 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      )}
                    >
                      {offsetSplit.stillLeft === 0
                        ? '₱0 · Settled'
                        : formatPeso(offsetSplit.stillLeft, fakeMode)}
                    </div>
                  </div>
                </div>

                {/* Account Selector */}
                <div className="space-y-1.5">
                  <Label htmlFor="offset-modal-account">Offset Account</Label>
                  <NativeSelect
                    id="offset-modal-account"
                    value={offsetForm.accountId}
                    onChange={(e) =>
                      setOffsetForm((f) => ({ ...f, accountId: e.target.value }))
                    }
                    required
                  >
                    <option value="">Select an account...</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} · Bal {formatPeso(a.balance, fakeMode)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>

                {/* Offset Amount + Smart Presets (Remaining, Full Bill, Half) */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="offset-modal-amount">Offset Amount</Label>
                    <div className="inline-flex items-center rounded-lg border border-border bg-secondary/40 p-0.5">
                      {(offsetSplit.hasRemainingGap
                        ? [
                            { label: `Remaining`, val: offsetSplit.remainingGap },
                            { label: 'Full Bill', val: offsetSplit.billCap },
                            { label: 'Half', val: Math.round(offsetSplit.billCap / 2) },
                          ]
                        : [
                            { label: 'Full (100%)', val: offsetSplit.billCap },
                            { label: 'Half (50%)', val: Math.round(offsetSplit.billCap / 2) },
                          ]
                      ).map((preset) => {
                        const isActive = Math.abs(offsetAmtClamped - preset.val) < 0.01 && preset.val > 0;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => handleOffsetAmountChange(String(preset.val))}
                            className={cn(
                              'px-2.5 h-8 md:h-7 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                              isActive
                                ? 'bg-background text-foreground shadow-xs'
                                : 'text-muted-foreground hover:text-foreground'
                            )}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground"
                    >
                      ₱
                    </span>
                    <Input
                      id="offset-modal-amount"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      max={offsetSplit.billCap || undefined}
                      value={offsetForm.amount}
                      onChange={(e) => handleOffsetAmountChange(e.target.value)}
                      className="pl-7 font-mono tabular-nums"
                      required
                    />
                  </div>
                  <div className="text-[11px] text-muted-foreground leading-relaxed">
                    {offsetSalaryLeft === 0 && offsetSplit.billCap > 0 ? (
                      <>
                        Full account offset — <span className="font-mono tabular-nums text-foreground">₱0</span> deducted from your {periodKey} salary.
                      </>
                    ) : offsetSplit.stillLeft === 0 && offsetSplit.billCap > 0 ? (
                      <>
                        Covers remaining balance — bill Actual updates to{' '}
                        <span className="font-mono tabular-nums font-medium text-foreground">
                          {formatPeso(offsetSplit.nextActual, fakeMode)}
                        </span>{' '}
                        ({formatPeso(offsetSalaryLeft, fakeMode)} Salary + {formatPeso(offsetAmtClamped, fakeMode)} Account).
                      </>
                    ) : (
                      <>
                        Partial split — Actual updates to{' '}
                        <span className="font-mono tabular-nums font-medium text-foreground">
                          {formatPeso(offsetSplit.nextActual, fakeMode)}
                        </span>{' '}
                        ({formatPeso(offsetSalaryLeft, fakeMode)} Salary + {formatPeso(offsetAmtClamped, fakeMode)} Account), with{' '}
                        <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          {formatPeso(offsetSplit.stillLeft, fakeMode)} left
                        </span>
                        .
                      </>
                    )}
                  </div>
                </div>

                {/* Optional Note */}
                <div className="space-y-1.5">
                  <Label htmlFor="offset-modal-note">Note (Optional)</Label>
                  <Input
                    id="offset-modal-note"
                    value={offsetForm.note}
                    onChange={(e) => setOffsetForm((f) => ({ ...f, note: e.target.value }))}
                    placeholder="e.g. Paid remaining via savings transfer"
                  />
                </div>

                {/* Mark Bill as Paid Toggle (Auto-ON when Still Left === ₱0) */}
                <label className="flex items-start justify-between gap-3 rounded-lg border border-border bg-secondary/25 px-3.5 py-3 text-xs cursor-pointer select-none">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold text-foreground">
                      Mark {offsetSourceItem.name} as Paid
                    </div>
                    <div className="text-[11px] text-muted-foreground leading-relaxed">
                      {offsetSplit.isFullyCovered
                        ? 'Auto-enabled because Salary + Account now covers 100% of this bill.'
                        : `${formatPeso(offsetSplit.stillLeft, fakeMode)} still unpaid — leave unchecked until fully settled.`}
                    </div>
                  </div>
                  <Switch
                    checked={Boolean(offsetForm.markPaid)}
                    onCheckedChange={(checked) =>
                      setOffsetForm((f) => ({
                        ...f,
                        markPaid: checked,
                        markPaidTouched: true,
                      }))
                    }
                    className="mt-0.5 shrink-0"
                  />
                </label>

                {/* Optional Balance Deduction & Transactions Sync Toggle */}
                {offsetTargetAcc && (
                  <label className="flex items-start justify-between gap-3 rounded-lg border border-border bg-secondary/25 px-3.5 py-3 text-xs cursor-pointer select-none">
                    <div className="min-w-0 space-y-1">
                      <div className="font-semibold text-foreground">
                        Deduct from {offsetTargetAcc.name} &amp; log in Transactions
                      </div>
                      <div className="text-[11px] text-muted-foreground leading-relaxed">
                        {offsetForm.syncToAccount ? (
                          <>
                            <span className="font-mono tabular-nums text-foreground">
                              {formatPeso(offsetBalPreview.curBal, fakeMode)} →{' '}
                              {formatPeso(offsetBalPreview.nextBal, fakeMode)}
                            </span>
                            {offsetBalPreview.switchedFromName && (
                              <span className="block text-emerald-600 dark:text-emerald-400 mt-0.5">
                                Refunds {formatPeso(offsetBalPreview.switchedRefundAmt, fakeMode)} to {offsetBalPreview.switchedFromName}
                              </span>
                            )}
                            <span className="block mt-0.5">
                              Logs a traceable entry in Transactions without duplicating this budget bill.
                            </span>
                          </>
                        ) : offsetPrevMeta?.isSynced ? (
                          <span className="text-amber-700 dark:text-amber-300">
                            Turning this off will refund {formatPeso(offsetPrevMeta.syncedAccountAmount, fakeMode)} back to{' '}
                            {accountsById[offsetPrevMeta.syncedAccountId]?.name || offsetPrevMeta.accountName} and remove its transaction entry.
                          </span>
                        ) : (
                          'Budget tracking only — updates Salary Monitor without modifying your account balance.'
                        )}
                      </div>
                    </div>
                    <Switch
                      checked={offsetForm.syncToAccount}
                      onCheckedChange={(checked) =>
                        setOffsetForm((f) => ({ ...f, syncToAccount: checked }))
                      }
                      className="mt-0.5 shrink-0"
                    />
                  </label>
                )}
              </div>

              {/* Sticky Thumb-Zone Footer */}
              <div className="shrink-0 border-t border-border bg-card px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4">
                {/* Mobile Stack */}
                <div className="flex flex-col gap-2 sm:hidden">
                  <Button
                    type="submit"
                    disabled={!offsetForm.accountId || offsetAmtClamped <= 0}
                    className="w-full"
                  >
                    Save Offset
                  </Button>
                  <div className={cn('grid gap-2', offsetPrevMeta?.hasOffset ? 'grid-cols-2' : 'grid-cols-1')}>
                    {offsetPrevMeta?.hasOffset && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleClearOffsetModal}
                        className="w-full text-destructive border-destructive/30 hover:bg-destructive/10"
                      >
                        Clear Offset
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setOffsetModalOpen(false)}
                      className="w-full"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>

                {/* Desktop Horizontal */}
                <div className="hidden sm:flex items-center justify-between gap-3">
                  <div>
                    {offsetPrevMeta?.hasOffset && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleClearOffsetModal}
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      >
                        Clear Offset
                      </Button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setOffsetModalOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={!offsetForm.accountId || offsetAmtClamped <= 0}
                    >
                      Save Offset
                    </Button>
                  </div>
                </div>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* ─── MASTER MONTHLY BUDGET TEMPLATE MODAL (EDIT & APPLY) ─────────── */}
      <Dialog open={templateModalOpen} onOpenChange={setTemplateModalOpen}>
        <DialogContent className="p-0 pb-0 pt-2.5 sm:p-0 sm:max-w-[740px] max-h-[92dvh] sm:max-h-[88vh] flex flex-col overflow-hidden">
          <DialogHeader className="px-4 sm:px-6 pt-1 pb-3.5 sm:pt-5 sm:pb-4 mb-0 border-b border-border shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pr-6">
              <div className="min-w-0">
                <DialogTitle className="flex items-center gap-2">
                  <LayoutTemplate className="h-4 w-4 text-primary shrink-0" />
                  <span className="truncate">Master Monthly Budget Template</span>
                </DialogTitle>
                <DialogDescription className="mt-0.5">
                  Plan full-month bills with 5th &amp; 20th cutoff splits and pull live credit card bills into any month.
                </DialogDescription>
              </div>
            </div>

            {/* Modal Mode Switcher: Edit Template vs Apply to Month */}
            <div className="mt-3 grid grid-cols-2 rounded-lg border border-border bg-secondary/40 p-0.5">
              <button
                type="button"
                onClick={() => setTemplateModalTab('edit')}
                className={cn(
                  'h-9 md:h-8 rounded-md text-xs font-semibold transition-colors cursor-pointer',
                  templateModalTab === 'edit'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Edit Template
              </button>
              <button
                type="button"
                onClick={() => setTemplateModalTab('apply')}
                className={cn(
                  'h-9 md:h-8 rounded-md text-xs font-semibold transition-colors cursor-pointer',
                  templateModalTab === 'apply'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Apply to {MONTH_NAMES[monthIdx].slice(0, 3)} {year}
              </button>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
            {templateModalTab === 'edit' ? (
              <>
                {/* View Switcher (Full Month | 5th Payday | 20th Payday) + Capture */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5">
                    {[
                      { id: 'full', label: 'Full Month' },
                      { id: '5th', label: '5th Payday' },
                      { id: '20th', label: '20th Payday' },
                    ].map((tabItem) => (
                      <button
                        key={tabItem.id}
                        type="button"
                        onClick={() => setTemplateEditPeriod(tabItem.id)}
                        className={cn(
                          'px-3 h-8 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                          templateEditPeriod === tabItem.id
                            ? 'bg-background text-foreground shadow-xs'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {tabItem.label}
                      </button>
                    ))}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCaptureCurrentMonthToTemplate}
                    className="w-full sm:w-auto whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Capture from {MONTH_NAMES[monthIdx].slice(0, 3)} {year}
                  </Button>
                </div>

                {templateEditPeriod === 'full' ? (
                  <FullMonthTemplateEditor
                    salary5th={templateDraft.salary5th}
                    salary20th={templateDraft.salary20th}
                    onChangeSalary5th={(val) =>
                      setTemplateDraft((prev) => ({ ...prev, salary5th: val }))
                    }
                    onChangeSalary20th={(val) =>
                      setTemplateDraft((prev) => ({ ...prev, salary20th: val }))
                    }
                    monthlyItems={templateDraft.monthlyItems || []}
                    onUpdateItem={handleUpdateMonthlyTemplateItem}
                    onRemoveItem={handleRemoveMonthlyTemplateItem}
                    onAddItem={handleAddTemplateFixedItem}
                    newItem={newTplItem}
                    onChangeNewItem={setNewTplItem}
                    monthLabel={`${MONTH_NAMES[monthIdx].slice(0, 3)} ${year}`}
                    fakeMode={fakeMode}
                  />
                ) : (
                  <>
                    {/* Base Salary for Active Template Cutoff */}
                    <div className="space-y-1.5">
                      <Label htmlFor="tpl-base-salary">
                        Base Salary ({templateEditPeriod} Payday)
                      </Label>
                      <div className="relative">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground"
                        >
                          ₱
                        </span>
                        <Input
                          id="tpl-base-salary"
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min="0"
                          value={
                            templateEditPeriod === '5th'
                              ? templateDraft.salary5th
                              : templateDraft.salary20th
                          }
                          onChange={(e) =>
                            setTemplateDraft((prev) => ({
                              ...prev,
                              [templateEditPeriod === '5th' ? 'salary5th' : 'salary20th']:
                                e.target.value,
                            }))
                          }
                          placeholder="0"
                          className="pl-7 font-mono tabular-nums"
                        />
                      </div>
                    </div>

                    {/* Fixed & Recurring Bills List (Live-Synced with Full Month) */}
                    <div className="space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <h4 className="text-xs font-semibold text-foreground">
                          Fixed &amp; Recurring Bills ({templateEditPeriod} Payday)
                        </h4>
                        <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                          {(templateCutoffItems[templateEditPeriod] || []).length} items
                        </span>
                      </div>

                      {(templateCutoffItems[templateEditPeriod] || []).length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border bg-secondary/15 px-4 py-5 text-center space-y-1">
                          <div className="text-xs font-medium text-foreground">
                            No fixed bills in {templateEditPeriod} Payday yet
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Add a bill below, switch to Full Month to spread a monthly budget across both cutoffs, or click Capture from {MONTH_NAMES[monthIdx].slice(0, 3)} {year}.
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-lg border border-border divide-y divide-border/70">
                          {(templateCutoffItems[templateEditPeriod] || []).map((it) => (
                            <div
                              key={it.id}
                              className="p-2.5 sm:p-3 space-y-1.5"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                <Input
                                  value={it.name}
                                  onChange={(e) =>
                                    setTemplateDraft((prev) => ({
                                      ...prev,
                                      monthlyItems: updateMonthlyItemFromCutoffEdit(
                                        prev.monthlyItems,
                                        it.sourceMonthlyId,
                                        templateEditPeriod,
                                        { name: e.target.value }
                                      ).map((row) => ({
                                        ...row,
                                        monthlyTotalInput: String(row.monthlyTotal),
                                      })),
                                    }))
                                  }
                                  placeholder="Bill name"
                                  className="flex-1 min-w-0 h-9 md:h-8 text-xs"
                                />
                                <div className="flex items-center gap-1.5">
                                  <div className="relative w-32 sm:w-28 shrink-0">
                                    <span
                                      aria-hidden="true"
                                      className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-muted-foreground"
                                    >
                                      ₱
                                    </span>
                                    <Input
                                      type="number"
                                      inputMode="decimal"
                                      step="any"
                                      min="0"
                                      value={it.budget}
                                      onChange={(e) =>
                                        setTemplateDraft((prev) => ({
                                          ...prev,
                                          monthlyItems: updateMonthlyItemFromCutoffEdit(
                                            prev.monthlyItems,
                                            it.sourceMonthlyId,
                                            templateEditPeriod,
                                            { budget: e.target.value }
                                          ).map((row) => ({
                                            ...row,
                                            monthlyTotalInput: String(row.monthlyTotal),
                                          })),
                                        }))
                                      }
                                      className="pl-6 h-9 md:h-8 text-xs font-mono tabular-nums"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTemplateDraft((prev) => ({
                                        ...prev,
                                        monthlyItems: updateMonthlyItemFromCutoffEdit(
                                          prev.monthlyItems,
                                          it.sourceMonthlyId,
                                          templateEditPeriod,
                                          {
                                            defaultActualMode:
                                              it.defaultActualMode === 'zero' ? 'same' : 'zero',
                                          }
                                        ).map((row) => ({
                                          ...row,
                                          monthlyTotalInput: String(row.monthlyTotal),
                                        })),
                                      }))
                                    }
                                    title="Toggle whether Actual starts equal to Budget or ₱0 until spent"
                                    className={cn(
                                      'h-9 md:h-8 px-2 rounded-md border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0',
                                      it.defaultActualMode === 'zero'
                                        ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                                        : 'border-border bg-secondary/35 text-muted-foreground hover:text-foreground'
                                    )}
                                  >
                                    {it.defaultActualMode === 'zero' ? 'Actual ₱0' : 'Auto-fill'}
                                  </button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="iconSm"
                                    className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                                    onClick={() =>
                                      setTemplateDraft((prev) => ({
                                        ...prev,
                                        monthlyItems: removeMonthlyItemFromCutoff(
                                          prev.monthlyItems,
                                          it.sourceMonthlyId,
                                          templateEditPeriod
                                        ).map((row) => ({
                                          ...row,
                                          monthlyTotalInput: String(row.monthlyTotal),
                                        })),
                                      }))
                                    }
                                    aria-label={`Remove ${it.name} from ${templateEditPeriod} Payday`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                              {it.isSplitAcrossBoth && (
                                <div className="text-[11px] text-muted-foreground font-mono tabular-nums flex items-center justify-between gap-2 px-0.5">
                                  <span>
                                    Split from {formatPeso(it.monthlyTotal, fakeMode)}/mo full-month budget
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setTemplateEditPeriod('full')}
                                    className="text-primary hover:underline font-sans font-medium cursor-pointer"
                                  >
                                    Adjust split
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Add New Fixed Bill Row */}
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                        <Input
                          value={newTplItem.name}
                          onChange={(e) => setNewTplItem((f) => ({ ...f, name: e.target.value }))}
                          placeholder={`Add bill for ${templateEditPeriod} Payday`}
                          className="flex-1 h-9 md:h-8 text-xs"
                        />
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1 sm:w-28">
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-muted-foreground"
                            >
                              ₱
                            </span>
                            <Input
                              type="number"
                              inputMode="decimal"
                              step="any"
                              min="0"
                              value={newTplItem.budget}
                              onChange={(e) => setNewTplItem((f) => ({ ...f, budget: e.target.value }))}
                              placeholder="0"
                              className="pl-6 h-9 md:h-8 text-xs font-mono tabular-nums"
                            />
                          </div>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={handleAddTemplateFixedItem}
                            className="shrink-0 whitespace-nowrap"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add
                          </Button>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* Live Linked Credit Cards Section */}
                {debts.length > 0 && (
                  <div className="border-t border-border pt-4 space-y-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <CreditCard className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                        Live Credit Cards (Always Pulls Latest Billing)
                      </h4>
                      <span className="text-[11px] text-muted-foreground">
                        Synced with Debts &amp; Credit Cards
                      </span>
                    </div>

                    <div className="rounded-lg border border-border divide-y divide-border/70">
                      {debts.map((card) => {
                        const plan = templateCardPlans[card.id] || getCardBudgetPlan(card);
                        const liveBilling = resolveCardBillingAmount(
                          card,
                          instPlans,
                          plan.billingMode,
                          plan.manualAmount
                        );
                        const updatePlan = (patch) =>
                          setTemplateCardPlans((prev) => ({
                            ...prev,
                            [card.id]: {
                              ...(prev[card.id] || getCardBudgetPlan(card)),
                              ...patch,
                            },
                          }));

                        return (
                          <div key={card.id} className="p-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-foreground truncate">
                                  {card.name}
                                </div>
                                <div className="text-[11px] font-mono tabular-nums text-muted-foreground">
                                  Bal {formatPeso(liveBilling.statement, fakeMode)} · Min{' '}
                                  {formatPeso(liveBilling.minimum, fakeMode)}
                                  {liveBilling.installments > 0
                                    ? ` · Inst ${formatPeso(liveBilling.installments, fakeMode)}`
                                    : ''}
                                </div>
                              </div>
                              <div className="flex items-center gap-3 shrink-0">
                                {plan.included && (
                                  <span className="font-mono text-xs font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                                    {formatPeso(liveBilling.resolvedAmount, fakeMode)}
                                  </span>
                                )}
                                <Switch
                                  checked={Boolean(plan.included)}
                                  onCheckedChange={(checked) => updatePlan({ included: checked })}
                                  aria-label={`Include ${card.name} in Master Template`}
                                />
                              </div>
                            </div>

                            {plan.included && (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5">
                                <NativeSelect
                                  value={plan.periodKey}
                                  onChange={(e) =>
                                    updatePlan({ periodKey: e.target.value === '5th' ? '5th' : '20th' })
                                  }
                                  className="h-9 md:h-8 text-xs"
                                  aria-label={`${card.name} cutoff`}
                                >
                                  <option value="5th">5th Payday</option>
                                  <option value="20th">20th Payday</option>
                                </NativeSelect>
                                <NativeSelect
                                  value={plan.billingMode}
                                  onChange={(e) => updatePlan({ billingMode: e.target.value })}
                                  className={cn(
                                    'h-9 md:h-8 text-xs',
                                    plan.billingMode !== 'manual' && 'sm:col-span-2'
                                  )}
                                  aria-label={`${card.name} billing source`}
                                >
                                  <option value="statement">
                                    Statement ({formatPeso(liveBilling.statement, fakeMode)})
                                  </option>
                                  <option value="minimum">
                                    Minimum ({formatPeso(liveBilling.minimum, fakeMode)})
                                  </option>
                                  <option value="installments">
                                    Installments ({formatPeso(liveBilling.installments, fakeMode)})
                                  </option>
                                  <option value="manual">Manual Amount</option>
                                </NativeSelect>
                                {plan.billingMode === 'manual' && (
                                  <div className="relative">
                                    <span
                                      aria-hidden="true"
                                      className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-muted-foreground"
                                    >
                                      ₱
                                    </span>
                                    <Input
                                      type="number"
                                      inputMode="decimal"
                                      step="any"
                                      min="0"
                                      value={plan.manualAmount ?? ''}
                                      onChange={(e) => updatePlan({ manualAmount: e.target.value })}
                                      placeholder="Amount"
                                      className="pl-6 h-9 md:h-8 text-xs font-mono tabular-nums"
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* ─── APPLY TO MONTH TAB ─────────────────────────────────── */
              templateDraftSnapshot && (
                <div className="space-y-4">
                  {/* Full-Month Combined Summary Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/25 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-foreground">
                      Full-Month Total ({MONTH_NAMES[monthIdx].slice(0, 3)} {year})
                    </span>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="text-muted-foreground">
                        Fixed {formatPeso(templateDraftSnapshot.totalFixedAmount, fakeMode)}
                      </span>
                      {templateDraftSnapshot.totalCardAmount > 0 && (
                        <span className="text-sky-600 dark:text-sky-400">
                          + Cards {formatPeso(templateDraftSnapshot.totalCardAmount, fakeMode)}
                        </span>
                      )}
                      <strong className="text-sm text-foreground">
                        {formatPeso(
                          templateDraftSnapshot['5th'].totalBudgeted +
                            templateDraftSnapshot['20th'].totalBudgeted,
                          fakeMode
                        )}
                      </strong>
                    </div>
                  </div>

                  {/* Live Snapshot Preview for Both 5th & 20th */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {['5th', '20th'].map((pKey) => {
                      const c = templateDraftSnapshot[pKey];
                      return (
                        <div
                          key={pKey}
                          className="rounded-lg border border-border bg-secondary/20 p-3.5 space-y-2 text-xs"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-semibold text-foreground">{pKey} Payday</span>
                            <span className="font-mono font-semibold tabular-nums text-foreground">
                              {formatPeso(c.totalBudgeted, fakeMode)}
                            </span>
                          </div>
                          <div className="space-y-1 text-[11px] text-muted-foreground">
                            <div className="flex justify-between">
                              <span>Base Salary</span>
                              <span className="font-mono tabular-nums text-foreground">
                                {formatPeso(c.salary, fakeMode)}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>Fixed Bills ({c.fixedItems.length})</span>
                              <span className="font-mono tabular-nums text-foreground">
                                {formatPeso(c.fixedTotal, fakeMode)}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>Live Credit Cards ({c.liveCards.length})</span>
                              <span className="font-mono tabular-nums text-sky-600 dark:text-sky-400">
                                {formatPeso(c.cardsTotal, fakeMode)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Ephemeral Per-Month Adjustments Panel */}
                  <ApplyMonthOverridesPanel
                    monthlyItems={templateDraft.monthlyItems || []}
                    applyOverrides={applyOverrides}
                    onChangeOverride={(id, nextVal) =>
                      setApplyOverrides((prev) => ({ ...prev, [id]: nextVal }))
                    }
                    onResetOverride={(id) =>
                      setApplyOverrides((prev) => {
                        const next = { ...prev };
                        delete next[id];
                        return next;
                      })
                    }
                    onResetAllOverrides={() => setApplyOverrides({})}
                    monthLabel={`${MONTH_NAMES[monthIdx].slice(0, 3)} ${year}`}
                    fakeMode={fakeMode}
                  />

                  {/* Live Credit Card Billing Breakdown Being Pulled */}
                  {templateDraftSnapshot.totalCardCount > 0 && (
                    <div className="rounded-lg border border-border bg-secondary/15 p-3.5 space-y-2">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-semibold text-foreground flex items-center gap-1.5">
                          <CreditCard className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                          Latest Credit Card Bills Included
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                          {formatPeso(templateDraftSnapshot.totalCardAmount, fakeMode)}
                        </span>
                      </div>
                      <div className="divide-y divide-border/60 text-xs">
                        {[
                          ...templateDraftSnapshot['5th'].liveCards.map((lc) => ({ ...lc, pKey: '5th' })),
                          ...templateDraftSnapshot['20th'].liveCards.map((lc) => ({ ...lc, pKey: '20th' })),
                        ].map((lc) => (
                          <div key={lc.cardId} className="py-1.5 flex items-center justify-between gap-2">
                            <div className="min-w-0 truncate">
                              <span className="font-medium text-foreground">{lc.name}</span>
                              <span className="text-[11px] text-muted-foreground">
                                {' '}· {lc.pKey} · {lc.billing.modeShortLabel}
                              </span>
                            </div>
                            <span className="font-mono font-semibold tabular-nums text-foreground shrink-0">
                              {formatPeso(lc.budget, fakeMode)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Conflict Choice: Merge vs Replace */}
                  {targetMonthExistingCount > 0 ? (
                    <div className="space-y-3">
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-foreground">
                          {MONTH_NAMES[monthIdx]} {year} already has {targetMonthExistingCount}{' '}
                          {targetMonthExistingCount === 1 ? 'item' : 'items'}
                          {targetMonthRolloverCount > 0
                            ? ` (${targetMonthRolloverCount} carried over)`
                            : ''}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Choose how to insert your Master Template:
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setApplyOptions((o) => ({ ...o, mode: 'merge' }))}
                          className={cn(
                            'rounded-lg border p-3 text-left transition-colors cursor-pointer',
                            applyOptions.mode === 'merge'
                              ? 'border-primary bg-primary/10'
                              : 'border-border bg-background hover:bg-secondary/30'
                          )}
                        >
                          <div className="text-xs font-semibold text-foreground">
                            Merge (Recommended)
                          </div>
                          <div className="mt-0.5 text-[11px] text-muted-foreground">
                            Keeps existing &amp; rolled bills, appends missing template items.
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setApplyOptions((o) => ({ ...o, mode: 'replace' }))}
                          className={cn(
                            'rounded-lg border p-3 text-left transition-colors cursor-pointer',
                            applyOptions.mode === 'replace'
                              ? 'border-primary bg-primary/10'
                              : 'border-border bg-background hover:bg-secondary/30'
                          )}
                        >
                          <div className="text-xs font-semibold text-foreground">
                            Replace Month
                          </div>
                          <div className="mt-0.5 text-[11px] text-muted-foreground">
                            Rebuilds both 5th &amp; 20th cutoffs fresh from this template.
                          </div>
                        </button>
                      </div>

                      {applyOptions.mode === 'merge' ? (
                        <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/25 px-3.5 py-2.5 text-xs cursor-pointer select-none">
                          <div className="min-w-0">
                            <div className="font-medium text-foreground">
                              Refresh existing unpaid Credit Card bills to latest
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Updates matching unpaid card rows with current statement/minimum/installment amounts.
                            </div>
                          </div>
                          <Switch
                            checked={applyOptions.refreshLinkedCards}
                            onCheckedChange={(checked) =>
                              setApplyOptions((o) => ({ ...o, refreshLinkedCards: checked }))
                            }
                          />
                        </label>
                      ) : (
                        targetMonthRolloverCount > 0 && (
                          <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/25 px-3.5 py-2.5 text-xs cursor-pointer select-none">
                            <div className="min-w-0">
                              <div className="font-medium text-foreground">
                                Keep {targetMonthRolloverCount} incoming carried-over{' '}
                                {targetMonthRolloverCount === 1 ? 'bill' : 'bills'}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                Protects unpaid balances rolled forward from prior cutoffs.
                              </div>
                            </div>
                            <Switch
                              checked={applyOptions.preserveRollovers}
                              onCheckedChange={(checked) =>
                                setApplyOptions((o) => ({ ...o, preserveRollovers: checked }))
                              }
                            />
                          </label>
                        )
                      )}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3.5 py-3 text-xs text-foreground">
                      <span className="font-semibold">
                        {MONTH_NAMES[monthIdx]} {year}
                      </span>{' '}
                      is empty — ready to insert{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {templateDraftSnapshot.totalItems}
                      </span>{' '}
                      items ({templateDraftSnapshot.totalFixedCount} fixed +{' '}
                      {templateDraftSnapshot.totalCardCount} live credit{' '}
                      {templateDraftSnapshot.totalCardCount === 1 ? 'card' : 'cards'}).
                    </div>
                  )}
                </div>
              )
            )}
          </div>

          {/* Sticky Thumb-Zone Footer */}
          <div className="shrink-0 border-t border-border bg-card px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4">
            {templateModalTab === 'edit' ? (
              <>
                <div className="flex flex-col gap-2 sm:hidden">
                  <Button
                    type="button"
                    onClick={() => handleSaveMasterTemplate(true)}
                    className="w-full"
                  >
                    Save &amp; Apply to {MONTH_NAMES[monthIdx].slice(0, 3)} {year}
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleSaveMasterTemplate(false)}
                      className="w-full"
                    >
                      Save Only
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setTemplateModalOpen(false)}
                      className="w-full"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
                <div className="hidden sm:flex items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setTemplateModalOpen(false)}
                  >
                    Cancel
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleSaveMasterTemplate(false)}
                    >
                      Save Template
                    </Button>
                    <Button
                      type="button"
                      onClick={() => handleSaveMasterTemplate(true)}
                    >
                      Save &amp; Apply to {MONTH_NAMES[monthIdx].slice(0, 3)}
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTemplateModalOpen(false)}
                  className="w-full sm:w-auto order-2 sm:order-1"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleApplyMasterTemplate}
                  className="w-full sm:w-auto order-1 sm:order-2"
                >
                  <LayoutTemplate className="h-4 w-4" />
                  Apply Template to {MONTH_NAMES[monthIdx]} {year}
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── ADD / EDIT ADDITIONAL INCOME MODAL (WEB DIALOG / IPHONE BOTTOM SHEET) ─── */}
      <Dialog open={extraIncomeDialogOpen} onOpenChange={setExtraIncomeDialogOpen}>
        <DialogContent className="max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-2xl max-sm:rounded-b-none max-sm:max-w-none max-sm:max-h-[92dvh] sm:max-w-[520px] sm:max-h-[88vh] p-0 gap-0 overflow-hidden flex flex-col">
          <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
            <div className="h-1 w-10 rounded-full bg-border" />
          </div>

          <DialogHeader className="px-5 pt-3 sm:pt-5 pb-3.5 border-b border-border shrink-0 text-left">
            <DialogTitle>
              {editingExtraIncomeId
                ? `Edit Additional Income (${periodKey} Payday)`
                : `Add Additional Income (${periodKey} Payday)`}
            </DialogTitle>
            <DialogDescription>
              Log a tax refund, bonus, or unexpected cash for {MONTH_NAMES[monthIdx]} {year} ({periodKey} cutoff). It adds directly to Take-Home &amp; Remaining Salary.
            </DialogDescription>
          </DialogHeader>

          <form
            id="extra-income-form"
            onSubmit={handleSaveExtraIncome}
            className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
          >
            {/* Quick Category Presets */}
            <div className="space-y-1.5">
              <Label>Income Type</Label>
              <div className="flex flex-wrap gap-1.5">
                {EXTRA_INCOME_CATEGORIES.map((cat) => {
                  const isActive = extraIncomeForm.category === cat.key;
                  const presetLabels = new Set(EXTRA_INCOME_CATEGORIES.map((c) => c.label));
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() =>
                        setExtraIncomeForm((f) => {
                          const trimmed = f.label.trim();
                          const shouldAutoFill = !trimmed || presetLabels.has(trimmed);
                          return {
                            ...f,
                            category: cat.key,
                            label: shouldAutoFill ? (cat.key === 'other' ? '' : cat.label) : f.label,
                          };
                        })
                      }
                      className={cn(
                        'min-h-[38px] sm:min-h-[34px] px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap',
                        isActive
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-secondary/40 text-foreground border-border hover:bg-secondary'
                      )}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Label & Amount */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="extra-inc-label">Source / Label</Label>
                <Input
                  id="extra-inc-label"
                  value={extraIncomeForm.label}
                  onChange={(e) => setExtraIncomeForm((f) => ({ ...f, label: e.target.value }))}
                  placeholder="e.g. BIR Tax Refund"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="extra-inc-amount">Amount (₱)</Label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground"
                  >
                    ₱
                  </span>
                  <Input
                    id="extra-inc-amount"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={extraIncomeForm.amount}
                    onChange={(e) => setExtraIncomeForm((f) => ({ ...f, amount: e.target.value }))}
                    placeholder="25000"
                    className="pl-7 font-mono tabular-nums"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Date & Optional Note */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="extra-inc-date">Date Received</Label>
                <Input
                  id="extra-inc-date"
                  type="date"
                  value={extraIncomeForm.date}
                  onChange={(e) => setExtraIncomeForm((f) => ({ ...f, date: e.target.value }))}
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="extra-inc-note">Note (optional)</Label>
                <Input
                  id="extra-inc-note"
                  value={extraIncomeForm.note}
                  onChange={(e) => setExtraIncomeForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder="e.g. For Dec credit card bills"
                />
              </div>
            </div>

            {/* Optional Account Deposit & Transactions Ledger Sync */}
            <div className="rounded-lg border border-border bg-secondary/20 p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <Label htmlFor="extra-inc-sync" className="text-xs font-semibold cursor-pointer">
                    Also deposit into an Account &amp; log in Transactions
                  </Label>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {extraIncomeForm.syncToAccount
                      ? 'Credits the selected account balance and adds a Manual Credit inflow in Transactions.'
                      : 'Budget-only by default — boosts your Cutoff Take-Home without changing account balances.'}
                  </p>
                </div>
                <Switch
                  id="extra-inc-sync"
                  checked={extraIncomeForm.syncToAccount}
                  onCheckedChange={(checked) =>
                    setExtraIncomeForm((f) => ({
                      ...f,
                      syncToAccount: checked,
                      accountId: f.accountId || accounts[0]?.id || '',
                    }))
                  }
                />
              </div>

              {extraIncomeForm.syncToAccount && (
                <div className="space-y-1.5 pt-2 border-t border-border/70">
                  <Label htmlFor="extra-inc-account">Destination Account</Label>
                  {accounts.length === 0 ? (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      No accounts found. Add an account in the Accounts module first, or keep this budget-only.
                    </p>
                  ) : (
                    <>
                      <NativeSelect
                        id="extra-inc-account"
                        value={extraIncomeForm.accountId}
                        onChange={(e) =>
                          setExtraIncomeForm((f) => ({ ...f, accountId: e.target.value }))
                        }
                      >
                        <option value="">Select an account…</option>
                        {accounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({formatPeso(acc.balance, fakeMode)})
                          </option>
                        ))}
                      </NativeSelect>
                      {extraIncomeForm.accountId && accountsById[extraIncomeForm.accountId] && extraIncomeImpactPreview.enteredAmount > 0 && (
                        <div className="text-[11px] font-mono tabular-nums text-sky-600 dark:text-sky-400">
                          Credits +{formatPeso(extraIncomeImpactPreview.enteredAmount, fakeMode)} to{' '}
                          {accountsById[extraIncomeForm.accountId].name}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Live Impact Preview */}
            <div className="rounded-lg border border-border bg-secondary/30 p-3.5 space-y-2 text-xs">
              <div className="font-medium text-foreground">
                Live {periodKey} Payday Impact (Mixed View)
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Cutoff Take-Home</span>
                <span className="font-mono tabular-nums text-foreground">
                  {formatPeso(extraIncomeImpactPreview.currentTakeHome, fakeMode)}{' '}
                  <span className="text-muted-foreground">→</span>{' '}
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatPeso(extraIncomeImpactPreview.projectedTakeHome, fakeMode)}
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Remaining Salary</span>
                <span className="font-mono tabular-nums">
                  <span
                    className={cn(
                      extraIncomeImpactPreview.currentRemaining >= 0
                        ? 'text-muted-foreground'
                        : 'text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {extraIncomeImpactPreview.currentRemaining > 0 ? '+' : ''}
                    {formatPeso(extraIncomeImpactPreview.currentRemaining, fakeMode)}
                  </span>{' '}
                  <span className="text-muted-foreground">→</span>{' '}
                  <span
                    className={cn(
                      'font-semibold',
                      extraIncomeImpactPreview.projectedRemaining >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {extraIncomeImpactPreview.projectedRemaining > 0 ? '+' : ''}
                    {formatPeso(extraIncomeImpactPreview.projectedRemaining, fakeMode)}
                  </span>
                </span>
              </div>
            </div>
          </form>

          <div className="border-t border-border bg-card px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:py-3.5 shrink-0">
            <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setExtraIncomeDialogOpen(false)}
                className="w-full sm:w-auto order-2 sm:order-1 min-h-[44px] sm:min-h-[38px]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="extra-income-form"
                className="w-full sm:w-auto order-1 sm:order-2 min-h-[44px] sm:min-h-[38px]"
              >
                {editingExtraIncomeId ? 'Update Income' : 'Save Additional Income'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
