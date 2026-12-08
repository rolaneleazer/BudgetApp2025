import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  Check,
  Copy,
  Database,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { usePaginatedList } from "@/hooks/usePaginatedList";
import { DataPagination, PageSizeSelect } from "@/components/ui/data-pagination";
import { KpiCard } from "@/components/tremor/AnalyticsKit";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/primitives";

const CATEGORIES = ["All", "Supabase", "Vercel", "SMTP Email", "MCP & OAuth", "Admin & Access"];
const PROVIDERS = ["Supabase", "Vercel", "SMTP Email", "MCP & OAuth", "Other"];
const ENVIRONMENTS = ["Production", "Preview", "Local"];

const DEFAULT_NOTES = [
  {
    id: "note-supabase-core",
    provider: "Supabase",
    projectName: "Budget App Core Database & Auth",
    environment: "Production",
    dashboardUrl: "https://supabase.com/dashboard",
    rotationDueDate: "",
    notes: "Manage VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in AI Studio Secrets or Vercel Env Vars.",
    updatedAt: "2026-12-07T00:00:00.000Z",
  },
  {
    id: "note-vercel-deploy",
    provider: "Vercel",
    projectName: "Budget App Production Deployment",
    environment: "Production",
    dashboardUrl: "https://vercel.com/dashboard",
    rotationDueDate: "",
    notes: "Sync Production and Preview environment variables and configure CRON_SECRET for scheduled report ticks.",
    updatedAt: "2026-12-07T00:00:00.000Z",
  },
  {
    id: "note-smtp-reports",
    provider: "SMTP Email",
    projectName: "Scheduled Financial Reports Relay",
    environment: "Production",
    dashboardUrl: "",
    rotationDueDate: "",
    notes: "Lark Suite SMTP relay (port 587 STARTTLS). Rotate app password periodically in Settings -> Secrets.",
    updatedAt: "2026-12-07T00:00:00.000Z",
  },
];

function isSafeHttpUrl(raw) {
  if (!raw || typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function looksLikeRawSecret(text) {
  if (!text || typeof text !== "string") return false;
  return /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}/i.test(text);
}

function getRotationMeta(dateStr) {
  if (!dateStr) return { label: "No reminder", tone: "text-muted-foreground" };
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return { label: dateStr, tone: "text-muted-foreground" };
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);

  if (diffDays < 0) {
    return { label: `Overdue by ${Math.abs(diffDays)}d (${dateStr})`, tone: "text-rose-600 dark:text-rose-400" };
  }
  if (diffDays === 0) {
    return { label: `Due today (${dateStr})`, tone: "text-amber-600 dark:text-amber-400" };
  }
  if (diffDays <= 14) {
    return { label: `Due in ${diffDays}d (${dateStr})`, tone: "text-amber-600 dark:text-amber-400" };
  }
  return { label: `Scheduled ${dateStr}`, tone: "text-emerald-600 dark:text-emerald-400" };
}

