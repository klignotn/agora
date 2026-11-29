-- Fila de cadastro.
--
-- Cada conta nova pede um e-mail de confirmação, e os envios têm teto: o Supabase Auth manda
-- no máximo 30 por hora e o plano grátis da Resend, 100 por dia (contando os avisos do sistema).
-- Quando o teto está perto, ou quando já há gente esperando, o cadastro entra nesta fila:
--   * entrar_na_fila() guarda nome e e-mail (nunca a senha) e devolve um token e a posição;
--   * posicao_na_fila(token) mostra a posição em tempo real (a página consulta a cada 20 s);
--   * enviar_fila_cadastro() roda a cada 5 minutos no pg_cron e manda o link de acesso
--     (/auth/v1/otp, que cria a conta) para os próximos, dentro do que sobra dos tetos;
--   * quem assina pula a fila: o checkout aceita o token sem conta, e quando o pagamento é
--     confirmado a pessoa passa para a frente (gatilho em members).
-- A conta nasce com user_metadata.criar_senha = true; ao abrir o link, entrar.html pede a senha.
begin;

create table fila_cadastro (
  id          bigint generated always as identity primary key,
  token       uuid not null unique default gen_random_uuid(),
  email       text not null,
  nome        text not null,
  convite     text,
  prioridade  int not null default 0,        -- 1 = assinou: sai na frente
  criado_em   timestamptz not null default now(),
  enviado_em  timestamptz,
  pedido_id   bigint,                         -- pedido HTTP no pg_net (resposta em net._http_response)
  tentativas  int not null default 0,
  erro        text
);
create unique index fila_cadastro_email on fila_cadastro (lower(email));
create index fila_cadastro_ordem on fila_cadastro (prioridade desc, criado_em, id) where enviado_em is null and erro is null;
alter table fila_cadastro enable row level security;   -- sem políticas: só as funções abaixo mexem
revoke all on fila_cadastro from anon, authenticated;

/** Quantos e-mails ainda cabem agora: o menor entre o que sobra na hora e no dia. */
create function emails_disponiveis() returns int
language sql stable security definer set search_path = public, auth as $$
  with auth_hora as (
    select count(*) filter (where confirmation_sent_at > now() - interval '1 hour')
         + count(*) filter (where recovery_sent_at     > now() - interval '1 hour') as n
      from auth.users
  ), auth_dia as (
    select count(*) filter (where confirmation_sent_at > now() - interval '24 hours')
         + count(*) filter (where recovery_sent_at     > now() - interval '24 hours') as n
      from auth.users
  )
  select greatest(0, least(
    25 - (select n from auth_hora),                                   -- teto do Auth: 30/h, com folga
    80 - (select n from auth_dia)
       - (select count(*) from email_outbox where sent_at > now() - interval '24 hours')  -- Resend: 100/dia
  ))::int
$$;
revoke execute on function emails_disponiveis() from public, anon, authenticated;

create function fila_aguardando() returns bigint
language sql stable security definer set search_path = public as $$
  select count(*) from fila_cadastro where enviado_em is null and erro is null
$$;
revoke execute on function fila_aguardando() from public, anon, authenticated;

/** Posição de um item (1 = o próximo), o total na fila e a espera estimada em minutos. */
create function fila_posicao_de(f fila_cadastro) returns jsonb
language sql stable security definer set search_path = public as $$
  with pos as (
    select count(*) + 1 as n from fila_cadastro o
     where o.enviado_em is null and o.erro is null
       and (o.prioridade > f.prioridade
            or (o.prioridade = f.prioridade and (o.criado_em, o.id) < (f.criado_em, f.id)))
  )
  select jsonb_build_object(
    'posicao',  case when f.enviado_em is null then (select n from pos) else 0 end,
    'total',    fila_aguardando(),
    -- Ritmo da fila: cerca de 2 envios a cada 5 minutos.
    'minutos',  case when f.enviado_em is null then ceil((select n from pos) / 2.0)::int * 5 else 0 end,
    'enviado',  f.enviado_em is not null,
    'assinou',  f.prioridade > 0,
    'email',    f.email)
$$;
revoke execute on function fila_posicao_de(fila_cadastro) from public, anon, authenticated;

/** A página de cadastro pergunta antes: se há fila ou o teto está perto, o cadastro vai para a fila. */
create function fila_cadastro_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('aguardando', fila_aguardando(),
                            'livre', fila_aguardando() = 0 and emails_disponiveis() > 3)
$$;
revoke execute on function fila_cadastro_status() from public;
grant execute on function fila_cadastro_status() to anon, authenticated;

