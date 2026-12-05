-- Alerta diário das rotinas automáticas. Todo dia às 9h20 (Brasília) o banco confere se o que
-- roda sozinho está funcionando e, se achar problema, manda um email a quem tem o papel
-- 'fundador'. Dia sem problema não gera email.
--
-- O que ele confere:
-- * jobs do pg_cron que falharam nas últimas 24 horas, ou que estão ligados e pararam de rodar.
--   "job startup timeout" (o pg_cron não conseguiu abrir conexão; passa sozinho) só conta a
--   partir de 3 vezes no mesmo job;
-- * emails recusados nas últimas 24 horas, parados na fila há mais de 6 horas ou enviados sem
--   resposta da Resend;
-- * convites da fila de cadastro com erro e pushes presos há mais de 1 hora;
-- * chamadas HTTP do pg_net com erro nas últimas 6 horas (a resposta só fica 6 horas guardada).
--   429 fica de fora: os emails tentam de novo sozinhos e, se desistirem, o erro aparece acima;
-- * pagamentos: membro ativo com a mensalidade vencida há mais de 3 dias (se pagou, o webhook do
--   Asaas não registrou) e o webhook calado há 4 dias com gente pagando.
--
-- Se o problema for justamente o envio de emails, o alerta também não chega. Por isso vale olhar
-- de vez em quando o resultado à mão, no SQL Editor:
--   select verificar_saude(false);  -- só confere e mostra, sem mandar email
--   select verificar_saude();       -- confere e, se houver problema, manda o email agora

begin;

create or replace function verificar_saude(p_enviar boolean default true)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  problemas text[] := '{}';
  item      record;
  n         int;
  quando    timestamptz;
  corpo     text;
  destino   uuid;
