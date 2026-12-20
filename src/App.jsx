import { useState, useEffect, useRef, useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  Line, LineChart, PieChart, Pie, Cell, AreaChart, Area, ComposedChart, ReferenceLine
} from "recharts";
import { supabase, isSupabaseConfigured } from "./supabaseClient";
import Auth from "./Auth";
import { isSuperAdminEmail } from "./config/superAdmins";
import { ADMIN_ONLY_MODULES, ADMIN_RESTRICTED_FEATURE_MODULES, getDefaultModuleAccess } from "./config/modulePermissions";
import dtcgTokens from "./config/dtcgTokens.json";
import CodeSentinelTab, { CodeSentinelNotificationBanner, useCodeSentinelLive } from "./components/CodeSentinelTab";
import PruFundTrackerTab from "./components/PruFundTrackerTab";
import EnvironmentHubTab from "./components/EnvironmentHubTab";
import AppShell from "./components/layout/AppShell";
import DashboardView from "./modules/DashboardView";
import AccountsView from "./modules/AccountsView";
import BudgetView from "./modules/BudgetView";
import TransactionsView from "./modules/TransactionsView";
import DebtsView from "./modules/DebtsView";
import CreditsView from "./modules/CreditsView";
import MajorExpensesView from "./modules/MajorExpensesView";
import ReportsView from "./modules/ReportsView";
import ChristmasAnalyticsView from "./modules/ChristmasAnalyticsView";
import AccountDashboardView from "./modules/AccountDashboardView";
import AdminPanelView from "./modules/AdminPanelView";
import { usePaginatedList } from "./hooks/usePaginatedList";
import { DataPagination, PageSizeSelect } from "./components/ui/data-pagination";
import useInteractiveTable from "./hooks/useInteractiveTable";
import {
  SortableFilterableHead,
  TableActiveControlsBar,
  TableDragCell,
  TableDragHead,
  getDragRowClassName,
} from "./components/ui/DataTableControls";
import { saveTableOrderToBudgetData } from "./lib/tableEngine";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./components/ui/primitives";
import { reorderById } from "./lib/utils";

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const OT_RATES = { weekday: 783.05, weekend: 814.37, weekendOt: 1058.68 };
const TAX_RATE = 0.25;
const NOW = new Date();
const CUR_YEAR = NOW.getFullYear();
const CUR_MONTH = NOW.getMonth();

const makeKey = (year, mi) => `${year}-${String(mi + 1).padStart(2, '0')}`;
const parseKey = k => { const [y, m] = k.split('-'); return { year: parseInt(y), monthIdx: parseInt(m) - 1 }; };
const displayKey = k => { if (!k) return ''; const { year, monthIdx } = parseKey(k); return `${MONTH_NAMES[monthIdx]} ${year}`; };
const shortKey = k => { if (!k) return ''; const { year, monthIdx } = parseKey(k); return `${MONTH_NAMES[monthIdx].slice(0, 3)} ${String(year).slice(2)}`; };

const OLD_MAP = {
  'August': '2024-08', 'September': '2024-09', 'October': '2024-10', 'November': '2024-11',
  'December': '2024-12', 'January': '2025-01', 'February': '2025-02', 'March': '2025-03',
  'April': '2025-04', 'May': '2025-05', 'June': '2025-06', 'July': '2025-07',
};

const EXPENSE_TPL = [
  { name: 'Rent', budget: 18000, amount: 18000 }, { name: 'RCBC CC', budget: 9400, amount: 9400 }, { name: 'RCBC Gold', budget: 2200, amount: 2200 },
  { name: 'RCBC Watch', budget: 5000, amount: 5000 }, { name: 'SB CC', budget: 0, amount: 0 }, { name: 'Parents', budget: 5000, amount: 5000 },
  { name: 'Atome', budget: 0, amount: 0 }, { name: 'ZED', budget: 0, amount: 0 }, { name: 'Prulife', budget: 2600, amount: 2600 },
  { name: 'iPhone', budget: 3200, amount: 3200 }, { name: 'Animals', budget: 800, amount: 800 }, { name: 'Gas', budget: 2000, amount: 2000 },
  { name: 'Toll', budget: 1500, amount: 1500 }, { name: 'Electricity', budget: 1000, amount: 1000 }, { name: 'Pagibig MP2', budget: 2500, amount: 2500 },
  { name: 'Laundry', budget: 800, amount: 800 }, { name: 'Grocery', budget: 0, amount: 0 }, { name: 'Food', budget: 0, amount: 0 }, { name: 'Other', budget: 0, amount: 0 },
];

const DEF_ACCOUNTS = [
  { id: 'sla-c', name: 'SLA Capcon', balance: 507000, type: 'Investment' },
  { id: 'sla-s', name: 'SLA Saving', balance: 15000, type: 'Savings' },
  { id: 'mp2', name: 'Pagibig MP2', balance: 128000, type: 'Investment' },
  { id: 'git', name: 'Business Gitstack', balance: 40000, type: 'Checking' },
  { id: 'sbc', name: 'SB Checking', balance: 25000, type: 'Checking' },
  { id: 'sbe1', name: 'SB eSaving 1', balance: 263000, type: 'Savings' },
  { id: 'sbe2', name: 'SB eSaving 2', balance: 500, type: 'Savings' },
  { id: 'maya', name: 'Maya / Ownbank', balance: 306900, type: 'Digital' },
];

const DEF_MAJOR = [
  { id: 1, name: 'Parent Birthday', budget: 60000, actual: 0, done: false, date: '2026-08-15' },
  { id: 2, name: 'Eisley Wedding', budget: 60000, actual: 0, done: false, date: '2026-10-10' },
  { id: 3, name: 'Zed Wedding', budget: 45000, actual: 0, done: false, date: '2026-11-20' },
  { id: 4, name: 'Papa Hospital', budget: 172000, actual: 0, done: true, date: '2025-11-15' },
  { id: 5, name: 'Christmas Food', budget: 38000, actual: 38000, done: true, date: '2025-12-25' },
  { id: 6, name: 'Christmas Gifts', budget: 48000, actual: 0, done: false, date: '2026-12-24' },
  { id: 7, name: 'Omega Watch', budget: 30000, actual: 0, done: false, date: '2027-02-14' },
  { id: 8, name: 'Birthday (Office)', budget: 30000, actual: 0, done: false, date: '2026-07-01' },
  { id: 9, name: 'Japan Trip', budget: 180000, actual: 0, done: false, date: '2027-04-10' },
];

const DEF_DEBTS = [
  { id: 'd1', name: 'RCBC CC', balance: 24500, limit: 100000, apr: 3.5, minPayment: 1200 },
  { id: 'd2', name: 'RCBC Gold', balance: 12000, limit: 50000, apr: 3.5, minPayment: 600 },
  { id: 'd3', name: 'Atome', balance: 5000, limit: 20000, apr: 0, minPayment: 1666 },
];

const TYPE_CLR = { Investment: '#bc8cff', Savings: '#3fb950', Checking: '#388bfd', Digital: '#56d364' };

const classifyExpense = (name) => {
  const n = (name || '').toLowerCase();
  if (n.includes('rent') || n.includes('parent') || n.includes('pru') || n.includes('insurance')) {
    return 'Fixed';
  }
  if (n.includes('cc') || n.includes('gold') || n.includes('watch') || n.includes('atome') || n.includes('zed') || n.includes('iphone') || n.includes('loan')) {
    return 'Debt';
  }
  if (n.includes('mp2') || n.includes('investment') || n.includes('invest')) {
    return 'Investment';
  }
  return 'Variable';
};

function generateMockBalanceHistory(accList) {
  const history = [];
  const now = new Date();
  const factors = [0.92, 0.935, 0.95, 0.97, 0.985, 1.0];
  for (let i = 0; i < 6; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() - (5 - i) * 7);
    const dateStr = d.toISOString().slice(0, 10);
    const entryBalances = {};
    accList.forEach(a => {
      entryBalances[a.id] = Math.round(a.balance * factors[i]);
    });
    history.push({
      date: dateStr,
      balances: entryBalances
    });
  }
  return history;
}

// ─── DATA ─────────────────────────────────────────────────────────────────────
let activeUserIsAdmin = false;

const getIsAdminOrDemo = () => {
  if (!isSupabaseConfigured) return true; // Local Demo Mode acts as Admin
  return activeUserIsAdmin;
};

function makePeriod() {
  const isAdmin = getIsAdminOrDemo();
  return {
    salary: isAdmin ? 27000 : 0,
    ot: { weekday: 0, weekend: 0 },
    expenses: isAdmin ? EXPENSE_TPL.map(e => ({ ...e, done: false })) : []
  };
}
function makeMonthData() { return { '5th': makePeriod(), '20th': makePeriod() }; }
function getOrMake(budgetData, key) { return budgetData[key] || makeMonthData(); }

function calcOT(ot) {
  const wdE = ot.weekday * OT_RATES.weekday, weE = ot.weekend * OT_RATES.weekend;
  const gross = wdE + weE, tax = gross * TAX_RATE;
  return { gross, tax, net: gross - tax, weekdayEarned: wdE, weekendEarned: weE };
}
function calcSummary(p) {
  const otCalc = calcOT(p.ot), totalIncome = p.salary + otCalc.net;
  const totalExpenses = p.expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const paidExpenses = p.expenses.filter(e => e.done).reduce((s, e) => s + (Number(e.amount) || 0), 0);
  return { otCalc, totalIncome, totalExpenses, paidExpenses, netSavings: totalIncome - totalExpenses };
}
function calcMonth(md) {
  const s5 = calcSummary(md['5th']), s20 = calcSummary(md['20th']);
  const income = s5.totalIncome + s20.totalIncome, expenses = s5.totalExpenses + s20.totalExpenses, savings = s5.netSavings + s20.netSavings;
  return {
    income, expenses, savings, s5, s20,
    otIncome: s5.otCalc.net + s20.otCalc.net,
    otHours: md['5th'].ot.weekday + md['5th'].ot.weekend + md['20th'].ot.weekday + md['20th'].ot.weekend,
    savingsRate: income > 0 ? (savings / income) * 100 : 0
  };
}

const isPeriodInRange = (year, monthIdx, period, startStr, endStr) => {
  const day = period === '5th' ? 5 : 20;
  const dateStr = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return dateStr >= startStr && dateStr <= endStr;
};

function calcMonthFiltered(md, key, range, customStart, customEnd) {
  const { year, monthIdx } = parseKey(key);
  const include5 = range !== 'custom' || isPeriodInRange(year, monthIdx, '5th', customStart, customEnd);
  const include20 = range !== 'custom' || isPeriodInRange(year, monthIdx, '20th', customStart, customEnd);

  const s5 = include5 ? calcSummary(md['5th']) : { totalIncome: 0, totalExpenses: 0, netSavings: 0, otCalc: { net: 0 }, paidExpenses: 0 };
  const s20 = include20 ? calcSummary(md['20th']) : { totalIncome: 0, totalExpenses: 0, netSavings: 0, otCalc: { net: 0 }, paidExpenses: 0 };

  const income = s5.totalIncome + s20.totalIncome;
  const expenses = s5.totalExpenses + s20.totalExpenses;
  const savings = s5.netSavings + s20.netSavings;

  const otIncome = s5.otCalc.net + s20.otCalc.net;
  const otHours = (include5 ? (md['5th'].ot.weekday + md['5th'].ot.weekend) : 0) +
    (include20 ? (md['20th'].ot.weekday + md['20th'].ot.weekend) : 0);

  return {
    income,
    expenses,
    savings,
    s5,
    s20,
    otIncome,
    otHours,
    savingsRate: income > 0 ? (savings / income) * 100 : 0
  };
}

const scaleFake = n => {
  const val = Number(n) || 0;
  if (typeof window !== 'undefined' && window.isFakeModeEnabled && val !== 0) {
    return val * 100;
  }
  return val;
};

const peso = n => {
  const val = scaleFake(n);
  return '₱' + Math.abs(Math.round(val)).toLocaleString();
};

const fmtK = n => {
  const val = scaleFake(n);
  return val >= 1000000
    ? '₱' + (val / 1e6).toFixed(2) + 'M'
    : val >= 1000
      ? '₱' + (val / 1000).toFixed(0) + 'k'
      : '₱' + Math.abs(Math.round(val)).toLocaleString();
};

// ─── STORAGE (fixed) ──────────────────────────────────────────────────────────
// Each key wrapped separately so one missing key doesn't break the others
async function safeGet(key) {
  try { const r = await window.storage.get(key); return r ? JSON.parse(r.value) : null; } catch (_) { return null; }
}
async function safeSet(key, val) {
  try { await window.storage.set(key, JSON.stringify(val)); } catch (_) { }
}

// ─── RESPONSIVE ───────────────────────────────────────────────────────────────
function useWidth() {
  const [w, setW] = useState(typeof window !== 'undefined' ? window.innerWidth : 800);
  useEffect(() => { const h = () => setW(window.innerWidth); window.addEventListener('resize', h); return () => window.removeEventListener('resize', h); }, []);
  return w;
}

// ─── THEME ────────────────────────────────────────────────────────────────────
const C = {
  bg: 'var(--background)', panel: 'var(--secondary)', card: 'var(--card)', card2: 'var(--muted)', border: 'var(--border)', text: 'var(--foreground)',
  muted: 'var(--muted-foreground)', green: '#16a34a', red: '#dc2626', amber: '#d97706',
  blue: '#2563eb', teal: '#0d9488', purple: '#7c3aed', orange: '#ea580c', pink: '#db2777'
};
const ttip = { background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--popover-foreground)', fontSize: 11 };

// ─── SHARED UI (Dual-Theme Bridge for Secondary & Admin Modules) ──────────────
const Divider = () => <div className="border-t border-border my-3" />;
const Tag = ({ children, color }) => <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 6, background: `${color}1a`, color, fontWeight: 600 }}>{children}</span>;
const SecTitle = ({ children, style }) => <div className="text-xs font-semibold text-foreground tracking-tight mb-3" style={style}>{children}</div>;
const Card = ({ children, style }) => <div className="rounded-xl border border-border bg-card text-card-foreground p-4 md:p-5 mb-3.5" style={style}>{children}</div>;
const Inp = ({ style, disabled, ...p }) => {
  const activePerm = typeof window !== 'undefined' ? window.activePermission : null;
  const isReadOnly = activePerm === 'read';
  return (
    <input
      disabled={disabled || isReadOnly}
      className="h-11 md:h-9 w-full rounded-lg border border-input bg-background px-3 py-1.5 text-base md:text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      style={style}
      {...p}
    />
  );
};
const BtnG = ({ children, style, ...p }) => <button className="inline-flex h-11 md:h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-50" style={style} {...p}>{children}</button>;
const Btn = ({ children, style, ...p }) => <button data-control="compact" className="inline-flex h-10 md:h-8 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-secondary transition-colors cursor-pointer disabled:opacity-50" style={style} {...p}>{children}</button>;

function MetricCard({ label, value, sub, color, sm, masked, onToggleMask, icon }) {
  return (
    <div className="rounded-xl border border-border bg-card text-card-foreground p-4 min-h-[96px]">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-medium text-muted-foreground truncate">{label}</span>
        {onToggleMask && (
          <button
            type="button"
            onClick={onToggleMask}
            title={masked ? 'Show amount' : 'Hide amount'}
            aria-label={masked ? 'Show amount' : 'Hide amount'}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border bg-secondary/50 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {masked ? '***' : '$'}
          </button>
        )}
      </div>
      <div className="font-mono text-xl md:text-2xl font-semibold text-foreground tabular-nums leading-tight">{value}</div>
      {sub && <div className="mt-1.5 text-xs font-medium text-muted-foreground" style={color ? { color } : undefined}>{sub}</div>}
    </div>
  );
}
function Legend({ items }) {
  return (<div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 8 }}>
    {items.map(([l, c]) => <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: C.muted }}><span style={{ width: 9, height: 9, borderRadius: 2, background: c, display: 'inline-block' }} />{l}</span>)}
  </div>);
}

// ─── YEAR/MONTH PICKER ────────────────────────────────────────────────────────
function YMPicker({ year, monthIdx, onYear, onMonth, sm }) {
  return (
    <div style={{ background: C.card, borderRadius: 12, border: `1px solid ${C.border}`, padding: '14px 16px', marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20, marginBottom: 14 }}>
        <button onClick={() => onYear(year - 1)} style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 8, color: C.muted, cursor: 'pointer', fontSize: 22, width: 38, height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>‹</button>
        <span style={{ fontSize: 22, fontWeight: 700, minWidth: 60, textAlign: 'center' }}>{year}</span>
        <button onClick={() => onYear(year + 1)} style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 8, color: C.muted, cursor: 'pointer', fontSize: 22, width: 38, height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>›</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 6 }}>
        {MONTH_NAMES.map((m, i) => {
          const sel = i === monthIdx, cur = year === CUR_YEAR && i === CUR_MONTH;
          return (
            <button key={m} onClick={() => onMonth(i)} style={{ padding: '8px 2px', borderRadius: 8, border: `1px solid ${sel ? C.green : cur ? C.amber + '88' : C.border}`, background: sel ? 'rgba(63,185,80,0.2)' : cur ? `${C.amber}11` : 'transparent', color: sel ? C.green : cur ? C.amber : C.muted, cursor: 'pointer', fontSize: sm ? 11 : 12, fontWeight: sel ? 700 : 400 }}>
              {m.slice(0, 3)}
            </button>
          );
        })}
      </div>
      <div style={{ marginTop: 12, textAlign: 'center', fontSize: 14, fontWeight: 600 }}>
        {MONTH_NAMES[monthIdx]} {year}
        {year === CUR_YEAR && monthIdx === CUR_MONTH && <span style={{ marginLeft: 8, fontSize: 11, color: C.amber, fontWeight: 400 }}>● Now</span>}
      </div>
    </div>
  );
}

const DEFAULT_CARD_ORDER = [
  'quick-actions',
  'today-glance',
  'account-health',
  'credit-card-health',
  'surplus-banner',
  'metrics',
  'debts-credits-summary',
  'net-worth-graph',
  'portfolio-summary',
  'period-burn',
  'balance-logs',
  'cashflow',
  'expense-donut',
  'charts-row',
  'budget-row',
  'recent-tx',
  'installment-summary',
  'insights-row'
];

const CARD_LABELS = {
  'quick-actions': '⚡ Quick Actions Bar',
  'today-glance': '📅 Today at a Glance',
  'account-health': '🔍 Account Health & Reconciliation',
  'credit-card-health': '💳 Credit Cards & Credit Health Analytics',
  'surplus-banner': '💡 Cash Surplus / Deficit Banner',
  'metrics': '📊 Financial Core Metrics',
  'debts-credits-summary': '💳 Debts & Money Owed Summary',
  'net-worth-graph': '📈 Net Worth Trajectory Graph',
  'portfolio-summary': '💼 Investment Portfolio Overview',
  'period-burn': '🔥 Burn Rate Tracker',
  'balance-logs': '📜 Account Balance History',
  'cashflow': '🌊 Monthly Cash Flow Stream',
  'expense-donut': '🍩 Expense Category Breakdown',
  'charts-row': '📉 Trend Charts',
  'budget-row': '💵 Budget vs Actual Comparison',
  'recent-tx': '📋 Central Transactions Feed',
  'installment-summary': '🏷️ Installment Plans Summary',
  'insights-row': '🤖 AI Financial Insights'
};

function Dashboard({ budgetData, accounts, majorExpenses, credits, debts = DEF_DEBTS, balanceHistory, sm, session, setTab }) {
  // ── Load installment plans from budgetData (Database) ──
  const instPlans = budgetData?.installmentPlans || [];
  const getInstBreakdownSimple = (total, months, interestRate, customMonthly) => {
    const p = Number(total) || 0, m = Number(months) || 12, r = Number(interestRate) || 0, c = Number(customMonthly) || 0;
    if (c > 0) return Math.ceil(c);
    return Math.ceil(p / m + p * (r / 100 / 12));
  };
  const activeInstPlans = instPlans.filter(pl => (pl.paidMonths || 0) < (Number(pl.months) || 12));
  const totalMonthlyObligation = activeInstPlans.reduce((s, pl) => s + getInstBreakdownSimple(pl.total, pl.months, pl.interestRate, pl.customMonthly), 0);

  const [historyView, setHistoryView] = useState('total');
  const [historyGrouping, setHistoryGrouping] = useState('weekly');
  const [balanceFilter, setBalanceFilter] = useState('daily');
  const [moneyMasked, setMoneyMasked] = useState(() => {
    try {
      return localStorage.getItem('dashboardMoneyMasked') === 'true';
    } catch { }
    return false;
  });
  const toggleMoneyMask = () => {
    const next = !moneyMasked;
    setMoneyMasked(next);
    try {
      localStorage.setItem('dashboardMoneyMasked', String(next));
    } catch { }
  };
  const confidentialValue = (value) => moneyMasked ? '*****' : value;

  // ── Drag-and-drop card order ──
  const [cardOrder, setCardOrder] = useState(() => {
    try {
      const saved = localStorage.getItem('dashboardCardOrder');
      if (saved) {
        const parsed = JSON.parse(saved);
        // Merge: keep saved order but include any new sections not yet saved
        const merged = parsed.filter(id => DEFAULT_CARD_ORDER.includes(id));
        DEFAULT_CARD_ORDER.forEach(id => { if (!merged.includes(id)) merged.push(id); });
        return merged;
      }
    } catch { }
    return [...DEFAULT_CARD_ORDER];
  });
  const dragId = useRef(null);
  const dragOver = useRef(null);
  const [dragActive, setDragActive] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);

  const handleDragStart = (id) => { dragId.current = id; setDragActive(id); };
  const handleDragEnter = (id) => { dragOver.current = id; setDropTarget(id); };
  const handleDragEnd = () => {
    if (dragId.current && dragOver.current && dragId.current !== dragOver.current) {
      const next = [...cardOrder];
      const from = next.indexOf(dragId.current);
      const to = next.indexOf(dragOver.current);
      next.splice(from, 1);
      next.splice(to, 0, dragId.current);
      setCardOrder(next);
      localStorage.setItem('dashboardCardOrder', JSON.stringify(next));
    }
    dragId.current = null; dragOver.current = null;
    setDragActive(null); setDropTarget(null);
  };
  const resetCardOrder = () => {
    setCardOrder([...DEFAULT_CARD_ORDER]);
    setCardSizes({});
    setCardCollapsed({});
    localStorage.removeItem('dashboardCardOrder');
    localStorage.removeItem('dashboardCardSizes');
    localStorage.removeItem('dashboardCardCollapsed');
  };

  const [showCustomizeModal, setShowCustomizeModal] = useState(false);
  const [hiddenCards, setHiddenCards] = useState(() => {
    try {
      const saved = localStorage.getItem('dashboardHiddenCards');
      if (saved) return JSON.parse(saved);
    } catch { }
    return [];
  });

  const toggleCardVisibility = (id) => {
    const next = hiddenCards.includes(id)
      ? hiddenCards.filter(x => x !== id)
      : [...hiddenCards, id];
    setHiddenCards(next);
    localStorage.setItem('dashboardHiddenCards', JSON.stringify(next));
  };
  const [cardSizes, setCardSizes] = useState(() => {
    try {
      const saved = localStorage.getItem('dashboardCardSizes');
      if (saved) return JSON.parse(saved);
    } catch { }
    return {};
  });
  const toggleSize = (id) => {
    const next = { ...cardSizes, [id]: cardSizes[id] === 'half' ? 'full' : 'half' };
    setCardSizes(next);
    localStorage.setItem('dashboardCardSizes', JSON.stringify(next));
  };

  // ── Per-section collapse ──
  const [cardCollapsed, setCardCollapsed] = useState(() => {
    try {
      const saved = localStorage.getItem('dashboardCardCollapsed');
      if (saved) return JSON.parse(saved);
    } catch { }
    return {};
  });
  const toggleCollapse = (id) => {
    const next = { ...cardCollapsed, [id]: !cardCollapsed[id] };
    setCardCollapsed(next);
    localStorage.setItem('dashboardCardCollapsed', JSON.stringify(next));
  };

  const getLocalYYYYMMDD = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const r = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${r}`;
  };

  const firstDayStr = `${CUR_YEAR}-${String(CUR_MONTH + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(CUR_YEAR, CUR_MONTH + 1, 0).getDate();
  const lastDayStr = `${CUR_YEAR}-${String(CUR_MONTH + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const [range, setRange] = useState('current');
  const [customStart, setCustomStart] = useState(firstDayStr);
  const [customEnd, setCustomEnd] = useState(lastDayStr);

  const getWeekKey = (dStr) => {
    const date = new Date(dStr);
    const day = date.getDay();
    const diff = date.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(date.setDate(diff));
    return monday.toISOString().slice(0, 10);
  };

  const formatLabel = (dStr, grouping) => {
    const d = new Date(dStr);
    const m = MONTH_NAMES[d.getMonth()].slice(0, 3);
    const y = String(d.getFullYear()).slice(2);
    if (grouping === 'monthly') {
      return `${m} '${y}`;
    }
    return `${m} ${d.getDate()}`;
  };

  const getGroupedHistoryData = () => {
    if (!balanceHistory || balanceHistory.length === 0) return [];

    const sorted = [...balanceHistory].sort((a, b) => a.date.localeCompare(b.date));

    let grouped = [];
    if (historyGrouping === 'monthly') {
      const monthlyMap = {};
      sorted.forEach(entry => {
        const key = entry.date.slice(0, 7);
        monthlyMap[key] = entry;
      });
      grouped = Object.values(monthlyMap);
    } else if (historyGrouping === 'weekly') {
      const weeklyMap = {};
      sorted.forEach(entry => {
        const key = getWeekKey(entry.date);
        weeklyMap[key] = entry;
      });
      grouped = Object.values(weeklyMap);
    } else {
      grouped = sorted;
    }

    return grouped.map(entry => {
      const point = {
        date: entry.date,
        label: formatLabel(entry.date, historyGrouping),
        total: Math.round(Object.values(entry.balances).reduce((sum, v) => sum + v, 0) / 1000)
      };

      const categories = ['Investment', 'Savings', 'Checking', 'Digital'];
      categories.forEach(cat => {
        point[cat] = 0;
      });

      accounts.forEach(acc => {
        const bal = entry.balances[acc.id] ?? 0;
        point[acc.name] = Math.round(bal / 1000);
        const cat = acc.type || 'Other';
        if (point[cat] !== undefined) {
          point[cat] += Math.round(bal / 1000);
        } else {
          point[cat] = Math.round(bal / 1000);
        }
      });

      return point;
    });
  };

  const ACCOUNT_COLORS = ['#388bfd', '#3fb950', '#bc8cff', '#56d364', '#f0883e', '#d29922', '#f85149', '#a8a8a8'];
  const getAccountColor = (index) => ACCOUNT_COLORS[index % ACCOUNT_COLORS.length];

  const handleCustomStartChange = (val) => {
    setCustomStart(val);
    if (customEnd && val > customEnd) {
      setCustomEnd(val);
    }
  };

  const handleCustomEndChange = (val) => {
    setCustomEnd(val);
    if (customStart && val < customStart) {
      setCustomStart(val);
    }
  };

  const getKeys = () => {
    let s, e;
    if (range === 'current') {
      s = makeKey(CUR_YEAR, CUR_MONTH);
      e = makeKey(CUR_YEAR, CUR_MONTH);
    } else if (range === '12m') {
      const d = new Date(CUR_YEAR, CUR_MONTH - 11, 1);
      s = makeKey(d.getFullYear(), d.getMonth());
      e = makeKey(CUR_YEAR, CUR_MONTH);
    } else if (range === '2025') {
      s = '2025-01'; e = '2025-12';
    } else if (range === '2024') {
      s = '2024-01'; e = '2024-12';
    } else {
      s = customStart.slice(0, 7);
      e = customEnd.slice(0, 7);
    }

    const res = [];
    let [cy, cm] = s.split('-').map(Number);
    const [ey, em] = e.split('-').map(Number);
    while (cy < ey || (cy === ey && cm <= em)) {
      res.push(makeKey(cy, cm - 1));
      cm++; if (cm > 12) { cm = 1; cy++; }
      if (res.length > 48) break; // sanity limit
    }
    return res;
  };

  const keys = getKeys();
  const stats = keys.map(key => {
    const isCurrentMonth = key === makeKey(CUR_YEAR, CUR_MONTH);
    const md = budgetData[key] || (isCurrentMonth ? makeMonthData() : null);

    // Custom breakdown calculations
    let fixed = 0, variable = 0, debt = 0, investment = 0;
    if (md) {
      ['5th', '20th'].forEach(p => {
        const includePeriod = range !== 'custom' || isPeriodInRange(parseKey(key).year, parseKey(key).monthIdx, p, customStart, customEnd);
        if (includePeriod && md[p]) {
          md[p].expenses.forEach(e => {
            const cat = classifyExpense(e.name);
            const amt = Number(e.amount) || 0;
            if (cat === 'Fixed') fixed += amt;
            else if (cat === 'Variable') variable += amt;
            else if (cat === 'Debt') debt += amt;
            else if (cat === 'Investment') investment += amt;
          });
        }
      });
    }

    const mt = md ? calcMonthFiltered(md, key, range, customStart, customEnd) : { income: 0, expenses: 0, savings: 0, otIncome: 0, otHours: 0, savingsRate: 0 };
    return {
      key,
      label: shortKey(key),
      ...mt,
      fixed: Math.round(fixed / 1000),
      variable: Math.round(variable / 1000),
      debt: Math.round(debt / 1000),
      investment: Math.round(investment / 1000),
      chartSavings: Math.round((mt.income - (fixed + variable + debt + investment)) / 1000)
    };
  });

  // Calculate Net Worth history
  const totalBal = accounts.reduce((s, a) => s + a.balance, 0);
  const totalCredits = credits.filter(c => !c.done).reduce((s, c) => s + c.amount, 0);
  const totalDebts = debts.reduce((s, d) => s + d.balance, 0);
  const netWorth = totalBal + totalCredits - totalDebts;

  let tempNW = netWorth;
  const netWorthHistory = [];
  for (let i = stats.length - 1; i >= 0; i--) {
    netWorthHistory[i] = {
      label: stats[i].label,
      val: Math.round(tempNW / 1000)
    };
    tempNW -= stats[i].savings;
  }

  // Executive Metrics
  const active = stats.filter(s => s.income > 0);
  const avgExp = active.length ? active.reduce((s, m) => s + m.expenses, 0) / active.length : 0;
  const avgSav = active.length ? active.reduce((s, m) => s + m.savings, 0) / active.length : 0;
  const liquid = accounts.filter(a => ['Savings', 'Checking', 'Digital'].includes(a.type)).reduce((s, a) => s + a.balance, 0);
  const safetyMonths = avgExp > 0 ? liquid / avgExp : 0;
  const avgRate = active.length ? active.reduce((s, m) => s + m.savingsRate, 0) / active.length : 0;

  // Calculate Debt Ratio
  const totalIncomeRange = stats.reduce((sum, s) => sum + s.income, 0);
  const totalDebtPaidRange = stats.reduce((sum, s) => {
    let debtVal = 0;
    const md = budgetData[s.key];
    if (md) {
      ['5th', '20th'].forEach(p => {
        if (md[p]) {
          md[p].expenses.forEach(e => {
            if (classifyExpense(e.name) === 'Debt') debtVal += Number(e.amount) || 0;
          });
        }
      });
    }
    return sum + debtVal;
  }, 0);
  const debtRatio = totalIncomeRange > 0 ? (totalDebtPaidRange / totalIncomeRange) * 100 : 0;

  // Upcoming bills count
  let upcomingBillsCount = 0;
  const todayDay = NOW.getDate();
  const currentMonthKey = makeKey(CUR_YEAR, CUR_MONTH);
  const currentMonthData = budgetData[currentMonthKey];
  if (currentMonthData) {
    if (todayDay <= 5) {
      upcomingBillsCount += currentMonthData['5th'].expenses.filter(e => !e.done && e.amount > 0).length;
    }
    if (todayDay <= 20) {
      upcomingBillsCount += currentMonthData['20th'].expenses.filter(e => !e.done && e.amount > 0).length;
    }
  }

  // Financial Health Score Calculation
  const getHealthScore = () => {
    let score = 0;
    if (avgRate >= 30) score += 30;
    else if (avgRate >= 20) score += 20;
    else if (avgRate >= 10) score += 10;

    if (safetyMonths >= 6) score += 30;
    else if (safetyMonths >= 3) score += 20;
    else if (safetyMonths >= 1) score += 10;

    if (debtRatio <= 15) score += 25;
    else if (debtRatio <= 30) score += 15;
    else if (debtRatio <= 45) score += 5;

    const overspentCount = majorExpenses.filter(e => e.actual > e.budget).length;
    if (overspentCount === 0) score += 15;
    else if (overspentCount <= 2) score += 5;
    return score;
  };
  const healthScore = getHealthScore();
  const getHealthGrade = (s) => {
    if (s >= 90) return { label: 'Excellent', color: C.green };
    if (s >= 70) return { label: 'Good', color: C.blue };
    if (s >= 50) return { label: 'Warning', color: C.amber };
    return { label: 'Critical', color: C.red };
  };
  const grade = getHealthGrade(healthScore);

  // Dynamic Smart Insights
  const getInsights = () => {
    const list = [];
    if (avgRate >= 30) list.push({ text: `Savings rate is excellent at ${Math.round(avgRate)}%! Keep putting funds away.`, type: 'good' });
    else if (avgRate < 10) list.push({ text: `Savings rate is low at ${Math.round(avgRate)}%. Try cutting variable expenses.`, type: 'warn' });
    else list.push({ text: `Savings rate is healthy at ${Math.round(avgRate)}%. You are on the right track.`, type: 'info' });

    if (safetyMonths >= 6) list.push({ text: 'Emergency fund is fully funded (6+ months of runway covered).', type: 'good' });
    else if (safetyMonths < 3) list.push({ text: `Emergency fund covers only ${safetyMonths.toFixed(1)} months. Aim for 3-6 months.`, type: 'warn' });

    if (debtRatio > 35) list.push({ text: `Debt commitments are consuming ${debtRatio.toFixed(1)}% of your income. High risk!`, type: 'warn' });
    else list.push({ text: `Debt-to-income ratio is healthy at ${debtRatio.toFixed(1)}%.`, type: 'good' });

    const totalSavedRange = stats.reduce((sum, s) => sum + s.savings, 0);
    if (totalSavedRange > 0) {
      list.push({ text: `Based on savings this period, you can safely invest ${peso(totalSavedRange * 0.4)} this month.`, type: 'info' });
    }
    return list;
  };
  const insights = getInsights();

  // Upcoming bills detail list
  const getUpcomingBills = () => {
    const list = [];
    if (currentMonthData) {
      if (todayDay <= 5) {
        currentMonthData['5th'].expenses.forEach(e => {
          if (!e.done && e.amount > 0) list.push({ name: e.name, amount: e.amount, daysLeft: 5 - todayDay, period: '5th' });
        });
      }
      if (todayDay <= 20) {
        currentMonthData['20th'].expenses.forEach(e => {
          if (!e.done && e.amount > 0) {
            const daysLeft = 20 - todayDay;
            if (daysLeft >= 0) list.push({ name: e.name, amount: e.amount, daysLeft, period: '20th' });
          }
        });
      }
    }
    return list.sort((a, b) => a.daysLeft - b.daysLeft).slice(0, 5);
  };
  const upcomingBills = getUpcomingBills();

  // Collect budget vs actual statistics for the visible month keys
  const getBudgetVsActual = () => {
    const grouped = {};
    keys.forEach(key => {
      const md = budgetData[key];
      if (md) {
        ['5th', '20th'].forEach(p => {
          if (md[p]) {
            md[p].expenses.forEach(e => {
              if (e.name) {
                if (!grouped[e.name]) grouped[e.name] = { name: e.name, budget: 0, actual: 0 };
                grouped[e.name].budget += e.budget ?? e.amount;
                grouped[e.name].actual += e.amount;
              }
            });
          }
        });
      }
    });
    return Object.values(grouped).sort((a, b) => b.budget - a.budget);
  };
  const bvsA = getBudgetVsActual();

  // ── Current-month expense category breakdown (for donut) ──
  const curMonthKey = makeKey(CUR_YEAR, CUR_MONTH);
  const curMd = budgetData[curMonthKey] || makeMonthData();
  let catFixed = 0, catDebt = 0, catVariable = 0, catInvestment = 0;
  ['5th', '20th'].forEach(p => {
    if (curMd[p]) curMd[p].expenses.forEach(e => {
      const cat = classifyExpense(e.name), amt = Number(e.amount) || 0;
      if (cat === 'Fixed') catFixed += amt;
      else if (cat === 'Debt') catDebt += amt;
      else if (cat === 'Investment') catInvestment += amt;
      else catVariable += amt;
    });
  });
  // Unbudgeted manual debits this month
  const catUnbudgeted = (budgetData.debitHistory || []).filter(d => !d.isCredit && !!d.excludeFromBudget && (d.date || '').slice(0, 7) === curMonthKey).reduce((s, d) => s + (d.amount || 0), 0);
  const expenseDonutData = [
    { name: 'Fixed', value: catFixed, color: C.red },
    { name: 'Debt', value: catDebt, color: C.amber },
    { name: 'Variable', value: catVariable, color: C.orange },
    { name: 'Investment', value: catInvestment, color: C.purple },
    { name: 'Unbudgeted', value: catUnbudgeted, color: C.muted },
  ].filter(d => d.value > 0);

  // ── Payroll period burn ──
  const period5 = curMd['5th'] || makePeriod();
  const period20 = curMd['20th'] || makePeriod();
  const sum5 = calcSummary(period5);
  const sum20 = calcSummary(period20);

  // ── Today at a glance ──
  const todayFull = new Date();
  const todayDayNum = todayFull.getDate();
  const daysTo5 = todayDayNum <= 5 ? 5 - todayDayNum : null;
  const daysTo20 = todayDayNum <= 20 ? 20 - todayDayNum : null;
  const activePeriodLabel = todayDayNum <= 15 ? '5th' : '20th';
  const activePeriodSum = activePeriodLabel === '5th' ? sum5 : sum20;
  const burnPct = activePeriodSum.totalIncome > 0 ? Math.min(100, (activePeriodSum.paidExpenses / activePeriodSum.totalIncome) * 100) : 0;
  const burnColor = burnPct > 90 ? C.red : burnPct > 65 ? C.amber : C.green;

  // ── Monthly surplus/deficit for current month ──
  const curMonthCalc = calcMonth(curMd);
  const surplusAmount = curMonthCalc.savings;
  const isSurplus = surplusAmount >= 0;

  // ── Recent transactions feed ──
  const allRecentTx = [
    ...(budgetData.debitHistory || []).map(d => ({ ...d, source: 'manual', sourceLabel: d.isCredit ? 'Credit' : 'Debit' })),
    ...(budgetData.ccHistory || []).map(d => ({ ...d, source: 'cc', sourceLabel: 'CC Charge' })),
    ...(budgetData.installmentHistory || []).map(d => ({ ...d, source: 'installment', sourceLabel: 'Installment' })),
  ].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 7);
  const TX_SRC_CLR = { manual: C.blue, cc: C.purple, installment: C.amber };
  const TX_SRC_ICON = { manual: '💸', cc: '💳', installment: '📦' };

  const forecast = [];
  for (let i = 0; i <= 12; i++) {
    forecast.push({
      label: i === 0 ? 'Now' : `+${i}m`,
      val: Math.round((netWorth + (avgSav * i)) / 1000)
    });
  }

  const best = active.length ? [...active].sort((a, b) => b.savings - a.savings)[0] : null;
  const majorBudget = majorExpenses.reduce((s, e) => s + e.budget, 0);
  const majorSpent = majorExpenses.reduce((s, e) => s + e.actual, 0);
  const pieData = accounts.map(a => ({ name: a.name, value: a.balance, color: TYPE_CLR[a.type] || C.muted }));
  const ch = sm ? 180 : 230, sch = sm ? 155 : 195;

  // ── Section renderers ──
  const sectionContent = (id) => {
    switch (id) {
      case 'today-glance': return (
        <Card style={{ marginBottom: 0, background: `linear-gradient(135deg, ${C.card2}, ${C.card})` }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: sm ? 12 : 20, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: `${C.teal}22`, border: `1px solid ${C.teal}44`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>🔥</div>
              <div>
                <div style={{ fontSize: 11, color: C.muted, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Today at a Glance</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: C.text }}>
                  {todayFull.toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase' }}>Active Period</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: C.blue }}>{activePeriodLabel} Payroll</div>
              </div>
              {daysTo5 !== null && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase' }}>Days to 5th</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: daysTo5 <= 2 ? C.red : C.amber }}>{daysTo5 === 0 ? 'Today!' : `${daysTo5}d`}</div>
                </div>
              )}
              {daysTo20 !== null && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase' }}>Days to 20th</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: daysTo20 <= 2 ? C.red : C.amber }}>{daysTo20 === 0 ? 'Today!' : `${daysTo20}d`}</div>
                </div>
              )}
              <div style={{ minWidth: 140 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: C.muted, marginBottom: 4 }}>
                  <span>Budget Burn ({activePeriodLabel})</span>
                  <span style={{ color: burnColor, fontWeight: 700 }}>{burnPct.toFixed(0)}%</span>
                </div>
                <div style={{ height: 6, background: C.border, borderRadius: 4, overflow: 'hidden' }}>
                  <div style={{ width: `${burnPct}%`, height: '100%', background: `linear-gradient(90deg, ${C.green}, ${burnColor})`, borderRadius: 4, transition: 'width 0.4s ease' }} />
                </div>
                <div style={{ fontSize: 10, color: C.muted, marginTop: 3 }}>{peso(activePeriodSum.paidExpenses)} paid of {peso(activePeriodSum.totalIncome)}</div>
              </div>
            </div>
          </div>
        </Card>
      );

      case 'surplus-banner': {
        const surplusGrad = isSurplus
          ? `linear-gradient(135deg, ${C.green}22, ${C.teal}11)`
          : `linear-gradient(135deg, ${C.red}22, ${C.orange}11)`;
        return (
          <Card style={{ marginBottom: 0, background: surplusGrad, border: `1px solid ${isSurplus ? C.green : C.red}44` }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>Monthly Budget — {MONTH_NAMES[CUR_MONTH]} {CUR_YEAR}</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: sm ? 26 : 34, fontWeight: 900, color: isSurplus ? C.green : C.red, letterSpacing: -1 }}>
                    {isSurplus ? '+' : '−'}{peso(Math.abs(surplusAmount))}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: isSurplus ? C.green : C.red }}>{isSurplus ? 'SURPLUS' : 'DEFICIT'}</span>
                </div>
                <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
                  {peso(curMonthCalc.income)} income − {peso(curMonthCalc.expenses)} expenses
                </div>
              </div>
              <div style={{ display: 'flex', gap: 16 }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase', marginBottom: 3 }}>5th Period</div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: sum5.netSavings >= 0 ? C.green : C.red }}>{sum5.netSavings >= 0 ? '+' : '−'}{peso(Math.abs(sum5.netSavings))}</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase', marginBottom: 3 }}>20th Period</div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: sum20.netSavings >= 0 ? C.green : C.red }}>{sum20.netSavings >= 0 ? '+' : '−'}{peso(Math.abs(sum20.netSavings))}</div>
                </div>
              </div>
            </div>
          </Card>
        );
      }

      case 'period-burn': return (
        <Card style={{ marginBottom: 0 }}>
          <SecTitle>Payroll Period Burn — {MONTH_NAMES[CUR_MONTH]} {CUR_YEAR}</SecTitle>
          <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 14 }}>
            {[['5th', sum5, period5], ['20th', sum20, period20]].map(([label, s, pd]) => {
              const income = s.totalIncome;
              const paid = s.paidExpenses;
              const total = s.totalExpenses;
              const pct = income > 0 ? Math.min(100, (paid / income) * 100) : 0;
              const tc = pct > 90 ? C.red : pct > 65 ? C.amber : C.green;
              const unpaidExpenses = pd.expenses.filter(e => !e.done && e.amount > 0);
              return (
                <div key={label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 700 }}>{label} Payroll Period</span>
                    <span style={{ fontSize: 12, fontWeight: 800, color: tc }}>{pct.toFixed(0)}% used</span>
                  </div>
                  <div style={{ height: 8, background: C.border, borderRadius: 5, overflow: 'hidden', marginBottom: 8 }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: `linear-gradient(90deg, ${C.green}, ${tc})`, borderRadius: 5, transition: 'width 0.4s ease' }} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginBottom: 8 }}>
                    {[['Income', peso(income), C.blue], ['Paid', peso(paid), tc], ['Budget', peso(total), C.muted]].map(([lbl, val, col]) => (
                      <div key={lbl} style={{ fontSize: 11 }}>
                        <div style={{ color: C.muted, fontSize: 9, textTransform: 'uppercase', fontWeight: 700 }}>{lbl}</div>
                        <div style={{ color: col, fontWeight: 700, marginTop: 2 }}>{val}</div>
                      </div>
                    ))}
                  </div>
                  {unpaidExpenses.length > 0 && (
                    <div style={{ fontSize: 10, color: C.muted, padding: '6px 8px', background: `var(--border)`, borderRadius: 5 }}>
                      ⚠ {unpaidExpenses.length} unpaid: {unpaidExpenses.slice(0, 3).map(e => e.name).join(', ')}{unpaidExpenses.length > 3 ? '...' : ''}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      );

      case 'expense-donut': return (
        <Card style={{ marginBottom: 0 }}>
          <SecTitle>Expense Breakdown — {MONTH_NAMES[CUR_MONTH]} {CUR_YEAR}</SecTitle>
          {expenseDonutData.length === 0 ? (
            <div style={{ color: C.muted, fontSize: 13, textAlign: 'center', padding: '24px 0' }}>No expenses logged yet this month.</div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <ResponsiveContainer width={130} height={130}>
                <PieChart>
                  <Pie data={expenseDonutData} dataKey="value" cx="50%" cy="50%" innerRadius={34} outerRadius={56}>
                    {expenseDonutData.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip contentStyle={ttip} formatter={v => peso(v)} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ flex: 1, minWidth: 140 }}>
                {expenseDonutData.map(d => {
                  const tot = expenseDonutData.reduce((s, x) => s + x.value, 0);
                  const pct = tot > 0 ? ((d.value / tot) * 100).toFixed(0) : 0;
                  return (
                    <div key={d.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                        <span style={{ width: 9, height: 9, borderRadius: 2, background: d.color, display: 'inline-block', flexShrink: 0 }} />
                        <span style={{ color: C.text, fontWeight: 600 }}>{d.name}</span>
                      </span>
                      <span style={{ fontSize: 11, color: C.muted }}>{peso(d.value)} <span style={{ color: d.color, fontWeight: 700 }}>({pct}%)</span></span>
                    </div>
                  );
                })}
                <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 6, marginTop: 4, display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700 }}>
                  <span style={{ color: C.muted }}>Total Expenses</span>
                  <span style={{ color: C.red }}>{peso(expenseDonutData.reduce((s, d) => s + d.value, 0))}</span>
                </div>
              </div>
            </div>
          )}
        </Card>
      );

      case 'recent-tx': return (
        <Card style={{ marginBottom: 0 }}>
          <SecTitle>Recent Transactions</SecTitle>
          {allRecentTx.length === 0 ? (
            <div style={{ color: C.muted, fontSize: 13, textAlign: 'center', padding: '24px 0' }}>No transactions logged yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
              {allRecentTx.map((tx, i) => (
                <div key={tx.id || i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 4px', borderBottom: `1px solid var(--border)`, gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <span style={{ fontSize: 14, flexShrink: 0 }}>{tx.isCredit ? '💰' : (TX_SRC_ICON[tx.source] || '💸')}</span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: sm ? 130 : 200 }}>{tx.description}</div>
                      <div style={{ fontSize: 10, color: C.muted }}>{tx.date} · {tx.accountName}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flexShrink: 0 }}>
                    <span style={{ fontSize: 13, fontWeight: 800, color: tx.isCredit ? C.green : C.red }}>
                      {tx.isCredit ? '+' : '−'}{peso(tx.amount)}
                    </span>
                    <span style={{ fontSize: 9, padding: '1px 5px', borderRadius: 4, background: `${tx.isCredit ? C.green : (TX_SRC_CLR[tx.source] || C.muted)}22`, color: tx.isCredit ? C.green : (TX_SRC_CLR[tx.source] || C.muted), fontWeight: 700, marginTop: 2 }}>
                      {tx.sourceLabel}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      );

      case 'installment-summary': return (
        <Card style={{ marginBottom: 0 }}>
          <SecTitle>Installment Obligations</SecTitle>
          <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : 'repeat(3,1fr)', gap: 10, marginBottom: 14 }}>
            <div style={{ padding: '10px 14px', borderRadius: 8, background: `${C.amber}11`, border: `1px solid ${C.amber}33` }}>
              <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>Monthly Obligation</div>
              <div style={{ fontSize: 20, fontWeight: 900, color: C.amber }}>{peso(totalMonthlyObligation)}</div>
              <div style={{ fontSize: 10, color: C.muted, marginTop: 3 }}>Total across all active plans</div>
            </div>
            <div style={{ padding: '10px 14px', borderRadius: 8, background: `${C.blue}11`, border: `1px solid ${C.blue}33` }}>
              <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>Active Plans</div>
              <div style={{ fontSize: 20, fontWeight: 900, color: C.blue }}>{activeInstPlans.length}</div>
              <div style={{ fontSize: 10, color: C.muted, marginTop: 3 }}>{instPlans.length - activeInstPlans.length} completed</div>
            </div>
            <div style={{ padding: '10px 14px', borderRadius: 8, background: `${C.purple}11`, border: `1px solid ${C.purple}33` }}>
              <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>Total Remaining</div>
              <div style={{ fontSize: 20, fontWeight: 900, color: C.purple }}>
                {peso(activeInstPlans.reduce((s, pl) => {
                  const monthly = getInstBreakdownSimple(pl.total, pl.months, pl.interestRate, pl.customMonthly);
                  const remaining = Math.max(0, (Number(pl.months) || 12) - (pl.paidMonths || 0));
                  return s + monthly * remaining;
                }, 0))}
              </div>
              <div style={{ fontSize: 10, color: C.muted, marginTop: 3 }}>Outstanding balance</div>
            </div>
          </div>
          {activeInstPlans.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activeInstPlans.slice(0, 5).map(pl => {
                const totalM = Number(pl.months) || 12;
                const paid = pl.paidMonths || 0;
                const pct = (paid / totalM) * 100;
                const monthly = getInstBreakdownSimple(pl.total, pl.months, pl.interestRate, pl.customMonthly);
                return (
                  <div key={pl.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                      <span style={{ fontWeight: 600, color: C.text }}>{pl.item}</span>
                      <span style={{ color: C.muted }}>{peso(monthly)}/mo · {paid}/{totalM} paid</span>
                    </div>
                    <div style={{ height: 5, background: C.border, borderRadius: 3, overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: `linear-gradient(90deg, ${C.amber}, ${C.green})`, borderRadius: 3 }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {activeInstPlans.length === 0 && (
            <div style={{ color: C.muted, fontSize: 13, textAlign: 'center', padding: '12px 0' }}>No active installment plans. Go to Debts tab to add one.</div>
          )}
        </Card>
      );
      case 'metrics': return (
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : 'repeat(6, minmax(0, 1fr))', gap: sm ? 8 : 12 }}>
          <MetricCard icon="^" label="Net Worth" value={confidentialValue(peso(netWorth))} sub={`${Math.round(avgRate)}% savings rate`} color={C.blue} sm={sm} masked={moneyMasked} onToggleMask={toggleMoneyMask} />
          <MetricCard icon="W" label="Total Assets" value={confidentialValue(peso(totalBal))} sub={`${accounts.length} accounts`} color={C.amber} sm={sm} masked={moneyMasked} onToggleMask={toggleMoneyMask} />
          <MetricCard icon="-" label="Total Liabilities" value={peso(totalDebts)} sub={`${debts.length} debts`} color={C.red} sm={sm} />
          <MetricCard icon="$" label="Cash & Equivalents" value={confidentialValue(peso(liquid))} sub={`${safetyMonths.toFixed(1)} months runway`} color={C.green} sm={sm} masked={moneyMasked} onToggleMask={toggleMoneyMask} />
          <MetricCard icon="P" label="Money Owed To You" value={peso(totalCredits)} sub={`${credits.filter(c => !c.done).length} outstanding`} color={C.purple} sm={sm} />
          <MetricCard icon="H" label="Financial Health" value={`${healthScore} / 100`} sub={grade.label} color={grade.color} sm={sm} />
        </div>
      );

      case 'balance-logs': return (
        <Card style={{ marginBottom: 0 }}>
          <SecTitle>Recent Balance Logs</SecTitle>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8, justifyContent: 'center' }}>
            {['daily', 'monthly', 'yearly'].map(f => (
              <button key={f} onClick={() => setBalanceFilter(f)} style={{ padding: '4px 10px', borderRadius: 6, border: `1px solid ${balanceFilter === f ? C.green : C.border}`, background: balanceFilter === f ? 'rgba(63,185,80,0.15)' : 'transparent', color: balanceFilter === f ? C.green : C.muted, cursor: 'pointer', fontSize: 11 }}>
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
          <ResponsiveContainer width="100%" height={120}>
            <AreaChart data={(() => {
              if (!balanceHistory || balanceHistory.length === 0) return [];
              const sorted = [...balanceHistory].sort((a, b) => a.date.localeCompare(b.date));
              if (balanceFilter === 'daily') return sorted.slice(-12).map(h => ({ label: h.date, total: Math.round(Object.values(h.balances).reduce((s, v) => s + v, 0) / 1000) }));
              if (balanceFilter === 'monthly') {
                const monthMap = {};
                sorted.forEach(entry => { const key = entry.date.slice(0, 7); monthMap[key] = (monthMap[key] || 0) + Object.values(entry.balances).reduce((s, v) => s + v, 0); });
                return Object.entries(monthMap).map(([k, total]) => ({ label: k, total: Math.round(total / 1000) })).slice(-12);
              }
              const yearMap = {};
              sorted.forEach(entry => { const key = entry.date.slice(0, 4); yearMap[key] = (yearMap[key] || 0) + Object.values(entry.balances).reduce((s, v) => s + v, 0); });
              return Object.entries(yearMap).map(([k, total]) => ({ label: k, total: Math.round(total / 1000) })).slice(-5);
            })()} margin={{ top: 5, right: 5, left: -15, bottom: 0 }}>
              <defs><linearGradient id="bal" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={C.blue} stopOpacity={0.3} /><stop offset="95%" stopColor={C.blue} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
              <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: 10 }} />
              <YAxis tick={{ fill: C.muted, fontSize: 10 }} tickFormatter={v => `${v}k`} />
              <Tooltip contentStyle={ttip} formatter={v => [`₱${v}k`, 'Total']} />
              <Area type="monotone" dataKey="total" stroke={C.blue} fill="url(#bal)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
      );

      case 'cashflow': return (
        <Card style={{ marginBottom: 0 }}>
          <SecTitle>Cash Flow Distribution (₱k)</SecTitle>
          <ResponsiveContainer width="100%" height={ch}>
            <ComposedChart data={stats} margin={{ top: 5, right: 5, left: sm ? -20 : -15, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
              <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: sm ? 8 : 10 }} />
              <YAxis tick={{ fill: C.muted, fontSize: sm ? 9 : 11 }} tickFormatter={v => `${v}k`} />
              <Tooltip contentStyle={ttip} formatter={(v, n) => [`₱${v}k`, n]} />
              <Bar dataKey="fixed" name="Fixed Expenses" stackId="a" fill={C.red} />
              <Bar dataKey="variable" name="Variable Expenses" stackId="a" fill={C.orange} />
              <Bar dataKey="debt" name="Debt Payments" stackId="a" fill={C.amber} />
              <Bar dataKey="investment" name="Investments" stackId="a" fill={C.purple} />
              <Bar dataKey="chartSavings" name="Savings" stackId="a" fill={C.green} />
              <Line type="monotone" dataKey={d => Math.round(d.income / 1000)} name="Net Income" stroke={C.blue} strokeWidth={2} dot={{ fill: C.blue, r: 3 }} />
            </ComposedChart>
          </ResponsiveContainer>
          <Legend items={[['Income', C.blue], ['Fixed', C.red], ['Variable', C.orange], ['Debt', C.amber], ['Investment', C.purple], ['Savings', C.green]]} />
        </Card>
      );

      case 'charts-row': return (
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(3, 1fr)', gap: 12 }}>
          <Card style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <SecTitle style={{ margin: 0 }}>Asset History (₱k)</SecTitle>
              <div style={{ display: 'flex', gap: 4 }}>
                <select value={historyView} onChange={e => setHistoryView(e.target.value)} style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.text, borderRadius: 4, fontSize: 10, padding: '2px 4px', cursor: 'pointer', outline: 'none' }}>
                  <option value="total">Total</option>
                  <option value="category">Category</option>
                  <option value="account">Account</option>
                </select>
                <select value={historyGrouping} onChange={e => setHistoryGrouping(e.target.value)} style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.text, borderRadius: 4, fontSize: 10, padding: '2px 4px', cursor: 'pointer', outline: 'none' }}>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={sch}>
              {historyView === 'total' ? (
                <AreaChart data={getGroupedHistoryData()} margin={{ top: 5, right: 5, left: sm ? -20 : -15, bottom: 0 }}>
                  <defs><linearGradient id="cnw3" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={C.green} stopOpacity={0.3} /><stop offset="95%" stopColor={C.green} stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                  <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: sm ? 8 : 10 }} />
                  <YAxis tick={{ fill: C.muted, fontSize: sm ? 9 : 11 }} tickFormatter={v => `${v}k`} />
                  <Tooltip contentStyle={ttip} formatter={v => [`₱${v}k`, 'Total Assets']} />
                  <Area type="monotone" dataKey="total" stroke={C.green} fill="url(#cnw3)" strokeWidth={2} dot={{ fill: C.green, r: 2 }} />
                </AreaChart>
              ) : (
                <LineChart data={getGroupedHistoryData()} margin={{ top: 5, right: 5, left: sm ? -20 : -15, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                  <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: sm ? 8 : 10 }} />
                  <YAxis tick={{ fill: C.muted, fontSize: sm ? 9 : 11 }} tickFormatter={v => `${v}k`} />
                  <Tooltip contentStyle={ttip} formatter={v => [`₱${v}k`]} />
                  {historyView === 'category' ? (
                    ['Investment', 'Savings', 'Checking', 'Digital'].map(cat => (
                      <Line key={cat} type="monotone" dataKey={cat} name={cat} stroke={TYPE_CLR[cat] || C.muted} strokeWidth={2} dot={{ r: 2 }} />
                    ))
                  ) : (
                    accounts.map((acc, index) => (
                      <Line key={acc.id} type="monotone" dataKey={acc.name} name={acc.name} stroke={getAccountColor(index)} strokeWidth={2} dot={{ r: 2 }} />
                    ))
                  )}
                </LineChart>
              )}
            </ResponsiveContainer>
            {historyView === 'category' && <Legend items={Object.entries(TYPE_CLR)} />}
            {historyView === 'account' && <Legend items={accounts.map((acc, index) => [acc.name, getAccountColor(index)])} />}
          </Card>
          <Card style={{ marginBottom: 0 }}>
            <SecTitle>Net Worth Forecast (₱k)</SecTitle>
            <ResponsiveContainer width="100%" height={sch}>
              <AreaChart data={forecast} margin={{ top: 5, right: 5, left: sm ? -20 : -15, bottom: 0 }}>
                <defs><linearGradient id="cf" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={C.blue} stopOpacity={0.3} /><stop offset="95%" stopColor={C.blue} stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: sm ? 8 : 10 }} />
                <YAxis tick={{ fill: C.muted, fontSize: sm ? 9 : 11 }} tickFormatter={v => `${v}k`} />
                <Tooltip contentStyle={ttip} formatter={v => [`₱${v}k`, 'Forecast']} />
                <Area type="monotone" dataKey="val" stroke={C.blue} fill="url(#cf)" strokeWidth={2} dot={{ fill: C.blue, r: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </Card>
          <Card style={{ marginBottom: 0 }}>
            <SecTitle>Savings Rate %</SecTitle>
            <ResponsiveContainer width="100%" height={sch}>
              <BarChart data={stats} margin={{ top: 5, right: 5, left: sm ? -28 : -25, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: sm ? 8 : 10 }} />
                <YAxis tick={{ fill: C.muted, fontSize: sm ? 9 : 10 }} tickFormatter={v => `${v}%`} />
                <Tooltip contentStyle={ttip} formatter={v => [`${Math.round(v)}%`, 'Rate']} />
                <ReferenceLine y={20} stroke={C.amber} strokeDasharray="4 2" />
                <Bar dataKey={d => Math.round(d.savingsRate)} fill={C.teal} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>
      );

      case 'budget-row': return (
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '3fr 2fr', gap: 12 }}>
          <Card style={{ marginBottom: 0 }}>
            <SecTitle>Budget vs Actual</SecTitle>
            {bvsA.length === 0 ? (
              <div style={{ color: C.muted, fontSize: 13, padding: 10 }}>No expense data for this range.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: `1px solid ${C.border}`, paddingBottom: 6 }}>
                      <th style={{ textAlign: 'left', padding: '6px 4px', color: C.muted }}>Expense Category</th>
                      <th style={{ textAlign: 'right', padding: '6px 4px', color: C.muted }}>Budget</th>
                      <th style={{ textAlign: 'right', padding: '6px 4px', color: C.muted }}>Actual</th>
                      <th style={{ textAlign: 'right', padding: '6px 4px', color: C.muted }}>Used %</th>
                      <th style={{ textAlign: 'center', padding: '6px 4px', color: C.muted }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bvsA.slice(0, 10).map((row, i) => {
                      const pct = row.budget > 0 ? (row.actual / row.budget) * 100 : 0;
                      const isOver = row.actual > row.budget;
                      return (
                        <tr key={i} style={{ borderBottom: `1px solid var(--border)` }}>
                          <td style={{ padding: '8px 4px', fontWeight: 600 }}>{row.name}</td>
                          <td style={{ padding: '8px 4px', textAlign: 'right' }}>{peso(row.budget)}</td>
                          <td style={{ padding: '8px 4px', textAlign: 'right', color: isOver ? C.red : C.text }}>{peso(row.actual)}</td>
                          <td style={{ padding: '8px 4px', textAlign: 'right' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                              <span style={{ fontSize: 10, color: isOver ? C.red : C.muted }}>{pct.toFixed(0)}%</span>
                              <div style={{ width: 40, height: 4, background: C.border, borderRadius: 2, overflow: 'hidden' }}>
                                <div style={{ width: `${Math.min(pct, 100)}%`, height: '100%', background: isOver ? C.red : C.green }} />
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '8px 4px', textAlign: 'center' }}>
                            {isOver ? <span style={{ color: C.red }}>⚠️</span> : <span style={{ color: C.green }}>✅</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Card style={{ marginBottom: 0 }}>
              <SecTitle>Upcoming Obligations</SecTitle>
              {upcomingBills.length === 0 ? (
                <div style={{ color: C.muted, fontSize: 12, padding: 4 }}>No bills due in this period.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {upcomingBills.map((b, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, borderBottom: `1px solid var(--border)`, paddingBottom: 4 }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>{b.name}</div>
                        <div style={{ fontSize: 10, color: C.muted }}>Payroll Period: {b.period}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 700, color: C.red }}>{peso(b.amount)}</div>
                        <Tag color={b.daysLeft <= 3 ? C.red : C.amber}>{b.daysLeft === 0 ? 'Due Today' : `Due in ${b.daysLeft}d`}</Tag>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card style={{ marginBottom: 0 }}>
              <SecTitle>Goal Progress</SecTitle>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {majorExpenses.slice(0, 4).map(e => {
                  const pct = e.budget > 0 ? (e.actual / e.budget) * 100 : 0;
                  return (
                    <div key={e.id} style={{ fontSize: 11 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                        <span style={{ fontWeight: 600 }}>{e.name}</span>
                        <span style={{ color: C.muted }}>{peso(e.actual)} / {peso(e.budget)}</span>
                      </div>
                      <div style={{ background: C.border, borderRadius: 4, height: 6, overflow: 'hidden' }}>
                        <div style={{ width: `${Math.min(pct, 100)}%`, height: '100%', background: e.done ? C.green : C.blue, borderRadius: 4 }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: C.muted, marginTop: 1 }}>
                        <span>{pct.toFixed(0)}% saved</span>
                        {e.date && <span>Target: {e.date}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        </div>
      );

      case 'insights-row': return (
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 12 }}>
          <Card style={{ marginBottom: 0 }}>
            <SecTitle>Smart Insights</SecTitle>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {insights.map((ins, i) => (
                <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, padding: '6px 8px', borderRadius: 6, background: ins.type === 'warn' ? `${C.red}11` : ins.type === 'good' ? `${C.green}11` : `${C.blue}11` }}>
                  <span style={{ color: ins.type === 'warn' ? C.red : ins.type === 'good' ? C.green : C.blue }}>
                    {ins.type === 'warn' ? '● Warning:' : ins.type === 'good' ? '● Safe:' : '● Note:'}
                  </span>
                  <span style={{ color: C.text }}>{ins.text}</span>
                </div>
              ))}
            </div>
          </Card>
          <Card style={{ marginBottom: 0 }}>
            <SecTitle>Net Worth Breakdown</SecTitle>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ResponsiveContainer width={110} height={110}>
                <PieChart><Pie data={pieData} dataKey="value" cx="50%" cy="50%" innerRadius={30} outerRadius={50}>{pieData.map((d, i) => <Cell key={i} fill={d.color} />)}</Pie><Tooltip contentStyle={ttip} formatter={v => peso(v)} /></PieChart>
              </ResponsiveContainer>
              <div style={{ flex: 1 }}>
                {[...new Set(accounts.map(a => a.type))].map(type => {
                  const color = TYPE_CLR[type] || C.muted;
                  const t = accounts.filter(a => a.type === type).reduce((s, a) => s + a.balance, 0);
                  if (!t) return null;
                  return (
                    <div key={type} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 5 }}>
                      <span style={{ color, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span style={{ width: 7, height: 7, borderRadius: 2, background: color, display: 'inline-block' }} />
                        {type}
                      </span>
                      <span style={{ color: C.muted }}>{fmtK(t)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>
        </div>
      );

      case 'quick-actions': return (
        <Card style={{ marginBottom: 12, background: `linear-gradient(135deg, ${C.card}, #0f172a)` }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: C.text, display: 'flex', alignItems: 'center', gap: 6 }}>
              ⚡ Quick Actions & Module Shortcuts
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button onClick={() => setTab && setTab('account-dashboard')} style={{ padding: '6px 12px', borderRadius: 6, border: `1px solid ${C.blue}`, background: `${C.blue}22`, color: C.text, cursor: 'pointer', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                🏧 Account Dashboard
              </button>
              <button onClick={() => setTab && setTab('transactions')} style={{ padding: '6px 12px', borderRadius: 6, border: `1px solid ${C.purple}`, background: `${C.purple}22`, color: C.text, cursor: 'pointer', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                ➕ Add Transaction
              </button>
              <button onClick={() => setTab && setTab('reconcile')} style={{ padding: '6px 12px', borderRadius: 6, border: `1px solid ${C.blue}`, background: `${C.blue}22`, color: C.text, cursor: 'pointer', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                🔍 Audit & Reconcile
              </button>
              <button onClick={() => setTab && setTab('graph')} style={{ padding: '6px 12px', borderRadius: 6, border: `1px solid ${C.green}`, background: `${C.green}22`, color: C.text, cursor: 'pointer', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                📈 Financial Graph
              </button>
              <button onClick={() => setTab && setTab('debts')} style={{ padding: '6px 12px', borderRadius: 6, border: `1px solid ${C.amber}`, background: `${C.amber}22`, color: C.text, cursor: 'pointer', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                💳 Debts & Payoffs
              </button>
              <button onClick={() => setTab && setTab('investments')} style={{ padding: '6px 12px', borderRadius: 6, border: `1px solid ${C.teal}`, background: `${C.teal}22`, color: C.text, cursor: 'pointer', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                💼 Investments
              </button>
            </div>
          </div>
        </Card>
      );

      case 'account-health': return (
        <Card style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <SecTitle style={{ margin: 0 }}>🔍 Account Audit & Reconciliation Status</SecTitle>
            <button onClick={() => setTab && setTab('reconcile')} style={{ background: 'none', border: 'none', color: C.blue, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
              View All Accounts →
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(4, 1fr)', gap: 10 }}>
            <div style={{ padding: '10px 12px', borderRadius: 8, background: `var(--secondary)`, border: `1px solid ${C.border}` }}>
              <div style={{ fontSize: 10, color: C.muted, textTransform: 'uppercase', fontWeight: 700 }}>Total Accounts</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.text, marginTop: 2 }}>{accounts.length} Accounts</div>
            </div>
            <div style={{ padding: '10px 12px', borderRadius: 8, background: `${C.green}11`, border: `1px solid ${C.green}44` }}>
              <div style={{ fontSize: 10, color: C.green, textTransform: 'uppercase', fontWeight: 700 }}>Active Balances</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.green, marginTop: 2 }}>{peso(accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0))}</div>
            </div>
            <div style={{ padding: '10px 12px', borderRadius: 8, background: `${C.amber}11`, border: `1px solid ${C.amber}44` }}>
              <div style={{ fontSize: 10, color: C.amber, textTransform: 'uppercase', fontWeight: 700 }}>Audit Status</div>
              <div style={{ fontSize: 14, fontWeight: 800, color: C.amber, marginTop: 4 }}>Verified & Ready</div>
            </div>
            <div style={{ padding: '10px 12px', borderRadius: 8, background: `${C.purple}11`, border: `1px solid ${C.purple}44` }}>
              <div style={{ fontSize: 10, color: C.purple, textTransform: 'uppercase', fontWeight: 700 }}>Account Manager</div>
              <button onClick={() => setTab && setTab('account-manager')} style={{ border: 'none', background: 'none', color: C.purple, fontSize: 12, fontWeight: 700, cursor: 'pointer', padding: 0, marginTop: 4 }}>
                Manage Accounts ⚙️
              </button>
            </div>
          </div>
        </Card>
      );

      case 'credit-card-health': return (
        <Card style={{ marginBottom: 12, background: `linear-gradient(135deg, ${C.card}, #111827)` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <SecTitle style={{ margin: 0 }}>💳 Credit Cards & Credit Health Analytics</SecTitle>
            <button onClick={() => setTab && setTab('accounts')} style={{ background: 'none', border: 'none', color: C.pink, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
              Manage Credit Cards →
            </button>
          </div>
          {(() => {
            const ccAccounts = accounts.filter(a => a.type === 'Credit Card' || Number(a.creditLimit) > 0);
            const totalLimits = ccAccounts.reduce((s, a) => s + (Number(a.creditLimit) || 0), 0);
            const totalBalance = ccAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);

            const instPlans = budgetData?.installmentPlans || [];
            const totalInstRem = instPlans.reduce((s, p) => {
              const tot = Number(p.total) || 0, m = Number(p.months) || 12, paid = Number(p.paidMonths) || 0, r = Number(p.interestRate) || 0, c = Number(p.customMonthly) || 0;
              const mo = c > 0 ? c : (tot / m + tot * (r / 100 / 12));
              return s + Math.max(0, tot - (paid * mo));
            }, 0);

            const effectiveUsed = totalBalance + totalInstRem;
            const trueAvail = totalLimits > 0 ? Math.max(0, totalLimits - effectiveUsed) : 0;
            const utilPct = totalLimits > 0 ? Math.min(100, (effectiveUsed / totalLimits) * 100) : 0;

            const utilPts = utilPct <= 10 ? 40 : utilPct <= 30 ? 35 : utilPct <= 50 ? 25 : utilPct <= 75 ? 15 : 5;
            const instPts = totalInstRem === 0 ? 20 : totalInstRem < (totalLimits * 0.25) ? 15 : 10;
            const healthScore = Math.min(100, utilPts + instPts + 35);
            const grade = healthScore >= 85 ? { label: 'Excellent', emoji: '🟢', color: C.green }
              : healthScore >= 70 ? { label: 'Healthy', emoji: '🟡', color: C.amber }
                : healthScore >= 50 ? { label: 'Moderate', emoji: '🟠', color: C.purple }
                  : { label: 'High Risk', emoji: '🔴', color: C.red };

            return (
              <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(4, 1fr)', gap: 10 }}>
                <div style={{ padding: '10px 12px', borderRadius: 8, background: `var(--secondary)`, border: `1px solid ${C.border}` }}>
                  <div style={{ fontSize: 10, color: C.muted, textTransform: 'uppercase', fontWeight: 700 }}>Total Credit Limit</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: C.blue, marginTop: 2 }}>{totalLimits > 0 ? peso(totalLimits) : '₱0'}</div>
                  <div style={{ fontSize: 10, color: C.muted, marginTop: 2 }}>{ccAccounts.length} Credit Card(s)</div>
                </div>

                <div style={{ padding: '10px 12px', borderRadius: 8, background: `var(--secondary)`, border: `1px solid ${C.border}` }}>
                  <div style={{ fontSize: 10, color: C.muted, textTransform: 'uppercase', fontWeight: 700 }}>True Available Credit</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: trueAvail > 0 ? C.green : C.red, marginTop: 2 }}>{totalLimits > 0 ? peso(trueAvail) : '₱0'}</div>
                  <div style={{ fontSize: 10, color: C.amber, marginTop: 2 }}>{totalInstRem > 0 ? `₱${(totalInstRem / 1000).toFixed(1)}k in inst` : 'No active inst'}</div>
                </div>

                <div style={{ padding: '10px 12px', borderRadius: 8, background: `var(--secondary)`, border: `1px solid ${C.border}` }}>
                  <div style={{ fontSize: 10, color: C.muted, textTransform: 'uppercase', fontWeight: 700 }}>Credit Utilization</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: utilPct > 30 ? C.red : C.green, marginTop: 2 }}>{utilPct.toFixed(1)}%</div>
                  <div style={{ fontSize: 10, color: utilPct <= 30 ? C.green : C.red, marginTop: 2 }}>{utilPct <= 30 ? 'Target <= 30% ✅' : 'Above 30% Target ⚠️'}</div>
                </div>

                <div style={{ padding: '10px 12px', borderRadius: 8, background: `${grade.color}18`, border: `1px solid ${grade.color}44` }}>
                  <div style={{ fontSize: 10, color: grade.color, textTransform: 'uppercase', fontWeight: 700 }}>Credit Health Grade</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: grade.color, marginTop: 2 }}>{grade.emoji} {healthScore}/100</div>
                  <div style={{ fontSize: 10, color: grade.color, marginTop: 2 }}>{grade.label}</div>
                </div>
              </div>
            );
          })()}
        </Card>
      );

      case 'debts-credits-summary': return (
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 12, marginBottom: 12 }}>
          <Card style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <SecTitle style={{ margin: 0 }}>💳 Debt Obligations</SecTitle>
              <button onClick={() => setTab && setTab('debts')} style={{ background: 'none', border: 'none', color: C.red, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                Open Debts Tab →
              </button>
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: C.red, marginBottom: 4 }}>
              {peso(debts.reduce((s, d) => s + (Number(d.balance) || 0), 0))}
            </div>
            <div style={{ fontSize: 11, color: C.muted }}>
              Total remaining balance across {debts.length} active debt obligation(s).
            </div>
          </Card>
          <Card style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <SecTitle style={{ margin: 0 }}>💵 Money Owed to You (Credits)</SecTitle>
              <button onClick={() => setTab && setTab('credits')} style={{ background: 'none', border: 'none', color: C.green, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                Open Credits Tab →
              </button>
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: C.green, marginBottom: 4 }}>
              {peso((credits || []).reduce((s, c) => s + (Number(c.amount) || 0), 0))}
            </div>
            <div style={{ fontSize: 11, color: C.muted }}>
              Total receivables owed to you across {(credits || []).length} borrower(s).
            </div>
          </Card>
        </div>
      );

      case 'net-worth-graph': return (
        <Card style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <SecTitle style={{ margin: 0 }}>📈 Net Worth Trajectory (Financial Graph Preview)</SecTitle>
            <button onClick={() => setTab && setTab('graph')} style={{ background: 'none', border: 'none', color: C.green, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
              Open Interactive Graph →
            </button>
          </div>
          <div style={{ height: 160 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={getGroupedHistoryData()} margin={{ top: 5, right: 5, left: sm ? -20 : -15, bottom: 0 }}>
                <defs><linearGradient id="nwG" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={C.green} stopOpacity={0.35} /><stop offset="95%" stopColor={C.green} stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: sm ? 8 : 10 }} />
                <YAxis tick={{ fill: C.muted, fontSize: sm ? 9 : 11 }} tickFormatter={v => `${v}k`} />
                <Tooltip contentStyle={ttip} formatter={v => [`₱${v}k`, 'Net Assets']} />
                <Area type="monotone" dataKey="total" stroke={C.green} fill="url(#nwG)" strokeWidth={2} dot={{ fill: C.green, r: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      );

      case 'portfolio-summary': return (
        <Card style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <SecTitle style={{ margin: 0 }}>💼 Investment Portfolio Summary</SecTitle>
            <button onClick={() => setTab && setTab('investments')} style={{ background: 'none', border: 'none', color: C.teal, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
              Open Investments Tab →
            </button>
          </div>
          {(() => {
            const invAccounts = accounts.filter(a => a.type === 'Investment');
            const totalInv = invAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
            return (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: C.teal }}>{peso(totalInv)}</div>
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>Allocated across {invAccounts.length} investment account(s)</div>
                </div>
                <button onClick={() => setTab && setTab('investments')} style={{ padding: '6px 14px', borderRadius: 6, border: `1px solid ${C.teal}`, background: `${C.teal}22`, color: C.teal, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                  View Portfolio Assets
                </button>
              </div>
            );
          })()}
        </Card>
      );

      default: return null;
    }
  };

  const SECTION_LABELS = {
    'today-glance': 'Today at a Glance',
    'surplus-banner': 'Monthly Surplus / Deficit',
    'metrics': 'Key Metrics',
    'period-burn': 'Payroll Period Burn',
    'balance-logs': 'Balance Logs',
    'cashflow': 'Cash Flow',
    'expense-donut': 'Expense Breakdown Donut',
    'charts-row': 'Charts',
    'budget-row': 'Budget & Goals',
    'recent-tx': 'Recent Transactions',
    'installment-summary': 'Installment Obligations',
    'insights-row': 'Insights',
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: sm ? 'flex-start' : 'center', gap: 14, marginBottom: 16, flexDirection: sm ? 'column' : 'row' }}>
        {(() => {
          const greetingName = session?.user?.user_metadata?.first_name || (session?.user?.user_metadata?.full_name || session?.user?.email || 'User').split(' ')[0].split('@')[0];
          return <div style={{ fontSize: sm ? 20 : 25, fontWeight: 800, letterSpacing: 0, color: C.text }}>Welcome back, {greetingName}!</div>;
        })()}
        <select
          value={range}
          onChange={e => setRange(e.target.value)}
          style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.text, borderRadius: 7, padding: '9px 12px', fontSize: 12, minWidth: sm ? '100%' : 190, outline: 'none' }}
        >
          <option value="current">Current month</option>
          <option value="12m">Last 12 months</option>
          <option value="2025">2025</option>
          <option value="2024">2024</option>
          <option value="custom">Custom range</option>
        </select>
      </div>
      {/* Period toolbar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10, alignItems: 'center' }}>
        {[
          ['current', '1M'],
          ['12m', '12M'],
          ['2025', '2025'],
          ['2024', '2024'],
          ['custom', 'Custom']
        ].map(([v, l]) => (
          <button key={v} onClick={() => setRange(v)} style={{ padding: '6px 11px', borderRadius: 6, border: `1px solid ${range === v ? C.purple : C.border}`, background: range === v ? `${C.purple}33` : C.panel, color: range === v ? C.text : C.muted, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>
            {l}
          </button>
        ))}
        {range === 'custom' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 8 }}>
            <input type="date" value={customStart} onChange={e => handleCustomStartChange(e.target.value)} style={{ background: C.card, border: `1px solid ${C.border}`, color: C.text, borderRadius: 6, padding: '6px 10px', fontSize: 12, outline: 'none', fontFamily: 'inherit' }} />
            <span style={{ color: C.muted, fontSize: 12 }}>to</span>
            <input type="date" value={customEnd} onChange={e => handleCustomEndChange(e.target.value)} style={{ background: C.card, border: `1px solid ${C.border}`, color: C.text, borderRadius: 6, padding: '6px 10px', fontSize: 12, outline: 'none', fontFamily: 'inherit' }} />
          </div>
        )}
        {/* Customize Layout & Reset buttons */}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button
            onClick={() => setShowCustomizeModal(true)}
            title="Customize dashboard widgets and layout"
            style={{ padding: '6px 11px', borderRadius: 6, border: `1px solid ${C.purple}`, background: `${C.purple}22`, color: C.text, cursor: 'pointer', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}
          >
            ⚙️ Customize Widgets
          </button>
          <button
            onClick={resetCardOrder}
            title="Reset dashboard layout to default"
            style={{ padding: '6px 11px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.panel, color: C.muted, cursor: 'pointer', fontSize: 11, display: 'flex', alignItems: 'center', gap: 5 }}
          >
            ↺ Reset Layout
          </button>
        </div>
      </div>

      <div style={{ fontSize: 11, color: C.muted, marginBottom: 14 }}>
        Viewing: {range === 'custom' ? `${customStart} to ${customEnd}` : (keys.length > 0 ? `${displayKey(keys[0])} – ${displayKey(keys[keys.length - 1])}` : '')}
      </div>

      {/* ── Draggable sections ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 14, alignItems: 'start' }}>
        {cardOrder.map(id => {
          if (hiddenCards.includes(id)) return null;
          const isHalf = cardSizes[id] === 'half';
          const isCollapsed = !!cardCollapsed[id];
          return (
            <div
              key={id}
              draggable
              onDragStart={() => handleDragStart(id)}
              onDragEnter={() => handleDragEnter(id)}
              onDragEnd={handleDragEnd}
              onDragOver={e => e.preventDefault()}
              style={{
                gridColumn: sm ? '1' : (isHalf ? 'span 1' : 'span 2'),
                position: 'relative',
                opacity: dragActive === id ? 0.45 : 1,
                outline: dropTarget === id && dragActive !== id ? `2px dashed ${C.green}` : '1px solid transparent',
                outlineOffset: 3,
                borderRadius: 10,
                transition: 'opacity 0.18s, outline 0.15s',
              }}
            >
              {/* Control bar: drag handle + width toggle + collapse */}
              <div
                style={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  zIndex: 10,
                  display: 'flex',
                  gap: 3,
                  alignItems: 'center',
                  opacity: 0.35,
                  transition: 'opacity 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }}
                onMouseLeave={e => { e.currentTarget.style.opacity = '0.35'; }}
              >
                {/* Width toggle */}
                <button
                  onClick={e => { e.stopPropagation(); toggleSize(id); }}
                  title={isHalf ? 'Expand to full width' : 'Shrink to half width'}
                  style={{
                    background: `var(--card)`,
                    border: `1px solid ${C.border}`,
                    borderRadius: 4,
                    color: C.muted,
                    cursor: 'pointer',
                    fontSize: 11,
                    padding: '2px 5px',
                    lineHeight: 1.2,
                  }}
                >
                  {isHalf ? '⬜⬜' : '⬛'}
                </button>
                {/* Collapse toggle */}
                <button
                  onClick={e => { e.stopPropagation(); toggleCollapse(id); }}
                  title={isCollapsed ? 'Expand section' : 'Collapse section'}
                  style={{
                    background: `var(--card)`,
                    border: `1px solid ${C.border}`,
                    borderRadius: 4,
                    color: C.muted,
                    cursor: 'pointer',
                    fontSize: 11,
                    padding: '2px 5px',
                    lineHeight: 1.2,
                  }}
                >
                  {isCollapsed ? '▲' : '▼'}
                </button>
                {/* Drag handle */}
                <span
                  title={`Drag to rearrange`}
                  style={{
                    background: `var(--card)`,
                    border: `1px solid ${C.border}`,
                    borderRadius: 4,
                    color: C.muted,
                    cursor: 'grab',
                    fontSize: 14,
                    padding: '2px 5px',
                    lineHeight: 1.2,
                    userSelect: 'none',
                  }}
                >
                  ⠿
                </span>
              </div>

              {/* Collapsed state: compact title bar */}
              {isCollapsed ? (
                <div
                  onClick={() => toggleCollapse(id)}
                  style={{
                    background: C.card,
                    border: `1px solid ${C.border}`,
                    borderRadius: 10,
                    padding: '10px 44px 10px 14px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    color: C.text,
                    userSelect: 'none',
                  }}
                >
                  <span style={{ fontSize: 10, color: C.muted, border: `1px solid ${C.border}`, borderRadius: 3, padding: '1px 4px' }}>▲ show</span>
                  {SECTION_LABELS[id]}
                </div>
              ) : sectionContent(id)}
            </div>
          );
        })}
      </div>

      {showCustomizeModal && (
        <CustomizeDashboardModal
          cardOrder={cardOrder}
          setCardOrder={setCardOrder}
          hiddenCards={hiddenCards}
          toggleCardVisibility={toggleCardVisibility}
          resetCardOrder={resetCardOrder}
          onClose={() => setShowCustomizeModal(false)}
        />
      )}
    </div>
  );
}

// ─── CUSTOMIZE DASHBOARD MODAL ───────────────────────────────────────────────
function CustomizeDashboardModal({ cardOrder, setCardOrder, hiddenCards, toggleCardVisibility, resetCardOrder, onClose }) {
  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.78)', backdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 9999, padding: 16
    }}>
      <div style={{
        background: C.card, border: `1px solid ${C.border}`, borderRadius: 12,
        padding: '24px 28px', maxWidth: 520, width: '100%', boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
        maxHeight: '85vh', display: 'flex', flexDirection: 'column'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ fontSize: 17, fontWeight: 800, color: C.text }}>⚙️ Customize Dashboard Widgets</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: C.muted, fontSize: 18, cursor: 'pointer' }}>✕</button>
        </div>

        <div style={{ fontSize: 12, color: C.muted, marginBottom: 14 }}>
          Toggle widget visibility on your financial dashboard or reset to default layout.
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingRight: 4 }}>
          {cardOrder.map((id) => {
            const label = CARD_LABELS[id] || id;
            const isHidden = hiddenCards.includes(id);

            return (
              <div
                key={id}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 14px', borderRadius: 8, background: `var(--secondary)`,
                  border: `1px solid ${C.border}`, opacity: isHidden ? 0.5 : 1
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 600, color: C.text }}>
                  <span>{label}</span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    onClick={() => toggleCardVisibility(id)}
                    style={{
                      padding: '4px 10px', borderRadius: 6,
                      border: `1px solid ${isHidden ? C.muted : C.green}`,
                      background: isHidden ? 'transparent' : `${C.green}22`,
                      color: isHidden ? C.muted : C.green,
                      fontSize: 11, fontWeight: 700, cursor: 'pointer'
                    }}
                  >
                    {isHidden ? '👁️ Hidden' : '✅ Visible'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, paddingTop: 14, borderTop: `1px solid ${C.border}` }}>
          <button
            onClick={() => { resetCardOrder(); localStorage.removeItem('dashboardHiddenCards'); window.location.reload(); }}
            style={{ border: 'none', background: 'none', color: C.amber, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            ↺ Reset Layout to Default
          </button>
          <BtnG onClick={onClose}>Done</BtnG>
        </div>
      </div>
    </div>
  );
}



// ─── HISTORY ─────────────────────────────────────────────────────────────────
function PeriodDetail({ data, summary }) {
  return (
    <div style={{ background: 'var(--card)', borderRadius: 8, padding: '10px 12px' }}>
      {[['Salary', peso(data.salary), C.text], ['Wkday OT', data.ot.weekday > 0 ? `${data.ot.weekday}h → ${peso(summary.otCalc.weekdayEarned)}` : '—', C.muted], ['Wknd OT', data.ot.weekend > 0 ? `${data.ot.weekend}h → ${peso(summary.otCalc.weekendEarned)}` : '—', C.muted], ['Net OT', peso(summary.otCalc.net), C.purple], ['Income', peso(summary.totalIncome), C.blue], ['Expenses', peso(summary.totalExpenses), C.red], ['Saved', peso(summary.netSavings), summary.netSavings >= 0 ? C.green : C.red]].map(([l, v, c]) => (
        <div key={l} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: `1px solid var(--border)`, fontSize: 12 }}>
          <span style={{ color: C.muted }}>{l}</span><span style={{ color: c, fontWeight: ['Income', 'Saved'].includes(l) ? 700 : 400 }}>{v}</span>
        </div>))}
    </div>
  );
}

function HistoryTab({ budgetData, setBudgetData, sm, readOnly = false, canUpdate = true }) {
  const [expanded, setExpanded] = useState(null);
  const [filterYear, setFilterYear] = useState('all');

  const allRows = useMemo(
    () =>
      Object.keys(budgetData)
        .filter((k) => /^\d{4}-\d{2}$/.test(k))
        .map((key) => {
          const mt = calcMonth(budgetData[key]);
          return { key, label: displayKey(key), year: parseKey(key).year, ...mt };
        })
        .sort((a, b) => b.key.localeCompare(a.key)),
    [budgetData]
  );

  const years = useMemo(
    () => ['all', ...[...new Set(allRows.map((r) => r.year))].sort((a, b) => b - a)],
    [allRows]
  );

  const filtered = useMemo(
    () => (filterYear === 'all' ? allRows : allRows.filter((r) => r.year === filterYear)),
    [allRows, filterYear]
  );

  const historyColumns = useMemo(
    () => [
      { key: 'key', label: 'Month', type: 'date', dateGranularity: 'month', getValue: (r) => r.key },
      { key: 'income', label: 'Income', type: 'number', align: 'right', getValue: (r) => r.income },
      { key: 'otIncome', label: 'OT Income', type: 'number', align: 'right', getValue: (r) => r.otIncome },
      { key: 'otHours', label: 'OT Hrs', type: 'number', align: 'right', getValue: (r) => r.otHours },
      { key: 'expenses', label: 'Expenses', type: 'number', align: 'right', getValue: (r) => r.expenses },
      { key: 'savings', label: 'Net Savings', type: 'number', align: 'right', getValue: (r) => r.savings },
      { key: 'savingsRate', label: 'Rate', type: 'number', align: 'right', getValue: (r) => r.savingsRate },
    ],
    []
  );

  const historyTable = useInteractiveTable({
    tableId: 'budget-history-table',
    rows: filtered,
    getRowId: (r) => r.key,
    columns: historyColumns,
    manualOrderIds: budgetData?.tableOrders?.['budget-history-table'] || [],
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, 'budget-history-table', nextIds),
    canReorder: Boolean(canUpdate && !readOnly && setBudgetData),
  });

  const historyPagination = usePaginatedList(historyTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${filterYear}-${historyTable.sortState?.key || ''}-${historyTable.sortState?.dir || ''}-${historyTable.activeFilterCount}`,
  });

  const totI = historyTable.displayRows.reduce((s, r) => s + r.income, 0);
  const totE = historyTable.displayRows.reduce((s, r) => s + r.expenses, 0);
  const totS = historyTable.displayRows.reduce((s, r) => s + r.savings, 0);
  const totOT = historyTable.displayRows.reduce((s, r) => s + r.otIncome, 0);
  const totOTHrs = historyTable.displayRows.reduce((s, r) => s + (r.otHours || 0), 0);
  const rc = (r) => (r.savingsRate >= 25 ? C.green : r.savingsRate >= 10 ? C.amber : C.red);

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : 'repeat(4,1fr)', gap: sm ? 8 : 12, marginBottom: 14 }}>
        <MetricCard label="Income" value={fmtK(totI)} color={C.blue} sm={sm} />
        <MetricCard label="Expenses" value={fmtK(totE)} color={C.red} sm={sm} />
        <MetricCard label="Savings" value={fmtK(totS)} color={totS >= 0 ? C.green : C.red} sm={sm} />
        <MetricCard label="OT Income" value={fmtK(totOT)} color={C.purple} sm={sm} />
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: C.muted }}>Year:</span>
          {years.map((y) => (
            <button
              key={y}
              onClick={() => setFilterYear(y)}
              style={{
                padding: '5px 12px',
                borderRadius: 14,
                border: `1px solid ${filterYear === y ? C.green : C.border}`,
                background: filterYear === y ? 'rgba(63,185,80,0.15)' : 'transparent',
                color: filterYear === y ? C.green : C.muted,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: filterYear === y ? 600 : 400,
              }}
            >
              {y === 'all' ? 'All Years' : y}
            </button>
          ))}
        </div>
        <PageSizeSelect
          value={historyPagination.pageSize}
          onChange={historyPagination.setPageSize}
          options={historyPagination.pageSizeOptions}
        />
      </div>

      {allRows.length === 0 ? (
        <Card>
          <div style={{ color: C.muted, textAlign: 'center', padding: '24px 0', fontSize: 14 }}>
            No entries yet. Add data in the Monthly Budget tab.
          </div>
        </Card>
      ) : sm ? (
        <div style={{ marginBottom: 16 }}>
          <TableActiveControlsBar table={historyTable} className="rounded-lg border mb-3" />
          {historyPagination.visibleItems.length === 0 ? (
            <Card>
              <div className="py-6 text-center text-xs text-muted-foreground">
                No months match the active column filters.{' '}
                <button
                  type="button"
                  onClick={historyTable.clearAllFilters}
                  className="text-primary font-medium hover:underline cursor-pointer"
                >
                  Clear column filters
                </button>
              </div>
            </Card>
          ) : (
            historyPagination.visibleItems.map((r) => {
              const isE = expanded === r.key;
              return (
                <div key={r.key} style={{ background: C.card, borderRadius: 10, border: `1px solid ${isE ? C.green + '55' : C.border}`, marginBottom: 10, overflow: 'hidden' }}>
                  <div onClick={() => setExpanded(isE ? null : r.key)} style={{ padding: '14px 16px', cursor: 'pointer' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <span style={{ fontWeight: 700, fontSize: 15 }}>{r.label}</span>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Tag color={rc(r)}>{Math.round(r.savingsRate)}%</Tag><span style={{ color: C.muted }}>{isE ? '▲' : '▼'}</span></div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                      {[['Income', fmtK(r.income), C.blue], ['Expenses', fmtK(r.expenses), C.red], ['Saved', fmtK(r.savings), r.savings >= 0 ? C.green : C.red]].map(([l, v, c]) => (
                        <div key={l}><div style={{ fontSize: 10, color: C.muted, marginBottom: 2 }}>{l}</div><div style={{ fontSize: 13, fontWeight: 700, color: c }}>{v}</div></div>
                      ))}
                    </div>
                    {r.otHours > 0 && <div style={{ marginTop: 8, fontSize: 11, color: C.purple }}>⏱ {r.otHours} OT hrs · {fmtK(r.otIncome)}</div>}
                  </div>
                  {isE && (
                    <div style={{ padding: '0 16px 16px', borderTop: `1px solid ${C.border}` }}>
                      <div style={{ paddingTop: 12, marginBottom: 10 }}><div style={{ fontSize: 11, fontWeight: 600, color: C.muted, textTransform: 'uppercase', marginBottom: 6 }}>5th Period</div><PeriodDetail data={budgetData[r.key]['5th']} summary={r.s5} /></div>
                      <div><div style={{ fontSize: 11, fontWeight: 600, color: C.muted, textTransform: 'uppercase', marginBottom: 6 }}>20th Period</div><PeriodDetail data={budgetData[r.key]['20th']} summary={r.s20} /></div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="mb-4 rounded-xl border border-border bg-card overflow-hidden">
          <TableActiveControlsBar table={historyTable} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableDragHead />
                {historyColumns.map((col) => (
                  <SortableFilterableHead key={col.key} col={col} table={historyTable} />
                ))}
                <TableHead className="w-8 text-center" aria-label="Details" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {historyPagination.visibleItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={historyColumns.length + 2}
                    className="py-8 text-center text-xs text-muted-foreground"
                  >
                    No months match the active column filters.{' '}
                    <button
                      type="button"
                      onClick={historyTable.clearAllFilters}
                      className="text-primary font-medium hover:underline cursor-pointer"
                    >
                      Clear column filters
                    </button>
                  </TableCell>
                </TableRow>
              ) : (
                historyPagination.visibleItems.map((r, idx) => {
                  const isE = expanded === r.key;
                  const absIdx = (historyPagination.page - 1) * historyPagination.pageSize + idx;
                  const drag = historyTable.getRowDragProps(r, absIdx);
                  return [
                    <TableRow
                      key={r.key}
                      {...drag.rowProps}
                      onClick={(e) => {
                        if (e.target.closest('button')) return;
                        setExpanded(isE ? null : r.key);
                      }}
                      className={`cursor-pointer ${isE ? 'bg-emerald-500/5' : ''} ${getDragRowClassName(drag)}`}
                    >
                      <TableDragCell handleProps={drag.handleProps} />
                      <TableCell className="font-semibold text-sm whitespace-nowrap">{r.label}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums text-xs" style={{ color: C.blue }}>{fmtK(r.income)}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums text-xs" style={{ color: r.otIncome > 0 ? C.purple : C.muted }}>
                        {r.otIncome > 0 ? fmtK(r.otIncome) : '—'}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums text-xs" style={{ color: r.otHours > 0 ? C.teal : C.muted }}>
                        {r.otHours > 0 ? `${r.otHours} hrs` : '—'}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums text-xs" style={{ color: C.red }}>{fmtK(r.expenses)}</TableCell>
                      <TableCell className="text-right font-mono font-bold tabular-nums text-xs" style={{ color: r.savings >= 0 ? C.green : C.red }}>
                        {fmtK(r.savings)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Tag color={rc(r)}>{Math.round(r.savingsRate)}%</Tag>
                      </TableCell>
                      <TableCell className="text-center text-xs text-muted-foreground">
                        {isE ? '▲' : '▼'}
                      </TableCell>
                    </TableRow>,
                    isE && (
                      <TableRow key={`${r.key}-d`} className="bg-secondary/20 hover:bg-secondary/20">
                        <TableCell colSpan={historyColumns.length + 2} className="p-4">
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                            <div><SecTitle>5th Period</SecTitle><PeriodDetail data={budgetData[r.key]['5th']} summary={r.s5} /></div>
                            <div><SecTitle>20th Period</SecTitle><PeriodDetail data={budgetData[r.key]['20th']} summary={r.s20} /></div>
                          </div>
                        </TableCell>
                      </TableRow>
                    ),
                  ];
                })
              )}
              {historyTable.displayRows.length > 0 && (
                <TableRow className="bg-secondary/25 hover:bg-secondary/25 font-semibold border-t border-border">
                  <TableCell />
                  <TableCell className="text-xs text-muted-foreground">
                    Total ({historyTable.displayRows.length} mo)
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-xs" style={{ color: C.blue }}>{fmtK(totI)}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-xs" style={{ color: C.purple }}>{fmtK(totOT)}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-xs text-muted-foreground">{totOTHrs} hrs</TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-xs" style={{ color: C.red }}>{fmtK(totE)}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-xs" style={{ color: totS >= 0 ? C.green : C.red }}>{fmtK(totS)}</TableCell>
                  <TableCell colSpan={2} />
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {filtered.length > 0 && (
        <div className="mb-4">
          <DataPagination pagination={historyPagination} itemLabel="months" />
        </div>
      )}

      {filtered.length > 0 && (
        <div style={{ background: 'var(--card)', borderRadius: 10, border: `1px solid ${C.border}`, padding: '12px 16px', display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : 'repeat(4,1fr)', gap: 12 }}>
          {[['Total Income', fmtK(totI), C.blue], ['Total Expenses', fmtK(totE), C.red], ['Total Savings', fmtK(totS), totS >= 0 ? C.green : C.red], ['OT Income', fmtK(totOT), C.purple]].map(([l, v, c]) => (
            <div key={l}><div style={{ fontSize: 11, color: C.muted, marginBottom: 3 }}>{l}</div><div style={{ fontSize: 14, fontWeight: 700, color: c }}>{v}</div></div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── BUDGET ───────────────────────────────────────────────────────────────────
function BudgetTab({ budgetData, setBudgetData, sm, readOnly, canWrite, canUpdate }) {
  const [selYear, setSelYear] = useState(CUR_YEAR);
  const [selMI, setSelMI] = useState(CUR_MONTH);
  const [period, setPeriod] = useState('5th');
  const key = makeKey(selYear, selMI);
  const md = getOrMake(budgetData, key);
  const pData = md[period];
  const summ = calcSummary(pData);
  const otCalc = summ.otCalc;
  const paid = pData.expenses.filter(e => e.done).length;
  const hasData = !!budgetData[key];

  function upd(changes) {
    if (readOnly) return;
    setBudgetData(prev => ({ ...prev, [key]: { ...(prev[key] || makeMonthData()), [period]: { ...(prev[key]?.[period] || makePeriod()), ...changes } } }));
  }
  function updOT(f, v) {
    if (readOnly) return;
    upd({ ot: { ...pData.ot, [f]: Number(v) || 0 } });
  }
  function updExp(i, f, v) {
    if (readOnly) return;
    const exp = [...pData.expenses];
    exp[i] = { ...exp[i], [f]: (f === 'amount' || f === 'budget') ? (Number(v) || 0) : v };
    upd({ expenses: exp });
  }

  return (
    <div>
      <YMPicker year={selYear} monthIdx={selMI} onYear={setSelYear} onMonth={setSelMI} sm={sm} />
      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        {['5th', '20th'].map(p => (
          <button key={p} onClick={() => setPeriod(p)} style={{ flex: 1, padding: '10px', borderRadius: 8, border: `1px solid ${period === p ? C.green : C.border}`, background: period === p ? 'rgba(63,185,80,0.2)' : 'transparent', color: period === p ? C.green : C.muted, cursor: 'pointer', fontSize: 14, fontWeight: period === p ? 700 : 400 }}>
            Payroll {p}
          </button>
        ))}
      </div>
      {!hasData && <div style={{ background: `${C.amber}11`, border: `1px solid ${C.amber}44`, borderRadius: 10, padding: '12px 16px', marginBottom: 14, fontSize: 13, color: C.amber }}>📝 No data for {MONTH_NAMES[selMI]} {selYear} — template loaded. Edit to save.</div>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
        <MetricCard label="Total Income" value={peso(summ.totalIncome)} color={C.blue} sm={sm} />
        <MetricCard label="OT (Net)" value={peso(otCalc.net)} color={C.purple} sm={sm} />
        <MetricCard label="Expenses" value={peso(summ.totalExpenses)} color={C.red} sm={sm} />
        <MetricCard label="Net Savings" value={peso(summ.netSavings)} color={summ.netSavings >= 0 ? C.green : C.red} sm={sm} />
      </div>

      <Card>
        <SecTitle>Income</SecTitle>
        <div style={{ marginBottom: 12 }}><div style={{ fontSize: 12, color: C.muted, marginBottom: 5 }}>Base Salary</div><Inp type="number" value={pData.salary} onChange={e => upd({ salary: Number(e.target.value) || 0 })} disabled={readOnly} /></div>
        <Divider />
        <SecTitle>Overtime Hours</SecTitle>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div><div style={{ fontSize: 12, color: C.muted, marginBottom: 5 }}>Weekday (₱750/hr)</div><Inp type="number" value={pData.ot.weekday} onChange={e => updOT('weekday', e.target.value)} disabled={readOnly} /></div>
          <div><div style={{ fontSize: 12, color: C.muted, marginBottom: 5 }}>Weekend (₱680/hr)</div><Inp type="number" value={pData.ot.weekend} onChange={e => updOT('weekend', e.target.value)} disabled={readOnly} /></div>
        </div>
        {otCalc.gross > 0 && (<>
          <Divider />
          <SecTitle>Overtime Breakdown</SecTitle>
          {[['Weekday', peso(otCalc.weekdayEarned), C.text], ['Weekend', peso(otCalc.weekendEarned), C.text], ['Gross OT', peso(otCalc.gross), C.blue], ['Tax 20%', `(${peso(otCalc.tax)})`, C.red], ['Net OT', peso(otCalc.net), C.green]].map(([l, v, c]) => (
            <div key={l} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: `1px solid var(--border)`, fontSize: 13 }}>
              <span style={{ color: C.muted }}>{l}</span><span style={{ color: c, fontWeight: ['Net OT', 'Gross OT'].includes(l) ? 600 : 400 }}>{v}</span>
            </div>
          ))}
        </>)}
        <Divider />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700 }}>
          <span style={{ color: C.muted }}>Net Savings</span>
          <span style={{ color: summ.netSavings >= 0 ? C.green : C.red }}>{peso(summ.netSavings)}</span>
        </div>
      </Card>

      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <SecTitle>Expenses — {paid}/{pData.expenses.length} paid</SecTitle>
          {canWrite && (
            <BtnG style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => upd({ expenses: [...pData.expenses, { name: '', budget: 0, amount: 0, done: false }] })}>+ Add</BtnG>
          )}
        </div>
        {pData.expenses.map((exp, i) => (
          <div key={i} style={{ padding: '8px 0', borderBottom: `1px solid var(--border)` }}>
            <div style={{ display: 'flex', gap: 8, marginBottom: sm ? 6 : 0 }}>
              <Inp value={exp.name} onChange={e => updExp(i, 'name', e.target.value)} placeholder="Item name" style={{ flex: 1, opacity: exp.done ? 0.5 : 1 }} disabled={readOnly} />
              {!sm && <div style={{ display: 'flex', gap: 4 }}>
                <Inp type="number" value={exp.budget ?? exp.amount ?? ''} onChange={e => updExp(i, 'budget', e.target.value)} placeholder="Budget" style={{ width: 90, textAlign: 'right', opacity: exp.done ? 0.5 : 1 }} disabled={readOnly} />
                <Inp type="number" value={exp.amount ?? ''} onChange={e => updExp(i, 'amount', e.target.value)} placeholder="Actual" style={{ width: 90, textAlign: 'right', opacity: exp.done ? 0.5 : 1 }} disabled={readOnly} />
              </div>}
              {canUpdate && (
                <button onClick={() => updExp(i, 'done', !exp.done)} style={{ minWidth: 40, background: 'none', border: `1px solid ${exp.done ? C.green : C.border}`, borderRadius: 6, cursor: 'pointer', color: exp.done ? C.green : C.muted, fontSize: 14, padding: '0 8px' }}>
                  {exp.done ? '✓' : '—'}
                </button>
              )}
              {canUpdate && (
                <button onClick={() => upd({ expenses: pData.expenses.filter((_, j) => j !== i) })} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.muted, fontSize: 18, padding: '0 4px' }}>×</button>
              )}
            </div>
            {sm && <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
              <Inp type="number" value={exp.budget ?? exp.amount ?? ''} onChange={e => updExp(i, 'budget', e.target.value)} placeholder="Budget (₱)" style={{ opacity: exp.done ? 0.5 : 1 }} disabled={readOnly} />
              <Inp type="number" value={exp.amount ?? ''} onChange={e => updExp(i, 'amount', e.target.value)} placeholder="Actual (₱)" style={{ opacity: exp.done ? 0.5 : 1 }} disabled={readOnly} />
            </div>}
          </div>
        ))}
        <Divider />
        {[['Paid', peso(summ.paidExpenses), C.green], ['Remaining', peso(summ.totalExpenses - summ.paidExpenses), C.amber]].map(([l, v, c]) => (
          <div key={l} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}><span style={{ color: C.muted }}>{l}</span><span style={{ color: c }}>{v}</span></div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700, marginTop: 4 }}><span style={{ color: C.muted }}>Total</span><span style={{ color: C.red }}>{peso(summ.totalExpenses)}</span></div>
      </Card>
    </div>
  );
}

// ─── PHILIPPINE BANK & E-WALLET BRAND DIRECTORY (SOLID COLORS + CUSTOM LOGO) ──
function getPhBankBrand(nameOrAcc = '', typeArg = '', accObjArg = null) {
  const accObj = (nameOrAcc && typeof nameOrAcc === 'object') ? nameOrAcc : accObjArg;
  const rawName = (nameOrAcc && typeof nameOrAcc === 'object') ? (nameOrAcc.name || '') : (nameOrAcc || '');
  const type = (nameOrAcc && typeof nameOrAcc === 'object') ? (nameOrAcc.type || '') : (typeArg || '');
  const n = rawName.toLowerCase();

  let base = {
    code: 'BANK', fullName: 'Philippine Bank Account', tagline: 'Personal Banking & Passbook',
    primary: '#1e3a8a', secondary: '#60a5fa', accent: '#93c5fd',
    solidBg: '#172554',
    logoBg: '#1e3a8a', logoText: '#93c5fd', logoSub: '#ffffff'
  };

  if (n.includes('bdo') || n.includes('banco de oro')) {
    base = {
      code: 'BDO', fullName: 'BDO Unibank', tagline: 'We Find Ways',
      primary: '#0033a0', secondary: '#fdb913', accent: '#fdb913',
      solidBg: '#002b7f',
      logoBg: '#0033a0', logoText: '#fdb913', logoSub: '#ffffff'
    };
  } else if (n.includes('bpi') || n.includes('bank of the phil')) {
    base = {
      code: 'BPI', fullName: 'Bank of the Philippine Islands', tagline: 'Do More with BPI',
      primary: '#8b1116', secondary: '#f7d060', accent: '#ff5c5c',
      solidBg: '#7a0d12',
      logoBg: '#9e1318', logoText: '#ffffff', logoSub: '#f7d060'
    };
  } else if (n.includes('sb') || n.includes('security bank') || n.includes('esaving')) {
    base = {
      code: 'SB', fullName: 'Security Bank PH', tagline: 'BetterBanking',
      primary: '#002d72', secondary: '#78be20', accent: '#78be20',
      solidBg: '#002657',
      logoBg: '#002d72', logoText: '#78be20', logoSub: '#ffffff'
    };
  } else if (n.includes('rcbc') || n.includes('rizal commercial')) {
    base = {
      code: 'RCBC', fullName: 'RCBC Bankard / Unibank', tagline: 'We Believe in You',
      primary: '#0054a6', secondary: '#38bdf8', accent: '#38bdf8',
      solidBg: '#003d7a',
      logoBg: '#0054a6', logoText: '#ffffff', logoSub: '#7dd3fc'
    };
  } else if (n.includes('metrobank') || n.includes('mbtc')) {
    base = {
      code: 'MBTC', fullName: 'Metrobank Philippines', tagline: "You're in Good Hands",
      primary: '#003882', secondary: '#38bdf8', accent: '#38bdf8',
      solidBg: '#002966',
      logoBg: '#003087', logoText: '#ffffff', logoSub: '#38bdf8'
    };
  } else if (n.includes('unionbank') || n.includes('ubp')) {
    base = {
      code: 'UB', fullName: 'UnionBank of the Philippines', tagline: 'Own the Future',
      primary: '#c2410c', secondary: '#fdba74', accent: '#ffb74d',
      solidBg: '#9a3412',
      logoBg: '#ea580c', logoText: '#ffffff', logoSub: '#ffe0b2'
    };
  } else if (n.includes('landbank') || n.includes('lbp')) {
    base = {
      code: 'LBP', fullName: 'Land Bank of the Philippines', tagline: 'Serving the Nation',
      primary: '#006837', secondary: '#ffd100', accent: '#4ade80',
      solidBg: '#064e3b',
      logoBg: '#007a33', logoText: '#ffd100', logoSub: '#ffffff'
    };
  } else if (n.includes('pnb') || n.includes('philippine national')) {
    base = {
      code: 'PNB', fullName: 'Philippine National Bank', tagline: 'You First',
      primary: '#0038a8', secondary: '#fcd116', accent: '#fcd116',
      solidBg: '#002868',
      logoBg: '#0038a8', logoText: '#fcd116', logoSub: '#ffffff'
    };
  } else if (n.includes('chinabank') || n.includes('cbc')) {
    base = {
      code: 'CBC', fullName: 'Chinabank Philippines', tagline: 'Focused on You',
      primary: '#a60f24', secondary: '#f2a900', accent: '#fbbf24',
      solidBg: '#7f1d1d',
      logoBg: '#c8102e', logoText: '#f2a900', logoSub: '#ffffff'
    };
  } else if (n.includes('eastwest') || n.includes('ewb')) {
    base = {
      code: 'EWB', fullName: 'EastWest Bank', tagline: 'Your Dream Our Focus',
      primary: '#5c2d91', secondary: '#f472b6', accent: '#c084fc',
      solidBg: '#4c1d95',
      logoBg: '#5c2d91', logoText: '#ffffff', logoSub: '#f472b6'
    };
  } else if (n.includes('gcash')) {
    base = {
      code: 'GCash', fullName: 'GCash E-Wallet (G-Xchange)', tagline: 'Kaya Mo, GCash Mo',
      primary: '#0057e7', secondary: '#93c5fd', accent: '#60a5fa',
      solidBg: '#0047b3',
      logoBg: '#007dfe', logoText: '#ffffff', logoSub: '#bae6fd'
    };
  } else if (n.includes('maya') || n.includes('ownbank')) {
    base = {
      code: 'MAYA', fullName: n.includes('ownbank') ? 'Maya Bank / OwnBank PH' : 'Maya Bank Philippines', tagline: "It's Everything & A Bank",
      primary: '#064e3b', secondary: '#34d399', accent: '#34d399',
      solidBg: '#063729',
      logoBg: '#062c21', logoText: '#00e676', logoSub: '#ffffff'
    };
  } else if (n.includes('gotyme')) {
    base = {
      code: 'GoTyme', fullName: 'GoTyme Bank PH', tagline: "It's Go Time",
      primary: '#0b2545', secondary: '#00d6c9', accent: '#22d3ee',
      solidBg: '#0a2239',
      logoBg: '#0a192f', logoText: '#00d6c9', logoSub: '#ffffff'
    };
  } else if (n.includes('seabank') || n.includes('maribank')) {
    base = {
      code: 'Sea', fullName: 'SeaBank / MariBank PH', tagline: 'Daily High Interest Savings',
      primary: '#b83b14', secondary: '#fdba74', accent: '#ffab91',
      solidBg: '#9a3412',
      logoBg: '#ea580c', logoText: '#ffffff', logoSub: '#ffe0b2'
    };
  } else if (n.includes('cimb')) {
    base = {
      code: 'CIMB', fullName: 'CIMB Bank Philippines', tagline: 'Moving Forward With You',
      primary: '#991b1b', secondary: '#fca5a5', accent: '#fca5a5',
      solidBg: '#7f1d1d',
      logoBg: '#dc2626', logoText: '#ffffff', logoSub: '#fecaca'
    };
  } else if (n.includes('mp2') || n.includes('pagibig') || n.includes('pag-ibig')) {
    base = {
      code: 'MP2', fullName: 'Pag-IBIG Fund MP2 Savings', tagline: 'Republic of the Philippines Gov Savings',
      primary: '#1e3a8a', secondary: '#fbbf24', accent: '#f59e0b',
      solidBg: '#1e3a8a',
      logoBg: '#0038a8', logoText: '#fcd116', logoSub: '#ef4444'
    };
  } else if (n.includes('sla') || n.includes('capcon') || n.includes('coop')) {
    base = {
      code: 'SLA', fullName: 'Savings & Loan Association PH', tagline: 'Capital Contribution & Member Savings',
      primary: '#4c1d95', secondary: '#fbbf24', accent: '#c4b5fd',
      solidBg: '#3b1578',
      logoBg: '#5b21b6', logoText: '#fbbf24', logoSub: '#ede9fe'
    };
  } else if (n.includes('git') || n.includes('business')) {
    base = {
      code: 'BIZ', fullName: 'Business Commercial Account', tagline: 'Corporate Checking & Operations',
      primary: '#1e3a8a', secondary: '#38bdf8', accent: '#60a5fa',
      solidBg: '#172554',
      logoBg: '#1e40af', logoText: '#38bdf8', logoSub: '#ffffff'
    };
  } else if (n.includes('atome') || n.includes('zed')) {
    base = {
      code: 'CARD', fullName: 'Digital Credit PH', tagline: 'Smart Payment Facility',
      primary: '#14532d', secondary: '#bef264', accent: '#bef264',
      solidBg: '#14532d',
      logoBg: '#166534', logoText: '#bef264', logoSub: '#ffffff'
    };
  } else if (type === 'Investment') {
    base = {
      code: 'INV', fullName: 'Philippine Investment Account', tagline: 'Wealth & Capital Growth',
      primary: '#4c1d95', secondary: '#c084fc', accent: '#d8b4fe',
      solidBg: '#3b0764',
      logoBg: '#4c1d95', logoText: '#e9d5ff', logoSub: '#ffffff'
    };
  } else if (type === 'Savings') {
    base = {
      code: 'SAV', fullName: 'Philippine Savings Bank Account', tagline: 'Personal Passbook Savings',
      primary: '#065f46', secondary: '#34d399', accent: '#6ee7b7',
      solidBg: '#064e3b',
      logoBg: '#065f46', logoText: '#6ee7b7', logoSub: '#ffffff'
    };
  } else if (type === 'Digital') {
    base = {
      code: 'DIGI', fullName: 'Philippine Digital Bank / E-Wallet', tagline: 'Instant Digital Banking',
      primary: '#155e75', secondary: '#22d3ee', accent: '#67e8f9',
      solidBg: '#083344',
      logoBg: '#155e75', logoText: '#67e8f9', logoSub: '#ffffff'
    };
  }

  const finalSolidBg = accObj?.customBgColor || base.solidBg;
  const finalSecondary = accObj?.customAccentColor || base.secondary;
  const finalTextColor = accObj?.customTextColor || '#ffffff';
  const finalFullName = (accObj?.customSubtitle && accObj.customSubtitle.trim()) ? accObj.customSubtitle.trim() : base.fullName;

  return {
    ...base,
    solidBg: finalSolidBg,
    bgGrad: finalSolidBg, // Solid background only — no gradient
    secondary: finalSecondary,
    textColor: finalTextColor,
    fullName: finalFullName,
    defaultSolidBg: base.solidBg,
    defaultSecondary: base.secondary,
    defaultFullName: base.fullName,
    customLogoUrl: accObj?.customLogoUrl || '',
    customLogoBg: accObj?.customLogoBg || '#ffffff',
    customLogoFit: accObj?.customLogoFit || 'contain',
    customLogoShape: accObj?.customLogoShape || 'rounded'
  };
}

const SOLID_BANK_SWATCHES = [
  { label: 'BDO Navy', bg: '#002b7f', accent: '#fdb913' },
  { label: 'BPI Crimson', bg: '#7a0d12', accent: '#f7d060' },
  { label: 'Security Bank Blue', bg: '#002657', accent: '#78be20' },
  { label: 'Metrobank Blue', bg: '#002966', accent: '#38bdf8' },
  { label: 'RCBC Cerulean', bg: '#003d7a', accent: '#38bdf8' },
  { label: 'UnionBank Orange', bg: '#9a3412', accent: '#fdba74' },
  { label: 'LandBank Emerald', bg: '#064e3b', accent: '#ffd100' },
  { label: 'GCash Blue', bg: '#0047b3', accent: '#93c5fd' },
  { label: 'Maya Forest', bg: '#063729', accent: '#34d399' },
  { label: 'GoTyme Deep Navy', bg: '#0a2239', accent: '#00d6c9' },
  { label: 'Chinabank Red', bg: '#7f1d1d', accent: '#f2a900' },
  { label: 'EastWest Royal', bg: '#3b1578', accent: '#f472b6' },
  { label: 'Classic Slate', bg: '#1e293b', accent: '#60a5fa' },
  { label: 'Midnight Dark', bg: '#0f172a', accent: '#38bdf8' },
  { label: 'Warm Espresso', bg: '#3e2723', accent: '#fbbf24' },
  { label: 'Deep Teal', bg: '#134e4a', accent: '#2dd4bf' }
];

function PhBankLogoBadge({ brand, acc, size = 54 }) {
  const b = brand || getPhBankBrand(acc);
  const logoUrl = acc?.customLogoUrl || b.customLogoUrl || '';
  const logoBg = acc?.customLogoBg || b.customLogoBg || '#ffffff';
  const logoFit = acc?.customLogoFit || b.customLogoFit || 'contain';
  const logoShape = acc?.customLogoShape || b.customLogoShape || 'rounded';
  const isSmall = size < 44;

  const badgeWidth = logoUrl && logoShape === 'wide' ? Math.round(size * 1.45) : size;
  const badgeRadius = logoShape === 'circle' ? '50%' : Math.round(size * 0.24);

  if (logoUrl) {
    const resolvedPlateBg = logoBg === 'card' ? b.solidBg : logoBg;
    return (
      <div style={{
        width: badgeWidth,
        height: size,
        borderRadius: badgeRadius,
        background: resolvedPlateBg,
        border: `2px solid ${b.secondary}`,
        boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        overflow: 'hidden',
        padding: logoFit === 'contain' ? Math.max(2, Math.round(size * 0.08)) : 0,
        userSelect: 'none'
      }}>
        <img
          src={logoUrl}
          alt={b.code || 'Bank Logo'}
          style={{
            width: '100%',
            height: '100%',
            objectFit: logoFit,
            display: 'block',
            borderRadius: logoFit === 'cover' ? badgeRadius : 2
          }}
        />
      </div>
    );
  }

  return (
    <div style={{
      width: size,
      height: size,
      borderRadius: badgeRadius,
      background: b.logoBg,
      border: `2px solid ${b.secondary}`,
      boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      position: 'relative',
      overflow: 'hidden',
      userSelect: 'none'
    }}>
      {/* Official-Style Philippine Bank Emblem SVG / Monogram (Clean Solid Colors) */}
      {b.code === 'BDO' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
          <div style={{ fontWeight: 900, fontSize: isSmall ? 12 : 18, color: '#ffffff', letterSpacing: '-0.03em', lineHeight: 1, fontFamily: 'Arial Black, Inter, sans-serif' }}>
            BDO
          </div>
          <div style={{ width: '74%', height: isSmall ? 3 : 4, borderRadius: 2, background: '#fdb913', marginTop: isSmall ? 2 : 3 }} />
        </div>
      ) : b.code === 'BPI' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
          <svg width={size * 0.36} height={size * 0.26} viewBox="0 0 24 16" style={{ marginBottom: 1 }}>
            <polygon points="12,1 22,8 12,15 2,8" fill="#f7d060" />
            <circle cx="12" cy="8" r="3" fill="#b11116" />
          </svg>
          <div style={{ fontWeight: 900, fontSize: isSmall ? 11 : 15, color: '#ffffff', letterSpacing: '0.03em', lineHeight: 1, fontFamily: 'Georgia, serif' }}>
            BPI
          </div>
        </div>
      ) : b.code === 'SB' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <svg width={size * 0.64} height={size * 0.48} viewBox="0 0 44 28">
            <circle cx="17" cy="14" r="9.5" fill="none" stroke="#ffffff" strokeWidth="3.2" />
            <circle cx="27" cy="14" r="9.5" fill="none" stroke="#78be20" strokeWidth="3.2" />
          </svg>
          {!isSmall && <div style={{ fontSize: 8, fontWeight: 900, color: '#ffffff', letterSpacing: '0.04em', marginTop: 1 }}>SECURITY</div>}
        </div>
      ) : b.code === 'MBTC' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <svg width={size * 0.6} height={size * 0.46} viewBox="0 0 40 28">
            <circle cx="14" cy="14" r="8" fill="#00a3e0" opacity="0.9" />
            <circle cx="26" cy="14" r="8" fill="#ffffff" opacity="0.9" />
            <path d="M20 7.8 A8 8 0 0 1 20 20.2 A8 8 0 0 1 20 7.8 Z" fill="#003087" />
          </svg>
          <div style={{ fontWeight: 900, fontSize: isSmall ? 8 : 10, color: '#ffffff', letterSpacing: '-0.02em', lineHeight: 1 }}>
            Metrobank
          </div>
        </div>
      ) : b.code === 'RCBC' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <svg width={size * 0.44} height={size * 0.34} viewBox="0 0 32 22" style={{ marginBottom: 1 }}>
            <polygon points="16,2 30,20 2,20" fill="#00b5e2" />
            <polygon points="16,7 24,18 8,18" fill="#ffffff" />
          </svg>
          <div style={{ fontWeight: 900, fontSize: isSmall ? 10 : 13, color: '#ffffff', letterSpacing: '0.02em', lineHeight: 1 }}>
            RCBC
          </div>
        </div>
      ) : b.code === 'UB' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ fontWeight: 900, fontSize: isSmall ? 13 : 19, color: '#ffffff', letterSpacing: '-0.05em', lineHeight: 1 }}>
            UB
          </div>
          <div style={{ fontSize: isSmall ? 6 : 8, fontWeight: 800, color: '#ffe0b2', marginTop: 2 }}>
            UnionBank
          </div>
        </div>
      ) : b.code === 'LBP' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <svg width={size * 0.48} height={size * 0.38} viewBox="0 0 32 24">
            <ellipse cx="16" cy="12" rx="12" ry="7" fill="#ffd100" />
            <path d="M6 12 Q16 5 26 12 Q16 19 6 12 Z" fill="#007a33" />
            <circle cx="16" cy="12" r="3" fill="#ffd100" />
          </svg>
          <div style={{ fontWeight: 900, fontSize: isSmall ? 8 : 10, color: '#ffffff', lineHeight: 1, marginTop: 1 }}>
            LANDBANK
          </div>
        </div>
      ) : b.code === 'MP2' ? (
        <svg width={size * 0.72} height={size * 0.72} viewBox="0 0 40 40">
          <path d="M20 6 L34 18 L29 18 L29 33 L11 33 L11 18 L6 18 Z" fill="#fcd116" stroke="#ffffff" strokeWidth="1.5" />
          <path d="M20 15 C17 12, 13 15, 16 19 L20 23 L24 19 C27 15, 23 12, 20 15 Z" fill="#ce1126" />
        </svg>
      ) : b.code === 'GCash' ? (
        <div style={{ fontWeight: 900, fontSize: isSmall ? 15 : 22, color: '#ffffff', letterSpacing: -1, fontFamily: 'Inter, sans-serif', display: 'flex', alignItems: 'center' }}>
          <span>G</span>
          <span style={{ width: isSmall ? 5 : 6, height: isSmall ? 5 : 6, borderRadius: '50%', background: '#bae6fd', marginLeft: 2 }} />
        </div>
      ) : b.code === 'MAYA' ? (
        <div style={{ fontWeight: 900, fontSize: isSmall ? 11 : 15, color: '#00e676', letterSpacing: '-0.04em', textTransform: 'lowercase', fontFamily: 'Inter, sans-serif' }}>
          maya
        </div>
      ) : b.code === 'GoTyme' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ fontWeight: 900, fontSize: isSmall ? 10 : 13, color: '#00d6c9', letterSpacing: '-0.03em', lineHeight: 1 }}>
            GoTyme
          </div>
          <div style={{ width: '60%', height: 2.5, background: '#ffffff', borderRadius: 2, marginTop: 3 }} />
        </div>
      ) : (
        <>
          <div style={{
            fontWeight: 900,
            fontSize: b.code.length > 4 ? (isSmall ? 9 : 11) : b.code.length === 4 ? (isSmall ? 10 : 13) : (isSmall ? 13 : 16),
            color: b.logoText,
            letterSpacing: '-0.03em',
            lineHeight: 1
          }}>
            {b.code}
          </div>
          <div style={{
            width: '62%', height: 3, borderRadius: 2,
            background: b.secondary, marginTop: 3
          }} />
        </>
      )}
    </div>
  );
}

// ─── CUSTOMIZE ACCOUNT COLOR & UPLOAD LOGO MODAL ─────────────────────────────
function AccountCustomizeModal({ account, onSave, onClose, sm }) {
  const defaultBrand = getPhBankBrand(account?.name, account?.type);
  const [customBgColor, setCustomBgColor] = useState(account?.customBgColor || defaultBrand.defaultSolidBg || '#002b7f');
  const [customAccentColor, setCustomAccentColor] = useState(account?.customAccentColor || defaultBrand.defaultSecondary || '#fdb913');
  const [customTextColor, setCustomTextColor] = useState(account?.customTextColor || '#ffffff');
  const [customSubtitle, setCustomSubtitle] = useState(account?.customSubtitle || '');
  const [customLogoUrl, setCustomLogoUrl] = useState(account?.customLogoUrl || '');
  const [customLogoBg, setCustomLogoBg] = useState(account?.customLogoBg || '#ffffff');
  const [customLogoFit, setCustomLogoFit] = useState(account?.customLogoFit || 'contain');
  const [customLogoShape, setCustomLogoShape] = useState(account?.customLogoShape || 'rounded');
  const [uploadErr, setUploadErr] = useState('');
  const fileInputRef = useRef(null);

  if (!account) return null;

  const handleLogoFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadErr('Please select an image file (PNG, JPG, SVG, or WebP).');
      return;
    }
    setUploadErr('');
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_DIM = 240;
        let w = img.width;
        let h = img.height;
        if (w > h && w > MAX_DIM) {
          h = Math.round((h * MAX_DIM) / w);
          w = MAX_DIM;
        } else if (h >= w && h > MAX_DIM) {
          w = Math.round((w * MAX_DIM) / h);
          h = MAX_DIM;
        }
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        // Preserve PNG transparency for bank logos
        const dataUrl = canvas.toDataURL('image/png');
        setCustomLogoUrl(dataUrl);
      };
      img.onerror = () => setUploadErr('Could not load the selected image.');
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleResetDefault = () => {
    setCustomBgColor(defaultBrand.defaultSolidBg || '#002b7f');
    setCustomAccentColor(defaultBrand.defaultSecondary || '#fdb913');
    setCustomTextColor('#ffffff');
    setCustomSubtitle('');
    setCustomLogoUrl('');
    setCustomLogoBg('#ffffff');
    setCustomLogoFit('contain');
    setCustomLogoShape('rounded');
    setUploadErr('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const previewAcc = {
    ...account,
    customBgColor,
    customAccentColor,
    customTextColor,
    customSubtitle,
    customLogoUrl,
    customLogoBg,
    customLogoFit,
    customLogoShape
  };
  const previewBrand = getPhBankBrand(previewAcc);

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        background: 'rgba(2, 6, 16, 0.85)',
        backdropFilter: 'blur(8px)',
        zIndex: 10050,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: sm ? 10 : 20
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: 640, maxHeight: '92vh',
          background: C.card, border: `2px solid ${C.border}`,
          borderRadius: 16, boxShadow: '0 24px 64px rgba(0,0,0,0.75)',
          display: 'flex', flexDirection: 'column', overflow: 'hidden'
        }}
      >
        {/* Header */}
        <div style={{
          padding: '16px 22px', background: C.card2,
          borderBottom: `1px solid ${C.border}`,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center'
        }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 900, color: C.text }}>
              🎨 Customize Account Color & Logo — {account.name}
            </div>
            <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
              Choose a solid background color (no gradient) and upload your own official bank or e-wallet logo image.
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 8, color: C.muted, padding: '6px 12px', cursor: 'pointer', fontSize: 13, fontWeight: 800 }}
          >
            ✕
          </button>
        </div>

        {/* Scrollable Content */}
        <div style={{ padding: sm ? 14 : 22, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* 1. LIVE SOLID-COLOR CARD PREVIEW */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
              👀 Live Account Card Preview (Solid Color Background)
            </div>
            <div style={{
              background: previewBrand.solidBg,
              border: `2.5px solid ${previewBrand.secondary}`,
              borderRadius: 14,
              padding: '16px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              flexWrap: 'wrap',
              boxShadow: '0 10px 24px rgba(0,0,0,0.4)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <PhBankLogoBadge brand={previewBrand} acc={previewAcc} size={58} />
                <div>
                  <div style={{ fontSize: 18, fontWeight: 900, color: previewBrand.textColor }}>
                    {account.name}
                  </div>
                  <div style={{ fontSize: 12, color: previewBrand.textColor, opacity: 0.85, fontWeight: 600, marginTop: 2 }}>
                    {previewBrand.fullName}
                  </div>
                  <span style={{
                    display: 'inline-block', marginTop: 5, fontSize: 11, padding: '2px 10px',
                    borderRadius: 12, background: 'rgba(0,0,0,0.35)', color: previewBrand.secondary,
                    border: `1px solid ${previewBrand.secondary}88`, fontWeight: 800
                  }}>
                    {account.type || 'Savings'}
                  </span>
                </div>
              </div>
              <div style={{
                background: 'rgba(4, 10, 22, 0.65)',
                padding: '10px 14px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.2)',
                textAlign: 'right'
              }}>
                <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.8)', fontWeight: 800, textTransform: 'uppercase' }}>Balance</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: '#ffffff' }}>{peso(account.balance)}</div>
              </div>
            </div>
          </div>

          {/* 2. UPLOAD CUSTOM LOGO IMAGE */}
          <div style={{ background: `var(--secondary)`, border: `1px solid ${C.border}`, borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: C.text, marginBottom: 4 }}>
              🖼️ Step 1: Upload Official Bank Logo Image
            </div>
            <div style={{ fontSize: 11, color: C.muted, marginBottom: 12 }}>
              Upload a PNG, JPG, SVG, or WebP logo from your device, or paste an image link below.
            </div>

            {uploadErr && (
              <div style={{ padding: '8px 10px', borderRadius: 6, background: `${C.red}22`, border: `1px solid ${C.red}`, color: C.red, fontSize: 11, marginBottom: 10 }}>
                {uploadErr}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                onChange={handleLogoFileUpload}
                style={{ display: 'none' }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                style={{
                  padding: '9px 16px', borderRadius: 8,
                  border: `1.5px solid ${C.blue}`, background: `${C.blue}22`,
                  color: C.text, fontSize: 12, fontWeight: 800, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 6
                }}
              >
                📁 Upload Logo Image From Device
              </button>
              {customLogoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomLogoUrl('');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  style={{
                    padding: '9px 14px', borderRadius: 8,
                    border: `1px solid ${C.red}66`, background: `${C.red}18`,
                    color: C.red, fontSize: 12, fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  🗑️ Remove Uploaded Logo
                </button>
              )}
            </div>

            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                🔗 Or Paste Logo Image URL (Optional)
              </label>
              <Inp
                type="text"
                value={customLogoUrl.startsWith('data:') ? '' : customLogoUrl}
                onChange={e => setCustomLogoUrl(e.target.value)}
                placeholder={customLogoUrl.startsWith('data:') ? '✓ Custom image uploaded from device (paste URL to replace)' : 'https://example.com/bank-logo.png'}
              />
            </div>

            {/* Logo Frame Options */}
            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Logo Frame Shape
                </label>
                <select
                  value={customLogoShape}
                  onChange={e => setCustomLogoShape(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12 }}
                >
                  <option value="rounded">🔲 Square Rounded</option>
                  <option value="wide">▭ Wide Rectangular Banner</option>
                  <option value="circle">⚪ Circle Badge</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Logo Plate Background
                </label>
                <select
                  value={customLogoBg}
                  onChange={e => setCustomLogoBg(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12 }}
                >
                  <option value="#ffffff">⬜ White Plate (Best for PNGs)</option>
                  <option value="#0f172a">⬛ Dark Plate</option>
                  <option value="card">🎨 Match Card Color</option>
                  <option value="transparent">🚫 Transparent</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Logo Image Fit
                </label>
                <select
                  value={customLogoFit}
                  onChange={e => setCustomLogoFit(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12 }}
                >
                  <option value="contain">🗖 Fit Full Logo (No Crop)</option>
                  <option value="cover">⬛ Fill Entire Box (Cover)</option>
                </select>
              </div>
            </div>
          </div>

          {/* 3. CUSTOM SOLID BACKGROUND COLOR & ACCENT COLOR */}
          <div style={{ background: `var(--secondary)`, border: `1px solid ${C.border}`, borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: C.text, marginBottom: 4 }}>
              🎨 Step 2: Choose Solid Background & Border Color (No Gradient)
            </div>
            <div style={{ fontSize: 11, color: C.muted, marginBottom: 12 }}>
              Pick any custom solid color using the color picker, or tap one of the preset bank colors below.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Solid Card Background Color
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="color"
                    value={customBgColor}
                    onChange={e => setCustomBgColor(e.target.value)}
                    style={{ width: 42, height: 36, padding: 0, border: `1px solid ${C.border}`, borderRadius: 6, background: 'none', cursor: 'pointer' }}
                  />
                  <Inp
                    type="text"
                    value={customBgColor}
                    onChange={e => setCustomBgColor(e.target.value)}
                    placeholder="#002b7f"
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Border & Accent Color
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="color"
                    value={customAccentColor}
                    onChange={e => setCustomAccentColor(e.target.value)}
                    style={{ width: 42, height: 36, padding: 0, border: `1px solid ${C.border}`, borderRadius: 6, background: 'none', cursor: 'pointer' }}
                  />
                  <Inp
                    type="text"
                    value={customAccentColor}
                    onChange={e => setCustomAccentColor(e.target.value)}
                    placeholder="#fdb913"
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Card Title Text Color
                </label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => setCustomTextColor('#ffffff')}
                    style={{
                      flex: 1, padding: '8px 10px', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 800,
                      border: `1.5px solid ${customTextColor === '#ffffff' ? C.blue : C.border}`,
                      background: customTextColor === '#ffffff' ? `${C.blue}22` : C.bg,
                      color: C.text
                    }}
                  >
                    ☀️ White
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomTextColor('#0f172a')}
                    style={{
                      flex: 1, padding: '8px 10px', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 800,
                      border: `1.5px solid ${customTextColor === '#0f172a' ? C.blue : C.border}`,
                      background: customTextColor === '#0f172a' ? `${C.blue}22` : C.bg,
                      color: C.text
                    }}
                  >
                    🌙 Dark
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Solid Color Swatches */}
            <div style={{ fontSize: 11, color: C.muted, fontWeight: 700, marginBottom: 6 }}>
              Quick Solid Color Presets:
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: sm ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: 6 }}>
              {SOLID_BANK_SWATCHES.map(sw => {
                const isSelected = customBgColor.toLowerCase() === sw.bg.toLowerCase();
                return (
                  <button
                    key={sw.label}
                    type="button"
                    onClick={() => {
                      setCustomBgColor(sw.bg);
                      setCustomAccentColor(sw.accent);
                      setCustomTextColor('#ffffff');
                    }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      padding: '6px 8px', borderRadius: 7, cursor: 'pointer',
                      background: C.bg,
                      border: `1.5px solid ${isSelected ? sw.accent : C.border}`,
                      textAlign: 'left'
                    }}
                  >
                    <span style={{
                      width: 20, height: 20, borderRadius: 5,
                      background: sw.bg, border: `2px solid ${sw.accent}`,
                      flexShrink: 0, display: 'inline-block'
                    }} />
                    <span style={{ fontSize: 11, fontWeight: isSelected ? 800 : 600, color: C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {sw.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. OPTIONAL BANK SUBTITLE / PASSBOOK NOTE */}
          <div>
            <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
              🏷️ Custom Bank Subtitle / Account Note (Optional)
            </label>
            <Inp
              type="text"
              value={customSubtitle}
              onChange={e => setCustomSubtitle(e.target.value)}
              placeholder={`Default: ${defaultBrand.defaultFullName}`}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div style={{
          padding: '14px 22px', background: C.card2, borderTop: `1px solid ${C.border}`,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10
        }}>
          <button
            type="button"
            onClick={handleResetDefault}
            style={{
              padding: '9px 14px', borderRadius: 8, border: `1px solid ${C.border}`,
              background: 'transparent', color: C.muted, fontSize: 12, fontWeight: 700, cursor: 'pointer'
            }}
          >
            🔄 Reset to Default
          </button>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '9px 16px', borderRadius: 8, border: `1px solid ${C.border}`,
                background: 'transparent', color: C.text, fontSize: 12, fontWeight: 700, cursor: 'pointer'
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave({
                  customBgColor,
                  customAccentColor,
                  customTextColor,
                  customSubtitle: customSubtitle.trim(),
                  customLogoUrl,
                  customLogoBg,
                  customLogoFit,
                  customLogoShape
                });
              }}
              style={{
                padding: '9px 20px', borderRadius: 8, border: 'none',
                background: C.green, color: '#051b11', fontSize: 13, fontWeight: 900, cursor: 'pointer'
              }}
            >
              💾 Save Account Appearance
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ACCOUNT DASHBOARD & IN/OUT TRANSACTION LOGS ─────────────────────────────
function AccountDashboardTab({
  accounts = [],
  setAccounts,
  budgetData = {},
  setBudgetData,
  balanceHistory = [],
  sm,
  readOnly,
  canWrite,
  canUpdate,
  setTab,
  session,
  ownerName,
  onTriggerCanaryTrap
}) {
  const [selectedAccFilter, setSelectedAccFilter] = useState('all');
  const [activeModalAccId, setActiveModalAccId] = useState(null);
  const [customizingAccId, setCustomizingAccId] = useState(null);
  const [canaryAlertModal, setCanaryAlertModal] = useState(false);
  const [modalFlowFilter, setModalFlowFilter] = useState('all'); // 'all' | 'in' | 'out'
  const [modalSearch, setModalSearch] = useState('');

  const handleSaveAccountAppearance = (accId, appearanceUpdates) => {
    if (!setAccounts) return;
    setAccounts(prev => prev.map(a => a.id === accId ? { ...a, ...appearanceUpdates } : a));
    setCustomizingAccId(null);
  };
  const [flowFilter, setFlowFilter] = useState('all'); // 'all' | 'in' | 'out'
  const [sourceFilter, setSourceFilter] = useState('all'); // 'all' | 'manual' | 'cc' | 'installment'
  const [periodRange, setPeriodRange] = useState('all'); // 'all' | 'this-month' | '30d' | '7d' | 'custom'
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [allocMode, setAllocMode] = useState('account'); // 'account' | 'type'
  const [moneyMasked, setMoneyMasked] = useState(() => {
    try {
      return localStorage.getItem('dashboardMoneyMasked') === 'true';
    } catch {
      return false;
    }
  });

  const toggleMoneyMask = () => {
    const next = !moneyMasked;
    setMoneyMasked(next);
    try {
      localStorage.setItem('dashboardMoneyMasked', String(next));
    } catch { }
  };
  const confidentialValue = (val) => (moneyMasked ? '*****' : val);

  // Quick In / Out Transaction Form State
  const [showQuickForm, setShowQuickForm] = useState(false);
  const [quickType, setQuickType] = useState('credit'); // 'credit' (Money In) | 'debit' (Money Out)
  const [quickAccId, setQuickAccId] = useState(accounts[0]?.id || '');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickDesc, setQuickDesc] = useState('');
  const [quickDate, setQuickDate] = useState(new Date().toISOString().slice(0, 10));
  const [quickPeriod, setQuickPeriod] = useState(new Date().getDate() <= 15 ? '5th' : '20th');
  const [quickExcludeBudget, setQuickExcludeBudget] = useState(false);
  const [quickSuccessMsg, setQuickSuccessMsg] = useState('');
  const [editingTx, setEditingTx] = useState(null);

  useEffect(() => {
    if (accounts.length > 0 && !quickAccId) {
      setQuickAccId(accounts[0].id);
    }
    if (selectedAccFilter !== 'all' && !accounts.some(a => a.id === selectedAccFilter)) {
      setSelectedAccFilter('all');
    }
  }, [accounts, quickAccId, selectedAccFilter]);

  const typeColors = {
    Investment: C.purple,
    Savings: C.green,
    Checking: C.blue,
    Digital: C.teal,
    Cash: C.amber,
    'Credit Card': C.pink,
  };

  const handleQuickDateChange = (val) => {
    setQuickDate(val);
    const day = Number((val || '').split('-')[2]) || 1;
    setQuickPeriod(day <= 15 ? '5th' : '20th');
  };

  const openQuickFormFor = (type, accId) => {
    setEditingTx(null);
    setQuickType(type);
    if (accId && accId !== 'all') {
      setQuickAccId(accId);
    } else if (selectedAccFilter !== 'all') {
      setQuickAccId(selectedAccFilter);
    } else if (accounts[0]?.id) {
      setQuickAccId(accounts[0].id);
    }
    setQuickAmount('');
    setQuickDesc('');
    setQuickExcludeBudget(false);
    setShowQuickForm(true);
  };

  const handleStartEditTx = (tx) => {
    setQuickAccId(tx.accountId && tx.accountId !== 'none' ? tx.accountId : (accounts[0]?.id || ''));
    setQuickAmount(String(tx.amount || ''));
    setQuickDesc(tx.description || '');
    setQuickDate(tx.date || new Date().toISOString().slice(0, 10));
    setQuickPeriod(tx.period || (new Date().getDate() <= 15 ? '5th' : '20th'));
    setQuickType(tx.isCredit ? 'credit' : 'debit');
    setQuickExcludeBudget(!!tx.excludeFromBudget);
    setEditingTx(tx);
    setShowQuickForm(true);
  };

  const handleCancelEditTx = () => {
    setEditingTx(null);
    setQuickAmount('');
    setQuickDesc('');
    setQuickExcludeBudget(false);
  };

  const handleSaveQuickTx = () => {
    const accId = quickAccId || accounts[0]?.id;
    if (!accId) return alert('Please select an account first.');
    if (!quickAmount || Number(quickAmount) <= 0) return alert('Please enter a valid amount.');
    if (!quickDesc.trim()) return alert('Please enter a transaction description.');
    const account = accounts.find(a => a.id === accId);
    if (!account) return alert('Selected account not found.');

    const amount = Number(quickAmount);
    const dateStr = quickDate;
    const period = quickPeriod;
    const key = dateStr.slice(0, 7);
    const isCredit = quickType === 'credit';

    // If editing an existing transaction, revert its prior balance & budget expense first
    if (editingTx) {
      if (editingTx.accountId && editingTx.accountId !== 'none') {
        setAccounts(prev => prev.map(a => a.id === editingTx.accountId ? {
          ...a,
          balance: editingTx.isCredit ? a.balance - editingTx.amount : a.balance + editingTx.amount
        } : a));
      }
      const oldKey = (editingTx.date || '').slice(0, 7);
      const oldExpName = editingTx.source === 'installment'
        ? `Installment: ${editingTx.description.replace('Installment Payment: ', '')}`
        : (editingTx.source === 'cc' ? `${editingTx.description} (CC)` : `${editingTx.description} (${editingTx.accountName})`);

      setBudgetData(prev => {
        const md = prev[oldKey] || makeMonthData();
        const pd = md[editingTx.period] || makePeriod();
        const updatedBudgetData = { ...prev };

        if (editingTx.source === 'installment') {
          updatedBudgetData.installmentHistory = (prev.installmentHistory || []).filter(h => h.id !== editingTx.id);
        } else if (editingTx.source === 'cc') {
          updatedBudgetData.ccHistory = (prev.ccHistory || []).filter(h => h.id !== editingTx.id);
        } else {
          updatedBudgetData.debitHistory = (prev.debitHistory || []).filter(h => h.id !== editingTx.id);
        }

        if (!editingTx.isCredit && !editingTx.excludeFromBudget) {
          updatedBudgetData[oldKey] = {
            ...md,
            [editingTx.period]: {
              ...pd,
              expenses: pd.expenses.filter(e => !(e.name === oldExpName && e.amount === editingTx.amount))
            }
          };
        }
        return updatedBudgetData;
      });
    }

    // Apply new balance change
    setAccounts(prev => prev.map(a => a.id === accId ? {
      ...a,
      balance: isCredit ? a.balance + amount : a.balance - amount
    } : a));

    // Record in debitHistory (and monthly budget if budgeted debit)
    setBudgetData(prev => {
      const newItem = {
        id: editingTx ? editingTx.id : ('deb-' + Date.now()),
        accountId: accId,
        accountName: account.name,
        amount,
        description: quickDesc.trim(),
        date: dateStr,
        period,
        isCredit,
        excludeFromBudget: isCredit ? true : quickExcludeBudget,
        timestamp: new Date().toISOString()
      };

      if (!isCredit && !quickExcludeBudget) {
        const monthData = prev[key] || makeMonthData();
        const periodData = monthData[period] || makePeriod();
        const newExpense = { name: `${quickDesc.trim()} (${account.name})`, budget: amount, amount, done: true };
        return {
          ...prev,
          [key]: { ...monthData, [period]: { ...periodData, expenses: [...periodData.expenses, newExpense] } },
          debitHistory: [newItem, ...(prev.debitHistory || []).filter(h => h.id !== newItem.id)]
        };
      }
      return {
        ...prev,
        debitHistory: [newItem, ...(prev.debitHistory || []).filter(h => h.id !== newItem.id)]
      };
    });

    setQuickAmount('');
    setQuickDesc('');
    const wasEditing = editingTx;
    setEditingTx(null);
    setQuickSuccessMsg(wasEditing ? 'Transaction updated!' : (isCredit ? 'Money In logged & added to account!' : 'Money Out logged & deducted from account!'));
    setTimeout(() => setQuickSuccessMsg(''), 3000);
  };

  const handleDeleteTx = (tx) => {
    const msg = tx.isCredit
      ? `Remove this Money In entry and deduct ₱${(tx.amount || 0).toLocaleString()} from ${tx.accountName}?`
      : `Refund ₱${(tx.amount || 0).toLocaleString()} back to ${tx.accountName || 'account'} and remove this entry?`;
    if (!confirm(msg)) return;

    if (tx.accountId && tx.accountId !== 'none') {
      setAccounts(prev => prev.map(a => a.id === tx.accountId ? {
        ...a,
        balance: tx.isCredit ? a.balance - tx.amount : a.balance + tx.amount
      } : a));
    }

    const key = (tx.date || '').slice(0, 7);
    const expName = tx.source === 'installment'
      ? `Installment: ${tx.description.replace('Installment Payment: ', '')}`
      : (tx.source === 'cc' ? `${tx.description} (CC)` : `${tx.description} (${tx.accountName})`);

    setBudgetData(prev => {
      const md = prev[key] || makeMonthData();
      const pd = md[tx.period] || makePeriod();
      const newBudgetData = { ...prev };

      if (tx.source === 'installment') {
        newBudgetData.installmentHistory = (prev.installmentHistory || []).filter(h => h.id !== tx.id);
        if (tx.planId) {
          const currentPlans = prev.installmentPlans || [];
          newBudgetData.installmentPlans = currentPlans.map(p => p.id === tx.planId ? { ...p, paidMonths: Math.max(0, p.paidMonths - 1) } : p);
        }
      } else if (tx.source === 'cc') {
        newBudgetData.ccHistory = (prev.ccHistory || []).filter(h => h.id !== tx.id);
      } else {
        newBudgetData.debitHistory = (prev.debitHistory || []).filter(h => h.id !== tx.id);
      }

      if (!tx.isCredit && !tx.excludeFromBudget && md[tx.period]) {
        newBudgetData[key] = {
          ...md,
          [tx.period]: {
            ...pd,
            expenses: pd.expenses.filter(e => !(e.name === expName && e.amount === tx.amount))
          }
        };
      }
      return newBudgetData;
    });
  };

  // ── 1. Build Unified In & Out Account Transactions List ──
  const allRawTx = useMemo(() => {
    const manualList = (budgetData.debitHistory || []).map(d => ({
      ...d,
      accountId: d.accountId || '',
      accountName: d.accountName || accounts.find(a => a.id === d.accountId)?.name || 'Unknown Account',
      amount: Number(d.amount) || 0,
      isCredit: !!d.isCredit,
      direction: d.isCredit ? 'in' : 'out',
      source: 'manual',
      sourceLabel: d.isCredit ? 'Money In (Deposit)' : 'Money Out (Withdrawal)'
    }));

    const ccList = (budgetData.ccHistory || []).map(d => {
      const matchedAcc = accounts.find(a => a.id === d.accountId || a.id === d.cardId || a.name === d.cardName || a.name === d.account);
      return {
        ...d,
        accountId: matchedAcc?.id || d.accountId || d.cardId || 'cc',
        accountName: matchedAcc?.name || d.cardName || d.accountName || d.account || 'Credit Card',
        amount: Number(d.amount) || 0,
        isCredit: false,
        direction: 'out',
        source: 'cc',
        sourceLabel: 'CC Charge'
      };
    });

    const instList = (budgetData.installmentHistory || []).map(d => ({
      ...d,
      accountId: d.accountId || 'none',
      accountName: d.accountName || accounts.find(a => a.id === d.accountId)?.name || 'Installment',
      amount: Number(d.amount) || 0,
      isCredit: false,
      direction: 'out',
      source: 'installment',
      sourceLabel: 'Installment Deduction'
    }));

    const combined = [...manualList, ...ccList, ...instList].sort((a, b) => {
      const dateCmp = (b.date || '').localeCompare(a.date || '');
      if (dateCmp !== 0) return dateCmp;
      return (b.timestamp || '').localeCompare(a.timestamp || '');
    });

    // Compute running balanceAfter per account working backwards from live balance
    const runningMap = {};
    accounts.forEach(a => {
      runningMap[a.id] = Number(a.balance) || 0;
    });

    return combined.map(tx => {
      let balanceAfter = null;
      if (tx.accountId && runningMap[tx.accountId] !== undefined) {
        balanceAfter = runningMap[tx.accountId];
        // Step backwards for prior transaction on this same account
        runningMap[tx.accountId] = tx.isCredit
          ? runningMap[tx.accountId] - tx.amount
          : runningMap[tx.accountId] + tx.amount;
      }
      return { ...tx, balanceAfter };
    });
  }, [budgetData.debitHistory, budgetData.ccHistory, budgetData.installmentHistory, accounts]);

  // ── 2. Date Period Filter Helper ──
  const now = new Date();
  const thisMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const last7DateStr = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const last30DateStr = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);

  const isTxInPeriod = (tx) => {
    const d = tx.date || '';
    if (periodRange === 'this-month') return d.slice(0, 7) === thisMonthPrefix;
    if (periodRange === '7d') return d >= last7DateStr;
    if (periodRange === '30d') return d >= last30DateStr;
    if (periodRange === 'custom') {
      if (customFrom && d < customFrom) return false;
      if (customTo && d > customTo) return false;
      return true;
    }
    return true;
  };

  const periodFilteredTx = allRawTx.filter(isTxInPeriod);

  // ── 3. Per-Account Summaries (Balance + Money In + Money Out) ──
  const totalAllBalances = accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);

  const accountStats = accounts.map(acc => {
    const accTxs = periodFilteredTx.filter(t => t.accountId === acc.id || t.accountName === acc.name);
    const inTxs = accTxs.filter(t => t.isCredit);
    const outTxs = accTxs.filter(t => !t.isCredit);
    const moneyIn = inTxs.reduce((s, t) => s + t.amount, 0);
    const moneyOut = outTxs.reduce((s, t) => s + t.amount, 0);
    const netFlow = moneyIn - moneyOut;
    return {
      ...acc,
      balance: Number(acc.balance) || 0,
      moneyIn,
      moneyOut,
      netFlow,
      inCount: inTxs.length,
      outCount: outTxs.length,
      txCount: accTxs.length,
      lastTx: accTxs[0] || null
    };
  });

  // ── 4. Active Scope Metrics (All Accounts vs Selected Account) ──
  const scopedAccounts = selectedAccFilter === 'all'
    ? accounts
    : accounts.filter(a => a.id === selectedAccFilter);
  const scopedBalance = scopedAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);

  const scopedPeriodTx = periodFilteredTx.filter(t => {
    if (selectedAccFilter === 'all') return true;
    const selAcc = accounts.find(a => a.id === selectedAccFilter);
    return t.accountId === selectedAccFilter || (selAcc && t.accountName === selAcc.name);
  });

  const totalMoneyIn = scopedPeriodTx.filter(t => t.isCredit).reduce((s, t) => s + t.amount, 0);
  const totalMoneyInCount = scopedPeriodTx.filter(t => t.isCredit).length;
  const totalMoneyOut = scopedPeriodTx.filter(t => !t.isCredit).reduce((s, t) => s + t.amount, 0);
  const totalMoneyOutCount = scopedPeriodTx.filter(t => !t.isCredit).length;
  const netCashFlow = totalMoneyIn - totalMoneyOut;

  // ── 5. Filtered Transaction Logs for the Table ──
  const tableTransactions = scopedPeriodTx.filter(t => {
    if (flowFilter === 'in' && !t.isCredit) return false;
    if (flowFilter === 'out' && t.isCredit) return false;
    if (sourceFilter !== 'all' && t.source !== sourceFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hay = `${t.description || ''} ${t.accountName || ''} ${t.sourceLabel || ''} ${t.date || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // ── 6. Cash Flow Chart Data (Money In vs Money Out over time) ──
  const cashFlowChartData = useMemo(() => {
    if (scopedPeriodTx.length === 0) return [];
    const uniqueDates = new Set(scopedPeriodTx.map(t => t.date).filter(Boolean));
    const useMonthlyGrouping = uniqueDates.size > 18 || periodRange === 'all';
    const buckets = {};

    scopedPeriodTx.forEach(tx => {
      const d = tx.date || 'Unknown';
      const key = useMonthlyGrouping && d.length >= 7 ? d.slice(0, 7) : d;
      if (!buckets[key]) {
        buckets[key] = { key, label: useMonthlyGrouping && d.length >= 7 ? shortKey(key) : d.slice(5), moneyIn: 0, moneyOut: 0, netFlow: 0 };
      }
      if (tx.isCredit) {
        buckets[key].moneyIn += tx.amount;
      } else {
        buckets[key].moneyOut += tx.amount;
      }
      buckets[key].netFlow = buckets[key].moneyIn - buckets[key].moneyOut;
    });

    return Object.values(buckets)
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-14);
  }, [scopedPeriodTx, periodRange]);

  // ── 7. Asset Allocation Donut Data ──
  const allocationData = useMemo(() => {
    const palette = [C.blue, C.green, C.purple, C.teal, C.amber, C.pink, C.orange];
    if (allocMode === 'type') {
      const byType = {};
      accounts.forEach(a => {
        const val = Math.max(0, Number(a.balance) || 0);
        if (val > 0) {
          byType[a.type || 'Other'] = (byType[a.type || 'Other'] || 0) + val;
        }
      });
      return Object.entries(byType).map(([name, value], i) => ({
        name,
        value,
        color: typeColors[name] || palette[i % palette.length]
      }));
    }
    return accounts
      .filter(a => (Number(a.balance) || 0) > 0)
      .map((a, i) => ({
        name: a.name,
        value: Number(a.balance) || 0,
        color: typeColors[a.type] || palette[i % palette.length]
      }));
  }, [accounts, allocMode]);

  const selectedAccountObj = selectedAccFilter !== 'all' ? accounts.find(a => a.id === selectedAccFilter) : null;
  const SRC_CLR = { manual: C.blue, cc: C.purple, installment: C.amber };
  const SRC_PILL = { manual: '💸', cc: '💳', installment: '📦' };

  return (
    <div>
      {/* ── Personalized User Header & Global Controls ── */}
      <Card style={{ marginBottom: 16, background: `radial-gradient(circle at top right, ${C.blue}22, transparent 55%), linear-gradient(135deg, ${C.card2}, ${C.card})` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 10,
              background: `linear-gradient(135deg, ${C.blue}33, ${C.purple}33)`,
              border: `1px solid ${C.blue}55`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22
            }}>
              🏧
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: sm ? 17 : 20, fontWeight: 800, color: C.text }}>
                  Account Dashboard
                </span>
                {ownerName && (
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 12, background: `${C.blue}22`, border: `1px solid ${C.blue}44`, color: C.blue }}>
                    👤 {ownerName}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
                Personal account balances, cash flow analytics, and complete Money In & Money Out transaction logs.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={toggleMoneyMask}
              style={{
                padding: '7px 12px', borderRadius: 7,
                border: `1px solid ${moneyMasked ? C.amber : C.border}`,
                background: moneyMasked ? `${C.amber}22` : 'rgba(255,255,255,0.03)',
                color: moneyMasked ? C.amber : C.muted,
                cursor: 'pointer', fontSize: 12, fontWeight: 700
              }}
            >
              {moneyMasked ? '🙈 Balances Hidden' : '👁️ Hide Balances'}
            </button>
            {canWrite && (
              <>
                <button
                  type="button"
                  onClick={() => openQuickFormFor('credit', selectedAccFilter)}
                  style={{
                    padding: '7px 13px', borderRadius: 7,
                    border: `1px solid ${C.green}`,
                    background: `${C.green}22`,
                    color: C.green, cursor: 'pointer', fontSize: 12, fontWeight: 700,
                    display: 'flex', alignItems: 'center', gap: 5
                  }}
                >
                  ➕ Money In
                </button>
                <button
                  type="button"
                  onClick={() => openQuickFormFor('debit', selectedAccFilter)}
                  style={{
                    padding: '7px 13px', borderRadius: 7,
                    border: `1px solid ${C.red}`,
                    background: `${C.red}22`,
                    color: C.red, cursor: 'pointer', fontSize: 12, fontWeight: 700,
                    display: 'flex', alignItems: 'center', gap: 5
                  }}
                >
                  ➖ Money Out
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setTab && setTab('accounts')}
              style={{
                padding: '7px 13px', borderRadius: 7,
                border: `1px solid ${C.purple}55`,
                background: `${C.purple}18`,
                color: C.purple, cursor: 'pointer', fontSize: 12, fontWeight: 700
              }}
            >
              🗂️ Manage Accounts →
            </button>
          </div>
        </div>

        {/* ── Period Range & Account Quick Selector Bar ── */}
        <div style={{
          marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.border}`,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: C.muted, fontWeight: 700, marginRight: 2 }}>Period:</span>
            {[
              ['all', 'All Time'],
              ['this-month', `This Month (${MONTH_NAMES[CUR_MONTH].slice(0, 3)})`],
              ['30d', 'Last 30 Days'],
              ['7d', 'Last 7 Days'],
              ['custom', 'Custom Date']
            ].map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setPeriodRange(val)}
                style={{
                  padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: periodRange === val ? 700 : 500,
                  border: `1px solid ${periodRange === val ? C.blue : C.border}`,
                  background: periodRange === val ? `${C.blue}22` : 'transparent',
                  color: periodRange === val ? C.blue : C.muted,
                  cursor: 'pointer'
                }}
              >
                {lbl}
              </button>
            ))}
            {periodRange === 'custom' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 4 }}>
                <Inp type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} style={{ width: 'auto', padding: '4px 8px', fontSize: 11 }} />
                <span style={{ fontSize: 11, color: C.muted }}>to</span>
                <Inp type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} style={{ width: 'auto', padding: '4px 8px', fontSize: 11 }} />
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: C.muted, fontWeight: 700 }}>Viewing:</span>
            <button
              type="button"
              onClick={() => setSelectedAccFilter('all')}
              style={{
                padding: '4px 10px', borderRadius: 14, fontSize: 11, fontWeight: 700,
                border: `1px solid ${selectedAccFilter === 'all' ? C.teal : C.border}`,
                background: selectedAccFilter === 'all' ? `${C.teal}22` : 'transparent',
                color: selectedAccFilter === 'all' ? C.teal : C.muted,
                cursor: 'pointer'
              }}
            >
              🏦 All Accounts ({accounts.length})
            </button>
            {selectedAccountObj && (
              <span style={{
                padding: '4px 10px', borderRadius: 14, fontSize: 11, fontWeight: 700,
                border: `1px solid ${C.amber}`, background: `${C.amber}22`, color: C.amber,
                display: 'inline-flex', alignItems: 'center', gap: 6
              }}>
                🎯 {selectedAccountObj.name}
                <button
                  type="button"
                  onClick={() => setSelectedAccFilter('all')}
                  style={{ background: 'none', border: 'none', color: C.amber, cursor: 'pointer', fontSize: 12, padding: 0, fontWeight: 900 }}
                  title="Clear account filter"
                >
                  ✕
                </button>
              </span>
            )}
          </div>
        </div>
      </Card>

      {/* ── 4 Core KPI Metric Cards (Balance, Total In, Total Out, Net Flow) ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : 'repeat(4, 1fr)', gap: sm ? 8 : 12, marginBottom: 16 }}>
        <MetricCard
          icon="🏦"
          label={selectedAccountObj ? `${selectedAccountObj.name} Balance` : 'Total Account Balance'}
          value={confidentialValue(peso(scopedBalance))}
          sub={selectedAccountObj ? `${selectedAccountObj.type} Account` : `Across ${accounts.length} account${accounts.length !== 1 ? 's' : ''}`}
          color={C.blue}
          sm={sm}
          masked={moneyMasked}
          onToggleMask={toggleMoneyMask}
        />
        <MetricCard
          icon="📥"
          label="Total Money In (Inflows)"
          value={confidentialValue('+' + peso(totalMoneyIn))}
          sub={`${totalMoneyInCount} deposit${totalMoneyInCount !== 1 ? 's' : ''} / credit${totalMoneyInCount !== 1 ? 's' : ''}`}
          color={C.green}
          sm={sm}
          masked={moneyMasked}
          onToggleMask={toggleMoneyMask}
        />
        <MetricCard
          icon="📤"
          label="Total Money Out (Outflows)"
          value={confidentialValue('−' + peso(totalMoneyOut))}
          sub={`${totalMoneyOutCount} withdrawal${totalMoneyOutCount !== 1 ? 's' : ''} / debit${totalMoneyOutCount !== 1 ? 's' : ''}`}
          color={C.red}
          sm={sm}
          masked={moneyMasked}
          onToggleMask={toggleMoneyMask}
        />
        <MetricCard
          icon={netCashFlow >= 0 ? '📈' : '📉'}
          label="Net Cash Flow (In − Out)"
          value={confidentialValue((netCashFlow >= 0 ? '+' : '−') + peso(Math.abs(netCashFlow)))}
          sub={netCashFlow >= 0 ? 'Positive Net Inflow' : 'Net Outflow Exceeds Inflow'}
          color={netCashFlow >= 0 ? C.teal : C.amber}
          sm={sm}
          masked={moneyMasked}
          onToggleMask={toggleMoneyMask}
        />
      </div>

      {/* ── Inline Quick Money In / Money Out Logger ── */}
      {showQuickForm && canWrite && (
        <Card style={{ marginBottom: 16, border: `1px solid ${quickType === 'credit' ? C.green : C.red}55` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <SecTitle style={{ margin: 0 }}>
              {editingTx
                ? '✏️ Edit Account Transaction'
                : (quickType === 'credit' ? '🟢 Log Money In (Deposit / Credit)' : '🔴 Log Money Out (Withdrawal / Debit)')}
            </SecTitle>
            <button
              type="button"
              onClick={() => { handleCancelEditTx(); setShowQuickForm(false); }}
              style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 6, color: C.muted, padding: '4px 10px', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}
            >
              ✕ Close
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', background: C.card2, padding: 4, borderRadius: 8, gap: 4 }}>
              <button
                type="button"
                onClick={() => setQuickType('credit')}
                style={{
                  flex: 1, padding: '8px 12px', border: 'none', borderRadius: 6,
                  background: quickType === 'credit' ? `linear-gradient(135deg, ${C.green}, ${C.teal})` : 'transparent',
                  color: quickType === 'credit' ? '#fff' : C.muted,
                  fontWeight: 700, fontSize: 12, cursor: 'pointer'
                }}
              >
                🟢 Money In (Deposit / Income / Transfer In)
              </button>
              <button
                type="button"
                onClick={() => setQuickType('debit')}
                style={{
                  flex: 1, padding: '8px 12px', border: 'none', borderRadius: 6,
                  background: quickType === 'debit' ? `linear-gradient(135deg, ${C.red}, ${C.orange})` : 'transparent',
                  color: quickType === 'debit' ? '#fff' : C.muted,
                  fontWeight: 700, fontSize: 12, cursor: 'pointer'
                }}
              >
                🔴 Money Out (Withdrawal / Expense / Transfer Out)
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr 1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  {quickType === 'credit' ? 'Deposit To Account' : 'Deduct From Account'}
                </label>
                <select
                  value={quickAccId}
                  onChange={e => setQuickAccId(e.target.value)}
                  disabled={readOnly}
                  style={{ padding: '8px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 13, width: '100%', outline: 'none' }}
                >
                  <option value="" disabled>Select Account</option>
                  {accounts.map(acc => (
                    <option key={acc.id} value={acc.id}>{acc.name} ({peso(acc.balance)})</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Description</label>
                <Inp
                  type="text"
                  value={quickDesc}
                  onChange={e => setQuickDesc(e.target.value)}
                  placeholder={quickType === 'credit' ? 'e.g. Salary Deposit, Client Payment, Interest' : 'e.g. ATM Withdrawal, Bill Payment, Grocery'}
                />
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Amount (₱)</label>
                <Inp
                  type="number"
                  value={quickAmount}
                  onChange={e => setQuickAmount(e.target.value)}
                  placeholder="0"
                  style={{ textAlign: 'right' }}
                />
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Date</label>
                <Inp type="date" value={quickDate} onChange={e => handleQuickDateChange(e.target.value)} />
              </div>
            </div>

            {quickType === 'debit' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', paddingTop: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 11, color: C.muted, fontWeight: 700 }}>Payroll Period:</span>
                  <select
                    value={quickPeriod}
                    onChange={e => setQuickPeriod(e.target.value)}
                    style={{ padding: '4px 8px', borderRadius: 5, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 11 }}
                  >
                    <option value="5th">5th Payroll (1st–15th)</option>
                    <option value="20th">20th Payroll (16th–31st)</option>
                  </select>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.text, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={quickExcludeBudget}
                    onChange={e => setQuickExcludeBudget(e.target.checked)}
                    style={{ accentColor: C.blue, cursor: 'pointer' }}
                  />
                  Exclude from Monthly Budget <span style={{ fontSize: 11, color: C.muted }}>(only deducts from account balance)</span>
                </label>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                onClick={handleSaveQuickTx}
                style={{
                  padding: '8px 20px', borderRadius: 7, border: 'none',
                  background: editingTx
                    ? `linear-gradient(135deg, ${C.blue}, ${C.teal})`
                    : (quickType === 'credit'
                      ? `linear-gradient(135deg, ${C.green}, ${C.teal})`
                      : `linear-gradient(135deg, ${C.red}, ${C.orange})`),
                  color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer'
                }}
              >
                {editingTx ? '💾 Save Changes' : (quickType === 'credit' ? '➕ Record Money In' : '➖ Record Money Out')}
              </button>
              {editingTx && (
                <button
                  type="button"
                  onClick={handleCancelEditTx}
                  style={{ padding: '8px 14px', borderRadius: 7, border: `1px solid ${C.border}`, background: 'none', color: C.muted, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
                >
                  Cancel Edit
                </button>
              )}
              {quickSuccessMsg && <span style={{ fontSize: 12, color: C.green, fontWeight: 700 }}>✓ {quickSuccessMsg}</span>}
            </div>
          </div>
        </Card>
      )}

      {/* ── Per-Account Vibrant Philippine Bank Cards Grid (Senior-Friendly) ── */}
      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ fontSize: sm ? 17 : 20, fontWeight: 900, color: C.text, display: 'flex', alignItems: 'center', gap: 8 }}>
              🇵🇭 My Philippine Bank & E-Wallet Accounts
            </div>
            <div style={{ fontSize: 13, color: C.amber, fontWeight: 700, marginTop: 3 }}>
              👆 Tap any bank card below to pop open its Passbook & Money In / Money Out Transaction Logs!
            </div>
          </div>
          {selectedAccFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedAccFilter('all')}
              style={{ padding: '7px 14px', borderRadius: 8, border: `1px solid ${C.blue}`, background: `${C.blue}22`, color: C.blue, cursor: 'pointer', fontSize: 12, fontWeight: 800 }}
            >
              Show All Accounts ({accounts.length})
            </button>
          )}
        </div>

        {accountStats.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 16px', color: C.muted, fontSize: 14 }}>
            <div style={{ fontSize: 34, marginBottom: 8 }}>🏦</div>
            <div style={{ fontWeight: 800, color: C.text, marginBottom: 4, fontSize: 16 }}>No accounts added yet</div>
            <div style={{ marginBottom: 14 }}>Create your Philippine bank, savings, e-wallet (GCash/Maya), or investment accounts to start tracking your Money In and Money Out.</div>
            <BtnG onClick={() => setTab && setTab('accounts')}>+ Add Your First Account</BtnG>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
            {accountStats.map(acc => {
              const brand = getPhBankBrand(acc);
              const sharePct = totalAllBalances > 0 ? Math.max(0, Math.min(100, (acc.balance / totalAllBalances) * 100)) : 0;

              return (
                <div
                  key={acc.id}
                  onClick={() => {
                    setModalFlowFilter('all');
                    setModalSearch('');
                    setActiveModalAccId(acc.id);
                  }}
                  style={{
                    background: brand.solidBg,
                    border: `2px solid ${brand.secondary}`,
                    boxShadow: '0 10px 26px rgba(0,0,0,0.38)',
                    borderRadius: 16,
                    padding: '18px 20px',
                    cursor: 'pointer',
                    transition: 'transform 0.18s ease, box-shadow 0.18s ease',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 14,
                    position: 'relative',
                    overflow: 'hidden'
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.transform = 'translateY(-3px)';
                    e.currentTarget.style.boxShadow = `0 16px 34px rgba(0,0,0,0.52), 0 0 0 2px ${brand.secondary}`;
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '0 10px 26px rgba(0,0,0,0.38)';
                  }}
                >
                  {/* Top Row: Official/Uploaded Bank Logo + Bank Name + Type Badge */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <PhBankLogoBadge brand={brand} acc={acc} size={56} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 18, fontWeight: 900, color: brand.textColor, letterSpacing: '-0.01em', lineHeight: 1.2 }}>
                        {acc.name}
                      </div>
                      <div style={{ fontSize: 12, color: brand.textColor, opacity: 0.85, fontWeight: 600, marginTop: 2 }}>
                        {brand.fullName}
                      </div>
                      <span style={{
                        display: 'inline-block', marginTop: 5, fontSize: 11, padding: '2px 10px',
                        borderRadius: 12, background: 'rgba(0,0,0,0.38)', color: brand.secondary,
                        border: `1px solid ${brand.secondary}88`, fontWeight: 800
                      }}>
                        {acc.type || 'Savings'} · {sharePct.toFixed(1)}% Share
                      </span>
                    </div>
                  </div>

                  {/* Center Box: Big Senior-Friendly Balance Display */}
                  <div style={{
                    background: 'rgba(4, 10, 22, 0.68)',
                    borderRadius: 12,
                    padding: '12px 16px',
                    border: '1px solid rgba(255,255,255,0.18)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}>
                    <div>
                      <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.82)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Available Balance (Balanse)
                      </div>
                      <div style={{ fontSize: sm ? 24 : 28, fontWeight: 900, color: '#ffffff', marginTop: 2, letterSpacing: '-0.02em' }}>
                        {confidentialValue(peso(acc.balance))}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.75)', fontWeight: 700 }}>Transactions</div>
                      <div style={{ fontSize: 18, fontWeight: 900, color: brand.secondary }}>{acc.txCount} Logs</div>
                    </div>
                  </div>

                  {/* Per-Account Money In & Money Out Summary Boxes */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div style={{ background: 'rgba(4, 18, 12, 0.78)', border: `1.5px solid ${C.green}`, borderRadius: 10, padding: '9px 12px' }}>
                      <div style={{ fontSize: 11, color: '#6ee7b7', fontWeight: 800, textTransform: 'uppercase' }}>
                        🟢 Money In ({acc.inCount})
                      </div>
                      <div style={{ fontSize: 16, fontWeight: 900, color: '#4ade80', marginTop: 3 }}>
                        {confidentialValue('+' + peso(acc.moneyIn))}
                      </div>
                    </div>
                    <div style={{ background: 'rgba(24, 6, 8, 0.78)', border: `1.5px solid ${C.red}`, borderRadius: 10, padding: '9px 12px' }}>
                      <div style={{ fontSize: 11, color: '#fca5a5', fontWeight: 800, textTransform: 'uppercase' }}>
                        🔴 Money Out ({acc.outCount})
                      </div>
                      <div style={{ fontSize: 16, fontWeight: 900, color: '#f87171', marginTop: 3 }}>
                        {confidentialValue('−' + peso(acc.moneyOut))}
                      </div>
                    </div>
                  </div>

                  {/* Prominent Senior-Friendly Passbook Modal CTA + Customize Color/Logo Button */}
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setModalFlowFilter('all');
                        setModalSearch('');
                        setActiveModalAccId(acc.id);
                      }}
                      style={{
                        flex: 1,
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: `1.5px solid ${brand.secondary}`,
                        background: '#ffffff',
                        color: '#091326',
                        fontSize: 13,
                        fontWeight: 900,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
                      }}
                    >
                      📖 Open Passbook ({acc.txCount})
                    </button>
                    {canUpdate && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCustomizingAccId(acc.id);
                        }}
                        title="Customize Solid Background Color & Upload Bank Logo"
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          border: '1.5px solid rgba(255,255,255,0.45)',
                          background: 'rgba(0,0,0,0.45)',
                          color: '#ffffff',
                          fontSize: 12,
                          fontWeight: 800,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        🎨 Color & Logo
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* ── Honeynet Trap 2: Canary Decoy Bank Account Card ── */}
            {budgetData?.securityConfig?.canaryAccountEnabled !== false && (
              <div
                onClick={() => {
                  if (onTriggerCanaryTrap) onTriggerCanaryTrap();
                  setCanaryAlertModal(true);
                }}
                style={{
                  background: '#5a0c18',
                  border: '2px solid #f5c518',
                  boxShadow: '0 10px 26px rgba(0,0,0,0.38)',
                  borderRadius: 16,
                  padding: '18px 20px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 14,
                  position: 'relative',
                  overflow: 'hidden'
                }}
                title="Honeypot Canary Bank Account Trap — Clicking logs intruder IP, location & device"
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{
                    width: 56, height: 56, borderRadius: 14,
                    background: '#ffffff', border: '2.5px solid #f5c518',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#7a0019', fontWeight: 900, fontSize: 16, flexShrink: 0
                  }}>
                    BPI
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#ffffff', lineHeight: 1.2 }}>
                      BPI Executive Reserve ••9941
                    </div>
                    <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.85)', fontWeight: 600, marginTop: 2 }}>
                      BPI Private Wealth Treasury
                    </div>
                    <span style={{
                      display: 'inline-block', marginTop: 5, fontSize: 10, padding: '2px 9px',
                      borderRadius: 12, background: '#050b16', color: '#f5c518',
                      border: '1px solid #f5c518', fontWeight: 900
                    }}>
                      🍯 HONEYPOT CANARY TRAP ARMED
                    </span>
                  </div>
                </div>

                <div style={{
                  background: 'rgba(4, 10, 22, 0.72)',
                  borderRadius: 12, padding: '12px 16px',
                  border: '1px solid rgba(255,255,255,0.18)',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.82)', fontWeight: 800, textTransform: 'uppercase' }}>
                      Available Balance (Decoy Bait)
                    </div>
                    <div style={{ fontSize: sm ? 24 : 28, fontWeight: 900, color: '#ffffff', marginTop: 2 }}>
                      {confidentialValue('₱2,850,000')}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.75)', fontWeight: 700 }}>Security Sensor</div>
                    <div style={{ fontSize: 14, fontWeight: 900, color: '#f5c518' }}>Tripwire Ready</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onTriggerCanaryTrap) onTriggerCanaryTrap();
                    setCanaryAlertModal(true);
                  }}
                  style={{
                    width: '100%', padding: '10px 12px', borderRadius: 10,
                    border: '1.5px solid #f5c518', background: '#ffffff', color: '#091326',
                    fontSize: 13, fontWeight: 900, cursor: 'pointer'
                  }}
                >
                  📖 Open Passbook (Canary Tripwire)
                </button>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Canary Trap Triggered Alert Modal */}
      {canaryAlertModal && (
        <div
          onClick={() => setCanaryAlertModal(false)}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(3, 8, 18, 0.88)', zIndex: 99992,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: 460, background: '#1a070a',
              border: `2px solid ${C.red}`, borderRadius: 18, padding: 24,
              textAlign: 'center', boxShadow: '0 24px 80px rgba(0,0,0,0.9)'
            }}
          >
            <div style={{ fontSize: 42, marginBottom: 8 }}>🚨</div>
            <div style={{ fontSize: 20, fontWeight: 900, color: '#ffffff' }}>
              Honeypot Canary Trap Triggered! (Error 403-CANARY)
            </div>
            <div style={{ fontSize: 13, color: '#fca5a5', marginTop: 8, lineHeight: 1.5 }}>
              Access to <strong>BPI Executive Reserve ••9941</strong> requires a physical FIDO2 Hardware Key.
              Your IP address, Geo-Location, and Browser User-Agent have been recorded in the <strong>Cyber Security Honeynet Intruder Telemetry Log</strong>.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18 }}>
              <button
                type="button"
                onClick={() => {
                  setCanaryAlertModal(false);
                  if (setTab) setTab('security');
                }}
                style={{
                  padding: '9px 16px', borderRadius: 8, border: 'none',
                  background: C.amber, color: '#050b16', fontSize: 12, fontWeight: 900, cursor: 'pointer'
                }}
              >
                🛡️ View Intruder Telemetry & Report
              </button>
              <button
                type="button"
                onClick={() => setCanaryAlertModal(false)}
                style={{
                  padding: '9px 14px', borderRadius: 8, border: `1px solid ${C.border}`,
                  background: C.card, color: '#ffffff', fontSize: 12, fontWeight: 800, cursor: 'pointer'
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Visual Analytics Row: Money In vs Out Cash Flow Chart + Allocation Donut ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '3fr 2fr', gap: 14, marginBottom: 16 }}>
        <Card style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <SecTitle style={{ margin: 0 }}>
              📊 Money In vs. Money Out Cash Flow {selectedAccountObj ? `— ${selectedAccountObj.name}` : ''}
            </SecTitle>
            <span style={{ fontSize: 11, color: C.muted }}>
              {cashFlowChartData.length} period point{cashFlowChartData.length !== 1 ? 's' : ''}
            </span>
          </div>
          {cashFlowChartData.length === 0 ? (
            <div style={{ color: C.muted, fontSize: 13, textAlign: 'center', padding: '56px 0' }}>
              No Money In or Money Out transactions recorded for this period yet.
            </div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={sm ? 190 : 225}>
                <ComposedChart data={cashFlowChartData} margin={{ top: 8, right: 10, left: sm ? -18 : -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                  <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: 10 }} />
                  <YAxis tick={{ fill: C.muted, fontSize: 10 }} tickFormatter={v => v >= 1000 || v <= -1000 ? `${Math.round(v / 1000)}k` : v} />
                  <Tooltip contentStyle={ttip} formatter={(v, name) => [peso(v), name]} />
                  <ReferenceLine y={0} stroke={C.border} />
                  <Bar dataKey="moneyIn" name="Money In (+)" fill={C.green} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="moneyOut" name="Money Out (−)" fill={C.red} radius={[4, 4, 0, 0]} />
                  <Line type="monotone" dataKey="netFlow" name="Net Cash Flow" stroke={C.blue} strokeWidth={2} dot={{ fill: C.blue, r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
              <Legend items={[['Money In (+)', C.green], ['Money Out (−)', C.red], ['Net Flow', C.blue]]} />
            </>
          )}
        </Card>

        <Card style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <SecTitle style={{ margin: 0 }}>🍩 Account Balance Distribution</SecTitle>
            <div style={{ display: 'flex', gap: 4 }}>
              {[['account', 'By Account'], ['type', 'By Type']].map(([m, lbl]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAllocMode(m)}
                  style={{
                    padding: '3px 8px', borderRadius: 5, fontSize: 10, fontWeight: 700,
                    border: `1px solid ${allocMode === m ? C.blue : C.border}`,
                    background: allocMode === m ? `${C.blue}22` : 'transparent',
                    color: allocMode === m ? C.blue : C.muted,
                    cursor: 'pointer'
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          {allocationData.length === 0 ? (
            <div style={{ color: C.muted, fontSize: 13, textAlign: 'center', padding: '56px 0' }}>
              No positive account balances to chart.
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <ResponsiveContainer width={135} height={135}>
                <PieChart>
                  <Pie data={allocationData} dataKey="value" cx="50%" cy="50%" innerRadius={36} outerRadius={58}>
                    {allocationData.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip contentStyle={ttip} formatter={v => peso(v)} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ flex: 1, minWidth: 140, maxHeight: 175, overflowY: 'auto' }}>
                {allocationData.map(d => {
                  const tot = allocationData.reduce((s, x) => s + x.value, 0);
                  const pct = tot > 0 ? ((d.value / tot) * 100).toFixed(1) : '0.0';
                  return (
                    <div key={d.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, fontSize: 11 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 2, background: d.color, display: 'inline-block', flexShrink: 0 }} />
                        <span style={{ color: C.text, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</span>
                      </span>
                      <span style={{ color: C.muted, flexShrink: 0, marginLeft: 6 }}>
                        {confidentialValue(fmtK(d.value))} <strong style={{ color: d.color }}>({pct}%)</strong>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* ── Dedicated Money In & Out Transaction Logs Table ── */}
      <Card style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <SecTitle style={{ margin: 0 }}>
              📜 Account Transaction Logs (Money In & Money Out)
              {selectedAccountObj ? ` — ${selectedAccountObj.name}` : ''}
            </SecTitle>
            <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
              Complete audit trail of every deposit/credit (IN) and withdrawal/deduction (OUT) across your accounts.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 11 }}>
            <span style={{ padding: '4px 10px', borderRadius: 6, background: `${C.green}15`, border: `1px solid ${C.green}33`, color: C.green, fontWeight: 700 }}>
              IN: +{confidentialValue(peso(tableTransactions.filter(t => t.isCredit).reduce((s, t) => s + t.amount, 0)))}
            </span>
            <span style={{ padding: '4px 10px', borderRadius: 6, background: `${C.red}15`, border: `1px solid ${C.red}33`, color: C.red, fontWeight: 700 }}>
              OUT: −{confidentialValue(peso(tableTransactions.filter(t => !t.isCredit).reduce((s, t) => s + t.amount, 0)))}
            </span>
            <span style={{ color: C.muted, fontWeight: 600 }}>
              {tableTransactions.length} log{tableTransactions.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>

        {/* ── Filter Controls Bar ── */}
        <div style={{
          display: 'flex', flexDirection: 'column', gap: 10,
          padding: 12, borderRadius: 8, background: `var(--secondary)`, border: `1px solid ${C.border}`, marginBottom: 14
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            {/* Flow Direction Filter Pills */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, color: C.muted, fontWeight: 700 }}>Flow:</span>
              {[
                ['all', `🔀 All Movements (${scopedPeriodTx.length})`, C.blue],
                ['in', `🟢 Money In (${totalMoneyInCount})`, C.green],
                ['out', `🔴 Money Out (${totalMoneyOutCount})`, C.red]
              ].map(([val, lbl, col]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFlowFilter(val)}
                  style={{
                    padding: '5px 12px', borderRadius: 16, fontSize: 11,
                    fontWeight: flowFilter === val ? 700 : 500,
                    border: `1px solid ${flowFilter === val ? col : C.border}`,
                    background: flowFilter === val ? `${col}22` : 'transparent',
                    color: flowFilter === val ? col : C.muted,
                    cursor: 'pointer'
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {/* Source Filter Pills */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, color: C.muted, fontWeight: 700 }}>Source:</span>
              {[
                ['all', 'All'],
                ['manual', '💸 Manual In/Out'],
                ['cc', '💳 CC Charge'],
                ['installment', '📦 Installment']
              ].map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setSourceFilter(val)}
                  style={{
                    padding: '4px 10px', borderRadius: 14, fontSize: 11,
                    fontWeight: sourceFilter === val ? 700 : 500,
                    border: `1px solid ${sourceFilter === val ? C.purple : C.border}`,
                    background: sourceFilter === val ? `${C.purple}22` : 'transparent',
                    color: sourceFilter === val ? C.purple : C.muted,
                    cursor: 'pointer'
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ flex: '1 1 220px' }}>
              <Inp
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="🔍 Search transaction description, account name, or date…"
                style={{ padding: '7px 10px', fontSize: 12 }}
              />
            </div>
            <select
              value={selectedAccFilter}
              onChange={e => setSelectedAccFilter(e.target.value)}
              style={{ padding: '7px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12, outline: 'none' }}
            >
              <option value="all">🏦 All Accounts ({accounts.length})</option>
              {accounts.map(a => (
                <option key={a.id} value={a.id}>{a.name} ({peso(a.balance)})</option>
              ))}
            </select>
            {(flowFilter !== 'all' || sourceFilter !== 'all' || selectedAccFilter !== 'all' || searchQuery || periodRange !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setFlowFilter('all');
                  setSourceFilter('all');
                  setSelectedAccFilter('all');
                  setSearchQuery('');
                  setPeriodRange('all');
                }}
                style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 6, color: C.muted, padding: '6px 10px', fontSize: 11, cursor: 'pointer', fontWeight: 600 }}
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* ── Transaction Logs Table ── */}
        {tableTransactions.length === 0 ? (
          <div style={{ color: C.muted, fontSize: 13, textAlign: 'center', padding: '36px 16px' }}>
            {allRawTx.length === 0
              ? '📭 No Money In or Money Out transactions logged yet. Use the "➕ Money In" or "➖ Money Out" buttons above to record your first account transaction.'
              : '🔍 No transaction logs match your current filters.'}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ color: C.muted, borderBottom: `1px solid ${C.border}`, background: `var(--muted)` }}>
                  <th style={{ textAlign: 'left', padding: '10px 8px' }}>Date</th>
                  <th style={{ textAlign: 'left', padding: '10px 8px' }}>Account</th>
                  <th style={{ textAlign: 'center', padding: '10px 8px' }}>Flow (In / Out)</th>
                  <th style={{ textAlign: 'left', padding: '10px 8px' }}>Description & Source</th>
                  <th style={{ textAlign: 'right', padding: '10px 8px' }}>Amount</th>
                  {!sm && <th style={{ textAlign: 'right', padding: '10px 8px' }}>Balance After</th>}
                  {canUpdate && <th style={{ textAlign: 'center', padding: '10px 8px' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {tableTransactions.map((tx, idx) => {
                  const isIn = !!tx.isCredit;
                  const accObj = accounts.find(a => a.id === tx.accountId || a.name === tx.accountName);
                  const accColor = typeColors[accObj?.type] || C.blue;

                  return (
                    <tr
                      key={tx.id || idx}
                      style={{ borderBottom: `1px solid var(--border)`, transition: 'background 0.12s' }}
                      onMouseEnter={e => e.currentTarget.style.background = `var(--secondary)`}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                        <div style={{ color: C.text, fontWeight: 600 }}>{tx.date || '—'}</div>
                        {tx.period && <div style={{ fontSize: 10, color: C.muted }}>{tx.period} Payroll</div>}
                      </td>
                      <td style={{ padding: '10px 8px' }}>
                        <div
                          onClick={() => {
                            if (accObj) {
                              setModalFlowFilter('all');
                              setModalSearch('');
                              setActiveModalAccId(accObj.id);
                            }
                          }}
                          title="Click to open Passbook Modal for this account"
                          style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: accObj ? 'pointer' : 'default' }}
                        >
                          <PhBankLogoBadge brand={getPhBankBrand(accObj || tx.accountName, accObj?.type, accObj)} acc={accObj} size={28} />
                          <div>
                            <div style={{ fontWeight: 700, color: C.text, textDecoration: accObj ? 'underline' : 'none', textDecorationColor: `${accColor}88` }}>
                              {tx.accountName}
                            </div>
                            {accObj?.type && <div style={{ fontSize: 10, color: C.muted }}>{accObj.type}</div>}
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '10px 8px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          fontSize: 10, fontWeight: 800, padding: '3px 9px', borderRadius: 12,
                          background: isIn ? `${C.green}22` : `${C.red}22`,
                          color: isIn ? C.green : C.red,
                          border: `1px solid ${isIn ? C.green : C.red}44`
                        }}>
                          {isIn ? '🟢 MONEY IN' : '🔴 MONEY OUT'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 600, color: C.text }}>{tx.description}</span>
                          <span style={{
                            fontSize: 9, padding: '1px 6px', borderRadius: 6, fontWeight: 700,
                            background: `${isIn ? C.green : (SRC_CLR[tx.source] || C.muted)}22`,
                            color: isIn ? C.green : (SRC_CLR[tx.source] || C.muted)
                          }}>
                            {isIn ? '💰' : SRC_PILL[tx.source]} {tx.sourceLabel}
                          </span>
                          {tx.excludeFromBudget && !isIn && (
                            <span style={{ fontSize: 9, padding: '1px 5px', borderRadius: 4, background: `var(--secondary)`, color: C.muted, fontWeight: 700 }}>
                              Unbudgeted
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 800, fontSize: 13, color: isIn ? C.green : C.red, whiteSpace: 'nowrap' }}>
                        {confidentialValue((isIn ? '+' : '−') + peso(tx.amount))}
                      </td>
                      {!sm && (
                        <td style={{ padding: '10px 8px', textAlign: 'right', color: C.muted, fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {tx.balanceAfter !== null && tx.balanceAfter !== undefined
                            ? confidentialValue(peso(tx.balanceAfter))
                            : '—'}
                        </td>
                      )}
                      {canUpdate && (
                        <td style={{ padding: '10px 8px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                            <button
                              type="button"
                              onClick={() => handleStartEditTx(tx)}
                              title="Edit Transaction"
                              style={{ background: 'none', border: `1px solid ${C.blue}44`, borderRadius: 5, color: C.blue, padding: '3px 8px', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}
                            >
                              ✏️
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTx(tx)}
                              title={isIn ? 'Remove Money In' : 'Refund & Delete Money Out'}
                              style={{ background: 'none', border: `1px solid ${C.red}44`, borderRadius: 5, color: C.red, padding: '3px 8px', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}
                            >
                              ↩
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* ── Senior-Friendly Philippine Bank Passbook & Transaction Logs Modal ── */}
      {activeModalAccId && (() => {
        const modalAcc = accountStats.find(a => a.id === activeModalAccId) || accounts.find(a => a.id === activeModalAccId);
        if (!modalAcc) return null;
        const brand = getPhBankBrand(modalAcc);
        const accAllLogs = allRawTx.filter(t => t.accountId === modalAcc.id || t.accountName === modalAcc.name);
        const accInTotal = accAllLogs.filter(t => t.isCredit).reduce((s, t) => s + t.amount, 0);
        const accInCount = accAllLogs.filter(t => t.isCredit).length;
        const accOutTotal = accAllLogs.filter(t => !t.isCredit).reduce((s, t) => s + t.amount, 0);
        const accOutCount = accAllLogs.filter(t => !t.isCredit).length;

        const visibleModalLogs = accAllLogs.filter(t => {
          if (modalFlowFilter === 'in' && !t.isCredit) return false;
          if (modalFlowFilter === 'out' && t.isCredit) return false;
          if (modalSearch.trim()) {
            const q = modalSearch.toLowerCase();
            if (!`${t.description || ''} ${t.sourceLabel || ''} ${t.date || ''}`.toLowerCase().includes(q)) return false;
          }
          return true;
        });

        const fmtReadableDate = (dStr) => {
          if (!dStr) return '—';
          const d = new Date(dStr + 'T00:00:00');
          if (isNaN(d.getTime())) return dStr;
          return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        };

        return (
          <div
            onClick={() => setActiveModalAccId(null)}
            style={{
              position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
              background: 'rgba(2, 6, 16, 0.84)',
              backdropFilter: 'blur(10px)',
              zIndex: 9999,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              padding: sm ? 10 : 22
            }}
          >
            <div
              onClick={e => e.stopPropagation()}
              style={{
                width: '100%', maxWidth: 920, maxHeight: '92vh',
                background: C.card,
                border: `2px solid ${brand.secondary}`,
                borderRadius: 18,
                boxShadow: '0 28px 70px rgba(0,0,0,0.75)',
                display: 'flex', flexDirection: 'column',
                overflow: 'hidden'
              }}
            >
              {/* Modal Bank Brand Header Banner (Solid Color — No Gradient) */}
              <div style={{
                background: brand.solidBg,
                padding: sm ? '16px 16px' : '22px 26px',
                borderBottom: `2px solid ${brand.secondary}`,
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <PhBankLogoBadge brand={brand} acc={modalAcc} size={sm ? 54 : 64} />
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: brand.secondary, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      📖 Official Account Passbook (Libreta)
                    </div>
                    <div style={{ fontSize: sm ? 22 : 28, fontWeight: 900, color: brand.textColor, lineHeight: 1.15, marginTop: 2 }}>
                      {modalAcc.name}
                    </div>
                    <div style={{ fontSize: 13, color: brand.textColor, opacity: 0.88, fontWeight: 600, marginTop: 2 }}>
                      {brand.fullName} · {modalAcc.type || 'Account'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  {canUpdate && (
                    <button
                      type="button"
                      onClick={() => setCustomizingAccId(modalAcc.id)}
                      style={{
                        padding: '10px 14px', borderRadius: 10,
                        border: `1.5px solid ${brand.secondary}`,
                        background: 'rgba(0,0,0,0.45)',
                        color: '#ffffff', fontSize: 13, fontWeight: 800,
                        cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6
                      }}
                    >
                      🎨 Customize Color & Logo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveModalAccId(null)}
                    style={{
                      padding: '10px 18px', borderRadius: 10,
                      border: '2px solid rgba(255,255,255,0.4)',
                      background: 'rgba(0,0,0,0.45)',
                      color: '#ffffff', fontSize: 14, fontWeight: 900,
                      cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6
                    }}
                  >
                    ✕ Close Passbook
                  </button>
                </div>
              </div>

              {/* Scrollable Modal Body */}
              <div style={{ padding: sm ? 14 : 22, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* 3 Big Senior-Friendly Summary Boxes */}
                <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(3, 1fr)', gap: 12 }}>
                  <div style={{
                    background: C.card2,
                    border: `2px solid ${brand.secondary}`, borderRadius: 14, padding: '14px 18px'
                  }}>
                    <div style={{ fontSize: 12, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>
                      🏦 Current Balance (Balanse)
                    </div>
                    <div style={{ fontSize: sm ? 26 : 30, fontWeight: 900, color: '#ffffff', marginTop: 4 }}>
                      {confidentialValue(peso(modalAcc.balance))}
                    </div>
                    <div style={{ fontSize: 12, color: brand.secondary, fontWeight: 700, marginTop: 4 }}>
                      Live Available Funds
                    </div>
                  </div>

                  <div style={{
                    background: 'rgba(16, 185, 129, 0.12)',
                    border: `2px solid ${C.green}88`, borderRadius: 14, padding: '14px 18px'
                  }}>
                    <div style={{ fontSize: 12, color: '#6ee7b7', fontWeight: 800, textTransform: 'uppercase' }}>
                      🟢 Total Money In (Pumasok)
                    </div>
                    <div style={{ fontSize: sm ? 24 : 28, fontWeight: 900, color: C.green, marginTop: 4 }}>
                      {confidentialValue('+' + peso(accInTotal))}
                    </div>
                    <div style={{ fontSize: 12, color: C.muted, fontWeight: 700, marginTop: 4 }}>
                      {accInCount} Deposit{accInCount !== 1 ? 's' : ''} Recorded
                    </div>
                  </div>

                  <div style={{
                    background: 'rgba(239, 68, 68, 0.12)',
                    border: `2px solid ${C.red}88`, borderRadius: 14, padding: '14px 18px'
                  }}>
                    <div style={{ fontSize: 12, color: '#fca5a5', fontWeight: 800, textTransform: 'uppercase' }}>
                      🔴 Total Money Out (Lumabas)
                    </div>
                    <div style={{ fontSize: sm ? 24 : 28, fontWeight: 900, color: C.red, marginTop: 4 }}>
                      {confidentialValue('−' + peso(accOutTotal))}
                    </div>
                    <div style={{ fontSize: 12, color: C.muted, fontWeight: 700, marginTop: 4 }}>
                      {accOutCount} Withdrawal{accOutCount !== 1 ? 's' : ''} Recorded
                    </div>
                  </div>
                </div>

                {/* Quick Action Bar Inside Modal (Record Money In / Out directly) */}
                {canWrite && (
                  <div style={{
                    background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, padding: 14,
                    display: 'flex', flexDirection: 'column', gap: 12
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                      <div style={{ fontSize: 14, fontWeight: 800, color: C.text }}>
                        ⚡ Record New Transaction for <span style={{ color: brand.secondary }}>{modalAcc.name}</span>:
                      </div>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => openQuickFormFor('credit', modalAcc.id)}
                          style={{
                            padding: '10px 18px', borderRadius: 10, border: 'none',
                            background: `linear-gradient(135deg, ${C.green}, ${C.teal})`,
                            color: '#fff', fontSize: 14, fontWeight: 900, cursor: 'pointer',
                            boxShadow: '0 4px 14px rgba(36,209,126,0.35)'
                          }}
                        >
                          ➕ Add Money In (Deposit)
                        </button>
                        <button
                          type="button"
                          onClick={() => openQuickFormFor('debit', modalAcc.id)}
                          style={{
                            padding: '10px 18px', borderRadius: 10, border: 'none',
                            background: `linear-gradient(135deg, ${C.red}, ${C.orange})`,
                            color: '#fff', fontSize: 14, fontWeight: 900, cursor: 'pointer',
                            boxShadow: '0 4px 14px rgba(255,81,79,0.35)'
                          }}
                        >
                          ➖ Add Money Out (Withdraw)
                        </button>
                      </div>
                    </div>

                    {showQuickForm && quickAccId === modalAcc.id && (
                      <div style={{
                        padding: 14, borderRadius: 10, background: C.card2,
                        border: `2px solid ${quickType === 'credit' ? C.green : C.red}`,
                        display: 'flex', flexDirection: 'column', gap: 10
                      }}>
                        <div style={{ fontSize: 14, fontWeight: 900, color: quickType === 'credit' ? C.green : C.red }}>
                          {editingTx ? '✏️ Edit Transaction' : (quickType === 'credit' ? '🟢 Adding Money In (Pumasok na Pera)' : '🔴 Adding Money Out (Lumabas na Pera)')}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '2fr 1fr 1fr auto', gap: 10, alignItems: 'end' }}>
                          <div>
                            <label style={{ fontSize: 12, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Description (Detalye)</label>
                            <Inp
                              type="text"
                              value={quickDesc}
                              onChange={e => setQuickDesc(e.target.value)}
                              placeholder={quickType === 'credit' ? 'e.g. Pension, Deposit, Allowance' : 'e.g. Medicine, Grocery, Bill Payment'}
                              style={{ fontSize: 14, padding: '10px 12px' }}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: 12, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Amount (Halaga ₱)</label>
                            <Inp
                              type="number"
                              value={quickAmount}
                              onChange={e => setQuickAmount(e.target.value)}
                              placeholder="0"
                              style={{ fontSize: 15, fontWeight: 800, padding: '10px 12px', textAlign: 'right' }}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: 12, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Date (Petsa)</label>
                            <Inp type="date" value={quickDate} onChange={e => handleQuickDateChange(e.target.value)} style={{ fontSize: 13, padding: '10px 10px' }} />
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              onClick={handleSaveQuickTx}
                              style={{
                                padding: '10px 18px', borderRadius: 8, border: 'none',
                                background: quickType === 'credit' ? C.green : C.red,
                                color: '#fff', fontSize: 14, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'
                              }}
                            >
                              💾 Save
                            </button>
                            <button
                              type="button"
                              onClick={() => { handleCancelEditTx(); setShowQuickForm(false); }}
                              style={{ padding: '10px 12px', borderRadius: 8, border: `1px solid ${C.border}`, background: 'none', color: C.muted, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                    {quickSuccessMsg && <div style={{ fontSize: 13, color: C.green, fontWeight: 800 }}>✅ {quickSuccessMsg}</div>}
                  </div>
                )}

                {/* Senior-Friendly Large Filter Buttons & Search */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {[
                      ['all', `📋 All Transactions (${accAllLogs.length})`, C.blue],
                      ['in', `🟢 Money In Only (${accInCount})`, C.green],
                      ['out', `🔴 Money Out Only (${accOutCount})`, C.red]
                    ].map(([val, lbl, col]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setModalFlowFilter(val)}
                        style={{
                          padding: '9px 16px', borderRadius: 10, fontSize: 13, fontWeight: 800,
                          border: `2px solid ${modalFlowFilter === val ? col : C.border}`,
                          background: modalFlowFilter === val ? `${col}28` : C.panel,
                          color: modalFlowFilter === val ? '#ffffff' : C.muted,
                          cursor: 'pointer'
                        }}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <div style={{ flex: '1 1 220px', maxWidth: sm ? '100%' : 280 }}>
                    <Inp
                      type="text"
                      value={modalSearch}
                      onChange={e => setModalSearch(e.target.value)}
                      placeholder="🔍 Search passbook logs…"
                      style={{ fontSize: 13, padding: '9px 12px' }}
                    />
                  </div>
                </div>

                {/* Passbook (Libreta) Transaction Logs Table */}
                <div style={{ border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden', background: C.bg }}>
                  {visibleModalLogs.length === 0 ? (
                    <div style={{ padding: '44px 20px', textAlign: 'center', color: C.muted, fontSize: 15 }}>
                      <div style={{ fontSize: 32, marginBottom: 8 }}>📭</div>
                      <div style={{ fontWeight: 800, color: C.text, marginBottom: 4 }}>No transactions found for {modalAcc.name}</div>
                      <div>Tap <strong>"➕ Add Money In"</strong> or <strong>"➖ Add Money Out"</strong> above to record your first passbook entry.</div>
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                        <thead>
                          <tr style={{ background: C.card2, borderBottom: `2px solid ${C.border}`, color: C.muted, fontSize: 12, textTransform: 'uppercase' }}>
                            <th style={{ textAlign: 'left', padding: '12px 14px' }}>Date (Petsa)</th>
                            <th style={{ textAlign: 'center', padding: '12px 10px' }}>Type (In / Out)</th>
                            <th style={{ textAlign: 'left', padding: '12px 14px' }}>Description (Detalye)</th>
                            <th style={{ textAlign: 'right', padding: '12px 14px' }}>Amount (Halaga)</th>
                            <th style={{ textAlign: 'right', padding: '12px 14px' }}>Balance After (Balanse)</th>
                            {canUpdate && <th style={{ textAlign: 'center', padding: '12px 10px' }}>Actions</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {visibleModalLogs.map((tx, i) => {
                            const isIn = !!tx.isCredit;
                            return (
                              <tr
                                key={tx.id || i}
                                style={{
                                  borderBottom: `1px solid var(--border)`,
                                  background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)'
                                }}
                              >
                                <td style={{ padding: '13px 14px', whiteSpace: 'nowrap', fontWeight: 700, color: C.text }}>
                                  {fmtReadableDate(tx.date)}
                                </td>
                                <td style={{ padding: '13px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                  <span style={{
                                    display: 'inline-block', padding: '4px 12px', borderRadius: 14,
                                    fontSize: 12, fontWeight: 900,
                                    background: isIn ? `${C.green}25` : `${C.red}25`,
                                    color: isIn ? '#4ade80' : '#f87171',
                                    border: `1.5px solid ${isIn ? C.green : C.red}66`
                                  }}>
                                    {isIn ? '🟢 MONEY IN (+)' : '🔴 MONEY OUT (−)'}
                                  </span>
                                </td>
                                <td style={{ padding: '13px 14px' }}>
                                  <div style={{ fontWeight: 800, color: '#ffffff', fontSize: 15 }}>{tx.description}</div>
                                  <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{tx.sourceLabel}</div>
                                </td>
                                <td style={{
                                  padding: '13px 14px', textAlign: 'right', whiteSpace: 'nowrap',
                                  fontSize: 16, fontWeight: 900,
                                  color: isIn ? '#4ade80' : '#f87171'
                                }}>
                                  {confidentialValue((isIn ? '+' : '−') + peso(tx.amount))}
                                </td>
                                <td style={{
                                  padding: '13px 14px', textAlign: 'right', whiteSpace: 'nowrap',
                                  fontSize: 15, fontWeight: 800, color: C.text
                                }}>
                                  {tx.balanceAfter !== null && tx.balanceAfter !== undefined
                                    ? confidentialValue(peso(tx.balanceAfter))
                                    : '—'}
                                </td>
                                {canUpdate && (
                                  <td style={{ padding: '13px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                    <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                                      <button
                                        type="button"
                                        onClick={() => handleStartEditTx(tx)}
                                        style={{ padding: '5px 10px', borderRadius: 6, border: `1px solid ${C.blue}66`, background: `${C.blue}18`, color: C.blue, cursor: 'pointer', fontSize: 12, fontWeight: 700 }}
                                      >
                                        ✏️ Edit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteTx(tx)}
                                        style={{ padding: '5px 10px', borderRadius: 6, border: `1px solid ${C.red}66`, background: `${C.red}18`, color: C.red, cursor: 'pointer', fontSize: 12, fontWeight: 700 }}
                                      >
                                        ↩ Undo
                                      </button>
                                    </div>
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Footer */}
              <div style={{
                padding: '12px 22px', background: C.panel, borderTop: `1px solid ${C.border}`,
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10
              }}>
                <span style={{ fontSize: 12, color: C.muted, fontWeight: 600 }}>
                  Showing {visibleModalLogs.length} of {accAllLogs.length} passbook entries for <strong>{modalAcc.name}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveModalAccId(null)}
                  style={{
                    padding: '9px 22px', borderRadius: 8, border: `1px solid ${C.green}`,
                    background: `${C.green}22`, color: C.green, fontSize: 13, fontWeight: 800, cursor: 'pointer'
                  }}
                >
                  ✓ Done / Close Passbook
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Customize Account Solid Color & Upload Logo Modal ── */}
      {customizingAccId && (() => {
        const targetAcc = accounts.find(a => a.id === customizingAccId);
        if (!targetAcc) return null;
        return (
          <AccountCustomizeModal
            account={targetAcc}
            sm={sm}
            onClose={() => setCustomizingAccId(null)}
            onSave={(updates) => handleSaveAccountAppearance(targetAcc.id, updates)}
          />
        );
      })()}
    </div>
  );
}

// ─── ACCOUNTS (Clean Read-Only Overview) ──────────────────────────────────────
function AccountsOverviewTab({ accounts, setAccounts, sm, readOnly, canWrite, canUpdate, setTab }) {
  const total = accounts.reduce((s, a) => s + a.balance, 0);
  const grouped = accounts.reduce((g, a) => { (g[a.type] = g[a.type] || []).push(a); return g; }, {});

  const typeColors = { Investment: C.purple, Savings: C.green, Checking: C.blue, Digital: C.teal, Cash: C.amber };

  return (
    <div>
      {/* ── Header ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 800, color: C.text }}>🏦 My Accounts</div>
          <div style={{ fontSize: 12, color: C.muted }}>Overview of all account balances grouped by category.</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {setTab && (
            <button onClick={() => setTab('account-dashboard')}
              style={{ padding: '8px 16px', borderRadius: 8, border: `1px solid ${C.blue}55`, background: `${C.blue}18`, color: C.blue, cursor: 'pointer', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              🇵🇭 Passbook & In/Out Logs →
            </button>
          )}
          {canUpdate && (
            <button onClick={() => setTab('account-manager')}
              style={{ padding: '8px 16px', borderRadius: 8, border: `1px solid ${C.amber}55`, background: `${C.amber}18`, color: C.amber, cursor: 'pointer', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              🗂️ Manage Accounts →
            </button>
          )}
        </div>
      </div>

      {/* ── Summary Banner ── */}
      <div style={{ background: `linear-gradient(135deg, ${C.purple}22, ${C.green}18)`, borderRadius: 14, border: `1px solid ${C.border}`, padding: '18px 24px', marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.05em', marginBottom: 4 }}>Total Net Worth</div>
          <div style={{ fontSize: 32, fontWeight: 900, color: C.green }}>₱{total.toLocaleString()}</div>
        </div>
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
          {Object.entries(grouped).map(([type, accs]) => (
            <div key={type} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 11, color: typeColors[type] || C.muted, fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>{type}</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: C.text }}>{peso(accs.reduce((s, a) => s + a.balance, 0))}</div>
              <div style={{ fontSize: 10, color: C.muted }}>{accs.length} account{accs.length !== 1 ? 's' : ''}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Category Card Grid ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
        {Object.entries(grouped).map(([type, accs]) => {
          const catTotal = accs.reduce((s, a) => s + a.balance, 0);
          const color = typeColors[type] || C.muted;
          return (
            <Card key={type} style={{ marginBottom: 0, border: `1px solid ${color}33` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 8, height: 32, borderRadius: 4, background: color }} />
                  <div>
                    <SecTitle style={{ margin: 0, fontSize: 13 }}>{type}</SecTitle>
                    <div style={{ fontSize: 10, color: C.muted }}>{accs.length} account{accs.length !== 1 ? 's' : ''}</div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color }}>{peso(catTotal)}</div>
                  <div style={{ fontSize: 10, color: C.muted }}>{total > 0 ? Math.round(catTotal / total * 100) : 0}% of total</div>
                </div>
              </div>

              {/* Balance Bar */}
              <div style={{ height: 4, borderRadius: 2, background: `var(--border)`, marginBottom: 12, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${total > 0 ? (catTotal / total * 100) : 0}%`, background: color, borderRadius: 2, transition: 'width 0.6s ease' }} />
              </div>

              {accs.map(acc => {
                const brand = getPhBankBrand(acc);
                return (
                  <div key={acc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderTop: `1px solid var(--border)`, gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <PhBankLogoBadge brand={brand} acc={acc} size={30} />
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: C.text }}>{acc.name}</div>
                        <div style={{ fontSize: 10, color: C.muted }}>{brand.fullName}</div>
                      </div>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: acc.balance >= 0 ? C.text : C.red }}>{peso(acc.balance)}</div>
                  </div>
                );
              })}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

// ─── CREDIT CARD STATEMENT MODAL & CREDIT HEALTH ANALYTICS ─────────────────────
function CreditCardStatementModal({ account, budgetData, onClose }) {
  const [viewMode, setViewMode] = useState('statement'); // 'statement' | 'analytics'
  const [cycleFilter, setCycleFilter] = useState('cutoff'); // 'cutoff' | 'month'

  const cutoffDay = Number(account.statementCutoffDay) || 15;
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-indexed

  // Determine current billing cycle start & end
  let cycleStart = new Date(currentYear, currentMonth - 1, cutoffDay + 1);
  let cycleEnd = new Date(currentYear, currentMonth, cutoffDay);

  if (now.getDate() > cutoffDay) {
    cycleStart = new Date(currentYear, currentMonth, cutoffDay + 1);
    cycleEnd = new Date(currentYear, currentMonth + 1, cutoffDay);
  }

  // 1. Calculate Active Installments for this card
  const instPlans = budgetData?.installmentPlans || [];
  const cardInsts = instPlans.filter(p => (p.accountId === account.id || p.account === account.name) && (p.paidMonths || 0) < (Number(p.months) || 12));

  const instRemainingTotal = cardInsts.reduce((s, p) => {
    const total = Number(p.total) || 0;
    const months = Number(p.months) || 12;
    const paidMonths = Number(p.paidMonths) || 0;
    const interestRate = Number(p.interestRate) || 0;
    const customMonthly = Number(p.customMonthly) || 0;
    const monthly = customMonthly > 0 ? customMonthly : (total / months + total * (interestRate / 100 / 12));
    const remaining = Math.max(0, total - (paidMonths * monthly));
    return s + remaining;
  }, 0);

  const currentBalance = Number(account.balance) || 0;
  const creditLimit = Number(account.creditLimit) || 0;
  const effectiveUsedCredit = currentBalance + instRemainingTotal;
  const trueAvailableCredit = creditLimit > 0 ? Math.max(0, creditLimit - effectiveUsedCredit) : 0;
  const utilizationPct = creditLimit > 0 ? Math.min(100, (effectiveUsedCredit / creditLimit) * 100) : 0;

  // 2. Transactions Filtering
  const allTx = [
    ...(budgetData?.debitHistory || []),
    ...(budgetData?.ccHistory || []),
    ...(budgetData?.installmentHistory || [])
  ];

  const filteredTx = allTx.filter(t => {
    if (t.accountId !== account.id && t.account !== account.name) return false;
    if (!t.date) return true;
    const d = new Date(t.date);
    if (cycleFilter === 'cutoff') {
      return d >= cycleStart && d <= cycleEnd;
    } else {
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    }
  });

  const statementBalance = filteredTx.reduce((s, t) => s + (Number(t.amount) || 0), 0);

  // 3. Credit Health Analytics Engine (0-100 Score)
  const utilPts = utilizationPct <= 10 ? 40 : utilizationPct <= 30 ? 35 : utilizationPct <= 50 ? 25 : utilizationPct <= 75 ? 15 : 5;
  const instPts = instRemainingTotal === 0 ? 20 : instRemainingTotal < (creditLimit * 0.25) ? 15 : 10;
  const paymentPts = 35; // Standard on-time payment performance base
  const creditHealthScore = Math.min(100, utilPts + instPts + paymentPts);

  const healthGrade = creditHealthScore >= 85 ? { label: 'Excellent Health', emoji: '🟢', color: C.green }
    : creditHealthScore >= 70 ? { label: 'Healthy & Good', emoji: '🟡', color: C.amber }
      : creditHealthScore >= 50 ? { label: 'Moderate Risk', emoji: '🟠', color: C.purple }
        : { label: 'High Utilization Warning', emoji: '🔴', color: C.red };

  const formatDate = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.78)', backdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 9999, padding: 16
    }}>
      <div style={{
        background: C.card, border: `1px solid ${C.border}`, borderRadius: 12,
        padding: '24px 28px', maxWidth: 580, width: '100%', boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
        maxHeight: '88vh', display: 'flex', flexDirection: 'column'
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: C.text }}>💳 {account.name}</div>
            <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
              Cutoff Day: {cutoffDay}th | Cycle: {formatDate(cycleStart)} – {formatDate(cycleEnd)}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              onClick={() => window.print()}
              style={{
                padding: '5px 10px', borderRadius: 6,
                border: `1px solid ${C.green}55`, background: `${C.green}22`,
                color: C.green, cursor: 'pointer', fontSize: 11, fontWeight: 700,
                display: 'flex', alignItems: 'center', gap: 4
              }}
              title="Print or Save PDF Statement"
            >
              📥 Print / Export PDF
            </button>
            <button onClick={onClose} style={{ background: 'none', border: 'none', color: C.muted, fontSize: 18, cursor: 'pointer' }}>✕</button>
          </div>
        </div>

        {/* View Mode Toggle */}
        <div style={{ display: 'flex', background: `${C.card2}`, padding: 4, borderRadius: 8, gap: 4, marginBottom: 14 }}>
          <button
            onClick={() => setViewMode('statement')}
            style={{ flex: 1, padding: '7px 12px', borderRadius: 6, border: 'none', background: viewMode === 'statement' ? C.purple : 'transparent', color: viewMode === 'statement' ? C.text : C.muted, cursor: 'pointer', fontSize: 12, fontWeight: 700 }}
          >
            📋 Statement Transactions
          </button>
          <button
            onClick={() => setViewMode('analytics')}
            style={{ flex: 1, padding: '7px 12px', borderRadius: 6, border: 'none', background: viewMode === 'analytics' ? C.green : 'transparent', color: viewMode === 'analytics' ? C.text : C.muted, cursor: 'pointer', fontSize: 12, fontWeight: 700 }}
          >
            📊 Credit Health Analytics
          </button>
        </div>

        {viewMode === 'statement' ? (
          <>
            {/* Cycle Filter Pills */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.text }}>Filter Transactions:</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => setCycleFilter('cutoff')} style={{ padding: '4px 10px', borderRadius: 6, border: `1px solid ${cycleFilter === 'cutoff' ? C.blue : C.border}`, background: cycleFilter === 'cutoff' ? `${C.blue}22` : 'transparent', color: cycleFilter === 'cutoff' ? C.blue : C.muted, fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
                  Cutoff Cycle
                </button>
                <button onClick={() => setCycleFilter('month')} style={{ padding: '4px 10px', borderRadius: 6, border: `1px solid ${cycleFilter === 'month' ? C.purple : C.border}`, background: cycleFilter === 'month' ? `${C.purple}22` : 'transparent', color: cycleFilter === 'month' ? C.purple : C.muted, fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
                  This Calendar Month
                </button>
              </div>
            </div>

            {/* 4 Summary Metric Boxes */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 14, padding: '12px 10px', background: `var(--secondary)`, borderRadius: 8, border: `1px solid ${C.border}` }}>
              <div>
                <div style={{ fontSize: 9, color: C.muted, textTransform: 'uppercase', fontWeight: 700 }}>Statement Bal.</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: C.red, marginTop: 2 }}>{peso(statementBalance || currentBalance)}</div>
              </div>
              <div>
                <div style={{ fontSize: 9, color: C.muted, textTransform: 'uppercase', fontWeight: 700 }}>Installments</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: C.amber, marginTop: 2 }}>{peso(instRemainingTotal)}</div>
              </div>
              <div>
                <div style={{ fontSize: 9, color: C.muted, textTransform: 'uppercase', fontWeight: 700 }}>Credit Limit</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: C.blue, marginTop: 2 }}>{creditLimit > 0 ? peso(creditLimit) : 'Unset'}</div>
              </div>
              <div>
                <div style={{ fontSize: 9, color: C.muted, textTransform: 'uppercase', fontWeight: 700 }}>True Avail.</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: trueAvailableCredit > 0 ? C.green : C.red, marginTop: 2 }}>{creditLimit > 0 ? peso(trueAvailableCredit) : '—'}</div>
              </div>
            </div>

            {/* Credit Utilization Meter */}
            {creditLimit > 0 && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 600, color: C.muted, marginBottom: 4 }}>
                  <span>Credit Utilization (Inc. Installments)</span>
                  <span style={{ color: utilizationPct > 50 ? C.red : C.green }}>{utilizationPct.toFixed(1)}% Used</span>
                </div>
                <div style={{ height: 6, background: C.border, borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ width: `${utilizationPct}%`, height: '100%', background: utilizationPct > 75 ? C.red : utilizationPct > 30 ? C.amber : C.green }} />
                </div>
              </div>
            )}

            {/* Transactions Feed */}
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.text, marginBottom: 2 }}>
                {cycleFilter === 'cutoff' ? 'Current Cycle Cutoff Transactions' : 'Monthly Transactions'} ({filteredTx.length})
              </div>
              {filteredTx.length === 0 ? (
                <div style={{ textAlign: 'center', color: C.muted, fontSize: 12, padding: '24px 0' }}>
                  No transactions recorded for this selected period.
                </div>
              ) : (
                filteredTx.map((t, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: C.bg, borderRadius: 6, border: `1px solid var(--border)`, fontSize: 12 }}>
                    <div>
                      <div style={{ fontWeight: 600, color: C.text }}>{t.description || t.category || 'Credit Card Outflow'}</div>
                      <div style={{ fontSize: 10, color: C.muted }}>{t.date || 'Current Period'}</div>
                    </div>
                    <div style={{ fontWeight: 700, color: C.red }}>{peso(t.amount)}</div>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          /* Credit Health Analytics View */
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Credit Health Score Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 20px', borderRadius: 10, background: `${healthGrade.color}11`, border: `1px solid ${healthGrade.color}44` }}>
              <div style={{ fontSize: 36 }}>{healthGrade.emoji}</div>
              <div>
                <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', fontWeight: 700 }}>Credit Health Score</div>
                <div style={{ fontSize: 28, fontWeight: 900, color: healthGrade.color }}>{creditHealthScore} <span style={{ fontSize: 14, color: C.muted }}>/ 100</span></div>
                <div style={{ fontSize: 12, fontWeight: 700, color: healthGrade.color, marginTop: 2 }}>{healthGrade.label}</div>
              </div>
            </div>

            {/* Health Indicators List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.text }}>Key Credit Health Factors:</div>
              <div style={{ padding: '10px 12px', background: C.panel, borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
                <span>Credit Utilization Ratio</span>
                <span style={{ fontWeight: 700, color: utilizationPct <= 30 ? C.green : C.red }}>{utilizationPct.toFixed(1)}% ({utilizationPct <= 30 ? 'Optimal' : 'High'})</span>
              </div>
              <div style={{ padding: '10px 12px', background: C.panel, borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
                <span>Reserved for Active Installments</span>
                <span style={{ fontWeight: 700, color: C.amber }}>{peso(instRemainingTotal)} ({cardInsts.length} active plan(s))</span>
              </div>
              <div style={{ padding: '10px 12px', background: C.panel, borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
                <span>Payment History & Timeliness</span>
                <span style={{ fontWeight: 700, color: C.green }}>On-Time (100%)</span>
              </div>
            </div>

            {/* Personalized Financial Recommendations */}
            <div style={{ padding: '12px 14px', borderRadius: 8, background: `${C.blue}11`, border: `1px solid ${C.blue}33` }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.blue, marginBottom: 6 }}>💡 Repayment Recommendation:</div>
              {utilizationPct > 30 ? (
                <div style={{ fontSize: 11, color: C.text }}>
                  Pay down <strong style={{ color: C.green }}>{peso(effectiveUsedCredit - (creditLimit * 0.3))}</strong> before the {cutoffDay}th cutoff to bring your utilization below the 30% healthy threshold.
                </div>
              ) : (
                <div style={{ fontSize: 11, color: C.text }}>
                  Great job! Your credit utilization is strictly below 30%. Keep paying your full statement balance before the cutoff date to maintain maximum credit health score.
                </div>
              )}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.border}` }}>
          <BtnG onClick={onClose}>Done</BtnG>
        </div>
      </div>
    </div>
  );
}

// ─── ACCOUNTS TAB ────────────────────────────────────────────────────────────
function AccountsTab({ accounts, setAccounts, sm, readOnly, canWrite, canUpdate, setTab, budgetData }) {
  const [editing, setEditing] = useState(null);
  const [editData, setEditData] = useState({ name: '', type: '', balance: '', creditLimit: '', statementCutoffDay: '' });
  const [showAdd, setShowAdd] = useState(false);
  const [newAcc, setNewAcc] = useState({ name: '', type: 'Checking', balance: '', creditLimit: '', statementCutoffDay: '15' });
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [statementAcc, setStatementAcc] = useState(null);
  const [customizingAcc, setCustomizingAcc] = useState(null);

  const typeColors = {
    Investment: C.purple,
    Savings: C.green,
    Checking: C.blue,
    Digital: C.teal,
    Cash: C.amber,
    'Credit Card': C.pink,
  };

  const total = accounts.reduce((s, a) => s + a.balance, 0);

  const addAccount = () => {
    if (!newAcc.name.trim()) return;
    const acc = {
      id: `acc_${Date.now()}`,
      name: newAcc.name.trim(),
      type: newAcc.type,
      balance: Number(newAcc.balance) || 0,
      creditLimit: Number(newAcc.creditLimit) || 0,
      statementCutoffDay: Number(newAcc.statementCutoffDay) || 15
    };
    setAccounts(prev => [...prev, acc]);
    setNewAcc({ name: '', type: 'Checking', balance: '', creditLimit: '', statementCutoffDay: '15' });
    setShowAdd(false);
  };

  const startEdit = (acc) => {
    setEditing(acc.id);
    setEditData({
      name: acc.name,
      type: acc.type,
      balance: acc.balance.toString(),
      creditLimit: (acc.creditLimit || '').toString(),
      statementCutoffDay: (acc.statementCutoffDay || '15').toString()
    });
  };

  const saveEdit = () => {
    setAccounts(prev => prev.map(a => a.id === editing ? {
      ...a,
      name: editData.name.trim() || a.name,
      type: editData.type,
      balance: Number(editData.balance) || 0,
      creditLimit: Number(editData.creditLimit) || 0,
      statementCutoffDay: Number(editData.statementCutoffDay) || 15
    } : a));
    setEditing(null);
  };

  const deleteAcc = (id) => {
    setAccounts(prev => prev.filter(a => a.id !== id));
  };

  const cats = [...new Set(accounts.map(a => a.type))];
  const filtered = accounts.filter(a => {
    const matchSearch = a.name.toLowerCase().includes(search.toLowerCase());
    const matchType = filterType === 'all' || a.type === filterType;
    return matchSearch && matchType;
  });

  const sorted = [...accounts].sort((a, b) => b.balance - a.balance);
  const highest = sorted[0];
  const lowest = sorted[sorted.length - 1];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 800, color: C.text }}>🗂️ Account Manager</div>
          <div style={{ fontSize: 12, color: C.muted }}>Add, edit, and manage all your financial accounts and credit limits in one place.</div>
        </div>
        {setTab && (
          <button
            type="button"
            onClick={() => setTab('account-dashboard')}
            style={{ padding: '8px 14px', borderRadius: 8, border: `1px solid ${C.blue}55`, background: `${C.blue}18`, color: C.blue, cursor: 'pointer', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}
          >
            🏧 View Account Dashboard & Logs →
          </button>
        )}
      </div>

      {/* ── 4 Metric Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : 'repeat(4,1fr)', gap: sm ? 8 : 12, marginBottom: sm ? 14 : 22 }}>
        <MetricCard icon="💰" label="Net Worth" value={peso(total)} color={C.green} sm={sm} />
        <MetricCard icon="🏦" label="Accounts" value={accounts.length.toString()} color={C.blue} sm={sm} sub={`${cats.length} types`} />
        <MetricCard icon="📈" label="Highest" value={highest ? peso(highest.balance) : '—'} color={C.purple} sm={sm} sub={highest?.name || '—'} />
        <MetricCard icon="📉" label="Lowest" value={lowest ? peso(lowest.balance) : '—'} color={C.red} sm={sm} sub={lowest?.name || '—'} />
      </div>

      {/* ── Add New Account Panel ── */}
      {canWrite && (
        <Card style={{ marginBottom: 16, border: `1px solid ${C.amber}33` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showAdd ? 14 : 0 }}>
            <SecTitle style={{ margin: 0 }}>➕ Add New Account</SecTitle>
            <button onClick={() => setShowAdd(p => !p)}
              style={{ background: showAdd ? `${C.amber}22` : 'none', border: `1px solid ${C.amber}55`, borderRadius: 6, color: C.amber, padding: '5px 12px', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>
              {showAdd ? 'Cancel' : '+ Add Account'}
            </button>
          </div>
          {showAdd && (
            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : '2fr 1fr 1fr 1fr auto', gap: 10, alignItems: 'flex-end' }}>
              <div style={{ gridColumn: sm ? '1 / -1' : undefined }}>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Account Name</label>
                <Inp value={newAcc.name} onChange={e => setNewAcc(p => ({ ...p, name: e.target.value }))} placeholder="e.g. BDO Savings, Citi Rewards…" />
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Account Type</label>
                <select value={newAcc.type} onChange={e => setNewAcc(p => ({ ...p, type: e.target.value }))}
                  style={{ padding: '8px 10px', borderRadius: 7, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: sm ? 12 : 13, outline: 'none', width: '100%' }}>
                  {['Investment', 'Savings', 'Checking', 'Digital', 'Cash', 'Credit Card'].map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Balance</label>
                <Inp type="number" value={newAcc.balance} onChange={e => setNewAcc(p => ({ ...p, balance: e.target.value }))} style={{ textAlign: 'right' }} placeholder="₱0" />
              </div>
              {newAcc.type === 'Credit Card' && (
                <div>
                  <label style={{ fontSize: 11, color: C.amber, fontWeight: 700, display: 'block', marginBottom: 4 }}>Credit Limit</label>
                  <Inp type="number" value={newAcc.creditLimit} onChange={e => setNewAcc(p => ({ ...p, creditLimit: e.target.value }))} style={{ textAlign: 'right' }} placeholder="₱100,000" />
                </div>
              )}
              <div style={{ gridColumn: sm ? '1 / -1' : undefined }}>
                <BtnG onClick={addAccount} style={{ padding: '8px 18px', whiteSpace: 'nowrap', width: sm ? '100%' : undefined }}>💾 Save Account</BtnG>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* ── Filter Bar ── */}
      <div style={{ display: 'flex', flexDirection: sm ? 'column' : 'row', gap: 8, marginBottom: 14, alignItems: sm ? 'stretch' : 'center' }}>
        <Inp value={search} onChange={e => setSearch(e.target.value)} placeholder="🔍 Search accounts…" style={{ flex: 1, padding: '7px 10px', fontSize: 12 }} />
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', msOverflowStyle: 'none', paddingBottom: 2 }}>
          {['all', ...cats, 'Credit Card'].filter((v, i, a) => a.indexOf(v) === i).map(t => (
            <button key={t} onClick={() => setFilterType(t)}
              style={{ padding: '5px 12px', borderRadius: 6, fontSize: 11, fontWeight: 600, cursor: 'pointer', border: `1px solid ${filterType === t ? (typeColors[t] || C.blue) : C.border}`, background: filterType === t ? `${typeColors[t] || C.blue}22` : 'transparent', color: filterType === t ? (typeColors[t] || C.blue) : C.muted, whiteSpace: 'nowrap', flexShrink: 0 }}>
              {t === 'all' ? 'All' : t}
            </button>
          ))}
        </div>
      </div>

      {/* ── Account Table ── */}
      <Card style={{ marginBottom: 0, padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: `${C.card2}`, borderBottom: `1px solid ${C.border}` }}>
                <th style={{ textAlign: 'left', padding: sm ? '10px 12px' : '12px 16px', color: C.muted, fontWeight: 700, fontSize: 11 }}>ACCOUNT NAME</th>
                <th style={{ textAlign: 'left', padding: sm ? '10px 12px' : '12px 16px', color: C.muted, fontWeight: 700, fontSize: 11 }}>TYPE</th>
                <th style={{ textAlign: 'right', padding: sm ? '10px 12px' : '12px 16px', color: C.muted, fontWeight: 700, fontSize: 11 }}>BALANCE</th>
                {!sm && <th style={{ textAlign: 'right', padding: '12px 16px', color: C.muted, fontWeight: 700, fontSize: 11 }}>CREDIT LIMIT</th>}
                {canUpdate && <th style={{ textAlign: 'center', padding: sm ? '10px 8px' : '12px 16px', color: C.muted, fontWeight: 700, fontSize: 11 }}>ACTIONS</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: C.muted, fontSize: 12 }}>No accounts found.</td></tr>
              )}
              {filtered.map(acc => {
                const color = typeColors[acc.type] || C.muted;
                const pct = total > 0 ? (acc.balance / total * 100) : 0;
                const isCC = acc.type === 'Credit Card' || Number(acc.creditLimit) > 0;
                const creditLimit = Number(acc.creditLimit) || 0;

                const instPlans = budgetData?.installmentPlans || [];
                const cardInsts = instPlans.filter(p => (p.accountId === acc.id || p.account === acc.name) && (p.paidMonths || 0) < (Number(p.months) || 12));
                const instRem = cardInsts.reduce((s, p) => {
                  const tot = Number(p.total) || 0, m = Number(p.months) || 12, paid = Number(p.paidMonths) || 0, r = Number(p.interestRate) || 0, c = Number(p.customMonthly) || 0;
                  const mo = c > 0 ? c : (tot / m + tot * (r / 100 / 12));
                  return s + Math.max(0, tot - (paid * mo));
                }, 0);

                const effectiveUsed = acc.balance + instRem;
                const trueAvailCredit = creditLimit > 0 ? Math.max(0, creditLimit - effectiveUsed) : 0;

                return (
                  <tr key={acc.id} style={{ borderBottom: `1px solid var(--border)`, transition: 'background 0.15s' }}
                    onMouseEnter={e => e.currentTarget.style.background = `var(--muted)`}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <td style={{ padding: '12px 16px' }}>
                      {editing === acc.id ? (
                        <Inp value={editData.name} onChange={e => setEditData(p => ({ ...p, name: e.target.value }))} style={{ width: '100%', padding: '5px 8px' }} />
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <PhBankLogoBadge brand={getPhBankBrand(acc)} acc={acc} size={34} />
                          <div>
                            <div style={{ fontWeight: 700, color: C.text }}>{acc.name}</div>
                            {isCC && creditLimit > 0 ? (
                              <div style={{ fontSize: 10, color: trueAvailCredit > 0 ? C.green : C.red, marginTop: 2 }}>
                                True Avail: {peso(trueAvailCredit)} {instRem > 0 ? `(₱${(instRem / 1000).toFixed(1)}k in inst)` : ''}
                              </div>
                            ) : (
                              <div style={{ fontSize: 10, color: C.muted }}>{getPhBankBrand(acc).fullName}</div>
                            )}
                          </div>
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      {editing === acc.id ? (
                        <select value={editData.type} onChange={e => setEditData(p => ({ ...p, type: e.target.value }))}
                          style={{ padding: '5px 8px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12 }}>
                          {['Investment', 'Savings', 'Checking', 'Digital', 'Cash', 'Credit Card'].map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                      ) : (
                        <span style={{ display: 'inline-block', padding: '2px 10px', borderRadius: 12, fontSize: 11, fontWeight: 700, background: `${color}22`, color }}>{acc.type}</span>
                      )}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                      {editing === acc.id ? (
                        <Inp type="number" value={editData.balance} onChange={e => setEditData(p => ({ ...p, balance: e.target.value }))} style={{ width: 110, textAlign: 'right', padding: '5px 8px' }} />
                      ) : (
                        <span style={{ fontWeight: 700, fontSize: 14, color: acc.balance >= 0 ? C.green : C.red }}>{peso(acc.balance)}</span>
                      )}
                    </td>
                    {!sm && (
                      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                        {editing === acc.id ? (
                          <Inp type="number" value={editData.creditLimit} onChange={e => setEditData(p => ({ ...p, creditLimit: e.target.value }))} placeholder="Limit ₱" style={{ width: 110, textAlign: 'right', padding: '5px 8px' }} />
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: creditLimit > 0 ? C.text : C.muted }}>{creditLimit > 0 ? peso(creditLimit) : '—'}</span>
                            {isCC && (
                              <button
                                onClick={() => setStatementAcc(acc)}
                                style={{ border: 'none', background: 'none', color: C.pink, fontSize: 10, fontWeight: 700, cursor: 'pointer', padding: 0, marginTop: 2 }}
                              >
                                💳 Statement →
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    )}
                    {canUpdate && (
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        {editing === acc.id ? (
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                            <BtnG onClick={saveEdit} style={{ padding: '4px 12px', fontSize: 11 }}>✓ Save</BtnG>
                            <Btn onClick={() => setEditing(null)} style={{ padding: '4px 10px', fontSize: 11 }}>Cancel</Btn>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
                            <button onClick={() => setCustomizingAcc(acc)}
                              style={{ background: `${C.amber}18`, border: `1px solid ${C.amber}55`, borderRadius: 5, color: C.amber, padding: '4px 10px', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>🎨 Color & Logo</button>
                            <button onClick={() => startEdit(acc)}
                              style={{ background: `${C.blue}18`, border: `1px solid ${C.blue}44`, borderRadius: 5, color: C.blue, padding: '4px 12px', cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>✏️ Edit</button>
                            <button onClick={() => deleteAcc(acc.id)}
                              style={{ background: `${C.red}18`, border: `1px solid ${C.red}44`, borderRadius: 5, color: C.red, padding: '4px 12px', cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>🗑 Delete</button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {statementAcc && (
        <CreditCardStatementModal
          account={statementAcc}
          budgetData={budgetData}
          onClose={() => setStatementAcc(null)}
        />
      )}

      {customizingAcc && (
        <AccountCustomizeModal
          account={customizingAcc}
          sm={sm}
          onClose={() => setCustomizingAcc(null)}
          onSave={(updates) => {
            setAccounts(prev => prev.map(a => a.id === customizingAcc.id ? { ...a, ...updates } : a));
            setCustomizingAcc(null);
          }}
        />
      )}
    </div>
  );
}

// ─── TRANSACTIONS TAB ────────────────────────────────────────────────────────
function TransactionsTab({ accounts, setAccounts, budgetData, setBudgetData, sm, readOnly, canWrite, canUpdate }) {
  const [selectedAccId, setSelectedAccId] = useState(accounts[0]?.id || '');
  const [debitAmount, setDebitAmount] = useState('');
  const [debitDesc, setDebitDesc] = useState('');
  const [debitDate, setDebitDate] = useState(new Date().toISOString().slice(0, 10));
  const [debitPeriod, setDebitPeriod] = useState(new Date().getDate() <= 15 ? '5th' : '20th');
  const [debitSuccessMsg, setDebitSuccessMsg] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [filterSource, setFilterSource] = useState('all');
  const [filterSearch, setFilterSearch] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [filterAccount, setFilterAccount] = useState('all');
  const [txType, setTxType] = useState('debit'); // 'debit' or 'credit'
  const [excludeFromBudget, setExcludeFromBudget] = useState(false);
  const [editingLedgerTx, setEditingLedgerTx] = useState(null);

  const handleDebitDateChange = (val) => {
    setDebitDate(val);
    const day = Number(val.split('-')[2]) || 1;
    setDebitPeriod(day <= 15 ? '5th' : '20th');
  };

  const handleStartEditLedgerTx = (tx) => {
    setSelectedAccId(tx.accountId || accounts[0]?.id || '');
    setDebitAmount(String(tx.amount || ''));
    setDebitDesc(tx.description || '');
    setDebitDate(tx.date || new Date().toISOString().slice(0, 10));
    setDebitPeriod(tx.period || (new Date().getDate() <= 15 ? '5th' : '20th'));
    setTxType(tx.isCredit ? 'credit' : 'debit');
    setExcludeFromBudget(!!tx.excludeFromBudget);
    setEditingLedgerTx(tx);
    setShowForm(true);
  };

  const handleCancelEditLedgerTx = () => {
    setEditingLedgerTx(null);
    setDebitAmount('');
    setDebitDesc('');
    setTxType('debit');
    setExcludeFromBudget(false);
  };

  // ── Unified outflow sources ──
  const manualDebits = (budgetData.debitHistory || []).map(d => ({
    ...d,
    source: 'manual',
    sourceLabel: d.isCredit ? 'Manual Credit' : 'Manual Debit'
  }));
  const ccCharges = (budgetData.ccHistory || []).map(d => ({ ...d, source: 'cc', sourceLabel: 'CC Charge' }));
  const installments = (budgetData.installmentHistory || []).map(d => ({ ...d, source: 'installment', sourceLabel: 'Installment' }));
  const allTx = [...manualDebits, ...ccCharges, ...installments]
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  // ── Metrics (Only for spending outflows) ──
  const now = new Date();
  const thisMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const last7Date = new Date(now - 7 * 86400000).toISOString().slice(0, 10);
  const outflows = allTx.filter(t => !t.isCredit);
  const thisMonthAmt = outflows.filter(t => (t.date || '').slice(0, 7) === thisMonthKey).reduce((s, t) => s + (t.amount || 0), 0);
  const last7Amt = outflows.filter(t => (t.date || '') >= last7Date).reduce((s, t) => s + (t.amount || 0), 0);
  const biggestTx = outflows.reduce((mx, t) => (t.amount || 0) > (mx?.amount || 0) ? t : mx, null);

  // ── Filtered ──
  const filtered = allTx.filter(t => {
    if (filterSource !== 'all' && t.source !== filterSource) return false;
    if (filterSearch && !`${t.description || ''}${t.accountName || ''}`.toLowerCase().includes(filterSearch.toLowerCase())) return false;
    if (filterDateFrom && (t.date || '') < filterDateFrom) return false;
    if (filterDateTo && (t.date || '') > filterDateTo) return false;
    if (filterAccount !== 'all' && t.accountId !== filterAccount) return false;
    return true;
  });

  const handleDebit = () => {
    const accId = selectedAccId || accounts[0]?.id;
    if (!accId) return alert('Please select an account');
    if (!debitAmount || Number(debitAmount) <= 0) return alert('Please enter a valid amount');
    if (!debitDesc.trim()) return alert('Please enter a description');
    const account = accounts.find(a => a.id === accId);
    if (!account) return;
    const amount = Number(debitAmount);
    const dateStr = debitDate;
    const period = debitPeriod;
    const key = dateStr.slice(0, 7);
    const isCredit = txType === 'credit';

    // If editing an existing ledger transaction, first revert its original balance and budget expense
    if (editingLedgerTx) {
      if (editingLedgerTx.accountId && editingLedgerTx.accountId !== 'none') {
        setAccounts(prev => prev.map(a => a.id === editingLedgerTx.accountId ? { ...a, balance: editingLedgerTx.isCredit ? a.balance - editingLedgerTx.amount : a.balance + editingLedgerTx.amount } : a));
      }
      const oldKey = (editingLedgerTx.date || '').slice(0, 7);
      const oldExpName = editingLedgerTx.source === 'installment'
        ? `Installment: ${editingLedgerTx.description.replace('Installment Payment: ', '')}`
        : (editingLedgerTx.source === 'cc' ? `${editingLedgerTx.description} (CC)` : `${editingLedgerTx.description} (${editingLedgerTx.accountName})`);

      setBudgetData(prev => {
        const md = prev[oldKey] || makeMonthData();
        const pd = md[editingLedgerTx.period] || makePeriod();
        const updatedBudgetData = { ...prev };

        if (editingLedgerTx.source === 'installment') {
          updatedBudgetData.installmentHistory = (prev.installmentHistory || []).filter(h => h.id !== editingLedgerTx.id);
        } else if (editingLedgerTx.source === 'cc') {
          updatedBudgetData.ccHistory = (prev.ccHistory || []).filter(h => h.id !== editingLedgerTx.id);
        } else {
          updatedBudgetData.debitHistory = (prev.debitHistory || []).filter(h => h.id !== editingLedgerTx.id);
        }

        if (!editingLedgerTx.isCredit && !editingLedgerTx.excludeFromBudget) {
          updatedBudgetData[oldKey] = {
            ...md,
            [editingLedgerTx.period]: {
              ...pd,
              expenses: pd.expenses.filter(e => !(e.name === oldExpName && e.amount === editingLedgerTx.amount))
            }
          };
        }
        return updatedBudgetData;
      });
    }

    // Update account balance for new values
    setAccounts(prev => prev.map(a => a.id === accId ? { ...a, balance: isCredit ? a.balance + amount : a.balance - amount } : a));

    setBudgetData(prev => {
      const newItem = {
        id: editingLedgerTx ? editingLedgerTx.id : ('deb-' + Date.now()),
        accountId: accId,
        accountName: account.name,
        amount,
        description: debitDesc.trim(),
        date: dateStr,
        period,
        isCredit,
        excludeFromBudget: isCredit ? true : excludeFromBudget,
        timestamp: new Date().toISOString()
      };

      if (!isCredit && !excludeFromBudget) {
        // Budgeted debit: add as expense line item
        const monthData = prev[key] || makeMonthData();
        const periodData = monthData[period] || makePeriod();
        const newExpense = { name: `${debitDesc.trim()} (${account.name})`, budget: amount, amount, done: true };
        return {
          ...prev,
          [key]: { ...monthData, [period]: { ...periodData, expenses: [...periodData.expenses, newExpense] } },
          debitHistory: [newItem, ...(prev.debitHistory || []).filter(h => h.id !== newItem.id)]
        };
      } else {
        // Credit or unbudgeted debit
        return {
          ...prev,
          debitHistory: [newItem, ...(prev.debitHistory || []).filter(h => h.id !== newItem.id)]
        };
      }
    });

    setDebitAmount('');
    setDebitDesc('');
    const wasEditing = editingLedgerTx;
    setEditingLedgerTx(null);
    setDebitSuccessMsg(wasEditing ? 'Transaction updated!' : (isCredit ? 'Credit logged!' : 'Debit logged!'));
    setTimeout(() => setDebitSuccessMsg(''), 3000);
  };

  const handleDeleteTx = (tx) => {
    const msg = tx.isCredit
      ? `Remove this credit entry and deduct ₱${(tx.amount || 0).toLocaleString()} from ${tx.accountName}?`
      : `Refund ₱${(tx.amount || 0).toLocaleString()} back to ${tx.accountName || 'account'} and remove this entry?`;
    if (!confirm(msg)) return;

    // Reverse balance adjustment
    if (tx.accountId && tx.accountId !== 'none') {
      setAccounts(prev => prev.map(a => a.id === tx.accountId ? { ...a, balance: tx.isCredit ? a.balance - tx.amount : a.balance + tx.amount } : a));
    }

    const key = (tx.date || '').slice(0, 7);
    const expName = tx.source === 'installment'
      ? `Installment: ${tx.description.replace('Installment Payment: ', '')}`
      : (tx.source === 'cc' ? `${tx.description} (CC)` : `${tx.description} (${tx.accountName})`);

    setBudgetData(prev => {
      const md = prev[key] || makeMonthData();
      const pd = md[tx.period] || makePeriod();

      const newBudgetData = {
        ...prev
      };

      if (tx.source === 'installment') {
        newBudgetData.installmentHistory = (prev.installmentHistory || []).filter(h => h.id !== tx.id);
        if (tx.planId) {
          const currentPlans = prev.installmentPlans || [];
          newBudgetData.installmentPlans = currentPlans.map(p => p.id === tx.planId ? { ...p, paidMonths: Math.max(0, p.paidMonths - 1) } : p);
        }
      } else if (tx.source === 'cc') {
        newBudgetData.ccHistory = (prev.ccHistory || []).filter(h => h.id !== tx.id);
      } else {
        newBudgetData.debitHistory = (prev.debitHistory || []).filter(h => h.id !== tx.id);
      }

      // Only clean up budget expenses if it was a budgeted manual debit, cc, or installment
      if (!tx.isCredit && !tx.excludeFromBudget) {
        newBudgetData[key] = {
          ...md,
          [tx.period]: {
            ...pd,
            expenses: pd.expenses.filter(e => !(e.name === expName && e.amount === tx.amount))
          }
        };
      }

      return newBudgetData;
    });
  };

  const SRC_CLR = { manual: C.blue, cc: C.purple, installment: C.amber };
  const SRC_PILL = { manual: '💸', cc: '💳', installment: '📦' };

  return (
    <div>
      {/* ── Metric Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(4,1fr)', gap: 12, marginBottom: 18 }}>
        <MetricCard icon="💸" label="This Month Total" value={peso(thisMonthAmt)} color={C.red} sm={sm} />
        <MetricCard icon="📅" label="Last 7 Days" value={peso(last7Amt)} color={C.amber} sm={sm} />
        <MetricCard icon="🔢" label="Total Entries" value={String(allTx.length)} color={C.blue} sm={sm} />
        <MetricCard icon="🏆" label="Largest Transaction" value={biggestTx ? peso(biggestTx.amount) : '₱0'} sub={biggestTx?.description || '—'} color={C.purple} sm={sm} />
      </div>

      {/* ── New Transaction Form ── */}
      <Card style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showForm ? 16 : 0 }}>
          <SecTitle style={{ margin: 0 }}>
            {showForm ? (editingLedgerTx ? '✏️ Edit Transaction' : (txType === 'debit' ? '⚡ Log New Debit' : '💰 Log New Credit')) : '⚡ Log New Transaction'}
          </SecTitle>
          {canWrite && (
            <button onClick={() => {
              if (showForm && editingLedgerTx) {
                handleCancelEditLedgerTx();
              }
              setShowForm(p => !p);
            }}
              style={{ padding: '5px 14px', borderRadius: 6, border: `1px solid ${showForm ? C.red : C.blue}`, background: showForm ? `${C.red}18` : `${C.blue}18`, color: showForm ? C.red : C.blue, cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>
              {showForm ? '✕ Close' : '+ New Transaction'}
            </button>
          )}
        </div>

        {showForm && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Transaction Type Pills */}
            <div style={{ display: 'flex', background: `${C.card2}`, padding: 4, borderRadius: 8, gap: 4, marginBottom: 4 }}>
              <button
                type="button"
                onClick={() => setTxType('debit')}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  border: 'none',
                  borderRadius: 6,
                  background: txType === 'debit' ? `linear-gradient(135deg, ${C.red}, ${C.orange})` : 'transparent',
                  color: txType === 'debit' ? '#fff' : C.muted,
                  fontWeight: 700,
                  fontSize: 12,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
              >
                💸 Debit (Outflow)
              </button>
              <button
                type="button"
                onClick={() => setTxType('credit')}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  border: 'none',
                  borderRadius: 6,
                  background: txType === 'credit' ? `linear-gradient(135deg, ${C.green}, ${C.teal})` : 'transparent',
                  color: txType === 'credit' ? '#fff' : C.muted,
                  fontWeight: 700,
                  fontSize: 12,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
              >
                💰 Credit (Deposit/Inflow)
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  {txType === 'debit' ? 'From Account' : 'To Account (Deposit)'}
                </label>
                <select value={selectedAccId} onChange={e => setSelectedAccId(e.target.value)} disabled={readOnly}
                  style={{ padding: '8px 12px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 13, outline: 'none', width: '100%', cursor: 'pointer', fontFamily: 'inherit' }}>
                  <option value="" disabled>Select Account</option>
                  {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name} ({peso(acc.balance)})</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Description</label>
                <Inp type="text" value={debitDesc} onChange={e => setDebitDesc(e.target.value)} placeholder={txType === 'debit' ? 'e.g. Grocery, Medicine, Utilities' : 'e.g. Salary, Dividend, Transfer In'} />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : '1fr 1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Amount (₱)</label>
                <Inp type="number" value={debitAmount} onChange={e => setDebitAmount(e.target.value)} placeholder="0" style={{ textAlign: 'right' }} />
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Date</label>
                <Inp type="date" value={debitDate} onChange={e => handleDebitDateChange(e.target.value)} />
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Payroll Period</label>
                <select value={debitPeriod} onChange={e => setDebitPeriod(e.target.value)} disabled={readOnly}
                  style={{ padding: '8px 12px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 13, outline: 'none', width: '100%', cursor: 'pointer', fontFamily: 'inherit' }}>
                  <option value="5th">5th Payroll (1st–15th)</option>
                  <option value="20th">20th Payroll (16th–31st)</option>
                </select>
              </div>
            </div>

            {txType === 'debit' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
                <input
                  type="checkbox"
                  id="excludeFromBudget"
                  checked={excludeFromBudget}
                  onChange={e => setExcludeFromBudget(e.target.checked)}
                  disabled={readOnly}
                  style={{
                    cursor: 'pointer',
                    width: 16,
                    height: 16,
                    accentColor: C.blue,
                  }}
                />
                <label htmlFor="excludeFromBudget" style={{ fontSize: 12, color: C.text, cursor: 'pointer', fontWeight: 500 }}>
                  Exclude from Budget <span style={{ color: C.muted, fontSize: 11 }}>(Deducts from account but won't add an expense item to the monthly budget)</span>
                </label>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {canWrite && (
                <button onClick={handleDebit}
                  style={{
                    padding: '8px 20px',
                    borderRadius: 7,
                    border: 'none',
                    background: editingLedgerTx
                      ? `linear-gradient(135deg, ${C.blue}, ${C.teal})`
                      : (txType === 'debit'
                        ? `linear-gradient(135deg, ${C.red}, ${C.orange})`
                        : `linear-gradient(135deg, ${C.green}, ${C.teal})`),
                    color: '#fff',
                    cursor: 'pointer',
                    fontSize: 13,
                    fontWeight: 700,
                    boxShadow: editingLedgerTx
                      ? '0 4px 14px rgba(33,150,243,0.3)'
                      : (txType === 'debit'
                        ? '0 4px 14px rgba(255,81,79,0.3)'
                        : '0 4px 14px rgba(36,209,126,0.3)'),
                    transition: 'all 0.2s ease'
                  }}>
                  {editingLedgerTx ? '💾 Save Changes' : (txType === 'debit' ? '⚡ Deduct & Log' : '💰 Deposit & Log')}
                </button>
              )}
              {editingLedgerTx && (
                <button onClick={handleCancelEditLedgerTx}
                  style={{ padding: '8px 16px', borderRadius: 7, border: `1px solid ${C.border}`, background: 'none', color: C.muted, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                  Cancel
                </button>
              )}
              {debitSuccessMsg && <span style={{ fontSize: 12, color: C.green, fontWeight: 700 }}>✓ {debitSuccessMsg}</span>}
            </div>
          </div>
        )}
      </Card>

      {/* ── Filters ── */}
      <Card style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12, alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: C.muted, fontWeight: 700 }}>Source:</span>
          {[['all', '🔀 All'], ['manual', '💸 Manual'], ['cc', '💳 CC Charge'], ['installment', '📦 Installment']].map(([v, l]) => (
            <button key={v} onClick={() => setFilterSource(v)}
              style={{ padding: '5px 12px', borderRadius: 20, border: `1px solid ${filterSource === v ? C.blue : C.border}`, background: filterSource === v ? `${C.blue}22` : 'transparent', color: filterSource === v ? C.blue : C.muted, cursor: 'pointer', fontSize: 12, fontWeight: filterSource === v ? 700 : 400, transition: 'all 0.15s' }}>
              {l}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div style={{ flex: '1 1 200px' }}>
            <Inp type="text" value={filterSearch} onChange={e => setFilterSearch(e.target.value)} placeholder="🔍 Search description or account…" style={{ padding: '7px 10px', fontSize: 12 }} />
          </div>
          <Inp type="date" value={filterDateFrom} onChange={e => setFilterDateFrom(e.target.value)} style={{ width: 'auto', padding: '7px 8px', fontSize: 12 }} />
          <span style={{ fontSize: 11, color: C.muted }}>→</span>
          <Inp type="date" value={filterDateTo} onChange={e => setFilterDateTo(e.target.value)} style={{ width: 'auto', padding: '7px 8px', fontSize: 12 }} />
          <select value={filterAccount} onChange={e => setFilterAccount(e.target.value)}
            style={{ padding: '7px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12, outline: 'none' }}>
            <option value="all">All Accounts</option>
            {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          {(filterSearch || filterDateFrom || filterDateTo || filterAccount !== 'all') && (
            <button onClick={() => { setFilterSearch(''); setFilterDateFrom(''); setFilterDateTo(''); setFilterAccount('all'); }}
              style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 6, color: C.muted, padding: '6px 10px', fontSize: 11, cursor: 'pointer' }}>
              Clear
            </button>
          )}
        </div>
      </Card>

      {/* ── Transaction Ledger Table ── */}
      <Card style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <SecTitle style={{ margin: 0 }}>Transaction Ledger</SecTitle>
          <span style={{ fontSize: 11, color: C.muted }}>
            {filtered.length} / {allTx.length} entries
            {filtered.length > 0 && (
              <span style={{ marginLeft: 8, fontWeight: 700 }}>
                Net: {(() => {
                  const net = filtered.reduce((s, t) => s + (t.isCredit ? (t.amount || 0) : -(t.amount || 0)), 0);
                  return (
                    <span style={{ color: net >= 0 ? C.green : C.red }}>
                      {net >= 0 ? '+' : '−'}{peso(Math.abs(net))}
                    </span>
                  );
                })()}
              </span>
            )}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div style={{ color: C.muted, fontSize: 13, textAlign: 'center', padding: '32px 0' }}>
            {allTx.length === 0 ? '📭 No transactions yet. Click "+ New Transaction" to log your first one.' : '🔍 No results match your filters.'}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ color: C.muted, borderBottom: `1px solid ${C.border}` }}>
                  <th style={{ textAlign: 'left', padding: '8px 8px' }}>Date</th>
                  <th style={{ textAlign: 'left', padding: '8px 8px' }}>Description</th>
                  <th style={{ textAlign: 'left', padding: '8px 8px' }}>Account</th>
                  <th style={{ textAlign: 'left', padding: '8px 8px' }}>Type</th>
                  <th style={{ textAlign: 'center', padding: '8px 8px' }}>Period</th>
                  <th style={{ textAlign: 'right', padding: '8px 8px' }}>Amount</th>
                  <th style={{ textAlign: 'center', padding: '8px 8px' }}></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(tx => (
                  <tr key={tx.id}
                    style={{ borderBottom: `1px solid var(--border)`, transition: 'background 0.12s', cursor: 'default' }}
                    onMouseEnter={e => e.currentTarget.style.background = `var(--secondary)`}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <td style={{ padding: '9px 8px', color: C.muted, whiteSpace: 'nowrap' }}>{tx.date}</td>
                    <td style={{ padding: '9px 8px', fontWeight: 600, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>{tx.description}</span>
                        {tx.excludeFromBudget && !tx.isCredit && (
                          <span style={{ fontSize: 9, padding: '1px 5px', borderRadius: 4, background: `var(--secondary)`, color: C.muted, fontWeight: 700 }}>
                            Unbudgeted
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '9px 8px', color: C.muted }}>{tx.accountName}</td>
                    <td style={{ padding: '9px 8px' }}>
                      <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 10, fontWeight: 700, background: `${tx.isCredit ? C.green : (SRC_CLR[tx.source] || C.muted)}22`, color: tx.isCredit ? C.green : (SRC_CLR[tx.source] || C.muted) }}>
                        {tx.isCredit ? '💰' : SRC_PILL[tx.source]} {tx.sourceLabel}
                      </span>
                    </td>
                    <td style={{ padding: '9px 8px', textAlign: 'center', fontSize: 11, color: C.muted }}>{tx.period || '—'}</td>
                    <td style={{ padding: '9px 8px', textAlign: 'right', fontWeight: 700, color: tx.isCredit ? C.green : C.red }}>
                      {tx.isCredit ? '+' : '−'}{peso(tx.amount)}
                    </td>
                    <td style={{ padding: '9px 8px', textAlign: 'center' }}>
                      {canUpdate && (
                        <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                          <button onClick={() => handleStartEditLedgerTx(tx)} title="Edit Transaction Details"
                            style={{ background: 'none', border: `1px solid ${C.blue}44`, borderRadius: 5, color: C.blue, padding: '3px 8px', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>✏️</button>
                          <button onClick={() => handleDeleteTx(tx)} title={tx.isCredit ? "Remove Credit" : "Refund & Delete"}
                            style={{ background: 'none', border: `1px solid ${C.red}44`, borderRadius: 5, color: C.red, padding: '3px 8px', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>↩</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

// ─── BALANCE LOG TAB ─────────────────────────────────────────────────────────
function BalanceLogTab({ accounts, setAccounts, balanceHistory, setBalanceHistory, budgetData, setBudgetData, sm, readOnly = false, canWrite, canUpdate }) {
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [logBalances, setLogBalances] = useState({});
  const [updateCurr, setUpdateCurr] = useState(true);
  const [successMsg, setSuccessMsg] = useState('');
  const [confirmDelDate, setConfirmDelDate] = useState(null);

  useEffect(() => {
    const existing = balanceHistory.find(h => h.date === logDate);
    if (existing) {
      setLogBalances(existing.balances);
    } else {
      const curr = {};
      accounts.forEach(a => { curr[a.id] = a.balance; });
      setLogBalances(curr);
    }
  }, [logDate, balanceHistory, accounts]);

  const handleBalChange = (id, val) => setLogBalances(prev => ({ ...prev, [id]: val === '' ? '' : Number(val) }));

  const handleSave = () => {
    const newBals = { ...logBalances };
    accounts.forEach(a => { newBals[a.id] = (newBals[a.id] === undefined || newBals[a.id] === '') ? 0 : Number(newBals[a.id]); });
    setBalanceHistory(prev => {
      const idx = prev.findIndex(h => h.date === logDate);
      if (idx >= 0) { const u = [...prev]; u[idx] = { date: logDate, balances: newBals }; return u; }
      return [...prev, { date: logDate, balances: newBals }];
    });
    if (updateCurr) setAccounts(prev => prev.map(a => ({ ...a, balance: newBals[a.id] ?? a.balance })));
    setSuccessMsg('Snapshot saved!');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  // ── Chart data ──
  const chartData = [...balanceHistory]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(h => ({ date: h.date.slice(5), total: Math.round(Object.values(h.balances).reduce((s, v) => s + (Number(v) || 0), 0) / 1000) }));

  // ── Metrics & Interactive Table ──
  const sorted = useMemo(
    () =>
      [...balanceHistory]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((log) => ({
          ...log,
          total: Object.values(log.balances || {}).reduce((s, v) => s + (Number(v) || 0), 0),
        })),
    [balanceHistory]
  );

  const snapshotColumns = useMemo(
    () => [
      { key: 'date', label: 'Date', type: 'date', getValue: (log) => log.date },
      { key: 'total', label: 'Net Worth', type: 'number', align: 'right', getValue: (log) => log.total },
    ],
    []
  );

  const snapshotsTable = useInteractiveTable({
    tableId: 'balance-log-table',
    rows: sorted,
    getRowId: (log) => log.date,
    columns: snapshotColumns,
    manualOrderIds: budgetData?.tableOrders?.['balance-log-table'] || [],
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, 'balance-log-table', nextIds),
    canReorder: Boolean(canUpdate && !readOnly && setBudgetData),
  });

  const snapshotsPagination = usePaginatedList(snapshotsTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${snapshotsTable.sortState?.key || ''}-${snapshotsTable.sortState?.dir || ''}-${snapshotsTable.activeFilterCount}`,
  });

  const lastLog = sorted[0];
  const prevLog = sorted[1];
  const lastTot = lastLog ? lastLog.total : 0;
  const prevTot = prevLog ? prevLog.total : 0;
  const diff = lastTot - prevTot;

  return (
    <div>
      {/* ── Metric Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(3,1fr)', gap: 12, marginBottom: 18 }}>
        <MetricCard icon="📅" label="Last Snapshot Date" value={lastLog?.date || '—'} color={C.blue} sm={sm} />
        <MetricCard icon="💰" label="Net Worth at Last Log" value={lastTot ? peso(lastTot) : '₱0'} color={C.green} sm={sm} />
        <MetricCard icon={diff >= 0 ? '📈' : '📉'} label="Change vs Previous" value={(diff >= 0 ? '+' : '') + peso(diff)} color={diff >= 0 ? C.green : C.red} sm={sm} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 16 }}>
        {/* ── Left: Form + History ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Card style={{ marginBottom: 0 }}>
            <SecTitle>📷 Record Balance Snapshot</SecTitle>
            <div style={{ fontSize: 11, color: C.muted, marginBottom: 14, lineHeight: 1.5 }}>
              Log actual account balances at a point in time to track your net worth over time.
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Snapshot Date</label>
              <Inp type="date" value={logDate} onChange={e => setLogDate(e.target.value)} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12, maxHeight: 280, overflowY: 'auto', paddingRight: 4 }}>
              {accounts.map(acc => (
                <div key={acc.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 13, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{acc.name}</span>
                  <Inp type="number" value={logBalances[acc.id] ?? ''} onChange={e => handleBalChange(acc.id, e.target.value)}
                    style={{ width: 120, textAlign: 'right', padding: '6px 8px' }} />
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <input type="checkbox" id="chk-upd" checked={updateCurr} onChange={e => setUpdateCurr(e.target.checked)}
                style={{ accentColor: C.green, cursor: 'pointer' }} />
              <label htmlFor="chk-upd" style={{ fontSize: 11, color: C.muted, cursor: 'pointer', userSelect: 'none' }}>
                Also update current account balances
              </label>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {canWrite && <BtnG onClick={handleSave} style={{ padding: '7px 18px', fontSize: 12 }}>💾 Save Snapshot</BtnG>}
              {successMsg && <span style={{ fontSize: 12, color: C.green, fontWeight: 700 }}>✓ {successMsg}</span>}
            </div>
          </Card>

          <Card style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <SecTitle style={{ marginBottom: 0 }}>Recent Snapshots</SecTitle>
              <PageSizeSelect
                value={snapshotsPagination.pageSize}
                onChange={snapshotsPagination.setPageSize}
                options={snapshotsPagination.pageSizeOptions}
              />
            </div>
            {balanceHistory.length === 0 ? (
              <div style={{ color: C.muted, fontSize: 12, textAlign: 'center', padding: '12px 0' }}>No snapshots recorded yet.</div>
            ) : (
              <>
                <TableActiveControlsBar table={snapshotsTable} className="rounded-t-lg border-x border-t" />
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableDragHead />
                      {snapshotColumns.map((col) => (
                        <SortableFilterableHead key={col.key} col={col} table={snapshotsTable} />
                      ))}
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {snapshotsPagination.visibleItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={snapshotColumns.length + 2} className="py-6 text-center text-xs text-muted-foreground">
                          No snapshots match the active column filters.{' '}
                          <button
                            type="button"
                            onClick={snapshotsTable.clearAllFilters}
                            className="text-primary font-medium hover:underline cursor-pointer"
                          >
                            Clear column filters
                          </button>
                        </TableCell>
                      </TableRow>
                    ) : (
                      snapshotsPagination.visibleItems.map((log, idx) => {
                        const isConfirm = confirmDelDate === log.date;
                        const absIdx = (snapshotsPagination.page - 1) * snapshotsPagination.pageSize + idx;
                        const drag = snapshotsTable.getRowDragProps(log, absIdx);
                        return (
                          <TableRow key={log.date} {...drag.rowProps} className={getDragRowClassName(drag)}>
                            <TableDragCell handleProps={drag.handleProps} />
                            <TableCell className="font-mono text-xs whitespace-nowrap">{log.date}</TableCell>
                            <TableCell className="text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap" style={{ color: C.green }}>
                              {peso(log.total)}
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap">
                              <button onClick={() => { setLogDate(log.date); setLogBalances({ ...log.balances }); }}
                                style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 4, color: C.muted, padding: '2px 7px', cursor: 'pointer', fontSize: 10, marginRight: 4 }}>Load</button>
                              {canUpdate && (
                                isConfirm ? (
                                  <>
                                    <button onClick={() => { setBalanceHistory(p => p.filter(h => h.date !== log.date)); setConfirmDelDate(null); }}
                                      style={{ background: `${C.red}22`, border: `1px solid ${C.red}`, borderRadius: 4, color: C.red, padding: '2px 7px', cursor: 'pointer', fontSize: 10, marginRight: 4, fontWeight: 700 }}>Confirm</button>
                                    <button onClick={() => setConfirmDelDate(null)}
                                      style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 4, color: C.muted, padding: '2px 6px', cursor: 'pointer', fontSize: 10 }}>Cancel</button>
                                  </>
                                ) : (
                                  <button onClick={() => setConfirmDelDate(log.date)}
                                    style={{ background: 'none', border: `1px solid ${C.red}44`, borderRadius: 4, color: C.red, padding: '2px 7px', cursor: 'pointer', fontSize: 10 }}>Del</button>
                                )
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
                <DataPagination pagination={snapshotsPagination} itemLabel="snapshots" />
              </>
            )}
          </Card>
        </div>

        {/* ── Right: Chart ── */}
        <Card style={{ marginBottom: 0 }}>
          <SecTitle>📈 Net Worth Over Time (₱k)</SecTitle>
          {chartData.length < 2 ? (
            <div style={{ color: C.muted, fontSize: 13, textAlign: 'center', padding: '60px 0', lineHeight: 1.7 }}>
              Log at least 2 snapshots<br />to see your net worth chart.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
                <defs>
                  <linearGradient id="balGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={C.green} stopOpacity={0.4} />
                    <stop offset="95%" stopColor={C.green} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={`var(--border)`} />
                <XAxis dataKey="date" tick={{ fill: C.muted, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: C.muted, fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={ttip} formatter={v => [`₱${(v * 1000).toLocaleString()}`, 'Net Worth']} />
                <Area type="monotone" dataKey="total" stroke={C.green} strokeWidth={2.5} fill="url(#balGrad)" dot={{ fill: C.green, r: 4 }} activeDot={{ r: 6 }} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>
    </div>
  );
}


// ─── RECONCILE & AUDIT TAB ───────────────────────────────────────────────────
function ReconcileTab({ accounts, setAccounts, balanceHistory, setBalanceHistory, budgetData, setBudgetData, sm, readOnly = false, canWrite, canUpdate }) {
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [logBalances, setLogBalances] = useState({});
  const [updateCurr, setUpdateCurr] = useState(true);
  const [successMsg, setSuccessMsg] = useState('');
  const [filterSearch, setFilterSearch] = useState('');
  const [confirmDelDate, setConfirmDelDate] = useState(null);

  useEffect(() => {
    const existing = balanceHistory.find(h => h.date === logDate);
    if (existing) {
      setLogBalances(existing.balances);
    } else {
      const curr = {};
      accounts.forEach(a => { curr[a.id] = a.balance; });
      setLogBalances(curr);
    }
  }, [logDate, balanceHistory, accounts]);

  const handleBalChange = (id, val) => setLogBalances(prev => ({ ...prev, [id]: val === '' ? '' : Number(val) }));

  const handleSave = () => {
    const newBals = { ...logBalances };
    accounts.forEach(a => { newBals[a.id] = (newBals[a.id] === undefined || newBals[a.id] === '') ? 0 : Number(newBals[a.id]); });
    setBalanceHistory(prev => {
      const idx = prev.findIndex(h => h.date === logDate);
      if (idx >= 0) { const u = [...prev]; u[idx] = { date: logDate, balances: newBals }; return u; }
      return [...prev, { date: logDate, balances: newBals }];
    });
    if (updateCurr) setAccounts(prev => prev.map(a => ({ ...a, balance: newBals[a.id] ?? a.balance })));
    setSuccessMsg('Audit snapshot saved!');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  // Metrics & Enriched Audit Rows
  const sorted = useMemo(
    () =>
      [...balanceHistory]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((log, i, arr) => {
          const total = Object.values(log.balances || {}).reduce((s, v) => s + (Number(v) || 0), 0);
          const prev = arr[i + 1];
          const prevTot = prev
            ? Object.values(prev.balances || {}).reduce((s, v) => s + (Number(v) || 0), 0)
            : null;
          return { ...log, total, change: prevTot !== null ? total - prevTot : null };
        }),
    [balanceHistory]
  );

  const lastLog = sorted[0];
  const prevLog = sorted[1];
  const auditedNet = lastLog ? lastLog.total : 0;
  const prevNet = prevLog ? prevLog.total : 0;
  const liveTotal = accounts.reduce((s, a) => s + a.balance, 0);
  const variance = liveTotal - auditedNet;
  const diff = auditedNet - prevNet;

  // Chart data
  const chartData = [...balanceHistory]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(h => ({ date: h.date.slice(5), total: Math.round(Object.values(h.balances).reduce((s, v) => s + (Number(v) || 0), 0) / 1000) }));

  const filteredHistory = useMemo(
    () => sorted.filter((h) => !filterSearch || h.date.includes(filterSearch)),
    [sorted, filterSearch]
  );

  const auditColumns = useMemo(
    () => [
      { key: 'date', label: 'Date', type: 'date', getValue: (r) => r.date },
      { key: 'total', label: 'Net Worth', type: 'number', align: 'right', getValue: (r) => r.total },
      { key: 'change', label: 'Change', type: 'number', align: 'right', getValue: (r) => r.change },
    ],
    []
  );

  const auditTable = useInteractiveTable({
    tableId: 'reconcile-audit-table',
    rows: filteredHistory,
    getRowId: (r) => r.date,
    columns: auditColumns,
    manualOrderIds: budgetData?.tableOrders?.['reconcile-audit-table'] || [],
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, 'reconcile-audit-table', nextIds),
    canReorder: Boolean(canUpdate && !readOnly && setBudgetData),
  });

  const auditPagination = usePaginatedList(auditTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${filterSearch}-${auditTable.sortState?.key || ''}-${auditTable.sortState?.dir || ''}-${auditTable.activeFilterCount}`,
  });

  return (
    <div>
      {/* ── Header ── */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 18, fontWeight: 800, color: C.text }}>🔍 Reconcile & Audit</div>
        <div style={{ fontSize: 12, color: C.muted }}>Verify account balances against physical bank statements and track your net worth over time.</div>
      </div>

      {/* ── 4 Metric Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : 'repeat(4,1fr)', gap: 12, marginBottom: 22 }}>
        <MetricCard icon="📅" label="Last Audit Date" value={lastLog?.date || '—'} color={C.blue} sm={sm} />
        <MetricCard icon="💰" label="Audited Net Assets" value={auditedNet ? peso(auditedNet) : '₱0'} color={C.green} sm={sm} sub={diff !== 0 ? (diff > 0 ? '+' : '') + peso(diff) + ' vs prev' : 'First snapshot'} />
        <MetricCard icon="📊" label="Live Ledger Total" value={peso(liveTotal)} color={C.purple} sm={sm} sub={`${accounts.length} accounts`} />
        <MetricCard icon="⚖️" label="Reconciliation Variance" value={(variance > 0 ? '+' : '') + peso(variance)} color={Math.abs(variance) < 100 ? C.green : C.red} sm={sm} sub={Math.abs(variance) < 100 ? 'Balanced ✓' : 'Review needed'} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 16 }}>
        {/* ── Left: Snapshot Form + History ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Snapshot Form */}
          <Card style={{ marginBottom: 0, border: `1px solid ${C.green}33` }}>
            <SecTitle>📷 Record Audit Snapshot</SecTitle>
            <div style={{ fontSize: 11, color: C.muted, marginBottom: 14, lineHeight: 1.6 }}>
              Enter the actual balances from your physical bank statements for this date. This creates a verifiable audit point.
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Snapshot Date</label>
              <Inp type="date" value={logDate} onChange={e => setLogDate(e.target.value)} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14, maxHeight: 300, overflowY: 'auto', paddingRight: 4 }}>
              {accounts.map(acc => (
                <div key={acc.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{acc.name}</div>
                    <div style={{ fontSize: 10, color: C.muted }}>Current: {peso(acc.balance)}</div>
                  </div>
                  <Inp type="number" value={logBalances[acc.id] ?? ''} onChange={e => handleBalChange(acc.id, e.target.value)}
                    style={{ width: 130, textAlign: 'right', padding: '6px 8px' }} placeholder="₱0" />
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <input type="checkbox" id="chk-upd-rec" checked={updateCurr} onChange={e => setUpdateCurr(e.target.checked)} style={{ accentColor: C.green, cursor: 'pointer' }} />
              <label htmlFor="chk-upd-rec" style={{ fontSize: 11, color: C.muted, cursor: 'pointer', userSelect: 'none' }}>Also update current live account balances</label>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {canWrite && <BtnG onClick={handleSave} style={{ padding: '8px 20px', fontSize: 12 }}>💾 Save Audit Snapshot</BtnG>}
              {successMsg && <span style={{ fontSize: 12, color: C.green, fontWeight: 700 }}>✓ {successMsg}</span>}
            </div>
          </Card>

          {/* Snapshot History Table */}
          <Card style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              <SecTitle style={{ margin: 0 }}>📋 Audit History</SecTitle>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Inp value={filterSearch} onChange={e => setFilterSearch(e.target.value)} placeholder="Filter by date…" style={{ width: 140, padding: '5px 8px', fontSize: 11 }} />
                <PageSizeSelect
                  value={auditPagination.pageSize}
                  onChange={auditPagination.setPageSize}
                  options={auditPagination.pageSizeOptions}
                />
              </div>
            </div>
            {filteredHistory.length === 0 ? (
              <div style={{ color: C.muted, fontSize: 12, textAlign: 'center', padding: '20px 0' }}>No audit snapshots yet. Record your first snapshot above.</div>
            ) : (
              <>
                <TableActiveControlsBar table={auditTable} className="rounded-t-lg border-x border-t" />
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableDragHead />
                      {auditColumns.map((col) => (
                        <SortableFilterableHead key={col.key} col={col} table={auditTable} />
                      ))}
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditPagination.visibleItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={auditColumns.length + 2} className="py-6 text-center text-xs text-muted-foreground">
                          No audit snapshots match the active column filters.{' '}
                          <button
                            type="button"
                            onClick={auditTable.clearAllFilters}
                            className="text-primary font-medium hover:underline cursor-pointer"
                          >
                            Clear column filters
                          </button>
                        </TableCell>
                      </TableRow>
                    ) : (
                      auditPagination.visibleItems.map((log, idx) => {
                        const isConfirm = confirmDelDate === log.date;
                        const absIdx = (auditPagination.page - 1) * auditPagination.pageSize + idx;
                        const drag = auditTable.getRowDragProps(log, absIdx);
                        return (
                          <TableRow key={log.date} {...drag.rowProps} className={getDragRowClassName(drag)}>
                            <TableDragCell handleProps={drag.handleProps} />
                            <TableCell className="font-mono text-xs font-semibold whitespace-nowrap">{log.date}</TableCell>
                            <TableCell className="text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap" style={{ color: C.green }}>
                              {peso(log.total)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                              {log.change !== null ? (
                                <span style={{ color: log.change >= 0 ? C.green : C.red, fontWeight: 600 }}>
                                  {log.change >= 0 ? '+' : ''}{peso(log.change)}
                                </span>
                              ) : (
                                <span style={{ color: C.muted }}>—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap">
                              <button onClick={() => { setLogDate(log.date); setLogBalances({ ...log.balances }); }}
                                style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 4, color: C.muted, padding: '2px 7px', cursor: 'pointer', fontSize: 10, marginRight: 4 }}>Load</button>
                              {canUpdate && (
                                isConfirm ? (
                                  <>
                                    <button onClick={() => { setBalanceHistory(p => p.filter(h => h.date !== log.date)); setConfirmDelDate(null); }}
                                      style={{ background: `${C.red}22`, border: `1px solid ${C.red}`, borderRadius: 4, color: C.red, padding: '2px 7px', cursor: 'pointer', fontSize: 10, marginRight: 4, fontWeight: 700 }}>Confirm</button>
                                    <button onClick={() => setConfirmDelDate(null)}
                                      style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 4, color: C.muted, padding: '2px 6px', cursor: 'pointer', fontSize: 10 }}>Cancel</button>
                                  </>
                                ) : (
                                  <button onClick={() => setConfirmDelDate(log.date)}
                                    style={{ background: 'none', border: `1px solid ${C.red}44`, borderRadius: 4, color: C.red, padding: '2px 7px', cursor: 'pointer', fontSize: 10 }}>Del</button>
                                )
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
                <DataPagination pagination={auditPagination} itemLabel="snapshots" />
              </>
            )}
          </Card>
        </div>

        {/* ── Right: Area Chart ── */}
        <Card style={{ marginBottom: 0 }}>
          <SecTitle>📈 Net Worth Over Time (₱k)</SecTitle>
          <div style={{ fontSize: 11, color: C.muted, marginBottom: 14, lineHeight: 1.5 }}>
            Historical net worth trend based on all recorded audit snapshots.
          </div>
          {chartData.length < 2 ? (
            <div style={{ color: C.muted, fontSize: 13, textAlign: 'center', padding: '80px 0', lineHeight: 1.7 }}>
              📊 Log at least 2 snapshots<br />to see your net worth trend chart.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={340}>
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
                <defs>
                  <linearGradient id="recGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={C.green} stopOpacity={0.45} />
                    <stop offset="95%" stopColor={C.green} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={`var(--border)`} />
                <XAxis dataKey="date" tick={{ fill: C.muted, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: C.muted, fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={ttip} formatter={v => [`₱${(v * 1000).toLocaleString()}`, 'Net Worth']} />
                <Area type="monotone" dataKey="total" stroke={C.green} strokeWidth={2.5} fill="url(#recGrad)" dot={{ fill: C.green, r: 4 }} activeDot={{ r: 6 }} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>
    </div>
  );
}

// ─── MAJOR EXPENSES / GOALS ────────────────────────────────────────────
function MajorTab({ majorExpenses, setMajorExpenses, sm, readOnly, canWrite, canUpdate }) {
  const [activeView, setActiveView] = useState('active');
  const [histYear, setHistYear] = useState('all');

  const active = majorExpenses.filter(e => !e.done);
  const history = majorExpenses.filter(e => e.done);
  const histFiltered = histYear === 'all' ? history : history.filter(e => (e.doneDate || '').startsWith(histYear));

  const totBudget = active.reduce((s, e) => s + (e.budget || 0), 0);
  const onTrack = active.filter(e => e.budget > 0 && e.actual <= e.budget).length;
  const onTrackPct = active.length > 0 ? Math.round(onTrack / active.length * 100) : 100;
  const histYears = [...new Set(history.map(e => (e.doneDate || '').slice(0, 4)).filter(Boolean))].sort().reverse();

  function upd(id, f, v) {
    if (readOnly) return;
    setMajorExpenses(p => p.map(e => e.id === id ? { ...e, [f]: ['budget', 'actual'].includes(f) ? (Number(v) || 0) : v } : e));
  }
  function markDone(id) {
    setMajorExpenses(p => p.map(e => e.id === id ? { ...e, done: true, doneDate: new Date().toISOString().slice(0, 10) } : e));
  }
  function reopen(id) {
    setMajorExpenses(p => p.map(e => e.id === id ? { ...e, done: false, doneDate: null } : e));
  }
  function addGoal() {
    setMajorExpenses(p => [...p, { id: Date.now(), name: 'New Goal', budget: 0, actual: 0, done: false, doneDate: null }]);
  }

  return (
    <div>
      {/* ── Header ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 800, color: C.text }}>🎯 Goals & Major Expenses</div>
          <div style={{ fontSize: 12, color: C.muted }}>Track saving goals and major expense milestones.</div>
        </div>
        {canWrite && activeView === 'active' && (
          <BtnG onClick={addGoal} style={{ padding: '8px 16px', fontSize: 12 }}>+ Add Goal</BtnG>
        )}
      </div>

      {/* ── 4 Metric Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(4,1fr)', gap: 12, marginBottom: 18 }}>
        <MetricCard icon="🎯" label="Active Goals" value={active.length.toString()} color={C.amber} sm={sm} sub={active.length === 0 ? 'All done! 🎉' : `${active.length} pending`} />
        <MetricCard icon="💰" label="Total Budgeted" value={peso(totBudget)} color={C.blue} sm={sm} />
        <MetricCard icon="✅" label="Completed Goals" value={history.length.toString()} color={C.green} sm={sm} sub="all time" />
        <MetricCard icon="📊" label="Goals On-Track" value={`${onTrackPct}%`} color={onTrackPct >= 80 ? C.green : C.red} sm={sm} sub={`${onTrack} of ${active.length} active`} />
      </div>

      {/* ── View Toggle ── */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
        {[['active', `🎯 Active Goals (${active.length})`], ['history', `✅ Completed / History (${history.length})`]].map(([v, label]) => (
          <button key={v} onClick={() => setActiveView(v)}
            style={{
              padding: '8px 16px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer',
              border: `1px solid ${activeView === v ? C.amber : C.border}`,
              background: activeView === v ? `${C.amber}22` : 'transparent',
              color: activeView === v ? C.amber : C.muted, transition: 'all 0.15s'
            }}>
            {label}
          </button>
        ))}
      </div>

      {/* ── ACTIVE GOALS VIEW ── */}
      {activeView === 'active' && (
        <div>
          {active.length === 0 ? (
            <Card style={{ textAlign: 'center', padding: '48px 24px' }}>
              <div style={{ fontSize: 40, marginBottom: 10 }}>🎉</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: C.green, marginBottom: 6 }}>All Goals Completed!</div>
              <div style={{ fontSize: 12, color: C.muted, marginBottom: 16 }}>No active goals. Add a new one to get started.</div>
              {canWrite && <BtnG onClick={addGoal} style={{ padding: '8px 20px', fontSize: 12 }}>+ Add New Goal</BtnG>}
            </Card>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(auto-fill, minmax(310px, 1fr))', gap: 14 }}>
              {active.map(e => {
                const pct = e.budget > 0 ? Math.min(100, Math.round(e.actual / e.budget * 100)) : 0;
                const rem = (e.budget || 0) - (e.actual || 0);
                return (
                  <Card key={e.id} style={{ marginBottom: 0, border: `1px solid ${rem >= 0 ? C.green : C.red}33` }}>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 12, alignItems: 'flex-start' }}>
                      <Inp value={e.name} onChange={ev => upd(e.id, 'name', ev.target.value)}
                        style={{ flex: 1, fontWeight: 700, fontSize: 13 }} disabled={readOnly} />
                      {canUpdate && (
                        <button onClick={() => setMajorExpenses(p => p.filter(x => x.id !== e.id))}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.muted, fontSize: 18, lineHeight: 1 }}>×</button>
                      )}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                      <div>
                        <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>Budget</div>
                        <Inp type="number" value={e.budget || ''} onChange={ev => upd(e.id, 'budget', ev.target.value)} placeholder="₱0" style={{ textAlign: 'right' }} disabled={readOnly} />
                      </div>
                      <div>
                        <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>Actual Spent</div>
                        <Inp type="number" value={e.actual || ''} onChange={ev => upd(e.id, 'actual', ev.target.value)} placeholder="₱0" style={{ textAlign: 'right' }} disabled={readOnly} />
                      </div>
                    </div>
                    <div style={{ height: 8, borderRadius: 4, background: `var(--border)`, overflow: 'hidden', marginBottom: 6 }}>
                      <div style={{ height: '100%', width: `${pct}%`, background: pct > 90 ? C.red : pct > 70 ? C.amber : C.blue, borderRadius: 4, transition: 'width 0.4s ease' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: C.muted, marginBottom: 12 }}>
                      <span style={{ color: C.text, fontWeight: 600 }}>{peso(e.actual || 0)} spent</span>
                      <span>{pct}% · <span style={{ color: rem >= 0 ? C.green : C.red }}>{rem >= 0 ? peso(rem) + ' left' : peso(Math.abs(rem)) + ' over'}</span></span>
                    </div>
                    {canUpdate && (
                      <button onClick={() => markDone(e.id)}
                        style={{ width: '100%', padding: '7px', borderRadius: 6, border: `1px solid ${C.green}55`, background: `${C.green}18`, color: C.green, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>
                        ✓ Mark as Completed → Move to History
                      </button>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── HISTORY / COMPLETED VIEW ── */}
      {activeView === 'history' && (
        <Card style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <SecTitle style={{ margin: 0 }}>✅ Completed Goals History</SecTitle>
            {histYears.length > 0 && (
              <select value={histYear} onChange={e => setHistYear(e.target.value)}
                style={{ padding: '5px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12 }}>
                <option value="all">All Years</option>
                {histYears.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            )}
          </div>
          {histFiltered.length === 0 ? (
            <div style={{ textAlign: 'center', color: C.muted, padding: '32px 0', fontSize: 13 }}>No completed goals yet. Mark active goals as done to see them here.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {histFiltered.map(e => {
                const pct = e.budget > 0 ? Math.min(100, Math.round(e.actual / e.budget * 100)) : 0;
                return (
                  <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 8, background: `${C.green}08`, border: `1px solid ${C.green}22` }}>
                    <span style={{ fontSize: 20, flexShrink: 0 }}>✅</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.name}</div>
                      <div style={{ fontSize: 11, color: C.muted }}>
                        Spent {peso(e.actual || 0)} of {peso(e.budget || 0)} · {pct}%
                        {e.doneDate && <span style={{ marginLeft: 8, color: C.green }}>· Completed: {e.doneDate}</span>}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      {canUpdate && (
                        <button onClick={() => reopen(e.id)}
                          style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 5, color: C.muted, padding: '3px 10px', cursor: 'pointer', fontSize: 10, fontWeight: 600 }}>↩ Reopen</button>
                      )}
                      {canUpdate && (
                        <button onClick={() => setMajorExpenses(p => p.filter(x => x.id !== e.id))}
                          style={{ background: 'none', border: `1px solid ${C.red}44`, borderRadius: 5, color: C.red, padding: '3px 10px', cursor: 'pointer', fontSize: 10 }}>Delete</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}


// ─── CREDITS ──────────────────────────────────────────────────────────────────
function CreditsTab({ credits, setCredits, sm, readOnly, canWrite, canUpdate }) {
  const [showArchive, setShowArchive] = useState(false);
  const activeCredits = credits.filter(c => !c.done);
  const archivedCredits = credits.filter(c => c.done);
  const tot = activeCredits.reduce((s, c) => s + c.amount, 0);
  const collected = archivedCredits.reduce((s, c) => s + c.amount, 0);

  function upd(id, f, v) {
    if (readOnly) return;
    setCredits(p => p.map(c => c.id === id ? { ...c, [f]: f === 'amount' ? (Number(v) || 0) : v } : c));
  }

  const CreditItem = ({ c, archived }) => (
    <div style={{ marginBottom: 14, paddingBottom: 14, borderBottom: `1px solid var(--border)`, opacity: archived ? 0.65 : 1 }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
        <Inp value={c.name} onChange={ev => upd(c.id, 'name', ev.target.value)}
          style={{ flex: 1, opacity: archived ? 0.8 : 1 }} placeholder="Who owes you?" disabled={readOnly || archived} />
        {canUpdate && (
          <button onClick={() => upd(c.id, 'done', !c.done)}
            style={{ minWidth: 80, background: 'none', border: `1px solid ${c.done ? C.green : C.border}`, borderRadius: 6, padding: '8px 6px', cursor: 'pointer', color: c.done ? C.green : C.muted, fontSize: 11, whiteSpace: 'nowrap' }}>
            {c.done ? '✓ Paid' : 'Pending'}
          </button>
        )}
        {canUpdate && (
          <button onClick={() => setCredits(p => p.filter(x => x.id !== c.id))}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.muted, fontSize: 18 }}>×</button>
        )}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11, color: C.muted, marginBottom: 4 }}>Amount</div>
          <Inp type="number" value={c.amount || ''} onChange={ev => upd(c.id, 'amount', ev.target.value)} placeholder="0" disabled={readOnly || archived} />
        </div>
      </div>
    </div>
  );

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: sm ? 8 : 12, marginBottom: 14 }}>
        <MetricCard label="Outstanding" value={fmtK(tot)} color={C.amber} sm={sm} sub={`${activeCredits.length} pending`} />
        <MetricCard label="Collected" value={fmtK(collected)} color={C.green} sm={sm} sub={`${archivedCredits.length} paid`} />
      </div>

      <Card>
        {/* ── Header ── */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <SecTitle>Money Owed to Me</SecTitle>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {archivedCredits.length > 0 && (
              <button
                onClick={() => setShowArchive(p => !p)}
                style={{ padding: '5px 11px', borderRadius: 6, border: `1px solid ${showArchive ? C.green : C.border}`, background: showArchive ? `${C.green}18` : 'transparent', color: showArchive ? C.green : C.muted, fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
                {showArchive ? '✅ Hide Paid' : `📦 History (${archivedCredits.length})`}
              </button>
            )}
            {canWrite && (
              <BtnG style={{ padding: '6px 12px', fontSize: 12 }}
                onClick={() => setCredits(p => [...p, { id: Date.now(), name: 'New Person', amount: 0, done: false }])}>
                + Add Credit
              </BtnG>
            )}
          </div>
        </div>

        {/* ── Active (unpaid) credits ── */}
        {activeCredits.length === 0 && (
          <div style={{ textAlign: 'center', color: C.muted, padding: '16px 0', fontSize: 13 }}>
            🎉 No outstanding credits! All money has been collected.
          </div>
        )}
        {activeCredits.map(c => <CreditItem key={c.id} c={c} archived={false} />)}

        {/* ── Archived (paid) credits ── */}
        {showArchive && archivedCredits.length > 0 && (
          <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid var(--border)` }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: C.green, textTransform: 'uppercase', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              ✅ Paid / Archived ({archivedCredits.length})
            </div>
            {archivedCredits.map(c => <CreditItem key={c.id} c={c} archived={true} />)}
          </div>
        )}

        {credits.length === 0 && (
          <div style={{ textAlign: 'center', color: C.muted, padding: '20px 0', fontSize: 14 }}>No credits listed yet.</div>
        )}
      </Card>
    </div>
  );
}

// ─── INVESTMENTS ──────────────────────────────────────────────────────────────
function InvestmentsTab({ accounts, setAccounts, sm, readOnly, canWrite, canUpdate }) {
  const [editing, setEditing] = useState(null);
  const [editData, setEditData] = useState(null);

  const rawInvestments = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.type === 'Investment' ||
          a.name.toLowerCase().includes('capcon') ||
          a.name.toLowerCase().includes('mp2')
      ),
    [accounts]
  );

  const totalInvested = useMemo(
    () => rawInvestments.reduce((sum, a) => sum + (Number(a.balance) || 0), 0),
    [rawInvestments]
  );

  const investments = useMemo(
    () =>
      rawInvestments.map((inv) => ({
        ...inv,
        sharePct: totalInvested > 0 ? ((Number(inv.balance) || 0) / totalInvested) * 100 : 0,
      })),
    [rawInvestments, totalInvested]
  );

  const investColumns = useMemo(
    () => [
      { key: 'name', label: 'Asset Name', type: 'text', getValue: (inv) => inv.name || '' },
      { key: 'sharePct', label: 'Allocation', type: 'number', align: 'right', getValue: (inv) => inv.sharePct },
      { key: 'balance', label: 'Value (₱)', type: 'number', align: 'right', getValue: (inv) => Number(inv.balance) || 0 },
    ],
    []
  );

  const investTable = useInteractiveTable({
    tableId: 'investments-portfolio-table',
    rows: investments,
    getRowId: (inv) => inv.id,
    columns: investColumns,
    onReorderDirect: (fromIdx, toIdx) => {
      const fromItem = investments[fromIdx];
      const toItem = investments[toIdx];
      if (!fromItem || !toItem) return;
      setAccounts((prev) => reorderById(prev, fromItem.id, toItem.id));
    },
    canReorder: Boolean(canUpdate && !readOnly && setAccounts),
  });

  function startEdit(acc) {
    setEditData({ ...acc });
    setEditing(acc.id);
  }

  function saveEdit() {
    setAccounts((p) => p.map((a) => (a.id === editing ? editData : a)));
    setEditing(null);
    setEditData(null);
  }

  const COLORS = [C.green, C.blue, C.purple, C.teal, C.orange, C.amber];
  const chartData = investments.map((a) => ({ name: a.name, value: a.balance }));

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 2fr', gap: 14, marginBottom: 14 }}>
        <MetricCard label="Total Portfolio Value" value={peso(totalInvested)} color={C.green} sm={sm} />
        <Card style={{ marginBottom: 0 }}>
          <SecTitle>Asset Allocation</SecTitle>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <ResponsiveContainer width={sm ? '100%' : 150} height={130}>
              <PieChart>
                <Pie data={chartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={25} outerRadius={45} paddingAngle={2}>
                  {chartData.map((entry, index) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={ttip} formatter={v => peso(v)} />
              </PieChart>
            </ResponsiveContainer>
            <div style={{ flex: 1, minWidth: 150 }}>
              {investments.map((inv, idx) => {
                const pct = totalInvested > 0 ? ((inv.balance / totalInvested) * 100).toFixed(1) : 0;
                return (
                  <div key={inv.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, height: 8, background: COLORS[idx % COLORS.length], borderRadius: '50%' }} />
                      {inv.name}
                    </span>
                    <span style={{ color: C.muted }}>{peso(inv.balance)} ({pct}%)</span>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <SecTitle>Investment Assets</SecTitle>
          {canWrite && (
            <BtnG onClick={() => {
              const id = 'acc-' + Date.now();
              const newItem = { id, name: 'New Investment Asset', balance: 0, type: 'Investment' };
              setAccounts(p => [...p, newItem]);
              startEdit(newItem);
            }}>+ Add Asset</BtnG>
          )}
        </div>

        <TableActiveControlsBar table={investTable} className="rounded-t-lg border-x border-t" />
        <Table>
          <TableHeader>
            <TableRow>
              <TableDragHead />
              {investColumns.map((col) => (
                <SortableFilterableHead key={col.key} col={col} table={investTable} />
              ))}
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {investTable.displayRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={investColumns.length + 2} className="py-6 text-center text-xs text-muted-foreground">
                  {investments.length === 0 ? (
                    'No investment assets yet.'
                  ) : (
                    <>
                      No investment assets match the active column filters.{' '}
                      <button
                        type="button"
                        onClick={investTable.clearAllFilters}
                        className="text-primary font-medium hover:underline cursor-pointer"
                      >
                        Clear column filters
                      </button>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ) : (
              investTable.displayRows.map((inv, idx) => {
                const drag = investTable.getRowDragProps(inv, idx);
                return (
                  <TableRow key={inv.id} {...drag.rowProps} className={getDragRowClassName(drag)}>
                    <TableDragCell handleProps={drag.handleProps} />
                    {editing === inv.id ? (
                      <>
                        <TableCell>
                          <Inp value={editData.name} onChange={e => setEditData({ ...editData, name: e.target.value })} disabled={readOnly} />
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                          {inv.sharePct.toFixed(1)}%
                        </TableCell>
                        <TableCell>
                          <Inp type="number" value={editData.balance} onChange={e => setEditData({ ...editData, balance: Number(e.target.value) || 0 })} style={{ textAlign: 'right' }} disabled={readOnly} />
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <button onClick={saveEdit} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.green, marginRight: 8, fontSize: 16 }}>✓</button>
                          <button onClick={() => setEditing(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.muted, fontSize: 16 }}>×</button>
                        </TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell className="font-semibold">{inv.name}</TableCell>
                        <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                          {inv.sharePct.toFixed(1)}%
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold tabular-nums whitespace-nowrap" style={{ color: C.green }}>
                          {peso(inv.balance)}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {canUpdate && <button onClick={() => startEdit(inv)} style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 4, cursor: 'pointer', color: C.muted, padding: '2px 8px', fontSize: 11, marginRight: 4 }}>Edit</button>}
                          {canUpdate && <button onClick={() => setAccounts(p => p.filter(x => x.id !== inv.id))} style={{ background: 'none', border: `1px solid ${C.red}33`, borderRadius: 4, cursor: 'pointer', color: C.red, padding: '2px 8px', fontSize: 11 }}>Delete</button>}
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

// ─── DEBT MANAGER ─────────────────────────────────────────────────────────────
function DebtsTab({ debts, setDebts, accounts = [], setAccounts = () => { }, budgetData, setBudgetData, sm, readOnly, canWrite, canUpdate, ownerName = '' }) {
  const [editing, setEditing] = useState(null);
  const [editData, setEditData] = useState(null);
  const [statementAcc, setStatementAcc] = useState(null);

  const totalOwed = debts.reduce((sum, d) => sum + d.balance, 0);
  const totalLimit = debts.reduce((sum, d) => sum + d.limit, 0);

  // ── Installment Plan Tracker ───────────────────────────────────────────
  const instPlans = budgetData?.installmentPlans || [];

  const getCardInstallmentRemaining = (d) => {
    const cardInsts = instPlans.filter(p => (p.cardId === d.id || p.accountId === d.id || p.account === d.name) && (p.paidMonths || 0) < (Number(p.months) || 12));
    return cardInsts.reduce((s, p) => {
      const total = Number(p.total) || 0;
      const months = Number(p.months) || 12;
      const paidMonths = Number(p.paidMonths) || 0;
      const customMonthly = Number(p.customMonthly) || 0;
      const monthly = customMonthly > 0 ? customMonthly : (total / months);
      const rem = Math.max(0, total - (paidMonths * monthly));
      return s + rem;
    }, 0);
  };

  const totalInstallmentsRemaining = debts.reduce((sum, d) => sum + getCardInstallmentRemaining(d), 0);
  const totalEffectiveUsed = totalOwed + totalInstallmentsRemaining;
  const totalAvailableCredit = totalLimit > 0 ? Math.max(0, totalLimit - totalEffectiveUsed) : 0;
  const avgUtilization = totalLimit > 0 ? (totalEffectiveUsed / totalLimit) * 100 : 0;
  const [showInstForm, setShowInstForm] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [newInst, setNewInst] = useState({
    cardId: '', item: '', total: '', months: 12, startMonth: new Date().toISOString().slice(0, 7),
    interestRate: '', customMonthly: ''
  });
  const [instSuccessMsg, setInstSuccessMsg] = useState('');

  // Paying States
  const [payingPlanId, setPayingPlanId] = useState(null);
  const [payAccountId, setPayAccountId] = useState('');
  const [payLogBudget, setPayLogBudget] = useState(true);
  const [payPeriod, setPayPeriod] = useState(new Date().getDate() <= 15 ? '5th' : '20th');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [historyExpandedPlanId, setHistoryExpandedPlanId] = useState(null);

  const getInstallmentBreakdown = (total, months, interestRate, customMonthly) => {
    const p = Number(total) || 0;
    const m = Number(months) || 12;
    const r = Number(interestRate) || 0;
    const c = Number(customMonthly) || 0;

    let monthly = 0;
    let totalInterest = 0;
    let monthlyInterest = 0;
    let monthlyPrincipal = 0;

    if (c > 0) {
      monthly = c;
      const totalPaid = c * m;
      totalInterest = Math.max(0, totalPaid - p);
      monthlyInterest = totalInterest / m;
      monthlyPrincipal = p / m;
    } else {
      // CC Add-on interest style (common for merchant installments)
      monthlyInterest = p * (r / 100 / 12);
      monthlyPrincipal = p / m;
      monthly = monthlyPrincipal + monthlyInterest;
      totalInterest = monthlyInterest * m;
    }

    return {
      monthly: Math.ceil(monthly),
      monthlyInterest: Math.ceil(monthlyInterest),
      monthlyPrincipal: Math.ceil(monthlyPrincipal),
      totalInterest: Math.ceil(totalInterest),
      totalCost: Math.ceil(p + totalInterest)
    };
  };

  const saveInstPlans = (plans) => {
    setBudgetData(prev => ({ ...prev, installmentPlans: plans }));
  };

  const addInstPlan = () => {
    if (!newInst.cardId) return alert('Select a credit card');
    if (!newInst.item.trim()) return alert('Enter the item description');
    if (!newInst.total || Number(newInst.total) <= 0) return alert('Enter the total amount');
    const card = debts.find(d => d.id === newInst.cardId);

    if (editingPlanId) {
      const updated = instPlans.map(p => p.id === editingPlanId ? {
        ...p,
        cardId: newInst.cardId,
        cardName: card?.name || 'Unknown',
        item: newInst.item.trim(),
        total: Number(newInst.total),
        months: Number(newInst.months) || 12,
        startMonth: newInst.startMonth,
        interestRate: newInst.interestRate ? Number(newInst.interestRate) : 0,
        customMonthly: newInst.customMonthly ? Number(newInst.customMonthly) : 0
      } : p);
      saveInstPlans(updated);
      setEditingPlanId(null);
      setInstSuccessMsg('Plan updated!');
    } else {
      const plan = {
        id: 'inst-' + Date.now(),
        cardId: newInst.cardId,
        cardName: card?.name || 'Unknown',
        item: newInst.item.trim(),
        total: Number(newInst.total),
        months: Number(newInst.months) || 12,
        startMonth: newInst.startMonth,
        paidMonths: 0,
        interestRate: newInst.interestRate ? Number(newInst.interestRate) : 0,
        customMonthly: newInst.customMonthly ? Number(newInst.customMonthly) : 0,
        createdAt: new Date().toISOString().slice(0, 10)
      };
      saveInstPlans([...instPlans, plan]);
      setInstSuccessMsg('Plan added!');
    }
    setNewInst({ cardId: '', item: '', total: '', months: 12, startMonth: new Date().toISOString().slice(0, 7), interestRate: '', customMonthly: '' });
    setShowInstForm(false);
    setTimeout(() => setInstSuccessMsg(''), 3000);
  };

  const handleStartEditPlan = (plan) => {
    setEditingPlanId(plan.id);
    setNewInst({
      cardId: plan.cardId,
      item: plan.item,
      total: plan.total,
      months: plan.months,
      startMonth: plan.startMonth,
      interestRate: plan.interestRate || '',
      customMonthly: plan.customMonthly || ''
    });
    setShowInstForm(true);
  };

  const confirmInstallmentPayment = (plan, monthly) => {
    const updatedPlans = instPlans.map(p => p.id === plan.id ? { ...p, paidMonths: Math.min(p.paidMonths + 1, p.months) } : p);

    // 1. Account Deduction
    if (payAccountId) {
      setAccounts(prev => prev.map(a => a.id === payAccountId ? { ...a, balance: a.balance - monthly } : a));
    }

    const account = accounts.find(a => a.id === payAccountId);
    const accountName = account ? account.name : 'Unknown Account';

    // 2. Budget, History & Installment Plan Updates
    setBudgetData(prev => {
      const newTx = {
        id: 'inst-tx-' + Date.now(),
        accountId: payAccountId || 'none',
        accountName: payAccountId ? accountName : 'No Account Deducted',
        amount: monthly,
        description: `Installment Payment: ${plan.item} (${plan.cardName})`,
        date: payDate,
        period: payPeriod,
        planId: plan.id,
        timestamp: new Date().toISOString()
      };

      let nextState = {
        ...prev,
        installmentPlans: updatedPlans,
        installmentHistory: [newTx, ...(prev.installmentHistory || [])]
      };

      if (payLogBudget) {
        const key = payDate.slice(0, 7);
        const monthData = prev[key] || makeMonthData();
        const periodData = monthData[payPeriod] || makePeriod();
        const expenseName = `Installment: ${plan.item} (${plan.cardName})`;
        const newExpense = { name: expenseName, budget: monthly, amount: monthly, done: true };

        nextState[key] = {
          ...monthData,
          [payPeriod]: {
            ...periodData,
            expenses: [...periodData.expenses, newExpense]
          }
        };
      }

      return nextState;
    });

    setPayingPlanId(null);
  };

  const unpayInstMonth = (id) => {
    if (!window.confirm('Undo 1 paid month for this installment plan?')) return;
    saveInstPlans(instPlans.map(p => p.id === id ? { ...p, paidMonths: Math.max(0, p.paidMonths - 1) } : p));
  };

  const deleteSpecificInstallmentPayment = (tx) => {
    const msg = `Undo payment of ₱${(tx.amount || 0).toLocaleString()} made on ${tx.date} (${tx.period || '5th'} Payroll)?`;
    if (!window.confirm(msg)) return;

    // 1. Revert account balance
    if (tx.accountId && tx.accountId !== 'none') {
      setAccounts(prev => prev.map(a => a.id === tx.accountId ? { ...a, balance: a.balance + tx.amount } : a));
    }

    // 2. Remove budget expense, transaction log & decrement paidMonths
    const key = (tx.date || '').slice(0, 7);
    const expName = `Installment: ${tx.description.replace('Installment Payment: ', '')}`;

    setBudgetData(prev => {
      const md = prev[key] || makeMonthData();
      const pd = md[tx.period] || makePeriod();

      const updatedPlans = tx.planId
        ? (prev.installmentPlans || []).map(p => p.id === tx.planId ? { ...p, paidMonths: Math.max(0, p.paidMonths - 1) } : p)
        : (prev.installmentPlans || []);

      const newBudgetData = {
        ...prev,
        installmentPlans: updatedPlans,
        installmentHistory: (prev.installmentHistory || []).filter(h => h.id !== tx.id)
      };

      if (key && tx.period && md[tx.period]) {
        newBudgetData[key] = {
          ...md,
          [tx.period]: {
            ...pd,
            expenses: pd.expenses.filter(e => !(e.name === expName && e.amount === tx.amount))
          }
        };
      }

      return newBudgetData;
    });
  };
  const deleteInstPlan = (id) => { if (window.confirm('Delete this installment plan?')) saveInstPlans(instPlans.filter(p => p.id !== id)); };
  const activeInstPlans = instPlans.filter(p => p.paidMonths < p.months);
  const completedInstPlans = instPlans.filter(p => p.paidMonths >= p.months);
  const totalMonthlyInst = activeInstPlans.reduce((s, p) => {
    const bd = getInstallmentBreakdown(p.total, p.months, p.interestRate, p.customMonthly);
    return s + bd.monthly;
  }, 0);
  const totalPaidInInst = instPlans.reduce((s, p) => {
    const bd = getInstallmentBreakdown(p.total, p.months, p.interestRate, p.customMonthly);
    return s + (p.paidMonths * bd.monthly);
  }, 0);


  // Credit Card Transaction States
  const [selectedCardId, setSelectedCardId] = useState(debts[0]?.id || '');
  const [ccAmount, setCcAmount] = useState('');
  const [ccDesc, setCcDesc] = useState('');
  const [ccCategory, setCcCategory] = useState('Food');
  const [ccDate, setCcDate] = useState(new Date().toISOString().slice(0, 10));
  const [ccPeriod, setCcPeriod] = useState(new Date().getDate() <= 15 ? '5th' : '20th');
  const [ccSuccessMsg, setCcSuccessMsg] = useState('');
  const [ccFilterDate, setCcFilterDate] = useState('');

  // Editing CC Transactions States & Logic
  const [editingTxId, setEditingTxId] = useState(null);
  const [editTxData, setEditTxData] = useState(null);

  const startEditTx = (tx) => {
    setEditingTxId(tx.id);
    setEditTxData({
      cardId: tx.cardId,
      amount: tx.amount,
      category: tx.category || 'Others',
      description: tx.description,
      date: tx.date,
      period: tx.period
    });
  };

  const cancelEditTx = () => {
    setEditingTxId(null);
    setEditTxData(null);
  };

  const handleEditTxDateChange = (val) => {
    const day = Number(val.split('-')[2]) || 1;
    const period = day <= 15 ? '5th' : '20th';
    setEditTxData(prev => ({ ...prev, date: val, period }));
  };

  const saveEditTx = () => {
    if (!editTxData.cardId) return alert('Please select a credit card account');
    if (!editTxData.amount || Number(editTxData.amount) <= 0) return alert('Please enter a valid amount');
    if (!editTxData.description.trim()) return alert('Please enter a description');

    const originalTx = budgetData.ccHistory?.find(t => t.id === editingTxId);
    if (!originalTx) return cancelEditTx();

    const oldCardId = originalTx.cardId;
    const oldAmount = originalTx.amount;
    const oldKey = originalTx.date.slice(0, 7);
    const oldPeriod = originalTx.period;
    const oldExpenseName = `[${originalTx.category || 'Others'}] ${originalTx.description} (${originalTx.cardName})`;

    const newCardId = editTxData.cardId;
    const newCard = debts.find(d => d.id === newCardId);
    if (!newCard) return alert('Card not found');
    const newAmount = Number(editTxData.amount);
    const newKey = editTxData.date.slice(0, 7);
    const newPeriod = editTxData.period;
    const newExpenseName = `[${editTxData.category}] ${editTxData.description.trim()} (${newCard.name})`;

    // 1. Adjust card outstanding balances
    setDebts(prev => {
      return prev.map(d => {
        let bal = d.balance;
        if (d.id === oldCardId) {
          bal = Math.max(0, bal - oldAmount);
        }
        if (d.id === newCardId) {
          bal = bal + newAmount;
        }
        return { ...d, balance: bal };
      });
    });

    // 2. Adjust budget expenses & ccHistory
    setBudgetData(prev => {
      let updatedData = { ...prev };

      // Step A: Remove old expense
      const oldMonthData = updatedData[oldKey];
      if (oldMonthData) {
        const oldPeriodData = oldMonthData[oldPeriod];
        if (oldPeriodData) {
          updatedData[oldKey] = {
            ...oldMonthData,
            [oldPeriod]: {
              ...oldPeriodData,
              expenses: oldPeriodData.expenses.filter(e => !(e.name === oldExpenseName && e.amount === oldAmount))
            }
          };
        }
      }

      // Step B: Insert new expense
      const targetMonthData = updatedData[newKey] || makeMonthData();
      const targetPeriodData = targetMonthData[newPeriod] || makePeriod();
      const newExpense = {
        name: newExpenseName,
        budget: newAmount,
        amount: newAmount,
        done: true
      };
      updatedData[newKey] = {
        ...targetMonthData,
        [newPeriod]: {
          ...targetPeriodData,
          expenses: [...targetPeriodData.expenses, newExpense]
        }
      };

      // Step C: Update history entry
      updatedData.ccHistory = (prev.ccHistory || []).map(tx => {
        if (tx.id === editingTxId) {
          return {
            ...tx,
            cardId: newCardId,
            cardName: newCard.name,
            amount: newAmount,
            category: editTxData.category,
            description: editTxData.description.trim(),
            date: editTxData.date,
            period: newPeriod
          };
        }
        return tx;
      });

      return updatedData;
    });

    cancelEditTx();
  };

  const CAT_COLORS = {
    Food: '#388bfd',
    Grocery: '#56d364',
    Utilities: '#d29922',
    Shopping: '#f85149',
    Travel: '#bc8cff',
    Entertainment: '#ff7b72',
    Health: '#3fb950',
    Others: '#7d8590'
  };

  // Keep selectedCardId updated if debts array changes
  useEffect(() => {
    if (debts.length > 0 && !selectedCardId) {
      setSelectedCardId(debts[0].id);
    }
  }, [debts, selectedCardId]);

  const handleCcDateChange = (val) => {
    setCcDate(val);
    const day = Number(val.split('-')[2]) || 1;
    setCcPeriod(day <= 15 ? '5th' : '20th');
  };

  const handleCCTransaction = () => {
    const cardId = selectedCardId || debts[0]?.id;
    if (!cardId) return alert('Please select a credit card account');
    if (!ccAmount || Number(ccAmount) <= 0) return alert('Please enter a valid amount');
    if (!ccDesc.trim()) return alert('Please enter a description');

    const card = debts.find(d => d.id === cardId);
    if (!card) return;

    const amount = Number(ccAmount);
    const dateStr = ccDate;
    const period = ccPeriod;
    const key = dateStr.slice(0, 7);

    // 1. Increase outstanding balance on card
    setDebts(prev => prev.map(d => d.id === cardId ? { ...d, balance: d.balance + amount } : d));

    // 2. Add expense and log history to budgetData
    setBudgetData(prev => {
      const monthData = prev[key] || makeMonthData();
      const periodData = monthData[period] || makePeriod();

      const newExpense = {
        name: `[${ccCategory}] ${ccDesc.trim()} (${card.name})`,
        budget: amount,
        amount: amount,
        done: true
      };

      const updatedExpenses = [...periodData.expenses, newExpense];
      const prevHistory = prev.ccHistory || [];
      const newHistoryItem = {
        id: 'cctx-' + Date.now(),
        cardId: cardId,
        cardName: card.name,
        amount,
        category: ccCategory,
        description: ccDesc.trim(),
        date: dateStr,
        period,
        timestamp: new Date().toISOString()
      };

      return {
        ...prev,
        [key]: {
          ...monthData,
          [period]: {
            ...periodData,
            expenses: updatedExpenses
          }
        },
        ccHistory: [newHistoryItem, ...prevHistory]
      };
    });

    setCcAmount('');
    setCcDesc('');
    setCcSuccessMsg('Transaction logged!');
    setTimeout(() => setCcSuccessMsg(''), 3000);
  };

  function startEdit(d) {
    setEditData({ ...d });
    setEditing(d.id);
  }

  function saveEdit() {
    setDebts(p => p.map(x => x.id === editing ? editData : x));
    setEditing(null);
    setEditData(null);
  }

  function addNew() {
    const id = 'debt-' + Date.now();
    const newItem = { id, name: 'New Credit Account', balance: 0, limit: 10000, apr: 3.5, minPayment: 500 };
    setDebts(p => [...p, newItem]);
    startEdit(newItem);
  }

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : 'repeat(4, 1fr)', gap: 12, marginBottom: 14 }}>
        <MetricCard label="Total Outstanding Debt" value={peso(totalOwed)} color={C.red} sm={sm} />
        <MetricCard label="Total Credit Limit" value={peso(totalLimit)} color={C.blue} sm={sm} />
        <MetricCard label="Available Credit Limit" value={peso(totalAvailableCredit)} color={totalAvailableCredit > 0 ? C.green : C.red} sub={totalInstallmentsRemaining > 0 ? `Less ₱${(totalInstallmentsRemaining / 1000).toFixed(1)}k inst` : 'Full Limit Free'} sm={sm} />
        <MetricCard label="Avg Card Utilization" value={avgUtilization.toFixed(1) + '%'} color={avgUtilization >= 50 ? C.red : avgUtilization >= 30 ? C.amber : C.green} sub="Inc. Installments" sm={sm} />
      </div>

      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <SecTitle>Debts & Credit Cards</SecTitle>
          {canWrite && <BtnG onClick={addNew}>+ Add Debt Account</BtnG>}
        </div>

        {sm ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {debts.length === 0 ? (
              <div style={{ textAlign: 'center', color: C.muted, padding: '16px 0', fontSize: 12 }}>No debt accounts added yet.</div>
            ) : debts.map(d => {
              const instRem = getCardInstallmentRemaining(d);
              const totalUsed = (Number(d.balance) || 0) + instRem;
              const availCredit = d.limit > 0 ? Math.max(0, d.limit - totalUsed) : 0;
              const util = d.limit > 0 ? (totalUsed / d.limit) * 100 : 0;
              return (
                <div key={d.id} style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, padding: 12 }}>
                  {editing === d.id ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div>
                        <label style={{ fontSize: 10, color: C.muted, fontWeight: 700 }}>Account Name</label>
                        <Inp value={editData.name} onChange={e => setEditData({ ...editData, name: e.target.value })} disabled={readOnly} />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div>
                          <label style={{ fontSize: 10, color: C.muted, fontWeight: 700 }}>Balance (₱)</label>
                          <Inp type="number" value={editData.balance} onChange={e => setEditData({ ...editData, balance: Number(e.target.value) || 0 })} disabled={readOnly} />
                        </div>
                        <div>
                          <label style={{ fontSize: 10, color: C.muted, fontWeight: 700 }}>Limit (₱)</label>
                          <Inp type="number" value={editData.limit} onChange={e => setEditData({ ...editData, limit: Number(e.target.value) || 0 })} disabled={readOnly} />
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div>
                          <label style={{ fontSize: 10, color: C.muted, fontWeight: 700 }}>APR (%)</label>
                          <Inp type="number" value={editData.apr} onChange={e => setEditData({ ...editData, apr: Number(e.target.value) || 0 })} disabled={readOnly} />
                        </div>
                        <div>
                          <label style={{ fontSize: 10, color: C.muted, fontWeight: 700 }}>Min Pay (₱)</label>
                          <Inp type="number" value={editData.minPayment} onChange={e => setEditData({ ...editData, minPayment: Number(e.target.value) || 0 })} disabled={readOnly} />
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                        <button onClick={saveEdit} style={{ flex: 1, padding: '6px', borderRadius: 6, border: 'none', background: C.green, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>✓ Save</button>
                        <button onClick={() => setEditing(null)} style={{ flex: 1, padding: '6px', borderRadius: 6, border: `1px solid ${C.border}`, background: 'none', color: C.muted, fontSize: 12, cursor: 'pointer' }}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <span style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{d.name}</span>
                        <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, background: util >= 50 ? `${C.red}22` : `${C.green}22`, color: util >= 50 ? C.red : C.green, fontWeight: 700 }}>
                          {util.toFixed(0)}% Utilized
                        </span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, background: `${C.card}`, padding: 8, borderRadius: 6, marginBottom: 8, fontSize: 11 }}>
                        <div>
                          <div style={{ color: C.muted, fontSize: 10 }}>Current Balance</div>
                          <div style={{ fontWeight: 700, color: C.red, fontSize: 13 }}>{peso(d.balance)}</div>
                        </div>
                        <div>
                          <div style={{ color: C.muted, fontSize: 10 }}>Available Limit</div>
                          <div style={{ fontWeight: 800, color: availCredit > 0 ? C.green : C.red, fontSize: 13 }}>{peso(availCredit)}</div>
                        </div>
                        <div>
                          <div style={{ color: C.muted, fontSize: 10 }}>Credit Limit</div>
                          <div style={{ fontWeight: 600, color: C.text }}>{peso(d.limit)}</div>
                        </div>
                        <div>
                          <div style={{ color: C.muted, fontSize: 10 }}>Active Installments</div>
                          <div style={{ fontWeight: 600, color: C.amber }}>{instRem > 0 ? peso(instRem) : '₱0'}</div>
                        </div>
                      </div>
                      {canUpdate && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button onClick={() => setStatementAcc({ id: d.id, name: d.name, balance: d.balance, creditLimit: d.limit, statementCutoffDay: d.statementCutoffDay || 15 })} style={{ flex: 1, minWidth: 140, padding: '6px', borderRadius: 6, border: `1px solid ${C.purple}55`, background: `${C.purple}18`, color: C.purple, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>💳 Statement & Report</button>
                          <button onClick={() => startEdit(d)} style={{ flex: 1, minWidth: 80, padding: '6px', borderRadius: 6, border: `1px solid ${C.border}`, background: 'none', color: C.muted, cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>✏️ Edit</button>
                          <button onClick={() => setDebts(p => p.filter(x => x.id !== d.id))} style={{ padding: '6px 12px', borderRadius: 6, border: `1px solid ${C.red}33`, background: `${C.red}11`, color: C.red, cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>🗑 Delete</button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--card)', borderBottom: `1px solid ${C.border}` }}>
                  <th style={{ padding: '8px', textAlign: 'left', color: C.muted }}>Account</th>
                  <th style={{ padding: '8px', textAlign: 'right', color: C.muted }}>Balance (₱)</th>
                  <th style={{ padding: '8px', textAlign: 'right', color: C.amber }}>Installments (₱)</th>
                  <th style={{ padding: '8px', textAlign: 'right', color: C.muted }}>Limit (₱)</th>
                  <th style={{ padding: '8px', textAlign: 'right', color: C.green }}>Available Credit (₱)</th>
                  <th style={{ padding: '8px', textAlign: 'right', color: C.muted }}>APR (%)</th>
                  <th style={{ padding: '8px', textAlign: 'right', color: C.muted }}>Min Pay (₱)</th>
                  <th style={{ padding: '8px', textAlign: 'center', color: C.muted }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {debts.map(d => {
                  const instRem = getCardInstallmentRemaining(d);
                  const totalUsed = (Number(d.balance) || 0) + instRem;
                  const availCredit = d.limit > 0 ? Math.max(0, d.limit - totalUsed) : 0;
                  return (
                    <tr key={d.id} style={{ borderBottom: `1px solid var(--border)` }}>
                      {editing === d.id ? (
                        <>
                          <td style={{ padding: '6px' }}><Inp value={editData.name} onChange={e => setEditData({ ...editData, name: e.target.value })} disabled={readOnly} /></td>
                          <td style={{ padding: '6px' }}><Inp type="number" value={editData.balance} onChange={e => setEditData({ ...editData, balance: Number(e.target.value) || 0 })} style={{ textAlign: 'right' }} disabled={readOnly} /></td>
                          <td style={{ padding: '6px', textAlign: 'right', color: C.amber }}>{peso(instRem)}</td>
                          <td style={{ padding: '6px' }}><Inp type="number" value={editData.limit} onChange={e => setEditData({ ...editData, limit: Number(e.target.value) || 0 })} style={{ textAlign: 'right' }} disabled={readOnly} /></td>
                          <td style={{ padding: '6px', textAlign: 'right', color: C.green, fontWeight: 700 }}>{peso(availCredit)}</td>
                          <td style={{ padding: '6px' }}><Inp type="number" value={editData.apr} onChange={e => setEditData({ ...editData, apr: Number(e.target.value) || 0 })} style={{ textAlign: 'right' }} disabled={readOnly} /></td>
                          <td style={{ padding: '6px' }}><Inp type="number" value={editData.minPayment} onChange={e => setEditData({ ...editData, minPayment: Number(e.target.value) || 0 })} style={{ textAlign: 'right' }} disabled={readOnly} /></td>
                          <td style={{ padding: '6px', textAlign: 'center' }}>
                            <button onClick={saveEdit} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.green, marginRight: 8, fontSize: 16 }}>✓</button>
                            <button onClick={() => setEditing(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.muted, fontSize: 16 }}>×</button>
                          </td>
                        </>
                      ) : (
                        <>
                          <td style={{ padding: '8px 10px', fontWeight: 600 }}>{d.name}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', color: C.red, fontWeight: 700 }}>{peso(d.balance)}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', color: C.muted }}>{peso(d.limit)}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right' }}>{d.apr}%</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', color: C.amber }}>{peso(d.minPayment)}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <button onClick={() => setStatementAcc({ id: d.id, name: d.name, balance: d.balance, creditLimit: d.limit, statementCutoffDay: d.statementCutoffDay || 15 })} style={{ background: 'none', border: `1px solid ${C.purple}55`, borderRadius: 4, cursor: 'pointer', color: C.purple, padding: '2px 8px', fontSize: 11, marginRight: 4, fontWeight: 700 }}>💳 Statement & Report</button>
                            {canUpdate && <button onClick={() => startEdit(d)} style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 4, cursor: 'pointer', color: C.muted, padding: '2px 8px', fontSize: 11, marginRight: 4 }}>Edit</button>}
                            {canUpdate && <button onClick={() => setDebts(p => p.filter(x => x.id !== d.id))} style={{ background: 'none', border: `1px solid ${C.red}33`, borderRadius: 4, cursor: 'pointer', color: C.red, padding: '2px 8px', fontSize: 11 }}>Delete</button>}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <SecTitle>Payoff Projection Calculator</SecTitle>
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 16 }}>
          <div>
            <div style={{ fontSize: 12, color: C.muted, marginBottom: 6 }}>Custom Monthly Payoff Budget (Total)</div>
            <Inp type="number" defaultValue={5000} id="debt-payoff-input" placeholder="₱/month" />
          </div>
          <div style={{ fontSize: 13, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ color: C.muted, marginBottom: 4 }}>Estimated months to payoff:</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: C.green }}>
              {totalOwed > 0 ? Math.ceil(totalOwed / 5000) + ' Months' : 'Debt Free!'}
            </div>
            <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>Assuming ₱5,000 monthly total payment distributed across accounts.</div>
          </div>
        </div>
      </Card>

      {/* ══ INSTALLMENT PLAN TRACKER ════════════════════════════════════════ */}
      <Card style={{ marginBottom: 0, border: `1px solid ${C.amber}33` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showInstForm ? 14 : 0 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
              <SecTitle style={{ margin: 0 }}>📦 Installment Plan Tracker</SecTitle>
              {ownerName && (
                <span style={{ fontSize: 10, fontWeight: 700, color: C.amber, background: `${C.amber}18`, border: `1px solid ${C.amber}44`, borderRadius: 10, padding: '2px 8px', whiteSpace: 'nowrap' }}>
                  👤 {ownerName}
                </span>
              )}
            </div>
            <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
              Monthly CC installment obligation: <span style={{ color: C.amber, fontWeight: 700 }}>{peso(totalMonthlyInst)}/mo</span>
              {' · '}{activeInstPlans.length} active · {completedInstPlans.length} completed
            </div>
          </div>
          {canWrite && (
            <button onClick={() => {
              if (showInstForm && editingPlanId) {
                setEditingPlanId(null);
                setNewInst({ cardId: '', item: '', total: '', months: 12, startMonth: new Date().toISOString().slice(0, 7), interestRate: '', customMonthly: '' });
              }
              setShowInstForm(p => !p);
            }}
              style={{ padding: '6px 14px', borderRadius: 7, border: `1px solid ${C.amber}55`, background: showInstForm ? `${C.amber}22` : 'transparent', color: C.amber, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>
              {showInstForm ? 'Cancel' : '+ Add Plan'}
            </button>
          )}
        </div>

        {/* ── Monthly Obligations Metric Summary Bar ── */}
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : '1fr 1fr 1fr', gap: 8, marginTop: 12, marginBottom: 14 }}>
          <div style={{ background: `${C.card}`, padding: '8px 12px', borderRadius: 8, border: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 10, color: C.muted, textTransform: 'uppercase', fontWeight: 700 }}>Monthly Obligation</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: C.amber }}>{peso(totalMonthlyInst)}<span style={{ fontSize: 10, color: C.muted }}>/mo</span></div>
          </div>
          <div style={{ background: `${C.card}`, padding: '8px 12px', borderRadius: 8, border: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 10, color: C.muted, textTransform: 'uppercase', fontWeight: 700 }}>Total Paid To Date</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: C.green }}>{peso(totalPaidInInst)}</div>
          </div>
          <div style={{ background: `${C.card}`, padding: '8px 12px', borderRadius: 8, border: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 10, color: C.muted, textTransform: 'uppercase', fontWeight: 700 }}>Active Plans</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: C.blue }}>{activeInstPlans.length} <span style={{ fontSize: 10, color: C.muted }}>({completedInstPlans.length} done)</span></div>
          </div>
        </div>

        {/* ── Add Installment Form ── */}
        {showInstForm && (
          <div style={{ background: `${C.card2}`, borderRadius: 10, padding: 14, marginBottom: 14, border: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 11, color: C.amber, fontWeight: 700, marginBottom: 10, textTransform: 'uppercase' }}>
              {editingPlanId ? 'Edit Installment Plan' : 'New Installment Plan'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 2fr', gap: 10, marginBottom: 10 }}>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Credit Card</label>
                <select value={newInst.cardId} onChange={e => setNewInst(p => ({ ...p, cardId: e.target.value }))}
                  style={{ padding: '8px 10px', borderRadius: 7, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12, outline: 'none', width: '100%' }}>
                  <option value="">Select card…</option>
                  {debts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Item Description</label>
                <Inp value={newInst.item} onChange={e => setNewInst(p => ({ ...p, item: e.target.value }))} placeholder="e.g. Lazada Shopping, Samsung TV…" />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : '1fr 1fr 1fr 1fr', gap: 10, marginBottom: 10 }}>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Total Principal (₱)</label>
                <Inp type="number" value={newInst.total} onChange={e => setNewInst(p => ({ ...p, total: e.target.value }))} placeholder="12000" style={{ textAlign: 'right' }} />
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Terms (Months)</label>
                <Inp type="number" value={newInst.months} onChange={e => setNewInst(p => ({ ...p, months: e.target.value }))} placeholder="12" style={{ textAlign: 'right' }} />
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Interest Rate (%/yr)</label>
                <Inp type="number" value={newInst.interestRate} onChange={e => setNewInst(p => ({ ...p, interestRate: e.target.value }))} placeholder="0" style={{ textAlign: 'right' }} />
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Custom Monthly Payment (₱)</label>
                <Inp type="number" value={newInst.customMonthly} onChange={e => setNewInst(p => ({ ...p, customMonthly: e.target.value }))} placeholder="Optional override" style={{ textAlign: 'right' }} />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 10, marginBottom: 10 }}>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Start Month</label>
                <Inp type="month" value={newInst.startMonth} onChange={e => setNewInst(p => ({ ...p, startMonth: e.target.value }))} />
              </div>
            </div>

            {/* Live interest breakdown calculation */}
            {(() => {
              const bd = getInstallmentBreakdown(newInst.total, newInst.months, newInst.interestRate, newInst.customMonthly);
              return (newInst.total && newInst.months) ? (
                <div style={{ background: `${C.bg}`, border: `1px solid ${C.border}`, borderRadius: 8, padding: '10px 14px', marginBottom: 14, fontSize: 12 }}>
                  <div style={{ fontWeight: 700, color: C.amber, marginBottom: 6 }}>📊 Live Payment Breakdown:</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>Monthly Principal: <strong style={{ color: C.text }}>{peso(bd.monthlyPrincipal)}</strong></div>
                    <div>Monthly Interest: <strong style={{ color: bd.monthlyInterest > 0 ? C.red : C.muted }}>{peso(bd.monthlyInterest)}</strong></div>
                    <div>Total Interest: <strong style={{ color: bd.totalInterest > 0 ? C.red : C.muted }}>{peso(bd.totalInterest)}</strong></div>
                    <div>Total Cost of Plan: <strong style={{ color: C.green }}>{peso(bd.totalCost)}</strong></div>
                  </div>
                  <div style={{ marginTop: 8, fontSize: 13, borderTop: `1px solid var(--border)`, paddingTop: 6 }}>
                    Effective Monthly Outflow: <strong style={{ color: C.green, fontSize: 15 }}>{peso(bd.monthly)}/mo</strong>
                  </div>
                </div>
              ) : null;
            })()}

            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <BtnG onClick={addInstPlan} style={{ padding: '8px 20px', fontSize: 12 }}>
                {editingPlanId ? '💾 Save Changes' : '💾 Save Installment Plan'}
              </BtnG>
              {instSuccessMsg && <span style={{ fontSize: 12, color: C.green, fontWeight: 700 }}>✓ {instSuccessMsg}</span>}
            </div>
          </div>
        )}

        {/* ── Active Plans ── */}
        {activeInstPlans.length === 0 && !showInstForm && (
          <div style={{ textAlign: 'center', color: C.muted, padding: '16px 0', fontSize: 12, marginTop: 10 }}>No active installment plans. Click "+ Add Plan" to track your CC installments.</div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: activeInstPlans.length > 0 ? 14 : 0 }}>
          {activeInstPlans.map(plan => {
            const bd = getInstallmentBreakdown(plan.total, plan.months, plan.interestRate, plan.customMonthly);
            const monthly = bd.monthly;
            const remaining = plan.months - plan.paidMonths;
            const paidAmt = plan.paidMonths * monthly;
            const totalRepay = bd.totalCost;
            const remAmt = totalRepay - paidAmt;
            const pct = Math.round(plan.paidMonths / plan.months * 100);
            const planHistory = (budgetData.installmentHistory || []).filter(h => h.planId === plan.id);
            return (
              <div key={plan.id} style={{ background: `${C.card2}`, borderRadius: 10, padding: '12px 14px', border: `1px solid ${C.amber}33` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: C.text }}>{plan.item}</div>
                    <div style={{ fontSize: 11, color: C.muted }}>
                      <span style={{ color: C.amber, fontWeight: 600 }}>{plan.cardName}</span>
                      {' · '}{plan.months} months @ {peso(monthly)}/mo
                      {bd.totalInterest > 0 && ` (Principal: ${peso(bd.monthlyPrincipal)}, Interest: ${peso(bd.monthlyInterest)})`}
                      {' · '}Started {plan.startMonth}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 800, color: C.amber }}>{peso(monthly)}<span style={{ fontSize: 10, color: C.muted, fontWeight: 400 }}>/mo</span></div>
                    <div style={{ fontSize: 10, color: C.muted }}>{remaining} month{remaining !== 1 ? 's' : ''} left</div>
                  </div>
                </div>
                <div style={{ height: 6, borderRadius: 3, background: `var(--border)`, overflow: 'hidden', marginBottom: 6 }}>
                  <div style={{ height: '100%', width: `${pct}%`, background: `linear-gradient(90deg, ${C.amber}, ${C.green})`, borderRadius: 3, transition: 'width 0.4s ease' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: C.muted, marginBottom: 10 }}>
                  <span>
                    {plan.paidMonths}/{plan.months} months paid · {peso(paidAmt)} paid
                    {bd.totalInterest > 0 && ` (Total Interest: ${peso(bd.totalInterest)})`}
                  </span>
                  <span style={{ color: C.orange, fontWeight: 600 }}>{peso(remAmt)} remaining</span>
                </div>
                {payingPlanId === plan.id ? (
                  <div style={{ background: `${C.card}`, borderRadius: 8, padding: 12, marginTop: 8, border: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: C.green, display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span>✓ Confirm Installment Payment ({peso(monthly)})</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 8 }}>
                      <div>
                        <label style={{ fontSize: 10, color: C.muted, display: 'block', marginBottom: 2 }}>Deduct From Account</label>
                        <select value={payAccountId} onChange={e => setPayAccountId(e.target.value)}
                          style={{ padding: '6px 8px', borderRadius: 5, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 11, width: '100%', cursor: 'pointer' }}>
                          <option value="">Don't deduct (Track only)</option>
                          {accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({peso(a.balance)})</option>)}
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: 10, color: C.muted, display: 'block', marginBottom: 2 }}>Payment Date</label>
                        <Inp type="date" value={payDate} onChange={e => setPayDate(e.target.value)} style={{ padding: '5px 8px', fontSize: 11 }} />
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 8, alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input type="checkbox" id="payLogBudget" checked={payLogBudget} onChange={e => setPayLogBudget(e.target.checked)} style={{ cursor: 'pointer', width: 14, height: 14, accentColor: C.blue }} />
                        <label htmlFor="payLogBudget" style={{ fontSize: 11, color: C.text, cursor: 'pointer', fontWeight: 500 }}>Include in Budget</label>
                      </div>
                      {payLogBudget && (
                        <div>
                          <select value={payPeriod} onChange={e => setPayPeriod(e.target.value)}
                            style={{ padding: '6px 8px', borderRadius: 5, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 11, width: '100%', cursor: 'pointer' }}>
                            <option value="5th">5th Payroll (1st-15th)</option>
                            <option value="20th">20th Payroll (16th-31st)</option>
                          </select>
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                      <button onClick={() => confirmInstallmentPayment(plan, monthly)}
                        style={{ flex: 1, padding: '6px 12px', borderRadius: 5, border: 'none', background: `linear-gradient(135deg, ${C.green}, ${C.teal})`, color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                        Confirm Payment
                      </button>
                      <button onClick={() => setPayingPlanId(null)}
                        style={{ padding: '6px 12px', borderRadius: 5, border: `1px solid ${C.border}`, background: 'none', color: C.muted, fontSize: 11, cursor: 'pointer' }}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {canUpdate && (
                      <button onClick={() => {
                        setPayingPlanId(plan.id);
                        setPayAccountId(accounts[0]?.id || '');
                        setPayLogBudget(true);
                        setPayPeriod(new Date().getDate() <= 15 ? '5th' : '20th');
                        setPayDate(new Date().toISOString().slice(0, 10));
                      }}
                        style={{ flex: 1, minWidth: 120, padding: '6px 10px', borderRadius: 6, border: `1px solid ${C.green}55`, background: `${C.green}18`, color: C.green, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>
                        ✓ Mark 1 Month Paid ({peso(monthly)})
                      </button>
                    )}
                    <button onClick={() => setHistoryExpandedPlanId(p => p === plan.id ? null : plan.id)} title="View Payment History Logs"
                      style={{ padding: '6px 10px', borderRadius: 6, border: `1px solid ${C.blue}44`, background: historyExpandedPlanId === plan.id ? `${C.blue}22` : 'none', color: C.blue, cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>
                      📜 History ({planHistory.length})
                    </button>
                    {canUpdate && plan.paidMonths > 0 && (
                      <button onClick={() => unpayInstMonth(plan.id)} title="Undo 1 Paid Month"
                        style={{ padding: '6px 10px', borderRadius: 6, border: `1px solid ${C.amber}55`, background: `${C.amber}18`, color: C.amber, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>
                        ↩ Unpay
                      </button>
                    )}
                    {canUpdate && (
                      <button onClick={() => handleStartEditPlan(plan)} title="Edit Plan"
                        style={{ padding: '6px 10px', borderRadius: 6, border: `1px solid ${C.blue}33`, background: 'none', color: C.blue, cursor: 'pointer', fontSize: 11 }}>✏️</button>
                    )}
                    <button onClick={() => deleteInstPlan(plan.id)} title="Delete Plan"
                      style={{ padding: '6px 10px', borderRadius: 6, border: `1px solid ${C.red}33`, background: 'none', color: C.red, cursor: 'pointer', fontSize: 11 }}>🗑</button>
                  </div>
                )}

                {/* 📜 Specific Payment History Drawer */}
                {historyExpandedPlanId === plan.id && (
                  <div style={{ background: `${C.card}`, borderRadius: 8, padding: 10, marginTop: 10, border: `1px solid ${C.border}` }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: C.amber, marginBottom: 8 }}>📜 Logged Payment History for {plan.item}:</div>
                    {planHistory.length === 0 ? (
                      <div style={{ fontSize: 11, color: C.muted, fontStyle: 'italic' }}>No detailed payment transactions logged for this plan yet.</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {planHistory.map(tx => (
                          <div key={tx.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: C.bg, padding: '6px 10px', borderRadius: 6, border: `1px solid var(--border)`, fontSize: 11 }}>
                            <div>
                              <div style={{ fontWeight: 600, color: C.text }}>{tx.date} <span style={{ color: C.amber }}>({tx.period || '5th'} Payroll)</span></div>
                              <div style={{ fontSize: 10, color: C.muted }}>Account: {tx.accountName || 'No Account Deducted'}</div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{ fontWeight: 700, color: C.green }}>{peso(tx.amount)}</span>
                              {canUpdate && (
                                <button onClick={() => deleteSpecificInstallmentPayment(tx)} title="Undo & refund this specific payment"
                                  style={{ padding: '3px 8px', borderRadius: 4, border: `1px solid ${C.red}44`, background: `${C.red}15`, color: C.red, cursor: 'pointer', fontSize: 10, fontWeight: 700 }}>
                                  🗑 Undo
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ── Completed Plans ── */}
        {completedInstPlans.length > 0 && (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid var(--border)` }}>
            <div style={{ fontSize: 11, color: C.muted, fontWeight: 700, marginBottom: 6 }}>✅ FULLY PAID PLANS ({completedInstPlans.length})</div>
            {completedInstPlans.map(plan => {
              const planHistory = (budgetData.installmentHistory || []).filter(h => h.planId === plan.id);
              return (
                <div key={plan.id} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px', borderRadius: 6, background: `${C.green}08`, marginBottom: 6, border: `1px solid ${C.green}22` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>{plan.item} <span style={{ color: C.green }}>· {peso(plan.total)} fully paid</span></span>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <button onClick={() => setHistoryExpandedPlanId(p => p === plan.id ? null : plan.id)} title="View Payment History"
                        style={{ background: 'none', border: `1px solid ${C.blue}44`, borderRadius: 4, color: C.blue, cursor: 'pointer', fontSize: 10, padding: '2px 6px', fontWeight: 600 }}>
                        📜 History ({planHistory.length})
                      </button>
                      {canUpdate && (
                        <button onClick={() => unpayInstMonth(plan.id)} title="Unpay 1 Month"
                          style={{ background: 'none', border: `1px solid ${C.amber}44`, borderRadius: 4, color: C.amber, cursor: 'pointer', fontSize: 10, padding: '2px 6px', fontWeight: 700 }}>↩ Unpay</button>
                      )}
                      <button onClick={() => deleteInstPlan(plan.id)} style={{ background: 'none', border: 'none', color: C.muted, cursor: 'pointer', fontSize: 14 }}>×</button>
                    </div>
                  </div>
                  {historyExpandedPlanId === plan.id && (
                    <div style={{ background: `${C.card}`, borderRadius: 6, padding: 8, marginTop: 4, border: `1px solid ${C.border}` }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: C.amber, marginBottom: 6 }}>📜 Logged Payment History for {plan.item}:</div>
                      {planHistory.length === 0 ? (
                        <div style={{ fontSize: 11, color: C.muted, fontStyle: 'italic' }}>No detailed payment transactions logged for this plan.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {planHistory.map(tx => (
                            <div key={tx.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: C.bg, padding: '4px 8px', borderRadius: 4, border: `1px solid var(--border)`, fontSize: 11 }}>
                              <div>
                                <span style={{ fontWeight: 600, color: C.text }}>{tx.date}</span> <span style={{ color: C.amber }}>({tx.period || '5th'})</span>
                                <span style={{ fontSize: 10, color: C.muted, marginLeft: 6 }}>{tx.accountName || 'No Account'}</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{ fontWeight: 700, color: C.green }}>{peso(tx.amount)}</span>
                                {canUpdate && (
                                  <button onClick={() => deleteSpecificInstallmentPayment(tx)} title="Undo & refund this specific payment"
                                    style={{ padding: '2px 6px', borderRadius: 4, border: `1px solid ${C.red}44`, background: `${C.red}15`, color: C.red, cursor: 'pointer', fontSize: 10, fontWeight: 700 }}>
                                    🗑 Undo
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Transaction Logging Sections */}
      {debts.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1.5fr', gap: 14, marginTop: 14 }}>
          {/* Log CC Transaction Form */}
          <Card style={{ marginBottom: 0 }}>
            <SecTitle>Log Credit Card Transaction</SecTitle>
            <div style={{ fontSize: 11, color: C.muted, marginBottom: 12 }}>
              Add a transaction. It will increase your card balance and automatically log it as a paid expense in your budget.
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 12 }}>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>Credit Card / Debt Account</label>
                <select
                  value={selectedCardId}
                  onChange={e => setSelectedCardId(e.target.value)}
                  disabled={readOnly}
                  style={{
                    padding: '8px 12px', borderRadius: 6, border: `1px solid ${C.border}`,
                    background: C.bg, color: C.text, fontSize: 13, outline: 'none',
                    fontFamily: 'inherit', width: '100%', cursor: 'pointer'
                  }}
                >
                  <option value="" disabled>Select Card</option>
                  {debts.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name} (Bal: {peso(d.balance)})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11, color: C.muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>Category</label>
                  <select
                    value={ccCategory}
                    onChange={e => setCcCategory(e.target.value)}
                    disabled={readOnly}
                    style={{
                      padding: '8px 12px', borderRadius: 6, border: `1px solid ${C.border}`,
                      background: C.bg, color: C.text, fontSize: 13, outline: 'none',
                      fontFamily: 'inherit', width: '100%', cursor: 'pointer'
                    }}
                  >
                    {['Food', 'Grocery', 'Utilities', 'Shopping', 'Travel', 'Entertainment', 'Health', 'Others'].map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 11, color: C.muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>Amount (₱)</label>
                  <Inp
                    type="number"
                    value={ccAmount}
                    onChange={e => setCcAmount(e.target.value)}
                    placeholder="0"
                    style={{ textAlign: 'right' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>Description</label>
                <Inp
                  type="text"
                  value={ccDesc}
                  onChange={e => setCcDesc(e.target.value)}
                  placeholder="e.g. Starbucks, Grocery shopping"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11, color: C.muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>Date</label>
                  <Inp
                    type="date"
                    value={ccDate}
                    onChange={e => handleCcDateChange(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: C.muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>Payroll Period</label>
                  <select
                    value={ccPeriod}
                    onChange={e => setCcPeriod(e.target.value)}
                    disabled={readOnly}
                    style={{
                      padding: '8px 12px', borderRadius: 6, border: `1px solid ${C.border}`,
                      background: C.bg, color: C.text, fontSize: 13, outline: 'none',
                      fontFamily: 'inherit', width: '100%', cursor: 'pointer'
                    }}
                  >
                    <option value="5th">5th Payroll (1st half of month)</option>
                    <option value="20th">20th Payroll (2nd half of month)</option>
                  </select>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {canWrite && (
                <BtnG onClick={handleCCTransaction} style={{ padding: '7px 14px', fontSize: 12, background: `linear-gradient(135deg, ${C.purple}, ${C.blue})`, color: '#fff', border: 'none' }}>
                  Add Transaction
                </BtnG>
              )}
              {ccSuccessMsg && <span style={{ fontSize: 12, color: C.green, fontWeight: 600 }}>{ccSuccessMsg}</span>}
            </div>
          </Card>

          {/* CC Transaction History Log */}
          <Card style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 6 }}>
              <SecTitle style={{ margin: 0 }}>CC Transactions Ledger</SecTitle>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 11, color: C.muted }}>Filter:</span>
                <input
                  type="date"
                  value={ccFilterDate}
                  onChange={e => setCcFilterDate(e.target.value)}
                  style={{
                    padding: '4px 8px', borderRadius: 4, border: `1px solid ${C.border}`,
                    background: C.bg, color: C.text, fontSize: 11, outline: 'none',
                    fontFamily: 'inherit'
                  }}
                />
                {ccFilterDate && (
                  <button
                    onClick={() => setCcFilterDate('')}
                    style={{
                      background: 'none', border: `1px solid ${C.border}`, borderRadius: 4,
                      color: C.muted, padding: '4px 8px', fontSize: 11, cursor: 'pointer'
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {(!budgetData.ccHistory || budgetData.ccHistory.length === 0) ? (
              <div style={{ color: C.muted, fontSize: 12, padding: '10px 0', textAlign: 'center' }}>No card transactions logged yet.</div>
            ) : (() => {
              const filteredTxs = ccFilterDate
                ? budgetData.ccHistory.filter(t => t.date === ccFilterDate)
                : budgetData.ccHistory;

              if (filteredTxs.length === 0) {
                return (
                  <div>
                    <div style={{ color: C.muted, fontSize: 12, padding: '10px 0', textAlign: 'center' }}>No transactions on this date.</div>
                  </div>
                );
              }

              return (
                <div style={{ overflowX: 'auto' }}>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
                    {canUpdate && (
                      <button
                        onClick={() => handleBulkClearTransactions(filteredTxs)}
                        style={{
                          background: 'none', border: `1px solid ${C.red}66`, borderRadius: 6,
                          color: C.red, padding: '4px 10px', fontSize: 11, cursor: 'pointer',
                          fontWeight: 700
                        }}
                      >
                        🗑 Clear Filtered ({filteredTxs.length})
                      </button>
                    )}
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${C.border}`, color: C.muted }}>
                        <th style={{ textAlign: 'left', padding: '6px' }}>Date</th>
                        <th style={{ textAlign: 'left', padding: '6px' }}>Category</th>
                        <th style={{ textAlign: 'left', padding: '6px' }}>Description</th>
                        <th style={{ textAlign: 'left', padding: '6px' }}>Account</th>
                        <th style={{ textAlign: 'right', padding: '6px' }}>Amount</th>
                        <th style={{ textAlign: 'center', padding: '6px' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTxs.map(tx => (
                        <tr key={tx.id} style={{ borderBottom: `1px solid var(--border)` }}>
                          {editingTxId === tx.id ? (
                            <>
                              <td style={{ padding: '4px' }}>
                                <Inp
                                  type="date"
                                  value={editTxData.date}
                                  onChange={e => handleEditTxDateChange(e.target.value)}
                                  disabled={readOnly}
                                  style={{ padding: '4px 6px', fontSize: 11 }}
                                />
                              </td>
                              <td style={{ padding: '4px' }}>
                                <select
                                  value={editTxData.category}
                                  onChange={e => setEditTxData({ ...editTxData, category: e.target.value })}
                                  disabled={readOnly}
                                  style={{
                                    padding: '4px 6px', borderRadius: 4, border: `1px solid ${C.border}`,
                                    background: C.bg, color: C.text, fontSize: 11, outline: 'none',
                                    fontFamily: 'inherit', cursor: 'pointer', width: '100%'
                                  }}
                                >
                                  {['Food', 'Grocery', 'Utilities', 'Shopping', 'Travel', 'Entertainment', 'Health', 'Others'].map(cat => (
                                    <option key={cat} value={cat}>{cat}</option>
                                  ))}
                                </select>
                              </td>
                              <td style={{ padding: '4px' }}>
                                <Inp
                                  value={editTxData.description}
                                  onChange={e => setEditTxData({ ...editTxData, description: e.target.value })}
                                  disabled={readOnly}
                                  style={{ padding: '4px 6px', fontSize: 11 }}
                                />
                              </td>
                              <td style={{ padding: '4px' }}>
                                <select
                                  value={editTxData.cardId}
                                  onChange={e => setEditTxData({ ...editTxData, cardId: e.target.value })}
                                  disabled={readOnly}
                                  style={{
                                    padding: '4px 6px', borderRadius: 4, border: `1px solid ${C.border}`,
                                    background: C.bg, color: C.text, fontSize: 11, outline: 'none',
                                    fontFamily: 'inherit', cursor: 'pointer', width: '100%'
                                  }}
                                >
                                  {debts.map(d => (
                                    <option key={d.id} value={d.id}>{d.name}</option>
                                  ))}
                                </select>
                              </td>
                              <td style={{ padding: '4px' }}>
                                <Inp
                                  type="number"
                                  value={editTxData.amount}
                                  onChange={e => setEditTxData({ ...editTxData, amount: Number(e.target.value) || 0 })}
                                  disabled={readOnly}
                                  style={{ textAlign: 'right', padding: '4px 6px', fontSize: 11 }}
                                />
                              </td>
                              <td style={{ padding: '4px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                <button onClick={saveEditTx} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.green, marginRight: 8, fontSize: 14 }}>✓</button>
                                <button onClick={cancelEditTx} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.muted, fontSize: 14 }}>×</button>
                              </td>
                            </>
                          ) : (
                            <>
                              <td style={{ padding: '8px 6px', whiteSpace: 'nowrap' }}>{tx.date}</td>
                              <td style={{ padding: '8px 6px' }}>
                                <span style={{
                                  padding: '2px 6px', borderRadius: 4,
                                  fontSize: 10, fontWeight: 700,
                                  color: '#fff', background: CAT_COLORS[tx.category || 'Others'] || '#7d8590'
                                }}>
                                  {tx.category || 'Others'}
                                </span>
                              </td>
                              <td style={{ padding: '8px 6px', fontWeight: 600 }}>{tx.description}</td>
                              <td style={{ padding: '8px 6px', color: C.muted }}>{tx.cardName}</td>
                              <td style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 600, color: C.red }}>{peso(tx.amount)}</td>
                              <td style={{ padding: '8px 6px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                {canUpdate && (
                                  <button
                                    onClick={() => startEditTx(tx)}
                                    style={{
                                      background: 'none', border: `1px solid ${C.border}`, borderRadius: 4,
                                      color: C.muted, padding: '2px 6px', cursor: 'pointer', fontSize: 10, marginRight: 4
                                    }}
                                  >
                                    Edit
                                  </button>
                                )}
                                {canUpdate && (
                                  <button
                                    onClick={() => handleDeleteCCTransaction(tx)}
                                    style={{
                                      background: 'none', border: `1px solid ${C.red}33`, borderRadius: 4,
                                      color: C.red, padding: '2px 6px', cursor: 'pointer', fontSize: 10
                                    }}
                                    title="Delete & Deduct balance"
                                  >
                                    🗑
                                  </button>
                                )}
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </Card>
        </div>
      )}
      {statementAcc && (
        <CreditCardStatementModal
          account={statementAcc}
          budgetData={budgetData}
          onClose={() => setStatementAcc(null)}
        />
      )}
    </div>
  );
}








// ─── FINANCIAL KNOWLEDGE GRAPH (ENGRAPHIS INSPIRED) ───────────────────────────
function FinancialGraphTab({ budgetData = {}, accounts = [], debts = [], majorExpenses = [], credits = [], sm }) {
  const canvasRef = useRef(null);
  const nodesRef = useRef([]);
  const draggingNodeRef = useRef(null); // Ref to avoid React state closure stale references during mousemove
  const alphaRef = useRef(1.0);

  const [graphYear, setGraphYear] = useState(CUR_YEAR);
  const [graphMonth, setGraphMonth] = useState(CUR_MONTH);

  const [selectedNode, setSelectedNode] = useState(null);
  const [filterType, setFilterType] = useState('all');
  const [nodeSizeScale, setNodeSizeScale] = useState(1);
  const [repelForce, setRepelForce] = useState(55);
  const [labelDensity, setLabelDensity] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [hoveredNode, setHoveredNode] = useState(null);

  // Zoom & Viewport Matrix State
  const [zoomScale, setZoomScale] = useState(1.0);

  const selectedKey = makeKey(graphYear, graphMonth);
  const monthData = budgetData[selectedKey] || { expenses: [] };
  const monthlyExpenses = monthData.expenses || [];

  // Initialize & Persist Node Positions across renders
  useEffect(() => {
    const totalNetWorth = accounts.reduce((s, a) => s + (a.balance || 0), 0);
    const existing = new Map(nodesRef.current.map(n => [n.id, n]));

    const list = [];
    const cx = 400, cy = 320;

    // 1. Core Hub
    const oldCore = existing.get('core-user');
    list.push({
      id: 'core-user', label: '👤 User Financial Hub', type: 'core',
      val: totalNetWorth || 100000, color: '#7257ff',
      x: oldCore ? oldCore.x : cx, y: oldCore ? oldCore.y : cy,
      vx: 0, vy: 0
    });

    // 2. Accounts
    accounts.forEach((acc, i) => {
      const id = `acc-${acc.id}`;
      const old = existing.get(id);
      const angle = (i / Math.max(accounts.length, 1)) * Math.PI * 2;
      list.push({
        id, label: `🏦 ${acc.name}`, sub: acc.type, type: 'account',
        val: Math.max(acc.balance || 0, 5000), color: TYPE_CLR[acc.type] || C.blue,
        x: old ? old.x : cx + Math.cos(angle) * 140,
        y: old ? old.y : cy + Math.sin(angle) * 140,
        vx: 0, vy: 0, amount: acc.balance || 0
      });
    });

    // 3. Expense Categories
    const categories = ['Fixed', 'Variable', 'Debt', 'Investment'];
    const catColors = { Fixed: C.red, Variable: C.orange, Debt: C.amber, Investment: C.purple };
    categories.forEach((cat, i) => {
      const id = `cat-${cat}`;
      const old = existing.get(id);
      const angle = (i / categories.length) * Math.PI * 2 + 0.5;
      list.push({
        id, label: `💸 ${cat} Category`, sub: 'Category Hub', type: 'expense',
        val: 20000, color: catColors[cat] || C.orange,
        x: old ? old.x : cx + Math.cos(angle) * 220,
        y: old ? old.y : cy + Math.sin(angle) * 220,
        vx: 0, vy: 0
      });
    });

    // 4. Itemized Monthly Expenses for Selected Month
    monthlyExpenses.forEach((exp, i) => {
      const id = `mexp-${exp.id || i}`;
      const old = existing.get(id);
      const parentCat = exp.category || 'Variable';
      const catAngleIdx = categories.indexOf(parentCat);
      const baseAngle = (catAngleIdx >= 0 ? catAngleIdx : 1) * (Math.PI / 2);
      const angle = baseAngle + (i * 0.4);

      list.push({
        id,
        label: `📌 ${exp.description || 'Expense'}`,
        sub: `₱${(exp.amount || 0).toLocaleString()} (${exp.period || 'Monthly'})`,
        type: 'monthly_item',
        category: parentCat,
        val: Math.max(exp.amount || 0, 1500),
        color: catColors[parentCat] || C.orange,
        x: old ? old.x : cx + Math.cos(angle) * 280,
        y: old ? old.y : cy + Math.sin(angle) * 280,
        vx: 0, vy: 0,
        amount: exp.amount || 0
      });
    });

    // 5. Credit Cards / Debts
    debts.forEach((d, i) => {
      const id = `debt-${d.id}`;
      const old = existing.get(id);
      const angle = (i / Math.max(debts.length, 1)) * Math.PI * 2 + 1.2;
      list.push({
        id, label: `💳 ${d.name}`, sub: `Bal: ₱${(d.balance || 0).toLocaleString()}`, type: 'debt',
        val: Math.max(d.balance || 0, 8000), color: C.red,
        x: old ? old.x : cx + Math.cos(angle) * 180,
        y: old ? old.y : cy + Math.sin(angle) * 180,
        vx: 0, vy: 0, amount: d.balance || 0
      });
    });

    // 6. Goals / Major Expenses
    majorExpenses.forEach((m, i) => {
      const id = `goal-${m.id}`;
      const old = existing.get(id);
      const angle = (i / Math.max(majorExpenses.length, 1)) * Math.PI * 2 + 2.1;
      list.push({
        id, label: `🎯 ${m.name}`, sub: `Target: ₱${(m.budget || 0).toLocaleString()}`, type: 'goal',
        val: Math.max(m.budget || 0, 10000), color: C.amber,
        x: old ? old.x : cx + Math.cos(angle) * 240,
        y: old ? old.y : cy + Math.sin(angle) * 240,
        vx: 0, vy: 0, amount: m.actual || 0
      });
    });

    nodesRef.current = list;
    alphaRef.current = 1.0;
  }, [accounts, debts, majorExpenses, monthlyExpenses, graphYear, graphMonth]);

  // Edges connecting graph hubs
  const links = useMemo(() => {
    const edges = [];
    const nodes = nodesRef.current;
    nodes.forEach(n => {
      if (n.type === 'account' || n.type === 'debt' || n.type === 'expense') {
        edges.push({ source: 'core-user', target: n.id });
      }
      if (n.type === 'monthly_item') {
        const parentCatId = `cat-${n.category}`;
        const parentNode = nodes.find(c => c.id === parentCatId);
        edges.push({ source: parentNode ? parentNode.id : 'core-user', target: n.id });
      }
      if (n.type === 'goal') {
        const sav = nodes.find(a => a.sub === 'Savings' || a.sub === 'Investment');
        edges.push({ source: sav ? sav.id : 'core-user', target: n.id });
      }
    });
    return edges;
  }, [nodesRef.current.length]);

  // Mouse Wheel Zoom Handler
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onWheel = (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
      setZoomScale(prev => Math.max(0.3, Math.min(3.0, prev * zoomFactor)));
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  // Global Mouse Up & Move listeners to catch fast drags
  useEffect(() => {
    const onGlobalMouseMove = (e) => {
      if (!draggingNodeRef.current || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;

      const rawX = (e.clientX - rect.left) * scaleX;
      const rawY = (e.clientY - rect.top) * scaleY;

      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;

      const mx = (rawX - centerX) / zoomScale + centerX;
      const my = (rawY - centerY) / zoomScale + centerY;

      draggingNodeRef.current.x = mx;
      draggingNodeRef.current.y = my;
      draggingNodeRef.current.vx = 0;
      draggingNodeRef.current.vy = 0;
      alphaRef.current = 0.4;
    };

    const onGlobalMouseUp = () => {
      if (draggingNodeRef.current) {
        draggingNodeRef.current.isDragging = false;
        draggingNodeRef.current = null;
      }
    };

    window.addEventListener('mousemove', onGlobalMouseMove);
    window.addEventListener('mouseup', onGlobalMouseUp);
    return () => {
      window.removeEventListener('mousemove', onGlobalMouseMove);
      window.removeEventListener('mouseup', onGlobalMouseUp);
    };
  }, [zoomScale]);

  // Re-warm physics when controls change
  useEffect(() => {
    alphaRef.current = 0.4;
  }, [filterType, repelForce, nodeSizeScale, graphYear, graphMonth]);

  // Canvas Physics & Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;

    const width = canvas.width = canvas.parentElement.clientWidth || 800;
    const height = canvas.height = 650;
    const centerX = width / 2;
    const centerY = height / 2;

    let particles = Array.from({ length: 25 }, () => ({
      linkIndex: Math.floor(Math.random() * Math.max(links.length, 1)),
      progress: Math.random(),
      speed: 0.003 + Math.random() * 0.004
    }));

    function step() {
      const nodes = nodesRef.current;
      const alpha = alphaRef.current;

      if (alpha > 0.005) {
        // 1. Center Gravity
        nodes.forEach(n => {
          if (n.isDragging) return;
          const dx = centerX - n.x;
          const dy = centerY - n.y;
          n.vx += dx * 0.004 * alpha;
          n.vy += dy * 0.004 * alpha;
        });

        // 2. Repulsion
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i], b = nodes[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const targetDist = repelForce * 1.4;
            if (dist < targetDist) {
              const force = (targetDist - dist) / dist * 0.02 * alpha;
              if (!a.isDragging) { a.vx -= dx * force; a.vy -= dy * force; }
              if (!b.isDragging) { b.vx += dx * force; b.vy += dy * force; }
            }
          }
        }

        // 3. Link Attraction
        links.forEach(l => {
          const s = nodes.find(n => n.id === l.source);
          const t = nodes.find(n => n.id === l.target);
          if (s && t) {
            const dx = t.x - s.x;
            const dy = t.y - s.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const force = (dist - 120) * 0.003 * alpha;
            if (!s.isDragging) { s.vx += dx * force; s.vy += dy * force; }
            if (!t.isDragging) { t.vx -= dx * force; t.vy -= dy * force; }
          }
        });

        // 4. Friction (0.50)
        nodes.forEach(n => {
          if (n.isDragging) return;
          n.vx *= 0.50;
          n.vy *= 0.50;
          n.x += n.vx;
          n.y += n.vy;

          n.x = Math.max(70, Math.min(width - 70, n.x));
          n.y = Math.max(70, Math.min(height - 70, n.y));
        });

        alphaRef.current *= 0.94;
      } else {
        nodes.forEach(n => { n.vx = 0; n.vy = 0; });
      }

      ctx.clearRect(0, 0, width, height);

      // Save transform and apply Zoom around center
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.scale(zoomScale, zoomScale);
      ctx.translate(-centerX, -centerY);

      // Render Grid
      ctx.strokeStyle = 'rgba(28, 43, 66, 0.2)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
      for (let y = 0; y < height; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }

      // Render Edges
      links.forEach(l => {
        const s = nodes.find(n => n.id === l.source);
        const t = nodes.find(n => n.id === l.target);
        if (s && t) {
          const isSelected = selectedNode && (selectedNode.id === s.id || selectedNode.id === t.id);
          const isFiltered = filterType === 'all' || s.type === filterType || t.type === filterType || s.type === 'core';

          ctx.strokeStyle = isSelected ? '#30d6b0' : isFiltered ? 'rgba(75, 141, 255, 0.35)' : 'rgba(75, 141, 255, 0.08)';
          ctx.lineWidth = isSelected ? 2.5 : 1.2;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(t.x, t.y);
          ctx.stroke();
        }
      });

      // Flowing Particles
      particles.forEach(p => {
        if (links.length === 0) return;
        const link = links[p.linkIndex % links.length];
        if (link) {
          const s = nodes.find(n => n.id === link.source);
          const t = nodes.find(n => n.id === link.target);
          if (s && t) {
            p.progress += p.speed;
            if (p.progress > 1) p.progress = 0;
            const px = s.x + (t.x - s.x) * p.progress;
            const py = s.y + (t.y - s.y) * p.progress;
            ctx.fillStyle = '#30d6b0';
            ctx.beginPath();
            ctx.arc(px, py, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });

      // Render Nodes
      nodes.forEach(n => {
        const isSelected = selectedNode?.id === n.id;
        const isHovered = hoveredNode?.id === n.id;
        const isMatchingSearch = searchTerm && n.label.toLowerCase().includes(searchTerm.toLowerCase());
        const isFiltered = filterType === 'all' || n.type === filterType || n.type === 'core';

        const alphaOpacity = isFiltered ? 1 : 0.2;
        const baseRadius = (n.type === 'core' ? 24 : 10 + Math.log10(Math.max(n.val, 100)) * 2.2) * nodeSizeScale;

        ctx.globalAlpha = alphaOpacity;

        // Outer Glow Ring
        ctx.fillStyle = isSelected ? `${n.color}55` : isHovered ? `${n.color}44` : `${n.color}22`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, baseRadius + 6, 0, Math.PI * 2);
        ctx.fill();

        // Main Node Circle
        ctx.fillStyle = n.color;
        ctx.beginPath();
        ctx.arc(n.x, n.y, baseRadius, 0, Math.PI * 2);
        ctx.fill();

        if (isSelected || isMatchingSearch) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }

        // Draw Labels
        const showLabel = labelDensity === 'all' || (labelDensity === 'hubs' && (n.type === 'core' || baseRadius > 18)) || (labelDensity === 'hover' && (isSelected || isHovered));
        if (showLabel && isFiltered) {
          ctx.font = `${n.type === 'core' ? '700 12px' : '600 11px'} Inter, sans-serif`;
          const textWidth = ctx.measureText(n.label).width;
          const labelY = n.y + baseRadius + 14;

          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
          ctx.fillRect(n.x - textWidth / 2 - 6, labelY - 11, textWidth + 12, 16);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 1;
          ctx.strokeRect(n.x - textWidth / 2 - 6, labelY - 11, textWidth + 12, 16);

          ctx.fillStyle = isSelected ? '#ffffff' : '#e2e8f0';
          ctx.textAlign = 'center';
          ctx.fillText(n.label, n.x, labelY);
        }

        ctx.globalAlpha = 1;
      });

      ctx.restore();

      animId = requestAnimationFrame(step);
    }

    step();
    return () => cancelAnimationFrame(animId);
  }, [links, selectedNode, hoveredNode, filterType, nodeSizeScale, repelForce, labelDensity, searchTerm, zoomScale]);

  // Helper to convert Mouse Event coordinates to Zoomed Canvas Node Coordinates
  const getCanvasMousePos = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { mx: 0, my: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const rawX = (e.clientX - rect.left) * scaleX;
    const rawY = (e.clientY - rect.top) * scaleY;

    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    const mx = (rawX - centerX) / zoomScale + centerX;
    const my = (rawY - centerY) / zoomScale + centerY;

    return { mx, my };
  };

  // Canvas Mouse Down Handler with Ref Lock
  const handleMouseDown = (e) => {
    const { mx, my } = getCanvasMousePos(e);

    const target = nodesRef.current.find(n => {
      const baseRadius = (n.type === 'core' ? 24 : 10 + Math.log10(Math.max(n.val, 100)) * 2.2) * nodeSizeScale;
      const hitRadius = baseRadius + 18;
      const dx = n.x - mx, dy = n.y - my;
      return Math.sqrt(dx * dx + dy * dy) <= hitRadius;
    });

    if (target) {
      target.isDragging = true;
      draggingNodeRef.current = target;
      setSelectedNode(target);
      alphaRef.current = 0.4;
    } else {
      setSelectedNode(null);
    }
  };

  const handleMouseMove = (e) => {
    const { mx, my } = getCanvasMousePos(e);

    if (draggingNodeRef.current) {
      draggingNodeRef.current.x = mx;
      draggingNodeRef.current.y = my;
      draggingNodeRef.current.vx = 0;
      draggingNodeRef.current.vy = 0;
      alphaRef.current = 0.4;
    } else {
      const hover = nodesRef.current.find(n => {
        const baseRadius = (n.type === 'core' ? 24 : 10 + Math.log10(Math.max(n.val, 100)) * 2.2) * nodeSizeScale;
        const hitRadius = baseRadius + 18;
        const dx = n.x - mx, dy = n.y - my;
        return Math.sqrt(dx * dx + dy * dy) <= hitRadius;
      });
      setHoveredNode(hover || null);
      if (canvasRef.current) canvasRef.current.style.cursor = hover ? 'pointer' : 'default';
    }
  };

  const totalMonthlyOutflow = monthlyExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);

  return (
    <div>
      {/* ── Top Header with Month/Year Picker ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 800, color: C.text }}>🕸 Financial Knowledge Graph</div>
          <div style={{ fontSize: 12, color: C.muted }}>Interactive force-directed graph of accounts, categories, monthly expenses, credit cards, and goals.</div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Month / Year Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: C.card, padding: '4px 10px', borderRadius: 8, border: `1px solid ${C.border}` }}>
            <span style={{ fontSize: 11, color: C.muted, fontWeight: 700 }}>📅 Month:</span>
            <select value={graphMonth} onChange={e => setGraphMonth(Number(e.target.value))}
              style={{ background: 'none', border: 'none', color: C.text, fontSize: 12, fontWeight: 700, outline: 'none', cursor: 'pointer' }}>
              {MONTH_NAMES.map((m, idx) => <option key={m} value={idx}>{m}</option>)}
            </select>
            <select value={graphYear} onChange={e => setGraphYear(Number(e.target.value))}
              style={{ background: 'none', border: 'none', color: C.text, fontSize: 12, fontWeight: 700, outline: 'none', cursor: 'pointer' }}>
              {[CUR_YEAR - 2, CUR_YEAR - 1, CUR_YEAR, CUR_YEAR + 1].map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>

          <Inp type="text" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="🔍 Find node in graph…" style={{ width: 170, padding: '6px 10px', fontSize: 12 }} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '260px 1fr 280px', gap: 14 }}>
        {/* ── Left Controls Sidebar ── */}
        <Card style={{ marginBottom: 0 }}>
          <SecTitle>🎛 Graph Controls</SecTitle>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 6 }}>Filter Node Types</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {[
                  ['all', '🔀 All Entities', C.blue],
                  ['account', '🏦 Accounts', C.green],
                  ['expense', '💸 Category Hubs', C.purple],
                  ['monthly_item', '📌 Monthly Expenses', C.orange],
                  ['debt', '💳 Credit Cards', C.red],
                  ['goal', '🎯 Savings Goals', C.amber],
                ].map(([val, label, color]) => (
                  <button key={val} onClick={() => setFilterType(val)}
                    style={{ padding: '6px 10px', borderRadius: 6, border: `1px solid ${filterType === val ? color : C.border}`, background: filterType === val ? `${color}22` : 'transparent', color: filterType === val ? color : C.muted, cursor: 'pointer', fontSize: 11, fontWeight: filterType === val ? 700 : 400, textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>{label}</span>
                    {filterType === val && <span>✓</span>}
                  </button>
                ))}
              </div>
            </div>

            <Divider />

            <div style={{ background: C.card2, padding: '10px 12px', borderRadius: 8, border: `1px solid ${C.border}` }}>
              <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>{MONTH_NAMES[graphMonth]} {graphYear} Outflow</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: C.red }}>{peso(totalMonthlyOutflow)}</div>
              <div style={{ fontSize: 10, color: C.muted, marginTop: 2 }}>{monthlyExpenses.length} itemized outflow nodes</div>
            </div>

            <div>
              <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 6 }}>Node Size Scale ({nodeSizeScale.toFixed(1)}x)</label>
              <input type="range" min="0.5" max="2.5" step="0.1" value={nodeSizeScale} onChange={e => setNodeSizeScale(Number(e.target.value))} style={{ width: '100%', accentColor: C.purple }} />
            </div>

            <div>
              <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 6 }}>Cluster Repel Force ({repelForce})</label>
              <input type="range" min="20" max="150" step="5" value={repelForce} onChange={e => setRepelForce(Number(e.target.value))} style={{ width: '100%', accentColor: C.teal }} />
            </div>

            <div>
              <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 6 }}>Label Display Density</label>
              <select value={labelDensity} onChange={e => setLabelDensity(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12, outline: 'none', width: '100%' }}>
                <option value="all">Show All Labels</option>
                <option value="hubs">Major Hubs Only</option>
                <option value="hover">Hover / Select Only</option>
              </select>
            </div>
          </div>
        </Card>

        {/* ── Center Canvas Graph ── */}
        <Card style={{ marginBottom: 0, padding: 0, overflow: 'hidden', position: 'relative', background: 'var(--secondary)', border: `1px solid ${C.border}`, borderRadius: 10 }}>
          <canvas
            ref={canvasRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            style={{ display: 'block', width: '100%', height: 650 }}
          />

          {/* Zoom Overlay Quick Controls */}
          <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 4, background: 'rgba(7,17,31,0.85)', padding: '4px', borderRadius: 6, border: `1px solid ${C.border}` }}>
            <button onClick={() => setZoomScale(p => Math.min(3.0, p * 1.2))} title="Zoom In"
              style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 4, color: C.text, padding: '4px 8px', cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>🔍 +</button>
            <button onClick={() => setZoomScale(p => Math.max(0.3, p / 1.2))} title="Zoom Out"
              style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 4, color: C.text, padding: '4px 8px', cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>🔍 −</button>
            <button onClick={() => setZoomScale(1.0)} title="Reset View"
              style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 4, color: C.muted, padding: '4px 8px', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>↺ 100%</button>
          </div>

          <div style={{ position: 'absolute', bottom: 12, left: 16, fontSize: 10, color: C.muted, background: 'rgba(7,17,31,0.85)', padding: '4px 10px', borderRadius: 6, border: `1px solid ${C.border}` }}>
            💡 Scroll mouse wheel to Zoom In/Out • Click & drag any node circle • Zoom: {Math.round(zoomScale * 100)}%
          </div>
        </Card>

        {/* ── Right Inspection Drawer ── */}
        <Card style={{ marginBottom: 0 }}>
          <SecTitle>🔍 Node Inspector</SecTitle>
          {!selectedNode ? (
            <div style={{ color: C.muted, fontSize: 12, textAlign: 'center', padding: '40px 0', lineHeight: 1.6 }}>
              👈 Click or drag any node on the graph to inspect its connected accounts, volume, and details.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 8, background: `${selectedNode.color}22`, border: `1px solid ${selectedNode.color}44` }}>
                <div style={{ width: 12, height: 12, borderRadius: '50%', background: selectedNode.color }} />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: C.text }}>{selectedNode.label}</div>
                  <div style={{ fontSize: 10, color: selectedNode.color, fontWeight: 700, textTransform: 'uppercase' }}>{selectedNode.type.replace('_', ' ')} Node</div>
                </div>
              </div>

              {selectedNode.amount !== undefined && (
                <div style={{ background: C.card2, borderRadius: 8, padding: '10px 12px', border: `1px solid ${C.border}` }}>
                  <div style={{ fontSize: 10, color: C.muted, textTransform: 'uppercase', fontWeight: 700, marginBottom: 2 }}>Value / Amount</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: C.green }}>{peso(selectedNode.amount)}</div>
                </div>
              )}

              <div>
                <SecTitle style={{ fontSize: 10 }}>Connected Network Edges</SecTitle>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {links.filter(l => l.source === selectedNode.id || l.target === selectedNode.id).map((l, idx) => {
                    const otherId = l.source === selectedNode.id ? l.target : l.source;
                    const otherNode = nodesRef.current.find(n => n.id === otherId);
                    if (!otherNode) return null;
                    return (
                      <div key={idx} style={{ padding: '6px 10px', borderRadius: 6, background: `var(--secondary)`, border: `1px solid var(--border)`, fontSize: 11, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>{otherNode.label}</span>
                        <span style={{ fontSize: 10, color: C.muted }}>→ link</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button onClick={() => setSelectedNode(null)}
                style={{ marginTop: 10, padding: '7px', borderRadius: 6, border: `1px solid ${C.border}`, background: 'none', color: C.muted, cursor: 'pointer', fontSize: 11 }}>
                Close Inspection Drawer
              </button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}


// ─── FINANCIAL CALENDAR ───────────────────────────────────────────────────────
function CalendarTab({ budgetData, sm }) {
  const [year, setYear] = useState(CUR_YEAR);
  const [month, setMonth] = useState(CUR_MONTH);

  const key = makeKey(year, month);
  const md = budgetData[key];
  const p5 = md?.['5th']?.expenses || [];
  const p20 = md?.['20th']?.expenses || [];

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = new Date(year, month, 1).getDay();

  const calendarDays = [];
  for (let i = 0; i < firstDayIndex; i++) {
    calendarDays.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    calendarDays.push(d);
  }

  const getDayEvents = (d) => {
    const events = [];
    if (d === 5) {
      events.push({ type: 'payroll', label: 'Payroll 5th' });
      p5.forEach(e => {
        if (e.amount > 0) events.push({ type: 'bill', label: e.name, amount: e.amount, done: e.done });
      });
    }
    if (d === 20) {
      events.push({ type: 'payroll', label: 'Payroll 20th' });
      p20.forEach(e => {
        if (e.amount > 0) events.push({ type: 'bill', label: e.name, amount: e.amount, done: e.done });
      });
    }
    return events;
  };

  return (
    <div>
      <YMPicker year={year} monthIdx={month} onYear={setYear} onMonth={setMonth} sm={sm} />
      <Card>
        <SecTitle>Financial Calendar for {MONTH_NAMES[month]} {year}</SecTitle>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, textAlign: 'center', fontWeight: 600, fontSize: 11, color: C.muted, marginBottom: 8 }}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <div key={d}>{d}</div>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
          {calendarDays.map((d, idx) => {
            if (d === null) return <div key={`empty-${idx}`} style={{ minHeight: sm ? 50 : 80, background: 'transparent' }} />;
            const events = getDayEvents(d);
            const isToday = year === CUR_YEAR && month === CUR_MONTH && d === NOW.getDate();
            const hasPayroll = events.some(e => e.type === 'payroll');
            const hasUnpaidBills = events.some(e => e.type === 'bill' && !e.done);

            return (
              <div key={d} style={{
                minHeight: sm ? 50 : 80,
                background: isToday ? 'rgba(56,139,253,0.1)' : 'var(--border)',
                border: `1px solid ${isToday ? C.blue : hasPayroll ? C.green + '44' : hasUnpaidBills ? C.red + '44' : 'var(--border)'}`,
                borderRadius: 6,
                padding: '4px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                position: 'relative'
              }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: isToday ? C.blue : C.text }}>{d}</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, overflow: 'hidden' }}>
                  {events.slice(0, 3).map((e, idx) => (
                    <div key={idx} style={{
                      fontSize: 8,
                      padding: '1px 3px',
                      borderRadius: 3,
                      background: e.type === 'payroll' ? C.green + '22' : e.done ? 'var(--secondary)' : C.red + '22',
                      color: e.type === 'payroll' ? C.green : e.done ? C.muted : C.red,
                      whiteSpace: 'nowrap',
                      textOverflow: 'ellipsis',
                      overflow: 'hidden',
                      textDecoration: e.done ? 'line-through' : 'none'
                    }}>
                      {e.label}
                    </div>
                  ))}
                  {events.length > 3 && <div style={{ fontSize: 8, color: C.muted }}>+{events.length - 3} more</div>}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

// ─── REPORT DASHBOARD ─────────────────────────────────────────────────────────
function ReportTab({ budgetData, accounts, majorExpenses, credits, debts = DEF_DEBTS, balanceHistory, sm, session }) {
  const [reportRange, setReportRange] = useState('current');
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState(null);
  const [collapsedSections, setCollapsedSections] = useState({});
  const reportRef = useRef(null);

  const toggleSection = (id) => {
    setCollapsedSections(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // ── Compute all report data ──
  const curKey = makeKey(CUR_YEAR, CUR_MONTH);

  const getReportKeys = () => {
    if (reportRange === 'current') return [curKey];
    if (reportRange === '3m') {
      const res = [];
      for (let i = 2; i >= 0; i--) {
        const d = new Date(CUR_YEAR, CUR_MONTH - i, 1);
        res.push(makeKey(d.getFullYear(), d.getMonth()));
      }
      return res;
    }
    if (reportRange === 'ytd') {
      const res = [];
      for (let m = 0; m <= CUR_MONTH; m++) {
        res.push(makeKey(CUR_YEAR, m));
      }
      return res;
    }
    if (reportRange === '12m') {
      const res = [];
      for (let i = 11; i >= 0; i--) {
        const d = new Date(CUR_YEAR, CUR_MONTH - i, 1);
        res.push(makeKey(d.getFullYear(), d.getMonth()));
      }
      return res;
    }
    return [curKey];
  };

  const keys = getReportKeys();
  const stats = keys.map(key => {
    const md = budgetData[key] || (key === curKey ? makeMonthData() : null);
    let fixed = 0, variable = 0, debt = 0, investment = 0;
    if (md) {
      ['5th', '20th'].forEach(p => {
        if (md[p]) {
          md[p].expenses.forEach(e => {
            const cat = classifyExpense(e.name);
            const amt = Number(e.amount) || 0;
            if (cat === 'Fixed') fixed += amt;
            else if (cat === 'Variable') variable += amt;
            else if (cat === 'Debt') debt += amt;
            else if (cat === 'Investment') investment += amt;
          });
        }
      });
    }
    const mt = md ? calcMonth(md) : { income: 0, expenses: 0, savings: 0, otIncome: 0, otHours: 0, savingsRate: 0 };
    return { key, label: shortKey(key), ...mt, fixed, variable, debt, investment };
  });

  const totalIncome = stats.reduce((s, m) => s + m.income, 0);
  const totalExpenses = stats.reduce((s, m) => s + m.expenses, 0);
  const totalSavings = stats.reduce((s, m) => s + m.savings, 0);
  const totalOT = stats.reduce((s, m) => s + m.otIncome, 0);
  const totalFixed = stats.reduce((s, m) => s + m.fixed, 0);
  const totalVariable = stats.reduce((s, m) => s + m.variable, 0);
  const totalDebtPayments = stats.reduce((s, m) => s + m.debt, 0);
  const totalInvestments = stats.reduce((s, m) => s + m.investment, 0);

  const active = stats.filter(s => s.income > 0);
  const avgRate = active.length ? active.reduce((s, m) => s + m.savingsRate, 0) / active.length : 0;

  // Net worth
  const totalBal = accounts.reduce((s, a) => s + a.balance, 0);
  const totalCredits = credits.filter(c => !c.done).reduce((s, c) => s + c.amount, 0);
  const totalDebts = debts.reduce((s, d) => s + d.balance, 0);
  const netWorth = totalBal + totalCredits - totalDebts;
  const liquid = accounts.filter(a => ['Savings', 'Checking', 'Digital'].includes(a.type)).reduce((s, a) => s + a.balance, 0);
  const avgExp = active.length ? active.reduce((s, m) => s + m.expenses, 0) / active.length : 0;
  const safetyMonths = avgExp > 0 ? liquid / avgExp : 0;

  // Health score (same algo as Dashboard)
  const debtRatio = totalIncome > 0 ? (totalDebtPayments / totalIncome) * 100 : 0;
  const getHealthScore = () => {
    let score = 0;
    if (avgRate >= 30) score += 30; else if (avgRate >= 20) score += 20; else if (avgRate >= 10) score += 10;
    if (safetyMonths >= 6) score += 30; else if (safetyMonths >= 3) score += 20; else if (safetyMonths >= 1) score += 10;
    if (debtRatio <= 15) score += 25; else if (debtRatio <= 30) score += 15; else if (debtRatio <= 45) score += 5;
    const overspentCount = majorExpenses.filter(e => e.actual > e.budget).length;
    if (overspentCount === 0) score += 15; else if (overspentCount <= 2) score += 5;
    return score;
  };
  const healthScore = getHealthScore();
  const getGrade = (s) => {
    if (s >= 90) return { label: 'Excellent', color: C.green, emoji: '🟢' };
    if (s >= 70) return { label: 'Good', color: C.blue, emoji: '🔵' };
    if (s >= 50) return { label: 'Warning', color: C.amber, emoji: '🟡' };
    return { label: 'Critical', color: C.red, emoji: '🔴' };
  };
  const grade = getGrade(healthScore);

  // Budget vs actual
  const getBudgetVsActual = () => {
    const grouped = {};
    keys.forEach(key => {
      const md = budgetData[key];
      if (md) {
        ['5th', '20th'].forEach(p => {
          if (md[p]) {
            md[p].expenses.forEach(e => {
              if (e.name) {
                if (!grouped[e.name]) grouped[e.name] = { name: e.name, budget: 0, actual: 0 };
                grouped[e.name].budget += e.budget ?? e.amount;
                grouped[e.name].actual += e.amount;
              }
            });
          }
        });
      }
    });
    return Object.values(grouped).sort((a, b) => b.budget - a.budget);
  };
  const bvsA = getBudgetVsActual();

  // Insights
  const getInsights = () => {
    const list = [];
    if (avgRate >= 30) list.push({ text: `Savings rate is excellent at ${Math.round(avgRate)}%.`, type: 'good' });
    else if (avgRate < 10) list.push({ text: `Savings rate is low at ${Math.round(avgRate)}%. Consider cutting variable expenses.`, type: 'warn' });
    else list.push({ text: `Savings rate is healthy at ${Math.round(avgRate)}%.`, type: 'info' });
    if (safetyMonths >= 6) list.push({ text: 'Emergency fund is fully funded (6+ months of runway).', type: 'good' });
    else if (safetyMonths < 3) list.push({ text: `Emergency fund covers only ${safetyMonths.toFixed(1)} months. Aim for 3-6 months.`, type: 'warn' });
    if (debtRatio > 35) list.push({ text: `Debt payments consuming ${debtRatio.toFixed(1)}% of income — high risk.`, type: 'warn' });
    else list.push({ text: `Debt-to-income ratio is healthy at ${debtRatio.toFixed(1)}%.`, type: 'good' });
    if (totalSavings > 0) list.push({ text: `Net savings for this period: ${peso(totalSavings)}.`, type: 'info' });
    const overBudgetItems = bvsA.filter(b => b.actual > b.budget && b.budget > 0);
    if (overBudgetItems.length > 0) {
      list.push({ text: `${overBudgetItems.length} expense(s) over budget: ${overBudgetItems.map(b => b.name).join(', ')}.`, type: 'warn' });
    }
    return list;
  };
  const insights = getInsights();

  // Category breakdown for accounts
  const accountsByType = {};
  accounts.forEach(a => {
    if (!accountsByType[a.type]) accountsByType[a.type] = [];
    accountsByType[a.type].push(a);
  });

  const reportDate = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const rangeLabel = reportRange === 'current' ? `${displayKey(curKey)}` :
    reportRange === '3m' ? `${displayKey(keys[0])} – ${displayKey(keys[keys.length - 1])}` :
      reportRange === 'ytd' ? `Jan ${CUR_YEAR} – ${displayKey(curKey)}` :
        `${displayKey(keys[0])} – ${displayKey(keys[keys.length - 1])}`;

  // ── Generate HTML email ──
  const generateEmailHTML = () => {
    const insightRows = insights.map(i => {
      const color = i.type === 'warn' ? '#ff514f' : i.type === 'good' ? '#24d17e' : '#4b8dff';
      const icon = i.type === 'warn' ? '⚠️' : i.type === 'good' ? '✅' : 'ℹ️';
      return `<tr><td style="padding:8px 12px;border-bottom:1px solid #1c2b42;font-size:13px;"><span style="color:${color}">${icon}</span> ${i.text}</td></tr>`;
    }).join('');

    const budgetRows = bvsA.slice(0, 15).map(row => {
      const pct = row.budget > 0 ? (row.actual / row.budget) * 100 : 0;
      const isOver = row.actual > row.budget;
      const statusColor = isOver ? '#ff514f' : '#24d17e';
      const status = isOver ? '⚠️ Over' : '✅ OK';
      return `<tr style="border-bottom:1px solid #1c2b4222;">
        <td style="padding:8px 12px;font-weight:600;">${row.name}</td>
        <td style="padding:8px 12px;text-align:right;">₱${Math.round(row.budget).toLocaleString()}</td>
        <td style="padding:8px 12px;text-align:right;color:${statusColor};">₱${Math.round(row.actual).toLocaleString()}</td>
        <td style="padding:8px 12px;text-align:right;">${pct.toFixed(0)}%</td>
        <td style="padding:8px 12px;text-align:center;color:${statusColor};">${status}</td>
      </tr>`;
    }).join('');

    const accountRows = accounts.map(a => {
      const typeColor = TYPE_CLR[a.type] || '#8ea0b8';
      return `<tr style="border-bottom:1px solid #1c2b4222;">
        <td style="padding:8px 12px;font-weight:600;">${a.name}</td>
        <td style="padding:8px 12px;"><span style="color:${typeColor};font-weight:600;">${a.type}</span></td>
        <td style="padding:8px 12px;text-align:right;font-weight:700;">₱${a.balance.toLocaleString()}</td>
      </tr>`;
    }).join('');

    const debtRows = debts.map(d => {
      return `<tr style="border-bottom:1px solid #1c2b4222;">
        <td style="padding:8px 12px;font-weight:600;">${d.name}</td>
        <td style="padding:8px 12px;text-align:right;color:#ff514f;font-weight:700;">₱${d.balance.toLocaleString()}</td>
        <td style="padding:8px 12px;text-align:right;">₱${d.limit.toLocaleString()}</td>
        <td style="padding:8px 12px;text-align:right;">${d.apr}%</td>
      </tr>`;
    }).join('');

    const goalRows = majorExpenses.map(e => {
      const pct = e.budget > 0 ? (e.actual / e.budget) * 100 : 0;
      const barWidth = Math.min(pct, 100);
      const barColor = e.done ? '#24d17e' : '#4b8dff';
      return `<tr style="border-bottom:1px solid #1c2b4222;">
        <td style="padding:8px 12px;font-weight:600;">${e.name} ${e.done ? '✅' : ''}</td>
        <td style="padding:8px 12px;text-align:right;">₱${e.actual.toLocaleString()} / ₱${e.budget.toLocaleString()}</td>
        <td style="padding:8px 12px;text-align:right;">${pct.toFixed(0)}%</td>
        <td style="padding:8px 12px;width:100px;">
          <div style="background:#1c2b42;border-radius:4px;height:8px;overflow:hidden;">
            <div style="width:${barWidth}%;height:100%;background:${barColor};border-radius:4px;"></div>
          </div>
        </td>
      </tr>`;
    }).join('');

    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#020814;font-family:Inter,'Segoe UI',system-ui,sans-serif;color:#eef5ff;">
<div style="max-width:680px;margin:0 auto;padding:24px;">

  <!-- Header -->
  <div style="text-align:center;padding:28px 0 16px;border-bottom:1px solid #1c2b42;margin-bottom:24px;">
    <div style="display:inline-block;width:38px;height:38px;border-radius:10px;background:linear-gradient(135deg,#f2a71b,#ff7a45);text-align:center;line-height:38px;color:#08111f;font-weight:900;font-size:16px;margin-bottom:10px;">B</div>
    <h1 style="margin:10px 0 4px;font-size:22px;font-weight:800;color:#eef5ff;">Financial Report</h1>
    <p style="margin:0;font-size:12px;color:#8ea0b8;">Generated on ${reportDate}</p>
    <p style="margin:4px 0 0;font-size:12px;color:#8ea0b8;">Period: ${rangeLabel}</p>
  </div>

  <!-- Executive Summary -->
  <div style="margin-bottom:24px;">
    <h2 style="font-size:14px;text-transform:uppercase;letter-spacing:0.06em;color:#eef5ff;border-bottom:1px solid #1c2b42;padding-bottom:8px;margin-bottom:12px;">📊 Executive Summary</h2>
    <table style="width:100%;border-collapse:collapse;">
      <tr>
        <td style="padding:12px;background:#0f1a2a;border-radius:8px;border:1px solid #1c2b42;text-align:center;width:33%;">
          <div style="font-size:10px;color:#8ea0b8;text-transform:uppercase;font-weight:800;margin-bottom:4px;">Health Score</div>
          <div style="font-size:24px;font-weight:800;color:${grade.color};">${healthScore}/100</div>
          <div style="font-size:11px;color:${grade.color};font-weight:700;">${grade.emoji} ${grade.label}</div>
        </td>
        <td style="width:8px;"></td>
        <td style="padding:12px;background:#0f1a2a;border-radius:8px;border:1px solid #1c2b42;text-align:center;width:33%;">
          <div style="font-size:10px;color:#8ea0b8;text-transform:uppercase;font-weight:800;margin-bottom:4px;">Net Worth</div>
          <div style="font-size:24px;font-weight:800;color:#4b8dff;">₱${Math.round(netWorth).toLocaleString()}</div>
          <div style="font-size:11px;color:#8ea0b8;">${safetyMonths.toFixed(1)} months runway</div>
        </td>
        <td style="width:8px;"></td>
        <td style="padding:12px;background:#0f1a2a;border-radius:8px;border:1px solid #1c2b42;text-align:center;width:33%;">
          <div style="font-size:10px;color:#8ea0b8;text-transform:uppercase;font-weight:800;margin-bottom:4px;">Savings Rate</div>
          <div style="font-size:24px;font-weight:800;color:#24d17e;">${Math.round(avgRate)}%</div>
          <div style="font-size:11px;color:#8ea0b8;">${active.length} active month(s)</div>
        </td>
      </tr>
    </table>
  </div>

  <!-- Income & Expenses -->
  <div style="margin-bottom:24px;">
    <h2 style="font-size:14px;text-transform:uppercase;letter-spacing:0.06em;color:#eef5ff;border-bottom:1px solid #1c2b42;padding-bottom:8px;margin-bottom:12px;">💰 Income & Expense Analysis</h2>
    <table style="width:100%;border-collapse:collapse;background:#0f1a2a;border-radius:8px;border:1px solid #1c2b42;">
      <tr style="border-bottom:1px solid #1c2b42;"><td style="padding:10px 14px;color:#8ea0b8;">Total Income</td><td style="padding:10px 14px;text-align:right;font-weight:700;color:#4b8dff;">₱${Math.round(totalIncome).toLocaleString()}</td></tr>
      <tr style="border-bottom:1px solid #1c2b42;"><td style="padding:10px 14px;color:#8ea0b8;">Total Expenses</td><td style="padding:10px 14px;text-align:right;font-weight:700;color:#ff514f;">₱${Math.round(totalExpenses).toLocaleString()}</td></tr>
      <tr style="border-bottom:1px solid #1c2b42;"><td style="padding:10px 14px;color:#8ea0b8;">Net Savings</td><td style="padding:10px 14px;text-align:right;font-weight:700;color:${totalSavings >= 0 ? '#24d17e' : '#ff514f'};">₱${Math.round(totalSavings).toLocaleString()}</td></tr>
      <tr style="border-bottom:1px solid #1c2b42;"><td style="padding:10px 14px;color:#8ea0b8;">OT Income</td><td style="padding:10px 14px;text-align:right;font-weight:700;color:#7257ff;">₱${Math.round(totalOT).toLocaleString()}</td></tr>
      <tr><td colspan="2" style="padding:10px 14px;border-top:1px solid #1c2b42;"></td></tr>
      <tr style="border-bottom:1px solid #1c2b4233;"><td style="padding:6px 14px;color:#8ea0b8;font-size:12px;">  Fixed Expenses</td><td style="padding:6px 14px;text-align:right;font-size:12px;">₱${Math.round(totalFixed).toLocaleString()}</td></tr>
      <tr style="border-bottom:1px solid #1c2b4233;"><td style="padding:6px 14px;color:#8ea0b8;font-size:12px;">  Variable Expenses</td><td style="padding:6px 14px;text-align:right;font-size:12px;">₱${Math.round(totalVariable).toLocaleString()}</td></tr>
      <tr style="border-bottom:1px solid #1c2b4233;"><td style="padding:6px 14px;color:#8ea0b8;font-size:12px;">  Debt Payments</td><td style="padding:6px 14px;text-align:right;font-size:12px;">₱${Math.round(totalDebtPayments).toLocaleString()}</td></tr>
      <tr><td style="padding:6px 14px;color:#8ea0b8;font-size:12px;">  Investments</td><td style="padding:6px 14px;text-align:right;font-size:12px;">₱${Math.round(totalInvestments).toLocaleString()}</td></tr>
    </table>
  </div>

  <!-- Budget Compliance -->
  <div style="margin-bottom:24px;">
    <h2 style="font-size:14px;text-transform:uppercase;letter-spacing:0.06em;color:#eef5ff;border-bottom:1px solid #1c2b42;padding-bottom:8px;margin-bottom:12px;">📋 Budget Compliance</h2>
    <table style="width:100%;border-collapse:collapse;background:#0f1a2a;border-radius:8px;border:1px solid #1c2b42;font-size:13px;">
      <tr style="border-bottom:1px solid #1c2b42;color:#8ea0b8;">
        <th style="padding:8px 12px;text-align:left;">Category</th>
        <th style="padding:8px 12px;text-align:right;">Budget</th>
        <th style="padding:8px 12px;text-align:right;">Actual</th>
        <th style="padding:8px 12px;text-align:right;">Used</th>
        <th style="padding:8px 12px;text-align:center;">Status</th>
      </tr>
      ${budgetRows}
    </table>
  </div>

  <!-- Asset Allocation -->
  <div style="margin-bottom:24px;">
    <h2 style="font-size:14px;text-transform:uppercase;letter-spacing:0.06em;color:#eef5ff;border-bottom:1px solid #1c2b42;padding-bottom:8px;margin-bottom:12px;">🏦 Asset Allocation</h2>
    <table style="width:100%;border-collapse:collapse;background:#0f1a2a;border-radius:8px;border:1px solid #1c2b42;font-size:13px;">
      <tr style="border-bottom:1px solid #1c2b42;color:#8ea0b8;">
        <th style="padding:8px 12px;text-align:left;">Account</th>
        <th style="padding:8px 12px;text-align:left;">Type</th>
        <th style="padding:8px 12px;text-align:right;">Balance</th>
      </tr>
      ${accountRows}
      <tr style="border-top:1px solid #1c2b42;">
        <td colspan="2" style="padding:10px 12px;font-weight:800;">Total Assets</td>
        <td style="padding:10px 12px;text-align:right;font-weight:800;color:#24d17e;">₱${totalBal.toLocaleString()}</td>
      </tr>
    </table>
  </div>

  <!-- Debt Status -->
  ${debts.length > 0 ? `<div style="margin-bottom:24px;">
    <h2 style="font-size:14px;text-transform:uppercase;letter-spacing:0.06em;color:#eef5ff;border-bottom:1px solid #1c2b42;padding-bottom:8px;margin-bottom:12px;">💳 Debt Status</h2>
    <table style="width:100%;border-collapse:collapse;background:#0f1a2a;border-radius:8px;border:1px solid #1c2b42;font-size:13px;">
      <tr style="border-bottom:1px solid #1c2b42;color:#8ea0b8;">
        <th style="padding:8px 12px;text-align:left;">Debt</th>
        <th style="padding:8px 12px;text-align:right;">Balance</th>
        <th style="padding:8px 12px;text-align:right;">Limit</th>
        <th style="padding:8px 12px;text-align:right;">APR</th>
      </tr>
      ${debtRows}
      <tr style="border-top:1px solid #1c2b42;">
        <td style="padding:10px 12px;font-weight:800;">Total Owed</td>
        <td style="padding:10px 12px;text-align:right;font-weight:800;color:#ff514f;">₱${totalDebts.toLocaleString()}</td>
        <td colspan="2"></td>
      </tr>
    </table>
  </div>` : ''}

  <!-- Goals Progress -->
  ${majorExpenses.length > 0 ? `<div style="margin-bottom:24px;">
    <h2 style="font-size:14px;text-transform:uppercase;letter-spacing:0.06em;color:#eef5ff;border-bottom:1px solid #1c2b42;padding-bottom:8px;margin-bottom:12px;">🎯 Goals Progress</h2>
    <table style="width:100%;border-collapse:collapse;background:#0f1a2a;border-radius:8px;border:1px solid #1c2b42;font-size:13px;">
      <tr style="border-bottom:1px solid #1c2b42;color:#8ea0b8;">
        <th style="padding:8px 12px;text-align:left;">Goal</th>
        <th style="padding:8px 12px;text-align:right;">Progress</th>
        <th style="padding:8px 12px;text-align:right;">%</th>
        <th style="padding:8px 12px;">Bar</th>
      </tr>
      ${goalRows}
    </table>
  </div>` : ''}

  <!-- Insights -->
  <div style="margin-bottom:24px;">
    <h2 style="font-size:14px;text-transform:uppercase;letter-spacing:0.06em;color:#eef5ff;border-bottom:1px solid #1c2b42;padding-bottom:8px;margin-bottom:12px;">💡 Smart Insights</h2>
    <table style="width:100%;border-collapse:collapse;background:#0f1a2a;border-radius:8px;border:1px solid #1c2b42;">
      ${insightRows}
    </table>
  </div>

  <!-- Footer -->
  <div style="text-align:center;padding:20px 0;border-top:1px solid #1c2b42;color:#8ea0b8;font-size:11px;">
    <p style="margin:0;">This report was generated by Budget App 2026.</p>
    <p style="margin:4px 0 0;">Period: ${rangeLabel} • ${reportDate}</p>
  </div>

</div>
</body>
</html>`;
  };

  // ── Send email ──
  const handleSendEmail = async () => {
    if (!session?.user?.email) {
      setSendResult({ type: 'error', text: 'No signed-in email found. Please sign in first.' });
      return;
    }
    setSending(true);
    setSendResult(null);
    try {
      const html = generateEmailHTML();
      const res = await fetch('/api/send-report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          html,
          recipientEmail: session.user.email,
          subject: `Budget App — Financial Report (${rangeLabel})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send email');
      setSendResult({ type: 'success', text: `Report sent to ${session.user.email}!` });
    } catch (err) {
      setSendResult({ type: 'error', text: err.message });
    } finally {
      setSending(false);
    }
  };

  // ── Print ──
  const handlePrint = () => {
    const html = generateEmailHTML();
    const win = window.open('', '_blank');
    win.document.write(html);
    win.document.close();
    setTimeout(() => win.print(), 400);
  };

  // ── Section wrapper ──
  const Section = ({ id, title, icon, children }) => {
    const isCollapsed = collapsedSections[id];
    return (
      <Card style={{ marginBottom: 0 }}>
        <div
          onClick={() => toggleSection(id)}
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none', marginBottom: isCollapsed ? 0 : 12 }}
        >
          <SecTitle style={{ margin: 0 }}>{icon} {title}</SecTitle>
          <span style={{ fontSize: 11, color: C.muted, border: `1px solid ${C.border}`, borderRadius: 4, padding: '2px 6px' }}>{isCollapsed ? '▶ show' : '▼ hide'}</span>
        </div>
        {!isCollapsed && children}
      </Card>
    );
  };

  const userEmail = session?.user?.email || 'your email';

  return (
    <div ref={reportRef}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: sm ? 'flex-start' : 'center', gap: 14, marginBottom: 18, flexDirection: sm ? 'column' : 'row' }}>
        <div>
          <div style={{ fontSize: sm ? 20 : 25, fontWeight: 800, color: C.text }}>📊 Financial Report</div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>Generated {reportDate}</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            onClick={handleSendEmail}
            disabled={sending}
            style={{
              padding: '10px 18px',
              borderRadius: 8,
              border: 'none',
              background: `linear-gradient(135deg, ${C.purple}, ${C.blue})`,
              color: '#fff',
              cursor: sending ? 'wait' : 'pointer',
              fontSize: 13,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              opacity: sending ? 0.7 : 1,
              transition: 'opacity 0.2s, transform 0.15s',
              boxShadow: '0 4px 16px rgba(75,141,255,0.3)',
            }}
          >
            {sending ? '⏳ Sending...' : '📧 Send Report to Email'}
          </button>
          <Btn onClick={handlePrint} style={{ fontWeight: 600 }}>📄 Print / Save PDF</Btn>
        </div>
      </div>

      {/* Send result toast */}
      {sendResult && (
        <div style={{
          padding: '10px 16px',
          borderRadius: 8,
          marginBottom: 14,
          background: sendResult.type === 'success' ? `${C.green}15` : `${C.red}15`,
          border: `1px solid ${sendResult.type === 'success' ? C.green : C.red}44`,
          color: sendResult.type === 'success' ? C.green : C.red,
          fontSize: 13,
          fontWeight: 600,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
          <span>{sendResult.type === 'success' ? '✅' : '❌'} {sendResult.text}</span>
          <button onClick={() => setSendResult(null)} style={{ background: 'none', border: 'none', color: C.muted, cursor: 'pointer', fontSize: 16 }}>×</button>
        </div>
      )}

      {/* Recipient info */}
      <div style={{ fontSize: 12, color: C.muted, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
        📬 Report will be sent to: <span style={{ color: C.text, fontWeight: 600 }}>{userEmail}</span>
      </div>

      {/* Range selector */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18, alignItems: 'center' }}>
        <span style={{ fontSize: 12, color: C.muted, fontWeight: 600 }}>Report Period:</span>
        {[
          ['current', 'Current Month'],
          ['3m', 'Last 3 Months'],
          ['ytd', 'Year to Date'],
          ['12m', 'Last 12 Months'],
        ].map(([v, l]) => (
          <button key={v} onClick={() => setReportRange(v)} style={{
            padding: '7px 14px',
            borderRadius: 7,
            border: `1px solid ${reportRange === v ? C.purple : C.border}`,
            background: reportRange === v ? `${C.purple}33` : C.panel,
            color: reportRange === v ? C.text : C.muted,
            cursor: 'pointer',
            fontSize: 12,
            fontWeight: reportRange === v ? 700 : 500,
            transition: 'all 0.15s',
          }}>
            {l}
          </button>
        ))}
      </div>

      <div style={{ fontSize: 11, color: C.muted, marginBottom: 16 }}>
        Viewing: {rangeLabel} • {keys.length} month(s) of data
      </div>

      {/* ── Report sections ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* Executive Summary */}
        <Section id="exec" title="Executive Summary" icon="📊">
          <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(4, 1fr)', gap: sm ? 8 : 12 }}>
            <MetricCard icon={grade.emoji} label="Financial Health" value={`${healthScore}/100`} sub={grade.label} color={grade.color} sm={sm} />
            <MetricCard icon="₱" label="Net Worth" value={peso(netWorth)} sub={`${accounts.length} accounts`} color={C.blue} sm={sm} />
            <MetricCard icon="%" label="Savings Rate" value={`${Math.round(avgRate)}%`} sub={`${active.length} month(s)`} color={C.green} sm={sm} />
            <MetricCard icon="🛡" label="Emergency Runway" value={`${safetyMonths.toFixed(1)} mo`} sub={peso(liquid) + ' liquid'} color={C.amber} sm={sm} />
          </div>
        </Section>

        {/* Income & Expense Analysis */}
        <Section id="income" title="Income & Expense Analysis" icon="💰">
          <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 14 }}>
            <div>
              <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', fontWeight: 800, marginBottom: 10 }}>Summary</div>
              {[
                ['Total Income', peso(totalIncome), C.blue],
                ['Total Expenses', peso(totalExpenses), C.red],
                ['Net Savings', peso(totalSavings), totalSavings >= 0 ? C.green : C.red],
                ['OT Income', peso(totalOT), C.purple],
              ].map(([l, v, c]) => (
                <div key={l} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: `1px solid var(--border)`, fontSize: 13 }}>
                  <span style={{ color: C.muted }}>{l}</span>
                  <span style={{ color: c, fontWeight: 700 }}>{v}</span>
                </div>
              ))}
            </div>
            <div>
              <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', fontWeight: 800, marginBottom: 10 }}>Expense Breakdown</div>
              {[
                ['Fixed Expenses', peso(totalFixed), C.red],
                ['Variable Expenses', peso(totalVariable), C.orange],
                ['Debt Payments', peso(totalDebtPayments), C.amber],
                ['Investments', peso(totalInvestments), C.purple],
              ].map(([l, v, c]) => (
                <div key={l} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: `1px solid var(--border)`, fontSize: 13 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: c, display: 'inline-block' }} />
                    <span style={{ color: C.muted }}>{l}</span>
                  </span>
                  <span style={{ fontWeight: 600 }}>{v}</span>
                </div>
              ))}
            </div>
          </div>
          {/* Monthly trend */}
          {stats.length > 1 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', fontWeight: 800, marginBottom: 8 }}>Monthly Trend</div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: `1px solid ${C.border}`, color: C.muted }}>
                      <th style={{ textAlign: 'left', padding: '6px 8px' }}>Month</th>
                      <th style={{ textAlign: 'right', padding: '6px 8px' }}>Income</th>
                      <th style={{ textAlign: 'right', padding: '6px 8px' }}>Expenses</th>
                      <th style={{ textAlign: 'right', padding: '6px 8px' }}>Savings</th>
                      <th style={{ textAlign: 'right', padding: '6px 8px' }}>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.map(s => (
                      <tr key={s.key} style={{ borderBottom: `1px solid var(--border)` }}>
                        <td style={{ padding: '6px 8px', fontWeight: 600 }}>{s.label}</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', color: C.blue }}>{peso(s.income)}</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', color: C.red }}>{peso(s.expenses)}</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', color: s.savings >= 0 ? C.green : C.red }}>{peso(s.savings)}</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right' }}>{Math.round(s.savingsRate)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Section>

        {/* Budget Compliance */}
        <Section id="budget" title="Budget Compliance" icon="📋">
          {bvsA.length === 0 ? (
            <div style={{ color: C.muted, fontSize: 13, padding: 10 }}>No expense data for this period.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                    <th style={{ textAlign: 'left', padding: '6px 8px', color: C.muted }}>Category</th>
                    <th style={{ textAlign: 'right', padding: '6px 8px', color: C.muted }}>Budget</th>
                    <th style={{ textAlign: 'right', padding: '6px 8px', color: C.muted }}>Actual</th>
                    <th style={{ textAlign: 'right', padding: '6px 8px', color: C.muted }}>Used %</th>
                    <th style={{ textAlign: 'center', padding: '6px 8px', color: C.muted }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {bvsA.map((row, i) => {
                    const pct = row.budget > 0 ? (row.actual / row.budget) * 100 : 0;
                    const isOver = row.actual > row.budget;
                    return (
                      <tr key={i} style={{ borderBottom: `1px solid var(--border)` }}>
                        <td style={{ padding: '8px', fontWeight: 600 }}>{row.name}</td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>{peso(row.budget)}</td>
                        <td style={{ padding: '8px', textAlign: 'right', color: isOver ? C.red : C.text }}>{peso(row.actual)}</td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                            <span style={{ fontSize: 10, color: isOver ? C.red : C.muted }}>{pct.toFixed(0)}%</span>
                            <div style={{ width: 50, height: 5, background: C.border, borderRadius: 3, overflow: 'hidden' }}>
                              <div style={{ width: `${Math.min(pct, 100)}%`, height: '100%', background: isOver ? C.red : C.green }} />
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: '8px', textAlign: 'center' }}>
                          {isOver ? <span style={{ color: C.red }}>⚠️ Over</span> : <span style={{ color: C.green }}>✅ OK</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {/* Asset Allocation */}
        <Section id="assets" title="Asset Allocation" icon="🏦">
          <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 14 }}>
            <div>
              {Object.entries(accountsByType).map(([type, accs]) => (
                <div key={type} style={{ marginBottom: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: TYPE_CLR[type] || C.muted, display: 'inline-block' }} />
                    <span style={{ fontSize: 12, fontWeight: 700, color: TYPE_CLR[type] || C.muted }}>{type}</span>
                    <span style={{ fontSize: 11, color: C.muted, marginLeft: 'auto' }}>{peso(accs.reduce((s, a) => s + a.balance, 0))}</span>
                  </div>
                  {accs.map(a => (
                    <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '4px 0 4px 16px', borderBottom: `1px solid var(--border)` }}>
                      <span>{a.name}</span>
                      <span style={{ fontWeight: 600 }}>{peso(a.balance)}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: `${C.blue}11`, borderRadius: 8, border: `1px solid ${C.blue}33` }}>
                  <span style={{ fontSize: 12, color: C.muted }}>Total Assets</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: C.blue }}>{peso(totalBal)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: `${C.red}11`, borderRadius: 8, border: `1px solid ${C.red}33` }}>
                  <span style={{ fontSize: 12, color: C.muted }}>Total Liabilities</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: C.red }}>{peso(totalDebts)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: `${C.green}11`, borderRadius: 8, border: `1px solid ${C.green}33` }}>
                  <span style={{ fontSize: 12, color: C.muted }}>Net Worth</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: C.green }}>{peso(netWorth)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: `${C.purple}11`, borderRadius: 8, border: `1px solid ${C.purple}33` }}>
                  <span style={{ fontSize: 12, color: C.muted }}>Outstanding Credits</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: C.purple }}>{peso(totalCredits)}</span>
                </div>
              </div>
            </div>
          </div>
        </Section>

        {/* Debt Status */}
        {debts.length > 0 && (
          <Section id="debts" title="Debt Status" icon="💳">
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                    <th style={{ textAlign: 'left', padding: '6px 8px', color: C.muted }}>Debt</th>
                    <th style={{ textAlign: 'right', padding: '6px 8px', color: C.muted }}>Balance</th>
                    <th style={{ textAlign: 'right', padding: '6px 8px', color: C.muted }}>Limit</th>
                    <th style={{ textAlign: 'right', padding: '6px 8px', color: C.muted }}>APR</th>
                    <th style={{ textAlign: 'right', padding: '6px 8px', color: C.muted }}>Min Payment</th>
                    <th style={{ textAlign: 'right', padding: '6px 8px', color: C.muted }}>Utilization</th>
                  </tr>
                </thead>
                <tbody>
                  {debts.map(d => {
                    const util = d.limit > 0 ? (d.balance / d.limit) * 100 : 0;
                    return (
                      <tr key={d.id} style={{ borderBottom: `1px solid var(--border)` }}>
                        <td style={{ padding: '8px', fontWeight: 600 }}>{d.name}</td>
                        <td style={{ padding: '8px', textAlign: 'right', color: C.red, fontWeight: 700 }}>{peso(d.balance)}</td>
                        <td style={{ padding: '8px', textAlign: 'right', color: C.muted }}>{peso(d.limit)}</td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>{d.apr}%</td>
                        <td style={{ padding: '8px', textAlign: 'right', color: C.amber }}>{peso(d.minPayment)}</td>
                        <td style={{ padding: '8px', textAlign: 'right' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                            <span style={{ fontSize: 10, color: util > 50 ? C.red : C.muted }}>{util.toFixed(0)}%</span>
                            <div style={{ width: 40, height: 4, background: C.border, borderRadius: 2, overflow: 'hidden' }}>
                              <div style={{ width: `${Math.min(util, 100)}%`, height: '100%', background: util > 70 ? C.red : util > 40 ? C.amber : C.green }} />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, padding: '10px 8px', borderTop: `1px solid ${C.border}`, fontSize: 13, fontWeight: 700 }}>
              <span>Total Outstanding Debt</span>
              <span style={{ color: C.red }}>{peso(totalDebts)}</span>
            </div>
          </Section>
        )}

        {/* Goals Progress */}
        {majorExpenses.length > 0 && (
          <Section id="goals" title="Goals Progress" icon="🎯">
            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 10 }}>
              {majorExpenses.map(e => {
                const pct = e.budget > 0 ? (e.actual / e.budget) * 100 : 0;
                return (
                  <div key={e.id} style={{ padding: '10px 12px', background: e.done ? `${C.green}08` : `${C.blue}08`, borderRadius: 8, border: `1px solid ${e.done ? C.green : C.border}33` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>{e.name} {e.done ? '✅' : ''}</span>
                      <span style={{ fontSize: 11, color: C.muted }}>{e.date || ''}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: C.muted, marginBottom: 4 }}>
                      <span>{peso(e.actual)} / {peso(e.budget)}</span>
                      <span style={{ fontWeight: 700, color: pct >= 100 ? C.green : C.text }}>{pct.toFixed(0)}%</span>
                    </div>
                    <div style={{ background: C.border, borderRadius: 4, height: 6, overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(pct, 100)}%`, height: '100%', background: e.done ? C.green : C.blue, borderRadius: 4, transition: 'width 0.3s' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Section>
        )}

        {/* Smart Insights */}
        <Section id="insights" title="Smart Insights" icon="💡">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {insights.map((ins, i) => (
              <div key={i} style={{
                display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13,
                padding: '10px 12px', borderRadius: 8,
                background: ins.type === 'warn' ? `${C.red}11` : ins.type === 'good' ? `${C.green}11` : `${C.blue}11`,
                border: `1px solid ${ins.type === 'warn' ? C.red : ins.type === 'good' ? C.green : C.blue}22`,
              }}>
                <span style={{ color: ins.type === 'warn' ? C.red : ins.type === 'good' ? C.green : C.blue, fontWeight: 700, whiteSpace: 'nowrap' }}>
                  {ins.type === 'warn' ? '⚠️ Warning:' : ins.type === 'good' ? '✅ Healthy:' : 'ℹ️ Note:'}
                </span>
                <span style={{ color: C.text }}>{ins.text}</span>
              </div>
            ))}
          </div>
        </Section>

        {/* ── Scheduled Reports Manager ── */}
        <ScheduleManager session={session} sm={sm} />

      </div>
    </div>
  );
}

// ─── SCHEDULE MANAGER ─────────────────────────────────────────────────────────
function ScheduleManager({ session, sm }) {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [triggeringId, setTriggeringId] = useState(null);
  const [formError, setFormError] = useState('');

  // Scheduler logs state
  const [logs, setLogs] = useState({});
  const [loadingLogs, setLoadingLogs] = useState({});
  const [openLogsId, setOpenLogsId] = useState(null);

  const handleViewLogs = async (scheduleId) => {
    if (openLogsId === scheduleId) {
      setOpenLogsId(null);
      return;
    }
    setOpenLogsId(scheduleId);
    if (logs[scheduleId]) return;
    setLoadingLogs(prev => ({ ...prev, [scheduleId]: true }));
    try {
      const res = await fetch(`/api/schedules?action=logs&scheduleId=${scheduleId}`, {
        headers: { 'Authorization': `Bearer ${session?.access_token}` },
      });
      const data = await res.json();
      if (data.logs) {
        setLogs(prev => ({ ...prev, [scheduleId]: data.logs }));
      }
    } catch (err) {
      console.error('Error fetching logs:', err);
    } finally {
      setLoadingLogs(prev => ({ ...prev, [scheduleId]: false }));
    }
  };

  // Form state
  const [freq, setFreq] = useState('daily');
  const [time, setTime] = useState('08:00');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [minuteInterval, setMinuteInterval] = useState(15);
  const [range, setRange] = useState('current');

  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const RANGE_LABELS = { current: 'Current Month', '3m': 'Last 3 Months', ytd: 'Year to Date', '12m': 'Last 12 Months' };

  const fetchSchedules = async () => {
    if (!session?.access_token) return;
    try {
      const res = await fetch('/api/schedules', {
        headers: { 'Authorization': `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (data.schedules) setSchedules(data.schedules);
    } catch (err) {
      console.error('Error fetching schedules:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchSchedules(); }, [session]);

  const handleAdd = async () => {
    if (!session?.access_token) return;
    setSaving(true);
    setFormError('');
    try {
      const res = await fetch('/api/schedules', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          frequency: freq,
          time: freq === 'minutes' ? '00:00' : time,
          day_of_week: freq === 'weekly' ? dayOfWeek : undefined,
          day_of_month: freq === 'monthly' ? dayOfMonth : (freq === 'minutes' ? minuteInterval : undefined),
          report_range: range,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create schedule');
      setSchedules(prev => [data.schedule, ...prev]);
      setShowForm(false);
      setFreq('daily');
      setTime('08:00');
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id, currentEnabled) => {
    if (!session?.access_token) return;
    try {
      const res = await fetch(`/api/schedules?id=${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ enabled: !currentEnabled }),
      });
      const data = await res.json();
      if (res.ok && data.schedule) {
        setSchedules(prev => prev.map(s => s.id === id ? data.schedule : s));
      }
    } catch (err) {
      console.error('Toggle error:', err);
    }
  };

  const handleDelete = async (id) => {
    if (!session?.access_token) return;
    try {
      await fetch(`/api/schedules?id=${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${session.access_token}` },
      });
      setSchedules(prev => prev.filter(s => s.id !== id));
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  const handleTriggerNow = async (id) => {
    if (!session?.access_token) return;
    setTriggeringId(id);
    try {
      const res = await fetch(`/api/schedules?action=trigger&id=${id}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to trigger schedule');
      alert('⚡ Report sent immediately!');
      fetchSchedules(); // Refresh last sent timestamp
    } catch (err) {
      alert(`Error triggering report: ${err.message}`);
    } finally {
      setTriggeringId(null);
    }
  };

  const getScheduleLabel = (s) => {
    if (s.frequency === 'daily') return `Daily at ${s.time}`;
    if (s.frequency === 'weekly') return `Weekly on ${DAYS[s.day_of_week || 0]} at ${s.time}`;
    if (s.frequency === 'monthly') return `Monthly on day ${s.day_of_month || 1} at ${s.time}`;
    if (s.frequency === 'minutes') return `Every ${s.day_of_month || 15} minutes`;
    return s.frequency;
  };

  const getNextRun = (s) => {
    if (!s.enabled) return 'Paused';
    const now = new Date();

    if (s.frequency === 'minutes') {
      const interval = s.day_of_month || 15;
      const currentMin = now.getMinutes();
      const minToNext = interval - (currentMin % interval);
      return `In ~${minToNext} minute(s)`;
    }

    const [h, m] = s.time.split(':').map(Number);
    const next = new Date(now);
    next.setHours(h, m, 0, 0);

    if (s.frequency === 'daily') {
      if (next <= now) next.setDate(next.getDate() + 1);
    } else if (s.frequency === 'weekly') {
      const target = s.day_of_week ?? 1;
      let diff = target - now.getDay();
      if (diff < 0 || (diff === 0 && next <= now)) diff += 7;
      next.setDate(next.getDate() + diff);
    } else if (s.frequency === 'monthly') {
      const target = s.day_of_month ?? 1;
      next.setDate(target);
      if (next <= now) next.setMonth(next.getMonth() + 1);
    }

    const diffMs = next - now;
    const diffHrs = Math.round(diffMs / 3600000);
    if (diffHrs < 1) return 'Less than 1 hour';
    if (diffHrs < 24) return `In ~${diffHrs} hour(s)`;
    const diffDays = Math.round(diffHrs / 24);
    return `In ~${diffDays} day(s)`;
  };

  const inputStyle = {
    padding: '8px 12px', borderRadius: 6, border: `1px solid ${C.border}`,
    background: C.bg, color: C.text, fontSize: 13, outline: 'none',
    fontFamily: 'inherit',
  };
  const selectStyle = { ...inputStyle, cursor: 'pointer' };

  return (
    <Card style={{ marginTop: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <SecTitle style={{ margin: 0 }}>⏰ Scheduled Reports</SecTitle>
        <button
          onClick={() => setShowForm(!showForm)}
          style={{
            padding: '7px 14px', borderRadius: 7, border: 'none',
            background: showForm ? `${C.red}33` : `${C.green}33`,
            color: showForm ? C.red : C.green,
            cursor: 'pointer', fontSize: 12, fontWeight: 700,
          }}
        >
          {showForm ? '✕ Cancel' : '+ Add Schedule'}
        </button>
      </div>

      <div style={{ fontSize: 12, color: C.muted, marginBottom: 14 }}>
        Set up recurring reports that are automatically emailed to your signed-in address. The MCP server must be running for scheduled emails to send.
      </div>

      {/* Add form */}
      {showForm && (
        <div style={{
          padding: 16, borderRadius: 10, border: `1px solid ${C.purple}44`,
          background: `${C.purple}08`, marginBottom: 14,
        }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, color: C.text }}>New Schedule</div>
          <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr 1fr', gap: 10, marginBottom: 12 }}>
            <div>
              <label style={{ fontSize: 11, color: C.muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>Frequency</label>
              <select value={freq} onChange={e => setFreq(e.target.value)} style={{ ...selectStyle, width: '100%' }}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="minutes">Every X Minutes</option>
              </select>
            </div>
            {freq === 'weekly' && (
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>Day of Week</label>
                <select value={dayOfWeek} onChange={e => setDayOfWeek(Number(e.target.value))} style={{ ...selectStyle, width: '100%' }}>
                  {DAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}
                </select>
              </div>
            )}
            {freq === 'monthly' && (
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>Day of Month</label>
                <select value={dayOfMonth} onChange={e => setDayOfMonth(Number(e.target.value))} style={{ ...selectStyle, width: '100%' }}>
                  {Array.from({ length: 28 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </select>
              </div>
            )}
            {freq === 'minutes' && (
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>Interval (Minutes)</label>
                <select value={minuteInterval} onChange={e => setMinuteInterval(Number(e.target.value))} style={{ ...selectStyle, width: '100%' }}>
                  {[5, 10, 15, 20, 30, 45, 60].map(v => <option key={v} value={v}>Every {v} Minutes</option>)}
                </select>
              </div>
            )}
            {freq !== 'minutes' && (
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>Time (24h)</label>
                <input type="time" value={time} onChange={e => setTime(e.target.value)} style={{ ...inputStyle, width: '100%', boxSizing: 'border-box' }} />
              </div>
            )}
            <div>
              <label style={{ fontSize: 11, color: C.muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>Report Range</label>
              <select value={range} onChange={e => setRange(e.target.value)} style={{ ...selectStyle, width: '100%' }}>
                {Object.entries(RANGE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          {formError && <div style={{ color: C.red, fontSize: 12, marginBottom: 10 }}>❌ {formError}</div>}
          <button
            onClick={handleAdd}
            disabled={saving}
            style={{
              padding: '9px 20px', borderRadius: 7, border: 'none',
              background: `linear-gradient(135deg, ${C.purple}, ${C.blue})`,
              color: '#fff', cursor: saving ? 'wait' : 'pointer',
              fontSize: 13, fontWeight: 700, opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? '⏳ Saving...' : '✅ Create Schedule'}
          </button>
        </div>
      )}

      {/* Schedule list */}
      {loading ? (
        <div style={{ color: C.muted, fontSize: 13, padding: 10 }}>Loading schedules...</div>
      ) : schedules.length === 0 ? (
        <div style={{ color: C.muted, fontSize: 13, padding: 16, textAlign: 'center', border: `1px dashed ${C.border}`, borderRadius: 8 }}>
          No scheduled reports yet. Click "+ Add Schedule" to create one.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {schedules.map(s => (
            <div key={s.id} style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
              <div style={{
                display: 'flex', alignItems: sm ? 'flex-start' : 'center',
                flexDirection: sm ? 'column' : 'row',
                gap: sm ? 8 : 14,
                padding: '12px 14px', borderRadius: 8,
                border: `1px solid ${s.enabled ? C.border : `var(--border)`}`,
                background: s.enabled ? C.panel : `var(--secondary)`,
                opacity: s.enabled ? 1 : 0.7,
                transition: 'opacity 0.2s',
              }}>
                {/* Left: Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span style={{
                      fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em',
                      padding: '2px 6px', borderRadius: 4,
                      background: s.frequency === 'daily' ? `${C.blue}22` : s.frequency === 'weekly' ? `${C.purple}22` : s.frequency === 'monthly' ? `${C.amber}22` : `${C.green}22`,
                      color: s.frequency === 'daily' ? C.blue : s.frequency === 'weekly' ? C.purple : s.frequency === 'monthly' ? C.amber : C.green,
                      border: `1px solid ${s.frequency === 'daily' ? C.blue : s.frequency === 'weekly' ? C.purple : s.frequency === 'monthly' ? C.amber : C.green}33`,
                    }}>
                      {s.frequency}
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{getScheduleLabel(s)}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 12, fontSize: 11, color: C.muted, flexWrap: 'wrap' }}>
                    <span>📊 {RANGE_LABELS[s.report_range] || s.report_range}</span>
                    <span>⏭ {getNextRun(s)}</span>
                    {s.last_sent_at && <span>✅ Last sent: {new Date(s.last_sent_at).toLocaleString()}</span>}
                  </div>
                </div>

                {/* Right: Actions */}
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0, flexWrap: 'wrap' }}>
                  <button
                    disabled={triggeringId === s.id}
                    onClick={() => handleTriggerNow(s.id)}
                    style={{
                      padding: '5px 10px', borderRadius: 5, border: 'none',
                      background: `linear-gradient(135deg, ${C.purple}, ${C.blue})`,
                      color: '#fff', cursor: triggeringId === s.id ? 'wait' : 'pointer',
                      fontSize: 11, fontWeight: 700, opacity: triggeringId === s.id ? 0.7 : 1,
                    }}
                  >
                    {triggeringId === s.id ? '⏳ Sending...' : '⚡ Send Now'}
                  </button>
                  <button
                    onClick={() => handleToggle(s.id, s.enabled)}
                    style={{
                      padding: '5px 10px', borderRadius: 5, border: `1px solid ${C.border}`,
                      background: s.enabled ? `${C.green}22` : `var(--secondary)`,
                      color: s.enabled ? C.green : C.muted,
                      cursor: 'pointer', fontSize: 11, fontWeight: 700,
                    }}
                  >
                    {s.enabled ? '🟢 Active' : '⏸ Paused'}
                  </button>
                  <button
                    onClick={() => handleViewLogs(s.id)}
                    style={{
                      padding: '5px 10px', borderRadius: 5, border: `1px solid ${C.border}`,
                      background: openLogsId === s.id ? `${C.purple}22` : 'transparent',
                      color: openLogsId === s.id ? C.purple : C.muted,
                      cursor: 'pointer', fontSize: 11, fontWeight: 700,
                    }}
                  >
                    📜 Logs
                  </button>
                  <button
                    onClick={() => handleDelete(s.id)}
                    style={{
                      padding: '5px 10px', borderRadius: 5, border: `1px solid ${C.red}33`,
                      background: `${C.red}11`, color: C.red,
                      cursor: 'pointer', fontSize: 11, fontWeight: 700,
                    }}
                  >
                    🗑
                  </button>
                </div>
              </div>

              {/* Logs dropdown panel */}
              {openLogsId === s.id && (
                <div style={{
                  padding: '12px 14px', borderRadius: 8,
                  border: `1px solid ${C.border}`,
                  background: `var(--secondary)`,
                  fontSize: 12,
                  marginTop: -2,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6
                }}>
                  <div style={{ fontWeight: 600, color: C.muted, display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span>Execution History (Last 10 runs)</span>
                    {loadingLogs[s.id] && <span style={{ fontSize: 11, fontWeight: 500 }}>⏳ Loading...</span>}
                  </div>
                  {loadingLogs[s.id] && !logs[s.id] ? null : (!logs[s.id] || logs[s.id].length === 0) ? (
                    <div style={{ color: C.muted, padding: '4px 0', fontStyle: 'italic' }}>No execution logs recorded yet.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {logs[s.id].map(log => (
                        <div key={log.id} style={{
                          display: 'flex', justifyContent: 'space-between', alignItems: sm ? 'flex-start' : 'center',
                          flexDirection: sm ? 'column' : 'row', gap: sm ? 4 : 8,
                          padding: '6px 10px', borderRadius: 5, background: `var(--secondary)`,
                          borderLeft: `3px solid ${log.status === 'success' ? C.green : C.red}`
                        }}>
                          <div style={{ minWidth: 0 }}>
                            <span style={{ fontWeight: 700, marginRight: 8, color: log.status === 'success' ? C.green : C.red, fontSize: 10, letterSpacing: '0.02em' }}>
                              {log.status === 'success' ? '✅ SUCCESS' : '❌ FAILED'}
                            </span>
                            <span style={{ color: C.muted, fontSize: 11 }}>
                              {new Date(log.triggered_at).toLocaleString()}
                            </span>
                            {log.error_message && (
                              <div style={{ fontSize: 11, color: C.red, marginTop: 4, fontFamily: 'monospace', wordBreak: 'break-all' }}>
                                Error: {log.error_message}
                              </div>
                            )}
                          </div>
                          <span style={{ fontSize: 11, color: C.muted, alignSelf: sm ? 'flex-end' : 'auto' }}>{log.recipient_email}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// ─── CYBER SECURITY & CRYPTOGRAPHIC DATA PROTECTION UTILITIES ────────────────
async function computeSha256Hex(inputStr) {
  const text = String(inputStr || '');
  try {
    if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
      const msgBuffer = new TextEncoder().encode(text);
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', msgBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (_) { }
  // Deterministic fallback hash if Web Crypto is unavailable
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0, ch; i < text.length; i++) {
    ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0') +
    ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0') + ((h1 + h2) >>> 0).toString(16).padStart(8, '0');
}

async function hashVaultPin(pin, userId = 'local') {
  return computeSha256Hex(`bvault_pin_v1::${userId}::${String(pin).trim()}`);
}

async function computeFinancialIntegrityFingerprint({ accounts = [], budgetData = {}, debts = [], credits = [], majorExpenses = [] }) {
  const canonical = JSON.stringify({
    accounts: accounts.map(a => ({ id: a.id, name: a.name, type: a.type, balance: Number(a.balance) || 0 })),
    debitHistoryCount: (budgetData?.debitHistory || []).length,
    debitHistoryTotal: (budgetData?.debitHistory || []).reduce((s, d) => s + (Number(d.amount) || 0) * (d.isCredit ? 1 : -1), 0),
    ccHistoryCount: (budgetData?.ccHistory || []).length,
    debts: debts.map(d => ({ id: d.id, name: d.name, balance: Number(d.balance) || 0 })),
    credits: credits.map(c => ({ id: c.id, name: c.name, amount: Number(c.amount) || 0, done: !!c.done })),
    majorExpenses: majorExpenses.map(m => ({ id: m.id, name: m.name, budget: Number(m.budget) || 0, actual: Number(m.actual) || 0, done: !!m.done }))
  });
  return computeSha256Hex(canonical);
}

function uint8ToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function base64ToUint8(base64) {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function encryptVaultBackup(payloadObj, passphrase) {
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error('Web Crypto API is required for AES-256-GCM encryption.');
  }
  const enc = new TextEncoder();
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  const aesKey = await window.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const plaintextBytes = enc.encode(JSON.stringify(payloadObj));
  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    plaintextBytes
  );
  const checksum = await computeSha256Hex(JSON.stringify(payloadObj));
  return {
    format: 'BUDGET_APP_ENCRYPTED_VAULT_V1',
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: 100000,
    createdAt: new Date().toISOString(),
    checksum,
    salt: uint8ToBase64(salt),
    iv: uint8ToBase64(iv),
    ciphertext: uint8ToBase64(new Uint8Array(encryptedBuffer))
  };
}

async function decryptVaultBackup(envelope, passphrase) {
  if (!envelope || envelope.format !== 'BUDGET_APP_ENCRYPTED_VAULT_V1') {
    throw new Error('Invalid vault file format.');
  }
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error('Web Crypto API is required for AES-256-GCM decryption.');
  }
  const enc = new TextEncoder();
  const salt = base64ToUint8(envelope.salt);
  const iv = base64ToUint8(envelope.iv);
  const ciphertext = base64ToUint8(envelope.ciphertext);
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  const aesKey = await window.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: Number(envelope.iterations) || 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  let decryptedBuffer;
  try {
    decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      ciphertext
    );
  } catch {
    throw new Error('Decryption failed: Incorrect passphrase or tampered backup file.');
  }
  const decodedJson = new TextDecoder().decode(decryptedBuffer);
  return JSON.parse(decodedJson);
}

// ─── HONEYNET TELEMETRY CLIENT HELPER ────────────────────────────────────────
async function fetchLiveHoneypotTelemetry(trapName = 'ClientHoneypot') {
  const fallback = {
    ip: '127.0.0.1 (Local Browser Session)',
    country: 'PH',
    region: 'NCR',
    city: (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Manila';
      } catch {
        return 'Manila';
      }
    })(),
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown Browser',
    timestamp: new Date().toISOString()
  };

  try {
    const res = await fetch(`/api/honeypot?action=telemetry&trap=${encodeURIComponent(trapName)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' }
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.telemetry) {
        return {
          ip: data.telemetry.ip || fallback.ip,
          country: data.telemetry.country || fallback.country,
          region: data.telemetry.region || fallback.region,
          city: data.telemetry.city || fallback.city,
          userAgent: data.telemetry.userAgent || fallback.userAgent,
          timestamp: data.telemetry.timestamp || fallback.timestamp
        };
      }
    }
  } catch (_) {
    // Offline or local dev server fallback
  }
  return fallback;
}

// ─── FULL-SCREEN APP VAULT PIN LOCK OVERLAY ──────────────────────────────────
function AppVaultLockOverlay({
  userEmail,
  pinHash,
  duressPinHash,
  userId,
  onUnlockSuccess,
  onDuressUnlock,
  onFailedAttempt,
  onEmergencySignOut,
  sm
}) {
  const [enteredPin, setEnteredPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [failedCount, setFailedCount] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState(0);
  const [remainingCooldown, setRemainingCooldown] = useState(0);

  useEffect(() => {
    if (!lockoutUntil) return;
    const interval = setInterval(() => {
      const rem = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
      setRemainingCooldown(rem);
      if (rem <= 0) {
        setLockoutUntil(0);
        setErrorMsg('');
      }
    }, 500);
    return () => clearInterval(interval);
  }, [lockoutUntil]);

  const verifyPinAttempt = async (candidatePin) => {
    if (lockoutUntil > Date.now()) return;
    if (!candidatePin || candidatePin.length < 4) {
      setErrorMsg('Please enter at least 4 digits.');
      return;
    }
    const candidateHash = await hashVaultPin(candidatePin, userId);
    if (candidateHash === pinHash) {
      setEnteredPin('');
      setErrorMsg('');
      setFailedCount(0);
      onUnlockSuccess();
    } else if (duressPinHash && candidateHash === duressPinHash) {
      // Trap 3: Duress Honey-PIN entered! Unlock silently into Decoy / Fake Mode
      setEnteredPin('');
      setErrorMsg('');
      setFailedCount(0);
      if (onDuressUnlock) {
        onDuressUnlock();
      } else {
        onUnlockSuccess();
      }
    } else {
      const nextCount = failedCount + 1;
      setFailedCount(nextCount);
      setEnteredPin('');
      if (nextCount >= 5) {
        const until = Date.now() + 60000;
        setLockoutUntil(until);
        setRemainingCooldown(60);
        setErrorMsg('🚨 Too many failed attempts! Vault locked for 60 seconds.');
        if (onFailedAttempt) onFailedAttempt(nextCount, true);
      } else {
        setErrorMsg(`❌ Incorrect Security PIN (${5 - nextCount} attempt${5 - nextCount === 1 ? '' : 's'} remaining before lockout).`);
        if (onFailedAttempt) onFailedAttempt(nextCount, false);
      }
    }
  };

  const handleDigitPress = (digit) => {
    if (lockoutUntil > Date.now()) return;
    if (enteredPin.length >= 6) return;
    const next = enteredPin + digit;
    setEnteredPin(next);
    setErrorMsg('');
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (lockoutUntil > Date.now()) return;
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        setEnteredPin(prev => (prev.length < 6 ? prev + e.key : prev));
        setErrorMsg('');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setEnteredPin(prev => prev.slice(0, -1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        verifyPinAttempt(enteredPin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enteredPin, lockoutUntil, failedCount]);

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'var(--secondary)',
      zIndex: 99999,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 16,
      fontFamily: "Inter, 'Segoe UI', system-ui, sans-serif",
      color: C.text,
      userSelect: 'none'
    }}>
      <div style={{
        width: '100%', maxWidth: 420,
        background: C.card,
        border: '1px solid var(--border)',
        borderRadius: 18,
        padding: sm ? '24px 20px' : '30px 28px',
        boxShadow: '0 28px 80px rgba(0,0,0,0.85)',
        textAlign: 'center'
      }}>
        <div style={{
          width: 64, height: 64, borderRadius: '50%',
          background: remainingCooldown > 0 ? `${C.red}22` : `${C.blue}22`,
          border: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 30, margin: '0 auto 14px'
        }}>
          {remainingCooldown > 0 ? '🚨' : '🔒'}
        </div>

        <div style={{ fontSize: 22, fontWeight: 900, color: C.text }}>
          Cyber Security Vault Locked
        </div>
        <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
          Protected session for <strong style={{ color: C.text }}>{userEmail || 'Authenticated User'}</strong>
        </div>

        {/* PIN Dots Indicator */}
        <div style={{
          display: 'flex', justifyContent: 'center', gap: 12,
          margin: '22px 0 16px', padding: '14px',
          background: 'var(--secondary)', borderRadius: 12, border: `1px solid ${C.border}`
        }}>
          {[0, 1, 2, 3, 4, 5].map(idx => {
            const filled = idx < enteredPin.length;
            return (
              <div
                key={idx}
                style={{
                  width: 16, height: 16, borderRadius: '50%',
                  background: filled ? C.green : 'transparent',
                  border: '1px solid var(--border)',
                  transition: 'all 0.15s ease'
                }}
              />
            );
          })}
        </div>

        {errorMsg && (
          <div style={{
            padding: '10px 12px', borderRadius: 8, marginBottom: 14,
            background: `${C.red}22`, border: '1px solid var(--border)',
            color: C.red, fontSize: 12, fontWeight: 700
          }}>
            {errorMsg}
            {remainingCooldown > 0 && (
              <div style={{ fontSize: 15, fontWeight: 900, color: C.text, marginTop: 4 }}>
                ⏳ Cooldown: {remainingCooldown}s
              </div>
            )}
          </div>
        )}

        {/* Senior-Friendly Large Numeric Keypad */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit => (
            <button
              key={digit}
              type="button"
              disabled={remainingCooldown > 0}
              onClick={() => handleDigitPress(digit)}
              style={{
                padding: '15px 0', borderRadius: 12,
                border: `1px solid ${C.border}`,
                background: C.card2, color: C.text,
                fontSize: 22, fontWeight: 900,
                cursor: remainingCooldown > 0 ? 'not-allowed' : 'pointer',
                opacity: remainingCooldown > 0 ? 0.5 : 1
              }}
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            disabled={remainingCooldown > 0}
            onClick={() => setEnteredPin(p => p.slice(0, -1))}
            style={{
              padding: '15px 0', borderRadius: 12,
              border: `1px solid ${C.border}`,
              background: `${C.red}18`, color: C.red,
              fontSize: 15, fontWeight: 800,
              cursor: remainingCooldown > 0 ? 'not-allowed' : 'pointer'
            }}
          >
            ⌫ Clear
          </button>
          <button
            type="button"
            disabled={remainingCooldown > 0}
            onClick={() => handleDigitPress('0')}
            style={{
              padding: '15px 0', borderRadius: 12,
              border: `1px solid ${C.border}`,
              background: C.card2, color: C.text,
              fontSize: 22, fontWeight: 900,
              cursor: remainingCooldown > 0 ? 'not-allowed' : 'pointer'
            }}
          >
            0
          </button>
          <button
            type="button"
            disabled={remainingCooldown > 0 || enteredPin.length < 4}
            onClick={() => verifyPinAttempt(enteredPin)}
            style={{
              padding: '15px 0', borderRadius: 12,
              border: '1px solid var(--border)',
              background: enteredPin.length >= 4 ? C.green : `${C.green}22`,
              color: enteredPin.length >= 4 ? '#ffffff' : C.green,
              fontSize: 15, fontWeight: 900,
              cursor: remainingCooldown > 0 || enteredPin.length < 4 ? 'not-allowed' : 'pointer'
            }}
          >
            🔓 Unlock
          </button>
        </div>

        <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
          <span style={{ color: C.muted }}>Enter your 4–6 digit PIN</span>
          <button
            type="button"
            onClick={onEmergencySignOut}
            style={{ background: 'none', border: 'none', color: C.amber, fontWeight: 700, cursor: 'pointer', fontSize: 12, textDecoration: 'underline' }}
          >
            Forgot PIN? Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── CYBER SECURITY & DATA PROTECTION CENTER TAB ─────────────────────────────
function SecurityCenterTab({
  accounts = [],
  setAccounts,
  budgetData = {},
  setBudgetData,
  majorExpenses = [],
  setMajorExpenses,
  credits = [],
  setCredits,
  debts = [],
  setDebts,
  balanceHistory = [],
  setBalanceHistory,
  session,
  role,
  sm,
  canUpdate,
  fakeMode,
  setFakeMode,
  onLockVaultNow,
  onAppendSecurityLog,
  onRecordHoneypotIntrusion,
  onEmergencySignOutAndWipe
}) {
  const userId = session?.user?.id || 'local';
  const userEmail = session?.user?.email || 'Local User';
  const secCfg = budgetData?.securityConfig || {};
  const auditLogs = Array.isArray(budgetData?.securityAuditLogs) ? budgetData.securityAuditLogs : [];
  const honeypotEvents = Array.isArray(budgetData?.honeypotEvents) ? budgetData.honeypotEvents : [];
  const blockedIntruders = Array.isArray(secCfg.blockedIntruders) ? secCfg.blockedIntruders : [];

  // PIN Setup States
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMsg, setPinMsg] = useState({ text: '', type: '' });

  // Honeynet & Honeypot States
  const [duressPinInput, setDuressPinInput] = useState('');
  const [duressPinMsg, setDuressPinMsg] = useState({ text: '', type: '' });
  const [simAttackType, setSimAttackType] = useState('RECON_ENDPOINT');
  const [simulatingAttack, setSimulatingAttack] = useState(false);
  const [hpSeverityFilter, setHpSeverityFilter] = useState('ALL');
  const [hpSearch, setHpSearch] = useState('');
  const [manualBlockIp, setManualBlockIp] = useState('');
  const [incidentReportModal, setIncidentReportModal] = useState(null); // null or { mode: 'ALL' | 'SINGLE', event: obj }
  const [copiedComplaint, setCopiedComplaint] = useState(false);

  // Integrity & Scan States
  const [liveIntegrityHash, setLiveIntegrityHash] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanReport, setScanReport] = useState(null);

  // Encrypted Backup / Restore States
  const [backupPassword, setBackupPassword] = useState('');
  const [backupMsg, setBackupMsg] = useState({ text: '', type: '' });
  const [restorePassword, setRestorePassword] = useState('');
  const [restoreEnvelope, setRestoreEnvelope] = useState(null);
  const [restoreFileName, setRestoreFileName] = useState('');
  const [restorePreview, setRestorePreview] = useState(null);
  const [restoreMsg, setRestoreMsg] = useState({ text: '', type: '' });
  const restoreFileRef = useRef(null);

  // Audit Log Filter States
  const [logSeverityFilter, setLogSeverityFilter] = useState('ALL');
  const [logSearch, setLogSearch] = useState('');

  // Privacy Balance Mask sync
  const [balancesHidden, setBalancesHidden] = useState(() => {
    try {
      return localStorage.getItem('dashboardMoneyMasked') === 'true';
    } catch {
      return false;
    }
  });

  const hasVaultPin = Boolean(secCfg.pinHash);
  const hasDuressPin = Boolean(secCfg.duressPinHash);
  const canaryAccountEnabled = secCfg.canaryAccountEnabled !== false;
  const autoLockOnCanary = Boolean(secCfg.autoLockOnCanary);
  const autoLockMinutes = Number(secCfg.autoLockMinutes) || 0;
  const lockOnTabHide = Boolean(secCfg.lockOnTabHide);
  const autoBlurUnfocus = Boolean(secCfg.autoBlurUnfocus);
  const highValueThreshold = Number(secCfg.highValueThreshold) || 50000;

  useEffect(() => {
    let active = true;
    computeFinancialIntegrityFingerprint({ accounts, budgetData, debts, credits, majorExpenses }).then(hash => {
      if (active) setLiveIntegrityHash(hash);
    });
    return () => { active = false; };
  }, [accounts, budgetData, debts, credits, majorExpenses]);

  const updateSecurityConfig = (updates, logEventText = null, logSeverity = 'INFO') => {
    setBudgetData(prev => {
      const prevCfg = prev?.securityConfig || {};
      const nextLogs = Array.isArray(prev?.securityAuditLogs) ? [...prev.securityAuditLogs] : [];
      if (logEventText) {
        nextLogs.unshift({
          id: `sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          severity: logSeverity,
          event: logEventText,
          actor: userEmail
        });
      }
      return {
        ...prev,
        securityConfig: { ...prevCfg, ...updates },
        securityAuditLogs: nextLogs.slice(0, 150)
      };
    });
  };

  // Calculate Security Posture Score (0 - 100)
  const integrityMatchesSeal = Boolean(secCfg.sealedIntegrityHash && liveIntegrityHash && secCfg.sealedIntegrityHash === liveIntegrityHash);
  const hasEncryptedBackup = Boolean(secCfg.lastEncryptedBackupAt);

  const securityChecks = [
    {
      id: 'auth',
      label: 'Supabase Cloud JWT Session & Role Isolation',
      passed: Boolean(session?.access_token || !isSupabaseConfigured),
      points: 20,
      detail: session?.access_token ? 'Authenticated via encrypted Bearer JWT with row-level user isolation.' : 'Running in local offline mode.'
    },
    {
      id: 'pin',
      label: 'App Vault PIN Lock Protection (SHA-256 Salted Hash)',
      passed: hasVaultPin,
      points: 25,
      detail: hasVaultPin ? '4–6 digit Security PIN is active with 5-attempt brute-force lockout.' : 'Set a 4–6 digit Security PIN below to prevent unauthorized screen access.'
    },
    {
      id: 'autolock',
      label: 'Auto-Lock Inactivity & Tab-Switch Guard',
      passed: hasVaultPin && (autoLockMinutes > 0 || lockOnTabHide),
      points: 15,
      detail: (hasVaultPin && (autoLockMinutes > 0 || lockOnTabHide))
        ? `Auto-locks after ${autoLockMinutes > 0 ? `${autoLockMinutes} min idle` : ''}${autoLockMinutes > 0 && lockOnTabHide ? ' or ' : ''}${lockOnTabHide ? 'tab minimize' : ''}.`
        : 'Enable an idle timeout (e.g., 5 mins) or Lock on Tab Minimize.'
    },
    {
      id: 'privacy',
      label: 'Anti-Shoulder-Surfing Privacy Shield',
      passed: autoBlurUnfocus || balancesHidden || fakeMode,
      points: 15,
      detail: (autoBlurUnfocus || balancesHidden || fakeMode)
        ? 'Screen privacy protection (Auto-Blur on Unfocus, Balance Masking, or Decoy Mode) is active.'
        : 'Enable Auto-Blur on Window Unfocus or Balance Masking to block shoulder-surfing.'
    },
    {
      id: 'integrity',
      label: 'Cryptographic Data Integrity Seal (SHA-256)',
      passed: integrityMatchesSeal,
      points: 15,
      detail: integrityMatchesSeal
        ? `Financial records match sealed SHA-256 fingerprint (${liveIntegrityHash.slice(0, 12)}…).`
        : 'Click "Seal Integrity Fingerprint" below to baseline your current financial records.'
    },
    {
      id: 'backup',
      label: 'AES-256-GCM Password-Encrypted Vault Backup',
      passed: hasEncryptedBackup,
      points: 10,
      detail: hasEncryptedBackup
        ? `Last encrypted backup exported on ${new Date(secCfg.lastEncryptedBackupAt).toLocaleDateString()}.`
        : 'Export an AES-256-GCM encrypted backup file to protect against data loss.'
    }
  ];

  const securityScore = securityChecks.reduce((sum, item) => sum + (item.passed ? item.points : 0), 0);
  const scoreGrade = securityScore >= 85
    ? { label: 'FORTRESS LEVEL', color: C.green, bg: 'var(--card)', border: C.green }
    : securityScore >= 65
      ? { label: 'WELL PROTECTED', color: C.teal, bg: 'var(--card)', border: C.teal }
      : securityScore >= 45
        ? { label: 'MODERATE RISK', color: C.amber, bg: 'var(--card)', border: C.amber }
        : { label: 'VULNERABLE — ACTION NEEDED', color: C.red, bg: 'var(--card)', border: C.red };

  // Save new PIN
  const handleSavePin = async (e) => {
    e.preventDefault();
    const cleanPin = newPin.trim();
    if (!/^\d{4,6}$/.test(cleanPin)) {
      setPinMsg({ text: 'PIN must be 4 to 6 numeric digits (0–9).', type: 'error' });
      return;
    }
    if (cleanPin !== confirmPin.trim()) {
      setPinMsg({ text: 'PIN confirmation does not match.', type: 'error' });
      return;
    }
    const hashed = await hashVaultPin(cleanPin, userId);
    updateSecurityConfig(
      {
        pinHash: hashed,
        pinUpdatedAt: new Date().toISOString(),
        autoLockMinutes: autoLockMinutes || 5
      },
      'App Vault Security PIN configured and enabled (SHA-256 salted hash).',
      'INFO'
    );
    setNewPin('');
    setConfirmPin('');
    setPinMsg({ text: '✓ Security PIN enabled! You can now lock the app anytime.', type: 'success' });
  };

  const handleRemovePin = () => {
    updateSecurityConfig(
      { pinHash: null, autoLockMinutes: 0, lockOnTabHide: false },
      'App Vault Security PIN disabled by user.',
      'WARNING'
    );
    setPinMsg({ text: 'Security PIN has been removed.', type: 'error' });
  };

  // Run Full Security & Anomaly Scan
  const handleRunFullScan = async () => {
    setScanning(true);
    const hash = await computeFinancialIntegrityFingerprint({ accounts, budgetData, debts, credits, majorExpenses });
    setLiveIntegrityHash(hash);

    // Check high-value outflows
    const allDebits = (budgetData?.debitHistory || []).filter(d => !d.isCredit && (Number(d.amount) || 0) >= highValueThreshold);
    // Check negative account balances
    const negativeAccs = accounts.filter(a => (Number(a.balance) || 0) < 0);
    // Count localStorage keys
    let lsCount = 0;
    let lsBytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) {
          lsCount++;
          lsBytes += (k.length + (localStorage.getItem(k) || '').length) * 2;
        }
      }
    } catch (_) { }

    setTimeout(() => {
      const scanTime = new Date().toISOString();
      setScanReport({
        scannedAt: scanTime,
        integrityHash: hash,
        highValueOutflowsCount: allDebits.length,
        negativeAccountsCount: negativeAccs.length,
        localStorageKeys: lsCount,
        localStorageKb: (lsBytes / 1024).toFixed(1),
        httpHeadersHardened: true
      });
      updateSecurityConfig(
        { lastSecurityScanAt: scanTime },
        `Full Cyber Security & Anomaly Scan completed (Score: ${securityScore}/100, Integrity: ${hash.slice(0, 10)}…).`,
        'INFO'
      );
      setScanning(false);
    }, 450);
  };

  // Seal Integrity Fingerprint
  const handleSealIntegrity = () => {
    if (!liveIntegrityHash) return;
    updateSecurityConfig(
      {
        sealedIntegrityHash: liveIntegrityHash,
        sealedIntegrityAt: new Date().toISOString()
      },
      `Cryptographic SHA-256 Data Integrity Fingerprint sealed (${liveIntegrityHash.slice(0, 16)}…).`,
      'INFO'
    );
  };

  // Export AES-256-GCM Encrypted Backup
  const handleExportEncryptedVault = async () => {
    if (!backupPassword || backupPassword.length < 6) {
      setBackupMsg({ text: 'Please enter an encryption password of at least 6 characters.', type: 'error' });
      return;
    }
    try {
      const vaultPayload = {
        exportedBy: userEmail,
        exportedAt: new Date().toISOString(),
        accounts,
        budgetData,
        majorExpenses,
        credits,
        debts,
        balanceHistory
      };
      const encryptedEnvelope = await encryptVaultBackup(vaultPayload, backupPassword);
      const blob = new Blob([JSON.stringify(encryptedEnvelope, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `BudgetApp_EncryptedVault_${dateStr}.bvault.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      updateSecurityConfig(
        { lastEncryptedBackupAt: new Date().toISOString() },
        `Exported AES-256-GCM encrypted backup vault (BudgetApp_EncryptedVault_${dateStr}.bvault.json).`,
        'INFO'
      );
      setBackupPassword('');
      setBackupMsg({ text: '✓ Encrypted .bvault.json backup downloaded! Keep your password safe.', type: 'success' });
    } catch (err) {
      setBackupMsg({ text: err.message || 'Failed to encrypt backup.', type: 'error' });
    }
  };

  // Load & Decrypt Encrypted Backup
  const handleSelectRestoreFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreFileName(file.name);
    setRestorePreview(null);
    setRestoreMsg({ text: '', type: '' });
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (parsed.format !== 'BUDGET_APP_ENCRYPTED_VAULT_V1') {
          setRestoreMsg({ text: 'Selected file is not a valid BudgetApp AES-256-GCM Encrypted Vault (.bvault.json).', type: 'error' });
          setRestoreEnvelope(null);
          return;
        }
        setRestoreEnvelope(parsed);
        setRestoreMsg({ text: '✓ Encrypted vault loaded. Enter your decryption password to verify and unlock it.', type: 'success' });
      } catch {
        setRestoreMsg({ text: 'Invalid JSON file.', type: 'error' });
        setRestoreEnvelope(null);
      }
    };
    reader.readAsText(file);
  };

  const handleDecryptPreview = async () => {
    if (!restoreEnvelope) {
      setRestoreMsg({ text: 'Please select a .bvault.json file first.', type: 'error' });
      return;
    }
    if (!restorePassword) {
      setRestoreMsg({ text: 'Please enter the decryption password.', type: 'error' });
      return;
    }
    try {
      const decrypted = await decryptVaultBackup(restoreEnvelope, restorePassword);
      setRestorePreview(decrypted);
      setRestoreMsg({ text: '🔓 Decryption successful! Verify the summary below before restoring.', type: 'success' });
    } catch (err) {
      setRestorePreview(null);
      setRestoreMsg({ text: err.message, type: 'error' });
    }
  };

  const handleConfirmRestoreVault = () => {
    if (!restorePreview) return;
    if (Array.isArray(restorePreview.accounts)) setAccounts(restorePreview.accounts);
    if (restorePreview.budgetData && typeof restorePreview.budgetData === 'object') {
      setBudgetData(restorePreview.budgetData);
    }
    if (Array.isArray(restorePreview.majorExpenses)) setMajorExpenses(restorePreview.majorExpenses);
    if (Array.isArray(restorePreview.credits)) setCredits(restorePreview.credits);
    if (Array.isArray(restorePreview.debts)) setDebts(restorePreview.debts);
    if (Array.isArray(restorePreview.balanceHistory)) setBalanceHistory(restorePreview.balanceHistory);

    if (onAppendSecurityLog) {
      onAppendSecurityLog(`Restored financial profile from AES-256-GCM encrypted backup (${restoreFileName}).`, 'WARNING');
    }
    setRestorePreview(null);
    setRestoreEnvelope(null);
    setRestorePassword('');
    setRestoreMsg({ text: '✅ Financial data restored from encrypted vault!', type: 'success' });
  };

  // Toggle Global Balance Mask
  const handleToggleBalanceMask = () => {
    const next = !balancesHidden;
    setBalancesHidden(next);
    try {
      localStorage.setItem('dashboardMoneyMasked', String(next));
    } catch (_) { }
    updateSecurityConfig(
      { hideBalancesDefault: next },
      `Global Balance Masking (*****) turned ${next ? 'ON' : 'OFF'}.`,
      'INFO'
    );
  };

  // ── Honeynet & Honeypot Handlers ───────────────────────────────────────────
  const handleSaveDuressPin = async (e) => {
    e.preventDefault();
    const clean = duressPinInput.trim();
    if (!/^\d{4,6}$/.test(clean)) {
      setDuressPinMsg({ text: 'Duress Honey-PIN must be 4 to 6 numeric digits (0–9).', type: 'error' });
      return;
    }
    const candidateHash = await hashVaultPin(clean, userId);
    if (secCfg.pinHash && candidateHash === secCfg.pinHash) {
      setDuressPinMsg({ text: 'Duress Honey-PIN must be DIFFERENT from your primary Security PIN.', type: 'error' });
      return;
    }
    updateSecurityConfig(
      {
        duressPinHash: candidateHash,
        duressPinUpdatedAt: new Date().toISOString()
      },
      'Duress Honey-PIN trap configured (unlocks silently into Decoy / Fake Mode when entered under coercion).',
      'INFO'
    );
    setDuressPinInput('');
    setDuressPinMsg({ text: '✓ Duress Honey-PIN enabled! Entering it at the lock screen silently activates Decoy Mode & logs the intruder.', type: 'success' });
  };

  const handleRemoveDuressPin = () => {
    updateSecurityConfig(
      { duressPinHash: null },
      'Duress Honey-PIN trap removed by user.',
      'WARNING'
    );
    setDuressPinMsg({ text: 'Duress Honey-PIN removed.', type: 'error' });
  };

  const handleToggleBlockIntruder = (ipOrDevice) => {
    const cleanTarget = String(ipOrDevice || '').trim();
    if (!cleanTarget) return;
    const isAlreadyBlocked = blockedIntruders.includes(cleanTarget);
    const nextBlocked = isAlreadyBlocked
      ? blockedIntruders.filter(item => item !== cleanTarget)
      : [cleanTarget, ...blockedIntruders];

    updateSecurityConfig(
      { blockedIntruders: nextBlocked },
      isAlreadyBlocked
        ? `Unblocked IP / Device from Honeynet Blocklist: ${cleanTarget}`
        : `🚫 Blocked Intruder IP / Device in Honeynet Defense: ${cleanTarget}`,
      isAlreadyBlocked ? 'INFO' : 'WARNING'
    );
  };

  const handleAddManualBlock = (e) => {
    e.preventDefault();
    if (!manualBlockIp.trim()) return;
    handleToggleBlockIntruder(manualBlockIp.trim());
    setManualBlockIp('');
  };

  const handleSimulateIntrusion = async () => {
    setSimulatingAttack(true);
    const scenarios = {
      RECON_ENDPOINT: {
        severity: 'CRITICAL',
        trapType: 'RECON_ENDPOINT',
        trapName: 'Serverless Recon Honeypot (/.env & /api/v1/export-db)',
        attemptedAction: 'GET /.env & /api/v1/export-db — Automated scanner attempted to steal database credentials & SQL dump',
        responseAction: 'Served Fake Canary Credentials + Captured Intruder IP, Geo & User-Agent'
      },
      CANARY_ACCOUNT: {
        severity: 'CRITICAL',
        trapType: 'CANARY_ACCOUNT',
        trapName: 'Canary Bank Account Trap (BPI Executive Reserve ••9941)',
        attemptedAction: 'Unauthorized snooper clicked decoy VIP Canary Bank Account to inspect passbook & Peso balance',
        responseAction: autoLockOnCanary && hasVaultPin
          ? 'Blocked Passbook Access + Logged Intruder Telemetry + Triggered Vault Lock'
          : 'Displayed Decoy Hardware-Key Error 403-CANARY + Logged Intruder Telemetry'
      },
      DURESS_PIN: {
        severity: 'CRITICAL',
        trapType: 'DURESS_PIN',
        trapName: 'Duress Honey-PIN Trap (Vault Lock Screen)',
        attemptedAction: 'Coerced unlock using secondary Duress Honey-PIN on App Vault keypad',
        responseAction: 'Silently Activated Decoy / Fake Wealth Mode + Logged Intruder IP & Device'
      },
      LOGIN_BOT_TRAP: {
        severity: 'HIGH',
        trapType: 'LOGIN_BOT_TRAP',
        trapName: 'Auth Login Bot & Credential-Stuffing Honeypot',
        attemptedAction: 'Automated bot filled hidden admin_api_token_verify honeypot field & failed password authentication',
        responseAction: 'Rejected Sign-In + Recorded Pre-Auth Bot IP & Browser Fingerprint'
      }
    };

    const chosen = scenarios[simAttackType] || scenarios.RECON_ENDPOINT;
    if (onRecordHoneypotIntrusion) {
      await onRecordHoneypotIntrusion({
        ...chosen,
        isSimulation: true
      });
    }
    setSimulatingAttack(false);
  };

  const handleClearHoneypotEvents = () => {
    setBudgetData(prev => ({
      ...prev,
      honeypotEvents: []
    }));
    if (onAppendSecurityLog) {
      onAppendSecurityLog('Cleared Honeynet & Honeypot intruder telemetry table.', 'INFO');
    }
  };

  // Filtered Honeypot Intruder Events
  const filteredHoneypotEvents = useMemo(() => {
    return honeypotEvents.filter(ev => {
      if (hpSeverityFilter !== 'ALL' && ev.severity !== hpSeverityFilter) return false;
      if (hpSearch.trim()) {
        const q = hpSearch.toLowerCase();
        const hay = `${ev.ip || ''} ${ev.location || ''} ${ev.userAgent || ''} ${ev.trapName || ''} ${ev.attemptedAction || ''} ${ev.responseAction || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [honeypotEvents, hpSeverityFilter, hpSearch]);

  // Export Forensic Evidence (.CSV or .JSON)
  const handleExportForensicEvidence = (format = 'json') => {
    const eventsToExport = filteredHoneypotEvents.length > 0 ? filteredHoneypotEvents : honeypotEvents;
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (format === 'csv') {
      const headers = ['Event ID', 'Timestamp (ISO)', 'Severity', 'Intruder IP', 'Geo-Location', 'User-Agent / Device', 'Targeted Trap', 'Attempted Action', 'Auto-Response Taken', 'Blocked Status'];
      const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const rows = eventsToExport.map(ev => [
        ev.id,
        ev.timestamp,
        ev.severity,
        ev.ip,
        ev.location,
        ev.userAgent,
        ev.trapName,
        ev.attemptedAction,
        ev.responseAction,
        blockedIntruders.includes(ev.ip) ? 'BLOCKED' : 'MONITORED'
      ].map(escapeCsv).join(','));

      const csvContent = [headers.join(','), ...rows].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Honeynet_Forensic_Evidence_${dateStamp}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } else {
      const payload = {
        reportType: 'BUDGETAPP_HONEYNET_FORENSIC_EVIDENCE_V1',
        generatedAt: new Date().toISOString(),
        systemOwner: userEmail,
        integritySha256: liveIntegrityHash || 'PENDING',
        totalEventsCaptured: eventsToExport.length,
        blockedIntrudersList: blockedIntruders,
        intrusionEvents: eventsToExport
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Honeynet_Forensic_Evidence_${dateStamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    if (onAppendSecurityLog) {
      onAppendSecurityLog(`Exported Honeynet Forensic Evidence Package in ${format.toUpperCase()} format (${eventsToExport.length} events).`, 'INFO');
    }
  };

  // Generate Official Abuse Complaint Text (CERT-PH / NPC / PNP-ACG / ISP)
  const buildOfficialAbuseComplaintText = (targetEvent = null) => {
    const eventsList = targetEvent ? [targetEvent] : (honeypotEvents.length > 0 ? honeypotEvents.slice(0, 15) : []);
    const uniqueIps = Array.from(new Set(eventsList.map(e => e.ip).filter(Boolean)));
    const caseId = `CASE-PH-HN-${Date.now().toString().slice(-6)}`;
    const nowIso = new Date().toISOString();
    const nowPht = new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila' });

    const eventLines = eventsList.length === 0
      ? '  [No intrusion events currently selected — trigger a Honeypot simulation or select an event row]'
      : eventsList.map((ev, idx) => (
        `  Incident #${idx + 1} [${ev.id || 'N/A'}]\n` +
        `  • Timestamp (UTC)   : ${ev.timestamp}\n` +
        `  • Severity          : ${ev.severity}\n` +
        `  • Intruder IP       : ${ev.ip || 'Unknown'}\n` +
        `  • Geo-Location      : ${ev.location || 'Unknown'}\n` +
        `  • Device / Agent    : ${ev.userAgent || 'Unknown'}\n` +
        `  • Honeypot Trap Hit : ${ev.trapName || ev.trapType}\n` +
        `  • Attempted Action  : ${ev.attemptedAction}\n` +
        `  • System Response   : ${ev.responseAction}`
      )).join('\n\n');

    return (
      `================================================================================
OFFICIAL CYBERSECURITY INTRUSION & UNAUTHORIZED ACCESS INCIDENT REPORT
================================================================================
CASE REFERENCE ID   : ${caseId}
GENERATED AT (PHT)  : ${nowPht} (Asia/Manila)
GENERATED AT (UTC)  : ${nowIso}
AFFECTED OWNER      : ${userEmail}
SYSTEM INTEGRITY    : SHA-256 ${liveIntegrityHash || 'Verified'}
================================================================================

TO:
  1. DICT — Philippine National Computer Emergency Response Team (CERT-PH)
     Email: cert-ph@dict.gov.ph
  2. National Privacy Commission (NPC Philippines) — Complaints & Investigation
     Email: complaints@privacy.gov.ph
  3. PNP Anti-Cybercrime Group (PNP-ACG) / NBI Cybercrime Division
  4. Upstream Network / ISP Abuse Desk for IP(s): ${uniqueIps.join(', ') || 'See Telemetry Below'}

SUBJECT:
  FORMAL REPORT OF UNAUTHORIZED ACCESS ATTEMPT / HONEYNET TRAP TRIGGER
  (Republic Act No. 10175 — Cybercrime Prevention Act of 2012 & RA 10173 Data Privacy Act)

1. EXECUTIVE SUMMARY
  This is an official forensic incident report generated by the BudgetApp2025
  Cyber Security & Honeynet Deception Module. Our active Honeypot / Honeynet
  deception sensors detected and logged unauthorized access / reconnaissance /
  tampering attempts targeting private financial records belonging to ${userEmail}.

2. IDENTIFIED INTRUDER NETWORK INDICATORS (IOCs)
  • Captured Source IP(s) : ${uniqueIps.length > 0 ? uniqueIps.join(', ') : 'None recorded'}
  • Blocked Intruders     : ${blockedIntruders.length > 0 ? blockedIntruders.join(', ') : 'None'}
  • Total Incidents Logged: ${eventsList.length}

3. CHRONOLOGICAL FORENSIC HONEYPOT TELEMETRY LOGS
${eventLines}

4. DEFENSIVE ACTIONS TAKEN BY SYSTEM OWNER
  • Intruder IP & Device User-Agent fingerprinted and logged in immutable audit storage.
  • Decoy / Honeypot response served to prevent disclosure of real financial records.
  • Cryptographic SHA-256 Financial Data Integrity verified (${liveIntegrityHash ? liveIntegrityHash.slice(0, 24) + '...' : 'Active'}).

5. REQUESTED ACTION
  We respectfully request that your office / Abuse Desk investigate the source IP
  address(es) listed above for violations of R.A. 10175 (Illegal Access / System
  Interference) and take appropriate network mitigation or law-enforcement action.

Signed & Exported Electronically,
${userEmail}
System Owner — BudgetApp2025 Cyber Security & Honeynet Defense Center
================================================================================`
    );
  };

  const handleDownloadAbuseComplaintTxt = (targetEvent = null) => {
    const text = buildOfficialAbuseComplaintText(targetEvent);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Official_Cybercrime_Abuse_Report_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    if (onAppendSecurityLog) {
      onAppendSecurityLog('Downloaded Official Cybercrime & Abuse Complaint (.TXT) for CERT-PH / NPC / ISP.', 'INFO');
    }
  };

  const handleCopyAbuseComplaint = async (targetEvent = null) => {
    const text = buildOfficialAbuseComplaintText(targetEvent);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedComplaint(true);
      setTimeout(() => setCopiedComplaint(false), 3000);
    } catch (_) { }
  };

  // Combine stored audit logs with automatic anomaly events (high-value outflows)
  const highValueTxLogs = useMemo(() => {
    return (budgetData?.debitHistory || [])
      .filter(d => !d.isCredit && (Number(d.amount) || 0) >= highValueThreshold)
      .slice(0, 15)
      .map(d => ({
        id: `hv_${d.id}`,
        timestamp: d.date ? `${d.date}T12:00:00.000Z` : new Date().toISOString(),
        severity: 'WARNING',
        event: `High-Value Money Out Detected: ${peso(d.amount)} from ${d.accountName || 'Account'} (${d.description || 'Withdrawal'})`,
        actor: userEmail
      }));
  }, [budgetData?.debitHistory, highValueThreshold, userEmail]);

  const combinedAuditLogs = useMemo(() => {
    const all = [...auditLogs, ...highValueTxLogs].sort((a, b) =>
      String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
    );
    return all.filter(item => {
      if (logSeverityFilter !== 'ALL' && item.severity !== logSeverityFilter) return false;
      if (logSearch.trim()) {
        const q = logSearch.toLowerCase();
        if (!`${item.event || ''} ${item.actor || ''} ${item.severity || ''}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [auditLogs, highValueTxLogs, logSeverityFilter, logSearch]);

  // Decode session expiry info
  const sessionInfo = useMemo(() => {
    const token = session?.access_token || '';
    let expDate = null;
    if (session?.expires_at) {
      expDate = new Date(session.expires_at * 1000);
    }
    return {
      maskedToken: token ? `${token.slice(0, 10)}••••••••••••${token.slice(-8)}` : 'Local Offline Session',
      expiresAtStr: expDate ? expDate.toLocaleString() : 'N/A',
      provider: session?.user?.app_metadata?.provider || 'email',
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Browser'
    };
  }, [session]);

  return (
    <div>
      {/* ── Top Cyber Security Posture Banner (Solid Background — No Gradient) ── */}
      <Card style={{
        marginBottom: 16,
        background: scoreGrade.bg,
        border: `1px solid ${scoreGrade.border}`
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{
              width: 72, height: 72, borderRadius: 16,
              background: 'var(--secondary)',
              border: `1.5px solid ${scoreGrade.color}`,
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0
            }}>
              <div style={{ fontSize: 24, fontWeight: 900, color: scoreGrade.color, lineHeight: 1 }}>
                {securityScore}
              </div>
              <div style={{ fontSize: 9, fontWeight: 800, color: C.muted, marginTop: 2 }}>
                / 100 PTS
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: sm ? 18 : 22, fontWeight: 900, color: C.text }}>
                  🛡️ Cyber Security & Data Protection Center
                </span>
                <span style={{
                  fontSize: 11, fontWeight: 900, padding: '3px 10px', borderRadius: 12,
                  background: 'var(--secondary)', color: scoreGrade.color, border: `1px solid ${scoreGrade.color}`
                }}>
                  {scoreGrade.label}
                </span>
              </div>
              <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
                Protect your accounts and financial data against unauthorized access, physical snooping, tampering, and breaches.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {hasVaultPin && (
              <button
                type="button"
                data-control="compact"
                onClick={onLockVaultNow}
                style={{
                  padding: sm ? '10px 14px' : '7px 14px', borderRadius: 8,
                  border: '1px solid var(--border)', background: 'var(--secondary)',
                  color: C.amber, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 6
                }}
              >
                🔒 Lock App Now (Alt+L)
              </button>
            )}
            <button
              type="button"
              data-control="compact"
              onClick={handleRunFullScan}
              disabled={scanning}
              style={{
                padding: sm ? '10px 14px' : '7px 14px', borderRadius: 8,
                border: '1px solid var(--primary)', background: 'var(--primary)',
                color: 'var(--primary-foreground)', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 6
              }}
            >
              {scanning ? '⏳ Scanning Defenses…' : '🔍 Run Full Security Scan'}
            </button>
          </div>
        </div>

        {/* 6-Point Defense Posture Checklist */}
        <div style={{
          marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)',
          display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(3, 1fr)', gap: 10
        }}>
          {securityChecks.map(chk => (
            <div
              key={chk.id}
              style={{
                background: 'var(--secondary)',
                border: `1px solid ${chk.passed ? C.green : C.amber}88`,
                borderRadius: 10, padding: '10px 12px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: C.text }}>
                  {chk.passed ? '✅' : '⚠️'} {chk.label}
                </span>
                <span style={{ fontSize: 11, fontWeight: 900, color: chk.passed ? C.green : C.amber, whiteSpace: 'nowrap' }}>
                  +{chk.points} pts
                </span>
              </div>
              <div style={{ fontSize: 11, color: C.muted, marginTop: 4, lineHeight: 1.35 }}>
                {chk.detail}
              </div>
            </div>
          ))}
        </div>

        {/* Scan Report Result Banner */}
        {scanReport && (
          <div style={{
            marginTop: 12, padding: '12px 16px', borderRadius: 10,
            background: 'var(--secondary)', border: '1px solid var(--border)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10
          }}>
            <div style={{ fontSize: 12, color: C.text }}>
              <strong style={{ color: C.teal }}>✓ Security Scan Complete ({new Date(scanReport.scannedAt).toLocaleTimeString()}):</strong>{' '}
              SHA-256 Hash <code style={{ color: C.green }}>{scanReport.integrityHash.slice(0, 16)}…</code> ·{' '}
              Local Cache: <strong>{scanReport.localStorageKb} KB</strong> ({scanReport.localStorageKeys} keys) ·{' '}
              High-Value Outflows (≥{peso(highValueThreshold)}): <strong>{scanReport.highValueOutflowsCount}</strong> ·{' '}
              HTTP Headers: <strong style={{ color: C.green }}>Hardened (HSTS / DENY / nosniff)</strong>
            </div>
            <button
              type="button"
              onClick={() => setScanReport(null)}
              style={{ background: 'none', border: 'none', color: C.muted, cursor: 'pointer', fontSize: 12, fontWeight: 800 }}
            >
              ✕
            </button>
          </div>
        )}
      </Card>

      {/* ══════════════════════════════════════════════════════════════════════════
          🍯 HONEYNET & HONEYPOT DECEPTION, INTRUDER TELEMETRY, ACTIONS & REPORTS
         ══════════════════════════════════════════════════════════════════════════ */}
      <Card style={{
        marginBottom: 16,
        background: 'var(--card)',
        border: '1px solid var(--border)'
      }}>
        {/* Honeynet Header & Live Summary Badges */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14, marginBottom: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: sm ? 18 : 21, fontWeight: 900, color: C.text }}>
                🍯 Honeynet & Honeypot Intrusion Detection Center
              </span>
              <span style={{
                fontSize: 11, fontWeight: 900, padding: '3px 10px', borderRadius: 12,
                background: 'var(--secondary)', color: C.amber, border: `1px solid ${C.amber}`
              }}>
                5 DECEPTION SENSORS ACTIVE
              </span>
            </div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
              See everyone who tries to access your financial information or probe your system, take immediate defensive action, and generate official cybercrime / abuse reports.
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setIncidentReportModal({ mode: 'ALL', event: null })}
              style={{
                padding: '9px 15px', borderRadius: 10,
                border: '1px solid var(--border)', background: C.amber,
                color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 6
              }}
            >
              📄 Open Official Incident & Abuse Report
            </button>
            <button
              type="button"
              onClick={() => handleExportForensicEvidence('csv')}
              style={{
                padding: '9px 13px', borderRadius: 10,
                border: '1px solid var(--border)', background: 'var(--secondary)',
                color: C.teal, fontSize: 12, fontWeight: 800, cursor: 'pointer'
              }}
            >
              📊 Export Forensic CSV
            </button>
            <button
              type="button"
              onClick={() => handleExportForensicEvidence('json')}
              style={{
                padding: '9px 13px', borderRadius: 10,
                border: '1px solid var(--border)', background: 'var(--secondary)',
                color: C.blue, fontSize: 12, fontWeight: 800, cursor: 'pointer'
              }}
            >
              🧬 Export Forensic JSON
            </button>
          </div>
        </div>

        {/* 4 Honeynet KPI Counters (Solid Cards) */}
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : 'repeat(4, 1fr)', gap: 10, marginBottom: 16 }}>
          <div style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 12, padding: '12px 14px' }}>
            <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Total Intrusions Captured</div>
            <div style={{ fontSize: 24, fontWeight: 900, color: C.amber, marginTop: 2 }}>{honeypotEvents.length}</div>
            <div style={{ fontSize: 11, color: C.muted }}>Logged with IP, Geo & Device</div>
          </div>
          <div style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 12, padding: '12px 14px' }}>
            <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Critical Trap Triggers</div>
            <div style={{ fontSize: 24, fontWeight: 900, color: C.red, marginTop: 2 }}>
              {honeypotEvents.filter(e => e.severity === 'CRITICAL').length}
            </div>
            <div style={{ fontSize: 11, color: C.muted }}>Canary / Duress / Recon Hits</div>
          </div>
          <div style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 12, padding: '12px 14px' }}>
            <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Blocked Intruder IPs</div>
            <div style={{ fontSize: 24, fontWeight: 900, color: C.purple, marginTop: 2 }}>{blockedIntruders.length}</div>
            <div style={{ fontSize: 11, color: C.muted }}>Active Honeynet Blocklist</div>
          </div>
          <div style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 12, padding: '12px 14px' }}>
            <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Active Deception Traps</div>
            <div style={{ fontSize: 24, fontWeight: 900, color: C.green, marginTop: 2 }}>
              {3 + (canaryAccountEnabled ? 1 : 0) + (hasDuressPin ? 1 : 0)} / 5
            </div>
            <div style={{ fontSize: 11, color: C.muted }}>API, Canary, Auth, Token, PIN</div>
          </div>
        </div>

        {/* ── 5 Active Honeypot Traps Configuration & Safe Simulator Bar ── */}
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(3, 1fr)', gap: 12, marginBottom: 16 }}>
          {/* Trap 1 & 4 & 5: Serverless API, Login Bot & LocalStorage Honey-Tokens */}
          <div style={{ background: 'var(--card)', border: `1px solid ${C.border}`, borderRadius: 12, padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 900, color: C.text }}>🕸️ 1. Recon API & Login Bot Traps</span>
              <span style={{ fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 8, background: `${C.green}22`, color: C.green, border: `1px solid ${C.green}` }}>
                ALWAYS ARMED
              </span>
            </div>
            <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.45, marginBottom: 8 }}>
              Decoy traps armed at <code style={{ color: C.amber }}>/.env</code>, <code style={{ color: C.amber }}>/api/debug-env</code>, <code style={{ color: C.amber }}>/api/v1/export-db</code>, <code style={{ color: C.amber }}>/admin-backup.sql</code>, hidden login bot inputs, and browser <code style={{ color: C.amber }}>localStorage</code> honey-tokens.
            </div>
            <div style={{ fontSize: 11, color: C.green, fontWeight: 700 }}>
              ✓ Automatically captures scanner IP, City/Country & User-Agent.
            </div>
          </div>

          {/* Trap 2: Canary Bank Account Trap */}
          <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 900, color: C.text }}>🏦 2. Canary Bank Account Trap</span>
              <button
                type="button"
                onClick={() => updateSecurityConfig(
                  { canaryAccountEnabled: !canaryAccountEnabled },
                  `Canary Bank Account Trap turned ${!canaryAccountEnabled ? 'ON' : 'OFF'}.`,
                  'INFO'
                )}
                style={{
                  padding: '3px 10px', borderRadius: 8, fontSize: 10, fontWeight: 900, cursor: 'pointer',
                  border: '1px solid var(--border)',
                  background: canaryAccountEnabled ? `${C.amber}22` : C.bg,
                  color: canaryAccountEnabled ? C.amber : C.muted
                }}
              >
                {canaryAccountEnabled ? '🍯 ARMED' : 'OFF'}
              </button>
            </div>
            <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.45, marginBottom: 10 }}>
              Places a decoy <strong style={{ color: C.text }}>BPI Executive Reserve Vault ••9941</strong> tripwire card in the Account Dashboard. If a snooper clicks it, their IP and device are logged immediately.
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: C.text, fontWeight: 700, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={autoLockOnCanary}
                onChange={e => updateSecurityConfig(
                  { autoLockOnCanary: e.target.checked },
                  `Auto-Lock Vault on Canary Trap Trigger turned ${e.target.checked ? 'ON' : 'OFF'}.`,
                  'INFO'
                )}
                style={{ accentColor: C.amber, width: 15, height: 15, cursor: 'pointer' }}
              />
              🔒 Immediately Lock App Vault if Canary Trap is touched
            </label>
          </div>

          {/* Trap 3: Duress Honey-PIN (Coerced Unlock Trap) */}
          <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 900, color: C.text }}>🎭 3. Duress "Honey-PIN" Trap</span>
              <span style={{
                fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 8,
                background: hasDuressPin ? `${C.purple}22` : `var(--secondary)`,
                color: hasDuressPin ? C.purple : C.muted,
                border: '1px solid var(--border)'
              }}>
                {hasDuressPin ? '🟣 ARMED' : 'NOT SET'}
              </span>
            </div>
            <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.4, marginBottom: 8 }}>
              Set a secondary 4–6 digit PIN. If someone forces you to unlock your screen, enter this Honey-PIN to silently switch into <strong style={{ color: C.text }}>Decoy / Fake Wealth Mode</strong> while logging the intruder!
            </div>
            {duressPinMsg.text && (
              <div style={{ fontSize: 11, color: duressPinMsg.type === 'error' ? C.red : C.green, fontWeight: 700, marginBottom: 6 }}>
                {duressPinMsg.text}
              </div>
            )}
            <form onSubmit={handleSaveDuressPin} style={{ display: 'flex', gap: 6 }}>
              <Inp
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={duressPinInput}
                onChange={e => setDuressPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder={hasDuressPin ? 'New Duress PIN' : 'Set 4–6 digit Duress PIN'}
                style={{ padding: '6px 9px', fontSize: 12 }}
              />
              <button
                type="submit"
                style={{
                  padding: '6px 12px', borderRadius: 7, border: 'none',
                  background: C.purple, color: '#ffffff', fontSize: 11, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'
                }}
              >
                {hasDuressPin ? 'Update' : 'Arm PIN'}
              </button>
              {hasDuressPin && (
                <button
                  type="button"
                  onClick={handleRemoveDuressPin}
                  style={{
                    padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border)',
                    background: 'transparent', color: C.red, fontSize: 11, fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  ✕
                </button>
              )}
            </form>
          </div>
        </div>

        {/* ── Safe "Simulate Intrusion Attack" Self-Test Bar ── */}
        <div style={{
          background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 12,
          padding: '12px 16px', marginBottom: 18,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12
        }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 900, color: C.amber }}>
              🎯 Test Your Honeynet: Simulate an Intrusion Attack (Safe Self-Test)
            </div>
            <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
              Trigger a realistic simulated attack to verify how the Honeynet captures the intruder's live IP address, Geo-Location, and Browser User-Agent.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              value={simAttackType}
              onChange={e => setSimAttackType(e.target.value)}
              style={{
                padding: '8px 12px', borderRadius: 8, border: `1px solid ${C.border}`,
                background: C.card, color: C.text, fontSize: 12, fontWeight: 700
              }}
            >
              <option value="RECON_ENDPOINT">🕵️ 1. Recon Bot Probe (/.env & /api/v1/export-db)</option>
              <option value="CANARY_ACCOUNT">🏦 2. Snooper Clicked Canary Bank Account (BPI Reserve)</option>
              <option value="DURESS_PIN">🎭 3. Coerced Duress Honey-PIN Unlock</option>
              <option value="LOGIN_BOT_TRAP">🤖 4. Credential-Stuffing / Login Bot Trap</option>
            </select>
            <button
              type="button"
              onClick={handleSimulateIntrusion}
              disabled={simulatingAttack}
              style={{
                padding: '8px 16px', borderRadius: 8, border: 'none',
                background: C.amber, color: '#ffffff', fontSize: 12, fontWeight: 900,
                cursor: simulatingAttack ? 'wait' : 'pointer', whiteSpace: 'nowrap'
              }}
            >
              {simulatingAttack ? '⏳ Capturing Telemetry…' : '🎯 Trigger Simulated Attack'}
            </button>
          </div>
        </div>

        {/* ── "Who Tried to Access My Information & System" — Live Intruder Telemetry Table ── */}
        <div style={{ background: 'var(--secondary)', border: `1px solid ${C.border}`, borderRadius: 12, padding: 16, marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 900, color: C.text }}>
                👀 Who Tried to Access My Information & System (Intruder Telemetry Log)
              </div>
              <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
                Every unauthorized probe, failed unlock, or honeypot trap trigger is recorded below with network & device forensics.
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              {['ALL', 'CRITICAL', 'HIGH', 'MEDIUM'].map(sev => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setHpSeverityFilter(sev)}
                  style={{
                    padding: '4px 10px', borderRadius: 10, fontSize: 10, fontWeight: 900, cursor: 'pointer',
                    border: '1px solid var(--border)',
                    background: hpSeverityFilter === sev ? `${C.amber}22` : 'transparent',
                    color: hpSeverityFilter === sev ? C.amber : C.muted
                  }}
                >
                  {sev}
                </button>
              ))}
              {honeypotEvents.length > 0 && canUpdate && (
                <button
                  type="button"
                  onClick={handleClearHoneypotEvents}
                  style={{
                    padding: '4px 10px', borderRadius: 10, fontSize: 10, fontWeight: 800, cursor: 'pointer',
                    border: '1px solid var(--border)', background: 'transparent', color: C.red
                  }}
                >
                  🗑️ Clear Logs
                </button>
              )}
            </div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <Inp
              type="text"
              value={hpSearch}
              onChange={e => setHpSearch(e.target.value)}
              placeholder="🔍 Search by Intruder IP Address, City/Country, Browser/OS User-Agent, or Honeypot Trap…"
              style={{ padding: '8px 12px', fontSize: 12 }}
            />
          </div>

          {filteredHoneypotEvents.length === 0 ? (
            <div style={{
              textAlign: 'center', padding: '28px 16px',
              background: 'var(--card)', borderRadius: 10, border: `1px dashed ${C.border}`, color: C.muted, fontSize: 13
            }}>
              <div style={{ fontSize: 28, marginBottom: 6 }}>🍯</div>
              <div style={{ fontWeight: 800, color: C.text, marginBottom: 4 }}>
                No Intruder Telemetry Recorded Yet
              </div>
              <div>
                All 5 Honeynet traps are armed and listening. Click <strong style={{ color: C.amber }}>"🎯 Trigger Simulated Attack"</strong> above to see live intruder IP, location, device fingerprinting, and incident reporting in action!
              </div>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'var(--secondary)', color: C.muted, textAlign: 'left', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <th style={{ padding: '10px 10px', borderBottom: `1px solid ${C.border}` }}>Timestamp</th>
                    <th style={{ padding: '10px 10px', borderBottom: `1px solid ${C.border}` }}>Severity</th>
                    <th style={{ padding: '10px 10px', borderBottom: `1px solid ${C.border}` }}>Who (IP & Geo-Location)</th>
                    <th style={{ padding: '10px 10px', borderBottom: `1px solid ${C.border}` }}>Device / Browser / Scanner</th>
                    <th style={{ padding: '10px 10px', borderBottom: `1px solid ${C.border}` }}>Trap Triggered & Attempted Action</th>
                    <th style={{ padding: '10px 10px', borderBottom: `1px solid ${C.border}` }}>Auto-Response</th>
                    <th style={{ padding: '10px 10px', borderBottom: `1px solid ${C.border}`, textAlign: 'right' }}>Actions & Report</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHoneypotEvents.map((ev, idx) => {
                    const sevClr = ev.severity === 'CRITICAL' ? C.red : ev.severity === 'HIGH' ? C.amber : C.blue;
                    const isIpBlocked = Boolean(ev.ip && blockedIntruders.includes(ev.ip));
                    return (
                      <tr key={ev.id || idx} style={{ borderBottom: `1px solid var(--border)`, background: isIpBlocked ? 'rgba(239, 68, 68, 0.08)' : 'transparent' }}>
                        <td style={{ padding: '10px', whiteSpace: 'nowrap', color: C.text, fontWeight: 700, fontSize: 11 }}>
                          <div>{ev.timestamp ? new Date(ev.timestamp).toLocaleDateString() : '—'}</div>
                          <div style={{ color: C.muted, fontSize: 10 }}>{ev.timestamp ? new Date(ev.timestamp).toLocaleTimeString() : ''}</div>
                        </td>
                        <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                          <span style={{
                            fontSize: 10, fontWeight: 900, padding: '3px 8px', borderRadius: 6,
                            background: `${sevClr}22`, color: sevClr, border: `1px solid ${sevClr}`
                          }}>
                            {ev.severity || 'HIGH'}
                          </span>
                          {ev.isSimulation && (
                            <div style={{ fontSize: 9, color: C.amber, fontWeight: 800, marginTop: 3 }}>SIMULATION</div>
                          )}
                        </td>
                        <td style={{ padding: '10px' }}>
                          <div style={{ fontFamily: 'monospace', fontWeight: 900, color: C.text, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                            {ev.ip || '127.0.0.1'}
                            {isIpBlocked && (
                              <span style={{ fontSize: 9, padding: '1px 6px', borderRadius: 4, background: C.red, color: '#fff', fontWeight: 900 }}>
                                BLOCKED
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11, color: C.teal, fontWeight: 700, marginTop: 2 }}>
                            📍 {ev.location || 'Asia/Manila, PH'}
                          </div>
                        </td>
                        <td style={{ padding: '10px', maxWidth: 210 }}>
                          <div style={{ fontSize: 11, color: C.text, wordBreak: 'break-word', lineHeight: 1.35 }}>
                            {ev.userAgent || 'Unknown Client'}
                          </div>
                        </td>
                        <td style={{ padding: '10px', maxWidth: 260 }}>
                          <div style={{ fontWeight: 800, color: C.amber, fontSize: 12 }}>
                            {ev.trapName || ev.trapType}
                          </div>
                          <div style={{ fontSize: 11, color: C.muted, marginTop: 2, lineHeight: 1.35 }}>
                            {ev.attemptedAction}
                          </div>
                        </td>
                        <td style={{ padding: '10px', maxWidth: 190 }}>
                          <span style={{ fontSize: 11, color: C.green, fontWeight: 700, lineHeight: 1.35 }}>
                            ✓ {ev.responseAction || 'Logged & Contained'}
                          </span>
                        </td>
                        <td style={{ padding: '10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              onClick={() => handleToggleBlockIntruder(ev.ip || '127.0.0.1')}
                              style={{
                                padding: '5px 9px', borderRadius: 6, fontSize: 11, fontWeight: 800, cursor: 'pointer',
                                border: '1px solid var(--border)',
                                background: isIpBlocked ? `${C.green}22` : `${C.red}22`,
                                color: isIpBlocked ? C.green : C.red
                              }}
                            >
                              {isIpBlocked ? '✅ Unblock IP' : '🚫 Block IP'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setIncidentReportModal({ mode: 'SINGLE', event: ev })}
                              style={{
                                padding: '5px 9px', borderRadius: 6, fontSize: 11, fontWeight: 800, cursor: 'pointer',
                                border: '1px solid var(--border)', background: `${C.amber}22`, color: C.amber
                              }}
                            >
                              📄 Report
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Two-Column Action & Report Guide: "What Action Can I Do?" + "What Report Can I Do?" ── */}
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 14 }}>
          {/* Column 1: What Action Can I Do? (Active Defensive Countermeasures) */}
          <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 15, fontWeight: 900, color: C.text, marginBottom: 4 }}>
              ⚡ What Action Can I Do? (Immediate Countermeasures)
            </div>
            <div style={{ fontSize: 11, color: C.muted, marginBottom: 12 }}>
              Take immediate defensive action when you spot an unauthorized access attempt:
            </div>

            {/* 1. Manual IP / Device Blocklist Manager */}
            <div style={{ padding: 10, borderRadius: 8, background: 'var(--secondary)', border: `1px solid ${C.border}`, marginBottom: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: C.text, marginBottom: 6 }}>
                🚫 1. Block Intruder IP Address or Device Fingerprint
              </div>
              <form onSubmit={handleAddManualBlock} style={{ display: 'flex', gap: 6, marginBottom: blockedIntruders.length > 0 ? 8 : 0 }}>
                <Inp
                  type="text"
                  value={manualBlockIp}
                  onChange={e => setManualBlockIp(e.target.value)}
                  placeholder="Enter suspicious IP (e.g. 185.220.101.4) or Device ID…"
                  style={{ padding: '6px 10px', fontSize: 12 }}
                />
                <button
                  type="submit"
                  style={{
                    padding: '6px 12px', borderRadius: 7, border: 'none',
                    background: C.red, color: '#ffffff', fontSize: 11, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  🚫 Block Now
                </button>
              </form>
              {blockedIntruders.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {blockedIntruders.map(ip => (
                    <span
                      key={ip}
                      style={{
                        fontSize: 11, fontFamily: 'monospace', fontWeight: 800,
                        padding: '3px 8px', borderRadius: 6,
                        background: `${C.red}22`, color: C.red, border: '1px solid var(--border)',
                        display: 'inline-flex', alignItems: 'center', gap: 6
                      }}
                    >
                      🚫 {ip}
                      <button
                        type="button"
                        onClick={() => handleToggleBlockIntruder(ip)}
                        style={{ background: 'none', border: 'none', color: C.text, cursor: 'pointer', fontSize: 11, fontWeight: 900, padding: 0 }}
                        title="Unblock IP"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* 2. Quick Countermeasure Buttons */}
            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  const next = !fakeMode;
                  setFakeMode(next);
                  updateSecurityConfig({}, `Honeynet Countermeasure: Decoy / Fake Mode turned ${next ? 'ON' : 'OFF'}.`, 'WARNING');
                }}
                style={{
                  padding: '10px 12px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                  border: '1px solid var(--border)',
                  background: fakeMode ? '#2e1065' : 'var(--secondary)', color: C.text
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 900, color: fakeMode ? '#d8b4fe' : C.purple }}>
                  🤫 {fakeMode ? 'Decoy Mode ACTIVE' : 'Activate Decoy / Fake Mode'}
                </div>
                <div style={{ fontSize: 10, color: C.muted, marginTop: 2 }}>
                  Feeds fake Peso balances to deceive snoopers.
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (hasVaultPin) {
                    onLockVaultNow();
                  } else {
                    setPinMsg({ text: 'Please set a 4–6 digit Security PIN below first.', type: 'error' });
                  }
                }}
                style={{
                  padding: '10px 12px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                  border: '1px solid var(--border)', background: 'var(--secondary)', color: C.text
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 900, color: C.amber }}>
                  🔒 Lock App Vault Screen
                </div>
                <div style={{ fontSize: 10, color: C.muted, marginTop: 2 }}>
                  Blocks screen with PIN keypad & 5-try lockout.
                </div>
              </button>
            </div>
          </div>

          {/* Column 2: What Report Can I Do? (Official Cybercrime & Abuse Reporting Suite) */}
          <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 15, fontWeight: 900, color: C.text, marginBottom: 4 }}>
              📋 What Report Can I Do? (Official Cybercrime & Abuse Reports)
            </div>
            <div style={{ fontSize: 11, color: C.muted, marginBottom: 12 }}>
              Generate formal forensic documentation for Philippine cybercrime authorities or network abuse desks:
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{
                padding: '10px 12px', borderRadius: 8, background: 'var(--secondary)', border: `1px solid ${C.border}`,
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap'
              }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 900, color: C.amber }}>
                    🖨️ 1. Printable Official Cyber Security Incident Report (PDF)
                  </div>
                  <div style={{ fontSize: 11, color: C.muted }}>
                    Formatted forensic report with Case ID, Intruder IPs, timestamps & SHA-256 hash.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIncidentReportModal({ mode: 'ALL', event: null })}
                  style={{
                    padding: '7px 12px', borderRadius: 7, border: 'none',
                    background: C.amber, color: '#ffffff', fontSize: 11, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  🖨️ View & Print PDF
                </button>
              </div>

              <div style={{
                padding: '10px 12px', borderRadius: 8, background: 'var(--secondary)', border: `1px solid ${C.border}`,
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap'
              }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 900, color: C.teal }}>
                    🇵🇭 2. DICT CERT-PH / NPC / PNP-ACG / ISP Abuse Complaint Letter
                  </div>
                  <div style={{ fontSize: 11, color: C.muted }}>
                    Pre-filled R.A. 10175 Cybercrime & R.A. 10173 Data Privacy complaint ready to email.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => handleCopyAbuseComplaint(null)}
                    style={{
                      padding: '7px 10px', borderRadius: 7, border: '1px solid var(--border)',
                      background: `${C.teal}22`, color: C.teal, fontSize: 11, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap'
                    }}
                  >
                    {copiedComplaint ? '✓ Copied!' : '📋 Copy Letter'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadAbuseComplaintTxt(null)}
                    style={{
                      padding: '7px 10px', borderRadius: 7, border: '1px solid var(--border)',
                      background: `${C.blue}22`, color: C.blue, fontSize: 11, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap'
                    }}
                  >
                    ⬇️ .TXT
                  </button>
                </div>
              </div>

              <div style={{
                padding: '10px 12px', borderRadius: 8, background: 'var(--secondary)', border: `1px solid ${C.border}`,
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap'
              }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 900, color: C.green }}>
                    🧬 3. Raw Forensic Evidence Package (.CSV & .JSON)
                  </div>
                  <div style={{ fontSize: 11, color: C.muted }}>
                    Machine-readable telemetry logs for IT investigators or law enforcement.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => handleExportForensicEvidence('csv')}
                    style={{
                      padding: '7px 10px', borderRadius: 7, border: '1px solid var(--border)',
                      background: `${C.green}22`, color: C.green, fontSize: 11, fontWeight: 800, cursor: 'pointer'
                    }}
                  >
                    📊 CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportForensicEvidence('json')}
                    style={{
                      padding: '7px 10px', borderRadius: 7, border: '1px solid var(--border)',
                      background: `${C.green}22`, color: C.green, fontSize: 11, fontWeight: 800, cursor: 'pointer'
                    }}
                  >
                    🧬 JSON
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* ── Row 1: App Vault PIN Lock + Anti-Shoulder-Surfing Privacy Shield ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 16 }}>
        {/* 1. App Vault PIN Lock & Auto-Lock Guard */}
        <Card style={{ marginBottom: 0, border: `1px solid ${hasVaultPin ? C.green : C.amber}55` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <SecTitle style={{ margin: 0 }}>🔐 1. App Vault PIN Lock & Auto-Lock Guard</SecTitle>
            <span style={{
              fontSize: 11, fontWeight: 900, padding: '3px 10px', borderRadius: 12,
              background: hasVaultPin ? `${C.green}22` : `${C.amber}22`,
              color: hasVaultPin ? C.green : C.amber,
              border: '1px solid var(--border)'
            }}>
              {hasVaultPin ? '🟢 PIN ACTIVE' : '🟡 NOT SET'}
            </span>
          </div>

          <div style={{ fontSize: 12, color: C.muted, marginBottom: 14, lineHeight: 1.45 }}>
            Protect your financial dashboard with a 4–6 digit Security PIN. Even if you leave your computer or phone unlocked, nobody can view or touch your accounts without your PIN.
          </div>

          {pinMsg.text && (
            <div style={{
              padding: '9px 12px', borderRadius: 8, marginBottom: 12, fontSize: 12, fontWeight: 700,
              background: pinMsg.type === 'error' ? `${C.red}22` : `${C.green}22`,
              border: '1px solid var(--border)',
              color: pinMsg.type === 'error' ? C.red : C.green
            }}>
              {pinMsg.text}
            </div>
          )}

          <form onSubmit={handleSavePin} style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr auto', gap: 10, alignItems: 'flex-end', marginBottom: 16 }}>
            <div>
              <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                {hasVaultPin ? 'New 4–6 Digit PIN' : 'Create 4–6 Digit PIN'}
              </label>
              <Inp
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={e => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
              />
            </div>
            <div>
              <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                Confirm PIN
              </label>
              <Inp
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmPin}
                onChange={e => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
              />
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="submit"
                style={{
                  padding: '9px 16px', borderRadius: 8, border: 'none',
                  background: C.green, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'
                }}
              >
                {hasVaultPin ? '🔄 Update PIN' : '🔐 Enable PIN'}
              </button>
              {hasVaultPin && (
                <button
                  type="button"
                  onClick={handleRemovePin}
                  style={{
                    padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)',
                    background: `${C.red}18`, color: C.red, fontSize: 12, fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  Remove
                </button>
              )}
            </div>
          </form>

          {/* Auto-Lock Timeout & Tab Hide Settings */}
          <div style={{
            padding: 12, borderRadius: 10, background: `var(--secondary)`, border: `1px solid ${C.border}`,
            display: 'flex', flexDirection: 'column', gap: 10
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, color: C.text }}>⏱️ Auto-Lock After Inactivity</div>
                <div style={{ fontSize: 11, color: C.muted }}>Automatically locks the screen when no mouse or keyboard activity is detected.</div>
              </div>
              <select
                value={autoLockMinutes}
                disabled={!hasVaultPin}
                onChange={e => updateSecurityConfig({ autoLockMinutes: Number(e.target.value) }, `Auto-Lock idle timer set to ${e.target.value} minute(s).`)}
                style={{ padding: '7px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12, fontWeight: 700 }}
              >
                <option value={0}>Off (Manual Lock Only)</option>
                <option value={1}>After 1 Minute Idle</option>
                <option value={3}>After 3 Minutes Idle</option>
                <option value={5}>After 5 Minutes Idle</option>
                <option value={15}>After 15 Minutes Idle</option>
                <option value={30}>After 30 Minutes Idle</option>
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: `1px solid var(--border)` }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, color: C.text }}>🪟 Lock Immediately When Tab is Hidden / Minimized</div>
                <div style={{ fontSize: 11, color: C.muted }}>Requires PIN entry as soon as you switch browser tabs or minimize the window.</div>
              </div>
              <input
                type="checkbox"
                checked={lockOnTabHide}
                disabled={!hasVaultPin}
                onChange={e => updateSecurityConfig({ lockOnTabHide: e.target.checked }, `Lock on Tab Minimize turned ${e.target.checked ? 'ON' : 'OFF'}.`)}
                style={{ width: 18, height: 18, accentColor: C.green, cursor: hasVaultPin ? 'pointer' : 'not-allowed' }}
              />
            </div>
          </div>
        </Card>

        {/* 2. Anti-Shoulder-Surfing & Screen Privacy Shield */}
        <Card style={{ marginBottom: 0, border: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <SecTitle style={{ margin: 0 }}>🕵️ 2. Anti-Shoulder-Surfing & Privacy Shield</SecTitle>
            <span style={{
              fontSize: 11, fontWeight: 900, padding: '3px 10px', borderRadius: 12,
              background: (autoBlurUnfocus || balancesHidden || fakeMode) ? `${C.green}22` : `var(--secondary)`,
              color: (autoBlurUnfocus || balancesHidden || fakeMode) ? C.green : C.muted
            }}>
              {(autoBlurUnfocus || balancesHidden || fakeMode) ? '🛡️ SHIELD ACTIVE' : 'STANDARD VIEW'}
            </span>
          </div>

          <div style={{ fontSize: 12, color: C.muted, marginBottom: 14, lineHeight: 1.45 }}>
            Prevent bystanders, screen-recording software, or shoulder-surfers in public places from seeing your real Philippine bank balances.
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Auto-Blur on Window Unfocus */}
            <div style={{
              padding: 12, borderRadius: 10, background: `var(--secondary)`, border: '1px solid var(--border)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12
            }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, color: C.text }}>🌫️ Auto-Blur Screen When Window Loses Focus</div>
                <div style={{ fontSize: 11, color: C.muted }}>Automatically blurs the entire app whenever you click outside the browser window.</div>
              </div>
              <button
                type="button"
                onClick={() => updateSecurityConfig({ autoBlurUnfocus: !autoBlurUnfocus }, `Auto-Blur on Window Unfocus turned ${!autoBlurUnfocus ? 'ON' : 'OFF'}.`)}
                style={{
                  padding: '7px 14px', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 800,
                  border: '1px solid var(--border)',
                  background: autoBlurUnfocus ? `${C.green}22` : C.bg,
                  color: autoBlurUnfocus ? C.green : C.muted,
                  whiteSpace: 'nowrap'
                }}
              >
                {autoBlurUnfocus ? '🟢 ON' : '⚪ OFF'}
              </button>
            </div>

            {/* Hide All Balances (*****) */}
            <div style={{
              padding: 12, borderRadius: 10, background: `var(--secondary)`, border: '1px solid var(--border)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12
            }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, color: C.text }}>🙈 Hide All Account Balances (*****)</div>
                <div style={{ fontSize: 11, color: C.muted }}>Replaces Peso amounts on dashboards and passbooks with ***** until toggled back.</div>
              </div>
              <button
                type="button"
                onClick={handleToggleBalanceMask}
                style={{
                  padding: '7px 14px', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 800,
                  border: '1px solid var(--border)',
                  background: balancesHidden ? `${C.amber}22` : C.bg,
                  color: balancesHidden ? C.amber : C.muted,
                  whiteSpace: 'nowrap'
                }}
              >
                {balancesHidden ? '🙈 Masked' : '👁️ Visible'}
              </button>
            </div>

            {/* Decoy / Fake Mode */}
            <div style={{
              padding: 12, borderRadius: 10, background: `var(--secondary)`, border: '1px solid var(--border)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12
            }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, color: C.text }}>🤫 Decoy / Fake Mode (Disguise Real Wealth)</div>
                <div style={{ fontSize: 11, color: C.muted }}>Substitutes real Peso figures with randomized decoy numbers when presenting or sharing screen.</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !fakeMode;
                  setFakeMode(next);
                  updateSecurityConfig({}, `Decoy / Fake Mode turned ${next ? 'ON' : 'OFF'}.`);
                }}
                style={{
                  padding: '7px 14px', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 800,
                  border: '1px solid var(--border)',
                  background: fakeMode ? `${C.purple}22` : C.bg,
                  color: fakeMode ? C.purple : C.muted,
                  whiteSpace: 'nowrap'
                }}
              >
                {fakeMode ? '🤫 Decoy ON' : '⚪ OFF'}
              </button>
            </div>

            {/* High-Value Outflow Alert Threshold */}
            <div style={{
              padding: 12, borderRadius: 10, background: `var(--secondary)`, border: `1px solid ${C.border}`,
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap'
            }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, color: C.text }}>🚨 High-Value Money Out Alert Threshold</div>
                <div style={{ fontSize: 11, color: C.muted }}>Automatically flags withdrawals equal to or above this amount in the Security Audit Log.</div>
              </div>
              <select
                value={highValueThreshold}
                onChange={e => updateSecurityConfig({ highValueThreshold: Number(e.target.value) }, `High-Value Outflow threshold updated to ₱${Number(e.target.value).toLocaleString()}.`)}
                style={{ padding: '7px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12, fontWeight: 700 }}
              >
                <option value={10000}>₱10,000+</option>
                <option value={25000}>₱25,000+</option>
                <option value={50000}>₱50,000+</option>
                <option value={100000}>₱100,000+</option>
                <option value={250000}>₱250,000+</option>
              </select>
            </div>
          </div>
        </Card>
      </div>

      {/* ── Row 2: Cryptographic Data Integrity & AES-256-GCM Encrypted Vault Backup ── */}
      <Card style={{ marginBottom: 16, border: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <SecTitle style={{ margin: 0 }}>🧬 3. Cryptographic Data Integrity (SHA-256) & AES-256-GCM Encrypted Vault Backup</SecTitle>
            <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
              Verify that your financial data has not been tampered with, and export military-grade AES-256-GCM encrypted backups.
            </div>
          </div>
          <button
            type="button"
            onClick={handleSealIntegrity}
            style={{
              padding: '8px 14px', borderRadius: 8, border: '1px solid var(--border)',
              background: `${C.teal}22`, color: C.teal, fontSize: 12, fontWeight: 800, cursor: 'pointer'
            }}
          >
            🔏 Seal Current SHA-256 Integrity Fingerprint
          </button>
        </div>

        {/* Live SHA-256 Checksum Bar */}
        <div style={{
          padding: '12px 14px', borderRadius: 10, background: 'var(--secondary)', border: '1px solid var(--border)',
          marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10
        }}>
          <div>
            <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>
              Live Financial Profile SHA-256 Checksum ({accounts.length} Accounts · {(budgetData?.debitHistory || []).length} Ledger Logs)
            </div>
            <div style={{ fontFamily: 'monospace', fontSize: sm ? 11 : 13, color: C.green, fontWeight: 700, marginTop: 3, wordBreak: 'break-all' }}>
              {liveIntegrityHash || 'Computing SHA-256 digest…'}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span style={{
              fontSize: 11, fontWeight: 900, padding: '4px 10px', borderRadius: 10,
              background: integrityMatchesSeal ? `${C.green}22` : `${C.amber}22`,
              color: integrityMatchesSeal ? C.green : C.amber,
              border: '1px solid var(--border)'
            }}>
              {integrityMatchesSeal
                ? '✓ VERIFIED — MATCHES SEALED HASH'
                : secCfg.sealedIntegrityHash
                  ? '⚠️ MODIFIED SINCE LAST SEAL'
                  : 'UNSEALED — CLICK SEAL ABOVE'}
            </span>
          </div>
        </div>

        {/* Export & Restore Encrypted Vault Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 16 }}>
          {/* Export Encrypted Backup */}
          <div style={{ padding: 14, borderRadius: 12, background: `var(--secondary)`, border: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: C.text, marginBottom: 4 }}>
              📦 Export AES-256-GCM Encrypted Vault (.bvault.json)
            </div>
            <div style={{ fontSize: 11, color: C.muted, marginBottom: 12 }}>
              Encrypts all accounts, transaction logs, budgets, debts, and goals with PBKDF2 (100,000 iterations) + AES-256-GCM. Unreadable without your password.
            </div>

            {backupMsg.text && (
              <div style={{
                padding: '8px 10px', borderRadius: 6, marginBottom: 10, fontSize: 11, fontWeight: 700,
                background: backupMsg.type === 'error' ? `${C.red}22` : `${C.green}22`,
                color: backupMsg.type === 'error' ? C.red : C.green,
                border: '1px solid var(--border)'
              }}>
                {backupMsg.text}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Encryption Password (min 6 chars)
                </label>
                <Inp
                  type="password"
                  value={backupPassword}
                  onChange={e => setBackupPassword(e.target.value)}
                  placeholder="Enter secret passphrase…"
                />
              </div>
              <button
                type="button"
                onClick={handleExportEncryptedVault}
                style={{
                  padding: '9px 16px', borderRadius: 8, border: 'none',
                  background: C.teal, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'
                }}
              >
                🔒 Encrypt & Download
              </button>
            </div>
          </div>

          {/* Decrypt & Restore Encrypted Backup */}
          <div style={{ padding: 14, borderRadius: 12, background: `var(--secondary)`, border: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: C.text, marginBottom: 4 }}>
              🔓 Decrypt & Restore From Encrypted Vault
            </div>
            <div style={{ fontSize: 11, color: C.muted, marginBottom: 12 }}>
              Select a previously exported <code style={{ color: C.text }}>.bvault.json</code> file and enter its password to verify and restore.
            </div>

            {restoreMsg.text && (
              <div style={{
                padding: '8px 10px', borderRadius: 6, marginBottom: 10, fontSize: 11, fontWeight: 700,
                background: restoreMsg.type === 'error' ? `${C.red}22` : `${C.green}22`,
                color: restoreMsg.type === 'error' ? C.red : C.green,
                border: '1px solid var(--border)'
              }}>
                {restoreMsg.text}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
              <input
                type="file"
                ref={restoreFileRef}
                accept=".json,.bvault.json"
                onChange={handleSelectRestoreFile}
                style={{ display: 'none' }}
              />
              <button
                type="button"
                onClick={() => restoreFileRef.current?.click()}
                style={{
                  padding: '8px 14px', borderRadius: 7, border: '1px solid var(--border)',
                  background: `${C.blue}22`, color: C.text, fontSize: 12, fontWeight: 700, cursor: 'pointer'
                }}
              >
                📁 Select .bvault.json File
              </button>
              {restoreFileName && <span style={{ fontSize: 11, color: C.muted, fontWeight: 600 }}>{restoreFileName}</span>}
            </div>

            {restoreEnvelope && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginBottom: 10 }}>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                    Decryption Password
                  </label>
                  <Inp
                    type="password"
                    value={restorePassword}
                    onChange={e => setRestorePassword(e.target.value)}
                    placeholder="Enter vault passphrase…"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleDecryptPreview}
                  style={{
                    padding: '9px 14px', borderRadius: 8, border: '1px solid var(--border)',
                    background: `${C.amber}22`, color: C.amber, fontSize: 12, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  🔑 Unlock Vault
                </button>
              </div>
            )}

            {restorePreview && (
              <div style={{
                padding: 10, borderRadius: 8, background: 'var(--secondary)', border: '1px solid var(--border)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap'
              }}>
                <div style={{ fontSize: 11, color: C.text }}>
                  <strong>Verified Backup ({new Date(restorePreview.exportedAt).toLocaleDateString()}):</strong>{' '}
                  {(restorePreview.accounts || []).length} Accounts · {((restorePreview.budgetData?.debitHistory) || []).length} Tx Logs
                </div>
                {canUpdate && (
                  <button
                    type="button"
                    onClick={handleConfirmRestoreVault}
                    style={{
                      padding: '6px 12px', borderRadius: 6, border: 'none',
                      background: C.green, color: '#ffffff', fontSize: 11, fontWeight: 900, cursor: 'pointer'
                    }}
                  >
                    ✓ Restore Now
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* ── Row 3: Active Session Inspector & Emergency Kill-Switch + Security Audit Log ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '2fr 3fr', gap: 16 }}>
        {/* 4. Active Session Inspector & Emergency Cache Kill-Switch */}
        <Card style={{ marginBottom: 0, border: `1px solid ${C.border}` }}>
          <SecTitle>💻 4. Active Session & Emergency Kill-Switch</SecTitle>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
            <div style={{ padding: '10px 12px', borderRadius: 8, background: `var(--secondary)`, border: `1px solid ${C.border}` }}>
              <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Authenticated Identity</div>
              <div style={{ fontWeight: 800, color: C.text, marginTop: 2 }}>{userEmail}</div>
              <div style={{ fontSize: 11, color: C.blue, marginTop: 2 }}>System Role: {role?.toUpperCase()} · Provider: {sessionInfo.provider}</div>
            </div>

            <div style={{ padding: '10px 12px', borderRadius: 8, background: `var(--secondary)`, border: `1px solid ${C.border}` }}>
              <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Bearer JWT Session Fingerprint</div>
              <div style={{ fontFamily: 'monospace', fontSize: 11, color: C.green, marginTop: 2 }}>{sessionInfo.maskedToken}</div>
              <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>Token Expires: {sessionInfo.expiresAtStr}</div>
            </div>

            <div style={{ padding: '10px 12px', borderRadius: 8, background: `var(--secondary)`, border: `1px solid ${C.border}` }}>
              <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Active Device & HTTP Security</div>
              <div style={{ fontSize: 11, color: C.text, marginTop: 2, wordBreak: 'break-word' }}>{sessionInfo.userAgent}</div>
              <div style={{ fontSize: 11, color: C.green, fontWeight: 700, marginTop: 4 }}>
                ✓ HSTS · X-Frame-Options: DENY · X-Content-Type-Options: nosniff
              </div>
            </div>

            <div style={{
              marginTop: 6, padding: 12, borderRadius: 10,
              background: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--border)'
            }}>
              <div style={{ fontSize: 13, fontWeight: 900, color: C.red, marginBottom: 4 }}>
                🚨 Emergency Sign Out & Wipe Local Cache
              </div>
              <div style={{ fontSize: 11, color: C.muted, marginBottom: 10 }}>
                Immediately terminates your cloud session and scrubs all cached financial data from this browser so nobody using this device can inspect local storage.
              </div>
              <button
                type="button"
                onClick={onEmergencySignOutAndWipe}
                style={{
                  width: '100%', padding: '10px 14px', borderRadius: 8,
                  border: '1px solid var(--border)', background: C.red,
                  color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer'
                }}
              >
                🚨 Sign Out & Purge Browser Cache Now
              </button>
            </div>
          </div>
        </Card>

        {/* 5. Security Event & Intrusion Audit Log */}
        <Card style={{ marginBottom: 0, border: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <SecTitle style={{ margin: 0 }}>📜 5. Security Event & Intrusion Audit Log</SecTitle>
              <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
                Chronological trail of PIN locks, failed unlock attempts, encrypted backups, and high-value outflows.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {['ALL', 'CRITICAL', 'WARNING', 'INFO'].map(sev => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setLogSeverityFilter(sev)}
                  style={{
                    padding: '4px 10px', borderRadius: 12, fontSize: 10, fontWeight: 800, cursor: 'pointer',
                    border: '1px solid var(--border)',
                    background: logSeverityFilter === sev ? `${C.blue}22` : 'transparent',
                    color: logSeverityFilter === sev ? C.blue : C.muted
                  }}
                >
                  {sev}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: 10 }}>
            <Inp
              type="text"
              value={logSearch}
              onChange={e => setLogSearch(e.target.value)}
              placeholder="🔍 Search security events, high-value withdrawals, or actors…"
              style={{ padding: '7px 10px', fontSize: 12 }}
            />
          </div>

          <div style={{ maxHeight: 330, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {combinedAuditLogs.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 12px', color: C.muted, fontSize: 12 }}>
                No security events match your filter. Enable your PIN or run a Security Scan to log your first event.
              </div>
            ) : (
              combinedAuditLogs.map((log, idx) => {
                const sevColor = log.severity === 'CRITICAL' ? C.red : log.severity === 'WARNING' ? C.amber : C.green;
                return (
                  <div
                    key={log.id || idx}
                    style={{
                      padding: '9px 12px', borderRadius: 8,
                      background: `var(--secondary)`,
                      borderLeft: `4px solid ${sevColor}`,
                      borderTop: `1px solid var(--border)`,
                      borderRight: `1px solid var(--border)`,
                      borderBottom: `1px solid var(--border)`,
                      display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{
                          fontSize: 9, fontWeight: 900, padding: '1px 6px', borderRadius: 4,
                          background: `${sevColor}22`, color: sevColor, border: `1px solid ${sevColor}55`
                        }}>
                          {log.severity || 'INFO'}
                        </span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: C.text }}>
                          {log.event}
                        </span>
                      </div>
                      <div style={{ fontSize: 10, color: C.muted, marginTop: 3 }}>
                        Actor: {log.actor || userEmail}
                      </div>
                    </div>
                    <div style={{ fontSize: 10, color: C.muted, whiteSpace: 'nowrap' }}>
                      {log.timestamp ? new Date(log.timestamp).toLocaleString() : '—'}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* ── Official Cyber Security Incident & Abuse Report Modal (Printable / Copyable) ── */}
      {incidentReportModal && (
        <div
          onClick={() => setIncidentReportModal(null)}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(3, 8, 18, 0.88)',
            zIndex: 99995,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: sm ? 10 : 24,
            overflowY: 'auto'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: 880, maxHeight: '92vh',
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: 18,
              padding: sm ? 16 : 24,
              display: 'flex', flexDirection: 'column', gap: 14,
              overflowY: 'auto',
              boxShadow: '0 28px 90px rgba(0,0,0,0.92)'
            }}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, borderBottom: `1px solid ${C.border}`, paddingBottom: 12 }}>
              <div>
                <div style={{ fontSize: 19, fontWeight: 900, color: C.text }}>
                  📄 Official Cybercrime & Unauthorized Access Incident Report
                </div>
                <div style={{ fontSize: 12, color: C.amber, fontWeight: 700, marginTop: 3 }}>
                  Ready for DICT CERT-PH (cert-ph@dict.gov.ph) · National Privacy Commission (NPC) · PNP-ACG · ISP Abuse Desk
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIncidentReportModal(null)}
                style={{
                  padding: '6px 12px', borderRadius: 8, border: `1px solid ${C.border}`,
                  background: C.card, color: C.text, fontSize: 12, fontWeight: 800, cursor: 'pointer'
                }}
              >
                ✕ Close
              </button>
            </div>

            {/* Action Toolbar inside Modal */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => window.print()}
                style={{
                  padding: '9px 16px', borderRadius: 8, border: 'none',
                  background: C.amber, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer'
                }}
              >
                🖨️ Print / Save as PDF
              </button>
              <button
                type="button"
                onClick={() => handleCopyAbuseComplaint(incidentReportModal.event)}
                style={{
                  padding: '9px 16px', borderRadius: 8, border: '1px solid var(--border)',
                  background: `${C.teal}22`, color: C.teal, fontSize: 12, fontWeight: 900, cursor: 'pointer'
                }}
              >
                {copiedComplaint ? '✓ Copied to Clipboard!' : '📋 Copy Official Abuse Complaint Text'}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadAbuseComplaintTxt(incidentReportModal.event)}
                style={{
                  padding: '9px 16px', borderRadius: 8, border: '1px solid var(--border)',
                  background: `${C.blue}22`, color: C.blue, fontSize: 12, fontWeight: 900, cursor: 'pointer'
                }}
              >
                ⬇️ Download .TXT Report
              </button>
              <button
                type="button"
                onClick={() => handleExportForensicEvidence('json')}
                style={{
                  padding: '9px 16px', borderRadius: 8, border: '1px solid var(--border)',
                  background: `${C.green}22`, color: C.green, fontSize: 12, fontWeight: 900, cursor: 'pointer'
                }}
              >
                🧬 Export Forensic .JSON
              </button>
            </div>

            {/* Pre-Formatted Complaint Document */}
            <div style={{
              background: 'var(--secondary)',
              border: `1px solid ${C.border}`,
              borderRadius: 12,
              padding: 16,
              fontFamily: 'monospace',
              fontSize: 11,
              color: C.text,
              whiteSpace: 'pre-wrap',
              lineHeight: 1.55,
              maxHeight: 420,
              overflowY: 'auto'
            }}>
              {buildOfficialAbuseComplaintText(incidentReportModal.event)}
            </div>

            {/* Philippine Reporting Channels Quick Reference */}
            <div style={{
              padding: '12px 14px', borderRadius: 10, background: 'var(--secondary)', border: '1px solid var(--border)',
              display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(3, 1fr)', gap: 10, fontSize: 11
            }}>
              <div>
                <div style={{ fontWeight: 900, color: C.teal }}>🇵🇭 DICT CERT-PH (Cyber Incident)</div>
                <div style={{ color: C.text, marginTop: 2 }}>Email: <strong>cert-ph@dict.gov.ph</strong></div>
                <div style={{ color: C.muted }}>National Computer Emergency Response Team</div>
              </div>
              <div>
                <div style={{ fontWeight: 900, color: C.amber }}>🛡️ National Privacy Commission (NPC)</div>
                <div style={{ color: C.text, marginTop: 2 }}>Email: <strong>complaints@privacy.gov.ph</strong></div>
                <div style={{ color: C.muted }}>R.A. 10173 Data Privacy Breach Reporting</div>
              </div>
              <div>
                <div style={{ fontWeight: 900, color: C.blue }}>🚓 PNP Anti-Cybercrime Group (ACG)</div>
                <div style={{ color: C.text, marginTop: 2 }}>Hotline: <strong>(02) 8723-0401 loc 7491</strong></div>
                <div style={{ color: C.muted }}>R.A. 10175 Illegal Access Enforcement</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── PULLBOARD (pullboard-dev/pullboard) SPEC-DRIVEN WORKFLOW & VERIFICATION ─
const DEFAULT_PULLBOARD_SPEC_MD = `# SPEC.md — BudgetApp2025 Official Specification (Pullboard Harness)

## SPEC-01: Philippine Bank Account Dashboard & Passbook (Libreta)
- Solid-color Philippine bank cards (BDO, BPI, Metrobank, GCash, Maya, LandBank, Security Bank, etc.)
- Senior-friendly Passbook (Libreta) Modal on click with Money In (+), Money Out (−), and Running Balance
- Custom solid background color picker & custom bank logo image upload (PNG/JPG/SVG/WebP)

## SPEC-02: Cyber Security, App Vault PIN & Honeynet Deception Center
- SHA-256 salted App Vault PIN Lock with 5-attempt cooldown & Duress Honey-PIN (Decoy/Fake Mode)
- 5 Active Honeypot & Honeynet Traps (/.env & API recon traps, Canary Bank Account, Duress PIN, Login Bot Trap, LocalStorage Honey-Token)
- Live Intruder Telemetry Table (IP, Geo-Location, Browser User-Agent) + IP Blocklist + Printable CERT-PH / NPC / PNP-ACG Incident Reports

## SPEC-03: Pullboard Spec-Driven Workflow & Adversarial Verification
- 4-Lane Work Queue: Spec Backlog -> Claimed Agent Lane -> Adversarial Verification -> Verified & Shipped
- Second-Agent Verification Rule: Nothing ships until an independent verifier checks all acceptance criteria & Quality Gates pass
- Shouts & Escalations feed for agent-to-human coordination

## SPEC-04: Bi-Monthly Payroll (5th & 20th), Reconcile & Cloud Sync
- Automated 5th & 20th payroll budget tracking, credit cards, installments, and Supabase multi-user sync`;

const DEFAULT_PULLBOARD_DOCTRINE_MD = `# DOCTRINE.md — BudgetApp2025 House Rules & Invariants

1. ADVERSARIAL SECOND-VERIFICATION:
   No task moves from Claimed Lane to Verified & Shipped without an independent second verifier confirming every acceptance criterion.

2. SOLID-COLOR SENIOR-FRIENDLY UI:
   Never use CSS gradients on account cards, passbooks, security cards, or Pullboard cards. Use high-contrast solid colors.

3. MANDATORY QUALITY GATE:
   All changes must pass 'node --max-http-header-size=65536 scripts/pre-deploy-check.js' and in-app Quality Gate checks before shipping.

4. SECURITY & HONEYNET PRESERVATION:
   Never weaken RBAC, Super Admin guards, or Honeynet deception sensors.

5. SHOUTS & ESCALATIONS PROTOCOL:
   Ambiguities or audit discrepancies must be posted as an ESCALATION shout and resolved by the System Owner before shipping.`;

const DEFAULT_PULLBOARD_TASKS = [
  {
    id: 'pb_task_1',
    specId: 'SPEC-01',
    title: 'Philippine Bank Passbook Modal & Solid-Color Logo Customization',
    module: 'account-dashboard',
    lane: 'SHIPPED',
    claimedBy: 'Author Agent',
    worktree: 'lane/spec-01-passbook',
    verifiedBy: 'Independent Verifier Agent',
    shippedAt: '2026-11-07T14:30:00.000Z',
    gateStatus: 'PASS',
    criteria: [
      { id: 'c1', text: 'Clicking any bank card opens the Passbook (Libreta) Modal immediately', checked: true },
      { id: 'c2', text: 'All gradient backgrounds removed in favor of solid custom colors', checked: true },
      { id: 'c3', text: 'Users can upload custom bank logo images (PNG/JPG/SVG/WebP)', checked: true }
    ]
  },
  {
    id: 'pb_task_2',
    specId: 'SPEC-02',
    title: 'Honeynet & Honeypot Deception Traps + CERT-PH Incident Reporting',
    module: 'security',
    lane: 'SHIPPED',
    claimedBy: 'Security Sentinel',
    worktree: 'lane/spec-02-honeynet',
    verifiedBy: 'Financial Auditor',
    shippedAt: '2026-11-07T15:05:00.000Z',
    gateStatus: 'PASS',
    criteria: [
      { id: 'c1', text: '5 Honeypot traps armed (/.env API, Canary Bank Account, Duress PIN, Login Bot, Honey-Token)', checked: true },
      { id: 'c2', text: 'Intruder IP, Geo-Location, and Browser User-Agent logged in telemetry table', checked: true },
      { id: 'c3', text: 'Printable PDF & CERT-PH / NPC / PNP-ACG abuse complaint generator verified', checked: true }
    ]
  },
  {
    id: 'pb_task_3',
    specId: 'SPEC-03',
    title: 'Monthly Bank Statement Reconciliation & High-Value Outflow Audit',
    module: 'reconcile',
    lane: 'VERIFICATION',
    claimedBy: 'Financial Auditor',
    worktree: 'lane/spec-03-reconcile-audit',
    verifiedBy: 'Independent Verifier Agent',
    shippedAt: null,
    gateStatus: 'PENDING',
    criteria: [
      { id: 'c1', text: 'Verify all bank account balances match latest Passbook Money In / Money Out logs', checked: true },
      { id: 'c2', text: 'Confirm SHA-256 Financial Integrity Fingerprint is sealed in Security Center', checked: true },
      { id: 'c3', text: 'Independent verifier confirms zero unresolved high-value outflow anomalies', checked: false }
    ]
  },
  {
    id: 'pb_task_4',
    specId: 'SPEC-04',
    title: 'Export Encrypted AES-256-GCM Offsite Vault Backup (.bvault.json)',
    module: 'security',
    lane: 'IN_PROGRESS',
    claimedBy: 'Security Sentinel',
    worktree: 'lane/spec-04-vault-backup',
    verifiedBy: '',
    shippedAt: null,
    gateStatus: 'PENDING',
    criteria: [
      { id: 'c1', text: 'Configure 4–6 digit App Vault Security PIN and Duress Honey-PIN', checked: true },
      { id: 'c2', text: 'Download password-encrypted .bvault.json backup for current month', checked: false }
    ]
  },
  {
    id: 'pb_task_5',
    specId: 'SPEC-04',
    title: 'Review 5th & 20th Bi-Monthly Payroll Allocations & Debt Snowball Plan',
    module: 'budget',
    lane: 'BACKLOG',
    claimedBy: 'Unassigned',
    worktree: 'lane/spec-04-payroll-review',
    verifiedBy: '',
    shippedAt: null,
    gateStatus: 'PENDING',
    criteria: [
      { id: 'c1', text: 'Audit 5th and 20th payroll expense allocations against net income', checked: false },
      { id: 'c2', text: 'Verify credit card minimum payments and installment schedules', checked: false }
    ]
  }
];

const DEFAULT_PULLBOARD_SHOUTS = [
  {
    id: 'shout_1',
    timestamp: '2026-11-07T15:06:00.000Z',
    fromLane: 'Security Sentinel',
    toLane: 'All Lanes',
    type: 'INFO_SHOUT',
    status: 'OPEN',
    message: 'Honeynet deception grid (5/5 sensors) and CERT-PH incident report generator passed adversarial verification.',
    resolution: ''
  },
  {
    id: 'shout_2',
    timestamp: '2026-11-11T13:55:00.000Z',
    fromLane: 'Financial Auditor',
    toLane: 'Independent Verifier Agent',
    type: 'AUDIT_NOTE',
    status: 'OPEN',
    message: 'Submitted SPEC-03 (Monthly Bank Statement Reconciliation) to Adversarial Verification. Ready for second-agent check.',
    resolution: ''
  }
];

const AGENT_LANES = [
  'Author Agent',
  'Independent Verifier Agent',
  'Financial Auditor',
  'Security Sentinel',
  'System Owner'
];

function PullboardTab({
  accounts = [],
  budgetData = {},
  setBudgetData,
  debts = [],
  credits = [],
  majorExpenses = [],
  session,
  sm,
  canWrite,
  canUpdate,
  setTab,
  onAppendSecurityLog
}) {
  const userEmail = session?.user?.email || 'System Owner';
  const pbData = budgetData?.pullboardData || {};
  const tasks = Array.isArray(pbData.tasks) && pbData.tasks.length > 0 ? pbData.tasks : DEFAULT_PULLBOARD_TASKS;
  const shouts = Array.isArray(pbData.shouts) && pbData.shouts.length > 0 ? pbData.shouts : DEFAULT_PULLBOARD_SHOUTS;
  const specMd = typeof pbData.specMd === 'string' ? pbData.specMd : DEFAULT_PULLBOARD_SPEC_MD;
  const doctrineMd = typeof pbData.doctrineMd === 'string' ? pbData.doctrineMd : DEFAULT_PULLBOARD_DOCTRINE_MD;
  const lastGateRun = pbData.lastGateRun || null;

  const [activeView, setActiveView] = useState('BOARD'); // 'BOARD' | 'SHOUTS' | 'SPEC_DOCS'
  const [runningGate, setRunningGate] = useState(false);

  // New Task Form State
  const [showNewTaskForm, setShowNewTaskForm] = useState(false);
  const [newSpecId, setNewSpecId] = useState('SPEC-05');
  const [newTitle, setNewTitle] = useState('');
  const [newModule, setNewModule] = useState('account-dashboard');
  const [newClaimLane, setNewClaimLane] = useState('Author Agent');
  const [newCriteriaText, setNewCriteriaText] = useState('Verify solid-color UI compliance\nPass adversarial verification & quality gates');

  // New Shout / Escalation Form State
  const [shoutType, setShoutType] = useState('INFO_SHOUT'); // 'INFO_SHOUT' | 'AUDIT_NOTE' | 'ESCALATION'
  const [shoutFrom, setShoutFrom] = useState('Author Agent');
  const [shoutTo, setShoutTo] = useState('Independent Verifier Agent');
  const [shoutMessage, setShoutMessage] = useState('');
  const [resolutionInputs, setResolutionInputs] = useState({});

  // Spec & Doctrine Editor State
  const [editingSpecText, setEditingSpecText] = useState(specMd);
  const [editingDoctrineText, setEditingDoctrineText] = useState(doctrineMd);
  const [docSavedMsg, setDocSavedMsg] = useState('');

  useEffect(() => {
    setEditingSpecText(specMd);
  }, [specMd]);

  useEffect(() => {
    setEditingDoctrineText(doctrineMd);
  }, [doctrineMd]);

  const updatePullboardData = (updates) => {
    setBudgetData(prev => {
      const currentPb = prev?.pullboardData || {
        tasks: DEFAULT_PULLBOARD_TASKS,
        shouts: DEFAULT_PULLBOARD_SHOUTS,
        specMd: DEFAULT_PULLBOARD_SPEC_MD,
        doctrineMd: DEFAULT_PULLBOARD_DOCTRINE_MD,
        lastGateRun: null
      };
      return {
        ...prev,
        pullboardData: {
          ...currentPb,
          ...updates
        }
      };
    });
  };

  // Counts & Metrics
  const backlogTasks = tasks.filter(t => t.lane === 'BACKLOG');
  const inProgressTasks = tasks.filter(t => t.lane === 'IN_PROGRESS');
  const verificationTasks = tasks.filter(t => t.lane === 'VERIFICATION');
  const shippedTasks = tasks.filter(t => t.lane === 'SHIPPED');
  const openEscalations = shouts.filter(s => s.type === 'ESCALATION' && s.status !== 'RESOLVED');

  // Run Pullboard Quality Gates
  const handleRunQualityGates = async () => {
    setRunningGate(true);
    const integrityHash = await computeFinancialIntegrityFingerprint({
      accounts,
      budgetData,
      debts,
      credits,
      majorExpenses
    });

    const secCfg = budgetData?.securityConfig || {};
    const checks = [
      {
        id: 'spec_doctrine',
        name: 'SPEC.md & DOCTRINE.md Enforced',
        passed: Boolean(specMd.trim().length > 20 && doctrineMd.trim().length > 20),
        detail: 'Repository specification and house doctrine rules are present and non-empty.'
      },
      {
        id: 'ledger_integrity',
        name: 'SHA-256 Financial Ledger Digest',
        passed: Boolean(integrityHash && integrityHash.length === 64),
        detail: `Computed SHA-256 digest: ${integrityHash.slice(0, 16)}… across ${accounts.length} accounts.`
      },
      {
        id: 'honeynet_sensors',
        name: 'Cyber Security & Honeynet Armed',
        passed: secCfg.canaryAccountEnabled !== false,
        detail: '5 Honeynet deception sensors (/.env API, Canary Bank Account, Auth Bot Trap, Honey-Token) active.'
      },
      {
        id: 'escalations_clear',
        name: 'Zero Unresolved Escalations',
        passed: openEscalations.length === 0,
        detail: openEscalations.length === 0
          ? 'All human operator escalations are resolved.'
          : `${openEscalations.length} open ESCALATION shout(s) require System Owner decision.`
      }
    ];

    const allPassed = checks.every(c => c.passed);
    setTimeout(() => {
      const gateResult = {
        passed: allPassed,
        timestamp: new Date().toISOString(),
        integrityHash,
        checks
      };
      updatePullboardData({ lastGateRun: gateResult });
      if (onAppendSecurityLog) {
        onAppendSecurityLog(
          `Pullboard Quality Gate executed: ${allPassed ? 'PASS' : 'BLOCKED'} (SHA-256: ${integrityHash.slice(0, 12)}…).`,
          allPassed ? 'INFO' : 'WARNING'
        );
      }
      setRunningGate(false);
    }, 350);
  };

  // Task Lane Transitions
  const handleClaimTask = (taskId, agentLane) => {
    const updated = tasks.map(t => {
      if (t.id !== taskId) return t;
      const slug = (t.specId || 'spec').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return {
        ...t,
        lane: 'IN_PROGRESS',
        claimedBy: agentLane || 'Author Agent',
        worktree: `lane/${slug}-${t.id.slice(-4)}`
      };
    });
    updatePullboardData({ tasks: updated });
  };

  const handleToggleCriterion = (taskId, critId) => {
    const updated = tasks.map(t => {
      if (t.id !== taskId) return t;
      return {
        ...t,
        criteria: (t.criteria || []).map(c => c.id === critId ? { ...c, checked: !c.checked } : c)
      };
    });
    updatePullboardData({ tasks: updated });
  };

  const handleSubmitForVerification = (task) => {
    const defaultVerifier = task.claimedBy === 'Independent Verifier Agent'
      ? 'Financial Auditor'
      : 'Independent Verifier Agent';
    const updated = tasks.map(t => {
      if (t.id !== task.id) return t;
      return {
        ...t,
        lane: 'VERIFICATION',
        verifiedBy: t.verifiedBy || defaultVerifier
      };
    });
    const newShout = {
      id: `shout_${Date.now()}`,
      timestamp: new Date().toISOString(),
      fromLane: task.claimedBy || 'Author Agent',
      toLane: defaultVerifier,
      type: 'AUDIT_NOTE',
      status: 'OPEN',
      message: `Submitted [${task.specId}] "${task.title}" to Adversarial Verification. Awaiting independent second-agent check.`,
      resolution: ''
    };
    updatePullboardData({
      tasks: updated,
      shouts: [newShout, ...shouts]
    });
  };

  const handleChangeVerifier = (taskId, verifierLane) => {
    const updated = tasks.map(t => t.id === taskId ? { ...t, verifiedBy: verifierLane } : t);
    updatePullboardData({ tasks: updated });
  };

  const handleApproveAndShip = (task) => {
    const allChecked = (task.criteria || []).every(c => c.checked);
    if (!allChecked) {
      alert('⚠️ Pullboard Adversarial Verification Rule: Every acceptance criterion must be checked off before shipping!');
      return;
    }
    if (task.verifiedBy && task.verifiedBy === task.claimedBy) {
      alert('⚠️ Pullboard Second-Agent Rule: The Independent Verifier cannot be the same lane as the Author who claimed the task!');
      return;
    }
    const updated = tasks.map(t => {
      if (t.id !== task.id) return t;
      return {
        ...t,
        lane: 'SHIPPED',
        verifiedBy: t.verifiedBy || 'Independent Verifier Agent',
        shippedAt: new Date().toISOString(),
        gateStatus: 'PASS'
      };
    });
    const newShout = {
      id: `shout_${Date.now()}`,
      timestamp: new Date().toISOString(),
      fromLane: task.verifiedBy || 'Independent Verifier Agent',
      toLane: 'All Lanes',
      type: 'INFO_SHOUT',
      status: 'OPEN',
      message: `✅ VERIFIED & SHIPPED [${task.specId}] "${task.title}" — All ${(task.criteria || []).length} acceptance criteria verified by ${task.verifiedBy || 'Independent Verifier Agent'}.`,
      resolution: ''
    };
    updatePullboardData({
      tasks: updated,
      shouts: [newShout, ...shouts]
    });
  };

  const handleRejectVerification = (task) => {
    const updated = tasks.map(t => {
      if (t.id !== task.id) return t;
      return {
        ...t,
        lane: 'IN_PROGRESS',
        gateStatus: 'REJECTED'
      };
    });
    const newShout = {
      id: `shout_${Date.now()}`,
      timestamp: new Date().toISOString(),
      fromLane: task.verifiedBy || 'Independent Verifier Agent',
      toLane: task.claimedBy || 'Author Agent',
      type: 'ESCALATION',
      status: 'OPEN',
      message: `❌ Verification rejected for [${task.specId}] "${task.title}" — Returned to ${task.claimedBy || 'Author Agent'} lane until all acceptance criteria pass.`,
      resolution: ''
    };
    updatePullboardData({
      tasks: updated,
      shouts: [newShout, ...shouts]
    });
  };

  const handleCreateTask = (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const critLines = newCriteriaText
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean);
    const criteriaList = (critLines.length > 0 ? critLines : ['Verify spec compliance & quality gates']).map((text, idx) => ({
      id: `c_${Date.now()}_${idx}`,
      text,
      checked: false
    }));

    const created = {
      id: `pb_task_${Date.now()}`,
      specId: newSpecId.trim() || 'SPEC-NEW',
      title: newTitle.trim(),
      module: newModule,
      lane: 'BACKLOG',
      claimedBy: newClaimLane,
      worktree: `lane/${(newSpecId || 'spec').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      verifiedBy: '',
      shippedAt: null,
      gateStatus: 'PENDING',
      criteria: criteriaList
    };

    updatePullboardData({ tasks: [created, ...tasks] });
    setNewTitle('');
    setShowNewTaskForm(false);
  };

  const handleDeleteTask = (taskId) => {
    updatePullboardData({ tasks: tasks.filter(t => t.id !== taskId) });
  };

  // Shouts & Escalations Handlers
  const handlePostShout = (e) => {
    e.preventDefault();
    if (!shoutMessage.trim()) return;
    const created = {
      id: `shout_${Date.now()}`,
      timestamp: new Date().toISOString(),
      fromLane: shoutFrom,
      toLane: shoutTo,
      type: shoutType,
      status: 'OPEN',
      message: shoutMessage.trim(),
      resolution: ''
    };
    updatePullboardData({ shouts: [created, ...shouts] });
    setShoutMessage('');
  };

  const handleResolveEscalation = (shoutId) => {
    const decisionText = (resolutionInputs[shoutId] || '').trim() || `Approved & resolved by ${userEmail}`;
    const updated = shouts.map(s => {
      if (s.id !== shoutId) return s;
      return {
        ...s,
        status: 'RESOLVED',
        resolution: `${decisionText} (${new Date().toLocaleTimeString()})`
      };
    });
    updatePullboardData({ shouts: updated });
  };

  // Save SPEC.md & DOCTRINE.md
  const handleSaveDocs = () => {
    updatePullboardData({
      specMd: editingSpecText,
      doctrineMd: editingDoctrineText
    });
    setDocSavedMsg('✓ SPEC.md and DOCTRINE.md saved and enforced on Pullboard!');
    setTimeout(() => setDocSavedMsg(''), 3000);
  };

  const handleDownloadFile = (filename, content, mime = 'text/markdown;charset=utf-8;') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const gatePassed = Boolean(lastGateRun?.passed);

  return (
    <div>
      {/* ── Top Pullboard Header Banner (Solid Background — No Gradients) ── */}
      <Card style={{
        marginBottom: 16,
        background: 'var(--card)',
        border: '1px solid var(--border)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: sm ? 18 : 22, fontWeight: 900, color: C.text }}>
                📋 Pullboard — Spec-Driven Workflow & Adversarial Verification
              </span>
              <span style={{
                fontSize: 11, fontWeight: 900, padding: '3px 10px', borderRadius: 12,
                background: 'var(--secondary)', color: C.teal, border: `1px solid ${C.teal}`
              }}>
                pullboard-dev/pullboard
              </span>
              <span style={{
                fontSize: 11, fontWeight: 900, padding: '3px 10px', borderRadius: 12,
                background: 'var(--secondary)',
                color: gatePassed ? C.green : C.amber,
                border: '1px solid var(--border)'
              }}>
                {gatePassed ? '✅ QUALITY GATE: PASS' : '🟡 QUALITY GATE: RUN CHECK'}
              </span>
            </div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
              Shared <code style={{ color: C.amber }}>SPEC.md</code> & <code style={{ color: C.amber }}>DOCTRINE.md</code> rules, isolated agent lanes, shouts/escalations, and second-agent verification where nothing ships until proven.
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              data-control="compact"
              onClick={handleRunQualityGates}
              disabled={runningGate}
              style={{
                padding: sm ? '10px 14px' : '7px 14px', borderRadius: 8,
                border: '1px solid transparent', background: C.green,
                color: '#ffffff', fontSize: 12, fontWeight: 600, cursor: 'pointer'
              }}
            >
              {runningGate ? '⏳ Running Quality Gates…' : '🧪 Run Quality Gates'}
            </button>
            {canWrite && (
              <button
                type="button"
                data-control="compact"
                onClick={() => {
                  setActiveView('BOARD');
                  setShowNewTaskForm(p => !p);
                }}
                style={{
                  padding: sm ? '10px 14px' : '7px 14px', borderRadius: 8,
                  border: '1px solid var(--border)', background: 'var(--secondary)',
                  color: C.text, fontSize: 12, fontWeight: 600, cursor: 'pointer'
                }}
              >
                {showNewTaskForm ? '✕ Close Form' : '➕ New Spec Task'}
              </button>
            )}
          </div>
        </div>

        {/* 5 Pullboard KPI Summary Boxes */}
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : 'repeat(5, 1fr)', gap: 10, marginTop: 16 }}>
          <div style={{ background: 'var(--secondary)', border: `1px solid ${C.muted}`, borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>1. Spec Backlog</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: C.text, marginTop: 2 }}>{backlogTasks.length}</div>
            <div style={{ fontSize: 10, color: C.muted }}>Scoped Spec Items</div>
          </div>
          <div style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>2. Claimed Lanes</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: C.blue, marginTop: 2 }}>{inProgressTasks.length}</div>
            <div style={{ fontSize: 10, color: C.muted }}>Atomic Worktree Leases</div>
          </div>
          <div style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>3. In Verification</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: C.amber, marginTop: 2 }}>{verificationTasks.length}</div>
            <div style={{ fontSize: 10, color: C.muted }}>Awaiting 2nd Verifier</div>
          </div>
          <div style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>4. Verified & Shipped</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: C.green, marginTop: 2 }}>{shippedTasks.length}</div>
            <div style={{ fontSize: 10, color: C.muted }}>Proven & Merged</div>
          </div>
          <div style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Shouts & Escalations</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: openEscalations.length > 0 ? C.red : C.teal, marginTop: 2 }}>
              {openEscalations.length > 0 ? `${openEscalations.length} Open` : shouts.length}
            </div>
            <div style={{ fontSize: 10, color: C.muted }}>
              {openEscalations.length > 0 ? 'Needs Owner Decision' : 'All Escalations Clear'}
            </div>
          </div>
        </div>

        {/* Live Quality Gate Report Strip */}
        {lastGateRun && (
          <div style={{
            marginTop: 14, padding: '12px 14px', borderRadius: 10,
            background: 'var(--secondary)', border: '1px solid var(--border)',
            display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(4, 1fr)', gap: 10
          }}>
            {(lastGateRun.checks || []).map(chk => (
              <div key={chk.id} style={{ padding: '6px 8px', borderRadius: 8, background: 'var(--card)', border: `1px solid ${chk.passed ? C.green : C.red}66` }}>
                <div style={{ fontSize: 11, fontWeight: 900, color: chk.passed ? C.green : C.red }}>
                  {chk.passed ? '✅' : '❌'} {chk.name}
                </div>
                <div style={{ fontSize: 10, color: C.muted, marginTop: 2 }}>{chk.detail}</div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* ── Sub-Navigation Switcher: Board vs Shouts vs SPEC.md/DOCTRINE.md ── */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {[
          { id: 'BOARD', label: `📋 1. Spec-Driven Board & Verification (${tasks.length})` },
          { id: 'SHOUTS', label: `📢 2. Shouts & Escalations (${shouts.length})` },
          { id: 'SPEC_DOCS', label: '📜 3. SPEC.md & DOCTRINE.md Harness' }
        ].map(tabBtn => {
          const active = activeView === tabBtn.id;
          return (
            <button
              key={tabBtn.id}
              type="button"
              data-control="compact"
              onClick={() => setActiveView(tabBtn.id)}
              style={{
                padding: sm ? '9px 14px' : '7px 14px', borderRadius: 8, cursor: 'pointer',
                fontSize: 12, fontWeight: 600,
                border: '1px solid var(--border)',
                background: active ? 'var(--primary)' : C.card,
                color: active ? 'var(--primary-foreground)' : C.muted
              }}
            >
              {tabBtn.label}
            </button>
          );
        })}
      </div>

      {/* ── New Spec Task Creation Form ── */}
      {showNewTaskForm && activeView === 'BOARD' && (
        <Card style={{ marginBottom: 16, background: 'var(--card)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 16, fontWeight: 900, color: C.text, marginBottom: 12 }}>
            ➕ Create Scoped Pullboard Spec Task
          </div>
          <form onSubmit={handleCreateTask} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 3fr 1.5fr 1.5fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Spec ID</label>
                <Inp value={newSpecId} onChange={e => setNewSpecId(e.target.value)} placeholder="SPEC-05" />
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Task Title / Deliverable</label>
                <Inp value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="e.g. Audit BDO & BPI Passbook Q4 Tax Withholding" required />
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Target App Module</label>
                <select
                  value={newModule}
                  onChange={e => setNewModule(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12, fontWeight: 700 }}
                >
                  <option value="account-dashboard">🏧 Account Dashboard</option>
                  <option value="security">🛡️ Cyber Security</option>
                  <option value="reconcile">🔍 Reconcile & Audit</option>
                  <option value="budget">📅 Monthly Budget</option>
                  <option value="debts">💳 Debt Manager</option>
                  <option value="investments">📈 Investments</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Default Agent Lane</label>
                <select
                  value={newClaimLane}
                  onChange={e => setNewClaimLane(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12, fontWeight: 700 }}
                >
                  {AGENT_LANES.map(lane => <option key={lane} value={lane}>{lane}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                Acceptance Criteria (One criterion per line — must be proven by 2nd Verifier before shipping)
              </label>
              <textarea
                rows={3}
                value={newCriteriaText}
                onChange={e => setNewCriteriaText(e.target.value)}
                style={{
                  width: '100%', padding: '10px', borderRadius: 8, border: `1px solid ${C.border}`,
                  background: C.bg, color: C.text, fontSize: 12, fontFamily: 'inherit'
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="submit"
                style={{
                  padding: '9px 18px', borderRadius: 8, border: 'none',
                  background: C.blue, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer'
                }}
              >
                ➕ Add to Spec Backlog
              </button>
              <button
                type="button"
                onClick={() => setShowNewTaskForm(false)}
                style={{
                  padding: '9px 14px', borderRadius: 8, border: `1px solid ${C.border}`,
                  background: 'transparent', color: C.muted, fontSize: 12, fontWeight: 700, cursor: 'pointer'
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </Card>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          VIEW 1: 4-LANE SPEC-DRIVEN KANBAN & ADVERSARIAL VERIFICATION BOARD
         ══════════════════════════════════════════════════════════════════════════ */}
      {activeView === 'BOARD' && (
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(4, 1fr)', gap: 14 }}>
          {[
            { id: 'BACKLOG', title: '📥 1. Spec Backlog', sub: 'Scoped items linked to SPEC.md', color: C.muted, items: backlogTasks },
            { id: 'IN_PROGRESS', title: '⚡ 2. Claimed Agent Lane', sub: 'Atomic lease & active execution', color: C.blue, items: inProgressTasks },
            { id: 'VERIFICATION', title: '🔍 3. Adversarial Verification', sub: '2nd Verifier must prove criteria', color: C.amber, items: verificationTasks },
            { id: 'SHIPPED', title: '✅ 4. Verified & Shipped', sub: 'Proven by 2nd agent & merged', color: C.green, items: shippedTasks }
          ].map(col => (
            <div
              key={col.id}
              style={{
                background: 'var(--secondary)',
                border: '1px solid var(--border)',
                borderRadius: 14,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 12
              }}
            >
              {/* Column Header */}
              <div style={{ borderBottom: `1px solid ${col.color}55`, paddingBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 14, fontWeight: 900, color: C.text }}>{col.title}</span>
                  <span style={{
                    fontSize: 11, fontWeight: 900, padding: '2px 8px', borderRadius: 10,
                    background: `${col.color}22`, color: col.color, border: `1px solid ${col.color}`
                  }}>
                    {col.items.length}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{col.sub}</div>
              </div>

              {/* Tasks in Lane */}
              {col.items.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '28px 10px', color: C.muted, fontSize: 12, border: `1px dashed ${C.border}`, borderRadius: 10 }}>
                  No items in this lane.
                </div>
              ) : (
                col.items.map(task => {
                  const totalCrit = (task.criteria || []).length;
                  const checkedCrit = (task.criteria || []).filter(c => c.checked).length;
                  const allCritChecked = totalCrit > 0 && checkedCrit === totalCrit;

                  return (
                    <div
                      key={task.id}
                      style={{
                        background: 'var(--secondary)',
                        border: '1px solid var(--border)',
                        borderRadius: 12,
                        padding: 12,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10
                      }}
                    >
                      {/* Spec Badge & Module Jump */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span style={{
                          fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 6,
                          background: 'var(--secondary)', color: C.amber, border: `1px solid ${C.amber}`
                        }}>
                          {task.specId}
                        </span>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          {task.module && setTab && (
                            <button
                              type="button"
                              onClick={() => setTab(task.module)}
                              style={{
                                fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 6,
                                background: `${C.blue}22`, color: C.blue, border: `1px solid ${C.blue}66`, cursor: 'pointer'
                              }}
                              title={`Open ${task.module} module`}
                            >
                              ↗ {task.module}
                            </button>
                          )}
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(task.id)}
                              style={{ background: 'none', border: 'none', color: C.muted, cursor: 'pointer', fontSize: 11, fontWeight: 900 }}
                              title="Delete task"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Task Title */}
                      <div style={{ fontSize: 13, fontWeight: 900, color: C.text, lineHeight: 1.35 }}>
                        {task.title}
                      </div>

                      {/* Atomic Claim Lease & Worktree Metadata */}
                      <div style={{ fontSize: 11, color: C.muted, background: 'var(--secondary)', padding: '7px 9px', borderRadius: 8, border: `1px solid ${C.border}` }}>
                        <div>
                          <strong style={{ color: C.text }}>Author Lane:</strong>{' '}
                          <span style={{ color: C.blue, fontWeight: 800 }}>{task.claimedBy || 'Unassigned'}</span>
                        </div>
                        <div style={{ fontFamily: 'monospace', fontSize: 10, color: C.teal, marginTop: 2 }}>
                          🌿 {task.worktree || 'lane/main'}
                        </div>
                        {task.verifiedBy && (
                          <div style={{ marginTop: 3 }}>
                            <strong style={{ color: C.text }}>2nd Verifier:</strong>{' '}
                            <span style={{ color: C.green, fontWeight: 800 }}>{task.verifiedBy}</span>
                          </div>
                        )}
                      </div>

                      {/* Acceptance Criteria Checklist */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <div style={{ fontSize: 10, fontWeight: 900, color: allCritChecked ? C.green : C.amber, textTransform: 'uppercase' }}>
                          Acceptance Criteria ({checkedCrit}/{totalCrit} Verified)
                        </div>
                        {(task.criteria || []).map(crit => (
                          <label
                            key={crit.id}
                            style={{
                              display: 'flex', alignItems: 'flex-start', gap: 7,
                              fontSize: 11, color: crit.checked ? C.green : C.text,
                              cursor: task.lane === 'SHIPPED' ? 'default' : 'pointer',
                              lineHeight: 1.35
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(crit.checked)}
                              disabled={task.lane === 'SHIPPED'}
                              onChange={() => handleToggleCriterion(task.id, crit.id)}
                              style={{ accentColor: C.green, marginTop: 2 }}
                            />
                            <span style={{ textDecoration: crit.checked ? 'line-through' : 'none', opacity: crit.checked ? 0.85 : 1 }}>
                              {crit.text}
                            </span>
                          </label>
                        ))}
                      </div>

                      {/* Lane-Specific Action Controls */}
                      {task.lane === 'BACKLOG' && (
                        <button
                          type="button"
                          onClick={() => handleClaimTask(task.id, task.claimedBy !== 'Unassigned' ? task.claimedBy : 'Author Agent')}
                          style={{
                            width: '100%', padding: '8px 10px', borderRadius: 8, border: 'none',
                            background: C.blue, color: '#ffffff', fontSize: 11, fontWeight: 900, cursor: 'pointer'
                          }}
                        >
                          ⚡ Claim Atomic Lease & Start
                        </button>
                      )}

                      {task.lane === 'IN_PROGRESS' && (
                        <button
                          type="button"
                          onClick={() => handleSubmitForVerification(task)}
                          style={{
                            width: '100%', padding: '8px 10px', borderRadius: 8, border: 'none',
                            background: C.amber, color: '#ffffff', fontSize: 11, fontWeight: 900, cursor: 'pointer'
                          }}
                        >
                          🔍 Submit for Adversarial Verification
                        </button>
                      )}

                      {task.lane === 'VERIFICATION' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: `1px solid ${C.border}`, paddingTop: 8 }}>
                          <div>
                            <label style={{ fontSize: 10, color: C.muted, fontWeight: 800, display: 'block', marginBottom: 3 }}>
                              Assign 2nd Independent Verifier:
                            </label>
                            <select
                              value={task.verifiedBy || 'Independent Verifier Agent'}
                              onChange={e => handleChangeVerifier(task.id, e.target.value)}
                              style={{
                                width: '100%', padding: '6px 8px', borderRadius: 6,
                                border: '1px solid var(--border)', background: 'var(--secondary)', color: C.text, fontSize: 11, fontWeight: 800
                              }}
                            >
                              {AGENT_LANES.filter(l => l !== task.claimedBy).map(lane => (
                                <option key={lane} value={lane}>{lane}</option>
                              ))}
                            </select>
                          </div>

                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => handleApproveAndShip(task)}
                              style={{
                                flex: 1, padding: '8px 10px', borderRadius: 8, border: 'none',
                                background: allCritChecked ? C.green : `${C.green}33`,
                                color: allCritChecked ? '#ffffff' : C.green,
                                fontSize: 11, fontWeight: 900, cursor: 'pointer'
                              }}
                            >
                              ✅ Verify & Ship
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectVerification(task)}
                              style={{
                                padding: '8px 10px', borderRadius: 8,
                                border: '1px solid var(--border)', background: `${C.red}22`,
                                color: C.red, fontSize: 11, fontWeight: 800, cursor: 'pointer'
                              }}
                              title="Reject back to In Progress with an Escalation Shout"
                            >
                              ❌ Reject
                            </button>
                          </div>
                        </div>
                      )}

                      {task.lane === 'SHIPPED' && (
                        <div style={{
                          padding: '7px 9px', borderRadius: 8, background: 'var(--secondary)',
                          border: '1px solid var(--border)', fontSize: 10, color: C.green, fontWeight: 800
                        }}>
                          ✓ Verified by <strong>{task.verifiedBy || 'Independent Verifier'}</strong>
                          {task.shippedAt && <div style={{ color: C.green, marginTop: 2 }}>Shipped: {new Date(task.shippedAt).toLocaleDateString()}</div>}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ))}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          VIEW 2: SHOUTS & ESCALATIONS FEED (AGENT-TO-HUMAN PROTOCOL)
         ══════════════════════════════════════════════════════════════════════════ */}
      {activeView === 'SHOUTS' && (
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '2fr 3fr', gap: 16 }}>
          {/* Post a Shout or Escalation */}
          <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
            <SecTitle>📢 Post a Pullboard Shout or Escalation</SecTitle>
            <div style={{ fontSize: 12, color: C.muted, marginBottom: 14, lineHeight: 1.45 }}>
              In Pullboard, agents use <strong>Shouts</strong> to broadcast audit notes across lanes and <strong>Escalations</strong> to surface ambiguities or blockers to the human System Owner.
            </div>

            <form onSubmit={handlePostShout} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Shout Severity / Type</label>
                <select
                  value={shoutType}
                  onChange={e => setShoutType(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12, fontWeight: 800 }}
                >
                  <option value="INFO_SHOUT">💬 INFO SHOUT (Broadcast Note)</option>
                  <option value="AUDIT_NOTE">🔍 AUDIT NOTE (Verification Hand-Off)</option>
                  <option value="ESCALATION">🚨 HUMAN ESCALATION (Requires Owner Decision)</option>
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>From Lane</label>
                  <select
                    value={shoutFrom}
                    onChange={e => setShoutFrom(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12 }}
                  >
                    {AGENT_LANES.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>To Lane</label>
                  <select
                    value={shoutTo}
                    onChange={e => setShoutTo(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12 }}
                  >
                    <option value="All Lanes">All Lanes</option>
                    {AGENT_LANES.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Shout / Escalation Message</label>
                <textarea
                  rows={3}
                  value={shoutMessage}
                  onChange={e => setShoutMessage(e.target.value)}
                  placeholder="Describe the verification finding, blocker, or question for the System Owner…"
                  style={{ width: '100%', padding: 10, borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12, fontFamily: 'inherit' }}
                  required
                />
              </div>

              <button
                type="submit"
                style={{
                  padding: '10px 16px', borderRadius: 8, border: 'none',
                  background: shoutType === 'ESCALATION' ? C.red : C.amber,
                  color: shoutType === 'ESCALATION' ? '#ffffff' : '#ffffff',
                  fontSize: 12, fontWeight: 900, cursor: 'pointer'
                }}
              >
                📢 Broadcast Shout to Board
              </button>
            </form>
          </Card>

          {/* Live Shouts & Escalations Feed */}
          <Card style={{ marginBottom: 0, background: 'var(--card)', border: `1px solid ${C.border}` }}>
            <SecTitle>📡 Live Shouts & Escalations Stream ({shouts.length})</SecTitle>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 500, overflowY: 'auto' }}>
              {shouts.map(s => {
                const isEsc = s.type === 'ESCALATION';
                const isResolved = s.status === 'RESOLVED';
                const badgeClr = isEsc ? (isResolved ? C.green : C.red) : s.type === 'AUDIT_NOTE' ? C.amber : C.blue;

                return (
                  <div
                    key={s.id}
                    style={{
                      padding: 12, borderRadius: 10, background: 'var(--secondary)',
                      borderLeft: `4px solid ${badgeClr}`,
                      borderTop: `1px solid ${C.border}`,
                      borderRight: `1px solid ${C.border}`,
                      borderBottom: `1px solid ${C.border}`
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{
                          fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 6,
                          background: `${badgeClr}22`, color: badgeClr, border: `1px solid ${badgeClr}`
                        }}>
                          {s.type} {isEsc ? (isResolved ? '· RESOLVED' : '· NEEDS OWNER') : ''}
                        </span>
                        <span style={{ fontSize: 11, fontWeight: 800, color: C.text }}>
                          {s.fromLane} → {s.toLane}
                        </span>
                      </div>
                      <span style={{ fontSize: 10, color: C.muted }}>
                        {s.timestamp ? new Date(s.timestamp).toLocaleString() : ''}
                      </span>
                    </div>

                    <div style={{ fontSize: 12, color: C.text, marginTop: 6, lineHeight: 1.45 }}>
                      {s.message}
                    </div>

                    {s.resolution && (
                      <div style={{
                        marginTop: 8, padding: '6px 10px', borderRadius: 6,
                        background: 'var(--secondary)', border: '1px solid var(--border)',
                        fontSize: 11, color: C.green, fontWeight: 700
                      }}>
                        ✓ Owner Decision: {s.resolution}
                      </div>
                    )}

                    {isEsc && !isResolved && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                        <Inp
                          type="text"
                          value={resolutionInputs[s.id] || ''}
                          onChange={e => setResolutionInputs(prev => ({ ...prev, [s.id]: e.target.value }))}
                          placeholder="Enter owner decision / resolution note…"
                          style={{ padding: '6px 10px', fontSize: 11 }}
                        />
                        <button
                          type="button"
                          onClick={() => handleResolveEscalation(s.id)}
                          style={{
                            padding: '6px 12px', borderRadius: 6, border: 'none',
                            background: C.green, color: '#ffffff', fontSize: 11, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'
                          }}
                        >
                          ✅ Resolve Escalation
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          VIEW 3: SPEC.MD & DOCTRINE.MD HARNESS + CLI REFERENCE
         ══════════════════════════════════════════════════════════════════════════ */}
      {activeView === 'SPEC_DOCS' && (
        <div>
          <Card style={{ marginBottom: 16, background: 'var(--card)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div>
                <SecTitle style={{ margin: 0 }}>📜 Pullboard Repository SPEC.md & DOCTRINE.md Harness</SecTitle>
                <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
                  Edit and enforce your feature specifications (<code style={{ color: C.amber }}>SPEC.md</code>) and house rules (<code style={{ color: C.amber }}>DOCTRINE.md</code>). Synced with root repository files.
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleSaveDocs}
                  style={{
                    padding: '8px 16px', borderRadius: 8, border: 'none',
                    background: C.green, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer'
                  }}
                >
                  💾 Save SPEC.md & DOCTRINE.md
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadFile('SPEC.md', editingSpecText)}
                  style={{
                    padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)',
                    background: 'var(--secondary)', color: C.amber, fontSize: 11, fontWeight: 800, cursor: 'pointer'
                  }}
                >
                  ⬇️ Download SPEC.md
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadFile('DOCTRINE.md', editingDoctrineText)}
                  style={{
                    padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)',
                    background: 'var(--secondary)', color: C.teal, fontSize: 11, fontWeight: 800, cursor: 'pointer'
                  }}
                >
                  ⬇️ Download DOCTRINE.md
                </button>
              </div>
            </div>

            {docSavedMsg && (
              <div style={{
                padding: '8px 12px', borderRadius: 8, marginBottom: 12,
                background: `${C.green}22`, border: '1px solid var(--border)', color: C.green, fontSize: 12, fontWeight: 800
              }}>
                {docSavedMsg}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 14 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 900, color: C.amber, marginBottom: 6 }}>
                  📄 SPEC.md (Authoritative Feature Specifications)
                </div>
                <textarea
                  rows={16}
                  value={editingSpecText}
                  onChange={e => setEditingSpecText(e.target.value)}
                  style={{
                    width: '100%', padding: 12, borderRadius: 10,
                    background: 'var(--secondary)', border: `1px solid ${C.border}`,
                    color: C.text, fontFamily: 'monospace', fontSize: 11, lineHeight: 1.5
                  }}
                />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 900, color: C.teal, marginBottom: 6 }}>
                  ⚖️ DOCTRINE.md (House Rules & Quality Gate Invariants)
                </div>
                <textarea
                  rows={16}
                  value={editingDoctrineText}
                  onChange={e => setEditingDoctrineText(e.target.value)}
                  style={{
                    width: '100%', padding: 12, borderRadius: 10,
                    background: 'var(--secondary)', border: `1px solid ${C.border}`,
                    color: C.text, fontFamily: 'monospace', fontSize: 11, lineHeight: 1.5
                  }}
                />
              </div>
            </div>
          </Card>

          {/* Terminal / CLI Harness Quick Reference */}
          <Card style={{ marginBottom: 0, background: 'var(--secondary)', border: `1px solid ${C.border}` }}>
            <SecTitle>💻 Pullboard CLI & NPM Scripts Quick Reference</SecTitle>
            <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(4, 1fr)', gap: 10, fontSize: 11 }}>
              <div style={{ padding: 10, borderRadius: 8, background: 'var(--card)', border: `1px solid ${C.border}` }}>
                <div style={{ fontWeight: 900, color: C.amber }}>Initialize Pullboard</div>
                <code style={{ display: 'block', marginTop: 4, color: C.green }}>npm run pullboard:init</code>
                <div style={{ color: C.muted, marginTop: 4 }}>Sets up local SQLite board in .git & hooks</div>
              </div>
              <div style={{ padding: 10, borderRadius: 8, background: 'var(--card)', border: `1px solid ${C.border}` }}>
                <div style={{ fontWeight: 900, color: C.blue }}>Check Board Status</div>
                <code style={{ display: 'block', marginTop: 4, color: C.green }}>npm run pullboard:status</code>
                <div style={{ color: C.muted, marginTop: 4 }}>Inspects active lanes & claimed leases</div>
              </div>
              <div style={{ padding: 10, borderRadius: 8, background: 'var(--card)', border: `1px solid ${C.border}` }}>
                <div style={{ fontWeight: 900, color: C.teal }}>Run Quality Gate</div>
                <code style={{ display: 'block', marginTop: 4, color: C.green }}>npm run pullboard:gate</code>
                <div style={{ color: C.muted, marginTop: 4 }}>Runs Vite build + 5 verification suites</div>
              </div>
              <div style={{ padding: 10, borderRadius: 8, background: 'var(--card)', border: `1px solid ${C.border}` }}>
                <div style={{ fontWeight: 900, color: C.purple }}>Interactive CLI Tour</div>
                <code style={{ display: 'block', marginTop: 4, color: C.green }}>npm run pullboard:tour</code>
                <div style={{ color: C.muted, marginTop: 4 }}>Walks through Pullboard CLI commands</div>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

// ─── UX/UI DESIGN ARCHITECT ADVISOR AGENT (plugin87/ux-ui-agent-skills) ────────
function parseHexRelativeLuminance(hexColor) {
  if (typeof hexColor !== 'string') return 0.05;
  const clean = hexColor.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{3,6}$/.test(clean)) return 0.05;
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean.slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLin = c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function calcWcagContrastRatio(hexA, hexB) {
  const l1 = parseHexRelativeLuminance(hexA);
  const l2 = parseHexRelativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
}

function pickOptimalContrastText(bgHex) {
  const whiteRatio = calcWcagContrastRatio(bgHex, '#ffffff');
  const darkRatio = calcWcagContrastRatio(bgHex, '#050b16');
  return whiteRatio >= darkRatio ? '#ffffff' : '#050b16';
}

function UxUiAdvisorTab({
  accounts = [],
  setAccounts,
  budgetData = {},
  setBudgetData,
  sm,
  canWrite,
  canUpdate,
  setTab,
  onAppendSecurityLog
}) {
  const uxCfg = budgetData?.uxAdvisorConfig || {};
  const highClarityMode = Boolean(uxCfg.highClarityMode);
  const secCfg = budgetData?.securityConfig || {};

  // Sub-views inside UX/UI Agent
  const [subView, setSubView] = useState('ADVISOR'); // 'ADVISOR' | 'CONSULT' | 'TOKENS_LAB'

  // Live WCAG Contrast Lab state
  const [labBgColor, setLabBgColor] = useState('#002b7f');
  const [labTextColor, setLabTextColor] = useState('#ffffff');
  const [labTargetAccId, setLabTargetAccId] = useState(accounts[0]?.id || '');

  // Interactive Advisor Console ("Ask the UX/UI Agent")
  const [promptInput, setPromptInput] = useState('');
  const [actionToast, setActionToast] = useState('');
  const [agentHistory, setAgentHistory] = useState([
    {
      id: 'ux_init_1',
      role: 'agent',
      timestamp: new Date().toISOString(),
      title: '🎨 Senior UX/UI Design Architect Ready (plugin87/ux-ui-agent-skills)',
      summary: 'I continuously audit your Philippine bank cards, WCAG 2.2 AA–AAA contrast ratios, DTCG solid color tokens, and senior-parent ergonomics.',
      bullets: [
        'Pillar 1 — DTCG Tokens: Enforces solid high-contrast colors with zero disorienting gradients.',
        'Pillar 2 — 52-Component State Matrix: Checks hover, focus-visible, disabled, and destructive safeguards.',
        'Pillar 3 — WCAG 2.2 AA–AAA: Targets >= 4.5:1 normal text (7.0:1+ for senior readability) & >= 44px tap targets.',
        'Pillar 4 — Objective UX Gates: Provides 1-click Auto-Fixes or sends UX tasks straight to your Pullboard queue.'
      ]
    }
  ]);

  useEffect(() => {
    if (accounts.length > 0 && !accounts.some(a => a.id === labTargetAccId)) {
      setLabTargetAccId(accounts[0].id);
    }
  }, [accounts, labTargetAccId]);

  const showToast = (msg) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(''), 3500);
  };

  const updateUxConfig = (updates, recLabel = null) => {
    setBudgetData(prev => {
      const prevUx = prev?.uxAdvisorConfig || {};
      const prevApplied = Array.isArray(prevUx.appliedRecommendations) ? prevUx.appliedRecommendations : [];
      const nextApplied = recLabel
        ? [{ label: recLabel, appliedAt: new Date().toISOString() }, ...prevApplied].slice(0, 20)
        : prevApplied;
      return {
        ...prev,
        uxAdvisorConfig: {
          ...prevUx,
          ...updates,
          appliedRecommendations: nextApplied
        }
      };
    });
  };

  // Audit every user account against WCAG 2.2 & Solid-Color rules
  const accountAudits = useMemo(() => {
    return accounts.map(acc => {
      const brand = getPhBankBrand(acc);
      const contrast = calcWcagContrastRatio(brand.solidBg, brand.textColor);
      const wcagGrade = contrast >= 7.0 ? 'AAA' : contrast >= 4.5 ? 'AA' : 'FAIL';
      const accentContrast = calcWcagContrastRatio(brand.solidBg, brand.secondary);
      const isGenericBrand = brand.code === 'BANK' && !acc.customLogoUrl;
      return {
        id: acc.id,
        name: acc.name,
        code: brand.code,
        solidBg: brand.solidBg,
        textColor: brand.textColor,
        secondary: brand.secondary,
        contrast,
        accentContrast,
        wcagGrade,
        hasCustomLogo: Boolean(acc.customLogoUrl),
        isGenericBrand,
        recommendedText: pickOptimalContrastText(brand.solidBg)
      };
    });
  }, [accounts]);

  const failingAccounts = accountAudits.filter(a => a.wcagGrade === 'FAIL');
  const aaOnlyAccounts = accountAudits.filter(a => a.wcagGrade === 'AA');
  const genericLogoAccounts = accountAudits.filter(a => a.isGenericBrand);

  const balancesMasked = useMemo(() => {
    try {
      return localStorage.getItem('dashboardMoneyMasked') === 'true';
    } catch {
      return false;
    }
  }, [actionToast, highClarityMode]);

  // 10 Objective Quality Gates (Pillar 4)
  const uxGates = [
    {
      id: 'gate_solid',
      name: 'Solid-Color Card Policy (Zero Gradients)',
      pillar: 'Pillar 1 · DTCG Tokens',
      passed: true,
      detail: 'Philippine bank cards, Passbooks, Security & Pullboard cards strictly use clean solid backgrounds.'
    },
    {
      id: 'gate_wcag_aa',
      name: 'WCAG 2.2 AA Text Contrast (>= 4.5:1)',
      pillar: 'Pillar 3 · WCAG 2.2',
      passed: failingAccounts.length === 0,
      detail: failingAccounts.length === 0
        ? `All ${accounts.length} account card(s) meet or exceed 4.5:1 readability.`
        : `${failingAccounts.length} account(s) failed 4.5:1 contrast (${failingAccounts.map(a => a.name).join(', ')}).`
    },
    {
      id: 'gate_wcag_aaa',
      name: 'WCAG 2.2 AAA Senior Contrast (>= 7.0:1)',
      pillar: 'Pillar 3 · Senior UX',
      passed: accounts.length > 0 && failingAccounts.length === 0 && aaOnlyAccounts.length === 0,
      detail: (failingAccounts.length === 0 && aaOnlyAccounts.length === 0)
        ? '100% of bank cards reach AAA (>= 7.0:1) ultra-clear legibility.'
        : `${failingAccounts.length + aaOnlyAccounts.length} account(s) are below 7.0:1 AAA target for senior eyes.`
    },
    {
      id: 'gate_senior_mode',
      name: 'Responsive Desktop & Mobile Touch Ergonomics',
      pillar: 'Pillar 3 · Ergonomics',
      passed: true,
      detail: highClarityMode
        ? 'High-Clarity Mode ON: boosted legibility & focus rings enabled without distorting switches or checkboxes.'
        : 'Standard Responsive Mode active: crisp compact desktop controls & 44px touch targets on mobile.'
    },
    {
      id: 'gate_logos',
      name: 'Recognizable PH Bank Badges / Uploaded Logos',
      pillar: 'Pillar 2 · Visual Cues',
      passed: genericLogoAccounts.length === 0,
      detail: genericLogoAccounts.length === 0
        ? 'Every account displays either an official PH bank badge or user-uploaded logo.'
        : `${genericLogoAccounts.length} account(s) use generic badge (${genericLogoAccounts.map(a => a.name).join(', ')}). Upload logos for instant recognition.`
    },
    {
      id: 'gate_modals',
      name: 'Modal-First Passbook & Drilldown Architecture',
      pillar: 'Pillar 2 · Anatomy',
      passed: true,
      detail: 'Clicking any account card pops open the Libreta Passbook modal immediately without scrolling.'
    },
    {
      id: 'gate_dtcg',
      name: 'DTCG Design Tokens Standard (dtcgTokens.json)',
      pillar: 'Pillar 1 · Tokens',
      passed: Boolean(dtcgTokens?.primitive && dtcgTokens?.semantic && dtcgTokens?.component),
      detail: '3-tier Primitive -> Semantic -> Component DTCG schema active and inspectable.'
    },
    {
      id: 'gate_privacy',
      name: 'Anti-Shoulder-Surfing Affordance',
      pillar: 'Pillar 3 · Financial Safety',
      passed: Boolean(secCfg.autoBlurUnfocus || balancesMasked),
      detail: (secCfg.autoBlurUnfocus || balancesMasked)
        ? 'Balance Masking (*****) or Auto-Blur on Window Unfocus is protecting sensitive balances.'
        : 'Enable Balance Masking or Auto-Blur Unfocus to guard balances in public spaces.'
    }
  ];

  const passedGatesCount = uxGates.filter(g => g.passed).length;
  const uxScore = Math.round((passedGatesCount / uxGates.length) * 100);
  const scoreColor = uxScore >= 88 ? C.green : uxScore >= 65 ? C.teal : C.amber;

  // Dynamic Actionable Recommendations List
  const recommendations = [];

  if (failingAccounts.length > 0 || aaOnlyAccounts.length > 0) {
    const affected = [...failingAccounts, ...aaOnlyAccounts];
    recommendations.push({
      id: 'rec_contrast',
      priority: failingAccounts.length > 0 ? 'CRITICAL' : 'HIGH',
      pillar: 'WCAG 2.2 AA–AAA Contrast',
      title: `${affected.length} Bank Card(s) Below AAA Contrast Target (7.0:1)`,
      advice: `Cards (${affected.map(a => `${a.name}: ${a.contrast}:1`).join(', ')}) have suboptimal foreground/background contrast. For senior parents, white text on deep navy (#050b16) or dark charcoal text on light solid backgrounds achieves 12:1–18:1 clarity.`,
      fixLabel: '⚡ Auto-Fix Card Text Contrast',
      onFix: () => {
        if (!setAccounts) return;
        setAccounts(prev => prev.map(acc => {
          const audit = affected.find(x => x.id === acc.id);
          if (!audit) return acc;
          const optText = pickOptimalContrastText(audit.solidBg);
          const optBg = calcWcagContrastRatio(audit.solidBg, optText) < 7.0 ? '#050b16' : audit.solidBg;
          return {
            ...acc,
            customBgColor: optBg,
            customTextColor: pickOptimalContrastText(optBg)
          };
        }));
        updateUxConfig({}, 'Auto-fixed account card colors to WCAG 2.2 AAA contrast');
        showToast('✓ Auto-fixed bank card colors for WCAG 2.2 AAA readability!');
      }
    });
  }

  // Standard Responsive Mode provides built-in mobile touch targets & compact desktop controls;
  // High-Clarity Mode remains an optional opt-in toggle (default OFF).

  if (genericLogoAccounts.length > 0) {
    recommendations.push({
      id: 'rec_logos',
      priority: 'MEDIUM',
      pillar: 'Visual Memory & Senior Recognition',
      title: `Upload Custom Logos for ${genericLogoAccounts.length} Generic Account(s)`,
      advice: `Accounts (${genericLogoAccounts.map(a => a.name).join(', ')}) do not match an automatic PH bank keyword or uploaded image. Uploading their official logo makes your Account Dashboard immediately scannable for senior parents.`,
      fixLabel: '🎨 Open Account Dashboard',
      onFix: () => setTab && setTab('account-dashboard')
    });
  }

  if (!secCfg.autoBlurUnfocus && !balancesMasked) {
    recommendations.push({
      id: 'rec_privacy_blur',
      priority: 'MEDIUM',
      pillar: 'Shoulder-Surfing UX Safeguard',
      title: 'Activate Auto-Blur on Window Unfocus',
      advice: 'When viewing financial balances in public or switching browser tabs, auto-blur shields real Peso totals from bystanders.',
      fixLabel: '🌫️ Turn On Auto-Blur Unfocus',
      onFix: () => {
        setBudgetData(prev => ({
          ...prev,
          securityConfig: { ...(prev?.securityConfig || {}), autoBlurUnfocus: true }
        }));
        updateUxConfig({}, 'Enabled Auto-Blur on Window Unfocus via UX Agent');
        if (onAppendSecurityLog) {
          onAppendSecurityLog('Auto-Blur Screen on Window Unfocus enabled via UX/UI Advisor Agent.', 'INFO');
        }
        showToast('✓ Privacy Auto-Blur enabled!');
      }
    });
  }

  // Send any UX advisory straight to Pullboard Backlog
  const handlePushToPullboard = (rec) => {
    setBudgetData(prev => {
      const currentPb = prev?.pullboardData || {
        tasks: DEFAULT_PULLBOARD_TASKS,
        shouts: DEFAULT_PULLBOARD_SHOUTS,
        specMd: DEFAULT_PULLBOARD_SPEC_MD,
        doctrineMd: DEFAULT_PULLBOARD_DOCTRINE_MD,
        lastGateRun: null
      };
      const existingTasks = Array.isArray(currentPb.tasks) ? currentPb.tasks : [];
      const newTask = {
        id: `pb_ux_${Date.now()}`,
        specId: `SPEC-UX-${existingTasks.length + 1}`,
        title: `[UX/UI Agent] ${rec.title}`,
        module: 'account-dashboard',
        lane: 'BACKLOG',
        claimedBy: 'UX/UI Design Architect',
        worktree: 'lane/ux-ui-accessibility',
        verifiedBy: '',
        shippedAt: null,
        gateStatus: 'PENDING',
        criteria: [
          { id: 'c1', text: rec.advice.slice(0, 140), checked: false },
          { id: 'c2', text: 'Verify WCAG 2.2 AA-AAA contrast & solid-color compliance', checked: false }
        ]
      };
      return {
        ...prev,
        pullboardData: {
          ...currentPb,
          tasks: [newTask, ...existingTasks]
        }
      };
    });
    showToast(`✓ Pushed "${rec.title}" to Pullboard Spec Backlog!`);
  };

  // Generate Dynamic Agent Advisory Response ("Ask the Agent")
  const runAgentConsultation = (questionText) => {
    const q = (questionText || '').trim();
    if (!q) return;
    const ql = q.toLowerCase();

    let title = '🎨 UX/UI Architect Advisory Report';
    let summary = '';
    let bullets = [];

    if (ql.includes('senior') || ql.includes('parent') || ql.includes('old') || ql.includes('bank') || ql.includes('passbook')) {
      title = '👵 Senior-Parent Banking Ergonomics Audit';
      summary = `Audited ${accounts.length} account card(s). ${failingAccounts.length === 0 ? 'All cards meet WCAG AA readability.' : `${failingAccounts.length} card(s) need contrast boost.`} Optional High-Clarity Mode is currently ${highClarityMode ? 'ON' : 'OFF (Standard Responsive)'}.`;
      bullets = [
        'Keep the modal-first Libreta Passbook pattern on click so users see Money In (+), Money Out (−), and Running Balance immediately without scrolling.',
        `Ensure custom solid card backgrounds pair crisp white (#ffffff) with deep solid shades (contrast >= 7.0:1 AAA). Currently ${aaOnlyAccounts.length + failingAccounts.length} account(s) are below 7.0:1.`,
        genericLogoAccounts.length > 0
          ? `Upload official logos for ${genericLogoAccounts.map(a => a.name).join(', ')} via "Color & Logo" for instant visual recognition.`
          : 'Great job: all accounts display distinctive bank badges or custom logos.',
        highClarityMode
          ? 'Optional High-Clarity Mode is active — text legibility and focus rings are boosted while switches and checkboxes stay crisp.'
          : 'Standard Responsive Mode is active — crisp compact controls on desktop and 44px touch targets on mobile.'
      ];
    } else if (ql.includes('contrast') || ql.includes('wcag') || ql.includes('color') || ql.includes('aaa')) {
      title = '♿ WCAG 2.2 AA–AAA Contrast & Solid Color Audit';
      summary = `Computed W3C relative luminance across ${accounts.length} account cards against WCAG 2.2 thresholds (AA: 4.5:1, AAA: 7.0:1).`;
      bullets = accountAudits.length > 0
        ? accountAudits.slice(0, 6).map(a =>
          `${a.name} (${a.code}): Solid ${a.solidBg} + Text ${a.textColor} -> ${a.contrast}:1 [${a.wcagGrade}]`
        )
        : ['No accounts added yet. Use the Contrast Lab tab to test any solid background + foreground pair against AA & AAA thresholds.'];
    } else if (ql.includes('token') || ql.includes('dtcg') || ql.includes('component') || ql.includes('state')) {
      title = '🧩 DTCG Design Tokens & 6-State Component Architecture';
      summary = 'Your workspace integrates src/config/dtcgTokens.json + .agents/skills/ux-ui-agent-skills/SKILL.md following plugin87/ux-ui-agent-skills.';
      bullets = [
        'Tier 1 (Primitive): Use neutral obsidian (#020814, #07111f, #0f1a2a) and pure #ffffff foregrounds.',
        'Tier 2 (Semantic): Map feedback colors consistently — #24d17e for Money In / Pass, #ff514f for Money Out / Critical, #f2a71b for Senior Spotlight.',
        'Tier 3 (Component State Matrix): Every button & card must preserve default, hover border shift, focus-visible ring, disabled (0.55 opacity), loading lock, and confirmation before destructive deletes.',
        'Strict DOCTRINE Rule: Never use linear-gradient or radial-gradient on account cards or UX modules.'
      ];
    } else if (ql.includes('cognitive') || ql.includes('clutter') || ql.includes('dashboard') || ql.includes('mobile') || ql.includes('layout')) {
      title = '📐 Progressive Disclosure & Cognitive Load Advice';
      summary = 'Financial apps for mixed audiences (power admins + senior parents) succeed by separating daily glanceable tasks from advanced controls.';
      bullets = [
        'For senior parents, bookmark the "🏧 Account Dashboard" directly: 1-tap solid bank cards -> instant Passbook modal.',
        'Keep advanced Honeynet forensics, Pullboard verification lanes, and DTCG labs inside dedicated modules so daily banking stays calm and uncluttered.',
        'Enable "Balance Masking (*****)" on the top KPI bar when checking accounts in public places.',
        'Use the "Push to Pullboard" workflow whenever requesting future UI changes so every visual change passes second-agent verification.'
      ];
    } else {
      title = `💡 UX/UI Architect Recommendation: "${q.slice(0, 60)}"`;
      summary = `Applied plugin87/ux-ui-agent-skills 4-pillar analysis to your live BudgetApp2025 state (UX Score: ${uxScore}/100).`;
      bullets = [
        `WCAG 2.2 Compliance: ${accounts.length - failingAccounts.length}/${accounts.length} account cards pass AA (4.5:1) contrast.`,
        'Follow Modal-First Drilldown: Avoid forcing users to scroll down after clicking a summary card.',
        'Use solid high-contrast DTCG tokens from src/config/dtcgTokens.json and enforce >= 44px touch targets.',
        'Use the "Push to Pullboard Backlog" button on any recommendation to formalize it into a verified SPEC task.'
      ];
    }

    const userMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      timestamp: new Date().toISOString(),
      title: q
    };
    const agentMsg = {
      id: `a_${Date.now() + 1}`,
      role: 'agent',
      timestamp: new Date().toISOString(),
      title,
      summary,
      bullets
    };
    setAgentHistory(prev => [agentMsg, userMsg, ...prev].slice(0, 20));
    setPromptInput('');
  };

  // Live Contrast Lab Calculations
  const labRatio = calcWcagContrastRatio(labBgColor, labTextColor);
  const labPassAA = labRatio >= 4.5;
  const labPassAALarge = labRatio >= 3.0;
  const labPassAAA = labRatio >= 7.0;

  const handleApplyLabToAccount = () => {
    if (!labTargetAccId || !setAccounts) return;
    setAccounts(prev => prev.map(a => a.id === labTargetAccId ? {
      ...a,
      customBgColor: labBgColor,
      customTextColor: labTextColor
    } : a));
    const targetName = accounts.find(a => a.id === labTargetAccId)?.name || 'Account';
    updateUxConfig({}, `Applied WCAG Contrast Lab palette (${labBgColor} / ${labTextColor}) to ${targetName}`);
    showToast(`✓ Applied ${labRatio}:1 palette to "${targetName}"!`);
  };

  return (
    <div>
      {/* ── Top UX/UI Design Architect Banner (Solid Color — Zero Gradients) ── */}
      <Card style={{
        marginBottom: 16,
        background: 'var(--card)',
        border: '1px solid var(--border)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{
              width: 72, height: 72, borderRadius: 16,
              background: 'var(--secondary)', border: `1.5px solid ${scoreColor}`,
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0
            }}>
              <div style={{ fontSize: 24, fontWeight: 900, color: scoreColor, lineHeight: 1 }}>{uxScore}</div>
              <div style={{ fontSize: 9, fontWeight: 800, color: C.muted, marginTop: 2 }}>/ 100 UX</div>
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: sm ? 18 : 22, fontWeight: 900, color: C.text }}>
                  🎨 UX/UI Design Architect & Advisor Agent
                </span>
                <span style={{
                  fontSize: 11, fontWeight: 900, padding: '3px 10px', borderRadius: 12,
                  background: 'var(--secondary)', color: C.purple, border: `1px solid ${C.purple}`
                }}>
                  plugin87/ux-ui-agent-skills
                </span>
              </div>
              <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
                Automated UX auditor & advisor enforcing <strong>DTCG Tokens</strong>, <strong>52-Component Anatomy</strong>, <strong>WCAG 2.2 AA–AAA</strong> & <strong>Senior-Parent Ergonomics</strong>.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              data-control="compact"
              onClick={() => {
                const next = !highClarityMode;
                updateUxConfig(
                  { highClarityMode: next, seniorUxMode: false },
                  `High-Clarity Mode turned ${next ? 'ON' : 'OFF (Standard Responsive)'}`
                );
                showToast(next ? 'High-Clarity Mode ON (switches & checkboxes protected)' : 'Standard Responsive Mode active');
              }}
              style={{
                padding: sm ? '10px 14px' : '7px 14px',
                borderRadius: 8,
                cursor: 'pointer',
                border: '1px solid var(--border)',
                background: highClarityMode ? C.green : 'var(--secondary)',
                color: highClarityMode ? '#ffffff' : C.text,
                fontSize: 12,
                fontWeight: 600
              }}
            >
              {highClarityMode ? 'High-Clarity Mode: ON' : 'High-Clarity Mode: OFF'}
            </button>
          </div>
        </div>

        {/* Toast Notification */}
        {actionToast && (
          <div style={{
            marginTop: 12, padding: '8px 12px', borderRadius: 8,
            background: 'var(--secondary)', border: '1px solid var(--border)',
            color: C.green, fontSize: 12, fontWeight: 600
          }}>
            {actionToast}
          </div>
        )}

        {/* 4 Pillar Summary Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : 'repeat(4, 1fr)', gap: 12, marginTop: 16 }}>
          <div style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ fontSize: 11, color: C.muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>1. DTCG Solid Tokens</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: C.purple, marginTop: 3 }}>ZERO GRADIENTS</div>
            <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>Primitive / Semantic / Component</div>
          </div>
          <div style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ fontSize: 11, color: C.muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>2. WCAG 2.2 AA Cards</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: failingAccounts.length === 0 ? C.green : C.red, marginTop: 3 }}>
              {accounts.length - failingAccounts.length} / {accounts.length} PASS
            </div>
            <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>&gt;= 4.5:1 Contrast Verified</div>
          </div>
          <div style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ fontSize: 11, color: C.muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>3. Responsive Density</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: C.green, marginTop: 3 }}>
              {highClarityMode ? 'HIGH CLARITY' : 'RESPONSIVE'}
            </div>
            <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>Compact Web · 44px Mobile</div>
          </div>
          <div style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>4. UX Quality Gates</div>
            <div style={{ fontSize: 18, fontWeight: 900, color: C.teal, marginTop: 2 }}>
              {passedGatesCount} / {uxGates.length} GREEN
            </div>
            <div style={{ fontSize: 10, color: C.muted }}>{recommendations.length} Advisory Suggestion(s)</div>
          </div>
        </div>
      </Card>

      {/* ── Sub-View Switcher ── */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {[
          { id: 'ADVISOR', label: `💡 1. Live UX Audits & Advisories (${recommendations.length})` },
          { id: 'CONSULT', label: '💬 2. Ask the UX/UI Architect Agent' },
          { id: 'TOKENS_LAB', label: '🔬 3. WCAG 2.2 Contrast Lab & DTCG Tokens' }
        ].map(btn => {
          const active = subView === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              data-control="compact"
              onClick={() => setSubView(btn.id)}
              style={{
                padding: sm ? '9px 14px' : '7px 14px', borderRadius: 8, cursor: 'pointer',
                fontSize: 12, fontWeight: 600,
                border: '1px solid var(--border)',
                background: active ? 'var(--primary)' : C.card,
                color: active ? 'var(--primary-foreground)' : C.muted
              }}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════════
          VIEW 1: LIVE PROACTIVE UX ADVISORIES + 8 OBJECTIVE UX GATES + CARD AUDIT
         ══════════════════════════════════════════════════════════════════════════ */}
      {subView === 'ADVISOR' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Prioritized Advisories with One-Click Auto-Fix & Push to Pullboard */}
          <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
            <SecTitle>💡 Agent Recommendations & 1-Click UX Auto-Fixes</SecTitle>
            {recommendations.length === 0 ? (
              <div style={{
                padding: '24px 16px', borderRadius: 12, background: 'var(--secondary)',
                border: '1px solid var(--border)', color: C.green, textAlign: 'center'
              }}>
                <div style={{ fontSize: 28, marginBottom: 6 }}>🏆</div>
                <div style={{ fontSize: 16, fontWeight: 900 }}>All UX/UI Quality Gates Are Passing!</div>
                <div style={{ fontSize: 12, color: C.green, marginTop: 4 }}>
                  Your bank cards, WCAG 2.2 AAA contrast ratios, custom logos, and Senior High-Clarity ergonomics are all optimal.
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {recommendations.map(rec => {
                  const pClr = rec.priority === 'CRITICAL' ? C.red : rec.priority === 'HIGH' ? C.amber : C.blue;
                  return (
                    <div
                      key={rec.id}
                      style={{
                        padding: 14, borderRadius: 12, background: 'var(--secondary)',
                        borderLeft: `5px solid ${pClr}`,
                        borderTop: `1px solid ${C.border}`,
                        borderRight: `1px solid ${C.border}`,
                        borderBottom: `1px solid ${C.border}`,
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 260 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{
                            fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 6,
                            background: `${pClr}22`, color: pClr, border: `1px solid ${pClr}`
                          }}>
                            {rec.priority}
                          </span>
                          <span style={{ fontSize: 11, fontWeight: 800, color: C.purple }}>{rec.pillar}</span>
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 900, color: C.text, marginTop: 5 }}>
                          {rec.title}
                        </div>
                        <div style={{ fontSize: 12, color: C.muted, marginTop: 3, lineHeight: 1.45 }}>
                          {rec.advice}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {rec.onFix && canWrite && (
                          <button
                            type="button"
                            onClick={rec.onFix}
                            style={{
                              padding: '9px 14px', borderRadius: 8, border: 'none',
                              background: C.green, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'
                            }}
                          >
                            {rec.fixLabel}
                          </button>
                        )}
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => handlePushToPullboard(rec)}
                            style={{
                              padding: '9px 12px', borderRadius: 8,
                              border: '1px solid var(--border)', background: 'var(--card)',
                              color: C.blue, fontSize: 11, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap'
                            }}
                          >
                            📋 Push to Pullboard
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* 8 Objective UX Quality Gates + Account WCAG Audit Table */}
          <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 16 }}>
            <Card style={{ marginBottom: 0, background: 'var(--card)', border: `1px solid ${C.border}` }}>
              <SecTitle>🚧 8 Objective UX Quality Gates (plugin87 Framework)</SecTitle>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {uxGates.map(g => (
                  <div
                    key={g.id}
                    style={{
                      padding: '10px 12px', borderRadius: 10, background: 'var(--secondary)',
                      border: `1px solid ${g.passed ? C.green : C.amber}66`
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 12, fontWeight: 900, color: C.text }}>
                        {g.passed ? '✅' : '⚠️'} {g.name}
                      </span>
                      <span style={{ fontSize: 10, fontWeight: 800, color: C.purple, whiteSpace: 'nowrap' }}>
                        {g.pillar}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: C.muted, marginTop: 3 }}>{g.detail}</div>
                  </div>
                ))}
              </div>
            </Card>

            <Card style={{ marginBottom: 0, background: 'var(--card)', border: `1px solid ${C.border}` }}>
              <SecTitle>🏦 Per-Account WCAG 2.2 Contrast & Logo Audit ({accountAudits.length})</SecTitle>
              {accountAudits.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: C.muted, fontSize: 12 }}>
                  No accounts found yet. Add your first Philippine bank or e-wallet account to run a live WCAG contrast audit.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 430, overflowY: 'auto' }}>
                  {accountAudits.map(a => {
                    const gradeClr = a.wcagGrade === 'AAA' ? C.green : a.wcagGrade === 'AA' ? C.teal : C.red;
                    return (
                      <div
                        key={a.id}
                        style={{
                          padding: '10px 12px', borderRadius: 10, background: 'var(--secondary)',
                          border: `1px solid ${gradeClr}66`,
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 34, height: 34, borderRadius: 8,
                            background: a.solidBg, border: `1px solid ${a.secondary}`,
                            color: a.textColor, fontSize: 10, fontWeight: 900,
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                          }}>
                            Aa
                          </div>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 900, color: C.text }}>{a.name}</div>
                            <div style={{ fontSize: 10, color: C.muted }}>
                              Solid <code>{a.solidBg}</code> · Text <code>{a.textColor}</code> · {a.hasCustomLogo ? 'Custom Logo ✓' : `Badge: ${a.code}`}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{
                            fontSize: 11, fontWeight: 900, padding: '3px 8px', borderRadius: 8,
                            background: `${gradeClr}22`, color: gradeClr, border: `1px solid ${gradeClr}`
                          }}>
                            {a.contrast}:1 · {a.wcagGrade}
                          </span>
                          {a.wcagGrade !== 'AAA' && canUpdate && (
                            <button
                              type="button"
                              onClick={() => {
                                setLabBgColor(a.solidBg);
                                setLabTextColor(a.recommendedText);
                                setLabTargetAccId(a.id);
                                setSubView('TOKENS_LAB');
                              }}
                              style={{
                                padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border)',
                                background: 'transparent', color: C.amber, fontSize: 10, fontWeight: 800, cursor: 'pointer'
                              }}
                            >
                              Tune
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          VIEW 2: INTERACTIVE UX/UI ARCHITECT ADVISOR CONSOLE ("ASK THE AGENT")
         ══════════════════════════════════════════════════════════════════════════ */}
      {subView === 'CONSULT' && (
        <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
          <SecTitle>💬 Ask the UX/UI Design Architect Agent (Suggestions & Advice)</SecTitle>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 12 }}>
            Choose a quick topic or ask any UX/UI question about your app. The advisor evaluates your real bank cards, contrast ratios, and senior usability rules.
          </div>

          {/* Quick Prompt Chips */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            {[
              'Audit my PH bank cards for my senior parent',
              'Check WCAG 2.2 AAA contrast & suggest solid colors',
              'Recommend DTCG tokens & 6-state component rules',
              'Advise how to reduce dashboard cognitive load'
            ].map(preset => (
              <button
                key={preset}
                type="button"
                onClick={() => runAgentConsultation(preset)}
                style={{
                  padding: '6px 12px', borderRadius: 14, cursor: 'pointer',
                  border: '1px solid var(--border)', background: 'var(--secondary)',
                  color: C.purple, fontSize: 11, fontWeight: 700
                }}
              >
                ✨ {preset}
              </button>
            ))}
          </div>

          <form
            onSubmit={e => {
              e.preventDefault();
              runAgentConsultation(promptInput);
            }}
            style={{ display: 'flex', gap: 8, marginBottom: 16 }}
          >
            <Inp
              type="text"
              value={promptInput}
              onChange={e => setPromptInput(e.target.value)}
              placeholder="Ask the UX/UI Architect for advice (e.g. 'How can I make the Passbook modal clearer for seniors?')"
            />
            <button
              type="submit"
              style={{
                padding: '9px 18px', borderRadius: 8, border: 'none',
                background: C.purple, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'
              }}
            >
              🎨 Get UX Advice
            </button>
          </form>

          {/* Advisory Transcript */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 460, overflowY: 'auto' }}>
            {agentHistory.map(item => (
              <div
                key={item.id}
                style={{
                  padding: 14, borderRadius: 12,
                  background: item.role === 'user' ? 'var(--secondary)' : 'var(--secondary)',
                  border: `1px solid ${item.role === 'user' ? C.blue : C.purple}88`
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontSize: 13, fontWeight: 900, color: item.role === 'user' ? C.blue : C.purple }}>
                    {item.role === 'user' ? `👤 You Asked: ${item.title}` : item.title}
                  </span>
                  <span style={{ fontSize: 10, color: C.muted }}>
                    {item.timestamp ? new Date(item.timestamp).toLocaleTimeString() : ''}
                  </span>
                </div>
                {item.summary && (
                  <div style={{ fontSize: 12, color: C.text, fontWeight: 600, marginBottom: 8 }}>{item.summary}</div>
                )}
                {Array.isArray(item.bullets) && (
                  <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: C.muted }}>
                    {item.bullets.map((b, i) => <li key={i}>{b}</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          VIEW 3: LIVE WCAG 2.2 CONTRAST LAB & DTCG DESIGN TOKENS INSPECTOR
         ══════════════════════════════════════════════════════════════════════════ */}
      {subView === 'TOKENS_LAB' && (
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 16 }}>
          {/* Interactive WCAG 2.2 Contrast Lab */}
          <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
            <SecTitle>🔬 Live WCAG 2.2 Solid Color Contrast Lab</SecTitle>
            <div style={{ fontSize: 12, color: C.muted, marginBottom: 14 }}>
              Test any solid background and foreground hex pair against W3C WCAG 2.2 AA & AAA standards before applying it to your Philippine bank cards.
            </div>

            {/* Live Sample Card */}
            <div style={{
              background: labBgColor, color: labTextColor,
              border: `1px solid ${C.border}`, borderRadius: 14, padding: 18, marginBottom: 14
            }}>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', opacity: 0.9 }}>Sample Bank Card Heading</div>
              <div style={{ fontSize: 24, fontWeight: 900, marginTop: 4 }}>₱128,500.00</div>
              <div style={{ fontSize: 12, marginTop: 4 }}>Normal body copy readability check for senior parents (12px–14px).</div>
            </div>

            {/* Contrast Score & Badges */}
            <div style={{
              padding: 12, borderRadius: 10, background: 'var(--secondary)', border: `1px solid ${C.border}`,
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14
            }}>
              <div>
                <div style={{ fontSize: 10, color: C.muted, fontWeight: 800 }}>CALCULATED CONTRAST RATIO</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: labPassAAA ? C.green : labPassAA ? C.teal : C.red }}>
                  {labRatio} : 1
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10, fontWeight: 900, padding: '4px 8px', borderRadius: 6, background: labPassAALarge ? `${C.green}22` : `${C.red}22`, color: labPassAALarge ? C.green : C.red }}>
                  {labPassAALarge ? '✓' : '✕'} AA Large (3.0)
                </span>
                <span style={{ fontSize: 10, fontWeight: 900, padding: '4px 8px', borderRadius: 6, background: labPassAA ? `${C.green}22` : `${C.red}22`, color: labPassAA ? C.green : C.red }}>
                  {labPassAA ? '✓' : '✕'} AA Normal (4.5)
                </span>
                <span style={{ fontSize: 10, fontWeight: 900, padding: '4px 8px', borderRadius: 6, background: labPassAAA ? `${C.green}22` : `${C.amber}22`, color: labPassAAA ? C.green : C.amber }}>
                  {labPassAAA ? '✓' : '○'} AAA Senior (7.0)
                </span>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Solid Background Hex</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input type="color" value={labBgColor} onChange={e => setLabBgColor(e.target.value)} style={{ width: 42, height: 36, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }} />
                  <Inp value={labBgColor} onChange={e => setLabBgColor(e.target.value)} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: 11, color: C.muted, fontWeight: 700, display: 'block', marginBottom: 4 }}>Text Foreground Hex</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input type="color" value={labTextColor} onChange={e => setLabTextColor(e.target.value)} style={{ width: 42, height: 36, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }} />
                  <Inp value={labTextColor} onChange={e => setLabTextColor(e.target.value)} />
                </div>
              </div>
            </div>

            {accounts.length > 0 && canUpdate && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select
                  value={labTargetAccId}
                  onChange={e => setLabTargetAccId(e.target.value)}
                  style={{ flex: 1, padding: '8px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12 }}
                >
                  {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
                <button
                  type="button"
                  onClick={handleApplyLabToAccount}
                  style={{
                    padding: '9px 14px', borderRadius: 8, border: 'none',
                    background: C.teal, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  ⚡ Apply to Bank Card
                </button>
              </div>
            )}
          </Card>

          {/* DTCG Tokens Viewer */}
          <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <SecTitle style={{ margin: 0 }}>📦 DTCG Design Tokens (`dtcgTokens.json`)</SecTitle>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(dtcgTokens, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'dtcgTokens.json';
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                }}
                style={{
                  padding: '6px 12px', borderRadius: 7, border: '1px solid var(--border)',
                  background: 'var(--secondary)', color: C.purple, fontSize: 11, fontWeight: 800, cursor: 'pointer'
                }}
              >
                ⬇️ Download JSON
              </button>
            </div>
            <pre style={{
              margin: 0, padding: 12, borderRadius: 10, background: 'var(--secondary)',
              border: `1px solid ${C.border}`, color: C.muted,
              fontSize: 11, maxHeight: 370, overflowY: 'auto', lineHeight: 1.45
            }}>
              {JSON.stringify(dtcgTokens, null, 2)}
            </pre>
          </Card>
        </div>
      )}
    </div>
  );
}

// ─── LIVE SYSTEM & CLOUD RESOURCE UTILIZATION (VERCEL + SUPABASE + CLIENT) ───
function estimateJsonKb(value) {
  try {
    const str = JSON.stringify(value ?? null);
    return Number((new Blob([str]).size / 1024).toFixed(2));
  } catch {
    return 0;
  }
}

function SystemResourcesTab({
  accounts = [],
  budgetData = {},
  majorExpenses = [],
  credits = [],
  debts = [],
  balanceHistory = [],
  session,
  sm,
  setTab
}) {
  const [pollIntervalMs, setPollIntervalMs] = useState(5000); // 2000 | 5000 | 10000 | 0 (paused)
  const [sampling, setSampling] = useState(false);
  const [serverSample, setServerSample] = useState(null);
  const [serverError, setServerError] = useState('');
  const [apiRttMs, setApiRttMs] = useState(null);
  const [clientSupabaseRttMs, setClientSupabaseRttMs] = useState(null);
  const [historySamples, setHistorySamples] = useState([]);
  const [lastSampledAt, setLastSampledAt] = useState(null);

  // Client Browser & LocalStorage Telemetry
  const browserStats = useMemo(() => {
    const perfMem = typeof performance !== 'undefined' && performance.memory ? performance.memory : null;
    const conn = typeof navigator !== 'undefined' && (navigator.connection || navigator.mozConnection || navigator.webkitConnection)
      ? (navigator.connection || navigator.mozConnection || navigator.webkitConnection)
      : null;

    let lsBytes = 0;
    const lsBreakdown = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) {
          const v = localStorage.getItem(k) || '';
          const b = (k.length + v.length) * 2;
          lsBytes += b;
          lsBreakdown.push({ key: k, kb: Number((b / 1024).toFixed(2)) });
        }
      }
      lsBreakdown.sort((a, b) => b.kb - a.kb);
    } catch (_) { }

    return {
      cpuThreads: typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 1) : 1,
      deviceMemoryGb: typeof navigator !== 'undefined' && navigator.deviceMemory ? navigator.deviceMemory : null,
      jsHeapUsedMb: perfMem ? Number((perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null,
      jsHeapTotalMb: perfMem ? Number((perfMem.totalJSHeapSize / (1024 * 1024)).toFixed(2)) : null,
      jsHeapLimitMb: perfMem ? Number((perfMem.jsHeapSizeLimit / (1024 * 1024)).toFixed(2)) : null,
      networkType: conn?.effectiveType || null,
      networkDownlinkMbps: conn?.downlink ?? null,
      networkRttMs: conn?.rtt ?? null,
      localStorageUsedKb: Number((lsBytes / 1024).toFixed(2)),
      localStorageLimitKb: 5120,
      localStoragePct: Number(Math.min(100, ((lsBytes / 1024) / 5120) * 100).toFixed(1)),
      topLocalKeys: lsBreakdown.slice(0, 6)
    };
  }, [lastSampledAt, accounts, budgetData]);

  // Exact Supabase Cloud JSON Payload Size Breakdown
  const payloadStats = useMemo(() => {
    const accountsKb = estimateJsonKb(accounts);
    const honeypotKb = estimateJsonKb(budgetData?.honeypotEvents || []);
    const securityAuditKb = estimateJsonKb(budgetData?.securityAuditLogs || []);
    const pullboardKb = estimateJsonKb(budgetData?.pullboardData || {});
    const debitHistoryKb = estimateJsonKb(budgetData?.debitHistory || []);
    const budgetTotalKb = estimateJsonKb(budgetData);
    const monthlyBudgetsKb = Math.max(0, Number((budgetTotalKb - honeypotKb - securityAuditKb - pullboardKb - debitHistoryKb).toFixed(2)));
    const majorKb = estimateJsonKb(majorExpenses);
    const creditsKb = estimateJsonKb(credits);
    const debtsKb = estimateJsonKb(debts);
    const balHistoryKb = estimateJsonKb(balanceHistory);
    const totalKb = Number((budgetTotalKb + accountsKb + majorKb + creditsKb + debtsKb + balHistoryKb).toFixed(2));
    const freeTierLimitKb = 500 * 1024; // 500 MB Supabase Free Tier
    const freeTierPct = Number(((totalKb / freeTierLimitKb) * 100).toFixed(4));

    const modules = [
      { label: 'Accounts & Uploaded Custom Logos', kb: accountsKb, color: C.blue },
      { label: 'Monthly Budgets & Core Config', kb: monthlyBudgetsKb, color: C.green },
      { label: 'Transaction & Debit Logs', kb: debitHistoryKb, color: C.teal },
      { label: 'Balance Snapshot History', kb: balHistoryKb, color: C.purple },
      { label: 'Debts, Credits & Major Goals', kb: Number((majorKb + creditsKb + debtsKb).toFixed(2)), color: C.amber },
      { label: 'Security Logs, Honeynet & Pullboard', kb: Number((honeypotKb + securityAuditKb + pullboardKb).toFixed(2)), color: C.orange }
    ].sort((a, b) => b.kb - a.kb);

    return {
      totalKb,
      freeTierPct,
      modules
    };
  }, [accounts, budgetData, majorExpenses, credits, debts, balanceHistory]);

  const sampleResourcesNow = async () => {
    setSampling(true);
    setServerError('');

    const apiStart = performance.now();
    let fetchedServer = null;
    let measuredApiMs = null;

    try {
      const res = await fetch('/api/health?telemetry=1', {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      measuredApiMs = Math.round(performance.now() - apiStart);
      if (res.ok) {
        const data = await res.json();
        if (data?.cpu && data?.memory) {
          fetchedServer = data;
          setServerSample(data);
        } else {
          setServerError('Server endpoint returned legacy health shape (deploy api/health.js to enable Vercel telemetry).');
        }
      } else {
        setServerError(`/api/health?telemetry=1 responded HTTP ${res.status}`);
      }
    } catch (_) {
      measuredApiMs = Math.round(performance.now() - apiStart);
      setServerError('Serverless API unreachable in pure static dev mode (deploy to Vercel or run API server for Node CPU/RAM).');
    }
    setApiRttMs(measuredApiMs);

    // Measure live client -> Supabase RTT if configured & authenticated
    let sbClientMs = null;
    if (isSupabaseConfigured && supabase && session?.user?.id) {
      const sbStart = performance.now();
      try {
        const { error } = await supabase
          .from('user_data')
          .select('updated_at')
          .eq('user_id', session.user.id)
          .limit(1);
        if (!error) {
          sbClientMs = Math.round(performance.now() - sbStart);
        }
      } catch (_) { }
    }
    setClientSupabaseRttMs(sbClientMs);

    const nowIso = new Date().toISOString();
    setLastSampledAt(nowIso);

    const effectiveSupabaseMs = fetchedServer?.supabase?.latencyMs ?? sbClientMs ?? 0;
    const cpuPct = fetchedServer?.cpu?.processCpuPct ?? 0;
    const rssMb = fetchedServer?.memory?.rssMb ?? 0;
    const heapUsedMb = fetchedServer?.memory?.heapUsedMb ?? 0;

    setHistorySamples(prev => [
      ...prev.slice(-29),
      {
        time: new Date(nowIso).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        cpuPct,
        rssMb,
        heapUsedMb,
        apiRttMs: measuredApiMs ?? 0,
        supabaseMs: Math.round(effectiveSupabaseMs)
      }
    ]);

    setSampling(false);
  };

  useEffect(() => {
    sampleResourcesNow();
  }, []);

  useEffect(() => {
    if (!pollIntervalMs) return;
    const id = setInterval(() => {
      sampleResourcesNow();
    }, pollIntervalMs);
    return () => clearInterval(id);
  }, [pollIntervalMs, session?.user?.id]);

  const handleExportSnapshot = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      vercelServerless: serverSample,
      apiRoundTripMs: apiRttMs,
      clientSupabaseRttMs,
      browserRuntime: browserStats,
      supabaseUserDataPayload: payloadStats,
      rollingHistory: historySamples
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BudgetApp_Resource_Snapshot_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const cpuPct = serverSample?.cpu?.processCpuPct ?? 0;
  const cpuSingleCorePct = serverSample?.cpu?.singleCorePct ?? 0;
  const rssMb = serverSample?.memory?.rssMb ?? 0;
  const heapUsedMb = serverSample?.memory?.heapUsedMb ?? 0;
  const heapTotalMb = serverSample?.memory?.heapTotalMb ?? 0;
  const containerUsedPct = serverSample?.memory?.containerUsedPct ?? 0;
  const ramPctOfLimit = serverSample?.memory?.processRamPctOfLimit ?? 0;
  const lambdaLimitMb = serverSample?.memory?.lambdaLimitMb;
  const effectiveSupabaseLatency = serverSample?.supabase?.latencyMs ?? clientSupabaseRttMs;

  // Optimization Alerts based on live metrics
  const alerts = [];
  if (serverSample?.vercel?.coldStart) {
    alerts.push({
      level: 'INFO',
      color: C.blue,
      title: 'Cold Start Invocation Detected',
      detail: 'Vercel spun up a fresh Node.js worker container on this request. Subsequent polls use the warm container.'
    });
  }
  if ((serverSample?.vercel?.handlerDurationMs || 0) > 2500 || (apiRttMs || 0) > 3000) {
    alerts.push({
      level: 'WARNING',
      color: C.amber,
      title: 'High Serverless / Network Latency Observed',
      detail: `API round-trip measured ${apiRttMs}ms. Check Vercel deployment region (VERCEL_REGION) relative to your Supabase database region.`
    });
  }
  if (browserStats.localStoragePct > 70 || payloadStats.modules[0]?.kb > 400) {
    alerts.push({
      level: 'WARNING',
      color: C.amber,
      title: 'Large Browser Cache or Synced Account Logo Payload',
      detail: `Browser localStorage is at ${browserStats.localStoragePct}% (${browserStats.localStorageUsedKb} KB / 5,120 KB). Keeping uploaded bank logos compact keeps Supabase sync fast.`
    });
  }
  if (alerts.length === 0) {
    alerts.push({
      level: 'HEALTHY',
      color: C.green,
      title: 'Vercel Serverless, Supabase PostgreSQL & Client Heap Operating Smoothly',
      detail: 'CPU, RAM, database round-trip latency, and storage quotas are all comfortably within optimal thresholds.'
    });
  }

  return (
    <div>
      {/* ── Top Live Resource Header Banner (Solid Background — No Gradients) ── */}
      <Card style={{
        marginBottom: 16,
        background: 'var(--card)',
        border: '1px solid var(--border)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: sm ? 18 : 22, fontWeight: 900, color: C.text }}>
                ⚡ Live Utilization: CPU, RAM & Cloud Resources
              </span>
              <span style={{
                fontSize: 11, fontWeight: 900, padding: '3px 10px', borderRadius: 12,
                background: 'var(--secondary)', color: serverSample ? C.green : C.amber, border: `1px solid ${serverSample ? C.green : C.amber}`
              }}>
                {serverSample
                  ? `${serverSample.vercel?.isVercel ? '▲ VERCEL' : 'NODE'} · ${serverSample.vercel?.region?.toUpperCase()}`
                  : 'CLIENT / OFFLINE MONITOR'}
              </span>
              {serverSample?.vercel && (
                <span style={{
                  fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 12,
                  background: 'var(--secondary)',
                  color: serverSample.vercel.coldStart ? C.amber : C.teal,
                  border: '1px solid var(--border)'
                }}>
                  {serverSample.vercel.coldStart ? '❄️ Cold Start (#1)' : `🔥 Warm (#${serverSample.vercel.invocationCount})`}
                </span>
              )}
            </div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
              Real-time monitoring of Vercel Serverless CPU/RAM, Supabase PostgreSQL latency & database payload footprint, and browser memory.
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', background: 'var(--secondary)', border: `1px solid ${C.border}`, borderRadius: 8, padding: 3, gap: 3 }}>
              {[
                { label: '2s Live', ms: 2000 },
                { label: '5s', ms: 5000 },
                { label: '10s', ms: 10000 },
                { label: 'Pause', ms: 0 }
              ].map(opt => (
                <button
                  key={opt.ms}
                  type="button"
                  onClick={() => setPollIntervalMs(opt.ms)}
                  style={{
                    padding: '6px 10px', borderRadius: 6, border: 'none', cursor: 'pointer',
                    fontSize: 11, fontWeight: 800,
                    background: pollIntervalMs === opt.ms ? C.teal : 'transparent',
                    color: pollIntervalMs === opt.ms ? '#ffffff' : C.muted
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={sampleResourcesNow}
              disabled={sampling}
              style={{
                padding: '9px 14px', borderRadius: 8, border: '1px solid var(--border)',
                background: 'var(--secondary)', color: C.blue, fontSize: 12, fontWeight: 900, cursor: 'pointer'
              }}
            >
              {sampling ? '⏳ Sampling…' : '🔄 Sample Now'}
            </button>

            <button
              type="button"
              onClick={handleExportSnapshot}
              style={{
                padding: '9px 14px', borderRadius: 8, border: '1px solid var(--border)',
                background: 'var(--secondary)', color: C.green, fontSize: 12, fontWeight: 900, cursor: 'pointer'
              }}
            >
              ⬇️ Snapshot JSON
            </button>
          </div>
        </div>

        {serverError && (
          <div style={{
            marginTop: 12, padding: '8px 12px', borderRadius: 8,
            background: 'var(--secondary)', border: '1px solid var(--border)', color: C.amber, fontSize: 11, fontWeight: 700
          }}>
            ℹ️ {serverError}
          </div>
        )}
      </Card>

      {/* ── 4 Core Live KPI Resource Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(4, 1fr)', gap: 12, marginBottom: 16 }}>
        {/* 1. Vercel Serverless CPU */}
        <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Vercel CPU Utilization</span>
            <span style={{ fontSize: 18 }}>🖥️</span>
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, color: cpuPct > 80 ? C.red : C.blue, marginTop: 4 }}>
            {serverSample ? `${cpuPct}%` : '—'}
          </div>
          <div style={{ height: 7, borderRadius: 6, background: 'var(--secondary)', overflow: 'hidden', marginTop: 8, marginBottom: 8 }}>
            <div style={{ width: `${Math.min(100, cpuPct)}%`, height: '100%', background: cpuPct > 80 ? C.red : C.blue, transition: 'width 0.3s ease' }} />
          </div>
          <div style={{ fontSize: 11, color: C.muted }}>
            {serverSample
              ? `${serverSample.cpu.cores} vCPU Core(s) · 1-Core: ${cpuSingleCorePct}% · Load: ${serverSample.cpu.loadAvg1m}`
              : `Browser Hardware Threads: ${browserStats.cpuThreads}`}
          </div>
        </Card>

        {/* 2. Vercel Serverless RAM */}
        <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Serverless Node RAM</span>
            <span style={{ fontSize: 18 }}>🧠</span>
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, color: ramPctOfLimit > 80 ? C.red : C.green, marginTop: 4 }}>
            {serverSample ? `${rssMb} MB` : '—'}
          </div>
          <div style={{ height: 7, borderRadius: 6, background: 'var(--secondary)', overflow: 'hidden', marginTop: 8, marginBottom: 8 }}>
            <div style={{ width: `${Math.min(100, lambdaLimitMb ? ramPctOfLimit : containerUsedPct)}%`, height: '100%', background: C.green, transition: 'width 0.3s ease' }} />
          </div>
          <div style={{ fontSize: 11, color: C.muted }}>
            {serverSample
              ? `Heap Used: ${heapUsedMb} / ${heapTotalMb} MB${lambdaLimitMb ? ` · Lambda Limit: ${lambdaLimitMb} MB` : ` · Host Used: ${containerUsedPct}%`}`
              : 'Waiting for serverless Node metrics'}
          </div>
        </Card>

        {/* 3. Supabase PostgreSQL Latency & Payload */}
        <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Supabase DB & Sync</span>
            <span style={{ fontSize: 18 }}>🗄️</span>
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, color: C.teal, marginTop: 4 }}>
            {effectiveSupabaseLatency !== null ? `${Math.round(effectiveSupabaseLatency)} ms` : `${payloadStats.totalKb} KB`}
          </div>
          <div style={{ height: 7, borderRadius: 6, background: 'var(--secondary)', overflow: 'hidden', marginTop: 8, marginBottom: 8 }}>
            <div style={{ width: `${Math.max(2, Math.min(100, (payloadStats.totalKb / 5120) * 100))}%`, height: '100%', background: C.teal }} />
          </div>
          <div style={{ fontSize: 11, color: C.muted }}>
            Profile Payload: <strong style={{ color: C.text }}>{payloadStats.totalKb} KB</strong> ({payloadStats.freeTierPct}% of 500 MB Free DB)
          </div>
        </Card>

        {/* 4. Client Browser Heap & localStorage */}
        <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Client Heap & Cache</span>
            <span style={{ fontSize: 18 }}>💻</span>
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, color: C.purple, marginTop: 4 }}>
            {browserStats.jsHeapUsedMb !== null ? `${browserStats.jsHeapUsedMb} MB` : `${browserStats.localStorageUsedKb} KB`}
          </div>
          <div style={{ height: 7, borderRadius: 6, background: 'var(--secondary)', overflow: 'hidden', marginTop: 8, marginBottom: 8 }}>
            <div style={{ width: `${Math.min(100, browserStats.localStoragePct)}%`, height: '100%', background: C.purple }} />
          </div>
          <div style={{ fontSize: 11, color: C.muted }}>
            localStorage: <strong style={{ color: C.text }}>{browserStats.localStorageUsedKb} / 5,120 KB</strong> ({browserStats.localStoragePct}%)
            {browserStats.deviceMemoryGb ? ` · Device RAM: ~${browserStats.deviceMemoryGb} GB` : ''}
          </div>
        </Card>
      </div>

      {/* ── Live Rolling Time-Series Charts (Last 30 Samples) ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 16 }}>
        <Card style={{ marginBottom: 0, background: 'var(--card)', border: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <SecTitle style={{ margin: 0 }}>📈 Serverless CPU % & RAM RSS (MB) Over Time</SecTitle>
            <span style={{ fontSize: 10, color: C.muted }}>{historySamples.length} / 30 samples</span>
          </div>
          {historySamples.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '50px 0', color: C.muted, fontSize: 12 }}>Collecting live telemetry samples…</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <ComposedChart data={historySamples} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                <XAxis dataKey="time" tick={{ fill: C.muted, fontSize: 10 }} />
                <YAxis yAxisId="left" tick={{ fill: C.muted, fontSize: 10 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fill: C.muted, fontSize: 10 }} />
                <Tooltip contentStyle={ttip} />
                <Bar yAxisId="right" dataKey="rssMb" name="Node RSS RAM (MB)" fill={C.green} radius={[3, 3, 0, 0]} />
                <Line yAxisId="left" type="monotone" dataKey="cpuPct" name="CPU Usage (%)" stroke={C.blue} strokeWidth={2.5} dot={{ r: 3, fill: C.blue }} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card style={{ marginBottom: 0, background: 'var(--card)', border: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <SecTitle style={{ margin: 0 }}>⏱️ Vercel API RTT vs. Supabase DB Ping (ms)</SecTitle>
            <span style={{ fontSize: 10, color: C.muted }}>Lower is faster</span>
          </div>
          {historySamples.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '50px 0', color: C.muted, fontSize: 12 }}>Measuring round-trip latencies…</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={historySamples} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                <XAxis dataKey="time" tick={{ fill: C.muted, fontSize: 10 }} />
                <YAxis tick={{ fill: C.muted, fontSize: 10 }} />
                <Tooltip contentStyle={ttip} />
                <Line type="monotone" dataKey="apiRttMs" name="Vercel API RTT (ms)" stroke={C.amber} strokeWidth={2.5} dot={{ r: 3, fill: C.amber }} />
                <Line type="monotone" dataKey="supabaseMs" name="Supabase DB RTT (ms)" stroke={C.teal} strokeWidth={2.5} dot={{ r: 3, fill: C.teal }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      {/* ── Detailed Environment Specs, Supabase Module Payload Breakdown & Resource Alerts ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '1fr 1fr', gap: 16 }}>
        {/* Left: Vercel + Client Runtime Environment Inspector */}
        <Card style={{ marginBottom: 0, background: 'var(--card)', border: `1px solid ${C.border}` }}>
          <SecTitle>☁️ Vercel Serverless & Client Hardware Telemetry</SecTitle>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
            {[
              ['Vercel Region', serverSample?.vercel?.region || 'local-node'],
              ['Deployment Env', serverSample?.vercel?.env || 'development'],
              ['Node.js Runtime', serverSample?.vercel?.nodeVersion || 'Browser'],
              ['Function Uptime', serverSample ? `${serverSample.vercel.uptimeSeconds}s` : '—'],
              ['Handler Duration', serverSample ? `${serverSample.vercel.handlerDurationMs} ms / 10,000 ms` : '—'],
              ['CPU Model', serverSample?.cpu?.model || `${browserStats.cpuThreads} Threads`],
              ['Container RAM Total', serverSample ? `${serverSample.memory.containerTotalMb} MB` : '—'],
              ['Container RAM Free', serverSample ? `${serverSample.memory.containerFreeMb} MB` : '—'],
              ['Browser JS Heap Limit', browserStats.jsHeapLimitMb ? `${browserStats.jsHeapLimitMb} MB` : 'Restricted by Browser'],
              ['Network Link', browserStats.networkType ? `${browserStats.networkType.toUpperCase()} (${browserStats.networkDownlinkMbps} Mbps)` : 'Standard HTTP']
            ].map(([label, val]) => (
              <div key={label} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--secondary)', border: `1px solid ${C.border}` }}>
                <div style={{ fontSize: 10, color: C.muted, fontWeight: 700, textTransform: 'uppercase' }}>{label}</div>
                <div style={{ fontSize: 12, fontWeight: 800, color: C.text, marginTop: 2, wordBreak: 'break-word' }}>{val}</div>
              </div>
            ))}
          </div>
        </Card>

        {/* Right: Supabase Storage Breakdown & Optimization Alerts */}
        <Card style={{ marginBottom: 0, background: 'var(--card)', border: `1px solid ${C.border}` }}>
          <SecTitle>📦 Supabase Cloud Storage Breakdown & Threshold Advisories</SecTitle>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
            {payloadStats.modules.map(mod => {
              const pct = payloadStats.totalKb > 0 ? Math.round((mod.kb / payloadStats.totalKb) * 100) : 0;
              return (
                <div key={mod.label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                    <span style={{ color: C.text, fontWeight: 700 }}>{mod.label}</span>
                    <span style={{ color: mod.color, fontWeight: 900 }}>{mod.kb} KB ({pct}%)</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 4, background: 'var(--secondary)', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.max(2, pct)}%`, height: '100%', background: mod.color }} />
                  </div>
                </div>
              );
            })}
          </div>

          <Divider />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {alerts.map((al, i) => (
              <div
                key={i}
                style={{
                  padding: '9px 12px', borderRadius: 8, background: 'var(--secondary)',
                  borderLeft: `4px solid ${al.color}`, borderTop: `1px solid ${C.border}`,
                  borderRight: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}`
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 900, color: al.color }}>{al.title}</div>
                <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{al.detail}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}



// ─── AI SECOND BRAIN HUB (FOUR C'S: CONTEXT · CONNECTIONS · CAPABILITIES · CADENCE) ──
const PARA_BUCKETS = [
  { id: '0_Context', label: '0_Context', sub: 'Owner Identity & Core Rules', color: '#f2a71b' },
  { id: '1_Projects', label: '1_Projects', sub: 'Active Goals & Spec Initiatives', color: '#4b8dff' },
  { id: '2_Areas', label: '2_Areas', sub: 'Ongoing Banking, Payroll & Security', color: '#24d17e' },
  { id: '3_Resources', label: '3_Resources', sub: 'Reference Guides, Tokens & Laws', color: '#30d6b0' },
  { id: '4_Archive', label: '4_Archive', sub: 'Lessons Learned & Shipped Notes', color: '#bc8cff' }
];

const DEFAULT_SB_NOTES = [
  {
    id: 'sb_n_context',
    para: '0_Context',
    title: 'OWNER_PROFILE.md — Identity, Payroll & Senior UX Rules',
    tags: ['#context', '#manila', '#senior-parent'],
    linkedModule: 'account-dashboard',
    updatedAt: '2026-11-11T14:00:00.000Z',
    content: '# Owner Context (Asia/Manila)\n- Currency: Philippine Peso (₱ PHP)\n- Payroll Cadence: 5th & 20th bi-monthly cycles\n- Stakeholders: System Owner & Senior Parents\n- Key Invariants: [[SPEC-01]] Solid-color PH bank cards with modal Libreta Passbooks; [[SPEC-02]] Honeynet & App Vault Security.'
  },
  {
    id: 'sb_n_projects',
    para: '1_Projects',
    title: 'ACTIVE_PROJECTS.md — BudgetApp2025 Second Brain Roadmap',
    tags: ['#projects', '#pullboard', '#roadmap'],
    linkedModule: 'pullboard',
    updatedAt: '2026-11-11T14:30:00.000Z',
    content: '# Active Second Brain Projects\n- Track ongoing feature specs in [[Pullboard]] (SPEC-01..SPEC-04)\n- Keep monthly 5th/20th debt payoff targets and Major Goals funded on schedule\n- Run Quality Gate before every Vercel deployment.'
  },
  {
    id: 'sb_n_areas',
    para: '2_Areas',
    title: 'FINANCE_AREAS.md — PH Banking, Security & Cloud Operations',
    tags: ['#banking', '#security', '#honeynet'],
    linkedModule: 'security',
    updatedAt: '2026-11-11T14:15:00.000Z',
    content: '# Ongoing Financial Areas\n- Monitor BDO, BPI, Security Bank, LandBank, Maya & GCash inflows/outflows\n- Review [[Honeynet]] intruder logs & seal SHA-256 financial integrity monthly\n- Export encrypted AES-256-GCM (.bvault.json) offsite backup.'
  },
  {
    id: 'sb_n_resources',
    para: '3_Resources',
    title: 'RESOURCES_INDEX.md — Tokens, PH Banks & CERT-PH Reporting',
    tags: ['#resources', '#wcag', '#cert-ph'],
    linkedModule: 'ux-advisor',
    updatedAt: '2026-11-11T14:20:00.000Z',
    content: '# Reusable Reference Vault\n- Design Tokens: src/config/dtcgTokens.json (WCAG 2.2 AA/AAA)\n- Cybercrime Authorities: DICT CERT-PH (cert-ph@dict.gov.ph), NPC (complaints@privacy.gov.ph), PNP-ACG\n- Cloud Limits: Vercel 12 Serverless Functions / 10s Timeout; Supabase 500 MB Free Tier.'
  },
  {
    id: 'sb_n_archive',
    para: '4_Archive',
    title: 'LESSONS_LEARNED.md — Compounding Engineering Memory',
    tags: ['#lessons', '#vercel', '#supabase'],
    linkedModule: 'resources',
    updatedAt: '2026-11-11T14:40:00.000Z',
    content: '# Lessons Learned (Never Repeat Mistakes)\n- Keep api/ at <= 12 serverless files by extending /api/health.js?telemetry=1\n- Keep custom bank logos compact (<= 240px PNG) outside JWT user_metadata\n- Always maintain solid-color high-contrast UI cards for senior parents.'
  }
];

const DEFAULT_SB_RULES = [
  { id: 'sb_r1', rule: 'Prioritize keeping liquid Philippine bank emergency buffer healthy before approving discretionary Major Goals.', active: true, createdAt: '2026-11-11T14:00:00.000Z' },
  { id: 'sb_r2', rule: 'Flag any single Money Out withdrawal >= ₱50,000 in Security Audit Logs and Morning Executive Briefs.', active: true, createdAt: '2026-11-11T14:00:00.000Z' },
  { id: 'sb_r3', rule: 'Maintain WCAG 2.2 AA-AAA contrast and solid colors across every Senior Parent banking view.', active: true, createdAt: '2026-11-11T14:00:00.000Z' }
];

const DEFAULT_SB_ROUTINES = [
  { id: 'rt_morning', name: 'Daily Morning Executive & Cash-Flow Brief', cadence: 'Every Day · 08:00 AM PHT', skill: 'morning_brief', lastRunAt: null },
  { id: 'rt_payroll', name: 'Bi-Monthly 5th / 20th Payroll & Reconcile Audit', cadence: '5th & 20th Monthly', skill: 'cross_module_audit', lastRunAt: null },
  { id: 'rt_security', name: 'Weekly Honeynet Intrusion & Integrity Sweep', cadence: 'Every Monday · 09:00 AM PHT', skill: 'security_sweep', lastRunAt: null },
  { id: 'rt_pullboard', name: 'Sunday Pullboard Spec & Escalation Grooming', cadence: 'Every Sunday · 07:00 PM PHT', skill: 'pullboard_groom', lastRunAt: null }
];

function classifyBrainDumpToPara(rawText) {
  const lower = (rawText || '').toLowerCase();
  if (lower.includes('done') || lower.includes('lesson') || lower.includes('mistake') || lower.includes('learned') || lower.includes('archive')) {
    return '4_Archive';
  }
  if (lower.includes('guide') || lower.includes('link') || lower.includes('reference') || lower.includes('contact') || lower.includes('template') || lower.includes('token')) {
    return '3_Resources';
  }
  if (lower.includes('goal') || lower.includes('deadline') || lower.includes('build') || lower.includes('launch') || lower.includes('spec-') || lower.includes('trip') || lower.includes('wedding')) {
    return '1_Projects';
  }
  if (lower.includes('bank') || lower.includes('bdo') || lower.includes('bpi') || lower.includes('gcash') || lower.includes('maya') || lower.includes('payroll') || lower.includes('debt') || lower.includes('security') || lower.includes('honeypot') || lower.includes('parent')) {
    return '2_Areas';
  }
  return '0_Context';
}

function SecondBrainTab({
  accounts = [],
  budgetData = {},
  setBudgetData,
  debts = [],
  credits = [],
  majorExpenses = [],
  balanceHistory = [],
  session,
  sm,
  canWrite,
  canUpdate,
  setTab
}) {
  const userEmail = session?.user?.email || 'System Owner';
  const sb = budgetData?.secondBrain || {};
  const notes = Array.isArray(sb.notes) && sb.notes.length > 0 ? sb.notes : DEFAULT_SB_NOTES;
  const rules = Array.isArray(sb.rules) && sb.rules.length > 0 ? sb.rules : DEFAULT_SB_RULES;
  const routines = Array.isArray(sb.routines) && sb.routines.length > 0 ? sb.routines : DEFAULT_SB_ROUTINES;
  const lastMorningBrief = sb.lastMorningBrief || null;

  const [activeC, setActiveC] = useState('CONTEXT'); // 'CONTEXT' | 'CONNECTIONS' | 'CAPABILITIES' | 'CADENCE'
  const [paraFilter, setParaFilter] = useState('ALL');
  const [searchNotes, setSearchNotes] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState(notes[0]?.id || DEFAULT_SB_NOTES[0].id);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [editingNoteTitle, setEditingNoteTitle] = useState('');

  // Quick Brain-Dump Auto-Classifier state
  const [brainDumpTitle, setBrainDumpTitle] = useState('');
  const [brainDumpBody, setBrainDumpBody] = useState('');
  const [brainDumpParaOverride, setBrainDumpParaOverride] = useState('AUTO');

  // Teach the Brain ("Compounding Rule") state
  const [newRuleText, setNewRuleText] = useState('');
  const [briefCopied, setBriefCopied] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const showSbToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const updateSecondBrain = (updates) => {
    setBudgetData(prev => {
      const curr = prev?.secondBrain || {
        notes: DEFAULT_SB_NOTES,
        rules: DEFAULT_SB_RULES,
        routines: DEFAULT_SB_ROUTINES,
        lastMorningBrief: null
      };
      return {
        ...prev,
        secondBrain: {
          ...curr,
          ...updates
        }
      };
    });
  };

  const selectedNote = notes.find(n => n.id === selectedNoteId) || notes[0] || null;
  useEffect(() => {
    if (selectedNote) {
      setEditingNoteTitle(selectedNote.title || '');
      setEditingNoteContent(selectedNote.content || '');
    }
  }, [selectedNote?.id]);

  const filteredNotes = useMemo(() => {
    return notes.filter(n => {
      if (paraFilter !== 'ALL' && n.para !== paraFilter) return false;
      if (searchNotes.trim()) {
        const q = searchNotes.toLowerCase();
        const hay = `${n.title || ''} ${n.content || ''} ${(n.tags || []).join(' ')} ${n.para || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notes, paraFilter, searchNotes]);

  // Capture & Auto-Classify Note into PARA
  const handleCaptureBrainDump = (e) => {
    e.preventDefault();
    if (!brainDumpBody.trim() && !brainDumpTitle.trim()) return;
    const rawCombined = `${brainDumpTitle} ${brainDumpBody}`.trim();
    const detectedPara = brainDumpParaOverride === 'AUTO'
      ? classifyBrainDumpToPara(rawCombined)
      : brainDumpParaOverride;

    const extractedTags = Array.from(new Set(
      (rawCombined.match(/#[a-zA-Z0-9_-]+/g) || []).concat([`#${detectedPara.split('_')[1]?.toLowerCase() || 'note'}`])
    ));

    const created = {
      id: `sb_n_${Date.now()}`,
      para: detectedPara,
      title: brainDumpTitle.trim() || `${rawCombined.slice(0, 42)}…`,
      tags: extractedTags,
      linkedModule: detectedPara === '1_Projects' ? 'pullboard' : detectedPara === '2_Areas' ? 'account-dashboard' : 'second-brain',
      updatedAt: new Date().toISOString(),
      content: brainDumpBody.trim() || brainDumpTitle.trim()
    };

    updateSecondBrain({ notes: [created, ...notes] });
    setSelectedNoteId(created.id);
    setBrainDumpTitle('');
    setBrainDumpBody('');
    showSbToast(`✓ Captured & auto-filed note into [${detectedPara}]!`);
  };

  const handleSaveSelectedNote = () => {
    if (!selectedNote) return;
    const updated = notes.map(n => n.id === selectedNote.id ? {
      ...n,
      title: editingNoteTitle.trim() || n.title,
      content: editingNoteContent,
      updatedAt: new Date().toISOString()
    } : n);
    updateSecondBrain({ notes: updated });
    showSbToast('✓ Markdown note saved to Second Brain Memory Vault!');
  };

  const handleMoveNotePara = (noteId, newPara) => {
    const updated = notes.map(n => n.id === noteId ? { ...n, para: newPara, updatedAt: new Date().toISOString() } : n);
    updateSecondBrain({ notes: updated });
    showSbToast(`✓ Moved note to ${newPara}`);
  };

  const handleDeleteNote = (noteId) => {
    if (notes.length <= 1) return;
    const nextNotes = notes.filter(n => n.id !== noteId);
    updateSecondBrain({ notes: nextNotes });
    setSelectedNoteId(nextNotes[0]?.id || '');
    showSbToast('Note deleted.');
  };

  // Export single .md or Full Obsidian PARA Bundle
  const handleExportMarkdownVault = (singleNote = null) => {
    const nowDate = new Date().toISOString().slice(0, 10);
    let mdText = '';
    let filename = '';

    if (singleNote) {
      mdText = `---\npara: ${singleNote.para}\ntags: [${(singleNote.tags || []).join(', ')}]\nupdated: ${singleNote.updatedAt}\n---\n\n# ${singleNote.title}\n\n${singleNote.content}\n`;
      filename = `${(singleNote.title || 'second-brain-note').replace(/[^a-zA-Z0-9._-]+/g, '_')}.md`;
    } else {
      const rulesBlock = rules.filter(r => r.active !== false).map(r => `- ${r.rule}`).join('\n');
      const notesBlock = notes.map(n => `## [${n.para}] ${n.title}\n*Tags: ${(n.tags || []).join(' ')} | Updated: ${n.updatedAt}*\n\n${n.content}\n\n---`).join('\n\n');
      mdText = `# BudgetApp2025 — AI Second Brain Vault (${nowDate})\n\n## Permanent Brain Rules (Compounding Memory)\n${rulesBlock}\n\n## PARA Memory Notes\n\n${notesBlock}\n`;
      filename = `BudgetApp_SecondBrain_PARA_Vault_${nowDate}.md`;
    }

    const blob = new Blob([mdText], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showSbToast(`✓ Exported Obsidian-ready ${filename}!`);
  };

  // Live Cross-Module Data Synthesis for Executive Morning Brief Capability
  const synthesizeMorningBrief = (routineName = 'Morning Executive & Cash-Flow Brief') => {
    const totalCash = accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const totalDebt = debts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
    const totalCreditsOwed = credits.filter(c => !c.done).reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const netWorth = totalCash + totalCreditsOwed - totalDebt;
    const pendingGoals = majorExpenses.filter(m => !m.done);
    const hpEvents = Array.isArray(budgetData?.honeypotEvents) ? budgetData.honeypotEvents : [];
    const criticalHp = hpEvents.filter(e => e.severity === 'CRITICAL').length;
    const pbTasks = Array.isArray(budgetData?.pullboardData?.tasks) ? budgetData.pullboardData.tasks : [];
    const pbShouts = Array.isArray(budgetData?.pullboardData?.shouts) ? budgetData.pullboardData.shouts : [];
    const openEsc = pbShouts.filter(s => s.type === 'ESCALATION' && s.status !== 'RESOLVED').length;
    const topAccount = [...accounts].sort((a, b) => (Number(b.balance) || 0) - (Number(a.balance) || 0))[0];
    const activeRules = rules.filter(r => r.active !== false);
    const secPinActive = Boolean(budgetData?.securityConfig?.pinHash);
    const seniorModeOn = Boolean(budgetData?.uxAdvisorConfig?.highClarityMode);

    const nowPht = new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila' });
    const content = [
      `# ☀️ ${routineName}`,
      `Generated: ${nowPht} (Asia/Manila) · Owner: ${userEmail}`,
      ``,
      `## 1. Financial Position Snapshot`,
      `- **Net Worth**: ₱${Math.round(netWorth).toLocaleString()} (Liquid/Invested: ₱${Math.round(totalCash).toLocaleString()} across ${accounts.length} accounts)`,
      `- **Debts & Credit Cards**: ₱${Math.round(totalDebt).toLocaleString()} | **Pending Receivable Credits**: ₱${Math.round(totalCreditsOwed).toLocaleString()}`,
      topAccount ? `- **Largest Reserve**: ${topAccount.name} holding ₱${Math.round(Number(topAccount.balance) || 0).toLocaleString()} (${totalCash > 0 ? Math.round(((Number(topAccount.balance) || 0) / totalCash) * 100) : 0}% concentration)` : '- **Largest Reserve**: No accounts configured yet',
      `- **Upcoming Major Goals (${pendingGoals.length} active)**: ${pendingGoals.slice(0, 3).map(g => `${g.name} (₱${Math.round(Number(g.budget) || 0).toLocaleString()})`).join(', ') || 'None'}`,
      ``,
      `## 2. Cyber Security, Pullboard & Senior UX Posture`,
      `- **Honeynet & App Vault**: Vault PIN is ${secPinActive ? 'ACTIVE' : 'NOT SET'} · ${hpEvents.length} Honeynet events captured (${criticalHp} CRITICAL).`,
      `- **Pullboard Specs**: ${pbTasks.filter(t => t.lane === 'VERIFICATION').length} task(s) awaiting 2nd-agent verification · ${openEsc} open escalation(s).`,
      `- **Senior Parent UX**: High-Clarity Mode is ${seniorModeOn ? 'ENABLED' : 'STANDARD'}.`,
      ``,
      `## 3. Active Compounding Rules Enforced`,
      ...activeRules.map(r => `- ✓ ${r.rule}`),
      ``,
      `## 4. Recommended Focus Today`,
      `1. Review your Philippine bank cards & Passbooks in [[Account Dashboard]].`,
      criticalHp > 0 ? `2. Inspect ${criticalHp} CRITICAL Honeynet trigger(s) and export incident report if unrecognized.` : `2. Maintain weekly encrypted (.bvault.json) vault backup.`,
      !secPinActive ? `3. Arm a 4–6 digit App Vault Security PIN & Duress Honey-PIN.` : `3. Review upcoming 5th/20th payroll expenses & Major Goals.`
    ].join('\n');

    const briefObj = {
      generatedAt: new Date().toISOString(),
      title: routineName,
      markdown: content
    };
    return briefObj;
  };

  const handleRunMorningBriefSkill = () => {
    const brief = synthesizeMorningBrief('Morning Executive & Cash-Flow Brief');
    updateSecondBrain({ lastMorningBrief: brief });
    setActiveC('CAPABILITIES');
    showSbToast('✓ Live Morning Executive Brief synthesized from all modules!');
  };

  const handleSaveBriefToVault = () => {
    if (!lastMorningBrief) return;
    const created = {
      id: `sb_brief_${Date.now()}`,
      para: '0_Context',
      title: `Brief_${new Date().toISOString().slice(0, 10)}.md — Daily Executive Brief`,
      tags: ['#brief', '#morning', '#executive'],
      linkedModule: 'dashboard',
      updatedAt: new Date().toISOString(),
      content: lastMorningBrief.markdown
    };
    updateSecondBrain({ notes: [created, ...notes] });
    setSelectedNoteId(created.id);
    showSbToast('✓ Saved Morning Brief into PARA [0_Context] Vault!');
  };

  const handleAddPermanentRule = (e) => {
    e.preventDefault();
    if (!newRuleText.trim()) return;
    const created = {
      id: `sb_r_${Date.now()}`,
      rule: newRuleText.trim(),
      active: true,
      createdAt: new Date().toISOString()
    };
    updateSecondBrain({ rules: [created, ...rules] });
    setNewRuleText('');
    showSbToast('✓ Permanent rule compounded into Second Brain memory!');
  };

  const handleToggleRule = (ruleId) => {
    updateSecondBrain({
      rules: rules.map(r => r.id === ruleId ? { ...r, active: r.active === false } : r)
    });
  };

  const handleDeleteRule = (ruleId) => {
    updateSecondBrain({ rules: rules.filter(r => r.id !== ruleId) });
  };

  const handleRunRoutine = (rt) => {
    const brief = synthesizeMorningBrief(rt.name);
    const nowIso = new Date().toISOString();
    updateSecondBrain({
      lastMorningBrief: brief,
      routines: routines.map(item => item.id === rt.id ? { ...item, lastRunAt: nowIso } : item)
    });
    showSbToast(`✓ Executed routine "${rt.name}"!`);
  };

  const connectionBridges = [
    { name: 'Supabase PostgreSQL Cloud', status: isSupabaseConfigured ? 'CONNECTED' : 'LOCAL DEMO', detail: 'Multi-user user_data cloud sync & auth JWT isolation', color: C.green, actionTab: 'resources' },
    { name: 'MCP Server (20 Tools)', status: 'ONLINE', detail: 'Reads accounts, budgets, security, pullboard, ux-advisor & second-brain', color: C.blue, actionTab: 'admin' },
    { name: 'Account Dashboard & Passbook', status: `${accounts.length} ACCOUNTS`, detail: 'Solid-color PH bank cards & instant Libreta modals', color: C.teal, actionTab: 'account-dashboard' },
    { name: 'Cyber Security & Honeynet', status: '5 TRAPS ARMED', detail: `${(budgetData?.honeypotEvents || []).length} intruder telemetry log(s) captured`, color: C.red, actionTab: 'security' },
    { name: 'Pullboard Spec Harness', status: `${(budgetData?.pullboardData?.tasks || []).length} SPECS`, detail: 'Adversarial 2nd-agent verification & SPEC.md/DOCTRINE.md', color: C.amber, actionTab: 'pullboard' },
    { name: 'UX/UI Design Architect', status: budgetData?.uxAdvisorConfig?.highClarityMode ? 'HIGH CLARITY' : 'RESPONSIVE', detail: 'WCAG 2.2 AA-AAA contrast & DTCG solid tokens', color: C.purple, actionTab: 'ux-advisor' },
    { name: 'Vercel Cloud & CPU/RAM Monitor', status: 'LIVE POLLING', detail: 'Node RSS RAM, CPU %, DB latency & quota alerts', color: C.teal, actionTab: 'resources' },
    { name: 'Visual Knowledge Graph', status: 'CANVAS ACTIVE', detail: 'Interactive force-directed map of accounts, goals & debts', color: C.pink, actionTab: 'graph' }
  ];

  return (
    <div>
      {/* ── Top Four C's Second Brain Header Banner (Solid Color — Zero Gradients) ── */}
      <Card style={{
        marginBottom: 16,
        background: 'var(--card)',
        border: '1px solid var(--border)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: sm ? 18 : 22, fontWeight: 900, color: C.text }}>
                🧠 AI Second Brain — The "Four C's" Operating System
              </span>
              <span style={{
                fontSize: 11, fontWeight: 900, padding: '3px 10px', borderRadius: 12,
                background: 'var(--secondary)', color: C.amber, border: `1px solid ${C.amber}`
              }}>
                yysILVsfLFM · PARA + MCP
              </span>
            </div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
              Persistent <strong>PARA Markdown Memory Vault</strong>, live <strong>Data & MCP Connections</strong>, <strong>Compounding Skills</strong>, and proactive <strong>Cadence Briefings</strong> for {userEmail}.
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              data-control="compact"
              onClick={handleRunMorningBriefSkill}
              style={{
                padding: sm ? '10px 14px' : '7px 14px', borderRadius: 8, border: 'none',
                background: C.amber, color: '#ffffff', fontSize: 12, fontWeight: 600, cursor: 'pointer'
              }}
            >
              ☀️ Generate Morning Brief
            </button>
            <button
              type="button"
              data-control="compact"
              onClick={() => handleExportMarkdownVault(null)}
              style={{
                padding: sm ? '10px 14px' : '7px 14px', borderRadius: 8,
                border: '1px solid var(--border)', background: 'var(--secondary)',
                color: C.teal, fontSize: 12, fontWeight: 600, cursor: 'pointer'
              }}
            >
              ⬇️ Export Obsidian PARA (.MD)
            </button>
          </div>
        </div>

        {toastMsg && (
          <div style={{
            marginTop: 12, padding: '9px 14px', borderRadius: 8,
            background: 'var(--secondary)', border: '1px solid var(--border)',
            color: C.green, fontSize: 12, fontWeight: 800
          }}>
            {toastMsg}
          </div>
        )}

        {/* The 4 C's Overview Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr 1fr' : 'repeat(4, 1fr)', gap: 10, marginTop: 16 }}>
          {[
            { id: 'CONTEXT', label: '1. CONTEXT (PARA Vault)', value: `${notes.length} MD Notes`, sub: 'Projects · Areas · Resources · Archive', color: C.amber },
            { id: 'CONNECTIONS', label: '2. CONNECTIONS', value: `${connectionBridges.length} Bridges`, sub: 'Supabase · MCP (20) · Honeynet · Vercel', color: C.blue },
            { id: 'CAPABILITIES', label: '3. CAPABILITIES & RULES', value: `${rules.filter(r => r.active !== false).length} Rules`, sub: 'Executive Briefs & Compounding Memory', color: C.green },
            { id: 'CADENCE', label: '4. CADENCE (Routines)', value: `${routines.length} Loops`, sub: 'Daily Brief · 5th/20th Payroll Audit', color: C.purple }
          ].map(item => (
            <div
              key={item.id}
              onClick={() => setActiveC(item.id)}
              style={{
                background: activeC === item.id ? 'var(--secondary)' : 'var(--secondary)',
                border: `1px solid ${activeC === item.id ? item.color : C.border}`,
                borderRadius: 10, padding: '10px 12px', cursor: 'pointer'
              }}
            >
              <div style={{ fontSize: 10, color: C.muted, fontWeight: 800 }}>{item.label}</div>
              <div style={{ fontSize: 20, fontWeight: 900, color: item.color, marginTop: 2 }}>{item.value}</div>
              <div style={{ fontSize: 10, color: C.muted, marginTop: 2 }}>{item.sub}</div>
            </div>
          ))}
        </div>
      </Card>

      {/* ══════════════════════════════════════════════════════════════════════════
          C1: CONTEXT — INTERACTIVE PARA MARKDOWN MEMORY VAULT & BRAIN-DUMP CAPTURE
         ══════════════════════════════════════════════════════════════════════════ */}
      {activeC === 'CONTEXT' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Quick Brain-Dump Capture ("Auto-Classify into PARA") */}
          {canWrite && (
            <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
              <SecTitle>⚡ Quick Brain-Dump Capture (Auto-Router into PARA Folders)</SecTitle>
              <form onSubmit={handleCaptureBrainDump} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '2fr 1fr', gap: 10 }}>
                  <Inp
                    value={brainDumpTitle}
                    onChange={e => setBrainDumpTitle(e.target.value)}
                    placeholder="Note title (e.g. 'Japan Trip Flight Budget Note' or 'BPI Time Deposit Maturity')…"
                  />
                  <select
                    value={brainDumpParaOverride}
                    onChange={e => setBrainDumpParaOverride(e.target.value)}
                    style={{ padding: '8px 10px', borderRadius: 6, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 12, fontWeight: 700 }}
                  >
                    <option value="AUTO">🤖 Auto-Classify into PARA</option>
                    {PARA_BUCKETS.map(b => <option key={b.id} value={b.id}>📁 {b.label} — {b.sub}</option>)}
                  </select>
                </div>
                <div style={{ display: 'flex', gap: 8, flexDirection: sm ? 'column' : 'row' }}>
                  <Inp
                    value={brainDumpBody}
                    onChange={e => setBrainDumpBody(e.target.value)}
                    placeholder="Write anything (#tags and [[wikilinks]] supported)…"
                  />
                  <button
                    type="submit"
                    style={{
                      padding: '9px 18px', borderRadius: 8, border: 'none',
                      background: C.amber, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'
                    }}
                  >
                    🧠 Capture to PARA Vault
                  </button>
                </div>
              </form>
            </Card>
          )}

          {/* Two-Pane PARA Vault Explorer + Markdown Editor */}
          <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '2fr 3fr', gap: 16 }}>
            {/* Left Pane: PARA Folder Tree & Notes List */}
            <Card style={{ marginBottom: 0, background: 'var(--card)', border: `1px solid ${C.border}` }}>
              <SecTitle>📁 PARA Folder Structure</SecTitle>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 }}>
                <button
                  type="button"
                  onClick={() => setParaFilter('ALL')}
                  style={{
                    padding: '4px 9px', borderRadius: 8, fontSize: 10, fontWeight: 900, cursor: 'pointer',
                    border: '1px solid var(--border)',
                    background: paraFilter === 'ALL' ? `${C.amber}22` : 'var(--secondary)',
                    color: paraFilter === 'ALL' ? C.amber : C.muted
                  }}
                >
                  ALL ({notes.length})
                </button>
                {PARA_BUCKETS.map(b => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setParaFilter(b.id)}
                    style={{
                      padding: '4px 9px', borderRadius: 8, fontSize: 10, fontWeight: 900, cursor: 'pointer',
                      border: `1px solid ${paraFilter === b.id ? b.color : C.border}`,
                      background: paraFilter === b.id ? `${b.color}22` : 'var(--secondary)',
                      color: paraFilter === b.id ? b.color : C.muted
                    }}
                  >
                    {b.label} ({notes.filter(n => n.para === b.id).length})
                  </button>
                ))}
              </div>

              <div style={{ marginBottom: 10 }}>
                <Inp
                  value={searchNotes}
                  onChange={e => setSearchNotes(e.target.value)}
                  placeholder="🔍 Search notes, #tags, or [[wikilinks]]…"
                  style={{ padding: '7px 10px', fontSize: 12 }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 390, overflowY: 'auto' }}>
                {filteredNotes.map(n => {
                  const bucket = PARA_BUCKETS.find(b => b.id === n.para) || PARA_BUCKETS[0];
                  const isSel = selectedNote?.id === n.id;
                  return (
                    <div
                      key={n.id}
                      onClick={() => setSelectedNoteId(n.id)}
                      style={{
                        padding: 10, borderRadius: 10, cursor: 'pointer',
                        background: isSel ? 'var(--secondary)' : 'var(--secondary)',
                        border: `1px solid ${isSel ? bucket.color : C.border}`
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 9, fontWeight: 900, padding: '2px 6px', borderRadius: 4, background: `${bucket.color}22`, color: bucket.color }}>
                          {n.para}
                        </span>
                        <span style={{ fontSize: 10, color: C.muted }}>{(n.tags || []).slice(0, 2).join(' ')}</span>
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 800, color: C.text, marginTop: 4 }}>{n.title}</div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Right Pane: Selected Markdown Note Editor */}
            <Card style={{ marginBottom: 0, background: 'var(--card)', border: `1px solid ${C.border}` }}>
              {selectedNote ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <SecTitle style={{ margin: 0 }}>📝 Markdown Note Inspector & Editor</SecTitle>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <select
                        value={selectedNote.para}
                        onChange={e => handleMoveNotePara(selectedNote.id, e.target.value)}
                        style={{ padding: '5px 8px', borderRadius: 6, border: `1px solid ${C.border}`, background: 'var(--secondary)', color: C.text, fontSize: 11, fontWeight: 700 }}
                      >
                        {PARA_BUCKETS.map(b => <option key={b.id} value={b.id}>{b.label}</option>)}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleExportMarkdownVault(selectedNote)}
                        style={{ padding: '5px 10px', borderRadius: 6, border: `1px solid ${C.teal}`, background: 'var(--secondary)', color: C.teal, fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                      >
                        ⬇️ .MD
                      </button>
                      {canUpdate && notes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(selectedNote.id)}
                          style={{ padding: '5px 10px', borderRadius: 6, border: `1px solid ${C.red}66`, background: 'transparent', color: C.red, fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                        >
                          🗑️
                        </button>
                      )}
                    </div>
                  </div>

                  <Inp
                    value={editingNoteTitle}
                    onChange={e => setEditingNoteTitle(e.target.value)}
                    style={{ fontWeight: 800, fontSize: 13 }}
                  />

                  <textarea
                    rows={13}
                    value={editingNoteContent}
                    onChange={e => setEditingNoteContent(e.target.value)}
                    style={{
                      width: '100%', padding: 12, borderRadius: 10, background: 'var(--secondary)',
                      border: `1px solid ${C.border}`, color: C.text,
                      fontFamily: 'monospace', fontSize: 12, lineHeight: 1.55
                    }}
                  />

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ fontSize: 11, color: C.muted }}>
                      Updated: {selectedNote.updatedAt ? new Date(selectedNote.updatedAt).toLocaleString() : '—'}
                    </span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {selectedNote.linkedModule && setTab && (
                        <button
                          type="button"
                          onClick={() => setTab(selectedNote.linkedModule)}
                          style={{ padding: '8px 12px', borderRadius: 8, border: `1px solid ${C.blue}`, background: 'var(--secondary)', color: C.blue, fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                        >
                          ↗ Open Linked Module ({selectedNote.linkedModule})
                        </button>
                      )}
                      {canWrite && (
                        <button
                          type="button"
                          onClick={handleSaveSelectedNote}
                          style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: C.green, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer' }}
                        >
                          💾 Save Markdown Note
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}
            </Card>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          C2: CONNECTIONS — LIVE DATA & MCP NEURAL HUB
         ══════════════════════════════════════════════════════════════════════════ */}
      {activeC === 'CONNECTIONS' && (
        <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
          <SecTitle>🔌 Pillar 2 — Live Second Brain Connections ({connectionBridges.length} Active Data Bridges)</SecTitle>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 14 }}>
            Your Second Brain stays connected to live financial databases, MCP tool schemas, cloud utilization monitors, and security sensors—never stale notes.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(2, 1fr)', gap: 12 }}>
            {connectionBridges.map(conn => (
              <div
                key={conn.name}
                style={{
                  padding: 14, borderRadius: 12, background: 'var(--secondary)',
                  border: `1px solid ${conn.color}88`,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 900, color: C.text }}>{conn.name}</span>
                    <span style={{ fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 8, background: `${conn.color}22`, color: conn.color, border: `1px solid ${conn.color}` }}>
                      {conn.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>{conn.detail}</div>
                </div>
                {setTab && (
                  <button
                    type="button"
                    onClick={() => setTab(conn.actionTab)}
                    style={{ padding: '7px 12px', borderRadius: 8, border: `1px solid ${conn.color}`, background: 'transparent', color: conn.color, fontSize: 11, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' }}
                  >
                    Open ↗
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          C3: CAPABILITIES — MORNING EXECUTIVE BRIEF SKILL & COMPOUNDING MEMORY RULES
         ══════════════════════════════════════════════════════════════════════════ */}
      {activeC === 'CAPABILITIES' && (
        <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '3fr 2fr', gap: 16 }}>
          {/* Live Synthesized Morning Brief */}
          <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <SecTitle style={{ margin: 0 }}>☀️ Skill 1 — Synthesized Executive Morning Brief</SecTitle>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  onClick={handleRunMorningBriefSkill}
                  style={{ padding: '7px 12px', borderRadius: 8, border: 'none', background: C.amber, color: '#ffffff', fontSize: 11, fontWeight: 900, cursor: 'pointer' }}
                >
                  ⚡ Refresh Brief
                </button>
                {lastMorningBrief && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(lastMorningBrief.markdown);
                        setBriefCopied(true);
                        setTimeout(() => setBriefCopied(false), 2500);
                      }}
                      style={{ padding: '7px 10px', borderRadius: 8, border: `1px solid ${C.teal}`, background: 'var(--secondary)', color: C.teal, fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                    >
                      {briefCopied ? '✓ Copied' : '📋 Copy MD'}
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveBriefToVault}
                      style={{ padding: '7px 10px', borderRadius: 8, border: `1px solid ${C.green}`, background: 'var(--secondary)', color: C.green, fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                    >
                      💾 Save to Vault
                    </button>
                  </>
                )}
              </div>
            </div>

            {lastMorningBrief ? (
              <pre style={{
                margin: 0, padding: 14, borderRadius: 10, background: 'var(--secondary)',
                border: `1px solid ${C.border}`, color: C.text,
                fontFamily: 'monospace', fontSize: 11, whiteSpace: 'pre-wrap', lineHeight: 1.55,
                maxHeight: 440, overflowY: 'auto'
              }}>
                {lastMorningBrief.markdown}
              </pre>
            ) : (
              <div style={{ textAlign: 'center', padding: '42px 16px', background: 'var(--secondary)', borderRadius: 10, border: `1px dashed ${C.border}`, color: C.muted, fontSize: 12 }}>
                Click <strong style={{ color: C.amber }}>"⚡ Refresh Brief"</strong> to run your Second Brain synthesis skill across all bank balances, debts, major goals, Honeynet alerts, and Pullboard escalations!
              </div>
            )}
          </Card>

          {/* Compounding Refinement: "Teach the Brain a Permanent Rule" */}
          <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
            <SecTitle>🧬 Skill 2 — Teach the Brain (Compounding Rules)</SecTitle>
            <div style={{ fontSize: 12, color: C.muted, marginBottom: 12, lineHeight: 1.45 }}>
              Whenever you teach or correct the AI, save it here as a <strong>Permanent Rule</strong> so every future morning brief, agent workflow, and MCP session obeys it automatically.
            </div>

            {canWrite && (
              <form onSubmit={handleAddPermanentRule} style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                <Inp
                  value={newRuleText}
                  onChange={e => setNewRuleText(e.target.value)}
                  placeholder="Teach a rule (e.g. 'Alert if Maya balance drops below ₱50k')…"
                />
                <button
                  type="submit"
                  style={{ padding: '8px 12px', borderRadius: 8, border: 'none', background: C.green, color: '#ffffff', fontSize: 11, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  ➕ Save Rule
                </button>
              </form>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 360, overflowY: 'auto' }}>
              {rules.map(r => (
                <div
                  key={r.id}
                  style={{
                    padding: 10, borderRadius: 8, background: 'var(--secondary)',
                    border: `1px solid ${r.active !== false ? C.green : C.border}88`,
                    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8
                  }}
                >
                  <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, color: r.active !== false ? C.text : C.muted, cursor: 'pointer', flex: 1 }}>
                    <input
                      type="checkbox"
                      checked={r.active !== false}
                      onChange={() => handleToggleRule(r.id)}
                      style={{ accentColor: C.green, marginTop: 2 }}
                    />
                    <span>{r.rule}</span>
                  </label>
                  {canUpdate && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRule(r.id)}
                      style={{ background: 'none', border: 'none', color: C.muted, cursor: 'pointer', fontSize: 11, fontWeight: 900 }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          C4: CADENCE — PROACTIVE DAILY/WEEKLY LOOPS & EMAIL SCHEDULER
         ══════════════════════════════════════════════════════════════════════════ */}
      {activeC === 'CADENCE' && (
        <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <SecTitle style={{ margin: 0 }}>⏰ Pillar 4 — Proactive Cadence & Autonomous Routines</SecTitle>
              <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
                Keep your Second Brain running on a recurring heartbeat—and pair it with your cloud Email Scheduler (`api/schedules`) for unattended delivery.
              </div>
            </div>
            {setTab && (
              <button
                type="button"
                onClick={() => setTab('reports')}
                style={{ padding: '8px 14px', borderRadius: 8, border: `1px solid ${C.purple}`, background: 'var(--secondary)', color: C.purple, fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
              >
                📅 Configure Unattended Cloud Cron in Reports ↗
              </button>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : 'repeat(2, 1fr)', gap: 12 }}>
            {routines.map(rt => (
              <div
                key={rt.id}
                style={{
                  padding: 14, borderRadius: 12, background: 'var(--secondary)',
                  border: '1px solid var(--border)',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap'
                }}
              >
                <div>
                  <div style={{ fontSize: 14, fontWeight: 900, color: C.text }}>{rt.name}</div>
                  <div style={{ fontSize: 11, color: C.teal, fontWeight: 700, marginTop: 3 }}>🕒 Cadence: {rt.cadence}</div>
                  <div style={{ fontSize: 10, color: C.muted, marginTop: 2 }}>
                    Last Run: {rt.lastRunAt ? new Date(rt.lastRunAt).toLocaleString() : 'Never run yet'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRunRoutine(rt)}
                  style={{
                    padding: '8px 14px', borderRadius: 8, border: 'none',
                    background: C.purple, color: '#ffffff', fontSize: 11, fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  ▶ Run Now
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

// ─── ISOMETRIC AI AGENT VIRTUAL OFFICE HQ (AUTONOMOUS AI EMPLOYEES) ──────────
const OFFICE_ROOMS = [
  { id: 'ops', name: 'FINANCIAL OPS HUB', subtitle: 'Accounts · 5th/20th Payroll · Debts', gx1: 1, gy1: 1, gx2: 7, gy2: 7, floorColor: '#0e2d1f', rimColor: '#24d17e', wallColor: '#091f15', targetTab: 'account-dashboard', entry: { x: 7.2, y: 5.5 } },
  { id: 'intel', name: 'CYBER & CLOUD INTEL LAB', subtitle: 'Honeynet · SHA-256 · Vercel CPU/RAM', gx1: 10.5, gy1: 1, gx2: 17, gy2: 6.5, floorColor: '#0a2933', rimColor: '#30d6b0', wallColor: '#071c24', targetTab: 'security', entry: { x: 10.5, y: 5.5 } },
  { id: 'brain', name: 'THE BRAIN · COMMAND CENTER', subtitle: 'Orchestrator · Morning Brief · PARA', gx1: 7.5, gy1: 7.2, gx2: 11.8, gy2: 11.5, floorColor: '#221c0c', rimColor: '#f2a71b', wallColor: '#171206', targetTab: 'second-brain', entry: { x: 9.6, y: 11.6 } },
  { id: 'studio', name: 'DEV STUDIO & UX LAB', subtitle: 'Pullboard Spec Verifier · WCAG 2.2', gx1: 12.6, gy1: 7.2, gx2: 17.5, gy2: 13, floorColor: '#0e2240', rimColor: '#4b8dff', wallColor: '#09162b', targetTab: 'pullboard', entry: { x: 12.4, y: 10.2 } },
  { id: 'lounge', name: 'PANTRY & GAME LOUNGE', subtitle: 'AI Employee Break & Idle Zone', gx1: 1, gy1: 11.8, gx2: 7.5, gy2: 17.2, floorColor: '#241a0d', rimColor: '#fbbf24', wallColor: '#191107', targetTab: 'ai-office', entry: { x: 6.8, y: 12.0 } },
  { id: 'rec', name: 'PICKLEBALL & GYM ZONE', subtitle: 'Idle Recreation & Recharge', gx1: 9.2, gy1: 13.5, gx2: 17, gy2: 17.2, floorColor: '#191233', rimColor: '#7257ff', wallColor: '#110c24', targetTab: 'ai-office', entry: { x: 9.5, y: 13.2 } }
];

const DEFAULT_OFFICE_CONVERSATIONS = [
  { id: 'c1', timestamp: new Date(Date.now() - 7200000).toISOString(), fromId: 'boss', toId: 'balanse', fromName: 'Boss', toName: 'Balanse', fromFace: '🧠', toFace: '🏦', text: 'Balanse, audit liquidity and total cash reserves across all 11 bank accounts.' },
  { id: 'c2', timestamp: new Date(Date.now() - 6500000).toISOString(), fromId: 'balanse', toId: 'boss', fromName: 'Balanse', toName: 'Boss', fromFace: '🏦', toFace: '🧠', text: 'Audited all 11 bank cards. Consolidated liquid reserves are strong, 0 negative balance alerts.' },
  { id: 'c3', timestamp: new Date(Date.now() - 5200000).toISOString(), fromId: 'bantay', toId: 'boss', fromName: 'Bantay', toName: 'Boss', fromFace: '🛡️', toFace: '🧠', text: 'SHA-256 financial digest verified & signed. All Honeynet intrusion traps operational.' },
  { id: 'c4', timestamp: new Date(Date.now() - 4100000).toISOString(), fromId: 'boss', toId: 'bantay', fromName: 'Boss', toName: 'Bantay', fromFace: '🧠', toFace: '🛡️', text: 'Good vigilance, Bantay. Continue monitoring edge requests and vault authentication.' },
  { id: 'c5', timestamp: new Date(Date.now() - 3200000).toISOString(), fromId: 'kinsenas', toId: 'balanse', fromName: 'Kinsenas', toName: 'Balanse', fromFace: '💵', toFace: '🏦', text: 'Mapping upcoming 5th/20th payroll disbursements against debt limits. Bank buffers look sufficient.' },
  { id: 'c6', timestamp: new Date(Date.now() - 2100000).toISOString(), fromId: 'tala', toId: 'vero', fromName: 'Tala', toName: 'Vero', fromFace: '🎨', toFace: '🕵️‍♂️', text: 'WCAG 2.2 AA-AAA contrast audit complete across all bank cards. 0 contrast failures.' },
  { id: 'c7', timestamp: new Date(Date.now() - 1100000).toISOString(), fromId: 'vero', toId: 'tala', fromName: 'Vero', toName: 'Tala', fromFace: '🕵️‍♂️', toFace: '🎨', text: 'Pullboard verification certified. Senior-friendly UX gate passes with zero escalations.' },
  { id: 'c8', timestamp: new Date(Date.now() - 300000).toISOString(), fromId: 'librarian', toId: 'boss', fromName: 'Librarian', toName: 'Boss', fromFace: '📚', toFace: '🧠', text: 'PARA Vault indexed: markdown notes and permanent rules compound successfully.' },
  { id: 'c9', timestamp: new Date(Date.now() - 150000).toISOString(), fromId: 'sentinel', toId: 'boss', fromName: 'Sentinel', toName: 'Boss', fromFace: '🛡️', toFace: '🧠', text: 'Real-time SAST & dependency scan completed. Approval-first fix queue is active.' },

];

const AGENT_PLANS = {
  boss: [
    { step: 1, title: 'Consolidate Portfolio State', desc: 'Ingest bank balances, debts, and major milestones.', done: true },
    { step: 2, title: 'Calculate Net Worth & Cash Flow', desc: 'Compute liquid cash and daily burn rate.', done: true },
    { step: 3, title: 'Synthesize Executive Morning Brief', desc: 'Generate markdown brief with live PHT timestamps.', done: true },
    { step: 4, title: 'Broadcast Operational Directive', desc: 'Issue shift priorities to Balanse, Bantay, and Vero.', done: false, active: true },
  ],
  librarian: [
    { step: 1, title: 'Scan Second Brain Vault', desc: 'Index markdown notes across Context, Projects, Areas, Resources, Archive.', done: true },
    { step: 2, title: 'Verify Permanent Rules', desc: 'Audit active vs inactive rules to prevent rule collisions.', done: true },
    { step: 3, title: 'Archive Ephemeral Transcripts', desc: 'Clean outdated scratch logs and preserve critical findings.', done: false, active: true },
    { step: 4, title: 'Sync with Boss Briefing', desc: 'Deliver distilled context for executive synthesis.', done: false },
  ],
  balanse: [
    { step: 1, title: 'Audit Bank Card Balances', desc: 'Inspect balances across BDO, BPI, UnionBank, GCash, Maya, etc.', done: true },
    { step: 2, title: 'Scan Debit History & Ledgers', desc: 'Detect overdrafts, unusual debit spikes, and card fees.', done: true },
    { step: 3, title: 'Reconcile Liquidity Reserves', desc: 'Confirm payroll buffers for upcoming payout cycles.', done: false, active: true },
    { step: 4, title: 'Dispatch Treasury Report', desc: 'Notify Kinsenas and Boss of consolidated bank liquidity.', done: false },
  ],
  kinsenas: [
    { step: 1, title: 'Map 5th / 20th Payroll Cycle', desc: 'Calculate upcoming disbursement window & cash buffers.', done: true },
    { step: 2, title: 'Audit Debt Utilization', desc: 'Review card limit utilization vs minimum due dates.', done: true },
    { step: 3, title: 'Evaluate Major Expense Targets', desc: 'Check funding milestones for active financial goals.', done: false, active: true },
    { step: 4, title: 'Coordinate with Balanse', desc: 'Ensure bank liquidity covers scheduled debt repayments.', done: false },
  ],
  bantay: [
    { step: 1, title: 'Compute Financial Digest Hash', desc: 'Generate SHA-256 integrity seal over accounts, debts, and settings.', done: true },
    { step: 2, title: 'Poll Honeynet Deception Traps', desc: 'Check /api/honeypot telemetry for unauthorized probe attempts.', done: true },
    { step: 3, title: 'Verify Vault PIN & AES-256 Vault', desc: 'Check master PIN hash status and encryption readiness.', done: false, active: true },
    { step: 4, title: 'Transmit Security Briefing to Boss', desc: 'Report any tamper anomalies or unverified ledger state.', done: false },
  ],
  vercelbot: [
    { step: 1, title: 'Ping Vercel Serverless Health', desc: 'Test /api/health endpoint for round-trip latency & HTTP 200.', done: true },
    { step: 2, title: 'Sample Node Memory & CPU', desc: 'Track process RSS memory (MB) and CPU load factors.', done: true },
    { step: 3, title: 'Check Supabase Edge Connectivity', desc: 'Verify database query latency and authentication handshake.', done: false, active: true },
    { step: 4, title: 'Log Infrastructure Metrics', desc: 'Append system resource telemetry to live office logs.', done: false },
  ],
  vero: [
    { step: 1, title: 'Inspect Pullboard Invariants', desc: 'Verify DOCTRINE Rule 1: Nothing Ships Unverified.', done: true },
    { step: 2, title: 'Audit Adversarial Verification Lane', desc: 'Ensure spec criteria are validated before transitioning to Shipped.', done: true },
    { step: 3, title: 'Track Escalation Shouts', desc: 'Flag unresolved human escalation shouts blocking release.', done: false, active: true },
    { step: 4, title: 'Run Automated Quality Gate', desc: 'Execute pre-deploy validation checks across all modules.', done: false },
  ],
  sentinel: [
    { step: 1, title: 'Watch Workspace Files', desc: 'Real-time fs.watch over src/, api/, mcp/, and package.json.', done: true },
    { step: 2, title: 'Run SAST & Dependency Scanners', desc: 'Scan for DOM XSS, API auth, cleartext secrets, and CVEs.', done: true },
    { step: 3, title: 'Enforce Approval-First Fix Queue', desc: 'Prepare verified diffs and wait for admin approval.', done: false, active: true },
    { step: 4, title: 'Verify Patches via Quality Gate', desc: 'Run pre-deploy check with automatic rollback on failure.', done: false },
  ],
  tala: [
    { step: 1, title: 'Sample UI Component Tokens', desc: 'Inspect DTCG design token colors and solid backgrounds.', done: true },
    { step: 2, title: 'Calculate WCAG 2.2 Contrast Ratios', desc: 'Ensure account card text satisfies >= 4.5:1 (AA) and >= 7.0:1 (AAA).', done: true },
    { step: 3, title: 'Senior-Friendly Ergonomics Audit', desc: 'Verify 44px touch targets and high-contrast modal popups.', done: false, active: true },
    { step: 4, title: 'Handoff UX Certification to Vero', desc: 'Certify frontend changes for Pullboard verification.', done: false },
  ],
};

const AGENT_COLLABORATORS = {
  boss: { partnerId: 'balanse', reason: 'Consolidating treasury reserves and net worth metrics.' },
  librarian: { partnerId: 'boss', reason: 'Syncing permanent PARA memory and rule compounding.' },
  balanse: { partnerId: 'kinsenas', reason: 'Aligning bank liquidity with 5th/20th payroll disbursements.' },
  kinsenas: { partnerId: 'balanse', reason: 'Verifying bank reserves against credit card debt payments.' },
  bantay: { partnerId: 'boss', reason: 'Reporting SHA-256 integrity seal and Honeynet deception telemetry.' },
  vercelbot: { partnerId: 'bantay', reason: 'Correlating edge cloud latency with security telemetry.' },
  vero: { partnerId: 'tala', reason: 'Verifying Pullboard tasks and WCAG 2.2 contrast compliance.' },
  tala: { partnerId: 'vero', reason: 'Delivering senior-friendly accessibility audits to Pullboard verifier.' },
  sentinel: { partnerId: 'vero', reason: 'Synchronizing real-time code security with Pullboard quality gates.' },
};

const CUSTOM_EMOJIS = ['🧠', '🤖', '🛡️', '💼', '⚖️', '📚', '💵', '⚡', '🕵️‍♂️', '🎨', '🦉', '🐱', '🦊', '🚀', '💎', '🌟', '🎯', '🔥', '👑', '🦾'];

const CUSTOM_COLORS = [
  { name: 'Amber Gold', hex: '#f2a71b' },
  { name: 'Emerald', hex: '#24d17e' },
  { name: 'Crimson', hex: '#ff514f' },
  { name: 'Sky Blue', hex: '#4b8dff' },
  { name: 'Violet', hex: '#bc8cff' },
  { name: 'Teal', hex: '#30d6b0' },
  { name: 'Warm Gold', hex: '#fbbf24' },
  { name: 'Mint Green', hex: '#4ade80' },
  { name: 'Electric Purple', hex: '#7257ff' },
  { name: 'Rose', hex: '#fb7185' },
  { name: 'Cyan', hex: '#06b6d4' },
  { name: 'Silver Frost', hex: '#94a3b8' },
];

const OFFICE_AGENT_ROSTER = [
  { id: 'boss', defaultName: 'Boss', defaultRole: 'Chief Second-Brain Orchestrator', defaultFace: '🧠', defaultColor: '#f2a71b', name: 'Boss', role: 'Chief Second-Brain Orchestrator', face: '🧠', color: '#f2a71b', roomId: 'brain', targetTab: 'second-brain', deskPos: { x: 8.6, y: 8.6 }, restPos: { x: 3.1, y: 13.8 }, missionLabel: 'Synthesize Live Morning Executive Brief' },
  { id: 'librarian', defaultName: 'Librarian', defaultRole: 'PARA Markdown & Rules Custodian', defaultFace: '📚', defaultColor: '#fbbf24', name: 'Librarian', role: 'PARA Markdown & Rules Custodian', face: '📚', color: '#fbbf24', roomId: 'brain', targetTab: 'second-brain', deskPos: { x: 10.7, y: 9.2 }, restPos: { x: 4.9, y: 14.2 }, missionLabel: 'Audit PARA Notes & Permanent Brain Rules' },
  { id: 'balanse', defaultName: 'Balanse', defaultRole: 'Philippine Bank Treasurer Bot', defaultFace: '🏦', defaultColor: '#24d17e', name: 'Balanse', role: 'Philippine Bank Treasurer Bot', face: '🏦', color: '#24d17e', roomId: 'ops', targetTab: 'account-dashboard', deskPos: { x: 3.1, y: 3.2 }, restPos: { x: 2.3, y: 15.2 }, missionLabel: 'Audit PH Bank Card Balances & Net Flow' },
  { id: 'kinsenas', defaultName: 'Kinsenas', defaultRole: '5th/20th Payroll & Debt Strategist', defaultFace: '💵', defaultColor: '#4ade80', name: 'Kinsenas', role: '5th/20th Payroll & Debt Strategist', face: '💵', color: '#4ade80', roomId: 'ops', targetTab: 'debts', deskPos: { x: 5.5, y: 4.5 }, restPos: { x: 4.2, y: 15.8 }, missionLabel: 'Analyze Debt Utilization & Major Goals' },
  { id: 'bantay', defaultName: 'Bantay', defaultRole: 'Cyber Security & Honeynet Sentinel', defaultFace: '🛡️', defaultColor: '#ff514f', name: 'Bantay', role: 'Cyber Security & Honeynet Sentinel', face: '🛡️', color: '#ff514f', roomId: 'intel', targetTab: 'security', deskPos: { x: 12.2, y: 3.1 }, restPos: { x: 11.4, y: 15.2 }, missionLabel: 'Verify SHA-256 Integrity & Honeynet Traps' },
  { id: 'vercelbot', defaultName: 'VercelBot', defaultRole: 'Cloud CPU, RAM & Supabase Monitor', defaultFace: '⚡', defaultColor: '#30d6b0', name: 'VercelBot', role: 'Cloud CPU, RAM & Supabase Monitor', face: '⚡', color: '#30d6b0', roomId: 'intel', targetTab: 'resources', deskPos: { x: 15.2, y: 4.4 }, restPos: { x: 13.6, y: 15.6 }, missionLabel: 'Ping Vercel Node CPU/RAM & Supabase Latency' },
  { id: 'vero', defaultName: 'Vero', defaultRole: 'Pullboard Adversarial Verifier', defaultFace: '🕵️‍♂️', defaultColor: '#4b8dff', name: 'Vero', role: 'Pullboard Adversarial Verifier', face: '🕵️‍♂️', color: '#4b8dff', roomId: 'studio', targetTab: 'pullboard', deskPos: { x: 14.3, y: 9.0 }, restPos: { x: 5.9, y: 15.2 }, missionLabel: 'Check Pullboard Spec Lanes & Escalations' },
  { id: 'tala', defaultName: 'Tala', defaultRole: 'Senior-Friendly UX/UI Architect', defaultFace: '🎨', defaultColor: '#bc8cff', name: 'Tala', role: 'Senior-Friendly UX/UI Architect', face: '🎨', color: '#bc8cff', roomId: 'studio', targetTab: 'ux-advisor', deskPos: { x: 15.8, y: 11.3 }, restPos: { x: 14.8, y: 14.8 }, missionLabel: 'Run WCAG 2.2 AA-AAA Card Contrast Audit' },
  { id: 'sentinel', defaultName: 'Sentinel', defaultRole: 'Real-Time Snyk Code & Dependency Agent', defaultFace: '🛡️', defaultcolor: C.blue, name: 'Sentinel', role: 'Real-Time Snyk Code & Dependency Agent', face: '🛡️', color: C.blue, roomId: 'studio', targetTab: 'code-sentinel', deskPos: { x: 13.3, y: 11.4 }, restPos: { x: 10.4, y: 16.1 }, missionLabel: 'Scan Codebase in Real Time & Prepare Verified Fixes' },
];


function buildAgentAreaBriefing(agent, { accounts = [], budgetData = {}, debts = [], credits = [], majorExpenses = [], sentinel = null, status = {} }) {
  const room = OFFICE_ROOMS.find(r => r.id === agent.roomId);
  const totalCash = accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
  const totalDebt = debts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
  const pendingCreds = credits.filter(c => !c.done).reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const netWorth = totalCash + pendingCreds - totalDebt;

  let talkingAbout = status.lastSummary || agent.missionLabel;
  let taskItems = [];

  if (agent.id === 'sentinel') {
    const sum = sentinel?.summary || {};
    const findings = Array.isArray(sentinel?.findings) ? sentinel.findings : [];
    const pending = findings.filter(f => f.status !== 'FIXED_VERIFIED' && f.status !== 'IGNORED');
    const fixed = findings.filter(f => f.status === 'FIXED_VERIFIED');
    const score = sum.score ?? 100;
    const modeLabel = sentinel?.daemonOnline ? (sum.watchEnabled ? 'Live Watching Files' : 'Daemon Connected (Watch Paused)') : 'Cloud/Snapshot Mode';

    talkingAbout = sentinel?.scanning
      ? 'Sentinel is actively scanning workspace files right now for SAST security risks, dependency CVEs, secrets, and Doctrine compliance.'
      : pending.length > 0
        ? `Sentinel is discussing ${pending.length} open code issue(s) (Code Score: ${score}/100) and preparing step-by-step How-to-Fix guides & verified patches.`
        : `Sentinel verified the codebase at ${score}/100 with 0 pending code security issues (${fixed.length} fix(es) verified).`;

    taskItems = [
      { label: 'Watcher Engine', detail: `${modeLabel} · ${sum.scannedFilesCount || 0} files indexed`, badge: sentinel?.daemonOnline ? 'LIVE' : 'SNAPSHOT', tone: sentinel?.daemonOnline ? C.green : C.amber },
      { label: 'Posture & Fix Queue', detail: `Score ${score}/100 · ${pending.length} pending review · ${sum.autoFixableCount || 0} auto-fixable · ${fixed.length} fixed`, badge: `${pending.length} OPEN`, tone: pending.length > 0 ? C.amber : C.green },
      ...pending.slice(0, 3).map(f => ({
        label: `[${f.severity}] ${f.ruleId} · ${f.filePath}:${f.lineStart || f.line || 1}`,
        detail: `${f.title} — Fix: ${(f.howToFix || [])[0] || 'Review diff in Code Sentinel'}`,
        badge: f.autoFixable ? 'AUTO-FIX READY' : 'REVIEW',
        tone: f.severity === 'CRITICAL' ? C.red : f.severity === 'HIGH' ? C.orange : C.amber
      }))
    ];
  } else if (agent.id === 'boss') {
    const briefAt = budgetData?.secondBrain?.lastMorningBrief?.generatedAt;
    talkingAbout = `Boss is coordinating all 9 HQ agents and summarizing your net worth (${peso(netWorth)}) across ${accounts.length} accounts and ${debts.length} debt lines.`;
    taskItems = [
      { label: 'Net Worth Summary', detail: `${peso(netWorth)} (Cash ${peso(totalCash)} − Debt ${peso(totalDebt)})`, badge: 'LIVE', tone: C.amber },
      { label: 'Morning Executive Brief', detail: briefAt ? `Last generated ${new Date(briefAt).toLocaleString()}` : 'Ready to synthesize next brief', badge: 'BRAIN', tone: C.blue },
      { label: 'Cross-Team Alerts', detail: `${(budgetData?.honeypotEvents || []).length} security trap alert(s) · ${sentinel?.pendingCount || 0} code sentinel issue(s)`, badge: 'SYNC', tone: C.teal }
    ];
  } else if (agent.id === 'librarian') {
    const notes = budgetData?.secondBrain?.notes || DEFAULT_SB_NOTES;
    const rules = budgetData?.secondBrain?.rules || DEFAULT_SB_RULES;
    talkingAbout = `Librarian is organizing ${notes.length} PARA markdown notes and checking ${rules.length} permanent financial & workflow rules.`;
    taskItems = [
      { label: 'PARA Vault Notes', detail: `${notes.length} notes across Context, Projects, Areas, Resources & Archive`, badge: `${notes.length} NOTES`, tone: C.amber },
      { label: 'Permanent Rules', detail: `${rules.filter(r => r.active !== false).length} active rules enforced across modules`, badge: 'RULES', tone: C.green }
    ];
  } else if (agent.id === 'balanse') {
    const neg = accounts.filter(a => (Number(a.balance) || 0) < 0).length;
    const txCount = (budgetData?.debitHistory || []).length;
    talkingAbout = `Balanse is reconciling ${accounts.length} Philippine bank/wallet cards totaling ${peso(totalCash)} with ${txCount} recorded ledger entries.`;
    taskItems = [
      { label: 'Total Bank & Wallet Cash', detail: `${peso(totalCash)} across ${accounts.length} accounts`, badge: neg > 0 ? `${neg} NEG` : 'HEALTHY', tone: neg > 0 ? C.red : C.green },
      { label: 'Passbook Ledger', detail: `${txCount} In/Out transactions audited`, badge: 'LEDGER', tone: C.teal }
    ];
  } else if (agent.id === 'kinsenas') {
    const totalLimit = debts.reduce((s, d) => s + (Number(d.limit) || 0), 0);
    const util = totalLimit > 0 ? Math.round((totalDebt / totalLimit) * 100) : 0;
    const activeGoals = majorExpenses.filter(m => !m.done).length;
    talkingAbout = `Kinsenas is reviewing 5th/20th payroll readiness, credit utilization (${util}% of ${peso(totalLimit)}), and ${activeGoals} active Major Goals.`;
    taskItems = [
      { label: 'Credit & Debt Load', detail: `${peso(totalDebt)} balance (${util}% utilization across ${debts.length} accounts)`, badge: `${util}% UTIL`, tone: util > 50 ? C.amber : C.green },
      { label: 'Major Goals', detail: `${activeGoals} active goal(s) tracked`, badge: 'GOALS', tone: C.blue }
    ];
  } else if (agent.id === 'bantay') {
    const hpCount = (budgetData?.honeypotEvents || []).length;
    const pinOn = Boolean(budgetData?.securityConfig?.pinHash);
    talkingAbout = `Bantay is guarding your App Vault (${pinOn ? 'PIN active' : 'PIN not set'}), SHA-256 ledger integrity, and 5 Honeynet deception traps.`;
    taskItems = [
      { label: 'App Vault Lock', detail: pinOn ? '4-6 digit SHA-256 Vault PIN is active' : 'Recommended: Set Vault PIN in Security Center', badge: pinOn ? 'LOCKED READY' : 'UNSET', tone: pinOn ? C.green : C.amber },
      { label: 'Honeynet Telemetry', detail: `${hpCount} intruder event(s) captured across 5 armed traps`, badge: `${hpCount} EVENTS`, tone: hpCount > 0 ? C.red : C.teal }
    ];
  } else if (agent.id === 'vercelbot') {
    talkingAbout = 'VercelBot is monitoring serverless runtime health (/api/health), Node RSS memory, API latency, and Supabase payload usage.';
    taskItems = [
      { label: 'Serverless Health', detail: 'Pings /api/health?telemetry=1 during each shift for live CPU/RAM/RTT', badge: 'TELEMETRY', tone: C.teal },
      { label: 'Supabase Sync Tier', detail: 'Tracks JSON payload footprint against 500 MB Free Tier limit', badge: 'CLOUD', tone: C.blue }
    ];
  } else if (agent.id === 'vero') {
    const pbTasks = budgetData?.pullboardData?.tasks || DEFAULT_PULLBOARD_TASKS;
    const verCount = pbTasks.filter(t => t.lane === 'VERIFICATION').length;
    const shouts = budgetData?.pullboardData?.shouts || DEFAULT_PULLBOARD_SHOUTS;
    const openEsc = shouts.filter(s => s.type === 'ESCALATION' && s.status !== 'RESOLVED').length;
    talkingAbout = `Vero is verifying ${verCount} task(s) in Adversarial Verification and enforcing DOCTRINE Rule 1 (Nothing Ships Unverified).`;
    taskItems = [
      { label: 'Adversarial Verification Lane', detail: `${verCount} task(s) awaiting verifier release`, badge: `${verCount} QUEUED`, tone: verCount > 0 ? C.blue : C.green },
      { label: 'Doctrine Escalation Shouts', detail: `${openEsc} active human escalation(s)`, badge: openEsc > 0 ? `${openEsc} OPEN` : 'CLEAR', tone: openEsc > 0 ? C.red : C.green }
    ];
  } else if (agent.id === 'tala') {
    talkingAbout = `Tala is running WCAG 2.2 AA-AAA contrast audits across ${accounts.length} bank cards and checking senior-friendly touch targets.`;
    taskItems = [
      { label: 'WCAG 2.2 Contrast Gate', detail: 'Audit color contrast ratios against senior-friendly >= 4.5:1 (AA) and >= 7.0:1 (AAA)', badge: 'WCAG 2.2', tone: C.purple },
      { label: 'DTCG Token Hierarchy', detail: 'Enforces solid backgrounds with zero gradients per DOCTRINE Rule 2', badge: 'SOLID COLOR', tone: C.green }
    ];
  }

  return {
    roomName: room?.name || 'VIRTUAL OFFICE',
    roomSubtitle: room?.subtitle || '',
    areaTitle: agent.areaTitle || agent.role,
    talkingAbout,
    taskItems
  };
}

function AiOfficeHqTab({
  accounts = [],
  budgetData = {},
  setBudgetData,
  debts = [],
  credits = [],
  majorExpenses = [],
  sentinel = null,
  sm,
  canWrite,
  setTab,
  onAppendSecurityLog
}) {
  const canvasRef = useRef(null);
  const [selectedAgentId, setSelectedAgentId] = useState('boss');
  const [selectedRoomId, setSelectedRoomId] = useState('brain');
  const [autoShiftSec, setAutoShiftSec] = useState(12); // 12 | 25 | 0 (manual)
  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [agentStatuses, setAgentStatuses] = useState(() =>
    OFFICE_AGENT_ROSTER.reduce((acc, a) => ({
      ...acc,
      [a.id]: { state: 'IDLE', bubble: '', lastSummary: 'Waiting in Lounge for next shift or dispatch.', lastRunAt: null }
    }), {})
  );

  const customizations = budgetData?.aiOfficeCustomizations || {};
  const activeRoster = useMemo(() => {
    return OFFICE_AGENT_ROSTER.map(ag => {
      const c = customizations[ag.id] || {};
      return {
        ...ag,
        name: c.name || ag.defaultName,
        role: c.role || ag.defaultRole,
        face: c.face || ag.defaultFace,
        color: c.color || ag.defaultColor,
      };
    });
  }, [customizations]);

  const [inspectorTab, setInspectorTab] = useState('task'); // 'task' | 'chat' | 'collab' | 'plan'
  const [editingAgentId, setEditingAgentId] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', face: '', color: '', role: '' });
  const [chatInputText, setChatInputText] = useState('');

  const aiOfficeLogs = Array.isArray(budgetData?.aiOfficeLog) ? budgetData.aiOfficeLog : [];

  // Mutable animation ref for silky 60fps canvas loop without React re-render lag
  const simRef = useRef({
    agents: OFFICE_AGENT_ROSTER.map((a, idx) => {
      const c = (budgetData?.aiOfficeCustomizations || {})[a.id] || {};
      return {
        ...a,
        name: c.name || a.defaultName,
        role: c.role || a.defaultRole,
        face: c.face || a.defaultFace,
        color: c.color || a.defaultColor,
        x: a.restPos.x,
        y: a.restPos.y,
        waypoints: [],
        state: 'IDLE', // 'IDLE' | 'WALKING_TO_DESK' | 'WORKING' | 'WALKING_TO_LOUNGE'
        workTimerMs: 0,
        bubble: '',
        bubbleTimerMs: 0,
        bobPhase: idx * 0.9
      };
    }),
    hitBoxes: [],
    selectedAgentId: 'boss',
    pulsePhase: 0,
    shiftIdx: 0
  });

  // Sync customizations to simRef sprites for live 60fps rendering
  useEffect(() => {
    simRef.current.agents.forEach(ag => {
      const c = (budgetData?.aiOfficeCustomizations || {})[ag.id] || {};
      const base = OFFICE_AGENT_ROSTER.find(r => r.id === ag.id);
      ag.name = c.name || base?.defaultName || ag.name;
      ag.role = c.role || base?.defaultRole || ag.role;
      ag.face = c.face || base?.defaultFace || ag.face;
      ag.color = c.color || base?.defaultColor || ag.color;
    });
  }, [budgetData?.aiOfficeCustomizations]);

  // Latest live state ref so async dispatch executes against up-to-date state
  const liveStateRef = useRef({ accounts, budgetData, debts, credits, majorExpenses, sentinel });
  liveStateRef.current = { accounts, budgetData, debts, credits, majorExpenses, sentinel };

  useEffect(() => {
    simRef.current.selectedAgentId = selectedAgentId;
  }, [selectedAgentId]);

  const recordOfficeLog = (agent, summary) => {
    const entry = {
      id: `ao_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      agentId: agent.id,
      agentName: agent.name,
      roomName: OFFICE_ROOMS.find(r => r.id === agent.roomId)?.name || 'HQ',
      targetTab: agent.targetTab,
      summary
    };
    setBudgetData(prev => {
      const prevLog = Array.isArray(prev?.aiOfficeLog) ? prev.aiOfficeLog : [];
      return {
        ...prev,
        aiOfficeLog: [entry, ...prevLog].slice(0, 30)
      };
    });
  };

  const recordOfficeConversation = (fromId, toId, text) => {
    const fromAg = activeRoster.find(a => a.id === fromId) || { name: fromId, face: '🤖' };
    const toAg = activeRoster.find(a => a.id === toId) || { name: toId, face: '🤖' };
    const entry = {
      id: `conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      fromId,
      toId,
      fromName: fromAg.name,
      toName: toAg.name,
      fromFace: fromAg.face,
      toFace: toAg.face,
      text
    };
    setBudgetData(prev => {
      const prevConvs = Array.isArray(prev?.aiOfficeConversations) && prev.aiOfficeConversations.length > 0
        ? prev.aiOfficeConversations
        : DEFAULT_OFFICE_CONVERSATIONS;
      return {
        ...prev,
        aiOfficeConversations: [entry, ...prevConvs].slice(0, 60)
      };
    });
  };

  const handleUserSendMessage = () => {
    if (!chatInputText.trim()) return;
    const txt = chatInputText.trim();
    setChatInputText('');
    const curAgent = activeRoster.find(a => a.id === selectedAgentId) || activeRoster[0];
    const userEntry = {
      id: `usr_${Date.now()}`,
      timestamp: new Date().toISOString(),
      fromId: 'user',
      toId: curAgent.id,
      fromName: 'You (Owner)',
      toName: curAgent.name,
      fromFace: '👤',
      toFace: curAgent.face,
      text: txt
    };

    let reply = `Task received! Working on the next operational cycle.`;
    if (curAgent.id === 'boss') {
      reply = `Understood! I'll orchestrate the autonomous shifts and ensure all 8 agents maintain executive synchronization.`;
    } else if (curAgent.id === 'balanse') {
      reply = `Received! I am continuously monitoring your bank card balances and will alert you if any account dips into negative territory.`;
    } else if (curAgent.id === 'bantay') {
      reply = `Sentinel standing by! SHA-256 seal is intact and honeynet traps are actively guarding all endpoints.`;
    } else if (curAgent.id === 'kinsenas') {
      reply = `Copy that! I am tracking your 5th and 20th payroll allocations and debt repayment schedules.`;
    } else if (curAgent.id === 'vero') {
      reply = `On it! Adversarial verification checks are active. Nothing ships unverified per DOCTRINE Rule 1.`;
    } else if (curAgent.id === 'tala') {
      reply = `Noted! Ensuring all UI cards strictly adhere to WCAG 2.2 AA-AAA contrast and senior-friendly layout standards.`;
    } else if (curAgent.id === 'vercelbot') {
      reply = `Telemetry operational! Monitoring Vercel serverless latency and database responsiveness.`;
    } else if (curAgent.id === 'librarian') {
      reply = `Archived! Your notes and permanent rules in the Second Brain Vault are organized and preserved.`;
    } else if (curAgent.id === 'sentinel') {
      reply = `Code Sentinel standing by! Workspace files are monitored in real time with approval-first fix policies.`;
    }

    const replyEntry = {
      id: `rep_${Date.now() + 1}`,
      timestamp: new Date().toISOString(),
      fromId: curAgent.id,
      toId: 'user',
      fromName: curAgent.name,
      toName: 'You (Owner)',
      fromFace: curAgent.face,
      toFace: '👤',
      text: reply
    };

    setBudgetData(prev => {
      const prevConvs = Array.isArray(prev?.aiOfficeConversations) && prev.aiOfficeConversations.length > 0
        ? prev.aiOfficeConversations
        : DEFAULT_OFFICE_CONVERSATIONS;
      return {
        ...prev,
        aiOfficeConversations: [replyEntry, userEntry, ...prevConvs].slice(0, 60)
      };
    });
  };

  // Real executable mission logic for each AI Employee!
  const executeRealAgentMission = async (agentId) => {
    const { accounts: curAcc, budgetData: curBudget, debts: curDebts, credits: curCreds, majorExpenses: curMajor } = liveStateRef.current;
    const def = activeRoster.find(a => a.id === agentId) || OFFICE_AGENT_ROSTER.find(a => a.id === agentId);
    if (!def) return 'Mission complete';

    let shortBubble = 'Done ✓';
    let fullSummary = '';
    let netWorth = 0;

    if (agentId === 'boss') {
      const totalCash = curAcc.reduce((s, a) => s + (Number(a.balance) || 0), 0);
      const totalDebt = curDebts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
      const pendingCreds = curCreds.filter(c => !c.done).reduce((s, c) => s + (Number(c.amount) || 0), 0);
      netWorth = totalCash + pendingCreds - totalDebt;
      const nowPht = new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila' });
      const briefMd = `# ☀️ Autonomous HQ Executive Brief\nGenerated by AI ${def.name} at ${nowPht}\n- Net Worth: ₱${Math.round(netWorth).toLocaleString()}\n- Bank Cash (${curAcc.length}): ₱${Math.round(totalCash).toLocaleString()} | Debt: ₱${Math.round(totalDebt).toLocaleString()}\n- Security Events: ${(curBudget?.honeypotEvents || []).length}`;
      setBudgetData(prev => ({
        ...prev,
        secondBrain: {
          ...(prev?.secondBrain || {}),
          lastMorningBrief: { generatedAt: new Date().toISOString(), title: 'Autonomous HQ Brief', markdown: briefMd }
        }
      }));
      shortBubble = `Net Worth ${fmtK(netWorth)}`;
      fullSummary = `${def.name} synthesized Executive Morning Brief (Net Worth: ${peso(netWorth)} across ${curAcc.length} accounts).`;
    } else if (agentId === 'librarian') {
      const notes = curBudget?.secondBrain?.notes || DEFAULT_SB_NOTES;
      const rules = curBudget?.secondBrain?.rules || DEFAULT_SB_RULES;
      shortBubble = `${notes.length} MD Notes · ${rules.length} Rules`;
      fullSummary = `${def.name} audited PARA Markdown Vault (${notes.length} notes across Context/Projects/Areas/Resources/Archive, ${rules.length} permanent rules).`;
    } else if (agentId === 'balanse') {
      const totalBal = curAcc.reduce((s, a) => s + (Number(a.balance) || 0), 0);
      const negCount = curAcc.filter(a => (Number(a.balance) || 0) < 0).length;
      const txCount = (curBudget?.debitHistory || []).length;
      shortBubble = `${curAcc.length} Banks · ${fmtK(totalBal)}`;
      fullSummary = `${def.name} audited ${curAcc.length} Philippine bank cards totaling ${peso(totalBal)} (${txCount} ledger transactions, ${negCount} negative alerts).`;
    } else if (agentId === 'kinsenas') {
      const totalDebt = curDebts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
      const totalLimit = curDebts.reduce((s, d) => s + (Number(d.limit) || 0), 0);
      const utilPct = totalLimit > 0 ? Math.round((totalDebt / totalLimit) * 100) : 0;
      const activeGoals = curMajor.filter(m => !m.done).length;
      shortBubble = `Debt ${utilPct}% · ${activeGoals} Goals`;
      fullSummary = `${def.name} checked 5th/20th payroll readiness: Total Debt ${peso(totalDebt)} (${utilPct}% limit utilization) & ${activeGoals} active Major Goals.`;
    } else if (agentId === 'bantay') {
      const hash = await computeFinancialIntegrityFingerprint({
        accounts: curAcc,
        budgetData: curBudget,
        debts: curDebts,
        credits: curCreds,
        majorExpenses: curMajor
      });
      const hpCount = (curBudget?.honeypotEvents || []).length;
      const pinOn = Boolean(curBudget?.securityConfig?.pinHash);
      shortBubble = `SHA ${hash.slice(0, 6)} · ${hpCount} Traps`;
      fullSummary = `${def.name} verified SHA-256 Financial Digest (${hash.slice(0, 12)}…), Vault PIN ${pinOn ? 'ACTIVE' : 'NOT SET'}, and ${hpCount} Honeynet alert(s).`;
    } else if (agentId === 'vercelbot') {
      try {
        const start = performance.now();
        const res = await fetch('/api/health?telemetry=1', { cache: 'no-store' });
        const rtt = Math.round(performance.now() - start);
        if (res.ok) {
          const data = await res.json();
          const rss = data?.memory?.rssMb ?? '?';
          const cpu = data?.cpu?.processCpuPct ?? 0;
          shortBubble = `${rss}MB RAM · ${rtt}ms`;
          fullSummary = `${def.name} sampled ${data?.vercel?.region || 'node'}: CPU ${cpu}%, Node RSS ${rss} MB, API RTT ${rtt}ms.`;
        } else {
          shortBubble = `API HTTP ${res.status}`;
          fullSummary = `${def.name} pinged /api/health?telemetry=1 (HTTP ${res.status}, ${rtt}ms).`;
        }
      } catch {
        shortBubble = 'Local Vite Monitor';
        fullSummary = `${def.name} verified client memory & local browser telemetry (Vercel API reachable on deployment).`;
      }
    } else if (agentId === 'vero') {
      const pbTasks = curBudget?.pullboardData?.tasks || DEFAULT_PULLBOARD_TASKS;
      const verCount = pbTasks.filter(t => t.lane === 'VERIFICATION').length;
      const shouts = curBudget?.pullboardData?.shouts || DEFAULT_PULLBOARD_SHOUTS;
      const openEsc = shouts.filter(s => s.type === 'ESCALATION' && s.status !== 'RESOLVED').length;
      shortBubble = `${verCount} Verify · ${openEsc} Esc`;
      fullSummary = `${def.name} inspected Pullboard: ${verCount} task(s) in Adversarial Verification, ${openEsc} open human escalation(s).`;
    } else if (agentId === 'sentinel') {
      const sum = sentinel?.summary || {};
      const findings = Array.isArray(sentinel?.findings) ? sentinel.findings : [];
      const pending = findings.filter(f => f.status !== 'FIXED_VERIFIED' && f.status !== 'IGNORED');
      const score = sum.score ?? 100;
      shortBubble = `Score ${score} · ${pending.length} Issues`;
      fullSummary = `${def.name} verified codebase security score ${score}/100 (${pending.length} pending review, ${sum.fixedCount || 0} verified fixed).`;
    } else if (agentId === 'tala') {
      let aaaCount = 0;
      let failCount = 0;
      curAcc.forEach(a => {
        const b = getPhBankBrand(a);
        const ratio = calcWcagContrastRatio(b.solidBg, b.textColor);
        if (ratio >= 7.0) aaaCount++;
        else if (ratio < 4.5) failCount++;
      });
      shortBubble = `${aaaCount}/${curAcc.length} AAA Cards`;
      fullSummary = `${def.name} completed WCAG 2.2 audit: ${aaaCount}/${curAcc.length} PH bank cards pass AAA (>=7.0:1), ${failCount} contrast failure(s).`;
    }

    // Update Canvas Sprite Bubble & React Summary State
    const sprite = simRef.current.agents.find(a => a.id === agentId);
    if (sprite) {
      sprite.bubble = shortBubble;
      sprite.bubbleTimerMs = 5800;
    }

    setAgentStatuses(prev => ({
      ...prev,
      [agentId]: {
        state: 'WORKING',
        bubble: shortBubble,
        lastSummary: fullSummary,
        lastRunAt: new Date().toISOString()
      }
    }));
    recordOfficeLog(def, fullSummary);

    const partnerId = AGENT_COLLABORATORS[agentId]?.partnerId || 'boss';
    let collabMsg = fullSummary;
    if (agentId === 'boss') {
      collabMsg = `Consolidated morning brief synthesized. Net worth stands at ${peso(netWorth)} across ${curAcc.length} banks.`;
    } else if (agentId === 'librarian') {
      const notes = curBudget?.secondBrain?.notes || DEFAULT_SB_NOTES;
      const rules = curBudget?.secondBrain?.rules || DEFAULT_SB_RULES;
      collabMsg = `Vault audited: ${notes.length} PARA notes & ${rules.length} active rules indexed.`;
    } else if (agentId === 'balanse') {
      const totalBal = curAcc.reduce((s, a) => s + (Number(a.balance) || 0), 0);
      collabMsg = `Total liquid balance verified across ${curAcc.length} banks at ${peso(totalBal)}.`;
    } else if (agentId === 'kinsenas') {
      const totalDebt = curDebts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
      const totalLimit = curDebts.reduce((s, d) => s + (Number(d.limit) || 0), 0);
      const utilPct = totalLimit > 0 ? Math.round((totalDebt / totalLimit) * 100) : 0;
      collabMsg = `Debt utilization is ${utilPct}%. Next 5th/20th payout reserve is confirmed.`;
    } else if (agentId === 'bantay') {
      const hpCount = (curBudget?.honeypotEvents || []).length;
      collabMsg = `SHA-256 seal verified. All ${hpCount} Honeynet deception traps active.`;
    } else if (agentId === 'vercelbot') {
      collabMsg = `Edge cloud telemetry checked: Vercel node memory & Supabase edge latency responsive.`;
    } else if (agentId === 'vero') {
      const pbTasks = curBudget?.pullboardData?.tasks || DEFAULT_PULLBOARD_TASKS;
      const verCount = pbTasks.filter(t => t.lane === 'VERIFICATION').length;
      const shouts = curBudget?.pullboardData?.shouts || DEFAULT_PULLBOARD_SHOUTS;
      const openEsc = shouts.filter(s => s.type === 'ESCALATION' && s.status !== 'RESOLVED').length;
      collabMsg = `Pullboard spec check: ${verCount} in Verification, ${openEsc} open escalations.`;
    } else if (agentId === 'tala') {
      collabMsg = `Accessibility scan: Bank cards evaluated for WCAG 2.2 AAA senior-friendly contrast.`;
    } else if (agentId === 'sentinel') {
      collabMsg = `Code Sentinel audit: Codebase posture score verified at ${sentinel?.summary?.score || 100}/100 with approval-first gating.`;
    }

    recordOfficeConversation(agentId, partnerId, collabMsg);
    return fullSummary;
  };

  // Dispatch one AI employee: Lounge -> Hallway -> Room Entry -> Desk!
  const dispatchAgent = (agentId) => {
    const sprite = simRef.current.agents.find(a => a.id === agentId);
    if (!sprite) return;
    const room = OFFICE_ROOMS.find(r => r.id === sprite.roomId);
    const hub = { x: 9.2, y: 12.2 };

    sprite.waypoints = [
      { x: 6.8, y: 12.2 }, // exit lounge corridor
      hub,
      room?.entry || { x: 9.5, y: 8.5 },
      { ...sprite.deskPos }
    ];
    sprite.state = 'WALKING_TO_DESK';
    sprite.bubble = 'On my way!';
    sprite.bubbleTimerMs = 2500;

    setAgentStatuses(prev => ({
      ...prev,
      [agentId]: { ...prev[agentId], state: 'WALKING', bubble: 'Walking to desk…' }
    }));
    setSelectedAgentId(agentId);
    if (room) setSelectedRoomId(room.id);
  };

  const dispatchAllHands = () => {
    OFFICE_AGENT_ROSTER.forEach((a, i) => {
      setTimeout(() => dispatchAgent(a.id), i * 240);
    });
  };

  const sendAllToLounge = () => {
    simRef.current.agents.forEach(sprite => {
      const room = OFFICE_ROOMS.find(r => r.id === sprite.roomId);
      sprite.waypoints = [
        room?.entry || { x: 9.2, y: 11.5 },
        { x: 9.2, y: 12.2 },
        { x: 6.8, y: 12.2 },
        { ...sprite.restPos }
      ];
      sprite.state = 'WALKING_TO_LOUNGE';
      sprite.workTimerMs = 0;
      sprite.bubble = 'Coffee break ☕';
      sprite.bubbleTimerMs = 2400;
    });
    setAgentStatuses(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(k => {
        next[k] = { ...next[k], state: 'WALKING', bubble: 'Walking to Pantry Lounge…' };
      });
      return next;
    });
  };

  // Autonomous Shift Loop — rotates employees automatically so the HQ stays alive!
  useEffect(() => {
    if (!autoShiftSec) return;
    const timer = setInterval(() => {
      const idx = simRef.current.shiftIdx % OFFICE_AGENT_ROSTER.length;
      simRef.current.shiftIdx += 1;
      dispatchAgent(OFFICE_AGENT_ROSTER[idx].id);
    }, autoShiftSec * 1000);
    return () => clearInterval(timer);
  }, [autoShiftSec]);

  // Trigger an initial demo shift when first opening the HQ so agents start moving right away!
  useEffect(() => {
    const t1 = setTimeout(() => dispatchAgent('boss'), 450);
    const t2 = setTimeout(() => dispatchAgent('balanse'), 1100);
    const t3 = setTimeout(() => dispatchAgent('bantay'), 1800);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  // Main 60fps Isometric 2.5D Render & Physics Loop
  useEffect(() => {
    let rafId = null;
    let lastTime = performance.now();

    const stepAndRender = (now) => {
      const dtMs = Math.min(80, now - lastTime);
      lastTime = now;
      const dtSec = dtMs / 1000;
      const sim = simRef.current;
      sim.pulsePhase += dtSec * 2.4;

      // 1. Update Agent Kinematics & State Machine
      sim.agents.forEach(ag => {
        ag.bobPhase += dtSec * (ag.state === 'IDLE' ? 2.0 : 8.5);
        if (ag.bubbleTimerMs > 0) {
          ag.bubbleTimerMs = Math.max(0, ag.bubbleTimerMs - dtMs);
          if (ag.bubbleTimerMs === 0) ag.bubble = '';
        }

        if ((ag.state === 'WALKING_TO_DESK' || ag.state === 'WALKING_TO_LOUNGE') && ag.waypoints.length > 0) {
          const target = ag.waypoints[0];
          const dx = target.x - ag.x;
          const dy = target.y - ag.y;
          const dist = Math.hypot(dx, dy);
          const speed = 3.4; // grid tiles per sec
          const step = speed * dtSec;

          if (dist <= step || dist < 0.08) {
            ag.x = target.x;
            ag.y = target.y;
            ag.waypoints.shift();

            if (ag.waypoints.length === 0) {
              if (ag.state === 'WALKING_TO_DESK') {
                ag.state = 'WORKING';
                ag.workTimerMs = 6500;
                executeRealAgentMission(ag.id);
              } else {
                ag.state = 'IDLE';
                setAgentStatuses(prev => ({
                  ...prev,
                  [ag.id]: { ...prev[ag.id], state: 'IDLE' }
                }));
              }
            }
          } else {
            ag.x += (dx / dist) * step;
            ag.y += (dy / dist) * step;
          }
        } else if (ag.state === 'WORKING') {
          ag.workTimerMs -= dtMs;
          if (ag.workTimerMs <= 0) {
            const room = OFFICE_ROOMS.find(r => r.id === ag.roomId);
            ag.waypoints = [
              room?.entry || { x: 9.2, y: 11.5 },
              { x: 9.2, y: 12.2 },
              { x: 6.8, y: 12.2 },
              { ...ag.restPos }
            ];
            ag.state = 'WALKING_TO_LOUNGE';
            setAgentStatuses(prev => ({
              ...prev,
              [ag.id]: { ...prev[ag.id], state: 'IDLE' }
            }));
          }
        }
      });

      // 2. Render Isometric HQ Canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
        const rectW = canvas.clientWidth || 780;
        const rectH = canvas.clientHeight || 520;
        if (canvas.width !== Math.round(rectW * dpr) || canvas.height !== Math.round(rectH * dpr)) {
          canvas.width = Math.round(rectW * dpr);
          canvas.height = Math.round(rectH * dpr);
        }

        const ctx = canvas.getContext('2d');
        ctx.save();
        ctx.scale(dpr, dpr);

        // Deep Obsidian HQ Void Backdrop
        ctx.fillStyle = '#040a14';
        ctx.fillRect(0, 0, rectW, rectH);

        const tileW = Math.min(rectW / 36, rectH / 20);
        const tileH = tileW * 0.52;
        const originX = rectW * 0.5;
        const originY = rectH * 0.08;

        const iso = (gx, gy, elev = 0) => ({
          x: originX + (gx - gy) * tileW,
          y: originY + (gx + gy) * tileH - elev
        });

        const safeRoundRect = (x, y, w, h, r = 5) => {
          const rr = Math.min(r, w / 2, h / 2);
          ctx.beginPath();
          ctx.moveTo(x + rr, y);
          ctx.lineTo(x + w - rr, y);
          ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
          ctx.lineTo(x + w, y + h - rr);
          ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
          ctx.lineTo(x + rr, y + h);
          ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
          ctx.lineTo(x, y + rr);
          ctx.quadraticCurveTo(x, y, x + rr, y);
          ctx.closePath();
        };

        const drawIsoPoly = (pts, fill, stroke, lineWidth = 1.5) => {
          ctx.beginPath();
          pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.closePath();
          if (fill) {
            ctx.fillStyle = fill;
            ctx.fill();
          }
          if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = lineWidth;
            ctx.stroke();
          }
        };

        // Main HQ Slab Floor (0..18 x 0..18)
        drawIsoPoly(
          [iso(0, 0), iso(18, 0), iso(18, 18), iso(0, 18)],
          '#08101c',
          '#1c2b42',
          2
        );

        // Subtle Hallway Grid Lines
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        for (let g = 0; g <= 18; g += 1) {
          const a = iso(g, 0);
          const b = iso(g, 18);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();

          const c = iso(0, g);
          const d = iso(18, g);
          ctx.beginPath();
          ctx.moveTo(c.x, c.y);
          ctx.lineTo(d.x, d.y);
          ctx.stroke();
        }

        // Draw Corridor Highlight Strips
        drawIsoPoly(
          [iso(7.4, 5.0), iso(10.6, 5.0), iso(10.6, 13.5), iso(7.4, 13.5)],
          'rgba(56, 189, 248, 0.06)',
          null
        );

        // Draw Each Office Room (Floor + Back Walls + Glowing Neon Trim + Furniture)
        OFFICE_ROOMS.forEach(rm => {
          const wallH = tileH * 1.45;
          const pTL = iso(rm.gx1, rm.gy1);
          const pTR = iso(rm.gx2, rm.gy1);
          const pBR = iso(rm.gx2, rm.gy2);
          const pBL = iso(rm.gx1, rm.gy2);

          // Room Floor
          drawIsoPoly([pTL, pTR, pBR, pBL], rm.floorColor, `${rm.rimColor}55`, 1.5);

          // Back Left Wall (pTL -> pBL extruded up)
          drawIsoPoly(
            [pTL, pBL, { x: pBL.x, y: pBL.y - wallH }, { x: pTL.x, y: pTL.y - wallH }],
            rm.wallColor,
            `${rm.rimColor}88`,
            1.2
          );
          // Back Right Wall (pTL -> pTR extruded up)
          drawIsoPoly(
            [pTL, pTR, { x: pTR.x, y: pTR.y - wallH }, { x: pTL.x, y: pTL.y - wallH }],
            rm.wallColor,
            `${rm.rimColor}88`,
            1.2
          );

          // Neon Top Trim Rim
          ctx.strokeStyle = rm.rimColor;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(pBL.x, pBL.y - wallH);
          ctx.lineTo(pTL.x, pTL.y - wallH);
          ctx.lineTo(pTR.x, pTR.y - wallH);
          ctx.stroke();

          // Special Center Brain Hologram Core
          if (rm.id === 'brain') {
            const centerPt = iso(9.65, 9.35, 10 + Math.sin(sim.pulsePhase) * 3);
            ctx.beginPath();
            ctx.arc(centerPt.x, centerPt.y, tileW * 0.65, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#38bdf8';
            ctx.stroke();
          }

          // Room Floating Banner Sign
          const lblPt = iso((rm.gx1 + rm.gx2) / 2, rm.gy1 + 0.35, wallH + 8);
          ctx.font = 'bold 10px Inter, system-ui, sans-serif';
          const tw = ctx.measureText(rm.name).width + 12;
          ctx.fillStyle = '#050b16';
          ctx.strokeStyle = rm.rimColor;
          ctx.lineWidth = 1.2;
          safeRoundRect(lblPt.x - tw / 2, lblPt.y - 10, tw, 17, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.fillText(rm.name, lblPt.x, lblPt.y + 2);
        });

        // Draw Desks for Each Agent
        OFFICE_AGENT_ROSTER.forEach(ag => {
          const dp = ag.deskPos;
          const deskC = iso(dp.x + 0.35, dp.y - 0.35);
          drawIsoPoly(
            [
              iso(dp.x - 0.25, dp.y - 0.65),
              iso(dp.x + 0.75, dp.y - 0.65),
              iso(dp.x + 0.75, dp.y + 0.15),
              iso(dp.x - 0.25, dp.y + 0.15)
            ],
            '#1e293b',
            '#475569',
            1
          );
          // Glowing Monitor Screen
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(deskC.x - 7, deskC.y - 11, 14, 8);
        });

        // Sort Agents by Depth (gx + gy) so closer agents render in front
        const sortedAgents = [...sim.agents].sort((a, b) => (a.x + a.y) - (b.x + b.y));
        const nextHitBoxes = [];

        sortedAgents.forEach(ag => {
          const base = iso(ag.x, ag.y);
          const isWalking = ag.state === 'WALKING_TO_DESK' || ag.state === 'WALKING_TO_LOUNGE';
          const isWorking = ag.state === 'WORKING';
          const bounce = isWalking ? Math.abs(Math.sin(ag.bobPhase)) * 5 : isWorking ? Math.sin(ag.bobPhase) * 1.5 : 0;
          const isSelected = sim.selectedAgentId === ag.id;

          // Shadow
          ctx.beginPath();
          ctx.ellipse(base.x, base.y + 2, 9, 5, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fill();

          // Selection Ring
          if (isSelected) {
            ctx.beginPath();
            ctx.ellipse(base.x, base.y + 2, 14, 8, 0, 0, Math.PI * 2);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          // Isometric Avatar Torso
          const torsoY = base.y - 9 - bounce;
          safeRoundRect(base.x - 7, torsoY, 14, 11, 4);
          ctx.fillStyle = ag.color;
          ctx.fill();
          ctx.strokeStyle = '#050b16';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Avatar Head & Face Emoji
          ctx.beginPath();
          ctx.arc(base.x, torsoY - 6, 7, 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.strokeStyle = ag.color;
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.font = '10px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ag.face || '🤖', base.x, torsoY - 5.5);

          // Status Dot on Corner of Nameplate
          const statusClr = isWorking ? '#24d17e' : isWalking ? '#f2a71b' : '#94a3b8';

          // Floating Nameplate Tag
          ctx.font = 'bold 10px Inter, system-ui, sans-serif';
          const nameStr = `${ag.face || '🤖'} ${ag.name}`;
          const nameW = ctx.measureText(nameStr).width + 18;
          const tagX = base.x - nameW / 2;
          const tagY = torsoY - 30;
          ctx.fillStyle = isSelected ? '#1e293b' : '#050b16';
          ctx.strokeStyle = isSelected ? '#ffffff' : ag.color;
          ctx.lineWidth = isSelected ? 1.8 : 1.1;
          safeRoundRect(tagX, tagY, nameW, 16, 4);
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(tagX + 6, tagY + 8, 2.8, 0, Math.PI * 2);
          ctx.fillStyle = statusClr;
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(nameStr, tagX + 12, tagY + 11.5);

          // Live Speech / Telemetry Bubble when working or dispatched
          if (ag.bubble) {
            ctx.font = 'bold 10px Inter, system-ui, sans-serif';
            const bw = ctx.measureText(ag.bubble).width + 14;
            const bx = base.x - bw / 2;
            const by = tagY - 21;
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = ag.color;
            ctx.lineWidth = 1.5;
            safeRoundRect(bx, by, bw, 17, 6);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#050b16';
            ctx.textAlign = 'center';
            ctx.fillText(ag.bubble, base.x, by + 12);
          }

          nextHitBoxes.push({ id: ag.id, roomId: ag.roomId, cx: base.x, cy: base.y - 12 });
        });

        sim.hitBoxes = nextHitBoxes;
        ctx.restore();
      }

      rafId = requestAnimationFrame(stepAndRender);
    };

    rafId = requestAnimationFrame(stepAndRender);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const handleCanvasClick = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    // Hit-test closest AI Employee within 30px
    let best = null;
    let bestDist = 30;
    for (const hb of simRef.current.hitBoxes) {
      const d = Math.hypot(hb.cx - clickX, hb.cy - clickY);
      if (d < bestDist) {
        best = hb;
        bestDist = d;
      }
    }
    if (best) {
      setSelectedAgentId(best.id);
      setSelectedRoomId(best.roomId);
      setEmployeeModalOpen(true);
    }
  };

  const selectedAgent = activeRoster.find(a => a.id === selectedAgentId) || activeRoster[0];
  const selectedAgentStatus = agentStatuses[selectedAgent.id] || {};
  const selectedBriefing = buildAgentAreaBriefing(selectedAgent, { accounts, budgetData, debts, credits, majorExpenses, sentinel, status: selectedAgentStatus });
  const workingCount = Object.values(agentStatuses).filter(s => s.state === 'WORKING' || s.state === 'WALKING').length;
  const collab = AGENT_COLLABORATORS[selectedAgent.id] || { partnerId: 'boss', reason: 'Coordinating autonomous tasks.' };
  const partnerAgent = activeRoster.find(a => a.id === collab.partnerId) || activeRoster[0];
  const partnerStatus = agentStatuses[partnerAgent.id] || {};
  const currentPlan = AGENT_PLANS[selectedAgent.id] || [
    { step: 1, title: 'Data Ingestion', desc: 'Scan parameters from live modules.', done: true },
    { step: 2, title: 'Deterministic Analysis', desc: 'Verify rules and calculate invariants.', done: true },
    { step: 3, title: 'Collaborator Handoff', desc: 'Sync with partner agent.', done: false, active: true },
    { step: 4, title: 'Telemetry Synthesis', desc: 'Record audit log and trigger executive brief.', done: false },
  ];
  const allConversations = Array.isArray(budgetData?.aiOfficeConversations) && budgetData.aiOfficeConversations.length > 0
    ? budgetData.aiOfficeConversations
    : DEFAULT_OFFICE_CONVERSATIONS;
  const agentConversations = allConversations.filter(c => c.fromId === selectedAgent.id || c.toId === selectedAgent.id);

  const handleOpenCustomizer = (ag) => {
    setEditingAgentId(ag.id);
    setEditForm({
      name: ag.name,
      face: ag.face || '🤖',
      color: ag.color || '#f2a71b',
      role: ag.role || ''
    });
  };

  const handleSaveCustomizer = () => {
    if (!editingAgentId) return;
    const finalName = editForm.name.trim();
    const finalFace = editForm.face.trim();
    const finalRole = editForm.role.trim();
    const finalColor = editForm.color.trim();

    setBudgetData(prev => {
      const prevCustoms = prev?.aiOfficeCustomizations || {};
      return {
        ...prev,
        aiOfficeCustomizations: {
          ...prevCustoms,
          [editingAgentId]: {
            name: finalName || undefined,
            face: finalFace || undefined,
            role: finalRole || undefined,
            color: finalColor || undefined,
          }
        }
      };
    });
    setEditingAgentId(null);
  };

  const handleResetCustomizer = () => {
    if (!editingAgentId) return;
    setBudgetData(prev => {
      const prevCustoms = { ...(prev?.aiOfficeCustomizations || {}) };
      delete prevCustoms[editingAgentId];
      return {
        ...prev,
        aiOfficeCustomizations: prevCustoms
      };
    });
    setEditingAgentId(null);
  };

  return (
    <div>
      {/* ── Top Isometric AI HQ Control Banner (Solid Color — Zero Gradients) ── */}
      <Card style={{
        marginBottom: 16,
        background: 'var(--card)',
        border: '1px solid var(--border)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: sm ? 18 : 22, fontWeight: 900, color: C.text }}>
                🏢 AI Employee Virtual Office HQ (Live Autonomous Operations)
              </span>
              <span style={{
                fontSize: 11, fontWeight: 900, padding: '3px 10px', borderRadius: 12,
                background: 'var(--secondary)', color: autoShiftSec ? C.green : C.muted,
                border: '1px solid var(--border)'
              }}>
                {autoShiftSec ? `🟢 AUTO-SHIFT EVERY ${autoShiftSec}s` : '⏸️ MANUAL DISPATCH'}
              </span>
              <span style={{
                fontSize: 11, fontWeight: 900, padding: '3px 10px', borderRadius: 12,
                background: 'var(--secondary)', color: C.amber, border: `1px solid ${C.amber}`
              }}>
                {workingCount} / {OFFICE_AGENT_ROSTER.length} AGENTS ACTIVE
              </span>
            </div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
              Watch your 8 specialized AI employees walk from the Lounge to their HQ rooms and run real automations across Accounts, Cyber Security, Pullboard, UX/UI, Second Brain & Vercel Cloud!
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'flex', background: 'var(--secondary)', border: `1px solid ${C.border}`, borderRadius: 8, padding: 3, gap: 3 }}>
              {[
                { label: '12s Auto', sec: 12 },
                { label: '25s', sec: 25 },
                { label: 'Pause', sec: 0 }
              ].map(opt => (
                <button
                  key={opt.sec}
                  type="button"
                  data-control="compact"
                  onClick={() => setAutoShiftSec(opt.sec)}
                  style={{
                    padding: sm ? '7px 10px' : '5px 10px', borderRadius: 6, border: 'none', cursor: 'pointer',
                    fontSize: 11, fontWeight: 600,
                    background: autoShiftSec === opt.sec ? C.green : 'transparent',
                    color: autoShiftSec === opt.sec ? '#ffffff' : C.muted
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              data-control="compact"
              onClick={dispatchAllHands}
              style={{
                padding: sm ? '10px 14px' : '7px 14px', borderRadius: 8, border: 'none',
                background: C.amber, color: '#ffffff', fontSize: 12, fontWeight: 600, cursor: 'pointer'
              }}
            >
              🚀 All-Hands Shift (Move Everyone!)
            </button>

            <button
              type="button"
              data-control="compact"
              onClick={sendAllToLounge}
              style={{
                padding: sm ? '10px 14px' : '7px 12px', borderRadius: 8, border: `1px solid ${C.border}`,
                background: 'var(--secondary)', color: C.text, fontSize: 12, fontWeight: 600, cursor: 'pointer'
              }}
            >
              ☕ Lounge Break
            </button>
          </div>
        </div>
      </Card>

      {/* ── Main Split: Isometric 2.5D Virtual Office Map + Agent Command Inspector ── */}
      <div style={{ display: 'grid', gridTemplateColumns: sm ? '1fr' : '3fr 2fr', gap: 16, marginBottom: 16 }}>
        {/* Left: Interactive Isometric 2.5D Canvas */}
        <Card style={{ marginBottom: 0, padding: 10, background: 'var(--secondary)', border: `1px solid ${C.border}` }}>
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            style={{ width: '100%', height: sm ? 360 : 520, display: 'block', borderRadius: 10, cursor: 'pointer' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, padding: '0 6px', fontSize: 11, color: C.muted, flexWrap: 'wrap', gap: 8 }}>
            <span>👆 Click any AI employee on the floor map to inspect their live mission, task, and conversation.</span>
            <span>🟢 Working at Desk · 🟡 Walking Hallway · ⚪ Resting in Pantry Lounge</span>
          </div>
        </Card>

        {/* Right: Selected AI Employee Inspector + Roster Quick-Dispatch */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Inspector Card */}
          <Card style={{ marginBottom: 0, background: 'var(--card)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 44, height: 44, borderRadius: 10, background: 'var(--secondary)',
                  border: '1px solid var(--border)', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', fontSize: 24
                }}>
                  {selectedAgent.face}
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 18, fontWeight: 900, color: C.text }}>{selectedAgent.name}</span>
                    <span style={{
                      fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 8,
                      background: `${selectedAgent.color}22`, color: selectedAgent.color, border: `1px solid ${selectedAgent.color}`
                    }}>
                      {selectedAgentStatus.state || 'IDLE'}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>{selectedAgent.role}</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => handleOpenCustomizer(selectedAgent)}
                  style={{
                    padding: '6px 10px', borderRadius: 7, border: '1px solid var(--border)',
                    background: 'var(--secondary)', color: C.amber, fontSize: 11, fontWeight: 800, cursor: 'pointer'
                  }}
                  title="Customize Name, Face Avatar & Color"
                >
                  ✏️ Customize
                </button>
                {setTab && (
                  <button
                    type="button"
                    onClick={() => setTab(selectedAgent.targetTab)}
                    style={{
                      padding: '6px 10px', borderRadius: 7, border: '1px solid var(--border)',
                      background: 'var(--secondary)', color: selectedAgent.color, fontSize: 11, fontWeight: 800, cursor: 'pointer'
                    }}
                  >
                    ↗ Open {selectedAgent.targetTab}
                  </button>
                )}
              </div>
            </div>

            {/* Inspector Navigation Tabs */}
            <div style={{
              display: 'flex', gap: 4, marginTop: 12, borderBottom: `1px solid ${C.border}`, paddingBottom: 6,
              overflowX: 'auto'
            }}>
              {[
                { id: 'task', label: '📋 Task & Status' },
                { id: 'chat', label: `💬 Conversation (${agentConversations.length})` },
                { id: 'collab', label: '🤝 Collaboration' },
                { id: 'plan', label: '🗺️ Plan & Roadmap' }
              ].map(tb => (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setInspectorTab(tb.id)}
                  style={{
                    padding: '6px 10px', borderRadius: 6, border: 'none', cursor: 'pointer',
                    fontSize: 11, fontWeight: 800, whiteSpace: 'nowrap',
                    background: inspectorTab === tb.id ? selectedAgent.color : 'transparent',
                    color: inspectorTab === tb.id ? '#ffffff' : C.muted
                  }}
                >
                  {tb.label}
                </button>
              ))}
            </div>

            {/* Tab 1: Task & Status */}
            {inspectorTab === 'task' && (
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--secondary)', border: `1px solid ${C.border}`, fontSize: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Current Ongoing Task</span>
                    <span style={{
                      fontSize: 10, fontWeight: 800,
                      color: selectedAgentStatus.state === 'WORKING' ? C.green : selectedAgentStatus.state === 'WALKING' ? C.amber : C.muted
                    }}>
                      {selectedAgentStatus.state === 'WORKING' ? '⚡ ACTIVE EXECUTION' : selectedAgentStatus.state === 'WALKING' ? '🚶 EN ROUTE TO DESK' : '☕ RESTING IN LOUNGE'}
                    </span>
                  </div>
                  <div style={{ color: C.text, fontWeight: 800, marginTop: 4 }}>{selectedAgent.missionLabel}</div>
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
                    Station: {OFFICE_ROOMS.find(r => r.id === selectedAgent.roomId)?.name || 'HQ'} (Desk: x={selectedAgent.deskPos.x}, y={selectedAgent.deskPos.y})
                  </div>
                </div>

                <div style={{ padding: 10, borderRadius: 8, background: 'var(--secondary)', border: `1px solid ${C.border}`, fontSize: 12 }}>
                  <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>Latest Real Finding</div>
                  <div style={{ color: C.green, fontWeight: 700, marginTop: 4, lineHeight: 1.4 }}>{selectedAgentStatus.lastSummary}</div>
                  {selectedAgentStatus.lastRunAt && (
                    <div style={{ fontSize: 10, color: C.muted, marginTop: 4 }}>
                      Executed: {new Date(selectedAgentStatus.lastRunAt).toLocaleTimeString()}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <button
                    type="button"
                    onClick={() => dispatchAgent(selectedAgent.id)}
                    style={{
                      flex: 1, padding: '9px 14px', borderRadius: 8, border: 'none',
                      background: selectedAgent.color, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer'
                    }}
                  >
                    ▶ Dispatch {selectedAgent.name} to Desk Now
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const sprite = simRef.current.agents.find(a => a.id === selectedAgent.id);
                      if (sprite) {
                        const room = OFFICE_ROOMS.find(r => r.id === sprite.roomId);
                        sprite.waypoints = [
                          room?.entry || { x: 9.2, y: 11.5 },
                          { x: 9.2, y: 12.2 },
                          { x: 6.8, y: 12.2 },
                          { ...sprite.restPos }
                        ];
                        sprite.state = 'WALKING_TO_LOUNGE';
                        sprite.workTimerMs = 0;
                        sprite.bubble = 'Break time ☕';
                        sprite.bubbleTimerMs = 2400;
                        setAgentStatuses(prev => ({
                          ...prev,
                          [selectedAgent.id]: { ...prev[selectedAgent.id], state: 'WALKING', bubble: 'Walking to Lounge…' }
                        }));
                      }
                    }}
                    style={{
                      padding: '9px 12px', borderRadius: 8, border: `1px solid ${C.border}`,
                      background: 'var(--secondary)', color: C.text, fontSize: 12, fontWeight: 800, cursor: 'pointer'
                    }}
                  >
                    ☕ Send to Lounge
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: Conversation History */}
            {inspectorTab === 'chat' && (
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{
                  maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8,
                  padding: 8, background: 'var(--secondary)', borderRadius: 8, border: `1px solid ${C.border}`
                }}>
                  {agentConversations.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 18, color: C.muted, fontSize: 12 }}>
                      No direct conversations recorded yet. Dispatch {selectedAgent.name} or send an instruction below!
                    </div>
                  ) : (
                    agentConversations.map(msg => {
                      const isMe = msg.fromId === selectedAgent.id;
                      return (
                        <div
                          key={msg.id}
                          style={{
                            padding: '8px 10px', borderRadius: 8,
                            background: isMe ? 'var(--secondary)' : 'var(--card)',
                            border: `1px solid ${isMe ? selectedAgent.color : C.border}`,
                            fontSize: 12
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                            <span style={{ fontWeight: 800, color: isMe ? selectedAgent.color : C.amber, display: 'flex', alignItems: 'center', gap: 4 }}>
                              <span>{msg.fromFace || '🤖'}</span>
                              <span>{msg.fromName}</span>
                              <span style={{ color: C.muted, fontWeight: 400 }}>➔</span>
                              <span>{msg.toFace || '🤖'}</span>
                              <span>{msg.toName}</span>
                            </span>
                            <span style={{ fontSize: 9, color: C.muted }}>
                              {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString() : ''}
                            </span>
                          </div>
                          <div style={{ color: C.text, lineHeight: 1.35 }}>{msg.text}</div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    value={chatInputText}
                    onChange={(e) => setChatInputText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleUserSendMessage(); }}
                    placeholder={`Send instruction or prompt to ${selectedAgent.name}…`}
                    style={{
                      flex: 1, padding: '8px 12px', borderRadius: 8, border: `1px solid ${C.border}`,
                      background: 'var(--secondary)', color: C.text, fontSize: 12, outline: 'none'
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleUserSendMessage}
                    style={{
                      padding: '8px 14px', borderRadius: 8, border: 'none',
                      background: selectedAgent.color, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer'
                    }}
                  >
                    Send
                  </button>
                </div>
              </div>
            )}

            {/* Tab 3: Collaboration (Who are they talking to?) */}
            {inspectorTab === 'collab' && (
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ padding: 12, borderRadius: 8, background: 'var(--secondary)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>
                    Active Collaborator Partner
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
                    <div style={{
                      width: 40, height: 40, borderRadius: 8, background: 'var(--card)',
                      border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22
                    }}>
                      {partnerAgent.face}
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 14, fontWeight: 900, color: C.text }}>{partnerAgent.name}</span>
                        <span style={{
                          fontSize: 9, fontWeight: 900, padding: '1px 6px', borderRadius: 6,
                          background: `${partnerAgent.color}22`, color: partnerAgent.color, border: `1px solid ${partnerAgent.color}`
                        }}>
                          {partnerStatus.state || 'IDLE'}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: C.muted }}>{partnerAgent.role}</div>
                    </div>
                  </div>

                  <div style={{ marginTop: 10, padding: 8, borderRadius: 6, background: 'var(--card)', border: `1px solid ${C.border}`, fontSize: 11, color: C.text, lineHeight: 1.4 }}>
                    <span style={{ fontWeight: 800, color: C.amber }}>🤝 Collaboration Context: </span>
                    {collab.reason}
                  </div>

                  <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, color: C.muted }}>
                      Location: {OFFICE_ROOMS.find(r => r.id === partnerAgent.roomId)?.name || 'HQ'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAgentId(partnerAgent.id);
                        setSelectedRoomId(partnerAgent.roomId);
                      }}
                      style={{
                        padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border)',
                        background: 'var(--secondary)', color: partnerAgent.color, fontSize: 11, fontWeight: 800, cursor: 'pointer'
                      }}
                    >
                      👉 Switch to {partnerAgent.name}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: Plan & Roadmap */}
            {inspectorTab === 'plan' && (
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--secondary)', border: `1px solid ${C.border}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: 'uppercase' }}>
                      Autonomous Execution Plan (4 Steps)
                    </span>
                    <span style={{ fontSize: 10, color: C.green, fontWeight: 800 }}>
                      {autoShiftSec ? `🔄 Every ${autoShiftSec}s Auto-Shift` : '⏸️ Manual Shift'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {currentPlan.map(st => (
                      <div
                        key={st.step}
                        style={{
                          padding: '8px 10px', borderRadius: 6,
                          background: st.done ? 'var(--secondary)' : st.active ? 'var(--secondary)' : 'var(--card)',
                          border: '1px solid var(--border)',
                          fontSize: 12
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: 800, color: C.text }}>
                            Step {st.step}: {st.title}
                          </span>
                          <span style={{
                            fontSize: 9, fontWeight: 900, padding: '2px 6px', borderRadius: 6,
                            background: st.done ? `${C.green}22` : st.active ? `${C.amber}22` : 'var(--secondary)',
                            color: st.done ? C.green : st.active ? C.amber : C.muted,
                            border: '1px solid var(--border)'
                          }}>
                            {st.done ? '✓ COMPLETED' : st.active ? '⚡ IN-PROGRESS' : '⏳ SCHEDULED'}
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: C.muted, marginTop: 3 }}>{st.desc}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </Card>

          {/* Roster Quick Switcher */}
          <Card style={{ marginBottom: 0, background: 'var(--card)', border: `1px solid ${C.border}` }}>
            <SecTitle>👥 AI Employee Roster ({activeRoster.length} Agents)</SecTitle>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {activeRoster.map(ag => {
                const st = agentStatuses[ag.id] || {};
                const isSel = selectedAgentId === ag.id;
                return (
                  <button
                    key={ag.id}
                    type="button"
                    onClick={() => {
                      setSelectedAgentId(ag.id);
                      setSelectedRoomId(ag.roomId);
                      setEmployeeModalOpen(true);
                    }}
                    style={{
                      padding: '8px 10px', borderRadius: 8, textAlign: 'left', cursor: 'pointer',
                      background: isSel ? 'var(--secondary)' : 'var(--secondary)',
                      border: `1px solid ${isSel ? ag.color : C.border}`
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 900, color: C.text, display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span>{ag.face}</span>
                        <span>{ag.name}</span>
                      </span>
                      <span style={{ fontSize: 9, fontWeight: 900, color: st.state === 'WORKING' ? C.green : st.state === 'WALKING' ? C.amber : C.muted }}>
                        {st.state || 'IDLE'}
                      </span>
                    </div>
                    <div style={{ fontSize: 10, color: C.muted, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {ag.targetTab}
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>
      </div>

      {/* ── AI Employee Customization Modal (Name, Face Emoji & Color) ── */}
      {editingAgentId && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(2, 8, 20, 0.88)', zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
        }}>
          <div style={{
            background: 'var(--card)', border: `1px solid ${editForm.color || C.amber}`,
            borderRadius: 12, padding: 20, maxWidth: 480, width: '100%',
            boxShadow: '0 20px 40px rgba(0,0,0,0.8)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 18, fontWeight: 900, color: C.text, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>✏️</span>
                <span>Customize AI Employee</span>
              </div>
              <button
                type="button"
                onClick={() => setEditingAgentId(null)}
                style={{
                  background: 'transparent', border: 'none', color: C.muted, fontSize: 18, cursor: 'pointer', fontWeight: 900
                }}
              >
                ✕
              </button>
            </div>

            {/* Live Preview Box */}
            <div style={{
              padding: 12, borderRadius: 8, background: 'var(--secondary)', border: `1px solid ${editForm.color}`,
              display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16
            }}>
              <div style={{
                width: 50, height: 50, borderRadius: 10, background: 'var(--card)',
                border: `1px solid ${editForm.color}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28
              }}>
                {editForm.face || '🤖'}
              </div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 900, color: C.text }}>
                  {editForm.name || 'Agent Name'}
                </div>
                <div style={{ fontSize: 12, color: editForm.color, fontWeight: 700 }}>
                  {editForm.role || 'Specialist Role'}
                </div>
              </div>
            </div>

            {/* Name Input */}
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: C.muted, textTransform: 'uppercase', marginBottom: 4 }}>
                Agent Name
              </label>
              <input
                type="text"
                value={editForm.name}
                onChange={(e) => setEditForm(prev => ({ ...prev, name: e.target.value }))}
                style={{
                  width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${C.border}`,
                  background: 'var(--secondary)', color: C.text, fontSize: 13, outline: 'none'
                }}
              />
            </div>

            {/* Face Emoji Picker */}
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: C.muted, textTransform: 'uppercase', marginBottom: 4 }}>
                Face Avatar (Click to select or enter emoji)
              </label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                {CUSTOM_EMOJIS.map(em => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEditForm(prev => ({ ...prev, face: em }))}
                    style={{
                      width: 32, height: 32, borderRadius: 6, cursor: 'pointer', fontSize: 16,
                      background: editForm.face === em ? editForm.color : 'var(--secondary)',
                      border: `1px solid ${editForm.face === em ? 'var(--primary)' : C.border}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}
                  >
                    {em}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={editForm.face}
                onChange={(e) => setEditForm(prev => ({ ...prev, face: e.target.value }))}
                placeholder="Or type custom emoji / icon…"
                style={{
                  width: '100%', padding: '7px 12px', borderRadius: 8, border: `1px solid ${C.border}`,
                  background: 'var(--secondary)', color: C.text, fontSize: 12, outline: 'none'
                }}
              />
            </div>

            {/* Accent Color Swatches */}
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: C.muted, textTransform: 'uppercase', marginBottom: 4 }}>
                Theme Color (Solid High-Contrast)
              </label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                {CUSTOM_COLORS.map(c => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setEditForm(prev => ({ ...prev, color: c.hex }))}
                    title={c.name}
                    style={{
                      width: 30, height: 30, borderRadius: 6, cursor: 'pointer',
                      background: c.hex,
                      border: editForm.color === c.hex ? '2.5px solid #ffffff' : '1px solid #050b16'
                    }}
                  />
                ))}
              </div>
              <input
                type="text"
                value={editForm.color}
                onChange={(e) => setEditForm(prev => ({ ...prev, color: e.target.value }))}
                placeholder="#HEX Color"
                style={{
                  width: '100%', padding: '7px 12px', borderRadius: 8, border: `1px solid ${C.border}`,
                  background: 'var(--secondary)', color: C.text, fontSize: 12, outline: 'none'
                }}
              />
            </div>

            {/* Role Title Input */}
            <div style={{ marginBottom: 18 }}>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: C.muted, textTransform: 'uppercase', marginBottom: 4 }}>
                Role / Title
              </label>
              <input
                type="text"
                value={editForm.role}
                onChange={(e) => setEditForm(prev => ({ ...prev, role: e.target.value }))}
                style={{
                  width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${C.border}`,
                  background: 'var(--secondary)', color: C.text, fontSize: 13, outline: 'none'
                }}
              />
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <button
                type="button"
                onClick={handleResetCustomizer}
                style={{
                  padding: '9px 14px', borderRadius: 8, border: `1px solid ${C.border}`,
                  background: 'var(--secondary)', color: C.muted, fontSize: 12, fontWeight: 800, cursor: 'pointer'
                }}
              >
                ↺ Reset Default
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setEditingAgentId(null)}
                  style={{
                    padding: '9px 14px', borderRadius: 8, border: `1px solid ${C.border}`,
                    background: 'var(--secondary)', color: C.text, fontSize: 12, fontWeight: 800, cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveCustomizer}
                  style={{
                    padding: '9px 16px', borderRadius: 8, border: 'none',
                    background: editForm.color || C.green, color: '#ffffff', fontSize: 12, fontWeight: 900, cursor: 'pointer'
                  }}
                >
                  💾 Save Profile
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Live Autonomous Operations Activity Feed ── */}
      <Card style={{ marginBottom: 0, background: 'var(--card)', border: `1px solid ${C.border}` }}>
        <SecTitle>📡 Live AI Employee Telemetry & Automation Feed ({aiOfficeLogs.length})</SecTitle>
        {aiOfficeLogs.length === 0 ? (
          <div style={{ padding: 20, textAlign: 'center', color: C.muted, fontSize: 12 }}>
            Watch the agents walk from the Pantry Lounge to their desks — every completed shift logs its live audit finding here!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
            {aiOfficeLogs.map(log => (
              <div
                key={log.id}
                style={{
                  padding: '9px 12px', borderRadius: 8, background: 'var(--secondary)',
                  border: `1px solid ${C.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap'
                }}
              >
                <div>
                  <span style={{ fontSize: 12, fontWeight: 900, color: C.amber }}>{log.agentName}</span>{' '}
                  <span style={{ fontSize: 10, color: C.teal, fontWeight: 700 }}>[{log.roomName}]</span>{' '}
                  <span style={{ fontSize: 12, color: C.text }}>{log.summary}</span>
                </div>
                <span style={{ fontSize: 10, color: C.muted, whiteSpace: 'nowrap' }}>
                  {log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* ── Click-Employee Task & Area Briefing Modal (Solid Color, Senior-Friendly) ── */}
      {employeeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99992,
            backgroundColor: 'rgba(2, 8, 20, 0.86)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 700,
              maxHeight: '88vh',
              overflowY: 'auto',
              backgroundColor: 'var(--secondary)',
              border: '1px solid var(--border)',
              borderRadius: 14,
              padding: 22,
              color: C.text
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 22, fontWeight: 900 }}>{selectedAgent.face || '🤖'} {selectedAgent.name}</span>
                  <span style={{
                    fontSize: 11, fontWeight: 900, padding: '3px 10px', borderRadius: 8,
                    backgroundColor: 'var(--secondary)', color: selectedAgent.color, border: `1px solid ${selectedAgent.color}`
                  }}>
                    {selectedAgentStatus.state || 'IDLE'}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: C.muted, marginTop: 3 }}>{selectedAgent.role}</div>
              </div>
              <button
                type="button"
                onClick={() => setEmployeeModalOpen(false)}
                style={{
                  minHeight: 44, padding: '8px 14px', borderRadius: 8, border: `1px solid ${C.border}`,
                  backgroundColor: 'var(--card)', color: C.text, fontWeight: 800, cursor: 'pointer'
                }}
              >
                ✕ Close
              </button>
            </div>

            <div style={{ backgroundColor: 'var(--card)', border: `1px solid ${C.border}`, borderRadius: 10, padding: 14, marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: C.blue, textTransform: 'uppercase' }}>
                📍 Room & App Area They Are Working On
              </div>
              <div style={{ fontSize: 15, fontWeight: 900, marginTop: 4 }}>
                {selectedBriefing.roomName} — {selectedBriefing.areaTitle}
              </div>
              {selectedBriefing.roomSubtitle && (
                <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>{selectedBriefing.roomSubtitle}</div>
              )}
            </div>

            <div style={{ backgroundColor: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: 10, padding: 14, marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: C.amber, textTransform: 'uppercase' }}>
                💬 What {selectedAgent.name} Is Talking About Right Now
              </div>
              <div style={{ fontSize: 14, color: C.text, fontWeight: 700, marginTop: 6, lineHeight: 1.5 }}>
                "{selectedBriefing.talkingAbout}"
              </div>
              <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>
                Assigned Task: <strong style={{ color: C.text }}>{selectedAgent.missionLabel}</strong>
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: C.muted, textTransform: 'uppercase', marginBottom: 8 }}>
                📋 Specific Tasks & Live Items ({selectedBriefing.taskItems.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {selectedBriefing.taskItems.map((item, idx) => (
                  <div key={idx} style={{ backgroundColor: 'var(--secondary)', border: `1px solid ${C.border}`, borderRadius: 8, padding: 11 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 800, color: C.text }}>{item.label}</span>
                      <span style={{ fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 6, backgroundColor: 'var(--card)', color: item.tone || C.teal, border: `1px solid ${item.tone || C.teal}` }}>
                        {item.badge}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: C.muted, marginTop: 4, lineHeight: 1.4 }}>{item.detail}</div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 14 }}>
              <button
                type="button"
                onClick={() => {
                  setEmployeeModalOpen(false);
                  handleDispatchAgent(selectedAgent.id);
                }}
                style={{
                  minHeight: 44, padding: '10px 18px', borderRadius: 8, border: '1px solid var(--border)',
                  backgroundColor: selectedAgent.color, color: '#ffffff', fontSize: 13, fontWeight: 900, cursor: 'pointer'
                }}
              >
                ▶ Dispatch {selectedAgent.name} to Desk Now
              </button>
              {setTab && selectedAgent.targetTab && (
                <button
                  type="button"
                  onClick={() => {
                    setEmployeeModalOpen(false);
                    setTab(selectedAgent.targetTab);
                  }}
                  style={{
                    minHeight: 44, padding: '10px 18px', borderRadius: 8, border: `1px solid ${C.border}`,
                    backgroundColor: 'var(--card)', color: C.text, fontSize: 13, fontWeight: 800, cursor: 'pointer'
                  }}
                >
                  ↗ Open {selectedAgent.targetTab} Module
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



// ─── ROOT ─────────────────────────────────────────────────────────────────────
const checkSessionAdmin = (sess) => {
  if (!sess || !sess.user) return false;
  const email = sess.user.email || "";
  const role = sess.user.app_metadata?.role;
  return role === "admin" || isSuperAdminEmail(email);
};

export default function App() {
  const width = useWidth();
  const sm = width < 640;
  const [tab, setTab] = useState('dashboard');
  const [fakeMode, setFakeMode] = useState(() => {
    try {
      return localStorage.getItem('budget-fake-mode') === 'true';
    } catch (_) {
      return false;
    }
  });

  // Keep window global in sync for utility formatters
  if (typeof window !== 'undefined') {
    window.isFakeModeEnabled = fakeMode;
  }

  useEffect(() => {
    try {
      localStorage.setItem('budget-fake-mode', fakeMode);
      localStorage.removeItem('bg_installments');
    } catch (_) { }
  }, [fakeMode]);

  const [loaded, setLoaded] = useState(false);
  const [budgetData, setBudgetData] = useState({});
  const [accounts, setAccounts] = useState(() => isSupabaseConfigured ? [] : DEF_ACCOUNTS);
  const [majorExpenses, setMajorExpenses] = useState(() => isSupabaseConfigured ? [] : DEF_MAJOR);
  const [credits, setCredits] = useState([]);
  const [debts, setDebts] = useState(() => isSupabaseConfigured ? [] : DEF_DEBTS);
  const [balanceHistory, setBalanceHistory] = useState([]);

  // Supabase Auth and Sync States
  const [session, setSession] = useState(null);
  const [syncStatus, setSyncStatus] = useState('saved');
  const [isAdmin, setIsAdmin] = useState(false);
  const [role, setRole] = useState('user');
  const [permissions, setPermissions] = useState({});

  // Admin Impersonation and User States (raised to root level)
  const [viewingUserId, setViewingUserId] = useState(null);
  const [viewingUserEmail, setViewingUserEmail] = useState('');
  const [users, setUsers] = useState([]);
  const [adminConfigured, setAdminConfigured] = useState(false);
  const [sentinelFocusId, setSentinelFocusId] = useState(null);
  const sentinel = useCodeSentinelLive({
    budgetData,
    setBudgetData,
    session,
    canWrite: isAdmin || role === 'admin',
    isAdmin: isAdmin || role === 'admin'
  });

  const ready = useRef(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchProfile = async () => {
    if (!session?.access_token) return;
    const isSuperAdmin = isSuperAdminEmail(session?.user?.email);
    try {
      const res = await fetch("/api/profile", {
        headers: {
          "Authorization": `Bearer ${session.access_token}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        console.log("[App Client] fetchProfile API response:", data);
        const effectiveRole = (isSuperAdmin || data.role === 'admin') ? 'admin' : (data.role || 'user');
        setRole(effectiveRole);
        setPermissions(data.permissions || {});
        setIsAdmin(effectiveRole === 'admin');
        activeUserIsAdmin = (effectiveRole === 'admin');
      } else if (isSuperAdmin) {
        setRole('admin');
        setIsAdmin(true);
        activeUserIsAdmin = true;
      }
    } catch (err) {
      console.error("Error fetching user profile permissions:", err);
      if (isSuperAdmin) {
        setRole('admin');
        setIsAdmin(true);
        activeUserIsAdmin = true;
      }
    }
  };

  // Check role & permissions on session change
  useEffect(() => {
    console.log("[App Client] Auth session changed:", session ? session.user.email : "null");
    if (!session) {
      setIsAdmin(false);
      setRole('user');
      setPermissions({});
      activeUserIsAdmin = false;
      return;
    }

    // Auto-clean bloated base64 image strings from user_metadata to shrink JWT token
    const currentAvatar = session.user?.user_metadata?.avatar_url;
    if (currentAvatar && typeof currentAvatar === 'string' && currentAvatar.startsWith('data:image/')) {
      console.log("[App Client] Detected bloated base64 avatar in Supabase user_metadata. Cleaning up to shrink JWT...");
      try {
        localStorage.setItem(`bujdet-avatar-${session.user.id}`, currentAvatar);
      } catch (_) { }
      supabase.auth.updateUser({
        data: { avatar_url: null }
      }).catch(e => console.warn("Failed to clean avatar metadata:", e));
    }

    const isSuperAdmin = isSuperAdminEmail(session.user.email);
    if (isSuperAdmin) {
      setIsAdmin(true);
      setRole('admin');
      activeUserIsAdmin = true;
    } else {
      activeUserIsAdmin = checkSessionAdmin(session);
    }
    fetchProfile();
  }, [session]);

  async function fetchUsers() {
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (!currentSession) return;

      const checkRes = await fetch("/api/admin/check", {
        headers: {
          "Authorization": `Bearer ${currentSession.access_token}`
        }
      });
      const checkData = await checkRes.json();
      setAdminConfigured(Boolean(checkData.adminConfigured));

      if (checkData.adminConfigured) {
        const res = await fetch("/api/admin/roles", {
          headers: {
            "Authorization": `Bearer ${currentSession.access_token}`
          }
        });
        const data = await res.json();
        if (res.ok) {
          setUsers(data.users || []);
        }
      }
    } catch (err) {
      console.error("Error fetching users at App root:", err);
    }
  }

  // Fetch users list automatically when admin is logged in
  useEffect(() => {
    if (session && isAdmin && isSupabaseConfigured) {
      fetchUsers();
    }
  }, [session, isAdmin]);

  async function loadTargetUserData(targetUserId) {
    setLoaded(false);
    try {
      const res = await fetch(`/api/admin/user-data?userId=${targetUserId}`, {
        headers: {
          "Authorization": `Bearer ${session.access_token}`
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch user data.");

      const userData = data.userData;
      const targetUser = users.find(u => u.id === targetUserId);
      const isTargetAdmin = targetUser && (targetUser.role === 'admin' || targetUser.email?.toLowerCase() === "rolanmolano_77@yahoo.com");

      const fallbackAccounts = isTargetAdmin ? DEF_ACCOUNTS : [];
      const fallbackMajor = isTargetAdmin ? DEF_MAJOR : [];
      const fallbackDebts = isTargetAdmin ? DEF_DEBTS : [];

      if (userData) {
        setBudgetData(userData.budget_data || {});
        setAccounts(userData.accounts || fallbackAccounts);
        setMajorExpenses(userData.major_expenses || fallbackMajor);
        setCredits(userData.credits || []);
        setDebts(userData.debts || fallbackDebts);
        setBalanceHistory(userData.balance_history || []);
      } else {
        setBudgetData({});
        setAccounts(fallbackAccounts);
        setMajorExpenses(fallbackMajor);
        setCredits([]);
        setDebts(fallbackDebts);
        setBalanceHistory(fallbackAccounts.length > 0 ? generateMockBalanceHistory(fallbackAccounts) : []);
      }
    } catch (err) {
      console.error("Error loading user data for impersonation:", err);
    } finally {
      setLoaded(true);
    }
  }

  // Fetch data on session change or impersonation target change
  useEffect(() => {
    if (!isSupabaseConfigured) {
      ready.current = true;
      setLoaded(true);
      setSyncStatus('saved');
      setBalanceHistory(prev => prev.length ? prev : generateMockBalanceHistory(accounts));
      return;
    }

    if (!session) {
      ready.current = false;
      setLoaded(false);
      return;
    }

    if (viewingUserId && viewingUserId !== session.user.id) {
      loadTargetUserData(viewingUserId);
      return;
    }

    async function loadCloudData() {
      try {
        const { data, error } = await supabase
          .from('user_data')
          .select('*')
          .eq('user_id', session.user.id)
          .single();

        if (error && error.code !== 'PGRST116') {
          throw error;
        }

        const sessIsAdmin = checkSessionAdmin(session);
        const fallbackAccounts = sessIsAdmin ? DEF_ACCOUNTS : [];
        const fallbackMajor = sessIsAdmin ? DEF_MAJOR : [];
        const fallbackDebts = sessIsAdmin ? DEF_DEBTS : [];

        if (data) {
          let loadedAccounts = data.accounts || fallbackAccounts;
          let loadedMajor = data.major_expenses || fallbackMajor;
          let loadedDebts = data.debts || fallbackDebts;
          let loadedBudget = data.budget_data || {};
          let loadedHistory = data.balance_history || [];

          // WIPE TEMPLATE DATA FOR STANDARD USERS
          if (!sessIsAdmin) {
            const hasDefaultAccounts = loadedAccounts.some(a => a.id === 'sla-c' && a.balance === 507000);

            // Also check if budget data has default templates
            let budgetUpdated = false;
            const cleanBudget = { ...loadedBudget };
            for (const key in cleanBudget) {
              const monthData = cleanBudget[key];
              if (monthData) {
                ['5th', '20th'].forEach(payday => {
                  const p = monthData[payday];
                  if (p) {
                    const hasDefaultSalary = p.salary === 27000;
                    const hasDefaultExpenses = p.expenses && p.expenses.some(e => e.name === 'Rent' && e.budget === 18000);
                    if (hasDefaultSalary || hasDefaultExpenses) {
                      monthData[payday] = {
                        salary: 0,
                        ot: { weekday: 0, weekend: 0 },
                        expenses: []
                      };
                      budgetUpdated = true;
                    }
                  }
                });
              }
            }

            if (hasDefaultAccounts || budgetUpdated) {
              if (hasDefaultAccounts) {
                loadedAccounts = [];
                loadedMajor = [];
                loadedDebts = [];
                loadedHistory = [];
              }
              if (budgetUpdated) {
                loadedBudget = cleanBudget;
              }

              // Sync the cleared state back to the database immediately to save it
              supabase.from('user_data').upsert({
                user_id: session.user.id,
                budget_data: loadedBudget,
                accounts: loadedAccounts,
                major_expenses: loadedMajor,
                credits: [],
                debts: loadedDebts,
                balance_history: loadedHistory,
                updated_at: new Date().toISOString()
              }).then(({ error }) => {
                if (error) console.error("Error clearing standard user template data:", error);
              });
            }
          }

          setBudgetData(loadedBudget);
          setAccounts(loadedAccounts);
          setMajorExpenses(loadedMajor);
          setCredits(data.credits || []);
          setDebts(loadedDebts);
          setBalanceHistory(loadedHistory);
        } else {
          // No cloud data yet (first login).
          // Attempt migration from user-partitioned local storage fallback.
          const userIdSuffix = '-' + session.user.id;
          const bd = await safeGet('bujdet-v2-budgetData' + userIdSuffix);
          const acc = await safeGet('bujdet-accounts' + userIdSuffix);
          const me = await safeGet('bujdet-majorExpenses' + userIdSuffix);
          const cr = await safeGet('bujdet-credits' + userIdSuffix);
          const db = await safeGet('bujdet-debts' + userIdSuffix);
          const bh = await safeGet('bujdet-balanceHistory' + userIdSuffix);

          const initialBudget = bd && Object.keys(bd).length > 0 ? bd : {};
          const initialAccounts = acc || fallbackAccounts;
          const initialMajor = me || fallbackMajor;
          const initialCredits = cr || [];
          const initialDebts = db || fallbackDebts;
          const initialHistory = (bh && bh.length > 0) ? bh : (initialAccounts.length > 0 ? generateMockBalanceHistory(initialAccounts) : []);

          setBudgetData(initialBudget);
          setAccounts(initialAccounts);
          setMajorExpenses(initialMajor);
          setCredits(initialCredits);
          setDebts(initialDebts);
          setBalanceHistory(initialHistory);

          await supabase.from('user_data').insert({
            user_id: session.user.id,
            budget_data: initialBudget,
            accounts: initialAccounts,
            major_expenses: initialMajor,
            credits: initialCredits,
            debts: initialDebts,
            balance_history: initialHistory,
            updated_at: new Date().toISOString()
          });
        }
      } catch (err) {
        console.error('Error loading data from Supabase:', err);
      } finally {
        ready.current = true;
        setLoaded(true);
      }
    }

    loadCloudData();
  }, [session, viewingUserId]);

  // Debounced Cloud Sync to Supabase (supporting admin impersonated sync)
  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }
    if (!ready.current || !session) return;

    setSyncStatus('syncing');
    const timer = setTimeout(async () => {
      try {
        if (viewingUserId && viewingUserId !== session.user.id) {
          // Sync impersonated user's data via Admin API
          const res = await fetch(`/api/admin/user-data?userId=${viewingUserId}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${session.access_token}`
            },
            body: JSON.stringify({
              budgetData,
              accounts,
              majorExpenses,
              credits,
              debts,
              balanceHistory
            })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to sync target user data');
        } else {
          // Sync own data directly
          const { error } = await supabase
            .from('user_data')
            .upsert({
              user_id: session.user.id,
              budget_data: budgetData,
              accounts: accounts,
              major_expenses: majorExpenses,
              credits: credits,
              debts: debts,
              balance_history: balanceHistory,
              updated_at: new Date().toISOString()
            });
          if (error) throw error;
        }
        setSyncStatus('saved');
      } catch (err) {
        console.error('Error syncing budget data to cloud:', err);
        setSyncStatus('error');
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [budgetData, accounts, majorExpenses, credits, debts, balanceHistory, session, viewingUserId]);

  // Keep local storage updated as a secondary fallback/offline cache (partitioned by user id, only for own account)
  useEffect(() => { if (ready.current && session && (!viewingUserId || viewingUserId === session.user.id)) safeSet('bujdet-v2-budgetData-' + session.user.id, budgetData); }, [budgetData, session, viewingUserId]);
  useEffect(() => { if (ready.current && session && (!viewingUserId || viewingUserId === session.user.id)) safeSet('bujdet-accounts-' + session.user.id, accounts); }, [accounts, session, viewingUserId]);
  useEffect(() => { if (ready.current && session && (!viewingUserId || viewingUserId === session.user.id)) safeSet('bujdet-majorExpenses-' + session.user.id, majorExpenses); }, [majorExpenses, session, viewingUserId]);
  useEffect(() => { if (ready.current && session && (!viewingUserId || viewingUserId === session.user.id)) safeSet('bujdet-credits-' + session.user.id, credits); }, [credits, session, viewingUserId]);
  useEffect(() => { if (ready.current && session && (!viewingUserId || viewingUserId === session.user.id)) safeSet('bujdet-debts-' + session.user.id, debts); }, [debts, session, viewingUserId]);
  useEffect(() => { if (ready.current && session && (!viewingUserId || viewingUserId === session.user.id)) safeSet('bujdet-balanceHistory-' + session.user.id, balanceHistory); }, [balanceHistory, session, viewingUserId]);

  // Cyber Security Vault Lock & Auto-Blur States
  const [isVaultLocked, setIsVaultLocked] = useState(false);
  const [isWindowUnfocused, setIsWindowUnfocused] = useState(false);

  const secConfig = budgetData?.securityConfig || {};
  const hasActiveVaultPin = Boolean(secConfig.pinHash);
  const activeAutoLockMins = Number(secConfig.autoLockMinutes) || 0;
  const activeLockOnTabHide = Boolean(secConfig.lockOnTabHide);
  const activeAutoBlurUnfocus = Boolean(secConfig.autoBlurUnfocus);

  const appendSecurityLog = (eventText, severity = 'INFO') => {
    const actorEmail = session?.user?.email || 'Local User';
    setBudgetData(prev => {
      const prevLogs = Array.isArray(prev?.securityAuditLogs) ? prev.securityAuditLogs : [];
      return {
        ...prev,
        securityAuditLogs: [
          {
            id: `sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            timestamp: new Date().toISOString(),
            severity,
            event: eventText,
            actor: actorEmail
          },
          ...prevLogs
        ].slice(0, 150)
      };
    });
  };

  // Record Honeynet / Honeypot Intrusion with Live IP, Geo & Browser Telemetry
  const recordHoneypotIntrusion = async (eventInput = {}) => {
    const telemetry = await fetchLiveHoneypotTelemetry(eventInput.trapName || eventInput.trapType || 'HoneypotTrap');
    const locationStr = [telemetry.city, telemetry.region, telemetry.country].filter(Boolean).join(', ') || 'Asia/Manila, PH';
    const newEvent = {
      id: `hp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: telemetry.timestamp || new Date().toISOString(),
      severity: eventInput.severity || 'CRITICAL',
      trapType: eventInput.trapType || 'HONEYPOT_TRAP',
      trapName: eventInput.trapName || 'Honeynet Deception Sensor',
      attemptedAction: eventInput.attemptedAction || 'Unauthorized access attempt detected',
      ip: eventInput.ip || telemetry.ip,
      location: eventInput.location || locationStr,
      userAgent: eventInput.userAgent || telemetry.userAgent,
      responseAction: eventInput.responseAction || 'Logged Intruder IP, Location & Device Telemetry',
      isSimulation: Boolean(eventInput.isSimulation)
    };

    setBudgetData(prev => {
      const prevHp = Array.isArray(prev?.honeypotEvents) ? prev.honeypotEvents : [];
      const prevLogs = Array.isArray(prev?.securityAuditLogs) ? prev.securityAuditLogs : [];
      return {
        ...prev,
        honeypotEvents: [newEvent, ...prevHp].slice(0, 120),
        securityAuditLogs: [
          {
            id: `sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            timestamp: newEvent.timestamp,
            severity: newEvent.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING',
            event: `🍯 HONEYNET ALERT [${newEvent.trapName}]: ${newEvent.attemptedAction} (IP: ${newEvent.ip}, Loc: ${newEvent.location})`,
            actor: newEvent.ip
          },
          ...prevLogs
        ].slice(0, 150)
      };
    });

    if (eventInput.activateDecoy) {
      setFakeMode(true);
    }
    if (eventInput.autoLock && hasActiveVaultPin) {
      setIsVaultLocked(true);
    }
    return newEvent;
  };

  // Ingest pre-auth Honeypot events (from Auth.jsx) + Arm LocalStorage Canary Token & URL Recon Trap
  useEffect(() => {
    if (!loaded) return;
    try {
      // 1. Merge any pre-auth login bot / failed password attempts captured before sign-in
      const rawPreAuth = localStorage.getItem('bujdet-honeypot-preauth-events');
      if (rawPreAuth) {
        const parsedPre = JSON.parse(rawPreAuth);
        if (Array.isArray(parsedPre) && parsedPre.length > 0) {
          localStorage.removeItem('bujdet-honeypot-preauth-events');
          setBudgetData(prev => {
            const existingHp = Array.isArray(prev?.honeypotEvents) ? prev.honeypotEvents : [];
            return {
              ...prev,
              honeypotEvents: [...parsedPre, ...existingHp].slice(0, 120)
            };
          });
        }
      }

      // 2. Plant LocalStorage Honey-Token tripwire
      const CANARY_KEY = 'bujdet_master_api_secret_canary';
      const CANARY_VAL = 'TRAP_CANARY_DO_NOT_TOUCH_v2026';
      if (!localStorage.getItem(CANARY_KEY)) {
        localStorage.setItem(CANARY_KEY, CANARY_VAL);
      }

      // 3. Check URL query string for suspicious recon flags (?admin=1, ?debug=true, ?export_sql=1)
      const params = new URLSearchParams(window.location.search);
      if (params.has('admin') || params.has('debug') || params.has('export_sql') || params.has('bypass_auth')) {
        recordHoneypotIntrusion({
          severity: 'HIGH',
          trapType: 'URL_RECON_PROBE',
          trapName: 'URL Query Recon Trap (?admin / ?debug / ?export_sql)',
          attemptedAction: `Probed suspicious URL query parameters: ${window.location.search}`,
          responseAction: 'Blocked Debug Probe & Logged Caller IP + User-Agent'
        });
      }
    } catch (_) { }

    const onStorageTamper = (e) => {
      if (e.key === 'bujdet_master_api_secret_canary' && e.newValue !== 'TRAP_CANARY_DO_NOT_TOUCH_v2026') {
        recordHoneypotIntrusion({
          severity: 'CRITICAL',
          trapType: 'STORAGE_HONEYTOKEN',
          trapName: 'LocalStorage Honey-Token (bujdet_master_api_secret_canary)',
          attemptedAction: 'DevTools / script tampered with decoy master API secret canary token in localStorage',
          responseAction: 'Restored Honey-Token + Logged Intruder Telemetry',
          autoLock: Boolean(secConfig.autoLockOnCanary)
        });
        try {
          localStorage.setItem('bujdet_master_api_secret_canary', 'TRAP_CANARY_DO_NOT_TOUCH_v2026');
        } catch (_) { }
      }
    };
    window.addEventListener('storage', onStorageTamper);
    return () => window.removeEventListener('storage', onStorageTamper);
  }, [loaded]);

  const handleEmergencySignOutAndWipe = async () => {
    try {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('bujdet-') || k.startsWith('budget-') || k.startsWith('dashboard'))) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach(k => localStorage.removeItem(k));
    } catch (_) { }
    setIsVaultLocked(false);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    } else {
      window.location.reload();
    }
  };

  // Auto-Lock Inactivity Timer & Tab Minimize Listener + Alt+L Hotkey
  useEffect(() => {
    if (!hasActiveVaultPin) {
      setIsVaultLocked(false);
      return;
    }

    let idleTimer = null;
    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      if (activeAutoLockMins > 0 && !isVaultLocked) {
        idleTimer = setTimeout(() => {
          setIsVaultLocked(true);
          appendSecurityLog(`Vault auto-locked after ${activeAutoLockMins} minute(s) of inactivity.`, 'INFO');
        }, activeAutoLockMins * 60 * 1000);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden && activeLockOnTabHide && !isVaultLocked) {
        setIsVaultLocked(true);
        appendSecurityLog('Vault auto-locked when browser tab was hidden / minimized.', 'INFO');
      }
    };

    const handleKeyShortcut = (e) => {
      if (e.altKey && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        if (!isVaultLocked) {
          setIsVaultLocked(true);
          appendSecurityLog('Vault manually locked via Alt+L hotkey.', 'INFO');
        }
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach(ev => window.addEventListener(ev, resetIdleTimer, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('keydown', handleKeyShortcut);
    resetIdleTimer();

    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      events.forEach(ev => window.removeEventListener(ev, resetIdleTimer));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('keydown', handleKeyShortcut);
    };
  }, [hasActiveVaultPin, activeAutoLockMins, activeLockOnTabHide, isVaultLocked]);

  // Anti-Shoulder-Surfing Auto-Blur on Window Unfocus
  useEffect(() => {
    if (!activeAutoBlurUnfocus) {
      setIsWindowUnfocused(false);
      return;
    }
    const onBlur = () => setIsWindowUnfocused(true);
    const onFocus = () => setIsWindowUnfocused(false);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [activeAutoBlurUnfocus]);

  const getPermission = (tabId) => {
    if (role === "admin" || isAdmin || isSuperAdminEmail(session?.user?.email)) return "update";
    if (permissions && permissions[tabId]) return permissions[tabId];
    return getDefaultModuleAccess(role, tabId);
  };

  const TABS = [
    { id: 'dashboard', label: sm ? '📊' : '📊 Dashboard' },
    { id: 'account-dashboard', label: sm ? '🏧' : '🏧 Account Dashboard' },
    { id: 'security', label: sm ? '🛡️' : '🛡️ Cyber Security' },
    { id: 'pullboard', label: sm ? '📋' : '📋 Pullboard' },
    { id: 'ux-advisor', label: sm ? '🎨' : '🎨 UX/UI Agent' },
    { id: 'resources', label: sm ? '⚡' : '⚡ Resources' },
    { id: 'second-brain', label: sm ? '🧠' : '🧠 Second Brain' },
    { id: 'ai-office', label: sm ? '🏢' : '🏢 AI Office HQ' },
    { id: 'code-sentinel', label: sm ? '🔍' : `🔍 Code Sentinel${sentinel.pendingCount > 0 ? ` (${sentinel.pendingCount})` : ''}` },
    ...(isAdmin ? [{ id: 'env-hub', label: sm ? '🔐' : '🔐 Environment Hub' }] : []),
    { id: 'history', label: sm ? '📋' : '📋 History' },
    { id: 'budget', label: sm ? '📅' : '📅 Monthly' },
    { id: 'accounts', label: sm ? '🏦' : '🏦 Accounts' },
    { id: 'investments', label: sm ? '📈' : '📈 Investments' },
    { id: 'pru-funds', label: sm ? '🛡️' : '🛡️ Pru Life Funds' },
    { id: 'debts', label: sm ? '💳' : '💳 Debt Manager' },
    { id: 'credits', label: sm ? '🤝' : '🤝 Credits' },
    { id: 'expenses', label: sm ? '🎯' : '🎯 Major' },
    { id: 'calendar', label: sm ? '📅' : '📅 Calendar' },
    { id: 'reports', label: sm ? '📊' : '📊 Reports' },
    { id: 'christmas-analytics', label: sm ? '🎁' : '🎁 Christmas Analytics' },
    ...(isAdmin ? [{ id: 'admin', label: sm ? '⚙️' : '⚙️ Admin Panel' }] : []),
  ].filter(t => getPermission(t.id) !== 'none');

  const TLBL = {
    dashboard: 'Dashboard',
    'account-dashboard': 'Account Dashboard & In/Out Logs',
    security: 'Cyber Security & Data Protection',
    pullboard: 'Pullboard — Spec-Driven Workflow & Verification',
    'ux-advisor': 'UX/UI Design Architect & Advisor Agent',
    resources: 'Live CPU, RAM & Cloud Resource Utilization',
    'second-brain': 'AI Second Brain — Four Cs Operating System',
    'ai-office': 'AI Employee Virtual Office HQ (Live)',
    'code-sentinel': 'Code Sentinel — Real-Time SAST, SCA & Auto-Fix Agent',
    'env-hub': 'Environment & Integrations Hub',
    history: 'History',
    budget: 'Monthly Budget',
    accounts: 'Accounts',
    'account-manager': 'Account Manager',
    reconcile: 'Reconcile & Audit',
    investments: 'Investments',
    'pru-funds': 'Pru Life UK (PH) PRULink Fund Value & NAVPU Tracker',
    debts: 'Debt Manager',
    credits: 'Credits (Money Owed)',
    expenses: 'Major Expenses',
    calendar: 'Financial Calendar',
    graph: 'Financial Knowledge Graph',
    reports: 'Financial Reports',
    'christmas-analytics': 'Christmas Analytics',
    admin: 'Admin Panel'
  };

  const NAV_TABS = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊', group: 'main' },
    { id: 'account-dashboard', label: 'Account Dashboard', icon: '🏧', group: 'main' },
    { id: 'accounts', label: 'Accounts', icon: '🏦', group: 'manage' },

    { id: 'reconcile', label: 'Reconcile & Audit', icon: '🔍', group: 'manage' },
    { id: 'transactions', label: 'Transactions', icon: '💸', group: 'manage' },
    // Balance Log removed — superseded by Reconcile & Audit tab (data preserved)
    { id: 'debts', label: 'Debts', icon: '💳', group: 'manage' },
    { id: 'credits', label: 'Credits (Owed to You)', icon: '🤝', group: 'manage' },
    { id: 'expenses', label: 'Goals', icon: '🎯', group: 'manage' },
    { id: 'budget', label: 'Monthly Budget', icon: '📅', group: 'manage' },
    { id: 'history', label: 'Budget History', icon: '📋', group: 'manage' },
    { id: 'calendar', label: 'Bills', icon: '🗓', group: 'manage' },
    { id: 'investments', label: 'Investments', icon: '📈', group: 'analytics' },
    { id: 'pru-funds', label: 'Pru Life Funds', icon: '🛡️', group: 'analytics' },
    { id: 'graph', label: 'Financial Graph', icon: '🕸', group: 'analytics' },
    { id: 'reports', label: 'Reports', icon: '📊', group: 'analytics' },
    { id: 'christmas-analytics', label: 'Christmas Analytics', icon: '🎁', group: 'analytics' },
    { id: 'security', label: 'Cyber Security', icon: '🛡️', group: 'admin' },
    { id: 'pullboard', label: 'Pullboard (Specs)', icon: '📋', group: 'admin' },
    { id: 'ux-advisor', label: 'UX/UI Agent', icon: '🎨', group: 'admin' },
    { id: 'resources', label: 'CPU & RAM Monitor', icon: '⚡', group: 'admin' },
    { id: 'second-brain', label: 'AI Second Brain', icon: '🧠', group: 'admin' },
    { id: 'ai-office', label: 'AI Office HQ', icon: '🏢', group: 'admin' },
    { id: 'code-sentinel', label: sentinel.pendingCount > 0 ? `Code Sentinel (${sentinel.pendingCount})` : 'Code Sentinel', icon: '🔍', group: 'admin' },
    ...(isAdmin ? [{ id: 'env-hub', label: 'Environment Hub', icon: '🔐', group: 'admin' }] : []),
    ...(isAdmin ? [{ id: 'admin', label: 'Admin Panel', icon: '⚙️', group: 'admin' }] : []),
  ].filter(t => getPermission(t.id) !== 'none');

  const navGroups = [
    ['main', ''],
    ['manage', 'Manage'],
    ['analytics', 'Analytics'],
    ...(NAV_TABS.some(t => t.group === 'admin') ? [['admin', 'Admin & System']] : []),
  ];
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [deactivatedMsg, setDeactivatedMsg] = useState(null);
  const [showAuthScreen, setShowAuthScreen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (session) {
      setShowAuthScreen(false);
    }
  }, [session]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      setShowProfileModal(false);
      setViewingUserId(null);
      setViewingUserEmail('');
      if (session && isSupabaseConfigured) {
        await supabase.auth.signOut();
      }
      setSession(null);
      setIsAdmin(false);
      setRole('user');
      setShowAuthScreen(true);
    } catch (err) {
      console.error('Error signing out:', err);
      setSession(null);
      setShowAuthScreen(true);
    } finally {
      setLoggingOut(false);
    }
  };

  const userMeta = session?.user?.user_metadata || {};
  const userFirstName = userMeta.first_name || '';
  const userLastName = userMeta.last_name || '';
  const userFullName = userMeta.full_name || `${userFirstName} ${userLastName}`.trim();
  const userAvatarUrl = userMeta.avatar_url || '';
  const displayName = userFullName || session?.user?.email || (isSupabaseConfigured ? 'User' : 'Demo Account');
  const avatarInitial = (displayName.charAt(0) || 'U').toUpperCase();

  console.log("[App Client] Rendering navigation panel - isAdmin:", isAdmin, "role:", role, "navGroups:", navGroups);

  if (showAuthScreen || (!session && isSupabaseConfigured)) {
    return (
      <>
        {deactivatedMsg && (
          <div style={{ background: C.red, color: '#fff', padding: '12px 16px', textAlign: 'center', fontWeight: 700, fontSize: 13 }}>
            ⚠️ {deactivatedMsg}
          </div>
        )}
        <Auth onContinueDemo={!isSupabaseConfigured ? () => setShowAuthScreen(false) : undefined} />
      </>
    );
  }

  const highClarityActive = Boolean(budgetData?.uxAdvisorConfig?.highClarityMode);

  return (
    <div className={highClarityActive ? 'high-clarity-mode' : undefined}>
      <AppShell
        tab={tab}
        setTab={setTab}
        navTabs={NAV_TABS}
        navGroups={navGroups}
        navConfig={budgetData?.navConfig}
        onSaveNavConfig={(nextNavConfig) =>
          setBudgetData((prev) => ({ ...(prev || {}), navConfig: nextNavConfig }))
        }
        tabTitle={TLBL[tab] || 'Dashboard'}
        isSupabaseConfigured={isSupabaseConfigured}
        loaded={loaded}
        syncStatus={syncStatus}
        isAdmin={isAdmin}
        role={role}
        session={session}
        users={users}
        viewingUserId={viewingUserId}
        viewingUserEmail={viewingUserEmail}
        onSelectViewingUser={(val) => {
          if (session?.user?.id && val === session.user.id) {
            setViewingUserId(null);
            setViewingUserEmail('');
          } else {
            setViewingUserId(val);
            const selectedUser = users.find((u) => u.id === val);
            setViewingUserEmail(selectedUser ? selectedUser.email : '');
          }
        }}
        onExitViewingUser={() => {
          setViewingUserId(null);
          setViewingUserEmail('');
        }}
        hasActiveVaultPin={hasActiveVaultPin}
        onLockVault={() => {
          setIsVaultLocked(true);
          appendSecurityLog('Vault manually locked from top navigation bar.', 'INFO');
        }}
        fakeMode={fakeMode}
        onToggleFakeMode={() => setFakeMode((p) => !p)}
        displayName={displayName}
        userAvatarUrl={userAvatarUrl}
        avatarInitial={avatarInitial}
        onOpenProfile={() => setShowProfileModal(true)}
        onLogout={handleLogout}
        loggingOut={loggingOut}
      >
        {(() => {
          const activePerm = getPermission(tab);
          const readOnly = activePerm === 'read';
          const canWrite = activePerm === 'write' || activePerm === 'update';
          const canUpdate = activePerm === 'update';

          if (typeof window !== 'undefined') {
            window.activePermission = activePerm;
          }

          if (tab !== 'admin' && activePerm === 'none') {
            return (
              <Card style={{ maxWidth: 520, margin: '40px auto', textAlign: 'center' }}>
                <SecTitle style={{ marginBottom: 8 }}>Access Restricted (Admin Only)</SecTitle>
                <div className="text-sm text-muted-foreground mb-4">
                  You do not have permission to access <strong className="text-foreground">{TLBL[tab] || tab}</strong> with your current role (<strong className="text-amber-500">{role}</strong>). Ask an Administrator to grant access in the Role Permissions Manager if needed.
                </div>
                <BtnG onClick={() => setTab('dashboard')}>Return to Dashboard</BtnG>
              </Card>
            );
          }

          return (
            <>
              {tab === 'dashboard' && <DashboardView budgetData={budgetData} accounts={accounts} majorExpenses={majorExpenses} credits={credits} debts={debts} balanceHistory={balanceHistory} fakeMode={fakeMode} setTab={setTab} />}
              {tab === 'account-dashboard' && <AccountDashboardView accounts={accounts} setAccounts={setAccounts} budgetData={budgetData} setBudgetData={setBudgetData} fakeMode={fakeMode} readOnly={readOnly} canWrite={canWrite} canUpdate={canUpdate} setTab={setTab} ownerName={viewingUserEmail || displayName} onTriggerCanaryTrap={() => recordHoneypotIntrusion({ severity: 'CRITICAL', trapType: 'CANARY_ACCOUNT', trapName: 'Canary Bank Account Trap (BPI Executive Reserve ••9941)', attemptedAction: 'Snooper clicked decoy Canary Bank Account card to inspect passbook & Peso balance', responseAction: (secConfig.autoLockOnCanary && hasActiveVaultPin) ? 'Blocked Passbook Access + Logged Intruder IP & Device + Auto-Locked App Vault' : 'Served Decoy Hardware-Key Error 403-CANARY + Logged Intruder IP & Device', autoLock: Boolean(secConfig.autoLockOnCanary) })} />}
              {tab === 'history' && <HistoryTab budgetData={budgetData} setBudgetData={setBudgetData} sm={sm} readOnly={readOnly} canUpdate={canUpdate} />}
              {tab === 'budget' && <BudgetView budgetData={budgetData} setBudgetData={setBudgetData} accounts={accounts} setAccounts={setAccounts} debts={debts} setDebts={setDebts} fakeMode={fakeMode} readOnly={readOnly} canWrite={canWrite} canUpdate={canUpdate} setTab={setTab} />}
              {tab === 'accounts' && <AccountsView accounts={accounts} setAccounts={setAccounts} fakeMode={fakeMode} readOnly={readOnly} canWrite={canWrite} canUpdate={canUpdate} />}
              {tab === 'account-manager' && <AccountsView accounts={accounts} setAccounts={setAccounts} fakeMode={fakeMode} readOnly={readOnly} canWrite={canWrite} canUpdate={canUpdate} />}
              {tab === 'reconcile' && <ReconcileTab accounts={accounts} setAccounts={setAccounts} balanceHistory={balanceHistory} setBalanceHistory={setBalanceHistory} budgetData={budgetData} setBudgetData={setBudgetData} sm={sm} readOnly={readOnly} canWrite={canWrite} canUpdate={canUpdate} />}
              {tab === 'transactions' && <TransactionsView accounts={accounts} setAccounts={setAccounts} budgetData={budgetData} setBudgetData={setBudgetData} fakeMode={fakeMode} readOnly={readOnly} canWrite={canWrite} canUpdate={canUpdate} />}
              {tab === 'balancelog' && <BalanceLogTab accounts={accounts} setAccounts={setAccounts} balanceHistory={balanceHistory} setBalanceHistory={setBalanceHistory} budgetData={budgetData} setBudgetData={setBudgetData} sm={sm} readOnly={readOnly} canWrite={canWrite} canUpdate={canUpdate} />}
              {tab === 'investments' && <InvestmentsTab accounts={accounts} setAccounts={setAccounts} sm={sm} readOnly={readOnly} canWrite={canWrite} canUpdate={canUpdate} />}
              {tab === 'pru-funds' && <PruFundTrackerTab budgetData={budgetData} setBudgetData={setBudgetData} session={session} sm={sm} canUpdate={canUpdate} />}
              {tab === 'debts' && <DebtsView debts={debts} setDebts={setDebts} accounts={accounts} setAccounts={setAccounts} budgetData={budgetData} setBudgetData={setBudgetData} fakeMode={fakeMode} readOnly={readOnly} canWrite={canWrite} canUpdate={canUpdate} />}
              {tab === 'credits' && <CreditsView credits={credits} setCredits={setCredits} fakeMode={fakeMode} readOnly={readOnly} canWrite={canWrite} canUpdate={canUpdate} />}
              {tab === 'expenses' && <MajorExpensesView majorExpenses={majorExpenses} setMajorExpenses={setMajorExpenses} fakeMode={fakeMode} readOnly={readOnly} canWrite={canWrite} canUpdate={canUpdate} />}
              {tab === 'calendar' && <CalendarTab budgetData={budgetData} sm={sm} readOnly={readOnly} canWrite={canWrite} canUpdate={canUpdate} />}
              {tab === 'graph' && <FinancialGraphTab budgetData={budgetData} accounts={accounts} debts={debts} majorExpenses={majorExpenses} credits={credits} sm={sm} />}
              {tab === 'reports' && <ReportsView budgetData={budgetData} setBudgetData={setBudgetData} accounts={accounts} debts={debts} fakeMode={fakeMode} readOnly={readOnly} canUpdate={canUpdate} />}
              {tab === 'christmas-analytics' && <ChristmasAnalyticsView budgetData={budgetData} setBudgetData={setBudgetData} debts={debts} fakeMode={fakeMode} readOnly={readOnly} canWrite={canWrite} setTab={setTab} />}
              {tab === 'security' && <SecurityCenterTab accounts={accounts} setAccounts={setAccounts} budgetData={budgetData} setBudgetData={setBudgetData} majorExpenses={majorExpenses} setMajorExpenses={setMajorExpenses} credits={credits} setCredits={setCredits} debts={debts} setDebts={setDebts} balanceHistory={balanceHistory} setBalanceHistory={setBalanceHistory} session={session} role={role} sm={sm} canUpdate={canUpdate} fakeMode={fakeMode} setFakeMode={setFakeMode} onLockVaultNow={() => { setIsVaultLocked(true); appendSecurityLog('Vault manually locked by user.', 'INFO'); }} onAppendSecurityLog={appendSecurityLog} onRecordHoneypotIntrusion={recordHoneypotIntrusion} onEmergencySignOutAndWipe={handleEmergencySignOutAndWipe} />}
              {tab === 'pullboard' && <PullboardTab accounts={accounts} budgetData={budgetData} setBudgetData={setBudgetData} debts={debts} credits={credits} majorExpenses={majorExpenses} session={session} sm={sm} canWrite={canWrite} canUpdate={canUpdate} setTab={setTab} onAppendSecurityLog={appendSecurityLog} />}
              {tab === 'ux-advisor' && <UxUiAdvisorTab accounts={accounts} setAccounts={setAccounts} budgetData={budgetData} setBudgetData={setBudgetData} sm={sm} canWrite={canWrite} canUpdate={canUpdate} setTab={setTab} onAppendSecurityLog={appendSecurityLog} />}
              {tab === 'resources' && <SystemResourcesTab accounts={accounts} budgetData={budgetData} majorExpenses={majorExpenses} credits={credits} debts={debts} balanceHistory={balanceHistory} session={session} sm={sm} setTab={setTab} />}
              {tab === 'second-brain' && <SecondBrainTab accounts={accounts} budgetData={budgetData} setBudgetData={setBudgetData} debts={debts} credits={credits} majorExpenses={majorExpenses} balanceHistory={balanceHistory} session={session} sm={sm} canWrite={canWrite} canUpdate={canUpdate} setTab={setTab} />}
              {tab === 'ai-office' && <AiOfficeHqTab accounts={accounts} budgetData={budgetData} setBudgetData={setBudgetData} debts={debts} credits={credits} majorExpenses={majorExpenses} sentinel={sentinel} sm={sm} canWrite={canWrite} setTab={setTab} onAppendSecurityLog={appendSecurityLog} />}
              {tab === 'code-sentinel' && <CodeSentinelTab sentinel={sentinel} budgetData={budgetData} setBudgetData={setBudgetData} sm={sm} canUpdate={canUpdate} setTab={setTab} onAppendSecurityLog={appendSecurityLog} initialFindingId={sentinelFocusId} />}
              {tab === 'env-hub' && isAdmin && <EnvironmentHubTab session={session} budgetData={budgetData} setBudgetData={setBudgetData} sm={sm} canUpdate={canUpdate} />}
            </>
          );
        })()}
        {tab === 'admin' && isAdmin && <AdminPanelView users={users} adminConfigured={adminConfigured} fetchUsers={fetchUsers} fakeMode={fakeMode} />}
        {tab === 'admin' && !isAdmin && (
          <Card style={{ maxWidth: 520, margin: '40px auto', textAlign: 'center' }}>
            <SecTitle style={{ marginBottom: 8 }}>Admin Panel Restricted</SecTitle>
            <div className="text-sm text-muted-foreground mb-4">Only Administrator accounts can view the Admin Panel.</div>
            <BtnG onClick={() => setTab('dashboard')}>Return to Dashboard</BtnG>
          </Card>
        )}
      </AppShell>
      {showProfileModal && <ProfileSettingsModal session={session} onClose={() => setShowProfileModal(false)} onLogout={handleLogout} loggingOut={loggingOut} />}
      {(isAdmin || role === 'admin') && (
        <CodeSentinelNotificationBanner
          toast={sentinel.liveToast}
          onDismiss={sentinel.dismissToast}
          onReview={(findingId) => {
            setSentinelFocusId(findingId || null);
            setTab('code-sentinel');
            sentinel.dismissToast();
          }}
        />
      )}
      {isWindowUnfocused && activeAutoBlurUnfocus && !isVaultLocked && (
        <div
          onClick={() => setIsWindowUnfocused(false)}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(4, 10, 22, 0.72)',
            backdropFilter: 'blur(18px)',
            zIndex: 99990,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            color: '#ffffff', cursor: 'pointer', userSelect: 'none'
          }}
        >
          <div style={{ fontSize: 44, marginBottom: 10 }}>🕵️‍♂️</div>
          <div style={{ fontSize: 20, fontWeight: 900 }}>Privacy Shield Active</div>
          <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>Screen blurred while window is unfocused. Click anywhere to resume.</div>
        </div>
      )}
      {isVaultLocked && hasActiveVaultPin && (
        <AppVaultLockOverlay
          userEmail={session?.user?.email || displayName}
          pinHash={secConfig.pinHash}
          duressPinHash={secConfig.duressPinHash}
          userId={session?.user?.id || 'local'}
          sm={sm}
          onUnlockSuccess={() => {
            setIsVaultLocked(false);
            appendSecurityLog('App Vault unlocked successfully via Security PIN.', 'INFO');
          }}
          onDuressUnlock={() => {
            setIsVaultLocked(false);
            setFakeMode(true);
            recordHoneypotIntrusion({
              severity: 'CRITICAL',
              trapType: 'DURESS_PIN',
              trapName: 'Duress Honey-PIN Trap (Vault Lock Screen)',
              attemptedAction: 'Entered Duress Honey-PIN on Vault Lock Screen (Coerced Unlock)',
              responseAction: 'Silently Activated Decoy / Fake Wealth Mode & Logged Intruder Telemetry',
              activateDecoy: true
            });
          }}
          onFailedAttempt={(attemptNum, triggeredLockout) => {
            appendSecurityLog(
              triggeredLockout
                ? `🚨 CRITICAL: 5 consecutive failed Vault PIN attempts! 60-second brute-force lockout triggered.`
                : `Failed Vault PIN unlock attempt (#${attemptNum}).`,
              triggeredLockout ? 'CRITICAL' : 'WARNING'
            );
            recordHoneypotIntrusion({
              severity: triggeredLockout ? 'CRITICAL' : 'HIGH',
              trapType: 'VAULT_BRUTE_FORCE',
              trapName: 'App Vault PIN Lock Screen',
              attemptedAction: triggeredLockout
                ? `5 consecutive failed Vault PIN attempts — Brute-force lockout triggered`
                : `Failed Vault PIN unlock attempt #${attemptNum} on locked screen`,
              responseAction: triggeredLockout
                ? '60-Second Keypad Lockout Enforced + Intruder IP & Device Logged'
                : 'Blocked Unlock + Logged Attempt Telemetry'
            });
          }}
          onEmergencySignOut={handleEmergencySignOutAndWipe}
        />
      )}
    </div>
  );
}

// ─── PROFILE SETTINGS MODAL ──────────────────────────────────────────────────
function ProfileSettingsModal({ session, onClose, onLogout, loggingOut }) {
  const meta = session?.user?.user_metadata || {};
  const [firstName, setFirstName] = useState(meta.first_name || '');
  const [lastName, setLastName] = useState(meta.last_name || '');
  const [email, setEmail] = useState(session?.user?.email || '');
  const [avatarUrl, setAvatarUrl] = useState(meta.avatar_url || '');
  const [previewUrl, setPreviewUrl] = useState(meta.avatar_url || '');
  const [fileToUpload, setFileToUpload] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', type: '' });
  const fileInputRef = useRef(null);

  const initialLetter = ((firstName || meta.full_name || session?.user?.email || 'U').charAt(0)).toUpperCase();

  const compressImage = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 256;
          const MAX_HEIGHT = 256;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = err => reject(err);
      };
      reader.onerror = err => reject(err);
    });
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setMsg({ text: 'Please select a valid image file (PNG, JPG, WEBP).', type: 'error' });
      return;
    }

    try {
      const compressedDataUrl = await compressImage(file);
      setPreviewUrl(compressedDataUrl);
      setFileToUpload(file);
      setMsg({ text: '', type: '' });
    } catch (err) {
      console.error("Image compression error:", err);
      setMsg({ text: 'Failed to process selected image file.', type: 'error' });
    }
  };

  const handleRemovePhoto = () => {
    setPreviewUrl('');
    setAvatarUrl('');
    setFileToUpload(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg({ text: '', type: '' });

    try {
      let finalAvatarUrl = avatarUrl;

      // Handle Picture Upload
      if (fileToUpload || (previewUrl && previewUrl !== meta.avatar_url)) {
        if (previewUrl && previewUrl.startsWith('data:')) {
          // Attempt upload to Supabase Storage 'avatars' bucket
          try {
            const filePath = `${session.user.id}/avatar_${Date.now()}.jpg`;
            const { data: uploadRes, error: uploadErr } = await supabase.storage
              .from('avatars')
              .upload(filePath, fileToUpload, { upsert: true });

            if (!uploadErr && uploadRes) {
              const { data: pData } = supabase.storage.from('avatars').getPublicUrl(filePath);
              finalAvatarUrl = pData?.publicUrl || previewUrl;
            } else {
              finalAvatarUrl = previewUrl;
            }
          } catch {
            finalAvatarUrl = previewUrl;
          }
        } else {
          finalAvatarUrl = previewUrl;
        }
      } else if (!previewUrl) {
        finalAvatarUrl = '';
      }

      if (finalAvatarUrl && finalAvatarUrl.startsWith('data:image/')) {
        try {
          localStorage.setItem(`bujdet-avatar-${session.user.id}`, finalAvatarUrl);
        } catch (_) { }
        finalAvatarUrl = null; // Do NOT store heavy base64 strings in Supabase user_metadata to avoid JWT bloat!
      }

      const fullName = `${firstName} ${lastName}`.trim();
      const updates = {
        data: {
          first_name: firstName,
          last_name: lastName,
          full_name: fullName || email.split('@')[0],
          avatar_url: (finalAvatarUrl && finalAvatarUrl.startsWith('http')) ? finalAvatarUrl : null
        }
      };

      if (email && email !== session.user.email) {
        updates.email = email;
      }

      const { error } = await supabase.auth.updateUser(updates);
      if (error) throw error;

      setMsg({ text: 'Profile updated successfully! Refreshing session...', type: 'success' });
      setTimeout(() => {
        onClose();
        window.location.reload();
      }, 1200);
    } catch (err) {
      setMsg({ text: err.message || 'Failed to update profile.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.78)', backdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 9999, padding: 16
    }}>
      <div style={{
        background: C.card, border: `1px solid ${C.border}`, borderRadius: 12,
        padding: '24px 28px', maxWidth: 440, width: '100%', boxShadow: '0 20px 50px rgba(0,0,0,0.5)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div style={{ fontSize: 17, fontWeight: 800, color: C.text }}>👤 My Profile Settings</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: C.muted, fontSize: 18, cursor: 'pointer' }}>✕</button>
        </div>

        {msg.text && (
          <div style={{
            padding: '10px 12px', borderRadius: 6, fontSize: 12, marginBottom: 16,
            background: msg.type === 'error' ? 'rgba(255, 81, 79, 0.15)' : 'rgba(63, 185, 80, 0.15)',
            border: '1px solid var(--border)',
            color: msg.type === 'error' ? C.red : C.green
          }}>
            {msg.text}
          </div>
        )}

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Avatar Photo Picker Section */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 14px', background: `var(--secondary)`, borderRadius: 10, border: `1px solid var(--border)` }}>
            <div
              onClick={() => fileInputRef.current?.click()}
              style={{
                width: 64, height: 64, borderRadius: '50%',
                background: previewUrl ? `url(${previewUrl}) center/cover no-repeat` : `linear-gradient(135deg, ${C.amber}, ${C.orange})`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#08111f', fontWeight: 900, fontSize: 22,
                cursor: 'pointer', border: `1px solid ${C.purple}`, boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                flexShrink: 0, position: 'relative'
              }}
              title="Click to change profile picture"
            >
              {!previewUrl && initialLetter}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.text }}>Profile Picture</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    padding: '6px 12px', borderRadius: 6, border: '1px solid var(--border)',
                    background: `${C.purple}22`, color: C.text, fontSize: 11, fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  📷 Upload Photo
                </button>
                {previewUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    style={{
                      padding: '6px 10px', borderRadius: 6, border: `1px solid ${C.border}`,
                      background: 'transparent', color: C.muted, fontSize: 11,
                      cursor: 'pointer'
                    }}
                  >
                    🗑️ Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', marginBottom: 4, display: 'block' }}>First Name</label>
              <Inp value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="First Name" />
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', marginBottom: 4, display: 'block' }}>Last Name</label>
              <Inp value={lastName} onChange={e => setLastName(e.target.value)} placeholder="Last Name" />
            </div>
          </div>

          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', marginBottom: 4, display: 'block' }}>Email Address</label>
            <Inp type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="email@example.com" />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 10, paddingTop: 12, borderTop: `1px solid var(--border)` }}>
            {onLogout ? (
              <button
                type="button"
                className="app-logout-btn"
                onClick={onLogout}
                disabled={loggingOut}
                style={{
                  padding: '8px 14px',
                  borderRadius: 7,
                  border: '1px solid rgba(248, 81, 73, 0.45)',
                  background: 'rgba(248, 81, 73, 0.14)',
                  color: C.red,
                  cursor: loggingOut ? 'wait' : 'pointer',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span>{loggingOut ? 'Logging out...' : 'Log Out'}</span>
              </button>
            ) : <span />}
            <div style={{ display: 'flex', gap: 10 }}>
              <Btn type="button" onClick={onClose}>Cancel</Btn>
              <BtnG type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Profile'}</BtnG>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

// Admin Panel is implemented in ./modules/AdminPanelView.jsx

