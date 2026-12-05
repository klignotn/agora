// @ts-check
// Painel: aba Turmas (papéis acolhimento e ritos). Pedidos de troca de dupla e quem está sem padrinho
// (só acolhimento), as turmas de cada grau com o sorteio de duplas, e a nota da noite do selo.
import { el, formatDate, gradeLabel, toast } from "./sb.js";
import { vazio } from "./ui.js";
import { can, rpc, run, select } from "./painel-comum.js";

export async function renderTurmasAdmin(area) {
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
            if (await run(() => rpc("staff_resolve_swap", { p_request: t.id, p_redraw: true }), "Dupla desfeita e novo sorteio feito.")) renderTurmasAdmin(area);
          } }, "Desfazer e sortear"),
          el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
            if (await run(() => rpc("staff_resolve_swap", { p_request: t.id, p_redraw: false }), "Dupla desfeita.")) renderTurmasAdmin(area);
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
            if (await run(() => rpc("staff_set_sponsor", { p_afilhado: p.id, p_padrinho: sel.value }), "Padrinho indicado.")) renderTurmasAdmin(area);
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
            if (n !== false) { toast(`${n} dupla(s) sorteada(s).`); renderTurmasAdmin(area); }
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
