// @ts-check
// Ranking dos membros mais ativos, no fim do Início: os 5 primeiros dos últimos 30 dias e a sua posição.
// A equipe (fundadores e moderadores) não entra. Quem preferir sai do ranking com um clique.
import { el, sb } from "./sb.js";

/** @typedef {{ pos: number, nome: string, grau: number, pontos: number, eu: boolean }} Linha */
/** @typedef {{ dias: number, top: Linha[], eu: { pos: number, pontos: number } | null, participa: boolean, equipe: boolean }} Ranking */

const pts = (n) => `${n} ${n === 1 ? "ponto" : "pontos"}`;

/**
 * @param {Ranking | null} r
 * @param {() => void} onMudar
 * @returns {HTMLElement | null}
 */
export function renderRanking(r, onMudar) {
  if (!r || !r.top?.length) return null;
  const lista = el("ol", { class: "ranking-lista" },
    ...r.top.map((l) => el("li", { class: ["ranking-linha", l.pos <= 3 ? `ranking-${l.pos}` : "", l.eu ? "ranking-eu" : ""].filter(Boolean).join(" ") },
      el("span", { class: "ranking-pos", "aria-label": `${l.pos}º lugar` }, `${l.pos}º`),
      el("span", { class: "ranking-nome" }, l.eu ? `${l.nome} (você)` : l.nome),
      el("span", { class: "ranking-pontos" }, pts(l.pontos)))));

  const rodape = [];
  if (!r.equipe) {
    const noTop = r.top.some((l) => l.eu);
    if (r.eu && !noTop) {
      rodape.push(el("p", { class: "ranking-minha" },
        r.participa ? `Você está em ${r.eu.pos}º, com ${pts(r.eu.pontos)}.` : `Fora do ranking, você estaria em ${r.eu.pos}º.`));
    } else if (!r.eu) {
      rodape.push(el("p", { class: "ranking-minha" }, "Complete o ofício de hoje para entrar no ranking."));
    }
    const botao = el("button", { type: "button", class: "btn btn-linha btn-pequeno" }, r.participa ? "Não quero aparecer" : "Voltar a aparecer");
    botao.addEventListener("click", async () => {
      botao.disabled = true;
      const { data: { user } } = await sb.auth.getUser();
      const { error } = await sb.from("profiles").update({ aparece_no_ranking: !r.participa }).eq("id", user?.id ?? "");
      botao.disabled = false;
      if (!error) onMudar();
    });
    rodape.push(botao);
  }

  return el("section", { class: "ranking", "aria-labelledby": "t-ranking" },
    el("h2", { id: "t-ranking", class: "ranking-titulo" }, "Os mais constantes"),
    el("p", { class: "ranking-regra" }, `Últimos ${r.dias} dias · ofício completo e reunião de quinta valem 3 cada; presença e prática, 1.`),
    lista,
    el("div", { class: "ranking-rodape" }, ...rodape));
}
