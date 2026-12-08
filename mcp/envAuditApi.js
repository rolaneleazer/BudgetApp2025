import { createClient } from "@supabase/supabase-js";
import ws from "ws";
import { verifyAdmin } from "./admin.js";
import {
  getMcpConfig,
  isPlaceholderEnvValue,
  resolveSupabaseServiceKey,
  resolveSupabaseUrl,
} from "./core.js";

function isPlaceholderOrTemplate(val) {
  if (isPlaceholderEnvValue(val)) return true;
  return /replace-with|change-me|example\.com/i.test(String(val).trim());
}

function safeHostPreview(rawUrl) {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.host;
    }
  } catch {
    // ignore malformed URL
  }
  return null;
}

const ENV_CATALOG = [
  // Supabase
  {
    key: "VITE_SUPABASE_URL",
    category: "Supabase",
    label: "Supabase Project URL (Client)",
    scope: "client",
    sensitive: false,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "Public Supabase API URL used by browser authentication and real-time sync.",
    preview: (val) => safeHostPreview(val),
  },
  {
    key: "SUPABASE_URL",
    category: "Supabase",
    label: "Supabase Project URL (Server)",
    scope: "server",
    sensitive: false,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "Server-side Supabase URL (falls back to VITE_SUPABASE_URL when unset).",
    preview: (val) => safeHostPreview(val),
  },
  {
    key: "VITE_SUPABASE_ANON_KEY",
    category: "Supabase",
    label: "Supabase Anon Public Key",
    scope: "client",
    sensitive: true,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "Browser-scoped Supabase anon JWT for user sign-in and row-level security.",
  },
  {
    key: "SUPABASE_SERVICE_ROLE_KEY",
    category: "Supabase",
    label: "Supabase Service Role Key",
    scope: "server",
    sensitive: true,
    whereToSet: "AI Studio Secrets / Vercel Env Vars (Server Only)",
    description: "Privileged server key required for Admin User Management, Roles, and scheduled jobs.",
  },

  // Vercel & Runtime
  {
    key: "VITE_PUBLIC_URL",
    category: "Vercel",
    label: "Public App Redirect URL",
    scope: "client",
    sensitive: false,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "Canonical app origin for auth confirmation redirects (defaults to active browser origin when unset).",
    preview: (val) => safeHostPreview(val) || val.trim(),
  },
  {
    key: "VERCEL_ENV",
    category: "Vercel",
    label: "Vercel Deployment Environment",
    scope: "server",
    sensitive: false,
    whereToSet: "Auto-injected by Vercel",
    description: "Active deployment tier (production, preview, or development).",
    preview: (val) => val.trim(),
  },
  {
    key: "VERCEL_REGION",
    category: "Vercel",
    label: "Vercel Edge / Serverless Region",
    scope: "server",
    sensitive: false,
    whereToSet: "Auto-injected by Vercel",
    description: "Cloud region running serverless functions (shows local-node outside Vercel).",
    preview: (val) => val.trim(),
  },
  {
    key: "CRON_SECRET",
    category: "Vercel",
    label: "Vercel Cron Authorization Secret",
    scope: "server",
    sensitive: true,
    whereToSet: "Vercel Env Vars",
    description: "Protects unattended /api/schedules?action=tick cron triggers in production.",
  },

  // SMTP Email
  {
    key: "SMTP_HOST",
    category: "SMTP Email",
    label: "SMTP Server Hostname",
    scope: "server",
    sensitive: false,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "Outbound mail server hostname for financial report delivery.",
    preview: (val) => val.trim(),
  },
  {
    key: "SMTP_PORT",
    category: "SMTP Email",
    label: "SMTP Server Port",
    scope: "server",
    sensitive: false,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "Mail submission port (typically 587 for STARTTLS or 465 for SSL).",
    preview: (val) => val.trim(),
  },
  {
    key: "SMTP_FROM",
    category: "SMTP Email",
    label: "Sender From Address",
    scope: "server",
    sensitive: false,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "Email address displayed as the sender on scheduled budget reports.",
    preview: (val) => val.trim(),
  },
  {
    key: "SMTP_USER",
    category: "SMTP Email",
    label: "SMTP Account Username",
    scope: "server",
    sensitive: true,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "Mailbox username used to authenticate with the SMTP relay.",
  },
  {
    key: "SMTP_PASS",
    category: "SMTP Email",
    label: "SMTP App Password",
    scope: "server",
    sensitive: true,
    whereToSet: "AI Studio Secrets / Vercel Env Vars (Server Only)",
    description: "Secret SMTP password or app-specific credential.",
  },

  // MCP & OAuth
  {
    key: "MCP_ACCESS_TOKEN",
    category: "MCP & OAuth",
    label: "MCP Bearer Access Token",
    scope: "server",
    sensitive: true,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "Static bearer token authorizing remote MCP client calls.",
  },
  {
    key: "MCP_OAUTH_CLIENT_ID",
    category: "MCP & OAuth",
    label: "MCP OAuth Client ID",
    scope: "server",
    sensitive: true,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "OAuth 2.0 client identifier for MCP connector authentication.",
  },
  {
    key: "MCP_OAUTH_CLIENT_SECRET",
    category: "MCP & OAuth",
    label: "MCP OAuth Client Secret",
    scope: "server",
    sensitive: true,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "OAuth 2.0 confidential client secret for MCP token exchange.",
  },
  {
    key: "MCP_PUBLIC_BASE_URL",
    category: "MCP & OAuth",
    label: "MCP Public Base URL",
    scope: "server",
    sensitive: false,
    whereToSet: "Vercel Env Vars",
    description: "Publicly reachable origin advertised in OAuth metadata discovery.",
    preview: (val) => safeHostPreview(val),
  },
  {
    key: "MCP_ALLOWED_HOSTS",
    category: "MCP & OAuth",
    label: "MCP Allowed Hostnames",
    scope: "server",
    sensitive: false,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "Comma-separated host allowlist for local MCP transport security.",
    preview: (val) => val.trim(),
  },
  {
    key: "MCP_DEFAULT_USER_ID",
    category: "MCP & OAuth",
    label: "MCP Default Supabase User ID",
    scope: "server",
    sensitive: true,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "Default Supabase UUID queried by unattended MCP financial tools.",
  },

  // Admin & Access
  {
    key: "ADMIN_EMAILS",
    category: "Admin & Access",
    label: "Authorized Admin Emails",
    scope: "server",
    sensitive: false,
    whereToSet: "AI Studio Secrets / Vercel Env Vars",
    description: "Comma-separated allowlist granting administrator backend privileges.",
    preview: (val) => {
      const count = val
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean).length;
      return `${count} ${count === 1 ? "email" : "emails"} configured`;
    },
  },
];

