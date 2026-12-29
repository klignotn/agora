# CODEBASE_MAP — Ágora

> Contexto para LLMs: onde está cada coisa, as convenções e onde mexer. Conferido no commit `43001cd` (05/12/2026).
> Índice: [README.md](README.md). Como as peças conversam: [ARCHITECTURE.md](ARCHITECTURE.md).

## 1. Árvore

```
/                         raiz publicada pelo Netlify (tudo aqui é servido; ver _headers)
├─ *.html (27)            uma página = um módulo de entrada em js/ (tabela §2)
├─ *.css (10)             base.css (tokens, tipografia, componentes) + uma folha por área (§4)
├─ config.js              window.AGORA_CONFIG: URLs do Supabase, chave anon (pública), flags
├─ icons.svg              sprite de ícones (icon(nome) em js/ui.js)
├─ img/                   gravuras dos graus, fotos dos altares, ícones do PWA
├─ js/ (88)               módulos ES do navegador (§3); deno.json e globais.d.ts (lint e tipos)
├─ scripts/               mocks, empacotador de Edge Function, geradores (§7)
├─ supabase/
│  ├─ migrations/ (61)    SQL em ordem; aplicado pelo workflow Migrations (§6)
│  ├─ rascunhos/          SQL que ainda não vai para produção (hoje vazio)
│  ├─ testes/             privilegios.sql e rls.sql (psql; terminam em rollback)
│  ├─ functions/ (6)      Edge Functions Deno + _shared/ (§5)
│  ├─ config.toml         verify_jwt por função; versão do Postgres local ([db])
│  └─ .env.example        nomes das variáveis das functions (sem valores)
├─ docs/                  documentação humana (pública em novaagora.org/docs, noindex)
│  └─ ai-context/         este contexto para LLMs
├─ sw.js                  service worker só de notificações (sem cache)
├─ site.webmanifest, robots.txt, sitemap.xml (índice) → mapa-paginas.xml (fixas) e /mercado-mapa.xml (do banco)
├─ _headers, _redirects   Netlify (cabeçalhos; links curtos /ig /yt ...)
├─ CLAUDE.md              regras para agentes + leitura obrigatória
└─ .github/workflows/     verificar.yml (CI: funções, js/, banco, arquivos proibidos), publicar-funcoes.yml, migracoes.yml
```

Ficam fora do git (`.gitignore`) e nunca entram no repositório:

- `conteudo/`: conteúdo pago;
- `*.local.txt`;
- `supabase/.env`;
- `supabase/.dist/`: os pacotes gerados;
- `capturas-oficio/`;
- `.claude/`.

## 2. Páginas

**Acesso:** "aberta" = sem login. "membro" = chama `requireSession()`. "equipe" = login próprio + `staff_roles`.

| Página | Acesso | Módulo(s) | CSS (além de base) | O que é |
|---|---|---|---|---|
| `index.html` | aberta | `inicio.js` | (só base) | Landing (carrossel dos altares, encontros) |
| `comecar.html` | aberta | `comecar.js` | (só base) | Chegada dos links curtos; mostra a leitura de hoje |
| `entrar.html` | aberta | `entrar.js` | (só base) | Login, criar conta (fila), esqueci/redefinir senha, Google |
| `assinar.html` | aberta (login ou token da fila) | `assinar-guarda.js`, `assinar.js` | (só base) | Formulário de assinatura → Edge `checkout` |
| `glossario.html` | aberta | `publico.js` | publico | Glossário |
| `horas-planetarias.html` | aberta | `horas-planetarias.js` | publico, horas | Horas planetárias da cidade |
| `leitura-do-dia.html` | aberta | `leitura-do-dia.js` | publico | Leitura do dia (só durante o dia) |
| `sigilo.html` | aberta | `sigilo.js` | publico | Gerador de sigilo |
| `privacidade.html`, `termos.html` | aberta | (nenhum) | (só base) | Textos legais |
| `cursos.html`, `curso.html` | aberta | `cursos.js`, `curso.js` (+ `compra.js`) | publico | Vitrine (em construção), convite a criadores, página e compra de cada curso |
| `presente.html` | aberta (comprar e resgatar pedem login) | `presente.js` (+ `compra.js`) | publico | Assinatura de presente |
| `mercado.html`, `comprar.html`, `pedido.html`, `meus-pedidos.html`, `regras-do-mercado.html`, `termos-do-vendedor.html` | aberta | `mercado.js`, `comprar.js`, `pedido.js`, `meus-pedidos.js`, `mercado-texto.js` (+ `mercado-base.js`, `mercado-vistas.js`) | mercado | O Mercado. Rotas `/mercado...` e `/banca/...` montadas em `netlify/edge-functions/mercado.ts` |
| `fontes-do-grau-i.html`, `sair.html` | aberta | `fontes.js`, `sair.js` | publico | Captura das fontes do Grau I e descadastro em um clique |
| `beneficios.html`, `criador.html` | login | `beneficios.js`, `criador.js` | publico | O que o plano inclui (tutorias, rodas, devolutivas, cursos); espaço de quem cria cursos |
| `minha-banca.html` (`/vender` sem login, para abrir a banca) | login | `minha-banca.js`, `banca-passos.js`, `banca-formularios.js`, `etapas.js`, `feriados.js` | mercado | O painel de quem vende |

