-- Mercado da Ágora: o painel de quem vende, a conferência da equipe, os repasses por Pix e as rotinas.

-- =====================================================================
-- 1. Nota e ordem dos recomendados
-- =====================================================================

/**
 * Recalcula a nota do anúncio e da banca e a ordem dos recomendados. A nota pesa mais quando há muitas
 * avaliações (um 5,0 com 2 não passa um 4,9 com 80); somam vendas recentes, prazo e um empurrão de 30
 * dias para quem chegou. Ninguém paga para subir; se um dia houver patrocínio, ele entra marcado e à parte.
 */
create function mercado_pontuar(p_anuncio uuid default null, p_banca uuid default null) returns void
language sql security definer set search_path = public as $$
  update bancas b set nota = x.m, avaliacoes = x.n
    from (select b2.id, round(avg(v.nota), 2) m, count(v.id)::int n from bancas b2 left join mercado_avaliacoes v on v.banca_id = b2.id and not v.oculta
           where p_banca is null or b2.id = p_banca group by b2.id) x
   where x.id = b.id and (b.nota is distinct from x.m or b.avaliacoes <> x.n);
  update anuncios a set nota = x.m, avaliacoes = x.n, pontos = x.p
    from (select a2.id, round(avg(v.nota), 2) m, count(v.id)::int n,
            round(((coalesce(sum(v.nota), 0) + 4.4 * 12) / (count(v.id) + 12)) * 10
              + 0.9 * log(2, 1 + (select count(*) from pedidos k where k.anuncio_id = a2.id and k.pago_em > now() - interval '90 days' and k.status <> 'devolvido'))
              + coalesce(max(b.no_prazo), 90) / 25.0 + case when a2.publicado_em > now() - interval '30 days' then 1.5 else 0 end
              + case when cardinality(a2.fotos) > 0 then 0.5 else 0 end, 3) p
            from anuncios a2 join bancas b on b.id = a2.banca_id left join mercado_avaliacoes v on v.anuncio_id = a2.id and not v.oculta
           where p_banca is null or a2.banca_id = p_banca group by a2.id) x
   where x.id = a.id and (p_anuncio is null or a.id = p_anuncio) and (a.nota is distinct from x.m or a.avaliacoes <> x.n or a.pontos <> x.p);
$$;

-- =====================================================================
-- 2. O painel de quem vende
-- =====================================================================

create function minha_banca_id() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select id into v from bancas where dono = auth.uid();
  if v is null then raise exception 'Abra a sua banca primeiro.' using errcode = '22023'; end if;
  return v;
end;
$$;

create function banca_saldo(p_banca uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'guardado', coalesce((select sum(round(parte_banca * (total - devolvido) / total, 2)) from pedidos where banca_id = p_banca and status in ('pago', 'enviado', 'entregue', 'problema')), 0),
    'a_liberar', coalesce((select sum(valor) from banca_lancamentos where banca_id = p_banca and disponivel_em > today_br()), 0),
    'proxima', (select min(disponivel_em) from banca_lancamentos where banca_id = p_banca and disponivel_em > today_br()),
    'disponivel', coalesce((select sum(valor) from banca_lancamentos where banca_id = p_banca and disponivel_em <= today_br()), 0),
    'em_repasse', coalesce((select sum(valor) from repasses where banca_id = p_banca and status in ('preparado', 'enviado')), 0),
    'recebido', coalesce((select sum(valor) from repasses where banca_id = p_banca and status = 'pago'), 0));
$$;

/** Os últimos 30 dias da banca: do anúncio visto ao pedido pago, o que procuravam e os pedidos por semana. */
create function banca_numeros(p_banca uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with d as (select m.* from mercado_dias m join anuncios a on a.id = m.anuncio_id where a.banca_id = p_banca and m.dia > today_br() - 30),
       k as (select * from pedidos where banca_id = p_banca and pago_em is not null and status <> 'devolvido')
  select jsonb_build_object(
    'apareceu', coalesce((select sum(apareceu) from d), 0), 'abriu', coalesce((select sum(abriu) from d), 0),
    'escolheu', coalesce((select sum(escolheu) from d), 0), 'pagou', coalesce((select sum(pagou) from d), 0),
    'pedidos', (select count(*) from k where pago_em > now() - interval '30 days'),
    'vendido', coalesce((select sum(total - devolvido) from k where pago_em > now() - interval '30 days'), 0),
    'parte', coalesce((select sum(round(parte_banca * (total - devolvido) / total, 2)) from k where pago_em > now() - interval '30 days'), 0),
    'semanas', (select jsonb_agg(jsonb_build_object('de', s.de, 'n', (select count(*) from k where (k.pago_em at time zone 'America/Sao_Paulo')::date between s.de and s.de + 6)) order by s.de)
                  from (select (today_br() - 6 - 7 * g)::date de from generate_series(0, 7) g) s),
    'termos', coalesce((select jsonb_agg(jsonb_build_object('termo', x.termo, 'n', x.n) order by x.n desc) from (
        select t.termo, sum(t.vezes) n from mercado_termos t join anuncios a on a.id = t.anuncio_id
         where a.banca_id = p_banca and t.dia > today_br() - 30 group by t.termo order by 2 desc limit 6) x), '[]'));
$$;

-- A parte e a comissão já descontam o que foi devolvido, na mesma proporção em que o saldo é lançado.
create function pedido_resumo(k pedidos) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', k.id, 'numero', k.numero, 'titulo', k.titulo, 'tipo', k.tipo, 'status', k.status, 'nome', k.nome, 'quantidade', k.quantidade,
    'total', k.total, 'devolvido', k.devolvido, 'parte', round(k.parte_banca * (k.total - k.devolvido) / k.total, 2), 'comissao', round(k.comissao * (k.total - k.devolvido) / k.total, 2), 'inicio', k.inicio, 'fim', k.fim, 'prazo_em', k.prazo_em, 'sala', k.sala_url, 'criado_em', k.criado_em, 'pago_em', k.pago_em,
    'credito_em', k.credito_em, 'conclui_em', k.conclui_em,
    'novas', (select count(*) from pedido_mensagens m where m.pedido_id = k.id and m.autor in ('comprador', 'equipe') and m.em > coalesce(k.lido_banca, k.criado_em)));
$$;

create function minha_banca() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  b bancas;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select * into b from bancas where dono = auth.uid();
  if b.id is null then return null; end if;
  return jsonb_build_object('banca', to_jsonb(b) - 'dono' - 'aprovada_por',
    'dados', (select to_jsonb(v) - 'banca_id' from bancas_privado v where v.banca_id = b.id),
    'horarios', coalesce((select jsonb_agg(jsonb_build_object('dia', h.dia_semana, 'inicio', to_char(h.inicio, 'HH24:MI'), 'fim', to_char(h.fim, 'HH24:MI')) order by h.dia_semana, h.inicio) from banca_horarios h where h.banca_id = b.id), '[]'),
    'bloqueios', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'de', x.de, 'ate', x.ate) order by x.de) from banca_bloqueios x where x.banca_id = b.id and x.ate >= today_br()), '[]'),
    'anuncios', coalesce((select jsonb_agg(to_jsonb(a) - 'busca' - 'banca_id' - 'pontos' order by a.criado_em) from anuncios a where a.banca_id = b.id and a.status <> 'encerrado'), '[]'),
    'pedidos', coalesce((select jsonb_agg(pedido_resumo(k) order by k.criado_em desc) from (select * from pedidos where banca_id = b.id and pago_em is not null order by criado_em desc limit 200) k), '[]'),
    'perguntas', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'texto', q.texto, 'em', q.criada_em, 'anuncio', a.titulo, 'resposta', q.resposta) order by q.resposta is not null, q.criada_em desc)
        from (select * from anuncio_perguntas where not oculta order by criada_em desc) q join anuncios a on a.id = q.anuncio_id where a.banca_id = b.id and (q.resposta is null or q.criada_em > now() - interval '30 days')), '[]'),
    'avaliacoes', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'nome', v.nome, 'nota', v.nota, 'texto', v.texto, 'em', v.criada_em, 'resposta', v.resposta, 'anuncio', a.titulo) order by v.criada_em desc)
        from mercado_avaliacoes v left join anuncios a on a.id = v.anuncio_id where v.banca_id = b.id and not v.oculta), '[]'),
    'dinheiro', banca_saldo(b.id),
    'extrato', coalesce((select jsonb_agg(jsonb_build_object('tipo', l.tipo, 'valor', l.valor, 'nota', l.nota, 'em', l.em, 'disponivel_em', l.disponivel_em) order by l.id desc)
        from (select * from banca_lancamentos where banca_id = b.id order by id desc limit 60) l), '[]'),
    'repasses', coalesce((select jsonb_agg(jsonb_build_object('numero', r.numero, 'valor', r.valor, 'status', r.status, 'em', coalesce(r.pago_em, r.criado_em), 'comprovante', r.comprovante_url) order by r.numero desc) from repasses r where r.banca_id = b.id), '[]'),
    'numeros', banca_numeros(b.id));
end;
$$;

create function mercado_lista(p jsonb, p_max int, p_tam int) returns text[]
language sql immutable as $$
  select coalesce(array_agg(x.t), '{}') from (select left(trim(v), p_tam) t from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]' end) v where trim(v) <> '' limit p_max) x;
$$;

