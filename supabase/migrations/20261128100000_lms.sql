-- Ágora LMS, fase 1: contas de membro, graus, subgraus e conteúdo de estudo.
--
-- Regras de acesso (todas aplicadas no banco, nunca só na tela):
--   * Cada conta tem um grau (0 a 8). O membro vê o conteúdo do próprio grau e dos graus abaixo.
--   * Dentro do grau, o subgrau avança sozinho a cada encontro da tabela `meetings` (as luas cheias):
--     subgrau = 1 + número de encontros depois da entrada no grau, no máximo 4.
--   * Graus marcados como grátis (0 e I) não pedem assinatura; os demais pedem assinatura ativa
--     (members.status = 'ativo' com o mesmo e-mail confirmado da conta).
--   * Itens marcados com `requires_subscription` pedem assinatura mesmo num grau grátis
--     (é assim que se limitam as aulas em vídeo dos Graus 0 e I).
--   * As tabelas de conteúdo não têm políticas de leitura: o navegador só lê pela função
--     grade_content(), que esconde links, vídeos e arquivos do que ainda está bloqueado.

-- ---------- Graus e subgraus ----------

create table grades (
  level                 int primary key check (level between 0 and 8),
  name                  text not null,                 -- ex.: "Mystes"
  meaning               text,                          -- ex.: "o iniciado"
  sphere                text,                          -- ex.: "Lua"
  symbol                text,                          -- ex.: "☾"
  description           text,
  is_free               boolean not null default false,
  -- A doutrina dos selos (A Escada dos Sete Selos)
  metal                 text,                          -- metal do planeta (cor do círculo no cartão)
  color                 text,                          -- cor do círculo no cartão de membro
  vice                  text,                          -- o que a alma devolve ao atravessar o céu
  word                  text,                          -- a palavra recebida no selo, em grego
  word_meaning          text,
  office                text,                          -- o que o grau abre na Ágora
  magic_square          int,                           -- número do quadrado mágico do planeta
  dante                 text,                          -- fio fixo: cantos do Paraíso
  agrippa               text,                          -- fio fixo: capítulo da Filosofia Oculta
  practice              text,                          -- prática do grau (cerca de três luas)
  journal_question      text,                          -- pergunta para o diário
  seal_proof            text,                          -- prova para o próximo selo
  -- Requisitos para sair deste grau e subir ao próximo:
  min_moons             int not null default 3,        -- luas cheias mínimas no grau
  requires_monograph    boolean not null default true, -- prova (monografia) com "passa" no grau
  unlock_password_hash  text                           -- fase 2: senha que dá entrada neste grau
);

create table subgrades (
  grade_level    int not null references grades (level) on delete cascade,
  position       int not null check (position between 1 and 4),
  name           text not null,
  meaning        text,
  practice_step  text,                                 -- o passo da prática do grau nesta lua
  primary key (grade_level, position)
);

