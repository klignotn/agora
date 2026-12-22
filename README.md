# Ágora

Site e sistema de assinatura da Ágora.

Documentação completa (arquitetura, banco de dados, funcionalidades, Edge Functions e operação) em [`docs/`](docs/README.md).

- `index.html`: landing page.
- `assinar.html`: formulário de assinatura (nome, e-mail, WhatsApp, CPF, plano, forma de pagamento, cupom e as duas confirmações).
- `admin.html`: painel da equipe (login com a conta da pessoa e papéis em `staff_roles`).
- `supabase/`: banco (migrações) e Edge Functions:
  - `checkout`: valida o formulário, aplica o cupom e abre o pagamento no Asaas (cancela antes a assinatura anterior que ainda estiver aberta).
  - `asaas-webhook`: recebe os eventos do Asaas, ativa ou pausa membros e manda as mensagens.
  - `analisar-diario`: leitura do diário pela IA (opcional).
  - `criar-sala`: sala da dupla no Daily.co (opcional).
  - A verificação diária e o painel rodam no próprio banco (`daily_check_members()` no pg_cron e funções com RLS).

As páginas são estáticas (podem ficar no GitHub Pages). Todas as chaves ficam em variáveis de ambiente do Supabase, nunca no código. O único endereço no site é o das funções, em `config.js`, que é público. Cada página tem uma Content-Security-Policy (`<meta http-equiv>`): os scripts vêm só do próprio site e do jsDelivr, sem `<script>` embutido no HTML. Um endereço externo novo (outro CDN, outra API, outro vídeo) precisa entrar nessa linha em todas as páginas.

## Pendências de segurança (fazer no Supabase e no Asaas)

As correções de 29/11/2026 estão no código, mas algumas peças só mudam fora dele:

1. **Contas de teste:** as senhas das contas `teste-*` ficaram públicas no histórico do git (commit `a1edc60`). Troque as senhas ou apague as contas em Authentication → Users. Tirar o arquivo do histórico (`git filter-repo` + push forçado) não desfaz o vazamento: o que importa é trocar.
2. **Doutrina por grau:** ✅ aplicada em 29/11/2026 (`supabase/migrations/20261129160000_doutrina_por_grau.sql`). Também aplicada: `20261129180000_grupo_assinantes.sql` (link do grupo de WhatsApp dos assinantes em `settings.group_link`, entregue só a quem assina por `grupo_assinantes()`). A doutrina não quebra o site já publicado: quem não está logado deixa de ler a tabela `grades`, cada pessoa logada lê só as linhas até o próprio grau (a equipe lê todas), e a função `graus_visiveis()` fica pronta para o site novo, que mostra os graus acima trancados. Confira depois: `curl "$SUPABASE_URL/rest/v1/grades?select=level,word" -H "apikey: $ANON"` deve devolver `[]`.
3. **Cadernos:** o texto integral saiu do repositório (`conteudo/` está no `.gitignore`), mas continua no histórico do git e em cópias já publicadas. Se o Netlify ou o GitHub Pages publicaram `conteudo/`, confira que o próximo deploy apagou os arquivos.
4. **Webhook do Asaas:** acrescente os eventos `PAYMENT_REFUNDED` e `PAYMENT_CHARGEBACK_REQUESTED` (lista completa na seção 2 da Configuração) e republique `checkout` e `asaas-webhook`.
5. **Fila de cadastro:** rode `supabase/migrations/20261129170000_fila_cadastro.sql`, republique `checkout` (que passa a aceitar o token da fila) e publique o site junto, porque o `entrar.js` novo é quem manda as pessoas para a fila. Em Authentication → Emails, o modelo **Confirm signup** é o que chega para quem sai da fila: vale dizer "Sua vaga na Ágora chegou" e que, ao abrir o link, a pessoa escolhe a senha. `https://novaagora.org/entrar.html` precisa estar em Authentication → URL Configuration → Redirect URLs.

## Plataforma de estudo (LMS)

