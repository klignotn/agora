-- =====================================================================
-- E-mails da escola: boas-vindas, resgate e aviso de pagamento.
--
--  * Boas-vindas: dias 0, 1, 3, 7 e 14 depois da confirmação do e-mail. Só para contas
--    confirmadas depois desta migração (settings.jornada_desde), para não surpreender quem já está.
--  * Resgate: quem está "esfriando" e parou o ofício há 7 dias ou mais, com a pergunta do grau; no
--    máximo um a cada 30 dias. A equipe já vê essas pessoas no painel, em "Para cuidar".
--  * Pagamento: aviso 2 dias depois do vencimento e outro quando a assinatura pausa (vencimento + 8).
--
-- Boas-vindas e resgate respeitam profiles.emails_escola (desliga em Perfil → Meus dados).
-- Tudo sai pela fila (email_outbox) e conta no teto de emails_disponiveis() (no máximo 250 por hora):
-- a função deixa 100 envios de folga para as confirmações de cadastro e manda no máximo 80 por
-- rodada. Fora do dia 0, só das 9h às 21h.
-- =====================================================================

alter table profiles add column emails_escola boolean not null default true;
grant update (emails_escola) on profiles to authenticated;

insert into settings (key, value) values ('jornada_desde', now()::text)
on conflict (key) do nothing;

create or replace function enviar_jornada() returns int
language plpgsql security definer set search_path = public as $$
declare
  hoje constant date := today_br();
  diurno constant boolean := extract(hour from now() at time zone 'America/Sao_Paulo') between 9 and 20;
  desde constant timestamptz := coalesce((select value::timestamptz from settings where key = 'jornada_desde'), now());
  site constant text := 'https://novaagora.org';
  rodape constant text := E'\n\nÁgora · escola livre de filosofia, religiões e esoterismo\n'
    || E'Para não receber mais estes e-mails da escola, desligue em Perfil → Meus dados: https://novaagora.org/perfil.html';
  bolsa constant text := 'Se o dinheiro está curto, há bolsas integrais e parciais: peça no Discord, https://discord.com/invite/agoraobscur.';
  vagas int := least(emails_disponiveis() - 100, 80);
  n int := 0;
  r record;
  etapa int;
  ola text;
  oficios int;
  assina boolean;
  pratica boolean;
  assunto text;
  corpo text;
