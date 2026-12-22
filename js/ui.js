// @ts-check
// Sistema visual da Ágora: tudo o que as páginas reaproveitam nasce aqui.
// Elementos (el, icon), selo do grau (<agora-selo>), esqueletos de carregamento, estados vazios,
// avisos (toast), revelação ao rolar, algarismos romanos e as gravuras.

const NS = "http://www.w3.org/2000/svg";

/**
 * Cria um elemento. Filhos em texto viram nós de texto (nunca HTML).
 * O tipo de volta segue a tag: el("input") é um HTMLInputElement (para o deno check).
 * @template {string} K
 * @param {K} tag
 * @param {Record<string, any> | null} [attrs]
 * @param {...any} children
 * @returns {K extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[K] : HTMLElement}
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return /** @type {any} */ (node);
}

/** Filtra filhos condicionais (null/false) antes de append/replaceChildren nativos. */
export const filhos = (...xs) => xs.flat().filter((c) => c != null && c !== false);

/** Ícone do sprite icons.svg (traço fino, cor do texto). */
export function icon(name, size = "") {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", `icon${size ? ` icon-${size}` : ""}`);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const use = document.createElementNS(NS, "use");
  use.setAttribute("href", `/icons.svg#${name}`);   // da raiz: as páginas do Mercado ficam em /mercado/...
  svg.append(use);
  return svg;
}

const svgEl = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

// ---------- Algarismos romanos ----------

export const ROMANOS = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
export function romano(n) {
  if (n === 0) return "0";
  /** @type {[number, string][]} */
  const t = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let s = "";
  for (const [v, r] of t) while (n >= v) { s += r; n -= v; }
  return s;
}

// ---------- Graus: planeta, metal e quadrado mágico ----------

/** O que o selo precisa saber de cada grau (fixo; o resto vem do banco). */
export const GRAUS = [
  { nivel: 0, nome: "Ágora aberta", planeta: "Fora da escada", icone: "oitava", metal: "—", cor: null, quadrado: null },
  { nivel: 1, nome: "Mystes", planeta: "Lua", icone: "lua", metal: "prata", cor: "#C7CBD6", quadrado: 369 },
  { nivel: 2, nome: "Hermeneus", planeta: "Mercúrio", icone: "mercurio", metal: "mercúrio", cor: "#8E949E", quadrado: 260 },
  { nivel: 3, nome: "Philos", planeta: "Vênus", icone: "venus", metal: "cobre", cor: "#5E9E7A", quadrado: 175 },
  { nivel: 4, nome: "Epoptes", planeta: "Sol", icone: "sol", metal: "ouro", cor: "#C9A45A", quadrado: 111 },
  { nivel: 5, nome: "Phylax", planeta: "Marte", icone: "marte", metal: "ferro", cor: "#B5483B", quadrado: 65 },
  { nivel: 6, nome: "Euergetes", planeta: "Júpiter", icone: "jupiter", metal: "estanho", cor: "#4A6FA5", quadrado: 34 },
  { nivel: 7, nome: "Didaskalos", planeta: "Saturno", icone: "saturno", metal: "chumbo", cor: "#2A2B33", quadrado: 15 },
  { nivel: 8, nome: "Oitava", planeta: "Estrelas fixas", icone: "oitava", metal: "—", cor: "#EDE7D9", quadrado: null },
];
export const grau = (n) => GRAUS[Math.max(0, Math.min(8, Number(n) || 0))];
const claro = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 140;
};

/**
 * <agora-selo nivel="3" tamanho="64" [desenho]>
 * Círculo na cor do metal do grau, símbolo do planeta ao centro e o número do quadrado mágico
 * embaixo, num anel dourado. Com o atributo "desenho", os traços se desenham devagar.
 */
