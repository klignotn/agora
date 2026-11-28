-- Fase 4: painel da equipe com login do Supabase Auth, papéis e histórico de alterações.
--
-- Papéis: fundador (tudo), acolhimento (membros, turmas, relações), escada (provas e conteúdo de
-- estudo), ritos (encontros, debates e turmas), membros (membros e assinaturas). O primeiro
-- fundador entra com um código de uso único guardado em settings ('founder_claim_code').

create table staff_roles (
  profile_id  uuid not null references profiles (id) on delete cascade,
  role        text not null check (role in ('fundador', 'acolhimento', 'escada', 'ritos', 'membros')),
  granted_at  timestamptz not null default now(),
  granted_by  uuid references profiles (id),
  primary key (profile_id, role)
);
alter table staff_roles enable row level security;

/** A conta logada tem algum destes papéis? (fundador sempre tem) */
create function has_role(p_roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff_roles where profile_id = auth.uid() and (role = 'fundador' or role = any (p_roles)));
$$;

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff_roles where profile_id = auth.uid());
$$;

-- profiles.is_staff acompanha staff_roles (usado na regra das provas).
create function sync_staff_flag() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  alvo uuid := coalesce(new.profile_id, old.profile_id);
begin
  update profiles set is_staff = exists (select 1 from staff_roles where profile_id = alvo),
         staff_area = (select initcap(role) from staff_roles where profile_id = alvo and role <> 'fundador' order by granted_at limit 1)
   where id = alvo;
  return null;
end;
$$;
create trigger staff_roles_sync after insert or delete on staff_roles for each row execute function sync_staff_flag();

/** Primeiro fundador: código de uso único (settings.founder_claim_code), só enquanto não há fundador. */
create function claim_founder(p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare
  codigo text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if exists (select 1 from staff_roles where role = 'fundador') then
    raise exception 'Já existe fundador. Peça a ele para te dar um papel.' using errcode = '42501';
  end if;
  select value into codigo from settings where key = 'founder_claim_code';
  if codigo is null or trim(p_code) <> codigo then
    raise exception 'Código incorreto.' using errcode = '42501';
  end if;
  insert into staff_roles (profile_id, role, granted_by) values (auth.uid(), 'fundador', auth.uid());
  delete from settings where key = 'founder_claim_code';
end;
$$;

/** Papéis da conta logada (vazio = não é da equipe). */
create function staff_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'roles', coalesce((select jsonb_agg(role order by role) from staff_roles where profile_id = auth.uid()), '[]'::jsonb),
    'founder_exists', exists (select 1 from staff_roles where role = 'fundador'),
    'claimable', exists (select 1 from settings where key = 'founder_claim_code'));
$$;

-- ---------- Histórico de alterações ----------

create table audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor       uuid,
  table_name  text not null,
  op          text not null,
  row_id      text,
  old_data    jsonb,
  new_data    jsonb
);
create index audit_log_at_idx on audit_log (at desc);
alter table audit_log enable row level security;

create function audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  antigo jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  novo   jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' and antigo = novo then return null; end if;
  insert into audit_log (actor, table_name, op, row_id, old_data, new_data)
  values (auth.uid(), tg_table_name, tg_op,
          coalesce(novo ->> 'id', antigo ->> 'id', novo ->> 'profile_id', antigo ->> 'profile_id', novo ->> 'key', antigo ->> 'key', novo ->> 'code', antigo ->> 'code'),
          antigo, novo);
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'relationships', 'members', 'coupons', 'meetings', 'settings', 'texts', 'readings',
                           'lessons', 'debates', 'monograph_reviews', 'staff_roles', 'swap_requests', 'grades', 'removal_queue']
  loop
    execute format('create trigger audit_%1$s after insert or update or delete on %1$I for each row execute function audit_trigger()', t);
  end loop;
end $$;

-- ---------- Regras de acesso por papel ----------

