-- Reuniões de quinta: no lugar das duplas (irmão de selo), a Ágora inteira estuda junta toda quinta,
-- às 21h, com uma pauta tirada das leituras.
--   * A tabela debates (vazia) vira reunioes: uma linha por quinta, para todos os graus, com o trecho para
--     ler e as perguntas. As próximas 14 pautas já entram aqui; a equipe muda em Painel → Conteúdo.
--   * Presença (meeting_presence, kind 'reuniao'): conta na assiduidade (15 pontos, os que eram da dupla),
--     no ranking (3 pontos) e no requisito do Grau III (6 reuniões, que eram 6 conversas da dupla).
--   * Lembrete só para quem pede (profiles.lembrete_reuniao), às 20h do dia.
--   * Duplas: os vínculos ativos terminam, com ended_reason 'fim das duplas'. A conversa de quem tinha
--     mensagens continua legível, sem escrita. Sorteio, troca, sala de vídeo e lembrete da dupla saem.
--   * Ficam como estavam: o padrinho (relationships e seal_checkins) e o histórico das duplas.

-- ---------- As reuniões ----------

do $$ begin
  if exists (select 1 from debates) then raise exception 'A tabela debates tem linhas: confira antes de virar reunioes.'; end if;
end $$;

alter table debates rename to reunioes;
alter table reunioes rename constraint debates_pkey to reunioes_pkey;
alter table reunioes
  drop column grade_level,
  drop column subgrade_position,
  drop column location,
  add column leitura text,
  add column reading_id uuid references readings (id) on delete set null,
  add column perguntas text[] not null default '{}';
create unique index reunioes_dia on reunioes (((starts_at at time zone 'America/Sao_Paulo')::date));
create index reunioes_leitura on reunioes (reading_id);
comment on table reunioes is 'Reunião de quinta, 21h: uma por semana, para todos os graus, com a pauta de estudos.';
comment on column reunioes.leitura is 'O que ler antes, como a pessoa lê na tela.';
comment on column reunioes.reading_id is 'A leitura do grau que tem esse trecho, para o link abrir (só assinantes, e só se o grau já abriu).';
comment on column reunioes.link is 'Sala da reunião. Vazio: a sala do Discord da Ágora.';

