-- Leituras complementares (II a VII), anotações por leitura, diário (grau, sonhos, meditação),
-- análises por IA, presença diária (vela), presença nos encontros e índice de assiduidade.
--
-- Privacidade: diário, anotações e análises são só do dono (RLS sem exceção para a equipe).
-- O índice de assiduidade não lê nada dessas tabelas nem de pagamento, e só a equipe o vê.

-- =====================================================================
-- 1. Leituras complementares
-- =====================================================================

insert into readings (grade_level, subgrade_position, layer, author, title, excerpt, position)
select v.grau, v.sub, 'complementar', v.autor, v.titulo, v.trecho, 10 + v.sub
from (values
  (2, 1, 'Atos dos Apóstolos', 'Atos 19', 'os livros queimados em Éfeso'),
  (2, 2, 'Hermes Trismegisto', 'Tábua de Esmeralda', null),
  (2, 3, 'Corpus Hermeticum', 'Tratado X', 'A Chave'),
  (2, 4, 'Wouter Hanegraaff', 'Western Esotericism: A Guide for the Perplexed', 'cap. 1'),
  (3, 1, 'Safo', 'Fragmento 1', 'hino a Afrodite'),
  (3, 2, 'Plotino', 'Enéadas I.6', 'Sobre o Belo'),
  (3, 3, 'Epicuro', 'Máximas Principais', '27 e 28'),
  (3, 4, 'Giordano Bruno', 'Dos vínculos em geral', 'trechos'),
  (4, 1, 'Proclo', 'Sobre a arte hierática', null),
  (4, 2, 'Plutarco', 'Sobre o E de Delfos', null),
  (4, 3, 'Marsilio Ficino', 'Sobre o Sol', null),
  (4, 4, 'Aleister Crowley', 'Liber AL vel Legis', 'cap. I, com comentário'),
  (5, 1, 'Golden Dawn (ed. Israel Regardie)', 'Ritual do Neófito (0=0)', null),
  (5, 2, 'Jâmblico', 'Sobre os Mistérios', 'livro I'),
  (5, 3, 'Aleister Crowley', 'Liber E vel Exercitiorum', null),
  (5, 4, 'Aleister Crowley', 'Livro 4, parte II', '"A Espada"'),
  (6, 1, 'Cornelius Agrippa', 'Filosofia Oculta II.22', 'tábua de Júpiter'),
  (6, 2, 'Aristóteles', 'Ética a Nicômaco IV', '1119b–1125a'),
  (6, 3, 'Plotino', 'Enéadas IV.4', 'caps. 40–44'),
  (6, 4, 'Pico della Mirandola', 'Discurso sobre a dignidade do homem', null),
  (7, 1, 'Sêneca', 'Cartas a Lucílio', 'carta 1'),
  (7, 2, 'Corpus Hermeticum', 'Tratado XIII', null),
  (7, 3, 'Gershom Scholem', 'As Grandes Correntes da Mística Judaica', '2ª conferência'),
  (7, 4, 'Aleister Crowley', 'Liber 418', '30º e 10º Aethyr')
) as v(grau, sub, autor, titulo, trecho)
where not exists (select 1 from readings r where r.grade_level = v.grau and r.subgrade_position = v.sub
                    and r.layer = 'complementar' and r.title = v.titulo);

-- =====================================================================
-- 2. Anotações por leitura (só do dono)
-- =====================================================================

create table reading_notes (
  profile_id  uuid not null references profiles (id) on delete cascade default auth.uid(),
  reading_id  uuid not null references readings (id) on delete cascade,
  body        text not null default '' check (length(body) <= 5000),
  updated_at  timestamptz not null default now(),
  primary key (profile_id, reading_id)
);
alter table reading_notes enable row level security;
create policy "minhas anotações" on reading_notes for all to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());
grant select, insert, update, delete on reading_notes to authenticated;

-- =====================================================================
-- 3. Diário: grau, sonhos e meditação (só do dono)
-- =====================================================================

