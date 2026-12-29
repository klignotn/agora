-- A mesma estampa em vários modelos: um cartão nas listas, a escolha do modelo na página. Termina em rollback.
--
-- Rodar: veja supabase/testes/README.md.

begin;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000', 'db000000-0000-4000-8000-0000000000aa', 'authenticated', 'authenticated', 'funda2@example.invalid', now(), '{}', '{"name": "Funda"}', now(), now());
insert into staff_roles (profile_id, role) values ('db000000-0000-4000-8000-0000000000aa', 'fundador');

create temp table t (k text primary key, v text);
grant all on t to public;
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
create function pg_temp.s(p text) returns text language sql as $$ select v from t where k = p $$;
create function pg_temp.vende(p_produto text, p_titulo text, p_estampa text, p_modelo text, p_preco text, p_tem boolean default true) returns text language sql as $$
  select youdraw_vender('db000000-0000-4000-8000-0000000000aa', jsonb_build_object('produto', p_produto, 'titulo', p_titulo, 'categoria', 'arte-e-joias', 'preco', p_preco, 'prazo', '7', 'estampa', p_estampa, 'modelo', p_modelo,
    'descricao', 'A arte da casa em dourado, no peito e nas costas. Feita uma a uma, depois da compra, em malha de algodão.',
    'fotos', jsonb_build_array((select id from bancas where casa) || '/11111111-1111-4111-8111-11111111111' || right(p_produto, 1) || '.jpg'),
    'variantes', jsonb_build_array(jsonb_build_object('sku', p_produto || '-P', 'cor', 'Preta', 'hex', '#111111', 'tamanho', 'P', 'custo', 40, 'tem', p_tem, 'foto', null)))) ->> 'slug'
$$;
grant execute on all functions in schema pg_temp to public;

-- 1. Pôr à venda ------------------------------------------------------------------------------------
insert into t select 'antes', mercado_inicio() ->> 'total';
insert into t select 'moletom', pg_temp.vende('EST-1', 'Moletom Roda Solar', 'Roda Solar', 'Moletom', '139.90');
select pg_temp.confere(mercado_buscar('{"q": "roda solar", "mudo": true}') -> 'itens' -> 0 ->> 'titulo' = 'Moletom Roda Solar' and not (mercado_buscar('{"q": "roda solar", "mudo": true}') -> 'itens' -> 0 ? 'de_modelos'), 'com um modelo só, é um anúncio comum');
insert into t select 'camiseta', pg_temp.vende('EST-2', 'Camiseta Roda Solar', ' roda solar ', 'Camiseta', '89.90');
insert into t select 'babylook', pg_temp.vende('EST-3', 'Baby look Roda Solar', 'Roda Solar', 'Baby look', '99.90');
insert into t select 'caneca', pg_temp.vende('EST-4', 'Caneca da Lanterna', null, null, '59.90');
select pg_temp.confere((select count(*) = 3 from anuncios where estampa = 'Roda Solar'), 'o nome da estampa segue o que já existe');
select pg_temp.barra($$select pg_temp.vende('EST-5', 'Outra camiseta', 'Roda Solar', 'camiseta', '89.90')$$, 'já tem um modelo chamado');
select pg_temp.barra($$select pg_temp.vende('EST-5', 'Outra camiseta', 'Roda Solar', '', '89.90')$$, 'Preencha a estampa e o modelo');
select pg_temp.barra($$select pg_temp.vende('EST-5', 'Outra camiseta', 'Roda Solar', '(11) 99999-0000', '89.90')$$, 'Tire telefone');
select pg_temp.barra($$update anuncios set modelo = null where youdraw = 'EST-1'$$, 'anuncios_estampa');

-- 2. Nas listas, um cartão ---------------------------------------------------------------------------
select pg_temp.sou(null);
set local role anon;
select pg_temp.confere((mercado_inicio() ->> 'total')::int = pg_temp.s('antes')::int + 2, 'no início, a estampa conta uma vez');
select pg_temp.confere((select count(*) = 1 from jsonb_array_elements(mercado_inicio() -> 'novidades') n where n ->> 'titulo' = 'Roda Solar') and not exists (select 1 from jsonb_array_elements(mercado_inicio() -> 'novidades') n where n ->> 'titulo' like '% Roda Solar'), 'nas novidades também');
select pg_temp.confere(jsonb_array_length(l) = 2 and l @> jsonb_build_array(jsonb_build_object('titulo', 'Roda Solar', 'slug', pg_temp.s('camiseta'), 'preco', 89.90, 'de_modelos', 3)) and l @> '[{"titulo": "Caneca da Lanterna"}]', 'na banca: o mais barato representa a estampa')
  from (select jsonb_agg(x) l from jsonb_array_elements(mercado_banca((select slug from (select mercado_anuncio(pg_temp.s('camiseta')) -> 'quem' ->> 'slug' slug) y)) -> 'anuncios') x where x ->> 'titulo' ~ 'Roda Solar|Lanterna') z;