insert into reunioes (starts_at, title, description, leitura, reading_id, perguntas) values
  (timestamptz '2027-01-07 21:00-03', 'A lua cheia e as sete imersões',
   'Lúcio acorda na praia, vê a lua cheia subir do mar, mergulha a cabeça sete vezes e pede ajuda à deusa.',
   'Apuleio, O Asno de Ouro, livro XI, capítulos 1 e 2',
   (select id from readings where grade_level = 1 and subgrade_position = 1 and layer = 'central' order by position limit 1),
   array['Por que Lúcio se lava antes de pedir?',
         'Ele chama a deusa por vários nomes, sem saber qual é o certo. O que isso ensina sobre pedir?',
         'O que eu deixo na porta?']),
  (timestamptz '2027-01-14 21:00-03', 'A deusa de muitos nomes',
   'Ísis sai do mar, diz os nomes que cada povo lhe dá e explica o que Lúcio deve fazer no dia seguinte.',
   'Apuleio, O Asno de Ouro, livro XI, capítulos 3 a 6',
   (select id from readings where grade_level = 1 and subgrade_position = 1 and layer = 'central' order by position limit 1),
   array['A deusa diz que é uma só, com muitos nomes. O que isso muda no modo de ler os deuses?',
         'Ela promete ajuda e pede a vida de Lúcio em troca. O que é um voto?',
         'Por que a cura espera o dia seguinte, no meio de uma procissão?']),
  (timestamptz '2027-01-21 21:00-03', 'O selo é a água',
   'Na véspera da lua cheia, um texto cristão antigo em que o selo é a água: quem desce morto sobe vivo.',
   'Pastor de Hermas, Parábola IX, capítulo 16',
   (select id from readings where grade_level = 1 and subgrade_position = 1 and layer = 'complementar' order by position limit 1),
   array['O que morre e o que vive nesse banho?',
         'Compare com as sete imersões de Lúcio. O que é igual e o que muda?',
         'O que fica em quem recebe um selo?']),
  (timestamptz '2027-01-28 21:00-03', 'O que Ártemis pede ao pai',
   'Ainda menina, no colo de Zeus, Ártemis pede o arco, os montes e muitos nomes. À cidade, só desce quando uma mulher em parto a chama.',
   'Calímaco, Hino a Ártemis, o começo (os pedidos a Zeus)',
   (select id from readings where grade_level = 1 and subgrade_position = 2 and layer = 'central' order by position limit 1),
   array['O que cada pedido diz sobre quem ela é?',
         'Por que a deusa dos montes cuida de quem nasce?',
         'Que porta eu pedi para abrir?']),
  (timestamptz '2027-02-04 21:00-03', 'A guardiã da porta',
   'Dois hinos curtos: um para a deusa que guarda a porta e ajuda nos partos, outro para Ártemis.',
   'Hinos Órficos 2 (Prothyraia) e 36 (Ártemis)',
   (select id from readings where grade_level = 1 and subgrade_position = 2 and layer = 'complementar' order by position limit 1),
   array['O que nascer e atravessar uma porta têm em comum?',
         'No hino 36, Ártemis ajuda no parto sem nunca ter parido. Dá para guiar alguém por onde não se passou?',
         'Cada hino chama por muitos nomes e só no fim pede. O que muda nessa ordem?']),
  (timestamptz '2027-02-11 21:00-03', 'A Lua de três rostos',
   'Uma prece a Selene guardada num papiro mágico escrito em grego. A Lua tem três rostos e anda pelas encruzilhadas.',
   'Papiros Mágicos Gregos, PGM IV 2785–2890',
   (select id from readings where grade_level = 1 and subgrade_position = 2 and layer = 'aprofundamento' order by position limit 1),
   array['A mesma prece chama a Lua de Hécate, Ártemis e Perséfone. É confusão ou é uma ideia?',
         'O que se cruza numa encruzilhada?',
         'Qual é a diferença entre ler uma prece antiga e rezá-la?']),
  (timestamptz '2027-02-18 21:00-03', 'Quem ajuda a nascer',
   'O Caderno desta lua: Ártemis como parteira, e o que é ajudar alguém sem tomar o lugar da pessoa.',
   'Caderno I.1, Ártemis, a parteira',
   null,
   array['Quem já foi parteira de uma mudança sua?',
         'Quando a ajuda atrapalha?',
         'O que está para nascer em mim agora?']),
  (timestamptz '2027-02-25 21:00-03', 'O livro dos sete selos',
   'João chora porque ninguém consegue abrir o livro. Quando os selos se abrem, cada um traz uma visão.',
   'Apocalipse, capítulos 5 e 6',
   (select id from readings where grade_level = 1 and subgrade_position = 3 and layer = 'central' order by position limit 1),
   array['Por que o livro está fechado, e por que João chora?',
         'Quem abre é o Cordeiro, que foi morto. O que isso diz sobre quem pode abrir?',
         'O que eu pedi para ver?']),
  (timestamptz '2027-03-04 21:00-03', 'Meia hora de silêncio no céu',
   'Antes do último selo, as pessoas são marcadas na testa. Quando ele se abre, o céu fica em silêncio.',
   'Apocalipse, capítulos 7 e 8',
   (select id from readings where grade_level = 1 and subgrade_position = 3 and layer = 'central' order by position limit 1),
   array['Um selo fecha o livro e outro marca as pessoas. O que os dois têm em comum?',
         'O que acontece nessa meia hora de silêncio?',
         'Que lugar o silêncio tem na sua prática?']),
  (timestamptz '2027-03-11 21:00-03', 'Dez, e não nove',
   'Um livro hebraico curto sobre os números e as letras com que o mundo foi feito. Ele ensina a calar a boca e o coração, e a voltar quando o coração corre.',
   'Sefer Yetzirah, capítulo 1',
   (select id from readings where grade_level = 1 and subgrade_position = 3 and layer = 'complementar' order by position limit 1),
   array['O que você faz quando o coração corre no meio da prática?',
         'O texto sela as seis direções com letras. O que é selar um espaço?',
         'Por que insistir: dez e não nove, dez e não onze?']),
  (timestamptz '2027-03-18 21:00-03', 'O que é um selo?',
   'Dois dias antes do Segundo Selo, juntamos três textos: a água em Hermas, a marca na testa no Apocalipse e as letras no Sefer Yetzirah.',
   'Para reler: Hermas IX.16, Apocalipse 7 e Sefer Yetzirah 1',
   null,
   array['O que cada um desses selos faz?',
         'O que destas três luas eu já posso fechar, e o que ainda está aberto?',
         'O que eu levo para a noite do selo?']),
  (timestamptz '2027-04-01 21:00-03', 'A Terra vista de longe',
   'Em sonho, Cipião vê a Terra do alto da Via Láctea, os nove círculos do céu e a música que eles fazem.',
   'Cícero, Sonho de Cipião, primeira parte (até a música das esferas)',
   (select id from readings where grade_level = 1 and subgrade_position = 4 and layer = 'central' order by position limit 1),
   array['O que encolhe quando você olha a sua vida de longe?',
         'Ninguém ouve a música das esferas porque ela nunca para. O que você deixou de perceber por ser constante?',
         'Abaixo da Lua, tudo morre, menos a alma. Por que a Lua é a fronteira?']),
  (timestamptz '2027-04-08 21:00-03', 'A fama e a alma',
   'O avô de Cipião mostra que a fama é curta e alcança pouco, e diz que a alma se move sozinha e não morre.',
   'Cícero, Sonho de Cipião, segunda parte (da fama até o fim)',
   (select id from readings where grade_level = 1 and subgrade_position = 4 and layer = 'central' order by position limit 1),
   array['Se a fama dura pouco, por que agir bem?',
         'Para o avô, mortal é o corpo, não a pessoa. O que muda se isso for verdade? E se não for?',
         'Para Cícero, a alma se prepara cuidando da cidade. Que cuidado prepara a sua?']),
  (timestamptz '2027-04-15 21:00-03', 'A descida da alma',
   'Macróbio conta como a alma desce pelas esferas e recebe algo de cada planeta. A última parada é a Lua, que dá o corpo e o crescimento.',
   'Macróbio, Comentário ao Sonho de Cipião, livro I, capítulo 12',
   (select id from readings where grade_level = 1 and subgrade_position = 4 and layer = 'complementar' order by position limit 1),
   array['Qual presente dos planetas você reconhece mais em si?',
         'Na descida, a Lua é a última parada. Na nossa escada, é a primeira. O que isso diz do caminho?',
         'O que ficou firme em mim?']);

-- ---------- Presença ----------

alter table meeting_presence drop constraint meeting_presence_kind_check;
alter table meeting_presence add constraint meeting_presence_kind_check check (kind in ('encontro', 'reuniao'));
create index meeting_presence_dia on meeting_presence (kind, event_date);

alter table profiles add column lembrete_reuniao boolean not null default false;
grant update (lembrete_reuniao) on profiles to authenticated;
comment on column grades.min_checkins is 'Quantas reuniões de quinta o grau pede para o selo (0 = nenhuma).';

