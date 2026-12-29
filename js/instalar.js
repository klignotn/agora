// @ts-check
// "Instalar o app": pôr a Ágora na tela do celular (o site já é instalável: site.webmanifest).
// No Chrome, no Edge e no Samsung Internet o navegador avisa quando dá para instalar com um toque
// (beforeinstallprompt), e o botão usa isso. Nos outros, e no iPhone, o botão abre o passo a passo.
// O cartão do Início só aparece em celular e tablet; "Agora não" o esconde por 30 dias neste
// aparelho, e "Já instalei" (ou a instalação pelo botão), de vez.
import { el, icon, toast } from "./ui.js";

const CHAVE = "agora:app";
const DIAS = 30;
const ENDERECO = "novaagora.org";

/** O pedido de instalação que o navegador entrega; vale para um toque só. @type {any} */
let pedido = null;
/** Os cartões abertos na página, para tirar quando o app for instalado. @type {Set<HTMLElement>} */
const cartoes = new Set();

const ua = () => navigator.userAgent;
export const ehIOS = () => /iP(hone|ad|od)/.test(ua()) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const ehAndroid = () => /Android/.test(ua());

/** A página já está aberta como app, pela tela de início. */
export const instalada = () => Boolean(window.matchMedia?.("(display-mode: standalone)").matches
  || /** @type {any} */ (navigator).standalone === true);

/** O navegador de dentro do Instagram, do Facebook e afins não instala nada. */
const dentroDeOutroApp = () => /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|BytedanceWebview|; wv\)/.test(ua());

const ler = () => { try { return localStorage.getItem(CHAVE); } catch { return null; } };
const guardar = (/** @type {string} */ v) => { try { localStorage.setItem(CHAVE, v); } catch { /* sem armazenamento */ } };
const escondido = () => { const v = ler(); return v === "instalado" || Number(v || 0) > Date.now(); };

function feito() {
  guardar("instalado");
  for (const c of cartoes) c.remove();
  cartoes.clear();
}

window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); pedido = e; });
window.addEventListener("appinstalled", () => {
  pedido = null;
  feito();
  toast("Pronto. A Ágora está na sua tela inicial.");
});

// ---------- O passo a passo ----------

const tecla = (/** @type {string} */ nome) => el("span", { class: "instalar-tecla", "aria-hidden": "true" }, icon(nome, "16"));
const forte = (/** @type {string} */ t) => el("strong", {}, t);

/** @returns {Record<string, { nome: string, passos: any[][], nota: string }>} */
function roteiros() {
  const samsung = /SamsungBrowser/.test(ua());
  return {
    android: {
      nome: "Android",
      passos: samsung
        ? [["Toque no menu, os três risquinhos no canto de baixo."],
          ["Toque em ", forte("Adicionar página a"), " e escolha ", forte("Tela inicial"), "."],
          ["Confirme. O ícone da Ágora aparece junto dos seus outros apps."]]
        : [["Abra ", forte(ENDERECO), " no Chrome e toque nos três pontinhos ", tecla("menu"), ", no alto da tela."],
          ["Toque em ", forte("Adicionar à tela inicial"), " ou em ", forte("Instalar app"), "."],
          ["Confirme em ", forte("Instalar"), ". O ícone da Ágora aparece junto dos seus outros apps."]],
      nota: "Não ocupa quase nada do celular e se atualiza sozinho.",
    },
    iphone: {
      nome: "iPhone e iPad",
      passos: [["Abra ", forte(ENDERECO), " no Safari e toque em Compartilhar ", tecla("compartilhar"), ". Não achou? Toque antes nos três pontinhos."],
        ["Desça a lista e toque em ", forte("Adicionar à Tela de Início"), " ", tecla("adicionar"), "."],
        ["Toque em ", forte("Adicionar"), ". Abra a Ágora pelo ícone novo."]],
      nota: "Na primeira vez, o app pede o seu e-mail e a sua senha. Depois, você já entra direto.",
    },
  };
}

