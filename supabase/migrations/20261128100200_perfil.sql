-- Perfil do membro: foto, leituras feitas, monografias, diário, requisitos para o próximo grau.

-- ---------- Leituras feitas ----------

create table reading_progress (
  profile_id  uuid not null references profiles (id) on delete cascade,
  reading_id  uuid not null references readings (id) on delete cascade,
  read_at     timestamptz not null default now(),
  primary key (profile_id, reading_id)
);

alter table reading_progress enable row level security;
create policy "minhas leituras" on reading_progress for select to authenticated using (profile_id = auth.uid());
create policy "marcar leitura" on reading_progress for insert to authenticated with check (
  profile_id = auth.uid()
  and exists (select 1 from readings r join profiles p on p.id = auth.uid()
               where r.id = reading_id and r.grade_level <= p.grade_level)
);
create policy "desmarcar leitura" on reading_progress for delete to authenticated using (profile_id = auth.uid());
revoke update on reading_progress from anon, authenticated;

-- ---------- Monografias do membro ----------
-- O membro escreve (texto e/ou arquivo) e envia. O staff (por enquanto no Table Editor) muda para
-- "em_leitura" e depois "passa" ou "ainda_nao", com uma devolutiva. Só "ainda não" é negativo.

create table member_monographs (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references profiles (id) on delete cascade,
  grade_level   int not null references grades (level),
  title         text not null default '' check (length(title) <= 200),
  body          text not null default '' check (length(body) <= 100000),
  file_path     text,                         -- bucket "monografias": "<profile_id>/<arquivo>"
  status        text not null default 'rascunho'
                check (status in ('rascunho', 'enviada', 'em_leitura', 'passa', 'ainda_nao')),
  feedback      text,                         -- devolutiva (perguntas dos leitores, não nota)
  submitted_at  timestamptz,
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index member_monographs_profile_idx on member_monographs (profile_id, grade_level);

-- O membro só mexe em rascunhos e em textos devolvidos com "ainda não", e só pode mandá-los para "enviada".
create function guard_member_monograph() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  staff boolean := coalesce((select is_staff from profiles where id = auth.uid()), false);
begin
  new.updated_at := now();
  if auth.uid() is null or staff then
    if new.status in ('passa', 'ainda_nao') and old.status is distinct from new.status then
      new.reviewed_at := now();
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('rascunho', 'enviada') then
      raise exception 'Status inválido.' using errcode = '42501';
    end if;
    if new.grade_level > (select grade_level from profiles where id = auth.uid()) then
      raise exception 'Este grau ainda não foi aberto para você.' using errcode = '42501';
    end if;
  else
    if old.status not in ('rascunho', 'ainda_nao') then
      raise exception 'Esta monografia já foi enviada e não pode mais ser alterada.' using errcode = '42501';
    end if;
    if new.status not in ('rascunho', 'enviada') then
      raise exception 'Status inválido.' using errcode = '42501';
    end if;
    new.grade_level := old.grade_level;
  end if;

  if new.status = 'enviada' then
    if length(trim(new.title)) = 0 or (length(trim(new.body)) < 200 and new.file_path is null) then
      raise exception 'Para enviar, dê um título e escreva o texto (ou anexe o arquivo).' using errcode = '23514';
    end if;
    new.submitted_at := now();
  end if;
  return new;
end;
$$;

create trigger member_monographs_guard
  before insert or update on member_monographs
  for each row execute function guard_member_monograph();

alter table member_monographs enable row level security;
create policy "minhas monografias" on member_monographs for select to authenticated using (profile_id = auth.uid());
create policy "criar monografia" on member_monographs for insert to authenticated with check (profile_id = auth.uid());
create policy "editar monografia" on member_monographs for update to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy "apagar rascunho" on member_monographs for delete to authenticated
  using (profile_id = auth.uid() and status = 'rascunho');
revoke insert, update on member_monographs from anon, authenticated;
grant insert (profile_id, grade_level, title, body, file_path, status) on member_monographs to authenticated;
grant update (title, body, file_path, status) on member_monographs to authenticated;

-- ---------- Diário de estudo (privado) ----------

create table journal_entries (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references profiles (id) on delete cascade default auth.uid(),
  grade_level  int references grades (level),
  body         text not null check (length(body) between 1 and 20000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index journal_entries_profile_idx on journal_entries (profile_id, created_at desc);

alter table journal_entries enable row level security;
create policy "meu diário" on journal_entries for all to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- ---------- Arquivos: foto e monografias ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', false, 2 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp']),
  ('monografias', 'monografias', false, 10 * 1024 * 1024, array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.oasis.opendocument.text'])
on conflict (id) do nothing;

-- Cada pessoa só mexe na própria pasta ("<id>/...") nos dois buckets; o staff lê todas as monografias.
create policy "minha pasta: ler" on storage.objects for select to authenticated using (
  bucket_id in ('avatars', 'monografias') and (storage.foldername(name))[1] = auth.uid()::text
);
create policy "minha pasta: enviar" on storage.objects for insert to authenticated with check (
  bucket_id in ('avatars', 'monografias') and (storage.foldername(name))[1] = auth.uid()::text
);
create policy "minha pasta: trocar" on storage.objects for update to authenticated using (
  bucket_id in ('avatars', 'monografias') and (storage.foldername(name))[1] = auth.uid()::text
);
create policy "minha pasta: apagar" on storage.objects for delete to authenticated using (
  bucket_id in ('avatars', 'monografias') and (storage.foldername(name))[1] = auth.uid()::text
);
create policy "staff lê monografias" on storage.objects for select to authenticated using (
  bucket_id = 'monografias' and exists (select 1 from public.profiles where id = auth.uid() and is_staff)
);

-- ---------- Perfil e requisitos ----------

/** Luas cheias (encontros da tabela meetings) desde uma data até hoje. */
create function moons_since(p_since timestamptz) returns int
language sql stable security definer set search_path = public as $$
  select count(distinct date)::int from meetings
   where date > (p_since at time zone 'America/Sao_Paulo')::date
     and date <= today_br();
$$;

/**
 * Requisitos para sair do grau atual e subir ao próximo.
 * Cada item: { key, label, done (true/false/null = informativo), detail }.
 */
create function my_requirements() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me        profiles;
  g         grades;
  nxt       grades;
  moons     int;
  total     int;
  done_n    int;
  mono      text;
  items     jsonb := '[]'::jsonb;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select * into g from grades where level = me.grade_level;
  select * into nxt from grades where level = me.grade_level + 1;
  if nxt.level is null then
    return jsonb_build_object('next', null, 'items', items, 'ready', false);
  end if;

  moons := moons_since(me.grade_since);
  if g.min_moons > 0 then
    items := items || jsonb_build_object('key', 'luas', 'done', moons >= g.min_moons,
      'label', format('Pelo menos %s luas cheias no grau', g.min_moons),
      'detail', format('%s de %s', least(moons, g.min_moons), g.min_moons));
  end if;

  select count(*), count(rp.reading_id) into total, done_n
    from readings r
    left join reading_progress rp on rp.reading_id = r.id and rp.profile_id = me.id
   where r.grade_level = me.grade_level and r.layer = 'central';
  if total > 0 then
    items := items || jsonb_build_object('key', 'leituras', 'done', done_n >= total,
      'label', 'Leituras centrais do grau', 'detail', format('%s de %s marcadas como lidas', done_n, total));
  end if;

  if g.requires_monograph then
    select status into mono from member_monographs
     where profile_id = me.id and grade_level = me.grade_level
     order by case status when 'passa' then 0 when 'em_leitura' then 1 when 'enviada' then 2
                          when 'ainda_nao' then 3 else 4 end
     limit 1;
    items := items || jsonb_build_object('key', 'monografia', 'done', coalesce(mono = 'passa', false),
      'label', 'Prova do grau (monografia) com "passa"',
      'detail', case mono
        when 'passa' then 'Passa'
        when 'em_leitura' then 'Em leitura pelos colegas'
        when 'enviada' then 'Enviada, aguardando leitura'
        when 'ainda_nao' then 'Devolvida com "ainda não": reveja e envie de novo'
        when 'rascunho' then 'Rascunho, ainda não enviada'
        else 'Ainda não começada' end);
  end if;

  if not nxt.is_free then
    items := items || jsonb_build_object('key', 'assinatura', 'done', has_active_subscription(),
      'label', 'Assinatura ativa', 'detail', 'Exigida do Grau II em diante');
  end if;

  items := items || jsonb_build_object('key', 'senha', 'done', null,
    'label', 'Senha do grau', 'detail', 'Entregue no rito de abertura do próximo selo');

  return jsonb_build_object(
    'next', jsonb_build_object('level', nxt.level, 'name', nxt.name, 'sphere', nxt.sphere, 'symbol', nxt.symbol),
    'items', items,
    'ready', not exists (select 1 from jsonb_array_elements(items) i where (i ->> 'done') = 'false')
  );
end;
$$;

/** Perfil completo da conta logada (sem as notas do staff). */
create function my_profile() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(p) - 'staff_notes' || jsonb_build_object(
    'email', u.email,
    'subgrade', subgrade_for(p.grade_level, p.grade_since),
    'moons_in_grade', moons_since(p.grade_since),
    'subscribed', has_active_subscription(),
    'subscription', (
      select jsonb_build_object('status', m.status, 'plan', m.plan, 'paid_until', m.paid_until,
                                'joined_at', m.joined_at, 'payment_method', m.payment_method)
        from members m where lower(m.email) = lower(u.email)
       order by (m.status = 'ativo') desc, m.created_at desc limit 1),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('from', h.from_level, 'to', h.to_level, 'at', h.created_at) order by h.created_at)
        from grade_history h where h.profile_id = p.id), '[]'::jsonb)
  )
  from profiles p
  join auth.users u on u.id = p.id
  where p.id = auth.uid();
$$;

revoke execute on function guard_member_monograph(), moons_since(timestamptz) from public, anon, authenticated;
revoke execute on function my_requirements(), my_profile() from public, anon;
grant execute on function my_requirements(), my_profile() to authenticated;
