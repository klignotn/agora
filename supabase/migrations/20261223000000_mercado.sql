-- Mercado da Ágora: bancas (lojas de quem vende), anúncios, pedidos, avaliações e o dinheiro.
-- Quem compra não precisa de conta: o pedido abre por um código longo que vai no e-mail.
-- O navegador não lê nem escreve nestas tabelas: tudo passa pelas funções de
-- 20261223000100_mercado_funcoes.sql. O dinheiro entra na conta da Ágora no Asaas, fica guardado até
-- a pessoa receber e vai para a banca por Pix (Edge Function mercado).

-- ---------- Papel da equipe: quem confere bancas, anúncios e problemas ----------
alter table staff_roles drop constraint if exists staff_roles_role_check;
alter table staff_roles add constraint staff_roles_role_check
  check (role in ('fundador', 'acolhimento', 'escada', 'ritos', 'membros', 'mercado'));
-- O perfil mostra a área de quem é da equipe (sync_staff_flag preenche a partir do papel).
alter table profiles drop constraint if exists profiles_staff_area_check;
alter table profiles add constraint profiles_staff_area_check
  check (staff_area in ('Acolhimento', 'Escada', 'Ritos', 'Membros', 'Mercado'));

-- ---------- Peças pequenas ----------

/** Minúsculas e sem acento, para busca e comparação. */
create function mercado_sem(p text) returns text
language sql immutable parallel safe as $$
  select translate(lower(coalesce(p, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn');
$$;

/** 'cpf', 'cnpj' ou null se os dígitos verificadores não batem. Aceita o CNPJ com letras (2026). */
create function documento_valido(p text) returns text
language plpgsql immutable as $$
declare
  d text := upper(regexp_replace(coalesce(p, ''), '[^0-9A-Za-z]', '', 'g'));
  soma int;
  r int;
begin
  if d ~ '^\d{11}$' and d !~ '^(\d)\1{10}$' then
    for k in 9..10 loop
      soma := 0;
      for i in 1..k loop soma := soma + substr(d, i, 1)::int * (k + 2 - i); end loop;
      r := (soma * 10) % 11 % 10;
      if r <> substr(d, k + 1, 1)::int then return null; end if;
    end loop;
    return 'cpf';
  elsif d ~ '^[0-9A-Z]{12}\d{2}$' and d !~ '^(.)\1{13}$' then
    for k in 12..13 loop
      soma := 0;
      for i in 1..k loop soma := soma + (ascii(substr(d, i, 1)) - 48) * (2 + (k - i) % 8); end loop;
      r := 11 - soma % 11;
      if r >= 10 then r := 0; end if;
      if r <> substr(d, k + 1, 1)::int then return null; end if;
    end loop;
    return 'cnpj';
  end if;
  return null;
end;
$$;

/** Telefone, e-mail, link ou rede social no texto: a conversa fica na Ágora, que protege os dois lados. */
create function mercado_contato(p text) returns boolean
language sql immutable as $$
  select coalesce(p, '') ~* '(\(?\d{2}\)?[\s.-]?9?\s?\d{4}[\s.-]?\d{4})|([\w.+-]+@[\w-]+\.\w)|(https?://|www\.)|(wa\.me|t\.me/|whats\s?app|\mzap\M|instagram|telegram)|(^|\s)@\w{3,}';
$$;

/** O que a equipe olha primeiro num texto: promessas que o Mercado não aceita. Avisa; não decide. */
create function mercado_alertas(p text) returns text[]
language plpgsql immutable as $$
declare
  t text := mercado_sem(p);
  a text[] := '{}';
begin
  if t ~ '\m(cura|curar|curam|curativ\w*|cancer|depressao|ansiedade|doenca\w*|tratamento medico|emagrec\w*|diagnostico\w*)\M' then
    a := a || 'Fala de cura ou de doença'::text; end if;
  if t ~ '(garantid\w*|\mgaranto\M|100 ?%|resultado certo|infalivel|\mem (ate )?\d+ (horas?|dias?) (ele|ela|seu|voce)\M|funciona sempre)' then
    a := a || 'Promete resultado'::text; end if;
  if t ~ '(amarracao|trago (o |a )?(seu|sua|pessoa|amor)|traz (o |a )?(seu|sua|pessoa) (amad\w*|amor)|amor de volta|adocamento|dominacao amorosa)' then
    a := a || 'Promete trazer ou prender alguém'::text; end if;
  if t ~ '(vinganca|demanda contra|derrubar (o |a )?inimig\w*|separar casal|maldicao contra|prejudicar)' then
    a := a || 'Trabalho contra alguém'::text; end if;
  if t ~ '\m(sangue|animal vivo|sacrificio|osso humano|cranio|ayahuasca|dmt|cogumelo\w* magic\w*|cannabis|maconha|arma|municao)\M' then
    a := a || 'Item que não pode ser vendido'::text; end if;
  if t ~ '(numeros? da (sorte|loteria)|ganhar na loteria|dinheiro (rapido|facil)|enriquec\w*)' then
    a := a || 'Promete dinheiro'::text; end if;
  if mercado_contato(p) then a := a || 'Tem telefone, e-mail ou link'::text; end if;
  return a;
end;
$$;

/** A parte da Ágora em cada venda. O frete é todo de quem vende. */
create function mercado_comissao() returns numeric language sql immutable parallel safe as $$ select 0.20 $$;
-- A versão dos termos do vendedor (termos-do-vendedor.html) que vale para banca nova. Mudou o texto: mude aqui e em js/banca-formularios.js.
create function mercado_termos_versao() returns text language sql immutable parallel safe as $$ select '2026-12-22' $$;

create function mercado_codigo() returns text
language sql volatile as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;

-- ---------- Tabelas ----------

create table mercado_categorias (
  slug    text primary key check (slug ~ '^[a-z0-9-]{3,40}$'),
  nome    text not null,
  cor     text not null,
  arte    text not null unique,          -- desenho em img/mercado/<arte>.svg
  termos  text not null default '',      -- palavras próximas, para a busca
  titulo  text not null,                 -- título da página no Google
  resumo  text not null,                 -- a frase de abertura e a descrição no Google
  texto   jsonb not null default '[]',   -- [{"t": pergunta, "p": resposta}]
  ordem   int not null default 0
);

create table bancas (
  id            uuid primary key default gen_random_uuid(),
  dono          uuid unique references profiles (id) on delete set null,
  slug          text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  nome          text not null check (length(nome) between 2 and 80),
  oficio        text not null default '' check (length(oficio) <= 60),
  cidade        text not null default '' check (length(cidade) <= 80),
  uf            text not null default '' check (uf ~ '^([A-Z]{2})?$'),
  bio           text not null default '' check (length(bio) <= 1500),
  destaques     text[] not null default '{}' check (cardinality(destaques) <= 5),
  categoria     text not null references mercado_categorias (slug), -- o que mais oferece
  retrato       text not null references mercado_categorias (arte), -- o desenho do perfil e o da capa: nascem com o da
  capa          text not null references mercado_categorias (arte), -- categoria, e a pessoa troca quando quiser
  foto          text,                    -- caminho no bucket mercado; a foto da pessoa vence o desenho
  foto_capa     text,
  status        text not null default 'rascunho'
                check (status in ('rascunho', 'em_conferencia', 'ajuste', 'no_ar', 'pausada', 'suspensa', 'encerrada')),
  revisao       jsonb,                   -- mudanças de texto e foto à espera da equipe (a versão antiga segue no ar)
  nota_equipe   text,
  pausada_ate   date,
  intervalo_min int not null default 15 check (intervalo_min between 0 and 240),
  antecedencia_h int not null default 12 check (antecedencia_h between 1 and 336),
  sala_url      text check (sala_url is null or sala_url ~ '^https://\S{4,240}$'),
  nota          numeric(3,2),
  avaliacoes    int not null default 0,
  vendas        int not null default 0,
  no_prazo      int,                     -- % de entregas no prazo (a partir de 5)
  responde_min  int,                     -- tempo comum de resposta (a partir de 3)
  termos_versao text not null,           -- o aceite dos termos do vendedor, na criação da banca
  termos_em     timestamptz not null default now(),
  criada_em     timestamptz not null default now(),
  enviada_em    timestamptz,
  aprovada_em   timestamptz,
  aprovada_por  uuid references profiles (id) on delete set null
);

-- Só a própria pessoa e a equipe. Quem compra vê nome, documento e endereço no pedido (Decreto 7.962/2013).
create table bancas_privado (
  banca_id       uuid primary key references bancas (id) on delete cascade,
  nome_legal     text not null check (length(nome_legal) between 5 and 160),
  documento      text not null,
  tipo_documento text not null check (tipo_documento in ('cpf', 'cnpj')),
  nascimento     date,
  telefone       text,
  endereco       jsonb not null,         -- {cep, rua, numero, complemento, bairro, cidade, uf}
  links          text not null default '' check (length(links) <= 600),
  pix_tipo       text not null check (pix_tipo in ('CPF', 'CNPJ', 'EMAIL', 'PHONE', 'EVP')),
  pix_chave      text not null check (length(pix_chave) between 5 and 140),
  pix_conferido_em timestamptz,          -- mudou a chave: volta a null e o repasse espera a equipe
  atualizado_em  timestamptz not null default now()
);
create unique index bancas_privado_documento on bancas_privado (documento);

create table banca_horarios (
  id         uuid primary key default gen_random_uuid(),
  banca_id   uuid not null references bancas (id) on delete cascade,
  dia_semana int not null check (dia_semana between 0 and 6),   -- 0 = domingo
  inicio     time not null,
  fim        time not null,
  check (fim > inicio)
);
create index banca_horarios_banca on banca_horarios (banca_id);

create table banca_bloqueios (
  id       uuid primary key default gen_random_uuid(),
  banca_id uuid not null references bancas (id) on delete cascade,
  de       date not null,
  ate      date not null,
  check (ate >= de)
);
create index banca_bloqueios_banca on banca_bloqueios (banca_id);

create table anuncios (
  id           uuid primary key default gen_random_uuid(),
  banca_id     uuid not null references bancas (id) on delete cascade,
  slug         text not null unique check (slug ~ '^[a-z0-9-]{3,90}$'),
  tipo         text not null check (tipo in ('hora', 'mensagem', 'produto', 'arquivo')),
  categoria    text not null references mercado_categorias (slug),
  titulo       text not null check (length(titulo) between 5 and 80),
  resumo       text not null default '' check (length(resumo) <= 160),
  descricao    text not null default '' check (length(descricao) <= 4000),
  detalhe      text not null default '' check (length(detalhe) <= 60),   -- "60 min por vídeo", "Cera de abelha, 220 g"
  inclui       text[] not null default '{}' check (cardinality(inclui) <= 8),
  cuidado      text not null default '' check (length(cuidado) <= 300),
  pede         text not null default '' check (length(pede) <= 160),      -- o que a banca precisa saber de quem compra
  fotos        text[] not null default '{}' check (cardinality(fotos) <= 6),
  arquivo      text,                     -- caminho no bucket mercado-arquivos (tipo arquivo)
  arquivo_nome text,
  preco        numeric(10,2) not null check (preco between 20 and 20000),
  frete        numeric(10,2) not null default 0 check (frete between 0 and 2000),
  estoque      int check (estoque is null or estoque between 0 and 100000),
  duracao_min  int check (duracao_min is null or duracao_min between 15 and 480),
  vagas        int not null default 1 check (vagas between 1 and 200),    -- pessoas no mesmo horário (turma)
  datas        timestamptz[] not null default '{}' check (cardinality(datas) <= 40),   -- turma ou evento com data marcada; vazio = horários da semana
  prazo_dias   int not null default 3 check (prazo_dias between 0 and 90),
  status       text not null default 'rascunho'
               check (status in ('rascunho', 'em_conferencia', 'ajuste', 'no_ar', 'pausado', 'recusado', 'encerrado')),
  revisao      jsonb,
  revisao_em   timestamptz,
  alertas      text[] not null default '{}',
  nota_equipe  text,
  busca        text not null default '',
  nota         numeric(3,2),
  avaliacoes   int not null default 0,
  vendas       int not null default 0,
  pontos       numeric not null default 0,
  criado_em    timestamptz not null default now(),
  enviado_em   timestamptz,
  publicado_em timestamptz,
  atualizado_em timestamptz not null default now(),
  check (tipo <> 'hora' or duracao_min is not null),
  check (tipo <> 'produto' or estoque is not null)
);
create index anuncios_banca on anuncios (banca_id);
create index anuncios_no_ar on anuncios (categoria, pontos desc) where status = 'no_ar';

create sequence pedidos_numero_seq start 1001;
create table pedidos (
  id              uuid primary key default gen_random_uuid(),
  numero          int not null unique default nextval('pedidos_numero_seq'),
  codigo          text not null unique default mercado_codigo(),   -- abre o pedido sem conta
  anuncio_id      uuid references anuncios (id) on delete set null,
  banca_id        uuid not null references bancas (id),
  comprador       uuid references profiles (id) on delete set null,
  nome            text not null check (length(nome) between 3 and 120),
  email           text not null,
  whatsapp        text,
  tipo            text not null check (tipo in ('hora', 'mensagem', 'produto', 'arquivo')),
  titulo          text not null,
  quantidade      int not null default 1 check (quantidade between 1 and 20),
  preco           numeric(10,2) not null,      -- de uma unidade
  frete           numeric(10,2) not null default 0,
  total           numeric(10,2) not null,
  comissao        numeric(10,2) not null,      -- a parte da Ágora, antes das taxas do Asaas
  parte_banca     numeric(10,2) not null,      -- 80% do item mais o frete
  metodo          text not null check (metodo in ('pix', 'cartao')),
  inicio          timestamptz,
  fim             timestamptz,
  sala_url        text check (sala_url is null or sala_url ~ '^https://\S{4,240}$'),
  endereco        jsonb,
  respostas       text,                        -- apagadas 90 dias depois do fim (mercado_diario)
  recado          text,
  status          text not null default 'aguardando'
                  check (status in ('aguardando', 'pago', 'enviado', 'entregue', 'concluido', 'problema', 'cancelado', 'devolvido')),
  reserva_ate     timestamptz not null default now() + interval '30 minutes',
  prazo_em        timestamptz,                 -- até quando a banca promete entregar
  entregue_em     timestamptz,
  conclui_em      timestamptz,                 -- sem resposta de quem comprou, conclui sozinho
  transportadora  text,
  rastreio        text,
  baixado_em      timestamptz,
  asaas_customer_id text,
  asaas_payment_id  text,
  fatura_url      text,
  liquido         numeric(10,2),               -- o que o Asaas credita, já sem a taxa
  credito_em      date,                        -- quando o Asaas credita (cartão: 32 dias)
  devolvido       numeric(10,2) not null default 0,
  motivo          text,
  problema        jsonb,                       -- {motivo, texto, por, em, prazo}
  lembrete_24h    boolean not null default false,
  lembrete_1h     boolean not null default false,
  aviso_comprador timestamptz,
  aviso_banca     timestamptz,
  lido_comprador  timestamptz,
  lido_banca      timestamptz,
  criado_em       timestamptz not null default now(),
  pago_em         timestamptz,
  concluido_em    timestamptz,
  devolvido_em    timestamptz,
  estornar        boolean not null default false,   -- pagou depois de a reserva vencer: o servidor devolve
  devolvendo_em   timestamptz,                 -- devolução em andamento no Asaas: evita pedir duas vezes
  check (tipo <> 'hora' or (inicio is not null and fim is not null))
);
create index pedidos_banca on pedidos (banca_id, criado_em desc);
create index pedidos_comprador on pedidos (comprador) where comprador is not null;
create index pedidos_email on pedidos (lower(email));
create index pedidos_agenda on pedidos (banca_id, inicio) where inicio is not null;
create index pedidos_abertos on pedidos (status, conclui_em);

create table pedido_mensagens (
  id         bigint generated always as identity primary key,
  pedido_id  uuid not null references pedidos (id) on delete cascade,
  autor      text not null check (autor in ('comprador', 'banca', 'equipe', 'sistema')),
  texto      text not null default '' check (length(texto) <= 4000),
  arquivo    text,                       -- caminho no bucket mercado-arquivos
  arquivo_nome text,
  entrega    boolean not null default false,
  em         timestamptz not null default now(),
  check (texto <> '' or arquivo is not null)
);
create index pedido_mensagens_pedido on pedido_mensagens (pedido_id, id);

create table mercado_avaliacoes (
  id           uuid primary key default gen_random_uuid(),
  pedido_id    uuid not null unique references pedidos (id) on delete cascade,
  anuncio_id   uuid references anuncios (id) on delete set null,
  banca_id     uuid not null references bancas (id) on delete cascade,
  nome         text not null,            -- só o primeiro nome
  nota         int not null check (nota between 1 and 5),
  texto        text not null default '' check (length(texto) <= 1500),
  resposta     text check (length(resposta) <= 1000),
  respondida_em timestamptz,
  oculta       boolean not null default false,
  motivo_oculta text,
  criada_em    timestamptz not null default now()
);
create index mercado_avaliacoes_anuncio on mercado_avaliacoes (anuncio_id, criada_em desc);
create index mercado_avaliacoes_banca on mercado_avaliacoes (banca_id, criada_em desc);

create table anuncio_perguntas (
  id           uuid primary key default gen_random_uuid(),
  anuncio_id   uuid not null references anuncios (id) on delete cascade,
  profile_id   uuid references profiles (id) on delete set null,
  email        text not null,
  texto        text not null check (length(texto) between 5 and 600),
  resposta     text check (length(resposta) <= 1000),
  respondida_em timestamptz,
  oculta       boolean not null default false,
  criada_em    timestamptz not null default now()
);
create index anuncio_perguntas_anuncio on anuncio_perguntas (anuncio_id, criada_em desc);

create table mercado_denuncias (
  id         uuid primary key default gen_random_uuid(),
  anuncio_id uuid not null references anuncios (id) on delete cascade,
  motivo     text not null check (motivo in ('promessa', 'golpe', 'ofensa', 'proibido', 'copia', 'outro')),
  texto      text not null default '' check (length(texto) <= 1500),
  email      text,
  resolvida_em timestamptz,
  resolvida_por uuid references profiles (id) on delete set null,
  decisao    text,
  criada_em  timestamptz not null default now()
);

create table mercado_salvos (
  profile_id uuid not null references profiles (id) on delete cascade,
  anuncio_id uuid not null references anuncios (id) on delete cascade,
  em         timestamptz not null default now(),
  primary key (profile_id, anuncio_id)
);

-- Repasses por Pix e o livro do dinheiro de cada banca (nada se apaga: erro se corrige com outra linha).
create table repasses (
  id            uuid primary key default gen_random_uuid(),
  numero        int generated always as identity unique,
  banca_id      uuid not null references bancas (id),
  valor         numeric(10,2) not null check (valor > 0),
  pix_tipo      text not null,
  pix_chave     text not null,
  status        text not null default 'preparado' check (status in ('preparado', 'enviado', 'pago', 'falhou', 'cancelado')),
  asaas_transfer_id text unique,
  comprovante_url text,
  motivo        text,
  criado_em     timestamptz not null default now(),
  enviado_em    timestamptz,
  enviado_por   uuid references profiles (id) on delete set null,
  pago_em       timestamptz
);
-- Uma banca tem no máximo um repasse em aberto: não dá para pagar duas vezes o mesmo saldo.
create unique index repasses_um_aberto on repasses (banca_id) where status in ('preparado', 'enviado');

create table banca_lancamentos (
  id            bigint generated always as identity primary key,
  banca_id      uuid not null references bancas (id),
  pedido_id     uuid references pedidos (id),
  repasse_id    uuid references repasses (id),
  tipo          text not null check (tipo in ('venda', 'devolucao', 'repasse', 'ajuste')),
  valor         numeric(10,2) not null,
  disponivel_em date not null default today_br(),
  nota          text not null default '',
  em            timestamptz not null default now(),
  por           uuid references profiles (id) on delete set null
);
create index banca_lancamentos_banca on banca_lancamentos (banca_id, disponivel_em);
create unique index banca_lancamentos_venda on banca_lancamentos (pedido_id) where tipo = 'venda';
create unique index banca_lancamentos_devolucao on banca_lancamentos (pedido_id) where tipo = 'devolucao';

-- Contagem própria, sem cookie e sem identificar ninguém.
create table mercado_dias (
  dia        date not null,
  anuncio_id uuid not null references anuncios (id) on delete cascade,
  apareceu   int not null default 0,
  abriu      int not null default 0,
  escolheu   int not null default 0,
  pagou      int not null default 0,
  primary key (dia, anuncio_id)
);
create table mercado_buscas (
  dia    date not null,
  termo  text not null check (length(termo) between 2 and 60),
  vezes  int not null default 0,
  achou  int not null default 0,         -- quantos resultados na última vez
  primary key (dia, termo)
);
create table mercado_termos (
  dia        date not null,
  anuncio_id uuid not null references anuncios (id) on delete cascade,
  termo      text not null check (length(termo) between 2 and 60),
  vezes      int not null default 0,
  primary key (dia, anuncio_id, termo)
);

-- ---------- Acesso: ninguém pelo navegador; só as funções e o servidor ----------
do $$
declare t text;
begin
  foreach t in array array['mercado_categorias', 'bancas', 'bancas_privado', 'banca_horarios', 'banca_bloqueios', 'anuncios',
    'pedidos', 'pedido_mensagens', 'mercado_avaliacoes', 'anuncio_perguntas', 'mercado_denuncias', 'mercado_salvos',
    'repasses', 'banca_lancamentos', 'mercado_dias', 'mercado_buscas', 'mercado_termos'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
    execute format('grant select, insert, update on %I to service_role', t);
  end loop;
end $$;
-- As decisões (situação da banca e do anúncio, avaliação escondida) ficam no histórico da equipe.
create trigger audit_bancas after update of status on bancas for each row execute function audit_trigger();
create trigger audit_anuncios after update of status on anuncios for each row execute function audit_trigger();
create trigger audit_mercado_avaliacoes after update of oculta on mercado_avaliacoes for each row execute function audit_trigger();
revoke all on sequence pedidos_numero_seq from public, anon, authenticated;
grant usage on sequence pedidos_numero_seq to service_role;

-- ---------- Texto de busca ----------
create function anuncio_texto_busca() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select mercado_sem(concat_ws(' ', new.titulo, new.resumo, new.detalhe, array_to_string(new.inclui, ' '), c.nome, c.termos, b.nome, b.oficio))
    into new.busca
    from mercado_categorias c, bancas b
   where c.slug = new.categoria and b.id = new.banca_id;
  new.atualizado_em := now();
  return new;
end;
$$;
create trigger anuncio_busca before insert or update of titulo, resumo, detalhe, inclui, categoria, status, preco, fotos, descricao
  on anuncios for each row execute function anuncio_texto_busca();

create function banca_mudou_nome() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.nome is distinct from old.nome or new.oficio is distinct from old.oficio then
    update anuncios set titulo = titulo where banca_id = new.id;
  end if;
  return null;
end;
$$;
create trigger banca_nome after update of nome, oficio on bancas for each row execute function banca_mudou_nome();
revoke execute on function anuncio_texto_busca(), banca_mudou_nome() from public, anon, authenticated;

-- ---------- Storage ----------
-- mercado: fotos (públicas, a página e o Google precisam delas). mercado-arquivos: o que se vende para
-- baixar e os anexos dos pedidos; sai só por link temporário da Edge Function mercado.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('mercado', 'mercado', true, 3 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp']),
  ('mercado-arquivos', 'mercado-arquivos', false, 50 * 1024 * 1024, array['application/pdf', 'application/zip', 'application/epub+zip',
    'image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/webm', 'audio/wav'])
on conflict (id) do nothing;

/** A pasta (o id da banca) é da conta logada? Usada nas regras do Storage. */
create function minha_pasta_mercado(p_nome text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from bancas where dono = auth.uid() and id::text = split_part(p_nome, '/', 1) and status <> 'suspensa');
$$;
revoke execute on function minha_pasta_mercado(text) from public, anon;
grant execute on function minha_pasta_mercado(text) to authenticated;

create policy "mercado: a banca envia as suas fotos" on storage.objects for insert to authenticated
  with check (bucket_id in ('mercado', 'mercado-arquivos') and public.minha_pasta_mercado(name));
create policy "mercado: a banca vê os seus arquivos" on storage.objects for select to authenticated
  using (bucket_id in ('mercado', 'mercado-arquivos') and public.minha_pasta_mercado(name));
create policy "mercado: a equipe confere os arquivos" on storage.objects for select to authenticated
  using (bucket_id = 'mercado-arquivos' and public.has_role(array['mercado']));
create policy "mercado: a banca apaga as suas fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'mercado' and public.minha_pasta_mercado(name));

-- ---------- Categorias ----------
insert into mercado_categorias (slug, nome, cor, arte, termos, titulo, resumo, texto, ordem) values
('taro-e-oraculos', 'Tarô e oráculos', '#6B2440', 'taro', 'taro tarot cartas baralho oraculo leitura consulta decisao clareza',
 'Tarô online e outros oráculos', 'Leituras por vídeo, áudio ou mensagem, com pessoas conferidas pela equipe e avaliadas por quem já consultou.',
 '[{"t":"Como funciona uma leitura online?","p":"Você escolhe entre um horário por vídeo e uma leitura entregue por áudio ou texto. O pagamento fica guardado na Ágora e só vai para quem leu depois que você recebe."},{"t":"Como escolher quem vai ler?","p":"Veja as avaliações de quem já comprou, o tempo de resposta e o que está incluído. Se tiver dúvida, faça uma pergunta no anúncio antes de pagar."},{"t":"O que preparar?","p":"Uma pergunta aberta, escrita em uma ou duas frases, e um lugar calmo. Leituras não substituem médico, psicólogo ou advogado."}]', 1),
('astrologia', 'Astrologia e numerologia', '#24407A', 'mapa', 'astrologia astrologo mapa astral signo signos planeta natal revolucao solar sinastria transito numerologia numerologo autoconhecimento clareza',
 'Mapa astral, astrologia e numerologia online', 'Mapa astral comentado, previsões do ano, sinastria e numerologia, por vídeo ou em PDF.',
 '[{"t":"O que é preciso para um mapa astral?","p":"Data, hora e cidade de nascimento. A hora aparece na certidão de inteiro teor. Se você não tem a hora, pergunte antes se a pessoa trabalha sem ela."},{"t":"Vídeo ou PDF?","p":"Por vídeo você pergunta na hora. O PDF custa menos e fica para consultar depois. Muitos anúncios incluem os dois: confira a lista do que você recebe."},{"t":"Meus dados ficam protegidos?","p":"Sim. A data e a hora de nascimento só aparecem para quem vai atender você e são apagadas 90 dias depois do pedido."}]', 2),
('aulas-e-cursos', 'Aulas e cursos', '#1F5A52', 'livro', 'aula aulas curso cursos aprender estudar professor mentoria oficina turma workshop',
 'Aulas e cursos de tarô, astrologia e esoterismo', 'Aulas particulares, turmas pequenas e oficinas ao vivo, com quem estuda e pratica o que ensina.',
 '[{"t":"Aula particular ou turma?","p":"A aula particular segue o seu ritmo. Na turma, o preço costuma ser menor e você aprende com as perguntas dos outros. O anúncio diz quantas pessoas participam."},{"t":"E se eu precisar remarcar?","p":"Você remarca de graça pela página do pedido até 24 horas antes."},{"t":"Preciso saber alguma coisa antes?","p":"Cada anúncio diz para quem é. Na dúvida, pergunte ali mesmo: a resposta fica visível para todos."}]', 3),
('velas-e-altar', 'Velas, incensos e altar', '#8A4420', 'vela', 'vela velas incenso incensos altar cera erva ervas defumacao castical turibulo casa presente',
 'Velas artesanais, incensos e peças de altar', 'Velas, incensos, ervas e peças de altar feitos por ateliês brasileiros, com a lista do que vai em cada um.',
 '[{"t":"Como é o envio?","p":"O ateliê posta no prazo do anúncio e você acompanha pelo código de rastreio na página do pedido. O valor do envio aparece antes de pagar."},{"t":"E se chegar quebrado?","p":"Abra um problema na página do pedido, com fotos. O dinheiro continua guardado até a equipe da Ágora resolver."},{"t":"Cuidados em casa","p":"Nunca deixe vela ou incenso aceso sem ninguém por perto, e mantenha longe de cortinas, crianças e animais."}]', 4),
('pedras-e-cristais', 'Pedras e cristais', '#2C5F6E', 'cristal', 'pedra pedras cristal cristais quartzo ametista turmalina mineral minerais geodo pendulo presente',
 'Pedras e cristais: minerais, pêndulos e peças únicas', 'Minerais brutos e lapidados, pêndulos e peças únicas, com foto da peça e a origem informada por quem vende.',
 '[{"t":"A foto é da peça que vou receber?","p":"O anúncio diz se a peça é única ou se a foto é um exemplo do lote. Se não estiver claro, pergunte antes."},{"t":"Como saber se é natural?","p":"Quem vende informa se a pedra é natural, tratada ou sintética. Se chegar diferente do anúncio, abra um problema e a equipe resolve."},{"t":"Pedras tratam doenças?","p":"Não. O Mercado não aceita anúncio que prometa cura ou tratamento de saúde."}]', 5),
('energia-e-meditacao', 'Energia e meditação', '#4C5A2A', 'sol', 'reiki energia energetica meditacao meditar limpeza harmonizacao radiestesia barras respiracao relaxar paz',
 'Reiki, meditação e práticas de energia', 'Sessões de reiki, meditação guiada e harmonização, à distância ou por vídeo, com avaliações de quem fez.',
 '[{"t":"Como é uma sessão à distância?","p":"Vocês combinam o horário e, conforme a prática, ficam em vídeo ou você recebe um relato depois. O anúncio explica o passo a passo."},{"t":"Substitui tratamento?","p":"Não. São práticas contemplativas e culturais. Continue com o seu médico e o seu psicólogo, e não mude remédio por causa de uma sessão."},{"t":"Como escolher?","p":"Olhe as avaliações, o que está incluído e o tempo de sessão. Desconfie de quem promete resultado."}]', 6),
('arte-e-joias', 'Arte e joias', '#4A3472', 'colar', 'joia joias colar pingente anel brinco prata talisma amuleto quadro gravura ilustracao decoracao arte poster roupa bolsa presente',
 'Joias, talismãs e arte simbólica feitos à mão', 'Colares, anéis, gravuras e peças simbólicas de ourives e artistas brasileiros, muitas feitas sob encomenda.',
 '[{"t":"Posso encomendar?","p":"Muitos ateliês aceitam. Pergunte no anúncio o que você imagina, o prazo e o valor antes de comprar."},{"t":"Do que é feito?","p":"O anúncio informa o material e as medidas. Prata, banho e folheado são coisas diferentes: confira a descrição."},{"t":"É para presente?","p":"Coloque o endereço de quem vai receber e escreva um recado para a banca no momento da compra."}]', 7),
('livros-e-cadernos', 'Livros e cadernos', '#6A5A22', 'caderno', 'livro livros caderno diario agenda pdf ebook guia leitura papelaria encadernacao baralho deck presente',
 'Livros, baralhos, cadernos e guias para baixar', 'Livros, baralhos, diários costurados à mão e guias em PDF para ler no mesmo dia.',
 '[{"t":"Como recebo um arquivo?","p":"Assim que o pagamento é confirmado, o botão de baixar aparece na página do pedido e o link vai para o seu e-mail."},{"t":"Livro usado vale?","p":"Sim, desde que o anúncio diga o estado e mostre fotos do próprio exemplar."},{"t":"Posso repassar o PDF?","p":"Não. O arquivo é para uso de quem comprou. Quem escreveu depende dessas vendas."}]', 8);
