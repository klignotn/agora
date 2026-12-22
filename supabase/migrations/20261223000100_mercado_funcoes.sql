-- Mercado da Ágora: as funções que o navegador, o servidor (Edge Function mercado) e as rotinas chamam.
-- As tabelas estão em 20261223000000_mercado.sql.

-- =====================================================================
-- 1. Avisos por e-mail (a fila email_outbox que já existe)
-- =====================================================================

create or replace function email_html_botao(p_url text) returns text
language sql immutable as $$
  select case
    when p_url ~ 'portal\.html#dupla|sessao\.html' then 'Abrir a dupla'
    when p_url ~ 'conversa\.html' then 'Abrir a conversa'
    when p_url ~ 'avaliar\.html' then 'Abrir as provas'
    when p_url ~ 'assinar\.html|pagamento\.html' then 'Ver a assinatura'
    when p_url ~ 'perfil\.html' then 'Abrir meu perfil'
    when p_url ~ 'entrar\.html' then 'Entrar na Ágora'
    when p_url ~ 'admin\.html' then 'Abrir o painel'
    when p_url ~ 'pedido\.html' then 'Abrir o pedido'
    when p_url ~ 'minha-banca\.html' then 'Abrir a minha banca'
    when p_url ~ 'novaagora\.org/(mercado|banca/)' then 'Ver no Mercado'
    when p_url ~ 'novaagora\.org' then 'Abrir o portal'
    else 'Abrir o link' end;
$$;

create or replace function email_html_rotulo(p_kind text) returns text
language sql immutable as $$
  select case
    when p_kind ~ '^dupla' then 'A dupla'
    when p_kind ~ '^padrinho' then 'O padrinho'
    when p_kind ~ '^(grau|selo|encontro)' then 'A escada'
    when p_kind ~ '^(monografia|prova)' then 'As provas'
    when p_kind ~ '^(assin|pedido|livro|bolsa)' then 'A assinatura'
    when p_kind ~ '^jornada' then 'O caminho'
    when p_kind ~ '^mural' then 'O mural'
    when p_kind ~ '^ritual' then 'O ritual'
    when p_kind ~ '^mercado' then 'Mercado da Ágora'
    else 'Ágora' end;
$$;

create function mercado_reais(p numeric) returns text
language sql immutable as $$
  select 'R$ ' || translate(to_char(coalesce(p, 0), 'FM999,999,990.00'), ',.', '.,');
$$;

create function mercado_quando(p timestamptz) returns text
language sql stable as $$
  select (array['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'])[1 + extract(dow from p at time zone 'America/Sao_Paulo')::int]
    || to_char(p at time zone 'America/Sao_Paulo', ', DD/MM "às" HH24"h"MI');
$$;

create function mercado_email(p_email text, p_profile uuid, p_assunto text, p_corpo text, p_tipo text) returns void
language sql security definer set search_path = public as $$
  insert into email_outbox (profile_id, to_email, subject, body, kind)
  select p_profile, p_email, left(p_assunto, 160), p_corpo, 'mercado:' || p_tipo where p_email is not null;
$$;

create function mercado_email_banca(p_banca uuid, p_assunto text, p_corpo text, p_tipo text) returns void
language sql security definer set search_path = public, auth as $$
  select mercado_email(u.email::text, b.dono, p_assunto, p_corpo || E'\n\nhttps://novaagora.org/minha-banca.html', p_tipo)
    from bancas b join auth.users u on u.id = b.dono where b.id = p_banca;
$$;

create function mercado_email_comprador(k pedidos, p_assunto text, p_corpo text, p_tipo text) returns void
language sql security definer set search_path = public as $$
  select mercado_email(k.email, k.comprador, p_assunto, p_corpo || E'\n\nhttps://novaagora.org/pedido.html#t=' || k.codigo, p_tipo);
$$;

/** Avisa a equipe do Mercado, no máximo uma vez a cada 2 horas por assunto (p_tipo). O que envolve dinheiro leva o número no tipo: cada caso avisa. */
create function mercado_email_equipe(p_assunto text, p_corpo text, p_tipo text) returns void
language sql security definer set search_path = public, auth as $$
  select mercado_email(u.email::text, r.profile_id, p_assunto, p_corpo || E'\n\nhttps://novaagora.org/admin.html#mercado', 'equipe-' || p_tipo)
    from (select distinct profile_id from staff_roles where role in ('fundador', 'mercado')) r join auth.users u on u.id = r.profile_id
   where not exists (select 1 from email_outbox e where e.kind = 'mercado:equipe-' || p_tipo and e.profile_id = r.profile_id
                       and e.created_at > now() - interval '2 hours');
$$;

-- =====================================================================
-- 2. O que o público vê
-- =====================================================================

/** Endereço legível e único para anúncios e bancas. */
create function mercado_endereco(p_texto text, p_banca boolean default false) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  base text := trim(both '-' from left(regexp_replace(mercado_sem(p_texto), '[^a-z0-9]+', '-', 'g'), 70));
  s text;
  n int := 1;
begin
  if length(base) < 3 then base := 'mercado-' || coalesce(nullif(base, ''), 'item'); end if;
  s := base;
  while (p_banca and exists (select 1 from bancas where slug = s))
     or (not p_banca and (exists (select 1 from anuncios where slug = s) or exists (select 1 from mercado_categorias where slug = s))) loop
    n := n + 1;
    s := base || '-' || n;
  end loop;
  return s;
end;
$$;

