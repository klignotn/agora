# Edge Functions e integrações

As Edge Functions (Deno) ficam em `supabase/functions/`. Só elas guardam segredos de terceiros. O código
comum está em `_shared/`:

| Arquivo | Papel |
|---|---|
| `util.ts` | Variáveis de ambiente, HTTP e CORS, planos (`PLANS`: mensal R$ 29,90, anual R$ 299, apoiador mensal, anual com livro R$ 449; `planosPublicos()` para o GET do checkout), datas em Brasília, limpeza de texto para o WhatsApp |
| `asaas.ts` | Cliente mínimo da API v3 do Asaas |
| `cliente-asaas.ts` | O cliente do Asaas de cada conta: o da assinatura, o de `clientes_asaas` ou um novo. Usado por cursos, presentes e Mercado |
| `repasse.ts` | Traduz a situação de uma transferência do Asaas para o repasse do Mercado (webhook e ação `conferir`) |
| `members.ts` | Regras de entrada e saída de membros (ativar, pausar, fila de remoção) e as mensagens do WhatsApp |
| `validacao.ts` | Validação do formulário de assinatura (telefone, CPF, plano, endereço de entrega do plano com livro; o apoiador e o plano com livro não aceitam cupom), sem banco nem rede, para ser testada |
| `webpush.ts` | Web Push só com WebCrypto: assinatura VAPID (RFC 8292) e conteúdo cifrado em aes128gcm (RFC 8291), testado contra o exemplo da RFC |
| `*_test.ts` | Testes (`deno test --allow-read supabase/functions`); `precos_test.ts` confere os `data-preco` de `assinar.html` com `PLANS` |

## checkout

`POST /functions/v1/checkout`. Recebe o formulário de assinatura e abre o pagamento no Asaas. `GET` devolve os preços públicos (`planosPublicos()`, a partir de `PLANS`, com cache de 5 min), que `assinar.html` mostra; a página só usa os `data-preco` dela se o GET falhar.

- Exige a pessoa logada (`Authorization: Bearer <sessão do Supabase>`) ou o token da fila de cadastro no
  corpo (`{ fila }`). Com conta, a assinatura fica ligada a ela (`members.profile_id`); pela fila, ela se
  liga quando a pessoa confirma o e-mail.
- Valida os campos (`validacao.ts`), confere e reserva o cupom e guarda o código de convite.
- Antes de criar uma assinatura nova, cancela no Asaas a anterior que ainda estiver aberta (e a autorização
  do Pix Automático). Um cupom já reservado numa tentativa pendente não conta duas vezes.
- Plano `anual_livro`: exige o endereço de entrega (`endereco`), que fica em `members.endereco`.
- Cupom de 100%: ativa na hora, sem Asaas. Caso contrário, devolve o link da fatura ou o QR do Pix
  Automático para `pagamento.html`.
- Planos `circulo` e `circulo_anual`: como os outros, sem cupom. O `vip` saiu de venda (`FORA_DE_VENDA`):
  recusado na assinatura nova e na troca; quem já tem continua renovando.
- O e-mail ainda não confirmado não impede o pagamento; só é recusado se já houver assinatura com esse
  e-mail ligada a outra conta.
- `{ trocar: true, plan }`: troca o plano de quem já assina (cancela a assinatura atual no Asaas e cria a
  nova com a primeira cobrança em `paid_until`). Não vale para `anual_livro`.
- `{ tipo: "curso" | "presente" }` (`checkout/avulso.ts`): cobrança única no Asaas (`/payments`), com
  `externalReference` `curso:<id>` ou `presente:<id>`. Usa o cliente do Asaas da assinatura, o de
  `clientes_asaas` ou cria um (pede nome e CPF). Preços dos presentes em `PRESENTES` (1, 3, 6 meses ou 1 ano).
