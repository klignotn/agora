-- Regras de acesso (RLS) e as RPCs mais sensíveis. Cria três pessoas de teste (A, B e C), age
-- como cada uma e confere o que ela consegue ver e fazer. Cada bloco falha com uma mensagem clara
-- se a regra quebrar. Termina em rollback: nada fica gravado, nem as pessoas de teste.
--
-- Rodar: veja supabase/testes/README.md.

begin;

-- Pessoas de teste ------------------------------------------------------------------------------
-- O trigger on_auth_user_created cria o perfil de cada uma (Grau 0, sem papel na equipe).
insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-4000-8000-0000000000aa', 'authenticated',
   'authenticated', 'teste-a@example.invalid', now(), '{}', '{"name": "Teste A"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-0000000000bb', 'authenticated',
   'authenticated', 'teste-b@example.invalid', now(), '{}', '{"name": "Teste B"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'c0000000-0000-4000-8000-0000000000cc', 'authenticated',
   'authenticated', 'teste-c@example.invalid', now(), '{}', '{"name": "Teste C"}', now(), now());

-- A vai para o Grau I (monografia e sala do grau); B e C ficam no Grau 0.
update profiles set grade_level = 1, grade_since = now() where id = 'a0000000-0000-4000-8000-0000000000aa';

-- 1. Diário: cada um só vê, cria e altera o que é seu ------------------------------------------
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-0000000000aa", "role": "authenticated"}', true);
set local role authenticated;
insert into journal_entries (profile_id, grade_level, kind, body)
values ('a0000000-0000-4000-8000-0000000000aa', 1, 'grau', 'nota de teste de A');

select set_config('request.jwt.claims', '{"sub": "b0000000-0000-4000-8000-0000000000bb", "role": "authenticated"}', true);
do $$
declare n int;
begin
  select count(*) into n from journal_entries where profile_id = 'a0000000-0000-4000-8000-0000000000aa';
  if n <> 0 then raise exception 'diário: B vê % entrada(s) de A', n; end if;

  update journal_entries set body = 'alterado por B' where profile_id = 'a0000000-0000-4000-8000-0000000000aa';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'diário: B alterou % entrada(s) de A', n; end if;

  begin
    insert into journal_entries (profile_id, grade_level, kind, body)
    values ('a0000000-0000-4000-8000-0000000000aa', 0, 'grau', 'escrito por B no diário de A');
    raise exception 'diário: B escreveu no diário de A';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-0000000000aa", "role": "authenticated"}', true);
do $$
declare n int;
begin
  select count(*) into n from journal_entries;
  if n <> 1 then raise exception 'diário: A deveria ver só a sua entrada, vê %', n; end if;
end $$;

reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
do $$
begin
  begin
    perform count(*) from journal_entries;
    raise exception 'anon: leu journal_entries';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from profiles;
    raise exception 'anon: leu profiles';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 2. Estudo do tarô: a aba Leituras do diário lê a tabela direto -------------------------------
insert into tarot_estudo (profile_id, numero, nota)
select p, (select min(numero) from tarot_aulas), 'nota de teste'
  from unnest(array['a0000000-0000-4000-8000-0000000000aa', 'b0000000-0000-4000-8000-0000000000bb']::uuid[]) p
 where exists (select 1 from tarot_aulas);

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-0000000000aa", "role": "authenticated"}', true);
set local role authenticated;
do $$
declare total int; minhas int;
begin
  -- Sem o grant de leitura, esta consulta dá "permission denied" (o erro de 20261216000000).
  select count(*), count(*) filter (where profile_id = 'a0000000-0000-4000-8000-0000000000aa')
    into total, minhas from tarot_estudo;
  if total <> minhas then raise exception 'tarô: A vê % linha(s) de outras pessoas', total - minhas; end if;
  if exists (select 1 from tarot_aulas) and minhas <> 1 then
    raise exception 'tarô: A deveria ver a sua nota, vê %', minhas;
  end if;
end $$;

-- 3. Perfis: quem está logado lê só o próprio id; o resto vem pelas RPCs ------------------------
do $$
declare n int;
begin
  select count(*) into n from profiles;
  if n <> 1 then raise exception 'perfis: A deveria ver só o próprio perfil, vê %', n; end if;
  begin
    perform name from profiles;
    raise exception 'perfis: A leu a coluna name direto da tabela';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 4. Monografia: a pessoa não aprova a própria nem mexe depois de enviar -----------------------
do $$
begin
  begin
    insert into member_monographs (profile_id, grade_level, title, body, status)
    values ('a0000000-0000-4000-8000-0000000000aa', 1, 'Teste', 'texto curto', 'passa');
    raise exception 'monografia: A criou uma monografia já aprovada';
  exception when insufficient_privilege then null;
  end;
end $$;

insert into member_monographs (profile_id, grade_level, title, body, status)
values ('a0000000-0000-4000-8000-0000000000aa', 1, 'Teste', 'texto curto', 'rascunho');

