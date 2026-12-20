import { reorderArray } from '@/lib/utils';

export const TABLE_PREFS_STORAGE_KEY = 'budget_table_prefs_v1';

export function readTablePrefs(tableId) {
  if (!tableId || typeof window === 'undefined') {
    return { sort: { key: null, dir: null }, filters: {} };
  }
  try {
    const raw = window.localStorage.getItem(TABLE_PREFS_STORAGE_KEY);
    if (!raw) return { sort: { key: null, dir: null }, filters: {} };
    const all = JSON.parse(raw);
    const entry = all?.[tableId];
    if (!entry || typeof entry !== 'object') {
      return { sort: { key: null, dir: null }, filters: {} };
    }
    const sortKey = typeof entry.sort?.key === 'string' ? entry.sort.key : null;
    const sortDir = entry.sort?.dir === 'asc' || entry.sort?.dir === 'desc' ? entry.sort.dir : null;
    const filters =
      entry.filters && typeof entry.filters === 'object' && !Array.isArray(entry.filters)
        ? entry.filters
        : {};
    return {
      sort: sortKey && sortDir ? { key: sortKey, dir: sortDir } : { key: null, dir: null },
      filters,
    };
  } catch {
    return { sort: { key: null, dir: null }, filters: {} };
  }
}

export function writeTablePrefs(tableId, prefs) {
  if (!tableId || typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(TABLE_PREFS_STORAGE_KEY);
    const all = raw ? JSON.parse(raw) : {};
    const next = {
      ...(all && typeof all === 'object' ? all : {}),
      [tableId]: {
        sort: prefs?.sort || { key: null, dir: null },
        filters: prefs?.filters || {},
      },
    };
    window.localStorage.setItem(TABLE_PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function cycleSortState(currentSort, columnKey) {
  if (!columnKey) return { key: null, dir: null };
  if (!currentSort || currentSort.key !== columnKey) {
    return { key: columnKey, dir: 'asc' };
  }
  if (currentSort.dir === 'asc') {
    return { key: columnKey, dir: 'desc' };
  }
  return { key: null, dir: null };
}

export function applyManualOrder(rows = [], getRowId, manualOrderIds = []) {
  if (!Array.isArray(rows) || rows.length <= 1) return Array.isArray(rows) ? [...rows] : [];
  if (!Array.isArray(manualOrderIds) || manualOrderIds.length === 0) return [...rows];

  const rankMap = new Map();
  manualOrderIds.forEach((id, idx) => {
    const key = String(id);
    if (!rankMap.has(key)) rankMap.set(key, idx);
  });

  const unseen = [];
  const ranked = [];
  rows.forEach((row, originalIdx) => {
    const id = String(getRowId(row, originalIdx));
    if (rankMap.has(id)) {
      ranked.push({ row, rank: rankMap.get(id), originalIdx });
    } else {
      unseen.push(row);
    }
  });

  ranked.sort((a, b) => a.rank - b.rank || a.originalIdx - b.originalIdx);
  return [...unseen, ...ranked.map((r) => r.row)];
}

export function reorderRowsById(orderedRows = [], getRowId, fromRowId, toRowId) {
  const fromKey = String(fromRowId);
  const toKey = String(toRowId);
  if (fromKey === toKey) {
    return {
      changed: false,
      fromIndex: -1,
      toIndex: -1,
      nextRows: orderedRows,
      nextIds: orderedRows.map((r, i) => String(getRowId(r, i))),
    };
  }

  const fromIndex = orderedRows.findIndex((r, i) => String(getRowId(r, i)) === fromKey);
  const toIndex = orderedRows.findIndex((r, i) => String(getRowId(r, i)) === toKey);
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) {
    return {
      changed: false,
      fromIndex,
      toIndex,
      nextRows: orderedRows,
      nextIds: orderedRows.map((r, i) => String(getRowId(r, i))),
    };
  }

  const nextRows = reorderArray(orderedRows, fromIndex, toIndex);
  const nextIds = nextRows.map((r, i) => String(getRowId(r, i)));
  return {
    changed: true,
    fromIndex,
    toIndex,
    nextRows,
    nextIds,
  };
}

export function isColumnFilterActive(filter) {
  if (!filter || typeof filter !== 'object') return false;
  if (typeof filter.query === 'string' && filter.query.trim().length > 0) return true;
  if (Array.isArray(filter.values) && filter.values.length > 0) return true;
  if (filter.min !== '' && filter.min !== undefined && filter.min !== null) return true;
  if (filter.max !== '' && filter.max !== undefined && filter.max !== null) return true;
  if (filter.preset === 'gt0' || filter.preset === 'lt0' || filter.preset === 'eq0') return true;
  if (typeof filter.from === 'string' && filter.from.trim().length > 0) return true;
  if (typeof filter.to === 'string' && filter.to.trim().length > 0) return true;
  return false;
}

export function getColumnDistinctOptions(rows = [], col) {
  if (!col) return [];
  const map = new Map();
  rows.forEach((row, idx) => {
    const rawVal = col.getFilterValue ? col.getFilterValue(row, idx) : col.getValue?.(row, idx);
    const value = rawVal === null || rawVal === undefined ? '' : String(rawVal);
    const label = col.getFilterLabel
      ? String(col.getFilterLabel(row, idx) ?? (value || 'Empty'))
      : value || 'Empty';
    const prev = map.get(value);
    if (prev) {
      prev.count += 1;
    } else {
      map.set(value, { value, label, count: 1 });
    }
  });
  return [...map.values()].sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' })
  );
}

export function applyColumnFilters(rows = [], columns = [], filters = {}) {
  const activeCols = columns.filter((c) => c.filterable !== false && isColumnFilterActive(filters?.[c.key]));
  if (activeCols.length === 0) return rows;

  return rows.filter((row, idx) => {
    for (const col of activeCols) {
      const f = filters[col.key];
      const type = col.type || 'text';

      if (type === 'text') {
        const q = String(f.query || '').trim().toLowerCase();
        if (q) {
          const val = String(
            (col.getFilterValue ? col.getFilterValue(row, idx) : col.getValue?.(row, idx)) ?? ''
          ).toLowerCase();
          if (!val.includes(q)) return false;
        }
      } else if (type === 'select' || type === 'boolean') {
        if (Array.isArray(f.values) && f.values.length > 0) {
          const rawVal = col.getFilterValue ? col.getFilterValue(row, idx) : col.getValue?.(row, idx);
          const key = rawVal === null || rawVal === undefined ? '' : String(rawVal);
          if (!f.values.includes(key)) return false;
        }
      } else if (type === 'number') {
        const rawVal = col.getValue?.(row, idx);
        const num = rawVal === null || rawVal === undefined || rawVal === '' ? NaN : Number(rawVal);
        if (!Number.isFinite(num)) return false;
        if (f.preset === 'gt0' && !(num > 0)) return false;
        if (f.preset === 'lt0' && !(num < 0)) return false;
        if (f.preset === 'eq0' && num !== 0) return false;
        if (f.min !== '' && f.min !== undefined && f.min !== null) {
          const minN = Number(f.min);
          if (Number.isFinite(minN) && num < minN) return false;
        }
        if (f.max !== '' && f.max !== undefined && f.max !== null) {
          const maxN = Number(f.max);
          if (Number.isFinite(maxN) && num > maxN) return false;
        }
      } else if (type === 'date') {
        const rawVal = col.getSortValue ? col.getSortValue(row, idx) : col.getValue?.(row, idx);
        const dateStr = String(rawVal ?? '').slice(0, 10);
        if (!dateStr) return false;
        if (f.from && dateStr < String(f.from).slice(0, dateStr.length)) return false;
        if (f.to && dateStr > String(f.to).slice(0, dateStr.length)) return false;
      }
    }
    return true;
  });
}

export function applyColumnSort(rows = [], columns = [], sortState = { key: null, dir: null }) {
  if (!sortState?.key || (sortState.dir !== 'asc' && sortState.dir !== 'desc')) {
    return rows;
  }
  const col = columns.find((c) => c.key === sortState.key);
  if (!col || col.sortable === false) return rows;

  const mult = sortState.dir === 'desc' ? -1 : 1;
  const type = col.type || 'text';

  return rows
    .map((row, index) => ({
      row,
      index,
      val: col.getSortValue ? col.getSortValue(row, index) : col.getValue?.(row, index),
    }))
    .sort((a, b) => {
      const av = a.val;
      const bv = b.val;
      const aEmpty = av === null || av === undefined || av === '' || (typeof av === 'number' && Number.isNaN(av));
      const bEmpty = bv === null || bv === undefined || bv === '' || (typeof bv === 'number' && Number.isNaN(bv));
      if (aEmpty && bEmpty) return a.index - b.index;
      if (aEmpty) return 1;
      if (bEmpty) return -1;

      let cmp = 0;
      if (type === 'number') {
        cmp = (Number(av) || 0) - (Number(bv) || 0);
      } else if (type === 'boolean') {
        cmp = Number(Boolean(av)) - Number(Boolean(bv));
      } else if (type === 'date') {
        if (typeof av === 'number' && typeof bv === 'number') {
          cmp = av - bv;
        } else {
          cmp = String(av).localeCompare(String(bv), undefined, { numeric: true });
        }
      } else {
        cmp = String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' });
      }

      if (cmp !== 0) return cmp * mult;
      return a.index - b.index;
    })
    .map((item) => item.row);
}

export function describeActiveFilter(col, filter, options = []) {
  if (!col || !isColumnFilterActive(filter)) return '';
  const type = col.type || 'text';

  if (type === 'text') {
    return `${col.label}: "${String(filter.query).trim()}"`;
  }
  if (type === 'select' || type === 'boolean') {
    const labelMap = new Map(options.map((o) => [o.value, o.label]));
    const labels = (filter.values || []).map((v) => labelMap.get(v) || v);
    if (labels.length <= 2) return `${col.label}: ${labels.join(', ')}`;
    return `${col.label}: ${labels.slice(0, 2).join(', ')} +${labels.length - 2}`;
  }
  if (type === 'number') {
    const parts = [];
    if (filter.preset === 'gt0') parts.push('> 0');
    if (filter.preset === 'lt0') parts.push('< 0');
    if (filter.preset === 'eq0') parts.push('= 0');
    if (filter.min !== '' && filter.min !== undefined && filter.min !== null) {
      parts.push(`≥ ${filter.min}`);
    }
    if (filter.max !== '' && filter.max !== undefined && filter.max !== null) {
      parts.push(`≤ ${filter.max}`);
    }
    return `${col.label}: ${parts.join(' & ')}`;
  }
  if (type === 'date') {
    if (filter.from && filter.to) return `${col.label}: ${filter.from} to ${filter.to}`;
    if (filter.from) return `${col.label}: from ${filter.from}`;
    return `${col.label}: until ${filter.to}`;
  }
  return col.label;
}

export function saveTableOrderToBudgetData(setBudgetData, tableId, nextIds) {
  if (typeof setBudgetData !== 'function' || !tableId) return;
  setBudgetData((prev) => ({
    ...(prev || {}),
    tableOrders: {
      ...(prev?.tableOrders || {}),
      [tableId]: nextIds,
    },
  }));
}
