/* Censor by Mimi source guide: Versioned database migration defining persistent schema and access-control behavior for the platform. */
-- Core Censor by Mimi schema. Domain-level policy events can reveal browsing activity;
-- they contain no URL paths or user content and are retained for 90 days.

create or replace function public.is_valid_domain(value text)
returns boolean language plpgsql immutable strict set search_path = pg_catalog
as $$
declare label text;
begin
  if length(value) < 3 or length(value) > 253 or value <> lower(value) then return false; end if;
  if position('.' in value) = 0 or value ~ '[^a-z0-9.-]' then return false; end if;
  foreach label in array string_to_array(value,'.') loop
    if length(label) < 1 or length(label) > 63 or label !~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?$' then return false; end if;
  end loop;
  if split_part(value,'.',array_length(string_to_array(value,'.'),1)) !~ '[a-z]' then return false; end if;
  return true;
end $$;

create or replace function public.is_valid_category_rules(value jsonb)
returns boolean language plpgsql immutable strict set search_path = pg_catalog
as $$
declare rule record;
begin
  if jsonb_typeof(value) <> 'object' then return false; end if;
  for rule in select * from jsonb_each_text(value) loop
    if rule.value not in ('allow','block','pending') then return false; end if;
  end loop;
  return true;
exception when others then return false;
end $$;

