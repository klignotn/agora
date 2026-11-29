-- A equipe (qualquer papel em staff_roles) tem acesso de assinante e vê o conteúdo de todos os
-- graus e subgraus, para preparar e conferir o material. A verificação diária de inadimplência
-- passa a rodar dentro do banco (antes era a Edge Function daily-check, que dependia de CRON_SECRET).

create or replace function has_active_subscription() returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff() or exists (select 1 from members where profile_id = auth.uid() and status = 'ativo');
$$;

/** Arquivos de textos e livros: a equipe abre todos. */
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

create or replace function grade_content(p_level int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me          profiles;
  my_sub      int;
  subscribed  boolean;
  free_grade  boolean;
  result      jsonb;
  equipe      boolean := is_staff();
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then
    raise exception 'Entre na sua conta.' using errcode = '28000';
  end if;
  if p_level > me.grade_level and not equipe then
    raise exception 'Este grau ainda não foi aberto para você.' using errcode = '42501';
  end if;

  -- Num grau já concluído, todos os subgraus estão liberados.
  my_sub := case when p_level < me.grade_level or equipe then 4 else subgrade_for(me.grade_level, me.grade_since) end;
  subscribed := has_active_subscription();
  select is_free into free_grade from grades where level = p_level;

  -- Em cada lista, "locked" é o motivo do bloqueio do item, ou null se ele está liberado.
  select jsonb_build_object(
    'grade', (select to_jsonb(g) - 'unlock_password_hash' from grades g where g.level = p_level),
    'subgrade', case when exists (select 1 from subgrades where grade_level = p_level) then my_sub end,
    'subscribed', subscribed,
    'needs_subscription', not free_grade,
    'subgrades', coalesce((
      select jsonb_agg(jsonb_build_object('position', s.position, 'name', s.name, 'meaning', s.meaning, 'practice_step', s.practice_step) order by s.position)
        from subgrades s where s.grade_level = p_level), '[]'::jsonb),

    'readings', coalesce((
      select jsonb_agg(
        case when x.locked is null and subscribed then to_jsonb(r) - 'created_at' || jsonb_build_object('locked', null)
             -- Leitura liberada, mas os links e PDFs dos livros são só para assinantes.
             when x.locked is null then to_jsonb(r) - 'created_at' - 'url' - 'pdf_path' || jsonb_build_object(
               'locked', null,
               'file_locked', case when r.url is not null or r.pdf_path is not null then 'assinatura' end)
             else jsonb_build_object('id', r.id, 'subgrade_position', r.subgrade_position, 'layer', r.layer,
                                     'author', r.author, 'title', r.title, 'excerpt', r.excerpt, 'locked', x.locked)
        end || jsonb_build_object('read', x.is_read)
        order by r.subgrade_position nulls first, r.layer, r.position)
      from readings r
      cross join lateral (select case
          when coalesce(r.subgrade_position, 1) > my_sub then 'subgrau'
          when not free_grade and not subscribed then 'assinatura'
        end as locked,
        exists (select 1 from reading_progress rp where rp.reading_id = r.id and rp.profile_id = me.id) as is_read) x
      where r.grade_level = p_level), '[]'::jsonb),

    'lessons', coalesce((
      select jsonb_agg(
        case when x.locked is null then to_jsonb(l) - 'created_at' || jsonb_build_object('locked', null)
             else jsonb_build_object('id', l.id, 'subgrade_position', l.subgrade_position, 'title', l.title,
                                     'description', l.description, 'duration_min', l.duration_min,
                                     'requires_subscription', l.requires_subscription, 'locked', x.locked)
        end order by l.subgrade_position nulls first, l.position)
      from lessons l
      cross join lateral (select case
          when coalesce(l.subgrade_position, 1) > my_sub then 'subgrau'
          when (not free_grade or l.requires_subscription) and not subscribed then 'assinatura'
        end as locked) x
      where l.grade_level = p_level), '[]'::jsonb),

    'texts', coalesce((
      select jsonb_agg(
        case when x.locked is null then to_jsonb(t) - 'created_at' || jsonb_build_object('locked', null)
             else jsonb_build_object('id', t.id, 'subgrade_position', t.subgrade_position, 'kind', t.kind,
                                     'code', t.code, 'title', t.title, 'summary', t.summary, 'locked', x.locked)
        end order by t.subgrade_position nulls first, t.position)
      from texts t
      cross join lateral (select case
          when coalesce(t.subgrade_position, 1) > my_sub then 'subgrau'
          when not free_grade and not subscribed then 'assinatura'
        end as locked) x
      where t.grade_level = p_level), '[]'::jsonb),

    'debates', coalesce((
      select jsonb_agg(
        case when x.locked is null then to_jsonb(d) - 'created_at' || jsonb_build_object('locked', null)
             else to_jsonb(d) - 'created_at' - 'link' || jsonb_build_object('locked', x.locked)
        end order by d.starts_at)
      from debates d
      cross join lateral (select case
          when coalesce(d.subgrade_position, 1) > my_sub then 'subgrau'
          when not free_grade and not subscribed then 'assinatura'
        end as locked) x
      where d.grade_level = p_level
        and d.starts_at > now() - interval '1 day'), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

-- ---------- Verificação diária de inadimplência, dentro do banco ----------

/**
 * Pausa quem passou 7 dias além do período pago (bolsistas integrais nunca): status inadimplente
 * e entrada na lista "remover do grupo". Mesma regra da antiga função daily-check.
 */
create function daily_check_members() returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  with pausados as (
    update members set status = 'inadimplente', updated_at = now()
     where status = 'ativo' and price > 0 and paid_until < today_br() - 7
    returning id
  )
  insert into removal_queue (member_id, reason) select id, 'inadimplente' from pausados;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function daily_check_members() from public, anon, authenticated;

-- Troca o agendamento: 9h de Brasília, sem depender de CRON_SECRET.
select cron.unschedule('agora-daily-check');
select cron.schedule('agora-daily-check', '0 12 * * *', $$select public.daily_check_members()$$);
