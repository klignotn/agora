# Funcionalidades

## A escada

| Nível | Nome | Planeta | Metal | Acesso |
|---|---|---|---|---|
| 0 | Ágora aberta | (fora da escada) | (nenhum) | Grátis. Toda conta começa aqui |
| I | Mystes | Lua | prata | Grátis (aulas marcadas `requires_subscription` só para assinantes) |
| II | Hermeneus | Mercúrio | mercúrio | Assinatura ativa |
| III | Philos | Vênus | cobre | Assinatura ativa; pode convidar |
| IV | Epoptes | Sol | ouro | Assinatura ativa |
| V | Phylax | Marte | ferro | Assinatura ativa |
| VI | Euergetes | Júpiter | estanho | Assinatura ativa |
| VII | Didaskalos | Saturno | chumbo | Assinatura ativa |
| VIII | Oitava | Estrelas fixas | (nenhum) | O fim da escada |

A tabela visual (cores, ícones, quadrados mágicos) está em `GRAUS`, em `js/ui.js`; a doutrina (palavra,
vício, ofício, fios de Dante e de Agrippa, prática, prova) está em `grades`.

**Doutrina por grau:** cada pessoa lê os graus só até o próprio; os acima aparecem trancados
(`graus_visiveis()`). A equipe lê todos.

**Subgraus:** sobem sozinhos. Subgrau = 1 + número de encontros (`meetings`) depois da entrada no grau,
até 4. Na noite do encontro, a virada é às 22h de Brasília (`subgrade_for()`).

**Subir de grau:** `promote_due()` roda todo dia às 21h30 e promove, na data do selo, quem cumpriu
`requirements_for()`:

| Requisito | Detalhe |
|---|---|
| Luas cheias no grau | Pelo menos `grades.min_moons` (padrão 3) |
| Leituras centrais | Todas as leituras centrais do grau marcadas como lidas |
| Monografia | Com "passa", quando `requires_monograph` |
| Reuniões de quinta | `grades.min_checkins` (no Grau III, 6) |
| Assinatura | Ativa, do Grau II em diante |

Do Grau 0 ao Grau I não há requisito: sobe, na Porta de Prata, quem criou a conta antes do dia dela.

No Grau 0 basta estar em qualquer Porta de Prata. A equipe também pode mudar o grau no painel
(`staff_set_grade`). O ofício diário, a vela e a assiduidade **não** entram nos requisitos.

## Para quem não tem conta

- **Landing page (`index.html`):** o que é a Ágora, a escada, o Primeiro Selo (o vídeo, que só carrega
  depois do clique, e o carrossel dos altares), "Quem conduz", o que a conta gratuita e a assinatura
  abrem, o calendário dos próximos encontros (vindo de `meetings`, com dados estruturados schema.org para
  os buscadores, e botões para pôr o encontro na agenda) e os planos. O rodapé leva às páginas abertas.
- **Começar (`comecar.html`):** a página de chegada dos links curtos de divulgação (`/ig`, `/stories`,
  `/reels`, `/yt`, `/discord`, em `_redirects`). Mostra o próximo encontro e o caminho para criar a conta.
- **Origem do cadastro:** `js/origem.js` guarda no navegador, por 90 dias, o primeiro contato (as marcas
  `utm_*` do link, o domínio que trouxe a pessoa e a página de chegada) e limpa os `utm_*` da barra de
  endereço. No cadastro, a origem vai junto com a conta (`profiles.origem`); no login com Google, chega
  pelo `registrar_origem()` na primeira visita ao portal. Nada vai para serviços de terceiros.
- **Entrar (`entrar.html`):** entrar, criar conta, esqueci a senha. Quando os e-mails estão perto do teto
  ou já há gente esperando, o cadastro entra na **fila de cadastro**: a tela mostra a posição real
  ("Você é o número X", atualizada a cada 20 s) e oferece pular a fila assinando. O cron manda o link na
  vez da pessoa; ao abrir, ela escolhe a senha.