-- Os graus da Escada dos Sete Selos. Ordem do Poimandres: da Lua a Saturno, e a Oitava acima.
insert into grades (level, name, meaning, sphere, symbol, metal, color, vice, word, word_meaning, office,
                    magic_square, dante, agrippa, practice, is_free, description) values
  (0, 'Ágora aberta', 'a porta', 'fora da escada', '✶', null, null, null, null, null,
      'Leituras abertas e as primeiras aulas', null, null, null, null, true,
      'Para qualquer pessoa da comunidade, sem rito. A entrada no Grau I é numa Porta de Prata (lua cheia).'),
  (1, 'Mystes', 'o iniciado', 'Lua', '☾', 'prata', '#C7CBD6', 'crescer e minguar', 'ΘΕΜΕΛΙΟΣ', 'fundação',
      'Ritos e rodas de estudo', 369, 'Paraíso, cantos II a V (o céu da Lua, o dos votos quebrados)',
      'Livro I, cap. 24 (o que é lunar)',
      'Olhar a Lua toda noite por três ciclos e anotar a fase, a hora e o lugar onde ela nasce. A primeira página do diário é a "Carta do Limiar": o que trouxe para a Ágora e o que deixou do lado de fora.',
      true, null),
  (2, 'Hermeneus', 'o intérprete', 'Mercúrio', '☿', 'mercúrio', '#8E949E', 'a astúcia', 'ΛΟΓΟΣ', 'palavra',
      'Ler o pacto, facilitar rodas', 260, 'Paraíso, cantos V a VII (o céu de Mercúrio)',
      'Livro I, cap. 29 (o que é mercurial)',
      'Comentar linha a linha um trecho curto e fazer o "Olho de Hermes": rastrear até a origem uma citação esotérica que circula na internet.',
      false, null),
  (3, 'Philos', 'o amigo', 'Vênus', '♀', 'cobre', '#5E9E7A', 'o engano do desejo', 'ΦΙΛΙΑ', 'amizade',
      'Apresentar novos membros', 175, 'Paraíso, cantos VIII e IX (o céu de Vênus)',
      'Livro I, cap. 28 (o que é venéreo)',
      'Uma conversa por semana com o irmão de selo, em que um fala e o outro só pergunta, trocando os papéis a cada semana.',
      false, null),
  (4, 'Epoptes', 'o que viu', 'Sol', '☉', 'ouro', '#C9A45A', 'a arrogância do mando', 'ΓΝΩΘΙ ΣΑΥΤΟΝ', 'conhece-te',
      'Sorteio da Portadora da Chave', 111, 'Paraíso, cantos X a XIV (o céu do Sol)',
      'Livro I, cap. 23 (o que é solar)',
      'O exame da noite dos Versos Áureos: antes de dormir, rever o que se fez no dia.',
      false, null),
  (5, 'Phylax', 'o guardião', 'Marte', '♂', 'ferro', '#B5483B', 'a ousadia ímpia', 'ΑΝΔΡΕΙΑ', 'coragem',
      'Coordenar um núcleo', 65, 'Paraíso, cantos XIV a XVIII (o céu de Marte)',
      'Livro I, cap. 27 (o que é marcial)',
      'Um hábito diário escolhido pela própria pessoa, mantido por três luas, sem nada que machuque o corpo.',
      false, null),
  (6, 'Euergetes', 'o benfeitor', 'Júpiter', '♃', 'estanho', '#4A6FA5', 'a ambição pela riqueza', 'ΜΕΓΑΛΟΨΥΧΙΑ', 'magnanimidade',
      'Propor dádivas à assembleia', 34, 'Paraíso, cantos XVIII a XX (o céu de Júpiter)',
      'Livro I, cap. 26 (o que é jovial)',
      'O diário da dádiva: anotar o que se deu e o que se recebeu.',
      false, null),
  (7, 'Didaskalos', 'o mestre', 'Saturno', '♄', 'chumbo', '#2A2B33', 'a mentira que arma ciladas', 'ΑΛΗΘΕΙΑ', 'verdade',
      'Dar aulas, revisar monografias', 15, 'Paraíso, cantos XXI e XXII (o céu de Saturno, onde a música se cala)',
      'Livro I, cap. 25 (o que é saturnino)',
      'Cinco minutos de silêncio completo toda noite.',
      false, null),
  (8, 'Oitava', 'theophilía', 'Estrelas fixas', '✶', null, null, 'nada, a alma já está nua', 'ΜΑΙΕΥΤΙΚΗ', 'a arte do parto',
      'Escrever monografias, sorteio do conselho', null, 'Paraíso, cantos XXII e XXXIII', null, null,
      false, 'Quem chega à Oitava para de receber monografias e passa a escrever as das turmas seguintes.');

update grades set journal_question = 'O que eu deixo na porta?',
                  seal_proof = 'Reler o pacto e escrever, com as próprias palavras, o que consagrou.'
 where level = 1;

-- Do Grau 0 para o I basta passar por uma Porta de Prata.
update grades set min_moons = 0, requires_monograph = false where level = 0;
update grades set requires_monograph = false where level = 8;

-- Quatro subgraus por grau, do I ao VII (as etapas de Theon de Esmirna). O Grau 0 e a Oitava não têm.
insert into subgrades (grade_level, position, name, meaning)
select g, p.position, p.name, p.meaning
from generate_series(1, 7) as g
cross join (values
  (1, 'Katharmós',           'Purificação'),
  (2, 'Parádosis',           'Transmissão'),
  (3, 'Epopteía',            'Visão'),
  (4, 'Stemmátōn epíthesis', 'Coroação')
) as p(position, name, meaning);

-- Passos da prática do Grau I (os dos outros graus ainda não foram escritos).
update subgrades s set practice_step = v.step
from (values
  (1, 'Escrever a Carta do Limiar.'),
  (2, 'Primeiro ciclo de observação da Lua, com fase, hora e lugar.'),
  (3, 'Segundo ciclo, anotando também o que se pensou e sentiu em cada fase.'),
  (4, 'Terceiro ciclo e uma página comparando os três e relendo a Carta.')
) as v(position, step)
where s.grade_level = 1 and s.position = v.position;

-- ---------- Contas ----------