function formatTimestamp(iso) {
  if (!iso) return "Not checked yet";
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

const EMPTY_FORM = {
  id: null,
  provider: "Supabase",
  projectName: "",
  environment: "Production",
  dashboardUrl: "",
  rotationDueDate: "",
  notes: "",
};

export default function EnvironmentHubTab({
  session,
  budgetData,
  setBudgetData,
  canUpdate = true,
}) {
  const [audit, setAudit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [error, setError] = useState(null);

  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedKey, setCopiedKey] = useState(null);

  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteForm, setNoteForm] = useState(EMPTY_FORM);
  const [noteError, setNoteError] = useState("");
  const [noteFeedback, setNoteFeedback] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const notesList = useMemo(() => {
    if (Array.isArray(budgetData?.envHubNotes)) {
      return budgetData.envHubNotes;
    }
    return DEFAULT_NOTES;
  }, [budgetData?.envHubNotes]);

  const fetchAudit = useCallback(
    async ({ isProbe = false } = {}) => {
      if (isProbe) {
        setProbing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const headers = {};
        if (session?.access_token) {
          headers.Authorization = `Bearer ${session.access_token}`;
        }

        const res = await fetch("/api/admin/env-audit", {
          method: isProbe ? "POST" : "GET",
          headers,
          cache: "no-store",
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Audit request failed (HTTP ${res.status})`);
        }
        setAudit(data);
      } catch (err) {
        setError(err?.message || "Unable to reach the server environment audit endpoint.");
      } finally {
        setLoading(false);
        setProbing(false);
      }
    },
    [session?.access_token]
  );

  useEffect(() => {
    fetchAudit();
  }, [fetchAudit]);

  const handleCopyKey = async (keyName) => {
    try {
      await navigator.clipboard.writeText(keyName);
      setCopiedKey(keyName);
      setTimeout(() => {
        setCopiedKey((curr) => (curr === keyName ? null : curr));
      }, 1600);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const categoryCounts = useMemo(() => {
    const vars = audit?.variables || [];
    const counts = { All: vars.length };
    for (const cat of CATEGORIES) {
      if (cat !== "All") {
        counts[cat] = vars.filter((v) => v.category === cat).length;
      }
    }
    return counts;
  }, [audit?.variables]);

  const filteredVariables = useMemo(() => {
    const vars = audit?.variables || [];
    const q = searchQuery.trim().toLowerCase();
    return vars.filter((v) => {
      if (categoryFilter !== "All" && v.category !== categoryFilter) return false;
      if (statusFilter === "Configured" && v.status !== "configured") return false;
      if (statusFilter === "Needs Setup" && v.status === "configured") return false;
      if (q) {
        const hay = `${v.key} ${v.label} ${v.description} ${v.category} ${v.safePreview || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [audit?.variables, categoryFilter, statusFilter, searchQuery]);

  const varsPagination = usePaginatedList(filteredVariables, {
    defaultPageSize: 10,
    resetKey: `${categoryFilter}|${statusFilter}|${searchQuery}`,
  });

  const notesPagination = usePaginatedList(notesList, {
    defaultPageSize: 10,
    resetKey: "env-notes",
  });

  const persistNotes = (nextNotes) => {
    if (typeof setBudgetData !== "function") return;
    setBudgetData((prev) => ({
      ...(prev || {}),
      envHubNotes: nextNotes,
    }));
  };

  const openAddForm = () => {
    setNoteForm(EMPTY_FORM);
    setNoteError("");
    setNoteFeedback("");
    setShowNoteForm(true);
  };

  const openEditForm = (entry) => {
    setNoteForm({
      id: entry.id,
      provider: entry.provider || "Other",
      projectName: entry.projectName || "",
      environment: entry.environment || "Production",
      dashboardUrl: entry.dashboardUrl || "",
      rotationDueDate: entry.rotationDueDate || "",
      notes: entry.notes || "",
    });
    setNoteError("");
    setNoteFeedback("");
    setShowNoteForm(true);
  };

  const handleSaveNote = (e) => {
    e.preventDefault();
    if (!canUpdate) return;
    setNoteError("");

    const projectName = noteForm.projectName.trim();
    const dashboardUrl = noteForm.dashboardUrl.trim();
    const notes = noteForm.notes.trim();

    if (!projectName) {
      setNoteError("Project or service name is required.");
      return;
    }

    if (dashboardUrl && !isSafeHttpUrl(dashboardUrl)) {
      setNoteError("Dashboard URL must start with https:// or http://.");
      return;
    }

    if (looksLikeRawSecret(notes) || looksLikeRawSecret(projectName)) {
      setNoteError("Detected text that looks like a live key or token. Keep raw secrets in Settings -> Secrets instead of notes.");
      return;
    }

    const nowIso = new Date().toISOString();
    let nextNotes;

    if (noteForm.id) {
      nextNotes = notesList.map((item) =>
        item.id === noteForm.id
          ? {
              ...item,
              provider: noteForm.provider,
              projectName,
              environment: noteForm.environment,
              dashboardUrl,
              rotationDueDate: noteForm.rotationDueDate,
              notes,
              updatedAt: nowIso,
            }
          : item
      );
    } else {
      const newEntry = {
        id: `env-note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        provider: noteForm.provider,
        projectName,
        environment: noteForm.environment,
        dashboardUrl,
        rotationDueDate: noteForm.rotationDueDate,
        notes,
        updatedAt: nowIso,
      };
      nextNotes = [newEntry, ...notesList];
    }

    persistNotes(nextNotes);
    setShowNoteForm(false);
    setNoteForm(EMPTY_FORM);
    setNoteFeedback(noteForm.id ? "Integration note updated." : "Integration note saved.");
    setTimeout(() => setNoteFeedback(""), 2500);
  };

  const handleDeleteNote = (id) => {
    if (!canUpdate) return;
    const nextNotes = notesList.filter((item) => item.id !== id);
    persistNotes(nextNotes);
    setConfirmDeleteId(null);
    setNoteFeedback("Integration note removed.");
    setTimeout(() => setNoteFeedback(""), 2500);
  };

  const summary = audit?.summary || { total: 0, configured: 0, placeholder: 0, missing: 0, needsSetup: 0 };
  const supa = audit?.supabaseCheck || null;
  const configuredPct = summary.total > 0 ? Math.round((summary.configured / summary.total) * 100) : 0;

  const serviceRoleLabel = !supa
    ? "Checking..."
    : supa.serviceRoleReady && supa.adminAuthReady
      ? "Active"
      : supa.serviceRoleReady
        ? "Key Set (Auth Error)"
        : supa.keySource === "anon"
          ? "Anon Only"
          : "Missing";

  const serviceRoleTone = !supa
    ? "neutral"
    : supa.serviceRoleReady && supa.adminAuthReady
      ? "positive"
      : supa.serviceRoleReady || supa.keySource === "anon"
        ? "warning"
        : "negative";

  const serviceRoleTextClass = !supa
    ? "text-muted-foreground"
    : supa.serviceRoleReady && supa.adminAuthReady
      ? "text-emerald-600 dark:text-emerald-400"
      : supa.serviceRoleReady || supa.keySource === "anon"
        ? "text-amber-600 dark:text-amber-400"
        : "text-rose-600 dark:text-rose-400";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Environment &amp; Integrations Hub
          </h2>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            <span className="font-mono tabular-nums">Last checked: {formatTimestamp(audit?.checkedAt)}</span>
            <span aria-hidden="true">·</span>
            <span>
              Runtime: {audit?.runtime?.isVercel ? "Vercel" : "Local / AI Studio"} ({audit?.runtime?.env || "development"})
            </span>
            <span aria-hidden="true">·</span>
            <span>Private keys stay server-side</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => fetchAudit({ isProbe: false })}
            disabled={loading || probing}
            className="min-h-[40px]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Refreshing..." : "Refresh Audit"}
          </Button>
          <Button
            type="button"
            onClick={() => fetchAudit({ isProbe: true })}
            disabled={loading || probing}
            className="min-h-[40px]"
          >
            <Activity className="h-4 w-4" />
            {probing ? "Checking Supabase..." : "Run Supabase Check"}
          </Button>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              <strong className="font-semibold">Audit Error:</strong> {error}
            </span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => fetchAudit()}>
            Retry
          </Button>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          title="Tracked Variables"
          value={loading ? "—" : String(summary.total)}
          subtitle="Across 5 integrations"
          tone="neutral"
        />
        <KpiCard
          title="Configured"
          value={loading ? "—" : String(summary.configured)}
          subtitle={loading ? "Auditing..." : `${configuredPct}% of inventory`}
          tone="positive"
        />
        <KpiCard
          title="Needs Setup"
          value={loading ? "—" : String(summary.needsSetup)}
          subtitle={
            loading
              ? "Auditing..."
              : `${summary.placeholder} placeholder · ${summary.missing} missing`
          }
          tone={summary.needsSetup > 0 ? "warning" : "positive"}
        />
        <KpiCard
          title="Supabase Service Role"
          value={loading ? "—" : serviceRoleLabel}
          subtitle={supa?.latencyMs != null ? `${supa.latencyMs} ms round-trip` : "Live server probe"}
          tone={serviceRoleTone}
        />
      </div>

      {/* Live Supabase Connection & Service-Role Diagnostic */}
      <Card>
        <CardHeader className="flex flex-col gap-2 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Database className="h-4 w-4 text-muted-foreground" />
              Supabase Connection &amp; Service-Role Diagnostic
            </CardTitle>
            <CardDescription>
              Verifies live database reachability, resolved project host, and admin directory privileges.
            </CardDescription>
          </div>
          {supa && (
            <span
              className={`font-mono text-xs font-semibold tabular-nums ${
                supa.reachable ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {supa.reachable ? "Connected" : "Unreachable"}
              {supa.latencyMs != null ? ` · ${supa.latencyMs} ms` : ""}
            </span>
          )}
        </CardHeader>
        <CardContent className="pt-4">
          {loading && !supa ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-md bg-muted" />
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-border bg-secondary/40 p-3">
                  <div className="text-xs font-medium text-muted-foreground">Resolved Project Host</div>
                  <div className="mt-1 break-all font-mono text-xs font-semibold text-foreground">
                    {supa?.resolvedHost || "Not configured"}
                  </div>
                  {supa?.urlDerivedFromJwt && (
                    <div className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                      Derived from JWT (update VITE_SUPABASE_URL in Secrets)
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-border bg-secondary/40 p-3">
                  <div className="text-xs font-medium text-muted-foreground">Database Reachability</div>
                  <div
                    className={`mt-1 text-sm font-semibold ${
                      supa?.reachable ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {supa?.reachable ? "Reachable" : "Offline / Blocked"}
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-secondary/40 p-3">
                  <div className="text-xs font-medium text-muted-foreground">Active Key Scope</div>
                  <div className={`mt-1 font-mono text-sm font-semibold ${serviceRoleTextClass}`}>
                    {supa?.keySource === "service" || supa?.keySource === "mcp_service"
                      ? "Service Role Key"
                      : supa?.keySource === "anon"
                        ? "Anon Public Key"
                        : "Missing"}
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-secondary/40 p-3">
                  <div className="text-xs font-medium text-muted-foreground">Admin User Management</div>
                  <div
                    className={`mt-1 text-sm font-semibold ${
                      supa?.adminAuthReady ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {supa?.adminAuthReady ? "Ready" : "Needs SUPABASE_SERVICE_ROLE_KEY"}
                  </div>
                </div>
              </div>

              {supa?.error && (
                <div className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                  Diagnostic detail: {supa.error}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Live Environment Variable Inventory */}
      <Card className="overflow-hidden">
        <CardHeader className="space-y-4 border-b border-border pb-4">
          <div>
            <CardTitle className="text-base">Live Environment Variable Inventory</CardTitle>
            <CardDescription>
              Populated automatically from the running server environment. Update secret values in AI Studio Settings → Secrets or Vercel Env Vars.
            </CardDescription>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-secondary/50 p-1">
              {CATEGORIES.map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? "bg-card text-foreground shadow-xs font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {cat}
                    {typeof categoryCounts[cat] === "number" ? ` (${categoryCounts[cat]})` : ""}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1 rounded-lg border border-border bg-secondary/50 p-1">
                {["All", "Configured", "Needs Setup"].map((st) => {
                  const active = statusFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? "bg-card text-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>

              <div className="relative flex-1 min-w-[180px] sm:flex-none sm:w-52">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter variable key..."
                  aria-label="Filter environment variables"
                  className="h-9 pl-8 text-base sm:text-xs"
                />
              </div>

              <PageSizeSelect
                value={varsPagination.pageSize}
                onChange={varsPagination.setPageSize}
                options={varsPagination.pageSizeOptions}
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-secondary/40 hover:bg-secondary/40">
                  <TableHead>Variable</TableHead>
                  <TableHead>Integration &amp; Scope</TableHead>
                  <TableHead>Active Value / Protection</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && !audit ? (
                  [1, 2, 3, 4, 5, 6].map((n) => (
                    <TableRow key={n}>
                      <TableCell colSpan={4}>
                        <div className="h-5 animate-pulse rounded bg-muted" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : filteredVariables.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                      <p className="mb-3 text-sm">No environment variables match the current filter.</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setCategoryFilter("All");
                          setStatusFilter("All");
                          setSearchQuery("");
                        }}
                      >
                        Reset Filters
                      </Button>
                    </TableCell>
                  </TableRow>
                ) : (
                  varsPagination.visibleItems.map((item) => {
                    const statusClass =
                      item.status === "configured"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : item.status === "placeholder"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-rose-600 dark:text-rose-400";
                    const statusText =
                      item.status === "configured"
                        ? "Configured"
                        : item.status === "placeholder"
                          ? "Placeholder"
                          : "Missing";

                    const previewText =
                      item.status === "missing"
                        ? "Not configured"
                        : item.status === "placeholder"
                          ? "Default placeholder detected"
                          : item.sensitive
                            ? "Protected (Server-side secret)"
                            : item.safePreview || "Configured";

                    return (
                      <TableRow key={item.key}>
                        <TableCell className="align-top">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-foreground">{item.key}</span>
                            <button
                              type="button"
                              onClick={() => handleCopyKey(item.key)}
                              className="inline-flex items-center gap-1 rounded border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                            >
                              {copiedKey === item.key ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                  <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>Copy key</span>
                                </>
                              )}
                            </button>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{item.description}</p>
                        </TableCell>

                        <TableCell className="align-top whitespace-nowrap">
                          <div className="text-xs font-medium text-foreground">
                            {item.category} · {item.scope === "client" ? "Client Public" : "Server Only"}
                          </div>
                          <div className="mt-0.5 text-[11px] text-muted-foreground">{item.whereToSet}</div>
                        </TableCell>

                        <TableCell className="align-top">
                          <span
                            className={`font-mono text-xs ${
                              item.status === "configured"
                                ? item.sensitive
                                  ? "text-muted-foreground"
                                  : "text-foreground"
                                : statusClass
                            }`}
                          >
                            {previewText}
                          </span>
                        </TableCell>

                        <TableCell className="align-top text-right whitespace-nowrap">
                          <span className={`text-xs font-semibold ${statusClass}`}>{statusText}</span>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {!loading && filteredVariables.length > 0 && (
            <div className="border-t border-border px-4 py-3">
              <DataPagination pagination={varsPagination} itemLabel="variables" />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Project Reference Notes & Key-Rotation Reminders */}
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Project Reference Notes &amp; Key-Rotation Reminders</CardTitle>
            <CardDescription>
              Track Vercel, Supabase, and third-party dashboard links, environment owners, and rotation schedules. Never paste passwords or raw keys here.
            </CardDescription>
          </div>
          {canUpdate && (
            <Button
              type="button"
              variant={showNoteForm ? "outline" : "default"}
              onClick={showNoteForm ? () => setShowNoteForm(false) : openAddForm}
              className="min-h-[40px] shrink-0"
            >
              {showNoteForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {showNoteForm ? "Close Form" : "Add Integration Note"}
            </Button>
          )}
        </CardHeader>

        <CardContent className="pt-4 space-y-4">
          {noteFeedback && (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {noteFeedback}
            </div>
          )}

          {/* Inline Add / Edit Form */}
          {showNoteForm && canUpdate && (
            <form
              onSubmit={handleSaveNote}
              className="space-y-4 rounded-lg border border-border bg-secondary/40 p-4"
            >
              <div className="text-sm font-semibold text-foreground">
                {noteForm.id ? "Edit Integration Note" : "New Integration Note"}
              </div>

              {noteError && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {noteError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Provider</Label>
                  <NativeSelect
                    value={noteForm.provider}
                    onChange={(e) => setNoteForm((p) => ({ ...p, provider: e.target.value }))}
                    className="text-base sm:text-sm"
                  >
                    {PROVIDERS.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </NativeSelect>
                </div>

                <div className="space-y-1.5">
                  <Label>Project / Service Name</Label>
                  <Input
                    type="text"
                    value={noteForm.projectName}
                    onChange={(e) => setNoteForm((p) => ({ ...p, projectName: e.target.value }))}
                    placeholder="e.g. Budget App Production Vercel"
                    required
                    className="text-base sm:text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Environment</Label>
                  <NativeSelect
                    value={noteForm.environment}
                    onChange={(e) => setNoteForm((p) => ({ ...p, environment: e.target.value }))}
                    className="text-base sm:text-sm"
                  >
                    {ENVIRONMENTS.map((env) => (
                      <option key={env} value={env}>
                        {env}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Dashboard URL (optional, https://)</Label>
                  <Input
                    type="url"
                    value={noteForm.dashboardUrl}
                    onChange={(e) => setNoteForm((p) => ({ ...p, dashboardUrl: e.target.value }))}
                    placeholder="https://vercel.com/team/project/settings/environment-variables"
                    className="text-base sm:text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Next Key Rotation Reminder</Label>
                  <Input
                    type="date"
                    value={noteForm.rotationDueDate}
                    onChange={(e) => setNoteForm((p) => ({ ...p, rotationDueDate: e.target.value }))}
                    className="text-base sm:text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Operational Notes (non-secret)</Label>
                <textarea
                  rows={2}
                  value={noteForm.notes}
                  onChange={(e) => setNoteForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Where secrets are managed, team owner, or deployment notes..."
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowNoteForm(false);
                    setNoteForm(EMPTY_FORM);
                    setNoteError("");
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit">{noteForm.id ? "Update Note" : "Save Note"}</Button>
              </div>
            </form>
          )}

          {/* Saved Notes List */}
          {notesList.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              <p className="mb-3 text-sm">No integration notes saved yet.</p>
              {canUpdate && (
                <Button type="button" variant="outline" size="sm" onClick={openAddForm}>
                  Add First Integration Note
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {notesPagination.visibleItems.map((entry) => {
                const rotation = getRotationMeta(entry.rotationDueDate);
                const validUrl = isSafeHttpUrl(entry.dashboardUrl);
                return (
                  <div
                    key={entry.id}
                    className="flex flex-col gap-3 py-4 first:pt-1 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{entry.projectName}</span>
                        <span className="rounded border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {entry.provider} · {entry.environment}
                        </span>
                      </div>

                      {entry.notes && (
                        <p className="text-xs leading-relaxed text-muted-foreground">{entry.notes}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                        <span className={`font-mono font-medium ${rotation.tone}`}>{rotation.label}</span>
                        {validUrl && (
                          <>
                            <span className="text-muted-foreground" aria-hidden="true">·</span>
                            <a
                              href={entry.dashboardUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                            >
                              Open Dashboard
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </>
                        )}
                      </div>
                    </div>

                    {canUpdate && (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button type="button" variant="outline" size="sm" onClick={() => openEditForm(entry)}>
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>

                        {confirmDeleteId === entry.id ? (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => handleDeleteNote(entry.id)}
                          >
                            Confirm Delete
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmDeleteId(entry.id)}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="pt-3">
                <DataPagination pagination={notesPagination} itemLabel="notes" />
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
