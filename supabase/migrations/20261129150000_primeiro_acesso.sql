-- Primeiro acesso dos membros importados do formulário do Primeiro Selo.
-- As contas são criadas com uma senha aleatória que ninguém conhece; cada pessoa recebe o e-mail
-- "Sua senha da Ágora" (modelo Reset Password, versão primeiro_acesso) e cria a própria senha.
--
-- Limites respeitados: Supabase Auth manda no máximo 30 e-mails por hora; o plano grátis da Resend,
-- 100 por dia (contando os avisos do sistema). Por isso a fila sai devagar: 2 a cada 5 minutos
-- (24 por hora) e no máximo 80 em 24 horas. Quando a fila acaba, o agendamento se desliga sozinho.
begin;

create table primeiro_acesso_fila (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  enviado_em  timestamptz,
  pedido_id   bigint,          -- id do pedido HTTP no pg_net (resposta em net._http_response)
  criado_em   timestamptz not null default now()
);
alter table primeiro_acesso_fila enable row level security;   -- sem políticas: só o banco mexe
revoke all on primeiro_acesso_fila from anon, authenticated;

create function enviar_primeiro_acesso() returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
  base  constant text := 'https://okjqibsdatyozuqwqpxg.supabase.co';
  -- Chave pública (anon), a mesma do config.js do site.
  anon  constant text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ranFpYnNkYXR5b3p1cXdxcHhnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NzQ3ODgsImV4cCI6MjExMTQ1MDc4OH0.kpxRZfb_NSUO6dbXzdROgeX_-ZtfoNd9ZaKgeXxAggg';
  volta constant text := 'https://novaagora.org/entrar.html';
begin
  if not exists (select 1 from primeiro_acesso_fila where enviado_em is null) then
    perform cron.unschedule('agora-primeiro-acesso');
    return 0;
  end if;
  -- Teto diário (Resend grátis: 100/dia, com folga para os avisos do sistema).
  if (select count(*) from primeiro_acesso_fila where enviado_em > now() - interval '24 hours')
     + (select count(*) from email_outbox where sent_at > now() - interval '24 hours') >= 80 then
    return 0;
  end if;
  for r in select * from primeiro_acesso_fila where enviado_em is null order by criado_em, email limit 2 loop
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

select cron.schedule('agora-primeiro-acesso', '*/5 * * * *', $$select public.enviar_primeiro_acesso()$$);
commit;
