# Mercado

A praça de serviços, aulas e produtos esotéricos da Ágora (`/mercado`). É aberta a todos: ver, comprar e acompanhar um
pedido não pede conta. Vender pede conta. Quem vende é a banca; a Ágora confere, recebe o pagamento, guarda o valor até
a entrega, medeia problemas e repassa 80%.

## Páginas

| Página | Módulo | O que é |
|---|---|---|
| `/mercado`, `/mercado/<categoria>`, `/mercado/<anúncio>`, `/banca/<banca>` (`mercado.html`) | `mercado.js`, `mercado-vistas.js`, `mercado-destaques.js` | Início (com o leque de destaques), busca, categoria, anúncio, banca e salvos |
| `comprar.html?a=<anúncio>` | `comprar.js` | Dados de quem compra, Pix ou cartão |
| `pedido.html#t=<código>` | `pedido.js` | O pedido, aberto pelo link do e-mail: Pix, conversa, entrega, remarcar, cancelar, problema, avaliação |
| `meus-pedidos.html` | `meus-pedidos.js` | Pedidos da conta, ou o reenvio dos links por e-mail |
| `/vender` | `minha-banca.js` | A mesma `minha-banca.html`, aberta também para quem não tem conta: a pessoa preenche a banca, o texto fica no aparelho e o site pede a conta no fim. "Como funciona vender aqui" é uma sanfona fechada |
| `minha-banca.html` | `minha-banca.js`, `banca-passos.js`, `banca-formularios.js`, `etapas.js` | O painel de quem vende, em cinco abas (no celular, uma barra embaixo): Início, Pedidos, Anúncios (com perguntas e avaliações), Agenda e Dinheiro (com dados e Pix). A página da banca abre em "Editar a página", com a lista de anúncios depois do texto. Enquanto a banca não vai para a conferência, o Início lista o que falta, com um botão em cada passo, e as outras abas mostram o próximo passo no alto (`banca-passos.js`, testado em `_shared/banca_passos_test.ts`). `feriados.js` lembra os feriados em que a banca aparece livre |
| `regras-do-mercado.html` | (nenhum) | As regras de compra e venda |
| `termos-do-vendedor.html` | (nenhum) | O contrato de quem vende, aceito ao abrir a banca |
| `admin.html#mercado` | `painel-mercado.js` | A equipe confere bancas e anúncios, decide problemas, paga os repasses e vê os números |

`mercado-base.js` tem o comum (cabeçalho, diálogos, chamadas ao banco e à Edge Function). `mercado-vistas.js` monta as
telas sem depender do navegador: a mesma função roda no Netlify (`netlify/edge-functions/mercado.ts`), que entrega a
página pronta com título, descrição, imagem e dados estruturados para o Google, e gera `/mercado-mapa.xml` (categorias
com algo à venda, anúncios, bancas e cursos publicados; o `sitemap.xml` leva até ele). Se essa função falhar, a página
abre do mesmo jeito e se monta no navegador. A Netlify guarda a página pronta por um minuto, uma cópia para cada combinação
de `PARAMETROS` (`mercado-vistas.js`): parâmetro novo que mude a tela entra nessa lista.

## Os formulários em partes

`js/etapas.js` divide um formulário em partes curtas, uma por tela. Serve para abrir a banca (2 passos), criar anúncio (5, ou 6 com tamanhos),
os dados de quem vende (3) e editar a página.

- Quem começa do zero segue passo a passo, sem o painel em volta. Tocar numa opção já avança, cada parte é conferida ao
  sair dela, o "voltar" do aparelho volta uma parte e o rascunho guarda onde a pessoa parou.
- Quem edita vê as partes como abas. O botão de salvar fica à vista, e a tela continua na mesma aba depois de salvar.
- O link leva à parte: `#banca/capa`, `#dados/pix`, `#anuncio/<id>/fotos`. O roteiro do Início usa isso para abrir no que falta.
- Se o campo com problema está noutra parte, `conferir()` (`mercado-base.js`) abre essa parte antes de levar o foco.
- Campo novo vai dentro de uma `etapa(id, nome, titulo, ...)`. `emEtapas()` tem que ser chamado antes de `ligar()`.

