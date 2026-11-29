-- Ofício diário (Grau I em diante).
--
-- Todo dia, cerca de 15 minutos em três tarefas: a leitura do dia (a mesma para toda a Ágora, só naquele
-- dia), a prática da etapa em que o membro está e uma linha no diário, em resposta à pergunta da etapa.
-- Cumpridas as três, o dia se completa e acende uma estrela (no Grau I, uma das 28 mansões da Lua).
-- Todas as regras de dia usam o fuso de Brasília (today_br()).
--
-- Reaproveita: presencas (o dia completo marca a presença), journal_entries (a linha do diário, kind 'grau'),
-- meetings (as luas cheias marcam as lunações e os selos marcam a Vigília) e o índice de assiduidade.
-- Nada daqui entra nos requisitos de grau.
--
-- Desvio do pedido original: daily_readings usa (date, kind) como chave em vez de só date, para que o
-- fragmento raro de uma lunação (kind 'raro', na data da lua cheia) possa conviver com o rito da mesma data.
begin;

-- =====================================================================
-- 1. Tabelas
-- =====================================================================

create table daily_readings (
  date        date not null,
  kind        text not null default 'dia' check (kind in ('dia', 'rito', 'selo', 'raro')),
  planet      text not null check (planet in ('lua', 'marte', 'mercurio', 'jupiter', 'venus', 'saturno', 'sol')),
  title       text not null check (length(title) between 1 and 200),
  context     text check (length(context) <= 1000),
  body        text check (length(body) <= 20000),
  source      text check (length(source) <= 1000),
  updated_by  uuid references profiles (id) on delete set null default auth.uid(),
  updated_at  timestamptz not null default now(),
  primary key (date, kind)
);
alter table daily_readings enable row level security;
-- Membros leem só pelas funções (a leitura do dia não pode vazar antes nem depois do dia).
create policy "equipe edita as leituras" on daily_readings for all to authenticated
  using (has_role(array['escada', 'ritos'])) with check (has_role(array['escada', 'ritos']));
grant select, insert, update, delete on daily_readings to authenticated;

create table florilegio (
  profile_id    uuid not null references profiles (id) on delete cascade,
  reading_date  date not null,
  kind          text not null default 'dia',
  saved_at      timestamptz not null default now(),
  recovered     boolean not null default false,
  primary key (profile_id, reading_date, kind)
);
alter table florilegio enable row level security;
create policy "meu florilégio" on florilegio for select to authenticated using (profile_id = auth.uid());
grant select on florilegio to authenticated;

create table practice_stages (
  id                 uuid primary key default gen_random_uuid(),
  grade_level        int not null references grades (level),
  position           int not null check (position between 1 and 8),
  subgrade_position  int not null check (subgrade_position between 1 and 4),
  title              text not null,
  text_base          text,
  steps              jsonb not null default '[]'::jsonb,   -- [{titulo, segundos, texto, sigilo?}]
  duration_min       int not null check (duration_min between 1 and 120),
  question           text not null,
  min_sessions       int not null default 7 check (min_sessions between 1 and 60),
  unique (grade_level, position)
);
alter table practice_stages enable row level security;
create policy "equipe edita as etapas" on practice_stages for all to authenticated
  using (has_role(array['escada', 'ritos'])) with check (has_role(array['escada', 'ritos']));
grant select, insert, update, delete on practice_stages to authenticated;

create table practice_sessions (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references profiles (id) on delete cascade,
  stage_id      uuid not null references practice_stages (id) on delete cascade,
  date          date not null default today_br(),
  minutes_done  numeric(5, 1) check (minutes_done between 0 and 600),
  note          text check (length(note) <= 2000),
  created_at    timestamptz not null default now()
);
create index practice_sessions_profile on practice_sessions (profile_id, date desc);
alter table practice_sessions enable row level security;
create policy "minhas sessões" on practice_sessions for select to authenticated using (profile_id = auth.uid());
grant select on practice_sessions to authenticated;

create table daily_offices (
  profile_id     uuid not null references profiles (id) on delete cascade,
  date           date not null,
  reading_done   boolean not null default false,
  practice_done  boolean not null default false,
  journal_done   boolean not null default false,
  completed_at   timestamptz,
  on_time        boolean not null default false,
  recovered      boolean not null default false,   -- recuperado na Vigília: estrela de prata
  primary key (profile_id, date)
);
alter table daily_offices enable row level security;
create policy "meus ofícios" on daily_offices for select to authenticated using (profile_id = auth.uid() or is_staff());
grant select on daily_offices to authenticated;

