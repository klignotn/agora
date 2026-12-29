# Operação

## Publicar o site

O Netlify publica sozinho cada push em `main` de `klignotn/agora`, em cerca de um minuto. Não há build.

Antes do push:

1. Abra a página com `?mock=1` (ex.: `portal.html?mock=1`, `admin.html?mock=1`) num servidor local e
   confira o layout no computador e no celular.
2. Se a página usa um endereço externo novo, acrescente-o na CSP (`<meta http-equiv>`) de **todas** as
   páginas.
3. Nunca entram no git: `conteudo/`, `*.local.txt`, `.env`, `supabase/.dist/`. O CI falha se entrarem.

Para servir localmente, qualquer servidor estático na raiz serve (ex.: `deno run -A jsr:@std/http/file-server`).

- **Links curtos de divulgação:** ficam em `_redirects` (302, para poderem mudar de destino). Cada um leva
  a `comecar.html` com as marcas `utm_*` da origem. Para um link novo, acrescente uma linha no mesmo
  formato; a origem aparece no funil do painel (Financeiro) com o nome que estiver em `utm_source`.
- **Páginas abertas novas:** entram no `mapa-paginas.xml` (com `<link rel="canonical">` e a data) e no rodapé da landing ("Abertas a todos").
  O endereço oficial é sem `.html` (`/glossario`), porque é assim que o Netlify publica os links; os dois abrem a mesma página.
  O teste `_shared/site_test.ts` acusa a que ficar de fora. Mudou o texto de uma página: atualize o `lastmod` dela.
- **Microsoft Clarity (`js/medir.js`):** grava cliques e rolagem nas páginas abertas e, depois de um aviso, a navegação no portal, sem cookies e sem identificar ninguém. Quem quiser desliga em `privacidade.html`. Liga com `clarityId`
  em `config.js`; vazio, nada é gravado. Só funciona em novaagora.org, e não grava a busca do Mercado (`?q=`). No portal, o `<html>` traz
  `data-clarity-mask="true"`, que esconde textos, nomes, fotos e links; os parâmetros `id`, `c`, `grau`, `oficio`, `ref`, `passagem`, `q` e `convite`
  estão escondidos no painel do Clarity (Settings, Mascarando), e os cookies estão desligados lá (Settings, Configuração): não ligue, porque a política
  promete que uma página não se liga à outra. O título da aba vira só o nome da página, porque o Clarity não o esconde. Nunca ponha no curso (o nome vai no cabeçalho), no perfil, no diário, na meditação, nas conversas, no login, no pagamento
  nem nos pedidos. Página nova na lista: mude também `site_test.ts` e a seção "A gravação das visitas" de `privacidade.html`; parâmetro novo no
  endereço de uma página do portal: esconda no painel antes de publicar. As gravações ficam em clarity.microsoft.com por cerca de 30 dias.
- **Google Analytics (`js/google.js`):** o fluxo G-F1LZ5LEBET, que vive dentro da tag GTM-K3TSCMKV. Está em **todas** as páginas, logo depois de `<head>`,
  em duas linhas: `js/google.js`, que decide o que pode sair, e a tag. A ordem importa. Não acrescente outro `gtag('config', …)` nem outra tag: a visita
  contaria em dobro (`site_test.ts` acusa). O endereço vai sem parâmetros (só passam os de campanha, `utm_…`), o título sai do endereço, e formulários, buscas, downloads
  e cliques para outros sites ficam bloqueados ali, mesmo que alguém os ligue no painel do Google, porque levariam códigos de pedido, de convite e links de fatura.
  Os anúncios vão negados. Quem desliga a medição em `privacidade.html` não é contado. Só envia em novaagora.org e sem `?mock=1`.
  No painel do Google, a retenção não passa de 14 meses, e o Google Signals fica desligado: é o que a política promete.
- **Aviso com prazo na página inicial:** ponha `data-ate="2026-12-31T18:00:00-03:00"` no elemento e ele some sozinho nessa hora (`js/inicio.js`).
  Hoje são dois, a faixa e o link do rodapé do Ritual de Ano-Novo: passado o rito, tire os dois do `index.html`, e a página do ritual do `mapa-paginas.xml`.
- **Contagem da Porta de Prata:** já vem escrita no `index.html` para a página não pular ao abrir; `js/porta.js` põe a data e os números certos.
  Mudou o texto ou a data em um, mude no outro.
- **`sw.js`** (o service worker das notificações) é servido sem cache (`_headers`); ele não guarda páginas.

## Aplicar uma migração

