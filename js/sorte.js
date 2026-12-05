// @ts-check
// A sorte do dia (Magia na Prática): como nas sortes antigas, em que se abria Virgílio ou um livro
// sagrado ao acaso e se lia o primeiro verso, uma passagem tirada das leituras da escola. Uma por dia:
// abrir de novo devolve a mesma. A passagem pode ir para o diário do grau, com uma linha da pessoa.
import { authMessage, el, icon, sb, todayBR, toast } from "./sb.js";
import { diaDoPlaneta, PLANETAS } from "./oficio.js";

export function secaoSorte({ me, assinante, assinarHref }) {
  const area = el("div", { class: "sorte-area", "aria-live": "polite" });

  function mostrar(s) {
    const linha = el("textarea", { id: "sorte-linha", rows: "3", maxlength: "2000", placeholder: "O que essa passagem diz a você hoje?" });
    const salvar = el("button", { type: "submit", class: "btn btn-pequeno" }, icon("escrever", "16"), "Guardar no diário");
    area.replaceChildren(
      el("blockquote", { class: "sorte-trecho" }, el("p", {}, s.trecho),
        el("footer", {}, `${s.title}${s.source ? `, ${s.source}` : ""}`)),
      el("p", { class: "ajuda" }, `Tirada da leitura de ${new Date(`${s.reading_date}T12:00:00`).toLocaleDateString("pt-BR")}, ${diaDoPlaneta(s.planet)} ${PLANETAS[s.planet]?.simbolo ?? ""}. Amanhã, outra.`),
      el("form", { class: "sorte-diario", onsubmit: async (e) => {
        e.preventDefault();
        const reflexao = linha.value.trim();
        if (!reflexao) { toast("Escreva uma linha antes de guardar.", "erro"); linha.focus(); return; }
        salvar.disabled = true;
        const { error } = await sb.from("journal_entries").insert({
          kind: "grau", date: todayBR(), grade_level: me.grade_level, title: `Sorte do dia: ${s.title}`,
          body: `${reflexao}\n\n«${s.trecho}»\n${s.title}${s.source ? `, ${s.source}` : ""}`,
        });
        salvar.disabled = false;
        if (error) return toast(authMessage(error), "erro");
        linha.value = "";
        toast("Guardada no diário do grau.");
      } },
        el("label", { for: "sorte-linha" }, "Uma linha para o diário"), linha, salvar));
  }

  const tirar = el("button", { type: "button", class: "btn", onclick: async () => {
    tirar.disabled = true;
    const { data, error } = await sb.rpc("tirar_sorte");
    tirar.disabled = false;
    if (error) return toast(authMessage(error), "erro");
    tirar.remove();
    mostrar(data);
  } }, "Tirar a sorte de hoje");

  return el("section", { class: "bloco sorte", id: "sorte", "aria-labelledby": "t-sorte" },
    el("h2", { id: "t-sorte" }, "A sorte do dia"),
    el("p", { class: "secundario prosa" }, "Os antigos abriam Virgílio ou um livro sagrado ao acaso e liam o primeiro verso como resposta. Aqui, a passagem sai das leituras da escola: uma por dia, para meditar e levar ao diário."),
    assinante ? el("div", {}, tirar, area)
      : el("p", { class: "magia-trancado" }, icon("cadeado", "16"), el("span", {}, "A sorte do dia é para assinantes. "),
        el("a", { class: "link link-ouro", href: assinarHref }, "Assinar")));
}