- `entrar.html`: entrar, criar conta (e-mail e senha), esqueci a senha.
- `portal.html` + `js/portal.js` (seções em `js/portal-*.js`): cartão de selos, grau e subgrau, "Neste mês" (passo, prática, pergunta, prova), encontros, e o estudo de cada grau (palavra do selo, fios fixos de Dante e Agrippa, textos da Ágora, aulas e leituras com "marcar como lida").
- `perfil.html` + `js/perfil.js` (seções em `js/perfil-*.js`): cartão de membro (foto, nº, grau, padrinho, irmão de selo, núcleo, ofício), requisitos para o próximo grau, monografias (uma por grau, com estrutura em quatro partes), Cadernos, diário privado, convites, dados pessoais, assinatura, histórico e segurança.
- `sessao.html` + `js/sessao.js`: a conversa semanal da dupla. `js/dupla.js`: horário, sala, agenda e os textos de padrinho e dupla.
- `js/ui.js`: o sistema visual reaproveitado por todas as páginas: `<agora-selo nivel="3">` (metal, planeta e quadrado mágico), esqueletos de carregamento, estados vazios, avisos (toast), revelação ao rolar, romanos e gravuras (WebP com JPEG de reserva; miniaturas `*-240.webp`). Estilos no fim do `base.css`.
- **Modo de exemplo:** qualquer página do membro com `?mock=1` (ex.: `portal.html?mock=1`) usa os dados de `scripts/mock.js` (Grau I, subgrau 2, dupla, padrinho, monografia em rascunho, duas monografias para ler), sem login e sem tocar no banco.
- Migrações (em `supabase/migrations/`; o histórico do banco registra todas, e o workflow Migrations aplica só as novas):
  - `…100000_lms.sql`: graus (com a doutrina dos selos), subgraus, perfis, conteúdo e regras de acesso.
  - `…100100_conteudo.sql`: as 28 monografias da Ágora e as leituras de cada grau.
  - `…100200_perfil.sql`: leituras feitas, monografias do membro, diário, fotos e requisitos.
  - `…100300_permissoes.sql` e `…100400_correcoes_rls.sql`: permissões da API (este projeto não libera tabelas novas automaticamente; toda tabela nova precisa de `grant`).

Status da monografia do membro: `rascunho` → `enviada` → `em_leitura` → `passa` ou `ainda_nao` (com `feedback`). Por enquanto o staff muda o status e escreve a devolutiva no Table Editor (`member_monographs`); o sorteio de leitores vem na fase 3.

| Regra | Como funciona |
|---|---|
| Grau novo | Toda conta começa no Grau 0. Mudar de grau, por enquanto, é no Table Editor (`profiles.grade_level`); a senha de grau vem na fase 2. |
| Subgraus | Avançam sozinhos: subgrau = 1 + encontros da tabela `meetings` depois da entrada no grau (máx. 4). |
| Graus 0 e I | Grátis. Aulas com `requires_subscription = true` ficam só para assinantes. |
| Grau II em diante | Pede assinatura ativa: `members.status = 'ativo'` com o mesmo e-mail (confirmado) da conta. |
| PDFs dos livros | `readings.url` (ex.: Google Drive) e `readings.pdf_path` (bucket `textos`) só aparecem para assinantes. |
| Textos da Ágora | PDF e áudio no bucket privado `textos`, abertos por link assinado de 1 hora. |

Para cadastrar conteúdo, use o Table Editor do Supabase nas tabelas `readings`, `lessons`, `texts` e `debates`.
Em `lessons.youtube_id` vai só o código do vídeo (os 11 caracteres depois de `watch?v=`).

## Operação (desde 29/11/2026)

