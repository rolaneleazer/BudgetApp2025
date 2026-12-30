import { createClient } from "@supabase/supabase-js";
import ws from "ws";
import { verifyAdmin, getRequestBody } from "../mcp/admin.js";
import { sendReportEmail } from "../mcp/email.js";
import {
  resolveSupabaseUrl,
  resolveSupabaseServiceKey,
  isPlaceholderEnvValue,
} from "../mcp/core.js";
import { SUPER_ADMIN_EMAILS } from "../src/config/superAdmins.js";
import {
  FUND_REQUEST_STATUSES,
  appendTrailEvent,
  applyApprovedFundRequest,
  applyCancelledFundRequest,
  applyRejectedFundRequest,
  createFundRequestRecord,
  renderAdminRequestAlertEmail,
  renderRequesterDecisionEmail,
  validateFundRequestInput,
} from "../src/lib/fundRequestsEngine.js";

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

async function resolveAdminRecipientEmails(supabase) {
  const recipients = new Set();

  (SUPER_ADMIN_EMAILS || []).forEach((email) => {
    if (email && typeof email === "string") recipients.add(email.trim().toLowerCase());
  });

  const envAdmins = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  envAdmins.forEach((e) => recipients.add(e));

  if (supabase) {
    try {
      const { data } = await supabase.auth.admin.listUsers({ perPage: 200 });
      const users = data?.users || [];
      users.forEach((u) => {
        const isRoleAdmin =
          u?.app_metadata?.role === "admin" || u?.user_metadata?.role === "admin";
        if (isRoleAdmin && u.email) {
          recipients.add(u.email.trim().toLowerCase());
        }
      });
    } catch (err) {
      console.warn("[fund-requests] Could not list admin users for email alerts:", err?.message);
    }
  }

  return Array.from(recipients);
}

