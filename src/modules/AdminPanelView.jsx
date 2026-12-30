import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Cpu,
  CreditCard,
  Database,
  FileCode2,
  GitBranch,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  Lock,
  Mail,
  Network,
  Palette,
  Pencil,
  Play,
  Radio,
  Receipt,
  RefreshCw,
  Scale,
  Search,
  Server,
  Settings,
  Shield,
  Target,
  Terminal,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/supabaseClient';
import {
  ADMIN_ONLY_MODULES,
  ADMIN_RESTRICTED_FEATURE_MODULES,
  getDefaultModuleAccess,
} from '@/config/modulePermissions';
import { cn, formatPeso } from '@/lib/utils';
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
  EmptyState,
} from '@/components/ui/primitives';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { DataPagination, PageSizeSelect } from '@/components/ui/data-pagination';

const DIAGNOSTIC_MODULES = [
  { id: 'dashboard', label: 'Dashboard Module', group: 'Finance', icon: LayoutDashboard },
  { id: 'account-dashboard', label: 'Account Dashboard', group: 'Finance', icon: Wallet },
  { id: 'approvals', label: 'Approvals Queue', group: 'Finance', icon: CheckCircle2 },
  { id: 'monthly', label: 'Monthly Budget', group: 'Finance', icon: Calendar },
  { id: 'history', label: 'Budget History', group: 'Finance', icon: Clock },
  { id: 'accounts', label: 'Accounts Ledger', group: 'Finance', icon: Landmark },
  { id: 'reconcile', label: 'Reconcile & Audit', group: 'Finance', icon: Scale },
  { id: 'transactions', label: 'Transactions Engine', group: 'Finance', icon: Receipt },
  { id: 'investments', label: 'Investments Module', group: 'Finance', icon: TrendingUp },
  { id: 'pru-funds', label: 'Pru Life Funds', group: 'Finance', icon: Shield },
  { id: 'debts', label: 'Debt & Credit Cards', group: 'Finance', icon: CreditCard },
  { id: 'credits', label: 'Credits Receivable', group: 'Finance', icon: Users },
  { id: 'receivables', label: 'Receivables & Payouts', group: 'Finance', icon: Coins },
  { id: 'major', label: 'Major Goals', group: 'Finance', icon: Target },
  { id: 'calendar', label: 'Calendar Bills', group: 'Finance', icon: Calendar },
  { id: 'graph', label: 'Financial Graph', group: 'Finance', icon: Network },
  { id: 'security', label: 'Cyber Security', group: 'System', icon: Shield },
  { id: 'pullboard', label: 'Pullboard Harness', group: 'System', icon: Layers },
  { id: 'ux-advisor', label: 'UX/UI Design Agent', group: 'System', icon: Palette },
  { id: 'resources', label: 'CPU & RAM Monitor', group: 'System', icon: Cpu },
  { id: 'second-brain', label: 'AI Second Brain', group: 'System', icon: GitBranch },
  { id: 'ai-office', label: 'AI Office HQ', group: 'System', icon: Server },
  { id: 'code-sentinel', label: 'Code Sentinel', group: 'System', icon: Terminal },
  { id: 'raw', label: 'Raw Parser Module', group: 'System', icon: FileCode2 },
  { id: 'mcp', label: 'MCP Tools Schema', group: 'System', icon: Bot },
  { id: 'scheduler', label: 'Email Center', group: 'System', icon: Mail },
];

const PERMISSION_MODULES = [
  { id: 'dashboard', label: 'Dashboard', group: 'Finance', icon: LayoutDashboard },
  { id: 'account-dashboard', label: 'Account Dashboard', group: 'Finance', icon: Wallet },
  { id: 'approvals', label: 'Approvals Queue', group: 'Finance', icon: CheckCircle2 },
  { id: 'budget', label: 'Monthly Budget', group: 'Finance', icon: Calendar },
  { id: 'history', label: 'History Logs', group: 'Finance', icon: Clock },
  { id: 'accounts', label: 'Accounts', group: 'Finance', icon: Landmark },
  { id: 'reconcile', label: 'Reconcile & Audit', group: 'Finance', icon: Scale },
  { id: 'transactions', label: 'Transactions', group: 'Finance', icon: Receipt },
  { id: 'investments', label: 'Investments', group: 'Finance', icon: TrendingUp },
  { id: 'pru-funds', label: 'Pru Life Funds', group: 'Finance', icon: Shield },
  { id: 'debts', label: 'Debt Manager', group: 'Finance', icon: CreditCard },
  { id: 'credits', label: 'Credits', group: 'Finance', icon: Users },
  { id: 'receivables', label: 'Receivables & Payouts', group: 'Finance', icon: Coins },
  { id: 'expenses', label: 'Major Goals', group: 'Finance', icon: Target },
  { id: 'calendar', label: 'Calendar Bills', group: 'Finance', icon: Calendar },
  { id: 'graph', label: 'Financial Graph', group: 'Finance', icon: Network },
  { id: 'reports', label: 'Reports', group: 'Finance', icon: BarChart3 },
  { id: 'scheduler', label: 'Email Center', group: 'Finance', icon: Mail },
  { id: 'security', label: 'Cyber Security', group: 'System', icon: Shield },
  { id: 'pullboard', label: 'Pullboard (Specs)', group: 'System', icon: Layers },
  { id: 'ux-advisor', label: 'UX/UI Agent', group: 'System', icon: Palette },
  { id: 'resources', label: 'CPU & RAM Monitor', group: 'System', icon: Cpu },
  { id: 'second-brain', label: 'AI Second Brain', group: 'System', icon: GitBranch },
  { id: 'ai-office', label: 'AI Office HQ', group: 'System', icon: Server },
  { id: 'code-sentinel', label: 'Code Sentinel', group: 'System', icon: Terminal },
  { id: 'env-hub', label: 'Environment Hub', group: 'System', icon: Lock },
  { id: 'admin', label: 'Admin Panel', group: 'System', icon: Settings },
];

