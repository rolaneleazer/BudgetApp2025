import { MONTH_NAMES } from './utils.js';

export const GRAPH_STORAGE_KEY = 'budgetapp-graph-layout-v2';

export const ACCOUNT_TYPE_COLORS = {
  Savings: '#10b981',     // Emerald
  Checking: '#0ea5e9',    // Sky
  Investment: '#8b5cf6',  // Violet
  Wallet: '#14b8a6',      // Teal
  Cash: '#22c55e',        // Green
  Default: '#3b82f6',     // Blue
};

export const CATEGORY_COLORS = {
  Fixed: '#ef4444',       // Red
  Variable: '#f97316',    // Orange
  Debt: '#f43f5e',        // Rose
  Investment: '#a855f7',  // Purple
};

export const ENTITY_TYPE_META = {
  core: { label: 'Financial Hub', color: '#6366f1' },
  account: { label: 'Account', color: '#10b981' },
  expense: { label: 'Category Hub', color: '#a855f7' },
  monthly_item: { label: 'Monthly Expense', color: '#f97316' },
  debt: { label: 'Credit Card / Debt', color: '#f43f5e' },
  goal: { label: 'Savings Goal', color: '#f59e0b' },
};

const CATEGORIES = ['Fixed', 'Variable', 'Debt', 'Investment'];

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';
}

export function inferExpenseCategory(name = '', explicitCategory = '') {
  if (explicitCategory && CATEGORIES.includes(explicitCategory)) {
    return explicitCategory;
  }
  const lower = String(name || '').toLowerCase();
  if (
    lower.includes('mp2') ||
    lower.includes('invest') ||
    lower.includes('fund') ||
    lower.includes('saving') ||
    lower.includes('stock') ||
    lower.includes('pru')
  ) {
    return 'Investment';
  }
  if (
    lower.includes('cc') ||
    lower.includes('card') ||
    lower.includes('atome') ||
    lower.includes('zed') ||
    lower.includes('loan') ||
    lower.includes('debt') ||
    lower.includes('rcbc') ||
    lower.includes('sb cc') ||
    lower.includes('installment')
  ) {
    return 'Debt';
  }
  if (
    lower.includes('rent') ||
    lower.includes('electric') ||
    lower.includes('water') ||
    lower.includes('internet') ||
    lower.includes('parent') ||
    lower.includes('iphone') ||
    lower.includes('insurance') ||
    lower.includes('bill') ||
    lower.includes('tuition')
  ) {
    return 'Fixed';
  }
  return 'Variable';
}

/**
 * Extracts active monthly expenses across both the 5th and 20th payroll
 * periods (plus any legacy flat monthData.expenses array).
 */
export function extractMonthlyExpenses(budgetData = {}, monthKey = '') {
  const md = budgetData?.[monthKey];
  if (!md || typeof md !== 'object') return [];

  const collected = [];
  const pushFromList = (list, periodLabel) => {
    if (!Array.isArray(list)) return;
    list.forEach((raw, idx) => {
      if (!raw || typeof raw !== 'object') return;
      const name = String(raw.name || raw.description || '').trim() || `Expense ${idx + 1}`;
      const amount = Math.max(0, Number(raw.amount) || 0);
      const budget = Math.max(0, Number(raw.budget) || 0);
      const effectiveAmount = amount > 0 ? amount : 0;
      if (effectiveAmount <= 0) return;

      collected.push({
        id: raw.id
          ? `mexp-${periodLabel}-${raw.id}`
          : `mexp-${periodLabel}-${slugify(name)}-${idx}`,
        name,
        amount: effectiveAmount,
        budget,
        period: raw.period || periodLabel,
        category: inferExpenseCategory(name, raw.category),
        done: Boolean(raw.done),
      });
    });
  };

  pushFromList(md['5th']?.expenses, '5th');
  pushFromList(md['20th']?.expenses, '20th');

  // Legacy flat structure fallback if neither 5th nor 20th had items
  if (collected.length === 0 && Array.isArray(md.expenses)) {
    pushFromList(md.expenses, 'Monthly');
  }

  return collected;
}

