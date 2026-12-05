-- =====================================================================
-- Níveis de assinatura, Tutoria VIP, cursos com criadores, presentes, indicações e captação.
--
--  1. Planos novos: Círculo (mensal e anual) e Tutoria Individual VIP (mensal). O apoiador passa a
--     se chamar Mecenas na tela (a chave continua 'apoiador'). nivel_assinatura() diz o nível de cada
--     conta: aberto, assinante, circulo ou vip. Quem é da equipe conta como vip.
--  2. Tutoria VIP: 4 encontros individuais de 1 hora por mês com alguém da equipe. A equipe marca;
--     a pessoa vê os horários e pede para remarcar.
--  3. Círculo: roda mensal pequena com a equipe, devolutiva escrita da equipe na monografia, 1 curso
--     por trimestre incluído e 25% de desconto nos cursos (assinante: 10%).
--  4. Cursos pagos e criadores: vitrine, aulas, compras avulsas (Asaas, cobrança única), candidatura
--     de criadores, e o extrato de cada criador. O repasse é feito por fora (fora do Asaas): o banco
--     só guarda o livro-razão (venda, estorno, repasse, ajuste).
--       Divisão: venda pela vitrine 70% para quem criou; pelo link do criador 85%; os três primeiros
--       cursos de quem é da comunidade, 60%; curso da casa (sem criador) ou percentual combinado,
--       o que estiver no curso. Estorno desfaz a parte de quem criou.
--  5. Assinatura de presente: compra única (1, 3 ou 6 meses do mensal, ou 1 ano), um código, e quem
--     recebe resgata na conta. O presente vence como qualquer assinatura (daily_check_members).
--  6. Indicação: quando alguém que entrou por convite paga a primeira vez, quem convidou ganha um
--     mês. A equipe aplica (desconto no Asaas) e marca como aplicada.
--  7. Captação: e-mails de quem pede as fontes do Grau I (com consentimento e descadastro em um
--     clique), sequência de 3 e-mails e eventos do funil (sem cookies e sem dado pessoal).
--  8. Aviso de renovação do plano anual, 7 dias antes, por e-mail.
--  9. Cancelamento pela própria pessoa (Edge Function pausar, ação "cancelar"): a assinatura sai do
--     Asaas na hora e o acesso fica até o fim do período pago; o job diário encerra depois.
-- =====================================================================
begin;

-- =====================================================================
-- 1. Planos e níveis
-- =====================================================================

alter table members drop constraint members_plan_check;
alter table members add constraint members_plan_check
  check (plan in ('mensal', 'anual', 'apoiador', 'anual_livro', 'circulo', 'circulo_anual', 'vip'));
alter table members drop constraint members_payment_method_check;
alter table members add constraint members_payment_method_check
  check (payment_method in ('pix', 'cartao', 'bolsa', 'presente'));

/** O nível da conta: 'aberto', 'assinante', 'circulo' ou 'vip'. A equipe conta como 'vip'. */
create or replace function nivel_assinatura(p_profile uuid default auth.uid()) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p_profile is null then 'aberto'
    when exists (select 1 from staff_roles where profile_id = p_profile) then 'vip'
    else coalesce((select case when plan = 'vip' then 'vip'
                               when plan in ('circulo', 'circulo_anual') then 'circulo'
                               else 'assinante' end
                     from members where profile_id = p_profile and status = 'ativo'
                     order by case plan when 'vip' then 0 when 'circulo' then 1 when 'circulo_anual' then 1 else 2 end
                     limit 1), 'aberto')
  end;
$$;

/** Desconto nos cursos pelo nível. */
create or replace function desconto_cursos(p_nivel text) returns int
language sql immutable set search_path = public as $$
  select case p_nivel when 'vip' then 25 when 'circulo' then 25 when 'assinante' then 10 else 0 end;
$$;

-- Círculo e VIP têm tudo o que o plano anual tem (lugar garantido nos círculos de leitura, Magia antecipada).
create or replace function assinante_anual(p_profile uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff_roles where profile_id = p_profile)
      or exists (select 1 from members where profile_id = p_profile and status = 'ativo'
                   and plan in ('anual', 'anual_livro', 'circulo', 'circulo_anual', 'vip'));
$$;

-- A pausa vale também para o Círculo mensal e o VIP.
do $$
declare
  def text := pg_get_functiondef('public.registrar_pausa(uuid, int, boolean)'::regprocedure);
begin
  if position('m.plan not in (''mensal'', ''apoiador'')' in def) = 0 then
    raise exception 'registrar_pausa mudou: o filtro de planos mensais não foi encontrado.';
  end if;
  execute replace(def, 'm.plan not in (''mensal'', ''apoiador'')', 'm.plan not in (''mensal'', ''apoiador'', ''circulo'', ''vip'')');
end;
$$;

-- Financeiro: os planos novos na contagem e na receita recorrente.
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
    'circulos', (select count(*) from members where status = 'ativo' and plan in ('circulo', 'circulo_anual')),
    'vips', (select count(*) from members where status = 'ativo' and plan = 'vip'),
    'presentes', (select count(*) from members where status = 'ativo' and payment_method = 'presente'),
    'pendentes', (select count(*) from members where status = 'pendente'),
    'pausados', (select count(*) from members where status = 'pausado'),
    'cancelados', (select count(*) from members where status = 'cancelado'),
    'inadimplentes', (select count(*) from members where status = 'inadimplente'),
    'receita_mes', (select coalesce(sum(price), 0) from members where last_charge_at >= inicio)
                   + (select coalesce(sum(valor), 0) from compras_curso where status = 'paga' and paga_em >= inicio)
                   + (select coalesce(sum(valor), 0) from presentes where status in ('pago', 'resgatado') and pago_em >= inicio),
    'receita_recorrente', (select coalesce(sum(case when plan in ('anual', 'anual_livro', 'circulo_anual') then price / 12 else price end), 0)
                             from members where status = 'ativo' and payment_method <> 'presente'),
    'cursos_mes', (select coalesce(sum(valor), 0) from compras_curso where status = 'paga' and paga_em >= inicio),
    'presentes_mes', (select coalesce(sum(valor), 0) from presentes where status in ('pago', 'resgatado') and pago_em >= inicio),
    'por_mes', coalesce((select jsonb_agg(x order by x ->> 'mes') from (
        select jsonb_build_object('mes', to_char(m, 'YYYY-MM'),
          'entradas', (select count(*) from members where date_trunc('month', joined_at) = m),
          'saidas', (select count(*) from removal_queue where date_trunc('month', created_at) = m)) as x
          from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m) s), '[]'::jsonb));
end;
$$;

-- =====================================================================
-- 4. Cursos e criadores (antes dos níveis, que usam as compras)
-- =====================================================================

create table criadores (
  profile_id         uuid primary key references profiles (id) on delete cascade,
  nome_publico       text not null check (length(nome_publico) between 2 and 120),
  bio                text not null default '' check (length(bio) <= 2000),
  membro_comunidade  boolean not null default true,   -- os 3 primeiros cursos ficam em 60%
  ativo              boolean not null default true,
  created_at         timestamptz not null default now()
);