/** As reuniões, com a pauta e a minha presença: as dos últimos 90 dias e as próximas. */
create function reunioes_de_quinta() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles;
  meu_sub int;
  assina boolean;
  equipe boolean := is_staff();
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  meu_sub := coalesce(subgrade_for(me.grade_level, me.grade_since), 4);
  assina := has_active_subscription();
  return jsonb_build_object(
    'lembrete', me.lembrete_reuniao,
    -- Quem já tinha conta antes da primeira pauta conheceu as duplas: o portal avisa da mudança uma vez.
    'desde', (select min(created_at) from reunioes),
    'lista', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', d.id, 'quando', d.starts_at, 'titulo', d.title, 'resumo', d.description,
               'leitura', d.leitura, 'perguntas', to_jsonb(d.perguntas), 'link', d.link,
               'estive', exists (select 1 from meeting_presence p where p.profile_id = me.id and p.kind = 'reuniao'
                                    and p.event_date = (d.starts_at at time zone 'America/Sao_Paulo')::date),
               -- O link do livro segue a regra de grade_content(): grau e subgrau abertos, e assinatura.
               'texto', case when r.id is not null then jsonb_build_object(
                  'id', r.id,
                  'fechado', x.fechado,
                  'url', case when x.fechado is null then r.url end,
                  'pdf_path', case when x.fechado is null then r.pdf_path end) end)
             order by d.starts_at)
        from reunioes d
        left join readings r on r.id = d.reading_id and (r.url is not null or r.pdf_path is not null)
        cross join lateral (select case
            when not equipe and (r.grade_level > me.grade_level
              or (r.grade_level = me.grade_level and coalesce(r.subgrade_position, 1) > meu_sub)) then 'grau'
            when not assina then 'assinatura' end as fechado) x
       where d.starts_at > now() - interval '90 days'), '[]'::jsonb));
end;
$$;

/** Marca a minha presença: de meia hora antes da reunião até o fim do dia seguinte. */
create function marcar_presenca_reuniao() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  dia date;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select (d.starts_at at time zone 'America/Sao_Paulo')::date into dia from reunioes d
   where now() >= d.starts_at - interval '30 minutes'
     and today_br() <= (d.starts_at at time zone 'America/Sao_Paulo')::date + 1
   order by d.starts_at desc limit 1;
  if dia is null then
    raise exception 'A presença se marca de meia hora antes da reunião até o fim da sexta-feira.' using errcode = '22023';
  end if;
  insert into meeting_presence (profile_id, event_date, kind) values (auth.uid(), dia, 'reuniao') on conflict do nothing;
  return jsonb_build_object('data', dia);
end;
$$;

/** Painel → Turmas: cada reunião com quem marcou presença (as já feitas, a de hoje e a próxima). */
create function staff_reunioes() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array['acolhimento', 'ritos']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('data', x.dia, 'titulo', x.title, 'leitura', x.leitura, 'passou', x.starts_at <= now(),
             'pessoas', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.name, 'grau', p.grade_level) order by p.name)
                                    from meeting_presence m join profiles p on p.id = m.profile_id
                                   where m.kind = 'reuniao' and m.event_date = x.dia), '[]'::jsonb))
           order by x.starts_at desc)
      from (select d.*, (d.starts_at at time zone 'America/Sao_Paulo')::date as dia from reunioes d
             where d.starts_at > now() - interval '180 days'
               and d.starts_at <= coalesce((select min(starts_at) from reunioes where starts_at > now()), now())) x), '[]'::jsonb);
end;
$$;

/** A equipe acerta a presença de alguém: quem entrou direto pelo Discord, ou quem marcou sem ter ido. */
create function staff_presenca_reuniao(p_data date, p_profile uuid, p_esteve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['acolhimento', 'ritos']);
  if not exists (select 1 from reunioes where (starts_at at time zone 'America/Sao_Paulo')::date = p_data and starts_at - interval '30 minutes' <= now()) then
    raise exception 'Não houve reunião nesse dia.' using errcode = '22023';
  end if;
  if p_esteve then
    insert into meeting_presence (profile_id, event_date, kind) values (p_profile, p_data, 'reuniao') on conflict do nothing;
  else
    delete from meeting_presence where profile_id = p_profile and event_date = p_data and kind = 'reuniao';
  end if;
  insert into audit_log (actor, table_name, op, row_id, new_data)
  values (auth.uid(), 'meeting_presence', case when p_esteve then 'presenca' else 'tirar presenca' end, p_profile::text, jsonb_build_object('reuniao', p_data));
end;
$$;

/** Às 20h: lembra da reunião de hoje só quem pediu. Notificação para quem tem aparelho inscrito; e-mail para os outros. */
create function lembrar_reuniao() returns int
language plpgsql security definer set search_path = public as $$
declare
  d reunioes;
  p record;
  chave text;
  n int := 0;
  hora text;
begin
  select * into d from reunioes where starts_at > now() and starts_at <= now() + interval '4 hours' order by starts_at limit 1;
  if d.id is null then return 0; end if;
  chave := 'reuniao:' || (d.starts_at at time zone 'America/Sao_Paulo')::date;
  hora := replace(to_char(d.starts_at at time zone 'America/Sao_Paulo', 'FMHH24"h"MI'), 'h00', 'h');
  for p in
    select pr.id, exists (select 1 from push_subscriptions s where s.profile_id = pr.id) as tem_push
      from profiles pr
     where pr.lembrete_reuniao
       and not exists (select 1 from email_outbox e where e.profile_id = pr.id and e.kind = chave)
       and not exists (select 1 from push_outbox x where x.profile_id = pr.id and x.kind = chave)
  loop
    if p.tem_push then
      insert into push_outbox (profile_id, title, body, url, kind)
      values (p.id, format('Hoje, %s: reunião de quinta', hora), d.title, '/portal.html#reunioes', chave)
      on conflict (profile_id, kind) do nothing;
    else
      perform queue_email(p.id, format('Hoje, às %s: %s', hora, d.title),
        concat_ws(E'\n\n', format('A reunião de hoje é às %s (horário de Brasília).', hora), d.description,
          'Para ler antes: ' || d.leitura || '. Dá para vir sem ter lido.',
          case when cardinality(d.perguntas) > 0 then 'Para conversar:' || E'\n' || array_to_string(d.perguntas, E'\n') end,
          'https://novaagora.org/portal.html#reunioes',
          'Para não receber mais este lembrete, desligue “Me lembre” no cartão da reunião, no portal.'),
        chave);
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke execute on function reunioes_de_quinta(), marcar_presenca_reuniao(), staff_reunioes(),
  staff_presenca_reuniao(date, uuid, boolean) from public, anon;