/** Cria ou muda a banca. No ar, nome, ofício, texto e foto nova esperam a equipe; o resto, com os desenhos, vale na hora. */
create function banca_salvar(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  b bancas;
  c mercado_categorias;
  f text;
  t jsonb;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select * into b from bancas where dono = auth.uid() for update;
  select * into c from mercado_categorias where slug = p ->> 'categoria';
  if b.status in ('suspensa', 'encerrada') then raise exception 'A banca está %. Fale com a equipe.', b.status using errcode = '42501'; end if;
  if length(trim(coalesce(p ->> 'nome', b.nome, ''))) < 2 then raise exception 'Dê um nome à sua banca.' using errcode = '22023'; end if;
  if mercado_contato(concat_ws(' ', p ->> 'nome', p ->> 'oficio', p ->> 'bio', p ->> 'destaques')) then
    raise exception 'Tire telefone, e-mail, links e redes sociais do texto. Quem compra fala com você por aqui.' using errcode = '22023'; end if;
  if b.id is null then
    if c.slug is null then raise exception 'Escolha o que você mais oferece.' using errcode = '22023'; end if;
    if coalesce(p ->> 'termos', '') = '' then raise exception 'Leia e aceite os termos do vendedor.' using errcode = '22023'; end if;
    if p ->> 'termos' <> mercado_termos_versao() then raise exception 'Os termos do vendedor mudaram. Recarregue a página para ler a versão nova.' using errcode = '22023'; end if;
    insert into bancas (dono, slug, nome, categoria, retrato, capa, termos_versao)
    values (auth.uid(), mercado_endereco(p ->> 'nome', true), left(trim(p ->> 'nome'), 80), c.slug, c.arte, c.arte, mercado_termos_versao()) returning * into b;
  end if;
  foreach f in array array[p ->> 'foto', p ->> 'foto_capa'] loop
    if f <> '' and split_part(f, '/', 1) <> b.id::text then raise exception 'Foto inválida.' using errcode = '22023'; end if;
  end loop;
  if nullif(p ->> 'sala_url', '') is not null and p ->> 'sala_url' !~ '^https://\S{4,240}$' then raise exception 'O link da sala começa com https://' using errcode = '22023'; end if;
  t := jsonb_strip_nulls(jsonb_build_object(
    'nome', left(trim(p ->> 'nome'), 80), 'oficio', left(trim(p ->> 'oficio'), 60), 'bio', left(trim(p ->> 'bio'), 1500),
    'destaques', case when p ? 'destaques' then to_jsonb(mercado_lista(p -> 'destaques', 5, 60)) end,
    'foto', p ->> 'foto', 'foto_capa', p ->> 'foto_capa'));
  if b.status in ('no_ar', 'pausada') then
    -- Tirar uma foto volta ao desenho, que não precisa de conferência.
    update bancas set foto = case when p ->> 'foto' = '' then null else foto end, foto_capa = case when p ->> 'foto_capa' = '' then null else foto_capa end where id = b.id returning * into b;
    -- Só o que mudou vai para a conferência.
    t := (select jsonb_object_agg(x.key, x.value) from jsonb_each(t) x where x.value <> coalesce(nullif(to_jsonb(b) -> x.key, 'null'), '""'));
    -- Voltou tudo ao que era: a mudança que esperava conferência some (a agenda também salva por aqui, sem texto).
    if t is null and p ? 'bio' then update bancas set revisao = null where id = b.id; end if;
    if t is not null then
      update bancas set revisao = t where id = b.id;
      perform mercado_email_equipe('Banca mudou o texto: ' || b.nome, 'A versão antiga continua no ar até a conferência.', 'fila');
    end if;
  else
    update bancas set nome = coalesce(t ->> 'nome', nome), oficio = coalesce(t ->> 'oficio', oficio), bio = coalesce(t ->> 'bio', bio),
           destaques = case when t ? 'destaques' then mercado_lista(t -> 'destaques', 5, 60) else destaques end,
           foto = case when t ? 'foto' then nullif(t ->> 'foto', '') else foto end, foto_capa = case when t ? 'foto_capa' then nullif(t ->> 'foto_capa', '') else foto_capa end,
           slug = case when status = 'rascunho' and t ? 'nome' and t ->> 'nome' <> nome then mercado_endereco(t ->> 'nome', true) else slug end
     where id = b.id;
  end if;
  update bancas set cidade = coalesce(left(trim(p ->> 'cidade'), 80), cidade), uf = coalesce(upper(p ->> 'uf'), uf),
         categoria = coalesce(c.slug, categoria), retrato = coalesce((select arte from mercado_categorias where arte = p ->> 'retrato'), retrato),
         capa = coalesce((select arte from mercado_categorias where arte = p ->> 'capa'), capa),
         intervalo_min = case when p ->> 'intervalo_min' ~ '^\d{1,3}$' then least(240, (p ->> 'intervalo_min')::int) else intervalo_min end,
         antecedencia_h = case when p ->> 'antecedencia_h' ~ '^\d{1,3}$' then least(336, greatest(1, (p ->> 'antecedencia_h')::int)) else antecedencia_h end,
         sala_url = case when p ? 'sala_url' then nullif(p ->> 'sala_url', '') else sala_url end
   where id = b.id;
  return b.id;
end;
$$;

/** Os dados de quem vende e a chave Pix. Trocar a chave segura o repasse até a equipe conferir. */
create function banca_dados_salvar(p jsonb) returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  b uuid := minha_banca_id();
  antes bancas_privado;
  doc text := upper(regexp_replace(coalesce(p ->> 'documento', ''), '[^0-9A-Za-z]', '', 'g'));
  tipo text := documento_valido(doc);
  nasc date;
  pt text := p ->> 'pix_tipo';
  chave text := trim(coalesce(p ->> 'pix_chave', ''));
  e jsonb := p -> 'endereco';
begin
  select * into antes from bancas_privado where banca_id = b;
  if antes.banca_id is not null and (select aprovada_em from bancas where id = b) is not null and doc <> antes.documento then
    raise exception 'Para trocar o CPF ou CNPJ da banca, fale com a equipe.' using errcode = '42501'; end if;
  if tipo is null then raise exception 'Confira o CPF ou CNPJ: os números não batem.' using errcode = '22023'; end if;
  if exists (select 1 from bancas_privado where documento = doc and banca_id <> b) then raise exception 'Já existe uma banca com este CPF ou CNPJ. Se ela é sua, entre com a outra conta ou fale com a equipe.' using errcode = '22023'; end if;
  if length(trim(coalesce(p ->> 'nome_legal', ''))) < 5 then raise exception 'Escreva o nome completo ou a razão social.' using errcode = '22023'; end if;
  begin nasc := nullif(p ->> 'nascimento', '')::date; exception when others then nasc := null; end;
  if tipo = 'cpf' and (nasc is null or nasc > today_br() - interval '18 years' or nasc < date '1900-01-01') then
    raise exception 'Para vender é preciso ter 18 anos ou mais. Confira a data de nascimento.' using errcode = '22023'; end if;
  if coalesce(e ->> 'cep', '') !~ '^\d{8}$' or length(coalesce(e ->> 'rua', '')) < 3 or coalesce(e ->> 'numero', '') = '' or length(coalesce(e ->> 'cidade', '')) < 2
     or coalesce(e ->> 'uf', '') !~ '^[A-Z]{2}$' then raise exception 'Complete o endereço.' using errcode = '22023'; end if;
  chave := case pt when 'CPF' then regexp_replace(chave, '\D', '', 'g') when 'CNPJ' then upper(regexp_replace(chave, '[^0-9A-Za-z]', '', 'g'))
    when 'PHONE' then right(regexp_replace(chave, '\D', '', 'g'), 11) else lower(chave) end;
  if (pt in ('CPF', 'CNPJ') and chave <> doc) then raise exception 'A chave Pix precisa estar no mesmo CPF ou CNPJ da banca.' using errcode = '22023'; end if;
  if pt not in ('CPF', 'CNPJ', 'EMAIL', 'PHONE', 'EVP') or (pt = 'EMAIL' and not mercado_email_ok(chave)) or (pt = 'PHONE' and chave !~ '^\d{2}9\d{8}$')
     or (pt = 'EVP' and chave !~ '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$') then raise exception 'Confira a chave Pix.' using errcode = '22023'; end if;
  insert into bancas_privado (banca_id, nome_legal, documento, tipo_documento, nascimento, telefone, endereco, links, pix_tipo, pix_chave)
  values (b, left(trim(p ->> 'nome_legal'), 160), doc, tipo, nasc, nullif(regexp_replace(coalesce(p ->> 'telefone', ''), '\D', '', 'g'), ''), e, left(coalesce(p ->> 'links', ''), 600), pt, chave)
  on conflict (banca_id) do update set nome_legal = excluded.nome_legal, documento = excluded.documento, tipo_documento = excluded.tipo_documento, nascimento = excluded.nascimento,
    telefone = excluded.telefone, endereco = excluded.endereco, links = excluded.links, pix_tipo = excluded.pix_tipo, pix_chave = excluded.pix_chave, atualizado_em = now(),
    pix_conferido_em = case when bancas_privado.pix_chave = excluded.pix_chave and bancas_privado.nome_legal = excluded.nome_legal then bancas_privado.pix_conferido_em end;
  if antes.banca_id is not null and antes.pix_chave <> chave and antes.pix_conferido_em is not null then
    perform mercado_email_banca(b, 'A chave Pix da sua banca mudou', 'A chave para receber os repasses foi trocada agora. Os próximos repasses esperam a conferência da equipe. Se não foi você, troque a sua senha e avise a equipe já.', 'pix');
    perform mercado_email_equipe('Chave Pix trocada numa banca', 'Confira a chave nova antes do próximo repasse.', 'pix');
  end if;
end;
$$;

create function banca_horarios_salvar(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare b uuid := minha_banca_id();
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 42 then raise exception 'Horários inválidos.' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(p) h where (h ->> 'fim')::time <= (h ->> 'inicio')::time) then raise exception 'O fim precisa ser depois do início.' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(p) with ordinality x(h, i) join jsonb_array_elements(p) with ordinality y(g, j) on i < j and h ->> 'dia' = g ->> 'dia'
              and (h ->> 'inicio')::time < (g ->> 'fim')::time and (g ->> 'inicio')::time < (h ->> 'fim')::time) then
    raise exception 'Há horários que se cruzam no mesmo dia.' using errcode = '22023'; end if;
  delete from banca_horarios where banca_id = b;
  insert into banca_horarios (banca_id, dia_semana, inicio, fim) select b, (h ->> 'dia')::int, (h ->> 'inicio')::time, (h ->> 'fim')::time from jsonb_array_elements(p) h;
