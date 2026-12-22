-- E-mails de quem se inscreve num ritual coletivo (ritual.html), pela fila que a Ágora já usa
-- (email_outbox → send_pending_emails → Resend).
--
--  1. Confirmação: até 2 minutos depois de o pagamento ser confirmado.
--  2. Link da transmissão: no dia do ritual, a partir das 9h (Brasília), para todos os pagos. Quem paga
--     mais tarde recebe na rodada seguinte; se o link mudar, todos recebem o novo.
--     O link é posto à mão:
--       update rituais set transmissao_url = 'https://...' where slug = 'clauneck-2027';
--  3. Se o dia chegar sem link, a equipe (papel fundador) é avisada uma vez.
--
-- O caminho do pagamento (checkout, asaas-webhook) não muda: a rotina só lê as inscrições pagas.
-- Se esta migration for aplicada depois das primeiras vendas, a confirmação sai para elas também.

begin;

alter table rituais add column if not exists transmissao_url text
  check (transmissao_url is null or transmissao_url ~ '^https://\S+$');
alter table rituais add column if not exists aviso_sem_link_em timestamptz;
alter table inscricoes_ritual add column if not exists confirmacao_em timestamptz; -- e-mail de confirmação posto na fila
alter table inscricoes_ritual add column if not exists link_enviado text;          -- o último link mandado

/** O selo sobre o título do e-mail: igual ao de 20261211000000_emails.sql, com "O ritual" a mais. */
create or replace function email_html_rotulo(p_kind text) returns text
language sql immutable as $$
  select case
    when p_kind ~ '^dupla' then 'A dupla'
    when p_kind ~ '^padrinho' then 'O padrinho'
    when p_kind ~ '^(grau|selo|encontro)' then 'A escada'
    when p_kind ~ '^(monografia|prova)' then 'As provas'
    when p_kind ~ '^(assin|pedido|livro|bolsa)' then 'A assinatura'
    when p_kind ~ '^jornada' then 'O caminho'
    when p_kind ~ '^mural' then 'O mural'
    when p_kind ~ '^ritual' then 'O ritual'
    else 'Ágora' end;
$$;

/** Põe na fila as confirmações e os links que faltam. Devolve quantos e-mails entraram. */
create or replace function enviar_emails_ritual() returns int
language plpgsql security definer set search_path = public as $$
declare
  contato constant text := 'iuri@piragibe.com.br';
  r       rituais;
  quando  text;
  destino uuid;
  n       int := 0;
  k       int;
begin
  for r in select * from rituais where ritual_em > now() - interval '2 hours' loop
    quando := to_char(r.ritual_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" FMHH24"h"')
           || case when extract(minute from r.ritual_em) = 0 then '' else to_char(r.ritual_em, 'MI') end;

    -- 1. Confirmação.
    with novas as (
      update inscricoes_ritual set confirmacao_em = now()
       where ritual = r.slug and status = 'paga' and confirmacao_em is null
      returning id, email, nome_ritual, valor
    )
    insert into email_outbox (to_email, subject, body, kind)
    select email, 'Sua inscrição está confirmada',
      format(E'Olá.\n\nRecebemos o seu pagamento, e este nome está inscrito no ritual:\n\n%s\n\n'
             'Ritual: %s\nQuando: %s (horário de Brasília)\nValor pago: R$ %s\n\n'
             'O link da transmissão chega neste e-mail no dia do ritual. Se não puder assistir ao vivo, o nome é apresentado do mesmo jeito.\n\n'
             'Se mudar de ideia, você tem 7 dias para pedir o dinheiro de volta. Para isso ou qualquer dúvida, escreva para %s.\n\nÁgora',
             nome_ritual, r.titulo, quando, translate(to_char(valor, 'FM999,990.00'), ',.', '.,'), contato),
      'ritual:confirmacao:' || id
      from novas;
    get diagnostics k = row_count;
    n := n + k;

    -- 2. Link: só no dia do ritual, a partir das 9h de Brasília.
    continue when now() < ((r.ritual_em at time zone 'America/Sao_Paulo')::date + time '09:00') at time zone 'America/Sao_Paulo';

    if r.transmissao_url is not null then
      with faltam as (
        update inscricoes_ritual i set link_enviado = r.transmissao_url
          from (select id, link_enviado as antes from inscricoes_ritual
                 where ritual = r.slug and status = 'paga' and link_enviado is distinct from r.transmissao_url
                   for update) a
         where i.id = a.id
        returning i.id, i.email, i.nome_ritual, a.antes
      )
      insert into email_outbox (to_email, subject, body, kind)
      select email,
        case when antes is null then 'O link do ritual de hoje' else 'Link novo para o ritual de hoje' end,
        format(E'Olá.\n\n%s\n\n%s\n\nComeça às %s (horário de Brasília). O nome inscrito é %s.\n\n'
               'Se quiser acompanhar o rito, deixe uma vela por perto, num pires firme e longe de papel e cortina. É opcional.\n\n'
               'Qualquer problema para entrar, escreva para %s.\n\nÁgora',
               case when antes is null then 'O ritual é hoje. A transmissão abre por aqui:'
                    else 'O link da transmissão mudou. Use este, e não o anterior:' end,
               r.transmissao_url, split_part(quando, ' às ', 2), nome_ritual, contato),
        'ritual:link:' || id
        from faltam;
      get diagnostics k = row_count;
      n := n + k;

    -- 3. Dia do ritual, gente inscrita e nenhum link.
    elsif r.aviso_sem_link_em is null and exists (select 1 from inscricoes_ritual where ritual = r.slug and status = 'paga') then
      update rituais set aviso_sem_link_em = now() where slug = r.slug;
      for destino in select profile_id from staff_roles where role = 'fundador' loop
        perform queue_email(destino, 'Falta o link do ritual de hoje',
          format(E'O ritual "%s" é hoje (%s), há pessoas inscritas e o link da transmissão ainda não foi posto.\n\n'
                 'No Supabase, em SQL Editor, rode com o link certo:\n\n'
                 'update rituais set transmissao_url = ''https://...'' where slug = ''%s'';\n\n'
                 'Os e-mails saem em até 2 minutos depois disso.', r.titulo, quando, r.slug),
          'ritual:sem-link:' || r.slug);
        n := n + 1;
      end loop;
    end if;
  end loop;
  return n;
end $$;

revoke execute on function enviar_emails_ritual() from public, anon, authenticated;

select cron.schedule('agora-ritual', '*/2 * * * *', 'select public.enviar_emails_ritual()');

commit;