/** Abre o passo a passo, já na aba do aparelho da pessoa. */
export function abrirPassos() {
  const todos = roteiros();
  const lista = el("ol", { class: "instalar-passos" });
  const nota = el("p", { class: "ajuda" });
  const abas = Object.entries(todos).map(([id, r]) => el("button", { type: "button", onclick: () => mostrar(id) }, r.nome));
  const mostrar = (/** @type {string} */ id) => {
    abas.forEach((b, i) => b.setAttribute("aria-pressed", String(Object.keys(todos)[i] === id)));
    lista.replaceChildren(...todos[id].passos.map((p) => el("li", {}, el("span", {}, ...p))));
    nota.textContent = todos[id].nota;
  };
  mostrar(ehIOS() ? "iphone" : "android");

  const celular = ehIOS() || ehAndroid();
  const copiar = el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
    try { await navigator.clipboard.writeText(`https://${ENDERECO}/portal`); toast("Endereço copiado."); } catch { toast(`Digite no navegador: ${ENDERECO}`); }
  } }, "Copiar o endereço");
  const aviso = dentroDeOutroApp()
    ? el("div", { class: "instalar-aviso" },
      el("p", {}, `Você está no navegador de outro aplicativo, que não deixa instalar. Copie o endereço e abra no ${ehIOS() ? "Safari" : "Chrome"}.`), copiar)
    : !celular && el("p", { class: "secundario" }, "Siga estes passos no celular em que você quer a Ágora.");

  const dlg = /** @type {HTMLDialogElement} */ (el("dialog", { class: "instalar", "aria-labelledby": "t-instalar" },
    el("div", { class: "instalar-topo" },
      el("img", { src: "/img/icone-192.png", alt: "", width: "56", height: "56" }),
      el("h2", { id: "t-instalar" }, "Ágora na tela inicial"),
      el("button", { type: "button", class: "link", "aria-label": "Fechar", onclick: () => dlg.close() }, icon("fechar", "20"))),
    aviso || null,
    el("div", { class: "abas", role: "group", "aria-label": "Seu aparelho" }, abas),
    lista, nota,
    el("div", { class: "instalar-acoes" },
      el("button", { type: "button", class: "btn", onclick: () => dlg.close() }, "Entendi"),
      celular && el("button", { type: "button", class: "link", onclick: () => { feito(); dlg.close(); } }, "Já instalei"))));
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

/** Instala com um toque, se o navegador deixar; senão, mostra os passos. */
async function instalar() {
  if (!pedido) return abrirPassos();
  const p = pedido;
  pedido = null;
  try {
    await p.prompt();
    await p.userChoice;   // a resposta "sim" chega pelo appinstalled
  } catch {
    abrirPassos();
  }
}

/** O botão sozinho, para usar dentro de outras telas. Não aparece para quem já abriu pelo app. */
export function botaoInstalar(classe = "btn btn-linha btn-pequeno") {
  return instalada() ? null : el("button", { type: "button", class: classe, onclick: instalar }, "Instalar o app");
}

/** O cartão do Início, só no celular e no tablet. @returns {HTMLElement | null} */
export function cartaoInstalar() {
  if (instalada() || escondido() || !(ehIOS() || ehAndroid())) return null;
  for (const c of cartoes) c.remove();
  cartoes.clear();
  const cartao = el("aside", { class: "instalar-cartao", "aria-label": "Instalar o app" },
    el("img", { src: "/img/icone-192.png", alt: "", width: "52", height: "52" }),
    el("div", { class: "instalar-texto" },
      el("p", { class: "instalar-titulo" }, "A Ágora na sua tela inicial"),
      el("p", { class: "secundario" }, "Abre direto no portal, em tela cheia, e pode avisar a hora do ofício.")),
    el("div", { class: "instalar-cartao-acoes" },
      botaoInstalar("btn btn-pequeno"),
      el("button", { type: "button", class: "link", onclick: () => {
        guardar(String(Date.now() + DIAS * 86400000));
        cartoes.delete(cartao);
        cartao.remove();
      } }, "Agora não")));
  cartoes.add(cartao);
  return cartao;
}
