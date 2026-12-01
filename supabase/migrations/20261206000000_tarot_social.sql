-- =====================================================================
-- Tarô (aulas dos Arcanos Maiores), conquistas de estudo e a parte social do portal.
--
--  * tarot_aulas: as 22 aulas (0 a 21). O texto é dos assinantes e é carregado à parte (fora do git).
--    As imagens das cartas ficam em img/tarot/NN.jpg (e NN-p.jpg, a miniatura).
--  * tarot_estudo: os marcadores de cada pessoa (aberta, estudada, guardada e a nota privada).
--    Estudar as lâminas dá insígnias: a primeira, sete, as vinte e duas, e notas em cinco.
--  * companheiros: pedido e aceite (como "adicionar"). bloqueios: quem não quer contato.
--  * mensagens.para: a conversa particular entre companheiros, ao lado da sala do grau e da dupla.
--  * perfil_de(): o perfil que os outros membros veem. Foto, bio e cidade só com o perfil aberto
--    (profiles.perfil_aberto, desligado por padrão: ninguém passa a ser exposto sem escolher).
--  * mural_*: publicações com foto, curtidas, comentários, compartilhar na conversa e denúncia.
--  * avisos: a lista de atividade (curtidas, comentários, pedidos, mensagens). Quem tem o celular
--    inscrito recebe também a notificação (push_outbox), se não desligou profiles.avisos_sociais.
-- Tudo é lido e escrito pelas funções abaixo (security definer); as tabelas não têm acesso direto,
-- salvo a leitura do próprio estudo do tarô.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- Perfil: duas escolhas novas
-- ---------------------------------------------------------------------
alter table profiles
  add column perfil_aberto boolean not null default false,
  add column avisos_sociais boolean not null default true;
grant update (perfil_aberto, avisos_sociais) on profiles to authenticated;

-- ---------------------------------------------------------------------
-- Companheiros e bloqueios
-- ---------------------------------------------------------------------
create table companheiros (
  de         uuid not null references profiles (id) on delete cascade,
  para       uuid not null references profiles (id) on delete cascade,
  criado_em  timestamptz not null default now(),
  aceito_em  timestamptz,
  primary key (de, para),
  check (de <> para)
);
create unique index companheiros_par_idx on companheiros (least(de, para), greatest(de, para));
create index companheiros_para_idx on companheiros (para);
alter table companheiros enable row level security;

create table bloqueios (
  quem       uuid not null references profiles (id) on delete cascade,
  bloqueado  uuid not null references profiles (id) on delete cascade,
  criado_em  timestamptz not null default now(),
  primary key (quem, bloqueado),
  check (quem <> bloqueado)
);
create index bloqueios_bloqueado_idx on bloqueios (bloqueado);
alter table bloqueios enable row level security;

/** Os companheiros (aceitos) de uma pessoa. */
create function companheiros_ids(p uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select case when c.de = p then c.para else c.de end
    from companheiros c where c.aceito_em is not null and p in (c.de, c.para);
$$;

create function sao_companheiros(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from companheiros c where c.aceito_em is not null
                  and least(c.de, c.para) = least(a, b) and greatest(c.de, c.para) = greatest(a, b));
$$;

/** Um dos dois bloqueou o outro. */
create function bloqueio_entre(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from bloqueios where (quem = a and bloqueado = b) or (quem = b and bloqueado = a));
$$;

create function nome_de(p uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(btrim(nickname), ''), split_part(name, ' ', 1)) from profiles where id = p;
$$;

-- A foto: além dos vínculos de antes, companheiros e quem abriu o perfil.
create or replace function can_see_avatar(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from relationships r
     where r.ended_at is null and auth.uid() in (r.member_a, r.member_b)
       and (storage.foldername(p_path))[1] in (r.member_a::text, r.member_b::text))
  or exists (
    select 1 from profiles p
     where p.id::text = (storage.foldername(p_path))[1]
       and not bloqueio_entre(p.id, auth.uid())
       and (p.perfil_aberto or sao_companheiros(p.id, auth.uid())));
$$;

-- ---------------------------------------------------------------------
-- Avisos (atividade) e notificação no celular
-- ---------------------------------------------------------------------
create table avisos (
  id          bigint generated always as identity primary key,
  profile_id  uuid not null references profiles (id) on delete cascade,
  tipo        text not null check (tipo in ('curtida', 'comentario', 'pedido', 'aceito', 'mensagem')),
  de          uuid references profiles (id) on delete cascade,
  ref         text,
  texto       text not null,
  url         text not null,
  criado_em   timestamptz not null default now(),
  lido_em     timestamptz
);
create index avisos_profile_idx on avisos (profile_id, criado_em desc);
create index avisos_de_idx on avisos (de);
alter table avisos enable row level security;

/**
 * Guarda o aviso e, se a pessoa tem o celular inscrito e não desligou, põe a notificação na fila.
 * p_push_kind evita repetir a notificação (a fila tem um registro por pessoa e kind).
 * Uma curtida repetida (mesma pessoa, mesma publicação) não gera aviso novo.
 */
create function avisar(p_para uuid, p_tipo text, p_ref text, p_texto text, p_url text, p_push_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
begin
  if p_para is null or p_para = eu or bloqueio_entre(p_para, eu) then return; end if;
  if p_tipo in ('curtida', 'pedido') and exists (
       select 1 from avisos where profile_id = p_para and tipo = p_tipo and de = eu and ref is not distinct from p_ref) then
    return;
  end if;
  if p_tipo = 'mensagem' then
    -- Uma linha por conversa: a mais nova substitui a anterior ainda não lida.
    delete from avisos where profile_id = p_para and tipo = 'mensagem' and de = eu and lido_em is null;
  end if;
  insert into avisos (profile_id, tipo, de, ref, texto, url) values (p_para, p_tipo, eu, p_ref, p_texto, p_url);
  if exists (select 1 from profiles where id = p_para and avisos_sociais)
     and exists (select 1 from push_subscriptions where profile_id = p_para) then
    insert into push_outbox (profile_id, title, body, url, kind)
    values (p_para, 'Ágora', p_texto, p_url, p_push_kind)
    on conflict (profile_id, kind) do nothing;
  end if;
end;
$$;

create function meus_avisos() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id, 'tipo', a.tipo, 'texto', a.texto, 'url', a.url, 'criado_em', a.criado_em, 'lido', a.lido_em is not null,
           'de', case when a.de is not null then jsonb_build_object('id', p.id, 'nome', coalesce(nullif(btrim(p.nickname), ''), p.name),
                       'avatar_path', p.avatar_path) end,
           'pendente', a.tipo = 'pedido' and exists (select 1 from companheiros c where c.de = a.de and c.para = a.profile_id and c.aceito_em is null))
           order by a.criado_em desc), '[]'::jsonb)
    from (select * from avisos where profile_id = auth.uid() order by criado_em desc limit 40) a
    left join profiles p on p.id = a.de;
