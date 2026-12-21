// @ts-check
// Banner no Início, logo abaixo da prática do dia: convida a assinar (quem não assina) ou a subir
// para o Círculo (quem assina). Some para a equipe e para quem já é do Círculo ou VIP.
// "Agora não" esconde por 14 dias neste aparelho.
import { el } from "./ui.js";

const CHAVE = "agora:banner-planos";
const DIAS = 14;
const ACIMA = ["circulo", "circulo_anual", "vip"];

function dispensado() {
  try {
    const ate = Number(localStorage.getItem(CHAVE) || 0);
    return ate > Date.now();
  } catch {
    return false;
  }
}

/**
 * @param {{ subscribed?: boolean, is_staff?: boolean, subscription?: { plan?: string, status?: string } | null }} me
 * @returns {HTMLElement | null}
 */
export function renderBannerPlanos(me) {
  if (me.is_staff || dispensado()) return null;
  const plano = me.subscription?.status === "ativo" ? me.subscription.plan : null;
  if (plano && ACIMA.includes(plano)) return null;

  const assina = Boolean(me.subscribed && plano);

  const caixa = el("aside", { class: "banner-planos", "aria-labelledby": "t-banner-planos" },
    el("p", { class: "banner-planos-rotulo" }, assina ? "Para ir mais fundo" : "Do Grau II em diante"),
    el("h2", { id: "t-banner-planos", class: "banner-planos-titulo" },
      assina ? "O Círculo" : "Continue a subir a escada"),
    el("p", { class: "secundario" },
      assina
        ? "Uma roda por mês com a equipe, a devolutiva escrita da sua monografia e um curso por trimestre."
        : "A assinatura abre os graus seguintes, os Cadernos, o texto de cada lua cheia e o rito do mês."),
    el("div", { class: "banner-planos-acoes" },
      assina
        ? el("a", { class: "btn btn-pequeno", href: "assinar.html?trocar=1&plano=circulo" }, "Ver o Círculo")
        : el("a", { class: "btn btn-pequeno", href: "assinar.html?plano=mensal" }, "Assinar por R$ 29,90/mês"),
      el("button", { type: "button", class: "link", onclick: () => {
        try { localStorage.setItem(CHAVE, String(Date.now() + DIAS * 86400000)); } catch { /* sem armazenamento */ }
        caixa.remove();
      } }, "Agora não")));
  return caixa;
}
