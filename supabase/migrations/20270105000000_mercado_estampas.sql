-- A mesma estampa em vários modelos (camiseta, moletom, baby look) é um cartão só nas listas do Mercado; dentro da
-- página, a pessoa escolhe o modelo. Cada modelo continua sendo um anúncio, com o seu preço, as suas cores e o seu
-- endereço: o que muda é só o que aparece nas listas. Vale para o que a YouDraw produz.

alter table anuncios add column estampa text,  -- o nome da arte, igual em todos os modelos dela
  add column modelo text,                      -- o nome curto deste modelo, na hora de escolher
  add constraint anuncios_estampa check ((estampa is null) = (modelo is null) and (estampa is null or youdraw is not null));

/** O anúncio que representa a estampa nas listas: o modelo mais barato que tem peça. Sem estampa, cada anúncio é o seu. */
create function mercado_capa(a anuncios) returns boolean
language sql stable set search_path = public as $$
  select a.estampa is null or a.id = (select o.id from anuncios o where o.banca_id = a.banca_id and o.estampa = a.estampa and o.status = 'no_ar' order by o.estoque = 0, o.preco, o.id limit 1);
$$;

/** O cartão nas listas. O que representa uma estampa leva o nome dela e quantos modelos há; o preço, que é o menor, vira "a partir de". */
create function mercado_vitrine(a anuncios, b bancas) returns jsonb
language sql stable set search_path = public as $$
  select mercado_cartao(a, b) || coalesce((select jsonb_build_object('titulo', a.estampa, 'de_modelos', count(*)) from anuncios o
      where a.estampa is not null and mercado_capa(a) and o.banca_id = a.banca_id and o.estampa = a.estampa and o.status = 'no_ar' having count(*) > 1), '{}');
$$;
revoke execute on function mercado_capa(anuncios), mercado_vitrine(anuncios, bancas) from public, anon, authenticated;

do $$
declare
  x record;
  def text;
begin
  for x in select * from (values
    -- As listas: um cartão por estampa.
    (1, 'public.mercado_inicio()', 'where mercado_visivel(a, b))', 'where mercado_visivel(a, b) and mercado_capa(a))'),
    (2, 'public.mercado_inicio()', 'mercado_cartao(v.a, v.b) j, (v.a).pontos p', 'mercado_vitrine(v.a, v.b) j, (v.a).pontos p'),
    (3, 'public.mercado_inicio()', 'mercado_cartao(v.a, v.b) j, (v.a).publicado_em d', 'mercado_vitrine(v.a, v.b) j, (v.a).publicado_em d'),
    (4, 'public.mercado_banca(text)', 'mercado_cartao(a, b) order by a.pontos desc) from anuncios a where a.banca_id = b.id and a.status = ''no_ar''', 'mercado_vitrine(a, b) order by a.pontos desc) from anuncios a where a.banca_id = b.id and a.status = ''no_ar'' and mercado_capa(a)'),
    (5, 'public.mercado_destacados()', 'mercado_cartao(l.a, l.b)', 'mercado_vitrine(l.a, l.b)'),
    -- A busca: entre os modelos que servem, o mais barato. Quem procura "moletom" cai direto no moletom.
    (6, 'public.mercado_buscar(jsonb)', 'from (
    select a.id,', 'from (
    select distinct on (coalesce(a.banca_id || a.estampa, a.id::text)) a.id,'),
    (7, 'public.mercado_buscar(jsonb)', 'a.busca not like ''%'' || w || ''%'')) x;', 'a.busca not like ''%'' || w || ''%'')
     order by coalesce(a.banca_id || a.estampa, a.id::text), coalesce(a.estoque = 0, false), a.preco, a.id) x;'),
    (8, 'public.mercado_buscar(jsonb)', 'jsonb_agg(mercado_cartao(a, b) order by u.o)', 'jsonb_agg(mercado_vitrine(a, b) order by u.o)'),
    -- A página: os modelos da estampa, e em "Veja também" só o que é outra coisa.
    (9, 'public.mercado_anuncio(text)', '''estoque'', a.estoque,', '''estoque'', a.estoque, ''modelo'', a.modelo, ''modelos'', (select jsonb_agg(jsonb_build_object(''slug'', o.slug, ''modelo'', o.modelo, ''preco'', o.preco, ''foto'', o.fotos[1], ''esgotado'', o.estoque = 0) order by o.preco, o.id)
        from anuncios o where a.estampa is not null and o.banca_id = a.banca_id and o.estampa = a.estampa and (o.status = ''no_ar'' or o.id = a.id)),'),
    (10, 'public.mercado_anuncio(text)', 'select mercado_cartao(o, ob) j', 'select mercado_vitrine(o, ob) j'),
    (11, 'public.mercado_anuncio(text)', 'where o.id <> a.id and mercado_visivel(o, ob)', 'where o.id <> a.id and mercado_visivel(o, ob) and mercado_capa(o) and (a.estampa is null or o.banca_id <> a.banca_id or o.estampa is distinct from a.estampa)'),
    -- Pôr à venda, ou mudar: a estampa e o modelo.
    (12, 'public.youdraw_vender(uuid, jsonb)', 'v_custo numeric;', 'v_custo numeric;
  v_estampa text := nullif(left(trim(p ->> ''estampa''), 40), '''');
  v_modelo text := nullif(left(trim(p ->> ''modelo''), 24), '''');'),
    (13, 'public.youdraw_vender(uuid, jsonb)', 'if mercado_contato(concat_ws('' '', v_titulo, v_texto)) then', 'if (v_estampa is null) <> (v_modelo is null) then raise exception ''Preencha a estampa e o modelo, ou deixe os dois em branco.'' using errcode = ''22023''; end if;
  -- "sigilo e templo" é a mesma estampa que "Sigilo e Templo".
  v_estampa := coalesce((select o.estampa from anuncios o where o.banca_id = b.id and o.youdraw <> p ->> ''produto'' and mercado_sem(o.estampa) = mercado_sem(v_estampa) limit 1), v_estampa);
  if exists (select 1 from anuncios o where o.banca_id = b.id and o.youdraw <> p ->> ''produto'' and o.status <> ''encerrado'' and o.estampa = v_estampa and mercado_sem(o.modelo) = mercado_sem(v_modelo)) then
    raise exception ''A estampa % já tem um modelo chamado %.'', v_estampa, v_modelo using errcode = ''22023''; end if;
  if mercado_contato(concat_ws('' '', v_titulo, v_texto, v_estampa, v_modelo)) then'),
    (14, 'public.youdraw_vender(uuid, jsonb)', 'set titulo = v_titulo,', 'set titulo = v_titulo, estampa = v_estampa, modelo = v_modelo,'),
    (15, 'public.staff_youdraw()', '''titulo'', titulo, ''descricao'', descricao,', '''titulo'', titulo, ''estampa'', estampa, ''modelo'', modelo, ''descricao'', descricao,')
  ) t (n, funcao, antes, depois) order by n loop
    -- O corpo guardado pode ter vindo com quebra de linha do Windows.
    def := replace(pg_get_functiondef(x.funcao::regprocedure), chr(13), '');
    if (length(def) - length(replace(def, x.antes, ''))) / length(x.antes) <> 1 then raise exception '% mudou: esperava uma vez "%"', x.funcao, x.antes; end if;
    execute replace(def, x.antes, x.depois);
  end loop;
end;
$$;