$$;

create function avisos_lidos() returns void
language sql security definer set search_path = public as $$
  update avisos set lido_em = now() where profile_id = auth.uid() and lido_em is null;
$$;

-- ---------------------------------------------------------------------
-- Companheiros: pedir, responder, desfazer, bloquear, listar, buscar
-- ---------------------------------------------------------------------
create function companheiro_pedir(p_para uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if p_para is null or p_para = eu or not exists (select 1 from profiles where id = p_para) then
    raise exception 'Pessoa não encontrada.' using errcode = '22023';
  end if;
  if bloqueio_entre(eu, p_para) then raise exception 'Não é possível adicionar esta pessoa.' using errcode = '42501'; end if;
  if sao_companheiros(eu, p_para) then return 'companheiro'; end if;
  -- A outra pessoa já tinha pedido: o pedido de volta vale como aceite.
  if exists (select 1 from companheiros where de = p_para and para = eu) then
    update companheiros set aceito_em = now() where de = p_para and para = eu;
    perform avisar(p_para, 'aceito', eu::text, nome_de(eu) || ' aceitou o seu pedido de companhia.', '/pessoa.html?id=' || eu, 'aceito:' || eu);
    return 'companheiro';
  end if;
  if (select count(*) from companheiros where de = eu and criado_em > now() - interval '1 day') >= 30 then
    raise exception 'Muitos pedidos hoje. Tente amanhã.' using errcode = '22023';
  end if;
  insert into companheiros (de, para) values (eu, p_para) on conflict do nothing;
  perform avisar(p_para, 'pedido', eu::text, nome_de(eu) || ' quer ser sua companhia de caminho.', '/conversa.html#particular', 'pedido:' || eu);
  return 'enviado';
end;
$$;

create function companheiro_responder(p_de uuid, p_aceitar boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if not exists (select 1 from companheiros where de = p_de and para = eu and aceito_em is null) then return; end if;
  if p_aceitar then
    update companheiros set aceito_em = now() where de = p_de and para = eu;
    perform avisar(p_de, 'aceito', eu::text, nome_de(eu) || ' aceitou o seu pedido de companhia.', '/pessoa.html?id=' || eu, 'aceito:' || eu);
  else
    delete from companheiros where de = p_de and para = eu;
  end if;
  update avisos set lido_em = coalesce(lido_em, now()) where profile_id = eu and tipo = 'pedido' and de = p_de;
end;
$$;

/** Cancela o pedido enviado ou desfaz a companhia. */
create function companheiro_desfazer(p_outro uuid) returns void
language sql security definer set search_path = public as $$
  delete from companheiros where (de = auth.uid() and para = p_outro) or (de = p_outro and para = auth.uid());
$$;

create function bloquear(p_outro uuid, p_bloquear boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if p_outro is null or p_outro = eu then return; end if;
  if p_bloquear then
    insert into bloqueios (quem, bloqueado) values (eu, p_outro) on conflict do nothing;
    delete from companheiros where (de = eu and para = p_outro) or (de = p_outro and para = eu);
    delete from avisos where profile_id = eu and de = p_outro;
  else
    delete from bloqueios where quem = eu and bloqueado = p_outro;
  end if;
end;
$$;

/** Relação entre mim e outra pessoa: eu, companheiro, enviado, recebido, bloqueado ou nenhuma. */
create function relacao_com(p_outro uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p_outro = auth.uid() then 'eu'
    when exists (select 1 from bloqueios where quem = auth.uid() and bloqueado = p_outro) then 'bloqueado'
    when sao_companheiros(auth.uid(), p_outro) then 'companheiro'
    when exists (select 1 from companheiros where de = auth.uid() and para = p_outro) then 'enviado'
    when exists (select 1 from companheiros where de = p_outro and para = auth.uid()) then 'recebido'
    else 'nenhuma' end;
$$;

create function pessoa_resumo(p profiles) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'nome', coalesce(nullif(btrim(p.nickname), ''), p.name),
           'avatar_path', p.avatar_path, 'grau', p.grade_level);
$$;

create function companheiros_lista() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'companheiros', coalesce((select jsonb_agg(pessoa_resumo(p) order by coalesce(nullif(btrim(p.nickname), ''), p.name))
                                from profiles p where p.id in (select companheiros_ids(auth.uid()))), '[]'::jsonb),
    'recebidos', coalesce((select jsonb_agg(pessoa_resumo(p) || jsonb_build_object('desde', c.criado_em) order by c.criado_em desc)
                             from companheiros c join profiles p on p.id = c.de
                            where c.para = auth.uid() and c.aceito_em is null), '[]'::jsonb),
    'enviados', coalesce((select jsonb_agg(pessoa_resumo(p) || jsonb_build_object('desde', c.criado_em) order by c.criado_em desc)
                            from companheiros c join profiles p on p.id = c.para
                           where c.de = auth.uid() and c.aceito_em is null), '[]'::jsonb),
    'bloqueados', coalesce((select jsonb_agg(pessoa_resumo(p)) from bloqueios b join profiles p on p.id = b.bloqueado
                             where b.quem = auth.uid()), '[]'::jsonb));
$$;

/** Busca por nome (a partir de 2 letras). Não mostra quem bloqueou ou foi bloqueado. */
create function pessoas_buscar(p_q text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select pessoa_resumo(p) || jsonb_build_object('relacao', relacao_com(p.id)) as x
      from profiles p
     where length(btrim(coalesce(p_q, ''))) >= 2 and auth.uid() is not null
       and p.id <> auth.uid() and not bloqueio_entre(p.id, auth.uid())
       and (p.name ilike '%' || btrim(p_q) || '%' or p.nickname ilike '%' || btrim(p_q) || '%')
     order by sao_companheiros(p.id, auth.uid()) desc, coalesce(nullif(btrim(p.nickname), ''), p.name)
     limit 20) s;
$$;

-- ---------------------------------------------------------------------
-- Tarô
-- ---------------------------------------------------------------------
create table tarot_aulas (
  numero          smallint primary key check (numero between 0 and 21),
  nome            text not null,
  palavras_chave  text[] not null default '{}',
  resumo          text not null,
  corpo           text not null,
  creditos        text,
  published       boolean not null default true,
  novo_ate        timestamptz default now() + interval '45 days',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
alter table tarot_aulas enable row level security;
create policy "equipe edita o tarô" on tarot_aulas for all to authenticated
  using ((select is_staff())) with check ((select is_staff()));

create table tarot_estudo (
  profile_id   uuid not null references profiles (id) on delete cascade,
  numero       smallint not null references tarot_aulas (numero) on delete cascade,
  aberta_em    timestamptz,
  estudada_em  timestamptz,
  guardada     boolean not null default false,
  nota         text check (length(nota) <= 4000),
  updated_at   timestamptz not null default now(),
  primary key (profile_id, numero)
);
create index tarot_estudo_numero_idx on tarot_estudo (numero) where estudada_em is not null;
alter table tarot_estudo enable row level security;
create policy "meu estudo do tarô" on tarot_estudo for select to authenticated using (profile_id = (select auth.uid()));

/** A lista das 22 lâminas, com os marcadores da pessoa. Quem não assina vê nome, imagem e resumo. */
create function tarot_lista() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  return jsonb_build_object(
    'assinante', has_active_subscription(),
    'aulas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'numero', a.numero, 'nome', a.nome, 'palavras_chave', a.palavras_chave, 'resumo', a.resumo,
               'novo', coalesce(a.novo_ate > now(), false),
               'aberta', e.aberta_em is not null, 'estudada', e.estudada_em is not null,
               'guardada', coalesce(e.guardada, false), 'tem_nota', coalesce(length(e.nota), 0) > 0,
               'companheiros', (select count(*) from tarot_estudo t
                                 where t.numero = a.numero and t.estudada_em is not null
                                   and t.profile_id in (select companheiros_ids(eu))))
             order by a.numero)
        from tarot_aulas a left join tarot_estudo e on e.profile_id = eu and e.numero = a.numero
       where a.published), '[]'::jsonb));
