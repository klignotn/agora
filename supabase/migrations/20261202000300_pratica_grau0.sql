-- A prática diária do Grau I liberada para quem está no Grau 0, com uma chave no painel.
-- Com settings 'pratica_grau0' = 'on', o Grau 0 tem ofício diário, vela e presença, meditação com
-- o sigilo, horário fixo, lembrete por e-mail e análise por IA (só assinantes), tudo como no Grau I.
-- O grau continua 0 no cartão e na ficha; leituras, monografia, dupla e a trilha até a Porta de
-- Prata não mudam. As funções da prática passam a ler o "nível de prática" (nivel_pratica) em vez
-- do grau; o diário do ofício continua gravado com o grau real. Para desligar: a chave no painel
-- (aba Ofício) ou update settings set value = 'off' where key = 'pratica_grau0'.
begin;

insert into settings (key, value) values ('pratica_grau0', 'on')
on conflict (key) do update set value = excluded.value;

/** Nível de prática: o grau, ou 1 para o Grau 0 quando a chave pratica_grau0 está ligada. */
create or replace function nivel_pratica(p_level int) returns int
language sql stable security definer set search_path = public as $$
  select case when p_level = 0 and coalesce((select value from settings where key = 'pratica_grau0'), 'off') = 'on'
              then 1 else p_level end;
$$;

/** A chave, para a aba Ofício do painel (escada e ritos). */
create or replace function staff_pratica_grau0() returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role(array['escada', 'ritos']) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  return coalesce((select value from settings where key = 'pratica_grau0'), 'off') = 'on';
end;
$$;

create or replace function staff_set_pratica_grau0(p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(array['escada', 'ritos']) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  insert into settings (key, value) values ('pratica_grau0', case when p_on then 'on' else 'off' end)
  on conflict (key) do update set value = excluded.value;
  return p_on;
end;
$$;

revoke execute on function staff_pratica_grau0(), staff_set_pratica_grau0(boolean) from public, anon;
grant execute on function nivel_pratica(int), staff_pratica_grau0(), staff_set_pratica_grau0(boolean) to authenticated;

create or replace function etapa_atual(p_profile uuid) returns jsonb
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
  me.grade_level := nivel_pratica(me.grade_level);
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

create or replace function conceder_insignias(p_profile uuid) returns jsonb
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
  me.grade_level := nivel_pratica(me.grade_level);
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

create or replace function today_office() returns jsonb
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
  me.grade_level := nivel_pratica(me.grade_level);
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

create or replace function complete_task(p_kind text, p_minutes numeric default null, p_note text default null) returns jsonb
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
  me.grade_level := nivel_pratica(me.grade_level);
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
    values (me.id, (select p.grade_level from profiles p where p.id = me.id), 'grau', hoje, left(coalesce(et ->> 'question', 'Ofício do dia'), 200), nota);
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

create or replace function my_sky() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles;
  hoje date := today_br();
  lua date := lua_cheia_ate(today_br());
begin
  select * into me from profiles where id = auth.uid();
  me.grade_level := nivel_pratica(me.grade_level);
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

create or replace function my_florilegio() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles;
  desde date;
begin
  select * into me from profiles where id = auth.uid();
  me.grade_level := nivel_pratica(me.grade_level);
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

create or replace function recover_day(p_date date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me profiles;
  r daily_readings;
  desde date;
begin
  select * into me from profiles where id = auth.uid();
  me.grade_level := nivel_pratica(me.grade_level);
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

create or replace function enviar_lembretes_oficio() returns int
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
     where pr.lembrete_oficio and nivel_pratica(pr.grade_level) >= 1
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

create or replace function ai_gate(p_profile uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  p profiles;
  g grades;
  usadas int;
  assinante boolean;
begin
  select * into p from profiles where id = p_profile;
  if p.id is null then return jsonb_build_object('ok', false, 'reason', 'Conta não encontrada.'); end if;
  select * into g from grades where level = p.grade_level;
  assinante := exists (select 1 from members where profile_id = p.id and status = 'ativo')
            or exists (select 1 from staff_roles where profile_id = p.id);
  select count(*) into usadas from journal_analyses
   where profile_id = p.id and (created_at at time zone 'America/Sao_Paulo') >= date_trunc('month', now() at time zone 'America/Sao_Paulo');
  return jsonb_build_object(
    'ok', assinante and nivel_pratica(p.grade_level) >= 1 and p.ai_consent_at is not null and usadas < 20,
    'reason', case
      when not assinante then 'A análise por IA é exclusiva para assinantes.'
      when nivel_pratica(p.grade_level) < 1 then 'A análise por IA começa no Grau I.'
      when p.ai_consent_at is null then 'Falta o seu consentimento para a análise por IA.'
      when usadas >= 20 then 'Você já usou as 20 análises deste mês.'
    end,
    'used', usadas, 'limit', 20,
    'grade', p.grade_level, 'sphere', g.sphere, 'subgrade', subgrade_for(p.grade_level, p.grade_since),
    'word', g.word, 'word_meaning', g.word_meaning, 'question', g.journal_question, 'grade_name', g.name);
end;
$$;

create or replace function registrar_presenca(p_vela boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me profiles;
  agora timestamp := now() at time zone 'America/Sao_Paulo';
  dif int;
  no_h boolean;
  r presencas;
begin
  select * into me from profiles where id = auth.uid();
  me.grade_level := nivel_pratica(me.grade_level);
  if me.id is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if me.grade_level < 1 then return null; end if;
  dif := abs(extract(epoch from (agora::time - me.horario_fixo))::int / 60);
  dif := least(dif, 1440 - dif);
  no_h := dif <= 60;
  if p_vela and not no_h then
    raise exception 'A vela se acende perto do seu horário fixo (%).', to_char(me.horario_fixo, 'HH24:MI') using errcode = '22023';
  end if;
  insert into presencas (profile_id, date, at, no_horario) values (me.id, agora::date, now(), no_h)
  on conflict (profile_id, date) do update
     set at = case when excluded.no_horario and not presencas.no_horario then excluded.at else presencas.at end,
         no_horario = presencas.no_horario or excluded.no_horario
  returning * into r;
  return to_jsonb(r);
end;
$$;

create or replace function my_profile() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(p) - 'staff_notes' - 'pending_invite' - 'assiduidade_score' - 'assiduidade_nivel' - 'assiduidade_em' || jsonb_build_object(
    'email', u.email,
    'subgrade', subgrade_for(p.grade_level, p.grade_since),
    'moons_in_grade', moons_since(p.grade_since),
    'subscribed', has_active_subscription(),
    'pratica', nivel_pratica(p.grade_level) >= 1,
    'subscription', (
      select jsonb_build_object('status', m.status, 'plan', m.plan, 'paid_until', m.paid_until,
                                'joined_at', m.joined_at, 'payment_method', m.payment_method,
                                'price', m.price, 'updated_at', m.updated_at,
                                'last_charge_at', m.last_charge_at, 'welcome_sent_at', m.welcome_sent_at)
        from members m where m.profile_id = p.id),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('from', h.from_level, 'to', h.to_level, 'at', h.created_at) order by h.created_at)
        from grade_history h where h.profile_id = p.id), '[]'::jsonb)
  )
  from profiles p
  join auth.users u on u.id = p.id
  where p.id = auth.uid();
$$;

commit;