O banco guarda em `supabase_migrations.schema_migrations` a lista do que já foi aplicado, e ela tem
todas as migrações do repositório. Por isso o workflow **Migrations** (e a CLI, com `supabase db push`)
aplica só as que faltam.

1. Crie o arquivo em `supabase/migrations/AAAAMMDDHHMMSS_nome.sql`, depois do último da lista.
2. Comece com um comentário que diga o que muda e por quê (é a documentação do banco).
3. Toda tabela nova precisa de `grant` para `authenticated` e de política de RLS. Funções que o site
   chama precisam de `grant execute`, e o nome delas entra em `supabase/testes/privilegios.sql`.
4. Use `create or replace` e `on conflict … do update` para que rodar duas vezes não quebre nada.
5. Faça o push. O job `banco` do CI aplica todas as migrações num banco vazio e roda os testes.
6. Aplique em produção: GitHub → Actions → **Migrations** → Run workflow. Sem marcar "aplicar", ele só
   mostra o histórico e o que seria aplicado; confira e rode de novo marcando "aplicar".
7. Confira o resultado com um `select`.

Sem os segredos do GitHub (abaixo), cole o arquivo no SQL Editor, rode e registre a versão, para o
histórico continuar completo:

```sql
insert into supabase_migrations.schema_migrations (version, name)
values ('AAAAMMDDHHMMSS', 'nome');
```

O que ainda não deve ir para produção fica em `supabase/rascunhos/` (hoje vazio). O workflow nunca aplica nada dali.

## Segredos do GitHub

Os workflows **Migrations** e **Publicar funções** rodam no ambiente `producao` do repositório
(Settings → Environments) e leem dois segredos dele:

| Segredo | O que é | Onde se cria |
|---|---|---|
| `SUPABASE_ACCESS_TOKEN` | Token pessoal do Supabase com escopo só neste projeto e só com as permissões de publicar funções e aplicar migrações | Supabase → Account → Access Tokens |
| `SUPABASE_DB_PASSWORD` | A senha do banco (só o workflow Migrations usa) | Supabase → Project Settings → Database |

Quem cria os dois é uma pessoa da equipe, direto no GitHub: eles nunca passam pelo chat nem pelo
repositório. Proteja o ambiente `producao` com aprovação obrigatória.

Sem o `SUPABASE_ACCESS_TOKEN`, o push que mexe em funções não publica nem falha: o workflow Publicar
funções deixa um aviso, e a publicação continua pelo painel (veja `funcoes-edge.md`). Rodado à mão,
ele falha dizendo o que falta. Criado o segredo, o push passa a publicar sozinho.

## Ligar o que vem desligado

Algumas partes ficam prontas no código e só aparecem quando a configuração delas existe. Aplique antes as
migrações de que dependem.

| O quê | Passos |
|---|---|
| Notificações no celular | 1. `powershell -ExecutionPolicy Bypass -File scripts\gerar-chaves-push.ps1` (gera as chaves na sua máquina). 2. Segredos da função `enviar-push`: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `PUSH_CRON_SECRET`. 3. No SQL Editor: `select vault.create_secret('<PUSH_CRON_SECRET>', 'push_cron_secret');`. 4. Publique `enviar-push` com "Verify JWT" desligado. 5. A chave pública em `vapidPublicKey` no `config.js` |
| Login com Google | Authentication → Providers → Google (com as credenciais do Google Cloud), os endereços de volta do portal em Authentication → URL Configuration e `googleLogin: true` no `config.js` |
| Plano apoiador | O preço vale em `PLANS.apoiador` (`supabase/functions/_shared/util.ts`): `assinar.html` busca os preços no `checkout`, e o `data-preco` da opção é só a reserva (`precos_test.ts` confere que bate). Publique de novo `checkout` e `asaas-webhook` e então `planoApoiador: true` no `config.js` |
| Pix Automático | Recurso liberado pelo Asaas, `PIX_AUTOMATIC_ENABLED=true` nos segredos e `pixAutomatic: true` |

As chaves privadas e os segredos nunca vão para o repositório nem para o chat.

## Cadastrar as leituras do dia

| Jeito | Quando |
|---|---|
| Painel → Ofício | Uma leitura por vez: clique no dia na grade do mês, edite com prévia e salve |
| Painel → Ofício → importar CSV | Muitas de uma vez. Colunas: `date,planet,kind,title,context,body,source` (modelo em `scripts/oficio/leituras-lunacao-1.csv`) |
| Migração | Lotes grandes que devem ficar no histórico (ex.: `20261202000800_leituras_pre_lunacao.sql`) |