create table profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  member_number     bigint generated always as identity unique,   -- nº do cartão de membro
  -- Dados que a própria pessoa edita
  name              text not null default '' check (length(name) <= 120),
  nickname          text check (length(nickname) <= 60),          -- como prefere ser chamada
  avatar_path       text,                                         -- bucket "avatars": "<id>/avatar.jpg"
  whatsapp          text check (whatsapp ~ '^\d{10,13}$'),
  birth_date        date check (birth_date >= '1900-01-01'),
  city              text check (length(city) <= 80),
  state             text check (length(state) <= 40),
  country           text not null default 'Brasil' check (length(country) <= 60),
  bio               text check (length(bio) <= 1000),             -- apresentação, interesses
  instagram         text check (length(instagram) <= 60),
  discord           text check (length(discord) <= 60),
  nucleus           text check (length(nucleus) <= 80),           -- núcleo local (cidade ou grupo)
  reviewer_volunteer boolean not null default false,              -- aceita ler provas de graus abaixo
  -- Dados que só o staff altera
  grade_level       int not null default 0 references grades (level),
  grade_since       timestamptz not null default now(),   -- quando entrou no grau atual (base dos subgraus)
  sponsor_name      text,                                 -- padrinho ou madrinha (a "parteira")
  seal_sibling      text,                                 -- irmão de selo (conversa semanal)
  staff_area        text check (staff_area in ('Acolhimento', 'Escada', 'Ritos', 'Membros')),
  founder           boolean not null default false,       -- Membro Fundador do Primeiro Selo
  is_staff          boolean not null default false,
  staff_notes       text,                                 -- nunca aparece para o membro
  age_confirmed_at  timestamptz,                          -- "Tenho 18 anos ou mais" no cadastro
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Histórico de mudanças de grau (preenchido na fase 2 e quando o staff muda o grau à mão).
create table grade_history (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles (id) on delete cascade,
  from_level  int,
  to_level    int not null,
  reason      text not null default 'manual',         -- 'senha' | 'manual'
  created_at  timestamptz not null default now()
);

-- Cria o perfil quando a conta é criada.
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, name, age_confirmed_at)
  values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'name', '')), 120),
    case when new.raw_user_meta_data ? 'age_confirmed_at' then now() end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Registra no histórico toda mudança de grau e reinicia a contagem dos subgraus.
create function track_grade_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.grade_level is distinct from old.grade_level then
    new.grade_since := now();
    insert into grade_history (profile_id, from_level, to_level, reason)
    values (new.id, old.grade_level, new.grade_level, coalesce(nullif(current_setting('agora.grade_reason', true), ''), 'manual'));
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_grade_change
  before update on profiles
  for each row execute function track_grade_change();

-- ---------- Conteúdo ----------

-- Leituras indicadas (livro inteiro ou só um trecho).
create table readings (
  id                 uuid primary key default gen_random_uuid(),
  grade_level        int not null references grades (level),
  subgrade_position  int check (subgrade_position between 1 and 4),   -- null = vale para o grau todo
  layer              text not null default 'central' check (layer in ('central', 'complementar', 'aprofundamento')),
  author             text not null,
  title              text not null,
  excerpt            text,            -- ex.: "Livro I, caps. 23 a 29"
  note               text,            -- por que ler, o que observar
  url                text,            -- link do PDF/edição (ex.: Google Drive); só assinantes veem
  pdf_path           text,            -- PDF no bucket "textos" (ex.: "livros/agrippa-livro-1.pdf"); só assinantes
  position           int not null default 0,
  created_at         timestamptz not null default now()
);

-- Aulas em vídeo (YouTube não listado).
create table lessons (
  id                     uuid primary key default gen_random_uuid(),
  grade_level            int not null references grades (level),
  subgrade_position      int check (subgrade_position between 1 and 4),
  title                  text not null,
  description            text,
  youtube_id             text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  duration_min           int,
  requires_subscription  boolean not null default false,   -- limita aulas nos graus grátis
  position               int not null default 0,
  created_at             timestamptz not null default now()
);

-- Textos da Ágora: a Instrução e as monografias de cada grau (PDF e áudio no Storage).
create table texts (
  id                 uuid primary key default gen_random_uuid(),
  grade_level        int not null references grades (level),
  subgrade_position  int check (subgrade_position between 1 and 4),
  kind               text not null default 'monografia' check (kind in ('instrucao', 'monografia')),
  code               text,            -- ex.: "I.1"
  title              text not null,
  summary            text,
  pdf_path           text,            -- caminho no bucket "textos", ex.: "grau-1/instrucao.pdf"
  audio_path         text,            -- caminho no bucket "textos"
  position           int not null default 0,
  created_at         timestamptz not null default now()
);

-- Discussões e debates de cada grau.
create table debates (
  id                 uuid primary key default gen_random_uuid(),
  grade_level        int not null references grades (level),
  subgrade_position  int check (subgrade_position between 1 and 4),
  title              text not null,
  starts_at          timestamptz not null,     -- sempre informe com fuso, ex.: '2027-01-08 21:00-03'
  link               text,                     -- sala online (só aparece para quem tem acesso)
  location           text,                     -- encontro presencial, se houver
  description        text,
  created_at         timestamptz not null default now()
);

