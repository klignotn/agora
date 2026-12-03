-- Duplas também no Grau 0.
--
-- 1. O sorteio diário (sortear_duplas_pendentes) e a troca pela equipe (staff_trocar_dupla) passam a
--    valer do Grau 0 ao VII. No Grau 0 a turma é o dia em que a pessoa entrou; quem fica sozinho na
--    turma por 7 dias forma dupla com outra pessoa sozinha do grau, como nos outros graus.
-- 2. Ao mudar de grau, a dupla do grau anterior termina ("mudança de grau"): a pessoa entra no
--    sorteio do grau novo, e quem ficou forma nova dupla no sorteio do seu grau.

begin;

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
     where p.grade_level between 0 and 7 and is_active_in_grade(p.id, p.grade_level) and apto_para_dupla(p.id)
       and not exists (select 1 from relationships r where r.kind = 'irmao_selo' and r.ended_at is null
                        and r.grade_level = p.grade_level and p.id in (r.member_a, r.member_b))
     group by 1, 2 having count(*) >= 2
  loop
    n := n + draw_seal_siblings(c.lv, c.turma);
  end loop;

  -- Quem ficou sozinho na turma há 7 dias ou mais: dupla com outra pessoa sozinha do mesmo grau,
  -- de ritmo parecido.
  for c in select distinct p.grade_level as lv from profiles p where p.grade_level between 0 and 7 loop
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

create or replace function staff_trocar_dupla(p_pessoa uuid, p_nova uuid default null,
                                              p_juntar boolean default true, p_avisar boolean default true)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  nv      int;
  nv2     int;
  antigos uuid[];
  sobra   uuid[];
  novos   uuid[] := '{}';
  g       uuid;
  alvo    record;
  nomes   text;
begin
  perform require_role(array['membros', 'acolhimento']);
  select grade_level into nv from profiles where id = p_pessoa;
  if nv is null or nv not between 0 and 7 then
    raise exception 'Só há duplas do Grau 0 ao VII.' using errcode = '22023';
  end if;
  if p_nova is not null then
    if p_nova = p_pessoa then raise exception 'Escolha outra pessoa para a dupla.' using errcode = '22023'; end if;
    select grade_level into nv2 from profiles where id = p_nova;
    if nv2 is distinct from nv then
      raise exception 'A nova dupla precisa estar no mesmo grau.' using errcode = '22023';
    end if;
  end if;

  -- Os grupos atuais das duas pessoas.
  select coalesce(array_agg(distinct r.group_id), '{}') into antigos
    from relationships r
   where r.kind = 'irmao_selo' and r.ended_at is null and r.group_id is not null
     and (p_pessoa in (r.member_a, r.member_b) or p_nova in (r.member_a, r.member_b));

  -- Tira as duas dos grupos (num trio, as linhas entre os outros dois continuam).
  update relationships set ended_at = now(), ended_reason = 'troca pela equipe'
   where kind = 'irmao_selo' and ended_at is null
     and (p_pessoa in (member_a, member_b) or p_nova in (member_a, member_b));

  -- Quem ficou sem dupla nesses grupos.
  select coalesce(array_agg(distinct m), '{}') into sobra
    from relationships r, unnest(array[r.member_a, r.member_b]) m
   where r.kind = 'irmao_selo' and r.group_id = any (antigos)
     and m <> p_pessoa and m is distinct from p_nova
     and not exists (select 1 from relationships x
                      where x.kind = 'irmao_selo' and x.ended_at is null and m in (x.member_a, x.member_b));

  if p_nova is not null then
    g := gen_random_uuid();
    insert into relationships (kind, member_a, member_b, group_id, grade_level, cohort)
    values ('irmao_selo', p_pessoa, p_nova, g, nv, today_br());
    novos := novos || g;
  end if;

  if p_juntar and cardinality(sobra) = 2
     and (select count(distinct grade_level) from profiles where id = any (sobra)) = 1
     and (select min(grade_level) from profiles where id = any (sobra)) between 0 and 7 then
    g := gen_random_uuid();
    insert into relationships (kind, member_a, member_b, group_id, grade_level, cohort)
    values ('irmao_selo', sobra[1], sobra[2], g, (select grade_level from profiles where id = sobra[1]), today_br());
    novos := novos || g;
    sobra := '{}';
  end if;

  if p_avisar then
    for alvo in
      select distinct x.pessoa, x.group_id
        from relationships r
       cross join lateral (values (r.member_a, r.group_id), (r.member_b, r.group_id)) as x (pessoa, group_id)
       where r.kind = 'irmao_selo' and r.ended_at is null and r.group_id = any (novos)
    loop
      select string_agg(coalesce(nullif(p.nickname, ''), p.name), ' e ' order by p.name) into nomes
        from profiles p
       where p.id <> alvo.pessoa
         and p.id in (select unnest(array[r.member_a, r.member_b]) from relationships r
                       where r.kind = 'irmao_selo' and r.ended_at is null and r.group_id = alvo.group_id);
      perform queue_email(alvo.pessoa, 'Sua dupla na Ágora',
        format(E'Sua dupla do grau agora é %s.\n\nVocês têm vinte minutos por semana para conversar sobre a leitura e a prática do mês. Combinem o dia e a hora no portal; a conversa é por vídeo, lá mesmo, e dá para trocar mensagens.\n\nhttps://novaagora.org/portal.html#dupla',
               coalesce(nomes, 'alguém do seu grau')),
        'dupla:' || alvo.group_id);
    end loop;
    for alvo in select unnest(sobra) as pessoa loop
      perform queue_email(alvo.pessoa, 'Uma nova dupla a caminho',
        E'As duplas do seu grau foram refeitas, e a sua conversa da semana vai ganhar outra companhia. Você entra no próximo sorteio, entre quem tem estado presente.\n\nAssim que a nova dupla for formada, o nome chega por aqui e aparece no portal.\n\nhttps://novaagora.org/portal.html#dupla',
        'dupla-troca:' || alvo.pessoa || ':' || today_br());
    end loop;
  end if;

  insert into audit_log (actor, table_name, op, row_id, new_data)
  values (auth.uid(), 'relationships', 'trocar_dupla', p_pessoa::text,
          jsonb_build_object('nova', p_nova, 'desfeitos', antigos, 'novos', novos, 'sozinhos', sobra));

  return jsonb_build_object(
    'novas', cardinality(novos),
    'sozinhos', (select coalesce(jsonb_agg(coalesce(nullif(p.nickname, ''), p.name)), '[]'::jsonb) from profiles p where p.id = any (sobra)));
end;
$$;

create or replace function track_grade_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.grade_level is distinct from old.grade_level then
    new.grade_since := now();
    insert into grade_history (profile_id, from_level, to_level, reason)
    values (new.id, old.grade_level, new.grade_level, coalesce(nullif(current_setting('agora.grade_reason', true), ''), 'manual'));
    -- A dupla é do grau: ao mudar de grau, a do grau anterior termina (num trio, os outros dois seguem).
    update relationships set ended_at = now(), ended_reason = 'mudança de grau'
     where kind = 'irmao_selo' and ended_at is null and grade_level is distinct from new.grade_level
       and new.id in (member_a, member_b);
  end if;
  new.updated_at := now();
  return new;
end;
$$;

commit;
