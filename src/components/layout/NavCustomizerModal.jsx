import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Monitor,
  Pencil,
  Pin,
  RotateCcw,
  Search,
  Smartphone,
  X,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export const DEFAULT_MOBILE_PINS = ['dashboard', 'accounts', 'budget', 'transactions'];
export const DEFAULT_DESKTOP_PINS = ['dashboard', 'account-dashboard', 'transactions', 'budget'];
export const MAX_MOBILE_PINS = 4;

const GROUP_OPTIONS = [
  { id: 'main', label: 'Overview' },
  { id: 'manage', label: 'Manage' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'admin', label: 'Admin & System' },
];

export default function NavCustomizerModal({
  open,
  onOpenChange,
  baseNavTabs = [],
  navConfig = {},
  moduleIcons = {},
  onSave,
}) {
  const [order, setOrder] = useState([]);
  const [customNames, setCustomNames] = useState({});
  const [customGroups, setCustomGroups] = useState({});
  const [pinnedDesktop, setPinnedDesktop] = useState([]);
  const [pinnedMobile, setPinnedMobile] = useState([]);

  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingValue, setEditingValue] = useState('');
  const [draggedId, setDraggedId] = useState(null);
  const [mobileLimitTip, setMobileLimitTip] = useState(false);

  const baseTabMap = useMemo(() => {
    const map = new Map();
    baseNavTabs.forEach((t) => map.set(t.id, t));
    return map;
  }, [baseNavTabs]);

  // Initialize working draft when modal opens
  useEffect(() => {
    if (!open) return;
    const validIds = baseNavTabs.map((t) => t.id);
    const savedOrder = Array.isArray(navConfig?.order) ? navConfig.order.filter((id) => baseTabMap.has(id)) : [];
    const remaining = validIds.filter((id) => !savedOrder.includes(id));
    setOrder([...savedOrder, ...remaining]);

    setCustomNames({ ...(navConfig?.customNames || {}) });
    setCustomGroups({ ...(navConfig?.customGroups || {}) });

    const initialDesktop = Array.isArray(navConfig?.pinnedDesktop)
      ? navConfig.pinnedDesktop.filter((id) => baseTabMap.has(id))
      : DEFAULT_DESKTOP_PINS.filter((id) => baseTabMap.has(id));
    setPinnedDesktop(initialDesktop);

    const initialMobile = Array.isArray(navConfig?.pinnedMobile)
      ? navConfig.pinnedMobile.filter((id) => baseTabMap.has(id)).slice(0, MAX_MOBILE_PINS)
      : DEFAULT_MOBILE_PINS.filter((id) => baseTabMap.has(id)).slice(0, MAX_MOBILE_PINS);
    setPinnedMobile(initialMobile);

    setSearch('');
    setEditingId(null);
    setMobileLimitTip(false);
  }, [open, baseNavTabs, baseTabMap, navConfig]);

  const orderedItems = useMemo(() => {
    return order
      .map((id) => baseTabMap.get(id))
      .filter(Boolean)
      .map((base) => ({
        ...base,
        defaultLabel: base.label,
        displayLabel: (customNames[base.id] || '').trim() || base.label,
        activeGroup: customGroups[base.id] || base.group,
      }));
  }, [order, baseTabMap, customNames, customGroups]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orderedItems;
    return orderedItems.filter(
      (item) =>
        item.displayLabel.toLowerCase().includes(q) ||
        item.defaultLabel.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
    );
  }, [orderedItems, search]);

  const moveItem = (id, direction) => {
    setOrder((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleDropOn = (targetId) => {
    if (!draggedId || draggedId === targetId) return;
    setOrder((prev) => {
      const fromIdx = prev.indexOf(draggedId);
      const toIdx = prev.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setDraggedId(null);
  };

  const toggleDesktopPin = (id) => {
    setPinnedDesktop((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleMobilePin = (id) => {
    setMobileLimitTip(false);
    setPinnedMobile((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= MAX_MOBILE_PINS) {
        setMobileLimitTip(true);
        return prev;
      }
      return [...prev, id];
    });
  };

  const moveMobilePin = (id, direction) => {
    setPinnedMobile((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const startRename = (item) => {
    setEditingId(item.id);
    setEditingValue(item.displayLabel);
  };

  const commitRename = (id) => {
    const trimmed = editingValue.trim();
    const base = baseTabMap.get(id);
    setCustomNames((prev) => {
      const next = { ...prev };
      if (!trimmed || (base && trimmed === base.label)) {
        delete next[id];
      } else {
        next[id] = trimmed;
      }
      return next;
    });
    setEditingId(null);
    setEditingValue('');
  };

  const handleResetDefaults = () => {
    const validIds = baseNavTabs.map((t) => t.id);
    setOrder(validIds);
    setCustomNames({});
    setCustomGroups({});
    setPinnedDesktop(DEFAULT_DESKTOP_PINS.filter((id) => baseTabMap.has(id)));
    setPinnedMobile(DEFAULT_MOBILE_PINS.filter((id) => baseTabMap.has(id)).slice(0, MAX_MOBILE_PINS));
    setEditingId(null);
    setMobileLimitTip(false);
  };

  const handleSave = () => {
    const cleanedNames = {};
    Object.entries(customNames).forEach(([id, val]) => {
      const t = String(val || '').trim();
      const base = baseTabMap.get(id);
      if (t && (!base || t !== base.label)) {
        cleanedNames[id] = t;
      }
    });

    const cleanedGroups = {};
    Object.entries(customGroups).forEach(([id, grp]) => {
      const base = baseTabMap.get(id);
      if (grp && base && grp !== base.group) {
        cleanedGroups[id] = grp;
      }
    });

    onSave({
      order,
      customNames: cleanedNames,
      customGroups: cleanedGroups,
      pinnedDesktop,
      pinnedMobile,
      updatedAt: new Date().toISOString(),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90dvh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 pt-5 pb-3 border-b border-border shrink-0">
          <DialogTitle className="text-base sm:text-lg">Customize Navigation Bar</DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            Rename any module, drag or reorder its position, and pin your most-used views for one-tap access.
          </DialogDescription>
        </DialogHeader>

        {/* Pinning Explanation + Live Mobile Bottom Bar Preview */}
        <div className="px-5 py-3 border-b border-border bg-secondary/35 space-y-3 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-3 py-2">
              <Monitor className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-foreground">Desktop Pin</span>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Keeps your daily modules in a <strong>Pinned</strong> section at the top of the sidebar ({pinnedDesktop.length} pinned).
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-3 py-2">
              <Smartphone className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-foreground">Mobile Bottom Bar</span>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Pins up to {MAX_MOBILE_PINS} favorite tabs right next to <strong>More</strong> on your iPhone ({pinnedMobile.length}/{MAX_MOBILE_PINS}).
                </p>
              </div>
            </div>
          </div>

          {/* Live Mobile 4-Slot Bar Preview & Reorder */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
              <span>Mobile Bottom Bar Order ({pinnedMobile.length}/{MAX_MOBILE_PINS} slots)</span>
              {mobileLimitTip && (
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  Max 4 mobile tabs — tap × on a slot below to swap
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {pinnedMobile.map((id, idx) => {
                const base = baseTabMap.get(id);
                if (!base) return null;
                const Icon = moduleIcons[id];
                const label = (customNames[id] || '').trim() || base.label;
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between gap-1 rounded-lg border border-primary/30 bg-card px-2 py-1.5"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {Icon && <Icon className="h-3.5 w-3.5 text-primary shrink-0" />}
                      <span className="text-xs font-medium text-foreground truncate">{label}</span>
                    </div>
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveMobilePin(id, -1)}
                        aria-label={`Move ${label} left`}
                        className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pinnedMobile.length - 1}
                        onClick={() => moveMobilePin(id, 1)}
                        aria-label={`Move ${label} right`}
                        className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleMobilePin(id)}
                        aria-label={`Unpin ${label} from mobile`}
                        className="p-0.5 text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {Array.from({ length: Math.max(0, MAX_MOBILE_PINS - pinnedMobile.length) }).map((_, i) => (
                <div
                  key={`empty-${i}`}
                  className="flex items-center justify-center rounded-lg border border-dashed border-border bg-secondary/30 px-2 py-1.5 text-[11px] text-muted-foreground"
                >
                  Open Mobile Slot
                </div>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search modules to rename, reorder, or pin..."
              className="pl-9 h-9 text-base sm:text-sm"
            />
          </div>
        </div>

        {/* Scrollable Module Customizer List */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2">
          {filteredItems.map((item) => {
            const Icon = moduleIcons[item.id];
            const globalIndex = order.indexOf(item.id);
            const isDesktopPinned = pinnedDesktop.includes(item.id);
            const isMobilePinned = pinnedMobile.includes(item.id);
            const isRenamed = Boolean((customNames[item.id] || '').trim());
            const isEditing = editingId === item.id;

            return (
              <div
                key={item.id}
                draggable={!search.trim() && !isEditing}
                onDragStart={() => setDraggedId(item.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropOn(item.id)}
                onDragEnd={() => setDraggedId(null)}
                className={cn(
                  'flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3 transition-colors sm:flex-row sm:items-center sm:justify-between',
                  draggedId === item.id && 'opacity-50 border-primary'
                )}
              >
                {/* Left: Drag Handle + Up/Down + Icon + Editable Name */}
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {!search.trim() && (
                    <div className="hidden sm:flex items-center text-muted-foreground cursor-grab active:cursor-grabbing" title="Drag to reorder">
                      <GripVertical className="h-4 w-4" />
                    </div>
                  )}

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      data-control="compact"
                      disabled={globalIndex <= 0}
                      onClick={() => moveItem(item.id, -1)}
                      aria-label={`Move ${item.displayLabel} up`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-secondary/40 text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      data-control="compact"
                      disabled={globalIndex >= order.length - 1}
                      onClick={() => moveItem(item.id, 1)}
                      aria-label={`Move ${item.displayLabel} down`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-secondary/40 text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
                    {Icon && <Icon className="h-4 w-4" />}
                  </div>

                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitRename(item.id);
                            } else if (e.key === 'Escape') {
                              setEditingId(null);
                            }
                          }}
                          autoFocus
                          maxLength={32}
                          className="h-8 text-base sm:text-xs"
                        />
                        <Button
                          type="button"
                          size="icon"
                          className="h-8 w-8 shrink-0"
                          onClick={() => commitRename(item.id)}
                          aria-label="Save module name"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          data-control="compact"
                          onClick={() => startRename(item)}
                          className="text-left text-sm font-medium text-foreground hover:text-primary truncate cursor-pointer"
                          title="Click to rename module"
                        >
                          {item.displayLabel}
                        </button>
                        <button
                          type="button"
                          data-control="compact"
                          onClick={() => startRename(item)}
                          aria-label={`Rename ${item.displayLabel}`}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        {isRenamed && (
                          <span className="hidden md:inline text-[10px] text-muted-foreground truncate">
                            ({item.defaultLabel})
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Section Selector + Desktop Pin + Mobile Pin */}
                <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                  <NativeSelect
                    value={item.activeGroup}
                    onChange={(e) =>
                      setCustomGroups((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    aria-label={`Section for ${item.displayLabel}`}
                    className="h-9 md:h-8 w-auto py-0 pl-2 pr-6 text-xs"
                  >
                    {GROUP_OPTIONS.map((grp) => (
                      <option key={grp.id} value={grp.id}>
                        {grp.label}
                      </option>
                    ))}
                  </NativeSelect>

                  <button
                    type="button"
                    data-control="compact"
                    onClick={() => toggleDesktopPin(item.id)}
                    title={isDesktopPinned ? 'Unpin from Desktop sidebar top' : 'Pin to Desktop sidebar top'}
                    className={cn(
                      'inline-flex h-9 md:h-8 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors cursor-pointer',
                      isDesktopPinned
                        ? 'border-primary/40 bg-primary/12 text-primary'
                        : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    <Pin className={cn('h-3 w-3', isDesktopPinned && 'fill-current')} />
                    <span className="text-[11px]">Desktop</span>
                  </button>

                  <button
                    type="button"
                    data-control="compact"
                    onClick={() => toggleMobilePin(item.id)}
                    title={isMobilePinned ? 'Unpin from Mobile bottom bar' : 'Pin to Mobile bottom bar'}
                    className={cn(
                      'inline-flex h-9 md:h-8 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors cursor-pointer',
                      isMobilePinned
                        ? 'border-primary/40 bg-primary/12 text-primary'
                        : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <Pin className={cn('h-3 w-3', isMobilePinned && 'fill-current')} />
                    <span className="text-[11px]">Mobile</span>
                  </button>
                </div>
              </div>
            );
          })}

          {filteredItems.length === 0 && (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No modules match &ldquo;{search}&rdquo;.
            </div>
          )}
        </div>

        <DialogFooter className="px-5 py-3.5 border-t border-border bg-card flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetDefaults}
            className="text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Defaults
          </Button>
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSave}>
              Save Navigation
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
