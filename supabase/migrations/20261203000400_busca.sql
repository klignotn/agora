-- =====================================================================
-- Busca no portal: leituras, cadernos e aulas dos graus abertos para a pessoa, e as anotações e o
-- diário dela. Sem diferença de acento nem de maiúsculas ("simbolo" acha "Símbolo").
--
-- O acesso é o mesmo do portal: cada grau passa por grade_content(), então o que está trancado
-- (subgrau futuro ou assinatura) aparece só com título e o motivo, nunca com trecho do texto.
-- =====================================================================

create extension if not exists unaccent with schema extensions;

create function sem_acento(p text) returns text
language sql stable parallel safe set search_path = public, extensions as $$
  select lower(extensions.unaccent(coalesce(p, '')));
$$;

/** Um trecho de até ~220 caracteres em volta da primeira ocorrência, sem marcação de Markdown. */
create function trecho_busca(p_texto text, p_termo text) returns text
language plpgsql stable set search_path = public, extensions as $$
declare
  limpo text := regexp_replace(regexp_replace(coalesce(p_texto, ''), '[#>*_`]+', '', 'g'), '\s+', ' ', 'g');
  pos int := strpos(sem_acento(limpo), p_termo);
  ini int;
begin
  if pos = 0 then return left(limpo, 220); end if;
  ini := greatest(1, pos - 80);
  return case when ini > 1 then '…' else '' end || trim(substr(limpo, ini, 220))
      || case when ini + 220 <= length(limpo) then '…' else '' end;
end;
$$;

create function buscar_portal(p_termo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles;
  termo text := left(sem_acento(trim(coalesce(p_termo, ''))), 80);
  padrao text;
  nivel int;
  gc jsonb;
  leituras jsonb := '[]';
  cadernos jsonb := '[]';
  aulas jsonb := '[]';
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if length(termo) < 3 then return '[]'::jsonb; end if;
  padrao := '%' || replace(replace(replace(termo, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  for nivel in 0 .. me.grade_level loop
    gc := grade_content(nivel);

    leituras := leituras || coalesce((
      select jsonb_agg(jsonb_build_object(
               'tipo', 'leitura', 'id', r ->> 'id', 'grau', nivel, 'titulo', r ->> 'title', 'autor', r ->> 'author',
               'detalhe', concat_ws(' · ', r ->> 'excerpt', case when r ->> 'locked' is null then r ->> 'note' end),
               'trava', r ->> 'locked',
               'href', case when nivel = me.grade_level then 'portal.html#leitura-' || (r ->> 'id') end))
        from jsonb_array_elements(gc -> 'readings') r
       where sem_acento(concat_ws(' ', r ->> 'author', r ->> 'title', r ->> 'excerpt',
                                  case when r ->> 'locked' is null then r ->> 'note' end)) like padrao), '[]');

    -- Cadernos: título e resumo sempre; o texto inteiro só quando o caderno está aberto para a pessoa.
    cadernos := cadernos || coalesce((
      select jsonb_agg(jsonb_build_object(
               'tipo', 'caderno', 'id', t.id, 'grau', nivel,
               'titulo', concat_ws(' · ', x ->> 'code', x ->> 'title'),
               'detalhe', case when x ->> 'locked' is null and t.body is not null and sem_acento(t.body) like padrao
                               then trecho_busca(t.body, termo) else x ->> 'summary' end,
               'trava', x ->> 'locked',
               'href', case when x ->> 'locked' is null and t.body is not null then 'caderno.html?id=' || t.id end))
        from jsonb_array_elements(gc -> 'texts') x
        join texts t on t.id = (x ->> 'id')::uuid
       where sem_acento(concat_ws(' ', x ->> 'code', x ->> 'title', x ->> 'summary')) like padrao
          or (x ->> 'locked' is null and sem_acento(t.body) like padrao)), '[]');

    aulas := aulas || coalesce((
      select jsonb_agg(jsonb_build_object(
               'tipo', 'aula', 'id', l ->> 'id', 'grau', nivel, 'titulo', l ->> 'title', 'detalhe', l ->> 'description',
               'trava', l ->> 'locked',
               'href', case when nivel = me.grade_level then 'portal.html#aula-' || (l ->> 'id') end))
        from jsonb_array_elements(gc -> 'lessons') l
       where sem_acento(concat_ws(' ', l ->> 'title', l ->> 'description')) like padrao), '[]');
  end loop;

  return coalesce((select jsonb_agg(item) from (
    -- Do grau atual para os anteriores, até 15 de cada tipo.
    (select value as item from jsonb_array_elements(leituras) order by (value ->> 'grau')::int desc limit 15)
    union all
    (select value from jsonb_array_elements(cadernos) order by (value ->> 'grau')::int desc limit 15)
    union all
    (select value from jsonb_array_elements(aulas) order by (value ->> 'grau')::int desc limit 15)
    union all
    (select jsonb_build_object('tipo', 'anotacao', 'id', n.reading_id, 'grau', r.grade_level, 'titulo', r.title, 'autor', r.author,
              'detalhe', trecho_busca(n.body, termo), 'data', n.updated_at,
              'href', case when r.grade_level = me.grade_level then 'portal.html#nota-' || n.reading_id end)
       from reading_notes n join readings r on r.id = n.reading_id
      where n.profile_id = me.id and sem_acento(n.body) like padrao
      order by n.updated_at desc limit 15)
    union all
    (select jsonb_build_object('tipo', 'diario', 'id', j.id, 'grau', j.grade_level, 'titulo', coalesce(nullif(j.title, ''), 'Anotação do diário'),
              'detalhe', trecho_busca(concat_ws(' ', j.body, j.felt, j.intention), termo), 'data', j.date, 'href', 'perfil.html#diario')
       from journal_entries j
      where j.profile_id = me.id and sem_acento(concat_ws(' ', j.title, j.body, j.felt, j.intention)) like padrao
      order by j.date desc, j.created_at desc limit 15)
  ) s), '[]'::jsonb);
end;
$$;

revoke execute on function sem_acento(text), trecho_busca(text, text) from public, anon, authenticated;
revoke execute on function buscar_portal(text) from public, anon;
grant execute on function buscar_portal(text) to authenticated;
