# PROJECT_CONTEXT — Ágora

> Contexto para LLMs: produto, domínio, configuração e como rodar. Conferido no commit `43001cd` e no banco de produção em 05/12/2026.
> Índice: [README.md](README.md). Arquitetura: [ARCHITECTURE.md](ARCHITECTURE.md). Arquivos: [CODEBASE_MAP.md](CODEBASE_MAP.md).

## 1. Produto

- **O que é:** a Ágora (novaagora.org) é uma escola livre de filosofia, religiões e esoterismo. A formação segue uma **escada de graus** e tem:
  - estudo e prática diária (o **ofício**);
  - encontros;
  - **reunião de quinta**, com pauta das leituras, e **padrinho**;
  - monografias avaliadas;
  - a área de prática **Magia na Prática**, para assinantes.
- **Públicos:**
  - visitante: páginas abertas;
  - membro gratuito: Graus 0 e I;
  - assinante: Grau I em diante com assinatura ativa, que dá acesso ao II–VII, à IA e a Magia na Prática;
  - equipe: 5 papéis.
- **Modelo:** assinatura recorrente pelo Asaas (Pix ou cartão), mais bolsas (cupom de 100%) e plano apoiador.
- **Estágio:** em produção desde o fim de nov/2026 (o projeto Supabase foi criado em 28/11/2026), com membros ativos.
- **Idioma:** produto e código em pt-BR. Fuso `America/Sao_Paulo`.

## 2. A escada

| Nível | Nome | Planeta | Metal | Acesso |
|---|---|---|---|---|
| 0 | Ágora aberta | (fora da escada) | (nenhum) | Grátis; toda conta começa aqui |
| I | Mystes | Lua | prata | Grátis (aulas `requires_subscription` só para assinantes) |
| II | Hermeneus | Mercúrio | mercúrio | Assinatura ativa |
| III | Philos | Vênus | cobre | Assinatura ativa; pode convidar |
| IV | Epoptes | Sol | ouro | Assinatura ativa |
| V | Phylax | Marte | ferro | Assinatura ativa |
| VI | Euergetes | Júpiter | estanho | Assinatura ativa |
| VII | Didaskalos | Saturno | chumbo | Assinatura ativa |
| VIII | Oitava | Estrelas fixas | (nenhum) | Fim da escada |

- **Onde moram as definições:**
  - a doutrina (palavra, sentido, ofício, vício etc.) está na tabela `grades`;
  - o visual (cor, ícone, quadrado mágico) está em `GRAUS`, no `js/ui.js`;
  - cada grau tem subgraus (`subgrades`).
- **Promoção:** o job `agora-promocao` sobe de grau quem cumpriu `requirements_for()` na data do selo. No Grau 0, basta qualquer Porta de Prata.

## 3. Planos (`supabase/functions/_shared/util.ts → PLANS`)

| Plano | Preço | Ciclo | Observação |
|---|---|---|---|
| `mensal` | R$ 29,90 | mensal | — |
| `anual` | R$ 299,00 | anual | — |
| `apoiador` | R$ 59,90 | mensal | A diferença paga bolsas; não aceita cupom; aparece só com `planoApoiador: true` |
| `anual_livro` | R$ 449,00 | anual | Inclui o livro do grau impresso e entregue; pede endereço; aparece só com `planoLivro: true` |

- **Meios de pagamento** (`members.payment_method`): `pix`, `cartao` ou `bolsa`.
- **Pix Automático:** existe, mas está desligado (`pixAutomatic: false` / `PIX_AUTOMATIC_ENABLED`).
- **Status da assinatura** (`members.status`, enum `member_status`): `pendente` (padrão), `ativo`, `inadimplente`, `pausado` ou `cancelado`.

## 4. Funcionalidades por área

- **Aberto:**
  - landing;
  - chegada dos links curtos (`comecar`);
  - leitura do dia (só durante o dia);
  - horas planetárias, gerador de sigilo, glossário;
  - agenda pública dos encontros;
  - assinatura e entrar (com a fila de cadastro).