-- Conteúdo de estudo: escada; encontros e debates: ritos. A equipe toda lê.
create policy "equipe lê" on texts    for select to authenticated using (is_staff());
create policy "equipe lê" on readings for select to authenticated using (is_staff());
create policy "equipe lê" on lessons  for select to authenticated using (is_staff());
create policy "equipe lê" on debates  for select to authenticated using (is_staff());
create policy "escada edita" on texts    for all to authenticated using (has_role(array['escada'])) with check (has_role(array['escada']));
create policy "escada edita" on readings for all to authenticated using (has_role(array['escada'])) with check (has_role(array['escada']));
create policy "escada edita" on lessons  for all to authenticated using (has_role(array['escada'])) with check (has_role(array['escada']));
create policy "ritos edita" on debates  for all to authenticated using (has_role(array['ritos'])) with check (has_role(array['ritos']));
create policy "ritos edita" on meetings for all to authenticated using (has_role(array['ritos'])) with check (has_role(array['ritos']));
grant select, insert, update, delete on texts, readings, lessons, debates, meetings to authenticated;

-- Assinaturas: membros (e fundador).
create policy "membros lê" on members for select to authenticated using (has_role(array['membros']));
create policy "membros atualiza" on members for update to authenticated using (has_role(array['membros'])) with check (has_role(array['membros']));
create policy "membros: remoção" on removal_queue for all to authenticated using (has_role(array['membros'])) with check (has_role(array['membros']));
create policy "membros: cupons" on coupons for all to authenticated using (has_role(array['membros'])) with check (has_role(array['membros']));
create policy "membros: ajustes" on settings for all to authenticated
  using (has_role(array['membros']) and key <> 'founder_claim_code') with check (has_role(array['membros']) and key <> 'founder_claim_code');
grant select, update on members to authenticated;
grant select, insert, update, delete on removal_queue, coupons, settings to authenticated;

-- Pedidos de troca: acolhimento.
create policy "acolhimento: trocas" on swap_requests for all to authenticated using (has_role(array['acolhimento'])) with check (has_role(array['acolhimento']));
grant update on swap_requests to authenticated;

-- Papéis e histórico: só o fundador.
create policy "fundador: papéis" on staff_roles for all to authenticated using (has_role(array[]::text[])) with check (has_role(array[]::text[]));
create policy "ver os próprios papéis" on staff_roles for select to authenticated using (profile_id = auth.uid());
create policy "fundador: histórico" on audit_log for select to authenticated using (has_role(array[]::text[]));
grant select, insert, delete on staff_roles to authenticated;
grant select on audit_log to authenticated;

-- Storage: escada sobe e troca os PDFs e áudios dos textos.
create policy "escada envia textos" on storage.objects for insert to authenticated
  with check (bucket_id = 'textos' and public.has_role(array['escada']));
create policy "escada troca textos" on storage.objects for update to authenticated
  using (bucket_id = 'textos' and public.has_role(array['escada']));
create policy "escada apaga textos" on storage.objects for delete to authenticated
  using (bucket_id = 'textos' and public.has_role(array['escada']));
create policy "equipe lê textos" on storage.objects for select to authenticated
  using (bucket_id = 'textos' and public.is_staff());
create policy "equipe vê fotos" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.is_staff());

-- ---------- Funções do painel ----------

create function require_role(p_roles text[]) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role(p_roles) then raise exception 'Seu papel na equipe não permite esta ação.' using errcode = '42501'; end if;
end;
$$;

/** Membros: busca por nome, apelido ou e-mail; filtro por grau. */
create function staff_members(p_search text default '', p_grade int default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['membros', 'acolhimento']);
  return coalesce((
    select jsonb_agg(x order by x ->> 'name')
      from (select jsonb_build_object(
              'id', p.id, 'name', p.name, 'nickname', p.nickname, 'email', u.email, 'avatar_path', p.avatar_path,
              'grade_level', p.grade_level, 'grade_since', p.grade_since, 'subgrade', subgrade_for(p.grade_level, p.grade_since),
              'member_number', p.member_number, 'created_at', p.created_at, 'whatsapp', p.whatsapp, 'city', p.city, 'nucleus', p.nucleus,
              'subscription', (select m.status from members m where m.profile_id = p.id),
              'padrinho', (select q.name from relationships r join profiles q on q.id = r.member_a
                            where r.kind = 'padrinho' and r.member_b = p.id and r.ended_at is null limit 1),
              'roles', (select jsonb_agg(role) from staff_roles where profile_id = p.id)) as x
              from profiles p join auth.users u on u.id = p.id
             where (p_grade is null or p.grade_level = p_grade)
               and (coalesce(p_search, '') = '' or p.name ilike '%' || p_search || '%' or p.nickname ilike '%' || p_search || '%'
                    or u.email ilike '%' || p_search || '%')
             limit 300) s), '[]'::jsonb);
