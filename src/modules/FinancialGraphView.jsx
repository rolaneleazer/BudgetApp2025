import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Crosshair,
  GitBranch,
  Hand,
  Layers,
  Maximize2,
  Minus,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { Dialog, SheetContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/primitives';
import { MONTH_NAMES, cn, formatPeso, makeKey } from '@/lib/utils';
import {
  ENTITY_TYPE_META,
  GRAPH_STORAGE_KEY,
  buildFinancialGraph,
  computeFitCamera,
  extractMonthlyExpenses,
  extractSavedLayoutMap,
  getClusterChildIds,
  getMonthHeading,
  getNodeRadius,
  hitTestNode,
  isNodeMatchingFilter,
  screenToWorld,
  stepGraphPhysics,
} from '@/lib/financialGraphEngine';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All Entities', color: '#6366f1' },
  { id: 'account', label: 'Accounts', color: '#10b981' },
  { id: 'expense', label: 'Category Hubs', color: '#a855f7' },
  { id: 'monthly_item', label: 'Monthly Expenses', color: '#f97316' },
  { id: 'debt', label: 'Credit Cards', color: '#f43f5e' },
  { id: 'goal', label: 'Savings Goals', color: '#f59e0b' },
];

function readLocalSavedPositions() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(GRAPH_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalSavedPositions(positions) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GRAPH_STORAGE_KEY, JSON.stringify(positions || {}));
  } catch {
    // Ignore storage quota errors
  }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function rectsOverlap(a, b) {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}

