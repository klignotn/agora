// Perfil do membro: cartão, requisitos do próximo grau, monografias (uma por grau, do I ao VII),
// Cadernos da Ágora, diário, convites, dados pessoais, assinatura, histórico e segurança.
import { authMessage, el, requireSession, sb } from "./sb.js";
import { revelar } from "./ui.js";
import { renderCeuSection, renderFlorilegioSection } from "./perfil-oficio.js";
import { capaDiario, renderDiario } from "./diario.js";
import { apresentarParte } from "./jornada.js";
import { marcarTermos } from "./termos.js";
import { analyses, aoDesenhar, badges, eventos, flor, grade, journal, load, me, offices, perguntaDoMes, refresh, sky, usarSessao } from "./perfil-comum.js";
import { renderCard, renderConquistas, renderInvites, renderProximoGrau } from "./perfil-voce.js";
import { openCurrentMonograph, renderAgoraTexts, renderMonographs } from "./perfil-estudo.js";
import { renderHistory, renderMyData, renderPersonal, renderSecurity, renderSubscription, renderVisibilidade } from "./perfil-conta.js";

const app = document.getElementById("app");
usarSessao(await requireSession());
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

// ---------- Tela ----------

// O perfil em três vistas, uma de cada vez: quem você é e o caminho feito; o arquivo do estudo;
// a conta, por último. O Diário é uma página à parte (perfil.html#diario), sem as abas do perfil:
// a barra de baixo já tem "Diário", e ele não aparece duas vezes.
// O que fazer agora no grau (requisitos do selo, etapas da prática, Caderno do mês) mora no Início;
// os companheiros e os pedidos de companhia, na Conversa.
const VISTAS = [
  { id: "voce", titulo: "Você", desc: "O seu cartão e o caminho feito: o céu que você acende com a prática e as conquistas.",
    secoes: [["cartao", "Cartão"], ["ceu", "Céu, vela e insígnias"], ["conquistas", "Conquistas do tarô"], ["convites", "Convites"]] },
  { id: "estudo", titulo: "Estudo", desc: "O arquivo do seu estudo: os textos que você guardou, as monografias de cada grau e os Cadernos dos graus já abertos.",
    secoes: [["florilegio", "Florilégio"], ["monografias", "Monografias"], ["textos", "Cadernos"]] },
  { id: "conta", titulo: "Conta", desc: "Assinatura, dados pessoais, o que os outros veem, senha e o que a Ágora guarda sobre você.",
    secoes: [["assinatura", "Assinatura"], ["dados", "Dados pessoais"], ["visibilidade", "O que os outros veem"], ["seguranca", "Segurança"], ["historico", "Histórico"], ["meus-dados", "Meus dados"]] },
];
/** #diario, #diario-sonhos… abrem a página do Diário; o resto, o perfil. */
const ehDiario = (hash = location.hash) => /^#diario(-|$)/.test(hash);
let modoDiario = ehDiario();
const SECOES = VISTAS.flatMap((v) => v.secoes);
let vistaAtual = "voce";

/** Céu do grau ao lado da vela (que agora vem do ofício diário), insígnias e selos de etapa. */
function renderVela() {
  return renderCeuSection({ me, sky, badges, offices, eventos });
}

function render() {
  modoDiario = ehDiario();
  document.title = modoDiario ? "Diário · Ágora" : "Meu perfil · Ágora";
  if (modoDiario) return renderPaginaDiario();

  const blocos = {
    cartao: el("section", { id: "cartao", class: "bloco", "aria-label": "Cartão de membro" }, renderCard(), renderProximoGrau()),
    ceu: renderVela(),
    conquistas: renderConquistas(),
    convites: renderInvites(),
    florilegio: renderFlorilegioSection({ flor, refresh: async () => { await refresh(); document.querySelector("#florilegio")?.scrollIntoView(); } }),
    monografias: renderMonographs(),
    textos: renderAgoraTexts(),
    assinatura: renderSubscription(),
    dados: renderPersonal(),
    visibilidade: renderVisibilidade(),
    seguranca: renderSecurity(),
    historico: renderHistory(),
    "meus-dados": renderMyData(),
  };

  // Abas das quatro vistas: na lateral (desktop), com as seções da vista aberta; no topo (celular).
  const nav = el("nav", { class: "perfil-nav", "aria-label": "Seções do perfil" },
    VISTAS.map((v) => el("div", { class: "perfil-nav-grupo", "data-vista": v.id },
      el("button", { type: "button", class: "perfil-nav-titulo", "data-vista": v.id, onclick: () => abrirVista(v.id, { topo: true }) }, v.titulo),
      v.secoes.length > 1 && el("ol", {}, v.secoes.map(([id, label]) => el("li", {},
        el("a", { href: `#${id}`, "data-secao": id, onclick: (e) => { e.preventDefault(); irPara(id); } },
          label)))))));
  const abas = el("div", { class: "perfil-abas", role: "tablist", "aria-label": "Partes do perfil" },
    VISTAS.map((v) => el("button", { type: "button", role: "tab", id: `aba-${v.id}`, "aria-controls": `vista-${v.id}`, "data-vista": v.id,
      onclick: () => abrirVista(v.id, { topo: true }) }, v.titulo)));
  const conteudo = el("div", { class: "perfil-conteudo" },
    VISTAS.map((v) => {
      const vista = el("div", { class: v.secoes.length === 1 ? "perfil-vista vista-unica" : "perfil-vista", id: `vista-${v.id}`, role: "tabpanel", "aria-labelledby": `aba-${v.id}` },
        el("header", { class: "perfil-vista-cabeca" },
          el("h1", {}, v.titulo),
          el("p", { class: "secundario" }, v.desc),
          v.secoes.length > 3 && el("p", { class: "perfil-vista-indice" }, v.secoes.map(([id, label]) =>
            el("a", { href: `#${id}`, onclick: (e) => { e.preventDefault(); irPara(id); } }, label)))),
        v.secoes.map(([id]) => blocos[id]));
      return vista;
    }));
  app.replaceChildren(el("div", { class: "perfil-layout" }, el("aside", { class: "perfil-lado" }, nav), abas, conteudo));
  for (const s of conteudo.querySelectorAll(".perfil-vista > .bloco")) s.classList.add("revela");
  revelar(conteudo);
  abrirVista(vistaAtual);
  acompanharSecoes(nav);
  marcarTermos([...conteudo.querySelectorAll(".perfil-vista > *")]);
}

