-- Reuniões de quinta: a presença (quando dá para marcar, quem pode acertar), os pontos na assiduidade e no
-- ranking, o requisito do Grau III, o link do livro e a conversa das antigas duplas, que ficou só para ler.
-- Cada bloco falha com uma mensagem clara. Termina em rollback: nada fica gravado.
--
-- Rodar: veja supabase/testes/README.md.

begin;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, now(), '{}',
       jsonb_build_object('name', nome), now() - interval '60 days', now()
  from (values ('a0000000-0000-4000-8000-0000000000a1'::uuid, 'quinta-a@example.invalid', 'Quinta A'),
               ('b0000000-0000-4000-8000-0000000000b1', 'quinta-b@example.invalid', 'Quinta B'),
               ('c0000000-0000-4000-8000-0000000000c1', 'quinta-c@example.invalid', 'Quinta C')) v (id, email, nome);
update profiles set created_at = now() - interval '60 days', grade_level = 3
 where id in ('a0000000-0000-4000-8000-0000000000a1', 'b0000000-0000-4000-8000-0000000000b1');
update profiles set grade_since = now() - interval '40 days'
 where id in ('a0000000-0000-4000-8000-0000000000a1', 'b0000000-0000-4000-8000-0000000000b1');
insert into staff_roles (profile_id, role) values ('c0000000-0000-4000-8000-0000000000c1', 'acolhimento');

-- Só as reuniões do teste: três já feitas e nenhuma agora.
delete from reunioes where true;
insert into reunioes (starts_at, title, leitura, reading_id, perguntas)
select now() - make_interval(days => d), 'Teste ' || d, 'Trecho', (select id from readings where url is not null and grade_level = 1 limit 1), array['Uma?', 'Duas?']
  from unnest(array[21, 14, 7]) d;

-- 1. Fora da hora não marca ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-0000000000a1", "role": "authenticated"}', true);
set local role authenticated;
do $$
begin
  begin
    perform marcar_presenca_reuniao();
    raise exception 'presença: marcou sem reunião por perto';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- 2. Na hora marca uma vez só; a tabela não aceita escrita direta ---------------------------------
reset role;
insert into reunioes (starts_at, title, leitura) values (now() + interval '20 minutes', 'Teste de hoje', 'Trecho');
set local role authenticated;
do $$
declare n int; j jsonb;
begin
  perform marcar_presenca_reuniao();
  perform marcar_presenca_reuniao();
  select count(*) into n from meeting_presence where kind = 'reuniao';
  if n <> 1 then raise exception 'presença: % linhas, esperava 1', n; end if;
  begin
    insert into meeting_presence (profile_id, event_date, kind) values (auth.uid(), current_date - 14, 'reuniao');
    raise exception 'presença: escreveu direto na tabela';
  exception when insufficient_privilege then null;
  end;
  select x into j from jsonb_array_elements(reunioes_de_quinta() -> 'lista') x where x ->> 'titulo' = 'Teste de hoje';
  if not (j ->> 'estive')::boolean then raise exception 'reunioes_de_quinta: não mostra a presença'; end if;
end $$;

-- 3. O link do livro só vai para quem assina ------------------------------------------------------
do $$
declare j jsonb;
begin
  select x -> 'texto' into j from jsonb_array_elements(reunioes_de_quinta() -> 'lista') x where x ->> 'titulo' = 'Teste 7';
  if j ->> 'url' is not null or j ->> 'fechado' <> 'assinatura' then raise exception 'link do livro aberto para quem não assina: %', j; end if;
end $$;

-- 4. A equipe acerta a presença; um membro não ----------------------------------------------------
do $$
begin
  begin
    perform staff_presenca_reuniao(current_date, 'b0000000-0000-4000-8000-0000000000b1', true);
    raise exception 'staff_presenca_reuniao: membro comum conseguiu';
  exception when insufficient_privilege then null;
  end;
  begin
    perform staff_reunioes();
    raise exception 'staff_reunioes: membro comum conseguiu';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub": "c0000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
