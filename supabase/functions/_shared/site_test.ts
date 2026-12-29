// O que os buscadores leem: o mapa do site, o endereço oficial de cada página e os dados estruturados.
// Uma página aberta nova que ficou fora do mapa, ou um dado do ritual que mudou só num lugar, aparece aqui.
//
// Precisa ler arquivos: deno test --allow-read supabase/functions
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";

const raiz = new URL("../../../", import.meta.url), casa = "https://novaagora.org";
const ler = (caminho: string) => Deno.readTextFileSync(new URL(caminho, raiz));
// Estas duas mudam com o endereço: quem as põe no mapa é netlify/edge-functions/mercado.ts, com o que está no banco.
const doBanco = ["mercado.html", "curso.html"];
// A chegada dos links curtos aponta para a página inicial de propósito, para não competir com ela na busca.
const daInicial = ["comecar.html"];
const abertas = [...Deno.readDirSync(raiz)].filter((e) => e.isFile && e.name.endsWith(".html")).map((e) => e.name)
  .filter((n) => !/name="robots" content="noindex/.test(ler(n)));

Deno.test("mapa do site: todas as páginas abertas, e só elas, com o mesmo endereço oficial", () => {
  const mapa = [...ler("mapa-paginas.xml").matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g)].map((m) => m[1]).sort();
  const esperado = abertas.filter((n) => !doBanco.includes(n) && !daInicial.includes(n)).map((n) => `${casa}/${n === "index.html" ? "" : n.replace(/\.html$/, "")}`).sort();
  assertEquals(mapa, esperado);
  for (const url of esperado) {
    const html = ler(`${url.slice(casa.length + 1) || "index"}.html`);
    assertEquals(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1], url);
    // O Netlify publica os links sem ".html": o endereço oficial é o mesmo, ou a busca fica com duas versões da página.
    assertEquals([...html.matchAll(/https:\/\/novaagora\.org\/[a-z-]+\.html/g)].map((m) => m[0]), [], url);
    assert(/<title>[^<]{10,}<\/title>/.test(html) && /<meta name="description" content="[^"]{50,}"/.test(html), `${url}: título ou descrição`);
  }
  for (const parte of ["mapa-paginas.xml", "mercado-mapa.xml"]) assert(ler("sitemap.xml").includes(`<loc>${casa}/${parte}</loc>`), parte);
  assert(ler("robots.txt").includes(`Sitemap: ${casa}/sitemap.xml`));
});

// O Clarity grava sem cookies e sem identificar. No portal, o que cada um lê é pessoal: lá o <html> traz
// data-clarity-mask, e só a navegação sai. Perfil, diário, meditação, conversas, login e pagamento ficam sempre de fora.
Deno.test("gravação da visita: só nas páginas da lista, e as do portal com tudo escondido", () => {
  const todas = [...Deno.readDirSync(raiz)].filter((e) => e.isFile && e.name.endsWith(".html")).map((e) => e.name);
  const comMedida = todas.filter((n) => /src="\/?js\/medir\.js"/.test(ler(n))).sort();
  const doPortal = ["caderno.html", "leituras.html", "magia.html", "manual.html", "portal.html"];
  assertEquals(comMedida, ["comecar.html", "cursos.html", "fontes-do-grau-i.html", "glossario.html", "index.html", "leitura-do-dia.html", "mercado.html", "privacidade.html", ...doPortal].sort());
  assertEquals(todas.filter((n) => /<html [^>]*data-clarity-mask="true"/.test(ler(n))).sort(), doPortal);
  for (const n of todas) assert(!/clarity\.ms\/tag/.test(ler(n)), `${n}: o Clarity entra só por js/medir.js`);
  assert(ler("js/medir.js").includes('ad_Storage: "denied", analytics_Storage: "denied"'), "sem perguntar, o Clarity não pode guardar cookies");
  assert(ler("privacidade.html").includes('id="medir-escolha"') && ler("privacidade.html").includes("Microsoft Clarity"));
  assertEquals(new Set(todas.map((n) => ler(n).match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)?.[0])).size, 1, "a CSP é a mesma em todas as páginas");
});

