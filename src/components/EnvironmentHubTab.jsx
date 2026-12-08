import { useCallback, useEffect, useMemo, useState } from "react";

const C = {
  bg: "#08111f",
  card: "#111b2e",
  surface: "#162238",
  border: "#22324d",
  borderSubtle: "rgba(34, 50, 77, 0.55)",
  text: "#e6edf3",
  muted: "#8b9ab2",
  green: "#3fb950",
  amber: "#d29922",
  red: "#f85149",
  blue: "#388bfd",
  teal: "#2dd4bf",
};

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
  if (!dateStr) return { label: "No reminder", color: C.muted };
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return { label: dateStr, color: C.muted };
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);

  if (diffDays < 0) {
    return { label: `Overdue by ${Math.abs(diffDays)}d (${dateStr})`, color: C.red };
  }
  if (diffDays === 0) {
    return { label: `Due today (${dateStr})`, color: C.amber };
  }
  if (diffDays <= 14) {
    return { label: `Due in ${diffDays}d (${dateStr})`, color: C.amber };
  }
  return { label: `Scheduled ${dateStr}`, color: C.green };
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
  sm,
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

  const serviceRoleColor = !supa
    ? C.muted
    : supa.serviceRoleReady && supa.adminAuthReady
      ? C.green
      : supa.serviceRoleReady || supa.keySource === "anon"
        ? C.amber
        : C.red;

  const monoStyle = {
    fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, monospace",
    fontVariantNumeric: "tabular-nums",
  };

  const inputStyle = {
    width: "100%",
    padding: "9px 11px",
    borderRadius: 6,
    border: `1px solid ${C.border}`,
    background: C.bg,
    color: C.text,
    fontSize: 13,
    outline: "none",
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Top Action Header */}
      <div
        style={{
          display: "flex",
          flexDirection: sm ? "column" : "row",
          justifyContent: "space-between",
          alignItems: sm ? "flex-start" : "center",
          gap: 14,
          paddingBottom: 14,
          borderBottom: `1px solid ${C.border}`,
        }}
      >
        <div>
          <h2 style={{ fontSize: sm ? 20 : 22, fontWeight: 700, color: C.text, margin: 0, letterSpacing: "-0.01em" }}>
            Environment &amp; Integrations Hub
          </h2>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 5, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span style={monoStyle}>Last checked: {formatTimestamp(audit?.checkedAt)}</span>
            <span aria-hidden="true">·</span>
            <span>
              Runtime: {audit?.runtime?.isVercel ? "Vercel" : "Local / AI Studio"} ({audit?.runtime?.env || "development"})
            </span>
            <span aria-hidden="true">·</span>
            <span>Private keys stay server-side</span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => fetchAudit({ isProbe: false })}
            disabled={loading || probing}
            style={{
              padding: "8px 14px",
              minHeight: 38,
              borderRadius: 6,
              border: `1px solid ${C.border}`,
              background: C.card,
              color: C.text,
              fontSize: 13,
              fontWeight: 600,
              cursor: loading || probing ? "wait" : "pointer",
              whiteSpace: "nowrap",
              opacity: loading || probing ? 0.65 : 1,
            }}
          >
            {loading ? "Refreshing..." : "Refresh Audit"}
          </button>
          <button
            type="button"
            onClick={() => fetchAudit({ isProbe: true })}
            disabled={loading || probing}
            style={{
              padding: "8px 16px",
              minHeight: 38,
              borderRadius: 6,
              border: `1px solid ${C.blue}`,
              background: "rgba(56, 139, 253, 0.16)",
              color: "#79c0ff",
              fontSize: 13,
              fontWeight: 700,
              cursor: loading || probing ? "wait" : "pointer",
              whiteSpace: "nowrap",
              opacity: loading || probing ? 0.65 : 1,
            }}
          >
            {probing ? "Checking Supabase..." : "Run Supabase Check"}
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          style={{
            padding: "14px 16px",
            borderRadius: 8,
            border: `1px solid ${C.red}`,
            background: "rgba(248, 81, 73, 0.1)",
            color: "#ffa198",
            fontSize: 13,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span>
            <strong>Audit Error:</strong> {error}
          </span>
          <button
            type="button"
            onClick={() => fetchAudit()}
            style={{
              padding: "6px 12px",
              borderRadius: 6,
              border: `1px solid ${C.red}`,
              background: "transparent",
              color: "#ffa198",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* 4-Column Summary Strip (Single Elevation) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: sm ? "1fr 1fr" : "repeat(4, 1fr)",
          background: C.card,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        {[
          {
            label: "Tracked Variables",
            value: loading ? "—" : String(summary.total),
            sub: "Across 5 integrations",
            color: C.text,
          },
          {
            label: "Configured",
            value: loading ? "—" : String(summary.configured),
            sub: loading ? "Auditing..." : `${configuredPct}% of inventory`,
            color: C.green,
          },
          {
            label: "Needs Setup",
            value: loading ? "—" : String(summary.needsSetup),
            sub: loading
              ? "Auditing..."
              : `${summary.placeholder} placeholder · ${summary.missing} missing`,
            color: summary.needsSetup > 0 ? C.amber : C.green,
          },
          {
            label: "Supabase Service Role",
            value: loading ? "—" : serviceRoleLabel,
            sub: supa?.latencyMs != null ? `${supa.latencyMs} ms round-trip` : "Live server probe",
            color: serviceRoleColor,
          },
        ].map((metric, idx) => (
          <div
            key={metric.label}
            style={{
              padding: "16px 18px",
              borderRight: !sm && idx < 3 ? `1px solid ${C.borderSubtle}` : sm && idx % 2 === 0 ? `1px solid ${C.borderSubtle}` : "none",
              borderBottom: sm && idx < 2 ? `1px solid ${C.borderSubtle}` : "none",
            }}
          >
            <div style={{ fontSize: 12, color: C.muted, fontWeight: 500 }}>{metric.label}</div>
            <div
              style={{
                ...monoStyle,
                fontSize: 22,
                fontWeight: 700,
                color: metric.color,
                marginTop: 6,
                lineHeight: 1.2,
              }}
            >
              {metric.value}
            </div>
            <div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 4 }}>{metric.sub}</div>
          </div>
        ))}
      </div>

      {/* Live Supabase Connection & Service-Role Check Panel */}
      <section
        style={{
          background: C.card,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          padding: 18,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 14,
          }}
        >
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: C.text, margin: 0 }}>
              Supabase Connection &amp; Service-Role Diagnostic
            </h3>
            <div style={{ fontSize: 12, color: C.muted, marginTop: 3 }}>
              Verifies live database reachability, resolved project host, and admin directory privileges.
            </div>
          </div>
          {supa && (
            <span
              style={{
                ...monoStyle,
                fontSize: 12,
                fontWeight: 700,
                color: supa.reachable ? C.green : C.red,
              }}
            >
              {supa.reachable ? "Connected" : "Unreachable"}
              {supa.latencyMs != null ? ` · ${supa.latencyMs} ms` : ""}
            </span>
          )}
        </div>

        {loading && !supa ? (
          <div style={{ display: "grid", gridTemplateColumns: sm ? "1fr" : "repeat(4, 1fr)", gap: 12 }}>
            {[1, 2, 3, 4].map((i) => (
              <div key={i} style={{ height: 48, borderRadius: 6, background: C.surface, opacity: 0.6 }} />
            ))}
          </div>
        ) : (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: sm ? "1fr" : "repeat(4, 1fr)",
                gap: 14,
                paddingTop: 12,
                borderTop: `1px solid ${C.borderSubtle}`,
              }}
            >
              <div>
                <div style={{ fontSize: 11, color: C.muted }}>Resolved Project Host</div>
                <div style={{ ...monoStyle, fontSize: 12, color: C.text, fontWeight: 600, marginTop: 4, wordBreak: "break-all" }}>
                  {supa?.resolvedHost || "Not configured"}
                </div>
                {supa?.urlDerivedFromJwt && (
                  <div style={{ fontSize: 11, color: C.amber, marginTop: 3 }}>
                    Derived from JWT (update VITE_SUPABASE_URL in Secrets)
                  </div>
                )}
              </div>

              <div>
                <div style={{ fontSize: 11, color: C.muted }}>Database Reachability</div>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: supa?.reachable ? C.green : C.red,
                    marginTop: 4,
                  }}
                >
                  {supa?.reachable ? "Reachable" : "Offline / Blocked"}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 11, color: C.muted }}>Active Key Scope</div>
                <div style={{ ...monoStyle, fontSize: 13, fontWeight: 700, color: serviceRoleColor, marginTop: 4 }}>
                  {supa?.keySource === "service" || supa?.keySource === "mcp_service"
                    ? "Service Role Key"
                    : supa?.keySource === "anon"
                      ? "Anon Public Key"
                      : "Missing"}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 11, color: C.muted }}>Admin User Management</div>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: supa?.adminAuthReady ? C.green : C.amber,
                    marginTop: 4,
                  }}
                >
                  {supa?.adminAuthReady ? "Ready" : "Needs SUPABASE_SERVICE_ROLE_KEY"}
                </div>
              </div>
            </div>

            {supa?.error && (
              <div style={{ fontSize: 12, color: C.amber, marginTop: 12, paddingTop: 10, borderTop: `1px solid ${C.borderSubtle}` }}>
                Diagnostic detail: {supa.error}
              </div>
            )}
          </>
        )}
      </section>

      {/* Live Environment Variable Audit Grid */}
      <section
        style={{
          background: C.card,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <div style={{ padding: "16px 18px", borderBottom: `1px solid ${C.borderSubtle}`, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div>
              <h3 style={{ fontSize: 15, fontWeight: 700, color: C.text, margin: 0 }}>
                Live Environment Variable Inventory
              </h3>
              <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
                Populated automatically from the running server environment. Update secret values in AI Studio Settings → Secrets or Vercel Env Vars.
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, background: C.bg, padding: 4, borderRadius: 7, border: `1px solid ${C.borderSubtle}` }}>
              {CATEGORIES.map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    style={{
                      padding: "6px 11px",
                      borderRadius: 5,
                      border: "none",
                      background: active ? C.surface : "transparent",
                      color: active ? C.text : C.muted,
                      fontSize: 12,
                      fontWeight: active ? 700 : 500,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {cat}
                    {typeof categoryCounts[cat] === "number" ? ` (${categoryCounts[cat]})` : ""}
                  </button>
                );
              })}
            </div>

            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", flex: sm ? "1 1 100%" : "0 0 auto" }}>
              <div style={{ display: "flex", gap: 4, background: C.bg, padding: 3, borderRadius: 6, border: `1px solid ${C.borderSubtle}` }}>
                {["All", "Configured", "Needs Setup"].map((st) => {
                  const active = statusFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      style={{
                        padding: "5px 9px",
                        borderRadius: 4,
                        border: "none",
                        background: active ? C.surface : "transparent",
                        color: active ? C.text : C.muted,
                        fontSize: 12,
                        fontWeight: active ? 700 : 500,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>

              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter variable key..."
                aria-label="Filter environment variables"
                style={{
                  ...inputStyle,
                  width: sm ? "100%" : 210,
                  padding: "7px 10px",
                  fontSize: 12,
                }}
              />
            </div>
          </div>
        </div>

        {/* Table Body */}
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: C.bg, borderBottom: `1px solid ${C.border}` }}>
                <th style={{ padding: "10px 16px", textAlign: "left", color: C.muted, fontWeight: 600, fontSize: 12 }}>Variable</th>
                <th style={{ padding: "10px 14px", textAlign: "left", color: C.muted, fontWeight: 600, fontSize: 12 }}>Integration &amp; Scope</th>
                <th style={{ padding: "10px 14px", textAlign: "left", color: C.muted, fontWeight: 600, fontSize: 12 }}>Active Value / Protection</th>
                <th style={{ padding: "10px 16px", textAlign: "right", color: C.muted, fontWeight: 600, fontSize: 12 }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading && !audit ? (
                [1, 2, 3, 4, 5, 6].map((n) => (
                  <tr key={n} style={{ borderBottom: `1px solid ${C.borderSubtle}` }}>
                    <td colSpan={4} style={{ padding: "12px 16px" }}>
                      <div style={{ height: 18, borderRadius: 4, background: C.surface, opacity: 0.55 }} />
                    </td>
                  </tr>
                ))
              ) : filteredVariables.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ padding: "32px 16px", textAlign: "center", color: C.muted }}>
                    <div style={{ fontSize: 13, marginBottom: 10 }}>
                      No environment variables match the current filter.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryFilter("All");
                        setStatusFilter("All");
                        setSearchQuery("");
                      }}
                      style={{
                        padding: "6px 14px",
                        borderRadius: 6,
                        border: `1px solid ${C.border}`,
                        background: C.surface,
                        color: C.text,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Reset Filters
                    </button>
                  </td>
                </tr>
              ) : (
                filteredVariables.map((item) => {
                  const statusColor =
                    item.status === "configured"
                      ? C.green
                      : item.status === "placeholder"
                        ? C.amber
                        : C.red;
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
                    <tr
                      key={item.key}
                      style={{ borderBottom: `1px solid ${C.borderSubtle}` }}
                    >
                      <td style={{ padding: "11px 16px", verticalAlign: "top" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span style={{ ...monoStyle, fontSize: 12, fontWeight: 700, color: C.text }}>
                            {item.key}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyKey(item.key)}
                            style={{
                              padding: "2px 7px",
                              borderRadius: 4,
                              border: `1px solid ${C.border}`,
                              background: "transparent",
                              color: copiedKey === item.key ? C.green : C.muted,
                              fontSize: 11,
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {copiedKey === item.key ? "Copied" : "Copy key"}
                          </button>
                        </div>
                        <div style={{ fontSize: 12, color: C.muted, marginTop: 3, lineHeight: 1.4 }}>
                          {item.description}
                        </div>
                      </td>

                      <td style={{ padding: "11px 14px", verticalAlign: "top", whiteSpace: "nowrap" }}>
                        <div style={{ fontSize: 12, color: C.text, fontWeight: 500 }}>
                          {item.category} · {item.scope === "client" ? "Client Public" : "Server Only"}
                        </div>
                        <div style={{ fontSize: 11, color: C.muted, marginTop: 3 }}>
                          {item.whereToSet}
                        </div>
                      </td>

                      <td style={{ padding: "11px 14px", verticalAlign: "top" }}>
                        <span
                          style={{
                            ...monoStyle,
                            fontSize: 12,
                            color:
                              item.status === "configured"
                                ? item.sensitive
                                  ? C.muted
                                  : C.text
                                : statusColor,
                          }}
                        >
                          {previewText}
                        </span>
                      </td>

                      <td style={{ padding: "11px 16px", verticalAlign: "top", textAlign: "right", whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: statusColor }}>
                          {statusText}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Non-Secret Integration Notes & Rotation Reminders */}
      <section
        style={{
          background: C.card,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          padding: 18,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: sm ? "flex-start" : "center",
            flexDirection: sm ? "column" : "row",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: C.text, margin: 0 }}>
              Project Reference Notes &amp; Key-Rotation Reminders
            </h3>
            <div style={{ fontSize: 12, color: C.muted, marginTop: 3 }}>
              Track Vercel, Supabase, and third-party dashboard links, environment owners, and rotation schedules. Never paste passwords or raw keys here.
            </div>
          </div>

          {canUpdate && (
            <button
              type="button"
              onClick={showNoteForm ? () => setShowNoteForm(false) : openAddForm}
              style={{
                padding: "8px 14px",
                minHeight: 36,
                borderRadius: 6,
                border: `1px solid ${showNoteForm ? C.border : C.green}`,
                background: showNoteForm ? C.surface : "rgba(63, 185, 80, 0.14)",
                color: showNoteForm ? C.text : C.green,
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {showNoteForm ? "Close Form" : "Add Integration Note"}
            </button>
          )}
        </div>

        {noteFeedback && (
          <div
            style={{
              padding: "9px 12px",
              borderRadius: 6,
              border: `1px solid ${C.green}`,
              background: "rgba(63, 185, 80, 0.12)",
              color: C.green,
              fontSize: 12,
              marginBottom: 14,
            }}
          >
            {noteFeedback}
          </div>
        )}

        {/* Inline Add / Edit Form */}
        {showNoteForm && canUpdate && (
          <form
            onSubmit={handleSaveNote}
            style={{
              padding: 16,
              marginBottom: 16,
              borderRadius: 8,
              border: `1px solid ${C.border}`,
              background: C.bg,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: C.text }}>
              {noteForm.id ? "Edit Integration Note" : "New Integration Note"}
            </div>

            {noteError && (
              <div style={{ fontSize: 12, color: "#ffa198", padding: "8px 10px", borderRadius: 6, border: `1px solid ${C.red}`, background: "rgba(248, 81, 73, 0.1)" }}>
                {noteError}
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: sm ? "1fr" : "1fr 1.6fr 1fr", gap: 10 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, color: C.muted, marginBottom: 4 }}>Provider</label>
                <select
                  value={noteForm.provider}
                  onChange={(e) => setNoteForm((p) => ({ ...p, provider: e.target.value }))}
                  style={inputStyle}
                >
                  {PROVIDERS.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12, color: C.muted, marginBottom: 4 }}>Project / Service Name</label>
                <input
                  type="text"
                  value={noteForm.projectName}
                  onChange={(e) => setNoteForm((p) => ({ ...p, projectName: e.target.value }))}
                  placeholder="e.g. Budget App Production Vercel"
                  required
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12, color: C.muted, marginBottom: 4 }}>Environment</label>
                <select
                  value={noteForm.environment}
                  onChange={(e) => setNoteForm((p) => ({ ...p, environment: e.target.value }))}
                  style={inputStyle}
                >
                  {ENVIRONMENTS.map((env) => (
                    <option key={env} value={env}>
                      {env}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: sm ? "1fr" : "1.8fr 1fr", gap: 10 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, color: C.muted, marginBottom: 4 }}>Dashboard URL (optional, https://)</label>
                <input
                  type="url"
                  value={noteForm.dashboardUrl}
                  onChange={(e) => setNoteForm((p) => ({ ...p, dashboardUrl: e.target.value }))}
                  placeholder="https://vercel.com/team/project/settings/environment-variables"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12, color: C.muted, marginBottom: 4 }}>Next Key Rotation Reminder</label>
                <input
                  type="date"
                  value={noteForm.rotationDueDate}
                  onChange={(e) => setNoteForm((p) => ({ ...p, rotationDueDate: e.target.value }))}
                  style={inputStyle}
                />
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12, color: C.muted, marginBottom: 4 }}>Operational Notes (non-secret)</label>
              <textarea
                rows={2}
                value={noteForm.notes}
                onChange={(e) => setNoteForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Where secrets are managed, team owner, or deployment notes..."
                style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  setShowNoteForm(false);
                  setNoteForm(EMPTY_FORM);
                  setNoteError("");
                }}
                style={{
                  padding: "7px 14px",
                  borderRadius: 6,
                  border: `1px solid ${C.border}`,
                  background: "transparent",
                  color: C.muted,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                style={{
                  padding: "7px 16px",
                  borderRadius: 6,
                  border: `1px solid ${C.green}`,
                  background: "rgba(63, 185, 80, 0.16)",
                  color: C.green,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {noteForm.id ? "Update Note" : "Save Note"}
              </button>
            </div>
          </form>
        )}

        {/* Saved Notes List */}
        {notesList.length === 0 ? (
          <div style={{ padding: "28px 16px", textAlign: "center", color: C.muted, borderTop: `1px solid ${C.borderSubtle}` }}>
            <div style={{ fontSize: 13, marginBottom: 10 }}>No integration notes saved yet.</div>
            {canUpdate && (
              <button
                type="button"
                onClick={openAddForm}
                style={{
                  padding: "7px 14px",
                  borderRadius: 6,
                  border: `1px solid ${C.border}`,
                  background: C.surface,
                  color: C.text,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Add First Integration Note
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {notesList.map((entry, index) => {
              const rotation = getRotationMeta(entry.rotationDueDate);
              const validUrl = isSafeHttpUrl(entry.dashboardUrl);
              return (
                <div
                  key={entry.id}
                  style={{
                    padding: "14px 0",
                    borderTop: index === 0 ? `1px solid ${C.borderSubtle}` : `1px solid ${C.borderSubtle}`,
                    display: "flex",
                    flexDirection: sm ? "column" : "row",
                    justifyContent: "space-between",
                    alignItems: sm ? "flex-start" : "center",
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: C.text }}>
                        {entry.projectName}
                      </span>
                      <span style={{ fontSize: 12, color: C.muted }}>
                        {entry.provider} · {entry.environment}
                      </span>
                    </div>

                    {entry.notes && (
                      <div style={{ fontSize: 12, color: C.muted, marginTop: 4, lineHeight: 1.5 }}>
                        {entry.notes}
                      </div>
                    )}

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginTop: 6, fontSize: 12 }}>
                      <span style={{ ...monoStyle, color: rotation.color, fontWeight: 600 }}>
                        {rotation.label}
                      </span>
                      {validUrl && (
                        <>
                          <span style={{ color: C.muted }} aria-hidden="true">·</span>
                          <a
                            href={entry.dashboardUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: "#79c0ff", textDecoration: "none", fontWeight: 600 }}
                          >
                            Open Dashboard ↗
                          </a>
                        </>
                      )}
                    </div>
                  </div>

                  {canUpdate && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => openEditForm(entry)}
                        style={{
                          padding: "6px 11px",
                          borderRadius: 6,
                          border: `1px solid ${C.border}`,
                          background: "transparent",
                          color: C.text,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Edit
                      </button>

                      {confirmDeleteId === entry.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(entry.id)}
                          style={{
                            padding: "6px 11px",
                            borderRadius: 6,
                            border: `1px solid ${C.red}`,
                            background: "rgba(248, 81, 73, 0.16)",
                            color: "#ffa198",
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          Confirm Delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(entry.id)}
                          style={{
                            padding: "6px 11px",
                            borderRadius: 6,
                            border: `1px solid ${C.border}`,
                            background: "transparent",
                            color: C.muted,
                            fontSize: 12,
                            cursor: "pointer",
                          }}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