end;
$$;

/** Abre uma aula (só para quem assina) e marca que foi aberta. */
create function tarot_aula(p_numero int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  a tarot_aulas;
  e tarot_estudo;
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select * into a from tarot_aulas where numero = p_numero and published;
  if a.numero is null then raise exception 'Aula não encontrada.' using errcode = '22023'; end if;
  if not has_active_subscription() then
    raise exception 'As aulas do tarô são para assinantes.' using errcode = '42501';
  end if;
  insert into tarot_estudo (profile_id, numero, aberta_em) values (eu, p_numero, now())
  on conflict (profile_id, numero) do update set aberta_em = coalesce(tarot_estudo.aberta_em, now())
  returning * into e;
  return jsonb_build_object(
    'numero', a.numero, 'nome', a.nome, 'palavras_chave', a.palavras_chave, 'corpo', a.corpo, 'creditos', a.creditos,
    'estudada', e.estudada_em is not null, 'estudada_em', e.estudada_em, 'guardada', e.guardada, 'nota', e.nota,
    'companheiros', coalesce((
      select jsonb_agg(pessoa_resumo(p) order by t.estudada_em desc)
        from tarot_estudo t join profiles p on p.id = t.profile_id
       where t.numero = p_numero and t.estudada_em is not null and t.profile_id in (select companheiros_ids(eu))), '[]'::jsonb));
end;
$$;

/** As insígnias do estudo do tarô (uma vez cada, em qualquer grau). Devolve as novas. */
create function conceder_tarot(p_profile uuid) returns text[]
language plpgsql security definer set search_path = public as $$
declare
  g int := (select grade_level from profiles where id = p_profile);
  n int := (select count(*) from tarot_estudo where profile_id = p_profile and estudada_em is not null);
  notas int := (select count(*) from tarot_estudo where profile_id = p_profile and length(btrim(coalesce(nota, ''))) > 0);
  total int := (select count(*) from tarot_aulas where published);
  novas text[] := '{}';
  c record;
begin
  for c in select * from (values ('tarot_primeira', n >= 1), ('tarot_sete', n >= 7),
                                 ('tarot_jornada', total > 0 and n >= total), ('tarot_notas', notas >= 5)) v(code, ok)
  loop
    if c.ok and not exists (select 1 from badges where profile_id = p_profile and code = c.code)
       and dar_insignia(p_profile, c.code, g) then
      novas := novas || c.code;
    end if;
  end loop;
  return novas;
end;
$$;

/** Marcadores: estudada, guardada e a nota privada (nulo = não mexe). */
create function tarot_marcar(p_numero int, p_estudada boolean default null, p_guardada boolean default null, p_nota text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if not has_active_subscription() then raise exception 'As aulas do tarô são para assinantes.' using errcode = '42501'; end if;
  if not exists (select 1 from tarot_aulas where numero = p_numero and published) then
    raise exception 'Aula não encontrada.' using errcode = '22023';
  end if;
  if length(coalesce(p_nota, '')) > 4000 then raise exception 'A nota passa de 4000 caracteres.' using errcode = '22023'; end if;
  insert into tarot_estudo (profile_id, numero, aberta_em) values (eu, p_numero, now()) on conflict do nothing;
  update tarot_estudo set
    estudada_em = case when p_estudada is null then estudada_em when p_estudada then coalesce(estudada_em, now()) end,
    guardada    = coalesce(p_guardada, guardada),
    nota        = case when p_nota is null then nota else nullif(btrim(p_nota), '') end,
    updated_at  = now()
   where profile_id = eu and numero = p_numero;
  return jsonb_build_object('novas', to_jsonb(conceder_tarot(eu)));
end;
$$;

-- ---------------------------------------------------------------------
-- Conversa particular (entre companheiros)
-- ---------------------------------------------------------------------
alter table mensagens add column para uuid references profiles (id) on delete cascade;
alter table mensagens drop constraint mensagens_check;
alter table mensagens add constraint mensagens_check check (num_nonnulls(grau, dupla, para) = 1);
create index mensagens_par_idx on mensagens (least(autor, para), greatest(autor, para), id) where para is not null;
create index mensagens_para_idx on mensagens (para) where para is not null;

create function sala_par(a uuid, b uuid) returns text
language sql immutable set search_path = public as $$ select 'par:' || least(a, b) || ':' || greatest(a, b); $$;

drop policy "conversa: ler" on mensagens;
create policy "conversa: ler" on mensagens for select to authenticated
  using (case when para is not null then (select auth.uid()) in (autor, para) else pode_ler_sala(grau, dupla) end);

create function conversa_particular(p_com uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  v_sala text := sala_par(eu, p_com);
  antes timestamptz;
  lista jsonb;
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if p_com is null or p_com = eu or not exists (select 1 from profiles where id = p_com) then
    raise exception 'Pessoa não encontrada.' using errcode = '22023';
  end if;
  select l.lida_em into antes from mensagens_lidas l where l.profile_id = eu and l.sala = v_sala;
  select coalesce(jsonb_agg(x order by (x ->> 'id')::bigint), '[]'::jsonb) into lista from (
    select jsonb_build_object(
             'id', m.id, 'autor', m.autor, 'criada_em', m.criada_em, 'minha', m.autor = eu,
             'nome', coalesce(nullif(p.nickname, ''), p.name), 'avatar_path', p.avatar_path,
             'corpo', case when m.apagada_em is null then nullif(m.corpo, '') end,
             'anexo', case when m.apagada_em is null then m.anexo end,
             'apagada', m.apagada_em is not null,
             'pode_apagar', m.apagada_em is null and m.autor = eu,
             'nova', m.autor <> eu and (antes is null or m.criada_em > antes)) as x
      from mensagens m join profiles p on p.id = m.autor
     where m.para is not null and least(m.autor, m.para) = least(eu, p_com) and greatest(m.autor, m.para) = greatest(eu, p_com)
     order by m.id desc limit 200) s;
  insert into mensagens_lidas (profile_id, sala, lida_em) values (eu, v_sala, now())
  on conflict (profile_id, sala) do update set lida_em = excluded.lida_em;
  update avisos set lido_em = coalesce(lido_em, now()) where profile_id = eu and tipo = 'mensagem' and de = p_com;
  return jsonb_build_object('sala', v_sala, 'com', (select pessoa_resumo(p) from profiles p where p.id = p_com),
                            'pode_escrever', sao_companheiros(eu, p_com) and not bloqueio_entre(eu, p_com),
                            'mensagens', lista);
end;
$$;

create function enviar_particular(p_com uuid, p_corpo text, p_anexo jsonb default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  novo bigint;
  v_anexo jsonb := case when p_anexo is not null then montar_anexo(p_anexo) end;
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if not sao_companheiros(eu, p_com) or bloqueio_entre(eu, p_com) then
    raise exception 'A conversa particular é entre companheiros.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_corpo, ''))) = 0 and v_anexo is null then raise exception 'Escreva a mensagem.' using errcode = '22023'; end if;
  if length(coalesce(p_corpo, '')) > 2000 then raise exception 'A mensagem passa de 2000 caracteres.' using errcode = '22023'; end if;
  if (select count(*) from mensagens where autor = eu and criada_em > now() - interval '1 hour') >= 30 then
    raise exception 'Muitas mensagens em pouco tempo. Espere um pouco.' using errcode = '22023';
  end if;
  insert into mensagens (para, autor, corpo, anexo) values (p_com, eu, btrim(coalesce(p_corpo, '')), v_anexo)
  returning id into novo;
  perform avisar(p_com, 'mensagem', eu::text,
                 nome_de(eu) || ': ' || left(coalesce(nullif(btrim(p_corpo), ''), coalesce(v_anexo ->> 'titulo', 'compartilhou algo')), 90),
                 '/conversa.html#com-' || eu,
                 'par:' || eu || ':' || floor(extract(epoch from now()) / 600)::bigint);
  return novo;
end;
$$;

/** As conversas particulares: cada companheiro (e quem já conversou), com a última mensagem. */
create function particulares() returns jsonb
language sql stable security definer set search_path = public as $$
  with outros as (
    select companheiros_ids(auth.uid()) as id
    union
    select case when m.autor = auth.uid() then m.para else m.autor end from mensagens m
     where m.para is not null and auth.uid() in (m.autor, m.para)),
  linhas as (
    select p.*, u.ultima, u.ultima_em,
           (select count(*) from mensagens m
             where m.para = auth.uid() and m.autor = p.id and m.apagada_em is null
               and m.criada_em > coalesce((select l.lida_em from mensagens_lidas l
                                            where l.profile_id = auth.uid() and l.sala = sala_par(auth.uid(), p.id)), '-infinity')) as novas
      from profiles p
      left join lateral (
        select case when m.apagada_em is null then coalesce(nullif(m.corpo, ''), m.anexo ->> 'titulo') else 'Mensagem apagada.' end as ultima,
               m.criada_em as ultima_em
          from mensagens m
         where m.para is not null and least(m.autor, m.para) = least(auth.uid(), p.id) and greatest(m.autor, m.para) = greatest(auth.uid(), p.id)
         order by m.id desc limit 1) u on true
     where p.id in (select id from outros) and not bloqueio_entre(p.id, auth.uid()))
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'nome', coalesce(nullif(btrim(l.nickname), ''), l.name),
           'avatar_path', l.avatar_path, 'grau', l.grade_level,
           'ultima', l.ultima, 'ultima_em', l.ultima_em, 'novas', l.novas,
           'companheiro', sao_companheiros(auth.uid(), l.id))
         order by l.ultima_em desc nulls last, coalesce(nullif(btrim(l.nickname), ''), l.name)), '[]'::jsonb)
    from linhas l;
$$;

-- A sala do grau e a da dupla passam a dizer quem escreveu (para abrir o perfil).
do $$
declare
  def text := pg_get_functiondef('public.conversa(uuid,integer)'::regprocedure);
begin
  if position('''id'', m.id, ''criada_em''' in def) = 0 then
    raise exception 'conversa() mudou: o trecho do id não foi encontrado.';
  end if;
  execute replace(def, '''id'', m.id, ''criada_em''', '''id'', m.id, ''autor'', m.autor, ''criada_em''');
end;
$$;

-- Novas: grau e dupla como antes, mais as particulares, os pedidos e os avisos não lidos.
create or replace function mensagens_novas() returns jsonb
language sql stable security definer set search_path = public as $$
  with salas as (
    select 'grau' as tipo, 'grau:' || meu_grau() as sala, meu_grau() as grau, null::uuid as dupla
    union all
    select 'dupla', 'dupla:' || r.group_id, null, r.group_id from relationships r
     where r.kind = 'irmao_selo' and r.ended_at is null and auth.uid() in (r.member_a, r.member_b)
     group by r.group_id),
  base as (
    select coalesce(jsonb_object_agg(s.tipo, (
             select count(*) from mensagens m
              where m.autor <> auth.uid() and m.apagada_em is null
                and ((s.dupla is not null and m.dupla = s.dupla) or (s.dupla is null and m.grau = s.grau))
                and m.criada_em > coalesce((select l.lida_em from mensagens_lidas l
                                             where l.profile_id = auth.uid() and l.sala = s.sala), '-infinity'))), '{}'::jsonb) as j
      from salas s)
  select base.j || jsonb_build_object(
    'particular', (select count(*) from mensagens m
                    where m.para = auth.uid() and m.apagada_em is null and not bloqueio_entre(m.autor, auth.uid())
                      and m.criada_em > coalesce((select l.lida_em from mensagens_lidas l
                                                   where l.profile_id = auth.uid() and l.sala = sala_par(m.autor, m.para)), '-infinity')),
    'pedidos', (select count(*) from companheiros c where c.para = auth.uid() and c.aceito_em is null),
    'avisos', (select count(*) from avisos a where a.profile_id = auth.uid() and a.lido_em is null and a.tipo in ('curtida', 'comentario', 'aceito')))
    from base;
$$;

-- ---------------------------------------------------------------------
-- Mural
-- ---------------------------------------------------------------------
create table mural_posts (
  id           uuid primary key default gen_random_uuid(),
  autor        uuid not null references profiles (id) on delete cascade,
  corpo        text not null default '' check (length(corpo) <= 2200),
  imagem_path  text,
  anexo        jsonb,
  publico      text not null default 'todos' check (publico in ('todos', 'companheiros')),
  criado_em    timestamptz not null default now(),
  apagado_em   timestamptz,
  apagado_por  uuid references profiles (id) on delete set null,
  check (length(btrim(corpo)) > 0 or imagem_path is not null or anexo is not null)
);
create index mural_posts_feed_idx on mural_posts (criado_em desc) where apagado_em is null;
create index mural_posts_autor_idx on mural_posts (autor, criado_em desc);
create index mural_posts_apagado_por_idx on mural_posts (apagado_por);
alter table mural_posts enable row level security;

create table mural_curtidas (
  post        uuid not null references mural_posts (id) on delete cascade,
  profile_id  uuid not null references profiles (id) on delete cascade,
  criado_em   timestamptz not null default now(),
  primary key (post, profile_id)
);
create index mural_curtidas_profile_idx on mural_curtidas (profile_id);
alter table mural_curtidas enable row level security;

create table mural_comentarios (
  id          bigint generated always as identity primary key,
  post        uuid not null references mural_posts (id) on delete cascade,
  autor       uuid not null references profiles (id) on delete cascade,
  corpo       text not null check (length(btrim(corpo)) between 1 and 1000),
  criado_em   timestamptz not null default now(),
  apagado_em  timestamptz
);
create index mural_comentarios_post_idx on mural_comentarios (post, id);
create index mural_comentarios_autor_idx on mural_comentarios (autor);
alter table mural_comentarios enable row level security;

create table mural_denuncias (
  id           bigint generated always as identity primary key,
  post         uuid references mural_posts (id) on delete cascade,
  comentario   bigint references mural_comentarios (id) on delete cascade,
  quem         uuid not null references profiles (id) on delete cascade,
  motivo       text check (length(motivo) <= 500),
  criado_em    timestamptz not null default now(),
  resolvida_em timestamptz,
  check (post is not null or comentario is not null)
);
create index mural_denuncias_post_idx on mural_denuncias (post);
create index mural_denuncias_comentario_idx on mural_denuncias (comentario);
create index mural_denuncias_quem_idx on mural_denuncias (quem);
alter table mural_denuncias enable row level security;

create index mensagens_anexo_post_idx on mensagens ((anexo ->> 'ref')) where anexo ->> 'tipo' = 'post';

/** A publicação existe e eu posso ver. */
create function posso_ver_post(p_post uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from mural_posts p
                  where p.id = p_post and p.apagado_em is null and not bloqueio_entre(p.autor, auth.uid())
                    and (p.publico = 'todos' or p.autor = auth.uid() or sao_companheiros(p.autor, auth.uid()) or is_staff()));
$$;

create function post_json(p mural_posts) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'corpo', nullif(p.corpo, ''), 'imagem_path', p.imagem_path, 'anexo', p.anexo, 'publico', p.publico,
    'criado_em', p.criado_em, 'minha', p.autor = auth.uid(),
    'autor', (select pessoa_resumo(a) from profiles a where a.id = p.autor),
    'curtidas', (select count(*) from mural_curtidas c where c.post = p.id),
    'curti', exists (select 1 from mural_curtidas c where c.post = p.id and c.profile_id = auth.uid()),
    'comentarios', (select count(*) from mural_comentarios c where c.post = p.id and c.apagado_em is null),
    'ultimos', coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint) from (
                  select jsonb_build_object('id', c.id, 'corpo', c.corpo, 'autor', pessoa_resumo(a)) as x
                    from mural_comentarios c join profiles a on a.id = c.autor
                   where c.post = p.id and c.apagado_em is null and not bloqueio_entre(c.autor, auth.uid())
                   order by c.id desc limit 2) s), '[]'::jsonb),
    'compartilhamentos', (select count(*) from mensagens m where m.anexo ->> 'tipo' = 'post' and m.anexo ->> 'ref' = p.id::text),
    'pode_apagar', p.autor = auth.uid() or has_role(array['acolhimento']));