alter table journal_entries drop constraint if exists journal_entries_body_check;
alter table journal_entries alter column body set default '';
alter table journal_entries add constraint journal_entries_body_check check (length(body) <= 20000);
alter table journal_entries add column kind text not null default 'grau' check (kind in ('grau', 'sonho', 'meditacao'));
alter table journal_entries add column date date not null default today_br();
alter table journal_entries add column hour time;
alter table journal_entries add column title text check (length(title) <= 200);
alter table journal_entries add column tags text[] not null default '{}';
alter table journal_entries add column dream_type text check (dream_type in ('somnium', 'visio', 'oraculum', 'insomnium', 'visum'));
alter table journal_entries add column intention text check (length(intention) <= 1000);
alter table journal_entries add column duration_min numeric(5, 1) check (duration_min between 0 and 600);
alter table journal_entries add column intensity smallint check (intensity between 1 and 5);
alter table journal_entries add column felt text check (length(felt) <= 5000);
update journal_entries set date = (created_at at time zone 'America/Sao_Paulo')::date where kind = 'grau';
create index journal_entries_kind_idx on journal_entries (profile_id, kind, date desc);

-- Análises por IA (gravadas pela Edge Function "analisar-diario"; o dono lê e apaga).
create table journal_analyses (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles (id) on delete cascade,
  entry_id    uuid references journal_entries (id) on delete cascade,
  month       date,
  kind        text not null default 'registro' check (kind in ('registro', 'sintese', 'anotacoes')),
  body        text not null,
  model       text not null,
  created_at  timestamptz not null default now()
);
create index journal_analyses_profile_idx on journal_analyses (profile_id, created_at desc);
alter table journal_analyses enable row level security;
create policy "minhas análises" on journal_analyses for select to authenticated using (profile_id = auth.uid());
create policy "apagar minhas análises" on journal_analyses for delete to authenticated using (profile_id = auth.uid());
grant select, delete on journal_analyses to authenticated;
grant all on journal_analyses to service_role;

-- Consentimento para a análise por IA.
alter table profiles add column ai_consent_at timestamptz;

create function set_ai_consent(p_on boolean) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v timestamptz := case when p_on then now() end;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  update profiles set ai_consent_at = v where id = auth.uid();
  return v;
end;
$$;

/**
 * Pode usar a análise por IA? Assinatura ativa (ou equipe), Grau I ou acima, consentimento e
 * no máximo 20 análises no mês (Brasília). Usada pela Edge Function com a chave de serviço.
 */
create function ai_gate(p_profile uuid) returns jsonb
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
    'ok', assinante and p.grade_level >= 1 and p.ai_consent_at is not null and usadas < 20,
    'reason', case
      when not assinante then 'A análise por IA é exclusiva para assinantes.'
      when p.grade_level < 1 then 'A análise por IA começa no Grau I.'
      when p.ai_consent_at is null then 'Falta o seu consentimento para a análise por IA.'
      when usadas >= 20 then 'Você já usou as 20 análises deste mês.'
    end,
    'used', usadas, 'limit', 20,
    'grade', p.grade_level, 'sphere', g.sphere, 'subgrade', subgrade_for(p.grade_level, p.grade_since),
    'word', g.word, 'word_meaning', g.word_meaning, 'question', g.journal_question, 'grade_name', g.name);
end;
$$;

/** O que a tela precisa saber sobre a IA (sem gastar nada). */
create function my_ai_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select ai_gate(auth.uid()) - 'word' - 'word_meaning' - 'question' - 'sphere' - 'grade_name'
         || jsonb_build_object('consent_at', (select ai_consent_at from profiles where id = auth.uid()));
$$;

-- =====================================================================
-- 4. Presença diária (vela) e horário fixo
-- =====================================================================

alter table profiles add column horario_fixo time not null default time '21:00';
grant update (horario_fixo) on profiles to authenticated;

create table presencas (
  profile_id  uuid not null references profiles (id) on delete cascade,
  date        date not null,
  at          timestamptz not null default now(),
  no_horario  boolean not null default false,
  primary key (profile_id, date)
);
alter table presencas enable row level security;
create policy "minhas presenças" on presencas for select to authenticated using (profile_id = auth.uid() or is_staff());
grant select on presencas to authenticated;

/**
 * Marca a presença de hoje (Grau I em diante). Automática no primeiro acesso do dia;
 * p_vela = true ("Acender a vela") marca no horário mesmo se já houve acesso mais cedo.
 * No horário = até 60 min antes ou depois do horário fixo, em Brasília.
 */
