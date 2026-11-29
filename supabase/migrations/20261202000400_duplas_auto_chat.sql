-- Duplas com sorteio automático todo dia, e conversas dentro do portal: a do grau e a da dupla.
--
-- 1. sortear_duplas_pendentes(), todo dia às 10h de Brasília: forma duplas entre quem está do Grau I
--    ao VII sem dupla (o mesmo sorteio do painel, turma por turma). Quem ficou sozinho na própria
--    turma há 7 dias ou mais forma dupla com outra pessoa sozinha do mesmo grau; se sobrar uma, entra
--    na dupla mais recente do grau, que vira trio. Cada pessoa de um grupo novo (ou que ganhou
--    alguém) recebe um e-mail com o nome da dupla.
--    Antes, o sorteio só rodava sozinho na promoção do encontro; quem entrou no grau por importação ou
--    pelo painel ficava sem dupla até alguém clicar em "Sortear duplas" na aba Turmas.
-- 2. mensagens: duas salas por pessoa. A do grau (todos do mesmo grau) e a da dupla (só a dupla ou o
--    trio atual; quando a dupla é desfeita, a conversa antiga deixa de aparecer). Em tempo real pelo
--    Supabase Realtime. Não há e-mail de mensagem: o portal mostra quantas há de novas.
begin;

-- ---------- 1. Sorteio automático ----------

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
  -- Turma por turma, como o botão do painel.
  for c in
    select p.grade_level as lv, (p.grade_since at time zone 'America/Sao_Paulo')::date as turma
      from profiles p
     where p.grade_level between 1 and 7 and is_active_in_grade(p.id, p.grade_level)
       and not exists (select 1 from relationships r where r.kind = 'irmao_selo' and r.ended_at is null
                        and r.grade_level = p.grade_level and p.id in (r.member_a, r.member_b))
     group by 1, 2 having count(*) >= 2
  loop
    n := n + draw_seal_siblings(c.lv, c.turma);
  end loop;

  -- Quem ficou sozinho na turma há 7 dias ou mais: dupla com outra pessoa sozinha do mesmo grau.
  for c in select distinct p.grade_level as lv from profiles p where p.grade_level between 1 and 7 loop
    select array_agg(p.id order by p.grade_since) into sos
      from profiles p
     where p.grade_level = c.lv and is_active_in_grade(p.id, c.lv)
       and p.grade_since <= now() - interval '7 days'
       and not exists (select 1 from relationships r where r.kind = 'irmao_selo' and r.ended_at is null
                        and r.grade_level = c.lv and p.id in (r.member_a, r.member_b));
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
      -- Sobrou uma: entra na dupla mais recente do grau que ainda é dupla (não trio).
      select r.group_id, array_agg(distinct m) as membros into grupo
        from relationships r, unnest(array[r.member_a, r.member_b]) m
       where r.kind = 'irmao_selo' and r.ended_at is null and r.grade_level = c.lv and r.group_id is not null
       group by r.group_id
      having count(distinct m) = 2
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
      format(E'Sua dupla do grau é %s.\n\nVocês têm vinte minutos por semana para conversar sobre a leitura e a prática do mês. Combinem o dia, a hora e a sala no portal; lá também dá para trocar mensagens.\n\nhttps://novaagora.org/portal.html#dupla',
             coalesce(nomes, 'alguém da sua turma')),
      'dupla:' || alvo.group_id);
  end loop;
  return n;
end;
$$;
revoke execute on function sortear_duplas_pendentes() from public, anon, authenticated;

select cron.schedule('agora-sortear-duplas', '0 13 * * *', $$select public.sortear_duplas_pendentes()$$);


-- ---------- 2. Conversas: a do grau e a da dupla ----------
-- Uma tabela para as duas salas. Grau: todos do mesmo grau, do 0 à Oitava. Dupla: só a dupla ou o
-- trio atual. Quem escreveu pode apagar a própria mensagem; a equipe de acolhimento lê qualquer sala
-- de grau e apaga o que for preciso.

create table mensagens (
  id          bigint generated always as identity primary key,
  grau        int references grades (level),
  dupla       uuid,
  autor       uuid not null references profiles (id) on delete cascade,
  corpo       text not null check (length(btrim(corpo)) between 1 and 2000),
  criada_em   timestamptz not null default now(),
  apagada_em  timestamptz,
  apagada_por uuid references profiles (id) on delete set null,
  check ((grau is null) <> (dupla is null))
);
create index mensagens_grau  on mensagens (grau, id desc) where grau is not null;
create index mensagens_dupla on mensagens (dupla, id desc) where dupla is not null;

/** Até quando cada pessoa leu cada sala ('grau:3', 'dupla:<uuid>'), para marcar as novas. */
create table mensagens_lidas (
  profile_id uuid not null references profiles (id) on delete cascade,
  sala       text not null,
  lida_em    timestamptz not null default now(),
  primary key (profile_id, sala)
);

/** A conta logada é da dupla (ou trio) atual com este group_id? */
create or replace function sou_da_dupla(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from relationships r where r.kind = 'irmao_selo' and r.ended_at is null
                  and r.group_id = p_group and auth.uid() in (r.member_a, r.member_b));
$$;

