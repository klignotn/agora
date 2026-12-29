-- A YouDraw na banca da Ágora: ela produz e envia; a venda e o pagamento continuam no nosso site.
-- 1. O fundador escolhe no painel um produto da conta dele na YouDraw e o põe à venda (cores e tamanhos vêm de lá).
-- 2. Quem compra paga aqui, pelo Asaas. O pedido pago entra numa fila e o servidor o cria na YouDraw.
-- 3. O fundador paga a produção (nada é pago sozinho). Dali em diante o rastreio chega ao pedido por conta própria.
-- Quem conversa com a YouDraw são as Edge Functions youdraw, mercado e asaas-webhook. Documentação: docs/mercado.md.

-- ---------- 1. O anúncio ----------

alter table anuncios add column youdraw text unique,  -- o id do produto na YouDraw
  add column variantes jsonb,                         -- [{sku, cor, hex, tamanho, custo, tem, foto}]; o custo é só da equipe
  add column variantes_em timestamptz,                -- a última conferência com a YouDraw
  add constraint anuncios_youdraw check ((youdraw is null) = (variantes is null) and (youdraw is null or tipo = 'produto'));

/** Feito sob encomenda: não há estoque para contar nem pacote para medir. Esgota só quando nenhuma cor ou tamanho tem peça. */
create function anuncio_youdraw() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.youdraw is not null then
    new.estoque := case when exists (select 1 from jsonb_array_elements(new.variantes) v where (v ->> 'tem')::boolean) then 999 else 0 end;
    new.pacote := null;
    new.frete := 0;
  end if;
  return new;
end;
$$;
create trigger anuncio_youdraw before insert or update on anuncios for each row execute function anuncio_youdraw();

/** A cor e o tamanho pedidos, se houver peça. */
create function youdraw_variante(a anuncios, p_sku text) returns jsonb
language sql stable as $$
  select v from jsonb_array_elements(a.variantes) v where v ->> 'sku' = p_sku and (v ->> 'tem')::boolean limit 1;
$$;

/** Quem responde pela banca da casa: a empresa que mantém a Ágora, com os dados do rodapé do site. */
create function casa_empresa() returns jsonb
language sql immutable as $$
  select '{"nome": "Iuri Piragibe Comunicação e Audiovisual Ltda.", "tipo": "cnpj", "documento": "68.595.950/0001-40"}'::jsonb;
$$;

-- Igual à anterior, menos para o que a YouDraw produz: não há postagem nem repasse, e quem vende é a empresa do rodapé.
create or replace function casa_antes_de_vender() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'no_ar' and new.youdraw is null and exists (select 1 from bancas where id = new.banca_id and casa) and not exists (select 1 from bancas_privado where banca_id = new.banca_id) then
    raise exception 'Antes do primeiro anúncio da Ágora, complete "Dados e Pix" no painel da banca.' using errcode = '22023';
  end if;
  return new;
end;
$$;

/** O que o Mercado mostra. Igual à anterior, e a banca da casa vende mesmo sem dono (o fundador pode já ter outra). */
create or replace function mercado_visivel(a anuncios, b bancas) returns boolean
language sql stable as $$
  select a.status = 'no_ar' and b.status = 'no_ar' and (b.dono is not null or b.casa) and (b.pausada_ate is null or b.pausada_ate < today_br());
$$;

/** Igual à anterior. Sem dono, os avisos da banca da casa vão para o fundador, que responde pelo painel. */
create or replace function mercado_email_banca(p_banca uuid, p_assunto text, p_corpo text, p_tipo text) returns void
language sql security definer set search_path = public, auth as $$
  select mercado_email(u.email::text, b.dono, p_assunto, p_corpo || E'\n\nhttps://novaagora.org/minha-banca.html', p_tipo)
    from bancas b join auth.users u on u.id = b.dono where b.id = p_banca;
  select mercado_email(u.email::text, u.id, p_assunto, p_corpo || E'\n\nhttps://novaagora.org/admin.html#mercado', p_tipo)
    from bancas b join staff_roles r on r.role = 'fundador' join auth.users u on u.id = r.profile_id where b.id = p_banca and b.casa and b.dono is null;
  select mercado_notificar_banca(p_banca, p_assunto, p_corpo, p_tipo);
$$;

-- ---------- 2. O pedido na YouDraw ----------

