-- Cadernos para ler no portal: o texto (Markdown) fica em texts.body. Quem pode abrir o subgrau
-- lê pela função caderno(id); grade_content passa só "has_body", sem o texto inteiro.
-- Fonte editável: conteudo/*.md no repositório (Instrução I em conteudo/instrucao-1.md).

alter table texts add column body text;
alter table texts add column body_updated_at timestamptz;
alter table text_opens drop constraint if exists text_opens_kind_check;
alter table text_opens add constraint text_opens_kind_check check (kind in ('pdf', 'audio', 'texto'));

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

/** O texto de um Caderno, se a pessoa pode abri-lo (mesma regra de grade_content). */
create function caderno(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t texts;
  item jsonb;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select * into t from texts where id = p_id;
  if t.id is null then raise exception 'Caderno não encontrado.' using errcode = 'P0002'; end if;
  select x into item from jsonb_array_elements(grade_content(t.grade_level) -> 'texts') x where x ->> 'id' = p_id::text;
  if item is null then raise exception 'Este grau ainda não foi aberto para você.' using errcode = '42501'; end if;
  if item ->> 'locked' = 'subgrau' then raise exception 'Este Caderno abre com o subgrau %.%.', t.grade_level, t.subgrade_position using errcode = '42501'; end if;
  if item ->> 'locked' is not null then raise exception 'Este Caderno é para assinantes.' using errcode = '42501'; end if;
  -- Conta como abertura (métricas da equipe), uma por pessoa por dia.
  if not exists (select 1 from text_opens where profile_id = auth.uid() and text_id = t.id and kind = 'texto'
                   and opened_at > now() - interval '1 day') then
    insert into text_opens (profile_id, text_id, kind) values (auth.uid(), t.id, 'texto');
  end if;
  return jsonb_build_object('id', t.id, 'grade_level', t.grade_level, 'subgrade_position', t.subgrade_position, 'kind', t.kind,
    'code', t.code, 'title', t.title, 'summary', t.summary, 'body', t.body, 'body_updated_at', t.body_updated_at,
    'pdf_path', t.pdf_path, 'audio_path', t.audio_path);
end;
$$;
revoke execute on function caderno(uuid) from public, anon;
grant execute on function caderno(uuid) to authenticated;

-- Instrução I · A Porta (versão 1.0)
update texts set body_updated_at = now(), summary = coalesce(summary, 'A porta, o céu da Lua e a primeira purificação: Apuleio, Metamorfoses XI.1–6.'), body = $caderno$
Grau I · Mystes · Lua. Subgrau 1.1, Katharmós, a purificação. Para ler na primeira lua do grau, antes da roda.

## Limiar

> Por volta da primeira vigília da noite, acordei num sobressalto e vi a lua cheia, branca demais, que acabava de sair das ondas do mar.
> — Apuleio, Metamorfoses XI.1

Um homem acorda numa praia deserta, perto de Corinto. Ele não é mais um homem: há muitos meses vive no corpo de um asno, por causa de uma pomada roubada e de uma curiosidade maior do que o juízo. Foi vendido, espancado, carregou fardos, viu de perto o pior das pessoas. Agora está sozinho, na areia, e a lua cheia sobe do mar.

Ele não sabe o nome de quem está diante dele. Sabe apenas que aquela luz governa tudo o que cresce e tudo o que míngua. Então se levanta, entra na água, mergulha a cabeça sete vezes e, ainda molhado, reza.

É aqui que começa o Grau I. Não no momento em que Ísis responde, mas um pouco antes: quando alguém reconhece a forma em que está, se lava e pede para voltar a ser quem é. A isso chamamos porta.

## O céu da Lua

O Grau I é o céu da Lua, o primeiro e o mais próximo da Terra. Seu nome é Mystes, do grego myein, fechar os olhos e a boca: quem entra aprende primeiro a se recolher. Sua palavra é ΘΕΜΕΛΙΟΣ (themélios), a pedra de fundação. Tudo o que vier depois, nos seis céus seguintes, vai se apoiar no que se assentar aqui.

A Lua é o astro que muda de rosto todas as noites e continua a mesma. Ela cresce, fica cheia, míngua, desaparece e volta. Os antigos viam nela a medida de tudo o que nasce e morre, e por isso ela governa a geração, as águas, o sono e os sonhos. O próprio Apuleio diz, na cena que vamos ler, que os corpos da terra, do céu e do mar crescem com ela e diminuem com ela.

No Poimandres, o primeiro tratado do Corpus Hermeticum, a alma que sobe pelos sete céus devolve a cada um deles aquilo que recebeu ao descer. Ao céu da Lua, o primeiro, ela entrega a força de crescer e minguar. Esse é o vício que se devolve neste grau: a inconstância, o ir e voltar ao sabor da maré, o começar com fogo e abandonar no meio.

Por isso o Grau I é sobre fundação, ritmo e atenção. Não se pede nada de extraordinário. Pede-se que você volte, todos os dias, ao mesmo lugar e à mesma hora. A Lua ensina pelo exemplo: ela nunca falta.

O primeiro subgrau se chama Katharmós, purificação. Antes de qualquer visão vem a lavagem, como Lúcio no mar. Purificar aqui não é se culpar: é olhar com honestidade para a forma em que se está e decidir o que fica do lado de fora da porta.

No cartão de cada membro, o selo da Lua traz o número 369. É a soma de cada linha do quadrado mágico da Lua, de nove por nove, que Agrippa registrou na Filosofia Oculta. Nove é o número da Lua, e a cor do seu círculo é a prata. Daí o nome das nossas noites de lua cheia: Porta de Prata.

## Antes de ler

A leitura central deste mês é Apuleio, Metamorfoses, livro XI, capítulos 1 a 6. São cerca de cinco páginas.

Apuleio nasceu por volta do ano 124, em Madaura, no norte da África, onde hoje fica a Argélia. Estudou em Cartago e em Atenas, viajou muito, foi orador e filósofo platônico, e conta, num de seus discursos, que passou por vários ritos de mistério na Grécia. Chegou a ser processado por magia, acusado de ter enfeitiçado uma viúva rica para se casar com ela, e se defendeu sozinho no tribunal.

As Metamorfoses são o único romance latino da Antiguidade que chegou inteiro até nós. Santo Agostinho já o chamava de O Asno de Ouro, e o apelido ficou. Os dez primeiros livros contam, com humor e muita malícia, as desventuras de Lúcio, um jovem curioso por magia que, ao tentar virar coruja com a pomada de uma feiticeira, vira asno. No meio do caminho está a história de Eros e Psiquê, que voltará a nos interessar no céu de Vênus.

O livro XI muda de tom de repente. A comédia acaba e começa uma narrativa de iniciação: a aparição de Ísis, o festival do porto, a volta à forma humana e, depois, os ritos que Lúcio atravessa no templo. É um dos poucos relatos antigos, escritos em primeira pessoa, de alguém que passou por um mistério. Por isso os estudiosos voltam a ele sem parar.

**O que ler:** XI.1 a XI.6, da praia até as instruções de Ísis. Se tiver fôlego, leia o livro XI inteiro: são uns trinta capítulos curtos.

**Qual edição:** qualquer tradução integral serve. As de Ruth Guimarães (Editora 34, edição bilíngue), Sandra Bianchet (Appris) e Delfim Leão (Cotovia) são feitas direto do latim. As citações deste caderno são traduções nossas do original.

**Se você usa o PDF da Ágora.** Ele não foi traduzido direto do latim: é a versão portuguesa da tradução castelhana de Diego López de Cortegana, do século XVI, e segue a divisão de capítulos dele. Por isso:

- o trecho do mês (XI.1–6) é o Capítulo I do Décimo primeiro livro, inteiro;
- alguns nomes mudam: "primeiro sono" é a primeira vigília; "pandeiro com soalhas de arame" é o sistro; "irmã do Sol" é Diana, a Ártemis dos gregos; o "jarro de ouro" com a serpente é o vaso sagrado de Ísis;
- há dois erros que mudam o sentido. Onde Ísis se diz "primeira e única garganta de todos os deuses", o latim diz "a face única de todos os deuses e deusas". E onde ela promete "você viverá glorioso, sem amparo e tutela", o latim diz o contrário: "viverás glorioso sob a minha tutela".

## Mapa de leitura

Leia uma vez inteira, sem parar. Na segunda leitura, com o diário aberto, procure estas cinco coisas:

1. **A hora e o lugar (XI.1).** Primeira vigília, lua cheia, o mar. Repare como Apuleio prepara a cena antes de qualquer palavra sagrada. A porta tem hora marcada.
2. **O gesto antes da prece (XI.1).** Lúcio não reza logo. Primeiro se levanta, entra no mar e mergulha a cabeça sete vezes, porque "o divino Pitágoras" ensinou que sete é o número mais próprio dos ritos. Purificar vem antes de pedir.
3. **A prece de muitos nomes (XI.2).** Lúcio não sabe a quem fala. Chama-a de Ceres, de Vênus celeste, de irmã de Febo, de Prosérpina, e pede apenas uma coisa: "devolve-me a mim mesmo, Lúcio".
4. **A aparição (XI.3–4).** Anote cada objeto que a deusa traz: a coroa com um disco no meio, as serpentes, as espigas de trigo, o sistro, o vaso de ouro, o manto negro bordado de estrelas com a lua cheia no centro. Cada um vai aparecer de novo ao longo da escada.
5. **O que ela pede em troca (XI.5–6).** Ísis diz seus nomes, revela o verdadeiro, ensina como Lúcio vai voltar a ser homem no dia seguinte e diz o preço: o resto da vida dele lhe pertence. Pergunte-se o que significa receber algo dessa altura.

Um sexto ponto atravessa o capítulo inteiro: o sonho. Lúcio adormece depois da prece, e é dormindo que vê Ísis sair do mar. Ela mesma conta que dará as ordens ao sacerdote "em sonhos". Nos mistérios de Ísis, o sonho é o canal por onde a deusa fala. Por isso, neste grau, o diário de sonhos começa junto com a leitura.

Uma frase para guardar, dita por Ísis no começo de XI.5:

> Eis-me aqui, Lúcio, movida pelas tuas preces: eu, mãe da natureza, senhora de todos os elementos, origem primeira dos séculos.

## Glossário

| Termo | O que quer dizer |
|---|---|
| Katharmós | Purificação, em grego. Nome do primeiro subgrau. |
| Mystes | Quem fecha os olhos e a boca; o que entra nos mistérios. Nome do Grau I. |
| Themélios | Pedra de fundação. Palavra do selo da Lua. |
| Vigília | Cada uma das quatro partes em que os romanos dividiam a noite. A primeira começa ao pôr do sol. No PDF da Ágora: "primeiro sono". |
| Sistro | Chocalho de metal, com hastes que tilintam, usado nos ritos de Ísis. No PDF da Ágora: "pandeiro com soalhas de arame". |
| Navigium Isidis | O "navio de Ísis", festa do início de março que reabria a navegação. É nela que Lúcio volta a ser homem. |

## O fio

A leitura central é o chão comum. As outras duas são opcionais e mostram o mesmo tema por outros caminhos.

**Complementar:** O Pastor de Hermas, Parábola IX.16. Escrito em Roma no século II, mais ou menos na mesma época de Apuleio, por um cristão que tinha visões. Numa delas, as pedras que vêm do fundo das águas sobem para construir uma torre. O pastor explica: "o selo é a água". Desce-se à água morto e sobe-se vivo. É a mesma imagem de Lúcio no mar, vista do outro lado do mundo religioso do século II. Quando a Ágora fala em selo, é nesse sentido antigo: a marca de quem atravessou.

**Aprofundamento:** Walter Burkert, Antigos Cultos de Mistério, capítulo "A experiência extraordinária". Burkert foi um dos maiores historiadores da religião grega. Neste livro, nascido de um ciclo de conferências, ele compara os mistérios de Elêusis, de Dioniso, da Grande Mãe, de Ísis e de Mitra, e mostra que eles não eram religiões fechadas: quem se iniciava continuava honrando os outros deuses. No capítulo indicado, o livro XI de Apuleio aparece como testemunho central do que se vivia nesses ritos. Não encontramos tradução em português; há edições em inglês (Harvard, 1987) e em espanhol (Trotta, 2018).

Os dois fios fixos do grau, que acompanham os quatro meses:

- **Dante, Paraíso, cantos II a V.** O céu da Lua, onde ficam as almas que não cumpriram os votos que fizeram, não por maldade, mas por fraqueza. É lá que Piccarda diz o verso que resume o grau: "e na sua vontade está a nossa paz" (III.85).
- **Agrippa, Filosofia Oculta, livro I, capítulo 24.** O que é da Lua: a prata, as águas, as pedras claras, os animais e as plantas que mudam com ela. É o inventário das correspondências deste céu.

Se tiver fôlego para o livro XI inteiro, repare em quatro passagens que voltam ao longo da escada. Entre parênteses, onde ficam no PDF da Ágora.

- **XI.15, o sermão do sacerdote (Capítulo II).** Logo depois de Lúcio voltar a ser homem, o sacerdote explica por que ele caiu: a "curiosidade sem proveito". E diz que a fortuna cega, querendo castigá-lo, acabou por trazê-lo à fortuna que vê.
- **XI.20, o sonho do servo Cândido (Capítulo III).** Lúcio sonha que lhe trazem coisas da Tessália por um servo chamado Cândido. Na manhã seguinte chegam os seus criados com o seu cavalo branco, candidus em latim. O sonho anunciou por imagem o que viria. É um bom exemplo para o seu diário.
- **XI.21, a pressa freada (Capítulo III).** Lúcio quer ser iniciado logo, e o sacerdote o segura "como os pais temperam os desejos apressados dos filhos": quem marca a hora é a deusa. É a mesma lição do horário fixo e das datas de selo.
- **XI.23, o sol à meia-noite (Capítulo III).** Lúcio conta que chegou aos confins da morte, atravessou todos os elementos e, à meia-noite, viu o sol brilhando. Guarde essa imagem: ela só vai se abrir no céu do Sol, no Grau IV.

## Fonte e leitura da Ágora

Todo caderno separa o que a fonte diz do que nós lemos nela. É o mesmo cuidado que pedimos na sua monografia: a tradição fica mais forte quando se sabe onde termina o texto e onde começa a interpretação.

| O que a fonte diz | O que a Ágora lê |
|---|---|
| Lúcio mergulha a cabeça sete vezes porque Pitágoras ensinou que sete é o número mais próprio dos ritos (XI.1). | As sete imersões como os sete céus da escada: antes de subir, a alma passa uma vez por cada um. |
| A lua faz crescer e minguar os corpos da terra, do mar e do céu (XI.1). No Poimandres, a alma devolve ao céu da Lua a força de crescer e minguar (CH I.25). | São dois textos diferentes, e quem os une somos nós. Neles lemos a lição do primeiro selo: devolver a inconstância. Por isso o Grau I começa pelo horário fixo. |
| Lúcio pede: "devolve-me a mim mesmo" (XI.2). | A porta não transforma ninguém em outra pessoa. Ela devolve cada um a si. O asno é a forma de quem vive puxado pelos apetites. |
| O sacerdote diz que Lúcio caiu pela "curiosidade sem proveito" e que a fortuna cega, querendo castigá-lo, acabou por trazê-lo à deusa. Agora ele está sob a fortuna que vê (XI.15). | O que se purifica em Katharmós não é a curiosidade, que é o motor da Ágora, mas a curiosidade sem juízo: querer o poder sem o caminho, como Lúcio, que quis virar coruja com uma pomada. Subir a escada é trocar a fortuna cega pela que vê. |
| Ísis tem muitos nomes, conforme o povo, e um nome verdadeiro, usado pelos egípcios e pelos etíopes (XI.5). | Por trás dos nomes das tradições pode haver uma mesma presença. A escada passa por muitas fontes, cristãs, pagãs, judaicas e herméticas, sem obrigar ninguém a escolher uma. |
| Ísis exige de Lúcio o resto da vida, até o último suspiro, e promete prolongá-la a quem a servir com "perpétua castidade" (XI.6). | A Ágora não pede isso. O pacto do Grau I é com o estudo e com a constância. Ninguém é obrigado a abstinência nenhuma, e sair é sempre livre. |
| Lúcio conta que chegou aos confins da morte e viu o sol à meia-noite, mas cala o rito: "a nenhum convém sabê-lo" (XI.23). | Na Ágora não há conhecimento secreto: todos os textos são públicos e podem ser conferidos. O que não se transmite por palavras é a experiência de cada noite, que só se tem vivendo. |
| Para Hermas, "o selo é a água": desce-se morto e sobe-se vivo (Parábola IX.16). | O selo como travessia. Cada noite de selo marca uma passagem que já foi feita no estudo e na prática dos meses anteriores. |

## A prática do mês

A prática de Katharmós tem três partes, e todas cabem num dia comum. O que importa não é a duração, é a volta diária.

**1. Escolha o seu horário fixo.** No portal, em Meus dados, defina a hora em que você vai voltar à prática todos os dias. Pode ser 21h, como os nossos encontros, ou outra que caiba na sua vida. A vela do seu perfil mostra os últimos catorze dias: derrete quando você falta e se refaz quando você volta.

**2. Olhe a Lua toda noite.** Procure a Lua no céu e anote no diário:

- a fase (crescente, cheia, minguante, nova);
- a hora;
- o lugar onde ela está ou onde nasceu (sobre qual prédio, árvore ou morro).

Se estiver nublado, anote "nublado". Se for lua nova, anote "não vista". O gesto de procurar conta tanto quanto o de ver. Em três ciclos, você vai conhecer o caminho da Lua sobre a sua casa.

**3. Medite com o sigilo, 5 minutos.** No seu horário fixo:

1. Acenda uma vela e coloque o sigilo na altura dos olhos, a cerca de um braço de distância.
2. Fixe o olhar no sigilo, sem desviar.
3. Feche os olhos e sustente a imagem que ficou.
4. Entoe por dentro a palavra do selo: themélios.
5. Ao sino do portal, abra os olhos e registre o que viu e o que sentiu.

Nos próximos meses o tempo cresce: 10, 15 e 20 minutos.

**Para as noites.** Ísis falou a Lúcio enquanto ele dormia. Antes de dormir, leia a pergunta do grau, "O que eu deixo na porta?", e deixe que ela vá com você para o sono. Ao acordar, antes de se levantar, registre o que sonhou na aba Sonhos do diário.

**O que vem a seguir.** Na próxima lua, no subgrau Parádosis, você vai escrever a Carta do Limiar, a primeira página do seu diário. Comece desde já a anotar, sem pressa, o que você quer deixar do lado de fora da porta.

Se em qualquer prática você sentir um mal-estar forte, pare, acenda a luz, beba água e fale com a equipe. O corpo vem primeiro.

## Perguntas

Para o diário, durante todo o grau:

> O que eu deixo na porta?

Não responda de uma vez. Volte a ela toda semana e veja como a resposta muda junto com a Lua.

Para a roda deste mês:

1. Lúcio só encontra a porta depois de um ano como asno, sozinho numa praia. É preciso chegar ao fundo para a porta aparecer? Ou dá para reconhecer a própria forma antes disso?
2. Ísis tem muitos nomes e um nome verdadeiro. O que isso diz sobre os nomes que damos ao sagrado, e sobre o modo como a Ágora lê tradições tão diferentes?
3. O que, na sua vida, cresce e míngua como a Lua? O que seria, na prática, devolver isso ao primeiro céu?

Leve para a roda uma frase do texto que tenha ficado com você, anotada com a referência (livro e capítulo).

## Referências

### Leitura central

- Apuleio, Metamorfoses (O Asno de Ouro), livro XI, 1–6. Traduções feitas do latim: Ruth Guimarães, Editora 34, 2019, bilíngue (primeira edição pela Cultrix, 1963); Sandra Braga Bianchet, As Metamorfoses de um Burro de Ouro, Appris, 2020; Delfim Leão, O Burro de Ouro, Cotovia, 2008.
- PDF distribuído pela Ágora: versão portuguesa da tradução castelhana de Diego López de Cortegana (século XVI), com a divisão de capítulos de Cortegana. Veja a nota em Antes de ler.

### Complementar

- O Pastor de Hermas, Parábola IX.16. Texto cristão de Roma, século II, reunido entre os Padres Apostólicos.

### Aprofundamento

- Walter Burkert, Ancient Mystery Cults, Harvard University Press, 1987; em espanhol, Cultos mistéricos antiguos, Trotta, 2018. Capítulo "A experiência extraordinária".

### Fios fixos e fontes citadas

- Corpus Hermeticum I (Poimandres), 24–26: a subida da alma pelos sete céus.
- Dante, Paraíso, cantos II a V; o verso de Piccarda em III.85.
- Agrippa, Filosofia Oculta, livro I, cap. 24 (o que é da Lua) e livro II, cap. 22 (o quadrado da Lua).
- Apuleio, Metamorfoses XI.23 (a meia-noite e o sol), para ler mais adiante.

---

Instrução I da Ágora · versão 1.0 · citações de Apuleio, Hermas, Hermes e Dante em tradução nossa.
$caderno$
 where grade_level = 1 and subgrade_position = 1 and kind = 'instrucao';
