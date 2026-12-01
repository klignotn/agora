-- E-mails do sistema: envio sem perdas, layout da Ágora e um painel para a equipe.
--
-- O que estava errado: send_pending_emails() rodava a cada 10 minutos e disparava até 50 pedidos à
-- Resend no mesmo segundo, marcando todos como enviados sem olhar a resposta. A Resend aceita 10 por
-- segundo: o resto voltava com 429 e se perdia em silêncio (no lote de 01/12, 18 de 28).
--
-- Agora:
--  1. Um pedido só por minuto, pelo envio em lote da Resend (/emails/batch, até 50 e-mails por pedido).
--     Na volta seguinte, confere a resposta: 2xx fica entregue; 429, 5xx ou tempo esgotado voltam para a
--     fila (até 5 tentativas); um lote recusado por um endereço inválido é refeito um a um, para achar o
--     endereço e anotar o erro só nele.
--  2. email_html(): o texto vira um e-mail com a cara da Ágora (o mesmo desenho dos e-mails do Auth em
--     supabase/templates), com botão para o link e o texto puro junto, para quem não lê HTML.
--  3. Painel (aba E-mails, papéis acolhimento e membros): contas confirmadas e pendentes, a fila de
--     cadastro, os últimos e-mails do sistema com a situação de cada um, busca por pessoa, e os botões
--     "Reenviar confirmação", "Enviar link de acesso" e "Reenviar".
begin;

alter table email_outbox add column if not exists pedido_id  bigint;
alter table email_outbox add column if not exists tentativas int not null default 0;
alter table email_outbox add column if not exists sozinho    boolean not null default false;
alter table email_outbox add column if not exists entregue_em timestamptz;
create index if not exists email_outbox_pendentes on email_outbox (created_at) where sent_at is null and error is null;
create index if not exists email_outbox_pedido on email_outbox (pedido_id) where pedido_id is not null;
-- Os já enviados antes desta mudança contam como entregues (não há como saber quais a Resend recusou).
update email_outbox set entregue_em = sent_at where sent_at is not null and error is null and entregue_em is null;

-- ---------- 1. Layout ----------

