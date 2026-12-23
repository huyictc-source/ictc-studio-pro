-- ============================================================================
-- ICTC Studio Pro — Level 2 License Management & Usage Analytics Schema
-- Run this entire script once in Supabase -> SQL Editor
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Customer Licenses Table
create table if not exists public.licenses (
  id uuid primary key default gen_random_uuid(),
  license_key text unique not null,
  customer_name text not null,
  studio_name text default '',
  phone text default '',
  email text default '',
  plan text not null default 'pro' check (plan in ('trial', 'pro', 'studio', 'lifetime')),
  max_devices integer not null default 2 check (max_devices >= 1 and max_devices <= 50),
  status text not null default 'active' check (status in ('active', 'revoked', 'expired')),
  expires_at timestamptz,
  notes text default '',
  created_at timestamptz not null default now()
);

-- 2. Activated Devices Table (tracks exact machines & online status)
create table if not exists public.device_activations (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.licenses(id) on delete cascade,
  hwid text not null,
  machine_name text default '',
  os_info text default '',
  app_version text default '',
  is_blocked boolean not null default false,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (license_id, hwid)
);

-- 3. Anonymous Feature Usage Events (NO photos, NO filenames)
create table if not exists public.usage_events (
  id bigint generated always as identity primary key,
  license_id uuid references public.licenses(id) on delete set null,
  hwid text not null,
  event_type text not null,
  app_version text default '',
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activations_last_seen on public.device_activations (last_seen_at desc);
create index if not exists idx_events_created_at on public.usage_events (created_at desc);
create index if not exists idx_events_type on public.usage_events (event_type);

-- Enable Row Level Security (clients can ONLY call the safe RPCs below, never read other customers' rows)
alter table public.licenses enable row level security;
alter table public.device_activations enable row level security;
alter table public.usage_events enable row level security;

-- 4. RPC: Activate or verify a license key from ICTC Studio Pro desktop app
create or replace function public.activate_license(
  p_key text,
  p_hwid text,
  p_machine text default '',
  p_os text default '',
  p_version text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lic public.licenses%rowtype;
  v_dev public.device_activations%rowtype;
  v_count integer;
begin
  select * into v_lic
  from public.licenses
  where upper(trim(license_key)) = upper(trim(p_key));

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Mã bản quyền không tồn tại.');
  end if;

  if v_lic.status = 'revoked' then
    return jsonb_build_object('ok', false, 'error', 'Mã bản quyền này đã bị khóa.');
  end if;

  if v_lic.expires_at is not null and v_lic.expires_at < now() then
    update public.licenses set status = 'expired' where id = v_lic.id and status = 'active';
    return jsonb_build_object('ok', false, 'error', 'Mã bản quyền đã hết hạn sử dụng.');
  end if;

  select * into v_dev
  from public.device_activations
  where license_id = v_lic.id and hwid = p_hwid;

  if found then
    if v_dev.is_blocked then
      return jsonb_build_object('ok', false, 'error', 'Thiết bị này đã bị quản trị viên chặn truy cập.');
    end if;
    update public.device_activations
    set machine_name = coalesce(nullif(p_machine, ''), machine_name),
        os_info = coalesce(nullif(p_os, ''), os_info),
        app_version = coalesce(nullif(p_version, ''), app_version),
        last_seen_at = now()
    where id = v_dev.id;
  else
    select count(*) into v_count
    from public.device_activations
    where license_id = v_lic.id and is_blocked = false;

    if v_count >= v_lic.max_devices then
      return jsonb_build_object(
        'ok', false,
        'error', format('Mã bản quyền đã đạt giới hạn %s/%s máy. Hãy liên hệ quản trị để gỡ máy cũ.', v_count, v_lic.max_devices)
      );
    end if;

    insert into public.device_activations (license_id, hwid, machine_name, os_info, app_version)
    values (v_lic.id, p_hwid, p_machine, p_os, p_version);
  end if;

  select count(*) into v_count
  from public.device_activations
  where license_id = v_lic.id and is_blocked = false;

  insert into public.usage_events (license_id, hwid, event_type, app_version)
  values (v_lic.id, p_hwid, 'app_open', p_version);

  return jsonb_build_object(
    'ok', true,
    'license_key', v_lic.license_key,
    'customer_name', v_lic.customer_name,
    'studio_name', v_lic.studio_name,
    'plan', v_lic.plan,
    'expires_at', v_lic.expires_at,
    'devices_used', v_count,
    'max_devices', v_lic.max_devices
  );
end;
$$;

-- 5. RPC: Log lightweight usage event / heartbeat from desktop app
create or replace function public.log_usage_event(
  p_key text,
  p_hwid text,
  p_event text,
  p_version text default '',
  p_meta jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lic_id uuid;
begin
  select id into v_lic_id
  from public.licenses
  where upper(trim(license_key)) = upper(trim(coalesce(p_key, '')));

  if v_lic_id is not null then
    update public.device_activations
    set last_seen_at = now(), app_version = coalesce(nullif(p_version, ''), app_version)
    where license_id = v_lic_id and hwid = p_hwid;
  end if;

  insert into public.usage_events (license_id, hwid, event_type, app_version, meta)
  values (v_lic_id, p_hwid, p_event, p_version, coalesce(p_meta, '{}'::jsonb));

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.activate_license(text, text, text, text, text) to anon, authenticated;
grant execute on function public.log_usage_event(text, text, text, text, jsonb) to anon, authenticated;
