-- A YouDraw na banca da Ágora: pôr à venda, comprar com cor e tamanho, a fila do pedido, a produção, o rastreio e a
-- devolução. Nenhuma chamada sai daqui: a resposta da YouDraw entra por youdraw_guardar. Termina em rollback.
--
-- Rodar: veja supabase/testes/README.md.

begin;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000', 'da000000-0000-4000-8000-0000000000aa', 'authenticated', 'authenticated', 'funda@example.invalid', now(), '{}', '{"name": "Funda"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'da000000-0000-4000-8000-0000000000bb', 'authenticated', 'authenticated', 'outra@example.invalid', now(), '{}', '{"name": "Outra"}', now(), now());
insert into staff_roles (profile_id, role) values ('da000000-0000-4000-8000-0000000000aa', 'fundador');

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
create function pg_temp.k(p text) returns uuid language sql as $$ select v::uuid from t where k = p $$;
grant execute on all functions in schema pg_temp to public;
insert into t select 'banca', id::text from bancas where casa;
insert into t select 'slug_banca', slug from bancas where casa;

-- 1. Pôr à venda ------------------------------------------------------------------------------------
create function pg_temp.camiseta(p_extra jsonb default '{}') returns jsonb language sql as $$
  select '{"produto": "981", "titulo": "Camiseta Roda dos Graus", "categoria": "arte-e-joias", "preco": "119.90", "prazo": "7",
    "descricao": "Camiseta de algodão com a roda dos sete graus estampada nas costas. Feita uma a uma, depois da compra."}'::jsonb
    || jsonb_build_object('fotos', jsonb_build_array((select v from t where k = 'banca') || '/11111111-1111-4111-8111-111111111111.jpg'),
         'variantes', '[{"sku": "YD-P-PRETA", "cor": "Preta", "hex": "#111111", "tamanho": "P", "custo": 48.5, "tem": true, "foto": null},
                        {"sku": "YD-M-PRETA", "cor": "Preta", "hex": "#111111", "tamanho": "M", "custo": 48.5, "tem": false, "foto": null},
                        {"sku": "YD-P-CRUA", "cor": "Crua", "hex": "#eee6d5", "tamanho": "P", "custo": 51, "tem": true, "foto": null}]'::jsonb) || p_extra
$$;
select pg_temp.barra($$select youdraw_vender('da000000-0000-4000-8000-0000000000bb', pg_temp.camiseta())$$, 'Só o fundador');
select pg_temp.barra($$select youdraw_vender('da000000-0000-4000-8000-0000000000aa', pg_temp.camiseta('{"preco": "50"}'))$$, 'não cobre a produção');
select pg_temp.barra($$select youdraw_vender('da000000-0000-4000-8000-0000000000aa', pg_temp.camiseta('{"fotos": []}'))$$, 'pelo menos uma foto');
select pg_temp.barra($$select youdraw_vender('da000000-0000-4000-8000-0000000000aa', pg_temp.camiseta('{"fotos": ["22222222-2222-4222-8222-222222222222/11111111-1111-4111-8111-111111111111.jpg"]}'))$$, 'Foto inválida');
select pg_temp.barra($$select youdraw_vender('da000000-0000-4000-8000-0000000000aa', pg_temp.camiseta('{"variantes": []}'))$$, 'não tem cor nem tamanho');
insert into t select 'slug', youdraw_vender('da000000-0000-4000-8000-0000000000aa', pg_temp.camiseta()) ->> 'slug';
insert into t select 'anuncio', id::text from anuncios where slug = (select v from t where k = 'slug');
select pg_temp.confere((select status = 'no_ar' and estoque = 999 and pacote is null and frete = 0 and prazo_dias = 7 from anuncios where id = pg_temp.k('anuncio')), 'vai direto ao ar, sem estoque nem pacote e sem "Dados e Pix"');
select pg_temp.confere(youdraw_vender('da000000-0000-4000-8000-0000000000aa', pg_temp.camiseta('{"preco": "129.90", "fotos": []}')) ->> 'slug' = (select v from t where k = 'slug'), 'mudar não cria outro');
select pg_temp.confere((select preco = 129.90 and cardinality(fotos) = 1 from anuncios where id = pg_temp.k('anuncio')) and (select count(*) = 1 from anuncios where youdraw = '981'), 'o preço muda e a foto fica');
select pg_temp.barra($$update anuncios set youdraw = null where youdraw = '981'$$, 'anuncios_youdraw');

