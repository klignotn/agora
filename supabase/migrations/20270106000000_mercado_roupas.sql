-- Roupas no Mercado: a categoria nova e, em qualquer produto físico, tamanhos e cores com a quantidade de cada um.
-- O anúncio usa a mesma coluna `variantes` dos produtos da YouDraw; a diferença é que aqui quem vende conta as peças (qtd).
-- Documentação: docs/mercado.md, "Tamanhos e cores".

-- ---------- 1. A categoria ----------

do $$
declare n int;
begin
  if exists (select 1 from mercado_categorias where slug = 'roupas') then return; end if;
  select ordem + 1 into n from mercado_categorias where slug = 'arte-e-joias';
  update mercado_categorias set ordem = ordem + 1 where ordem >= n;
  insert into mercado_categorias (slug, nome, cor, arte, termos, titulo, resumo, texto, ordem) values
  ('roupas', 'Roupas e acessórios', '#84456A', 'veste', 'roupa roupas vestimenta vestimentas veste vestes camiseta camisa blusa moletom vestido saia calca tunica manto capa robe lenco bolsa acessorio acessorios moda vestir presente',
   'Roupas, vestes e acessórios esotéricos', 'Camisetas, vestidos, túnicas, mantos e acessórios de ateliês brasileiros, com tamanhos, cores e medidas de cada peça.',
   '[{"t":"Como escolher o tamanho?","p":"Compare as medidas do anúncio com as de uma peça sua, esticada na mesa. O G de um ateliê pode ser o M de outro. Na dúvida, pergunte antes de comprar."},{"t":"E se não servir?","p":"Você pode desistir em até 7 dias depois de receber e ter o valor de volta. Guarde a peça sem uso e com a embalagem."},{"t":"A cor é igual à da foto?","p":"Cada cor do anúncio pode ter a sua foto, mas a tela muda um pouco o tom. Se vier muito diferente, abra um problema na página do pedido."}]', n);
  update mercado_categorias set termos = replace(termos, ' roupa bolsa', '') where slug = 'arte-e-joias';
end;
$$;
-- As camisetas da Ágora mudam de categoria. O segundo refaz o texto da busca de quem ficou, sem "roupa".
update anuncios set categoria = 'roupas' where youdraw is not null and categoria = 'arte-e-joias';
update anuncios set categoria = categoria where categoria = 'arte-e-joias';

-- ---------- 2. Tamanhos, cores e medidas ----------

alter table anuncios drop constraint anuncios_youdraw,
  add constraint anuncios_youdraw check ((youdraw is null or variantes is not null) and (variantes is null or tipo = 'produto')
    and (youdraw is not null or variantes is null or not jsonb_path_exists(variantes, '$[*] ? (!exists(@.qtd))'))), -- quem não é da YouDraw conta as peças
  add column medidas jsonb;                           -- [{tamanho, largura, comprimento, cintura, quadril}], em centímetros
alter table pedidos add column variante text;         -- o sku da peça comprada, para o estoque (na YouDraw, está em youdraw_pedidos)

/** O que quem vende escreveu, conferido: [{cor, hex, tamanho, qtd, foto}]. O sku sai do nome: a mesma cor e o mesmo tamanho têm sempre o mesmo. */
create function anuncio_opcoes(p jsonb) returns jsonb
language plpgsql stable set search_path = public as $$
declare
  x jsonb;
  v_cor text;
  v_tam text;
  v_sku text;
  r jsonb := '[]';
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) = 0 then return null; end if;
  if jsonb_array_length(p) > 120 then raise exception 'São muitas combinações. Divida em dois anúncios.' using errcode = '22023'; end if;
  for x in select * from jsonb_array_elements(p) loop
    v_cor := nullif(trim(regexp_replace(coalesce(x ->> 'cor', ''), '\s+', ' ', 'g')), '');
    v_tam := nullif(trim(regexp_replace(coalesce(x ->> 'tamanho', ''), '\s+', ' ', 'g')), '');
    if v_cor is null and v_tam is null then raise exception 'Escolha pelo menos um tamanho ou uma cor.' using errcode = '22023'; end if;
    if length(v_cor) > 24 or length(v_tam) > 16 then raise exception 'O nome da cor vai até 24 letras, e o do tamanho, até 16.' using errcode = '22023'; end if;
    if mercado_contato(concat_ws(' ', v_cor, v_tam)) then raise exception 'Tire telefone, e-mail, links e redes sociais das cores e dos tamanhos.' using errcode = '22023'; end if;
    if coalesce(x ->> 'qtd', '') !~ '^\d{1,4}$' then raise exception 'Confira quantas peças há de cada tamanho.' using errcode = '22023'; end if;
    v_sku := 'op-' || left(md5(lower(coalesce(v_cor, '') || '|' || coalesce(v_tam, ''))), 12);
    if r @> jsonb_build_array(jsonb_build_object('sku', v_sku)) then raise exception 'Há uma cor ou um tamanho repetido.' using errcode = '22023'; end if;
    r := r || jsonb_build_object('sku', v_sku, 'cor', v_cor, 'hex', case when x ->> 'hex' ~ '^#[0-9A-Fa-f]{6}$' then x ->> 'hex' end, 'tamanho', v_tam,
      'qtd', (x ->> 'qtd')::int, 'tem', (x ->> 'qtd')::int > 0, 'foto', left(x ->> 'foto', 200));
  end loop;
  return r;
