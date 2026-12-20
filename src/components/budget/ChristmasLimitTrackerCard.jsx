import { SlidersHorizontal, AlertTriangle, ArrowUpRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn, formatPeso } from '@/lib/utils';

function barToneClass(status) {
  if (status === 'over_limit') return 'bg-rose-500';
  if (status === 'near_limit') return 'bg-amber-500';
  return 'bg-emerald-500';
}

function softBarToneClass(status) {
  if (status === 'over_limit') return 'bg-rose-500/35';
  if (status === 'near_limit') return 'bg-amber-500/35';
  return 'bg-emerald-500/35';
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
  actualLimitStatus = null,
  totalBudget = 0,
  totalActual = 0,
  totalPlanned = null,
  unpaidPlanned = null,
  byCategory = [],
  fakeMode = false,
  canEdit = false,
  onOpenConfig,
  onOpenAnalytics,
  monthActual = null,
  monthPlanned = null,
  monthLabel = '',
}) {
  const hasWholeLimit = Boolean(limitStatus && limitStatus.limit > 0);
  const cappedCategories = (byCategory || []).filter((c) => (c.limit || 0) > 0);

  const effectivePlanned =
    totalPlanned !== null && totalPlanned !== undefined
      ? Math.max(0, Number(totalPlanned) || 0)
      : Math.max(0, Number(limitStatus?.spent) || 0);
  const effectiveActual = Math.max(0, Number(totalActual) || 0);
  const effectiveBudget = Math.max(0, Number(totalBudget) || 0);
  const effectiveUnpaid =
    unpaidPlanned !== null && unpaidPlanned !== undefined
      ? Math.max(0, Number(unpaidPlanned) || 0)
      : Math.max(0, effectivePlanned - effectiveActual);

  const plannedBarPct = hasWholeLimit
    ? Math.max(0, Math.min(100, limitStatus.barPct ?? (effectivePlanned / limitStatus.limit) * 100))
    : 0;
  const actualBarPct = hasWholeLimit
    ? Math.max(
        0,
        Math.min(
          100,
          actualLimitStatus?.barPct ?? (effectiveActual / limitStatus.limit) * 100
        )
      )
    : 0;
  const actualUsedPct = hasWholeLimit
    ? actualLimitStatus?.usedPct ?? (effectiveActual / limitStatus.limit) * 100
    : 0;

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
              ? `Tracks ${year} Total Planned (Actual paid + Unpaid budgeted) · Alert threshold at ${limitStatus.warningThresholdPct}%${config?.isLegacyFallback ? ' · Using legacy month cap' : ''}`
              : `Set one ceiling for all ${year} Christmas planned & actual expenses plus optional per-category limits`}
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenAnalytics && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onOpenAnalytics}
              className="whitespace-nowrap shrink-0"
            >
              Open Analytics
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          )}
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
        </div>
      </CardHeader>

      <CardContent className="space-y-3.5 border-t border-border pt-3.5">
        {hasWholeLimit ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="font-mono text-lg sm:text-xl font-semibold tabular-nums text-foreground">
                  {formatPeso(effectivePlanned, fakeMode)}
                </span>
                <span className="text-xs font-mono tabular-nums text-muted-foreground">
                  planned of {formatPeso(limitStatus.limit, fakeMode)} limit ({limitStatus.usedPct.toFixed(0)}%)
                </span>
              </div>
              <div className={cn('text-xs font-mono font-semibold tabular-nums', textToneClass(limitStatus.status))}>
                {limitStatus.overBy > 0
                  ? `Over limit by ${formatPeso(limitStatus.overBy, fakeMode)}`
                  : `${formatPeso(limitStatus.remaining, fakeMode)} remaining`}
              </div>
            </div>

            {/* Dual-layer progress bar: translucent Total Planned behind solid Actual Spent */}
            <div className="relative">
              <div className="relative h-2.5 w-full rounded-full bg-secondary overflow-hidden">
                <div
                  aria-label="Total planned progress"
                  className={cn(
                    'absolute inset-y-0 left-0 rounded-full transition-all duration-200',
                    softBarToneClass(limitStatus.status)
                  )}
                  style={{ width: `${plannedBarPct}%` }}
                />
                <div
                  aria-label="Actual spent progress"
                  className={cn(
                    'relative h-full rounded-full transition-all duration-200',
                    barToneClass(limitStatus.status)
                  )}
                  style={{ width: `${actualBarPct}%` }}
                />
              </div>
              <div
                aria-hidden="true"
                title={`Warning threshold: ${limitStatus.warningThresholdPct}%`}
                className="pointer-events-none absolute top-0 bottom-0 w-px bg-foreground/45"
                style={{ left: `${limitStatus.warningThresholdPct}%` }}
              />
            </div>

            {/* Inline unboxed legend & breakdown */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono tabular-nums text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <span
                  aria-hidden="true"
                  className={cn('h-2 w-2 rounded-full shrink-0', barToneClass(limitStatus.status))}
                />
                Actual Spent {formatPeso(effectiveActual, fakeMode)} ({actualUsedPct.toFixed(0)}%)
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={cn('h-2 w-2 rounded-full shrink-0', softBarToneClass(limitStatus.status))}
                />
                Unpaid Planned {formatPeso(effectiveUnpaid, fakeMode)}
              </span>
              {effectiveBudget > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Total Budgeted {formatPeso(effectiveBudget, fakeMode)}</span>
                </>
              )}
            </div>

            {/* Contextual alert / month share line */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              {limitStatus.status === 'over_limit' ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Total planned spending exceeds your {year} limit by {formatPeso(limitStatus.overBy, fakeMode)} (Actual paid {formatPeso(effectiveActual, fakeMode)}). Adjust budgets or raise your limit in Config.
                </span>
              ) : limitStatus.status === 'near_limit' ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Total planned spending is approaching your {year} limit — {formatPeso(limitStatus.remaining, fakeMode)} left before 100%.
                </span>
              ) : (
                <span className="text-muted-foreground">
                  Warning triggers at {formatPeso((limitStatus.limit * limitStatus.warningThresholdPct) / 100, fakeMode)} ({limitStatus.warningThresholdPct}%)
                </span>
              )}

              {(monthPlanned !== null || monthActual !== null) && monthLabel && (
                <span className="font-mono tabular-nums text-muted-foreground">
                  {monthLabel}: Planned {formatPeso(monthPlanned ?? monthActual ?? 0, fakeMode)}
                  {monthActual !== null && monthPlanned !== null && (
                    <> · Actual {formatPeso(monthActual, fakeMode)}</>
                  )}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono tabular-nums">
              <span>
                Total {year} Planned:{' '}
                <span className="font-semibold text-foreground">
                  {formatPeso(effectivePlanned, fakeMode)}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Actual Spent:{' '}
                <span className="font-semibold text-foreground">
                  {formatPeso(effectiveActual, fakeMode)}
                </span>
              </span>
              {effectiveBudget > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Budgeted:{' '}
                    <span className="font-semibold text-foreground">
                      {formatPeso(effectiveBudget, fakeMode)}
                    </span>
                  </span>
                </>
              )}
            </div>
            <p className="text-[11px]">
              Configure a whole-season limit to monitor remaining holiday headroom against both unpaid budgets and actual spending.
            </p>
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
                const st = cat.plannedLimitStatus || cat.limitStatus;
                const catPlanned =
                  cat.planned !== undefined && cat.planned !== null ? cat.planned : cat.actual;
                const catActual = Math.max(0, Number(cat.actual) || 0);
                const catUnpaid = Math.max(0, catPlanned - catActual);
                const catPlannedPct = Math.max(0, Math.min(100, st?.barPct ?? 0));
                const catActualPct =
                  cat.limit > 0
                    ? Math.max(0, Math.min(100, (catActual / cat.limit) * 100))
                    : 0;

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
                        {formatPeso(catPlanned, fakeMode)}
                      </span>
                      <span className="text-muted-foreground">
                        / {formatPeso(cat.limit, fakeMode)}
                      </span>
                    </div>
                    <div className="relative h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                      <div
                        className={cn(
                          'absolute inset-y-0 left-0 rounded-full transition-all',
                          softBarToneClass(st.status)
                        )}
                        style={{ width: `${catPlannedPct}%` }}
                      />
                      <div
                        className={cn(
                          'relative h-full rounded-full transition-all',
                          barToneClass(st.status)
                        )}
                        style={{ width: `${catActualPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-muted-foreground">
                      <span>Actual {formatPeso(catActual, fakeMode)}</span>
                      <span>
                        {catUnpaid > 0
                          ? `Unpaid ${formatPeso(catUnpaid, fakeMode)}`
                          : 'All paid'}
                      </span>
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