grant execute on function reunioes_de_quinta(), marcar_presenca_reuniao(), staff_reunioes(),
  staff_presenca_reuniao(date, uuid, boolean) to authenticated;
revoke execute on function lembrar_reuniao() from public, anon, authenticated;

-- ---------- Pontos, requisitos e painel ----------

CREATE OR REPLACE FUNCTION public.assiduidade(p_profile uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me profiles;
  g grades;
  hoje date := today_br();
  ini date := today_br() - 90;
  itens jsonb := '[]'::jsonb;
  pts numeric; maxi numeric;
  soma numeric := 0; soma_max numeric := 0;
  a numeric; b numeric;
  selo date; prazo date;
  st text; enviada timestamptz;
  add_item text;
begin
  select * into me from profiles where id = p_profile;
  if me.id is null then return null; end if;
  select * into g from grades where level = me.grade_level;

  -- 1) Luas cheias e selos: presença / encontros da janela (até 30)
  select count(*) into b from meetings where date between greatest(ini, (me.created_at at time zone 'America/Sao_Paulo')::date) and hoje;
  select count(*) into a from meeting_presence where profile_id = me.id and kind = 'encontro' and event_date between ini and hoje;
  itens := itens || jsonb_build_object('key', 'encontros', 'label', 'Presença nas luas cheias', 'max', 30,
    'aplica', b > 0, 'pontos', case when b > 0 then round(30 * least(1, a / b), 1) end, 'detalhe', format('%s de %s', a, b));

  -- 2) Leituras centrais do grau (até 20)
  select count(*), count(rp.reading_id) into b, a from readings r
    left join reading_progress rp on rp.reading_id = r.id and rp.profile_id = me.id
   where r.grade_level = me.grade_level and r.layer = 'central';
  itens := itens || jsonb_build_object('key', 'leituras', 'label', 'Leituras centrais do grau', 'max', 20,
    'aplica', b > 0, 'pontos', case when b > 0 then round(20 * a / b, 1) end, 'detalhe', format('%s de %s', a, b));

  -- 3) Reuniões de quinta: presença / reuniões já feitas na janela, desde que a conta existe (até 15)
  select count(*) into b from reunioes
   where starts_at < now() - interval '3 hours'
     and (starts_at at time zone 'America/Sao_Paulo')::date >= greatest(ini, (me.created_at at time zone 'America/Sao_Paulo')::date);
  select count(*) into a from meeting_presence where profile_id = me.id and kind = 'reuniao' and event_date between ini and hoje;
  itens := itens || jsonb_build_object('key', 'reunioes', 'label', 'Reuniões de quinta', 'max', 15,
    'aplica', b >= 1, 'pontos', case when b >= 1 then round(15 * least(1, a / b), 1) end, 'detalhe', format('%s de %s', a, b));

  -- 4) Monografia do grau entregue no prazo (até 15)
  selo := (select min(date) from meetings where date >= me.grade_since::date and name ~* 'selo|oitava');
  prazo := selo - 14;
  select status, submitted_at into st, enviada from member_monographs
   where profile_id = me.id and grade_level = me.grade_level order by created_at desc limit 1;
  if g.requires_monograph and (enviada is not null or (prazo is not null and prazo < hoje)) then
    pts := case when enviada is not null and (prazo is null or (enviada at time zone 'America/Sao_Paulo')::date <= prazo) then 15
                when enviada is not null then 7.5 else 0 end;
    itens := itens || jsonb_build_object('key', 'monografia', 'label', 'Monografia do grau no prazo', 'max', 15, 'aplica', true, 'pontos', pts,
      'detalhe', case when enviada is null then 'não entregue' when pts = 15 then 'entregue no prazo' else 'entregue depois do prazo' end);
  else
    itens := itens || jsonb_build_object('key', 'monografia', 'label', 'Monografia do grau no prazo', 'max', 15, 'aplica', false, 'pontos', null, 'detalhe', 'prazo ainda não chegou');
  end if;

  -- 5) Monografias lidas como avaliador na janela (até 10)
  select count(*), count(*) filter (where verdict is not null) into b, a from monograph_reviews
   where reviewer_id = me.id and replaced_at is null and assigned_at::date >= ini;
  itens := itens || jsonb_build_object('key', 'avaliacoes', 'label', 'Monografias avaliadas como leitor', 'max', 10,
    'aplica', b > 0, 'pontos', case when b > 0 then round(10 * a / b, 1) end, 'detalhe', format('%s de %s', a, b));

  -- 6) Ofício diário: dias completos (no horário vale o dobro; recuperado vale meio) (até 5)
  select coalesce(sum(case when on_time and not recovered then 1 else .5 end), 0) into a from daily_offices
   where profile_id = me.id and date > ini and completed_at is not null;
  itens := itens || jsonb_build_object('key', 'acesso', 'label', 'Ofício diário (vela)', 'max', 5,
    'aplica', me.grade_level >= 1, 'pontos', case when me.grade_level >= 1 then round(5 * least(1, a / 60), 1) end,
    'detalhe', format('%s pontos em 90 dias', a));

  -- 7) Padrinho: encontros com afilhados marcados (até 5)
  select count(*) * 3, coalesce(sum((select count(*) from seal_checkins c where c.group_id = r.id and c.kind = 'padrinho')), 0) into b, a
    from relationships r where r.kind = 'padrinho' and r.member_a = me.id and coalesce(r.ended_at::date, hoje) >= ini;
  itens := itens || jsonb_build_object('key', 'padrinho', 'label', 'Encontros com afilhados', 'max', 5,
    'aplica', b > 0, 'pontos', case when b > 0 then round(5 * a / b, 1) end, 'detalhe', format('%s de %s', a, b));

  select coalesce(sum((i ->> 'pontos')::numeric), 0), coalesce(sum((i ->> 'max')::numeric), 0) into soma, soma_max
    from jsonb_array_elements(itens) i where (i ->> 'aplica')::boolean;
  pts := case when soma_max > 0 then round(100 * soma / soma_max) else 0 end;
  return jsonb_build_object('score', pts::int, 'nivel', nivel_assiduidade(pts::int), 'janela', format('%s a %s', to_char(ini, 'DD/MM/YYYY'), to_char(hoje, 'DD/MM/YYYY')), 'itens', itens);
