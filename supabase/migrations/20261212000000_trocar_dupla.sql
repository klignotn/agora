-- Troca de dupla feita pela equipe, na aba Atividade do painel.
--
-- staff_trocar_dupla(pessoa, nova): tira a pessoa da dupla atual e a põe com outra pessoa do mesmo
-- grau (que também sai da dupla em que estava). Num trio, os outros dois continuam juntos. Quem ficou
-- sozinho nos grupos desfeitos forma dupla entre si, se forem dois do mesmo grau (p_juntar); se
-- sobrar um só, ele entra no sorteio diário. Sem p_nova, só tira a pessoa da dupla.
-- Avisa por e-mail as duplas novas e quem ficou sem dupla (p_avisar) e registra no audit_log.

begin;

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
  if nv is null or nv not between 1 and 7 then
    raise exception 'Só há duplas do Grau I ao VII.' using errcode = '22023';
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
     and (select min(grade_level) from profiles where id = any (sobra)) between 1 and 7 then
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

revoke execute on function staff_trocar_dupla(uuid, uuid, boolean, boolean) from public, anon;
grant execute on function staff_trocar_dupla(uuid, uuid, boolean, boolean) to authenticated;

commit;