class AgoraSelo extends HTMLElement {
  static get observedAttributes() { return ["nivel", "tamanho"]; }
  connectedCallback() { this.render(); }
  attributeChangedCallback() { if (this.isConnected) this.render(); }
  render() {
    const g = grau(this.getAttribute("nivel"));
    const size = Number(this.getAttribute("tamanho")) || 64;
    const desenho = this.hasAttribute("desenho");
    this.setAttribute("role", "img");
    this.setAttribute("aria-label", g.nivel === 0 ? "Selo da Ágora aberta"
      : g.nivel === 8 ? "Selo da Oitava" : `Selo do Grau ${ROMANOS[g.nivel]} · ${g.planeta}, ${g.metal}`);
    const cor = g.cor ?? "transparent";
    const tinta = g.cor ? (claro(g.cor) ? "#0D0E18" : "#EDE7D9") : "#C9A45A";
    const svg = svgEl("svg", { viewBox: "0 0 100 100", width: size, height: size, "aria-hidden": "true", class: desenho ? "selo-desenho" : "" });
    // anel externo dourado com marcas, como um lacre
    svg.append(svgEl("circle", { cx: 50, cy: 50, r: 48, fill: "none", stroke: "#C9A45A", "stroke-width": 1.25, class: "selo-traco", pathLength: 100 }));
    for (let i = 0; i < 36; i++) {
      const a = (i * Math.PI * 2) / 36;
      svg.append(svgEl("line", {
        x1: 50 + 44.5 * Math.cos(a), y1: 50 + 44.5 * Math.sin(a), x2: 50 + 46.5 * Math.cos(a), y2: 50 + 46.5 * Math.sin(a),
        stroke: "#C9A45A", "stroke-width": .75, opacity: .7, class: "selo-marca",
      }));
    }
    svg.append(svgEl("circle", { cx: 50, cy: 50, r: 41, fill: cor, stroke: g.cor ? "rgba(13,14,24,.35)" : "#C9A45A", "stroke-width": 1, class: "selo-traco", pathLength: 100 }));
    const s = g.quadrado ? 40 : 46;
    svg.append(svgEl("use", {
      href: `icons.svg#${g.icone}`, x: 50 - s / 2, y: g.quadrado ? 22 : 50 - s / 2, width: s, height: s,
      fill: "none", stroke: tinta, "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round", class: "selo-simbolo",
    }));
    if (g.quadrado) {
      const t = svgEl("text", {
        x: 50, y: 77, "text-anchor": "middle", fill: tinta, "font-size": 13,
        "font-family": "Cormorant Garamond, Garamond, serif", "letter-spacing": 1, class: "selo-numero",
      });
      t.textContent = String(g.quadrado);
      svg.append(t);
    }
    if (g.nivel === 0) {
      const t = svgEl("text", { x: 50, y: 58, "text-anchor": "middle", fill: "#C9A45A", "font-size": 26, "font-family": "Cormorant Garamond, Garamond, serif" });
      t.textContent = "0";
      svg.replaceChild(t, svg.querySelector("use"));
    }
    this.replaceChildren(svg);
  }
}
if (!customElements.get("agora-selo")) customElements.define("agora-selo", AgoraSelo);

/** Atalho: <agora-selo> como elemento. */
export const selo = (nivel, tamanho = 64, extra = {}) => el("agora-selo", { nivel, tamanho, ...extra });

// ---------- Gravuras ----------

const DE_SPHAERA = "De Sphaera, c. 1470, Biblioteca Estense, Módena · domínio público";
export const GRAVURAS = [
  { arq: "flammarion", alt: "Gravura em madeira: um viajante atravessa o limite do céu e vê as engrenagens do cosmos.", credito: "Gravura de Flammarion, 1888 · domínio público" },
  { arq: "lua", alt: "Miniatura colorida: a Lua num carro puxado por duas mulheres, sobre pescadores e barqueiros.", credito: `Luna, ${DE_SPHAERA}` },
  { arq: "mercurio", alt: "Miniatura colorida: Mercúrio a cavalo, sobre artesãos, escribas e músicos.", credito: `Mercurius, ${DE_SPHAERA}` },
  { arq: "venus", alt: "Miniatura colorida: Vênus num jardim com amantes e músicos.", credito: `Venus, ${DE_SPHAERA}` },
  { arq: "sol", alt: "Miniatura colorida: o Sol no alto, sobre um rei e cenas de corte.", credito: `Sol, ${DE_SPHAERA}` },
  { arq: "marte", alt: "Miniatura colorida: Marte armado a cavalo, sobre cenas de combate.", credito: `Mars, ${DE_SPHAERA}` },
  { arq: "jupiter", alt: "Miniatura colorida: Júpiter a cavalo, sobre juízes, sábios e caçadores.", credito: `Iupiter, ${DE_SPHAERA}` },
  { arq: "saturno", alt: "Miniatura colorida: Saturno idoso com a foice, sobre lavradores e prisioneiros.", credito: `Saturnus, ${DE_SPHAERA}` },
  { arq: "cellarius", alt: "Mapa celeste antigo com as constelações desenhadas como figuras.", credito: "Planisphaerium Arateum, Andreas Cellarius, Harmonia Macrocosmica, 1660 · domínio público" },
].map((g) => ({ ...g, src: `img/gravuras/${g.arq}.webp`, mini: `img/gravuras/${g.arq}-240.webp`, jpg: `img/gravuras/${g.arq}.jpg` }));

