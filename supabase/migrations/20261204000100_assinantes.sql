-- =====================================================================
-- Novidades para assinantes (parte 2; rode antes a 20261204000000_pausa_estado.sql).
--
--  1. Pausa da assinatura: 1 ou 2 meses, uma vez a cada 12 meses, guardando o grau e o subgrau.
--  2. Plano anual com o livro do grau impresso (anual_livro) e o pedido de impressão.
--  3. Arquivo das leituras do dia (as anteriores, com busca por planeta e por palavra).
--  4. A sorte do dia: uma passagem tirada ao acaso das leituras, para o diário.
--  5. O dia e a hora planetária do nascimento (o cálculo é no navegador; aqui ficam só os planetas).
--  6. Práticas marcadas na hora de um planeta, com aviso no celular ou por e-mail.
--  7. Áudio das etapas da prática (bucket "praticas", só assinantes).
--  8. "Pergunte ao texto": a IA responde sobre uma leitura ou um Caderno (journal_analyses, kind 'pergunta').
--  9. Círculos de leitura do grau, com lugar garantido para quem assina o plano anual.
-- 10. Magia na Prática com acesso antecipado para o plano anual.
--
-- Nada aqui muda o que o site publicado já faz: as telas novas chamam funções novas, e o checkout só
-- oferece o plano com livro quando planoLivro: true no config.js.
-- =====================================================================
begin;

-- ---------- Plano anual: quem assina o anual (com ou sem livro) ----------

create or replace function assinante_anual(p_profile uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff_roles where profile_id = p_profile)
      or exists (select 1 from members where profile_id = p_profile and status = 'ativo' and plan in ('anual', 'anual_livro'));
$$;

-- =====================================================================
-- 1. Pausa da assinatura
-- =====================================================================
-- Quem assina por mês (cartão ou Pix comum; o Pix Automático não deixa adiar o débito) pode pausar
-- por 1 ou 2 meses, uma vez a cada 12 meses. A Edge Function "pausar" adia a próxima cobrança no Asaas
-- e chama registrar_pausa(). Até o fim do período já pago, nada muda. Depois, o membro fica 'pausado':
-- sem o conteúdo dos assinantes, mas sem "remover do grupo" e sem os avisos de cobrança. Na volta (o
-- pagamento confirmado), a data de entrada no grau anda o mesmo tanto que a pausa durou, para que as
-- luas e os subgraus não contem o tempo parado. Se a cobrança da volta não for paga em 7 dias, segue o
-- caminho de sempre (inadimplente e "remover do grupo").

alter table members add column pausa_inicio date;   -- o fim do período pago quando a pausa foi pedida
alter table members add column pausa_ate    date;   -- a data da próxima cobrança (a volta)

create table pausas (
  id           uuid primary key default gen_random_uuid(),
  member_id    uuid not null references members (id) on delete cascade,
  inicio       date not null,
  ate          date not null,
  meses        int not null check (meses in (1, 2)),
  pedida_em    timestamptz not null default now(),
  retomada_em  timestamptz,
  check (ate > inicio)
);
create index pausas_member_idx on pausas (member_id, pedida_em desc);
alter table pausas enable row level security;
-- Sem políticas: só pelas funções e pela Edge Function.
grant select, insert, update on pausas to service_role;

/**
 * Pode pausar? Devolve { ok, reason, inicio, ate } sem gravar nada (p_gravar = false) ou registra a
 * pausa (p_gravar = true, só a Edge Function, depois de adiar a cobrança no Asaas).
 */