-- 2. Quem visita vê cor e tamanho, nunca o custo -----------------------------------------------------
select pg_temp.sou(null);
set local role anon;
select pg_temp.confere(jsonb_array_length(a -> 'variantes') = 3 and a ->> 'por_cep' = 'true' and a::text !~ '("custo"|"youdraw)', 'a página mostra as variantes sem o custo')
  from (select mercado_anuncio((select v from t where k = 'slug')) a) x;
select pg_temp.confere(mercado_vendedor((select v from t where k = 'slug_banca')) ->> 'tipo' = 'cnpj', 'quem vende é a empresa do rodapé');
select pg_temp.barra('select * from youdraw_pedidos', 'permission denied');
select pg_temp.barra('select staff_youdraw()', 'permission denied');
select pg_temp.barra('select youdraw_abertos()', 'permission denied');
reset role;
select pg_temp.sou('da000000-0000-4000-8000-0000000000bb');
set local role authenticated;
select pg_temp.barra('select staff_youdraw()', 'papel');
select pg_temp.barra('select youdraw_reservar()', 'permission denied');
reset role;

-- A banca da casa sem dono vende igual, e a pergunta chega ao fundador.
select pg_temp.confere((select dono is null from bancas where casa), 'o cenário é o da banca sem dono');
insert into anuncio_perguntas (anuncio_id, texto, email) values (pg_temp.k('anuncio'), 'Encolhe na máquina?', 'x@example.invalid');
insert into t select 'pergunta', id::text from anuncio_perguntas where texto = 'Encolhe na máquina?';
select mercado_email_banca(pg_temp.k('banca'), 'Pergunta de teste', 'Encolhe na máquina?', 'pergunta');
select pg_temp.confere(exists (select 1 from email_outbox where subject = 'Pergunta de teste' and body like '%admin.html#mercado%'), 'o aviso vai para o fundador');
select pg_temp.sou('da000000-0000-4000-8000-0000000000bb');
set local role authenticated;
select pg_temp.barra(format('select banca_responder(%L, ''Não encolhe.'')', (select v from t where k = 'pergunta')), 'Abra a sua banca');
reset role;
select pg_temp.sou('da000000-0000-4000-8000-0000000000aa');
set local role authenticated;
select banca_responder((staff_youdraw() -> 'perguntas' -> 0 ->> 'id')::uuid, 'Não encolhe: a malha já vem lavada.');
select pg_temp.confere(staff_youdraw() -> 'perguntas' = '[]', 'respondida pelo painel');
reset role;

-- 3. O envio e a compra ---------------------------------------------------------------------------------
select pg_temp.barra(format('select youdraw_frete_dados(%L, ''YD-M-PRETA'', ''30130010'', 1, null)', (select v from t where k = 'slug')), 'acabou');
select pg_temp.barra(format('select youdraw_frete_dados(%L, ''YD-P-PRETA'', ''301'', 1, null)', (select v from t where k = 'slug')), 'Confira o CEP');
select mercado_frete_guardar(youdraw_frete_dados((select v from t where k = 'slug'), 'YD-P-PRETA', '30130010', 1, null) ->> 'chave', '[{"id": 101, "preco": 22.9}]');
select pg_temp.confere(youdraw_frete_dados((select v from t where k = 'slug'), 'YD-P-PRETA', '30130010', 1, null) -> 'opcoes' -> 0 ->> 'preco' = '22.9', 'a mesma pergunta usa o preço guardado');
select pg_temp.confere(youdraw_frete_dados((select v from t where k = 'slug'), 'YD-P-PRETA', '30130010', 2, null) -> 'opcoes' = 'null', 'duas peças, outra pergunta');

create function pg_temp.compra(p_extra jsonb default '{}') returns uuid language plpgsql as $$
declare r jsonb;
begin
  r := mercado_iniciar_pedido(jsonb_build_object('anuncio', (select v from t where k = 'slug'), 'nome', 'Joana Souza', 'email', 'joana' || (select count(*) from pedidos) || '@example.invalid', 'metodo', 'pix', 'quantidade', '2', 'sku', 'YD-P-PRETA',
    'envio', '{"id": 101, "nome": "Padrão", "empresa": "Transportadora", "preco": "30.00", "dias": 9, "fim": 10}'::jsonb,
    'endereco', '{"cep": "30130010", "rua": "Rua da Bahia", "numero": "100", "bairro": "Centro", "cidade": "Belo Horizonte", "uf": "MG"}'::jsonb) || p_extra);
  perform mercado_cobranca((r ->> 'id')::uuid, 'cus_9', 'pay_yd' || (r ->> 'numero'), 'https://fatura.example');
  return (r ->> 'id')::uuid;