- `{ tipo: "ritual" }` (`checkout/ritual.ts`): inscrição num ritual coletivo, **sem login** (página `ritual.html`).
  Pede nome que vai ao ritual, e-mail, nome e CPF de quem paga; o banco (`iniciar_inscricao_ritual`) confere
  prazo e vagas e diz o preço (tabela `rituais`); cria cliente e cobrança única no Asaas com `externalReference`
  `ritual:<id>`. Uma inscrição pendente segura a vaga por 30 min. `GET /checkout?ritual=<slug>` devolve
  `{ total, vendidas, abertas, arrecadado }` para a página (`arrecadado` = soma das inscrições `paga`; `ritual.html` mostra metade, a parte da doação). `extra` (opcional, até R$ 5.000) soma ao preço e fica em `valor`. O `asaas-webhook` confirma ou estorna pela referência.
  Lista de nomes: `select nome_ritual from inscricoes_ritual where ritual = 'clauneck-2027' and status = 'paga'`.

## asaas-webhook

`POST /functions/v1/asaas-webhook`. Recebe os eventos do Asaas. O token chega no cabeçalho
`asaas-access-token` e precisa ser igual a `ASAAS_WEBHOOK_TOKEN`. Cada evento é gravado em
`webhook_events`, para não ser processado duas vezes.

| Evento | Efeito |
|---|---|
| `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED` | Membro `ativo`, `paid_until` atualizado; boas-vindas na primeira ativação ou na volta |
| `PAYMENT_REFUND_DENIED`, `TRANSFER_*` | Mercado: devolução negada (avisa a equipe) e o andamento dos repasses ([mercado.md](mercado.md)) |
| `PAYMENT_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED` | Se for a fatura que cobre o período atual: `cancelado` e "remover do grupo" |
| `SUBSCRIPTION_DELETED`, `SUBSCRIPTION_INACTIVATED` | `cancelado` e "remover do grupo" |
| `PIX_AUTOMATIC_RECURRING_AUTHORIZATION_ACTIVATED` | Autorização do Pix Automático registrada |
| `PIX_AUTOMATIC_RECURRING_AUTHORIZATION_CANCELLED` | `cancelado` e "remover do grupo" |

Cobranças avulsas (`externalReference` `curso:` ou `presente:`) vão antes de tudo para `confirmar_compra_curso`
/ `confirmar_presente` (pagamento) ou `estornar_compra_curso` / `estornar_presente` (estorno). A venda de
curso lança a parte de quem criou em `lancamentos_criador`. Se o membro pediu o cancelamento
(`cancelamento_pedido_em`), `SUBSCRIPTION_DELETED` não encerra o acesso antes de `paid_until`.

A ativação também dispara os gatilhos do banco: o convite vira padrinho (`on_member_active_invite`) e a
fila de cadastro põe quem pagou na frente.

Com `?saque=1`, responde à "Autorização de saques" do Asaas: aprova só o Pix que é um repasse aberto do Mercado, no
mesmo valor e para o mesmo documento.

## mercado

`POST /functions/v1/mercado`, sem exigir login: compra, Pix, devolução, repasse, download e anexos do Mercado. A ação `conferir` (só o fundador) pergunta ao Asaas pelos repasses enviados; `frete` calcula o envio pelo CEP. Ver
[mercado.md](mercado.md).

## youdraw

`POST /functions/v1/youdraw`: os produtos da banca da Ágora que a YouDraw produz e envia. Só o fundador, pelo painel, e a
rotina do banco (com `PUSH_CRON_SECRET`). Ver [mercado.md](mercado.md), "Os produtos da YouDraw".

## analisar-diario

`POST /functions/v1/analisar-diario`. A leitura do diário pela API da Anthropic.

- Corpo: `{ kind: "registro", entry_id }`, a síntese do mês ou a leitura das anotações do grau.
- Pergunte ao texto: `{ kind: "pergunta", fonte: "leitura" | "caderno", ref, pergunta }`. `ref` é a data da
  leitura (até hoje) ou o id do Caderno (lido com o token da pessoa, pelas mesmas regras do portal). A
  pergunta tem até 600 caracteres; o texto, até 60.000. A resposta fica em `journal_analyses` com `pergunta`
  e `fonte`, e conta na mesma cota mensal.
- Resposta: `{ id, body, model, created_at }` ou `{ error }`.
- Portão no banco (`ai_gate`): assinante, Grau I em diante, consentimento (`profiles.ai_consent_at`) e no
  máximo 20 análises por mês.
