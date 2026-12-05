// @ts-check
// "Baixar meu Florilégio": página de impressão (salvar em PDF pelo navegador), com o nome do membro
// na capa e um fragmento por página.
import { authMessage, el, gradeLabel, icon, requireSession, sb } from "./sb.js";
import { dataLonga, diaDoPlaneta, PLANETAS } from "./oficio.js";
import { GRAUS, sigilo } from "./ui.js";

const app = document.getElementById("app");
await requireSession();

try {
  const [{ data: flor, error }, { data: me }] = await Promise.all([sb.rpc("my_florilegio"), sb.rpc("my_profile")]);
  if (error) throw error;
  const cartoes = (flor?.open ?? []).slice().sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
  const nivel = me?.grade_level ?? 1;
  document.title = `Florilégio de ${flor?.name ?? me?.name ?? ""} · Ágora`;
  app.replaceChildren(
    el("div", { class: "flor-barra" },
      el("button", { type: "button", class: "btn", onclick: () => print() }, icon("arquivo", "16"), "Salvar em PDF ou imprimir"),
      el("a", { class: "btn btn-linha", href: "perfil.html#florilegio" }, "Voltar ao perfil")),
    el("section", { class: "flor-capa" },
      sigilo(120),
      el("p", { class: "rotulo" }, "Ágora · escola livre"),
      el("h1", {}, "Florilégio"),
      el("p", { class: "nome" }, flor?.name ?? me?.name ?? ""),
      el("p", { class: "secundario" }, `${gradeLabel(nivel)} · ${GRAUS[nivel]?.nome ?? ""} · ${cartoes.length} ${cartoes.length === 1 ? "fragmento" : "fragmentos"}`)),
    ...cartoes.map((c) => el("article", { class: "flor-pagina" },
      el("p", { class: "meta" }, `${dataLonga(c.date)} · ${diaDoPlaneta(c.planet)} ${PLANETAS[c.planet]?.simbolo ?? ""}${c.kind === "raro" ? " · fragmento raro" : c.recovered ? " · recuperado na Vigília" : ""}`),
      el("h2", {}, c.title),
      c.context && el("p", { class: "meta" }, c.context),
      ...(c.body ?? "").split(/\n\s*\n/).map((p) => el("p", {}, p)),
      c.source && el("p", { class: "fonte" }, c.source))),
    cartoes.length ? "" : el("p", { class: "secundario" }, "Ainda não há leituras guardadas."));
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
