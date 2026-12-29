# Arquitetura

## Stack

| Camada | Tecnologia | Observação |
|---|---|---|
| Páginas | HTML, CSS e ES modules puros | Sem build, sem framework, sem bundler. Cada página carrega o próprio módulo de `js/` |
| Cliente do banco | `@supabase/supabase-js@2.45.4` | Importado do jsDelivr (ESM) em `js/sb.js` |
| Banco e login | Supabase (projeto `okjqibsdatyozuqwqpxg`) | Postgres com RLS, funções `SECURITY DEFINER`, Auth, Storage, Realtime |
| Rotinas | `pg_cron` + `pg_net` + Vault | Promoção de grau, e-mails, lembretes, filas, reunião de quinta (ver [banco-de-dados.md](banco-de-dados.md#rotinas-pg_cron)) |
| Lógica com segredos | Supabase Edge Functions (Deno) | `checkout`, `asaas-webhook`, `analisar-diario`, `enviar-push` |
| Notificações | Web Push (VAPID), sem pacotes | `sw.js` mostra a notificação; `enviar-push` manda. Só o lembrete do ofício |
| Pagamentos | Asaas (API v3) | Pix, cartão e, quando liberado, Pix Automático |
| E-mail | Resend | Pelo SMTP do Supabase Auth e pela fila `email_outbox` (o banco chama a API com a chave do Vault) |
| IA | API da Anthropic | Só na função `analisar-diario` |
| Hospedagem | Netlify | Publica sozinho a cada push em `main` de `klignotn/agora`; domínio novaagora.org |

## Princípios

1. **As regras ficam no banco.** Quem pode ver o quê, quando um dia do ofício se completa, quando alguém
   sobe de grau: tudo é RLS ou função no Postgres. O navegador só mostra e pede. Uma página adulterada
   não consegue mais do que a conta dela permite.
2. **Nenhum segredo no código.** O único endereço no site é `config.js` (URL do Supabase, chave `anon`
   pública e URL das funções). As chaves do Asaas, da Anthropic e do WhatsApp ficam nos
   segredos das Edge Functions; a chave da Resend fica no Vault do banco.
3. **Conteúdo pago fora do repositório.** O repositório é público. O texto integral dos Cadernos vive em
   `texts.body` no banco e na pasta `conteudo/` da máquina de quem edita (ignorada pelo git). O CI
   bloqueia commits que tragam `conteudo/`.
4. **Sem build.** Editou, publicou. A única "compilação" é empacotar uma Edge Function num arquivo só
   para colar no painel do Supabase.

## Segurança no navegador

- **Content-Security-Policy** em cada página, por `<meta http-equiv>`: scripts só do próprio site, do
  `cdn.jsdelivr.net`, do Microsoft Clarity (`*.clarity.ms`) e da tag do Google, sem `<script>` embutido. As imagens do
  Clarity ficam de fora de propósito: são o pixel que liga a visita ao identificador de anúncios da Microsoft. Um endereço externo novo (outro CDN, outra API, outro
  vídeo) precisa entrar nessa linha em **todas** as páginas.
- **`_headers` (Netlify):** em todas as páginas, `X-Frame-Options: DENY` e `frame-ancestors 'none'`
  (nenhum site embute a Ágora num iframe), `X-Content-Type-Options: nosniff` e
  `Referrer-Policy: strict-origin-when-cross-origin`; `noindex` em `/supabase/*`, `/scripts/*`, `/docs/*`
  e `README.md`; uma semana de cache em `/img/*`; `sw.js` sem cache; tipo correto para o
  `site.webmanifest`.
- **`_redirects` (Netlify):** os links curtos de divulgação (`/ig`, `/stories`, `/reels`, `/yt`,
  `/discord`), que levam a `comecar.html` com a origem marcada.
- **Formulário de assinatura:** `js/assinar-guarda.js` impede o envio nativo do formulário, para que CPF e
  WhatsApp nunca parem na URL.
- **Texto de usuário nunca vai para `innerHTML`.** `js/markdown.js` monta o Markdown dos Cadernos como
  DOM; as mensagens das conversas e as anotações usam `textContent`.
- **Redirecionamento depois do login** (`js/entrar.js`) só aceita caminhos do próprio site.

## Pastas

```
/                    páginas HTML, CSS por área, config.js, _headers, _redirects, sw.js, sitemap,
│                    robots, manifest
├─ js/               um módulo por página (as grandes divididas em portal-*, perfil-*, painel-*) +
│                    módulos compartilhados; deno.json e globais.d.ts para o lint e os tipos
├─ img/              gravuras (WebP com JPEG de reserva, miniaturas *-240.webp), sigilo, ícones
├─ scripts/          mock.js e mock-oficio.js (modo de exemplo), empacotar-funcao.sh,
│  │                 gerar-emails.ps1 (modelos de e-mail do Auth), gerar-chaves-push.ps1 (chaves VAPID)
│  └─ oficio/        gerador do SQL das práticas e das leituras (gerar.ts, *.ts, CSV)
├─ supabase/
│  ├─ migrations/    o histórico do banco (como aplicar: operacao.md)
│  ├─ rascunhos/     SQL que ainda não vai para produção (hoje vazio)
│  ├─ testes/        testes de privilégios e de RLS (psql; terminam em rollback)
│  ├─ functions/     Edge Functions + _shared (asaas, members, util, validacao, webpush e testes)
│  └─ templates/     modelos de e-mail do Auth gerados por gerar-emails.ps1
├─ conteudo/         (fora do git) texto integral dos Cadernos
└─ .github/workflows/  verificar.yml (CI), publicar-funcoes.yml, migracoes.yml
```

## Páginas e módulos

| Página | Módulo | Quem usa |
|---|---|---|
| `index.html` | `inicio.js` (+ `agenda.js`, `origem.js`) | Público: apresentação, Primeiro Selo (vídeo e carrossel dos altares), quem conduz, calendário, planos |
| `comecar.html` | `comecar.js` | Público: chegada dos links curtos, com o próximo encontro |
| `horas-planetarias.html` | `horas-planetarias.js` (+ `horas.js`, `horas-quadro.js`) | Público: horas planetárias de hoje por cidade |
| `leitura-do-dia.html` | `leitura-do-dia.js` | Público: a leitura de hoje |
| `sigilo.html` | `sigilo.js` | Público: gerador de sigilo nos quadrados mágicos |
| `glossario.html` | `publico.js` | Público: glossário da escola e da tradição |
| `mercado.html`, `comprar.html`, `pedido.html`, `meus-pedidos.html`, `minha-banca.html` (também em `/vender`), `regras-do-mercado.html`, `termos-do-vendedor.html` | `mercado.js` e os outros do Mercado | Público e quem vende: o Mercado ([mercado.md](mercado.md)). `/mercado...` e `/banca/...` passam pela função de borda `netlify/edge-functions/mercado.ts` |
| `entrar.html` | `entrar.js` | Entrar, criar conta (também com Google, quando ligado), esqueci a senha, fila de cadastro (`#fila`) |
| `assinar.html` | `assinar-guarda.js`, `assinar.js` | Formulário de assinatura (também `?convite=` e `?fila=`) |
| `pagamento.html` | `pagamento.js` | Estado do pagamento (em análise, QR do Pix Automático, ativa) |
| `portal.html` | `portal.js`, `portal-*.js` (estado, pessoas, trilha, estudo, monografia) | O portal do membro, em capítulos numerados |
| `perfil.html` | `perfil.js`, `perfil-*.js` (comum, você, estudo, conta, ofício), `diario.js`, `constancia.js`, `ia.js` | Perfil em três vistas: Você, Estudo, Conta |
| `meditacao.html` | `meditacao.js`, `guiada.js` | Meditação com o sigilo; com `?oficio=1`, a prática guiada da etapa |
| `caderno.html` | `caderno.js`, `markdown.js` | Leitura de um Caderno (`?id=`) |
| `florilegio.html` | `florilegio.js` | O Florilégio para imprimir ou salvar em PDF |
| `livro.html` | `livro.js` | O livro do grau (diário, sonhos, meditações e Florilégio de um grau) para imprimir ou salvar em PDF; no plano anual com livro, o pedido de impressão |
| `diploma.html` | `diploma.js` | O diploma de um grau alcançado (`?grau=N`), para imprimir ou baixar como imagem |
| `leituras.html` | `leituras.js`, `perguntar.js` | Arquivo das leituras do dia (assinantes), com busca e "Pergunte ao texto" |
| `busca.html` | `busca.js` | Busca nas leituras, Cadernos, aulas, anotações e diário |
| `magia.html` | `magia.js`, `oniromante.js`, `horas-quadro.js`, `agendar.js`, `sorte.js`, `nascimento.js`, `circulos.js` | Magia na Prática (vitrine dos assinantes), horas planetárias, prática marcada, sorte do dia, céu do nascimento e círculos de leitura |
| `conversa.html` | `conversa.js` | Mural, sala do grau e particulares (Realtime) |
| `avaliar.html` | `avaliar.js` | Avaliadores: leitura anônima das monografias |
| `admin.html` | `painel.js` e um `painel-*.js` por aba, carregado quando a aba abre (o comum em `painel-comum.js`) | Painel da equipe (Livros impressos e Círculos ficam juntos em `painel-assinantes.js`) |
| `privacidade.html`, `termos.html`, `404.html` | (nenhum) | Texto |

Módulos compartilhados:

| Módulo | Papel |
|---|---|
| `sb.js` | Cliente do Supabase para as páginas do membro, sessão, `todayBR`, utilidades. Troca o cliente pelo de exemplo com `?mock=1` |
| `ui.js` | O sistema visual: `el`, `icon`, `<agora-selo nivel>`, `GRAUS` (nome, planeta, metal, cor, quadrado mágico), esqueletos, estados vazios, toasts, `revelar()` (aparecer ao rolar), `romano()`, gravuras |
| `oficio.js` | O cartão "Ofício de hoje", a tela de leitura, o céu do grau, as insígnias e a estrela |
| `agenda.js` | Calendário público dos encontros (sem login) e a descrição de cada um |
| `reunioes.js` | A reunião de quinta no Início (roda das 12 quintas, pauta, presença, lembrete) e o aviso único do fim das duplas |
| `oniromante.js` | O cartão "Leitura de sonhos" |
| `perguntar.js` | A caixa "Pergunte ao texto" (arquivo das leituras e Cadernos) |
| `markdown.js` | Markdown simples para DOM |
| `origem.js` | O primeiro contato (marcas `utm_*`, domínio de origem), guardado no navegador por 90 dias e enviado com o cadastro |
| `instalar.js` | "Instalar o app": o cartão do Início no celular, o botão (um toque onde o navegador deixa) e o passo a passo para Android, iPhone e iPad |
| `push.js` | Inscrever e cancelar este aparelho nas notificações (`push_inscrever`); `sw.js` mostra a notificação |
| `horas.js` | Cálculo das horas planetárias (nascer e pôr do sol, ordem caldaica), `PLANETAS` e as cidades |
| `horas-quadro.js` | O quadro das horas (cidade, localização, hora atual e seguinte, semana), usado em Magia e na página pública |
| `publico.js` | Comum às páginas abertas: registra a origem e o ano do rodapé |

CSS: `base.css` (tokens, tipografia, componentes e o sistema visual no fim), `portal.css`,
`perfil.css`, `oficio.css` (inclui a impressão do Florilégio e do livro do grau), `caderno.css`,
`painel.css`, `horas.css` (o quadro das horas), `publico.css` (as páginas abertas), `busca.css`.

## Modo de exemplo (`?mock=1`)

Qualquer página do membro ou o painel aberto com `?mock=1` usa `scripts/mock.js` (com `scripts/mock-oficio.js`
para o ofício e `scripts/mock-assinantes.js` para as funções dos assinantes)
no lugar do banco: membro no Grau I, subgrau 2, com padrinho, monografia em
rascunho e duas monografias para ler, sem login e sem tocar em nada real. É o jeito de revisar layout e
fluxos. Exemplos: `portal.html?mock=1` (`&passagem=1.2` mostra a cena da passagem de grau; `&reuniao=agora` ou `ontem`, a reunião de quinta; `&aviso=1`, o aviso do fim das duplas), `perfil.html?mock=1#diario`, `entrar.html?mock=1&fila=1#cadastro`,
`admin.html?mock=1`, `livro.html?mock=1`.

| Parâmetro | Mostra |
|---|---|
| `&grau=0` | A conta no Grau 0 (`&pratica=0`: sem a prática liberada) |
| `&assina=0` | A conta de quem ainda não assina |
| `&selo=1` | A pergunta da noite do selo no portal |
| `&apoiador=1` | O plano apoiador em `assinar.html`, como com `planoApoiador: true` |
| `&fila=1` | O cadastro indo para a fila (em `entrar.html`) |
| `&anual=1`, `&livro=1` | A conta no plano anual (círculos com lugar garantido, Magia antecipada) ou no anual com livro (pedido de impressão em `livro.html`) |
| `&pausa=1`, `&pausado=1` | Uma pausa marcada, ou já em curso, na assinatura (perfil) |
| `&circulo=1` | A conta já dentro de um círculo de leitura |
| `&planolivro=1` | O plano anual com livro em `assinar.html`, como com `planoLivro: true` |
| `&vazio=1`, `&nova=1`, `&rascunho=1` | No Mercado: sem nenhuma banca, quem ainda não tem banca e a banca antes de enviar |

## Deploy

| O quê | Como |
|---|---|
| Site | `git push` em `main`: o Netlify publica em ~1 min |
| Banco | Workflow Migrations (Actions), que aplica só o que falta no histórico; ou o SQL Editor, registrando a versão |
| Edge Function | Workflow Publicar funções, a cada push na `main` que mexa em `supabase/functions/`; sem o segredo, `scripts/empacotar-funcao.sh <nome>` → colar `supabase/.dist/<nome>.ts` em Edge Functions → Code → Deploy |
| Modelos de e-mail do Auth | `powershell -File scripts/gerar-emails.ps1` → colar cada HTML em Authentication → Emails |

O passo a passo está em [operacao.md](operacao.md).