end;
$$;

/** Ficha completa de um membro para a equipe. */
create function staff_member(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['membros', 'acolhimento']);
  return (
    select to_jsonb(p) || jsonb_build_object(
      'email', u.email,
      'subgrade', subgrade_for(p.grade_level, p.grade_since),
      'subscription', (select to_jsonb(m) - 'asaas_customer_id' - 'asaas_pix_authorization_id' from members m where m.profile_id = p.id),
      'requirements', requirements_for(p.id),
      'history', coalesce((select jsonb_agg(jsonb_build_object('from', h.from_level, 'to', h.to_level, 'at', h.created_at, 'reason', h.reason) order by h.created_at desc)
                             from grade_history h where h.profile_id = p.id), '[]'::jsonb),
      'relationships', coalesce((select jsonb_agg(jsonb_build_object(
                             'id', r.id, 'kind', r.kind, 'group_id', r.group_id, 'grade_level', r.grade_level, 'started_at', r.started_at, 'ended_at', r.ended_at,
                             'other_id', case when r.member_a = p.id then r.member_b else r.member_a end,
                             'other_name', (select name from profiles where id = case when r.member_a = p.id then r.member_b else r.member_a end),
                             'role', case when r.kind = 'padrinho' and r.member_a = p.id then 'padrinho de' when r.kind = 'padrinho' then 'afilhado de' else 'dupla de' end)
                           order by r.ended_at nulls first, r.started_at desc)
                             from relationships r where p.id in (r.member_a, r.member_b)), '[]'::jsonb),
      'monographs', coalesce((select jsonb_agg(jsonb_build_object('id', mm.id, 'title', mm.title, 'grade_level', mm.grade_level, 'status', mm.status, 'submitted_at', mm.submitted_at) order by mm.created_at desc)
                             from member_monographs mm where mm.profile_id = p.id), '[]'::jsonb),
      'roles', coalesce((select jsonb_agg(role) from staff_roles where profile_id = p.id), '[]'::jsonb))
      from profiles p join auth.users u on u.id = p.id where p.id = p_id);
end;
$$;

/** Muda o grau de alguém, com motivo (fica no histórico). */
create function staff_set_grade(p_id uuid, p_level int, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['membros', 'acolhimento']);
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Informe o motivo.' using errcode = '22023'; end if;
  perform set_config('agora.grade_reason', left('manual: ' || trim(p_reason), 200), true);
  update profiles set grade_level = p_level where id = p_id;
  perform set_config('agora.grade_reason', '', true);
end;
$$;

create function staff_set_notes(p_id uuid, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['membros', 'acolhimento']);
  update profiles set staff_notes = nullif(trim(p_notes), '') where id = p_id;
end;
$$;

/** Indica padrinho ou madrinha (encerra o anterior, se houver). */
create function staff_set_sponsor(p_afilhado uuid, p_padrinho uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['acolhimento']);
  if p_afilhado = p_padrinho then raise exception 'A pessoa não pode apadrinhar a si mesma.' using errcode = '22023'; end if;
  update relationships set ended_at = now(), ended_reason = 'troca pela equipe'
   where kind = 'padrinho' and member_b = p_afilhado and ended_at is null;
  if p_padrinho is not null then
    insert into relationships (kind, member_a, member_b) values ('padrinho', p_padrinho, p_afilhado);
  end if;
end;
$$;

/** Fila de quem está sem padrinho, voluntários para apadrinhar e pedidos de troca de dupla. */
create function staff_relations_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['acolhimento']);
  return jsonb_build_object(
    'sem_padrinho', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'grade_level', p.grade_level, 'created_at', p.created_at) order by p.created_at)
        from profiles p where not exists (select 1 from relationships r where r.kind = 'padrinho' and r.member_b = p.id and r.ended_at is null)
          and not exists (select 1 from staff_roles s where s.profile_id = p.id)), '[]'::jsonb),
    'voluntarios', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'grade_level', p.grade_level,
          'afilhados', (select count(*) from relationships r where r.kind = 'padrinho' and r.member_a = p.id and r.ended_at is null)) order by p.name)
        from profiles p where p.sponsor_volunteer and p.grade_level >= 3), '[]'::jsonb),
    'trocas', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', p.name, 'reason', s.reason, 'created_at', s.created_at, 'group_id', s.group_id,
          'grade_level', (select grade_level from relationships where group_id = s.group_id limit 1),
          'cohort', (select cohort from relationships where group_id = s.group_id limit 1),
          'dupla', (select string_agg(q.name, ', ') from profiles q where q.id <> s.profile_id and q.id in
                    (select member_a from relationships where group_id = s.group_id union select member_b from relationships where group_id = s.group_id)))
          order by s.created_at)
        from swap_requests s join profiles p on p.id = s.profile_id where s.status = 'aberto'), '[]'::jsonb));