create function registrar_presenca(p_vela boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me profiles;
  agora timestamp := now() at time zone 'America/Sao_Paulo';
  dif int;
  no_h boolean;
  r presencas;
begin
  select * into me from profiles where id = auth.uid();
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

-- =====================================================================
-- 5. Presença nos encontros (luas cheias, selos e rodas)
-- =====================================================================

create table meeting_presence (
  profile_id  uuid not null references profiles (id) on delete cascade,
  event_date  date not null,
  kind        text not null default 'encontro' check (kind in ('encontro', 'roda')),
  created_at  timestamptz not null default now(),
  primary key (profile_id, event_date, kind)
);
alter table meeting_presence enable row level security;
create policy "minhas presenças em encontros" on meeting_presence for select to authenticated using (profile_id = auth.uid() or is_staff());
grant select on meeting_presence to authenticated;

/** "Estive no encontro": vale na noite do encontro (das 20h30 às 3h, Brasília). */
create function marcar_presenca_encontro() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  agora timestamp := now() at time zone 'America/Sao_Paulo';
  dia date := case when agora::time < time '03:00' then agora::date - 1 else agora::date end;
  me profiles;
  tipo text;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if agora::time between time '03:00' and time '20:29' then
    raise exception 'A presença no encontro se marca na noite do encontro, a partir das 20h30.' using errcode = '22023';
  end if;
  tipo := case
    when exists (select 1 from meetings where date = dia) then 'encontro'
    when exists (select 1 from debates where (starts_at at time zone 'America/Sao_Paulo')::date = dia and grade_level = me.grade_level) then 'roda'
  end;
  if tipo is null then raise exception 'Hoje não há encontro marcado.' using errcode = '22023'; end if;
  insert into meeting_presence (profile_id, event_date, kind) values (me.id, dia, tipo) on conflict do nothing;
  return jsonb_build_object('date', dia, 'kind', tipo);
end;
$$;

-- =====================================================================
-- 6. Índice de assiduidade (só a equipe vê)
-- =====================================================================

alter table profiles add column assiduidade_score int;
alter table profiles add column assiduidade_nivel text check (assiduidade_nivel in ('assíduo', 'regular', 'esfriando', 'ausente'));
alter table profiles add column assiduidade_em timestamptz;

create table assiduidade_hist (
  profile_id  uuid not null references profiles (id) on delete cascade,
  date        date not null,
  score       int not null,
  nivel       text not null,
  detalhe     jsonb not null,
  primary key (profile_id, date)
);
alter table assiduidade_hist enable row level security;   -- sem políticas: só funções da equipe leem

create table staff_contacts (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles (id) on delete cascade,
  date        date not null,
  note        text not null check (length(note) <= 2000),
  by_profile  uuid references profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
alter table staff_contacts enable row level security;

create function nivel_assiduidade(p_score int) returns text
language sql immutable as $$
  select case when p_score >= 70 then 'assíduo' when p_score >= 40 then 'regular' when p_score >= 15 then 'esfriando' else 'ausente' end;
$$;

/**
 * Assiduidade dos últimos 90 dias, de 0 a 100. Critérios que não se aplicam à pessoa (sem
 * encontros na janela, sem dupla, sem afilhados, sem provas para ler…) saem da conta e o total
 * é reescalado. Não lê diário, anotações, análises nem pagamento.
 */
create function assiduidade(p_profile uuid) returns jsonb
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

  -- 6) Acesso ao portal (presença diária; no horário vale o dobro) (até 5)
  select coalesce(sum(case when no_horario then 1 else .5 end), 0) into a from presencas where profile_id = me.id and date > ini;
  itens := itens || jsonb_build_object('key', 'acesso', 'label', 'Presença diária (vela)', 'max', 5,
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

/** Recalcula todo mundo e guarda o retrato do dia (rodado pelo daily-check). */
create function recalcular_assiduidade() returns int
language plpgsql security definer set search_path = public as $$
declare p record; r jsonb; n int := 0;
begin
  for p in select id from profiles loop
    r := assiduidade(p.id);
    update profiles set assiduidade_score = (r ->> 'score')::int, assiduidade_nivel = r ->> 'nivel', assiduidade_em = now() where id = p.id;
    insert into assiduidade_hist (profile_id, date, score, nivel, detalhe) values (p.id, today_br(), (r ->> 'score')::int, r ->> 'nivel', r)
    on conflict (profile_id, date) do update set score = excluded.score, nivel = excluded.nivel, detalhe = excluded.detalhe;
    n := n + 1;
  end loop;
  return n;
end;
$$;

create or replace function daily_check_members() returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  with pausados as (
    update members set status = 'inadimplente', updated_at = now()
     where status = 'ativo' and price > 0 and paid_until < today_br() - 7
    returning id
  )
  insert into removal_queue (member_id, reason) select id, 'inadimplente' from pausados;
  get diagnostics n = row_count;
  perform recalcular_assiduidade();
  return n;
end;
$$;

-- ---------- Painel da equipe ----------

/** Membros: agora com a assiduidade (número e faixa). */
create or replace function staff_members(p_search text default '', p_grade int default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['membros', 'acolhimento']);
  return coalesce((
    select jsonb_agg(x order by x ->> 'name')
      from (select jsonb_build_object(
              'id', p.id, 'name', p.name, 'nickname', p.nickname, 'email', u.email, 'avatar_path', p.avatar_path,
              'grade_level', p.grade_level, 'grade_since', p.grade_since, 'subgrade', subgrade_for(p.grade_level, p.grade_since),
              'member_number', p.member_number, 'created_at', p.created_at, 'whatsapp', p.whatsapp, 'city', p.city, 'nucleus', p.nucleus,
              'subscription', (select m.status from members m where m.profile_id = p.id),
              'padrinho', (select q.name from relationships r join profiles q on q.id = r.member_a
                            where r.kind = 'padrinho' and r.member_b = p.id and r.ended_at is null limit 1),
              'assiduidade_score', p.assiduidade_score, 'assiduidade_nivel', p.assiduidade_nivel,
              'roles', (select jsonb_agg(role) from staff_roles where profile_id = p.id)) as x
              from profiles p join auth.users u on u.id = p.id
             where (p_grade is null or p.grade_level = p_grade)
               and (coalesce(p_search, '') = '' or p.name ilike '%' || p_search || '%' or p.nickname ilike '%' || p_search || '%'
                    or u.email ilike '%' || p_search || '%')
             limit 300) s), '[]'::jsonb);
end;
$$;

/** Decomposição de agora e a média de cada um dos últimos 6 meses. */
create function staff_assiduidade(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['membros', 'acolhimento']);
  return jsonb_build_object(
    'atual', assiduidade(p_id),
    'meses', coalesce((select jsonb_agg(jsonb_build_object('mes', to_char(m, 'YYYY-MM'),
                         'score', (select round(avg(score)) from assiduidade_hist h where h.profile_id = p_id and date_trunc('month', h.date) = m)) order by m)
                       from generate_series(date_trunc('month', today_br()) - interval '5 months', date_trunc('month', today_br()), interval '1 month') m), '[]'::jsonb),
    'contatos', coalesce((select jsonb_agg(jsonb_build_object('date', c.date, 'note', c.note) order by c.date desc)
                          from staff_contacts c where c.profile_id = p_id), '[]'::jsonb));
end;
$$;

/**
 * "Para cuidar": caiu de faixa nas últimas 4 semanas, ou está "esfriando" há 30 dias.
 * "Para convidar": "assíduo" todos os dias dos últimos 60 (com histórico de pelo menos 60 dias).
 */
create function staff_assiduidade_listas() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ordem constant text[] := array['ausente', 'esfriando', 'regular', 'assíduo'];
begin
  perform require_role(array['membros', 'acolhimento']);
  return jsonb_build_object(
    'cuidar', coalesce((select jsonb_agg(x order by x ->> 'name') from (
      select jsonb_build_object('id', p.id, 'name', p.name, 'grade_level', p.grade_level, 'score', p.assiduidade_score, 'nivel', p.assiduidade_nivel,
               'antes', (select h.nivel from assiduidade_hist h where h.profile_id = p.id and h.date <= today_br() - 28 order by h.date desc limit 1),
               'motivo', case when p.assiduidade_nivel = 'esfriando'
                               and not exists (select 1 from assiduidade_hist h where h.profile_id = p.id and h.date >= today_br() - 30 and h.nivel <> 'esfriando')
                               and exists (select 1 from assiduidade_hist h where h.profile_id = p.id and h.date <= today_br() - 30)
                              then 'esfriando há 30 dias' else 'caiu de faixa' end,
               'ultimo_contato', (select max(c.date) from staff_contacts c where c.profile_id = p.id)) as x
        from profiles p
       where p.assiduidade_nivel is not null and (
             array_position(ordem, p.assiduidade_nivel) < (select array_position(ordem, h.nivel) from assiduidade_hist h
                                                              where h.profile_id = p.id and h.date >= today_br() - 28 order by h.date limit 1)
          or (p.assiduidade_nivel = 'esfriando'
              and exists (select 1 from assiduidade_hist h where h.profile_id = p.id and h.date <= today_br() - 30)
              and not exists (select 1 from assiduidade_hist h where h.profile_id = p.id and h.date >= today_br() - 30 and h.nivel <> 'esfriando')))) s), '[]'::jsonb),
    'convidar', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'grade_level', p.grade_level, 'score', p.assiduidade_score,
               'sugestao', case when p.grade_level >= 3 and not p.sponsor_volunteer then 'padrinho ou madrinha'
                                when p.grade_level >= 2 and not p.reviewer_volunteer then 'leitor de monografias'
                                else 'ofícios do grau' end) order by p.name)
        from profiles p
       where p.assiduidade_nivel = 'assíduo'
         and exists (select 1 from assiduidade_hist h where h.profile_id = p.id and h.date <= today_br() - 60)
         and not exists (select 1 from assiduidade_hist h where h.profile_id = p.id and h.date >= today_br() - 60 and h.nivel <> 'assíduo')), '[]'::jsonb));
