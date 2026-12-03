// Painel da equipe: login pelo Supabase Auth e abas por papel.
// Papéis: fundador (tudo), acolhimento, escada, ritos, membros. As regras valem no banco (RLS e
// funções staff_*); a tela só esconde o que o papel não pode usar.
import {
  authMessage, avatar, el, formatDate, formatDateTime, gradeLabel, icon, sb, toast, todayBR,
} from "./sb.js";
import { esqueleto, vazio } from "./ui.js";

const app = document.getElementById("app");
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

const { data: { session } } = await sb.auth.getSession();
if (!session) location.replace(`entrar.html?volta=${encodeURIComponent("admin.html")}`);
sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") location.replace("entrar.html"); });

let roles = [];
const can = (...r) => roles.includes("fundador") || r.some((x) => roles.includes(x));

const STATUS_ASSINATURA = { ativo: "ativa", pendente: "pendente", cancelado: "cancelada", inadimplente: "inadimplente" };
const STATUS_PROVA = { rascunho: "rascunho", enviada: "enviada", em_leitura: "em leitura", passa: "passa", ainda_nao: "ainda não" };
const GRAUS = Array.from({ length: 9 }, (_, l) => l);

// ---------- Utilidades ----------

async function rpc(name, args = {}) {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw error;
  return data;
}

async function run(fn, ok) {
  try {
    const r = await fn();
    if (ok) toast(ok);
    return r ?? true;
  } catch (err) {
    toast(authMessage(err), "erro");
    return false;
  }
}

function table(columns, rows, empty = "Nada por aqui.") {
  if (!rows.length) return vazio({ nivel: 0, texto: empty });
  return el("div", { class: "rolagem" }, el("table", { class: "tabela" },
    el("thead", {}, el("tr", {}, columns.map((c) => el("th", { scope: "col" }, c.label)))),
    el("tbody", {}, rows.map((r) => el("tr", {}, columns.map((c) => el("td", { class: c.class ?? null }, c.render(r))))))));
}

function select(options, value, attrs = {}) {
  return el("select", attrs, options.map(([v, label]) => el("option", { value: v, selected: String(v) === String(value ?? "") }, label)));
}

const gradeOptions = (withAll) => [...(withAll ? [["", "Todos os graus"]] : []), ...GRAUS.map((l) => [l, gradeLabel(l)])];

