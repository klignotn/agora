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

-- 9. Níveis, cursos e criadores (20261216000300) ------------------------------------------------
-- A assina a Tutoria VIP; B (que sai da equipe) é criador, com um curso publicado de uma aula
-- fechada e uma aberta.
reset role;
select set_config('request.jwt.claims', '', true);
delete from staff_roles where profile_id = 'b0000000-0000-4000-8000-0000000000bb';
insert into members (name, email, whatsapp, plan, payment_method, price, status, age_confirmed_at, profile_id, paid_until)
values ('Teste A', 'teste-a@example.invalid', '5511987654321', 'vip', 'cartao', 899.90, 'ativo', now(),
        'a0000000-0000-4000-8000-0000000000aa', today_br() + 30);
insert into criadores (profile_id, nome_publico) values ('b0000000-0000-4000-8000-0000000000bb', 'Teste B');
insert into cursos (id, slug, titulo, criador_id, preco, status, publicado_em, ordem_criador)
values ('d0000000-0000-4000-8000-0000000000dd', 'teste-curso', 'Curso de teste', 'b0000000-0000-4000-8000-0000000000bb',
        100, 'publicado', now(), 1);
insert into curso_aulas (curso_id, posicao, titulo, youtube_id, aberta) values
  ('d0000000-0000-4000-8000-0000000000dd', 1, 'Aula aberta', 'aaaaaaaaaaa', true),
  ('d0000000-0000-4000-8000-0000000000dd', 2, 'Aula fechada', 'bbbbbbbbbbb', false);

-- Sem login: vê a vitrine e o curso (só o vídeo da aula aberta), pede as fontes; não lê as tabelas.
set local role anon;
do $$
declare
  v jsonb;
begin
  v := curso_publico('teste-curso');
  if v is null then raise exception 'curso_publico: o anon não viu o curso publicado'; end if;
  if (select count(*) from jsonb_array_elements(v -> 'aulas') a where a ->> 'youtube_id' is not null) <> 1 then
    raise exception 'curso_publico: o anon viu o vídeo de uma aula fechada';
  end if;
  if jsonb_array_length(vitrine_cursos()) < 1 then raise exception 'vitrine_cursos: o curso publicado não apareceu'; end if;
  perform pedir_fontes('teste-lead@example.invalid', true, 'teste');
  begin
    perform pedir_fontes('teste-lead2@example.invalid', false, 'teste');
    raise exception 'pedir_fontes: aceitou sem consentimento';
  exception when sqlstate '22023' then null;
  end;
  begin
    perform meu_nivel();
    raise exception 'meu_nivel: o anon chamou';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from cursos;
    raise exception 'cursos: o anon leu a tabela direto';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A (VIP): nível vip, 25% de desconto e o curso do trimestre; depois do crédito, vê as duas aulas.
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-0000000000aa", "role": "authenticated"}', true);
set local role authenticated;
do $$
declare
  v jsonb;
begin
  v := meu_nivel();
  if v ->> 'nivel' <> 'vip' or (v ->> 'desconto_cursos')::int <> 25 or not (v ->> 'credito_curso')::boolean then
    raise exception 'meu_nivel: o VIP não veio com nível, desconto e crédito (%)', v;
  end if;
  perform resgatar_curso_com_credito('teste-curso');
  v := curso_publico('teste-curso');
  if not (v ->> 'acesso')::boolean
     or (select count(*) from jsonb_array_elements(v -> 'aulas') a where a ->> 'youtube_id' is not null) <> 2 then
    raise exception 'curso_publico: depois do crédito, o VIP não viu as aulas';
  end if;
  if (meu_nivel() ->> 'credito_curso')::boolean then raise exception 'meu_nivel: o crédito do trimestre continuou livre'; end if;
  begin
    perform criador_salvar_curso(null, 'Curso alheio', '', '', 'curso', 50);
    raise exception 'criador_salvar_curso: quem não é criador criou um curso';
  exception when insufficient_privilege then null;
  end;
  begin
    perform staff_cursos();
    raise exception 'staff_cursos: quem não é da equipe abriu';
  exception when insufficient_privilege then null;
  end;