- **Entrar com Google:** com `googleLogin: true` no `config.js` (e o provedor configurado no Supabase),
  aparece "Continuar com o Google". A conta nasce sem a confirmação de 18 anos e dos termos: a caixa
  marcada no cadastro vale para o Google, e quem entra sem ela confirma numa janela do portal
  (`confirmar_idade()`).
- **Assinar (`assinar.html`):** nome, e-mail, WhatsApp, CPF, plano, forma de pagamento, cupom, convite e
  as confirmações. O WhatsApp é opcional (LGPD). Exige login, salvo quem vem da fila (`?fila=TOKEN`).
  `?convite=CODIGO` preenche o código. O plano apoiador só aparece com `planoApoiador: true` no
  `config.js`; com ele escolhido, a caixa do cupom some.
- **Pagamento (`pagamento.html`):** em análise, QR Code (Pix Automático, quando ligado) e assinatura ativa.

### Páginas abertas a todos

Ferramentas sem login, para quem chega pela busca ou por indicação. Cada uma termina com um convite para
criar a conta e está no mapa do site (`mapa-paginas.xml`). Estilo comum em `publico.css`; `js/publico.js` registra a origem.

| Página | O que faz |
|---|---|
| `horas-planetarias.html` | A tabela das 24 horas planetárias de hoje numa capital (as 27 do Brasil e Lisboa) ou na localização do aparelho, com a hora atual e a seguinte. `?cidade=recife` abre direto numa cidade. O cálculo (nascer e pôr do sol, ordem caldaica) fica em `js/horas.js` e o quadro em `js/horas-quadro.js`, os mesmos de Magia na Prática |
| `leitura-do-dia.html` | A leitura do dia do ofício, só a de hoje (`leitura_publica()`), com botão de compartilhar |
| `sigilo.html` | O gerador de sigilo nos sete quadrados mágicos de Agrippa: a frase vira um traço sobre o quadrado do planeta escolhido, com download em SVG e PNG. Tudo no navegador |
| `glossario.html` | Os nove graus, os subgraus, os termos da escola e da tradição, com âncoras para cada termo |

## Portal (`portal.html`)

Organizado em capítulos numerados (I, II, III…), montados só com o que vale para a pessoa:

1. **Hoje:** o ofício do dia, a pergunta da noite do selo (quando há), a próxima ação, a prática do dia e
   o oniromante (leitura de sonhos).