do $$
begin
  begin
    update member_monographs set status = 'passa' where profile_id = 'a0000000-0000-4000-8000-0000000000aa';
    raise exception 'monografia: A aprovou a própria monografia';
  exception when insufficient_privilege then null;
  end;
  begin
    update member_monographs set status = 'enviada' where profile_id = 'a0000000-0000-4000-8000-0000000000aa';
    raise exception 'monografia: A enviou com menos palavras que o mínimo do grau';
  exception when check_violation then null;
  end;
end $$;

-- Como o sistema (sem usuário), marca como enviada; depois disso A não pode mais alterar.
reset role;
select set_config('request.jwt.claims', '', true);
update member_monographs set status = 'enviada', submitted_at = now()
 where profile_id = 'a0000000-0000-4000-8000-0000000000aa';

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-0000000000aa", "role": "authenticated"}', true);
set local role authenticated;
do $$
begin
  begin
    update member_monographs set title = 'Outro título' where profile_id = 'a0000000-0000-4000-8000-0000000000aa';
    raise exception 'monografia: A alterou a monografia depois de enviada';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claims', '{"sub": "b0000000-0000-4000-8000-0000000000bb", "role": "authenticated"}', true);
do $$
declare n int;
begin
  select count(*) into n from member_monographs where profile_id = 'a0000000-0000-4000-8000-0000000000aa';
  if n <> 0 then raise exception 'monografia: B vê a monografia de A'; end if;
end $$;

-- 5. Mensagens: a particular só para as duas pessoas; a sala do grau só para quem está nele ------
reset role;
select set_config('request.jwt.claims', '', true);
insert into mensagens (autor, para, corpo)
values ('a0000000-0000-4000-8000-0000000000aa', 'b0000000-0000-4000-8000-0000000000bb', 'particular de teste');
insert into mensagens (autor, grau, corpo)
values ('a0000000-0000-4000-8000-0000000000aa', 1, 'sala do Grau I (teste)');

select set_config('request.jwt.claims', '{"sub": "b0000000-0000-4000-8000-0000000000bb", "role": "authenticated"}', true);
set local role authenticated;
do $$
declare particular int; sala int;
begin
  select count(*) filter (where para is not null), count(*) filter (where grau = 1)
    into particular, sala from mensagens where autor = 'a0000000-0000-4000-8000-0000000000aa';
  if particular <> 1 then raise exception 'mensagens: B não vê a particular que recebeu'; end if;
  if sala <> 0 then raise exception 'mensagens: B (Grau 0) vê a sala do Grau I'; end if;
end $$;

select set_config('request.jwt.claims', '{"sub": "c0000000-0000-4000-8000-0000000000cc", "role": "authenticated"}', true);
do $$
declare n int;
begin
  select count(*) into n from mensagens where autor = 'a0000000-0000-4000-8000-0000000000aa';
  if n <> 0 then raise exception 'mensagens: C vê % mensagem(ns) de A que não são para C', n; end if;
end $$;

select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-0000000000aa", "role": "authenticated"}', true);
do $$
declare n int;
begin
  select count(*) into n from mensagens where autor = 'a0000000-0000-4000-8000-0000000000aa';
  if n <> 2 then raise exception 'mensagens: A deveria ver as 2 que escreveu, vê %', n; end if;
end $$;

-- 6. Papéis da equipe e RPCs do painel ----------------------------------------------------------
do $$
begin
  if has_role(array['membros']) then raise exception 'has_role: A, sem papel, passou como membros'; end if;
  if is_staff() then raise exception 'is_staff: A, sem papel, passou como equipe'; end if;
  begin
    perform staff_members(null, null);
    raise exception 'staff_members: A, sem papel, listou os membros';
  exception when insufficient_privilege then null;
  end;
  begin
    perform staff_set_password('b0000000-0000-4000-8000-0000000000bb', repeat('x', 12));
    raise exception 'staff_set_password: A, sem papel, redefiniu uma senha';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
select set_config('request.jwt.claims', '', true);
insert into staff_roles (profile_id, role) values
  ('b0000000-0000-4000-8000-0000000000bb', 'membros'),
  ('c0000000-0000-4000-8000-0000000000cc', 'fundador');

select set_config('request.jwt.claims', '{"sub": "b0000000-0000-4000-8000-0000000000bb", "role": "authenticated"}', true);
set local role authenticated;
do $$
begin
  if not has_role(array['membros']) then raise exception 'has_role: B não passou como membros'; end if;
  if has_role(array['ritos']) then raise exception 'has_role: B (membros) passou como ritos'; end if;
  if not is_staff() then raise exception 'is_staff: B, com papel, não passou como equipe'; end if;
  -- A senha de quem é da equipe só o fundador redefine (20261215000000_redefinir_senha).
  begin
    perform staff_set_password('c0000000-0000-4000-8000-0000000000cc', repeat('x', 12));
    raise exception 'staff_set_password: B (membros) redefiniu a senha de alguém da equipe';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claims', '{"sub": "c0000000-0000-4000-8000-0000000000cc", "role": "authenticated"}', true);
do $$
begin
  if not has_role(array['ritos']) then raise exception 'has_role: o fundador não passou em ritos'; end if;
end $$;

reset role;
select 'rls.sql: ok' as resultado;

rollback;