create or replace function registrar_pausa(p_member uuid, p_meses int, p_gravar boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m members;
  ultima timestamptz;
  ate date;
begin
  select * into m from members where id = p_member for update;
  if m.id is null then return jsonb_build_object('ok', false, 'reason', 'Assinatura não encontrada.'); end if;
  if p_meses not in (1, 2) then return jsonb_build_object('ok', false, 'reason', 'A pausa é de 1 ou 2 meses.'); end if;
  if m.status <> 'ativo' then return jsonb_build_object('ok', false, 'reason', 'Só uma assinatura ativa pode ser pausada.'); end if;
  if m.plan not in ('mensal', 'apoiador') then
    return jsonb_build_object('ok', false, 'reason', 'A pausa vale para os planos mensais. No anual, o período já está pago.');
  end if;
  if m.price <= 0 or m.payment_method = 'bolsa' then return jsonb_build_object('ok', false, 'reason', 'Bolsas não têm cobrança para pausar.'); end if;
  if m.asaas_pix_authorization_id is not null then
    return jsonb_build_object('ok', false, 'reason', 'O Pix Automático não deixa adiar o débito. Fale com a equipe para pausar.');
  end if;
  if m.asaas_subscription_id is null or m.paid_until is null then
    return jsonb_build_object('ok', false, 'reason', 'Ainda não há um pagamento confirmado para pausar.');
  end if;
  if m.pausa_ate is not null then return jsonb_build_object('ok', false, 'reason', 'Já há uma pausa marcada.'); end if;
  select max(pedida_em) into ultima from pausas where member_id = m.id;
  if ultima is not null and ultima > now() - interval '12 months' then
    return jsonb_build_object('ok', false, 'reason', format('Uma pausa a cada 12 meses. A próxima pode ser pedida a partir de %s.',
                                                            to_char(ultima + interval '12 months', 'DD/MM/YYYY')));
  end if;
  ate := (greatest(m.paid_until, today_br()) + make_interval(months => p_meses))::date;
  if p_gravar then
    update members set pausa_inicio = greatest(m.paid_until, today_br()), pausa_ate = ate, updated_at = now() where id = m.id;
    insert into pausas (member_id, inicio, ate, meses) values (m.id, greatest(m.paid_until, today_br()), ate, p_meses);
  end if;
  return jsonb_build_object('ok', true, 'reason', null, 'inicio', greatest(m.paid_until, today_br()), 'ate', ate,
                            'subscription_id', m.asaas_subscription_id);
end;
$$;

/** Voltar antes: a próxima cobrança passa para hoje (ou para o fim do período pago, se a pausa nem começou). */
create or replace function registrar_retomada(p_member uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m members;
  volta date;
begin
  select * into m from members where id = p_member for update;
  if m.id is null or m.pausa_ate is null then return jsonb_build_object('ok', false, 'reason', 'Não há pausa marcada.'); end if;
  volta := greatest(today_br(), coalesce(m.paid_until, today_br()));
  -- Se a pausa ainda não começou (status ativo), o gatilho limpa a pausa na hora: paid_until >= pausa_ate.
  update members set pausa_ate = volta, updated_at = now() where id = m.id;
  update pausas set ate = greatest(volta, inicio + 1) where member_id = m.id and retomada_em is null;
  return jsonb_build_object('ok', true, 'volta', volta, 'subscription_id', m.asaas_subscription_id, 'status', m.status);
end;
$$;

revoke execute on function registrar_pausa(uuid, int, boolean), registrar_retomada(uuid) from public, anon, authenticated;
grant execute on function registrar_pausa(uuid, int, boolean), registrar_retomada(uuid) to service_role;

/**
 * Antes de gravar a assinatura: quando a pausa acaba (o pagamento da volta, ou um período pago que já
 * alcança a data da volta), limpa a pausa. Se o membro estava 'pausado', a entrada no grau anda o tanto
 * que a pausa durou, para as luas e os subgraus não contarem o tempo parado.
 */
create or replace function fim_da_pausa() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  dias int;
begin
  if new.pausa_ate is null then return new; end if;
  if old.status = 'pausado' and new.status = 'ativo' then
    dias := greatest(0, least(today_br(), new.pausa_ate) - coalesce(new.pausa_inicio, today_br()));
    if new.profile_id is not null and dias > 0 then
      update profiles set grade_since = grade_since + make_interval(days => dias) where id = new.profile_id;
    end if;
  elsif not (new.status = 'ativo' and new.paid_until is not null and new.paid_until >= new.pausa_ate) then
    return new;
  end if;
  update pausas set retomada_em = now() where member_id = new.id and retomada_em is null;
  new.pausa_inicio := null;
  new.pausa_ate := null;
  return new;
end;
$$;
create trigger members_fim_da_pausa before update on members
  for each row when (old.pausa_ate is not null) execute function fim_da_pausa();
revoke execute on function fim_da_pausa() from public, anon, authenticated;

-- A verificação diária: o período pago acabou durante uma pausa marcada → 'pausado' (sem "remover do
-- grupo"); a volta não paga em 7 dias → inadimplente, como sempre.
create or replace function daily_check_members() returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  update members set status = 'pausado', updated_at = now()
   where status = 'ativo' and pausa_ate is not null and paid_until < today_br() and pausa_ate > paid_until;

  with pausados as (
    update members set status = 'inadimplente', updated_at = now()
     where price > 0
       and ((status = 'ativo' and pausa_ate is null and paid_until < today_br() - 7)
         or (status = 'pausado' and pausa_ate < today_br() - 7))
    returning id
  )
  insert into removal_queue (member_id, reason) select id, 'inadimplente' from pausados;
  get diagnostics n = row_count;
  perform recalcular_assiduidade();
  return n;
end;
$$;

-- O perfil passa a dizer se há pausa marcada e se a assinatura usa Pix Automático.
create or replace function my_profile() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(p) - 'staff_notes' - 'pending_invite' - 'assiduidade_score' - 'assiduidade_nivel' - 'assiduidade_em' || jsonb_build_object(
    'email', u.email,
    'subgrade', subgrade_for(p.grade_level, p.grade_since),
    'moons_in_grade', moons_since(p.grade_since),
    'subscribed', has_active_subscription(),
    'anual', assinante_anual(p.id),
    'pratica', nivel_pratica(p.grade_level) >= 1,
    'subscription', (
      select jsonb_build_object('status', m.status, 'plan', m.plan, 'paid_until', m.paid_until,
                                'joined_at', m.joined_at, 'payment_method', m.payment_method,
                                'price', m.price, 'updated_at', m.updated_at,
                                'last_charge_at', m.last_charge_at, 'welcome_sent_at', m.welcome_sent_at,
                                'pausa_inicio', m.pausa_inicio, 'pausa_ate', m.pausa_ate,
                                'pix_automatico', m.asaas_pix_authorization_id is not null,
                                'ultima_pausa', (select max(x.pedida_em) from pausas x where x.member_id = m.id))
        from members m where m.profile_id = p.id),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('from', h.from_level, 'to', h.to_level, 'at', h.created_at) order by h.created_at)
        from grade_history h where h.profile_id = p.id), '[]'::jsonb)
  )
  from profiles p
  join auth.users u on u.id = p.id
  where p.id = auth.uid();
