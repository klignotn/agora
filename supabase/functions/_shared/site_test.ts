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
  const esperado = abertas.filter((n) => !doBanco.includes(n) && !daInicial.includes(n)).map((n) => `${casa}/${n === "index.html" ? "" : n}`).sort();
  assertEquals(mapa, esperado);
  for (const url of esperado) {
    const html = ler(url.slice(casa.length + 1) || "index.html");
    assertEquals(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1], url);
    assert(/<title>[^<]{10,}<\/title>/.test(html) && /<meta name="description" content="[^"]{50,}"/.test(html), `${url}: título ou descrição`);
  }
  for (const parte of ["mapa-paginas.xml", "mercado-mapa.xml"]) assert(ler("sitemap.xml").includes(`<loc>${casa}/${parte}</loc>`), parte);
  assert(ler("robots.txt").includes(`Sitemap: ${casa}/sitemap.xml`));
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
