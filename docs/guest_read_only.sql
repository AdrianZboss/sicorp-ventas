begin;
create or replace function public.sicorp_commercial_workspace() returns uuid
language sql stable security invoker set search_path='' as $$
select case when auth.uid() is not null and auth.jwt()->'app_metadata'->>'sicorp_commercial'='true' and coalesce(auth.jwt()->'app_metadata'->>'sicorp_control','false')<>'true' then (auth.jwt()->'app_metadata'->>'sicorp_workspace')::uuid else null end
$$;
revoke all on function public.sicorp_commercial_workspace() from public,anon;
grant execute on function public.sicorp_commercial_workspace() to authenticated;
create policy sicorp_history_writer_insert on public.sicorp_history as restrictive for insert to authenticated with check (owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_history_writer_update on public.sicorp_history as restrictive for update to authenticated using (owner_id=(select public.sicorp_commercial_workspace())) with check (owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_history_writer_delete on public.sicorp_history as restrictive for delete to authenticated using (false);
create policy sicorp_pycca_history_writer_insert on public.sicorp_pycca_history as restrictive for insert to authenticated with check (owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_pycca_history_writer_update on public.sicorp_pycca_history as restrictive for update to authenticated using (owner_id=(select public.sicorp_commercial_workspace())) with check (owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_pycca_history_writer_delete on public.sicorp_pycca_history as restrictive for delete to authenticated using (false);
create policy sicorp_sync_requests_writer_insert on public.sicorp_sync_requests as restrictive for insert to authenticated with check (owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_sync_requests_writer_update on public.sicorp_sync_requests as restrictive for update to authenticated using (owner_id=(select public.sicorp_commercial_workspace())) with check (owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_sync_requests_writer_delete on public.sicorp_sync_requests as restrictive for delete to authenticated using (false);
create policy sicorp_pycca_sync_requests_writer_insert on public.sicorp_pycca_sync_requests as restrictive for insert to authenticated with check (owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_pycca_sync_requests_writer_update on public.sicorp_pycca_sync_requests as restrictive for update to authenticated using (owner_id=(select public.sicorp_commercial_workspace())) with check (owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_pycca_sync_requests_writer_delete on public.sicorp_pycca_sync_requests as restrictive for delete to authenticated using (false);
create policy sicorp_registration_events_writer_insert on public.sicorp_registration_events as restrictive for insert to authenticated with check (owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_registration_events_writer_update on public.sicorp_registration_events as restrictive for update to authenticated using (owner_id=(select public.sicorp_commercial_workspace())) with check (owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_registration_events_writer_delete on public.sicorp_registration_events as restrictive for delete to authenticated using (false);
create policy sicorp_sale_batches_writer_insert on public.sicorp_sale_batches as restrictive for insert to authenticated with check (owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_sale_batches_writer_update on public.sicorp_sale_batches as restrictive for update to authenticated using (owner_id=(select public.sicorp_commercial_workspace())) with check (owner_id=(select public.sicorp_commercial_workspace()));
create policy sicorp_sale_batches_writer_delete on public.sicorp_sale_batches as restrictive for delete to authenticated using (false);
create policy sicorp_evidence_writer_insert on storage.objects as restrictive for insert to authenticated with check ((bucket_id<>'sicorp-evidence' or (storage.foldername(name))[1]=(select public.sicorp_commercial_workspace()::text)));
create policy sicorp_evidence_writer_update on storage.objects as restrictive for update to authenticated using ((bucket_id<>'sicorp-evidence' or (storage.foldername(name))[1]=(select public.sicorp_commercial_workspace()::text))) with check ((bucket_id<>'sicorp-evidence' or (storage.foldername(name))[1]=(select public.sicorp_commercial_workspace()::text)));
create policy sicorp_evidence_writer_delete on storage.objects as restrictive for delete to authenticated using (bucket_id<>'sicorp-evidence');
commit;