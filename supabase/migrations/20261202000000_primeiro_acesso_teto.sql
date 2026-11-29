-- Um teto só para todos os e-mails da Ágora.
-- O envio do primeiro acesso (membros importados do Primeiro Selo) contava só os próprios envios e os
-- avisos do sistema; a fila de cadastro manda no mesmo dia, e os dois juntos podiam passar dos
-- 100 e-mails/dia da Resend. Agora ele usa emails_disponiveis(), o mesmo cálculo da fila de cadastro
-- (Auth: 25/h; Resend: 80/dia contando confirmações, recuperações e avisos), e continua mandando
-- no máximo 2 a cada 5 minutos.
begin;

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
  vagas := least(emails_disponiveis(), 2);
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
revoke execute on function enviar_primeiro_acesso() from public, anon, authenticated;

commit;