function evaluateVariable(item) {
  const raw = process.env[item.key];
  const trimmed = typeof raw === "string" ? raw.trim() : "";

  let status = "missing";
  if (trimmed) {
    status = isPlaceholderOrTemplate(trimmed) ? "placeholder" : "configured";
  }

  let safePreview = null;
  if (!item.sensitive && status === "configured" && typeof item.preview === "function") {
    try {
      safePreview = item.preview(trimmed) || null;
    } catch {
      safePreview = null;
    }
  }

  return {
    key: item.key,
    category: item.category,
    label: item.label,
    scope: item.scope,
    sensitive: item.sensitive,
    status,
    safePreview,
    whereToSet: item.whereToSet,
    description: item.description,
  };
}

async function runSupabaseCheck() {
  const cfg = getMcpConfig();
  const resolvedUrl = resolveSupabaseUrl();
  const serviceKey = resolveSupabaseServiceKey();
  const explicitUrlConfigured =
    !isPlaceholderOrTemplate(process.env.SUPABASE_URL) ||
    !isPlaceholderOrTemplate(process.env.VITE_SUPABASE_URL);

  const resolvedHost = resolvedUrl ? safeHostPreview(resolvedUrl) : null;
  const urlDerivedFromJwt = Boolean(resolvedUrl && !explicitUrlConfigured);

  if (!cfg.hasSupabase || !resolvedUrl || !cfg.supabaseKey) {
    return {
      configured: false,
      reachable: false,
      latencyMs: null,
      keySource: cfg.supabaseKeySource,
      serviceRoleReady: false,
      adminAuthReady: false,
      resolvedHost,
      urlDerivedFromJwt,
      error: "Supabase URL or API key is missing or still set to a placeholder.",
    };
  }

  const startNs = process.hrtime.bigint();
  let reachable = false;
  let dbError = null;
  let adminAuthReady = false;
  let adminAuthError = null;

  try {
    const client = createClient(resolvedUrl, cfg.supabaseKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      realtime: { transport: ws },
    });

    const { error } = await client
      .from("user_data")
      .select("user_id", { count: "exact", head: true });

    if (error) {
      dbError = error.message;
    } else {
      reachable = true;
    }

    if (serviceKey) {
      const adminClient = createClient(resolvedUrl, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
        realtime: { transport: ws },
      });
      const { error: listErr } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 1,
      });
      if (listErr) {
        adminAuthError = listErr.message;
      } else {
        adminAuthReady = true;
      }
    }
  } catch (err) {
    dbError = err?.message || "Connection probe failed";
  }

  const latencyMs = Math.round((Number(process.hrtime.bigint() - startNs) / 1e6) * 10) / 10;

  return {
    configured: true,
    reachable,
    latencyMs,
    keySource: cfg.supabaseKeySource,
    serviceRoleReady: Boolean(serviceKey),
    adminAuthReady,
    resolvedHost,
    urlDerivedFromJwt,
    error: dbError || adminAuthError || null,
  };
}

export default async function envAuditApiHandler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }

  const auth = await verifyAdmin(req);
  if (!auth.authorized) {
    return res.status(403).json({
      ok: false,
      error: auth.error || "Administrator access required.",
    });
  }

  const variables = ENV_CATALOG.map(evaluateVariable);
  const configuredCount = variables.filter((v) => v.status === "configured").length;
  const placeholderCount = variables.filter((v) => v.status === "placeholder").length;
  const missingCount = variables.filter((v) => v.status === "missing").length;

  const supabaseCheck = await runSupabaseCheck();

  return res.status(200).json({
    ok: true,
    checkedAt: new Date().toISOString(),
    runtime: {
      isVercel: Boolean(process.env.VERCEL),
      env: process.env.VERCEL_ENV || process.env.NODE_ENV || "development",
      region: process.env.VERCEL_REGION || "local-node",
      nodeVersion: process.version,
    },
    summary: {
      total: variables.length,
      configured: configuredCount,
      placeholder: placeholderCount,
      missing: missingCount,
      needsSetup: placeholderCount + missingCount,
    },
    variables,
    supabaseCheck,
  });
}