Essas sete páginas saem de `scripts/gerar-paginas-cursos.ts` (cabeçalho, CSP e rodapé iguais às outras); `js/funil.js` registra os eventos do funil. `js/medir.js` liga o Microsoft Clarity, nas páginas abertas e, com tudo escondido, em cinco do portal, sem cookies (`clarityId` em `config.js`). `js/google.js` prepara o Google Analytics e vem logo depois do `<head>` em todas as páginas, antes da tag.
| `404.html` | aberta | (nenhum) | (nenhum) | Erro |
| `portal.html` | membro | `portal.js` + `portal-*.js` | portal, oficio | Início do membro: onde estou, "Neste mês", encontros, estudo do grau |
| `perfil.html` | membro | `perfil.js` + `perfil-*.js` | portal, social, perfil, oficio | Cartão, requisitos, monografias, Cadernos, diário, convites, dados, exportação/exclusão |
| `conversa.html` | membro | `conversa.js` | portal, social | Mural, sala do grau, conversas particulares e a antiga dupla (só leitura) |
| `pessoa.html` | membro | `pessoa.js` | portal, social | Perfil de outra pessoa |
| `meditacao.html` | membro | `meditacao.js` | portal, perfil, oficio | Meditação com o sigilo; `?oficio=1` = sessão guiada |
| `leituras.html` | membro | `leituras.js` | portal, oficio | Arquivo das leituras do dia |
| `caderno.html` | membro | `caderno.js` | portal, caderno | Leitura de um Caderno (`?id=`) |
| `manual.html` | membro | `manual.js` (+ `vendor/pdfjs/`) | portal, manual | Manual do Grau I: o livro inteiro para assinantes, prévia de 16 páginas para os outros |
| `busca.html` | membro | `busca.js` | portal, busca | Busca no portal |
| `magia.html` | membro (seções de assinante) | `magia.js` | portal, social, horas | Magia na Prática |
| `livro.html` | membro | `livro.js` | oficio | Livro do grau → PDF |
| `florilegio.html` | membro | `florilegio.js` | oficio | Florilégio para imprimir |
| `diploma.html` | membro | `diploma.js` | oficio | Diploma do grau (`?grau=N`) |
| `avaliar.html` | membro (revisor) | `avaliar.js` | portal, perfil | Avaliação anônima de monografias |
| `pagamento.html` | membro | `pagamento.js` | (só base) | Abre a fatura do Asaas |
| `admin.html` | equipe | `painel.js` + `painel-*.js` | portal, painel, oficio | Painel da equipe (14 abas por papel) |

## 3. Módulos JS (`js/`)

