import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Download,
  FileCode2,
  History,
  Lock,
  RefreshCw,
  RotateCcw,
  ScanSearch,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import { usePaginatedList } from "@/hooks/usePaginatedList";
import { DataPagination, PageSizeSelect } from "@/components/ui/data-pagination";
import { KpiCard } from "@/components/tremor/AnalyticsKit";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
} from "@/components/ui/primitives";

const SEV_META = {
  CRITICAL: {
    label: "CRITICAL",
    badge: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    bar: "bg-rose-500",
  },
  HIGH: {
    label: "HIGH",
    badge: "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
    bar: "bg-orange-500",
  },
  MEDIUM: {
    label: "MEDIUM",
    badge: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    bar: "bg-amber-500",
  },
  LOW: {
    label: "LOW",
    badge: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    bar: "bg-sky-500",
  },
  INFO: {
    label: "INFO",
    badge: "border-border bg-secondary text-muted-foreground",
    bar: "bg-slate-400",
  },
};

const STATUS_META = {
  PENDING_REVIEW: {
    label: "Awaiting Approval",
    badge: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  APPROVED_QUEUED: {
    label: "Approved & Queued",
    badge: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  FIXED_VERIFIED: {
    label: "Verified & Fixed",
    badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  ROLLED_BACK: {
    label: "Rolled Back",
    badge: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
  IGNORED: {
    label: "Ignored",
    badge: "border-border bg-secondary text-muted-foreground",
  },
};

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Real-time hook connecting App.jsx to the local Code Sentinel WebSocket daemon
 * and Supabase cloud API with direct-daemon queue support so approval and history
 * work seamlessly on both localhost and Vercel deployments.
 */
export function useCodeSentinelLive({ budgetData, setBudgetData, session, canWrite, isAdmin }) {
  const fallback = budgetData?.codeSentinel || {};
  const [daemonOnline, setDaemonOnline] = useState(false);
  const [daemonMode, setDaemonMode] = useState("checking"); // "local-ws" | "cloud-direct" | "offline-snapshot"
  const [scanning, setScanning] = useState(false);
  const [summary, setSummary] = useState(() => fallback.summary || null);
  const [findings, setFindings] = useState(() => (Array.isArray(fallback.findings) ? fallback.findings : []));
  const [logs, setLogs] = useState(() => (Array.isArray(fallback.logs) ? fallback.logs : []));
  const [liveToast, setLiveToast] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [lastError, setLastError] = useState(null);
  const wsRef = useRef(null);

  const persistSnapshot = useCallback(
    (nextSummary, nextFindings, nextLogs) => {
      if (!canWrite || typeof setBudgetData !== "function") return;
      setBudgetData((prev) => ({
        ...(prev || {}),
        codeSentinel: {
          summary: nextSummary || prev?.codeSentinel?.summary || null,
          findings: Array.isArray(nextFindings) ? nextFindings.slice(0, 100) : prev?.codeSentinel?.findings || [],
          logs: Array.isArray(nextLogs) ? nextLogs.slice(0, 250) : prev?.codeSentinel?.logs || [],
          syncedAt: new Date().toISOString(),
        },
      }));
    },
    [canWrite, setBudgetData]
  );

  const fetchFromDaemon = useCallback(async () => {
    try {
      const [fRes, lRes] = await Promise.all([
        fetch("/sentinel-api/findings"),
        fetch("/sentinel-api/logs"),
      ]);
      if (!fRes.ok) throw new Error("Daemon unavailable");
      const fJson = await fRes.json();
      const lJson = lRes.ok ? await lRes.json() : { logs: [] };
      setDaemonOnline(true);
      setDaemonMode("local-ws");
      setSummary(fJson.summary || null);
      setFindings(Array.isArray(fJson.findings) ? fJson.findings : []);
      setLogs(Array.isArray(lJson.logs) ? lJson.logs : []);
      setLastError(null);
      persistSnapshot(fJson.summary, fJson.findings, lJson.logs);
      return true;
    } catch {
      if (session?.access_token) {
        try {
          const res = await fetch("/api/admin/code-sentinel", {
            headers: { Authorization: `Bearer ${session.access_token}` },
          });
          if (res.ok) {
            const data = await res.json();
            const sum = data.summary || {};
            const lastBeat = sum.daemonStatus?.lastHeartbeatAt;
            const isFresh = lastBeat && Date.now() - new Date(lastBeat).getTime() < 45000;
            setDaemonOnline(Boolean(isFresh));
            setDaemonMode(isFresh ? "cloud-direct" : "offline-snapshot");
            if (Array.isArray(data.findings)) setFindings(data.findings);
            if (Array.isArray(data.logs)) setLogs(data.logs);
            if (data.summary) setSummary(data.summary);
            setLastError(null);
            persistSnapshot(data.summary, data.findings, data.logs);
            return true;
          }
        } catch {
          // Offline / local storage mode
        }
      }
      setDaemonOnline(false);
      setDaemonMode("offline-snapshot");
      return false;
    }
  }, [persistSnapshot, session?.access_token]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchFromDaemon();

    let cancelled = false;
    let reconnectTimer = null;

    const connectWs = () => {
      if (cancelled || typeof window === "undefined") return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${proto}//${window.location.host}/sentinel-ws`;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          setDaemonOnline(true);
          setDaemonMode("local-ws");
          setLastError(null);
        };

        ws.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data);
            const { event, payload } = msg;
            if (event === "CONNECTED") {
              setDaemonOnline(true);
              setDaemonMode("local-ws");
              if (payload?.summary) setSummary(payload.summary);
              if (Array.isArray(payload?.findings)) setFindings(payload.findings);
              if (Array.isArray(payload?.logs)) setLogs(payload.logs);
            } else if (event === "SCAN_STARTED") {
              setScanning(true);
            } else if (event === "SCAN_COMPLETE") {
              setScanning(false);
              if (payload?.summary) setSummary(payload.summary);
              if (Array.isArray(payload?.findings)) setFindings(payload.findings);
            } else if (event === "STATUS_UPDATE") {
              if (payload?.summary) setSummary(payload.summary);
            } else if (event === "LOG_APPENDED" && payload) {
              setLogs((prev) => [payload, ...prev].slice(0, 500));
            } else if (event === "FINDING_DETECTED") {
              if (payload?.summary) setSummary(payload.summary);
              const list = payload?.newFindings || [];
              if (list.length > 0) {
                const top = list[0];
                setLiveToast({
                  id: `${Date.now()}`,
                  severity: top.severity,
                  title: `${list.length} Code Finding${list.length > 1 ? "s" : ""} — Awaiting Approval`,
                  message: `${top.ruleId}: ${top.title} (${top.filePath}:${top.lineStart})`,
                  findingId: top.id,
                });
              }
            } else if (event === "FIX_VERIFIED") {
              if (payload?.summary) setSummary(payload.summary);
              if (payload?.finding) {
                setFindings((prev) => prev.map((f) => (f.id === payload.finding.id ? payload.finding : f)));
                setLiveToast({
                  id: `${Date.now()}`,
                  severity: "INFO",
                  title: "Fix Verified & Applied",
                  message: `${payload.finding.filePath} passed Quality Gate.`,
                  findingId: payload.finding.id,
                });
              }
            } else if (event === "FIX_FAILED") {
              if (payload?.summary) setSummary(payload.summary);
              if (payload?.finding) {
                setFindings((prev) => prev.map((f) => (f.id === payload.finding.id ? payload.finding : f)));
              }
              setLiveToast({
                id: `${Date.now()}`,
                severity: "CRITICAL",
                title: "Fix Verification Failed — Rolled Back",
                message: payload?.error || "Patch was safely rolled back.",
              });
            }
          } catch {
            // Ignore malformed WS frame
          }
        };

        ws.onclose = () => {
          if (!cancelled) {
            reconnectTimer = setTimeout(connectWs, 6000);
          }
        };
        ws.onerror = () => {
          ws.close();
        };
      } catch {
        // Fallback to cloud sync polling
      }
    };

    connectWs();
    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [isAdmin, fetchFromDaemon]);

  const callDaemonPost = useCallback(
    async (endpoint, body = {}) => {
      setActionBusy(true);
      setLastError(null);
      try {
        if (daemonMode === "local-ws") {
          const res = await fetch(`/sentinel-api${endpoint}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...body,
              actor: session?.user?.email || "Admin",
            }),
          });
          const data = await res.json();
          if (!res.ok || data.ok === false) {
            throw new Error(data.error || `Request failed (${res.status})`);
          }
          if (data.summary) setSummary(data.summary);
          if (Array.isArray(data.findings)) setFindings(data.findings);
          if (data.finding) {
            setFindings((prev) => prev.map((f) => (f.id === data.finding.id ? data.finding : f)));
          }
          await fetchFromDaemon();
          return { ok: true, data };
        } else {
          const actionMap = {
            "/approve-fix": "approve",
            "/ignore": "ignore",
            "/reopen": "reopen",
            "/scan": "request_scan",
            "/policy": "policy",
            "/rollback": "rollback",
          };
          const action = actionMap[endpoint] || "sync";
          const res = await fetch("/api/admin/code-sentinel", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session?.access_token}`,
            },
            body: JSON.stringify({
              action,
              ...body,
              actor: session?.user?.email || "Admin",
            }),
          });
          const data = await res.json();
          if (!res.ok || data.ok === false) {
            throw new Error(data.error || `Request failed (${res.status})`);
          }
          if (data.finding) {
            setFindings((prev) => prev.map((f) => (f.id === data.finding.id ? data.finding : f)));
          }
          await fetchFromDaemon();
          return { ok: true, data };
        }
      } catch (err) {
        setLastError(err.message);
        return { ok: false, error: err.message };
      } finally {
        setActionBusy(false);
      }
    },
    [daemonMode, fetchFromDaemon, session?.access_token, session?.user?.email]
  );

  const pendingCount = useMemo(
    () => findings.filter((f) => f.status === "PENDING_REVIEW").length,
    [findings]
  );
  const approvedCount = useMemo(
    () => findings.filter((f) => f.status === "APPROVED_QUEUED").length,
    [findings]
  );

  return {
    daemonOnline,
    daemonMode,
    scanning,
    summary,
    findings,
    logs,
    pendingCount,
    approvedCount,
    liveToast,
    dismissToast: () => setLiveToast(null),
    actionBusy,
    lastError,
    refresh: fetchFromDaemon,
    runScan: (runNpmAudit = true) => callDaemonPost("/scan", { runNpmAudit }),
    approveFix: (id) => callDaemonPost("/approve-fix", { id }),
    ignoreFinding: (id, reason) => callDaemonPost("/ignore", { id, reason }),
    reopenFinding: (id) => callDaemonPost("/reopen", { id }),
    rollbackFix: (backupId, findingId) => callDaemonPost("/rollback", { backupId, findingId }),
    updatePolicy: (policyUpdates) => callDaemonPost("/policy", policyUpdates),
  };
}

