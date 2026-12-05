// @ts-check
// Painel: o que as abas usam em comum (RPC que lança o erro, ação com aviso, tabela, select, diálogo,
// data e hora de Brasília) e os papéis de quem entrou. painel.js define os papéis uma vez, na entrada
// (staff_me); as abas só leem. A regra de verdade está no banco: a tela só esconde o que o papel não usa.
import { authMessage, el, gradeLabel, icon, sb, toast } from "./sb.js";
import { vazio } from "./ui.js";

let roles = [];

/** Guarda os papéis de quem entrou. Só painel.js chama, ao abrir o painel. */
export function definirPapeis(r) {
  roles = r ?? [];
}

export const papeis = () => roles;
export const can = (...r) => roles.includes("fundador") || r.some((x) => roles.includes(x));

export const STATUS_PROVA = { rascunho: "rascunho", enviada: "enviada", em_leitura: "em leitura", passa: "passa", ainda_nao: "ainda não" };
const GRAUS = Array.from({ length: 9 }, (_, l) => l);

export async function rpc(name, args = {}) {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw error;
  return data;
}

export async function run(fn, ok) {
  try {
    const r = await fn();
    if (ok) toast(ok);
    return r ?? true;
  } catch (err) {
    toast(authMessage(err), "erro");
    return false;
  }
}

export function table(columns, rows, empty = "Nada por aqui.") {
  if (!rows.length) return vazio({ nivel: 0, texto: empty });
  return el("div", { class: "rolagem" }, el("table", { class: "tabela" },
    el("thead", {}, el("tr", {}, columns.map((c) => el("th", { scope: "col" }, c.label)))),
    el("tbody", {}, rows.map((r) => el("tr", {}, columns.map((c) => el("td", { class: c.class ?? null }, c.render(r))))))));
}

export function select(options, value, attrs = {}) {
  return el("select", attrs, options.map(([v, label]) => el("option", { value: v, selected: String(v) === String(value ?? "") }, label)));
}

export const gradeOptions = (withAll) => [...(withAll ? [["", "Todos os graus"]] : []), ...GRAUS.map((l) => [l, gradeLabel(l)])];

export function dialog(title, body, actions) {
  const dlg = el("dialog", { class: "largo" },
    el("div", { class: "dialogo" },
      el("div", { class: "dialogo-topo" }, el("h2", {}, title),
        el("button", { type: "button", class: "link", "aria-label": "Fechar", onclick: () => dlg.close() }, icon("fechar"))),
      body, actions && el("div", { class: "dialogo-acoes" }, actions)));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

/** Horário de Brasília no formato do input datetime-local. */
export function toLocalInput(iso) {
  if (!iso) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}
