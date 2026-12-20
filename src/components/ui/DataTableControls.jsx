import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Filter,
  GripVertical,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox, TableCell, TableHead } from '@/components/ui/primitives';
import { isColumnFilterActive } from '@/lib/tableEngine';
import { cn } from '@/lib/utils';

export function TableDragHead({ className }) {
  return (
    <TableHead
      className={cn('w-8 px-1.5 text-center', className)}
      aria-label="Manual row order"
    >
      <span className="sr-only">Order</span>
    </TableHead>
  );
}

export function TableDragCell({ handleProps, className }) {
  const {
    disabled,
    isSortedLocked,
    onPointerDown,
    onPointerUp,
    onMouseLeave,
    onKeyDown,
    onSwitchToManual,
  } = handleProps || {};

  if (isSortedLocked) {
    return (
      <TableCell className={cn('w-8 px-1.5 text-center align-middle', className)}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSwitchToManual?.();
          }}
          title="Column sort is active — click to switch back to Manual Order to drag rows"
          aria-label="Switch back to manual row order"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground/45 hover:text-primary hover:bg-secondary/70 transition-colors cursor-pointer"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
      </TableCell>
    );
  }

  return (
    <TableCell className={cn('w-8 px-1.5 text-center align-middle', className)}>
      <button
        type="button"
        disabled={disabled}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onMouseLeave={onMouseLeave}
        onKeyDown={onKeyDown}
        title={disabled ? 'Reordering unavailable' : 'Drag to reorder row (or focus and press Up/Down arrows)'}
        aria-label="Drag to reorder row"
        className={cn(
          'inline-flex h-7 w-7 items-center justify-center rounded transition-colors',
          disabled
            ? 'text-muted-foreground/25 cursor-not-allowed'
            : 'text-muted-foreground/65 hover:text-foreground hover:bg-secondary cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
        )}
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>
    </TableCell>
  );
}

export function getDragRowClassName({ isDragging, isDropTarget, dropPosition }) {
  return cn(
    isDragging && 'opacity-45 bg-secondary/40',
    isDropTarget && dropPosition === 'top' && 'shadow-[inset_0_2px_0_0_var(--primary)]',
    isDropTarget && dropPosition === 'bottom' && 'shadow-[inset_0_-2px_0_0_var(--primary)]'
  );
}

