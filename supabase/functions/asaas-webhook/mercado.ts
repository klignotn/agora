// O Mercado no webhook do Asaas: pagamento, devolução, repasse por Pix e a autorização de saques.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { asaas } from "../_shared/asaas.ts";
import { resultadoDoRepasse } from "../_shared/repasse.ts";
import { addDays, today } from "../_shared/util.ts";
import { enviarPedidos } from "../_shared/youdraw-pedidos.ts";

/**
 * O dia em que o dinheiro da venda fica disponível na conta. No cartão, sem a data do Asaas, vale o
 * prazo comum de 32 dias: a banca nunca recebe antes de o cartão ser creditado.
 */
// deno-lint-ignore no-explicit-any
export function diaDoCredito(payment: any, hoje = today()): string {
  const data = payment.creditDate ?? payment.estimatedCreditDate;
  if (typeof data === "string" && /^\d{4}-\d{2}-\d{2}/.test(data)) return data.slice(0, 10);
  return payment.billingType === "CREDIT_CARD" || payment.billingType === "DEBIT_CARD" ? addDays(hoje, 32) : hoje;
}

/** Pagamento ou devolução de um pedido do Mercado ("mercado:<id>"). Devolve false se não for do Mercado. */
// deno-lint-ignore no-explicit-any
export async function mercadoPagamento(sb: SupabaseClient, payment: any, pago: boolean): Promise<boolean> {
  const m = /^mercado:([0-9a-f-]{36})$/.exec(String(payment.externalReference ?? ""));
  if (!m) return false;
  if (!pago) {
    const { error } = await sb.rpc("mercado_devolvido", { p_id: m[1], p_valor: null, p_motivo: null });
    if (error) throw error;
    return true;
  }
  const { data, error } = await sb.rpc("mercado_confirmar", {
    p_id: m[1],
    p_pagamento: payment.id,
    p_liquido: payment.netValue ?? null,
    p_credito: diaDoCredito(payment),
  });
  if (error) throw error;
  // Pagou depois de a reserva vencer e o horário (ou a peça) já é de outra pessoa: o valor volta inteiro.
  // Se a devolução falhar, o erro sobe, o Asaas reenvia o evento e o banco pede de novo.
  if (data?.acao === "estornar") {
    await asaas("POST", `/payments/${payment.id}/refund`, { value: data.valor, description: "Reserva vencida" });
    const { error: e2 } = await sb.rpc("mercado_devolvido", { p_id: m[1], p_valor: null, p_motivo: null });
    if (e2) throw e2;
  }
  // Produto da YouDraw: o pedido vai para lá na hora. Se não for, a fila tenta de novo em minutos; o pagamento já está registrado.
  // Segue depois da resposta: o Asaas não espera pela YouDraw.
  if (data?.acao === "ok") {
    const envio = enviarPedidos(sb, m[1]).catch((err) => console.error("pedido da YouDraw ficou na fila:", err));
    const servidor = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
    if (servidor) servidor.waitUntil(envio); else await envio;
  }
  return true;
}

/** O Asaas aceitou o pedido de devolução e depois negou: a equipe é avisada para devolver por fora. */
// deno-lint-ignore no-explicit-any
export async function devolucaoNegada(sb: SupabaseClient, payment: any): Promise<void> {
  const m = /^mercado:([0-9a-f-]{36})$/.exec(String(payment?.externalReference ?? ""));
  if (!m) return;
  const { error } = await sb.rpc("mercado_devolucao_falhou", { p_id: m[1], p_erro: "o Asaas negou depois de aceitar o pedido. Confira a cobrança no Asaas e devolva por Pix" });
  if (error) throw error;
}

/** O andamento de um Pix de saída. Só mexe em repasse do Mercado; outra transferência passa batida. */
// deno-lint-ignore no-explicit-any
export async function transferencia(sb: SupabaseClient, evento: string, t: any): Promise<void> {
  if (!t?.id) return;
  // Se a resposta do Asaas se perdeu no caminho, a referência liga a transferência ao repasse.
  if (/^[0-9a-f-]{36}$/.test(String(t.externalReference ?? ""))) {
    const { error } = await sb.rpc("mercado_repasse_enviado", { p_id: t.externalReference, p_transferencia: t.id });
    if (error) throw error;
  }
  await resultadoDoRepasse(sb, { ...t, status: evento.replace("TRANSFER_", "") });
}

/** Aprova só a transferência que é um repasse aberto, no mesmo valor e para o mesmo CPF ou CNPJ. */
// deno-lint-ignore no-explicit-any
export async function autorizarSaque(sb: SupabaseClient, corpo: any): Promise<Response> {
  let passa = false;
  if (corpo?.type === "TRANSFER" && corpo.transfer?.id) {
    const { data, error } = await sb.rpc("mercado_autorizar_saque", { p: corpo.transfer });
    if (error) console.error("autorização de saque:", error);
    passa = data === true;
  }
  if (!passa) console.warn(`Saque recusado: ${corpo?.type} ${corpo?.transfer?.id ?? ""}`);
  return Response.json(passa ? { status: "APPROVED" } : { status: "REFUSED", refuseReason: "Não é um repasse registrado na Ágora." });
}
