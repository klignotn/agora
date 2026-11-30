# Edge Functions e integrações

As Edge Functions (Deno) ficam em `supabase/functions/`. Só elas guardam segredos de terceiros. O código
comum está em `_shared/`:

| Arquivo | Papel |
|---|---|
| `util.ts` | Variáveis de ambiente, HTTP e CORS, planos (`PLANS`: mensal R$ 29,90, anual R$ 299), datas em Brasília, limpeza de texto para o WhatsApp |
| `asaas.ts` | Cliente mínimo da API v3 do Asaas |
| `members.ts` | Regras de entrada e saída de membros (ativar, pausar, fila de remoção) e as mensagens do WhatsApp |
| `validacao.ts` | Validação do formulário de assinatura (telefone, CPF, plano), sem banco nem rede, para ser testada |
| `*_test.ts` | Testes (`deno test supabase/functions`) |

## checkout

`POST /functions/v1/checkout`. Recebe o formulário de assinatura e abre o pagamento no Asaas.

- Exige a pessoa logada (`Authorization: Bearer <sessão do Supabase>`) ou o token da fila de cadastro no
  corpo (`{ fila }`). Com conta, a assinatura fica ligada a ela (`members.profile_id`); pela fila, ela se
  liga quando a pessoa confirma o e-mail.
- Valida os campos (`validacao.ts`), confere e reserva o cupom e guarda o código de convite.
- Antes de criar uma assinatura nova, cancela no Asaas a anterior que ainda estiver aberta (e a autorização
  do Pix Automático). Um cupom já reservado numa tentativa pendente não conta duas vezes.
- Cupom de 100%: ativa na hora, sem Asaas. Caso contrário, devolve o link da fatura ou o QR do Pix
  Automático para `pagamento.html`.

## asaas-webhook

`POST /functions/v1/asaas-webhook`. Recebe os eventos do Asaas. O token chega no cabeçalho
`asaas-access-token` e precisa ser igual a `ASAAS_WEBHOOK_TOKEN`. Cada evento é gravado em
`webhook_events`, para não ser processado duas vezes.

| Evento | Efeito |
|---|---|
| `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED` | Membro `ativo`, `paid_until` atualizado; boas-vindas na primeira ativação ou na volta |
| `PAYMENT_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED` | Se for a fatura que cobre o período atual: `cancelado` e "remover do grupo" |
| `SUBSCRIPTION_DELETED`, `SUBSCRIPTION_INACTIVATED` | `cancelado` e "remover do grupo" |
| `PIX_AUTOMATIC_RECURRING_AUTHORIZATION_ACTIVATED` | Autorização do Pix Automático registrada |
| `PIX_AUTOMATIC_RECURRING_AUTHORIZATION_CANCELLED` | `cancelado` e "remover do grupo" |

A ativação também dispara os gatilhos do banco: o convite vira padrinho (`on_member_active_invite`) e a
fila de cadastro põe quem pagou na frente.

## analisar-diario

`POST /functions/v1/analisar-diario`. A leitura do diário pela API da Anthropic.

- Corpo: `{ kind: "registro", entry_id }`, a síntese do mês ou a leitura das anotações do grau.
- Resposta: `{ id, body, model, created_at }` ou `{ error }`.
- Portão no banco (`ai_gate`): assinante, Grau I em diante, consentimento (`profiles.ai_consent_at`) e no
  máximo 20 análises por mês.
- Modelo: `claude-sonnet-5-5` (constante `MODEL`). O modelo que de fato respondeu fica em
  `journal_analyses.model`.
- Privacidade: envia só o texto, o grau, o subgrau e (na síntese) as etiquetas. Nunca nome, e-mail ou
  contato.

## criar-sala (opcional)

`POST /functions/v1/criar-sala` com `{ group_id }` e o token do usuário. Cria a sala da dupla no Daily.co
e grava o link em `relationships.call_url`. Fica desligada até existir `DAILY_API_KEY` e
`dailyRooms: true` em `config.js`. Sem ela, a dupla cola um link do Google Meet.

## Segredos (Supabase → Edge Functions → Secrets)

| Variável | Usada por | Obrigatória |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | todas | Já vêm do Supabase |
| `ASAAS_BASE_URL` | checkout | Sim (`https://api.asaas.com` em produção, `https://api-sandbox.asaas.com` no sandbox) |
| `ASAAS_API_KEY` | checkout, asaas-webhook | Sim |
| `ASAAS_WEBHOOK_TOKEN` | asaas-webhook | Sim |
| `PIX_AUTOMATIC_ENABLED` | checkout | Não (`true` liga o Pix Automático, junto com `pixAutomatic: true` em `config.js`) |
| `SITE_ORIGIN` | todas (CORS e links) | Recomendada |
| `ANTHROPIC_API_KEY` | analisar-diario | Só para a análise por IA |
| `DAILY_API_KEY` | criar-sala | Só para as salas do Daily.co |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | asaas-webhook (members.ts) | Só para o WhatsApp |
| `WHATSAPP_TEMPLATE_WELCOME`, `WHATSAPP_TEMPLATE_EXIT` | members.ts | Só para o WhatsApp |
| `WHATSAPP_API_VERSION`, `WHATSAPP_TEMPLATE_LANG` | members.ts | Não (têm padrão) |

Os valores nunca vão para o repositório nem para o chat. A chave da Resend fica no **Vault** do banco
(`vault.create_secret('…', 'resend_api_key')`), não nos segredos das funções.

## Integrações

| Serviço | Como entra | Onde configurar |
|---|---|---|
| Asaas | `checkout` cria cliente e assinatura; `asaas-webhook` recebe os eventos | README da raiz, "Configuração → 2. Asaas" (URL do webhook, token e a lista de eventos) |
| Resend | SMTP do Supabase Auth (confirmação, recuperação, link de acesso) e `send_pending_emails()` pelo `pg_net` | Domínio verificado na Resend; chave no Vault; remetente em `settings.email_from` |
| WhatsApp Cloud API | Modelos `agora_boas_vindas` (nome, link do grupo, data) e `agora_acesso_pausado` (nome), só para quem consentiu | README da raiz, "Configuração → 3. WhatsApp". Sem isso, as mensagens são feitas à mão pelo painel |
| Anthropic | `analisar-diario` | `ANTHROPIC_API_KEY` |
| Daily.co | `criar-sala` | `DAILY_API_KEY` e `dailyRooms: true` |
| YouTube | Vídeos das aulas e do Primeiro Selo (`youtube-nocookie.com`, só depois do clique) | Na CSP das páginas |
| Google Drive | Links das leituras centrais (só assinantes) | `readings.url` |

## Publicar uma função

```bash
scripts/empacotar-funcao.sh checkout
```

Gera `supabase/.dist/checkout.ts` com o código de `_shared` embutido (a pasta é ignorada pelo git). Cole
em Supabase → Edge Functions → checkout → Code e clique em **Deploy updates**. O CI confere que o
empacotamento continua funcionando.