| Peça | Onde | Observação |
|---|---|---|
| Assinatura | `assinar.html` → `checkout` → `pagamento.html` | Exige login. A assinatura fica em `members.profile_id`; o acesso de assinante depende desse vínculo. Exceção: quem está na fila de cadastro assina com `assinar.html?fila=TOKEN`, sem conta; a assinatura se liga à conta quando a pessoa confirma o e-mail. |
| Fila de cadastro | `fila_cadastro`, `entrar.html#fila`, `enviar_fila_cadastro()` no pg_cron a cada minuto | Quando já há gente esperando ou os e-mails estão perto do teto (Auth 30/h, Resend 100/dia, contados em `emails_disponiveis()`), o cadastro entra na fila: a tela mostra "Você é o número X", atualizada a cada 20 s, e oferece pular assinando. O cron manda o link de acesso (`/auth/v1/otp`, que cria a conta com `criar_senha`); ao abrir, a pessoa escolhe a senha. Pagamento confirmado põe a pessoa na frente. Teste: `entrar.html?mock=1&fila=1#cadastro` e `entrar.html?mock=1&criar=1`. |
| Convites | `invites`, `perfil.html#convites` | Grau III+ (ou equipe): até 3 convites abertos, válidos por 30 dias. Quem assina com o código vira afilhado quando o pagamento é confirmado (gatilho em `members`); o padrinho recebe e-mail. |
| Padrinho | `relationships` (kind `padrinho`), `seal_checkins` (kind `padrinho`, step 1–3) | Card "Seu padrinho" no portal enquanto o afilhado está no Grau 0 ou I: três encontros com data sugerida pelo calendário e "Feito". |
| Dupla | `relationships` (kind `irmao_selo`: `weekday`, `time_local`, `call_url`), `seal_checkins`, `swap_requests`, `sessao.html` | Dia fixo (terça ou sábado, sempre às 21h; a dupla escolhe), sala fixa, agenda (Google e .ics), tela da conversa com cronômetro de 20 min. Uma conversa por semana ISO por dupla. Troca sem motivo. |
| Lembretes da dupla | `pair_reminders()` no pg_cron a cada 10 min | E-mail 1 h antes do horário (um por pessoa por semana) e, depois de 2 semanas sem conversa, um convite gentil para pedir troca. |
| Monografias | `member_monographs`, `monograph_reviews`, `avaliar.html` | Uma por grau, do I ao VII (tema e tamanho em `grades`). Abre no subgrau 3 e fecha 14 dias antes do selo. Quatro critérios de sim ou não; empate chama um terceiro avaliador. |
| Cadernos | `texts` | Os textos que a Ágora escreve: "Caderno de Instrução" (`kind = instrucao`) e "Caderno I.1"… (`kind = monografia`, nome interno). |
| Inadimplência | `daily_check_members()` no pg_cron às 9h | Pausa quem passou 7 dias do período pago (substitui a função daily-check). |
| Subida de grau | `promote_due()` no pg_cron às 21h30 de Brasília | Promove quem cumpriu `requirements_for()` na data do selo (Grau 0: qualquer Porta de Prata). |
| E-mails | `email_outbox` → `send_pending_emails()` a cada minuto; `send_reminders()` às 9h | Só saem com a chave da Resend no Vault (abaixo). |
| Painel | `admin.html` | Login da equipe com papéis em `staff_roles`; histórico em `audit_log`. A equipe tem acesso de assinante e vê todos os graus. |

**Primeiro acesso ao painel:** entre com a sua conta em `admin.html` e use o código de uso único de fundador (guardado fora do git, em `supabase/conta-teste.local.txt`). Depois, dê os papéis da equipe na aba Equipe.

**E-mails pela Resend:** crie a conta, verifique o domínio e rode no SQL Editor:
`select vault.create_secret('re_…', 'resend_api_key');` e, se quiser outro remetente,
`insert into settings (key, value) values ('email_from', 'Ágora <contato@novaagora.org>');`.

**Publicar as Edge Functions:** o workflow Publicar funções publica a cada push na `main` que mexa em `supabase/functions/` (precisa do segredo `SUPABASE_ACCESS_TOKEN`; veja `docs/operacao.md`). **Sem o segredo:** `scripts/empacotar-funcao.sh checkout` gera `supabase/.dist/checkout.ts`; cole no painel do Supabase (Edge Functions → checkout → Code) e clique em Deploy updates.

**Permissões:** este projeto não concede acesso automático às tabelas novas. Toda tabela nova precisa de `grant` para `authenticated` (o `service_role` já recebe por padrão desde a Fase 1).

**Diário, IA, presença e assiduidade (desde 29/11/2026):**