end $$;
select pg_temp.barra($$select pg_temp.compra('{"sku": null}')$$, 'Escolha a cor');
select pg_temp.barra($$select pg_temp.compra('{"sku": "YD-M-PRETA"}')$$, 'Escolha a cor');
select pg_temp.barra($$select pg_temp.compra('{"envio": null}')$$, 'Escolha como quer receber');
select pg_temp.barra($$select pg_temp.compra('{"endereco": {"cep": "30130010", "rua": "Rua da Bahia", "numero": "100", "bairro": "", "cidade": "Belo Horizonte", "uf": "MG"}}')$$, 'bairro');
select pg_temp.barra($$select pg_temp.compra('{"endereco": {"cep": "30130010", "rua": "Rua da Bahia", "numero": "31999990000", "bairro": "Centro", "cidade": "Belo Horizonte", "uf": "MG"}}')$$, 'número da casa');
insert into t select 'p1', pg_temp.compra()::text;
select pg_temp.confere((select titulo = 'Camiseta Roda dos Graus (Preta, P)' and total = 289.80 and frete = 30 and comissao = total and parte_banca = 0 from pedidos where id = pg_temp.k('p1')), 'o pedido leva a cor e o tamanho, e o valor é todo da Ágora');
select pg_temp.confere((select situacao = 'esperando' from youdraw_pedidos where pedido_id = pg_temp.k('p1')) and youdraw_reservar() = '[]', 'sem pagamento, nada vai para a YouDraw');

-- 4. Pago: a fila, a produção e o rastreio -----------------------------------------------------------
select pg_temp.confere(mercado_confirmar(pg_temp.k('p1'), 'pay_1', 285, today_br()) ->> 'acao' = 'ok', 'pagamento confirma');
select pg_temp.confere((select estoque = 999 from anuncios where id = pg_temp.k('anuncio')), 'sob encomenda não acaba');
select pg_temp.confere(not exists (select 1 from email_outbox where subject like 'Nova venda: Camiseta%'), 'o aviso de venda espera o valor da produção');
insert into t select 'r1', youdraw_reservar(pg_temp.k('p1'))::text;
select pg_temp.confere(r ->> 'acao' = 'enviar' and r ->> 'sku' = 'YD-P-PRETA' and r ->> 'cliente' = 'cus_9' and r ->> 'expresso' = 'false' and (r ->> 'quantidade')::int = 2 and r -> 'endereco' ->> 'bairro' = 'Centro', 'o que vai para a YouDraw')
  from (select (select v from t where k = 'r1')::jsonb -> 0 r) x;
select pg_temp.confere(youdraw_reservar(pg_temp.k('p1')) = '[]', 'reservado: outra chamada ao mesmo tempo não pega');
select youdraw_falhou(pg_temp.k('p1'), 'A YouDraw não respondeu.', false);
select pg_temp.confere((select situacao = 'enviar' and tentativas = 1 and tentar_em > now() from youdraw_pedidos where pedido_id = pg_temp.k('p1')), 'sem resposta, tenta de novo mais tarde');
update youdraw_pedidos set tentar_em = now() where pedido_id = pg_temp.k('p1');
select pg_temp.confere(youdraw_reservar() -> 0 ->> 'chave' = (select v from t where k = 'r1')::jsonb -> 0 ->> 'chave', 'a chave é a mesma: não cria dois pedidos lá');
select youdraw_guardar(pg_temp.k('p1'), '{"id": "yd_1", "numero": "5001", "situacao": "pagar", "custo": 119.9}');
select pg_temp.confere((select situacao = 'pagar' and custo = 119.90 from youdraw_pedidos where pedido_id = pg_temp.k('p1')), 'criado, à espera do pagamento da produção');
select pg_temp.confere((select count(*) = 1 from email_outbox where subject like 'Nova venda: Camiseta%' and body like '%R$ 119,90%'), 'a equipe sabe quanto falta pagar');
select youdraw_guardar(pg_temp.k('p1'), '{"id": "yd_1", "numero": "5001", "situacao": "pagar", "custo": 119.9}');
select pg_temp.confere((select count(*) = 1 from email_outbox where subject like 'Nova venda: Camiseta%'), 'a mesma notícia não avisa duas vezes');