| Módulo | Linhas | Responsabilidade | Importa |
|---|---|---|---|
| `sb.js` | 259 | Cliente Supabase (ou mock) e `requireSession()`. Datas no fuso de São Paulo (`formatDate`, `todayBR`), `authMessage`, `signedUrl`/`openFile`, `sealCard`, `avatar`, navegação | ui, `scripts/mock.js` (dinâmico) |
| `ui.js` | 375 | Sistema visual: `el`, `icon`, `toast`, `GRAUS`/`grau()`, `romano`, gravuras, `esqueleto`, `vazio`, `MOCK`, `rascunho`, `aoSair`, `sino`, `transliterar` | (nenhum) |
| `portal.js` | 828 | Portal do membro: a carga, `render()`, "Hoje", "Onde você está" e o índice de capítulos | agenda, reunioes, oficio, origem, perfil-oficio, player, portal-*, sb, ui |
| `portal-estado.js` | 34 | O que o portal carregou (`me`, `current`, `reqs`, encontros, notas); só `portal.js` escreve, com `definirEstado()` | sb |
| `portal-pessoas.js` | 323 | Capítulo "Pessoas e encontros": padrinho, antiga dupla, próximo encontro, grupo, provas para ler | agenda, sb, ui |
| `portal-ranking.js` | 50 | Ranking dos mais constantes no fim do Início (RPC `ranking_membros`; sem a equipe; "Não quero aparecer") | sb |
| `portal-estudo.js` | 254 | Capítulo "Estudo do grau": busca, gravura, o mês e o estudo completo, grau a grau | agenda, notas, player, portal-estado, sb, ui |
| `portal-trilha.js` | 147 | Capítulo "Caminho até o selo": escada, caminho lua a lua, metas | agenda, portal-estado, sb, ui |
| `portal-ceu.js` | 488 | A aparência do Início em WebGL 2, atrás da página: segue os elementos com `data-ceu`; `ceu.estado()` recebe os dados; `queimarLinha()` é o efeito da linha guardada; `mergulhar()`, a passagem pelo selo. Sem WebGL, fica o fundo liso | (nenhum) |
| `portal-passagem.js` | 236 | A cena da passagem de grau, em tela cheia (WebGL 2): `viverPassagem()` mostra, espera a pessoa entrar e leva o sigilo até o selo do Início | ui, portal-ceu, passagem |
| `passagem.js` | 94 | Regras e tempo da cena: quem vê e quando (`passagemPendente`), as palavras e o quadro de cada instante; sem tela, testado em `_shared/passagem_test.ts` | (nenhum) |
| `portal-rito.js` | 60 | Gestos do Início: luz do cursor nos painéis, anel no toque e capítulos que desenrolam | (nenhum) |
| `portal-monografia.js` | 68 | Capítulo "Monografia do grau" | portal-estado, sb |
| `perfil.js` | 171 | Perfil: as vistas, a navegação, a página do Diário e `render()` | diario, perfil-*, sb, ui |
| `perfil-comum.js` | 78 | `load()`, o estado do perfil, `refresh()`, `section`/`feedback`/`fact` | sb |
| `perfil-voce.js` | 319 | Vista Você: cartão de membro (foto e cartão para baixar), próximo grau, conquistas, convites | horas, perfil-comum, sb, social, ui |
| `perfil-estudo.js` | 294 | Vista Estudo: monografias (editor e anotações) e Cadernos | ia, perfil-comum, sb, ui |
| `perfil-conta.js` | 451 | Vista Conta: visibilidade, dados, assinatura e pausa, segurança, histórico, exportação e exclusão de conta | perfil-comum, push, sb, social, ui |
| `painel.js` | 91 | Painel: login, `TABS` (14 abas × papéis) e a casca; cada aba é importada quando abre | painel-comum, painel-* (dinâmico), sb, ui |
| `painel-comum.js` | 70 | Papéis de quem entrou (`definirPapeis`, `can`), `rpc`, `run`, `table`, `dialog` | sb, ui |
| `painel-membros.js` | 215 | Abas Membros (ficha, senha provisória) e Assiduidade | painel-comum, sb |
| `painel-conteudo.js` | 161 | Aba Conteúdo | painel-comum, sb |
| `painel-financeiro.js` | 145 | Abas Assinaturas e Financeiro (funil, métricas) | painel-comum, sb |
| `painel-turmas.js` | 80 | Aba Turmas e a satisfação | painel-comum, sb, ui |
| `painel-equipe.js` | 50 | Aba Equipe: papéis e histórico de alterações | painel-comum, sb |
| `painel-provas.js` | 37 | Aba Provas | painel-comum, sb, ui |
| `diario.js` | 471 | Diário em abas (Grau, Leituras, Sonhos, Meditações...) | horas, ia, notas, oficio, sb, ui |
| `conversa.js` | 382 | Mural, sala do grau, particulares e a antiga dupla (Realtime) | mural, oficio, sb, social, ui |
| `painel-oficio.js` | 362 | Aba Ofício: calendário editorial das leituras do dia | oficio, sb |
| `mural.js` | 292 | Mural: feed, foto, comentários, curtidas, denúncia | sb, social |
| `painel-atividade.js` | 281 | Aba Atividade: acessos e uso | sb, ui |
| `entrar.js` | 277 | Login, fila de cadastro, senha, Google, volta à origem | email-sugestao, origem, sb, volta |
| `tarot.js` | 249 | Tarô: 22 aulas dos Arcanos Maiores, estudo, áudio | markdown, player, sb, social, ui |
| `assinar.js` | 277 | Passos da assinatura; preços pedidos ao `checkout` (GET), com os `data-preco` de `assinar.html` de reserva; chamada ao `checkout` | origem, sb, ui |
| `oficio.js` | 229 | Ofício diário: cartão "Ofício de hoje", leitura, céu do grau, insígnias | horas, sb, social |
| `livro.js` | 210 | Livro do grau; envia o PDF ao bucket `livros` | diario, oficio, sb, ui |
| `social.js` | 208 | Cartão de pessoa, diálogos, avisos (peças sociais comuns) | sb, ui |
| `magia.js` | 201 | Vitrine de Magia na Prática | agendar, circulos, horas-quadro, markdown, nascimento, oniromante, sb, sorte, tarot, ui |
| `sigilo.js` | 187 | Gerador de sigilo sobre o quadrado mágico | horas |
| `avaliar.js` | 170 | Fila anônima de monografias para avaliar | sb, ui |
| `guiada.js` | 163 | Sessão guiada do ofício, passo a passo | sb, ui |
| `constancia.js` | 161 | Vela da egrégora e calendário de presença | sb, ui |
| `horas-quadro.js` | 160 | Quadro das horas planetárias (cidade, agora, tabela) | horas, ui |
| `perfil-oficio.js` | 156 | Céu do grau, insígnias, selos de etapa, Florilégio | constancia, oficio, sb, ui |
| `reunioes.js` | 229 | Reunião de quinta no Início: roda das 12 quintas, pauta, presença, lembrete; aviso único do fim das duplas | sb, ui |
| `painel-emails.js` | 147 | Aba E-mails (suporte "não recebi") | sb, ui |
| `meditacao.js` | 143 | Meditação com o sigilo | guiada, sb, ui |
| `agendar.js` | 123 | Marcar prática na próxima hora de um planeta | agenda, horas, horas-quadro, sb |
| `manual.js` | 170 | Leitor do Manual do Grau I (PDF.js 4.10.38 em `vendor/pdfjs/`); arquivos `manual/grau-1.pdf` e `manual/grau-1-previa.pdf` no bucket `textos`, liberados pelas policies de `20261218000000_manual_grau1` | sb |
| `jornada.js` | 290 | Primeiros passos de contas novas (até 14 dias): apresentação, sete passos (um por dia) e a janela "Primeira vez aqui" de cada parte; andamento em `localStorage` e `user_metadata.jornada`; `?mock=1&novo` mostra | sb, termos, ui |
| `termos.js` | 240 | Palavras da casa explicadas ao toque: `TERMOS` (textos do Manual do Grau I), `marcarTermos()`, `abrirTermo()`; as âncoras são as de `glossario.html` | ui |
| `porta.js` | 56 | Contagem regressiva da Porta de Prata (página inicial e portal); datas em `PORTAS`, no alto do arquivo: depois de um rito passa para a próxima, e sem próxima some | ui |
| `busca.js` | 121 | Busca (leituras, Cadernos, aulas, anotações) | sb |
| `ia.js` | 118 | Botão, consentimento e chamada de `analisar-diario` | sb, ui |
| `nascimento.js` | 115 | Dia e hora planetária do nascimento | horas, sb |
| `agenda.js` | 119 | Calendário público dos encontros; `icsEscape` dos arquivos .ics | (nenhum) |
| `leituras.js` | 107 | Arquivo das leituras do dia | oficio, perguntar, sb, ui |
| `pessoa.js` | 107 | Perfil de outra pessoa | mural, oficio, sb, social, ui |
| `painel-assinantes.js` | 105 | Abas Livros impressos e Círculos | sb |
| `horas.js` | 105 | Astronomia: nascer/pôr do sol, horas planetárias (puro) | (nenhum) |
| `diploma.js` | 91 | Diploma do grau | sb, ui |
| `pagamento.js` | 85 | Abre só faturas do Asaas | sb |
| `inicio.js` | 84 | Landing: cabeçalho, carrossel | agenda, origem, ui |
| `push.js` | 84 | Inscrição Web Push (VAPID) | sb |
| `email-sugestao.js` | 79 | Corrige domínio de e-mail digitado errado | (nenhum) |
| `volta.js` | 25 | Guarda por 7 dias que a conta nova veio abrir a banca | (nenhum) |
| `perguntar.js` | 76 | "Pergunte ao texto" (IA) | ia, sb, ui |
| `markdown.js` | 71 | Markdown dos Cadernos → DOM (sem `innerHTML`) | ui |
| `caderno.js` | 70 | Página do Caderno (`caderno(id)`) | markdown, perguntar, player, sb, ui |
| `oniromante.js` | 68 | Leitura de sonhos (IA) | ia, sb |
| `origem.js` | 66 | UTM/origem do visitante (`agora_origem`, `registrar_origem`) | (nenhum) |
| `player.js` | 61 | Leitura em voz alta / áudio | sb |
| `circulos.js` | 55 | Círculos de leitura | sb |
| `leitura-do-dia.js` | 50 | Página aberta da leitura do dia | horas, leitura-publica, ui |
| `sorte.js` | 49 | Sorte do dia | oficio, sb |
| `notas.js` | 48 | Editor de anotações nas leituras | sb, ui |
| `painel-mural.js` | 43 | Aba Mural: denúncias abertas | sb |
| `leitura-publica.js` | 42 | `leitura_publica()` sem login | (nenhum) |
| `comecar.js` | 37 | Página dos links curtos | agenda, leitura-publica, origem, ui |
| `florilegio.js` | 37 | Florilégio para imprimir | oficio, sb, ui |
| `horas-planetarias.js` | 25 | Página aberta das horas | horas-quadro |
| `assinar-guarda.js` | 18 | Impede o envio nativo do formulário (CPF/WhatsApp nunca vão na URL) | (nenhum) |
| `publico.js` | 6 | Páginas abertas: origem + ano do rodapé | origem |