| Peça | Onde | Observação |
|---|---|---|
| Diário | `journal_entries` (kind `grau`, `sonho`, `meditacao`), `perfil.html#diario` | Abas Grau, Sonhos (incubar + registro com os tipos de Macróbio), Meditação e Visão geral. Só do dono: nem a equipe lê. |
| Meditação com o sigilo | `meditacao.html`, card "Prática do dia" no portal | 5/10/15/20 min por subgrau (editável), sino por Web Audio, registro no diário. O sigilo é `img/sigilo.png` (branco sobre transparente), usado como máscara: pega a cor do lugar (dourado, marfim, escuro). |
| Cadernos no portal | `texts.body` (Markdown), `caderno(id)`, `caderno.html?id=…` | O texto só vai para quem pode abrir o subgrau; a lista do portal recebe apenas `has_body`. Fonte editável em `conteudo/*.md`, que fica **fora do git** (é conteúdo pago e o repositório é público): guarde a pasta na sua máquina ou num repositório privado. Para atualizar, rode de novo o `update texts set body = …` com o arquivo novo. |
| Anotações por leitura | `reading_notes`, "Minhas anotações" no portal e no editor da monografia | Salvamento automático. Só do dono. |
| Análise por IA | Edge Function `analisar-diario`, `journal_analyses` | Assinante + Grau I + consentimento (`profiles.ai_consent_at`), até 20 por mês. Modelo `claude-sonnet-5-5`, com fallback automático da API se o modelo recusar. Envia só texto, grau, subgrau e (na síntese) etiquetas; nunca nome ou contato. **Para ligar:** Supabase → Edge Functions → Secrets → `ANTHROPIC_API_KEY`. |
| Vela e presença | `presencas`, `profiles.horario_fixo` (padrão 21:00), `registrar_presenca()` | Presença automática no primeiro acesso do dia; "Acender a vela" até 60 min do horário fixo. Vela dos últimos 14 dias + calendário no perfil. |
| Presença nos encontros | `meeting_presence`, `marcar_presenca_encontro()` | "Estive no encontro" na noite do encontro (20h30 às 3h). |
| Assiduidade | `assiduidade()`, `recalcular_assiduidade()` (no `daily_check_members`), `assiduidade_hist`, aba "Assiduidade" do painel | 0–100 nos últimos 90 dias; critérios que não se aplicam saem da conta (reescala). Não usa diário, anotações, análises nem pagamento; não muda a subida de grau. O membro só vê em "Baixar meus dados". |
| Excluir conta | `delete_my_account('EXCLUIR')` | Apaga a conta e tudo o que depende dela, inclusive os rastros no histórico da equipe. Com assinatura paga ativa, pede o cancelamento antes. |

**Variáveis da dupla:** nada novo é obrigatório. Opcional: `DAILY_API_KEY` (Supabase → Edge Functions → Secrets) para a função `criar-sala`, que cria a sala da dupla no Daily.co; para mostrar o botão, publique `criar-sala` e ponha `dailyRooms: true` em `config.js`. Sem isso, a dupla cria a sala no Google Meet e cola o link.

### Teste manual: convite, padrinho e dupla

1. Com uma conta de Grau III, abra `perfil.html#convites` e clique em **Gerar convite**. Confira o código `AGORA-XXXXXX`, "Copiar link" e "Enviar no WhatsApp" (o link é `assinar.html?convite=CODIGO`).
2. Em outra conta (Grau 0 ou I, sem padrinho), abra o link: o campo "Código de convite" já vem preenchido. Assine. Um código errado mostra o erro antes de ir ao Asaas.
3. Quando o pagamento for confirmado, o convite aparece como "usado por Fulano" e o padrinho recebe o e-mail "Fulano entrou com seu convite".
4. No portal do afilhado, o card **Seu padrinho** mostra os três encontros com datas sugeridas; marque "Feito" num deles e veja o mesmo no portal do padrinho.
5. Na **Sua dupla**, clique em **Combinar horário** (dia e hora) e **Combinar sala** (cole um link do Meet; um link de outro site é recusado). Teste "Google Agenda" e "Baixar .ics".
6. Clique em **Abrir a conversa** (`sessao.html?dupla=…`): pergunta do mês, roteiro, cronômetro de 20:00 e **Conversamos**. Marcar de novo na mesma semana não conta duas vezes.

### Roteiro de teste no sandbox do Asaas

1. No Supabase (Edge Functions → Secrets), troque `ASAAS_BASE_URL` para `https://api-sandbox.asaas.com` e `ASAAS_API_KEY` pela chave do sandbox; no Asaas sandbox, crie o webhook com a URL da função `asaas-webhook` e o mesmo `ASAAS_WEBHOOK_TOKEN`.
2. Entre no site com uma conta de teste e assine com **Pix**: a página vai para "Pagamento em análise"; pague a fatura no sandbox e veja a página mudar para "Assinatura ativa".
3. Repita com **cartão** (cartão de teste do Asaas) e confira se as próximas cobranças usam o cartão salvo.
4. **Cupom de 100%**: a página vai direto para ativo. **Cupom de 50%**: a fatura sai pela metade.
5. **Cancelamento**: cancele a assinatura no sandbox; o membro vira `cancelado` e entra em "remover do grupo".
6. **Atraso de 7 dias**: no SQL Editor, ponha `paid_until` 8 dias no passado e rode `select daily_check_members();`; o membro vira `inadimplente`.
7. **Nova tentativa**: com uma assinatura pendente, assine de novo com outro plano. No Asaas, a assinatura anterior deve aparecer como removida e só a nova fica ativa. Repita com o mesmo cupom de 1 uso: ele não pode contar duas vezes.
8. **Estorno**: estorne a fatura paga no sandbox; o membro vira `cancelado` e entra em "remover do grupo".
9. Volte as duas variáveis para produção.