end $$;

-- B (criador): cria e envia um rascunho, mas não mexe no curso publicado.
select set_config('request.jwt.claims', '{"sub": "b0000000-0000-4000-8000-0000000000bb", "role": "authenticated"}', true);
do $$
declare
  novo uuid;
begin
  novo := criador_salvar_curso(null, 'Outro curso', 'Resumo', 'Descrição', 'oficina', 40);
  perform criador_salvar_aula(novo, null, 1, 'Aula 1', '', null, 30, false);
  perform criador_enviar_revisao(novo);
  begin
    perform criador_salvar_curso('d0000000-0000-4000-8000-0000000000dd', 'Mudou', '', '', 'curso', 1000);
    raise exception 'criador_salvar_curso: o criador mudou um curso publicado';
  exception when sqlstate '22023' then null;
  end;
  if jsonb_array_length(meu_painel_criador() -> 'cursos') <> 2 then raise exception 'meu_painel_criador: faltou curso'; end if;
  if meu_nivel() ->> 'nivel' <> 'aberto' then raise exception 'meu_nivel: B (sem assinatura) não ficou aberto'; end if;
end $$;

-- A divisão: C (fundador, 25%) compra pelo link do criador: 75,00, dos quais 80% (60,00) para B (a mesma regra do Mercado, em qualquer canal).
-- Confirmar duas vezes não lança duas vezes; o estorno zera o saldo.
reset role;
select set_config('request.jwt.claims', '', true);
do $$
declare
  v jsonb;
  k uuid;
begin
  v := iniciar_compra_curso('c0000000-0000-4000-8000-0000000000cc', 'teste-curso', 'link_criador');
  k := (v ->> 'compra')::uuid;
  if (v ->> 'valor')::numeric <> 75 then raise exception 'iniciar_compra_curso: valor % (esperado 75)', v ->> 'valor'; end if;
  perform confirmar_compra_curso(k, 'pay_teste');
  perform confirmar_compra_curso(k, 'pay_teste');
  if (select valor_criador from compras_curso where id = k) <> 60 then raise exception 'confirmar_compra_curso: divisão errada'; end if;
  if (select count(*) from lancamentos_criador where compra_id = k) <> 1 then raise exception 'confirmar_compra_curso: lançou duas vezes'; end if;
  perform estornar_compra_curso(k);
  if (select sum(valor) from lancamentos_criador where criador_id = 'b0000000-0000-4000-8000-0000000000bb') <> 0 then
    raise exception 'estornar_compra_curso: o saldo do criador não voltou a zero';
  end if;
end $$;

-- Presente: C compra 3 meses; B resgata e vira assinante; o código não serve duas vezes.
do $$
declare
  g uuid;
begin
  g := iniciar_presente('c0000000-0000-4000-8000-0000000000cc', 'mensal', 3, 89.70, 'B', null);
  perform confirmar_presente(g, 'pay_presente');
  perform set_config('agora.teste_codigo', (select codigo from presentes where id = g), true);
end $$;
select set_config('request.jwt.claims', '{"sub": "b0000000-0000-4000-8000-0000000000bb", "role": "authenticated"}', true);
set local role authenticated;
do $$
begin
  perform resgatar_presente(current_setting('agora.teste_codigo'), '(11) 98765-4321');
  if meu_nivel() ->> 'nivel' <> 'assinante' then raise exception 'resgatar_presente: B não virou assinante'; end if;
  begin
    perform resgatar_presente(current_setting('agora.teste_codigo'), '(11) 98765-4321');
    raise exception 'resgatar_presente: o código serviu duas vezes';
  exception when sqlstate '22023' then null;
  end;
end $$;

