// POST /asaas-webhook — recebe os eventos do Asaas e atualiza o status dos membros.
// Configure no Asaas o mesmo token de ASAAS_WEBHOOK_TOKEN; ele chega no cabeçalho "asaas-access-token".
// POST /asaas-webhook?saque=1 — a "Autorização de saques" do Asaas: antes de cada Pix de saída, ele
// pergunta se pode. Só passa o repasse que o banco registrou (mercado.ts).
import { autorizarSaque, devolucaoNegada, mercadoPagamento, transferencia } from "./mercado.ts";
import { activate, type Member, pause } from "../_shared/members.ts";
import { addMonths, db, env, PLANS, safeEqual, today } from "../_shared/util.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

const ok = () => new Response("ok", { status: 200 });

async function memberByCustomer(sb: SupabaseClient, customerId: string | undefined): Promise<Member | null> {
  if (!customerId) return null;
  const { data } = await sb.from("members").select("*").eq("asaas_customer_id", customerId).maybeSingle();
  return data as Member | null;
}

/**
 * Compras avulsas (curso, presente, inscrição em ritual ou pedido do Mercado) vêm com
 * externalReference "curso:<id>", "presente:<id>", "ritual:<id>" ou "mercado:<id>".
 * Devolve true se o pagamento era de uma delas (aí não mexe na assinatura).
 */
// deno-lint-ignore no-explicit-any
async function avulso(sb: SupabaseClient, payment: any, pago: boolean): Promise<boolean> {
  if (await mercadoPagamento(sb, payment, pago)) return true;
  const paymentId = payment.id as string;
  const ref = payment.externalReference;
  const m = /^(curso|presente|ritual):([0-9a-f-]{36})$/.exec(String(ref ?? ""));
  if (!m) return false;
  if (m[1] === "ritual") {
    const { error } = await sb.rpc(pago ? "confirmar_inscricao_ritual" : "estornar_inscricao_ritual",
      pago ? { p_id: m[2], p_payment: paymentId } : { p_id: m[2] });
    if (error) throw error;
    return true;
  }
  const fn = m[1] === "curso" ? (pago ? "confirmar_compra_curso" : "estornar_compra_curso") : (pago ? "confirmar_presente" : "estornar_presente");
  const args = m[1] === "curso" ? { p_compra: m[2] } : { p_id: m[2] };
  const { error } = await sb.rpc(fn, pago ? { ...args, p_payment: paymentId } : args);
  if (error) throw error;
  return true;
}

// deno-lint-ignore no-explicit-any
async function onPaymentPaid(sb: SupabaseClient, payment: any) {
  if (await avulso(sb, payment, true)) return;
  const member = await memberByCustomer(sb, payment.customer);
  if (!member) return;
  const due = (payment.dueDate as string | undefined) ?? today();
  const chargedAt = payment.confirmedDate ?? payment.paymentDate ?? payment.clientPaymentDate ?? today();
  await activate(sb, member, {
    chargedAt: new Date(`${String(chargedAt).slice(0, 10)}T12:00:00-03:00`).toISOString(),
    paidUntil: addMonths(due, PLANS[member.plan].months),
    subscriptionId: payment.subscription ?? null,
  });
}

/**
 * Estorno total ou chargeback: pausa o membro se o pagamento estornado é o que cobre o período
 * atual (o estorno de uma mensalidade antiga, já vencida, não muda nada).
 */
// deno-lint-ignore no-explicit-any
async function onPaymentReversed(sb: SupabaseClient, payment: any) {
  if (await avulso(sb, payment, false)) return;
  const member = await memberByCustomer(sb, payment.customer);
  if (!member || member.status !== "ativo") return;
  // Pagamento de uma assinatura que já não é a do membro: ignora.
  if (payment.subscription && member.asaas_subscription_id && payment.subscription !== member.asaas_subscription_id) return;
  const coveredUntil = payment.dueDate ? addMonths(payment.dueDate, PLANS[member.plan].months) : null;
  if (coveredUntil && member.paid_until && coveredUntil < member.paid_until) return;
  await pause(sb, member, "cancelado");
}