- `kind`: `dia`, `rito`, `selo` ou `raro`. A chave é `(date, kind)`, então um rito e um fragmento raro
  podem dividir a mesma data.
- `planet` tem que ser o planeta do dia da semana (domingo `sol`, segunda `lua`, terça `marte`, quarta
  `mercurio`, quinta `jupiter`, sexta `venus`, sábado `saturno`).
- Só entram textos fornecidos pela Ágora: as leituras não são inventadas.
- `scripts/oficio/gerar.ts` (`deno run -A scripts/oficio/gerar.ts [texto-original.txt]`) gera as
  migrações da 1ª lunação e das práticas do Grau I e confere que cada parágrafo bate com o original.

Para conferir o que está publicado:

```sql
select min(date), max(date), count(*) from daily_readings where kind = 'dia';
```

## Cadastrar conteúdo de estudo

- `readings`, `lessons`, `texts`: painel → Conteúdo ou Table Editor do Supabase.
- `reunioes` (a pauta das quintas): painel → Conteúdo → Reuniões de quinta. Uma por quinta, com o tema, o trecho para
  ler antes e as perguntas; sem link, a sala é o Discord. As pautas cadastradas vão até 15/04/2027. Quem entrou direto
  no Discord entra na lista de presença em painel → Turmas.
- `lessons.youtube_id`: só o código do vídeo (os 11 caracteres depois de `watch?v=`).
- Cadernos: edite `conteudo/*.md` (fora do git) e rode `update texts set body = … where id = …` com o
  arquivo novo.
- Magia na Prática: painel → Conteúdo → tipo "Magia na Prática"; arquivos no bucket `magia`.

## Níveis, cursos, presentes e captação

- **Tutoria VIP:** na aba Níveis do painel, a equipe marca as 4 tutorias do mês de cada VIP (primeira data + semanas),
  atende pedidos de remarcar, cria as rodas do Círculo e escreve as devolutivas das monografias de Círculo e VIP.
- **Cursos:** candidaturas chegam pela vitrine (`cursos.html`). Na aba Cursos, a equipe aprova (a conta vira criadora),
  revisa e publica. Quem cria recebe 80%. Com uma banca no Mercado, recebe no repasse de sexta; sem banca, o repasse é
  feito por fora (Pix) e registrado no painel (só o fundador).
- **Mercado:** conferência, problemas, repasses e o que ligar no Asaas estão em [mercado.md](mercado.md).
- **Presentes:** compra única pelo `checkout` (`tipo: "presente"`); o código sai por e-mail quando o pagamento confirma.
- **Fontes do Grau I:** a sequência de 3 e-mails (job `agora-fontes`, de hora em hora) só começa quando
  `settings.fontes_grau1_url` tiver o link do PDF (aba Captação). Descadastro em `sair.html?t=<token>`.
- **Ritual coletivo (`ritual.html`):** a confirmação sai sozinha até 2 minutos depois do pagamento (job `agora-ritual`).
  O link da transmissão sai no dia do ritual, a partir das 9h, e precisa ser posto antes, no SQL Editor:
  `update rituais set transmissao_url = 'https://...' where slug = 'clauneck-2027';`. Trocar o link manda o novo a
  todos. Sem link no dia, o fundador recebe um aviso. Os envios aparecem na aba E-mails.
- **Renovação anual:** `agora-renovacao` avisa por e-mail 7 dias antes de renovar um plano anual.
- **Cancelamento:** a pessoa cancela no perfil (`pausar`, ação `cancelar`): a assinatura sai do Asaas na hora e o
  acesso fica até `paid_until`; o `daily_check_members` encerra depois.

## E-mails

- **Modelos do Auth** (confirmação, recuperação, link de acesso): `powershell -File scripts/gerar-emails.ps1`
  gera `supabase/templates/*.html` a partir de um layout único; cole cada um em Authentication → Emails
  (os assuntos estão em `ASSUNTOS.md`).
- **E-mails do sistema:** entram em `email_outbox` (`queue_email`) e saem a cada minuto.
- **E-mails da escola** (boas-vindas, resgate, avisos de pagamento): `enviar_jornada()`, a cada 30 min (o job `agora-jornada` está ligado desde dezembro de 2026). As
  boas-vindas só vão para contas confirmadas depois de `settings.jornada_desde`.

```sql
select count(*) filter (where sent_at is null) as na_fila, count(*) filter (where error is not null) as com_erro
  from email_outbox;
select to_email, subject, kind, error, created_at from email_outbox
 where sent_at is null order by created_at desc limit 20;
```