create table youdraw_pedidos (
  pedido_id    uuid primary key references pedidos (id) on delete cascade,
  sku          text not null,
  chave        uuid not null default gen_random_uuid(),   -- Idempotency-Key: repetir a chamada nunca cria dois pedidos
  situacao     text not null default 'esperando'          -- esperando: quem comprou ainda não pagou
               check (situacao in ('esperando', 'enviar', 'pagar', 'producao', 'enviado', 'entregue', 'cancelar', 'cancelado', 'erro', 'por_fora')),
  youdraw_id   text unique,
  numero       text,                                      -- o número que aparece no painel deles
  custo        numeric(10,2),                             -- produção mais envio: o que a Ágora paga
  pix          jsonb,                                     -- {chave, id}: a cobrança da produção
  tentativas   int not null default 0,
  tentar_em    timestamptz not null default now(),
  conferido_em timestamptz,
  erro         text,
  mudou_em     timestamptz not null default now()
);
create index youdraw_pedidos_situacao on youdraw_pedidos (situacao);
alter table youdraw_pedidos enable row level security;
grant select on youdraw_pedidos to service_role;

/** O pedido foi pago, cancelado ou devolvido aqui: a YouDraw precisa saber. */
create function youdraw_pedido_mudou() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  y youdraw_pedidos;
  nova text;
  aviso text;
begin
  select * into y from youdraw_pedidos where pedido_id = new.id for update;
  if y.pedido_id is null then return null; end if;
  if new.status = 'pago' and y.youdraw_id is null and y.situacao in ('esperando', 'cancelado') then nova := 'enviar';
  elsif new.status in ('cancelado', 'devolvido') then
    if y.youdraw_id is null and y.situacao in ('esperando', 'enviar', 'erro') then nova := 'cancelado';
    elsif y.situacao in ('pagar', 'erro') then nova := 'cancelar';
    elsif y.situacao in ('producao', 'enviado') then
      nova := 'erro';
      aviso := 'O valor voltou para quem comprou, mas a produção já estava paga. Fale com a YouDraw.';
    end if;
  end if;
  if nova is null then return null; end if;
  update youdraw_pedidos set situacao = nova, erro = aviso, tentativas = 0, tentar_em = now(), mudou_em = now() where pedido_id = new.id;
  if aviso is not null then perform mercado_email_equipe('Pedido nº ' || new.numero || ' devolvido com a produção paga', aviso, 'youdraw-' || new.numero || '-erro'); end if;
  return null;
end;
$$;
create trigger youdraw_pedido_mudou after update of status on pedidos for each row when (old.status is distinct from new.status) execute function youdraw_pedido_mudou();

/** O que falta criar ou cancelar lá. Cada tentativa espera mais que a anterior, e duas chamadas ao mesmo tempo não pegam o mesmo pedido. */
create function youdraw_reservar(p_id uuid default null) returns jsonb
language sql security definer set search_path = public as $$
  with v as (
    select pedido_id from youdraw_pedidos where situacao in ('enviar', 'cancelar') and tentar_em <= now() and (p_id is null or pedido_id = p_id)
     order by mudou_em limit 10 for update skip locked),
  u as (
    update youdraw_pedidos y set tentativas = y.tentativas + 1, tentar_em = now() + least(interval '6 hours', interval '5 minutes' * power(2, y.tentativas))
      from v where y.pedido_id = v.pedido_id returning y.*)
  select coalesce(jsonb_agg(jsonb_build_object('pedido', u.pedido_id, 'acao', u.situacao, 'youdraw_id', u.youdraw_id, 'chave', u.chave, 'sku', u.sku, 'numero', k.numero, 'quantidade', k.quantidade,
      'total', k.total, 'nome', k.nome, 'endereco', k.endereco, 'expresso', k.envio ->> 'id' = '102', 'cliente', k.asaas_customer_id)), '[]')
    from u join pedidos k on k.id = u.pedido_id;
$$;