**Largura no computador.** Uma coisa só para preencher (`.so-um`: abrir a banca, criar anúncio) fica numa coluna no meio da tela.
No painel, `.dois` põe o formulário à esquerda e o que ajuda a preencher à direita. Nenhuma tela usa `max-width` solto, que deixava
a metade direita vazia. No celular vira uma coluna só: `.antes` sobe para o alto e `.so-lado` não aparece.

## O aceite dos termos do vendedor

A banca só nasce com o aceite: `banca_salvar` exige a versão que vale hoje (`mercado_termos_versao()`) e guarda
`bancas.termos_versao` e `termos_em`. A pessoa vê o próprio aceite em "Dados e Pix"; a equipe, na ficha da banca.

Para mudar os termos: edite `termos-do-vendedor.html` (com a data nova em "Versão de"), mude `VERSAO_TERMOS` em
`js/banca-formularios.js` e `mercado_termos_versao()` numa migração nova (`_shared/precos_test.ts` confere que as três batem).
Quem já tem banca é avisado por e-mail com 30 dias de antecedência, como os termos prometem; esse aviso é enviado à mão.

## Retrato e capa da banca

A pessoa escolhe a categoria que mais oferece ao abrir a banca, e o desenho dela (`img/mercado/<arte>.svg`) já vira o
retrato e a capa. Em "Editar a página" ela troca cada um por outro desenho ou por uma foto sua, e muda a categoria: os
desenhos que ainda são os da categoria antiga acompanham.

- `bancas.retrato` e `bancas.capa` guardam o desenho; `foto` e `foto_capa`, a foto, que vence o desenho.
- Com a banca no ar, desenho troca na hora e foto nova espera a equipe. Tirar a foto volta ao desenho na hora.
- Categoria nova pede uma linha em `mercado_categorias` (migração nova), outra em `CATEGORIAS` (`mercado-vistas.js`), o link
  no rodapé das páginas do Mercado e um desenho 400×300 com o fundo na cor da categoria e o chão a 71,3% da altura, que é
  onde a capa continua o chão até as bordas. `_shared/site_test.ts` confere que a tela e o banco têm as mesmas categorias.
  A migração entra antes da publicação do site: sem ela, abrir uma banca na categoria nova dá erro.

## Tamanhos e cores

Qualquer produto físico pode ter tamanhos e cores com a quantidade de cada um. Em "Roupas e acessórios" isso é obrigatório
(quem tem um tamanho só marca "Único"); nas outras categorias, um link na parte do preço ("Tem tamanhos ou cores?") liga a divisão.

- No formulário é a parte `tamanhos` (`js/banca-tamanhos.js`), depois das fotos: tamanhos, cores, peças de cada combinação,
  a foto de cada cor e a tabela de medidas em centímetros, opcional.
- `anuncios.variantes` guarda `[{sku, cor, hex, tamanho, qtd, tem, foto}]`, conferido por `anuncio_opcoes()`, e `medidas`, por
  `anuncio_medidas()`. O `estoque` passa a ser a soma, pelo gatilho `anuncio_youdraw`. Muda na hora, sem esperar a equipe.
- É a mesma coluna dos produtos da YouDraw, que não têm `qtd`. Na página, `encomenda` diz qual é qual: só com ela aparecem
  "Feito sob encomenda" e o frete da YouDraw. O sku de uma banca começa com `op-`, e a função `mercado` decide o frete por ele.
- O pedido guarda o sku em `pedidos.variante`. Reserva, baixa e devolução mexem só na peça comprada (`anuncio_mexer_estoque()`).
- A foto de uma cor só aparece se estiver entre as fotos aprovadas do anúncio.
- Testes: `supabase/testes/roupas.sql`. Tela: `mercado.html?mock=1&v=tunica-ritual-de-linho` e `minha-banca.html?mock=1&roupa=1#anuncio/roupa/tamanhos`.

## A banca da casa

`/banca/agora` é o perfil da própria Ágora (`bancas.casa`, uma só). É a única que aparece sem anúncio: a vitrine leva ao que já
existe no site (assinatura, conta grátis, Círculo, presente), a escada mostra os oito graus e as ferramentas abertas fecham a página.

