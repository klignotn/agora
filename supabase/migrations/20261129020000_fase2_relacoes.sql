-- Fase 2: padrinho e irmão de selo como vínculos entre contas.
--
-- relationships: kind 'padrinho' (member_a = padrinho, member_b = afilhado) ou 'irmao_selo'
-- (member_a e member_b da mesma dupla; num trio, três linhas com o mesmo group_id).

create table relationships (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('padrinho', 'irmao_selo')),
  member_a      uuid not null references profiles (id) on delete cascade,
  member_b      uuid not null references profiles (id) on delete cascade,
  group_id      uuid,                       -- dupla ou trio de irmãos de selo
  grade_level   int references grades (level),
  cohort        date,                       -- turma: data de entrada no grau
  meeting_day   text check (length(meeting_day) <= 60),  -- dia combinado da conversa semanal
  started_at    timestamptz not null default now(),
  ended_at      timestamptz,
  ended_reason  text,
  check (member_a <> member_b)
);

create unique index relationships_um_padrinho on relationships (member_b) where kind = 'padrinho' and ended_at is null;
create index relationships_a_idx on relationships (member_a) where ended_at is null;
create index relationships_b_idx on relationships (member_b) where ended_at is null;
create index relationships_group_idx on relationships (group_id);

-- Conversa semanal registrada ("conversamos esta semana").
create table seal_checkins (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null,
  profile_id  uuid not null references profiles (id) on delete cascade,
  week_start  date not null,
  created_at  timestamptz not null default now(),
  unique (group_id, profile_id, week_start)
);

-- Pedido de troca de dupla: vai para a equipe; o motivo não aparece para a outra pessoa.
create table swap_requests (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references profiles (id) on delete cascade,
  group_id     uuid,
  reason       text check (length(reason) <= 2000),
  status       text not null default 'aberto' check (status in ('aberto', 'resolvido')),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  resolved_by  uuid references profiles (id)
);

-- Código de convite (Grau III em diante), vontade de apadrinhar e requisito leve do Grau III.
alter table profiles add column invite_code text unique;
alter table profiles add column sponsor_volunteer boolean not null default false;
alter table grades add column min_checkins int not null default 0;
update grades set min_checkins = 6 where level = 3;
grant select (min_checkins) on grades to anon, authenticated;
grant update (sponsor_volunteer) on profiles to authenticated;

-- ---------- Os campos de texto antigos viram nota da equipe ----------

update profiles set staff_notes = concat_ws(E'\n', staff_notes,
    case when sponsor_name is not null then 'Padrinho (texto antigo): ' || sponsor_name end,
    case when seal_sibling is not null then 'Irmão de selo (texto antigo): ' || seal_sibling end)
 where sponsor_name is not null or seal_sibling is not null;
alter table profiles drop column sponsor_name;
alter table profiles drop column seal_sibling;

-- ---------- Código de convite ----------

create function new_invite_code() returns text
language plpgsql volatile set search_path = public as $$
declare
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  codigo text;
begin
  loop
    codigo := 'AGORA-' || (select string_agg(substr(alfabeto, 1 + floor(random() * length(alfabeto))::int, 1), '')
                             from generate_series(1, 6));
    exit when not exists (select 1 from profiles where invite_code = codigo);
  end loop;
  return codigo;
end;
$$;

-- Quem chega ao Grau III ganha um código de convite.
create function give_invite_code() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.grade_level >= 3 and new.invite_code is null then
    new.invite_code := new_invite_code();
  end if;
  return new;
end;
$$;

create trigger profiles_invite_code
  before insert or update of grade_level on profiles
  for each row execute function give_invite_code();

update profiles set invite_code = new_invite_code() where grade_level >= 3 and invite_code is null;

/** Liga a conta logada a um padrinho pelo código de convite. */
create function redeem_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  padrinho profiles;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select * into padrinho from profiles where invite_code = upper(trim(p_code));
  if padrinho.id is null or padrinho.grade_level < 3 then
    raise exception 'Código de convite inválido.' using errcode = '22023';
  end if;
  if padrinho.id = auth.uid() then raise exception 'Você não pode usar o próprio código.' using errcode = '22023'; end if;
  if exists (select 1 from relationships where kind = 'padrinho' and member_b = auth.uid() and ended_at is null) then
    raise exception 'Você já tem padrinho ou madrinha.' using errcode = '23505';
  end if;
  insert into relationships (kind, member_a, member_b) values ('padrinho', padrinho.id, auth.uid());
  return jsonb_build_object('name', padrinho.name);
end;
$$;