- Modelo: `claude-sonnet-5-5` (constante `MODEL`). O modelo que de fato respondeu fica em
  `journal_analyses.model`.
- Teto de 16.000 tokens de saída (o raciocínio conta dentro dele). Se a resposta for cortada no teto
  (`stop_reason` `max_tokens`), nada é gravado e a pessoa recebe um erro para tentar de novo.
- Privacidade: envia só o texto, o grau, o subgrau e (na síntese) as etiquetas. Nunca nome, e-mail ou
  contato.

## pausar

`POST /functions/v1/pausar`. Pausa a assinatura mensal (apoiador, Círculo mensal ou VIP) por 1 ou 2 meses, volta antes, ou cancela.

- Exige a pessoa logada. Corpo: `{ acao: "consultar" | "pausar" | "retomar" | "cancelar", meses: 1 | 2 }`.
- `cancelar`: status `ativo` ou `pausado`, Pix ou cartão. Grava `cancelamento_pedido_em`, apaga a assinatura
  (e a autorização do Pix) no Asaas; o acesso continua até `paid_until` e `daily_check_members` encerra depois.
  Se estava pausado, encerra na hora.
- As regras ficam no banco (`registrar_pausa`): status `ativo`, plano mensal ou apoiador, preço acima de
  zero, sem Pix Automático, uma pausa a cada 12 meses. A pausa começa quando acaba o período pago.
- Ordem: o banco confere, o Asaas apaga as cobranças pendentes que venceriam na pausa e passa a próxima
  cobrança para o fim da pausa (`PUT /subscriptions/{id}` com `nextDueDate`), e só então o banco grava.
  Se o Asaas falhar, nada fica gravado.
- `retomar`: `registrar_retomada` encerra a pausa e a próxima cobrança volta para hoje.
- Quando a pausa começa, `daily_check_members()` muda o status para `pausado`; o pagamento na volta
  (webhook) devolve a `ativo` sem repetir as boas-vindas, e o tempo pausado é somado a `grade_since`.

## enviar-push

`POST /functions/v1/enviar-push`. Chamada pelo pg_cron (`disparar_push()`, a cada 5 minutos e só quando
há fila), nunca pelo site.

- Confere o cabeçalho com `PUSH_CRON_SECRET` (o mesmo valor guardado no Vault como `push_cron_secret`).
  Por isso o gateway não exige JWT (`verify_jwt = false` em `supabase/config.toml`); ao publicar pelo
  painel, desligue "Verify JWT".
- Reserva até 100 notificações de `push_outbox` (`push_reservar`), manda cada uma cifrada para o serviço
  de push do navegador e apaga as inscrições que o serviço deu por mortas (404 ou 410).
- Sem as chaves VAPID, não há o que mandar: o perfil não oferece a notificação enquanto
  `vapidPublicKey` estiver vazio no `config.js`, e o lembrete segue por e-mail.

## Segredos (Supabase → Edge Functions → Secrets)

| Variável | Usada por | Obrigatória |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | todas | Já vêm do Supabase |
| `ASAAS_BASE_URL` | checkout, mercado, asaas-webhook | Sim (`https://api.asaas.com` em produção, `https://api-sandbox.asaas.com` no sandbox) |
| `ASAAS_API_KEY` | checkout, asaas-webhook, mercado | Sim |
| `ASAAS_WEBHOOK_TOKEN` | asaas-webhook | Sim |
| `PIX_AUTOMATIC_ENABLED` | checkout | Não (`true` liga o Pix Automático, junto com `pixAutomatic: true` em `config.js`) |
| `SITE_ORIGIN` | todas (CORS e links) | Recomendada |
| `MELHOR_ENVIO_CLIENT_ID`, `MELHOR_ENVIO_CLIENT_SECRET` | mercado | Só para o envio pelo CEP ([mercado.md](mercado.md)) |
| `MELHOR_ENVIO_URL`, `MELHOR_ENVIO_CONTATO` | mercado | Não (têm padrão; a URL de testes é `https://sandbox.melhorenvio.com.br`) |
| `YOUDRAW_API_KEY` | youdraw, mercado, asaas-webhook | Só para os produtos da YouDraw ([mercado.md](mercado.md)) |
| `ANTHROPIC_API_KEY` | analisar-diario | Só para a análise por IA |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | asaas-webhook (members.ts) | Só para o WhatsApp |
| `WHATSAPP_TEMPLATE_WELCOME`, `WHATSAPP_TEMPLATE_EXIT` | members.ts | Só para o WhatsApp |
| `WHATSAPP_API_VERSION`, `WHATSAPP_TEMPLATE_LANG` | members.ts | Não (têm padrão) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | enviar-push | Só para as notificações (gere com `scripts/gerar-chaves-push.ps1`; a pública também vai no `config.js`) |
| `PUSH_CRON_SECRET` | enviar-push, youdraw | Só para as notificações e a rotina da YouDraw (o mesmo valor no Vault, como `push_cron_secret`) |
| `VAPID_SUBJECT` | enviar-push | Não (contato do remetente para os serviços de push; tem padrão) |