- **Estudo:**
  - portal: grau e subgrau, "Neste mês" (passo, prática, pergunta, prova), encontros;
  - estudo do grau: leituras com "marcar como lida" e anotações, aulas em vídeo, Cadernos;
  - busca e "Pergunte ao texto" (IA);
  - monografias e avaliação anônima;
  - diploma.
- **Ofício diário:**
  - leitura do dia, do calendário editorial organizado por lunação;
  - etapas de prática, meditação com o sigilo e sessão guiada;
  - presença e constância ("vela da egrégora");
  - recuperação de dia perdido;
  - insígnias, Florilégio e sorte do dia.
- **Diário:**
  - abas (Grau, Leituras, Sonhos, Meditações);
  - análise por IA (registro, síntese, anotações, pergunta);
  - livro do grau em PDF; para o plano `anual_livro`, o livro impresso (`pedidos_livro`).
- **Relações:**
  - reunião de quinta, 21h: todos os graus, com leitura e perguntas (`reunioes`), presença e lembrete a pedido;
  - padrinho e afilhado;
  - selo: data, sala, horário e check-in.
- **Magia na Prática** (seções de assinante):
  - ritual do mês, oficinas, biblioteca e encontro ao vivo;
  - tarô: 22 aulas dos Arcanos Maiores, com áudio;
  - oniromante (leitura de sonhos com IA) e sorte;
  - horas planetárias, agendar prática e nascimento;
  - círculos de leitura.
- **Social:**
  - mural com foto, comentários, curtidas e denúncias;
  - companheiros e conversas particulares;
  - sala do grau e bloqueios;
  - avisos e notificações push.
- **Conta:**
  - perfil e foto;
  - consentimentos (IA, idade 18+, WhatsApp);
  - exportação dos dados e exclusão da conta;
  - pausa e retomada da assinatura.
- **Mercado** (aberto a todos): vitrine com busca, compra sem conta por Pix ou cartão, página do pedido, banca de quem vende e aba da equipe.
- **Equipe** (`admin.html`): abas por papel:
  - Membros, Provas, Conteúdo, Ofício;
  - Atividade, Assiduidade, E-mails, Turmas;
  - Assinaturas (só o fundador), Livros impressos, Círculos, Mural;
  - Financeiro e Equipe (só o fundador).

## 5. Glossário do domínio

| Termo | Significado no sistema |
|---|---|
| Grau / subgrau | Nível na escada (`profiles` → `grades`) e passos dentro do grau (`subgrades`) |
| Selo | O rito e encontro periódico do grau (data, sala, horário, check-in em `seal_checkins`, pergunta e respostas em `selo_respostas`). Também é o emblema visual do grau (`<agora-selo>`) |
| Reunião de quinta | O estudo em grupo da semana (`reunioes`; presença em `meeting_presence`, `kind` `reuniao`). Substituiu a dupla (irmão de selo), que só existe como histórico em `relationships` |
| Padrinho / afilhado | Relação de acompanhamento (`relationships`). Gera "bolsas de padrinho" (`bolsas_padrinho`: uma bolsa a cada três afilhados que assinam) |
| Ofício diário | Prática do dia: leitura (`daily_readings`), etapas (`practice_stages` / `practice_sessions`), registro (`daily_offices`, `presencas`) |
| Leitura do dia | Texto do calendário editorial por data. A versão aberta (`leitura_publica()`) só aparece durante o dia |
| Lunação | Ciclo lunar que organiza o calendário de leituras (`scripts/oficio/leituras-lunacao-1.ts`) |
| Cadernos | Textos do grau (`texts`, `kind` = `instrucao` ou `monografia`), em Markdown, com PDF e áudio no bucket `textos`. Servidos por `caderno(id)`. O texto integral não fica no repo |
| Leituras / aulas | `readings` (com `reading_progress`, `reading_notes`) e `lessons` (vídeo no YouTube) |
| Monografia | Uma por grau (I–VII), em quatro partes (`member_monographs`); avaliação anônima (`monograph_reviews`) |
| Prova | Fila de avaliação das monografias na equipe (aba Provas, papel `escada`) |
| Encontros | Datas públicas (`meetings`) e presença (`meeting_presence`) |
| Insígnias | `badges`, concedidas por `conceder_insignias` |
| Florilégio | Cartões selados do ofício (`florilegio`), que viram uma página para imprimir |
| Vela da egrégora / constância / assiduidade | Calendário de presença; métricas em `assiduidade_hist` |
| Magia na Prática | Área prática dos assinantes (`magia`, `tarot_aulas`, `tarot_estudo`, `sortes`, `praticas_agendadas`, `circulos`) |
| Círculo | Grupo pequeno do mesmo grau que lê junto (`circulos`, `circulo_membros`) |
| Bolsa | Assinatura paga por cupom de 100% (`payment_method = 'bolsa'`) |
| Fila de cadastro | Contas novas esperam a vez de receber o e-mail do Auth (`fila_cadastro`), por causa dos tetos de envio |
| Primeiro acesso | Fila temporária dos membros importados do Primeiro Selo (`primeiro_acesso_fila`) |
| Jornada | Sequência de e-mails da escola: boas-vindas, resgate, avisos de pagamento (`enviar_jornada`, `settings.jornada_desde`) |
| Origem / funil | UTM do visitante (`registrar_origem`) e funil na equipe (`staff_funil`) |
| Turmas | Coortes de entrada (`staff_cohorts`) |

