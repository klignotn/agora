-- Conversa: compartilhar coisas do portal na sala do grau ou da dupla.
-- Uma mensagem pode levar um anexo: o ofício completo do dia, uma insígnia, uma leitura, um caderno
-- ou um item de Magia na Prática. O cliente manda só o tipo e a referência ({tipo, ref}); o banco
-- confere que aquilo existe e é da pessoa (o ofício completo, a insígnia ganha) ou está ao alcance
-- do grau dela, e monta o cartão (título, detalhe e o link, sempre uma página do próprio portal).
-- Assim ninguém compartilha conquista que não tem nem link para fora.
begin;

alter table mensagens add column anexo jsonb;
alter table mensagens drop constraint mensagens_corpo_check;
alter table mensagens add constraint mensagens_corpo_check
  check (length(corpo) <= 2000 and (length(btrim(corpo)) > 0 or anexo is not null));

/** Monta o cartão do anexo a partir de {tipo, ref}; erro se não existir ou não for da pessoa. */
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
                  when 'tres_luas' then 'Três luas' else 'Etapa ' || substr(r.code, 7) || ' da prática' end,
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
  end if;
  raise exception 'Tipo de anexo desconhecido.' using errcode = '22023';
end;
$$;

drop function enviar_mensagem(text, uuid);

/** Manda uma mensagem, com anexo opcional ({tipo, ref}). Sem p_dupla, vai para a sala do próprio grau. */
create function enviar_mensagem(p_corpo text, p_dupla uuid default null, p_anexo jsonb default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  novo bigint;
  v_anexo jsonb := case when p_anexo is not null then montar_anexo(p_anexo) end;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if p_dupla is not null and not sou_da_dupla(p_dupla) then
    raise exception 'Esta dupla não é a sua atual.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_corpo, ''))) = 0 and v_anexo is null then raise exception 'Escreva a mensagem.' using errcode = '22023'; end if;
  if length(coalesce(p_corpo, '')) > 2000 then raise exception 'A mensagem passa de 2000 caracteres.' using errcode = '22023'; end if;
  if (select count(*) from mensagens where autor = auth.uid() and criada_em > now() - interval '1 hour') >= 30 then
    raise exception 'Muitas mensagens em pouco tempo. Espere um pouco.' using errcode = '22023';
  end if;
  insert into mensagens (grau, dupla, autor, corpo, anexo)
  values (case when p_dupla is null then meu_grau() end, p_dupla, auth.uid(), btrim(coalesce(p_corpo, '')), v_anexo)
  returning id into novo;
  return novo;
end;
$$;

-- conversa(): a mesma, agora devolvendo o anexo (some junto quando a mensagem é apagada).
create or replace function conversa(p_dupla uuid default null, p_grau int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  g int;
  v_sala text;
  antes timestamptz;
  equipe boolean := has_role(array['acolhimento']);
  lista jsonb;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if p_dupla is not null then
    if not sou_da_dupla(p_dupla) then raise exception 'Esta dupla não é a sua atual.' using errcode = '42501'; end if;
    v_sala := 'dupla:' || p_dupla;
  else
    g := case when equipe and p_grau is not null then p_grau else meu_grau() end;
    v_sala := 'grau:' || g;
  end if;
  select l.lida_em into antes from mensagens_lidas l where l.profile_id = auth.uid() and l.sala = v_sala;
  select coalesce(jsonb_agg(x order by (x ->> 'id')::bigint), '[]'::jsonb) into lista from (
    select jsonb_build_object(
             'id', m.id, 'criada_em', m.criada_em, 'minha', m.autor = auth.uid(),
             'nome', coalesce(nullif(p.nickname, ''), p.name), 'avatar_path', p.avatar_path,
             'corpo', case when m.apagada_em is null then nullif(m.corpo, '') end,
             'anexo', case when m.apagada_em is null then m.anexo end,
             'apagada', m.apagada_em is not null,
             'pode_apagar', m.apagada_em is null and (m.autor = auth.uid() or (m.grau is not null and equipe)),
             'nova', m.autor <> auth.uid() and (antes is null or m.criada_em > antes)) as x
      from mensagens m join profiles p on p.id = m.autor
     where (p_dupla is not null and m.dupla = p_dupla) or (p_dupla is null and m.grau = g)
     order by m.id desc limit 200) s;
  insert into mensagens_lidas (profile_id, sala, lida_em) values (auth.uid(), v_sala, now())
  on conflict (profile_id, sala) do update set lida_em = excluded.lida_em;
  return jsonb_build_object('sala', v_sala, 'grau', g, 'dupla', p_dupla, 'mensagens', lista);
end;
$$;

revoke execute on function montar_anexo(jsonb), enviar_mensagem(text, uuid, jsonb) from public, anon;
grant execute on function montar_anexo(jsonb), enviar_mensagem(text, uuid, jsonb) to authenticated;

commit;