## Como funciona (assinatura)

| Situação | O que acontece |
|---|---|
| Pix comum (padrão) | A pessoa vai para a fatura do Asaas e paga com Pix. A cada ciclo, o Asaas gera uma nova cobrança e manda o link por e-mail. |
| Pix Automático (quando ligado) | A página mostra um QR Code. Ele paga o primeiro ciclo e autoriza as cobranças seguintes. |
| Cartão | A pessoa vai para a fatura do Asaas, paga, e o cartão fica salvo para as próximas cobranças. |
| Cupom de 100% | O membro é ativado na hora, sem passar pelo Asaas. |
| Cupom de 50% | A assinatura é criada com metade do valor: R$ 14,95 por mês ou R$ 149,50 por ano. |
| Pagamento confirmado | O status vira `ativo` e a data da última cobrança é atualizada. Na primeira ativação, ou na volta de alguém pausado, vai a boas-vindas no WhatsApp. |
| Assinatura cancelada no Asaas, ou autorização do Pix revogada pelo banco | O status vira `cancelado`, a pessoa entra em "remover do grupo" e recebe a mensagem de pausa. |
| 7 dias além do período pago | O status vira `inadimplente`, a pessoa entra em "remover do grupo" e recebe a mensagem de pausa. |
| Pessoa pausada volta a pagar | Ela volta a `ativo`, sai da lista de remoção e recebe a boas-vindas de novo. |
| Nova tentativa de assinar (outro plano, outra forma de pagamento, ou volta depois de pausada) | O `checkout` cancela no Asaas a assinatura (e a autorização de Pix Automático) que ainda estiver aberta antes de criar a nova. Um cupom já reservado numa tentativa pendente não conta de novo. |
| Estorno total ou chargeback da fatura que cobre o período atual | O status vira `cancelado` e a pessoa entra em "remover do grupo". Estorno de uma fatura antiga, já vencida, não muda nada. |

Além dos três status pedidos, existe o `pendente`: quem preencheu o formulário mas ainda não pagou.

Se a boas-vindas não puder sair (por exemplo, sem link do grupo, sem Porta de Prata futura na tabela ou com o WhatsApp não configurado), o painel mostra "boas-vindas pendente" e um botão para reenviar.

## Estado atual (29/11/2026)

- **Projeto Supabase:** `okjqibsdatyozuqwqpxg`. Funções no repositório: `checkout`, `asaas-webhook`, `analisar-diario` e `criar-sala`. A verificação diária, os lembretes, os e-mails e a subida de grau rodam no pg_cron.
- **Asaas:** conta de **produção** (`ASAAS_BASE_URL=https://api.asaas.com`), ou seja, as cobranças são reais.
- **Pix:** funciona como Pix comum. A pessoa paga a primeira fatura na página do Asaas e, a cada ciclo, o Asaas gera uma nova cobrança Pix e manda o link por e-mail.
- **Pix Automático:** desligado até o Asaas liberar na conta. Para ligar, defina `PIX_AUTOMATIC_ENABLED=true` no Supabase e `pixAutomatic: true` em `config.js`.
- **WhatsApp:** não configurado. As mensagens são feitas à mão. O painel mostra quem está com "boas-vindas pendente" (mande o link do grupo) e a lista "remover do grupo".

## Configuração

### 1. Supabase

```bash
npm i -g supabase
supabase login
supabase link --project-ref SEU-PROJETO
supabase db push
```

Depois copie `supabase/.env.example` para `supabase/.env`, preencha os valores e rode:

```bash
supabase secrets set --env-file supabase/.env
supabase functions deploy
```

Troque `SEU-PROJETO` em `config.js` pelo ID do projeto.

### 2. Asaas

