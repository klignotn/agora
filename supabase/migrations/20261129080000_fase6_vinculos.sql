-- Fase 6: convites com validade, padrinho com três encontros, dupla com horário e sala fixos,
-- e a monografia do grau (uma por grau, do I ao VII, com tema, tamanho, prazo e quatro critérios).
--
-- * invites: até 3 convites abertos por pessoa (Grau III em diante, ou equipe), válidos por 30 dias.
--   O código informado na assinatura fica guardado e vira padrinho quando o pagamento é confirmado.
-- * seal_checkins ganha kind: 'dupla' (uma conversa por semana ISO por dupla) e 'padrinho'
--   (os três encontros do Grau I, step 1 a 3, com group_id = id do vínculo).
-- * relationships: dia da semana, hora e sala fixa da conversa semanal; o texto livre antigo fica
--   em meeting_day_legacy.
-- * grades: tema e tamanho da monografia; monograph_reviews: os quatro critérios do "passa".

-- =====================================================================
-- Convites
-- =====================================================================

create table invites (
  code        text primary key,
  sponsor_id  uuid not null references profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '30 days',
  used_by     uuid references profiles (id) on delete set null,
  used_at     timestamptz
);
create index invites_sponsor_idx on invites (sponsor_id);
alter table invites enable row level security;

-- Código informado na assinatura, à espera do pagamento confirmado.
alter table profiles add column pending_invite text;

create or replace function new_invite_code() returns text
language plpgsql volatile set search_path = public as $$
declare
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  codigo text;
begin
  loop
    codigo := 'AGORA-' || (select string_agg(substr(alfabeto, 1 + floor(random() * length(alfabeto))::int, 1), '')
                             from generate_series(1, 6));
    exit when not exists (select 1 from invites where code = codigo)
          and not exists (select 1 from profiles where invite_code = codigo);
  end loop;
  return codigo;
end;
$$;

-- Os códigos fixos antigos viram convites com 30 dias de validade; ninguém ganha código novo sozinho.
insert into invites (code, sponsor_id)
select invite_code, id from profiles where invite_code is not null
on conflict do nothing;
drop trigger profiles_invite_code on profiles;
drop function give_invite_code();

/** Pode convidar: Grau III em diante, ou equipe. */
create function can_invite(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select grade_level >= 3 or is_staff from profiles where id = p_profile), false);
$$;

/**
 * Liga p_profile ao padrinho dono do código (uso interno). Marca o convite como usado e avisa o
 * padrinho por e-mail. Devolve o nome do padrinho.
 */
create function link_invite(p_profile uuid, p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare
  conv    invites;
  nome    text;
  padrinho_nome text;
begin
  select * into conv from invites where code = upper(trim(p_code)) for update;
  if conv.code is null then raise exception 'Código de convite inválido.' using errcode = '22023'; end if;
  if conv.used_by is not null then raise exception 'Este convite já foi usado.' using errcode = '22023'; end if;
  if conv.expires_at < now() then raise exception 'Este convite venceu. Peça um novo a quem te convidou.' using errcode = '22023'; end if;
  if conv.sponsor_id = p_profile then raise exception 'Você não pode usar o próprio convite.' using errcode = '22023'; end if;
  if exists (select 1 from relationships where kind = 'padrinho' and member_b = p_profile and ended_at is null) then
    raise exception 'Você já tem padrinho ou madrinha.' using errcode = '23505';
  end if;

  insert into relationships (kind, member_a, member_b) values ('padrinho', conv.sponsor_id, p_profile);
  update invites set used_by = p_profile, used_at = now() where code = conv.code;
  update profiles set pending_invite = null where id = p_profile;

  select coalesce(nullif(nickname, ''), nullif(name, ''), 'Alguém') into nome from profiles where id = p_profile;
  select name into padrinho_nome from profiles where id = conv.sponsor_id;
  perform queue_email(conv.sponsor_id, format('%s entrou com seu convite', nome),
    format(E'%s entrou na Ágora com o seu convite %s.\n\nVocê acompanha os primeiros passos no Grau I: uma conversa antes da primeira Porta de Prata, uma depois da primeira roda e uma antes do 2º selo. As datas sugeridas estão no seu portal.\n\nhttps://novaagora.org/portal.html#padrinho',
           nome, conv.code),
    'convite-usado');
  return padrinho_nome;
end;
$$;

/** "Gerar convite": até 3 abertos por pessoa. */
create function create_invite() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  codigo text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if not can_invite(auth.uid()) then
    raise exception 'Convites são abertos a partir do Grau III.' using errcode = '42501';
  end if;
  if (select count(*) from invites where sponsor_id = auth.uid() and used_by is null and expires_at > now()) >= 3 then
    raise exception 'Você já tem 3 convites abertos. Espere um ser usado ou vencer.' using errcode = '23514';
  end if;
  codigo := new_invite_code();
  insert into invites (code, sponsor_id) values (codigo, auth.uid());
  return (select jsonb_build_object('code', code, 'created_at', created_at, 'expires_at', expires_at, 'status', 'aberto')
            from invites where code = codigo);
end;
$$;

/** Convites da conta logada, do mais novo ao mais antigo, com o status de cada um. */
create function my_invites() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'code', i.code, 'created_at', i.created_at, 'expires_at', i.expires_at, 'used_at', i.used_at,
    'status', case when i.used_by is not null then 'usado' when i.expires_at < now() then 'vencido' else 'aberto' end,
    'used_by_name', (select coalesce(nullif(p.nickname, ''), p.name) from profiles p where p.id = i.used_by)
  ) order by i.created_at desc), '[]'::jsonb)
  from invites i where i.sponsor_id = auth.uid();