select pg_temp.barra(format('select youdraw_pagar_abrir(%L, ''da000000-0000-4000-8000-0000000000bb'')', pg_temp.k('p1')), 'Só o fundador');
insert into t select 'pix', youdraw_pagar_abrir(pg_temp.k('p1'), 'da000000-0000-4000-8000-0000000000aa') -> 'pix' ->> 'chave';
select pg_temp.confere(youdraw_pagar_abrir(pg_temp.k('p1'), 'da000000-0000-4000-8000-0000000000aa') -> 'pix' ->> 'chave' = (select v from t where k = 'pix'), 'pedir o Pix de novo usa a mesma chave');

select pg_temp.sou('da000000-0000-4000-8000-0000000000aa');
set local role authenticated;
select pg_temp.confere(s -> 'pedidos' -> 0 ->> 'situacao' = 'pagar' and s -> 'pedidos' -> 0 ->> 'custo' = '119.90' and s -> 'anuncios' -> 0 ->> 'produto' = '981', 'o painel do fundador') from (select staff_youdraw() s) x;
select pg_temp.barra(format('select staff_youdraw_pedido(%L, ''tentar'')', pg_temp.k('p1')), 'não precisa de atenção');
select staff_youdraw_anuncio(pg_temp.k('anuncio'), 'pausar');
select staff_youdraw_anuncio(pg_temp.k('anuncio'), 'voltar');
reset role;

select youdraw_guardar(pg_temp.k('p1'), '{"id": "yd_1", "situacao": "producao"}');
select pg_temp.confere((select situacao = 'producao' and pix is null from youdraw_pedidos where pedido_id = pg_temp.k('p1')), 'produção paga');
select youdraw_guardar(pg_temp.k('p1'), '{"id": "yd_1", "situacao": null}');
select pg_temp.confere((select situacao = 'producao' from youdraw_pedidos where pedido_id = pg_temp.k('p1')), 'situação que não conhecemos não muda nada');
select youdraw_guardar(pg_temp.k('p1'), '{"id": "yd_1", "situacao": "enviado", "transportadora": "Jadlog", "rastreio": "jd123", "link": "https://rastreio.example/jd123"}');
select pg_temp.confere((select status = 'enviado' and rastreio = 'JD123' and transportadora = 'Jadlog' and envio ->> 'link' = 'https://rastreio.example/jd123' from pedidos where id = pg_temp.k('p1')), 'o rastreio chega sozinho ao pedido');
select pg_temp.confere((select count(*) = 1 from email_outbox where subject like 'Está a caminho: Camiseta%'), 'quem comprou recebe o rastreio');
select youdraw_guardar(pg_temp.k('p1'), '{"id": "yd_1", "situacao": "entregue", "transportadora": "Jadlog", "rastreio": "JD123"}');
select pg_temp.confere((select status = 'entregue' and conclui_em > now() + interval '6 days' from pedidos where id = pg_temp.k('p1')), 'entregue');
select mercado_concluir(pg_temp.k('p1'), 'prazo');
select pg_temp.confere((select status = 'concluido' from pedidos where id = pg_temp.k('p1')) and not exists (select 1 from banca_lancamentos where pedido_id = pg_temp.k('p1')), 'conclui sem repasse para a própria Ágora');
select pg_temp.confere(not exists (select 1 from email_outbox where body like 'R$ 0,00 entrou%'), 'sem aviso de saldo zerado');

-- 5. Devolução e erros -----------------------------------------------------------------------------------
insert into t select 'p2', pg_temp.compra()::text;
select mercado_confirmar(pg_temp.k('p2'), 'pay_2', 285, today_br());
select mercado_devolvido(pg_temp.k('p2'), null, 'Cancelado por quem comprou.');
select pg_temp.confere((select situacao = 'cancelado' from youdraw_pedidos where pedido_id = pg_temp.k('p2')) and youdraw_reservar() = '[]', 'devolvido antes de ir: não vai');

