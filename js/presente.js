// @ts-check
// Assinatura de presente: comprar (código por e-mail) e resgatar (a conta vira assinante pelo tempo do presente).
import { authMessage, el, sb, toast } from "./sb.js";
import { registrarChegada } from "./origem.js";
import { brl, camposPagamento, dadosPagamento, pagar } from "./compra.js";
import { evento } from "./funil.js";
import { MOCK } from "./ui.js";

registrarChegada();
const ano = document.getElementById("ano");
if (ano) ano.textContent = String(new Date().getFullYear());

const dar = /** @type {HTMLElement} */ (document.getElementById("dar"));
const resgatar = /** @type {HTMLElement} */ (document.getElementById("resgatar"));
const { data: { session } } = await sb.auth.getSession();
const entrar = (texto) => el("a", { class: "btn", href: `entrar.html?volta=${encodeURIComponent("presente.html")}#cadastro` }, texto);

// Os valores vêm do checkout (PLANS): o mensal vezes os meses, ou o anual.
let mensal = 29.9, anual = 299;
if (!MOCK) {
  try {
    const r = await fetch(`${/** @type {any} */ (window).AGORA_CONFIG.functionsUrl}/checkout`);
    const { planos } = await r.json();
    if (planos?.mensal?.preco > 0) mensal = planos.mensal.preco;
    if (planos?.anual?.preco > 0) anual = planos.anual.preco;
  } catch { /* ficam os valores de reserva */ }
}
const OPCOES = [["mensal", 1, "1 mês"], ["mensal", 3, "3 meses"], ["mensal", 6, "6 meses"], ["anual", 12, "1 ano"]];
const preco = (plano, meses) => plano === "anual" ? anual : Math.round(mensal * meses * 100) / 100;

if (!session) {
  dar.replaceChildren(el("p", {}, "Para dar um presente, entre na sua conta: o código chega no seu e-mail."), entrar("Entrar para presentear"));
  resgatar.replaceChildren(el("p", {}, "Para resgatar, crie a conta (ou entre nela) e volte aqui com o código."), entrar("Criar conta e resgatar"));
} else {
  const form = el("form", { class: "formulario", novalidate: true });
  const erro = el("p", { class: "erro", role: "alert", hidden: true });
  form.append(
    el("fieldset", {}, el("legend", {}, "O presente"),
      OPCOES.map(([plano, meses, rotulo], i) => el("label", { class: "opcao" },
        el("input", { type: "radio", name: "opcao", value: `${plano}-${meses}`, checked: i === 1 }), ` ${rotulo} de assinatura `,
        el("span", { class: "valor" }, brl(preco(plano, meses)))))),
    el("div", {}, el("label", { for: "g-para" }, "Para quem (opcional)"), el("input", { id: "g-para", name: "para", type: "text", maxlength: "120" })),
    el("div", {}, el("label", { for: "g-msg" }, "Mensagem (opcional)"), el("textarea", { id: "g-msg", name: "mensagem", rows: "3", maxlength: "600" })),
    camposPagamento(), erro, el("button", { class: "btn", type: "submit" }, "Comprar o presente"));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    erro.hidden = true;
    const f = new FormData(form);
    const [plano, meses] = String(f.get("opcao")).split("-");
    evento("presente_checkout");
    try {
      await pagar({ tipo: "presente", plano, meses: Number(meses), para: f.get("para"), mensagem: f.get("mensagem"), ...dadosPagamento(form) });
    } catch (err) {
      erro.textContent = /** @type {Error} */ (err).message;
      erro.hidden = false;
    }
  });
  const { data: meus } = await sb.rpc("meus_presentes");
  const pagos = (meus ?? []).filter((p) => p.codigo);
  dar.replaceChildren(form, pagos.length ? el("div", {}, el("h3", {}, "Seus presentes"),
    el("ul", { class: "lista-simples" }, pagos.map((p) => el("li", {}, el("code", {}, p.codigo), ` · ${p.meses === 12 ? "1 ano" : `${p.meses} ${p.meses === 1 ? "mês" : "meses"}`}`,
      p.para_nome ? ` · para ${p.para_nome}` : "", p.status === "resgatado" ? " · resgatado" : "")))) : "");

  const fr = el("form", { class: "formulario", novalidate: true });
  const erroR = el("p", { class: "erro", role: "alert", hidden: true });
  fr.append(
    el("div", {}, el("label", { for: "r-codigo" }, "Código"), el("input", { id: "r-codigo", name: "codigo", type: "text", autocapitalize: "characters", placeholder: "PRESENTE-XXXXXXXX", maxlength: "20", required: true })),
    el("div", {}, el("label", { for: "r-zap" }, "Seu WhatsApp com DDD"), el("input", { id: "r-zap", name: "whatsapp", type: "tel", inputmode: "tel", placeholder: "(11) 98765-4321", required: true })),
    erroR, el("button", { class: "btn", type: "submit" }, "Resgatar"));
  fr.addEventListener("submit", async (e) => {
    e.preventDefault();
    erroR.hidden = true;
    const f = new FormData(fr);
    const { data, error } = await sb.rpc("resgatar_presente", { p_codigo: f.get("codigo"), p_whatsapp: f.get("whatsapp") });
    if (error) { erroR.textContent = authMessage(error); erroR.hidden = false; return; }
    const [a, m, d] = String(data?.ate ?? "").split("-");
    toast("Presente resgatado.");
    resgatar.replaceChildren(el("p", {}, `Pronto: sua assinatura vale até ${d}/${m}/${a}. `, el("a", { href: "portal.html" }, "Ir para o portal")));
  });
  resgatar.replaceChildren(fr);
}