/** Não deu. p_final: a YouDraw recusou o pedido (tentar igual não adianta); senão, foi passageiro e a fila tenta de novo. */
create function youdraw_falhou(p_pedido uuid, p_erro text, p_final boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  y youdraw_pedidos;
  n int;
begin
  select * into y from youdraw_pedidos where pedido_id = p_pedido for update;
  if y.pedido_id is null or y.situacao not in ('enviar', 'cancelar') then return; end if;
  if not p_final and y.tentativas < 10 then update youdraw_pedidos set erro = left(p_erro, 400) where pedido_id = p_pedido; return; end if;
  -- Recusado de vez, o próximo envio é outro (pode ir corrigido). Sem resposta, a chave fica: o pedido pode ter sido criado.
  update youdraw_pedidos set situacao = 'erro', erro = left(p_erro, 400), chave = case when p_final and youdraw_id is null then gen_random_uuid() else chave end, mudou_em = now() where pedido_id = p_pedido;
  select numero into n from pedidos where id = p_pedido;
  perform mercado_email_equipe('Pedido nº ' || n || ': a YouDraw não aceitou', left(p_erro, 400) || E'\n\nResolva pelo painel, na aba Mercado, em Loja da Ágora.', 'youdraw-' || n || '-erro');
end;
$$;

/** Os pedidos em andamento, para perguntar à YouDraw como estão. Esperando pagamento, a cada 10 minutos; em produção ou a caminho, a cada hora. */
create function youdraw_abertos(p_agora boolean default false) returns jsonb
language sql security definer set search_path = public as $$
  with v as (
    select y.pedido_id from youdraw_pedidos y
     where y.youdraw_id is not null and y.situacao in ('pagar', 'producao', 'enviado', 'erro') and y.mudou_em > now() - interval '180 days'
       and (p_agora or y.conferido_em is null or y.conferido_em < now() - case y.situacao when 'pagar' then interval '10 minutes' else interval '1 hour' end)
     order by y.conferido_em nulls first limit 25 for update skip locked),
  u as (update youdraw_pedidos y set conferido_em = now() from v where y.pedido_id = v.pedido_id returning y.*)
  select coalesce(jsonb_agg(jsonb_build_object('pedido', pedido_id, 'youdraw_id', youdraw_id)), '[]') from u;
$$;

/** O que a YouDraw disse de um pedido. p: {id, numero, situacao, custo, erro, transportadora, rastreio, link}. Pode chegar repetido. */
create function youdraw_guardar(p_pedido uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  k pedidos;
  y youdraw_pedidos;
  nova text := p ->> 'situacao';
  aviso text := p ->> 'erro';
  v_rastreio text := nullif(left(upper(trim(p ->> 'rastreio')), 60), '');
  v_por text := coalesce(nullif(left(trim(p ->> 'transportadora'), 60), ''), 'Transportadora');
begin
  select * into k from pedidos where id = p_pedido for update;
  select * into y from youdraw_pedidos where pedido_id = p_pedido for update;
  if y.pedido_id is null or y.situacao in ('cancelado', 'entregue', 'por_fora') then return; end if;
  if k.status in ('cancelado', 'devolvido') then
    if nova = 'pagar' then nova := 'cancelar';
    elsif nova in ('producao', 'enviado') then
      nova := 'erro';
      aviso := 'O valor voltou para quem comprou, mas a produção já estava paga. Fale com a YouDraw.';
    end if;
  elsif nova = 'cancelado' then
    nova := 'erro';
    aviso := 'O pedido foi cancelado na YouDraw, e quem comprou já pagou. Devolva o valor ou faça o pedido de novo por lá.';
  end if;
  nova := coalesce(nova, y.situacao);
  update youdraw_pedidos set youdraw_id = coalesce(youdraw_id, p ->> 'id'), numero = coalesce(p ->> 'numero', numero), custo = coalesce((p ->> 'custo')::numeric, custo),
         situacao = nova, erro = case when nova = 'erro' then coalesce(aviso, erro) end, pix = case when nova = 'pagar' then pix end, conferido_em = now(),
         tentativas = case when nova <> situacao then 0 else tentativas end, tentar_em = case when nova <> situacao then now() else tentar_em end,
         mudou_em = case when nova <> situacao then now() else mudou_em end where pedido_id = p_pedido returning * into y;

  if nova in ('enviado', 'entregue') and k.status = 'pago' then
    update pedidos set status = 'enviado', transportadora = v_por, rastreio = v_rastreio, envio = coalesce(envio, '{}') || jsonb_strip_nulls(jsonb_build_object('link', p ->> 'link')),
           entregue_em = coalesce(entregue_em, now()), conclui_em = now() + interval '21 days' where id = k.id returning * into k;
    perform pedido_sistema(k.id, 'Pedido enviado por ' || v_por || coalesce('. Rastreio: ' || v_rastreio, '') || '.');
    perform mercado_email_comprador(k, 'Está a caminho: ' || k.titulo, 'O seu pedido foi postado' || coalesce('. Código de rastreio: ' || v_rastreio, '')
      || E'.\n\nQuando chegar, confirme na página do pedido. Se algo vier errado, abra um problema por lá: o dinheiro continua guardado.', 'enviado');
  elsif nova = 'enviado' and k.status = 'enviado' and v_rastreio is not null and v_rastreio is distinct from k.rastreio then
    update pedidos set transportadora = v_por, rastreio = v_rastreio, envio = coalesce(envio, '{}') || jsonb_strip_nulls(jsonb_build_object('link', p ->> 'link')) where id = k.id;
  end if;
  if nova = 'entregue' and k.status = 'enviado' then
    update pedidos set status = 'entregue', conclui_em = now() + interval '7 days' where id = k.id;
    perform pedido_sistema(k.id, 'A transportadora registrou a entrega.');
  end if;

  if p ->> 'situacao' = 'pagar' and nova = 'pagar' and y.mudou_em = now() then
    perform mercado_email_equipe('Nova venda: ' || k.titulo, format('Pedido nº %s, %s. Falta pagar a produção%s: sem isso, a YouDraw não começa.', k.numero, mercado_reais(k.total), coalesce(', ' || mercado_reais(y.custo), ''))
      || E'\n\nPague pelo painel, na aba Mercado, em Loja da Ágora.', 'youdraw-' || k.numero || '-pagar');
  elsif nova = 'producao' and y.mudou_em = now() and y.pix is null and not exists (select 1 from email_outbox where kind = 'mercado:equipe-youdraw-' || k.numero || '-pagar') then
    perform mercado_email_equipe('Nova venda: ' || k.titulo, format('Pedido nº %s, %s. A YouDraw já está produzindo.', k.numero, mercado_reais(k.total)), 'youdraw-' || k.numero || '-pagar');
  elsif nova = 'erro' and y.mudou_em = now() then
    perform mercado_email_equipe('Pedido nº ' || k.numero || ' precisa de atenção', coalesce(y.erro, 'A YouDraw parou o pedido.'), 'youdraw-' || k.numero || '-erro');
  end if;
end;
$$;

-- ---------- 3. O que o servidor pergunta ao banco ----------

create function youdraw_fundador(p_quem uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from staff_roles where profile_id = p_quem and role = 'fundador') then raise exception 'Só o fundador cuida da loja.' using errcode = '42501'; end if;
end;
$$;

/** O envio de uma cor e um tamanho para um CEP. A mesma pergunta vale por 6 horas: o preço visto é o preço cobrado. */
create function youdraw_frete_dados(p_slug text, p_sku text, p_cep text, p_quantidade int, p_quem uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a anuncios;
  b bancas;
  v_chave text;
  guardada jsonb;
  qtd int := least(20, greatest(1, coalesce(p_quantidade, 1)));
begin
  if coalesce(p_cep, '') !~ '^\d{8}$' then raise exception 'Confira o CEP: são 8 números.'; end if;
  select * into a from anuncios where slug = p_slug;
  select * into b from bancas where id = a.banca_id;
  if a.id is null or a.youdraw is null or a.status = 'encerrado' or not (mercado_visivel(a, b) or coalesce(b.dono = p_quem, false)) then raise exception 'Este anúncio saiu do ar.'; end if;
  if youdraw_variante(a, p_sku) is null then raise exception 'Esta cor ou este tamanho acabou. Escolha outro.'; end if;
  v_chave := 'yd' || md5(concat_ws('|', p_sku, p_cep, qtd, a.prazo_dias));
  select c.opcoes into guardada from mercado_cotacoes c where c.chave = v_chave and c.em > now() - interval '6 hours';
  -- A YouDraw aceita 120 chamadas por minuto, e os pedidos também passam por ela.
  if guardada is null and (select count(*) from mercado_cotacoes c where c.chave like 'yd%' and c.em > now() - interval '1 minute') >= 80 then
    raise exception 'Muita gente calculando o envio agora. Tente de novo em um minuto.' using errcode = '54000';
  end if;
  return jsonb_build_object('chave', v_chave, 'quantidade', qtd, 'opcoes', guardada);
end;
$$;

/** Põe à venda, ou muda, um produto da YouDraw na banca da casa. Quem confere é o próprio fundador: vai direto ao ar. */
create function youdraw_vender(p_quem uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b bancas;
  a anuncios;
  v_titulo text := left(trim(p ->> 'titulo'), 80);
  v_texto text := left(trim(p ->> 'descricao'), 4000);
  v_fotos text[] := mercado_lista(p -> 'fotos', 6, 200);
  v_custo numeric;
begin
  perform youdraw_fundador(p_quem);
  select * into b from bancas where casa for update;
  if b.id is null then raise exception 'A banca da Ágora ainda não existe.' using errcode = '22023'; end if;
  if jsonb_typeof(p -> 'variantes') is distinct from 'array' or jsonb_array_length(p -> 'variantes') not between 1 and 200 then raise exception 'Este produto não tem cor nem tamanho para vender. Confira na YouDraw.' using errcode = '22023'; end if;
  if length(coalesce(v_titulo, '')) < 5 then raise exception 'O nome precisa de pelo menos 5 letras.' using errcode = '22023'; end if;
  if length(coalesce(v_texto, '')) < 60 then raise exception 'Conte mais na descrição: pelo menos 60 letras.' using errcode = '22023'; end if;
  if mercado_contato(concat_ws(' ', v_titulo, v_texto)) then raise exception 'Tire telefone, e-mail, links e redes sociais do texto.' using errcode = '22023'; end if;
  if not exists (select 1 from mercado_categorias where slug = p ->> 'categoria') then raise exception 'Escolha uma categoria.' using errcode = '22023'; end if;
  if coalesce(p ->> 'preco', '') !~ '^\d{1,5}(\.\d{1,2})?$' or (p ->> 'preco')::numeric not between 20 and 20000 then raise exception 'O preço vai de R$ 20 a R$ 20.000.' using errcode = '22023'; end if;
  select max((v ->> 'custo')::numeric) into v_custo from jsonb_array_elements(p -> 'variantes') v;
  if (p ->> 'preco')::numeric <= v_custo then raise exception 'O preço não cobre a produção, que custa até %.', mercado_reais(v_custo) using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_fotos) f where split_part(f, '/', 1) <> b.id::text) then raise exception 'Foto inválida.' using errcode = '22023'; end if;
  select * into a from anuncios where youdraw = p ->> 'produto' for update;
  if a.id is null then
    if cardinality(v_fotos) = 0 then raise exception 'Escolha pelo menos uma foto.' using errcode = '22023'; end if;
    insert into anuncios (banca_id, slug, tipo, categoria, titulo, preco, estoque, detalhe, youdraw, variantes)
    values (b.id, mercado_endereco(v_titulo), 'produto', p ->> 'categoria', v_titulo, (p ->> 'preco')::numeric, 0, 'Feito sob encomenda', p ->> 'produto', p -> 'variantes') returning * into a;
  end if;
  update anuncios set titulo = v_titulo, descricao = v_texto, resumo = left(regexp_replace(split_part(v_texto, E'\n', 1), '\s+', ' ', 'g'), 160), categoria = p ->> 'categoria', preco = (p ->> 'preco')::numeric,
         prazo_dias = case when p ->> 'prazo' ~ '^\d{1,2}$' then least(60, greatest(1, (p ->> 'prazo')::int)) else prazo_dias end,
         fotos = case when cardinality(v_fotos) > 0 then v_fotos else fotos end, variantes = p -> 'variantes', variantes_em = now(), revisao = null, revisao_em = null where id = a.id;
  perform mercado_publicar(a.id);
  perform mercado_pontuar(a.id, b.id);
  return jsonb_build_object('id', a.id, 'slug', a.slug);
end;
$$;

/** Os produtos à venda que não são conferidos há quase um dia. */
create function youdraw_produtos_vencidos(p_agora boolean default false) returns jsonb
language sql security definer set search_path = public as $$
  with v as (select id from anuncios where youdraw is not null and status in ('no_ar', 'pausado') and (p_agora or variantes_em is null or variantes_em < now() - interval '20 hours')
              order by variantes_em nulls first limit 15 for update skip locked),
  u as (update anuncios a set variantes_em = now() from v where a.id = v.id returning a.*)
  select coalesce(jsonb_agg(jsonb_build_object('anuncio', id, 'produto', youdraw, 'variantes', variantes)), '[]') from u;
$$;

/** Cores, tamanhos e custo de hoje. null: o produto não existe mais lá, e o anúncio sai do ar. */
create function youdraw_produto_guardar(p_anuncio uuid, p_variantes jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  a anuncios;
  v_custo numeric;
begin
  select * into a from anuncios where id = p_anuncio and youdraw is not null for update;
  if a.id is null then return; end if;
  if p_variantes is null or jsonb_array_length(p_variantes) = 0 then
    if a.status <> 'no_ar' then return; end if;
    update anuncios set status = 'pausado' where id = a.id;
    perform mercado_email_equipe('Saiu do ar: ' || a.titulo, 'O produto foi apagado ou desativado na YouDraw, e o anúncio foi pausado.', 'youdraw-fora-' || left(a.id::text, 8));
    return;
  end if;
  update anuncios set variantes = p_variantes where id = a.id and variantes is distinct from p_variantes;
  select max((v ->> 'custo')::numeric) into v_custo from jsonb_array_elements(p_variantes) v;
  if v_custo >= a.preco and not exists (select 1 from jsonb_array_elements(a.variantes) v where (v ->> 'custo')::numeric >= a.preco) then
    perform mercado_email_equipe('O custo passou do preço: ' || a.titulo, format('A produção agora custa até %s, e o anúncio vende por %s. Mude o preço no painel, na aba Mercado, em Loja da Ágora.', mercado_reais(v_custo), mercado_reais(a.preco)), 'youdraw-custo-' || left(a.id::text, 8));
  end if;
end;
$$;

/** A cobrança da produção. A chave fica guardada: pedir de novo mostra o mesmo Pix. */
create function youdraw_pagar_abrir(p_pedido uuid, p_quem uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare y youdraw_pedidos;
begin
  perform youdraw_fundador(p_quem);
  update youdraw_pedidos set pix = coalesce(pix, jsonb_build_object('chave', gen_random_uuid())) where pedido_id = p_pedido and situacao = 'pagar' returning * into y;
  if y.pedido_id is null then raise exception 'Este pedido não espera pagamento.' using errcode = '22023'; end if;
  return jsonb_build_object('youdraw_id', y.youdraw_id, 'pix', y.pix, 'custo', y.custo);
end;
$$;
create function youdraw_pix_guardar(p_pedido uuid, p_pix jsonb) returns void
language sql security definer set search_path = public as $$
  update youdraw_pedidos set pix = p_pix where pedido_id = p_pedido and situacao = 'pagar';
$$;

-- ---------- 4. O painel do fundador ----------

create function staff_youdraw() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['fundador']);
  return jsonb_build_object(
    'automatico', exists (select 1 from vault.decrypted_secrets where name = 'push_cron_secret'),
    'banca', (select jsonb_build_object('id', id, 'slug', slug, 'minha', dono is not distinct from auth.uid()) from bancas where casa),
    'anuncios', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'titulo', titulo, 'descricao', descricao, 'categoria', categoria, 'preco', preco, 'prazo', prazo_dias, 'status', status, 'foto', fotos[1],
        'produto', youdraw, 'vendas', vendas, 'esgotado', estoque = 0) order by publicado_em desc nulls last) from anuncios where youdraw is not null and status <> 'encerrado'), '[]'),
    -- Com dono, as perguntas chegam no painel da banca dele.
    'perguntas', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'texto', q.texto, 'em', q.criada_em, 'anuncio', a.titulo) order by q.criada_em)
        from anuncio_perguntas q join anuncios a on a.id = q.anuncio_id join bancas b on b.id = a.banca_id where b.casa and b.dono is null and q.resposta is null and not q.oculta), '[]'),
    'pedidos', coalesce((select jsonb_agg(x.j order by x.ordem, x.mudou_em desc) from (
        select y.mudou_em, case y.situacao when 'erro' then 0 when 'pagar' then 1 when 'enviar' then 2 when 'cancelar' then 2 when 'producao' then 3 when 'enviado' then 4 else 5 end ordem,
          jsonb_build_object('id', k.id, 'numero', k.numero, 'titulo', k.titulo, 'quantidade', k.quantidade, 'total', k.total, 'pago_em', k.pago_em, 'status', k.status,
            'situacao', y.situacao, 'custo', y.custo, 'erro', y.erro, 'la', y.numero, 'criado', y.youdraw_id is not null) j
          from youdraw_pedidos y join pedidos k on k.id = y.pedido_id where k.pago_em is not null order by 2, 1 desc limit 60) x), '[]'));
