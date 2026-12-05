// Regras de entrada e saída de membros, e as mensagens de WhatsApp.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { env, firstName, formatBR, oneLine, type Plan, today } from "./util.ts";

export type Member = {
  id: string;
  name: string;
  email: string;
  whatsapp: string;
  plan: Plan;
  payment_method: "pix" | "cartao" | "bolsa" | "presente";
  price: number;
  status: "pendente" | "ativo" | "cancelado" | "inadimplente" | "pausado";
  joined_at: string | null;
  last_charge_at: string | null;
  paid_until: string | null;
  asaas_customer_id: string | null;
  asaas_subscription_id: string | null;
  asaas_pix_authorization_id: string | null;
  welcome_sent_at: string | null;
  whatsapp_optin_at: string | null; // só quem aceitou recebe mensagens no WhatsApp
};

// ---------- WhatsApp Cloud API ----------

export async function sendTemplate(to: string, template: string, params: string[]): Promise<void> {
  const version = Deno.env.get("WHATSAPP_API_VERSION") ?? "v21.0";
  const res = await fetch(`https://graph.facebook.com/${version}/${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: template,
        language: { code: Deno.env.get("WHATSAPP_TEMPLATE_LANG") ?? "pt_BR" },
        components: [{ type: "body", parameters: params.map((p) => ({ type: "text", text: oneLine(p) })) }],
      },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp ${res.status}: ${await res.text()}`);
}

/** Envia a boas-vindas. Lança erro (sem enviar nada) se faltar link do grupo ou data de encontro. */
export async function sendWelcome(sb: SupabaseClient, member: Member): Promise<void> {
  const [{ data: link }, { data: meeting }] = await Promise.all([
    sb.from("settings").select("value").eq("key", "group_link").maybeSingle(),
    sb.from("meetings").select("date").eq("name", "Porta de Prata").gte("date", today())
      .order("date").limit(1).maybeSingle(),
  ]);
  if (!link?.value) throw new Error("Link do grupo não cadastrado no painel.");
  if (!meeting?.date) throw new Error("Nenhuma Porta de Prata futura na tabela de encontros.");

  await sendTemplate(member.whatsapp, env("WHATSAPP_TEMPLATE_WELCOME"), [
    firstName(member.name),
    link.value,
    formatBR(meeting.date),
  ]);
  await sb.from("members").update({ welcome_sent_at: new Date().toISOString(), last_message_error: null })
    .eq("id", member.id);
}

async function recordMessageError(sb: SupabaseClient, memberId: string, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Mensagem para ${memberId} falhou:`, message);
  await sb.from("members").update({ last_message_error: message.slice(0, 500) }).eq("id", memberId);
}

// ---------- Entrada ----------

/**
 * Marca o membro como ativo. Se ele não estava ativo, limpa pendências de remoção
 * e manda a boas-vindas (se falhar, fica "boas-vindas pendente" no painel).
 */
export async function activate(
  sb: SupabaseClient,
  member: Member,
  opts: { chargedAt?: string | null; paidUntil?: string | null; subscriptionId?: string | null } = {},
): Promise<void> {
  const wasActive = member.status === "ativo";
  // Quem volta de uma pausa continua no grupo: sem nova boas-vindas. O gatilho fim_da_pausa, no banco,
  // limpa a pausa e devolve ao grau o tempo parado.
  const voltaDaPausa = member.status === "pausado";
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status: "ativo", updated_at: now };

  if (!member.joined_at) patch.joined_at = now;
  if (opts.chargedAt && (!member.last_charge_at || new Date(opts.chargedAt) > new Date(member.last_charge_at))) {
    patch.last_charge_at = opts.chargedAt;
  }
  if (opts.paidUntil && (!member.paid_until || opts.paidUntil > member.paid_until)) patch.paid_until = opts.paidUntil;
  if (opts.subscriptionId) patch.asaas_subscription_id = opts.subscriptionId;
  if (!wasActive && !voltaDaPausa) patch.welcome_sent_at = null;

  const { data: updated, error } = await sb.from("members").update(patch).eq("id", member.id).select().single();
  if (error) throw error;
  if (wasActive || voltaDaPausa) return;

  await sb.from("removal_queue").delete().eq("member_id", member.id).is("removed_at", null);
  // Quem não aceitou WhatsApp vê o link do grupo no portal; nada de mensagem.
  if (!(updated as Member).whatsapp_optin_at) return;
  try {
    await sendWelcome(sb, updated as Member);
  } catch (err) {
    await recordMessageError(sb, member.id, err);
  }
}

// ---------- Saída ----------

/**
 * Tira o acesso de um membro ativo (ou em pausa, quando a assinatura é cancelada durante a pausa):
 * muda o status, põe na lista "remover do grupo" e avisa no WhatsApp.
 */
export async function pause(sb: SupabaseClient, member: Member, reason: "cancelado" | "inadimplente"): Promise<void> {
  if (member.status !== "ativo" && member.status !== "pausado") return;

  // O filtro por status evita pausar duas vezes se dois eventos chegarem juntos.
  const { data: changed, error } = await sb.from("members")
    .update({ status: reason, updated_at: new Date().toISOString() })
    .eq("id", member.id).eq("status", member.status).select("id");
  if (error) throw error;
  if (!changed?.length) return;
  await sb.from("removal_queue").insert({ member_id: member.id, reason });

  if (!member.whatsapp_optin_at) return;
  try {
    await sendTemplate(member.whatsapp, env("WHATSAPP_TEMPLATE_EXIT"), [firstName(member.name)]);
  } catch (err) {
    await recordMessageError(sb, member.id, err);
  }
}
