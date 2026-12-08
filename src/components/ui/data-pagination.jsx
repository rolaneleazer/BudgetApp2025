import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, ArrowDown, ArrowUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { cn } from '@/lib/utils';

function buildPageRange(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = new Set([1, total, current, current - 1, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const result = [];
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      result.push('ellipsis-' + i);
    }
    result.push(sorted[i]);
  }
  return result;
}

/**
 * Compact page-size filter (10 / 25 / 50 / 100) for table & list toolbars.
 */
export function PageSizeSelect({
  pageSize,
  onPageSizeChange,
  value,
  onChange,
  options = [10, 25, 50, 100],
  label = 'Show',
  className,
}) {
  const activeValue = pageSize ?? value ?? 10;
  const handleChange = onPageSizeChange || onChange;
  return (
    <div className={cn('inline-flex items-center gap-1.5 shrink-0', className)}>
      <span className="text-xs text-muted-foreground whitespace-nowrap">{label}</span>
      <NativeSelect
        aria-label="Rows per page"
        value={activeValue}
        onChange={(e) => handleChange?.(Number(e.target.value))}
        className="w-[72px] h-9 md:h-8 py-0 px-2 text-xs font-mono tabular-nums"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

/**
 * Unified Desktop Pagination Bar + Mobile IntersectionObserver Infinite Scroll Footer.
 */
export function DataPagination({
  pagination,
  itemLabel = 'items',
  className,
  showWhenSinglePage = true,
}) {
  const sentinelRef = useRef(null);
  const {
    totalItems,
    page,
    totalPages,
    pageSize,
    pageSizeOptions,
    setPage,
    setPageSize,
    startIndex,
    endIndex,
    isMobile,
    hasMore,
    loadMore,
    remainingCount,
  } = pagination;

  // Automatic mobile infinite scroll via IntersectionObserver
  useEffect(() => {
    if (!isMobile || !hasMore || !sentinelRef.current) return undefined;
    const el = sentinelRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: '220px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isMobile, hasMore, loadMore]);

  if (totalItems === 0) return null;
  if (!showWhenSinglePage && totalItems <= pageSize && !isMobile) return null;

  const pageTokens = buildPageRange(page, totalPages);

  return (
    <div className={cn('mt-4 pt-3.5 border-t border-border', className)}>
      {/* ─── DESKTOP PAGINATION BAR (>=768px) ──────────────────────────── */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <span className="text-xs text-muted-foreground font-mono tabular-nums">
            Showing <strong className="font-semibold text-foreground">{startIndex}–{endIndex}</strong> of{' '}
            <strong className="font-semibold text-foreground">{totalItems}</strong> {itemLabel}
          </span>
          <PageSizeSelect
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            options={pageSizeOptions}
            label="Per page"
          />
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Prev</span>
          </Button>

          {pageTokens.map((token) =>
            typeof token === 'string' ? (
              <span key={token} className="px-2 text-xs text-muted-foreground select-none">
                …
              </span>
            ) : (
              <Button
                key={token}
                variant={token === page ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setPage(token)}
                aria-current={token === page ? 'page' : undefined}
                className="min-w-[32px] px-2 font-mono tabular-nums"
              >
                {token}
              </Button>
            )
          )}

          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
            aria-label="Next page"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* ─── MOBILE INFINITE SCROLL BAR (<768px, iPhone 15 / 15 Pro Max) ── */}
      <div className="flex md:hidden flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground font-mono tabular-nums">
            Showing <strong className="font-semibold text-foreground">{endIndex}</strong> of{' '}
            <strong className="font-semibold text-foreground">{totalItems}</strong> {itemLabel}
          </span>
          <PageSizeSelect
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            options={pageSizeOptions}
            label="Load"
          />
        </div>

        {hasMore ? (
          <>
            {/* Sentinel triggers loadMore automatically on scroll */}
            <div ref={sentinelRef} className="h-1 w-full" aria-hidden="true" />
            <Button
              variant="outline"
              size="touch"
              onClick={loadMore}
              className="w-full"
            >
              <ArrowDown className="h-4 w-4" />
              <span>
                Load next {Math.min(pageSize, remainingCount)} ({remainingCount} remaining)
              </span>
            </Button>
          </>
        ) : (
          totalItems > pageSize && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>All {totalItems} {itemLabel} loaded</span>
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline cursor-pointer min-h-[36px] px-2"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                Top
              </button>
            </div>
          )
        )}
      </div>
    </div>
  );
}