$$;

/**
 * O mural, do mais novo para o mais antigo, 20 por vez (p_antes = criado_em do último já visto).
 * p_filtro: 'todos' ou 'companheiros'. p_autor: só as publicações de uma pessoa (o perfil dela).
 */
create function mural_feed(p_filtro text default 'todos', p_antes timestamptz default null, p_autor uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  return coalesce((
    select jsonb_agg(post_json(m) order by m.criado_em desc)
      from mural_posts m where m.id in (select p.id from mural_posts p
             where p.apagado_em is null and not bloqueio_entre(p.autor, eu)
               and (p.publico = 'todos' or p.autor = eu or sao_companheiros(p.autor, eu))
               and (p_antes is null or p.criado_em < p_antes)
               and (p_autor is null or p.autor = p_autor)
               and (coalesce(p_filtro, 'todos') <> 'companheiros' or p.autor = eu or sao_companheiros(p.autor, eu))
             order by p.criado_em desc limit 20)), '[]'::jsonb);
end;
$$;

create function mural_post(p_post uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select post_json(p) from mural_posts p where p.id = p_post and posso_ver_post(p_post);
$$;

create function mural_publicar(p_corpo text, p_imagem_path text default null, p_anexo jsonb default null, p_publico text default 'todos')
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  novo uuid;
  v_anexo jsonb := case when p_anexo is not null then montar_anexo(p_anexo) end;
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if p_imagem_path is not null and (p_imagem_path !~ ('^' || eu || '/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$')) then
    raise exception 'Imagem inválida.' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_corpo, ''))) = 0 and p_imagem_path is null and v_anexo is null then
    raise exception 'Escreva algo ou escolha uma imagem.' using errcode = '22023';
  end if;
  if length(coalesce(p_corpo, '')) > 2200 then raise exception 'O texto passa de 2200 caracteres.' using errcode = '22023'; end if;
  if (select count(*) from mural_posts where autor = eu and criado_em > now() - interval '1 hour') >= 10 then
    raise exception 'Muitas publicações em pouco tempo. Espere um pouco.' using errcode = '22023';
  end if;
  insert into mural_posts (autor, corpo, imagem_path, anexo, publico)
  values (eu, btrim(coalesce(p_corpo, '')), p_imagem_path, v_anexo,
          case when p_publico = 'companheiros' then 'companheiros' else 'todos' end)
  returning id into novo;
  return novo;
