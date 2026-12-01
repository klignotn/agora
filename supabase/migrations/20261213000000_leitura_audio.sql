-- Leitura em voz alta de uma leitura do grau (gravação da Ágora, bucket "textos").
-- Segue a regra do grau, como o áudio dos Cadernos: num grau gratuito, quem chegou ao subgrau ouve.
-- grade_content já leva a coluna nova (to_jsonb(r)) para quem pode ver a leitura.

alter table readings add column if not exists audio_path text;

create or replace function can_read_text_file(p_path text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  me        profiles;
  lvl       int;
  sub_pos   int;
  is_book   boolean := false;
  my_sub    int;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then return false; end if;
  if is_staff() then return true; end if;

  select grade_level, subgrade_position into lvl, sub_pos
    from texts where pdf_path = p_path or audio_path = p_path limit 1;
  if lvl is null then
    select grade_level, subgrade_position into lvl, sub_pos from readings where audio_path = p_path limit 1;
  end if;
  if lvl is null then
    select grade_level, subgrade_position into lvl, sub_pos from readings where pdf_path = p_path limit 1;
    is_book := lvl is not null;
  end if;
  if lvl is null or lvl > me.grade_level then return false; end if;

  my_sub := case when lvl < me.grade_level then 4 else subgrade_for(me.grade_level, me.grade_since) end;
  if coalesce(sub_pos, 1) > my_sub then return false; end if;
  if (is_book or not (select is_free from grades where level = lvl)) and not has_active_subscription() then
    return false;
  end if;
  return true;
end;
$$;
