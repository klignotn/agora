-- Mercado: a banca nasce, a equipe confere, alguém compra, o dinheiro anda e volta. Também prova que
-- ninguém lê as tabelas pelo navegador, que o preço vem do banco e que o mesmo horário não vende duas vezes.
-- Termina em rollback: nada fica gravado.
--
-- Rodar: veja supabase/testes/README.md.

begin;
delete from bancas where casa; -- a da Ágora nasce com a migration e tem o teste dela (casa.sql)

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-0000000000aa', 'authenticated', 'authenticated', 'banca@example.invalid', now(), '{}', '{"name": "Vende"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-0000000000bb', 'authenticated', 'authenticated', 'outra@example.invalid', now(), '{}', '{"name": "Outra"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'e1000000-0000-4000-8000-0000000000ee', 'authenticated', 'authenticated', 'equipe@example.invalid', now(), '{}', '{"name": "Equipe"}', now(), now());
insert into staff_roles (profile_id, role) values ('e1000000-0000-4000-8000-0000000000ee', 'mercado');

create temp table t (k text primary key, v text);
grant all on t to public;
create function pg_temp.sou(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', case when p is null then '' else json_build_object('sub', p, 'role', 'authenticated')::text end, true);
$$;
-- Roda um comando que precisa falhar com esta mensagem.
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

-- 1. Documentos, contato e alertas ---------------------------------------------------------------
select pg_temp.confere(documento_valido('529.982.247-25') = 'cpf', 'CPF válido');
select pg_temp.confere(documento_valido('529.982.247-24') is null, 'CPF com dígito errado');
select pg_temp.confere(documento_valido('111.111.111-11') is null, 'CPF repetido');
select pg_temp.confere(documento_valido('11.222.333/0001-81') = 'cnpj', 'CNPJ válido');
select pg_temp.confere(documento_valido('12.ABC.345/01DE-35') = 'cnpj', 'CNPJ com letras (exemplo da Receita)');
select pg_temp.confere(documento_valido('12.ABC.345/01DE-36') is null, 'CNPJ com letras e dígito errado');
select pg_temp.confere(mercado_contato('me chama no 11 98765-4321') and mercado_contato('fulana@gmail.com') and mercado_contato('segue @fulana_taro') and mercado_contato('veja www.site.com'), 'contato barrado');
select pg_temp.confere(not mercado_contato('Vela de 220 g, 7 x 9 cm, queima por 40 horas. Leitura de 78 cartas em 2026.'), 'texto comum passa');
select pg_temp.confere(cardinality(mercado_alertas('Resultado garantido em 7 dias')) >= 1 and cardinality(mercado_alertas('Trago seu amor de volta')) >= 1, 'promessas avisadas');
select pg_temp.confere(mercado_alertas('Leitura de tarô por vídeo, com gravação e resumo em PDF. Procuro clareza.') = '{}', 'texto comum sem alerta');
select pg_temp.confere(mercado_reais(1234.5) = 'R$ 1.234,50', 'reais: ' || mercado_reais(1234.5));

-- 2. A banca nasce ---------------------------------------------------------------------------------
select pg_temp.sou('a1000000-0000-4000-8000-0000000000aa');
set local role authenticated;
select pg_temp.confere(minha_banca() is null, 'sem banca no começo');
select pg_temp.barra($$select banca_salvar('{"nome": "Lua Nova", "bio": "fale no 11 98765-4321"}')$$, 'telefone');
-- A categoria escolhida na criação já veste o retrato e a capa; a pessoa troca os desenhos quando quiser.
select pg_temp.barra($$select banca_salvar('{"nome": "Lua Nova"}')$$, 'mais oferece');
-- Sem o aceite dos termos do vendedor, na versão que vale hoje, a banca não nasce.
select pg_temp.barra($$select banca_salvar('{"nome": "Lua Nova", "categoria": "taro-e-oraculos"}')$$, 'aceite os termos');
select pg_temp.barra($$select banca_salvar('{"nome": "Lua Nova", "categoria": "taro-e-oraculos", "termos": "2020-01-01"}')$$, 'termos do vendedor mudaram');
select pg_temp.confere(minha_banca() is null, 'sem aceite, sem banca');
insert into t select 'banca', banca_salvar('{"termos": "2026-12-22", "categoria": "taro-e-oraculos", "nome": "Lua Nova Ateliê", "oficio": "Tarô e velas", "cidade": "Recife", "uf": "PE", "bio": "Leio tarô há dez anos e faço velas de cera de abelha no meu ateliê.", "sala_url": "https://meet.example/lua"}')::text;
select pg_temp.confere((select b ->> 'categoria' = 'taro-e-oraculos' and b ->> 'retrato' = 'taro' and b ->> 'capa' = 'taro' from (select minha_banca() -> 'banca' b) x), 'a banca nasce com o desenho da categoria');
select pg_temp.confere((select b ->> 'termos_versao' = '2026-12-22' and (b ->> 'termos_em')::timestamptz = now() from (select minha_banca() -> 'banca' b) x), 'o aceite fica com a data e a versão');
select banca_salvar('{"capa": "vela", "retrato": "desenho-que-nao-existe"}');
select pg_temp.confere((select b ->> 'retrato' = 'taro' and b ->> 'capa' = 'vela' from (select minha_banca() -> 'banca' b) x), 'só entra desenho da lista');
select pg_temp.barra($$select banca_salvar('{"foto_capa": "outra-pasta/1.jpg"}')$$, 'Foto inválida');
select pg_temp.barra($$select banca_dados_salvar('{"nome_legal": "Maria da Silva", "documento": "529.982.247-24"}')$$, 'CPF ou CNPJ');
select pg_temp.barra($$select banca_dados_salvar('{"nome_legal": "Maria da Silva", "documento": "529.982.247-25", "nascimento": "2015-01-01"}')$$, '18 anos');
select pg_temp.barra($$select banca_dados_salvar('{"nome_legal": "Maria da Silva", "documento": "529.982.247-25", "nascimento": "1990-01-01", "pix_tipo": "CPF", "pix_chave": "11144477735",
  "endereco": {"cep": "50000000", "rua": "Rua A", "numero": "1", "bairro": "Centro", "cidade": "Recife", "uf": "PE"}}')$$, 'mesmo CPF');
select banca_dados_salvar('{"nome_legal": "Maria da Silva", "documento": "529.982.247-25", "nascimento": "1990-01-01", "pix_tipo": "CPF", "pix_chave": "529.982.247-25",
  "endereco": {"cep": "50000000", "rua": "Rua A", "numero": "1", "bairro": "Centro", "cidade": "Recife", "uf": "PE"}}');
select pg_temp.barra($$select banca_enviar()$$, 'primeiro anúncio');
select pg_temp.barra($$select anuncio_salvar(null, '{"tipo": "hora", "categoria": "taro-e-oraculos", "titulo": "Leitura", "preco": "10", "duracao_min": "60"}')$$, 'R$ 20');
insert into t select 'hora', anuncio_salvar(null, '{"tipo": "hora", "categoria": "taro-e-oraculos", "titulo": "Leitura de tarô por vídeo", "resumo": "Uma conversa com as cartas.", "descricao": "Uma hora de leitura por vídeo, com três perguntas suas e tempo para conversar sobre cada carta.",
  "inclui": ["60 minutos por vídeo", "Gravação da sessão"], "preco": "150", "duracao_min": "60", "pede": "As suas três perguntas"}') ->> 'id';
select pg_temp.barra(format('select anuncio_enviar(%L)', (select v from t where k = 'hora')), 'horários');
select banca_horarios_salvar((select jsonb_agg(jsonb_build_object('dia', d, 'inicio', '09:00', 'fim', '12:00')) from generate_series(0, 6) d));
select pg_temp.barra($$select banca_horarios_salvar('[{"dia": 1, "inicio": "09:00", "fim": "12:00"}, {"dia": 1, "inicio": "11:00", "fim": "13:00"}]')$$, 'cruzam');
insert into t select 'vela', anuncio_salvar(null, '{"tipo": "produto", "categoria": "velas-e-altar", "titulo": "Vela de cera de abelha", "descricao": "Vela moldada à mão, com pavio de algodão e cera de abelha pura, em copo de vidro.",
  "inclui": ["1 vela de 220 g"], "preco": "80", "frete": "20", "estoque": "1", "prazo_dias": "3"}') ->> 'id';
select pg_temp.barra(format('select anuncio_enviar(%L)', (select v from t where k = 'vela')), 'foto');
select pg_temp.barra(format('select anuncio_salvar(%L, %L)', (select v from t where k = 'vela'), '{"fotos": ["outra-pasta/1.jpg"]}'), 'Arquivo inválido');
select anuncio_salvar((select v::uuid from t where k = 'vela'), jsonb_build_object('fotos', jsonb_build_array((select v from t where k = 'banca') || '/vela.jpg')));
insert into t select 'pdf', anuncio_salvar(null, jsonb_build_object('tipo', 'arquivo', 'categoria', 'livros-e-cadernos', 'titulo', 'Caderno de tiragens em PDF', 'descricao', 'Sessenta páginas para anotar as suas tiragens, com espaço para data, pergunta e cartas.',
  'inclui', jsonb_build_array('PDF de 60 páginas'), 'preco', '25', 'arquivo', (select v from t where k = 'banca') || '/caderno.pdf', 'arquivo_nome', 'caderno.pdf')) ->> 'id';
insert into t select 'texto', anuncio_salvar(null, '{"tipo": "mensagem", "categoria": "astrologia", "titulo": "Mapa astral comentado por escrito", "descricao": "Um texto de oito páginas sobre o seu mapa de nascimento, com os pontos principais e o ano que vem.",
  "inclui": ["PDF de 8 páginas"], "preco": "200", "prazo_dias": "5"}') ->> 'id';
select banca_enviar();
select pg_temp.confere(minha_banca() -> 'banca' ->> 'status' = 'em_conferencia', 'em conferência');
select pg_temp.confere((select count(*) = 4 from jsonb_array_elements(minha_banca() -> 'anuncios') a where a ->> 'status' = 'em_conferencia'), 'quatro anúncios enviados');
-- Direto na tabela, nada.
select pg_temp.barra('select * from bancas', 'permission denied');
select pg_temp.barra('select * from bancas_privado', 'permission denied');
select pg_temp.barra('select * from pedidos', 'permission denied');
select pg_temp.barra($$update anuncios set preco = 1$$, 'permission denied');
select pg_temp.barra('select staff_mercado()', 'papel');
select pg_temp.barra($$select mercado_confirmar(gen_random_uuid(), 'x', 1, null)$$, 'permission denied');
select pg_temp.barra($$select mercado_devolvido(gen_random_uuid(), 1, 'x')$$, 'permission denied');
reset role;

-- 3. Fora do ar até a equipe aprovar -----------------------------------------------------------------
select pg_temp.sou(null);
set local role anon;
select pg_temp.confere((mercado_buscar('{"q": "taro"}') ->> 'total')::int = 0, 'nada no ar antes da conferência');
select pg_temp.confere(mercado_banca('lua-nova-atelie') is null, 'banca escondida antes da conferência');
reset role;
select pg_temp.sou('e1000000-0000-4000-8000-0000000000ee');
set local role authenticated;
select pg_temp.confere(jsonb_array_length(staff_mercado() -> 'bancas_fila') = 1 and jsonb_array_length(staff_mercado() -> 'anuncios_fila') = 4, 'fila da equipe');
select pg_temp.confere(staff_mercado() -> 'repasses' = 'null', 'só o fundador vê repasses');
select pg_temp.barra($$select staff_repasses_preparar()$$, 'papel');
select pg_temp.barra(format('select staff_banca_decidir(%L, %L)', (select v from t where k = 'banca'), 'ajuste'), 'motivo');
select staff_banca_decidir((select v::uuid from t where k = 'banca'), 'aprovar');
reset role;
select pg_temp.confere((select count(*) = 4 from anuncios where status = 'no_ar'), 'aprovar a banca publica os anúncios sem alerta');
select pg_temp.confere(exists (select 1 from email_outbox where to_email = 'banca@example.invalid' and kind = 'mercado:banca-aprovada'), 'e-mail de aprovação');

-- 4. Quem visita acha ----------------------------------------------------------------------------------
select pg_temp.sou(null);
set local role anon;
select pg_temp.confere((mercado_buscar('{"q": "Tarô"}') -> 'itens' -> 0 ->> 'slug') = 'leitura-de-taro-por-video', 'busca com acento e título na frente');
select pg_temp.confere((mercado_buscar('{"q": "velas"}') ->> 'total')::int >= 1, 'plural');
select pg_temp.confere((mercado_buscar('{"q": "xilofone"}') ->> 'total')::int = 0, 'busca sem resultado');
select pg_temp.confere((mercado_buscar('{"categoria": "astrologia", "max": "150"}') ->> 'total')::int = 0, 'filtro de preço');
select pg_temp.confere(mercado_anuncio('vela-de-cera-de-abelha') ->> 'titulo' = 'Vela de cera de abelha', 'página do anúncio');
select pg_temp.confere(mercado_anuncio('vela-de-cera-de-abelha')::text !~ '(Maria da Silva|52998224725|Rua A)', 'a página não mostra dados de quem vende');
select pg_temp.confere(mercado_vendedor('lua-nova-atelie') ->> 'documento' = '***.982.247-**' and mercado_vendedor('lua-nova-atelie') ->> 'endereco' is null, 'CPF em parte e sem endereço');
select pg_temp.confere(jsonb_array_length(mercado_horarios('leitura-de-taro-por-video')) >= 5, 'horários livres');
select mercado_registrar('abriu', 'vela-de-cera-de-abelha', 'vela');
select pg_temp.barra($$select mercado_perguntar('vela-de-cera-de-abelha', 'Qual o seu whatsapp?', 'x@example.invalid')$$, 'telefone');
select mercado_perguntar('vela-de-cera-de-abelha', 'Quantas horas ela queima?', 'x@example.invalid');
select pg_temp.confere(jsonb_array_length(mercado_anuncio('vela-de-cera-de-abelha') -> 'perguntas') = 0, 'pergunta só aparece com resposta');
select mercado_denunciar('vela-de-cera-de-abelha', 'outro', 'teste');
select pg_temp.barra($$select minha_banca()$$, 'permission denied');
reset role;
insert into t select 'vaga', min(x.inicio)::text from mercado_vagas((select v::uuid from t where k = 'hora'), today_br() + 3, 1) x;

-- 5. Compra por hora: o horário fica seguro e não vende duas vezes -----------------------------------
create function pg_temp.compra(p_slug text, p_email text, p_extra jsonb default '{}') returns uuid language plpgsql as $$
declare r jsonb;
begin
  r := mercado_iniciar_pedido(jsonb_build_object('anuncio', p_slug, 'nome', 'Joana Souza', 'email', p_email, 'metodo', 'pix') || p_extra);
  perform mercado_cobranca((r ->> 'id')::uuid, 'cus_1', 'pay_' || (r ->> 'numero'), 'https://fatura.example');
  return (r ->> 'id')::uuid;
end $$;
insert into t select 'p1', pg_temp.compra('leitura-de-taro-por-video', 'joana@example.invalid', jsonb_build_object('inicio', (select v from t where k = 'vaga'), 'preco', 1))::text;
select pg_temp.confere((select total = 150 and comissao = 30 and parte_banca = 120 from pedidos where id = (select v::uuid from t where k = 'p1')), 'preço e divisão vêm do banco');
select pg_temp.barra(format('select pg_temp.compra(%L, %L, %L)', 'leitura-de-taro-por-video', 'outra@example.invalid', jsonb_build_object('inicio', (select v from t where k = 'vaga'))), 'acabou de ser reservado');
select pg_temp.confere(mercado_confirmar((select v::uuid from t where k = 'p1'), 'pay_x', 148.01, today_br()) ->> 'acao' = 'ok', 'pagamento confirma');
select pg_temp.confere(mercado_confirmar((select v::uuid from t where k = 'p1'), 'pay_x', 148.01, today_br()) ->> 'acao' = 'nada', 'aviso repetido não muda nada');
select pg_temp.confere((select vendas = 1 from anuncios where id = (select v::uuid from t where k = 'hora')), 'uma venda só');
-- Reserva vencida, outra pessoa pagou o mesmo horário: quem pagou depois recebe de volta.
insert into t select 'vaga2', max(x.inicio)::text from mercado_vagas((select v::uuid from t where k = 'hora'), today_br() + 4, 1) x;
insert into t select 'p2', pg_temp.compra('leitura-de-taro-por-video', 'tarde@example.invalid', jsonb_build_object('inicio', (select v from t where k = 'vaga2')))::text;
update pedidos set reserva_ate = now() - interval '10 minutes' where id = (select v::uuid from t where k = 'p2');
insert into t select 'p3', pg_temp.compra('leitura-de-taro-por-video', 'cedo@example.invalid', jsonb_build_object('inicio', (select v from t where k = 'vaga2')))::text;
select pg_temp.confere(mercado_confirmar((select v::uuid from t where k = 'p3'), 'pay_3', 148, today_br()) ->> 'acao' = 'ok', 'quem reservou por último e pagou primeiro fica');
select pg_temp.confere(mercado_confirmar((select v::uuid from t where k = 'p2'), 'pay_2', 148, today_br()) ->> 'acao' = 'estornar', 'quem pagou fora do prazo recebe de volta');
update pedidos set status = 'devolvido' where id = (select v::uuid from t where k = 'p3');
select pg_temp.confere(mercado_confirmar((select v::uuid from t where k = 'p2'), 'pay_2', 148, today_br()) ->> 'acao' = 'estornar', 'o aviso repetido continua pedindo a devolução, mesmo com o horário livre de novo');
select mercado_devolvido((select v::uuid from t where k = 'p2'), 150, null);
select pg_temp.confere(mercado_confirmar((select v::uuid from t where k = 'p2'), 'pay_2', 148, today_br()) ->> 'acao' = 'nada' and (select status = 'devolvido' from pedidos where id = (select v::uuid from t where k = 'p2')), 'devolvido uma vez');
update pedidos set status = 'pago' where id = (select v::uuid from t where k = 'p3');

-- 6. A página do pedido, pelo código ------------------------------------------------------------------
select set_config('teste.codigo', (select codigo from pedidos where id = (select v::uuid from t where k = 'p1')), true);
set local role anon;
select pg_temp.confere(pedido_ver('0000') is null, 'código errado não abre');
select pg_temp.confere(pedido_ver(current_setting('teste.codigo')) -> 'pode' ->> 'cancelar' = 'true', 'cancela até 24 h antes');
select pg_temp.confere(pedido_ver(current_setting('teste.codigo')) -> 'vendedor' ->> 'documento' = '52998224725', 'quem comprou vê os dados de quem vendeu');
select pg_temp.barra(format('select pedido_confirmar(%L)', current_setting('teste.codigo')), 'depois de receber');
select pg_temp.barra(format('select pedido_avaliar(%L, 5, %L)', current_setting('teste.codigo'), 'ótimo'), 'concluído');
select pedido_escrever(current_setting('teste.codigo'), 'Oi, posso levar uma pergunta a mais?');
select pedido_responder_dados(current_setting('teste.codigo'), 'Trabalho, casa e estudo.');
reset role;
update pedidos set inicio = now() - interval '2 hours', fim = now() - interval '1 hour' where id = (select v::uuid from t where k = 'p1');
set local role anon;
select pedido_confirmar(current_setting('teste.codigo'));
select pedido_avaliar(current_setting('teste.codigo'), 5, 'Leitura cuidadosa.');
select pedido_avaliar(current_setting('teste.codigo'), 1, 'de novo');
reset role;
select pg_temp.confere((select count(*) = 1 and max(nota) = 5 and max(nome) = 'Joana' from mercado_avaliacoes), 'uma avaliação por pedido, só com o primeiro nome');
select pg_temp.confere((select nota = 5 and avaliacoes = 1 from anuncios where id = (select v::uuid from t where k = 'hora')), 'nota do anúncio');
select pg_temp.confere((select valor = 120 from banca_lancamentos where pedido_id = (select v::uuid from t where k = 'p1')), '80% no livro da banca');

-- 7. Produto: a última peça, o envio, o problema e a devolução ------------------------------------------
insert into t select 'p4', pg_temp.compra('vela-de-cera-de-abelha', 'vela@example.invalid', '{"metodo": "cartao", "endereco": {"cep": "01001000", "rua": "Rua B", "numero": "2", "bairro": "Sé", "cidade": "São Paulo", "uf": "SP"}}')::text;
select pg_temp.confere((select total = 100 and comissao = 16 and parte_banca = 84 from pedidos where id = (select v::uuid from t where k = 'p4')), 'frete inteiro para a banca');
select pg_temp.barra(format('select pg_temp.compra(%L, %L, %L)', 'vela-de-cera-de-abelha', 'vela2@example.invalid', '{"endereco": {"cep": "01001000", "rua": "Rua B", "numero": "2", "cidade": "São Paulo", "uf": "SP"}}'), 'peças');
select mercado_confirmar((select v::uuid from t where k = 'p4'), 'pay_4', 96.52, today_br() + 32);
select pg_temp.confere((select estoque = 0 from anuncios where id = (select v::uuid from t where k = 'vela')), 'estoque baixou');
select pg_temp.sou('b1000000-0000-4000-8000-0000000000bb');
set local role authenticated;
select pg_temp.barra(format('select banca_pedido(%L)', (select v from t where k = 'p4')), 'banca');
reset role;
select pg_temp.sou('a1000000-0000-4000-8000-0000000000aa');
set local role authenticated;
select pg_temp.confere(banca_pedido((select v::uuid from t where k = 'p4')) -> 'endereco' ->> 'rua' = 'Rua B', 'a banca vê o endereço para enviar');
select pg_temp.confere(banca_pedido((select v::uuid from t where k = 'p4')) ->> 'email' is null, 'a banca não vê o e-mail de quem comprou');
select pg_temp.barra(format('select banca_entregar(%L, %L)', (select v from t where k = 'p4'), '{}'), 'rastreio');
select banca_entregar((select v::uuid from t where k = 'p4'), '{"transportadora": "Correios", "rastreio": "aa123456789br"}');
select banca_responder((select (q ->> 'id')::uuid from jsonb_array_elements(minha_banca() -> 'perguntas') q limit 1), 'Cerca de quarenta horas.');
reset role;
select pg_temp.confere(exists (select 1 from email_outbox where to_email = 'x@example.invalid' and kind = 'mercado:resposta'), 'resposta vai por e-mail');
select set_config('teste.codigo', (select codigo from pedidos where id = (select v::uuid from t where k = 'p4')), true);
select pg_temp.sou(null);
set local role anon;
select pedido_problema(current_setting('teste.codigo'), 'diferente', 'Chegou com o vidro quebrado.');
reset role;
update pedidos set conclui_em = now() - interval '1 day' where id = (select v::uuid from t where k = 'p4');
select mercado_rotina();
select pg_temp.confere((select status = 'problema' from pedidos where id = (select v::uuid from t where k = 'p4')), 'problema aberto não conclui sozinho');
select pg_temp.barra(format('select mercado_devolucao_abrir(%L)', jsonb_build_object('pedido', (select v from t where k = 'p4'), 'quem', 'b1000000-0000-4000-8000-0000000000bb', 'equipe', true, 'motivo', 'x')), 'papel');
select pg_temp.barra(format('select mercado_devolucao_abrir(%L)', jsonb_build_object('pedido', (select v from t where k = 'p4'), 'quem', 'b1000000-0000-4000-8000-0000000000bb')), 'não encontrado');
-- Metade volta e o resto é liberado: a banca fica com metade da parte dela.
select pg_temp.confere((mercado_devolucao_abrir(jsonb_build_object('pedido', (select v from t where k = 'p4'), 'quem', 'e1000000-0000-4000-8000-0000000000ee', 'equipe', true, 'valor', 50, 'motivo', 'Metade volta.')) ->> 'valor')::numeric = 50, 'equipe devolve em parte');
select pg_temp.barra(format('select mercado_devolucao_abrir(%L)', jsonb_build_object('pedido', (select v from t where k = 'p4'), 'quem', 'e1000000-0000-4000-8000-0000000000ee', 'equipe', true, 'motivo', 'x')), 'andamento');
select mercado_devolvido((select v::uuid from t where k = 'p4'), 50, 'Metade volta.');
select pg_temp.confere((select (r ->> 'parte')::numeric = 42 and (r ->> 'parte')::numeric + (r ->> 'comissao')::numeric + 50 = (r ->> 'total')::numeric from (select pedido_resumo(k) r from pedidos k where id = (select v::uuid from t where k = 'p4')) x), 'a tela mostra a parte depois da devolução');
select pg_temp.sou('e1000000-0000-4000-8000-0000000000ee');
set local role authenticated;
select staff_pedido_liberar((select v::uuid from t where k = 'p4'), 'O restante fica com a banca.');
reset role;
select pg_temp.confere((select valor = 42 and disponivel_em = today_br() + 32 from banca_lancamentos where pedido_id = (select v::uuid from t where k = 'p4')), 'parte proporcional, disponível quando o cartão credita');

-- 8. Arquivo: baixa na hora; cancelar só antes de baixar ---------------------------------------------------
insert into t select 'p5', pg_temp.compra('caderno-de-tiragens-em-pdf', 'pdf@example.invalid')::text;
select set_config('teste.codigo', (select codigo from pedidos where id = (select v::uuid from t where k = 'p5')), true);
select pg_temp.confere(mercado_acesso_arquivo(jsonb_build_object('codigo', current_setting('teste.codigo'))) is null, 'sem pagar não baixa');
select mercado_confirmar((select v::uuid from t where k = 'p5'), 'pay_5', 23.01, today_br());
select pg_temp.confere(pedido_ver(current_setting('teste.codigo')) -> 'pode' ->> 'cancelar' = 'true', 'arquivo não baixado pode cancelar');
select pg_temp.confere(mercado_acesso_arquivo(jsonb_build_object('codigo', current_setting('teste.codigo'))) ->> 'nome' = 'caderno.pdf', 'pago, baixa');
select pg_temp.confere(pedido_ver(current_setting('teste.codigo')) -> 'pode' ->> 'cancelar' = 'false', 'baixou, não cancela sozinho');
select pg_temp.confere(mercado_acesso_arquivo(jsonb_build_object('pedido', (select v from t where k = 'p5'), 'quem', 'b1000000-0000-4000-8000-0000000000bb')) is null, 'outra conta não baixa');
update pedidos set conclui_em = now() - interval '1 minute' where id = (select v::uuid from t where k = 'p5');
select mercado_rotina();
select pg_temp.confere((select status = 'concluido' from pedidos where id = (select v::uuid from t where k = 'p5')), 'conclui sozinho no prazo');

-- 9. Repasse: junta o disponível, paga uma vez, volta ao saldo se falhar --------------------------------------
insert into staff_roles (profile_id, role) values ('e1000000-0000-4000-8000-0000000000ee', 'fundador');
select pg_temp.sou('e1000000-0000-4000-8000-0000000000ee');
set local role authenticated;
select pg_temp.confere(staff_repasses_preparar() = 1, 'um repasse');
select pg_temp.confere(staff_repasses_preparar() = 0, 'não prepara de novo com um em aberto');
reset role;
insert into t select 'r1', id::text from repasses;
select pg_temp.confere((select valor = 140 from repasses), 'leitura 120 + PDF 20; a vela só quando o cartão creditar');
select pg_temp.confere((banca_saldo((select v::uuid from t where k = 'banca')) ->> 'disponivel')::numeric = 0, 'saldo zerado');
select pg_temp.confere(not mercado_autorizar_saque(jsonb_build_object('id', 'tr_1', 'value', 140)), 'saque sem repasse aberto é recusado');
select mercado_repasse_abrir((select v::uuid from t where k = 'r1'), 'e1000000-0000-4000-8000-0000000000ee');
select pg_temp.barra(format('select mercado_repasse_abrir(%L, %L)', (select v from t where k = 'r1'), 'e1000000-0000-4000-8000-0000000000ee'), 'já foi enviado');
select mercado_repasse_enviado((select v::uuid from t where k = 'r1'), 'tr_1');
select pg_temp.confere(mercado_autorizar_saque('{"id": "tr_1", "value": 140, "bankAccount": {"cpfCnpj": "***.982.247-**"}}'), 'saque registrado passa');
select pg_temp.confere(not mercado_autorizar_saque('{"id": "tr_1", "value": 141}') and not mercado_autorizar_saque('{"id": "tr_1", "value": 140, "bankAccount": {"cpfCnpj": "***.111.247-**"}}') and not mercado_autorizar_saque('{"id": "tr_2", "value": 140}'), 'valor, documento ou número diferente: recusado');
select mercado_repasse_resultado('tr_1', 'falhou', 'Chave Pix inválida');
select mercado_repasse_resultado('tr_1', 'falhou', 'Chave Pix inválida');
select pg_temp.confere((select count(*) from email_outbox where kind like 'mercado:equipe-repasse-%') > 0, 'repasse que não saiu avisa a equipe, mesmo logo depois do aviso de repasses prontos');
select mercado_devolucao_falhou(id, 'teste') from pedidos;
select pg_temp.confere((select count(distinct kind) from email_outbox where kind like 'mercado:equipe-devolucao-%') = (select count(*) from pedidos) and (select count(*) from pedidos) > 1, 'cada devolução que não sai avisa a equipe');
select pg_temp.confere((banca_saldo((select v::uuid from t where k = 'banca')) ->> 'disponivel')::numeric = 140, 'falhou: volta ao saldo, uma vez só');
-- Trocou a chave: o repasse espera a equipe.
select pg_temp.sou('a1000000-0000-4000-8000-0000000000aa');
select banca_dados_salvar('{"nome_legal": "Maria da Silva", "documento": "529.982.247-25", "nascimento": "1990-01-01", "pix_tipo": "EMAIL", "pix_chave": "nova@example.invalid",
  "endereco": {"cep": "50000000", "rua": "Rua A", "numero": "1", "bairro": "Centro", "cidade": "Recife", "uf": "PE"}}');
select pg_temp.confere(mercado_preparar_repasses() = 0, 'chave nova sem conferência não recebe');
update bancas_privado set pix_conferido_em = now();
select pg_temp.confere(mercado_preparar_repasses() = 1, 'chave conferida recebe');
insert into t select 'r2', id::text from repasses where status = 'preparado';
select mercado_repasse_abrir((select v::uuid from t where k = 'r2'), 'e1000000-0000-4000-8000-0000000000ee');
select mercado_repasse_enviado((select v::uuid from t where k = 'r2'), 'tr_2');
select mercado_repasse_resultado('tr_2', 'pago', null, 'https://comprovante.example');
select pg_temp.confere((select sum(valor) = 42 from banca_lancamentos), 'só falta a vela');
-- Devolução depois do repasse: fica a dever e desconta das próximas vendas.
select mercado_devolvido((select v::uuid from t where k = 'p1'), 150, 'A equipe devolveu.');
select mercado_devolvido((select v::uuid from t where k = 'p1'), 150, 'A equipe devolveu.');
select pg_temp.confere((select sum(valor) = -78 from banca_lancamentos), 'devolução lançada uma vez só');

-- 10. Mudança de texto espera a equipe; preço vale na hora -----------------------------------------------------
set local role authenticated;
select anuncio_salvar((select v::uuid from t where k = 'texto'), '{"titulo": "Mapa astral com resultado garantido", "preco": "220"}');
reset role;
select pg_temp.confere((select titulo = 'Mapa astral comentado por escrito' and preco = 220 and revisao ->> 'titulo' = 'Mapa astral com resultado garantido' and cardinality(alertas) = 1 from anuncios where id = (select v::uuid from t where k = 'texto')), 'texto na fila com alerta, preço no ar');
select pg_temp.sou('e1000000-0000-4000-8000-0000000000ee');
set local role authenticated;
select staff_anuncio_decidir((select v::uuid from t where k = 'texto'), 'ajuste', 'Tire a promessa de resultado.');
select staff_anuncio_decidir((select v::uuid from t where k = 'vela'), 'pausar', 'Confira o material.');
select staff_banca_decidir((select v::uuid from t where k = 'banca'), 'suspender', 'Teste de suspensão.');
reset role;
select pg_temp.confere((select status = 'no_ar' and revisao is null and alertas = '{}' and nota_equipe = 'Tire a promessa de resultado.' from anuncios where id = (select v::uuid from t where k = 'texto'))
  and exists (select 1 from email_outbox where subject like 'A mudança não entrou:%' and body like '%continua no ar com o texto anterior%'), 'mudança devolvida: o anúncio segue no ar e a banca recebe o recado');
select pg_temp.confere((select revisao is null and status = 'no_ar' from anuncios where id = (select v::uuid from t where k = 'texto')), 'versão antiga segue no ar');
select pg_temp.confere((mercado_buscar('{}') ->> 'total')::int = 0, 'banca suspensa some da busca');
select pg_temp.confere(exists (select 1 from audit_log where table_name = 'bancas' and new_data ->> 'status' = 'suspensa' and actor = 'e1000000-0000-4000-8000-0000000000ee'), 'a decisão fica no histórico');

-- 11. Rotina do dia e exclusão de conta ---------------------------------------------------------------------------
update pedidos set concluido_em = now() - interval '100 days' where id = (select v::uuid from t where k = 'p4');
select mercado_diario();
select pg_temp.confere((select endereco is null and respostas is null from pedidos where id = (select v::uuid from t where k = 'p4')), 'endereço apagado 90 dias depois');
select pg_temp.sou('a1000000-0000-4000-8000-0000000000aa');
select pg_temp.barra($$select delete_my_account('EXCLUIR')$$, 'pedidos abertos');

-- 12. O resto dos caminhos: turma com data, remarcar, entrega por escrito, pausas, decisões --------------------------
select staff_banca_decidir((select v::uuid from t where k = 'banca'), 'reativar') from (select pg_temp.sou('e1000000-0000-4000-8000-0000000000ee')) x;
select pg_temp.sou('a1000000-0000-4000-8000-0000000000aa');
insert into t select 'turma', anuncio_salvar(null, jsonb_build_object('tipo', 'hora', 'categoria', 'aulas-e-cursos', 'titulo', 'Oficina de velas em grupo', 'descricao', 'Duas horas ao vivo para fazer a sua primeira vela em casa, passo a passo, em turma pequena.',
  'inclui', jsonb_build_array('2 horas ao vivo'), 'preco', '90', 'duracao_min', '120', 'vagas', '2', 'datas', jsonb_build_array((today_br() + 100 + time '10:00') at time zone 'America/Sao_Paulo'))) ->> 'id';
select anuncio_enviar((select v::uuid from t where k = 'turma'));
select pg_temp.barra(format('select anuncio_enviar(%L)', (select v from t where k = 'turma')), 'já foi enviado');
select pg_temp.sou('e1000000-0000-4000-8000-0000000000ee');
select staff_anuncio_decidir((select v::uuid from t where k = 'turma'), 'aprovar');
select pg_temp.sou(null);
select pg_temp.confere((mercado_horarios('oficina-de-velas-em-grupo') -> 0 -> 'horas' -> 0 ->> 'restam')::int = 2, 'turma com data marcada, daqui a 100 dias');
insert into t select 't1', pg_temp.compra('oficina-de-velas-em-grupo', 't1@example.invalid', jsonb_build_object('inicio', (today_br() + 100 + time '10:00') at time zone 'America/Sao_Paulo'))::text;
insert into t select 't2', pg_temp.compra('oficina-de-velas-em-grupo', 't2@example.invalid', jsonb_build_object('inicio', (today_br() + 100 + time '10:00') at time zone 'America/Sao_Paulo'))::text;
select pg_temp.barra(format('select pg_temp.compra(%L, %L, %L)', 'oficina-de-velas-em-grupo', 't3@example.invalid', jsonb_build_object('inicio', (today_br() + 100 + time '10:00') at time zone 'America/Sao_Paulo')), 'reservado');
select pg_temp.confere(mercado_confirmar((select v::uuid from t where k = 't1'), 'p', 88, today_br()) ->> 'acao' = 'ok' and mercado_confirmar((select v::uuid from t where k = 't2'), 'p', 88, today_br()) ->> 'acao' = 'ok', 'duas vagas, duas vendas');
select pg_temp.confere(mercado_inicio() -> 'total' <> '0' and jsonb_array_length(mercado_mapa() -> 'anuncios') >= 3 and jsonb_array_length(mercado_inicio() -> 'com_horario') >= 1, 'primeira página e mapa');
select mercado_buscar(jsonb_build_object('ordem', o, 'nota', '4', 'tipo', 'hora')) from unnest(array['menor', 'maior', 'nota', 'novos', 'recomendados']) o;
-- Remarcar.
insert into t select 'p6', pg_temp.compra('leitura-de-taro-por-video', 'remarca@example.invalid', jsonb_build_object('inicio', (select min(x.inicio) from mercado_vagas((select v::uuid from t where k = 'hora'), today_br() + 6, 1) x)))::text;
select mercado_confirmar((select v::uuid from t where k = 'p6'), 'pay_6', 148, today_br());
select set_config('teste.codigo', (select codigo from pedidos where id = (select v::uuid from t where k = 'p6')), true);
select pg_temp.barra(format('select pedido_remarcar(%L, now() + interval %L)', current_setting('teste.codigo'), '90 minutes'), 'reservado');
select pedido_remarcar(current_setting('teste.codigo'), (select min(x.inicio) from mercado_vagas((select v::uuid from t where k = 'hora'), today_br() + 8, 1) x));
select pg_temp.confere((select inicio::date >= today_br() + 7 from pedidos where id = (select v::uuid from t where k = 'p6')), 'remarcado');
-- Entrega por escrito, anexos, conversa, atraso.
insert into t select 'p7', pg_temp.compra('mapa-astral-comentado-por-escrito', 'mapa@example.invalid')::text;
select mercado_confirmar((select v::uuid from t where k = 'p7'), 'pay_7', 217, today_br());
update pedidos set prazo_em = now() - interval '1 hour' where id = (select v::uuid from t where k = 'p7');
update pedidos set inicio = now() + interval '50 minutes', fim = now() + interval '110 minutes', criado_em = now() - interval '5 days' where id = (select v::uuid from t where k = 'p6');
select mercado_rotina(); select mercado_rotina();
select pg_temp.confere((select count(*) = 2 from email_outbox where kind = 'mercado:lembrete' and subject like 'Começa às%' or (kind = 'mercado:lembrete' and subject like 'Você atende%')), 'lembrete de uma hora, uma vez');
select pg_temp.confere((select count(*) = 1 from email_outbox where kind = 'mercado:prazo' and to_email = 'mapa@example.invalid'), 'aviso de atraso para quem comprou, uma vez');
select pg_temp.sou('a1000000-0000-4000-8000-0000000000aa');
select banca_entregar((select v::uuid from t where k = 'p6'), '{"sala": "https://meet.example/outra"}');
select pg_temp.barra(format('select banca_entregar(%L, %L)', (select v from t where k = 'p7'), '{}'), 'Escreva a entrega');
select pg_temp.confere(mercado_acesso_arquivo(jsonb_build_object('pedido', (select v from t where k = 'p7'), 'quem', 'a1000000-0000-4000-8000-0000000000aa', 'anexar', true)) ->> 'papel' = 'banca', 'a banca anexa');
select mercado_anexo((select v::uuid from t where k = 'p7'), 'banca', 'pedido/' || (select v from t where k = 'p7') || '/mapa.pdf', 'mapa.pdf');
select banca_entregar((select v::uuid from t where k = 'p7'), '{}');
select banca_escrever((select v::uuid from t where k = 'p7'), 'Qualquer dúvida, escreva.');
select pg_temp.confere(jsonb_array_length(banca_pedido((select v::uuid from t where k = 'p7')) -> 'mensagens') >= 4 and (minha_banca() -> 'dinheiro' ->> 'guardado')::numeric > 0, 'pedido e saldo guardado');
select banca_responder_avaliacao((select (v ->> 'id')::uuid from jsonb_array_elements(minha_banca() -> 'avaliacoes') v limit 1), 'Obrigada pela confiança.');
select banca_pausar(true); select banca_pausar(false); select banca_pausar(true, today_br() + 5);
select pg_temp.confere((mercado_buscar('{}') ->> 'total')::int = 0, 'férias tiram da busca');
select banca_pausar(false);
select banca_bloquear(today_br() + 20, today_br() + 22);
select pg_temp.confere((select count(*) = 0 from mercado_vagas((select v::uuid from t where k = 'hora'), today_br() + 20, 3)), 'folga sem horário');
select banca_bloquear(null, null, (select (x ->> 'id')::uuid from jsonb_array_elements(minha_banca() -> 'bloqueios') x limit 1));
select anuncio_acao((select v::uuid from t where k = 'pdf'), 'pausar'); select anuncio_acao((select v::uuid from t where k = 'pdf'), 'retomar'); select anuncio_acao((select v::uuid from t where k = 'pdf'), 'desfazer'); select anuncio_acao((select v::uuid from t where k = 'pdf'), 'apagar');
select pg_temp.confere(mercado_anuncio('caderno-de-tiragens-em-pdf') ->> 'encerrado' = 'true', 'anúncio apagado leva à categoria');
select banca_salvar(jsonb_build_object('nome', 'Lua Nova', 'bio', 'Leio tarô há doze anos e faço velas de cera de abelha no meu ateliê, em Recife.', 'foto', '', 'foto_capa', (select v from t where k = 'banca') || '/capa.jpg', 'capa', 'sol'));
-- Foto nova passa pela equipe; desenho troca na hora; voltar ao texto de antes desfaz a mudança; salvar a agenda não mexe nela.
select pg_temp.confere((select b ->> 'foto_capa' is null and b ->> 'capa' = 'sol' and b -> 'revisao' ? 'foto_capa' and not b -> 'revisao' ? 'foto' from (select minha_banca() -> 'banca' b) x), 'foto espera a equipe; desenho vale na hora');
select pg_temp.confere((minha_banca() -> 'banca' -> 'revisao' ->> 'nome') = 'Lua Nova', 'mudança esperando a equipe');
select banca_salvar('{"antecedencia_h": "24"}'); select pg_temp.confere((minha_banca() -> 'banca' -> 'revisao' ->> 'nome') = 'Lua Nova', 'salvar a agenda não apaga a mudança');
select pg_temp.confere((mercado_comprador() ->> 'cadastro')::boolean is false, 'quem nunca pagou informa o CPF');
select mercado_salvar('leitura-de-taro-por-video', true); select pg_temp.confere(jsonb_array_length(mercado_meus_salvos()) = 1, 'salvos'); select mercado_salvar('leitura-de-taro-por-video', false);
select meus_pedidos();
select pedidos_reenviar((select email from pedidos where pago_em is not null order by criado_em limit 1)); select pedidos_reenviar((select email from pedidos where pago_em is not null order by criado_em limit 1)); select pedidos_reenviar('ninguem@exemplo.org');
select pg_temp.confere((select count(*) = 1 and bool_and(body like '%pedido.html#t=%') from email_outbox where kind = 'mercado:links'), 'os links voltam por e-mail, uma vez a cada meia hora, e só para quem comprou');
select pg_temp.sou('e1000000-0000-4000-8000-0000000000ee');
select staff_banca_decidir((select v::uuid from t where k = 'banca'), 'aprovar_texto');
select pg_temp.confere((select nome = 'Lua Nova' and slug = 'lua-nova-atelie' from bancas) and (select busca like '%lua nova %' and busca not like '%atelie%' from anuncios where id = (select v::uuid from t where k = 'hora')), 'nome novo na banca e na busca; o endereço não muda');
select pg_temp.confere(mercado_banca('lua-nova-atelie') ->> 'foto_capa' like '%/capa.jpg' and mercado_banca('lua-nova-atelie') ->> 'retrato' = 'taro', 'a foto aprovada aparece na capa');
select pg_temp.sou('a1000000-0000-4000-8000-0000000000aa');
select banca_salvar((select jsonb_build_object('nome', b ->> 'nome', 'bio', b ->> 'bio', 'foto', '', 'foto_capa', '') from (select minha_banca() -> 'banca' b) x));
select pg_temp.confere((select b ->> 'foto_capa' is null and b ->> 'revisao' is null from (select minha_banca() -> 'banca' b) x), 'tirar a foto volta ao desenho na hora; salvar sem mudar o texto não chama a equipe');
select pg_temp.sou('e1000000-0000-4000-8000-0000000000ee');
select staff_banca_decidir((select v::uuid from t where k = 'banca'), 'conferir_pix'); select staff_mercado_banca((select v::uuid from t where k = 'banca'));
select staff_pedido((select v::uuid from t where k = 'p7')); select staff_mercado();
select staff_denuncia_resolver((select id from mercado_denuncias limit 1), 'Sem problema.');
select pg_temp.barra(format('select staff_avaliacao_ocultar(%L, true)', (select id from mercado_avaliacoes)), 'motivo');
select staff_avaliacao_ocultar((select id from mercado_avaliacoes), true, 'Dado pessoal no texto.');
select pg_temp.confere((select nota is null and avaliacoes = 0 from anuncios where id = (select v::uuid from t where k = 'hora')), 'avaliação escondida sai da nota');
insert into banca_lancamentos (banca_id, tipo, valor, nota) select v::uuid, 'ajuste', 500, 'teste' from t where k = 'banca';
select staff_repasses_preparar();
select mercado_repasse_abrir(id, 'e1000000-0000-4000-8000-0000000000ee') from repasses where status = 'preparado';
select mercado_repasse_recusado((select id from repasses where status = 'enviado'), 'Saldo insuficiente');
select staff_repasse((select id from repasses where status = 'preparado'), 'cancelar'); select staff_repasses_preparar();
select staff_repasse((select id from repasses where status = 'preparado'), 'pago_por_fora', 'Pix manual');
select pg_temp.confere(jsonb_array_length(staff_mercado_contas(today_br() - 30, today_br())) = (select count(*) from pedidos where pago_em is not null and pago_em > now() - interval '30 days'), 'a planilha da contabilidade tem todas as vendas pagas');
insert into criadores (profile_id, nome_publico) select dono, 'Lua Nova' from bancas where id = (select v::uuid from t where k = 'banca');
insert into cursos (slug, titulo, criador_id, preco, status) select 'curso-de-teste-m', 'Curso de teste', dono, 100, 'publicado' from bancas where id = (select v::uuid from t where k = 'banca');
insert into compras_curso (curso_id, profile_id, canal, preco_cheio, valor) select c.id, 'e1000000-0000-4000-8000-0000000000ee', x.canal, 100, 100 from cursos c, (values ('vitrine')) x(canal) where c.slug = 'curso-de-teste-m';
select confirmar_compra_curso((select k.id from compras_curso k join cursos c on c.id = k.curso_id where c.slug = 'curso-de-teste-m'), 'pay_curso_m');
select mercado_juntar_cursos();
select pg_temp.confere(not exists (select 1 from banca_lancamentos where nota = 'Vendas dos seus cursos'), 'curso vendido hoje ainda não entra no repasse');
update lancamentos_criador set created_at = now() - interval '34 days' where compra_id = (select k.id from compras_curso k join cursos c on c.id = k.curso_id where c.slug = 'curso-de-teste-m');
select mercado_juntar_cursos(); select mercado_juntar_cursos();
select pg_temp.confere((select count(*) = 1 and sum(valor) = 80 from banca_lancamentos where nota = 'Vendas dos seus cursos') and (select sum(valor) = 0 from lancamentos_criador l join bancas b on b.dono = l.criador_id where b.id = (select v::uuid from t where k = 'banca')), 'curso: 80% entram uma vez só no saldo da banca');
select estornar_compra_curso((select k.id from compras_curso k join cursos c on c.id = k.curso_id where c.slug = 'curso-de-teste-m')); select mercado_juntar_cursos();
select pg_temp.confere((select sum(valor) = 0 from banca_lancamentos where nota = 'Vendas dos seus cursos'), 'estorno depois do repasse desconta do próximo');
select pg_temp.confere((select x ->> 'comissao' = '0' and x ->> 'situacao' = 'devolvido' from jsonb_array_elements(staff_mercado_contas(today_br() - 1, today_br())) x where x ->> 'anuncio' = 'Curso de teste'), 'curso estornado aparece na planilha');
select pg_temp.barra('select staff_mercado_contas(today_br(), today_br() - 1)', 'período');
select pg_temp.barra(format('select staff_repasse(%L, %L)', (select max(id::text) from repasses where status = 'pago'), 'cancelar'), 'indisponível');
select pg_temp.barra(format('select staff_banca_decidir(%L, %L, %L)', (select v from t where k = 'banca'), 'encerrar', 'teste'), 'pedidos abertos');
-- Menos de R$ 20 espera a semana seguinte; com a banca encerrada, sai qualquer valor (termos do vendedor).
insert into banca_lancamentos (banca_id, tipo, valor, nota) select banca_id, 'ajuste', 15 - sum(valor) filter (where disponivel_em <= today_br()), 'resto de 15' from banca_lancamentos group by banca_id;
select pg_temp.confere(mercado_preparar_repasses() = 0, 'R$ 15 espera');
update bancas set status = 'encerrada' where id = (select v::uuid from t where k = 'banca');
select pg_temp.confere(mercado_preparar_repasses() = 1, 'banca encerrada recebe o resto');
select pg_temp.confere((select valor = 15 from repasses where status = 'preparado'), 'o resto inteiro');
select staff_repasse((select id from repasses where status = 'preparado'), 'pago_por_fora', 'Pix manual');
update bancas set status = 'no_ar' where id = (select v::uuid from t where k = 'banca');
-- Prazo em dias úteis: pula fim de semana e feriado nacional e vale até o fim do dia.
select pg_temp.confere(mercado_feriado('2027-03-26') and mercado_feriado('2026-04-03') and mercado_feriado('2026-12-25') and not mercado_feriado('2026-12-24') and not mercado_feriado('2027-02-09'), 'Sexta da Paixão e Natal são feriado; véspera e Carnaval, não');
select pg_temp.confere(mercado_prazo('2026-12-22 21:00-03', 3) = '2026-12-28 23:59:59-03', 'terça, 3 dias, com o Natal no meio: segunda');
select pg_temp.confere(mercado_prazo('2026-12-26 02:00Z', 1) = '2026-12-28 23:59:59-03', 'noite de sexta em Brasília: o dia útil seguinte é segunda');
select pg_temp.confere(mercado_prazo('2027-01-04 10:00-03', 0) = '2027-01-05 23:59:59-03', 'zero vale um');
select pg_temp.confere((select prazo_em = mercado_prazo(pago_em, 3) from pedidos where tipo = 'produto' and pago_em is not null and prazo_em > pago_em order by pago_em limit 1), 'a compra usa o prazo em dias úteis');
-- Avise-me quando abrir: um aviso só, para quem espera por categoria que já tem anúncio.
update bancas set status = 'pausada' where id = (select v::uuid from t where k = 'banca');
select pg_temp.sou(null);
insert into t select 'cat', categoria from anuncios where status = 'no_ar' limit 1;
insert into t select 'vazia', slug from mercado_categorias c where not exists (select 1 from anuncios a where a.categoria = c.slug and a.status = 'no_ar') limit 1;
set local role anon;
select mercado_esperar(' Quer@Example.Invalid ', (select v from t where k = 'cat')); select mercado_esperar('quer@example.invalid', (select v from t where k = 'cat'));
select mercado_esperar('quer@example.invalid'); select mercado_esperar('quer@example.invalid', (select v from t where k = 'vazia'));
select pg_temp.barra('select mercado_esperar(''sem arroba'')', 'e-mail'); select pg_temp.barra('select mercado_esperar(''a@b.co'', ''nada'')', 'categoria');
select pg_temp.barra('select * from mercado_esperas', 'permission'); select pg_temp.barra('select mercado_avisar_esperas()', 'permission'); select pg_temp.barra('select staff_mercado_esperas()', 'permission');
reset role;
select pg_temp.confere((select count(*) = 3 and bool_and(email = 'quer@example.invalid') from mercado_esperas), 'repetido não entra duas vezes');
select pg_temp.confere(mercado_avisar_esperas() = 0, 'com a banca pausada ninguém é avisado');
update bancas set status = 'no_ar' where id = (select v::uuid from t where k = 'banca');
select pg_temp.confere(mercado_avisar_esperas() = 2 and mercado_avisar_esperas() = 0, 'avisa a categoria e o Mercado, uma vez');
select pg_temp.confere((select count(*) = 2 from email_outbox where kind = 'mercado:abriu' and to_email = 'quer@example.invalid') and (select count(*) = 1 from mercado_esperas), 'quem foi avisado sai da lista; a categoria vazia espera');
select pg_temp.sou('b1000000-0000-4000-8000-0000000000bb'); select pg_temp.barra('select staff_mercado_esperas()', 'equipe');
select pg_temp.sou('e1000000-0000-4000-8000-0000000000ee'); select pg_temp.confere(staff_mercado_esperas() -> 0 ->> 'n' = '1', 'a equipe vê quantos esperam');
-- A equipe compra como todo mundo: 'minha' é só de quem é dono da banca. O cartão leva a nota da banca.
select pg_temp.confere((select count(*) > 0 and bool_and(mercado_anuncio(slug) ->> 'minha' = 'false' and mercado_anuncio(slug) ? 'banca_nota') from anuncios where status = 'no_ar'), 'para a equipe, o anúncio não é dela');
select pg_temp.sou('a1000000-0000-4000-8000-0000000000aa'); select pg_temp.confere((select bool_and(mercado_anuncio(slug) ->> 'minha' = 'true') from anuncios where status = 'no_ar'), 'para quem é dono, é');
select pg_temp.sou(null); select pg_temp.confere((select bool_and(mercado_anuncio(slug) ->> 'minha' = 'false') from anuncios where status = 'no_ar'), 'para o visitante, não');
-- Notificação no celular: só para quem ligou, sem o texto da conversa.
select mercado_email_banca((select v::uuid from t where k = 'banca'), 'Mensagem no pedido', 'segredo', 'mensagem');
select pg_temp.confere(not exists (select 1 from push_outbox where kind like 'mercado-%'), 'sem aparelho, nada na fila');
insert into push_subscriptions (profile_id, endpoint, p256dh, auth) select dono, 'https://fcm.googleapis.com/teste', 'x', 'y' from bancas where id = (select v::uuid from t where k = 'banca');
select mercado_email_banca((select v::uuid from t where k = 'banca'), 'Mensagem no pedido', 'segredo', 'mensagem');
select mercado_email_banca((select v::uuid from t where k = 'banca'), 'Nova venda: Vela', E'Ana comprou.\n\nPoste até 28/12.', 'venda');
select mercado_email_banca((select v::uuid from t where k = 'banca'), 'Repasse feito', 'Mandamos.', 'repasse');
select pg_temp.confere((select count(*) = 2 and bool_and(body not like '%segredo%') and bool_or(body = 'Ana comprou.') from push_outbox where kind like 'mercado-%'), 'venda e mensagem notificam; o texto da conversa não vai para a tela bloqueada');
-- Frete pelo CEP: o pacote é conferido, o CEP da banca não aparece e o pedido só aceita o envio que veio do servidor.
select pg_temp.confere(mercado_pacote('{"peso": 500, "c": 24, "l": 16, "a": 6}') = '{"peso": 500, "c": 24, "l": 16, "a": 6}' and mercado_pacote('{"peso": 31000, "c": 24, "l": 16, "a": 6}') is null
  and mercado_pacote('{"peso": 500, "c": 90, "l": 90, "a": 90}') is null and mercado_pacote('{"peso": "x", "c": 24, "l": 16, "a": 6}') is null and mercado_pacote('{"peso": 500}') is null and mercado_pacote('null') is null, 'limites dos Correios');
select pg_temp.sou('a1000000-0000-4000-8000-0000000000aa');
insert into t select 'cep', anuncio_salvar(null, jsonb_build_object('tipo', 'produto', 'categoria', 'velas-e-altar', 'titulo', 'Castiçal de barro cozido', 'descricao', 'Castiçal pequeno de barro cozido, feito à mão, para uma vela comum. Cada peça sai um pouco diferente da outra.',
  'inclui', jsonb_build_array('1 castiçal'), 'preco', '50', 'frete', '0', 'estoque', '5', 'prazo_dias', '3', 'pacote', '{"peso": 500, "c": 24, "l": 16, "a": 6}'::jsonb)) ->> 'id';
select pg_temp.barra(format('select anuncio_salvar(%L, %L)', (select v from t where k = 'cep'), '{"pacote": {"peso": 90000, "c": 24, "l": 16, "a": 6}}'), 'Confira o pacote');
select anuncio_salvar((select v::uuid from t where k = 'cep'), '{"preco": "60"}');
select pg_temp.confere((select pacote ->> 'peso' = '500' and preco = 60 from anuncios where id = (select v::uuid from t where k = 'cep')), 'mudar o preço não mexe no pacote');
update anuncios set status = 'no_ar' where id = (select v::uuid from t where k = 'cep');
insert into t select 'cep-slug', slug from anuncios where id = (select v::uuid from t where k = 'cep');
select pg_temp.sou(null);
select pg_temp.confere(mercado_anuncio((select v from t where k = 'cep-slug')) ->> 'por_cep' = 'true' and not mercado_anuncio((select v from t where k = 'cep-slug')) ? 'pacote', 'a página sabe que é pelo CEP, sem as medidas');
insert into t select 'cotacao', mercado_frete_dados((select v from t where k = 'cep-slug'), '20040002', 2, null)::text;
select pg_temp.confere((select v::jsonb ->> 'origem' ~ '^\d{8}$' and v::jsonb ->> 'quantidade' = '2' and (v::jsonb ->> 'valor')::numeric = 60 and v::jsonb -> 'opcoes' = 'null' from t where k = 'cotacao'), 'o servidor recebe origem, pacote e valor');
select mercado_frete_guardar((select v::jsonb ->> 'chave' from t where k = 'cotacao'), '[{"id": 1, "nome": "PAC", "empresa": "Correios", "preco": 22.1, "dias": 7}]');
select pg_temp.confere(mercado_frete_dados((select v from t where k = 'cep-slug'), '20040002', 2, null) -> 'opcoes' -> 0 ->> 'preco' = '22.1' and mercado_frete_dados((select v from t where k = 'cep-slug'), '20040002', 1, null) -> 'opcoes' = 'null', 'a mesma pergunta usa a cotação guardada; outra quantidade, não');
update mercado_cotacoes set em = now() - interval '7 hours';
select pg_temp.confere(mercado_frete_dados((select v from t where k = 'cep-slug'), '20040002', 2, null) -> 'opcoes' = 'null', 'depois de 6 horas, pergunta de novo');
select pg_temp.barra(format('select mercado_frete_dados(%L, %L, 1, null)', (select v from t where k = 'cep-slug'), '123'), '8 números');
select pg_temp.barra(format('select mercado_frete_dados(%L, %L, 1, null)', 'nao-existe', '20040002'), 'saiu do ar');
insert into mercado_cotacoes (chave, opcoes) select 'x' || n, '[]' from generate_series(1, 150) n;
select pg_temp.barra(format('select mercado_frete_dados(%L, %L, 1, null)', (select v from t where k = 'cep-slug'), '20040002'), 'Muita gente');
delete from mercado_cotacoes;
select pg_temp.barra(format('select pg_temp.compra(%L, %L, %L)', (select v from t where k = 'cep-slug'), 'cep@example.invalid', '{"endereco": {"cep": "20040002", "rua": "Rua C", "numero": "3", "bairro": "Centro", "cidade": "Rio de Janeiro", "uf": "RJ"}}'), 'Escolha como quer receber');
insert into t select 'p-cep', pg_temp.compra((select v from t where k = 'cep-slug'), 'cep@example.invalid', '{"quantidade": 2, "envio": {"id": 1, "nome": "PAC", "empresa": "Correios", "preco": 22.1, "dias": 7}, "endereco": {"cep": "20040002", "rua": "Rua C", "numero": "3", "bairro": "Centro", "cidade": "Rio de Janeiro", "uf": "RJ"}}')::text;
select pg_temp.confere((select frete = 22.1 and total = 142.1 and comissao = 24 and parte_banca = 118.1 and envio ->> 'nome' = 'PAC' from pedidos where id = (select v::uuid from t where k = 'p-cep')), 'o envio entra no total e vai inteiro para a banca');
select pg_temp.confere((select pedido_ver(codigo) -> 'envio' ->> 'dias' = '7' and pedido_resumo(k) -> 'envio' ->> 'nome' = 'PAC' from pedidos k where id = (select v::uuid from t where k = 'p-cep')), 'quem comprou e a banca veem o serviço escolhido');
select pg_temp.sou('a1000000-0000-4000-8000-0000000000aa');
select anuncio_salvar((select v::uuid from t where k = 'cep'), '{"pacote": null, "frete": "15"}');
select pg_temp.confere((select pacote is null and frete = 15 from anuncios where id = (select v::uuid from t where k = 'cep')), 'voltar ao valor único apaga o pacote');
select pg_temp.sou(null);
select pg_temp.barra(format('select mercado_frete_dados(%L, %L, 1, null)', (select v from t where k = 'cep-slug'), '20040002'), 'mudou');
set local role anon;
select pg_temp.barra('select mercado_frete_dados(''x'', ''20040002'', 1, null)', 'permission'); select pg_temp.barra('select mercado_frete_guardar(''x'', ''[]'')', 'permission'); select pg_temp.barra('select mercado_frete_aviso(''x'')', 'permission'); select pg_temp.barra('select * from mercado_cotacoes', 'permission');
reset role;
-- A conta do Melhor Envio: só o fundador liga; o código vale uma vez; a chave se renova por um só de cada vez.
select pg_temp.confere(mercado_envio_chave() is null, 'sem ligar, não há chave');
select pg_temp.barra('select mercado_envio_comecar(''b1000000-0000-4000-8000-0000000000bb'')', 'fundador');
insert into staff_roles (profile_id, role) values ('e1000000-0000-4000-8000-0000000000ee', 'fundador') on conflict do nothing;
insert into t select 'estado', mercado_envio_comecar('e1000000-0000-4000-8000-0000000000ee');
select pg_temp.confere(not mercado_envio_voltou('x') and not mercado_envio_voltou(null), 'código errado não passa');
select pg_temp.confere(mercado_envio_voltou((select v from t where k = 'estado')), 'o código certo passa');
select pg_temp.confere(not mercado_envio_voltou((select v from t where k = 'estado')), 'uma vez só');
update t set v = mercado_envio_comecar('e1000000-0000-4000-8000-0000000000ee') where k = 'estado'; update mercado_envio_conta set estado_em = now() - interval '16 minutes';
select pg_temp.confere(not mercado_envio_voltou((select v from t where k = 'estado')), 'depois de 15 minutos, não');
select mercado_envio_guardar('chave-1', 'troca-1', 2592000, true);
select pg_temp.confere(mercado_envio_chave() = '{"acesso": "chave-1", "vale": true}' and mercado_envio_chave(true) = '{"acesso": "chave-1", "vale": true}', 'chave nova não se troca');
update mercado_envio_conta set renovada_em = now() - interval '8 days';
select pg_temp.confere(mercado_envio_chave() ->> 'renovacao' = 'troca-1' and not mercado_envio_chave() ? 'renovacao', 'com uma semana, um só renova');
select mercado_envio_guardar('chave-2', 'troca-2', 2592000, false);
select pg_temp.confere(mercado_envio_chave() ->> 'acesso' = 'chave-2' and (select conectada_em is not null and renovando_em is null from mercado_envio_conta), 'a nova fica');
update mercado_envio_conta set renovada_em = now() - interval '1 hour';
select pg_temp.confere(not mercado_envio_chave() ? 'renovacao' and mercado_envio_chave(true) ->> 'renovacao' = 'troca-2', 'recusada antes da hora: renova já');
update mercado_envio_conta set vence_em = now() - interval '1 day';
select pg_temp.confere(mercado_envio_chave() ->> 'vale' = 'false', 'vencida não vale');
select pg_temp.sou('e1000000-0000-4000-8000-0000000000ee'); select pg_temp.confere(staff_mercado_envio() ->> 'ligado' = 'false', 'o painel mostra desligado');
update mercado_envio_conta set vence_em = now() + interval '1 day'; select pg_temp.confere(staff_mercado_envio() ->> 'ligado' = 'true' and staff_mercado_envio()::text not like '%chave-2%', 'ligado, sem mostrar a chave');
select pg_temp.sou('b1000000-0000-4000-8000-0000000000bb'); select pg_temp.barra('select staff_mercado_envio()', 'equipe'); select pg_temp.sou(null);
set local role authenticated;
select pg_temp.barra('select * from mercado_envio_conta', 'permission'); select pg_temp.barra('select mercado_envio_chave()', 'permission'); select pg_temp.barra('select mercado_envio_comecar(''e1000000-0000-4000-8000-0000000000ee'')', 'permission');
select pg_temp.barra('select mercado_envio_guardar(''a'', ''b'', 1, true)', 'permission'); select pg_temp.barra('select mercado_envio_voltou(''a'')', 'permission');
reset role;
select mercado_frete_aviso('teste'); select mercado_frete_aviso('teste');
select pg_temp.confere((select count(*) = count(distinct profile_id) and count(*) > 0 from email_outbox where kind = 'mercado:equipe-frete'), 'um aviso por dia para a equipe');
-- Sem pedidos abertos e sem saldo, a conta sai; os registros de venda ficam sem dono.
update pedidos set status = 'concluido'; insert into banca_lancamentos (banca_id, tipo, valor, nota) select banca_id, 'ajuste', -sum(valor), 'zera' from banca_lancamentos group by banca_id;
select pg_temp.sou('a1000000-0000-4000-8000-0000000000aa');
select delete_my_account('EXCLUIR');
select pg_temp.confere((select dono is null and status = 'encerrada' from bancas) and (select count(*) > 0 from pedidos), 'conta excluída, vendas guardadas');

rollback;