$$;

-- =====================================================================
-- 2. Plano anual com o livro do grau impresso
-- =====================================================================
-- O preço fica em PLANS.anual_livro (supabase/functions/_shared/util.ts) e em js/assinar.js; o plano só
-- aparece com planoLivro: true no config.js. O endereço de entrega vem do formulário de assinatura.
-- O livro é o mesmo de livro.html (diário, sonhos, meditações e Florilégio de um grau): a pessoa gera o
-- PDF no próprio aparelho e o envia; só então a equipe (papel "membros") vê o arquivo, para imprimir.

alter table members drop constraint members_plan_check;
alter table members add constraint members_plan_check check (plan in ('mensal', 'anual', 'apoiador', 'anual_livro'));
alter table members add column endereco jsonb;   -- só no plano com livro: cep, logradouro, numero, complemento, bairro, cidade, uf

create table pedidos_livro (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references profiles (id) on delete cascade,
  grade_level  int not null references grades (level),
  pdf_path     text not null,
  status       text not null default 'recebido' check (status in ('recebido', 'em_impressao', 'enviado', 'cancelado')),
  rastreio     text check (length(rastreio) <= 80),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index pedidos_livro_profile_idx on pedidos_livro (profile_id, created_at desc);
alter table pedidos_livro enable row level security;
create policy "meus pedidos de livro" on pedidos_livro for select to authenticated using (profile_id = auth.uid());
create policy "equipe: pedidos de livro" on pedidos_livro for select to authenticated using (has_role(array['membros']));
grant select on pedidos_livro to authenticated;

-- Os PDFs do livro: cada pessoa envia na própria pasta (<id da conta>/...); a equipe "membros" lê.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('livros', 'livros', false, 40 * 1024 * 1024, array['application/pdf'])
on conflict (id) do nothing;
create policy "livro: envio do dono" on storage.objects for insert to authenticated
  with check (bucket_id = 'livros' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "livro: leitura do dono e da equipe" on storage.objects for select to authenticated
  using (bucket_id = 'livros' and ((storage.foldername(name))[1] = auth.uid()::text or public.has_role(array['membros'])));

/** O que a pessoa tem direito no plano com livro: { plano, pode, motivo, pedidos[] }. */
create or replace function meu_livro_impresso() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members;
  ultimo timestamptz;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select * into m from members where profile_id = auth.uid();
  select max(created_at) into ultimo from pedidos_livro where profile_id = auth.uid() and status <> 'cancelado';
  return jsonb_build_object(
    'plano', m.plan = 'anual_livro' and m.status = 'ativo',
    'pode', m.plan = 'anual_livro' and m.status = 'ativo' and (ultimo is null or ultimo < now() - interval '11 months'),
    'motivo', case
      when m.plan is distinct from 'anual_livro' or m.status <> 'ativo' then 'A impressão vem com o plano anual com livro.'
      when ultimo is not null and ultimo >= now() - interval '11 months' then
        format('Um livro por ano de assinatura. O próximo pode ser pedido a partir de %s.', to_char(ultimo + interval '11 months', 'DD/MM/YYYY'))
    end,
    'pedidos', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'grade_level', x.grade_level, 'status', x.status,
                                                             'rastreio', x.rastreio, 'created_at', x.created_at) order by x.created_at desc)
                           from pedidos_livro x where x.profile_id = auth.uid()), '[]'::jsonb));
end;
$$;