- A tela é `vCasa`, em `mercado-vistas.js`; ofertas, graus, ferramentas e dados da empresa ficam em `js/mercado-casa.js`. Os preços
  dali são conferidos por `_shared/precos_test.ts`, como os do resto do site.
- Nome, ofício, apresentação e destaques vêm do banco: o fundador muda no painel (`/minha-banca`) e aprova em `admin.html#mercado`.
  O retrato e a cena são do site (`img/mercado/agora-*`, `grau-*.webp`); no painel esses dois passos não aparecem.
- Anúncio próprio funciona como em qualquer banca e entra em "À venda na banca", a primeira parte da página. Antes do primeiro, "Dados e Pix" precisa estar
  completo (gatilho `casa_antes_de_vender`). Não há aceite dos termos do vendedor: o contrato seria da Ágora com ela mesma.
- No início do Mercado ela abre "Quem está na praça" (`mercado_inicio() → casa`), à parte da lista.
- Se o fundador já tinha outra banca quando a migração rodou, a da casa nasceu sem dono: a página funciona, mas o painel dele abre a outra.

## Os destaques do início

No alto do início do Mercado, um leque de cartas passa sozinho: a carta da frente é um anúncio, com a cor da categoria na
mesa, quem vende e o preço. A última carta é a banca da casa.

- A equipe escolhe em Painel > Mercado > Bancas > (a banca) > Anúncios: "Pôr nos destaques" ou "Tirar dos destaques". São no
  máximo 12, na ordem em que entraram (`mercado_destaques.ordem`). A foto é a primeira do anúncio; outra, só pelo banco (`foto`).
- Toda categoria com anúncio no ar aparece. Sem escolha da equipe, ou com ela fora do ar ou esgotada, entra o mais bem
  colocado da categoria que tenha foto (`mercado_destacados()`).
- A tela é `destaques`, em `mercado-vistas.js`; quem passa as cartas é `mercado-destaques.js`. O tempo de cada uma é o da
  animação `ponto-enche`, em `mercado.css`: para com o mouse em cima, com o foco do teclado, fora da tela e no botão de
  pausa. Com movimento reduzido no aparelho, só troca a pedido.

## A página de quem vende

`vBanca` (`/banca/<banca>`) abre com `topoBanca`: o toldo, a cena na cor do desenho (ou a foto de capa) e quem atende, com a nota
geral. Depois vêm o que a banca oferece, em cartões grandes, quem atende, o próximo horário livre (o navegador busca) e as
avaliações. A prévia de "Editar a página" usa o mesmo `topoBanca`, estreito.

- "Voltar" leva à página de onde a pessoa veio dentro do site; quem chegou por um link de fora vai para o Mercado.
- A nota geral soma as avaliações de todos os anúncios da banca. Vai também no cartão da lista (`banca_nota`, `banca_avaliacoes`) e
  ao lado do nome dela na página do anúncio. Sem avaliação, não aparece nota.
- O botão Comprar aparece para todos, menos quando acabou. Em anúncio com hora marcada, sem horário escolhido, ele leva aos
  horários. Quem é dono da banca vê o botão e um recado de que não compra de si mesmo; a equipe compra como todo mundo.

## Os avisos

- **Avise-me quando abrir.** Categoria ou Mercado sem nada à venda mostra um campo de e-mail (`mercado_esperar`). Quando um anúncio
  entra no ar, `mercado_avisar_esperas` manda um e-mail só e apaga o endereço. A equipe vê quantas pessoas esperam por
  categoria em Números, sem os e-mails.
- **Venda no celular.** No Início do painel, quem vende liga as notificações (`banca-avisos.js`, com a mesma inscrição do portal).
  `mercado_notificar_banca` manda venda, pergunta, mensagem, problema, horário remarcado, lembrete, prazo e recado da equipe. O texto de
  mensagem e de problema não vai na notificação, porque ela aparece na tela bloqueada. O e-mail continua saindo.

## Prazo em dias úteis

O prazo do anúncio conta dias úteis a partir do dia seguinte ao pagamento, sem fim de semana nem feriado nacional
(`mercado_prazo`, `mercado_feriado`). A lista de feriados segue a de `js/feriados.js`: mudou uma, mude a outra. Pedido pago antes da migração
`20261225000000` fica com a data que já tinha.

