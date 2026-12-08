import { createClient } from "@supabase/supabase-js";
import ws from "ws";
import { supabaseAdmin } from "../mcp/admin.js";
import { resolveSupabaseUrl, resolveSupabaseServiceKey } from "../mcp/core.js";
import { isSuperAdminEmail } from "../src/config/superAdmins.js";
import { getDefaultModuleAccess } from "../src/config/modulePermissions.js";

function getSupabase() {
  const url = resolveSupabaseUrl();
  const key = resolveSupabaseServiceKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    realtime: {
      transport: ws
    }
  });
}

function decodeJwt(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = Buffer.from(parts[1], "base64url").toString("utf8");
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

async function getUser(req) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) return null;

    if (supabaseAdmin) {
      const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
      if (!error && user) {
        return user;
      }
    }

    // Fallback: decode JWT locally
    const payload = decodeJwt(token);
    if (payload) {
      return {
        id: payload.sub,
        email: payload.email,
        app_metadata: payload.app_metadata || {}
      };
    }
  } catch (err) {
    console.error("Error in getUser profile resolver:", err);
  }
  return null;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const supabase = getSupabase();
  if (!supabase) {
    return res.status(500).json({ error: "Supabase not configured." });
  }

  try {
    const user = await getUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated." });
    }

    const userId = user.id;
    const email = user.email || "";
    const adminEmailsStr = process.env.ADMIN_EMAILS || "";
    const adminEmails = adminEmailsStr
      .split(",")
      .map(e => e.trim().toLowerCase())
      .filter(Boolean);

    if (!adminEmails.includes("rolanmolano_77@yahoo.com")) {
      adminEmails.push("rolanmolano_77@yahoo.com");
    }

    const { data: roleEntry, error: roleErr } = await supabase
      .from("user_roles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (roleErr) throw roleErr;

    const isActive = roleEntry?.status !== "inactive" && user.app_metadata?.is_active !== false && !user.banned_until;
    if (!isActive) {
      return res.status(403).json({ error: "Your account has been deactivated by an administrator.", isActive: false });
    }

    let role = "user";
    if (isSuperAdminEmail(email) || user.app_metadata?.role === "admin") {
      role = "admin";
    } else if (roleEntry?.role) {
      role = roleEntry.role;
    }

    console.log(`[Profile Resolver] Resolved user: "${email}" (ID: ${userId}) -> Role: "${role}", Active: ${isActive}`);

    const { data: permissions, error: permErr } = await supabase
      .from("role_permissions")
      .select("*")
      .eq("role", role);

    if (permErr) throw permErr;

    const permissionsMap = {};
    const defaultModules = [
      "dashboard",
      "account-dashboard",
      "history",
      "budget",
      "accounts",
      "account-manager",
      "reconcile",
      "transactions",
      "investments",
      "pru-funds",
      "debts",
      "credits",
      "expenses",
      "calendar",
      "graph",
      "reports",
      "security",
      "pullboard",
      "ux-advisor",
      "resources",
      "second-brain",
      "ai-office",
      "code-sentinel",
      "env-hub",
      "admin"
    ];

    defaultModules.forEach(mod => {
      permissionsMap[mod] = getDefaultModuleAccess(role, mod);
    });

    if (permissions && permissions.length > 0) {
      permissions.forEach(p => {
        permissionsMap[p.module_name] = p.access_level;
      });
    }

    return res.status(200).json({ role, permissions: permissionsMap });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
