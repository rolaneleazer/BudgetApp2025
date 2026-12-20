import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyColumnFilters,
  applyColumnSort,
  applyManualOrder,
  cycleSortState,
  describeActiveFilter,
  getColumnDistinctOptions,
  isColumnFilterActive,
  readTablePrefs,
  reorderRowsById,
  writeTablePrefs,
} from '@/lib/tableEngine';

export default function useInteractiveTable({
  tableId,
  rows = [],
  getRowId,
  columns = [],
  manualOrderIds = [],
  onSaveManualOrder,
  onReorderDirect,
  canReorder = true,
}) {
  const initialPrefs = useMemo(() => readTablePrefs(tableId), [tableId]);
  const [sortState, setSortState] = useState(initialPrefs.sort);
  const [filters, setFilters] = useState(initialPrefs.filters);

  // Sync when tableId changes dynamically (e.g., switching tabs/years)
  const lastTableIdRef = useRef(tableId);
  useEffect(() => {
    if (lastTableIdRef.current !== tableId) {
      lastTableIdRef.current = tableId;
      const next = readTablePrefs(tableId);
      setSortState(next.sort);
      setFilters(next.filters);
    }
  }, [tableId]);

  // Persist local sort & filter preferences
  useEffect(() => {
    writeTablePrefs(tableId, { sort: sortState, filters });
  }, [tableId, sortState, filters]);

  // Drag-and-drop row state
  const [armedRowId, setArmedRowId] = useState(null);
  const [draggingRowId, setDraggingRowId] = useState(null);
  const [dragOverRowId, setDragOverRowId] = useState(null);

  const isManualOrder = !sortState?.key || !sortState?.dir;
  const effectiveCanReorder = Boolean(canReorder && isManualOrder && rows.length > 1);

  // 1. Apply manual order (only when using external ID order; direct-array tables are already in array order)
  const orderedRows = useMemo(() => {
    if (typeof onReorderDirect === 'function') {
      return Array.isArray(rows) ? rows : [];
    }
    return applyManualOrder(rows, getRowId, manualOrderIds);
  }, [rows, getRowId, manualOrderIds, onReorderDirect]);

  // Precompute distinct options per select/boolean column from orderedRows (pre-column-filter)
  const columnOptionsMap = useMemo(() => {
    const map = {};
    columns.forEach((col) => {
      if (col.type === 'select' || col.type === 'boolean') {
        map[col.key] = getColumnDistinctOptions(orderedRows, col);
      }
    });
    return map;
  }, [orderedRows, columns]);

  // 2. Apply per-column filters
  const filteredRows = useMemo(
    () => applyColumnFilters(orderedRows, columns, filters),
    [orderedRows, columns, filters]
  );

  // 3. Apply column sorting (Asc / Desc / Manual Order)
  const displayRows = useMemo(
    () => applyColumnSort(filteredRows, columns, sortState),
    [filteredRows, columns, sortState]
  );

  const toggleSort = useCallback((colKey) => {
    setSortState((prev) => cycleSortState(prev, colKey));
  }, []);

  const setSortDirect = useCallback((colKey, dir) => {
    if (!colKey || (dir !== 'asc' && dir !== 'desc')) {
      setSortState({ key: null, dir: null });
    } else {
      setSortState({ key: colKey, dir });
    }
  }, []);

  const resetToManualOrder = useCallback(() => {
    setSortState({ key: null, dir: null });
  }, []);

  const setColumnFilter = useCallback((colKey, nextFilter) => {
    setFilters((prev) => {
      const next = { ...(prev || {}) };
      if (!isColumnFilterActive(nextFilter)) {
        delete next[colKey];
      } else {
        next[colKey] = nextFilter;
      }
      return next;
    });
  }, []);

  const clearColumnFilter = useCallback((colKey) => {
    setFilters((prev) => {
      if (!prev || !(colKey in prev)) return prev;
      const next = { ...prev };
      delete next[colKey];
      return next;
    });
  }, []);

  const clearAllFilters = useCallback(() => {
    setFilters({});
  }, []);

  const activeFiltersList = useMemo(() => {
    const list = [];
    columns.forEach((col) => {
      const f = filters?.[col.key];
      if (isColumnFilterActive(f)) {
        list.push({
          key: col.key,
          label: describeActiveFilter(col, f, columnOptionsMap[col.key] || []),
        });
      }
    });
    return list;
  }, [columns, filters, columnOptionsMap]);

  const activeSortColumn = useMemo(
    () => (sortState?.key ? columns.find((c) => c.key === sortState.key) || null : null),
    [columns, sortState]
  );

  const commitReorder = useCallback(
    (fromRowId, toRowId) => {
      if (!effectiveCanReorder) return;
      const result = reorderRowsById(orderedRows, getRowId, fromRowId, toRowId);
      if (!result.changed) return;

      if (typeof onReorderDirect === 'function') {
        onReorderDirect(result.fromIndex, result.toIndex, result.nextRows);
      } else if (typeof onSaveManualOrder === 'function') {
        onSaveManualOrder(result.nextIds, result.nextRows);
      }
    },
    [effectiveCanReorder, orderedRows, getRowId, onReorderDirect, onSaveManualOrder]
  );

  const moveVisibleRowBy = useCallback(
    (visibleIdx, delta) => {
      if (!effectiveCanReorder) return;
      const targetVisibleIdx = visibleIdx + delta;
      if (targetVisibleIdx < 0 || targetVisibleIdx >= displayRows.length) return;
      const fromRow = displayRows[visibleIdx];
      const toRow = displayRows[targetVisibleIdx];
      if (!fromRow || !toRow) return;
      commitReorder(getRowId(fromRow, visibleIdx), getRowId(toRow, targetVisibleIdx));
    },
    [effectiveCanReorder, displayRows, getRowId, commitReorder]
  );

  const clearDragState = useCallback(() => {
    setDraggingRowId(null);
    setDragOverRowId(null);
    setArmedRowId(null);
  }, []);

  // Build drag props for each <TableRow>
  const getRowDragProps = useCallback(
    (row, visibleIdx) => {
      const rowId = String(getRowId(row, visibleIdx));
      const isDragging = draggingRowId === rowId;
      const isDropTarget =
        dragOverRowId === rowId && draggingRowId !== null && draggingRowId !== rowId;

      let dropPosition = null;
      if (isDropTarget) {
        const dragVisIdx = displayRows.findIndex(
          (r, i) => String(getRowId(r, i)) === draggingRowId
        );
        dropPosition = dragVisIdx > visibleIdx ? 'top' : 'bottom';
      }

      return {
        rowId,
        isDragging,
        isDropTarget,
        dropPosition,
        rowProps: {
          draggable: effectiveCanReorder && armedRowId === rowId,
          onDragStart: (e) => {
            if (!effectiveCanReorder) {
              e.preventDefault();
              return;
            }
            setDraggingRowId(rowId);
            setDragOverRowId(rowId);
            e.dataTransfer.effectAllowed = 'move';
            try {
              e.dataTransfer.setData('text/plain', rowId);
            } catch {
              // ignore browser restrictions
            }
          },
          onDragOver: (e) => {
            if (!effectiveCanReorder || draggingRowId === null || draggingRowId === rowId) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (dragOverRowId !== rowId) setDragOverRowId(rowId);
          },
          onDragLeave: (e) => {
            if (!e.currentTarget.contains(e.relatedTarget) && dragOverRowId === rowId) {
              setDragOverRowId(null);
            }
          },
          onDrop: (e) => {
            if (!effectiveCanReorder) return;
            e.preventDefault();
            const draggedId = draggingRowId || e.dataTransfer.getData('text/plain');
            if (draggedId && draggedId !== rowId) {
              commitReorder(draggedId, rowId);
            }
            clearDragState();
          },
          onDragEnd: () => {
            clearDragState();
          },
        },
        handleProps: {
          disabled: !effectiveCanReorder,
          isSortedLocked: Boolean(canReorder && !isManualOrder && rows.length > 1),
          onPointerDown: () => {
            if (effectiveCanReorder) setArmedRowId(rowId);
          },
          onPointerUp: () => {
            if (draggingRowId === null) setArmedRowId(null);
          },
          onMouseLeave: () => {
            if (draggingRowId === null && armedRowId === rowId) setArmedRowId(null);
          },
          onKeyDown: (e) => {
            if (!effectiveCanReorder) return;
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              moveVisibleRowBy(visibleIdx, -1);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              moveVisibleRowBy(visibleIdx, 1);
            }
          },
          onSwitchToManual: resetToManualOrder,
        },
      };
    },
    [
      getRowId,
      draggingRowId,
      dragOverRowId,
      armedRowId,
      effectiveCanReorder,
      canReorder,
      isManualOrder,
      rows.length,
      displayRows,
      commitReorder,
      clearDragState,
      moveVisibleRowBy,
      resetToManualOrder,
    ]
  );

  return {
    tableId,
    orderedRows,
    filteredRows,
    displayRows,
    totalCount: rows.length,
    filteredCount: displayRows.length,
    sortState,
    activeSortColumn,
    isManualOrder,
    effectiveCanReorder,
    filters,
    activeFiltersList,
    activeFilterCount: activeFiltersList.length,
    columnOptionsMap,
    toggleSort,
    setSortDirect,
    resetToManualOrder,
    setColumnFilter,
    clearColumnFilter,
    clearAllFilters,
    getRowDragProps,
    moveVisibleRowBy,
  };
}
