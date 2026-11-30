# Arquitetura

## Stack

| Camada | Tecnologia | Observação |
|---|---|---|
| Páginas | HTML, CSS e ES modules puros | Sem build, sem framework, sem bundler. Cada página carrega o próprio módulo de `js/` |
| Cliente do banco | `@supabase/supabase-js@2.45.4` | Importado do jsDelivr (ESM) em `js/sb.js` e `js/painel.js` |
| Banco e login | Supabase (projeto `okjqibsdatyozuqwqpxg`) | Postgres com RLS, funções `SECURITY DEFINER`, Auth, Storage, Realtime |
| Rotinas | `pg_cron` + `pg_net` + Vault | Promoção de grau, e-mails, lembretes, filas, sorteio de duplas (ver [banco-de-dados.md](banco-de-dados.md#rotinas-pg_cron)) |
| Lógica com segredos | Supabase Edge Functions (Deno) | `checkout`, `asaas-webhook`, `analisar-diario`, `criar-sala` |
| Pagamentos | Asaas (API v3) | Pix, cartão e, quando liberado, Pix Automático |
| E-mail | Resend | Pelo SMTP do Supabase Auth e pela fila `email_outbox` (o banco chama a API com a chave do Vault) |
| IA | API da Anthropic | Só na função `analisar-diario` |
| Vídeo | Daily.co (opcional) | Só na função `criar-sala`; sem ela, a dupla usa um link do Meet |
| Hospedagem | Netlify | Publica sozinho a cada push em `main` de `klignotn/agora`; domínio novaagora.org |

## Princípios

1. **As regras ficam no banco.** Quem pode ver o quê, quando um dia do ofício se completa, quando alguém
   sobe de grau: tudo é RLS ou função no Postgres. O navegador só mostra e pede. Uma página adulterada
   não consegue mais do que a conta dela permite.
2. **Nenhum segredo no código.** O único endereço no site é `config.js` (URL do Supabase, chave `anon`
   pública e URL das funções). As chaves do Asaas, da Anthropic, do WhatsApp e do Daily ficam nos
   segredos das Edge Functions; a chave da Resend fica no Vault do banco.
3. **Conteúdo pago fora do repositório.** O repositório é público. O texto integral dos Cadernos vive em
   `texts.body` no banco e na pasta `conteudo/` da máquina de quem edita (ignorada pelo git). O CI
   bloqueia commits que tragam `conteudo/`.
4. **Sem build.** Editou, publicou. A única "compilação" é empacotar uma Edge Function num arquivo só
   para colar no painel do Supabase.

## Segurança no navegador

- **Content-Security-Policy** em cada página, por `<meta http-equiv>`: scripts só do próprio site e do
  `cdn.jsdelivr.net`, sem `<script>` embutido. Um endereço externo novo (outro CDN, outra API, outro
  vídeo) precisa entrar nessa linha em **todas** as páginas.
- **`_headers` (Netlify):** `noindex` em `/supabase/*`, `/scripts/*` e `README.md`; uma semana de cache
  em `/img/*`; tipo correto para o `site.webmanifest`.
- **Formulário de assinatura:** `js/assinar-guarda.js` impede o envio nativo do formulário, para que CPF e
  WhatsApp nunca parem na URL.
- **Texto de usuário nunca vai para `innerHTML`.** `js/markdown.js` monta o Markdown dos Cadernos como
  DOM; as mensagens das conversas e as anotações usam `textContent`.
- **Redirecionamento depois do login** (`js/entrar.js`) só aceita caminhos do próprio site.

## Pastas

```
/                    páginas HTML, CSS por área, config.js, _headers, sitemap, robots, manifest
├─ js/               um módulo por página + módulos compartilhados
├─ img/              gravuras (WebP com JPEG de reserva, miniaturas *-240.webp), sigilo, ícones
├─ scripts/          mock.js e mock-oficio.js (modo de exemplo), empacotar-funcao.sh,
│  │                 gerar-emails.ps1 (modelos de e-mail do Auth)
│  └─ oficio/        gerador do SQL das práticas e das leituras (gerar.ts, *.ts, CSV)
├─ supabase/
│  ├─ migrations/    o histórico do banco, aplicado pelo SQL Editor (ver operacao.md)
│  ├─ functions/     Edge Functions + _shared (asaas, members, util, validacao e testes)
│  └─ templates/     modelos de e-mail do Auth gerados por gerar-emails.ps1
├─ conteudo/         (fora do git) texto integral dos Cadernos
└─ .github/workflows/verificar.yml   CI
```

## Páginas e módulos

| Página | Módulo | Quem usa |
|---|---|---|
| `index.html` | `inicio.js` (+ `agenda.js`) | Público: apresentação, Primeiro Selo (vídeo e carrossel dos altares), calendário, planos |
| `entrar.html` | `entrar.js` | Entrar, criar conta, esqueci a senha, fila de cadastro (`#fila`) |
| `assinar.html` | `assinar-guarda.js`, `assinar.js` | Formulário de assinatura (também `?convite=` e `?fila=`) |
| `pagamento.html` | `pagamento.js` | Estado do pagamento (em análise, QR do Pix Automático, ativa) |
| `portal.html` | `portal.js` | O portal do membro, em capítulos numerados |
| `perfil.html` | `perfil.js`, `perfil-oficio.js`, `diario.js`, `constancia.js`, `ia.js` | Perfil em três vistas: Você, Estudo, Conta |
| `meditacao.html` | `meditacao.js`, `guiada.js` | Meditação com o sigilo; com `?oficio=1`, a prática guiada da etapa |
| `caderno.html` | `caderno.js`, `markdown.js` | Leitura de um Caderno (`?id=`) |
| `florilegio.html` | `florilegio.js` | O Florilégio para imprimir ou salvar em PDF |
| `magia.html` | `magia.js`, `oniromante.js` | Magia na Prática (vitrine dos assinantes) e horas planetárias |
| `conversa.html` | `conversa.js` | Sala do grau e sala da dupla (Realtime) |
| `sessao.html` | `sessao.js`, `dupla.js` | A conversa semanal da dupla, com cronômetro |
| `avaliar.html` | `avaliar.js` | Avaliadores: leitura anônima das monografias |
| `admin.html` | `painel.js`, `painel-oficio.js` | Painel da equipe |
| `privacidade.html`, `termos.html`, `404.html` | (nenhum) | Texto |

Módulos compartilhados:

| Módulo | Papel |
|---|---|
| `sb.js` | Cliente do Supabase para as páginas do membro, sessão, `todayBR`, utilidades. Troca o cliente pelo de exemplo com `?mock=1` |
| `ui.js` | O sistema visual: `el`, `icon`, `<agora-selo nivel>`, `GRAUS` (nome, planeta, metal, cor, quadrado mágico), esqueletos, estados vazios, toasts, `revelar()` (aparecer ao rolar), `romano()`, gravuras |
| `oficio.js` | O cartão "Ofício de hoje", a tela de leitura, o céu do grau, as insígnias e a estrela |
| `agenda.js` | Calendário público dos encontros (sem login) e a descrição de cada um |
| `dupla.js` | Horário, sala, agenda (.ics e Google) e os textos de dupla e padrinho |
| `oniromante.js` | O cartão "Leitura de sonhos" |
| `markdown.js` | Markdown simples para DOM |

CSS: `base.css` (tokens, tipografia, componentes e o sistema visual no fim), `portal.css`,
`perfil.css`, `oficio.css`, `caderno.css`, `painel.css`.

## Modo de exemplo (`?mock=1`)

Qualquer página do membro ou o painel aberto com `?mock=1` usa `scripts/mock.js` (e `scripts/mock-oficio.js`
para o ofício) no lugar do banco: membro no Grau I, subgrau 2, com dupla, padrinho, monografia em
rascunho e duas monografias para ler, sem login e sem tocar em nada real. É o jeito de revisar layout e
fluxos. Exemplos: `portal.html?mock=1`, `perfil.html?mock=1#diario`, `entrar.html?mock=1&fila=1#cadastro`,
`admin.html?mock=1`.

## Deploy

| O quê | Como |
|---|---|
| Site | `git push` em `main`: o Netlify publica em ~1 min |
| Banco | Colar a migração no SQL Editor do Supabase (não usamos a CLI) |
| Edge Function | `scripts/empacotar-funcao.sh <nome>` → colar `supabase/.dist/<nome>.ts` em Edge Functions → Code → Deploy |
| Modelos de e-mail do Auth | `powershell -File scripts/gerar-emails.ps1` → colar cada HTML em Authentication → Emails |

O passo a passo está em [operacao.md](operacao.md).
