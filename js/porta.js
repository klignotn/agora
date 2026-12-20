// @ts-check
// Contagem regressiva até a Porta de Prata, no alto da página inicial e do portal.
// A data é fixa (não recomeça por visita). Durante o rito mostra "acontecendo agora"; depois, some.
// Para a próxima lua cheia, troque `inicio` e `fim`.
import { el } from "./ui.js";

const PORTA = {
  inicio: "2026-12-23T21:00:00-03:00",
  fim: "2026-12-23T21:50:00-03:00", // o rito dura cerca de 50 minutos
  quando: "Quarta-feira, 23 de dezembro · 21h (Brasília)",
};

const UNIDADES = [["dias", 86400], ["horas", 3600], ["min", 60], ["seg", 1]];

/**
 * @param {{ texto: string, acao?: { href: string, label: string } }} opcoes
 * @returns {HTMLElement | null} null quando o rito já passou
 */
export function contagemPorta({ texto, acao }) {
  const inicio = Date.parse(PORTA.inicio), fim = Date.parse(PORTA.fim);
  if (Date.now() >= fim) return null;
  const numeros = UNIDADES.map(() => el("strong", {}, "00"));
  const relogio = el("div", { class: "porta-relogio", role: "timer", "aria-label": "Tempo até a Porta de Prata" },
    UNIDADES.map(([nome], i) => el("div", {}, numeros[i], el("span", {}, nome))));
  const agora = el("p", { class: "porta-agora", role: "status", hidden: true }, "Está acontecendo agora");
  const caixa = el("section", { class: "porta-contagem", "aria-labelledby": "t-porta" },
    el("div", { class: "porta-texto" },
      el("p", { class: "porta-quando" }, PORTA.quando),
      el("h2", { id: "t-porta" }, "Ativação de Novos Sigilos"),
      el("p", { class: "porta-nome" }, "Porta de Prata da Lua Cheia"),
      el("p", { class: "porta-detalhe" }, texto)),
    el("div", { class: "porta-lado" }, relogio, agora,
      acao && el("a", { class: "btn btn-pequeno", href: acao.href }, acao.label)));

  const pintar = () => {
    if (Date.now() >= fim) { clearInterval(timer); caixa.remove(); return; }
    let falta = Math.max(0, Math.ceil((inicio - Date.now()) / 1000));
    relogio.hidden = falta === 0;
    agora.hidden = falta > 0;
    UNIDADES.forEach(([, s], i) => {
      numeros[i].textContent = String(Math.floor(falta / Number(s))).padStart(2, "0");
      falta %= Number(s);
    });
  };
  const timer = setInterval(pintar, 1000);
  pintar();
  return caixa;
}
