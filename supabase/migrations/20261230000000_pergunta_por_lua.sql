-- As quatro luas do Grau I passam a dizer, no portal, o mesmo que o Grimório dos Sete Selos (Livro I): o que se
-- faz em cada lua (quadro da página 25) e a pergunta do diário de cada uma (quadro da página 45). Antes, os passos
-- eram anteriores ao livro, e a mesma pergunta valia para o grau inteiro. A pergunta do grau continua em grades:
-- é a da monografia e a que vale onde a lua ainda não tem a sua.

alter table subgrades add column journal_question text;   -- a pergunta do diário nesta lua

update subgrades s set practice_step = v.passo, journal_question = v.pergunta
from (values
  (1, 'Limpar o altar, a casa e o corpo. Firmar o horário.', 'O que eu deixo na porta?'),
  (2, 'Receber a chave e o rito. Aprender a abrir e fechar.', 'Que porta eu pedi para abrir?'),
  (3, 'Olhar o sigilo e os sonhos. Selar o que se viu.', 'O que eu pedi para ver?'),
  (4, 'Tecer a coroa de nove nós. Consagrar o talismã.', 'O que ficou firme em mim?')
) as v(position, passo, pergunta)
where s.grade_level = 1 and s.position = v.position;

/** A pergunta do diário no mês da pessoa: a da lua ou, sem ela, a do grau. */
create function pergunta_do_mes(p_level int, p_sub int) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select s.journal_question from subgrades s where s.grade_level = p_level and s.position = p_sub),
                  (select g.journal_question from grades g where g.level = p_level));
$$;
revoke execute on function pergunta_do_mes(int, int) from public, anon, authenticated;

-- Igual à anterior, com a pergunta de cada lua em "subgrades".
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
      select jsonb_agg(jsonb_build_object('position', s.position, 'name', s.name, 'meaning', s.meaning, 'practice_step', s.practice_step,
                                          'journal_question', s.journal_question) order by s.position)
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
        case when x.locked is null then to_jsonb(t) - 'created_at' - 'body' || jsonb_build_object('locked', null, 'has_body', t.body is not null)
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

-- Igual à anterior; a "Pergunta do mês" do e-mail da dupla passa a ser a da lua.
create or replace function pair_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare
  agora   timestamp := now() at time zone 'America/Sao_Paulo';
  r       record;
  pessoa  uuid;
  chave   text;
  pergunta text;
  n       int := 0;
begin
  for r in
    select distinct on (group_id) group_id, weekday, time_local, call_url, grade_level
      from relationships
     where kind = 'irmao_selo' and ended_at is null and weekday is not null and time_local is not null
       and weekday = extract(dow from agora)::int
       and time_local - agora::time between interval '0 minutes' and interval '60 minutes'
     order by group_id, schedule_at desc nulls last
  loop
    chave := format('dupla-hora:%s:%s', r.group_id, week_start_br());
    pergunta := coalesce((select pergunta_do_mes(p.grade_level, subgrade_for(p.grade_level, p.grade_since))
                            from relationships x join profiles p on p.id = x.member_a
                           where x.group_id = r.group_id and x.ended_at is null limit 1),
                         'O que a leitura e a prática deste mês mudaram em você?');
    for pessoa in select member_a from relationships where group_id = r.group_id and ended_at is null
                  union select member_b from relationships where group_id = r.group_id and ended_at is null loop
      continue when exists (select 1 from email_outbox where kind = chave and profile_id = pessoa);
      perform queue_email(pessoa, format('Conversa da dupla às %s', to_char(r.time_local, 'HH24"h"MI')),
        format(E'Daqui a pouco, às %s, é a conversa semanal de 20 minutos com a sua dupla.\n\n%s\n\nPergunta do mês: %s\n\nRoteiro: o que você leu? O que praticou? Onde travou?\n\nhttps://novaagora.org/portal.html#dupla',
               to_char(r.time_local, 'HH24"h"MI'),
               case when r.call_url is not null then 'Sala: ' || r.call_url else 'A sala ainda não foi combinada: cole o link no portal.' end,
               pergunta),
        chave);
      n := n + 1;
    end loop;
  end loop;

  if extract(hour from agora) between 9 and 20 then
    for r in
      select group_id from relationships
       where kind = 'irmao_selo' and ended_at is null
       group by group_id
      having min(started_at) <= now() - interval '14 days'
         and not exists (select 1 from seal_checkins c where c.group_id = relationships.group_id and c.kind = 'dupla'
                           and c.week_start >= week_start_br() - 14)
    loop
      for pessoa in select member_a from relationships where group_id = r.group_id and ended_at is null
                    union select member_b from relationships where group_id = r.group_id and ended_at is null loop
        continue when exists (select 1 from email_outbox where kind = 'dupla-parada:' || r.group_id
                                and profile_id = pessoa and created_at > now() - interval '14 days');
        perform queue_email(pessoa, 'A conversa da dupla parou?',
          E'Faz duas semanas que a sua dupla não registra uma conversa. Acontece.\n\nSe for só a correria, combinem um horário fixo no portal: a gente manda um lembrete uma hora antes.\n\nSe a dupla não está funcionando, você pode pedir troca, sem precisar explicar o motivo. Ninguém é avaliado por isso.\n\nhttps://novaagora.org/portal.html#dupla',
          'dupla-parada:' || r.group_id);
        n := n + 1;
      end loop;
    end loop;
  end if;
  return n;
end;
$$;