$$;

/** "Usar código" no perfil: liga na hora. */
create or replace function redeem_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  return jsonb_build_object('name', link_invite(auth.uid(), p_code));
end;
$$;

/**
 * Código informado na assinatura: confere e guarda; o vínculo nasce quando o pagamento for
 * confirmado. Código vazio limpa. Quem já tem padrinho recebe already = true.
 */
create function set_pending_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  codigo text := nullif(upper(trim(coalesce(p_code, ''))), '');
  conv invites;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if codigo is null then
    update profiles set pending_invite = null where id = auth.uid();
    return jsonb_build_object('ok', true);
  end if;
  if exists (select 1 from relationships where kind = 'padrinho' and member_b = auth.uid() and ended_at is null) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  select * into conv from invites where code = codigo;
  if conv.code is null then raise exception 'Código de convite inválido. Confira ou deixe o campo vazio.' using errcode = '22023'; end if;
  if conv.used_by is not null then raise exception 'Este convite já foi usado. Deixe o campo vazio ou peça outro.' using errcode = '22023'; end if;
  if conv.expires_at < now() then raise exception 'Este convite venceu. Deixe o campo vazio ou peça outro.' using errcode = '22023'; end if;
  if conv.sponsor_id = auth.uid() then raise exception 'Você não pode usar o próprio convite.' using errcode = '22023'; end if;
  update profiles set pending_invite = codigo where id = auth.uid();
  return jsonb_build_object('ok', true, 'name', (select coalesce(nullif(nickname, ''), name) from profiles where id = conv.sponsor_id));
end;
$$;

-- Pagamento confirmado (o asaas-webhook marca o membro como ativo) → o convite guardado vira padrinho.
create function on_member_active_invite() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  codigo text;
begin
  if new.status <> 'ativo' or new.profile_id is null then return null; end if;
  select pending_invite into codigo from profiles where id = new.profile_id;
  if codigo is null then return null; end if;
  begin
    perform link_invite(new.profile_id, codigo);
  exception when others then
    -- Convite usado ou vencido no meio do caminho: não atrapalha o pagamento.
    update profiles set pending_invite = null where id = new.profile_id;
  end;
  return null;
end;
$$;

create trigger members_invite_on_active
  after insert or update of status, profile_id on members
  for each row execute function on_member_active_invite();

-- No cadastro (entrar.html?convite=…), o código continua ligando na hora.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, name, age_confirmed_at)
  values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'name', '')), 120),
    case when new.raw_user_meta_data ? 'age_confirmed_at' then now() end
  );
  if new.email_confirmed_at is not null then
    update members set profile_id = new.id
     where lower(email) = lower(new.email) and profile_id is null;
  end if;
  if coalesce(new.raw_user_meta_data ->> 'invite_code', '') <> '' then
    begin
      perform link_invite(new.id, new.raw_user_meta_data ->> 'invite_code');
    exception when others then
      null;  -- código inválido não impede o cadastro
    end;
  end if;
  return new;
