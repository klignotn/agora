-- =====================================================================
-- Mercado: três avisos que faltavam, e dois acertos na página do anúncio.
--
--  1. "Avise-me quando abrir": quem chega a uma categoria ainda vazia deixa o e-mail e recebe uma
--     mensagem só, quando o primeiro anúncio dela entra no ar. Depois do aviso o endereço é apagado.
--  2. O prazo de entrega e de postagem conta em dias úteis, sem os feriados nacionais, e vale até o
--     fim do dia. Antes contava dias corridos, da hora do pagamento.
--  3. Quem vende recebe também no celular o que pede resposta (venda, pergunta, mensagem, problema,
--     horário e prazo), se ligou as notificações no painel. O e-mail continua indo.
--  4. A nota geral da banca vai no cartão de cada anúncio, e quem é da equipe volta a poder comprar: a
--     página tratava a equipe como dona de todos os anúncios.
-- =====================================================================

-- ---------- 1. Avise-me quando abrir ----------

create table mercado_esperas (
  id          bigint generated always as identity primary key,
  categoria   text references mercado_categorias (slug) on delete cascade on update cascade,   -- vazio: o Mercado inteiro
  email       text not null,
  profile_id  uuid references profiles (id) on delete cascade,
  criada_em   timestamptz not null default now()
);
create unique index mercado_esperas_uma on mercado_esperas (coalesce(categoria, ''), email);
create index mercado_esperas_profile on mercado_esperas (profile_id);
alter table mercado_esperas enable row level security;
-- Sem políticas: só as funções abaixo leem e escrevem.

/** Guarda o pedido de aviso. Não diz se o e-mail já estava na lista. */
create function mercado_esperar(p_email text, p_categoria text default null) returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  quem text := lower(trim(coalesce(p_email, '')));
begin
  if not mercado_email_ok(quem) then raise exception 'Confira o e-mail.' using errcode = '22023'; end if;
  if p_categoria is not null and not exists (select 1 from mercado_categorias where slug = p_categoria) then raise exception 'Escolha uma categoria.' using errcode = '22023'; end if;
  if (select count(*) from mercado_esperas where criada_em > now() - interval '1 hour') >= 300 then raise exception 'Muitos pedidos agora. Tente de novo daqui a pouco.' using errcode = '54000'; end if;
  insert into mercado_esperas (categoria, email, profile_id)
  values (p_categoria, quem, (select id from auth.users where id = auth.uid() and lower(email) = quem))
  on conflict do nothing;
end;
$$;

/** De 10 em 10 minutos: avisa quem espera por uma categoria que já tem anúncio e apaga o endereço. */
create function mercado_avisar_esperas() returns int
language plpgsql security definer set search_path = public as $$
declare
  e record;
  n int := 0;
begin
  for e in
    select x.id, x.email, x.profile_id, x.categoria, c.nome, a.titulos
      from mercado_esperas x
      left join mercado_categorias c on c.slug = x.categoria
      cross join lateral (
        select string_agg('- ' || t.titulo || ', com ' || t.banca, E'\n') as titulos from (
          select an.titulo, b.nome as banca from anuncios an join bancas b on b.id = an.banca_id
           where (x.categoria is null or an.categoria = x.categoria) and mercado_visivel(an, b)
           order by an.publicado_em desc limit 3) t) a
     where a.titulos is not null
     order by x.id limit 200
     for update of x skip locked
  loop
    perform mercado_email(e.email, e.profile_id,
      case when e.categoria is null then 'O Mercado da Ágora abriu' else e.nome || ': já tem anúncio no Mercado da Ágora' end,
      E'Você pediu para saber quando abrisse. Já dá para ver:\n\n' || e.titulos || E'\n\nhttps://novaagora.org/mercado' || coalesce('/' || e.categoria, '')
      || E'\n\nEste é o único aviso. O seu e-mail já saiu da lista.', 'abriu');
    delete from mercado_esperas where id = e.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

/** Para a equipe: quantas pessoas esperam cada categoria. Mostra que tipo de banca convidar. */
create function staff_mercado_esperas() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['mercado']);
  return coalesce((select jsonb_agg(jsonb_build_object('termo', t.nome, 'n', t.n) order by t.n desc, t.nome) from (
    select coalesce(c.nome, 'Qualquer categoria') as nome, count(*)::int as n
      from mercado_esperas e left join mercado_categorias c on c.slug = e.categoria group by 1) t), '[]'::jsonb);
end;
$$;

-- ---------- 2. Prazo em dias úteis ----------

