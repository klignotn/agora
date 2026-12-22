// O fim de um repasse do Mercado, visto na transferência do Asaas. Quem chama: o asaas-webhook (quando
// os avisos de transferência estão ligados) e a função mercado (que pergunta ao Asaas ao abrir o painel).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

const FIM: Record<string, "pago" | "falhou"> = { DONE: "pago", FAILED: "falhou", CANCELLED: "falhou" };

/** Registra o resultado, se a transferência já terminou. Devolve false enquanto ela estiver em andamento. */
// deno-lint-ignore no-explicit-any
export async function resultadoDoRepasse(sb: SupabaseClient, t: any): Promise<boolean> {
  const fim = FIM[String(t?.status ?? "")];
  if (!fim || !t.id) return false;
  const { error } = await sb.rpc("mercado_repasse_resultado", {
    p_ref: t.id,
    p_status: fim,
    p_motivo: fim === "pago" ? null : t.failReason ?? (t.status === "CANCELLED" ? "Cancelado no Asaas." : "O Asaas não informou o motivo."),
    p_url: fim === "pago" ? t.transactionReceiptUrl ?? null : null,
  });
  if (error) throw error;
  return true;
}
