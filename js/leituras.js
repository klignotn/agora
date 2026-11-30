// Arquivo das leituras do dia (leituras.html): as leituras dos dias anteriores, com filtro por
// planeta e busca por palavra, para quem assina. Cada leitura abre na tela de leitura do ofício, com
// "Pergunte ao texto" embaixo. Quem não assina vê os títulos das últimas sete e o convite.
// Os dados vêm de leituras_arquivo() e leitura_arquivo(), que já filtram por assinatura.
import { ajustarNavegacao, authMessage, el, icon, requireSession, sb, setGradeAccent, toast } from "./sb.js";
import { abrirLeitura, dataLonga, diaDoPlaneta, PLANETAS } from "./oficio.js";
import { caixaPergunta } from "./perguntar.js";
import { vazio } from "./ui.js";

const app = document.getElementById("app");
await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

let me, assinante = false;
const filtro = { planeta: "", termo: "" };
const assinarHref = () => `assinar.html?${new URLSearchParams({ email: me.email ?? "", name: me.name ?? "" })}`;

const lista = el("ol", { class: "arquivo-lista", "aria-live": "polite" });
const mais = el("button", { type: "button", class: "btn btn-linha btn-pequeno", hidden: true }, "Ver leituras mais antigas");
const status = el("p", { class: "ajuda", role: "status" });

async function abrir(item) {
  const { data, error } = await sb.rpc("leitura_arquivo", { p_date: item.date });
  if (error) return toast(authMessage(error), "erro");
  if (!data) return toast("Esta leitura não está mais no arquivo.", "erro");
  abrirLeitura(data, { extra: caixaPergunta({ me, fonte: "leitura", ref: data.date, assinarHref: assinarHref() }) });
}

function linha(item) {
  const p = PLANETAS[item.planet];
  const rotulo = `${dataLonga(item.date)} · ${diaDoPlaneta(item.planet)} ${p?.simbolo ?? ""}`;
  if (!assinante) {
    return el("li", { class: "arquivo-item trancado" },
      el("p", { class: "rotulo" }, rotulo),
      el("p", { class: "arquivo-titulo" }, icon("cadeado", "16"), " ", item.title));
  }
  return el("li", { class: "arquivo-item" },
    el("button", { type: "button", class: "arquivo-abrir", onclick: () => abrir(item) },
      el("span", { class: "rotulo" }, rotulo),
      el("span", { class: "arquivo-titulo" }, item.title),
      item.context && el("span", { class: "secundario arquivo-contexto" }, item.context)));
}

async function carregar({ continuar = false } = {}) {
  const ultimo = continuar ? lista.lastElementChild?.dataset.date : null;
  status.textContent = "Carregando…";
  const { data, error } = await sb.rpc("leituras_arquivo", {
    p_planeta: filtro.planeta || null, p_termo: filtro.termo || null, p_antes: ultimo || null, p_limite: 30,
  });
  if (error) { status.textContent = authMessage(error); return; }
  assinante = Boolean(data?.assinante);
  const itens = data?.itens ?? [];
  if (!continuar) lista.replaceChildren();
  for (const i of itens) { const li = linha(i); li.dataset.date = i.date; lista.append(li); }
  mais.hidden = !assinante || itens.length < 30;
  status.textContent = lista.childElementCount ? ""
    : filtro.termo || filtro.planeta ? "Nenhuma leitura com esse filtro." : "Ainda não há leituras anteriores.";
}

function render() {
  const busca = el("input", { id: "arq-termo", type: "search", placeholder: "Ex.: Sêneca, lua, porta", maxlength: "60" });
  const planeta = el("select", { id: "arq-planeta" },
    el("option", { value: "" }, "Todos os dias"),
    Object.entries(PLANETAS).map(([k, p]) => el("option", { value: k }, `${p.simbolo} ${p.dia}, ${p.nome}`)));
  const form = el("form", { class: "arquivo-filtro", role: "search", onsubmit: (e) => {
    e.preventDefault();
    filtro.termo = busca.value.trim();
    filtro.planeta = planeta.value;
    carregar();
  } },
    el("div", {}, el("label", { for: "arq-termo" }, "Buscar nas leituras"), busca),
    el("div", {}, el("label", { for: "arq-planeta" }, "Dia"), planeta),
    el("button", { type: "submit", class: "btn btn-pequeno" }, "Filtrar"));
  planeta.addEventListener("change", () => form.requestSubmit());
  mais.addEventListener("click", () => carregar({ continuar: true }));

  const convite = !assinante && el("section", { class: "bloco magia-convite" },
    el("p", { class: "secundario prosa" }, "A leitura de cada dia fica aberta só no dia dela. Quem assina guarda o acesso a todas as anteriores, com busca, e pode perguntar ao texto."),
    el("a", { class: "btn", href: assinarHref() }, "Assinar"));

  app.replaceChildren(el("div", { class: "arquivo" },
    el("header", { class: "magia-cabeca" },
      el("p", { class: "rotulo" }, assinante ? "Para assinantes" : el("span", {}, icon("cadeado", "16"), " Para assinantes")),
      el("h1", {}, "Arquivo das leituras"),
      el("p", { class: "secundario prosa" }, "As leituras dos dias que passaram, uma por dia, cada uma escolhida para o planeta que regia o dia. A de hoje está no ",
        el("a", { class: "link link-ouro", href: "portal.html#oficio" }, "ofício"), ".")),
    convite,
    assinante && form,
    lista, status, mais));
}

try {
  const p = await sb.rpc("my_profile");
  if (p.error) throw p.error;
  me = p.data;
  setGradeAccent(me.grade_level);
  ajustarNavegacao(me);
  assinante = Boolean(me.subscribed);
  render();
  await carregar();
  // A primeira resposta diz se a conta assina de fato (o perfil pode estar desatualizado).
  if (assinante !== Boolean(me.subscribed)) { render(); await carregar(); }
} catch (err) {
  app.replaceChildren(vazio({ nivel: 1, texto: authMessage(err), acao: { href: "portal.html", label: "Voltar ao portal" } }));
} finally {
  app.removeAttribute("aria-busy");
}
