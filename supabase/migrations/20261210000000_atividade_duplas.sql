-- Atividade de quem está no portal, e duplas só entre quem é assíduo.
--
-- 1. acessos: um registro por pessoa por dia, com as páginas do portal abertas (sem conteúdo nenhum).
--    O site chama registrar_acesso() ao abrir cada página logada (no máximo a cada 15 minutos por página).
-- 2. ultimo_sinal() e dias_ativos(): o último sinal de vida (portal, vela ou login) e quantos dias a
--    pessoa deu sinal numa janela (acesso, vela ou ofício do dia).
-- 3. staff_atividade(): o painel de atividade da equipe (aba Atividade): quantos entram por dia, o que
--    fazem, quais páginas abrem, cada pessoa com o último acesso e cada dupla com o último acesso dos dois.
-- 4. Duplas:
--    * o sorteio (da turma, dos que ficaram sozinhos e o botão do painel) só põe em dupla quem deu sinal
--      nos últimos 7 dias, e junta pessoas de ritmo parecido (dias ativos nos últimos 14 dias);
--    * trocar_duplas_inativas(), antes do sorteio diário: se alguém da dupla está há 14 dias sem entrar,
--      a dupla é desfeita ("troca por ausência") e quem está presente ganha outra no mesmo sorteio. Quem
--      sumiu volta ao sorteio quando voltar a entrar.
--    O registro de acessos começa em 01/12/2026: antes disso só havia a vela e o login, então ninguém é
--    trocado por ausência antes de 15/12/2026.
begin;

-- ---------- 1. Acessos ----------

create table if not exists acessos (
  profile_id   uuid not null references profiles (id) on delete cascade,
  date         date not null,
  primeiro_em  timestamptz not null default now(),
  ultimo_em    timestamptz not null default now(),
  vezes        int not null default 1,
  paginas      text[] not null default '{}',
  primary key (profile_id, date)
);
create index if not exists acessos_data_idx on acessos (date);
-- Sem políticas: só as funções abaixo escrevem e só a equipe lê, pelo painel.
alter table acessos enable row level security;