/** Os dados de um anúncio para o cartão da lista. */
create function mercado_cartao(a anuncios, b bancas) returns jsonb
language sql stable as $$
  select jsonb_build_object('slug', a.slug, 'titulo', a.titulo, 'tipo', a.tipo, 'categoria', a.categoria, 'detalhe', a.detalhe,
    'duracao', a.duracao_min, 'vagas', a.vagas, 'data', (select min(d) from unnest(a.datas) d where d > now()), 'prazo', a.prazo_dias, 'preco', a.preco, 'frete', a.frete, 'foto', a.fotos[1],
    'nota', a.nota, 'avaliacoes', a.avaliacoes, 'novo', a.publicado_em > now() - interval '30 days' and a.avaliacoes = 0,
    'esgotado', a.tipo = 'produto' and coalesce(a.estoque, 0) = 0, 'banca', b.nome, 'banca_slug', b.slug);
$$;

/** Está à venda agora? */
create function mercado_visivel(a anuncios, b bancas) returns boolean
language sql stable as $$
  select a.status = 'no_ar' and b.status = 'no_ar' and b.dono is not null and (b.pausada_ate is null or b.pausada_ate < today_br());
$$;

/**
 * Horários livres de um anúncio por hora: os da semana, no fuso de Brasília, ou as datas marcadas (turma,
 * evento). Tira o que já foi vendido, o que está reservado, as folgas e a hora dos eventos da mesma banca.
 */
create function mercado_vagas(p_anuncio uuid, p_de date, p_dias int) returns table (dia date, inicio timestamptz, restam int)
language sql stable security definer set search_path = public as $$
  with a as (
    select an.id, an.banca_id, an.duracao_min as dur, an.vagas, an.datas, b.intervalo_min as gap, b.antecedencia_h as ant
      from anuncios an join bancas b on b.id = an.banca_id where an.id = p_anuncio and an.tipo = 'hora'
  ), s as (
    select distinct d.dia, ((d.dia + h.inicio) + make_interval(mins => (a.dur + a.gap) * n)) at time zone 'America/Sao_Paulo' as ini,
           a.id, a.banca_id, a.dur, a.vagas, a.ant
      from a
      cross join lateral (select (p_de + g)::date as dia from generate_series(0, least(p_dias, 62) - 1) g) d
      join banca_horarios h on h.banca_id = a.banca_id and h.dia_semana = extract(dow from d.dia)
      cross join lateral generate_series(0, floor((extract(epoch from (h.fim - h.inicio)) / 60 - a.dur) / (a.dur + a.gap))::int) n
     where a.datas = '{}' and extract(epoch from (h.fim - h.inicio)) / 60 >= a.dur
       and not exists (select 1 from banca_bloqueios x where x.banca_id = a.banca_id and d.dia between x.de and x.ate)
    union
    select (x.d at time zone 'America/Sao_Paulo')::date, x.d, a.id, a.banca_id, a.dur, a.vagas, 1
      from a cross join lateral unnest(a.datas) x(d)
     where (x.d at time zone 'America/Sao_Paulo')::date between p_de and p_de + p_dias - 1
  ), o as (
    select s.*, count(p.id) filter (where p.anuncio_id = s.id and p.inicio = s.ini) as mesmos,
           count(p.id) filter (where p.anuncio_id is distinct from s.id or p.inicio <> s.ini) as outros
      from s left join pedidos p on p.banca_id = s.banca_id and p.inicio < s.ini + make_interval(mins => s.dur) and p.fim > s.ini
           and (p.status in ('pago', 'entregue', 'concluido', 'problema') or (p.status = 'aguardando' and p.reserva_ate > now()))
     where s.ini > now() + make_interval(hours => s.ant)
       and not exists (select 1 from anuncios e cross join lateral unnest(e.datas) y(d) where e.banca_id = s.banca_id and e.id <> s.id and e.status = 'no_ar' and e.tipo = 'hora'
                         and y.d < s.ini + make_interval(mins => s.dur) and y.d + make_interval(mins => e.duracao_min) > s.ini)
     group by s.dia, s.ini, s.id, s.banca_id, s.dur, s.vagas, s.ant
  )
  select o.dia, o.ini, (o.vagas - o.mesmos)::int from o where o.outros = 0 and o.mesmos < o.vagas order by o.ini;
$$;

/** A primeira página: categorias, recomendados, quem tem horário, novidades e bancas. */
create function mercado_inicio() returns jsonb
language sql stable security definer set search_path = public as $$
  with v as (select a, b from anuncios a join bancas b on b.id = a.banca_id where mercado_visivel(a, b))
  select jsonb_build_object(
    'categorias', (select jsonb_agg(jsonb_build_object('slug', c.slug, 'nome', c.nome, 'cor', c.cor, 'arte', c.arte,
                     'n', (select count(*) from v where (v.a).categoria = c.slug)) order by c.ordem) from mercado_categorias c),
    'total', (select count(*) from v),
    'recomendados', coalesce((select jsonb_agg(x.j order by x.p desc) from (select mercado_cartao(v.a, v.b) j, (v.a).pontos p from v order by (v.a).pontos desc limit 8) x), '[]'),
    'com_horario', coalesce((select jsonb_agg(x.j order by x.i) from (
        select mercado_cartao(v.a, v.b) || jsonb_build_object('proximo', h.inicio) j, h.inicio i
          from v cross join lateral (select g.inicio from mercado_vagas((v.a).id, today_br(), 7) g limit 1) h
         where (v.a).tipo = 'hora' order by h.inicio limit 4) x), '[]'),
    'novidades', coalesce((select jsonb_agg(x.j order by x.d desc) from (select mercado_cartao(v.a, v.b) j, (v.a).publicado_em d from v order by (v.a).publicado_em desc limit 4) x), '[]'),
    'bancas', coalesce((select jsonb_agg(x.j order by x.o desc) from (
        select jsonb_build_object('slug', b.slug, 'nome', b.nome, 'oficio', b.oficio, 'cidade', b.cidade, 'uf', b.uf, 'foto', b.foto, 'retrato', b.retrato,
                 'nota', b.nota, 'avaliacoes', b.avaliacoes) j, b.vendas * 2 + b.avaliacoes + extract(epoch from b.aprovada_em) / 1e9 o
          from bancas b where exists (select 1 from v where (v.b).id = b.id) order by 2 desc limit 12) x), '[]'));
