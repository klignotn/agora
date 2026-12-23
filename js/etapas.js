// @ts-check
// Um formulário em partes curtas, uma por tela. Quem começa do zero segue com Continuar e Voltar;
// quem edita vê as partes como abas e vai direto à que quer mudar.
import { conferir } from "./mercado-base.js";
import { h, montar } from "./mercado-vistas.js";

/** @param {string} id @param {string} nome o nome curto, na aba @param {string} titulo @param {any[]} filhos */
export const etapa = (id, nome, titulo, ...filhos) => h("section", { class: "etapa", "data-etapa": id, "data-nome": nome, hidden: true }, h("h2", { tabindex: "-1" }, titulo), filhos);
/** Onde aparece "Passo 2 de 5" ou as abas. Vem antes das partes. */
export const trilha = () => h("div", { class: "trilha" });
/** Os botões do fim. O que está em mais só aparece na última parte de quem está começando. @param {string} texto @param {any[]} mais */
export const acoesEtapa = (texto, ...mais) => [h("p", { class: "aviso-form", role: "alert" }),
  h("div", { class: "acoes-etapa" }, h("button", { class: "btn btn-linha", type: "button", "data-voltar": "", hidden: true }, "Voltar"), h("button", { class: "btn", type: "submit" }, texto), mais.flat(9).filter(Boolean).map((x) => h("span", { "data-fim": "" }, x)))];

/**
 * Chamar antes de ligar(): enquanto não é a última parte, o envio só avança.
 * As partes em pula não aparecem, mas o que está nelas vai junto no envio.
 * @param {any} form @param {{ guiado?: boolean, inicio?: string, pula?: string[], aoMudar?: (id: string) => void }} [opcoes]
 */
export function emEtapas(form, { guiado = false, inicio = "", pula = [], aoMudar = () => {} } = {}) {
  const partes = /** @type {HTMLElement[]} */ ([...form.querySelectorAll("[data-etapa]")]).filter((p) => !pula.includes(p.dataset.etapa ?? "")), alto = form.querySelector(".trilha");
  const botao = form.querySelector("button[type=submit]"), volta = form.querySelector("[data-voltar]"), fim = botao.textContent;
  const id = (/** @type {number} */ n) => partes[n].dataset.etapa ?? "", onde = (/** @type {string} */ x) => partes.findIndex((p) => p.dataset.etapa === x);
  let i = Math.max(0, onde(inicio)), espera = 0;
  form.noValidate = true;
  form.classList.toggle("guiado", guiado);

  const mostra = (/** @type {number} */ n, foco = true) => {
    i = n;
    const ultima = i === partes.length - 1;
    partes.forEach((p, k) => { p.hidden = k !== i; });
    form.querySelector(".aviso-form")?.replaceChildren();
    if (guiado) {
      montar(alto, h("p", null, `Passo ${i + 1} de ${partes.length}`), h("div", { class: "riscos", "aria-hidden": "true" }, partes.map((_, k) => h("i", { class: k <= i ? "f" : "" }))));
      botao.textContent = ultima ? fim : "Continuar";
      volta.hidden = i === 0;
      for (const x of form.querySelectorAll("[data-fim]")) x.hidden = !ultima;
    } else montar(alto, h("div", { class: "abas-etapa", role: "group", "aria-label": "Partes do formulário" }, partes.map((p, k) => h("button", { type: "button", "aria-pressed": String(k === i), onclick: () => { mostra(k, false); alto.querySelectorAll("button")[k].focus(); } }, p.dataset.nome))));
    aoMudar(id(i));
    if (!foco) return;
    form.scrollIntoView({ block: "start", behavior: "instant" });
    // No celular, focar um campo abriria o teclado por cima da tela nova: o foco vai para o título.
    const campo = matchMedia("(pointer: fine)").matches ? /** @type {HTMLElement | null} */ (partes[i].querySelector("input:not([type=radio], [type=checkbox], [type=file]), textarea")) : null;
    (campo ?? /** @type {HTMLElement} */ (partes[i].querySelector("h2"))).focus({ preventScroll: true });
  };
  const proximo = () => {
    if (!guiado || i === partes.length - 1) return;
    history.pushState({ etapa: id(i + 1), nossa: true }, "");
    mostra(i + 1);
  };

  form.addEventListener("submit", (/** @type {SubmitEvent} */ e) => {
    if (!guiado || i === partes.length - 1) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (conferir(form, partes[i])) proximo();
  });
  // O campo com problema pode estar noutra parte: conferir() pede para mostrá-la antes de levar o foco.
  form.addEventListener("mostrar", (/** @type {any} */ e) => { const n = partes.findIndex((p) => p.contains(e.target)); if (n >= 0 && n !== i) mostra(n, false); });
  // Tocar numa opção já segue adiante. Pelo teclado (detail 0) as setas só escolhem.
  for (const p of partes.filter((x) => x.querySelector("[data-toque]"))) p.addEventListener("click", (e) => {
    if (!guiado || !e.detail || !(/** @type {HTMLElement} */ (e.target)).closest("label")) return;
    clearTimeout(espera);
    espera = setTimeout(() => { if (form.isConnected && partes[i] === p && conferir(form, p)) proximo(); }, 200);
  });
  if (guiado) {
    // O "voltar" do aparelho volta uma parte, em vez de sair do formulário.
    history.replaceState({ etapa: id(i) }, "");
    const aoVoltar = (/** @type {PopStateEvent} */ e) => {
      if (!form.isConnected) { removeEventListener("popstate", aoVoltar); return; }
      const n = onde(e.state?.etapa);
      if (n >= 0) mostra(n);
    };
    addEventListener("popstate", aoVoltar);
    volta.addEventListener("click", () => {
      if (history.state?.nossa) { history.back(); return; }
      history.replaceState({ etapa: id(i - 1) }, "");
      mostra(i - 1);
    });
  }
  // Quem volta a um formulário começado cai direto na parte em que parou.
  mostra(i, guiado && i > 0);
  return { proximo, atual: () => id(i), ir: (/** @type {string} */ x) => { if (onde(x) >= 0) mostra(onde(x)); } };
}
