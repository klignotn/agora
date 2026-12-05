// @ts-check
// Descadastro em um clique: o link de cada e-mail traz ?t=<token>.
import { sb } from "./sb.js";

const msg = /** @type {HTMLElement} */ (document.getElementById("sair-msg"));
const t = new URLSearchParams(location.search).get("t") ?? "";
if (!/^[0-9a-f-]{36}$/i.test(t)) {
  msg.textContent = "Link incompleto. Abra de novo o link do e-mail.";
} else {
  const { data, error } = await sb.rpc("descadastrar_lead", { p_token: t });
  msg.textContent = error ? "Não conseguimos agora. Tente de novo em alguns minutos."
    : data ? "Pronto: você não recebe mais esses e-mails da Ágora." : "Este e-mail já não estava na lista.";
}
