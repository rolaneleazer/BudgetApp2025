import { useCallback, useEffect, useMemo, useState } from 'react';

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

export function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < breakpoint : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    if (mq.addEventListener) {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, [breakpoint]);

  return isMobile;
}

/**
 * Unified Desktop Pagination + Mobile Infinite Scroll hook.
 * - Desktop (>=768px): slices current page [start, end] by pageSize (10 | 25 | 50 | 100).
 * - Mobile (<768px): slices [0, loadedCount] and appends pageSize items on scroll / loadMore.
 */
export function usePaginatedList(items = [], { defaultPageSize = 10, resetKey = '' } = {}) {
  const isMobile = useIsMobile(768);
  const [pageSize, setPageSizeState] = useState(defaultPageSize);
  const [page, setPageState] = useState(1);
  const [loadedCount, setLoadedCount] = useState(defaultPageSize);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  // Reset pagination whenever filters / search / tab change
  useEffect(() => {
    setPageState(1);
    setLoadedCount(pageSize);
  }, [resetKey, pageSize]);

  // Clamp current page if items shrink (e.g. after deleting an entry)
  useEffect(() => {
    if (page > totalPages) {
      setPageState(totalPages);
    }
  }, [page, totalPages]);

  const setPageSize = useCallback((nextSize) => {
    const parsed = Number(nextSize) || 10;
    setPageSizeState(parsed);
    setPageState(1);
    setLoadedCount(parsed);
  }, []);

  const setPage = useCallback(
    (nextPage) => {
      const clamped = Math.max(1, Math.min(totalPages, Number(nextPage) || 1));
      setPageState(clamped);
    },
    [totalPages]
  );

  const loadMore = useCallback(() => {
    setLoadedCount((prev) => Math.min(totalItems, prev + pageSize));
  }, [totalItems, pageSize]);

  const safePage = Math.min(page, totalPages);
  const safeLoadedCount = Math.min(totalItems, Math.max(pageSize, loadedCount));

  const visibleItems = useMemo(() => {
    if (isMobile) {
      return items.slice(0, safeLoadedCount);
    }
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, isMobile, safeLoadedCount, safePage, pageSize]);

  const startIndex = totalItems === 0 ? 0 : isMobile ? 1 : (safePage - 1) * pageSize + 1;
  const endIndex =
    totalItems === 0
      ? 0
      : isMobile
        ? Math.min(totalItems, safeLoadedCount)
        : Math.min(totalItems, safePage * pageSize);

  const hasMore = isMobile && safeLoadedCount < totalItems;
  const remainingCount = Math.max(0, totalItems - safeLoadedCount);

  return {
    visibleItems,
    totalItems,
    page: safePage,
    totalPages,
    pageSize,
    pageSizeOptions: PAGE_SIZE_OPTIONS,
    setPage,
    setPageSize,
    startIndex,
    endIndex,
    isMobile,
    hasMore,
    loadMore,
    remainingCount,
  };
}
