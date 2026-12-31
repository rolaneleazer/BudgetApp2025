export const SPLIT_MODES = {
  FIFTY_FIFTY: '50-50',
  FIFTH_ONLY: '5th-only',
  TWENTIETH_ONLY: '20th-only',
  CUSTOM_AMOUNT: 'custom-amount',
  CUSTOM_PERCENT: 'custom-percent',
};

export const SPLIT_MODE_OPTIONS = [
  { id: SPLIT_MODES.FIFTY_FIFTY, label: '50/50', shortLabel: '50/50' },
  { id: SPLIT_MODES.FIFTH_ONLY, label: '100% 5th', shortLabel: '5th only' },
  { id: SPLIT_MODES.TWENTIETH_ONLY, label: '100% 20th', shortLabel: '20th only' },
  { id: SPLIT_MODES.CUSTOM_AMOUNT, label: 'Custom ₱', shortLabel: 'Custom ₱' },
  { id: SPLIT_MODES.CUSTOM_PERCENT, label: 'Custom %', shortLabel: 'Custom %' },
];

export const VALID_SPLIT_MODES = new Set(Object.values(SPLIT_MODES));

export function roundPeso(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100) / 100;
}

function roundSplitPart(rawPart, monthlyTotal) {
  if (Number.isInteger(monthlyTotal)) {
    return Math.round(rawPart);
  }
  return roundPeso(rawPart);
}

/**
 * Compute exact 5th & 20th cutoff allocations from a Full-Month budget item.
 * Guarantees amount5th + amount20th === monthlyTotal down to the exact Peso.
 */
export function computeCutoffSplit({
  monthlyTotal = 0,
  splitMode = SPLIT_MODES.FIFTY_FIFTY,
  pct5th = 50,
  amount5th = null,
  amount20th = null,
} = {}) {
  const total = roundPeso(Math.max(0, Number(monthlyTotal) || 0));
  const mode = VALID_SPLIT_MODES.has(splitMode) ? splitMode : SPLIT_MODES.FIFTY_FIFTY;

  if (mode === SPLIT_MODES.FIFTH_ONLY) {
    return {
      monthlyTotal: total,
      splitMode: mode,
      pct5th: 100,
      pct20th: 0,
      amount5th: total,
      amount20th: 0,
    };
  }

  if (mode === SPLIT_MODES.TWENTIETH_ONLY) {
    return {
      monthlyTotal: total,
      splitMode: mode,
      pct5th: 0,
      pct20th: 100,
      amount5th: 0,
      amount20th: total,
    };
  }

  if (mode === SPLIT_MODES.FIFTY_FIFTY) {
    const a5 = roundSplitPart(total / 2, total);
    const a20 = roundPeso(Math.max(0, total - a5));
    return {
      monthlyTotal: total,
      splitMode: mode,
      pct5th: 50,
      pct20th: 50,
      amount5th: a5,
      amount20th: a20,
    };
  }

  if (mode === SPLIT_MODES.CUSTOM_PERCENT) {
    const clampedPct5 = Math.max(0, Math.min(100, Math.round(Number(pct5th) || 0)));
    const a5 = roundSplitPart((total * clampedPct5) / 100, total);
    const a20 = roundPeso(Math.max(0, total - a5));
    return {
      monthlyTotal: total,
      splitMode: mode,
      pct5th: clampedPct5,
      pct20th: 100 - clampedPct5,
      amount5th: a5,
      amount20th: a20,
    };
  }

  // CUSTOM_AMOUNT
  let a5;
  if (amount5th !== null && amount5th !== undefined && amount5th !== '') {
    a5 = roundPeso(Math.max(0, Math.min(total, Number(amount5th) || 0)));
  } else if (amount20th !== null && amount20th !== undefined && amount20th !== '') {
    const clamped20 = roundPeso(Math.max(0, Math.min(total, Number(amount20th) || 0)));
    a5 = roundPeso(Math.max(0, total - clamped20));
  } else {
    a5 = roundSplitPart(total / 2, total);
  }
  const a20 = roundPeso(Math.max(0, total - a5));
  const derivedPct5 = total > 0 ? Math.round((a5 / total) * 100) : 50;

  return {
    monthlyTotal: total,
    splitMode: SPLIT_MODES.CUSTOM_AMOUNT,
    pct5th: derivedPct5,
    pct20th: 100 - derivedPct5,
    amount5th: a5,
    amount20th: a20,
  };
}