## 4. CSS (raiz)

| Arquivo | Linhas | Escopo |
|---|---|---|
| `base.css` | 552 | Tokens (cores, fontes), tipografia, botões, formulários, cabeçalho, componentes de `ui.js`; em todas as páginas |
| `portal.css` | 931 | Layout e cartões das páginas do membro |
| `portal-rito.css` | 297 | Botões, molduras e capítulos do Início, e a cena da passagem de grau (só `portal.html`, dentro de `#app`) |
| `perfil.css` | 600 | Perfil, monografias, meditação, avaliação |
| `oficio.css` | 266 | Ofício, livro, diploma, florilégio, leituras |
| `social.css` | 209 | Mural, conversas, cartões de pessoa |
| `painel.css` | 118 | Painel da equipe |
| `caderno.css` | 63 | Leitura dos Cadernos |
| `publico.css` | 30 | Páginas abertas |
| `horas.css` | 26 | Quadro das horas |
| `busca.css` | 24 | Busca |
| `mercado.css` | ~300 | O Mercado inteiro (não usa as folhas do portal) |

## 5. Edge Functions (`supabase/functions/`)

| Função | Auth | Chamada por | Faz | Variáveis |
|---|---|---|---|---|
| `checkout` | `verify_jwt=false`; valida JWT (e-mail confirmado) ou token da fila | `assinar.js` | Valida formulário, preço de `PLANS`, cupom, `members`, cobrança no Asaas | `SITE_ORIGIN`, `ASAAS_*`, `PIX_AUTOMATIC_ENABLED` |
| `asaas-webhook` | `verify_jwt=false`; cabeçalho `asaas-access-token` | Asaas | Idempotência, `activate`/`pause`, WhatsApp | `ASAAS_WEBHOOK_TOKEN`, `WHATSAPP_*` |
| `pausar` | JWT | `perfil-conta.js` | Consultar, pausar, retomar assinatura | `ASAAS_*` |
| `mercado` | `verify_jwt=false`; código do pedido ou sessão | páginas do Mercado e `painel-mercado.js` | Comprar, Pix, devolver, repassar, baixar e anexar | `ASAAS_*`, `SITE_ORIGIN` |
| `youdraw` | `verify_jwt=false`; fundador ou `PUSH_CRON_SECRET` | `painel-youdraw.js` e pg_cron (`disparar_youdraw`) | Produtos, pedidos e pagamento da produção na YouDraw | `YOUDRAW_API_KEY`, `PUSH_CRON_SECRET` |
| `analisar-diario` | JWT | `ia.js`, `perguntar.js` | `ai_gate` → Anthropic → `journal_analyses` | `ANTHROPIC_API_KEY` |
| `enviar-push` | `verify_jwt=false`; `PUSH_CRON_SECRET` | pg_cron (`disparar_push`) | Envia lote de push, limpa inscrições mortas | `VAPID_*`, `PUSH_CRON_SECRET` |

