-- Append-only registration events, with the same access restrictions as store histories.
create table public.sicorp_registration_events (
 owner_id uuid not null default auth.uid() references auth.users(id),
 store text not null check(store in ('deprati','pycca')),
 id uuid not null,
 registered_at timestamptz not null,
 sale_date date not null,
 units integer not null check(units between 1 and 1000000),
 primary key(owner_id,store,id)
);
create index sicorp_registration_recent on public.sicorp_registration_events(owner_id,store,registered_at desc);
alter table public.sicorp_registration_events enable row level security;
revoke all on public.sicorp_registration_events from public,anon,authenticated;
grant select,insert on public.sicorp_registration_events to authenticated;
create policy sicorp_registration_select on public.sicorp_registration_events for select to authenticated using(owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'sicorp_admin')='true');
create policy sicorp_registration_insert on public.sicorp_registration_events for insert to authenticated with check(owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'sicorp_admin')='true');
create function public.sicorp_sync_with_events(p_store text,p_expected bigint,p_records jsonb,p_request uuid,p_events jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb; u uuid:=auth.uid();
begin
 if u is null or coalesce(auth.jwt()->'app_metadata'->>'sicorp_admin','')<>'true' then raise insufficient_privilege; end if;
 if p_store is null or p_store not in ('deprati','pycca') or p_events is null or jsonb_typeof(p_events)<>'array' or jsonb_array_length(p_events)>100 then raise exception 'Invalid event payload'; end if;
 if p_store='deprati' then result:=public.sicorp_sync_commit(p_expected,p_records,p_request);
 else result:=public.sicorp_pycca_sync_commit(p_expected,p_records,p_request); end if;
 if (result->>'applied')::boolean then
  insert into public.sicorp_registration_events(owner_id,store,id,registered_at,sale_date,units)
  select u,p_store,(x->>'id')::uuid,(x->>'registered_at')::timestamptz,(x->>'sale_date')::date,(x->>'units')::integer
  from jsonb_array_elements(p_events) x on conflict(owner_id,store,id) do nothing;
 end if;
 return result;
end $$;
revoke all on function public.sicorp_sync_with_events(text,bigint,jsonb,uuid,jsonb) from public,anon;
grant execute on function public.sicorp_sync_with_events(text,bigint,jsonb,uuid,jsonb) to authenticated;
