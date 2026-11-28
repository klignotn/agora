-- Fase 3: subida de grau automática e avaliação das provas.
--
-- * Requisitos de cada grau no banco (luas, leituras centrais, prova com "passa", conversas da dupla,
--   assinatura) em requirements_for(); my_requirements() mostra os da conta logada.
-- * Prova enviada → dois avaliadores sorteados entre voluntários de grau acima, sem padrinho,
--   irmão de selo nem quem já avaliou a pessoa. Leitura anônima; terceiro avaliador em caso de empate.
-- * Rotina diária: na data de um selo (tabela meetings), promove quem cumpriu tudo, registra o
--   histórico, sorteia as novas duplas e põe um e-mail na fila. A senha de grau deixa de existir.

alter table grades add column requires_readings boolean not null default true;
alter table grades drop column unlock_password_hash;
grant select (requires_readings) on grades to anon, authenticated;

-- ---------- Funções internas podem mexer nas provas sem passar pela regra do autor ----------

create or replace function guard_member_monograph() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  staff boolean := coalesce((select is_staff from profiles where id = auth.uid()), false);
  sistema boolean := coalesce(current_setting('agora.sistema', true), '') = 'on';
begin
  new.updated_at := now();
  if auth.uid() is null or staff or sistema then
    if new.status in ('passa', 'ainda_nao') and old.status is distinct from new.status then
      new.reviewed_at := now();
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('rascunho', 'enviada') then
      raise exception 'Status inválido.' using errcode = '42501';
    end if;
    if new.grade_level > (select grade_level from profiles where id = auth.uid()) then
      raise exception 'Este grau ainda não foi aberto para você.' using errcode = '42501';
    end if;
  else
    if old.status not in ('rascunho', 'ainda_nao') then
      raise exception 'Esta monografia já foi enviada e não pode mais ser alterada.' using errcode = '42501';
    end if;
    if new.status not in ('rascunho', 'enviada') then
      raise exception 'Status inválido.' using errcode = '42501';
    end if;
    new.grade_level := old.grade_level;
  end if;

  if new.status = 'enviada' then
    if length(trim(new.title)) = 0 or (length(trim(new.body)) < 200 and new.file_path is null) then
      raise exception 'Para enviar, dê um título e escreva o texto (ou anexe o arquivo).' using errcode = '23514';
    end if;
    new.submitted_at := now();
    new.feedback := null;
  end if;
  return new;
end;
$$;

-- ---------- Fila de e-mails (enviados pela Resend, se configurada) ----------

create table email_outbox (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid references profiles (id) on delete cascade,
  to_email    text not null,
  subject     text not null,
  body        text not null,
  kind        text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  error       text
);
alter table email_outbox enable row level security;