end;
$$;

-- =====================================================================
-- Conversas: dupla (uma por semana ISO) e padrinho (três encontros)
-- =====================================================================

alter table seal_checkins add column kind text not null default 'dupla' check (kind in ('dupla', 'padrinho'));
alter table seal_checkins add column step smallint check (step between 1 and 3);
alter table seal_checkins drop constraint seal_checkins_group_id_profile_id_week_start_key;
-- Se os dois marcaram na mesma semana antes desta mudança, fica a primeira marcação.
delete from seal_checkins c using seal_checkins d
 where c.kind = 'dupla' and d.kind = 'dupla' and c.group_id = d.group_id and c.week_start = d.week_start
   and (d.created_at, d.id) < (c.created_at, c.id);
create unique index seal_checkins_semana on seal_checkins (group_id, week_start) where kind = 'dupla';
create unique index seal_checkins_padrinho on seal_checkins (group_id, step) where kind = 'padrinho';

/** "Conversamos": vale uma vez por semana para a dupla toda. */
create or replace function seal_checkin(p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not in_my_seal_group(p_group) then raise exception 'Você não faz parte desta dupla.' using errcode = '42501'; end if;
  insert into seal_checkins (group_id, profile_id, week_start, kind) values (p_group, auth.uid(), week_start_br(), 'dupla')
  on conflict do nothing;
end;
$$;

/** Marca (ou desmarca) um dos três encontros de padrinho. Afilhado e padrinho podem marcar. */
create function set_sponsor_step(p_rel uuid, p_step int, p_done boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from relationships where id = p_rel and kind = 'padrinho' and ended_at is null
                   and auth.uid() in (member_a, member_b)) then
    raise exception 'Este vínculo não é seu.' using errcode = '42501';
  end if;
  if p_step not between 1 and 3 then raise exception 'Encontro inválido.' using errcode = '22023'; end if;
  if p_done then
    insert into seal_checkins (group_id, profile_id, week_start, kind, step)
    values (p_rel, auth.uid(), week_start_br(), 'padrinho', p_step)
    on conflict do nothing;
  else
    delete from seal_checkins where group_id = p_rel and kind = 'padrinho' and step = p_step;
  end if;
end;
$$;

-- =====================================================================
-- Dupla: dia, hora e sala da conversa semanal
-- =====================================================================

alter table relationships rename column meeting_day to meeting_day_legacy;
alter table relationships add column weekday smallint check (weekday between 0 and 6);   -- 0 = domingo
alter table relationships add column time_local time;                                     -- horário de Brasília
alter table relationships add column call_url text check (length(call_url) <= 300);
alter table relationships add column schedule_by uuid references profiles (id) on delete set null;
alter table relationships add column schedule_at timestamptz;

-- Aproveita o texto antigo quando dá ("quarta, 20h", "qui 19:30").
update relationships set
  weekday = case
    when meeting_day_legacy ~* 'dom' then 0 when meeting_day_legacy ~* 'seg' then 1 when meeting_day_legacy ~* 'ter' then 2
    when meeting_day_legacy ~* 'qua' then 3 when meeting_day_legacy ~* 'qui' then 4 when meeting_day_legacy ~* 'sex' then 5
    when meeting_day_legacy ~* 's[áa]b' then 6 end,
  time_local = case when meeting_day_legacy ~ '\d{1,2}\s*(h|:)' then make_time(
      least((substring(meeting_day_legacy from '(\d{1,2})\s*(?:h|:)'))::int, 23),
      least(coalesce((substring(meeting_day_legacy from '\d{1,2}\s*(?:h|:)\s*(\d{2})'))::int, 0), 59), 0) end
 where meeting_day_legacy is not null;

create function valid_call_url(p_url text) returns boolean
language sql immutable as $$
  select p_url ~* '^https://(meet\.google\.com|([a-z0-9-]+\.)*zoom\.us|([a-z0-9-]+\.)*whereby\.com|[a-z0-9-]+\.daily\.co)(/[^\s<>"]*)?$';
$$;

/** Dia e hora da conversa semanal (vale para a dupla ou trio). */
create function set_seal_schedule(p_group uuid, p_weekday int, p_time time) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not in_my_seal_group(p_group) then raise exception 'Você não faz parte desta dupla.' using errcode = '42501'; end if;
  if p_weekday is not null and p_weekday not between 0 and 6 then raise exception 'Dia inválido.' using errcode = '22023'; end if;
  update relationships set weekday = p_weekday, time_local = p_time, schedule_by = auth.uid(), schedule_at = now()
   where group_id = p_group and ended_at is null;
end;
$$;

/** Link fixo da sala de vídeo (Google Meet, Zoom, Whereby ou Daily). Vazio apaga. */
create function set_seal_room(p_group uuid, p_url text) returns void
language plpgsql security definer set search_path = public as $$
declare
  url text := nullif(trim(coalesce(p_url, '')), '');
begin
  if not in_my_seal_group(p_group) then raise exception 'Você não faz parte desta dupla.' using errcode = '42501'; end if;
  if url is not null and not valid_call_url(url) then
    raise exception 'Use um link do Google Meet, Zoom, Whereby ou Daily (começando com https://).' using errcode = '22023';
  end if;
  update relationships set call_url = url, schedule_by = auth.uid(), schedule_at = now()
   where group_id = p_group and ended_at is null;
end;
$$;

drop function set_seal_day(uuid, text);

/** Padrinho (com os três encontros), afilhados e a dupla atual da conta logada. */
create or replace function my_relationships() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  grupo uuid;
  horario relationships;
  result jsonb;
begin
  if me is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select r.group_id into grupo from relationships r
   where r.kind = 'irmao_selo' and r.ended_at is null and me in (r.member_a, r.member_b)
   order by r.started_at desc limit 1;
  select * into horario from relationships where group_id = grupo and ended_at is null
   order by schedule_at desc nulls last limit 1;

  select jsonb_build_object(
    'padrinho', (select jsonb_build_object('id', p.id, 'name', p.name, 'nickname', p.nickname, 'avatar_path', p.avatar_path,
                        'since', r.started_at, 'rel_id', r.id,
                        'steps', coalesce((select jsonb_agg(c.step order by c.step) from seal_checkins c
                                            where c.group_id = r.id and c.kind = 'padrinho'), '[]'::jsonb))
                   from relationships r join profiles p on p.id = r.member_a
                  where r.kind = 'padrinho' and r.member_b = me and r.ended_at is null limit 1),
    'afilhados', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'nickname', p.nickname,
                        'avatar_path', p.avatar_path, 'grade_level', p.grade_level, 'since', r.started_at, 'rel_id', r.id,
                        'steps', coalesce((select jsonb_agg(c.step order by c.step) from seal_checkins c
                                            where c.group_id = r.id and c.kind = 'padrinho'), '[]'::jsonb)) order by r.started_at)
                   from relationships r join profiles p on p.id = r.member_b
                  where r.kind = 'padrinho' and r.member_a = me and r.ended_at is null), '[]'::jsonb),
    'dupla', case when grupo is null then null else jsonb_build_object(
      'group_id', grupo,
      'grade_level', horario.grade_level,
      'weekday', horario.weekday,
      'time_local', to_char(horario.time_local, 'HH24:MI'),
      'call_url', horario.call_url,
      'schedule_at', horario.schedule_at,
      'schedule_by_me', horario.schedule_by = me,
      'schedule_by_name', (select coalesce(nullif(nickname, ''), name) from profiles where id = horario.schedule_by),
      'since', (select min(started_at) from relationships where group_id = grupo),
      'week_start', week_start_br(),
      'membros', (select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'nickname', p.nickname, 'avatar_path', p.avatar_path))
                   from profiles p
                  where p.id <> me and p.id in (select member_a from relationships where group_id = grupo and ended_at is null
                                                union select member_b from relationships where group_id = grupo and ended_at is null)),
      'checked_this_week', exists (select 1 from seal_checkins c where c.group_id = grupo and c.kind = 'dupla' and c.week_start = week_start_br()),
      'checked_by_name', (select coalesce(nullif(p.nickname, ''), p.name) from seal_checkins c join profiles p on p.id = c.profile_id
                           where c.group_id = grupo and c.kind = 'dupla' and c.week_start = week_start_br() limit 1),
      'my_checkins', (select count(*) from seal_checkins c where c.group_id = grupo and c.kind = 'dupla'),
      'last_checkin', (select max(week_start) from seal_checkins c where c.group_id = grupo and c.kind = 'dupla'),
      'open_swap', exists (select 1 from swap_requests s where s.profile_id = me and s.group_id = grupo and s.status = 'aberto'))
    end
  ) into result;
  return result;