-- O código também pode vir no cadastro (metadado invite_code do Supabase Auth).
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  padrinho uuid;
begin
  insert into profiles (id, name, age_confirmed_at)
  values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'name', '')), 120),
    case when new.raw_user_meta_data ? 'age_confirmed_at' then now() end
  );
  if new.email_confirmed_at is not null then
    update members set profile_id = new.id
     where lower(email) = lower(new.email) and profile_id is null;
  end if;
  if coalesce(new.raw_user_meta_data ->> 'invite_code', '') <> '' then
    select id into padrinho from profiles
     where invite_code = upper(trim(new.raw_user_meta_data ->> 'invite_code')) and grade_level >= 3;
    if padrinho is not null then
      insert into relationships (kind, member_a, member_b) values ('padrinho', padrinho, new.id);
    end if;
  end if;
  return new;
end;
$$;

-- ---------- Sorteio de irmãos de selo ----------

/** Pode estudar no grau (graus grátis: todos; graus pagos: com assinatura ativa). */
create function is_active_in_grade(p_profile uuid, p_level int) returns boolean
language sql stable security definer set search_path = public as $$
  select (select is_free from grades where level = p_level)
      or exists (select 1 from members where profile_id = p_profile and status = 'ativo');
$$;

/**
 * Sorteia duplas entre os membros ativos de um grau que entraram nele na mesma data (a turma),
 * sem dupla atual nesse grau. Evita repetir pares antigos; se sobrar um, forma um trio.
 * Devolve quantas duplas ou trios foram criados.
 */
create function draw_seal_siblings(p_level int, p_cohort date) returns int
language plpgsql security definer set search_path = public as $$
declare
  pool    uuid[];
  pairs   uuid[][] := '{}';
  used    boolean[];
  n       int;
  i       int;
  j       int;
  pick    int;
  grupos  int := 0;
  g       uuid;
  last_g  uuid;
  last_m  uuid[];
begin
  select array_agg(p.id order by random()) into pool
    from profiles p
   where p.grade_level = p_level
     and (p.grade_since at time zone 'America/Sao_Paulo')::date = p_cohort
     and is_active_in_grade(p.id, p_level)
     and not exists (select 1 from relationships r
                      where r.kind = 'irmao_selo' and r.ended_at is null and r.grade_level = p_level
                        and p.id in (r.member_a, r.member_b));
  n := coalesce(array_length(pool, 1), 0);
  if n < 2 then return 0; end if;
  used := array_fill(false, array[n]);

  for i in 1 .. n loop
    continue when used[i];
    pick := null;
    -- Primeiro alguém que nunca foi dupla desta pessoa; se não houver, o próximo livre.
    for j in i + 1 .. n loop
      continue when used[j];
      if not exists (select 1 from relationships r where r.kind = 'irmao_selo'
                      and ((r.member_a = pool[i] and r.member_b = pool[j]) or (r.member_a = pool[j] and r.member_b = pool[i]))) then
        pick := j; exit;
      end if;
    end loop;
    if pick is null then
      for j in i + 1 .. n loop
        if not used[j] then pick := j; exit; end if;
      end loop;
    end if;
    exit when pick is null;  -- sobrou um: vai para o último grupo (trio)
    used[i] := true; used[pick] := true;
    g := gen_random_uuid();
    insert into relationships (kind, member_a, member_b, group_id, grade_level, cohort)
    values ('irmao_selo', pool[i], pool[pick], g, p_level, p_cohort);
    last_g := g; last_m := array[pool[i], pool[pick]];
    grupos := grupos + 1;
  end loop;

  -- Número ímpar: quem sobrou entra no último grupo, que vira trio.
  for i in 1 .. n loop
    if not used[i] and last_g is not null then
      insert into relationships (kind, member_a, member_b, group_id, grade_level, cohort)
      values ('irmao_selo', last_m[1], pool[i], last_g, p_level, p_cohort),
             ('irmao_selo', last_m[2], pool[i], last_g, p_level, p_cohort);
    end if;
  end loop;
  return grupos;
end;
$$;

-- ---------- O que cada pessoa vê das próprias relações ----------

create function week_start_br() returns date
language sql stable as $$ select date_trunc('week', today_br())::date $$;

/** Padrinho, afilhados e a dupla (ou trio) atual da conta logada. */
create function my_relationships() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  grupo uuid;
  result jsonb;
