import { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Landmark,
  Wallet,
  Scale,
  ArrowLeftRight,
  CreditCard,
  Handshake,
  Target,
  CalendarRange,
  History,
  CalendarClock,
  TrendingUp,
  ShieldCheck,
  Network,
  BarChart3,
  ShieldAlert,
  ClipboardCheck,
  Palette,
  Cpu,
  Brain,
  Building2,
  Radar,
  KeyRound,
  Settings,
  Sun,
  Moon,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Menu,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  UserCog,
  X,
  AlertTriangle,
  Pin,
  SlidersHorizontal,
  Gift,
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { Dialog, SheetContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import NavCustomizerModal, {
  DEFAULT_DESKTOP_PINS,
  DEFAULT_MOBILE_PINS,
  MAX_MOBILE_PINS,
} from './NavCustomizerModal';

const NAV_CONFIG_STORAGE_KEY = 'budgetapp-nav-config-v1';

const MODULE_ICONS = {
  dashboard: LayoutDashboard,
  'account-dashboard': Landmark,
  accounts: Wallet,
  'account-manager': Wallet,
  reconcile: Scale,
  transactions: ArrowLeftRight,
  debts: CreditCard,
  credits: Handshake,
  expenses: Target,
  budget: CalendarRange,
  history: History,
  calendar: CalendarClock,
  investments: TrendingUp,
  'pru-funds': ShieldCheck,
  graph: Network,
  reports: BarChart3,
  'christmas-analytics': Gift,
  security: ShieldAlert,
  pullboard: ClipboardCheck,
  'ux-advisor': Palette,
  resources: Cpu,
  'second-brain': Brain,
  'ai-office': Building2,
  'code-sentinel': Radar,
  'env-hub': KeyRound,
  admin: Settings,
};

function loadLocalNavConfig() {
  try {
    const raw = window.localStorage.getItem(NAV_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export default function AppShell({
  tab,
  setTab,
  defaultHomeTab = 'dashboard',
  navTabs = [],
  navGroups = [],
  navConfig,
  onSaveNavConfig,
  tabTitle,
  isSupabaseConfigured,
  loaded,
  syncStatus,
  isAdmin,
  role,
  session,
  users = [],
  viewingUserId,
  viewingUserEmail,
  onSelectViewingUser,
  onExitViewingUser,
  hasActiveVaultPin,
  onLockVault,
  fakeMode,
  onToggleFakeMode,
  displayName,
  userAvatarUrl,
  avatarInitial,
  onOpenProfile,
  onLogout,
  loggingOut,
  children,
}) {
  const { isDark, toggleTheme } = useTheme();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('budgetapp-sidebar-collapsed') === '1';
    } catch (_) {
      return false;
    }
  });
  const [moreOpen, setMoreOpen] = useState(false);
  const [drawerQuery, setDrawerQuery] = useState('');
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [localNavConfig, setLocalNavConfig] = useState(() => loadLocalNavConfig());

  // Keep localStorage synced when cloud navConfig loads
  useEffect(() => {
    if (navConfig && typeof navConfig === 'object' && Object.keys(navConfig).length > 0) {
      setLocalNavConfig(navConfig);
      try {
        window.localStorage.setItem(NAV_CONFIG_STORAGE_KEY, JSON.stringify(navConfig));
      } catch (_) {}
    }
  }, [navConfig]);

  const activeNavConfig = useMemo(() => {
    if (navConfig && typeof navConfig === 'object' && Object.keys(navConfig).length > 0) {
      return navConfig;
    }
    return localNavConfig || {};
  }, [navConfig, localNavConfig]);

  const handleSaveNavConfig = (nextConfig) => {
    setLocalNavConfig(nextConfig);
    try {
      window.localStorage.setItem(NAV_CONFIG_STORAGE_KEY, JSON.stringify(nextConfig));
    } catch (_) {}
    if (typeof onSaveNavConfig === 'function') {
      onSaveNavConfig(nextConfig);
    }
  };

  // Apply custom order, custom names, and custom section groups to permitted navTabs
  const customizedNavTabs = useMemo(() => {
    const customNames = activeNavConfig?.customNames || {};
    const customGroups = activeNavConfig?.customGroups || {};
    const savedOrder = Array.isArray(activeNavConfig?.order) ? activeNavConfig.order : [];

    const mapped = navTabs.map((item) => ({
      ...item,
      defaultLabel: item.label,
      label: (customNames[item.id] || '').trim() || item.label,
      group: customGroups[item.id] || item.group,
    }));

    if (savedOrder.length === 0) return mapped;

    const orderIndex = new Map();
    savedOrder.forEach((id, idx) => orderIndex.set(id, idx));

    return [...mapped].sort((a, b) => {
      const ia = orderIndex.has(a.id) ? orderIndex.get(a.id) : Number.MAX_SAFE_INTEGER;
      const ib = orderIndex.has(b.id) ? orderIndex.get(b.id) : Number.MAX_SAFE_INTEGER;
      return ia - ib;
    });
  }, [navTabs, activeNavConfig]);

  const customTabMap = useMemo(() => {
    const map = new Map();
    customizedNavTabs.forEach((t) => map.set(t.id, t));
    return map;
  }, [customizedNavTabs]);

  // Pinned Desktop tabs (shown in Quick Access at top of Desktop sidebar)
  const desktopPinnedTabs = useMemo(() => {
    const rawPins = Array.isArray(activeNavConfig?.pinnedDesktop)
      ? activeNavConfig.pinnedDesktop
      : DEFAULT_DESKTOP_PINS;
    return rawPins.map((id) => customTabMap.get(id)).filter(Boolean);
  }, [activeNavConfig?.pinnedDesktop, customTabMap]);

  // Pinned Mobile bottom tabs (up to 4 slots next to "More")
  const mobilePinnedTabs = useMemo(() => {
    const rawPins = Array.isArray(activeNavConfig?.pinnedMobile)
      ? activeNavConfig.pinnedMobile
      : DEFAULT_MOBILE_PINS;
    const resolved = rawPins
      .map((id) => customTabMap.get(id))
      .filter(Boolean)
      .slice(0, MAX_MOBILE_PINS);
    if (resolved.length > 0) return resolved;
    return customizedNavTabs.slice(0, MAX_MOBILE_PINS);
  }, [activeNavConfig?.pinnedMobile, customTabMap, customizedNavTabs]);

  // Ensure all groups that have items are shown (including if user moved a module to a group)
  const effectiveNavGroups = useMemo(() => {
    const groupLabels = new Map(navGroups);
    if (!groupLabels.has('main')) groupLabels.set('main', '');
    if (!groupLabels.has('manage')) groupLabels.set('manage', 'Manage');
    if (!groupLabels.has('analytics')) groupLabels.set('analytics', 'Analytics');
    if (!groupLabels.has('admin')) groupLabels.set('admin', 'Admin & System');
    const orderedKeys = ['main', 'manage', 'analytics', 'admin'];
    return orderedKeys
      .map((key) => [key, groupLabels.get(key) ?? key])
      .filter(([key]) => customizedNavTabs.some((t) => t.group === key));
  }, [navGroups, customizedNavTabs]);

  const effectiveTabTitle = useMemo(() => {
    const customName = (activeNavConfig?.customNames?.[tab] || '').trim();
    if (customName) return customName;
    return tabTitle || customTabMap.get(tab)?.label || 'Dashboard';
  }, [activeNavConfig?.customNames, tab, tabTitle, customTabMap]);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('budgetapp-sidebar-collapsed', next ? '1' : '0');
      } catch (_) {}
      return next;
    });
  };

  const syncLabel = !isSupabaseConfigured
    ? 'Demo Mode'
    : !loaded
      ? 'Loading...'
      : syncStatus === 'saved'
        ? 'Synced'
        : syncStatus === 'syncing'
          ? 'Syncing...'
          : 'Sync Error';

  const syncColor = !isSupabaseConfigured
    ? 'text-amber-600 dark:text-amber-400'
    : !loaded || syncStatus === 'syncing'
      ? 'text-amber-600 dark:text-amber-400'
      : syncStatus === 'saved'
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-rose-600 dark:text-rose-400';

  const mobilePinnedIds = new Set(mobilePinnedTabs.map((t) => t.id));
  const isMoreActive = !mobilePinnedIds.has(tab);

  const filteredDrawerTabs = useMemo(() => {
    const q = drawerQuery.trim().toLowerCase();
    if (!q) return customizedNavTabs;
    return customizedNavTabs.filter(
      (t) =>
        t.label.toLowerCase().includes(q) ||
        (t.defaultLabel && t.defaultLabel.toLowerCase().includes(q)) ||
        t.id.toLowerCase().includes(q)
    );
  }, [customizedNavTabs, drawerQuery]);

  const handleNavClick = (id) => {
    setTab(id);
    setMoreOpen(false);
    setDrawerQuery('');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      {/* ─── DESKTOP SIDEBAR ─────────────────────────────────────────────── */}
      <aside
        className={cn(
          'hidden md:flex fixed inset-y-0 left-0 z-30 flex-col border-r border-border bg-card transition-[width] duration-200',
          sidebarCollapsed ? 'w-[72px]' : 'w-[256px]'
        )}
      >
        <div className="flex h-14 items-center justify-between gap-2 border-b border-border px-3.5 shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick(defaultHomeTab)}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Wallet className="h-4 w-4" />
            </div>
            {!sidebarCollapsed && (
              <span className="font-display text-sm font-bold tracking-tight text-foreground truncate whitespace-nowrap">
                Budget App
              </span>
            )}
          </button>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleSidebar}
            className="h-8 w-8 shrink-0"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </Button>
        </div>

        {!sidebarCollapsed && isAdmin && session?.user?.id && (
          <div className="border-b border-border px-3.5 py-2.5 bg-secondary/35">
            <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <UserCog className="h-3.5 w-3.5" />
              Viewing Account
            </label>
            <NativeSelect
              value={viewingUserId || session.user.id}
              onChange={(e) => onSelectViewingUser(e.target.value)}
              className="min-h-[34px] h-8 py-1 text-xs"
            >
              <option value={session.user.id}>Yourself ({session.user.email})</option>
              {users
                .filter((u) => u.id !== session.user.id)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName ? `${u.fullName} (${u.email})` : u.email}
                  </option>
                ))}
            </NativeSelect>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {/* Desktop Pinned Quick Access Section */}
          {desktopPinnedTabs.length > 0 && (
            <div className="space-y-0.5 pb-3 border-b border-border/70">
              {!sidebarCollapsed && (
                <div className="flex items-center justify-between px-2.5 pb-1">
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                    <Pin className="h-3 w-3" />
                    Pinned
                  </span>
                  <button
                    type="button"
                    data-control="compact"
                    onClick={() => setCustomizerOpen(true)}
                    className="text-[11px] font-medium text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                    title="Customize navigation order, names & pins"
                  >
                    Edit
                  </button>
                </div>
              )}
              {desktopPinnedTabs.map((item) => {
                const Icon = MODULE_ICONS[item.id] || LayoutDashboard;
                const active = tab === item.id;
                return (
                  <button
                    key={`pin-${item.id}`}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    title={sidebarCollapsed ? `${item.label} (Pinned)` : undefined}
                    className={cn(
                      'w-full flex items-center gap-2.5 rounded-lg px-2.5 h-9 text-xs font-medium transition-colors duration-150 cursor-pointer',
                      sidebarCollapsed && 'justify-center px-0',
                      active
                        ? 'bg-primary/12 text-primary font-semibold'
                        : 'text-foreground hover:bg-secondary'
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                    {!sidebarCollapsed && (
                      <Pin className="h-3 w-3 shrink-0 text-muted-foreground/60" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* All Module Sections (Custom Order + Custom Names) */}
          {effectiveNavGroups.map(([group, label]) => {
            const items = customizedNavTabs.filter((t) => t.group === group);
            if (!items.length) return null;
            return (
              <div key={group} className="space-y-0.5">
                {label && !sidebarCollapsed && (
                  <div className="px-2.5 pb-1 text-[11px] font-semibold text-muted-foreground">
                    {label}
                  </div>
                )}
                {items.map((item) => {
                  const Icon = MODULE_ICONS[item.id] || LayoutDashboard;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={cn(
                        'w-full flex items-center gap-2.5 rounded-lg px-2.5 h-9 text-xs font-medium transition-colors duration-150 cursor-pointer',
                        sidebarCollapsed && 'justify-center px-0',
                        active
                          ? 'bg-primary/12 text-primary font-semibold'
                          : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-border p-2.5 space-y-2 shrink-0 bg-card">
          <Button
            variant="outline"
            size={sidebarCollapsed ? 'icon' : 'sm'}
            onClick={() => setCustomizerOpen(true)}
            title="Customize Navigation (Reorder, Rename & Pin)"
            aria-label="Customize Navigation"
            className={cn(!sidebarCollapsed && 'w-full h-9 justify-start gap-2')}
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>Customize Nav</span>}
          </Button>

          <button
            type="button"
            onClick={onOpenProfile}
            title="Edit profile settings"
            className={cn(
              'w-full flex items-center gap-2.5 rounded-lg border border-border bg-secondary/40 hover:bg-secondary px-2.5 py-2 text-left transition-colors cursor-pointer',
              sidebarCollapsed && 'justify-center px-0'
            )}
          >
            <div
              className="h-8 w-8 rounded-full shrink-0 flex items-center justify-center bg-primary/20 text-primary text-xs font-bold overflow-hidden"
              style={
                userAvatarUrl
                  ? { backgroundImage: `url(${userAvatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                  : undefined
              }
            >
              {!userAvatarUrl && avatarInitial}
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-foreground truncate">{displayName}</div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {role} · Edit Profile
                </div>
              </div>
            )}
          </button>

          <Button
            variant="destructive"
            size={sidebarCollapsed ? 'icon' : 'sm'}
            onClick={onLogout}
            disabled={loggingOut}
            aria-label="Log out of your account"
            title="Log Out"
            className={cn(!sidebarCollapsed && 'w-full h-9')}
          >
            <LogOut className="h-4 w-4" />
            {!sidebarCollapsed && <span>{loggingOut ? 'Logging out...' : 'Log Out'}</span>}
          </Button>
        </div>
      </aside>

      {/* ─── DESKTOP STICKY TOP HEADER (56px) ────────────────────────────── */}
      <header
        className={cn(
          'hidden md:flex sticky top-0 z-20 h-14 items-center justify-between gap-4 border-b border-border bg-background/90 backdrop-blur-md px-6 transition-[margin-left] duration-200',
          sidebarCollapsed ? 'ml-[72px]' : 'ml-[256px]'
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-base font-semibold text-foreground truncate whitespace-nowrap">
            {effectiveTabTitle}
          </h1>
          <span className="text-border" aria-hidden="true">/</span>
          <span className={cn('text-xs font-medium whitespace-nowrap shrink-0', syncColor)}>
            {syncLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasActiveVaultPin && (
            <Button variant="outline" size="sm" onClick={onLockVault} title="Lock App Screen (Alt+L)">
              <Lock className="h-3.5 w-3.5" />
              <span>Lock</span>
            </Button>
          )}

          <Button
            variant={fakeMode ? 'secondary' : 'outline'}
            size="sm"
            onClick={onToggleFakeMode}
            title="Toggle privacy masking"
            className={cn(fakeMode && 'border-amber-500/40 text-amber-600 dark:text-amber-400')}
          >
            {fakeMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{fakeMode ? 'Privacy On' : 'Privacy'}</span>
          </Button>

          <Button
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
            title={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={onOpenProfile}
            className="gap-2 pl-1.5 pr-3"
          >
            <span
              className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-primary text-[11px] font-bold overflow-hidden"
              style={
                userAvatarUrl
                  ? { backgroundImage: `url(${userAvatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                  : undefined
              }
            >
              {!userAvatarUrl && avatarInitial}
            </span>
            <span className="max-w-[110px] truncate">{displayName}</span>
          </Button>

          <Button
            variant="destructive"
            size="sm"
            onClick={onLogout}
            disabled={loggingOut}
            aria-label="Log out"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{loggingOut ? 'Exiting...' : 'Log Out'}</span>
          </Button>
        </div>
      </header>

      {/* ─── MOBILE COMPACT STICKY TOP BAR (52px + Safe Area Top) ────────── */}
      <header className="md:hidden sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur-md pt-safe">
        <div className="flex h-[52px] items-center justify-between gap-2 px-3.5">
          <button
            type="button"
            onClick={() => handleNavClick(defaultHomeTab)}
            aria-label={
              defaultHomeTab === 'account-dashboard'
                ? 'Go to Account Dashboard'
                : 'Go to Dashboard'
            }
            className="flex items-center gap-2 min-w-0 text-left cursor-pointer rounded-lg py-1 pr-1 -ml-0.5 hover:opacity-90 active:opacity-80 transition-opacity"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Wallet className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold leading-tight text-foreground truncate">
                {effectiveTabTitle}
              </div>
              <div className={cn('text-[10px] font-medium leading-tight', syncColor)}>{syncLabel}</div>
            </div>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              data-control="compact"
              onClick={onToggleFakeMode}
              aria-label={fakeMode ? 'Disable privacy mask' : 'Enable privacy mask'}
              className={cn(
                'inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors cursor-pointer',
                fakeMode ? 'text-amber-500 bg-amber-500/10' : 'text-muted-foreground hover:bg-secondary'
              )}
            >
              {fakeMode ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
            </button>
            <button
              type="button"
              data-control="compact"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            <button
              type="button"
              data-control="compact"
              onClick={onOpenProfile}
              aria-label="Open profile settings"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg cursor-pointer"
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-primary/15 text-primary text-xs font-bold overflow-hidden"
                style={
                  userAvatarUrl
                    ? { backgroundImage: `url(${userAvatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                    : undefined
                }
              >
                {!userAvatarUrl && avatarInitial}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* ─── MAIN WORKSPACE CONTENT ──────────────────────────────────────── */}
      <main
        className={cn(
          'flex-1 w-full transition-[padding-left] duration-200',
          sidebarCollapsed ? 'md:pl-[72px]' : 'md:pl-[256px]'
        )}
      >
        <div className="mx-auto w-full max-w-[1520px] px-3.5 py-4 pb-mobile-nav md:px-6 md:py-5">
          {viewingUserId && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs md:text-sm text-amber-800 dark:text-amber-300">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  Viewing account data for <strong className="font-semibold">{viewingUserEmail}</strong>
                </span>
              </div>
              <Button variant="outline" size="sm" onClick={onExitViewingUser}>
                Exit View
              </Button>
            </div>
          )}

          {children}
        </div>
      </main>

      {/* ─── IPHONE 15 / 15 PRO MAX CUSTOMIZABLE BOTTOM TAB BAR (60px + Safe Area) ── */}
      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card/95 backdrop-blur-md pb-safe"
      >
        <div
          className="grid h-[60px] items-center px-1"
          style={{ gridTemplateColumns: `repeat(${mobilePinnedTabs.length + 1}, minmax(0, 1fr))` }}
        >
          {mobilePinnedTabs.map((item) => {
            const Icon = MODULE_ICONS[item.id] || LayoutDashboard;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={cn(
                  'flex flex-col items-center justify-center min-h-[44px] gap-1 rounded-lg px-1 transition-colors cursor-pointer min-w-0',
                  active ? 'text-primary' : 'text-muted-foreground'
                )}
              >
                <Icon className={cn('h-5 w-5 shrink-0', active && 'stroke-[2.25]')} />
                <span
                  className={cn(
                    'text-[10px] leading-none tracking-tight max-w-full truncate',
                    active ? 'font-semibold' : 'font-medium'
                  )}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Open all modules menu"
            className={cn(
              'flex flex-col items-center justify-center min-h-[44px] gap-1 rounded-lg transition-colors cursor-pointer',
              isMoreActive ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            <Menu className={cn('h-5 w-5', isMoreActive && 'stroke-[2.25]')} />
            <span className={cn('text-[10px] leading-none tracking-tight', isMoreActive ? 'font-semibold' : 'font-medium')}>
              More
            </span>
          </button>
        </div>
      </nav>

      {/* ─── MOBILE "MORE" BOTTOM DRAWER (ALL MODULES + CUSTOMIZE + LOGOUT) ─ */}
      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom">
          <div className="flex items-center justify-between gap-2 px-5 pt-2 pb-3 border-b border-border shrink-0">
            <div>
              <DialogTitle className="text-base">All Modules</DialogTitle>
              <DialogDescription className="text-xs">
                {customizedNavTabs.length} available views · {role}
              </DialogDescription>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setMoreOpen(false);
                  setCustomizerOpen(true);
                }}
                className="h-9 gap-1.5 text-xs"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Customize
              </Button>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close modules menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="px-5 pt-3 pb-2 shrink-0 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={drawerQuery}
                onChange={(e) => setDrawerQuery(e.target.value)}
                placeholder="Search modules (debts, reports, admin...)"
                className="pl-9 text-base sm:text-sm"
              />
            </div>

            {isAdmin && session?.user?.id && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Viewing User Account</label>
                <NativeSelect
                  value={viewingUserId || session.user.id}
                  onChange={(e) => onSelectViewingUser(e.target.value)}
                >
                  <option value={session.user.id}>Yourself ({session.user.email})</option>
                  {users
                    .filter((u) => u.id !== session.user.id)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName ? `${u.fullName} (${u.email})` : u.email}
                      </option>
                    ))}
                </NativeSelect>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-2 space-y-5">
            {!drawerQuery.trim() && mobilePinnedTabs.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Pin className="h-3 w-3" />
                    Pinned to Bottom Bar
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {mobilePinnedTabs.map((item) => {
                    const Icon = MODULE_ICONS[item.id] || LayoutDashboard;
                    const active = tab === item.id;
                    return (
                      <button
                        key={`drawer-pin-${item.id}`}
                        type="button"
                        onClick={() => handleNavClick(item.id)}
                        className={cn(
                          'flex items-center gap-2 rounded-xl border px-3 min-h-[44px] text-xs font-medium transition-colors cursor-pointer text-left',
                          active
                            ? 'border-primary/40 bg-primary/12 text-primary font-semibold'
                            : 'border-border bg-secondary/40 text-foreground hover:bg-secondary'
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {effectiveNavGroups.map(([group, label]) => {
              const items = filteredDrawerTabs.filter((t) => t.group === group);
              if (!items.length) return null;
              return (
                <div key={group} className="space-y-1">
                  {label && (
                    <div className="text-xs font-semibold text-muted-foreground pb-1">{label}</div>
                  )}
                  <div className="grid grid-cols-1 gap-1">
                    {items.map((item) => {
                      const Icon = MODULE_ICONS[item.id] || LayoutDashboard;
                      const active = tab === item.id;
                      const isPinnedMobile = mobilePinnedIds.has(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavClick(item.id)}
                          className={cn(
                            'flex items-center justify-between gap-3 rounded-xl px-3.5 min-h-[48px] text-sm font-medium transition-colors cursor-pointer text-left',
                            active
                              ? 'bg-primary/12 text-primary font-semibold'
                              : 'text-foreground hover:bg-secondary'
                          )}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <Icon className="h-[18px] w-[18px] shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {isPinnedMobile && (
                            <span className="inline-flex items-center gap-1 rounded border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground shrink-0">
                              <Pin className="h-2.5 w-2.5" />
                              Pinned
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {filteredDrawerTabs.length === 0 && (
              <div className="py-8 text-center text-sm text-muted-foreground">
                No modules match &ldquo;{drawerQuery}&rdquo;.
              </div>
            )}
          </div>

          <Separator />

          <div className="p-4 grid grid-cols-2 gap-2.5 shrink-0 bg-card">
            {hasActiveVaultPin ? (
              <Button
                variant="outline"
                size="touch"
                onClick={() => {
                  setMoreOpen(false);
                  onLockVault();
                }}
              >
                <Lock className="h-4 w-4" />
                Lock Vault
              </Button>
            ) : (
              <Button
                variant="outline"
                size="touch"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenProfile();
                }}
              >
                Profile
              </Button>
            )}
            <Button
              variant="destructive"
              size="touch"
              disabled={loggingOut}
              onClick={() => {
                setMoreOpen(false);
                onLogout();
              }}
            >
              <LogOut className="h-4 w-4" />
              {loggingOut ? 'Exiting...' : 'Log Out'}
            </Button>
          </div>
        </SheetContent>
      </Dialog>

      {/* ─── NAVIGATION CUSTOMIZER MODAL (RENAME, REORDER & PIN) ─────────── */}
      <NavCustomizerModal
        open={customizerOpen}
        onOpenChange={setCustomizerOpen}
        baseNavTabs={navTabs}
        navConfig={activeNavConfig}
        moduleIcons={MODULE_ICONS}
        onSave={handleSaveNavConfig}
      />
    </div>
  );
}