end;
$$;

create policy "equipe lê as relações" on relationships for select to authenticated using (is_staff());

-- =====================================================================
-- Monografia do grau
-- =====================================================================

alter table grades add column monograph_theme text;
alter table grades add column monograph_min_words int;
alter table grades add column monograph_max_words int;
grant select (monograph_theme, monograph_min_words, monograph_max_words) on grades to anon, authenticated;

update grades g set monograph_theme = v.tema, monograph_min_words = v.minimo, monograph_max_words = v.maximo,
                    requires_monograph = true
from (values
  (1, 'O que você consagrou, a partir do pacto e da Carta do Limiar.', 600, 1000),
  (2, 'Comentário linha a linha de um trecho de uma fonte do grau.', 800, 1200),
  (3, 'A obra que você fez para o seu irmão de selo, e o que ela ensinou.', 1000, 1500),
  (4, 'A sua Vontade, escrita depois das seis semanas de saudações.', 1000, 1500),
  (5, 'Relato dos 40 dias de trabalho para a comunidade.', 1500, 2000),
  (6, 'A dádiva, individual e coletiva.', 1500, 2000),
  (7, 'O roteiro da aula que você vai dar no Colégio.', 2000, 3000)
) as v(nivel, tema, minimo, maximo)
where g.level = v.nivel;
update grades set requires_monograph = false where level in (0, 8);

