// GET /checkout — os preços dos planos ({ planos: { mensal: { preco, meses }, ... } }), para a página
// de assinatura mostrar. Público e sem dados de ninguém; quem cobra continua sendo o POST abaixo.
//
// POST /checkout — recebe o formulário de assinatura e abre o pagamento no Asaas.
// Exige a pessoa logada (cabeçalho "Authorization: Bearer <token da sessão do Supabase>") ou o
// token da fila de cadastro no corpo ({ fila }). Com conta, a assinatura fica ligada a ela
// (members.profile_id); pela fila, fica com o e-mail e se liga à conta quando ela for criada.
// Respostas:
//   { kind: "redirect", url }          fatura do Asaas (cartão ou Pix comum)
//   { kind: "pendente" }               assinatura criada, mas a fatura ainda não saiu: o link vai por e-mail
//   { kind: "pix", payload, image }    Pix Automático: QR Code para autorizar e pagar
//   { kind: "bolsa" }                  cupom de 100%: membro ativado na hora
//   { kind: "trocado", a_partir }      troca de plano de quem já assina: o plano novo começa a cobrar no fim do período pago
// Com { tipo: "curso" | "presente" } no corpo, é uma compra avulsa (avulso.ts), só com login.
// Com { tipo: "ritual" }, é a inscrição num ritual coletivo (ritual.ts), sem login.
// GET ?ritual=<slug> devolve as vagas do ritual ({ total, vendidas, abertas }).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { asaas, AsaasError } from "../_shared/asaas.ts";
import { activate, type Member } from "../_shared/members.ts";
import { addMonths, db, FORA_DE_VENDA, json, planosPublicos, PLANS, preflight, today } from "../_shared/util.ts";
import { parse } from "../_shared/validacao.ts";
import { compraAvulsa } from "./avulso.ts";
import { inscricaoRitual, vagasRitual } from "./ritual.ts";

/**
 * Cancela no Asaas a assinatura (e a autorização de Pix Automático) que o membro ainda tiver,
 * para que uma nova tentativa de assinar não deixe duas assinaturas cobrando a mesma pessoa.
 * Os ids saem do banco antes, para o webhook ignorar o SUBSCRIPTION_DELETED que vem em seguida.
 */
async function cancelPrevious(sb: SupabaseClient, member: Member): Promise<void> {
  const subId = member.asaas_subscription_id;
  const authId = member.asaas_pix_authorization_id;
  if (!subId && !authId) return;
  const { error } = await sb.from("members")
    .update({ asaas_subscription_id: null, asaas_pix_authorization_id: null }).eq("id", member.id);
  if (error) throw error;
  // 404/400: a assinatura já não existe ou já foi cancelada; pode seguir.
  const ignoreGone = (err: unknown) => {
    if (!(err instanceof AsaasError && (err.status === 404 || err.status === 400))) throw err;
  };
  try {
    if (authId) await asaas("DELETE", `/pix/automatic/authorizations/${authId}`).catch(ignoreGone);
    if (subId) await asaas("DELETE", `/subscriptions/${subId}`).catch(ignoreGone);
  } catch (err) {
    // Sem cancelar a anterior, não abre outra: devolve os ids para não perder o vínculo.
    await sb.from("members").update({ asaas_subscription_id: subId, asaas_pix_authorization_id: authId })
      .eq("id", member.id);
    throw err;
  }
}

/**
 * Troca de plano de quem já assina (cartão ou Pix): cancela a assinatura atual no Asaas e abre a do
 * plano novo com a primeira cobrança no fim do período já pago. Até lá, o acesso continua.
 */