## Testes e CI

`.github/workflows/verificar.yml` roda a cada push:

- nas Edge Functions: `deno lint`, `deno check` e `deno test --allow-read` (os testes leem `assinar.html`
  para conferir os preços), mais a checagem do empacotamento;
- no `js/` das páginas: `deno lint` e `deno check` com `js/deno.json`. O check só confere os arquivos que
  começam com `// @ts-check`; os outros ganham a linha quando forem corrigidos;
- o job `banco`: sobe o Postgres local do Supabase, aplica todas as migrações do zero e roda
  `supabase/testes/*.sql` (privilégios e RLS). Ele ainda não barra o push (`continue-on-error`): tire
  essa linha depois de algumas rodadas limpas;
- o bloqueio de `conteudo/`, `*.local.txt`, `.env` e `supabase/.dist/`.

Para rodar na máquina (com o Deno instalado):

```bash
deno lint supabase/functions && deno check supabase/functions/*/index.ts && deno test --allow-read supabase/functions
deno lint --config js/deno.json js/ && deno check --config js/deno.json js/*.js
```

Para ver os erros de tipo de um arquivo que ainda não tem `// @ts-check`, rode o `deno check` com uma
cópia do `js/deno.json` que tenha `"checkJs": true`.

Os testes do banco (`supabase/testes/`) rodam com o `psql` num banco local, ou colados no SQL Editor de
produção (terminam em `rollback`, não gravam nada). Veja `supabase/testes/README.md`.

O fluxo de pagamento se testa no sandbox do Asaas (roteiro no README da raiz). Convite, padrinho e reunião de
quinta têm um roteiro manual no README da raiz.

## Alertas das rotinas

Todo dia às 9h20 (Brasília), o job `agora-saude` roda `verificar_saude()`, que confere o que funciona
sozinho: jobs do pg_cron que falharam ou pararam, e-mails recusados ou parados na fila, convites da fila
de cadastro com erro, notificações presas e chamadas HTTP do pg_net com erro. Se achar algum problema,
manda um e-mail a quem tem o papel `fundador`; dia sem problema não gera e-mail. Para ver o relatório na
hora, sem enviar nada: `select verificar_saude(false);`.

## Problemas comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| "permission denied for table …" | Tabela nova sem `grant` | `grant select, insert, … on <tabela> to authenticated;` |
| O portal não mostra a leitura do dia | Não há linha `dia` para hoje, ou hoje é antes da primeira leitura publicada | Painel → Ofício mostra de quando a quando há leituras e as lacunas |
| Um script ou vídeo não carrega em produção | O endereço não está na CSP | Acrescente-o na `<meta http-equiv>` de todas as páginas |
| E-mails não saem | Chave da Resend ausente no Vault, ou teto do dia atingido | `select * from cron.job_run_details …`; `select emails_disponiveis();` |
| "Boas-vindas pendente" no painel | Sem link do grupo, sem Porta de Prata futura ou WhatsApp não configurado | Cadastre o que falta e use "Reenviar", ou mande à mão |
| O membro pagou e continua sem acesso | A assinatura não está ligada à conta (`members.profile_id`) ou o e-mail não foi confirmado | Painel → Membros; confira o webhook no Asaas |
| Mudança no CSS não aparece | Cache do navegador | Recarregue sem cache; as imagens têm cache de uma semana pelo `_headers` |
| Rotina do cron não rodou | Job inativo ou erro na função | `select jobname, active from cron.job;` e `cron.job_run_details` |
| O perfil não oferece notificação | `vapidPublicKey` vazio no `config.js`, navegador sem suporte ou, no iPhone, o site fora da tela de início | O perfil explica o caso; confira a chave pública |
| Notificações não chegam | Falta o segredo `push_cron_secret` no Vault, ou a função `enviar-push` com "Verify JWT" ligado | `select count(*) from push_outbox;` e os logs da função |

## Pendências fora do código

- Trocar a `ANTHROPIC_API_KEY` por uma chave restrita a um workspace.
- Enviar `https://novaagora.org/sitemap.xml` no Google Search Console, uma vez só: ele é um índice e leva ao mapa das
  páginas fixas e ao do Mercado e dos cursos, que se atualiza sozinho.
- Revisão jurídica da política de privacidade e dos termos.
- Decidir o destino da opção "Mostrar minhas insígnias" (`profiles.show_badges`): hoje nenhuma tela de
  membro a usa.
- As pendências de segurança listadas no README da raiz.