insert into t select 'p3', pg_temp.compra()::text;
select mercado_confirmar(pg_temp.k('p3'), 'pay_3', 285, today_br());
select youdraw_guardar(pg_temp.k('p3'), '{"id": "yd_3", "situacao": "pagar", "custo": 119.9}');
select mercado_devolvido(pg_temp.k('p3'), null, 'Cancelado por quem comprou.');
select pg_temp.confere(youdraw_reservar() -> 0 ->> 'acao' = 'cancelar', 'devolvido antes de pagar a produção: cancela lá');
select youdraw_guardar(pg_temp.k('p3'), '{"id": "yd_3", "situacao": "pagar"}');
select pg_temp.confere((select situacao = 'cancelar' from youdraw_pedidos where pedido_id = pg_temp.k('p3')), 'a conferência não reabre o que está sendo cancelado');
select youdraw_guardar(pg_temp.k('p3'), '{"situacao": "cancelado"}');
select pg_temp.confere((select situacao = 'cancelado' from youdraw_pedidos where pedido_id = pg_temp.k('p3')), 'cancelado nos dois lados');

insert into t select 'p4', pg_temp.compra()::text;
select mercado_confirmar(pg_temp.k('p4'), 'pay_4', 285, today_br());
select youdraw_guardar(pg_temp.k('p4'), '{"id": "yd_4", "situacao": "producao", "custo": 119.9}');
select mercado_devolvido(pg_temp.k('p4'), null, 'Cancelado por quem comprou.');
select pg_temp.confere((select situacao = 'erro' and erro like '%já estava paga%' from youdraw_pedidos where pedido_id = pg_temp.k('p4')), 'produção paga e valor devolvido: a equipe resolve');
select pg_temp.confere(exists (select 1 from email_outbox where subject like '%devolvido com a produção paga'), 'e é avisada');

insert into t select 'p5', pg_temp.compra()::text;
select mercado_confirmar(pg_temp.k('p5'), 'pay_5', 285, today_br());
insert into t select 'r5', youdraw_reservar(pg_temp.k('p5')) -> 0 ->> 'chave';
select youdraw_falhou(pg_temp.k('p5'), 'CEP não atendido.', true);
select pg_temp.confere((select situacao = 'erro' and chave::text <> (select v from t where k = 'r5') from youdraw_pedidos where pedido_id = pg_temp.k('p5')), 'recusado: o próximo envio leva outra chave');
select pg_temp.sou('da000000-0000-4000-8000-0000000000aa');
set local role authenticated;
select staff_youdraw_pedido(pg_temp.k('p5'), 'tentar');
reset role;
select pg_temp.confere(youdraw_reservar() -> 0 ->> 'acao' = 'enviar', 'tentar de novo volta à fila');
select youdraw_guardar(pg_temp.k('p5'), '{"id": "yd_5", "situacao": "cancelado"}');
select pg_temp.confere((select situacao = 'erro' and erro like '%já pagou%' from youdraw_pedidos where pedido_id = pg_temp.k('p5')), 'cancelado só lá: alguém precisa ver');
set local role authenticated;
select staff_youdraw_pedido(pg_temp.k('p5'), 'por_fora');
reset role;
select youdraw_guardar(pg_temp.k('p5'), '{"id": "yd_5", "situacao": "enviado", "rastreio": "X"}');
select pg_temp.confere((select status = 'pago' from pedidos where id = pg_temp.k('p5')), 'resolvido por fora: a conferência não mexe mais');

-- 6. Os produtos -------------------------------------------------------------------------------------------
update anuncios set variantes_em = now() - interval '2 days' where id = pg_temp.k('anuncio');
select pg_temp.confere(jsonb_array_length(youdraw_produtos_vencidos()) = 1 and youdraw_produtos_vencidos() = '[]', 'confere um de cada vez');
select youdraw_produto_guardar(pg_temp.k('anuncio'), '[{"sku": "YD-P-PRETA", "cor": "Preta", "hex": "#111111", "tamanho": "P", "custo": 140, "tem": false}]');
select pg_temp.confere((select estoque = 0 from anuncios where id = pg_temp.k('anuncio')) and exists (select 1 from email_outbox where subject like 'O custo passou do preço%'), 'sem peça vira esgotado, e o custo acima do preço avisa');
select youdraw_produto_guardar(pg_temp.k('anuncio'), null);
select pg_temp.confere((select status = 'pausado' from anuncios where id = pg_temp.k('anuncio')), 'apagado na YouDraw sai do ar');

-- 7. A rotina só chama o servidor quando há o que fazer -----------------------------------------------
select disparar_youdraw();

rollback;