create table candidaturas_criador (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid references profiles (id) on delete set null,
  nome        text not null check (length(nome) between 2 and 120),
  email       text not null check (length(email) <= 200 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  formato     text not null check (formato in ('oficina', 'curso')),
  area        text not null check (length(area) between 2 and 200),
  proposta    text not null check (length(proposta) between 40 and 4000),
  links       text not null default '' check (length(links) <= 1000),
  status      text not null default 'nova' check (status in ('nova', 'em_conversa', 'aprovada', 'recusada')),
  nota_equipe text,
  created_at  timestamptz not null default now()
);
create index candidaturas_criador_status on candidaturas_criador (status, created_at desc);

create table cursos (
  id                  uuid primary key default gen_random_uuid(),
  slug                text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  titulo              text not null check (length(titulo) between 3 and 160),
  resumo              text not null default '' check (length(resumo) <= 400),
  descricao           text not null default '' check (length(descricao) <= 20000),
  formato             text not null default 'curso' check (formato in ('curso', 'oficina')),
  criador_id          uuid references criadores (profile_id) on delete set null,  -- null: curso da casa
  preco               numeric(10, 2) not null check (preco >= 5 and preco <= 5000),
  percentual_criador  numeric(5, 2) check (percentual_criador between 0 and 100),  -- combinado; null: regra padrão
  ordem_criador       int,             -- 1, 2, 3... entre os cursos publicados de quem criou
  status              text not null default 'rascunho' check (status in ('rascunho', 'em_revisao', 'publicado', 'arquivado')),
  nota_equipe         text,
  publicado_em        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index cursos_criador on cursos (criador_id);

create table curso_aulas (
  id           uuid primary key default gen_random_uuid(),
  curso_id     uuid not null references cursos (id) on delete cascade,
  posicao      int not null default 1,
  titulo       text not null check (length(titulo) between 2 and 160),
  descricao    text not null default '' check (length(descricao) <= 4000),
  youtube_id   text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  duracao_min  int check (duracao_min between 1 and 600),
  aberta       boolean not null default false,   -- aula de amostra, aberta a todos
  created_at   timestamptz not null default now()
);
create index curso_aulas_curso on curso_aulas (curso_id, posicao);

create table compras_curso (
  id                  uuid primary key default gen_random_uuid(),
  curso_id            uuid not null references cursos (id),
  profile_id          uuid not null references profiles (id) on delete cascade,
  canal               text not null check (canal in ('vitrine', 'link_criador', 'credito', 'cortesia')),
  preco_cheio         numeric(10, 2) not null,
  desconto_pct        int not null default 0,
  valor               numeric(10, 2) not null,
  percentual_criador  numeric(5, 2) not null default 0,
  valor_criador       numeric(10, 2) not null default 0,
  status              text not null default 'pendente' check (status in ('pendente', 'paga', 'estornada', 'cancelada')),
  asaas_payment_id    text unique,
  created_at          timestamptz not null default now(),
  paga_em             timestamptz,
  estornada_em        timestamptz
);
create unique index compras_curso_uma_paga on compras_curso (curso_id, profile_id) where status = 'paga';
create index compras_curso_perfil on compras_curso (profile_id, created_at desc);

-- Livro-razão de cada criador. Venda: +; estorno e repasse (pagamento feito por fora): -.
create table lancamentos_criador (
  id          uuid primary key default gen_random_uuid(),
  criador_id  uuid not null references criadores (profile_id) on delete cascade,
  compra_id   uuid references compras_curso (id) on delete set null,
  tipo        text not null check (tipo in ('venda', 'estorno', 'repasse', 'ajuste')),
  valor       numeric(10, 2) not null,
  nota        text check (length(nota) <= 500),
  criado_por  uuid references profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index lancamentos_criador_idx on lancamentos_criador (criador_id, created_at desc);

-- Cliente no Asaas de quem compra avulso sem ter assinatura (o CPF fica só no Asaas).
create table clientes_asaas (
  profile_id         uuid primary key references profiles (id) on delete cascade,
  asaas_customer_id  text not null,
  created_at         timestamptz not null default now()
);

-- =====================================================================
-- 5. Presentes
-- =====================================================================

create table presentes (
  id               uuid primary key default gen_random_uuid(),
  codigo           text unique,                -- gerado quando o pagamento confirma
  comprador        uuid not null references profiles (id) on delete cascade,
  meses            int not null check (meses in (1, 3, 6, 12)),
  plano            text not null check (plano in ('mensal', 'anual')),
  valor            numeric(10, 2) not null,
  para_nome        text check (length(para_nome) <= 120),
  mensagem         text check (length(mensagem) <= 600),
  status           text not null default 'pendente' check (status in ('pendente', 'pago', 'resgatado', 'estornado', 'cancelado')),
  asaas_payment_id text unique,
  pago_em          timestamptz,
  resgatado_por    uuid references profiles (id) on delete set null,
  resgatado_em     timestamptz,
  created_at       timestamptz not null default now()
);
create index presentes_comprador on presentes (comprador, created_at desc);

-- =====================================================================
-- 2 e 3. Tutoria VIP e benefícios do Círculo
-- =====================================================================

create table tutorias (
  id               uuid primary key default gen_random_uuid(),
  aluno            uuid not null references profiles (id) on delete cascade,
  tutor            uuid references profiles (id) on delete set null,
  inicio           timestamptz not null,
  duracao_min      int not null default 60 check (duracao_min between 15 and 180),
  link             text check (link ~ '^https://'),
  status           text not null default 'marcada' check (status in ('marcada', 'realizada', 'faltou', 'cancelada')),
  pedido_remarcar  text check (length(pedido_remarcar) <= 500),
  nota_equipe      text check (length(nota_equipe) <= 2000),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index tutorias_aluno on tutorias (aluno, inicio);
create index tutorias_inicio on tutorias (inicio) where status = 'marcada';

create table rodas_circulo (
  id          uuid primary key default gen_random_uuid(),
  inicio      timestamptz not null,
  tema        text not null check (length(tema) between 2 and 200),
  link        text check (link ~ '^https://'),
  criado_por  uuid references profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table devolutivas_equipe (
  monografia_id  uuid primary key references member_monographs (id) on delete cascade,
  autor          uuid references profiles (id) on delete set null,
  texto          text not null check (length(texto) between 20 and 20000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- =====================================================================
-- 6. Indicações
-- =====================================================================

create table recompensas_indicacao (
  id          uuid primary key default gen_random_uuid(),
  padrinho    uuid not null references profiles (id) on delete cascade,
  afilhado    uuid not null unique references profiles (id) on delete cascade,
  status      text not null default 'a_aplicar' check (status in ('a_aplicar', 'aplicada', 'descartada')),
  nota        text check (length(nota) <= 500),
  created_at  timestamptz not null default now(),
  aplicada_em timestamptz
);

-- =====================================================================
-- 7. Captação
-- =====================================================================

create table leads (
  email          text primary key check (length(email) <= 200 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  origem         text not null default 'site' check (length(origem) <= 60),
  consentido_em  timestamptz not null default now(),
  token          uuid not null unique default gen_random_uuid(),   -- descadastro em um clique
  etapa          int not null default 0,       -- e-mails da sequência já enviados (0 a 3)
  ultimo_envio   timestamptz,
  descadastrado_em timestamptz,
  created_at     timestamptz not null default now()
);

-- Eventos do funil: nome, origem e dia. Sem cookie, sem IP, sem identificador da pessoa.
create table eventos_funil (
  dia     date not null,
  evento  text not null check (evento in ('cta_hero', 'cadastro_inicio', 'conta_criada', 'checkout_inicio', 'assinatura_concluida', 'fontes_pedidas', 'curso_checkout', 'presente_checkout', 'candidatura_criador')),
  origem  text not null default 'direto' check (length(origem) <= 60),
  total   int not null default 0,
  primary key (dia, evento, origem)
);

-- RLS em tudo; nenhuma policy: o acesso é só pelas funções abaixo (e pelo service_role nas Edge Functions).
alter table criadores enable row level security;
alter table candidaturas_criador enable row level security;
alter table cursos enable row level security;
alter table curso_aulas enable row level security;
alter table compras_curso enable row level security;
alter table lancamentos_criador enable row level security;
alter table clientes_asaas enable row level security;
alter table presentes enable row level security;
alter table tutorias enable row level security;
alter table rodas_circulo enable row level security;
alter table devolutivas_equipe enable row level security;
alter table recompensas_indicacao enable row level security;
alter table leads enable row level security;
alter table eventos_funil enable row level security;

grant select, insert, update on compras_curso, presentes, clientes_asaas to service_role;
grant select on cursos, criadores to service_role;

-- =====================================================================
-- Funções públicas (anon e logado)
-- =====================================================================

/** Registra um evento do funil (conta por dia, evento e origem). */
create or replace function registrar_evento(p_evento text, p_origem text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  o text := lower(left(coalesce(nullif(regexp_replace(coalesce(p_origem, ''), '[^a-zA-Z0-9_-]', '', 'g'), ''), 'direto'), 60));
begin
  if p_evento not in ('cta_hero', 'cadastro_inicio', 'conta_criada', 'checkout_inicio', 'assinatura_concluida',
                      'fontes_pedidas', 'curso_checkout', 'presente_checkout', 'candidatura_criador') then
    return;
  end if;
  insert into eventos_funil (dia, evento, origem, total) values (today_br(), p_evento, o, 1)
  on conflict (dia, evento, origem) do update set total = eventos_funil.total + 1;
end;
$$;

/** Pede as fontes do Grau I: guarda o e-mail (com consentimento) e a sequência começa no job diário. */
create or replace function pedir_fontes(p_email text, p_consentimento boolean, p_origem text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
begin
  if p_consentimento is not true then
    raise exception 'Marque a caixa de consentimento para receber os e-mails.' using errcode = '22023';
  end if;
  if length(e) > 200 or e !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Informe um e-mail válido.' using errcode = '22023';
  end if;
  insert into leads (email, origem)
  values (e, lower(left(coalesce(nullif(regexp_replace(coalesce(p_origem, ''), '[^a-zA-Z0-9_-]', '', 'g'), ''), 'site'), 60)))
  on conflict (email) do update set descadastrado_em = null, consentido_em = now()
    where leads.descadastrado_em is not null;
  perform registrar_evento('fontes_pedidas', p_origem);
  return jsonb_build_object('ok', true);
end;
$$;

/** Descadastro em um clique (o link de cada e-mail leva o token). */
create or replace function descadastrar_lead(p_token uuid) returns boolean
language sql security definer set search_path = public as $$
  update leads set descadastrado_em = coalesce(descadastrado_em, now()) where token = p_token returning true;
$$;

/** A vitrine: cursos publicados. */
create or replace function vitrine_cursos() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'slug', c.slug, 'titulo', c.titulo, 'resumo', c.resumo, 'formato', c.formato, 'preco', c.preco,
      'criador', coalesce(cr.nome_publico, 'Ágora'),
      'aulas', (select count(*) from curso_aulas a where a.curso_id = c.id),
      'minutos', (select coalesce(sum(duracao_min), 0) from curso_aulas a where a.curso_id = c.id))
    order by c.publicado_em desc), '[]'::jsonb)
    from cursos c left join criadores cr on cr.profile_id = c.criador_id
   where c.status = 'publicado';
$$;

/**
 * Um curso para a página dele. Para quem comprou (ou criou, ou é da equipe), as aulas vêm com o vídeo;
 * para os outros, só as aulas abertas. Rascunhos só para quem criou e para a equipe.
 */
create or replace function curso_publico(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c cursos;
  me uuid := auth.uid();
  nivel text := nivel_assinatura(auth.uid());
  acesso boolean;
  eh_dono boolean;
  pct int;
  credito boolean;
begin
  select * into c from cursos where slug = lower(trim(p_slug));
  if c.id is null then return null; end if;
  eh_dono := me is not null and c.criador_id = me;
  if c.status <> 'publicado' and not eh_dono and not has_role(array['escada']) then return null; end if;
  acesso := eh_dono or (me is not null and has_role(array['escada']))
         or exists (select 1 from compras_curso where curso_id = c.id and profile_id = me and status = 'paga');
  pct := desconto_cursos(nivel);
  credito := me is not null and nivel in ('circulo', 'vip') and not acesso
         and not exists (select 1 from compras_curso where profile_id = me and canal = 'credito' and status = 'paga'
                           and created_at >= date_trunc('quarter', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
  return jsonb_build_object(
    'slug', c.slug, 'titulo', c.titulo, 'resumo', c.resumo, 'descricao', c.descricao, 'formato', c.formato,
    'status', c.status, 'preco', c.preco, 'tem_criador', c.criador_id is not null,
    'criador', (select jsonb_build_object('nome', nome_publico, 'bio', bio) from criadores where profile_id = c.criador_id),
    'logado', me is not null, 'acesso', acesso, 'eh_dono', eh_dono,
    'desconto_pct', pct, 'preco_para_mim', round(c.preco * (100 - pct) / 100.0, 2), 'pode_credito', credito,
    'aulas', coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'posicao', a.posicao, 'titulo', a.titulo, 'descricao', a.descricao, 'duracao_min', a.duracao_min,
        'aberta', a.aberta, 'youtube_id', case when acesso or a.aberta then a.youtube_id end) order by a.posicao, a.created_at)
      from curso_aulas a where a.curso_id = c.id), '[]'::jsonb));
end;
$$;

/** Candidatura de criador (aberta a todos; quem está logado fica ligado à conta). */
create or replace function candidatar_criador(p_nome text, p_email text, p_formato text, p_area text, p_proposta text, p_links text default '')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
begin
  if length(trim(coalesce(p_nome, ''))) < 2 then raise exception 'Informe seu nome.' using errcode = '22023'; end if;
  if e !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(e) > 200 then raise exception 'Informe um e-mail válido.' using errcode = '22023'; end if;
  if p_formato not in ('oficina', 'curso') then raise exception 'Escolha o formato.' using errcode = '22023'; end if;
  if length(trim(coalesce(p_area, ''))) < 2 then raise exception 'Diga a área ou o tema.' using errcode = '22023'; end if;
  if length(trim(coalesce(p_proposta, ''))) < 40 then
    raise exception 'Conte a proposta em pelo menos algumas linhas (40 caracteres).' using errcode = '22023';
  end if;
  if (select count(*) from candidaturas_criador where email = e and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Recebemos suas propostas de hoje. Se quiser mandar outra, volte amanhã.' using errcode = '22023';
  end if;
  insert into candidaturas_criador (profile_id, nome, email, formato, area, proposta, links)
  values (auth.uid(), left(trim(p_nome), 120), e, p_formato, left(trim(p_area), 200), left(trim(p_proposta), 4000), left(trim(coalesce(p_links, '')), 1000));
  perform registrar_evento('candidatura_criador', null);
  return jsonb_build_object('ok', true);
end;
$$;

-- =====================================================================
-- Funções de quem está logado
-- =====================================================================

/** O nível da conta e o que ele dá. */
create or replace function meu_nivel() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  nivel text;
  m members;
begin
  if me is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  nivel := nivel_assinatura(me);
  select * into m from members where profile_id = me order by (status = 'ativo') desc, updated_at desc limit 1;
  return jsonb_build_object(
    'nivel', nivel,
    'plano', case when m.status = 'ativo' then m.plan end,
    'mecenas', m.status = 'ativo' and m.plan = 'apoiador',
    'presente', m.status = 'ativo' and m.payment_method = 'presente',
    'paid_until', case when m.status = 'ativo' then m.paid_until end,
    'cancelamento_pedido_em', case when m.status = 'ativo' then m.cancelamento_pedido_em end,
    'pode_cancelar', m.status in ('ativo', 'pausado') and m.payment_method in ('pix', 'cartao') and m.cancelamento_pedido_em is null,
    'desconto_cursos', desconto_cursos(nivel),
    'credito_curso', nivel in ('circulo', 'vip')
       and not exists (select 1 from compras_curso where profile_id = me and canal = 'credito' and status = 'paga'
                         and created_at >= date_trunc('quarter', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
    'criador', exists (select 1 from criadores where profile_id = me and ativo));
end;
$$;

/** Usa o curso do trimestre (Círculo e VIP). */
create or replace function resgatar_curso_com_credito(p_slug text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  c cursos;
begin
  if me is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  if nivel_assinatura(me) not in ('circulo', 'vip') then
    raise exception 'O curso do trimestre vem com o Círculo e a Tutoria VIP.' using errcode = '42501';
  end if;
  select * into c from cursos where slug = lower(trim(p_slug)) and status = 'publicado';
  if c.id is null then raise exception 'Curso não encontrado.' using errcode = '22023'; end if;
  if exists (select 1 from compras_curso where curso_id = c.id and profile_id = me and status = 'paga') then
    raise exception 'Você já tem este curso.' using errcode = '23505';
  end if;
  perform pg_advisory_xact_lock(hashtext('credito:' || me));
  if exists (select 1 from compras_curso where profile_id = me and canal = 'credito' and status = 'paga'
               and created_at >= date_trunc('quarter', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo') then
    raise exception 'O curso deste trimestre já foi escolhido. No próximo trimestre vem outro.' using errcode = '22023';
  end if;
  insert into compras_curso (curso_id, profile_id, canal, preco_cheio, desconto_pct, valor, status, paga_em)
  values (c.id, me, 'credito', c.preco, 100, 0, 'paga', now());
  return jsonb_build_object('ok', true);
end;
$$;

/** Os cursos da conta. */
create or replace function meus_cursos() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', c.slug, 'titulo', c.titulo, 'formato', c.formato, 'desde', k.paga_em)
           order by k.paga_em desc), '[]'::jsonb)
    from compras_curso k join cursos c on c.id = k.curso_id
   where k.profile_id = auth.uid() and k.status = 'paga';
$$;

/** Tutorias VIP de quem está logado. */
create or replace function minhas_tutorias() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'vip', nivel_assinatura(auth.uid()) = 'vip',
    'proximas', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'inicio', t.inicio, 'duracao_min', t.duracao_min,
        'link', t.link, 'tutor', coalesce(nullif(p.nickname, ''), p.name), 'pedido_remarcar', t.pedido_remarcar) order by t.inicio)
      from tutorias t left join profiles p on p.id = t.tutor
     where t.aluno = auth.uid() and t.status = 'marcada' and t.inicio > now() - interval '2 hours'), '[]'::jsonb),
    'realizadas_mes', (select count(*) from tutorias where aluno = auth.uid() and status = 'realizada'
                         and inicio >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'));
$$;

/** Pede para remarcar uma tutoria (a equipe vê o pedido no painel). */
create or replace function pedir_remarcar_tutoria(p_id uuid, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if length(trim(coalesce(p_texto, ''))) < 3 then raise exception 'Diga quando fica melhor.' using errcode = '22023'; end if;
  update tutorias set pedido_remarcar = left(trim(p_texto), 500), updated_at = now()
   where id = p_id and aluno = auth.uid() and status = 'marcada';
  if not found then raise exception 'Tutoria não encontrada.' using errcode = '22023'; end if;
end;
$$;

/** Próximas rodas do Círculo (o link só para Círculo e VIP). */
create or replace function rodas_do_circulo() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'inicio', r.inicio, 'tema', r.tema,
           'link', case when nivel_assinatura(auth.uid()) in ('circulo', 'vip') then r.link end) order by r.inicio), '[]'::jsonb)
    from rodas_circulo r where r.inicio > now() - interval '3 hours' and auth.uid() is not null;
$$;

/** Devolutivas da equipe nas monografias de quem está logado. */
create or replace function minhas_devolutivas() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('grau', m.grade_level, 'titulo', m.title, 'texto', d.texto, 'em', d.updated_at)
           order by d.updated_at desc), '[]'::jsonb)
    from devolutivas_equipe d join member_monographs m on m.id = d.monografia_id
   where m.profile_id = auth.uid();
$$;

/** Presentes comprados pela conta (o código aparece quando o pagamento confirma). */
create or replace function meus_presentes() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'codigo', codigo, 'meses', meses, 'plano', plano, 'valor', valor,
           'para_nome', para_nome, 'status', status, 'created_at', created_at) order by created_at desc), '[]'::jsonb)
    from presentes where comprador = auth.uid();