## 6. Entidades e relações (64 tabelas, todas com RLS)

```mermaid
erDiagram
  auth_users ||--|| profiles : "conta"
  grades ||--o{ profiles : "grau atual"
  grades ||--o{ subgrades : "subgraus"
  profiles ||--o{ members : "assinatura"
  members ||--o{ pausas : "pausas"
  coupons ||--o{ bolsas_padrinho : "bolsa"
  profiles ||--o{ staff_roles : "papeis"
  profiles ||--o{ relationships : "padrinho"
  profiles ||--o{ grade_history : "promocoes"
  grade_history ||--o{ selo_respostas : "respostas do selo"
  grades ||--o{ readings : "leituras"
  readings ||--o{ reading_progress : "lidas"
  readings ||--o{ reading_notes : "anotacoes"
  grades ||--o{ texts : "Cadernos"
  grades ||--o{ lessons : "aulas"
  profiles ||--o{ member_monographs : "monografias"
  member_monographs ||--o{ monograph_reviews : "avaliacoes"
  profiles ||--o{ journal_entries : "diario"
  journal_entries ||--o{ journal_analyses : "analises IA"
  grades ||--o{ practice_stages : "etapas"
  practice_stages ||--o{ practice_sessions : "sessoes"
  profiles ||--o{ daily_offices : "oficios"
  grades ||--o{ mensagens : "sala do grau"
  profiles ||--o{ mural_posts : "publicacoes"
  mural_posts ||--o{ mural_comentarios : "comentarios"
  tarot_aulas ||--o{ tarot_estudo : "estudo"
  grades ||--o{ circulos : "circulos"
  circulos ||--o{ circulo_membros : "membros"
  profiles ||--o{ push_subscriptions : "aparelhos"
```

`profiles` é o centro: quase toda tabela de membro tem FK para ela, e `profiles.id` = `auth.users.id`. Tabelas por domínio:

