-- =====================================================================
-- Fase 3: a bolsa solidária dos padrinhos, a pergunta da noite do selo e o plano apoiador.
-- =====================================================================

-- ---------- 1. Bolsa solidária ----------
-- A cada três afilhados com assinatura paga ativa, a Ágora abre uma bolsa integral em nome do
-- padrinho: um cupom de 100%, de um uso, que a equipe entrega a quem não pode pagar (painel, aba
-- Assinaturas). Conta quem paga hoje; a bolsa aberta não se fecha se um afilhado cancelar depois.
-- O padrinho vê no perfil quantas bolsas abriram em seu nome, mas não quem dos afilhados assina
-- (a assinatura de cada um é dado da pessoa).

create table bolsas_padrinho (
  id           bigint generated always as identity primary key,
  padrinho_id  uuid not null references profiles (id) on delete cascade,
  ordem        int not null check (ordem >= 1),
  cupom        text not null unique references coupons (code),
  created_at   timestamptz not null default now(),
  unique (padrinho_id, ordem)
);
alter table bolsas_padrinho enable row level security;
-- Sem políticas: o acesso é pelas funções abaixo.

/** Por padrinho: afilhados com vínculo ativo e, deles, os que têm assinatura paga ativa. */
create function afilhados_assinantes() returns table (padrinho_id uuid, afilhados int, assinantes int)
language sql stable security definer set search_path = public as $$
  select r.member_a, count(*)::int,
         (count(*) filter (where exists (
            select 1 from members m where m.profile_id = r.member_b and m.status = 'ativo' and m.price > 0)))::int
    from relationships r
   where r.kind = 'padrinho' and r.ended_at is null
   group by r.member_a;
$$;

/** pg_cron, uma vez por dia: abre as bolsas que faltam. Devolve quantas abriu. */
create function abrir_bolsas_padrinhos() returns int
language plpgsql security definer set search_path = public as $$
declare
  a record;
  ja int;
  n int := 0;
  codigo text;
begin
  for a in select * from afilhados_assinantes() where assinantes >= 3 loop
    select count(*) into ja from bolsas_padrinho where padrinho_id = a.padrinho_id;
    while ja < a.assinantes / 3 loop
      ja := ja + 1;
      loop
        codigo := 'BOLSA-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
        exit when not exists (select 1 from coupons where code = codigo);
      end loop;
      insert into coupons (code, percent_off, max_uses) values (codigo, 100, 1);
      insert into bolsas_padrinho (padrinho_id, ordem, cupom) values (a.padrinho_id, ja, codigo);
      n := n + 1;
    end loop;
  end loop;
  return n;
end;
$$;

/** Painel, aba Assinaturas: os padrinhos, quantos afilhados assinam e as bolsas abertas em nome de cada um. */
create function staff_bolsas_padrinhos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['membros']);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'padrinho', p.name,
             'grau', p.grade_level,
             'afilhados', a.afilhados,
             'assinantes', a.assinantes,
             'bolsas', coalesce((
               select jsonb_agg(jsonb_build_object('cupom', b.cupom, 'usada', c.uses >= coalesce(c.max_uses, 1), 'ativa', c.active, 'desde', b.created_at) order by b.ordem)
                 from bolsas_padrinho b join coupons c on c.code = b.cupom
                where b.padrinho_id = a.padrinho_id), '[]'::jsonb))
           order by a.assinantes desc, p.name)
      from afilhados_assinantes() a join profiles p on p.id = a.padrinho_id), '[]'::jsonb);
end;
$$;

/** Perfil do padrinho: quantos afilhados tem e quantas bolsas já abriram em seu nome. */
create function minha_bolsa_padrinho() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'afilhados', (select count(*) from relationships where kind = 'padrinho' and member_a = auth.uid() and ended_at is null),
    'bolsas', (select count(*) from bolsas_padrinho where padrinho_id = auth.uid()));
$$;

-- ---------- 2. A pergunta da noite do selo ----------
-- Nos 7 dias depois de subir de grau (a Porta de Prata inclusive), o portal pergunta uma vez:
-- "De 0 a 10, quanto você recomendaria a Ágora?" e "Por quê?". A pessoa pode deixar para lá
-- (fica registrado sem nota, para não perguntar de novo). A equipe vê os números e os porquês sem nomes.

create table selo_respostas (
  grade_history_id  uuid primary key references grade_history (id) on delete cascade,
  profile_id        uuid not null references profiles (id) on delete cascade,
  to_level          int not null,
  nota              int check (nota between 0 and 10),
  porque            text check (length(porque) <= 1000),
  created_at        timestamptz not null default now()
);
create index selo_respostas_data_idx on selo_respostas (created_at desc);
alter table selo_respostas enable row level security;
-- Sem políticas: o acesso é pelas funções abaixo.

