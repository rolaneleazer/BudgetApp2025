import { createClient } from "@supabase/supabase-js";
import ws from "ws";
import { resolveSupabaseUrl, resolveSupabaseServiceKey, isPlaceholderEnvValue } from "../mcp/core.js";
import { processSchedule, tick } from "../mcp/scheduler.js";
import { verifyAdmin, getRequestBody } from "../mcp/admin.js";
import { fetchPruFundPrices, mergePruPrices, DEFAULT_PRU_FUNDS_SEED, PRU_FUNDS_URL } from "../mcp/pruFunds.js";
import { normalizeEmailTemplate } from "../src/lib/emailTemplate.js";

function getSupabase() {
  const url = resolveSupabaseUrl();
  const key = resolveSupabaseServiceKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    realtime: { transport: ws },
  });
}

/**
 * Extract authenticated Supabase user from Authorization Bearer JWT.
 */
async function getAuthenticatedUser(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) return null;

  const url = resolveSupabaseUrl();
  const anonKey = !isPlaceholderEnvValue(process.env.VITE_SUPABASE_ANON_KEY)
    ? process.env.VITE_SUPABASE_ANON_KEY.trim()
    : '';
  if (!url || !anonKey) return null;

  const client = createClient(url, anonKey, {
    realtime: { transport: ws },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

/**
 * Build a map of userId -> { email, fullName } for admin schedule & log enrichment.
 */
async function fetchUserDirectory(supabase) {
  const map = new Map();
  try {
    const { data, error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (!error && Array.isArray(data?.users)) {
      data.users.forEach((u) => {
        map.set(u.id, {
          email: u.email || '',
          fullName: u.user_metadata?.full_name || u.user_metadata?.name || u.email?.split('@')[0] || '',
        });
      });
    }
  } catch {
    // Non-fatal fallback
  }
  return map;
}

export default async function handler(req, res) {
  const parsedUrl = new URL(req.url, 'http://localhost');
  const action = req.query?.action || parsedUrl.searchParams.get('action');

  // GET or POST — Fetch latest Pru Life UK PRULink NAVPU prices
  if ((req.method === 'GET' || req.method === 'POST') && action === 'pru_prices') {
    let parsed;
    let liveFetch = true;
    try {
      parsed = await fetchPruFundPrices();
    } catch (err) {
      liveFetch = false;
      parsed = {
        funds: DEFAULT_PRU_FUNDS_SEED,
        dates: ['2026-11-10', '2026-11-11'],
        source: PRU_FUNDS_URL,
        fetchedAt: new Date().toISOString(),
        fallbackReason: err.message,
      };
    }

    const supabase = getSupabase();
    const authUser = supabase ? await getAuthenticatedUser(req) : null;
    const userId = authUser?.id || null;
    let mergedStore = null;
    if (supabase && userId) {
      const { data: row } = await supabase
        .from('user_data')
        .select('budget_data')
        .eq('user_id', userId)
        .maybeSingle();
      const prevStore = row?.budget_data?.pruFunds || {};
      mergedStore = mergePruPrices(
        prevStore,
        parsed,
        liveFetch ? 'website' : 'seed',
        req.query?.trigger || parsedUrl.searchParams.get('trigger') || 'auto-sync'
      );
      await supabase
        .from('user_data')
        .update({
          budget_data: { ...(row?.budget_data || {}), pruFunds: mergedStore },
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId);
    } else if (supabase) {
      const { data: rows } = await supabase.from('user_data').select('user_id, budget_data');
      if (Array.isArray(rows)) {
        for (const r of rows) {
          const prevStore = r?.budget_data?.pruFunds || {};
          const nextPru = mergePruPrices(
            prevStore,
            parsed,
            liveFetch ? 'website' : 'seed',
            'unattended-daily-cron'
          );
          mergedStore = nextPru;
          await supabase
            .from('user_data')
            .update({
              budget_data: { ...(r?.budget_data || {}), pruFunds: nextPru },
              updated_at: new Date().toISOString(),
            })
            .eq('user_id', r.user_id);
        }
      }
    }

    return res.status(200).json({
      ok: true,
      liveFetch,
      ...parsed,
      pruFunds: mergedStore,
    });
  }

  const supabase = getSupabase();
  if (!supabase) {
    return res.status(500).json({ error: 'Supabase not configured on server.' });
  }

  // GET or POST — Run cron tick (does not require standard user auth)
  if ((req.method === 'POST' || req.method === 'GET') && action === 'tick') {
    const vercelCronHeader = req.headers['x-vercel-cron'];
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.authorization;

    const isCronAuthorized =
      vercelCronHeader === '1' ||
      (cronSecret && authHeader === `Bearer ${cronSecret}`) ||
      !cronSecret;

    if (!isCronAuthorized) {
      return res.status(401).json({ error: 'Unauthorized cron request.' });
    }

    try {
      await tick();
      let pruSyncedUsers = 0;
      try {
        const parsed = await fetchPruFundPrices();
        const { data: rows } = await supabase.from('user_data').select('user_id, budget_data');
        if (Array.isArray(rows)) {
          for (const r of rows) {
            const prevPru = r?.budget_data?.pruFunds || {};
            const nextPru = mergePruPrices(prevPru, parsed, 'website', 'daily-vercel-cron');
            await supabase
              .from('user_data')
              .update({
                budget_data: { ...(r?.budget_data || {}), pruFunds: nextPru },
                updated_at: new Date().toISOString(),
              })
              .eq('user_id', r.user_id);
            pruSyncedUsers++;
          }
        }
      } catch {
        // Non-fatal
      }
      return res.status(200).json({
        success: true,
        pruSyncedUsers,
        message: 'Cron tick & daily PRULink NAVPU sync processed.',
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  // Require authenticated user for all schedule, delivery log, and template operations
  const authUser = await getAuthenticatedUser(req);
  if (!authUser) {
    return res.status(401).json({ error: 'Not authenticated.' });
  }
  const userId = authUser.id;
  const adminCheck = await verifyAdmin(req);
  const isAdmin = Boolean(adminCheck?.authorized);

  // ─── GET DELIVERY LOGS (ALL OR BY SCHEDULE / USER) ─────────────────────────
  if (req.method === 'GET' && action === 'logs') {
    const scheduleId = req.query?.scheduleId || parsedUrl.searchParams.get('scheduleId');
    const scope = req.query?.scope || parsedUrl.searchParams.get('scope');
    const filterUserId = req.query?.userId || parsedUrl.searchParams.get('userId');
    const limitParam = Math.min(200, Math.max(10, Number(req.query?.limit || parsedUrl.searchParams.get('limit') || 100)));

    let query = supabase
      .from('scheduler_logs')
      .select('*')
      .order('triggered_at', { ascending: false })
      .limit(limitParam);

    if (scheduleId) {
      query = query.eq('schedule_id', scheduleId);
    }

    if (isAdmin && scope === 'all') {
      if (filterUserId && filterUserId !== 'all') {
        query = query.eq('user_id', filterUserId);
      }
    } else {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });

    const dir = isAdmin ? await fetchUserDirectory(supabase) : new Map();
    const enriched = (data || []).map((row) => {
      const u = dir.get(row.user_id);
      return {
        ...row,
        user_name: u?.fullName || (row.user_id === userId ? (authUser.user_metadata?.full_name || authUser.email?.split('@')[0]) : ''),
        recipient_email: row.recipient_email || u?.email || (row.user_id === userId ? authUser.email : ''),
      };
    });

    return res.status(200).json({ logs: enriched, isAdmin });
  }

  // ─── GET / PUT EMAIL CONTENT TEMPLATE (SELF OR ADMIN TARGET USER) ──────────
  if (action === 'template' && (req.method === 'GET' || req.method === 'PUT')) {
    const body = req.method === 'PUT' ? await getRequestBody(req) : {};
    const requestedTargetId =
      req.query?.targetUserId ||
      parsedUrl.searchParams.get('targetUserId') ||
      body.targetUserId ||
      userId;

    if (requestedTargetId !== userId && !isAdmin) {
      return res.status(403).json({ error: 'Only admins can access another user email template.' });
    }

    const { data: row, error: fetchErr } = await supabase
      .from('user_data')
      .select('user_id, budget_data, accounts, debts, major_expenses, credits')
      .eq('user_id', requestedTargetId)
      .maybeSingle();

    if (fetchErr) return res.status(500).json({ error: fetchErr.message });

    if (req.method === 'GET') {
      const dir = isAdmin ? await fetchUserDirectory(supabase) : new Map();
      const targetMeta = dir.get(requestedTargetId);
      const template = normalizeEmailTemplate(row?.budget_data?.emailTemplate);
      return res.status(200).json({
        targetUserId: requestedTargetId,
        targetEmail: targetMeta?.email || (requestedTargetId === userId ? authUser.email : ''),
        targetName:
          targetMeta?.fullName ||
          (requestedTargetId === userId ? (authUser.user_metadata?.full_name || authUser.email?.split('@')[0]) : ''),
        template,
        previewUserData: row || {},
      });
    }

    // PUT — Save normalized email template into target user's budget_data
    const normalized = normalizeEmailTemplate(body.template);
    const nextBudgetData = {
      ...(row?.budget_data || {}),
      emailTemplate: normalized,
    };

    if (row) {
      const { error: updErr } = await supabase
        .from('user_data')
        .update({
          budget_data: nextBudgetData,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', requestedTargetId);
      if (updErr) return res.status(500).json({ error: updErr.message });
    } else {
      const { error: insErr } = await supabase.from('user_data').insert({
        user_id: requestedTargetId,
        budget_data: nextBudgetData,
        updated_at: new Date().toISOString(),
      });
      if (insErr) return res.status(500).json({ error: insErr.message });
    }

    return res.status(200).json({ success: true, template: normalized, targetUserId: requestedTargetId });
  }

  // ─── GET LIST SCHEDULES (SELF OR ADMIN ALL ACCOUNTS) ───────────────────────
  if (req.method === 'GET') {
    const scope = req.query?.scope || parsedUrl.searchParams.get('scope');
    let query = supabase
      .from('report_schedules')
      .select('*')
      .order('created_at', { ascending: false });

    if (!(isAdmin && scope === 'all')) {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });

    const dir = isAdmin ? await fetchUserDirectory(supabase) : new Map();
    const enriched = (data || []).map((sched) => {
      const u = dir.get(sched.user_id);
      return {
        ...sched,
        user_email: u?.email || (sched.user_id === userId ? authUser.email : ''),
        user_name: u?.fullName || (sched.user_id === userId ? (authUser.user_metadata?.full_name || authUser.email?.split('@')[0]) : ''),
      };
    });

    return res.status(200).json({ schedules: enriched, isAdmin });
  }

  // ─── POST CREATE SCHEDULE OR TRIGGER NOW ───────────────────────────────────
  if (req.method === 'POST') {
    // Action: Trigger immediately
    if (action === 'trigger') {
      const id = req.query?.id || parsedUrl.searchParams.get('id');
      if (!id) return res.status(400).json({ error: 'Missing schedule id' });

      let fetchQuery = supabase.from('report_schedules').select('*').eq('id', id);
      if (!isAdmin) {
        fetchQuery = fetchQuery.eq('user_id', userId);
      }

      const { data: schedule, error: fetchErr } = await fetchQuery.single();
      if (fetchErr || !schedule) {
        return res.status(404).json({ error: 'Schedule not found' });
      }

      const result = await processSchedule(supabase, schedule);
      if (result.status !== 'success') {
        return res.status(500).json({
          success: false,
          status: 'failure',
          error: result.errorMessage || 'Failed to send scheduled email.',
          recipientEmail: result.email,
        });
      }
      return res.status(200).json({
        success: true,
        status: 'success',
        recipientEmail: result.email,
        message: `Report delivered to ${result.email}!`,
      });
    }

    const body = await getRequestBody(req);
    const { frequency, time, day_of_week, day_of_month, report_range, timezone, targetUserId } = body || {};

    const effectiveUserId = targetUserId && targetUserId !== userId ? targetUserId : userId;
    if (effectiveUserId !== userId && !isAdmin) {
      return res.status(403).json({ error: 'Only admins can create schedules for other users.' });
    }

    if (!frequency) {
      return res.status(400).json({ error: 'Missing required field: frequency' });
    }
    if (!['daily', 'weekly', 'monthly', 'minutes'].includes(frequency)) {
      return res.status(400).json({ error: 'frequency must be daily, weekly, monthly, or minutes' });
    }
    if (frequency !== 'minutes' && !time) {
      return res.status(400).json({ error: 'Missing required field: time' });
    }
    if (time && !/^\d{2}:\d{2}$/.test(time)) {
      return res.status(400).json({ error: 'time must be in HH:MM format (24h)' });
    }

    const row = {
      user_id: effectiveUserId,
      frequency,
      time: frequency === 'minutes' ? '00:00' : time,
      day_of_week: frequency === 'weekly' ? (day_of_week ?? 1) : null,
      day_of_month:
        frequency === 'monthly'
          ? (day_of_month ?? 1)
          : frequency === 'minutes'
            ? (day_of_month ?? 15)
            : null,
      report_range: report_range || 'current',
      timezone: timezone || 'Asia/Manila',
      enabled: true,
    };

    const { data, error } = await supabase
      .from('report_schedules')
      .insert(row)
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });

    const dir = isAdmin ? await fetchUserDirectory(supabase) : new Map();
    const u = dir.get(data.user_id);
    return res.status(201).json({
      schedule: {
        ...data,
        user_email: u?.email || (data.user_id === userId ? authUser.email : ''),
        user_name: u?.fullName || (data.user_id === userId ? (authUser.user_metadata?.full_name || authUser.email?.split('@')[0]) : ''),
      },
    });
  }

  // ─── PATCH TOGGLE ENABLED ──────────────────────────────────────────────────
  if (req.method === 'PATCH') {
    const id = req.query?.id || parsedUrl.searchParams.get('id');
    if (!id) return res.status(400).json({ error: 'Missing schedule id' });

    const body = await getRequestBody(req);
    const { enabled } = body || {};

    let updQuery = supabase
      .from('report_schedules')
      .update({ enabled: Boolean(enabled) })
      .eq('id', id);

    if (!isAdmin) {
      updQuery = updQuery.eq('user_id', userId);
    }

    const { data, error } = await updQuery.select().single();
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ schedule: data });
  }

  // ─── DELETE REMOVE SCHEDULE ────────────────────────────────────────────────
  if (req.method === 'DELETE') {
    const id = req.query?.id || parsedUrl.searchParams.get('id');
    if (!id) return res.status(400).json({ error: 'Missing schedule id' });

    let delQuery = supabase.from('report_schedules').delete().eq('id', id);
    if (!isAdmin) {
      delQuery = delQuery.eq('user_id', userId);
    }

    const { error } = await delQuery;
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