/** <picture> com WebP e JPEG de reserva. mini = miniatura de 240 px. */
export function imagemGravura(level, { mini = false, decorativa = false, eager = false } = {}) {
  const g = GRAVURAS[level] ?? GRAVURAS[0];
  return el("picture", {},
    el("source", { srcset: mini ? g.mini : g.src, type: "image/webp" }),
    el("img", { src: g.jpg, alt: decorativa ? "" : g.alt, loading: eager ? "eager" : "lazy", decoding: "async" }));
}

/** Figura com a gravura de um grau e o crédito. */
export function gravura(level, opts = {}) {
  const g = GRAVURAS[level] ?? GRAVURAS[0];
  return el("figure", { class: `gravura${opts.mini ? " gravura-mini" : ""}` }, imagemGravura(level, opts), el("figcaption", {}, g.credito));
}

// ---------- Ornamentos ----------

/** Filete dourado com losango no centro. */
export const filete = () => el("div", { class: "filete-ouro", role: "presentation" });

// ---------- Esqueletos de carregamento ----------

const linha = (w = "100%", h = "1rem") => el("span", { class: "esq esq-linha", style: `width:${w};height:${h}` });
const bloco = (h = "8rem") => el("span", { class: "esq esq-bloco", style: `height:${h}` });

/**
 * Blocos cinza com pulsação lenta, no formato do conteúdo que vai aparecer.
 * tipo: "portal" | "perfil" | "lista" | "sessao" | "tabela" | "texto"
 */
export function esqueleto(tipo = "texto") {
  const box = el("div", { class: `esqueleto esqueleto-${tipo}`, "aria-hidden": "true" });
  const titulo = () => el("div", { class: "esq-grupo" }, linha("6rem", ".75rem"), linha("60%", "2.25rem"), linha("40%", "1rem"));
  if (tipo === "portal") {
    box.append(
      el("div", { class: "esq-topo" }, el("span", { class: "esq esq-circulo" }), titulo()),
      bloco("6rem"),
      el("div", { class: "esq-colunas" },
        el("div", {}, bloco("14rem"), bloco("10rem")),
        el("div", {}, bloco("9rem"), bloco("7rem"), bloco("7rem"))));
  } else if (tipo === "perfil") {
    box.append(el("div", { class: "esq-colunas esq-perfil" },
      el("div", {}, linha("8rem"), linha("7rem"), linha("9rem"), linha("6rem"), linha("8rem")),
      el("div", {}, bloco("13rem"), titulo(), bloco("8rem"))));
  } else if (tipo === "lista") {
    box.append(titulo(), ...Array.from({ length: 3 }, () => bloco("5.5rem")));
  } else if (tipo === "sessao") {
    box.append(titulo(), el("span", { class: "esq esq-circulo esq-grande" }), bloco("6rem"));
  } else if (tipo === "tabela") {
    box.append(titulo(), linha("100%", "2.5rem"), ...Array.from({ length: 6 }, () => linha("100%", "2.75rem")));
  } else {
    box.append(linha("90%"), linha("75%"), linha("82%"));
  }
  return el("div", { class: "carregando-esq", role: "status" }, el("span", { class: "sr-only" }, "Carregando"), box);
}

// ---------- Estado vazio ----------

