-- Fase 5: medidas de engajamento e lembretes por e-mail.
--
-- * text_opens: quem abriu o PDF ou o áudio de um texto da Ágora (para medir quem lê o texto do mês).
-- * staff_metrics(): engajamento para o fundador (aba Financeiro do painel).
-- * send_reminders(): lembretes diários na fila de e-mails (novo texto do mês, roda da semana,
--   prazo de avaliação e prazo da prova). Agendado às 9h de Brasília; a fila sai pela Resend.
-- * Quem é sorteado para avaliar uma prova recebe um e-mail.

create table text_opens (
  id          bigint generated always as identity primary key,
  profile_id  uuid not null references profiles (id) on delete cascade,
  text_id     uuid not null references texts (id) on delete cascade,
  kind        text not null default 'pdf' check (kind in ('pdf', 'audio')),
  opened_at   timestamptz not null default now()
);
create index text_opens_idx on text_opens (opened_at desc);
alter table text_opens enable row level security;

/** Registra a abertura de um texto (só se a pessoa tem acesso a ele). */
create function log_text_open(p_text uuid, p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare
  caminho text;
begin
  select case when p_kind = 'audio' then audio_path else pdf_path end into caminho from texts where id = p_text;
  if caminho is null or not can_read_text_file(caminho) then return; end if;
  insert into text_opens (profile_id, text_id, kind) values (auth.uid(), p_text, case when p_kind = 'audio' then 'audio' else 'pdf' end);
end;
$$;

/** Engajamento (só fundador). */
create function staff_metrics() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array[]::text[]);
  return jsonb_build_object(
    'ativos_portal', (select count(*) from profiles where grade_level >= 1),
    'leram_texto_mes', (select count(distinct profile_id) from text_opens where opened_at > now() - interval '30 days'),
    'marcaram_leitura', (select count(distinct profile_id) from reading_progress where read_at > now() - interval '30 days'),
    'conversas_semana', (select count(*) from seal_checkins where week_start = week_start_br()),
    'provas_abertas', (select count(*) from member_monographs where status in ('enviada', 'em_leitura')),
    'provas_passa', (select count(*) from member_monographs where status = 'passa'),
    'provas_ainda_nao', (select count(*) from member_monographs where status = 'ainda_nao'));
end;
$$;

-- ---------- E-mail para quem é sorteado ----------

create function on_review_assigned() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform queue_email(new.reviewer_id, 'Uma prova espera a sua leitura',
    format(E'Você foi sorteado para ler uma prova do %s. A leitura é anônima e o prazo é %s.\n\nAbra o portal da Ágora em "Avaliar" para ler e responder "passa" ou "ainda não", com perguntas ao autor.',
           (select case when m.grade_level = 8 then 'Oitava' else 'Grau ' || m.grade_level end from member_monographs m where m.id = new.monograph_id),
           to_char(new.due_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY')),
    'avaliacao:' || new.id);
  return null;
end;
$$;
create trigger monograph_reviews_assigned after insert on monograph_reviews for each row execute function on_review_assigned();

-- ---------- Lembretes diários ----------

create function send_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare
  hoje  date := today_br();
  n     int := 0;
  r     record;
  chave text;
  selo  date;
begin
  -- 1) Novo texto do mês: no dia seguinte a cada lua cheia, para quem está do Grau I ao VII.
  if exists (select 1 from meetings where date = hoje - 1) then
    for r in
      select p.id, p.grade_level, subgrade_for(p.grade_level, p.grade_since) as sub
        from profiles p where p.grade_level between 1 and 7
    loop
      chave := format('texto-mes:%s:%s', hoje - 1, r.id);
      continue when exists (select 1 from email_outbox where kind = chave);
      perform queue_email(r.id, 'Abriu um novo subgrau',
        format(E'Com a lua cheia de %s abriu o subgrau %s.%s do seu grau.%s\n\nO texto, a leitura central e a prática do mês estão no portal, em "Este mês".',
               to_char(hoje - 1, 'DD/MM'), r.grade_level, r.sub,
               coalesce(E'\n\nTexto do mês: ' || (select concat_ws(' · ', t.code, t.title) from texts t
                                                    where t.grade_level = r.grade_level and t.subgrade_position = r.sub order by t.position limit 1), '')),
        chave);
      n := n + 1;
    end loop;
  end if;

  -- 2) Roda da semana: debates nas próximas 48 horas, para quem está naquele grau.
  for r in
    select d.id as debate, d.title, d.starts_at, p.id
      from debates d join profiles p on p.grade_level = d.grade_level
     where d.starts_at between now() and now() + interval '48 hours'
  loop
    chave := format('roda:%s:%s', r.debate, r.id);
    continue when exists (select 1 from email_outbox where kind = chave);
    perform queue_email(r.id, 'Roda de conversa desta semana',
      format(E'%s: %s, às %s (horário de Brasília).\n\nO link da sala está no portal.', r.title,
             to_char(r.starts_at at time zone 'America/Sao_Paulo', 'DD/MM'), to_char(r.starts_at at time zone 'America/Sao_Paulo', 'HH24"h"MI')),
      chave);
    n := n + 1;
  end loop;

  -- 3) Prazo de avaliação: leituras sem decisão que vencem em até 2 dias.
  for r in
    select mr.id, mr.reviewer_id, mr.due_at from monograph_reviews mr
     where mr.verdict is null and mr.replaced_at is null and mr.due_at between now() and now() + interval '2 days'
  loop
    chave := 'prazo-avaliacao:' || r.id;
    continue when exists (select 1 from email_outbox where kind = chave);
    perform queue_email(r.reviewer_id, 'A leitura da prova vence em breve',
      format(E'A prova que você está lendo vence em %s. Abra "Avaliar" no portal para responder.',
             to_char(r.due_at at time zone 'America/Sao_Paulo', 'DD/MM')),
      chave);
    n := n + 1;
  end loop;

  -- 4) Prazo da prova: 14 dias antes de cada selo, para quem precisa da prova e ainda não enviou.
  select min(date) into selo from meetings where date between hoje and hoje + 14 and name ~* 'selo|oitava';
  if selo is not null then
    for r in
      select p.id, p.grade_level from profiles p join grades g on g.level = p.grade_level
       where g.requires_monograph and p.grade_level between 1 and 7
         and not exists (select 1 from member_monographs m where m.profile_id = p.id and m.grade_level = p.grade_level
                           and m.status in ('enviada', 'em_leitura', 'passa'))
    loop
      chave := format('prazo-prova:%s:%s', selo, r.id);
      continue when exists (select 1 from email_outbox where kind = chave);
      perform queue_email(r.id, 'O próximo selo está chegando',
        format(E'O próximo selo é em %s. Para subir de grau, a prova do seu grau precisa estar enviada a tempo de ser lida.\n\nVocê escreve e envia a monografia no seu perfil, em "Minhas monografias".',
               to_char(selo, 'DD/MM')),
        chave);
      n := n + 1;
    end loop;
  end if;
  return n;
end;
$$;

-- ---------- Permissões e agenda ----------

create policy "minhas aberturas" on text_opens for select to authenticated using (profile_id = auth.uid());
grant select on text_opens to authenticated;

revoke execute on function on_review_assigned(), send_reminders() from public, anon, authenticated;
revoke execute on function log_text_open(uuid, text), staff_metrics() from public, anon;
grant execute on function log_text_open(uuid, text), staff_metrics() to authenticated;

-- Lembretes às 9h de Brasília (12h UTC).
select cron.schedule('agora-lembretes', '0 12 * * *', $$select public.send_reminders()$$);
