// O cliente no Asaas de quem tem conta na Ágora. A assinatura, as compras avulsas (checkout/avulso.ts)
// e o Mercado usam o mesmo cadastro: a pessoa é uma só no Asaas e o CPF é pedido uma vez.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { asaas } from "./asaas.ts";
import { normalizeWhatsapp, validCpf } from "./validacao.ts";

/** O cliente que já existe: o da assinatura ou o de uma compra anterior. */
export async function clienteConhecido(sb: SupabaseClient, profileId: string): Promise<string | null> {
  const { data: m } = await sb.from("members").select("asaas_customer_id").eq("profile_id", profileId).maybeSingle();
  if (m?.asaas_customer_id) return m.asaas_customer_id as string;
  const { data: c } = await sb.from("clientes_asaas").select("asaas_customer_id").eq("profile_id", profileId).maybeSingle();
  return (c?.asaas_customer_id as string | undefined) ?? null;
}

/** O cliente que já existe ou um novo (com CPF), guardado para as próximas compras. */
export async function clienteDaConta(
  sb: SupabaseClient,
  user: { id: string; email?: string },
  // deno-lint-ignore no-explicit-any
  body: any,
): Promise<string | { error: string }> {
  const conhecido = await clienteConhecido(sb, user.id);
  if (conhecido) return conhecido;

  const name = String(body?.name ?? "").trim().replace(/\s+/g, " ");
  const cpf = String(body?.cpf ?? "").replace(/\D/g, "");
  const whatsapp = normalizeWhatsapp(String(body?.whatsapp ?? ""));
  if (name.length < 2 || name.length > 120) return { error: "Informe seu nome." };
  if (!validCpf(cpf)) return { error: "Informe um CPF válido." };
  const novo = await asaas("POST", "/customers", {
    name,
    cpfCnpj: cpf,
    email: user.email,
    ...(whatsapp ? { mobilePhone: whatsapp.slice(2) } : {}),
    externalReference: user.id,
  });
  const { error } = await sb.from("clientes_asaas").upsert({ profile_id: user.id, asaas_customer_id: novo.id });
  if (error) console.error("cliente do Asaas não guardado:", error); // a compra segue; a próxima pede o CPF de novo
  return novo.id as string;
}