/** Palavras do texto, sem contar as linhas de título da estrutura ("## …"). */
create function monograph_words(p_body text) returns int
language sql immutable as $$
  select count(*)::int
    from regexp_split_to_table(regexp_replace(coalesce(p_body, ''), '^[ \t]*#.*$', '', 'gn'), '\s+') as w
   where w <> '';
$$;

/** Próximo selo e o prazo da monografia (14 dias antes, quando os avaliadores são sorteados). */
create function next_seal_date() returns date
language sql stable security definer set search_path = public as $$
  select min(date) from meetings where date >= today_br() and name ~* 'selo|oitava';
$$;

create or replace function guard_member_monograph() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  staff   boolean := coalesce((select is_staff from profiles where id = auth.uid()), false);
  sistema boolean := coalesce(current_setting('agora.sistema', true), '') = 'on';
  autor   profiles;
  g       grades;
  selo    date;
  n       int;
begin
  new.updated_at := now();
  if auth.uid() is null or staff or sistema then
    if new.status in ('passa', 'ainda_nao') and old.status is distinct from new.status then
      new.reviewed_at := now();
    end if;
    return new;
  end if;

  select * into autor from profiles where id = auth.uid();
  if tg_op = 'INSERT' then
    if new.status not in ('rascunho', 'enviada') then
      raise exception 'Status inválido.' using errcode = '42501';
    end if;
    if new.grade_level > autor.grade_level then
      raise exception 'Este grau ainda não foi aberto para você.' using errcode = '42501';
    end if;
    if not coalesce((select requires_monograph from grades where level = new.grade_level), false) then
      raise exception 'Este grau não tem monografia: ela vai do Grau I ao VII.' using errcode = '23514';
    end if;
    if exists (select 1 from member_monographs where profile_id = new.profile_id and grade_level = new.grade_level) then
      raise exception 'Você já tem a monografia deste grau. Continue nela.' using errcode = '23505';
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
    select * into g from grades where level = new.grade_level;
    if length(trim(new.title)) = 0 then
      raise exception 'Dê um título à monografia antes de enviar.' using errcode = '23514';
    end if;
    n := monograph_words(new.body);
    if new.file_path is null and n < coalesce(g.monograph_min_words, 200) then
      raise exception 'A monografia do % pede pelo menos % palavras; o texto tem %.',
        'Grau ' || to_char(g.level, 'FMRN'), coalesce(g.monograph_min_words, 200), n
        using errcode = '23514';
    end if;
    -- Do grau atual: abre no subgrau 3 e fecha 14 dias antes do selo.
    if new.grade_level = autor.grade_level then
      if coalesce(subgrade_for(autor.grade_level, autor.grade_since), 4) < 3 then
        raise exception 'O envio abre no subgrau %.3 (%). Até lá, vá escrevendo o rascunho.', autor.grade_level,
          coalesce((select name from subgrades where grade_level = autor.grade_level and position = 3), 'Visão')
          using errcode = '23514';
      end if;
      selo := next_seal_date();
      if selo is not null and today_br() > selo - 14 then
        raise exception 'O prazo para o selo de % fechou em %. O envio reabre depois do selo.',
          to_char(selo, 'DD/MM'), to_char(selo - 14, 'DD/MM') using errcode = '23514';
      end if;
    end if;
    new.submitted_at := now();
    new.feedback := null;
  end if;
  return new;