end;
$function$;

CREATE OR REPLACE FUNCTION public.requirements_for(p_profile uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me        profiles;
  g         grades;
  nxt       grades;
  moons     int;
  total     int;
  done_n    int;
  mono      text;
  quintas   int;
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
    select count(*) into quintas from meeting_presence
     where profile_id = me.id and kind = 'reuniao' and event_date >= (me.grade_since at time zone 'America/Sao_Paulo')::date;
    items := items || jsonb_build_object('key', 'reunioes', 'done', quintas >= g.min_checkins,
      'label', format('Presença em %s reuniões de quinta', g.min_checkins),
      'detail', format('%s de %s', least(quintas, g.min_checkins), g.min_checkins));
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
$function$;

CREATE OR REPLACE FUNCTION public.marcar_presenca_encontro()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  agora timestamp := now() at time zone 'America/Sao_Paulo';
  dia date := case when agora::time < time '03:00' then agora::date - 1 else agora::date end;
  me profiles;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if agora::time between time '03:00' and time '20:29' then
    raise exception 'A presença no encontro se marca na noite do encontro, a partir das 20h30.' using errcode = '22023';
  end if;
  if not exists (select 1 from meetings where date = dia) then raise exception 'Hoje não há encontro marcado.' using errcode = '22023'; end if;
  insert into meeting_presence (profile_id, event_date, kind) values (me.id, dia, 'encontro') on conflict do nothing;
  return jsonb_build_object('date', dia, 'kind', 'encontro');
end;
$function$;

CREATE OR REPLACE FUNCTION public.ranking_membros()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  eu uuid := auth.uid();
  desde date := today_br() - 29;
  res jsonb;
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  with pontos as (
    select profile_id, sum(p) as pts from (
      select profile_id, 3 as p from daily_offices where date >= desde and completed_at is not null
      union all
      -- a reunião de quinta vale o mesmo que um ofício completo
      select profile_id, 3 from meeting_presence where event_date >= desde and kind = 'reuniao'
      union all
      select profile_id, 1 from presencas where date >= desde
      union all
      select profile_id, 1 from practice_sessions where date >= desde
        -- um ponto por dia com prática, não por sessão
        group by profile_id, date
    ) x group by profile_id
  ), elegiveis as (
    select pr.id, pr.grade_level, coalesce(po.pts, 0) as pts,
           coalesce(nullif(btrim(pr.nickname), ''),
             nullif(btrim(split_part(btrim(pr.name), ' ', 1)
               || case when btrim(pr.name) like '% %'
                       then ' ' || left(regexp_replace(btrim(pr.name), '^.* ', ''), 1) || '.' else '' end), ''),
             'Membro') as nome,
           pr.aparece_no_ranking
      from profiles pr
      left join pontos po on po.profile_id = pr.id
     where not exists (select 1 from staff_roles s where s.profile_id = pr.id)
  ), ordenados as (
    select e.*, rank() over (order by pts desc) as pos
      from elegiveis e
     where e.pts > 0 and e.aparece_no_ranking
  )
  select jsonb_build_object(
    'dias', 30,
    'top', coalesce((select jsonb_agg(jsonb_build_object('pos', pos, 'nome', nome, 'grau', grade_level,
                       'pontos', pts, 'eu', id = eu) order by pos, nome)
                     from (select * from ordenados order by pos, nome limit 5) t), '[]'::jsonb),
    -- A minha posição conta só quem aparece; quem saiu do ranking vê onde estaria.
    'eu', (select jsonb_build_object('pontos', e.pts,
             'pos', 1 + (select count(*) from ordenados o where o.pts > e.pts and o.id <> eu))
             from elegiveis e where e.id = eu and e.pts > 0),
    'participa', (select aparece_no_ranking from profiles where id = eu),
    'equipe', exists (select 1 from staff_roles where profile_id = eu)
  ) into res;
  return res;
end;
$function$;

CREATE OR REPLACE FUNCTION public.staff_atividade(p_dias integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  d int := least(greatest(coalesce(p_dias, 30), 7), 90);
  ini date;
  t0 timestamptz;
  hoje0 timestamptz := today_br()::timestamp at time zone 'America/Sao_Paulo';
  res jsonb;
begin
  perform require_role(array['membros', 'acolhimento']);
  ini := today_br() - d + 1;
  t0 := ini::timestamp at time zone 'America/Sao_Paulo';

  with
  -- Dias em que cada pessoa deu sinal na janela: página do portal, vela ou ofício do dia.
  dia_ativo as materialized (
    select profile_id, date from acessos where date >= ini
    union select profile_id, date from presencas where date >= ini
    union select profile_id, date from daily_offices where date >= ini and (reading_done or practice_done or journal_done)),
  sinal as materialized (
    select p.id, p.name, p.nickname, p.grade_level, p.assiduidade_nivel, p.avatar_path,
           ultimo_sinal(p.id) as visto,
           (select count(*) from dia_ativo a where a.profile_id = p.id)::int as dias
      from profiles p),
  -- O que cada pessoa fez na janela (só contagens).
  feito as materialized (
    select profile_id as id, 'oficio' as chave, count(*)::int as vezes from daily_offices where date >= ini and completed_at is not null group by 1
    union all select profile_id, 'pratica', count(*) from practice_sessions where date >= ini group by 1
    union all select profile_id, 'leitura', count(*) from reading_progress where read_at >= t0 group by 1
    union all select profile_id, 'texto', count(*) from text_opens where opened_at >= t0 group by 1
    union all select profile_id, 'vela', count(*) from presencas where date >= ini group by 1
    union all select profile_id, 'padrinho', count(*) from seal_checkins where created_at >= t0 and kind = 'padrinho' group by 1
    union all select autor, 'mensagem', count(*) from mensagens where criada_em >= t0 and apagada_em is null group by 1
    union all select autor, 'mural', count(*) from mural_posts where criado_em >= t0 and apagado_em is null group by 1
    union all select profile_id, 'encontro', count(*) from meeting_presence where event_date >= ini and kind = 'encontro' group by 1
    union all select profile_id, 'reuniao', count(*) from meeting_presence where event_date >= ini and kind = 'reuniao' group by 1
    union all select profile_id, 'taro', count(*) from tarot_estudo where estudada_em >= t0 group by 1)
  select jsonb_build_object(
    'dias', d,
    'resumo', (select jsonb_build_object(
        'contas', count(*),
        'hoje', count(*) filter (where s.visto >= hoje0),
        'semana', count(*) filter (where s.visto >= now() - interval '7 days'),
        'periodo', count(*) filter (where s.dias > 0 or s.visto >= t0),
        'sumidos', count(*) filter (where s.grade_level >= 1 and (s.visto is null or s.visto < now() - interval '14 days')),
        'nunca', count(*) filter (where s.visto is null))
      from sinal s),
    'por_dia', (select coalesce(jsonb_agg(jsonb_build_object('dia', g.dia, 'pessoas',
          (select count(distinct a.profile_id) from dia_ativo a where a.date = g.dia)) order by g.dia), '[]'::jsonb)
      from (select generate_series(ini, today_br(), interval '1 day')::date as dia) g),
    'paginas', (select coalesce(jsonb_agg(jsonb_build_object('pagina', x.pg, 'pessoas', x.n) order by x.n desc, x.pg), '[]'::jsonb) from (
        select pg, count(distinct a.profile_id)::int as n from acessos a, unnest(a.paginas) pg
         where a.date > today_br() - 7 group by pg) x),
    'atividades', (select coalesce(jsonb_agg(jsonb_build_object('chave', x.chave, 'vezes', x.vezes, 'pessoas', x.pessoas) order by x.pessoas desc), '[]'::jsonb) from (
        select chave, sum(vezes)::int as vezes, count(distinct id)::int as pessoas from feito group by chave) x),
    'pessoas', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', s.id, 'name', coalesce(nullif(s.name, ''), '(sem nome)'), 'nickname', s.nickname,
                 'grade_level', s.grade_level, 'nivel', s.assiduidade_nivel, 'avatar_path', s.avatar_path,
                 'visto', s.visto, 'dias', s.dias,
                 'atividades', coalesce((select sum(f.vezes) from feito f where f.id = s.id), 0),
                 'feito', (select jsonb_object_agg(f.chave, f.vezes) from feito f where f.id = s.id))
               order by s.visto desc nulls last, s.name), '[]'::jsonb)
      from sinal s))
  into res;
  return res;
