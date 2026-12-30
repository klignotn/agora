// @ts-check
// As telas públicas do Mercado, sem depender do navegador: o mesmo código monta a página no
// servidor, para o Google (netlify/edge-functions/mercado.ts), e no navegador (js/mercado.js).
// h() descreve o elemento; html() devolve texto com tudo escapado; dom() cria os nós de verdade.

import { EMPRESA, FERRAMENTAS, GRAUS, OFERTAS } from "./mercado-casa.js";

const NS = "http://www.w3.org/2000/svg";
const SVG = new Set(["svg", "path"]);
const SEM_FIM = new Set(["img", "input", "br"]);

/** @typedef {{t: string, a: Record<string, any>, f: any[]}} No */

/**
 * @param {string} t
 * @param {Record<string, any> | null} [a]
 * @param {...any} f
 * @returns {No}
 */
export const h = (t, a, ...f) => ({ t, a: a ?? {}, f: f.flat(9).filter((x) => x != null && x !== false && x !== "") });

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** @returns {string} */
export function html(n) {
  if (Array.isArray(n)) return n.map(html).join("");
  if (n == null || n === false) return "";
  if (typeof n !== "object") return esc(n);
  const attrs = Object.entries(n.a).filter(([k, v]) => v != null && v !== false && !k.startsWith("on"))
    .map(([k, v]) => ` ${k}="${v === true ? "" : esc(v)}"`).join("");
  return `<${n.t}${attrs}>${SEM_FIM.has(n.t) ? "" : `${n.f.map(html).join("")}</${n.t}>`}`;
}

/** @returns {any} */
export function dom(n) {
  if (typeof n !== "object") return document.createTextNode(String(n));
  const e = SVG.has(n.t) ? document.createElementNS(NS, n.t) : document.createElement(n.t);
  for (const [k, v] of Object.entries(n.a)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...n.f.map(dom));
  return e;
}
/** Troca o conteúdo de um elemento pela tela. */
export const montar = (alvo, ...n) => alvo.replaceChildren(...n.flat(9).filter((x) => x != null && x !== false && x !== "").map(dom));

// ---------- Formatos ----------

export const CASA = "https://novaagora.org";
let fotos = "", daCasa = false;
/** Onde ficam as fotos das bancas (endereço público do Supabase). `casa`: o site responde em /fotos/ (no computador de quem desenvolve, não). */
export const usarFotos = (supabaseUrl, casa = false) => { fotos = `${supabaseUrl}/storage/v1/object/public/mercado/`; daCasa = casa; };
/** Cada foto tem duas medidas: a grande e a do cartão ("-m"). */
export const foto = (caminho, media = false) => !caminho ? "" : /^(https?:|data:|blob:|\/)/.test(caminho) ? caminho
  : fotos + (media ? caminho.replace(/\.jpg$/, "-m.jpg") : caminho);
export const FOTO = /^[0-9a-f-]{36}\/[0-9a-f-]{36}(-m)?\.jpg$/;
/**
 * A foto grande com o endereço do site (/fotos/, em netlify/edge-functions/mercado.ts). O Supabase manda os
 * buscadores não mostrarem os arquivos dele; as miniaturas não precisam aparecer na busca e seguem direto de lá.
 */
export const fotoGrande = (caminho) => daCasa && FOTO.test(caminho ?? "") ? `/fotos/${caminho}` : foto(caminho);
/**
 * A foto grande no tamanho em que aparece, cortada e comprimida pelo Netlify (/.netlify/images): umas seis vezes mais
 * leve que o arquivo. Devolve o srcset; no computador de quem desenvolve não há Netlify, e fica só o src.
 * @param {string | null | undefined} caminho @param {number[]} larguras @param {number} [altura] a altura para cada 1 de largura; sem ela, não corta
 */
export const fotoLeve = (caminho, larguras, altura) => daCasa && FOTO.test(caminho ?? "")
  ? larguras.map((w) => `/.netlify/images?url=/fotos/${caminho}&w=${w}${altura ? `&h=${Math.round(w * altura)}&fit=cover` : ""}&fm=webp&q=75 ${w}w`).join(", ") : null;