end;
$$;

create function anuncio_medidas(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare
  x jsonb;
  k text;
  l jsonb;
  r jsonb := '[]';
begin
  if p is null or jsonb_typeof(p) <> 'array' then return null; end if;
  for x in select * from jsonb_array_elements(p) limit 30 loop
    if length(coalesce(x ->> 'tamanho', '')) not between 1 and 16 then continue; end if;
    l := jsonb_build_object('tamanho', x ->> 'tamanho');
    foreach k in array array['largura', 'comprimento', 'cintura', 'quadril'] loop
      if coalesce(x ->> k, '') = '' then continue; end if;
      if x ->> k !~ '^\d{1,3}(\.\d)?$' or (x ->> k)::numeric not between 1 and 300 then raise exception 'As medidas são em centímetros, de 1 a 300.' using errcode = '22023'; end if;
      l := l || jsonb_build_object(k, (x ->> k)::numeric);
    end loop;
    if l <> jsonb_build_object('tamanho', x ->> 'tamanho') then r := r || l; end if;
  end loop;
  return nullif(r, '[]');
end;
$$;

/** Na YouDraw, feito sob encomenda: não há estoque para contar nem pacote para medir. Nos outros, o estoque é a soma dos tamanhos. */
create or replace function anuncio_youdraw() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.youdraw is not null then
    new.estoque := case when exists (select 1 from jsonb_array_elements(new.variantes) v where (v ->> 'tem')::boolean) then 999 else 0 end;
    new.pacote := null;
    new.frete := 0;
  elsif new.variantes is not null then
    new.estoque := least(100000, (select sum((v ->> 'qtd')::int) from jsonb_array_elements(new.variantes) v));
  end if;
  return new;
end;
$$;

/** Tira (p_quantos negativo) ou devolve peças. Com tamanhos e cores, mexe só na que foi comprada; se ela saiu do anúncio, em nada. */
create function anuncio_mexer_estoque(p_anuncio uuid, p_variante text, p_quantos int) returns void
language sql security definer set search_path = public as $$
  update anuncios a set estoque = greatest(0, a.estoque + p_quantos),
         variantes = case when a.youdraw is not null or p_variante is null then a.variantes else (
           select jsonb_agg(case when v ->> 'sku' = p_variante then v || jsonb_build_object('qtd', greatest(0, (v ->> 'qtd')::int + p_quantos), 'tem', (v ->> 'qtd')::int + p_quantos > 0) else v end order by n)
             from jsonb_array_elements(a.variantes) with ordinality x(v, n)) end
   where a.id = p_anuncio and (p_variante is null or a.variantes is not null);
$$;
revoke execute on function anuncio_opcoes(jsonb), anuncio_medidas(jsonb), anuncio_mexer_estoque(uuid, text, int) from public, anon, authenticated;

-- ---------- 3. O que já existia passa a conhecer tamanhos e cores ----------

do $$
declare
  x record;
  def text;
begin
  for x in select * from (values
    -- A página: sem o custo, e a foto de uma cor só aparece depois que a equipe aprovou a foto. `encomenda`: feito pela YouDraw.
    (1, 'public.mercado_anuncio(text)', '(select jsonb_agg(v.x - ''custo'' order by v.n)', '(select jsonb_agg(case when a.youdraw is null and not coalesce(v.x ->> ''foto'' = any (a.fotos), false) then v.x - ''custo'' - ''foto'' else v.x - ''custo'' end order by v.n)'),
    (2, 'public.mercado_anuncio(text)', '''estoque'', a.estoque,', '''estoque'', a.estoque, ''encomenda'', a.youdraw is not null, ''medidas'', a.medidas,'),
    -- O formulário de quem vende. Valem na hora, como preço e estoque.
    (3, 'public.anuncio_salvar(uuid, jsonb)', 'estoque = case when v_tipo <> ''produto'' then null', 'variantes = case when v_tipo <> ''produto'' then null when youdraw is null and p ? ''variantes'' then anuncio_opcoes(p -> ''variantes'') else variantes end,
         medidas = case when v_tipo <> ''produto'' then null when p ? ''medidas'' then anuncio_medidas(p -> ''medidas'') else medidas end,
         estoque = case when v_tipo <> ''produto'' then null'),
    -- Trocar o tipo de um rascunho: o que é de um tipo só (tamanhos, estoque, duração) muda junto, senão a tabela recusa.
    (12, 'public.anuncio_salvar(uuid, jsonb)', 'update anuncios set tipo = v_tipo,', 'update anuncios set tipo = v_tipo, variantes = case when v_tipo = ''produto'' then variantes end,
           estoque = case when v_tipo = ''produto'' then coalesce(estoque, 0) end, duracao_min = case when v_tipo = ''hora'' then coalesce((p ->> ''duracao_min'')::int, duracao_min) end,'),
    (4, 'public.anuncio_falta(anuncios)', 'when a.tipo = ''produto'' and coalesce(a.estoque, 0) = 0', 'when a.tipo = ''produto'' and a.categoria = ''roupas'' and a.variantes is null then ''Diga os tamanhos e quantas peças há de cada um.''
    when a.tipo = ''produto'' and coalesce(a.estoque, 0) = 0'),
    -- A compra: conta só as peças daquela cor e daquele tamanho, que entram no nome do pedido.
    (5, 'public.mercado_iniciar_pedido(jsonb)', E'\n  v jsonb;', E'\n  v jsonb;\n  o jsonb;'),
    (6, 'public.mercado_iniciar_pedido(jsonb)', 'if a.youdraw is not null then', 'if a.youdraw is null and a.variantes is not null then
    o := youdraw_variante(a, p ->> ''sku'');
    if o is null then raise exception ''Esta cor ou este tamanho acabou. Escolha outro.'' using errcode = ''23P01''; end if;
    a.titulo := a.titulo || '' ('' || concat_ws('', '', o ->> ''cor'', o ->> ''tamanho'') || '')'';
    a.estoque := (o ->> ''qtd'')::int;
  end if;
  if a.youdraw is not null then'),
    (7, 'public.mercado_iniciar_pedido(jsonb)', 'where anuncio_id = a.id and status = ''aguardando'' and reserva_ate > now()', 'where anuncio_id = a.id and status = ''aguardando'' and reserva_ate > now() and (o is null or variante = o ->> ''sku'')'),
    (8, 'public.mercado_iniciar_pedido(jsonb)', 'returning * into k;', 'returning * into k;
  if o is not null then update pedidos set variante = o ->> ''sku'' where id = k.id returning * into k; end if;'),
    (9, 'public.mercado_confirmar(uuid, text, numeric, date)', 'conflito := a.id is null or a.estoque < k.quantidade;', 'conflito := a.id is null or a.estoque < k.quantidade
    or (k.variante is not null and coalesce((select (v ->> ''qtd'')::int from jsonb_array_elements(a.variantes) v where v ->> ''sku'' = k.variante), 0) < k.quantidade);'),
    (10, 'public.mercado_confirmar(uuid, text, numeric, date)', 'update anuncios set estoque = estoque - k.quantidade where id = k.anuncio_id;', 'perform anuncio_mexer_estoque(k.anuncio_id, k.variante, -k.quantidade);'),
    (11, 'public.mercado_devolvido(uuid, numeric, text)', 'update anuncios set estoque = estoque + k.quantidade where id = k.anuncio_id;', 'perform anuncio_mexer_estoque(k.anuncio_id, k.variante, k.quantidade);')
  ) t (n, funcao, antes, depois) order by n loop
    def := replace(pg_get_functiondef(x.funcao::regprocedure), chr(13), '');
    if (length(def) - length(replace(def, x.antes, ''))) / length(x.antes) <> 1 then raise exception '% mudou: esperava uma vez "%"', x.funcao, x.antes; end if;
    execute replace(def, x.antes, x.depois);
  end loop;
end;
$$;
