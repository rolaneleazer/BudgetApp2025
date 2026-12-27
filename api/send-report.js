import { createClient } from "@supabase/supabase-js";
import ws from "ws";
import { sendReportEmail } from "../mcp/email.js";
import { verifyAdmin, getRequestBody } from "../mcp/admin.js";
import { resolveSupabaseUrl, resolveSupabaseServiceKey, isPlaceholderEnvValue } from "../mcp/core.js";

function getSupabaseAdmin() {
  const url = resolveSupabaseUrl();
  const key = resolveSupabaseServiceKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    realtime: { transport: ws },
  });
}

async function getAuthenticatedUser(req) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return null;

  const url = resolveSupabaseUrl();
  const anonKey = !isPlaceholderEnvValue(process.env.VITE_SUPABASE_ANON_KEY)
    ? process.env.VITE_SUPABASE_ANON_KEY.trim()
    : "";
  if (!url || !anonKey) return null;

  const client = createClient(url, anonKey, {
    realtime: { transport: ws },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

/**
 * POST /api/send-report
 *
 * Body: { html: string, subject?: string, targetUserId?: string }
 * Auth: Requires verified Supabase Bearer JWT.
 *       Recipient email is always resolved server-side from the authenticated user
 *       (or targetUserId strictly when caller passes server-side verifyAdmin).
 *       Records delivery status (success/failure) into scheduler_logs.
 */
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const supabase = getSupabaseAdmin();
  const authUser = await getAuthenticatedUser(req);
  if (!authUser) {
    return res.status(401).json({ error: "Authentication required to send emails." });
  }

  const body = await getRequestBody(req);
  const { html, subject, targetUserId } = body || {};

  if (!html || typeof html !== "string") {
    return res.status(400).json({ error: "Missing or invalid 'html' field in request body." });
  }

  let effectiveUserId = authUser.id;
  let recipientEmail = authUser.email;

  // Allow server-verified admins to send a test/report email to a selected target user
  if (targetUserId && targetUserId !== authUser.id) {
    const adminCheck = await verifyAdmin(req);
    if (!adminCheck?.authorized) {
      return res.status(403).json({ error: "Only admins can send reports to another user account." });
    }
    if (!supabase) {
      return res.status(500).json({ error: "Supabase admin client not configured." });
    }
    const { data: targetData, error: targetErr } = await supabase.auth.admin.getUserById(targetUserId);
    if (targetErr || !targetData?.user?.email) {
      return res.status(404).json({ error: "Target user account not found." });
    }
    effectiveUserId = targetUserId;
    recipientEmail = targetData.user.email;
  }

  if (!recipientEmail) {
    return res.status(400).json({ error: "No verified email address found for target account." });
  }

  const emailSubject =
    typeof subject === "string" && subject.trim()
      ? subject.trim().slice(0, 200)
      : `Budget App — Financial Report (${new Date().toLocaleDateString()})`;

  try {
    const result = await sendReportEmail(recipientEmail, emailSubject, html);

    if (supabase) {
      try {
        await supabase.from("scheduler_logs").insert({
          user_id: effectiveUserId,
          schedule_id: null,
          status: "success",
          error_message: null,
          frequency: "manual",
          recipient_email: recipientEmail,
        });
      } catch (logErr) {
        console.warn("[send-report] Could not write delivery log:", logErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      messageId: result.messageId,
      recipientEmail,
    });
  } catch (err) {
    console.error("Error sending report email:", err);

    if (supabase) {
      try {
        await supabase.from("scheduler_logs").insert({
          user_id: effectiveUserId,
          schedule_id: null,
          status: "failure",
          error_message: err.message || "Failed to send email.",
          frequency: "manual",
          recipient_email: recipientEmail,
        });
      } catch (logErr) {
        console.warn("[send-report] Could not write failure delivery log:", logErr.message);
      }
    }

    return res.status(500).json({
      success: false,
      error: err.message || "Failed to send email.",
      recipientEmail,
    });
  }
}
