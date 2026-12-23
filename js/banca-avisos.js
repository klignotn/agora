// @ts-check
// Os avisos de venda no celular, no Início do painel de quem vende. Usa as mesmas notificações do Portal
// (js/push.js): ligadas aqui, trazem também os lembretes que a pessoa já tinha ligado por lá. Quem manda
// é o banco (mercado_notificar_banca), e o e-mail continua chegando.
import { memoria, toast } from "./mercado-base.js";
import { h, ic, montar } from "./mercado-vistas.js";

const DEPOIS = "agora:mercado:sem-avisos";

/** Desenha o convite, ou a linha de quem já ligou. Some quando o navegador não tem como avisar. @param {HTMLElement | null} alvo */
export async function avisosNoCelular(alvo) {
  if (!alvo) return;
  const p = await import("./push.js").catch(() => null), some = () => { alvo.hidden = true; alvo.replaceChildren(); };
  if (!p) return some();
  const semInicio = p.precisaTelaInicio();
  if (!semInicio && !p.pushDisponivel()) return some();

  const ligado = () => {
    alvo.hidden = false;
    alvo.className = "avisos-ligados medio pq";
    montar(alvo, ic("sino"), h("span", null, "Vendas, perguntas e problemas chegam também neste aparelho. ", h("button", { class: "lk", type: "button", onclick: async (/** @type {any} */ e) => {
      e.currentTarget.disabled = true;
      try { await p.desligarPush(); toast("Avisos desligados neste aparelho. O e-mail continua."); convite(); } catch (x) { toast(/** @type {Error} */ (x).message, "erro"); ligado(); }
    } }, "Desligar")));
  };
  const convite = () => {
    alvo.hidden = false;
    alvo.className = "caixa avisos";
    const bloqueado = !semInicio && p.pushBloqueado();
    montar(alvo, ic("sino"), h("div", null, h("h2", null, "Saiba da venda na hora"), h("p", { class: "medio" }, semInicio
      ? "No iPhone, os avisos precisam da Ágora na tela de início: toque em Compartilhar, depois em Adicionar à Tela de Início, e abra a sua banca por lá."
      : bloqueado ? "Os avisos da Ágora estão bloqueados neste navegador. Libere nas configurações do site e volte aqui." : "Receba neste aparelho as vendas, as perguntas e os prazos. O e-mail continua chegando.")),
    h("div", { class: "m-acoes" }, semInicio || bloqueado ? null : h("button", { class: "btn btn-pequeno", type: "button", onclick: async (/** @type {any} */ e) => {
      const b = e.currentTarget;
      b.disabled = true;
      try { await p.ligarPush(); toast("Pronto. A próxima venda aparece aqui."); ligado(); } catch (x) { toast(/** @type {Error} */ (x).message, "erro"); if (p.pushBloqueado()) convite(); else b.disabled = false; }
    } }, "Ligar os avisos"), h("button", { class: "lk", type: "button", onclick: () => { memoria.por(DEPOIS, 1); some(); } }, "Agora não")));
  };

  // Quem já ligou, aqui ou no Portal, tem a inscrição guardada de novo: o servidor pode ter descartado.
  if (!semInicio && await p.sincronizarPush()) return ligado();
  if (memoria.ler(DEPOIS)) return some();
  convite();
}
