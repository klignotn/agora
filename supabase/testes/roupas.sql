-- Tamanhos e cores com a quantidade de cada um: do formulário de quem vende ao estoque depois da compra. Termina em rollback.
--
-- Rodar: veja supabase/testes/README.md.

begin;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000', 'dc000000-0000-4000-8000-0000000000aa', 'authenticated', 'authenticated', 'atelie@example.invalid', now(), '{}', '{"name": "Ateliê"}', now(), now());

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
create function pg_temp.op(p_cor text, p_tam text, p_qtd text) returns jsonb language sql as $$ select jsonb_build_object('cor', p_cor, 'tamanho', p_tam, 'qtd', p_qtd, 'hex', '#112233') $$;
/** Quantas peças há de uma cor e um tamanho. */
create function pg_temp.ha(p_cor text, p_tam text) returns int language sql security definer as $$
  select (v ->> 'qtd')::int from public.anuncios a, jsonb_array_elements(a.variantes) v where a.id = (select x.v::uuid from t x where x.k = 'manto') and v ->> 'cor' = p_cor and v ->> 'tamanho' = p_tam;
$$;
create function pg_temp.sku(p_cor text, p_tam text) returns text language sql security definer as $$
  select v ->> 'sku' from public.anuncios a, jsonb_array_elements(a.variantes) v where a.id = (select x.v::uuid from t x where x.k = 'manto') and v ->> 'cor' = p_cor and v ->> 'tamanho' = p_tam;
$$;

-- 1. A categoria --------------------------------------------------------------------------------------
select pg_temp.confere((select arte = 'veste' and termos ~ 'camiseta' from mercado_categorias where slug = 'roupas'), 'a categoria existe');
select pg_temp.confere((select termos !~ 'roupa' from mercado_categorias where slug = 'arte-e-joias'), 'roupa saiu de arte e joias');
select pg_temp.confere((select count(*) = count(distinct ordem) from mercado_categorias), 'cada categoria no seu lugar');

-- 2. O que quem vende escreve --------------------------------------------------------------------------
select pg_temp.sou('dc000000-0000-4000-8000-0000000000aa');
set local role authenticated;
insert into t select 'banca', banca_salvar('{"termos": "2026-12-22", "categoria": "roupas", "nome": "Ateliê do Manto", "oficio": "Mantos e túnicas", "cidade": "Recife", "uf": "PE", "bio": "Costuro mantos e túnicas de linho há dez anos, uma peça por vez, no meu ateliê."}')::text;
insert into t select 'manto', anuncio_salvar(null, jsonb_build_object('tipo', 'produto', 'categoria', 'roupas', 'titulo', 'Manto ritual de linho', 'descricao', 'Manto de linho com capuz, costurado à mão, com abertura na frente e bolso por dentro.', 'inclui', jsonb_build_array('1 manto'), 'preco', '200', 'frete', '20',
  'fotos', jsonb_build_array(minha_banca() -> 'banca' ->> 'id' || '/a.jpg'))) ->> 'id';
select pg_temp.confere((select a ->> 'variantes' is null and a ->> 'estoque' = '0' from jsonb_array_elements(minha_banca() -> 'anuncios') a), 'começa sem tamanhos');
select pg_temp.barra(format('select anuncio_enviar(%L)', pg_temp.s('manto')), 'tamanhos');
create function pg_temp.salva(p jsonb) returns jsonb language sql as $$ select public.anuncio_salvar((select v::uuid from t where k = 'manto'), p) $$;
select pg_temp.barra($$select pg_temp.salva('{"variantes": [{"qtd": "2"}]}')$$, 'pelo menos um tamanho');
select pg_temp.barra($$select pg_temp.salva('{"variantes": [{"tamanho": "M", "qtd": "-1"}]}')$$, 'quantas peças');
select pg_temp.barra($$select pg_temp.salva('{"variantes": [{"tamanho": "M"}]}')$$, 'quantas peças');
select pg_temp.barra($$select pg_temp.salva('{"variantes": [{"tamanho": "M", "qtd": "1"}, {"tamanho": " m ", "qtd": "1"}]}')$$, 'repetido');
select pg_temp.barra($$select pg_temp.salva('{"variantes": [{"cor": "Um nome de cor comprido demais", "qtd": "1"}]}')$$, '24 letras');
select pg_temp.barra($$select pg_temp.salva('{"variantes": [{"cor": "segue @manto_x", "qtd": "1"}]}')$$, 'telefone');
select pg_temp.barra($$select pg_temp.salva(jsonb_build_object('variantes', (select jsonb_agg(jsonb_build_object('tamanho', n::text, 'qtd', '1')) from generate_series(1, 121) n)))$$, 'combinações');
select pg_temp.barra($$select pg_temp.salva('{"medidas": [{"tamanho": "M", "largura": "900"}]}')$$, 'centímetros');
select pg_temp.salva(jsonb_build_object('estoque', '77', 'medidas', '[{"tamanho": "M", "largura": "54", "comprimento": "120.5"}, {"tamanho": "G"}]'::jsonb,
  'variantes', jsonb_build_array(pg_temp.op('Preto', 'M', '1'), pg_temp.op('Preto', 'G', '3'), pg_temp.op('Vinho', 'M', '0') || jsonb_build_object('foto', 'de-outra-banca/x.jpg', 'custo', 5, 'sku', 'inventado'))));
