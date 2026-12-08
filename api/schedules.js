import { createClient } from "@supabase/supabase-js";
import ws from "ws";
import { resolveSupabaseUrl, resolveSupabaseServiceKey, isPlaceholderEnvValue } from "../mcp/core.js";
import { processSchedule, tick } from "../mcp/scheduler.js";
import { fetchPruFundPrices, mergePruPrices, DEFAULT_PRU_FUNDS_SEED, PRU_FUNDS_URL } from "../mcp/pruFunds.js";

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

/**
 * Extract user_id from the Supabase JWT in the Authorization header.
 */
async function getUserId(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) return null;

  const url = resolveSupabaseUrl();
  const anonKey = !isPlaceholderEnvValue(process.env.VITE_SUPABASE_ANON_KEY)
    ? process.env.VITE_SUPABASE_ANON_KEY.trim()
    : '';
  if (!url || !anonKey) return null;

  const client = createClient(url, anonKey, {
    realtime: {
      transport: ws
    }
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user.id;
}

export default async function handler(req, res) {
  const action = req.query?.action || new URL(req.url, 'http://localhost').searchParams.get('action');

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
        fallbackReason: err.message
      };
    }

    const supabase = getSupabase();
    const userId = supabase ? await getUserId(req) : null;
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
        req.query?.trigger || 'auto-sync'
      );
      await supabase
        .from('user_data')
        .update({
          budget_data: { ...(row?.budget_data || {}), pruFunds: mergedStore },
          updated_at: new Date().toISOString()
        })
        .eq('user_id', userId);
    } else if (supabase) {
      // Unattended background/cron call: update all user_data rows with latest daily NAVPU prices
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
              updated_at: new Date().toISOString()
            })
            .eq('user_id', r.user_id);
        }
      }
    }

    return res.status(200).json({
      ok: true,
      liveFetch,
      ...parsed,
      pruFunds: mergedStore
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
    
    const isCronAuthorized = vercelCronHeader === '1' || 
                             (cronSecret && authHeader === `Bearer ${cronSecret}`) ||
                             !cronSecret; // fallback if no secret set
                             
    if (!isCronAuthorized) {
      return res.status(401).json({ error: 'Unauthorized cron request.' });
    }

    try {
      await tick();
      // Always accumulate daily Pru Life UK NAVPU prices for all user_data rows (zero-touch unattended daily sync)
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
                updated_at: new Date().toISOString()
              })
              .eq('user_id', r.user_id);
            pruSyncedUsers++;
          }
        }
      } catch {
        // Non-fatal if Pru Life website is temporarily unreachable during cron
      }
      return res.status(200).json({ success: true, pruSyncedUsers, message: 'Cron tick & daily PRULink NAVPU sync processed.' });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  const userId = await getUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Not authenticated.' });
  }

  // GET — list logs for a schedule
  if (req.method === 'GET' && action === 'logs') {
    const scheduleId = req.query?.scheduleId || new URL(req.url, 'http://localhost').searchParams.get('scheduleId');
    if (!scheduleId) return res.status(400).json({ error: 'Missing scheduleId' });

    const { data, error } = await supabase
      .from('scheduler_logs')
      .select('*')
      .eq('schedule_id', scheduleId)
      .eq('user_id', userId)
      .order('triggered_at', { ascending: false })
      .limit(10);

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ logs: data || [] });
  }

  // GET — list schedules
  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('report_schedules')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ schedules: data || [] });
  }

  // POST — create schedule or trigger now
  if (req.method === 'POST') {
    const action = req.query?.action || new URL(req.url, 'http://localhost').searchParams.get('action');
    
    // Action: Trigger immediately
    if (action === 'trigger') {
      const id = req.query?.id || new URL(req.url, 'http://localhost').searchParams.get('id');
      if (!id) return res.status(400).json({ error: 'Missing schedule id' });

      const { data: schedule, error: fetchErr } = await supabase
        .from('report_schedules')
        .select('*')
        .eq('id', id)
        .eq('user_id', userId)
        .single();

      if (fetchErr || !schedule) {
        return res.status(404).json({ error: 'Schedule not found' });
      }

      // Process immediately
      await processSchedule(supabase, schedule);
      return res.status(200).json({ success: true, message: 'Report sent immediately!' });
    }

    const { frequency, time, day_of_week, day_of_month, report_range, timezone } = req.body || {};

    if (!frequency) {
      return res.status(400).json({ error: 'Missing required field: frequency' });
    }

    if (!['daily', 'weekly', 'monthly', 'minutes'].includes(frequency)) {
      return res.status(400).json({ error: 'frequency must be daily, weekly, monthly, or minutes' });
    }

    // Time is only required for non-minute schedules
    if (frequency !== 'minutes' && !time) {
      return res.status(400).json({ error: 'Missing required field: time' });
    }

    // Validate time format HH:MM if provided
    if (time && !/^\d{2}:\d{2}$/.test(time)) {
      return res.status(400).json({ error: 'time must be in HH:MM format (24h)' });
    }

    const row = {
      user_id: userId,
      frequency,
      time: frequency === 'minutes' ? '00:00' : time,
      day_of_week: frequency === 'weekly' ? (day_of_week ?? 1) : null,
      day_of_month: frequency === 'monthly' ? (day_of_month ?? 1) : (frequency === 'minutes' ? (day_of_month ?? 15) : null),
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
    return res.status(201).json({ schedule: data });
  }

  // PATCH — toggle enabled
  if (req.method === 'PATCH') {
    const id = req.query?.id || new URL(req.url, 'http://localhost').searchParams.get('id');
    if (!id) return res.status(400).json({ error: 'Missing schedule id' });

    const { enabled } = req.body || {};

    const { data, error } = await supabase
      .from('report_schedules')
      .update({ enabled: Boolean(enabled) })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ schedule: data });
  }

  // DELETE — remove schedule
  if (req.method === 'DELETE') {
    const id = req.query?.id || new URL(req.url, 'http://localhost').searchParams.get('id');
    if (!id) return res.status(400).json({ error: 'Missing schedule id' });

    const { error } = await supabase
      .from('report_schedules')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