export function getNodeRadius(node, nodeSizeScale = 1) {
  const scale = Math.max(0.5, Math.min(2.5, Number(nodeSizeScale) || 1));
  if (!node) return 14 * scale;
  if (node.type === 'core') return 25 * scale;
  if (node.type === 'expense') return 18 * scale;
  if (node.type === 'monthly_item') {
    const raw = 9.5 + Math.log10(Math.max(node.val || 500, 500)) * 1.75;
    return Math.max(11, Math.min(19, raw)) * scale;
  }
  const raw = 12 + Math.log10(Math.max(node.val || 1000, 1000)) * 2.15;
  return Math.max(13, Math.min(24, raw)) * scale;
}

/**
 * Builds the financial graph nodes and links using stable IDs, preserving
 * existing live coordinates or auto-saved pinned coordinates, and seeding
 * new nodes in well-separated concentric rings to eliminate initial crowding.
 */
export function buildFinancialGraph({
  budgetData = {},
  accounts = [],
  debts = [],
  majorExpenses = [],
  monthKey = '',
  savedPositions = {},
  existingNodes = [],
  centerX = 480,
  centerY = 340,
} = {}) {
  const existingMap = new Map(
    (Array.isArray(existingNodes) ? existingNodes : []).map((n) => [n.id, n])
  );
  const saved = savedPositions && typeof savedPositions === 'object' ? savedPositions : {};

  const resolveCoords = (id, defaultX, defaultY) => {
    const live = existingMap.get(id);
    if (live && Number.isFinite(live.x) && Number.isFinite(live.y)) {
      return {
        x: live.x,
        y: live.y,
        vx: live.pinned ? 0 : live.vx || 0,
        vy: live.pinned ? 0 : live.vy || 0,
        pinned: Boolean(live.pinned),
      };
    }
    const stored = saved[id];
    if (stored && Number.isFinite(Number(stored.x)) && Number.isFinite(Number(stored.y))) {
      return {
        x: Number(stored.x),
        y: Number(stored.y),
        vx: 0,
        vy: 0,
        pinned: stored.pinned !== false,
      };
    }
    return { x: defaultX, y: defaultY, vx: 0, vy: 0, pinned: false };
  };

  const safeAccounts = Array.isArray(accounts) ? accounts : [];
  const safeDebts = Array.isArray(debts) ? debts : [];
  const safeGoals = Array.isArray(majorExpenses) ? majorExpenses : [];
  const monthlyExpenses = extractMonthlyExpenses(budgetData, monthKey);

  const totalAssets = safeAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
  const totalDebts = safeDebts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
  const netWorth = totalAssets - totalDebts;

  const nodes = [];
  const links = [];

  // 1. Core Financial Hub (Ring 0)
  {
    const pos = resolveCoords('core-user', centerX, centerY);
    nodes.push({
      id: 'core-user',
      label: 'User Financial Hub',
      sub: 'Live Net Worth',
      type: 'core',
      val: Math.max(Math.abs(netWorth), 100000),
      amount: netWorth,
      color: ENTITY_TYPE_META.core.color,
      parentId: null,
      ...pos,
    });
  }

  // 2. Accounts (Ring 1 — generous radius so accounts never crowd the hub)
  const accountRingRadius = Math.max(185, Math.min(250, 145 + safeAccounts.length * 9));
  const accountAngles = new Map();
  safeAccounts.forEach((acc, i) => {
    const id = `acc-${acc.id}`;
    const angle = (i / Math.max(safeAccounts.length, 1)) * Math.PI * 2 - Math.PI / 2;
    accountAngles.set(id, angle);
    const pos = resolveCoords(
      id,
      centerX + Math.cos(angle) * accountRingRadius,
      centerY + Math.sin(angle) * accountRingRadius
    );
    nodes.push({
      id,
      label: acc.name || 'Account',
      sub: acc.type || 'Account',
      type: 'account',
      accountType: acc.type || 'Savings',
      val: Math.max(Number(acc.balance) || 0, 5000),
      amount: Number(acc.balance) || 0,
      color: ACCOUNT_TYPE_COLORS[acc.type] || ACCOUNT_TYPE_COLORS.Default,
      parentId: 'core-user',
      ...pos,
    });
    links.push({ source: 'core-user', target: id, kind: 'account' });
  });

  // 3. Category Hubs (Ring 2 — placed at four clean diagonal quadrants)
  const categoryRadius = accountRingRadius + 120;
  const categoryAngles = new Map();
  const categoryTotals = { Fixed: 0, Variable: 0, Debt: 0, Investment: 0 };
  monthlyExpenses.forEach((e) => {
    categoryTotals[e.category] = (categoryTotals[e.category] || 0) + e.amount;
  });

  CATEGORIES.forEach((cat, i) => {
    const id = `cat-${cat}`;
    const angle = (i / CATEGORIES.length) * Math.PI * 2 + Math.PI / 4;
    categoryAngles.set(cat, angle);
    const pos = resolveCoords(
      id,
      centerX + Math.cos(angle) * categoryRadius,
      centerY + Math.sin(angle) * categoryRadius
    );
    nodes.push({
      id,
      label: `${cat} Category`,
      sub: 'Category Hub',
      type: 'expense',
      category: cat,
      val: Math.max(categoryTotals[cat] || 0, 20000),
      amount: categoryTotals[cat] || 0,
      color: CATEGORY_COLORS[cat] || '#f97316',
      parentId: 'core-user',
      ...pos,
    });
    links.push({ source: 'core-user', target: id, kind: 'category' });
  });

  // 4. Itemized Monthly Expenses (Ring 3 — fanned cleanly outside their parent category)
  const byCategory = new Map();
  monthlyExpenses.forEach((exp) => {
    if (!byCategory.has(exp.category)) byCategory.set(exp.category, []);
    byCategory.get(exp.category).push(exp);
  });

  byCategory.forEach((items, cat) => {
    const parentId = `cat-${cat}`;
    const baseAngle = categoryAngles.get(cat) ?? 0;
    const spreadArc = Math.min(Math.PI * 0.65, Math.max(0.35, items.length * 0.16));
    items.forEach((exp, idx) => {
      const frac = items.length === 1 ? 0 : idx / (items.length - 1) - 0.5;
      const angle = baseAngle + frac * spreadArc;
      const radialTier = categoryRadius + 115 + (idx % 2) * 38;
      const pos = resolveCoords(
        exp.id,
        centerX + Math.cos(angle) * radialTier,
        centerY + Math.sin(angle) * radialTier
      );
      nodes.push({
        id: exp.id,
        label: exp.name,
        sub: `${exp.period} Payroll · ${cat}`,
        type: 'monthly_item',
        category: cat,
        period: exp.period,
        val: Math.max(exp.amount, 1500),
        amount: exp.amount,
        color: CATEGORY_COLORS[cat] || '#f97316',
        parentId,
        ...pos,
      });
      links.push({ source: parentId, target: exp.id, kind: 'monthly_item' });
    });
  });

  // 5. Credit Cards / Debts (Outer Right/Bottom-Right Arc so cards stay separated)
  const debtRadius = accountRingRadius + 95;
  safeDebts.forEach((d, i) => {
    const id = `debt-${d.id}`;
    const frac = safeDebts.length <= 1 ? 0 : i / (safeDebts.length - 1) - 0.5;
    const angle = 0.08 + frac * Math.min(Math.PI * 0.72, Math.max(0.4, safeDebts.length * 0.2));
    const pos = resolveCoords(
      id,
      centerX + Math.cos(angle) * debtRadius,
      centerY + Math.sin(angle) * debtRadius
    );
    nodes.push({
      id,
      label: d.name || 'Credit Card',
      sub: d.limit ? `Credit Card · Limit ₱${Number(d.limit).toLocaleString()}` : 'Credit Card / Debt',
      type: 'debt',
      val: Math.max(Number(d.balance) || 0, 8000),
      amount: Number(d.balance) || 0,
      color: ENTITY_TYPE_META.debt.color,
      parentId: 'core-user',
      ...pos,
    });
    links.push({ source: 'core-user', target: id, kind: 'debt' });
  });

  // 6. Savings Goals / Major Expenses (Fanned cleanly outside their parent Savings/Investment account)
  const primaryGoalAccount =
    nodes.find((n) => n.type === 'account' && (n.accountType === 'Savings' || n.accountType === 'Investment')) ||
    nodes.find((n) => n.id === 'core-user');
  const goalParentId = primaryGoalAccount ? primaryGoalAccount.id : 'core-user';
  const goalBaseAngle = accountAngles.get(goalParentId) ?? -Math.PI * 0.75;
  const goalSpread = Math.min(Math.PI * 0.95, Math.max(0.5, safeGoals.length * 0.16));

  safeGoals.forEach((m, i) => {
    const id = `goal-${m.id}`;
    const frac = safeGoals.length <= 1 ? 0 : i / (safeGoals.length - 1) - 0.5;
    const angle = goalBaseAngle + frac * goalSpread;
    const radialTier = accountRingRadius + 135 + (i % 2) * 44;
    const pos = resolveCoords(
      id,
      centerX + Math.cos(angle) * radialTier,
      centerY + Math.sin(angle) * radialTier
    );
    nodes.push({
      id,
      label: m.name || 'Savings Goal',
      sub: `Target ₱${(Number(m.budget) || 0).toLocaleString()}`,
      type: 'goal',
      budget: Number(m.budget) || 0,
      val: Math.max(Number(m.budget) || Number(m.actual) || 0, 10000),
      amount: Number(m.actual) || 0,
      color: ENTITY_TYPE_META.goal.color,
      parentId: goalParentId,
      ...pos,
    });
    links.push({ source: goalParentId, target: id, kind: 'goal' });
  });

  return { nodes, links, monthlyExpenses };
}

