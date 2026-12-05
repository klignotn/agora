// Compras avulsas, sem assinatura: um curso da vitrine ou uma assinatura de presente.
// Uma cobrança única no Asaas (/payments), com externalReference "curso:<id>" ou "presente:<id>";
// o asaas-webhook confirma (ou estorna) pela referência. A divisão com quem criou o curso não passa
// pelo Asaas: o banco lança a parte de cada criador e a equipe repassa por fora.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { asaas, AsaasError } from "../_shared/asaas.ts";
import { json, PLANS, today } from "../_shared/util.ts";
import { normalizeWhatsapp, validCpf } from "../_shared/validacao.ts";

/** Os presentes à venda: meses do mensal (preço do mês vezes os meses) ou um ano do anual. */
export const PRESENTES: Record<string, { plano: "mensal" | "anual"; meses: number }> = {
  "mensal-1": { plano: "mensal", meses: 1 },
  "mensal-3": { plano: "mensal", meses: 3 },
  "mensal-6": { plano: "mensal", meses: 6 },
  "anual-12": { plano: "anual", meses: 12 },
};

export function precoPresente(chave: string): number | null {
  const p = PRESENTES[chave];
  if (!p) return null;
  return p.plano === "anual" ? PLANS.anual.price : Math.round(PLANS.mensal.price * p.meses * 100) / 100;
}

/** O cliente no Asaas: o da assinatura, o de uma compra avulsa anterior, ou um novo (com CPF). */
async function cliente(
  sb: SupabaseClient,
  user: { id: string; email?: string },
  // deno-lint-ignore no-explicit-any
  body: any,
): Promise<string | { error: string }> {
  const { data: m } = await sb.from("members").select("asaas_customer_id").eq("profile_id", user.id).maybeSingle();
  if (m?.asaas_customer_id) return m.asaas_customer_id as string;
  const { data: c } = await sb.from("clientes_asaas").select("asaas_customer_id").eq("profile_id", user.id).maybeSingle();
  if (c?.asaas_customer_id) return c.asaas_customer_id as string;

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
  await sb.from("clientes_asaas").upsert({ profile_id: user.id, asaas_customer_id: novo.id });
  return novo.id as string;
}

export async function compraAvulsa(
  req: Request,
  sb: SupabaseClient,
  user: { id: string; email?: string },
  // deno-lint-ignore no-explicit-any
  body: any,
): Promise<Response> {
  const method = body?.method;
  if (method !== "pix" && method !== "cartao") return json(req, { error: "Escolha a forma de pagamento." }, 400);

  let ref: string;
  let value: number;
  let description: string;
  let tabela: "compras_curso" | "presentes";
  let id: string;
  if (body?.tipo === "curso") {
    const { data, error } = await sb.rpc("iniciar_compra_curso", {
      p_profile: user.id,
      p_slug: String(body?.curso ?? "").slice(0, 80),
      p_canal: body?.ref === "criador" ? "link_criador" : "vitrine",
    });
    if (error) return json(req, { error: error.message }, 400);
    id = data.compra;
    value = Number(data.valor);
    description = `Ágora: ${data.titulo}`.slice(0, 200);
    ref = `curso:${id}`;
    tabela = "compras_curso";
  } else {
    const chave = `${body?.plano}-${body?.meses}`;
    const preco = precoPresente(chave);
    if (preco == null) return json(req, { error: "Escolha o presente." }, 400);
    const p = PRESENTES[chave];
    const { data, error } = await sb.rpc("iniciar_presente", {
      p_profile: user.id, p_plano: p.plano, p_meses: p.meses, p_valor: preco,
      p_para: String(body?.para ?? ""), p_mensagem: String(body?.mensagem ?? ""),
    });
    if (error) return json(req, { error: error.message }, 400);
    id = data as string;
    value = preco;
    description = `Ágora: presente de ${p.meses === 12 ? "1 ano" : p.meses === 1 ? "1 mês" : `${p.meses} meses`} de assinatura`;
    ref = `presente:${id}`;
    tabela = "presentes";
  }

  try {
    const customer = await cliente(sb, user, body);
    if (typeof customer !== "string") {
      await sb.from(tabela).update({ status: tabela === "presentes" ? "cancelado" : "cancelada" }).eq("id", id);
      return json(req, customer, 400);
    }
    const pay = await asaas("POST", "/payments", {
      customer,
      billingType: method === "cartao" ? "CREDIT_CARD" : "PIX",
      value,
      dueDate: today(),
      description,
      externalReference: ref,
    });
    await sb.from(tabela).update({ asaas_payment_id: pay.id }).eq("id", id);
    return json(req, pay.invoiceUrl ? { kind: "redirect", url: pay.invoiceUrl } : { kind: "pendente" });
  } catch (err) {
    await sb.from(tabela).update({ status: tabela === "presentes" ? "cancelado" : "cancelada" }).eq("id", id);
    console.error("compra avulsa falhou:", err);
    if (err instanceof AsaasError && err.status === 400) return json(req, { error: err.message }, 400);
    return json(req, { error: "Não foi possível abrir o pagamento agora. Tente de novo em alguns minutos." }, 502);
  }
}