end;
$$;

create function banca_bloquear(p_de date, p_ate date, p_apagar uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare b uuid := minha_banca_id();
begin
  if p_apagar is not null then delete from banca_bloqueios where id = p_apagar and banca_id = b; return; end if;
  if p_de is null or coalesce(p_ate, p_de) < p_de or p_de < today_br() or (select count(*) from banca_bloqueios where banca_id = b) > 100 then raise exception 'Confira as datas.' using errcode = '22023'; end if;
  insert into banca_bloqueios (banca_id, de, ate) values (b, p_de, coalesce(p_ate, p_de));
end;
$$;

/** Pausa a banca (férias) ou volta. Os pedidos já feitos continuam. */
create function banca_pausar(p_sim boolean, p_ate date default null) returns void
language plpgsql security definer set search_path = public as $$
declare b uuid := minha_banca_id();
begin
  if p_sim and p_ate is not null then update bancas set pausada_ate = p_ate where id = b and status = 'no_ar' and p_ate >= today_br();
  elsif p_sim then update bancas set status = 'pausada', pausada_ate = null where id = b and status = 'no_ar';
  else update bancas set status = case when status = 'pausada' then 'no_ar' else status end, pausada_ate = null where id = b; end if;
end;
$$;

/** Cria ou muda um anúncio. No ar, preço, frete, estoque, prazo e vagas valem na hora; texto e fotos esperam a equipe. */
create function anuncio_salvar(p_id uuid, p jsonb) returns jsonb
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

/** O que falta para um anúncio ir para a conferência (null = nada). */
create function anuncio_falta(a anuncios) returns text
language sql stable security definer set search_path = public as $$
  select case
    when length(a.descricao) < 60 then 'Descreva o anúncio em pelo menos algumas linhas.'
    when cardinality(a.inclui) = 0 then 'Liste o que a pessoa recebe.'
    when a.tipo = 'produto' and cardinality(a.fotos) = 0 then 'Coloque pelo menos uma foto do produto.'
    when a.tipo = 'produto' and coalesce(a.estoque, 0) = 0 then 'Diga quantas peças você tem.'
    when a.tipo = 'arquivo' and a.arquivo is null then 'Envie o arquivo que a pessoa vai baixar.'
    when a.tipo = 'hora' and a.datas <> '{}' and not exists (select 1 from unnest(a.datas) d where d > now()) then 'As datas marcadas já passaram.'
    when a.tipo = 'hora' and a.datas = '{}' and not exists (select 1 from banca_horarios where banca_id = a.banca_id) then 'Marque os seus horários da semana.' end;
$$;

create function anuncio_enviar(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a anuncios;
  b bancas;
  falta text;
begin
  select * into b from bancas where id = minha_banca_id();
  select * into a from anuncios where id = p_id and banca_id = b.id and status in ('rascunho', 'ajuste', 'recusado');
  if a.id is null then raise exception 'Este anúncio já foi enviado.' using errcode = '22023'; end if;
  falta := anuncio_falta(a);
  if falta is not null then raise exception '%', falta using errcode = '22023'; end if;
  update anuncios set status = 'em_conferencia', enviado_em = now(), nota_equipe = null where id = a.id;
  if b.status in ('no_ar', 'pausada') then perform mercado_email_equipe('Anúncio novo para conferir: ' || a.titulo, 'Banca: ' || b.nome, 'fila'); end if;
end;
$$;

/** Manda a banca para a conferência, com os anúncios prontos. */
create function banca_enviar() returns void
language plpgsql security definer set search_path = public as $$
declare
  b bancas;
  prontos int;
begin
  select * into b from bancas where id = minha_banca_id() for update;
  if b.status not in ('rascunho', 'ajuste') then raise exception 'A banca já foi enviada.' using errcode = '22023'; end if;
  if length(b.bio) < 40 then raise exception 'Conte quem você é e como trabalha, em algumas linhas.' using errcode = '22023'; end if;
  if not exists (select 1 from bancas_privado where banca_id = b.id) then raise exception 'Complete os seus dados e a chave Pix.' using errcode = '22023'; end if;
  select count(*) into prontos from anuncios a where a.banca_id = b.id and a.status in ('rascunho', 'ajuste', 'em_conferencia') and anuncio_falta(a) is null;
  if prontos = 0 then
    raise exception '%', coalesce((select anuncio_falta(a) from anuncios a where a.banca_id = b.id and a.status in ('rascunho', 'ajuste') order by a.criado_em limit 1), 'Crie o seu primeiro anúncio.') using errcode = '22023';
  end if;
  update anuncios a set status = 'em_conferencia', enviado_em = now(), nota_equipe = null where a.banca_id = b.id and a.status in ('rascunho', 'ajuste') and anuncio_falta(a) is null;
  update bancas set status = 'em_conferencia', enviada_em = now(), nota_equipe = null where id = b.id;
  perform mercado_email_equipe('Banca nova para conferir: ' || b.nome, coalesce(nullif(b.oficio, ''), 'Banca') || ', ' || b.cidade || '/' || b.uf || '. Anúncios enviados: ' || prontos || '.', 'fila');
end;
$$;

create function anuncio_acao(p_id uuid, p_acao text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_banca uuid := minha_banca_id();
  a anuncios;
begin
  select * into a from anuncios where id = p_id and banca_id = v_banca for update;
  if a.id is null then raise exception 'Anúncio não encontrado.' using errcode = '22023'; end if;
  if p_acao = 'pausar' and a.status = 'no_ar' then update anuncios set status = 'pausado' where id = p_id;
  elsif p_acao = 'retomar' and a.status = 'pausado' then update anuncios set status = 'no_ar' where id = p_id;
  elsif p_acao = 'desfazer' and a.status in ('no_ar', 'pausado') then update anuncios set revisao = null, revisao_em = null, nota_equipe = null, alertas = '{}' where id = p_id;
  elsif p_acao = 'apagar' then
    if exists (select 1 from pedidos where anuncio_id = p_id) or a.publicado_em is not null then update anuncios set status = 'encerrado' where id = p_id;
    else delete from anuncios where id = p_id; end if;
  else raise exception 'Ação indisponível agora.' using errcode = '22023'; end if;
end;
$$;

create function banca_responder(p_id uuid, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_banca uuid := minha_banca_id();
  q record;
  t text := left(trim(coalesce(p_texto, '')), 1000);
begin
  if length(t) < 2 then raise exception 'Escreva a resposta.' using errcode = '22023'; end if;
  if mercado_contato(t) then raise exception 'Tire telefone, e-mail e links da resposta.' using errcode = '22023'; end if;
  select x.*, a.titulo, a.slug into q from anuncio_perguntas x join anuncios a on a.id = x.anuncio_id where x.id = p_id and a.banca_id = v_banca;
  if q.id is null then raise exception 'Pergunta não encontrada.' using errcode = '22023'; end if;
  update anuncio_perguntas set resposta = t, respondida_em = coalesce(respondida_em, now()) where id = p_id;
  if q.resposta is null then
    perform mercado_email(q.email, q.profile_id, 'Responderam a sua pergunta: ' || q.titulo, E'Você perguntou:\n“' || q.texto || E'”\n\nResposta:\n“' || t || E'”\n\nhttps://novaagora.org/mercado/' || q.slug, 'resposta');
  end if;
end;
$$;

create function banca_responder_avaliacao(p_id uuid, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare v_banca uuid := minha_banca_id();
begin
  if length(trim(coalesce(p_texto, ''))) < 2 then raise exception 'Escreva a resposta.' using errcode = '22023'; end if;
  if mercado_contato(p_texto) then raise exception 'Tire telefone, e-mail e links da resposta.' using errcode = '22023'; end if;
  update mercado_avaliacoes set resposta = left(trim(p_texto), 1000), respondida_em = now() where id = p_id and banca_id = v_banca and resposta is null;
  if not found then raise exception 'Esta avaliação já foi respondida.' using errcode = '22023'; end if;
end;
$$;

create function banca_pedido(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_banca uuid := minha_banca_id();
  k pedidos;
begin
  update pedidos set lido_banca = now() where id = p_id and banca_id = v_banca and pago_em is not null returning * into k;
  if k.id is null then raise exception 'Pedido não encontrado.' using errcode = '22023'; end if;
  return pedido_resumo(k) || jsonb_build_object('frete', k.frete, 'respostas', k.respostas, 'recado', k.recado, 'pede', (select pede from anuncios where id = k.anuncio_id),
    -- O endereço só aparece enquanto há o que enviar ou resolver.
    'endereco', case when k.status in ('pago', 'enviado', 'problema') then k.endereco end, 'transportadora', k.transportadora, 'rastreio', k.rastreio,
    'problema', k.problema, 'devolvido', k.devolvido, 'motivo', k.motivo, 'mensagens', pedido_conversa(k.id));
end;
$$;

create function banca_escrever(p_id uuid, p_texto text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_banca uuid := minha_banca_id();
  k pedidos;
  t text := left(trim(coalesce(p_texto, '')), 4000);
begin
  if t = '' then raise exception 'Escreva a mensagem.' using errcode = '22023'; end if;
  select * into k from pedidos where id = p_id and banca_id = v_banca and pago_em is not null for update;
  if k.id is null then raise exception 'Pedido não encontrado.' using errcode = '22023'; end if;
  insert into pedido_mensagens (pedido_id, autor, texto) values (k.id, 'banca', t);
  perform pedido_avisar(k, 'comprador', t);
  return pedido_conversa(k.id);
end;
$$;

/** Entrega: sala (hora), rastreio (produto) ou texto (mensagem). O arquivo da entrega entra pela Edge Function mercado. */
create function banca_entregar(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_banca uuid := minha_banca_id();
  k pedidos;
begin
  select * into k from pedidos where id = p_id and banca_id = v_banca for update;
  if k.id is null or k.status not in ('pago', 'enviado', 'entregue') then raise exception 'Este pedido não espera entrega.' using errcode = '22023'; end if;
  if k.tipo = 'hora' then
    if coalesce(p ->> 'sala', '') !~ '^https://\S{4,240}$' then raise exception 'O link da sala começa com https://' using errcode = '22023'; end if;
    update pedidos set sala_url = p ->> 'sala' where id = k.id;
    if k.sala_url is distinct from p ->> 'sala' then
      perform pedido_sistema(k.id, 'O link da sala está no pedido.');
      perform mercado_email_comprador(k, 'O link da sala: ' || k.titulo, 'Quem vai atender você deixou o link da sala. O encontro é ' || mercado_quando(k.inicio) || ', e o link está na página do pedido.', 'sala');
    end if;
  elsif k.tipo = 'produto' then
    if length(trim(coalesce(p ->> 'rastreio', ''))) < 5 and coalesce((p ->> 'sem_rastreio')::boolean, false) is not true then raise exception 'Escreva o código de rastreio.' using errcode = '22023'; end if;
    update pedidos set status = 'enviado', transportadora = left(trim(p ->> 'transportadora'), 60), rastreio = nullif(left(upper(trim(p ->> 'rastreio')), 60), ''),
           entregue_em = coalesce(entregue_em, now()), conclui_em = now() + interval '21 days' where id = k.id;
    perform pedido_sistema(k.id, 'Pedido enviado' || coalesce(' por ' || nullif(trim(p ->> 'transportadora'), ''), '') || coalesce('. Rastreio: ' || nullif(upper(trim(p ->> 'rastreio')), ''), '') || '.');
    perform mercado_email_comprador(k, 'Está a caminho: ' || k.titulo, 'O seu pedido foi postado' || coalesce('. Código de rastreio: ' || nullif(upper(trim(p ->> 'rastreio')), ''), '') || E'.\n\nQuando chegar, confirme na página do pedido. Se algo vier errado, abra um problema por lá: o dinheiro continua guardado.', 'enviado');
  elsif k.tipo = 'mensagem' then
    if length(trim(coalesce(p ->> 'texto', ''))) < 2 and not exists (select 1 from pedido_mensagens where pedido_id = k.id and autor = 'banca' and arquivo is not null) then
      raise exception 'Escreva a entrega ou envie o arquivo antes.' using errcode = '22023'; end if;
    if length(trim(coalesce(p ->> 'texto', ''))) >= 2 then
      insert into pedido_mensagens (pedido_id, autor, texto, entrega) values (k.id, 'banca', left(trim(p ->> 'texto'), 4000), true); end if;
    update pedidos set status = 'entregue', entregue_em = coalesce(entregue_em, now()), conclui_em = now() + interval '7 days' where id = k.id;
    perform pedido_sistema(k.id, 'Entrega feita.');
    perform mercado_email_comprador(k, 'Chegou: ' || k.titulo, E'A entrega está na página do pedido.\n\nDepois de ver, confirme o recebimento. Sem resposta, o pedido é concluído em 7 dias.', 'entregue');
  end if;
end;
$$;

-- =====================================================================
-- 3. A equipe confere tudo
-- =====================================================================

create function staff_mercado() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['mercado']);
  return jsonb_build_object(
    'bancas_fila', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'nome', b.nome, 'oficio', b.oficio, 'cidade', b.cidade, 'uf', b.uf, 'status', b.status, 'desde', coalesce(b.enviada_em, b.criada_em),
        'motivo', case when b.status = 'em_conferencia' then 'nova' when b.revisao is not null then 'texto' else 'pix' end,
        'anuncios', (select count(*) from anuncios a where a.banca_id = b.id and a.status = 'em_conferencia')) order by coalesce(b.enviada_em, b.criada_em))
      from bancas b left join bancas_privado v on v.banca_id = b.id
     where b.status = 'em_conferencia' or (b.status in ('no_ar', 'pausada') and (b.revisao is not null or v.pix_conferido_em is null))), '[]'),
    'anuncios_fila', coalesce((select jsonb_agg(to_jsonb(a) - 'busca' - 'pontos' || jsonb_build_object('banca', b.nome, 'banca_slug', b.slug, 'banca_status', b.status, 'novo', a.status = 'em_conferencia') order by coalesce(a.revisao_em, a.enviado_em))
      from anuncios a join bancas b on b.id = a.banca_id where a.status = 'em_conferencia' or (a.revisao is not null and a.status in ('no_ar', 'pausado'))), '[]'),
    'problemas', coalesce((select jsonb_agg(pedido_resumo(k) || jsonb_build_object('banca', b.nome, 'problema', k.problema) order by k.problema ->> 'prazo') from pedidos k join bancas b on b.id = k.banca_id where k.status = 'problema'), '[]'),
    'atrasados', coalesce((select jsonb_agg(pedido_resumo(k) || jsonb_build_object('banca', b.nome) order by k.prazo_em) from pedidos k join bancas b on b.id = k.banca_id where k.status = 'pago' and k.prazo_em < now()), '[]'),
    'denuncias', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'motivo', d.motivo, 'texto', d.texto, 'email', d.email, 'em', d.criada_em, 'anuncio', a.titulo, 'slug', a.slug, 'banca', b.nome) order by d.criada_em)
      from mercado_denuncias d join anuncios a on a.id = d.anuncio_id join bancas b on b.id = a.banca_id where d.resolvida_em is null), '[]'),
    'repasses', case when has_role(array['fundador']) then coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'numero', r.numero, 'banca', b.nome, 'banca_id', b.id, 'valor', r.valor, 'status', r.status, 'pix_tipo', r.pix_tipo, 'pix_chave', r.pix_chave,
        'motivo', r.motivo, 'criado_em', r.criado_em, 'enviado_em', r.enviado_em, 'pago_em', r.pago_em, 'comprovante', r.comprovante_url, 'sem_retorno', r.status = 'enviado' and r.asaas_transfer_id is null) order by r.numero desc)
      from (select * from repasses order by numero desc limit 60) r join bancas b on b.id = r.banca_id), '[]') end,
    'a_repassar', case when has_role(array['fundador']) then (select jsonb_build_object('disponivel', coalesce(sum(x.v) filter (where x.v > 0), 0), 'bancas', count(*) filter (where x.v >= 20), 'sem_pix', count(*) filter (where x.v >= 20 and x.pix is null))
      from (select l.banca_id, sum(l.valor) v, max(v.pix_conferido_em) pix from banca_lancamentos l left join bancas_privado v on v.banca_id = l.banca_id where l.disponivel_em <= today_br() group by l.banca_id) x) end,
    'numeros', (select jsonb_build_object('pedidos', count(*), 'vendido', coalesce(sum(total - devolvido), 0), 'comissao', coalesce(sum(round(comissao * (total - devolvido) / total, 2)), 0),
        'taxas', coalesce(sum(total - liquido) filter (where liquido is not null), 0), 'devolvidos', count(*) filter (where status = 'devolvido'), 'problemas', count(*) filter (where problema is not null),
        'pessoas', count(distinct lower(email)), 'voltaram', (select count(*) from (select lower(email) from pedidos where pago_em is not null group by 1 having count(*) > 1) y))
      from pedidos where pago_em > now() - interval '30 days'),
    'guardado', (select coalesce(sum(round(parte_banca * (total - devolvido) / total, 2)), 0) from pedidos where status in ('pago', 'enviado', 'entregue', 'problema')),
    'categorias', (select jsonb_agg(jsonb_build_object('nome', c.nome, 'anuncios', (select count(*) from anuncios a where a.categoria = c.slug and a.status = 'no_ar'),
        'vendido', coalesce((select sum(k.total - k.devolvido) from pedidos k join anuncios a on a.id = k.anuncio_id where a.categoria = c.slug and k.pago_em > now() - interval '30 days'), 0)) order by c.ordem) from mercado_categorias c),
    'buscas', coalesce((select jsonb_agg(jsonb_build_object('termo', x.termo, 'n', x.n) order by x.n desc) from (select termo, sum(vezes) n from mercado_buscas where dia > today_br() - 30 group by termo order by 2 desc limit 10) x), '[]'),
    'buscas_vazias', coalesce((select jsonb_agg(jsonb_build_object('termo', x.termo, 'n', x.n) order by x.n desc) from (select termo, sum(vezes) n from mercado_buscas where dia > today_br() - 30 and achou = 0 group by termo order by 2 desc limit 10) x), '[]'),
    'bancas', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'nome', b.nome, 'slug', b.slug, 'status', b.status, 'nota', b.nota, 'avaliacoes', b.avaliacoes, 'vendas', b.vendas, 'no_prazo', b.no_prazo,
        'anuncios', (select count(*) from anuncios a where a.banca_id = b.id and a.status = 'no_ar')) order by b.criada_em desc) from bancas b where b.status <> 'encerrada'), '[]'));