/** A página do Diário: título, as abas e o campo de escrever logo no alto. */
function renderPaginaDiario() {
  spy?.disconnect();
  const diario = renderDiario({ me, grade: grade(me.grade_level), pergunta: perguntaDoMes, journal, analyses, refresh: async (hash) => {
    if (hash) history.replaceState(null, "", hash);
    await refresh();
  } });
  app.replaceChildren(el("div", { class: "diario-pagina" },
    capaDiario({ me }),
    diario));
  revelar(app);
  dispatchEvent(new Event("agora:vista")); // a navegação global marca "Diário"
}

/** Mostra só a vista pedida e marca a aba. topo: volta ao começo da página. */
function abrirVista(id, { topo = false } = {}) {
  vistaAtual = id;
  for (const v of document.querySelectorAll(".perfil-vista")) v.hidden = v.id !== `vista-${id}`;
  for (const b of document.querySelectorAll(".perfil-abas [role=tab]")) b.setAttribute("aria-selected", String(b.dataset.vista === id));
  for (const g of document.querySelectorAll(".perfil-nav-grupo")) g.classList.toggle("aberto", g.dataset.vista === id);
  for (const b of document.querySelectorAll(".perfil-nav-titulo")) b.setAttribute("aria-current", b.dataset.vista === id ? "page" : "false");
  if (topo) {
    history.replaceState(null, "", `#${VISTAS.find((v) => v.id === id).secoes[0][0]}`);
    window.scrollTo({ top: 0 });
  }
  dispatchEvent(new Event("agora:vista")); // a navegação global marca Diário ou Perfil
}

/** Abre a vista da seção (ou da sub-âncora, como #diario-sonhos) e rola até ela. */
function irPara(hash) {
  // Trocar entre o Diário e o perfil (pela barra de baixo, na mesma página) redesenha a tela.
  if (ehDiario(`#${hash}`) !== modoDiario) { render(); window.scrollTo({ top: 0 }); apresentarParte(modoDiario ? "diario" : "vela", me); return true; }
  if (modoDiario) { render(); return true; } // #diario-sonhos etc.: abre a aba pedida
  // Endereços antigos (e-mails, favoritos) de seções que mudaram de lugar.
  const LEVADAS = { requisitos: "portal.html#requisitos", "selos-etapa": "portal.html#selos-etapa", companheiros: "#visibilidade" };
  if (LEVADAS[hash]?.startsWith("portal")) { location.replace(LEVADAS[hash].replace("#", `${location.search}#`)); return true; }
  if (LEVADAS[hash]) hash = LEVADAS[hash].slice(1);
  const alvo = document.getElementById(hash);
  if (!alvo) return false;
  const vista = alvo.closest(".perfil-vista");
  if (vista) abrirVista(vista.id.replace(/^vista-/, ""));
  history.replaceState(null, "", `#${hash}`);
  // A primeira seção da vista abre no topo da página, com o cabeçalho da vista à vista.
  if (vista && vista.querySelector(":scope > .bloco") === alvo) window.scrollTo({ top: 0 }); else alvo.scrollIntoView();
  return true;
}
addEventListener("hashchange", () => irPara(location.hash.slice(1)));

/** Marca na navegação a seção que está na tela. */
let spy;
function acompanharSecoes(nav) {
  spy?.disconnect();
  if (!("IntersectionObserver" in window)) return;
  spy = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      for (const a of nav.querySelectorAll("a")) {
        if (a.dataset.secao === e.target.id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
      }
    }
  }, { rootMargin: "-30% 0px -60% 0px" });
  for (const [id] of SECOES) { const s = document.getElementById(id); if (s) spy.observe(s); }
}

// ---------- Início (no fim do arquivo, depois de todas as declarações) ----------

try {
  aoDesenhar(render);
  await load();
  render();
  if (location.hash && !modoDiario) irPara(decodeURIComponent(location.hash.slice(1)));
  // Botão "Abrir o rascunho" do portal: perfil.html?monografia=abrir#monografias
  if (new URLSearchParams(location.search).get("monografia") === "abrir") {
    history.replaceState(null, "", `perfil.html${location.hash}`);
    openCurrentMonograph();
  } else apresentarParte(modoDiario ? "diario" : "vela", me);
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