do $$
declare dia date; n int;
begin
  for dia in select (now() at time zone 'America/Sao_Paulo')::date - d from unnest(array[14, 7]) d loop
    perform staff_presenca_reuniao(dia, 'a0000000-0000-4000-8000-0000000000a1', true);
  end loop;
  select jsonb_array_length(x -> 'pessoas') into n from jsonb_array_elements(staff_reunioes()) x where x ->> 'titulo' = 'Teste 7';
  if n <> 1 then raise exception 'staff_reunioes: % pessoas, esperava 1', n; end if;
  begin
    perform staff_presenca_reuniao(current_date - 3, 'a0000000-0000-4000-8000-0000000000a1', true);
    raise exception 'staff_presenca_reuniao: aceitou um dia sem reunião';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

-- 5. Pontos: assiduidade, ranking e requisito do Grau III -----------------------------------------
do $$
declare j jsonb; n int;
begin
  select i into j from jsonb_array_elements(assiduidade('a0000000-0000-4000-8000-0000000000a1') -> 'itens') i where i ->> 'key' = 'reunioes';
  if (j ->> 'pontos')::numeric <> 15 then raise exception 'assiduidade de quem foi a 3 de 3: %', j; end if;
  select i into j from jsonb_array_elements(assiduidade('b0000000-0000-4000-8000-0000000000b1') -> 'itens') i where i ->> 'key' = 'reunioes';
  if (j ->> 'pontos')::numeric <> 0 or j ->> 'detalhe' <> '0 de 3' then raise exception 'assiduidade de quem não foi: %', j; end if;
  select i into j from jsonb_array_elements(assiduidade('a0000000-0000-4000-8000-0000000000a1') -> 'itens') i where i ->> 'key' = 'encontros';
  if j ->> 'detalhe' not like '0 de %' then raise exception 'a reunião contou também como lua cheia: %', j; end if;
  select i into j from jsonb_array_elements(requirements_for('a0000000-0000-4000-8000-0000000000a1') -> 'items') i where i ->> 'key' = 'reunioes';
  if j ->> 'detail' <> '3 de 6' or (j ->> 'done')::boolean then raise exception 'requisito do Grau III: %', j; end if;
  perform set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-0000000000a1", "role": "authenticated"}', true);
  n := (ranking_membros() -> 'eu' ->> 'pontos')::int;
  if n <> 9 then raise exception 'ranking: % pontos por 3 reuniões, esperava 9', n; end if;
end $$;

-- 6. O lembrete só vai para quem pediu, uma vez -----------------------------------------------------
do $$
declare n int;
begin
  update profiles set lembrete_reuniao = true where id = 'b0000000-0000-4000-8000-0000000000b1';
  perform lembrar_reuniao();
  perform lembrar_reuniao();
  select count(*) into n from email_outbox where kind like 'reuniao:%';
  if n <> 1 then raise exception 'lembrete: % e-mails, esperava 1', n; end if;
end $$;

-- 7. A conversa da antiga dupla: quem foi dela lê, ninguém escreve, quem não foi não vê ---------------
insert into relationships (kind, member_a, member_b, group_id, grade_level, ended_at, ended_reason)
values ('irmao_selo', 'a0000000-0000-4000-8000-0000000000a1', 'b0000000-0000-4000-8000-0000000000b1',
        'd0000000-0000-4000-8000-0000000000d1', 3, now(), 'fim das duplas');
insert into mensagens (dupla, autor, corpo) values ('d0000000-0000-4000-8000-0000000000d1', 'b0000000-0000-4000-8000-0000000000b1', 'oi');
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-0000000000a1", "role": "authenticated"}', true);
set local role authenticated;
do $$
begin
  if my_relationships() -> 'antiga_dupla' ->> 'group_id' is null then raise exception 'antiga dupla: não aparece para quem foi dela'; end if;
  if (mensagens_novas() ->> 'dupla')::int <> 1 then raise exception 'antiga dupla: a mensagem não lida sumiu'; end if;
  if jsonb_array_length(conversa('d0000000-0000-4000-8000-0000000000d1') -> 'mensagens') <> 1 then raise exception 'antiga dupla: a conversa sumiu'; end if;
  begin
    perform enviar_mensagem('ainda?', 'd0000000-0000-4000-8000-0000000000d1');
    raise exception 'antiga dupla: ainda dá para escrever';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub": "c0000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
do $$
begin
  begin
    perform conversa('d0000000-0000-4000-8000-0000000000d1');
    raise exception 'antiga dupla: quem não foi dela leu a conversa';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

rollback;
