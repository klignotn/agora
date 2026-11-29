// Conversas do portal: a sala do grau (todos do mesmo grau) e a da dupla (só a dupla ou o trio atual).
// Lê e escreve pelas funções conversa(), enviar_mensagem() e apagar_mensagem(); o Realtime só avisa
// que algo mudou na sala, e a página relê. Sem Realtime (ou no modo de exemplo), relê a cada 20 s.
import { authMessage, avatar, el, ajustarNavegacao, formatDateTime, gradeLabel, requireSession, sb, setGradeAccent, toast } from "./sb.js";
import { vazio } from "./ui.js";

const app = document.getElementById("app");
await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

let me, dupla = null, sala = location.hash === "#dupla" ? "dupla" : "grau";
let canal = null, relogio = null, ultimo = null;
const lista = el("ol", { class: "conversa-lista", "aria-live": "polite" });
const abas = el("div", { class: "abas conversa-abas", role: "group", "aria-label": "Salas" });

const hora = (iso) => {
  const d = new Date(iso);
  const hoje = new Date().toDateString() === d.toDateString();
  return hoje ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : formatDateTime(iso);
};

function linha(m) {
  return el("li", { class: `msg${m.minha ? " msg-minha" : ""}${m.nova ? " msg-nova" : ""}`, "data-id": m.id },
    !m.minha && avatar({ name: m.nome, avatar_path: m.avatar_path }, "s"),
    el("div", { class: "msg-bolha" },
      el("p", { class: "msg-cabeca" }, el("strong", {}, m.minha ? "Você" : m.nome), " ", el("time", { datetime: m.criada_em }, hora(m.criada_em))),
      m.apagada ? el("p", { class: "msg-apagada" }, "Mensagem apagada.") : el("p", { class: "msg-corpo" }, m.corpo),
      m.pode_apagar && el("button", { type: "button", class: "link msg-apagar", onclick: () => apagar(m) }, "Apagar")));
}

async function carregar({ rolar = false } = {}) {
  const { data, error } = await sb.rpc("conversa", sala === "dupla" ? { p_dupla: dupla.group_id } : {});
  if (error) return lista.replaceChildren(el("li", { class: "erro" }, authMessage(error)));
  const msgs = data?.mensagens ?? [];
  const perto = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 80;
  lista.replaceChildren(...(msgs.length ? msgs.map(linha) : [el("li", { class: "conversa-vazia secundario" },
    sala === "dupla" ? "Ainda não há mensagens. Que tal combinar o dia da conversa?" : "Ainda não há mensagens. Comece a conversa do grau.")]));
  const novoUltimo = msgs.at(-1)?.id ?? null;
  if (rolar || perto || novoUltimo !== ultimo) lista.scrollTop = lista.scrollHeight;
  ultimo = novoUltimo;
}

async function apagar(m) {
  if (!confirm("Apagar esta mensagem?")) return;
  const { error } = await sb.rpc("apagar_mensagem", { p_id: m.id });
  if (error) return toast(authMessage(error), "erro");
  carregar();
}

function ouvir() {
  canal?.unsubscribe?.(); canal = null;
  clearInterval(relogio);
  const filtro = sala === "dupla" ? `dupla=eq.${dupla.group_id}` : `grau=eq.${me.grade_level}`;
  if (typeof sb.channel === "function") {
    canal = sb.channel(`conversa-${sala}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "mensagens", filter: filtro }, () => carregar())
      .subscribe();
  }
  // Rede de segurança: relê de tempos em tempos com a aba visível.
  relogio = setInterval(() => { if (document.visibilityState === "visible") carregar(); }, 20000);
}

function desenharAbas() {
  const botao = (id, texto) => el("button", { type: "button", "aria-pressed": String(sala === id), onclick: () => trocar(id) }, texto);
  abas.replaceChildren(botao("grau", gradeLabel(me.grade_level)),
    dupla ? botao("dupla", "Dupla") : el("button", { type: "button", disabled: true, title: "Sua dupla sai no sorteio da turma." }, "Dupla"));
}

function trocar(id) {
  if (id === sala) return;
  sala = id;
  history.replaceState(null, "", `#${id}`);
  desenharAbas();
  ultimo = null;
  lista.replaceChildren();
  carregar({ rolar: true });
  ouvir();
}

function render() {
  const texto = el("textarea", { id: "c-texto", rows: "2", maxlength: "2000", required: true, placeholder: "Escreva uma mensagem", "aria-label": "Mensagem" });
  const enviar = el("button", { type: "submit", class: "btn" }, "Enviar");
  const form = el("form", { class: "conversa-form", onsubmit: async (e) => {
    e.preventDefault();
    const corpo = texto.value.trim();
    if (!corpo) return;
    enviar.disabled = true;
    const { error } = await sb.rpc("enviar_mensagem", sala === "dupla" ? { p_corpo: corpo, p_dupla: dupla.group_id } : { p_corpo: corpo });
    enviar.disabled = false;
    if (error) return toast(authMessage(error), "erro");
    texto.value = "";
    await carregar({ rolar: true });
    texto.focus();
  } }, texto, enviar);
  // Enter envia; Shift+Enter quebra a linha.
  texto.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

  app.replaceChildren(el("div", { class: "conversa" },
    el("p", { class: "rotulo" }, "Conversa"),
    el("h1", {}, "Entre iguais"),
    el("p", { class: "secundario conversa-intro" }, "A sala do grau reúne todos do seu grau; a da dupla, só vocês. Escreva com o cuidado de quem fala em roda: o que é dito aqui fica aqui."),
    abas, lista, form));
  desenharAbas();
}

try {
  const [p, r] = await Promise.all([sb.rpc("my_profile"), sb.rpc("my_relationships")]);
  if (p.error) throw p.error;
  me = p.data;
  dupla = r.data?.dupla ?? null;
  if (sala === "dupla" && !dupla) sala = "grau";
  setGradeAccent(me.grade_level);
  ajustarNavegacao(me);
  render();
  await carregar({ rolar: true });
  ouvir();
} catch (err) {
  app.replaceChildren(vazio({ nivel: 1, texto: authMessage(err), acao: { href: "portal.html", label: "Voltar ao portal" } }));
} finally {
  app.removeAttribute("aria-busy");
}
