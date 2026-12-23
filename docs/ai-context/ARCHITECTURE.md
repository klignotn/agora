# ARCHITECTURE — Ágora

> Contexto para LLMs. Conferido no código (commit `43001cd`) e no banco de produção em 05/12/2026.
> Índice: [README.md](README.md). Mapa de arquivos: [CODEBASE_MAP.md](CODEBASE_MAP.md). Domínio: [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

## 1. Resumo

- **Produto:** escola livre de filosofia, religiões e esoterismo (novaagora.org). Tem site público, portal do membro (estudo por graus), painel da equipe e assinatura paga.
- **Front:** 34 páginas HTML estáticas, 88 módulos ES em `js/` (~13 mil linhas) e 10 CSS na raiz.
  - Sem build, framework, TypeScript no navegador ou `package.json`.
- **Back:** um projeto Supabase (Postgres 17), com as regras de negócio no banco:
  - 64 tabelas, todas com RLS;
  - 237 funções em `public`: 226 chamáveis e 11 de trigger. 208 das chamáveis são `SECURITY DEFINER`, todas com `search_path` fixo;
  - o navegador chama ~130 RPCs.
- **Edge Functions:** 6, em Deno/TS, só onde há segredo ou terceiro: `checkout`, `asaas-webhook`, `pausar`, `analisar-diario`, `criar-sala` e `enviar-push`.
- **Assíncrono:** 13 jobs no pg_cron, mais 1 temporário, drenam filas e outbox. O HTTP de saída vai por `pg_net` para Resend, Auth e Edge Functions.
- **Hospedagem:** o Netlify publica a raiz do repo a cada push em `main`.
  - Migrations são aplicadas pelo workflow Migrations (ou coladas no SQL Editor, registrando a versão); o histórico `supabase_migrations.schema_migrations` está completo.
  - Edge Functions são publicadas colando no painel um arquivo gerado por script.
- **Integrações:**
  - Asaas: Pix, cartão e Pix Automático (desligado);
  - Melhor Envio: preço dos Correios no Mercado;
  - Resend (e-mail) e Anthropic (IA do diário);
  - Web Push (VAPID);
  - WhatsApp Cloud e Daily.co (opcionais);
  - login Google e YouTube (`youtube-nocookie`).

## 2. Padrão arquitetural: banco espesso, cliente fino (BaaS)

| Camada | Onde | Responsabilidade |
|---|---|---|
| Apresentação | `*.html`, `js/<página>.js`, `*.css` | Uma página = um módulo de entrada. DOM montado com `el()` de `js/ui.js`. Sem estado global |
| Acesso a dados | supabase-js 2.45.4 (ESM do jsDelivr), em `js/sb.js` | `sb.from(tabela)` para CRUD simples sob RLS; `sb.rpc(fn)` para tudo que tem regra |
| Domínio | funções SQL `SECURITY DEFINER` em `public` | Checam `auth.uid()`, papel (`has_role`), grau e assinatura; gravam; devolvem `jsonb` ou linhas |
| Integrações | `supabase/functions/*` | Segredos e APIs de terceiros; falam com o banco com a service role |
| Assíncrono | pg_cron → função SQL → pg_net | E-mails, push, lembretes, promoção de grau, sorteio de duplas, bolsas |
| Borda | `_headers`, `_redirects`, `<meta>` CSP, `robots.txt`, `sw.js` | Cabeçalhos de segurança, links curtos com UTM, service worker só de notificações |

Padrões de apoio:

- **Outbox com teto de envio.**
  - Filas: `email_outbox`, `push_outbox`, `fila_cadastro` e `primeiro_acesso_fila`.
  - O cron drena as filas respeitando `emails_disponiveis()`, que traz os tetos do Auth e do Resend.
  - Uma resposta 429 ou 5xx devolve o item à fila.
- **Quem enfileira:**
  - e-mail: `queue_email()` (genérica), `enviar_jornada()`, `staff_reenviar_email()`;
  - push: `avisar()`, `avisar_praticas()`, `enviar_lembretes_oficio()`, `lembrar_circulos()`.
- **Webhook idempotente.** Cada evento do Asaas vira uma linha em `webhook_events`. Se o processamento falha, a linha é apagada e a função responde 500, e o Asaas reenvia.
- **Reserva de cupom.** O `checkout` reserva com `redeem_coupon` e libera com `release_coupon` se a cobrança não abre.
- **Modo de exemplo.** Com `?mock=1`, `js/sb.js` troca o cliente Supabase por `scripts/mock.js`.
  - Os dados vêm de `mock-oficio.js`, `mock-social.js`, `mock-assinantes.js` e `scripts/oficio/dados.js`.
  - Nada vai ao banco.

## 3. Módulos e dependências externas

```mermaid
flowchart LR
  subgraph NAV["Navegador"]
    HTML["34 páginas HTML (CSP em cada uma)"] --> ENTRY["js/(página).js: módulo de entrada"]
    ENTRY --> FEAT["módulos de recurso: oficio, social, mural, dupla, video, horas..."]
    ENTRY --> UI["js/ui.js: el, icon, toast, GRAUS"]
    ENTRY --> SBJS["js/sb.js: cliente, requireSession, datas"]
    SBJS -.->|"?mock=1"| MOCK["scripts/mock*.js"]
    SW["sw.js: só notificações"]
  end
  subgraph SUPA["Supabase"]
    REST["PostgREST: tabelas e RPC"]
    AUTH["Auth"]
    STO["Storage: 7 buckets privados"]
    RT["Realtime"]
    DB[("Postgres 17: RLS + funções")]
    CRON["pg_cron: 13 jobs"]
    NET["pg_net"]
    VAULT["Vault: 2 segredos"]
    EF["Edge Functions (Deno)"]
  end
  NETLIFY["Netlify: _headers, _redirects"] --> HTML
  SBJS --> REST --> DB
  SBJS --> AUTH
  SBJS --> STO
  SBJS --> RT
  ENTRY -->|"fetch + JWT"| EF
  EF -->|"service role"| DB
  CRON --> DB
  DB --> NET
  DB -.-> VAULT
  NET -->|"send_pending_emails"| RESEND["Resend"]
  NET -->|"cadastro e convites"| AUTH
  NET -->|"disparar_push + segredo"| EF
  EF --> ASAAS["Asaas"]
  ASAAS -->|"webhook"| EF
  EF --> ANTH["Anthropic"]
  EF --> PUSHS["serviços de push"]
  EF --> WA["WhatsApp Cloud (opcional)"]
  EF --> DAILY["Daily.co (opcional)"]
```

## 4. Fluxo de uma requisição (página do membro)

```mermaid
sequenceDiagram
  autonumber
  participant B as Navegador (portal.html)
  participant S as js/sb.js
  participant A as Supabase Auth
  participant R as PostgREST
  participant D as Postgres
  B->>S: import (top-level await)
  B->>S: requireSession()
  S->>A: sessão salva no localStorage
  alt sem sessão
    S-->>B: location.replace("entrar.html")
  else com sessão
    B->>R: sb.rpc("today_office") com o JWT
    R->>D: role authenticated, auth.uid() = sub do JWT
    D->>D: SECURITY DEFINER checa grau, assinatura e papel
    D-->>R: jsonb
    R-->>B: dados
    B->>B: el() monta o DOM (nunca innerHTML com dado de usuário)
  end
```

- As páginas abertas não chamam `requireSession()`; o painel (`admin.html`) tem o próprio login.
- Um evento `SIGNED_OUT` também manda para `entrar.html`.
- Erros do Supabase viram texto para a pessoa via `authMessage(err)` e `toast(msg, "erro")`.

## 5. Assinatura e pagamento

```mermaid
sequenceDiagram
  autonumber
  participant B as assinar.html
  participant C as Edge checkout
  participant D as Postgres
  participant ASA as Asaas
  participant W as Edge asaas-webhook
  B->>C: formulário + JWT (e-mail confirmado) ou token da fila
  C->>C: parse() de _shared/validacao.ts e preço de PLANS (servidor)
  C->>D: já tem assinatura ativa? (409) e reserva do cupom
  C->>D: upsert members (status pendente)
  C->>ASA: cancela a assinatura aberta anterior, cria cliente e assinatura
  C->>ASA: busca a 1ª fatura (até 3 tentativas)
  C-->>B: link da fatura ou Pix
  Note over C: cupom de 100% (bolsa) ativa na hora, sem Asaas
  ASA->>W: evento com o cabeçalho asaas-access-token
  W->>W: comparação em tempo constante (safeEqual)
  W->>D: insert webhook_events (idempotência)
  alt pagamento confirmado
    W->>D: activate() em _shared/members.ts
    W->>W: WhatsApp de boas-vindas (só com opt-in)
  else atraso, estorno ou cancelamento
    W->>D: pause(), condicionada ao status atual
  end
  Note over W,D: falha no processamento: apaga o evento e responde 500 (o Asaas reenvia)
```

Detalhes do fluxo:

- `pagamento.html` só abre faturas do Asaas.
- O CPF vai ao Asaas e não é guardado.
- Sem login, um e-mail já ligado a uma conta recebe 401.
- A pausa e a retomada passam pela Edge Function `pausar`, que consulta o banco, depois o Asaas, e então registra no banco.

## 6. Cadastro e e-mails

```mermaid
flowchart TB
  F["entrar.html: criar conta"] -->|"entrar_na_fila() (anon)"| FC[("fila_cadastro")]
  FC --> J1["agora-fila-cadastro (todo minuto): enviar_fila_cadastro()"]
  J1 -->|"pg_net, dentro de emails_disponiveis()"| AUTH["Supabase Auth: e-mail de cadastro"]
  EV["queue_email(), enviar_jornada(), staff_reenviar_email()"] --> EO[("email_outbox")]
  EO --> J2["agora-emails (todo minuto): send_pending_emails()"]
  J2 -->|"pg_net + Vault resend_api_key"| RS["Resend"]
  PA[("primeiro_acesso_fila")] --> J3["agora-primeiro-acesso: temporário, se desagenda quando a fila esvazia"]
  J3 -->|"pg_net"| AUTH
```

- Os modelos dos e-mails do Auth (confirmação, redefinição) são gerados por `scripts/gerar-emails.ps1` e colados no painel do Supabase.
- Os e-mails transacionais usam o HTML montado no banco (`email_html*()`), com o remetente em `settings.email_from`.

## 7. IA do diário

- **Origem da chamada:**
  - `ia.js`, a partir do Diário, do Perfil e do oniromante;
  - `perguntar.js`, o "Pergunte ao texto" nas leituras e Cadernos.
- **Requisição:** `POST functions/v1/analisar-diario` com o JWT.
- **Passos na Edge Function:**
  1. `ai_gate(p_profile)` roda com a service role e confere assinatura, grau, consentimento (`set_ai_consent`) e cota.
  2. Chama o SDK `npm:@anthropic-ai/sdk@1.8.0` (namespace beta) com:
     - modelo `claude-sonnet-5-5` e `max_tokens: 16000`;
     - `betas: ["server-side-fallback-2026-07-01"]` e `fallbacks: "default"`.
  3. Grava o resultado em `journal_analyses`.
- **Tipos de análise:** `registro`, `sintese`, `anotacoes` e `pergunta`.
- **Segurança:** os prompts têm instruções de segurança emocional (indicam o CVV 188).

## 8. Notificações push

1. `js/push.js` inscreve o aparelho com `config.js → vapidPublicKey` e chama a RPC `push_inscrever`.
   - A RPC só aceita endpoints de serviços de push conhecidos; a mesma lista existe em `_shared/webpush.ts`.
2. Os eventos gravam em `push_outbox`, por meio de `avisar()` e dos lembretes.
3. O job `agora-push` roda `disparar_push()` a cada 5 minutos, que chama `enviar-push` via pg_net com o segredo do Vault `push_cron_secret`.
4. `enviar-push` executa `push_reservar(100)`, assina VAPID só com WebCrypto e envia. Endpoints que respondem 404 ou 410 são apagados.
5. `sw.js` mostra a notificação; ao clicar, abre só URLs do próprio site. Ele não faz cache de nada.

## 9. Tempo real e vídeo da dupla

- **Conversas (`conversa.js`):** usa `postgres_changes` em `public.mensagens`, a única tabela na publicação `supabase_realtime`. A RLS de `mensagens` decide quem recebe.
- **Vídeo (`video.js` + `sessao.js`):** canal privado `video:<grupo>` (broadcast e presence) para a sinalização WebRTC.
  - As policies em `realtime.messages` ("vídeo da dupla: ouvir/falar") limitam o canal à dupla.
  - A mídia vai direto entre os aparelhos, só com STUN (Google e Cloudflare) e sem TURN.
  - As tentativas ficam em `video_tentativas`, via `registrar_video`.
- **Alternativa opcional:** sala no Daily.co pela função `criar-sala`, com a flag `dailyRooms`.

## 10. Decisões arquiteturais críticas

| Decisão | Motivo | Consequência / custo |
|---|---|---|
| Sem build, sem framework, JS puro em ES modules | Zero dependências locais; deploy = `git push` | Tipos só nos arquivos com `// @ts-check` (36 de 75); o lint roda em todo o `js/` |
| Regras no banco (RPC `SECURITY DEFINER` + RLS) | Uma fonte de verdade, protegida mesmo se o front for burlado | ~11,7 mil linhas de SQL em 61 migrations; lógica difícil de testar (os testes de `supabase/testes/` cobrem as regras de acesso e os privilégios, não a lógica de cada RPC) |
| Edge Functions só para segredos e terceiros | Menos superfície e menos deploy | Os fluxos de pagamento e IA dependem de deploy manual |
| pg_cron + outbox com tetos | Respeitar os limites de envio do Auth e do Resend | Latência de minutos; nenhum alerta de falha de job |
| Migrations pela CLI no GitHub Actions (workflow Migrations, disparado à mão) | Histórico completo; o `db push` aplica só o que falta, com dry run antes | Depende dos segredos `SUPABASE_ACCESS_TOKEN` e `SUPABASE_DB_PASSWORD` no ambiente `producao` |
| Edge Function publicada colando `supabase/.dist/<nome>.ts` | Sem CLI nem token no CI | Passo manual; `verify_jwt` acertado à mão no painel |
| CSP igual nas 34 páginas | Scripts só de `'self'` e `cdn.jsdelivr.net`, sem `unsafe-inline` em scripts | Nada de script ou `on*` inline (estilo inline pode); mudar uma origem exige editar as 34 páginas |
| supabase-js pelo CDN (versão fixada) | Sem bundler | Top-level await em toda página do membro; dependência do jsDelivr |
| Vídeo P2P sem servidor de mídia | Custo zero | Alguns pares de rede (NAT simétrico) não conectam; os IPs ficam visíveis entre os dois aparelhos |
| Conteúdo pago fora do repo | O repositório é público | Os Cadernos ficam no banco/Storage e são servidos por `caderno(id)` com checagem de grau |
| Feature flags em `config.js` + variáveis das functions | Ligar e desligar sem deploy de código | As flags do cliente são públicas e não protegem nada sozinhas; a regra fica no banco ou na função |

## 11. Estado no cliente

- **Sem store global.** Cada página carrega os próprios dados ao iniciar (RPCs em paralelo) e re-renderiza a seção afetada depois de uma ação.
- **Sessão:** supabase-js no `localStorage` (`persistSession`, `autoRefreshToken`, `detectSessionInUrl`).
- **Chaves locais:**
  - `localStorage`: `agora:fila` (token da fila), `agora-local`, `agora_origem` (UTM, 90 dias), `agora_idade_ok`, `agora_convite`, `agora-convite-magia` e os rascunhos;
  - `sessionStorage`: `agora:portal-capitulos`.
- **Rascunhos e saída:** `rascunho(chave)` e `aoSair(gravar)`, em `js/ui.js`.
- **Fuso:** `America/Sao_Paulo` (`TZ` e `todayBR()` em `sb.js`; `today_br()` no SQL). O pg_cron roda em UTC.

## 12. Autenticação e autorização

### 12.1 Autenticação

- **Supabase Auth:** e-mail e senha (com confirmação), mais Google (`googleLogin: true`). A redefinição de senha fica em `entrar.html`.
- **Contas novas:** entram pela fila de cadastro (§6), que espaça os e-mails do Auth.
- **Ordem de checagem no `checkout`:** primeiro o JWT; sem login, o token da fila (UUID).

### 12.2 Autorização do membro (no banco)

- **Grau:** a escada vai de 0 a VIII. Grau 0 e Grau I são grátis; do II em diante exige assinatura ativa (`members.status = 'ativo'`).
- **Helpers usados nas policies:**
  - `has_active_subscription`, `reading_allowed`, `meu_grau`;
  - `pode_ler_sala`, `pode_usar_canal_video`, `pode_ver_foto_mural`;
  - `can_see_avatar`, `can_read_text_file`, `can_review_file`, `tarot_audio_gratuito`;
  - `in_my_seal_group`, `has_role`, `is_staff`.
- **Social:** bloqueios (`bloqueios`) e companheiros (`companheiros`) são checados dentro das RPCs sociais.

### 12.3 Equipe

- **Papéis:** `staff_roles.role` é um de `fundador`, `membros`, `acolhimento`, `escada`, `ritos` ou `mercado`.
- **`has_role(array[...])`:** verdadeiro para o fundador ou para quem tem um dos papéis da lista. `has_role(array[]::text[])` significa "só o fundador".
- **Abas do painel:** `js/painel.js → TABS` define as 14 abas e os papéis de cada uma. Assinaturas, Financeiro e Equipe são só do fundador.
- **Auditoria:** as ações da equipe ficam em `audit_log`, legível só pelo fundador.

### 12.4 Privilégios no Postgres (verificado em produção em 05/12/2026)

- O projeto **não dá grants automáticos** a `anon`/`authenticated`:
  - o ACL padrão de funções criadas por `postgres` é só `postgres` + `service_role`;
  - as tabelas recebem grants explícitos nas migrations.
- **Tabelas:**
  - `authenticated` lê 39 das 64; o resto só por RPC.
  - `anon` lê só `subgrades` ("escada pública") e `meetings` (datas dos encontros).
- **Funções:** toda migration termina com:
  - `revoke execute on function f(args) from public, anon;`
  - `grant execute on function f(args) to authenticated;`, só para o que o cliente chama.
- **Contagem atual:** 159 funções executáveis por `authenticated` e 6 por `anon`: `entrar_na_fila`, `fila_cadastro_status`, `posicao_na_fila`, `leitura_publica`, `nivel_pratica` e `today_br`.
- **Funções internas:** jobs, `avisar`, `ai_gate`, `push_reservar` e similares não são executáveis por `authenticated`.

### 12.5 Edge Functions

- **`verify_jwt = false`** (em `supabase/config.toml`, e acertado no painel) em quatro funções, que se autenticam sozinhas:
  - `checkout`: JWT ou token da fila;
  - `asaas-webhook`: token do cabeçalho;
  - `enviar-push`: `PUSH_CRON_SECRET`;
  - `mercado`: código do pedido (compra sem conta) ou sessão.
- **As demais** (`analisar-diario`, `criar-sala`, `pausar`) exigem o JWT do usuário e reconferem as permissões no banco.
- **CORS:** só as origens de `SITE_ORIGIN` (`_shared/util.ts`).

### 12.6 Storage

- **Buckets:** 7, todos privados: `avatars`, `livros`, `magia`, `monografias`, `mural`, `praticas` e `textos`.
- **Leitura:** por URL assinada (`signedUrl()` e `openFile()` em `sb.js`), sob policies que usam os helpers de §12.2.
- **Escrita:**
  - `praticas`, `textos` e `magia` são da equipe;
  - `avatars`, `monografias`, `mural` e `livros` recebem arquivos do próprio membro.

### 12.7 Borda

- **`_headers`:**
  - `X-Frame-Options: DENY` e `frame-ancestors 'none'`;
  - `nosniff` e `Referrer-Policy`;
  - `noindex` em `/supabase/*`, `/scripts/*`, `/docs/*`, `/README.md` e `/CLAUDE.md`.
- **CSP:** a meta tag de CSP é a mesma nas 34 páginas.
- **Mercado:** `netlify/edge-functions/mercado.ts` entrega `/mercado...` e `/banca/...` já montadas, com `js/mercado-vistas.js`; em erro, vale o HTML estático. A mesma função entrega `/fotos/...`, as fotos das bancas liberadas para os buscadores.
- **`_redirects`:** os links curtos (`/ig`, `/stories`, `/reels`, `/yt`, `/discord`) levam a `comecar.html` com UTM (302).