/**
 * Miniatura de gravura + uma frase + uma ação.
 * acao: { href, label } ou { onclick, label }.
 * @param {{ texto?: string, acao?: { href?: string, onclick?: Function, label: string }, nivel?: number }} [opcoes]
 */
export function vazio({ texto, acao, nivel = 0 } = {}) {
  return el("div", { class: "vazio" },
    el("div", { class: "vazio-gravura" }, imagemGravura(nivel, { mini: true, decorativa: true })),
    el("div", {},
      el("p", { class: "vazio-texto" }, texto),
      acao && (acao.href
        ? el("a", { class: "btn btn-linha btn-pequeno", href: acao.href }, acao.label)
        : el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: acao.onclick }, acao.label))));
}

// ---------- Avisos ----------

/** Aviso discreto no topo da tela, some em 4 segundos (role=status). */
export function toast(message, kind = "ok") {
  // Com um diálogo modal aberto, o aviso vai dentro dele: fora, ficaria escondido atrás do fundo do modal.
  const host = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body;
  let area = host.querySelector(":scope > .toasts");
  if (!area) {
    area = el("div", { class: "toasts", role: "status", "aria-live": "polite" });
    host.append(area);
    // Se o diálogo fechar (ex.: "Salvo." logo antes de fechar), os avisos seguem visíveis na página.
    if (host !== document.body) host.addEventListener("close", () => {
      if (!area.childElementCount) return;
      const naPagina = document.body.querySelector(":scope > .toasts");
      if (naPagina) naPagina.append(...area.children); else document.body.append(area);
    }, { once: true });
  }
  const item = el("p", { class: `toast toast-${kind}` }, icon(kind === "ok" ? "check" : "fechar", "16"), message);
  area.append(item);
  setTimeout(() => item.classList.add("saindo"), 3700);
  setTimeout(() => item.remove(), 4000);
}

// ---------- Revelação ao rolar ----------

let observer = null;
/** Seções com .revela sobem 12 px e aparecem quando entram na tela (sem movimento se o sistema pedir). */
export function revelar(root = document) {
  const itens = root.querySelectorAll(".revela:not(.visivel)");
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    itens.forEach((n) => n.classList.add("visivel"));
    return;
  }
  observer ??= new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("visivel"); observer.unobserve(e.target); }
  }, { rootMargin: "0px 0px -8% 0px", threshold: .05 });
  itens.forEach((n) => observer.observe(n));
}

/** Modo de exemplo (?mock=1): dados fictícios, sem login. */
export const MOCK = new URLSearchParams(location.search).has("mock");

// ---------- Sigilo da Ágora ----------

/** Proporção do desenho (largura / altura) de img/sigilo.png. */
const SIGILO_PROPORCAO = 511 / 728;

/**
 * Sigilo da Ágora (img/sigilo.png, branco sobre transparente) usado como máscara: ganha a cor
 * do texto (currentColor), então fica dourado, marfim ou escuro conforme o lugar.
 * tamanho = altura em px. Abaixo de 40 px é ícone decorativo (escondido dos leitores de tela).
 */
export function sigilo(tamanho = 160, { classe = "" } = {}) {
  const decorativo = tamanho < 40;
  return el("span", {
    class: `sigilo ${classe}`.trim(),
    style: `width:${Math.round(tamanho * SIGILO_PROPORCAO)}px;height:${tamanho}px`,
    role: decorativo ? null : "img",
    "aria-label": decorativo ? null : "Sigilo da Ágora",
    "aria-hidden": decorativo ? "true" : null,
  });
}

// ---------- Sino (Web Audio) ----------

let audio;
/** Toque de sino sintetizado (parciais inarmônicos que decaem devagar). */
export function sino({ volume = .35, duracao = 6 } = {}) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    const t0 = audio.currentTime + .02;
    const saida = audio.createGain();
    saida.gain.value = volume;
    saida.connect(audio.destination);
    for (const [f, g, d] of [[220, .6, 1], [440, .5, .8], [528, .35, .7], [660, .25, .55], [880, .15, .45], [1188, .08, .35]]) {
      const o = audio.createOscillator();
      const e = audio.createGain();
      o.type = "sine";
      o.frequency.value = f;
      e.gain.setValueAtTime(0, t0);
      e.gain.linearRampToValueAtTime(g, t0 + .01);
      e.gain.exponentialRampToValueAtTime(.0001, t0 + duracao * d);
      o.connect(e).connect(saida);
      o.start(t0);
      o.stop(t0 + duracao * d + .05);
    }
  } catch { /* sem áudio: a prática segue em silêncio */ }
}

