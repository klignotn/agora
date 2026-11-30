-- =====================================================================
-- Notificações no celular (Web Push): o lembrete do ofício chega como notificação, no lugar do e-mail.
--
--  * push_subscriptions: um registro por aparelho (o navegador entrega o endereço e as chaves).
--    Só as funções abaixo leem e escrevem; no máximo 5 aparelhos por pessoa.
--  * push_outbox: a fila, como a dos e-mails. enviar_lembretes_oficio() põe o lembrete aqui quando a
--    pessoa tem aparelho inscrito e, nesse caso, não manda o e-mail (poupa o teto do Resend).
--  * A Edge Function enviar-push esvazia a fila. O pg_cron a chama a cada 5 minutos, só quando há
--    algo pendente, com o segredo guardado no Vault:
--      select vault.create_secret('<o mesmo PUSH_CRON_SECRET da função>', 'push_cron_secret');
--    Sem esse segredo, nada é chamado (o push fica desligado sem erro).
-- =====================================================================

create table push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  aparelho    text,
  created_at  timestamptz not null default now()
);
create index push_subscriptions_profile_idx on push_subscriptions (profile_id);
alter table push_subscriptions enable row level security;

create table push_outbox (
  id            bigint generated always as identity primary key,
  profile_id    uuid not null references profiles (id) on delete cascade,
  title         text not null,
  body          text not null,
  url           text not null default '/portal.html',
  kind          text not null,
  created_at    timestamptz not null default now(),
  reservado_em  timestamptz,
  sent_at       timestamptz,
  entregues     int,
  unique (profile_id, kind)
);
create index push_outbox_pendentes_idx on push_outbox (created_at) where sent_at is null;
alter table push_outbox enable row level security;
-- Sem políticas nas duas tabelas: o acesso é só pelas funções (security definer) e pela Edge Function.

/** Inscreve (ou atualiza) este aparelho. Só aceita os serviços de push dos navegadores conhecidos. */
create function push_inscrever(p_endpoint text, p_p256dh text, p_auth text, p_aparelho text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if coalesce(p_endpoint, '') !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)/'
     or length(p_endpoint) > 1024
     or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{86,88}={0,2}$'
     or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{21,24}={0,2}$' then
    raise exception 'Este navegador não é compatível com as notificações da Ágora.' using errcode = '22023';
  end if;
  insert into push_subscriptions (profile_id, endpoint, p256dh, auth, aparelho)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_aparelho, 120))
  on conflict (endpoint) do update
    set profile_id = excluded.profile_id, p256dh = excluded.p256dh, auth = excluded.auth,
        aparelho = excluded.aparelho, created_at = now();
  -- Fica com os 5 aparelhos mais recentes da pessoa.
  delete from push_subscriptions
   where profile_id = auth.uid()
     and id not in (select id from push_subscriptions where profile_id = auth.uid() order by created_at desc limit 5);
end;
$$;

create function push_cancelar(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_subscriptions where profile_id = auth.uid() and endpoint = p_endpoint;
$$;

/** Para "Baixar meus dados": os aparelhos com notificação ligada (sem endereço nem chaves). */
create function push_meus_aparelhos() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('aparelho', aparelho, 'desde', created_at) order by created_at), '[]'::jsonb)
    from push_subscriptions where profile_id = auth.uid();
$$;

/**
 * Para a Edge Function: reserva até p_limite notificações pendentes e devolve cada uma com os
 * aparelhos da pessoa. Lembrete com mais de 2 horas de atraso é descartado (não serve mais).
 */
create function push_reservar(p_limite int default 100) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  ids bigint[];
begin
  update push_outbox set sent_at = now(), entregues = 0
   where sent_at is null and created_at < now() - interval '2 hours';
  select array_agg(id) into ids from (
    select id from push_outbox
     where sent_at is null and (reservado_em is null or reservado_em < now() - interval '10 minutes')
     order by created_at
     limit greatest(p_limite, 1)
       for update skip locked) s;
  if ids is null then return '[]'::jsonb; end if;
  update push_outbox set reservado_em = now() where id = any (ids);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', o.id, 'title', o.title, 'body', o.body, 'url', o.url, 'kind', o.kind,
             'inscricoes', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
                                       from push_subscriptions s where s.profile_id = o.profile_id), '[]'::jsonb)))
      from push_outbox o where o.id = any (ids)), '[]'::jsonb);