/** Feriado nacional? A lista segue a de js/feriados.js, sem os pontos facultativos e as vésperas. */
create function mercado_feriado(d date) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  y int := extract(year from d);
  a int := y % 19; b int := y / 100; c int := y % 100; h int; l int; m int;
begin
  if to_char(d, 'MM-DD') in ('01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25') then return true; end if;
  -- Sexta-feira da Paixão: dois dias antes da Páscoa (algoritmo gregoriano).
  h := (19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15) % 30;
  l := (32 + 2 * (b % 4) + 2 * (c / 4) - h - c % 4) % 7;
  m := (a + 11 * h + 22 * l) / 451;
  return d = make_date(y, (h + l - 7 * m + 114) / 31, (h + l - 7 * m + 114) % 31 + 1) - 2;
end;
$$;

/** O fim do dia, em Brasília, depois de p_dias dias úteis. O dia do pagamento não conta. */
create function mercado_prazo(p_de timestamptz, p_dias int) returns timestamptz
language plpgsql stable set search_path = public as $$
declare
  d date := (p_de at time zone 'America/Sao_Paulo')::date;
  falta int := greatest(1, coalesce(p_dias, 3));
begin
  while falta > 0 loop
    d := d + 1;
    if extract(isodow from d) < 6 and not mercado_feriado(d) then falta := falta - 1; end if;
  end loop;
  return (d + time '23:59:59') at time zone 'America/Sao_Paulo';
end;
$$;

