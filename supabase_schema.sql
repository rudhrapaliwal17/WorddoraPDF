-- WordDora PDF — Supabase Schema & Row Level Security (RLS)
-- Note: No custom SESSION_SECRET or password tables. Uses Supabase Auth directly.
-- Owner email for initial admin bootstrap: rudhrapaliwal18@gmail.com

create extension if not exists "pgcrypto";

-- 1. Minimal User Profiles (no raw passwords; minimal fields only)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 2. Admin Roles (granted server-side / SQL only, never writable by normal users)
create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'owner' check (role in ('owner', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.admin_roles enable row level security;

create or replace function public.is_verified_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_roles ar
    where ar.user_id = auth.uid()
  )
  or (
    lower(coalesce(auth.jwt() ->> 'email', '')) = lower('rudhrapaliwal18@gmail.com')
    and coalesce((auth.jwt() -> 'user_metadata' ->> 'email_verified')::boolean, true)
  );
$$;

create policy "Only admins can read admin_roles"
  on public.admin_roles for select
  using (auth.uid() = user_id or public.is_verified_admin());

-- 3. Tool Settings (publicly readable catalog; admin-only writes)
create table if not exists public.tool_settings (
  slug text primary key,
  title text not null,
  description text not null,
  category text not null,
  icon_name text not null,
  sort_order integer not null default 0,
  enabled boolean not null default true,
  max_file_size_mb integer not null default 15,
  max_pages integer not null default 50,
  limitation_note text default '',
  updated_at timestamptz not null default now()
);

alter table public.tool_settings enable row level security;

create policy "Anyone can read tool_settings"
  on public.tool_settings for select
  using (true);

create policy "Only verified admin can modify tool_settings"
  on public.tool_settings for all
  using (public.is_verified_admin())
  with check (public.is_verified_admin());

-- 4. Global App Settings (limits, rate limits, maintenance notice)
create table if not exists public.app_settings (
  id text primary key default 'global',
  max_file_size_mb integer not null default 15,
  max_pages integer not null default 50,
  max_batch_files integer not null default 10,
  rate_limit_per_min integer not null default 20,
  maintenance_notice text not null default '',
  maintenance_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

create policy "Anyone can read app_settings"
  on public.app_settings for select
  using (true);

create policy "Only verified admin can modify app_settings"
  on public.app_settings for all
  using (public.is_verified_admin())
  with check (public.is_verified_admin());

insert into public.app_settings (id) values ('global') on conflict (id) do nothing;

-- 5. Feedback (insert allowed for users/guests via validated endpoint; admin manages status)
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  rating integer not null check (rating >= 1 and rating <= 5),
  category text not null check (category in ('Suggestion', 'Bug Report', 'Conversion Problem', 'General Feedback')),
  message text not null check (char_length(message) between 5 and 2000),
  status text not null default 'Pending' check (status in ('Pending', 'Reviewed', 'Resolved')),
  submission_fingerprint text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.feedback enable row level security;

create policy "Users can insert feedback"
  on public.feedback for insert
  with check (
    (user_id is null or auth.uid() = user_id)
    and status = 'Pending'
  );

create policy "Users can view own feedback and admins view all"
  on public.feedback for select
  using (auth.uid() = user_id or public.is_verified_admin());

create policy "Only verified admin can update feedback"
  on public.feedback for update
  using (public.is_verified_admin())
  with check (public.is_verified_admin());

-- 6. Aggregate Usage Stats (minimal totals only; ZERO filenames or document contents)
create table if not exists public.usage_stats (
  tool_slug text primary key,
  success_count bigint not null default 0,
  failure_count bigint not null default 0,
  last_used_at timestamptz
);

alter table public.usage_stats enable row level security;

create policy "Only verified admin can read usage_stats"
  on public.usage_stats for select
  using (public.is_verified_admin());

-- 7. Admin Audit Logs (no document contents, passwords, or tokens)
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid references auth.users(id) on delete set null,
  admin_email text not null,
  action text not null,
  target text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_audit_logs enable row level security;

create policy "Only verified admin can read or insert audit logs"
  on public.admin_audit_logs for all
  using (public.is_verified_admin())
  with check (public.is_verified_admin());

-- Trigger to auto-create profile on Supabase Auth signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;

  if lower(coalesce(new.email, '')) = lower('rudhrapaliwal18@gmail.com') then
    insert into public.admin_roles (user_id, email, role)
    values (new.id, lower(new.email), 'owner')
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
