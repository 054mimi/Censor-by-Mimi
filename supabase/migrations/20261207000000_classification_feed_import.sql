/* Censor by Mimi source guide: Versioned database migration defining persistent schema and access-control behavior for the platform. */
-- Imports administrator-selected self-hosted catalog data through a service-role-only RPC.
-- Existing verified classifications are immutable to feed imports.
-- Correct the original escaped-dot expression as well, for projects that already ran the base migration.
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

create or replace function public.import_classification_feed(
  p_records jsonb,
  p_source text,
  p_trusted boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  entry jsonb;
  domain_value text;
  category_value text;
  confidence_value numeric;
  updated_id uuid;
  imported_count integer := 0;
  protected_count integer := 0;
  review_status_value text;
  verified_at_value timestamptz;
begin
  if p_source is null or length(btrim(p_source)) not between 1 and 120
     or p_source ~ '[[:cntrl:]]' then
    raise exception 'Feed source must be 1 to 120 printable characters.';
  end if;
  if p_trusted is null or p_records is null or jsonb_typeof(p_records) <> 'array' then
    raise exception 'Feed must contain between 1 and 500 records.';
  end if;
  if jsonb_array_length(p_records) not between 1 and 500 then
    raise exception 'Feed must contain between 1 and 500 records.';
  end if;

  review_status_value := case when p_trusted then 'verified' else 'pending' end;
  verified_at_value := case when p_trusted then now() else null end;
  for entry in select value from jsonb_array_elements(p_records) as records(value) loop
    if jsonb_typeof(entry) is distinct from 'object'
       or jsonb_typeof(entry->'domain') is distinct from 'string'
       or jsonb_typeof(entry->'category') is distinct from 'string'
       or jsonb_typeof(entry->'confidence') is distinct from 'number' then
      raise exception 'Feed records require domain, category, and numeric confidence fields.';
    end if;
    domain_value := entry->>'domain';
    category_value := entry->>'category';
    confidence_value := (entry->>'confidence')::numeric;
    if public.is_valid_domain(domain_value) is not true
       or length(category_value) not between 1 and 100
       or confidence_value < 0 or confidence_value > 1
       or not exists(select 1 from public.categories c where c.name = category_value) then
      raise exception 'Feed contains an invalid domain, category, or confidence value.';
    end if;

    updated_id := null;
    insert into public.websites as current_website
      (domain,classification,confidence,source,review_status,verified_at,last_checked_at)
    values
      (domain_value,category_value,confidence_value,btrim(p_source),review_status_value,verified_at_value,now())
    on conflict(domain) do update set
      classification = excluded.classification,
      confidence = excluded.confidence,
      source = excluded.source,
      review_status = excluded.review_status,
      verified_at = excluded.verified_at,
      last_checked_at = now()
    where current_website.review_status <> 'verified'
    returning id into updated_id;

    if updated_id is null then
      protected_count := protected_count + 1;
    else
      imported_count := imported_count + 1;
    end if;
  end loop;

  insert into public.activity_logs(event_type,action_taken,classification_result)
  values('classification_feed_import','imported',left(btrim(p_source)||':'||imported_count||' imported; '||protected_count||' verified records preserved',120));

  return jsonb_build_object('imported',imported_count,'verifiedPreserved',protected_count,'trusted',p_trusted,'source',btrim(p_source));
end;
$$;

revoke all on function public.import_classification_feed(jsonb,text,boolean) from public, anon, authenticated;
grant execute on function public.import_classification_feed(jsonb,text,boolean) to service_role;
