// @ts-check
// Painel: aba Turmas (papéis acolhimento e ritos). As reuniões de quinta com quem esteve, quem está sem
// padrinho (só acolhimento), as turmas de cada grau e a nota da noite do selo.
import { el, formatDate, gradeLabel, icon, toast } from "./sb.js";
import { vazio } from "./ui.js";
import { can, dialog, rpc, run, select, table } from "./painel-comum.js";

export async function renderTurmasAdmin(area) {
  const [reunioes, cohorts, queue] = await Promise.all([
    rpc("staff_reunioes"),
    rpc("staff_cohorts"),
    can("acolhimento") ? rpc("staff_relations_queue") : Promise.resolve(null),
  ]);
  const parts = [renderReunioes(reunioes, cohorts, () => renderTurmasAdmin(area))];

  if (queue) {
    const vols = queue.voluntarios;
    parts.push(el("section", { class: "bloco" }, el("h2", {}, "Sem padrinho ou madrinha"),
      el("p", { class: "secundario prosa intro-aba" }, `${vols.length} ${vols.length === 1 ? "voluntário" : "voluntários"} para apadrinhar (Grau III em diante).`),
      queue.sem_padrinho.length ? el("ul", { class: "lista-filetes" }, queue.sem_padrinho.map((p) => {
        const sel = select([["", "Escolha um voluntário"], ...vols.map((v) => [v.id, `${v.name} · ${gradeLabel(v.grade_level)} · ${v.afilhados} afilhado(s)`])], "", { "aria-label": `Padrinho para ${p.name}` });
        return el("li", { class: "linha-acao" },
          el("div", {}, el("p", {}, p.name || "(sem nome)"), el("p", { class: "ajuda" }, `${gradeLabel(p.grade_level)} · conta de ${formatDate(p.created_at)}`)),
          el("div", { class: "item-acoes" }, sel, el("button", { type: "button", class: "btn btn-pequeno", onclick: async () => {
            if (!sel.value) return toast("Escolha um voluntário.", "erro");
            if (await run(() => rpc("staff_set_sponsor", { p_afilhado: p.id, p_padrinho: sel.value }), "Padrinho indicado.")) renderTurmasAdmin(area);
          } }, "Indicar")));
      })) : vazio({ nivel: 0, texto: "Todo mundo tem padrinho ou madrinha." })));
  }

  parts.push(el("section", { class: "bloco" }, el("h2", {}, "Turmas"),
    el("p", { class: "secundario prosa intro-aba" }, "Quem entrou em cada grau em cada data (a turma)."),
    cohorts.length ? el("div", { class: "fila" }, cohorts.map((c) => {
      return el("article", { class: "fila-item" },
        el("div", { class: "fila-cabeca" },
          el("p", { class: "fila-titulo" }, `${gradeLabel(c.grade_level)} · turma de ${formatDate(c.cohort)}`),
          el("span", { class: "ajuda" }, `${c.membros.length} ${c.membros.length === 1 ? "pessoa" : "pessoas"}`)),
        el("p", { class: "turma-nomes" }, c.membros.map((m) => m.name || "(sem nome)").join(", ")));
    })) : vazio({ nivel: 0, texto: "Nenhuma turma ainda." })));
  const sat = await rpc("staff_satisfacao", { p_dias: 180 }).catch(() => null);
  if (sat) parts.push(renderSatisfacao(sat));
  area.replaceChildren(...parts);
}

/** As quintas já feitas e a próxima, com quem marcou presença. */
function renderReunioes(reunioes, cohorts, recarregar) {
  return el("section", { class: "bloco", "aria-labelledby": "t-reunioes" }, el("h2", { id: "t-reunioes" }, "Reuniões de quinta"),
    el("p", { class: "secundario prosa intro-aba" }, "A presença se marca sozinha quando a pessoa entra pelo portal. Aqui você acerta: inclui quem entrou direto no Discord e tira quem não foi. As pautas ficam em Conteúdo."),
    table([
      { label: "Quinta", render: (r) => formatDate(r.data) },
      { label: "Tema", render: (r) => r.titulo },
      { label: "Presentes", class: "numero", render: (r) => (r.passou || r.pessoas.length ? String(r.pessoas.length) : "—") },
      { label: "", class: "dir", render: (r) => r.passou && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => abrirPresenca(r, cohorts, recarregar) }, "Lista") },
    ], reunioes, "Nenhuma pauta marcada."));
}

function abrirPresenca(r, cohorts, recarregar) {
  const todos = new Map(cohorts.flatMap((c) => c.membros.map((m) => [m.id, { id: m.id, nome: m.name || "(sem nome)", grau: c.grade_level }])));
  const rotulo = (p) => `${p.nome} · ${gradeLabel(p.grau)}`;
  let mudou = false;
  const lista = el("ul", { class: "presentes" });
  const nomes = el("datalist", { id: "nomes-reuniao" });
  const campo = el("input", { type: "search", list: "nomes-reuniao", placeholder: "Nome de quem esteve", "aria-label": "Incluir uma pessoa" });
  const marcar = async (p, esteve) => {
    if (!await run(() => rpc("staff_presenca_reuniao", { p_data: r.data, p_profile: p.id, p_esteve: esteve }), esteve ? "Presença incluída." : "Presença retirada.")) return;
    mudou = true;
    r.pessoas = esteve ? [...r.pessoas, p].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")) : r.pessoas.filter((x) => x.id !== p.id);
    desenhar();
  };
  const desenhar = () => {
    const foi = new Set(r.pessoas.map((p) => p.id));
    lista.replaceChildren(...(r.pessoas.length ? r.pessoas.map((p) => el("li", {}, el("span", {}, rotulo(p)),
      el("button", { type: "button", class: "link", "aria-label": `Tirar ${p.nome}`, onclick: () => marcar(p, false) }, icon("fechar", "16"), "Tirar")))
      : [el("li", { class: "secundario" }, "Ninguém marcou presença.")]));
    nomes.replaceChildren(...[...todos.values()].filter((p) => !foi.has(p.id)).map((p) => el("option", { value: rotulo(p) })));
  };
  const incluir = el("form", { class: "filtros", onsubmit: (e) => {
    e.preventDefault();
    const p = [...todos.values()].find((x) => rotulo(x) === campo.value.trim() && !r.pessoas.some((y) => y.id === x.id));
    if (!p) return toast("Escolha um nome da lista.", "erro");
    campo.value = "";
    marcar(p, true);
  } }, campo, nomes, el("button", { type: "submit", class: "btn btn-pequeno" }, "Incluir"));
  desenhar();
  dialog(`${formatDate(r.data)} · ${r.titulo}`, el("div", {}, incluir, lista)).addEventListener("close", () => { if (mudou) recarregar(); });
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