select pg_temp.confere((select a ->> 'estoque' = '4' and a -> 'medidas' = '[{"tamanho": "M", "largura": 54, "comprimento": 120.5}]' from jsonb_array_elements(minha_banca() -> 'anuncios') a), 'o estoque é a soma, e medida vazia não entra');
select pg_temp.confere(pg_temp.sku('Vinho', 'M') like 'op-%', 'o sku vem do banco');
insert into t select 'sku', pg_temp.sku('Preto', 'M');
-- Virar serviço ainda no rascunho tira os tamanhos; voltar a produto começa de novo.
select pg_temp.salva('{"tipo": "mensagem"}');
select pg_temp.confere((select a ->> 'variantes' is null and a ->> 'medidas' is null and a ->> 'estoque' is null from jsonb_array_elements(minha_banca() -> 'anuncios') a), 'serviço não tem tamanho');
select pg_temp.salva('{"tipo": "hora", "duracao_min": "60"}');
select pg_temp.salva(jsonb_build_object('tipo', 'produto', 'frete', '20', 'medidas', '[{"tamanho": "M", "largura": "54"}]'::jsonb, 'variantes', jsonb_build_array(pg_temp.op('Preto', 'M', '1'), pg_temp.op('Preto', 'G', '3'), pg_temp.op('Vinho', 'M', '0') || '{"foto": "de-outra-banca/x.jpg"}')));
select pg_temp.confere(pg_temp.sku('Preto', 'M') = pg_temp.s('sku'), 'a mesma cor e o mesmo tamanho, o mesmo sku');
select pg_temp.barra($$select anuncio_mexer_estoque(null, null, 1)$$, 'permission denied');
select pg_temp.barra($$select anuncio_opcoes(null)$$, 'permission denied');
reset role;

-- 3. No ar --------------------------------------------------------------------------------------------
update bancas set status = 'no_ar', aprovada_em = now() where dono = 'dc000000-0000-4000-8000-0000000000aa';
update anuncios set status = 'no_ar', publicado_em = now() where id = pg_temp.s('manto')::uuid;
select pg_temp.sou(null);
set local role anon;
create function pg_temp.pagina() returns jsonb language sql as $$ select public.mercado_anuncio('manto-ritual-de-linho') $$;
select pg_temp.confere((select p ->> 'encomenda' = 'false' and jsonb_array_length(p -> 'variantes') = 3 and jsonb_array_length(p -> 'medidas') = 1 and p::text !~ 'outra-banca' from pg_temp.pagina() p), 'a página mostra as opções, sem foto que a equipe não viu');
select pg_temp.confere((mercado_buscar('{"q": "roupa"}') -> 'itens' -> 0 ->> 'slug') = 'manto-ritual-de-linho', 'achado pela palavra roupa');
reset role;
-- Repor peças vale na hora, sem esperar a equipe.
select pg_temp.sou('dc000000-0000-4000-8000-0000000000aa');
set local role authenticated;
select pg_temp.confere(pg_temp.salva(jsonb_build_object('variantes', jsonb_build_array(pg_temp.op('Preto', 'M', '1'), pg_temp.op('Preto', 'G', '3'), pg_temp.op('Vinho', 'M', '0')))) ->> 'em_revisao' = 'false', 'quantidade não vai para conferência');
reset role;
select pg_temp.sou(null);