$$;

/**
 * Resgata um presente: a conta vira assinante pelos meses do presente. Quem já tem assinatura ativa
 * não resgata (guarde o código ou passe adiante).
 */
create or replace function resgatar_presente(p_codigo text, p_whatsapp text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  pr presentes;
  m members;
  u record;
  zap text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  ate date;
begin
  if me is null then raise exception 'Entre na sua conta para resgatar.' using errcode = '42501'; end if;
  if length(zap) in (10, 11) then zap := '55' || zap; end if;
  if length(zap) not in (12, 13) or left(zap, 2) <> '55' then
    raise exception 'Informe um WhatsApp com DDD, por exemplo (11) 98765-4321.' using errcode = '22023';
  end if;
  select * into pr from presentes where codigo = upper(trim(coalesce(p_codigo, ''))) for update;
  if pr.id is null or pr.status not in ('pago') then
    raise exception 'Código inválido ou já usado.' using errcode = '22023';
  end if;
  select * into m from members where profile_id = me;
  if m.status = 'ativo' then
    raise exception 'Sua conta já tem uma assinatura ativa. Guarde o código ou dê a outra pessoa.' using errcode = '23505';
  end if;
  select au.email, coalesce(nullif(p.name, ''), split_part(au.email, '@', 1)) as nome
    into u from auth.users au join profiles p on p.id = au.id where au.id = me;
  ate := (today_br() + make_interval(months => pr.meses))::date;
  if m.id is null then
    insert into members (name, email, whatsapp, plan, payment_method, price, status, joined_at, last_charge_at, paid_until, age_confirmed_at, profile_id)
    values (u.nome, u.email, zap, pr.plano, 'presente', pr.valor, 'ativo', now(), now(), ate, now(), me);
  else
    update members set plan = pr.plano, payment_method = 'presente', price = pr.valor, status = 'ativo',
                       paid_until = ate, last_charge_at = now(), whatsapp = zap, coupon_code = null,
                       asaas_subscription_id = null, asaas_pix_authorization_id = null,
                       pausa_inicio = null, pausa_ate = null, updated_at = now()
     where id = m.id;
  end if;
  update presentes set status = 'resgatado', resgatado_por = me, resgatado_em = now() where id = pr.id;
  return jsonb_build_object('ok', true, 'ate', ate);
end;
$$;

-- ---------- Criador ----------

/** Painel de quem cria: os cursos, as aulas, o extrato e o saldo a receber. */
create or replace function meu_painel_criador() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  cr criadores;
begin
  select * into cr from criadores where profile_id = me;
  if cr.profile_id is null then return null; end if;
  return jsonb_build_object(
    'nome_publico', cr.nome_publico, 'bio', cr.bio, 'ativo', cr.ativo,
    'cursos', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'titulo', c.titulo, 'resumo', c.resumo,
        'descricao', c.descricao, 'formato', c.formato, 'preco', c.preco, 'status', c.status, 'nota_equipe', c.nota_equipe,
        'vendas', (select count(*) from compras_curso k where k.curso_id = c.id and k.status = 'paga'),
        'aulas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'posicao', a.posicao, 'titulo', a.titulo,
            'descricao', a.descricao, 'youtube_id', a.youtube_id, 'duracao_min', a.duracao_min, 'aberta', a.aberta) order by a.posicao, a.created_at)
          from curso_aulas a where a.curso_id = c.id), '[]'::jsonb)) order by c.created_at desc)
      from cursos c where c.criador_id = me), '[]'::jsonb),
    'extrato', coalesce((select jsonb_agg(jsonb_build_object('tipo', l.tipo, 'valor', l.valor, 'nota', l.nota, 'em', l.created_at,
        'curso', (select c.titulo from compras_curso k join cursos c on c.id = k.curso_id where k.id = l.compra_id)) order by l.created_at desc)
      from (select * from lancamentos_criador where criador_id = me order by created_at desc limit 200) l), '[]'::jsonb),
    'saldo', (select coalesce(sum(valor), 0) from lancamentos_criador where criador_id = me));