end;
$$;

/** Resolve um pedido de troca: desfaz a dupla e, se pedido, sorteia de novo na mesma turma. */
create function staff_resolve_swap(p_request uuid, p_redraw boolean) returns int
language plpgsql security definer set search_path = public as $$
declare
  req swap_requests;
  nv int; turma date; n int := 0;
begin
  perform require_role(array['acolhimento']);
  select * into req from swap_requests where id = p_request;
  if req.id is null then raise exception 'Pedido não encontrado.' using errcode = '22023'; end if;
  select grade_level, cohort into nv, turma from relationships where group_id = req.group_id limit 1;
  update relationships set ended_at = now(), ended_reason = 'troca pedida' where group_id = req.group_id and ended_at is null;
  update swap_requests set status = 'resolvido', resolved_at = now(), resolved_by = auth.uid() where id = p_request;
  if p_redraw and nv is not null then n := draw_seal_siblings(nv, turma); end if;
  return n;
end;
$$;

/** Sorteia as duplas de uma turma (grau + data de entrada). */
create function staff_draw_pairs(p_level int, p_cohort date) returns int
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['acolhimento', 'ritos']);
  return draw_seal_siblings(p_level, p_cohort);
end;
$$;

/** Turmas: quem entrou em cada grau em cada data, e as duplas atuais. */
create function staff_cohorts() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['acolhimento', 'ritos']);
  return coalesce((
    select jsonb_agg(t order by t ->> 'cohort' desc, (t ->> 'grade_level')::int)
      from (select jsonb_build_object(
              'grade_level', p.grade_level,
              'cohort', (p.grade_since at time zone 'America/Sao_Paulo')::date,
              'membros', jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name,
                 'dupla', (select r.group_id from relationships r where r.kind = 'irmao_selo' and r.ended_at is null
                            and r.grade_level = p.grade_level and p.id in (r.member_a, r.member_b) limit 1)) order by p.name)) as t
              from profiles p
             group by p.grade_level, (p.grade_since at time zone 'America/Sao_Paulo')::date) s), '[]'::jsonb);
end;
$$;

/** Fila de provas: enviadas e em leitura, com avaliadores e prazos. */
create function staff_reviews_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['escada']);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', m.id, 'title', m.title, 'status', m.status, 'grade_level', m.grade_level, 'submitted_at', m.submitted_at,
      'author', p.name,
      'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reviewer', q.name, 'due_at', r.due_at, 'verdict', r.verdict,
                     'decided_at', r.decided_at, 'replaced_at', r.replaced_at) order by r.assigned_at)
                   from monograph_reviews r join profiles q on q.id = r.reviewer_id where r.monograph_id = m.id), '[]'::jsonb))
      order by m.submitted_at)
      from member_monographs m join profiles p on p.id = m.profile_id
     where m.status in ('enviada', 'em_leitura')), '[]'::jsonb);
end;
$$;

/** Sorteia mais um avaliador para uma prova. */
create function staff_add_reviewer(p_monograph uuid) returns int
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['escada']);
  return assign_reviewers(p_monograph, 1);
end;
$$;