end;
$$;

-- Os quatro critérios: quatro "sim" passam; qualquer "não" vira "ainda não", com comentário.
alter table monograph_reviews add column criteria jsonb;

drop function submit_review(uuid, text, text);
create function submit_review(p_review uuid, p_criteria jsonb, p_comment text) returns void
language plpgsql security definer set search_path = public as $$
declare
  rv      monograph_reviews;
  k       text;
  veredito text;
begin
  select * into rv from monograph_reviews where id = p_review;
  if rv.id is null or rv.reviewer_id <> auth.uid() then
    raise exception 'Esta avaliação não é sua.' using errcode = '42501';
  end if;
  if rv.verdict is not null or rv.replaced_at is not null then
    raise exception 'Esta avaliação já foi encerrada.' using errcode = '42501';
  end if;
  foreach k in array array['pergunta', 'leituras', 'pratica', 'fonte'] loop
    if jsonb_typeof(p_criteria -> k) is distinct from 'boolean' then
      raise exception 'Responda sim ou não às quatro perguntas.' using errcode = '22023';
    end if;
  end loop;
  veredito := case when (p_criteria ->> 'pergunta')::boolean and (p_criteria ->> 'leituras')::boolean
                    and (p_criteria ->> 'pratica')::boolean and (p_criteria ->> 'fonte')::boolean
                   then 'passa' else 'ainda_nao' end;
  if veredito = 'ainda_nao' and length(trim(coalesce(p_comment, ''))) < 20 then
    raise exception 'Diga ao autor o que falta, em pelo menos 20 caracteres.' using errcode = '22023';
  end if;
  update monograph_reviews
     set verdict = veredito, comment = nullif(trim(coalesce(p_comment, '')), ''), decided_at = now(),
         criteria = jsonb_build_object('pergunta', p_criteria -> 'pergunta', 'leituras', p_criteria -> 'leituras',
                                       'pratica', p_criteria -> 'pratica', 'fonte', p_criteria -> 'fonte')
   where id = p_review;
  perform evaluate_monograph(rv.monograph_id);
end;
$$;

/** Texto curto com os critérios que ficaram em "não". */
create function criteria_missing(p_criteria jsonb) returns text
language sql immutable as $$
  select string_agg(label, '; ' order by ord) from (values
    (1, 'pergunta', 'não respondeu à pergunta do grau'),
    (2, 'leituras', 'faltou usar as leituras com referência'),
    (3, 'pratica', 'faltou contar a prática'),
    (4, 'fonte', 'faltou separar fonte de opinião')) as c(ord, k, label)
  where (p_criteria ->> k) = 'false';
$$;