## Os quatro tipos de anúncio

"Duplicar", na lista de anúncios, abre um anúncio novo com tudo preenchido, menos título, fotos, arquivo e datas.


A página do anúncio (`vAnuncio`) é feita de partes separadas por um filete: `ficha(a)` mostra os fatos em pares, diferentes em
cada tipo, e `parte(titulo, ...)` abre cada assunto. Informação nova entra na ficha ou vira uma parte.

| Tipo | Entrega | Sem resposta de quem comprou, conclui sozinho |
|---|---|---|
| `hora` | Vídeo com hora marcada (a sala é da banca) | 7 dias depois do horário |
| `mensagem` | Texto, áudio, imagem ou PDF pela conversa do pedido | 7 dias depois da entrega |
| `produto` | Envio pela banca, com rastreio | 21 dias depois do envio |
| `arquivo` | Download na hora | 7 dias depois do pagamento |

## O envio dos produtos

Cada anúncio de produto escolhe um dos dois jeitos:

- **O preço dos Correios** (`anuncios.pacote`: peso em gramas e lados em centímetros). Quem compra põe o CEP na página do
  item e vê PAC, SEDEX e Mini Envios com preço e prazo; na compra, escolhe um. Sai do CEP do endereço da banca.
- **Um valor só** (`pacote` nulo): o valor de `anuncios.frete` para o Brasil todo. Anúncio antigo continua assim.

O preço vem do Melhor Envio (`_shared/frete.ts`) e vale por 6 horas (`mercado_cotacoes`). Quem decide o valor cobrado é o
servidor: o navegador manda só o serviço e o preço que viu. Se o preço mudou, a compra para e mostra o novo, sem cobrar. O
serviço escolhido fica em `pedidos.envio`, e a banca faz a etiqueta na conta dela no Melhor Envio.

### Ligar o Melhor Envio (uma vez)

1. Crie uma conta em melhorenvio.com.br e, em Integrações → Área Dev., cadastre um aplicativo. O endereço de
   redirecionamento é `https://<projeto>.supabase.co/functions/v1/mercado`, igual, sem barra no fim.
2. Em Supabase → Edge Functions → Secrets, crie `MELHOR_ENVIO_CLIENT_ID` e `MELHOR_ENVIO_CLIENT_SECRET`.
3. No painel, aba Mercado → Bancas, o fundador clica em "Ligar o Melhor Envio" e autoriza. A permissão é só a de cotar.

A chave vale 30 dias e se troca por outra depois de uma semana, na primeira cotação, visita ao formulário ou
abertura do painel (`mercado_envio_chave`, um só de cada vez). Sem uso por 45 dias, ou se o Melhor Envio a recusar, a equipe recebe um e-mail por
dia e precisa ligar de novo. Enquanto está desligado, o formulário só oferece o valor único, e os anúncios pelo CEP pedem para
tentar mais tarde em vez de vender com o frete errado.

## Os produtos da YouDraw