/**
 * Transliteração simples do grego (sem acentos), para saber como entoar a palavra do grau:
 * ditongos e "γγ" primeiro, depois letra a letra; espírito áspero inicial vira "h" (ou "rh" no ρ).
 */
export function transliterar(texto = "") {
  const pares = [["αυ", "au"], ["ευ", "eu"], ["ηυ", "ēu"], ["ου", "ou"], ["γγ", "ng"], ["γκ", "nk"], ["γξ", "nx"], ["γχ", "nkh"]];
  const letras = { α: "a", β: "b", γ: "g", δ: "d", ε: "e", ζ: "z", η: "ē", θ: "th", ι: "i", κ: "k", λ: "l", μ: "m", ν: "n", ξ: "x",
    ο: "o", π: "p", ρ: "r", σ: "s", ς: "s", τ: "t", υ: "y", φ: "ph", χ: "kh", ψ: "ps", ω: "ō" };
  return texto.normalize("NFD").toLowerCase().split(/(\s+)/).map((p) => {
    const aspirada = /^[αεηιουωρ]{1,2}[̀-̓̕-ͯ]*̔/.test(p);
    let s = p.replace(/[̀-ͯ]/g, "");
    for (const [g, l] of pares) s = s.replaceAll(g, l);
    s = [...s].map((c) => letras[c] ?? c).join("");
    if (aspirada) s = s.startsWith("r") ? `rh${s.slice(1)}` : `h${s}`;
    return s.charAt(0).toUpperCase() + s.slice(1);
  }).join("");
}

export const ehGrego = (texto = "") => /[Ͱ-Ͽἀ-῿]/.test(texto);

/**
 * Vídeos leves (página inicial e página de começar): só a capa até a pessoa clicar, e o player do
 * YouTube não carrega antes. O botão .video-capa traz data-video (o id) e data-titulo (o título do player).
 */
export function ligarVideos(root = document) {
  for (const capa of root.querySelectorAll(".video-capa[data-video]")) {
    capa.addEventListener("click", () => {
      const iframe = document.createElement("iframe");
      iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(capa.getAttribute("data-video"))}?autoplay=1&rel=0`;
      iframe.title = capa.getAttribute("data-titulo") || "Vídeo da Ágora";
      iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      iframe.allowFullscreen = true;
      iframe.className = "video-player";
      capa.replaceWith(iframe);
      iframe.focus();
    });
  }
}

// ---------- Rascunhos: texto que não se perde ----------
// Guarda no aparelho o que a pessoa está escrevendo (some quando o servidor confirma) e
// avisa quem está com gravação pendente quando a página é escondida ou fechada.

/** Rascunho local por chave. Se o armazenamento falhar (aba anônima, cheio), só não guarda. */
export function rascunho(chave) {
  const k = `agora:rascunho:${chave}`;
  return {
    ler() { try { return localStorage.getItem(k); } catch { return null; } },
    guardar(v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* sem armazenamento */ } },
    limpar() { try { localStorage.removeItem(k); } catch { /* sem armazenamento */ } },
  };
}

const pendentes = new Set();
let ouvindoSaida = false;
/**
 * Registra uma gravação pendente: `gravar()` roda já quando a página some (troca de app,
 * tela bloqueada, link aberto) e o navegador pede confirmação antes de fechar a página.
 * Devolve a função que tira o registro.
 */
export function aoSair(gravar) {
  pendentes.add(gravar);
  if (!ouvindoSaida) {
    ouvindoSaida = true;
    const descarregar = () => { for (const f of [...pendentes]) f(); };
    document.addEventListener("visibilitychange", () => { if (document.hidden) descarregar(); });
    addEventListener("pagehide", descarregar);
    addEventListener("beforeunload", (e) => { if (pendentes.size) { descarregar(); e.preventDefault(); e.returnValue = ""; } });
  }
  return () => pendentes.delete(gravar);
}