end;
$$;

create function mural_apagar(p_post uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update mural_posts set apagado_em = now(), apagado_por = auth.uid()
   where id = p_post and apagado_em is null and (autor = auth.uid() or has_role(array['acolhimento']));
end;
$$;

create function mural_curtir(p_post uuid, p_curtir boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  dono uuid;
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if not posso_ver_post(p_post) then raise exception 'Publicação não encontrada.' using errcode = '22023'; end if;
  if p_curtir then
    insert into mural_curtidas (post, profile_id) values (p_post, eu) on conflict do nothing;
    select autor into dono from mural_posts where id = p_post;
    perform avisar(dono, 'curtida', p_post::text, nome_de(eu) || ' curtiu a sua publicação.', '/conversa.html#post-' || p_post, 'curtida:' || p_post);
  else
    delete from mural_curtidas where post = p_post and profile_id = eu;
  end if;
  return jsonb_build_object('curti', p_curtir, 'curtidas', (select count(*) from mural_curtidas where post = p_post));
end;
$$;

create function mural_comentarios_de(p_post uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'corpo', c.corpo, 'criado_em', c.criado_em, 'autor', pessoa_resumo(a),
           'pode_apagar', c.autor = auth.uid() or p.autor = auth.uid() or has_role(array['acolhimento'])) order by c.id), '[]'::jsonb)
    from mural_comentarios c join profiles a on a.id = c.autor join mural_posts p on p.id = c.post
   where c.post = p_post and c.apagado_em is null and posso_ver_post(p_post) and not bloqueio_entre(c.autor, auth.uid());