create or replace function pedir_livro(p_grade int, p_path text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  st jsonb := meu_livro_impresso();
  novo uuid;
begin
  if not (st ->> 'pode')::boolean then raise exception '%', st ->> 'motivo' using errcode = '42501'; end if;
  if p_grade is null or p_grade < 0 or p_grade > (select grade_level from profiles where id = auth.uid()) then
    raise exception 'Escolha um grau que você já percorreu.' using errcode = '22023';
  end if;
  if p_path is null or split_part(p_path, '/', 1) <> auth.uid()::text or p_path !~ '\.pdf$' then
    raise exception 'Envie o PDF do livro primeiro.' using errcode = '22023';
  end if;
  insert into pedidos_livro (profile_id, grade_level, pdf_path) values (auth.uid(), p_grade, p_path) returning id into novo;
  return novo;
end;
$$;

/** Equipe: os pedidos, com o endereço de entrega. */
create or replace function staff_pedidos_livro() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['membros']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'nome', p.name, 'numero', p.member_number, 'grade_level', x.grade_level,
                                        'status', x.status, 'rastreio', x.rastreio, 'pdf_path', x.pdf_path,
                                        'created_at', x.created_at, 'endereco', m.endereco)
                     order by (x.status in ('enviado', 'cancelado')), x.created_at)
      from pedidos_livro x
      join profiles p on p.id = x.profile_id
      left join members m on m.profile_id = x.profile_id), '[]'::jsonb);
end;
$$;

create or replace function staff_pedido_livro(p_id uuid, p_status text, p_rastreio text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  dono uuid;
begin
  perform require_role(array['membros']);
  if p_status not in ('recebido', 'em_impressao', 'enviado', 'cancelado') then raise exception 'Situação inválida.'; end if;
  update pedidos_livro set status = p_status, rastreio = nullif(trim(coalesce(p_rastreio, '')), ''), updated_at = now()
   where id = p_id returning profile_id into dono;
  if dono is null then raise exception 'Pedido não encontrado.'; end if;
  if p_status = 'enviado' then
    perform queue_email(dono, 'Seu livro do grau foi enviado',
      format(E'O seu livro do grau saiu da gráfica e está a caminho.%s\n\nhttps://novaagora.org/livro.html',
             case when nullif(trim(coalesce(p_rastreio, '')), '') is not null then E'\n\nCódigo de rastreio: ' || trim(p_rastreio) else '' end),
      'livro:' || p_id);
  end if;
end;
$$;

-- =====================================================================
-- 3. Arquivo das leituras do dia
-- =====================================================================
-- Quem assina lê as leituras dos dias anteriores (só as do tipo 'dia': o fragmento raro, os ritos e os
-- selos seguem só no dia deles). Quem não assina vê os títulos das últimas sete, com o convite.

create or replace function leituras_arquivo(p_planeta text default null, p_termo text default null,
                                            p_antes date default null, p_limite int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  assina boolean := has_active_subscription();
  termo text := nullif(sem_acento(lower(trim(coalesce(p_termo, '')))), '');
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  return jsonb_build_object(
    'assinante', assina,
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object('date', d.date, 'title', d.title, 'planet', d.planet,
                                          'context', case when assina then left(d.context, 240) end) order by d.date desc)
        from (select * from daily_readings d
               where d.kind = 'dia' and d.date < today_br() and d.body is not null
                 and (p_planeta is null or d.planet = p_planeta)
                 and (p_antes is null or d.date < p_antes)
                 and (termo is null or (assina and sem_acento(lower(d.title || ' ' || coalesce(d.body, '') || ' ' || coalesce(d.source, ''))) like '%' || termo || '%'))
               order by d.date desc
               limit case when assina then least(greatest(coalesce(p_limite, 30), 1), 60) else 7 end) d), '[]'::jsonb));
end;
$$;

