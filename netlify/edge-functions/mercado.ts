// Monta as páginas do Mercado no servidor: título, descrição, imagem, dados estruturados e o conteúdo
// já escritos no HTML, para o Google, o WhatsApp e quem está com a internet lenta. A tela é a mesma do
// navegador (js/mercado-vistas.js), que depois assume. Se o banco não responder, a página vai como
// está e o navegador monta sozinho. Também serve o mapa do site (/mercado-mapa.xml) e as fotos (/fotos/).
// Só lê o que é público, com a chave pública do config.js.
import { CASA, carregar, existe, FOTO, html, PARAMETROS, rotaDe, seo, usarFotos, vista } from "../../js/mercado-vistas.js";

const SUPABASE = "https://okjqibsdatyozuqwqpxg.supabase.co";

/** A chave pública (anon) vem do próprio config.js do site, para não ficar escrita em dois lugares. */
let chave: Promise<{ url: string; anon: string }> | undefined;
async function publico(origem: string) {
  const t = await (await fetch(`${origem}/config.js`)).text();
  const pega = (n: string) => new RegExp(`${n}:\\s*["']([^"']+)["']`).exec(t)?.[1];
  const anon = pega("supabaseAnonKey");
  if (!anon) throw new Error("config.js sem a chave pública");
  return { url: pega("supabaseUrl") ?? SUPABASE, anon };
}

async function rpc(cfg: { url: string; anon: string }, nome: string, args: Record<string, unknown>) {
  const r = await fetch(`${cfg.url}/rest/v1/rpc/${nome}`, {
    method: "POST", headers: { apikey: cfg.anon, "Content-Type": "application/json" }, body: JSON.stringify(args), signal: AbortSignal.timeout(4000),
  });
  if (!r.ok) throw new Error(`${nome}: ${r.status}`);
  return await r.json();
}

/** Sem isto, a Netlify guarda uma cópia só por endereço, e a busca de uma pessoa aparece para a próxima. */
const VARIA = `query=${PARAMETROS.join("|")}`;

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** JSON dentro de <script>: "<" escapado, para nada fechar a tag. */
const dados = (x: unknown) => JSON.stringify(x).replace(/</g, "\\u003c");

function mapa(m: Record<string, { slug: string; em?: string; foto?: string }[]>) {
  const url = (caminho: string, em?: string, foto?: string) => `<url><loc>${CASA}${esc(caminho)}</loc>${em ? `<lastmod>${em.slice(0, 10)}</lastmod>` : ""}${foto ? `<image:image><image:loc>${esc(foto)}</image:loc></image:image>` : ""}</url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${
    [url("/mercado", m.anuncios.map((a) => a.em ?? "").sort().at(-1)), ...m.categorias.map((c) => url(`/mercado/${c.slug}`, c.em)),
      ...m.anuncios.map((a) => url(`/mercado/${a.slug}`, a.em, a.foto ? `${CASA}/fotos/${a.foto}` : undefined)), ...m.bancas.map((b) => url(`/banca/${b.slug}`, b.em)), ...m.cursos.map((c) => url(`/curso?c=${c.slug}`, c.em))].join("\n")}\n</urlset>\n`;
}

/**
 * A foto com o endereço do site. O Supabase manda "x-robots-tag: none" em todo arquivo público, e com isso o Google
 * não mostra a foto na busca. O tipo é sempre JPEG: nada que alguém envie pode virar página dentro do nosso endereço.
 */