A banca da Ágora vende camisetas, canecas e outros produtos que a [YouDraw](https://youdraw.com.br) produz e envia. A
vitrine, a compra e o pagamento são nossos (Asaas); a YouDraw só recebe o pedido depois de pago.

1. O fundador cria o produto e a arte na YouDraw.
2. Em Painel → Mercado → Loja da Ágora, clica em "Pôr à venda", confere fotos (e qual é a capa), nome, texto e preço. As
   fotos são copiadas para o nosso Storage. O anúncio entra no ar na hora.
   **Estampa e modelo:** produtos com a mesma estampa (camiseta, baby look, moletom) viram um cartão só no início, na
   busca, na banca e nos destaques, com o nome da estampa e "a partir de"; quem o representa é o modelo mais barato que
   tem peça (`mercado_capa`). Cada modelo continua sendo um anúncio, com preço, cores e endereço próprios. O painel já
   sugere os dois a partir do nome na YouDraw, no formato "Modelo Ágora — Estampa".
3. Quem compra escolhe o modelo, a cor e o tamanho (do menor para o maior, cada cor com a sua foto) e vê o envio pelo CEP, com o
   preço da própria YouDraw.
4. Pagou: o `asaas-webhook` cria o pedido na YouDraw. Se ela não responder, a rotina tenta de novo, sem duplicar
   (`Idempotency-Key`).
5. O fundador recebe um e-mail e **paga a produção** no painel, por Pix. Nada é pago sozinho.
6. O rastreio entra no pedido, e quem comprou é avisado como em qualquer envio.

A comissão desses pedidos é o valor inteiro, porque a venda é da Ágora: não entram nos repasses. Quem comprou pode cancelar
em até 7 dias, como em todo produto; se a produção já tiver sido paga, o custo dela fica com a Ágora.

| Situação (`youdraw_pedidos`) | O que quer dizer |
|---|---|
| `esperando` | O pedido ainda não foi pago aqui |
| `enviar` | Pago; vai para a YouDraw na próxima tentativa |
| `pagar` | Está lá, esperando o fundador pagar a produção |
| `producao`, `enviado`, `entregue` | O andamento de lá |
| `cancelar`, `cancelado` | O pedido foi cancelado aqui; o de lá acompanha, se ainda não foi pago |
| `erro` | A YouDraw recusou ou o caso pede uma pessoa: o painel mostra o motivo |
| `por_fora` | O fundador resolveu direto; paramos de acompanhar |

### Ligar a YouDraw (uma vez)

1. Na YouDraw, em Configurações → API → Chaves, crie uma chave com `catalog:read`, `shipping:quote`, `orders:read` e
   `orders:write`. Se a conta tiver Pix pela API, some `payments:read` e `payments:write`; sem eles, a produção é paga
   no painel da YouDraw.
2. Em Supabase → Edge Functions → Secrets, crie `YOUDRAW_API_KEY` com ela.

Só existe chave de verdade: não há ambiente de testes. Todo pedido criado pela API é real.

## O caminho do dinheiro

1. A compra cria o pedido (`mercado_iniciar_pedido`), que segura o horário ou a peça por 30 minutos, e a cobrança no
   Asaas com `externalReference` `mercado:<id>`.
2. O webhook confirma (`mercado_confirmar`) e lança a parte da banca em `banca_lancamentos`: 80% do item mais o envio
   inteiro. As taxas do Asaas saem da parte da Ágora.
3. O pedido conclui quando a pessoa confirma, ou sozinho no fim do prazo. No cartão, a parte da banca também espera o
   crédito da operadora (cerca de 32 dias).
4. Às sextas, `mercado_preparar_repasses()` junta o saldo de cada banca num repasse. O fundador confere na aba
   Repasses e envia; o Asaas faz o Pix (com a aprovação que a conta pedir); a banca é avisada quando ele sai.

O livro `banca_lancamentos` nunca é editado: erro se corrige com outra linha.

**Cursos seguem a mesma regra** (`20261223000300`): 80% para quem criou. Quem tem banca no ar com o Pix conferido recebe
as vendas dos cursos no mesmo repasse, 33 dias depois de cada venda (`mercado_juntar_cursos`). Quem não tem banca
continua com o registro manual na aba Cursos.

## Devoluções

- Em até 7 dias a própria pessoa devolve pela página do pedido. A equipe devolve tudo ou uma parte pelo painel.
- **Devolução parcial só pelo painel da Ágora.** Feita direto no Asaas, ela não chega ao pedido
  (`PAYMENT_PARTIALLY_REFUNDED` é ignorado de propósito, para não contar duas vezes).
- `PAYMENT_REFUND_DENIED`: o Asaas negou a devolução depois de aceitar. A equipe recebe um e-mail para resolver por fora.
- Se a parte da banca já saiu, a devolução deixa o saldo negativo, e o próximo repasse desconta.

## O Asaas é o mesmo

O Mercado usa a conta, a chave, o webhook e o token que já cobram assinaturas, cursos e rituais. **Para vender não há nada
a ligar.** A cobrança leva `externalReference` `mercado:<id>`. Quem compra com conta usa o mesmo cliente do Asaas da
assinatura e dos cursos (`_shared/cliente-asaas.ts`), e o CPF só é pedido na primeira vez. Quem compra sem conta ganha um
cliente por pedido, sem os avisos do Asaas: os e-mails são os da Ágora.

Duas operações são novas, e as duas têm saída sem configurar nada:

| Operação | Com a chave atual | Se a chave não puder |
|---|---|---|
| Repasse (`POST /transfers`) | O painel envia o Pix e, ao abrir a aba Repasses, pergunta ao Asaas se saiu (ação `conferir`) | O painel avisa. Faça o Pix no próprio Asaas e clique em "Já foi pago" |
| Devolução (`POST /payments/{id}/refund`) | Sai na hora | A total pode ser feita no painel do Asaas: o webhook acerta o pedido |

Opcionais, para melhorar:

- Eventos `TRANSFER_DONE`, `TRANSFER_FAILED` e `TRANSFER_CANCELLED` no webhook: o repasse muda de situação sem ninguém abrir o painel.
- "Autorização de saques" (Integrações → Mecanismos de segurança) apontada para `…/functions/v1/asaas-webhook?saque=1`, com o
  mesmo token: aprova só o Pix que bate com um repasse enviado pelo painel. Deixe desmarcada a validação de estornos.

## Rotina da equipe

- **Papel `mercado`** (aba Equipe): confere bancas, anúncios, problemas e denúncias. Só o fundador vê e paga repasses e
  baixa a planilha da contabilidade. Quem é da equipe não decide sobre a própria banca.
- **Banca nova:** nome e documento, chave Pix no mesmo CPF ou CNPJ, fotos próprias, textos sem promessa de resultado nem
  contato por fora. Aprovar a banca aprova os anúncios enviados com ela.
- **Mudança de anúncio no ar:** a versão antiga continua no ar até a decisão; o painel mostra o antes e o depois.
- **Problema aberto:** a banca tem 2 dias para responder e a equipe, mais 3 para decidir.

## Banco

Tabelas (todas com RLS e sem leitura direta; o acesso é só pelas funções): `mercado_categorias`, `bancas`,
`bancas_privado` (documento, endereço, Pix), `banca_horarios`, `banca_bloqueios`, `anuncios`, `pedidos`,
`pedido_mensagens`, `mercado_avaliacoes`, `anuncio_perguntas`, `mercado_denuncias`, `mercado_salvos`, `repasses`,
`banca_lancamentos`, `mercado_dias`, `mercado_buscas`, `mercado_termos`, `mercado_esperas`, `mercado_cotacoes`,
`mercado_envio_conta` (a chave do Melhor Envio; só o servidor lê), `youdraw_pedidos` (o pedido do lado da YouDraw), `mercado_destaques`.

| Migração | O que traz |
|---|---|
| `20261223000000_mercado` | Tabelas, categorias, papel `mercado` e buckets |
| `20261223000100_mercado_funcoes` | O lado de quem compra |
| `20261223000200_mercado_painel` | O lado de quem vende, a equipe, o servidor, as rotinas e as permissões |
| `20261223000300_cursos_mesma_regra` | Cursos a 80% e no mesmo repasse |
| `20261224000000_mercado_rituais` | A categoria Rituais |
| `20261225000000_mercado_avisos` | Avise-me quando abrir, prazo em dias úteis, venda no celular, nota da banca no cartão e a equipe que também compra |
| `20261226000000_mercado_frete` | Envio pelo CEP: pacote do anúncio, serviço no pedido, cotações e a conta do Melhor Envio |
| `20261227000000_mercado_envio_where` | A chave do Melhor Envio passa a ser guardada (faltava o `where` que o Supabase exige) |
| `20270102000000_banca_da_casa` | A banca da Ágora (`bancas.casa`) e o lugar dela no início, no mapa do site e na fila da equipe |
| `20270103000000_youdraw` | Os produtos feitos pela YouDraw: cor e tamanho no anúncio, a fila dos pedidos (`youdraw_pedidos`) e a parte Loja da Ágora do painel |
| `20270104000000_mercado_destaques` | Os destaques do início: a escolha da equipe, com a primeira já feita, e a reserva por categoria |
| `20270105000000_mercado_estampas` | A mesma estampa em vários modelos: um cartão nas listas e a escolha na página |
| `20270106000000_mercado_roupas` | A categoria Roupas e acessórios; tamanhos, cores e medidas em qualquer produto, com o estoque de cada um |

| Rotina | Quando | O que faz |
|---|---|---|
| `agora-mercado` (`mercado_rotina`) | a cada 5 min | Vence reservas, conclui pedidos, manda lembretes |
| `agora-mercado-esperas` (`mercado_avisar_esperas`) | a cada 10 min | Avisa por e-mail quem pediu para saber quando uma categoria abrisse, e apaga o endereço |
| `agora-youdraw` (`disparar_youdraw`) | a cada 10 min | Chama a função `youdraw`: manda os pedidos pagos que faltam, traz a situação e o rastreio, e confere custo e cores dos produtos |
| `agora-mercado-diario` (`mercado_diario`) | 7h10 de Brasília | Números das bancas, ordem dos anúncios, limpeza de dados pessoais com 90 dias e, na sexta, os repasses |

| Bucket | Acesso | Conteúdo |
|---|---|---|
| `mercado` | Público; só a banca grava, na própria pasta | Fotos (até 3 MB). Na tela, a grande vem cortada e leve pelo Netlify (`fotoLeve`, `/.netlify/images`). Inteira, sai em `/fotos/<caminho>` (`fotoGrande`), sem o `x-robots-tag: none` do Supabase: é o endereço que vai para o Google e para a prévia dos links |
| `mercado-arquivos` | Privado: a banca, a equipe e quem comprou (link curto da Edge Function) | Arquivos à venda e anexos (até 50 MB) |

As regras são provadas em `supabase/testes/mercado.sql` as da banca da Ágora, em `casa.sql`, e as dos produtos
da YouDraw, em `youdraw.sql` e `estampas.sql`.

## Edge Function `mercado`

`verify_jwt = false`: comprar não pede conta. Ações (`POST`, campo `acao`): `comprar`, `pix`, `cancelar`, `devolver`,
`repassar`, `baixar`, `anexar`, `anexado`, `frete`, `ligar-envio`. Cada uma confere o código do pedido ou a sessão. O CPF de quem compra vai
direto para o Asaas e não é guardado. O único `GET` é a volta da autorização do Melhor Envio (`?code=…&state=…`).

## Edge Function `youdraw`

`verify_jwt = false`: a rotina entra com `PUSH_CRON_SECRET`; o resto confere a sessão e o papel de fundador. Ações:
`rotina`, `produtos`, `produto`, `foto`, `guardar`, `vender`, `pagar` e `conferir`. O cliente da API está em
`_shared/youdraw.ts` e o caminho do pedido, em `_shared/youdraw-pedidos.ts`.

## Ver sem banco

`mercado.html?mock=1` (`&v=<categoria ou anúncio>`, `&banca=<banca>`, `&vazio=1`), `minha-banca.html?mock=1` (`&nova=1`,
`&rascunho=1`, `&casa=1`), `admin.html?mock=1#mercado`. `&semfrete=1` mostra
tudo sem o Melhor Envio ligado. Os produtos da YouDraw: `mercado.html?mock=1&v=camiseta-roda-dos-graus`,
`mercado.html?mock=1&banca=agora&loja=1`, `pedido.html?mock=1&loja=1` e, no painel, a parte Loja da Ágora (`&semyoudraw=1`
mostra como fica antes da chave). Os dados ficam em `scripts/mock-mercado-dados.js`.

## Mudar

| Para mudar… | Mexa em |
|---|---|
| A comissão | `mercado_comissao()` (migração nova; vale para os pedidos seguintes), os textos de `js/banca-formularios.js` (a sanfona e o aceite), `regras-do-mercado.html`, `termos-do-vendedor.html` e `cursos.html` |
| Categorias | `CATEGORIAS` em `js/mercado-vistas.js` e a tabela `mercado_categorias` (as duas iguais), com o desenho em `img/mercado` |
| O que não pode ser vendido | `mercado_alertas` (avisos para a equipe) e `regras-do-mercado.html` |
| Textos das telas | `js/mercado-vistas.js` |