end;
$function$;

CREATE OR REPLACE FUNCTION public.staff_metrics()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform require_role(array[]::text[]);
  return jsonb_build_object(
    'ativos_portal', (select count(*) from profiles where grade_level >= 1),
    'leram_texto_mes', (select count(distinct profile_id) from text_opens where opened_at > now() - interval '30 days'),
    'marcaram_leitura', (select count(distinct profile_id) from reading_progress where read_at > now() - interval '30 days'),
    'ultima_quinta', (select count(*) from meeting_presence where kind = 'reuniao'
       and event_date = (select max((starts_at at time zone 'America/Sao_Paulo')::date) from reunioes where starts_at <= now())),
    'provas_abertas', (select count(*) from member_monographs where status in ('enviada', 'em_leitura')),
    'provas_passa', (select count(*) from member_monographs where status = 'passa'),
    'provas_ainda_nao', (select count(*) from member_monographs where status = 'ainda_nao'));
end;
$function$;

CREATE OR REPLACE FUNCTION public.staff_cohorts()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform require_role(array['acolhimento', 'ritos']);
  return coalesce((
    select jsonb_agg(t order by t ->> 'cohort' desc, (t ->> 'grade_level')::int)
      from (select jsonb_build_object(
              'grade_level', p.grade_level,
              'cohort', (p.grade_since at time zone 'America/Sao_Paulo')::date,
              'membros', jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by p.name)) as t
              from profiles p
             group by p.grade_level, (p.grade_since at time zone 'America/Sao_Paulo')::date) s), '[]'::jsonb);
end;
$function$;

