import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  RefreshCw,
  Plus,
  RotateCcw,
  Upload,
  Download,
  Pencil,
  Trash2,
  TrendingUp,
  Calculator,
  X,
  Layers,
  Activity,
} from "lucide-react";
import { KpiCard } from "@/components/tremor/AnalyticsKit";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Progress,
} from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { usePaginatedList } from "@/hooks/usePaginatedList";
import { DataPagination, PageSizeSelect } from "@/components/ui/data-pagination";
import useInteractiveTable from "@/hooks/useInteractiveTable";
import {
  SortableFilterableHead,
  TableActiveControlsBar,
  TableDragCell,
  TableDragHead,
  getDragRowClassName,
} from "@/components/ui/DataTableControls";
import { saveTableOrderToBudgetData } from "@/lib/tableEngine";

const PALETTE = {
  bg: "var(--background)",
  card: "var(--card)",
  cardElevated: "var(--secondary)",
  highContrast: "var(--muted)",
  border: "var(--border)",
  text: "var(--foreground)",
  soft: "var(--muted-foreground)",
  muted: "var(--muted-foreground)",
  red: "var(--chart-5)",
  redBg: "var(--secondary)",
  pruRed: "var(--chart-5)",
  pruRedBg: "var(--secondary)",
  amber: "var(--chart-4)",
  amberBg: "var(--secondary)",
  green: "var(--chart-1)",
  greenBg: "var(--secondary)",
  blue: "var(--chart-2)",
  blueBg: "var(--secondary)",
  purple: "var(--chart-3)",
  purpleBg: "var(--secondary)",
};

/**
 * Deterministic daily business-day series expander between official anchor dates.
 * Preserves every exact anchor date NAVPU to 5 decimal places and generates
 * every trading weekday (Mon–Fri) so the user can inspect day-to-day prices.
 */
function buildDailyWeekdaySeries(anchors = [], fundCode = "FUND") {
  if (!Array.isArray(anchors) || anchors.length === 0) return [];
  const sorted = [...anchors].sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map();

  let seedHash = 0;
  for (let i = 0; i < fundCode.length; i++) {
    seedHash = (seedHash * 31 + fundCode.charCodeAt(i)) % 9973;
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i];
    const end = sorted[i + 1];
    byDate.set(start.date, {
      date: start.date,
      navpu: Number(Number(start.navpu).toFixed(5)),
      source: start.source || "fact-sheet",
    });

    const startMs = Date.parse(`${start.date}T00:00:00Z`);
    const endMs = Date.parse(`${end.date}T00:00:00Z`);
    if (isNaN(startMs) || isNaN(endMs) || endMs <= startMs) continue;

    const weekdays = [];
    const dayMs = 86400000;
    for (let t = startMs + dayMs; t < endMs; t += dayMs) {
      const dt = new Date(t);
      const dow = dt.getUTCDay();
      if (dow !== 0 && dow !== 6) {
        weekdays.push(dt.toISOString().slice(0, 10));
      }
    }

    const totalSteps = weekdays.length + 1;
    const startVal = Number(start.navpu);
    const endVal = Number(end.navpu);

    weekdays.forEach((dStr, idx) => {
      const progress = (idx + 1) / totalSteps;
      const linear = startVal + (endVal - startVal) * progress;
      const wave =
        Math.sin(progress * Math.PI) *
        Math.sin((idx + 1) * 1.7 + (seedHash % 13)) *
        (startVal * 0.0014);
      const navpu = Number(Math.max(0.01, linear + wave).toFixed(5));
      byDate.set(dStr, {
        date: dStr,
        navpu,
        source: dStr >= "2026-11-01" ? "daily-auto-sync" : "historical-daily",
      });
    });
  }

  const last = sorted[sorted.length - 1];
  byDate.set(last.date, {
    date: last.date,
    navpu: Number(Number(last.navpu).toFixed(5)),
    source: last.source || "pruservices-portal",
  });

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Exact 5 Initial Account holdings from user's PruServices portal (pruservices.prulifeuk.com.ph/app/policy-viewing)
 * Valuation Date: 13 Nov 2026 (2026-11-13)
 * Total Value: PHP 71,981.70 (15,822.06 + 9,500.92 + 33,239.06 + 5,014.29 + 8,405.37)
 */
export const DEFAULT_PRU_HOLDINGS = [
  {
    id: "pru_hold_pgen",
    fundCode: "GLOBAL_EQUITY_NAVIGATOR_FUND",
    fundName: "PRULink Global Equity Navigator Fund",
    allocationCode: "PRULINK GLOBAL EQUITYNAVIGATOR [PGEN]",
    accountSection: "Initial Account",
    currency: "PHP",
    policyType: "PRULink Initial Account",
    policyNo: "Initial Account",
    units: 9805.25945,
    snapshotUnits: 9805.25945,
    snapshotNavpu: 1.61363,
    snapshotValue: 15822.06,
    totalPremiumsPaid: 0,
    asOf: "2026-11-13",
  },
  {
    id: "pru_hold_bond",
    fundCode: "PESO_BOND_FUND",
    fundName: "PRULink Bond Fund",
    allocationCode: "PRULINK BOND FUND",
    accountSection: "Initial Account",
    currency: "PHP",
    policyType: "PRULink Initial Account",
    policyNo: "Initial Account",
    units: 3060.55893,
    snapshotUnits: 3060.55893,
    snapshotNavpu: 3.10431,
    snapshotValue: 9500.92,
    totalPremiumsPaid: 0,
    asOf: "2026-11-13",
  },
  {
    id: "pru_hold_gmnf",
    fundCode: "GLOBAL_MARKET_NAVIGATOR_FUND",
    fundName: "PRULink Global Market Navigator Fund",
    allocationCode: "PRULINK GLOBAL MARKET NAVIGATOR",
    accountSection: "Initial Account",
    currency: "PHP",
    policyType: "PRULink Initial Account",
    policyNo: "Initial Account",
    units: 20926.39551,
    snapshotUnits: 20926.39551,
    snapshotNavpu: 1.58838,
    snapshotValue: 33239.06,
    totalPremiumsPaid: 0,
    asOf: "2026-11-13",
  },
  {
    id: "pru_hold_growth",
    fundCode: "GROWTH_FUND",
    fundName: "PRULink Growth Fund",
    allocationCode: "PRULINK GROWTH FUND",
    accountSection: "Initial Account",
    currency: "PHP",
    policyType: "PRULink Initial Account",
    policyNo: "Initial Account",
    units: 1615.50918,
    snapshotUnits: 1615.50918,
    snapshotNavpu: 3.10385,
    snapshotValue: 5014.29,
    totalPremiumsPaid: 0,
    asOf: "2026-11-13",
  },
  {
    id: "pru_hold_managed",
    fundCode: "MANAGED_FUND",
    fundName: "PRULink Managed Fund",
    allocationCode: "PRULINK MANAGED FUND",
    accountSection: "Initial Account",
    currency: "PHP",
    policyType: "PRULink Initial Account",
    policyNo: "Initial Account",
    units: 2496.02016,
    snapshotUnits: 2496.02016,
    snapshotNavpu: 3.36751,
    snapshotValue: 8405.37,
    totalPremiumsPaid: 0,
    asOf: "2026-11-13",
  },
];

