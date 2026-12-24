// @ts-check
// Painel: abas Membros e Assiduidade (papéis membros e acolhimento). A lista de membros com filtro
// por grau e assiduidade, a ficha de cada pessoa (dados, requisitos, relações, provas, histórico de
// grau, notas da equipe, mudar grau e redefinir senha) e as listas "para cuidar" e "para convidar".
import { avatar, el, formatDate, gradeLabel, icon, todayBR } from "./sb.js";
import { can, dialog, gradeOptions, papeis, rpc, run, select, STATUS_PROVA, table } from "./painel-comum.js";

const STATUS_ASSINATURA = { ativo: "ativa", pendente: "pendente", cancelado: "cancelada", inadimplente: "inadimplente" };

// ---------- Membros ----------

export async function renderMembrosAdmin(area) {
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

export async function renderAssiduidadeAdmin(area) {
  const l = await rpc("staff_assiduidade_listas");
  const recarregar = () => renderAssiduidadeAdmin(area);
  area.replaceChildren(
    el("p", { class: "secundario prosa intro-aba" }, "Índice dos últimos 90 dias, recalculado todo dia: presença nas luas cheias, leituras, reuniões de quinta, monografia no prazo, avaliações, presença diária e encontros de padrinho. Só a equipe vê; não muda a subida de grau e nunca usa o diário."),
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

// ---------- Ficha do membro ----------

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
    can("membros") && (!m.roles?.length || papeis().includes("fundador")) && formSenha(m));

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