/** Marca que a conta logada abriu uma página do portal hoje (nome curto da página, sem conteúdo). */
create or replace function registrar_acesso(p_pagina text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  pg text := nullif(left(regexp_replace(lower(coalesce(p_pagina, '')), '[^a-z0-9-]', '', 'g'), 30), '');
begin
  if auth.uid() is null then return; end if;
  insert into acessos (profile_id, date, paginas)
  values (auth.uid(), today_br(), case when pg is null then '{}'::text[] else array[pg] end)
  on conflict (profile_id, date) do update
     set ultimo_em = now(),
         vezes = least(acessos.vezes + 1, 100000),
         paginas = case when pg is null or pg = any (acessos.paginas) or cardinality(acessos.paginas) >= 30
                        then acessos.paginas else acessos.paginas || pg end;
end;
$$;

-- ---------- 2. Sinais de vida ----------

/** O último sinal de vida da pessoa: página do portal, vela ou login. */
create or replace function ultimo_sinal(p_profile uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(
    (select max(ultimo_em) from acessos where profile_id = p_profile),
    (select max(at) from presencas where profile_id = p_profile),
    (select last_sign_in_at from auth.users where id = p_profile));
$$;

/** Em quantos dias dos últimos p_dias a pessoa deu sinal (acesso, vela ou ofício do dia). */
create or replace function dias_ativos(p_profile uuid, p_dias int) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from (
    select date from acessos where profile_id = p_profile and date > today_br() - p_dias
    union
    select date from presencas where profile_id = p_profile and date > today_br() - p_dias
    union
    select date from daily_offices where profile_id = p_profile and date > today_br() - p_dias
       and (reading_done or practice_done or journal_done)) d;
$$;

/** Pode entrar no sorteio de duplas: deu sinal nos últimos 7 dias. */
create or replace function apto_para_dupla(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(ultimo_sinal(p_profile) >= now() - interval '7 days', false);
$$;

/** Sumiu da dupla: 14 dias sem sinal, contando a partir de 01/12/2026 (início do registro de acessos). */
create or replace function ausente_da_dupla(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select greatest(ultimo_sinal(p_profile), timestamptz '2026-12-01 00:00:00-03') < now() - interval '14 days';
$$;

-- ---------- 3. Sorteio só entre quem é assíduo ----------

/**
 * Sorteia duplas entre os membros de um grau que entraram nele na mesma data (a turma), sem dupla
 * atual nesse grau e com sinal nos últimos 7 dias. Junta quem tem ritmo parecido (dias ativos nos
 * últimos 14 dias) e evita repetir pares antigos; se sobrar um, forma um trio.
 */
create or replace function draw_seal_siblings(p_level int, p_cohort date) returns int
language plpgsql security definer set search_path = public as $$
declare
  pool    uuid[];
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
  select array_agg(x.id order by x.ritmo desc, random()) into pool from (
    select p.id, dias_ativos(p.id, 14) as ritmo
      from profiles p
     where p.grade_level = p_level
       and (p.grade_since at time zone 'America/Sao_Paulo')::date = p_cohort
       and is_active_in_grade(p.id, p_level)
       and apto_para_dupla(p.id)
       and not exists (select 1 from relationships r
                        where r.kind = 'irmao_selo' and r.ended_at is null and r.grade_level = p_level
                          and p.id in (r.member_a, r.member_b))) x;
  n := coalesce(array_length(pool, 1), 0);
  if n < 2 then return 0; end if;
  used := array_fill(false, array[n]);

  for i in 1 .. n loop
    continue when used[i];
    pick := null;
    -- O mais próximo no ritmo que nunca foi dupla desta pessoa; se não houver, o próximo livre.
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

  -- Número ímpar: quem sobrou entra no último grupo (o de ritmo mais próximo), que vira trio.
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

/**
 * Desfaz as duplas (e trios) com alguém há 14 dias sem entrar, se a dupla já tem 14 dias. Quem está
 * presente recebe um aviso e entra no sorteio do mesmo dia. Devolve quantas duplas foram desfeitas.
 */
create or replace function trocar_duplas_inativas() returns int
language plpgsql security definer set search_path = public as $$
declare
  g record;
  n int := 0;
  pessoa uuid;
begin
  for g in
    select r.group_id, array_agg(distinct m) as membros
      from relationships r, unnest(array[r.member_a, r.member_b]) m
     where r.kind = 'irmao_selo' and r.ended_at is null and r.group_id is not null
     group by r.group_id
    having min(r.started_at) <= now() - interval '14 days'
  loop
    continue when not exists (select 1 from unnest(g.membros) m where ausente_da_dupla(m));
    update relationships set ended_at = now(), ended_reason = 'troca por ausência'
     where group_id = g.group_id and ended_at is null;
    n := n + 1;
    for pessoa in select m from unnest(g.membros) m where apto_para_dupla(m) loop
      perform queue_email(pessoa, 'Uma nova dupla a caminho',
        E'Sua dupla ficou mais de duas semanas sem entrar no portal. Para que a conversa da semana não pare, você entra hoje no sorteio de uma nova dupla, entre quem tem estado presente.\n\nAssim que ela for formada, o nome chega por aqui e aparece no portal.\n\nhttps://novaagora.org/portal.html#dupla',
        'dupla-troca:' || g.group_id);
    end loop;
  end loop;
  return n;
end;
$$;

/**
 * Todo dia às 10h de Brasília: desfaz as duplas com alguém ausente e forma duplas entre quem está do
 * Grau I ao VII sem dupla e com sinal nos últimos 7 dias, de ritmo parecido. Turma por turma, como o
 * botão do painel; quem ficou sozinho na turma há 7 dias ou mais forma dupla com outra pessoa sozinha
 * do mesmo grau; se sobrar uma, entra na dupla mais recente do grau em que os dois estão presentes.
 */
create or replace function sortear_duplas_pendentes() returns int
language plpgsql security definer set search_path = public as $$
declare
  inicio timestamptz := now();  -- started_at dos grupos novos = now() desta transação
  c record;
  n int := 0;
  sos uuid[];
  i int;
  g uuid;
  alvo record;
  grupo record;
  nomes text;
begin
  perform trocar_duplas_inativas();

  -- Turma por turma, como o botão do painel.
  for c in
    select p.grade_level as lv, (p.grade_since at time zone 'America/Sao_Paulo')::date as turma
      from profiles p
     where p.grade_level between 1 and 7 and is_active_in_grade(p.id, p.grade_level) and apto_para_dupla(p.id)
       and not exists (select 1 from relationships r where r.kind = 'irmao_selo' and r.ended_at is null
                        and r.grade_level = p.grade_level and p.id in (r.member_a, r.member_b))
     group by 1, 2 having count(*) >= 2
  loop
    n := n + draw_seal_siblings(c.lv, c.turma);
  end loop;

  -- Quem ficou sozinho na turma há 7 dias ou mais: dupla com outra pessoa sozinha do mesmo grau,
  -- de ritmo parecido.
  for c in select distinct p.grade_level as lv from profiles p where p.grade_level between 1 and 7 loop
    select array_agg(x.id order by x.ritmo desc, x.grade_since) into sos from (
      select p.id, p.grade_since, dias_ativos(p.id, 14) as ritmo
        from profiles p
       where p.grade_level = c.lv and is_active_in_grade(p.id, c.lv) and apto_para_dupla(p.id)
         and p.grade_since <= now() - interval '7 days'
         and not exists (select 1 from relationships r where r.kind = 'irmao_selo' and r.ended_at is null
                          and r.grade_level = c.lv and p.id in (r.member_a, r.member_b))) x;
    continue when sos is null;
    i := 1;
    while i + 1 <= array_length(sos, 1) loop
      g := gen_random_uuid();
      insert into relationships (kind, member_a, member_b, group_id, grade_level, cohort)
      values ('irmao_selo', sos[i], sos[i + 1], g, c.lv, today_br());
      n := n + 1;
      i := i + 2;
    end loop;
    if i = array_length(sos, 1) then
      -- Sobrou uma: entra na dupla mais recente do grau (não trio) em que os dois estão presentes.
      select r.group_id, array_agg(distinct m) as membros into grupo
        from relationships r, unnest(array[r.member_a, r.member_b]) m
       where r.kind = 'irmao_selo' and r.ended_at is null and r.grade_level = c.lv and r.group_id is not null
       group by r.group_id
      having count(distinct m) = 2 and bool_and(apto_para_dupla(m))
       order by max(r.started_at) desc limit 1;
      if grupo.group_id is not null then
        insert into relationships (kind, member_a, member_b, group_id, grade_level, cohort)
        select 'irmao_selo', m, sos[i], grupo.group_id, c.lv, today_br() from unnest(grupo.membros) m;
      end if;
    end if;
  end loop;

  -- Aviso por e-mail a cada pessoa dos grupos que nasceram ou cresceram agora.
  for alvo in
    select distinct x.pessoa, x.group_id
      from relationships r
     cross join lateral (values (r.member_a, r.group_id), (r.member_b, r.group_id)) as x (pessoa, group_id)
     where r.kind = 'irmao_selo' and r.ended_at is null and r.started_at >= inicio
  loop
    select string_agg(coalesce(nullif(p.nickname, ''), p.name), ' e ' order by p.name) into nomes
      from profiles p
     where p.id <> alvo.pessoa
       and p.id in (select unnest(array[r.member_a, r.member_b]) from relationships r
                     where r.kind = 'irmao_selo' and r.ended_at is null and r.group_id = alvo.group_id);
    perform queue_email(alvo.pessoa, 'Sua dupla na Ágora',
      format(E'Sua dupla do grau é %s.\n\nVocês têm vinte minutos por semana para conversar sobre a leitura e a prática do mês. Combinem o dia e a hora no portal; a conversa é por vídeo, lá mesmo, e dá para trocar mensagens.\n\nhttps://novaagora.org/portal.html#dupla',
             coalesce(nomes, 'alguém da sua turma')),
      'dupla:' || alvo.group_id);
  end loop;
  return n;
end;
$$;

-- ---------- 4. Painel de atividade (equipe) ----------

/**
 * Atividade dos últimos p_dias (7 a 90): resumo, pessoas ativas por dia, o que fizeram, páginas mais
 * abertas, cada pessoa com o último acesso e cada dupla com o último acesso dos dois. Não lê diário,
 * anotações, mensagens nem pagamento: só datas e contagens.
 */
create or replace function staff_atividade(p_dias int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d int := least(greatest(coalesce(p_dias, 30), 7), 90);
  ini date;
  t0 timestamptz;
  hoje0 timestamptz := today_br()::timestamp at time zone 'America/Sao_Paulo';
  res jsonb;
begin
  perform require_role(array['membros', 'acolhimento']);
  ini := today_br() - d + 1;
  t0 := ini::timestamp at time zone 'America/Sao_Paulo';

  with
  -- Dias em que cada pessoa deu sinal na janela: página do portal, vela ou ofício do dia.
  dia_ativo as materialized (
    select profile_id, date from acessos where date >= ini
    union select profile_id, date from presencas where date >= ini
    union select profile_id, date from daily_offices where date >= ini and (reading_done or practice_done or journal_done)),
  sinal as materialized (
    select p.id, p.name, p.nickname, p.grade_level, p.assiduidade_nivel, p.avatar_path,
           ultimo_sinal(p.id) as visto,
           (select count(*) from dia_ativo a where a.profile_id = p.id)::int as dias
      from profiles p),
  -- O que cada pessoa fez na janela (só contagens).
  feito as materialized (
    select profile_id as id, 'oficio' as chave, count(*)::int as vezes from daily_offices where date >= ini and completed_at is not null group by 1
    union all select profile_id, 'pratica', count(*) from practice_sessions where date >= ini group by 1
    union all select profile_id, 'leitura', count(*) from reading_progress where read_at >= t0 group by 1
    union all select profile_id, 'texto', count(*) from text_opens where opened_at >= t0 group by 1
    union all select profile_id, 'vela', count(*) from presencas where date >= ini group by 1
    union all select profile_id, 'conversa', count(*) from seal_checkins where created_at >= t0 group by 1
    union all select autor, 'mensagem', count(*) from mensagens where criada_em >= t0 and apagada_em is null group by 1
    union all select autor, 'mural', count(*) from mural_posts where criado_em >= t0 and apagado_em is null group by 1
    union all select profile_id, 'encontro', count(*) from meeting_presence where event_date >= ini group by 1
    union all select profile_id, 'taro', count(*) from tarot_estudo where estudada_em >= t0 group by 1
    union all select profile_id, 'video', count(*) from video_tentativas where created_at >= t0 and resultado = 'conectou' group by 1),
  grupo as materialized (
    select r.group_id, min(r.grade_level) as grade_level, min(r.started_at) as desde, array_agg(distinct m) as membros
      from relationships r, unnest(array[r.member_a, r.member_b]) m
     where r.kind = 'irmao_selo' and r.ended_at is null and r.group_id is not null
     group by r.group_id)
  select jsonb_build_object(
    'dias', d,
    'resumo', (select jsonb_build_object(
        'contas', count(*),
        'hoje', count(*) filter (where s.visto >= hoje0),
        'semana', count(*) filter (where s.visto >= now() - interval '7 days'),
        'periodo', count(*) filter (where s.dias > 0 or s.visto >= t0),
        'sumidos', count(*) filter (where s.grade_level >= 1 and (s.visto is null or s.visto < now() - interval '14 days')),
        'nunca', count(*) filter (where s.visto is null))
      from sinal s),
    'por_dia', (select coalesce(jsonb_agg(jsonb_build_object('dia', g.dia, 'pessoas',
          (select count(distinct a.profile_id) from dia_ativo a where a.date = g.dia)) order by g.dia), '[]'::jsonb)
      from (select generate_series(ini, today_br(), interval '1 day')::date as dia) g),
    'paginas', (select coalesce(jsonb_agg(jsonb_build_object('pagina', x.pg, 'pessoas', x.n) order by x.n desc, x.pg), '[]'::jsonb) from (
        select pg, count(distinct a.profile_id)::int as n from acessos a, unnest(a.paginas) pg
         where a.date > today_br() - 7 group by pg) x),
    'atividades', (select coalesce(jsonb_agg(jsonb_build_object('chave', x.chave, 'vezes', x.vezes, 'pessoas', x.pessoas) order by x.pessoas desc), '[]'::jsonb) from (
        select chave, sum(vezes)::int as vezes, count(distinct id)::int as pessoas from feito group by chave) x),
    'pessoas', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', s.id, 'name', coalesce(nullif(s.name, ''), '(sem nome)'), 'nickname', s.nickname,
                 'grade_level', s.grade_level, 'nivel', s.assiduidade_nivel, 'avatar_path', s.avatar_path,
                 'visto', s.visto, 'dias', s.dias,
                 'atividades', coalesce((select sum(f.vezes) from feito f where f.id = s.id), 0),
                 'feito', (select jsonb_object_agg(f.chave, f.vezes) from feito f where f.id = s.id),
                 'dupla', (select g.group_id from grupo g where s.id = any (g.membros) limit 1))
               order by s.visto desc nulls last, s.name), '[]'::jsonb)
      from sinal s),
    'duplas', (select coalesce(jsonb_agg(jsonb_build_object(
                 'group_id', g.group_id, 'grade_level', g.grade_level, 'desde', g.desde,
                 'conversas', (select count(distinct c.week_start) from seal_checkins c where c.group_id = g.group_id and c.created_at >= t0),
                 'membros', (select jsonb_agg(jsonb_build_object('id', s.id, 'name', coalesce(nullif(s.nickname, ''), s.name),
                                 'visto', s.visto, 'dias', s.dias, 'ausente', ausente_da_dupla(s.id)) order by s.name)
                               from sinal s where s.id = any (g.membros)))
               order by (select min(s.visto) from sinal s where s.id = any (g.membros)) nulls first), '[]'::jsonb)
      from grupo g),
    'trocas', (select coalesce(jsonb_agg(jsonb_build_object('quando', x.quando, 'grade_level', x.grade_level, 'nomes', x.nomes) order by x.quando desc), '[]'::jsonb) from (
        select max(r.ended_at) as quando, min(r.grade_level) as grade_level,
               (select jsonb_agg(coalesce(nullif(p.nickname, ''), p.name) order by p.name) from profiles p
                 where p.id in (select unnest(array[r2.member_a, r2.member_b]) from relationships r2 where r2.group_id = r.group_id)) as nomes
          from relationships r
         where r.kind = 'irmao_selo' and r.ended_reason = 'troca por ausência' and r.ended_at >= t0
         group by r.group_id) x))
  into res;
  return res;
end;
$$;

revoke execute on function registrar_acesso(text), ultimo_sinal(uuid), dias_ativos(uuid, int), apto_para_dupla(uuid),
  ausente_da_dupla(uuid), draw_seal_siblings(int, date), trocar_duplas_inativas(), sortear_duplas_pendentes(),
  staff_atividade(int) from public, anon;
revoke execute on function ultimo_sinal(uuid), dias_ativos(uuid, int), apto_para_dupla(uuid), ausente_da_dupla(uuid),
  draw_seal_siblings(int, date), trocar_duplas_inativas(), sortear_duplas_pendentes() from authenticated;
grant execute on function registrar_acesso(text), staff_atividade(int) to authenticated;

commit;
