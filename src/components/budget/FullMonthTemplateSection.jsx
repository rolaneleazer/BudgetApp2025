import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { cn, formatPeso } from '@/lib/utils';
import {
  SPLIT_MODES,
  SPLIT_MODE_OPTIONS,
  computeCutoffSplit,
  normalizeMonthlyTemplateItem,
  roundPeso,
  summarizeMonthlyAllocation,
} from '@/lib/budgetTemplateEngine';

const PERCENT_QUICK_PRESETS = [
  { label: '60/40', pct5th: 60 },
  { label: '70/30', pct5th: 70 },
  { label: '40/60', pct5th: 40 },
  { label: '30/70', pct5th: 30 },
];

export function FullMonthTemplateEditor({
  salary5th,
  salary20th,
  onChangeSalary5th,
  onChangeSalary20th,
  monthlyItems = [],
  onUpdateItem,
  onRemoveItem,
  onAddItem,
  newItem,
  onChangeNewItem,
  monthLabel,
  fakeMode = false,
}) {
  const summary = useMemo(
    () => summarizeMonthlyAllocation(monthlyItems, salary5th, salary20th),
    [monthlyItems, salary5th, salary20th]
  );

  const newItemPreview = useMemo(
    () =>
      computeCutoffSplit({
        monthlyTotal: newItem.budget,
        splitMode: newItem.splitMode || SPLIT_MODES.FIFTY_FIFTY,
        pct5th: newItem.pct5th ?? 50,
        amount5th: newItem.amount5th,
      }),
    [newItem]
  );

  const handleSplitModeSelect = (item, nextMode) => {
    const split = computeCutoffSplit({
      monthlyTotal: item.monthlyTotal,
      splitMode: nextMode,
      pct5th: item.pct5th ?? 50,
      amount5th:
        nextMode === SPLIT_MODES.CUSTOM_AMOUNT
          ? item.amount5th
          : undefined,
    });
    onUpdateItem(item.id, split);
  };

  return (
    <div className="space-y-4">
      {/* Live 5th vs 20th Cutoff Balance Summary */}
      <div className="rounded-xl border border-border bg-secondary/20 p-3.5 space-y-2.5">
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div>
            <div className="text-[11px] text-muted-foreground">Full-Month Bills</div>
            <div className="font-mono text-sm font-bold tabular-nums text-foreground mt-0.5">
              {formatPeso(summary.totalMonthly, fakeMode)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">
              5th Payday · {summary.pct5th}%
            </div>
            <div className="font-mono text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {formatPeso(summary.total5th, fakeMode)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-muted-foreground">
              20th Payday · {summary.pct20th}%
            </div>
            <div className="font-mono text-sm font-semibold tabular-nums text-sky-600 dark:text-sky-400 mt-0.5">
              {formatPeso(summary.total20th, fakeMode)}
            </div>
          </div>
        </div>

        {/* Dual-Segment Proportion Bar */}
        <div className="h-2 w-full rounded-full bg-secondary overflow-hidden flex">
          <div
            className="h-full bg-emerald-500 transition-all duration-200"
            style={{ width: `${summary.totalMonthly > 0 ? summary.pct5th : 50}%` }}
          />
          <div
            className="h-full bg-sky-500 transition-all duration-200"
            style={{ width: `${summary.totalMonthly > 0 ? summary.pct20th : 50}%` }}
          />
        </div>
      </div>

      {/* Dual Base Salaries (5th + 20th) */}
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label className="text-xs font-semibold text-foreground">
            Base Salaries (5th &amp; 20th Payday)
          </Label>
          <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
            Full Month: {formatPeso(summary.totalSalary, fakeMode)}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <span className="text-[11px] text-muted-foreground">5th Payday Base</span>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground"
              >
                ₱
              </span>
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={salary5th}
                onChange={(e) => onChangeSalary5th(e.target.value)}
                placeholder="0"
                className="pl-7 h-9 md:h-8 text-xs font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-[11px] text-muted-foreground">20th Payday Base</span>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground"
              >
                ₱
              </span>
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={salary20th}
                onChange={(e) => onChangeSalary20th(e.target.value)}
                placeholder="0"
                className="pl-7 h-9 md:h-8 text-xs font-mono tabular-nums"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Full-Month Bills List with Cutoff Spread Controls */}
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h4 className="text-xs font-semibold text-foreground">
            Full-Month Bills &amp; Cutoff Spread
          </h4>
          <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
            {monthlyItems.length} {monthlyItems.length === 1 ? 'bill' : 'bills'} · {summary.count5th} on 5th · {summary.count20th} on 20th
          </span>
        </div>

        {monthlyItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-secondary/15 px-4 py-5 text-center space-y-1">
            <div className="text-xs font-medium text-foreground">
              No monthly budget items yet
            </div>
            <div className="text-[11px] text-muted-foreground">
              Add a full-month budget below (e.g. Gas ₱4,000 split 50/50) or click Capture from {monthLabel}.
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-border divide-y divide-border/70">
            {monthlyItems.map((rawItem, idx) => {
              const item = normalizeMonthlyTemplateItem(rawItem, idx);
              return (
                <div key={item.id} className="p-3 space-y-2.5">
                  {/* Row 1: Name, Monthly Total, Actual Mode, Delete */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <Input
                      value={rawItem.name}
                      onChange={(e) => onUpdateItem(item.id, { name: e.target.value })}
                      placeholder="Bill name (e.g. Gas, Rent)"
                      className="flex-1 min-w-0 h-9 md:h-8 text-xs font-medium"
                    />
                    <div className="flex items-center gap-1.5">
                      <div className="relative flex-1 sm:w-32 shrink-0">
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
                          aria-label={`${item.name || 'Bill'} monthly total`}
                          value={rawItem.monthlyTotalInput ?? String(item.monthlyTotal)}
                          onChange={(e) => {
                            const val = e.target.value;
                            const nextSplit = computeCutoffSplit({
                              monthlyTotal: val,
                              splitMode: item.splitMode,
                              pct5th: item.pct5th,
                              amount5th:
                                item.splitMode === SPLIT_MODES.CUSTOM_AMOUNT
                                  ? Math.min(Number(val) || 0, item.amount5th)
                                  : undefined,
                            });
                            onUpdateItem(item.id, {
                              ...nextSplit,
                              monthlyTotalInput: val,
                            });
                          }}
                          className="pl-6 pr-8 h-9 md:h-8 text-xs font-mono tabular-nums"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground"
                        >
                          /mo
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateItem(item.id, {
                            defaultActualMode: item.defaultActualMode === 'zero' ? 'same' : 'zero',
                          })
                        }
                        title="Toggle whether Actual starts equal to Budget or ₱0 until spent"
                        className={cn(
                          'h-9 md:h-8 px-2 rounded-md border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0',
                          item.defaultActualMode === 'zero'
                            ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                            : 'border-border bg-secondary/35 text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {item.defaultActualMode === 'zero' ? 'Actual ₱0' : 'Auto-fill'}
                      </button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="iconSm"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                        onClick={() => onRemoveItem(item.id)}
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Row 2: Spread Mode Segmented Selector */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      role="group"
                      aria-label={`Cutoff spread for ${item.name}`}
                      className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-secondary/50 p-0.5 border border-border/70"
                    >
                      {SPLIT_MODE_OPTIONS.map((opt) => {
                        const active = item.splitMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSplitModeSelect(item, opt.id)}
                            className={cn(
                              'min-h-[34px] md:min-h-[28px] px-2.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap',
                              active
                                ? 'bg-background text-foreground shadow-xs'
                                : 'text-muted-foreground hover:text-foreground'
                            )}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Live Split Readout */}
                    <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-muted-foreground">
                      <span>
                        5th{' '}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          {formatPeso(item.amount5th, fakeMode)}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        20th{' '}
                        <strong className="text-sky-600 dark:text-sky-400">
                          {formatPeso(item.amount20th, fakeMode)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Optional Inline Custom ₱ Controls */}
                  {item.splitMode === SPLIT_MODES.CUSTOM_AMOUNT && (
                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <div className="space-y-1">
                        <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                          5th Payday Amount (₱)
                        </span>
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
                            max={item.monthlyTotal}
                            value={item.amount5th}
                            onChange={(e) => {
                              const next5 = roundPeso(
                                Math.max(0, Math.min(item.monthlyTotal, Number(e.target.value) || 0))
                              );
                              onUpdateItem(
                                item.id,
                                computeCutoffSplit({
                                  monthlyTotal: item.monthlyTotal,
                                  splitMode: SPLIT_MODES.CUSTOM_AMOUNT,
                                  amount5th: next5,
                                })
                              );
                            }}
                            className="pl-6 h-9 md:h-8 text-xs font-mono tabular-nums"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-medium text-sky-600 dark:text-sky-400">
                          20th Payday Remainder (₱)
                        </span>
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
                            max={item.monthlyTotal}
                            value={item.amount20th}
                            onChange={(e) => {
                              const next20 = roundPeso(
                                Math.max(0, Math.min(item.monthlyTotal, Number(e.target.value) || 0))
                              );
                              onUpdateItem(
                                item.id,
                                computeCutoffSplit({
                                  monthlyTotal: item.monthlyTotal,
                                  splitMode: SPLIT_MODES.CUSTOM_AMOUNT,
                                  amount5th: null,
                                  amount20th: next20,
                                })
                              );
                            }}
                            className="pl-6 h-9 md:h-8 text-xs font-mono tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Optional Inline Custom % Controls */}
                  {item.splitMode === SPLIT_MODES.CUSTOM_PERCENT && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-muted-foreground">5th %</span>
                        <Input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          max="100"
                          value={item.pct5th}
                          onChange={(e) => {
                            const nextPct = Math.max(
                              0,
                              Math.min(100, Math.round(Number(e.target.value) || 0))
                            );
                            onUpdateItem(
                              item.id,
                              computeCutoffSplit({
                                monthlyTotal: item.monthlyTotal,
                                splitMode: SPLIT_MODES.CUSTOM_PERCENT,
                                pct5th: nextPct,
                              })
                            );
                          }}
                          className="w-16 h-8 text-xs font-mono tabular-nums text-center"
                        />
                        <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                          / 20th: {item.pct20th}%
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        {PERCENT_QUICK_PRESETS.map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() =>
                              onUpdateItem(
                                item.id,
                                computeCutoffSplit({
                                  monthlyTotal: item.monthlyTotal,
                                  splitMode: SPLIT_MODES.CUSTOM_PERCENT,
                                  pct5th: p.pct5th,
                                })
                              )
                            }
                            className={cn(
                              'h-7 px-2 rounded-md border text-[11px] font-mono tabular-nums transition-colors cursor-pointer',
                              item.pct5th === p.pct5th
                                ? 'border-primary bg-primary/12 text-primary font-semibold'
                                : 'border-border bg-secondary/35 text-muted-foreground hover:text-foreground'
                            )}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Quick Add Full-Month Bill Bar */}
        <div className="rounded-xl border border-border bg-secondary/15 p-3 space-y-2">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <Input
              value={newItem.name}
              onChange={(e) => onChangeNewItem({ ...newItem, name: e.target.value })}
              placeholder="Add monthly budget (e.g. Gas, Groceries, Internet)"
              className="flex-1 h-9 md:h-8 text-xs bg-background"
            />
            <div className="flex items-center gap-1.5">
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
                  value={newItem.budget}
                  onChange={(e) => onChangeNewItem({ ...newItem, budget: e.target.value })}
                  placeholder="4000"
                  className="pl-6 h-9 md:h-8 text-xs font-mono tabular-nums bg-background"
                />
              </div>
              <NativeSelect
                aria-label="New bill cutoff spread"
                value={newItem.splitMode || SPLIT_MODES.FIFTY_FIFTY}
                onChange={(e) =>
                  onChangeNewItem({
                    ...newItem,
                    splitMode: e.target.value,
                  })
                }
                className="h-9 md:h-8 text-xs w-28 bg-background"
              >
                {SPLIT_MODE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </NativeSelect>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onAddItem}
                className="shrink-0 whitespace-nowrap h-9 md:h-8"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>
          </div>

          {Number(newItem.budget) > 0 && (
            <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono tabular-nums px-0.5">
              <span>Spread preview</span>
              <span>
                5th <strong className="text-emerald-600 dark:text-emerald-400">{formatPeso(newItemPreview.amount5th, fakeMode)}</strong>
                {' · '}
                20th <strong className="text-sky-600 dark:text-sky-400">{formatPeso(newItemPreview.amount20th, fakeMode)}</strong>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Ephemeral Per-Month Override Editor shown on the "Apply to [Month]" tab.
 * Lets users tweak amounts or cutoff spreads strictly for the target month
 * without altering their saved Master Template.
 */
export function ApplyMonthOverridesPanel({
  monthlyItems = [],
  applyOverrides = {},
  onChangeOverride,
  onResetOverride,
  onResetAllOverrides,
  monthLabel,
  fakeMode = false,
}) {
  const [expanded, setExpanded] = useState(true);
  const overrideCount = Object.keys(applyOverrides || {}).length;

  if (!monthlyItems.length) return null;

  return (
    <div className="rounded-xl border border-border bg-secondary/15 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-border/70">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-primary shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-foreground truncate">
              Adjust for {monthLabel} Only (Optional)
              {overrideCount > 0 && (
                <span className="ml-1.5 font-mono text-[11px] text-amber-600 dark:text-amber-400">
                  · {overrideCount} modified
                </span>
              )}
            </div>
            <div className="text-[11px] text-muted-foreground truncate">
              Tweaks here apply only to {monthLabel} and leave your Master Template untouched.
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {overrideCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onResetAllOverrides}
              className="text-[11px] text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="h-3 w-3" />
              Reset All
            </Button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Collapse per-month adjustments' : 'Expand per-month adjustments'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="divide-y divide-border/60 max-h-[260px] overflow-y-auto">
          {monthlyItems.map((raw, idx) => {
            const base = normalizeMonthlyTemplateItem(raw, idx);
            const ov = applyOverrides?.[base.id];
            const isExcluded = Boolean(ov?.excluded);
            const effective = ov
              ? computeCutoffSplit({
                  monthlyTotal: ov.monthlyTotal !== undefined ? ov.monthlyTotal : base.monthlyTotal,
                  splitMode: ov.splitMode !== undefined ? ov.splitMode : base.splitMode,
                  pct5th: ov.pct5th !== undefined ? ov.pct5th : base.pct5th,
                  amount5th: ov.amount5th !== undefined ? ov.amount5th : base.amount5th,
                  amount20th: ov.amount20th !== undefined ? ov.amount20th : base.amount20th,
                })
              : base;

            return (
              <div
                key={base.id}
                className={cn(
                  'px-3.5 py-2.5 space-y-2 text-xs transition-opacity',
                  isExcluded && 'opacity-50'
                )}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="flex items-center gap-2 min-w-0 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={!isExcluded}
                      onChange={(e) =>
                        onChangeOverride(base.id, {
                          ...(ov || {}),
                          excluded: !e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-border accent-primary shrink-0 cursor-pointer"
                    />
                    <span className={cn('font-medium text-foreground truncate', isExcluded && 'line-through')}>
                      {base.name}
                    </span>
                    {ov && (
                      <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                        {isExcluded ? 'Skipped' : 'Adjusted'}
                      </span>
                    )}
                  </label>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isExcluded && (
                      <>
                        <div className="relative w-24">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-mono text-muted-foreground"
                          >
                            ₱
                          </span>
                          <Input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="any"
                            aria-label={`${base.name} amount for ${monthLabel}`}
                            value={ov?.monthlyTotalInput ?? String(effective.monthlyTotal)}
                            onChange={(e) => {
                              const val = e.target.value;
                              const split = computeCutoffSplit({
                                monthlyTotal: val,
                                splitMode: effective.splitMode,
                                pct5th: effective.pct5th,
                                amount5th:
                                  effective.splitMode === SPLIT_MODES.CUSTOM_AMOUNT
                                    ? Math.min(Number(val) || 0, effective.amount5th)
                                    : undefined,
                              });
                              onChangeOverride(base.id, {
                                ...(ov || {}),
                                ...split,
                                monthlyTotalInput: val,
                                excluded: false,
                              });
                            }}
                            className="pl-5 h-8 text-xs font-mono tabular-nums bg-background"
                          />
                        </div>

                        <NativeSelect
                          aria-label={`${base.name} cutoff spread for ${monthLabel}`}
                          value={effective.splitMode}
                          onChange={(e) => {
                            const nextMode = e.target.value;
                            const split = computeCutoffSplit({
                              monthlyTotal: effective.monthlyTotal,
                              splitMode: nextMode,
                              pct5th: effective.pct5th,
                              amount5th:
                                nextMode === SPLIT_MODES.CUSTOM_AMOUNT
                                  ? effective.amount5th
                                  : undefined,
                            });
                            onChangeOverride(base.id, {
                              ...(ov || {}),
                              ...split,
                              excluded: false,
                            });
                          }}
                          className="h-8 text-[11px] w-24 bg-background"
                        >
                          {SPLIT_MODE_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.shortLabel}
                            </option>
                          ))}
                        </NativeSelect>
                      </>
                    )}

                    {ov && (
                      <button
                        type="button"
                        onClick={() => onResetOverride(base.id)}
                        className="text-[11px] font-medium text-muted-foreground hover:text-foreground px-1.5 py-1 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {/* Custom ₱ / Custom % inline adjuster inside Apply override row */}
                {!isExcluded && effective.splitMode === SPLIT_MODES.CUSTOM_AMOUNT && (
                  <div className="flex flex-wrap items-center gap-2 pl-6 text-[11px]">
                    <span className="text-muted-foreground">5th ₱</span>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max={effective.monthlyTotal}
                      value={effective.amount5th}
                      onChange={(e) => {
                        const next5 = roundPeso(
                          Math.max(0, Math.min(effective.monthlyTotal, Number(e.target.value) || 0))
                        );
                        onChangeOverride(base.id, {
                          ...(ov || {}),
                          ...computeCutoffSplit({
                            monthlyTotal: effective.monthlyTotal,
                            splitMode: SPLIT_MODES.CUSTOM_AMOUNT,
                            amount5th: next5,
                          }),
                          excluded: false,
                        });
                      }}
                      className="w-20 h-7 text-xs font-mono tabular-nums bg-background"
                    />
                    <span className="text-muted-foreground">
                      · 20th:{' '}
                      <strong className="font-mono tabular-nums text-sky-600 dark:text-sky-400">
                        {formatPeso(effective.amount20th, fakeMode)}
                      </strong>
                    </span>
                  </div>
                )}

                {!isExcluded && effective.splitMode === SPLIT_MODES.CUSTOM_PERCENT && (
                  <div className="flex flex-wrap items-center gap-2 pl-6 text-[11px]">
                    <span className="text-muted-foreground">5th %</span>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      max="100"
                      value={effective.pct5th}
                      onChange={(e) => {
                        const nextPct = Math.max(
                          0,
                          Math.min(100, Math.round(Number(e.target.value) || 0))
                        );
                        onChangeOverride(base.id, {
                          ...(ov || {}),
                          ...computeCutoffSplit({
                            monthlyTotal: effective.monthlyTotal,
                            splitMode: SPLIT_MODES.CUSTOM_PERCENT,
                            pct5th: nextPct,
                          }),
                          excluded: false,
                        });
                      }}
                      className="w-16 h-7 text-xs font-mono tabular-nums text-center bg-background"
                    />
                    <span className="font-mono tabular-nums text-muted-foreground">
                      5th {formatPeso(effective.amount5th, fakeMode)} · 20th{' '}
                      {formatPeso(effective.amount20th, fakeMode)}
                    </span>
                  </div>
                )}

                {!isExcluded &&
                  effective.splitMode !== SPLIT_MODES.CUSTOM_AMOUNT &&
                  effective.splitMode !== SPLIT_MODES.CUSTOM_PERCENT && (
                    <div className="pl-6 text-[11px] font-mono tabular-nums text-muted-foreground">
                      5th{' '}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        {formatPeso(effective.amount5th, fakeMode)}
                      </strong>
                      {' · '}
                      20th{' '}
                      <strong className="text-sky-600 dark:text-sky-400">
                        {formatPeso(effective.amount20th, fakeMode)}
                      </strong>
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
