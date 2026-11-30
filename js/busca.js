// Busca no portal: leituras, cadernos e aulas dos graus abertos para a pessoa, e as anotações e o
// diário dela. Quem filtra é buscar_portal(), no banco, com as mesmas regras de acesso do portal.
import { ajustarNavegacao, authMessage, el, formatDate, gradeLabel, icon, requireSession, sb, setGradeAccent } from "./sb.js";

await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

const form = document.getElementById("busca-form");
const campo = document.getElementById("busca-q");
const status = document.getElementById("busca-status");
const caixa = document.getElementById("busca-resultados");

const GRUPOS = [
  ["leitura", "Leituras"],
  ["caderno", "Cadernos"],
  ["aula", "Aulas"],
  ["anotacao", "Minhas anotações"],
  ["diario", "Diário"],
];
const TRAVA = { subgrau: "Abre num subgrau seguinte", assinatura: "Para assinantes" };

/** Sem acento e em minúsculas, guardando onde cada letra estava no texto original. */
function normalizar(texto) {
  let norm = "";
  const pos = [];
  let i = 0;
  for (const c of texto) {
    const n = c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    for (let k = 0; k < n.length; k++) pos.push(i);
    norm += n;
    i += c.length;
  }
  pos.push(i);
  return { norm, pos };
}

/** O texto com a primeira ocorrência do termo marcada, sem diferença de acento. */
function destacar(texto, termo) {
  if (!texto) return null;
  const { norm, pos } = normalizar(texto);
  const alvo = normalizar(termo).norm;
  const p = alvo ? norm.indexOf(alvo) : -1;
  if (p < 0) return texto;
  const a = pos[p];
  const b = pos[p + alvo.length] ?? texto.length;
  return [texto.slice(0, a), el("mark", {}, texto.slice(a, b)), texto.slice(b)];
}

function cartao(r, termo) {
  const meta = [
    r.tipo !== "diario" && r.grau != null ? gradeLabel(r.grau) : null,
    r.data ? formatDate(r.data) : null,
  ].filter(Boolean).join(" · ");
  const titulo = r.tipo === "leitura" || (r.tipo === "anotacao" && r.autor)
    ? [r.autor && el("span", { class: "item-autor" }, destacar(r.autor, termo)), r.autor && " · ", el("cite", {}, destacar(r.titulo, termo))]
    : destacar(r.titulo, termo);
  return el("li", { class: `busca-item${r.trava ? " bloqueado" : ""}` },
    el("p", { class: "busca-titulo" }, r.href ? el("a", { href: r.href }, titulo) : titulo),
    meta && el("p", { class: "busca-meta" }, meta),
    r.detalhe && el("p", { class: "busca-trecho" }, destacar(r.detalhe, termo)),
    r.trava && el("p", { class: "busca-trava" }, icon("cadeado", "16"), TRAVA[r.trava] ?? "Ainda trancado"));
}

async function buscar(termo, { guardarNaUrl = true } = {}) {
  termo = termo.trim();
  if (termo.length < 3) {
    status.textContent = "Digite pelo menos 3 letras.";
    caixa.replaceChildren();
    return;
  }
  if (guardarNaUrl) {
    const u = new URL(location.href);
    u.searchParams.set("q", termo);
    history.replaceState(null, "", u);
  }
  status.textContent = "Buscando…";
  caixa.setAttribute("aria-busy", "true");
  const { data, error } = await sb.rpc("buscar_portal", { p_termo: termo });
  caixa.removeAttribute("aria-busy");
  if (error) {
    status.textContent = authMessage(error);
    caixa.replaceChildren();
    return;
  }
  const itens = data ?? [];
  if (!itens.length) {
    status.textContent = `Nada encontrado para “${termo}”.`;
    caixa.replaceChildren(el("p", { class: "secundario" }, "Tente outra palavra, só o começo dela ou o nome de um autor."));
    return;
  }
  status.textContent = itens.length === 1 ? "1 resultado." : `${itens.length} resultados.`;
  caixa.replaceChildren(...GRUPOS.map(([tipo, nome]) => {
    const doTipo = itens.filter((r) => r.tipo === tipo);
    if (!doTipo.length) return null;
    return el("section", { class: "busca-grupo", "aria-labelledby": `grupo-${tipo}` },
      el("h2", { id: `grupo-${tipo}` }, nome, el("span", { class: "busca-contagem" }, String(doTipo.length))),
      el("ul", { class: "busca-lista" }, doTipo.map((r) => cartao(r, termo))));
  }).filter(Boolean));
}

try {
  const { data: me } = await sb.rpc("my_profile");
  if (me) {
    setGradeAccent(me.grade_level);
    ajustarNavegacao(me);
  }
} catch {
  // sem o perfil, a busca funciona do mesmo jeito
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  buscar(campo.value);
});
const inicial = new URLSearchParams(location.search).get("q");
if (inicial) {
  campo.value = inicial;
  buscar(inicial, { guardarNaUrl: false });
} else {
  campo.focus();
}