// Espaço que não quebra: "R$" nunca fica sozinho no fim da linha.
export const reais = (n) => "R$\u00a0" + Number(n ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
export const plural = (n, um, varios) => `${Number(n).toLocaleString("pt-BR")} ${Number(n) === 1 ? um : varios}`;
const nota1 = (n) => Number(n).toFixed(1).replace(".", ",");
const TZ = "America/Sao_Paulo";
const data = (iso, o) => new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, ...o }).format(new Date(iso));
export const diaISO = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(d));
/** "14h30" */
export const hora = (iso) => { const [a, b] = data(iso, { hour: "2-digit", minute: "2-digit", hour12: false }).split(":"); return `${Number(a)}h${b === "00" ? "" : b}`; };
/** "hoje", "amanhã" ou "qua., 23 de dezembro" */
export function dia(iso, longo = false) {
  const d = diaISO(iso);
  if (d === diaISO(Date.now())) return "hoje";
  if (d === diaISO(Date.now() + 864e5)) return "amanhã";
  return data(iso, longo ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "short", day: "numeric", month: "short" });
}
export const quando = (iso, longo = false) => `${dia(iso, longo)}, às ${hora(iso)}`;
export const mesAno = (iso) => data(iso, { month: "long", year: "numeric" });
export const dataCurta = (iso) => data(iso, { day: "2-digit", month: "2-digit", year: "numeric" });
export const duracao = (m) => m < 60 || m % 60 && m < 120 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`;
const maiuscula = (s) => s ? s[0].toUpperCase() + s.slice(1) : "";
const responde = (m) => m == null ? null : m < 60 ? "menos de 1 hora" : m < 1440 ? plural(Math.round(m / 60), "hora", "horas") : plural(Math.round(m / 1440), "dia", "dias");

// ---------- O que não muda ----------

/** As categorias também estão no banco (mercado_categorias), com o texto de cada página. */
export const CATEGORIAS = [
  { slug: "taro-e-oraculos", nome: "Tarô e oráculos", cor: "#6B2440", arte: "taro" },
  { slug: "astrologia", nome: "Astrologia e numerologia", cor: "#24407A", arte: "mapa" },
  { slug: "rituais", nome: "Rituais", cor: "#3B3F4A", arte: "calice" },
  { slug: "aulas-e-cursos", nome: "Aulas e cursos", cor: "#1F5A52", arte: "livro" },
  { slug: "velas-e-altar", nome: "Velas e altar", cor: "#8A4420", arte: "vela" },
  { slug: "pedras-e-cristais", nome: "Pedras e cristais", cor: "#2C5F6E", arte: "cristal" },
  { slug: "energia-e-meditacao", nome: "Energia e meditação", cor: "#4C5A2A", arte: "sol" },
  { slug: "arte-e-joias", nome: "Arte e joias", cor: "#4A3472", arte: "colar" },
  { slug: "roupas", nome: "Roupas e acessórios", cor: "#84456A", arte: "veste" },
  { slug: "livros-e-cadernos", nome: "Livros e cadernos", cor: "#6A5A22", arte: "caderno" },
];
export const categoria = (slug) => CATEGORIAS.find((c) => c.slug === slug);
export const TIPOS = { hora: "Com hora marcada", mensagem: "Por áudio, texto ou PDF", produto: "Enviado para você", arquivo: "Para baixar na hora" };
export const ORDENS = { recomendados: "Mais recomendados", nota: "Melhor avaliados", menor: "Menor preço", maior: "Maior preço", novos: "Mais novos" };
const INTENCOES = [["Preciso de clareza", "clareza"], ["Quero me conhecer", "autoconhecimento"], ["Quero aprender", "aprender"], ["Montar meu altar", "altar"], ["Dar um presente", "presente"]];
export const SEM_PROMESSA = "Esta prática é cultural e contemplativa. Não substitui médico, psicólogo, advogado nem consultor financeiro, e ninguém aqui pode prometer resultado.";

const P = {
  busca: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L21 21", salvar: "M6 3h12v18l-6-4.5L6 21z", ok: "M4 12.5l5 5L20 6.5",
  escudo: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", volta: "M4 9h11a5 5 0 0 1 0 10H9M4 9l4-4M4 9l4 4", balanca: "M12 4v16M7 20h10M5 8h14M5 8l-3 6h6zM19 8l-3 6h6z",
  conversa: "M4 5h16v11H9l-5 4z", moeda: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15 9c-1-1.5-6-1.5-6 .8 0 2.6 6 1.6 6 4.3 0 2.4-5 2.4-6.3.6M12 6v12",
  lupa: "M5 4h9l5 5v11H5zM14 4v5h5M8.5 14l2 2 4-4", partilhar: "M12 15V4M8 7l4-4 4 4M5 12v8h14v-8", filtro: "M4 6h16M7 12h10M10 18h4",
  casa: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", sacola: "M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1", etiqueta: "M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01", agenda: "M5 6h14v14H5zM5 10.5h14M9 3.5V7M15 3.5V7",
  video: "M3 6.5h12v11H3zM15 10.5l6-3v9l-6-3z", caixa: "M4 8l8-4 8 4v8.5l-8 4-8-4zM4 8l8 4 8-4M12 12v8.5", baixar: "M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14",
  camera: "M4 8h4l1.5-2.5h5L16 8h4v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z",
  menu: "M4 7h16M4 12h16M4 17h16", pessoa: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.6-4 3.6-6 7.5-6s6.900 2 7.500 6", sino: "M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4",
  esquerda: "M15 5l-7 7 7 7", direita: "M9 5l7 7-7 7", parar: "M9 5v14M15 5v14", tocar: "M8 5l11 7-11 7z",
};
const EST = "M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.5l-5.9 3.3 1.3-6.7L2.5 9.5l6.6-.8z";
export const ic = (n) => h("svg", { class: "mi", viewBox: "0 0 24 24", "aria-hidden": "true" }, h("path", { d: P[n] }));
const est = (cheia = true) => h("svg", { class: cheia ? "est" : "est v", viewBox: "0 0 24 24", "aria-hidden": "true" }, h("path", { d: EST }));
export const estrelas = (n) => h("span", { class: "estrelas", role: "img", "aria-label": `${n} de 5 estrelas` }, [1, 2, 3, 4, 5].map((i) => est(i <= n)));

export const linkAnuncio = (slug) => `/mercado/${slug}`;
export const linkBanca = (slug) => `/banca/${slug}`;
const notaTexto = (x, vazio = "Ainda sem avaliação") => x.avaliacoes
  ? h("span", { class: "nota" }, est(), nota1(x.nota), h("span", { class: "fraco" }, `(${x.avaliacoes})`)) : h("span", { class: "nota fraco" }, vazio);

export const CAPA_GRANDE = { larguras: [480, 800, 1200], altura: 10 / 16 };
/** O que tem cor e tamanho vem em foto quadrada, com a peça inteira: corta bem menos. O mesmo 6 / 5 está em mercado.css. */
export const alturaDaFoto = (a) => a.variantes ? 5 / 6 : CAPA_GRANDE.altura;
export function capa(x, media = true, carregar = "lazy") {
  const c = categoria(x.categoria), leve = media ? null : fotoLeve(x.foto, CAPA_GRANDE.larguras, alturaDaFoto(x));
  return x.foto
    ? h("img", { src: media ? foto(x.foto, true) : fotoGrande(x.foto), srcset: leve, sizes: leve && "(max-width: 900px) 94vw, 46rem", fetchpriority: !media && carregar === "eager" ? "high" : null, alt: x.titulo ?? "", loading: carregar, decoding: "async", width: 400, height: 300 })
    : h("img", { src: `/img/mercado/${x.arte ?? c?.arte ?? "taro"}.svg`, alt: "", loading: carregar, width: 400, height: 300 });
}
const doDesenho = (arte) => CATEGORIAS.find((c) => c.arte === arte) ?? CATEGORIAS[0];
/** A banca da própria Ágora: retrato, cena e vitrine dela são só dela. Onde o banco não diz (o anúncio), vale o endereço. */
export const ehCasa = (b) => b.casa ?? b.slug === "agora";
/** O retrato da banca: a foto da pessoa ou o desenho que ela escolheu. */
export const rosto = (b, classe = "") => h("span", { class: `rosto ${classe}`, style: `--c:${doDesenho(b.retrato).cor}`, "aria-hidden": "true" },
  h("img", { src: b.foto ? foto(b.foto, true) : ehCasa(b) ? "/img/mercado/agora-rosto.webp" : `/img/mercado/${doDesenho(b.retrato).arte}.svg`, alt: "", loading: "lazy" }));
/**
 * O alto da página da banca: o toldo, a cena (a foto de capa ou o desenho, na cor dele) e quem atende.
 * A prévia do painel usa o mesmo, estreito e com outro tipo de título.
 * @param {any} b @param {string} [titulo] @param {{ larga?: boolean, nota?: boolean, volta?: any, acoes?: any, fim?: any }} [mais]
 */
export const topoBanca = (b, titulo = "h1", { larga = false, nota = false, volta = null, acoes = null, fim = null } = {}) => h("section", { class: `banca-topo${larga ? " larga" : ""}`, style: `--c:${doDesenho(b.capa).cor}` },
  h("div", { class: "toldo", "aria-hidden": "true" }, h("i")), volta,
  h("div", { class: "banca-frente" },
    h("div", { class: `cena${b.foto_capa ? " foto" : ""}` }, h("div", { class: "m-larg" }, b.foto_capa ? h("img", { src: fotoGrande(b.foto_capa), srcset: fotoLeve(b.foto_capa, [800, 1600]), sizes: "100vw", alt: "" }) : h("img", { src: `/img/mercado/${doDesenho(b.capa).arte}.svg`, alt: "", width: 400, height: 300 }))),
    h("div", { class: "m-larg banca-quem" }, rosto(b, "g"), h("div", null, h(titulo, { class: "banca-nome" }, b.nome), h("p", null, [b.oficio, lugar(b)].filter(Boolean).join(", ")), nota ? h("p", { class: "banca-nota" }, b.avaliacoes ? [h("b", null, nota1(b.nota)), estrelas(Math.round(b.nota)), h("span", null, plural(b.avaliacoes, "avaliação", "avaliações"))] : h("span", null, "Ainda sem avaliação")) : null, acoes))),
  fim);

/** O preço no cartão: quando ele representa uma estampa com vários modelos, é o do mais barato. @param {any} a */
const precoDe = (a) => a.de_modelos ? [h("small", null, "a partir de "), reais(a.preco)] : reais(a.preco);
/** O prazo de quem vende conta em dias úteis (mercado_prazo, no banco). @param {any} a */
const uteis = (a) => plural(a.prazo || 1, "dia útil", "dias úteis");
/** Como chega: "60 min por vídeo", "Resposta em até 3 dias úteis"... */
export function comoChega(a) {
  if (a.de_modelos) return `${a.de_modelos} modelos`;
  if (a.detalhe) return a.detalhe;
  if (a.tipo === "hora") return `${duracao(a.duracao)}${a.vagas > 1 ? ", em turma" : " por vídeo"}`;
  if (a.tipo === "mensagem") return `Resposta em até ${uteis(a)}`;
  return a.tipo === "arquivo" ? "Arquivo para baixar" : "Enviado para você";
}

export const cartao = (a, i = 9) => h("article", { class: "an" },
  h("a", { href: linkAnuncio(a.slug), "data-slug": a.slug },
    h("div", { class: "capa", style: `--c:${categoria(a.categoria)?.cor ?? "#222"}` }, capa(a, true, i < 4 ? "eager" : "lazy")),
    h("h3", null, a.titulo),
    h("p", { class: "de" }, a.banca, a.banca_avaliacoes ? h("span", { class: "nota-banca", title: `Nota geral de ${a.banca}` }, est(), nota1(a.banca_nota)) : null, ", ", h("span", null, comoChega(a))),
    a.proximo || a.data ? h("p", { class: "prox" }, maiuscula(quando(a.proximo ?? a.data))) : null,
    h("div", { class: "pe" }, h("b", null, precoDe(a)), notaTexto(a, a.novo ? "" : "Ainda sem avaliação"))),
  a.esgotado ? h("span", { class: "marca-an" }, "Esgotado") : a.novo ? h("span", { class: "marca-an" }, "Novo") : null,
  h("button", { class: "salvar", type: "button", "data-a": "salvar", "data-v": a.slug, "aria-pressed": "false", "aria-label": `Salvar ${a.titulo}` }, ic("salvar")));
/** `embaixo`: a lista fica no fim da página, e as fotos dela esperam a vez. @param {any[]} l @param {boolean} [embaixo] */
export const grade = (l, embaixo = false) => h("div", { class: "grade" }, l.map((a, i) => cartao(a, embaixo ? undefined : i)));
const cabeca = (t, sub, ...lado) => h("div", { class: "m-cab" }, h("div", null, h("h2", null, t), sub ? h("p", { class: "medio pq" }, sub) : null), lado);

export const formBusca = (q = "") => h("form", { class: "m-busca", role: "search", action: "/mercado", method: "get", "data-f": "busca" }, ic("busca"),
  h("input", { type: "search", name: "q", value: q, maxlength: 60, placeholder: "Tarô, mapa astral, vela, presente", "aria-label": "O que você procura?", enterkeyhint: "search" }),
  h("button", { class: "btn", type: "submit" }, "Buscar"));

const intencoes = (q) => h("div", { class: "chips" }, INTENCOES.map(([t, v]) => h("a", { class: "chip", href: `/mercado?q=${encodeURIComponent(v)}`, "aria-current": q === v ? "true" : null }, t)));

const EQUIPE = [
  ["lupa", "Conferência", "Confere o documento, o trabalho e cada anúncio antes de a banca abrir. Promessa de cura ou de resultado não entra."],
  ["conversa", "Atendimento", "Responde quem compra e quem vende dentro do próprio pedido, com a conversa toda registrada."],
  ["balanca", "Mediação", "Se algo sai errado, ouve os dois lados e decide. Enquanto isso, o dinheiro continua guardado."],
  ["moeda", "Financeiro", "Guarda cada pagamento, confere os valores e repassa às bancas toda sexta-feira."],
];
const equipe = () => h("section", { class: "m-sec", "aria-labelledby": "t-equipe" },
  h("div", { class: "m-cab" }, h("div", null, h("h2", { id: "t-equipe" }, "Quem cuida da praça"), h("p", { class: "medio pq" }, "Quatro áreas da Ágora acompanham cada compra, do anúncio à entrega."))),
  h("ul", { class: "equipe" }, EQUIPE.map(([i, t, p]) => h("li", null, ic(i), h("h3", null, t), h("p", null, p)))));

const convite = () => h("section", { class: "m-convite" }, h("div", { class: "m-larg" },
  h("div", null, h("h2", null, "Você atende, ensina ou faz algo com as mãos?"), h("p", null, "Abra a sua banca no Mercado. Não há mensalidade.")),
  h("a", { class: "btn btn-noite", href: "/vender" }, "Quero vender aqui")));

const DUVIDAS = [
  ["Preciso ter conta para comprar?", "Não. Você paga e abre o pedido pelo link que chega no seu e-mail. Quem tem conta na Ágora encontra tudo em Meus pedidos."],
  ["Quando quem vendeu recebe?", "Depois que você confirma que recebeu, ou 7 dias depois da entrega se você não disser nada (produto: 21 dias depois do envio). Até lá o valor fica guardado com a Ágora."],
  ["E se eu desistir?", "Você tem 7 dias para desistir de uma compra feita aqui e recebe o valor de volta pelo mesmo meio do pagamento. Horário marcado pode ser cancelado até 24 horas antes."],
  ["Como a Ágora escolhe quem vende?", "A equipe confere o documento, o trabalho e cada anúncio antes de a banca abrir. Depois, quem mantém a banca de pé são as avaliações de quem comprou."],
];
const duvidas = (l) => h("section", { class: "m-sec m-duvidas" }, h("h2", null, "Antes de comprar"),
  h("div", null, l.map(([t, p]) => h("details", null, h("summary", null, t), h("p", null, p)))));

const tipos = (n) => h("nav", { class: "tipos", "aria-label": "Categorias" }, CATEGORIAS.map((c) => {
  const q = n?.find((x) => x.slug === c.slug)?.n;
  return h("a", { class: "tipo", style: `--c:${c.cor}`, href: `/mercado/${c.slug}` },
    h("img", { src: `/img/mercado/${c.arte}.svg`, alt: "", width: 400, height: 300 }), h("span", null, c.nome, q ? h("small", null, plural(q, "anúncio", "anúncios")) : null));
}));

/**
 * "Avise-me quando abrir": um e-mail só, mandado pelo banco quando o primeiro anúncio entra no ar.
 * O campo não tem name de propósito: sem o JavaScript, o e-mail não vai parar no endereço da página.
 * @param {string} [slug] a categoria; vazio é o Mercado inteiro
 */
const avise = (slug = "") => h("form", { class: "avise", "data-f": "avise", "data-v": slug, method: "post" }, h("label", { for: "avise-email" }, "Seu e-mail"),
  h("div", null, h("input", { id: "avise-email", type: "email", required: true, maxlength: 160, autocomplete: "email", placeholder: "voce@exemplo.com" }), h("button", { class: "btn", type: "submit" }, "Avise-me")),
  h("p", { class: "aviso-form", role: "alert" }), h("p", { class: "fraco pq" }, "É um aviso só. Depois o endereço sai da lista."));
const temBanca = () => h("p", { class: "pq" }, "Você trabalha com isso? ", h("a", { href: "/vender" }, "Abra a sua banca"), ".");

/** Onde a carta `j` fica no leque quando a `frente` é outra: 0 no meio, -1 e 1 dos lados, e assim por diante. @param {number} j @param {number} frente @param {number} n */
export const posicaoNoLeque = (j, frente, n) => ((j - frente + (n >> 1)) % n + n) % n - (n >> 1);

/**
 * Os destaques, um leque de cartas sobre a mesa: a da frente diz o que é e quem vende. js/mercado-destaques.js passa as cartas.
 * @param {any[]} anuncios @param {any} [casa] a banca da casa, que fecha o leque
 */
const destaques = (anuncios, casa) => {
  /** @type {any[]} */
  const l = [
    ...anuncios.map((a) => ({ cor: categoria(a.categoria)?.cor, nome: categoria(a.categoria)?.nome, href: linkAnuncio(a.slug), titulo: a.titulo, texto: a.resumo, quem: a.quem, preco: precoDe(a), botao: a.de_modelos ? "Escolher o modelo" : "Ver o anúncio",
      cena: (i) => capa(a, true, i ? "lazy" : "eager") })),
    casa && { cor: "#2B2C63", nome: "Banca da casa", href: linkBanca(casa.slug), titulo: casa.nome, texto: casa.oficio, botao: "Visitar a banca", cena: () => ceuDaCasa(true) },
  ].filter(Boolean), n = l.length;
  if (!anuncios.length) return null;
  return h("section", { class: "mesa", "aria-label": "Destaques do Mercado", "aria-roledescription": "carrossel", style: `--c:${l[0].cor}` }, h("div", { class: "m-larg" },
    h("h2", null, "Destaques do Mercado"),
    h("ul", { class: "leque" }, l.map((x, i) => {
      const p = posicaoNoLeque(i, 0, n);
      return h("li", { class: `destaque${p ? "" : " frente"}${Math.abs(p) > 2 ? " longe" : ""}`, "data-cor": x.cor, "aria-label": `${x.nome}, ${i + 1} de ${n}`, style: `--p:${p};--z:${20 - Math.abs(p)}` },
        h("a", { class: "carta", style: `--c:${x.cor}`, href: x.href, tabindex: "-1", "aria-hidden": "true", draggable: "false" }, h("span", { class: "carta-cena" }, x.cena(i)), h("span", { class: "carta-nome" }, x.nome)),
        h("div", { class: "dito" }, h("h3", null, x.titulo), x.texto ? h("p", { class: "dito-resumo" }, x.texto) : null,
          x.quem ? h("a", { class: "quem", href: linkBanca(x.quem.slug) }, rosto(x.quem), h("span", null, h("b", null, x.quem.nome), lugar(x.quem) ? h("span", { class: "pq" }, lugar(x.quem)) : null)) : null,
          h("div", { class: "dito-pe" }, h("a", { class: "btn", href: x.href }, x.botao), x.preco != null ? h("b", null, x.preco) : null)));
    })),
    n > 1 ? h("div", { class: "mesa-pe" }, h("button", { class: "mesa-seta", type: "button", "data-passo": "-1", "aria-label": "Destaque anterior" }, ic("esquerda")),
      h("div", { class: "pontos" }, l.map((x, i) => h("button", { class: "ponto", type: "button", "aria-label": `Destaque ${i + 1}: ${x.titulo}` }, h("i")))),
      h("button", { class: "mesa-seta", type: "button", "data-passo": "1", "aria-label": "Próximo destaque" }, ic("direita")),
      h("button", { class: "mesa-seta mesa-pausa", type: "button", "aria-label": "Parar de passar os destaques" }, ic("parar"), ic("tocar"))) : null));
};

/** A primeira página do Mercado. */
export function vInicio(d) {
  const vazio = !d.total;
  return [
    h("section", { class: "heroi" }, h("img", { class: "praca", src: "/img/mercado/praca.svg", alt: "", width: 1440, height: 448, fetchpriority: "high" }),
      h("div", { class: "m-larg" }, h("h1", null, "O mercado esotérico do Brasil"),
        h("p", null, "Consultas, aulas, velas, pedras, joias e livros num lugar só. A nossa equipe confere cada banca antes de abrir, e o seu pagamento fica guardado até você receber."),
        formBusca(), intencoes())),
    destaques(d.destaques ?? [], d.casa),
    h("div", { class: "m-larg" },
      h("section", { class: "m-sec", "aria-label": "Procure por categoria" }, tipos(d.categorias)),
      vazio ? h("section", { class: "m-sec" }, h("div", { class: "vazio" }, h("h2", null, "As primeiras bancas estão chegando"),
        h("p", null, "A equipe está conferindo os primeiros anúncios. Quer saber quando a praça abrir?"), avise(), temBanca())) : [
        h("section", { class: "m-sec" }, cabeca("Mais recomendados", "Pela nota, pelas entregas no prazo e pelas vendas recentes.",
          d.total > 8 ? h("a", { href: "/mercado?ver=tudo" }, `Ver os ${d.total}`) : null), grade(d.recomendados)),
        d.com_horario?.length ? h("section", { class: "m-sec" }, cabeca("Com horário nesta semana", null, h("a", { href: "/mercado?tipo=hora" }, "Ver todos")), grade(d.com_horario)) : null,
        d.total > 8 && d.novidades?.length ? h("section", { class: "m-sec" }, cabeca("Novo", null, h("a", { href: "/mercado?ordem=novos" }, "Ver todos")), grade(d.novidades)) : null,
        d.bancas?.length || d.casa ? h("section", { class: "m-sec" }, cabeca("Quem está na praça"), d.casa ? casaFaixa(d.casa) : null, h("div", { class: "bancas" }, d.bancas.map(bancaLinha))) : null,
      ],
      equipe(), duvidas(DUVIDAS)),
    convite(),
  ];
}

export const lugar = (b) => [b.cidade, b.uf].filter(Boolean).join(", ");
const bancaLinha = (b) => h("a", { class: "quem", href: linkBanca(b.slug) }, rosto(b), h("span", null, h("b", null, b.nome), h("span", { class: "medio pq" }, [b.oficio, lugar(b)].filter(Boolean).join(", ")),
  b.avaliacoes ? notaTexto(b) : null));

/** No início do Mercado, a banca da casa vem antes das outras, com a cena dela. @param {any} b */
const casaFaixa = (b) => h("a", { class: "casa-faixa", href: linkBanca(b.slug) }, ceuDaCasa(true), rosto(b),
  h("span", { class: "casa-faixa-texto" }, h("b", null, b.nome), h("span", null, b.oficio), h("span", { class: "casa-selo" }, "Banca da casa")));

// ---------- Listas ----------

const CAMPOS = ["q", "tipo", "max", "nota", "ordem", "pagina"];
/** Tudo o que, depois do "?", muda a tela (rotaDe e lerFiltros). O servidor guarda uma cópia da página para cada combinação. */
export const PARAMETROS = [...CAMPOS, "banca", "v", "ver", "mock"];
export function lerFiltros(s) {
  const p = new URLSearchParams(s);
  /** @type {Record<string, string>} */
  const f = {};
  for (const c of CAMPOS) { const v = (p.get(c) ?? "").trim().slice(0, 60); if (v) f[c] = v; }
  if (f.tipo && !(f.tipo in TIPOS)) delete f.tipo;
  if (f.ordem && (!(f.ordem in ORDENS) || f.ordem === "recomendados")) delete f.ordem;
  return f;
}
export function linkLista(cat, f = {}) {
  const p = new URLSearchParams();
  for (const c of CAMPOS) if (f[c] && !(c === "pagina" && Number(f[c]) <= 1)) p.set(c, f[c]);
  if (!cat && !p.size) p.set("ver", "tudo");
  return `/mercado${cat ? `/${cat}` : ""}${p.size ? `?${p}` : ""}`;
}
const opcoes = (o, atual) => Object.entries(o).map(([v, t]) => h("option", { value: v, selected: v === (atual ?? "") }, t));

export function vLista(d, r) {
  const f = r.filtros, c = d.categoria ?? categoria(r.categoria);
  const filtrado = Object.keys(f).some((k) => k !== "pagina" && k !== "ordem");
  const ligados = ["tipo", "max", "nota"].filter((k) => f[k]).length;
  const semNada = !d.itens.length && !filtrado;
  const titulo = f.q ? `${c ? `${c.nome}: ` : ""}“${f.q}”` : c ? c.titulo ?? c.nome : f.tipo ? TIPOS[f.tipo] : "Tudo no Mercado";
  return h("div", { class: "m-larg m-sec" },
    trilha(["Mercado", "/mercado"], c && f.q ? [c.nome, `/mercado/${c.slug}`] : null),
    h("div", { class: "lista-topo", style: c ? `--c:${c.cor}` : null },
      h("div", null, h("h1", null, titulo), !f.q && c?.resumo ? h("p", { class: "medio" }, c.resumo) : null), formBusca(f.q)),
    // Sem anúncio nenhum, não há o que filtrar.
    semNada ? null : h("form", { class: "filtros", id: "filtros", action: `/mercado${c ? `/${c.slug}` : ""}`, method: "get", "data-f": "filtros" },
      f.q ? h("input", { type: "hidden", name: "q", value: f.q }) : null,
      h("button", { class: "btn btn-linha filtrar", type: "button", "data-a": "filtrar", "aria-expanded": "false", "aria-controls": "filtros" }, ic("filtro"), "Filtrar", ligados ? h("span", { class: "bolha" }, String(ligados)) : null),
      h("label", null, "Como você recebe", h("select", { name: "tipo" }, opcoes({ "": "Tanto faz", ...TIPOS }, f.tipo))),
      h("label", null, "Preço", h("select", { name: "max" }, opcoes({ "": "Qualquer valor", 50: "Até R$ 50", 100: "Até R$ 100", 200: "Até R$ 200", 400: "Até R$ 400" }, f.max))),
      h("label", null, "Avaliação", h("select", { name: "nota" }, opcoes({ "": "Qualquer uma", "4.5": "4,5 ou mais", 4: "4 ou mais" }, f.nota))),
      h("label", { class: "ordem" }, h("span", null, "Ordem"), h("select", { name: "ordem" }, opcoes(ORDENS, f.ordem ?? "recomendados"))),
      h("button", { class: "btn sem-js", type: "submit" }, "Ver anúncios")),
    h("p", { class: "medio pq conta-lista", role: "status" }, d.total ? plural(d.total, "anúncio", "anúncios") : "", filtrado ? [d.total ? ". " : "", h("a", { href: linkLista(r.categoria) }, "Limpar a busca")] : null),
    d.itens.length ? grade(d.itens) : h("div", { class: "vazio" },
      h("h2", null, filtrado ? "Ninguém oferece isso ainda" : "Esta parte da praça abre em breve"),
      h("p", null, filtrado ? "A sua busca ficou anotada, sem o seu nome, e ajuda a equipe a convidar quem faça. Enquanto isso, veja se um destes caminhos serve:" : "A equipe está conferindo as primeiras bancas daqui. Quer saber quando abrir?"),
      filtrado ? intencoes() : [avise(c?.slug), temBanca()]),
    d.paginas > 1 ? h("nav", { class: "paginas", "aria-label": "Páginas" },
      d.pagina > 1 ? h("a", { class: "btn btn-linha", rel: "prev", href: linkLista(r.categoria, { ...f, pagina: d.pagina - 1 }) }, "Anterior") : null,
      h("span", { class: "medio" }, `Página ${d.pagina} de ${d.paginas}`),
      d.pagina < d.paginas ? h("a", { class: "btn btn-linha", rel: "next", href: linkLista(r.categoria, { ...f, pagina: d.pagina + 1 }) }, "Próxima") : null) : null,
    c?.texto?.length && !filtrado && d.pagina === 1 ? h("section", { class: "m-guia" }, c.texto.map((x) => h("div", null, h("h2", null, x.t), h("p", null, x.p)))) : null,
    h("section", { class: "m-sec", "aria-label": "Outras categorias" }, h("div", { class: "chips" }, CATEGORIAS.filter((x) => x.slug !== c?.slug).map((x) => h("a", { class: "chip", href: `/mercado/${x.slug}` }, x.nome)))));
}

const trilha = (...l) => h("nav", { class: "trilha", "aria-label": "Você está em" }, l.filter(Boolean).map(([t, u], i) => [i ? " / " : "", h("a", { href: u }, t)]));

// ---------- Anúncio ----------

/** Quando chega: a postagem da banca mais o caminho dos Correios. O que é feito sob encomenda já vem com o prazo inteiro (fim). @param {any} a @param {any} o */
export const chegaEm = (a, o) => `Chega em até ${plural(o.fim ?? (a.prazo || 1) + o.dias, "dia útil", "dias úteis")}`;
export const SEM_ENTREGA = "A entrega não chega a esse CEP. Confira o número ou pergunte à banca.";

/**
 * Cor e tamanho, no produto que tem (a.variantes). e.cor e e.tamanho são o que a pessoa tocou; com uma opção só,
 * ela já vem escolhida, e a cor começa na da foto de capa ou na primeira que tem peça. v é a peça, quando não falta escolher nada.
 * @param {any} a @param {any} [e]
 */
export function escolha(a, e = {}) {
  /** @type {any[]} */ const l = a.variantes ?? [];
  const nomes = (k, onde = l) => [...new Set(onde.map((v) => v[k]).filter(Boolean))];
  const cores = nomes("cor").map((nome) => ({ nome, hex: l.find((v) => v.cor === nome && v.hex)?.hex ?? null, foto: l.find((v) => v.cor === nome && v.foto)?.foto ?? null, tem: l.some((v) => v.cor === nome && v.tem) }));
  const cor = e.cor ?? (cores.find((c) => c.tem && c.foto && c.foto === a.fotos?.[0]) ?? cores.find((c) => c.tem))?.nome ?? null, daCor = l.filter((v) => (v.cor ?? null) === cor);
  const tamanhos = nomes("tamanho").map((nome) => ({ nome, tem: daCor.some((v) => v.tamanho === nome && v.tem) }));
  const tamanho = tamanhos.length === 1 ? tamanhos[0].nome : tamanhos.find((t) => t.nome === e.tamanho && t.tem)?.nome ?? null;
  const v = daCor.find((x) => x.tem && (x.tamanho ?? null) === tamanho) ?? null;
  // Para calcular o envio antes de escolher o tamanho, serve qualquer peça da mesma cor.
  return { cores, cor, tamanhos, tamanho, v, sku: v?.sku ?? daCor.find((x) => x.tem)?.sku ?? null };
}
/**
 * A mesma estampa em outros modelos. São links, porque cada modelo tem a sua página; com o JavaScript, a troca é
 * aqui mesmo (js/mercado.js). @param {any} a
 */
const vModelos = (a) => a.modelos?.length > 1 ? h("fieldset", null, h("legend", null, "Modelo: ", h("b", null, a.modelo)),
  h("div", { class: `modelos ${a.modelos.length === 4 ? "quatro" : "tres"}` }, a.modelos.map((m) => h("a", { class: `modelo${m.esgotado ? " acabou" : ""}`, href: linkAnuncio(m.slug), "data-a": "modelo", "data-v": m.slug, "aria-current": m.slug === a.slug ? "true" : null },
    h("img", { src: foto(m.foto, true), alt: "", width: 120, height: 120 }), h("b", null, m.modelo), h("span", null, m.esgotado ? "Esgotado" : reais(m.preco)))))) : null;
export const nomeDaEscolha = (v) => [v?.cor, v?.tamanho].filter(Boolean).join(", ");
const vEscolha = (a, e) => {
  const x = escolha(a, e);
  return [
    x.cores.length > 1 ? h("fieldset", null, h("legend", null, "Cor: ", h("b", null, x.cor)), h("div", { class: "horas" }, x.cores.map((c) => h("button", { type: "button", class: c.hex ? "cor-op" : "hora", "data-a": "cor", "data-v": c.nome, "aria-pressed": String(c.nome === x.cor), "aria-label": c.tem ? c.nome : `${c.nome}, esgotada`, title: c.nome, disabled: !c.tem },
      c.hex ? h("i", { style: `--c:${c.hex}` }) : c.nome)))) : null,
    x.tamanhos.length > 1 ? h("fieldset", null, h("legend", null, "Tamanho"), h("p", { class: "aviso-form", role: "alert" }, e.falta && !x.tamanho ? "Escolha o tamanho para comprar." : ""),
      h("div", { class: "horas" }, x.tamanhos.map((t) => h("button", { type: "button", class: "hora", "data-a": "tamanho", "data-v": t.nome, "aria-pressed": String(t.nome === x.tamanho), "aria-label": t.tem ? t.nome : `${t.nome}, esgotado`, disabled: !t.tem }, t.nome)))) : null,
  ];
};
/** Quanto custa mandar para o CEP de quem está olhando. e: {cep, envios, freteErro, calculando} @param {any} a @param {any} e */
const vFrete = (a, e) => h("form", { class: "frete", "data-f": "frete", "data-clarity-mask": "true" }, h("label", { for: "frete-cep" }, "Envio para o seu CEP"),
  h("div", { class: "frete-linha" }, h("input", { id: "frete-cep", name: "cep", type: "text", inputmode: "numeric", autocomplete: "postal-code", maxlength: 9, placeholder: "00000-000", value: e.cep || null, "aria-describedby": "frete-erro" }),
    h("button", { class: "btn btn-linha", type: "submit", id: "frete-ok" }, e.calculando ? "Calculando…" : "Calcular")),
  h("p", { class: "aviso-form", role: "alert", id: "frete-erro" }, e.freteErro ?? ""),
  h("div", { role: "status" }, e.envios?.length ? h("ul", { class: "envios" }, e.envios.map((o) => h("li", null, h("span", null, h("b", null, o.nome), h("span", { class: "medio pq" }, chegaEm(a, o))), h("b", null, reais(o.preco))))) : null));

/** O quadro de compra. e: {dias, dia, inicio, qtd, erro}; no servidor vem sem horários. */
export function vCompra(a, e = {}) {
  // As peças que há: da cor e do tamanho escolhidos ou, sem essa divisão, do anúncio.
  const ha = a.variantes && !a.encomenda ? escolha(a, e).v?.qtd ?? 0 : a.estoque;
  const entrega = a.encomenda ? [a.esgotado ? "" : "Mais o envio. Feito sob encomenda, depois da compra."] : a.tipo === "produto" ? [a.por_cep ? "Mais o envio pelos Correios. " : a.frete > 0 ? `Mais ${reais(a.frete)} de envio. ` : "Envio incluído. ", a.esgotado ? "" : `Sai em até ${uteis(a)}.`]
    : a.tipo === "mensagem" ? [`Chega em até ${uteis(a)}, na página do pedido.`]
    : a.tipo === "arquivo" ? ["O arquivo chega na hora, na página do pedido e no seu e-mail."] : [`${duracao(a.duracao)} por vídeo${a.vagas > 1 ? `, até ${a.vagas} pessoas` : ""}.`];
  const horas = e.dias?.find((d) => d.dia === e.dia)?.horas ?? [];
  const semHora = a.tipo === "hora" && !e.inicio, lotado = a.tipo === "hora" && e.dias && !e.dias.length;
  return [
    h("div", null, h("span", { class: "preco" }, reais(a.preco)), h("p", { class: "medio" }, entrega)),
    vModelos(a),
    a.tipo === "hora" ? [
      !e.dias ? h("p", { class: "medio pq", role: "status" }, "Procurando horários livres…")
        : !e.dias.length ? h("p", { class: "medio" }, "Sem horário livre nos próximos dias. Faça uma pergunta e combine por aqui.") : [
          h("fieldset", { class: "faixa-dias" }, h("legend", null, a.data ? "Escolha a data" : "Escolha o dia"),
            e.dias.length > 4 ? h("div", { class: "setas" }, h("button", { type: "button", "data-a": "rolar", "data-v": "-1", "aria-label": "Dias anteriores" }, ic("esquerda")), h("button", { type: "button", "data-a": "rolar", "data-v": "1", "aria-label": "Próximos dias" }, ic("direita"))) : null,
            h("div", { class: "dias" }, e.dias.map((d) => h("button", { type: "button", class: "dia", "data-a": "dia", "data-v": d.dia, "aria-pressed": String(d.dia === e.dia), "aria-label": dia(d.horas[0].inicio, true) },
              data(d.horas[0].inicio, { weekday: "short" }).replace(".", ""), h("b", null, data(d.horas[0].inicio, { day: "numeric" })), data(d.horas[0].inicio, { month: "short" }).replace(".", ""))))),
          h("fieldset", null, h("legend", null, "Escolha o horário"), h("p", { class: "aviso-form", role: "alert" }, e.falta && semHora ? "Toque em um horário para comprar." : ""),
            h("div", { class: "horas" }, horas.map((x) => h("button", { type: "button", class: "hora", "data-a": "hora", "data-v": x.inicio, "aria-pressed": String(x.inicio === e.inicio) }, hora(x.inicio),
              a.vagas > 1 ? h("small", null, plural(x.restam, "vaga", "vagas")) : null))),
            h("p", { class: "fraco pq" }, "Horário de Brasília. Você remarca de graça até 24 horas antes.")),
        ]] : null,
    a.variantes && !a.esgotado ? vEscolha(a, e) : null,
    a.tipo === "produto" && !a.esgotado && ha > 1 ? h("label", { class: "qtd" }, "Quantidade", h("select", { "data-a": "qtd" },
      Array.from({ length: Math.min(10, ha) }, (_, i) => h("option", { value: i + 1, selected: i + 1 === (e.qtd ?? 1) }, String(i + 1)))),
      ha <= 5 ? h("span", { class: "medio pq" }, plural(ha, "disponível", "disponíveis")) : null) : a.variantes && !a.encomenda && ha === 1 ? h("p", { class: "medio pq" }, "Última peça.") : null,
    a.por_cep && !a.esgotado ? vFrete(a, e) : null,
    a.esgotado ? h("p", { class: "medio" }, "Esgotado por enquanto. Pergunte à banca quando volta.")
      : lotado ? null : h("button", { class: "btn btn-largo comprar", type: "button", "data-a": "comprar", disabled: a.tipo === "hora" && !e.dias }, ic("sacola"), a.tipo === "hora" && !semHora ? `Comprar para ${quando(e.inicio)}` : "Comprar"),
    a.minha ? h("p", { class: "medio pq" }, "Este anúncio é da sua banca. O botão funciona só para quem compra.") : null,
    h("button", { class: "btn btn-linha btn-largo", type: "button", "data-a": "perguntar" }, "Fazer uma pergunta antes"),
    h("ul", { class: "garantias" }, h("li", null, ic("escudo"), "O pagamento fica guardado até você receber."), h("li", null, ic("volta"), a.tipo === "hora" ? "Cancele até 24 horas antes e receba tudo de volta." : "Desistiu em até 7 dias? Devolvemos o valor."),
      h("li", null, ic("lupa"), a.encomenda ? "Vendido pela própria Ágora." : "Banca e anúncio conferidos pela equipe da Ágora.")),
  ];
}
export function vBarra(a, e = {}) {
  if (a.esgotado || e.dias && !e.dias.length) return null;
  return [h("b", null, reais(a.preco)), h("button", { class: "btn comprar", type: "button", "data-a": a.tipo === "hora" && !e.inicio ? "descer" : "comprar" },
    ic("sacola"), e.inicio ? `Comprar, ${hora(e.inicio)}` : "Comprar")];
}

const fatos = (b, tudo = false) => h("dl", { class: "fatos" }, [
  tudo && b.avaliacoes ? ["Nota", nota1(b.nota)] : null, tudo && b.avaliacoes ? ["Avaliações", String(b.avaliacoes)] : null, tudo && b.vendas ? ["Vendas", String(b.vendas)] : null,
  responde(b.responde_min) ? ["Responde em", responde(b.responde_min)] : null, b.no_prazo != null ? ["Entregas no prazo", `${b.no_prazo}%`] : null,
  b.desde ? ["Na Ágora desde", mesAno(b.desde)] : null, b.documento ? ["Identidade", `${b.documento.toUpperCase()} conferido`] : null,
].filter(Boolean).map((x) => h("div", null, h("dt", null, x?.[0]), h("dd", null, x?.[1]))));

const opiniao = (o, banca, comAnuncio = false) => h("article", { class: "aval" },
  h("div", { class: "m-linha" }, h("b", null, o.nome), h("span", { class: "fraco pq" }, mesAno(o.em))), estrelas(o.nota),
  comAnuncio && o.anuncio ? (o.anuncio_slug ? h("a", { class: "pq", href: linkAnuncio(o.anuncio_slug) }, o.anuncio) : h("span", { class: "fraco pq" }, o.anuncio)) : null,
  o.texto ? h("p", null, o.texto) : null, o.resposta ? h("div", { class: "resp" }, h("b", null, `${banca} respondeu`), h("p", null, o.resposta)) : null);

export const paragrafos = (t) => String(t ?? "").split(/\n{2,}/).filter((x) => x.trim()).map((p) => h("p", null, p.split("\n").flatMap((l, i) => i ? [h("br"), l] : [l])));

/** O que a pessoa quer saber de relance, em pares: cada tipo de anúncio tem os seus. @param {any} a */
const ficha = (a) => {
  const dias = `Até ${uteis(a)}`;
  const x = a.variantes ? escolha(a) : null;
  const envio = a.por_cep ? "Calculado pelo seu CEP" : a.frete > 0 ? `${reais(a.frete)} para todo o Brasil` : "Incluído no preço";
  const pares = x && !a.encomenda ? [[a.categoria === "roupas" ? "Tecido" : "Detalhes", a.detalhe], ["Cores", x.cores.map((c) => c.nome).join(", ")], ["Tamanhos", x.tamanhos.map((t) => t.nome).join(", ")], ["Envio", envio], ["Postagem", dias]]
    : x ? [["Produção", a.detalhe], ["Cores", x.cores.map((c) => c.nome).join(", ")], ["Tamanhos", x.tamanhos.map((t) => t.nome).join(", ")], ["Envio", "Calculado pelo seu CEP"]]
    : a.tipo === "produto" ? [["Detalhes", a.detalhe], ["Envio", envio], ["Postagem", dias], ["Disponível", a.esgotado ? "Esgotado" : plural(a.estoque, "unidade", "unidades")]]
    : a.tipo === "hora" ? [["Como é", a.detalhe || "Por vídeo"], ["Duração", duracao(a.duracao)], ["Pessoas", a.vagas > 1 ? `Turma de até ${a.vagas}` : "Só você"], ["Próxima data", a.data ? maiuscula(quando(a.data)) : ""]]
    : a.tipo === "mensagem" ? [["Como chega", a.detalhe || "Na página do pedido"], ["Prazo", dias]]
    : [["Formato", a.detalhe || "Arquivo para baixar"], ["Entrega", "Na hora, no pedido e no e-mail"]];
  return h("dl", { class: "ficha" }, pares.filter(([, v]) => v).map(([k, v]) => h("div", null, h("dt", null, k), h("dd", null, v))));
};
/** As medidas de cada tamanho, em centímetros. @param {any} a */
const vMedidas = (a) => {
  const quais = [["largura", "Largura"], ["cintura", "Cintura"], ["quadril", "Quadril"], ["comprimento", "Comprimento"]].filter(([k]) => a.medidas.some((m) => m[k]));
  return parte("Medidas", h("table", { class: "medidas" }, h("thead", null, h("tr", null, h("th", { scope: "col" }, "Tamanho"), quais.map(([, t]) => h("th", { scope: "col" }, t)))),
    h("tbody", null, a.medidas.map((m) => h("tr", null, h("th", { scope: "row" }, m.tamanho), quais.map(([k]) => h("td", null, m[k] ? String(m[k]).replace(".", ",") : "–")))))), h("p", { class: "medio pq" }, "Em centímetros, com a peça esticada na mesa. Compare com uma peça sua."));
};
/** Uma parte da página do anúncio: um filete em cima, o título e o assunto. @param {any} titulo @param {any[]} filhos */
const parte = (titulo, ...filhos) => h("section", { class: "parte" }, titulo ? h("h2", null, titulo) : null, filhos);

/** A nota de quem vende, somando todos os anúncios. @param {any} b */
const notaGeral = (b) => b.avaliacoes ? h("span", { class: "nota nota-geral" }, est(), nota1(b.nota), h("span", { class: "medio" }, ` nota geral (${b.avaliacoes})`)) : null;

export function vAnuncio(a, e) {
  const q = a.quem, n = a.avaliacoes, texto = abertura(a);
  return [h("div", { class: "m-larg m-sec com-barra" },
    trilha(["Mercado", "/mercado"], [a.categoria_nome, `/mercado/${a.categoria}`]),
    a.previa ? h("p", { class: "faixa" }, "Prévia: só você e a equipe veem esta página. Ela abre para todos quando a equipe aprovar.") : null,
    h("div", { class: a.variantes ? "dois encomenda" : "dois" },
      h("div", { class: "partes" },
        h("div", { class: "fotos" }, h("div", { class: a.variantes ? "capa inteira" : "capa", id: "foto-grande", style: `--c:${a.cor}` }, capa(a, false, "eager")),
          a.fotos?.length > 1 ? h("div", { class: "minis" }, a.fotos.map((f, i) => h("button", { type: "button", "data-a": "foto", "data-v": f, "aria-pressed": String(i === 0), "aria-label": `Foto ${i + 1} de ${a.fotos.length}` }, h("img", { src: foto(f, true), alt: "", loading: "lazy" })))) : null),
        h("div", { class: "alto" }, h("h1", null, a.titulo),
          h("p", { class: "de-quem" }, "de ", h("a", { href: linkBanca(q.slug) }, q.nome), notaGeral(q)),
          h("div", { class: "m-linha" }, h("p", { class: "sob" }, n ? h("a", { class: "nota", href: "#avaliacoes" }, est(), nota1(a.nota), h("span", { class: "medio" }, `(${plural(n, "avaliação", "avaliações")})`)) : h("span", { class: "fraco" }, "Ainda sem avaliação"), a.vendas ? h("span", { class: "medio" }, plural(a.vendas, "venda", "vendas")) : null),
            h("button", { class: "lk", type: "button", "data-a": "partilhar" }, ic("partilhar"), h("span", null, "Compartilhar")))),
        ficha(a),
        parte("Descrição", h("div", { class: "texto" }, texto.abre ? h("p", { class: "abre" }, texto.abre) : null, paragrafos(texto.texto)),
          a.tipo !== "produto" ? h("p", { class: "fraco pq" }, h("span", { "data-nosnippet": true }, SEM_PROMESSA)) : null),
        a.medidas?.length ? vMedidas(a) : null,
        a.inclui?.length ? parte("O que você recebe", h("ul", { class: "lista" }, a.inclui.map((x) => h("li", null, ic("ok"), x)))) : null,
        a.pede ? parte("O que a banca vai pedir", h("p", { class: "texto" }, a.pede)) : null,
        a.cuidado ? parte("Cuidados", h("p", { class: "texto" }, a.cuidado)) : null,
        parte("Quem vende", h("div", { class: "caixa vendedor" },
          h("a", { class: "quem", href: linkBanca(q.slug) }, rosto(q), h("span", null, h("b", null, q.nome), q.avaliacoes ? notaTexto(q) : null, h("span", { class: "medio pq" }, [q.oficio, lugar(q)].filter(Boolean).join(", ")))),
          fatos(q), h("a", { class: "btn btn-linha btn-pequeno", href: linkBanca(q.slug) }, "Ver a página da banca"))),
        h("section", { class: "parte", id: "avaliacoes" }, h("h2", null, "Avaliações de quem comprou"),
          n ? [h("div", { class: "resumo-notas" }, h("div", null, h("b", { class: "gigante" }, nota1(a.nota)), h("p", { class: "medio pq" }, plural(n, "avaliação", "avaliações"))),
            h("div", { class: "dist" }, (a.distribuicao ?? []).map((x, k) => h("div", null, h("span", null, String(5 - k)), h("span", { class: "trilho" }, h("i", { style: `width:${Math.round(x / n * 100)}%` })), h("span", { class: "medio" }, String(x)))))),
            a.opinioes.map((o) => opiniao(o, q.nome))] : h("p", { class: "medio" }, "A primeira avaliação aparece quando a primeira pessoa concluir a compra. Só avalia quem comprou aqui.")),
        a.perguntas?.length ? parte("Perguntas", a.perguntas.map((p) => h("div", { class: "aval" }, h("p", null, h("b", null, p.texto)), h("div", { class: "resp" }, h("b", null, `${q.nome} respondeu`), h("p", null, p.resposta))))) : null,
        parte(null, h("button", { class: "lk pq", type: "button", "data-a": "denunciar" }, "Denunciar este anúncio"))),
      h("aside", { class: "caixa gruda pilha", id: "compra", "aria-label": "Comprar" }, vCompra(a, e))),
    a.parecidos?.length ? h("section", { class: "m-sec" }, cabeca("Veja também"), grade(a.parecidos, true)) : null),
  h("div", { class: "barra", id: "barra", hidden: a.esgotado }, vBarra(a, e))];
}

// ---------- Banca ----------

const ICONE = { hora: "video", mensagem: "conversa", produto: "caixa", arquivo: "baixar" };
/** O anúncio na página de quem vende: maior que o da lista e sem repetir o nome da banca. @param {any} a @param {number} i */
const oferta = (a, i) => h("article", { class: "an oferta" },
  h("a", { href: linkAnuncio(a.slug), "data-slug": a.slug },
    h("div", { class: "capa", style: `--c:${categoria(a.categoria)?.cor ?? "#222"}` }, capa(a, i > 0, i < 3 ? "eager" : "lazy")),
    h("div", { class: "oferta-texto" }, h("p", { class: "oferta-tipo" }, ic(ICONE[a.tipo]), TIPOS[a.tipo]), h("h3", null, a.titulo),
      comoChega(a) === TIPOS[a.tipo] ? null : h("p", { class: "de" }, h("span", null, comoChega(a))), a.data ? h("p", { class: "prox" }, maiuscula(quando(a.data))) : null,
      h("div", { class: "pe" }, h("b", null, precoDe(a)), a.avaliacoes ? notaTexto(a) : null), h("span", { class: "btn btn-linha btn-pequeno", "aria-hidden": "true" }, a.esgotado ? "Ver" : a.de_modelos ? "Escolher o modelo" : a.tipo === "hora" ? "Ver horários" : "Ver e comprar"))),
  a.esgotado ? h("span", { class: "marca-an" }, "Esgotado") : a.novo ? h("span", { class: "marca-an" }, "Novo") : null,
  h("button", { class: "salvar", type: "button", "data-a": "salvar", "data-v": a.slug, "aria-pressed": "false", "aria-label": `Salvar ${a.titulo}` }, ic("salvar")));

/** O próximo horário livre, que o navegador busca depois (js/mercado.js). @param {any} a @param {string} [inicio] */
export const vProxima = (a, inicio) => inicio ? [h("h2", null, "Próximo horário livre"), h("p", { class: "proxima-hora" }, maiuscula(quando(inicio, true))), h("p", { class: "medio" }, `${a.titulo}, ${reais(a.preco)}`), h("a", { class: "btn btn-largo", href: linkAnuncio(a.slug) }, "Escolher um horário")] : null;

/** A apresentação abre com a primeira frase em letra grande; o resto vem no corpo comum. @param {string} bio */
function apresentacao(bio) {
  const [um = "", ...resto] = String(bio ?? "").split(/\n{2,}/).filter((x) => x.trim());
  const frase = um.length > 240 ? um.match(/^[^]{20,240}?[.!?](?=\s)/)?.[0] ?? um : um, sobra = um.slice(frase.length).trim();
  return [h("p", { class: "abre-bio" }, frase), paragrafos([sobra, ...resto].filter(Boolean).join("\n\n"))];
}

export function vBanca(b) {
  if (ehCasa(b)) return vCasa(b);
  const fato = (i, t) => t ? h("li", null, ic(i), t) : null, comHora = b.anuncios.find((a) => a.tipo === "hora");
  return [
    topoBanca(b, "h1", { larga: true, nota: true,
      volta: h("div", { class: "m-larg banca-volta" }, h("a", { href: "/mercado", "data-a": "voltar" }, ic("esquerda"), "Voltar")),
      acoes: h("div", { class: "m-acoes" }, b.anuncios.length ? h("button", { class: "btn btn-linha", type: "button", "data-a": "perguntar" }, ic("conversa"), "Fazer uma pergunta") : null, h("button", { class: "btn btn-linha partilha", type: "button", "data-a": "partilhar" }, ic("partilhar"), h("span", null, "Compartilhar"))),
      fim: h("ul", { class: "banca-fatos m-larg" }, fato("escudo", b.documento && `${b.documento.toUpperCase()} conferido`), fato("casa", b.desde && `Na Ágora desde ${mesAno(b.desde)}`), fato("sacola", b.vendas && plural(b.vendas, "venda", "vendas")),
        fato("conversa", responde(b.responde_min) && `Responde em ${responde(b.responde_min)}`), fato("ok", b.no_prazo != null && `${b.no_prazo}% entregue no prazo`)) }),
    h("div", { class: "m-larg" },
      b.previa ? h("p", { class: "faixa" }, "Prévia: esta banca ainda não está no ar.") : b.ausente_ate ? h("p", { class: "faixa" }, `Em pausa até ${dataCurta(b.ausente_ate + "T12:00:00-03:00")}. As vendas voltam depois disso.`) : null,
      h("section", { class: "m-sec" }, h("h2", { class: "titulo-ofertas" }, `O que ${b.nome} oferece`), b.anuncios.length ? h("div", { class: `ofertas o${Math.min(b.anuncios.length, 3)}` }, b.anuncios.map(oferta)) : h("p", { class: "medio" }, "Nenhum anúncio no ar agora.")),
      h("section", { class: "m-sec dois" }, h("div", { class: "pilha" }, h("h2", null, "Quem atende"), h("div", { class: "texto pilha" }, apresentacao(b.bio)), b.destaques?.length ? h("ul", { class: "chips" }, b.destaques.map((x) => h("li", { class: "chip parado" }, x))) : null),
        h("aside", { class: "pilha" }, comHora && !b.previa && !b.ausente_ate ? h("div", { class: "caixa pilha proxima", id: "proxima", hidden: true }) : null,
          h("div", { class: "protegida" }, h("h3", null, "A sua compra é protegida"), h("ul", { class: "garantias" }, h("li", null, ic("escudo"), "O pagamento fica guardado até você receber."), h("li", null, ic("lupa"), "A equipe da Ágora conferiu a banca e cada anúncio."), h("li", null, ic("balanca"), "Se algo der errado, a equipe resolve com você."))))),
      b.opinioes.length ? h("section", { class: "m-sec" }, h("h2", null, "O que dizem"), h("div", { class: "resumo-notas" }, h("b", { class: "gigante" }, nota1(b.nota)), h("div", null, estrelas(Math.round(b.nota)), h("p", { class: "medio pq" }, `Nota geral, com ${plural(b.avaliacoes, "avaliação", "avaliações")} de todos os anúncios.`))), h("div", { class: "opinioes" }, b.opinioes.map((o) => opiniao(o, b.nome, true)))) : null,
      h("section", { class: "m-sec" }, h("details", { class: "dados-vendedor", "data-a": "vendedor", "data-v": b.slug }, h("summary", null, "Dados de quem vende"), h("div", { "aria-live": "polite" }, h("p", { class: "medio" }, "Carregando…"))))),
  ];
}

// ---------- A banca da casa ----------

const desenho = (nome, w, alt, mais = {}) => h("img", { src: `/img/mercado/${nome}`, alt: "", width: w, height: alt, ...mais });
/** A noite sobre o templo, com a roda de Cellarius girando atrás. @param {boolean} [calma] longe do alto da página: as imagens esperam a vez */
const ceuDaCasa = (calma = false) => {
  const espera = calma ? { loading: "lazy" } : {};
  return h("span", { class: "casa-ceu", "aria-hidden": "true" }, h("span", { class: "casa-palco" }, desenho("agora-roda.webp", 880, 880, { class: "casa-roda", ...espera }), desenho("agora-templo.svg", 720, 456, { class: "casa-templo", ...espera })));
};
const FATOS_DA_CASA = [["casa", "A escola que cuida deste Mercado"], ["agenda", "Reunião de estudo toda quinta, às 21h"], ["conversa", "20 mil+ pessoas no Discord"]];

/** Cada oferta da vitrine leva para a página que já existe no site; a primeira fica em destaque. @param {any} o @param {number} i */
const naVitrine = (o, i) => h("li", null, h("a", { href: o.link }, h("div", { class: "vitrine-arte", style: `--c:${o.cor}` }, desenho(`${o.arte}.svg`, 400, 300, i ? { loading: "lazy" } : {})),
  h("div", { class: "vitrine-texto" }, h("h3", null, o.titulo), h("p", { class: "medio" }, o.texto), h("p", { class: "vitrine-preco" }, h("b", null, o.preco), o.periodo ? ` ${o.periodo}` : null), o.ou ? h("p", { class: "medio pq" }, o.ou) : null,
    h("span", { class: i ? "btn btn-linha" : "btn" }, o.botao))));

/** A página da Ágora: a mesma banca de praça, com a cena, a vitrine e a escada dela. @param {any} b */
function vCasa(b) {
  return [
    h("section", { class: "banca-topo casa-topo", style: "--c:#2B2C63" }, ceuDaCasa(), h("div", { class: "toldo", "aria-hidden": "true" }, h("i")),
      h("div", { class: "casa-lanternas", "aria-hidden": "true" }, [1, 2, 3, 4].map(() => desenho("agora-lanterna.svg", 48, 130))),
      h("div", { class: "m-larg banca-volta" }, h("a", { href: "/mercado", "data-a": "voltar" }, ic("esquerda"), "Voltar")),
      h("div", { class: "m-larg casa-quem" }, h("div", { class: "casa-retrato" }, rosto(b, "g"), h("p", { class: "casa-selo" }, "Banca da casa")),
        h("div", { class: "casa-nome" }, h("h1", { class: "banca-nome" }, b.nome), h("p", null, b.oficio)),
        h("div", { class: "m-acoes" }, h("a", { class: "btn", href: "/entrar.html#cadastro" }, "Começar de graça"), h("button", { class: "btn btn-linha partilha", type: "button", "data-a": "partilhar" }, ic("partilhar"), h("span", null, "Compartilhar")))),
      h("ul", { class: "banca-fatos m-larg" }, FATOS_DA_CASA.map(([i, t]) => h("li", null, ic(i), t)))),
    h("div", { class: "m-larg casa" },
      b.previa ? h("p", { class: "faixa" }, "Prévia: esta banca ainda não está no ar.") : null,
      b.anuncios.length ? h("section", { class: "m-sec" }, h("h2", { class: "titulo-ofertas" }, "À venda na banca"), h("div", { class: `ofertas o${Math.min(b.anuncios.length, 3)}` }, b.anuncios.map(oferta))) : null,
      h("section", { class: "m-sec" }, h("h2", { class: "titulo-ofertas" }, `O que a ${b.nome} oferece`), h("ul", { class: "vitrine" }, OFERTAS.map(naVitrine)),
        h("p", { class: "vitrine-pe medio pq" }, "Pix ou cartão. Cancele quando quiser. 7 dias de arrependimento, com reembolso integral.")),
      h("section", { class: "m-sec" }, h("h2", null, "Oito graus, da Lua à Oitava"), h("p", { class: "medio casa-tempo" }, "Cada um leva cerca de três meses. ", h("a", { href: "/index.html#como-estudamos" }, "O que se lê em cada um")),
        h("ol", { class: "casa-graus" }, GRAUS.map(([n, nome, tema, arte], i) => h("li", { style: `--i:${i}` }, desenho(`grau-${arte}.webp`, 260, 260, { loading: "lazy" }), h("b", null, nome), h("span", { class: "casa-numero" }, `Grau ${n}`), h("span", { class: "casa-tema" }, tema))))),
      b.opinioes.length ? h("section", { class: "m-sec" }, h("h2", null, "O que dizem"), h("div", { class: "opinioes" }, b.opinioes.map((o) => opiniao(o, b.nome, true)))) : null,
      h("section", { class: "m-sec dois" }, h("div", { class: "pilha" }, h("h2", null, "Quem é a Ágora"), h("div", { class: "texto pilha" }, apresentacao(b.bio)), b.destaques?.length ? h("ul", { class: "chips" }, b.destaques.map((x) => h("li", { class: "chip parado" }, x))) : null),
        h("aside", { class: "caixa pilha casa-gratis" }, h("h3", null, "Grátis, sem conta"), h("ul", null, FERRAMENTAS.map(([t, p, link]) => h("li", null, h("a", { href: link }, h("b", null, t), h("span", { class: "medio pq" }, p), ic("direita"))))))),
      h("section", { class: "m-sec" }, h("details", { class: "dados-vendedor" }, h("summary", null, "Dados de quem vende"), h("div", { class: "medio" }, h("p", null, `${EMPRESA.nome}, CNPJ ${EMPRESA.cnpj}`), h("p", null, h("a", { href: "/termos.html" }, "Atendimento e termos de uso")))))),
  ];
}

export const vVendedor = (v) => !v ? h("p", { class: "medio" }, "Os dados aparecem quando a banca está no ar.") : h("div", { class: "medio" },
  h("p", null, `${v.nome}, ${v.tipo.toUpperCase()} ${v.documento}`), h("p", null, [v.endereco, v.cidade && `${v.cidade}/${v.uf}`].filter(Boolean).join(", ")),
  h("p", { class: "pq" }, v.tipo === "cpf" ? "O documento e o endereço completos aparecem no pedido de quem comprou." : "Contato: pela conversa do pedido ou pela pergunta no anúncio."));

export const vSalvos = (l) => h("div", { class: "m-larg m-sec" }, trilha(["Mercado", "/mercado"]), h("h1", null, "Salvos"),
  l.length ? grade(l) : h("div", { class: "vazio" }, h("p", null, "Toque na fita de um anúncio para guardar aqui."), h("a", { class: "btn", href: "/mercado" }, "Ver o Mercado")));

/** Fora do ar ou endereço errado. */
export const vNada = (r, d) => h("div", { class: "m-larg m-sec" }, h("div", { class: "vazio" }, h("h1", null, d?.encerrado ? "Este anúncio saiu do ar" : r.tipo === "banca" ? "Esta banca não está no ar" : "Não encontramos esta página"),
  h("p", null, d?.titulo ? `“${d.titulo}” não está mais à venda. Veja o que há de parecido.` : "O endereço pode ter mudado. Procure pelo nome ou volte para o Mercado."), formBusca(),
  h("a", { class: "btn btn-linha", href: d?.categoria ? `/mercado/${d.categoria}` : "/mercado" }, d?.categoria ? `Ver ${categoria(d.categoria)?.nome ?? "a categoria"}` : "Ir para o Mercado")));

// ---------- Rotas ----------

/** De um endereço para a tela. Sem o redirecionamento do Netlify (?mock=1), vale mercado.html?v=... e ?banca=... */
export function rotaDe(caminho, busca) {
  const p = new URLSearchParams(busca), filtros = lerFiltros(busca);
  const [, base, resto] = caminho.replace(/\/+$/, "").match(/^\/(mercado(?:\.html)?|banca)(?:\/([a-z0-9-]{2,90}))?$/) ?? [];
  if (!base) return { tipo: "nada", filtros };
  const banca = base === "banca" ? resto ?? "" : p.get("banca");
  if (banca != null) return banca ? { tipo: "banca", slug: banca, filtros } : { tipo: "nada", filtros };
  const v = resto ?? p.get("v");
  if (v) return categoria(v) ? { tipo: "lista", categoria: v, filtros } : { tipo: "anuncio", slug: v, filtros };
  if (p.get("ver") === "salvos") return { tipo: "salvos", filtros };
  if (p.get("ver") === "tudo" || Object.keys(filtros).length) return { tipo: "lista", filtros };
  return { tipo: "inicio", filtros };
}

/** Busca os dados de uma tela. mudo: a visita não entra na conta (servidor). */
export function carregar(r, rpc, mudo = false) {
  if (r.tipo === "inicio") return rpc("mercado_inicio", {});
  if (r.tipo === "lista") return rpc("mercado_buscar", { p: { ...r.filtros, categoria: r.categoria ?? "", ...(mudo ? { mudo: true } : {}) } });
  if (r.tipo === "anuncio") return rpc("mercado_anuncio", { p_slug: r.slug });
  if (r.tipo === "banca") return rpc("mercado_banca", { p_slug: r.slug });
  return Promise.resolve(null);
}
export const existe = (r, d) => r.tipo === "salvos" || Boolean(d && !d.encerrado && r.tipo !== "nada");
export function vista(r, d) {
  if (!existe(r, d)) return vNada(r, d);
  return r.tipo === "inicio" ? vInicio(d) : r.tipo === "lista" ? vLista(d, r) : r.tipo === "anuncio" ? vAnuncio(d, undefined) : r.tipo === "salvos" ? vSalvos(d ?? []) : vBanca(d);
}

// ---------- Google e redes ----------

const corta = (s, n) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length <= n ? t : `${t.slice(0, n - 1).replace(/\s+\S*$/, "")}…`; };
/**
 * O resumo abre a página do anúncio. Quando ele é só o começo da descrição, o texto continua de onde ele parou,
 * para a mesma frase não aparecer duas vezes. @param {any} a
 */
export const abertura = (a) => {
  const abre = String(a.resumo ?? "").trim(), texto = String(a.descricao ?? "").trim();
  const igual = abre && texto.match(new RegExp(`^${abre.replace(/…$/, "").split(/\s+/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+")}`));
  if (!igual) return { abre, texto };
  return abre.endsWith("…") ? { abre: "", texto } : { abre, texto: texto.slice(igual[0].length).trim() };
};
/** O Google corta o título perto dos 60 caracteres: vai o primeiro que cabe, do mais completo ao mais curto. @param {...string} opcoes */
const cabe = (...opcoes) => opcoes.find((t) => t.length <= 62) ?? opcoes[opcoes.length - 1];
/** O nome de quem vende sem o que vem entre parênteses ("José ( oraculista )"). @param {string} nome */
const nomeCurto = (nome) => nome.replace(/\s*\([^)]*\)\s*/g, " ").trim() || nome;
const migalhas = (...l) => ({ "@type": "BreadcrumbList", itemListElement: l.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item: CASA + item })) });
const imagem = (f) => f ? new URL(fotoGrande(f), CASA).href : `${CASA}/img/og-mercado.jpg`;
const media = (x) => x.avaliacoes ? { "@type": "AggregateRating", ratingValue: Number(x.nota), reviewCount: x.avaliacoes, bestRating: 5, worstRating: 1 } : undefined;