function dialog(title, body, actions) {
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
function toLocalInput(iso) {
  if (!iso) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}

// ---------- Entrada: papéis ----------

async function start() {
  const me = await rpc("staff_me");
  roles = me.roles ?? [];
  if (!roles.length) return renderNoAccess(me);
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

const TABS = [
  ["membros", "Membros", ["membros", "acolhimento"], renderMembers],
  ["provas", "Provas", ["escada"], renderReviews],
  ["conteudo", "Conteúdo", ["escada", "ritos"], renderContent],
  ["oficio", "Ofício", ["escada", "ritos"], (area) => import("./painel-oficio.js").then((m) => m.renderOficioAdmin(area))],
  ["atividade", "Atividade", ["membros", "acolhimento"], (area) => import("./painel-atividade.js").then((m) => m.renderAtividadeAdmin(area))],
  ["assiduidade", "Assiduidade", ["membros", "acolhimento"], renderAssiduidade],
  ["emails", "E-mails", ["membros", "acolhimento"], (area) => import("./painel-emails.js").then((m) => m.renderEmailsAdmin(area))],
  ["turmas", "Turmas", ["acolhimento", "ritos"], renderCohorts],
  ["assinaturas", "Assinaturas", [], renderSubscriptions], // só o fundador: preços, pagamentos, cupons e bolsas
  ["livros", "Livros impressos", ["membros"], (area) => import("./painel-assinantes.js").then((m) => m.renderLivrosAdmin(area))],
  ["circulos", "Círculos", ["escada"], (area) => import("./painel-assinantes.js").then((m) => m.renderCirculosAdmin(area))],
  ["mural", "Mural", ["acolhimento"], (area) => import("./painel-mural.js").then((m) => m.renderMuralAdmin(area))],
  ["financeiro", "Financeiro", [], renderFinance],
  ["equipe", "Equipe", [], renderTeam],
];

function renderShell() {
  const visible = TABS.filter(([, , r]) => can(...r));
  const area = el("div", { class: "painel-area" });
  const tabs = el("div", { class: "abas", role: "tablist", "aria-label": "Seções do painel" });
  const open = (id) => {
    const tab = visible.find((t) => t[0] === id) ?? visible[0];
    for (const b of tabs.children) b.setAttribute("aria-selected", String(b.dataset.tab === tab[0]));
    history.replaceState(null, "", `#${tab[0]}`);
    area.replaceChildren(esqueleto("tabela"));
    tab[3](area).catch((err) => area.replaceChildren(el("p", { class: "erro" }, authMessage(err))));
  };
  for (const [id, label] of visible) {
    tabs.append(el("button", { type: "button", role: "tab", "data-tab": id, onclick: () => open(id) }, label));
  }
  app.replaceChildren(
    el("div", { class: "painel-topo" }, el("h1", {}, "Painel da equipe"),
      el("p", { class: "secundario pequeno" }, `Seus papéis: ${roles.join(", ")}`)),
    tabs, area);
  open(location.hash.slice(1));
}

// ---------- Membros ----------

async function renderMembers(area) {
  const search = el("input", { type: "search", placeholder: "Nome, apelido ou e-mail", "aria-label": "Buscar membro" });
  const grade = select(gradeOptions(true), "", { "aria-label": "Filtrar por grau" });
  const nivel = select([["", "Toda assiduidade"], ...NIVEIS.map((n) => [n, n])], "", { "aria-label": "Filtrar por assiduidade" });
  const ordem = select([["nome", "Ordenar por nome"], ["assid-desc", "Assiduidade: maior primeiro"], ["assid-asc", "Assiduidade: menor primeiro"]], "nome", { "aria-label": "Ordenar" });
  const list = el("div", {});
  const load = async () => {
    let rows = await rpc("staff_members", { p_search: search.value.trim(), p_grade: grade.value === "" ? null : Number(grade.value) });
    if (nivel.value) rows = rows.filter((r) => r.assiduidade_nivel === nivel.value);
    if (ordem.value !== "nome") rows.sort((a, b) => ((a.assiduidade_score ?? -1) - (b.assiduidade_score ?? -1)) * (ordem.value === "assid-desc" ? -1 : 1));
    list.replaceChildren(el("p", { class: "ajuda contagem" }, `${rows.length} ${rows.length === 1 ? "pessoa" : "pessoas"}`), table([
      { label: "Pessoa", render: (r) => el("button", { type: "button", class: "pessoa", onclick: () => openMember(r.id, load) },
        avatar(r, "s"), el("span", {}, el("span", { class: "pessoa-nome" }, r.name || "(sem nome)"), el("span", { class: "ajuda" }, r.email))) },
      { label: "Grau", render: (r) => r.grade_level >= 1 && r.grade_level <= 7 ? `${gradeLabel(r.grade_level)} · ${r.grade_level}.${r.subgrade}` : gradeLabel(r.grade_level) },
      { label: "Assinatura", render: (r) => r.subscription ? el("span", { class: `tag ${r.subscription === "ativo" ? "tag-ok" : ""}` }, STATUS_ASSINATURA[r.subscription]) : "—" },
      { label: "Assiduidade", render: (r) => tagAssiduidade(r, () => openAssiduidade(r.id, r.name)) },
      { label: "Padrinho", render: (r) => r.padrinho ?? "—" },
      { label: "Desde", render: (r) => formatDate(r.created_at) },
    ], rows, "Ninguém encontrado."));
  };
  let t;
  search.addEventListener("input", () => { clearTimeout(t); t = setTimeout(load, 300); });
  grade.addEventListener("change", load);
  nivel.addEventListener("change", load);
  ordem.addEventListener("change", load);
  area.replaceChildren(el("div", { class: "filtros" }, search, grade, nivel, ordem), list);
  await load();
}


// ---------- Assiduidade (só a equipe) ----------

const NIVEIS = ["assíduo", "regular", "esfriando", "ausente"];

function tagAssiduidade(r, onclick) {
  if (r.assiduidade_score == null) return el("span", { class: "ajuda" }, "—");
  const conteudo = [el("span", { class: "numero assid-num" }, String(r.assiduidade_score)), el("span", { class: `tag assid-${r.assiduidade_nivel}` }, r.assiduidade_nivel)];
  return onclick ? el("button", { type: "button", class: "assid", onclick, "aria-label": `Assiduidade ${r.assiduidade_score}, ${r.assiduidade_nivel}: ver a decomposição` }, conteudo)
    : el("span", { class: "assid" }, conteudo);
}

/** Decomposição por critério e gráfico das médias dos últimos 6 meses. */
async function openAssiduidade(id, nome) {
  const d = await run(() => rpc("staff_assiduidade", { p_id: id }));
  if (!d) return;
  const a = d.atual;
  const meses = d.meses ?? [];
  const W = 320, H = 120, P = 24;
  const pts = meses.map((m, i) => [P + (i * (W - 2 * P)) / Math.max(1, meses.length - 1), m.score == null ? null : H - P - ((H - 2 * P) * m.score) / 100]);
  const linha = pts.filter(([, y]) => y != null).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "assid-grafico");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Assiduidade média por mês: ${meses.map((m) => `${m.mes} ${m.score ?? "sem dado"}`).join(", ")}`);
  svg.innerHTML = [70, 40, 15].map((v) => `<line x1="${P}" x2="${W - P}" y1="${H - P - ((H - 2 * P) * v) / 100}" y2="${H - P - ((H - 2 * P) * v) / 100}" stroke="rgba(237,231,217,.12)" stroke-dasharray="3 3"/><text x="${W - P + 4}" y="${H - P - ((H - 2 * P) * v) / 100 + 4}" font-size="9" fill="rgba(237,231,217,.58)">${v}</text>`).join("")
    + `<path d="${linha}" fill="none" stroke="#C9A45A" stroke-width="2"/>`
    + pts.map(([x, y], i) => (y == null ? "" : `<circle cx="${x}" cy="${y}" r="3" fill="#C9A45A"/>`) + `<text x="${x}" y="${H - 6}" font-size="9" text-anchor="middle" fill="rgba(237,231,217,.58)">${meses[i].mes.slice(5)}/${meses[i].mes.slice(2, 4)}</text>`).join("");
  dialog(`Assiduidade · ${nome}`, el("div", { class: "ficha" },
    el("p", {}, el("span", { class: "numero assid-grande" }, String(a.score)), " ", el("span", { class: `tag assid-${a.nivel}` }, a.nivel),
      el("span", { class: "ajuda" }, ` · janela ${a.janela}`)),
    el("div", { class: "rolagem" }, el("table", { class: "tabela" },
      el("thead", {}, el("tr", {}, ["Critério", "Pontos", "Detalhe"].map((h) => el("th", { scope: "col" }, h)))),
      el("tbody", {}, a.itens.map((i) => el("tr", { class: i.aplica ? "" : "encerrada" },
        el("td", {}, i.label),
        el("td", { class: "numero" }, i.aplica ? `${String(i.pontos).replace(".", ",")} de ${i.max}` : "não se aplica"),
        el("td", {}, i.detalhe)))))),
    el("p", { class: "ajuda" }, "Critérios que não se aplicam saem da conta e o total é reescalado para 100. Não entram diário, anotações, análises nem pagamento. A pontuação não muda a subida de grau."),
    el("div", {}, el("h3", { class: "rotulo" }, "Últimos 6 meses"), svg),
    d.contatos?.length ? el("div", {}, el("h3", { class: "rotulo" }, "Contatos registrados"),
      el("ul", { class: "lista-filetes compacta" }, d.contatos.map((c) => el("li", {}, `${formatDate(c.date)} · ${c.note}`)))) : null));
}

function registrarContato(p, done) {
  const data = el("input", { id: "contato-data", type: "date", value: todayBR() });
  const nota = el("textarea", { id: "contato-nota", maxlength: "2000", placeholder: "Como foi o contato, o que a pessoa contou." });
  const dlg = dialog(`Registrar contato · ${p.name}`, el("form", { class: "formulario", id: "form-contato", onsubmit: async (e) => {
    e.preventDefault();
    if (await run(() => rpc("staff_registrar_contato", { p_id: p.id, p_date: data.value, p_note: nota.value }), "Contato registrado nas notas da equipe.")) { dlg.close(); done?.(); }
  } },
  el("div", {}, el("label", { for: "contato-data" }, "Data"), data),
  el("div", {}, el("label", { for: "contato-nota" }, "Nota"), nota)),
  [el("button", { type: "button", class: "btn btn-linha", onclick: () => dlg.close() }, "Cancelar"),
    el("button", { type: "submit", class: "btn", form: "form-contato" }, "Registrar")]);
}

async function renderAssiduidade(area) {
  const l = await rpc("staff_assiduidade_listas");
  const recarregar = () => renderAssiduidade(area);
  area.replaceChildren(
    el("p", { class: "secundario prosa intro-aba" }, "Índice dos últimos 90 dias, recalculado todo dia: presença nos encontros, leituras, conversas da dupla, monografia no prazo, avaliações, presença diária e encontros de padrinho. Só a equipe vê; não muda a subida de grau e nunca usa o diário."),
    el("section", { class: "bloco", "aria-labelledby": "t-cuidar" },
      el("h2", { id: "t-cuidar" }, `Para cuidar (${l.cuidar.length})`),
      el("p", { class: "ajuda intro-aba" }, "Quem caiu de faixa nas últimas 4 semanas ou está “esfriando” há 30 dias."),
      table([
        { label: "Pessoa", render: (r) => r.name },
        { label: "Grau", render: (r) => gradeLabel(r.grade_level) },
        { label: "Agora", render: (r) => tagAssiduidade({ assiduidade_score: r.score, assiduidade_nivel: r.nivel }, () => openAssiduidade(r.id, r.name)) },
        { label: "Motivo", render: (r) => r.motivo === "caiu de faixa" && r.antes ? `caiu de “${r.antes}”` : r.motivo },
        { label: "Último contato", render: (r) => (r.ultimo_contato ? formatDate(r.ultimo_contato) : "—") },
        { label: "", class: "dir", render: (r) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => registrarContato(r, recarregar) }, "Registrar contato") },
      ], l.cuidar, "Ninguém para cuidar agora.")),
    el("section", { class: "bloco", "aria-labelledby": "t-convidar" },
      el("h2", { id: "t-convidar" }, `Para convidar (${l.convidar.length})`),
      el("p", { class: "ajuda intro-aba" }, "“Assíduos” há 60 dias ou mais: bons nomes para padrinho, leitor de monografias ou ofícios."),
      table([
        { label: "Pessoa", render: (r) => r.name },
        { label: "Grau", render: (r) => gradeLabel(r.grade_level) },
        { label: "Assiduidade", render: (r) => tagAssiduidade({ assiduidade_score: r.score, assiduidade_nivel: "assíduo" }, () => openAssiduidade(r.id, r.name)) },
        { label: "Sugestão", render: (r) => r.sugestao },
      ], l.convidar, "Ninguém assíduo há 60 dias ainda.")));
}

async function openMember(id, reload) {
  const m = await run(() => rpc("staff_member", { p_id: id }));
  if (!m) return;
  const reqs = m.requirements;

  const notes = el("textarea", { id: "notas", maxlength: "5000" });
  notes.value = m.staff_notes ?? "";
  const newGrade = select(gradeOptions(false), m.grade_level, { id: "novo-grau" });
  const reason = el("input", { id: "motivo", type: "text", required: true, minlength: "3", maxlength: "200", placeholder: "ex.: entrada na Porta de Prata de 23/12" });

  const body = el("div", { class: "ficha" },
    el("div", { class: "ficha-topo" }, avatar(m, "l"),
      el("div", {}, el("p", { class: "ficha-nome" }, m.name || "(sem nome)"),
        el("p", { class: "ajuda" }, [m.email, m.whatsapp && `WhatsApp ${m.whatsapp}`, `nº ${String(m.member_number).padStart(4, "0")}`].filter(Boolean).join(" · ")))),
    el("dl", { class: "ficha-dados" },
      ...[
        ["Grau", m.grade_level >= 1 && m.grade_level <= 7 ? `${gradeLabel(m.grade_level)} · subgrau ${m.grade_level}.${m.subgrade}` : gradeLabel(m.grade_level)],
        ["No grau desde", formatDate(m.grade_since)],
        ["Assinatura", m.subscription ? `${STATUS_ASSINATURA[m.subscription.status]} · ${m.subscription.plan} · ${m.subscription.payment_method}` : "não assina"],
        ["Cidade e núcleo", [m.city, m.state, m.nucleus].filter(Boolean).join(" · ") || "—"],
        ["Voluntário", [m.reviewer_volunteer && "avalia provas", m.sponsor_volunteer && "apadrinha"].filter(Boolean).join(", ") || "—"],
        ["Equipe", m.roles?.length ? m.roles.join(", ") : "—"],
      ].map(([k, v]) => el("div", {}, el("dt", { class: "rotulo" }, k), el("dd", {}, v)))),
    reqs?.next && el("div", {}, el("h3", { class: "rotulo" }, `Para o ${gradeLabel(reqs.next.level)}`),
      el("ul", { class: "falta-lista" }, reqs.items.map((i) => el("li", { class: i.done ? "feito" : "" },
        icon(i.done ? "check" : "pendente", "16"), el("span", {}, `${i.label} · ${i.detail}`))))),
    el("div", {}, el("h3", { class: "rotulo" }, "Relações"),
      m.relationships.length
        ? el("ul", { class: "lista-filetes compacta" }, m.relationships.map((r) => el("li", { class: r.ended_at ? "encerrada" : "" },
          `${r.role} ${r.other_name}${r.grade_level != null ? ` · ${gradeLabel(r.grade_level)}` : ""} · desde ${formatDate(r.started_at)}${r.ended_at ? ` · encerrada em ${formatDate(r.ended_at)}` : ""}`)))
        : el("p", { class: "ajuda" }, "Nenhuma.")),
    el("div", {}, el("h3", { class: "rotulo" }, "Provas"),
      m.monographs.length
        ? el("ul", { class: "lista-filetes compacta" }, m.monographs.map((x) => el("li", {}, `${x.title || "Sem título"} · ${gradeLabel(x.grade_level)} · ${STATUS_PROVA[x.status]}`)))
        : el("p", { class: "ajuda" }, "Nenhuma.")),
    el("div", {}, el("h3", { class: "rotulo" }, "Histórico de grau"),
      m.history.length
        ? el("ul", { class: "lista-filetes compacta" }, m.history.map((h) => el("li", {}, `${formatDate(h.at)} · ${h.from == null ? "—" : gradeLabel(h.from)} → ${gradeLabel(h.to)} · ${h.reason}`)))
        : el("p", { class: "ajuda" }, "Sem mudanças.")),
    el("form", { class: "formulario", onsubmit: async (e) => {
      e.preventDefault();
      if (await run(() => rpc("staff_set_notes", { p_id: m.id, p_notes: notes.value }), "Notas salvas.")) reload?.();
    } }, el("div", {}, el("label", { for: "notas" }, "Notas da equipe (o membro não vê)"), notes),
    el("button", { type: "submit", class: "btn btn-linha btn-pequeno" }, "Salvar notas")),
    el("form", { class: "formulario mudar-grau", onsubmit: async (e) => {
      e.preventDefault();
      if (await run(() => rpc("staff_set_grade", { p_id: m.id, p_level: Number(newGrade.value), p_reason: reason.value }),
        `Grau alterado para ${gradeLabel(Number(newGrade.value))}.`)) {
        dlg.close(); reload?.();
      }
    } }, el("h3", { class: "rotulo" }, "Mudar grau"),
    el("div", { class: "linha-campos" },
      el("div", {}, el("label", { for: "novo-grau" }, "Novo grau"), newGrade),
      el("div", {}, el("label", { for: "motivo" }, "Motivo (obrigatório, fica no histórico)"), reason)),
    el("button", { type: "submit", class: "btn btn-pequeno" }, "Mudar grau")),
    can("membros") && (!m.roles?.length || roles.includes("fundador")) && formSenha(m));

  const dlg = dialog("Ficha do membro", body);
}

/** Senha provisória legível (sem 0/O, 1/l/I), para ditar ou colar no WhatsApp. */
function senhaProvisoria() {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const n = crypto.getRandomValues(new Uint32Array(10));
  return Array.from(n, (x) => abc[x % abc.length]).join("");
}

/** Ficha do membro: redefinir a senha à mão, para quem não recebe o email de "esqueci a senha". */
function formSenha(m) {
  const campo = el("input", { id: "nova-senha", type: "text", required: true, minlength: "8", maxlength: "72", autocomplete: "off", spellcheck: "false" });
  const aviso = el("p", { class: "ajuda", "aria-live": "polite" });
  const enviar = el("button", { type: "submit", class: "btn btn-linha btn-pequeno" }, "Redefinir senha");
  return el("form", { class: "formulario redefinir-senha", onsubmit: async (e) => {
    e.preventDefault();
    const senha = campo.value;
    if (!confirm(`Trocar a senha de ${m.name || m.email}? A senha antiga deixa de valer e a pessoa sai de todos os aparelhos.`)) return;
    enviar.disabled = true;
    const ok = await run(() => rpc("staff_set_password", { p_id: m.id, p_senha: senha }), "Senha redefinida.");
    enviar.disabled = false;
    if (ok) {
      aviso.textContent = `Pronto. Envie a senha à pessoa por um canal seu (WhatsApp, email): ${senha}. Ao entrar, o portal pede que ela escolha uma senha sua.`;
    }
  } },
  el("h3", { class: "rotulo" }, "Redefinir senha"),
  el("p", { class: "ajuda" }, "Para quem não recebe o email de \"esqueci a senha\". Confira antes que é mesmo a pessoa pedindo."),
  el("div", { class: "linha-campos" },
    el("div", {}, el("label", { for: "nova-senha" }, "Nova senha (mínimo 8 caracteres)"), campo),
    el("div", {}, el("button", { type: "button", class: "link link-ouro", onclick: () => { campo.value = senhaProvisoria(); campo.select(); } }, "Gerar uma senha"))),
  enviar, aviso);
}

// ---------- Provas ----------

async function renderReviews(area) {
  const rows = await rpc("staff_reviews_queue");
  const now = Date.now();
  area.replaceChildren(
    el("p", { class: "secundario prosa intro-aba" }, "Provas enviadas e em leitura. Cada uma precisa de dois avaliadores; em empate, um terceiro. Substitua quem passou do prazo."),
    rows.length ? el("div", { class: "fila" }, rows.map((m) => {
      const ativos = m.reviews.filter((r) => !r.replaced_at);
      return el("article", { class: "fila-item" },
        el("div", { class: "fila-cabeca" },
          el("p", { class: "fila-titulo" }, m.title || "Sem título"),
          el("span", { class: "tag" }, STATUS_PROVA[m.status])),
        el("p", { class: "ajuda" }, `${m.author} · ${gradeLabel(m.grade_level)} · enviada em ${formatDate(m.submitted_at)}`),
        ativos.length
          ? el("ul", { class: "lista-filetes compacta" }, ativos.map((r) => {
            const late = !r.verdict && new Date(r.due_at) < now;
            return el("li", { class: "avaliador" },
              el("span", {}, r.reviewer),
              el("span", { class: late ? "prazo-curto" : "ajuda" }, r.verdict ? `${r.verdict === "passa" ? "passa" : "ainda não"} em ${formatDate(r.decided_at)}` : `prazo ${formatDate(r.due_at)}${late ? " (vencido)" : ""}`),
              !r.verdict && el("button", { type: "button", class: "link link-ouro", onclick: async () => {
                if (await run(() => rpc("staff_replace_reviewer", { p_review: r.id }), "Avaliador substituído.")) renderReviews(area);
              } }, "substituir"));
          }))
          : el("p", { class: "erro" }, "Nenhum avaliador disponível no sorteio: verifique os voluntários."),
        el("div", { class: "item-acoes" }, el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
          const n = await run(() => rpc("staff_add_reviewer", { p_monograph: m.id }));
          if (n === false) return;
          toast(n ? "Mais um avaliador sorteado." : "Nenhum voluntário elegível para sortear.", n ? "ok" : "erro");
          renderReviews(area);
        } }, "Sortear mais um avaliador")));
    })) : vazio({ nivel: 0, texto: "Nenhuma prova esperando leitura." }));
}

// ---------- Conteúdo ----------

const SUB = [["", "Grau todo"], [1, "1"], [2, "2"], [3, "3"], [4, "4"]];
const CONTENT = {
  texts: {
    label: "Cadernos", role: "escada", order: ["grade_level", "subgrade_position", "position"],
    cols: [["Grau", (r) => gradeLabel(r.grade_level)], ["Sub", (r) => r.subgrade_position ?? "—"], ["Texto", (r) => [r.code, r.title].filter(Boolean).join(" · ")],
      ["Arquivos", (r) => [r.pdf_path && "PDF", r.audio_path && "áudio"].filter(Boolean).join(", ") || "—"]],
    fields: [["grade_level", "Grau", "grade"], ["subgrade_position", "Subgrau", "sub"], ["kind", "Tipo", [["instrucao", "Caderno de Instrução"], ["monografia", "Caderno do subgrau"]]],
      ["code", "Código (ex.: I.1)", "text"], ["title", "Título", "text"], ["summary", "Resumo", "textarea"],
      ["pdf_path", "PDF", "file"], ["audio_path", "Áudio", "file"], ["position", "Ordem", "number"]],
  },
  readings: {
    label: "Leituras", role: "escada", order: ["grade_level", "subgrade_position", "layer", "position"],
    cols: [["Grau", (r) => gradeLabel(r.grade_level)], ["Sub", (r) => r.subgrade_position ?? "—"], ["Camada", (r) => r.layer],
      ["Leitura", (r) => `${r.author} · ${r.title}${r.excerpt ? ` (${r.excerpt})` : ""}`]],
    fields: [["grade_level", "Grau", "grade"], ["subgrade_position", "Subgrau", "sub"],
      ["layer", "Camada", [["central", "Central"], ["complementar", "Complementar"], ["aprofundamento", "Aprofundamento"]]],
      ["author", "Autor", "text"], ["title", "Título", "text"], ["excerpt", "Trecho", "text"], ["note", "Nota", "textarea"],
      ["url", "Link (só assinantes)", "text"], ["pdf_path", "PDF (só assinantes)", "file"],
      ["audio_path", "Áudio da leitura (segue o grau)", "file"], ["position", "Ordem", "number"]],
  },
  lessons: {
    label: "Aulas", role: "escada", order: ["grade_level", "subgrade_position", "position"],
    cols: [["Grau", (r) => gradeLabel(r.grade_level)], ["Sub", (r) => r.subgrade_position ?? "—"], ["Aula", (r) => r.title],
      ["Acesso", (r) => r.requires_subscription ? "assinantes" : "livre no grau"]],
    fields: [["grade_level", "Grau", "grade"], ["subgrade_position", "Subgrau", "sub"], ["title", "Título", "text"], ["description", "Descrição", "textarea"],
      ["youtube_id", "Código do vídeo no YouTube (11 caracteres)", "text"], ["duration_min", "Duração (min)", "number"],
      ["requires_subscription", "Só para assinantes, mesmo nos graus grátis", "checkbox"], ["position", "Ordem", "number"]],
  },
  debates: {
    label: "Debates", role: "ritos", order: ["starts_at"],
    cols: [["Quando", (r) => formatDateTime(r.starts_at)], ["Grau", (r) => gradeLabel(r.grade_level)], ["Debate", (r) => r.title]],
    fields: [["grade_level", "Grau", "grade"], ["subgrade_position", "Subgrau", "sub"], ["title", "Título", "text"],
      ["starts_at", "Data e hora (Brasília)", "datetime"], ["link", "Link da sala", "text"], ["location", "Local presencial", "text"],
      ["description", "Descrição", "textarea"]],
  },
  magia: {
    label: "Magia na Prática", role: "escada", bucket: "magia", order: ["kind", "position"],
    cols: [["Tipo", (r) => ({ ritual: "Ritual do mês", oficina: "Oficina", biblioteca: "Biblioteca", ao_vivo: "Ao vivo" })[r.kind]],
      ["Título", (r) => r.title], ["Quando", (r) => (r.starts_at ? formatDateTime(r.starts_at) : "—")],
      ["Arquivos", (r) => [r.youtube_id && "vídeo", r.audio_path && "áudio", r.pdf_path && "PDF", r.body && "texto"].filter(Boolean).join(", ") || "—"],
      ["Situação", (r) => (r.published ? "publicado" : "rascunho")
        + (r.liberado_em && new Date(r.liberado_em) > new Date() ? ` · anual até ${formatDate(r.liberado_em)}` : "")]],
    fields: [["kind", "Tipo", [["ritual", "Ritual do mês"], ["oficina", "Oficina"], ["ao_vivo", "Encontro ao vivo"], ["biblioteca", "Biblioteca (PDF)"]]],
      ["title", "Título", "text"], ["summary", "Resumo (todos veem)", "textarea"],
      ["preview", "Prévia: o primeiro parágrafo (todos veem)", "textarea"],
      ["body", "Texto completo em markdown (só assinantes)", "textarea"],
      ["youtube_id", "Código do vídeo no YouTube (11 caracteres; só assinantes)", "text"],
      ["audio_path", "Áudio (só assinantes)", "file"], ["pdf_path", "PDF (só assinantes)", "file"],
      ["starts_at", "Data e hora do encontro ao vivo (Brasília)", "datetime"], ["link", "Link da sala ao vivo (só assinantes)", "text"],
      ["duration_min", "Duração (min)", "number"],
      ["liberado_em", "Antes para o plano anual: abre para todos os assinantes em (Brasília; vazio = já aberto)", "datetime"],
      ["published", "Publicado (desmarque para deixar como rascunho)", "checkbox"],
      ["position", "Ordem", "number"]],
  },
  meetings: {
    label: "Encontros", role: "ritos", order: ["date"],
    cols: [["Data", (r) => formatDate(r.date)], ["Encontro", (r) => r.name]],
    fields: [["date", "Data (sempre 21h, Brasília)", "date"], ["name", "Nome (ex.: Porta de Prata, Segundo Selo)", "text"]],
  },
};

async function renderContent(area) {
  const kinds = Object.entries(CONTENT).filter(([, c]) => can(c.role));
  const which = select(kinds.map(([k, c]) => [k, c.label]), kinds[0][0], { "aria-label": "Tipo de conteúdo" });
  const grade = select(gradeOptions(true), "", { "aria-label": "Filtrar por grau" });
  const nivel = select([["", "Toda assiduidade"], ...NIVEIS.map((n) => [n, n])], "", { "aria-label": "Filtrar por assiduidade" });
  const ordem = select([["nome", "Ordenar por nome"], ["assid-desc", "Assiduidade: maior primeiro"], ["assid-asc", "Assiduidade: menor primeiro"]], "nome", { "aria-label": "Ordenar" });
  const list = el("div", {});
  const load = async () => {
    const spec = CONTENT[which.value];
    grade.hidden = !spec.fields.some(([, , t]) => t === "grade");
    let q = sb.from(which.value).select("*");
    if (grade.value !== "" && !grade.hidden) q = q.eq("grade_level", Number(grade.value));
    for (const o of spec.order) q = q.order(o, { ascending: true, nullsFirst: true });
    const { data, error } = await q;
    if (error) throw error;
    list.replaceChildren(table([
      ...spec.cols.map(([label, render]) => ({ label, render })),
      { label: "", class: "dir", render: (r) => el("button", { type: "button", class: "link link-ouro", onclick: () => editRow(which.value, r, load) }, "editar") },
    ], data, "Nada cadastrado com este filtro."));
  };
  which.addEventListener("change", () => load().catch((e) => toast(authMessage(e), "erro")));
  grade.addEventListener("change", () => load().catch((e) => toast(authMessage(e), "erro")));
  area.replaceChildren(
    el("div", { class: "filtros" }, which, grade,
      el("button", { type: "button", class: "btn btn-pequeno", onclick: () => editRow(which.value, null, load) }, "Novo")),
    list);
  await load();
}

function editRow(kind, row, reload) {
  const spec = CONTENT[kind];
  const inputs = {};
  const files = {};
  const body = el("form", { class: "formulario", id: "form-conteudo", onsubmit: (e) => { e.preventDefault(); save(); } },
    spec.fields.map(([name, label, type]) => {
      const id = `f-${name}`;
      const value = row?.[name] ?? (name === "published" ? true : null);
      let input;
      if (type === "grade") input = select(gradeOptions(false), value ?? 0, { id });
      else if (type === "sub") input = select(SUB, value ?? "", { id });
      else if (Array.isArray(type)) input = select(type, value ?? type[0][0], { id });
      else if (type === "textarea") { input = el("textarea", { id }); input.value = value ?? ""; }
      else if (type === "checkbox") {
        input = el("input", { id, type: "checkbox", checked: Boolean(value) });
        inputs[name] = input;
        return el("label", { class: "check" }, input, label);
      } else if (type === "file") {
        input = el("input", { id, type: "file", accept: name === "audio_path" ? "audio/*" : "application/pdf" });
        files[name] = input;
        inputs[name] = { value };
        return el("div", {}, el("label", { for: id }, label),
          value && el("p", { class: "ajuda" }, `Atual: ${value}`), input);
      } else if (type === "datetime") input = el("input", { id, type: "datetime-local", value: toLocalInput(value) });
      else input = el("input", { id, type: type === "number" ? "number" : type === "date" ? "date" : "text", value: value ?? "" });
      inputs[name] = input;
      return el("div", {}, el("label", { for: id }, label), input);
    }));

  async function save() {
    const out = {};
    for (const [name, , type] of spec.fields) {
      const inp = inputs[name];
      if (type === "checkbox") out[name] = inp.checked;
      else if (type === "file") out[name] = inp.value ?? null;
      else if (type === "number" || type === "grade") out[name] = inp.value === "" ? (type === "number" ? 0 : null) : Number(inp.value);
      else if (type === "sub") out[name] = inp.value === "" ? null : Number(inp.value);
      else if (type === "datetime") out[name] = inp.value ? new Date(`${inp.value}:00-03:00`).toISOString() : null;
      else out[name] = inp.value.trim() === "" ? null : inp.value.trim();
    }
    const ok = await run(async () => {
      for (const [name, input] of Object.entries(files)) {
        const file = input.files[0];
        if (!file) continue;
        const safe = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
        const path = spec.bucket ? `${out.kind ?? "geral"}/${Date.now()}-${safe}` : `grau-${out.grade_level ?? 0}/${Date.now()}-${safe}`;
        const up = await sb.storage.from(spec.bucket ?? "textos").upload(path, file, { contentType: file.type || undefined });
        if (up.error) throw up.error;
        out[name] = path;
      }
      const res = row ? await sb.from(kind).update(out).eq("id", row.id) : await sb.from(kind).insert(out);
      if (res.error) throw res.error;
    }, row ? "Alterações salvas." : "Cadastrado.");
    if (ok) { dlg.close(); reload(); }
  }

  const dlg = dialog(row ? `Editar: ${spec.label}` : `Novo: ${spec.label}`, body, [
    row && el("button", { type: "button", class: "link apagar", onclick: async () => {
      if (!confirm("Apagar este item? Não dá para desfazer.")) return;
      const ok = await run(async () => { const r = await sb.from(kind).delete().eq("id", row.id); if (r.error) throw r.error; }, "Apagado.");
      if (ok) { dlg.close(); reload(); }
    } }, "Apagar"),
    el("button", { type: "button", class: "btn btn-linha", onclick: () => dlg.close() }, "Cancelar"),
    el("button", { type: "submit", class: "btn", form: "form-conteudo" }, "Salvar"),
  ]);
}

// ---------- Turmas e relações ----------

async function renderCohorts(area) {
  const [cohorts, queue] = await Promise.all([
    rpc("staff_cohorts"),
    can("acolhimento") ? rpc("staff_relations_queue") : Promise.resolve(null),
  ]);
  const parts = [];

  if (queue) {
    parts.push(el("section", { class: "bloco" }, el("h2", {}, "Pedidos de troca de dupla"),
      queue.trocas.length ? el("ul", { class: "lista-filetes" }, queue.trocas.map((t) => el("li", { class: "linha-acao" },
        el("div", {}, el("p", {}, `${t.name} pediu troca (dupla: ${t.dupla ?? "—"})`),
          el("p", { class: "ajuda" }, `${formatDate(t.created_at)}${t.reason ? ` · motivo: ${t.reason}` : " · sem motivo"}`)),
        el("div", { class: "item-acoes" },
          el("button", { type: "button", class: "btn btn-pequeno", onclick: async () => {
            if (await run(() => rpc("staff_resolve_swap", { p_request: t.id, p_redraw: true }), "Dupla desfeita e novo sorteio feito.")) renderCohorts(area);
          } }, "Desfazer e sortear"),
          el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
            if (await run(() => rpc("staff_resolve_swap", { p_request: t.id, p_redraw: false }), "Dupla desfeita.")) renderCohorts(area);
          } }, "Só desfazer")))))
        : vazio({ nivel: 0, texto: "Nenhum pedido aberto." })));

    const vols = queue.voluntarios;
    parts.push(el("section", { class: "bloco" }, el("h2", {}, "Sem padrinho ou madrinha"),
      el("p", { class: "secundario prosa intro-aba" }, `${vols.length} ${vols.length === 1 ? "voluntário" : "voluntários"} para apadrinhar (Grau III em diante).`),
      queue.sem_padrinho.length ? el("ul", { class: "lista-filetes" }, queue.sem_padrinho.map((p) => {
        const sel = select([["", "Escolha um voluntário"], ...vols.map((v) => [v.id, `${v.name} · ${gradeLabel(v.grade_level)} · ${v.afilhados} afilhado(s)`])], "", { "aria-label": `Padrinho para ${p.name}` });
        return el("li", { class: "linha-acao" },
          el("div", {}, el("p", {}, p.name || "(sem nome)"), el("p", { class: "ajuda" }, `${gradeLabel(p.grade_level)} · conta de ${formatDate(p.created_at)}`)),
          el("div", { class: "item-acoes" }, sel, el("button", { type: "button", class: "btn btn-pequeno", onclick: async () => {
            if (!sel.value) return toast("Escolha um voluntário.", "erro");
            if (await run(() => rpc("staff_set_sponsor", { p_afilhado: p.id, p_padrinho: sel.value }), "Padrinho indicado.")) renderCohorts(area);
          } }, "Indicar")));
      })) : vazio({ nivel: 0, texto: "Todo mundo tem padrinho ou madrinha." })));
  }

  parts.push(el("section", { class: "bloco" }, el("h2", {}, "Turmas"),
    el("p", { class: "secundario prosa intro-aba" }, "Quem entrou em cada grau em cada data (a turma). O sorteio forma duplas entre quem ainda não tem, evitando repetir pares."),
    cohorts.length ? el("div", { class: "fila" }, cohorts.map((c) => {
      const semDupla = c.membros.filter((m) => !m.dupla).length;
      return el("article", { class: "fila-item" },
        el("div", { class: "fila-cabeca" },
          el("p", { class: "fila-titulo" }, `${gradeLabel(c.grade_level)} · turma de ${formatDate(c.cohort)}`),
          el("span", { class: "ajuda" }, `${c.membros.length} ${c.membros.length === 1 ? "pessoa" : "pessoas"}`)),
        el("p", { class: "turma-nomes" }, c.membros.map((m) => m.name || "(sem nome)").join(", ")),
        c.grade_level >= 0 && c.grade_level <= 7 && semDupla >= 2 && el("div", { class: "item-acoes" },
          el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
            const n = await run(() => rpc("staff_draw_pairs", { p_level: c.grade_level, p_cohort: c.cohort }));
            if (n !== false) { toast(`${n} dupla(s) sorteada(s).`); renderCohorts(area); }
          } }, `Sortear duplas (${semDupla} sem dupla)`)));
    })) : vazio({ nivel: 0, texto: "Nenhuma turma ainda." })));
  const sat = await rpc("staff_satisfacao", { p_dias: 180 }).catch(() => null);
  if (sat) parts.push(renderSatisfacao(sat));
  area.replaceChildren(...parts);
}

/** A nota da noite do selo (de 0 a 10), sem nomes: média, NPS e os porquês mais recentes. */
function renderSatisfacao(s) {
  const card = ([k, v, d]) => el("div", { class: "numero-card" },
    el("p", { class: "rotulo" }, k), el("p", { class: "numero-valor" }, String(v)), el("p", { class: "ajuda" }, d));
  return el("section", { class: "bloco" }, el("h2", {}, "Noite do selo"),
    el("p", { class: "secundario prosa intro-aba" }, `Depois de subir de grau, o portal pergunta uma vez: de 0 a 10, quanto a pessoa indicaria a Ágora, e por quê. Últimos ${s.dias} dias, sem nomes.`),
    el("div", { class: "numeros" }, [
      ["Respostas", s.respostas, `${s.dispensaram} preferiram não responder`],
      ["Nota média", s.media == null ? "—" : Number(s.media).toLocaleString("pt-BR"), "de 0 a 10"],
      ["NPS", s.nps ?? "—", "% de notas 9 e 10 menos % de 0 a 6"],
      ["Notas", `${s.promotores} · ${s.neutros} · ${s.detratores}`, "9 e 10 · 7 e 8 · 0 a 6"],
    ].map(card)),
    s.comentarios.length
      ? el("ul", { class: "lista-filetes" }, s.comentarios.map((c) => el("li", {},
        el("p", {}, `“${c.porque}”`),
        el("p", { class: "ajuda" }, `Nota ${c.nota ?? "—"} · ${gradeLabel(c.grau)} · ${formatDate(c.em)}`))))
      : vazio({ nivel: 0, texto: "Nenhum porquê escrito ainda." }));
}

// ---------- Assinaturas ----------

async function renderSubscriptions(area) {
  const [mem, rem, cup, link] = await Promise.all([
    sb.from("members").select("id, name, email, whatsapp, whatsapp_optin_at, status, plan, payment_method, price, welcome_sent_at, paid_until").order("created_at", { ascending: false }),
    sb.from("removal_queue").select("id, reason, created_at, member_id").is("removed_at", null).order("created_at"),
    sb.from("coupons").select("*").order("created_at", { ascending: false }),
    sb.from("settings").select("value").eq("key", "group_link").maybeSingle(),
  ]);
  for (const r of [mem, rem, cup, link]) if (r.error) throw r.error;
  const bolsas = await rpc("staff_bolsas_padrinhos").catch(() => null);
  const byId = Object.fromEntries(mem.data.map((m) => [m.id, m]));
  const pendWelcome = mem.data.filter((m) => m.status === "ativo" && !m.welcome_sent_at && m.whatsapp_optin_at);

  const linkInput = el("input", { type: "url", value: link.data?.value ?? "", placeholder: "https://chat.whatsapp.com/…", "aria-label": "Link do grupo" });
  const code = el("input", { type: "text", placeholder: "BOLSA-NOME", "aria-label": "Código do cupom" });
  const pct = select([[100, "100%"], [50, "50%"]], 100, { "aria-label": "Desconto" });
  const uses = el("input", { type: "number", min: "1", value: "1", "aria-label": "Limite de usos" });

  area.replaceChildren(...[
    el("section", { class: "bloco" }, el("h2", {}, "Remover do grupo"),
      table([
        { label: "Pessoa", render: (r) => byId[r.member_id]?.name ?? "—" },
        { label: "WhatsApp", render: (r) => byId[r.member_id]?.whatsapp ?? "—" },
        { label: "Motivo", render: (r) => r.reason },
        { label: "Desde", render: (r) => formatDate(r.created_at) },
        { label: "", class: "dir", render: (r) => el("button", { type: "button", class: "btn btn-pequeno", onclick: async () => {
          if (await run(async () => { const x = await sb.from("removal_queue").update({ removed_at: new Date().toISOString() }).eq("id", r.id); if (x.error) throw x.error; }, "Marcado como removido.")) renderSubscriptions(area);
        } }, "Já removi") },
      ], rem.data, "Ninguém para remover.")),
    el("section", { class: "bloco" }, el("h2", {}, "Boas-vindas pendentes"),
      el("p", { class: "secundario prosa intro-aba" }, "Assinantes ativos que ainda não receberam o link do grupo. Mande pelo WhatsApp e marque aqui."),
      table([
        { label: "Pessoa", render: (r) => r.name },
        { label: "WhatsApp", render: (r) => r.whatsapp },
        { label: "", class: "dir", render: (r) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
          if (await run(async () => { const x = await sb.from("members").update({ welcome_sent_at: new Date().toISOString() }).eq("id", r.id); if (x.error) throw x.error; }, "Boas-vindas marcada como enviada.")) renderSubscriptions(area);
        } }, "Marcar enviada") },
      ], pendWelcome, "Nenhuma boas-vindas pendente.")),
    el("section", { class: "bloco" }, el("h2", {}, "Link do grupo"),
      el("form", { class: "linha-campos", onsubmit: async (e) => {
        e.preventDefault();
        if (!/^https:\/\/\S+$/.test(linkInput.value.trim())) return toast("O link precisa começar com https://", "erro");
        await run(async () => { const x = await sb.from("settings").upsert({ key: "group_link", value: linkInput.value.trim() }); if (x.error) throw x.error; }, "Link salvo.");
      } }, linkInput, el("button", { type: "submit", class: "btn btn-pequeno" }, "Salvar"))),
    el("section", { class: "bloco" }, el("h2", {}, "Cupons de bolsa"),
      el("form", { class: "linha-campos", onsubmit: async (e) => {
        e.preventDefault();
        const c = code.value.trim().toUpperCase();
        if (!/^[A-Z0-9-]{4,40}$/.test(c)) return toast("Código: 4 a 40 letras, números ou hífen.", "erro");
        if (await run(async () => {
          const x = await sb.from("coupons").insert({ code: c, percent_off: Number(pct.value), max_uses: uses.value ? Number(uses.value) : null });
          if (x.error) throw x.error;
        }, "Cupom criado.")) renderSubscriptions(area);
      } }, code, pct, uses, el("button", { type: "submit", class: "btn btn-pequeno" }, "Criar")),
      table([
        { label: "Código", render: (r) => r.code },
        { label: "Desconto", render: (r) => `${r.percent_off}%` },
        { label: "Usos", render: (r) => `${r.uses}${r.max_uses ? ` / ${r.max_uses}` : ""}` },
        { label: "", class: "dir", render: (r) => el("button", { type: "button", class: "link link-ouro", onclick: async () => {
          if (await run(async () => { const x = await sb.from("coupons").update({ active: !r.active }).eq("code", r.code); if (x.error) throw x.error; }, "Cupom atualizado.")) renderSubscriptions(area);
        } }, r.active ? "desativar" : "reativar") },
      ], cup.data, "Nenhum cupom.")),
    bolsas && el("section", { class: "bloco" }, el("h2", {}, "Bolsas solidárias"),
      el("p", { class: "secundario prosa intro-aba" }, "A cada três afilhados com assinatura paga ativa, abre sozinha uma bolsa integral em nome do padrinho: um cupom de 100%, de um uso. Entregue o código a quem não pode pagar e conte ao padrinho."),
      table([
        { label: "Padrinho", render: (r) => `${r.padrinho} · ${gradeLabel(r.grau)}` },
        { label: "Afilhados", render: (r) => `${r.afilhados} (${r.assinantes} ${r.assinantes === 1 ? "assina" : "assinam"})` },
        { label: "Próxima bolsa", render: (r) => { const f = 3 - (r.assinantes % 3); return `falta${f === 1 ? "" : "m"} ${f}`; } },
        { label: "Bolsas abertas", render: (r) => r.bolsas.length
          ? r.bolsas.map((b) => `${b.cupom} (${b.usada ? "usada" : b.ativa ? "livre" : "desativada"})`).join(", ") : "—" },
      ], bolsas, "Nenhum padrinho com afilhados ainda.")),
  ].filter(Boolean));
}

// ---------- Financeiro (fundador) ----------

async function renderFinance(area) {
  const [f, m, fu] = await Promise.all([rpc("staff_finance"), rpc("staff_metrics").catch(() => null), rpc("staff_funil", { p_dias: 90 }).catch(() => null)]);
  const brl = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const cards = [
    ["Assinaturas ativas", f.ativos, `${f.ativos_pagantes} pagantes · ${f.bolsistas} bolsistas`],
    ["Receita recorrente (mês)", brl(f.receita_recorrente), `${f.mensais} mensais · ${f.anuais} anuais${f.apoiadores ? ` · ${f.apoiadores} apoiadores` : ""}`],
    ["Recebido neste mês", brl(f.receita_mes), "cobranças confirmadas"],
    ["Fora", f.cancelados + f.inadimplentes, `${f.cancelados} cancelados · ${f.inadimplentes} inadimplentes · ${f.pendentes} pendentes`],
  ];
  area.replaceChildren(...[
    el("div", { class: "numeros" }, cards.map(([k, v, d]) => el("div", { class: "numero-card" },
      el("p", { class: "rotulo" }, k), el("p", { class: "numero-valor" }, String(v)), el("p", { class: "ajuda" }, d)))),
    el("section", { class: "bloco" }, el("h2", {}, "Entradas e saídas por mês"),
      table([
        { label: "Mês", render: (r) => r.mes },
        { label: "Entradas", render: (r) => r.entradas },
        { label: "Saídas", render: (r) => r.saidas },
      ], f.por_mes)),
    fu && renderFunil(fu),
    m && renderMetrics(m),
  ].filter(Boolean));
}

const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "—");

/** Funil por origem e a estrela-guia (ofício completo em 3 ou mais dias da semana). */
function renderFunil(fu) {
  const maior = Math.max(1, ...fu.estrela_semanas.map((s) => s.pessoas));
  const card = ([k, v, d]) => el("div", { class: "numero-card" },
    el("p", { class: "rotulo" }, k), el("p", { class: "numero-valor" }, String(v)), el("p", { class: "ajuda" }, d));
  return el("section", { class: "bloco" }, el("h2", {}, `Funil dos últimos ${fu.dias} dias`),
    el("div", { class: "numeros" }, [
      ["Estrela-guia", fu.estrela_norte, "pessoas com o ofício completo em 3 ou mais dos últimos 7 dias"],
      ["Plano anual", fu.pct_anual == null ? "—" : `${fu.pct_anual}%`, "das assinaturas pagas ativas"],
      ["Continuam no 2º mês", fu.retencao_2o_mes == null ? "—" : `${fu.retencao_2o_mes}%`, `de ${fu.coorte_2o_mes} que entraram há 2 a 4 meses`],
      ["Chegaram por convite", fu.pct_convite == null ? "—" : `${fu.pct_convite}%`, "das contas criadas no período"],
    ].map(card)),
    el("h3", { class: "subtitulo-bloco" }, "Estrela-guia por semana"),
    el("ul", { class: "barras", "aria-label": "Pessoas com ofício em 3 ou mais dias, por semana" }, fu.estrela_semanas.map((s) =>
      el("li", {}, el("span", { class: "barras-rotulo" }, `${s.semana.slice(8, 10)}/${s.semana.slice(5, 7)}`),
        el("span", { class: "barras-trilho" }, el("span", { class: "barras-valor", style: `width: ${(100 * s.pessoas) / maior}%` })),
        el("span", { class: "barras-numero" }, String(s.pessoas))))),
    el("h3", { class: "subtitulo-bloco" }, "Cadastros por origem"),
    table([
      { label: "Origem", render: (r) => r.origem },
      { label: "Cadastros", render: (r) => r.cadastros },
      { label: "Ofício em 48 h", render: (r) => `${r.ativaram_48h} (${pct(r.ativaram_48h, r.cadastros)})` },
      { label: "Assinaram", render: (r) => `${r.assinaram} (${pct(r.assinaram, r.cadastros)})` },
    ], fu.por_origem, "Nenhum cadastro no período."));
}

function renderMetrics(m) {
  return el("section", { class: "bloco" }, el("h2", {}, "Engajamento"),
    el("div", { class: "numeros" }, [
      ["Leram o texto do mês", `${m.leram_texto_mes} de ${m.ativos_portal}`, "abriram o PDF ou o áudio nos últimos 30 dias"],
      ["Marcaram leituras", m.marcaram_leitura, "contas com leitura marcada nos últimos 30 dias"],
      ["Conversas de dupla", m.conversas_semana, "registradas nesta semana"],
      ["Provas", `${m.provas_abertas} abertas`, `${m.provas_passa} passa · ${m.provas_ainda_nao} ainda não (total)`],
    ].map(([k, v, d]) => el("div", { class: "numero-card" },
      el("p", { class: "rotulo" }, k), el("p", { class: "numero-valor" }, String(v)), el("p", { class: "ajuda" }, d)))));
}

// ---------- Equipe e histórico (fundador) ----------

async function renderTeam(area) {
  const [team, audit] = await Promise.all([rpc("staff_team"), rpc("staff_audit", { p_limit: 80 })]);
  const ROLES = ["fundador", "acolhimento", "escada", "ritos", "membros"];
  const find = el("input", { type: "search", placeholder: "Buscar pessoa para a equipe (nome ou e-mail)", "aria-label": "Buscar pessoa" });
  const results = el("div", {});
  find.addEventListener("change", async () => {
    if (!find.value.trim()) return results.replaceChildren();
    const rows = await run(() => rpc("staff_members", { p_search: find.value.trim(), p_grade: null }));
    if (!rows) return;
    results.replaceChildren(el("ul", { class: "lista-filetes" }, rows.slice(0, 10).map((p) => el("li", { class: "linha-acao" },
      el("span", {}, `${p.name || "(sem nome)"} · ${p.email}`),
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
        if (await run(() => rpc("staff_set_role", { p_profile: p.id, p_role: "membros", p_on: true }), "Adicionado à equipe (papel membros).")) renderTeam(area);
      } }, "Adicionar à equipe")))));
  });

  area.replaceChildren(
    el("section", { class: "bloco" }, el("h2", {}, "Equipe"),
      table([
        { label: "Pessoa", render: (p) => el("span", {}, p.name, el("span", { class: "ajuda bloco-linha" }, p.email)) },
        ...ROLES.map((r) => ({ label: r, render: (p) => el("input", {
          type: "checkbox", "aria-label": `${r} para ${p.name}`, checked: (p.roles ?? []).includes(r),
          onchange: async (e) => {
            const ok = await run(() => rpc("staff_set_role", { p_profile: p.id, p_role: r, p_on: e.target.checked }), "Papel atualizado.");
            if (!ok) e.target.checked = !e.target.checked;
          },
        }) })),
      ], team),
      el("div", { class: "busca-equipe" }, find, results)),
    el("section", { class: "bloco" }, el("h2", {}, "Histórico de alterações"),
      table([
        { label: "Quando", render: (a) => formatDateTime(a.at) },
        { label: "Quem", render: (a) => a.actor },
        { label: "O quê", render: (a) => `${a.table_name} · ${({ INSERT: "criou", UPDATE: "alterou", DELETE: "apagou" })[a.op]}` },
        { label: "Detalhe", render: (a) => diff(a) },
      ], audit, "Nenhuma alteração registrada.")));
}

function diff(a) {
  if (a.op !== "UPDATE") return a.row_id ?? "";
  const keys = Object.keys(a.new ?? {}).filter((k) => k !== "updated_at" && JSON.stringify(a.new[k]) !== JSON.stringify(a.old?.[k]));
  return keys.slice(0, 4).map((k) => `${k}: ${short(a.old?.[k])} → ${short(a.new[k])}`).join("; ") + (keys.length > 4 ? "…" : "");
}
const short = (v) => { const s = v == null ? "—" : typeof v === "string" ? v : JSON.stringify(v); return s.length > 40 ? `${s.slice(0, 40)}…` : s; };

// ---------- Início ----------

try {
  await start();
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