function ColumnFilterPopover({
  anchorEl,
  col,
  filter,
  options = [],
  sortState,
  onSetSort,
  onChangeFilter,
  onClearFilter,
  onClose,
}) {
  const popRef = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0, ready: false });
  const [optSearch, setOptSearch] = useState('');

  const type = col.type || 'text';
  const curFilter = filter || {};

  useLayoutEffect(() => {
    if (!anchorEl) return;
    const updatePosition = () => {
      const rect = anchorEl.getBoundingClientRect();
      const popWidth = 264;
      const estHeight = 320;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let left = col.align === 'right' ? rect.right - popWidth : rect.left;
      left = Math.max(12, Math.min(left, vw - popWidth - 12));
      let top = rect.bottom + 6;
      if (top + estHeight > vh - 12 && rect.top - estHeight - 6 > 12) {
        top = Math.max(12, rect.top - estHeight - 6);
      }
      setPos({ top, left, ready: true });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [anchorEl, col.align]);

  useEffect(() => {
    const onDown = (e) => {
      if (
        popRef.current &&
        !popRef.current.contains(e.target) &&
        anchorEl &&
        !anchorEl.contains(e.target)
      ) {
        onClose();
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [anchorEl, onClose]);

  const filteredOptions = useMemo(() => {
    const q = optSearch.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, optSearch]);

  const selectedValues = Array.isArray(curFilter.values) ? curFilter.values : [];
  const hasFilter = isColumnFilterActive(curFilter);
  const isSortedAsc = sortState?.key === col.key && sortState?.dir === 'asc';
  const isSortedDesc = sortState?.key === col.key && sortState?.dir === 'desc';

  const toggleSelectVal = (val) => {
    const next = selectedValues.includes(val)
      ? selectedValues.filter((v) => v !== val)
      : [...selectedValues, val];
    onChangeFilter(next.length > 0 ? { values: next } : null);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={popRef}
      role="dialog"
      aria-label={`Sort and filter ${col.label}`}
      style={{
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        width: 264,
        zIndex: 70,
        opacity: pos.ready ? 1 : 0,
      }}
      className="rounded-lg border border-border bg-popover text-popover-foreground shadow-lg p-3 space-y-3 text-xs"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-border">
        <span className="font-semibold text-foreground truncate">{col.label}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close column menu"
          className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Quick Sort Controls */}
      {col.sortable !== false && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-muted-foreground">Sort Order</div>
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => onSetSort(col.key, 'asc')}
              className={cn(
                'inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                isSortedAsc
                  ? 'border-primary bg-primary/10 text-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              <ArrowUp className="h-3 w-3" />
              Asc
            </button>
            <button
              type="button"
              onClick={() => onSetSort(col.key, 'desc')}
              className={cn(
                'inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                isSortedDesc
                  ? 'border-primary bg-primary/10 text-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              <ArrowDown className="h-3 w-3" />
              Desc
            </button>
            <button
              type="button"
              onClick={() => onSetSort(null, null)}
              className={cn(
                'inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                !isSortedAsc && !isSortedDesc
                  ? 'border-primary bg-primary/10 text-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              Manual
            </button>
          </div>
        </div>
      )}

      {/* Column Filter Body */}
      {col.filterable !== false && (
        <div className="space-y-2 pt-2 border-t border-border">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-muted-foreground">Filter</span>
            {hasFilter && (
              <button
                type="button"
                onClick={onClearFilter}
                className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {type === 'text' && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                autoFocus
                value={curFilter.query || ''}
                onChange={(e) =>
                  onChangeFilter(e.target.value ? { query: e.target.value } : null)
                }
                placeholder={`Contains in ${col.label.toLowerCase()}...`}
                className="h-8 pl-8 text-xs"
              />
            </div>
          )}

          {(type === 'select' || type === 'boolean') && (
            <div className="space-y-2">
              {options.length > 6 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                  <Input
                    value={optSearch}
                    onChange={(e) => setOptSearch(e.target.value)}
                    placeholder="Find value..."
                    className="h-7 pl-7 text-xs"
                  />
                </div>
              )}

              <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                {filteredOptions.length === 0 ? (
                  <div className="py-2 text-center text-[11px] text-muted-foreground">
                    No matching values
                  </div>
                ) : (
                  filteredOptions.map((opt) => {
                    const checked = selectedValues.includes(opt.value);
                    return (
                      <label
                        key={opt.value}
                        className="flex items-center justify-between gap-2 rounded px-1.5 py-1 hover:bg-secondary/60 cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleSelectVal(opt.value)}
                          />
                          <span className="truncate text-foreground">{opt.label}</span>
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-muted-foreground shrink-0">
                          {opt.count}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>

              {options.length > 1 && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-border text-[11px]">
                  <button
                    type="button"
                    onClick={() => onChangeFilter({ values: options.map((o) => o.value) })}
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={onClearFilter}
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              )}
            </div>
          )}

          {type === 'number' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Min</span>
                  <Input
                    type="number"
                    step="any"
                    value={curFilter.min ?? ''}
                    onChange={(e) =>
                      onChangeFilter({ ...curFilter, min: e.target.value })
                    }
                    placeholder="Any"
                    className="h-8 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Max</span>
                  <Input
                    type="number"
                    step="any"
                    value={curFilter.max ?? ''}
                    onChange={(e) =>
                      onChangeFilter({ ...curFilter, max: e.target.value })
                    }
                    placeholder="Any"
                    className="h-8 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { key: 'gt0', label: '> 0' },
                  { key: 'eq0', label: '= 0' },
                  { key: 'lt0', label: '< 0' },
                ].map((preset) => {
                  const active = curFilter.preset === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() =>
                        onChangeFilter({
                          ...curFilter,
                          preset: active ? undefined : preset.key,
                        })
                      }
                      className={cn(
                        'rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer',
                        active
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {type === 'date' && (
            <div className="space-y-2">
              <div className="space-y-1">
                <span className="text-[10px] text-muted-foreground">From</span>
                <Input
                  type={col.dateGranularity === 'month' ? 'month' : 'date'}
                  value={curFilter.from || ''}
                  onChange={(e) =>
                    onChangeFilter({ ...curFilter, from: e.target.value })
                  }
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <span className="text-[10px] text-muted-foreground">To</span>
                <Input
                  type={col.dateGranularity === 'month' ? 'month' : 'date'}
                  value={curFilter.to || ''}
                  onChange={(e) =>
                    onChangeFilter({ ...curFilter, to: e.target.value })
                  }
                  className="h-8 font-mono text-xs"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>,
    document.body
  );
}

export function SortableFilterableHead({
  col,
  table,
  className,
  children,
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);

  const isSorted = table.sortState?.key === col.key && Boolean(table.sortState?.dir);
  const sortDir = isSorted ? table.sortState.dir : null;
  const filter = table.filters?.[col.key];
  const hasFilter = isColumnFilterActive(filter);
  const alignRight = col.align === 'right';
  const canSort = col.sortable !== false;
  const canFilter = col.filterable !== false;

  return (
    <TableHead className={cn(alignRight && 'text-right', className)}>
      <div
        className={cn(
          'inline-flex items-center gap-1 whitespace-nowrap',
          alignRight && 'justify-end'
        )}
      >
        {canSort ? (
          <button
            type="button"
            onClick={() => table.toggleSort(col.key)}
            title={`Sort by ${col.label} (Asc → Desc → Manual)`}
            className={cn(
              'inline-flex items-center gap-1 rounded px-1 -mx-1 py-0.5 transition-colors cursor-pointer whitespace-nowrap hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isSorted ? 'text-primary font-semibold' : 'text-inherit'
            )}
          >
            <span>{children || col.label}</span>
            {sortDir === 'asc' ? (
              <ArrowUp className="h-3 w-3 shrink-0 text-primary" />
            ) : sortDir === 'desc' ? (
              <ArrowDown className="h-3 w-3 shrink-0 text-primary" />
            ) : (
              <ArrowUpDown className="h-3 w-3 shrink-0 opacity-40" />
            )}
          </button>
        ) : (
          <span>{children || col.label}</span>
        )}

        {canFilter && (
          <button
            ref={btnRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpen((v) => !v);
            }}
            title={`Filter ${col.label}`}
            aria-label={`Filter ${col.label}`}
            aria-expanded={open}
            className={cn(
              'inline-flex h-5 w-5 items-center justify-center rounded transition-colors cursor-pointer shrink-0',
              hasFilter || open
                ? 'text-primary bg-primary/12'
                : 'text-muted-foreground/50 hover:text-foreground hover:bg-secondary/80'
            )}
          >
            <Filter className="h-3 w-3" />
          </button>
        )}
      </div>

      {open && (
        <ColumnFilterPopover
          anchorEl={btnRef.current}
          col={col}
          filter={filter}
          options={table.columnOptionsMap?.[col.key] || []}
          sortState={table.sortState}
          onSetSort={(k, d) => {
            table.setSortDirect(k, d);
          }}
          onChangeFilter={(next) => table.setColumnFilter(col.key, next)}
          onClearFilter={() => table.clearColumnFilter(col.key)}
          onClose={() => setOpen(false)}
        />
      )}
    </TableHead>
  );
}

export function TableActiveControlsBar({ table, className }) {
  const hasSort = !table.isManualOrder && Boolean(table.activeSortColumn);
  const hasFilters = table.activeFilterCount > 0;
  if (!hasSort && !hasFilters) return null;

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/25 px-3.5 py-2 text-xs',
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0">
        {hasSort && (
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <span className="text-muted-foreground">Sorted by</span>
            <span className="font-medium text-primary">
              {table.activeSortColumn.label} ({table.sortState.dir === 'asc' ? 'Asc' : 'Desc'})
            </span>
            <button
              type="button"
              onClick={table.resetToManualOrder}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground underline-offset-2 hover:underline cursor-pointer whitespace-nowrap ml-1"
            >
              <RotateCcw className="h-3 w-3" />
              Manual Order
            </button>
          </span>
        )}

        {hasSort && hasFilters && (
          <span aria-hidden="true" className="text-muted-foreground/50">·</span>
        )}

        {table.activeFiltersList.map((af) => (
          <button
            key={af.key}
            type="button"
            onClick={() => table.clearColumnFilter(af.key)}
            title={`Remove filter: ${af.label}`}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-foreground hover:border-primary/50 transition-colors cursor-pointer"
          >
            <span className="truncate max-w-[200px]">{af.label}</span>
            <X className="h-3 w-3 text-muted-foreground shrink-0" />
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          {table.filteredCount} of {table.totalCount} rows
        </span>
        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={table.clearAllFilters}
            className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
          >
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