/**
 * Normalize a single monthly template item with guaranteed consistent split values.
 */
export function normalizeMonthlyTemplateItem(raw = {}, fallbackIdx = 0) {
  const name = String(raw.name || '').trim();
  const id =
    String(raw.id || '').trim() ||
    `tpl-m-${fallbackIdx}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'item'}`;

  const split = computeCutoffSplit({
    monthlyTotal: raw.monthlyTotal ?? (Number(raw.amount5th) || 0) + (Number(raw.amount20th) || 0),
    splitMode: raw.splitMode || SPLIT_MODES.FIFTY_FIFTY,
    pct5th: raw.pct5th ?? 50,
    amount5th: raw.amount5th,
    amount20th: raw.amount20th,
  });

  return {
    id,
    name,
    ...split,
    defaultActualMode: raw.defaultActualMode === 'zero' ? 'zero' : 'same',
  };
}

/**
 * Detect the cleanest splitMode when combining a 5th and 20th amount for the same bill.
 */
export function inferSplitMode(amount5th, amount20th) {
  const a5 = roundPeso(amount5th);
  const a20 = roundPeso(amount20th);
  if (a5 > 0 && a20 === 0) return SPLIT_MODES.FIFTH_ONLY;
  if (a20 > 0 && a5 === 0) return SPLIT_MODES.TWENTIETH_ONLY;
  if (a5 === 0 && a20 === 0) return SPLIT_MODES.FIFTY_FIFTY;
  if (Math.abs(a5 - a20) <= 1) return SPLIT_MODES.FIFTY_FIFTY;
  return SPLIT_MODES.CUSTOM_AMOUNT;
}

/**
 * Merge separate 5th and 20th fixed item arrays into unified Full-Month items.
 * Used both for backward-compatible template hydration and smart month capture.
 */
export function mergeCutoffListsToMonthlyItems(items5th = [], items20th = []) {
  const byKey = new Map();
  const order = [];
  const norm = (s) => String(s || '').trim().toLowerCase();

  (Array.isArray(items5th) ? items5th : []).forEach((it, idx) => {
    const name = String(it?.name || '').trim();
    if (!name) return;
    const key = norm(name);
    const amt = roundPeso(it.budget);
    if (!byKey.has(key)) {
      order.push(key);
      byKey.set(key, {
        id: it.sourceMonthlyId || it.id || `tpl-m-5-${idx}-${key.replace(/[^a-z0-9]+/g, '-')}`,
        name,
        amount5th: amt,
        amount20th: 0,
        defaultActualMode: it.defaultActualMode === 'zero' ? 'zero' : 'same',
      });
    } else {
      byKey.get(key).amount5th = roundPeso(byKey.get(key).amount5th + amt);
    }
  });

  (Array.isArray(items20th) ? items20th : []).forEach((it, idx) => {
    const name = String(it?.name || '').trim();
    if (!name) return;
    const key = norm(name);
    const amt = roundPeso(it.budget);
    if (!byKey.has(key)) {
      order.push(key);
      byKey.set(key, {
        id: it.sourceMonthlyId || it.id || `tpl-m-20-${idx}-${key.replace(/[^a-z0-9]+/g, '-')}`,
        name,
        amount5th: 0,
        amount20th: amt,
        defaultActualMode: it.defaultActualMode === 'zero' ? 'zero' : 'same',
      });
    } else {
      const existing = byKey.get(key);
      existing.amount20th = roundPeso(existing.amount20th + amt);
      if (it.defaultActualMode === 'zero') {
        existing.defaultActualMode = 'zero';
      }
    }
  });

  return order.map((key, idx) => {
    const entry = byKey.get(key);
    const total = roundPeso(entry.amount5th + entry.amount20th);
    const splitMode = inferSplitMode(entry.amount5th, entry.amount20th);
    return normalizeMonthlyTemplateItem(
      {
        id: entry.id,
        name: entry.name,
        monthlyTotal: total,
        splitMode,
        pct5th: total > 0 ? Math.round((entry.amount5th / total) * 100) : 50,
        amount5th: entry.amount5th,
        amount20th: entry.amount20th,
        defaultActualMode: entry.defaultActualMode,
      },
      idx
    );
  });
}

