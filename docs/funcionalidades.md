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
até 4.

**Subir de grau:** `promote_due()` roda todo dia às 21h30 e promove, na data do selo, quem cumpriu
`requirements_for()`:

| Requisito | Detalhe |
|---|---|
| Luas cheias no grau | Pelo menos `grades.min_moons` (padrão 3) |
| Leituras centrais | Todas as leituras centrais do grau marcadas como lidas |
| Monografia | Com "passa", quando `requires_monograph` |
| Conversas com a dupla | `grades.min_checkins` (no Grau III, 6) |
| Assinatura | Ativa, do Grau II em diante |

No Grau 0 basta estar em qualquer Porta de Prata. A equipe também pode mudar o grau no painel
(`staff_set_grade`). O ofício diário, a vela e a assiduidade **não** entram nos requisitos.

## Para quem não tem conta

- **Landing page (`index.html`):** o que é a Ágora, a escada, o Primeiro Selo (o vídeo, que só carrega
  depois do clique, e o carrossel dos altares), o calendário dos próximos encontros (vindo de `meetings`,
  com dados estruturados schema.org para os buscadores) e os planos.
- **Entrar (`entrar.html`):** entrar, criar conta, esqueci a senha. Quando os e-mails estão perto do teto
  ou já há gente esperando, o cadastro entra na **fila de cadastro**: a tela mostra a posição real
  ("Você é o número X", atualizada a cada 20 s) e oferece pular a fila assinando. O cron manda o link na
  vez da pessoa; ao abrir, ela escolhe a senha.
- **Assinar (`assinar.html`):** nome, e-mail, WhatsApp, CPF, plano, forma de pagamento, cupom, convite e
  as confirmações. O WhatsApp é opcional (LGPD). Exige login, salvo quem vem da fila (`?fila=TOKEN`).
  `?convite=CODIGO` preenche o código.
- **Pagamento (`pagamento.html`):** em análise, QR Code (Pix Automático, quando ligado) e assinatura ativa.

## Portal (`portal.html`)

Organizado em capítulos numerados (I, II, III…), montados só com o que vale para a pessoa:

1. **Hoje:** o ofício do dia, a próxima ação, a prática do dia e o oniromante (leitura de sonhos).
2. **Seu grau:** onde a pessoa está (grau, subgrau, objetivo) e a trilha até o próximo selo.
3. **Estudo do grau:** o cabeçalho do estudo, o Caderno de Instrução, "Este mês" (passo, prática,
   pergunta, prova) e o estudo completo (palavra do selo, Dante, Agrippa, textos da Ágora, aulas e
   leituras com "marcar como lida" e "Minhas anotações").
4. **Monografia:** a prova do grau, quando já abriu.
5. **Pessoas:** a dupla, o padrinho, o próximo encontro, o grupo dos assinantes e as monografias para
   avaliar.
6. **Como funciona:** a explicação da escada, recolhida.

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

Três vistas, com abas fixas no celular e índice lateral no computador:

| Vista | Seções |
|---|---|
| Você | Cartão de membro (foto, nº, grau, padrinho, irmão de selo, núcleo, ofício), "Céu, vela e insígnias" (céu do grau, vela dos últimos 14 dias, calendário de presença, insígnias, selos de etapa), convites |
| Estudo | Diário, Florilégio, monografias, Cadernos |
| Conta | Assinatura, dados pessoais (horário fixo, lembretes), segurança (senha), histórico, "Baixar meus dados" e excluir conta |

Os links com `#` abrem a vista certa (ex.: `perfil.html#diario-sonhos`).

**Vela e presença:** a presença é marcada no primeiro acesso do dia; "Acender a vela" vale até 60 min do
horário fixo (padrão 21:00). No horário conta 1 ponto, fora dele 0,5. "Estive no encontro" fica aberto
na noite do encontro (20h30 às 3h).

**Assiduidade:** índice de 0 a 100 dos últimos 90 dias. Critérios que não se aplicam saem da conta. Não
usa o diário, as anotações, as análises nem o pagamento, e não muda a subida de grau. O membro só o vê em
"Baixar meus dados"; a equipe vê na aba Assiduidade.

**Excluir conta:** `delete_my_account('EXCLUIR')` apaga a conta e tudo o que depende dela. Com assinatura
paga ativa, pede o cancelamento antes.

## Diário

Só do dono: nem a equipe lê. Abas com explicação no topo:

| Aba | O que tem |
|---|---|
| Grau | As linhas do ofício e as anotações do grau |
| Sonhos | 1 incubar, 2 registrar (com os tipos de sonho de Macróbio), 3 leitura (IA), 4 seus sonhos |
| Meditação | Os registros das meditações com o sigilo |
| Visão geral | O mês inteiro e a síntese |