end;
$$;

create function staff_mercado_banca(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform require_role(array['mercado']);
  return (select jsonb_build_object('banca', to_jsonb(b), 'dados', (select to_jsonb(v) from bancas_privado v where v.banca_id = b.id), 'email', (select u.email from auth.users u where u.id = b.dono),
    'alertas', mercado_alertas(concat_ws(' ', b.bio, b.revisao ->> 'bio', array_to_string(b.destaques, ' '))),
    'anuncios', coalesce((select jsonb_agg(to_jsonb(a) - 'busca' - 'pontos' order by a.criado_em) from anuncios a where a.banca_id = b.id and a.status <> 'encerrado'), '[]'),
    'dinheiro', banca_saldo(b.id),
    'pedidos', coalesce((select jsonb_agg(pedido_resumo(k) order by k.criado_em desc) from (select * from pedidos where banca_id = b.id and pago_em is not null order by criado_em desc limit 30) k), '[]'),
    'avaliacoes', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'nome', v.nome, 'nota', v.nota, 'texto', v.texto, 'oculta', v.oculta, 'em', v.criada_em) order by v.criada_em desc) from mercado_avaliacoes v where v.banca_id = b.id), '[]'))
    from bancas b where b.id = p_id);
end;
$$;

create function mercado_publicar(p_anuncio uuid) returns void
language sql security definer set search_path = public as $$
  update anuncios set status = 'no_ar', publicado_em = coalesce(publicado_em, now()), nota_equipe = null where id = p_anuncio;