-- 4. A compra -----------------------------------------------------------------------------------------
create function pg_temp.compra(p_sku text, p_email text, p_qtd int default 1) returns uuid language plpgsql as $$
declare r jsonb;
begin
  r := mercado_iniciar_pedido(jsonb_build_object('anuncio', 'manto-ritual-de-linho', 'nome', 'Joana Souza', 'email', p_email, 'metodo', 'pix', 'sku', p_sku, 'quantidade', p_qtd,
    'endereco', jsonb_build_object('cep', '50000000', 'rua', 'Rua A', 'numero', '1', 'bairro', 'Centro', 'cidade', 'Recife', 'uf', 'PE')));
  perform mercado_cobranca((r ->> 'id')::uuid, 'cus_1', 'pay_' || (r ->> 'numero'), 'https://fatura.example');
  return (r ->> 'id')::uuid;
end $$;
select pg_temp.barra($$select pg_temp.compra(null, 'a@example.invalid')$$, 'Escolha outro');
select pg_temp.barra($$select pg_temp.compra('op-nada', 'a@example.invalid')$$, 'Escolha outro');
select pg_temp.barra(format('select pg_temp.compra(%L, %L)', pg_temp.sku('Vinho', 'M'), 'a@example.invalid'), 'Escolha outro');
insert into t select 'p1', pg_temp.compra(pg_temp.sku('Preto', 'M'), 'a@example.invalid')::text;
select pg_temp.confere((select titulo = 'Manto ritual de linho (Preto, M)' and variante = pg_temp.sku('Preto', 'M') and total = 220 and parte_banca < 220 and comissao > 0 from pedidos where id = pg_temp.s('p1')::uuid), 'o pedido diz a cor e o tamanho, com comissão e frete de banca comum');
select pg_temp.confere(not exists (select 1 from youdraw_pedidos where pedido_id = pg_temp.s('p1')::uuid), 'nada vai para a YouDraw');
-- A última M preta está reservada; a G não tem nada com isso.
select pg_temp.barra(format('select pg_temp.compra(%L, %L)', pg_temp.sku('Preto', 'M'), 'b@example.invalid'), '');
insert into t select 'p2', pg_temp.compra(pg_temp.sku('Preto', 'G'), 'b@example.invalid', 2)::text;
select pg_temp.barra(format('select pg_temp.compra(%L, %L, 2)', pg_temp.sku('Preto', 'G'), 'c@example.invalid'), '');
select pg_temp.confere(mercado_confirmar(pg_temp.s('p1')::uuid, 'pay_1', 218, today_br()) ->> 'acao' = 'ok', 'paga');
select pg_temp.confere(pg_temp.ha('Preto', 'M') = 0 and pg_temp.ha('Preto', 'G') = 3 and (select estoque = 3 from anuncios where id = pg_temp.s('manto')::uuid), 'só a comprada sai do estoque');
select pg_temp.confere((select not (v ->> 'tem')::boolean from jsonb_array_elements(pg_temp.pagina() -> 'variantes') v where v ->> 'sku' = pg_temp.sku('Preto', 'M')), 'a página mostra que acabou');
select pg_temp.confere(mercado_confirmar(pg_temp.s('p2')::uuid, 'pay_2', 418, today_br()) ->> 'acao' = 'ok' and pg_temp.ha('Preto', 'G') = 1, 'duas G');
-- Devolver tudo repõe a mesma peça.
select mercado_devolvido(pg_temp.s('p1')::uuid, 220, null);
select pg_temp.confere(pg_temp.ha('Preto', 'M') = 1 and pg_temp.ha('Preto', 'G') = 1 and (select estoque = 2 from anuncios where id = pg_temp.s('manto')::uuid), 'a devolução repõe a peça certa');
-- A reserva venceu e a peça foi para outra pessoa: quem pagou depois recebe de volta.
insert into t select 'p3', pg_temp.compra(pg_temp.sku('Preto', 'M'), 'd@example.invalid')::text;
update pedidos set reserva_ate = now() - interval '1 minute' where id = pg_temp.s('p3')::uuid;
insert into t select 'p4', pg_temp.compra(pg_temp.sku('Preto', 'M'), 'e@example.invalid')::text;
select mercado_confirmar(pg_temp.s('p4')::uuid, 'pay_4', 218, today_br());
select pg_temp.confere(mercado_confirmar(pg_temp.s('p3')::uuid, 'pay_3', 218, today_br()) ->> 'acao' <> 'ok' and pg_temp.ha('Preto', 'M') = 0 and pg_temp.ha('Preto', 'G') = 1, 'a M acabou, mesmo havendo G');

rollback;