create table badges (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references profiles (id) on delete cascade,
  code         text not null,          -- semana_planetaria, coroa_lua, tres_luas, etapa_1..etapa_8
  grade_level  int not null,
  ref          date,                   -- coroa_lua: a lua cheia que abriu a lunação
  earned_at    timestamptz not null default now()
);
create unique index badges_unicas on badges (profile_id, code, grade_level, coalesce(ref, date '1900-01-01'));
alter table badges enable row level security;
create policy "minhas insígnias" on badges for select to authenticated using (profile_id = auth.uid() or is_staff());
grant select on badges to authenticated;

alter table profiles add column show_badges boolean not null default true;
alter table profiles add column lembrete_oficio boolean not null default false;
grant update (show_badges, lembrete_oficio) on profiles to authenticated;

-- =====================================================================
-- 2. Calendário: planeta do dia, lunações, mansões, Vigília
-- =====================================================================

/** Planeta do dia da semana: segunda Lua, terça Marte… domingo Sol. */
create function planeta_do_dia(p date) returns text
language sql immutable as $$
  select (array['sol', 'lua', 'marte', 'mercurio', 'jupiter', 'venus', 'saturno'])[extract(dow from p)::int + 1]
$$;

/** As 28 mansões da Lua (Agrippa, De occulta philosophia II.33). */
create function mansao_nome(n int) returns text
language sql immutable as $$
  select (array['Alnath', 'Allothaim', 'Athoray', 'Aldebaram', 'Alchataya', 'Alhanna', 'Aldimiach', 'Alnaza',
                'Archaam', 'Algelioche', 'Azobra', 'Alzarpha', 'Alhaire', 'Achureth', 'Agrapha', 'Azubene',
                'Alchil', 'Alchas', 'Allatha', 'Abnahaya', 'Abeda', 'Sadahacha', 'Sadabath', 'Sadalbalam',
                'Sadalabra', 'Alpharg', 'Alcharya', 'Albotham'])[n]
$$;

/** Lua cheia que abriu a lunação de p (as luas cheias são os encontros em meetings). */
create function lua_cheia_ate(p date) returns date
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select max(date) from meetings where date <= p),
    -- Antes da primeira lua cheia cadastrada: estimativa pelo mês sinódico (29,53 dias).
    (select f - (ceil((f - p) / 29.530589) * 29.530589)::int
       from (select coalesce(min(date), date '2026-12-23') as f from meetings) m))
$$;

/** Mansão do dia (1 a 28) ou null nos dias de rito, fora das 28. */
create function mansao_do_dia(p date) returns int
language sql stable security definer set search_path = public as $$
  select case when p - lua_cheia_ate(p) between 1 and 28 then p - lua_cheia_ate(p) end
$$;

/** Vigília: os 7 dias antes de cada noite de selo, quando os dias selados podem ser recuperados. */
create function vigil_open() returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select min(date) as selo from meetings where date >= today_br() and name ~* 'selo|oitava')
  select jsonb_build_object(
    'aberta', selo is not null and today_br() between selo - 7 and selo - 1,
    'selo', selo, 'inicio', selo - 7)
  from s
$$;

/** No horário = até 60 min antes ou depois do horário fixo, em Brasília (mesma regra da vela). */
create function no_horario_fixo(p_fixo time, p_em timestamptz) returns boolean
language sql stable as $$
  select least(d, 1440 - d) <= 60
    from (select abs(extract(epoch from ((p_em at time zone 'America/Sao_Paulo')::time - p_fixo))::int / 60) as d) x
$$;

-- =====================================================================
-- 3. Etapa da prática
-- =====================================================================

/**
 * Etapa atual do membro no seu grau: começa na 1 e avança a cada min_sessions (7) dias de prática,
 * sem passar do limite do subgrau (subgrau × 2). Devolve a etapa, as sessões feitas nela e o total.
 */
