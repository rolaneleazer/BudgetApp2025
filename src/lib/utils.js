import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const DEFAULT_OT_CONFIG = {
  monthlyBaseSalary: 109000,
  workHoursPerMonth: 174, // PH DOLE standard 21.75 days/mo × 8 hrs (261 days/yr ÷ 12)
  weekdayRate: 783.05,    // 125% regular OT on ₱109,000 / 174 hrs (₱626.44/hr)
  weekendRate: 814.37,    // 130% rest day / weekend first 8h on ₱626.44/hr
  weekendOtRate: 1058.68, // 169% rest day excess OT (>8h) on ₱626.44/hr
  taxRatePct: 25,         // PH TRAIN Law marginal withholding tax for ₱109k/mo bracket
};

export const OT_RATES = {
  weekday: DEFAULT_OT_CONFIG.weekdayRate,
  weekend: DEFAULT_OT_CONFIG.weekendRate,
  weekendOt: DEFAULT_OT_CONFIG.weekendOtRate,
};
export const TAX_RATE = DEFAULT_OT_CONFIG.taxRatePct / 100;

export function computeDoleRates(monthlyBaseSalary = 109000, workHoursPerMonth = 174) {
  const base = Math.max(0, Number(monthlyBaseSalary) || 0);
  const hrs = Math.max(1, Number(workHoursPerMonth) || 174);
  const hourly = base / hrs;
  return {
    hourlyRate: Number(hourly.toFixed(2)),
    weekdayRate: Number((hourly * 1.25).toFixed(2)),
    weekendRate: Number((hourly * 1.30).toFixed(2)),
    weekendOtRate: Number((hourly * 1.69).toFixed(2)),
  };
}

export function getOtConfig(budgetData = {}) {
  const raw = budgetData?.otConfig || {};
  const monthlyBaseSalary =
    raw.monthlyBaseSalary !== undefined ? Math.max(0, Number(raw.monthlyBaseSalary) || 0) : DEFAULT_OT_CONFIG.monthlyBaseSalary;
  const workHoursPerMonth =
    raw.workHoursPerMonth !== undefined ? Math.max(1, Number(raw.workHoursPerMonth) || 174) : DEFAULT_OT_CONFIG.workHoursPerMonth;
  const weekdayRate =
    raw.weekdayRate !== undefined ? Math.max(0, Number(raw.weekdayRate) || 0) : DEFAULT_OT_CONFIG.weekdayRate;
  const weekendRate =
    raw.weekendRate !== undefined ? Math.max(0, Number(raw.weekendRate) || 0) : DEFAULT_OT_CONFIG.weekendRate;
  const weekendOtRate =
    raw.weekendOtRate !== undefined ? Math.max(0, Number(raw.weekendOtRate) || 0) : DEFAULT_OT_CONFIG.weekendOtRate;
  const taxRatePct =
    raw.taxRatePct !== undefined ? Math.min(100, Math.max(0, Number(raw.taxRatePct) || 0)) : DEFAULT_OT_CONFIG.taxRatePct;
  return {
    monthlyBaseSalary,
    workHoursPerMonth,
    weekdayRate,
    weekendRate,
    weekendOtRate,
    taxRatePct,
  };
}

export const makeKey = (year, mi) => `${year}-${String(mi + 1).padStart(2, '0')}`;

export const parseKey = (k) => {
  const [y, m] = String(k || '2026-01').split('-');
  return { year: parseInt(y, 10) || new Date().getFullYear(), monthIdx: Math.max(0, (parseInt(m, 10) || 1) - 1) };
};

export const displayKey = (k) => {
  if (!k) return '';
  const { year, monthIdx } = parseKey(k);
  return `${MONTH_NAMES[monthIdx] || 'Jan'} ${year}`;
};

export const shortKey = (k) => {
  if (!k) return '';
  const { year, monthIdx } = parseKey(k);
  return `${(MONTH_NAMES[monthIdx] || 'Jan').slice(0, 3)} ${String(year).slice(2)}`;
};

export function formatPeso(n, masked = false) {
  if (masked) return '₱••••••';
  const num = Number(n) || 0;
  return `${num < 0 ? '-' : ''}₱${Math.round(Math.abs(num)).toLocaleString('en-PH')}`;
}