/**
 * Returns IDs of connected child nodes that move together when dragging a hub
 * node with "Move Cluster" enabled.
 */
export function getClusterChildIds(hubNodeId, nodes = [], links = []) {
  const hub = nodes.find((n) => n.id === hubNodeId);
  if (!hub) return [];

  // Core hub moves the entire graph constellation when Move Cluster is active
  if (hub.type === 'core') {
    return nodes.filter((n) => n.id !== hubNodeId).map((n) => n.id);
  }

  // Category hub moves its connected monthly expense leaves
  if (hub.type === 'expense') {
    return links
      .filter((l) => l.source === hubNodeId)
      .map((l) => l.target)
      .filter((id) => id !== hubNodeId);
  }

  // Account hub moves any savings goals linked to it
  if (hub.type === 'account') {
    return links
      .filter((l) => l.source === hubNodeId && l.kind === 'goal')
      .map((l) => l.target)
      .filter((id) => id !== hubNodeId);
  }

  return [];
}

/**
 * Converts canvas-relative CSS pixel coordinates into world graph coordinates
 * using the exact inverse of the camera transform.
 */
export function screenToWorld(screenX, screenY, { width, height, zoom = 1, panX = 0, panY = 0 }) {
  const cx = width / 2;
  const cy = height / 2;
  const safeZoom = Math.max(0.2, Number(zoom) || 1);
  return {
    x: (screenX - cx - panX) / safeZoom + cx,
    y: (screenY - cy - panY) / safeZoom + cy,
  };
}