CREATE OR REPLACE FUNCTION public.staff_relations_queue()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform require_role(array['acolhimento']);
  return jsonb_build_object(
    'sem_padrinho', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'grade_level', p.grade_level, 'created_at', p.created_at) order by p.created_at)
        from profiles p where not exists (select 1 from relationships r where r.kind = 'padrinho' and r.member_b = p.id and r.ended_at is null)
          and not exists (select 1 from staff_roles s where s.profile_id = p.id)), '[]'::jsonb),
    'voluntarios', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'grade_level', p.grade_level,
          'afilhados', (select count(*) from relationships r where r.kind = 'padrinho' and r.member_a = p.id and r.ended_at is null)) order by p.name)
        from profiles p where p.sponsor_volunteer and p.grade_level >= 3), '[]'::jsonb));
end;
$function$;

-- ---------- O portal sem a dupla ----------

CREATE OR REPLACE FUNCTION public.my_relationships()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  grupo uuid;
  result jsonb;
begin
  if me is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select r.group_id into grupo from relationships r
   where r.kind = 'irmao_selo' and r.ended_reason = 'fim das duplas' and me in (r.member_a, r.member_b)
     and exists (select 1 from mensagens m where m.dupla = r.group_id and m.apagada_em is null)
   order by r.started_at desc limit 1;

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
    -- As duplas terminaram: fica só a conversa que cada pessoa teve com a última, para reler.
    'antiga_dupla', case when grupo is null then null else jsonb_build_object(
      'group_id', grupo,
      'membros', (select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'nickname', p.nickname, 'avatar_path', p.avatar_path))
                   from profiles p
                  where p.id <> me and p.id in (select member_a from relationships where group_id = grupo and ended_reason = 'fim das duplas'
                                                union select member_b from relationships where group_id = grupo and ended_reason = 'fim das duplas')))
    end
  ) into result;
  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.grade_content(p_level integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      where t.grade_level = p_level), '[]'::jsonb)
  ) into result;

  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.sou_da_dupla(p_group uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from relationships r where r.kind = 'irmao_selo' and r.ended_reason = 'fim das duplas'
                  and r.group_id = p_group and auth.uid() in (r.member_a, r.member_b));
$function$;

comment on function sou_da_dupla(uuid) is 'Fui da dupla (ou do trio) que terminou em 01/2027? Quem foi ainda lê a conversa.';