// O endereço de algumas páginas leva código de pedido, de convite e de conversa: quem o limpa é js/google.js, que por isso
// vem antes da tag. Uma segunda tag, ou um gtag('config') a mais, contaria cada visita em dobro.
Deno.test("Google Analytics: uma tag só em cada página, no topo do <head>, com o js/google.js antes", () => {
  const topo = '<head>\n<!-- Google Analytics: G-F1LZ5LEBET, na tag GTM-K3TSCMKV -->\n<script src="/js/google.js"></script>\n<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-K3TSCMKV"></script>\n';
  const todas = [...Deno.readDirSync(raiz)].filter((e) => e.isFile && e.name.endsWith(".html")).map((e) => e.name);
  for (const n of [...todas, "scripts/gerar-paginas-cursos.ts"]) {
    const t = ler(n).replaceAll("\r", "");
    assertEquals([t.split(topo).length, t.match(/<script[^>]*googletagmanager\.com/g)?.length, t.match(/js\/google\.js/g)?.length], [2, 1, 1], n);
  }
  const js = ler("js/google.js");
  assert(!/gtag\("config"/.test(js), "a tag já liga o fluxo sozinha");
  for (const parte of ["ccd_em_form", "ccd_em_site_search", "ccd_em_outbound_click", "ccd_em_download", "ccd_em_page_view", "ogt_1p_data_v2", 'ad_user_data: "denied"', "page_location: limpo("]) assert(js.includes(parte), parte);
  assert(ler("privacidade.html").includes("Google Analytics"));
});

Deno.test("Mercado: as categorias da tela são as do banco, com a mesma cor e o mesmo desenho", () => {
  const sql = [...Deno.readDirSync(new URL("supabase/migrations/", raiz))].filter((e) => /mercado/.test(e.name)).map((e) => ler(`supabase/migrations/${e.name}`)).join("\n");
  const noBanco = [...sql.matchAll(/^\s*\('([a-z0-9-]+)', '[^']+', '(#[0-9A-F]{6})', '([a-z]+)',/gm)].map((m) => m.slice(1).join(" ")).sort();
  const naTela = [...ler("js/mercado-vistas.js").matchAll(/^\s*\{ slug: "([^"]+)", nome: "[^"]+", cor: "([^"]+)", arte: "([^"]+)" \}/gm)].map((m) => m.slice(1));
  assert(naTela.length >= 9);
  assertEquals(naTela.map((c) => c.join(" ")).sort(), noBanco);
  for (const [, cor, arte] of naTela) assert(ler(`img/mercado/${arte}.svg`).includes(`fill="${cor}"`), `${arte}.svg: o fundo é a cor da categoria`);
});

Deno.test("dados estruturados: o JSON de todas as páginas é válido, e o do ritual é o da página", () => {
  const dados = Object.fromEntries(abertas.map((n) => [n, [...ler(n).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))]));
  const [ritual] = dados["ritual.html"], js = ler("js/ritual.js"), de = (campo: string) => js.match(new RegExp(`^\\s*${campo}: "?([^",]+)`, "m"))?.[1];
  assertEquals([ritual.startDate, String(ritual.offers.price), ritual.offers.validThrough], [de("inicio"), de("preco"), de("fimOferta")]);
});

// Carregados na hora: o js/ tem a própria configuração de tipos (js/deno.json).
const { html, seo, usarFotos, vista } = await import(new URL("js/mercado-vistas.js", raiz).href);
const { default: mercado } = await import(new URL("netlify/edge-functions/mercado.ts", raiz).href);

// O Supabase manda "x-robots-tag: none" em todo arquivo público: com o endereço dele, a foto não aparece na busca.
const FOTO = "c855ed89-34a8-4f3e-a6ae-e9f0a32da72d/850a1437-a931-4e23-b033-af0e6a273207.jpg";
Deno.test("fotos do Mercado: o que o Google lê aponta para o endereço da casa", () => {
  usarFotos("https://banco.supabase.co", true);
  const quem = { slug: "ana", nome: "Ana", avaliacoes: 0 };
  const anuncio = { slug: "quadro", titulo: "Quadro", tipo: "produto", preco: 200, frete: 0, prazo: 3, categoria: "arte-e-joias", categoria_nome: "Arte e joias", cor: "#222222", foto: FOTO, fotos: [FOTO], quem, detalhes: {}, avaliacoes: 0, opinioes: [], parecidos: [] };
  const banca = { ...quem, oficio: "Pintura", bio: "Pinto.", foto: FOTO, foto_capa: null, anuncios: [], destaques: [], opinioes: [] };
  for (const [r, d] of [[{ tipo: "anuncio", slug: "quadro" }, anuncio], [{ tipo: "banca", slug: "ana" }, banca]]) {
    const s = seo(r, d);
    assertEquals(s.imagem, `${casa}/fotos/${FOTO}`);
    assert(!JSON.stringify(s.ld).includes("supabase.co"), JSON.stringify(s.ld));
  }
  assert(JSON.stringify(vista({ tipo: "anuncio", slug: "quadro" }, anuncio)).includes(`"/fotos/${FOTO}"`), "a foto grande da página");
});

Deno.test("a banca da Ágora: entra na busca sem anúncio, e todo desenho e link da vitrine existe", () => {
  const banca = { slug: "agora", nome: "Ágora", casa: true, oficio: "Escola livre", bio: "A Ágora lê a filosofia direto nas fontes.", foto: null, foto_capa: null, retrato: "livro", capa: "livro", avaliacoes: 0, anuncios: [], destaques: [], opinioes: [], previa: false };
  const s = seo({ tipo: "banca", slug: "agora" }, banca), tela = html(vista({ tipo: "banca", slug: "agora" }, banca));
  assert(s.indexar && s.titulo.length <= 62, s.titulo);
  assert(!seo({ tipo: "banca", slug: "agora" }, { ...banca, previa: true }).indexar, "fora do ar, fora da busca");
  for (const [, caminho] of tela.matchAll(/(?:src|href)="\/([\w/-]+\.(?:svg|webp|html))/g)) Deno.statSync(new URL(caminho, raiz));
  Deno.statSync(new URL(new URL(s.imagem).pathname.slice(1), raiz));
  assert(tela.includes('href="/assinar.html?plano=mensal"') && tela.includes("CNPJ 68.595.950/0001-40"));
});

Deno.test("Mercado: os destaques saem prontos do servidor, com uma carta só na frente", async () => {
  const { html, posicaoNoLeque, vista } = await import(new URL("js/mercado-vistas.js", raiz).href);
  for (const n of [1, 2, 5, 8]) {
    const lugares = Array.from({ length: n }, (_, j) => posicaoNoLeque(j, 0, n));
    assertEquals([lugares[0], new Set(lugares).size, Math.max(...lugares.map(Math.abs))], [0, n, n >> 1]);
    if (n > 1) assertEquals([posicaoNoLeque(1, 0, n), posicaoNoLeque(0, n - 1, n)].map(Math.abs), [1, 1]);
  }
  const quem = { slug: "lia", nome: "Lia <b>", retrato: "taro", cidade: "Olinda", uf: "PE" };
  const d = { total: 1, categorias: [], recomendados: [], bancas: [], casa: null, destaques: ["um", "dois", "tres"].map((slug) => ({ slug, titulo: slug, categoria: "rituais", preco: 50, resumo: "", quem })) };
  const pagina = html(vista({ tipo: "inicio", filtros: {} }, d));
  assertEquals([pagina.match(/class="destaque frente"/g)?.length, pagina.match(/href="\/mercado\/dois"/g)?.length, pagina.includes("Lia <b>")], [1, 2, false]);
  assert(!html(vista({ tipo: "inicio", filtros: {} }, { ...d, destaques: undefined })).includes("mesa"), "sem destaques, sem leque");
});

Deno.test("Mercado: título que cabe na busca, resumo que não fica curto e foto no tamanho da tela", () => {
  usarFotos("https://banco.supabase.co", true);
  const quem = { slug: "jose", nome: "José Eduardo ( oráculista )", avaliacoes: 0 };
  const anuncio = (titulo: string, descricao: string) => ({ slug: "x", titulo, descricao, tipo: "mensagem", preco: 70, prazo: 3, categoria: "taro-e-oraculos", categoria_nome: "Tarô e oráculos", cor: "#222222", foto: FOTO, fotos: [FOTO], quem, detalhes: {}, avaliacoes: 0, opinioes: [], parecidos: [] });
  const ver = (titulo: string, descricao = "Tiragem") => seo({ tipo: "anuncio", slug: "x" }, anuncio(titulo, descricao));
  assertEquals(ver("Cruz Celta").titulo, "Cruz Celta com José Eduardo · Mercado da Ágora");
  assertEquals(ver("Vidas passadas com tarot e oráculo").titulo, "Vidas passadas com tarot e oráculo com José Eduardo · Ágora");
  for (const t of ["Cruz Celta", "Consulta de meia hora de tarot e baralho cigano", "a".repeat(40) + " " + "b".repeat(60)]) assert(ver(t).titulo.length <= 62, ver(t).titulo);
  assert(ver("Cruz Celta").descricao.includes("com José Eduardo. Pagamento guardado"), ver("Cruz Celta").descricao);
  assert(!ver("Cruz Celta", "Uma leitura longa. ".repeat(12)).descricao.includes("Pagamento guardado"));
  const longa = seo({ tipo: "banca", slug: "jose" }, { ...quem, oficio: "Tarô, oráculo de ossos e leituras para quem busca direção", cidade: "São José dos Campos", uf: "SP", bio: "Leio cartas", foto: null, foto_capa: null, anuncios: [{}, {}] });
  assert(longa.titulo.length <= 62 && longa.titulo.startsWith("José Eduardo"), longa.titulo);
  assert(longa.descricao.startsWith("Leio cartas. 2 anúncios de José Eduardo"), longa.descricao);
  const tela = html(vista({ tipo: "anuncio", slug: "x" }, anuncio("Cruz Celta", "Tiragem")));
  assert(tela.includes("/.netlify/images?url=/fotos/") && tela.includes('fetchpriority="high"'), "a foto do anúncio vem no tamanho da tela");
  assert(/<span data-nosnippet="">Esta prática é cultural/.test(tela), "o aviso não vira o resumo da busca");
});

// Sem Netlify-Vary, a Netlify guarda uma cópia só de /mercado, e quem chega recebe a busca de quem veio antes.
Deno.test("Mercado: a cópia guardada é uma para cada busca, e todo parâmetro que muda a tela está na conta", async () => {
  const { PARAMETROS } = await import(new URL("js/mercado-vistas.js", raiz).href), antes = globalThis.fetch;
  const lidos = [...ler("js/mercado-vistas.js").matchAll(/\bp\.get\("(\w+)"\)/g)].map((m) => m[1]);
  for (const k of [...lidos, "q", "tipo", "max", "nota", "ordem", "pagina", "mock"]) assert(PARAMETROS.includes(k), k);
  globalThis.fetch = (u) => Promise.resolve(String(u).endsWith("/config.js") ? new Response('supabaseUrl: "https://banco.supabase.co", supabaseAnonKey: "publica"') : Response.json({ total: 0, itens: [], categorias: [] }));
  try {
    const next = () => Promise.resolve(new Response(ler("mercado.html"), { headers: { "content-type": "text/html" } }));
    for (const c of ["/mercado?q=vela", "/mercado?q=vela&mock=1", "/mercado?ver=salvos"]) {
      const r = await mercado(new Request(casa + c), { next });
      assertEquals([r?.status, r?.headers.get("netlify-vary")], [200, `query=${PARAMETROS.join("|")}`], c);
    }
  } finally { globalThis.fetch = antes; }
});

Deno.test("fotos do Mercado: /fotos/ entrega sem o aviso que proíbe a busca, e só o que é foto de banca", async () => {
  const antes = globalThis.fetch, pedidos: string[] = [];
  let volta = () => new Response("jpg", { headers: { "content-type": "text/html", "x-robots-tag": "none" } });
  globalThis.fetch = (u) => { pedidos.push(String(u)); return Promise.resolve(volta()); };
  try {
    const abre = (caminho: string) => mercado(new Request(casa + caminho), {});
    const boa = await abre(`/fotos/${FOTO}`);
    assertEquals([boa?.status, boa?.headers.get("x-robots-tag"), boa?.headers.get("content-type"), boa?.headers.get("x-content-type-options"), await boa?.text()], [200, null, "image/jpeg", "nosniff", "jpg"]);
    assert(pedidos[0].endsWith(`/storage/v1/object/public/mercado/${FOTO}`), pedidos[0]);
    for (const ruim of ["/fotos/", "/fotos/config.js", `/fotos/${FOTO}.html`, `/fotos/..%2F..%2Fmercado-arquivos/${FOTO}`]) assertEquals((await abre(ruim))?.status, 404, ruim);
    assertEquals(pedidos.length, 1, "endereço errado nem chega ao banco");
    volta = () => new Response("", { status: 400 });
    assertEquals((await abre(`/fotos/${FOTO}`))?.status, 404);
    volta = () => new Response("", { status: 503 });
    const fora = await abre(`/fotos/${FOTO}`);
    assertEquals([fora?.status, fora?.headers.get("location")], [302, pedidos[0]]);
  } finally { globalThis.fetch = antes; }
});