export function worldToScreen(worldX, worldY, { width, height, zoom = 1, panX = 0, panY = 0 }) {
  const cx = width / 2;
  const cy = height / 2;
  const safeZoom = Math.max(0.2, Number(zoom) || 1);
  return {
    x: (worldX - cx) * safeZoom + cx + panX,
    y: (worldY - cy) * safeZoom + cy + panY,
  };
}

export function isNodeMatchingFilter(node, filterType = 'all') {
  if (!node) return false;
  if (filterType === 'all') return true;
  return node.type === filterType || node.type === 'core';
}

/**
 * Topmost-first hit test. Prioritizes visible (filtered-in) circles drawn last
 * so overlapping circles always grab the exact circle on top.
 */
export function hitTestNode(
  nodes = [],
  worldX,
  worldY,
  { nodeSizeScale = 1, zoom = 1, filterType = 'all', isTouch = false } = {}
) {
  const extraPadding = (isTouch ? 18 : 10) / Math.max(zoom, 0.55);

  // Pass 1: Active / filtered-in nodes in reverse render order (topmost first)
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const n = nodes[i];
    if (!isNodeMatchingFilter(n, filterType)) continue;
    const hitR = getNodeRadius(n, nodeSizeScale) + extraPadding;
    const dx = n.x - worldX;
    const dy = n.y - worldY;
    if (dx * dx + dy * dy <= hitR * hitR) return n;
  }

  // Pass 2: Dimmed nodes fallback so every circle remains grab-able
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const n = nodes[i];
    if (isNodeMatchingFilter(n, filterType)) continue;
    const hitR = getNodeRadius(n, nodeSizeScale) + extraPadding * 0.7;
    const dx = n.x - worldX;
    const dy = n.y - worldY;
    if (dx * dx + dy * dy <= hitR * hitR) return n;
  }

  return null;
}

