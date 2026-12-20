import { SlidersHorizontal, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn, formatPeso } from '@/lib/utils';

function barToneClass(status) {
  if (status === 'over_limit') return 'bg-rose-500';
  if (status === 'near_limit') return 'bg-amber-500';
  return 'bg-emerald-500';
}

function textToneClass(status) {
  if (status === 'over_limit') return 'text-rose-600 dark:text-rose-400';
  if (status === 'near_limit') return 'text-amber-600 dark:text-amber-400';
  if (status === 'on_track') return 'text-emerald-600 dark:text-emerald-400';
  return 'text-muted-foreground';
}

export default function ChristmasLimitTrackerCard({
  year,
  config,
  limitStatus,
  byCategory = [],
  fakeMode = false,
  canEdit = false,
  onOpenConfig,
  monthActual = null,
  monthLabel = '',
}) {
  const hasWholeLimit = limitStatus && limitStatus.limit > 0;
  const cappedCategories = (byCategory || []).filter((c) => (c.limit || 0) > 0);

  return (
    <Card>
      <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 space-y-0">
        <div className="min-w-0">
          <CardTitle className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm sm:text-base">
            <span>Whole Season Budget Limit ({year})</span>
            {hasWholeLimit && (
              <>
                <span aria-hidden="true" className="text-muted-foreground">·</span>
                <span className={cn('text-xs font-semibold', textToneClass(limitStatus.status))}>
                  {limitStatus.statusLabel}
                </span>
              </>
            )}
          </CardTitle>
          <CardDescription className="mt-0.5">
            {hasWholeLimit
              ? `Tracks all ${year} Christmas spending combined · Alert threshold at ${limitStatus.warningThresholdPct}%${config?.isLegacyFallback ? ' · Using legacy month cap' : ''}`
              : `Set one ceiling for all ${year} Christmas expenses plus optional per-category limits`}
          </CardDescription>
        </div>
        {canEdit && onOpenConfig && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenConfig}
            className="whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {hasWholeLimit ? 'Budget Config' : 'Set Budget Limit'}
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-3.5 border-t border-border pt-3.5">
        {hasWholeLimit ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="font-mono text-lg sm:text-xl font-semibold tabular-nums text-foreground">
                  {formatPeso(limitStatus.spent, fakeMode)}
                </span>
                <span className="text-xs font-mono tabular-nums text-muted-foreground">
                  of {formatPeso(limitStatus.limit, fakeMode)} limit ({limitStatus.usedPct.toFixed(0)}%)
                </span>
              </div>
              <div className={cn('text-xs font-mono font-semibold tabular-nums', textToneClass(limitStatus.status))}>
                {limitStatus.overBy > 0
                  ? `Over limit by ${formatPeso(limitStatus.overBy, fakeMode)}`
                  : `${formatPeso(limitStatus.remaining, fakeMode)} remaining`}
              </div>
            </div>

            {/* Progress bar with threshold marker */}
            <div className="relative">
              <div className="h-2.5 w-full rounded-full bg-secondary overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-200',
                    barToneClass(limitStatus.status)
                  )}
                  style={{ width: `${Math.max(0, Math.min(100, limitStatus.barPct))}%` }}
                />
              </div>
              <div
                aria-hidden="true"
                title={`Warning threshold: ${limitStatus.warningThresholdPct}%`}
                className="pointer-events-none absolute top-0 bottom-0 w-px bg-foreground/45"
                style={{ left: `${limitStatus.warningThresholdPct}%` }}
              />
            </div>

            {/* Contextual alert / month share line */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              {limitStatus.status === 'over_limit' ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Spending exceeded your {year} limit by {formatPeso(limitStatus.overBy, fakeMode)}. You can keep logging items or adjust your limit in Config.
                </span>
              ) : limitStatus.status === 'near_limit' ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Approaching your {year} limit — {formatPeso(limitStatus.remaining, fakeMode)} left before 100%.
                </span>
              ) : (
                <span className="text-muted-foreground">
                  Warning triggers at {formatPeso((limitStatus.limit * limitStatus.warningThresholdPct) / 100, fakeMode)} ({limitStatus.warningThresholdPct}%)
                </span>
              )}

              {monthActual !== null && monthLabel && (
                <span className="font-mono tabular-nums text-muted-foreground">
                  {monthLabel}: {formatPeso(monthActual, fakeMode)}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Total {year} Christmas spending so far:{' '}
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {formatPeso(limitStatus?.spent || 0, fakeMode)}
              </span>
              . Configure a whole-season limit to monitor remaining holiday headroom automatically.
            </span>
          </div>
        )}

        {/* Per-category caps strip (only shown for categories that have configured limits) */}
        {cappedCategories.length > 0 && (
          <div className="pt-3 border-t border-border space-y-2">
            <div className="text-[11px] font-medium text-muted-foreground">
              Category Caps ({cappedCategories.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {cappedCategories.map((cat) => {
                const st = cat.limitStatus;
                return (
                  <div
                    key={cat.key}
                    className="rounded-lg border border-border bg-secondary/20 px-3 py-2 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-foreground truncate">{cat.shortLabel}</span>
                      <span className={cn('text-[11px] font-medium shrink-0', textToneClass(st.status))}>
                        {st.statusLabel}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 text-[11px] font-mono tabular-nums">
                      <span className="text-foreground font-semibold">
                        {formatPeso(cat.actual, fakeMode)}
                      </span>
                      <span className="text-muted-foreground">
                        / {formatPeso(cat.limit, fakeMode)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                      <div
                        className={cn('h-full rounded-full transition-all', barToneClass(st.status))}
                        style={{ width: `${Math.max(0, Math.min(100, st.barPct))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
