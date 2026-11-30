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
- **Páginas abertas novas:** entram no `sitemap.xml` e no rodapé da landing ("Abertas a todos").
- **`sw.js`** (o service worker das notificações) é servido sem cache (`_headers`); ele não guarda páginas.

## Aplicar uma migração

As migrações são aplicadas pelo **SQL Editor** do Supabase, não pela CLI.

1. Crie o arquivo em `supabase/migrations/AAAAMMDDHHMMSS_nome.sql`, depois do último da lista.
2. Comece com um comentário que diga o que muda e por quê (é a documentação do banco).
3. Toda tabela nova precisa de `grant` para `authenticated` e de política de RLS. Funções que o site
   chama precisam de `grant execute`.
4. Use `create or replace` e `on conflict … do update` para que rodar duas vezes não quebre nada.
5. Cole no SQL Editor e rode. Se o editor responder com um erro estranho logo depois de colar, espere o
   texto terminar de aparecer e rode de novo.
6. Confira o resultado com um `select` e só então faça o commit do arquivo.

## Ligar o que vem desligado

Algumas partes ficam prontas no código e só aparecem quando a configuração delas existe. Aplique antes as
migrações de que dependem.

| O quê | Passos |
|---|---|
| Notificações no celular | 1. `powershell -ExecutionPolicy Bypass -File scripts\gerar-chaves-push.ps1` (gera as chaves na sua máquina). 2. Segredos da função `enviar-push`: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `PUSH_CRON_SECRET`. 3. No SQL Editor: `select vault.create_secret('<PUSH_CRON_SECRET>', 'push_cron_secret');`. 4. Publique `enviar-push` com "Verify JWT" desligado. 5. A chave pública em `vapidPublicKey` no `config.js` |
| Login com Google | Authentication → Providers → Google (com as credenciais do Google Cloud), os endereços de volta do portal em Authentication → URL Configuration e `googleLogin: true` no `config.js` |
| Plano apoiador | O preço fica em três lugares que precisam bater: `PLANS.apoiador` em `supabase/functions/_shared/util.ts`, `PRECO` em `js/assinar.js` e o rótulo em `assinar.html`. Publique de novo `checkout` e `asaas-webhook` e então `planoApoiador: true` no `config.js` |
| Salas do Daily.co | `DAILY_API_KEY` nos segredos e `dailyRooms: true` |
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

- `readings`, `lessons`, `texts`, `debates`: painel → Conteúdo ou Table Editor do Supabase.
- `lessons.youtube_id`: só o código do vídeo (os 11 caracteres depois de `watch?v=`).
- Cadernos: edite `conteudo/*.md` (fora do git) e rode `update texts set body = … where id = …` com o
  arquivo novo.
- Magia na Prática: painel → Conteúdo → tipo "Magia na Prática"; arquivos no bucket `magia`.

## E-mails

- **Modelos do Auth** (confirmação, recuperação, link de acesso): `powershell -File scripts/gerar-emails.ps1`
  gera `supabase/templates/*.html` a partir de um layout único; cole cada um em Authentication → Emails
  (os assuntos estão em `ASSUNTOS.md`).
- **E-mails do sistema:** entram em `email_outbox` (`queue_email`) e saem a cada 10 min.
- **E-mails da escola** (boas-vindas, resgate, avisos de pagamento): `enviar_jornada()`, a cada 30 min. As
  boas-vindas só vão para contas confirmadas depois de `settings.jornada_desde`.

```sql
select count(*) filter (where sent_at is null) as na_fila, count(*) filter (where error is not null) as com_erro
  from email_outbox;
select to_email, subject, kind, error, created_at from email_outbox
 where sent_at is null order by created_at desc limit 20;
```

## Testes e CI

`.github/workflows/verificar.yml` roda a cada push:

- `deno lint supabase/functions`
- `deno check supabase/functions/*/index.ts`
- `deno test supabase/functions`
- a checagem do empacotamento das funções
- o bloqueio de `conteudo/`, `*.local.txt`, `.env` e `supabase/.dist/`

Para rodar na máquina (com o Deno instalado):

```bash
deno lint supabase/functions && deno check supabase/functions/*/index.ts && deno test supabase/functions
```

O fluxo de pagamento se testa no sandbox do Asaas (roteiro no README da raiz). Convite, padrinho e dupla
têm um roteiro manual no README da raiz.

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
- Enviar o `sitemap.xml` no Google Search Console (com as páginas abertas: horas planetárias, leitura do
  dia, sigilo e glossário).
- Revisão jurídica da política de privacidade e dos termos.
- Decidir o destino da opção "Mostrar minhas insígnias" (`profiles.show_badges`): hoje nenhuma tela de
  membro a usa.
- As pendências de segurança listadas no README da raiz.