end;
$$;

/** Cria ou edita um curso (só em rascunho ou em revisão; publicado, só a equipe mexe). */
create or replace function criador_salvar_curso(p_id uuid, p_titulo text, p_resumo text, p_descricao text, p_formato text, p_preco numeric)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  novo uuid;
  base text;
  s text;
  i int := 1;
begin
  if not exists (select 1 from criadores where profile_id = me and ativo) then
    raise exception 'Só quem foi aprovado como criador cria cursos.' using errcode = '42501';
  end if;
  if p_id is null then
    base := trim(both '-' from regexp_replace(lower(translate(coalesce(p_titulo, ''),
      'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')), '[^a-z0-9]+', '-', 'g'));
    base := left(coalesce(nullif(base, ''), 'curso'), 60);
    s := base;
    while exists (select 1 from cursos where slug = s) loop
      i := i + 1;
      s := base || '-' || i;
    end loop;
    insert into cursos (slug, titulo, resumo, descricao, formato, criador_id, preco)
    values (s, trim(p_titulo), coalesce(trim(p_resumo), ''), coalesce(p_descricao, ''), p_formato, me, p_preco)
    returning id into novo;
    return novo;
  end if;
  update cursos set titulo = trim(p_titulo), resumo = coalesce(trim(p_resumo), ''), descricao = coalesce(p_descricao, ''),
                    formato = p_formato, preco = p_preco, updated_at = now()
   where id = p_id and criador_id = me and status in ('rascunho', 'em_revisao');
  if not found then raise exception 'Curso não encontrado ou já publicado (peça à equipe para mudar).' using errcode = '22023'; end if;
  return p_id;
end;
$$;

/** Cria ou edita uma aula de um curso seu (rascunho ou em revisão). */
create or replace function criador_salvar_aula(p_curso uuid, p_id uuid, p_posicao int, p_titulo text, p_descricao text,
                                               p_youtube_id text, p_duracao_min int, p_aberta boolean)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  novo uuid;
begin
  if not exists (select 1 from cursos where id = p_curso and criador_id = auth.uid() and status in ('rascunho', 'em_revisao')) then
    raise exception 'Curso não encontrado ou já publicado.' using errcode = '22023';
  end if;
  if p_id is null then
    insert into curso_aulas (curso_id, posicao, titulo, descricao, youtube_id, duracao_min, aberta)
    values (p_curso, coalesce(p_posicao, 1), trim(p_titulo), coalesce(p_descricao, ''), nullif(trim(coalesce(p_youtube_id, '')), ''), p_duracao_min, coalesce(p_aberta, false))
    returning id into novo;
    return novo;
  end if;
  update curso_aulas set posicao = coalesce(p_posicao, posicao), titulo = trim(p_titulo), descricao = coalesce(p_descricao, ''),
                         youtube_id = nullif(trim(coalesce(p_youtube_id, '')), ''), duracao_min = p_duracao_min, aberta = coalesce(p_aberta, false)
   where id = p_id and curso_id = p_curso;
  return p_id;