select pg_temp.confere((b ->> 'total')::int = 1 and b -> 'itens' -> 0 ->> 'titulo' = 'Roda Solar', 'na busca, um resultado') from (select mercado_buscar('{"q": "roda solar", "mudo": true}') b) x;
select pg_temp.confere((b ->> 'total')::int = 1 and b -> 'itens' -> 0 ->> 'slug' = pg_temp.s('moletom') and b -> 'itens' -> 0 ->> 'titulo' = 'Moletom Roda Solar' and b -> 'itens' -> 0 ->> 'preco' = '139.90', 'quem procura moletom cai no moletom, com o preço dele')
  from (select mercado_buscar('{"q": "moletom", "mudo": true}') b) x;

-- 3. Na página, a escolha ----------------------------------------------------------------------------
select pg_temp.confere(a ->> 'titulo' = 'Moletom Roda Solar' and a ->> 'modelo' = 'Moletom' and (select string_agg(m ->> 'modelo', ', ') = 'Camiseta, Baby look, Moletom' from jsonb_array_elements(a -> 'modelos') m), 'os modelos, do mais barato ao mais caro')
  from (select mercado_anuncio(pg_temp.s('moletom')) a) x;
select pg_temp.confere(not exists (select 1 from jsonb_array_elements(mercado_anuncio(pg_temp.s('moletom')) -> 'parecidos') p where p ->> 'titulo' like '%Roda Solar%'), 'a mesma estampa não volta em "Veja também"');
select pg_temp.confere(exists (select 1 from jsonb_array_elements(mercado_anuncio(pg_temp.s('caneca')) -> 'parecidos') p where p ->> 'titulo' = 'Roda Solar') and mercado_anuncio(pg_temp.s('caneca')) -> 'modelos' = 'null', 'na página da caneca, a estampa aparece uma vez');
select pg_temp.barra('select mercado_capa(null::anuncios)', 'permission denied');
reset role;

-- 4. Esgotou ou saiu do ar: outro modelo assume -------------------------------------------------------
select youdraw_produto_guardar((select id from anuncios where youdraw = 'EST-2'), '[{"sku": "EST-2-P", "cor": "Preta", "hex": "#111111", "tamanho": "P", "custo": 40, "tem": false}]');
select pg_temp.confere(b -> 'itens' -> 0 ->> 'slug' = pg_temp.s('babylook') and b -> 'itens' -> 0 ->> 'esgotado' = 'false' and b -> 'itens' -> 0 ->> 'titulo' = 'Roda Solar', 'esgotada a camiseta, a baby look representa')
  from (select mercado_buscar('{"q": "roda solar", "mudo": true}') b) x;
select pg_temp.confere((select (m ->> 'esgotado')::boolean from jsonb_array_elements(mercado_anuncio(pg_temp.s('moletom')) -> 'modelos') m where m ->> 'modelo' = 'Camiseta'), 'e aparece como esgotada na escolha');
select pg_temp.sou('db000000-0000-4000-8000-0000000000aa');
set local role authenticated;
select staff_youdraw_anuncio((select id from jsonb_to_recordset(staff_youdraw() -> 'anuncios') x (id uuid, produto text) where produto = 'EST-3'), 'pausar');
select pg_temp.confere(staff_youdraw() -> 'anuncios' @> '[{"estampa": "Roda Solar", "modelo": "Moletom"}]', 'o painel mostra a estampa e o modelo');
select staff_mercado_destacar((select id from jsonb_to_recordset(staff_youdraw() -> 'anuncios') x (id uuid, produto text) where produto = 'EST-1'), true);
reset role;
select pg_temp.confere(jsonb_array_length(mercado_anuncio(pg_temp.s('moletom')) -> 'modelos') = 2, 'pausado sai da escolha');
select pg_temp.confere(mercado_inicio() -> 'destaques' @> jsonb_build_array(jsonb_build_object('slug', pg_temp.s('moletom'), 'titulo', 'Roda Solar', 'de_modelos', 2)), 'nos destaques, a estampa leva o nome dela');

rollback;