end;
$$;

/** p_acao: pausar ou voltar. */
create function staff_youdraw_anuncio(p_id uuid, p_acao text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['fundador']);
  if p_acao not in ('pausar', 'voltar') then raise exception 'Ação desconhecida.' using errcode = '22023'; end if;
  update anuncios set status = case p_acao when 'pausar' then 'pausado' else 'no_ar' end where id = p_id and youdraw is not null and status = case p_acao when 'pausar' then 'no_ar' else 'pausado' end;
  if not found then raise exception 'Este produto não está à venda.' using errcode = '22023'; end if;
end;
$$;

/** p_acao: tentar (de novo) ou por_fora (o fundador resolveu direto com a YouDraw; dali em diante o rastreio é posto à mão). */
create function staff_youdraw_pedido(p_id uuid, p_acao text) returns void
language plpgsql security definer set search_path = public as $$
declare
  y youdraw_pedidos;
  v_status text;
begin
  perform require_role(array['fundador']);
  select * into y from youdraw_pedidos where pedido_id = p_id for update;
  select status into v_status from pedidos where id = p_id;
  if y.pedido_id is null or y.situacao <> 'erro' then raise exception 'Este pedido não precisa de atenção.' using errcode = '22023'; end if;
  if p_acao = 'por_fora' then update youdraw_pedidos set situacao = case when v_status in ('cancelado', 'devolvido') then 'cancelado' else 'por_fora' end, erro = null, mudou_em = now() where pedido_id = p_id;
  elsif p_acao = 'tentar' then
    update youdraw_pedidos set situacao = case when v_status in ('cancelado', 'devolvido') then case when youdraw_id is null then 'cancelado' else 'cancelar' end when youdraw_id is null then 'enviar' else situacao end,
           tentativas = 0, tentar_em = now(), conferido_em = null, mudou_em = now() where pedido_id = p_id;
  else raise exception 'Ação desconhecida.' using errcode = '22023'; end if;