begin
  if vagas <= 0 then return 0; end if;

  -- ---------- 1. Pagamento (só de dia): aviso no vencimento + 2 e quando a assinatura pausa ----------
  if diurno then
    for r in
      select m.id, m.email, m.name, m.profile_id, m.paid_until,
             case when m.status = 'inadimplente' then 'pausa' else 'aviso' end as tipo
        from members m
       where m.price > 0 and m.paid_until is not null
         and ((m.status = 'ativo' and m.paid_until between hoje - 5 and hoje - 2)
           or (m.status = 'inadimplente' and m.paid_until >= hoje - 15))
         and not exists (select 1 from email_outbox e
                          where e.kind = format('cobranca:%s:%s:%s', m.id, m.paid_until,
                                                case when m.status = 'inadimplente' then 'pausa' else 'aviso' end))
       limit vagas
    loop
      ola := coalesce('Olá, ' || nullif(split_part(trim(r.name), ' ', 1), '') || '.', 'Olá.');
      if r.tipo = 'aviso' then
        assunto := 'Pagamento da assinatura pendente';
        corpo := format(E'%s\n\nNão encontramos o pagamento do ciclo que venceu em %s. Se foi esquecimento, a fatura está no e-mail do Asaas, o sistema de cobrança da Ágora.\n\n'
                        'O acesso de assinante continua até %s. Depois disso, a assinatura fica pausada até o pagamento.\n\n%s\n\nSe você já pagou, pode desconsiderar este e-mail.\n\nÁgora',
                        ola, to_char(r.paid_until, 'DD/MM'), to_char(r.paid_until + 7, 'DD/MM'), bolsa);
      else
        assunto := 'Sua assinatura foi pausada';
        corpo := format(E'%s\n\nComo o pagamento do último ciclo não chegou, a assinatura foi pausada. A conta continua aberta, com os graus gratuitos, o diário e tudo o que você já escreveu.\n\n'
                        'Para voltar, pague a fatura que chegou pelo Asaas ou assine de novo: %s/assinar.html\n\n%s\n\nÁgora',
                        ola, site, bolsa);
      end if;
      insert into email_outbox (profile_id, to_email, subject, body, kind)
      values (r.profile_id, r.email, assunto, corpo, format('cobranca:%s:%s:%s', r.id, r.paid_until, r.tipo));
      n := n + 1;
      vagas := vagas - 1;
    end loop;
  end if;

  -- ---------- 2. Boas-vindas: dias 0, 1, 3, 7 e 14 ----------
  for r in
    select p.id, p.name, p.nickname, p.grade_level,
           hoje - (u.email_confirmed_at at time zone 'America/Sao_Paulo')::date as dias
      from profiles p join auth.users u on u.id = p.id
     where p.emails_escola and u.email_confirmed_at >= desde and u.email_confirmed_at > now() - interval '16 days'
     order by u.email_confirmed_at
  loop
    exit when vagas <= 0;
    select max(d) into etapa from unnest(array[0, 1, 3, 7, 14]) d where d <= r.dias;
    -- Etapa perdida há mais de um dia fica para trás; fora do dia 0, só de dia.
    continue when etapa is null or r.dias - etapa > 1 or (etapa > 0 and not diurno);
    continue when exists (select 1 from email_outbox e where e.profile_id = r.id and e.kind = 'jornada:' || etapa);

    ola := coalesce('Olá, ' || coalesce(nullif(trim(r.nickname), ''), nullif(split_part(trim(r.name), ' ', 1), '')) || '.', 'Olá.');
    oficios := (select count(*) from daily_offices o where o.profile_id = r.id and o.completed_at is not null);
    assina := exists (select 1 from members m where m.profile_id = r.id and m.status = 'ativo');
    pratica := nivel_pratica(r.grade_level) >= 1;

    if etapa = 0 then
      assunto := 'Sua conta na Ágora está pronta';
      corpo := ola || E'\n\nSua conta na Ágora está pronta. Você começa no grau 0, a Ágora aberta.\n\n'
        || case when pratica
             then E'O ofício do dia fica no topo do portal: uma leitura, uma prática e uma linha no diário.\n' || site || '/portal.html#oficio'
             else E'As leituras do seu grau estão no portal:\n' || site || '/portal.html' end
        || E'\n\nNa lua cheia, a Porta de Prata acolhe quem chegou no mês. A próxima data está no portal.';
    elsif etapa = 1 then
      assunto := case when oficios > 0 then 'O primeiro ofício já foi' else 'O ofício de hoje está esperando' end;
      corpo := ola || E'\n\n' || case
        when oficios > 0 then E'Você já completou o primeiro ofício. O que conta é o ritmo: um pouco todo dia. '
          || E'No perfil, escolha um horário fixo e, se quiser, ligue o lembrete por e-mail.\n' || site || '/perfil.html'
        when pratica then E'O ofício de hoje está no portal: uma leitura, uma prática e uma linha no diário. '
          || E'A leitura de cada dia só fica aberta naquele dia, até as 23h59.\n' || site || '/portal.html#oficio'
        else E'As leituras do seu grau estão no portal, com a referência de cada texto.\n' || site || '/portal.html' end;
    elsif etapa = 3 then
      assunto := 'Como a Ágora estuda';
      corpo := ola || E'\n\nNa Ágora, a leitura vem direto das fontes, e toda leitura indicada tem referência pública: '
        || E'o que se estuda aqui pode ser conferido por qualquer pessoa.\n\n'
        || E'O percurso tem oito etapas, de Platão a Agrippa. Cada grau tem as suas leituras, e a escada sobe na data dos selos, '
        || E'para quem cumpriu o que o grau pede. O que falta para o seu está no portal.\n' || site || '/portal.html';
    elsif etapa = 7 then
      assunto := 'Uma semana na Ágora';
      corpo := ola || E'\n\nFaz uma semana que você chegou. '
        || case when oficios >= 3 then format('Você já completou o ofício em %s dias. ', oficios) else '' end
        || E'Na lua cheia acontece a Porta de Prata, às 21h: a escola acolhe quem chegou no mês e abre o módulo seguinte. '
        || E'A data está no portal.\n' || site || '/portal.html'
        || case when assina then '' else E'\n\nQuando quiser seguir do grau II em diante, a assinatura custa R$ 29,90 por mês, ou R$ 299 por ano.\n'
          || site || '/assinar.html' end;
    else
      if assina then
        assunto := 'Duas semanas na Ágora';
        corpo := ola || E'\n\nObrigado por assinar e sustentar a escola. O grupo dos assinantes no WhatsApp e Magia na Prática estão no portal.\n'
          || site || '/portal.html';
      else
        assunto := 'O que a assinatura abre';
        corpo := ola || E'\n\nOs graus 0 e I continuam gratuitos. A assinatura abre:\n\n'
          || E'· a escada inteira, do grau II em diante, com os Cadernos de Instrução;\n'
          || E'· os textos de apoio de cada lua cheia, em PDF e em áudio, e as aulas para assinantes;\n'
          || E'· Magia na Prática: o ritual do mês com áudio, oficinas e a biblioteca;\n'
          || E'· o grupo dos assinantes no WhatsApp.\n\n'
          || E'R$ 29,90 por mês, ou R$ 299 por ano. Cancelamento livre.\n' || site || '/assinar.html\n\n' || bolsa;
      end if;
    end if;

    perform queue_email(r.id, assunto, corpo || rodape, 'jornada:' || etapa);
    n := n + 1;
    vagas := vagas - 1;
  end loop;

  -- ---------- 3. Resgate (só de dia): esfriando, sem ofício há 7 dias ou mais ----------
  if diurno and vagas > 0 then
    for r in
      select p.id, p.name, p.nickname, g.journal_question as pergunta
        from profiles p left join grades g on g.level = p.grade_level
       where p.emails_escola and p.assiduidade_nivel = 'esfriando' and nivel_pratica(p.grade_level) >= 1
         and exists (select 1 from daily_offices o where o.profile_id = p.id and o.completed_at is not null
                        and o.date between hoje - 45 and hoje - 7)
         and not exists (select 1 from daily_offices o where o.profile_id = p.id and o.date > hoje - 7)
         and not exists (select 1 from email_outbox e where e.profile_id = p.id and e.kind like 'resgate:%'
                            and e.created_at > now() - interval '30 days')
       limit vagas
    loop
      ola := coalesce('Olá, ' || coalesce(nullif(trim(r.nickname), ''), nullif(split_part(trim(r.name), ' ', 1), '')) || '.', 'Olá.');
      perform queue_email(r.id, 'O ofício continua no mesmo lugar',
        ola || E'\n\nFaz alguns dias que o seu ofício está parado. Sem cobrança: a escola é livre, e o ritmo é seu.\n\n'
            || coalesce(E'Se ajudar a recomeçar, a pergunta do seu grau: ' || nullif(trim(r.pergunta), '') || E'\nUma linha no diário já conta.\n\n', '')
            || E'Quando quiser voltar, a leitura de hoje está no portal. Ajuda escolher um horário fixo no perfil e ligar o lembrete.\n'
            || site || '/portal.html#oficio' || rodape,
        'resgate:' || hoje);
      n := n + 1;
    end loop;
  end if;

  return n;
end;
$$;

revoke execute on function enviar_jornada() from public, anon, authenticated;

select cron.schedule('agora-jornada', '*/30 * * * *', $$select public.enviar_jornada()$$);