create table if not exists public.administrators (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'administrator' check (role = 'administrator'),
  account_status text not null default 'active' check (account_status in ('active','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 1 and 100),
  description text not null default '',
  enabled boolean not null default false,
  default_decision text not null default 'block' check (default_decision in ('allow','block','pending')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 100),
  device_type text not null check (length(device_type) between 1 and 60),
  registration_status text not null default 'pending' check (registration_status in ('pending','active','revoked')),
  deployment_mode text not null check (deployment_mode in ('private_dns','vpn')),
  credential_hash text,
  enrollment_expires_at timestamptz,
  last_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (credential_hash is null or credential_hash ~ '^[a-f0-9]{64}$'),
  check (registration_status <> 'active' or credential_hash is not null)
);

create table if not exists public.websites (
  id uuid primary key default gen_random_uuid(),
  domain text not null unique check (public.is_valid_domain(domain)),
  classification text check (classification is null or length(classification) between 1 and 120),
  confidence numeric(5,4) check (confidence is null or confidence between 0 and 1),
  source text check (source is null or length(source) <= 120),
  verified_at timestamptz,
  review_status text not null default 'pending' check (review_status in ('unreviewed','pending','verified','rejected')),
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.policies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  category_rules jsonb not null default '{}'::jsonb check (public.is_valid_category_rules(category_rules)),
  default_behavior text not null check (default_behavior in ('allow','block','temporary_allow')),
  confidence_threshold numeric(4,3) not null default 0.8 check (confidence_threshold between 0.5 and 0.99),
  temporary_allow_minutes integer check (temporary_allow_minutes is null or temporary_allow_minutes between 1 and 1440),
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (default_behavior <> 'temporary_allow' or temporary_allow_minutes is not null)
);
create unique index if not exists policies_one_enabled_idx on public.policies(enabled) where enabled;

-- A temporary allow is a sliding lease per domain. Continued requests renew the window;
-- once it expires, unknown traffic stays blocked until classification or a policy change.
create table if not exists public.temporary_allow_leases (
  domain text primary key check (public.is_valid_domain(domain)),
  policy_id uuid not null references public.policies(id) on delete cascade,
  policy_updated_at timestamptz not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.temporary_allow_leases enable row level security;
revoke all on public.temporary_allow_leases from anon, authenticated;
grant all on public.temporary_allow_leases to service_role;

create or replace function public.refresh_temporary_allow_lease(
  p_domain text,
  p_policy_id uuid,
  p_policy_updated_at timestamptz,
  p_duration_minutes integer
)
returns table (expires_at timestamptz, allowed boolean)
language plpgsql security definer set search_path = public, pg_catalog
as $$
declare lease public.temporary_allow_leases%rowtype;
begin
  if not public.is_valid_domain(p_domain) or p_duration_minutes not between 1 and 1440 then
    raise exception 'Invalid temporary allow lease parameters.';
  end if;
  insert into public.temporary_allow_leases as current_lease(domain,policy_id,policy_updated_at,expires_at,updated_at)
  values(p_domain,p_policy_id,p_policy_updated_at,now()+make_interval(mins=>p_duration_minutes),now())
  on conflict(domain) do update set
    policy_id=excluded.policy_id,
    policy_updated_at=excluded.policy_updated_at,
    expires_at=case
      when current_lease.policy_id is distinct from excluded.policy_id
        or current_lease.policy_updated_at is distinct from excluded.policy_updated_at
        or current_lease.expires_at > now()
      then now()+make_interval(mins=>p_duration_minutes)
      else current_lease.expires_at
    end,
    updated_at=now()
  returning current_lease.* into lease;
  return query select lease.expires_at, lease.expires_at > now();
end $$;
revoke all on function public.refresh_temporary_allow_lease(text,uuid,timestamptz,integer) from public, anon, authenticated;
grant execute on function public.refresh_temporary_allow_lease(text,uuid,timestamptz,integer) to service_role;

create or replace function public.clear_policy_temporary_allow_leases()
returns trigger language plpgsql security definer set search_path = public
as $$ begin
  delete from public.temporary_allow_leases where policy_id = old.id;
  return new;
end $$;
drop trigger if exists clear_policy_temporary_allow_leases on public.policies;
create trigger clear_policy_temporary_allow_leases after update on public.policies
for each row when (
  old.default_behavior is distinct from new.default_behavior
  or old.temporary_allow_minutes is distinct from new.temporary_allow_minutes
  or old.enabled is distinct from new.enabled
  or old.category_rules is distinct from new.category_rules
  or old.confidence_threshold is distinct from new.confidence_threshold
) execute function public.clear_policy_temporary_allow_leases();
revoke all on function public.clear_policy_temporary_allow_leases() from public, anon, authenticated;
grant execute on function public.clear_policy_temporary_allow_leases() to service_role;

create table if not exists public.domain_overrides (
  id uuid primary key default gen_random_uuid(),
  domain text not null unique check (public.is_valid_domain(domain)),
  decision text not null check (decision in ('allow','block')),
  created_by uuid not null default auth.uid() references public.administrators(id) on delete restrict,
  reason text check (reason is null or length(reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (length(event_type) between 1 and 80),
  domain text check (domain is null or length(domain) between 3 and 253),
  action_taken text not null check (length(action_taken) between 1 and 40),
  classification_result text check (classification_result is null or length(classification_result) <= 120),
  device_id uuid references public.devices(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.system_settings (
  setting_name text primary key check (length(setting_name) between 1 and 100),
  setting_value jsonb not null default 'null'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.administrators(id) on delete set null
);

create index if not exists devices_status_sync_idx on public.devices(registration_status,last_sync_at desc);
create unique index if not exists devices_credential_hash_unique_idx on public.devices(credential_hash) where credential_hash is not null;
create index if not exists websites_classification_idx on public.websites(classification,review_status);
create index if not exists websites_updated_idx on public.websites(updated_at desc);
create index if not exists overrides_decision_idx on public.domain_overrides(decision);
create index if not exists activity_created_idx on public.activity_logs(created_at desc);
create index if not exists activity_action_created_idx on public.activity_logs(action_taken,created_at desc);
create index if not exists activity_domain_idx on public.activity_logs(domain) where domain is not null;

create or replace function public.is_active_administrator()
returns boolean language sql stable security definer set search_path = public, auth
as $$ select exists(select 1 from public.administrators a where a.id = auth.uid() and a.account_status = 'active') $$;
revoke all on function public.is_active_administrator() from public;
grant execute on function public.is_active_administrator() to authenticated;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at = now(); return new; end $$;

do $$ declare table_name text; begin
  foreach table_name in array array['administrators','categories','devices','websites','policies','domain_overrides','system_settings'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', table_name);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', table_name);
  end loop;
end $$;

-- Store a small audit event for administrator changes without copying changed values or secrets.

create or replace function public.audit_admin_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  entity_id uuid;
  old_row jsonb;
  new_row jsonb;
begin
  -- Convert records to JSONB so this function can safely
  -- handle different table structures.
  old_row := to_jsonb(old);
  new_row := to_jsonb(new);

  -- Skip device audit events when no relevant device
  -- configuration changed.
  if tg_table_name = 'devices' and tg_op = 'UPDATE'
     and old_row -> 'name' is not distinct from new_row -> 'name'
     and old_row -> 'device_type' is not distinct from new_row -> 'device_type'
     and old_row -> 'registration_status' is not distinct from new_row -> 'registration_status'
     and old_row -> 'deployment_mode' is not distinct from new_row -> 'deployment_mode'
     and old_row -> 'credential_hash' is not distinct from new_row -> 'credential_hash'
     and old_row -> 'enrollment_expires_at' is not distinct from new_row -> 'enrollment_expires_at'
     and old_row -> 'revoked_at' is not distinct from new_row -> 'revoked_at' then
    return new;
  end if;

  if tg_op = 'DELETE' then
    entity_id := nullif(old_row ->> 'id', '')::uuid;
  else
    entity_id := nullif(new_row ->> 'id', '')::uuid;
  end if;

  insert into public.activity_logs(
    event_type,
    action_taken,
    classification_result
  )
  values (
    'administrator_change',
    lower(tg_op),
    tg_table_name || ':' ||
    coalesce(
      entity_id::text,
      new_row ->> 'setting_name',
      old_row ->> 'setting_name',
      'setting'
    )
  );

  if tg_op = 'DELETE' then
    return old;
  else
    return new;
  end if;
end;
$$;


do $$ declare table_name text; begin
  foreach table_name in array array['categories','policies','domain_overrides','devices'] loop
    execute format('drop trigger if exists audit_admin_change on public.%I', table_name);
    execute format('create trigger audit_admin_change after insert or update or delete on public.%I for each row execute function public.audit_admin_change()', table_name);
  end loop;
end $$;
drop trigger if exists audit_system_setting_change on public.system_settings;
create trigger audit_system_setting_change after insert or update or delete on public.system_settings for each row execute function public.audit_admin_change();

alter table public.administrators enable row level security;
alter table public.categories enable row level security;
alter table public.devices enable row level security;
alter table public.websites enable row level security;
alter table public.policies enable row level security;
alter table public.domain_overrides enable row level security;
alter table public.activity_logs enable row level security;
alter table public.system_settings enable row level security;

create policy "administrators read own record" on public.administrators for select to authenticated using(id=auth.uid() and account_status='active');
create policy "administrators read categories" on public.categories for select to authenticated using(public.is_active_administrator());
create policy "administrators manage categories" on public.categories for all to authenticated using(public.is_active_administrator()) with check(public.is_active_administrator());
create policy "administrators read devices" on public.devices for select to authenticated using(public.is_active_administrator());
create policy "administrators read websites" on public.websites for select to authenticated using(public.is_active_administrator());
create policy "administrators read policies" on public.policies for select to authenticated using(public.is_active_administrator());
create policy "administrators manage policies" on public.policies for all to authenticated using(public.is_active_administrator()) with check(public.is_active_administrator());
create policy "administrators read overrides" on public.domain_overrides for select to authenticated using(public.is_active_administrator());
create policy "administrators insert overrides" on public.domain_overrides for insert to authenticated with check(public.is_active_administrator() and created_by=auth.uid());
create policy "administrators update overrides" on public.domain_overrides for update to authenticated using(public.is_active_administrator()) with check(public.is_active_administrator());
create policy "administrators delete overrides" on public.domain_overrides for delete to authenticated using(public.is_active_administrator());
create policy "administrators read activity" on public.activity_logs for select to authenticated using(public.is_active_administrator());
create policy "administrators read settings" on public.system_settings for select to authenticated using(public.is_active_administrator());
create policy "administrators manage settings" on public.system_settings for all to authenticated using(public.is_active_administrator()) with check(public.is_active_administrator() and (updated_by is null or updated_by=auth.uid()));

grant select on public.administrators to authenticated;
grant select,insert,update on public.categories to authenticated;
grant select on public.devices,public.websites,public.activity_logs to authenticated;
grant select,insert,update,delete on public.domain_overrides to authenticated;
grant select,insert,update on public.policies to authenticated;
grant select,insert,update on public.system_settings to authenticated;

insert into public.categories(name,description,enabled,default_decision) values
  ('Adult content','Explicit and adult websites',false,'block'),
  ('Gambling','Online betting and casino websites',false,'block'),
  ('Fraud & phishing','Deceptive websites and credential theft',false,'block'),
  ('Malware','Malware distribution and command infrastructure',false,'block'),
  ('Illegal content','Administrator-defined restricted content',false,'block'),
  ('Other restricted','Additional administrator-defined categories',false,'block')
on conflict(name) do nothing;

-- This migration intentionally does not create or enable a filtering policy. An administrator
-- must choose unknown-domain behavior and category decisions before policy evaluation can enforce anything.
