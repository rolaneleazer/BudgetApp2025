import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowDownUp,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  GripVertical,
  Palette,
  Pencil,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { KpiCard, BarChartCard, CategoryBar } from '@/components/tremor/AnalyticsKit';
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
  Switch,
  EmptyState,
} from '@/components/ui/primitives';
import { DataPagination, PageSizeSelect } from '@/components/ui/data-pagination';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import useInteractiveTable from '@/hooks/useInteractiveTable';
import {
  SortableFilterableHead,
  TableActiveControlsBar,
  TableDragCell,
  TableDragHead,
  getDragRowClassName,
} from '@/components/ui/DataTableControls';
import { saveTableOrderToBudgetData } from '@/lib/tableEngine';
import {
  cn,
  formatPeso,
  makeDefaultMonthData,
  makeDefaultPeriod,
  moveItemByStep,
  reorderById,
} from '@/lib/utils';
import { FUND_REQUEST_STATUSES, FUND_REQUEST_TYPES } from '@/lib/fundRequestsEngine';
import WithdrawTransferSheet from '@/components/fund-requests/WithdrawTransferSheet';
import RequestTrailSheet, {
  formatRequestTimestamp,
  getStatusMeta,
} from '@/components/fund-requests/RequestTrailSheet';

const ACCENT_PRESETS = [
  { label: 'Emerald', color: '#10b981' },
  { label: 'Cobalt', color: '#3b82f6' },
  { label: 'Indigo', color: '#6366f1' },
  { label: 'Violet', color: '#8b5cf6' },
  { label: 'Teal', color: '#14b8a6' },
  { label: 'Amber', color: '#f59e0b' },
  { label: 'Crimson', color: '#e11d48' },
  { label: 'Slate', color: '#64748b' },
];

function resolveBankBrand(acc) {
  const name = (acc?.name || '').toLowerCase();
  let code = (acc?.name || 'AC').replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'ACC';
  let fullName = acc?.customSubtitle || 'Personal Account';
  let accent = '#3b82f6';

  if (name.includes('bpi')) {
    code = 'BPI';
    fullName = acc?.customSubtitle || 'Bank of the Philippine Islands';
    accent = '#be123c';
  } else if (name.includes('bdo')) {
    code = 'BDO';
    fullName = acc?.customSubtitle || 'BDO Unibank PH';
    accent = '#2563eb';
  } else if (name.includes('sb ') || name.includes('security') || name.includes('sbc') || name.includes('sbe')) {
    code = 'SB';
    fullName = acc?.customSubtitle || 'Security Bank PH';
    accent = '#0ea5e9';
  } else if (name.includes('maya') || name.includes('ownbank')) {
    code = 'MY';
    fullName = acc?.customSubtitle || 'Maya / Digital Bank PH';
    accent = '#10b981';
  } else if (name.includes('gcash')) {
    code = 'GC';
    fullName = acc?.customSubtitle || 'GCash Wallet PH';
    accent = '#2563eb';
  } else if (name.includes('mp2') || name.includes('pagibig') || name.includes('pag-ibig')) {
    code = 'MP2';
    fullName = acc?.customSubtitle || 'Pag-IBIG Fund MP2 Savings';
    accent = '#f59e0b';
  } else if (name.includes('sla') || name.includes('capcon')) {
    code = 'SLA';
    fullName = acc?.customSubtitle || 'Savings & Loan Association PH';
    accent = '#8b5cf6';
  } else if (name.includes('union')) {
    code = 'UB';
    fullName = acc?.customSubtitle || 'UnionBank Philippines';
    accent = '#ea580c';
  } else if (name.includes('rcbc')) {
    code = 'RCB';
    fullName = acc?.customSubtitle || 'RCBC Philippines';
    accent = '#0284c7';
  } else if (name.includes('business') || name.includes('gitstack')) {
    code = 'BIZ';
    fullName = acc?.customSubtitle || 'Business Commercial Account';
    accent = '#14b8a6';
  }

  return {
    code,
    fullName,
    accent: acc?.customAccentColor || acc?.customBgColor || accent,
    logoUrl: acc?.customLogoUrl || '',
    logoBg: acc?.customLogoBg || '',
    logoFit: acc?.customLogoFit || 'contain',
  };
}

function BankMark({ brand, size = 'md' }) {
  const dim = size === 'lg' ? 'h-12 w-12 text-sm' : 'h-10 w-10 text-xs';
  if (brand.logoUrl) {
    return (
      <div
        className={cn(
          'shrink-0 overflow-hidden rounded-xl border border-border flex items-center justify-center p-1',
          dim
        )}
        style={{ backgroundColor: brand.logoBg || 'var(--secondary)' }}
      >
        <img
          src={brand.logoUrl}
          alt={brand.fullName}
          referrerPolicy="no-referrer"
          className={cn('h-full w-full', brand.logoFit === 'cover' ? 'object-cover' : 'object-contain')}
        />
      </div>
    );
  }
  return (
    <div
      className={cn(
        'shrink-0 rounded-xl border flex items-center justify-center font-mono font-bold tracking-tight',
        dim
      )}
      style={{
        backgroundColor: `${brand.accent}1a`,
        borderColor: `${brand.accent}44`,
        color: brand.accent,
      }}
    >
      {brand.code}
    </div>
  );
}

