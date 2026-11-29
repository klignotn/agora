-- A doutrina de cada grau (palavra do selo, prática, fios de Dante e Agrippa, pergunta do diário,
-- prova do selo e tema da monografia) só aparece para quem já chegou ao grau.
--
-- Antes, a política "escada pública" liberava todas as linhas de grades para anon e authenticated,
-- com as colunas de doutrina incluídas: qualquer pessoa, mesmo sem login, lia pela API a palavra
-- do selo da Oitava. Agora:
--   * anon não lê nenhuma linha (a landing usa a escada escrita no próprio site);
--   * cada pessoa logada lê as linhas até o próprio grau (a equipe lê todas);
--   * graus_visiveis() devolve a escada inteira com a doutrina cortada acima do grau da pessoa,
--     para o portal mostrar os próximos graus trancados.
-- As funções do servidor são security definer e continuam lendo a tabela inteira.
-- Não mexe nas permissões por coluna, para o site já publicado continuar funcionando.
begin;

/** Grau de quem está logado (0 se não houver perfil). Security definer: authenticated não lê profiles.grade_level direto. */
create function meu_grau() returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select grade_level from profiles where id = auth.uid()), 0)
$$;
revoke execute on function meu_grau() from public, anon;
grant execute on function meu_grau() to authenticated;

drop policy "escada pública" on grades;
create policy "graus até o meu" on grades for select to authenticated using (level <= meu_grau() or is_staff());

/**
 * Todos os graus, no formato da tabela (as mesmas colunas de GRADE_COLUMNS em js/sb.js).
 * Nos graus acima do da pessoa, as colunas de doutrina vêm nulas.
 */
create function graus_visiveis() returns setof jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  meu    int     := meu_grau();
  equipe boolean := is_staff();
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  return query
    select case when g.level <= meu or equipe then d.cheio
                else d.cheio || jsonb_build_object(
                  'vice', null, 'word', null, 'word_meaning', null, 'dante', null, 'agrippa', null,
                  'practice', null, 'journal_question', null, 'seal_proof', null,
                  'monograph_theme', null, 'monograph_min_words', null, 'monograph_max_words', null)
           end
      from grades g
      cross join lateral (select jsonb_build_object(
        'level', g.level, 'name', g.name, 'meaning', g.meaning, 'sphere', g.sphere, 'symbol', g.symbol,
        'description', g.description, 'is_free', g.is_free, 'metal', g.metal, 'color', g.color, 'vice', g.vice,
        'word', g.word, 'word_meaning', g.word_meaning, 'office', g.office, 'magic_square', g.magic_square,
        'dante', g.dante, 'agrippa', g.agrippa, 'practice', g.practice, 'journal_question', g.journal_question,
        'seal_proof', g.seal_proof, 'min_moons', g.min_moons, 'requires_monograph', g.requires_monograph,
        'min_checkins', g.min_checkins, 'requires_readings', g.requires_readings, 'monograph_theme', g.monograph_theme,
        'monograph_min_words', g.monograph_min_words, 'monograph_max_words', g.monograph_max_words) as cheio) d
     order by g.level;
end;
$$;

revoke execute on function graus_visiveis() from public, anon;
grant execute on function graus_visiveis() to authenticated;

commit;
