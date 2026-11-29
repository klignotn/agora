// Conversas do portal: a sala do grau (todos do mesmo grau) e a da dupla (só a dupla ou o trio atual).
// Lê e escreve pelas funções conversa(), enviar_mensagem() e apagar_mensagem(); o Realtime só avisa
// que algo mudou na sala, e a página relê. Sem Realtime (ou no modo de exemplo), relê a cada 20 s.
import { authMessage, avatar, el, ajustarNavegacao, formatDate, formatDateTime, gradeLabel, icon, requireSession, sb, setGradeAccent, toast, todayBR } from "./sb.js";
import { nomeInsignia } from "./oficio.js";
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

const ICONE = { oficio: "sol", insignia: "oitava", leitura: "ler", caderno: "texto", magia: "oitava" };

/** Cartão do que foi compartilhado; o link é sempre uma página do próprio portal. */
function cartaoAnexo(a) {
  const href = /^[a-z-]+\.html([?#][\w=#:-]*)?$/.test(a.href ?? "") ? a.href : null;
  return el(href ? "a" : "div", { class: `msg-anexo anexo-${a.tipo}`, ...(href ? { href } : {}) },
    icon(ICONE[a.tipo] ?? "abrir", "20"),
    el("span", {}, el("strong", {}, a.titulo), a.detalhe && el("span", { class: "ajuda" }, a.detalhe)));
}

function linha(m) {
  return el("li", { class: `msg${m.minha ? " msg-minha" : ""}${m.nova ? " msg-nova" : ""}`, "data-id": m.id },
    !m.minha && avatar({ name: m.nome, avatar_path: m.avatar_path }, "s"),
    el("div", { class: "msg-bolha" },
      el("p", { class: "msg-cabeca" }, el("strong", {}, m.minha ? "Você" : m.nome), " ", el("time", { datetime: m.criada_em }, hora(m.criada_em))),
      m.apagada ? el("p", { class: "msg-apagada" }, "Mensagem apagada.") : m.corpo && el("p", { class: "msg-corpo" }, m.corpo),
      !m.apagada && m.anexo && cartaoAnexo(m.anexo),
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

// ---------- Compartilhar: ofício, insígnias, leituras, cadernos, Magia na Prática ----------
// O banco monta o cartão a partir de {tipo, ref} e confere que é seu (ou do seu grau).

let anexo = null; // { tipo, ref, titulo }
const chip = el("div", { class: "conversa-chip", hidden: true });
const menu = el("div", { class: "compartilhar", hidden: true, role: "dialog", "aria-label": "Compartilhar na conversa" });

function anexar(a) {
  anexo = a;
  chip.hidden = !a;
  chip.replaceChildren(...(a ? [icon(ICONE[a.tipo] ?? "abrir", "16"), el("span", {}, a.titulo),
    el("button", { type: "button", class: "link", "aria-label": "Tirar o anexo", onclick: () => anexar(null) }, "×")] : []));
  menu.hidden = true;
  document.getElementById("c-texto")?.focus();
}

async function abrirMenu() {
  if (!menu.hidden) { menu.hidden = true; return; }
  menu.hidden = false;
  menu.replaceChildren(el("p", { class: "ajuda" }, "Carregando…"));
  const [of, bd, gc, mg] = await Promise.all([
    sb.rpc("today_office"), sb.from("badges").select("code, grade_level, earned_at").order("earned_at", { ascending: false }),
    sb.rpc("grade_content", { p_level: me.grade_level }), sb.rpc("magia_lista")]);
  const grupos = [];
  const opcao = (a, det) => el("li", {}, el("button", { type: "button", class: "compartilhar-opcao", onclick: () => anexar(a) },
    icon(ICONE[a.tipo], "16"), el("span", {}, a.titulo, det && el("span", { class: "ajuda" }, ` · ${det}`))));
  if (of.data?.completed_at) grupos.push(["Prática", [opcao({ tipo: "oficio", ref: of.data.date ?? todayBR(), titulo: "Ofício de hoje, completo" })]]);
  const vistas = new Set();
  const ins = (bd.data ?? []).filter((b) => !vistas.has(b.code) && vistas.add(b.code));
  if (ins.length) grupos.push(["Insígnias", ins.map((b) => opcao({ tipo: "insignia", ref: b.code, titulo: nomeInsignia(b.code) }, formatDate(b.earned_at)))]);
  const leit = (gc.data?.readings ?? []).filter((r) => r.locked !== "subgrau");
  if (leit.length) grupos.push(["Leituras do grau", leit.map((r) => opcao({ tipo: "leitura", ref: r.id, titulo: `${r.author} · ${r.title}` }, r.excerpt))]);
  const cad = (gc.data?.texts ?? []).filter((t) => !t.locked);
  if (cad.length) grupos.push(["Cadernos", cad.map((t) => opcao({ tipo: "caderno", ref: t.id, titulo: [t.code, t.title].filter(Boolean).join(" · ") }))]);
  const mag = mg.data?.itens ?? [];
  if (mag.length) grupos.push(["Magia na Prática", mag.map((m) => opcao({ tipo: "magia", ref: m.id, titulo: m.title }))]);
  menu.replaceChildren(
    el("div", { class: "compartilhar-topo" }, el("p", { class: "rotulo" }, "Compartilhar"),
      el("button", { type: "button", class: "link", onclick: () => { menu.hidden = true; } }, "Fechar")),
    ...(grupos.length ? grupos.map(([t, itens]) => el("div", {}, el("p", { class: "compartilhar-grupo" }, t), el("ul", {}, ...itens)))
      : [el("p", { class: "ajuda" }, "Nada para compartilhar ainda. Complete o ofício do dia ou ganhe uma insígnia.")]));
}

function render() {
  const texto = el("textarea", { id: "c-texto", rows: "1", maxlength: "2000", placeholder: "Mensagem", "aria-label": "Mensagem" });
  const enviar = el("button", { type: "submit", class: "btn" }, "Enviar");
  const mais = el("button", { type: "button", class: "btn btn-linha conversa-mais", "aria-label": "Compartilhar do portal", title: "Compartilhar do portal", onclick: abrirMenu }, "+");
  const form = el("form", { class: "conversa-form", onsubmit: async (e) => {
    e.preventDefault();
    const corpo = texto.value.trim();
    if (!corpo && !anexo) return;
    enviar.disabled = true;
    const args = { p_corpo: corpo };
    if (sala === "dupla") args.p_dupla = dupla.group_id;
    if (anexo) args.p_anexo = { tipo: anexo.tipo, ref: anexo.ref };
    const { error } = await sb.rpc("enviar_mensagem", args);
    enviar.disabled = false;
    if (error) return toast(authMessage(error), "erro");
    texto.value = "";
    anexar(null);
    await carregar({ rolar: true });
    texto.focus();
  } }, menu, chip, el("div", { class: "conversa-linha" }, mais, texto, enviar));
  // Enter envia; Shift+Enter quebra a linha.
  texto.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

  app.replaceChildren(el("div", { class: "conversa" },
    el("div", { class: "conversa-topo" },
      el("h1", {}, "Conversa"),
      el("p", { class: "secundario conversa-intro" }, "A sala do grau reúne todos do seu grau; a da dupla, só vocês. O que é dito aqui fica aqui.")),
    abas, lista, form));
  desenharAbas();
}

/** Abre a conversa já com um anexo (links "Compartilhar" do portal e do perfil): ?anexo=oficio ou ?anexo=insignia:coroa_lua. */
function anexoDaUrl() {
  const a = new URLSearchParams(location.search).get("anexo");
  if (!a) return;
  const [tipo, ref] = a.split(":");
  if (tipo === "oficio") anexar({ tipo, ref: todayBR(), titulo: "Ofício de hoje, completo" });
  else if (tipo === "insignia" && ref) anexar({ tipo, ref, titulo: nomeInsignia(ref) });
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
  anexoDaUrl();
  await carregar({ rolar: true });
  ouvir();
} catch (err) {
  app.replaceChildren(vazio({ nivel: 1, texto: authMessage(err), acao: { href: "portal.html", label: "Voltar ao portal" } }));
} finally {
  app.removeAttribute("aria-busy");
}