// deno-lint-ignore no-explicit-any
async function onSubscriptionEnded(sb: SupabaseClient, subscription: any) {
  const member = await memberByCustomer(sb, subscription.customer);
  if (!member) return;
  // Ignora o fim de uma assinatura antiga quando a pessoa já tem outra.
  if (member.asaas_subscription_id && member.asaas_subscription_id !== subscription.id) return;
  // Cancelou pela conta: o acesso fica até o fim do período pago (daily_check_members encerra).
  if ((member as Member & { cancelamento_pedido_em?: string | null }).cancelamento_pedido_em) return;
  await pause(sb, member, "cancelado");
}

// deno-lint-ignore no-explicit-any
async function onPixAuthorizationCancelled(sb: SupabaseClient, authorization: any) {
  const member = await memberByCustomer(sb, authorization.customerId);
  if (!member || member.asaas_pix_authorization_id !== authorization.id) return;
  await pause(sb, member, "cancelado");
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Método não permitido", { status: 405 });
  const token = req.headers.get("asaas-access-token") ?? "";
  if (!safeEqual(token, env("ASAAS_WEBHOOK_TOKEN"))) return new Response("Não autorizado", { status: 401 });

  // deno-lint-ignore no-explicit-any
  let evt: any;
  try {
    evt = await req.json();
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }
  if (new URL(req.url).searchParams.has("saque")) return await autorizarSaque(db(), evt);
  if (!evt?.id || !evt?.event) return new Response("Evento inválido", { status: 400 });

  const sb = db();
  // Idempotência: o Asaas pode entregar o mesmo evento mais de uma vez.
  const { error: dup } = await sb.from("webhook_events").insert({ id: evt.id, event: evt.event });
  if (dup) {
    if (dup.code === "23505") return ok();
    throw dup;
  }

  try {
    switch (evt.event) {
      case "PAYMENT_CONFIRMED":
      case "PAYMENT_RECEIVED":
        await onPaymentPaid(sb, evt.payment);
        break;
      case "PAYMENT_REFUNDED":
      case "PAYMENT_CHARGEBACK_REQUESTED":
        await onPaymentReversed(sb, evt.payment);
        break;
      // Parcial (PAYMENT_PARTIALLY_REFUNDED) não entra aqui: quem devolve uma parte é a função mercado,
      // que já registra o valor.
      case "PAYMENT_REFUND_DENIED":
        await devolucaoNegada(sb, evt.payment);
        break;
      case "TRANSFER_CREATED":
      case "TRANSFER_DONE":
      case "TRANSFER_FAILED":
      case "TRANSFER_CANCELLED":
        await transferencia(sb, evt.event, evt.transfer);
        break;
      case "SUBSCRIPTION_DELETED":
      case "SUBSCRIPTION_INACTIVATED":
        await onSubscriptionEnded(sb, evt.subscription);
        break;
      case "PIX_AUTOMATIC_RECURRING_AUTHORIZATION_CANCELLED":
        await onPixAuthorizationCancelled(sb, evt.authorization);
        break;
      case "PIX_AUTOMATIC_RECURRING_AUTHORIZATION_ACTIVATED": {
        const subId = evt.authorization?.subscriptionId;
        if (subId) {
          await sb.from("members").update({ asaas_subscription_id: subId })
            .eq("asaas_pix_authorization_id", evt.authorization.id);
        }
        break;
      }
      // Atrasos (PAYMENT_OVERDUE) não pausam na hora: a função daily-check
      // pausa quem passa 7 dias além do período pago.
    }
  } catch (err) {
    // Libera o evento para o Asaas reenviar.
    await sb.from("webhook_events").delete().eq("id", evt.id);
    console.error(`Falha ao processar ${evt.event} (${evt.id}):`, err);
    return new Response("Erro ao processar", { status: 500 });
  }
  return ok();
});