/**
 * Hydrate unified monthlyItems[] from a saved masterTemplate object.
 * Preserves full backward compatibility with legacy templates lacking monthlyItems.
 */
export function hydrateMonthlyItemsFromTemplate(masterTemplate = {}) {
  if (Array.isArray(masterTemplate?.monthlyItems) && masterTemplate.monthlyItems.length > 0) {
    return masterTemplate.monthlyItems
      .filter((it) => it && String(it.name || '').trim())
      .map((it, idx) => normalizeMonthlyTemplateItem(it, idx));
  }
  return mergeCutoffListsToMonthlyItems(
    masterTemplate?.['5th']?.items || [],
    masterTemplate?.['20th']?.items || []
  );
}

/**
 * Materialize concrete 5th and 20th Payday fixed-bill arrays from monthlyItems[].
 */
export function materializeCutoffListsFromMonthly(monthlyItems = []) {
  const list5th = [];
  const list20th = [];

  (Array.isArray(monthlyItems) ? monthlyItems : []).forEach((raw, idx) => {
    const item = normalizeMonthlyTemplateItem(raw, idx);
    if (!item.name) return;

    const isSplitAcrossBoth = item.amount5th > 0 && item.amount20th > 0;
    const include5th =
      item.amount5th > 0 || (item.monthlyTotal === 0 && item.splitMode !== SPLIT_MODES.TWENTIETH_ONLY);
    const include20th =
      item.amount20th > 0 || (item.monthlyTotal === 0 && item.splitMode === SPLIT_MODES.TWENTIETH_ONLY);

    if (include5th) {
      list5th.push({
        id: `${item.id}__5th`,
        sourceMonthlyId: item.id,
        name: item.name,
        budget: item.amount5th,
        defaultActualMode: item.defaultActualMode,
        monthlyTotal: item.monthlyTotal,
        splitMode: item.splitMode,
        isSplitAcrossBoth,
      });
    }

    if (include20th) {
      list20th.push({
        id: `${item.id}__20th`,
        sourceMonthlyId: item.id,
        name: item.name,
        budget: item.amount20th,
        defaultActualMode: item.defaultActualMode,
        monthlyTotal: item.monthlyTotal,
        splitMode: item.splitMode,
        isSplitAcrossBoth,
      });
    }
  });

  return { '5th': list5th, '20th': list20th };
}

/**
 * Apply an edit performed on an individual 5th or 20th Payday tab back into monthlyItems[].
 */
export function updateMonthlyItemFromCutoffEdit(monthlyItems = [], sourceMonthlyId, cutoffKey, patch = {}) {
  return (Array.isArray(monthlyItems) ? monthlyItems : []).map((raw, idx) => {
    const item = normalizeMonthlyTemplateItem(raw, idx);
    if (item.id !== sourceMonthlyId) return item;

    const nextName = patch.name !== undefined ? String(patch.name) : item.name;
    const nextActualMode =
      patch.defaultActualMode !== undefined
        ? patch.defaultActualMode === 'zero'
          ? 'zero'
          : 'same'
        : item.defaultActualMode;

    if (patch.budget === undefined) {
      return {
        ...item,
        name: nextName,
        defaultActualMode: nextActualMode,
      };
    }

    const nextCutoffBudget = roundPeso(Math.max(0, Number(patch.budget) || 0));
    const next5th = cutoffKey === '5th' ? nextCutoffBudget : item.amount5th;
    const next20th = cutoffKey === '20th' ? nextCutoffBudget : item.amount20th;
    const nextTotal = roundPeso(next5th + next20th);
    const nextMode =
      next5th === 0 && next20th === 0
        ? cutoffKey === '20th'
          ? SPLIT_MODES.TWENTIETH_ONLY
          : SPLIT_MODES.FIFTH_ONLY
        : inferSplitMode(next5th, next20th);

    return {
      ...item,
      name: nextName,
      defaultActualMode: nextActualMode,
      ...computeCutoffSplit({
        monthlyTotal: nextTotal,
        splitMode: nextMode,
        amount5th: next5th,
        amount20th: next20th,
      }),
    };
  });
}