/**
 * Runs one collision-aware force simulation tick.
 * Strictly respects pinned and actively dragged nodes (zero drift).
 */
export function stepGraphPhysics(
  nodes = [],
  links = [],
  {
    alpha = 0.5,
    centerX = 480,
    centerY = 340,
    repelForce = 70,
    nodeSizeScale = 1,
  } = {}
) {
  if (!nodes.length || alpha <= 0.002) {
    nodes.forEach((n) => {
      n.vx = 0;
      n.vy = 0;
    });
    return 0;
  }

  const nodeMap = new Map();
  const radii = new Map();
  nodes.forEach((n) => {
    nodeMap.set(n.id, n);
    radii.set(n.id, getNodeRadius(n, nodeSizeScale));
  });

  const isLocked = (n) => Boolean(n.isDragging || n.pinned);

  // 1. Gentle centering pull (keeps unpinned graph cohesive)
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    if (isLocked(n)) continue;
    const gravity = n.type === 'core' ? 0.018 : 0.0024;
    n.vx += (centerX - n.x) * gravity * alpha;
    n.vy += (centerY - n.y) * gravity * alpha;
  }

  // 2. Pairwise Repulsion + Hard Collision Separation (prevents circle overlap)
  const clearanceBase = Math.max(24, repelForce * 0.92);
  for (let i = 0; i < nodes.length; i += 1) {
    const a = nodes[i];
    const rA = radii.get(a.id) || 14;
    for (let j = i + 1; j < nodes.length; j += 1) {
      const b = nodes[j];
      const rB = radii.get(b.id) || 14;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let distSq = dx * dx + dy * dy;

      if (distSq < 0.01) {
        // Deterministic nudge if two circles share exact coordinates
        const angle = ((i * 31 + j * 17) % 360) * (Math.PI / 180);
        dx = Math.cos(angle);
        dy = Math.sin(angle);
        distSq = 1;
      }

      const dist = Math.sqrt(distSq);
      const minSpacing = rA + rB + clearanceBase;
      const lockedA = isLocked(a);
      const lockedB = isLocked(b);

      if (dist < minSpacing && !(lockedA && lockedB)) {
        const overlap = minSpacing - dist;
        const ux = dx / dist;
        const uy = dy / dist;
        const push = overlap * 0.14 * Math.max(alpha, 0.25);

        if (!lockedA && !lockedB) {
          a.vx -= ux * push * 0.5;
          a.vy -= uy * push * 0.5;
          b.vx += ux * push * 0.5;
          b.vy += uy * push * 0.5;
        } else if (!lockedA && lockedB) {
          a.vx -= ux * push;
          a.vy -= uy * push;
        } else if (lockedA && !lockedB) {
          b.vx += ux * push;
          b.vy += uy * push;
        }
      }
    }
  }

  // 3. Soft Spring Attraction along connected edges
  for (let i = 0; i < links.length; i += 1) {
    const l = links[i];
    const s = nodeMap.get(l.source);
    const t = nodeMap.get(l.target);
    if (!s || !t) continue;
    const lockedS = isLocked(s);
    const lockedT = isLocked(t);
    if (lockedS && lockedT) continue;

    const dx = t.x - s.x;
    const dy = t.y - s.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const idealLen =
      l.kind === 'monthly_item' || l.kind === 'goal'
        ? 115 + repelForce * 0.55
        : 165 + repelForce * 0.7;
    const force = (dist - idealLen) * 0.0085 * alpha;
    const fx = (dx / dist) * force;
    const fy = (dy / dist) * force;

    if (!lockedS) {
      s.vx += fx;
      s.vy += fy;
    }
    if (!lockedT) {
      t.vx -= fx;
      t.vy -= fy;
    }
  }

  // 4. Damping + Velocity Clamping + Position Integration (unbounded infinite canvas)
  const maxSpeed = 18;
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    if (isLocked(n)) {
      n.vx = 0;
      n.vy = 0;
      continue;
    }
    n.vx *= 0.72;
    n.vy *= 0.72;

    const speed = Math.sqrt(n.vx * n.vx + n.vy * n.vy);
    if (speed > maxSpeed) {
      n.vx = (n.vx / speed) * maxSpeed;
      n.vy = (n.vy / speed) * maxSpeed;
    }

    n.x += n.vx;
    n.y += n.vy;
  }

  return alpha * 0.975;
}