$$;

/**
 * Busca e filtros. p: {q, categoria, tipo, max, nota, ordem, pagina}. Cada palavra precisa aparecer no
 * anúncio (título, categoria e palavras próximas, banca); achar no título conta mais.
 */
create function mercado_buscar(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_termo text := left(trim(regexp_replace(mercado_sem(p ->> 'q'), '\s+', ' ', 'g')), 60);
  cat     text := nullif(p ->> 'categoria', '');
  v_tipo  text := nullif(p ->> 'tipo', '');
  maximo  numeric := case when p ->> 'max' ~ '^\d{1,6}$' then (p ->> 'max')::numeric end;
  minima  numeric := case when p ->> 'nota' ~ '^\d(\.\d)?$' then (p ->> 'nota')::numeric end;
  ordem   text := coalesce(p ->> 'ordem', 'recomendados');
  pagina  int := case when p ->> 'pagina' ~ '^\d{1,3}$' then greatest(1, (p ->> 'pagina')::int) else 1 end;
  palavras text[];
  achados uuid[];
  n int;
  itens jsonb;
begin
  -- "de", "para" e outras palavras curtas não filtram; o plural cai ("signos" acha "signo").
  palavras := array(select regexp_replace(w, 's$', '') from regexp_split_to_table(regexp_replace(v_termo, '[^a-z0-9 ]', ' ', 'g'), ' +') w
                     where length(w) > 2 and w not in ('para', 'com', 'por', 'uma', 'dos', 'das', 'que', 'meu', 'minha', 'online', 'preciso', 'quero'));
  select array_agg(x.id order by x.o1 desc nulls last, x.o2 desc nulls last, x.id), count(*) into achados, n from (
    select a.id,
      case ordem when 'menor' then -a.preco when 'maior' then a.preco when 'nota' then coalesce(a.nota, 0)
        when 'novos' then extract(epoch from a.publicado_em)
        else (select count(*) from unnest(palavras) w where mercado_sem(a.titulo) like '%' || w || '%') end as o1,
      case when ordem = 'nota' then a.avaliacoes else a.pontos end as o2
      from anuncios a join bancas b on b.id = a.banca_id
     where mercado_visivel(a, b)
       and (cat is null or a.categoria = cat) and (v_tipo is null or a.tipo = v_tipo)
       and (maximo is null or a.preco <= maximo) and (minima is null or a.nota >= minima)
       and not exists (select 1 from unnest(palavras) w where a.busca not like '%' || w || '%')) x;
  n := coalesce(n, 0);
  select jsonb_agg(mercado_cartao(a, b) order by u.o) into itens
    from unnest(achados[(pagina - 1) * 24 + 1 : pagina * 24]) with ordinality u(id, o) join anuncios a on a.id = u.id join bancas b on b.id = a.banca_id;
  -- A página montada no servidor para o Google pede {"mudo": true}: não conta como visita.
  if p ->> 'mudo' is not null then null;
  elsif length(v_termo) >= 2 and pagina = 1 and not mercado_contato(v_termo) then
    insert into mercado_buscas (dia, termo, vezes, achou) values (today_br(), v_termo, 1, n)
    on conflict (dia, termo) do update set vezes = mercado_buscas.vezes + 1, achou = excluded.achou;
  end if;
  if itens is not null and p ->> 'mudo' is null then
    insert into mercado_dias (dia, anuncio_id, apareceu)
    select today_br(), x, 1 from unnest(achados[(pagina - 1) * 24 + 1 : pagina * 24]) x order by x
    on conflict (dia, anuncio_id) do update set apareceu = mercado_dias.apareceu + 1;
  end if;
  return jsonb_build_object('total', n, 'pagina', pagina, 'paginas', ceil(n / 24.0), 'itens', coalesce(itens, '[]'),
    'categoria', (select to_jsonb(c) - 'termos' - 'ordem' || jsonb_build_object(
        'menor', (select min(a.preco) from anuncios a join bancas b on b.id = a.banca_id where a.categoria = c.slug and mercado_visivel(a, b)),
        'maior', (select max(a.preco) from anuncios a join bancas b on b.id = a.banca_id where a.categoria = c.slug and mercado_visivel(a, b)))
      from mercado_categorias c where c.slug = cat));
end;
$$;

create function mercado_opinioes(p_anuncio uuid, p_banca uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.j), '[]') from (
    select jsonb_build_object('nome', v.nome, 'nota', v.nota, 'texto', v.texto, 'em', v.criada_em, 'resposta', v.resposta,
             'anuncio', a.titulo, 'anuncio_slug', case when a.status = 'no_ar' then a.slug end) j
      from mercado_avaliacoes v left join anuncios a on a.id = v.anuncio_id
     where not v.oculta and (v.anuncio_id = p_anuncio or (p_anuncio is null and v.banca_id = p_banca))
     order by (v.texto <> '') desc, v.criada_em desc limit 30) x;
$$;

/** A página de um anúncio. Fora do ar devolve {encerrado, categoria}, para a página levar a pessoa à categoria. */
create function mercado_anuncio(p_slug text) returns jsonb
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
    'estoque', a.estoque, 'vendas', a.vendas, 'previa', not mercado_visivel(a, b), 'minha', dono,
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