/** A pergunta pendente da pessoa logada (ou null). */
create function pergunta_selo() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', h.id, 'grau', h.to_level, 'de', h.from_level, 'em', h.created_at)
    from grade_history h
    join profiles p on p.id = h.profile_id
   where h.profile_id = auth.uid()
     and h.to_level = p.grade_level
     and h.to_level > coalesce(h.from_level, 0)
     and h.created_at > now() - interval '7 days'
     and not exists (select 1 from selo_respostas r where r.grade_history_id = h.id)
   order by h.created_at desc
   limit 1;
$$;

/** Responde (p_nota de 0 a 10) ou dispensa (p_nota null). Só vale uma vez por subida de grau. */
create function responder_selo(p_id uuid, p_nota int, p_porque text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  h grade_history;
begin
  select * into h from grade_history where id = p_id and profile_id = auth.uid();
  if h.id is null then raise exception 'Pergunta não encontrada.' using errcode = '22023'; end if;
  if p_nota is not null and (p_nota < 0 or p_nota > 10) then raise exception 'A nota vai de 0 a 10.' using errcode = '22023'; end if;
  insert into selo_respostas (grade_history_id, profile_id, to_level, nota, porque)
  values (h.id, auth.uid(), h.to_level, p_nota, nullif(left(trim(coalesce(p_porque, '')), 1000), ''))
  on conflict (grade_history_id) do nothing;
end;
$$;

/** "Baixar meus dados": as respostas da própria pessoa (a tabela não tem política de leitura). */
create function minhas_respostas_selo() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('grau', to_level, 'nota', nota, 'porque', porque, 'em', created_at) order by created_at), '[]'::jsonb)
    from selo_respostas where profile_id = auth.uid();
$$;

/** Painel, aba Turmas: a nota da noite do selo nos últimos p_dias, sem nomes. */
create function staff_satisfacao(p_dias int default 180) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  dias constant int := greatest(7, least(coalesce(p_dias, 180), 730));
  desde constant timestamptz := now() - make_interval(days => dias);
begin
  perform require_role(array['acolhimento', 'ritos']);
  return (
    select jsonb_build_object(
      'dias', dias,
      'respostas', count(r.nota),
      'dispensaram', count(*) - count(r.nota),
      'media', round(avg(r.nota), 1),
      'nps', case when count(r.nota) > 0
                  then round(100.0 * (count(*) filter (where r.nota >= 9) - count(*) filter (where r.nota <= 6)) / count(r.nota)) end,
      'promotores', count(*) filter (where r.nota >= 9),
      'neutros', count(*) filter (where r.nota between 7 and 8),
      'detratores', count(*) filter (where r.nota <= 6),
      'comentarios', coalesce((
        select jsonb_agg(jsonb_build_object('nota', c.nota, 'grau', c.to_level, 'porque', c.porque, 'em', c.created_at) order by c.created_at desc)
          from (select * from selo_respostas
                 where created_at >= desde and porque is not null
                 order by created_at desc limit 40) c), '[]'::jsonb))
      from selo_respostas r
     where r.created_at >= desde);
end;
$$;

-- ---------- 3. Plano apoiador ----------
-- Mensal, com um valor acima do plano mensal; a diferença financia bolsas. O preço fica em
-- supabase/functions/_shared/util.ts (PLANS.apoiador) e só aparece na página de assinatura com
-- planoApoiador ligado no config.js. Não aceita cupom.

alter table members drop constraint members_plan_check;
alter table members add constraint members_plan_check check (plan in ('mensal', 'anual', 'apoiador'));

create or replace function staff_finance() returns jsonb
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
    'apoiadores', (select count(*) from members where status = 'ativo' and plan = 'apoiador'),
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

-- ---------- Permissões e agenda ----------

revoke execute on function afilhados_assinantes(), abrir_bolsas_padrinhos() from public, anon, authenticated;
revoke execute on function staff_bolsas_padrinhos(), minha_bolsa_padrinho(), pergunta_selo(), responder_selo(uuid, int, text),
  minhas_respostas_selo(), staff_satisfacao(int) from public, anon;
grant execute on function staff_bolsas_padrinhos(), minha_bolsa_padrinho(), pergunta_selo(), responder_selo(uuid, int, text),
  minhas_respostas_selo(), staff_satisfacao(int) to authenticated;

-- 06h15 em Brasília.
select cron.schedule('agora-bolsas', '15 9 * * *', $$select public.abrir_bolsas_padrinhos()$$);
