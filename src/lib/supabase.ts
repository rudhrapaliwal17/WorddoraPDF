import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let cachedConfig: { url: string; anonKey: string; configured: boolean; ownerEmail: string } | null = null;

export async function getSupabaseRuntimeConfig(): Promise<{
  url: string;
  anonKey: string;
  configured: boolean;
  ownerEmail: string;
}> {
  if (cachedConfig) return cachedConfig;

  const envUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

  if (envUrl && envKey) {
    cachedConfig = {
      url: envUrl,
      anonKey: envKey,
      configured: true,
      ownerEmail: 'rudhrapaliwal18@gmail.com',
    };
    return cachedConfig;
  }

  try {
    const res = await fetch('/api/config/public');
    if (res.ok) {
      const data = await res.json();
      cachedConfig = {
        url: data.url || '',
        anonKey: data.anonKey || '',
        configured: Boolean(data.configured),
        ownerEmail: data.ownerEmail || 'rudhrapaliwal18@gmail.com',
      };
      return cachedConfig;
    }
  } catch {
    // Fall back to unconfigured state
  }

  cachedConfig = {
    url: '',
    anonKey: '',
    configured: false,
    ownerEmail: 'rudhrapaliwal18@gmail.com',
  };
  return cachedConfig;
}

export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (cachedClient) return cachedClient;
  const cfg = await getSupabaseRuntimeConfig();
  if (!cfg.configured || !cfg.url || !cfg.anonKey) return null;

  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return cachedClient;
}