create or replace function leitura_arquivo(p_date date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if p_date > today_br() then raise exception 'Esta leitura ainda não chegou.' using errcode = '42501'; end if;
  if p_date < today_br() and not has_active_subscription() then
    raise exception 'O arquivo das leituras é para assinantes.' using errcode = '42501';
  end if;
  return (select jsonb_build_object('date', d.date, 'title', d.title, 'context', d.context, 'body', d.body,
                                    'source', d.source, 'planet', d.planet)
            from daily_readings d where d.date = p_date and d.kind = 'dia');
end;
$$;

-- =====================================================================
-- 4. A sorte do dia
-- =====================================================================
-- Como nas sortes antigas (abrir Virgílio ou um livro sagrado ao acaso): uma passagem das leituras já
-- publicadas, tirada uma vez por dia. A mesma passagem volta se a pessoa abrir de novo no mesmo dia.

create table sortes (
  profile_id    uuid not null references profiles (id) on delete cascade,
  date          date not null,
  reading_date  date not null,
  paragrafo     int not null check (paragrafo >= 1),
  created_at    timestamptz not null default now(),
  primary key (profile_id, date)
);
alter table sortes enable row level security;
create policy "minhas sortes" on sortes for select to authenticated using (profile_id = auth.uid());
grant select on sortes to authenticated;

create or replace function tirar_sorte() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s sortes;
  d daily_readings;
  partes text[];
  escolhida int;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if not has_active_subscription() then raise exception 'A sorte do dia é para assinantes.' using errcode = '42501'; end if;
  select * into s from sortes where profile_id = auth.uid() and date = today_br();
  if s.profile_id is null then
    -- Uma leitura ao acaso, de qualquer dia até hoje, com pelo menos um parágrafo de corpo.
    select * into d from daily_readings
     where kind = 'dia' and date <= today_br() and length(coalesce(body, '')) > 80
     order by random() limit 1;
    if d.date is null then raise exception 'Ainda não há leituras para tirar a sorte.'; end if;
    partes := array(select t from unnest(regexp_split_to_array(d.body, '\n\s*\n')) t where length(trim(t)) >= 60);
    if coalesce(array_length(partes, 1), 0) = 0 then partes := array[d.body]; end if;
    escolhida := 1 + floor(random() * array_length(partes, 1))::int;
    insert into sortes (profile_id, date, reading_date, paragrafo) values (auth.uid(), today_br(), d.date, escolhida)
    returning * into s;
  else
    select * into d from daily_readings where kind = 'dia' and date = s.reading_date;
    partes := array(select t from unnest(regexp_split_to_array(d.body, '\n\s*\n')) t where length(trim(t)) >= 60);
    if coalesce(array_length(partes, 1), 0) = 0 then partes := array[d.body]; end if;
  end if;
  return jsonb_build_object('date', s.date, 'reading_date', d.date, 'title', d.title, 'source', d.source, 'planet', d.planet,
                            'trecho', trim(partes[least(s.paragrafo, array_length(partes, 1))]));
end;
$$;

-- =====================================================================
-- 5. O dia e a hora planetária do nascimento
-- =====================================================================
-- O cálculo (nascer e pôr do sol da cidade, a hora planetária) roda no navegador. A data, a hora e a
-- cidade do nascimento não saem do aparelho: aqui ficam só os dois planetas, para o cartão do perfil.

alter table profiles add column nascimento_dia  text check (nascimento_dia in ('sol', 'lua', 'marte', 'mercurio', 'jupiter', 'venus', 'saturno'));
alter table profiles add column nascimento_hora text check (nascimento_hora in ('sol', 'lua', 'marte', 'mercurio', 'jupiter', 'venus', 'saturno'));

create or replace function salvar_nascimento(p_dia text, p_hora text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if (p_dia is null) <> (p_hora is null) then raise exception 'Informe o dia e a hora.' using errcode = '22023'; end if;
  update profiles set nascimento_dia = p_dia, nascimento_hora = p_hora where id = auth.uid();
end;
$$;

-- =====================================================================
-- 6. Práticas marcadas na hora de um planeta
-- =====================================================================
-- O navegador calcula a próxima hora do planeta na cidade da pessoa e marca. Cinco minutos antes, vai
-- a notificação (quem tem aparelho inscrito) ou o e-mail.

create table praticas_agendadas (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles (id) on delete cascade,
  quando      timestamptz not null,
  ate         timestamptz not null,
  planeta     text not null check (planeta in ('sol', 'lua', 'marte', 'mercurio', 'jupiter', 'venus', 'saturno')),
  tipo        text not null check (tipo in ('etapa', 'sigilo', 'ritual', 'livre')),
  nota        text check (length(nota) <= 200),
  cidade      text check (length(cidade) <= 80),
  avisado_em  timestamptz,
  created_at  timestamptz not null default now(),
  check (ate > quando)
);
create index praticas_agendadas_aviso_idx on praticas_agendadas (quando) where avisado_em is null;
create index praticas_agendadas_profile_idx on praticas_agendadas (profile_id, quando);
alter table praticas_agendadas enable row level security;
create policy "minhas práticas marcadas" on praticas_agendadas for select to authenticated using (profile_id = auth.uid());
create policy "desmarcar prática" on praticas_agendadas for delete to authenticated using (profile_id = auth.uid());
grant select, delete on praticas_agendadas to authenticated;

create or replace function agendar_pratica(p_quando timestamptz, p_ate timestamptz, p_planeta text, p_tipo text,
                                           p_nota text default null, p_cidade text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  novo uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if not has_active_subscription() then raise exception 'Marcar a prática na hora do planeta é para assinantes.' using errcode = '42501'; end if;
  if p_quando < now() - interval '5 minutes' or p_quando > now() + interval '31 days' then
    raise exception 'Escolha uma hora nos próximos 30 dias.' using errcode = '22023';
  end if;
  if (select count(*) from praticas_agendadas where profile_id = auth.uid() and quando > now()) >= 20 then
    raise exception 'Você já tem 20 práticas marcadas. Desmarque alguma antes.' using errcode = '22023';
  end if;
  insert into praticas_agendadas (profile_id, quando, ate, planeta, tipo, nota, cidade)
  values (auth.uid(), p_quando, p_ate, p_planeta, p_tipo, nullif(trim(coalesce(p_nota, '')), ''), nullif(trim(coalesce(p_cidade, '')), ''))
  returning id into novo;
  return novo;
end;
$$;

create or replace function avisar_praticas() returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
  nome text;
  oque text;
begin
  for r in
    select a.*, exists (select 1 from push_subscriptions s where s.profile_id = a.profile_id) as tem_push
      from praticas_agendadas a
     where a.avisado_em is null and a.quando <= now() + interval '6 minutes' and a.ate > now()
     for update of a skip locked
  loop
    nome := case r.planeta when 'lua' then 'da Lua' when 'marte' then 'de Marte' when 'mercurio' then 'de Mercúrio'
              when 'jupiter' then 'de Júpiter' when 'venus' then 'de Vênus' when 'saturno' then 'de Saturno' else 'do Sol' end;
    oque := case r.tipo when 'etapa' then 'a etapa da prática' when 'sigilo' then 'a meditação com o sigilo'
              when 'ritual' then 'o ritual do mês' else 'a sua prática' end;
    if r.tem_push then
      insert into push_outbox (profile_id, title, body, url, kind)
      values (r.profile_id, format('A hora %s começa às %s', nome, to_char(r.quando at time zone 'America/Sao_Paulo', 'HH24:MI')),
              coalesce(r.nota, format('Você marcou %s para esta hora.', oque)),
              case r.tipo when 'sigilo' then '/meditacao.html' when 'etapa' then '/meditacao.html?oficio=1' when 'ritual' then '/magia.html#t-ritual' else '/portal.html' end,
              'pratica:' || r.id)
      on conflict (profile_id, kind) do nothing;
    else
      perform queue_email(r.profile_id,
        format('A hora %s começa às %s', nome, to_char(r.quando at time zone 'America/Sao_Paulo', 'HH24:MI')),
        format(E'Você marcou %s para a hora %s%s, das %s às %s (horário de Brasília).%s\n\nhttps://novaagora.org/magia.html',
               oque, nome, case when r.cidade is not null then ' em ' || r.cidade else '' end,
               to_char(r.quando at time zone 'America/Sao_Paulo', 'HH24:MI'), to_char(r.ate at time zone 'America/Sao_Paulo', 'HH24:MI'),
               case when r.nota is not null then E'\n\n' || r.nota else '' end),
        'pratica:' || r.id);
    end if;
    update praticas_agendadas set avisado_em = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- =====================================================================
-- 7. Áudio das etapas da prática
-- =====================================================================
alter table practice_stages add column audio_path text;   -- no bucket "praticas"; etapa_atual() já devolve a coluna

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('praticas', 'praticas', false, 60 * 1024 * 1024, array['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/webm', 'audio/wav'])
on conflict (id) do nothing;
create policy "assinantes ouvem as práticas" on storage.objects for select to authenticated
  using (bucket_id = 'praticas' and (public.has_active_subscription() or public.is_staff()));
create policy "equipe envia áudio das práticas" on storage.objects for insert to authenticated
  with check (bucket_id = 'praticas' and public.has_role(array['escada', 'ritos']));
create policy "equipe troca áudio das práticas" on storage.objects for update to authenticated
  using (bucket_id = 'praticas' and public.has_role(array['escada', 'ritos']));
create policy "equipe apaga áudio das práticas" on storage.objects for delete to authenticated
  using (bucket_id = 'praticas' and public.has_role(array['escada', 'ritos']));

-- =====================================================================
-- 8. Pergunte ao texto
-- =====================================================================
-- A Edge Function analisar-diario ganha o pedido { kind: "pergunta", fonte: "leitura" | "caderno", ref,
-- pergunta }. Vale a mesma cota (20 por mês) e o mesmo consentimento da análise do diário.
alter table journal_analyses drop constraint journal_analyses_kind_check;
alter table journal_analyses add constraint journal_analyses_kind_check check (kind in ('registro', 'sintese', 'anotacoes', 'pergunta'));
alter table journal_analyses add column pergunta text check (length(pergunta) <= 600);
alter table journal_analyses add column fonte jsonb;   -- { tipo: 'leitura' | 'caderno', ref, titulo }

-- =====================================================================
-- 9. Círculos de leitura
-- =====================================================================
-- Grupos pequenos do mesmo grau, com um encontro por mês por vídeo. A equipe (escada) abre os círculos
-- no painel. As duas últimas vagas de cada círculo são de quem assina o plano anual: o lugar garantido.

create table circulos (
  id           uuid primary key default gen_random_uuid(),
  grade_level  int not null references grades (level),
  nome         text not null check (length(nome) between 1 and 80),
  descricao    text check (length(descricao) <= 600),
  leitura      text check (length(leitura) <= 200),          -- o que o círculo lê agora
  proximo_em   timestamptz,                                  -- o próximo encontro
  call_url     text check (call_url ~ '^https://'),           -- só os participantes veem
  vagas        int not null default 8 check (vagas between 3 and 20),
  aberto       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create table circulo_membros (
  circulo_id  uuid not null references circulos (id) on delete cascade,
  profile_id  uuid not null references profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (circulo_id, profile_id)
);
create index circulo_membros_profile_idx on circulo_membros (profile_id);
alter table circulos enable row level security;
alter table circulo_membros enable row level security;
create policy "equipe: círculos" on circulos for all to authenticated
  using (has_role(array['escada'])) with check (has_role(array['escada']));
create policy "equipe: membros dos círculos" on circulo_membros for all to authenticated
  using (has_role(array['escada'])) with check (has_role(array['escada']));
grant select, insert, update, delete on circulos, circulo_membros to authenticated;

/** Os círculos do meu grau: vagas, se estou dentro e, para quem está, o link e os nomes. */
create or replace function circulos_lista() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles;
  assina boolean := has_active_subscription();
  anual boolean := assinante_anual();
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select * into me from profiles where id = auth.uid();
  return jsonb_build_object(
    'assinante', assina, 'anual', anual,
    'itens', coalesce((
      select jsonb_agg(x order by x ->> 'nome')
        from (select jsonb_build_object(
                 'id', c.id, 'nome', c.nome, 'descricao', c.descricao, 'leitura', c.leitura, 'proximo_em', c.proximo_em,
                 'vagas', c.vagas, 'ocupadas', (select count(*) from circulo_membros cm where cm.circulo_id = c.id),
                 'aberto', c.aberto, 'dentro', dentro,
                 'call_url', case when dentro then c.call_url end,
                 'pessoas', case when dentro then (select jsonb_agg(coalesce(nullif(p.nickname, ''), split_part(p.name, ' ', 1)) order by cm.created_at)
                                                     from circulo_membros cm join profiles p on p.id = cm.profile_id where cm.circulo_id = c.id) end) as x
                from circulos c
                cross join lateral (select exists (select 1 from circulo_membros cm where cm.circulo_id = c.id and cm.profile_id = me.id) as dentro) d
               where c.grade_level = me.grade_level and (c.aberto or d.dentro)) t), '[]'::jsonb));
end;
$$;

create or replace function entrar_circulo(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  c circulos;
  ocupadas int;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if not has_active_subscription() then raise exception 'Os círculos de leitura são para assinantes.' using errcode = '42501'; end if;
  select * into c from circulos where id = p_id for update;
  if c.id is null or not c.aberto then raise exception 'Este círculo não está aberto.'; end if;
  if c.grade_level <> (select grade_level from profiles where id = auth.uid()) then
    raise exception 'Os círculos são do seu grau.' using errcode = '42501';
  end if;
  if exists (select 1 from circulo_membros cm join circulos o on o.id = cm.circulo_id
              where cm.profile_id = auth.uid() and o.grade_level = c.grade_level) then
    raise exception 'Você já está num círculo deste grau. Saia dele antes de entrar em outro.';
  end if;
  select count(*) into ocupadas from circulo_membros where circulo_id = c.id;
  if ocupadas >= c.vagas then raise exception 'O círculo está completo.'; end if;
  if ocupadas >= c.vagas - 2 and not assinante_anual() then
    raise exception 'As últimas vagas deste círculo são de quem assina o plano anual.';
  end if;
  insert into circulo_membros (circulo_id, profile_id) values (c.id, auth.uid());
end;
$$;

create or replace function sair_circulo(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from circulo_membros where circulo_id = p_id and profile_id = auth.uid();
$$;

/** Equipe: os círculos com quem está em cada um. */
create or replace function staff_circulos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['escada']);
  return coalesce((
    select jsonb_agg(to_jsonb(c) || jsonb_build_object('pessoas', coalesce((
             select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.name) order by cm.created_at)
               from circulo_membros cm join profiles p on p.id = cm.profile_id where cm.circulo_id = c.id), '[]'::jsonb))
           order by c.grade_level, c.nome)
      from circulos c), '[]'::jsonb);
end;
$$;

-- Lembrete do encontro do círculo: um dia antes, por e-mail (ou notificação), para cada participante.
create or replace function lembrar_circulos() returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select c.id, c.nome, c.proximo_em, cm.profile_id,
           exists (select 1 from push_subscriptions s where s.profile_id = cm.profile_id) as tem_push
      from circulos c join circulo_membros cm on cm.circulo_id = c.id
     -- A rotina roda de hora em hora: a janela de uma hora pega cada encontro uma vez só.
     where c.proximo_em > now() + interval '23 hours' and c.proximo_em <= now() + interval '24 hours'
  loop
    if r.tem_push then
      insert into push_outbox (profile_id, title, body, url, kind)
      values (r.profile_id, format('Círculo %s amanhã', r.nome),
              format('O encontro é amanhã às %s. O link fica em Magia na Prática.', to_char(r.proximo_em at time zone 'America/Sao_Paulo', 'HH24:MI')),
              '/magia.html#circulos', format('circulo:%s:%s', r.id, r.proximo_em::date))
      on conflict (profile_id, kind) do nothing;
    else
      perform queue_email(r.profile_id, format('Círculo %s: encontro amanhã', r.nome),
        format(E'O encontro do círculo %s é amanhã, %s, às %s (horário de Brasília). O link da sala fica em Magia na Prática.\n\nhttps://novaagora.org/magia.html#circulos',
               r.nome, to_char(r.proximo_em at time zone 'America/Sao_Paulo', 'DD/MM'), to_char(r.proximo_em at time zone 'America/Sao_Paulo', 'HH24:MI')),
        format('circulo:%s:%s', r.id, r.proximo_em::date));
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- =====================================================================
-- 10. Magia na Prática: acesso antecipado para o plano anual
-- =====================================================================
-- liberado_em: até essa data, o item completo abre só para quem assina o plano anual (e a equipe);
-- quem assina por mês vê a prévia e a data. Sem data, abre para todos os assinantes, como antes.
alter table magia add column liberado_em timestamptz;

create or replace function magia_lista() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  assina boolean := has_active_subscription();
  anual boolean := assinante_anual();
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  return jsonb_build_object(
    'assinante', assina,
    'anual', anual,
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'kind', m.kind, 'title', m.title, 'summary', m.summary, 'preview', m.preview,
               'starts_at', m.starts_at, 'duration_min', m.duration_min, 'created_at', m.created_at,
               'tem_pdf', m.pdf_path is not null, 'tem_audio', m.audio_path is not null,
               'tem_video', m.youtube_id is not null, 'tem_texto', m.body is not null,
               'liberado_em', m.liberado_em,
               'antecipado', m.liberado_em is not null and m.liberado_em > now(),
               'locked', not abre)
             || case when abre then jsonb_build_object('body', m.body, 'pdf_path', m.pdf_path, 'audio_path', m.audio_path,
                                                       'youtube_id', m.youtube_id, 'link', m.link)
                     else '{}'::jsonb end
             order by m.kind, m.position, m.created_at desc)
        from magia m
        cross join lateral (select assina and (anual or m.liberado_em is null or m.liberado_em <= now()) as abre) a
       where m.published), '[]'::jsonb));