**Análise por IA:** para assinantes do Grau I em diante, depois de dar consentimento
(`profiles.ai_consent_at`), até 20 por mês. Lê um registro, faz a síntese do mês ou lê as anotações do
grau. Envia só texto, grau, subgrau e etiquetas; nunca nome ou contato. Ver
[funcoes-edge.md](funcoes-edge.md#analisar-diario).

## Meditação com o sigilo (`meditacao.html`)

Roteiro, duração por subgrau (5, 10, 15 ou 20 min, editável), tela escura com o sigilo (`img/sigilo.png`
usado como máscara, que pega a cor do lugar), sino por Web Audio no início e no fim, e o registro logo
depois, que vai para o diário.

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

## Dupla (irmão de selo)

- **Sorteio:** todo dia às 10h, `sortear_duplas_pendentes()` forma duplas entre quem está do Grau I ao
  VII sem dupla, turma por turma. Quem ficou sozinho na turma por 7 dias ou mais forma dupla com outra
  pessoa sozinha do mesmo grau; se sobrar uma, ela entra na dupla mais recente, que vira trio. Cada
  pessoa recebe um e-mail com o nome da dupla. A equipe também pode sortear na aba Turmas.
- **Combinar:** dia fixo (terça ou sábado, sempre às 21h), sala fixa (um link do Meet, ou do Daily.co se
  ligado; links de outros sites são recusados) e agenda (Google ou `.ics`).
- **A conversa (`sessao.html?dupla=…`):** quem é a dupla, a pergunta do mês, um roteiro, cronômetro de
  20 min e "Conversamos". Uma conversa por semana ISO.
- **Lembretes:** e-mail 1 h antes; depois de 2 semanas sem conversa, um convite gentil para pedir troca.
- **Troca:** sem motivo, pelo portal; a equipe resolve na aba Turmas.

## Padrinho e convites

- **Convites:** do Grau III em diante (ou equipe), até 3 abertos, válidos por 30 dias. Código
  `AGORA-XXXXXX`, com "Copiar link" e "Enviar no WhatsApp" (`assinar.html?convite=CODIGO`).
- Quem assina com o código vira afilhado quando o pagamento é confirmado, e o padrinho recebe um e-mail.
- **Padrinho:** enquanto o afilhado está no Grau 0 ou I, o portal dos dois mostra três encontros com data
  sugerida pelo calendário e "Feito".

## Conversas (`conversa.html`)

Duas salas por pessoa: a do grau (todos do mesmo grau) e a da dupla (só a dupla ou o trio atual; quando
a dupla é desfeita, a conversa antiga some). Em tempo real. Não há e-mail de mensagem: o portal mostra
quantas há de novas.

Uma mensagem pode levar um anexo: o ofício completo do dia, uma insígnia, uma leitura, um Caderno ou um
item de Magia na Prática. O cliente manda só `{tipo, ref}`; o banco confere que aquilo existe e é da
pessoa (ou está ao alcance do grau dela) e monta o cartão com um link do próprio portal.

## Magia na Prática (`magia.html`)

A vitrine dos assinantes: o ritual do mês, oficinas práticas, a biblioteca (PDFs) e o encontro ao vivo de
perguntas e respostas (com a gravação depois), mais as horas planetárias do dia. Todos os logados veem
título, resumo e prévia; o texto completo, os arquivos, o vídeo e o link da sala só vão para quem assina
(ou é da equipe). A equipe (escada, ritos) publica pela aba Conteúdo.

## Assinatura

| Situação | O que acontece |
|---|---|
| Pix comum (padrão) | Fatura do Asaas; a cada ciclo, uma nova cobrança Pix por e-mail |
| Pix Automático (quando ligado) | QR Code que paga o primeiro ciclo e autoriza os seguintes |
| Cartão | Fatura do Asaas; o cartão fica salvo |
| Cupom de 100% | Ativa na hora, sem Asaas |
| Cupom de 50% | R$ 14,95/mês ou R$ 149,50/ano |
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
| Conteúdo | escada, ritos | Leituras, aulas, textos, debates, Magia na Prática |
| Ofício | escada, ritos | Calendário editorial das leituras do dia, importação de CSV, lacunas dos próximos 30 dias, editor das etapas da prática |
| Assiduidade | membros, acolhimento | Índice, listas de atenção, registro de contato |
| Turmas | acolhimento, ritos | Turmas por encontro, sorteio de duplas, trocas |
| Assinaturas | membros | Status, "remover do grupo", reenviar boas-vindas |
| Financeiro | fundador | Receita, planos, métricas de engajamento |
| Equipe | fundador | Papéis da equipe, histórico (`audit_log`) |

O fundador vê todas as abas.