/** Tira um avaliador (atrasado ou impedido) e sorteia outro. */
create function staff_replace_reviewer(p_review uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  mono uuid;
begin
  perform require_role(array['escada']);
  update monograph_reviews set replaced_at = now() where id = p_review and verdict is null returning monograph_id into mono;
  if mono is null then raise exception 'Esta leitura já foi decidida ou não existe.' using errcode = '22023'; end if;
  return assign_reviewers(mono, 1);
end;
$$;

/** Dá ou tira um papel da equipe (só fundador). */
create function staff_set_role(p_profile uuid, p_role text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array[]::text[]);
  if p_on then
    insert into staff_roles (profile_id, role, granted_by) values (p_profile, p_role, auth.uid()) on conflict do nothing;
  else
    if p_role = 'fundador' and p_profile = auth.uid() then
      raise exception 'Você não pode tirar o próprio papel de fundador.' using errcode = '42501';
    end if;
    delete from staff_roles where profile_id = p_profile and role = p_role;
  end if;
end;
$$;

/** Equipe atual. */
create function staff_team() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array[]::text[]);
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'email', u.email,
            'roles', (select jsonb_agg(role order by role) from staff_roles s where s.profile_id = p.id)) order by p.name)
          from profiles p join auth.users u on u.id = p.id
         where exists (select 1 from staff_roles s where s.profile_id = p.id)), '[]'::jsonb);
end;
$$;

/** Histórico de alterações com o nome de quem mudou (só fundador). */
create function staff_audit(p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array[]::text[]);
  return coalesce((select jsonb_agg(jsonb_build_object('at', a.at, 'actor', coalesce(p.name, 'sistema'), 'table_name', a.table_name,
            'op', a.op, 'row_id', a.row_id, 'old', a.old_data, 'new', a.new_data) order by a.at desc)
          from (select * from audit_log order by at desc limit least(p_limit, 500)) a
          left join profiles p on p.id = a.actor), '[]'::jsonb);
end;
$$;

/** Financeiro (só fundador): assinantes, cancelamentos e receita. */
create function staff_finance() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  inicio date := date_trunc('month', today_br())::date;
begin
  perform require_role(array[]::text[]);
  return jsonb_build_object(
    'ativos', (select count(*) from members where status = 'ativo'),
    'ativos_pagantes', (select count(*) from members where status = 'ativo' and price > 0),
    'bolsistas', (select count(*) from members where status = 'ativo' and price = 0),
    'mensais', (select count(*) from members where status = 'ativo' and plan = 'mensal'),
    'anuais', (select count(*) from members where status = 'ativo' and plan = 'anual'),
    'pendentes', (select count(*) from members where status = 'pendente'),
    'cancelados', (select count(*) from members where status = 'cancelado'),
    'inadimplentes', (select count(*) from members where status = 'inadimplente'),
    'receita_mes', (select coalesce(sum(price), 0) from members where last_charge_at >= inicio),
    'receita_recorrente', (select coalesce(sum(case plan when 'anual' then price / 12 else price end), 0) from members where status = 'ativo'),
    'por_mes', coalesce((select jsonb_agg(x order by x ->> 'mes') from (
        select jsonb_build_object('mes', to_char(m, 'YYYY-MM'),
          'entradas', (select count(*) from members where date_trunc('month', joined_at) = m),
          'saidas', (select count(*) from removal_queue where date_trunc('month', created_at) = m)) as x
          from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m) s), '[]'::jsonb));
end;
$$;

-- ---------- Permissões das funções ----------

revoke execute on function sync_staff_flag(), audit_trigger(), require_role(text[]) from public, anon, authenticated;
revoke execute on function has_role(text[]), claim_founder(text), staff_me(), staff_members(text, int), staff_member(uuid),
  staff_set_grade(uuid, int, text), staff_set_notes(uuid, text), staff_set_sponsor(uuid, uuid), staff_relations_queue(),
  staff_resolve_swap(uuid, boolean), staff_draw_pairs(int, date), staff_cohorts(), staff_reviews_queue(),
  staff_add_reviewer(uuid), staff_replace_reviewer(uuid), staff_set_role(uuid, text, boolean), staff_team(),
  staff_audit(int), staff_finance() from public, anon;
grant execute on function has_role(text[]), claim_founder(text), staff_me(), staff_members(text, int), staff_member(uuid),
  staff_set_grade(uuid, int, text), staff_set_notes(uuid, text), staff_set_sponsor(uuid, uuid), staff_relations_queue(),
  staff_resolve_swap(uuid, boolean), staff_draw_pairs(int, date), staff_cohorts(), staff_reviews_queue(),
  staff_add_reviewer(uuid), staff_replace_reviewer(uuid), staff_set_role(uuid, text, boolean), staff_team(),
  staff_audit(int), staff_finance() to authenticated;