end;
$$;

-- ---------- Finanças da equipe: o anual com livro conta como anual; a pausa aparece à parte ----------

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
    'anuais', (select count(*) from members where status = 'ativo' and plan in ('anual', 'anual_livro')),
    'anuais_livro', (select count(*) from members where status = 'ativo' and plan = 'anual_livro'),
    'apoiadores', (select count(*) from members where status = 'ativo' and plan = 'apoiador'),
    'pendentes', (select count(*) from members where status = 'pendente'),
    'pausados', (select count(*) from members where status = 'pausado'),
    'cancelados', (select count(*) from members where status = 'cancelado'),
    'inadimplentes', (select count(*) from members where status = 'inadimplente'),
    'receita_mes', (select coalesce(sum(price), 0) from members where last_charge_at >= inicio),
    'receita_recorrente', (select coalesce(sum(case when plan in ('anual', 'anual_livro') then price / 12 else price end), 0)
                             from members where status = 'ativo'),
    'por_mes', coalesce((select jsonb_agg(x order by x ->> 'mes') from (
        select jsonb_build_object('mes', to_char(m, 'YYYY-MM'),
          'entradas', (select count(*) from members where date_trunc('month', joined_at) = m),
          'saidas', (select count(*) from removal_queue where date_trunc('month', created_at) = m)) as x
          from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m) s), '[]'::jsonb));