`_shared/`:

| Arquivo | Conteúdo |
|---|---|
| `util.ts` | `PLANS` (preços), CORS por `SITE_ORIGIN`, `json()`, datas, `safeEqual` |
| `validacao.ts` | `parse()` e `parseEndereco()` do formulário de assinatura |
| `asaas.ts` | Cliente HTTP do Asaas |
| `members.ts` | `activate`/`pause` e WhatsApp com opt-in |
| `webpush.ts` | VAPID com WebCrypto e lista de serviços de push aceitos |
| `*_test.ts` | 16 testes Deno (util, validação, webpush) |

`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` já existem no ambiente das functions.

## 6. Migrations (`supabase/migrations/`, 61 arquivos, ~11,7 mil linhas)

- **Nome:** `AAAAMMDDhhmmss_descricao.sql`. O carimbo é número de sequência; vários estão "no futuro" de propósito. Uma migration nova usa o próximo número depois do último.
- **Aplicação:** workflow Migrations (Actions; dry run antes de aplicar). O histórico `supabase_migrations.schema_migrations` tem todas as migrations; quem colar uma no SQL Editor registra a versão ali. O que ainda não deve ir para produção fica em `supabase/rascunhos/`.
- **Testes:** `supabase/testes/privilegios.sql` (funções chamáveis por `anon` e `authenticated`, escrita direta, RLS ligado; falha com função exposta nova) e `rls.sql` (três pessoas de teste e as regras de acesso). Rodam no job `banco` do CI e no SQL Editor (terminam em `rollback`).
- **Estilo:** `create or replace function`, `create table if not exists`, `drop policy if exists` + `create policy`. Cada arquivo termina com os `revoke`/`grant`.