/**
 * Computes a clean camera { zoom, panX, panY } that frames all visible nodes
 * comfortably inside the given viewport dimensions.
 */
export function computeFitCamera(
  nodes = [],
  { width = 800, height = 650, filterType = 'all', nodeSizeScale = 1, padding = 72 } = {}
) {
  const visible = nodes.filter((n) => isNodeMatchingFilter(n, filterType));
  const pool = visible.length > 0 ? visible : nodes;
  if (!pool.length) return { zoom: 1, panX: 0, panY: 0 };

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  pool.forEach((n) => {
    const r = getNodeRadius(n, nodeSizeScale) + 28;
    if (n.x - r < minX) minX = n.x - r;
    if (n.x + r > maxX) maxX = n.x + r;
    if (n.y - r < minY) minY = n.y - r;
    if (n.y + r > maxY) maxY = n.y + r;
  });

  const boxW = Math.max(120, maxX - minX);
  const boxH = Math.max(120, maxY - minY);
  const availW = Math.max(180, width - padding * 2);
  const availH = Math.max(180, height - padding * 2);

  const zoom = Math.max(0.35, Math.min(1.35, Math.min(availW / boxW, availH / boxH)));
  const boxCenterX = (minX + maxX) / 2;
  const boxCenterY = (minY + maxY) / 2;
  const cx = width / 2;
  const cy = height / 2;

  return {
    zoom,
    panX: (cx - boxCenterX) * zoom,
    panY: (cy - boxCenterY) * zoom,
  };
}

export function extractSavedLayoutMap(nodes = []) {
  const positions = {};
  nodes.forEach((n) => {
    if (n.pinned && Number.isFinite(n.x) && Number.isFinite(n.y)) {
      positions[n.id] = {
        x: Math.round(n.x * 10) / 10,
        y: Math.round(n.y * 10) / 10,
        pinned: true,
      };
    }
  });
  return positions;
}

export function getMonthHeading(monthIdx, year) {
  return `${MONTH_NAMES[monthIdx] || 'Month'} ${year}`;
}