Os valores nunca vão para o repositório nem para o chat. A chave da Resend fica no **Vault** do banco
(`vault.create_secret('…', 'resend_api_key')`), não nos segredos das funções.

## Integrações

| Serviço | Como entra | Onde configurar |
|---|---|---|
| Asaas | `checkout` cria cliente e assinatura; `asaas-webhook` recebe os eventos | README da raiz, "Configuração → 2. Asaas" (URL do webhook, token e a lista de eventos) |
| Melhor Envio | `mercado` pergunta o preço dos Correios para o CEP de quem compra | Aplicativo na Área Dev. do Melhor Envio, os dois segredos e o botão no painel ([mercado.md](mercado.md)) |
| YouDraw | `mercado` pergunta o envio, `asaas-webhook` manda o pedido pago e `youdraw` acompanha | Chave em Configurações → API → Chaves, no segredo `YOUDRAW_API_KEY` ([mercado.md](mercado.md)) |
| Resend | SMTP do Supabase Auth (confirmação, recuperação, link de acesso) e `send_pending_emails()` pelo `pg_net` | Domínio verificado na Resend; chave no Vault; remetente em `settings.email_from` |
| WhatsApp Cloud API | Modelos `agora_boas_vindas` (nome, link do grupo, data) e `agora_acesso_pausado` (nome), só para quem consentiu | README da raiz, "Configuração → 3. WhatsApp". Sem isso, as mensagens são feitas à mão pelo painel |
| Anthropic | `analisar-diario` | `ANTHROPIC_API_KEY` |
| Serviços de push dos navegadores | `enviar-push` manda o lembrete do ofício cifrado; `sw.js` mostra a notificação e abre o portal no toque | Chaves VAPID (segredos da função e `vapidPublicKey` no `config.js`) |
| Google (login) | Provedor do Supabase Auth | Authentication → Providers → Google, endereços de volta e `googleLogin: true` |
| YouTube | Vídeos das aulas e do Primeiro Selo (`youtube-nocookie.com`, só depois do clique) | Na CSP das páginas |
| Google Drive e edições livres na internet (Domínio Público, Wikisource, teses da USP, hadnu.org…) | Links das leituras (só assinantes) | `readings.url` |

## Publicar uma função

O workflow **Publicar funções** (`.github/workflows/publicar-funcoes.yml`) publica sozinho a cada push na
`main` que mexa em `supabase/functions/` ou em `supabase/config.toml` (de onde vem o `verify_jwt` de cada
função), depois de rodar o lint, os tipos e os testes. Também roda à mão (Actions → Publicar funções),
com o nome de uma função ou em branco para todas. Precisa do segredo `SUPABASE_ACCESS_TOKEN` (veja
`operacao.md`).

Sem o segredo, o push não publica nada (só deixa um aviso no Actions) e a execução à mão falha.
Nesse caso, empacote e cole no painel:

```bash
scripts/empacotar-funcao.sh checkout
```

Gera `supabase/.dist/checkout.ts` com o código de `_shared` embutido (a pasta é ignorada pelo git). Cole
em Supabase → Edge Functions → checkout → Code e clique em **Deploy updates**. O CI confere que o
empacotamento continua funcionando.