Mapa por tema (para achar onde algo nasceu):

| Tema | Migrations |
|---|---|
| Assinatura e pagamento | `20261128000000_assinaturas`, `20261129010000_fase1_pagamento`, `20261203000600_fase3_bolsas_selo_apoiador`, `20261204000000_pausa_estado`, `20261204000100_assinantes`, `20261205000000_ajustes_assinantes`, `20261209000000_assinaturas_so_fundador` |
| Escada, estudo (LMS) e conteúdo | `20261128100000_lms`, `…100100_conteudo`, `…100200_perfil`, `20261129000000_objetivos_graus`, `20261129120000_cadernos`, `…130000_caderno_i1`, `…160000_doutrina_por_grau`, `…070000_links_drive` |
| Permissões e RLS | `20261128100300_permissoes`, `…100400_correcoes_rls`, `20261129060000_equipe_acesso` |
| Relações (padrinho, reunião de quinta), avaliação, painel | `20261129020000_fase2_relacoes`, `…030000_fase3_avaliacao`, `…040000_fase4_painel`, `…080000_fase6_vinculos`, `…100000_horario_dupla`, `20261202000400_duplas_auto_chat`, `20261210000000_atividade_duplas`, `20261212000000_trocar_dupla`, `20261214000000_duplas_grau0`, `20270101000000_reunioes_de_quinta` (fim das duplas) |
| Engajamento, ofício, práticas | `20261129050000_fase5_engajamento`, `…110000_diario_presenca`, `20261130000000_oficio_diario`, `20261201000100_praticas_grau1`, `20261202000300_pratica_grau0` |
| Leituras do dia (calendário editorial) | `20261201000000_leituras_lunacao_1` (gerada por `scripts/oficio/gerar.ts`), `20261202000800_leituras_pre_lunacao`, `20261203000500_leitura_publica`, `20261213000000_leitura_audio` |
| E-mails, fila, primeiro acesso, jornada | `20261129140000_remetente_resend`, `…150000_primeiro_acesso`, `…170000_fila_cadastro`, `20261202000000_primeiro_acesso_teto`, `…000100_tetos_resend_pro`, `…000200_envio_espacado`, `20261203000100_jornada_emails`, `…000700_jornada_graus`, `20261211000000_emails` |
| Magia na Prática, tarô, círculos | `20261202000500_magia_na_pratica`, `20261204000100_assinantes` (círculos, práticas agendadas), `20261206000000_tarot_social`, `20261207000000_tarot_audio` |
| Social, mural, push, vídeo | `20261202000600_conversa_anexos`, `20261203000300_push`, `20261206000000_tarot_social` (mural, companheiros, bloqueios, avisos), `20261208000000_video_dupla` |
| Outros | `20261129090000_visual`, `…180000_grupo_assinantes`, `20261202000700_whatsapp_opcional`, `20261203000000_funil_origem`, `…000200_idade_google`, `…000400_busca`, `20261215000000_redefinir_senha` |
| Mercado | `20261223000000_mercado` a `20261223000300_cursos_mesma_regra`, `20261224000000_mercado_rituais`, `20261225000000_mercado_avisos`, `20261226000000_mercado_frete`, `20270102000000_banca_da_casa`, `20270103000000_youdraw` |

## 7. Scripts (`scripts/`)

| Arquivo | Uso |
|---|---|
| `empacotar-funcao.sh <nome>` | Junta a função e o `_shared` em `supabase/.dist/<nome>.ts`, para colar no painel (quando o workflow Publicar funções não puder rodar) |
| `gerar-chaves-push.ps1` | Gera o par VAPID (uma vez) |
| `gerar-emails.ps1` | Gera os modelos de e-mail do Auth (colar em Authentication → Emails → Templates) |
| `mock.js`, `mock-oficio.js`, `mock-social.js`, `mock-assinantes.js`, `mock-cursos.js`, `mock-mercado.js` | Cliente falso do modo `?mock=1` (mesmas formas das RPCs) |
| `oficio/gerar.ts` | A partir de `leituras-lunacao-1.ts` e `praticas-grau1.ts`, gera a migration das leituras e `oficio/dados.js` (mock). Não editar o gerado à mão |