create or replace function email_html_escapa(p text) returns text
language sql immutable as $$
  select replace(replace(replace(replace(coalesce(p, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
$$;

/** Rótulo do botão conforme o destino do link. */
create or replace function email_html_botao(p_url text) returns text
language sql immutable as $$
  select case
    when p_url ~ 'portal\.html#dupla|sessao\.html' then 'Abrir a dupla'
    when p_url ~ 'conversa\.html' then 'Abrir a conversa'
    when p_url ~ 'avaliar\.html' then 'Abrir as provas'
    when p_url ~ 'assinar\.html|pagamento\.html' then 'Ver a assinatura'
    when p_url ~ 'perfil\.html' then 'Abrir meu perfil'
    when p_url ~ 'entrar\.html' then 'Entrar na Ágora'
    when p_url ~ 'admin\.html' then 'Abrir o painel'
    when p_url ~ 'novaagora\.org' then 'Abrir o portal'
    else 'Abrir o link' end;
$$;

/** O selo sobre o título, conforme o tipo do e-mail. */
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
    else 'Ágora' end;
$$;

/**
 * Monta o HTML de um e-mail a partir do assunto e do texto. Parágrafos separados por linha em branco;
 * um parágrafo que é só um endereço vira botão; endereços no meio do texto viram link.
 */
create or replace function email_html(p_subject text, p_body text, p_kind text default null) returns text
language plpgsql immutable as $$
declare
  fonte constant text := '''Inter'',system-ui,-apple-system,''Segoe UI'',Helvetica,Arial,sans-serif';
  serif constant text := '''Cormorant Garamond'',Garamond,Georgia,serif';
  par text;
  miolo text := '';
  resumo text;
  url text;
begin
  foreach par in array regexp_split_to_array(btrim(coalesce(p_body, ''), E' \n\r\t'), E'\\n[ \\t]*\\n') loop
    par := btrim(par, E' \n\r\t');
    continue when par = '';
    if par ~ '^https?://\S+$' then
      url := email_html_escapa(par);
      miolo := miolo || format(
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 8px;"><tr><td bgcolor="#C9A45A" style="border-radius:3px;">'
        || '<a href="%s" target="_blank" style="display:inline-block;padding:15px 30px;font-family:%s;font-size:16px;font-weight:600;line-height:1;color:#0D0E18;text-decoration:none;letter-spacing:.02em;border-radius:3px;">%s</a>'
        || '</td></tr></table>', url, fonte, email_html_botao(par));
    else
      resumo := coalesce(resumo, left(par, 140));
      miolo := miolo || '<p style="margin:0 0 14px;">'
        || replace(regexp_replace(email_html_escapa(par), '(https?://[^\s<]+)', '<a href="\1" target="_blank" style="color:#C9A45A;word-break:break-all;">\1</a>', 'g'), E'\n', '<br>')
        || '</p>';
    end if;
  end loop;

  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    || '<meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light"><title>' || email_html_escapa(p_subject) || '</title>'
    || '<style>@import url(''https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500&family=Inter:wght@400;600&display=swap'');'
    || '@media (max-width:600px){.cartao{padding:36px 24px !important}.titulo{font-size:28px !important}} a{color:#C9A45A}</style></head>'
    || '<body style="margin:0;padding:0;background:#0D0E18;">'
    || '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#0D0E18;">' || email_html_escapa(coalesce(resumo, p_subject)) || '&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0D0E18" style="background:#0D0E18;"><tr><td align="center" style="padding:40px 16px;">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">'
    || '<tr><td align="center" style="padding:0 0 28px;"><a href="https://novaagora.org" target="_blank" style="text-decoration:none;">'
    || '<img src="https://novaagora.org/img/sigilo-email.png" width="48" height="68" alt="" style="display:block;border:0;margin:0 auto 14px;">'
    || '<span style="font-family:' || serif || ';font-size:15px;letter-spacing:.42em;color:#C9A45A;text-transform:uppercase;">&Aacute;gora</span></a></td></tr>'
    || '<tr><td class="cartao" bgcolor="#141626" style="background:#141626;border:1px solid #262838;border-top:2px solid #C9A45A;border-radius:3px;padding:48px 44px;font-family:' || fonte || ';">'
    || '<p style="margin:0 0 14px;font-size:12px;letter-spacing:.24em;text-transform:uppercase;color:#C9A45A;">' || email_html_escapa(email_html_rotulo(p_kind)) || '</p>'
    || '<h1 class="titulo" style="margin:0 0 24px;font-family:' || serif || ';font-weight:500;font-size:34px;line-height:1.15;color:#EDE7D9;">'
    || email_html_escapa(regexp_replace(coalesce(p_subject, ''), '\s*·\s*Ágora$', '')) || '</h1>'
    || '<div style="font-size:16px;line-height:1.65;color:#C2BDB2;">' || miolo || '</div>'
    || '</td></tr>'
    || '<tr><td align="center" style="padding:28px 12px 0;font-family:' || fonte || ';font-size:12px;line-height:1.7;color:#77746F;">'
    || '<span style="font-family:' || serif || ';font-size:16px;font-style:italic;color:#A8A397;">Muitos caminhos, uma mesma noite.</span><br>'
    || '&Aacute;gora &middot; escola livre de filosofia, religi&otilde;es e esoterismo<br>'
    || '<a href="https://novaagora.org" target="_blank" style="color:#A8A397;text-decoration:none;">novaagora.org</a> &middot; Este &eacute; um e-mail autom&aacute;tico; as respostas n&atilde;o s&atilde;o lidas.'
    || '</td></tr></table></td></tr></table></body></html>';
end;
$$;

-- ---------- 2. Envio sem perdas ----------

/** Confere as respostas da Resend e manda o próximo lote (um pedido por minuto). */
create or replace function send_pending_emails() returns int
language plpgsql security definer set search_path = public as $$
declare
  chave     text;
  remetente text;
  ids       uuid[];
  lote      jsonb;
  req       bigint;
  m         record;
  n         int := 0;
begin
  -- 1. O que voltou dos pedidos anteriores.
  --    Aceito (2xx): entregue à Resend.
  update email_outbox o set entregue_em = coalesce(o.entregue_em, h.created), pedido_id = null
    from net._http_response h
   where h.id = o.pedido_id and h.status_code between 200 and 299;
  --    Limite (429), falha do servidor (5xx) ou tempo esgotado: volta para a fila, até 5 vezes.
  update email_outbox o
     set sent_at = null, pedido_id = null, tentativas = o.tentativas + 1,
         error = case when o.tentativas >= 4 then left('recusado 5 vezes: ' || coalesce(h.content::text, h.error_msg, ''), 300) end
    from net._http_response h
   where h.id = o.pedido_id and (h.status_code is null or h.status_code = 429 or h.status_code >= 500);
  --    Outra recusa (endereço inválido, por exemplo): num lote, refaz um a um; sozinho, anota o erro.
  update email_outbox o
     set sent_at = null, pedido_id = null, sozinho = true
    from net._http_response h
   where h.id = o.pedido_id and h.status_code between 400 and 499 and h.status_code <> 429 and not o.sozinho;
  update email_outbox o
     set pedido_id = null, error = left(coalesce(h.content::text, 'recusado'), 300)
    from net._http_response h
   where h.id = o.pedido_id and h.status_code between 400 and 499 and h.status_code <> 429 and o.sozinho;

  select decrypted_secret into chave from vault.decrypted_secrets where name = 'resend_api_key';
  if chave is null then return 0; end if;
  select value into remetente from settings where key = 'email_from';
  remetente := coalesce(remetente, 'Ágora <nao-responda@mail.novaagora.org>');

  -- 2. Um lote só, de até 50, num pedido (a Resend aceita 10 pedidos por segundo; as filas do Auth
  --    usam no máximo 5 por minuto, então sobra folga).
  select array_agg(x.id order by x.created_at),
         jsonb_agg(jsonb_build_object('from', remetente, 'to', jsonb_build_array(x.to_email), 'subject', x.subject,
                                      'text', x.body, 'html', email_html(x.subject, x.body, x.kind)) order by x.created_at)
    into ids, lote
    from (select * from email_outbox where sent_at is null and error is null and not sozinho order by created_at limit 50) x;
  if ids is not null then
    req := net.http_post(
      url := 'https://api.resend.com/emails/batch',
      headers := jsonb_build_object('Authorization', 'Bearer ' || chave, 'Content-Type', 'application/json'),
      body := lote,
      timeout_milliseconds := 20000);
    update email_outbox set sent_at = now(), pedido_id = req where id = any (ids);
    n := array_length(ids, 1);
  end if;

  -- 3. Os que vieram de um lote recusado: um a um, até 3 por minuto.
  for m in select * from email_outbox where sent_at is null and error is null and sozinho order by created_at limit 3 loop
    req := net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || chave, 'Content-Type', 'application/json'),
      body := jsonb_build_object('from', remetente, 'to', jsonb_build_array(m.to_email), 'subject', m.subject,
                                 'text', m.body, 'html', email_html(m.subject, m.body, m.kind)),
      timeout_milliseconds := 20000);
    update email_outbox set sent_at = now(), pedido_id = req where id = m.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function send_pending_emails() from public, anon, authenticated;

-- A cada minuto (antes: a cada 10).
select cron.alter_job((select jobid from cron.job where jobname = 'agora-emails'), schedule := '* * * * *');

-- ---------- 3. Painel da equipe ----------

/**
 * Situação dos e-mails: resumo, contas sem confirmar, fila de cadastro, os últimos e-mails do sistema e,
 * com p_busca, as contas cujo e-mail ou nome contém o termo (com os últimos envios de cada uma).
 */
create or replace function staff_emails(p_busca text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  termo text := nullif(btrim(lower(coalesce(p_busca, ''))), '');
begin
  perform require_role(array['acolhimento', 'membros']);
  return jsonb_build_object(
    'resumo', jsonb_build_object(
      'contas_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
      'confirmadas_7d', (select count(*) from auth.users where created_at > now() - interval '7 days' and email_confirmed_at is not null),
      'pendentes', (select count(*) from auth.users where email_confirmed_at is null),
      'confirmar_min', (select round(extract(epoch from percentile_cont(0.5) within group (order by email_confirmed_at - coalesce(confirmation_sent_at, created_at))) / 60, 1)
                          from auth.users where created_at > now() - interval '7 days' and email_confirmed_at is not null),
      'fila', (select count(*) from fila_cadastro where enviado_em is null and erro is null),
      'aguardando', (select count(*) from email_outbox where error is null and (sent_at is null or pedido_id is not null)),
      'erros_7d', (select count(*) from email_outbox where error is not null and created_at > now() - interval '7 days'),
      'enviados_24h', (select count(*) from email_outbox where entregue_em > now() - interval '24 hours'),
      'atraso_min', (select round(extract(epoch from percentile_cont(0.5) within group (order by entregue_em - created_at)) / 60, 1)
                       from email_outbox where entregue_em > now() - interval '24 hours')),
    'pendentes', coalesce((select jsonb_agg(x order by x ->> 'criada' desc) from (
        select jsonb_build_object('id', u.id, 'email', u.email, 'nome', coalesce(nullif(p.name, ''), u.raw_user_meta_data ->> 'name'),
                                  'criada', u.created_at, 'enviado', u.confirmation_sent_at, 'acesso_enviado', u.recovery_sent_at) as x
          from auth.users u left join profiles p on p.id = u.id
         where u.email_confirmed_at is null
         order by u.created_at desc limit 300) y), '[]'::jsonb),
    'fila', coalesce((select jsonb_agg(jsonb_build_object('nome', f.nome, 'email', f.email, 'criado', f.criado_em,
                                                          'enviado', f.enviado_em, 'erro', f.erro, 'assinou', f.prioridade > 0) order by f.criado_em desc)
                        from (select * from fila_cadastro where enviado_em is null or erro is not null or criado_em > now() - interval '2 days'
                               order by criado_em desc limit 100) f), '[]'::jsonb),
    'recentes', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'para', o.to_email, 'nome', coalesce(nullif(p.nickname, ''), p.name),
                                  'assunto', o.subject, 'tipo', o.kind, 'criado', o.created_at, 'entregue', o.entregue_em,
                                  'tentativas', o.tentativas, 'erro', o.error,
                                  'estado', case when o.error is not null then 'erro' when o.entregue_em is not null then 'entregue'
                                                 when o.pedido_id is not null and o.sent_at is not null then 'enviando' else 'aguardando' end) order by o.created_at desc)
                            from (select * from email_outbox order by created_at desc limit 150) o
                            left join profiles p on p.id = o.profile_id), '[]'::jsonb),
    'busca', case when termo is null or length(termo) < 3 then null else coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('id', u.id, 'email', u.email, 'nome', coalesce(nullif(p.name, ''), u.raw_user_meta_data ->> 'name'),
                 'criada', u.created_at, 'confirmada', u.email_confirmed_at, 'ultimo_login', u.last_sign_in_at,
                 'confirmacao_enviada', u.confirmation_sent_at, 'acesso_enviado', u.recovery_sent_at,
                 'emails', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'assunto', o.subject, 'criado', o.created_at,
                                       'entregue', o.entregue_em, 'erro', o.error) order by o.created_at desc)
                                     from (select * from email_outbox o2 where lower(o2.to_email) = lower(u.email) order by o2.created_at desc limit 5) o), '[]'::jsonb)) as x
          from auth.users u left join profiles p on p.id = u.id
         where lower(u.email) like '%' || termo || '%' or lower(coalesce(p.name, u.raw_user_meta_data ->> 'name', '')) like '%' || termo || '%'
         order by u.created_at desc limit 20) y), '[]'::jsonb) end);
