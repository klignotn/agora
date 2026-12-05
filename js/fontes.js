// @ts-check
// Fontes do Grau I: o e-mail entra na lista (com consentimento) e a sequência sai pelo job agora-fontes.
import { authMessage, sb } from "./sb.js";
import { origemParaCadastro, registrarChegada } from "./origem.js";

registrarChegada();
const ano = document.getElementById("ano");
if (ano) ano.textContent = String(new Date().getFullYear());

const form = /** @type {HTMLFormElement} */ (document.getElementById("form-fontes"));
const erro = /** @type {HTMLElement} */ (document.getElementById("f-erro"));
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  erro.hidden = true;
  const f = new FormData(form);
  if (!f.get("consentimento")) { erro.textContent = "Marque a caixa de consentimento para receber os e-mails."; erro.hidden = false; return; }
  const o = /** @type {any} */ (origemParaCadastro());
  const { error } = await sb.rpc("pedir_fontes", {
    p_email: f.get("email"), p_consentimento: true, p_origem: String(o.campaign || o.source || "site"),
  });
  if (error) { erro.textContent = authMessage(error); erro.hidden = false; return; }
  form.hidden = true;
  /** @type {HTMLElement} */ (document.getElementById("f-ok")).hidden = false;
});