const ROLES = ['admin', 'user', 'viewer', 'guest'];

function formatTimestamp(dateStr) {
  if (!dateStr) return 'Never';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInitials(user) {
  const raw = (user.fullName || user.user_metadata?.full_name || user.email || 'U').trim();
  const parts = raw.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return raw.slice(0, 2).toUpperCase();
}

function accessLevelTone(level) {
  if (level === 'none') return 'text-rose-600 dark:text-rose-400';
  if (level === 'read') return 'text-amber-600 dark:text-amber-400';
  if (level === 'write') return 'text-sky-600 dark:text-sky-400';
  return 'text-emerald-600 dark:text-emerald-400';
}

export default function AdminPanelView({
  users = [],
  adminConfigured = false,
  fetchUsers = async () => {},
  fakeMode = false,
}) {
  const [activeTab, setActiveTab] = useState('users');

  // Realtime telemetry state
  const [events, setEvents] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [latency, setLatency] = useState(null);
  const [refreshingTelemetry, setRefreshingTelemetry] = useState(false);
  const [mutationCount, setMutationCount] = useState(0);
  const [globalStats, setGlobalStats] = useState({
    totalProfiles: 0,
    totalFinancialVolume: 0,
    totalAccounts: 0,
    totalDebts: 0,
    totalCredits: 0,
    avgProfileKb: '0.0',
  });

  // Directory & action states
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [actionLoading, setActionLoading] = useState(false);

  // Dialogs
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [deleteTargetUser, setDeleteTargetUser] = useState(null);
  const [targetUser, setTargetUser] = useState(null);

  // Forms
  const [addForm, setAddForm] = useState({ fullName: '', email: '', password: '' });
  const [editForm, setEditForm] = useState({ fullName: '', email: '', role: 'user', password: '' });
  const [resetPwd, setResetPwd] = useState('');

  // Permissions state
  const [rolePermissionsList, setRolePermissionsList] = useState([]);
  const [loadingPermissions, setLoadingPermissions] = useState(false);
  const [permFilter, setPermFilter] = useState('all');
  const [permSearch, setPermSearch] = useState('');

  // Diagnostics state
  const [testResults, setTestResults] = useState({});
  const [testingModule, setTestingModule] = useState(null);
  const [testLogs, setTestLogs] = useState([]);
  const [loadingTestLogs, setLoadingTestLogs] = useState(false);
  const [selectedLogId, setSelectedLogId] = useState(null);
  const [diagGroupFilter, setDiagGroupFilter] = useState('all');

  const fetchSnapshot = async () => {
    if (!isSupabaseConfigured || !supabase) return;
    setRefreshingTelemetry(true);
    try {
      const startTime = performance.now();
      const { data } = await supabase
        .from('user_profiles')
        .select('user_id, budget_data, accounts, credits, debts, updated_at');
      const endTime = performance.now();
      setLatency(Math.round(endTime - startTime));

      if (data) {
        let totalVolume = 0;
        let accCount = 0;
        let debtCount = 0;
        let creditCount = 0;
        let totalBytes = 0;

        data.forEach((row) => {
          totalBytes += JSON.stringify(row).length;
          const accs = Array.isArray(row.accounts) ? row.accounts : [];
          accCount += accs.length;
          totalVolume += accs.reduce((s, a) => s + (Number(a.balance) || 0), 0);
          debtCount += Array.isArray(row.debts) ? row.debts.length : 0;
          creditCount += Array.isArray(row.credits) ? row.credits.length : 0;
        });

        setGlobalStats({
          totalProfiles: data.length,
          totalFinancialVolume: totalVolume,
          totalAccounts: accCount,
          totalDebts: debtCount,
          totalCredits: creditCount,
          avgProfileKb: data.length > 0 ? (totalBytes / data.length / 1024).toFixed(1) : '0.0',
        });
      }
    } catch (err) {
      console.warn('[Admin Telemetry] Error fetching snapshot:', err);
    } finally {
      setRefreshingTelemetry(false);
    }
  };

  const fetchTestLogs = async () => {
    setLoadingTestLogs(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch('/api/admin-tests', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (data.logs) setTestLogs(data.logs);
    } catch (err) {
      console.error('Error fetching test logs:', err);
    } finally {
      setLoadingTestLogs(false);
    }
  };

  const fetchRolePermissions = async () => {
    setLoadingPermissions(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch('/api/admin/permissions', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (data.permissions) setRolePermissionsList(data.permissions);
    } catch (err) {
      console.error('Error fetching permissions:', err);
    } finally {
      setLoadingPermissions(false);
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    fetchSnapshot();

    const runInit = async () => {
      setLoading(true);
      try {
        await Promise.all([fetchUsers(), fetchTestLogs(), fetchRolePermissions()]);
      } catch (err) {
        console.error('Error initializing Admin panel:', err);
      } finally {
        setLoading(false);
      }
    };
    runInit();

    const channel = supabase
      .channel('supabase-live-analytics')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_profiles' },
        (payload) => {
          const newEvt = {
            id: `${Date.now()}-${Math.random()}`,
            table: 'user_profiles',
            eventType: payload.eventType,
            userId: payload.new?.user_id || payload.old?.user_id || 'Unknown',
            time: new Date().toLocaleTimeString(),
          };
          setMutationCount((c) => c + 1);
          setEvents((prev) => [newEvt, ...prev.slice(0, 19)]);
          fetchSnapshot();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_roles' },
        (payload) => {
          const newEvt = {
            id: `${Date.now()}-${Math.random()}`,
            table: 'user_roles',
            eventType: payload.eventType,
            userId: payload.new?.user_id || payload.old?.user_id || 'Unknown',
            time: new Date().toLocaleTimeString(),
          };
          setMutationCount((c) => c + 1);
          setEvents((prev) => [newEvt, ...prev.slice(0, 19)]);
        }
      )
      .subscribe((status) => {
        setIsConnected(status === 'SUBSCRIBED');
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Handlers
  const handleUpdateUserRole = async (userId, newRole) => {
    setActionLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/admin/roles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ userId, role: newRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update user role');
      toast.success(`Role updated to ${newRole}`);
      fetchUsers();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleUserStatus = async (user) => {
    setActionLoading(true);
    try {
      const newActive = user.isActive === false;
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/admin/roles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ userId: user.id, role: user.role || 'user', isActive: newActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update user status');
      toast.success(`${user.email} is now ${newActive ? 'Active' : 'Inactive'}`);
      fetchUsers();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    if (!addForm.email || !addForm.password) return;
    setActionLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          email: addForm.email.trim(),
          password: addForm.password,
          fullName: addForm.fullName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create user');
      toast.success(`Created account for ${addForm.email.trim()}`);
      setAddForm({ fullName: '', email: '', password: '' });
      setShowAddModal(false);
      fetchUsers();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleEditUser = async (e) => {
    e.preventDefault();
    if (!targetUser) return;
    setActionLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`/api/admin/users?id=${targetUser.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          fullName: editForm.fullName.trim(),
          email: editForm.email.trim(),
          role: editForm.role,
          password: editForm.password || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update user');
      toast.success(`Updated ${editForm.email.trim() || targetUser.email}`);
      setShowEditModal(false);
      setTargetUser(null);
      fetchUsers();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetPwd = async (e) => {
    e.preventDefault();
    if (!targetUser || !resetPwd) return;
    setActionLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`/api/admin/users?id=${targetUser.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ password: resetPwd }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');
      toast.success(`Password updated for ${targetUser.email}`);
      setResetPwd('');
      setTargetUser(null);
      setShowPwdModal(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteTargetUser) return;
    setActionLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`/api/admin/users?id=${deleteTargetUser.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete user');
      toast.success(`Deleted ${deleteTargetUser.email}`);
      setDeleteTargetUser(null);
      fetchUsers();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdatePermission = async (roleName, moduleName, newAccessLevel) => {
    setLoadingPermissions(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/admin/permissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ role: roleName, moduleName, accessLevel: newAccessLevel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update permission');
      setRolePermissionsList((prev) => {
        const idx = prev.findIndex((p) => p.role === roleName && p.module_name === moduleName);
        if (idx > -1) {
          const next = [...prev];
          next[idx] = data.permission;
          return next;
        }
        return [...prev, data.permission];
      });
      toast.success(`Set ${roleName} access for ${moduleName} to ${newAccessLevel}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingPermissions(false);
    }
  };

  const handleEnforceAdminOnlyDefaults = async () => {
    setLoadingPermissions(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const nonAdminRoles = ['user', 'viewer', 'guest'];
      const pairs = ADMIN_RESTRICTED_FEATURE_MODULES.flatMap((mod) =>
        nonAdminRoles.map((r) => ({ mod, r }))
      );
      const updatedRows = await Promise.all(
        pairs.map(async ({ mod, r }) => {
          const res = await fetch('/api/admin/permissions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({ role: r, moduleName: mod, accessLevel: 'none' }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || `Failed to lock ${mod} for ${r}`);
          return data.permission;
        })
      );
      setRolePermissionsList((prev) => {
        const next = [...prev];
        updatedRows.forEach((row) => {
          const idx = next.findIndex((p) => p.role === row.role && p.module_name === row.module_name);
          if (idx > -1) next[idx] = row;
          else next.push(row);
        });
        return next;
      });
      toast.success('Enforced Admin-Only access across restricted system modules');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingPermissions(false);
    }
  };

  const runTest = async (moduleName) => {
    setTestingModule(moduleName);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('No active session.');
      const res = await fetch('/api/admin-tests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ module: moduleName }),
      });
      const data = await res.json();
      if (data.success) {
        setTestResults((prev) => ({ ...prev, ...data.results }));
        toast.success(
          moduleName === 'all' ? 'Completed full system diagnostics' : `Diagnostics passed for ${moduleName}`
        );
        fetchTestLogs();
      } else {
        toast.error(data.error || 'Failed to run diagnostics');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setTestingModule(null);
    }
  };

  const getCellPermission = (roleName, moduleName) => {
    const entry = rolePermissionsList.find(
      (p) => p.role === roleName && p.module_name === moduleName
    );
    if (entry) return entry.access_level;
    return getDefaultModuleAccess(roleName, moduleName);
  };

  // Filtered lists & pagination
  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (users || []).filter((u) => {
      const roleVal = (u.role || 'user').toLowerCase();
      if (roleFilter !== 'all' && roleVal !== roleFilter) return false;
      if (!term) return true;
      const emailMatch = (u.email || '').toLowerCase().includes(term);
      const nameMatch = (u.fullName || u.user_metadata?.full_name || '').toLowerCase().includes(term);
      return emailMatch || nameMatch;
    });
  }, [users, search, roleFilter]);

  const usersPagination = usePaginatedList(filteredUsers, {
    defaultPageSize: 20,
    resetKey: `${search}|${roleFilter}`,
  });

  const filteredPermissions = useMemo(() => {
    const term = permSearch.trim().toLowerCase();
    return PERMISSION_MODULES.filter((m) => {
      if (permFilter !== 'all' && m.group.toLowerCase() !== permFilter) return false;
      if (!term) return true;
      return m.label.toLowerCase().includes(term) || m.id.toLowerCase().includes(term);
    });
  }, [permFilter, permSearch]);

  const filteredDiagnostics = useMemo(() => {
    return DIAGNOSTIC_MODULES.filter(
      (m) => diagGroupFilter === 'all' || m.group.toLowerCase() === diagGroupFilter
    );
  }, [diagGroupFilter]);

  const diagSummary = useMemo(() => {
    let passed = 0;
    let failed = 0;
    DIAGNOSTIC_MODULES.forEach((m) => {
      const st = testResults[m.id]?.status;
      if (st === 'success') passed += 1;
      else if (st === 'failure') failed += 1;
    });
    return {
      total: DIAGNOSTIC_MODULES.length,
      passed,
      failed,
      untested: DIAGNOSTIC_MODULES.length - passed - failed,
    };
  }, [testResults]);

  const activeUsersCount = useMemo(
    () => (users || []).filter((u) => u.isActive !== false).length,
    [users]
  );

  if (!isSupabaseConfigured) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Admin Console</CardTitle>
          <CardDescription>
            User directory, permissions, and realtime telemetry require a connected Supabase backend.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              Admin features are disabled in Local Demo Mode. Configure your Supabase credentials in{' '}
              <code className="font-mono text-xs px-1 py-0.5 rounded bg-background/60">.env</code> to enable user administration and database telemetry.
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* ─── HEADER ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
            Admin Console
          </h2>
          <p className="text-xs md:text-sm text-muted-foreground">
            User directory, role access control, realtime PostgreSQL telemetry, and module diagnostics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 h-9 md:h-8 text-xs text-muted-foreground">
            <span
              className={cn(
                'h-2 w-2 rounded-full shrink-0',
                isConnected ? 'bg-emerald-500' : 'bg-amber-500'
              )}
              aria-hidden="true"
            />
            <span className="font-medium text-foreground whitespace-nowrap">
              {isConnected ? 'Realtime Subscribed' : 'Polling Active'}
            </span>
            <span aria-hidden="true" className="text-border">·</span>
            <span className="font-mono tabular-nums whitespace-nowrap">
              {latency !== null ? `${latency} ms` : '—'}
            </span>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchSnapshot}
            disabled={refreshingTelemetry}
            className="whitespace-nowrap shrink-0"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', refreshingTelemetry && 'animate-spin')} />
            Refresh
          </Button>

          <Button
            size="sm"
            onClick={() => setShowAddModal(true)}
            disabled={!adminConfigured}
            className="whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add User
          </Button>
        </div>
      </div>

      {/* ─── SERVICE ROLE WARNING ────────────────────────────────────────── */}
      {!adminConfigured && !loading && (
        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-4 text-xs md:text-sm text-amber-900 dark:text-amber-200 space-y-2">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            Supabase Service Role Key Required
          </div>
          <p className="text-xs text-amber-800/90 dark:text-amber-300/90">
            Configure your backend environment with a service role key to enable full user directory and role administration:
          </p>
          <pre className="rounded-md border border-border bg-card px-3 py-2 font-mono text-xs text-foreground overflow-x-auto">
            SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here
          </pre>
        </div>
      )}

      {/* ─── UNIFIED TELEMETRY & DIRECTORY KPI STRIP ─────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="font-medium">Registered Users</span>
              <Users className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl md:text-2xl font-bold font-mono tabular-nums text-foreground">
                {users.length}
              </span>
              <span
                className={cn(
                  'text-xs font-medium',
                  adminConfigured
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                )}
              >
                {adminConfigured ? 'Service active' : 'Key missing'}
              </span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground font-mono tabular-nums">
              {activeUsersCount} active · {globalStats.totalProfiles} synced profiles
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="font-medium">Global Synced Balance</span>
              <Database className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" />
            </div>
            <div className="mt-1.5 text-xl md:text-2xl font-bold font-mono tabular-nums text-foreground">
              {formatPeso(globalStats.totalFinancialVolume, fakeMode)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground font-mono tabular-nums">
              {globalStats.totalAccounts} accounts · {globalStats.totalDebts} debts
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="font-medium">API Latency</span>
              <Activity className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl md:text-2xl font-bold font-mono tabular-nums text-foreground">
                {latency !== null ? `${latency} ms` : '—'}
              </span>
              {latency !== null && (
                <span
                  className={cn(
                    'text-xs font-medium',
                    latency < 200
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  )}
                >
                  {latency < 200 ? 'Nominal' : 'Elevated'}
                </span>
              )}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              PostgreSQL direct connection
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="font-medium">Realtime Mutations</span>
              <Radio className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl md:text-2xl font-bold font-mono tabular-nums text-foreground">
                {mutationCount}
              </span>
              <span className="text-xs text-muted-foreground">events</span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground font-mono tabular-nums">
              {globalStats.avgProfileKb} kB avg payload/user
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ─── WORKSPACE TABS ──────────────────────────────────────────────── */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="overflow-x-auto pb-0.5">
          <TabsList className="inline-flex w-full sm:w-auto">
            <TabsTrigger value="users" className="gap-1.5 whitespace-nowrap">
              <Users className="h-3.5 w-3.5" />
              Users
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                ({users.length})
              </span>
            </TabsTrigger>
            <TabsTrigger value="permissions" className="gap-1.5 whitespace-nowrap">
              <Lock className="h-3.5 w-3.5" />
              Permissions
            </TabsTrigger>
            <TabsTrigger value="diagnostics" className="gap-1.5 whitespace-nowrap">
              <Shield className="h-3.5 w-3.5" />
              Diagnostics
            </TabsTrigger>
            <TabsTrigger value="realtime" className="gap-1.5 whitespace-nowrap">
              <Terminal className="h-3.5 w-3.5" />
              Realtime Feed
              {events.length > 0 && (
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  ({events.length})
                </span>
              )}
            </TabsTrigger>
          </TabsList>
        </div>

        {/* ═══ TAB 1: USER DIRECTORY ═══════════════════════════════════════ */}
        <TabsContent value="users">
          <Card>
            <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between space-y-0 pb-4">
              <div>
                <CardTitle>User Directory</CardTitle>
                <CardDescription>
                  Manage registered accounts, system roles, activation states, and credentials.
                </CardDescription>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name or email..."
                    className="pl-8 sm:w-56"
                    disabled={!adminConfigured}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <NativeSelect
                    aria-label="Filter by role"
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    className="w-full sm:w-28"
                    disabled={!adminConfigured}
                  >
                    <option value="all">All Roles</option>
                    <option value="admin">Admin</option>
                    <option value="user">User</option>
                    <option value="viewer">Viewer</option>
                    <option value="guest">Guest</option>
                  </NativeSelect>
                  <PageSizeSelect
                    pageSize={usersPagination.pageSize}
                    onPageSizeChange={usersPagination.setPageSize}
                    options={usersPagination.pageSizeOptions}
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent>
              {loading ? (
                <div className="space-y-2.5 py-2">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-12 rounded-lg bg-secondary/50 animate-pulse"
                    />
                  ))}
                </div>
              ) : !adminConfigured ? (
                <EmptyState
                  icon={Shield}
                  title="Service role key not configured"
                  description="Add SUPABASE_SERVICE_ROLE_KEY to your environment to load and manage system users."
                />
              ) : filteredUsers.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title={users.length === 0 ? 'No users found' : 'No matching users'}
                  description={
                    users.length === 0
                      ? 'Create the first user account to grant access to the workspace.'
                      : 'Try clearing your search query or switching the role filter.'
                  }
                  action={
                    users.length === 0 && (
                      <Button size="sm" onClick={() => setShowAddModal(true)}>
                        <UserPlus className="h-4 w-4" />
                        Add User
                      </Button>
                    )
                  }
                />
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>User</TableHead>
                          <TableHead className="w-36">Role</TableHead>
                          <TableHead className="w-28">Status</TableHead>
                          <TableHead>Created</TableHead>
                          <TableHead>Last Sign In</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {usersPagination.visibleItems.map((user) => {
                          const fullName = user.fullName || user.user_metadata?.full_name || '';
                          const userPic = user.user_metadata?.avatar_url || user.avatarUrl;
                          const isUserActive = user.isActive !== false;
                          return (
                            <TableRow key={user.id}>
                              <TableCell>
                                <div className="flex items-center gap-3 min-w-0">
                                  {userPic ? (
                                    <img
                                      src={userPic}
                                      alt={fullName || user.email || 'User avatar'}
                                      referrerPolicy="no-referrer"
                                      className="h-8 w-8 rounded-full object-cover border border-border shrink-0"
                                    />
                                  ) : (
                                    <div className="h-8 w-8 rounded-full bg-secondary border border-border flex items-center justify-center text-xs font-semibold text-foreground shrink-0">
                                      {getInitials(user)}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <div className="text-sm font-medium text-foreground truncate">
                                      {fullName || 'Unnamed User'}
                                    </div>
                                    <div className="text-xs text-muted-foreground truncate">
                                      {user.email}
                                    </div>
                                  </div>
                                </div>
                              </TableCell>

                              <TableCell>
                                <NativeSelect
                                  aria-label={`Role for ${user.email}`}
                                  value={user.role || 'user'}
                                  onChange={(e) => handleUpdateUserRole(user.id, e.target.value)}
                                  disabled={actionLoading}
                                  className="h-8 text-xs font-medium w-28"
                                >
                                  <option value="admin">Admin</option>
                                  <option value="user">User</option>
                                  <option value="viewer">Viewer</option>
                                  <option value="guest">Guest</option>
                                </NativeSelect>
                              </TableCell>

                              <TableCell>
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  disabled={actionLoading}
                                  onClick={() => handleToggleUserStatus(user)}
                                  title="Toggle user activation status"
                                  className={cn(
                                    'px-2 font-medium',
                                    isUserActive
                                      ? 'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400'
                                      : 'text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 dark:text-rose-400'
                                  )}
                                >
                                  {isUserActive ? (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  ) : (
                                    <XCircle className="h-3.5 w-3.5" />
                                  )}
                                  {isUserActive ? 'Active' : 'Inactive'}
                                </Button>
                              </TableCell>

                              <TableCell className="font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                {formatTimestamp(user.created_at)}
                              </TableCell>

                              <TableCell className="font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                {formatTimestamp(user.last_sign_in_at)}
                              </TableCell>

                              <TableCell className="text-right">
                                <div className="inline-flex items-center justify-end gap-1">
                                  <Button
                                    variant="outline"
                                    size="xs"
                                    disabled={actionLoading}
                                    onClick={() => {
                                      setTargetUser(user);
                                      setEditForm({
                                        fullName: user.fullName || user.user_metadata?.full_name || '',
                                        email: user.email || '',
                                        role: user.role || user.user_metadata?.role || 'user',
                                        password: '',
                                      });
                                      setShowEditModal(true);
                                    }}
                                  >
                                    <Pencil className="h-3 w-3" />
                                    Edit
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="xs"
                                    disabled={actionLoading}
                                    onClick={() => {
                                      setTargetUser(user);
                                      setResetPwd('');
                                      setShowPwdModal(true);
                                    }}
                                  >
                                    <KeyRound className="h-3 w-3" />
                                    Password
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="iconSm"
                                    disabled={actionLoading}
                                    onClick={() => setDeleteTargetUser(user)}
                                    aria-label={`Delete ${user.email}`}
                                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Mobile Card List */}
                  <div className="md:hidden divide-y divide-border">
                    {usersPagination.visibleItems.map((user) => {
                      const fullName = user.fullName || user.user_metadata?.full_name || '';
                      const userPic = user.user_metadata?.avatar_url || user.avatarUrl;
                      const isUserActive = user.isActive !== false;
                      return (
                        <div key={user.id} className="py-3.5 first:pt-0 last:pb-0 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {userPic ? (
                                <img
                                  src={userPic}
                                  alt={fullName || user.email || 'User avatar'}
                                  referrerPolicy="no-referrer"
                                  className="h-9 w-9 rounded-full object-cover border border-border shrink-0"
                                />
                              ) : (
                                <div className="h-9 w-9 rounded-full bg-secondary border border-border flex items-center justify-center text-xs font-semibold text-foreground shrink-0">
                                  {getInitials(user)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-foreground truncate">
                                  {fullName || 'Unnamed User'}
                                </div>
                                <div className="text-xs text-muted-foreground truncate">
                                  {user.email}
                                </div>
                              </div>
                            </div>

                            <Button
                              variant="ghost"
                              size="xs"
                              disabled={actionLoading}
                              onClick={() => handleToggleUserStatus(user)}
                              className={cn(
                                'shrink-0',
                                isUserActive
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              )}
                            >
                              {isUserActive ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5" />
                              )}
                              {isUserActive ? 'Active' : 'Inactive'}
                            </Button>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span>Last sign in: {formatTimestamp(user.last_sign_in_at)}</span>
                            <NativeSelect
                              aria-label={`Role for ${user.email}`}
                              value={user.role || 'user'}
                              onChange={(e) => handleUpdateUserRole(user.id, e.target.value)}
                              disabled={actionLoading}
                              className="h-9 text-xs font-medium w-28"
                            >
                              <option value="admin">Admin</option>
                              <option value="user">User</option>
                              <option value="viewer">Viewer</option>
                              <option value="guest">Guest</option>
                            </NativeSelect>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={actionLoading}
                              onClick={() => {
                                setTargetUser(user);
                                setEditForm({
                                  fullName: user.fullName || user.user_metadata?.full_name || '',
                                  email: user.email || '',
                                  role: user.role || user.user_metadata?.role || 'user',
                                  password: '',
                                });
                                setShowEditModal(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={actionLoading}
                              onClick={() => {
                                setTargetUser(user);
                                setResetPwd('');
                                setShowPwdModal(true);
                              }}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Pwd
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              disabled={actionLoading}
                              onClick={() => setDeleteTargetUser(user)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <DataPagination pagination={usersPagination} itemLabel="users" />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ TAB 2: ROLE PERMISSIONS MATRIX ══════════════════════════════ */}
        <TabsContent value="permissions">
          <Card>
            <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between space-y-0 pb-4">
              <div>
                <CardTitle>Role Permissions Matrix</CardTitle>
                <CardDescription>
                  Configure module access levels per role. Changes persist immediately.
                </CardDescription>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={permSearch}
                    onChange={(e) => setPermSearch(e.target.value)}
                    placeholder="Filter modules..."
                    className="pl-8 sm:w-48"
                  />
                </div>
                <NativeSelect
                  aria-label="Filter module category"
                  value={permFilter}
                  onChange={(e) => setPermFilter(e.target.value)}
                  className="sm:w-32"
                >
                  <option value="all">All Modules</option>
                  <option value="finance">Finance</option>
                  <option value="system">System</option>
                </NativeSelect>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleEnforceAdminOnlyDefaults}
                  disabled={loadingPermissions}
                  className="border-amber-500/40 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300 whitespace-nowrap shrink-0"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {loadingPermissions ? 'Saving...' : 'Enforce Admin Defaults'}
                </Button>
              </div>
            </CardHeader>

            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[200px]">Module</TableHead>
                      {ROLES.map((r) => (
                        <TableHead key={r} className="text-center capitalize min-w-[125px]">
                          {r}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPermissions.map((mod) => {
                      const ModIcon = mod.icon;
                      const isAdminDefault = ADMIN_ONLY_MODULES.has(mod.id);
                      return (
                        <TableRow key={mod.id}>
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <ModIcon className="h-4 w-4 text-muted-foreground shrink-0" />
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-foreground leading-tight">
                                  {mod.label}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  {mod.group}
                                  {isAdminDefault && (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className="text-amber-600 dark:text-amber-400 font-medium">
                                        Admin default
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </TableCell>

                          {ROLES.map((roleName) => {
                            const level = getCellPermission(roleName, mod.id);
                            const locked = roleName === 'admin' && mod.id === 'admin';
                            return (
                              <TableCell key={roleName} className="text-center">
                                <NativeSelect
                                  aria-label={`${mod.label} permission for ${roleName}`}
                                  value={level}
                                  onChange={(e) =>
                                    handleUpdatePermission(roleName, mod.id, e.target.value)
                                  }
                                  disabled={loadingPermissions || locked}
                                  className={cn(
                                    'h-8 text-xs font-medium w-28 mx-auto',
                                    accessLevelTone(level)
                                  )}
                                >
                                  <option value="none">No Access</option>
                                  <option value="read">Read-Only</option>
                                  <option value="write">Write-Only</option>
                                  <option value="update">Full Control</option>
                                </NativeSelect>
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ TAB 3: DIAGNOSTICS & EXECUTION LOGS ═════════════════════════ */}
        <TabsContent value="diagnostics" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between space-y-0 pb-4">
              <div>
                <CardTitle>System Diagnostics</CardTitle>
                <CardDescription className="font-mono text-xs tabular-nums mt-1">
                  {diagSummary.total} modules · {diagSummary.passed} passed · {diagSummary.failed} failed · {diagSummary.untested} untested
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5 text-xs">
                  {['all', 'finance', 'system'].map((grp) => (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setDiagGroupFilter(grp)}
                      className={cn(
                        'rounded-md px-2.5 py-1 font-medium capitalize transition-colors cursor-pointer',
                        diagGroupFilter === grp
                          ? 'bg-background text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {grp}
                    </button>
                  ))}
                </div>

                <Button
                  size="sm"
                  disabled={testingModule !== null}
                  onClick={() => runTest('all')}
                  className="whitespace-nowrap shrink-0"
                >
                  {testingModule === 'all' ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  {testingModule === 'all' ? 'Running Suite...' : 'Run All Checks'}
                </Button>
              </div>
            </CardHeader>

            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {filteredDiagnostics.map((mod) => {
                  const ModIcon = mod.icon;
                  const res = testResults[mod.id];
                  const isWorking = res?.status === 'success';
                  const isFailed = res?.status === 'failure';
                  const isTesting = testingModule === mod.id || testingModule === 'all';

                  return (
                    <div
                      key={mod.id}
                      className={cn(
                        'rounded-lg border p-3 transition-colors flex flex-col justify-between gap-2.5',
                        isFailed
                          ? 'border-rose-500/40 bg-rose-500/5'
                          : isWorking
                            ? 'border-emerald-500/30 bg-emerald-500/5'
                            : 'border-border bg-card hover:bg-secondary/35'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-7 w-7 rounded-md border border-border bg-secondary/60 flex items-center justify-center shrink-0">
                            <ModIcon className="h-3.5 w-3.5 text-muted-foreground" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-foreground truncate">
                              {mod.label}
                            </div>
                            <div className="text-[11px] font-mono text-muted-foreground truncate">
                              {mod.id} · {mod.group}
                            </div>
                          </div>
                        </div>

                        <Button
                          variant="outline"
                          size="xs"
                          disabled={testingModule !== null}
                          onClick={() => runTest(mod.id)}
                          className="shrink-0"
                        >
                          {isTesting ? (
                            <RefreshCw className="h-3 w-3 animate-spin" />
                          ) : (
                            <Play className="h-3 w-3" />
                          )}
                          Run
                        </Button>
                      </div>

                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-border/60">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 font-medium',
                            isTesting
                              ? 'text-sky-600 dark:text-sky-400'
                              : isWorking
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : isFailed
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-muted-foreground'
                          )}
                        >
                          {isWorking && <CheckCircle2 className="h-3 w-3" />}
                          {isFailed && <XCircle className="h-3 w-3" />}
                          {!isWorking && !isFailed && <Clock className="h-3 w-3" />}
                          {isTesting
                            ? 'Running check...'
                            : isWorking
                              ? 'Passed'
                              : isFailed
                                ? 'Failed'
                                : 'Untested'}
                        </span>
                        <span className="font-mono text-muted-foreground">
                          {res?.durationMs ? `${res.durationMs} ms` : 'Ready'}
                        </span>
                      </div>

                      {res?.error && (
                        <div className="rounded bg-background/80 border border-rose-500/30 px-2 py-1.5 font-mono text-[11px] text-rose-600 dark:text-rose-400 break-all">
                          {res.error}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Test Execution History */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <div>
                <CardTitle>Execution History</CardTitle>
                <CardDescription>Recent diagnostic run results stored on the server.</CardDescription>
              </div>
              <Button
                variant="outline"
                size="xs"
                onClick={fetchTestLogs}
                disabled={loadingTestLogs}
              >
                <RefreshCw className={cn('h-3 w-3', loadingTestLogs && 'animate-spin')} />
                Refresh
              </Button>
            </CardHeader>
            <CardContent>
              {testLogs.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  No diagnostic runs recorded yet. Execute any module check above to capture output.
                </div>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
                  {testLogs.map((log) => {
                    const expanded = selectedLogId === log.id;
                    const ok = log.status === 'success';
                    return (
                      <div key={log.id} className="bg-card">
                        <button
                          type="button"
                          onClick={() => setSelectedLogId(expanded ? null : log.id)}
                          className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-secondary/40 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {ok ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : (
                              <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                            )}
                            <span className="text-xs font-semibold text-foreground truncate">
                              {log.module_name}
                            </span>
                            <span
                              className={cn(
                                'text-[11px] font-mono',
                                ok
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              )}
                            >
                              {ok ? 'PASS' : 'FAIL'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-xs text-muted-foreground font-mono tabular-nums">
                            <span className="hidden sm:inline">
                              {formatTimestamp(log.tested_at)}
                            </span>
                            {expanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </div>
                        </button>
                        {expanded && (
                          <div className="border-t border-border bg-secondary/35 p-3">
                            <pre className="font-mono text-[11px] text-muted-foreground overflow-x-auto leading-relaxed m-0">
                              {JSON.stringify(log.results, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══ TAB 4: REALTIME POSTGRESQL STREAM ═══════════════════════════ */}
        <TabsContent value="realtime">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 space-y-0 pb-4">
              <div>
                <CardTitle>PostgreSQL Realtime Stream</CardTitle>
                <CardDescription>
                  Live <code className="font-mono text-xs">postgres_changes</code> stream on{' '}
                  <code className="font-mono text-xs">user_profiles</code> and{' '}
                  <code className="font-mono text-xs">user_roles</code> (last 20 events).
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                {events.length > 0 && (
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => setEvents([])}
                  >
                    Clear Feed
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="xs"
                  onClick={fetchSnapshot}
                  disabled={refreshingTelemetry}
                >
                  <RefreshCw className={cn('h-3 w-3', refreshingTelemetry && 'animate-spin')} />
                  Sync Snapshot
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Storage Breakdown Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-border bg-secondary/30 p-3 text-xs">
                <div>
                  <div className="text-muted-foreground">Synced Profiles</div>
                  <div className="font-mono font-semibold text-foreground tabular-nums mt-0.5">
                    {globalStats.totalProfiles}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Bank &amp; Card Accounts</div>
                  <div className="font-mono font-semibold text-foreground tabular-nums mt-0.5">
                    {globalStats.totalAccounts}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Tracked Debts / Credits</div>
                  <div className="font-mono font-semibold text-foreground tabular-nums mt-0.5">
                    {globalStats.totalDebts} / {globalStats.totalCredits}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Avg Payload Size</div>
                  <div className="font-mono font-semibold text-foreground tabular-nums mt-0.5">
                    {globalStats.avgProfileKb} kB
                  </div>
                </div>
              </div>

              {/* Event Console */}
              <div className="rounded-lg border border-border bg-secondary/35 font-mono text-xs overflow-hidden">
                <div className="flex items-center justify-between px-3.5 py-2 border-b border-border bg-secondary/50 text-[11px] text-muted-foreground">
                  <span className="font-medium text-foreground">postgres_changes · public</span>
                  <span className="tabular-nums">
                    {isConnected ? 'WebSocket open' : 'Connecting...'} · {events.length} buffered
                  </span>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-border/60">
                  {events.length === 0 ? (
                    <div className="px-4 py-10 text-center text-muted-foreground">
                      Listening for database mutations across Supabase. Perform an account or role update to stream live records here.
                    </div>
                  ) : (
                    events.map((evt) => (
                      <div
                        key={evt.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2 hover:bg-secondary/50"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={cn(
                              'w-14 shrink-0 font-semibold',
                              evt.eventType === 'INSERT'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : evt.eventType === 'UPDATE'
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : 'text-rose-600 dark:text-rose-400'
                            )}
                          >
                            {evt.eventType}
                          </span>
                          <span className="text-foreground truncate">{evt.table}</span>
                          <span className="text-muted-foreground truncate hidden sm:inline">
                            uid:{String(evt.userId).slice(0, 14)}
                          </span>
                        </div>
                        <span className="text-muted-foreground tabular-nums shrink-0">
                          {evt.time}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ─── ADD USER DIALOG ─────────────────────────────────────────────── */}
      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add System User</DialogTitle>
            <DialogDescription>
              Create a new authenticated account directly in Supabase Auth.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddUser} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-add-name">Full Name</Label>
              <Input
                id="admin-add-name"
                value={addForm.fullName}
                onChange={(e) => setAddForm((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="e.g. Alex Santos"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-add-email">Email Address</Label>
              <Input
                id="admin-add-email"
                type="email"
                value={addForm.email}
                onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="name@example.com"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-add-pwd">Initial Password (min 6 characters)</Label>
              <Input
                id="admin-add-pwd"
                type="password"
                value={addForm.password}
                onChange={(e) => setAddForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="••••••••"
                minLength={6}
                required
              />
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowAddModal(false)}
                disabled={actionLoading}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={actionLoading} className="w-full sm:w-auto">
                {actionLoading ? 'Creating...' : 'Create User'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── EDIT USER DIALOG ────────────────────────────────────────────── */}
      <Dialog
        open={showEditModal && Boolean(targetUser)}
        onOpenChange={(open) => {
          setShowEditModal(open);
          if (!open) setTargetUser(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit User Account</DialogTitle>
            <DialogDescription>
              Update profile metadata, assigned role, or credentials for {targetUser?.email}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditUser} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-edit-name">Full Name</Label>
              <Input
                id="admin-edit-name"
                value={editForm.fullName}
                onChange={(e) => setEditForm((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="Full Name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-edit-email">Email Address</Label>
              <Input
                id="admin-edit-email"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-edit-role">System Role</Label>
              <NativeSelect
                id="admin-edit-role"
                value={editForm.role}
                onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value }))}
              >
                <option value="admin">Admin</option>
                <option value="user">User</option>
                <option value="viewer">Viewer</option>
                <option value="guest">Guest</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-edit-pwd">New Password (leave blank to keep current)</Label>
              <Input
                id="admin-edit-pwd"
                type="password"
                value={editForm.password}
                onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="••••••••"
              />
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setShowEditModal(false);
                  setTargetUser(null);
                }}
                disabled={actionLoading}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={actionLoading} className="w-full sm:w-auto">
                {actionLoading ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── RESET PASSWORD DIALOG ───────────────────────────────────────── */}
      <Dialog
        open={showPwdModal && Boolean(targetUser)}
        onOpenChange={(open) => {
          setShowPwdModal(open);
          if (!open) setTargetUser(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Set a new password for <span className="font-medium text-foreground">{targetUser?.email}</span>.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPwd} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-reset-pwd">New Password (min 6 characters)</Label>
              <Input
                id="admin-reset-pwd"
                type="password"
                value={resetPwd}
                onChange={(e) => setResetPwd(e.target.value)}
                placeholder="••••••••"
                minLength={6}
                required
              />
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setShowPwdModal(false);
                  setTargetUser(null);
                }}
                disabled={actionLoading}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={actionLoading} className="w-full sm:w-auto">
                {actionLoading ? 'Updating...' : 'Update Password'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── DELETE USER CONFIRMATION DIALOG ─────────────────────────────── */}
      <Dialog
        open={Boolean(deleteTargetUser)}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetUser(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete User Account</DialogTitle>
            <DialogDescription>
              This permanently removes{' '}
              <span className="font-semibold text-foreground">{deleteTargetUser?.email}</span> from
              Supabase Auth along with all associated budget data. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTargetUser(null)}
              disabled={actionLoading}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              variant="destructiveSolid"
              onClick={handleConfirmDeleteUser}
              disabled={actionLoading}
              className="w-full sm:w-auto"
            >
              <Trash2 className="h-4 w-4" />
              {actionLoading ? 'Deleting...' : 'Delete User'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
