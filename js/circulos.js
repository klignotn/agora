// @ts-check
// Círculos de leitura (Magia na Prática, assinantes): grupos pequenos do mesmo grau que leem juntos
// e se encontram uma vez por mês por vídeo. O link da sala e os nomes só aparecem para quem está
// dentro. As duas últimas vagas de cada círculo são garantidas para o plano anual.
// Os dados vêm de circulos_lista(); entrar e sair passam por entrar_circulo() e sair_circulo().
import { authMessage, el, formatDateTime, icon, sb, toast } from "./sb.js";

export function secaoCirculos({ assinante, assinarHref }) {
  const corpo = el("div", { class: "circulos", "aria-live": "polite" }, el("p", { class: "ajuda" }, "Carregando…"));

  function cartao(c, { anual, jaDentro }) {
    const livres = c.vagas - c.ocupadas;
    const soAnual = livres > 0 && livres <= 2 && !anual;
    const acao = c.dentro
      ? el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => mudar("sair_circulo", c.id, "Você saiu do círculo.") }, "Sair do círculo")
      : livres <= 0 ? el("p", { class: "ajuda" }, "Completo.")
      : soAnual ? el("p", { class: "ajuda" }, icon("cadeado", "16"), " As últimas vagas são do plano anual.")
      : jaDentro ? null
      : el("button", { type: "button", class: "btn btn-pequeno", onclick: () => mudar("entrar_circulo", c.id, "Bem-vindo ao círculo.") }, "Entrar");
    return el("article", { class: `circulo${c.dentro ? " dentro" : ""}` },
      el("h3", {}, c.nome),
      c.leitura && el("p", { class: "rotulo" }, c.leitura),
      c.descricao && el("p", { class: "secundario" }, c.descricao),
      el("p", { class: "item-det" }, [c.proximo_em && `Próximo encontro: ${formatDateTime(c.proximo_em)}`,
        `${c.ocupadas} de ${c.vagas} lugares`].filter(Boolean).join(" · ")),
      c.dentro && c.pessoas?.length && el("p", { class: "ajuda" }, `Com você: ${c.pessoas.join(", ")}.`),
      c.dentro && c.call_url && el("a", { class: "btn btn-pequeno", href: c.call_url, target: "_blank", rel: "noopener" }, "Entrar na sala", icon("seta-fora", "16")),
      acao);
  }

  async function mudar(rpc, id, ok) {
    const { error } = await sb.rpc(rpc, { p_id: id });
    if (error) return toast(authMessage(error), "erro");
    toast(ok);
    carregar();
  }

  async function carregar() {
    const { data, error } = await sb.rpc("circulos_lista");
    if (error) { corpo.replaceChildren(el("p", { class: "ajuda" }, authMessage(error))); return; }
    const itens = data?.itens ?? [];
    const jaDentro = itens.some((c) => c.dentro);
    corpo.replaceChildren(itens.length
      ? el("div", { class: "magia-grade" }, itens.map((c) => cartao(c, { anual: Boolean(data.anual), jaDentro })))
      : el("p", { class: "ajuda" }, "Os círculos do seu grau abrem em breve."),
      !data?.anual && el("p", { class: "ajuda" }, "Quem assina o plano anual tem lugar garantido: as duas últimas vagas de cada círculo ficam para o anual."));
  }

  if (assinante) carregar();
  return el("section", { class: "bloco", id: "circulos", "aria-labelledby": "t-circulos" },
    el("h2", { id: "t-circulos" }, "Círculos de leitura"),
    el("p", { class: "secundario prosa" }, "Poucas pessoas do mesmo grau, um texto, um encontro por mês por vídeo. O que se lê junto se guarda melhor."),
    assinante ? corpo
      : el("p", { class: "magia-trancado" }, icon("cadeado", "16"), el("span", {}, "Os círculos são para assinantes. "),
        el("a", { class: "link link-ouro", href: assinarHref }, "Assinar")));
}