/**
 * Floating real-time notification banner rendered in App.jsx when Code Sentinel detects issues.
 */
export function CodeSentinelNotificationBanner({ toast, onDismiss, onReview }) {
  if (!toast) return null;
  const sev = SEV_META[toast.severity] || SEV_META.INFO;
  return (
    <div
      role="alert"
      className="fixed bottom-5 right-5 z-[99980] w-[calc(100vw-2.5rem)] max-w-md rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-lg"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${sev.badge}`}>
          <ShieldAlert className="h-3.5 w-3.5" />
          Code Sentinel · {sev.label}
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={onDismiss} className="h-7 px-2 text-xs">
          Dismiss
        </Button>
      </div>
      <div className="text-sm font-semibold text-foreground">{toast.title}</div>
      <div className="mt-1 mb-3 text-xs leading-relaxed text-muted-foreground">{toast.message}</div>
      <Button type="button" size="sm" onClick={() => onReview(toast.findingId)} className="w-full sm:w-auto">
        <ScanSearch className="h-4 w-4" />
        Review &amp; Approve Fix
      </Button>
    </div>
  );
}

export default function CodeSentinelTab({
  sentinel,
  setBudgetData,
  canUpdate,
  setTab,
  onAppendSecurityLog,
  initialFindingId,
}) {
  const [subView, setSubView] = useState("dashboard"); // "dashboard" | "history" | "logs"
  const [sevFilter, setSevFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("PENDING_REVIEW");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFinding, setSelectedFinding] = useState(null);
  const [ignoreReason, setIgnoreReason] = useState("");
  const [selectedLog, setSelectedLog] = useState(null);
  const [logSevFilter, setLogSevFilter] = useState("ALL");
  const [logSearch, setLogSearch] = useState("");
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  const findings = sentinel?.findings || [];
  const logs = sentinel?.logs || [];
  const summary = sentinel?.summary || {
    score: 100,
    pendingReviewCount: 0,
    autoFixableCount: 0,
    fixedCount: 0,
    ignoredCount: 0,
    bySeverity: { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 },
    history: [],
    policy: { watchEnabled: true, autoFixMode: "review-first", notifyEmail: false },
  };

  useEffect(() => {
    if (!initialFindingId) return;
    const match = findings.find((f) => f.id === initialFindingId);
    if (match) {
      setSelectedFinding(match);
      setSubView("dashboard");
    }
  }, [initialFindingId, findings]);

  const filteredFindings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return findings.filter((f) => {
      if (sevFilter !== "ALL" && f.severity !== sevFilter) return false;
      if (statusFilter !== "ALL" && f.status !== statusFilter) return false;
      if (categoryFilter !== "ALL" && f.category !== categoryFilter) return false;
      if (q) {
        const hay = `${f.ruleId} ${f.title} ${f.filePath} ${f.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [findings, sevFilter, statusFilter, categoryFilter, searchQuery]);

  const verifiedFixedHistory = useMemo(
    () => findings.filter((f) => f.status === "FIXED_VERIFIED"),
    [findings]
  );

  const ignoredHistory = useMemo(
    () => findings.filter((f) => f.status === "IGNORED"),
    [findings]
  );

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (logSevFilter !== "ALL" && l.severity !== logSevFilter) return false;
      if (q) {
        const hay = `${l.eventType} ${l.target} ${l.actor} ${l.outcome} ${l.message}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, logSevFilter, logSearch]);

  const findingsPagination = usePaginatedList(filteredFindings, {
    defaultPageSize: 10,
    resetKey: `${statusFilter}|${sevFilter}|${categoryFilter}|${searchQuery}`,
  });

  const logsPagination = usePaginatedList(filteredLogs, {
    defaultPageSize: 10,
    resetKey: `${logSevFilter}|${logSearch}`,
  });

  const historyChartData = useMemo(() => {
    const pts = Array.isArray(summary.history) ? summary.history : [];
    return pts.slice(-12).map((p) => ({
      time: new Date(p.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      score: p.score,
      open: (p.critical || 0) + (p.high || 0) + (p.medium || 0) + (p.low || 0),
    }));
  }, [summary.history]);

  const handleApproveFix = async (finding) => {
    const res = await sentinel.approveFix(finding.id);
    if (res.ok) {
      const msg =
        res.data?.message ||
        (sentinel.daemonMode === "cloud-direct"
          ? "Fix approved! Queued for Direct Daemon on your PC to apply and verify."
          : `Fixed and verified ${finding.filePath}.`);
      setFeedbackBanner({ type: "success", text: msg });
      if (onAppendSecurityLog) {
        onAppendSecurityLog(`Code Sentinel approved fix for ${finding.ruleId} in ${finding.filePath}.`, "INFO");
      }
      setSelectedFinding(res.data?.finding || null);
    } else {
      setFeedbackBanner({ type: "error", text: res.error || "Approval failed." });
    }
  };

  const handleIgnore = async (finding) => {
    const res = await sentinel.ignoreFinding(finding.id, ignoreReason || "Reviewed and accepted by administrator");
    if (res.ok) {
      setFeedbackBanner({ type: "info", text: `Marked ${finding.ruleId} as Ignored.` });
      setIgnoreReason("");
      setSelectedFinding(null);
    } else {
      setFeedbackBanner({ type: "error", text: res.error });
    }
  };

  const handleRollback = async (finding) => {
    if (!finding.backupId) return;
    const res = await sentinel.rollbackFix(finding.backupId, finding.id);
    if (res.ok) {
      setFeedbackBanner({ type: "info", text: `Rolled back patch using backup ${finding.backupId}.` });
      setSelectedFinding(null);
    } else {
      setFeedbackBanner({ type: "error", text: res.error });
    }
  };

  const handleEscalateToPullboard = (finding) => {
    if (typeof setBudgetData !== "function") return;
    setBudgetData((prev) => {
      const pb = prev?.pullboardData || { tasks: [], shouts: [] };
      const existingShouts = Array.isArray(pb.shouts) ? pb.shouts : [];
      const newShout = {
        id: `shout_cs_${Date.now()}`,
        type: "ESCALATION",
        status: "OPEN",
        author: "Code Sentinel Agent",
        specId: "SPEC-02",
        message: `[${finding.severity}] ${finding.ruleId} in ${finding.filePath}:${finding.lineStart} — ${finding.title}`,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        pullboardData: { ...pb, shouts: [newShout, ...existingShouts] },
      };
    });
    setFeedbackBanner({ type: "info", text: `Escalated ${finding.ruleId} to Pullboard Shouts.` });
    if (setTab) setTab("pullboard");
  };

  const handleExportHistory = (format) => {
    const stamp = new Date().toISOString().slice(0, 10);
    const dataToExport = {
      summary,
      verifiedFixes: verifiedFixedHistory,
      scanHistory: summary.history,
      ignoredExceptions: ignoredHistory,
      auditLogs: logs,
    };
    if (format === "json") {
      downloadFile(`code-sentinel-history-${stamp}.json`, JSON.stringify(dataToExport, null, 2), "application/json");
      return;
    }
    const header = ["Timestamp", "RuleID", "Title", "Severity", "FilePath", "Status", "ApprovedBy", "VerifiedAt"];
    const rows = findings.map((f) =>
      [
        f.detectedAt,
        f.ruleId,
        f.title,
        f.severity,
        f.filePath,
        f.status,
        f.approvedBy || "",
        f.fixedAt || "",
      ]
        .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
        .join(",")
    );
    downloadFile(`code-sentinel-history-${stamp}.csv`, [header.join(","), ...rows].join("\n"), "text/csv");
  };

  const scoreToneClass =
    summary.score >= 85
      ? "text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
      : summary.score >= 65
        ? "text-amber-600 dark:text-amber-400 border-amber-500/30 bg-amber-500/10"
        : "text-rose-600 dark:text-rose-400 border-rose-500/30 bg-rose-500/10";

  const daemonBadge = useMemo(() => {
    if (sentinel?.daemonMode === "local-ws") {
      return {
        text: "Local Daemon Live",
        cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      };
    }
    if (sentinel?.daemonMode === "cloud-direct") {
      return {
        text: "Direct Cloud Sync Active",
        cls: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
      };
    }
    return {
      text: "Cloud Snapshot Mode",
      cls: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    };
  }, [sentinel?.daemonMode]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div
              className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl border font-mono ${scoreToneClass}`}
            >
              <span className="text-2xl font-bold leading-none tabular-nums">{summary.score}</span>
              <span className="mt-1 text-[10px] font-medium text-muted-foreground">/ 100</span>
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                  <Shield className="h-5 w-5 text-primary" />
                  Code Sentinel Security Agent
                </h2>
                <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${daemonBadge.cls}`}>
                  {sentinel?.scanning ? "Scanning repository..." : daemonBadge.text}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Strict <strong className="font-semibold text-foreground">Approve-First</strong> security gate: all findings require human review before applying verified patches and Quality Gate builds.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              disabled={sentinel?.actionBusy || sentinel?.scanning}
              onClick={() => sentinel.runScan(true)}
              className="min-h-[40px]"
            >
              <ScanSearch className="h-4 w-4" />
              {sentinel?.scanning ? "Scanning..." : "Run Full Scan"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => sentinel.refresh()}
              className="min-h-[40px]"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh Sync
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Sub-Navigation Tabs */}
      <Tabs value={subView} onValueChange={setSubView} className="w-full">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 bg-secondary/60 p-1">
          <TabsTrigger value="dashboard" className="min-h-[38px] gap-1.5 text-xs sm:text-sm">
            <ShieldAlert className="h-3.5 w-3.5" />
            Review Queue ({summary.pendingReviewCount || 0})
          </TabsTrigger>
          <TabsTrigger value="history" className="min-h-[38px] gap-1.5 text-xs sm:text-sm">
            <History className="h-3.5 w-3.5" />
            Verified Fixes ({verifiedFixedHistory.length})
          </TabsTrigger>
          <TabsTrigger value="logs" className="min-h-[38px] gap-1.5 text-xs sm:text-sm">
            <Terminal className="h-3.5 w-3.5" />
            Activity Logs ({logs.length})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Feedback Banner */}
      {(feedbackBanner || sentinel?.lastError) && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm font-medium ${
            (feedbackBanner?.type || "error") === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : feedbackBanner?.type === "info"
                ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          <span>{feedbackBanner?.text || sentinel?.lastError}</span>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => setFeedbackBanner(null)}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* 1. DASHBOARD & REVIEW QUEUE */}
      {subView === "dashboard" && (
        <div className="space-y-5">
          {/* Review-First Guarantee Notice */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/50 px-4 py-3">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <div className="text-sm font-semibold text-foreground">
                  Human Review &amp; Approval Required Before Any Code Changes
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  Every security issue, dependency CVE, or Doctrine finding stays paused until you inspect the root cause, review the diff, and approve.
                </div>
              </div>
            </div>
            <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              Mode: Review-First
            </span>
          </div>

          {/* Severity KPI Row */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <KpiCard title="Critical" value={String(summary.bySeverity?.CRITICAL || 0)} tone="negative" />
            <KpiCard title="High" value={String(summary.bySeverity?.HIGH || 0)} tone="warning" />
            <KpiCard title="Medium" value={String(summary.bySeverity?.MEDIUM || 0)} tone="warning" />
            <KpiCard title="Low" value={String(summary.bySeverity?.LOW || 0)} tone="neutral" />
            <KpiCard title="Verified Fixed" value={String(summary.fixedCount || 0)} tone="positive" />
          </div>

          {/* Findings Review Queue */}
          <Card>
            <CardHeader className="border-b border-border pb-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[210px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="Search file path, rule ID, or vulnerability title..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-10 pl-9 text-base sm:text-sm"
                  />
                </div>
                <NativeSelect
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-10 w-auto min-w-[160px] text-base sm:text-sm"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="PENDING_REVIEW">Awaiting Approval ({summary.pendingReviewCount || 0})</option>
                  <option value="APPROVED_QUEUED">Approved &amp; Queued ({sentinel.approvedCount || 0})</option>
                  <option value="FIXED_VERIFIED">Verified &amp; Fixed ({summary.fixedCount || 0})</option>
                  <option value="ROLLED_BACK">Rolled Back</option>
                  <option value="IGNORED">Ignored</option>
                </NativeSelect>
                <NativeSelect
                  value={sevFilter}
                  onChange={(e) => setSevFilter(e.target.value)}
                  className="h-10 w-auto min-w-[130px] text-base sm:text-sm"
                >
                  <option value="ALL">All Severities</option>
                  <option value="CRITICAL">Critical</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </NativeSelect>
                <NativeSelect
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-10 w-auto min-w-[135px] text-base sm:text-sm"
                >
                  <option value="ALL">All Engines</option>
                  <option value="SAST">SAST (Code)</option>
                  <option value="SCA">SCA (Dependencies)</option>
                  <option value="SECRETS">Secrets</option>
                  <option value="DOCTRINE">Doctrine &amp; UX</option>
                </NativeSelect>
                <PageSizeSelect
                  value={findingsPagination.pageSize}
                  onChange={findingsPagination.setPageSize}
                  options={findingsPagination.pageSizeOptions}
                />
              </div>
            </CardHeader>

            <CardContent className="p-4">
              {filteredFindings.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center text-muted-foreground">
                  <ShieldCheck className="mb-2 h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                  <p className="text-sm font-medium text-foreground">No findings match the current filter.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {findingsPagination.visibleItems.map((f) => {
                    const sev = SEV_META[f.severity] || SEV_META.MEDIUM;
                    const st = STATUS_META[f.status] || STATUS_META.PENDING_REVIEW;
                    return (
                      <div
                        key={f.id}
                        className="relative overflow-hidden rounded-lg border border-border bg-secondary/30 p-4 pl-5"
                      >
                        <div className={`absolute inset-y-0 left-0 w-1 ${sev.bar}`} />
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${sev.badge}`}>
                                {sev.label}
                              </span>
                              <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${st.badge}`}>
                                {st.label}
                              </span>
                              <span className="font-mono text-xs text-muted-foreground">
                                {f.ruleId} · {f.category}
                              </span>
                              {f.autoFixable && (
                                <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                  Auto-Fix Ready
                                </span>
                              )}
                            </div>
                            <div className="text-sm font-semibold text-foreground">{f.title}</div>
                            <div className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                              <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                {f.filePath}:{f.lineStart}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Button type="button" variant="outline" size="sm" onClick={() => setSelectedFinding(f)}>
                              <ScanSearch className="h-3.5 w-3.5" />
                              Review &amp; Fix Guide
                            </Button>
                            {f.status === "PENDING_REVIEW" && f.autoFixable && (
                              <Button
                                type="button"
                                size="sm"
                                disabled={sentinel?.actionBusy || !canUpdate}
                                onClick={() => setSelectedFinding(f)}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Review &amp; Approve
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <DataPagination pagination={findingsPagination} itemLabel="findings" />
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* 2. HISTORICAL AUDITS & VERIFIED FIXES */}
      {subView === "history" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard title="Verified Fixes" value={String(verifiedFixedHistory.length)} tone="positive" />
            <KpiCard title="Historical Scans" value={String((summary.history || []).length)} tone="neutral" />
            <KpiCard
              title="Active Posture Score"
              value={`${summary.score}/100`}
              tone={summary.score >= 85 ? "positive" : summary.score >= 65 ? "warning" : "negative"}
            />
            <KpiCard title="Ignored Exceptions" value={String(ignoredHistory.length)} tone="neutral" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Historical Posture Score &amp; Open Issues Trend</CardTitle>
                <CardDescription>Last 12 recorded scan checkpoints</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={
                        historyChartData.length
                          ? historyChartData
                          : [{ time: "Now", score: summary.score, open: 0 }]
                      }
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="time" stroke="var(--muted-foreground)" fontSize={11} />
                      <YAxis domain={[0, 100]} stroke="var(--muted-foreground)" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--popover)",
                          border: "1px solid var(--border)",
                          borderRadius: 8,
                          color: "var(--popover-foreground)",
                          fontSize: 12,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="score"
                        stroke="var(--chart-2)"
                        fill="var(--chart-2)"
                        fillOpacity={0.14}
                        strokeWidth={2}
                        name="Score"
                      />
                      <Area
                        type="monotone"
                        dataKey="open"
                        stroke="var(--chart-4)"
                        fill="var(--chart-4)"
                        fillOpacity={0.14}
                        strokeWidth={1.5}
                        name="Open Issues"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                <div>
                  <CardTitle className="text-sm">Recent Scan Sessions</CardTitle>
                  <CardDescription>Export full audit snapshot</CardDescription>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button type="button" variant="outline" size="sm" onClick={() => handleExportHistory("csv")}>
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => handleExportHistory("json")}>
                    <Download className="h-3.5 w-3.5" />
                    JSON
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="max-h-56 overflow-y-auto">
                  {(summary.history || []).length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                      No scan sessions recorded yet.
                    </div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-secondary/40 hover:bg-secondary/40">
                          <TableHead className="text-xs">Time</TableHead>
                          <TableHead className="text-xs">Score</TableHead>
                          <TableHead className="text-xs">Crit/High</TableHead>
                          <TableHead className="text-xs">Fixed</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(summary.history || []).slice(-8).reverse().map((h, i) => (
                          <TableRow key={i}>
                            <TableCell className="font-mono text-xs text-muted-foreground">
                              {new Date(h.timestamp).toLocaleTimeString()}
                            </TableCell>
                            <TableCell
                              className={`font-mono text-xs font-semibold ${
                                h.score >= 85
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-amber-600 dark:text-amber-400"
                              }`}
                            >
                              {h.score}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-rose-600 dark:text-rose-400">
                              {(h.critical || 0) + (h.high || 0)}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                              {h.fixed || 0}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Verified Fixes Log */}
          <Card>
            <CardHeader className="border-b border-border pb-4">
              <CardTitle className="text-base">
                Approved &amp; Verified Fixes Log ({verifiedFixedHistory.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              {verifiedFixedHistory.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No verified fixes recorded yet. When you approve an issue, Code Sentinel applies the patch, passes Quality Gate verification, and logs the record here.
                </div>
              ) : (
                <div className="space-y-3">
                  {verifiedFixedHistory.map((f) => (
                    <div
                      key={f.id}
                      className="flex flex-col gap-3 rounded-lg border border-emerald-500/30 bg-secondary/30 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            Verified &amp; Fixed
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {f.ruleId} · {f.filePath}:{f.lineStart}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            Approved by <strong className="text-foreground">{f.approvedBy || f.fixedBy || "Admin"}</strong>
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-foreground">{f.title}</div>
                        <div className="text-xs text-muted-foreground">
                          Fixed At: {f.fixedAt ? new Date(f.fixedAt).toLocaleString() : "Recently"} · Quality Gate: <strong>Passed</strong> · Backup:{" "}
                          <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                            {f.backupId || "bak_snapshot"}
                          </code>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button type="button" variant="outline" size="sm" onClick={() => setSelectedFinding(f)}>
                          View Diff Snapshot
                        </Button>
                        {f.backupId && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={sentinel?.actionBusy || !canUpdate}
                            onClick={() => handleRollback(f)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Rollback Patch
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Ignored Exceptions */}
          {ignoredHistory.length > 0 && (
            <Card>
              <CardHeader className="border-b border-border pb-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  Historical Exceptions ({ignoredHistory.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 p-4">
                {ignoredHistory.map((f) => (
                  <div
                    key={f.id}
                    className="flex flex-col gap-3 rounded-lg border border-border bg-secondary/30 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="text-sm font-semibold text-foreground">
                        {f.ruleId} — {f.title} ({f.filePath}:{f.lineStart})
                      </div>
                      <div className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">
                        Reason: &ldquo;{f.ignoredReason || "Accepted by admin"}&rdquo; · Ignored by {f.ignoredBy || "Admin"}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={sentinel?.actionBusy || !canUpdate}
                      onClick={() => sentinel.reopenFinding(f.id)}
                    >
                      Re-Open for Review
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* 3. REAL-TIME ACTIVITY LOGS */}
      {subView === "logs" && (
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-border pb-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="Filter logs by event type, file, or message..."
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    className="h-10 pl-9 text-base sm:text-sm"
                  />
                </div>
                <NativeSelect
                  value={logSevFilter}
                  onChange={(e) => setLogSevFilter(e.target.value)}
                  className="h-10 w-auto min-w-[135px] text-base sm:text-sm"
                >
                  <option value="ALL">All Severities</option>
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="LOW">LOW</option>
                  <option value="INFO">INFO</option>
                </NativeSelect>
                <PageSizeSelect
                  value={logsPagination.pageSize}
                  onChange={logsPagination.setPageSize}
                  options={logsPagination.pageSizeOptions}
                />
              </div>

              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => handleExportHistory("csv")}>
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => handleExportHistory("json")}>
                  <Download className="h-3.5 w-3.5" />
                  Export JSON
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {filteredLogs.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                No audit logs recorded yet. Start <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">npm run sentinel:watch</code> or click &ldquo;Run Full Scan&rdquo;.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-secondary/40 hover:bg-secondary/40">
                        <TableHead>Timestamp</TableHead>
                        <TableHead>Event</TableHead>
                        <TableHead>Severity</TableHead>
                        <TableHead>Target</TableHead>
                        <TableHead>Actor</TableHead>
                        <TableHead>Message</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {logsPagination.visibleItems.map((log) => {
                        const sev = SEV_META[log.severity] || SEV_META.INFO;
                        return (
                          <TableRow
                            key={log.id}
                            onClick={() => setSelectedLog(log)}
                            className="cursor-pointer"
                          >
                            <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                              {new Date(log.timestamp).toLocaleString()}
                            </TableCell>
                            <TableCell className="font-mono text-xs font-medium text-primary">
                              {log.eventType}
                            </TableCell>
                            <TableCell>
                              <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${sev.badge}`}>
                                {sev.label}
                              </span>
                            </TableCell>
                            <TableCell className="font-mono text-xs text-foreground">{log.target}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">{log.actor}</TableCell>
                            <TableCell className="text-xs text-foreground">{log.message}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                <div className="border-t border-border px-4 py-3">
                  <DataPagination pagination={logsPagination} itemLabel="audit logs" />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* REVIEW & "HOW TO FIX" DIALOG */}
      <Dialog open={Boolean(selectedFinding)} onOpenChange={(open) => !open && setSelectedFinding(null)}>
        {selectedFinding && (
          <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
            <DialogHeader>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                    (STATUS_META[selectedFinding.status] || STATUS_META.PENDING_REVIEW).badge
                  }`}
                >
                  {(STATUS_META[selectedFinding.status] || STATUS_META.PENDING_REVIEW).label}
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {selectedFinding.ruleId} · {selectedFinding.cwe}
                </span>
              </div>
              <DialogTitle className="text-lg">{selectedFinding.title}</DialogTitle>
              <DialogDescription className="font-mono text-xs">
                {selectedFinding.filePath}:{selectedFinding.lineStart}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <strong>Approval Checkpoint:</strong> Code Sentinel never alters code without your approval. Review the root cause, remediation steps, and diff below before executing.
                </span>
              </div>

              <div className="rounded-lg border border-border bg-secondary/40 p-3.5">
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  1. Root Cause
                </div>
                <p className="text-sm leading-relaxed text-foreground">{selectedFinding.description}</p>
              </div>

              <div className="rounded-lg border border-border bg-secondary/40 p-3.5">
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  2. Step-by-Step Remediation
                </div>
                <ol className="list-decimal space-y-1 pl-5 text-sm leading-relaxed text-foreground">
                  {(selectedFinding.howToFix || []).map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              </div>

              {selectedFinding.snippet && (
                <div>
                  <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    3. Current Code Snippet
                  </div>
                  <pre className="m-0 overflow-x-auto rounded-lg border border-border bg-muted/60 p-3 font-mono text-xs text-foreground">
                    {selectedFinding.snippet}
                  </pre>
                </div>
              )}

              {selectedFinding.diff && (
                <div>
                  <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                    4. Proposed Auto-Fix Unified Diff
                  </div>
                  <pre className="m-0 overflow-x-auto rounded-lg border border-border bg-muted/60 p-3 font-mono text-xs leading-relaxed">
                    {selectedFinding.diff.split("\n").map((line, i) => (
                      <div
                        key={i}
                        className={
                          line.startsWith("+") && !line.startsWith("+++")
                            ? "bg-emerald-500/15 px-1 text-emerald-700 dark:text-emerald-300"
                            : line.startsWith("-") && !line.startsWith("---")
                              ? "bg-rose-500/15 px-1 text-rose-700 dark:text-rose-300"
                              : "px-1 text-foreground"
                        }
                      >
                        {line}
                      </div>
                    ))}
                  </pre>
                </div>
              )}

              {selectedFinding.status === "APPROVED_QUEUED" && (
                <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-800 dark:text-sky-200">
                  <strong>Fix Approved:</strong> Approved by {selectedFinding.approvedBy || "Admin"}. The Direct Daemon on your developer PC will apply and verify the patch via <code className="font-mono">scripts/pre-deploy-check.js</code>.
                </div>
              )}

              {selectedFinding.status === "FIXED_VERIFIED" && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                  <strong>Verified &amp; Fixed:</strong> Verified on disk. Backup snapshot:{" "}
                  <code className="font-mono">{selectedFinding.backupId || "snapshot"}</code>.
                </div>
              )}

              {selectedFinding.lastFixError && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                  Last fix attempt failed Quality Gate and was rolled back: {selectedFinding.lastFixError}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-2">
                  {selectedFinding.autoFixable && selectedFinding.status === "PENDING_REVIEW" && (
                    <Button
                      type="button"
                      disabled={sentinel?.actionBusy || !canUpdate}
                      onClick={() => handleApproveFix(selectedFinding)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {sentinel?.actionBusy ? "Processing Approval..." : "Approve & Execute Fix"}
                    </Button>
                  )}
                  {selectedFinding.backupId && selectedFinding.status === "FIXED_VERIFIED" && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={sentinel?.actionBusy || !canUpdate}
                      onClick={() => handleRollback(selectedFinding)}
                    >
                      <RotateCcw className="h-4 w-4" />
                      Rollback Patch
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleEscalateToPullboard(selectedFinding)}
                  >
                    <ClipboardList className="h-4 w-4" />
                    Escalate to Pullboard
                  </Button>
                </div>

                {selectedFinding.status === "PENDING_REVIEW" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="text"
                      placeholder="Reason to ignore..."
                      value={ignoreReason}
                      onChange={(e) => setIgnoreReason(e.target.value)}
                      className="h-9 w-44 text-base sm:text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={sentinel?.actionBusy || !canUpdate}
                      onClick={() => handleIgnore(selectedFinding)}
                    >
                      Ignore
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={sentinel?.actionBusy || !canUpdate}
                    onClick={() =>
                      sentinel.reopenFinding(selectedFinding.id).then(() => setSelectedFinding(null))
                    }
                  >
                    Re-Open Finding
                  </Button>
                )}
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>

      {/* LOG DETAIL DIALOG */}
      <Dialog open={Boolean(selectedLog)} onOpenChange={(open) => !open && setSelectedLog(null)}>
        {selectedLog && (
          <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Audit Log Payload</DialogTitle>
              <DialogDescription className="font-mono text-xs">
                {selectedLog.eventType} · {new Date(selectedLog.timestamp).toLocaleString()}
              </DialogDescription>
            </DialogHeader>
            <pre className="m-0 overflow-x-auto rounded-lg border border-border bg-muted/60 p-4 font-mono text-xs text-foreground">
              {JSON.stringify(selectedLog, null, 2)}
            </pre>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
