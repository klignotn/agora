-- Regras de acesso que consultavam tabelas sem permissão de leitura para o navegador
-- (readings e profiles.is_staff) passam a usar funções security definer.

create function reading_allowed(p_reading uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from readings r join profiles p on p.id = auth.uid()
     where r.id = p_reading and r.grade_level <= p.grade_level
  );
$$;

create function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_staff from profiles where id = auth.uid()), false);
$$;

revoke execute on function reading_allowed(uuid), is_staff() from public, anon;
grant execute on function reading_allowed(uuid), is_staff() to authenticated;

drop policy "marcar leitura" on reading_progress;
create policy "marcar leitura" on reading_progress for insert to authenticated
  with check (profile_id = auth.uid() and reading_allowed(reading_id));

drop policy "staff lê monografias" on storage.objects;
create policy "staff lê monografias" on storage.objects for select to authenticated
  using (bucket_id = 'monografias' and public.is_staff());