CREATE OR REPLACE FUNCTION public.conversa(p_dupla uuid DEFAULT NULL::uuid, p_grau integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  g int;
  v_sala text;
  antes timestamptz;
  equipe boolean := has_role(array['acolhimento']);
  lista jsonb;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if p_dupla is not null then
    if not sou_da_dupla(p_dupla) then raise exception 'Esta conversa não é sua.' using errcode = '42501'; end if;
    v_sala := 'dupla:' || p_dupla;
  else
    g := case when equipe and p_grau is not null then p_grau else meu_grau() end;
    v_sala := 'grau:' || g;
  end if;
  select l.lida_em into antes from mensagens_lidas l where l.profile_id = auth.uid() and l.sala = v_sala;
  select coalesce(jsonb_agg(x order by (x ->> 'id')::bigint), '[]'::jsonb) into lista from (
    select jsonb_build_object(
             'id', m.id, 'autor', m.autor, 'criada_em', m.criada_em, 'minha', m.autor = auth.uid(),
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
$function$;

CREATE OR REPLACE FUNCTION public.enviar_mensagem(p_corpo text, p_dupla uuid DEFAULT NULL::uuid, p_anexo jsonb DEFAULT NULL::jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  novo bigint;
  v_anexo jsonb := case when p_anexo is not null then montar_anexo(p_anexo) end;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  -- As duplas terminaram (20270101000000): a conversa delas ficou só para ler.
  if p_dupla is not null then
    raise exception 'As duplas terminaram. A conversa a dois agora é em Particular, entre companheiros.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_corpo, ''))) = 0 and v_anexo is null then raise exception 'Escreva a mensagem.' using errcode = '22023'; end if;
  if length(coalesce(p_corpo, '')) > 2000 then raise exception 'A mensagem passa de 2000 caracteres.' using errcode = '22023'; end if;
  if (select count(*) from mensagens where autor = auth.uid() and criada_em > now() - interval '1 hour') >= 30 then
    raise exception 'Muitas mensagens em pouco tempo. Espere um pouco.' using errcode = '22023';
  end if;
  insert into mensagens (grau, dupla, autor, corpo, anexo)
  values (meu_grau(), null, auth.uid(), btrim(coalesce(p_corpo, '')), v_anexo)
  returning id into novo;
  return novo;
end;
$function$;

CREATE OR REPLACE FUNCTION public.mensagens_novas()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with salas as (
    select 'grau' as tipo, 'grau:' || meu_grau() as sala, meu_grau() as grau, null::uuid as dupla
    union all
    select 'dupla', 'dupla:' || r.group_id, null, r.group_id from relationships r
     where r.kind = 'irmao_selo' and r.ended_reason = 'fim das duplas' and auth.uid() in (r.member_a, r.member_b)
     group by r.group_id),
  base as (
    select coalesce(jsonb_object_agg(s.tipo, (
             select count(*) from mensagens m
              where m.autor <> auth.uid() and m.apagada_em is null
                and ((s.dupla is not null and m.dupla = s.dupla) or (s.dupla is null and m.grau = s.grau))
                and m.criada_em > coalesce((select l.lida_em from mensagens_lidas l
                                             where l.profile_id = auth.uid() and l.sala = s.sala), '-infinity'))), '{}'::jsonb) as j
      from salas s)
  select base.j || jsonb_build_object(
    'particular', (select count(*) from mensagens m
                    where m.para = auth.uid() and m.apagada_em is null and not bloqueio_entre(m.autor, auth.uid())
                      and m.criada_em > coalesce((select l.lida_em from mensagens_lidas l
                                                   where l.profile_id = auth.uid() and l.sala = sala_par(m.autor, m.para)), '-infinity')),
    'pedidos', (select count(*) from companheiros c where c.para = auth.uid() and c.aceito_em is null),
    'avisos', (select count(*) from avisos a where a.profile_id = auth.uid() and a.lido_em is null and a.tipo in ('curtida', 'comentario', 'aceito')))
    from base;
$function$;

-- ---------- E-mails e subida de grau ----------

CREATE OR REPLACE FUNCTION public.send_reminders()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  -- 2) Prazo de avaliação: leituras sem decisão que vencem em até 2 dias.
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

  -- 3) Prazo da prova: 14 dias antes de cada selo, para quem precisa da prova e ainda não enviou.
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
$function$;

CREATE OR REPLACE FUNCTION public.promote_due(p_date date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  dia       date := coalesce(p_date, today_br());
  tem_selo  boolean;
  pessoa    record;
  total     int := 0;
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
      perform queue_email(pessoa.id,
        format('Você subiu para o %s', case when pessoa.grade_level + 1 = 8 then 'Oitava' else 'Grau ' || (pessoa.grade_level + 1) end),
        format(E'No encontro de %s você cumpriu os requisitos e passou para o grau seguinte.\n\nO portal já mostra as novas leituras e o que vem pela frente.',
               to_char(dia, 'DD/MM/YYYY')),
        'promocao');
    end if;
  end loop;
  perform set_config('agora.grade_reason', '', true);
  return total;
end;
$function$;

CREATE OR REPLACE FUNCTION public.track_grade_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.grade_level is distinct from old.grade_level then
    new.grade_since := now();
    insert into grade_history (profile_id, from_level, to_level, reason)
    values (new.id, old.grade_level, new.grade_level, coalesce(nullif(current_setting('agora.grade_reason', true), ''), 'manual'));
  end if;
  new.updated_at := now();
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.email_html_botao(p_url text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case
    when p_url ~ 'portal\.html#reunioes' then 'Abrir a reunião'
    when p_url ~ 'conversa\.html' then 'Abrir a conversa'
    when p_url ~ 'avaliar\.html' then 'Abrir as provas'
    when p_url ~ 'assinar\.html|pagamento\.html' then 'Ver a assinatura'
    when p_url ~ 'perfil\.html' then 'Abrir meu perfil'
    when p_url ~ 'entrar\.html' then 'Entrar na Ágora'
    when p_url ~ 'admin\.html' then 'Abrir o painel'
    when p_url ~ 'pedido\.html' then 'Abrir o pedido'
    when p_url ~ 'minha-banca\.html' then 'Abrir a minha banca'
    when p_url ~ 'novaagora\.org/(mercado|banca/)' then 'Ver no Mercado'
    when p_url ~ 'novaagora\.org' then 'Abrir o portal'
    else 'Abrir o link' end;
$function$;

CREATE OR REPLACE FUNCTION public.email_html_rotulo(p_kind text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case
    when p_kind ~ '^reuniao' then 'Reunião de quinta'
    when p_kind ~ '^padrinho' then 'O padrinho'
    when p_kind ~ '^(grau|selo|encontro)' then 'A escada'
    when p_kind ~ '^(monografia|prova)' then 'As provas'
    when p_kind ~ '^(assin|pedido|livro|bolsa)' then 'A assinatura'
    when p_kind ~ '^jornada' then 'O caminho'
    when p_kind ~ '^mural' then 'O mural'
    when p_kind ~ '^ritual' then 'O ritual'
    when p_kind ~ '^mercado' then 'Mercado da Ágora'
    else 'Ágora' end;
$function$;

-- ---------- Fim das duplas ----------

update relationships set ended_at = now(), ended_reason = 'fim das duplas'
 where kind = 'irmao_selo' and ended_at is null;
update swap_requests set status = 'resolvido', resolved_at = now() where status = 'aberto';
delete from email_outbox where sent_at is null and kind ~ '^dupla';

do $$
declare
  j text;
begin
  foreach j in array array['agora-dupla', 'agora-sortear-duplas'] loop
    if exists (select 1 from cron.job where jobname = j) then perform cron.unschedule(j); end if;
  end loop;
end $$;
select cron.schedule('agora-reuniao', '0 23 * * *', $$select public.lembrar_reuniao()$$); -- 20h em Brasília

drop policy "vídeo da dupla: ouvir" on realtime.messages;
drop policy "vídeo da dupla: falar" on realtime.messages;
drop function pode_usar_canal_video(text);
drop function registrar_video(uuid, text, text, integer, text);
drop function pair_reminders();
drop function sortear_duplas_pendentes();
drop function trocar_duplas_inativas();
drop function staff_draw_pairs(integer, date);
drop function staff_resolve_swap(uuid, boolean);
drop function staff_trocar_dupla(uuid, uuid, boolean, boolean);
drop function draw_seal_siblings(integer, date);
drop function apto_para_dupla(uuid);
drop function ausente_da_dupla(uuid);
drop function request_seal_swap(uuid, text);
drop function seal_checkin(uuid);
drop function set_seal_room(uuid, text);
drop function set_seal_schedule(uuid, integer, time);
drop function valid_call_url(text);

-- Os dois textos que citavam o irmão de selo: a prática do Grau III e uma frase do Caderno I.1.
update grades set practice = replace(practice, 'com o irmão de selo, em que', 'com um companheiro do grau, em que')
 where level = 3 and practice like '%com o irmão de selo, em que%';
update texts set body = replace(body, 'para o seu irmão de selo', 'para os seus companheiros de estudo')
 where body like '%para o seu irmão de selo%';