create function etapa_atual(p_profile uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles;
  total int;
  resto int;
  teto int;
  st practice_stages;
  atual practice_stages;
begin
  select * into me from profiles where id = p_profile;
  if me.id is null or me.grade_level < 1 then return null; end if;
  select count(distinct s.date) into total from practice_sessions s
    join practice_stages ps on ps.id = s.stage_id
   where s.profile_id = me.id and ps.grade_level = me.grade_level;
  teto := subgrade_for(me.grade_level, me.grade_since) * 2;
  resto := total;
  for st in select * from practice_stages where grade_level = me.grade_level order by position loop
    atual := st;
    exit when st.position >= teto or resto < st.min_sessions
           or not exists (select 1 from practice_stages where grade_level = me.grade_level and position > st.position);
    resto := resto - st.min_sessions;
  end loop;
  if atual.id is null then return null; end if;
  return to_jsonb(atual) || jsonb_build_object('sessions', resto, 'total', total, 'cap', teto,
    'locked_next', atual.position >= teto and resto >= atual.min_sessions);
end;
$$;

create function current_stage() returns jsonb
language sql stable security definer set search_path = public as $$
  select etapa_atual(auth.uid())
$$;

-- =====================================================================
-- 4. Insígnias
-- =====================================================================

create function dar_insignia(p_profile uuid, p_code text, p_grade int, p_ref date default null) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from badges where profile_id = p_profile and code = p_code and grade_level = p_grade
                                     and ref is not distinct from p_ref) then
    return false;
  end if;
  insert into badges (profile_id, code, grade_level, ref) values (p_profile, p_code, p_grade, p_ref);
  return true;
end;
$$;

/**
 * Confere e concede as insígnias. Devolve as novas.
 *   semana_planetaria: 7 dias completos seguidos (um de cada planeta), sem contar recuperados;
 *   coroa_lua: as 28 mansões acesas numa lunação (recuperadas contam: estão acesas em prata);
 *   tres_luas: três Coroas da Lua no mesmo grau;
 *   etapa_N: a etapa N concluída (as sessões dela feitas, dentro do limite do subgrau).
 */
create function conceder_insignias(p_profile uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me profiles;
  hoje date := today_br();
  lua date := lua_cheia_ate(today_br());
  novas jsonb := '[]'::jsonb;
  et jsonb;
  st practice_stages;
  acum int := 0;
begin
  select * into me from profiles where id = p_profile;
  if me.id is null or me.grade_level < 1 then return novas; end if;

  if (select count(*) from daily_offices where profile_id = me.id and completed_at is not null and not recovered
         and date between hoje - 6 and hoje) = 7
     and dar_insignia(me.id, 'semana_planetaria', me.grade_level) then
    novas := novas || '"semana_planetaria"'::jsonb;
  end if;

  if (select count(*) from daily_offices where profile_id = me.id and completed_at is not null
         and date between lua + 1 and lua + 28) = 28
     and dar_insignia(me.id, 'coroa_lua', me.grade_level, lua) then
    novas := novas || '"coroa_lua"'::jsonb;
  end if;

  if (select count(*) from badges where profile_id = me.id and code = 'coroa_lua' and grade_level = me.grade_level) >= 3
     and dar_insignia(me.id, 'tres_luas', me.grade_level) then
    novas := novas || '"tres_luas"'::jsonb;
  end if;

  et := etapa_atual(me.id);
  for st in select * from practice_stages where grade_level = me.grade_level order by position loop
    acum := acum + st.min_sessions;
    exit when st.position > (et ->> 'cap')::int or (et ->> 'total')::int < acum;
    if dar_insignia(me.id, 'etapa_' || st.position, me.grade_level) then
      novas := novas || to_jsonb('etapa_' || st.position);
    end if;
  end loop;
  return novas;
end;
$$;

create function award_badges() returns jsonb
language sql security definer set search_path = public as $$
  select conceder_insignias(auth.uid())
$$;

/** Insígnias de um membro, para o cartão dele (respeita "mostrar minhas insígnias"). */
create function insignias_de(p_profile uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', b.code, 'grade_level', b.grade_level, 'ref', b.ref, 'earned_at', b.earned_at)
                            order by b.earned_at), '[]'::jsonb)
    from badges b join profiles p on p.id = b.profile_id
   where b.profile_id = p_profile and (p.id = auth.uid() or p.show_badges or is_staff())