2. **Seu grau:** onde a pessoa está (grau, subgrau, objetivo) e a trilha até o próximo selo.
3. **Estudo do grau:** o cabeçalho do estudo, o Caderno da lua (o do subgrau em que a pessoa está, com
   a Instrução do grau num link ao lado; enquanto a lua não tem Caderno com texto, a Instrução ocupa o
   lugar), "Este mês" (passo, prática, pergunta da lua, prova) e o estudo completo (palavra do selo,
   Dante, Agrippa, textos da Ágora, aulas e leituras com "Abrir o texto", "marcar como lida" e "Minhas
   anotações").
4. **Monografia:** a prova do grau, quando já abriu.
5. **Pessoas:** o padrinho, o próximo encontro, o grupo dos assinantes e as monografias para
   avaliar.
6. **Como funciona:** a explicação da escada, recolhida.

Um endereço com âncora (ex.: `portal.html#leituras`) rola até o ponto certo depois de montar a página. A
palavra do selo em grego vem com a transliteração, para saber como entoá-la (`transliterar()` em `ui.js`).

**Noite do selo:** nos 7 dias depois de subir de grau (a Porta de Prata inclusive), o capítulo Hoje
pergunta uma vez "De 0 a 10, quanto você indicaria a Ágora a alguém próximo?" e "Por quê?". A pessoa
responde ou dispensa ("Agora não"); nos dois casos a pergunta não volta (`pergunta_selo`,
`responder_selo`). Ao responder, quem fechou um grau recebe o link do livro desse grau. A equipe vê as
notas sem nomes (aba Turmas).

## Busca (`busca.html`)

Um campo no capítulo do estudo leva à busca: leituras, Cadernos e aulas dos graus abertos para a pessoa, e
as anotações e o diário dela. Não diferencia acento nem maiúscula ("simbolo" acha "Símbolo"). O acesso é o
do portal: o que está trancado (subgrau futuro ou assinatura) aparece só com o título e o motivo, nunca com
trecho do texto (`buscar_portal`).

## Ofício diário (Grau I em diante)

Cerca de 15 minutos por dia, em três tarefas. Cumpridas as três, o dia se completa e acende uma estrela.

| Tarefa | Como |
|---|---|
| Leitura do dia | A mesma para toda a Ágora, só naquele dia (`daily_readings`, kind `dia`). Nos dias de rito ou selo, a leitura é a do rito |
| Prática da etapa | Sessão guiada em `meditacao.html?oficio=1`, um passo de cada vez, com contagem regressiva e sino |
| Linha no diário | Resposta à pergunta da etapa (vai para `journal_entries`, kind `grau`) |

- **Etapas:** o Grau I tem 8. A etapa começa na 1 e avança a cada 7 dias de prática, sem passar de
  subgrau × 2 (`etapa_atual`).
- **Céu do grau:** no Grau I, cada dia completo acende uma das 28 mansões da Lua na lunação corrente
  (de lua cheia a lua cheia). Antes da primeira lua cheia cadastrada, a lunação é estimada pelo mês
  sinódico.
- **Planeta do dia:** segue o dia da semana (domingo Sol, segunda Lua, terça Marte, quarta Mercúrio,
  quinta Júpiter, sexta Vênus, sábado Saturno).
- **Florilégio:** os fragmentos das leituras ficam guardados; `florilegio.html` imprime tudo com o nome do
  membro na capa.
- **Lembrete do ofício:** perto do horário fixo, por e-mail ou, para quem ativou no perfil, por
  notificação no celular (Web Push, até 5 aparelhos). Com aparelho inscrito, o e-mail não sai. No iPhone,
  a notificação exige pôr o site na tela de início; o perfil explica.
- **Vigília:** a semana antes de cada noite de selo. Só nela dá para recuperar um dia que ficou selado,
  um por dia (`recover_day`).
- **Insígnias:**

| Insígnia | Como se ganha |
|---|---|
| Semana planetária | Sete dias completos seguidos, um de cada planeta |
| Coroa da Lua | As 28 mansões acesas numa mesma lunação. Abre um fragmento raro no Florilégio e a gravura do planeta em alta resolução |
| Três luas | Três Coroas da Lua no mesmo grau |
| Selos de etapa (Etapa 1 a 8) | Concluir cada etapa da prática |

O perfil mostra cada insígnia com o que falta (ex.: "4 de 7 dias seguidos") e um atalho para praticar.

**Grau 0:** com `settings.pratica_grau0 = 'on'`, quem está no Grau 0 tem o ofício, a vela, a meditação, o
horário fixo e o lembrete como no Grau I. O grau continua 0.

**Calendário editorial:** a equipe (escada, ritos) cadastra as leituras na aba Ofício do painel (grade
do mês, editor com prévia, importação de CSV). O painel avisa as lacunas dos próximos dias e mostra de
quando a quando as leituras estão publicadas.

## Perfil (`perfil.html`)

Quatro vistas, com abas fixas no celular e navegação lateral no computador:

| Vista | Seções |
|---|---|
| Você | Cartão de membro (foto, nº, grau, padrinho, núcleo, ofício), "Céu, vela e insígnias" (céu do grau, vela dos últimos 14 dias, calendário de presença, insígnias, selos de etapa), convites e, do Grau III em diante, a bolsa solidária |
| Diário | O diário em abas: Grau (com o link do livro do grau), Sonhos, Meditação e Mês |
| Estudo | Florilégio, monografias, Cadernos |
| Conta | Assinatura, dados pessoais (horário fixo, lembrete do ofício por e-mail ou notificação, "E-mails da escola"), segurança (senha), histórico, "Baixar meus dados" e excluir conta |

Os links com `#` abrem a vista certa (ex.: `perfil.html#diario-sonhos`).

**Diploma do grau (`diploma.html?grau=N`):** cada grau alcançado tem um diploma com nome, número de membro, data da passagem e selo, para imprimir (A4 deitado) ou baixar como imagem. O link fica em cada passo do histórico. O cartão de membro mostra o céu do nascimento, se a pessoa o guardou em Magia na Prática.

**Vela e presença:** a presença é marcada no primeiro acesso do dia; "Acender a vela" vale até 60 min do
horário fixo (padrão 21:00). No horário conta 1 ponto, fora dele 0,5. "Estive no encontro" fica aberto
na noite do encontro (20h30 às 3h).

**Assiduidade:** índice de 0 a 100 dos últimos 90 dias. Critérios que não se aplicam saem da conta. Não
usa o diário, as anotações, as análises nem o pagamento, e não muda a subida de grau. O membro só o vê em
"Baixar meus dados"; a equipe vê na aba Assiduidade.

**Baixar meus dados:** um JSON com o perfil (inclusive a origem do cadastro), a assinatura, o histórico de
graus, o diário, as análises, as anotações, as presenças, os ofícios, o Florilégio, as práticas, as
insígnias, os convites, os aparelhos com notificação e as notas da noite do selo.

**Excluir conta:** `delete_my_account('EXCLUIR')` apaga a conta e tudo o que depende dela. Com assinatura
paga ativa, pede o cancelamento antes.

## E-mails da escola

Além dos e-mails do serviço (confirmação, lembrete da reunião, avaliações), a função `enviar_jornada()` manda, a cada
30 minutos e pela mesma fila (`email_outbox`):

| E-mail | Quando |
|---|---|
| Boas-vindas | Dias 0, 1, 3, 7 e 14 depois da confirmação do e-mail, só para contas confirmadas depois que a jornada foi ligada (`settings.jornada_desde`). O texto muda conforme a pessoa já fez ou não o primeiro ofício e já assina ou não |
| Resgate | Para quem parou o ofício há 7 dias ou mais, com a pergunta do grau; no máximo um a cada 30 dias |
| Pagamento | Aviso 2 dias depois do vencimento e outro quando a assinatura pausa |

Boas-vindas e resgate respeitam "E-mails da escola" (`profiles.emails_escola`, no perfil). A jornada deixa
folga no teto diário para as confirmações de cadastro, manda no máximo 80 por rodada e, fora do dia 0, só
das 9h às 21h.

## Diário

Só do dono: nem a equipe lê. Abas com explicação no topo:

| Aba | O que tem |
|---|---|
| Grau | As linhas do ofício e as anotações do grau |
| Sonhos | 1 incubar, 2 registrar (com os tipos de sonho de Macróbio), 3 leitura (IA), 4 seus sonhos |
| Meditação | Os registros das meditações com o sigilo |
| Mês | A visão geral do mês inteiro e a síntese |

**Livro do grau (`livro.html`):** o diário, os sonhos, as meditações e as leituras guardadas no
Florilégio durante um grau, numa página para salvar em PDF ou imprimir, com o selo do grau e o nome na
capa. `?grau=N` abre um grau já vivido (nunca acima do atual); sem o parâmetro, o grau atual, ainda em
curso. O período sai do histórico de graus; tudo é montado no navegador com os dados da própria pessoa.

**Análise por IA:** para assinantes do Grau I em diante, depois de dar consentimento
(`profiles.ai_consent_at`), até 20 por mês. Lê um registro, faz a síntese do mês ou lê as anotações do
grau. Envia só texto, grau, subgrau e etiquetas; nunca nome ou contato. Ver
[funcoes-edge.md](funcoes-edge.md#analisar-diario).

## Meditação com o sigilo (`meditacao.html`)

Roteiro, duração por subgrau (5, 10, 15 ou 20 min, editável), tela escura com o sigilo (`img/sigilo.png`
usado como máscara, que pega a cor do lugar), sino por Web Audio no início e no fim (no fim também
vibração no celular e um clarão suave, para quem está sem som), e o registro logo depois, que vai para o
diário.

## Cadernos (`caderno.html`)

Os textos da Ágora: Caderno de Instrução (`kind = instrucao`) e Caderno I.1… (`kind = monografia`). O
texto vem de `caderno(id)`, que só entrega a quem pode abrir aquele subgrau; a lista do portal recebe
apenas `has_body`. Leitura com índice das seções e capitular. PDF e áudio ficam no bucket `textos`, por
link assinado de 1 hora.

## Monografias

Uma por grau, do I ao VII, com tema e tamanho em `grades` e estrutura em quatro partes. Abre no subgrau 3
e fecha 14 dias antes do selo.

`rascunho` → `enviada` → `em_leitura` → `passa` ou `ainda_nao` (com devolutiva).

Na entrega, o banco sorteia avaliadores. Em `avaliar.html` eles leem um cartão anônimo, em coluna de
leitura, com o formulário fixo ao lado: quatro critérios de sim ou não. Empate chama um terceiro
avaliador. A equipe (escada) acompanha na aba Provas e pode trocar ou acrescentar avaliadores.

## Reunião de quinta

- **O que é:** toda quinta, às 21h, todos os graus conversam sobre uma leitura. A pauta (tabela `reunioes`)
  tem o tema, um resumo, o trecho para ler antes, o link do texto quando a leitura é do grau da pessoa, e as
  perguntas da conversa. As primeiras 14 vão de 07/01 a 15/04/2027, sem a Quinta-feira Santa (25/03).
- **No portal (`js/reunioes.js`):** a roda com 12 quintas (acesas, as que a pessoa foi), o tema da vez,
  "Para conversar" e "Próximas quintas". No dia, o cartão sobe para antes do estudo.
- **Entrar:** a sala abre às 20h30 e fica até a meia-noite, no link da pauta ou no Discord. Entrar pelo portal
  marca a presença; até o fim da sexta, quem entrou por fora toca em "Estive na reunião".
- **Conta em:** assiduidade (até 15 pontos), ranking (3 por reunião) e requisito do Grau III (6 reuniões).
- **Lembrete:** só para quem toca em "Me lembre", às 20h, por notificação ou e-mail.
- **Equipe:** a pauta em Painel → Conteúdo; quem foi, com incluir e tirar, em Painel → Turmas.
- **O fim das duplas:** um aviso único conta a mudança a quem já tinha conta (marcado no aparelho e em
  `user_metadata.aviso`). As mensagens das duplas que estavam ativas ficam em Conversa, só para ler.

## Padrinho e convites

- **Convites:** do Grau III em diante (ou equipe), até 3 abertos, válidos por 30 dias. Código
  `AGORA-XXXXXX`, com "Copiar link" e "Enviar no WhatsApp" (`assinar.html?convite=CODIGO`).
- Quem assina com o código vira afilhado quando o pagamento é confirmado, e o padrinho recebe um e-mail.
- **Padrinho:** enquanto o afilhado está no Grau 0 ou I, o portal dos dois mostra três encontros com data
  sugerida pelo calendário e "Feito".
- **Bolsa solidária:** a cada três afilhados com assinatura paga ativa, a Ágora abre uma bolsa integral
  em nome do padrinho: um cupom de 100%, de um uso, criado por `abrir_bolsas_padrinhos()` (todo dia às
  6h15). A equipe entrega o cupom a quem não pode pagar (painel, aba Assinaturas). Conta quem paga no
  dia; a bolsa aberta não se fecha se um afilhado cancelar depois. O padrinho vê no perfil quantas bolsas
  abriram em seu nome, nunca quem dos afilhados assina.

## Conversas (`conversa.html`)

O mural, a sala do grau (todos do mesmo grau) e as conversas particulares, em tempo real. Quem tinha
mensagens com a dupla quando elas acabaram vê também a aba "Antiga dupla", só para ler. Não há e-mail de mensagem: o portal mostra
quantas há de novas.

Uma mensagem pode levar um anexo: o ofício completo do dia, uma insígnia, uma leitura, um Caderno ou um
item de Magia na Prática. O cliente manda só `{tipo, ref}`; o banco confere que aquilo existe e é da
pessoa (ou está ao alcance do grau dela) e monta o cartão com um link do próprio portal.

## Magia na Prática (`magia.html`)

A vitrine dos assinantes: o ritual do mês, oficinas práticas, a biblioteca (PDFs) e o encontro ao vivo de
perguntas e respostas (com a gravação depois), mais as horas planetárias. Todos os logados veem título,
resumo e prévia; o texto completo, os arquivos, o vídeo e o link da sala só vão para quem assina (ou é da
equipe). A equipe (escada, ritos) publica pela aba Conteúdo.

As horas planetárias de hoje (a tabela inteira, com a hora atual e a seguinte) são abertas a todos os
logados, como na página pública; os próximos sete dias, para planejar a semana, são dos assinantes. A
cidade escolhida (ou "Usar minha localização") fica só no navegador.

Também para assinantes (quem não assina vê cada seção com o cadeado e o convite):

| Função | O que faz |
|---|---|
| Marcar a prática na hora do planeta | Escolhe o planeta, uma das próximas cinco horas dele (na cidade do quadro), o tipo (etapa, sigilo, ritual, livre) e uma nota. `agendar_pratica()` guarda; `avisar_praticas()` manda notificação ou e-mail uns 6 minutos antes. Baixa um `.ics` com alarme. Até 20 marcadas, até 30 dias à frente |
| A sorte do dia | `tirar_sorte()` sorteia um parágrafo das leituras já passadas, um por dia (a mesma se abrir de novo). Pode ir para o diário do grau com uma linha da pessoa |
| Arquivo das leituras (`leituras.html`) | Todas as leituras do dia anteriores, com busca por palavra e filtro por planeta, 30 por página. Quem não assina vê só os títulos das últimas sete |
| Pergunte ao texto | No arquivo e no fim de cada Caderno: uma pergunta (até 600 caracteres) respondida pela IA a partir do próprio texto. Mesmo portão e mesma cota da análise do diário (`kind` `pergunta`) |
| O céu do nascimento | Data, hora e cidade calculam o dia e a hora planetária do nascimento no aparelho; o banco guarda só os dois planetas (`salvar_nascimento`), que aparecem no cartão do perfil. Gera uma imagem para compartilhar |
| Círculos de leitura | Grupos de 3 a 20 pessoas do mesmo grau, com um encontro mensal por vídeo. Um círculo por grau por pessoa. O link da sala e os nomes só aparecem para quem está dentro. As duas últimas vagas são do plano anual. Lembrete um dia antes |
| Áudio das etapas | Se a etapa da prática tem áudio (`practice_stages.audio_path`, bucket `praticas`), o assinante ouve a versão guiada antes da sessão |
| Magia antecipada | Itens com `liberado_em` no futuro abrem antes para o plano anual, com o selo "Antes para o plano anual" |

## Assinatura

| Situação | O que acontece |
|---|---|
| Pix comum (padrão) | Fatura do Asaas; a cada ciclo, uma nova cobrança Pix por e-mail |
| Pix Automático (quando ligado) | QR Code que paga o primeiro ciclo e autoriza os seguintes |
| Cartão | Fatura do Asaas; o cartão fica salvo |
| Plano apoiador (desligado por padrão) | Mensal, acima do plano mensal; a diferença paga bolsas. Não aceita cupom. Aparece com `planoApoiador: true` no `config.js` |
| Anual com o livro impresso (desligado por padrão) | R$ 449 por ano. Tudo do anual mais um livro do grau impresso e enviado por ano de assinatura. Pede o endereço de entrega no checkout, não aceita cupom. Aparece com `planoLivro: true` no `config.js` |
| Pausa (mensal e apoiador) | No perfil, uma vez a cada 12 meses, 1 ou 2 meses sem cobrança (não vale para Pix Automático nem bolsa). Começa quando acaba o período pago; o status vira `pausado`, o conteúdo de assinante fecha e o tempo pausado não conta para o grau. A pessoa pode voltar antes. Edge Function `pausar` |
| Círculo | R$ 79,90/mês ou R$ 799/ano: roda mensal com a equipe, devolutiva da monografia, um curso por trimestre e 25% nos cursos, tudo do anual |
| Tutoria Individual VIP (fora de venda) | Não aparece mais em nenhum lugar do site e o checkout recusa assinatura nova ou troca para ela (`FORA_DE_VENDA` em `util.ts`). Quem já assina continua: R$ 899,90/mês, 4 encontros individuais de 1 hora por mês e tudo do Círculo; a aba Níveis do painel segue marcando as tutorias |
| Instalar o app | No Início, só em celular e tablet (`js/instalar.js`): um toque instala, onde o navegador deixa; nos outros e no iPhone, abre o passo a passo. Some para quem já abriu pelo app ou tocou em "Já instalei"; "Agora não" esconde por 30 dias. O botão também fica em "Como funciona" e, no iPhone, no lembrete do ofício do Perfil. Dentro do Instagram e de apps parecidos, pede para abrir no Chrome ou no Safari |
| Banner no Início | Logo abaixo da prática do dia (`js/portal-planos.js`): quem não assina vê o convite para assinar; quem assina, o convite para o Círculo. Some para a equipe e para quem já é do Círculo ou VIP; "Agora não" esconde por 14 dias |
| Céu do Início | Só aparência (`js/portal-ceu.js`): céu com a Lua na fase de hoje, gravuras que giram e, no lugar do selo do grau, um selo em luz com o mesmo link. A leitura acende os anéis; a prática, a estrela; o diário, o sigilo; os 28 pontos são as mansões (`my_sky`) e o planeta em azul é o do grau. No Grau 0 o sigilo aparece apagado. A linha do diário, depois de guardada, queima. Clicar no selo mergulha por ele até "Caminho até o selo" (menos de 2 s); com o céu parado ou sem WebGL, o link salta como sempre. Com pouco movimento ou economia de dados no sistema, o céu fica parado; em aparelho lento, perde resolução e depois para |
| Passagem de grau | Na primeira visita ao Início depois de entrar num grau ou de mudar de subgrau, uma cena em tela cheia (`js/portal-passagem.js`): o sigilo bate, muda de cor, enche um quarto por subgrau e voa até o selo da página, que guarda a mesma medida de luz. Em noite de encontro, só depois das 22h. Uma vez por passagem, guardada no aparelho e na conta (`user_metadata.passagem`); dá para pular. Página aberta antes das 22h recarrega quando a pessoa volta a ela. Com pouco movimento no sistema, só a imagem final; sem WebGL 2, o sigilo em CSS. A equipe revê com `portal.html?passagem=1.2` (ou `1.1`) |
| Prancha do Início | Só aparência (`portal-rito.css` + `js/portal-rito.js`, carregados só em `portal.html`): botões como chapas de ouro, painéis com moldura e uma gravura que aparece perto do cursor, a tarefa cumprida que acende e os capítulos com uma lua, nova quando fechados e cheia quando abertos (a lua não mede progresso). Com pouco movimento no sistema, tudo troca sem animação |
| Ranking dos mais constantes | No fim do Início (`js/portal-ranking.js` + RPC `ranking_membros`): os 5 primeiros dos últimos 30 dias, de todos os graus (o Grau 0 incluído), e a posição de quem vê. Ofício completo vale 3, presença e prática valem 1 cada (por dia). Fica de fora quem tem papel na equipe (`staff_roles`: fundadores e moderadores). Mostra só apelido ou primeiro nome com a inicial; "Não quero aparecer" grava `profiles.aparece_no_ranking = false`. |
| Trocar de plano | No perfil (`assinar.html?trocar=1`): a nova assinatura começa a cobrar no fim do período pago |
| Cancelar | No perfil, sem falar com ninguém: nada mais é cobrado e o acesso continua até o fim do período pago |
| Presente | `presente.html`: compra única de 1, 3, 6 meses ou 1 ano; quem recebe resgata com o código |
| Cursos avulsos | `cursos.html` (vitrine), `curso.html?c=<slug>`: compra única; assinante tem 10% de desconto, Círculo e VIP 25%. Quem cria acompanha em `criador.html` |
| Mercado | `/mercado`: serviços, aulas e produtos de bancas conferidas pela equipe, com pagamento guardado até a entrega e 20% de comissão ([mercado.md](mercado.md)). No alto, um leque de cartas passa os destaques de cada categoria, escolhidos pela equipe. A Ágora tem a própria banca, em `/banca/agora`, com produtos feitos sob encomenda pela YouDraw |
| Cupom de 100% | Ativa na hora, sem Asaas |
| Cupom de 50% | R$ 14,95/mês ou R$ 149,50/ano |
| Vencimento sem pagamento | E-mail 2 dias depois do vencimento e outro quando a assinatura pausa |
| Pagamento confirmado | `ativo`; na primeira ativação ou na volta, boas-vindas no WhatsApp (se houver consentimento) |
| Cancelamento, Pix revogado, estorno ou chargeback da fatura atual | `cancelado` e "remover do grupo" |
| 7 dias além do período pago | `inadimplente` e "remover do grupo" |
| Nova tentativa | O `checkout` cancela antes a assinatura aberta; o cupom reservado não conta de novo |

Quem não aceitou o WhatsApp vê o link do grupo dos assinantes dentro do portal (`grupo_assinantes()`).

## Painel da equipe (`admin.html`)

Login com a própria conta; as abas aparecem conforme o papel em `staff_roles`. As regras valem no banco:
a tela só esconde o que o papel não pode usar. O primeiro fundador entra com um código de uso único.

| Aba | Papéis | O que faz |
|---|---|---|
| Membros | membros, acolhimento | Busca, ficha, grau, notas, padrinho, boas-vindas pendente |
| Provas | escada | Fila das monografias, avaliadores |
| Conteúdo | escada, ritos | Leituras, aulas, textos, a pauta das reuniões de quinta, Magia na Prática |
| Ofício | escada, ritos | Calendário editorial das leituras do dia, importação de CSV, lacunas dos próximos 30 dias, editor das etapas da prática (com o áudio guiado de cada etapa) |
| Assiduidade | membros, acolhimento | Índice, listas de atenção, registro de contato |
| Turmas | acolhimento, ritos | Quem esteve em cada reunião de quinta (com correção), turmas por encontro e a noite do selo (respostas, nota média, NPS e os porquês mais recentes, sem nomes) |
| Assinaturas | membros | Status, "remover do grupo", reenviar boas-vindas e as bolsas solidárias (padrinhos, afilhados que assinam, cupons abertos e se já foram usados) |
| Livros impressos | membros | Pedidos do plano anual com livro: PDF, endereço, situação (recebido, em impressão, enviado, cancelado) e rastreio; ao marcar enviado, a pessoa recebe um e-mail |
| Círculos | escada | Criar e editar os círculos de leitura de cada grau (leitura, próximo encontro, link da sala, vagas, aberto) e tirar participantes |
| Níveis | acolhimento, escada | VIPs e as tutorias do mês, pedidos de remarcar, rodas do Círculo e devolutivas |
| Cursos | escada | Candidaturas de criadores, revisão e publicação de cursos, vendas e saldos dos criadores (repasse: só o fundador) |
| Mercado | mercado | Conferência de bancas e anúncios, problemas, denúncias e números; repasses, planilha da contabilidade e a Loja da Ágora, com os produtos da YouDraw (só o fundador) |
| Captação | fundador | Leads das fontes do Grau I, link do PDF, eventos do funil e recompensas de indicação |
| Financeiro | fundador | Receita, planos (mensais, anuais, apoiadores), métricas de engajamento e o funil dos últimos 90 dias: cadastros e assinaturas por origem e a estrela-guia (quem completa o ofício em 3 ou mais dias da semana) |
| Equipe | fundador | Papéis da equipe, histórico (`audit_log`) |

O fundador vê todas as abas.