end;
$$;

/** Pede ao Auth um e-mail para a conta: 'signup' (confirmação de novo) ou 'recover' (link de acesso). */
create or replace function staff_pedir_email_auth(p_user uuid, p_tipo text) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  base  constant text := 'https://okjqibsdatyozuqwqpxg.supabase.co';
  -- Chave pública (anon), a mesma do config.js do site.
  anon  constant text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ranFpYnNkYXR5b3p1cXdxcHhnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NzQ3ODgsImV4cCI6MjExMTQ1MDc4OH0.kpxRZfb_NSUO6dbXzdROgeX_-ZtfoNd9ZaKgeXxAggg';
  u auth.users;
  req bigint;
begin
  perform require_role(array['acolhimento', 'membros']);
  select * into u from auth.users where id = p_user;
  if u.id is null then raise exception 'Conta não encontrada.' using errcode = 'P0002'; end if;
  if p_tipo = 'signup' then
    if u.email_confirmed_at is not null then
      raise exception 'Este e-mail já está confirmado. Use "Enviar link de acesso".' using errcode = '22023';
    end if;
    req := net.http_post(
      url := base || '/auth/v1/resend?redirect_to=https://novaagora.org/portal.html',
      headers := jsonb_build_object('apikey', anon, 'Authorization', 'Bearer ' || anon, 'Content-Type', 'application/json'),
      body := jsonb_build_object('type', 'signup', 'email', u.email));
  elsif p_tipo = 'recover' then
    req := net.http_post(
      url := base || '/auth/v1/recover?redirect_to=https://novaagora.org/entrar.html',
      headers := jsonb_build_object('apikey', anon, 'Authorization', 'Bearer ' || anon, 'Content-Type', 'application/json'),
      body := jsonb_build_object('email', u.email));
  else
    raise exception 'Tipo inválido.' using errcode = '22023';
  end if;
  insert into audit_log (actor, table_name, op, row_id, new_data)
  values (auth.uid(), 'auth.users', 'email_' || p_tipo, p_user::text, jsonb_build_object('pedido', req));
  return req;
