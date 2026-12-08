import { createClient } from '@supabase/supabase-js';

const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const isPlaceholderValue = (val) =>
  !val ||
  /your-(supabase-)?project|your-(supabase-)?anon-key|placeholder/i.test(val);

function deriveSupabaseUrlFromJwt(token) {
  if (!token || typeof token !== 'string') return '';
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return '';
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded));
    if (payload?.iss === 'supabase' && typeof payload?.ref === 'string' && /^[a-z0-9]{10,40}$/.test(payload.ref)) {
      return `https://${payload.ref}.supabase.co`;
    }
  } catch {
    return '';
  }
  return '';
}

const supabaseUrl = !isPlaceholderValue(rawSupabaseUrl)
  ? rawSupabaseUrl.trim()
  : deriveSupabaseUrlFromJwt(supabaseAnonKey);

export const isSupabaseConfigured = Boolean(
  !isPlaceholderValue(supabaseUrl) &&
  !isPlaceholderValue(supabaseAnonKey)
);

if (!isSupabaseConfigured) {
  console.warn(
    'Supabase credentials are not configured. The app will run in local demo mode.'
  );
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder-project.supabase.co',
  supabaseAnonKey || 'placeholder-key'
);
