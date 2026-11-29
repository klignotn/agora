-- Envio espaçado. Com lotes de 23 disparados no mesmo segundo, parte dos e-mails voltou com
-- "Error sending recovery email" (500): o SMTP da Resend aceita 10 por segundo. Agora as duas filas
-- rodam a cada minuto com lotes pequenos (cadastro 2, primeiro acesso 3: no máximo 5 por segundo e
-- 25 a cada 5 minutos, abaixo do limite do Auth de 30 por IP), e falhas 5xx voltam para a fila.
begin;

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
    -- Ritmo da fila: 2 envios por minuto.
    'minutos',  case when f.enviado_em is null then ceil((select n from pos) / 2.0)::int else 0 end,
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
  -- Envios recusados por limite (429) ou falha do servidor (5xx) voltam para a fila no mesmo lugar; outros erros ficam anotados.
  update fila_cadastro f
     set enviado_em = null, pedido_id = null, tentativas = f.tentativas + 1,
         erro = case when f.tentativas >= 5 then 'limite de envio' end
    from net._http_response h
   where h.id = f.pedido_id and f.enviado_em is not null and (h.status_code = 429 or h.status_code >= 500);
  update fila_cadastro f
     set erro = left(coalesce(h.content, h.error_msg, 'falha no envio'), 300)
    from net._http_response h
   where h.id = f.pedido_id and f.enviado_em is not null and f.erro is null
     and (h.status_code is null or h.status_code between 400 and 499) and h.status_code is distinct from 429;

  vagas := least(emails_disponiveis(), 2);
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
  -- Envio recusado (429 ou 5xx): volta para a fila.
  update primeiro_acesso_fila f set enviado_em = null, pedido_id = null
    from net._http_response h
   where h.id = f.pedido_id and f.enviado_em is not null and (h.status_code = 429 or h.status_code >= 500);
  if not exists (select 1 from primeiro_acesso_fila where enviado_em is null) then
    perform cron.unschedule('agora-primeiro-acesso');
    return 0;
  end if;
  vagas := least(emails_disponiveis(), 3);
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

-- Quem falhou por erro do servidor antes desta mudança volta para a fila agora.
update fila_cadastro f set enviado_em = null, pedido_id = null, erro = null
  from net._http_response h
 where h.id = f.pedido_id and h.status_code >= 500;
update primeiro_acesso_fila f set enviado_em = null, pedido_id = null
  from net._http_response h
 where h.id = f.pedido_id and h.status_code >= 500;

select cron.alter_job((select jobid from cron.job where jobname = 'agora-fila-cadastro'), schedule := '* * * * *');
select cron.alter_job((select jobid from cron.job where jobname = 'agora-primeiro-acesso'), schedule := '* * * * *');
commit;