1. Comece no sandbox (`ASAAS_BASE_URL=https://api-sandbox.asaas.com`). Para produção, use `https://api.asaas.com` e a chave de produção.
2. Peça ao Asaas para habilitar o **Pix Automático** na conta.
3. Em Integrações > Webhooks, crie um webhook:
   - **URL:** `https://SEU-PROJETO.supabase.co/functions/v1/asaas-webhook`
   - **Token de autenticação:** o mesmo valor de `ASAAS_WEBHOOK_TOKEN`
   - **Eventos:** `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED`, `PAYMENT_REFUND_DENIED`, `TRANSFER_CREATED`, `TRANSFER_DONE`, `TRANSFER_FAILED`, `TRANSFER_CANCELLED` (os cinco últimos são do Mercado: `docs/mercado.md`), `SUBSCRIPTION_DELETED`, `SUBSCRIPTION_INACTIVATED`, `PIX_AUTOMATIC_RECURRING_AUTHORIZATION_ACTIVATED`, `PIX_AUTOMATIC_RECURRING_AUTHORIZATION_CANCELLED`

### 3. WhatsApp (opcional, modelos para aprovar na Meta)

Sem esta etapa o sistema funciona normalmente, e as mensagens são feitas à mão pelo painel.

Crie os dois modelos em pt_BR, na categoria **Utilidade**.

**`agora_boas_vindas`**, com três variáveis: nome, link do grupo e data.

```
Olá, {{1}}! Sua entrada na Ágora está confirmada. 🌕
Seu acesso ao grupo: {{2}}
Seu primeiro encontro é a Porta de Prata de {{3}}, às 21h (horário de Brasília).
Lá você recebe o cartão de membro e o primeiro texto de estudo.
Dúvidas sobre pagamento, bolsa ou cancelamento: é só responder esta mensagem.
```

**`agora_acesso_pausado`**, com uma variável: nome.

```
Olá, {{1}}. Seu acesso à Ágora foi pausado. Você pode voltar quando quiser e retomar a escada do ponto em que parou. Se precisar de algo, é só responder esta mensagem.
```

Use um token de **usuário do sistema** (System User), que não expira. O token temporário do painel da Meta dura 24 horas.

### 4. Verificação diária (pg_cron)

Ative as extensões `pg_cron` e `pg_net` no Supabase. As migrações agendam os jobs (`agora-daily-check` chama `daily_check_members()` às 12h UTC, 9h em Brasília). Para conferir o que está agendado e se rodou:

```sql
select jobname, schedule, command from cron.job order by jobname;
select jobid, status, return_message, start_time from cron.job_run_details order by start_time desc limit 20;
```

### 5. Painel

Entre com a sua conta em `admin.html` (o primeiro fundador usa o código de uso único; os outros recebem papéis na aba Equipe). Antes da primeira assinatura:

1. Cadastre o link do grupo.
2. Confira a tabela de encontros. As quatro datas da landing page já vêm cadastradas.
3. Crie os cupons de bolsa. Prefira um código por pessoa, com limite de 1 uso. Os códigos ficam só no banco, nunca no repositório.

## Testes e CI

O GitHub Actions (`.github/workflows/verificar.yml`) roda a cada push: `deno lint`, `deno check` e `deno test` nas Edge Functions, o lint e os tipos do `js/` (arquivos com `// @ts-check`), as migrações do zero num banco local com os testes de `supabase/testes/`, a checagem dos arquivos que `scripts/empacotar-funcao.sh` gera e um bloqueio que falha se `conteudo/`, `*.local.txt`, `.env` ou `supabase/.dist/` entrarem no git. Para rodar na sua máquina (com o [Deno](https://deno.com) instalado):

```bash
deno lint supabase/functions && deno check supabase/functions/*/index.ts && deno test --allow-read supabase/functions
deno lint --config js/deno.json js/ && deno check --config js/deno.json js/*.js
```

A validação do formulário de assinatura fica em `supabase/functions/_shared/validacao.ts`, separada do `checkout`, para poder ser testada.

## Antes de ir para produção, teste no sandbox

Estes pontos seguem a documentação do Asaas, mas não foram testados de ponta a ponta:

- **Cartão sem dados do cartão:** a assinatura é criada sem os dados do cartão e a pessoa paga a primeira fatura (`invoiceUrl`). Confira se o cartão fica salvo para as próximas cobranças.
- **Data de início do Pix Automático:** `startDate` é a data da primeira cobrança recorrente, um ciclo depois de hoje, porque o QR Code já paga o primeiro ciclo. Confira se o Asaas interpreta assim.
- **Cancelamento:** confira quais eventos chegam quando você cancela uma assinatura no painel do Asaas e quando a pessoa revoga o Pix Automático no banco.