create or replace function evaluate_monograph(p_monograph uuid) returns void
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
    perform assign_reviewers(p_monograph, 1);  -- empate: terceiro avaliador
    return;
  end if;
  final := case when passa * 2 > decididos then 'passa' else 'ainda_nao' end;

  select string_agg(format('Leitura %s (%s)%s%s', rn, case verdict when 'passa' then 'passa' else 'ainda não' end,
                           case when criteria_missing(criteria) is not null then ': ' || criteria_missing(criteria) || '.' else ':' end,
                           case when comment is not null then E'\n' || comment else '' end), E'\n\n' order by rn)
    into devolutiva
    from (select verdict, comment, criteria, row_number() over (order by decided_at) as rn
            from monograph_reviews where monograph_id = p_monograph and replaced_at is null and verdict is not null) x;

  perform set_monograph_status(p_monograph, final, devolutiva);

  select profile_id, title into autor, titulo from member_monographs where id = p_monograph;
  perform queue_email(autor,
    case final when 'passa' then 'Sua monografia passou' else 'Sua monografia voltou com "ainda não"' end,
    format(E'A avaliação da sua monografia "%s" terminou: %s.\n\nA devolutiva dos leitores está no seu perfil, em Monografias.',
           titulo, case final when 'passa' then 'passa' else 'ainda não' end),
    'prova');
end;
$$;

create or replace function my_reviews() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'assigned_at', r.assigned_at, 'due_at', r.due_at, 'verdict', r.verdict, 'comment', r.comment,
    'criteria', r.criteria, 'decided_at', r.decided_at, 'grade_level', m.grade_level, 'title', m.title, 'body', m.body,
    'file_path', m.file_path, 'submitted_at', m.submitted_at, 'status', m.status,
    'theme', g.monograph_theme, 'question', g.journal_question
  ) order by (r.verdict is not null), r.due_at), '[]'::jsonb)
  from monograph_reviews r
  join member_monographs m on m.id = r.monograph_id
  join grades g on g.level = m.grade_level
  where r.reviewer_id = auth.uid() and r.replaced_at is null;
$$;

-- Requisitos: conversas contam por semana da dupla; a monografia ganha o nome novo.
create or replace function requirements_for(p_profile uuid) returns jsonb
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
      'label', 'Monografia do grau com "passa"',
      'detail', case mono
        when 'passa' then 'Passa'
        when 'em_leitura' then 'Em leitura pelos avaliadores'
        when 'enviada' then 'Enviada, aguardando avaliadores'
        when 'ainda_nao' then 'Voltou com "ainda não": reveja e envie de novo'
        when 'rascunho' then 'Rascunho, ainda não enviada'
        else 'Ainda não começada' end);
  end if;

  if g.min_checkins > 0 then
    select count(distinct (c.group_id, c.week_start)) into conversas from seal_checkins c
     where c.kind = 'dupla'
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

-- =====================================================================
-- Lembretes da dupla (a cada 10 minutos)
-- =====================================================================

/**
 * 1) Uma hora antes do horário combinado: e-mail para cada pessoa da dupla, com a sala e a
 *    pergunta do mês (um por pessoa por semana).
 * 2) Dupla sem conversa registrada há duas semanas: e-mail gentil oferecendo a troca
 *    (no máximo um a cada 14 dias, entre 9h e 20h).
 */
create function pair_reminders() returns int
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
    select coalesce(journal_question, 'O que a leitura e a prática deste mês mudaram em você?') into pergunta
      from grades where level = r.grade_level;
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

select cron.schedule('agora-dupla', '*/10 * * * *', $$select public.pair_reminders()$$);

-- =====================================================================
-- Permissões
-- =====================================================================

create policy "meus convites" on invites for select to authenticated using (sponsor_id = auth.uid());
grant select on invites to authenticated;
grant all on invites to service_role;

revoke execute on function can_invite(uuid), link_invite(uuid, text), on_member_active_invite(), pair_reminders(),
  criteria_missing(jsonb), monograph_words(text), valid_call_url(text)
  from public, anon, authenticated;
revoke execute on function create_invite(), my_invites(), set_pending_invite(text), set_sponsor_step(uuid, int, boolean),
  set_seal_schedule(uuid, int, time), set_seal_room(uuid, text), submit_review(uuid, jsonb, text), next_seal_date()
  from public, anon;
grant execute on function create_invite(), my_invites(), set_pending_invite(text), set_sponsor_step(uuid, int, boolean),
  set_seal_schedule(uuid, int, time), set_seal_room(uuid, text), submit_review(uuid, jsonb, text), next_seal_date()
  to authenticated;