export function formatCompactPeso(n, masked = false) {
  if (masked) return '₱••••';
  const num = Number(n) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}₱${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}₱${(abs / 1_000).toFixed(1)}k`;
  return `${sign}₱${Math.round(abs).toLocaleString('en-PH')}`;
}

export function calcOT(ot = { weekday: 0, weekend: 0, weekendOt: 0 }, otConfig = DEFAULT_OT_CONFIG) {
  const cfg = otConfig || DEFAULT_OT_CONFIG;
  const weekdayRate = cfg.weekdayRate !== undefined ? Number(cfg.weekdayRate) || 0 : DEFAULT_OT_CONFIG.weekdayRate;
  const weekendRate = cfg.weekendRate !== undefined ? Number(cfg.weekendRate) || 0 : DEFAULT_OT_CONFIG.weekendRate;
  const weekendOtRate = cfg.weekendOtRate !== undefined ? Number(cfg.weekendOtRate) || 0 : DEFAULT_OT_CONFIG.weekendOtRate;
  const taxRatePct = cfg.taxRatePct !== undefined ? Number(cfg.taxRatePct) || 0 : DEFAULT_OT_CONFIG.taxRatePct;
  const taxRate = taxRatePct / 100;

  const weekdayHours = Math.max(0, Number(ot?.weekday) || 0);
  const weekendHours = Math.max(0, Number(ot?.weekend) || 0);
  const weekendOtHours = Math.max(0, Number(ot?.weekendOt) || 0);

  const weekdayGross = weekdayHours * weekdayRate;
  const weekdayTax = weekdayGross * taxRate;
  const weekdayNet = weekdayGross - weekdayTax;

  const weekendBaseGross = weekendHours * weekendRate;
  const weekendBaseTax = weekendBaseGross * taxRate;
  const weekendBaseNet = weekendBaseGross - weekendBaseTax;

  const weekendExcessGross = weekendOtHours * weekendOtRate;
  const weekendExcessTax = weekendExcessGross * taxRate;
  const weekendExcessNet = weekendExcessGross - weekendExcessTax;

  const weekendGross = weekendBaseGross + weekendExcessGross;
  const weekendTax = weekendBaseTax + weekendExcessTax;
  const weekendNet = weekendBaseNet + weekendExcessNet;

  const gross = weekdayGross + weekendGross;
  const tax = weekdayTax + weekendTax;
  const net = gross - tax;

  return {
    weekdayRate,
    weekendRate,
    weekendOtRate,
    taxRatePct,
    taxRate,
    weekdayHours,
    weekendHours,
    weekendOtHours,
    totalHours: weekdayHours + weekendHours + weekendOtHours,
    weekdayGross,
    weekdayTax,
    weekdayNet,
    weekendBaseGross,
    weekendBaseTax,
    weekendBaseNet,
    weekendExcessGross,
    weekendExcessTax,
    weekendExcessNet,
    weekendGross,
    weekendTax,
    weekendNet,
    weekdayEarned: weekdayGross,
    weekendEarned: weekendGross,
    gross,
    tax,
    net,
  };
}

export const EXTRA_INCOME_CATEGORIES = [
  { key: 'tax-refund', label: 'Tax Refund' },
  { key: 'bonus', label: 'Bonus / 13th Month' },
  { key: 'reimbursement', label: 'Reimbursement' },
  { key: 'side-income', label: 'Side Income' },
  { key: 'other', label: 'Other' },
];

export function getExtraIncomeCategoryLabel(key) {
  const match = EXTRA_INCOME_CATEGORIES.find((c) => c.key === key);
  return match ? match.label : 'Other';
}

export function getExtraIncomes(period = {}) {
  if (!Array.isArray(period?.extraIncomes)) return [];
  return period.extraIncomes
    .filter((item) => item && typeof item === 'object')
    .map((item, idx) => ({
      ...item,
      id: item.id || `extra-${idx}`,
      label: String(item.label || '').trim() || 'Additional Income',
      category: EXTRA_INCOME_CATEGORIES.some((c) => c.key === item.category)
        ? item.category
        : 'other',
      amount: Math.max(0, Number(item.amount) || 0),
      date: item.date || '',
      note: item.note || '',
    }));
}

export function getExtraIncomeSummary(period = {}) {
  const items = getExtraIncomes(period);
  let total = 0;
  let depositedTotal = 0;
  let depositedCount = 0;
  items.forEach((item) => {
    total += item.amount;
    if (item.deposit && item.deposit.syncedAccountId && Number(item.deposit.syncedAccountAmount) > 0) {
      depositedTotal += Math.max(0, Number(item.deposit.syncedAccountAmount) || 0);
      depositedCount += 1;
    }
  });
  return {
    items,
    total,
    count: items.length,
    depositedTotal,
    depositedCount,
  };
}

export const INCOME_VIEW_MODES = [
  {
    key: 'base',
    label: 'Pure Salary',
    shortLabel: 'Pure Salary',
    subtitle: 'Base pay only',
    detail: 'No OT · No extra income',
  },
  {
    key: 'salary_ot',
    label: 'Salary + OT',
    shortLabel: 'Salary + OT',
    subtitle: 'Base + overtime',
    detail: 'Excludes 13th month & extra',
  },
  {
    key: 'mixed',
    label: 'Mixed',
    shortLabel: 'Mixed',
    subtitle: 'All income',
    detail: 'Base + OT + extra income',
  },
];

export function normalizeIncomeViewMode(mode, fallback = 'mixed') {
  if (mode === 'base' || mode === 'salary_ot' || mode === 'mixed') return mode;
  return fallback;
}

export function computeIncomeForMode(baseSalary = 0, otNet = 0, extraIncomeTotal = 0, incomeMode = 'mixed') {
  const safeBase = Math.max(0, Number(baseSalary) || 0);
  const safeOt = Math.max(0, Number(otNet) || 0);
  const safeExtra = Math.max(0, Number(extraIncomeTotal) || 0);
  const mode = normalizeIncomeViewMode(incomeMode, 'mixed');
  if (mode === 'base') return safeBase;
  if (mode === 'salary_ot') return safeBase + safeOt;
  return safeBase + safeOt + safeExtra;
}

export function calcSummary(period = {}, otConfig = DEFAULT_OT_CONFIG, incomeMode = 'mixed') {
  const mode = normalizeIncomeViewMode(incomeMode, 'mixed');
  const otCalc = calcOT(period.ot, otConfig);
  const salary = Math.max(0, Number(period.salary) || 0);
  const extraIncome = getExtraIncomeSummary(period);
  const expenses = Array.isArray(period.expenses) ? period.expenses : [];
  const mixedIncome = salary + otCalc.net + extraIncome.total;
  const totalIncome = computeIncomeForMode(salary, otCalc.net, extraIncome.total, mode);
  const totalExpenses = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const totalBudgeted = expenses.reduce((s, e) => s + (Number(e.budget) || 0), 0);
  const totalPlanned = expenses.reduce((s, e) => {
    const amt = Math.max(0, Number(e.amount) || 0);
    const bud = Math.max(0, Number(e.budget) || 0);
    return s + (amt > 0 ? amt : bud);
  }, 0);
  const unpaidPlanned = Math.max(0, totalPlanned - totalExpenses);
  const paidExpenses = expenses.filter((e) => e.done).reduce((s, e) => s + (Number(e.amount) || 0), 0);
  return {
    incomeMode: mode,
    baseSalary: salary,
    otCalc,
    extraIncomeTotal: extraIncome.total,
    extraIncomeCount: extraIncome.count,
    includedOtNet: mode === 'base' ? 0 : otCalc.net,
    includedExtraIncome: mode === 'mixed' ? extraIncome.total : 0,
    excludedOtNet: mode === 'base' ? otCalc.net : 0,
    excludedExtraIncome: mode === 'mixed' ? 0 : extraIncome.total,
    mixedIncome,
    totalIncome,
    totalExpenses,
    totalBudgeted,
    totalPlanned,
    unpaidPlanned,
    paidExpenses,
    netSavings: totalIncome - totalExpenses,
    plannedNetSavings: totalIncome - totalPlanned,
  };
}

export function calcMonth(md = {}, otConfig = DEFAULT_OT_CONFIG, incomeMode = 'mixed') {
  const mode = normalizeIncomeViewMode(incomeMode, 'mixed');
  const p5 = md['5th'] || { salary: 0, ot: { weekday: 0, weekend: 0, weekendOt: 0 }, extraIncomes: [], expenses: [] };
  const p20 = md['20th'] || { salary: 0, ot: { weekday: 0, weekend: 0, weekendOt: 0 }, extraIncomes: [], expenses: [] };
  const s5 = calcSummary(p5, otConfig, mode);
  const s20 = calcSummary(p20, otConfig, mode);
  const xmas = calcMonthChristmasSummary(md);
  const income = s5.totalIncome + s20.totalIncome;
  const baseSalary = (s5.baseSalary || 0) + (s20.baseSalary || 0);
  const regularExpenses = s5.totalExpenses + s20.totalExpenses;
  const regularBudgeted = s5.totalBudgeted + s20.totalBudgeted;
  const regularPlanned = (s5.totalPlanned || 0) + (s20.totalPlanned || 0);
  const regularPaid = s5.paidExpenses + s20.paidExpenses;

  // Mixed mode accounts for 100% of Christmas expenses (even when seasonal UI is turned off).
  // Pure Salary & Salary + OT only include explicit Salary-split portions of Mixed-Split Christmas items.
  const christmasExpensesIncluded = mode === 'mixed' ? xmas.totalActual : xmas.salarySplitSpent;
  const christmasBudgetIncluded = mode === 'mixed' ? xmas.totalBudget : xmas.salarySplitSpent;
  const christmasPlannedIncluded = mode === 'mixed' ? xmas.totalPlanned : xmas.salarySplitSpent;
  const christmasPaidIncluded = mode === 'mixed' ? xmas.paidActual : xmas.paidSalarySplitSpent;
  const christmasAccountFunded = mode === 'mixed' ? xmas.accountSpent : 0;
  const christmasCardFunded = mode === 'mixed' ? xmas.cardSpent : 0;

  const expenses = regularExpenses + christmasExpensesIncluded;
  const budgeted = regularBudgeted + christmasBudgetIncluded;
  const plannedExpenses = regularPlanned + christmasPlannedIncluded;
  const unpaidPlannedExpenses = Math.max(0, plannedExpenses - expenses);
  const paidExpenses = regularPaid + christmasPaidIncluded;
  const savings = income - expenses;
  const plannedSavings = income - plannedExpenses;
  const otIncome = s5.otCalc.net + s20.otCalc.net;
  const extraIncome = (s5.extraIncomeTotal || 0) + (s20.extraIncomeTotal || 0);
  return {
    incomeMode: mode,
    baseSalary,
    income,
    mixedIncome: s5.mixedIncome + s20.mixedIncome,
    regularExpenses,
    regularPlanned,
    expenses,
    budgeted,
    plannedExpenses,
    unpaidPlannedExpenses,
    paidExpenses,
    savings,
    plannedSavings,
    s5,
    s20,
    christmas: xmas,
    christmasExpensesIncluded,
    christmasPlannedIncluded,
    christmasPaidIncluded,
    christmasAccountFunded,
    christmasCardFunded,
    otIncome,
    otGross: s5.otCalc.gross + s20.otCalc.gross,
    otTax: s5.otCalc.tax + s20.otCalc.tax,
    otHours: s5.otCalc.totalHours + s20.otCalc.totalHours,
    extraIncome,
    extraIncomeCount: (s5.extraIncomeCount || 0) + (s20.extraIncomeCount || 0),
    includedOtNet: mode === 'base' ? 0 : otIncome,
    includedExtraIncome: mode === 'mixed' ? extraIncome : 0,
    excludedOtNet: mode === 'base' ? otIncome : 0,
    excludedExtraIncome: mode === 'mixed' ? 0 : extraIncome,
    savingsRate: income > 0 ? (savings / income) * 100 : 0,
    plannedSavingsRate: income > 0 ? (plannedSavings / income) * 100 : 0,
  };
}

export function classifyExpense(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('rent') || n.includes('parent') || n.includes('pru') || n.includes('insurance')) return 'Fixed';
  if (n.includes('cc') || n.includes('gold') || n.includes('watch') || n.includes('atome') || n.includes('zed') || n.includes('iphone') || n.includes('loan')) return 'Debt';
  if (n.includes('mp2') || n.includes('investment') || n.includes('invest')) return 'Investment';
  return 'Variable';
}

export function getMonthKeys(budgetData = {}) {
  return Object.keys(budgetData)
    .filter((k) => /^\d{4}-\d{2}$/.test(k))
    .sort();
}

export function makeDefaultPeriod(withTemplate = false) {
  const tpl = [
    { name: 'Rent', budget: 18000, amount: 18000 },
    { name: 'RCBC CC', budget: 9400, amount: 9400 },
    { name: 'RCBC Gold', budget: 2200, amount: 2200 },
    { name: 'Parents', budget: 5000, amount: 5000 },
    { name: 'Prulife', budget: 2600, amount: 2600 },
    { name: 'Gas', budget: 2000, amount: 2000 },
    { name: 'Electricity', budget: 1000, amount: 1000 },
    { name: 'Pagibig MP2', budget: 2500, amount: 2500 },
    { name: 'Food', budget: 0, amount: 0 },
  ];
  return {
    salary: withTemplate ? 27000 : 0,
    ot: { weekday: 0, weekend: 0, weekendOt: 0 },
    extraIncomes: [],
    expenses: withTemplate ? tpl.map((e) => ({ ...e, done: false })) : [],
  };
}

export function makeDefaultMonthData(withTemplate = false) {
  return {
    '5th': makeDefaultPeriod(withTemplate),
    '20th': makeDefaultPeriod(withTemplate),
  };
}

export function buildCutoffInfo(year, monthIdx, periodKey, refYear = null) {
  const safePeriod = periodKey === '20th' ? '20th' : '5th';
  const shortMonth = (MONTH_NAMES[monthIdx] || 'Jan').slice(0, 3);
  const showYear = refYear !== null && refYear !== year;
  return {
    year,
    monthIdx,
    monthKey: makeKey(year, monthIdx),
    periodKey: safePeriod,
    label: showYear ? `${shortMonth} ${safePeriod}, ${year}` : `${shortMonth} ${safePeriod}`,
    shortLabel: `${shortMonth} ${safePeriod}`,
    fullLabel: `${MONTH_NAMES[monthIdx]} ${year} (${safePeriod} Payday)`,
  };
}

export function getNextCutoff(year, monthIdx, periodKey) {
  if (periodKey === '5th') {
    return buildCutoffInfo(year, monthIdx, '20th', year);
  }
  const nextYear = monthIdx === 11 ? year + 1 : year;
  const nextMonthIdx = monthIdx === 11 ? 0 : monthIdx + 1;
  return buildCutoffInfo(nextYear, nextMonthIdx, '5th', year);
}

export function getNextMonthSameCutoff(year, monthIdx, periodKey) {
  const nextYear = monthIdx === 11 ? year + 1 : year;
  const nextMonthIdx = monthIdx === 11 ? 0 : monthIdx + 1;
  return buildCutoffInfo(nextYear, nextMonthIdx, periodKey, year);
}

export function cutoffToOrdinal(year, monthIdx, periodKey) {
  return year * 24 + monthIdx * 2 + (periodKey === '20th' ? 1 : 0);
}

export function describeCutoffDistance(cutoffsAhead) {
  if (cutoffsAhead <= 0) return 'Select a future cutoff';
  if (cutoffsAhead === 1) return '1 cutoff ahead · ~15 days';
  const months = cutoffsAhead / 2;
  if (Number.isInteger(months)) {
    return `${cutoffsAhead} cutoffs ahead · ${months} ${months === 1 ? 'month' : 'months'}`;
  }
  return `${cutoffsAhead} cutoffs ahead · ~${months.toFixed(1)} months`;
}

const CATEGORY_COLORS = {
  Fixed: 'var(--chart-2)',
  Debt: 'var(--chart-5)',
  Investment: 'var(--chart-1)',
  Variable: 'var(--chart-3)',
};

export function calcCutoffInsights(
  periodData = {},
  budgetData = {},
  year,
  monthIdx,
  periodKey,
  incomeMode = 'mixed'
) {
  const mode = normalizeIncomeViewMode(incomeMode, 'mixed');
  const otConfig = getOtConfig(budgetData);
  const summary = calcSummary(periodData, otConfig, mode);
  const expenses = Array.isArray(periodData.expenses) ? periodData.expenses : [];

  const totalsByCat = { Fixed: 0, Debt: 0, Investment: 0, Variable: 0 };
  let carryoverInTotal = 0;
  let carryoverInCount = 0;
  let carryoverInterestIn = 0;

  expenses.forEach((e) => {
    const amt = Math.max(0, Number(e.amount) || 0);
    const cat = classifyExpense(e.name);
    totalsByCat[cat] = (totalsByCat[cat] || 0) + amt;

    if (e.carryOverFrom) {
      carryoverInCount += 1;
      const rolledAmt =
        (Number(e.carryOverFrom.remaining) || 0) +
        (Number(e.carryOverFrom.interest) || 0) +
        (Number(e.carryOverFrom.newCharges) || 0);
      carryoverInTotal += rolledAmt > 0 ? rolledAmt : amt;
      carryoverInterestIn += Number(e.carryOverFrom.interest) || 0;
    }
  });

  const salaryRunway = calcSalaryRunway(periodData, otConfig, mode);
  const safeToSpend = salaryRunway.remainingSalary;
  const cashLeftToday = salaryRunway.cashOnHandToday;
  const debtTotal = totalsByCat.Debt;
  const dtiPct = summary.totalIncome > 0 ? (debtTotal / summary.totalIncome) * 100 : 0;
  const dtiStatus =
    summary.totalIncome === 0 && debtTotal > 0
      ? 'High'
      : dtiPct <= 25
        ? 'Healthy'
        : dtiPct <= 40
          ? 'Watch'
          : 'High';
  const carryoverDragPct =
    summary.totalExpenses > 0 ? Math.min(100, (carryoverInTotal / summary.totalExpenses) * 100) : 0;

  const categories = Object.entries(totalsByCat).map(([key, amount]) => ({
    key,
    label: key,
    amount,
    pct: summary.totalExpenses > 0 ? (amount / summary.totalExpenses) * 100 : 0,
    color: CATEGORY_COLORS[key] || 'var(--chart-4)',
  }));

  const nextCutoff = getNextCutoff(year, monthIdx, periodKey);
  const nextExpenses = budgetData?.[nextCutoff.monthKey]?.[nextCutoff.periodKey]?.expenses || [];
  let queuedTotal = 0;
  let queuedCount = 0;
  nextExpenses.forEach((e) => {
    if (e.carryOverFrom) {
      queuedCount += 1;
      const rolledAmt =
        (Number(e.carryOverFrom.remaining) || 0) +
        (Number(e.carryOverFrom.interest) || 0) +
        (Number(e.carryOverFrom.newCharges) || 0);
      queuedTotal += rolledAmt > 0 ? rolledAmt : Math.max(0, Number(e.budget) || Number(e.amount) || 0);
    }
  });

  return {
    incomeMode: mode,
    summary,
    salaryRunway,
    safeToSpend,
    cashLeftToday,
    debtTotal,
    dtiPct,
    dtiStatus,
    hasIncome: summary.totalIncome > 0,
    carryoverInTotal,
    carryoverInCount,
    carryoverInterestIn,
    carryoverDragPct,
    categories,
    queuedNextCutoff: {
      total: queuedTotal,
      count: queuedCount,
      cutoff: nextCutoff,
    },
  };
}

export function calcMonthlyHealth(budgetData = {}, year, monthIdx, incomeMode = 'mixed') {
  const mode = normalizeIncomeViewMode(incomeMode, 'mixed');
  const otConfig = getOtConfig(budgetData);
  const curKey = makeKey(year, monthIdx);
  const curMd = budgetData[curKey] || makeDefaultMonthData(false);
  const curStats = calcMonth(curMd, otConfig, mode);

  const prevYear = monthIdx === 0 ? year - 1 : year;
  const prevMonthIdx = monthIdx === 0 ? 11 : monthIdx - 1;
  const prevKey = makeKey(prevYear, prevMonthIdx);
  const prevMd = budgetData[prevKey];
  const prevStats = prevMd ? calcMonth(prevMd, otConfig, mode) : null;
  const hasPrevData = Boolean(prevStats && (prevStats.income > 0 || prevStats.expenses > 0));
  const prevMonthLabel = (MONTH_NAMES[prevMonthIdx] || 'Prev').slice(0, 3);

  const sumDebtAndRollovers = (md) => {
    let debt = 0;
    let interestIn = 0;
    let rolledOut = 0;
    let rolledOutCount = 0;
    let baseSalary = 0;
    let offsetTotal = 0;
    let offsetCount = 0;
    ['5th', '20th'].forEach((p) => {
      const pd = md?.[p];
      if (!pd) return;
      baseSalary += Math.max(0, Number(pd.salary) || 0);
      (pd.expenses || []).forEach((e) => {
        if (classifyExpense(e.name) === 'Debt' || e.linkedDebtId) {
          debt += Math.max(0, Number(e.amount) || 0);
        }
        if (e.carryOverFrom) {
          interestIn += Math.max(0, Number(e.carryOverFrom.interest) || 0);
        }
        if (e.carryOverTo) {
          rolledOut += Math.max(0, Number(e.carryOverTo.amount) || 0);
          rolledOutCount += 1;
        }
        const om = getExpenseOffsetMeta(e);
        if (om.hasOffset) {
          offsetTotal += om.offsetAmount;
          offsetCount += 1;
        }
      });
    });
    return { debt, interestIn, rolledOut, rolledOutCount, baseSalary, offsetTotal, offsetCount };
  };

  const curExtra = sumDebtAndRollovers(curMd);
  const prevExtra = prevMd ? sumDebtAndRollovers(prevMd) : { debt: 0 };

  const pctDelta = (cur, prev) => {
    if (!hasPrevData || prev === 0) return null;
    return ((cur - prev) / Math.abs(prev)) * 100;
  };

  const monthlyDtiPct = curStats.income > 0 ? (curExtra.debt / curStats.income) * 100 : 0;
  const monthlyDtiStatus =
    curStats.income === 0 && curExtra.debt > 0
      ? 'High'
      : monthlyDtiPct <= 25
        ? 'Healthy'
        : monthlyDtiPct <= 40
          ? 'Watch'
          : 'High';

  const monthlySalaryFunded = Math.max(
    0,
    curStats.expenses -
      curExtra.offsetTotal -
      (curStats.christmasAccountFunded || 0) -
      (curStats.christmasCardFunded || 0)
  );
  const monthlyRemainingSalary = curStats.income - monthlySalaryFunded;
  const monthlyShortfall = monthlyRemainingSalary < 0 ? Math.abs(monthlyRemainingSalary) : 0;

  const baseCoveragePct =
    monthlySalaryFunded > 0
      ? (curExtra.baseSalary / monthlySalaryFunded) * 100
      : curExtra.baseSalary > 0
        ? 100
        : 0;
  const baseSurplus = curExtra.baseSalary - monthlySalaryFunded;
  const otNeededForBills = baseSurplus < 0 ? Math.abs(baseSurplus) : 0;
  const otShareOfSavingsPct =
    curStats.savings > 0 ? Math.min(100, (curStats.otIncome / curStats.savings) * 100) : 0;

  return {
    incomeMode: mode,
    curStats,
    hasPrevData,
    prevMonthLabel,
    mom: {
      income: pctDelta(curStats.income, prevStats?.income || 0),
      expenses: pctDelta(curStats.expenses, prevStats?.expenses || 0),
      debt: pctDelta(curExtra.debt, prevExtra.debt || 0),
      savings: pctDelta(curStats.savings, prevStats?.savings || 0),
    },
    baseSalaryTotal: curExtra.baseSalary,
    otNetTotal: curStats.otIncome,
    extraIncomeTotal: curStats.extraIncome || 0,
    extraIncomeCount: curStats.extraIncomeCount || 0,
    includedOtNet: curStats.includedOtNet || 0,
    includedExtraIncome: curStats.includedExtraIncome || 0,
    excludedOtNet: curStats.excludedOtNet || 0,
    excludedExtraIncome: curStats.excludedExtraIncome || 0,
    baseCoveragePct,
    baseSurplus,
    otNeededForBills,
    otShareOfSavingsPct,
    monthlyDebtTotal: curExtra.debt,
    monthlyDtiPct,
    monthlyDtiStatus,
    hasIncome: curStats.income > 0,
    monthlyInterestIn: curExtra.interestIn,
    monthlyRolledOut: curExtra.rolledOut,
    monthlyRolledOutCount: curExtra.rolledOutCount,
    monthlyOffsetTotal: curExtra.offsetTotal,
    monthlyOffsetCount: curExtra.offsetCount,
    monthlySalaryFunded,
    monthlyRemainingSalary,
    monthlyShortfall,
    christmasTotal: curStats.christmas?.totalActual || 0,
    christmasIncluded: curStats.christmasExpensesIncluded || 0,
    christmasAccountFunded: curStats.christmasAccountFunded || 0,
    christmasCardFunded: curStats.christmasCardFunded || 0,
    christmasCount: curStats.christmas?.count || 0,
  };
}

export function getExpenseBalanceMeta(item = {}) {
  const category = classifyExpense(item.name);
  const budget = Math.max(0, Number(item.budget) || 0);
  const actual = Math.max(0, Number(item.amount) || 0);
  const diff = budget - actual;
  const isDebtOrRevolving =
    category === 'Debt' ||
    Boolean(item.linkedDebtId);
  const isObligation = isDebtOrRevolving || category === 'Fixed';
  const isDiscretionary = !isObligation;
  const unspent = budget > 0 && actual < budget ? diff : 0;
  const remaining = isObligation && budget > 0 && actual < budget ? diff : 0;
  const isPartial = isObligation && budget > 0 && actual > 0 && actual < budget;
  const canCarryOver = budget > 0 && actual < budget;

  return {
    category,
    budget,
    actual,
    diff,
    unspent,
    isDebtOrRevolving,
    isObligation,
    isDiscretionary,
    remaining,
    isPartial,
    canCarryOver,
  };
}

export function getExpenseOffsetMeta(item = {}) {
  const actual = Math.max(0, Number(item.amount) || 0);
  const raw = item.offset;
  const rawAmt = raw ? Math.max(0, Number(raw.amount) || 0) : 0;
  const hasOffset = Boolean(raw && raw.accountId && rawAmt > 0);
  const offsetAmount = hasOffset ? (actual > 0 ? Math.min(actual, rawAmt) : rawAmt) : 0;
  const salaryPortion = Math.max(0, actual - offsetAmount);
  const isFullOffset = hasOffset && actual > 0 && offsetAmount >= actual;
  const isPartialOffset = hasOffset && actual > 0 && offsetAmount > 0 && offsetAmount < actual;
  const syncedAccountAmount = raw ? Math.max(0, Number(raw.syncedAccountAmount) || 0) : 0;
  const syncedAccountId = raw?.syncedAccountId || '';
  const isSynced = Boolean(hasOffset && syncedAccountId && syncedAccountAmount > 0);

  return {
    hasOffset,
    accountId: raw?.accountId || '',
    accountName: raw?.accountName || '',
    offsetAmount,
    salaryPortion,
    isFullOffset,
    isPartialOffset,
    isSynced,
    syncedAccountId,
    syncedAccountAmount,
    txId: raw?.txId || '',
    note: raw?.note || '',
    date: raw?.date || '',
  };
}

export function calcSalaryRunway(periodData = {}, otConfig = DEFAULT_OT_CONFIG, incomeMode = 'mixed') {
  const mode = normalizeIncomeViewMode(incomeMode, 'mixed');
  const summary = calcSummary(periodData, otConfig, mode);
  const baseSalary = Math.max(0, Number(periodData.salary) || 0);
  const otNet = summary.otCalc.net;
  const takeHome = summary.totalIncome;
  const expenses = Array.isArray(periodData.expenses) ? periodData.expenses : [];

  let paidFromSalary = 0;
  let paidSalaryCount = 0;
  let pendingFromSalary = 0;
  let pendingSalaryCount = 0;
  let offsetTotal = 0;
  let offsetCount = 0;
  let syncedOffsetTotal = 0;
  const accountMap = new Map();

  expenses.forEach((item) => {
    const om = getExpenseOffsetMeta(item);
    if (om.salaryPortion > 0) {
      if (item.done) {
        paidFromSalary += om.salaryPortion;
        paidSalaryCount += 1;
      } else {
        pendingFromSalary += om.salaryPortion;
        pendingSalaryCount += 1;
      }
    }
    if (om.hasOffset) {
      offsetTotal += om.offsetAmount;
      offsetCount += 1;
      if (om.isSynced) syncedOffsetTotal += om.syncedAccountAmount;
      const key = om.accountId || om.accountName || 'other';
      const prev = accountMap.get(key) || {
        accountId: om.accountId,
        accountName: om.accountName || 'Account',
        amount: 0,
        count: 0,
      };
      prev.amount += om.offsetAmount;
      prev.count += 1;
      accountMap.set(key, prev);
    }
  });

  const totalSalaryFunded = paidFromSalary + pendingFromSalary;
  const remainingSalary = takeHome - totalSalaryFunded;
  const cashOnHandToday = takeHome - paidFromSalary;
  const shortfall = remainingSalary < 0 ? Math.abs(remainingSalary) : 0;

  const denom = Math.max(takeHome, totalSalaryFunded, 1);
  const paidPctOfBar = takeHome > 0 || totalSalaryFunded > 0 ? Math.min(100, (paidFromSalary / denom) * 100) : 0;
  const pendingPctOfBar =
    takeHome > 0 || totalSalaryFunded > 0
      ? Math.min(100 - paidPctOfBar, (pendingFromSalary / denom) * 100)
      : 0;
  const freePctOfTakeHome = takeHome > 0 ? (remainingSalary / takeHome) * 100 : 0;

  const byAccount = [...accountMap.values()].sort((a, b) => b.amount - a.amount);

  return {
    incomeMode: mode,
    baseSalary,
    otNet,
    extraIncomeTotal: summary.extraIncomeTotal || 0,
    extraIncomeCount: summary.extraIncomeCount || 0,
    includedOtNet: summary.includedOtNet || 0,
    includedExtraIncome: summary.includedExtraIncome || 0,
    excludedOtNet: summary.excludedOtNet || 0,
    excludedExtraIncome: summary.excludedExtraIncome || 0,
    takeHome,
    mixedTakeHome: summary.mixedIncome,
    totalExpenses: summary.totalExpenses,
    paidFromSalary,
    paidSalaryCount,
    pendingFromSalary,
    pendingSalaryCount,
    totalSalaryFunded,
    offsetTotal,
    offsetCount,
    syncedOffsetTotal,
    byAccount,
    remainingSalary,
    cashOnHandToday,
    shortfall,
    paidPctOfBar,
    pendingPctOfBar,
    freePctOfTakeHome,
  };
}

export function calcIncomeViewComparisons({
  activeTab = '5th',
  periodData = {},
  budgetData = {},
  year,
  monthIdx,
  periodKey = '5th',
}) {
  const isOverview = activeTab === 'overview';
  return INCOME_VIEW_MODES.map((meta) => {
    if (isOverview) {
      const mh = calcMonthlyHealth(budgetData, year, monthIdx, meta.key);
      const income = mh.curStats.income;
      const expenses = mh.curStats.expenses;
      const salaryFunded = mh.monthlySalaryFunded;
      const remaining = mh.monthlyRemainingSalary;
      const shortfall = mh.monthlyShortfall;
      const freePct = income > 0 ? (remaining / income) * 100 : 0;
      const allocationPct =
        income > 0 ? Math.min(100, (salaryFunded / income) * 100) : salaryFunded > 0 ? 100 : 0;
      return {
        ...meta,
        income,
        baseSalary: mh.baseSalaryTotal,
        includedOtNet: mh.includedOtNet,
        includedExtraIncome: mh.includedExtraIncome,
        excludedOtNet: mh.excludedOtNet,
        excludedExtraIncome: mh.excludedExtraIncome,
        expenses,
        salaryFunded,
        offsetTotal: mh.monthlyOffsetTotal,
        remaining,
        netSavings: mh.curStats.savings,
        shortfall,
        freePct,
        allocationPct,
        dtiPct: mh.monthlyDtiPct,
        dtiStatus: mh.monthlyDtiStatus,
        hasIncome: mh.hasIncome,
      };
    }

    const ci = calcCutoffInsights(periodData, budgetData, year, monthIdx, periodKey, meta.key);
    const rw = ci.salaryRunway;
    const income = rw.takeHome;
    const salaryFunded = rw.totalSalaryFunded;
    const remaining = rw.remainingSalary;
    const shortfall = rw.shortfall;
    const allocationPct =
      income > 0 ? Math.min(100, (salaryFunded / income) * 100) : salaryFunded > 0 ? 100 : 0;
    return {
      ...meta,
      income,
      baseSalary: rw.baseSalary,
      includedOtNet: rw.includedOtNet,
      includedExtraIncome: rw.includedExtraIncome,
      excludedOtNet: rw.excludedOtNet,
      excludedExtraIncome: rw.excludedExtraIncome,
      expenses: rw.totalExpenses,
      salaryFunded,
      offsetTotal: rw.offsetTotal,
      remaining,
      netSavings: ci.summary.netSavings,
      shortfall,
      freePct: rw.freePctOfTakeHome,
      allocationPct,
      dtiPct: ci.dtiPct,
      dtiStatus: ci.dtiStatus,
      hasIncome: ci.hasIncome,
    };
  });
}

export function matchDebtByName(expenseName = '', debts = []) {
  const cleanExp = String(expenseName || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
  if (!cleanExp || !Array.isArray(debts) || debts.length === 0) return null;
  const expTokens = cleanExp.split(/\s+/).filter((t) => t.length >= 2 && t !== 'cc' && t !== 'card' && t !== 'bill' && t !== 'loan');
  for (const debt of debts) {
    const cleanDebt = String(debt.name || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
    if (!cleanDebt) continue;
    if (cleanDebt === cleanExp || cleanDebt.includes(cleanExp) || cleanExp.includes(cleanDebt)) {
      return debt;
    }
    if (expTokens.some((tok) => cleanDebt.includes(tok))) {
      return debt;
    }
  }
  return null;
}

export const CARD_BILLING_MODES = [
  { key: 'statement', label: 'Statement Balance', shortLabel: 'Statement' },
  { key: 'minimum', label: 'Minimum Due', shortLabel: 'Minimum' },
  { key: 'installments', label: 'Active Installments', shortLabel: 'Installments' },
  { key: 'manual', label: 'Manual Amount', shortLabel: 'Manual' },
];

const BILLING_MODE_KEYS = new Set(CARD_BILLING_MODES.map((m) => m.key));

export function getCardInstallmentsMonthly(card = {}, installmentPlans = []) {
  const cardId = card?.id || '';
  const normCardName = String(card?.name || '').trim().toLowerCase();
  let monthlySum = 0;
  let activeCount = 0;

  (Array.isArray(installmentPlans) ? installmentPlans : []).forEach((plan) => {
    const months = Math.max(1, Number(plan.months) || 12);
    const paid = Math.max(0, Number(plan.paidMonths) || 0);
    if (paid >= months) return;

    const matchesId = Boolean(cardId && plan.cardId && plan.cardId === cardId);
    const matchesName = Boolean(
      !plan.cardId && normCardName && String(plan.cardName || '').trim().toLowerCase() === normCardName
    );
    if (!matchesId && !matchesName) return;

    const monthly =
      Number(plan.customMonthly) > 0
        ? Number(plan.customMonthly)
        : (Number(plan.total) || 0) / months;
    if (monthly > 0) {
      monthlySum += monthly;
      activeCount += 1;
    }
  });

  return {
    monthlyTotal: Math.round(monthlySum),
    activeCount,
  };
}

export function getCardBudgetPlan(card = {}) {
  const raw = card?.budgetPlan || {};
  return {
    included: Boolean(raw.included),
    periodKey: raw.periodKey === '5th' ? '5th' : '20th',
    billingMode: BILLING_MODE_KEYS.has(raw.billingMode) ? raw.billingMode : 'statement',
    manualAmount: Math.max(0, Number(raw.manualAmount) || 0),
  };
}

export function resolveCardBillingAmount(
  card = {},
  installmentPlans = [],
  modeOverride = null,
  manualOverride = null
) {
  const plan = getCardBudgetPlan(card);
  const statement = Math.max(0, Number(card?.balance) || 0);
  const minimum = Math.max(0, Number(card?.minPayment) || 0);
  const { monthlyTotal: installments, activeCount: installmentCount } = getCardInstallmentsMonthly(
    card,
    installmentPlans
  );
  const manual =
    manualOverride !== null && manualOverride !== undefined
      ? Math.max(0, Number(manualOverride) || 0)
      : plan.manualAmount;
  const mode = BILLING_MODE_KEYS.has(modeOverride) ? modeOverride : plan.billingMode;

  let resolvedAmount = statement;
  if (mode === 'minimum') resolvedAmount = minimum;
  else if (mode === 'installments') resolvedAmount = installments;
  else if (mode === 'manual') resolvedAmount = manual;

  const modeMeta = CARD_BILLING_MODES.find((m) => m.key === mode) || CARD_BILLING_MODES[0];

  return {
    mode,
    modeLabel: modeMeta.label,
    modeShortLabel: modeMeta.shortLabel,
    resolvedAmount,
    statement,
    minimum,
    installments,
    installmentCount,
    manual,
    plan,
  };
}

export function getMasterTemplate(budgetData = {}) {
  const raw = budgetData?.masterTemplate;
  const normalizePeriod = (p) => ({
    salary: Math.max(0, Number(p?.salary) || 0),
    items: Array.isArray(p?.items)
      ? p.items
          .filter((it) => it && String(it.name || '').trim())
          .map((it, idx) => ({
            id: it.id || `tpl-${idx}-${String(it.name).toLowerCase().replace(/\s+/g, '-')}`,
            name: String(it.name).trim(),
            budget: Math.max(0, Number(it.budget) || 0),
            defaultActualMode: it.defaultActualMode === 'zero' ? 'zero' : 'same',
          }))
      : [],
  });

  return {
    '5th': normalizePeriod(raw?.['5th']),
    '20th': normalizePeriod(raw?.['20th']),
    updatedAt: raw?.updatedAt || null,
    hasSavedTemplate: Boolean(raw && raw.updatedAt),
  };
}

export function buildMasterTemplateSnapshot(masterTemplate, debts = [], installmentPlans = []) {
  const tpl = masterTemplate || getMasterTemplate({});
  const buildCutoff = (pKey) => {
    const fixedItems = (tpl[pKey]?.items || []).map((it) => ({
      ...it,
      budget: Math.max(0, Number(it.budget) || 0),
      actual: it.defaultActualMode === 'zero' ? 0 : Math.max(0, Number(it.budget) || 0),
    }));

    const liveCards = (Array.isArray(debts) ? debts : [])
      .filter((card) => {
        const plan = getCardBudgetPlan(card);
        return plan.included && plan.periodKey === pKey;
      })
      .map((card) => {
        const billing = resolveCardBillingAmount(card, installmentPlans);
        return {
          card,
          cardId: card.id,
          name: card.name,
          billing,
          budget: billing.resolvedAmount,
          actual: billing.resolvedAmount,
        };
      });

    const fixedTotal = fixedItems.reduce((s, i) => s + i.budget, 0);
    const cardsTotal = liveCards.reduce((s, c) => s + c.budget, 0);

    return {
      salary: Math.max(0, Number(tpl[pKey]?.salary) || 0),
      fixedItems,
      liveCards,
      fixedTotal,
      cardsTotal,
      totalBudgeted: fixedTotal + cardsTotal,
      totalCount: fixedItems.length + liveCards.length,
    };
  };

  const c5 = buildCutoff('5th');
  const c20 = buildCutoff('20th');

  return {
    '5th': c5,
    '20th': c20,
    totalFixedCount: c5.fixedItems.length + c20.fixedItems.length,
    totalCardCount: c5.liveCards.length + c20.liveCards.length,
    totalFixedAmount: c5.fixedTotal + c20.fixedTotal,
    totalCardAmount: c5.cardsTotal + c20.cardsTotal,
    totalItems: c5.totalCount + c20.totalCount,
  };
}

export function applyMasterTemplateToMonth(targetMonthData, snapshot, options = {}) {
  const {
    mode = 'merge',
    refreshLinkedCards = true,
    preserveRollovers = true,
  } = options;

  const baseMd = targetMonthData || makeDefaultMonthData(false);
  const stats = {
    addedFixed: 0,
    addedCards: 0,
    updatedCards: 0,
    preservedRollovers: 0,
  };

  const norm = (s) => String(s || '').trim().toLowerCase();

  const processCutoff = (pKey) => {
    const existingPd = baseMd[pKey] || makeDefaultPeriod(false);
    const existingList = Array.isArray(existingPd.expenses) ? [...existingPd.expenses] : [];
    const snap = snapshot[pKey];

    const makeCardExpense = (lc) => ({
      name: lc.name,
      budget: lc.budget,
      amount: lc.actual,
      done: false,
      linkedDebtId: lc.cardId,
      billingMode: lc.billing.mode,
    });

    const makeFixedExpense = (fi) => ({
      name: fi.name,
      budget: fi.budget,
      amount: fi.actual,
      done: false,
    });

    if (mode === 'replace') {
      const keptRollovers = preserveRollovers
        ? existingList.filter((e) => Boolean(e.carryOverFrom))
        : [];
      stats.preservedRollovers += keptRollovers.length;

      const result = [...keptRollovers];
      const hasMatch = (name, linkedDebtId) =>
        result.some(
          (e) =>
            (linkedDebtId && e.linkedDebtId === linkedDebtId) ||
            norm(e.name) === norm(name)
        );

      snap.fixedItems.forEach((fi) => {
        if (!hasMatch(fi.name, null)) {
          result.push(makeFixedExpense(fi));
          stats.addedFixed += 1;
        }
      });

      snap.liveCards.forEach((lc) => {
        if (!hasMatch(lc.name, lc.cardId)) {
          result.push(makeCardExpense(lc));
          stats.addedCards += 1;
        }
      });

      return {
        ...existingPd,
        salary: snap.salary > 0 ? snap.salary : Math.max(0, Number(existingPd.salary) || 0),
        ot: existingPd.ot || { weekday: 0, weekend: 0, weekendOt: 0 },
        expenses: result,
      };
    }

    // Merge mode: preserve existing items & carryovers, update linked cards if enabled, append missing items
    const result = existingList.map((e) => ({ ...e }));

    snap.liveCards.forEach((lc) => {
      const idx = result.findIndex(
        (e) => e.linkedDebtId === lc.cardId || norm(e.name) === norm(lc.name)
      );
      if (idx >= 0) {
        const cur = result[idx];
        if (refreshLinkedCards && !cur.done && !cur.carryOverFrom) {
          const prevBudget = Math.max(0, Number(cur.budget) || 0);
          const prevActual = Math.max(0, Number(cur.amount) || 0);
          const shouldMatchActual = prevActual === prevBudget || prevActual === 0;
          result[idx] = {
            ...cur,
            budget: lc.budget,
            amount: shouldMatchActual ? lc.budget : prevActual,
            linkedDebtId: lc.cardId,
            billingMode: lc.billing.mode,
          };
          stats.updatedCards += 1;
        }
      } else {
        result.push(makeCardExpense(lc));
        stats.addedCards += 1;
      }
    });

    snap.fixedItems.forEach((fi) => {
      const exists = result.some((e) => norm(e.name) === norm(fi.name));
      if (!exists) {
        result.push(makeFixedExpense(fi));
        stats.addedFixed += 1;
      }
    });

    const curSalary = Math.max(0, Number(existingPd.salary) || 0);
    return {
      ...existingPd,
      salary: curSalary > 0 ? curSalary : snap.salary,
      ot: existingPd.ot || { weekday: 0, weekend: 0, weekendOt: 0 },
      expenses: result,
    };
  };

  return {
    nextMonthData: {
      ...baseMd,
      '5th': processCutoff('5th'),
      '20th': processCutoff('20th'),
    },
    stats,
  };
}

export function upsertCardIntoBudgetPeriod(periodData, card, installmentPlans = [], action = 'upsert') {
  const pd = periodData || makeDefaultPeriod(false);
  const list = Array.isArray(pd.expenses) ? [...pd.expenses] : [];
  const norm = (s) => String(s || '').trim().toLowerCase();
  const idx = list.findIndex(
    (e) => e.linkedDebtId === card.id || norm(e.name) === norm(card.name)
  );

  if (action === 'remove') {
    if (idx < 0) {
      return { nextPeriodData: pd, actionTaken: 'unchanged', amount: 0 };
    }
    list.splice(idx, 1);
    return {
      nextPeriodData: { ...pd, expenses: list },
      actionTaken: 'removed',
      amount: 0,
    };
  }

  const billing = resolveCardBillingAmount(card, installmentPlans);
  const liveAmt = billing.resolvedAmount;

  if (idx >= 0) {
    const cur = list[idx];
    const prevBudget = Math.max(0, Number(cur.budget) || 0);
    const prevActual = Math.max(0, Number(cur.amount) || 0);
    const shouldMatchActual = prevActual === prevBudget || prevActual === 0;
    list[idx] = {
      ...cur,
      name: cur.name || card.name,
      budget: liveAmt,
      amount: shouldMatchActual ? liveAmt : prevActual,
      linkedDebtId: card.id,
      billingMode: billing.mode,
    };
    return {
      nextPeriodData: { ...pd, expenses: list },
      actionTaken: 'updated',
      amount: liveAmt,
    };
  }

  list.push({
    name: card.name,
    budget: liveAmt,
    amount: liveAmt,
    done: false,
    linkedDebtId: card.id,
    billingMode: billing.mode,
  });

  return {
    nextPeriodData: { ...pd, expenses: list },
    actionTaken: 'added',
    amount: liveAmt,
  };
}

export function reorderArray(list, fromIdx, toIdx) {
  if (!Array.isArray(list) || list.length <= 1) return Array.isArray(list) ? list : [];
  if (
    !Number.isInteger(fromIdx) ||
    !Number.isInteger(toIdx) ||
    fromIdx < 0 ||
    toIdx < 0 ||
    fromIdx >= list.length ||
    toIdx >= list.length ||
    fromIdx === toIdx
  ) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function reorderById(list, sourceId, targetId, idKey = 'id') {
  if (!Array.isArray(list) || list.length <= 1 || !sourceId || !targetId || sourceId === targetId) {
    return Array.isArray(list) ? list : [];
  }
  const fromIdx = list.findIndex((item) => item?.[idKey] === sourceId);
  const toIdx = list.findIndex((item) => item?.[idKey] === targetId);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return list;
  return reorderArray(list, fromIdx, toIdx);
}

export function moveItemByStep(list, index, delta) {
  if (!Array.isArray(list) || list.length <= 1) return Array.isArray(list) ? list : [];
  const step = Number(delta) || 0;
  if (!Number.isInteger(index) || step === 0) return list;
  const targetIdx = index + step;
  if (targetIdx < 0 || targetIdx >= list.length) return list;
  return reorderArray(list, index, targetIdx);
}

export function computeOffsetSplitPreview({
  budget = 0,
  actual = 0,
  prevOffsetAmount = 0,
  prevOrigActual = null,
  enteredOffset = 0,
} = {}) {
  const cleanBudget = Math.max(0, Number(budget) || 0);
  const cleanActual = Math.max(0, Number(actual) || 0);
  const cleanPrevOffset = Math.max(0, Number(prevOffsetAmount) || 0);
  const billCap = Math.max(cleanBudget, cleanActual);
  const baseSalaryPortion =
    prevOrigActual !== null && prevOrigActual !== undefined
      ? Math.max(0, Number(prevOrigActual) || 0)
      : Math.max(0, cleanActual - cleanPrevOffset);
  const remainingGap = Math.max(0, billCap - baseSalaryPortion);
  const rawOffset = Math.max(0, Number(enteredOffset) || 0);
  const clampedOffset = billCap > 0 ? Math.min(billCap, rawOffset) : rawOffset;
  const nextActual =
    billCap > 0 ? Math.min(billCap, baseSalaryPortion + clampedOffset) : clampedOffset;
  const nextSalaryPortion = Math.max(0, nextActual - clampedOffset);
  const stillLeft = Math.max(0, billCap - nextActual);
  const defaultOffset = remainingGap > 0 ? remainingGap : billCap;

  return {
    billCap,
    baseSalaryPortion,
    remainingGap,
    hasRemainingGap: remainingGap > 0 && baseSalaryPortion > 0,
    clampedOffset,
    nextActual,
    nextSalaryPortion,
    stillLeft,
    isFullyCovered: billCap > 0 && stillLeft === 0,
    defaultOffset,
  };
}

// ─── SEASONAL CHRISTMAS EXPENSES & ANALYTICS ENGINE ──────────────────────────

export const CHRISTMAS_CATEGORIES = [
  { key: 'gifts', label: 'Gifts', shortLabel: 'Gifts', color: 'var(--chart-1)' },
  { key: 'food', label: 'Noche Buena / Food', shortLabel: 'Food', color: 'var(--chart-2)' },
  { key: 'aguinaldo', label: 'Aguinaldo / Cash Gifts', shortLabel: 'Aguinaldo', color: 'var(--chart-3)' },
  { key: 'travel', label: 'Travel & Gatherings', shortLabel: 'Travel', color: 'var(--chart-4)' },
  { key: 'decor', label: 'Decor & Misc', shortLabel: 'Decor', color: 'var(--chart-5)' },
  { key: 'other', label: 'Other Holiday Expenses', shortLabel: 'Other', color: 'var(--chart-6)' },
];

export const CHRISTMAS_FUNDING_SOURCES = [
  { key: '13th_month', label: '13th Month', shortLabel: '13th Month', color: 'var(--chart-1)' },
  { key: 'other_income', label: 'Other Income', shortLabel: 'Other Income', color: 'var(--chart-2)' },
  { key: 'credit_card', label: 'Credit Card', shortLabel: 'Credit Card', color: 'var(--chart-5)' },
  { key: 'account', label: 'Bank Account', shortLabel: 'Bank Account', color: 'var(--chart-4)' },
  { key: 'mixed', label: 'Mixed Split', shortLabel: 'Mixed Split', color: 'var(--chart-3)' },
];

export function getChristmasCategoryMeta(key) {
  return CHRISTMAS_CATEGORIES.find((c) => c.key === key) || CHRISTMAS_CATEGORIES[0];
}

export function getChristmasCategoryDisplayLabel(itemOrKey, customLabel = '') {
  const isObj = itemOrKey && typeof itemOrKey === 'object';
  const catKey = isObj ? itemOrKey.category : itemOrKey;
  const rawCustom = isObj ? (itemOrKey.customCategoryLabel ?? customLabel) : customLabel;
  const meta = getChristmasCategoryMeta(catKey);
  const trimmed = String(rawCustom || '').trim();
  if (meta.key === 'other' && trimmed) {
    return `${meta.shortLabel} · ${trimmed}`;
  }
  return meta.shortLabel;
}

export function getChristmasFundingMeta(key) {
  return CHRISTMAS_FUNDING_SOURCES.find((f) => f.key === key) || CHRISTMAS_FUNDING_SOURCES[0];
}

export function isChristmasSeasonEnabled(budgetData = {}) {
  if (typeof budgetData?.seasonalConfig?.christmasEnabled === 'boolean') {
    return budgetData.seasonalConfig.christmasEnabled;
  }
  return true;
}

export function evaluateBudgetLimitStatus(spent = 0, limit = 0, warningThresholdPct = 80) {
  const cleanSpent = Math.max(0, Number(spent) || 0);
  const cleanLimit = Math.max(0, Number(limit) || 0);
  const threshold = Math.min(99, Math.max(1, Math.round(Number(warningThresholdPct) || 80)));

  if (cleanLimit <= 0) {
    return {
      limit: 0,
      spent: cleanSpent,
      remaining: 0,
      overBy: 0,
      usedPct: 0,
      barPct: 0,
      warningThresholdPct: threshold,
      status: 'none',
      statusLabel: 'No limit set',
    };
  }

  const usedPct = (cleanSpent / cleanLimit) * 100;
  const barPct = Math.min(100, usedPct);
  const remaining = Math.max(0, cleanLimit - cleanSpent);
  const overBy = Math.max(0, cleanSpent - cleanLimit);
  const status =
    cleanSpent > cleanLimit
      ? 'over_limit'
      : usedPct >= threshold
        ? 'near_limit'
        : 'on_track';
  const statusLabel =
    status === 'over_limit'
      ? 'Over Limit'
      : status === 'near_limit'
        ? 'Near Limit'
        : 'On Track';

  return {
    limit: cleanLimit,
    spent: cleanSpent,
    remaining,
    overBy,
    usedPct,
    barPct,
    warningThresholdPct: threshold,
    status,
    statusLabel,
  };
}

export function getChristmasYearConfig(budgetData = {}, year) {
  const yrKey = String(year);
  const raw = budgetData?.christmasConfig?.[yrKey] || budgetData?.christmasConfig?.[year] || {};

  const wholeBudgetLimit = Math.max(0, Number(raw.wholeBudgetLimit) || 0);
  const warningThresholdPct = Math.min(
    99,
    Math.max(1, Math.round(Number(raw.warningThresholdPct) || 80))
  );

  // Graceful fallback to legacy per-month budgetCap values if no explicit whole-year limit is configured yet
  let legacyMonthCapSum = 0;
  for (let m = 0; m < 12; m += 1) {
    const mk = makeKey(year, m);
    const cap = Math.max(0, Number(budgetData?.[mk]?.christmas?.budgetCap) || 0);
    if (cap > 0) legacyMonthCapSum += cap;
  }

  const effectiveWholeBudgetLimit = wholeBudgetLimit > 0 ? wholeBudgetLimit : legacyMonthCapSum;
  const isLegacyFallback = wholeBudgetLimit === 0 && legacyMonthCapSum > 0;

  const categoryLimits = {};
  let categoryLimitsSum = 0;
  let configuredCategoryCount = 0;
  CHRISTMAS_CATEGORIES.forEach((c) => {
    const val = Math.max(0, Number(raw?.categoryLimits?.[c.key]) || 0);
    categoryLimits[c.key] = val;
    if (val > 0) {
      categoryLimitsSum += val;
      configuredCategoryCount += 1;
    }
  });

  const validSources = new Set(CHRISTMAS_FUNDING_SOURCES.map((s) => s.key));
  const defaultFundingSource = validSources.has(raw.defaultFundingSource)
    ? raw.defaultFundingSource
    : '13th_month';

  return {
    year: Number(year),
    wholeBudgetLimit,
    legacyMonthCapSum,
    effectiveWholeBudgetLimit,
    isLegacyFallback,
    warningThresholdPct,
    categoryLimits,
    categoryLimitsSum,
    configuredCategoryCount,
    defaultFundingSource,
    updatedAt: raw.updatedAt || null,
  };
}

export function isThirteenthMonthIncomeEntry(item = {}) {
  if (!item) return false;
  if (item.category === 'bonus') return true;
  const txt = `${item.label || ''} ${item.note || ''}`;
  return /13th|christmas|xmas|holiday|year[\s-]?end/i.test(txt);
}

export function getChristmasItemFundingBreakdown(item = {}) {
  const budget = Math.max(0, Number(item.budget) || 0);
  const actual = Math.max(0, Number(item.amount) || 0);
  const rawSource = item.fundingSource;
  const fundingSource =
    rawSource === 'other_income' ||
    rawSource === 'mixed' ||
    rawSource === 'account' ||
    rawSource === 'credit_card'
      ? rawSource
      : '13th_month';

  let thirteenthAmount = 0;
  let otherIncomeAmount = 0;
  let salaryAmount = 0;
  let accountAmount = 0;
  let cardAmount = 0;

  if (fundingSource === '13th_month') {
    thirteenthAmount = actual;
  } else if (fundingSource === 'other_income') {
    otherIncomeAmount = actual;
  } else if (fundingSource === 'account') {
    accountAmount = actual;
  } else if (fundingSource === 'credit_card') {
    cardAmount = actual;
  } else {
    const sp = item.split || {};
    thirteenthAmount = Math.max(0, Number(sp.thirteenthAmount) || 0);
    otherIncomeAmount = Math.max(0, Number(sp.otherIncomeAmount) || 0);
    salaryAmount = Math.max(0, Number(sp.salaryAmount) || 0);
    accountAmount = Math.max(0, Number(sp.accountAmount) || 0);
    cardAmount = Math.max(0, Number(sp.cardAmount) || 0);
    const sum = thirteenthAmount + otherIncomeAmount + salaryAmount + accountAmount + cardAmount;
    if (sum === 0 && actual > 0) {
      thirteenthAmount = actual;
    } else if (sum > 0 && actual > 0 && Math.abs(sum - actual) > 0.01) {
      // Scale proportionally if actual was edited without updating split
      const ratio = actual / sum;
      const buckets = [
        ['thirteenthAmount', thirteenthAmount],
        ['otherIncomeAmount', otherIncomeAmount],
        ['salaryAmount', salaryAmount],
        ['accountAmount', accountAmount],
        ['cardAmount', cardAmount],
      ];
      const lastNonZeroIdx = buckets.reduce((acc, [, v], i) => (v > 0 ? i : acc), 0);
      let running = 0;
      const scaled = {};
      buckets.forEach(([key, val], idx) => {
        if (val <= 0) {
          scaled[key] = 0;
        } else if (idx === lastNonZeroIdx) {
          scaled[key] = Math.max(0, Math.round((actual - running) * 100) / 100);
        } else {
          const next = Math.round(val * ratio * 100) / 100;
          scaled[key] = next;
          running += next;
        }
      });
      thirteenthAmount = scaled.thirteenthAmount;
      otherIncomeAmount = scaled.otherIncomeAmount;
      salaryAmount = scaled.salaryAmount;
      accountAmount = scaled.accountAmount;
      cardAmount = scaled.cardAmount;
    }
  }

  const syncedAccountId = item.sync?.syncedAccountId || item.syncedAccountId || '';
  const syncedAccountAmount = Math.max(
    0,
    Number(item.sync?.syncedAccountAmount ?? item.syncedAccountAmount) || 0
  );
  const isSynced = Boolean(syncedAccountId && syncedAccountAmount > 0);

  const syncedCardId = item.cardSync?.syncedCardId || '';
  const syncedCardAmount = Math.max(0, Number(item.cardSync?.syncedCardAmount) || 0);
  const isCardSynced = Boolean(syncedCardId && syncedCardAmount > 0);
  const cardBillingCycle =
    item.cardBillingCycle === 'future' || item.cardSync?.billingCycle === 'future'
      ? 'future'
      : 'current';
  const cardBillingMonthKey = item.cardBillingMonthKey || item.cardSync?.billingMonthKey || '';
  const rawBillingPeriod = item.cardBillingPeriod || item.cardSync?.billingPeriod || '';
  const cardBillingPeriod =
    rawBillingPeriod === '5th' || rawBillingPeriod === '20th' ? rawBillingPeriod : '';
  const syncedCardBalanceAmount = Math.max(
    0,
    Number(
      item.cardSync?.syncedCardBalanceAmount ??
        (item.cardSync?.billingCycle === 'future' ? 0 : item.cardSync?.syncedCardAmount)
    ) || 0
  );
  const syncedBudgetMonthKey = item.cardSync?.syncedBudgetMonthKey || '';
  const syncedBudgetPeriod = item.cardSync?.syncedBudgetPeriod || '';
  const syncedBudgetAmount = Math.max(0, Number(item.cardSync?.syncedBudgetAmount) || 0);
  const customCategoryLabel = String(item.customCategoryLabel || '').trim();

  return {
    fundingSource,
    budget,
    actual,
    thirteenthAmount,
    otherIncomeAmount,
    salaryAmount,
    accountAmount,
    cardAmount,
    totalAllocated:
      thirteenthAmount + otherIncomeAmount + salaryAmount + accountAmount + cardAmount,
    accountId: item.accountId || syncedAccountId || '',
    accountName: item.accountName || item.sync?.accountName || '',
    isSynced,
    syncedAccountId,
    syncedAccountAmount,
    txId: item.sync?.txId || item.txId || '',
    cardId: item.cardId || syncedCardId || '',
    cardName: item.cardName || item.cardSync?.cardName || '',
    isCardSynced,
    syncedCardId,
    syncedCardAmount,
    ccTxId: item.cardSync?.ccTxId || '',
    cardBillingCycle,
    cardBillingMonthKey,
    cardBillingPeriod,
    syncedCardBalanceAmount,
    syncedBudgetMonthKey,
    syncedBudgetPeriod,
    syncedBudgetAmount,
    customCategoryLabel,
  };
}

export function getChristmasItemEffectivePlanned(itemOrBudget = 0, actualArg = null) {
  if (itemOrBudget && typeof itemOrBudget === 'object') {
    const b = Math.max(0, Number(itemOrBudget.budget) || 0);
    const a = Math.max(0, Number(itemOrBudget.amount ?? itemOrBudget.actual) || 0);
    return a > 0 ? a : b;
  }
  const b = Math.max(0, Number(itemOrBudget) || 0);
  const a = Math.max(0, Number(actualArg) || 0);
  return a > 0 ? a : b;
}

export function calcMonthChristmasSummary(md = {}) {
  const raw = md?.christmas && typeof md.christmas === 'object' ? md.christmas : {};
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const budgetCap = Math.max(0, Number(raw.budgetCap) || 0);

  const catMap = {};
  CHRISTMAS_CATEGORIES.forEach((c) => {
    catMap[c.key] = { ...c, budget: 0, actual: 0, planned: 0, paid: 0, count: 0 };
  });
  const recMap = new Map();
  const cardMap = new Map();

  let totalBudget = 0;
  let totalActual = 0;
  let totalPlanned = 0;
  let paidActual = 0;
  let unpaidActual = 0;
  let paidCount = 0;
  let unpaidCount = 0;
  let thirteenthSpent = 0;
  let otherIncomeSpent = 0;
  let salarySplitSpent = 0;
  let paidSalarySplitSpent = 0;
  let accountSpent = 0;
  let syncedAccountSpent = 0;
  let cardSpent = 0;
  let syncedCardSpent = 0;

  const items = rawItems.map((it, idx) => {
    const fb = getChristmasItemFundingBreakdown(it);
    const catMeta = getChristmasCategoryMeta(it.category);
    const done = Boolean(it.done);
    const effectivePlanned = getChristmasItemEffectivePlanned(fb.budget, fb.actual);

    totalBudget += fb.budget;
    totalActual += fb.actual;
    totalPlanned += effectivePlanned;
    if (done) {
      paidActual += fb.actual;
      paidCount += 1;
      paidSalarySplitSpent += fb.salaryAmount;
    } else {
      unpaidActual += fb.actual;
      unpaidCount += 1;
    }

    thirteenthSpent += fb.thirteenthAmount;
    otherIncomeSpent += fb.otherIncomeAmount;
    salarySplitSpent += fb.salaryAmount;
    accountSpent += fb.accountAmount;
    if (fb.isSynced) syncedAccountSpent += fb.syncedAccountAmount;

    cardSpent += fb.cardAmount;
    if (fb.isCardSynced) syncedCardSpent += fb.syncedCardAmount;

    if (fb.cardAmount > 0 || fb.fundingSource === 'credit_card') {
      const cName = fb.cardName || 'Unassigned Credit Card';
      const cKey = fb.cardId || cName.toLowerCase();
      const prev = cardMap.get(cKey) || {
        cardId: fb.cardId || '',
        cardName: cName,
        amount: 0,
        count: 0,
        paidCount: 0,
        syncedAmount: 0,
        syncedCount: 0,
      };
      prev.amount += fb.cardAmount;
      prev.count += 1;
      if (done) prev.paidCount += 1;
      if (fb.isCardSynced) {
        prev.syncedAmount += fb.syncedCardAmount;
        prev.syncedCount += 1;
      }
      cardMap.set(cKey, prev);
    }

    const bucket = catMap[catMeta.key];
    bucket.budget += fb.budget;
    bucket.actual += fb.actual;
    bucket.planned += effectivePlanned;
    if (done) bucket.paid += fb.actual;
    bucket.count += 1;

    const recName = String(it.recipient || '').trim();
    if (recName) {
      const key = recName.toLowerCase();
      const prev = recMap.get(key) || { recipient: recName, actual: 0, budget: 0, count: 0, paidCount: 0 };
      prev.actual += fb.actual;
      prev.budget += fb.budget;
      prev.count += 1;
      if (done) prev.paidCount += 1;
      recMap.set(key, prev);
    }

    return {
      ...it,
      id: it.id || `xmas-${idx}`,
      name: String(it.name || 'Christmas Item').trim(),
      category: catMeta.key,
      customCategoryLabel: fb.customCategoryLabel,
      recipient: recName,
      budget: fb.budget,
      amount: fb.actual,
      effectivePlanned,
      done,
      fundingSource: fb.fundingSource,
      breakdown: fb,
    };
  });

  const byCategory = CHRISTMAS_CATEGORIES.map((c) => {
    const b = catMap[c.key];
    return {
      ...b,
      unpaidPlanned: Math.max(0, b.planned - b.actual),
      sharePct: totalActual > 0 ? (b.actual / totalActual) * 100 : 0,
      plannedSharePct: totalPlanned > 0 ? (b.planned / totalPlanned) * 100 : 0,
    };
  });

  const byFunding = [
    { key: '13th_month', label: '13th Month', value: thirteenthSpent, color: 'var(--chart-1)' },
    { key: 'other_income', label: 'Other Income', value: otherIncomeSpent, color: 'var(--chart-2)' },
    { key: 'credit_card', label: 'Credit Card', value: cardSpent, color: 'var(--chart-5)' },
    { key: 'account', label: 'Bank Account', value: accountSpent, color: 'var(--chart-4)' },
    { key: 'salary_split', label: 'Salary Split', value: salarySplitSpent, color: 'var(--chart-3)' },
  ].map((f) => ({
    ...f,
    sharePct: totalActual > 0 ? (f.value / totalActual) * 100 : 0,
  }));

  const byRecipient = [...recMap.values()].sort((a, b) => b.actual - a.actual || b.budget - a.budget);
  const byCard = [...cardMap.values()]
    .sort((a, b) => b.amount - a.amount || b.count - a.count)
    .map((c) => ({
      ...c,
      shareOfCardPct: cardSpent > 0 ? (c.amount / cardSpent) * 100 : 0,
      shareOfTotalPct: totalActual > 0 ? (c.amount / totalActual) * 100 : 0,
    }));

  return {
    items,
    budgetCap,
    count: items.length,
    paidCount,
    unpaidCount,
    totalBudget,
    totalActual,
    totalPlanned,
    unpaidPlanned: Math.max(0, totalPlanned - totalActual),
    paidActual,
    unpaidActual,
    variance: totalBudget - totalActual,
    thirteenthSpent,
    otherIncomeSpent,
    salarySplitSpent,
    paidSalarySplitSpent,
    accountSpent,
    syncedAccountSpent,
    cardSpent,
    syncedCardSpent,
    byCategory,
    byFunding,
    byRecipient,
    byCard,
  };
}

export function calcHolidayIncomePools(budgetData = {}, year, monthIdx = null) {
  const keys =
    monthIdx !== null && monthIdx !== undefined
      ? [makeKey(year, monthIdx)]
      : getMonthKeys(budgetData).filter((k) => parseKey(k).year === year);

  let thirteenthPool = 0;
  let thirteenthCount = 0;
  let otherIncomePool = 0;
  let otherIncomeCount = 0;
  const thirteenthItems = [];
  const otherItems = [];

  keys.forEach((mk) => {
    const md = budgetData?.[mk];
    if (!md) return;
    ['5th', '20th'].forEach((pKey) => {
      const ex = getExtraIncomeSummary(md[pKey]);
      ex.items.forEach((item) => {
        const entry = { ...item, monthKey: mk, periodKey: pKey };
        if (isThirteenthMonthIncomeEntry(item)) {
          thirteenthPool += item.amount;
          thirteenthCount += 1;
          thirteenthItems.push(entry);
        } else {
          otherIncomePool += item.amount;
          otherIncomeCount += 1;
          otherItems.push(entry);
        }
      });
    });
  });

  return {
    thirteenthPool,
    thirteenthCount,
    otherIncomePool,
    otherIncomeCount,
    totalHolidayPool: thirteenthPool + otherIncomePool,
    thirteenthItems,
    otherItems,
  };
}

export function calcChristmasYearAnalytics(budgetData = {}, selectedYear) {
  const allMonthKeys = getMonthKeys(budgetData);
  const yearSet = new Set([selectedYear]);
  allMonthKeys.forEach((k) => {
    const { year: y } = parseKey(k);
    if (Number.isFinite(y)) yearSet.add(y);
  });
  Object.keys(budgetData?.christmasConfig || {}).forEach((k) => {
    const y = Number(k);
    if (Number.isFinite(y) && y > 2000) yearSet.add(y);
  });
  const availableYears = [...yearSet].sort((a, b) => b - a);

  const summarizeYear = (yr) => {
    const config = getChristmasYearConfig(budgetData, yr);
    const catMap = {};
    CHRISTMAS_CATEGORIES.forEach((c) => {
      catMap[c.key] = { ...c, budget: 0, actual: 0, planned: 0, paid: 0, count: 0 };
    });
    const recMap = new Map();
    const cardMap = new Map();
    const monthlyBreakdown = [];
    const allItems = [];

    let totalBudget = 0;
    let totalActual = 0;
    let totalPlanned = 0;
    let paidActual = 0;
    let unpaidActual = 0;
    let itemCount = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    let budgetCap = 0;
    let thirteenthSpent = 0;
    let otherIncomeSpent = 0;
    let salarySplitSpent = 0;
    let accountSpent = 0;
    let cardSpent = 0;
    let syncedCardSpent = 0;

    for (let m = 0; m < 12; m += 1) {
      const mk = makeKey(yr, m);
      const md = budgetData?.[mk];
      const summary = calcMonthChristmasSummary(md);
      if (summary.budgetCap > 0) budgetCap += summary.budgetCap;
      if (summary.count > 0 || m >= 9) {
        monthlyBreakdown.push({
          monthIdx: m,
          monthKey: mk,
          label: (MONTH_NAMES[m] || '').slice(0, 3),
          budget: summary.totalBudget,
          actual: summary.totalActual,
          planned: summary.totalPlanned,
          count: summary.count,
        });
      }
      if (summary.count === 0) continue;

      totalBudget += summary.totalBudget;
      totalActual += summary.totalActual;
      totalPlanned += summary.totalPlanned;
      paidActual += summary.paidActual;
      unpaidActual += summary.unpaidActual;
      itemCount += summary.count;
      paidCount += summary.paidCount;
      unpaidCount += summary.unpaidCount;
      thirteenthSpent += summary.thirteenthSpent;
      otherIncomeSpent += summary.otherIncomeSpent;
      salarySplitSpent += summary.salarySplitSpent;
      accountSpent += summary.accountSpent;
      cardSpent += summary.cardSpent;
      syncedCardSpent += summary.syncedCardSpent;

      summary.byCategory.forEach((c) => {
        catMap[c.key].budget += c.budget;
        catMap[c.key].actual += c.actual;
        catMap[c.key].planned += c.planned;
        catMap[c.key].paid += c.paid;
        catMap[c.key].count += c.count;
      });

      summary.byRecipient.forEach((r) => {
        const key = r.recipient.toLowerCase();
        const prev = recMap.get(key) || {
          recipient: r.recipient,
          actual: 0,
          budget: 0,
          count: 0,
          paidCount: 0,
        };
        prev.actual += r.actual;
        prev.budget += r.budget;
        prev.count += r.count;
        prev.paidCount += r.paidCount;
        recMap.set(key, prev);
      });

      summary.byCard.forEach((c) => {
        const key = c.cardId || c.cardName.toLowerCase();
        const prev = cardMap.get(key) || {
          cardId: c.cardId || '',
          cardName: c.cardName,
          amount: 0,
          count: 0,
          paidCount: 0,
          syncedAmount: 0,
          syncedCount: 0,
        };
        prev.amount += c.amount;
        prev.count += c.count;
        prev.paidCount += c.paidCount;
        prev.syncedAmount += c.syncedAmount;
        prev.syncedCount += c.syncedCount;
        cardMap.set(key, prev);
      });

      summary.items.forEach((it) => {
        allItems.push({
          ...it,
          monthKey: mk,
          monthIdx: m,
          monthLabel: `${(MONTH_NAMES[m] || '').slice(0, 3)} ${yr}`,
        });
      });
    }

    const pools = calcHolidayIncomePools(budgetData, yr, null);
    const thirteenthRemaining = pools.thirteenthPool - thirteenthSpent;
    const thirteenthUsagePct =
      pools.thirteenthPool > 0 ? (thirteenthSpent / pools.thirteenthPool) * 100 : 0;
    const paidPct = totalActual > 0 ? Math.min(100, (paidActual / totalActual) * 100) : 0;

    const unpaidPlanned = Math.max(0, totalPlanned - totalActual);
    const actualLimitStatus = evaluateBudgetLimitStatus(
      totalActual,
      config.effectiveWholeBudgetLimit,
      config.warningThresholdPct
    );
    const plannedLimitStatus = evaluateBudgetLimitStatus(
      totalPlanned,
      config.effectiveWholeBudgetLimit,
      config.warningThresholdPct
    );
    const limitStatus = plannedLimitStatus;

    const byCategory = CHRISTMAS_CATEGORIES.map((c) => {
      const b = catMap[c.key];
      const catLimit = config.categoryLimits[c.key] || 0;
      const catActualStatus = evaluateBudgetLimitStatus(
        b.actual,
        catLimit,
        config.warningThresholdPct
      );
      const catPlannedStatus = evaluateBudgetLimitStatus(
        b.planned,
        catLimit,
        config.warningThresholdPct
      );
      return {
        ...b,
        unpaidPlanned: Math.max(0, b.planned - b.actual),
        sharePct: totalActual > 0 ? (b.actual / totalActual) * 100 : 0,
        plannedSharePct: totalPlanned > 0 ? (b.planned / totalPlanned) * 100 : 0,
        limit: catLimit,
        actualLimitStatus: catActualStatus,
        plannedLimitStatus: catPlannedStatus,
        limitStatus: catPlannedStatus,
      };
    });

    const byFunding = [
      { key: '13th_month', label: '13th Month', value: thirteenthSpent, color: 'var(--chart-1)' },
      { key: 'other_income', label: 'Other Income', value: otherIncomeSpent, color: 'var(--chart-2)' },
      { key: 'credit_card', label: 'Credit Card', value: cardSpent, color: 'var(--chart-5)' },
      { key: 'account', label: 'Bank Account', value: accountSpent, color: 'var(--chart-4)' },
      { key: 'salary_split', label: 'Salary Split', value: salarySplitSpent, color: 'var(--chart-3)' },
    ].map((f) => ({
      ...f,
      sharePct: totalActual > 0 ? (f.value / totalActual) * 100 : 0,
    }));

    const byRecipient = [...recMap.values()].sort((a, b) => b.actual - a.actual || b.budget - a.budget);
    const byCard = [...cardMap.values()]
      .sort((a, b) => b.amount - a.amount || b.count - a.count)
      .map((c) => ({
        ...c,
        shareOfCardPct: cardSpent > 0 ? (c.amount / cardSpent) * 100 : 0,
        shareOfTotalPct: totalActual > 0 ? (c.amount / totalActual) * 100 : 0,
      }));

    return {
      year: yr,
      config,
      limitStatus,
      plannedLimitStatus,
      actualLimitStatus,
      totalBudget,
      totalActual,
      totalPlanned,
      unpaidPlanned,
      paidActual,
      unpaidActual,
      paidPct,
      variance: totalBudget - totalActual,
      budgetCap,
      itemCount,
      paidCount,
      unpaidCount,
      pools,
      thirteenthSpent,
      otherIncomeSpent,
      salarySplitSpent,
      accountSpent,
      cardSpent,
      syncedCardSpent,
      thirteenthRemaining,
      thirteenthUsagePct,
      byCategory,
      byFunding,
      byRecipient,
      byCard,
      monthlyBreakdown,
      allItems,
    };
  };

  const current = summarizeYear(selectedYear);
  const yearComparison = availableYears
    .slice()
    .sort((a, b) => a - b)
    .map((yr) => {
      const yData = yr === selectedYear ? current : summarizeYear(yr);
      return {
        year: yr,
        label: String(yr),
        budget: yData.totalBudget,
        actual: yData.totalActual,
        planned: yData.totalPlanned,
        wholeBudgetLimit: yData.config.effectiveWholeBudgetLimit,
        thirteenthPool: yData.pools.thirteenthPool,
        itemCount: yData.itemCount,
      };
    })
    .filter(
      (row) =>
        row.year === selectedYear ||
        row.actual > 0 ||
        row.budget > 0 ||
        row.thirteenthPool > 0 ||
        row.wholeBudgetLimit > 0
    );

  return {
    availableYears,
    current,
    yearComparison,
  };
}

// ─── CREDIT CARD CURRENT VS. FUTURE STATEMENT ENGINE ─────────────────────────

export function isValidMonthKey(monthKey) {
  return typeof monthKey === 'string' && /^\d{4}-\d{2}$/.test(monthKey.trim());
}

export function getNextMonthKey(monthKey, offsetMonths = 1) {
  const now = new Date();
  let baseYear = now.getFullYear();
  let baseMonthIdx = now.getMonth();
  if (isValidMonthKey(monthKey)) {
    const parsed = parseKey(monthKey.trim());
    if (Number.isFinite(parsed.year) && Number.isFinite(parsed.monthIdx)) {
      baseYear = parsed.year;
      baseMonthIdx = parsed.monthIdx;
    }
  }
  const shifted = new Date(baseYear, baseMonthIdx + (Number(offsetMonths) || 0), 1);
  return makeKey(shifted.getFullYear(), shifted.getMonth());
}

export function formatStatementCutoffLabel(monthKey, periodKey = '') {
  const cleanPeriod = periodKey === '5th' || periodKey === '20th' ? periodKey : '';
  if (isValidMonthKey(monthKey)) {
    const { year, monthIdx } = parseKey(monthKey.trim());
    const shortMon = (MONTH_NAMES[monthIdx] || 'Jan').slice(0, 3);
    return cleanPeriod ? `${shortMon} ${year} · ${cleanPeriod}` : `${shortMon} ${year}`;
  }
  return cleanPeriod ? `${cleanPeriod} Cutoff` : 'Current Statement';
}

export function buildStatementCutoffPresets(card = {}, referenceMonthKey = '') {
  const now = new Date();
  const refKey = isValidMonthKey(referenceMonthKey)
    ? referenceMonthKey.trim()
    : makeKey(now.getFullYear(), now.getMonth());
  const nextMonthKey = getNextMonthKey(refKey, 1);
  const plan = getCardBudgetPlan(card);
  const defaultPeriod = plan.periodKey === '5th' ? '5th' : '20th';

  return [
    {
      key: 'current',
      billingCycle: 'current',
      billingMonthKey: refKey,
      billingPeriod: defaultPeriod,
      shortLabel: `Current (${formatStatementCutoffLabel(refKey, defaultPeriod)})`,
      label: formatStatementCutoffLabel(refKey, defaultPeriod),
    },
    {
      key: 'next_5th',
      billingCycle: 'future',
      billingMonthKey: nextMonthKey,
      billingPeriod: '5th',
      shortLabel: formatStatementCutoffLabel(nextMonthKey, '5th'),
      label: formatStatementCutoffLabel(nextMonthKey, '5th'),
    },
    {
      key: 'next_20th',
      billingCycle: 'future',
      billingMonthKey: nextMonthKey,
      billingPeriod: '20th',
      shortLabel: formatStatementCutoffLabel(nextMonthKey, '20th'),
      label: formatStatementCutoffLabel(nextMonthKey, '20th'),
    },
  ];
}

export function normalizeCardStatementTx(tx = {}, fallbackMonthKey = '') {
  const amount = Math.max(0, Number(tx.amount) || 0);
  const billingCycle = tx.billingCycle === 'future' ? 'future' : 'current';
  const inferredMonth =
    typeof tx.date === 'string' && /^\d{4}-\d{2}/.test(tx.date) ? tx.date.slice(0, 7) : '';
  const billingMonthKey = isValidMonthKey(tx.billingMonthKey)
    ? tx.billingMonthKey.trim()
    : isValidMonthKey(inferredMonth)
      ? inferredMonth
      : isValidMonthKey(fallbackMonthKey)
        ? fallbackMonthKey.trim()
        : '';
  const billingPeriod = tx.billingPeriod === '5th' ? '5th' : tx.billingPeriod === '20th' ? '20th' : '20th';
  const type = tx.type || 'charge';
  const isCharge = type !== 'payment';
  const syncedCardBalanceAmount =
    tx.syncedCardBalanceAmount !== undefined && tx.syncedCardBalanceAmount !== null
      ? Math.max(0, Number(tx.syncedCardBalanceAmount) || 0)
      : isCharge && billingCycle === 'current'
        ? amount
        : 0;
  const syncedBudgetAmount = Math.max(0, Number(tx.syncedBudgetAmount) || 0);

  return {
    ...tx,
    amount,
    type,
    isCharge,
    billingCycle,
    billingMonthKey,
    billingPeriod,
    syncToBudget: Boolean(tx.syncToBudget),
    syncedCardBalanceAmount,
    syncedBudgetMonthKey: tx.syncedBudgetMonthKey || '',
    syncedBudgetPeriod: tx.syncedBudgetPeriod || '',
    syncedBudgetAmount,
    statementLabel: formatStatementCutoffLabel(billingMonthKey, billingPeriod),
  };
}

export function computeCardStatementTotals(card = {}, ccHistory = [], installmentPlans = []) {
  const cardId = card?.id || '';
  const normCardName = String(card?.name || '').trim().toLowerCase();
  const currentBalance = Math.max(0, Number(card?.balance) || 0);
  const limit = Math.max(0, Number(card?.limit) || 0);

  let futureUnbilled = 0;
  let futureCount = 0;
  let currentLoggedCharges = 0;
  let currentLoggedCount = 0;
  let earliestFutureSort = null;
  let nextFutureLabel = '';

  (Array.isArray(ccHistory) ? ccHistory : []).forEach((rawTx) => {
    if (!rawTx || rawTx.type === 'payment') return;
    const tx = normalizeCardStatementTx(rawTx);
    const matchesId = Boolean(cardId && tx.cardId && tx.cardId === cardId);
    const matchesName = Boolean(
      !tx.cardId && normCardName && String(tx.cardName || '').trim().toLowerCase() === normCardName
    );
    if (!matchesId && !matchesName) return;

    if (tx.billingCycle === 'future') {
      futureUnbilled += tx.amount;
      futureCount += 1;
      const sortKey = `${tx.billingMonthKey || '9999-99'}-${tx.billingPeriod === '5th' ? '1' : '2'}`;
      if (!earliestFutureSort || sortKey < earliestFutureSort) {
        earliestFutureSort = sortKey;
        nextFutureLabel = tx.statementLabel;
      }
    } else {
      currentLoggedCharges += tx.amount;
      currentLoggedCount += 1;
    }
  });

  let installmentsRemaining = 0;
  (Array.isArray(installmentPlans) ? installmentPlans : []).forEach((plan) => {
    const matchesId = Boolean(cardId && plan.cardId && plan.cardId === cardId);
    const matchesName = Boolean(
      !plan.cardId && normCardName && String(plan.cardName || '').trim().toLowerCase() === normCardName
    );
    if (!matchesId && !matchesName) return;
    const total = Math.max(0, Number(plan.total) || 0);
    const months = Math.max(1, Number(plan.months) || 12);
    const paid = Math.max(0, Number(plan.paidMonths) || 0);
    const monthly = Number(plan.customMonthly) > 0 ? Number(plan.customMonthly) : total / months;
    installmentsRemaining += Math.max(0, total - paid * monthly);
  });

  const effectiveUsed = currentBalance + futureUnbilled + installmentsRemaining;
  const availableCredit = Math.max(0, limit - effectiveUsed);
  const utilizationPct = limit > 0 ? Math.min(100, (effectiveUsed / limit) * 100) : 0;

  return {
    currentBalance,
    futureUnbilled: Math.round(futureUnbilled * 100) / 100,
    futureCount,
    nextFutureLabel,
    currentLoggedCharges: Math.round(currentLoggedCharges * 100) / 100,
    currentLoggedCount,
    installmentsRemaining: Math.round(installmentsRemaining * 100) / 100,
    limit,
    effectiveUsed: Math.round(effectiveUsed * 100) / 100,
    availableCredit: Math.round(availableCredit * 100) / 100,
    utilizationPct,
  };
}

export function calcCreditPortfolioSummary(debts = [], ccHistory = [], installmentPlans = []) {
  const safeDebts = Array.isArray(debts) ? debts : [];
  const safeHistory = Array.isArray(ccHistory) ? ccHistory : [];
  const safePlans = Array.isArray(installmentPlans) ? installmentPlans : [];

  const debtMapById = {};
  safeDebts.forEach((d) => {
    if (d?.id) debtMapById[d.id] = d;
  });

  let totalCurrentBalance = 0;
  let totalFutureUnbilled = 0;
  let totalFutureCount = 0;
  let totalInstallmentsRemaining = 0;
  let totalCreditLimit = 0;
  let totalAvailableCredit = 0;
  let totalMinPayment = 0;
  let nextFutureLabel = '';
  let earliestFutureKey = '';

  const perCard = safeDebts.map((card) => {
    const m = computeCardStatementTotals(card, safeHistory, safePlans);
    totalCurrentBalance += m.currentBalance;
    totalFutureUnbilled += m.futureUnbilled;
    totalFutureCount += m.futureCount;
    totalInstallmentsRemaining += m.installmentsRemaining;
    totalCreditLimit += m.limit;
    totalAvailableCredit += m.availableCredit;
    totalMinPayment += Math.max(0, Number(card?.minPayment) || 0);
    return {
      id: card.id || card.name || `card-${Math.random().toString(36).slice(2, 6)}`,
      name: card.name || 'Credit Card',
      apr: Number(card.apr) || 0,
      minPayment: Math.max(0, Number(card.minPayment) || 0),
      ...m,
    };
  });

  // Group logged card charges by statement cutoff (billingMonthKey + billingPeriod + billingCycle)
  const cutoffGroups = {};
  safeHistory.forEach((rawTx) => {
    if (!rawTx || rawTx.type === 'payment') return;
    const tx = normalizeCardStatementTx(rawTx);
    if (tx.amount <= 0) return;

    const monthKey = tx.billingMonthKey || 'unscheduled';
    const period = tx.billingPeriod || '20th';
    const cycle = tx.billingCycle === 'future' ? 'future' : 'current';
    const groupId = `${monthKey}|${period}|${cycle}`;
    const sortKey = `${monthKey === 'unscheduled' ? '9999-99' : monthKey}-${period === '5th' ? '1' : '2'}-${cycle === 'current' ? '0' : '1'}`;

    if (cycle === 'future' && monthKey !== 'unscheduled') {
      const futureSort = `${monthKey}-${period === '5th' ? '1' : '2'}`;
      if (!earliestFutureKey || futureSort < earliestFutureKey) {
        earliestFutureKey = futureSort;
        nextFutureLabel = tx.statementLabel;
      }
    }

    if (!cutoffGroups[groupId]) {
      cutoffGroups[groupId] = {
        id: groupId,
        sortKey,
        billingCycle: cycle,
        billingMonthKey: monthKey === 'unscheduled' ? '' : monthKey,
        billingPeriod: period,
        statementLabel:
          monthKey === 'unscheduled'
            ? 'Unscheduled Statement'
            : tx.statementLabel,
        totalAmount: 0,
        count: 0,
        syncedBudgetCount: 0,
        cardMap: {},
      };
    }

    const g = cutoffGroups[groupId];
    g.totalAmount += tx.amount;
    g.count += 1;
    if (tx.syncedBudgetAmount > 0 || tx.syncToBudget) {
      g.syncedBudgetCount += 1;
    }
    const cardLabel =
      (tx.cardId && debtMapById[tx.cardId]?.name) ||
      tx.cardName ||
      tx.accountName ||
      'Credit Card';
    if (!g.cardMap[cardLabel]) {
      g.cardMap[cardLabel] = { cardName: cardLabel, amount: 0, count: 0 };
    }
    g.cardMap[cardLabel].amount += tx.amount;
    g.cardMap[cardLabel].count += 1;
  });

  const upcomingStatements = Object.values(cutoffGroups)
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map((g) => ({
      id: g.id,
      billingCycle: g.billingCycle,
      billingMonthKey: g.billingMonthKey,
      billingPeriod: g.billingPeriod,
      statementLabel: g.statementLabel,
      totalAmount: Math.round(g.totalAmount * 100) / 100,
      count: g.count,
      syncedBudgetCount: g.syncedBudgetCount,
      cards: Object.values(g.cardMap).sort((a, b) => b.amount - a.amount),
    }));

  const futureStatements = upcomingStatements.filter((s) => s.billingCycle === 'future');
  const totalEffectiveUsed =
    totalCurrentBalance + totalFutureUnbilled + totalInstallmentsRemaining;
  const utilizationPct =
    totalCreditLimit > 0 ? Math.min(100, (totalEffectiveUsed / totalCreditLimit) * 100) : 0;

  return {
    cardCount: perCard.length,
    perCard,
    totalCurrentBalance: Math.round(totalCurrentBalance * 100) / 100,
    totalFutureUnbilled: Math.round(totalFutureUnbilled * 100) / 100,
    totalFutureCount,
    totalInstallmentsRemaining: Math.round(totalInstallmentsRemaining * 100) / 100,
    totalEffectiveUsed: Math.round(totalEffectiveUsed * 100) / 100,
    totalCreditLimit: Math.round(totalCreditLimit * 100) / 100,
    totalAvailableCredit: Math.round(totalAvailableCredit * 100) / 100,
    totalMinPayment: Math.round(totalMinPayment * 100) / 100,
    utilizationPct,
    nextFutureLabel,
    upcomingStatements,
    futureStatements,
  };
}

export function applyCardChargeDeltaToDebts(debts = [], prevTx = null, nextTx = null) {
  let nextDebts = Array.isArray(debts) ? [...debts] : [];

  if (prevTx && prevTx.cardId) {
    const prevBalDelta = Math.max(
      0,
      Number(
        prevTx.syncedCardBalanceAmount !== undefined && prevTx.syncedCardBalanceAmount !== null
          ? prevTx.syncedCardBalanceAmount
          : prevTx.billingCycle === 'future'
            ? 0
            : prevTx.amount
      ) || 0
    );
    if (prevBalDelta > 0) {
      nextDebts = nextDebts.map((d) =>
        d.id === prevTx.cardId
          ? {
              ...d,
              balance: Math.max(0, Math.round(((Number(d.balance) || 0) - prevBalDelta) * 100) / 100),
            }
          : d
      );
    }
  }

  let nextSyncedCardBalanceAmount = 0;
  if (nextTx && nextTx.cardId) {
    const nextAmt = Math.max(0, Number(nextTx.amount) || 0);
    const isCurrent = nextTx.billingCycle !== 'future';
    if (isCurrent && nextAmt > 0) {
      nextSyncedCardBalanceAmount = nextAmt;
      nextDebts = nextDebts.map((d) =>
        d.id === nextTx.cardId
          ? {
              ...d,
              balance: Math.max(0, Math.round(((Number(d.balance) || 0) + nextAmt) * 100) / 100),
            }
          : d
      );
    }
  }

  return {
    nextDebts,
    syncedCardBalanceAmount: nextSyncedCardBalanceAmount,
  };
}

export function applyCardChargeDeltaToBudget(
  budgetData = {},
  prevTx = null,
  nextTx = null,
  cardMeta = {}
) {
  const norm = (s) => String(s || '').trim().toLowerCase();
  const nextBd = { ...(budgetData || {}) };

  const adjustPeriodCardBill = (monthKey, periodKey, cardId, cardName, delta) => {
    if (
      !isValidMonthKey(monthKey) ||
      (periodKey !== '5th' && periodKey !== '20th') ||
      !Number.isFinite(delta) ||
      delta === 0
    ) {
      return;
    }

    const existingMd = nextBd[monthKey];
    if (!existingMd && delta < 0) return;

    const md = existingMd ? { ...existingMd } : makeDefaultMonthData(false);
    const pd = md[periodKey] ? { ...md[periodKey] } : makeDefaultPeriod(false);
    const expenses = Array.isArray(pd.expenses) ? pd.expenses.map((e) => ({ ...e })) : [];

    const idx = expenses.findIndex(
      (e) =>
        (cardId && e.linkedDebtId === cardId) ||
        (cardName && norm(e.name) === norm(cardName))
    );

    if (idx >= 0) {
      const cur = expenses[idx];
      const prevBudget = Math.max(0, Number(cur.budget) || 0);
      const prevActual = Math.max(0, Number(cur.amount) || 0);
      const prevScheduled = Math.max(0, Number(cur.scheduledChargesTotal) || 0);
      const nextBudget = Math.max(0, Math.round((prevBudget + delta) * 100) / 100);
      const nextScheduled = Math.max(0, Math.round((prevScheduled + delta) * 100) / 100);
      const shouldTrackActual = !cur.done && (prevActual === prevBudget || prevActual === 0);

      if (cur.autoScheduledCardRow && !cur.done && nextBudget === 0 && delta < 0) {
        expenses.splice(idx, 1);
      } else {
        expenses[idx] = {
          ...cur,
          linkedDebtId: cur.linkedDebtId || cardId || '',
          budget: nextBudget,
          amount: shouldTrackActual ? nextBudget : prevActual,
          scheduledChargesTotal: nextScheduled,
        };
      }
    } else if (delta > 0) {
      const cleanDelta = Math.round(delta * 100) / 100;
      expenses.push({
        name: cardName || cardMeta?.name || 'Credit Card',
        budget: cleanDelta,
        amount: cleanDelta,
        done: false,
        linkedDebtId: cardId || '',
        billingMode: 'statement',
        scheduledChargesTotal: cleanDelta,
        autoScheduledCardRow: true,
      });
    }

    md[periodKey] = {
      ...pd,
      expenses,
    };
    nextBd[monthKey] = md;
  };

  if (prevTx && Number(prevTx.syncedBudgetAmount) > 0) {
    adjustPeriodCardBill(
      prevTx.syncedBudgetMonthKey,
      prevTx.syncedBudgetPeriod,
      prevTx.cardId,
      prevTx.cardName || cardMeta?.name || '',
      -Math.abs(Number(prevTx.syncedBudgetAmount) || 0)
    );
  }

  let syncedBudgetMonthKey = '';
  let syncedBudgetPeriod = '';
  let syncedBudgetAmount = 0;

  if (
    nextTx &&
    nextTx.syncToBudget &&
    Number(nextTx.amount) > 0 &&
    isValidMonthKey(nextTx.billingMonthKey) &&
    (nextTx.billingPeriod === '5th' || nextTx.billingPeriod === '20th')
  ) {
    const cleanAmt = Math.round(Math.max(0, Number(nextTx.amount) || 0) * 100) / 100;
    adjustPeriodCardBill(
      nextTx.billingMonthKey,
      nextTx.billingPeriod,
      nextTx.cardId,
      nextTx.cardName || cardMeta?.name || '',
      cleanAmt
    );
    syncedBudgetMonthKey = nextTx.billingMonthKey;
    syncedBudgetPeriod = nextTx.billingPeriod;
    syncedBudgetAmount = cleanAmt;
  }

  return {
    nextBudgetData: nextBd,
    syncedBudgetMonthKey,
    syncedBudgetPeriod,
    syncedBudgetAmount,
  };
}

export const MOBILE_DEFAULT_BREAKPOINT = 768;

export function resolveDefaultHomeTab({
  width,
  isAdmin = false,
  role = 'user',
  isSuperAdmin = false,
  canAccessAccountDashboard = true,
} = {}) {
  const numericWidth = Number(width);
  const isMobileViewport =
    Number.isFinite(numericWidth) && numericWidth > 0 && numericWidth < MOBILE_DEFAULT_BREAKPOINT;
  const isEffectiveAdmin = Boolean(isAdmin || role === 'admin' || isSuperAdmin);

  if (isMobileViewport && !isEffectiveAdmin && canAccessAccountDashboard) {
    return 'account-dashboard';
  }
  return 'dashboard';
}

// ─── CURRENCY INPUT FORMATTING & PARSING (THOUSANDS / MILLIONS + DECIMALS) ──

export function formatCurrencyInputValue(
  raw,
  { maxDecimals = 2, allowNegative = false } = {}
) {
  if (raw === '' || raw === null || raw === undefined) return '';
  const str = String(raw).trim();
  if (!str) return '';

  const isNeg = allowNegative && str.startsWith('-');
  const cleaned = str.replace(/[^0-9.]/g, '');
  if (!cleaned) return isNeg ? '-' : '';

  const dotIdx = cleaned.indexOf('.');
  const hasDot = maxDecimals > 0 && dotIdx !== -1;
  let intRaw = hasDot ? cleaned.slice(0, dotIdx) : cleaned;
  let decRaw = hasDot ? cleaned.slice(dotIdx + 1).replace(/\./g, '') : '';

  if (maxDecimals > 0 && decRaw.length > maxDecimals) {
    decRaw = decRaw.slice(0, maxDecimals);
  }

  // Normalize leading zeros while preserving single "0"
  if (intRaw.length > 1) {
    intRaw = intRaw.replace(/^0+/, '') || '0';
  } else if (intRaw === '' && hasDot) {
    intRaw = '0';
  }

  const formattedInt = intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sign = isNeg ? '-' : '';

  if (hasDot) {
    return `${sign}${formattedInt}.${decRaw}`;
  }
  return `${sign}${formattedInt}`;
}

export function parseCurrencyInputValue(raw, { allowNegative = false } = {}) {
  if (raw === '' || raw === null || raw === undefined) return '';
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return '';
    return !allowNegative && raw < 0 ? 0 : raw;
  }
  const cleaned = String(raw)
    .replace(/[₱,\s]/g, '')
    .trim();
  if (!cleaned || cleaned === '-' || cleaned === '.' || cleaned === '-.') return '';
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return '';
  return !allowNegative && num < 0 ? 0 : num;
}

// ─── PER-ACCOUNT AUDIT & SNAPSHOT BREAKDOWN ANALYTICS ───────────────────────

export function calcPerAccountAuditSummary(accounts = [], balanceHistory = []) {
  const safeAccounts = Array.isArray(accounts) ? accounts : [];
  const safeHistory = Array.isArray(balanceHistory) ? balanceHistory : [];

  const ascHistory = [...safeHistory]
    .filter((h) => h && typeof h.date === 'string' && h.date.trim())
    .sort((a, b) => a.date.localeCompare(b.date));

  const byAccountId = {};
  let totalLive = 0;
  let totalLastAudited = 0;
  let balancedCount = 0;
  let driftedCount = 0;
  let neverAuditedCount = 0;

  const accountSummaries = safeAccounts.map((acc) => {
    const liveBalance = Number(acc.balance) || 0;
    totalLive += liveBalance;

    const pointsAsc = [];
    ascHistory.forEach((snap) => {
      const bals = snap.balances || {};
      if (!Object.prototype.hasOwnProperty.call(bals, acc.id)) return;
      const val = Number(bals[acc.id]);
      if (!Number.isFinite(val)) return;
      const prev = pointsAsc.length > 0 ? pointsAsc[pointsAsc.length - 1] : null;
      const prevBalance = prev ? prev.balance : null;
      const delta = prevBalance !== null ? val - prevBalance : null;
      const deltaPct =
        prevBalance !== null && Math.abs(prevBalance) > 0
          ? ((val - prevBalance) / Math.abs(prevBalance)) * 100
          : null;
      pointsAsc.push({
        date: snap.date,
        label: snap.date.slice(5),
        balance: val,
        prevBalance,
        delta,
        deltaPct,
        note: typeof snap.note === 'string' ? snap.note : '',
      });
    });

    const latest = pointsAsc.length > 0 ? pointsAsc[pointsAsc.length - 1] : null;
    const earliest = pointsAsc.length > 0 ? pointsAsc[0] : null;
    const lastAuditedBalance = latest ? latest.balance : null;
    const lastAuditedDate = latest ? latest.date : null;
    const variance = lastAuditedBalance !== null ? liveBalance - lastAuditedBalance : null;
    const lastDelta = latest ? latest.delta : null;
    const allTimeDelta =
      latest && earliest && pointsAsc.length >= 2 ? latest.balance - earliest.balance : null;

    if (lastAuditedBalance !== null) {
      totalLastAudited += lastAuditedBalance;
    }

    let status = 'never';
    if (variance === null) {
      status = 'never';
      neverAuditedCount += 1;
    } else if (Math.abs(variance) < 0.01) {
      status = 'balanced';
      balancedCount += 1;
    } else if (variance > 0) {
      status = 'higher';
      driftedCount += 1;
    } else {
      status = 'lower';
      driftedCount += 1;
    }

    const summary = {
      id: acc.id,
      name: acc.name || 'Unnamed Account',
      type: acc.type || 'Savings',
      liveBalance,
      lastAuditedBalance,
      lastAuditedDate,
      variance,
      lastDelta,
      allTimeDelta,
      auditCount: pointsAsc.length,
      status,
      chartPoints: pointsAsc,
      historyDesc: [...pointsAsc].reverse(),
    };

    byAccountId[acc.id] = summary;
    return summary;
  });

  return {
    accounts: accountSummaries,
    byAccountId,
    totalLive,
    totalLastAudited,
    totalVariance: totalLive - totalLastAudited,
    balancedCount,
    driftedCount,
    neverAuditedCount,
  };
}

export function calcAuditSnapshotBreakdown(date, accounts = [], balanceHistory = []) {
  if (!date) return null;
  const safeAccounts = Array.isArray(accounts) ? accounts : [];
  const safeHistory = Array.isArray(balanceHistory) ? balanceHistory : [];

  const ascHistory = [...safeHistory]
    .filter((h) => h && typeof h.date === 'string')
    .sort((a, b) => a.date.localeCompare(b.date));

  const idx = ascHistory.findIndex((h) => h.date === date);
  if (idx === -1) return null;

  const snap = ascHistory[idx];
  const prevSnap = idx > 0 ? ascHistory[idx - 1] : null;
  const accMap = new Map(safeAccounts.map((a) => [a.id, a]));
  const bals = snap.balances || {};
  const prevBals = prevSnap?.balances || {};

  const allIds = new Set([...Object.keys(bals), ...Object.keys(prevBals)]);
  const rows = [];
  let total = 0;
  let prevTotal = prevSnap ? 0 : null;

  allIds.forEach((id) => {
    const hasCur = Object.prototype.hasOwnProperty.call(bals, id);
    const hasPrev = prevSnap && Object.prototype.hasOwnProperty.call(prevBals, id);
    const curVal = hasCur ? Number(bals[id]) || 0 : 0;
    const prevVal = hasPrev ? Number(prevBals[id]) || 0 : prevSnap ? 0 : null;
    total += curVal;
    if (prevSnap) prevTotal += prevVal;

    const meta = accMap.get(id);
    const delta = prevVal !== null ? curVal - prevVal : null;
    const deltaPct =
      prevVal !== null && Math.abs(prevVal) > 0
        ? ((curVal - prevVal) / Math.abs(prevVal)) * 100
        : null;

    rows.push({
      accountId: id,
      name: meta?.name || `Archived (${id})`,
      type: meta?.type || 'Account',
      isArchived: !meta,
      balance: curVal,
      prevBalance: prevVal,
      delta,
      deltaPct,
    });
  });

  rows.sort((a, b) => b.balance - a.balance);

  return {
    date: snap.date,
    note: typeof snap.note === 'string' ? snap.note : '',
    total,
    prevDate: prevSnap ? prevSnap.date : null,
    prevTotal,
    totalDelta: prevTotal !== null ? total - prevTotal : null,
    rows,
  };
}

// ─── RECEIVABLES & TIME DEPOSIT INTEREST TIMELINE HELPERS ───────────────────

export const RECEIVABLE_CATEGORIES = [
  { id: 'bonus', label: 'Bonus', shortLabel: 'Bonus' },
  { id: 'time_deposit', label: 'Time Deposit Interest', shortLabel: 'TD Interest' },
  { id: 'other', label: 'Other Payout', shortLabel: 'Other' },
];

export function calcTimeDepositInterest({
  principal = 0,
  annualRatePct = 0,
  termDays = 30,
  applyWithholdingTax = true,
  taxRatePct = 20,
} = {}) {
  const p = Math.max(0, Number(principal) || 0);
  const r = Math.max(0, Number(annualRatePct) || 0) / 100;
  const d = Math.max(0, Number(termDays) || 0);
  const grossInterest = Math.round(p * r * (d / 365) * 100) / 100;
  const taxRate = applyWithholdingTax ? Math.max(0, Number(taxRatePct) || 20) / 100 : 0;
  const taxAmount = Math.round(grossInterest * taxRate * 100) / 100;
  const netInterest = Math.round((grossInterest - taxAmount) * 100) / 100;
  return {
    principal: p,
    grossInterest,
    taxAmount,
    netInterest,
    totalMaturity: Math.round((p + netInterest) * 100) / 100,
  };
}

export function calcReceivablesSummary(receivables = [], referenceDate = new Date()) {
  const safeList = Array.isArray(receivables) ? receivables : [];
  const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const todayUtc = Date.UTC(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const curYear = ref.getFullYear();

  const planned = [];
  const received = [];

  let totalExpected = 0;
  let next30DaysTotal = 0;
  let next30DaysCount = 0;
  let overdueTotal = 0;
  let overdueCount = 0;
  let bonusTotal = 0;
  let timeDepositTotal = 0;
  let otherTotal = 0;
  let receivedTotal = 0;
  let receivedYtdTotal = 0;

  const monthBuckets = new Map();

  safeList.forEach((item) => {
    if (!item || typeof item !== 'object') return;
    const amt = Math.max(0, Number(item.amount) || 0);
    const cat =
      item.category === 'bonus' || item.category === 'time_deposit' ? item.category : 'other';
    const isReceived = item.status === 'received';

    if (isReceived) {
      const actualAmt = Math.max(0, Number(item.receivedAmount ?? amt) || 0);
      receivedTotal += actualAmt;
      const rDate = String(item.receivedDate || item.expectedDate || '');
      if (rDate.startsWith(String(curYear))) {
        receivedYtdTotal += actualAmt;
      }
      received.push({ ...item, category: cat, amount: amt, receivedAmount: actualAmt });
      return;
    }

    totalExpected += amt;
    if (cat === 'bonus') bonusTotal += amt;
    else if (cat === 'time_deposit') timeDepositTotal += amt;
    else otherTotal += amt;

    const expDateStr = String(item.expectedDate || '').trim();
    let daysUntil = null;
    let monthKey = 'unscheduled';
    let monthLabel = 'Unscheduled';

    if (/^\d{4}-\d{2}-\d{2}$/.test(expDateStr)) {
      const [yy, mm, dd] = expDateStr.split('-').map(Number);
      const itemUtc = Date.UTC(yy, mm - 1, dd);
      daysUntil = Math.round((itemUtc - todayUtc) / 86400000);
      monthKey = `${yy}-${String(mm).padStart(2, '0')}`;
      monthLabel = displayKey(monthKey);

      if (daysUntil < 0) {
        overdueTotal += amt;
        overdueCount += 1;
      } else if (daysUntil <= 30) {
        next30DaysTotal += amt;
        next30DaysCount += 1;
      }
    }

    const enriched = {
      ...item,
      category: cat,
      amount: amt,
      expectedDate: expDateStr,
      daysUntil,
      monthKey,
      monthLabel,
    };
    planned.push(enriched);

    if (monthKey !== 'unscheduled') {
      if (!monthBuckets.has(monthKey)) {
        monthBuckets.set(monthKey, {
          monthKey,
          label: shortKey(monthKey),
          fullLabel: monthLabel,
          bonus: 0,
          timeDeposit: 0,
          other: 0,
          total: 0,
          items: [],
        });
      }
      const bucket = monthBuckets.get(monthKey);
      if (cat === 'bonus') bucket.bonus += amt;
      else if (cat === 'time_deposit') bucket.timeDeposit += amt;
      else bucket.other += amt;
      bucket.total += amt;
      bucket.items.push(enriched);
    }
  });

  planned.sort((a, b) => {
    const da = a.expectedDate || '9999-99-99';
    const db = b.expectedDate || '9999-99-99';
    return da.localeCompare(db);
  });

  received.sort((a, b) => {
    const da = a.receivedDate || a.expectedDate || '';
    const db = b.receivedDate || b.expectedDate || '';
    return db.localeCompare(da);
  });

  const sortedMonthKeys = [...monthBuckets.keys()].sort((a, b) => a.localeCompare(b));
  const monthlySeries = sortedMonthKeys.map((k) => {
    const b = monthBuckets.get(k);
    return {
      monthKey: b.monthKey,
      label: b.label,
      fullLabel: b.fullLabel,
      bonus: Math.round(b.bonus),
      timeDeposit: Math.round(b.timeDeposit),
      other: Math.round(b.other),
      total: Math.round(b.total),
    };
  });

  const timelineGroups = sortedMonthKeys.map((k) => {
    const b = monthBuckets.get(k);
    return {
      monthKey: b.monthKey,
      label: b.fullLabel,
      total: b.total,
      items: b.items.sort((x, y) => (x.expectedDate || '').localeCompare(y.expectedDate || '')),
    };
  });

  const unscheduledItems = planned.filter((p) => p.monthKey === 'unscheduled');
  if (unscheduledItems.length > 0) {
    timelineGroups.push({
      monthKey: 'unscheduled',
      label: 'Unscheduled Date',
      total: unscheduledItems.reduce((s, i) => s + i.amount, 0),
      items: unscheduledItems,
    });
  }

  const nextPayout =
    planned.find((p) => p.daysUntil !== null && p.daysUntil >= 0) || planned[0] || null;

  return {
    planned,
    received,
    plannedCount: planned.length,
    receivedCount: received.length,
    totalExpected,
    next30DaysTotal,
    next30DaysCount,
    overdueTotal,
    overdueCount,
    bonusTotal,
    timeDepositTotal,
    otherTotal,
    receivedTotal,
    receivedYtdTotal,
    nextPayout,
    monthlySeries,
    timelineGroups,
  };
}

