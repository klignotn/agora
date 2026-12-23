-- Frete pelo CEP de quem compra. A banca diz o tamanho e o peso do pacote fechado; o preço vem dos Correios,
-- pelo Melhor Envio (Edge Function mercado, ação "frete"), e é conferido de novo no servidor na hora de pagar.
-- Quem prefere continua com um valor só para o Brasil todo: pacote vazio, coluna frete.

-- ---------- 1. O pacote do anúncio, o envio do pedido e as cotações do dia ----------

/** O pacote fechado, conferido: peso em gramas e lados em centímetros, do maior para o menor, nos limites dos Correios. Null quando não serve. */
create function mercado_pacote(p jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p) = 'object' and (select bool_and(coalesce(p ->> x, '') ~ '^\d{1,5}$') from unnest(array['peso', 'c', 'l', 'a']) x) then
    (select case when v.peso between 10 and 30000 and v.c between 13 and 100 and v.l between 8 and 100 and v.a between 1 and 100 and v.c + v.l + v.a <= 200
              then jsonb_build_object('peso', v.peso, 'c', v.c, 'l', v.l, 'a', v.a) end
       from (select (p ->> 'peso')::int peso, (p ->> 'c')::int c, (p ->> 'l')::int l, (p ->> 'a')::int a) v) end;
$$;

alter table anuncios add column pacote jsonb check (pacote is null or mercado_pacote(pacote) is not null);
comment on column anuncios.pacote is 'Produto com frete pelo CEP: {peso (g), c, l, a (cm)} do pacote fechado. Vazio: vale o valor fixo de frete.';
alter table pedidos add column envio jsonb;
comment on column pedidos.envio is 'O serviço que quem comprou escolheu: {id, nome, empresa, preco, dias}. O preço está também em frete.';

-- A mesma pergunta não vai duas vezes ao Melhor Envio, e o preço que a pessoa viu é o que ela paga.
create table mercado_cotacoes (
  chave   text primary key,
  opcoes  jsonb not null,
  em      timestamptz not null default now()
);
create index mercado_cotacoes_em on mercado_cotacoes (em);
alter table mercado_cotacoes enable row level security;
revoke all on mercado_cotacoes from anon, authenticated;

