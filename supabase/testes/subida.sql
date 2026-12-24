-- Subida de grau: na Porta de Prata, quem está no Grau 0 desde antes do dia entra no Grau I sem outro
-- requisito; quem criou a conta no próprio dia espera a próxima; do Grau I em diante, os requisitos valem.
-- Termina em rollback: nada fica gravado.
--
-- Rodar: veja supabase/testes/README.md.

begin;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated', 'antes@example.invalid', now(), '{}', '{"name": "Antes"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-0000000000a2', 'authenticated', 'authenticated', 'nodia@example.invalid', now(), '{}', '{"name": "No dia"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-0000000000a3', 'authenticated', 'authenticated', 'mystes@example.invalid', now(), '{}', '{"name": "Mystes"}', now(), now());

do $$
declare
  porta date;
  selo  date;
begin
  select min(date) into porta from meetings where name !~* 'selo|oitava';
  select min(date) into selo from meetings where name ~* 'selo|oitava';
  if porta is null or selo is null then raise exception 'faltam encontros em meetings'; end if;

  update profiles set grade_level = 1 where id = 'a2000000-0000-4000-8000-0000000000a3';
  update profiles set grade_since = ((porta - 1) + time '20:00') at time zone 'America/Sao_Paulo' where id in ('a2000000-0000-4000-8000-0000000000a1', 'a2000000-0000-4000-8000-0000000000a3');
  update profiles set grade_since = (porta + time '15:00') at time zone 'America/Sao_Paulo' where id = 'a2000000-0000-4000-8000-0000000000a2';

  if not (requirements_for('a2000000-0000-4000-8000-0000000000a1') ->> 'ready')::boolean then
    raise exception 'o Grau 0 não pode ter requisito além da Porta de Prata: %', requirements_for('a2000000-0000-4000-8000-0000000000a1') -> 'items';
  end if;

  if pergunta_do_mes(1, 2) <> 'Que porta eu pedi para abrir?' then raise exception 'a pergunta do 1.2 é a da lua: %', pergunta_do_mes(1, 2); end if;
  if pergunta_do_mes(2, 1) is distinct from (select journal_question from grades where level = 2) then raise exception 'sem pergunta da lua vale a do grau'; end if;

  perform promote_due(porta);
  if (select grade_level from profiles where id = 'a2000000-0000-4000-8000-0000000000a1') <> 1 then raise exception 'quem chegou antes devia entrar no Grau I'; end if;
  if (select subgrade_for(grade_level, grade_since) from profiles where id = 'a2000000-0000-4000-8000-0000000000a1') <> 1 then raise exception 'quem entra começa no 1.1'; end if;
  if (select grade_level from profiles where id = 'a2000000-0000-4000-8000-0000000000a2') <> 0 then raise exception 'quem chegou no dia espera a próxima Porta de Prata'; end if;

  perform promote_due(selo);
  if (select grade_level from profiles where id = 'a2000000-0000-4000-8000-0000000000a3') <> 1 then raise exception 'sem cumprir os requisitos ninguém passa do Grau I'; end if;
end;
$$;

rollback;