async function fotografia(req: Request, caminho: string) {
  if (!FOTO.test(caminho)) return new Response("Foto não encontrada", { status: 404 });
  const dela = `${SUPABASE}/storage/v1/object/public/mercado/${caminho}`;
  const r = await fetch(dela, { method: req.method, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (r?.ok) {
    return new Response(r.body, { headers: { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=604800", "Netlify-CDN-Cache-Control": "public, s-maxage=604800" } });
  }
  if (r && r.status < 500) return new Response("Foto não encontrada", { status: 404 });
  return Response.redirect(dela, 302);
}

// deno-lint-ignore no-explicit-any
export default async function mercado(req: Request, contexto: any): Promise<Response | undefined> {
  const u = new URL(req.url);
  if (u.pathname.startsWith("/fotos/") && /^(GET|HEAD)$/.test(req.method)) return fotografia(req, u.pathname.slice(7));
  if (req.method !== "GET") return;
  /** A página como está, para o navegador montar. */
  const crua = async () => {
    const p: Response = await contexto.next(), h = new Headers(p.headers);
    h.set("Netlify-Vary", VARIA);
    return new Response(p.body, { status: p.status, headers: h });
  };
  if (u.searchParams.has("mock")) return crua();
  // A caixa da busca pode mandar para o endereço antigo do arquivo; o endereço oficial é /mercado.
  if (u.pathname === "/mercado.html") return Response.redirect(`${u.origin}/mercado${u.search}`, 301);
  chave ??= publico(u.origin);
  try {
    const cfg = await chave;
    usarFotos(cfg.url, true);
    const ler = (nome: string, args: Record<string, unknown>) => rpc(cfg, nome, args);
    if (u.pathname === "/mercado-mapa.xml") {
      return new Response(mapa(await ler("mercado_mapa", {})), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900", "Netlify-CDN-Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } });
    }
    const r = rotaDe(u.pathname, u.search);
    if (r.tipo === "salvos") return crua();
    const [pagina, d] = await Promise.all([contexto.next(), carregar(r, ler, true)]);
    if (!pagina.ok || !/text\/html/.test(pagina.headers.get("content-type") ?? "")) return pagina;
    const ha = existe(r, d), s = seo(r, d);
    const troca: [RegExp, string][] = [
      [/<title>[^<]*<\/title>/, `<title>${esc(s.titulo)}</title>`],
      [/(<meta name="description" content=")[^"]*/, `$1${esc(s.descricao)}`],
      [/(<meta name="robots" content=")[^"]*/, `$1${s.indexar ? "index, follow, max-image-preview:large" : "noindex, follow"}`],
      [/(<link rel="canonical" href=")[^"]*/, `$1${esc(s.url)}`],
      [/(<meta property="og:url" content=")[^"]*/, `$1${esc(s.url)}`],
      [/(<meta property="og:title" content=")[^"]*/, `$1${esc(s.titulo)}`],
      [/(<meta property="og:description" content=")[^"]*/, `$1${esc(s.descricao)}`],
      [/(<meta property="og:image" content=")[^"]*/, `$1${esc(s.imagem)}`],
      [/<\/head>/, `${s.ld.length ? `<script type="application/ld+json">${dados({ "@context": "https://schema.org", "@graph": s.ld })}</script>\n` : ""}</head>`],
      [/<main id="app">[\s\S]*?<\/main>/, `<main id="app" data-pronto="1">${html(vista(r, d))}</main>\n<script type="application/json" id="dados">${dados(d)}</script>`],
    ];
    let corpo: string = await pagina.text();
    for (const [de, para] of troca) corpo = corpo.replace(de, (_m: string, antes?: string) => para.replace("$1", typeof antes === "string" ? antes : ""));
    const h = new Headers(pagina.headers);
    for (const k of ["content-length", "etag", "last-modified"]) h.delete(k);
    h.set("Content-Type", "text/html; charset=utf-8");
    h.set("Cache-Control", "public, max-age=0, must-revalidate");
    h.set("Netlify-Vary", VARIA);
    if (ha) h.set("Netlify-CDN-Cache-Control", "public, s-maxage=60, stale-while-revalidate=600");
    return new Response(corpo, { status: ha ? 200 : 404, headers: h });
  } catch (erro) {
    chave = undefined;
    console.error("mercado:", erro);
    return;
  }
}

export const config = { path: ["/mercado", "/mercado.html", "/mercado/*", "/banca/*", "/mercado-mapa.xml", "/fotos/*"], cache: "manual", onError: "bypass" };
