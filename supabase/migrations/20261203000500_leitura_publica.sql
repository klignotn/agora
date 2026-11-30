-- =====================================================================
-- Leitura do dia aberta (página leitura-do-dia.html): o texto de hoje, com o contexto e a fonte,
-- para qualquer pessoa, inclusive sem conta.
--
-- A regra do ofício continua valendo: a leitura só existe no dia dela (fuso de Brasília). Ontem e
-- amanhã seguem fechados, e daqui não saem o fragmento raro da lunação, os ritos nem os selos.
-- Quem tem conta e faz o ofício guarda o texto no Florilégio; a página aberta não guarda nada.
-- =====================================================================

create or replace function leitura_publica() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'date', today_br(),
    'planet', planeta_do_dia(today_br()),
    'reading', (select jsonb_build_object('title', d.title, 'context', d.context, 'body', d.body, 'source', d.source, 'planet', d.planet)
                  from daily_readings d
                 where d.date = today_br() and d.kind = 'dia'));
$$;

revoke execute on function leitura_publica() from public;
grant execute on function leitura_publica() to anon, authenticated;