end;
$$;

/** O resultado de um pedido feito pelo painel: {pronto, ok, mensagem}. */
create or replace function staff_resultado_pedido(p_pedido bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  h record;
begin
  perform require_role(array['acolhimento', 'membros']);
  if not exists (select 1 from audit_log where op like 'email\_%' and new_data ->> 'pedido' = p_pedido::text) then
    raise exception 'Pedido não encontrado.' using errcode = 'P0002';
  end if;
  select status_code, content, error_msg into h from net._http_response where id = p_pedido;
  if not found then return jsonb_build_object('pronto', false); end if;
  begin
    return jsonb_build_object('pronto', true, 'ok', h.status_code between 200 and 299,
    'mensagem', case when h.status_code = 429 then 'O Auth pede um intervalo entre envios para a mesma pessoa. Tente de novo em um minuto.'
                     when h.status_code between 200 and 299 then null
                     else left(coalesce(h.content::jsonb ->> 'msg', h.content::jsonb ->> 'message', h.error_msg, 'Falhou.'), 200) end);
  exception when others then
    return jsonb_build_object('pronto', true, 'ok', h.status_code between 200 and 299, 'mensagem', 'Falhou.');
  end;
end;
$$;

/** Põe de novo na fila um e-mail do sistema (cópia nova, com o mesmo texto). */
create or replace function staff_reenviar_email(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  novo uuid;
begin
  perform require_role(array['acolhimento', 'membros']);
  insert into email_outbox (profile_id, to_email, subject, body, kind)
  select profile_id, to_email, subject, body, kind from email_outbox where id = p_id
  returning id into novo;
  if novo is null then raise exception 'E-mail não encontrado.' using errcode = 'P0002'; end if;
  insert into audit_log (actor, table_name, op, row_id, new_data) values (auth.uid(), 'email_outbox', 'reenviar', p_id::text, jsonb_build_object('novo', novo));
  return novo;
end;
$$;

revoke execute on function email_html_escapa(text), email_html_botao(text), email_html_rotulo(text), email_html(text, text, text),
  staff_emails(text), staff_pedir_email_auth(uuid, text), staff_resultado_pedido(bigint), staff_reenviar_email(uuid) from public, anon;
grant execute on function staff_emails(text), staff_pedir_email_auth(uuid, text), staff_resultado_pedido(bigint), staff_reenviar_email(uuid) to authenticated;

commit;
