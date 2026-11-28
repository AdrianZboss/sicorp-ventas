-- Additive permissions for the existing workspace; no records are copied or removed.
begin;
create or replace function public.sicorp_commercial_workspace() returns uuid
language sql stable security invoker set search_path='' as $$
 select case
  when auth.uid() is null or auth.jwt()->'app_metadata'->>'sicorp_control'='true' then null
  when auth.jwt()->'app_metadata'->>'sicorp_commercial'='true' then (auth.jwt()->'app_metadata'->>'sicorp_workspace')::uuid
  when auth.jwt()->'app_metadata'->>'sicorp_admin'='true' then auth.uid()
  else null end
$$;
revoke all on function public.sicorp_commercial_workspace() from public,anon;
grant execute on function public.sicorp_commercial_workspace() to authenticated;
create policy sicorp_history_shared_read on public.sicorp_history for select to authenticated using ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_history_shared_insert on public.sicorp_history for insert to authenticated with check ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_history_shared_update on public.sicorp_history for update to authenticated using ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace())) with check ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_history_control_read on public.sicorp_history for select to authenticated using ((select auth.jwt()->'app_metadata'->>'sicorp_control')='true' and coalesce((select auth.jwt()->'app_metadata'->>'sicorp_admin'),'false')<>'true' and owner_id::text=(select auth.jwt()->'app_metadata'->>'sicorp_workspace'));
create policy sicorp_pycca_history_shared_read on public.sicorp_pycca_history for select to authenticated using ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_pycca_history_shared_insert on public.sicorp_pycca_history for insert to authenticated with check ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_pycca_history_shared_update on public.sicorp_pycca_history for update to authenticated using ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace())) with check ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_pycca_history_control_read on public.sicorp_pycca_history for select to authenticated using ((select auth.jwt()->'app_metadata'->>'sicorp_control')='true' and coalesce((select auth.jwt()->'app_metadata'->>'sicorp_admin'),'false')<>'true' and owner_id::text=(select auth.jwt()->'app_metadata'->>'sicorp_workspace'));
create policy sicorp_sync_requests_shared_read on public.sicorp_sync_requests for select to authenticated using ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_sync_requests_shared_insert on public.sicorp_sync_requests for insert to authenticated with check ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_pycca_sync_requests_shared_read on public.sicorp_pycca_sync_requests for select to authenticated using ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_pycca_sync_requests_shared_insert on public.sicorp_pycca_sync_requests for insert to authenticated with check ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_registration_events_shared_read on public.sicorp_registration_events for select to authenticated using ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_registration_events_shared_insert on public.sicorp_registration_events for insert to authenticated with check ((select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_evidence_shared_read on storage.objects for select to authenticated using (bucket_id='sicorp-evidence' and (select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and (storage.foldername(name))[1]=(select public.sicorp_commercial_workspace()::text));
create policy sicorp_evidence_shared_insert on storage.objects for insert to authenticated with check (bucket_id='sicorp-evidence' and (select auth.jwt()->'app_metadata'->>'sicorp_commercial')='true' and (storage.foldername(name))[1]=(select public.sicorp_commercial_workspace()::text));
create or replace function public.sicorp_sync_commit(p_expected bigint,p_records jsonb,p_request uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare u uuid := public.sicorp_commercial_workspace(); s public.sicorp_history%rowtype; prev public.sicorp_sync_requests%rowtype;
begin
 if u is null then raise insufficient_privilege; end if;
 if p_expected is null or p_expected<0 or p_request is null or p_records is null or jsonb_typeof(p_records)<>'object' or octet_length(p_records::text)>2097152 then raise exception 'Invalid sync payload'; end if;
 insert into public.sicorp_history(owner_id) values(u) on conflict do nothing;
 select * into strict s from public.sicorp_history where owner_id=u for update;
 select * into prev from public.sicorp_sync_requests where owner_id=u and request_id=p_request;
 if found then
  if prev.payload_hash<>md5(p_records::text) then raise exception 'Request ID reused'; end if;
  return jsonb_build_object('applied',true,'revision',prev.revision);
 end if;
 if s.revision<>p_expected then return jsonb_build_object('applied',false,'revision',s.revision,'records',s.records); end if;
 update public.sicorp_history set records=p_records,revision=s.revision+1,updated_at=now() where owner_id=u;
 insert into public.sicorp_sync_requests(owner_id,request_id,revision,payload_hash) values(u,p_request,s.revision+1,md5(p_records::text));
 return jsonb_build_object('applied',true,'revision',s.revision+1);
end $$;
revoke all on function public.sicorp_sync_commit(bigint,jsonb,uuid) from public,anon;
grant execute on function public.sicorp_sync_commit(bigint,jsonb,uuid) to authenticated;
create or replace function public.sicorp_pycca_sync_commit(p_expected bigint,p_records jsonb,p_request uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare u uuid := public.sicorp_commercial_workspace(); s public.sicorp_pycca_history%rowtype; prev public.sicorp_pycca_sync_requests%rowtype;
begin
 if u is null then raise insufficient_privilege; end if;
 if p_expected is null or p_expected<0 or p_request is null or p_records is null or jsonb_typeof(p_records)<>'object' or octet_length(p_records::text)>2097152 then raise exception 'Invalid sync payload'; end if;
 insert into public.sicorp_pycca_history(owner_id) values(u) on conflict do nothing;
 select * into strict s from public.sicorp_pycca_history where owner_id=u for update;
 select * into prev from public.sicorp_pycca_sync_requests where owner_id=u and request_id=p_request;
 if found then
  if prev.payload_hash<>md5(p_records::text) then raise exception 'Request ID reused'; end if;
  return jsonb_build_object('applied',true,'revision',prev.revision);
 end if;
 if s.revision<>p_expected then return jsonb_build_object('applied',false,'revision',s.revision,'records',s.records); end if;
 update public.sicorp_pycca_history set records=p_records,revision=s.revision+1,updated_at=now() where owner_id=u;
 insert into public.sicorp_pycca_sync_requests(owner_id,request_id,revision,payload_hash) values(u,p_request,s.revision+1,md5(p_records::text));
 return jsonb_build_object('applied',true,'revision',s.revision+1);
end $$;
revoke all on function public.sicorp_pycca_sync_commit(bigint,jsonb,uuid) from public,anon;
grant execute on function public.sicorp_pycca_sync_commit(bigint,jsonb,uuid) to authenticated;
create or replace function public.sicorp_sync_with_events(p_store text,p_expected bigint,p_records jsonb,p_request uuid,p_events jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb; u uuid := public.sicorp_commercial_workspace();
begin
 if u is null then raise insufficient_privilege; end if;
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

-- Set only the two new accounts' server-owned metadata; preserve the original account.
do $$
declare w uuid;
begin
 select id into strict w from auth.users where email='admin@sicorp-ventas.example.com';
 if (select count(*) from auth.users where email in ('personal@sicorp-ventas.example.com','control@sicorp-ventas.example.com') and email_confirmed_at is not null) <> 2 then raise exception 'Missing confirmed accounts'; end if;
 update auth.users set raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)||jsonb_build_object('sicorp_commercial',true,'sicorp_admin',false,'sicorp_control',false,'sicorp_workspace',w::text) where email='personal@sicorp-ventas.example.com';
 update auth.users set raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)||jsonb_build_object('sicorp_commercial',false,'sicorp_admin',false,'sicorp_control',true,'sicorp_workspace',w::text) where email='control@sicorp-ventas.example.com';
end $$;
commit;
