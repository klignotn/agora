// Painel da equipe: login pelo Supabase Auth e abas por papel.
// Papéis: fundador (tudo), acolhimento, escada, ritos, membros, mercado. As regras valem no banco (RLS e
// funções staff_*); a tela só esconde o que o papel não pode usar.
// Cada aba fica num módulo painel-*.js, carregado quando é aberta; o que elas usam em comum (RPC,
// tabela, diálogo, os papéis de quem entrou) fica em painel-comum.js.
import { authMessage, el, sb } from "./sb.js";
import { esqueleto } from "./ui.js";
import { can, definirPapeis, papeis, rpc, run } from "./painel-comum.js";

const app = document.getElementById("app");
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

const { data: { session } } = await sb.auth.getSession();
if (!session) location.replace(`entrar.html?volta=${encodeURIComponent("admin.html")}`);
sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") location.replace("entrar.html"); });

// ---------- Entrada: papéis ----------

async function start() {
  const me = await rpc("staff_me");
  definirPapeis(me.roles);
  if (!papeis().length) return renderNoAccess(me);
  renderShell();
}

function renderNoAccess(me) {
  const blocks = [el("p", { class: "rotulo" }, "Painel da equipe"), el("h1", {}, "Acesso da equipe")];
  if (me.claimable && !me.founder_exists) {
    const code = el("input", { id: "codigo-fundador", type: "text", autocomplete: "off", placeholder: "FUNDADOR-XXXXXXXXXX" });
    blocks.push(
      el("p", { class: "secundario prosa" }, "Ainda não há fundador. Se você é o fundador, digite o código de uso único para assumir o painel."),
      el("form", { class: "formulario form-curto", onsubmit: async (e) => {
        e.preventDefault();
        if (await run(() => rpc("claim_founder", { p_code: code.value }), "Pronto: você é o fundador.")) start();
      } }, el("div", {}, el("label", { for: "codigo-fundador" }, "Código"), code),
      el("button", { type: "submit", class: "btn" }, "Assumir como fundador")));
  } else {
    blocks.push(el("p", { class: "secundario prosa" }, "Sua conta não faz parte da equipe. Se deveria, peça ao fundador para te dar um papel no painel."));
  }
  app.replaceChildren(el("section", { class: "bloco" }, blocks));
}

// [id, rótulo, papéis que veem a aba (o fundador vê todas), como abrir]
const TABS = [
  ["membros", "Membros", ["membros", "acolhimento"], (area) => import("./painel-membros.js").then((m) => m.renderMembrosAdmin(area))],
  ["provas", "Provas", ["escada"], (area) => import("./painel-provas.js").then((m) => m.renderProvasAdmin(area))],
  ["conteudo", "Conteúdo", ["escada", "ritos"], (area) => import("./painel-conteudo.js").then((m) => m.renderConteudoAdmin(area))],
  ["oficio", "Ofício", ["escada", "ritos"], (area) => import("./painel-oficio.js").then((m) => m.renderOficioAdmin(area))],
  ["atividade", "Atividade", ["membros", "acolhimento"], (area) => import("./painel-atividade.js").then((m) => m.renderAtividadeAdmin(area))],
  ["assiduidade", "Assiduidade", ["membros", "acolhimento"], (area) => import("./painel-membros.js").then((m) => m.renderAssiduidadeAdmin(area))],
  ["emails", "E-mails", ["membros", "acolhimento"], (area) => import("./painel-emails.js").then((m) => m.renderEmailsAdmin(area))],
  ["turmas", "Turmas", ["acolhimento", "ritos"], (area) => import("./painel-turmas.js").then((m) => m.renderTurmasAdmin(area))],
  // Só o fundador: preços, pagamentos, cupons e bolsas.
  ["assinaturas", "Assinaturas", [], (area) => import("./painel-financeiro.js").then((m) => m.renderAssinaturasAdmin(area))],
  ["livros", "Livros impressos", ["membros"], (area) => import("./painel-assinantes.js").then((m) => m.renderLivrosAdmin(area))],
  ["circulos", "Círculos", ["escada"], (area) => import("./painel-assinantes.js").then((m) => m.renderCirculosAdmin(area))],
  ["mural", "Mural", ["acolhimento"], (area) => import("./painel-mural.js").then((m) => m.renderMuralAdmin(area))],
  // Níveis: tutorias VIP, rodas do Círculo e devolutivas. Cursos: candidaturas, revisão e vendas.
  ["niveis", "Níveis", ["acolhimento", "escada"], (area) => import("./painel-niveis.js").then((m) => m.renderNiveisAdmin(area))],
  ["cursos", "Cursos", ["escada"], (area) => import("./painel-cursos.js").then((m) => m.renderCursosAdmin(area))],
  // Bancas, anúncios, pedidos com problema e números do Mercado; os repasses, só o fundador.
  ["mercado", "Mercado", ["mercado"], (area) => import("./painel-mercado.js").then((m) => m.renderMercadoAdmin(area))],
  // Só o fundador: indicações, presentes, e-mails das fontes e o funil por evento.
  ["captacao", "Captação", [], (area) => import("./painel-niveis.js").then((m) => m.renderCaptacaoAdmin(area))],
  ["financeiro", "Financeiro", [], (area) => import("./painel-financeiro.js").then((m) => m.renderFinanceiroAdmin(area))],
  ["equipe", "Equipe", [], (area) => import("./painel-equipe.js").then((m) => m.renderEquipeAdmin(area))],
];

function renderShell() {
  const visible = TABS.filter(([, , r]) => can(...r));
  const area = el("div", { class: "painel-area" });
  const tabs = el("div", { class: "abas", role: "tablist", "aria-label": "Seções do painel" });
  const open = (id) => {
    const tab = visible.find((t) => t[0] === id) ?? visible[0];
    for (const b of tabs.children) b.setAttribute("aria-selected", String(b.dataset.tab === tab[0]));
    tabs.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
    history.replaceState(null, "", `#${tab[0]}`);
    area.replaceChildren(esqueleto("tabela"));
    tab[3](area).catch((err) => area.replaceChildren(el("p", { class: "erro" }, authMessage(err))));
  };
  for (const [id, label] of visible) {
    tabs.append(el("button", { type: "button", role: "tab", "data-tab": id, onclick: () => open(id) }, label));
  }
  app.replaceChildren(
    el("div", { class: "painel-topo" }, el("h1", {}, "Painel da equipe"),
      el("p", { class: "secundario pequeno" }, `Seus papéis: ${papeis().join(", ")}`)),
    tabs, area);
  open(location.hash.slice(1));
}

// ---------- Início ----------

try {
  await start();
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