async function loadUserDataRow(supabase, userId) {
  const { data, error } = await supabase
    .from("user_data")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

async function saveUserDataRow(supabase, userId, { accounts, budgetData }) {
  const payload = {
    user_id: userId,
    budget_data: budgetData,
    updated_at: new Date().toISOString(),
  };
  if (Array.isArray(accounts)) {
    payload.accounts = accounts;
  }

  const { error } = await supabase
    .from("user_data")
    .upsert(payload, { onConflict: "user_id" });
  if (error) throw error;
}

async function logEmailOutcome(supabase, { userId, status, errorMessage, recipientEmail }) {
  if (!supabase) return;
  try {
    await supabase.from("scheduler_logs").insert({
      user_id: userId,
      schedule_id: null,
      status,
      error_message: errorMessage || null,
      frequency: "approval_alert",
      recipient_email: recipientEmail || null,
    });
  } catch (err) {
    console.warn("[fund-requests] Could not write scheduler_logs entry:", err?.message);
  }
}

export default async function handler(req, res) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return res.status(503).json({
      error: "Cloud database is not configured on the server.",
      code: "SUPABASE_UNCONFIGURED",
    });
  }

  const authUser = await getAuthenticatedUser(req);
  if (!authUser) {
    return res.status(401).json({ error: "Authentication required." });
  }

  const adminCheck = await verifyAdmin(req);
  const isAdmin = Boolean(adminCheck?.authorized);

  try {
    // ─── GET /api/fund-requests ───────────────────────────────────────────
    if (req.method === "GET") {
      const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
      const scope = url.searchParams.get("scope") || (isAdmin ? "all" : "self");

      if (scope === "all" && isAdmin) {
        const [{ data: rows, error: rowsErr }, { data: authList }] = await Promise.all([
          supabase.from("user_data").select("user_id, budget_data, accounts"),
          supabase.auth.admin.listUsers({ perPage: 200 }).catch(() => ({ data: { users: [] } })),
        ]);
        if (rowsErr) throw rowsErr;

        const userLookup = new Map();
        (authList?.users || []).forEach((u) => {
          userLookup.set(u.id, {
            email: u.email || "",
            name: u.user_metadata?.full_name || u.email?.split("@")[0] || "User",
          });
        });

        const allRequests = [];
        (rows || []).forEach((row) => {
          const list = Array.isArray(row?.budget_data?.fundRequests)
            ? row.budget_data.fundRequests
            : [];
          const meta = userLookup.get(row.user_id) || {};
          list.forEach((item) => {
            if (!item || typeof item !== "object") return;
            allRequests.push({
              ...item,
              ownerUserId: item.ownerUserId || row.user_id,
              requesterEmail: item.requesterEmail || meta.email || "",
              requesterName: item.requesterName || meta.name || "User",
            });
          });
        });

        allRequests.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
        const pendingCount = allRequests.filter((r) => r.status === FUND_REQUEST_STATUSES.PENDING).length;

        return res.status(200).json({
          requests: allRequests,
          pendingCount,
          isAdmin: true,
        });
      }

      const row = await loadUserDataRow(supabase, authUser.id);
      const ownRequests = Array.isArray(row?.budget_data?.fundRequests)
        ? row.budget_data.fundRequests
        : [];
      const sorted = [...ownRequests].sort((a, b) =>
        String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
      );
      const pendingCount = sorted.filter((r) => r.status === FUND_REQUEST_STATUSES.PENDING).length;

      return res.status(200).json({
        requests: sorted,
        pendingCount,
        isAdmin,
      });
    }

    // ─── POST /api/fund-requests (Submit New Withdraw / Transfer Request) ──
    if (req.method === "POST") {
      const body = await getRequestBody(req);
      const { type, fromAccountId, toAccountId, amount, note, destinationLabel, targetUserId } =
        body || {};

      let ownerUserId = authUser.id;
      if (targetUserId && targetUserId !== authUser.id) {
        if (!isAdmin) {
          return res.status(403).json({
            error: "Only administrators can submit requests for another user account.",
          });
        }
        ownerUserId = String(targetUserId);
      }

      const row = await loadUserDataRow(supabase, ownerUserId);
      const liveAccounts = Array.isArray(row?.accounts) ? row.accounts : [];
      const liveBudgetData = row?.budget_data && typeof row.budget_data === "object" ? row.budget_data : {};

      const validation = validateFundRequestInput({
        type,
        fromAccountId,
        toAccountId,
        amount,
        accounts: liveAccounts,
        note,
        destinationLabel,
      });

      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }

      const requesterName =
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        authUser.email?.split("@")[0] ||
        "Account User";

      let newRequest = createFundRequestRecord({
        type: validation.type,
        fromAccount: validation.fromAccount,
        toAccount: validation.toAccount,
        amount: validation.amount,
        note: validation.note,
        destinationLabel: validation.destinationLabel,
        ownerUserId,
        requesterEmail: authUser.email || "",
        requesterName,
      });

      // Notify Admin(s) via server-side SMTP email
      const adminRecipients = await resolveAdminRecipientEmails(supabase);
      const alertEmail = renderAdminRequestAlertEmail(newRequest);
      const sentAt = new Date().toISOString();

      if (adminRecipients.length > 0) {
        try {
          await sendReportEmail(adminRecipients.join(", "), alertEmail.subject, alertEmail.html);
          newRequest = {
            ...newRequest,
            emailNotifications: {
              ...newRequest.emailNotifications,
              adminAlert: {
                status: "sent",
                recipients: adminRecipients,
                error: null,
                sentAt,
              },
            },
            trail: appendTrailEvent(newRequest, {
              action: "admin_notified",
              actorEmail: "system",
              actorRole: "system",
              timestamp: sentAt,
              summary: "Admin approval email alert sent",
              detail: `Notified ${adminRecipients.join(", ")}`,
            }),
          };
          await logEmailOutcome(supabase, {
            userId: ownerUserId,
            status: "success",
            recipientEmail: adminRecipients.join(", "),
          });
        } catch (mailErr) {
          const reason = mailErr?.message || "Email server unavailable.";
          newRequest = {
            ...newRequest,
            emailNotifications: {
              ...newRequest.emailNotifications,
              adminAlert: {
                status: "failed",
                recipients: adminRecipients,
                error: reason,
                sentAt,
              },
            },
            trail: appendTrailEvent(newRequest, {
              action: "admin_email_failed",
              actorEmail: "system",
              actorRole: "system",
              timestamp: sentAt,
              summary: "In-app alert queued (email alert failed)",
              detail: reason,
            }),
          };
          await logEmailOutcome(supabase, {
            userId: ownerUserId,
            status: "failure",
            errorMessage: reason,
            recipientEmail: adminRecipients.join(", "),
          });
        }
      } else {
        newRequest = {
          ...newRequest,
          emailNotifications: {
            ...newRequest.emailNotifications,
            adminAlert: {
              status: "skipped",
              recipients: [],
              error: "No admin email configured.",
              sentAt,
            },
          },
        };
      }

      const existingRequests = Array.isArray(liveBudgetData.fundRequests)
        ? liveBudgetData.fundRequests
        : [];
      const nextBudgetData = {
        ...liveBudgetData,
        fundRequests: [newRequest, ...existingRequests],
      };

      await saveUserDataRow(supabase, ownerUserId, { budgetData: nextBudgetData });

      return res.status(201).json({
        request: newRequest,
        updatedBudgetData: nextBudgetData,
        emailAlert: newRequest.emailNotifications.adminAlert,
      });
    }

    // ─── PATCH /api/fund-requests (Approve / Reject / Cancel) ──────────────
    if (req.method === "PATCH") {
      const body = await getRequestBody(req);
      const { requestId, ownerUserId: rawOwnerId, action, reviewNote } = body || {};

      if (!requestId || !["approve", "reject", "cancel"].includes(action)) {
        return res.status(400).json({ error: "Valid requestId and action (approve, reject, cancel) are required." });
      }

      const ownerUserId = rawOwnerId ? String(rawOwnerId) : authUser.id;

      if ((action === "approve" || action === "reject") && !isAdmin) {
        return res.status(403).json({
          error: "Only administrators can approve or reject withdrawal and transfer requests.",
        });
      }

      if (action === "cancel" && ownerUserId !== authUser.id && !isAdmin) {
        return res.status(403).json({
          error: "You can only cancel your own pending requests.",
        });
      }

      const row = await loadUserDataRow(supabase, ownerUserId);
      if (!row) {
        return res.status(404).json({ error: "Account record not found." });
      }

      const liveAccounts = Array.isArray(row.accounts) ? row.accounts : [];
      const liveBudgetData = row.budget_data && typeof row.budget_data === "object" ? row.budget_data : {};
      const existingRequests = Array.isArray(liveBudgetData.fundRequests)
        ? liveBudgetData.fundRequests
        : [];
      const targetRequest = existingRequests.find((r) => r.id === requestId);

      if (!targetRequest) {
        return res.status(404).json({ error: "Fund request not found." });
      }

      const actorName =
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        authUser.email?.split("@")[0] ||
        (isAdmin ? "Admin" : "User");

      if (action === "cancel") {
        const result = applyCancelledFundRequest({
          request: targetRequest,
          budgetData: liveBudgetData,
          actorEmail: authUser.email || "",
        });
        if (!result.ok) {
          return res.status(409).json({ error: result.error });
        }
        await saveUserDataRow(supabase, ownerUserId, { budgetData: result.updatedBudgetData });
        return res.status(200).json({
          request: result.updatedRequest,
          updatedBudgetData: result.updatedBudgetData,
          ownerUserId,
        });
      }

      let outcome;
      if (action === "approve") {
        outcome = applyApprovedFundRequest({
          request: targetRequest,
          accounts: liveAccounts,
          budgetData: liveBudgetData,
          approverEmail: authUser.email || "",
          approverName: actorName,
          reviewNote: reviewNote || "",
        });
      } else {
        outcome = applyRejectedFundRequest({
          request: targetRequest,
          budgetData: liveBudgetData,
          approverEmail: authUser.email || "",
          approverName: actorName,
          reviewNote: reviewNote || "",
        });
      }

      if (!outcome.ok) {
        return res.status(409).json({ error: outcome.error });
      }

      // Email requester with final decision (server-side verified requester email)
      let finalRequest = outcome.updatedRequest;
      let finalBudgetData = outcome.updatedBudgetData;
      const recipientEmail = (finalRequest.requesterEmail || "").trim();
      const sentAt = new Date().toISOString();

      if (recipientEmail) {
        const decisionMail = renderRequesterDecisionEmail(finalRequest);
        try {
          await sendReportEmail(recipientEmail, decisionMail.subject, decisionMail.html);
          finalRequest = {
            ...finalRequest,
            emailNotifications: {
              ...finalRequest.emailNotifications,
              requesterDecision: {
                status: "sent",
                recipient: recipientEmail,
                error: null,
                sentAt,
              },
            },
            trail: appendTrailEvent(finalRequest, {
              action: "requester_notified",
              actorEmail: "system",
              actorRole: "system",
              timestamp: sentAt,
              summary: "Decision email sent to requester",
              detail: `Notified ${recipientEmail}`,
            }),
          };
          await logEmailOutcome(supabase, {
            userId: ownerUserId,
            status: "success",
            recipientEmail,
          });
        } catch (mailErr) {
          const reason = mailErr?.message || "Email server unavailable.";
          finalRequest = {
            ...finalRequest,
            emailNotifications: {
              ...finalRequest.emailNotifications,
              requesterDecision: {
                status: "failed",
                recipient: recipientEmail,
                error: reason,
                sentAt,
              },
            },
            trail: appendTrailEvent(finalRequest, {
              action: "requester_email_failed",
              actorEmail: "system",
              actorRole: "system",
              timestamp: sentAt,
              summary: "Decision saved (requester email failed)",
              detail: reason,
            }),
          };
          await logEmailOutcome(supabase, {
            userId: ownerUserId,
            status: "failure",
            errorMessage: reason,
            recipientEmail,
          });
        }

        finalBudgetData = {
          ...finalBudgetData,
          fundRequests: (finalBudgetData.fundRequests || []).map((r) =>
            r.id === finalRequest.id ? finalRequest : r
          ),
        };
      }

      await saveUserDataRow(supabase, ownerUserId, {
        accounts: action === "approve" ? outcome.updatedAccounts : undefined,
        budgetData: finalBudgetData,
      });

      return res.status(200).json({
        request: finalRequest,
        updatedAccounts: action === "approve" ? outcome.updatedAccounts : liveAccounts,
        updatedBudgetData: finalBudgetData,
        ownerUserId,
        requesterEmailStatus: finalRequest.emailNotifications.requesterDecision,
      });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    console.error("[fund-requests API] Error:", err);
    return res.status(500).json({ error: err?.message || "Internal server error." });
  }
}
