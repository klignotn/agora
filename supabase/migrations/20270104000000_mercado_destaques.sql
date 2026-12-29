-- Os destaques no início do Mercado: a equipe escolhe os anúncios (e a foto de cada um) e eles passam num leque de
-- cartas no alto da página. Toda categoria com anúncio no ar tem ao menos um: quando a escolha da equipe sai do ar ou
-- esgota, entra o mais bem colocado da categoria, e categoria nova entra sozinha com o primeiro anúncio.

create table mercado_destaques (
  anuncio_id uuid primary key references anuncios on delete cascade,
  foto       text,                                  -- qual das fotos do anúncio; se ela sair de lá, vale a primeira
  ordem      int not null,
  criado_em  timestamptz not null default now()
);
alter table mercado_destaques enable row level security;
revoke all on mercado_destaques from anon, authenticated;

create function mercado_destacados() returns jsonb
language sql stable security definer set search_path = public as $$
  with v as (
    select a, b, d.foto, d.ordem from anuncios a join bancas b on b.id = a.banca_id left join mercado_destaques d on d.anuncio_id = a.id
     where mercado_visivel(a, b) and not (a.tipo = 'produto' and coalesce(a.estoque, 0) = 0)
  ), l as (
    select * from v where v.ordem is not null
    union all
    select * from (select distinct on ((v.a).categoria) * from v
      where (v.a).fotos[1] is not null and not exists (select 1 from v x where x.ordem is not null and (x.a).categoria = (v.a).categoria)
      order by (v.a).categoria, (v.a).pontos desc) s
  )
  select coalesce(jsonb_agg(mercado_cartao(l.a, l.b) || jsonb_build_object('resumo', (l.a).resumo,
      'foto', case when l.foto = any ((l.a).fotos) then l.foto else (l.a).fotos[1] end,
      'quem', jsonb_build_object('slug', (l.b).slug, 'nome', (l.b).nome, 'cidade', (l.b).cidade, 'uf', (l.b).uf, 'foto', (l.b).foto, 'retrato', (l.b).retrato, 'casa', (l.b).casa))
    order by l.ordem nulls last, c.ordem), '[]')
    from l join mercado_categorias c on c.slug = (l.a).categoria;
$$;

/** Põe um anúncio nos destaques do início, ou tira. */
create function staff_mercado_destacar(p_anuncio uuid, p_sim boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['mercado']);
  if not p_sim then delete from mercado_destaques where anuncio_id = p_anuncio; return; end if;
  if not exists (select 1 from anuncios where id = p_anuncio and status = 'no_ar' and fotos[1] is not null) then
    raise exception 'Só entra nos destaques anúncio no ar e com foto.' using errcode = '22023';
  end if;
  if (select count(*) from mercado_destaques d join anuncios a on a.id = d.anuncio_id where a.status = 'no_ar' and a.id <> p_anuncio) >= 12 then
    raise exception 'Já há 12 destaques. Tire um para pôr este.' using errcode = '22023';
  end if;
  insert into mercado_destaques (anuncio_id, ordem) select p_anuncio, coalesce(max(ordem), 0) + 1 from mercado_destaques on conflict do nothing;
end;
$$;
revoke execute on function mercado_destacados(), staff_mercado_destacar(uuid, boolean) from public, anon, authenticated;
grant execute on function staff_mercado_destacar(uuid, boolean) to authenticated;

do $$
declare
  x record;
  def text;
begin
  for x in select * from (values
    ('public.mercado_inicio()', '''total'', (select count(*) from v),', '''total'', (select count(*) from v), ''destaques'', mercado_destacados(),'),
    ('public.staff_mercado_banca(uuid)', 'to_jsonb(a) - ''busca'' - ''pontos''', 'to_jsonb(a) - ''busca'' - ''pontos'' || jsonb_build_object(''destaque'', exists (select 1 from mercado_destaques d where d.anuncio_id = a.id))')
  ) t (funcao, antes, depois) loop
    def := pg_get_functiondef(x.funcao::regprocedure);
    if position(x.antes in def) = 0 then raise exception '% mudou: não encontrei "%"', x.funcao, x.antes; end if;
    execute replace(def, x.antes, x.depois);
  end loop;
end;
$$;

-- A primeira escolha da equipe. O que não existir (num banco de teste, por exemplo) fica de fora.
insert into mercado_destaques (anuncio_id, foto, ordem)
select a.id, a.fotos[x.foto], x.ordem
  from (values (1, 'oraculo-com-direcionamento', 2), (2, 'harmonizacao-de-chakras-online', 1), (3, 'tarot-trabalho-do-ano', 2), (4, 'arvore-da-vida-2017', 2),
               (5, 'consulta-de-meia-hora-de-tarot-e-baralho-cigano', 2), (6, 'mapa-astral-completo-com-progressao-solar', 1), (7, 'oraculo-de-ossos-2', 1)) x (ordem, slug, foto)
  join anuncios a on a.slug = x.slug;