function isSafeLogoSrc(url) {
  if (!url) return true;
  if (url.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export default function AccountDashboardView({
  accounts = [],
  setAccounts,
  budgetData = {},
  setBudgetData,
  fakeMode = false,
  readOnly = false,
  canWrite = true,
  canUpdate = true,
  setTab,
  ownerName = '',
  onTriggerCanaryTrap,
  session = null,
  isAdmin = false,
  viewingUserId = null,
  pendingApprovalsCount = 0,
  onSyncFundRequests,
}) {
  const [periodRange, setPeriodRange] = useState('all'); // 'all' | 'this-month' | '30d' | '7d' | 'custom'
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [selectedAccFilter, setSelectedAccFilter] = useState('all');
  const [localMask, setLocalMask] = useState(() => {
    try {
      return localStorage.getItem('dashboardMoneyMasked') === 'true';
    } catch {
      return false;
    }
  });

  // All-logs filter state
  const [flowFilter, setFlowFilter] = useState('all'); // 'all' | 'in' | 'out'
  const [sourceFilter, setSourceFilter] = useState('all'); // 'all' | 'manual' | 'cc' | 'installment'
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Passbook modal state
  const [passbookAccId, setPassbookAccId] = useState(null);
  const [passbookFlow, setPassbookFlow] = useState('all');
  const [passbookSearch, setPassbookSearch] = useState('');

  // Quick Money In / Out modal state
  const todayStr = new Date().toISOString().slice(0, 10);
  const [txDialogOpen, setTxDialogOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [txForm, setTxForm] = useState({
    type: 'credit',
    accountId: accounts[0]?.id || '',
    amount: '',
    description: '',
    date: todayStr,
    period: new Date().getDate() <= 15 ? '5th' : '20th',
    excludeFromBudget: false,
  });

  // Customize Color & Logo modal state
  const [customizingAccId, setCustomizingAccId] = useState(null);
  const [customForm, setCustomForm] = useState({
    accentColor: '#3b82f6',
    subtitle: '',
    logoUrl: '',
    logoBg: '#ffffff',
    logoFit: 'contain',
  });
  const fileInputRef = useRef(null);

  // Canary decoy modal
  const [canaryModalOpen, setCanaryModalOpen] = useState(false);

  // Withdraw / Transfer Request & Approval Trail state
  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [moveSheetMode, setMoveSheetMode] = useState(FUND_REQUEST_TYPES.WITHDRAW);
  const [moveSheetAccountId, setMoveSheetAccountId] = useState('');
  const [activeTrailRequestId, setActiveTrailRequestId] = useState(null);
  const [requestStatusFilter, setRequestStatusFilter] = useState('all');

  // Account card drag-and-drop & manual reorder state
  const [armedDragAccId, setArmedDragAccId] = useState(null);
  const [draggingAccId, setDraggingAccId] = useState(null);
  const [dragOverAccId, setDragOverAccId] = useState(null);
  const suppressCardClickRef = useRef(false);

  const openMoveSheet = (mode, accId = '') => {
    setMoveSheetMode(mode);
    setMoveSheetAccountId(
      accId || (selectedAccFilter !== 'all' ? selectedAccFilter : accounts[0]?.id || '')
    );
    setMoveSheetOpen(true);
  };

  const fundRequests = useMemo(() => {
    const raw = Array.isArray(budgetData?.fundRequests) ? budgetData.fundRequests : [];
    return [...raw].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  }, [budgetData?.fundRequests]);

  const pendingFundRequests = useMemo(
    () => fundRequests.filter((r) => r.status === FUND_REQUEST_STATUSES.PENDING),
    [fundRequests]
  );

  const pendingTotalAmount = useMemo(
    () => pendingFundRequests.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    [pendingFundRequests]
  );

  const filteredFundRequests = useMemo(() => {
    return fundRequests.filter((r) => {
      if (selectedAccFilter !== 'all') {
        const matchesAcc =
          String(r.fromAccountId) === String(selectedAccFilter) ||
          String(r.toAccountId) === String(selectedAccFilter);
        if (!matchesAcc) return false;
      }
      if (requestStatusFilter !== 'all' && r.status !== requestStatusFilter) return false;
      return true;
    });
  }, [fundRequests, selectedAccFilter, requestStatusFilter]);

  const activeTrailRequest = useMemo(
    () => fundRequests.find((r) => r.id === activeTrailRequestId) || null,
    [fundRequests, activeTrailRequestId]
  );

  const effectivePendingCount = Math.max(pendingFundRequests.length, pendingApprovalsCount || 0);

  const canReorderAccounts = Boolean(
    canUpdate && !readOnly && setAccounts && selectedAccFilter === 'all' && accounts.length > 1
  );

  const handleReorderAccounts = (sourceId, targetId) => {
    if (!canReorderAccounts || !sourceId || !targetId || sourceId === targetId) return;
    setAccounts((prev) => reorderById(prev || [], sourceId, targetId));
    toast.success('Account order saved', { id: 'account-order-saved' });
  };

  const handleStepAccount = (accId, delta) => {
    if (!canReorderAccounts || !accId || !delta) return;
    setAccounts((prev) => {
      const list = prev || [];
      const idx = list.findIndex((a) => a.id === accId);
      if (idx < 0) return list;
      return moveItemByStep(list, idx, delta);
    });
    toast.success('Account order saved', { id: 'account-order-saved' });
  };

  const masked = Boolean(fakeMode || localMask);

  const toggleLocalMask = () => {
    setLocalMask((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('dashboardMoneyMasked', String(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    if (selectedAccFilter !== 'all' && !accounts.some((a) => a.id === selectedAccFilter)) {
      setSelectedAccFilter('all');
    }
  }, [accounts, selectedAccFilter]);

  // Unified transaction stream across debitHistory, ccHistory, installmentHistory
  const allTransactions = useMemo(() => {
    const manual = (budgetData.debitHistory || []).map((d) => ({
      ...d,
      source: 'manual',
      isCredit: Boolean(d.isCredit),
      sourceLabel: d.isCredit ? 'Money In' : 'Money Out',
    }));
    const cc = (budgetData.ccHistory || []).map((d) => ({
      ...d,
      source: 'cc',
      isCredit: false,
      sourceLabel: 'Card Charge',
    }));
    const inst = (budgetData.installmentHistory || []).map((d) => ({
      ...d,
      source: 'installment',
      isCredit: false,
      sourceLabel: 'Installment',
    }));
    return [...manual, ...cc, ...inst].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [budgetData]);

  // Period date filtering
  const periodTransactions = useMemo(() => {
    const now = new Date();
    const thisMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const last30Str = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
    const last7Str = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);

    return allTransactions.filter((t) => {
      const d = t.date || '';
      if (periodRange === 'this-month') return d.slice(0, 7) === thisMonthPrefix;
      if (periodRange === '30d') return d >= last30Str;
      if (periodRange === '7d') return d >= last7Str;
      if (periodRange === 'custom') {
        if (customFrom && d < customFrom) return false;
        if (customTo && d > customTo) return false;
      }
      return true;
    });
  }, [allTransactions, periodRange, customFrom, customTo]);

  // Scoped transactions for selected account filter
  const scopedTransactions = useMemo(() => {
    if (selectedAccFilter === 'all') return periodTransactions;
    return periodTransactions.filter((t) => t.accountId === selectedAccFilter);
  }, [periodTransactions, selectedAccFilter]);

  const scopedAccounts = useMemo(() => {
    if (selectedAccFilter === 'all') return accounts;
    return accounts.filter((a) => a.id === selectedAccFilter);
  }, [accounts, selectedAccFilter]);

  const totalPortfolioBalance = useMemo(
    () => accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0),
    [accounts]
  );

  // Per-account enriched summaries
  const enrichedAccounts = useMemo(() => {
    return scopedAccounts.map((acc) => {
      const accTx = periodTransactions.filter((t) => t.accountId === acc.id);
      const inTx = accTx.filter((t) => t.isCredit);
      const outTx = accTx.filter((t) => !t.isCredit);
      const moneyIn = inTx.reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const moneyOut = outTx.reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const sharePct = totalPortfolioBalance > 0 ? ((Number(acc.balance) || 0) / totalPortfolioBalance) * 100 : 0;
      return {
        ...acc,
        brand: resolveBankBrand(acc),
        txCount: accTx.length,
        inCount: inTx.length,
        outCount: outTx.length,
        moneyIn,
        moneyOut,
        sharePct,
      };
    });
  }, [scopedAccounts, periodTransactions, totalPortfolioBalance]);

  // Paginated Accounts Grid (helpful when users track 12+ accounts)
  const accountsPagination = usePaginatedList(enrichedAccounts, {
    defaultPageSize: 20,
    resetKey: `${selectedAccFilter}-${periodRange}`,
  });

  // KPIs
  const kpis = useMemo(() => {
    const balance = scopedAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const inflows = scopedTransactions.filter((t) => t.isCredit);
    const outflows = scopedTransactions.filter((t) => !t.isCredit);
    const moneyIn = inflows.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const moneyOut = outflows.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    return {
      balance,
      moneyIn,
      moneyOut,
      netFlow: moneyIn - moneyOut,
      inCount: inflows.length,
      outCount: outflows.length,
    };
  }, [scopedAccounts, scopedTransactions]);

  // Cash flow bar chart grouped by month
  const cashFlowChartData = useMemo(() => {
    const buckets = {};
    scopedTransactions.forEach((t) => {
      const key = (t.date || '').slice(0, 7) || 'Unknown';
      if (!buckets[key]) buckets[key] = { label: key, moneyIn: 0, moneyOut: 0 };
      if (t.isCredit) buckets[key].moneyIn += Number(t.amount) || 0;
      else buckets[key].moneyOut += Number(t.amount) || 0;
    });
    return Object.keys(buckets)
      .sort()
      .slice(-12)
      .map((k) => ({
        label: k,
        moneyIn: Math.round(buckets[k].moneyIn),
        moneyOut: Math.round(buckets[k].moneyOut),
      }));
  }, [scopedTransactions]);

  // Allocation CategoryBar
  const allocationSegments = useMemo(() => {
    const byType = {};
    const palette = {
      Savings: 'var(--chart-1)',
      Checking: 'var(--chart-2)',
      Investment: 'var(--chart-3)',
      Digital: 'var(--chart-4)',
    };
    scopedAccounts.forEach((a) => {
      const t = a.type || 'Savings';
      byType[t] = (byType[t] || 0) + (Number(a.balance) || 0);
    });
    return Object.entries(byType)
      .map(([label, value]) => ({ label, value, color: palette[label] || 'var(--chart-2)' }))
      .filter((s) => s.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [scopedAccounts]);

  // Filtered All-Logs table
  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedTransactions.filter((t) => {
      if (flowFilter === 'in' && !t.isCredit) return false;
      if (flowFilter === 'out' && t.isCredit) return false;
      if (sourceFilter !== 'all' && t.source !== sourceFilter) return false;
      if (q && !`${t.description || ''} ${t.accountName || ''} ${t.sourceLabel}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [scopedTransactions, flowFilter, sourceFilter, searchQuery]);

  const logsColumns = useMemo(
    () => [
      { key: 'date', label: 'Date', type: 'date', getValue: (tx) => tx.date || '' },
      { key: 'accountName', label: 'Account', type: 'select', getValue: (tx) => tx.accountName || '—' },
      { key: 'description', label: 'Description', type: 'text', getValue: (tx) => tx.description || '' },
      { key: 'sourceLabel', label: 'Flow', type: 'select', getValue: (tx) => tx.sourceLabel || '' },
      {
        key: 'amount',
        label: 'Amount',
        type: 'number',
        align: 'right',
        getValue: (tx) => (tx.isCredit ? 1 : -1) * (Number(tx.amount) || 0),
      },
    ],
    []
  );

  const logsTable = useInteractiveTable({
    tableId: 'account-dashboard-logs',
    rows: filteredLogs,
    getRowId: (tx) => tx.id,
    columns: logsColumns,
    manualOrderIds: budgetData?.tableOrders?.['account-dashboard-logs'] || [],
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, 'account-dashboard-logs', nextIds),
    canReorder: Boolean(canUpdate && !readOnly && setBudgetData),
  });

  const logsPagination = usePaginatedList(logsTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${selectedAccFilter}-${periodRange}-${customFrom}-${customTo}-${flowFilter}-${sourceFilter}-${searchQuery}-${logsTable.sortState?.key || ''}-${logsTable.sortState?.dir || ''}-${logsTable.activeFilterCount}`,
  });

  // Passbook modal data (with running balance computed chronologically!)
  const passbookAccount = useMemo(
    () => accounts.find((a) => a.id === passbookAccId) || null,
    [accounts, passbookAccId]
  );

  const passbookEntries = useMemo(() => {
    if (!passbookAccount) return [];
    const accTx = allTransactions.filter((t) => t.accountId === passbookAccount.id);
    // Compute running balance backward from current account balance
    let running = Number(passbookAccount.balance) || 0;
    const withRunning = accTx.map((t) => {
      const balanceAfter = running;
      const amt = Number(t.amount) || 0;
      running = t.isCredit ? running - amt : running + amt;
      return { ...t, balanceAfter };
    });

    const q = passbookSearch.trim().toLowerCase();
    return withRunning.filter((t) => {
      if (passbookFlow === 'in' && !t.isCredit) return false;
      if (passbookFlow === 'out' && t.isCredit) return false;
      if (q && !`${t.description || ''} ${t.sourceLabel}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [passbookAccount, allTransactions, passbookFlow, passbookSearch]);

  const passbookTableId = `account-dashboard-passbook-${passbookAccId || 'default'}`;

  const passbookColumns = useMemo(
    () => [
      { key: 'date', label: 'Date', type: 'date', getValue: (tx) => tx.date || '' },
      { key: 'description', label: 'Description', type: 'text', getValue: (tx) => tx.description || '' },
      {
        key: 'amount',
        label: 'In / Out',
        type: 'number',
        align: 'right',
        getValue: (tx) => (tx.isCredit ? 1 : -1) * (Number(tx.amount) || 0),
      },
      {
        key: 'balanceAfter',
        label: 'Running Balance',
        type: 'number',
        align: 'right',
        getValue: (tx) => Number(tx.balanceAfter) || 0,
      },
    ],
    []
  );

  const passbookTable = useInteractiveTable({
    tableId: passbookTableId,
    rows: passbookEntries,
    getRowId: (tx) => tx.id,
    columns: passbookColumns,
    manualOrderIds: budgetData?.tableOrders?.[passbookTableId] || [],
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, passbookTableId, nextIds),
    canReorder: Boolean(canUpdate && !readOnly && setBudgetData),
  });

  const passbookPagination = usePaginatedList(passbookTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${passbookAccId}-${passbookFlow}-${passbookSearch}-${passbookTable.sortState?.key || ''}-${passbookTable.sortState?.dir || ''}-${passbookTable.activeFilterCount}`,
  });

  // Quick Money In / Out Handlers
  const openQuickLogger = (type, accId = null) => {
    setEditingTx(null);
    setTxForm({
      type,
      accountId: accId || (selectedAccFilter !== 'all' ? selectedAccFilter : accounts[0]?.id || ''),
      amount: '',
      description: '',
      date: todayStr,
      period: new Date().getDate() <= 15 ? '5th' : '20th',
      excludeFromBudget: type === 'credit',
    });
    setTxDialogOpen(true);
  };

  const openEditTx = (tx) => {
    setEditingTx(tx);
    setTxForm({
      type: tx.isCredit ? 'credit' : 'debit',
      accountId: tx.accountId || accounts[0]?.id || '',
      amount: String(tx.amount || ''),
      description: tx.description || '',
      date: tx.date || todayStr,
      period: tx.period || '5th',
      excludeFromBudget: Boolean(tx.excludeFromBudget),
    });
    setTxDialogOpen(true);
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
      const next = { ...prev };
      if (tx.source === 'installment') {
        next.installmentHistory = (prev.installmentHistory || []).filter((h) => h.id !== tx.id);
      } else if (tx.source === 'cc') {
        next.ccHistory = (prev.ccHistory || []).filter((h) => h.id !== tx.id);
      } else {
        next.debitHistory = (prev.debitHistory || []).filter((h) => h.id !== tx.id);
      }
      if (!tx.isCredit && !tx.excludeFromBudget && oldKey) {
        const md = prev[oldKey] || makeDefaultMonthData(false);
        const pd = md[tx.period || '5th'] || makeDefaultPeriod(false);
        next[oldKey] = {
          ...md,
          [tx.period || '5th']: {
            ...pd,
            expenses: (pd.expenses || []).filter(
              (e) => !(e.name === oldExpName && Number(e.amount) === Number(tx.amount))
            ),
          },
        };
      }
      return next;
    });
  };

  const handleSaveTx = (e) => {
    e.preventDefault();
    if (readOnly) return;
    const acc = accounts.find((a) => a.id === txForm.accountId);
    const amount = Number(txForm.amount) || 0;
    const desc = txForm.description.trim();

    if (!acc) {
      toast.error('Please select an account.');
      return;
    }
    if (amount <= 0) {
      toast.error('Enter an amount greater than zero.');
      return;
    }
    if (!desc) {
      toast.error('Enter a short description.');
      return;
    }

    if (editingTx) {
      revertTransaction(editingTx);
    }

    const isCredit = txForm.type === 'credit';
    const key = (txForm.date || todayStr).slice(0, 7);

    setAccounts((prev) =>
      prev.map((a) => (a.id === acc.id ? { ...a, balance: isCredit ? a.balance + amount : a.balance - amount } : a))
    );

    setBudgetData((prev) => {
      const newItem = {
        id: editingTx ? editingTx.id : `deb-${Date.now()}`,
        accountId: acc.id,
        accountName: acc.name,
        amount,
        description: desc,
        date: txForm.date || todayStr,
        period: txForm.period,
        isCredit,
        excludeFromBudget: isCredit ? true : txForm.excludeFromBudget,
        timestamp: new Date().toISOString(),
      };
      if (!isCredit && !txForm.excludeFromBudget) {
        const md = prev[key] || makeDefaultMonthData(false);
        const pd = md[txForm.period] || makeDefaultPeriod(false);
        const newExpense = { name: `${desc} (${acc.name})`, budget: amount, amount, done: true };
        return {
          ...prev,
          [key]: { ...md, [txForm.period]: { ...pd, expenses: [...(pd.expenses || []), newExpense] } },
          debitHistory: [newItem, ...(prev.debitHistory || []).filter((h) => h.id !== newItem.id)],
        };
      }
      return {
        ...prev,
        debitHistory: [newItem, ...(prev.debitHistory || []).filter((h) => h.id !== newItem.id)],
      };
    });

    toast.success(
      editingTx
        ? 'Transaction updated'
        : isCredit
          ? `Recorded Money In (+${formatPeso(amount)})`
          : `Recorded Money Out (-${formatPeso(amount)})`
    );
    setTxDialogOpen(false);
    setEditingTx(null);
  };

  const handleDeleteTx = (tx) => {
    if (readOnly || !canUpdate) return;
    revertTransaction(tx);
    setConfirmDeleteId(null);
    toast.success('Entry deleted and account balance restored');
  };

  // Customize Appearance Handlers
  const customizingAcc = useMemo(
    () => accounts.find((a) => a.id === customizingAccId) || null,
    [accounts, customizingAccId]
  );

  const openCustomize = (acc) => {
    const brand = resolveBankBrand(acc);
    setCustomizingAccId(acc.id);
    setCustomForm({
      accentColor: brand.accent,
      subtitle: acc.customSubtitle || '',
      logoUrl: acc.customLogoUrl || '',
      logoBg: acc.customLogoBg || '#ffffff',
      logoFit: acc.customLogoFit || 'contain',
    });
  };

  const handleLogoFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload a PNG, JPG, SVG, or WebP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_DIM = 200;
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
        setCustomForm((f) => ({ ...f, logoUrl: canvas.toDataURL('image/png') }));
      };
      img.onerror = () => toast.error('Could not process that image.');
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveAppearance = (e) => {
    e.preventDefault();
    if (!customizingAcc || readOnly) return;
    if (!isSafeLogoSrc(customForm.logoUrl)) {
      toast.error('Logo URL must start with https:// or be an uploaded image.');
      return;
    }
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === customizingAcc.id
          ? {
              ...a,
              customAccentColor: customForm.accentColor,
              customBgColor: customForm.accentColor,
              customSubtitle: customForm.subtitle.trim(),
              customLogoUrl: customForm.logoUrl.trim(),
              customLogoBg: customForm.logoBg,
              customLogoFit: customForm.logoFit,
            }
          : a
      )
    );
    toast.success(`Updated branding for ${customizingAcc.name}`);
    setCustomizingAccId(null);
  };

  const handleResetAppearance = () => {
    if (!customizingAcc || readOnly) return;
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === customizingAcc.id
          ? {
              ...a,
              customAccentColor: '',
              customBgColor: '',
              customSubtitle: '',
              customLogoUrl: '',
              customLogoBg: '',
              customLogoFit: 'contain',
            }
          : a
      )
    );
    toast.success(`Reset branding for ${customizingAcc.name}`);
    setCustomizingAccId(null);
  };

  const showCanaryCard =
    budgetData?.securityConfig?.canaryAccountEnabled !== false && selectedAccFilter === 'all';

  return (
    <div className="space-y-5">
      {/* ─── TOP HEADER & PRIMARY ACTIONS ────────────────────────────────── */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="hidden md:block text-lg md:text-xl font-bold tracking-tight text-foreground">
            Account Dashboard
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            {ownerName ? `${ownerName} · ` : ''}
            {accounts.length} accounts · Tap any account to withdraw, transfer, or view passbook
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && !readOnly && accounts.length > 0 && (
            <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:items-center">
              <Button
                size="sm"
                onClick={() => openMoveSheet(FUND_REQUEST_TYPES.WITHDRAW)}
                className="h-11 md:h-8 w-full sm:w-auto gap-1.5"
              >
                <ArrowDownUp className="h-4 w-4 md:h-3.5 md:w-3.5" />
                <span>Move Money</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => openQuickLogger('credit')}
                className="h-11 md:h-8 w-full sm:w-auto gap-1.5"
              >
                <ArrowDownLeft className="h-4 w-4 md:h-3.5 md:w-3.5" />
                <span>Money In</span>
              </Button>
            </div>
          )}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button variant="secondary" size="sm" onClick={toggleLocalMask} className="h-10 md:h-8 flex-1 sm:flex-none">
              {masked ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span>{masked ? 'Show Balances' : 'Hide Balances'}</span>
            </Button>
            {setTab && (
              <Button variant="ghost" size="sm" onClick={() => setTab('accounts')} className="h-10 md:h-8">
                Manage Accounts
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* ─── LIVE PENDING APPROVALS BANNER ───────────────────────────────── */}
      {effectivePendingCount > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 md:px-4 md:py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground">
                {effectivePendingCount}{' '}
                {effectivePendingCount === 1
                  ? 'Withdrawal / Transfer Request'
                  : 'Withdrawal & Transfer Requests'}{' '}
                Awaiting Admin Approval
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {pendingTotalAmount > 0 ? (
                  <>
                    <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300">
                      {formatPeso(pendingTotalAmount, masked)}
                    </span>{' '}
                    pending in this account · Balances update only after admin sign-off
                  </>
                ) : (
                  'Open Approvals to review and approve pending user requests'
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {pendingFundRequests[0] && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveTrailRequestId(pendingFundRequests[0].id)}
                className="min-h-[40px] md:min-h-[34px] flex-1 sm:flex-none bg-card"
              >
                {isAdmin ? 'Review Latest' : 'View Trail'}
              </Button>
            )}
            {setTab && (
              <Button
                type="button"
                size="sm"
                onClick={() => setTab('approvals')}
                className="min-h-[40px] md:min-h-[34px] flex-1 sm:flex-none"
              >
                Open Approvals ({effectivePendingCount})
              </Button>
            )}
          </div>
        </div>
      )}

      {/* ─── PERIOD & ACCOUNT SCOPE TOOLBAR ──────────────────────────────── */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="overflow-x-auto no-scrollbar">
          <Tabs value={periodRange} onValueChange={setPeriodRange}>
            <TabsList>
              <TabsTrigger value="all">All Time</TabsTrigger>
              <TabsTrigger value="this-month">This Month</TabsTrigger>
              <TabsTrigger value="30d">30 Days</TabsTrigger>
              <TabsTrigger value="7d">7 Days</TabsTrigger>
              <TabsTrigger value="custom">Custom</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {periodRange === 'custom' && (
            <>
              <Input
                type="date"
                aria-label="Start date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-36 h-10 md:h-8 text-xs"
              />
              <Input
                type="date"
                aria-label="End date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-36 h-10 md:h-8 text-xs"
              />
            </>
          )}
          <NativeSelect
            aria-label="Filter by account"
            value={selectedAccFilter}
            onChange={(e) => setSelectedAccFilter(e.target.value)}
            className="w-full sm:w-52 h-10 md:h-8 text-xs"
          >
            <option value="all">All Accounts ({accounts.length})</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      {/* ─── 4-COLUMN TREMOR KPI STRIP ───────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label="Total Account Balance"
          value={formatPeso(kpis.balance, masked)}
          subtext={`Across ${scopedAccounts.length} account${scopedAccounts.length === 1 ? '' : 's'}`}
          tone="info"
        />
        <KpiCard
          label="Total Money In"
          value={`+${formatPeso(kpis.moneyIn, masked)}`}
          subtext={`${kpis.inCount} deposit${kpis.inCount === 1 ? '' : 's'}`}
          tone="positive"
        />
        <KpiCard
          label="Total Money Out"
          value={`-${formatPeso(kpis.moneyOut, masked)}`}
          subtext={`${kpis.outCount} withdrawal${kpis.outCount === 1 ? '' : 's'}`}
          tone="negative"
        />
        <KpiCard
          label="Net Cash Flow"
          value={`${kpis.netFlow >= 0 ? '+' : ''}${formatPeso(kpis.netFlow, masked)}`}
          subtext={kpis.netFlow >= 0 ? 'Net inflow positive' : 'Outflow exceeds inflow'}
          tone={kpis.netFlow >= 0 ? 'positive' : 'negative'}
        />
      </div>

      {/* ─── BANK & E-WALLET ACCOUNTS GRID (FLAT FINTECH CARDS) ─────────── */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm md:text-base font-semibold text-foreground">
              Bank &amp; E-Wallet Accounts
            </h3>
            <p className="text-xs text-muted-foreground">
              {canReorderAccounts
                ? 'Select any account to inspect its passbook · Drag handle to reorder (auto-saved)'
                : 'Select any account to inspect its passbook and running balance'}
            </p>
          </div>
          {enrichedAccounts.length > 10 && (
            <PageSizeSelect
              pageSize={accountsPagination.pageSize}
              onPageSizeChange={accountsPagination.setPageSize}
              label="Accounts"
            />
          )}
        </div>

        {enrichedAccounts.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="No accounts yet"
            description="Create your bank, savings, digital wallet, or investment accounts to track cash flow."
            action={
              setTab && (
                <Button size="sm" onClick={() => setTab('accounts')}>
                  Go to Accounts
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 md:gap-4">
              {accountsPagination.visibleItems.map((acc) => {
                const masterIdx = accounts.findIndex((a) => a.id === acc.id);
                const isFirstAcc = masterIdx <= 0;
                const isLastAcc = masterIdx < 0 || masterIdx >= accounts.length - 1;
                const isDraggingThis = draggingAccId === acc.id;
                const isDropTarget = dragOverAccId === acc.id && draggingAccId && draggingAccId !== acc.id;

                return (
                <div
                  key={acc.id}
                  draggable={canReorderAccounts && armedDragAccId === acc.id}
                  onDragStart={(e) => {
                    if (!canReorderAccounts) return;
                    setDraggingAccId(acc.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', acc.id);
                  }}
                  onDragOver={(e) => {
                    if (!canReorderAccounts || !draggingAccId || draggingAccId === acc.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverAccId !== acc.id) setDragOverAccId(acc.id);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget) && dragOverAccId === acc.id) {
                      setDragOverAccId(null);
                    }
                  }}
                  onDrop={(e) => {
                    if (!canReorderAccounts) return;
                    e.preventDefault();
                    const sourceId = draggingAccId || e.dataTransfer.getData('text/plain');
                    if (sourceId && sourceId !== acc.id) {
                      handleReorderAccounts(sourceId, acc.id);
                    }
                    suppressCardClickRef.current = true;
                    setTimeout(() => {
                      suppressCardClickRef.current = false;
                    }, 180);
                    setDraggingAccId(null);
                    setDragOverAccId(null);
                    setArmedDragAccId(null);
                  }}
                  onDragEnd={() => {
                    suppressCardClickRef.current = true;
                    setTimeout(() => {
                      suppressCardClickRef.current = false;
                    }, 180);
                    setDraggingAccId(null);
                    setDragOverAccId(null);
                    setArmedDragAccId(null);
                  }}
                  onClick={() => {
                    if (suppressCardClickRef.current) return;
                    setPassbookFlow('all');
                    setPassbookSearch('');
                    setPassbookAccId(acc.id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPassbookFlow('all');
                      setPassbookSearch('');
                      setPassbookAccId(acc.id);
                    }
                  }}
                  className={cn(
                    'group rounded-xl border border-border bg-card p-4 md:p-5 transition-all duration-150 hover:border-primary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer flex flex-col justify-between gap-4',
                    isDraggingThis && 'opacity-50 scale-[0.985] border-dashed',
                    isDropTarget && 'ring-2 ring-primary/60 border-primary bg-primary/[0.04]'
                  )}
                >
                  {/* Top Row: Bank Mark + Identity + Reorder & Customize Actions */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <BankMark brand={acc.brand} />
                      <div className="min-w-0">
                        <div className="text-sm md:text-[15px] font-semibold text-foreground truncate">
                          {acc.name}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {acc.brand.fullName} · {acc.type || 'Savings'} · {acc.sharePct.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    {canUpdate && !readOnly && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        {canReorderAccounts && (
                          <>
                            {/* Desktop Drag Handle (supports drag + keyboard Arrow reorder) */}
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setArmedDragAccId(acc.id);
                              }}
                              onMouseUp={() => {
                                if (!draggingAccId) setArmedDragAccId(null);
                              }}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleStepAccount(acc.id, -1);
                                } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleStepAccount(acc.id, 1);
                                }
                              }}
                              title="Drag to reorder card (or use arrow keys)"
                              aria-label={`Reorder ${acc.name}`}
                              className="hidden md:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground/70 hover:bg-secondary hover:text-foreground transition-colors cursor-grab active:cursor-grabbing"
                            >
                              <GripVertical className="h-4 w-4" />
                            </button>

                            {/* Mobile Touch Move Up / Down Buttons */}
                            <button
                              type="button"
                              disabled={isFirstAcc}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStepAccount(acc.id, -1);
                              }}
                              aria-label={`Move ${acc.name} up`}
                              className="md:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors"
                            >
                              <ArrowUp className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isLastAcc}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStepAccount(acc.id, 1);
                              }}
                              aria-label={`Move ${acc.name} down`}
                              className="md:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors"
                            >
                              <ArrowDown className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openCustomize(acc);
                          }}
                          title="Customize logo and accent color"
                          aria-label={`Customize ${acc.name} color and logo`}
                          className="inline-flex h-9 w-9 md:h-8 md:w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer"
                        >
                          <Palette className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Middle: Focal Balance + Subtle 2px Share Bar */}
                  <div>
                    <div className="text-[11px] font-medium text-muted-foreground">Available Balance</div>
                    <div className="mt-0.5 font-mono text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                      {formatPeso(acc.balance, masked)}
                    </div>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(acc.balance > 0 ? 3 : 0, Math.min(100, acc.sharePct))}%`,
                          backgroundColor: acc.brand.accent,
                        }}
                      />
                    </div>
                  </div>

                  {/* Bottom Inline Cashflow Strip */}
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-border text-xs">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        In +{formatPeso(acc.moneyIn, masked)}
                      </span>
                      <span className="text-rose-600 dark:text-rose-400 font-medium">
                        Out -{formatPeso(acc.moneyOut, masked)}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground group-hover:text-primary transition-colors shrink-0">
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Details ({acc.txCount})</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
                );
              })}

              {/* Subtle Canary Decoy Account Card (Preserves Security Center Trap) */}
              {showCanaryCard && accountsPagination.page === accountsPagination.totalPages && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (onTriggerCanaryTrap) onTriggerCanaryTrap();
                    setCanaryModalOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (onTriggerCanaryTrap) onTriggerCanaryTrap();
                      setCanaryModalOpen(true);
                    }
                  }}
                  className="group rounded-xl border border-border bg-card p-4 md:p-5 transition-colors duration-150 hover:border-amber-500/45 cursor-pointer flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <BankMark brand={{ code: 'BPI', fullName: 'BPI Private Reserve', accent: '#be123c', logoUrl: '' }} />
                      <div className="min-w-0">
                        <div className="text-sm md:text-[15px] font-semibold text-foreground truncate">
                          BPI Executive Reserve ••9941
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          Bank of the Philippine Islands · Reserve
                        </div>
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-muted-foreground">Available Balance</div>
                    <div className="mt-0.5 font-mono text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                      {formatPeso(4850000, masked)}
                    </div>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div className="h-full w-3/4 rounded-full bg-rose-600/80" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-border text-xs">
                    <span className="text-muted-foreground">Hardware-key protected</span>
                    <span className="inline-flex items-center gap-1 font-medium text-muted-foreground group-hover:text-foreground">
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Open Passbook</span>
                    </span>
                  </div>
                </div>
              )}
            </div>

            {enrichedAccounts.length > 10 && (
              <DataPagination pagination={accountsPagination} itemLabel="accounts" />
            )}
          </>
        )}
      </section>

      {/* ─── WITHDRAWAL & TRANSFER REQUESTS + AUDIT TRAIL ────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Withdrawal &amp; Transfer Trail
              </CardTitle>
              <CardDescription className="text-xs">
                Every withdrawal and transfer request requires admin sign-off before balances move. Tap any item to inspect its full timeline.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {setTab && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setTab('approvals')}
                  className="h-9 text-xs"
                >
                  Open Approvals Center
                </Button>
              )}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `All (${fundRequests.length})` },
              { id: 'pending', label: `Pending (${pendingFundRequests.length})` },
              { id: 'approved', label: 'Approved' },
              { id: 'rejected', label: 'Rejected' },
            ].map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setRequestStatusFilter(tabItem.id)}
                className={cn(
                  'min-h-[36px] rounded-xl px-3 text-xs font-medium transition-colors cursor-pointer',
                  requestStatusFilter === tabItem.id
                    ? 'bg-primary text-primary-foreground font-semibold'
                    : 'bg-secondary/75 text-muted-foreground hover:text-foreground'
                )}
              >
                {tabItem.label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {filteredFundRequests.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <div className="text-sm font-medium text-foreground">
                No withdrawal or transfer requests yet
              </div>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Tap <strong>Withdraw</strong> or <strong>Transfer</strong> on any account card above to submit a request for admin approval.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredFundRequests.slice(0, 8).map((req) => {
                const isTransfer = req.type === FUND_REQUEST_TYPES.TRANSFER;
                const statusMeta = getStatusMeta(req.status);
                const StatusIcon = statusMeta.icon;
                const isPending = req.status === FUND_REQUEST_STATUSES.PENDING;

                return (
                  <div
                    key={req.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveTrailRequestId(req.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveTrailRequestId(req.id);
                      }
                    }}
                    className="rounded-2xl border border-border bg-card hover:bg-secondary/35 p-3.5 transition-colors cursor-pointer flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                          isTransfer
                            ? 'bg-sky-500/12 text-sky-600 dark:text-sky-400'
                            : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                        )}
                      >
                        {isTransfer ? (
                          <ArrowDownUp className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-semibold text-foreground truncate">
                            {req.fromAccountName}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          <span className="text-sm font-semibold text-foreground truncate">
                            {isTransfer ? req.toAccountName : req.destinationLabel}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                          <span className="font-mono tabular-nums">{req.referenceCode}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatRequestTimestamp(req.createdAt)}</span>
                          {req.note && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-[200px]">{req.note}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/60 shrink-0">
                      <div className="text-left sm:text-right">
                        <div className="font-mono tabular-nums text-base font-bold text-foreground">
                          {formatPeso(req.amount, masked)}
                        </div>
                        <div className={cn('inline-flex items-center gap-1 text-xs font-medium', statusMeta.textClass)}>
                          <StatusIcon className="h-3.5 w-3.5" />
                          <span>{statusMeta.shortLabel}</span>
                        </div>
                      </div>
                      {isAdmin && isPending ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTrailRequestId(req.id);
                          }}
                          className="min-h-[40px] md:min-h-[34px] text-xs"
                        >
                          Review
                        </Button>
                      ) : (
                        <span className="text-xs font-medium text-muted-foreground">Trail →</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ─── CASH FLOW CHART & ALLOCATION ────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8">
          <BarChartCard
            title="Cash Flow Over Time"
            description="Monthly Money In vs. Money Out totals for the selected scope"
            data={cashFlowChartData}
            index="label"
            masked={masked}
            categories={[
              { key: 'moneyIn', label: 'Money In', color: 'var(--chart-1)' },
              { key: 'moneyOut', label: 'Money Out', color: 'var(--chart-5)' },
            ]}
            emptyMessage="Record Money In or Money Out entries to plot cash flow."
          />
        </div>
        <Card className="lg:col-span-4">
          <CardHeader className="pb-3">
            <CardTitle>Holdings Mix</CardTitle>
            <CardDescription>Share by account classification</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <CategoryBar segments={allocationSegments} masked={masked} />
            <div className="divide-y divide-border pt-2">
              {allocationSegments.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between py-2 text-xs">
                  <span className="font-medium text-foreground">{seg.label}</span>
                  <span className="font-mono font-semibold text-foreground tabular-nums">
                    {formatPeso(seg.value, masked)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ─── COMPLETE MONEY IN & OUT LOGS (PAGINATED / INFINITE SCROLL) ──── */}
      <Card>
        <CardHeader className="gap-3 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Money In &amp; Money Out Logs</CardTitle>
              <CardDescription>
                {filteredLogs.length} matching entr{filteredLogs.length === 1 ? 'y' : 'ies'}
              </CardDescription>
            </div>
            <PageSizeSelect
              pageSize={logsPagination.pageSize}
              onPageSizeChange={logsPagination.setPageSize}
              label="Show"
            />
          </div>

          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="overflow-x-auto no-scrollbar">
              <Tabs value={flowFilter} onValueChange={setFlowFilter}>
                <TabsList>
                  <TabsTrigger value="all">All ({scopedTransactions.length})</TabsTrigger>
                  <TabsTrigger value="in">Money In</TabsTrigger>
                  <TabsTrigger value="out">Money Out</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <NativeSelect
                aria-label="Filter by source"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="sm:w-40"
              >
                <option value="all">All Sources</option>
                <option value="manual">Manual In/Out</option>
                <option value="cc">Card Charges</option>
                <option value="installment">Installments</option>
              </NativeSelect>
              <div className="relative flex-1 sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search description or bank..."
                  className="pl-9"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {filteredLogs.length === 0 ? (
            <EmptyState
              icon={SlidersHorizontal}
              title="No matching transaction logs"
              description="Adjust your date period, account filter, or search query, or log a new Money In / Money Out entry."
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFlowFilter('all');
                    setSourceFilter('all');
                    setSearchQuery('');
                    setPeriodRange('all');
                  }}
                >
                  Reset Filters
                </Button>
              }
            />
          ) : (
            <>
              {/* Desktop Paginated Table */}
              <div className="hidden md:block">
                <TableActiveControlsBar table={logsTable} className="rounded-t-lg border-x border-t" />
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableDragHead />
                      {logsColumns.map((col) => (
                        <SortableFilterableHead key={col.key} col={col} table={logsTable} />
                      ))}
                      {canUpdate && !readOnly && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logsPagination.visibleItems.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={logsColumns.length + (canUpdate && !readOnly ? 2 : 1)}
                          className="py-8 text-center text-xs text-muted-foreground"
                        >
                          No logs match the active column filters.{' '}
                          <button
                            type="button"
                            onClick={logsTable.clearAllFilters}
                            className="text-primary font-medium hover:underline cursor-pointer"
                          >
                            Clear column filters
                          </button>
                        </TableCell>
                      </TableRow>
                    ) : (
                      logsPagination.visibleItems.map((tx, idx) => {
                        const isConfirming = confirmDeleteId === tx.id;
                        const absIdx = (logsPagination.page - 1) * logsPagination.pageSize + idx;
                        const drag = logsTable.getRowDragProps(tx, absIdx);
                        return (
                          <TableRow
                            key={tx.id}
                            {...drag.rowProps}
                            className={getDragRowClassName(drag)}
                          >
                            <TableDragCell handleProps={drag.handleProps} />
                            <TableCell className="font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                              {tx.date || '—'}
                            </TableCell>
                            <TableCell className="text-xs font-medium whitespace-nowrap">
                              {tx.accountName || '—'}
                            </TableCell>
                            <TableCell className="font-medium max-w-[280px] truncate">
                              {tx.description || 'Untitled'}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              {tx.sourceLabel}
                            </TableCell>
                            <TableCell
                              className={cn(
                                'text-right font-mono font-semibold tabular-nums whitespace-nowrap',
                                tx.isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                              )}
                            >
                              {tx.isCredit ? '+' : '-'}
                              {formatPeso(tx.amount, masked)}
                            </TableCell>
                            {canUpdate && !readOnly && (
                              <TableCell className="text-right">
                                <div className="inline-flex items-center gap-1">
                                  {isConfirming ? (
                                    <>
                                      <Button variant="destructiveSolid" size="xs" onClick={() => handleDeleteTx(tx)}>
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
                                        <Button variant="ghost" size="iconSm" onClick={() => openEditTx(tx)} aria-label="Edit entry">
                                          <Pencil className="h-3.5 w-3.5" />
                                        </Button>
                                      )}
                                      <Button
                                        variant="ghost"
                                        size="iconSm"
                                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                        onClick={() => setConfirmDeleteId(tx.id)}
                                        aria-label="Delete entry"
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
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile iOS Inset Grouped Activity Rows */}
              <div className="md:hidden divide-y divide-border/75">
                {logsPagination.visibleItems.map((tx) => {
                  const isConfirming = confirmDeleteId === tx.id;
                  return (
                    <div key={tx.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2.5 min-h-[56px]">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-[15px] font-medium leading-snug text-foreground truncate">
                            {tx.description || 'Untitled'}
                          </div>
                          <div className="mt-0.5 text-xs text-muted-foreground truncate">
                            {tx.accountName || 'Account'} · {tx.sourceLabel} · {tx.date || '—'}
                          </div>
                        </div>
                        <div
                          className={cn(
                            'font-mono text-sm font-semibold tabular-nums shrink-0',
                            tx.isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          )}
                        >
                          {tx.isCredit ? '+' : '-'}
                          {formatPeso(tx.amount, masked)}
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
                                onClick={() => handleDeleteTx(tx)}
                              >
                                Confirm Delete
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => setConfirmDeleteId(null)}>
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <>
                              {tx.source === 'manual' && (
                                <Button variant="outline" size="sm" className="flex-1" onClick={() => openEditTx(tx)}>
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

              <DataPagination pagination={logsPagination} itemLabel="logs" />
            </>
          )}
        </CardContent>
      </Card>

      {/* ─── PASSBOOK DIALOG / MOBILE BOTTOM SHEET ───────────────────────── */}
      <Dialog open={Boolean(passbookAccount)} onOpenChange={(open) => !open && setPassbookAccId(null)}>
        <DialogContent className="sm:max-w-3xl">
          {passbookAccount && (() => {
            const brand = resolveBankBrand(passbookAccount);
            const accountPendingRequests = pendingFundRequests.filter(
              (r) =>
                String(r.fromAccountId) === String(passbookAccount.id) ||
                String(r.toAccountId) === String(passbookAccount.id)
            );
            return (
              <>
                <DialogHeader>
                  <div className="flex items-center gap-3">
                    <BankMark brand={brand} />
                    <div className="min-w-0">
                      <DialogTitle className="truncate">{passbookAccount.name}</DialogTitle>
                      <DialogDescription>
                        {brand.fullName} · Available Balance{' '}
                        <span className="font-mono font-semibold text-foreground">
                          {formatPeso(passbookAccount.balance, masked)}
                        </span>
                      </DialogDescription>
                    </div>
                  </div>
                </DialogHeader>

                <div className="space-y-4">
                  {/* Primary Contextual Actions (Context-Locked to This Account) */}
                  {canWrite && !readOnly && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            const targetId = passbookAccount.id;
                            setPassbookAccId(null);
                            openMoveSheet(FUND_REQUEST_TYPES.WITHDRAW, targetId);
                          }}
                          className="inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors active:scale-[0.98] cursor-pointer"
                        >
                          <ArrowUpRight className="h-4 w-4" />
                          <span>Withdraw</span>
                        </button>
                        <button
                          type="button"
                          disabled={accounts.length < 2}
                          onClick={() => {
                            const targetId = passbookAccount.id;
                            setPassbookAccId(null);
                            openMoveSheet(FUND_REQUEST_TYPES.TRANSFER, targetId);
                          }}
                          className="inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold transition-colors active:scale-[0.98] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <ArrowDownUp className="h-4 w-4" />
                          <span>Transfer</span>
                        </button>
                      </div>

                      {accountPendingRequests.length > 0 && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
                          <span className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-medium min-w-0 truncate">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              {accountPendingRequests.length} pending{' '}
                              {accountPendingRequests.length === 1 ? 'request' : 'requests'} awaiting approval
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const firstId = accountPendingRequests[0].id;
                              setPassbookAccId(null);
                              setActiveTrailRequestId(firstId);
                            }}
                            className="inline-flex items-center gap-0.5 font-semibold text-amber-800 dark:text-amber-200 hover:underline shrink-0 cursor-pointer"
                          >
                            <span>View Trail</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Passbook Filter & Secondary Manual Ledger Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/75">
                    <Tabs value={passbookFlow} onValueChange={setPassbookFlow}>
                      <TabsList>
                        <TabsTrigger value="all">All</TabsTrigger>
                        <TabsTrigger value="in">Money In</TabsTrigger>
                        <TabsTrigger value="out">Money Out</TabsTrigger>
                      </TabsList>
                    </Tabs>

                    <div className="flex items-center gap-1.5">
                      {canWrite && !readOnly && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openQuickLogger('credit', passbookAccount.id)}
                            className="h-9 md:h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                          >
                            + Log In
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openQuickLogger('debit', passbookAccount.id)}
                            className="h-9 md:h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                          >
                            - Log Out
                          </Button>
                        </>
                      )}
                      <PageSizeSelect
                        pageSize={passbookPagination.pageSize}
                        onPageSizeChange={passbookPagination.setPageSize}
                        label="Show"
                      />
                    </div>
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={passbookSearch}
                      onChange={(e) => setPassbookSearch(e.target.value)}
                      placeholder="Search passbook entries..."
                      className="pl-9"
                    />
                  </div>

                  {passbookEntries.length === 0 ? (
                    <div className="py-10 text-center text-xs text-muted-foreground">
                      No passbook entries recorded for this account yet.
                    </div>
                  ) : (
                    <>
                      <div className="hidden md:block">
                        <TableActiveControlsBar table={passbookTable} className="rounded-t-lg border-x border-t" />
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableDragHead />
                              {passbookColumns.map((col) => (
                                <SortableFilterableHead key={col.key} col={col} table={passbookTable} />
                              ))}
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {passbookPagination.visibleItems.length === 0 ? (
                              <TableRow>
                                <TableCell
                                  colSpan={passbookColumns.length + 1}
                                  className="py-8 text-center text-xs text-muted-foreground"
                                >
                                  No passbook entries match the active column filters.{' '}
                                  <button
                                    type="button"
                                    onClick={passbookTable.clearAllFilters}
                                    className="text-primary font-medium hover:underline cursor-pointer"
                                  >
                                    Clear column filters
                                  </button>
                                </TableCell>
                              </TableRow>
                            ) : (
                              passbookPagination.visibleItems.map((tx, idx) => {
                                const absIdx =
                                  (passbookPagination.page - 1) * passbookPagination.pageSize + idx;
                                const drag = passbookTable.getRowDragProps(tx, absIdx);
                                return (
                                  <TableRow
                                    key={tx.id}
                                    {...drag.rowProps}
                                    className={getDragRowClassName(drag)}
                                  >
                                    <TableDragCell handleProps={drag.handleProps} />
                                    <TableCell className="font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                      {tx.date || '—'}
                                    </TableCell>
                                    <TableCell className="font-medium max-w-[240px] truncate">
                                      {tx.description || 'Untitled'}
                                    </TableCell>
                                    <TableCell
                                      className={cn(
                                        'text-right font-mono font-semibold tabular-nums whitespace-nowrap',
                                        tx.isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                                      )}
                                    >
                                      {tx.isCredit ? '+' : '-'}
                                      {formatPeso(tx.amount, masked)}
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                      {formatPeso(tx.balanceAfter, masked)}
                                    </TableCell>
                                  </TableRow>
                                );
                              })
                            )}
                          </TableBody>
                        </Table>
                      </div>

                      <div className="md:hidden divide-y divide-border">
                        {passbookPagination.visibleItems.map((tx) => (
                          <div key={tx.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium text-foreground truncate">
                                {tx.description || 'Untitled'}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {tx.date || '—'} · Bal {formatPeso(tx.balanceAfter, masked)}
                              </div>
                            </div>
                            <span
                              className={cn(
                                'font-mono text-sm font-semibold tabular-nums shrink-0',
                                tx.isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                              )}
                            >
                              {tx.isCredit ? '+' : '-'}
                              {formatPeso(tx.amount, masked)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <DataPagination pagination={passbookPagination} itemLabel="entries" />
                    </>
                  )}
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* ─── MONEY IN / MONEY OUT LOGGER DIALOG ─────────────────────────── */}
      <Dialog open={txDialogOpen} onOpenChange={setTxDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingTx ? 'Edit Transaction' : txForm.type === 'credit' ? 'Record Money In' : 'Record Money Out'}
            </DialogTitle>
            <DialogDescription>
              Updates the chosen bank balance and logs to your unified passbook.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveTx} className="space-y-4">
            <Tabs value={txForm.type} onValueChange={(v) => setTxForm((f) => ({ ...f, type: v }))}>
              <TabsList className="grid grid-cols-2 w-full">
                <TabsTrigger value="credit">Money In (Deposit)</TabsTrigger>
                <TabsTrigger value="debit">Money Out (Withdrawal)</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="space-y-1.5">
              <Label htmlFor="ad-acc">Account</Label>
              <NativeSelect
                id="ad-acc"
                value={txForm.accountId}
                onChange={(e) => setTxForm((f) => ({ ...f, accountId: e.target.value }))}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatPeso(a.balance, masked)})
                  </option>
                ))}
              </NativeSelect>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ad-amt">Amount (₱)</Label>
                <Input
                  id="ad-amt"
                  type="number"
                  step="any"
                  min="0"
                  value={txForm.amount}
                  onChange={(e) => setTxForm((f) => ({ ...f, amount: e.target.value }))}
                  placeholder="0"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ad-date">Date</Label>
                <Input
                  id="ad-date"
                  type="date"
                  value={txForm.date}
                  onChange={(e) => {
                    const v = e.target.value;
                    const day = Number(v.split('-')[2]) || 1;
                    setTxForm((f) => ({ ...f, date: v, period: day <= 15 ? '5th' : '20th' }));
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ad-desc">Description</Label>
              <Input
                id="ad-desc"
                value={txForm.description}
                onChange={(e) => setTxForm((f) => ({ ...f, description: e.target.value }))}
                placeholder={txForm.type === 'credit' ? 'e.g. Salary transfer, Dividend, Client payment' : 'e.g. Bills payment, Transfer out'}
                required
              />
            </div>

            {txForm.type === 'debit' && (
              <label className="flex items-center justify-between rounded-lg border border-border bg-secondary/35 px-3.5 py-2.5 text-sm cursor-pointer">
                <div>
                  <div className="font-medium text-foreground">Exclude from Monthly Budget</div>
                  <div className="text-xs text-muted-foreground">Adjust account balance only</div>
                </div>
                <Switch
                  checked={txForm.excludeFromBudget}
                  onCheckedChange={(v) => setTxForm((f) => ({ ...f, excludeFromBudget: v }))}
                />
              </label>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => setTxDialogOpen(false)} className="w-full sm:w-auto">
                Cancel
              </Button>
              <Button type="submit" className="w-full sm:w-auto">
                {editingTx ? 'Save Changes' : txForm.type === 'credit' ? 'Save Money In' : 'Save Money Out'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── CUSTOMIZE COLOR & LOGO MODAL ────────────────────────────────── */}
      <Dialog open={Boolean(customizingAcc)} onOpenChange={(open) => !open && setCustomizingAccId(null)}>
        <DialogContent>
          {customizingAcc && (
            <>
              <DialogHeader>
                <DialogTitle>Customize Account — {customizingAcc.name}</DialogTitle>
                <DialogDescription>
                  Pick a subtle brand accent color or upload a bank logo for your card.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleSaveAppearance} className="space-y-4">
                {/* Live Flat Card Preview */}
                <div className="rounded-xl border border-border bg-secondary/30 p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <BankMark
                      brand={{
                        ...resolveBankBrand(customizingAcc),
                        accent: customForm.accentColor,
                        logoUrl: customForm.logoUrl,
                        logoBg: customForm.logoBg,
                        logoFit: customForm.logoFit,
                      }}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-foreground truncate">{customizingAcc.name}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {customForm.subtitle || resolveBankBrand(customizingAcc).fullName}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-foreground tabular-nums shrink-0">
                    {formatPeso(customizingAcc.balance, masked)}
                  </span>
                </div>

                {/* Accent Swatches */}
                <div className="space-y-2">
                  <Label>Accent Color</Label>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_PRESETS.map((swatch) => (
                      <button
                        key={swatch.color}
                        type="button"
                        data-control="compact"
                        onClick={() => setCustomForm((f) => ({ ...f, accentColor: swatch.color }))}
                        title={swatch.label}
                        aria-label={swatch.label}
                        className={cn(
                          'h-8 w-8 rounded-lg border-2 transition-transform cursor-pointer',
                          customForm.accentColor === swatch.color
                            ? 'border-foreground scale-105'
                            : 'border-transparent'
                        )}
                        style={{ backgroundColor: swatch.color }}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom accent hex color"
                      value={customForm.accentColor || '#3b82f6'}
                      onChange={(e) => setCustomForm((f) => ({ ...f, accentColor: e.target.value }))}
                      className="h-8 w-10 rounded-md border border-input bg-background cursor-pointer p-0.5"
                    />
                  </div>
                </div>

                {/* Subtitle */}
                <div className="space-y-1.5">
                  <Label htmlFor="cust-sub">Bank / Institution Subtitle</Label>
                  <Input
                    id="cust-sub"
                    value={customForm.subtitle}
                    onChange={(e) => setCustomForm((f) => ({ ...f, subtitle: e.target.value }))}
                    placeholder="e.g. Security Bank PH, Maya Bank"
                  />
                </div>

                {/* Logo Upload / URL */}
                <div className="space-y-2">
                  <Label htmlFor="cust-logo-url">Bank Logo Image</Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoFileUpload}
                      className="hidden"
                    />
                    <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                      <Upload className="h-3.5 w-3.5" />
                      Upload Image
                    </Button>
                    {customForm.logoUrl && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setCustomForm((f) => ({ ...f, logoUrl: '' }))}
                      >
                        Remove Logo
                      </Button>
                    )}
                  </div>
                  <Input
                    id="cust-logo-url"
                    value={customForm.logoUrl.startsWith('data:image/') ? '' : customForm.logoUrl}
                    onChange={(e) => setCustomForm((f) => ({ ...f, logoUrl: e.target.value }))}
                    placeholder="Or paste https:// logo URL"
                  />
                </div>

                <DialogFooter>
                  <Button variant="ghost" onClick={handleResetAppearance} className="w-full sm:w-auto sm:mr-auto">
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Default
                  </Button>
                  <Button variant="outline" onClick={() => setCustomizingAccId(null)} className="w-full sm:w-auto">
                    Cancel
                  </Button>
                  <Button type="submit" className="w-full sm:w-auto">Save Appearance</Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ─── CANARY SECURITY DECOY MODAL ─────────────────────────────────── */}
      <Dialog open={canaryModalOpen} onOpenChange={setCanaryModalOpen}>
        <DialogContent>
          <DialogHeader>
            <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-400">
              <ShieldAlert className="h-5 w-5" />
              <DialogTitle>Hardware Key Verification Required</DialogTitle>
            </div>
            <DialogDescription>
              Access to BPI Executive Reserve ••9941 requires a registered FIDO2 hardware key. This access attempt has been logged in Security Center.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setCanaryModalOpen(false)} className="w-full sm:w-auto">Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── WITHDRAW / TRANSFER BOTTOM SHEET ────────────────────────────── */}
      <WithdrawTransferSheet
        open={moveSheetOpen}
        onOpenChange={setMoveSheetOpen}
        initialMode={moveSheetMode}
        initialAccountId={moveSheetAccountId}
        accounts={accounts}
        budgetData={budgetData}
        setBudgetData={setBudgetData}
        session={session}
        targetUserId={viewingUserId}
        fakeMode={masked}
        onSyncFundRequests={onSyncFundRequests}
      />

      {/* ─── REQUEST AUDIT TRAIL & ADMIN REVIEW BOTTOM SHEET ─────────────── */}
      <RequestTrailSheet
        request={activeTrailRequest}
        open={Boolean(activeTrailRequest)}
        onOpenChange={(open) => !open && setActiveTrailRequestId(null)}
        isAdmin={isAdmin}
        session={session}
        activeViewingUserId={viewingUserId}
        accounts={accounts}
        setAccounts={setAccounts}
        budgetData={budgetData}
        setBudgetData={setBudgetData}
        fakeMode={masked}
        onSyncFundRequests={onSyncFundRequests}
      />
    </div>
  );
}