## 8. Convenções

- **Idioma:**
  - interface, textos, comentários e mensagens de commit em pt-BR;
  - nomes no código misturam inglês, nas tabelas e RPCs antigas (`profiles`, `staff_members`), e português, nas novas (`mural_posts`, `enviar_particular`). Siga o idioma da área que você está editando.
- **Nomes:**
  - arquivos em kebab-case (`painel-oficio.js`);
  - funções JS em camelCase;
  - SQL em snake_case;
  - policies com nome em português legível ("meu diário", "equipe lê");
  - RPCs da equipe começam com `staff_`.
- **JS:**
  - ES modules nativos e imports relativos com `.js`;
  - uma página = um módulo de entrada;
  - utilidades de tela vêm de `ui.js`; acesso a dados vem de `sb.js`;
  - sem classes e sem framework: funções que devolvem nós DOM.
- **DOM:**
  - `el(tag, attrs, ...filhos)`: filhos de texto viram nós de texto; atributos `on*` viram listeners;
  - `innerHTML` só com SVG ou HTML estático, nunca com dado de usuário;
  - Markdown passa por `markdown.js`.
- **Erros:**
  - `const { data, error } = await sb.rpc(...)`;
  - se `error`, chame `toast(authMessage(error), "erro")` ou mostre um estado vazio (`vazio()`);
  - carregamentos paralelos usam `Promise.all`, com `.catch` local quando uma parte é opcional.
- **SQL de erro:**
  - `raise exception 'Mensagem para a pessoa' using errcode = '42501' | '22023' | '28000' | ...`;
  - a mensagem é mostrada como veio, então escreva em pt-BR e para o membro.
- **Tipagem:**
  - navegador sem tipos (nem JSDoc obrigatório);
  - Edge Functions em TypeScript checado por `deno check` no CI. No `js/`, `deno lint` em tudo e `deno check` nos arquivos com `// @ts-check` (config em `js/deno.json`, globais em `js/globais.d.ts`).
- **SQL:**
  - toda função leva `security definer set search_path = public`, salvo as puras, que são `invoker`;
  - checar `auth.uid()` no começo;
  - autorizar com `has_role(array[...])`;
  - devolver `jsonb`.
- **Policies:**
  - use `(select auth.uid())`, não `auth.uid()` direto; o linter do Supabase acusa as antigas que ainda re-avaliam por linha;
  - evite duas policies permissivas para o mesmo papel e ação.
- **Datas:** a fonte é `today_br()` / `todayBR()`, no fuso `America/Sao_Paulo`. Os horários do pg_cron estão em UTC.
- **CSS:**
  - variáveis em `base.css`;
  - a cor do grau vem de `setGradeAccent(level)`;
  - uma folha por área, incluída só nas páginas que usam.
- **Copy:** tom iniciático, mas sutil. Nada de jargão gratuito.
- **Leituras e textos doutrinários:** nunca inventar. Só textos fornecidos pela equipe.

## 9. Onde mexer para alterar X

