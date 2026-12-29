-- A banca da Ágora (bancas.casa): aparece sem anúncio, é uma só, o fundador cuida dela no painel de sempre
-- e ela só vende depois de completar endereço e Pix. Termina em rollback: nada fica gravado.
--
-- Rodar: veja supabase/testes/README.md.

begin;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000', 'ca000000-0000-4000-8000-0000000000aa', 'authenticated', 'authenticated', 'casa@example.invalid', now(), '{}', '{"name": "Funda"}', now(), now());
insert into staff_roles (profile_id, role) values ('ca000000-0000-4000-8000-0000000000aa', 'fundador');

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
grant execute on all functions in schema pg_temp to public;
insert into t select 'id', id::text from bancas where casa;
insert into t select 'slug', slug from bancas where casa;

-- 1. Quem visita vê a banca, mesmo sem nada à venda ---------------------------------------------
select pg_temp.confere((select count(*) = 1 from bancas where casa), 'a migration abre uma');
select pg_temp.barra('update bancas set casa = true where not casa; insert into bancas (casa, slug, nome, categoria, retrato, capa, termos_versao) values (true, ''outra-casa'', ''Outra'', ''rituais'', ''calice'', ''calice'', ''x'')', 'bancas_uma_casa');
select pg_temp.sou(null);
set local role anon;
select pg_temp.confere((select b ->> 'nome' = 'Ágora' and b -> 'casa' = 'true' and b -> 'anuncios' = '[]' and b -> 'previa' = 'false' from (select mercado_banca((select v from t where k = 'slug')) b) x), 'a página abre sem anúncio');
select pg_temp.confere((select i -> 'casa' ->> 'slug' = (select v from t where k = 'slug') and not i -> 'bancas' @> '[{"nome": "Ágora"}]' from (select mercado_inicio() i) x), 'no início, à parte da lista');
select pg_temp.confere(mercado_mapa() -> 'bancas' @> jsonb_build_array(jsonb_build_object('slug', (select v from t where k = 'slug'))), 'está no mapa do site');
reset role;

-- 2. O fundador cuida dela ------------------------------------------------------------------------
update bancas set dono = 'ca000000-0000-4000-8000-0000000000aa' where casa;
select pg_temp.sou('ca000000-0000-4000-8000-0000000000aa');
set local role authenticated;
select pg_temp.confere(minha_banca() -> 'banca' ->> 'casa' = 'true' and minha_banca() -> 'dados' = 'null', 'o painel abre a da casa');
select pg_temp.confere(staff_mercado() -> 'bancas_fila' = '[]', 'sem Pix, não há o que conferir');
select banca_salvar('{"nome": "Ágora", "oficio": "Escola livre", "bio": "Um texto novo, escrito pelo fundador para a banca da Ágora no Mercado."}');
select staff_banca_decidir((select v::uuid from t where k = 'id'), 'aprovar_texto');
select pg_temp.confere(mercado_banca((select v from t where k = 'slug')) ->> 'oficio' = 'Escola livre', 'o texto muda pelo painel');

-- 3. Vender de verdade pede os dados de quem vende ------------------------------------------------
insert into t select 'anuncio', anuncio_salvar(null, '{"tipo": "mensagem", "categoria": "aulas-e-cursos", "titulo": "Resposta por escrito", "resumo": "Uma resposta da equipe.", "descricao": "Você manda a pergunta e a equipe responde por escrito, com as fontes citadas. A resposta chega no próprio pedido, em texto.",
  "inclui": ["Uma resposta por escrito"], "preco": "50", "prazo_dias": "3", "pede": "A sua pergunta"}') ->> 'id';
select anuncio_enviar((select v::uuid from t where k = 'anuncio'));
select pg_temp.barra(format('select staff_anuncio_decidir(%L, ''aprovar'')', (select v from t where k = 'anuncio')), 'Dados e Pix');
select banca_dados_salvar('{"nome_legal": "Funda da Silva", "documento": "529.982.247-25", "nascimento": "1990-01-01", "pix_tipo": "CPF", "pix_chave": "529.982.247-25",
  "endereco": {"cep": "50000000", "rua": "Rua A", "numero": "1", "bairro": "Centro", "cidade": "Recife", "uf": "PE"}}');
select pg_temp.confere(jsonb_array_length(staff_mercado() -> 'bancas_fila') = 1, 'com Pix novo, a equipe confere');
select staff_anuncio_decidir((select v::uuid from t where k = 'anuncio'), 'aprovar');
select pg_temp.confere(jsonb_array_length(mercado_banca((select v from t where k = 'slug')) -> 'anuncios') = 1, 'o anúncio aparece na página');
reset role;

rollback;