/** Põe um e-mail na fila para uma conta. */
create function queue_email(p_profile uuid, p_subject text, p_body text, p_kind text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  destino text;
begin
  select email into destino from auth.users where id = p_profile;
  if destino is not null then
    insert into email_outbox (profile_id, to_email, subject, body, kind) values (p_profile, destino, p_subject, p_body, p_kind);
  end if;
end;
$$;

-- ---------- Requisitos ----------

/** Requisitos para sair do grau atual. Cada item: { key, label, done, detail }. */
create function requirements_for(p_profile uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me        profiles;
  g         grades;
  nxt       grades;
  moons     int;
  total     int;
  done_n    int;
  mono      text;
  conversas int;
  selo      date;
  items     jsonb := '[]'::jsonb;
begin
  select * into me from profiles where id = p_profile;
  if me.id is null then return null; end if;
  select * into g from grades where level = me.grade_level;
  select * into nxt from grades where level = me.grade_level + 1;
  if nxt.level is null then
    return jsonb_build_object('next', null, 'items', items, 'ready', false, 'next_date', null);
  end if;

  moons := moons_since(me.grade_since);
  if g.min_moons > 0 then
    items := items || jsonb_build_object('key', 'luas', 'done', moons >= g.min_moons,
      'label', format('Pelo menos %s luas cheias no grau', g.min_moons),
      'detail', format('%s de %s', least(moons, g.min_moons), g.min_moons));
  end if;

  if g.requires_readings then
    select count(*), count(rp.reading_id) into total, done_n
      from readings r
      left join reading_progress rp on rp.reading_id = r.id and rp.profile_id = me.id
     where r.grade_level = me.grade_level and r.layer = 'central';
    if total > 0 then
      items := items || jsonb_build_object('key', 'leituras', 'done', done_n >= total,
        'label', 'Leituras centrais do grau marcadas como lidas', 'detail', format('%s de %s', done_n, total));
    end if;
  end if;

  if g.requires_monograph then
    select status into mono from member_monographs
     where profile_id = me.id and grade_level = me.grade_level
     order by case status when 'passa' then 0 when 'em_leitura' then 1 when 'enviada' then 2
                          when 'ainda_nao' then 3 else 4 end
     limit 1;
    items := items || jsonb_build_object('key', 'monografia', 'done', coalesce(mono = 'passa', false),
      'label', 'Prova do grau (monografia) com "passa"',
      'detail', case mono
        when 'passa' then 'Passa'
        when 'em_leitura' then 'Em leitura pelos avaliadores'
        when 'enviada' then 'Enviada, aguardando avaliadores'
        when 'ainda_nao' then 'Devolvida com "ainda não": reveja e envie de novo'
        when 'rascunho' then 'Rascunho, ainda não enviada'
        else 'Ainda não começada' end);
  end if;

  if g.min_checkins > 0 then
    select count(*) into conversas from seal_checkins c
     where c.profile_id = me.id
       and c.group_id in (select group_id from relationships where kind = 'irmao_selo' and grade_level = me.grade_level
                            and me.id in (member_a, member_b));
    items := items || jsonb_build_object('key', 'conversas', 'done', conversas >= g.min_checkins,
      'label', format('Conversas semanais com a dupla (%s)', g.min_checkins),
      'detail', format('%s de %s', least(conversas, g.min_checkins), g.min_checkins));
  end if;

  if not nxt.is_free then
    items := items || jsonb_build_object('key', 'assinatura',
      'done', exists (select 1 from members where profile_id = me.id and status = 'ativo'),
      'label', 'Assinatura ativa', 'detail', 'Exigida do Grau II em diante');
  end if;

  -- Data da próxima subida: Grau 0 sobe em qualquer encontro (Porta de Prata); os outros, no selo.
  select min(date) into selo from meetings
   where date >= today_br() and (me.grade_level = 0 or name ~* 'selo|oitava');

  return jsonb_build_object(
    'next', jsonb_build_object('level', nxt.level, 'name', nxt.name, 'sphere', nxt.sphere, 'symbol', nxt.symbol),
    'items', items,
    'ready', not exists (select 1 from jsonb_array_elements(items) i where (i ->> 'done') = 'false'),
    'next_date', selo
  );
end;
$$;

create or replace function my_requirements() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  return requirements_for(auth.uid());
end;
$$;

-- ---------- Avaliação das provas ----------

create table monograph_reviews (
  id             uuid primary key default gen_random_uuid(),
  monograph_id   uuid not null references member_monographs (id) on delete cascade,
  reviewer_id    uuid not null references profiles (id) on delete cascade,
  assigned_at    timestamptz not null default now(),
  due_at         timestamptz not null default now() + interval '14 days',
  verdict        text check (verdict in ('passa', 'ainda_nao')),
  comment        text check (length(comment) <= 5000),
  decided_at     timestamptz,
  replaced_at    timestamptz,           -- reatribuída pela equipe (não conta mais)
  unique (monograph_id, reviewer_id)
);
create index monograph_reviews_reviewer_idx on monograph_reviews (reviewer_id) where verdict is null and replaced_at is null;
alter table monograph_reviews enable row level security;

/** Atualiza o status de uma prova pelo próprio sistema (sem a regra do autor). */
create function set_monograph_status(p_monograph uuid, p_status text, p_feedback text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('agora.sistema', 'on', true);
  update member_monographs
     set status = p_status, feedback = coalesce(p_feedback, feedback)
   where id = p_monograph;
  perform set_config('agora.sistema', '', true);
end;
$$;

/**
 * Sorteia p_count avaliadores para uma prova: voluntários de grau acima do grau da prova, sem
 * vínculo (padrinho ou irmão de selo) com o autor, que nunca avaliaram o autor. Prefere quem
 * tem menos provas abertas. Devolve quantos foram sorteados.
 */
create function assign_reviewers(p_monograph uuid, p_count int default 2) returns int
language plpgsql security definer set search_path = public as $$
declare
  mono  member_monographs;
  n     int;
begin
  select * into mono from member_monographs where id = p_monograph;
  if mono.id is null then return 0; end if;

  insert into monograph_reviews (monograph_id, reviewer_id)
  select mono.id, p.id
    from profiles p
   where p.reviewer_volunteer
     and p.grade_level > mono.grade_level
     and p.id <> mono.profile_id
     and not exists (select 1 from relationships r
                      where (r.member_a = p.id and r.member_b = mono.profile_id) or (r.member_b = p.id and r.member_a = mono.profile_id))
     and not exists (select 1 from monograph_reviews mr join member_monographs mm on mm.id = mr.monograph_id
                      where mr.reviewer_id = p.id and mm.profile_id = mono.profile_id)
   order by (select count(*) from monograph_reviews o where o.reviewer_id = p.id and o.verdict is null and o.replaced_at is null),
            random()
   limit p_count;
  get diagnostics n = row_count;

  if n > 0 and mono.status = 'enviada' then
    perform set_monograph_status(mono.id, 'em_leitura');
  end if;
  return n;
end;
$$;

-- Prova enviada → sorteia os dois avaliadores na hora.
create function on_monograph_submitted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'enviada' and (tg_op = 'INSERT' or old.status is distinct from 'enviada') then
    perform assign_reviewers(new.id, 2);
  end if;
  return null;
end;
$$;

create trigger member_monographs_submitted
  after insert or update of status on member_monographs
  for each row execute function on_monograph_submitted();

/** Fecha a avaliação quando há decisão: dois iguais, ou maioria entre três. */
create function evaluate_monograph(p_monograph uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  ativos    int;
  decididos int;
  passa     int;
  final     text;
  devolutiva text;
  autor     uuid;
  titulo    text;
begin
  select count(*), count(verdict), count(*) filter (where verdict = 'passa')
    into ativos, decididos, passa
    from monograph_reviews where monograph_id = p_monograph and replaced_at is null;

  if decididos < 2 or decididos < ativos then return; end if;
  if decididos = 2 and passa = 1 then
    -- Empate: sorteia um terceiro avaliador.
    perform assign_reviewers(p_monograph, 1);
    return;
  end if;
  final := case when passa * 2 > decididos then 'passa' else 'ainda_nao' end;

  select string_agg(format('Leitura %s (%s):%s%s', rn, case verdict when 'passa' then 'passa' else 'ainda não' end,
                           E'\n', coalesce(comment, '')), E'\n\n' order by rn)
    into devolutiva
    from (select verdict, comment, row_number() over (order by decided_at) as rn
            from monograph_reviews where monograph_id = p_monograph and replaced_at is null and verdict is not null) x;

  perform set_monograph_status(p_monograph, final, devolutiva);

  select profile_id, title into autor, titulo from member_monographs where id = p_monograph;
  perform queue_email(autor,
    case final when 'passa' then 'Sua prova passou' else 'Sua prova voltou com perguntas' end,
    format(E'A avaliação da sua monografia "%s" terminou: %s.\n\nA devolutiva dos leitores está no seu perfil, em Minhas monografias.',
           titulo, case final when 'passa' then 'passa' else 'ainda não' end),
    'prova');
end;
$$;

/** O avaliador decide: "passa" ou "ainda não", com comentário. */
create function submit_review(p_review uuid, p_verdict text, p_comment text) returns void
language plpgsql security definer set search_path = public as $$
declare
  rv monograph_reviews;
begin
  select * into rv from monograph_reviews where id = p_review;
  if rv.id is null or rv.reviewer_id <> auth.uid() then
    raise exception 'Esta avaliação não é sua.' using errcode = '42501';
  end if;
  if rv.verdict is not null or rv.replaced_at is not null then
    raise exception 'Esta avaliação já foi encerrada.' using errcode = '42501';
  end if;
  if p_verdict not in ('passa', 'ainda_nao') then
    raise exception 'Escolha "passa" ou "ainda não".' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_comment, ''))) < 20 then
    raise exception 'Escreva um comentário com pelo menos 20 caracteres (perguntas ao autor ajudam).' using errcode = '22023';
  end if;
  update monograph_reviews set verdict = p_verdict, comment = trim(p_comment), decided_at = now() where id = p_review;
  perform evaluate_monograph(rv.monograph_id);
end;
$$;

/** Provas atribuídas à conta logada, sem o nome do autor. */
create function my_reviews() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'assigned_at', r.assigned_at, 'due_at', r.due_at, 'verdict', r.verdict, 'comment', r.comment,
    'decided_at', r.decided_at, 'grade_level', m.grade_level, 'title', m.title, 'body', m.body,
    'file_path', m.file_path, 'submitted_at', m.submitted_at, 'status', m.status
  ) order by (r.verdict is not null), r.due_at), '[]'::jsonb)
  from monograph_reviews r
  join member_monographs m on m.id = r.monograph_id
  where r.reviewer_id = auth.uid() and r.replaced_at is null;
