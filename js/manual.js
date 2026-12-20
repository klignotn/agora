// @ts-check
// Manual do Grau I (Grimório dos Sete Selos, Livro I): leitor de PDF na própria página.
// Quem assina abre o livro inteiro; os outros, a prévia de 16 páginas e o convite para assinar.
// São dois arquivos privados no bucket "textos". Quem decide o que a pessoa pode baixar são as
// policies do Storage (20261218000000_manual_grau1.sql): a prévia não contém as outras páginas.
import { apresentarParte } from "./jornada.js";
import { ajustarNavegacao, assinarHref, authMessage, el, icon, requireSession, sb, setGradeAccent, signedUrl } from "./sb.js";

const COMPLETO = "manual/grau-1.pdf";
const PREVIA = "manual/grau-1-previa.pdf";
const TOTAL = 236;

const app = /** @type {HTMLElement} */ (document.getElementById("app"));
await requireSession();
document.getElementById("b-sair")?.addEventListener("click", () => sb.auth.signOut());

const pdfjs = (caminho) => new URL(`../vendor/pdfjs/${caminho}`, import.meta.url).href;

/** Baixa o PDF inteiro (o link assinado vence em 1 hora) e mostra o andamento. */
async function abrir(url, aviso) {
  const lib = await import(pdfjs("pdf.min.mjs"));
  lib.GlobalWorkerOptions.workerSrc = pdfjs("pdf.worker.min.mjs");
  const tarefa = lib.getDocument({ url, disableRange: true, isEvalSupported: false });
  tarefa.onProgress = ({ loaded, total }) => {
    if (total) aviso.textContent = `Abrindo o manual… ${Math.min(100, Math.round((loaded / total) * 100))}%`;
  };
  return await tarefa.promise;
}

/** Uma página: o espaço já nasce no tamanho certo; o desenho só existe perto da tela. */
function criarPagina(doc, n, proporcao) {
  const folha = el("div", { class: "manual-pagina", id: `pagina-${n}`, "data-n": String(n), role: "group", "aria-label": `Página ${n}`, style: `aspect-ratio:${proporcao}` });
  let vez = 0;
  return {
    folha,
    async desenhar() {
      if (folha.firstChild) return;
      const minha = ++vez;
      const canvas = /** @type {HTMLCanvasElement} */ (el("canvas", { "aria-hidden": "true" }));
      const leitura = el("p", { class: "sr-only" });
      folha.append(canvas, leitura);
      const pagina = await doc.getPage(n);
      if (minha !== vez) return;
      const base = pagina.getViewport({ scale: 1 });
      const viewport = pagina.getViewport({ scale: (folha.clientWidth * Math.min(devicePixelRatio || 1, 2)) / base.width });
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await pagina.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      // O texto da página, para os leitores de tela.
      const texto = await pagina.getTextContent();
      leitura.textContent = texto.items.map((i) => i.str + (i.hasEOL ? " " : "")).join("");
    },
    /** Longe da tela, solta a memória do desenho. */
    soltar() { vez++; folha.replaceChildren(); },
  };
}

/** Os títulos do sumário do PDF vêm repetidos ("AberturaAbertura") ou colados ("PRIMEIRA LUAKatharmós"). */
function limparTitulo(t) {
  const meio = t.length / 2;
  if (t.slice(0, meio) === t.slice(meio)) return t.slice(0, meio);
  return t.replace(/^((?:PRIMEIRA|SEGUNDA|TERCEIRA|QUARTA) LUA)(?=\S)/, (m) => `${m[0]}${m.slice(1).toLowerCase()} · `);
}