| Domínio | Tabelas |
|---|---|
| Identidade, escada e equipe (13) | `profiles`, `grades`, `subgrades`, `grade_history`, `relationships`, `swap_requests`, `seal_checkins`, `selo_respostas`, `invites`, `staff_roles`, `staff_contacts`, `audit_log`, `acessos` |
| Assinatura e cadastro (9) | `members` (1 por pessoa; dados do Asaas, `paid_until`, pausa, endereço), `pausas`, `coupons`, `bolsas_padrinho`, `pedidos_livro`, `webhook_events`, `removal_queue`, `fila_cadastro`, `primeiro_acesso_fila` |
| Estudo (11) | `texts`, `text_opens`, `readings`, `reading_progress`, `reading_notes`, `lessons`, `reunioes`, `member_monographs`, `monograph_reviews`, `meetings`, `meeting_presence` |
| Ofício e prática (10) | `daily_readings`, `daily_offices`, `practice_stages`, `practice_sessions`, `presencas`, `assiduidade_hist`, `florilegio`, `badges`, `sortes`, `praticas_agendadas` |
| Diário e IA (2) | `journal_entries`, `journal_analyses` |
| Magia na Prática (5) | `magia`, `tarot_aulas`, `tarot_estudo`, `circulos`, `circulo_membros` |
| Social (9) | `mensagens` (salas; publicada no Realtime), `mensagens_lidas`, `companheiros`, `bloqueios`, `mural_posts`, `mural_comentarios`, `mural_curtidas`, `mural_denuncias`, `video_tentativas` |
| Mercado (17) | `mercado_categorias`, `bancas`, `bancas_privado`, `banca_horarios`, `banca_bloqueios`, `anuncios`, `pedidos`, `pedido_mensagens`, `mercado_avaliacoes`, `anuncio_perguntas`, `mercado_denuncias`, `mercado_salvos`, `repasses`, `banca_lancamentos`, `mercado_dias`, `mercado_buscas`, `mercado_termos` |
| Comunicação e configuração (5) | `avisos`, `email_outbox`, `push_outbox`, `push_subscriptions`, `settings` |

- **Só o fundador** lê `members`, `coupons`, `settings`, `removal_queue` e `audit_log`.
- **Membros comuns** acessam o próprio registro por RPCs como `meus_dados_assinatura`.
- **Storage:** 7 buckets privados: `avatars`, `livros`, `magia`, `monografias`, `mural`, `praticas` e `textos`.

## 7. Regras de negócio essenciais

1. **Acesso por grau:** ver a tabela §2. "Assinatura ativa" quer dizer `members.status = 'ativo'` (`has_active_subscription()`).
2. **Checkout:**
   - o preço é sempre calculado no servidor (`PLANS`);
   - responde 409 se já há assinatura ativa;
   - sem login, um e-mail já ligado a uma conta recebe 401;
   - o cupom é reservado e liberado se a cobrança falhar;
   - um cupom de 100% ativa na hora;
   - o CPF só vai ao Asaas;
   - 18+ é obrigatório.
3. **Ciclo da assinatura:**
   - o webhook do Asaas ativa ou pausa;
   - `agora-daily-check` marca `inadimplente` 7 dias depois de `paid_until` e começa as pausas marcadas (`pausado`);
   - a pausa e a retomada são pedidas pelo membro (Edge `pausar`) e registradas em `pausas`;
   - quem perde o acesso entra em `removal_queue` (acompanhada pelo fundador).
4. **WhatsApp:** só com opt-in (`members.whatsapp_optin_at`), por modelos aprovados. Quem não aceitou vê o link do grupo dentro do portal (`grupo_assinantes()`).
5. **Monografia:**
   - pode ser enviada a partir do subgrau 3;
   - o prazo é a data do selo menos 14 dias;
   - o membro só grava `rascunho` ou `enviada`; os demais status são da equipe (trigger `guard_member_monograph`).
6. **Reunião de quinta:**
   - a presença só se marca entre 30 min antes e o fim do dia seguinte, uma por reunião; fora disso, só a equipe;
   - conta na assiduidade, no ranking e no requisito do Grau III;
   - as mensagens das antigas duplas são só para ler.
7. **Ofício:**
   - um dia perdido pode ser recuperado (`recover_day`);
   - o Grau 0 tem ofício quando `settings.pratica_grau0 = 'on'`.
8. **IA:** só para assinantes do Grau I em diante, com consentimento; as cotas ficam em `ai_gate()`.
9. **E-mails:**
   - os tetos de envio ficam em `emails_disponiveis()` (SMTP da Resend e limite por hora do Auth);
   - contas novas passam pela fila de cadastro.
10. **Privacidade:**
    - exportação dos dados no perfil;
    - exclusão da conta com confirmação (`delete_my_account`): o cliente apaga os arquivos nos buckets e depois chama a RPC;
    - consentimentos registrados.