-- Ranking: C (fundador) tem pontos e fica de fora; B entra e, ao sair, some do top mas vê a posição.
-- (O banco tem membros reais: o teste olha só "eu", não quem está no top.)
reset role;
select set_config('request.jwt.claims', '', true);
update profiles set grade_level = 1 where id in ('b0000000-0000-4000-8000-0000000000bb', 'c0000000-0000-4000-8000-0000000000cc');
insert into presencas (profile_id, date) values
  ('b0000000-0000-4000-8000-0000000000bb', today_br()), ('c0000000-0000-4000-8000-0000000000cc', today_br())
on conflict do nothing;
select set_config('request.jwt.claims', '{"sub": "c0000000-0000-4000-8000-0000000000cc", "role": "authenticated"}', true);
set local role authenticated;
do $$
begin
  if ranking_membros() -> 'eu' <> 'null'::jsonb then raise exception 'ranking_membros: o fundador entrou no ranking'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub": "b0000000-0000-4000-8000-0000000000bb", "role": "authenticated"}', true);
do $$
declare
  r jsonb;
begin
  r := ranking_membros();
  if (r -> 'eu' ->> 'pontos')::int < 1 then raise exception 'ranking_membros: B ficou sem pontos'; end if;
  update profiles set aparece_no_ranking = false where id = auth.uid();
  r := ranking_membros();
  if r -> 'top' @> '[{"eu": true}]' then raise exception 'ranking_membros: B saiu e continuou no top'; end if;
  if (r -> 'eu' ->> 'pos') is null then raise exception 'ranking_membros: B perdeu a própria posição'; end if;
end $$;

reset role;

-- Rituais coletivos: as inscrições (nome, e-mail, WhatsApp) só as Edge Functions leem ------------
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-0000000000aa", "role": "authenticated"}', true);
set local role authenticated;
do $$
begin
  begin
    perform 1 from inscricoes_ritual limit 1;
    raise exception 'inscricoes_ritual: quem está logado conseguiu ler';
  exception when insufficient_privilege then null;
  end;
  begin
    perform iniciar_inscricao_ritual('clauneck-2027', 'Teste', 'x@example.invalid', null);
    raise exception 'iniciar_inscricao_ritual: quem está logado conseguiu chamar';
  exception when insufficient_privilege then null;
  end;
  begin
    perform enviar_emails_ritual();
    raise exception 'enviar_emails_ritual: quem está logado conseguiu chamar';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role anon;
do $$
begin
  perform 1 from inscricoes_ritual limit 1;
  raise exception 'inscricoes_ritual: o anon conseguiu ler';
exception when insufficient_privilege then null;
end $$;
reset role;

-- Manual do Grau I: sem assinatura, só a prévia; com assinatura, o livro inteiro ----------------
-- A assina (bloco 9); C entra aqui sem papel na equipe e sem assinatura.
delete from staff_roles where profile_id in ('a0000000-0000-4000-8000-0000000000aa', 'c0000000-0000-4000-8000-0000000000cc');
delete from members where profile_id = 'c0000000-0000-4000-8000-0000000000cc';
update members set status = 'ativo' where profile_id = 'a0000000-0000-4000-8000-0000000000aa';
insert into storage.objects (bucket_id, name) values ('textos', 'manual/grau-1.pdf'), ('textos', 'manual/grau-1-previa.pdf')
on conflict do nothing;
select set_config('request.jwt.claims', '{"sub": "c0000000-0000-4000-8000-0000000000cc", "role": "authenticated"}', true);
set local role authenticated;
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'textos' and name = 'manual/grau-1.pdf') then raise exception 'manual: quem não assina leu o livro inteiro'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'textos' and name = 'manual/grau-1-previa.pdf') then raise exception 'manual: quem tem conta não leu a prévia'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-0000000000aa", "role": "authenticated"}', true);
do $$
begin
  if not exists (select 1 from storage.objects where bucket_id = 'textos' and name = 'manual/grau-1.pdf') then raise exception 'manual: quem assina não leu o livro inteiro'; end if;
end $$;
reset role;

select 'rls.sql: ok' as resultado;

rollback;
