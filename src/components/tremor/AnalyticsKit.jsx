import { useId } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Eye, EyeOff } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/primitives';
import { cn, formatCompactPeso, formatPeso } from '@/lib/utils';

const CHART_PALETTE = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
];

const TONE_TEXT = {
  neutral: 'text-muted-foreground',
  positive: 'text-emerald-600 dark:text-emerald-400',
  negative: 'text-rose-600 dark:text-rose-400',
  warning: 'text-amber-600 dark:text-amber-400',
  info: 'text-blue-600 dark:text-blue-400',
};

export function KpiCard({
  label,
  value,
  subtext,
  tone = 'neutral',
  masked = false,
  onToggleMask,
  progress,
  progressClassName,
  className,
  onClick,
}) {
  const Interactive = onClick ? 'button' : 'div';
  return (
    <Card
      className={cn(
        'transition-all duration-150',
        onClick && 'hover:border-primary/40 active:scale-[0.985] cursor-pointer text-left w-full',
        className
      )}
    >
      <Interactive
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        className="block w-full p-4 md:p-5 text-left"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground truncate">{label}</span>
          {onToggleMask && (
            <span
              role="button"
              tabIndex={0}
              aria-label={masked ? `Show ${label}` : `Hide ${label}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleMask();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleMask();
                }
              }}
              className="inline-flex h-9 w-9 -mr-1.5 -my-1.5 md:mr-0 md:my-0 md:h-7 md:w-7 items-center justify-center rounded-xl md:rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground active:scale-95 transition-all"
            >
              {masked ? <EyeOff className="h-4 w-4 md:h-3.5 md:w-3.5" /> : <Eye className="h-4 w-4 md:h-3.5 md:w-3.5" />}
            </span>
          )}
        </div>
        <div className="mt-2 font-mono text-xl sm:text-2xl font-semibold tracking-tight text-foreground tabular-nums truncate">
          {value}
        </div>
        {subtext && (
          <div className={cn('mt-1.5 text-xs font-medium truncate', TONE_TEXT[tone] || TONE_TEXT.neutral)}>
            {subtext}
          </div>
        )}
        {typeof progress === 'number' && (
          <Progress value={progress} className="mt-3 h-1.5" indicatorClassName={progressClassName} />
        )}
      </Interactive>
    </Card>
  );
}

function ChartTooltipContent({ active, payload, label, masked, valueFormatter }) {
  if (!active || !payload?.length) return null;
  const fmt = valueFormatter || ((v) => formatPeso(v, masked));
  return (
    <div className="rounded-xl border border-border/80 bg-popover/95 backdrop-blur-md px-3 py-2 text-xs shadow-lg">
      {label && <div className="mb-1.5 font-medium text-foreground">{label}</div>}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={`${entry.dataKey}-${idx}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="h-2 w-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || CHART_PALETTE[idx % CHART_PALETTE.length] }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {fmt(entry.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AreaChartCard({
  title,
  description,
  data = [],
  index = 'label',
  categories = [],
  height = 260,
  masked = false,
  headerAction,
  emptyMessage = 'No trend snapshots available yet.',
}) {
  const uid = useId().replace(/:/g, '');
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription className="mt-0.5">{description}</CardDescription>}
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <div className="flex items-center justify-center text-xs text-muted-foreground" style={{ height }}>
            {emptyMessage}
          </div>
        ) : (
          <>
            <div style={{ width: '100%', height }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                  <defs>
                    {categories.map((cat, idx) => {
                      const color = cat.color || CHART_PALETTE[idx % CHART_PALETTE.length];
                      return (
                        <linearGradient key={cat.key} id={`${uid}-${cat.key}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={color} stopOpacity={0.28} />
                          <stop offset="95%" stopColor={color} stopOpacity={0.02} />
                        </linearGradient>
                      );
                    })}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey={index}
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => formatCompactPeso(v, masked)}
                    width={62}
                  />
                  <Tooltip content={<ChartTooltipContent masked={masked} />} />
                  {categories.map((cat, idx) => {
                    const color = cat.color || CHART_PALETTE[idx % CHART_PALETTE.length];
                    return (
                      <Area
                        key={cat.key}
                        type="monotone"
                        dataKey={cat.key}
                        name={cat.label}
                        stroke={color}
                        strokeWidth={2}
                        fill={`url(#${uid}-${cat.key})`}
                        activeDot={{ r: 4, strokeWidth: 0 }}
                      />
                    );
                  })}
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {categories.length > 1 && (
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                {categories.map((cat, idx) => (
                  <span key={cat.key} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: cat.color || CHART_PALETTE[idx % CHART_PALETTE.length] }}
                    />
                    {cat.label}
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function BarChartCard({
  title,
  description,
  data = [],
  index = 'label',
  categories = [],
  height = 260,
  masked = false,
  stacked = false,
  headerAction,
  emptyMessage = 'No monthly records available yet.',
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription className="mt-0.5">{description}</CardDescription>}
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <div className="flex items-center justify-center text-xs text-muted-foreground" style={{ height }}>
            {emptyMessage}
          </div>
        ) : (
          <>
            <div style={{ width: '100%', height }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 8, right: 8, left: -10, bottom: 0 }} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey={index}
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => formatCompactPeso(v, masked)}
                    width={62}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--secondary)', opacity: 0.45 }}
                    content={<ChartTooltipContent masked={masked} />}
                  />
                  {categories.map((cat, idx) => (
                    <Bar
                      key={cat.key}
                      dataKey={cat.key}
                      name={cat.label}
                      stackId={stacked ? 'stack' : undefined}
                      fill={cat.color || CHART_PALETTE[idx % CHART_PALETTE.length]}
                      radius={stacked ? [0, 0, 0, 0] : [4, 4, 0, 0]}
                      maxBarSize={32}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              {categories.map((cat, idx) => (
                <span key={cat.key} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: cat.color || CHART_PALETTE[idx % CHART_PALETTE.length] }}
                  />
                  {cat.label}
                </span>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function DonutChartCard({
  title,
  description,
  data = [],
  masked = false,
  centerLabel = 'Total',
  emptyMessage = 'No category data yet.',
}) {
  const cleanData = data.filter((d) => (Number(d.value) || 0) > 0);
  const total = cleanData.reduce((s, d) => s + (Number(d.value) || 0), 0);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {cleanData.length === 0 ? (
          <div className="flex h-52 items-center justify-center text-xs text-muted-foreground">
            {emptyMessage}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-4">
            <div className="relative h-48 sm:col-span-5">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={cleanData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={76}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {cleanData.map((entry, idx) => (
                      <Cell key={entry.name} fill={entry.color || CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltipContent masked={masked} />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] text-muted-foreground">{centerLabel}</span>
                <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                  {formatCompactPeso(total, masked)}
                </span>
              </div>
            </div>
            <div className="sm:col-span-7 space-y-2.5">
              {cleanData.slice(0, 6).map((item, idx) => {
                const share = total > 0 ? ((item.value / total) * 100).toFixed(1) : '0.0';
                return (
                  <div key={item.name} className="flex items-center justify-between gap-3 text-xs">
                    <span className="flex items-center gap-2 min-w-0 text-foreground">
                      <span
                        className="h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: item.color || CHART_PALETTE[idx % CHART_PALETTE.length] }}
                      />
                      <span className="truncate font-medium">{item.name}</span>
                    </span>
                    <span className="font-mono text-muted-foreground tabular-nums whitespace-nowrap shrink-0">
                      <span className="font-semibold text-foreground">{formatPeso(item.value, masked)}</span>
                      <span className="ml-1.5">· {share}%</span>
                    </span>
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

export function BarList({ items = [], masked = false, emptyMessage = 'No items to display.' }) {
  if (!items.length) {
    return <p className="py-6 text-center text-xs text-muted-foreground">{emptyMessage}</p>;
  }
  const max = Math.max(...items.map((i) => Number(i.value) || 0), 1);
  return (
    <div className="space-y-2">
      {items.map((item, idx) => {
        const pct = Math.max(4, Math.round(((Number(item.value) || 0) / max) * 100));
        return (
          <div key={`${item.name}-${idx}`} className="group flex items-center justify-between gap-3 text-xs">
            <div className="relative flex-1 min-w-0 overflow-hidden rounded-md bg-secondary/50 px-2.5 py-1.5">
              <div
                className="absolute inset-y-0 left-0 rounded-md opacity-20 transition-all duration-200"
                style={{
                  width: `${pct}%`,
                  backgroundColor: item.color || CHART_PALETTE[idx % CHART_PALETTE.length],
                }}
              />
              <div className="relative flex items-center justify-between gap-2">
                <span className="truncate font-medium text-foreground">{item.name}</span>
                {item.meta && <span className="text-[11px] text-muted-foreground shrink-0">{item.meta}</span>}
              </div>
            </div>
            <span className="font-mono font-semibold text-foreground tabular-nums whitespace-nowrap shrink-0">
              {item.formattedValue ?? formatPeso(item.value, masked)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function CategoryBar({ segments = [], masked = false, className }) {
  const valid = segments.filter((s) => (Number(s.value) || 0) > 0);
  const total = valid.reduce((sum, s) => sum + (Number(s.value) || 0), 0);
  if (total <= 0) {
    return <div className={cn('h-2.5 w-full rounded-full bg-secondary', className)} />;
  }
  return (
    <div className={cn('space-y-2.5', className)}>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-secondary gap-0.5">
        {valid.map((seg, idx) => {
          const width = `${Math.max(2, (seg.value / total) * 100)}%`;
          return (
            <div
              key={seg.label}
              title={`${seg.label}: ${formatPeso(seg.value, masked)}`}
              style={{
                width,
                backgroundColor: seg.color || CHART_PALETTE[idx % CHART_PALETTE.length],
              }}
              className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
            />
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        {valid.map((seg, idx) => {
          const pct = ((seg.value / total) * 100).toFixed(1);
          return (
            <span key={seg.label} className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-xs shrink-0"
                style={{ backgroundColor: seg.color || CHART_PALETTE[idx % CHART_PALETTE.length] }}
              />
              <span className="font-medium text-foreground">{seg.label}</span>
              <span className="font-mono tabular-nums">{pct}%</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
