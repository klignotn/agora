// @ts-check
// Painel, aba Cursos (papel escada): candidaturas de criadores, cursos (revisar, publicar, arquivar,
// percentual combinado), cursos da casa, vendas e saldos. Quem tem banca no Mercado recebe os
// cursos junto com ela; para os outros, o repasse é feito por fora e lançado aqui (só o fundador).
import { el, formatDate } from "./sb.js";
import { can, dialog, rpc, run, select, table } from "./painel-comum.js";

const brl = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const STATUS_C = [["nova", "Nova"], ["em_conversa", "Em conversa"], ["aprovada", "Aprovada"], ["recusada", "Recusada"]];
const STATUS_CURSO = [["rascunho", "Rascunho"], ["em_revisao", "Em revisão"], ["publicado", "Publicado"], ["arquivado", "Arquivado"]];

export async function renderCursosAdmin(area) {
  const d = await rpc("staff_cursos");
  const recarregar = () => renderCursosAdmin(area);

  const candidatura = (c) => {
    const st = select(STATUS_C, c.status, { "aria-label": "Situação" });
    const nota = el("textarea", { rows: "3", "aria-label": "Nota da equipe" }, c.nota_equipe ?? "");
    dialog(`Proposta de ${c.nome}`, el("div", {},
      el("p", {}, el("strong", {}, c.formato === "oficina" ? "Oficina" : "Curso"), ` · ${c.area} · ${c.email}`),
      el("p", { style: "white-space: pre-wrap" }, c.proposta),
      c.links ? el("p", { class: "secundario" }, c.links) : null,
      el("label", {}, "Situação ", st), el("label", {}, "Nota da equipe", nota),
      el("p", { class: "ajuda" }, "Aprovar abre o espaço de criação para a conta do mesmo e-mail (a pessoa precisa ter conta).")),
    [el("button", { class: "btn", type: "button", onclick: async (e) => {
      if (await run(() => rpc("staff_candidatura", { p_id: c.id, p_status: st.value, p_nota: nota.value || null }), "Candidatura atualizada.")) {
        e.target.closest("dialog").close();
        recarregar();
      }
    } }, "Salvar")]);
  };

  const curso = (c) => {
    const st = select(STATUS_CURSO, c.status, { "aria-label": "Situação" });
    const pct = el("input", { type: "number", min: "0", max: "100", step: "0.5", value: c.percentual_criador ?? "", placeholder: "regra padrão", "aria-label": "Percentual de quem criou" });
    const nota = el("textarea", { rows: "3", "aria-label": "Nota para quem criou" }, c.nota_equipe ?? "");
    dialog(c.titulo, el("div", {},
      el("p", {}, `${c.criador} · ${brl(c.preco)} · ${c.aulas} aulas · ${c.vendas} vendas (${brl(c.receita)})`),
      el("p", {}, el("a", { href: `curso.html?c=${encodeURIComponent(c.slug)}`, target: "_blank" }, "Ver a página (prévia)")),
      el("label", {}, "Situação ", st),
      el("label", {}, "Percentual de quem criou (vazio: 80%, a regra de todos)", pct),
      el("label", {}, "Nota para quem criou", nota)),
    [el("button", { class: "btn", type: "button", onclick: async (e) => {
      const p = pct.value === "" ? null : Number(pct.value);
      if (await run(() => rpc("staff_curso", { p_id: c.id, p_status: st.value, p_percentual: p, p_nota: nota.value || null }), "Curso atualizado.")) {
        e.target.closest("dialog").close();
        recarregar();
      }
    } }, "Salvar")]);
  };

  const novoCurso = () => {
    const titulo = el("input", { type: "text", maxlength: "160", "aria-label": "Título" });
    const slug = el("input", { type: "text", maxlength: "80", placeholder: "endereco-do-curso", "aria-label": "Endereço" });
    const preco = el("input", { type: "number", min: "5", step: "0.10", "aria-label": "Preço" });
    const formato = select([["curso", "Curso"], ["oficina", "Oficina"]], "curso", { "aria-label": "Formato" });
    const resumo = el("input", { type: "text", maxlength: "400", "aria-label": "Resumo" });
    dialog("Curso da casa", el("div", {},
      el("label", {}, "Título", titulo), el("label", {}, "Endereço (letras, números e hífens)", slug),
      el("label", {}, "Preço (R$)", preco), el("label", {}, "Formato ", formato), el("label", {}, "Resumo", resumo),
      el("p", { class: "ajuda" }, "Sem criador: a receita é toda da Ágora. As aulas entram depois, no curso.")),
    [el("button", { class: "btn", type: "button", onclick: async (e) => {
      if (await run(() => rpc("staff_novo_curso", { p_titulo: titulo.value, p_slug: slug.value, p_preco: Number(preco.value), p_formato: formato.value, p_resumo: resumo.value }), "Curso criado.")) {
        e.target.closest("dialog").close();
        recarregar();
      }
    } }, "Criar")]);
  };

  const aula = (c) => {
    const titulo = el("input", { type: "text", maxlength: "160", "aria-label": "Título da aula" });
    const yt = el("input", { type: "text", maxlength: "11", "aria-label": "ID do vídeo no YouTube" });
    const pos = el("input", { type: "number", min: "1", value: String(c.aulas + 1), "aria-label": "Ordem" });
    const dur = el("input", { type: "number", min: "1", "aria-label": "Duração (min)" });
    const aberta = el("input", { type: "checkbox" });
    dialog(`Nova aula · ${c.titulo}`, el("div", {},
      el("label", {}, "Título", titulo), el("label", {}, "ID do vídeo no YouTube", yt), el("label", {}, "Ordem", pos),
      el("label", {}, "Duração (min)", dur), el("label", { class: "check" }, aberta, " aberta a todos")),
    [el("button", { class: "btn", type: "button", onclick: async (e) => {
      if (await run(() => rpc("staff_salvar_aula", { p_curso: c.id, p_id: null, p_posicao: Number(pos.value) || 1, p_titulo: titulo.value, p_youtube_id: yt.value, p_duracao_min: Number(dur.value) || null, p_aberta: aberta.checked }), "Aula salva.")) {
        e.target.closest("dialog").close();
        recarregar();
      }
    } }, "Salvar")]);
  };

  const repasse = (cr) => {
    const tipo = select([["repasse", "Repasse feito (sai do saldo)"], ["ajuste", "Ajuste (+ ou −)"]], "repasse", { "aria-label": "Tipo" });
    const valor = el("input", { type: "number", step: "0.01", value: cr.saldo > 0 ? String(cr.saldo) : "", "aria-label": "Valor" });
    const nota = el("input", { type: "text", maxlength: "500", placeholder: "Pix em 05/01, comprovante…", "aria-label": "Descrição" });
    dialog(`Lançamento · ${cr.nome}`, el("div", {}, el("p", {}, `Saldo a receber: ${brl(cr.saldo)}`),
      el("label", {}, "Tipo ", tipo), el("label", {}, "Valor (R$)", valor), el("label", {}, "Descrição", nota)),
    [el("button", { class: "btn", type: "button", onclick: async (e) => {
      if (await run(() => rpc("staff_lancamento_criador", { p_criador: cr.profile_id, p_tipo: tipo.value, p_valor: Number(valor.value), p_nota: nota.value }), "Lançamento registrado.")) {
        e.target.closest("dialog").close();
        recarregar();
      }
    } }, "Registrar")]);
  };

  area.replaceChildren(
    el("section", { class: "bloco" }, el("h2", {}, "Candidaturas de criadores"),
      table([
        { label: "Quando", render: (r) => formatDate(r.created_at) },
        { label: "Nome", render: (r) => r.nome },
        { label: "Formato", render: (r) => r.formato },
        { label: "Tema", render: (r) => r.area },
        { label: "Situação", render: (r) => STATUS_C.find(([v]) => v === r.status)?.[1] ?? r.status },
        { label: "", render: (r) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => candidatura(r) }, "Abrir") },
      ], d.candidaturas, "Nenhuma candidatura ainda.")),
    el("section", { class: "bloco" }, el("h2", {}, "Cursos"),
      el("p", {}, el("button", { type: "button", class: "btn btn-pequeno", onclick: novoCurso }, "Novo curso da casa")),
      table([
        { label: "Curso", render: (r) => r.titulo },
        { label: "Criador", render: (r) => r.criador },
        { label: "Situação", render: (r) => STATUS_CURSO.find(([v]) => v === r.status)?.[1] ?? r.status },
        { label: "Preço", render: (r) => brl(r.preco) },
        { label: "Vendas", render: (r) => `${r.vendas} · ${brl(r.receita)}` },
        { label: "", render: (r) => el("span", {},
          el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => curso(r) }, "Revisar"), " ",
          r.criador.startsWith("Ágora") && r.status !== "publicado" ? el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => aula(r) }, "Aula") : null) },
      ], d.cursos, "Nenhum curso ainda.")),
    el("section", { class: "bloco" }, el("h2", {}, "Criadores e saldos"),
      el("p", { class: "ajuda" }, "O saldo é o que a Ágora deve a cada criador: vendas menos estornos e repasses. Quem tem banca no Mercado com a chave Pix conferida recebe junto, no repasse de sexta. Para os outros, pague por fora e registre aqui."),
      table([
        { label: "Criador", render: (r) => r.nome },
        { label: "Saldo", render: (r) => brl(r.saldo) },
        { label: "", render: (r) => can() ? el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => repasse(r) }, "Lançar repasse") : "" },
      ], d.criadores, "Nenhum criador aprovado ainda.")),
    el("section", { class: "bloco" }, el("h2", {}, "Últimas vendas"),
      table([
        { label: "Quando", render: (r) => formatDate(r.em) },
        { label: "Curso", render: (r) => r.curso },
        { label: "Canal", render: (r) => r.canal },
        { label: "Valor", render: (r) => brl(r.valor) },
        { label: "Criador", render: (r) => brl(r.valor_criador) },
        { label: "Situação", render: (r) => r.status },
      ], d.vendas, "Nenhuma venda ainda.")));
}