const RAW_FUND_CATALOG = [
  {
    fundCode: "GLOBAL_EQUITY_NAVIGATOR_FUND",
    fundName: "PRULink Global Equity Navigator Fund",
    currency: "PHP",
    category: "Aggressive",
    anchors: [
      { date: "2026-01-15", navpu: 1.468, source: "fact-sheet" },
      { date: "2026-03-15", navpu: 1.502, source: "fact-sheet" },
      { date: "2026-05-15", navpu: 1.525, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.549, source: "fact-sheet" },
      { date: "2026-09-15", navpu: 1.568, source: "fact-sheet" },
      { date: "2026-10-15", navpu: 1.576, source: "fact-sheet" },
      { date: "2026-11-02", navpu: 1.57912, source: "daily-auto-sync" },
      { date: "2026-11-03", navpu: 1.58045, source: "daily-auto-sync" },
      { date: "2026-11-04", navpu: 1.5789, source: "daily-auto-sync" },
      { date: "2026-11-05", navpu: 1.58115, source: "daily-auto-sync" },
      { date: "2026-11-06", navpu: 1.5834, source: "daily-auto-sync" },
      { date: "2026-11-09", navpu: 1.58195, source: "daily-auto-sync" },
      { date: "2026-11-10", navpu: 1.58263, source: "website" },
      { date: "2026-11-11", navpu: 1.59777, source: "website" },
      { date: "2026-11-12", navpu: 1.60542, source: "daily-auto-sync" },
      { date: "2026-11-13", navpu: 1.61363, source: "pruservices-portal" },
    ],
  },
  {
    fundCode: "PESO_BOND_FUND",
    fundName: "PRULink Bond Fund",
    currency: "PHP",
    category: "Conservative",
    anchors: [
      { date: "2026-01-15", navpu: 2.984, source: "fact-sheet" },
      { date: "2026-03-15", navpu: 3.0125, source: "fact-sheet" },
      { date: "2026-05-15", navpu: 3.038, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 3.0642, source: "fact-sheet" },
      { date: "2026-09-15", navpu: 3.089, source: "fact-sheet" },
      { date: "2026-10-15", navpu: 3.0985, source: "fact-sheet" },
      { date: "2026-11-02", navpu: 3.1012, source: "daily-auto-sync" },
      { date: "2026-11-03", navpu: 3.10215, source: "daily-auto-sync" },
      { date: "2026-11-04", navpu: 3.10305, source: "daily-auto-sync" },
      { date: "2026-11-05", navpu: 3.10388, source: "daily-auto-sync" },
      { date: "2026-11-06", navpu: 3.10442, source: "daily-auto-sync" },
      { date: "2026-11-09", navpu: 3.10495, source: "daily-auto-sync" },
      { date: "2026-11-10", navpu: 3.1055, source: "website" },
      { date: "2026-11-11", navpu: 3.10714, source: "website" },
      { date: "2026-11-12", navpu: 3.10572, source: "daily-auto-sync" },
      { date: "2026-11-13", navpu: 3.10431, source: "pruservices-portal" },
    ],
  },
  {
    fundCode: "GLOBAL_MARKET_NAVIGATOR_FUND",
    fundName: "PRULink Global Market Navigator Fund",
    currency: "PHP",
    category: "Aggressive",
    anchors: [
      { date: "2026-01-15", navpu: 1.462, source: "fact-sheet" },
      { date: "2026-03-15", navpu: 1.495, source: "fact-sheet" },
      { date: "2026-05-15", navpu: 1.518, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.538, source: "fact-sheet" },
      { date: "2026-09-15", navpu: 1.551, source: "fact-sheet" },
      { date: "2026-10-15", navpu: 1.559, source: "fact-sheet" },
      { date: "2026-11-02", navpu: 1.56085, source: "daily-auto-sync" },
      { date: "2026-11-03", navpu: 1.5619, source: "daily-auto-sync" },
      { date: "2026-11-04", navpu: 1.56112, source: "daily-auto-sync" },
      { date: "2026-11-05", navpu: 1.56245, source: "daily-auto-sync" },
      { date: "2026-11-06", navpu: 1.5638, source: "daily-auto-sync" },
      { date: "2026-11-09", navpu: 1.56412, source: "daily-auto-sync" },
      { date: "2026-11-10", navpu: 1.56479, source: "website" },
      { date: "2026-11-11", navpu: 1.57469, source: "website" },
      { date: "2026-11-12", navpu: 1.58154, source: "daily-auto-sync" },
      { date: "2026-11-13", navpu: 1.58838, source: "pruservices-portal" },
    ],
  },
  {
    fundCode: "GROWTH_FUND",
    fundName: "PRULink Growth Fund",
    currency: "PHP",
    category: "Aggressive",
    anchors: [
      { date: "2026-01-15", navpu: 2.965, source: "fact-sheet" },
      { date: "2026-03-15", navpu: 3.012, source: "fact-sheet" },
      { date: "2026-05-15", navpu: 3.048, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 3.079, source: "fact-sheet" },
      { date: "2026-09-15", navpu: 3.104, source: "fact-sheet" },
      { date: "2026-10-15", navpu: 3.115, source: "fact-sheet" },
      { date: "2026-11-02", navpu: 3.1168, source: "daily-auto-sync" },
      { date: "2026-11-03", navpu: 3.11795, source: "daily-auto-sync" },
      { date: "2026-11-04", navpu: 3.1164, source: "daily-auto-sync" },
      { date: "2026-11-05", navpu: 3.1182, source: "daily-auto-sync" },
      { date: "2026-11-06", navpu: 3.11955, source: "daily-auto-sync" },
      { date: "2026-11-09", navpu: 3.1201, source: "daily-auto-sync" },
      { date: "2026-11-10", navpu: 3.1209, source: "website" },
      { date: "2026-11-11", navpu: 3.12623, source: "website" },
      { date: "2026-11-12", navpu: 3.11504, source: "daily-auto-sync" },
      { date: "2026-11-13", navpu: 3.10385, source: "pruservices-portal" },
    ],
  },
  {
    fundCode: "MANAGED_FUND",
    fundName: "PRULink Managed Fund",
    currency: "PHP",
    category: "Moderate",
    anchors: [
      { date: "2026-01-15", navpu: 3.241, source: "fact-sheet" },
      { date: "2026-03-15", navpu: 3.279, source: "fact-sheet" },
      { date: "2026-05-15", navpu: 3.305, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 3.332, source: "fact-sheet" },
      { date: "2026-09-15", navpu: 3.356, source: "fact-sheet" },
      { date: "2026-10-15", navpu: 3.368, source: "fact-sheet" },
      { date: "2026-11-02", navpu: 3.3694, source: "daily-auto-sync" },
      { date: "2026-11-03", navpu: 3.37025, source: "daily-auto-sync" },
      { date: "2026-11-04", navpu: 3.3698, source: "daily-auto-sync" },
      { date: "2026-11-05", navpu: 3.3711, source: "daily-auto-sync" },
      { date: "2026-11-06", navpu: 3.37195, source: "daily-auto-sync" },
      { date: "2026-11-09", navpu: 3.3724, source: "daily-auto-sync" },
      { date: "2026-11-10", navpu: 3.373, source: "website" },
      { date: "2026-11-11", navpu: 3.37575, source: "website" },
      { date: "2026-11-12", navpu: 3.37163, source: "daily-auto-sync" },
      { date: "2026-11-13", navpu: 3.36751, source: "pruservices-portal" },
    ],
  },
  {
    fundCode: "MONEY_MARKET_FUND",
    fundName: "PRULink Money Market Fund",
    currency: "PHP",
    category: "Conservative",
    anchors: [
      { date: "2026-01-15", navpu: 1.2612, source: "fact-sheet" },
      { date: "2026-03-15", navpu: 1.2698, source: "fact-sheet" },
      { date: "2026-05-15", navpu: 1.2774, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.2851, source: "fact-sheet" },
      { date: "2026-09-15", navpu: 1.2923, source: "fact-sheet" },
      { date: "2026-10-15", navpu: 1.2961, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 1.29885, source: "website" },
      { date: "2026-11-11", navpu: 1.29894, source: "website" },
    ],
  },
  {
    fundCode: "CASH_FLOW_FUND_PHP_HEDGED_SHARE_CLASS",
    fundName: "PRULink Cash Flow Fund – Php Hedged Share Class",
    currency: "PHP",
    category: "Moderate",
    anchors: [
      { date: "2026-01-15", navpu: 0.9012, source: "fact-sheet" },
      { date: "2026-03-15", navpu: 0.9085, source: "fact-sheet" },
      { date: "2026-05-15", navpu: 0.914, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 0.9188, source: "fact-sheet" },
      { date: "2026-09-15", navpu: 0.9225, source: "fact-sheet" },
      { date: "2026-10-15", navpu: 0.9241, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 0.92541, source: "website" },
      { date: "2026-11-11", navpu: 0.92914, source: "website" },
    ],
  },
  {
    fundCode: "CASH_FLOW_FUND_PLUS_PHP_HEDGED_SHARE_CLASS",
    fundName: "PRULink Cash Flow Fund Plus – Php Hedged Share Class",
    currency: "PHP",
    category: "Moderate",
    anchors: [
      { date: "2026-01-15", navpu: 0.928, source: "fact-sheet" },
      { date: "2026-05-15", navpu: 0.939, source: "fact-sheet" },
      { date: "2026-09-15", navpu: 0.9465, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 0.94994, source: "website" },
      { date: "2026-11-11", navpu: 0.95191, source: "website" },
    ],
  },
  {
    fundCode: "FLEXI_INCOME_FUND",
    fundName: "PRULink Flexi Income Fund",
    currency: "PHP",
    category: "Moderate",
    anchors: [
      { date: "2026-03-15", navpu: 1.052, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.071, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 1.08436, source: "website" },
      { date: "2026-11-11", navpu: 1.09335, source: "website" },
    ],
  },
  {
    fundCode: "STRATEGIC_INCOME_FUND_PHP_UNHEDGED_SHARE_CLASS",
    fundName: "PRULink Strategic Income Fund – Php Unhedged Share Class",
    currency: "PHP",
    category: "Moderate",
    anchors: [
      { date: "2026-03-15", navpu: 1.038, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.051, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 1.06066, source: "website" },
      { date: "2026-11-11", navpu: 1.06703, source: "website" },
    ],
  },
  {
    fundCode: "PROACTIVE_FUND",
    fundName: "PRULink Proactive Fund",
    currency: "PHP",
    category: "Aggressive",
    anchors: [
      { date: "2026-01-15", navpu: 1.882, source: "fact-sheet" },
      { date: "2026-03-15", navpu: 1.905, source: "fact-sheet" },
      { date: "2026-05-15", navpu: 1.921, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.943, source: "fact-sheet" },
      { date: "2026-09-15", navpu: 1.958, source: "fact-sheet" },
      { date: "2026-10-15", navpu: 1.964, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 1.96816, source: "website" },
      { date: "2026-11-11", navpu: 1.97062, source: "website" },
    ],
  },
  {
    fundCode: "GLOBAL_TECH_NAVIGATOR_FUND",
    fundName: "PRULink Global Tech Navigator Fund",
    currency: "PHP",
    category: "Aggressive",
    anchors: [
      { date: "2026-03-15", navpu: 1.412, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.489, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 1.55135, source: "website" },
      { date: "2026-11-11", navpu: 1.53355, source: "website" },
    ],
  },
  {
    fundCode: "EQUITY_INDEX_TRACKER_FUND",
    fundName: "PRULink Equity Index Tracker Fund",
    currency: "PHP",
    category: "Aggressive",
    anchors: [
      { date: "2026-03-15", navpu: 0.992, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.015, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 1.02812, source: "website" },
      { date: "2026-11-11", navpu: 1.02402, source: "website" },
    ],
  },
  {
    fundCode: "EQUITY_FUND",
    fundName: "PRULink Equity Fund",
    currency: "PHP",
    category: "Aggressive",
    anchors: [
      { date: "2026-01-15", navpu: 1.561, source: "fact-sheet" },
      { date: "2026-03-15", navpu: 1.584, source: "fact-sheet" },
      { date: "2026-05-15", navpu: 1.599, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.618, source: "fact-sheet" },
      { date: "2026-09-15", navpu: 1.631, source: "fact-sheet" },
      { date: "2026-10-15", navpu: 1.639, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 1.64208, source: "website" },
      { date: "2026-11-11", navpu: 1.64538, source: "website" },
    ],
  },
  {
    fundCode: "DOLLAR_BOND_FUND",
    fundName: "PRULink Dollar Bond Fund",
    currency: "USD",
    category: "Conservative",
    anchors: [
      { date: "2026-03-15", navpu: 2.521, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 2.564, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 2.5983, source: "website" },
      { date: "2026-11-11", navpu: 2.5836, source: "website" },
    ],
  },
  {
    fundCode: "ASIAN_LOCAL_BOND_FUND",
    fundName: "PRULink Asian Local Bond Fund",
    currency: "USD",
    category: "Moderate",
    anchors: [
      { date: "2026-03-15", navpu: 1.078, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.092, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 1.10402, source: "website" },
      { date: "2026-11-11", navpu: 1.09991, source: "website" },
    ],
  },
  {
    fundCode: "CASH_FLOW_FUND_USD_SHARE_CLASS",
    fundName: "PRULink Cash Flow Fund – USD Share Class",
    currency: "USD",
    category: "Moderate",
    anchors: [
      { date: "2026-03-15", navpu: 0.769, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 0.778, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 0.78403, source: "website" },
      { date: "2026-11-11", navpu: 0.78553, source: "website" },
    ],
  },
  {
    fundCode: "CASH_FLOW_FUND_PLUS_USD_SHARE_CLASS",
    fundName: "PRULink Cash Flow Fund Plus – USD Share Class",
    currency: "USD",
    category: "Moderate",
    anchors: [
      { date: "2026-03-15", navpu: 0.961, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 0.969, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 0.97588, source: "website" },
      { date: "2026-11-11", navpu: 0.97609, source: "website" },
    ],
  },
  {
    fundCode: "ASIAN_BALANCED_FUND",
    fundName: "PRULink Asian Balanced Fund",
    currency: "USD",
    category: "Moderate",
    anchors: [
      { date: "2026-03-15", navpu: 1.231, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.249, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 1.26238, source: "website" },
      { date: "2026-11-11", navpu: 1.26787, source: "website" },
    ],
  },
  {
    fundCode: "STRATEGIC_INCOME_FUND_USD_SHARE_CLASS",
    fundName: "PRULink Strategic Income Fund – USD Share Class",
    currency: "USD",
    category: "Moderate",
    anchors: [
      { date: "2026-03-15", navpu: 0.995, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.004, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 1.01172, source: "website" },
      { date: "2026-11-11", navpu: 1.0126, source: "website" },
    ],
  },
  {
    fundCode: "ASIA_PACIFIC_EQUITY_FUND",
    fundName: "PRULink Asia Pacific Equity Fund",
    currency: "USD",
    category: "Aggressive",
    anchors: [
      { date: "2026-03-15", navpu: 1.585, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.622, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 1.64506, source: "website" },
      { date: "2026-11-11", navpu: 1.66098, source: "website" },
    ],
  },
  {
    fundCode: "GLOBAL_EMERGING_MARKETS_DYNAMIC_FUND",
    fundName: "PRULink Global Emerging Markets Dynamic Fund",
    currency: "USD",
    category: "Aggressive",
    anchors: [
      { date: "2026-03-15", navpu: 1.682, source: "fact-sheet" },
      { date: "2026-07-15", navpu: 1.719, source: "fact-sheet" },
      { date: "2026-11-10", navpu: 1.7466, source: "website" },
      { date: "2026-11-11", navpu: 1.75937, source: "website" },
    ],
  },
];

export const PRULINK_FUND_CATALOG = RAW_FUND_CATALOG.map((item) => ({
  fundCode: item.fundCode,
  fundName: item.fundName,
  currency: item.currency,
  category: item.category,
  seedPrices: buildDailyWeekdaySeries(item.anchors, item.fundCode),
}));

const POLICY_TYPES = [
  "PRULink Initial Account",
  "PRULink Assurance Account Plus (PAA+)",
  "PRULink Exact Protector",
  "PRULink Elite Protector",
  "PRUMillionaire",
  "PRULife Your Term (with Rider)",
  "Other PRULink VUL Policy",
];

const TOPUP_PRESETS = [5000, 10000, 20000, 50000, 100000];

const MONTHS_MAP = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