end;
$$;

create or replace function criador_apagar_aula(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from curso_aulas a using cursos c
   where a.id = p_id and c.id = a.curso_id and c.criador_id = auth.uid() and c.status in ('rascunho', 'em_revisao');
end;
$$;

/** Manda o curso para a equipe revisar. */
create or replace function criador_enviar_revisao(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from curso_aulas a join cursos c on c.id = a.curso_id where c.id = p_id and c.criador_id = auth.uid()) = 0 then
    raise exception 'Cadastre ao menos uma aula antes de enviar.' using errcode = '22023';
  end if;
  update cursos set status = 'em_revisao', updated_at = now() where id = p_id and criador_id = auth.uid() and status = 'rascunho';
  if not found then raise exception 'Curso não encontrado ou já enviado.' using errcode = '22023'; end if;
end;
$$;

-- =====================================================================
-- Funções da equipe
-- =====================================================================

/** Aba Cursos: candidaturas, cursos, vendas e saldos dos criadores. Papel escada (e fundador). */
create or replace function staff_cursos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['escada']);
  return jsonb_build_object(
    'candidaturas', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select id, nome, email, formato, area, proposta, links, status, nota_equipe, created_at, profile_id
          from candidaturas_criador order by created_at desc limit 200) x), '[]'::jsonb),
    'cursos', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'titulo', c.titulo, 'status', c.status,
        'preco', c.preco, 'formato', c.formato, 'percentual_criador', c.percentual_criador, 'nota_equipe', c.nota_equipe,
        'criador', coalesce(cr.nome_publico, 'Ágora (curso da casa)'),
        'aulas', (select count(*) from curso_aulas a where a.curso_id = c.id),
        'vendas', (select count(*) from compras_curso k where k.curso_id = c.id and k.status = 'paga'),
        'receita', (select coalesce(sum(valor), 0) from compras_curso k where k.curso_id = c.id and k.status = 'paga'))
        order by c.updated_at desc)
      from cursos c left join criadores cr on cr.profile_id = c.criador_id), '[]'::jsonb),
    'criadores', coalesce((select jsonb_agg(jsonb_build_object('profile_id', cr.profile_id, 'nome', cr.nome_publico,
        'membro_comunidade', cr.membro_comunidade, 'ativo', cr.ativo,
        'saldo', (select coalesce(sum(valor), 0) from lancamentos_criador l where l.criador_id = cr.profile_id)) order by cr.nome_publico)
      from criadores cr), '[]'::jsonb),
    'vendas', coalesce((select jsonb_agg(jsonb_build_object('curso', c.titulo, 'canal', k.canal, 'valor', k.valor,
        'valor_criador', k.valor_criador, 'status', k.status, 'em', coalesce(k.paga_em, k.created_at)) order by k.created_at desc)
      from (select * from compras_curso order by created_at desc limit 100) k join cursos c on c.id = k.curso_id), '[]'::jsonb));
end;
$$;

/** Responde uma candidatura. Aprovada: a conta do mesmo e-mail vira criadora. */
create or replace function staff_candidatura(p_id uuid, p_status text, p_nota text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c candidaturas_criador;
  perfil uuid;
begin
  perform require_role(array['escada']);
  if p_status not in ('nova', 'em_conversa', 'aprovada', 'recusada') then raise exception 'Situação inválida.' using errcode = '22023'; end if;
  select * into c from candidaturas_criador where id = p_id for update;
  if c.id is null then raise exception 'Candidatura não encontrada.' using errcode = '22023'; end if;
  perfil := coalesce(c.profile_id, (select id from auth.users where lower(email) = c.email limit 1));
  if p_status = 'aprovada' then
    if perfil is null then
      raise exception 'Essa pessoa ainda não tem conta com o e-mail %. Peça que crie a conta e aprove de novo.', c.email using errcode = '22023';
    end if;
    insert into criadores (profile_id, nome_publico) values (perfil, c.nome)
    on conflict (profile_id) do update set ativo = true;
    perform queue_email(perfil, 'Sua proposta de curso foi aprovada',
      format(E'Olá, %s.\n\nA equipe aprovou sua proposta de %s. Seu espaço de criação já está aberto: cadastre o curso, as aulas e mande para revisão.\n\nhttps://novaagora.org/criador.html\n\nÁgora',
             split_part(c.nome, ' ', 1), c.formato), 'criador-aprovado');
  end if;
  update candidaturas_criador set status = p_status, nota_equipe = coalesce(p_nota, nota_equipe), profile_id = coalesce(profile_id, perfil)
   where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

/** Muda a situação de um curso (publicar, voltar para rascunho, arquivar) e o percentual combinado. */
create or replace function staff_curso(p_id uuid, p_status text, p_percentual numeric default null, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  c cursos;
begin
  perform require_role(array['escada']);
  if p_status not in ('rascunho', 'em_revisao', 'publicado', 'arquivado') then raise exception 'Situação inválida.' using errcode = '22023'; end if;
  select * into c from cursos where id = p_id for update;
  if c.id is null then raise exception 'Curso não encontrado.' using errcode = '22023'; end if;
  if p_status = 'publicado' and c.status <> 'publicado' then
    if not exists (select 1 from curso_aulas where curso_id = p_id) then
      raise exception 'O curso não tem aulas.' using errcode = '22023';
    end if;
    update cursos set publicado_em = coalesce(publicado_em, now()),
                      ordem_criador = coalesce(ordem_criador, case when criador_id is null then null else
                        (select count(*) + 1 from cursos o where o.criador_id = c.criador_id and o.ordem_criador is not null) end)
     where id = p_id;
    if c.criador_id is not null then
      perform queue_email(c.criador_id, 'Seu curso foi publicado',
        format(E'"%s" está na vitrine da Ágora.\n\nO link para divulgar (as vendas por ele rendem 85%% para você):\nhttps://novaagora.org/curso.html?c=%s&ref=criador\n\nÁgora', c.titulo, c.slug),
        'curso-publicado');
    end if;
  end if;
  update cursos set status = p_status, percentual_criador = p_percentual, nota_equipe = coalesce(p_nota, nota_equipe), updated_at = now()
   where id = p_id;
end;
$$;

/** Curso da casa (sem criador), criado pela equipe. Devolve o id; as aulas entram por staff_salvar_aula. */
create or replace function staff_novo_curso(p_titulo text, p_slug text, p_preco numeric, p_formato text, p_resumo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  novo uuid;
begin
  perform require_role(array['escada']);
  insert into cursos (slug, titulo, resumo, formato, preco, percentual_criador)
  values (lower(trim(p_slug)), trim(p_titulo), coalesce(trim(p_resumo), ''), p_formato, p_preco, 0)
  returning id into novo;
  return novo;
end;
$$;

create or replace function staff_salvar_aula(p_curso uuid, p_id uuid, p_posicao int, p_titulo text, p_youtube_id text, p_duracao_min int, p_aberta boolean)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  novo uuid;
begin
  perform require_role(array['escada']);
  if p_id is null then
    insert into curso_aulas (curso_id, posicao, titulo, youtube_id, duracao_min, aberta)
    values (p_curso, coalesce(p_posicao, 1), trim(p_titulo), nullif(trim(coalesce(p_youtube_id, '')), ''), p_duracao_min, coalesce(p_aberta, false))
    returning id into novo;
    return novo;
  end if;
  update curso_aulas set posicao = coalesce(p_posicao, posicao), titulo = trim(p_titulo),
                         youtube_id = nullif(trim(coalesce(p_youtube_id, '')), ''), duracao_min = p_duracao_min, aberta = coalesce(p_aberta, false)
   where id = p_id and curso_id = p_curso;
  return p_id;
end;
$$;

/** Registra um repasse feito por fora (Pix, transferência) ou um ajuste. Só o fundador. */
create or replace function staff_lancamento_criador(p_criador uuid, p_tipo text, p_valor numeric, p_nota text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array[]::text[]);
  if p_tipo not in ('repasse', 'ajuste') then raise exception 'Tipo inválido.' using errcode = '22023'; end if;
  if p_valor is null or p_valor = 0 then raise exception 'Informe o valor.' using errcode = '22023'; end if;
  if length(trim(coalesce(p_nota, ''))) < 3 then raise exception 'Descreva o lançamento (data, forma).' using errcode = '22023'; end if;
  insert into lancamentos_criador (criador_id, tipo, valor, nota, criado_por)
  values (p_criador, p_tipo, case when p_tipo = 'repasse' then -abs(p_valor) else p_valor end, left(trim(p_nota), 500), auth.uid());
end;
$$;

/** Dá um curso de cortesia a uma conta (sem divisão). */
create or replace function staff_conceder_curso(p_curso uuid, p_profile uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['escada']);
  insert into compras_curso (curso_id, profile_id, canal, preco_cheio, desconto_pct, valor, status, paga_em)
  select id, p_profile, 'cortesia', preco, 100, 0, 'paga', now() from cursos where id = p_curso
  on conflict do nothing;
end;
$$;

/** Aba Níveis: VIPs (com as tutorias do mês), pedidos de remarcar, rodas e devolutivas pendentes. */
create or replace function staff_niveis() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  mes timestamptz := date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  perform require_role(array['acolhimento', 'escada']);
  return jsonb_build_object(
    'vips', coalesce((select jsonb_agg(jsonb_build_object('profile_id', m.profile_id, 'nome', m.name, 'email', m.email,
        'desde', m.joined_at, 'paid_until', m.paid_until,
        'marcadas_mes', (select count(*) from tutorias t where t.aluno = m.profile_id and t.inicio >= mes and t.status <> 'cancelada'),
        'proxima', (select min(inicio) from tutorias t where t.aluno = m.profile_id and t.status = 'marcada' and t.inicio > now())) order by m.name)
      from members m where m.status = 'ativo' and m.plan = 'vip' and m.profile_id is not null), '[]'::jsonb),
    'tutorias', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'aluno', a.name, 'aluno_id', t.aluno,
        'tutor', coalesce(nullif(p.nickname, ''), p.name), 'tutor_id', t.tutor, 'inicio', t.inicio, 'link', t.link, 'status', t.status,
        'pedido_remarcar', t.pedido_remarcar, 'nota_equipe', t.nota_equipe) order by t.inicio)
      from tutorias t join profiles a on a.id = t.aluno left join profiles p on p.id = t.tutor
     where t.inicio > now() - interval '35 days'), '[]'::jsonb),
    'equipe', coalesce((select jsonb_agg(distinct jsonb_build_object('id', p.id, 'nome', coalesce(nullif(p.nickname, ''), p.name)))
      from staff_roles s join profiles p on p.id = s.profile_id), '[]'::jsonb),
    'rodas', coalesce((select jsonb_agg(to_jsonb(r) order by r.inicio) from rodas_circulo r where r.inicio > now() - interval '7 days'), '[]'::jsonb),
    'circulo', (select count(*) from members where status = 'ativo' and plan in ('circulo', 'circulo_anual', 'vip')),
    'devolutivas', coalesce((select jsonb_agg(jsonb_build_object('monografia_id', mm.id, 'nome', pr.name, 'grau', mm.grade_level,
        'titulo', mm.title, 'status', mm.status, 'enviada', mm.submitted_at, 'feita', d.monografia_id is not null) order by mm.submitted_at desc)
      from member_monographs mm join profiles pr on pr.id = mm.profile_id
      left join devolutivas_equipe d on d.monografia_id = mm.id
     where mm.status <> 'rascunho' and nivel_assinatura(mm.profile_id) in ('circulo', 'vip')
       and not exists (select 1 from staff_roles s where s.profile_id = mm.profile_id)), '[]'::jsonb));
