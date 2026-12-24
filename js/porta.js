// @ts-check
// Contagem regressiva até a Porta de Prata, no alto da página inicial e do portal.
// As datas são fixas (não recomeçam por visita). Durante o rito mostra "acontecendo agora"; depois, passa
// sozinha para a próxima da lista. Ao marcar novas Portas de Prata, acrescente os dias em PORTAS.
import { el } from "./ui.js";

const PORTAS = ["2027-01-22", "2027-02-20"];
const RITO = 60 * 60 * 1000; // por quanto tempo, a partir das 21h, a página diz "acontecendo agora"

const diaDaPorta = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "numeric", month: "long" });

/** A próxima Porta de Prata (ou a que está acontecendo), ou null quando a lista acabou. @param {number} agora */
export function proximaPorta(agora) {
  const inicio = PORTAS.map((d) => Date.parse(`${d}T21:00:00-03:00`)).find((t) => agora < t + RITO);
  if (!inicio) return null;
  const dia = diaDaPorta.format(inicio);
  return { inicio, fim: inicio + RITO, quando: `${dia[0].toUpperCase()}${dia.slice(1)} · 21h (Brasília)` };
}

const UNIDADES = [["dias", 86400], ["horas", 3600], ["min", 60], ["seg", 1]];

/**
 * @param {{ texto: string, acao?: { href: string, label: string } }} opcoes
 * @returns {HTMLElement | null} null quando não há Porta marcada
 */
export function contagemPorta({ texto, acao }) {
  const proxima = proximaPorta(Date.now());
  if (!proxima) return null;
  const { inicio, fim, quando } = proxima;
  const numeros = UNIDADES.map(() => el("strong", {}, "00"));
  const relogio = el("div", { class: "porta-relogio", role: "timer", "aria-label": "Tempo até a Porta de Prata" },
    UNIDADES.map(([nome], i) => el("div", {}, numeros[i], el("span", {}, nome))));
  const agora = el("p", { class: "porta-agora", role: "status", hidden: true }, "Está acontecendo agora");
  const caixa = el("section", { class: "porta-contagem", "aria-labelledby": "t-porta" },
    el("div", { class: "porta-texto" },
      el("p", { class: "porta-quando" }, quando),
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
