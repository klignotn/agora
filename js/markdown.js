// @ts-check
// Markdown simples dos Cadernos, montado como DOM (nunca innerHTML com o texto).
// Suporta: ## e ### títulos, parágrafos, > citação (linha "— " vira a fonte), listas "- " e "1. ",
// tabelas com cabeçalho, "---" (filete dourado), **negrito** e *itálico*.
import { el } from "./ui.js";

/** **negrito** e *itálico* dentro de uma linha. */
function inline(texto) {
  const out = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*/g;
  let i = 0;
  for (let m; (m = re.exec(texto));) {
    if (m.index > i) out.push(texto.slice(i, m.index));
    out.push(m[1] != null ? el("strong", {}, m[1]) : el("em", {}, m[2]));
    i = m.index + m[0].length;
  }
  if (i < texto.length) out.push(texto.slice(i));
  return out;
}

const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Devolve { nos, secoes: [{ id, titulo }] }. */
export function markdown(md) {
  const linhas = md.replace(/\r/g, "").split("\n");
  const nos = [];
  const secoes = [];
  let i = 0;
  const vazia = (l) => !l || !l.trim();
  while (i < linhas.length) {
    const l = linhas[i];
    if (vazia(l)) { i += 1; continue; }
    let m;
    if ((m = l.match(/^(#{2,3})\s+(.*)$/))) {
      const titulo = m[2].trim();
      const id = slug(titulo);
      if (m[1] === "##") secoes.push({ id, titulo });
      nos.push(el(m[1] === "##" ? "h2" : "h3", { id }, inline(titulo)));
      i += 1;
    } else if (/^---+\s*$/.test(l)) {
      nos.push(el("div", { class: "filete-ouro", role: "presentation" }));
      i += 1;
    } else if (l.startsWith(">")) {
      const partes = [];
      while (i < linhas.length && linhas[i].startsWith(">")) { partes.push(linhas[i].replace(/^>\s?/, "")); i += 1; }
      const fonte = partes.length > 1 && partes.at(-1).startsWith("— ") ? partes.pop().slice(2) : null;
      nos.push(el("blockquote", {}, el("p", {}, inline(partes.join(" "))), fonte && el("cite", {}, fonte)));
    } else if (l.startsWith("|")) {
      const rows = [];
      while (i < linhas.length && linhas[i].startsWith("|")) { rows.push(linhas[i]); i += 1; }
      const celulas = (r) => r.replace(/^\||\|\s*$/g, "").split("|").map((c) => c.trim());
      const cab = celulas(rows[0]);
      const corpo = rows.slice(rows[1] && /^\|[\s:|-]+\|?$/.test(rows[1]) ? 2 : 1).map(celulas);
      nos.push(el("div", { class: "tabela-caderno-rolagem" }, el("table", { class: `tabela-caderno colunas-${cab.length}` },
        el("thead", {}, el("tr", {}, cab.map((c) => el("th", { scope: "col" }, inline(c))))),
        el("tbody", {}, corpo.map((r) => el("tr", {}, r.map((c, k) => el("td", { "data-rotulo": cab[k] }, inline(c)))))))));
    } else if (/^(- |\d+\. )/.test(l)) {
      const ordenada = /^\d+\. /.test(l);
      const itens = [];
      while (i < linhas.length && (ordenada ? /^\d+\. /.test(linhas[i]) : /^- /.test(linhas[i]))) {
        itens.push(linhas[i].replace(/^(- |\d+\. )/, ""));
        i += 1;
      }
      nos.push(el(ordenada ? "ol" : "ul", {}, itens.map((t) => el("li", {}, inline(t)))));
    } else {
      const partes = [];
      while (i < linhas.length && !vazia(linhas[i]) && !/^(#{2,3}\s|>|\||- |\d+\. |---)/.test(linhas[i])) { partes.push(linhas[i]); i += 1; }
      nos.push(el("p", {}, inline(partes.join(" "))));
    }
  }
  return { nos, secoes };
}
