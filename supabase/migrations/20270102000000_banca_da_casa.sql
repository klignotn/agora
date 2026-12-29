-- A banca da casa: o perfil da própria Ágora no Mercado (/banca/agora).
-- É a única que aparece sem anúncio, porque a página dela mostra o que a Ágora já oferece no site
-- (a escada, o Círculo, o presente). Quem cuida dela é o fundador, no mesmo painel das outras bancas.

alter table bancas add column casa boolean not null default false;
create unique index bancas_uma_casa on bancas (casa) where casa;

do $$
declare
  v_dono uuid;
  v_id uuid;
  v_slug text := 'agora';
  v_oficio text := 'Escola livre de filosofia, religiões e esoterismo';
  v_bio text := E'A Ágora lê a filosofia, as religiões e o esoterismo direto nas fontes. Nos vídeos, a investigação. Aqui, a caminhada: uma escada de oito graus, subida de lua cheia em lua cheia.\n\nTodo dia, uma leitura, uma prática e uma linha no diário. Toda quinta, às 21h, a reunião em que todos os graus conversam sobre uma leitura.';
  v_destaques text[] := array['Graus 0 e I gratuitos', 'Cancele quando quiser', 'Bolsas para quem não pode pagar'];
begin
  select profile_id into v_dono from staff_roles where role = 'fundador' order by granted_at limit 1;
  -- O fundador já tinha começado uma banca com o nome da Ágora: é essa que vira a da casa, com o que já foi escrito nela.
  select id into v_id from bancas where dono = v_dono and mercado_sem(nome) = 'agora' and status not in ('suspensa', 'encerrada');
  if exists (select 1 from bancas where slug = v_slug and id is distinct from v_id) then v_slug := mercado_endereco('Ágora casa', true); end if;
  if v_id is not null then
    update bancas set casa = true, slug = v_slug, status = 'no_ar', aprovada_em = coalesce(aprovada_em, now()), oficio = coalesce(nullif(oficio, ''), v_oficio),
           bio = case when length(bio) < 40 then v_bio else bio end, destaques = case when destaques = '{}' then v_destaques else destaques end where id = v_id;
  else
    -- Uma conta tem uma banca só. Se o fundador já tem outra, a da casa nasce sem dono, e a dele fica como está.
    insert into bancas (casa, dono, slug, nome, oficio, bio, destaques, categoria, retrato, capa, status, termos_versao, aprovada_em)
    values (true, case when not exists (select 1 from bancas where dono = v_dono) then v_dono end, v_slug, 'Ágora', v_oficio, v_bio, v_destaques,
            'aulas-e-cursos', 'livro', 'livro', 'no_ar', 'casa', now()); -- os termos do vendedor são com a própria Ágora: aqui não há aceite
  end if;
end;
$$;

/** Vender de verdade pede o endereço, o documento e a chave Pix de quem vende, também na banca da casa. */
create function casa_antes_de_vender() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'no_ar' and exists (select 1 from bancas where id = new.banca_id and casa) and not exists (select 1 from bancas_privado where banca_id = new.banca_id) then
    raise exception 'Antes do primeiro anúncio da Ágora, complete "Dados e Pix" no painel da banca.' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke execute on function casa_antes_de_vender() from public, anon, authenticated;
create trigger casa_antes_de_vender before insert or update of status on anuncios for each row execute function casa_antes_de_vender();

/** A página da banca. A da casa aparece mesmo sem anúncio e sem dono. */
create or replace function mercado_banca(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('slug', b.slug, 'nome', b.nome, 'oficio', b.oficio, 'cidade', b.cidade, 'uf', b.uf, 'bio', b.bio, 'destaques', b.destaques, 'casa', b.casa,
    'foto', b.foto, 'retrato', b.retrato, 'foto_capa', b.foto_capa, 'capa', b.capa, 'nota', b.nota, 'avaliacoes', b.avaliacoes, 'vendas', b.vendas, 'no_prazo', b.no_prazo, 'responde_min', b.responde_min,
    'desde', b.aprovada_em, 'documento', (select tipo_documento from bancas_privado where banca_id = b.id),
    'ausente_ate', case when b.pausada_ate >= today_br() then b.pausada_ate end,
    'previa', b.status <> 'no_ar',
    'anuncios', coalesce((select jsonb_agg(mercado_cartao(a, b) order by a.pontos desc) from anuncios a where a.banca_id = b.id and a.status = 'no_ar'), '[]'),
    'opinioes', mercado_opinioes(null, b.id))
    from bancas b
   where b.slug = p_slug and (b.dono is not null or b.casa) and (b.status = 'no_ar' or b.dono = auth.uid() or (b.status <> 'rascunho' and has_role(array['mercado'])));
$$;

-- O início do Mercado ganha a banca da casa, à parte da lista; o mapa do site leva até ela mesmo sem anúncio;
-- e ela só entra na fila da equipe quando houver chave Pix para conferir.
do $$
declare
  x record;
  def text;
begin
  for x in select * from (values
    ('public.mercado_inicio()', 'from bancas b where exists (select 1 from v where (v.b).id = b.id)', 'from bancas b where not b.casa and exists (select 1 from v where (v.b).id = b.id)'),
    ('public.mercado_inicio()', '''total'', (select count(*) from v),', '''total'', (select count(*) from v), ''casa'', (select jsonb_build_object(''slug'', c.slug, ''nome'', c.nome, ''oficio'', c.oficio, ''foto'', c.foto, ''retrato'', c.retrato, ''casa'', true) from bancas c where c.casa and c.status = ''no_ar''),'),
    ('public.mercado_mapa()', 'where b.status = ''no_ar'' and b.dono is not null', 'where b.status = ''no_ar'' and (b.dono is not null or b.casa)'),
    ('public.mercado_mapa()', 'and exists (select 1 from anuncios a where a.banca_id = b.id and a.status = ''no_ar'')', 'and (b.casa or exists (select 1 from anuncios a where a.banca_id = b.id and a.status = ''no_ar''))'),
    ('public.staff_mercado()', 'or v.pix_conferido_em is null)', 'or v.pix_conferido_em is null and (v.banca_id is not null or not b.casa))')
  ) t (funcao, antes, depois) loop
    def := pg_get_functiondef(x.funcao::regprocedure);
    if position(x.antes in def) = 0 then raise exception '% mudou: não encontrei "%"', x.funcao, x.antes; end if;
    execute replace(def, x.antes, x.depois);
  end loop;
end;
$$;