begin
  if me is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select r.group_id into grupo from relationships r
   where r.kind = 'irmao_selo' and r.ended_at is null and me in (r.member_a, r.member_b)
   order by r.started_at desc limit 1;

  select jsonb_build_object(
    'padrinho', (select jsonb_build_object('id', p.id, 'name', p.name, 'nickname', p.nickname, 'avatar_path', p.avatar_path, 'since', r.started_at)
                   from relationships r join profiles p on p.id = r.member_a
                  where r.kind = 'padrinho' and r.member_b = me and r.ended_at is null limit 1),
    'afilhados', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'nickname', p.nickname, 'avatar_path', p.avatar_path, 'grade_level', p.grade_level) order by r.started_at)
                   from relationships r join profiles p on p.id = r.member_b
                  where r.kind = 'padrinho' and r.member_a = me and r.ended_at is null), '[]'::jsonb),
    'dupla', case when grupo is null then null else jsonb_build_object(
      'group_id', grupo,
      'meeting_day', (select meeting_day from relationships where group_id = grupo and meeting_day is not null limit 1),
      'since', (select min(started_at) from relationships where group_id = grupo),
      'week_start', week_start_br(),
      'membros', (select jsonb_agg(jsonb_build_object(
                     'id', p.id, 'name', p.name, 'nickname', p.nickname, 'avatar_path', p.avatar_path,
                     'checked_this_week', exists (select 1 from seal_checkins c where c.group_id = grupo and c.profile_id = p.id and c.week_start = week_start_br())))
                   from profiles p
                  where p.id <> me and p.id in (select member_a from relationships where group_id = grupo and ended_at is null
                                                union select member_b from relationships where group_id = grupo and ended_at is null)),
      'checked_this_week', exists (select 1 from seal_checkins c where c.group_id = grupo and c.profile_id = me and c.week_start = week_start_br()),
      'my_checkins', (select count(*) from seal_checkins c where c.group_id = grupo and c.profile_id = me),
      'open_swap', exists (select 1 from swap_requests s where s.profile_id = me and s.group_id = grupo and s.status = 'aberto'))
    end
  ) into result;
  return result;
end;
$$;

/** É do grupo de irmãos de selo da conta logada? */
create function in_my_seal_group(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from relationships where group_id = p_group and ended_at is null
                   and auth.uid() in (member_a, member_b));
$$;

/** "Conversamos esta semana". */
create function seal_checkin(p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not in_my_seal_group(p_group) then raise exception 'Você não faz parte desta dupla.' using errcode = '42501'; end if;
  insert into seal_checkins (group_id, profile_id, week_start) values (p_group, auth.uid(), week_start_br())
  on conflict do nothing;
end;
$$;

/** Dia combinado da conversa semanal (vale para toda a dupla ou trio). */
create function set_seal_day(p_group uuid, p_day text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not in_my_seal_group(p_group) then raise exception 'Você não faz parte desta dupla.' using errcode = '42501'; end if;
  update relationships set meeting_day = nullif(left(trim(p_day), 60), '') where group_id = p_group and ended_at is null;
end;
$$;

/** Pedido de troca de dupla, para a equipe. */
create function request_seal_swap(p_group uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not in_my_seal_group(p_group) then raise exception 'Você não faz parte desta dupla.' using errcode = '42501'; end if;
  if exists (select 1 from swap_requests where profile_id = auth.uid() and group_id = p_group and status = 'aberto') then
    raise exception 'Você já pediu a troca; a equipe vai responder.' using errcode = '23505';
  end if;
  insert into swap_requests (profile_id, group_id, reason) values (auth.uid(), p_group, nullif(trim(p_reason), ''));
end;
$$;

/** Pode ver a foto desta pasta do bucket avatars? (a própria, a do padrinho, dos afilhados e da dupla) */
create function can_see_avatar(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from relationships r
     where r.ended_at is null and auth.uid() in (r.member_a, r.member_b)
       and (storage.foldername(p_path))[1] in (r.member_a::text, r.member_b::text)
  );
$$;

create policy "fotos de quem tem vínculo" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.can_see_avatar(name));

-- ---------- Permissões ----------

alter table relationships enable row level security;
alter table seal_checkins enable row level security;
alter table swap_requests enable row level security;
create policy "minhas relações" on relationships for select to authenticated using (auth.uid() in (member_a, member_b));
create policy "conversas da minha dupla" on seal_checkins for select to authenticated using (in_my_seal_group(group_id));
create policy "meus pedidos de troca" on swap_requests for select to authenticated using (profile_id = auth.uid());
grant select on relationships, seal_checkins, swap_requests to authenticated;

revoke execute on function new_invite_code(), give_invite_code(), draw_seal_siblings(int, date), is_active_in_grade(uuid, int)
  from public, anon, authenticated;
revoke execute on function redeem_invite(text), my_relationships(), in_my_seal_group(uuid), seal_checkin(uuid),
  set_seal_day(uuid, text), request_seal_swap(uuid, text), can_see_avatar(text), week_start_br() from public, anon;
grant execute on function redeem_invite(text), my_relationships(), in_my_seal_group(uuid), seal_checkin(uuid),
  set_seal_day(uuid, text), request_seal_swap(uuid, text), can_see_avatar(text), week_start_br() to authenticated;