11. **Conteúdo:** leituras e textos doutrinários nunca são inventados; só entram textos fornecidos pela equipe.
12. **Mercado** (`docs/mercado.md`):
    - 20% do preço do item para a Ágora, envio inteiro para a banca; cursos também a 80%;
    - o valor fica guardado até a confirmação ou o fim do prazo; repasse às sextas, pago pelo fundador e aprovado no Asaas;
    - nada vai ao ar sem a equipe; devolução parcial só pelo painel;
    - o livro `banca_lancamentos` só recebe linhas novas.

## 8. Configuração

**`config.js` (público; `window.AGORA_CONFIG`):**

- endereços: `supabaseUrl`, `supabaseAnonKey` (chave anon pública), `functionsUrl`, `vapidPublicKey`;
- flags: `googleLogin: true`, `pixAutomatic: false`, `planoApoiador: false`, `planoLivro: false`.

**Variáveis das Edge Functions** (painel → Edge Functions → Secrets; nomes em `supabase/.env.example`):

| Variável | Usada por |
|---|---|
| `SITE_ORIGIN` | CORS de todas as funções |
| `ASAAS_BASE_URL`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `PIX_AUTOMATIC_ENABLED` | `checkout`, `asaas-webhook`, `pausar` |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_WELCOME`, `WHATSAPP_TEMPLATE_EXIT`, `WHATSAPP_TEMPLATE_LANG`, `WHATSAPP_API_VERSION` | `asaas-webhook` (opcional) |
| `ANTHROPIC_API_KEY` | `analisar-diario` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `PUSH_CRON_SECRET` | `enviar-push` (fora do `.env.example`; ver `docs/funcoes-edge.md`) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Já fornecidas pelo Supabase |

**Outros lugares de configuração:**

- **Vault (banco):** `resend_api_key` e `push_cron_secret`.
- **`settings` (banco, só o fundador):** `email_from`, `group_link`, `jornada_desde` e `pratica_grau0`. Existe também `founder_claim_code`, que é temporária e apagada ao usar.
- **Painel do Supabase (fora do repo):**
  - modelos de e-mail do Auth;
  - URLs de redirecionamento;
  - provedor Google;
  - `verify_jwt` das funções.
- **Asaas:** o webhook aponta para `asaas-webhook`. A lista de eventos está no `README.md` da raiz.

## 9. Jobs do pg_cron (estado em produção, 05/12/2026; horários em UTC)

| Job | Agenda | Função | Estado |
|---|---|---|---|
| `agora-promocao` | `30 0 * * *` | `promote_due()` | ativo |
| `agora-daily-check` | `0 12 * * *` | `daily_check_members()` | ativo |
| `agora-lembretes` | `0 12 * * *` | `send_reminders()` | ativo |
| `agora-reuniao` | `0 23 * * *` | `lembrar_reuniao()` | da migração `20270101000000_reunioes_de_quinta` |
| `agora-bolsas` | `15 9 * * *` | `abrir_bolsas_padrinhos()` | ativo |
| `agora-circulos` | `0 * * * *` | `lembrar_circulos()` | ativo |
| `agora-jornada` | `*/30 * * * *` | `enviar_jornada()` | ativo desde dezembro de 2026 (`20261216000400_ligar_jornada.sql`; para desligar, a mesma chamada com `active := false`) |
| `agora-fontes` | `40 * * * *` | `enviar_sequencia_leads()` | ativo; só envia com `settings.fontes_grau1_url` |
| `agora-renovacao` | `0 13 * * *` | `avisar_renovacao_anual()` | ativo |
| `agora-saude` | `20 12 * * *` | `verificar_saude()` | ativo; manda e-mail ao fundador só quando acha problema |
| `agora-mercado` | `*/5 * * * *` | `mercado_rotina()` | da migração do Mercado |
| `agora-mercado-diario` | `10 10 * * *` | `mercado_diario()` | da migração do Mercado |
| `agora-youdraw` | `*/10 * * * *` | `disparar_youdraw()` | da migração da YouDraw; só faz algo com pedido ou produto dela |
| `agora-lembrete-oficio` | `*/15 * * * *` | `enviar_lembretes_oficio()` | ativo |
| `agora-push` | `*/5 * * * *` | `disparar_push()` | ativo |
| `agora-praticas` | `*/5 * * * *` | `avisar_praticas()` | ativo |
| `agora-emails` | `* * * * *` | `send_pending_emails()` | ativo |
| `agora-fila-cadastro` | `* * * * *` | `enviar_fila_cadastro()` | ativo |
| `agora-primeiro-acesso` | `* * * * *` | `enviar_primeiro_acesso()` | temporário: se desagenda quando `primeiro_acesso_fila` esvazia (fora da agenda em 05/12) |

Para conferir: `select jobname, schedule, active from cron.job order by jobname;`

## 10. Rodar, testar e publicar

**Rodar localmente.** Não há build nem dependências: basta um servidor estático na raiz. Escolha um:

```powershell
python -m http.server 8080
```

```powershell
deno run -A jsr:@std/http/file-server --port 8080
```

Depois abra `http://localhost:8080/portal.html?mock=1` (ou `perfil.html?mock=1`, `admin.html?mock=1`…).

