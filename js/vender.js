// @ts-check
// Convite para vender (vender.html) e regras do Mercado: cabeçalho, conta do preço e o caminho da banca.
import { cabecalho, temConta } from "./mercado-base.js";
import { h, montar, reais } from "./mercado-vistas.js";

cabecalho();
if (temConta) for (const a of document.querySelectorAll("[data-ir]")) a.setAttribute("href", "/minha-banca.html");
if (temConta) document.querySelector("[data-tenho]")?.remove();

const preco = /** @type {HTMLInputElement | null} */ (document.getElementById("preco"));
const conta = document.getElementById("conta");
preco?.addEventListener("input", () => {
  const p = Math.max(0, Number(preco.value) || 0), taxa = Math.round(p * 20) / 100;
  if (conta) montar(conta, h("li", null, h("span", null, "Quem compra paga"), h("span", null, reais(p))), h("li", null, h("span", null, "Comissão da Ágora, 20%"), h("span", null, reais(taxa))),
    h("li", { class: "tot" }, h("span", null, "Você recebe"), h("b", null, reais(p - taxa))));
});