create function mercado_horarios(p_slug text, p_de date default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('dia', x.dia, 'horas', x.horas) order by x.dia), '[]') from (
    select v.dia, jsonb_agg(jsonb_build_object('inicio', v.inicio, 'restam', v.restam) order by v.inicio) horas
      from anuncios a join bancas b on b.id = a.banca_id
      cross join lateral mercado_vagas(a.id, greatest(coalesce(p_de, today_br()), today_br()), case when a.datas = '{}' then 45 else 400 end) v
     where a.slug = p_slug and mercado_visivel(a, b) group by v.dia order by v.dia limit 20) x;
$$;

/** A página da banca. */
create function mercado_banca(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('slug', b.slug, 'nome', b.nome, 'oficio', b.oficio, 'cidade', b.cidade, 'uf', b.uf, 'bio', b.bio, 'destaques', b.destaques,
    'foto', b.foto, 'retrato', b.retrato, 'foto_capa', b.foto_capa, 'capa', b.capa, 'nota', b.nota, 'avaliacoes', b.avaliacoes, 'vendas', b.vendas, 'no_prazo', b.no_prazo, 'responde_min', b.responde_min,
    'desde', b.aprovada_em, 'documento', (select tipo_documento from bancas_privado where banca_id = b.id),
    'ausente_ate', case when b.pausada_ate >= today_br() then b.pausada_ate end,
    'previa', b.status <> 'no_ar',
    'anuncios', coalesce((select jsonb_agg(mercado_cartao(a, b) order by a.pontos desc) from anuncios a where a.banca_id = b.id and a.status = 'no_ar'), '[]'),
    'opinioes', mercado_opinioes(null, b.id))
    from bancas b
   where b.slug = p_slug and b.dono is not null and (b.status = 'no_ar' or b.dono = auth.uid() or (b.status <> 'rascunho' and has_role(array['mercado'])));
$$;

/** Quem é o vendedor (Decreto 7.962/2013): o nome e o documento aparecem a pedido; o endereço completo, para quem comprou. */
create function mercado_vendedor(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nome', v.nome_legal, 'tipo', v.tipo_documento,
      'documento', case v.tipo_documento when 'cpf' then '***.' || substr(v.documento, 4, 3) || '.' || substr(v.documento, 7, 3) || '-**'
        else substr(v.documento, 1, 2) || '.' || substr(v.documento, 3, 3) || '.' || substr(v.documento, 6, 3) || '/' || substr(v.documento, 9, 4) || '-' || substr(v.documento, 13, 2) end,
      'cidade', v.endereco ->> 'cidade', 'uf', v.endereco ->> 'uf',
      'endereco', case when v.tipo_documento = 'cnpj' then concat_ws(', ', v.endereco ->> 'rua', v.endereco ->> 'numero', nullif(v.endereco ->> 'complemento', ''), v.endereco ->> 'bairro') end)
    from bancas b join bancas_privado v on v.banca_id = b.id where b.slug = p_slug and b.status in ('no_ar', 'pausada');
$$;

/** Conta visitas e passos, sem saber quem é. A visita da própria banca e da equipe não conta. */
create function mercado_registrar(p_evento text, p_slug text, p_termo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  a record;
  t text := left(trim(regexp_replace(mercado_sem(p_termo), '\s+', ' ', 'g')), 60);
begin
  if p_evento not in ('abriu', 'escolheu') then return; end if;
  select an.id, b.dono into a from anuncios an join bancas b on b.id = an.banca_id where an.slug = p_slug and an.status = 'no_ar';
  if a.id is null or a.dono = auth.uid() or is_staff() then return; end if;
  insert into mercado_dias (dia, anuncio_id, abriu, escolheu)
  values (today_br(), a.id, (p_evento = 'abriu')::int, (p_evento = 'escolheu')::int)
  on conflict (dia, anuncio_id) do update set abriu = mercado_dias.abriu + excluded.abriu, escolheu = mercado_dias.escolheu + excluded.escolheu;
  if p_evento = 'abriu' and length(t) >= 2 and not mercado_contato(t) then
    insert into mercado_termos (dia, anuncio_id, termo, vezes) values (today_br(), a.id, t, 1)
    on conflict (dia, anuncio_id, termo) do update set vezes = mercado_termos.vezes + 1;
  end if;
end;
$$;

create function mercado_email_ok(p text) returns boolean language sql immutable as $$
  select coalesce(p, '') ~* '^[^@\s]{1,64}@[^@\s]+\.[a-z]{2,}$' and length(p) <= 160;
$$;

/** Pergunta antes de comprar. Aparece no anúncio, sem nome, quando a banca responde. */
create function mercado_perguntar(p_slug text, p_texto text, p_email text default null) returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  a record;
  quem text := lower(coalesce((select email::text from auth.users where id = auth.uid()), trim(p_email)));
  t text := trim(coalesce(p_texto, ''));
begin
  if not mercado_email_ok(quem) then raise exception 'Escreva o seu e-mail: a resposta chega por ele.' using errcode = '22023'; end if;
  if length(t) < 5 then raise exception 'Escreva a sua pergunta.' using errcode = '22023'; end if;
  if mercado_contato(t) then raise exception 'Tire telefone, e-mail e links da pergunta. A conversa acontece aqui dentro.' using errcode = '22023'; end if;
  select an.id, an.banca_id, an.titulo into a from anuncios an join bancas b on b.id = an.banca_id where an.slug = p_slug and mercado_visivel(an, b);
  if a.id is null then raise exception 'Este anúncio saiu do ar.' using errcode = '22023'; end if;
  if (select count(*) from anuncio_perguntas where lower(email) = quem and criada_em > now() - interval '1 day') >= 8
     or (select count(*) from anuncio_perguntas where anuncio_id = a.id and resposta is null and criada_em > now() - interval '1 day') >= 40 then
    raise exception 'Muitas perguntas hoje. Tente de novo amanhã.' using errcode = '54000';
  end if;
  insert into anuncio_perguntas (anuncio_id, profile_id, email, texto) values (a.id, auth.uid(), quem, left(t, 600));
  perform mercado_email_banca(a.banca_id, 'Uma pergunta sobre ' || a.titulo, '“' || left(t, 600) || E'”\n\nResponda pelo painel da sua banca. A resposta aparece no anúncio e vai por e-mail para quem perguntou.', 'pergunta');
end;
$$;

create function mercado_denunciar(p_slug text, p_motivo text, p_texto text default '', p_email text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a anuncios;
begin
  select * into a from anuncios where slug = p_slug and status in ('no_ar', 'pausado');
  if a.id is null then return; end if;
  if (select count(*) from mercado_denuncias where anuncio_id = a.id and criada_em > now() - interval '1 day') >= 30 then return; end if;
  insert into mercado_denuncias (anuncio_id, motivo, texto, email)
  values (a.id, p_motivo, left(coalesce(p_texto, ''), 1500), case when mercado_email_ok(p_email) then lower(p_email) end);
  perform mercado_email_equipe('Denúncia no Mercado: ' || a.titulo, 'Alguém denunciou este anúncio. Confira no painel.', 'denuncia');
end;
$$;

/** Endereços para o mapa do site. */
create function mercado_mapa() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    -- Categoria vazia não entra: uma página sem nada para comprar atrapalha mais do que ajuda no Google.
    'categorias', coalesce((select jsonb_agg(jsonb_build_object('slug', x.categoria, 'em', x.em)) from (select a.categoria, max(a.atualizado_em) em from anuncios a join bancas b on b.id = a.banca_id where mercado_visivel(a, b) group by 1) x), '[]'),
    'cursos', coalesce((select jsonb_agg(jsonb_build_object('slug', slug, 'em', updated_at)) from cursos where status = 'publicado'), '[]'),
    'anuncios', coalesce((select jsonb_agg(jsonb_build_object('slug', a.slug, 'em', a.atualizado_em, 'foto', a.fotos[1])) from anuncios a join bancas b on b.id = a.banca_id where mercado_visivel(a, b)), '[]'),
    'bancas', coalesce((select jsonb_agg(jsonb_build_object('slug', b.slug, 'em', b.aprovada_em)) from bancas b where b.status = 'no_ar' and b.dono is not null
      and exists (select 1 from anuncios a where a.banca_id = b.id and a.status = 'no_ar')), '[]'));
$$;

-- =====================================================================
-- 3. A compra (só o servidor abre e confirma; o preço vem daqui)
-- =====================================================================

/**
 * Abre um pedido e segura o horário ou a peça por 30 minutos.
 * p: {anuncio, quantidade, inicio, nome, email, whatsapp, endereco, respostas, recado, metodo, comprador}
 */
create function mercado_iniciar_pedido(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a anuncios;
  b bancas;
  k pedidos;
  qtd int := case when p ->> 'quantidade' ~ '^\d{1,2}$' then (p ->> 'quantidade')::int else 1 end;
  ini timestamptz;
  item numeric;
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
  item := a.preco * qtd;
  insert into pedidos (anuncio_id, banca_id, comprador, nome, email, whatsapp, tipo, titulo, quantidade, preco, frete, total, comissao, parte_banca,
                       metodo, inicio, fim, sala_url, endereco, respostas, recado)
  values (a.id, b.id, quem, left(trim(p ->> 'nome'), 120), v_email, nullif(p ->> 'whatsapp', ''), a.tipo, a.titulo, qtd, a.preco,
          case when a.tipo = 'produto' then a.frete else 0 end,
          item + case when a.tipo = 'produto' then a.frete else 0 end,
          round(item * mercado_comissao(), 2),
          item - round(item * mercado_comissao(), 2) + case when a.tipo = 'produto' then a.frete else 0 end,
          p ->> 'metodo', ini, ini + make_interval(mins => a.duracao_min), case when a.tipo = 'hora' then b.sala_url end,
          case when a.tipo = 'produto' then p -> 'endereco' end, nullif(left(trim(p ->> 'respostas'), 1000), ''), nullif(left(trim(p ->> 'recado'), 1000), ''))
  returning * into k;
  return jsonb_build_object('id', k.id, 'codigo', k.codigo, 'numero', k.numero, 'total', k.total, 'titulo', k.titulo, 'banca', b.nome);
end;
$$;

create function mercado_cobranca(p_id uuid, p_cliente text, p_pagamento text, p_fatura text) returns void
language sql security definer set search_path = public as $$
  update pedidos set asaas_customer_id = p_cliente, asaas_payment_id = p_pagamento, fatura_url = p_fatura where id = p_id;
$$;

/** A cobrança não abriu: solta a reserva. */
create function mercado_desistir(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update pedidos set status = 'cancelado', motivo = 'A cobrança não abriu.' where id = p_id and status = 'aguardando';
$$;

create function pedido_sistema(p_id uuid, p_texto text) returns void
language sql security definer set search_path = public as $$
  insert into pedido_mensagens (pedido_id, autor, texto) values (p_id, 'sistema', p_texto);
$$;

/**
 * O Asaas confirmou o pagamento. Devolve {acao}: 'ok', 'nada' (já estava) ou 'estornar' (pagou depois de a
 * reserva vencer e o horário ou a peça já é de outra pessoa: o servidor devolve o valor). Idempotente.
 */
create function mercado_confirmar(p_id uuid, p_pagamento text, p_liquido numeric, p_credito date) returns jsonb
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
         prazo_em = case when k.tipo in ('mensagem', 'produto') then now() + make_interval(days => greatest(1, coalesce(a.prazo_dias, 3))) end,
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

/** Conclui o pedido e lança a parte da banca, disponível quando o Asaas credita. Idempotente. */
create function mercado_concluir(p_id uuid, p_por text) returns void
language plpgsql security definer set search_path = public as $$
declare
  k pedidos;
  parte numeric;
begin
  select * into k from pedidos where id = p_id for update;
  if k.id is null or k.status not in ('pago', 'enviado', 'entregue', 'problema') then return; end if;
  if k.status = 'problema' and p_por <> 'equipe' then return; end if;
  update pedidos set status = 'concluido', concluido_em = now(), entregue_em = coalesce(entregue_em, now()), conclui_em = null where id = p_id;
  -- Devolução em parte decidida pela equipe: os dois lados perdem na mesma proporção.
  parte := round(k.parte_banca * (k.total - k.devolvido) / k.total, 2);
  if parte > 0 then
    insert into banca_lancamentos (banca_id, pedido_id, tipo, valor, disponivel_em, nota)
    values (k.banca_id, k.id, 'venda', parte, greatest(today_br(), coalesce(k.credito_em, today_br())), 'Pedido nº ' || k.numero)
    on conflict do nothing;
  end if;
  perform pedido_sistema(k.id, case p_por when 'comprador' then 'Recebimento confirmado. O valor foi liberado para a banca.'
    when 'equipe' then 'A equipe concluiu o pedido e liberou o valor para a banca.' else 'Pedido concluído pelo prazo. O valor foi liberado para a banca.' end);
  if p_por <> 'comprador' then
    perform mercado_email_comprador(k, 'Como foi? ' || k.titulo, E'O seu pedido foi concluído. Conte como foi: a sua avaliação ajuda quem vem depois e quem trabalha bem.', 'avalie');
  end if;
  perform mercado_email_banca(k.banca_id, 'Pedido nº ' || k.numero || ' concluído',
    format('%s entrou no seu saldo%s.', mercado_reais(parte), case when k.credito_em > today_br() then ' e fica disponível em ' || to_char(k.credito_em, 'DD/MM/YYYY') || ', quando o cartão é creditado' else '' end), 'concluido');
end;
$$;

/** O valor voltou para quem comprou: tudo (p_valor null) ou parte. Idempotente para a devolução total. */
create function mercado_devolvido(p_id uuid, p_valor numeric, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare
  k pedidos;
  v_lancado numeric;
  total_dev numeric;
begin
  select * into k from pedidos where id = p_id for update;
  if k.id is null or k.status in ('devolvido', 'aguardando') then return; end if;
  p_valor := least(coalesce(p_valor, k.total), k.total - k.devolvido);
  if p_valor <= 0 then return; end if;
  total_dev := k.devolvido + p_valor;
  p_motivo := coalesce(p_motivo, k.motivo);
  update pedidos set devolvido = total_dev, devolvido_em = now(), devolvendo_em = null, motivo = p_motivo,
         status = case when total_dev >= k.total then 'devolvido' else status end where id = p_id;
  select valor into v_lancado from banca_lancamentos where pedido_id = p_id and tipo = 'venda';
  if v_lancado > 0 and total_dev >= k.total then
    insert into banca_lancamentos (banca_id, pedido_id, tipo, valor, nota)
    values (k.banca_id, p_id, 'devolucao', -v_lancado, 'Devolução do pedido nº ' || k.numero) on conflict do nothing;
  end if;
  if total_dev >= k.total and k.tipo = 'produto' and k.status = 'pago' then
    update anuncios set estoque = estoque + k.quantidade where id = k.anuncio_id;
  end if;
  perform pedido_sistema(p_id, format('Devolvemos %s a quem comprou.', mercado_reais(p_valor)) || coalesce(' ' || p_motivo, ''));
  perform mercado_email_comprador(k, 'Devolução do pedido nº ' || k.numero,
    format('Devolvemos %s pelo mesmo meio do pagamento.', mercado_reais(p_valor)) || coalesce(' ' || p_motivo, '')
    || case k.metodo when 'pix' then ' No Pix, o valor costuma chegar no mesmo dia.' else ' No cartão, a devolução aparece na fatura em até 10 dias úteis.' end, 'devolucao');
  if k.pago_em is not null then
    perform mercado_email_banca(k.banca_id, 'Pedido nº ' || k.numero || ': valor devolvido', format('%s voltaram para quem comprou.', mercado_reais(p_valor)) || coalesce(' ' || p_motivo, ''), 'devolucao');
  end if;
end;
$$;

-- =====================================================================
-- 4. A página do pedido (quem comprou, pelo código)
-- =====================================================================

create function pedido_pode_cancelar(k pedidos) returns boolean
language sql stable as $$
  select (k.status = 'pago' and ((k.tipo = 'hora' and k.inicio > now() + interval '24 hours')
            or (k.tipo in ('mensagem', 'produto') and (k.pago_em > now() - interval '7 days' or k.prazo_em < now()))))
      or (k.tipo = 'arquivo' and k.status = 'entregue' and k.baixado_em is null and k.pago_em > now() - interval '7 days');
$$;

create function pedido_conversa(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'autor', m.autor, 'texto', m.texto, 'arquivo', m.arquivo is not null, 'nome', m.arquivo_nome,
    'entrega', m.entrega, 'em', m.em) order by m.id), '[]') from pedido_mensagens m where m.pedido_id = p_id;
$$;

create function pedido_ver(p_codigo text) returns jsonb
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
    'tipo', k.tipo, 'titulo', k.titulo, 'quantidade', k.quantidade, 'preco', k.preco, 'frete', k.frete, 'total', k.total, 'metodo', k.metodo,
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

/** Avisa o outro lado de uma mensagem nova, sem mandar um e-mail por linha. */
create function pedido_avisar(k pedidos, p_para text, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_para = 'banca' and (k.aviso_banca is null or k.aviso_banca < now() - interval '30 minutes' or k.lido_banca > k.aviso_banca) then
    update pedidos set aviso_banca = now() where id = k.id;
    perform mercado_email_banca(k.banca_id, 'Mensagem no pedido nº ' || k.numero, split_part(k.nome, ' ', 1) || ' escreveu: “' || left(p_texto, 500) || '”', 'mensagem');
  elsif p_para = 'comprador' and (k.aviso_comprador is null or k.aviso_comprador < now() - interval '30 minutes' or k.lido_comprador > k.aviso_comprador) then
    update pedidos set aviso_comprador = now() where id = k.id;
    perform mercado_email_comprador(k, 'Mensagem no pedido nº ' || k.numero, 'Sobre ' || k.titulo || ': “' || left(p_texto, 500) || '”', 'mensagem');
  end if;
end;
$$;

create function pedido_do_codigo(p_codigo text) returns pedidos
language plpgsql security definer set search_path = public as $$
declare k pedidos;
begin
  select * into k from pedidos where codigo = p_codigo and length(p_codigo) = 64 for update;
  if k.id is null then raise exception 'Pedido não encontrado.' using errcode = '22023'; end if;
  return k;
end;
$$;

create function pedido_escrever(p_codigo text, p_texto text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k pedidos := pedido_do_codigo(p_codigo);
  t text := left(trim(coalesce(p_texto, '')), 4000);
begin
  if t = '' then raise exception 'Escreva a mensagem.' using errcode = '22023'; end if;
  if k.pago_em is null then raise exception 'A conversa abre quando o pagamento é confirmado.' using errcode = '22023'; end if;
  if (select count(*) from pedido_mensagens where pedido_id = k.id and autor = 'comprador' and em > now() - interval '1 hour') >= 40 then
    raise exception 'Muitas mensagens seguidas. Espere um pouco.' using errcode = '54000'; end if;
  insert into pedido_mensagens (pedido_id, autor, texto) values (k.id, 'comprador', t);
  perform pedido_avisar(k, 'banca', t);
  return pedido_conversa(k.id);
end;
$$;

create function pedido_responder_dados(p_codigo text, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare k pedidos := pedido_do_codigo(p_codigo);
begin
  if k.status not in ('pago', 'enviado', 'entregue') then raise exception 'Este pedido já foi encerrado.' using errcode = '22023'; end if;
  update pedidos set respostas = nullif(left(trim(p_texto), 1000), '') where id = k.id;
  perform pedido_avisar(k, 'banca', 'As informações do pedido foram atualizadas.');
end;
$$;

create function pedido_confirmar(p_codigo text) returns void
language plpgsql security definer set search_path = public as $$
declare k pedidos := pedido_do_codigo(p_codigo);
begin
  if k.status = 'concluido' then return; end if;
  if not ((k.status in ('pago', 'entregue') and k.tipo = 'hora' and k.fim < now()) or (k.status in ('enviado', 'entregue') and k.tipo <> 'hora')) then
    raise exception 'Você confirma depois de receber.' using errcode = '22023'; end if;
  perform mercado_concluir(k.id, 'comprador');
end;
$$;

create function pedido_avaliar(p_codigo text, p_nota int, p_texto text default '') returns void
language plpgsql security definer set search_path = public as $$
declare k pedidos := pedido_do_codigo(p_codigo);
begin
  if k.status <> 'concluido' then raise exception 'A avaliação abre quando o pedido é concluído.' using errcode = '22023'; end if;
  if p_nota is null or p_nota not between 1 and 5 then raise exception 'Escolha de 1 a 5 estrelas.' using errcode = '22023'; end if;
  if mercado_contato(p_texto) then raise exception 'Tire telefone, e-mail e links da avaliação.' using errcode = '22023'; end if;
  insert into mercado_avaliacoes (pedido_id, anuncio_id, banca_id, nome, nota, texto)
  values (k.id, k.anuncio_id, k.banca_id, initcap(split_part(trim(k.nome), ' ', 1)), p_nota, left(trim(coalesce(p_texto, '')), 1500))
  on conflict (pedido_id) do nothing;
  perform mercado_pontuar(k.anuncio_id, k.banca_id);
  perform mercado_email_banca(k.banca_id, 'Nova avaliação: ' || p_nota || ' de 5', format('Sobre %s.', k.titulo) || coalesce(E'\n\n“' || nullif(left(trim(p_texto), 800), '') || '”', '') || E'\n\nVocê pode responder uma vez, e a resposta aparece no anúncio.', 'avaliacao');
end;
$$;

/** Abre um problema: o valor continua guardado; a banca tem 2 dias para responder e a equipe decide em até 3. */
create function pedido_problema(p_codigo text, p_motivo text, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare k pedidos := pedido_do_codigo(p_codigo);
begin
  if k.status not in ('pago', 'enviado', 'entregue') then raise exception 'Este pedido já foi encerrado.' using errcode = '22023'; end if;
  if p_motivo not in ('nao_chegou', 'diferente', 'nao_aconteceu', 'desisti', 'comportamento', 'outro') then raise exception 'Escolha o que aconteceu.' using errcode = '22023'; end if;
  if length(trim(coalesce(p_texto, ''))) < 10 then raise exception 'Conte o que aconteceu em uma ou duas frases.' using errcode = '22023'; end if;
  update pedidos set status = 'problema', conclui_em = null,
         problema = jsonb_build_object('motivo', p_motivo, 'texto', left(trim(p_texto), 2000), 'em', now(), 'antes', k.status, 'prazo_banca', now() + interval '2 days', 'prazo', now() + interval '5 days')
   where id = k.id;
  insert into pedido_mensagens (pedido_id, autor, texto) values (k.id, 'comprador', left(trim(p_texto), 2000));
  perform pedido_sistema(k.id, 'Problema aberto. O valor continua guardado. A banca tem 2 dias para responder e a equipe da Ágora decide em até 3 dias depois disso.');
  perform mercado_email_banca(k.banca_id, 'Problema no pedido nº ' || k.numero, E'Quem comprou contou:\n\n“' || left(trim(p_texto), 1000) || E'”\n\nResponda em até 2 dias pela conversa do pedido. A equipe da Ágora lê a conversa para decidir.', 'problema');
  perform mercado_email_equipe('Problema no pedido nº ' || k.numero, k.titulo || E'\n\n“' || left(trim(p_texto), 1000) || '”', 'problema-' || k.numero);
end;
$$;

create function pedido_remarcar(p_codigo text, p_inicio timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare
  k pedidos;
  dur interval;
begin
  perform 1 from bancas where id = (select banca_id from pedidos where codigo = p_codigo) for update;
  k := pedido_do_codigo(p_codigo);
  if k.tipo <> 'hora' or k.status <> 'pago' or k.inicio < now() + interval '24 hours' then
    raise exception 'Dá para remarcar até 24 horas antes. Agora, combine pela conversa.' using errcode = '22023'; end if;
  if not exists (select 1 from mercado_vagas(k.anuncio_id, (p_inicio at time zone 'America/Sao_Paulo')::date, 1) v where v.inicio = p_inicio) then
    raise exception 'Este horário acabou de ser reservado. Escolha outro.' using errcode = '23P01'; end if;
  dur := k.fim - k.inicio;
  update pedidos set inicio = p_inicio, fim = p_inicio + dur, conclui_em = p_inicio + dur + interval '7 days', lembrete_24h = false, lembrete_1h = false where id = k.id;
  perform pedido_sistema(k.id, 'Remarcado para ' || mercado_quando(p_inicio) || '.');
  perform mercado_email_banca(k.banca_id, 'Pedido nº ' || k.numero || ' remarcado', k.titulo || ' passou para ' || mercado_quando(p_inicio) || '.', 'remarcado');
end;
$$;

/** O que já sabemos de quem compra com conta: se tem cadastro no Asaas (aí o CPF não é pedido) e o último endereço de entrega. */
create function mercado_comprador() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'cadastro', exists (select 1 from members where profile_id = auth.uid() and coalesce(asaas_customer_id, '') <> '') or exists (select 1 from clientes_asaas where profile_id = auth.uid()),
    'endereco', (select k.endereco from pedidos k where k.comprador = auth.uid() and k.endereco is not null order by k.criado_em desc limit 1));
$$;

create function meus_pedidos() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('codigo', k.codigo, 'numero', k.numero, 'titulo', k.titulo, 'banca', b.nome, 'status', k.status, 'tipo', k.tipo,
      'total', k.total, 'inicio', k.inicio, 'criado_em', k.criado_em, 'foto', a.fotos[1], 'arte', (select arte from mercado_categorias where slug = a.categoria),
      'avaliado', exists (select 1 from mercado_avaliacoes v where v.pedido_id = k.id),
      'novas', (select count(*) from pedido_mensagens m where m.pedido_id = k.id and m.autor in ('banca', 'equipe') and m.em > coalesce(k.lido_comprador, k.criado_em))) order by k.criado_em desc), '[]')
    from pedidos k join bancas b on b.id = k.banca_id left join anuncios a on a.id = k.anuncio_id
   where k.comprador = auth.uid() and (k.pago_em is not null or (k.status = 'aguardando' and k.reserva_ate > now()));
$$;

/** Comprou sem conta e perdeu o e-mail: manda os links de novo. Não diz se o endereço tem pedidos. */
create function pedidos_reenviar(p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  corpo text;
begin
  if not mercado_email_ok(v_email) then raise exception 'Confira o e-mail.' using errcode = '22023'; end if;
  if exists (select 1 from email_outbox where kind = 'mercado:links' and lower(to_email) = v_email and created_at > now() - interval '30 minutes') then return; end if;
  select string_agg(format(E'Pedido nº %s: %s\n\nhttps://novaagora.org/pedido.html#t=%s', k.numero, k.titulo, k.codigo), E'\n\n' order by k.criado_em desc) into corpo
    from (select * from pedidos where lower(email) = v_email and pago_em > now() - interval '12 months' order by criado_em desc limit 10) k;
  if corpo is null then return; end if;
  perform mercado_email(v_email, null, 'Os seus pedidos no Mercado da Ágora', E'Aqui estão os links que você pediu. Cada um abre um pedido, com a conversa e a entrega.\n\n' || corpo, 'links');
end;
$$;

create function mercado_salvar(p_slug text, p_sim boolean) returns void
language plpgsql security definer set search_path = public as $$
declare alvo uuid := (select id from anuncios where slug = p_slug);
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if p_sim then insert into mercado_salvos (profile_id, anuncio_id) select auth.uid(), alvo where alvo is not null on conflict do nothing;
  else delete from mercado_salvos where profile_id = auth.uid() and anuncio_id = alvo; end if;
end;
$$;

create function mercado_meus_salvos() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(mercado_cartao(a, b) order by s.em desc), '[]') from mercado_salvos s join anuncios a on a.id = s.anuncio_id join bancas b on b.id = a.banca_id
   where s.profile_id = auth.uid() and mercado_visivel(a, b);
$$;