end;
$$;

/** Marca as tutorias semanais de um VIP: a primeira data e mais (p_semanas - 1), uma por semana. */
create or replace function staff_marcar_tutorias(p_aluno uuid, p_tutor uuid, p_primeira timestamptz, p_semanas int, p_link text) returns int
language plpgsql security definer set search_path = public as $$
declare
  i int;
begin
  perform require_role(array['acolhimento', 'escada']);
  if p_semanas not between 1 and 8 then raise exception 'De 1 a 8 semanas.' using errcode = '22023'; end if;
  if not exists (select 1 from staff_roles where profile_id = p_tutor) then raise exception 'O tutor precisa ser da equipe.' using errcode = '22023'; end if;
  for i in 0 .. p_semanas - 1 loop
    insert into tutorias (aluno, tutor, inicio, link) values (p_aluno, p_tutor, p_primeira + make_interval(weeks => i), nullif(trim(coalesce(p_link, '')), ''));
  end loop;
  perform queue_email(p_aluno, 'Suas tutorias foram marcadas',
    format(E'As próximas %s tutorias individuais estão marcadas, a primeira em %s (horário de Brasília).\n\nOs horários e o link ficam no seu portal: https://novaagora.org/beneficios.html\n\nÁgora',
           p_semanas, to_char(p_primeira at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI')), 'tutoria');
  return p_semanas;
end;
$$;

create or replace function staff_tutoria(p_id uuid, p_status text, p_inicio timestamptz default null, p_link text default null, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['acolhimento', 'escada']);
  if p_status not in ('marcada', 'realizada', 'faltou', 'cancelada') then raise exception 'Situação inválida.' using errcode = '22023'; end if;
  update tutorias set status = p_status, inicio = coalesce(p_inicio, inicio), link = coalesce(nullif(trim(coalesce(p_link, '')), ''), link),
                      nota_equipe = coalesce(p_nota, nota_equipe),
                      pedido_remarcar = case when p_inicio is not null then null else pedido_remarcar end, updated_at = now()
   where id = p_id;
end;
$$;

create or replace function staff_salvar_roda(p_id uuid, p_inicio timestamptz, p_tema text, p_link text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  novo uuid;
begin
  perform require_role(array['acolhimento', 'escada']);
  if p_id is null then
    insert into rodas_circulo (inicio, tema, link, criado_por) values (p_inicio, trim(p_tema), nullif(trim(coalesce(p_link, '')), ''), auth.uid())
    returning id into novo;
    return novo;
  end if;
  update rodas_circulo set inicio = p_inicio, tema = trim(p_tema), link = nullif(trim(coalesce(p_link, '')), '') where id = p_id;
  return p_id;
end;
$$;

create or replace function staff_apagar_roda(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['acolhimento', 'escada']);
  delete from rodas_circulo where id = p_id;
end;
$$;

/** Devolutiva escrita da equipe numa monografia (Círculo e VIP). */
create or replace function staff_devolutiva(p_monografia uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['escada']);
  return (select jsonb_build_object('titulo', m.title, 'corpo', m.body, 'grau', m.grade_level, 'arquivo', m.file_path,
                   'texto', d.texto)
            from member_monographs m left join devolutivas_equipe d on d.monografia_id = m.id where m.id = p_monografia);
end;
$$;

create or replace function staff_salvar_devolutiva(p_monografia uuid, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare
  dono uuid;
begin
  perform require_role(array['escada']);
  select profile_id into dono from member_monographs where id = p_monografia;
  if dono is null then raise exception 'Monografia não encontrada.' using errcode = '22023'; end if;
  insert into devolutivas_equipe (monografia_id, autor, texto) values (p_monografia, auth.uid(), trim(p_texto))
  on conflict (monografia_id) do update set texto = excluded.texto, autor = excluded.autor, updated_at = now();
  perform queue_email(dono, 'A devolutiva da sua monografia chegou',
    E'A equipe escreveu uma devolutiva da sua monografia. Ela está no seu portal:\nhttps://novaagora.org/beneficios.html\n\nÁgora', 'devolutiva');
end;
$$;

/** Aba Captação: indicações a aplicar, presentes, e-mails das fontes e o funil por evento. Só o fundador. */
create or replace function staff_captacao(p_dias int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array[]::text[]);
  return jsonb_build_object(
    'indicacoes', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'padrinho', pa.name, 'padrinho_email', ma.email,
        'afilhado', af.name, 'status', r.status, 'nota', r.nota, 'em', r.created_at) order by r.created_at desc)
      from recompensas_indicacao r join profiles pa on pa.id = r.padrinho join profiles af on af.id = r.afilhado
      left join members ma on ma.profile_id = r.padrinho), '[]'::jsonb),
    'presentes', coalesce((select jsonb_agg(jsonb_build_object('comprador', p.name, 'meses', g.meses, 'plano', g.plano, 'valor', g.valor,
        'status', g.status, 'codigo', g.codigo, 'em', g.created_at) order by g.created_at desc)
      from (select * from presentes order by created_at desc limit 100) g join profiles p on p.id = g.comprador), '[]'::jsonb),
    'leads', jsonb_build_object(
      'total', (select count(*) from leads where descadastrado_em is null),
      'descadastrados', (select count(*) from leads where descadastrado_em is not null),
      'ultimos_30', (select count(*) from leads where created_at > now() - interval '30 days'),
      'por_origem', coalesce((select jsonb_object_agg(origem, n) from (select origem, count(*) n from leads where descadastrado_em is null group by 1) x), '{}'::jsonb),
      'pdf_configurado', exists (select 1 from settings where key = 'fontes_grau1_url' and coalesce(value, '') <> '')),
    'funil', coalesce((select jsonb_agg(jsonb_build_object('evento', evento, 'origem', origem, 'total', n) order by evento, n desc)
      from (select evento, origem, sum(total) n from eventos_funil where dia > today_br() - p_dias group by 1, 2) x), '[]'::jsonb));
end;
$$;

create or replace function staff_indicacao(p_id uuid, p_status text, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array[]::text[]);
  if p_status not in ('a_aplicar', 'aplicada', 'descartada') then raise exception 'Situação inválida.' using errcode = '22023'; end if;
  update recompensas_indicacao set status = p_status, nota = coalesce(p_nota, nota),
         aplicada_em = case when p_status = 'aplicada' then now() end where id = p_id;
end;
$$;

-- =====================================================================
-- Funções das Edge Functions (só service_role)
-- =====================================================================

/** Abre a compra de um curso: calcula o preço da pessoa e grava a compra pendente. */
create or replace function iniciar_compra_curso(p_profile uuid, p_slug text, p_canal text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c cursos;
  pct int := desconto_cursos(nivel_assinatura(p_profile));
  valor numeric;
  id_compra uuid;
begin
  select * into c from cursos where slug = lower(trim(p_slug)) and status = 'publicado';
  if c.id is null then raise exception 'Curso não encontrado.' using errcode = '22023'; end if;
  if exists (select 1 from compras_curso where curso_id = c.id and profile_id = p_profile and status = 'paga') then
    raise exception 'Você já tem este curso.' using errcode = '23505';
  end if;
  valor := round(c.preco * (100 - pct) / 100.0, 2);
  -- Tentativas anteriores que não foram pagas: canceladas (o Asaas deixa a cobrança vencer).
  update compras_curso set status = 'cancelada' where curso_id = c.id and profile_id = p_profile and status = 'pendente';
  insert into compras_curso (curso_id, profile_id, canal, preco_cheio, desconto_pct, valor)
  values (c.id, p_profile, case when p_canal = 'link_criador' and c.criador_id is not null then 'link_criador' else 'vitrine' end, c.preco, pct, valor)
  returning id into id_compra;
  return jsonb_build_object('compra', id_compra, 'valor', valor, 'titulo', c.titulo);
end;
$$;

/** Pagamento confirmado: marca a compra e lança a parte de quem criou. Idempotente. */
create or replace function confirmar_compra_curso(p_compra uuid, p_payment text) returns void
language plpgsql security definer set search_path = public as $$
declare
  k compras_curso;
  c cursos;
  cr criadores;
  pct numeric;
begin
  select * into k from compras_curso where id = p_compra for update;
  if k.id is null or k.status = 'paga' then return; end if;
  select * into c from cursos where id = k.curso_id;
  select * into cr from criadores where profile_id = c.criador_id;
  pct := case
    when c.percentual_criador is not null then c.percentual_criador
    when c.criador_id is null then 0
    when k.canal = 'link_criador' then 85
    when cr.membro_comunidade and coalesce(c.ordem_criador, 1) <= 3 then 60
    else 70 end;
  update compras_curso set status = 'paga', paga_em = now(), asaas_payment_id = coalesce(asaas_payment_id, p_payment),
                           percentual_criador = pct, valor_criador = round(k.valor * pct / 100.0, 2)
   where id = k.id;
  if c.criador_id is not null and pct > 0 then
    insert into lancamentos_criador (criador_id, compra_id, tipo, valor, nota)
    values (c.criador_id, k.id, 'venda', round(k.valor * pct / 100.0, 2), format('%s%% de %s', pct, k.valor));
  end if;
end;
$$;

/** Estorno: a compra sai e a parte de quem criou volta. */
create or replace function estornar_compra_curso(p_compra uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  k compras_curso;
  c cursos;
begin
  select * into k from compras_curso where id = p_compra for update;
  if k.id is null or k.status <> 'paga' then return; end if;
  select * into c from cursos where id = k.curso_id;
  update compras_curso set status = 'estornada', estornada_em = now() where id = k.id;
  if c.criador_id is not null and k.valor_criador > 0 then
    insert into lancamentos_criador (criador_id, compra_id, tipo, valor, nota)
    values (c.criador_id, k.id, 'estorno', -k.valor_criador, 'Estorno da compra');
  end if;
end;
$$;

/** Abre a compra de um presente (preço vem da Edge Function, a partir de PLANS). */
create or replace function iniciar_presente(p_profile uuid, p_plano text, p_meses int, p_valor numeric, p_para text, p_mensagem text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  novo uuid;
begin
  if not ((p_plano = 'mensal' and p_meses in (1, 3, 6)) or (p_plano = 'anual' and p_meses = 12)) then
    raise exception 'Escolha o presente.' using errcode = '22023';
  end if;
  insert into presentes (comprador, plano, meses, valor, para_nome, mensagem)
  values (p_profile, p_plano, p_meses, p_valor, nullif(left(trim(coalesce(p_para, '')), 120), ''), nullif(left(trim(coalesce(p_mensagem, '')), 600), ''))
  returning id into novo;
  return novo;
end;
$$;

/** Presente pago: gera o código e manda para quem comprou. Idempotente. */
create or replace function confirmar_presente(p_id uuid, p_payment text) returns void
language plpgsql security definer set search_path = public as $$
declare
  g presentes;
  cod text;
begin
  select * into g from presentes where id = p_id for update;
  if g.id is null or g.status <> 'pendente' then return; end if;
  loop
    cod := 'PRESENTE-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when length(cod) = 17 and not exists (select 1 from presentes where codigo = cod);
  end loop;
  update presentes set status = 'pago', codigo = cod, pago_em = now(), asaas_payment_id = coalesce(asaas_payment_id, p_payment) where id = g.id;
  perform queue_email(g.comprador, 'Seu presente da Ágora está pronto',
    format(E'O pagamento chegou. O código do presente é:\n\n%s\n\nQuem recebe cria a conta (ou entra nela) e resgata em https://novaagora.org/presente.html, com %s de assinatura.\n\nÁgora',
           cod, case when g.meses = 12 then '1 ano' when g.meses = 1 then '1 mês' else g.meses || ' meses' end), 'presente');
end;
$$;

create or replace function estornar_presente(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- Um presente já resgatado continua valendo até o fim (o estorno é tratado à parte pela equipe).
  update presentes set status = 'estornado' where id = p_id and status = 'pago';
end;
$$;

-- =====================================================================
-- 6. Indicação: a primeira assinatura paga de quem entrou por convite
-- =====================================================================

create or replace function on_member_paid_indicacao() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  padrinho uuid;
begin
  if new.status <> 'ativo' or new.profile_id is null or new.price <= 0 or new.payment_method not in ('pix', 'cartao') then return null; end if;
  if tg_op = 'UPDATE' and old.status = 'ativo' then return null; end if;
  select member_a into padrinho from relationships where kind = 'padrinho' and member_b = new.profile_id order by started_at limit 1;
  if padrinho is null then return null; end if;
  insert into recompensas_indicacao (padrinho, afilhado) values (padrinho, new.profile_id) on conflict (afilhado) do nothing;
  if found then
    perform queue_email(padrinho, 'Você ganhou um mês na Ágora',
      E'Alguém que entrou pelo seu convite assinou. Como agradecimento, o seu próximo mês fica por nossa conta: a equipe aplica o desconto na próxima cobrança.\n\nÁgora',
      'indicacao');
  end if;
  return null;
end;
$$;

create trigger members_indicacao after insert or update of status on members
  for each row execute function on_member_paid_indicacao();

-- =====================================================================
-- 7 e 8. E-mails: sequência das fontes do Grau I e aviso de renovação anual
-- =====================================================================

/**
 * Sequência de quem pediu as fontes do Grau I: e-mail 1 (as fontes) na hora, 2 três dias depois,
 * 3 sete dias depois. Só sai depois que a equipe cadastrar o link do PDF (settings fontes_grau1_url).
 */
create or replace function enviar_sequencia_leads() returns int
language plpgsql security definer set search_path = public as $$
declare
  pdf text := (select nullif(value, '') from settings where key = 'fontes_grau1_url');
  vagas int := greatest(0, least(60, emails_disponiveis() - 100));
  r record;
  n int := 0;
  sair text;
  assunto text;
  corpo text;
begin
  if pdf is null or vagas <= 0 then return 0; end if;
  for r in
    select * from leads l
     where l.descadastrado_em is null
       and ((l.etapa = 0)
         or (l.etapa = 1 and l.ultimo_envio < now() - interval '3 days')
         or (l.etapa = 2 and l.ultimo_envio < now() - interval '4 days'))
       and not exists (select 1 from auth.users u where lower(u.email) = l.email and l.etapa > 0)
     order by l.created_at limit vagas
  loop
    sair := format('https://novaagora.org/sair.html?t=%s', r.token);
    if r.etapa = 0 then
      assunto := 'As fontes do Grau I';
      corpo := format(E'Olá.\n\nAqui estão as fontes do Grau I, comentadas pela equipe da Ágora:\n%s\n\nSão os textos com que a escada começa, lidos direto na fonte.\n\n'
                      'Para não receber mais e-mails como este: %s\n\nÁgora', pdf, sair);
    elsif r.etapa = 1 then
      assunto := 'Como a Ágora estuda';
      corpo := format(E'Olá.\n\nA Ágora é uma escola livre de filosofia, religiões e esoterismo. O percurso tem o Grau 0, a porta, e oito graus, subidos de lua cheia em lua cheia. '
                      'Cada leitura tem referência pública, que qualquer pessoa pode conferir, e cada grau termina com uma monografia.\n\n'
                      'Como é a escada: https://novaagora.org/#como-estudamos\n\nPara não receber mais e-mails como este: %s\n\nÁgora', sair);
    else
      assunto := 'A porta está aberta';
      corpo := format(E'Olá.\n\nOs graus 0 e I são gratuitos: a conta dá o ofício diário (uma leitura, uma prática e uma linha no diário) e as leituras indicadas do grau. '
                      'A próxima Porta de Prata, na lua cheia, acolhe quem chega.\n\nCriar a conta: https://novaagora.org/entrar.html?origem=fontes#cadastro\n\n'
                      'Para não receber mais e-mails como este: %s\n\nÁgora', sair);
    end if;
    insert into email_outbox (profile_id, to_email, subject, body, kind) values (null, r.email, assunto, corpo, 'fontes:' || (r.etapa + 1));
    update leads set etapa = etapa + 1, ultimo_envio = now() where email = r.email;
    n := n + 1;
  end loop;
  -- Quem já criou conta não recebe os convites seguintes.
  update leads l set etapa = 3 where l.etapa between 1 and 2 and exists (select 1 from auth.users u where lower(u.email) = l.email);
  return n;
end;
$$;

/** Aviso, 7 dias antes, de que o plano anual (com ou sem livro, Círculo anual) renova. */
create or replace function avisar_renovacao_anual() returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select m.id, m.profile_id, m.email, m.name, m.paid_until, m.price
      from members m
     where m.status = 'ativo' and m.plan in ('anual', 'anual_livro', 'circulo_anual') and m.payment_method in ('pix', 'cartao')
       and m.paid_until = today_br() + 7
       and not exists (select 1 from email_outbox e where e.kind = format('renovacao:%s:%s', m.id, m.paid_until))
  loop
    insert into email_outbox (profile_id, to_email, subject, body, kind)
    values (r.profile_id, r.email, 'Sua assinatura anual renova em 7 dias',
      format(E'Olá, %s.\n\nSua assinatura anual da Ágora renova em %s, no mesmo valor de hoje (R$ %s), pela forma de pagamento que você escolheu.\n\n'
             'Se quiser trocar de plano, pausar ou cancelar, é na sua conta: https://novaagora.org/perfil.html#conta\n\nÁgora',
             coalesce(nullif(split_part(trim(r.name), ' ', 1), ''), 'tudo bem'), to_char(r.paid_until, 'DD/MM/YYYY'), replace(to_char(r.price, 'FM999990.00'), '.', ',')),
      format('renovacao:%s:%s', r.id, r.paid_until));
    n := n + 1;
  end loop;
  return n;
end;
$$;

select cron.schedule('agora-fontes', '40 * * * *', 'select public.enviar_sequencia_leads()');
select cron.schedule('agora-renovacao', '0 13 * * *', 'select public.avisar_renovacao_anual()');

-- =====================================================================
-- 9. Cancelamento pela própria pessoa
-- =====================================================================

alter table members add column cancelamento_pedido_em timestamptz;

create or replace function daily_check_members() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  update members set status = 'pausado', updated_at = now()
   where status = 'ativo' and pausa_ate is not null and paid_until < today_br() and pausa_ate > paid_until;

  -- Quem cancelou: o acesso acaba no fim do período pago.
  with fim as (
    update members set status = 'cancelado', updated_at = now()
     where status = 'ativo' and cancelamento_pedido_em is not null and paid_until < today_br()
    returning id
  )
  insert into removal_queue (member_id, reason) select id, 'cancelado' from fim;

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

-- =====================================================================
-- Privilégios
-- =====================================================================

revoke execute on function
  nivel_assinatura(uuid), desconto_cursos(text), registrar_evento(text, text), pedir_fontes(text, boolean, text),
  descadastrar_lead(uuid), vitrine_cursos(), curso_publico(text), candidatar_criador(text, text, text, text, text, text),
  meu_nivel(), resgatar_curso_com_credito(text), meus_cursos(), minhas_tutorias(), pedir_remarcar_tutoria(uuid, text),
  rodas_do_circulo(), minhas_devolutivas(), meus_presentes(), resgatar_presente(text, text),
  meu_painel_criador(), criador_salvar_curso(uuid, text, text, text, text, numeric),
  criador_salvar_aula(uuid, uuid, int, text, text, text, int, boolean), criador_apagar_aula(uuid), criador_enviar_revisao(uuid),
  staff_cursos(), staff_candidatura(uuid, text, text), staff_curso(uuid, text, numeric, text), staff_novo_curso(text, text, numeric, text, text),
  staff_salvar_aula(uuid, uuid, int, text, text, int, boolean), staff_lancamento_criador(uuid, text, numeric, text),
  staff_conceder_curso(uuid, uuid), staff_niveis(), staff_marcar_tutorias(uuid, uuid, timestamptz, int, text),
  staff_tutoria(uuid, text, timestamptz, text, text), staff_salvar_roda(uuid, timestamptz, text, text), staff_apagar_roda(uuid),
  staff_devolutiva(uuid), staff_salvar_devolutiva(uuid, text), staff_captacao(int), staff_indicacao(uuid, text, text),
  iniciar_compra_curso(uuid, text, text), confirmar_compra_curso(uuid, text), estornar_compra_curso(uuid),
  iniciar_presente(uuid, text, int, numeric, text, text), confirmar_presente(uuid, text), estornar_presente(uuid),
  on_member_paid_indicacao(), enviar_sequencia_leads(), avisar_renovacao_anual()
from public, anon, authenticated;

-- Abertas a todos (a home, a vitrine, a candidatura, as fontes e o descadastro).
grant execute on function registrar_evento(text, text), pedir_fontes(text, boolean, text),
  descadastrar_lead(uuid), vitrine_cursos(), curso_publico(text), candidatar_criador(text, text, text, text, text, text)
to anon, authenticated;

grant execute on function
  meu_nivel(), resgatar_curso_com_credito(text), meus_cursos(), minhas_tutorias(), pedir_remarcar_tutoria(uuid, text),
  rodas_do_circulo(), minhas_devolutivas(), meus_presentes(), resgatar_presente(text, text),
  meu_painel_criador(), criador_salvar_curso(uuid, text, text, text, text, numeric),
  criador_salvar_aula(uuid, uuid, int, text, text, text, int, boolean), criador_apagar_aula(uuid), criador_enviar_revisao(uuid),
  staff_cursos(), staff_candidatura(uuid, text, text), staff_curso(uuid, text, numeric, text), staff_novo_curso(text, text, numeric, text, text),
  staff_salvar_aula(uuid, uuid, int, text, text, int, boolean), staff_lancamento_criador(uuid, text, numeric, text),
  staff_conceder_curso(uuid, uuid), staff_niveis(), staff_marcar_tutorias(uuid, uuid, timestamptz, int, text),
  staff_tutoria(uuid, text, timestamptz, text, text), staff_salvar_roda(uuid, timestamptz, text, text), staff_apagar_roda(uuid),
  staff_devolutiva(uuid), staff_salvar_devolutiva(uuid, text), staff_captacao(int), staff_indicacao(uuid, text, text)
to authenticated;

grant execute on function iniciar_compra_curso(uuid, text, text), confirmar_compra_curso(uuid, text), estornar_compra_curso(uuid),
  iniciar_presente(uuid, text, int, numeric, text, text), confirmar_presente(uuid, text), estornar_presente(uuid),
  nivel_assinatura(uuid)
to service_role;

commit;