$$;

/** O avaliador pode abrir o arquivo anexado da prova que está lendo. */
create function can_review_file(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from monograph_reviews r join member_monographs m on m.id = r.monograph_id
                  where r.reviewer_id = auth.uid() and r.replaced_at is null and m.file_path = p_path);
$$;

create policy "avaliador lê a prova" on storage.objects for select to authenticated
  using (bucket_id = 'monografias' and public.can_review_file(name));

-- ---------- Promoção na data do selo ----------

/**
 * Promove quem cumpriu os requisitos na data de um encontro (padrão: hoje, em Brasília).
 * Grau 0 → I em qualquer encontro (Porta de Prata); do Grau I em diante, só em selo.
 * Sorteia as duplas das novas turmas e põe um e-mail na fila. Devolve quantos subiram.
 */
create function promote_due(p_date date default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  dia       date := coalesce(p_date, today_br());
  tem_selo  boolean;
  pessoa    record;
  total     int := 0;
  niveis    int[] := '{}';
  nv        int;
begin
  if not exists (select 1 from meetings where date = dia) then return 0; end if;
  tem_selo := exists (select 1 from meetings where date = dia and name ~* 'selo|oitava');

  for pessoa in
    select p.id, p.grade_level from profiles p
     where p.grade_level < 8 and (p.grade_level = 0 or tem_selo)
       and (p.grade_since at time zone 'America/Sao_Paulo')::date < dia
  loop
    if coalesce((requirements_for(pessoa.id) ->> 'ready')::boolean, false) then
      perform set_config('agora.grade_reason', 'selo', true);
      update profiles set grade_level = pessoa.grade_level + 1 where id = pessoa.id;
      total := total + 1;
      niveis := array_append(niveis, pessoa.grade_level + 1);
      perform queue_email(pessoa.id,
        format('Você subiu para o %s', case when pessoa.grade_level + 1 = 8 then 'Oitava' else 'Grau ' || (pessoa.grade_level + 1) end),
        format(E'No encontro de %s você cumpriu os requisitos e passou para o grau seguinte.\n\nO portal já mostra as novas leituras, a sua nova dupla e o que vem pela frente.',
               to_char(dia, 'DD/MM/YYYY')),
        'promocao');
    end if;
  end loop;
  perform set_config('agora.grade_reason', '', true);

  -- Novas turmas: sorteio das duplas (Grau I a VII).
  if coalesce(array_length(niveis, 1), 0) = 0 then return total; end if;
  foreach nv in array (select array_agg(distinct x) from unnest(niveis) x) loop
    if nv between 1 and 7 then perform draw_seal_siblings(nv, today_br()); end if;
  end loop;
  return total;
end;
$$;

-- ---------- Permissões ----------

create policy "minhas avaliações" on monograph_reviews for select to authenticated using (reviewer_id = auth.uid());
grant select on monograph_reviews to authenticated;

revoke execute on function queue_email(uuid, text, text, text), requirements_for(uuid), set_monograph_status(uuid, text, text),
  assign_reviewers(uuid, int), on_monograph_submitted(), evaluate_monograph(uuid), promote_due(date)
  from public, anon, authenticated;
revoke execute on function submit_review(uuid, text, text), my_reviews(), can_review_file(text) from public, anon;
grant execute on function submit_review(uuid, text, text), my_reviews(), can_review_file(text) to authenticated;

-- ---------- Envio da fila de e-mails pela Resend ----------
-- Para ligar: guarde a chave da Resend no Vault com o nome resend_api_key
--   (select vault.create_secret('re_…', 'resend_api_key');)
-- e, se quiser, o remetente em settings (key 'email_from', ex.: 'Ágora <contato@novaagora.org>').
-- Sem a chave, os e-mails ficam na fila e saem quando ela for configurada.

create function send_pending_emails() returns int
language plpgsql security definer set search_path = public as $$
declare
  chave     text;
  remetente text;
  m         record;
  n         int := 0;
begin
  select decrypted_secret into chave from vault.decrypted_secrets where name = 'resend_api_key';
  if chave is null then return 0; end if;
  select value into remetente from settings where key = 'email_from';
  remetente := coalesce(remetente, 'Ágora <nao-responda@novaagora.org>');
  for m in select * from email_outbox where sent_at is null and error is null order by created_at limit 50 loop
    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || chave, 'Content-Type', 'application/json'),
      body := jsonb_build_object('from', remetente, 'to', jsonb_build_array(m.to_email), 'subject', m.subject, 'text', m.body)
    );
    update email_outbox set sent_at = now() where id = m.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function send_pending_emails() from public, anon, authenticated;

-- Promoção às 21h30 de Brasília (00h30 UTC), depois do rito; e-mails a cada 10 minutos.
select cron.schedule('agora-promocao', '30 0 * * *', $$select public.promote_due()$$);
select cron.schedule('agora-emails', '*/10 * * * *', $$select public.send_pending_emails()$$);