-- Igual à anterior; só a linha de prazo_em mudou.
create or replace function mercado_confirmar(p_id uuid, p_pagamento text, p_liquido numeric, p_credito date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k pedidos;
  a anuncios;
  b bancas;
  conflito boolean := false;
begin
  select banca_id into k.banca_id from pedidos where id = p_id;
  if k.banca_id is null then return '{"acao": "nada"}'; end if;
  select * into b from bancas where id = k.banca_id for update;
  select * into k from pedidos where id = p_id for update;
  if k.estornar then
    return case when k.devolvido < k.total then jsonb_build_object('acao', 'estornar', 'valor', k.total - k.devolvido) else '{"acao": "nada"}' end;
  end if;
  if k.status not in ('aguardando', 'cancelado') then
    -- O segundo aviso (PAYMENT_RECEIVED) traz a data certa do crédito.
    update pedidos set liquido = coalesce(p_liquido, liquido), credito_em = coalesce(p_credito, credito_em) where id = p_id;
    return '{"acao": "nada"}';
  end if;
  select * into a from anuncios where id = k.anuncio_id for update;
  if k.tipo = 'hora' then
    select count(*) filter (where o.anuncio_id is distinct from k.anuncio_id or o.inicio <> k.inicio) > 0
        or count(*) filter (where o.anuncio_id = k.anuncio_id and o.inicio = k.inicio) >= coalesce(a.vagas, 1) into conflito
      from pedidos o where o.banca_id = k.banca_id and o.id <> k.id and o.inicio < k.fim and o.fim > k.inicio
       and (o.status in ('pago', 'entregue', 'concluido', 'problema')
            or (k.reserva_ate <= now() and o.status = 'aguardando' and o.reserva_ate > now()));
    conflito := conflito or k.inicio < now();
  elsif k.tipo = 'produto' then conflito := a.id is null or a.estoque < k.quantidade;
  end if;
  if conflito then
    update pedidos set status = 'cancelado', estornar = true, asaas_payment_id = coalesce(asaas_payment_id, p_pagamento),
           motivo = case when k.tipo = 'hora' then 'O horário já tinha sido reservado por outra pessoa.' else 'A última peça já tinha sido vendida.' end where id = p_id;
    return jsonb_build_object('acao', 'estornar', 'valor', k.total);
  end if;
  update pedidos set status = case when k.tipo = 'arquivo' then 'entregue' else 'pago' end, pago_em = now(),
         asaas_payment_id = coalesce(asaas_payment_id, p_pagamento), liquido = p_liquido, credito_em = p_credito, motivo = null,
         entregue_em = case when k.tipo = 'arquivo' then now() end,
         prazo_em = case when k.tipo in ('mensagem', 'produto') then mercado_prazo(now(), coalesce(a.prazo_dias, 3)) end,
         conclui_em = case k.tipo when 'hora' then k.fim + interval '7 days' when 'arquivo' then now() + interval '7 days' end
   where id = p_id returning * into k;
  if k.tipo = 'produto' then update anuncios set estoque = estoque - k.quantidade where id = k.anuncio_id; end if;
  update anuncios set vendas = vendas + 1 where id = k.anuncio_id;
  update bancas set vendas = vendas + 1 where id = k.banca_id;
  if k.anuncio_id is not null then
    insert into mercado_dias (dia, anuncio_id, pagou) values (today_br(), k.anuncio_id, 1)
    on conflict (dia, anuncio_id) do update set pagou = mercado_dias.pagou + 1;
  end if;
  perform pedido_sistema(k.id, 'Pagamento confirmado. O valor fica guardado com a Ágora até a entrega.');
  perform mercado_email_comprador(k, case when k.tipo = 'hora' then 'Está marcado: ' || k.titulo else 'Pedido confirmado: ' || k.titulo end,
    format('Recebemos o seu pagamento de %s. Pedido nº %s, com %s.', mercado_reais(k.total), k.numero, b.nome)
    || case k.tipo when 'hora' then E'\n\nSeu horário: ' || mercado_quando(k.inicio) || ' (Brasília). Você remarca de graça até 24 horas antes.'
                   when 'arquivo' then E'\n\nO arquivo já está pronto para baixar.'
                   when 'produto' then E'\n\nQuem vende posta até ' || to_char(k.prazo_em at time zone 'America/Sao_Paulo', 'DD/MM') || ' e o código de rastreio aparece no pedido.'
                   else E'\n\nA entrega chega até ' || to_char(k.prazo_em at time zone 'America/Sao_Paulo', 'DD/MM') || ', na página do pedido.' end
    || E'\n\nO dinheiro fica guardado com a Ágora e só vai para quem vendeu depois que você receber. Guarde este e-mail: é por ele que você abre o pedido.', 'pago');
  perform mercado_email_banca(k.banca_id, 'Nova venda: ' || k.titulo,
    format('%s comprou %s. Pedido nº %s, sua parte: %s.', split_part(k.nome, ' ', 1), k.titulo, k.numero, mercado_reais(k.parte_banca))
    || case k.tipo when 'hora' then E'\n\nQuando: ' || mercado_quando(k.inicio) || case when k.sala_url is null then '. Coloque o link da sala no pedido.' else '.' end
                   when 'produto' then E'\n\nPoste até ' || to_char(k.prazo_em at time zone 'America/Sao_Paulo', 'DD/MM') || ' e coloque o código de rastreio no pedido.'
                   when 'mensagem' then E'\n\nEntregue até ' || to_char(k.prazo_em at time zone 'America/Sao_Paulo', 'DD/MM') || ', pela página do pedido.'
                   else E'\n\nO arquivo já foi liberado para quem comprou. Você não precisa fazer nada.' end, 'venda');
  return '{"acao": "ok"}';
end;
$$;

-- ---------- 3. O que pede resposta chega também no celular ----------

/**
 * Põe o aviso na fila de notificações de quem vende e acorda o envio na hora. A tela bloqueada fica à
 * vista de outras pessoas: conversa e problema chegam sem o texto. Falha aqui nunca desfaz a venda.
 */
create function mercado_notificar_banca(p_banca uuid, p_assunto text, p_corpo text, p_tipo text) returns void
language plpgsql security definer set search_path = public as $$
declare
  quem uuid;
begin
  if p_tipo not in ('venda', 'pergunta', 'mensagem', 'problema', 'remarcado', 'lembrete', 'prazo', 'equipe') then return; end if;
  select b.dono into quem from bancas b where b.id = p_banca and exists (select 1 from push_subscriptions s where s.profile_id = b.dono);
  if quem is null then return; end if;
  insert into push_outbox (profile_id, title, body, url, kind)
  values (quem, left(p_assunto, 100),
          case when p_tipo in ('mensagem', 'problema', 'equipe') then 'Abra o pedido para ler e responder.' else left(split_part(p_corpo, E'\n\n', 1), 180) end,
          '/minha-banca.html' || case p_tipo when 'pergunta' then '#perguntas' else '#pedidos' end,
          'mercado-' || p_tipo || '-' || gen_random_uuid());
  perform disparar_push();
exception when others then
  raise warning 'notificação da banca: %', sqlerrm;
end;
$$;

create or replace function mercado_email_banca(p_banca uuid, p_assunto text, p_corpo text, p_tipo text) returns void
language sql security definer set search_path = public, auth as $$
  select mercado_email(u.email::text, b.dono, p_assunto, p_corpo || E'\n\nhttps://novaagora.org/minha-banca.html', p_tipo)
    from bancas b join auth.users u on u.id = b.dono where b.id = p_banca;
  select mercado_notificar_banca(p_banca, p_assunto, p_corpo, p_tipo);
$$;

-- ---------- 4. A nota geral de quem vende, e a equipe que também compra ----------

-- Igual à anterior, mais a nota da banca.
create or replace function mercado_cartao(a anuncios, b bancas) returns jsonb
language sql stable as $$
  select jsonb_build_object('slug', a.slug, 'titulo', a.titulo, 'tipo', a.tipo, 'categoria', a.categoria, 'detalhe', a.detalhe,
    'duracao', a.duracao_min, 'vagas', a.vagas, 'data', (select min(d) from unnest(a.datas) d where d > now()), 'prazo', a.prazo_dias, 'preco', a.preco, 'frete', a.frete, 'foto', a.fotos[1],
    'nota', a.nota, 'avaliacoes', a.avaliacoes, 'novo', a.publicado_em > now() - interval '30 days' and a.avaliacoes = 0,
    'esgotado', a.tipo = 'produto' and coalesce(a.estoque, 0) = 0, 'banca', b.nome, 'banca_slug', b.slug,
    'banca_nota', b.nota, 'banca_avaliacoes', b.avaliacoes);
$$;

-- Igual à anterior; 'minha' passa a valer só para a dona ou o dono da banca.
create or replace function mercado_anuncio(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  a anuncios;
  b bancas;
  dono boolean;
begin
  select * into a from anuncios where slug = p_slug;
  if a.id is null then return null; end if;
  select * into b from bancas where id = a.banca_id;
  dono := (b.dono = auth.uid() and auth.uid() is not null) or has_role(array['mercado']);
  if a.status = 'encerrado' or (not mercado_visivel(a, b) and not dono) then
    return case when a.publicado_em is not null then jsonb_build_object('encerrado', true, 'categoria', a.categoria, 'titulo', a.titulo) end;
  end if;
  return mercado_cartao(a, b) || jsonb_build_object(
    'resumo', a.resumo, 'descricao', a.descricao, 'inclui', a.inclui, 'cuidado', a.cuidado, 'pede', a.pede, 'fotos', a.fotos,
    'estoque', a.estoque, 'vendas', a.vendas, 'previa', not mercado_visivel(a, b), 'minha', coalesce(b.dono = auth.uid(), false),
    'atualizado', a.atualizado_em,
    'categoria_nome', (select nome from mercado_categorias where slug = a.categoria),
    'arte', (select arte from mercado_categorias where slug = a.categoria), 'cor', (select cor from mercado_categorias where slug = a.categoria),
    'quem', jsonb_build_object('slug', b.slug, 'nome', b.nome, 'oficio', b.oficio, 'cidade', b.cidade, 'uf', b.uf, 'foto', b.foto, 'retrato', b.retrato,
      'nota', b.nota, 'avaliacoes', b.avaliacoes, 'no_prazo', b.no_prazo, 'responde_min', b.responde_min, 'desde', b.aprovada_em,
      'documento', (select tipo_documento from bancas_privado where banca_id = b.id)),
    'distribuicao', (select jsonb_agg((select count(*) from mercado_avaliacoes v where v.anuncio_id = a.id and not v.oculta and v.nota = n) order by n desc) from generate_series(1, 5) n),
    'opinioes', mercado_opinioes(a.id, null),
    'perguntas', coalesce((select jsonb_agg(jsonb_build_object('texto', x.texto, 'resposta', x.resposta, 'em', x.criada_em) order by x.criada_em desc)
        from (select * from anuncio_perguntas where anuncio_id = a.id and resposta is not null and not oculta order by criada_em desc limit 20) x), '[]'),
    'parecidos', coalesce((select jsonb_agg(x.j) from (select mercado_cartao(o, ob) j from anuncios o join bancas ob on ob.id = o.banca_id
        where o.id <> a.id and mercado_visivel(o, ob) and (o.categoria = a.categoria or o.banca_id = a.banca_id)
        order by (o.categoria = a.categoria) desc, o.pontos desc limit 4) x), '[]'));
end;
$$;

-- ---------- Quem chama o quê ----------

revoke execute on function mercado_esperar(text, text), mercado_avisar_esperas(), staff_mercado_esperas(), mercado_feriado(date), mercado_prazo(timestamptz, int),
  mercado_notificar_banca(uuid, text, text, text) from public, anon, authenticated;
grant execute on function mercado_esperar(text, text) to anon, authenticated, service_role;
grant execute on function staff_mercado_esperas() to authenticated;

select cron.schedule('agora-mercado-esperas', '*/10 * * * *', 'select public.mercado_avisar_esperas()');