$$;

create function mural_comentar(p_post uuid, p_corpo text) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  dono uuid;
  novo bigint;
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if not posso_ver_post(p_post) then raise exception 'Publicação não encontrada.' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_corpo, ''))) = 0 then raise exception 'Escreva o comentário.' using errcode = '22023'; end if;
  if length(p_corpo) > 1000 then raise exception 'O comentário passa de 1000 caracteres.' using errcode = '22023'; end if;
  if (select count(*) from mural_comentarios where autor = eu and criado_em > now() - interval '1 hour') >= 40 then
    raise exception 'Muitos comentários em pouco tempo. Espere um pouco.' using errcode = '22023';
  end if;
  insert into mural_comentarios (post, autor, corpo) values (p_post, eu, btrim(p_corpo)) returning id into novo;
  select autor into dono from mural_posts where id = p_post;
  perform avisar(dono, 'comentario', p_post::text, nome_de(eu) || ' comentou: ' || left(btrim(p_corpo), 80),
                 '/conversa.html#post-' || p_post, 'coment:' || novo);
  return novo;
end;
$$;

create function mural_apagar_comentario(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  update mural_comentarios c set apagado_em = now()
   where c.id = p_id and c.apagado_em is null
     and (c.autor = auth.uid() or has_role(array['acolhimento'])
          or exists (select 1 from mural_posts p where p.id = c.post and p.autor = auth.uid()));
end;
$$;

create function mural_denunciar(p_post uuid default null, p_comentario bigint default null, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if p_post is null and p_comentario is null then return; end if;
  if (select count(*) from mural_denuncias where quem = auth.uid() and criado_em > now() - interval '1 day') >= 20 then
    raise exception 'Muitas denúncias hoje. A equipe já foi avisada.' using errcode = '22023';
  end if;
  insert into mural_denuncias (post, comentario, quem, motivo) values (p_post, p_comentario, auth.uid(), left(p_motivo, 500));
end;
$$;

/** Para a equipe (acolhimento): as denúncias abertas, com o conteúdo. */
create function mural_denuncias_abertas() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role(array['acolhimento']) then raise exception 'Só para a equipe.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
           'id', d.id, 'criado_em', d.criado_em, 'motivo', d.motivo, 'quem', nome_de(d.quem),
           'post', d.post, 'comentario', d.comentario,
           'texto', coalesce(c.corpo, p.corpo), 'imagem_path', case when d.comentario is null then p.imagem_path end,
           'autor', nome_de(coalesce(c.autor, p.autor)), 'post_de', coalesce(c.post, d.post),
           'apagado', coalesce(c.apagado_em, p.apagado_em) is not null) order by d.criado_em desc)
    from mural_denuncias d left join mural_posts p on p.id = d.post left join mural_comentarios c on c.id = d.comentario
   where d.resolvida_em is null), '[]'::jsonb);