/** Seletor de capítulos (dois níveis do sumário), para andar por um livro de 236 páginas. */
async function indice(doc) {
  const raiz = await doc.getOutline();
  if (!raiz?.length) return null;
  const opcoes = [];
  const juntar = async (itens, nivel) => {
    for (const item of itens) {
      const destino = typeof item.dest === "string" ? await doc.getDestination(item.dest) : item.dest;
      if (destino) {
        const n = typeof destino[0] === "number" ? destino[0] + 1 : await doc.getPageIndex(destino[0]) + 1;
        opcoes.push(el("option", { value: String(n) }, `${nivel ? "   " : ""}${limparTitulo(item.title)} · ${n}`));
      }
      if (nivel < 1) await juntar(item.items ?? [], nivel + 1);
    }
  };
  await juntar(raiz, 0);
  const campo = /** @type {HTMLSelectElement} */ (el("select", { id: "manual-capitulo" }, el("option", { value: "" }, "Ir para…"), opcoes));
  campo.addEventListener("change", () => {
    if (campo.value) document.getElementById(`pagina-${campo.value}`)?.scrollIntoView();
    campo.value = "";
  });
  return el("div", { class: "manual-indice" }, el("label", { for: "manual-capitulo" }, "Capítulos"), campo);
}

const botaoAssinar = (me) => el("a", { class: "btn", href: assinarHref(me) }, icon("cadeado", "16"), "Assine para ver o material completo");

function trava(me, lidas) {
  return el("section", { class: "manual-trava", "aria-labelledby": "t-trava" },
    icon("cadeado", "24"),
    el("h2", { id: "t-trava" }, "A prévia termina aqui"),
    el("p", {}, `Você leu ${lidas} das ${TOTAL} páginas. O resto do livro traz o Mito da Escada, as quatro luas com as práticas e receitas, a Noite do Segundo Selo, o Livro dos Sonhos e o Florilégio da Lua.`),
    botaoAssinar(me),
    el("a", { class: "link", href: "portal.html" }, "Voltar ao portal"));
}

try {
  const { data: me, error } = await sb.rpc("my_profile");
  if (error) throw error;
  setGradeAccent(me.grade_level);
  ajustarNavegacao(me);
  const completo = Boolean(me.subscribed);
  const aviso = el("p", { class: "secundario", role: "status" }, "Abrindo o manual…");
  const acoes = el("div", { class: "manual-acoes" });
  const paginas = el("div", { class: "manual-paginas" });
  app.replaceChildren(
    el("header", { class: "manual-cabeca" },
      el("p", { class: "rotulo" }, "Manual completo do Grau I"),
      el("h1", {}, "Grimório dos Sete Selos"),
      el("p", { class: "secundario" }, completo ? `Livro I · A Lua · ${TOTAL} páginas` : `Livro I · A Lua · prévia de 16 das ${TOTAL} páginas`),
      acoes, aviso),
    paginas);

  let doc, url;
  try {
    url = await signedUrl("textos", completo ? COMPLETO : PREVIA);
    doc = await abrir(url, aviso);
  } catch (err) {
    console.error("manual:", err);
    throw new Error("Não foi possível abrir o manual agora. Tente de novo em alguns minutos.");
  }
  const primeira = (await doc.getPage(1)).getViewport({ scale: 1 });
  const folhas = new Map();
  for (let n = 1; n <= doc.numPages; n++) folhas.set(String(n), criarPagina(doc, n, `${primeira.width} / ${primeira.height}`));
  paginas.append(...[...folhas.values()].map((f) => f.folha));
  const perto = new IntersectionObserver((entradas) => {
    for (const e of entradas) {
      const f = folhas.get(/** @type {HTMLElement} */ (e.target).dataset.n);
      if (e.isIntersecting) f.desenhar().catch((err) => console.error("manual, página:", err)); else f.soltar();
    }
  }, { rootMargin: "1200px 0px" });
  for (const f of folhas.values()) perto.observe(f.folha);
  aviso.remove();

  if (completo) {
    const seletor = await indice(doc).catch(() => null);
    acoes.append(...[seletor, el("a", { class: "btn btn-linha btn-pequeno", href: url, target: "_blank", rel: "noopener" }, icon("arquivo", "16"), "Abrir o PDF")].filter(Boolean));
  } else {
    acoes.append(botaoAssinar(me));
    app.append(trava(me, doc.numPages));
  }
  apresentarParte("manual", me);
} catch (err) {
  app.replaceChildren(el("div", { class: "manual-trava" }, el("p", { class: "erro", role: "alert" }, authMessage(err)), el("a", { class: "btn btn-linha", href: "portal.html" }, "Voltar ao portal")));
} finally {
  app.removeAttribute("aria-busy");
}