end;
$$;

/** "Registrar contato": data + nota, também anotada nas notas da equipe. */
create function staff_registrar_contato(p_id uuid, p_date date, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['membros', 'acolhimento']);
  if length(trim(coalesce(p_note, ''))) < 3 then raise exception 'Escreva uma nota curta sobre o contato.' using errcode = '22023'; end if;
  insert into staff_contacts (profile_id, date, note, by_profile) values (p_id, coalesce(p_date, today_br()), trim(p_note), auth.uid());
  update profiles set staff_notes = concat_ws(E'\n', staff_notes, format('[%s] Contato: %s', to_char(coalesce(p_date, today_br()), 'DD/MM/YYYY'), trim(p_note)))
   where id = p_id;
end;
$$;

-- =====================================================================
-- 7. Transparência e exclusão
-- =====================================================================

/** A própria pontuação, só para "Baixar meus dados" (o portal não mostra). */
create function my_assiduidade() returns jsonb
language sql stable security definer set search_path = public as $$
  select assiduidade(auth.uid());
$$;

/** O perfil que a página do membro lê: sem notas da equipe, convite pendente nem assiduidade. */
create or replace function my_profile() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(p) - 'staff_notes' - 'pending_invite' - 'assiduidade_score' - 'assiduidade_nivel' - 'assiduidade_em' || jsonb_build_object(
    'email', u.email,
    'subgrade', subgrade_for(p.grade_level, p.grade_since),
    'moons_in_grade', moons_since(p.grade_since),
    'subscribed', has_active_subscription(),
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

/**
 * Excluir a conta: apaga a conta e tudo o que depende dela (perfil, diário, anotações, análises,
 * monografias, presenças, vínculos) e os rastros no histórico da equipe. Com assinatura paga
 * ativa, pede para cancelar antes (a cobrança mora no Asaas).
 */
create function delete_my_account(p_confirm text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if upper(trim(coalesce(p_confirm, ''))) <> 'EXCLUIR' then raise exception 'Digite EXCLUIR para confirmar.' using errcode = '22023'; end if;
  if exists (select 1 from members where profile_id = me and status = 'ativo' and price > 0) then
    raise exception 'Sua assinatura ainda está ativa. Peça o cancelamento à equipe antes de excluir a conta.' using errcode = '23514';
  end if;
  update swap_requests set resolved_by = null where resolved_by = me;
  update staff_roles set granted_by = null where granted_by = me;
  update members set profile_id = null where profile_id = me;
  delete from auth.users where id = me;
  delete from audit_log where row_id = me::text
     or me::text in (old_data ->> 'profile_id', new_data ->> 'profile_id', old_data ->> 'member_a', old_data ->> 'member_b',
                     new_data ->> 'member_a', new_data ->> 'member_b', old_data ->> 'reviewer_id', new_data ->> 'reviewer_id');
end;
$$;

-- =====================================================================
-- Permissões
-- =====================================================================

revoke execute on function ai_gate(uuid), assiduidade(uuid), recalcular_assiduidade(), nivel_assiduidade(int)
  from public, anon, authenticated;
grant execute on function ai_gate(uuid) to service_role;
revoke execute on function set_ai_consent(boolean), my_ai_status(), registrar_presenca(boolean), marcar_presenca_encontro(),
  staff_assiduidade(uuid), staff_assiduidade_listas(), staff_registrar_contato(uuid, date, text), my_assiduidade(), delete_my_account(text)
  from public, anon;
grant execute on function set_ai_consent(boolean), my_ai_status(), registrar_presenca(boolean), marcar_presenca_encontro(),
  staff_assiduidade(uuid), staff_assiduidade_listas(), staff_registrar_contato(uuid, date, text), my_assiduidade(), delete_my_account(text)
  to authenticated;
grant select, insert, update, delete on reading_notes, journal_entries to service_role;
grant select on readings, grades, profiles, members, staff_roles to service_role;