$$;

-- =====================================================================
-- 5. O ofício de hoje
-- =====================================================================

create function today_office() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles;
  hoje date := today_br();
  r daily_readings;
  rito daily_readings;
  o daily_offices;
  n int := mansao_do_dia(today_br());
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if me.grade_level < 1 then return null; end if;
  select * into r from daily_readings where date = hoje and kind = 'dia';
  select * into rito from daily_readings where date = hoje and kind in ('rito', 'selo') order by kind limit 1;
  select * into o from daily_offices where profile_id = me.id and date = hoje;
  return jsonb_build_object(
    'date', hoje,
    'planet', planeta_do_dia(hoje),
    'mansion', n,
    'mansion_name', mansao_nome(n),
    'reading', case when r.date is not null then jsonb_build_object(
                 'title', r.title, 'context', r.context, 'body', r.body, 'source', r.source, 'planet', r.planet) end,
    'rite', case when rito.date is not null then jsonb_build_object('kind', rito.kind, 'title', rito.title, 'body', rito.body) end,
    'reading_done', coalesce(o.reading_done, false) or r.date is null,
    'practice_done', coalesce(o.practice_done, false),
    'journal_done', coalesce(o.journal_done, false),
    'completed_at', o.completed_at,
    'on_time', coalesce(o.on_time, false),
    'stage', etapa_atual(me.id),
    'horario_fixo', to_char(me.horario_fixo, 'HH24:MI'),
    'vigil', vigil_open());
end;
$$;

/**
 * Marca uma tarefa do ofício de hoje: 'leitura' (guarda no Florilégio), 'pratica' (registra a sessão da
 * etapa atual, com os minutos feitos) ou 'diario' (a linha do diário, com p_note). Quando as três estão
 * feitas, completa o dia: no horário fixo (±60 min) a chama fica alta, a presença do dia é marcada e as
 * insígnias são conferidas. Devolve o ofício atualizado, com just_completed e new_badges.
 */