export default function FinancialGraphView({
  budgetData = {},
  setBudgetData,
  accounts = [],
  debts = [],
  majorExpenses = [],
  fakeMode = false,
  readOnly = false,
}) {
  const { isDark } = useTheme();
  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();

  const [graphYear, setGraphYear] = useState(currentYear);
  const [graphMonth, setGraphMonth] = useState(now.getMonth());
  const [filterType, setFilterType] = useState('all');
  const [nodeSizeScale, setNodeSizeScale] = useState(1.0);
  const [repelForce, setRepelForce] = useState(72);
  const [labelDensity, setLabelDensity] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [moveCluster, setMoveCluster] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [pinnedCount, setPinnedCount] = useState(0);
  const [inspectorRev, setInspectorRev] = useState(0);

  // Mobile sheet state
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  // Canvas & persistent engine refs (never recreated on hover/click)
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const sizeRef = useRef({ width: 860, height: 660, dpr: 1 });
  const nodesRef = useRef([]);
  const linksRef = useRef([]);
  const alphaRef = useRef(1.0);
  const cameraRef = useRef({ zoom: 1.0, panX: 0, panY: 0 });
  const hoveredNodeIdRef = useRef(null);
  const hasAutoFittedRef = useRef(false);

  // Active pointer & gesture refs
  const activePointersRef = useRef(new Map());
  const dragStateRef = useRef(null); // { mode: 'node'|'pan'|'pinch', ... }
  const lastTapRef = useRef({ nodeId: null, time: 0 });
  const saveTimerRef = useRef(null);

  // Mirror latest UI controls into a ref read by the single RAF loop
  const uiRef = useRef({
    selectedNodeId,
    filterType,
    nodeSizeScale,
    repelForce,
    labelDensity,
    searchTerm,
    isDark,
    moveCluster,
  });
  uiRef.current = {
    selectedNodeId,
    filterType,
    nodeSizeScale,
    repelForce,
    labelDensity,
    searchTerm,
    isDark,
    moveCluster,
  };

  const selectedKey = useMemo(() => makeKey(graphYear, graphMonth), [graphYear, graphMonth]);

  // Stable memoized monthly expenses (reads 5th + 20th payroll periods!)
  const monthlyExpenses = useMemo(
    () => extractMonthlyExpenses(budgetData, selectedKey),
    [budgetData, selectedKey]
  );

  const totalMonthlyOutflow = useMemo(
    () => monthlyExpenses.reduce((sum, item) => sum + item.amount, 0),
    [monthlyExpenses]
  );

  // Merged saved positions (cloud budgetData.graphLayout + localStorage fallback)
  const savedPositions = useMemo(() => {
    const local = readLocalSavedPositions();
    const cloud = budgetData?.graphLayout?.positions;
    if (cloud && typeof cloud === 'object' && Object.keys(cloud).length > 0) {
      return { ...local, ...cloud };
    }
    return local;
  }, [budgetData?.graphLayout?.positions]);

  const savedPositionsRef = useRef(savedPositions);
  savedPositionsRef.current = savedPositions;

  // Debounced auto-save for arranged/pinned positions
  const persistLayout = useCallback(
    (explicitMap = null) => {
      const nextPositions = explicitMap || extractSavedLayoutMap(nodesRef.current);
      writeLocalSavedPositions(nextPositions);
      setPinnedCount(Object.keys(nextPositions).length);

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (readOnly || typeof setBudgetData !== 'function') return;

      saveTimerRef.current = setTimeout(() => {
        setBudgetData((prev) => ({
          ...(prev || {}),
          graphLayout: {
            positions: nextPositions,
            updatedAt: new Date().toISOString(),
          },
        }));
      }, 400);
    },
    [readOnly, setBudgetData]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Build / synchronize graph ONLY when actual financial entities or month change
  const graphSignature = useMemo(() => {
    const accSig = accounts.map((a) => `${a.id}:${a.name}:${a.type}:${a.balance}`).join('|');
    const debtSig = debts.map((d) => `${d.id}:${d.name}:${d.balance}:${d.limit}`).join('|');
    const goalSig = majorExpenses.map((m) => `${m.id}:${m.name}:${m.budget}:${m.actual}`).join('|');
    const expSig = monthlyExpenses.map((e) => `${e.id}:${e.name}:${e.amount}:${e.category}`).join('|');
    return `${selectedKey}::${accSig}::${debtSig}::${goalSig}::${expSig}`;
  }, [accounts, debts, majorExpenses, monthlyExpenses, selectedKey]);

  const [entityCounts, setEntityCounts] = useState({
    all: 0,
    account: 0,
    expense: 0,
    monthly_item: 0,
    debt: 0,
    goal: 0,
  });

  useEffect(() => {
    const { width, height } = sizeRef.current;
    const { nodes, links } = buildFinancialGraph({
      budgetData,
      accounts,
      debts,
      majorExpenses,
      monthKey: selectedKey,
      savedPositions: savedPositionsRef.current,
      existingNodes: nodesRef.current,
      centerX: width / 2,
      centerY: height / 2,
    });

    nodesRef.current = nodes;
    linksRef.current = links;
    alphaRef.current = 0.85;

    const counts = { all: nodes.length, account: 0, expense: 0, monthly_item: 0, debt: 0, goal: 0 };
    let pinned = 0;
    nodes.forEach((n) => {
      if (counts[n.type] !== undefined) counts[n.type] += 1;
      if (n.pinned) pinned += 1;
    });
    setEntityCounts(counts);
    setPinnedCount(pinned);
    setInspectorRev((r) => r + 1);

    // Pre-settle unpinned nodes slightly so first paint is already clean & readable
    for (let i = 0; i < 45; i += 1) {
      alphaRef.current = stepGraphPhysics(nodesRef.current, linksRef.current, {
        alpha: alphaRef.current,
        centerX: width / 2,
        centerY: height / 2,
        repelForce: uiRef.current.repelForce,
        nodeSizeScale: uiRef.current.nodeSizeScale,
      });
    }

    if (!hasAutoFittedRef.current && nodes.length > 0) {
      const fitted = computeFitCamera(nodes, {
        width,
        height,
        filterType: uiRef.current.filterType,
        nodeSizeScale: uiRef.current.nodeSizeScale,
      });
      cameraRef.current = fitted;
      setZoomPercent(Math.round(fitted.zoom * 100));
      hasAutoFittedRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphSignature]);

  // Gently re-warm physics when spacing/scale sliders change (pinned nodes stay locked!)
  useEffect(() => {
    alphaRef.current = Math.max(alphaRef.current, 0.55);
  }, [repelForce, nodeSizeScale]);

  // Camera helpers
  const fitGraphToView = useCallback(() => {
    const { width, height } = sizeRef.current;
    const fitted = computeFitCamera(nodesRef.current, {
      width,
      height,
      filterType: uiRef.current.filterType,
      nodeSizeScale: uiRef.current.nodeSizeScale,
    });
    cameraRef.current = fitted;
    setZoomPercent(Math.round(fitted.zoom * 100));
  }, []);

  const zoomBy = useCallback((factor) => {
    const cam = cameraRef.current;
    const nextZoom = Math.max(0.3, Math.min(2.8, cam.zoom * factor));
    const ratio = nextZoom / cam.zoom;
    cameraRef.current = {
      zoom: nextZoom,
      panX: cam.panX * ratio,
      panY: cam.panY * ratio,
    };
    setZoomPercent(Math.round(nextZoom * 100));
  }, []);

  const resetZoom100 = useCallback(() => {
    cameraRef.current = { zoom: 1.0, panX: 0, panY: 0 };
    setZoomPercent(100);
  }, []);

  const focusOnNode = useCallback((nodeId) => {
    const target = nodesRef.current.find((n) => n.id === nodeId);
    if (!target) return;
    const { width, height } = sizeRef.current;
    const zoom = Math.max(0.85, Math.min(1.5, cameraRef.current.zoom));
    cameraRef.current = {
      zoom,
      panX: (width / 2 - target.x) * zoom,
      panY: (height / 2 - target.y) * zoom,
    };
    setZoomPercent(Math.round(zoom * 100));
    setSelectedNodeId(target.id);
    setInspectorRev((r) => r + 1);
  }, []);

  const toggleNodePin = useCallback(
    (nodeId) => {
      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (!node) return;
      node.pinned = !node.pinned;
      if (!node.pinned) {
        alphaRef.current = Math.max(alphaRef.current, 0.55);
      }
      persistLayout();
      setInspectorRev((r) => r + 1);
      toast.success(node.pinned ? `Pinned "${node.label}" in place` : `Unpinned "${node.label}"`);
    },
    [persistLayout]
  );

  const handleUnpinAll = useCallback(() => {
    nodesRef.current.forEach((n) => {
      n.pinned = false;
    });
    alphaRef.current = 0.9;
    persistLayout({});
    setInspectorRev((r) => r + 1);
    toast.success('All circles unpinned and released to natural spacing.');
  }, [persistLayout]);

  const handleResetLayout = useCallback(() => {
    const { width, height } = sizeRef.current;
    const { nodes, links } = buildFinancialGraph({
      budgetData,
      accounts,
      debts,
      majorExpenses,
      monthKey: selectedKey,
      savedPositions: {},
      existingNodes: [],
      centerX: width / 2,
      centerY: height / 2,
    });
    nodesRef.current = nodes;
    linksRef.current = links;
    alphaRef.current = 0.95;

    for (let i = 0; i < 65; i += 1) {
      alphaRef.current = stepGraphPhysics(nodesRef.current, linksRef.current, {
        alpha: alphaRef.current,
        centerX: width / 2,
        centerY: height / 2,
        repelForce: uiRef.current.repelForce,
        nodeSizeScale: uiRef.current.nodeSizeScale,
      });
    }

    const fitted = computeFitCamera(nodesRef.current, {
      width,
      height,
      filterType: uiRef.current.filterType,
      nodeSizeScale: uiRef.current.nodeSizeScale,
    });
    cameraRef.current = fitted;
    setZoomPercent(Math.round(fitted.zoom * 100));
    persistLayout({});
    setInspectorRev((r) => r + 1);
    toast.success('Graph reset to clean auto-spaced layout.');
  }, [accounts, budgetData, debts, majorExpenses, persistLayout, selectedKey]);

  // Retina ResizeObserver + Single Persistent 60fps Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const updateCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(320, Math.round(rect.width));
      const height = Math.max(400, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (
        sizeRef.current.width !== width ||
        sizeRef.current.height !== height ||
        sizeRef.current.dpr !== dpr
      ) {
        sizeRef.current = { width, height, dpr };
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
    };

    updateCanvasSize();
    const ro = new ResizeObserver(updateCanvasSize);
    ro.observe(container);

    const ctx = canvas.getContext('2d');
    let animId = 0;
    const particles = Array.from({ length: 24 }, (_, idx) => ({
      offset: (idx / 24) % 1,
      speed: 0.004 + (idx % 5) * 0.0008,
    }));

    const renderFrame = () => {
      const { width, height, dpr } = sizeRef.current;
      const nodes = nodesRef.current;
      const links = linksRef.current;
      const ui = uiRef.current;
      const cam = cameraRef.current;

      // Step physics (pinned & dragging nodes never move from physics)
      if (alphaRef.current > 0.002) {
        alphaRef.current = stepGraphPhysics(nodes, links, {
          alpha: alphaRef.current,
          centerX: width / 2,
          centerY: height / 2,
          repelForce: ui.repelForce,
          nodeSizeScale: ui.nodeSizeScale,
        });
      }

      const palette = ui.isDark
        ? {
            bg: '#0c0c0e',
            dot: 'rgba(255, 255, 255, 0.06)',
            edge: 'rgba(148, 163, 184, 0.24)',
            edgeDim: 'rgba(148, 163, 184, 0.06)',
            edgeActive: '#10b981',
            labelBg: 'rgba(20, 20, 24, 0.9)',
            labelBorder: 'rgba(255, 255, 255, 0.14)',
            labelText: '#f4f4f5',
            labelMuted: '#a1a1aa',
            ringHighlight: '#ffffff',
            pinFill: '#f4f4f5',
            pinStroke: '#09090b',
          }
        : {
            bg: '#f8f8fa',
            dot: 'rgba(15, 23, 42, 0.08)',
            edge: 'rgba(71, 85, 105, 0.22)',
            edgeDim: 'rgba(71, 85, 105, 0.06)',
            edgeActive: '#059669',
            labelBg: 'rgba(255, 255, 255, 0.94)',
            labelBorder: 'rgba(15, 23, 42, 0.12)',
            labelText: '#09090b',
            labelMuted: '#52525b',
            ringHighlight: '#09090b',
            pinFill: '#09090b',
            pinStroke: '#ffffff',
          };

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle infinite dot grid aligned with pan & zoom
      const gridStep = Math.max(24, 44 * cam.zoom);
      const offsetX = ((width / 2 + cam.panX) % gridStep + gridStep) % gridStep;
      const offsetY = ((height / 2 + cam.panY) % gridStep + gridStep) % gridStep;
      ctx.fillStyle = palette.dot;
      for (let gx = offsetX; gx < width; gx += gridStep) {
        for (let gy = offsetY; gy < height; gy += gridStep) {
          ctx.fillRect(gx - 1, gy - 1, 2, 2);
        }
      }

      // Apply camera transform
      ctx.save();
      ctx.translate(width / 2 + cam.panX, height / 2 + cam.panY);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-width / 2, -height / 2);

      const nodeMap = new Map();
      nodes.forEach((n) => nodeMap.set(n.id, n));

      const focusId = ui.selectedNodeId || hoveredNodeIdRef.current;
      const connectedToFocus = new Set();
      if (focusId) {
        connectedToFocus.add(focusId);
        links.forEach((l) => {
          if (l.source === focusId) connectedToFocus.add(l.target);
          if (l.target === focusId) connectedToFocus.add(l.source);
        });
      }

      const activeEdges = [];

      // Draw edges
      for (let i = 0; i < links.length; i += 1) {
        const l = links[i];
        const s = nodeMap.get(l.source);
        const t = nodeMap.get(l.target);
        if (!s || !t) continue;

        const isHighlighted = focusId && (l.source === focusId || l.target === focusId);
        const isVisible =
          isNodeMatchingFilter(s, ui.filterType) && isNodeMatchingFilter(t, ui.filterType);

        if (isHighlighted) activeEdges.push({ s, t });

        ctx.strokeStyle = isHighlighted
          ? palette.edgeActive
          : isVisible
            ? palette.edge
            : palette.edgeDim;
        ctx.lineWidth = isHighlighted ? 2.2 / Math.sqrt(cam.zoom) : 1.15 / Math.sqrt(cam.zoom);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);
        ctx.stroke();
      }

      // Subtle flow dots along highlighted edges (or gentle hub edges when idle)
      const flowPool = activeEdges.length > 0 ? activeEdges : [];
      if (flowPool.length > 0) {
        ctx.fillStyle = palette.edgeActive;
        particles.forEach((p, idx) => {
          p.offset = (p.offset + p.speed) % 1;
          const edge = flowPool[idx % flowPool.length];
          const px = edge.s.x + (edge.t.x - edge.s.x) * p.offset;
          const py = edge.s.y + (edge.t.y - edge.s.y) * p.offset;
          ctx.beginPath();
          ctx.arc(px, py, 2.6 / Math.sqrt(cam.zoom), 0, Math.PI * 2);
          ctx.fill();
        });
      }

      const query = ui.searchTerm.trim().toLowerCase();

      // Draw circles
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        const r = getNodeRadius(n, ui.nodeSizeScale);
        const isSelected = ui.selectedNodeId === n.id;
        const isHovered = hoveredNodeIdRef.current === n.id;
        const isDragging = Boolean(n.isDragging);
        const isMatch = query.length > 0 && n.label.toLowerCase().includes(query);
        const isFilteredIn = isNodeMatchingFilter(n, ui.filterType);
        const isRelated = !focusId || connectedToFocus.has(n.id);

        const opacity = !isFilteredIn
          ? 0.16
          : query.length > 0 && !isMatch && !isSelected
            ? 0.32
            : focusId && !isRelated
              ? 0.42
              : 1;

        ctx.globalAlpha = opacity;

        // Soft ambient halo
        if (isSelected || isHovered || isDragging || isMatch) {
          ctx.fillStyle = `${n.color}38`;
          ctx.beginPath();
          ctx.arc(n.x, n.y, r + (isDragging ? 11 : 8), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `${n.color}1c`;
          ctx.beginPath();
          ctx.arc(n.x, n.y, r + 4.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Main circle fill
        ctx.fillStyle = n.color;
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fill();

        // Crisp ring for selected, dragging, hovered, or search-matched circles
        if (isSelected || isDragging || isMatch) {
          ctx.strokeStyle = palette.ringHighlight;
          ctx.lineWidth = (isDragging ? 3 : 2.2) / Math.sqrt(cam.zoom);
          ctx.stroke();
        } else if (isHovered) {
          ctx.strokeStyle = `${palette.ringHighlight}99`;
          ctx.lineWidth = 1.6 / Math.sqrt(cam.zoom);
          ctx.stroke();
        }

        // Subtle pin marker on top-right edge for pinned circles
        if (n.pinned) {
          const pinX = n.x + r * 0.72;
          const pinY = n.y - r * 0.72;
          const pinR = Math.max(3.4, 4.2 / Math.sqrt(cam.zoom));
          ctx.fillStyle = palette.pinFill;
          ctx.strokeStyle = palette.pinStroke;
          ctx.lineWidth = 1.5 / Math.sqrt(cam.zoom);
          ctx.beginPath();
          ctx.arc(pinX, pinY, pinR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        ctx.globalAlpha = 1;
      }

      // Draw crisp labels with overlap avoidance so labels stay legible
      const placedRects = [];
      const prioritizedLabels = [...nodes].sort((a, b) => {
        const score = (n) => {
          if (n.isDragging || ui.selectedNodeId === n.id) return 100;
          if (hoveredNodeIdRef.current === n.id) return 90;
          if (query && n.label.toLowerCase().includes(query)) return 80;
          if (n.type === 'core') return 70;
          if (n.type === 'account' || n.type === 'expense') return 50;
          if (n.type === 'debt') return 40;
          return 25;
        };
        return score(b) - score(a);
      });

      const invScale = 1 / Math.max(0.65, Math.min(1.4, cam.zoom));
      const fontSize = Math.round(11 * invScale * 10) / 10;

      for (let i = 0; i < prioritizedLabels.length; i += 1) {
        const n = prioritizedLabels[i];
        const isSelected = ui.selectedNodeId === n.id;
        const isHovered = hoveredNodeIdRef.current === n.id;
        const isDragging = Boolean(n.isDragging);
        const isMatch = query.length > 0 && n.label.toLowerCase().includes(query);
        const isFilteredIn = isNodeMatchingFilter(n, ui.filterType);

        if (!isFilteredIn && !isSelected && !isHovered) continue;

        const forceShow = isSelected || isHovered || isDragging || isMatch;
        const allowedByDensity =
          ui.labelDensity === 'all' ||
          (ui.labelDensity === 'hubs' && (n.type === 'core' || n.type === 'account' || n.type === 'expense')) ||
          (ui.labelDensity === 'hover' && forceShow);

        if (!allowedByDensity && !forceShow) continue;

        const r = getNodeRadius(n, ui.nodeSizeScale);
        const text = n.label.length > 26 && !forceShow ? `${n.label.slice(0, 24)}…` : n.label;
        ctx.font = `${n.type === 'core' || isSelected ? 600 : 500} ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
        const textWidth = ctx.measureText(text).width;
        const padX = 7 * invScale;
        const boxH = 19 * invScale;
        const boxW = textWidth + padX * 2;
        const boxX = n.x - boxW / 2;
        const boxY = n.y + r + 6 * invScale;

        const rect = { x: boxX - 2, y: boxY - 2, w: boxW + 4, h: boxH + 4 };
        if (!forceShow && placedRects.some((prev) => rectsOverlap(prev, rect))) {
          continue;
        }
        placedRects.push(rect);

        ctx.globalAlpha = focusId && !connectedToFocus.has(n.id) && !forceShow ? 0.38 : 1;
        ctx.fillStyle = palette.labelBg;
        drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 6 * invScale);
        ctx.fill();
        ctx.strokeStyle = isSelected || isMatch ? palette.edgeActive : palette.labelBorder;
        ctx.lineWidth = (isSelected || isMatch ? 1.4 : 1) / Math.sqrt(cam.zoom);
        ctx.stroke();

        ctx.fillStyle = isSelected || isHovered ? palette.labelText : palette.labelMuted;
        if (n.type === 'core' || isSelected || isHovered || isMatch) {
          ctx.fillStyle = palette.labelText;
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, n.x, boxY + boxH / 2 + 0.5);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
      animId = requestAnimationFrame(renderFrame);
    };

    animId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
    };
  }, []);

  // Mouse wheel zoom centered smoothly on the cursor
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onWheel = (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const { width, height } = sizeRef.current;
      const cam = cameraRef.current;

      const before = screenToWorld(sx, sy, { width, height, ...cam });
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const nextZoom = Math.max(0.3, Math.min(2.8, cam.zoom * factor));

      const cx = width / 2;
      const cy = height / 2;
      const nextPanX = sx - cx - (before.x - cx) * nextZoom;
      const nextPanY = sy - cy - (before.y - cy) * nextZoom;

      cameraRef.current = { zoom: nextZoom, panX: nextPanX, panY: nextPanY };
      setZoomPercent(Math.round(nextZoom * 100));
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  // Unified Pointer Event handlers (Mouse + Trackpad + iPhone Touch & Pinch)
  const getLocalPointerPos = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { sx: 0, sy: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      sx: e.clientX - rect.left,
      sy: e.clientY - rect.top,
    };
  };

  const releaseActiveDragFlags = () => {
    const drag = dragStateRef.current;
    if (drag?.mode === 'node') {
      const target = nodesRef.current.find((n) => n.id === drag.nodeId);
      if (target) target.isDragging = false;
      (drag.clusterChildIds || []).forEach((cid) => {
        const child = nodesRef.current.find((n) => n.id === cid);
        if (child) child.isDragging = false;
      });
    }
  };

  const handlePointerDown = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }

    const { sx, sy } = getLocalPointerPos(e);
    activePointersRef.current.set(e.pointerId, { x: sx, y: sy });

    // Two-finger Pinch-to-Zoom + Pan gesture
    if (activePointersRef.current.size === 2) {
      releaseActiveDragFlags();
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const { width, height } = sizeRef.current;
      const cam = cameraRef.current;
      const anchorWorld = screenToWorld(midX, midY, { width, height, ...cam });

      dragStateRef.current = {
        mode: 'pinch',
        startDist: dist,
        startZoom: cam.zoom,
        anchorWorld,
      };
      return;
    }

    if (activePointersRef.current.size > 2) return;

    const { width, height } = sizeRef.current;
    const cam = cameraRef.current;
    const world = screenToWorld(sx, sy, { width, height, ...cam });
    const target = hitTestNode(nodesRef.current, world.x, world.y, {
      nodeSizeScale: uiRef.current.nodeSizeScale,
      zoom: cam.zoom,
      filterType: uiRef.current.filterType,
      isTouch: e.pointerType === 'touch',
    });

    if (target) {
      const clusterChildIds = uiRef.current.moveCluster
        ? getClusterChildIds(target.id, nodesRef.current, linksRef.current)
        : [];

      target.isDragging = true;
      target.vx = 0;
      target.vy = 0;

      clusterChildIds.forEach((cid) => {
        const child = nodesRef.current.find((n) => n.id === cid);
        if (child) {
          child.isDragging = true;
          child.vx = 0;
          child.vy = 0;
        }
      });

      dragStateRef.current = {
        mode: 'node',
        pointerId: e.pointerId,
        nodeId: target.id,
        clusterChildIds,
        startScreenX: sx,
        startScreenY: sy,
        lastWorldX: world.x,
        lastWorldY: world.y,
        moved: false,
      };

      setSelectedNodeId(target.id);
      setInspectorRev((r) => r + 1);
      canvas.style.cursor = 'grabbing';
    } else {
      dragStateRef.current = {
        mode: 'pan',
        pointerId: e.pointerId,
        startScreenX: sx,
        startScreenY: sy,
        startPanX: cam.panX,
        startPanY: cam.panY,
        moved: false,
      };
      canvas.style.cursor = 'grabbing';
    }
  };

  const handlePointerMove = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { sx, sy } = getLocalPointerPos(e);

    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: sx, y: sy });
    }

    const drag = dragStateRef.current;
    const { width, height } = sizeRef.current;

    // 1. Two-finger Pinch-to-Zoom + Midpoint Pan
    if (drag?.mode === 'pinch' && activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      const nextZoom = Math.max(0.3, Math.min(2.8, drag.startZoom * (dist / drag.startDist)));
      const cx = width / 2;
      const cy = height / 2;
      const nextPanX = midX - cx - (drag.anchorWorld.x - cx) * nextZoom;
      const nextPanY = midY - cy - (drag.anchorWorld.y - cy) * nextZoom;

      cameraRef.current = { zoom: nextZoom, panX: nextPanX, panY: nextPanY };
      setZoomPercent(Math.round(nextZoom * 100));
      return;
    }

    // 2. Dragging a Circle (and optional connected cluster children)
    if (drag?.mode === 'node' && drag.pointerId === e.pointerId) {
      const world = screenToWorld(sx, sy, { width, height, ...cameraRef.current });
      const dx = world.x - drag.lastWorldX;
      const dy = world.y - drag.lastWorldY;

      if (!drag.moved && Math.hypot(sx - drag.startScreenX, sy - drag.startScreenY) > 3) {
        drag.moved = true;
      }

      const target = nodesRef.current.find((n) => n.id === drag.nodeId);
      if (target) {
        target.x += dx;
        target.y += dy;
        target.vx = 0;
        target.vy = 0;
      }

      if (drag.clusterChildIds.length > 0) {
        drag.clusterChildIds.forEach((cid) => {
          const child = nodesRef.current.find((n) => n.id === cid);
          if (child) {
            child.x += dx;
            child.y += dy;
            child.vx = 0;
            child.vy = 0;
          }
        });
      }

      drag.lastWorldX = world.x;
      drag.lastWorldY = world.y;
      alphaRef.current = Math.max(alphaRef.current, 0.25);
      return;
    }

    // 3. Panning Empty Canvas Background
    if (drag?.mode === 'pan' && drag.pointerId === e.pointerId) {
      const dx = sx - drag.startScreenX;
      const dy = sy - drag.startScreenY;
      if (!drag.moved && Math.hypot(dx, dy) > 3) {
        drag.moved = true;
      }
      cameraRef.current = {
        ...cameraRef.current,
        panX: drag.startPanX + dx,
        panY: drag.startPanY + dy,
      };
      return;
    }

    // 4. Hover feedback without triggering React re-renders
    if (e.pointerType !== 'touch') {
      const world = screenToWorld(sx, sy, { width, height, ...cameraRef.current });
      const hit = hitTestNode(nodesRef.current, world.x, world.y, {
        nodeSizeScale: uiRef.current.nodeSizeScale,
        zoom: cameraRef.current.zoom,
        filterType: uiRef.current.filterType,
        isTouch: false,
      });
      hoveredNodeIdRef.current = hit ? hit.id : null;
      canvas.style.cursor = hit ? 'grab' : 'default';
    }
  };

  const finishPointerInteraction = (e) => {
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }

    activePointersRef.current.delete(e.pointerId);
    const drag = dragStateRef.current;

    if (drag?.mode === 'pinch') {
      if (activePointersRef.current.size < 2) {
        dragStateRef.current = null;
      }
      return;
    }

    if (drag?.mode === 'node' && drag.pointerId === e.pointerId) {
      const target = nodesRef.current.find((n) => n.id === drag.nodeId);
      releaseActiveDragFlags();

      if (drag.moved && target) {
        // Pin dropped circle (and any cluster children moved with it) & auto-save
        target.pinned = true;
        (drag.clusterChildIds || []).forEach((cid) => {
          const child = nodesRef.current.find((n) => n.id === cid);
          if (child) child.pinned = true;
        });
        persistLayout();
        setInspectorRev((r) => r + 1);
      } else if (target) {
        // Quick click / tap: check for double-tap to unpin
        const nowMs = Date.now();
        if (lastTapRef.current.nodeId === target.id && nowMs - lastTapRef.current.time < 340) {
          if (target.pinned) {
            target.pinned = false;
            alphaRef.current = Math.max(alphaRef.current, 0.55);
            persistLayout();
            setInspectorRev((r) => r + 1);
            toast.success(`Unpinned "${target.label}"`);
          }
          lastTapRef.current = { nodeId: null, time: 0 };
        } else {
          lastTapRef.current = { nodeId: target.id, time: nowMs };
          // Open mobile inspector sheet on narrow viewports when tapping a circle
          if (typeof window !== 'undefined' && window.innerWidth < 1024) {
            setMobileInspectorOpen(true);
          }
        }
      }

      dragStateRef.current = null;
      if (canvas) canvas.style.cursor = hoveredNodeIdRef.current ? 'grab' : 'default';
      return;
    }

    if (drag?.mode === 'pan' && drag.pointerId === e.pointerId) {
      if (!drag.moved) {
        setSelectedNodeId(null);
      }
      dragStateRef.current = null;
      if (canvas) canvas.style.cursor = 'default';
    }
  };

  // Resolve Inspector data for currently selected node
  const selectedNode = useMemo(() => {
    void inspectorRev;
    if (!selectedNodeId) return null;
    return nodesRef.current.find((n) => n.id === selectedNodeId) || null;
  }, [selectedNodeId, inspectorRev]);

  const connectedNeighbors = useMemo(() => {
    void inspectorRev;
    if (!selectedNode) return [];
    const seen = new Set();
    const list = [];
    linksRef.current.forEach((l) => {
      if (l.source === selectedNode.id || l.target === selectedNode.id) {
        const otherId = l.source === selectedNode.id ? l.target : l.source;
        if (seen.has(otherId)) return;
        const other = nodesRef.current.find((n) => n.id === otherId);
        if (other) {
          seen.add(otherId);
          list.push(other);
        }
      }
    });
    return list;
  }, [selectedNode, inspectorRev]);

  const searchMatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    return nodesRef.current.filter((n) => n.label.toLowerCase().includes(q)).slice(0, 6);
  }, [searchTerm, entityCounts]);

  const fmtAmount = (val) => formatPeso(val, fakeMode);

  // Reusable Controls Panel Body (used in Desktop left rail & Mobile bottom sheet)
  const renderControlsBody = () => (
    <div className="space-y-5">
      {/* Entity Filter */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-muted-foreground">Filter Node Types</div>
        <div className="space-y-1">
          {FILTER_OPTIONS.map((opt) => {
            const active = filterType === opt.id;
            const count = entityCounts[opt.id] ?? 0;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterType(opt.id)}
                className={cn(
                  'w-full flex items-center justify-between rounded-xl px-3 min-h-[40px] text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-primary/12 text-primary font-semibold'
                    : 'text-foreground/85 hover:bg-secondary'
                )}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: opt.color }}
                  />
                  <span className="truncate">{opt.label}</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] text-muted-foreground">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Month Outflow Summary */}
      <div className="rounded-xl border border-border bg-secondary/45 px-3.5 py-3">
        <div className="text-xs font-medium text-muted-foreground">
          {getMonthHeading(graphMonth, graphYear)} Outflow
        </div>
        <div className="mt-1 font-mono tabular-nums text-lg font-bold text-rose-600 dark:text-rose-400">
          {fmtAmount(totalMonthlyOutflow)}
        </div>
        <div className="mt-0.5 text-[11px] text-muted-foreground">
          {monthlyExpenses.length} active payroll expense {monthlyExpenses.length === 1 ? 'node' : 'nodes'}
        </div>
      </div>

      {/* Hub Cluster Drag Toggle */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-foreground">Move Cluster</div>
          <div className="text-[11px] text-muted-foreground leading-snug">
            Pull linked children when dragging a hub
          </div>
        </div>
        <Switch checked={moveCluster} onCheckedChange={setMoveCluster} />
      </div>

      {/* Sliders */}
      <div className="space-y-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted-foreground">Node Size</span>
            <span className="font-mono tabular-nums text-foreground font-semibold">
              {nodeSizeScale.toFixed(1)}x
            </span>
          </div>
          <input
            type="range"
            min="0.6"
            max="2.0"
            step="0.1"
            value={nodeSizeScale}
            onChange={(e) => setNodeSizeScale(Number(e.target.value))}
            className="w-full accent-emerald-500 cursor-pointer"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted-foreground">Cluster Spacing</span>
            <span className="font-mono tabular-nums text-foreground font-semibold">
              {repelForce}px
            </span>
          </div>
          <input
            type="range"
            min="30"
            max="150"
            step="5"
            value={repelForce}
            onChange={(e) => setRepelForce(Number(e.target.value))}
            className="w-full accent-emerald-500 cursor-pointer"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground block">
            Label Display
          </label>
          <NativeSelect
            value={labelDensity}
            onChange={(e) => setLabelDensity(e.target.value)}
            className="h-9 text-xs"
          >
            <option value="all">Smart Auto-Spread Labels</option>
            <option value="hubs">Major Hubs & Accounts Only</option>
            <option value="hover">Hover / Selected Only</option>
          </NativeSelect>
        </div>
      </div>

      {/* Layout Actions */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleUnpinAll}
          disabled={pinnedCount === 0}
          className="h-9 text-xs gap-1.5"
        >
          <PinOff className="h-3.5 w-3.5" />
          Unpin All
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleResetLayout}
          className="h-9 text-xs gap-1.5"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Layout
        </Button>
      </div>
    </div>
  );

  // Reusable Inspector Panel Body (used in Desktop right rail & Mobile bottom sheet)
  const renderInspectorBody = () => {
    if (!selectedNode) {
      return (
        <div className="py-10 text-center space-y-2.5">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
            <Hand className="h-5 w-5" />
          </div>
          <div className="text-sm font-semibold text-foreground">Drag or Tap Any Circle</div>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-[220px] mx-auto">
            Grab any circle to move and pin it where you want, or drag empty canvas space to pan.
          </p>
        </div>
      );
    }

    const typeMeta = ENTITY_TYPE_META[selectedNode.type] || { label: 'Entity', color: selectedNode.color };
    const clusterChildren = getClusterChildIds(selectedNode.id, nodesRef.current, linksRef.current);

    return (
      <div className="space-y-4">
        {/* Selected Entity Header */}
        <div className="rounded-xl border border-border bg-secondary/40 p-3.5 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="h-3 w-3 rounded-full shrink-0"
                style={{ backgroundColor: selectedNode.color }}
              />
              <div className="text-sm font-semibold text-foreground truncate">
                {selectedNode.label}
              </div>
            </div>
            {selectedNode.pinned && (
              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                Pinned
              </span>
            )}
          </div>
          <div className="text-xs text-muted-foreground">
            {typeMeta.label}
            {selectedNode.sub ? ` · ${selectedNode.sub}` : ''}
          </div>
        </div>

        {/* Value / Balance Metric */}
        {selectedNode.amount !== undefined && (
          <div className="rounded-xl border border-border px-3.5 py-3">
            <div className="text-xs text-muted-foreground">
              {selectedNode.type === 'goal' ? 'Saved Toward Goal' : 'Value / Amount'}
            </div>
            <div className="mt-1 font-mono tabular-nums text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {fmtAmount(selectedNode.amount)}
            </div>
            {selectedNode.type === 'goal' && selectedNode.budget > 0 && (
              <div className="mt-0.5 text-xs text-muted-foreground font-mono tabular-nums">
                Target {fmtAmount(selectedNode.budget)}
              </div>
            )}
          </div>
        )}

        {/* Quick Node Actions */}
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant={selectedNode.pinned ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => toggleNodePin(selectedNode.id)}
            className="h-9 text-xs gap-1.5"
          >
            {selectedNode.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            {selectedNode.pinned ? 'Unpin Node' : 'Pin in Place'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => focusOnNode(selectedNode.id)}
            className="h-9 text-xs gap-1.5"
          >
            <Crosshair className="h-3.5 w-3.5" />
            Center
          </Button>
        </div>

        {clusterChildren.length > 0 && (
          <div className="text-[11px] text-muted-foreground leading-snug">
            Hub with {clusterChildren.length} linked {clusterChildren.length === 1 ? 'node' : 'nodes'}
            {moveCluster ? ' — dragging moves the full cluster.' : ' — toggle Move Cluster to drag together.'}
          </div>
        )}

        {/* Connected Neighbors (clickable jump list) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Connected Edges</span>
            <span className="font-mono tabular-nums">{connectedNeighbors.length}</span>
          </div>
          <div className="max-h-[260px] overflow-y-auto space-y-1 pr-0.5">
            {connectedNeighbors.map((other) => (
              <button
                key={other.id}
                type="button"
                onClick={() => focusOnNode(other.id)}
                className="w-full flex items-center justify-between gap-2 rounded-lg border border-border/75 bg-card hover:bg-secondary/60 px-3 min-h-[38px] text-left transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: other.color }}
                  />
                  <span className="text-xs font-medium text-foreground truncate">
                    {other.label}
                  </span>
                </span>
                <span className="font-mono tabular-nums text-[11px] text-muted-foreground shrink-0">
                  {other.amount !== undefined ? fmtAmount(other.amount) : 'View'}
                </span>
              </button>
            ))}
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setSelectedNodeId(null);
            setMobileInspectorOpen(false);
          }}
          className="w-full h-9 text-xs text-muted-foreground"
        >
          Clear Selection
        </Button>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* ─── TOP HEADER BAR ──────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h2 className="hidden md:block font-display text-xl font-bold tracking-tight text-foreground">
            Financial Knowledge Graph
          </h2>
          <p className="text-xs text-muted-foreground">
            Drag any circle to arrange and pin your layout · Drag empty space to pan · Scroll or pinch to zoom
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Month & Year Selectors */}
          <div className="flex items-center gap-1.5">
            <NativeSelect
              aria-label="Graph month"
              value={graphMonth}
              onChange={(e) => setGraphMonth(Number(e.target.value))}
              className="h-9 min-h-[36px] w-[124px] text-xs"
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx}>
                  {m}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="Graph year"
              value={graphYear}
              onChange={(e) => setGraphYear(Number(e.target.value))}
              className="h-9 min-h-[36px] w-[86px] text-xs font-mono tabular-nums"
            >
              {[currentYear - 2, currentYear - 1, currentYear, currentYear + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </NativeSelect>
          </div>

          {/* Search & Quick Jump */}
          <div className="relative flex-1 sm:flex-initial sm:w-[210px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Find node..."
              className="h-9 min-h-[36px] pl-8 pr-7 text-xs"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            {searchMatches.length > 0 && (
              <div className="absolute right-0 left-0 top-10 z-20 rounded-xl border border-border bg-card shadow-lg py-1 overflow-hidden">
                {searchMatches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      focusOnNode(m.id);
                      setSearchTerm('');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs hover:bg-secondary cursor-pointer"
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: m.color }}
                    />
                    <span className="truncate flex-1 text-foreground">{m.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ─── MAIN 3-ZONE WORKSPACE (DESKTOP) / FULL-BLEED CANVAS (MOBILE) ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_290px] gap-4 items-start">
        {/* Left Controls Rail (Desktop) */}
        <Card className="hidden lg:block">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-primary" />
              Graph Controls
            </CardTitle>
            <CardDescription className="text-xs">
              Filter entities, tune spacing, or reset your layout.
            </CardDescription>
          </CardHeader>
          <CardContent>{renderControlsBody()}</CardContent>
        </Card>

        {/* Center Interactive Retina Canvas */}
        <Card className="overflow-hidden p-0">
          <div
            ref={containerRef}
            className="relative w-full h-[64dvh] min-h-[440px] lg:h-[680px] select-none overflow-hidden"
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishPointerInteraction}
              onPointerCancel={finishPointerInteraction}
              style={{ touchAction: 'none' }}
              className="block w-full h-full"
            />

            {/* Top-Left Live Interaction Status & Quick Cluster Toggle */}
            <div className="pointer-events-auto absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMoveCluster((prev) => !prev)}
                title="Toggle pulling connected child circles when dragging a hub"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-xl border px-3 min-h-[36px] text-xs font-medium backdrop-blur-md transition-colors cursor-pointer',
                  moveCluster
                    ? 'border-primary/40 bg-primary/15 text-primary'
                    : 'border-border bg-card/85 text-muted-foreground hover:text-foreground'
                )}
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span className="whitespace-nowrap">
                  {moveCluster ? 'Cluster Drag On' : 'Single Node'}
                </span>
              </button>

              {pinnedCount > 0 && (
                <button
                  type="button"
                  onClick={handleUnpinAll}
                  title="Release all pinned circles"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card/85 px-3 min-h-[36px] text-xs font-medium text-foreground/85 hover:bg-secondary backdrop-blur-md transition-colors cursor-pointer"
                >
                  <Pin className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="font-mono tabular-nums">{pinnedCount}</span>
                  <span className="hidden sm:inline text-muted-foreground">pinned</span>
                </button>
              )}
            </div>

            {/* Top-Right Zoom & Fit Toolbar */}
            <div className="pointer-events-auto absolute top-3 right-3 flex items-center gap-1 rounded-xl border border-border bg-card/85 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => zoomBy(1.2)}
                aria-label="Zoom in"
                title="Zoom In"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-foreground hover:bg-secondary transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => zoomBy(0.84)}
                aria-label="Zoom out"
                title="Zoom Out"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-foreground hover:bg-secondary transition-colors cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={fitGraphToView}
                aria-label="Fit entire graph to view"
                title="Fit View"
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-foreground hover:bg-secondary transition-colors cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Fit</span>
              </button>
              <button
                type="button"
                onClick={resetZoom100}
                title="Reset zoom to 100%"
                className="inline-flex h-8 items-center rounded-lg px-2 font-mono tabular-nums text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
              >
                {zoomPercent}%
              </button>
            </div>

            {/* Bottom Caption (Desktop) */}
            <div className="hidden lg:flex pointer-events-none absolute bottom-3 left-3 right-3 items-center justify-between text-[11px] text-muted-foreground">
              <div className="rounded-xl border border-border bg-card/85 px-3 py-1.5 backdrop-blur-md">
                Drag any circle to move &amp; pin · Double-click a pinned circle to release · Drag background to pan
              </div>
              <div className="rounded-xl border border-border bg-card/85 px-3 py-1.5 backdrop-blur-md font-mono tabular-nums">
                {entityCounts.all} nodes · Auto-saved
              </div>
            </div>

            {/* Mobile Thumb-Zone Action Strip (44px+ hitboxes) */}
            <div className="lg:hidden pointer-events-auto absolute bottom-3 inset-x-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMobileControlsOpen(true)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border border-border bg-card/90 px-3 text-xs font-semibold text-foreground backdrop-blur-md active:scale-[0.98] transition-transform cursor-pointer"
              >
                <SlidersHorizontal className="h-4 w-4 text-primary" />
                <span>Controls</span>
              </button>
              <button
                type="button"
                onClick={fitGraphToView}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-2xl border border-border bg-card/90 px-3 text-xs font-semibold text-foreground backdrop-blur-md active:scale-[0.98] transition-transform cursor-pointer"
              >
                <Maximize2 className="h-4 w-4" />
                <span>Fit</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileInspectorOpen(true)}
                className={cn(
                  'inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border px-3 text-xs font-semibold backdrop-blur-md active:scale-[0.98] transition-transform cursor-pointer',
                  selectedNode
                    ? 'border-primary/40 bg-primary/15 text-primary'
                    : 'border-border bg-card/90 text-foreground'
                )}
              >
                <Layers className="h-4 w-4" />
                <span className="truncate">
                  {selectedNode ? selectedNode.label : 'Inspector'}
                </span>
              </button>
            </div>
          </div>
        </Card>

        {/* Right Inspector Rail (Desktop) */}
        <Card className="hidden lg:block">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              Node Inspector
            </CardTitle>
            <CardDescription className="text-xs">
              Inspect values, pin state, and jump to linked nodes.
            </CardDescription>
          </CardHeader>
          <CardContent>{renderInspectorBody()}</CardContent>
        </Card>
      </div>

      {/* ─── MOBILE IOS BOTTOM SHEET: GRAPH CONTROLS ─────────────────────── */}
      <Dialog open={mobileControlsOpen} onOpenChange={setMobileControlsOpen}>
        <SheetContent side="bottom">
          <div className="flex items-center justify-between gap-2 px-5 pt-2 pb-3 border-b border-border/75 shrink-0">
            <div>
              <DialogTitle className="text-[17px] font-semibold">Graph Controls</DialogTitle>
              <DialogDescription className="text-xs">
                Filter circles, adjust spacing, and manage pinned positions
              </DialogDescription>
            </div>
            <button
              type="button"
              onClick={() => setMobileControlsOpen(false)}
              aria-label="Close graph controls"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{renderControlsBody()}</div>
        </SheetContent>
      </Dialog>

      {/* ─── MOBILE IOS BOTTOM SHEET: NODE INSPECTOR ─────────────────────── */}
      <Dialog open={mobileInspectorOpen} onOpenChange={setMobileInspectorOpen}>
        <SheetContent side="bottom">
          <div className="flex items-center justify-between gap-2 px-5 pt-2 pb-3 border-b border-border/75 shrink-0">
            <div>
              <DialogTitle className="text-[17px] font-semibold">
                {selectedNode ? selectedNode.label : 'Node Inspector'}
              </DialogTitle>
              <DialogDescription className="text-xs">
                {selectedNode
                  ? `${(ENTITY_TYPE_META[selectedNode.type] || {}).label || 'Node'} details & connected edges`
                  : 'Tap any circle on the graph to inspect it'}
              </DialogDescription>
            </div>
            <button
              type="button"
              onClick={() => setMobileInspectorOpen(false)}
              aria-label="Close node inspector"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{renderInspectorBody()}</div>
        </SheetContent>
      </Dialog>
    </div>
  );
}
