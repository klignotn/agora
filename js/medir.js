// @ts-check
/**
 * Microsoft Clarity: grava cliques, rolagem e navegação para a equipe ver onde o site atrapalha.
 * - Só nas páginas que carregam este arquivo (a lista está em supabase/functions/_shared/site_test.ts). Nunca no perfil,
 *   no diário, na meditação, nas conversas, no login, no pagamento nem nos pedidos.
 * - No portal, só a navegação: o <html> traz data-clarity-mask, e os textos, as fotos, os rótulos e os links saem
 *   trocados por pontos, porque o que cada um estuda aqui é pessoal.
 * - Sem perguntar e sem identificar: sem consentimento de medição, o Clarity não grava cookies e cada página é uma
 *   gravação solta. Não troque analytics_Storage para "granted" sem voltar a pedir permissão.
 * - No portal, só depois do aviso da política nova, como ela promete no item 9.
 * - Quem quiser desliga em privacidade.html; navegador com Global Privacy Control já fica de fora.
 * - Sem uso para anúncios (ad_Storage negado).
 * Liga com clarityId em config.js; vazio, nada acontece.
 */
const w = /** @type {any} */ (window);
const PORTAL = document.documentElement.hasAttribute("data-clarity-mask");
const ABERTAS = "agora:medir", NO_PORTAL = "agora:medir-portal", CHAVE = PORTAL ? NO_PORTAL : ABERTAS;

const ler = (chave = CHAVE) => { try { return localStorage.getItem(chave); } catch { return null; } };
/** @param {"sim" | "nao"} v */
const guardar = (v, chave = CHAVE) => { try { localStorage.setItem(chave, v); } catch { /* sem armazenamento, vale só para esta página */ } };
const GPC = Boolean(/** @type {any} */ (navigator).globalPrivacyControl);
/** Nas páginas abertas grava até a pessoa desligar; no portal, só depois do aviso ("sim"). */
const ligada = (chave = CHAVE) => { const v = ler(chave); return v === "sim" || (v === null && chave === ABERTAS && !GPC); };

/** @param {string} tag @param {Record<string, string>} attrs @param {...(Node | string)} filhos */
function cria(tag, attrs, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...filhos);
  return e;
}
/** @param {string} texto @param {() => void} aoClicar */
function botao(texto, aoClicar) {
  const b = cria("button", { type: "button", class: "btn btn-linha btn-pequeno" }, texto);
  b.addEventListener("click", aoClicar);
  return b;
}

/**
 * O Clarity lê o endereço da página anterior inteiro. Quando ela é nossa, vai só o caminho: os parâmetros levam
 * código de pedido, de conversa, de convite...
 */
function limparAnterior() {
  const r = document.referrer;
  if (r.startsWith(`${location.origin}/`)) Object.defineProperty(document, "referrer", { configurable: true, get: () => r.split(/[?#]/)[0] });
}

/** O Clarity nunca esconde o título da aba, e no portal ele diz o que a pessoa lê: com a gravação ligada, fica só o nome da página. */
function limparTitulo() {
  const pagina = location.pathname.replace(/^\/|\.html$/g, "");
  document.title = `${pagina.charAt(0).toUpperCase()}${pagina.slice(1)} · Ágora`;
  Object.defineProperty(document, "title", { configurable: true, get: () => document.querySelector("title")?.textContent ?? "", set: () => {} });
}

/** @param {string} id */
function ligar(id) {
  if (w.clarity) return;
  limparAnterior();
  if (PORTAL) limparTitulo();
  // Código da aba, que ligaria uma página à outra. Com os cookies desligados no painel ele nem nasce; isto garante.
  try { sessionStorage.removeItem("_cltk"); } catch { /* sem armazenamento */ }
  w.clarity = function () { (w.clarity.q = w.clarity.q || []).push(arguments); };
  w.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "denied" });
  document.head.append(cria("script", { src: `https://www.clarity.ms/tag/${id}`, async: "" }));
}

/** @param {string} id */
function avisar(id) {
  const aviso = cria("section", { class: "medir-aviso", "aria-label": "Aviso de privacidade" },
    cria("p", {}, cria("strong", {}, "Atualizamos a política de privacidade."),
      " Para achar o que atrapalha, gravamos os cliques e a rolagem no portal, sem textos, nomes nem fotos. Nunca o que você escreve, nem o perfil, o diário e as conversas. ",
      cria("a", { href: "/privacidade.html#medir" }, "Ler ou desligar")),
    cria("div", { class: "medir-acoes" }, botao("Entendi", () => { guardar("sim"); aviso.remove(); removeEventListener("resize", subir); ligar(id); })));
  // No celular, o menu do portal fica preso embaixo: o aviso fica acima dele.
  const subir = () => { const b = document.querySelector(".nav-links"); aviso.style.bottom = `${b && getComputedStyle(b).position === "fixed" ? b.getBoundingClientRect().height : 0}px`; };
  document.body.append(aviso);
  subir();
  addEventListener("resize", subir);
}

/** Em privacidade.html: mostra como está e deixa mudar. @param {HTMLElement} alvo */
function controle(alvo) {
  alvo.replaceChildren(...[[ABERTAS, "Páginas abertas", "nas páginas abertas"], [NO_PORTAL, "Portal", "no portal"]].map(([chave, nome, onde]) => {
    const v = ler(chave), sim = ligada(chave), espera = v === null && !sim;
    const trocar = (/** @type {"sim" | "nao"} */ novo) => { guardar(novo, chave); controle(alvo); };
    return cria("div", {},
      cria("p", { role: "status" }, cria("strong", {}, `${nome}: `), sim ? "a gravação está ligada neste navegador." : !espera ? "a gravação está desligada neste navegador."
        : GPC ? "o seu navegador pede para não ser rastreado, então nada é gravado." : "a gravação só começa depois do aviso que aparece no portal."),
      sim || (espera && !GPC) ? botao(`Desligar ${onde}`, () => trocar("nao")) : botao(`Ligar ${onde}`, () => trocar("sim")));
  }));
}

const alvo = document.getElementById("medir-escolha");
const id = String(w.AGORA_CONFIG?.clarityId ?? "");
const parametros = new URLSearchParams(location.search);
// Busca do Mercado (?q=): o que a pessoa procura aparece no endereço e no título, então essa tela não é gravada.
const fora = parametros.has("mock") || parametros.has("q");
if (alvo) controle(alvo);
else if (/^[a-z0-9]{6,20}$/i.test(id) && location.hostname === "novaagora.org" && !fora) {
  if (ligada()) ligar(id);
  else if (PORTAL && ler() === null && !GPC) {
    // Com uma janela aberta (o aceite da idade, a leitura do dia, a passagem de grau), espera ela fechar.
    const mostra = () => { setTimeout(() => document.querySelector('dialog[open], [aria-modal="true"]') ? mostra() : avisar(id), 1500); };
    if (document.readyState === "complete") mostra(); else addEventListener("load", mostra, { once: true });
  }
}