end;
$$;

-- ---------- Permissões e rotinas ----------

revoke execute on function assinante_anual(uuid), meu_livro_impresso(), pedir_livro(int, text), staff_pedidos_livro(),
  staff_pedido_livro(uuid, text, text), leituras_arquivo(text, text, date, int), leitura_arquivo(date), tirar_sorte(),
  salvar_nascimento(text, text), agendar_pratica(timestamptz, timestamptz, text, text, text, text), circulos_lista(),
  entrar_circulo(uuid), sair_circulo(uuid), staff_circulos(), magia_lista(), my_profile() from public, anon;
grant execute on function assinante_anual(uuid), meu_livro_impresso(), pedir_livro(int, text), staff_pedidos_livro(),
  staff_pedido_livro(uuid, text, text), leituras_arquivo(text, text, date, int), leitura_arquivo(date), tirar_sorte(),
  salvar_nascimento(text, text), agendar_pratica(timestamptz, timestamptz, text, text, text, text), circulos_lista(),
  entrar_circulo(uuid), sair_circulo(uuid), staff_circulos(), magia_lista(), my_profile() to authenticated;
revoke execute on function avisar_praticas(), lembrar_circulos(), daily_check_members() from public, anon, authenticated;

select cron.schedule('agora-praticas', '*/5 * * * *', $$select public.avisar_praticas()$$);
select cron.schedule('agora-circulos', '0 * * * *', $$select public.lembrar_circulos()$$);

commit;