create function complete_task(p_kind text, p_minutes numeric default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me profiles;
  hoje date := today_br();
  o daily_offices;
  tem_leitura boolean;
  et jsonb;
  nota text := left(trim(coalesce(p_note, '')), 2000);
  completou boolean := false;
  novas jsonb := '[]'::jsonb;
  no_h boolean;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if me.grade_level < 1 then raise exception 'O ofício diário começa no Grau I.' using errcode = '42501'; end if;
  tem_leitura := exists (select 1 from daily_readings where date = hoje and kind = 'dia');

  insert into daily_offices (profile_id, date) values (me.id, hoje) on conflict do nothing;
  select * into o from daily_offices where profile_id = me.id and date = hoje for update;

  if p_kind = 'leitura' then
    if tem_leitura then
      insert into florilegio (profile_id, reading_date, kind) values (me.id, hoje, 'dia') on conflict do nothing;
    end if;
    update daily_offices set reading_done = true where profile_id = me.id and date = hoje;
  elsif p_kind = 'pratica' then
    if not o.practice_done then
      et := etapa_atual(me.id);
      if et is null then raise exception 'Ainda não há prática cadastrada para o seu grau.' using errcode = '22023'; end if;
      insert into practice_sessions (profile_id, stage_id, date, minutes_done, note)
      values (me.id, (et ->> 'id')::uuid, hoje, least(greatest(coalesce(p_minutes, (et ->> 'duration_min')::numeric), 0), 600), nullif(nota, ''));
      update daily_offices set practice_done = true where profile_id = me.id and date = hoje;
    end if;
  elsif p_kind = 'diario' then
    if nota = '' then raise exception 'Escreva uma linha em resposta à pergunta do dia.' using errcode = '22023'; end if;
    et := etapa_atual(me.id);
    insert into journal_entries (profile_id, grade_level, kind, date, title, body)
    values (me.id, me.grade_level, 'grau', hoje, left(coalesce(et ->> 'question', 'Ofício do dia'), 200), nota);
    update daily_offices set journal_done = true where profile_id = me.id and date = hoje;
  else
    raise exception 'Tarefa desconhecida.' using errcode = '22023';
  end if;

  select * into o from daily_offices where profile_id = me.id and date = hoje;
  if o.completed_at is null and (o.reading_done or not tem_leitura) and o.practice_done and o.journal_done then
    no_h := no_horario_fixo(me.horario_fixo, now());
    update daily_offices set completed_at = now(), on_time = no_h, reading_done = true where profile_id = me.id and date = hoje;
    insert into presencas (profile_id, date, at, no_horario) values (me.id, hoje, now(), no_h)
    on conflict (profile_id, date) do update set no_horario = presencas.no_horario or excluded.no_horario;
    novas := conceder_insignias(me.id);
    completou := true;
  end if;
  return today_office() || jsonb_build_object('just_completed', completou, 'new_badges', novas);
end;
$$;

-- =====================================================================
-- 6. Céu do grau e Florilégio
-- =====================================================================

/** As 28 mansões da lunação atual: ouro (dia completo), prata (recuperado), apagado ou futuro. */
create function my_sky() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles;
  hoje date := today_br();
  lua date := lua_cheia_ate(today_br());
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null or me.grade_level < 1 then return null; end if;
  return jsonb_build_object(
    'lunation_start', lua,
    'next_full', coalesce((select min(date) from meetings where date > lua), lua + 29),
    'today', mansao_do_dia(hoje),
    'crowns', (select count(*) from badges where profile_id = me.id and code = 'coroa_lua' and grade_level = me.grade_level),
    -- As etapas do grau (só o nome), para a linha de selos do perfil.
    'stages', coalesce((select jsonb_agg(jsonb_build_object('position', position, 'title', title, 'subgrade_position', subgrade_position) order by position)
                          from practice_stages where grade_level = me.grade_level), '[]'::jsonb),
    'mansions', (
      select jsonb_agg(jsonb_build_object(
               'n', n, 'name', mansao_nome(n), 'date', lua + n, 'planet', planeta_do_dia(lua + n),
               'state', case when o.completed_at is not null and o.recovered then 'prata'
                             when o.completed_at is not null then 'ouro'
                             when lua + n > hoje then 'futuro'
                             else 'apagado' end) order by n)
        from generate_series(1, 28) n
        left join daily_offices o on o.profile_id = me.id and o.date = lua + n));
end;
$$;

/**
 * O Florilégio: cartões abertos (com o texto) das leituras guardadas e dos fragmentos raros das
 * Coroas da Lua; cartões selados (só data e planeta) dos dias perdidos desde a entrada no grau.
 */
create function my_florilegio() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles;
  desde date;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  desde := greatest((me.grade_since at time zone 'America/Sao_Paulo')::date, (me.created_at at time zone 'America/Sao_Paulo')::date);
  return jsonb_build_object(
    'name', me.name,
    'vigil', vigil_open(),
    'recovered_today', exists (select 1 from florilegio where profile_id = me.id and recovered
                                  and (saved_at at time zone 'America/Sao_Paulo')::date = today_br()),
    'open', coalesce((
      select jsonb_agg(c order by c ->> 'date', c ->> 'kind') from (
        select jsonb_build_object('date', r.date, 'kind', r.kind, 'planet', r.planet, 'title', r.title, 'context', r.context,
                                  'body', r.body, 'source', r.source, 'recovered', f.recovered, 'saved_at', f.saved_at) as c
          from florilegio f join daily_readings r on r.date = f.reading_date and r.kind = f.kind
         where f.profile_id = me.id
        union all
        select jsonb_build_object('date', r.date, 'kind', r.kind, 'planet', r.planet, 'title', r.title, 'context', r.context,
                                  'body', r.body, 'source', r.source, 'recovered', false, 'saved_at', b.earned_at)
          from badges b join daily_readings r on r.date = b.ref and r.kind = 'raro'
         where b.profile_id = me.id and b.code = 'coroa_lua') x), '[]'::jsonb),
    'sealed', coalesce((
      select jsonb_agg(jsonb_build_object('date', r.date, 'planet', r.planet) order by r.date)
        from daily_readings r
       where r.kind = 'dia' and me.grade_level >= 1 and r.date >= desde and r.date < today_br()
         and not exists (select 1 from florilegio f where f.profile_id = me.id and f.reading_date = r.date and f.kind = 'dia')), '[]'::jsonb));
end;
$$;

/** Recupera um dia selado, só na Vigília e um por dia: abre o cartão e acende a estrela em prata. */
create function recover_day(p_date date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me profiles;
  r daily_readings;
  desde date;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if me.grade_level < 1 then raise exception 'O ofício diário começa no Grau I.' using errcode = '42501'; end if;
  if not coalesce((vigil_open() ->> 'aberta')::boolean, false) then
    raise exception 'Os dias selados só reabrem na Vigília, a semana antes de cada noite de selo.' using errcode = '22023';
  end if;
  if exists (select 1 from florilegio where profile_id = me.id and recovered
                and (saved_at at time zone 'America/Sao_Paulo')::date = today_br()) then
    raise exception 'Você já recuperou um dia hoje. Amanhã a Vigília abre outro.' using errcode = '22023';
  end if;
  desde := greatest((me.grade_since at time zone 'America/Sao_Paulo')::date, (me.created_at at time zone 'America/Sao_Paulo')::date);
  select * into r from daily_readings where date = p_date and kind = 'dia';
  if r.date is null or p_date >= today_br() or p_date < desde
     or exists (select 1 from florilegio where profile_id = me.id and reading_date = p_date and kind = 'dia') then
    raise exception 'Este dia não está selado no seu Florilégio.' using errcode = '22023';
  end if;
  insert into florilegio (profile_id, reading_date, kind, recovered) values (me.id, p_date, 'dia', true);
  insert into daily_offices (profile_id, date, reading_done, practice_done, journal_done, completed_at, recovered)
  values (me.id, p_date, true, true, true, now(), true)
  on conflict (profile_id, date) do update
     set reading_done = true, recovered = daily_offices.completed_at is null,
         completed_at = coalesce(daily_offices.completed_at, now());
  perform conceder_insignias(me.id);
  return jsonb_build_object('date', r.date, 'kind', r.kind, 'planet', r.planet, 'title', r.title, 'context', r.context,
                            'body', r.body, 'source', r.source, 'recovered', true);
end;
$$;

-- =====================================================================
-- 7. Painel: lacunas do calendário editorial
-- =====================================================================

/** Dias dos próximos 30 sem leitura do dia, e dias de rito ainda vazios. */
create function staff_oficio_pendencias() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['escada', 'ritos']);
  return jsonb_build_object(
    'sem_leitura', coalesce((
      select jsonb_agg(jsonb_build_object('date', d::date, 'planet', planeta_do_dia(d::date)) order by d)
        from generate_series(today_br(), today_br() + 30, interval '1 day') d
       where not exists (select 1 from daily_readings r where r.date = d::date and r.kind in ('dia', 'rito', 'selo'))), '[]'::jsonb),
    'ritos_vazios', coalesce((
      select jsonb_agg(jsonb_build_object('date', r.date, 'title', r.title, 'kind', r.kind) order by r.date)
        from daily_readings r
       where r.kind in ('rito', 'selo') and coalesce(trim(r.body), '') = '' and r.date >= today_br()), '[]'::jsonb));
end;
$$;

-- =====================================================================
-- 8. Lembrete por e-mail (opcional, em "Meus dados")
-- =====================================================================

/** Roda a cada 15 min: no horário fixo, avisa quem pediu o lembrete e ainda não completou o dia. */
create function enviar_lembretes_oficio() returns int
language plpgsql security definer set search_path = public as $$
declare
  agora time := (now() at time zone 'America/Sao_Paulo')::time;
  hoje date := today_br();
  p record;
  n int := 0;
  et jsonb;
begin
  for p in
    select pr.* from profiles pr
     where pr.lembrete_oficio and pr.grade_level >= 1
       and pr.horario_fixo > agora - interval '15 minutes' and pr.horario_fixo <= agora
       and not exists (select 1 from daily_offices o where o.profile_id = pr.id and o.date = hoje and o.completed_at is not null)
       and not exists (select 1 from email_outbox e where e.profile_id = pr.id and e.kind = 'oficio:' || hoje)
  loop
    et := etapa_atual(p.id);
    perform queue_email(p.id,
      format('Seu ofício de hoje: leitura de %s e etapa %s',
             case planeta_do_dia(hoje) when 'lua' then 'Lua' when 'marte' then 'Marte' when 'mercurio' then 'Mercúrio'
               when 'jupiter' then 'Júpiter' when 'venus' then 'Vênus' when 'saturno' then 'Saturno' else 'Sol' end,
             coalesce(et ->> 'position', '1')),
      format(E'A leitura de hoje só existe hoje, até as 23h59.\n\nPrática: etapa %s, %s (%s min).\nPergunta do dia: %s\n\nhttps://novaagora.org/portal.html#oficio\n\nPara não receber mais este lembrete, desligue em Perfil → Meus dados.',
             coalesce(et ->> 'position', '1'), coalesce(et ->> 'title', ''), coalesce(et ->> 'duration_min', '5'), coalesce(et ->> 'question', '')),
      'oficio:' || hoje);
    n := n + 1;
  end loop;
  return n;
end;
$$;

select cron.schedule('agora-lembrete-oficio', '*/15 * * * *', $$select public.enviar_lembretes_oficio()$$);

-- =====================================================================
-- 9. Permissões
-- =====================================================================

revoke execute on function planeta_do_dia(date), mansao_nome(int), lua_cheia_ate(date), mansao_do_dia(date),
  no_horario_fixo(time, timestamptz), etapa_atual(uuid), dar_insignia(uuid, text, int, date), conceder_insignias(uuid),
  enviar_lembretes_oficio() from public, anon, authenticated;
revoke execute on function vigil_open(), current_stage(), award_badges(), insignias_de(uuid), today_office(),
  complete_task(text, numeric, text), my_sky(), my_florilegio(), recover_day(date), staff_oficio_pendencias() from public, anon;
grant execute on function vigil_open(), current_stage(), award_badges(), insignias_de(uuid), today_office(),
  complete_task(text, numeric, text), my_sky(), my_florilegio(), recover_day(date), staff_oficio_pendencias() to authenticated;
grant execute on function planeta_do_dia(date), mansao_nome(int) to authenticated;
-- =====================================================================
-- 10. Assiduidade: o item 6 passa a contar os dias de ofício completos
--     (no horário fixo = 1, fora = 0,5, recuperado na Vigília = 0,5). O resto não muda.
-- =====================================================================

create or replace function assiduidade(p_profile uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles;
  g grades;
  hoje date := today_br();
  ini date := today_br() - 90;
  itens jsonb := '[]'::jsonb;
  pts numeric; maxi numeric;
  soma numeric := 0; soma_max numeric := 0;
  a numeric; b numeric;
  selo date; prazo date;
  st text; enviada timestamptz;
  add_item text;
begin
  select * into me from profiles where id = p_profile;
  if me.id is null then return null; end if;
  select * into g from grades where level = me.grade_level;

  -- 1) Encontros e rodas: presença / eventos da janela (até 30)
  select count(*) into b from (
    select date from meetings where date between greatest(ini, (me.created_at at time zone 'America/Sao_Paulo')::date) and hoje
    union all
    select (starts_at at time zone 'America/Sao_Paulo')::date from debates
     where grade_level = me.grade_level and starts_at <= now() and starts_at >= greatest(ini, (me.created_at at time zone 'America/Sao_Paulo')::date)) e;
  select count(*) into a from meeting_presence where profile_id = me.id and event_date between ini and hoje;
  itens := itens || jsonb_build_object('key', 'encontros', 'label', 'Presença nas luas cheias e rodas', 'max', 30,
    'aplica', b > 0, 'pontos', case when b > 0 then round(30 * least(1, a / b), 1) end, 'detalhe', format('%s de %s', a, b));

  -- 2) Leituras centrais do grau (até 20)
  select count(*), count(rp.reading_id) into b, a from readings r
    left join reading_progress rp on rp.reading_id = r.id and rp.profile_id = me.id
   where r.grade_level = me.grade_level and r.layer = 'central';
  itens := itens || jsonb_build_object('key', 'leituras', 'label', 'Leituras centrais do grau', 'max', 20,
    'aplica', b > 0, 'pontos', case when b > 0 then round(20 * a / b, 1) end, 'detalhe', format('%s de %s', a, b));

  -- 3) Conversas da dupla: semanas com registro / semanas com dupla na janela (até 15)
  select count(distinct c.week_start) into a from seal_checkins c
   where c.kind = 'dupla' and c.week_start >= ini
     and c.group_id in (select group_id from relationships where kind = 'irmao_selo' and me.id in (member_a, member_b));
  select coalesce(sum(greatest(0, (least(hoje, coalesce(ended_at::date, hoje)) - greatest(ini, started_at::date)) / 7.0)), 0) into b
    from (select min(started_at) as started_at, max(ended_at) as ended_at from relationships
           where kind = 'irmao_selo' and me.id in (member_a, member_b) group by group_id) d
   where coalesce(ended_at::date, hoje) >= ini;
  b := ceil(b);
  itens := itens || jsonb_build_object('key', 'dupla', 'label', 'Conversas da dupla', 'max', 15,
    'aplica', b >= 1, 'pontos', case when b >= 1 then round(15 * least(1, a / b), 1) end, 'detalhe', format('%s de %s semanas', a, b));

  -- 4) Monografia do grau entregue no prazo (até 15)
  selo := (select min(date) from meetings where date >= me.grade_since::date and name ~* 'selo|oitava');
  prazo := selo - 14;
  select status, submitted_at into st, enviada from member_monographs
   where profile_id = me.id and grade_level = me.grade_level order by created_at desc limit 1;
  if g.requires_monograph and (enviada is not null or (prazo is not null and prazo < hoje)) then
    pts := case when enviada is not null and (prazo is null or (enviada at time zone 'America/Sao_Paulo')::date <= prazo) then 15
                when enviada is not null then 7.5 else 0 end;
    itens := itens || jsonb_build_object('key', 'monografia', 'label', 'Monografia do grau no prazo', 'max', 15, 'aplica', true, 'pontos', pts,
      'detalhe', case when enviada is null then 'não entregue' when pts = 15 then 'entregue no prazo' else 'entregue depois do prazo' end);
  else
    itens := itens || jsonb_build_object('key', 'monografia', 'label', 'Monografia do grau no prazo', 'max', 15, 'aplica', false, 'pontos', null, 'detalhe', 'prazo ainda não chegou');
  end if;

  -- 5) Monografias lidas como avaliador na janela (até 10)
  select count(*), count(*) filter (where verdict is not null) into b, a from monograph_reviews
   where reviewer_id = me.id and replaced_at is null and assigned_at::date >= ini;
  itens := itens || jsonb_build_object('key', 'avaliacoes', 'label', 'Monografias avaliadas como leitor', 'max', 10,
    'aplica', b > 0, 'pontos', case when b > 0 then round(10 * a / b, 1) end, 'detalhe', format('%s de %s', a, b));

  -- 6) Ofício diário: dias completos (no horário vale o dobro; recuperado vale meio) (até 5)
  select coalesce(sum(case when on_time and not recovered then 1 else .5 end), 0) into a from daily_offices
   where profile_id = me.id and date > ini and completed_at is not null;
  itens := itens || jsonb_build_object('key', 'acesso', 'label', 'Ofício diário (vela)', 'max', 5,
    'aplica', me.grade_level >= 1, 'pontos', case when me.grade_level >= 1 then round(5 * least(1, a / 60), 1) end,
    'detalhe', format('%s pontos em 90 dias', a));

  -- 7) Padrinho: encontros com afilhados marcados (até 5)
  select count(*) * 3, coalesce(sum((select count(*) from seal_checkins c where c.group_id = r.id and c.kind = 'padrinho')), 0) into b, a
    from relationships r where r.kind = 'padrinho' and r.member_a = me.id and coalesce(r.ended_at::date, hoje) >= ini;
  itens := itens || jsonb_build_object('key', 'padrinho', 'label', 'Encontros com afilhados', 'max', 5,
    'aplica', b > 0, 'pontos', case when b > 0 then round(5 * a / b, 1) end, 'detalhe', format('%s de %s', a, b));

  select coalesce(sum((i ->> 'pontos')::numeric), 0), coalesce(sum((i ->> 'max')::numeric), 0) into soma, soma_max
    from jsonb_array_elements(itens) i where (i ->> 'aplica')::boolean;
  pts := case when soma_max > 0 then round(100 * soma / soma_max) else 0 end;
  return jsonb_build_object('score', pts::int, 'nivel', nivel_assiduidade(pts::int), 'janela', format('%s a %s', to_char(ini, 'DD/MM/YYYY'), to_char(hoje, 'DD/MM/YYYY')), 'itens', itens);
end;
$$;

commit;
