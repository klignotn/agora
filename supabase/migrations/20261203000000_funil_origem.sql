-- =====================================================================
-- Funil de cadastro: de onde cada conta chegou, e os números do fundador.
--
-- A origem é o primeiro contato registrado no navegador (link da bio, stories,
-- YouTube...). Vai junto com o cadastro por e-mail (user_metadata.origem) e, no
-- login com Google, chega pelo registrar_origem() na primeira visita ao portal.
-- Contas antigas ficam com origem nula ("não registrada").
-- =====================================================================

alter table profiles add column origem jsonb;

/** Só as chaves conhecidas, com tamanho limitado: o metadata vem do navegador. */
create function origem_limpa(p jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p) = 'object' then nullif(jsonb_strip_nulls(jsonb_build_object(
    'source', left(p ->> 'source', 60),
    'medium', left(p ->> 'medium', 60),
    'campaign', left(p ->> 'campaign', 60),
    'content', left(p ->> 'content', 60),
    'referencia', left(p ->> 'referencia', 80),
    'pagina', left(p ->> 'pagina', 80),
    'primeiro_contato', left(p ->> 'primeiro_contato', 40))), '{}'::jsonb) end;
$$;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, name, age_confirmed_at, origem)
  values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'name', '')), 120),
    case when new.raw_user_meta_data ? 'age_confirmed_at' then now() end,
    origem_limpa(new.raw_user_meta_data -> 'origem')
  );
  if new.email_confirmed_at is not null then
    update members set profile_id = new.id
     where lower(email) = lower(new.email) and profile_id is null;
  end if;
  if coalesce(new.raw_user_meta_data ->> 'invite_code', '') <> '' then
    begin
      perform link_invite(new.id, new.raw_user_meta_data ->> 'invite_code');
    exception when others then
      null;  -- código inválido não impede o cadastro
    end;
  end if;
  return new;
end;
$$;

/**
 * Login com Google não leva metadata no cadastro: o portal chama esta função na
 * primeira visita. Só preenche conta nova (3 dias) e sem origem.
 */
create function registrar_origem(p_origem jsonb) returns void
language sql security definer set search_path = public as $$
  update profiles set origem = origem_limpa(p_origem)
   where id = auth.uid() and origem is null and created_at > now() - interval '3 days';
$$;

/**
 * Painel do fundador: funil por origem e a estrela-guia.
 *  - cadastros: contas criadas no período;
 *  - ativaram_48h: fizeram alguma parte do ofício até 2 dias depois do cadastro;
 *  - assinaram: têm assinatura paga ao menos uma vez (bolsas não contam);
 *  - estrela_norte: pessoas com ofício completo em 3 ou mais dos últimos 7 dias.
 */
create function staff_funil(p_dias int default 90) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  dias constant int := greatest(7, least(coalesce(p_dias, 90), 365));
  desde constant timestamptz := now() - make_interval(days => dias);
begin
  perform require_role(array[]::text[]);
  return jsonb_build_object(
    'dias', dias,
    'por_origem', coalesce((select jsonb_agg(x order by (x ->> 'cadastros')::int desc) from (
        select jsonb_build_object(
          'origem', o.origem,
          'cadastros', count(*),
          'ativaram_48h', count(*) filter (where o.ativou),
          'assinaram', count(*) filter (where o.assinou)) as x
          from (select coalesce(nullif(p.origem ->> 'source', ''), 'não registrada') as origem,
                       exists (select 1 from daily_offices d
                                where d.profile_id = p.id
                                  and d.date <= (p.created_at at time zone 'America/Sao_Paulo')::date + 2) as ativou,
                       exists (select 1 from members m
                                where m.profile_id = p.id and m.last_charge_at is not null and m.price > 0) as assinou
                  from profiles p
                 where p.created_at >= desde) o
         group by o.origem) s), '[]'::jsonb),
    'pct_anual', (select round(100.0 * count(*) filter (where plan = 'anual') / nullif(count(*), 0))
                    from members where status = 'ativo' and price > 0),
    'coorte_2o_mes', (select count(*) from members
                       where price > 0 and joined_at between now() - interval '120 days' and now() - interval '60 days'),
    'retencao_2o_mes', (select round(100.0 * count(*) filter (where status = 'ativo') / nullif(count(*), 0)) from members
                         where price > 0 and joined_at between now() - interval '120 days' and now() - interval '60 days'),
    'pct_convite', (select round(100.0 * count(*) filter (where exists (select 1 from invites i where i.used_by = p.id))
                               / nullif(count(*), 0))
                      from profiles p where p.created_at >= desde),
    'estrela_norte', (select count(*) from (
                        select profile_id from daily_offices
                         where date > today_br() - 7 and completed_at is not null
                         group by profile_id having count(*) >= 3) s),
    'estrela_semanas', coalesce((select jsonb_agg(jsonb_build_object('semana', t.w, 'pessoas', t.n) order by t.w) from (
        select w.w, (select count(*) from (
                       select profile_id from daily_offices
                        where date >= w.w and date < w.w + 7 and completed_at is not null
                        group by profile_id having count(*) >= 3) s) as n
          from (select g::date as w from generate_series(week_start_br() - 49, week_start_br(), interval '7 days') g) w) t),
      '[]'::jsonb));
end;
$$;

revoke execute on function origem_limpa(jsonb) from public, anon, authenticated;
revoke execute on function registrar_origem(jsonb), staff_funil(int) from public, anon;
grant execute on function registrar_origem(jsonb), staff_funil(int) to authenticated;
