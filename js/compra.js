// @ts-check
// Compra avulsa (curso ou presente) pela Edge Function checkout: abre a fatura do Asaas.
// Os campos de nome, CPF e WhatsApp só são usados na primeira compra de quem não assina (o Asaas
// exige CPF para criar o cliente); quem já tem cliente no Asaas pode deixar em branco.
import { el, sb } from "./sb.js";
import { MOCK } from "./ui.js";

/** Campos de pagamento: forma, e os dados do Asaas para a primeira compra. */
export function camposPagamento() {
  return el("div", { class: "campos-pagamento" },
    el("fieldset", {},
      el("legend", {}, "Pagamento"),
      el("label", { class: "opcao" }, el("input", { type: "radio", name: "method", value: "pix", checked: true }), " Pix"),
      el("label", { class: "opcao" }, el("input", { type: "radio", name: "method", value: "cartao" }), " Cartão de crédito")),
    el("details", { class: "recolhivel" },
      el("summary", {}, "Primeira compra e ainda não assina? Seus dados para o Asaas"),
      el("div", {}, el("label", { for: "p-nome" }, "Nome"), el("input", { id: "p-nome", name: "name", type: "text", autocomplete: "name", maxlength: "120" })),
      el("div", {}, el("label", { for: "p-cpf" }, "CPF"), el("input", { id: "p-cpf", name: "cpf", type: "text", inputmode: "numeric" })),
      el("div", {}, el("label", { for: "p-zap" }, "WhatsApp com DDD (opcional)"), el("input", { id: "p-zap", name: "whatsapp", type: "tel", inputmode: "tel" })),
      el("p", { class: "ajuda" }, "O CPF fica só no Asaas, que processa o pagamento.")),
    el("p", { class: "ajuda" }, "Pix ou cartão · Compra única, sem renovação · 7 dias de arrependimento, com reembolso integral"));
}

/** Abre o pagamento. Devolve a URL da fatura (e já navega) ou lança o erro com a mensagem do servidor. */
export async function pagar(corpo) {
  if (MOCK) throw new Error("No modo de exemplo nada é cobrado.");
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error("Entre na sua conta para comprar.");
  const res = await fetch(`${/** @type {any} */ (window).AGORA_CONFIG.functionsUrl}/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(corpo),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Não foi possível abrir o pagamento.");
  if (data.kind === "redirect" && /^https:\/\/([a-z0-9-]+\.)*asaas\.com\//i.test(data.url)) {
    location.href = data.url;
    return data.url;
  }
  throw new Error("O pagamento foi criado: o link chega no seu e-mail em alguns minutos.");
}

/** Lê os campos de pagamento de um formulário. */
export function dadosPagamento(form) {
  const f = new FormData(form);
  return { method: f.get("method"), name: f.get("name") || undefined, cpf: f.get("cpf") || undefined, whatsapp: f.get("whatsapp") || undefined };
}

export const brl = (v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