create index readings_grade_idx on readings (grade_level, subgrade_position, position);
create index lessons_grade_idx  on lessons  (grade_level, subgrade_position, position);
create index texts_grade_idx    on texts    (grade_level, subgrade_position, position);
create index debates_grade_idx  on debates  (grade_level, starts_at);
create index members_email_lower_idx on members (lower(email));

-- ---------- Regras de acesso ----------

/** Hoje em Brasília. */
create function today_br() returns date
language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

/** Subgrau atual de quem está num grau desde p_since (1 a 4; 1 nos graus sem subgraus). */
create function subgrade_for(p_level int, p_since timestamptz) returns int
language sql stable security definer set search_path = public as $$
  select case
    when not exists (select 1 from subgrades where grade_level = p_level) then 1
    else least(4, 1 + (
      select count(distinct date)::int from meetings
       where date > (p_since at time zone 'America/Sao_Paulo')::date
         and date <= today_br()
    ))
  end;
$$;

/** A conta logada tem assinatura ativa? (e-mail confirmado igual ao da assinatura) */
create function has_active_subscription() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from auth.users u
      join members m on lower(m.email) = lower(u.email)
     where u.id = auth.uid()
       and u.email_confirmed_at is not null
       and m.status = 'ativo'
  );
$$;

/**
 * Todo o conteúdo de um grau para a conta logada. Itens bloqueados vêm com
 * "locked": "subgrau" | "assinatura" e sem link, vídeo ou arquivo.
 * Graus acima do grau do membro devolvem erro.
 */
create function grade_content(p_level int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me          profiles;
  my_sub      int;
  subscribed  boolean;
  free_grade  boolean;
  result      jsonb;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then
    raise exception 'Entre na sua conta.' using errcode = '28000';
  end if;
  if p_level > me.grade_level then
    raise exception 'Este grau ainda não foi aberto para você.' using errcode = '42501';
  end if;

  -- Num grau já concluído, todos os subgraus estão liberados.
  my_sub := case when p_level < me.grade_level then 4 else subgrade_for(me.grade_level, me.grade_since) end;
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

/**
 * Pode baixar este arquivo do bucket "textos"? (usado pela política do Storage)
 * Textos da Ágora seguem a regra do grau; PDFs de livros (readings.pdf_path) pedem assinatura sempre.
 */
create function can_read_text_file(p_path text) returns boolean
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

-- ---------- Permissões ----------

alter table grades        enable row level security;
alter table subgrades     enable row level security;
alter table profiles      enable row level security;
alter table grade_history enable row level security;
alter table readings      enable row level security;
alter table lessons       enable row level security;
alter table texts         enable row level security;
alter table debates       enable row level security;

-- A escada (nomes dos graus e subgraus) é pública; a senha do grau nunca sai do banco.
revoke select on grades from anon, authenticated;
grant select (level, name, meaning, sphere, symbol, description, is_free, metal, color, vice, word, word_meaning,
              office, magic_square, dante, agrippa, practice, journal_question, seal_proof, min_moons, requires_monograph)
  on grades to anon, authenticated;
create policy "escada pública" on grades    for select to anon, authenticated using (true);
create policy "escada pública" on subgrades for select to anon, authenticated using (true);

-- As datas dos encontros já são públicas na landing.
create policy "datas públicas" on meetings for select to anon, authenticated using (true);

-- Cada pessoa altera só os próprios dados pessoais; grau, padrinho, fundador e notas do staff
-- mudam pelo servidor. A leitura do perfil é pela função my_profile() (sem staff_notes).
create policy "editar o próprio perfil" on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke select, insert, update, delete on profiles from anon, authenticated;
grant select (id) on profiles to authenticated;   -- o UPDATE precisa enxergar a coluna do filtro
grant update (name, nickname, avatar_path, whatsapp, birth_date, city, state, country, bio, instagram, discord,
              nucleus, reviewer_volunteer)
  on profiles to authenticated;
create policy "ler o próprio id" on profiles for select to authenticated using (id = auth.uid());

create policy "ler o próprio histórico" on grade_history for select to authenticated using (profile_id = auth.uid());

-- Conteúdo: sem políticas (só grade_content() lê).

-- O Supabase dá execução a anon e authenticated em toda função nova; aqui ficam só as necessárias.
revoke execute on function subgrade_for(int, timestamptz), can_read_text_file(text),
  handle_new_user(), track_grade_change() from public, anon, authenticated;
revoke execute on function has_active_subscription(), grade_content(int) from public, anon;
grant execute on function has_active_subscription(), grade_content(int), can_read_text_file(text)
  to authenticated;

-- ---------- Storage: PDFs e áudios dos textos ----------

insert into storage.buckets (id, name, public)
values ('textos', 'textos', false)
on conflict (id) do nothing;

create policy "textos liberados para o grau" on storage.objects for select to authenticated
  using (bucket_id = 'textos' and public.can_read_text_file(name));