/** O que a Edge Function precisa para cotar. O CEP da banca sai daqui só para o servidor. */
create function mercado_frete_dados(p_slug text, p_cep text, p_quantidade int, p_quem uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a anuncios;
  b bancas;
  origem text;
  v_chave text;
  guardada jsonb;
  qtd int := least(20, greatest(1, coalesce(p_quantidade, 1)));
begin
  if coalesce(p_cep, '') !~ '^\d{8}$' then raise exception 'Confira o CEP: são 8 números.'; end if;
  select * into a from anuncios where slug = p_slug;
  select * into b from bancas where id = a.banca_id;
  if a.id is null or a.tipo <> 'produto' or a.status = 'encerrado' or not (mercado_visivel(a, b) or coalesce(b.dono = p_quem, false)) then raise exception 'Este anúncio saiu do ar.'; end if;
  if a.pacote is null then raise exception 'O envio deste anúncio mudou. Abra o anúncio de novo para ver o valor.'; end if;
  select v.endereco ->> 'cep' into origem from bancas_privado v where v.banca_id = b.id;
  if coalesce(origem, '') !~ '^\d{8}$' then raise exception 'A banca ainda não disse de onde envia. Faça uma pergunta no anúncio.'; end if;
  v_chave := md5(concat_ws('|', origem, p_cep, a.pacote::text, qtd, a.preco));
  select c.opcoes into guardada from mercado_cotacoes c where c.chave = v_chave and c.em > now() - interval '6 hours';
  -- O Melhor Envio aceita 250 perguntas por minuto: paramos antes.
  if guardada is null and (select count(*) from mercado_cotacoes c where c.em > now() - interval '1 minute') >= 150 then
    raise exception 'Muita gente calculando o envio agora. Tente de novo em um minuto.' using errcode = '54000';
  end if;
  return jsonb_build_object('chave', v_chave, 'origem', origem, 'destino', p_cep, 'pacote', a.pacote, 'quantidade', qtd, 'valor', a.preco, 'opcoes', guardada);
end;
$$;

create function mercado_frete_guardar(p_chave text, p_opcoes jsonb) returns void
language sql security definer set search_path = public as $$
  delete from mercado_cotacoes where em < now() - interval '1 day';
  insert into mercado_cotacoes (chave, opcoes) values (p_chave, p_opcoes) on conflict (chave) do update set opcoes = excluded.opcoes, em = now();
$$;

/** A cotação parou e só a equipe resolve: um e-mail por dia. */
create function mercado_frete_aviso(p_texto text) returns void
language sql security definer set search_path = public as $$
  select mercado_email_equipe('O frete pelo CEP precisa de atenção', p_texto, 'frete')
   where not exists (select 1 from email_outbox e where e.kind = 'mercado:equipe-frete' and e.created_at > now() - interval '1 day');
$$;

-- ---------- 2. A conta do Melhor Envio ----------

-- O fundador autoriza uma vez no painel, só para cotar. A chave vale 30 dias e se troca por outra a cada semana
-- de uso; parada por 45 dias, precisa de nova autorização.
create table mercado_envio_conta (
  so_uma        boolean primary key default true check (so_uma),
  acesso        text,
  renovacao     text,
  vence_em      timestamptz,
  renovada_em   timestamptz,
  renovando_em  timestamptz,
  conectada_em  timestamptz,
  estado        text,
  estado_em     timestamptz
);
alter table mercado_envio_conta enable row level security;
revoke all on mercado_envio_conta from anon, authenticated;

/** Começa a autorização: um código de uso único, que volta junto e prova que o pedido saiu daqui. */
create function mercado_envio_comecar(p_quem uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_estado text := encode(gen_random_bytes(24), 'hex');
begin
  if not exists (select 1 from staff_roles where profile_id = p_quem and role = 'fundador') then raise exception 'Só o fundador liga o envio pelo CEP.' using errcode = '42501'; end if;
  insert into mercado_envio_conta (estado, estado_em) values (v_estado, now()) on conflict (so_uma) do update set estado = excluded.estado, estado_em = now();
  return v_estado;
end;
$$;

/** O código voltou? Vale uma vez, por 15 minutos. */
create function mercado_envio_voltou(p_estado text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update mercado_envio_conta set estado = null where estado = p_estado and length(p_estado) = 48 and estado_em > now() - interval '15 minutes';
  return found;
end;
$$;

create function mercado_envio_guardar(p_acesso text, p_renovacao text, p_segundos int, p_nova boolean) returns void
language sql security definer set search_path = public as $$
  update mercado_envio_conta set acesso = p_acesso, renovacao = p_renovacao, vence_em = now() + make_interval(secs => p_segundos), renovada_em = now(), renovando_em = null,
    conectada_em = case when p_nova then now() else conectada_em end;
$$;

/**
 * A chave de agora. Quando já tem uma semana (ou foi recusada, com p_ja), vem também a de renovação, para um só
 * dos que pedem ao mesmo tempo: cada chave de renovação só serve uma vez.
 */
create function mercado_envio_chave(p_ja boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c mercado_envio_conta;
begin
  select * into c from mercado_envio_conta for update;
  if c.acesso is null then return null; end if;
  if (c.vence_em < now() or c.renovada_em < now() - interval '7 days' or (p_ja and c.renovada_em < now() - interval '5 minutes')) and coalesce(c.renovando_em < now() - interval '2 minutes', true) then
    update mercado_envio_conta set renovando_em = now();
    return jsonb_build_object('acesso', c.acesso, 'vale', c.vence_em > now(), 'renovacao', c.renovacao);
  end if;
  return jsonb_build_object('acesso', c.acesso, 'vale', c.vence_em > now());
end;
$$;

/** Para o painel da equipe: está ligado, desde quando e quantos anúncios dependem dele. */
create function staff_mercado_envio() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['mercado']);
  return jsonb_build_object('ligado', exists (select 1 from mercado_envio_conta where acesso is not null and vence_em > now()), 'desde', (select (conectada_em at time zone 'America/Sao_Paulo')::date from mercado_envio_conta),
    'anuncios', (select count(*) from anuncios where pacote is not null and status = 'no_ar'));
end;
$$;

-- ---------- 3. O anúncio guarda o pacote ----------

-- Igual à anterior, mais 'por_cep'.
create or replace function mercado_cartao(a anuncios, b bancas) returns jsonb
language sql stable as $$
  select jsonb_build_object('slug', a.slug, 'titulo', a.titulo, 'tipo', a.tipo, 'categoria', a.categoria, 'detalhe', a.detalhe,
    'duracao', a.duracao_min, 'vagas', a.vagas, 'data', (select min(d) from unnest(a.datas) d where d > now()), 'prazo', a.prazo_dias, 'preco', a.preco, 'frete', a.frete, 'por_cep', a.pacote is not null, 'foto', a.fotos[1],
    'nota', a.nota, 'avaliacoes', a.avaliacoes, 'novo', a.publicado_em > now() - interval '30 days' and a.avaliacoes = 0,
    'esgotado', a.tipo = 'produto' and coalesce(a.estoque, 0) = 0, 'banca', b.nome, 'banca_slug', b.slug,
    'banca_nota', b.nota, 'banca_avaliacoes', b.avaliacoes);
$$;

-- Igual à anterior, mais o pacote: como o preço, vale na hora.
create or replace function anuncio_salvar(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b bancas;
  a anuncios;
  t jsonb;
  num constant text := '^\d{1,6}(\.\d{1,2})?$';
  v_tipo text;
  textos text;
begin
  select * into b from bancas where id = minha_banca_id();
  if b.status in ('suspensa', 'encerrada') then raise exception 'A banca está %. Fale com a equipe.', b.status using errcode = '42501'; end if;
  if p_id is not null then
    select * into a from anuncios where id = p_id and banca_id = b.id for update;
    if a.id is null or a.status = 'encerrado' then raise exception 'Anúncio não encontrado.' using errcode = '22023'; end if;
  elsif (select count(*) from anuncios where banca_id = b.id and status <> 'encerrado') >= 60 then raise exception 'A banca chegou ao limite de 60 anúncios.' using errcode = '54000';
  end if;
  v_tipo := case when a.id is null or a.status in ('rascunho', 'ajuste', 'recusado') then coalesce(p ->> 'tipo', a.tipo) else a.tipo end;
  if v_tipo is null or v_tipo not in ('hora', 'mensagem', 'produto', 'arquivo') then raise exception 'Escolha o tipo do anúncio.' using errcode = '22023'; end if;
  if length(trim(coalesce(p ->> 'titulo', a.titulo, ''))) < 5 then raise exception 'O título precisa de pelo menos 5 letras.' using errcode = '22023'; end if;
  if not exists (select 1 from mercado_categorias where slug = coalesce(p ->> 'categoria', a.categoria)) then raise exception 'Escolha uma categoria.' using errcode = '22023'; end if;
  if coalesce(p ->> 'preco', a.preco::text, '') !~ num or coalesce((p ->> 'preco')::numeric, a.preco) not between 20 and 20000 then raise exception 'O preço vai de R$ 20 a R$ 20.000.' using errcode = '22023'; end if;
  if v_tipo = 'hora' and coalesce(p ->> 'duracao_min', a.duracao_min::text, '') !~ '^(1[5-9]|[2-9]\d|[1-3]\d\d|4[0-7]\d|480)$' then raise exception 'A duração vai de 15 minutos a 8 horas.' using errcode = '22023'; end if;
  if v_tipo = 'produto' and jsonb_typeof(p -> 'pacote') = 'object' and mercado_pacote(p -> 'pacote') is null then
    raise exception 'Confira o pacote: até 30 kg, cada lado até 100 cm e a soma dos três até 200 cm.' using errcode = '22023';
  end if;
  textos := concat_ws(' ', p ->> 'titulo', p ->> 'resumo', p ->> 'descricao', p ->> 'detalhe', p ->> 'inclui', p ->> 'cuidado', p ->> 'pede');
  if mercado_contato(textos) then raise exception 'Tire telefone, e-mail, links e redes sociais do anúncio. Quem compra fala com você por aqui.' using errcode = '22023'; end if;
  if exists (select 1 from unnest(mercado_lista(p -> 'fotos', 6, 200)) f where split_part(f, '/', 1) <> b.id::text)
     or (nullif(p ->> 'arquivo', '') is not null and split_part(p ->> 'arquivo', '/', 1) <> b.id::text) then raise exception 'Arquivo inválido.' using errcode = '22023'; end if;
  t := jsonb_strip_nulls(jsonb_build_object('categoria', p ->> 'categoria', 'titulo', left(trim(p ->> 'titulo'), 80), 'resumo', left(trim(p ->> 'resumo'), 160), 'descricao', left(trim(p ->> 'descricao'), 4000),
    'detalhe', left(trim(p ->> 'detalhe'), 60), 'inclui', case when p ? 'inclui' then to_jsonb(mercado_lista(p -> 'inclui', 8, 120)) end, 'cuidado', left(trim(p ->> 'cuidado'), 300),
    'pede', left(trim(p ->> 'pede'), 160), 'fotos', case when p ? 'fotos' then to_jsonb(mercado_lista(p -> 'fotos', 6, 200)) end,
    'arquivo', nullif(p ->> 'arquivo', ''), 'arquivo_nome', left(nullif(p ->> 'arquivo_nome', ''), 120)));
  if a.id is null then
    insert into anuncios (banca_id, slug, tipo, categoria, titulo, preco, duracao_min, estoque)
    values (b.id, mercado_endereco(p ->> 'titulo'), v_tipo, p ->> 'categoria', t ->> 'titulo', (p ->> 'preco')::numeric,
            case when v_tipo = 'hora' then (p ->> 'duracao_min')::int end, case when v_tipo = 'produto' then 0 end) returning * into a;
  end if;
  if a.status in ('no_ar', 'pausado') then
    t := (select jsonb_object_agg(x.key, x.value) from jsonb_each(t) x where x.value is distinct from to_jsonb(a) -> x.key);
    update anuncios set revisao = t, revisao_em = case when t is not null then now() end, nota_equipe = case when t is null then nota_equipe end where id = a.id;
    if t is not null then perform mercado_email_equipe('Anúncio mudou: ' || a.titulo, 'A versão antiga continua no ar até a conferência.', 'fila'); end if;
  else
    update anuncios set tipo = v_tipo, slug = case when status = 'rascunho' and publicado_em is null and t ? 'titulo' and t ->> 'titulo' <> titulo then mercado_endereco(t ->> 'titulo') else slug end,
           categoria = coalesce(t ->> 'categoria', categoria), titulo = coalesce(t ->> 'titulo', titulo), resumo = coalesce(t ->> 'resumo', resumo), descricao = coalesce(t ->> 'descricao', descricao),
           detalhe = coalesce(t ->> 'detalhe', detalhe), inclui = case when t ? 'inclui' then mercado_lista(t -> 'inclui', 8, 120) else inclui end, cuidado = coalesce(t ->> 'cuidado', cuidado),
           pede = coalesce(t ->> 'pede', pede), fotos = case when t ? 'fotos' then mercado_lista(t -> 'fotos', 6, 200) else fotos end,
           arquivo = coalesce(t ->> 'arquivo', arquivo), arquivo_nome = coalesce(t ->> 'arquivo_nome', arquivo_nome) where id = a.id;
  end if;
  update anuncios set preco = coalesce((p ->> 'preco')::numeric, preco),
         frete = case when v_tipo = 'produto' and p ->> 'frete' ~ num then least(2000, (p ->> 'frete')::numeric) when v_tipo <> 'produto' then 0 else frete end,
         pacote = case when v_tipo <> 'produto' then null when p ? 'pacote' then mercado_pacote(p -> 'pacote') else pacote end,
         estoque = case when v_tipo <> 'produto' then null when p ->> 'estoque' ~ '^\d{1,5}$' then (p ->> 'estoque')::int else coalesce(estoque, 0) end,
         duracao_min = case when v_tipo = 'hora' then coalesce((p ->> 'duracao_min')::int, duracao_min) end,
         vagas = case when v_tipo = 'hora' and p ->> 'vagas' ~ '^\d{1,3}$' then least(200, greatest(1, (p ->> 'vagas')::int)) when v_tipo <> 'hora' then 1 else vagas end,
         datas = case when v_tipo <> 'hora' then '{}' when jsonb_typeof(p -> 'datas') = 'array' then array(select distinct x::timestamptz from unnest(mercado_lista(p -> 'datas', 40, 40)) x order by 1) else datas end,
         prazo_dias = case when p ->> 'prazo_dias' ~ '^\d{1,2}$' then least(90, (p ->> 'prazo_dias')::int) else prazo_dias end
   where id = a.id returning * into a;
  update anuncios set alertas = mercado_alertas(concat_ws(' ', coalesce(a.revisao ->> 'titulo', a.titulo), coalesce(a.revisao ->> 'resumo', a.resumo), coalesce(a.revisao ->> 'descricao', a.descricao),
      coalesce(a.revisao ->> 'inclui', array_to_string(a.inclui, ' ')))) where id = a.id returning * into a;
  return jsonb_build_object('id', a.id, 'slug', a.slug, 'alertas', a.alertas, 'em_revisao', a.revisao is not null);
end;
$$;

-- ---------- 4. O pedido cobra o envio escolhido ----------

-- Igual à anterior, mais p.envio: a opção que a Edge Function acabou de conferir. Quem chama é só o servidor.
create or replace function mercado_iniciar_pedido(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a anuncios;
  b bancas;
  k pedidos;
  qtd int := case when p ->> 'quantidade' ~ '^\d{1,2}$' then (p ->> 'quantidade')::int else 1 end;
  ini timestamptz;
  item numeric;
  v_frete numeric := 0;
  v_envio jsonb;
  v_email text := lower(trim(p ->> 'email'));
  quem uuid := nullif(p ->> 'comprador', '')::uuid;
begin
  select * into a from anuncios where slug = p ->> 'anuncio';
  -- A linha da banca fica travada: dois pedidos ao mesmo tempo não pegam o mesmo horário nem a última peça.
  select * into b from bancas where id = a.banca_id for update;
  if a.id is null or not mercado_visivel(a, b) then raise exception 'Este anúncio saiu do ar.'; end if;
  if b.dono = quem then raise exception 'Este anúncio é da sua própria banca.'; end if;
  if not mercado_email_ok(v_email) then raise exception 'Confira o seu e-mail.'; end if;
  if length(trim(coalesce(p ->> 'nome', ''))) < 3 then raise exception 'Escreva o seu nome completo.'; end if;
  if (select count(*) from pedidos where lower(email) = v_email and status = 'aguardando' and criado_em > now() - interval '1 hour') >= 6 then
    raise exception 'Você abriu vários pedidos sem pagar. Espere alguns minutos e tente de novo.';
  end if;
  if a.tipo <> 'produto' then qtd := 1; end if;
  if qtd not between 1 and 20 then raise exception 'Escolha de 1 a 20 unidades.'; end if;
  if a.tipo = 'hora' then
    begin ini := (p ->> 'inicio')::timestamptz; exception when others then ini := null; end;
    if ini is null then raise exception 'Escolha um horário.'; end if;
    if not exists (select 1 from mercado_vagas(a.id, (ini at time zone 'America/Sao_Paulo')::date, 1) v where v.inicio = ini) then
      raise exception 'Este horário acabou de ser reservado. Escolha outro.' using errcode = '23P01';
    end if;
  elsif a.tipo = 'produto' then
    if a.estoque - coalesce((select sum(quantidade) from pedidos where anuncio_id = a.id and status = 'aguardando' and reserva_ate > now()), 0) < qtd then
      raise exception 'Não há peças suficientes agora.' using errcode = '23P01';
    end if;
    if coalesce(p -> 'endereco' ->> 'cep', '') !~ '^\d{8}$' or length(coalesce(p -> 'endereco' ->> 'rua', '')) < 3 or coalesce(p -> 'endereco' ->> 'numero', '') = ''
       or length(coalesce(p -> 'endereco' ->> 'cidade', '')) < 2 or coalesce(p -> 'endereco' ->> 'uf', '') !~ '^[A-Z]{2}$' then
      raise exception 'Complete o endereço de entrega.';
    end if;
  elsif a.tipo = 'arquivo' and a.arquivo is null then raise exception 'Este arquivo está indisponível.';
  end if;
  if a.tipo = 'produto' then
    v_frete := a.frete;
    if a.pacote is not null then
      v_envio := p -> 'envio';
      if coalesce(v_envio ->> 'preco', '') !~ '^\d{1,4}(\.\d{1,2})?$' then raise exception 'Escolha como quer receber.'; end if;
      v_frete := (v_envio ->> 'preco')::numeric;
    end if;
  end if;
  item := a.preco * qtd;
  insert into pedidos (anuncio_id, banca_id, comprador, nome, email, whatsapp, tipo, titulo, quantidade, preco, frete, total, comissao, parte_banca,
                       metodo, inicio, fim, sala_url, endereco, respostas, recado, envio)
  values (a.id, b.id, quem, left(trim(p ->> 'nome'), 120), v_email, nullif(p ->> 'whatsapp', ''), a.tipo, a.titulo, qtd, a.preco,
          v_frete,
          item + v_frete,
          round(item * mercado_comissao(), 2),
          item - round(item * mercado_comissao(), 2) + v_frete,
          p ->> 'metodo', ini, ini + make_interval(mins => a.duracao_min), case when a.tipo = 'hora' then b.sala_url end,
          case when a.tipo = 'produto' then p -> 'endereco' end, nullif(left(trim(p ->> 'respostas'), 1000), ''), nullif(left(trim(p ->> 'recado'), 1000), ''), v_envio)
  returning * into k;
  return jsonb_build_object('id', k.id, 'codigo', k.codigo, 'numero', k.numero, 'total', k.total, 'titulo', k.titulo, 'banca', b.nome);
end;
$$;

-- Iguais às anteriores, mais o envio escolhido: para quem comprou, para a banca e para a equipe.
create or replace function pedido_ver(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k pedidos;
  b bancas;
  v bancas_privado;
  a anuncios;
begin
  select * into k from pedidos where codigo = p_codigo and length(p_codigo) = 64;
  if k.id is null then return null; end if;
  select * into b from bancas where id = k.banca_id;
  select * into v from bancas_privado where banca_id = k.banca_id;
  select * into a from anuncios where id = k.anuncio_id;
  update pedidos set lido_comprador = now() where id = k.id;
  return jsonb_build_object('numero', k.numero, 'status', case when k.status = 'aguardando' and k.reserva_ate < now() then 'cancelado' else k.status end,
    'tipo', k.tipo, 'titulo', k.titulo, 'quantidade', k.quantidade, 'preco', k.preco, 'frete', k.frete, 'envio', k.envio, 'total', k.total, 'metodo', k.metodo,
    'inicio', k.inicio, 'fim', k.fim, 'sala', case when k.status in ('pago', 'entregue') then k.sala_url end, 'reserva_ate', k.reserva_ate,
    'prazo_em', k.prazo_em, 'conclui_em', k.conclui_em, 'transportadora', k.transportadora, 'rastreio', k.rastreio, 'criado_em', k.criado_em, 'pago_em', k.pago_em,
    'fatura', case when k.status = 'aguardando' then k.fatura_url end, 'devolvido', k.devolvido, 'motivo', k.motivo, 'problema', k.problema,
    'nome', k.nome, 'email', k.email, 'pede', a.pede, 'respostas', k.respostas, 'endereco', k.endereco,
    'anuncio', case when a.status = 'no_ar' then a.slug end, 'foto', a.fotos[1], 'arte', (select arte from mercado_categorias where slug = a.categoria),
    'arquivo', k.tipo = 'arquivo' and k.status in ('entregue', 'concluido'), 'arquivo_nome', a.arquivo_nome,
    'pode', jsonb_build_object('cancelar', pedido_pode_cancelar(k), 'remarcar', k.status = 'pago' and k.tipo = 'hora' and k.inicio > now() + interval '24 hours',
      'confirmar', (k.status in ('pago', 'entregue') and k.tipo = 'hora' and k.fim < now()) or (k.status in ('enviado', 'entregue') and k.tipo <> 'hora'),
      'problema', k.status in ('pago', 'enviado', 'entregue'),
      'avaliar', k.status = 'concluido' and not exists (select 1 from mercado_avaliacoes where pedido_id = k.id)),
    'avaliacao', (select jsonb_build_object('nota', nota, 'texto', texto, 'resposta', resposta) from mercado_avaliacoes where pedido_id = k.id),
    'banca', jsonb_build_object('nome', b.nome, 'slug', b.slug, 'foto', b.foto, 'retrato', b.retrato, 'oficio', b.oficio),
    'vendedor', case when k.pago_em is not null then jsonb_build_object('nome', v.nome_legal, 'documento', v.documento, 'tipo', v.tipo_documento,
      'endereco', concat_ws(', ', v.endereco ->> 'rua', v.endereco ->> 'numero', nullif(v.endereco ->> 'complemento', ''), v.endereco ->> 'bairro', (v.endereco ->> 'cidade') || '/' || (v.endereco ->> 'uf'), 'CEP ' || (v.endereco ->> 'cep'))) end,
    'mensagens', pedido_conversa(k.id));
end;
$$;

create or replace function pedido_resumo(k pedidos) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', k.id, 'numero', k.numero, 'titulo', k.titulo, 'tipo', k.tipo, 'status', k.status, 'nome', k.nome, 'quantidade', k.quantidade,
    'total', k.total, 'devolvido', k.devolvido, 'parte', round(k.parte_banca * (k.total - k.devolvido) / k.total, 2), 'comissao', round(k.comissao * (k.total - k.devolvido) / k.total, 2), 'inicio', k.inicio, 'fim', k.fim, 'prazo_em', k.prazo_em, 'sala', k.sala_url, 'criado_em', k.criado_em, 'pago_em', k.pago_em,
    'frete', k.frete, 'envio', k.envio, 'credito_em', k.credito_em, 'conclui_em', k.conclui_em,
    'novas', (select count(*) from pedido_mensagens m where m.pedido_id = k.id and m.autor in ('comprador', 'equipe') and m.em > coalesce(k.lido_banca, k.criado_em)));
$$;

-- ---------- Quem chama o quê ----------

revoke execute on function mercado_pacote(jsonb), mercado_frete_dados(text, text, int, uuid), mercado_frete_guardar(text, jsonb), mercado_frete_aviso(text), mercado_envio_comecar(uuid), mercado_envio_voltou(text),
  mercado_envio_guardar(text, text, int, boolean), mercado_envio_chave(boolean), staff_mercado_envio() from public, anon, authenticated;
grant execute on function mercado_frete_dados(text, text, int, uuid), mercado_frete_guardar(text, jsonb), mercado_frete_aviso(text), mercado_envio_comecar(uuid), mercado_envio_voltou(text),
  mercado_envio_guardar(text, text, int, boolean), mercado_envio_chave(boolean) to service_role;
grant execute on function staff_mercado_envio() to authenticated;