end;
$$;

/** Chamada pelo pg_cron: acorda a Edge Function só se há fila e se o segredo está no Vault. */
create function disparar_push() returns void
language plpgsql security definer set search_path = public as $$
declare
  segredo text;
begin
  if not exists (select 1 from push_outbox where sent_at is null) then return; end if;
  select decrypted_secret into segredo from vault.decrypted_secrets where name = 'push_cron_secret';
  if segredo is null then return; end if;
  perform net.http_post(
    url := 'https://okjqibsdatyozuqwqpxg.supabase.co/functions/v1/enviar-push',
    headers := jsonb_build_object('Authorization', 'Bearer ' || segredo, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000);
end;
$$;

-- Lembrete do ofício: com aparelho inscrito vai por notificação; sem, por e-mail, como antes.
create or replace function enviar_lembretes_oficio() returns int
language plpgsql security definer set search_path = public as $$
declare
  agora time := (now() at time zone 'America/Sao_Paulo')::time;
  hoje date := today_br();
  p record;
  n int := 0;
  et jsonb;
  planeta text := case planeta_do_dia(today_br()) when 'lua' then 'Lua' when 'marte' then 'Marte' when 'mercurio' then 'Mercúrio'
                    when 'jupiter' then 'Júpiter' when 'venus' then 'Vênus' when 'saturno' then 'Saturno' else 'Sol' end;
begin
  for p in
    select pr.*, exists (select 1 from push_subscriptions s where s.profile_id = pr.id) as tem_push
      from profiles pr
     where pr.lembrete_oficio and nivel_pratica(pr.grade_level) >= 1
       and pr.horario_fixo > agora - interval '15 minutes' and pr.horario_fixo <= agora
       and not exists (select 1 from daily_offices o where o.profile_id = pr.id and o.date = hoje and o.completed_at is not null)
       and not exists (select 1 from email_outbox e where e.profile_id = pr.id and e.kind = 'oficio:' || hoje)
       and not exists (select 1 from push_outbox x where x.profile_id = pr.id and x.kind = 'oficio:' || hoje)
  loop
    et := etapa_atual(p.id);
    if p.tem_push then
      insert into push_outbox (profile_id, title, body, url, kind)
      values (p.id,
              format('Seu ofício de hoje: leitura de %s', planeta),
              format('Etapa %s, %s (%s min). A leitura de hoje fica aberta até as 23h59.',
                     coalesce(et ->> 'position', '1'), coalesce(et ->> 'title', ''), coalesce(et ->> 'duration_min', '5')),
              '/portal.html#oficio', 'oficio:' || hoje)
      on conflict (profile_id, kind) do nothing;
    else
      perform queue_email(p.id,
        format('Seu ofício de hoje: leitura de %s e etapa %s', planeta, coalesce(et ->> 'position', '1')),
        format(E'A leitura de hoje só existe hoje, até as 23h59.\n\nPrática: etapa %s, %s (%s min).\nPergunta do dia: %s\n\nhttps://novaagora.org/portal.html#oficio\n\nPara não receber mais este lembrete, desligue em Perfil → Meus dados.',
               coalesce(et ->> 'position', '1'), coalesce(et ->> 'title', ''), coalesce(et ->> 'duration_min', '5'), coalesce(et ->> 'question', '')),
        'oficio:' || hoje);
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke execute on function push_inscrever(text, text, text, text), push_cancelar(text), push_meus_aparelhos() from public, anon;
grant execute on function push_inscrever(text, text, text, text), push_cancelar(text), push_meus_aparelhos() to authenticated;
revoke execute on function push_reservar(int), disparar_push() from public, anon, authenticated;
grant execute on function push_reservar(int) to service_role;
grant select, update on push_outbox to service_role;
grant select, delete on push_subscriptions to service_role;

select cron.schedule('agora-push', '*/5 * * * *', $$select public.disparar_push()$$);
