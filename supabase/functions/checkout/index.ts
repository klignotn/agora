// POST /checkout — recebe o formulário de assinatura e abre o pagamento no Asaas.
// Exige a pessoa logada: cabeçalho "Authorization: Bearer <token da sessão do Supabase>".
// A assinatura fica ligada à conta (members.profile_id); nome e e-mail vêm da conta.
// Respostas:
//   { kind: "redirect", url }          fatura do Asaas (cartão ou Pix comum)
//   { kind: "pendente" }               assinatura criada, mas a fatura ainda não saiu: o link vai por e-mail
//   { kind: "pix", payload, image }    Pix Automático: QR Code para autorizar e pagar
//   { kind: "bolsa" }                  cupom de 100%: membro ativado na hora
import { asaas, AsaasError } from "../_shared/asaas.ts";
import { activate, type Member } from "../_shared/members.ts";
import { addMonths, db, json, PLANS, type Plan, preflight, today } from "../_shared/util.ts";

type Input = {
  name: string;
  email: string;
  whatsapp: string; // 55 + DDD + número
  cpf: string;
  plan: Plan;
  method: "pix" | "cartao";
  coupon: string | null;
};

function validCpf(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const digit = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

/** Aceita "(11) 98765-4321", "11987654321", "+55 11 98765-4321"... Devolve 55+DDD+número ou null. */
function normalizeWhatsapp(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  if (d[0] === "0" || d[1] === "0") return null; // DDD inválido
  if (d.length === 11 && d[2] !== "9") return null; // celular com 9 dígitos começa com 9
  return "55" + d;
}

// deno-lint-ignore no-explicit-any
function parse(body: any): Input | { error: string } {
  const name = String(body?.name ?? "").trim().replace(/\s+/g, " ");
  const email = String(body?.email ?? "").trim().toLowerCase();
  const whatsapp = normalizeWhatsapp(String(body?.whatsapp ?? ""));
  const cpf = String(body?.cpf ?? "").replace(/\D/g, "");
  const plan = body?.plan;
  const method = body?.method;
  const coupon = String(body?.coupon ?? "").trim().toUpperCase() || null;

  if (name.length < 2 || name.length > 120) return { error: "Informe seu nome." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return { error: "Informe um e-mail válido." };
  if (!whatsapp) return { error: "Informe um WhatsApp com DDD, por exemplo (11) 98765-4321." };
  if (!validCpf(cpf)) return { error: "Informe um CPF válido." };
  if (plan !== "mensal" && plan !== "anual") return { error: "Escolha o plano." };
  if (method !== "pix" && method !== "cartao") return { error: "Escolha a forma de pagamento." };
  if (body?.age18 !== true) return { error: "É preciso ter 18 anos ou mais para entrar." };
  if (body?.whatsappOptin !== true) return { error: "É preciso aceitar receber mensagens da Ágora no WhatsApp." };
  return { name, email, whatsapp, cpf, plan, method, coupon };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") return json(req, { error: "Método não permitido." }, 405);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(req, { error: "Dados inválidos." }, 400);
  }
  const sb = db();

  // Só assina quem está logado: nome e e-mail vêm da conta, e a assinatura fica ligada a ela.
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth } = token ? await sb.auth.getUser(token) : { data: { user: null } };
  const user = auth?.user;
  if (!user?.email) return json(req, { error: "Entre na sua conta para assinar." }, 401);
  if (!user.email_confirmed_at) return json(req, { error: "Confirme o e-mail da sua conta antes de assinar." }, 403);
  // deno-lint-ignore no-explicit-any
  const input = parse({ ...(body as any), email: user.email });
  if ("error" in input) return json(req, input, 400);

  // A assinatura da conta (ou, para quem assinou antes de ter conta, a do mesmo e-mail).
  const { data: byProfile } = await sb.from("members").select("*").eq("profile_id", user.id).maybeSingle();
  const { data: byEmail } = byProfile ? { data: null } : await sb.from("members").select("*").eq("email", input.email).maybeSingle();
  const existing = (byProfile ?? byEmail) as Member | null;
  if (existing?.status === "ativo") {
    return json(req, { error: "Sua conta já tem uma assinatura ativa." }, 409);
  }

  // Cupom: reserva um uso agora e devolve se algo der errado adiante.
  let percentOff = 0;
  if (input.coupon) {
    const { data, error } = await sb.rpc("redeem_coupon", { p_code: input.coupon });
    if (error) throw error;
    if (data == null) return json(req, { error: "Cupom inválido ou esgotado." }, 400);
    percentOff = data as number;
  }

  try {
    const plan = PLANS[input.plan];
    const price = Math.round(plan.price * (100 - percentOff)) / 100;
    const now = new Date().toISOString();

    const row = {
      profile_id: user.id,
      name: input.name,
      email: input.email,
      whatsapp: input.whatsapp,
      plan: input.plan,
      payment_method: price === 0 ? "bolsa" : input.method,
      price,
      coupon_code: input.coupon,
      age_confirmed_at: now,
      whatsapp_optin_at: now,
      updated_at: now,
    };
    const { data: saved, error } = existing
      ? await sb.from("members").update(row).eq("id", existing.id).select().single()
      : await sb.from("members").insert(row).select().single();
    if (error) throw error;
    const member = saved as Member;

    // Bolsa integral: não passa pelo Asaas.
    if (price === 0) {
      await activate(sb, member);
      return json(req, { kind: "bolsa" });
    }

    // Cliente no Asaas (o CPF fica só lá, não no nosso banco).
    let customerId = member.asaas_customer_id;
    if (!customerId) {
      const customer = await asaas("POST", "/customers", {
        name: input.name,
        cpfCnpj: input.cpf,
        email: input.email,
        mobilePhone: input.whatsapp.slice(2),
        externalReference: member.id,
      });
      customerId = customer.id as string;
      await sb.from("members").update({ asaas_customer_id: customerId }).eq("id", member.id);
    }

    const description = `Ágora ${input.plan}`;

    const pixAutomatic = Deno.env.get("PIX_AUTOMATIC_ENABLED") === "true";

    if (input.method === "cartao" || !pixAutomatic) {
      // Assinatura sem dados de pagamento: a pessoa paga a primeira fatura na página do Asaas.
      // Cartão: o cartão fica salvo para as próximas cobranças.
      // Pix comum: a cada ciclo o Asaas gera uma nova cobrança Pix e envia o link por e-mail.
      const sub = await asaas("POST", "/subscriptions", {
        customer: customerId,
        billingType: input.method === "cartao" ? "CREDIT_CARD" : "PIX",
        value: price,
        nextDueDate: today(),
        cycle: plan.asaasCycle,
        description,
        externalReference: member.id,
      });
      await sb.from("members").update({ asaas_subscription_id: sub.id, asaas_pix_authorization_id: null })
        .eq("id", member.id);
      // A primeira cobrança às vezes demora a aparecer: tenta 3 vezes, com 1 segundo entre elas.
      // Se não vier, a assinatura já existe e o Asaas manda o link por e-mail.
      let url: string | undefined;
      for (let attempt = 0; attempt < 3 && !url; attempt++) {
        if (attempt > 0) await new Promise((r) => setTimeout(r, 1000));
        const payments = await asaas("GET", `/subscriptions/${sub.id}/payments`);
        url = payments?.data?.[0]?.invoiceUrl;
      }
      return json(req, url ? { kind: "redirect", url } : { kind: "pendente" });
    }

    // Pix Automático: o QR Code paga o primeiro ciclo e autoriza os seguintes.
    const auth = await asaas("POST", "/pix/automatic/authorizations", {
      customerId,
      frequency: plan.pixFrequency,
      contractId: `${member.id.slice(0, 8)}-${Date.now().toString(36)}`,
      startDate: addMonths(today(), plan.months),
      value: price,
      description,
      paymentCreationMode: "SUBSCRIPTION",
      retryPolicy: "ALLOW_THREE_IN_SEVEN_DAYS",
      immediateQrCode: { expirationSeconds: 3600, originalValue: price },
    });
    await sb.from("members").update({
      asaas_pix_authorization_id: auth.id,
      asaas_subscription_id: auth.subscriptionId ?? null,
    }).eq("id", member.id);
    return json(req, { kind: "pix", payload: auth.payload, image: auth.encodedImage });
  } catch (err) {
    if (input.coupon) await sb.rpc("release_coupon", { p_code: input.coupon });
    console.error("checkout falhou:", err);
    if (err instanceof AsaasError && err.status === 400) return json(req, { error: err.message }, 400);
    return json(req, { error: "Não foi possível abrir o pagamento agora. Tente de novo em alguns minutos." }, 502);
  }
});