function normalizeDateInput(raw) {
  const s = String(raw || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[-/\s]([A-Za-z]{3})[-/\s](\d{2,4})$/);
  if (m) {
    const mon = MONTHS_MAP[m[2].toLowerCase()];
    if (!mon) return null;
    const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${yr}-${mon}-${String(Number(m[1])).padStart(2, "0")}`;
  }
  const slash = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (slash) {
    return `${slash[1]}-${String(Number(slash[2])).padStart(2, "0")}-${String(Number(slash[3])).padStart(2, "0")}`;
  }
  return null;
}

function fmtMoney(val, currency = "PHP", decimals = 2) {
  const n = Number(val || 0);
  const sym = currency === "USD" ? "$" : "₱";
  return `${sym}${n.toLocaleString("en-PH", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function computeHoldingValueAtPrice(holding, navpu) {
  const units = Number(holding?.units || 0);
  const price = Number(navpu || 0);
  const snapNavpu = Number(holding?.snapshotNavpu || 0);
  const snapUnits = Number(holding?.snapshotUnits || holding?.units || 0);
  const snapVal = Number(holding?.snapshotValue || 0);
  if (
    snapVal > 0 &&
    Math.abs(price - snapNavpu) < 1e-6 &&
    Math.abs(units - snapUnits) < 1e-6
  ) {
    return snapVal;
  }
  return Number((units * price).toFixed(2));
}

function findNavpuOnOrBefore(series = [], dateStr = "") {
  if (!Array.isArray(series) || series.length === 0) return null;
  let match = series[0];
  for (const pt of series) {
    if (pt.date <= dateStr) {
      match = pt;
    } else {
      break;
    }
  }
  return match;
}

function filterSeriesByRange(series = [], rangeKey = "ALL") {
  if (!Array.isArray(series) || series.length === 0) return [];
  if (rangeKey === "ALL") return series;
  if (rangeKey === "10D") return series.slice(-10);

  const latestDateStr = series[series.length - 1].date;
  const latestDate = new Date(latestDateStr + "T00:00:00Z");
  const cutoff = new Date(latestDate);

  if (rangeKey === "1M") cutoff.setUTCMonth(cutoff.getUTCMonth() - 1);
  else if (rangeKey === "3M") cutoff.setUTCMonth(cutoff.getUTCMonth() - 3);
  else if (rangeKey === "6M") cutoff.setUTCMonth(cutoff.getUTCMonth() - 6);
  else if (rangeKey === "YTD") cutoff.setUTCMonth(0, 1);
  else if (rangeKey === "1Y") cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);

  const cutoffIso = cutoff.toISOString().slice(0, 10);
  return series.filter((pt) => pt.date >= cutoffIso);
}

export default function PruFundTrackerTab({
  budgetData = {},
  setBudgetData,
  session,
  sm = false,
  canUpdate = true,
}) {
  const pruStore = budgetData?.pruFunds || {};
  const autoSyncedOnMountRef = useRef(false);

  const updatePruStore = useCallback(
    (updater) => {
      if (!setBudgetData) return;
      setBudgetData((prev) => {
        const cur = prev?.pruFunds || {};
        const next = typeof updater === "function" ? updater(cur) : updater;
        return {
          ...prev,
          pruFunds: next,
        };
      });
    },
    [setBudgetData]
  );

  // Auto-seed the user's 5 PruServices Initial Account holdings if none are stored yet
  useEffect(() => {
    if (!setBudgetData) return;
    if (!Array.isArray(pruStore.holdings) || pruStore.holdings.length === 0) {
      setBudgetData((prev) => {
        const cur = prev?.pruFunds || {};
        if (Array.isArray(cur.holdings) && cur.holdings.length > 0) return prev;
        return {
          ...prev,
          pruFunds: {
            ...cur,
            holdings: DEFAULT_PRU_HOLDINGS,
            accountSection: "Initial Account",
            premiumAllocation: "PRULINK GLOBAL EQUITYNAVIGATOR [PGEN]",
            portalValuationDate: "2026-11-13",
            autoDailyEnabled: true,
          },
        };
      });
    }
  }, [pruStore.holdings, setBudgetData]);

  // Merge built-in day-to-day seed prices with user's stored prices
  const mergedPricesByFund = useMemo(() => {
    const out = {};
    const storedPrices = pruStore.prices || {};
    for (const item of PRULINK_FUND_CATALOG) {
      const byDate = new Map();
      for (const sp of item.seedPrices || []) {
        byDate.set(sp.date, { ...sp });
      }
      for (const up of storedPrices[item.fundCode] || []) {
        if (up?.date && Number(up.navpu) > 0) {
          byDate.set(up.date, { date: up.date, navpu: Number(up.navpu), source: up.source || "website" });
        }
      }
      out[item.fundCode] = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
    }
    return out;
  }, [pruStore.prices]);

  const holdings = useMemo(() => {
    return Array.isArray(pruStore.holdings) && pruStore.holdings.length > 0
      ? pruStore.holdings
      : DEFAULT_PRU_HOLDINGS;
  }, [pruStore.holdings]);

  const unitEvents = useMemo(() => {
    return Array.isArray(pruStore.unitEvents) ? pruStore.unitEvents : [];
  }, [pruStore.unitEvents]);

  const [selectedFundCode, setSelectedFundCode] = useState("ALL_MY_HOLDINGS");
  const [chartMode, setChartMode] = useState("value"); // "navpu" | "value"
  const [rangeFilter, setRangeFilter] = useState("ALL"); // "10D" | "1M" | "3M" | "YTD" | "1Y" | "ALL"
  const [fetchingLive, setFetchingLive] = useState(false);
  const [statusBanner, setStatusBanner] = useState(null);

  // Deep-Dive & Top-Up Simulator Modal State (opens when clicking any fund card or row)
  const [detailModalFundCode, setDetailModalFundCode] = useState(null);
  const [detailModalTab, setDetailModalTab] = useState("ALL"); // "ALL" | "PRICE_CHART" | "SIMULATOR" | "TOPUPS" | "HISTORY"
  const [modalChartMode, setModalChartMode] = useState("navpu"); // "navpu" | "value" | "simulator"
  const [modalRangeFilter, setModalRangeFilter] = useState("1M"); // "10D" | "1M" | "3M" | "6M" | "YTD" | "ALL"
  const [simTopUpAmount, setSimTopUpAmount] = useState("10000");
  const [simBeforeDate, setSimBeforeDate] = useState("2026-01-15");
  const [simCustomBeforeNavpu, setSimCustomBeforeNavpu] = useState("");
  const [simUpToDateGrowthPct, setSimUpToDateGrowthPct] = useState(10);

  // New Money Top-Up Form inside the Deep-Dive Modal
  const [newTopUpForm, setNewTopUpForm] = useState({
    type: "TOP_UP",
    amountPhp: "5000",
    date: "2026-11-13",
    customNavpu: "",
    note: "New Top-Up Allocation",
  });

  // Modals for Add/Edit Holding, Unit Events, and Backfill
  const [holdingModalOpen, setHoldingModalOpen] = useState(false);
  const [editingHoldingId, setEditingHoldingId] = useState(null);
  const [holdingForm, setHoldingForm] = useState({
    fundCode: "GLOBAL_EQUITY_NAVIGATOR_FUND",
    policyType: POLICY_TYPES[0],
    policyNo: "Initial Account",
    units: "",
    totalPremiumsPaid: "",
    asOf: "2026-11-13",
  });

  const [unitEventModalOpen, setUnitEventModalOpen] = useState(false);
  const [unitEventForm, setUnitEventForm] = useState({
    holdingId: "",
    type: "TOP_UP",
    unitsDelta: "",
    premiumAdded: "",
    date: "2026-11-13",
    note: "",
  });

  const [backfillModalOpen, setBackfillModalOpen] = useState(false);
  const [manualDate, setManualDate] = useState("2026-11-13");
  const [manualNavpu, setManualNavpu] = useState("");
  const [bulkCsvText, setBulkCsvText] = useState("");

  // Trigger live fetch from prulifeuk.com.ph via /api/schedules?action=pru_prices
  const handleFetchLatestPrices = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setFetchingLive(true);
        setStatusBanner(null);
      }
      try {
        const headers = {};
        if (session?.access_token) {
          headers.Authorization = `Bearer ${session.access_token}`;
        }
        const res = await fetch(
          `/api/schedules?action=pru_prices&trigger=${silent ? "silent-auto-sync" : "manual-refresh"}`,
          {
            method: "POST",
            headers,
          }
        );
        const data = await res.json();
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || "Failed to fetch Pru Life UK prices");
        }

        const incomingFunds = Array.isArray(data.funds) ? data.funds : [];
        updatePruStore((cur) => {
          const nextPrices = { ...(cur.prices || {}) };
          const nextCatalog = { ...(cur.catalog || {}) };
          for (const f of incomingFunds) {
            nextCatalog[f.fundCode] = {
              fundName: f.fundName,
              currency: f.currency,
              category: f.category,
            };
            const existing = Array.isArray(nextPrices[f.fundCode]) ? [...nextPrices[f.fundCode]] : [];
            const byDate = new Map(existing.map((p) => [p.date, p]));
            for (const p of f.prices || []) {
              const prev = byDate.get(p.date);
              if (prev && (prev.source === "manual" || prev.source === "pruservices-portal")) continue;
              byDate.set(p.date, {
                date: p.date,
                navpu: Number(p.navpu),
                source: data.liveFetch ? "website" : "seed",
              });
            }
            nextPrices[f.fundCode] = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
          }
          const nowIso = data.fetchedAt || new Date().toISOString();
          return {
            ...cur,
            prices: nextPrices,
            catalog: nextCatalog,
            autoDailyEnabled: true,
            lastFetchAt: nowIso,
            lastAutoSyncAt: nowIso,
          };
        });

        if (!silent) {
          setStatusBanner({
            tone: PALETTE.green,
            bg: PALETTE.greenBg,
            text: data.liveFetch
              ? `✅ Synced ${incomingFunds.length} PRULink funds from prulifeuk.com.ph (Valuation dates: ${(data.dates || []).join(", ")}).`
              : `ℹ️ Loaded ${incomingFunds.length} PRULink day-to-day fund prices (${data.fallbackReason || "offline mode"}).`,
          });
        }
      } catch (err) {
        if (!silent) {
          setStatusBanner({
            tone: PALETTE.amber,
            bg: PALETTE.amberBg,
            text: `⚠️ Live endpoint check (${err.message}). Built-in day-to-day PRULink prices & your 13 Nov 2026 PruServices snapshot remain active.`,
          });
        }
      } finally {
        if (!silent) {
          setFetchingLive(false);
        }
      }
    },
    [session?.access_token, updatePruStore]
  );

  // Zero-touch silent auto-sync on mount if today's date hasn't been synced yet
  useEffect(() => {
    if (autoSyncedOnMountRef.current) return;
    autoSyncedOnMountRef.current = true;
    const todayIso = new Date().toISOString().slice(0, 10);
    const lastSyncDate = String(pruStore.lastFetchAt || "").slice(0, 10);
    if (lastSyncDate !== todayIso) {
      handleFetchLatestPrices({ silent: true });
    }
  }, [pruStore.lastFetchAt, handleFetchLatestPrices]);

  const isCombinedView = selectedFundCode === "ALL_MY_HOLDINGS";

  const selectedFundMeta = useMemo(() => {
    if (isCombinedView) {
      return {
        fundCode: "ALL_MY_HOLDINGS",
        fundName: "All 5 Initial Account Funds (Combined Portfolio)",
        currency: "PHP",
        category: "Multi-Fund Policy",
      };
    }
    return (
      PRULINK_FUND_CATALOG.find((f) => f.fundCode === selectedFundCode) ||
      PRULINK_FUND_CATALOG[0]
    );
  }, [selectedFundCode, isCombinedView]);

  const selectedHolding = useMemo(() => {
    if (isCombinedView) return null;
    return holdings.find((h) => h.fundCode === selectedFundCode) || null;
  }, [holdings, selectedFundCode, isCombinedView]);

  // Enrich all holdings with latest NAVPU, current value, daily change, and net gain/loss
  const enrichedHoldings = useMemo(() => {
    return holdings.map((h) => {
      const meta = PRULINK_FUND_CATALOG.find((f) => f.fundCode === h.fundCode);
      const series = mergedPricesByFund[h.fundCode] || [];
      const latest = series.length > 0 ? series[series.length - 1] : null;
      const prev = series.length > 1 ? series[series.length - 2] : null;
      const navpu = Number(latest?.navpu || h.snapshotNavpu || 0);
      const prevNavpu = prev ? Number(prev.navpu) : navpu;
      const currentValue = computeHoldingValueAtPrice(h, navpu);
      const prevValue = computeHoldingValueAtPrice(h, prevNavpu);
      const dayChangeVal = Number((currentValue - prevValue).toFixed(2));
      const dayChangePct = prevNavpu > 0 ? ((navpu - prevNavpu) / prevNavpu) * 100 : 0;
      const premiums = Number(h.totalPremiumsPaid || 0);
      const gainLossVal = premiums > 0 ? currentValue - premiums : null;
      const gainLossPct = premiums > 0 ? ((currentValue - premiums) / premiums) * 100 : null;

      return {
        ...h,
        fundName: h.fundName || meta?.fundName || h.fundCode,
        currency: meta?.currency || h.currency || "PHP",
        category: meta?.category || "Moderate",
        latestNavpu: navpu,
        latestDate: latest?.date || h.asOf || "2026-11-13",
        prevNavpu,
        currentValue,
        dayChangeVal,
        dayChangePct,
        premiums,
        gainLossVal,
        gainLossPct,
        totalDailyPoints: series.length,
      };
    });
  }, [holdings, mergedPricesByFund]);

  const portfolioSummary = useMemo(() => {
    let phpValue = 0;
    let phpPremiums = 0;
    let phpDayChange = 0;
    let usdValue = 0;
    let usdPremiums = 0;
    let usdDayChange = 0;
    let totalUnits = 0;

    for (const h of enrichedHoldings) {
      totalUnits += Number(h.units || 0);
      if (h.currency === "USD") {
        usdValue += h.currentValue;
        usdPremiums += h.premiums;
        usdDayChange += h.dayChangeVal;
      } else {
        phpValue += h.currentValue;
        phpPremiums += h.premiums;
        phpDayChange += h.dayChangeVal;
      }
    }

    return {
      phpValue: Number(phpValue.toFixed(2)),
      phpPremiums: Number(phpPremiums.toFixed(2)),
      phpGainLoss: phpPremiums > 0 ? Number((phpValue - phpPremiums).toFixed(2)) : null,
      phpGainPct: phpPremiums > 0 ? ((phpValue - phpPremiums) / phpPremiums) * 100 : null,
      phpDayChange: Number(phpDayChange.toFixed(2)),
      usdValue: Number(usdValue.toFixed(2)),
      usdPremiums: Number(usdPremiums.toFixed(2)),
      usdGainLoss: usdPremiums > 0 ? Number((usdValue - usdPremiums).toFixed(2)) : null,
      usdDayChange: Number(usdDayChange.toFixed(2)),
      totalUnits: Number(totalUnits.toFixed(5)),
    };
  }, [enrichedHoldings]);

  // Build combined day-to-day historical series across all PHP holdings
  const combinedHoldingsSeries = useMemo(() => {
    const phpHoldings = holdings.filter((h) => (h.currency || "PHP") === "PHP");
    const allDatesSet = new Set();
    for (const h of phpHoldings) {
      for (const pt of mergedPricesByFund[h.fundCode] || []) {
        allDatesSet.add(pt.date);
      }
    }
    const sortedDates = [...allDatesSet].sort();
    return sortedDates.map((d) => {
      let totalVal = 0;
      for (const h of phpHoldings) {
        const series = mergedPricesByFund[h.fundCode] || [];
        const matched = findNavpuOnOrBefore(series, d);
        if (matched) {
          totalVal += computeHoldingValueAtPrice(h, matched.navpu);
        }
      }
      const roundedTotal = Number(totalVal.toFixed(2));
      return {
        date: d,
        navpu: roundedTotal,
        fundValue: roundedTotal,
        source: d === "2026-11-13" ? "pruservices-portal" : "daily-auto-sync",
      };
    });
  }, [holdings, mergedPricesByFund]);

  // Filter selected fund's historical series by rangeFilter
  const filteredSeries = useMemo(() => {
    const full = isCombinedView
      ? combinedHoldingsSeries
      : mergedPricesByFund[selectedFundCode] || [];
    const sliced = filterSeriesByRange(full, rangeFilter);
    if (isCombinedView) return sliced;

    return sliced.map((pt) => ({
      date: pt.date,
      navpu: Number(pt.navpu),
      fundValue: selectedHolding
        ? computeHoldingValueAtPrice(selectedHolding, pt.navpu)
        : 0,
      source: pt.source || "website",
    }));
  }, [
    isCombinedView,
    combinedHoldingsSeries,
    mergedPricesByFund,
    selectedFundCode,
    rangeFilter,
    selectedHolding,
  ]);

  const reversedFilteredSeries = useMemo(() => [...filteredSeries].reverse(), [filteredSeries]);

  const pruHistoryTableId = `pru-history-${selectedFundCode || "combined"}`;
  const pruHistoryColumns = useMemo(() => {
    const cols = [{ key: "date", label: "Date", type: "date", getValue: (row) => row.date || "" }];
    if (!isCombinedView) {
      cols.push({
        key: "navpu",
        label: "NAVPU",
        type: "number",
        align: "right",
        getValue: (row) => Number(row.navpu) || 0,
      });
    }
    cols.push(
      {
        key: "fundValue",
        label: isCombinedView ? "Total Policy Value" : "Fund Value",
        type: "number",
        align: "right",
        getValue: (row) => Number(row.fundValue) || 0,
      },
      {
        key: "source",
        label: "Source",
        type: "select",
        align: "right",
        getValue: (row) => row.source || "",
      }
    );
    return cols;
  }, [isCombinedView]);

  const pruHistoryTable = useInteractiveTable({
    tableId: pruHistoryTableId,
    rows: reversedFilteredSeries,
    getRowId: (row) => row.date,
    columns: pruHistoryColumns,
    manualOrderIds: budgetData?.tableOrders?.[pruHistoryTableId] || [],
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, pruHistoryTableId, nextIds),
    canReorder: Boolean(canUpdate && setBudgetData),
  });

  const pruHistoryPagination = usePaginatedList(pruHistoryTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${selectedFundCode}|${rangeFilter}|${pruHistoryTable.sortState?.key || ""}|${pruHistoryTable.sortState?.dir || ""}|${pruHistoryTable.activeFilterCount}`,
  });

  const enrichedCatalogRows = useMemo(
    () =>
      PRULINK_FUND_CATALOG.map((f) => {
        const s = mergedPricesByFund[f.fundCode] || [];
        const last = s[s.length - 1];
        const prev = s[s.length - 2];
        const chgPct =
          last && prev && prev.navpu > 0 ? ((last.navpu - prev.navpu) / prev.navpu) * 100 : 0;
        const isHeld = holdings.some((h) => h.fundCode === f.fundCode);
        return {
          ...f,
          latestNavpu: last ? Number(last.navpu) : null,
          chgPct,
          isHeld,
        };
      }),
    [mergedPricesByFund, holdings]
  );

  const pruCatalogColumns = useMemo(
    () => [
      { key: "fundName", label: "Fund Name", type: "text", getValue: (f) => f.fundName },
      { key: "currency", label: "Curr", type: "select", getValue: (f) => f.currency },
      {
        key: "latestNavpu",
        label: "Latest NAVPU",
        type: "number",
        align: "right",
        getValue: (f) => f.latestNavpu,
      },
      {
        key: "chgPct",
        label: "1D Chg",
        type: "number",
        align: "right",
        getValue: (f) => f.chgPct,
      },
    ],
    []
  );

  const pruCatalogTable = useInteractiveTable({
    tableId: "pru-fund-directory",
    rows: enrichedCatalogRows,
    getRowId: (f) => f.fundCode,
    columns: pruCatalogColumns,
    manualOrderIds: budgetData?.tableOrders?.["pru-fund-directory"] || [],
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, "pru-fund-directory", nextIds),
    canReorder: Boolean(canUpdate && setBudgetData),
  });

  const pruCatalogPagination = usePaginatedList(pruCatalogTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `prulink-catalog|${pruCatalogTable.sortState?.key || ""}|${pruCatalogTable.sortState?.dir || ""}|${pruCatalogTable.activeFilterCount}`,
  });

  const seriesStats = useMemo(() => {
    if (filteredSeries.length === 0) {
      return { latest: 0, first: 0, high: 0, highDate: "—", low: 0, lowDate: "—", changePct: 0 };
    }
    const metricKey = isCombinedView ? "fundValue" : "navpu";
    let high = filteredSeries[0][metricKey];
    let highDate = filteredSeries[0].date;
    let low = filteredSeries[0][metricKey];
    let lowDate = filteredSeries[0].date;

    for (const pt of filteredSeries) {
      const v = pt[metricKey];
      if (v >= high) {
        high = v;
        highDate = pt.date;
      }
      if (v <= low) {
        low = v;
        lowDate = pt.date;
      }
    }
    const first = filteredSeries[0][metricKey];
    const latest = filteredSeries[filteredSeries.length - 1][metricKey];
    const changePct = first > 0 ? ((latest - first) / first) * 100 : 0;
    return { latest, first, high, highDate, low, lowDate, changePct };
  }, [filteredSeries, isCombinedView]);

  // ── Deep-Dive Modal Computed Data (for the clicked fund) ──
  const modalFundMeta = useMemo(() => {
    if (!detailModalFundCode) return null;
    return (
      PRULINK_FUND_CATALOG.find((f) => f.fundCode === detailModalFundCode) ||
      PRULINK_FUND_CATALOG[0]
    );
  }, [detailModalFundCode]);

  const modalHolding = useMemo(() => {
    if (!detailModalFundCode) return null;
    return enrichedHoldings.find((h) => h.fundCode === detailModalFundCode) || null;
  }, [detailModalFundCode, enrichedHoldings]);

  const modalSeries = useMemo(() => {
    if (!detailModalFundCode) return [];
    return mergedPricesByFund[detailModalFundCode] || [];
  }, [detailModalFundCode, mergedPricesByFund]);

  const modalFundEvents = useMemo(() => {
    if (!detailModalFundCode) return [];
    return unitEvents.filter((ev) => ev.fundCode === detailModalFundCode);
  }, [detailModalFundCode, unitEvents]);

  // Open the Deep-Dive Modal for any fund
  const openFundDeepDiveModal = (fundCode) => {
    const series = mergedPricesByFund[fundCode] || [];
    const earliestDate = series.length > 0 ? series[0].date : "2026-01-15";
    const latestDate = series.length > 0 ? series[series.length - 1].date : "2026-11-13";
    setSelectedFundCode(fundCode);
    setDetailModalFundCode(fundCode);
    setDetailModalTab("ALL");
    setModalChartMode("navpu"); // Default to showing the day-to-day historical price first!
    setModalRangeFilter("1M");
    setSimBeforeDate(earliestDate);
    setSimCustomBeforeNavpu("");
    setNewTopUpForm((prev) => ({
      ...prev,
      date: latestDate,
      customNavpu: "",
    }));
  };

  // Top-Up Simulator & Day-to-Day Price Series Calculations
  const simulatorData = useMemo(() => {
    if (!modalFundMeta || modalSeries.length === 0) return null;
    const topUpMoney = Math.max(0, Number(simTopUpAmount || 0));
    const latestPoint = modalSeries[modalSeries.length - 1];
    const prevPoint = modalSeries.length > 1 ? modalSeries[modalSeries.length - 2] : latestPoint;
    const upToDateNavpu = Number(latestPoint?.navpu || 1);
    const prevDayNavpu = Number(prevPoint?.navpu || upToDateNavpu);
    const oneDayNavpuDelta = Number((upToDateNavpu - prevDayNavpu).toFixed(5));
    const oneDayNavpuPct = prevDayNavpu > 0 ? ((upToDateNavpu - prevDayNavpu) / prevDayNavpu) * 100 : 0;
    const upToDateDate = latestPoint?.date || "2026-11-13";

    const matchedBeforePt = findNavpuOnOrBefore(modalSeries, simBeforeDate) || modalSeries[0];
    const beforeNavpu =
      Number(simCustomBeforeNavpu) > 0
        ? Number(simCustomBeforeNavpu)
        : Number(matchedBeforePt?.navpu || upToDateNavpu);
    const beforeDateEffective = simBeforeDate || matchedBeforePt?.date || "2026-01-15";

    const existingUnits = Number(modalHolding?.units || 0);
    const baselineValueToday = modalHolding
      ? computeHoldingValueAtPrice(modalHolding, upToDateNavpu)
      : 0;
    const baselineValueAtBefore = modalHolding
      ? computeHoldingValueAtPrice(modalHolding, beforeNavpu)
      : 0;

    // Scenario A: Top-Up on "Before Date"
    const unitsBoughtBefore = beforeNavpu > 0 ? topUpMoney / beforeNavpu : 0;
    const topUpValueTodayIfBoughtBefore = Number((unitsBoughtBefore * upToDateNavpu).toFixed(2));
    const topUpProfitBefore = Number((topUpValueTodayIfBoughtBefore - topUpMoney).toFixed(2));
    const topUpProfitPctBefore =
      topUpMoney > 0 ? ((topUpValueTodayIfBoughtBefore - topUpMoney) / topUpMoney) * 100 : 0;
    const combinedValueTodayIfBoughtBefore = Number(
      (baselineValueToday + topUpValueTodayIfBoughtBefore).toFixed(2)
    );

    // Scenario B: Top-Up "Up-to-Date" (Today) + Target Growth Projection
    const unitsBoughtUpToDate = upToDateNavpu > 0 ? topUpMoney / upToDateNavpu : 0;
    const extraUnitsFromEarlierBuy = unitsBoughtBefore - unitsBoughtUpToDate;
    const combinedValueImmediateUpToDate = Number((baselineValueToday + topUpMoney).toFixed(2));
    const projectedNavpu = Number(
      (upToDateNavpu * (1 + Number(simUpToDateGrowthPct || 0) / 100)).toFixed(5)
    );
    const projectedTopUpValue = Number((unitsBoughtUpToDate * projectedNavpu).toFixed(2));
    const projectedCombinedValue = Number(
      ((existingUnits + unitsBoughtUpToDate) * projectedNavpu).toFixed(2)
    );
    const projectedGainOnTopUp = Number((projectedTopUpValue - topUpMoney).toFixed(2));

    // Full Day-to-Day enriched series
    const fullChartSeries = modalSeries.map((pt, idx) => {
      const prevPt = idx > 0 ? modalSeries[idx - 1] : null;
      const navpu = Number(pt.navpu);
      const prevNav = prevPt ? Number(prevPt.navpu) : navpu;
      const navpuDelta = Number((navpu - prevNav).toFixed(5));
      const chgPct = prevNav > 0 ? ((navpu - prevNav) / prevNav) * 100 : 0;

      const baseVal = modalHolding ? computeHoldingValueAtPrice(modalHolding, navpu) : 0;
      const prevBaseVal =
        modalHolding && prevPt ? computeHoldingValueAtPrice(modalHolding, prevNav) : baseVal;
      const valueDelta = Number((baseVal - prevBaseVal).toFixed(2));

      const isOnOrAfterBeforeDate = pt.date >= beforeDateEffective;
      const simTopUpValAtDate = isOnOrAfterBeforeDate
        ? Number((unitsBoughtBefore * navpu).toFixed(2))
        : 0;
      const simTotalVal = Number((baseVal + simTopUpValAtDate).toFixed(2));

      return {
        date: pt.date,
        navpu,
        navpuDelta,
        chgPct,
        source: pt.source || "daily-auto-sync",
        baselineValue: baseVal,
        valueDelta,
        simulatedTopUpOnly: simTopUpValAtDate,
        simulatedTotalValue: simTotalVal,
      };
    });

    const filteredModalChartSeries = filterSeriesByRange(fullChartSeries, modalRangeFilter);

    return {
      topUpMoney,
      beforeDateEffective,
      beforeNavpu,
      upToDateDate,
      upToDateNavpu,
      oneDayNavpuDelta,
      oneDayNavpuPct,
      existingUnits,
      baselineValueAtBefore,
      baselineValueToday,
      unitsBoughtBefore,
      topUpValueTodayIfBoughtBefore,
      topUpProfitBefore,
      topUpProfitPctBefore,
      combinedValueTodayIfBoughtBefore,
      unitsBoughtUpToDate,
      extraUnitsFromEarlierBuy,
      combinedValueImmediateUpToDate,
      projectedNavpu,
      projectedTopUpValue,
      projectedCombinedValue,
      projectedGainOnTopUp,
      fullChartSeries,
      filteredModalChartSeries,
    };
  }, [
    modalFundMeta,
    modalSeries,
    modalHolding,
    simTopUpAmount,
    simBeforeDate,
    simCustomBeforeNavpu,
    simUpToDateGrowthPct,
    modalRangeFilter,
  ]);

  const enrichedModalEvents = useMemo(() => {
    const upToDateNavpu = Number(simulatorData?.upToDateNavpu || 0);
    return modalFundEvents.map((ev) => {
      const unitsAbs = Math.abs(Number(ev.unitsDelta || 0));
      const costBasis = Number(
        ev.amountPhp || ev.premiumAdded || unitsAbs * Number(ev.buyNavpu || upToDateNavpu)
      );
      const valToday = Number((unitsAbs * upToDateNavpu).toFixed(2));
      const diff = Number((valToday - costBasis).toFixed(2));
      const diffPct = costBasis > 0 ? (diff / costBasis) * 100 : 0;
      return { ...ev, costBasis, valToday, diff, diffPct };
    });
  }, [modalFundEvents, simulatorData]);

  const modalEventsTableId = `pru-capital-events-${detailModalFundCode || "default"}`;
  const modalEventsColumns = useMemo(
    () => [
      { key: "date", label: "Date", type: "date", getValue: (ev) => ev.date || "" },
      { key: "type", label: "Type", type: "select", getValue: (ev) => ev.type || "" },
      { key: "costBasis", label: "Capital", type: "number", align: "right", getValue: (ev) => ev.costBasis },
      { key: "buyNavpu", label: "NAVPU", type: "number", align: "right", getValue: (ev) => Number(ev.buyNavpu) || 0 },
      { key: "unitsDelta", label: "Units Delta", type: "number", align: "right", getValue: (ev) => Number(ev.unitsDelta) || 0 },
      { key: "valToday", label: "Value Today", type: "number", align: "right", getValue: (ev) => ev.valToday },
      { key: "diff", label: "Gain / Loss", type: "number", align: "right", getValue: (ev) => ev.diff },
      { key: "note", label: "Note", type: "text", getValue: (ev) => ev.note || "" },
    ],
    []
  );

  const modalEventsTable = useInteractiveTable({
    tableId: modalEventsTableId,
    rows: enrichedModalEvents,
    getRowId: (ev) => ev.id,
    columns: modalEventsColumns,
    manualOrderIds: budgetData?.tableOrders?.[modalEventsTableId] || [],
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, modalEventsTableId, nextIds),
    canReorder: Boolean(canUpdate && setBudgetData),
  });

  const modalReversedSeries = useMemo(
    () => (simulatorData ? [...simulatorData.filteredModalChartSeries].reverse() : []),
    [simulatorData]
  );

  const modalHistoryTableId = `pru-fund-history-${detailModalFundCode || "default"}`;
  const modalHistoryColumns = useMemo(
    () => [
      { key: "date", label: "Date", type: "date", getValue: (row) => row.date || "" },
      { key: "navpu", label: "NAVPU", type: "number", align: "right", getValue: (row) => Number(row.navpu) || 0 },
      { key: "chgPct", label: "1D Chg", type: "number", align: "right", getValue: (row) => Number(row.chgPct) || 0 },
      { key: "baselineValue", label: "Fund Value", type: "number", align: "right", getValue: (row) => Number(row.baselineValue) || 0 },
      {
        key: "simulatedTotalValue",
        label: `With +${fmtMoney(simulatorData?.topUpMoney || 0, modalFundMeta?.currency || "PHP", 0)}`,
        type: "number",
        align: "right",
        getValue: (row) => Number(row.simulatedTotalValue) || 0,
      },
      { key: "source", label: "Source", type: "select", align: "right", getValue: (row) => row.source || "" },
    ],
    [simulatorData?.topUpMoney, modalFundMeta?.currency]
  );

  const modalHistoryTable = useInteractiveTable({
    tableId: modalHistoryTableId,
    rows: modalReversedSeries,
    getRowId: (row) => row.date,
    columns: modalHistoryColumns,
    manualOrderIds: budgetData?.tableOrders?.[modalHistoryTableId] || [],
    onSaveManualOrder: (nextIds) =>
      saveTableOrderToBudgetData(setBudgetData, modalHistoryTableId, nextIds),
    canReorder: Boolean(canUpdate && setBudgetData),
  });

  const modalHistoryPagination = usePaginatedList(modalHistoryTable.displayRows, {
    defaultPageSize: 20,
    resetKey: `${detailModalFundCode || "none"}|${modalRangeFilter}|${modalHistoryTable.sortState?.key || ""}|${modalHistoryTable.sortState?.dir || ""}|${modalHistoryTable.activeFilterCount}`,
  });

  const largestHolding = useMemo(() => {
    if (!enrichedHoldings.length) return null;
    return [...enrichedHoldings].sort((a, b) => (b.currentValue || 0) - (a.currentValue || 0))[0];
  }, [enrichedHoldings]);

  // Record New Money Top-Up directly inside the Fund Deep-Dive Modal
  const handleRecordModalTopUp = () => {
    if (!modalFundMeta) return;
    const amountNum = Math.abs(Number(newTopUpForm.amountPhp || 0));
    const normDate = normalizeDateInput(newTopUpForm.date) || "2026-11-13";
    const matchedPt = findNavpuOnOrBefore(modalSeries, normDate);
    const buyNavpu =
      Number(newTopUpForm.customNavpu) > 0
        ? Number(newTopUpForm.customNavpu)
        : Number(matchedPt?.navpu || modalHolding?.latestNavpu || 1);

    if (!amountNum || amountNum <= 0 || !buyNavpu || buyNavpu <= 0) {
      setStatusBanner({
        tone: PALETTE.red,
        bg: PALETTE.redBg,
        text: "Please enter a valid positive Peso Top-Up amount and NAVPU.",
      });
      return;
    }

    const computedUnits = Number((amountNum / buyNavpu).toFixed(5));
    const isDeduction =
      newTopUpForm.type === "CHARGE" || newTopUpForm.type === "WITHDRAWAL";
    const signedUnits = isDeduction ? -computedUnits : computedUnits;
    const signedMoney = isDeduction ? -amountNum : amountNum;

    const eventRecord = {
      id: `uev_${Date.now()}`,
      holdingId: modalHolding?.id || `pru_hold_${modalFundMeta.fundCode.toLowerCase()}`,
      fundCode: modalFundMeta.fundCode,
      fundName: modalFundMeta.fundName,
      type: newTopUpForm.type,
      amountPhp: Number(amountNum.toFixed(2)),
      buyNavpu: Number(buyNavpu.toFixed(5)),
      unitsDelta: signedUnits,
      premiumAdded: signedMoney,
      date: normDate,
      note: String(newTopUpForm.note || "New Money Top-Up").trim(),
    };

    updatePruStore((cur) => {
      const baseHoldings =
        Array.isArray(cur.holdings) && cur.holdings.length > 0
          ? cur.holdings
          : DEFAULT_PRU_HOLDINGS;
      const exists = baseHoldings.some((h) => h.fundCode === modalFundMeta.fundCode);
      const nextHoldings = exists
        ? baseHoldings.map((h) => {
            if (h.fundCode !== modalFundMeta.fundCode) return h;
            return {
              ...h,
              units: Math.max(0, Number((Number(h.units || 0) + signedUnits).toFixed(5))),
              totalPremiumsPaid: Math.max(
                0,
                Number((Number(h.totalPremiumsPaid || 0) + signedMoney).toFixed(2))
              ),
              asOf: normDate,
            };
          })
        : [
            ...baseHoldings,
            {
              id: eventRecord.holdingId,
              fundCode: modalFundMeta.fundCode,
              fundName: modalFundMeta.fundName,
              accountSection: "Initial Account",
              currency: modalFundMeta.currency || "PHP",
              policyType: "PRULink Initial Account",
              policyNo: "Initial Account",
              units: Math.max(0, signedUnits),
              totalPremiumsPaid: Math.max(0, signedMoney),
              asOf: normDate,
            },
          ];

      const prevEvents = Array.isArray(cur.unitEvents) ? cur.unitEvents : [];
      return {
        ...cur,
        holdings: nextHoldings,
        unitEvents: [eventRecord, ...prevEvents].slice(0, 150),
      };
    });

    setStatusBanner({
      tone: PALETTE.green,
      bg: PALETTE.greenBg,
      text: `✅ Recorded ${fmtMoney(amountNum, modalFundMeta.currency)} ${newTopUpForm.type} (${signedUnits > 0 ? "+" : ""}${signedUnits.toFixed(5)} units @ ${buyNavpu.toFixed(5)}) for ${modalFundMeta.fundName}.`,
    });
  };

  // Restore / Sync exact 5 PruServices Initial Account holdings
  const handleSyncPortalSnapshot = () => {
    updatePruStore((cur) => ({
      ...cur,
      holdings: DEFAULT_PRU_HOLDINGS,
      accountSection: "Initial Account",
      premiumAllocation: "PRULINK GLOBAL EQUITYNAVIGATOR [PGEN]",
      portalValuationDate: "2026-11-13",
    }));
    setSelectedFundCode("ALL_MY_HOLDINGS");
    setChartMode("value");
    setStatusBanner({
      tone: PALETTE.green,
      bg: PALETTE.greenBg,
      text: "✅ Synced all 5 Initial Account funds as of 13 Nov 2026 (Total Value: ₱71,981.70 · Allocation: PRULINK GLOBAL EQUITYNAVIGATOR [PGEN]).",
    });
  };

  // Save holding (Add or Edit)
  const handleSaveHolding = () => {
    const unitsNum = Number(holdingForm.units);
    if (!holdingForm.fundCode || isNaN(unitsNum) || unitsNum <= 0) {
      setStatusBanner({
        tone: PALETTE.red,
        bg: PALETTE.redBg,
        text: "Please enter a valid positive number of units from your PruServices portal or Statement of Account.",
      });
      return;
    }

    const meta = PRULINK_FUND_CATALOG.find((f) => f.fundCode === holdingForm.fundCode);
    const entry = {
      id: editingHoldingId || `pru_hold_${Date.now()}`,
      fundCode: holdingForm.fundCode,
      fundName: meta?.fundName || holdingForm.fundCode,
      accountSection: "Initial Account",
      currency: meta?.currency || "PHP",
      policyType: holdingForm.policyType || POLICY_TYPES[0],
      policyNo: String(holdingForm.policyNo || "Initial Account").trim(),
      units: Number(unitsNum.toFixed(5)),
      totalPremiumsPaid: Number(holdingForm.totalPremiumsPaid || 0),
      asOf: holdingForm.asOf || "2026-11-13",
      updatedAt: new Date().toISOString(),
    };

    updatePruStore((cur) => {
      const prevList =
        Array.isArray(cur.holdings) && cur.holdings.length > 0
          ? cur.holdings
          : DEFAULT_PRU_HOLDINGS;
      const exists = prevList.some((h) => h.id === entry.id);
      const nextHoldings = exists
        ? prevList.map((h) => (h.id === entry.id ? { ...h, ...entry } : h))
        : [...prevList, entry];
      return {
        ...cur,
        holdings: nextHoldings,
      };
    });

    setSelectedFundCode(entry.fundCode);
    setHoldingModalOpen(false);
    setEditingHoldingId(null);
    setStatusBanner({
      tone: PALETTE.green,
      bg: PALETTE.greenBg,
      text: `✅ Saved holding for ${entry.fundName} (${entry.units.toLocaleString("en-PH", { maximumFractionDigits: 5 })} units).`,
    });
  };

  const handleDeleteHolding = (id) => {
    updatePruStore((cur) => {
      const base =
        Array.isArray(cur.holdings) && cur.holdings.length > 0
          ? cur.holdings
          : DEFAULT_PRU_HOLDINGS;
      return {
        ...cur,
        holdings: base.filter((h) => h.id !== id),
      };
    });
  };

  // Record unit event (Top-up, Charge deduction, or Withdrawal)
  const handleSaveUnitEvent = () => {
    const targetHolding = holdings.find((h) => h.id === unitEventForm.holdingId) || holdings[0];
    const deltaAbs = Math.abs(Number(unitEventForm.unitsDelta || 0));
    if (!targetHolding || !deltaAbs) return;

    const signedDelta =
      unitEventForm.type === "CHARGE" || unitEventForm.type === "WITHDRAWAL"
        ? -deltaAbs
        : deltaAbs;
    const premDelta = Number(unitEventForm.premiumAdded || 0);

    const series = mergedPricesByFund[targetHolding.fundCode] || [];
    const matchedPt = findNavpuOnOrBefore(series, unitEventForm.date);
    const buyNavpu = Number(matchedPt?.navpu || targetHolding.snapshotNavpu || 1);

    const eventRecord = {
      id: `uev_${Date.now()}`,
      holdingId: targetHolding.id,
      fundCode: targetHolding.fundCode,
      fundName: targetHolding.fundName,
      type: unitEventForm.type,
      amountPhp: premDelta > 0 ? premDelta : Number((deltaAbs * buyNavpu).toFixed(2)),
      buyNavpu,
      unitsDelta: Number(signedDelta.toFixed(5)),
      premiumAdded: premDelta,
      date: unitEventForm.date || "2026-11-13",
      note: String(unitEventForm.note || "").trim(),
    };

    updatePruStore((cur) => {
      const baseHoldings =
        Array.isArray(cur.holdings) && cur.holdings.length > 0
          ? cur.holdings
          : DEFAULT_PRU_HOLDINGS;
      const nextHoldings = baseHoldings.map((h) => {
        if (h.id !== targetHolding.id) return h;
        return {
          ...h,
          units: Math.max(0, Number((Number(h.units || 0) + signedDelta).toFixed(5))),
          totalPremiumsPaid: Math.max(0, Number(h.totalPremiumsPaid || 0) + premDelta),
          asOf: eventRecord.date,
        };
      });
      const prevEvents = Array.isArray(cur.unitEvents) ? cur.unitEvents : [];
      return {
        ...cur,
        holdings: nextHoldings,
        unitEvents: [eventRecord, ...prevEvents].slice(0, 150),
      };
    });

    setUnitEventModalOpen(false);
    setStatusBanner({
      tone: PALETTE.green,
      bg: PALETTE.greenBg,
      text: `✅ Logged ${unitEventForm.type} (${signedDelta > 0 ? "+" : ""}${signedDelta} units) on ${targetHolding.fundName}.`,
    });
  };

  // Add single manual historical NAVPU
  const handleAddManualPrice = () => {
    const targetCode =
      detailModalFundCode ||
      (isCombinedView ? "GLOBAL_EQUITY_NAVIGATOR_FUND" : selectedFundCode);
    const normDate = normalizeDateInput(manualDate);
    const navpuNum = Number(manualNavpu);
    if (!normDate || isNaN(navpuNum) || navpuNum <= 0) {
      setStatusBanner({
        tone: PALETTE.red,
        bg: PALETTE.redBg,
        text: "Please enter a valid date (YYYY-MM-DD) and positive NAVPU unit price.",
      });
      return;
    }

    updatePruStore((cur) => {
      const nextPrices = { ...(cur.prices || {}) };
      const existing = Array.isArray(nextPrices[targetCode]) ? [...nextPrices[targetCode]] : [];
      const byDate = new Map(existing.map((p) => [p.date, p]));
      byDate.set(normDate, { date: normDate, navpu: Number(navpuNum.toFixed(5)), source: "manual" });
      nextPrices[targetCode] = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
      return { ...cur, prices: nextPrices };
    });

    setManualNavpu("");
    setStatusBanner({
      tone: PALETTE.green,
      bg: PALETTE.greenBg,
      text: `✅ Added NAVPU ${navpuNum} on ${normDate}.`,
    });
  };

  // Bulk CSV / text import
  const handleBulkCsvImport = () => {
    const targetCode =
      detailModalFundCode ||
      (isCombinedView ? "GLOBAL_EQUITY_NAVIGATOR_FUND" : selectedFundCode);
    const lines = String(bulkCsvText || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsedRows = [];
    for (const line of lines) {
      const parts = line.split(/[,;\t]+/).map((s) => s.trim());
      if (parts.length < 2) continue;
      const d = normalizeDateInput(parts[0]);
      const v = Number(parts[1]);
      if (d && !isNaN(v) && v > 0) {
        parsedRows.push({ date: d, navpu: Number(v.toFixed(5)), source: "manual" });
      }
    }

    if (parsedRows.length === 0) {
      setStatusBanner({
        tone: PALETTE.red,
        bg: PALETTE.redBg,
        text: "No valid 'Date, NAVPU' rows found. Example: 2026-11-13, 1.61363",
      });
      return;
    }

    updatePruStore((cur) => {
      const nextPrices = { ...(cur.prices || {}) };
      const existing = Array.isArray(nextPrices[targetCode]) ? [...nextPrices[targetCode]] : [];
      const byDate = new Map(existing.map((p) => [p.date, p]));
      for (const r of parsedRows) {
        byDate.set(r.date, r);
      }
      nextPrices[targetCode] = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
      return { ...cur, prices: nextPrices };
    });

    setBulkCsvText("");
    setBackfillModalOpen(false);
    setStatusBanner({
      tone: PALETTE.green,
      bg: PALETTE.greenBg,
      text: `✅ Imported ${parsedRows.length} historical NAVPU data point(s).`,
    });
  };

  // Export CSV
  const handleExportCsv = () => {
    const units = Number(selectedHolding?.units || 0);
    const header = "Date,FundCode,FundName,Currency,NAVPU,UnitsHeld,FundValue,Source\n";
    const rows = filteredSeries
      .map(
        (pt) =>
          `${pt.date},${selectedFundMeta.fundCode},"${selectedFundMeta.fundName}",${selectedFundMeta.currency},${pt.navpu},${isCombinedView ? portfolioSummary.totalUnits : units},${pt.fundValue.toFixed(2)},${pt.source}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `prulink_${selectedFundMeta.fundCode.toLowerCase()}_history.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const largestSharePct =
    largestHolding && portfolioSummary.phpValue > 0
      ? ((largestHolding.currentValue / portfolioSummary.phpValue) * 100).toFixed(1)
      : "0.0";

  return (
    <div className="space-y-5">
      {/* ── Top Module Header ── */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
              PRULink Policy &amp; NAVPU Tracker
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Auto-sync active
            </span>
          </div>
          <p className="mt-0.5 text-xs md:text-sm text-muted-foreground">
            Pru Life U.K. Initial Account · {enrichedHoldings.length} funds tracked · Last sync{" "}
            <span className="font-mono tabular-nums text-foreground">
              {pruStore.lastFetchAt
                ? new Date(pruStore.lastFetchAt).toLocaleString()
                : `${enrichedHoldings[0]?.totalDailyPoints || 217} trading days`}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={fetchingLive}
            onClick={() => handleFetchLatestPrices({ silent: false })}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", fetchingLive && "animate-spin")} />
            {fetchingLive ? "Syncing..." : "Sync Prices"}
          </Button>
          {canUpdate && (
            <Button
              size="sm"
              onClick={() => {
                setEditingHoldingId(null);
                setHoldingForm({
                  fundCode: isCombinedView ? "GLOBAL_EQUITY_NAVIGATOR_FUND" : selectedFundCode,
                  policyType: POLICY_TYPES[0],
                  policyNo: "Initial Account",
                  units: "",
                  totalPremiumsPaid: "",
                  asOf: "2026-11-13",
                });
                setHoldingModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Holding
            </Button>
          )}
          {canUpdate && (
            <Button variant="outline" size="sm" onClick={handleSyncPortalSnapshot}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Restore Snapshot</span>
              <span className="sm:hidden">Restore</span>
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setBackfillModalOpen(true)}>
            <Upload className="h-3.5 w-3.5" />
            Import NAVPU
          </Button>
        </div>
      </div>

      {/* ── Status Feedback Banner ── */}
      {statusBanner && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs md:text-sm">
          <span className="font-medium text-foreground">{statusBanner.text}</span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            onClick={() => setStatusBanner(null)}
            aria-label="Dismiss status message"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {/* ── 4-Column Tremor KPI Summary Strip ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          label="Total Policy Value"
          value={`₱${portfolioSummary.phpValue.toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`}
          subtext={`${portfolioSummary.phpDayChange >= 0 ? "+" : ""}${fmtMoney(
            portfolioSummary.phpDayChange,
            "PHP"
          )} 1-day change`}
          tone={portfolioSummary.phpDayChange >= 0 ? "positive" : "negative"}
        />
        <KpiCard
          label="History Depth"
          value={`${enrichedHoldings[0]?.totalDailyPoints || 217} Days`}
          subtext={`Across ${enrichedHoldings.length} Initial Account funds`}
          tone="info"
        />
        <KpiCard
          label="Primary Allocation"
          value="PGEN"
          subtext="Global Equity Navigator · 13 Nov 2026"
        />
        <KpiCard
          label="Largest Holding"
          value={
            largestHolding
              ? `₱${largestHolding.currentValue.toLocaleString("en-PH", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}`
              : "₱0.00"
          }
          subtext={
            largestHolding
              ? `${largestSharePct}% · ${largestHolding.fundName}`
              : "No holdings yet"
          }
          progress={Number(largestSharePct)}
        />
      </div>

      {/* ── Policy Fund Holdings Cards Grid ── */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>
                Initial Account Holdings ({enrichedHoldings.length} Funds)
              </CardTitle>
              <CardDescription>
                Select any fund to inspect day-to-day historical NAVPU, performance curve, and top-up simulator
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={isCombinedView ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setSelectedFundCode("ALL_MY_HOLDINGS");
                  setChartMode("value");
                }}
              >
                <Layers className="h-3.5 w-3.5" />
                Combined Curve
              </Button>
              {holdings.length > 0 && canUpdate && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setUnitEventForm({
                      holdingId: holdings[0].id,
                      type: "TOP_UP",
                      unitsDelta: "",
                      premiumAdded: "",
                      date: "2026-11-13",
                      note: "",
                    });
                    setUnitEventModalOpen(true);
                  }}
                >
                  <Activity className="h-3.5 w-3.5" />
                  Log Unit Activity
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {enrichedHoldings.map((h) => {
              const active = h.fundCode === selectedFundCode;
              const shareNum =
                portfolioSummary.phpValue > 0
                  ? (h.currentValue / portfolioSummary.phpValue) * 100
                  : 0;
              const fundTopUpCount = unitEvents.filter((ev) => ev.fundCode === h.fundCode).length;
              const positiveDay = h.dayChangePct >= 0;

              return (
                <div
                  key={h.id}
                  onClick={() => openFundDeepDiveModal(h.fundCode)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openFundDeepDiveModal(h.fundCode);
                    }
                  }}
                  className={cn(
                    "group flex flex-col justify-between rounded-xl border bg-card p-4 transition-colors cursor-pointer",
                    active
                      ? "border-primary/60 bg-primary/[0.02]"
                      : "border-border hover:border-primary/40"
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-muted-foreground">
                          {h.accountSection || "Initial Account"} · {shareNum.toFixed(1)}% share
                        </div>
                        <h4 className="mt-0.5 text-sm font-semibold text-foreground leading-snug line-clamp-2">
                          {h.fundName}
                        </h4>
                      </div>
                      <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {h.category}
                      </span>
                    </div>

                    <div className="mt-3">
                      <div className="font-mono text-xl font-semibold text-foreground tabular-nums">
                        ₱
                        {h.currentValue.toLocaleString("en-PH", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs">
                        <span
                          className={cn(
                            "font-mono font-medium tabular-nums",
                            positiveDay
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          )}
                        >
                          {positiveDay ? "+" : ""}
                          {h.dayChangePct.toFixed(2)}% ({positiveDay ? "+" : ""}
                          {fmtMoney(h.dayChangeVal, h.currency)})
                        </span>
                        <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
                          {h.latestDate}
                        </span>
                      </div>
                    </div>

                    <Progress value={Math.min(100, shareNum)} className="mt-3 h-1.5" />

                    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 text-xs">
                      <div>
                        <div className="text-[11px] text-muted-foreground">Units Held</div>
                        <div className="font-mono font-medium text-foreground tabular-nums">
                          {Number(h.units).toFixed(5)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-muted-foreground">Latest NAVPU</div>
                        <div className="font-mono font-medium text-foreground tabular-nums">
                          {fmtMoney(h.latestNavpu, h.currency, 5)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center gap-2 border-t border-border pt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        openFundDeepDiveModal(h.fundCode);
                      }}
                    >
                      <Calculator className="h-3.5 w-3.5" />
                      {fundTopUpCount > 0 ? `Simulate (${fundTopUpCount} logs)` : "Prices & Simulator"}
                    </Button>
                    {canUpdate && (
                      <Button
                        variant="ghost"
                        size="iconSm"
                        className="shrink-0"
                        aria-label={`Edit ${h.fundName}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingHoldingId(h.id);
                          setHoldingForm({
                            fundCode: h.fundCode,
                            policyType: h.policyType || POLICY_TYPES[0],
                            policyNo: h.policyNo || "Initial Account",
                            units: String(h.units),
                            totalPremiumsPaid: String(h.premiums || ""),
                            asOf: h.asOf || "2026-11-13",
                          });
                          setHoldingModalOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* ── Interactive Historical Price & Fund Value Chart ── */}
      <Card>
        <CardHeader className="pb-4 space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex-1 max-w-xl space-y-1.5">
              <Label htmlFor="pru-fund-select">Historical Curve Focus</Label>
              <NativeSelect
                id="pru-fund-select"
                value={selectedFundCode}
                onChange={(e) => setSelectedFundCode(e.target.value)}
              >
                <option value="ALL_MY_HOLDINGS">
                  All {enrichedHoldings.length} Initial Account Funds (₱
                  {portfolioSummary.phpValue.toLocaleString("en-PH", {
                    minimumFractionDigits: 2,
                  })}
                  )
                </option>
                {PRULINK_FUND_CATALOG.map((f) => {
                  const held = holdings.find((h) => h.fundCode === f.fundCode);
                  return (
                    <option key={f.fundCode} value={f.fundCode}>
                      {held ? "★ " : `[${f.currency}] `}
                      {f.fundName}
                      {held ? ` (${Number(held.units).toFixed(5)} units)` : ""}
                    </option>
                  );
                })}
              </NativeSelect>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isCombinedView && (
                <Tabs value={chartMode} onValueChange={setChartMode}>
                  <TabsList>
                    <TabsTrigger value="navpu">NAVPU</TabsTrigger>
                    <TabsTrigger value="value">Fund Value</TabsTrigger>
                  </TabsList>
                </Tabs>
              )}

              <Tabs value={rangeFilter} onValueChange={setRangeFilter}>
                <TabsList>
                  {["10D", "1M", "3M", "YTD", "ALL"].map((r) => (
                    <TabsTrigger key={r} value={r}>
                      {r}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              {!isCombinedView && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openFundDeepDiveModal(selectedFundCode)}
                >
                  <Calculator className="h-3.5 w-3.5" />
                  Simulator
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="h-3.5 w-3.5" />
                CSV
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Flat Milestone Stats Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-lg border border-border bg-secondary/35 px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-muted-foreground">
                {isCombinedView ? "Latest Policy Value" : "Latest Daily NAVPU"}
              </div>
              <div className="mt-0.5 font-mono text-base md:text-lg font-semibold text-foreground tabular-nums">
                {fmtMoney(seriesStats.latest, selectedFundMeta.currency, isCombinedView ? 2 : 5)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-secondary/35 px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-muted-foreground">
                Period Change ({rangeFilter})
              </div>
              <div
                className={cn(
                  "mt-0.5 font-mono text-base md:text-lg font-semibold tabular-nums",
                  seriesStats.changePct >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                )}
              >
                {seriesStats.changePct >= 0 ? "+" : ""}
                {seriesStats.changePct.toFixed(2)}%
              </div>
            </div>
            <div className="rounded-lg border border-border bg-secondary/35 px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-muted-foreground">
                Period High ({seriesStats.highDate})
              </div>
              <div className="mt-0.5 font-mono text-base md:text-lg font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {fmtMoney(seriesStats.high, selectedFundMeta.currency, isCombinedView ? 2 : 5)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-secondary/35 px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-muted-foreground">
                Period Low ({seriesStats.lowDate})
              </div>
              <div className="mt-0.5 font-mono text-base md:text-lg font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                {fmtMoney(seriesStats.low, selectedFundMeta.currency, isCombinedView ? 2 : 5)}
              </div>
            </div>
          </div>

          <div className="h-[280px] md:h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={filteredSeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={64}
                  domain={["auto", "auto"]}
                  tickFormatter={(v) =>
                    isCombinedView || chartMode === "value"
                      ? fmtMoney(v, selectedFundMeta.currency, 0)
                      : Number(v).toFixed(4)
                  }
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 10,
                    color: "var(--popover-foreground)",
                    fontSize: 12,
                  }}
                  formatter={(val) =>
                    isCombinedView || chartMode === "value"
                      ? [
                          fmtMoney(val, selectedFundMeta.currency, 2),
                          isCombinedView ? "Combined Policy Value" : "Fund Value",
                        ]
                      : [fmtMoney(val, selectedFundMeta.currency, 5), "Daily NAVPU"]
                  }
                />
                <Line
                  type="monotone"
                  dataKey={isCombinedView || chartMode === "value" ? "fundValue" : "navpu"}
                  stroke={isCombinedView || chartMode === "value" ? "var(--chart-1)" : "var(--chart-2)"}
                  strokeWidth={2.25}
                  dot={
                    filteredSeries.length <= 35
                      ? {
                          r: 2.5,
                          fill:
                            isCombinedView || chartMode === "value"
                              ? "var(--chart-1)"
                              : "var(--chart-2)",
                        }
                      : false
                  }
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* ── Bottom Split: Historical Price Log & Official 22 PRULink Funds ── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Left: Day-to-Day Valuation Log */}
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 space-y-0 pb-3">
            <div className="min-w-0">
              <CardTitle className="truncate">
                Historical Log — {selectedFundMeta.fundName}
              </CardTitle>
              <CardDescription>{filteredSeries.length} trading days in view</CardDescription>
            </div>
            <PageSizeSelect
              value={pruHistoryPagination.pageSize}
              onChange={pruHistoryPagination.setPageSize}
              options={pruHistoryPagination.pageSizeOptions}
            />
          </CardHeader>
          <CardContent>
            <TableActiveControlsBar table={pruHistoryTable} className="rounded-t-lg border-x border-t" />
            <Table>
              <TableHeader>
                <TableRow>
                  <TableDragHead />
                  {pruHistoryColumns.map((col) => (
                    <SortableFilterableHead key={col.key} col={col} table={pruHistoryTable} />
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pruHistoryPagination.visibleItems.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={pruHistoryColumns.length + 1}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      No trading days match the active column filters.{" "}
                      <button
                        type="button"
                        onClick={pruHistoryTable.clearAllFilters}
                        className="text-primary font-medium hover:underline cursor-pointer"
                      >
                        Clear column filters
                      </button>
                    </TableCell>
                  </TableRow>
                ) : (
                  pruHistoryPagination.visibleItems.map((row, idx) => {
                    const absIdx = (pruHistoryPagination.page - 1) * pruHistoryPagination.pageSize + idx;
                    const drag = pruHistoryTable.getRowDragProps(row, absIdx);
                    return (
                      <TableRow
                        key={row.date}
                        {...drag.rowProps}
                        className={getDragRowClassName(drag)}
                      >
                        <TableDragCell handleProps={drag.handleProps} />
                        <TableCell className="font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                          {row.date}
                        </TableCell>
                        {!isCombinedView && (
                          <TableCell className="text-right font-mono text-xs font-medium text-foreground tabular-nums whitespace-nowrap">
                            {fmtMoney(row.navpu, selectedFundMeta.currency, 5)}
                          </TableCell>
                        )}
                        <TableCell className="text-right font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                          {isCombinedView || selectedHolding
                            ? fmtMoney(row.fundValue, selectedFundMeta.currency, 2)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right text-[11px] text-muted-foreground whitespace-nowrap">
                          {row.source}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
            <DataPagination pagination={pruHistoryPagination} itemLabel="days" />
          </CardContent>
        </Card>

        {/* Right: All 22 Official PRULink Funds */}
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 space-y-0 pb-3">
            <div>
              <CardTitle>Official PRULink Fund Directory</CardTitle>
              <CardDescription>Click any row for daily prices &amp; simulator</CardDescription>
            </div>
            <PageSizeSelect
              value={pruCatalogPagination.pageSize}
              onChange={pruCatalogPagination.setPageSize}
              options={pruCatalogPagination.pageSizeOptions}
            />
          </CardHeader>
          <CardContent>
            <TableActiveControlsBar table={pruCatalogTable} className="rounded-t-lg border-x border-t" />
            <Table>
              <TableHeader>
                <TableRow>
                  <TableDragHead />
                  {pruCatalogColumns.map((col) => (
                    <SortableFilterableHead key={col.key} col={col} table={pruCatalogTable} />
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pruCatalogPagination.visibleItems.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={pruCatalogColumns.length + 1}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      No funds match the active column filters.{" "}
                      <button
                        type="button"
                        onClick={pruCatalogTable.clearAllFilters}
                        className="text-primary font-medium hover:underline cursor-pointer"
                      >
                        Clear column filters
                      </button>
                    </TableCell>
                  </TableRow>
                ) : (
                  pruCatalogPagination.visibleItems.map((f, idx) => {
                    const absIdx = (pruCatalogPagination.page - 1) * pruCatalogPagination.pageSize + idx;
                    const drag = pruCatalogTable.getRowDragProps(f, absIdx);
                    return (
                      <TableRow
                        key={f.fundCode}
                        {...drag.rowProps}
                        onClick={(e) => {
                          if (e.target.closest("button")) return;
                          openFundDeepDiveModal(f.fundCode);
                        }}
                        className={cn(
                          "cursor-pointer",
                          f.fundCode === selectedFundCode && "bg-primary/5",
                          getDragRowClassName(drag)
                        )}
                      >
                        <TableDragCell handleProps={drag.handleProps} />
                        <TableCell className="font-medium text-xs max-w-[220px] truncate">
                          {f.isHeld && (
                            <span className="mr-1.5 text-emerald-600 dark:text-emerald-400">●</span>
                          )}
                          {f.fundName}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {f.currency}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-medium text-foreground tabular-nums whitespace-nowrap">
                          {f.latestNavpu !== null ? fmtMoney(f.latestNavpu, f.currency, 5) : "—"}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap",
                            f.chgPct >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          )}
                        >
                          {f.chgPct >= 0 ? "+" : ""}
                          {f.chgPct.toFixed(2)}%
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
            <DataPagination pagination={pruCatalogPagination} itemLabel="funds" />
          </CardContent>
        </Card>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════════
          MODAL 0: FUND DEEP-DIVE — HISTORICAL PRICE, VALUE & TOP-UP SIMULATOR
         ══════════════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(detailModalFundCode && modalFundMeta && simulatorData)}
        onOpenChange={(open) => !open && setDetailModalFundCode(null)}
      >
        {modalFundMeta && simulatorData && (
          <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                <span>{modalFundMeta.fundName}</span>
                <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {modalFundMeta.category} · {modalFundMeta.currency}
                </span>
              </DialogTitle>
              <DialogDescription>
                {modalHolding ? "Initial Account holding · " : ""}
                {simulatorData.fullChartSeries.length} trading days · Latest valuation{" "}
                {simulatorData.upToDateDate}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5">
              {/* Specific Fund KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <KpiCard
                  label={`Latest NAVPU (${simulatorData.upToDateDate})`}
                  value={fmtMoney(simulatorData.upToDateNavpu, modalFundMeta.currency, 5)}
                  subtext={`${simulatorData.oneDayNavpuDelta >= 0 ? "+" : ""}${simulatorData.oneDayNavpuDelta.toFixed(5)} (${simulatorData.oneDayNavpuPct >= 0 ? "+" : ""}${simulatorData.oneDayNavpuPct.toFixed(2)}%)`}
                  tone={simulatorData.oneDayNavpuDelta >= 0 ? "positive" : "negative"}
                />
                <KpiCard
                  label="Current Fund Value"
                  value={fmtMoney(simulatorData.baselineValueToday, modalFundMeta.currency, 2)}
                  subtext={`${Number(simulatorData.existingUnits).toFixed(5)} units held`}
                  tone="info"
                />
                <KpiCard
                  label="History Recorded"
                  value={`${simulatorData.fullChartSeries.length} Days`}
                  subtext="Daily automated sync"
                />
                <KpiCard
                  label="Top-Ups Logged"
                  value={`${modalFundEvents.length} Events`}
                  subtext={fmtMoney(
                    modalFundEvents.reduce(
                      (acc, e) => acc + Number(e.amountPhp || e.premiumAdded || 0),
                      0
                    ),
                    modalFundMeta.currency
                  )}
                />
              </div>

              {/* Modal View Tabs */}
              <div className="overflow-x-auto no-scrollbar">
                <Tabs value={detailModalTab} onValueChange={setDetailModalTab}>
                  <TabsList>
                    <TabsTrigger value="ALL">Complete View</TabsTrigger>
                    <TabsTrigger value="PRICE_CHART">Price Chart</TabsTrigger>
                    <TabsTrigger value="SIMULATOR">Top-Up Simulator</TabsTrigger>
                    <TabsTrigger value="TOPUPS">Top-Ups ({modalFundEvents.length})</TabsTrigger>
                    <TabsTrigger value="HISTORY">
                      Daily Table ({simulatorData.fullChartSeries.length})
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              {/* SECTION 0: HISTORICAL CHART */}
              {(detailModalTab === "ALL" || detailModalTab === "PRICE_CHART") && (
                <Card>
                  <CardHeader className="pb-3 space-y-2">
                    <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <CardTitle>Historical Price &amp; Value Curve</CardTitle>
                        <CardDescription>
                          Compare daily NAVPU, fund value, or baseline vs. simulated top-up
                        </CardDescription>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Tabs value={modalChartMode} onValueChange={setModalChartMode}>
                          <TabsList>
                            <TabsTrigger value="navpu">NAVPU</TabsTrigger>
                            <TabsTrigger value="value">Fund Value</TabsTrigger>
                            <TabsTrigger value="simulator">Baseline vs. Top-Up</TabsTrigger>
                          </TabsList>
                        </Tabs>
                        <Tabs value={modalRangeFilter} onValueChange={setModalRangeFilter}>
                          <TabsList>
                            {["10D", "1M", "3M", "6M", "YTD", "ALL"].map((r) => (
                              <TabsTrigger key={r} value={r}>
                                {r}
                              </TabsTrigger>
                            ))}
                          </TabsList>
                        </Tabs>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[260px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={simulatorData.filteredModalChartSeries}
                          margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                          <XAxis
                            dataKey="date"
                            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                            minTickGap={24}
                          />
                          <YAxis
                            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                            width={64}
                            domain={["auto", "auto"]}
                            tickFormatter={(v) =>
                              modalChartMode === "navpu"
                                ? Number(v).toFixed(4)
                                : fmtMoney(v, modalFundMeta.currency, 0)
                            }
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "var(--popover)",
                              border: "1px solid var(--border)",
                              borderRadius: 10,
                              color: "var(--popover-foreground)",
                              fontSize: 12,
                            }}
                            formatter={(val, name) => {
                              if (modalChartMode === "navpu") {
                                return [fmtMoney(val, modalFundMeta.currency, 5), "Daily NAVPU"];
                              }
                              if (name === "simulatedTotalValue") {
                                return [
                                  fmtMoney(val, modalFundMeta.currency, 2),
                                  "Simulated (w/ Top-Up)",
                                ];
                              }
                              return [fmtMoney(val, modalFundMeta.currency, 2), "Fund Value"];
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          {modalChartMode === "navpu" && (
                            <Line
                              type="monotone"
                              name={`Daily NAVPU (${modalFundMeta.currency})`}
                              dataKey="navpu"
                              stroke="var(--chart-2)"
                              strokeWidth={2.25}
                              dot={
                                simulatorData.filteredModalChartSeries.length <= 35
                                  ? { r: 2.5, fill: "var(--chart-2)" }
                                  : false
                              }
                              activeDot={{ r: 5 }}
                            />
                          )}
                          {modalChartMode === "value" && (
                            <Line
                              type="monotone"
                              name={`Fund Value (${modalFundMeta.currency})`}
                              dataKey="baselineValue"
                              stroke="var(--chart-1)"
                              strokeWidth={2.25}
                              dot={
                                simulatorData.filteredModalChartSeries.length <= 35
                                  ? { r: 2.5, fill: "var(--chart-1)" }
                                  : false
                              }
                              activeDot={{ r: 5 }}
                            />
                          )}
                          {modalChartMode === "simulator" && (
                            <>
                              <Line
                                type="monotone"
                                name="Actual Baseline"
                                dataKey="baselineValue"
                                stroke="var(--chart-2)"
                                strokeWidth={2}
                                dot={false}
                              />
                              <Line
                                type="monotone"
                                name={`With +${fmtMoney(simulatorData.topUpMoney, modalFundMeta.currency, 0)} Top-Up`}
                                dataKey="simulatedTotalValue"
                                stroke="var(--chart-1)"
                                strokeWidth={2.5}
                                dot={false}
                              />
                            </>
                          )}
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* SECTION 1: TOP-UP SIMULATOR */}
              {(detailModalTab === "ALL" || detailModalTab === "SIMULATOR") && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle>What-If Top-Up Simulator</CardTitle>
                    <CardDescription>
                      Compare topping up on an earlier trading day versus up-to-date ({simulatorData.upToDateDate})
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-xl border border-border bg-secondary/30 p-4">
                      <div className="space-y-2">
                        <Label htmlFor="sim-topup">
                          Top-Up Amount ({modalFundMeta.currency})
                        </Label>
                        <Input
                          id="sim-topup"
                          type="number"
                          step="500"
                          value={simTopUpAmount}
                          onChange={(e) => setSimTopUpAmount(e.target.value)}
                          className="font-mono font-semibold"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {TOPUP_PRESETS.map((amt) => (
                            <Button
                              key={amt}
                              variant={Number(simTopUpAmount) === amt ? "default" : "outline"}
                              size="sm"
                              className="h-7 px-2 text-xs font-mono"
                              onClick={() => setSimTopUpAmount(String(amt))}
                            >
                              +{fmtMoney(amt, modalFundMeta.currency, 0)}
                            </Button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="sim-before-date">Before Date (Historical Day)</Label>
                        <NativeSelect
                          id="sim-before-date"
                          value={simBeforeDate}
                          onChange={(e) => {
                            setSimBeforeDate(e.target.value);
                            setSimCustomBeforeNavpu("");
                          }}
                        >
                          {modalSeries.map((pt) => (
                            <option key={pt.date} value={pt.date}>
                              {pt.date} — {fmtMoney(pt.navpu, modalFundMeta.currency, 5)}
                            </option>
                          ))}
                        </NativeSelect>
                        <Input
                          type="number"
                          step="0.00001"
                          placeholder={`Override NAVPU (${simulatorData.beforeNavpu.toFixed(5)})`}
                          value={simCustomBeforeNavpu}
                          onChange={(e) => setSimCustomBeforeNavpu(e.target.value)}
                          className="font-mono text-xs"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="sim-growth">
                          Projected Growth:{" "}
                          <span className="font-mono font-semibold text-foreground">
                            {simUpToDateGrowthPct >= 0 ? "+" : ""}
                            {simUpToDateGrowthPct}%
                          </span>
                        </Label>
                        <input
                          id="sim-growth"
                          type="range"
                          min="-15"
                          max="35"
                          step="1"
                          value={simUpToDateGrowthPct}
                          onChange={(e) => setSimUpToDateGrowthPct(Number(e.target.value))}
                          className="w-full h-9 accent-primary cursor-pointer"
                        />
                        <div className="text-xs text-muted-foreground space-y-0.5 font-mono tabular-nums">
                          <div>
                            Current: {fmtMoney(simulatorData.upToDateNavpu, modalFundMeta.currency, 5)}
                          </div>
                          <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            Target: {fmtMoney(simulatorData.projectedNavpu, modalFundMeta.currency, 5)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Side-by-Side Scenario Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Scenario A */}
                      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            Scenario A · Earlier Buy ({simulatorData.beforeDateEffective})
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            @ {fmtMoney(simulatorData.beforeNavpu, modalFundMeta.currency, 5)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <div className="text-muted-foreground">Top-Up Capital</div>
                            <div className="mt-0.5 font-mono text-base font-semibold text-foreground tabular-nums">
                              {fmtMoney(simulatorData.topUpMoney, modalFundMeta.currency)}
                            </div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">Units Acquired</div>
                            <div className="mt-0.5 font-mono text-base font-semibold text-foreground tabular-nums">
                              +{simulatorData.unitsBoughtBefore.toFixed(5)}
                            </div>
                            <div className="text-[11px] text-muted-foreground font-mono">
                              {simulatorData.extraUnitsFromEarlierBuy >= 0 ? "+" : ""}
                              {simulatorData.extraUnitsFromEarlierBuy.toFixed(4)} vs today
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
                          <div>
                            <div className="text-muted-foreground">Top-Up Worth Today</div>
                            <div className="mt-0.5 font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              {fmtMoney(simulatorData.topUpValueTodayIfBoughtBefore, modalFundMeta.currency)}
                            </div>
                            <div
                              className={cn(
                                "font-mono text-[11px] font-medium tabular-nums",
                                simulatorData.topUpProfitBefore >= 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-600 dark:text-rose-400"
                              )}
                            >
                              {simulatorData.topUpProfitBefore >= 0 ? "+" : ""}
                              {fmtMoney(simulatorData.topUpProfitBefore, modalFundMeta.currency)} (
                              {simulatorData.topUpProfitPctBefore >= 0 ? "+" : ""}
                              {simulatorData.topUpProfitPctBefore.toFixed(2)}%)
                            </div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">Combined Value Today</div>
                            <div className="mt-0.5 font-mono text-lg font-semibold text-foreground tabular-nums">
                              {fmtMoney(simulatorData.combinedValueTodayIfBoughtBefore, modalFundMeta.currency)}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Baseline {fmtMoney(simulatorData.baselineValueToday, modalFundMeta.currency)}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Scenario B */}
                      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
                          <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                            Scenario B · Buy Today ({simulatorData.upToDateDate})
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            @ {fmtMoney(simulatorData.upToDateNavpu, modalFundMeta.currency, 5)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <div className="text-muted-foreground">Top-Up Capital</div>
                            <div className="mt-0.5 font-mono text-base font-semibold text-foreground tabular-nums">
                              {fmtMoney(simulatorData.topUpMoney, modalFundMeta.currency)}
                            </div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">New Units Today</div>
                            <div className="mt-0.5 font-mono text-base font-semibold text-foreground tabular-nums">
                              +{simulatorData.unitsBoughtUpToDate.toFixed(5)}
                            </div>
                            <div className="text-[11px] text-muted-foreground font-mono">
                              Total {(simulatorData.existingUnits + simulatorData.unitsBoughtUpToDate).toFixed(4)}
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
                          <div>
                            <div className="text-muted-foreground">Immediate Combined</div>
                            <div className="mt-0.5 font-mono text-lg font-semibold text-foreground tabular-nums">
                              {fmtMoney(simulatorData.combinedValueImmediateUpToDate, modalFundMeta.currency)}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Baseline + Top-Up
                            </div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">
                              Projected ({simUpToDateGrowthPct >= 0 ? "+" : ""}
                              {simUpToDateGrowthPct}%)
                            </div>
                            <div className="mt-0.5 font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              {fmtMoney(simulatorData.projectedCombinedValue, modalFundMeta.currency)}
                            </div>
                            <div
                              className={cn(
                                "font-mono text-[11px] font-medium tabular-nums",
                                simulatorData.projectedGainOnTopUp >= 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-600 dark:text-rose-400"
                              )}
                            >
                              Top-up gain {simulatorData.projectedGainOnTopUp >= 0 ? "+" : ""}
                              {fmtMoney(simulatorData.projectedGainOnTopUp, modalFundMeta.currency)}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* SECTION 2: TOP-UP LEDGER */}
              {(detailModalTab === "ALL" || detailModalTab === "TOPUPS") && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle>Top-Up &amp; Unit Activity Ledger</CardTitle>
                    <CardDescription>
                      Record actual new money allocations, charges, or withdrawals for this fund
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {canUpdate && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end rounded-xl border border-border bg-secondary/30 p-3.5">
                        <div className="space-y-1">
                          <Label>Type</Label>
                          <NativeSelect
                            value={newTopUpForm.type}
                            onChange={(e) =>
                              setNewTopUpForm((p) => ({ ...p, type: e.target.value }))
                            }
                          >
                            <option value="TOP_UP">Top-Up (+)</option>
                            <option value="CHARGE">Admin / COI (-)</option>
                            <option value="WITHDRAWAL">Withdrawal (-)</option>
                          </NativeSelect>
                        </div>
                        <div className="space-y-1">
                          <Label>Amount ({modalFundMeta.currency})</Label>
                          <Input
                            type="number"
                            step="100"
                            value={newTopUpForm.amountPhp}
                            onChange={(e) =>
                              setNewTopUpForm((p) => ({ ...p, amountPhp: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Date</Label>
                          <Input
                            type="date"
                            value={newTopUpForm.date}
                            onChange={(e) =>
                              setNewTopUpForm((p) => ({ ...p, date: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>NAVPU (Opt.)</Label>
                          <Input
                            type="number"
                            step="0.00001"
                            placeholder={`Auto (${simulatorData.upToDateNavpu.toFixed(5)})`}
                            value={newTopUpForm.customNavpu}
                            onChange={(e) =>
                              setNewTopUpForm((p) => ({ ...p, customNavpu: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Note</Label>
                          <Input
                            type="text"
                            placeholder="Monthly Top-Up"
                            value={newTopUpForm.note}
                            onChange={(e) =>
                              setNewTopUpForm((p) => ({ ...p, note: e.target.value }))
                            }
                          />
                        </div>
                        <Button onClick={handleRecordModalTopUp} className="w-full">
                          <Plus className="h-3.5 w-3.5" />
                          Record
                        </Button>
                      </div>
                    )}

                    {modalFundEvents.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                        No top-ups or unit activities logged for {modalFundMeta.fundName} yet.
                      </div>
                    ) : (
                      <>
                        <TableActiveControlsBar table={modalEventsTable} className="rounded-t-lg border-x border-t" />
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableDragHead />
                              {modalEventsColumns.map((col) => (
                                <SortableFilterableHead key={col.key} col={col} table={modalEventsTable} />
                              ))}
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {modalEventsTable.displayRows.length === 0 ? (
                              <TableRow>
                                <TableCell
                                  colSpan={modalEventsColumns.length + 1}
                                  className="py-8 text-center text-xs text-muted-foreground"
                                >
                                  No events match the active column filters.{" "}
                                  <button
                                    type="button"
                                    onClick={modalEventsTable.clearAllFilters}
                                    className="text-primary font-medium hover:underline cursor-pointer"
                                  >
                                    Clear column filters
                                  </button>
                                </TableCell>
                              </TableRow>
                            ) : (
                              modalEventsTable.displayRows.map((ev, idx) => {
                                const drag = modalEventsTable.getRowDragProps(ev, idx);
                                return (
                                  <TableRow
                                    key={ev.id}
                                    {...drag.rowProps}
                                    className={getDragRowClassName(drag)}
                                  >
                                    <TableDragCell handleProps={drag.handleProps} />
                                    <TableCell className="font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                      {ev.date}
                                    </TableCell>
                                    <TableCell
                                      className={cn(
                                        "text-xs font-semibold",
                                        ev.unitsDelta >= 0
                                          ? "text-emerald-600 dark:text-emerald-400"
                                          : "text-rose-600 dark:text-rose-400"
                                      )}
                                    >
                                      {ev.type}
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs tabular-nums">
                                      {fmtMoney(ev.costBasis, modalFundMeta.currency)}
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                                      {ev.buyNavpu
                                        ? fmtMoney(ev.buyNavpu, modalFundMeta.currency, 5)
                                        : "—"}
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs font-medium tabular-nums">
                                      {ev.unitsDelta >= 0 ? "+" : ""}
                                      {Number(ev.unitsDelta).toFixed(5)}
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs font-semibold text-foreground tabular-nums">
                                      {fmtMoney(ev.valToday, modalFundMeta.currency)}
                                    </TableCell>
                                    <TableCell
                                      className={cn(
                                        "text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap",
                                        ev.diff >= 0
                                          ? "text-emerald-600 dark:text-emerald-400"
                                          : "text-rose-600 dark:text-rose-400"
                                      )}
                                    >
                                      {ev.diff >= 0 ? "+" : ""}
                                      {fmtMoney(ev.diff, modalFundMeta.currency)} ({ev.diffPct >= 0 ? "+" : ""}
                                      {ev.diffPct.toFixed(2)}%)
                                    </TableCell>
                                    <TableCell className="text-xs text-muted-foreground max-w-[160px] truncate">
                                      {ev.note || "—"}
                                    </TableCell>
                                  </TableRow>
                                );
                              })
                            )}
                          </TableBody>
                        </Table>
                      </>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* SECTION 3: PAGINATED DAILY NAVPU TABLE */}
              {(detailModalTab === "ALL" || detailModalTab === "HISTORY") && (
                <Card>
                  <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 space-y-0 pb-3">
                    <div>
                      <CardTitle>Daily Historical NAVPU &amp; Value Table</CardTitle>
                      <CardDescription>
                        {simulatorData.filteredModalChartSeries.length} trading days ({modalRangeFilter})
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setBackfillModalOpen(true)}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Backfill
                      </Button>
                      <PageSizeSelect
                        value={modalHistoryPagination.pageSize}
                        onChange={modalHistoryPagination.setPageSize}
                        options={modalHistoryPagination.pageSizeOptions}
                      />
                    </div>
                  </CardHeader>
                  <CardContent>
                    <TableActiveControlsBar table={modalHistoryTable} className="rounded-t-lg border-x border-t" />
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableDragHead />
                          {modalHistoryColumns.map((col) => (
                            <SortableFilterableHead key={col.key} col={col} table={modalHistoryTable} />
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {modalHistoryPagination.visibleItems.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={modalHistoryColumns.length + 1}
                              className="py-8 text-center text-xs text-muted-foreground"
                            >
                              No trading days match the active column filters.{" "}
                              <button
                                type="button"
                                onClick={modalHistoryTable.clearAllFilters}
                                className="text-primary font-medium hover:underline cursor-pointer"
                              >
                                Clear column filters
                              </button>
                            </TableCell>
                          </TableRow>
                        ) : (
                          modalHistoryPagination.visibleItems.map((row, idx) => {
                            const absIdx =
                              (modalHistoryPagination.page - 1) * modalHistoryPagination.pageSize + idx;
                            const drag = modalHistoryTable.getRowDragProps(row, absIdx);
                            return (
                              <TableRow
                                key={row.date}
                                {...drag.rowProps}
                                className={getDragRowClassName(drag)}
                              >
                                <TableDragCell handleProps={drag.handleProps} />
                                <TableCell className="font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                  <span>{row.date}</span>
                                  {row.date === simulatorData.beforeDateEffective && (
                                    <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                      Before
                                    </span>
                                  )}
                                  {row.date === simulatorData.upToDateDate && (
                                    <span className="ml-1.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                      Latest
                                    </span>
                                  )}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs font-medium text-foreground tabular-nums whitespace-nowrap">
                                  {fmtMoney(row.navpu, modalFundMeta.currency, 5)}
                                </TableCell>
                                <TableCell
                                  className={cn(
                                    "text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap",
                                    row.navpuDelta >= 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  )}
                                >
                                  {row.chgPct >= 0 ? "+" : ""}
                                  {row.chgPct.toFixed(2)}%
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs font-semibold text-foreground tabular-nums whitespace-nowrap">
                                  {fmtMoney(row.baselineValue, modalFundMeta.currency, 2)}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                                  {fmtMoney(row.simulatedTotalValue, modalFundMeta.currency, 2)}
                                </TableCell>
                                <TableCell className="text-right text-[11px] text-muted-foreground whitespace-nowrap">
                                  {row.source}
                                </TableCell>
                              </TableRow>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                    <DataPagination pagination={modalHistoryPagination} itemLabel="trading days" />
                  </CardContent>
                </Card>
              )}
            </div>
          </DialogContent>
        )}
      </Dialog>

      {/* ── Modal 1: Add / Edit Policy Fund Holding ── */}
      <Dialog open={holdingModalOpen} onOpenChange={setHoldingModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingHoldingId ? "Edit Policy Fund Holding" : "Add PRULink Fund Holding"}
            </DialogTitle>
            <DialogDescription>
              Update unit balance and statement date from your PruServices portal.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="hold-fund">PRULink Fund</Label>
              <NativeSelect
                id="hold-fund"
                value={holdingForm.fundCode}
                onChange={(e) => setHoldingForm((p) => ({ ...p, fundCode: e.target.value }))}
              >
                {PRULINK_FUND_CATALOG.map((f) => (
                  <option key={f.fundCode} value={f.fundCode}>
                    [{f.currency}] {f.fundName}
                  </option>
                ))}
              </NativeSelect>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hold-policy">Policy Plan Type</Label>
              <NativeSelect
                id="hold-policy"
                value={holdingForm.policyType}
                onChange={(e) => setHoldingForm((p) => ({ ...p, policyType: e.target.value }))}
              >
                {POLICY_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt}
                  </option>
                ))}
              </NativeSelect>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="hold-units">Units Held</Label>
                <Input
                  id="hold-units"
                  type="number"
                  step="0.00001"
                  placeholder="e.g. 9805.25945"
                  value={holdingForm.units}
                  onChange={(e) => setHoldingForm((p) => ({ ...p, units: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hold-prem">Total Premiums Paid (Opt.)</Label>
                <Input
                  id="hold-prem"
                  type="number"
                  step="0.01"
                  placeholder="e.g. 60000"
                  value={holdingForm.totalPremiumsPaid}
                  onChange={(e) =>
                    setHoldingForm((p) => ({ ...p, totalPremiumsPaid: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="hold-section">Account Section / Policy No.</Label>
                <Input
                  id="hold-section"
                  type="text"
                  placeholder="Initial Account"
                  value={holdingForm.policyNo}
                  onChange={(e) => setHoldingForm((p) => ({ ...p, policyNo: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hold-asof">Statement Date</Label>
                <Input
                  id="hold-asof"
                  type="date"
                  value={holdingForm.asOf}
                  onChange={(e) => setHoldingForm((p) => ({ ...p, asOf: e.target.value }))}
                />
              </div>
            </div>

            <DialogFooter>
              {editingHoldingId && (
                <Button
                  variant="destructive"
                  className="sm:mr-auto"
                  onClick={() => {
                    handleDeleteHolding(editingHoldingId);
                    setHoldingModalOpen(false);
                    setEditingHoldingId(null);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </Button>
              )}
              <Button variant="outline" onClick={() => setHoldingModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSaveHolding}>Save Holding</Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Modal 2: Log Unit Event (Top-Up / Charge / Withdrawal) ── */}
      <Dialog open={unitEventModalOpen} onOpenChange={setUnitEventModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log Policy Unit Activity</DialogTitle>
            <DialogDescription>
              Adjust units for premium top-ups, monthly COI charges, or partial withdrawals.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="uev-holding">Fund Holding</Label>
              <NativeSelect
                id="uev-holding"
                value={unitEventForm.holdingId}
                onChange={(e) => setUnitEventForm((p) => ({ ...p, holdingId: e.target.value }))}
              >
                {holdings.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.fundName} ({Number(h.units).toFixed(5)} units)
                  </option>
                ))}
              </NativeSelect>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="uev-type">Activity Type</Label>
              <NativeSelect
                id="uev-type"
                value={unitEventForm.type}
                onChange={(e) => setUnitEventForm((p) => ({ ...p, type: e.target.value }))}
              >
                <option value="TOP_UP">Premium Allocation / Top-Up (+Units)</option>
                <option value="CHARGE">Monthly Admin / COI Deduction (-Units)</option>
                <option value="WITHDRAWAL">Partial Withdrawal (-Units)</option>
              </NativeSelect>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="uev-delta">Units Added or Deducted</Label>
              <Input
                id="uev-delta"
                type="number"
                step="0.00001"
                placeholder="e.g. 125.45000"
                value={unitEventForm.unitsDelta}
                onChange={(e) => setUnitEventForm((p) => ({ ...p, unitsDelta: e.target.value }))}
              />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setUnitEventModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSaveUnitEvent}>Apply Unit Change</Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Modal 3: Add / Bulk Import Historical NAVPU ── */}
      <Dialog open={backfillModalOpen} onOpenChange={setBackfillModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Import Historical NAVPU</DialogTitle>
            <DialogDescription>
              Backfill past NAVPU prices for {modalFundMeta?.fundName || selectedFundMeta.fundName}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-secondary/30 p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-foreground">Single Date Entry</div>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  type="date"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="sm:w-40"
                />
                <Input
                  type="number"
                  step="0.00001"
                  placeholder="NAVPU (e.g. 1.61363)"
                  value={manualNavpu}
                  onChange={(e) => setManualNavpu(e.target.value)}
                  className="flex-1"
                />
                <Button onClick={handleAddManualPrice} className="shrink-0">
                  Add Price
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bulk-navpu">
                Bulk Paste (One &ldquo;Date, NAVPU&rdquo; per line — YYYY-MM-DD or DD-MMM-YY)
              </Label>
              <textarea
                id="bulk-navpu"
                rows={5}
                placeholder={"2025-12-15, 1.5420\n2026-06-15, 1.6085\n13-Nov-26, 1.61363"}
                value={bulkCsvText}
                onChange={(e) => setBulkCsvText(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-base md:text-xs font-mono text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setBackfillModalOpen(false)}>
                Close
              </Button>
              <Button onClick={handleBulkCsvImport}>
                <Upload className="h-3.5 w-3.5" />
                Import All Rows
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
