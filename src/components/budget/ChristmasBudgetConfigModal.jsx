import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { SlidersHorizontal, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  CHRISTMAS_CATEGORIES,
  CHRISTMAS_FUNDING_SOURCES,
  cn,
  evaluateBudgetLimitStatus,
  formatPeso,
  getChristmasYearConfig,
} from '@/lib/utils';

const THRESHOLD_PRESETS = [70, 80, 90];

export default function ChristmasBudgetConfigModal({
  open,
  onOpenChange,
  year,
  budgetData = {},
  setBudgetData,
  yearSpent = 0,
  yearPlanned = null,
  categorySpentByKey = {},
  categoryPlannedByKey = null,
  fakeMode = false,
  readOnly = false,
  canWrite = true,
}) {
  const savedConfig = useMemo(
    () => getChristmasYearConfig(budgetData, year),
    [budgetData, year]
  );

  const [wholeLimit, setWholeLimit] = useState('');
  const [thresholdPct, setThresholdPct] = useState('80');
  const [catLimits, setCatLimits] = useState({});
  const [defaultSource, setDefaultSource] = useState('13th_month');

  useEffect(() => {
    if (!open) return;
    setWholeLimit(
      savedConfig.effectiveWholeBudgetLimit > 0
        ? String(savedConfig.effectiveWholeBudgetLimit)
        : ''
    );
    setThresholdPct(String(savedConfig.warningThresholdPct || 80));
    const nextCats = {};
    CHRISTMAS_CATEGORIES.forEach((c) => {
      const val = savedConfig.categoryLimits[c.key] || 0;
      nextCats[c.key] = val > 0 ? String(val) : '';
    });
    setCatLimits(nextCats);
    setDefaultSource(savedConfig.defaultFundingSource || '13th_month');
  }, [open, savedConfig]);

  const parsedWhole = Math.max(0, Number(wholeLimit) || 0);
  const parsedThreshold = Math.min(99, Math.max(1, Math.round(Number(thresholdPct) || 80)));

  const categorySum = useMemo(
    () =>
      CHRISTMAS_CATEGORIES.reduce(
        (sum, c) => sum + Math.max(0, Number(catLimits[c.key]) || 0),
        0
      ),
    [catLimits]
  );

  const effectiveYearPlanned =
    yearPlanned !== null && yearPlanned !== undefined ? yearPlanned : yearSpent;

  const liveStatus = useMemo(
    () => evaluateBudgetLimitStatus(effectiveYearPlanned, parsedWhole, parsedThreshold),
    [effectiveYearPlanned, parsedWhole, parsedThreshold]
  );

  const handleSave = (e) => {
    e.preventDefault();
    if (readOnly || !canWrite || typeof setBudgetData !== 'function') return;

    const cleanCategoryLimits = {};
    CHRISTMAS_CATEGORIES.forEach((c) => {
      cleanCategoryLimits[c.key] = Math.max(0, Number(catLimits[c.key]) || 0);
    });

    const yrKey = String(year);
    setBudgetData((prev) => ({
      ...(prev || {}),
      christmasConfig: {
        ...(prev?.christmasConfig || {}),
        [yrKey]: {
          wholeBudgetLimit: parsedWhole,
          warningThresholdPct: parsedThreshold,
          categoryLimits: cleanCategoryLimits,
          defaultFundingSource: defaultSource,
          updatedAt: new Date().toISOString(),
        },
      },
    }));

    onOpenChange(false);
    toast.success(
      parsedWhole > 0
        ? `${year} Christmas budget limit saved (${formatPeso(parsedWhole, fakeMode)})`
        : `${year} Christmas budget config updated`
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-lg max-h-[90dvh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 pt-5 pb-3 border-b border-border shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-primary shrink-0" />
            <span>Christmas Budget Config ({year})</span>
          </DialogTitle>
          <DialogDescription>
            Set your whole-season holiday spending ceiling, alert threshold, and optional per-category limits.
          </DialogDescription>
        </DialogHeader>

        <form
          id="christmas-config-form"
          onSubmit={handleSave}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-5"
        >
          {/* Whole Season Budget Limit */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="xmas-whole-limit">Whole Season Budget Limit (₱)</Label>
              <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                Planned: {formatPeso(effectiveYearPlanned, fakeMode)} · Actual: {formatPeso(yearSpent, fakeMode)}
              </span>
            </div>
            <Input
              id="xmas-whole-limit"
              type="number"
              min="0"
              step="any"
              value={wholeLimit}
              onChange={(e) => setWholeLimit(e.target.value)}
              placeholder="e.g. 50000 (leave blank for no limit)"
              className="font-mono"
            />
            {parsedWhole > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                <span
                  className={cn(
                    'font-medium',
                    liveStatus.status === 'over_limit'
                      ? 'text-rose-600 dark:text-rose-400'
                      : liveStatus.status === 'near_limit'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                  )}
                >
                  {liveStatus.statusLabel} · {liveStatus.usedPct.toFixed(0)}% used
                </span>
                <span className="text-muted-foreground">
                  {liveStatus.overBy > 0
                    ? `Over by ${formatPeso(liveStatus.overBy, fakeMode)}`
                    : `${formatPeso(liveStatus.remaining, fakeMode)} remaining`}
                </span>
              </div>
            )}
          </div>

          {/* Warning Threshold */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="xmas-warning-threshold">Warning Threshold (%)</Label>
              <div className="flex items-center gap-1">
                {THRESHOLD_PRESETS.map((pct) => {
                  const active = parsedThreshold === pct;
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setThresholdPct(String(pct))}
                      className={cn(
                        'px-2 py-1 text-[11px] font-mono font-medium rounded-md border transition-colors cursor-pointer',
                        active
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {pct}%
                    </button>
                  );
                })}
              </div>
            </div>
            <Input
              id="xmas-warning-threshold"
              type="number"
              min="1"
              max="99"
              step="1"
              value={thresholdPct}
              onChange={(e) => setThresholdPct(e.target.value)}
              className="font-mono"
            />
            <p className="text-[11px] text-muted-foreground">
              Shows a Near Limit warning at {parsedThreshold}% and an Over Limit alert above 100% (saving always stays allowed).
            </p>
          </div>

          {/* Optional Per-Category Limits */}
          <div className="space-y-2.5 rounded-lg border border-border bg-secondary/20 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-foreground">
                  Optional Per-Category Limits
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Leave any category blank to track it only under the whole-season limit
                </div>
              </div>
              {categorySum > 0 && categorySum !== parsedWhole && (
                <button
                  type="button"
                  onClick={() => setWholeLimit(String(categorySum))}
                  className="text-[11px] font-medium text-primary hover:underline cursor-pointer whitespace-nowrap"
                >
                  Match whole limit ({formatPeso(categorySum, fakeMode)})
                </button>
              )}
            </div>

            <div className="space-y-2 pt-1">
              {CHRISTMAS_CATEGORIES.map((cat) => {
                const spent = Math.max(0, Number(categorySpentByKey[cat.key]) || 0);
                const planned =
                  categoryPlannedByKey && categoryPlannedByKey[cat.key] !== undefined
                    ? Math.max(0, Number(categoryPlannedByKey[cat.key]) || 0)
                    : spent;
                return (
                  <div
                    key={cat.key}
                    className="grid grid-cols-12 items-center gap-2"
                  >
                    <div className="col-span-6 min-w-0">
                      <Label
                        htmlFor={`xmas-cat-limit-${cat.key}`}
                        className="text-xs font-medium text-foreground block truncate"
                      >
                        {cat.label}
                      </Label>
                      <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                        Planned {formatPeso(planned, fakeMode)} · Actual {formatPeso(spent, fakeMode)}
                      </span>
                    </div>
                    <div className="col-span-6">
                      <Input
                        id={`xmas-cat-limit-${cat.key}`}
                        type="number"
                        min="0"
                        step="any"
                        value={catLimits[cat.key] ?? ''}
                        onChange={(e) =>
                          setCatLimits((prev) => ({
                            ...prev,
                            [cat.key]: e.target.value,
                          }))
                        }
                        placeholder="No cap"
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {categorySum > 0 && (
              <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-muted-foreground">
                  Sum of category limits
                </span>
                <span className="font-mono font-medium tabular-nums text-foreground">
                  {formatPeso(categorySum, fakeMode)}
                  {parsedWhole > 0 && (
                    <span className="text-muted-foreground">
                      {' '}
                      / {formatPeso(parsedWhole, fakeMode)} whole limit
                    </span>
                  )}
                </span>
              </div>
            )}

            {parsedWhole > 0 && categorySum > parsedWhole && (
              <div className="flex items-start gap-2 text-[11px] text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>
                  Your category caps total {formatPeso(categorySum - parsedWhole, fakeMode)} more than your whole-season limit.
                </span>
              </div>
            )}
          </div>

          {/* Default Funding Source */}
          <div className="space-y-1.5">
            <Label htmlFor="xmas-default-source">Default Funding Source for New Items</Label>
            <NativeSelect
              id="xmas-default-source"
              value={defaultSource}
              onChange={(e) => setDefaultSource(e.target.value)}
            >
              {CHRISTMAS_FUNDING_SOURCES.map((src) => (
                <option key={src.key} value={src.key}>
                  {src.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </form>

        <div className="border-t border-border bg-card px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:py-3.5 shrink-0">
          <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="w-full sm:w-auto order-2 sm:order-1 min-h-[44px] sm:min-h-[38px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="christmas-config-form"
              disabled={readOnly || !canWrite}
              className="w-full sm:w-auto order-1 sm:order-2 min-h-[44px] sm:min-h-[38px]"
            >
              Save Config
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
