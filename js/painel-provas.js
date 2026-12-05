// Painel: aba Provas (papel escada). Monografias enviadas e em leitura, com os avaliadores sorteados,
// o prazo de cada um, "substituir" quem passou do prazo e "sortear mais um" (em empate, um terceiro).
import { el, formatDate, gradeLabel, toast } from "./sb.js";
import { vazio } from "./ui.js";
import { rpc, run, STATUS_PROVA } from "./painel-comum.js";

export async function renderProvasAdmin(area) {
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
                if (await run(() => rpc("staff_replace_reviewer", { p_review: r.id }), "Avaliador substituído.")) renderProvasAdmin(area);
              } }, "substituir"));
          }))
          : el("p", { class: "erro" }, "Nenhum avaliador disponível no sorteio: verifique os voluntários."),
        el("div", { class: "item-acoes" }, el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
          const n = await run(() => rpc("staff_add_reviewer", { p_monograph: m.id }));
          if (n === false) return;
          toast(n ? "Mais um avaliador sorteado." : "Nenhum voluntário elegível para sortear.", n ? "ok" : "erro");
          renderProvasAdmin(area);
        } }, "Sortear mais um avaliador")));
    })) : vazio({ nivel: 0, texto: "Nenhuma prova esperando leitura." }));
}
