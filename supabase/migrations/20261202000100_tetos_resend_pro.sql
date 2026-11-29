-- Tetos de e-mail depois da Resend Pro (50.000/mês, sem limite diário) e do Auth em 300 e-mails/hora.
-- Folgas: 250/h (Auth 300/h) e 1.500/dia (≈ 45.000/mês, abaixo dos 50.000 da Resend).
-- Lotes a cada 5 minutos: fila de cadastro até 8 e primeiro acesso até 15. Somados (23) ficam abaixo do
-- limite do Auth de 30 cadastros/entradas por IP a cada 5 minutos (todos os envios saem do mesmo IP, o do banco).
begin;

create or replace function emails_disponiveis() returns int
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
    250 - (select n from auth_hora),                                  -- teto do Auth: 300/h, com folga
    1500 - (select n from auth_dia)
       - (select count(*) from email_outbox where sent_at > now() - interval '24 hours')  -- Resend Pro: 50.000/mês
  ))::int
$$;

create or replace function fila_posicao_de(f fila_cadastro) returns jsonb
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
    -- Ritmo da fila: até 8 envios a cada 5 minutos.
    'minutos',  case when f.enviado_em is null then ceil((select n from pos) / 8.0)::int * 5 else 0 end,
    'enviado',  f.enviado_em is not null,
    'assinou',  f.prioridade > 0,
    'email',    f.email)
$$;

create or replace function enviar_fila_cadastro() returns int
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

  vagas := least(emails_disponiveis(), 8);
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

create or replace function enviar_primeiro_acesso() returns int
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
  if not exists (select 1 from primeiro_acesso_fila where enviado_em is null) then
    perform cron.unschedule('agora-primeiro-acesso');
    return 0;
  end if;
  vagas := least(emails_disponiveis(), 15);
  for r in select * from primeiro_acesso_fila where enviado_em is null order by criado_em, email limit greatest(vagas, 0) loop
    update primeiro_acesso_fila
       set enviado_em = now(),
           pedido_id = net.http_post(
             url     := base || '/auth/v1/recover?redirect_to=' || volta,
             headers := jsonb_build_object('apikey', anon, 'Authorization', 'Bearer ' || anon, 'Content-Type', 'application/json'),
             body    := jsonb_build_object('email', r.email))
     where user_id = r.user_id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

commit;