end;
$$;

-- ---------- 5. O que já existia passa a conhecer cor e tamanho ----------

do $$
declare
  x record;
  def text;
begin
  for x in select * from (values
    -- O cartão e a página: o envio é pelo CEP; as cores e os tamanhos vão sem o custo.
    (1, 'public.mercado_cartao(anuncios, bancas)', '''por_cep'', a.pacote is not null,', '''por_cep'', a.pacote is not null or a.youdraw is not null,'),
    (2, 'public.mercado_anuncio(text)', '''estoque'', a.estoque,', '''estoque'', a.estoque, ''variantes'', (select jsonb_agg(v.x - ''custo'' order by v.n) from jsonb_array_elements(a.variantes) with ordinality v(x, n)),'),
    -- A compra: a cor e o tamanho entram no nome do pedido; o valor inteiro é da Ágora, sem repasse.
    (3, 'public.mercado_iniciar_pedido(jsonb)', 'quem uuid := nullif(p ->> ''comprador'', '''')::uuid;', 'quem uuid := nullif(p ->> ''comprador'', '''')::uuid;
  v jsonb;'),
    (4, 'public.mercado_iniciar_pedido(jsonb)', 'if qtd not between 1 and 20 then raise exception ''Escolha de 1 a 20 unidades.''; end if;', 'if qtd not between 1 and 20 then raise exception ''Escolha de 1 a 20 unidades.''; end if;
  if a.youdraw is not null then
    v := youdraw_variante(a, p ->> ''sku'');
    if v is null then raise exception ''Escolha a cor e o tamanho.''; end if;
    if length(trim(coalesce(p -> ''endereco'' ->> ''bairro'', ''''))) < 2 then raise exception ''Escreva o bairro da entrega.''; end if;
    if regexp_replace(coalesce(p -> ''endereco'' ->> ''numero'', ''''), ''\D'', '''', ''g'') ~ ''^\d{7,}$'' then raise exception ''Confira o número da casa. Se não tiver, escreva S/N.''; end if;
    a.titulo := concat_ws('' '', a.titulo, ''('' || nullif(concat_ws('', '', v ->> ''cor'', v ->> ''tamanho''), '''') || '')'');
  end if;'),
    (5, 'public.mercado_iniciar_pedido(jsonb)', 'if a.pacote is not null then', 'if a.pacote is not null or v is not null then'),
    (6, 'public.mercado_iniciar_pedido(jsonb)', 'item - round(item * mercado_comissao(), 2) + v_frete,', 'case when v is null then item - round(item * mercado_comissao(), 2) + v_frete else 0 end,'),
    (7, 'public.mercado_iniciar_pedido(jsonb)', 'round(item * mercado_comissao(), 2),', 'case when v is null then round(item * mercado_comissao(), 2) else item + v_frete end,'),
    (8, 'public.mercado_iniciar_pedido(jsonb)', 'returning * into k;', 'returning * into k;
  if v is not null then insert into youdraw_pedidos (pedido_id, sku) values (k.id, v ->> ''sku''); end if;'),
    -- O aviso de venda da YouDraw sai quando o pedido chega lá, com o valor da produção.
    (9, 'public.mercado_confirmar(uuid, text, numeric, date)', 'perform mercado_email_banca(k.banca_id, ''Nova venda: ''', 'if a.youdraw is not null then return ''{"acao": "ok"}''; end if;
  perform mercado_email_banca(k.banca_id, ''Nova venda: '''),
    (12, 'public.mercado_concluir(uuid, text)', 'perform mercado_email_banca(k.banca_id, ''Pedido nº '' || k.numero || '' concluído''', 'if k.parte_banca = 0 then return; end if;
  perform mercado_email_banca(k.banca_id, ''Pedido nº '' || k.numero || '' concluído'''),
    (13, 'public.banca_responder(uuid, text)', 'v_banca uuid := minha_banca_id();', 'v_banca uuid := coalesce((select b.id from anuncio_perguntas x join anuncios a on a.id = x.anuncio_id join bancas b on b.id = a.banca_id
    where x.id = p_id and b.casa and b.dono is null and has_role(array[''fundador''])), minha_banca_id());'),
    -- Quem vende: sem "Dados e Pix" na banca da casa, responde a empresa do rodapé.
    (10, 'public.pedido_ver(text)', '''vendedor'', case when k.pago_em is not null then', '''vendedor'', case when k.pago_em is not null and b.casa and v.banca_id is null then casa_empresa() when k.pago_em is not null then'),
    -- No painel da banca, o pedido diz que é da YouDraw.
    (11, 'public.pedido_resumo(pedidos)', '''envio'', k.envio,', '''envio'', k.envio, ''youdraw'', (select y.situacao from youdraw_pedidos y where y.pedido_id = k.id),')
  ) t (n, funcao, antes, depois) order by n loop
    def := pg_get_functiondef(x.funcao::regprocedure);
    if (length(def) - length(replace(def, x.antes, ''))) / length(x.antes) <> 1 then raise exception '% mudou: esperava uma vez "%"', x.funcao, x.antes; end if;
    execute replace(def, x.antes, x.depois);
  end loop;
end;
$$;

create or replace function mercado_vendedor(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when v.banca_id is null then case when b.casa then casa_empresa() end else jsonb_build_object('nome', v.nome_legal, 'tipo', v.tipo_documento,
      'documento', case v.tipo_documento when 'cpf' then '***.' || substr(v.documento, 4, 3) || '.' || substr(v.documento, 7, 3) || '-**'
        else substr(v.documento, 1, 2) || '.' || substr(v.documento, 3, 3) || '.' || substr(v.documento, 6, 3) || '/' || substr(v.documento, 9, 4) || '-' || substr(v.documento, 13, 2) end,
      'cidade', v.endereco ->> 'cidade', 'uf', v.endereco ->> 'uf',
      'endereco', case when v.tipo_documento = 'cnpj' then concat_ws(', ', v.endereco ->> 'rua', v.endereco ->> 'numero', nullif(v.endereco ->> 'complemento', ''), v.endereco ->> 'bairro') end) end
    from bancas b left join bancas_privado v on v.banca_id = b.id where b.slug = p_slug and b.status in ('no_ar', 'pausada');
$$;

-- ---------- 6. A rotina ----------

/** A cada 10 minutos, e só quando há o que fazer: criar ou cancelar pedidos, ver como estão e conferir os produtos. */
create function disparar_youdraw() returns void
language plpgsql security definer set search_path = public as $$
declare segredo text;
begin
  if not exists (select 1 from youdraw_pedidos where (situacao in ('enviar', 'cancelar') and tentar_em <= now())
        or (youdraw_id is not null and situacao in ('pagar', 'producao', 'enviado', 'erro') and mudou_em > now() - interval '180 days' and coalesce(conferido_em, '-infinity') < now() - case situacao when 'pagar' then interval '10 minutes' else interval '1 hour' end))
     and not exists (select 1 from anuncios where youdraw is not null and status in ('no_ar', 'pausado') and coalesce(variantes_em, '-infinity') < now() - interval '20 hours') then return; end if;
  select decrypted_secret into segredo from vault.decrypted_secrets where name = 'push_cron_secret';
  if segredo is null then return; end if;
  perform net.http_post(
    url := 'https://okjqibsdatyozuqwqpxg.supabase.co/functions/v1/youdraw',
    headers := jsonb_build_object('Authorization', 'Bearer ' || segredo, 'Content-Type', 'application/json'),
    body := '{"acao": "rotina"}'::jsonb,
    timeout_milliseconds := 60000);
end;
$$;
select cron.schedule('agora-youdraw', '*/10 * * * *', 'select public.disparar_youdraw()');

-- ---------- Quem chama o quê ----------

revoke execute on function anuncio_youdraw(), youdraw_variante(anuncios, text), casa_empresa(), youdraw_pedido_mudou(), youdraw_reservar(uuid), youdraw_falhou(uuid, text, boolean), youdraw_abertos(boolean),
  youdraw_guardar(uuid, jsonb), youdraw_fundador(uuid), youdraw_frete_dados(text, text, text, int, uuid), youdraw_vender(uuid, jsonb), youdraw_produtos_vencidos(boolean), youdraw_produto_guardar(uuid, jsonb),
  youdraw_pagar_abrir(uuid, uuid), youdraw_pix_guardar(uuid, jsonb), staff_youdraw(), staff_youdraw_anuncio(uuid, text), staff_youdraw_pedido(uuid, text), disparar_youdraw() from public, anon, authenticated;
grant execute on function youdraw_reservar(uuid), youdraw_falhou(uuid, text, boolean), youdraw_abertos(boolean), youdraw_guardar(uuid, jsonb), youdraw_fundador(uuid), youdraw_frete_dados(text, text, text, int, uuid),
  youdraw_vender(uuid, jsonb), youdraw_produtos_vencidos(boolean), youdraw_produto_guardar(uuid, jsonb), youdraw_pagar_abrir(uuid, uuid), youdraw_pix_guardar(uuid, jsonb) to service_role;
grant execute on function staff_youdraw(), staff_youdraw_anuncio(uuid, text), staff_youdraw_pedido(uuid, text) to authenticated;