/** Pode ler a sala? Grau: o próprio (a equipe de acolhimento lê todos). Dupla: a atual. */
create or replace function pode_ler_sala(p_grau int, p_dupla uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_dupla is not null then sou_da_dupla(p_dupla)
              else p_grau = meu_grau() or has_role(array['acolhimento']) end;
$$;

alter table mensagens       enable row level security;
alter table mensagens_lidas enable row level security;
-- Leitura direta só para o Realtime avisar que chegou mensagem; o portal lê e escreve pelas funções.
create policy "conversa: ler" on mensagens for select to authenticated using (pode_ler_sala(grau, dupla));
grant select on mensagens to authenticated;

/**
 * As últimas 200 mensagens de uma sala, e marca a sala como lida. Com p_dupla, a conversa da dupla;
 * sem, a do grau (p_grau só vale para a equipe de acolhimento; o membro vê sempre o próprio grau).
 */
create or replace function conversa(p_dupla uuid default null, p_grau int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  g int;
  v_sala text;
  antes timestamptz;
  equipe boolean := has_role(array['acolhimento']);
  lista jsonb;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if p_dupla is not null then
    if not sou_da_dupla(p_dupla) then raise exception 'Esta dupla não é a sua atual.' using errcode = '42501'; end if;
    v_sala := 'dupla:' || p_dupla;
  else
    g := case when equipe and p_grau is not null then p_grau else meu_grau() end;
    v_sala := 'grau:' || g;
  end if;
  select l.lida_em into antes from mensagens_lidas l where l.profile_id = auth.uid() and l.sala = v_sala;
  select coalesce(jsonb_agg(x order by (x ->> 'id')::bigint), '[]'::jsonb) into lista from (
    select jsonb_build_object(
             'id', m.id, 'criada_em', m.criada_em, 'minha', m.autor = auth.uid(),
             'nome', coalesce(nullif(p.nickname, ''), p.name), 'avatar_path', p.avatar_path,
             'corpo', case when m.apagada_em is null then m.corpo end,
             'apagada', m.apagada_em is not null,
             'pode_apagar', m.apagada_em is null and (m.autor = auth.uid() or (m.grau is not null and equipe)),
             'nova', m.autor <> auth.uid() and (antes is null or m.criada_em > antes)) as x
      from mensagens m join profiles p on p.id = m.autor
     where (p_dupla is not null and m.dupla = p_dupla) or (p_dupla is null and m.grau = g)
     order by m.id desc limit 200) s;
  insert into mensagens_lidas (profile_id, sala, lida_em) values (auth.uid(), v_sala, now())
  on conflict (profile_id, sala) do update set lida_em = excluded.lida_em;
  return jsonb_build_object('sala', v_sala, 'grau', g, 'dupla', p_dupla, 'mensagens', lista);
end;
$$;

/** Manda uma mensagem: sem p_dupla, para a sala do próprio grau. Até 2000 caracteres e 30 por hora. */
create or replace function enviar_mensagem(p_corpo text, p_dupla uuid default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  novo bigint;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if p_dupla is not null and not sou_da_dupla(p_dupla) then
    raise exception 'Esta dupla não é a sua atual.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_corpo, ''))) = 0 then raise exception 'Escreva a mensagem.' using errcode = '22023'; end if;
  if length(p_corpo) > 2000 then raise exception 'A mensagem passa de 2000 caracteres.' using errcode = '22023'; end if;
  if (select count(*) from mensagens where autor = auth.uid() and criada_em > now() - interval '1 hour') >= 30 then
    raise exception 'Muitas mensagens em pouco tempo. Espere um pouco.' using errcode = '22023';
  end if;
  insert into mensagens (grau, dupla, autor, corpo)
  values (case when p_dupla is null then meu_grau() end, p_dupla, auth.uid(), btrim(p_corpo))
  returning id into novo;
  return novo;
end;
$$;

/** Apaga uma mensagem: quem escreveu, ou a equipe de acolhimento numa sala de grau. */
create or replace function apagar_mensagem(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  m mensagens;
begin
  select * into m from mensagens where id = p_id;
  if m.id is null or m.apagada_em is not null then return; end if;
  if m.autor <> auth.uid() and not (m.grau is not null and has_role(array['acolhimento'])) then
    raise exception 'Só quem escreveu pode apagar.' using errcode = '42501';
  end if;
  update mensagens set apagada_em = now(), apagada_por = auth.uid() where id = p_id;
end;
$$;

/** Quantas mensagens novas há na sala do grau e na da dupla: {"grau": n, "dupla": n}. */
create or replace function mensagens_novas() returns jsonb
language sql stable security definer set search_path = public as $$
  with salas as (
    select 'grau' as tipo, 'grau:' || meu_grau() as sala, meu_grau() as grau, null::uuid as dupla
    union all
    select 'dupla', 'dupla:' || r.group_id, null, r.group_id from relationships r
     where r.kind = 'irmao_selo' and r.ended_at is null and auth.uid() in (r.member_a, r.member_b)
     group by r.group_id)
  select coalesce(jsonb_object_agg(s.tipo, (
           select count(*) from mensagens m
            where m.autor <> auth.uid() and m.apagada_em is null
              and ((s.dupla is not null and m.dupla = s.dupla) or (s.dupla is null and m.grau = s.grau))
              and m.criada_em > coalesce((select l.lida_em from mensagens_lidas l
                                           where l.profile_id = auth.uid() and l.sala = s.sala), '-infinity'))), '{}'::jsonb)
    from salas s;
$$;

revoke execute on function sou_da_dupla(uuid), pode_ler_sala(int, uuid), conversa(uuid, int), enviar_mensagem(text, uuid),
  apagar_mensagem(bigint), mensagens_novas() from public, anon;
grant execute on function sou_da_dupla(uuid), pode_ler_sala(int, uuid), conversa(uuid, int), enviar_mensagem(text, uuid),
  apagar_mensagem(bigint), mensagens_novas() to authenticated;

alter publication supabase_realtime add table mensagens;

commit;
