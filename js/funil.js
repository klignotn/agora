// @ts-check
/**
 * Eventos do funil (clique no CTA, início do cadastro, conta criada, início do checkout, assinatura
 * concluída, fontes pedidas...). Só conta: nome do evento, origem e dia, no próprio banco da Ágora
 * (registrar_evento). Sem cookie, sem identificador da pessoa e sem serviço de terceiros.
 * Leve de propósito (só fetch): a home usa sem carregar o cliente do Supabase.
 */
import { origemParaCadastro } from "./origem.js";

/** @param {string} nome */
export function evento(nome) {
  try {
    if (new URLSearchParams(location.search).has("mock")) return;
    const cfg = /** @type {any} */ (window).AGORA_CONFIG;
    if (!cfg?.supabaseUrl) return;
    const o = /** @type {any} */ (origemParaCadastro());
    const origem = String(o.campaign || o.source || o.referencia || "direto");
    fetch(`${cfg.supabaseUrl}/rest/v1/rpc/registrar_evento`, {
      method: "POST",
      keepalive: true,
      headers: { apikey: cfg.supabaseAnonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ p_evento: nome, p_origem: origem }),
    }).catch(() => {});
  } catch {
    // Medir nunca atrapalha a página.
  }
}

/** Liga o evento ao clique de cada elemento com data-evento="nome". */
export function ligarEventos(root = document) {
  for (const a of root.querySelectorAll("[data-evento]")) {
    a.addEventListener("click", () => evento(/** @type {HTMLElement} */ (a).dataset.evento ?? ""));
  }
}