async function trocarPlano(req: Request, sb: SupabaseClient, member: Member, plano: keyof typeof PLANS): Promise<Response> {
  if (member.plan === plano) return json(req, { error: "Esse já é o seu plano." }, 400);
  if (member.payment_method !== "pix" && member.payment_method !== "cartao") {
    return json(req, { error: "Bolsas e presentes não trocam de plano por aqui. Fale com a equipe." }, 400);
  }
  if (!member.asaas_customer_id) return json(req, { error: "Não achamos sua assinatura no Asaas. Fale com a equipe." }, 409);
  const plan = PLANS[plano];
  const inicio = member.paid_until && member.paid_until > today() ? member.paid_until : today();
  try {
    await cancelPrevious(sb, member);
    const sub = await asaas("POST", "/subscriptions", {
      customer: member.asaas_customer_id,
      billingType: member.payment_method === "cartao" ? "CREDIT_CARD" : "PIX",
      value: plan.price,
      nextDueDate: inicio,
      cycle: plan.asaasCycle,
      description: `Ágora ${plano}`,
      externalReference: member.id,
    });
    await sb.from("members").update({
      plan: plano, price: plan.price, coupon_code: null, asaas_subscription_id: sub.id, asaas_pix_authorization_id: null,
      cancelamento_pedido_em: null,
      updated_at: new Date().toISOString(),
    }).eq("id", member.id);
    return json(req, { kind: "trocado", a_partir: inicio });
  } catch (err) {
    console.error("troca de plano falhou:", err);
    if (err instanceof AsaasError && err.status === 400) return json(req, { error: err.message }, 400);
    return json(req, { error: "Não foi possível trocar o plano agora. Tente de novo em alguns minutos." }, 502);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method === "GET") {
    // GET ?ritual=<slug>: as vagas de um ritual coletivo (ritual.ts).
    const ritual = new URL(req.url).searchParams.get("ritual");
    if (ritual) return vagasRitual(req, db(), ritual);
    return json(req, { planos: planosPublicos() }, 200, { "Cache-Control": "public, max-age=300" });
  }
  if (req.method !== "POST") return json(req, { error: "Método não permitido." }, 405);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(req, { error: "Dados inválidos." }, 400);
  }
  const sb = db();
  // Inscrição em ritual coletivo: sem conta, cobrança avulsa no Asaas (ritual.ts).
  // deno-lint-ignore no-explicit-any
  if ((body as any)?.tipo === "ritual") return inscricaoRitual(req, sb, body);

  // Assina quem está logado (nome e e-mail vêm da conta, e a assinatura fica ligada a ela) ou quem
  // está na fila de cadastro: aí o e-mail vem da fila, a assinatura fica sem conta e se liga a ela
  // quando a pessoa confirmar o e-mail pelo link de acesso (gatilho em auth.users).
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth } = token ? await sb.auth.getUser(token) : { data: { user: null } };
  const user = auth?.user ?? null;
  // deno-lint-ignore no-explicit-any
  const fila = String((body as any)?.fila ?? "");
  // deno-lint-ignore no-explicit-any
  const tipo = (body as any)?.tipo;
  if (tipo === "curso" || tipo === "presente") {
    if (!user) return json(req, { error: "Entre na sua conta para comprar." }, 401);
    return compraAvulsa(req, sb, user, body);
  }
  let email: string;
  // O e-mail sem confirmar não bloqueia o pagamento; só não mexe numa assinatura de outra conta (abaixo).
  const confirmado = Boolean(user?.email_confirmed_at);
  if (user?.email) {
    email = user.email;
  } else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(fila)) {
    const { data: lugar } = await sb.from("fila_cadastro").select("email").eq("token", fila).maybeSingle();
    if (!lugar) return json(req, { error: "Não achamos seu lugar na fila. Volte ao cadastro." }, 404);
    email = lugar.email as string;
  } else {
    return json(req, { error: "Entre na sua conta para assinar." }, 401);
  }
  // Troca de plano de quem já assina: só o plano novo, sem os dados de novo.
  // deno-lint-ignore no-explicit-any
  if ((body as any)?.trocar === true) {
    // deno-lint-ignore no-explicit-any
    const plano = (body as any)?.plan;
    if (!user) return json(req, { error: "Entre na sua conta para trocar de plano." }, 401);
    if (!Object.hasOwn(PLANS, plano) || plano === "anual_livro" || FORA_DE_VENDA.includes(plano)) {
      return json(req, { error: "Escolha o plano." }, 400);
    }
    const { data: atual } = await sb.from("members").select("*").eq("profile_id", user.id).maybeSingle();
    if (atual?.status !== "ativo") return json(req, { error: "Sua conta não tem assinatura ativa para trocar." }, 409);
    return trocarPlano(req, sb, atual as Member, plano as keyof typeof PLANS);
  }
  // deno-lint-ignore no-explicit-any
  const input = parse({ ...(body as any), email });
  if ("error" in input) return json(req, input, 400);

  // A assinatura da conta (ou, para quem assinou antes de ter conta, a do mesmo e-mail).
  const { data: byProfile } = user
    ? await sb.from("members").select("*").eq("profile_id", user.id).maybeSingle()
    : { data: null };
  const { data: byEmail } = byProfile ? { data: null } : await sb.from("members").select("*").eq("email", input.email).maybeSingle();
  const existing = (byProfile ?? byEmail) as (Member & { coupon_code: string | null }) | null;
  if (existing?.status === "ativo") {
    return json(req, { error: "Sua conta já tem uma assinatura ativa." }, 409);
  }
  if (user && !confirmado && existing && (existing as unknown as { profile_id: string | null }).profile_id !== user.id) {
    return json(req, { error: "Confirme o e-mail da sua conta antes de assinar: este e-mail já tem uma assinatura." }, 403);
  }
  // O token da fila não prova que a pessoa é dona do e-mail (qualquer um entra na fila com qualquer
  // e-mail). Sem login, não mexe numa assinatura que já está ligada a uma conta: senão alguém poderia
  // trocar o nome e o WhatsApp de outra pessoa e cancelar a assinatura dela no Asaas.
  if (!user && existing && (existing as unknown as { profile_id: string | null }).profile_id) {
    return json(req, { error: "Este e-mail já tem uma conta. Entre nela para assinar." }, 401);
  }

  // Cupom: reserva um uso agora e devolve se algo der errado adiante. Uma tentativa anterior
  // que ficou pendente com o mesmo cupom já reservou o uso: não conta de novo.
  const pendingCoupon = existing?.status === "pendente" ? existing.coupon_code : null;
  let percentOff = 0;
  if (input.coupon) {
    if (input.coupon === pendingCoupon) {
      const { data: c } = await sb.from("coupons").select("percent_off").eq("code", input.coupon).maybeSingle();
      if (!c) return json(req, { error: "Cupom inválido ou esgotado." }, 400);
      percentOff = c.percent_off as number;
    } else {
      const { data, error } = await sb.rpc("redeem_coupon", { p_code: input.coupon });
      if (error) throw error;
      if (data == null) return json(req, { error: "Cupom inválido ou esgotado." }, 400);
      percentOff = data as number;
    }
  }
  // Trocou de cupom (ou tirou o cupom) numa tentativa pendente: devolve o uso reservado antes.
  if (pendingCoupon && pendingCoupon !== input.coupon) await sb.rpc("release_coupon", { p_code: pendingCoupon });

  let member: Member | null = null;
  try {
    const plan = PLANS[input.plan];
    const price = Math.round(plan.price * (100 - percentOff)) / 100;
    const now = new Date().toISOString();

    const row = {
      // Pela fila (sem conta), mantém o vínculo que a assinatura já tiver.
      ...(user ? { profile_id: user.id } : {}),
      name: input.name,
      email: input.email,
      whatsapp: input.whatsapp,
      plan: input.plan,
      payment_method: price === 0 ? "bolsa" : input.method,
      price,
      coupon_code: input.coupon,
      age_confirmed_at: now,
      whatsapp_optin_at: input.whatsappOptin ? now : null,
      // Só o plano com livro guarda o endereço de entrega; nos outros planos ele é apagado.
      endereco: input.endereco,
      cancelamento_pedido_em: null,
      updated_at: now,
    };
    const { data: saved, error } = existing
      ? await sb.from("members").update(row).eq("id", existing.id).select().single()
      : await sb.from("members").insert(row).select().single();
    if (error) throw error;
    member = saved as Member;

    // Uma tentativa anterior (outro plano, outra forma de pagamento, ou quem volta depois de
    // pausado) pode ter deixado uma assinatura aberta no Asaas: cancela antes de abrir outra.
    await cancelPrevious(sb, member);
    member = { ...member, asaas_subscription_id: null, asaas_pix_authorization_id: null };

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
    const pixAuth = await asaas("POST", "/pix/automatic/authorizations", {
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
      asaas_pix_authorization_id: pixAuth.id,
      asaas_subscription_id: pixAuth.subscriptionId ?? null,
    }).eq("id", member.id);
    return json(req, { kind: "pix", payload: pixAuth.payload, image: pixAuth.encodedImage });
  } catch (err) {
    if (input.coupon) {
      // O uso volta para o cupom e sai do membro, para a próxima tentativa reservar de novo.
      await sb.rpc("release_coupon", { p_code: input.coupon });
      if (member) await sb.from("members").update({ coupon_code: null }).eq("id", member.id);
    }
    console.error("checkout falhou:", err);
    if (err instanceof AsaasError && err.status === 400) return json(req, { error: err.message }, 400);
    return json(req, { error: "Não foi possível abrir o pagamento agora. Tente de novo em alguns minutos." }, 502);
  }
});