begin
  -- 1. Jobs do pg_cron que falharam nas últimas 24 horas.
  for item in
    select j.jobname, count(*) as vezes,
           bool_and(d.return_message = 'job startup timeout') as so_timeout,
           (array_agg(left(coalesce(d.return_message, 'sem mensagem'), 160) order by d.start_time desc))[1] as erro
      from cron.job_run_details d join cron.job j on j.jobid = d.jobid
     where d.status = 'failed' and d.start_time > now() - interval '24 hours'
     group by j.jobname
  loop
    if not item.so_timeout or item.vezes >= 3 then
      problemas := problemas || format('O job %s falhou %s vez(es) nas últimas 24 horas. Último erro: %s',
                                       item.jobname, item.vezes, item.erro);
    end if;
  end loop;

  -- 2. Jobs ligados sem nenhuma execução dentro da folga do horário: 1 hora para os que rodam
  --    a cada minuto ou a cada N minutos, 3 horas para os de hora em hora, 26 horas para os diários.
  --    O próprio agora-saude fica de fora: se ele parar, não há quem avise.
  for item in
    select j.jobname, max(d.start_time) as ultima,
           case when split_part(j.schedule, ' ', 2) = '*' and split_part(j.schedule, ' ', 1) like '*%' then interval '1 hour'
                when split_part(j.schedule, ' ', 2) = '*' then interval '3 hours'
                else interval '26 hours' end as folga
      from cron.job j
      left join cron.job_run_details d on d.jobid = j.jobid and d.start_time > now() - interval '3 days'
     where j.active and j.jobname <> 'agora-saude'
     group by j.jobid, j.jobname, j.schedule
  loop
    if item.ultima is null or item.ultima < now() - item.folga then
      problemas := problemas || format('O job %s está ligado, mas não roda desde %s.', item.jobname,
        coalesce(to_char(item.ultima at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI'), 'mais de 3 dias atrás'));
    end if;
  end loop;

  -- 3. Emails.
  select count(*) into n from email_outbox where error is not null and created_at > now() - interval '24 hours';
  if n > 0 then
    problemas := problemas || format('%s email(s) recusado(s) nas últimas 24 horas. O mais recente: %s', n,
      (select left(error, 160) from email_outbox
        where error is not null and created_at > now() - interval '24 hours' order by created_at desc limit 1));
  end if;

  select count(*), min(created_at) into n, quando from email_outbox
   where sent_at is null and error is null and created_at < now() - interval '6 hours';
  if n > 0 then
    problemas := problemas || format('%s email(s) esperando na fila há mais de 6 horas (o mais antigo entrou em %s).',
      n, to_char(quando at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI'));
  end if;

  select count(*) into n from email_outbox
   where sent_at between now() - interval '48 hours' and now() - interval '2 hours'
     and entregue_em is null and error is null;
  if n > 0 then
    problemas := problemas || format('%s email(s) enviado(s) à Resend há mais de 2 horas sem resposta.', n);
  end if;

  -- 4. Fila de cadastro e push.
  select count(*) into n from fila_cadastro
   where erro is not null and enviado_em is null and criado_em > now() - interval '7 days';
  if n > 0 then
    problemas := problemas || format('%s convite(s) da fila de cadastro com erro nos últimos 7 dias.', n);
  end if;

  select count(*) into n from push_outbox where sent_at is null and reservado_em < now() - interval '1 hour';
  if n > 0 then
    problemas := problemas || format('%s notificação(ões) push presa(s) há mais de 1 hora (a função enviar-push pode estar falhando).', n);
  end if;

  -- 5. Chamadas HTTP do pg_net (emails, push, Auth) nas últimas 6 horas.
  select count(*) into n from net._http_response
   where (status_code >= 400 and status_code <> 429) or error_msg is not null or coalesce(timed_out, false);
  if n > 0 then
    problemas := problemas || format('%s chamada(s) HTTP do banco com erro nas últimas 6 horas. A mais recente: %s', n,
      (select left(coalesce(error_msg, status_code::text || ' ' || coalesce(content, '')), 160) from net._http_response
        where (status_code >= 400 and status_code <> 429) or error_msg is not null or coalesce(timed_out, false)
        order by created desc limit 1));
  end if;

  -- 6. Pagamentos e webhook do Asaas.
  select count(*) into n from members
   where status = 'ativo' and price > 0 and pausa_ate is null and paid_until < today_br() - 3;
  if n > 0 then
    problemas := problemas || format('%s membro(s) ativo(s) com a mensalidade vencida há mais de 3 dias. '
      'Se já pagaram, o webhook do Asaas não registrou; se não, viram inadimplentes no 7º dia.', n);
  end if;

  select max(received_at) into quando from webhook_events;
  if exists (select 1 from members where status = 'ativo' and price > 0)
     and (quando is null or quando < now() - interval '4 days') then
    problemas := problemas || format('O webhook do Asaas não recebe nada desde %s, e há membros pagando. '
      'Confira no Asaas (Integrações → Webhooks) se a fila de envio foi pausada.',
      coalesce(to_char(quando at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI'), 'sempre'));
  end if;

  if p_enviar and cardinality(problemas) > 0 then
    corpo := E'A verificação diária das rotinas automáticas achou isto:\n\n'
          || array_to_string(array(select '• ' || p from unnest(problemas) p), E'\n\n')
          || E'\n\nOs detalhes ficam no painel do Supabase: Integrations → Cron (execuções dos jobs), '
          || E'Edge Functions → Logs e a tabela email_outbox.';
    for destino in select profile_id from staff_roles where role = 'fundador' loop
      perform queue_email(destino, 'Alerta das rotinas · Ágora', corpo, 'saude');
    end loop;
  end if;

  return jsonb_build_object('problemas', to_jsonb(problemas),
                            'enviado', p_enviar and cardinality(problemas) > 0);
end;
$$;

revoke execute on function verificar_saude(boolean) from public, anon, authenticated;

-- 9h20 de Brasília (12h20 UTC), depois do daily-check e dos lembretes das 12h UTC.
select cron.schedule('agora-saude', '20 12 * * *', 'select public.verificar_saude()');

commit;
