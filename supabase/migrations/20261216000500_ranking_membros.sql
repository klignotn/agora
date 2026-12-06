-- Ranking dos membros mais ativos (fim do Início do portal).
--
-- Pontos dos últimos 30 dias, no fuso de Brasília:
--   ofício do dia completo = 3; presença do dia (vela) = 1; dia com prática registrada = 1.
-- Fica de fora quem tem papel na equipe (staff_roles: fundadores e moderadores) e quem pediu
-- para não aparecer (profiles.aparece_no_ranking = false). O nome mostrado é o apelido ou o
-- primeiro nome com a inicial do sobrenome; nada além disso sai daqui.

begin;

alter table profiles add column aparece_no_ranking boolean not null default true;
grant update (aparece_no_ranking) on profiles to authenticated;

/** Os 5 primeiros e a posição de quem pergunta (mesmo fora do top 5). */
create function ranking_membros() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  desde date := today_br() - 29;
  res jsonb;
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  with pontos as (
    select profile_id, sum(p) as pts from (
      select profile_id, 3 as p from daily_offices where date >= desde and completed_at is not null
      union all
      select profile_id, 1 from presencas where date >= desde
      union all
      select profile_id, 1 from practice_sessions where date >= desde
        -- um ponto por dia com prática, não por sessão
        group by profile_id, date
    ) x group by profile_id
  ), elegiveis as (
    select pr.id, pr.grade_level, coalesce(po.pts, 0) as pts,
           coalesce(nullif(btrim(pr.nickname), ''),
             nullif(btrim(split_part(btrim(pr.name), ' ', 1)
               || case when btrim(pr.name) like '% %'
                       then ' ' || left(regexp_replace(btrim(pr.name), '^.* ', ''), 1) || '.' else '' end), ''),
             'Membro') as nome,
           pr.aparece_no_ranking
      from profiles pr
      left join pontos po on po.profile_id = pr.id
     where pr.grade_level >= 1
       and not exists (select 1 from staff_roles s where s.profile_id = pr.id)
  ), ordenados as (
    select e.*, rank() over (order by pts desc) as pos
      from elegiveis e
     where e.pts > 0 and e.aparece_no_ranking
  )
  select jsonb_build_object(
    'dias', 30,
    'top', coalesce((select jsonb_agg(jsonb_build_object('pos', pos, 'nome', nome, 'grau', grade_level,
                       'pontos', pts, 'eu', id = eu) order by pos, nome)
                     from (select * from ordenados order by pos, nome limit 5) t), '[]'::jsonb),
    -- A minha posição conta só quem aparece; quem saiu do ranking vê onde estaria.
    'eu', (select jsonb_build_object('pontos', e.pts,
             'pos', 1 + (select count(*) from ordenados o where o.pts > e.pts and o.id <> eu))
             from elegiveis e where e.id = eu and e.pts > 0),
    'participa', (select aparece_no_ranking from profiles where id = eu),
    'equipe', exists (select 1 from staff_roles where profile_id = eu)
  ) into res;
  return res;
end;
$$;
revoke execute on function ranking_membros() from public, anon;
grant execute on function ranking_membros() to authenticated;

commit;