$$;

/** p_acao: aprovar (com os anúncios enviados), ajuste, suspender, reativar, encerrar, aprovar_texto, recusar_texto, conferir_pix. */
create function staff_banca_decidir(p_id uuid, p_acao text, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  b bancas;
  x uuid;
  v_nota text := nullif(trim(coalesce(p_nota, '')), '');
begin
  perform require_role(array['mercado']);
  select * into b from bancas where id = p_id for update;
  if b.id is null then raise exception 'Banca não encontrada.' using errcode = '22023'; end if;
  if b.dono = auth.uid() and not has_role(array['fundador']) then raise exception 'A sua própria banca quem confere é outra pessoa da equipe.' using errcode = '42501'; end if;
  if p_acao in ('ajuste', 'suspender', 'recusar_texto', 'encerrar') and v_nota is null then raise exception 'Explique o motivo: a pessoa recebe por e-mail.' using errcode = '22023'; end if;
  if p_acao = 'aprovar' and b.status in ('em_conferencia', 'ajuste') then
    update bancas set status = 'no_ar', aprovada_em = coalesce(aprovada_em, now()), aprovada_por = auth.uid(), nota_equipe = null where id = p_id;
    update bancas_privado set pix_conferido_em = now() where banca_id = p_id;
    for x in select id from anuncios where banca_id = p_id and status = 'em_conferencia' and alertas = '{}' loop perform mercado_publicar(x); end loop;
    perform mercado_pontuar(null, p_id);
    perform mercado_email_banca(p_id, 'A sua banca está no ar', E'A equipe conferiu os seus dados e a sua banca já aparece no Mercado da Ágora.\n\nO endereço para divulgar é novaagora.org/banca/' || b.slug || E'\n\nA cada venda você recebe um e-mail. Responda rápido: o tempo de resposta aparece no seu perfil.', 'banca-aprovada');
  elsif p_acao = 'ajuste' then
    update bancas set status = 'ajuste', nota_equipe = v_nota where id = p_id and status = 'em_conferencia';
    update anuncios set status = 'rascunho' where banca_id = p_id and status = 'em_conferencia';
    perform mercado_email_banca(p_id, 'Falta um ajuste na sua banca', E'A equipe pediu:\n\n“' || v_nota || E'”\n\nMude no painel e envie de novo.', 'banca-ajuste');
  elsif p_acao = 'suspender' then
    update bancas set status = 'suspensa', nota_equipe = v_nota where id = p_id;
    perform mercado_email_banca(p_id, 'A sua banca foi suspensa', E'Os anúncios saíram do ar enquanto a equipe apura. Motivo:\n\n“' || v_nota || E'”\n\nOs pedidos já pagos continuam. Responda a eles pelo painel.', 'banca-suspensa');
  elsif p_acao = 'reativar' then
    update bancas set status = 'no_ar', nota_equipe = null where id = p_id and status = 'suspensa';
    perform mercado_email_banca(p_id, 'A sua banca voltou ao ar', 'A equipe concluiu a apuração e a sua banca voltou ao Mercado.', 'banca-aprovada');
  elsif p_acao = 'encerrar' then
    if exists (select 1 from pedidos where banca_id = p_id and status in ('pago', 'enviado', 'entregue', 'problema')) then raise exception 'Ainda há pedidos abertos. Resolva-os antes de encerrar.' using errcode = '22023'; end if;
    update anuncios set status = 'encerrado' where banca_id = p_id;
    perform mercado_email_banca(p_id, 'A sua banca foi encerrada', E'Motivo:\n\n“' || v_nota || '”', 'banca-encerrada');
    update bancas set status = 'encerrada', nota_equipe = v_nota where id = p_id;
  elsif p_acao = 'aprovar_texto' and b.revisao is not null then
    update bancas set nome = coalesce(b.revisao ->> 'nome', nome), oficio = coalesce(b.revisao ->> 'oficio', oficio), bio = coalesce(b.revisao ->> 'bio', bio), foto = coalesce(b.revisao ->> 'foto', foto), foto_capa = coalesce(b.revisao ->> 'foto_capa', foto_capa),
           destaques = case when b.revisao ? 'destaques' then mercado_lista(b.revisao -> 'destaques', 5, 60) else destaques end, revisao = null, nota_equipe = null where id = p_id;
    perform mercado_email_banca(p_id, 'A mudança na banca entrou', 'A equipe conferiu e a sua página já aparece com o texto novo. Endereço: novaagora.org/banca/' || b.slug, 'banca-aprovada');
  elsif p_acao = 'recusar_texto' then
    update bancas set revisao = null, nota_equipe = v_nota where id = p_id;
    perform mercado_email_banca(p_id, 'A mudança na banca não entrou', E'A versão anterior continua no ar. A equipe explicou:\n\n“' || v_nota || '”', 'banca-ajuste');
  elsif p_acao = 'conferir_pix' then update bancas_privado set pix_conferido_em = now() where banca_id = p_id;
  else raise exception 'Ação indisponível agora.' using errcode = '22023'; end if;
end;
$$;

/** p_acao: aprovar (o anúncio novo ou a mudança), ajuste, recusar, pausar. */
create function staff_anuncio_decidir(p_id uuid, p_acao text, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  a anuncios;
  r jsonb;
  v_nota text := nullif(trim(coalesce(p_nota, '')), '');
begin
  perform require_role(array['mercado']);
  select * into a from anuncios where id = p_id for update;
  if a.id is null then raise exception 'Anúncio não encontrado.' using errcode = '22023'; end if;
  if not has_role(array['fundador']) and exists (select 1 from bancas where id = a.banca_id and dono = auth.uid()) then raise exception 'O seu próprio anúncio quem confere é outra pessoa da equipe.' using errcode = '42501'; end if;
  if p_acao <> 'aprovar' and v_nota is null then raise exception 'Explique o motivo: a pessoa recebe por e-mail.' using errcode = '22023'; end if;
  r := a.revisao;
  if p_acao = 'aprovar' and r is not null and a.status in ('no_ar', 'pausado') then
    update anuncios set categoria = coalesce(r ->> 'categoria', categoria), titulo = coalesce(r ->> 'titulo', titulo), resumo = coalesce(r ->> 'resumo', resumo), descricao = coalesce(r ->> 'descricao', descricao),
           detalhe = coalesce(r ->> 'detalhe', detalhe), inclui = case when r ? 'inclui' then mercado_lista(r -> 'inclui', 8, 120) else inclui end, cuidado = coalesce(r ->> 'cuidado', cuidado), pede = coalesce(r ->> 'pede', pede),
           fotos = case when r ? 'fotos' then mercado_lista(r -> 'fotos', 6, 200) else fotos end, arquivo = coalesce(r ->> 'arquivo', arquivo), arquivo_nome = coalesce(r ->> 'arquivo_nome', arquivo_nome),
           revisao = null, revisao_em = null, nota_equipe = null, alertas = '{}' where id = p_id;
    perform mercado_email_banca(a.banca_id, 'A mudança entrou: ' || a.titulo, 'A equipe conferiu e o anúncio já aparece com o texto novo. Endereço: novaagora.org/mercado/' || a.slug, 'anuncio-aprovado');
  elsif p_acao = 'aprovar' and a.status = 'em_conferencia' then
    if (select status from bancas where id = a.banca_id) not in ('no_ar', 'pausada') then raise exception 'Aprove a banca primeiro.' using errcode = '22023'; end if;
    perform mercado_publicar(p_id);
    update anuncios set alertas = '{}' where id = p_id;
    perform mercado_pontuar(p_id, a.banca_id);
    perform mercado_email_banca(a.banca_id, 'No ar: ' || a.titulo, 'O seu anúncio foi aprovado e já pode ser comprado. Endereço: novaagora.org/mercado/' || a.slug, 'anuncio-aprovado');
  elsif p_acao in ('ajuste', 'recusar') then
    if r is not null and a.status in ('no_ar', 'pausado') then
      update anuncios set revisao = null, revisao_em = null, nota_equipe = v_nota, alertas = '{}' where id = p_id;
      perform mercado_email_banca(a.banca_id, 'A mudança não entrou: ' || a.titulo, E'O anúncio continua no ar com o texto anterior. A equipe explicou:\n\n“' || v_nota || '”', 'anuncio-ajuste');
      return;
    else update anuncios set status = case p_acao when 'ajuste' then 'ajuste' else 'recusado' end, nota_equipe = v_nota where id = p_id; end if;
    perform mercado_email_banca(a.banca_id, case p_acao when 'ajuste' then 'Falta um ajuste: ' else 'Anúncio não aprovado: ' end || a.titulo, E'A equipe explicou:\n\n“' || v_nota || '”', 'anuncio-ajuste');
  elsif p_acao = 'pausar' then
    update anuncios set status = 'ajuste', nota_equipe = v_nota where id = p_id;
    perform mercado_email_banca(a.banca_id, 'Anúncio fora do ar: ' || a.titulo, E'A equipe tirou o anúncio do ar. Motivo:\n\n“' || v_nota || E'”\n\nAjuste e envie de novo.', 'anuncio-ajuste');
  else raise exception 'Ação indisponível agora.' using errcode = '22023'; end if;
end;
$$;

create function staff_pedido(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['mercado']);
  return (select pedido_resumo(k) || jsonb_build_object('banca', b.nome, 'banca_id', b.id, 'email', k.email, 'metodo', k.metodo, 'frete', k.frete, 'liquido', k.liquido, 'motivo', k.motivo,
      'problema', k.problema, 'rastreio', k.rastreio, 'transportadora', k.transportadora, 'baixado_em', k.baixado_em, 'mensagens', pedido_conversa(k.id)) from pedidos k join bancas b on b.id = k.banca_id where k.id = p_id);
end;
$$;

create function staff_pedido_escrever(p_id uuid, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare k pedidos;
begin
  perform require_role(array['mercado']);
  select * into k from pedidos where id = p_id;
  if k.id is null or length(trim(coalesce(p_texto, ''))) < 2 then raise exception 'Escreva a mensagem.' using errcode = '22023'; end if;
  insert into pedido_mensagens (pedido_id, autor, texto) values (p_id, 'equipe', left(trim(p_texto), 4000));
  perform mercado_email_comprador(k, 'A equipe da Ágora escreveu no pedido nº ' || k.numero, '“' || left(trim(p_texto), 1000) || '”', 'equipe');
  perform mercado_email_banca(k.banca_id, 'A equipe da Ágora escreveu no pedido nº ' || k.numero, '“' || left(trim(p_texto), 1000) || '”', 'equipe');
end;
$$;

/** Decide a favor da banca: conclui e libera o valor (menos o que já foi devolvido). */
create function staff_pedido_liberar(p_id uuid, p_nota text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['mercado']);
  if length(trim(coalesce(p_nota, ''))) < 5 then raise exception 'Escreva a decisão: os dois lados recebem.' using errcode = '22023'; end if;
  if not exists (select 1 from pedidos where id = p_id and status in ('pago', 'enviado', 'entregue', 'problema')) then raise exception 'Este pedido já foi encerrado.' using errcode = '22023'; end if;
  perform staff_pedido_escrever(p_id, p_nota);
  perform mercado_concluir(p_id, 'equipe');
end;
$$;

create function staff_denuncia_resolver(p_id uuid, p_decisao text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['mercado']);
  update mercado_denuncias set resolvida_em = now(), resolvida_por = auth.uid(), decisao = left(p_decisao, 500) where id = p_id and resolvida_em is null;
end;
$$;

/** Só sai avaliação com ofensa, dado pessoal ou fraude, e o motivo fica registrado. */
create function staff_avaliacao_ocultar(p_id uuid, p_sim boolean, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v mercado_avaliacoes;
begin
  perform require_role(array['mercado']);
  if p_sim and length(trim(coalesce(p_motivo, ''))) < 5 then raise exception 'Registre o motivo: ofensa, dado pessoal ou fraude.' using errcode = '22023'; end if;
  update mercado_avaliacoes set oculta = p_sim, motivo_oculta = case when p_sim then left(trim(p_motivo), 300) end where id = p_id returning * into v;
  perform mercado_pontuar(v.anuncio_id, v.banca_id);
end;
$$;

-- =====================================================================
-- 4. Repasses por Pix (só o fundador)
-- =====================================================================

/** Junta o saldo disponível de cada banca num repasse, à espera de alguém conferir e pagar. */
create function mercado_preparar_repasses() returns int
language plpgsql security definer set search_path = public as $$
declare
  x record;
  r uuid;
  n int := 0;
begin
  perform mercado_juntar_cursos();
  for x in
    select b.id, b.status, v.pix_tipo, v.pix_chave from bancas b join bancas_privado v on v.banca_id = b.id
     where v.pix_conferido_em is not null and b.status <> 'suspensa' and not exists (select 1 from repasses r where r.banca_id = b.id and r.status in ('preparado', 'enviado')) order by b.id for update of b
  loop
    insert into repasses (banca_id, valor, pix_tipo, pix_chave)
    select x.id, s.v, x.pix_tipo, x.pix_chave from (select sum(valor) v from banca_lancamentos where banca_id = x.id and disponivel_em <= today_br()) s
     where s.v >= case when x.status = 'encerrada' then 0.01 else 20 end returning id into r; -- banca encerrada recebe qualquer resto (termos do vendedor)
    if r is not null then
      insert into banca_lancamentos (banca_id, repasse_id, tipo, valor, nota) select banca_id, id, 'repasse', -valor, 'Repasse nº ' || numero from repasses where id = r;
      n := n + 1;
    end if;
    r := null;
  end loop;
  return n;
end;
$$;

create function staff_repasses_preparar() returns int
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['fundador']);
  return mercado_preparar_repasses();
end;
$$;

/** O resultado de um repasse. Falhou ou cancelado: o valor volta ao saldo da banca. Idempotente. */
create function mercado_repasse_resultado(p_ref text, p_status text, p_motivo text default null, p_url text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r repasses;
begin
  select * into r from repasses where asaas_transfer_id = p_ref or id::text = p_ref for update;
  if r.id is null or r.status not in ('preparado', 'enviado') then return; end if;
  if p_status = 'pago' then
    update repasses set status = 'pago', pago_em = now(), comprovante_url = p_url, motivo = p_motivo where id = r.id;
    perform mercado_email_banca(r.banca_id, 'Repasse feito: ' || mercado_reais(r.valor), format('Mandamos %s por Pix para a chave da sua banca.', mercado_reais(r.valor)), 'repasse');
  elsif p_status in ('falhou', 'cancelado') then
    update repasses set status = p_status, motivo = left(p_motivo, 300) where id = r.id;
    insert into banca_lancamentos (banca_id, repasse_id, tipo, valor, nota) values (r.banca_id, r.id, 'ajuste', r.valor, 'Repasse nº ' || r.numero || ' não saiu: o valor voltou ao saldo');
    if p_status = 'falhou' then perform mercado_email_equipe('Um repasse não saiu', format('Repasse nº %s, de %s. %s', r.numero, mercado_reais(r.valor), coalesce(p_motivo, '')), 'repasse-' || r.numero); end if;
  end if;
end;
$$;

/** p_acao: cancelar (antes de enviar), pago_por_fora, nao_saiu (enviado sem retorno, conferido no Asaas). */
create function staff_repasse(p_id uuid, p_acao text, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r repasses;
begin
  perform require_role(array['fundador']);
  select * into r from repasses where id = p_id for update;
  if p_acao = 'cancelar' and r.status = 'preparado' then perform mercado_repasse_resultado(p_id::text, 'cancelado', p_nota);
  elsif p_acao = 'pago_por_fora' and (r.status = 'preparado' or (r.status = 'enviado' and r.asaas_transfer_id is null)) then
    update repasses set enviado_em = coalesce(enviado_em, now()), enviado_por = auth.uid() where id = p_id;
    perform mercado_repasse_resultado(p_id::text, 'pago', coalesce(nullif(trim(p_nota), ''), 'Pago por fora'));
  elsif p_acao = 'nao_saiu' and r.status = 'enviado' and r.asaas_transfer_id is null then perform mercado_repasse_resultado(p_id::text, 'cancelado', coalesce(nullif(trim(p_nota), ''), 'Não saiu do Asaas'));
  else raise exception 'Ação indisponível agora.' using errcode = '22023'; end if;
end;
$$;

/** As vendas pagas no período (pedidos e cursos), uma por linha, para a contabilidade: a comissão é a receita da Ágora; o resto é de quem vendeu. */
create function staff_mercado_contas(p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['fundador']);
  if p_de is null or p_ate is null or p_ate < p_de or p_ate > p_de + 366 then raise exception 'Escolha um período de até um ano.' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.pago_em, x.numero nulls last) from (
    select k.numero, (k.pago_em at time zone 'America/Sao_Paulo')::date as pago_em, b.nome as banca, v.nome_legal, v.documento, k.titulo as anuncio, k.metodo, k.total, k.frete, k.devolvido,
           round(k.comissao * (k.total - k.devolvido) / k.total, 2) as comissao, round(k.parte_banca * (k.total - k.devolvido) / k.total, 2) as parte_banca, k.total - k.liquido as taxa_asaas, k.status as situacao
      from pedidos k join bancas b on b.id = k.banca_id left join bancas_privado v on v.banca_id = b.id
     where (k.pago_em at time zone 'America/Sao_Paulo')::date between p_de and p_ate
    union all
    select null, (k.paga_em at time zone 'America/Sao_Paulo')::date, coalesce(cr.nome_publico, 'Ágora (curso da casa)'), v.nome_legal, v.documento, c.titulo, null, k.valor, 0, case k.status when 'estornada' then k.valor else 0 end,
           case k.status when 'estornada' then 0 else k.valor - k.valor_criador end, case k.status when 'estornada' then 0 else k.valor_criador end, null, case k.status when 'estornada' then 'devolvido' else 'concluido' end
      from compras_curso k join cursos c on c.id = k.curso_id left join criadores cr on cr.profile_id = c.criador_id left join bancas b on b.dono = c.criador_id left join bancas_privado v on v.banca_id = b.id
     where k.valor > 0 and k.status in ('paga', 'estornada') and (k.paga_em at time zone 'America/Sao_Paulo')::date between p_de and p_ate) x), '[]');
end;
$$;

-- ---------- Para o servidor (Edge Functions mercado e asaas-webhook) ----------

/** Marca o repasse como enviado antes de chamar o Asaas: dois cliques não pagam duas vezes. */
create function mercado_repasse_abrir(p_id uuid, p_quem uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r repasses;
begin
  if not exists (select 1 from staff_roles where profile_id = p_quem and role = 'fundador') then raise exception 'Só o fundador paga repasses.' using errcode = '42501'; end if;
  select * into r from repasses where id = p_id for update;
  if r.id is null or r.status <> 'preparado' then raise exception 'Este repasse já foi enviado ou cancelado.' using errcode = '22023'; end if;
  if not exists (select 1 from bancas_privado where banca_id = r.banca_id and pix_conferido_em is not null and pix_chave = r.pix_chave) then
    raise exception 'A chave Pix da banca mudou. Cancele este repasse, confira a chave nova e prepare outro.' using errcode = '22023'; end if;
  update repasses set status = 'enviado', enviado_em = now(), enviado_por = p_quem, motivo = null where id = p_id;
  return jsonb_build_object('valor', r.valor, 'tipo', r.pix_tipo, 'chave', r.pix_chave, 'numero', r.numero);
end;
$$;

create function mercado_repasse_enviado(p_id uuid, p_transferencia text) returns void
language sql security definer set search_path = public as $$ update repasses set asaas_transfer_id = p_transferencia where id = p_id and asaas_transfer_id is null; $$;

/** O Asaas recusou na hora: volta a "preparado", para corrigir e tentar de novo. */
create function mercado_repasse_recusado(p_id uuid, p_motivo text) returns void
language sql security definer set search_path = public as $$
  update repasses set status = 'preparado', enviado_em = null, motivo = left(p_motivo, 300) where id = p_id and status = 'enviado' and asaas_transfer_id is null;
$$;

/** As transferências que saíram e ainda não têm resultado: a função mercado pergunta ao Asaas por elas. */
create function mercado_repasses_enviados(p_quem uuid) returns text[]
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from staff_roles where profile_id = p_quem and role = 'fundador') then raise exception 'Só o fundador vê os repasses.' using errcode = '42501'; end if;
  return array(select asaas_transfer_id from repasses where status = 'enviado' and asaas_transfer_id is not null order by enviado_em limit 40);
end;
$$;

/** O documento mascarado do Asaas ("***.143.689-**") combina com o da banca? */
create function documento_confere(p_mascara text, p_doc text) returns boolean
language sql immutable as $$
  select length(m) = length(p_doc) and not exists (select 1 from generate_series(1, length(m)) i where substr(m, i, 1) <> '*' and substr(m, i, 1) <> substr(p_doc, i, 1))
    from (select upper(regexp_replace(coalesce(p_mascara, ''), '[^0-9A-Za-z*]', '', 'g')) m) x;
$$;

/** O Asaas pergunta antes de cada saque: só passa o repasse que este banco registrou, no mesmo valor e no mesmo documento. */
create function mercado_autorizar_saque(p jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from repasses r join bancas_privado v on v.banca_id = r.banca_id
    where r.status = 'enviado' and (r.asaas_transfer_id = p ->> 'id' or (r.asaas_transfer_id is null and r.id::text = p ->> 'externalReference'))
      and r.valor = (p ->> 'value')::numeric
      and (nullif(p -> 'bankAccount' ->> 'cpfCnpj', '') is null or documento_confere(p -> 'bankAccount' ->> 'cpfCnpj', v.documento)));
$$;

/**
 * Quem pode devolver o quê. p: {codigo} (quem comprou), {pedido, quem} (a banca) ou {pedido, quem, equipe, valor, motivo}.
 * Marca a devolução em andamento e devolve {id, pagamento, valor, motivo}.
 */
create function mercado_devolucao_abrir(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k pedidos;
  v numeric;
  v_motivo text;
begin
  if p ->> 'codigo' is not null then
    select * into k from pedidos where codigo = p ->> 'codigo' for update;
    if k.id is null or not pedido_pode_cancelar(k) then raise exception 'Este pedido não pode mais ser cancelado por aqui. Abra um problema para a equipe ver.' using errcode = '22023'; end if;
    v := k.total;
    v_motivo := 'Cancelado por quem comprou.';
  else
    select * into k from pedidos where id = (p ->> 'pedido')::uuid for update;
    if k.id is null then raise exception 'Pedido não encontrado.' using errcode = '22023'; end if;
    if coalesce((p ->> 'equipe')::boolean, false) then
      if not exists (select 1 from staff_roles where profile_id = (p ->> 'quem')::uuid and role in ('fundador', 'mercado')) then raise exception 'Seu papel na equipe não permite esta ação.' using errcode = '42501'; end if;
      if k.status not in ('pago', 'enviado', 'entregue', 'problema', 'concluido') then raise exception 'Não há o que devolver neste pedido.' using errcode = '22023'; end if;
      v_motivo := nullif(trim(p ->> 'motivo'), '');
      if v_motivo is null then raise exception 'Escreva a decisão: os dois lados recebem.' using errcode = '22023'; end if;
      v := coalesce((p ->> 'valor')::numeric, k.total - k.devolvido);
      if k.status = 'concluido' and v < k.total then raise exception 'Depois de concluído, a devolução é do valor inteiro.' using errcode = '22023'; end if;
    else
      if not exists (select 1 from bancas where id = k.banca_id and dono = (p ->> 'quem')::uuid) then raise exception 'Pedido não encontrado.' using errcode = '42501'; end if;
      if k.status not in ('pago', 'enviado', 'entregue', 'problema') then raise exception 'Este pedido já foi encerrado.' using errcode = '22023'; end if;
      v := k.total - k.devolvido;
      v_motivo := 'Cancelado por quem vende.' || coalesce(' ' || nullif(left(trim(p ->> 'motivo'), 300), ''), '');
    end if;
  end if;
  if v <= 0 or v > k.total - k.devolvido then raise exception 'Confira o valor.' using errcode = '22023'; end if;
  if k.asaas_payment_id is null then raise exception 'Este pedido não tem pagamento registrado.' using errcode = '22023'; end if;
  if k.devolvendo_em > now() - interval '2 minutes' then raise exception 'A devolução já está em andamento.' using errcode = '55P03'; end if;
  update pedidos set devolvendo_em = now(), motivo = v_motivo where id = k.id;
  return jsonb_build_object('id', k.id, 'pagamento', k.asaas_payment_id, 'valor', v, 'motivo', v_motivo, 'total', v = k.total);
end;
$$;

/** O Asaas não devolveu (saldo insuficiente, por exemplo): avisa a equipe e libera para tentar de novo. */
create function mercado_devolucao_falhou(p_id uuid, p_erro text) returns void
language plpgsql security definer set search_path = public as $$
declare k pedidos;
begin
  update pedidos set devolvendo_em = null, motivo = case when status = 'devolvido' or estornar then motivo end where id = p_id returning * into k;
  perform mercado_email_equipe('Uma devolução não saiu: pedido nº ' || k.numero, 'O Asaas respondeu: ' || left(coalesce(p_erro, 'sem detalhe'), 300) || E'\n\nConfira o saldo da conta e devolva pelo painel, na aba Mercado.', 'devolucao-' || k.numero);
end;
$$;

/** Quem é este pedido para esta pessoa, para os links de arquivo. p: {codigo} ou {pedido, quem}. */
create function mercado_acesso_arquivo(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k pedidos;
  papel text;
begin
  if p ->> 'codigo' is not null then
    select * into k from pedidos where codigo = p ->> 'codigo'; papel := 'comprador';
  else
    select * into k from pedidos where id = (p ->> 'pedido')::uuid;
    papel := case when exists (select 1 from bancas where id = k.banca_id and dono = (p ->> 'quem')::uuid) then 'banca'
                  when exists (select 1 from staff_roles where profile_id = (p ->> 'quem')::uuid and role in ('fundador', 'mercado')) then 'equipe' end;
  end if;
  if k.id is null or papel is null or k.pago_em is null then return null; end if;
  if p ->> 'mensagem' is not null then
    return (select jsonb_build_object('caminho', m.arquivo, 'nome', m.arquivo_nome) from pedido_mensagens m where m.id = (p ->> 'mensagem')::bigint and m.pedido_id = k.id and m.arquivo is not null);
  elsif p ->> 'anexar' is not null then
    if k.status not in ('pago', 'enviado', 'entregue', 'problema') or (select count(*) from pedido_mensagens where pedido_id = k.id and arquivo is not null) >= 40 then return null; end if;
    return jsonb_build_object('id', k.id, 'papel', papel);
  end if;
  if k.tipo <> 'arquivo' or k.status not in ('entregue', 'concluido', 'problema') then return null; end if;
  if papel = 'comprador' then update pedidos set baixado_em = coalesce(baixado_em, now()) where id = k.id; end if;
  return (select jsonb_build_object('caminho', a.arquivo, 'nome', a.arquivo_nome) from anuncios a where a.id = k.anuncio_id);
end;
$$;

create function mercado_anexo(p_pedido uuid, p_papel text, p_caminho text, p_nome text) returns void
language plpgsql security definer set search_path = public as $$
declare k pedidos;
begin
  select * into k from pedidos where id = p_pedido;
  if k.id is null or p_caminho !~ ('^pedido/' || p_pedido::text || '/') then raise exception 'Arquivo inválido.'; end if;
  insert into pedido_mensagens (pedido_id, autor, arquivo, arquivo_nome, entrega) values (p_pedido, p_papel, p_caminho, left(p_nome, 120), p_papel = 'banca' and k.tipo = 'mensagem');
  if p_papel = 'comprador' then perform pedido_avisar(k, 'banca', 'Enviou um arquivo.'); elsif p_papel = 'banca' and k.tipo <> 'mensagem' then perform pedido_avisar(k, 'comprador', 'Enviou um arquivo.'); end if;
end;
$$;

-- =====================================================================
-- 5. Rotinas
-- =====================================================================

/** A cada 5 minutos: solta reservas, lembra dos horários e prazos e conclui o que venceu. */
create function mercado_rotina() returns void
language plpgsql security definer set search_path = public as $$
declare k pedidos;
begin
  update pedidos set status = 'cancelado', motivo = 'O pagamento não chegou a tempo.' where status = 'aguardando' and reserva_ate < now() - interval '5 minutes';
  for k in select * from pedidos where status in ('pago', 'enviado', 'entregue') and conclui_em < now() order by conclui_em limit 200 loop perform mercado_concluir(k.id, 'prazo'); end loop;
  for k in select * from pedidos where status = 'pago' and tipo = 'hora' and not lembrete_24h and inicio between now() + interval '2 hours' and now() + interval '24 hours' limit 200 loop
    update pedidos set lembrete_24h = true where id = k.id;
    if k.criado_em < now() - interval '3 hours' then
      perform mercado_email_comprador(k, 'Amanhã: ' || k.titulo, 'O seu horário é ' || mercado_quando(k.inicio) || ' (Brasília). O link da sala fica na página do pedido.', 'lembrete');
      perform mercado_email_banca(k.banca_id, 'Amanhã você atende: ' || k.titulo, split_part(k.nome, ' ', 1) || ', ' || mercado_quando(k.inicio) || '.' || case when k.sala_url is null then ' Falta colocar o link da sala.' else '' end, 'lembrete');
    end if;
  end loop;
  for k in select * from pedidos where status = 'pago' and tipo = 'hora' and not lembrete_1h and inicio between now() and now() + interval '65 minutes' limit 200 loop
    update pedidos set lembrete_1h = true where id = k.id;
    perform mercado_email_comprador(k, 'Começa às ' || to_char(k.inicio at time zone 'America/Sao_Paulo', 'HH24"h"MI') || ': ' || k.titulo, case when k.sala_url is null then 'O link da sala aparece na página do pedido.' else 'Entre pela página do pedido: o link da sala está lá.' end, 'lembrete');
    perform mercado_email_banca(k.banca_id, 'Você atende às ' || to_char(k.inicio at time zone 'America/Sao_Paulo', 'HH24"h"MI'), split_part(k.nome, ' ', 1) || ', ' || k.titulo || '.' || case when k.sala_url is null then ' Falta colocar o link da sala.' else '' end, 'lembrete');
  end loop;
  -- Produto e entrega por mensagem: um aviso na véspera do prazo e outro, para os dois lados, quando ele passa.
  for k in select * from pedidos where status = 'pago' and tipo in ('mensagem', 'produto') and not lembrete_24h and prazo_em < now() + interval '24 hours' limit 200 loop
    update pedidos set lembrete_24h = true where id = k.id;
    perform mercado_email_banca(k.banca_id, 'O prazo do pedido nº ' || k.numero || ' está chegando', k.titulo || ' precisa ser entregue até ' || mercado_quando(k.prazo_em) || '.', 'prazo');
  end loop;
  for k in select * from pedidos where status = 'pago' and tipo in ('mensagem', 'produto') and not lembrete_1h and prazo_em < now() limit 200 loop
    update pedidos set lembrete_1h = true where id = k.id;
    perform mercado_email_banca(k.banca_id, 'O prazo do pedido nº ' || k.numero || ' passou', 'Entregue ou fale com quem comprou hoje. A pessoa já pode cancelar e receber o valor de volta.', 'prazo');
    perform mercado_email_comprador(k, 'O prazo do seu pedido passou', E'Avisamos quem vende. O seu dinheiro continua guardado. Você pode esperar mais um pouco, conversar ou cancelar e receber tudo de volta, pela página do pedido.', 'prazo');
  end loop;
end;
$$;

/** Uma vez por dia: ordem dos recomendados, prazo e tempo de resposta, limpeza de dados e, às sextas, os repasses. */
create function mercado_diario() returns void
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update bancas b set no_prazo = x.p, responde_min = x.r from (
    select b2.id,
      (select case when count(*) >= 5 then round(100.0 * count(*) filter (where (k.tipo = 'hora' and k.status = 'concluido') or k.entregue_em <= k.prazo_em) / count(*))::int end
         from pedidos k where k.banca_id = b2.id and k.pago_em > now() - interval '180 days' and k.tipo <> 'arquivo' and (k.status in ('concluido', 'devolvido', 'problema') or k.prazo_em < now())
           and k.motivo is distinct from 'Cancelado por quem comprou.') p,
      (select case when count(*) >= 3 then round(percentile_cont(0.5) within group (order by extract(epoch from coalesce(q.respondida_em, now()) - q.criada_em) / 60))::int end
         from anuncio_perguntas q join anuncios a on a.id = q.anuncio_id where a.banca_id = b2.id and q.criada_em > now() - interval '90 days') r
      from bancas b2) x where x.id = b.id and (b.no_prazo is distinct from x.p or b.responde_min is distinct from x.r);
  perform mercado_pontuar();
  -- Dado de nascimento, endereço, recado e telefone saem 90 dias depois do fim do pedido.
  update pedidos set respostas = null, endereco = null, recado = null, whatsapp = null
   where status in ('concluido', 'devolvido', 'cancelado') and coalesce(concluido_em, devolvido_em, criado_em) < now() - interval '90 days'
     and (respostas is not null or endereco is not null or recado is not null or whatsapp is not null);
  delete from pedidos where status = 'cancelado' and pago_em is null and asaas_payment_id is null and criado_em < now() - interval '30 days';
  delete from mercado_buscas where dia < today_br() - 400;
  delete from mercado_termos where dia < today_br() - 400;
  delete from mercado_dias where dia < today_br() - 800;
  if extract(isodow from today_br()) = 5 then
    n := mercado_preparar_repasses();
    if n > 0 then perform mercado_email_equipe('Repasses de sexta: ' || n || case when n = 1 then ' banca' else ' bancas' end, 'Os valores estão prontos. Confira e pague pelo painel, na aba Mercado.', 'repasse'); end if;
  end if;
end;
$$;

select cron.schedule('agora-mercado', '*/5 * * * *', 'select public.mercado_rotina()');
select cron.schedule('agora-mercado-diario', '10 10 * * *', 'select public.mercado_diario()');

-- ---------- Excluir a conta: quem tem banca resolve os pedidos e o saldo antes ----------
create or replace function delete_my_account(p_confirm text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  me uuid := auth.uid();
  b uuid;
begin
  if me is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if upper(trim(coalesce(p_confirm, ''))) <> 'EXCLUIR' then raise exception 'Digite EXCLUIR para confirmar.' using errcode = '22023'; end if;
  if exists (select 1 from members where profile_id = me and status = 'ativo' and price > 0) then
    raise exception 'Sua assinatura ainda está ativa. Peça o cancelamento à equipe antes de excluir a conta.' using errcode = '23514';
  end if;
  select id into b from bancas where dono = me;
  if b is not null then
    if exists (select 1 from pedidos where banca_id = b and status in ('pago', 'enviado', 'entregue', 'problema'))
       or (select coalesce(sum(valor), 0) from banca_lancamentos where banca_id = b) > 0
       or exists (select 1 from repasses where banca_id = b and status in ('preparado', 'enviado')) then
      raise exception 'A sua banca ainda tem pedidos abertos ou valores a receber. Conclua tudo antes de excluir a conta.' using errcode = '23514';
    end if;
    update anuncios set status = 'encerrado' where banca_id = b;
    update bancas set status = 'encerrada' where id = b;
  end if;
  update swap_requests set resolved_by = null where resolved_by = me;
  update staff_roles set granted_by = null where granted_by = me;
  update members set profile_id = null where profile_id = me;
  delete from auth.users where id = me;
  delete from audit_log where row_id = me::text
     or me::text in (old_data ->> 'profile_id', new_data ->> 'profile_id', old_data ->> 'member_a', old_data ->> 'member_b',
                     new_data ->> 'member_a', new_data ->> 'member_b', old_data ->> 'reviewer_id', new_data ->> 'reviewer_id');
end;
$$;

-- =====================================================================
-- 6. Quem chama o quê
-- =====================================================================
do $$
declare
  f record;
  -- Qualquer pessoa, sem conta.
  abertas text[] := array['pedidos_reenviar', 'mercado_inicio', 'mercado_buscar', 'mercado_anuncio', 'mercado_horarios', 'mercado_banca', 'mercado_vendedor', 'mercado_registrar',
    'mercado_perguntar', 'mercado_denunciar', 'mercado_mapa', 'pedido_ver', 'pedido_escrever', 'pedido_responder_dados', 'pedido_confirmar', 'pedido_avaliar', 'pedido_problema', 'pedido_remarcar'];
  -- Quem entrou na conta (as de equipe conferem o papel).
  logadas text[] := array['meus_pedidos', 'mercado_comprador', 'mercado_salvar', 'mercado_meus_salvos', 'minha_banca', 'banca_salvar', 'banca_dados_salvar', 'banca_horarios_salvar', 'banca_bloquear', 'banca_pausar', 'banca_enviar',
    'anuncio_salvar', 'anuncio_enviar', 'anuncio_acao', 'banca_responder', 'banca_responder_avaliacao', 'banca_pedido', 'banca_escrever', 'banca_entregar',
    'staff_mercado', 'staff_mercado_banca', 'staff_banca_decidir', 'staff_anuncio_decidir', 'staff_pedido', 'staff_pedido_escrever', 'staff_pedido_liberar', 'staff_denuncia_resolver',
    'staff_avaliacao_ocultar', 'staff_repasses_preparar', 'staff_repasse', 'staff_mercado_contas'];
  servidor text[] := array['mercado_iniciar_pedido', 'mercado_cobranca', 'mercado_desistir', 'mercado_confirmar', 'mercado_devolvido', 'mercado_repasse_abrir', 'mercado_repasse_enviado', 'mercado_repasse_recusado',
    'mercado_repasse_resultado', 'mercado_repasses_enviados', 'mercado_autorizar_saque', 'mercado_devolucao_abrir', 'mercado_devolucao_falhou', 'mercado_acesso_arquivo', 'mercado_anexo'];
begin
  for f in select p.oid::regprocedure as assinatura, p.proname as nome from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname ~ '^(mercado|banca|anuncio|pedido)_' or p.proname = any (abertas || logadas || servidor)
              or p.proname in ('minha_banca_id', 'documento_valido', 'documento_confere')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.assinatura);
    if f.nome = any (abertas) then execute format('grant execute on function %s to anon, authenticated, service_role', f.assinatura);
    elsif f.nome = any (logadas) then execute format('grant execute on function %s to authenticated', f.assinatura);
    elsif f.nome = any (servidor) then execute format('grant execute on function %s to service_role', f.assinatura);
    end if;
  end loop;
end $$;

-- Os modelos dos dois envios de dezembro são só do servidor (faltou o revoke nas migrações deles).
revoke execute on function email_lua_cheia_2026_12(), email_convite_egregora_2026_12() from public, anon, authenticated;