/** Título, descrição, endereço oficial, imagem e dados estruturados de cada tela. */
export function seo(r, d) {
  const s = { titulo: "Mercado da Ágora: tarô, mapa astral, velas e cristais", descricao: "O mercado esotérico do Brasil: consultas, aulas, velas, pedras, joias e livros de bancas conferidas pela equipe. Pagamento guardado até você receber.",
    url: `${CASA}/mercado`, imagem: `${CASA}/img/og-mercado.jpg`, indexar: true, /** @type {any[]} */ ld: [] };
  if (!existe(r, d) || r.tipo === "salvos") return { ...s, titulo: r.tipo === "salvos" ? "Salvos · Mercado da Ágora" : "Página não encontrada · Mercado da Ágora", indexar: false };
  if (r.tipo === "inicio") {
    s.ld.push({ "@type": "CollectionPage", "@id": `${s.url}#pagina`, name: "Mercado da Ágora", description: s.descricao, url: s.url, inLanguage: "pt-BR", isPartOf: { "@type": "WebSite", "@id": `${CASA}/#site`, name: "Ágora", url: `${CASA}/` } },
      { "@type": "FAQPage", mainEntity: DUVIDAS.map(([t, p]) => ({ "@type": "Question", name: t, acceptedAnswer: { "@type": "Answer", text: p } })) });
  } else if (r.tipo === "lista") {
    const c = d.categoria, pag = d.pagina > 1 ? `, página ${d.pagina}` : "";
    // No Google entram as categorias que têm algo à venda; busca, filtro e a lista de tudo, não.
    s.indexar = Boolean(c) && !r.filtros.q && !r.filtros.tipo && !r.filtros.max && !r.filtros.nota && !r.filtros.ordem && d.total > 0;
    s.titulo = c && !r.filtros.q ? `${c.titulo ?? c.nome}${pag} · Mercado da Ágora` : `${r.filtros.q ? `“${r.filtros.q}”` : "Tudo"} no Mercado da Ágora`;
    if (c) s.descricao = corta(`${c.resumo}${c.menor ? ` A partir de ${reais(c.menor)}.` : ""}`, 160);
    s.url = `${CASA}/mercado${c ? `/${c.slug}` : "?ver=tudo"}${pag && c ? `?pagina=${d.pagina}` : ""}`;
    if (c) s.ld.push(migalhas(["Mercado", "/mercado"], [c.nome, `/mercado/${c.slug}`]),
      { "@type": "ItemList", itemListElement: d.itens.map((a, i) => ({ "@type": "ListItem", position: i + 1, url: CASA + linkAnuncio(a.slug), name: a.titulo })) },
      ...(d.pagina === 1 && c.texto?.length ? [{ "@type": "FAQPage", mainEntity: c.texto.map((x) => ({ "@type": "Question", name: x.t, acceptedAnswer: { "@type": "Answer", text: x.p } })) }] : []));
  } else if (r.tipo === "anuncio") {
    const quem = nomeCurto(d.quem.nome), nome = d.titulo.trim(), texto = corta(Object.values(abertura(d)).filter(Boolean).join(" "), 120);
    s.titulo = cabe(`${nome} com ${quem} · Mercado da Ágora`, `${nome} com ${quem} · Ágora`, `${nome} · Mercado da Ágora`, `${nome} · Ágora`, `${corta(nome, 53)} · Ágora`);
    // Texto curto demais faz o Google escolher outra frase da página: completa com o que a pessoa quer saber.
    s.descricao = corta([/[.!?…]$/.test(texto) ? texto : `${texto}.`, `${reais(d.preco)}.`, d.avaliacoes ? `Nota ${nota1(d.nota)} de ${plural(d.avaliacoes, "avaliação", "avaliações")}.` : "", texto.length < 80 ? `${comoChega(d)}, com ${quem}. Pagamento guardado até você receber.` : ""].filter(Boolean).join(" "), 170);
    s.url = CASA + linkAnuncio(d.slug);
    s.imagem = imagem(d.fotos?.[0]);
    s.indexar = !d.previa;
    s.ld.push(migalhas(["Mercado", "/mercado"], [d.categoria_nome, `/mercado/${d.categoria}`], [d.titulo, linkAnuncio(d.slug)]), {
      "@type": "Product", name: d.titulo, description: corta(Object.values(abertura(d)).filter(Boolean).join(" "), 900), category: d.categoria_nome, url: s.url,
      image: d.fotos?.length ? d.fotos.map(imagem) : [s.imagem], brand: { "@type": "Brand", name: d.quem.nome }, aggregateRating: media(d),
      review: !d.opinioes?.length ? undefined : d.opinioes.slice(0, 5).map((o) => ({ "@type": "Review", author: { "@type": "Person", name: o.nome }, datePublished: String(o.em).slice(0, 10), reviewBody: o.texto || undefined, reviewRating: { "@type": "Rating", ratingValue: o.nota, bestRating: 5 } })),
      offers: { "@type": "Offer", price: Number(d.preco).toFixed(2), priceCurrency: "BRL", url: s.url, availability: `https://schema.org/${d.esgotado ? "OutOfStock" : "InStock"}`,
        seller: { "@type": "Organization", name: d.quem.nome, url: CASA + linkBanca(d.quem.slug) },
        // Devolver pelo correio só existe para produto; quem paga a volta é a banca (regras-do-mercado.html).
        hasMerchantReturnPolicy: d.tipo !== "produto" ? undefined : { "@type": "MerchantReturnPolicy", applicableCountry: "BR", returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow", merchantReturnDays: 7, returnMethod: "https://schema.org/ReturnByMail", returnFees: "https://schema.org/FreeReturn" },
        // Pelo CEP não há um valor só para dizer ao Google.
        shippingDetails: d.tipo === "produto" && !d.por_cep ? { "@type": "OfferShippingDetails", shippingRate: { "@type": "MonetaryAmount", value: Number(d.frete).toFixed(2), currency: "BRL" }, shippingDestination: { "@type": "DefinedRegion", addressCountry: "BR" },
          deliveryTime: d.prazo ? { "@type": "ShippingDeliveryTime", businessDays: { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((x) => `https://schema.org/${x}`) }, handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: d.prazo, unitCode: "DAY" } } : undefined } : undefined },
    });
  } else if (ehCasa(d)) {
    s.titulo = `${d.nome}: a banca da casa no Mercado da Ágora`;
    s.descricao = corta(d.bio, 160);
    s.url = CASA + linkBanca(d.slug);
    s.imagem = `${CASA}/img/og-banca-agora.jpg`;
    s.indexar = !d.previa; // a vitrine vale a página mesmo sem anúncio
    s.ld.push(migalhas(["Mercado", "/mercado"], [d.nome, linkBanca(d.slug)]), { "@type": "ProfilePage", url: s.url, name: s.titulo, inLanguage: "pt-BR", primaryImageOfPage: s.imagem,
      mainEntity: { "@type": "EducationalOrganization", "@id": `${CASA}/#escola`, name: d.nome, description: corta(d.bio, 400), url: `${CASA}/`, logo: `${CASA}/img/icone-512.png`, aggregateRating: media(d) } });
  } else {
    const nome = nomeCurto(d.nome), faz = d.oficio ? `, ${d.oficio.toLowerCase()}` : "", onde = d.cidade ? ` em ${lugar(d)}` : "", bio = String(d.bio ?? "").trim();
    s.titulo = cabe(`${nome}${faz}${onde} · Mercado da Ágora`, `${nome}${faz}${onde} · Ágora`, `${nome}${faz} · Mercado da Ágora`, `${nome}${faz} · Ágora`, `${nome}${onde} · Mercado da Ágora`, `${corta(nome, 40)} · Mercado da Ágora`);
    s.descricao = corta(bio.length >= 80 ? bio : [bio && !/[.!?…]$/.test(bio) ? `${bio}.` : bio, `${plural(d.anuncios.length, "anúncio", "anúncios")} de ${nome}${onde}, no Mercado da Ágora. Pagamento guardado até você receber.`].filter(Boolean).join(" "), 160);
    s.url = CASA + linkBanca(d.slug);
    s.imagem = imagem(d.foto_capa || d.foto);
    s.indexar = !d.previa && d.anuncios.length > 0;
    s.ld.push(migalhas(["Mercado", "/mercado"], [d.nome, linkBanca(d.slug)]), { "@type": "Organization", name: d.nome, description: corta(d.bio, 400), url: s.url, image: s.imagem,
      address: d.cidade ? { "@type": "PostalAddress", addressLocality: d.cidade, addressRegion: d.uf, addressCountry: "BR" } : undefined, aggregateRating: media(d) });
  }
  return s;
}
