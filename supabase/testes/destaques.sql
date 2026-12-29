-- Os destaques do início do Mercado: a escolha da equipe, a foto escolhida, o que acontece quando o anúncio sai do ar
-- ou esgota, e a categoria que entra sozinha. Termina em rollback: nada fica gravado.
--
-- Rodar: veja supabase/testes/README.md.

begin;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000', 'de000000-0000-4000-8000-0000000000aa', 'authenticated', 'authenticated', 'equipe@example.invalid', now(), '{}', '{"name": "Equipe"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'de000000-0000-4000-8000-0000000000bb', 'authenticated', 'authenticated', 'vende@example.invalid', now(), '{}', '{"name": "Vende"}', now(), now());
insert into staff_roles (profile_id, role) values ('de000000-0000-4000-8000-0000000000aa', 'mercado');

create function pg_temp.sou(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', case when p is null then '' else json_build_object('sub', p, 'role', 'authenticated')::text end, true);
$$;
create function pg_temp.barra(p_sql text, p_msg text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not ilike '%' || p_msg || '%' then raise exception 'esperava "%", veio "%" em: %', p_msg, sqlerrm, p_sql; end if;
    return;
  end;
  raise exception 'deveria falhar com "%": %', p_msg, p_sql;
end $$;
create function pg_temp.confere(p boolean, p_msg text) returns void language plpgsql as $$
begin if p is not true then raise exception 'falhou: %', p_msg; end if; end $$;
/** Os destaques como quem visita vê: "endereço:foto", em ordem. */
create function pg_temp.leque() returns text language sql as $$
  select coalesce(string_agg((x ->> 'slug') || ':' || (x ->> 'foto'), ' ' order by n), '') from jsonb_array_elements(mercado_inicio() -> 'destaques') with ordinality t (x, n) where x ->> 'slug' like 'dq-%';
$$;
grant execute on all functions in schema pg_temp to public;

delete from mercado_destaques;
insert into bancas (id, dono, slug, nome, oficio, categoria, retrato, capa, termos_versao, status, cidade, uf, aprovada_em)
values ('de000000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000bb', 'dq-banca', 'Banca de Prova', 'Provas', 'rituais', 'calice', 'calice', '2026-12-22', 'no_ar', 'Olinda', 'PE', now());
insert into anuncios (id, banca_id, slug, titulo, tipo, categoria, preco, resumo, descricao, fotos, status, publicado_em, estoque, prazo_dias, frete) values
  ('de000000-0000-4000-8000-0000000000a1', 'de000000-0000-4000-8000-000000000001', 'dq-um', 'Anúncio um', 'mensagem', 'rituais', 50, 'Resumo do um', 'Texto', array['a/1.jpg', 'a/2.jpg'], 'no_ar', now(), null, 3, 0),
  ('de000000-0000-4000-8000-0000000000a2', 'de000000-0000-4000-8000-000000000001', 'dq-dois', 'Anúncio dois', 'mensagem', 'rituais', 50, 'Resumo', 'Texto', array['b/1.jpg'], 'no_ar', now(), null, 3, 0),
  ('de000000-0000-4000-8000-0000000000a3', 'de000000-0000-4000-8000-000000000001', 'dq-peca', 'Peça única', 'produto', 'pedras-e-cristais', 50, 'Resumo', 'Texto', array['c/1.jpg'], 'no_ar', now(), 1, 3, 10),
  ('de000000-0000-4000-8000-0000000000a4', 'de000000-0000-4000-8000-000000000001', 'dq-sem-foto', 'Anúncio sem foto', 'mensagem', 'aulas-e-cursos', 50, 'Resumo', 'Texto', '{}', 'no_ar', now(), null, 3, 0),
  ('de000000-0000-4000-8000-0000000000a5', 'de000000-0000-4000-8000-000000000001', 'dq-pausado', 'Anúncio pausado', 'mensagem', 'rituais', 50, 'Resumo', 'Texto', array['d/1.jpg'], 'pausado', now(), null, 3, 0);
update anuncios set pontos = 9 where slug = 'dq-dois';
update anuncios set pontos = 1 where slug = 'dq-um';

-- 1. Sem escolha, o mais bem colocado de cada categoria; sem foto não entra ----------------------
select pg_temp.sou(null);
set local role anon;
select pg_temp.confere(pg_temp.leque() = 'dq-dois:b/1.jpg dq-peca:c/1.jpg', 'cada categoria entra sozinha: ' || pg_temp.leque());
select pg_temp.barra('select * from mercado_destaques', 'permission denied');
select pg_temp.barra('select mercado_destacados()', 'permission denied');
select pg_temp.barra('select staff_mercado_destacar(''de000000-0000-4000-8000-0000000000a1'', true)', 'permission denied');
reset role;

-- 2. Só a equipe do Mercado escolhe ---------------------------------------------------------------
select pg_temp.sou('de000000-0000-4000-8000-0000000000bb');
set local role authenticated;
select pg_temp.barra('select staff_mercado_destacar(''de000000-0000-4000-8000-0000000000a1'', true)', 'papel');
select pg_temp.sou('de000000-0000-4000-8000-0000000000aa');
select staff_mercado_destacar('de000000-0000-4000-8000-0000000000a1', true);
select staff_mercado_destacar('de000000-0000-4000-8000-0000000000a1', true);
select pg_temp.barra('select staff_mercado_destacar(''de000000-0000-4000-8000-0000000000a5'', true)', 'no ar');
select pg_temp.barra('select staff_mercado_destacar(''de000000-0000-4000-8000-0000000000a4'', true)', 'com foto');
select pg_temp.confere(pg_temp.leque() = 'dq-um:a/1.jpg dq-peca:c/1.jpg', 'a escolha vem primeiro e vale pela categoria: ' || pg_temp.leque());
select pg_temp.confere((select jsonb_path_query_array(staff_mercado_banca('de000000-0000-4000-8000-000000000001') -> 'anuncios', '$[*] ? (@.destaque == true).slug') = '["dq-um"]'), 'o painel marca o que está nos destaques');
reset role;

-- 3. A foto escolhida, e a primeira quando ela sai do anúncio -------------------------------------
update mercado_destaques set foto = 'a/2.jpg';
select pg_temp.confere(pg_temp.leque() like 'dq-um:a/2.jpg%', 'a foto escolhida');
select pg_temp.confere((select x ->> 'resumo' = 'Resumo do um' and x -> 'quem' ->> 'nome' = 'Banca de Prova' and x -> 'quem' ->> 'cidade' = 'Olinda' from jsonb_array_elements(mercado_inicio() -> 'destaques') x where x ->> 'slug' = 'dq-um'), 'diz quem vende');
update anuncios set fotos = array['a/3.jpg'] where slug = 'dq-um';
select pg_temp.confere(pg_temp.leque() like 'dq-um:a/3.jpg%', 'sem ela, a primeira');

-- 4. Saiu do ar ou esgotou: a categoria não fica vazia, e nada esgotado aparece -------------------
update anuncios set status = 'pausado' where slug = 'dq-um';
select pg_temp.confere(pg_temp.leque() = 'dq-dois:b/1.jpg dq-peca:c/1.jpg', 'entra o próximo da categoria: ' || pg_temp.leque());
update anuncios set estoque = 0 where slug = 'dq-peca';
select pg_temp.confere(pg_temp.leque() = 'dq-dois:b/1.jpg', 'esgotado não é destaque: ' || pg_temp.leque());
select pg_temp.sou('de000000-0000-4000-8000-0000000000aa');
set local role authenticated;
select staff_mercado_destacar('de000000-0000-4000-8000-0000000000a1', false);
reset role;
select pg_temp.confere(not exists (select 1 from mercado_destaques), 'sai dos destaques');

rollback;