end;
$$;

create function mural_denuncia_resolver(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role(array['acolhimento']) then raise exception 'Só para a equipe.' using errcode = '42501'; end if;
  update mural_denuncias set resolvida_em = now() where id = p_id;
end;
$$;

-- Fotos do mural: bucket privado, 5 MB, só imagens. Cada pessoa envia na própria pasta; quem pode
-- ver a publicação pode ver a foto (por link temporário).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mural', 'mural', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create function pode_ver_foto_mural(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from mural_posts p where p.imagem_path = p_path and posso_ver_post(p.id));
$$;

create policy "mural: enviar na minha pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'mural' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "mural: ler a minha pasta" on storage.objects for select to authenticated
  using (bucket_id = 'mural' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "mural: apagar da minha pasta" on storage.objects for delete to authenticated
  using (bucket_id = 'mural' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "mural: ver fotos publicadas" on storage.objects for select to authenticated
  using (bucket_id = 'mural' and pode_ver_foto_mural(name));

-- ---------------------------------------------------------------------
-- Perfil de outra pessoa
-- ---------------------------------------------------------------------
create function perfil_de(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  p profiles;
  rel text;
  ver_tudo boolean;
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select * into p from profiles where id = p_id;
  if p.id is null or exists (select 1 from bloqueios where quem = p_id and bloqueado = eu) then
    raise exception 'Perfil não encontrado.' using errcode = '22023';
  end if;
  rel := relacao_com(p_id);
  ver_tudo := rel = 'eu' or p.perfil_aberto or is_staff();
  return pessoa_resumo(p) || jsonb_build_object(
    'relacao', rel,
    'aberto', p.perfil_aberto,
    'desde', p.created_at,
    'grau_desde', p.grade_since,
    'fundador', p.founder,
    'equipe', exists (select 1 from staff_roles s where s.profile_id = p.id),
    'avatar_path', case when ver_tudo or rel = 'companheiro' then p.avatar_path end,
    'bio', case when ver_tudo then nullif(btrim(p.bio), '') end,
    'cidade', case when ver_tudo then nullif(concat_ws(', ', nullif(btrim(p.city), ''), nullif(btrim(p.state), '')), '') end,
    'instagram', case when rel = 'companheiro' and p.perfil_aberto then nullif(btrim(p.instagram), '') end,
    'insignias', case when p.id = eu or p.show_badges or is_staff() then insignias_de(p.id) else '[]'::jsonb end,
    'tarot_estudadas', (select count(*) from tarot_estudo t where t.profile_id = p.id and t.estudada_em is not null),
    'companheiros', (select count(*) from companheiros_ids(p.id)),
    'em_comum', (select count(*) from companheiros_ids(p.id) x where x in (select companheiros_ids(eu)) ),
    'publicacoes', (select count(*) from mural_posts m where m.autor = p.id and m.apagado_em is null
                      and (m.publico = 'todos' or m.autor = eu or rel = 'companheiro')));
end;
$$;

-- ---------------------------------------------------------------------
-- Anexos: lâmina do tarô e publicação do mural; nomes das insígnias novas
-- ---------------------------------------------------------------------
create or replace function montar_anexo(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_tipo text := p ->> 'tipo';
  v_ref  text := p ->> 'ref';
  r record;
  dia date;
begin
  if v_tipo = 'oficio' then
    dia := coalesce(nullif(v_ref, '')::date, today_br());
    if not exists (select 1 from daily_offices where profile_id = auth.uid() and date = dia and completed_at is not null) then
      raise exception 'Esse ofício ainda não foi completado.' using errcode = '22023';
    end if;
    return jsonb_build_object('tipo', v_tipo, 'titulo', 'Ofício completo · ' || to_char(dia, 'DD/MM'),
      'detalhe', 'Dia ' || case planeta_do_dia(dia) when 'lua' then 'da Lua' when 'marte' then 'de Marte'
        when 'mercurio' then 'de Mercúrio' when 'jupiter' then 'de Júpiter' when 'venus' then 'de Vênus'
        when 'saturno' then 'de Saturno' else 'do Sol' end,
      'href', 'portal.html#oficio');
  elsif v_tipo = 'insignia' then
    select b.code, b.grade_level, b.earned_at into r from badges b
     where b.profile_id = auth.uid() and b.code = v_ref order by b.earned_at desc limit 1;
    if r.code is null then raise exception 'Essa insígnia não é sua.' using errcode = '22023'; end if;
    return jsonb_build_object('tipo', v_tipo,
      'titulo', case r.code when 'semana_planetaria' then 'Semana planetária' when 'coroa_lua' then 'Coroa da Lua'
                  when 'tres_luas' then 'Três luas' when 'tarot_primeira' then 'O primeiro passo'
                  when 'tarot_sete' then 'Sete lâminas' when 'tarot_jornada' then 'A jornada completa'
                  when 'tarot_notas' then 'Caderno das lâminas'
                  else 'Etapa ' || substr(r.code, 7) || ' da prática' end,
      'detalhe', 'Insígnia ganha em ' || to_char(r.earned_at at time zone 'America/Sao_Paulo', 'DD/MM'),
      'href', 'perfil.html#ceu');
  elsif v_tipo = 'leitura' then
    select x.id, x.author, x.title, x.excerpt into r from readings x
     where x.id = nullif(v_ref, '')::uuid and x.grade_level <= meu_grau();
    if r.id is null then raise exception 'Leitura não encontrada.' using errcode = '22023'; end if;
    return jsonb_build_object('tipo', v_tipo, 'titulo', r.author || ' · ' || r.title, 'detalhe', r.excerpt, 'href', 'portal.html#estudo');
  elsif v_tipo = 'caderno' then
    select x.id, x.code, x.title into r from texts x
     where x.id = nullif(v_ref, '')::uuid and x.grade_level <= meu_grau();
    if r.id is null then raise exception 'Caderno não encontrado.' using errcode = '22023'; end if;
    return jsonb_build_object('tipo', v_tipo, 'titulo', concat_ws(' · ', r.code, r.title), 'detalhe', 'Caderno',
                              'href', 'caderno.html?id=' || r.id);
  elsif v_tipo = 'magia' then
    select x.id, x.kind, x.title into r from magia x where x.id = nullif(v_ref, '')::uuid and x.published;
    if r.id is null then raise exception 'Item não encontrado.' using errcode = '22023'; end if;
    return jsonb_build_object('tipo', v_tipo, 'titulo', r.title,
      'detalhe', 'Magia na Prática · ' || case r.kind when 'ritual' then 'Ritual do mês' when 'oficina' then 'Oficina'
                   when 'ao_vivo' then 'Ao vivo' else 'Biblioteca' end,
      'href', 'magia.html#m-' || r.id);
  elsif v_tipo = 'tarot' then
    select a.numero, a.nome into r from tarot_aulas a where a.numero = nullif(v_ref, '')::int and a.published;
    if r.numero is null then raise exception 'Lâmina não encontrada.' using errcode = '22023'; end if;
    return jsonb_build_object('tipo', v_tipo, 'ref', r.numero, 'titulo', r.nome,
      'detalhe', 'Tarô · Arcano ' || case when r.numero = 0 then '0' else
        (array['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII','XIX','XX','XXI'])[r.numero] end,
      'href', 'magia.html#taro-' || r.numero);
  elsif v_tipo = 'post' then
    select m.id, m.autor, m.corpo, m.publico into r from mural_posts m where m.id = nullif(v_ref, '')::uuid;
    if r.id is null or not posso_ver_post(r.id) or (r.publico <> 'todos' and r.autor <> auth.uid()) then
      raise exception 'Esta publicação não pode ser compartilhada.' using errcode = '22023';
    end if;
    return jsonb_build_object('tipo', v_tipo, 'ref', r.id, 'titulo', 'Publicação de ' || nome_de(r.autor),
      'detalhe', nullif(left(btrim(r.corpo), 90), ''), 'href', 'conversa.html#post-' || r.id);
  end if;
  raise exception 'Tipo de anexo desconhecido.' using errcode = '22023';
end;
$$;

-- ---------------------------------------------------------------------
-- Baixar meus dados: o que é social e o estudo do tarô
-- ---------------------------------------------------------------------
create function meus_dados_sociais() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'estudo_do_taro', coalesce((select jsonb_agg(jsonb_build_object('lamina', a.nome, 'aberta_em', t.aberta_em,
                         'estudada_em', t.estudada_em, 'guardada', t.guardada, 'nota', t.nota) order by t.numero)
                         from tarot_estudo t join tarot_aulas a on a.numero = t.numero where t.profile_id = auth.uid()), '[]'::jsonb),
    'companheiros', (companheiros_lista() -> 'companheiros'),
    'pedidos_enviados', (companheiros_lista() -> 'enviados'),
    'bloqueios', (companheiros_lista() -> 'bloqueados'),
    'publicacoes_no_mural', coalesce((select jsonb_agg(jsonb_build_object('texto', m.corpo, 'imagem', m.imagem_path, 'anexo', m.anexo,
                         'publico', m.publico, 'criado_em', m.criado_em, 'apagado_em', m.apagado_em) order by m.criado_em)
                         from mural_posts m where m.autor = auth.uid()), '[]'::jsonb),
    'comentarios_no_mural', coalesce((select jsonb_agg(jsonb_build_object('texto', c.corpo, 'criado_em', c.criado_em, 'apagado_em', c.apagado_em) order by c.id)
                         from mural_comentarios c where c.autor = auth.uid()), '[]'::jsonb),
    'curtidas', (select count(*) from mural_curtidas where profile_id = auth.uid()),
    'mensagens_particulares_enviadas', coalesce((select jsonb_agg(jsonb_build_object('para', nome_de(m.para), 'texto', m.corpo,
                         'criada_em', m.criada_em, 'apagada_em', m.apagada_em) order by m.id)
                         from mensagens m where m.autor = auth.uid() and m.para is not null), '[]'::jsonb));
$$;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
revoke execute on function
  companheiros_ids(uuid), sao_companheiros(uuid, uuid), bloqueio_entre(uuid, uuid), nome_de(uuid),
  avisar(uuid, text, text, text, text, text), meus_avisos(), avisos_lidos(),
  companheiro_pedir(uuid), companheiro_responder(uuid, boolean), companheiro_desfazer(uuid), bloquear(uuid, boolean),
  relacao_com(uuid), pessoa_resumo(profiles), companheiros_lista(), pessoas_buscar(text),
  tarot_lista(), tarot_aula(int), conceder_tarot(uuid), tarot_marcar(int, boolean, boolean, text),
  conversa_particular(uuid), enviar_particular(uuid, text, jsonb), particulares(), sala_par(uuid, uuid),
  posso_ver_post(uuid), post_json(mural_posts), mural_feed(text, timestamptz, uuid), mural_post(uuid),
  mural_publicar(text, text, jsonb, text), mural_apagar(uuid), mural_curtir(uuid, boolean), mural_comentarios_de(uuid),
  mural_comentar(uuid, text), mural_apagar_comentario(bigint), mural_denunciar(uuid, bigint, text),
  mural_denuncias_abertas(), mural_denuncia_resolver(bigint), pode_ver_foto_mural(text), perfil_de(uuid), meus_dados_sociais()
from public, anon;

grant execute on function
  meus_avisos(), avisos_lidos(),
  companheiro_pedir(uuid), companheiro_responder(uuid, boolean), companheiro_desfazer(uuid), bloquear(uuid, boolean),
  relacao_com(uuid), companheiros_lista(), pessoas_buscar(text),
  tarot_lista(), tarot_aula(int), tarot_marcar(int, boolean, boolean, text),
  conversa_particular(uuid), enviar_particular(uuid, text, jsonb), particulares(),
  mural_feed(text, timestamptz, uuid), mural_post(uuid),
  mural_publicar(text, text, jsonb, text), mural_apagar(uuid), mural_curtir(uuid, boolean), mural_comentarios_de(uuid),
  mural_comentar(uuid, text), mural_apagar_comentario(bigint), mural_denunciar(uuid, bigint, text),
  mural_denuncias_abertas(), mural_denuncia_resolver(bigint), perfil_de(uuid), meus_dados_sociais(),
  -- usadas pelas políticas do Storage e da conversa (rodam como a pessoa)
  sao_companheiros(uuid, uuid), bloqueio_entre(uuid, uuid), posso_ver_post(uuid), pode_ver_foto_mural(text), sala_par(uuid, uuid)
to authenticated;

commit;