- **Mock vs. produção:** o modo `?mock=1` usa os dados falsos de `scripts/mock*.js`. **Sem `?mock=1`, a página fala com o banco de produção** (`config.js`). Não existe staging.
- **Internet:** é necessária mesmo no mock, porque o supabase-js vem do jsDelivr.

**Testar.** São os mesmos passos do CI, com Deno 2.5.6. Os testes de SQL ficam em `supabase/testes/` (veja o README de lá); o front tem lint e tipos (`// @ts-check`), sem testes automáticos.

```powershell
deno lint supabase/functions
```

```powershell
deno check supabase/functions/*/index.ts
```

```powershell
deno test --allow-read supabase/functions
```

```powershell
deno lint --config js/deno.json js/
```

```powershell
deno check --config js/deno.json js/*.js
```

**Publicar:**

- **Site:** push em `main` → o Netlify publica a raiz.
  - O CI (`.github/workflows/verificar.yml`) roda os passos acima, empacota todas as funções, aplica as migrations num banco local e roda `supabase/testes/` (job `banco`, que ainda não barra) e barra arquivos proibidos.
- **Migration:**
  1. Crie o arquivo com o próximo número da sequência.
  2. Faça o push: o job `banco` do CI aplica tudo num banco vazio.
  3. Actions → Migrations → Run workflow: sem marcar "aplicar", mostra o que faria; depois, marque e rode. Sem os segredos, cole no SQL Editor e registre a versão em `supabase_migrations.schema_migrations`.
- **Edge Function:**
  1. Push na `main`: o workflow Publicar funções roda os testes e publica (o `verify_jwt` vem de `supabase/config.toml`). Também roda à mão, por função.
  2. Sem o segredo `SUPABASE_ACCESS_TOKEN` (o push só deixa um aviso; à mão, o workflow falha): `bash scripts/empacotar-funcao.sh <nome>` e cole `supabase/.dist/<nome>.ts` em Edge Functions → `<nome>` → Code → Deploy updates; em função nova, acerte o `verify_jwt` à mão.
- **Segredos:** pelo painel (Edge Functions → Secrets) ou com `supabase secrets set --env-file supabase/.env`. O `supabase/.env` fica fora do git.

## 11. Divergências conhecidas na documentação (05/12/2026)

O `README.md` da raiz tem trechos de 29/11:

- a lista de `supabase/` no topo cita 4 Edge Functions; hoje são 6, porque faltam `pausar` e `enviar-push`;
- diz que as páginas "podem ficar no GitHub Pages"; o site está no Netlify;
- a seção "Configuração → 1. Supabase" é para montar um projeto novo do zero. Neste projeto o histórico de migrations está completo, então `supabase db push` aplica só o que falta; prefira o workflow Migrations, que mostra antes o que vai aplicar.

Para números e fluxos, prefira estes arquivos e `docs/`. As frequências do cron em `docs/` e no README foram corrigidas em 05/12/2026.