/**
 * Remove an item from a specific cutoff tab: if it still exists on the other cutoff,
 * convert it to the remaining cutoff only; otherwise remove it completely.
 */
export function removeMonthlyItemFromCutoff(monthlyItems = [], sourceMonthlyId, cutoffKey) {
  const result = [];
  (Array.isArray(monthlyItems) ? monthlyItems : []).forEach((raw, idx) => {
    const item = normalizeMonthlyTemplateItem(raw, idx);
    if (item.id !== sourceMonthlyId) {
      result.push(item);
      return;
    }

    const remainingOther = cutoffKey === '5th' ? item.amount20th : item.amount5th;
    if (remainingOther > 0) {
      const targetMode =
        cutoffKey === '5th' ? SPLIT_MODES.TWENTIETH_ONLY : SPLIT_MODES.FIFTH_ONLY;
      result.push({
        ...item,
        ...computeCutoffSplit({
          monthlyTotal: remainingOther,
          splitMode: targetMode,
        }),
      });
    }
  });
  return result;
}

/**
 * Apply ephemeral per-month overrides (on the Apply tab) without mutating the Master Template.
 */
export function applyOverridesToMonthlyItems(monthlyItems = [], overridesMap = {}) {
  const safeOverrides = overridesMap && typeof overridesMap === 'object' ? overridesMap : {};
  const list = [];

  (Array.isArray(monthlyItems) ? monthlyItems : []).forEach((raw, idx) => {
    const base = normalizeMonthlyTemplateItem(raw, idx);
    const ov = safeOverrides[base.id];
    if (!ov) {
      list.push({ ...base, isOverridden: false });
      return;
    }
    if (ov.excluded) {
      return;
    }
    const mergedTotal = ov.monthlyTotal !== undefined ? ov.monthlyTotal : base.monthlyTotal;
    const mergedMode = ov.splitMode !== undefined ? ov.splitMode : base.splitMode;
    const mergedPct5 = ov.pct5th !== undefined ? ov.pct5th : base.pct5th;
    const hasOv5 = ov.amount5th !== undefined;
    const hasOv20 = ov.amount20th !== undefined;
    const mergedA5 = hasOv5 ? ov.amount5th : hasOv20 ? null : base.amount5th;
    const mergedA20 = hasOv20 ? ov.amount20th : base.amount20th;

    const split = computeCutoffSplit({
      monthlyTotal: mergedTotal,
      splitMode: mergedMode,
      pct5th: mergedPct5,
      amount5th: mergedA5,
      amount20th: mergedA20,
    });

    list.push({
      ...base,
      ...split,
      isOverridden: true,
    });
  });

  return list;
}

/**
 * Summarize full-month budget and 5th vs 20th cutoff distribution.
 */
export function summarizeMonthlyAllocation(monthlyItems = [], salary5th = 0, salary20th = 0) {
  let total5th = 0;
  let total20th = 0;
  let count5th = 0;
  let count20th = 0;

  (Array.isArray(monthlyItems) ? monthlyItems : []).forEach((raw, idx) => {
    const item = normalizeMonthlyTemplateItem(raw, idx);
    if (!item.name) return;
    total5th = roundPeso(total5th + item.amount5th);
    total20th = roundPeso(total20th + item.amount20th);
    if (item.amount5th > 0) count5th += 1;
    if (item.amount20th > 0) count20th += 1;
  });

  const totalMonthly = roundPeso(total5th + total20th);
  const pct5th = totalMonthly > 0 ? Math.round((total5th / totalMonthly) * 100) : 50;
  const pct20th = totalMonthly > 0 ? 100 - pct5th : 50;
  const s5 = roundPeso(salary5th);
  const s20 = roundPeso(salary20th);

  return {
    totalMonthly,
    total5th,
    total20th,
    pct5th,
    pct20th,
    count5th,
    count20th,
    itemCount: (Array.isArray(monthlyItems) ? monthlyItems : []).filter((i) =>
      String(i?.name || '').trim()
    ).length,
    salary5th: s5,
    salary20th: s20,
    totalSalary: roundPeso(s5 + s20),
  };
}