| Para alterar… | Mexa em | Cuidado |
|---|---|---|
| Preço de um plano | `supabase/functions/_shared/util.ts` (`PLANS`: o valor cobrado e o que a página mostra, pelo GET do `checkout`) e o `data-preco` da opção em `assinar.html` (reserva) | `precos_test.ts` falha se divergirem. Depois, republique `checkout` |
| Plano novo | O mesmo do preço, mais `_shared/validacao.ts`, o `check` de `members.plan` (migration), a flag em `config.js` e a aba Assinaturas em `painel-financeiro.js` | `asaas-webhook` e `members.ts` tratam o ciclo de vida |
| Página nova | Copie um HTML existente (mesma tag do Google e mesma `<meta>` CSP, cabeçalho, `base.css`) e crie `js/<página>.js` | Página de membro chama `requireSession()`. Página aberta: incluir em `mapa-paginas.xml`, com canonical (`_shared/site_test.ts` confere) |
| RPC nova | Migration nova com `create or replace function` + `revoke ... from public, anon` + `grant ... to authenticated` | Inclua a forma da resposta em `scripts/mock*.js` |
| Tabela nova | Migration: `create table`, `enable row level security`, policies e **grants explícitos** (o projeto não dá grant automático) | Pense em exportar os dados e apagar a conta (`perfil-conta.js`, `delete_my_account`) |
| Aba do painel | `js/painel.js → TABS` (id, rótulo, papéis, import dinâmico) + `js/painel-<aba>.js` (com `rpc`, `run`, `table` e `dialog` de `painel-comum.js`) + RPCs `staff_*` com `has_role` | Abas sem papel na lista são só do fundador |
| Papéis da equipe | O `check` de `staff_roles.role`, os usos de `has_role` e `TABS` | — |
| Leituras do dia | Painel, aba Ofício (`painel-oficio.js`), ou `scripts/oficio/gerar.ts` + migration | Só textos fornecidos pela equipe |
| E-mails transacionais | Funções SQL `queue_email`, `email_html*`, `send_pending_emails`, `emails_disponiveis` (migrations de e-mail) e `settings.email_from` | Respeite os tetos e use o próximo número de migration |
| E-mails do Auth | `scripts/gerar-emails.ps1` → painel do Supabase | — |
| Jobs agendados | Migration com `cron.schedule` / `cron.alter_job` | Horário em UTC. Atualize a tabela em PROJECT_CONTEXT §9 |
| Push | `js/push.js`, `sw.js`, `enviar-push`, `_shared/webpush.ts`, migration `…push`, `config.js → vapidPublicKey` | Endpoint aceito precisa estar no SQL e no TS |
| Pagamento e webhook | `checkout`, `asaas-webhook`, `pausar`, `_shared/{asaas,members,validacao}.ts`, `js/assinar.js`, `js/pagamento.js` | Rode os testes Deno; o push na `main` republica (sem o segredo, empacote e cole) |
| IA | `analisar-diario/index.ts` (prompts, `MODEL`), `ai_gate` (cotas, consentimento), `js/ia.js`, `perguntar.js`, `oniromante.js` | Prompts com cuidado emocional (CVV 188) |
| Reunião de quinta | `js/reunioes.js`, `painel-conteudo.js` (pauta), `painel-turmas.js` (presença), migration `20270101000000_reunioes_de_quinta` | Pautas até 15/04/2027 |
| CSP e cabeçalhos | `<meta http-equiv="Content-Security-Policy">` nas 34 páginas + `_headers` | As 34 precisam ficar iguais |
| Links curtos | `_redirects` | — |
| Visual (cores, fontes, graus) | `base.css`, `js/ui.js` (`GRAUS`, gravuras), `icons.svg`, `img/` | — |
| Doutrina e nomes dos graus | Tabela `grades` (migrations `…lms`, `…doutrina_por_grau`) e `GRAUS` em `ui.js` | — |
| Flags | `config.js` (cliente) e variáveis das functions (`PIX_AUTOMATIC_ENABLED`) | Flag de cliente não é segurança |
| Modo de exemplo | `scripts/mock*.js`, `scripts/oficio/dados.js` | Acompanhe mudanças de forma das RPCs |
| Mercado (comissão, categorias, telas, repasse) | Ver a tabela "Mudar" de `docs/mercado.md` | `mercado-vistas.js` roda também no servidor: sem `document` nem `window` |

## 10. Armadilhas conhecidas

1. **Grant esquecido.** Uma tabela lida direto pelo cliente precisa de `grant select` além da policy. Sem isso o PostgREST devolve "permission denied", e um `.catch(() => ({ data: null }))` (padrão usado em `diario.js`) esconde o erro.
2. **Função nova nasce executável por `PUBLIC`.** Sempre `revoke ... from public, anon`.
3. **Sem staging.** Servindo o site localmente sem `?mock=1`, a página fala com o **banco de produção**, com o `config.js` do repo.
4. **`sb.js` importa supabase-js do jsDelivr no topo.** Mesmo no modo mock é preciso internet.
5. **CSP.**
   - Sem `<script>` inline e sem `onclick=` no HTML.
   - Estilos inline são permitidos (`style-src 'unsafe-inline'`), assim como as fontes do Google.
   - Uma origem nova (API, imagem, mídia) exige editar a `<meta>` das 34 páginas, que hoje são idênticas.
6. **Valores fixos em vários lugares.**
   - A ref do projeto e a URL do Supabase estão em `config.js`, nas CSP das 34 páginas e em algumas funções SQL (chamadas pg_net ao Auth).
   - O domínio `novaagora.org` aparece em várias funções SQL.
   - Trocar de projeto ou domínio exige uma busca global.
7. **Edge Functions.** Editar em `supabase/functions/`, nunca em `supabase/.dist/`. O workflow Publicar funções publica a cada push na `main`; sem o segredo, `bash scripts/empacotar-funcao.sh <nome>` e colar no painel.
8. **Repositório público.**
   - O CI barra `conteudo/*`, `*.local.txt`, `*.env` e `supabase/.dist/*`.
   - Não commitar dados de membros, senhas de contas de teste nem chaves.
   - `docs/` é servido publicamente.
