import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import {
  DEFAULT_APP_SETTINGS,
  TOOL_CATALOG,
  type AdminAuditLog,
  type AdminOverviewData,
  type AppSettings,
  type FeedbackItem,
  type ToolDefinition,
} from '../src/types/pdf.ts';

export const OWNER_ADMIN_EMAIL = (process.env.OWNER_ADMIN_EMAIL || 'rudhrapaliwal18@gmail.com').toLowerCase();

function getSupabaseUrl(): string {
  return (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
}

function getSupabaseAnonKey(): string {
  return (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
}

function getSupabaseServiceRoleKey(): string {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseAnonKey());
}

export function getPublicSupabaseConfig(): { url: string; anonKey: string; configured: boolean; ownerEmail: string } {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  return {
    url,
    anonKey,
    configured: Boolean(url && anonKey),
    ownerEmail: OWNER_ADMIN_EMAIL,
  };
}

function getServiceClient(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const key = getSupabaseServiceRoleKey() || getSupabaseAnonKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getUserScopedClient(accessToken: string): SupabaseClient | null {
  const url = getSupabaseUrl();
  const anon = getSupabaseAnonKey();
  if (!url || !anon) return null;
  return createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function verifyAuthenticatedUser(authHeader?: string): Promise<User | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const client = getServiceClient();
  if (!client) return null;

  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

export async function verifyAdminUser(authHeader?: string): Promise<{ user: User; token: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const user = await verifyAuthenticatedUser(authHeader);
  if (!user || !user.email) return null;

  const emailVerified = Boolean(user.email_confirmed_at || user.user_metadata?.email_verified);
  if (!emailVerified) return null;

  if (user.email.toLowerCase() === OWNER_ADMIN_EMAIL) {
    return { user, token };
  }

  const client = getSupabaseServiceRoleKey() ? getServiceClient() : getUserScopedClient(token);
  if (!client) return null;
  const { data } = await client
    .from('admin_roles')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (data?.role === 'owner' || data?.role === 'admin') {
    return { user, token };
  }
  return null;
}

// Runtime store (used when Supabase is not yet configured, and mirrors DB overrides when configured)
const runtimeToolOverrides = new Map<string, Partial<ToolDefinition>>();
let runtimeAppSettings: AppSettings = { ...DEFAULT_APP_SETTINGS };
const runtimeUsage = new Map<string, { success_count: number; failure_count: number; last_used_at: string | null }>();
const runtimeFeedback: FeedbackItem[] = [];
const runtimeAuditLogs: AdminAuditLog[] = [];

export async function getCatalogAndSettings(): Promise<{
  tools: ToolDefinition[];
  settings: AppSettings;
  supabaseConfigured: boolean;
}> {
  const client = getServiceClient();
  let tools = TOOL_CATALOG.map((t) => ({ ...t, ...(runtimeToolOverrides.get(t.slug) || {}) }));
  let settings: AppSettings = { ...runtimeAppSettings };

  if (client) {
    try {
      const [{ data: toolRows }, { data: appRow }] = await Promise.all([
        client.from('tool_settings').select('*'),
        client.from('app_settings').select('*').eq('id', 'global').maybeSingle(),
      ]);

      if (toolRows && toolRows.length > 0) {
        const bySlug = new Map(toolRows.map((r) => [r.slug, r]));
        tools = tools.map((t) => {
          const r = bySlug.get(t.slug);
          if (!r) return t;
          return {
            ...t,
            title: r.title ?? t.title,
            shortDescription: r.description ?? t.shortDescription,
            category: r.category ?? t.category,
            iconName: r.icon_name ?? t.iconName,
            sortOrder: typeof r.sort_order === 'number' ? r.sort_order : t.sortOrder,
            enabled: typeof r.enabled === 'boolean' ? r.enabled : t.enabled,
            maxFileSizeMb: typeof r.max_file_size_mb === 'number' ? r.max_file_size_mb : t.maxFileSizeMb,
            maxPages: typeof r.max_pages === 'number' ? r.max_pages : t.maxPages,
            limitationNote: r.limitation_note ?? t.limitationNote,
          };
        });
      }

      if (appRow) {
        settings = {
          maxFileSizeMb: appRow.max_file_size_mb ?? settings.maxFileSizeMb,
          maxPages: appRow.max_pages ?? settings.maxPages,
          maxBatchFiles: appRow.max_batch_files ?? settings.maxBatchFiles,
          rateLimitPerMin: appRow.rate_limit_per_min ?? settings.rateLimitPerMin,
          maintenanceEnabled: Boolean(appRow.maintenance_enabled),
          maintenanceNotice: appRow.maintenance_notice ?? '',
        };
      }
    } catch {
      // Fall back to runtime defaults if tables are not yet created
    }
  }

  tools.sort((a, b) => a.sortOrder - b.sortOrder);
  return { tools, settings, supabaseConfigured: isSupabaseConfigured() };
}

export async function recordToolUsage(slug: string, success: boolean): Promise<void> {
  const existing = runtimeUsage.get(slug) || { success_count: 0, failure_count: 0, last_used_at: null };
  const now = new Date().toISOString();
  runtimeUsage.set(slug, {
    success_count: existing.success_count + (success ? 1 : 0),
    failure_count: existing.failure_count + (success ? 0 : 1),
    last_used_at: now,
  });

  if (!getSupabaseServiceRoleKey()) return;
  const client = getServiceClient();
  if (!client) return;

  try {
    const { data: row } = await client.from('usage_stats').select('*').eq('tool_slug', slug).maybeSingle();
    await client.from('usage_stats').upsert({
      tool_slug: slug,
      success_count: Number(row?.success_count || 0) + (success ? 1 : 0),
      failure_count: Number(row?.failure_count || 0) + (success ? 0 : 1),
      last_used_at: now,
    });
  } catch {
    // Non-blocking metrics update
  }
}

export async function submitFeedback(
  payload: { rating: number; category: FeedbackItem['category']; message: string; fingerprint: string },
  userId?: string
): Promise<FeedbackItem> {
  const now = new Date().toISOString();
  const client = getServiceClient();

  if (client) {
    try {
      const { data, error } = await client
        .from('feedback')
        .insert({
          user_id: userId || null,
          rating: payload.rating,
          category: payload.category,
          message: payload.message,
          status: 'Pending',
          submission_fingerprint: payload.fingerprint,
        })
        .select('id, rating, category, message, status, created_at')
        .single();

      if (!error && data) {
        return data as FeedbackItem;
      }
    } catch {
      // Fallback below
    }
  }

  const item: FeedbackItem = {
    id: crypto.randomUUID(),
    rating: payload.rating,
    category: payload.category,
    message: payload.message,
    status: 'Pending',
    created_at: now,
  };
  runtimeFeedback.unshift(item);
  return item;
}

export async function getAdminOverview(token: string, activeTempJobs: number): Promise<AdminOverviewData> {
  const client = getSupabaseServiceRoleKey() ? getServiceClient() : getUserScopedClient(token);
  let registeredUsersCount: number | null = null;
  let usageRows: AdminOverviewData['usageByTool'] = Array.from(runtimeUsage.entries()).map(([tool_slug, v]) => ({
    tool_slug,
    ...v,
  }));

  if (client) {
    try {
      const [{ count }, { data: dbUsage }] = await Promise.all([
        client.from('profiles').select('*', { count: 'exact', head: true }),
        client.from('usage_stats').select('tool_slug, success_count, failure_count, last_used_at'),
      ]);
      if (typeof count === 'number') registeredUsersCount = count;
      if (dbUsage && dbUsage.length > 0) {
        usageRows = dbUsage.map((u) => ({
          tool_slug: u.tool_slug,
          success_count: Number(u.success_count || 0),
          failure_count: Number(u.failure_count || 0),
          last_used_at: u.last_used_at || null,
        }));
      }
    } catch {
      // Ignore if schema not initialized yet
    }
  }

  const totalProcessedJobs = usageRows.reduce((sum, u) => sum + u.success_count, 0);
  const totalFailedJobs = usageRows.reduce((sum, u) => sum + u.failure_count, 0);

  return {
    registeredUsersCount,
    totalProcessedJobs,
    totalFailedJobs,
    activeTempJobs,
    supabaseConfigured: isSupabaseConfigured(),
    usageByTool: usageRows.sort((a, b) => b.success_count - a.success_count),
  };
}

export async function updateToolSettingAdmin(
  token: string,
  adminUser: User,
  slug: string,
  patch: Partial<ToolDefinition>
): Promise<void> {
  const base = TOOL_CATALOG.find((t) => t.slug === slug);
  if (!base) throw new Error('Tool not found');

  const merged = { ...base, ...(runtimeToolOverrides.get(slug) || {}), ...patch };
  runtimeToolOverrides.set(slug, patch);

  const client = getSupabaseServiceRoleKey() ? getServiceClient() : getUserScopedClient(token);
  if (client) {
    await client.from('tool_settings').upsert({
      slug,
      title: merged.title,
      description: merged.shortDescription,
      category: merged.category,
      icon_name: merged.iconName,
      sort_order: merged.sortOrder,
      enabled: merged.enabled,
      max_file_size_mb: merged.maxFileSizeMb,
      max_pages: merged.maxPages,
      limitation_note: merged.limitationNote,
      updated_at: new Date().toISOString(),
    });
  }

  await logAdminAction(token, adminUser, 'UPDATE_TOOL_SETTING', slug, {
    enabled: merged.enabled,
    sortOrder: merged.sortOrder,
    maxFileSizeMb: merged.maxFileSizeMb,
    maxPages: merged.maxPages,
  });
}

export async function updateAppSettingsAdmin(
  token: string,
  adminUser: User,
  patch: Partial<AppSettings>
): Promise<AppSettings> {
  runtimeAppSettings = { ...runtimeAppSettings, ...patch };
  const client = getSupabaseServiceRoleKey() ? getServiceClient() : getUserScopedClient(token);
  if (client) {
    await client.from('app_settings').upsert({
      id: 'global',
      max_file_size_mb: runtimeAppSettings.maxFileSizeMb,
      max_pages: runtimeAppSettings.maxPages,
      max_batch_files: runtimeAppSettings.maxBatchFiles,
      rate_limit_per_min: runtimeAppSettings.rateLimitPerMin,
      maintenance_enabled: runtimeAppSettings.maintenanceEnabled,
      maintenance_notice: runtimeAppSettings.maintenanceNotice,
      updated_at: new Date().toISOString(),
    });
  }
  await logAdminAction(token, adminUser, 'UPDATE_APP_SETTINGS', 'global', patch as Record<string, unknown>);
  return runtimeAppSettings;
}

export async function listFeedbackAdmin(token: string): Promise<FeedbackItem[]> {
  const client = getSupabaseServiceRoleKey() ? getServiceClient() : getUserScopedClient(token);
  if (client) {
    try {
      const { data } = await client
        .from('feedback')
        .select('id, rating, category, message, status, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (data) return data as FeedbackItem[];
    } catch {
      // fallback
    }
  }
  return runtimeFeedback;
}

export async function updateFeedbackStatusAdmin(
  token: string,
  adminUser: User,
  id: string,
  status: FeedbackItem['status']
): Promise<void> {
  const client = getSupabaseServiceRoleKey() ? getServiceClient() : getUserScopedClient(token);
  if (client) {
    await client.from('feedback').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
  }
  const idx = runtimeFeedback.findIndex((f) => f.id === id);
  if (idx >= 0) runtimeFeedback[idx].status = status;

  await logAdminAction(token, adminUser, 'UPDATE_FEEDBACK_STATUS', id, { status });
}

export async function listAuditLogsAdmin(token: string): Promise<AdminAuditLog[]> {
  const client = getSupabaseServiceRoleKey() ? getServiceClient() : getUserScopedClient(token);
  if (client) {
    try {
      const { data } = await client
        .from('admin_audit_logs')
        .select('id, admin_email, action, target, details, created_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (data) return data as AdminAuditLog[];
    } catch {
      // fallback
    }
  }
  return runtimeAuditLogs;
}

export async function logAdminAction(
  token: string,
  adminUser: User,
  action: string,
  target: string,
  details: Record<string, unknown>
): Promise<void> {
  const now = new Date().toISOString();
  const entry: AdminAuditLog = {
    id: crypto.randomUUID(),
    admin_email: adminUser.email || 'unknown',
    action,
    target,
    details,
    created_at: now,
  };
  runtimeAuditLogs.unshift(entry);

  const client = getSupabaseServiceRoleKey() ? getServiceClient() : getUserScopedClient(token);
  if (!client) return;
  try {
    await client.from('admin_audit_logs').insert({
      admin_user_id: adminUser.id,
      admin_email: entry.admin_email,
      action,
      target,
      details,
    });
  } catch {
    // Non-blocking audit log
  }
}
