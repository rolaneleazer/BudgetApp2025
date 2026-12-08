import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const OT_RATES = { weekday: 750, weekend: 680 };
export const TAX_RATE = 0.20;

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

export function calcOT(ot = { weekday: 0, weekend: 0 }) {
  const wd = Number(ot?.weekday) || 0;
  const we = Number(ot?.weekend) || 0;
  const weekdayEarned = wd * OT_RATES.weekday;
  const weekendEarned = we * OT_RATES.weekend;
  const gross = weekdayEarned + weekendEarned;
  const tax = gross * TAX_RATE;
  return { gross, tax, net: gross - tax, weekdayEarned, weekendEarned };
}

export function calcSummary(period = {}) {
  const otCalc = calcOT(period.ot);
  const salary = Number(period.salary) || 0;
  const expenses = Array.isArray(period.expenses) ? period.expenses : [];
  const totalIncome = salary + otCalc.net;
  const totalExpenses = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const totalBudgeted = expenses.reduce((s, e) => s + (Number(e.budget) || 0), 0);
  const paidExpenses = expenses.filter((e) => e.done).reduce((s, e) => s + (Number(e.amount) || 0), 0);
  return {
    otCalc,
    totalIncome,
    totalExpenses,
    totalBudgeted,
    paidExpenses,
    netSavings: totalIncome - totalExpenses,
  };
}

export function calcMonth(md = {}) {
  const p5 = md['5th'] || { salary: 0, ot: { weekday: 0, weekend: 0 }, expenses: [] };
  const p20 = md['20th'] || { salary: 0, ot: { weekday: 0, weekend: 0 }, expenses: [] };
  const s5 = calcSummary(p5);
  const s20 = calcSummary(p20);
  const income = s5.totalIncome + s20.totalIncome;
  const expenses = s5.totalExpenses + s20.totalExpenses;
  const budgeted = s5.totalBudgeted + s20.totalBudgeted;
  const savings = s5.netSavings + s20.netSavings;
  return {
    income,
    expenses,
    budgeted,
    savings,
    s5,
    s20,
    otIncome: s5.otCalc.net + s20.otCalc.net,
    otHours: (Number(p5.ot?.weekday) || 0) + (Number(p5.ot?.weekend) || 0) + (Number(p20.ot?.weekday) || 0) + (Number(p20.ot?.weekend) || 0),
    savingsRate: income > 0 ? (savings / income) * 100 : 0,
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
    ot: { weekday: 0, weekend: 0 },
    expenses: withTemplate ? tpl.map((e) => ({ ...e, done: false })) : [],
  };
}

export function makeDefaultMonthData(withTemplate = false) {
  return {
    '5th': makeDefaultPeriod(withTemplate),
    '20th': makeDefaultPeriod(withTemplate),
  };
}

export function getNextCutoff(year, monthIdx, periodKey) {
  if (periodKey === '5th') {
    const shortMonth = (MONTH_NAMES[monthIdx] || 'Jan').slice(0, 3);
    return {
      year,
      monthIdx,
      monthKey: makeKey(year, monthIdx),
      periodKey: '20th',
      label: `${shortMonth} 20th`,
      fullLabel: `${MONTH_NAMES[monthIdx]} ${year} (20th Payday)`,
    };
  }
  const nextYear = monthIdx === 11 ? year + 1 : year;
  const nextMonthIdx = monthIdx === 11 ? 0 : monthIdx + 1;
  const shortMonth = (MONTH_NAMES[nextMonthIdx] || 'Jan').slice(0, 3);
  return {
    year: nextYear,
    monthIdx: nextMonthIdx,
    monthKey: makeKey(nextYear, nextMonthIdx),
    periodKey: '5th',
    label: `${shortMonth} 5th`,
    fullLabel: `${MONTH_NAMES[nextMonthIdx]} ${nextYear} (5th Payday)`,
  };
}

export function getExpenseBalanceMeta(item = {}) {
  const category = classifyExpense(item.name);
  const budget = Math.max(0, Number(item.budget) || 0);
  const actual = Math.max(0, Number(item.amount) || 0);
  const diff = budget - actual;
  const isDebtOrRevolving =
    category === 'Debt' ||
    Boolean(item.linkedDebtId) ||
    Boolean(item.carryOverFrom) ||
    Boolean(item.carryOverTo);
  const isObligation = isDebtOrRevolving || category === 'Fixed';
  const remaining = isObligation && budget > 0 && actual < budget ? diff : 0;
  const isPartial = isObligation && budget > 0 && actual > 0 && actual < budget;
  const canCarryOver =
    (isDebtOrRevolving && budget > 0 && actual < budget) ||
    (category === 'Fixed' && budget > 0 && actual > 0 && actual < budget);

  return {
    category,
    budget,
    actual,
    diff,
    isDebtOrRevolving,
    isObligation,
    remaining,
    isPartial,
    canCarryOver,
  };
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