/** Entra na fila (ou volta ao lugar que já tinha, com o mesmo e-mail). */
create function entrar_na_fila(p_email text, p_nome text, p_convite text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_nome  text := left(regexp_replace(trim(coalesce(p_nome, '')), '\s+', ' ', 'g'), 120);
  f fila_cadastro;
begin
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(v_email) > 254 then
    raise exception 'Informe um e-mail válido.' using errcode = '22023';
  end if;
  if length(v_nome) < 2 then raise exception 'Informe seu nome.' using errcode = '22023'; end if;

  select * into f from fila_cadastro where lower(email) = v_email;
  if found then
    if f.erro is not null then
      -- O envio anterior falhou: volta para a fila.
      update fila_cadastro set enviado_em = null, pedido_id = null, erro = null, tentativas = 0, nome = v_nome
       where id = f.id returning * into f;
    elsif f.enviado_em is null then
      -- Ainda esperando: mantém o lugar.
      update fila_cadastro set nome = v_nome, convite = coalesce(nullif(upper(trim(p_convite)), ''), convite)
       where id = f.id returning * into f;
    end if;
  else
    if fila_aguardando() >= 5000 then
      raise exception 'A fila está cheia agora. Tente de novo mais tarde.' using errcode = '53400';
    end if;
    insert into fila_cadastro (email, nome, convite)
    values (v_email, v_nome, nullif(left(upper(trim(coalesce(p_convite, ''))), 20), ''))
    returning * into f;
  end if;
  return fila_posicao_de(f) || jsonb_build_object('token', f.token);
end;
$$;
revoke execute on function entrar_na_fila(text, text, text) from public;
grant execute on function entrar_na_fila(text, text, text) to anon, authenticated;

/** Posição atual, para a página consultar enquanto a pessoa espera. */
create function posicao_na_fila(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f fila_cadastro;
begin
  select * into f from fila_cadastro where token = p_token;
  if not found then return null; end if;
  return fila_posicao_de(f);
end;
$$;
revoke execute on function posicao_na_fila(uuid) from public;
grant execute on function posicao_na_fila(uuid) to anon, authenticated;

/** Envia os próximos links de acesso. Roda a cada 5 minutos. */
create function enviar_fila_cadastro() returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
  vagas int;
  base  constant text := 'https://okjqibsdatyozuqwqpxg.supabase.co';
  -- Chave pública (anon), a mesma do config.js do site.
  anon  constant text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ranFpYnNkYXR5b3p1cXdxcHhnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NzQ3ODgsImV4cCI6MjExMTQ1MDc4OH0.kpxRZfb_NSUO6dbXzdROgeX_-ZtfoNd9ZaKgeXxAggg';
  volta constant text := 'https://novaagora.org/entrar.html';
begin
  -- Envios recusados por limite (429) voltam para a fila no mesmo lugar; outros erros ficam anotados.
  update fila_cadastro f
     set enviado_em = null, pedido_id = null, tentativas = f.tentativas + 1,
         erro = case when f.tentativas >= 5 then 'limite de envio' end
    from net._http_response h
   where h.id = f.pedido_id and f.enviado_em is not null and h.status_code = 429;
  update fila_cadastro f
     set erro = left(coalesce(h.content, h.error_msg, 'falha no envio'), 300)
    from net._http_response h
   where h.id = f.pedido_id and f.enviado_em is not null and f.erro is null
     and (h.status_code is null or h.status_code >= 400) and h.status_code is distinct from 429;

  vagas := least(emails_disponiveis(), 3);
  for r in select * from fila_cadastro
            where enviado_em is null and erro is null
            order by prioridade desc, criado_em, id
            limit greatest(vagas, 0) loop
    update fila_cadastro
       set enviado_em = now(),
           pedido_id = net.http_post(
             url     := base || '/auth/v1/otp?redirect_to=' || volta,
             headers := jsonb_build_object('apikey', anon, 'Authorization', 'Bearer ' || anon, 'Content-Type', 'application/json'),
             body    := jsonb_build_object('email', r.email, 'create_user', true,
                          'data', jsonb_strip_nulls(jsonb_build_object(
                            'name', r.nome, 'age_confirmed_at', now(), 'invite_code', r.convite,
                            'criar_senha', true))))
     where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function enviar_fila_cadastro() from public, anon, authenticated;

/** Pagamento confirmado: quem estava na fila com o mesmo e-mail passa para a frente. */
create function fila_prioriza_assinante() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'ativo' then
    if tg_op = 'UPDATE' then
      if old.status = 'ativo' then return new; end if;
    end if;
    update fila_cadastro set prioridade = 1
     where lower(email) = lower(new.email) and enviado_em is null;
  end if;
  return new;
end;
$$;
create trigger fila_prioriza_assinante
  after insert or update of status on members
  for each row execute function fila_prioriza_assinante();

select cron.schedule('agora-fila-cadastro', '*/5 * * * *', $$select public.enviar_fila_cadastro()$$);
commit;
