-- Residents may read only the reports they personally submitted.
drop policy if exists resident_reports_select_own on public.resident_reports;
create policy resident_reports_select_own
on public.resident_reports
for select
to authenticated
using (
  user_id = (select auth.uid())
  and public.has_any_role(array['villager']::text[])
);

-- Enable live updates for safety messages and resident report status changes.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='safety_messages'
  ) then alter publication supabase_realtime add table public.safety_messages; end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='resident_reports'
  ) then alter publication supabase_realtime add table public.resident_reports; end if;
end $$;
