// Inscrição em ritual coletivo (sem login): uma cobrança única no Asaas (/payments) com
// externalReference "ritual:<id>"; o asaas-webhook confirma ou estorna pela referência.
// O preço, o prazo e as vagas vêm do banco (tabela rituais), nunca do navegador.
// Página: ritual.html (js/ritual.js). Lista de nomes: inscricoes_ritual com status "paga",
// por ordem de paga_em.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { asaas, AsaasError } from "../_shared/asaas.ts";
import { json, today } from "../_shared/util.ts";
import { normalizeWhatsapp, validCpf } from "../_shared/validacao.ts";

const limpa = (v: unknown, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

/** Contribuição opcional, em reais, além do preço da inscrição. */
export const EXTRA_MAX = 5000;

/** Lê a contribuição extra: vazio vale 0; null se não for um valor em reais entre 0 e EXTRA_MAX. */
export function lerExtra(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return 0;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > EXTRA_MAX) return null;
  const centavos = Math.round(v * 100);
  return Math.abs(v * 100 - centavos) < 1e-6 ? centavos / 100 : null;
}

/** Soma do que foi pago (inscrições + contribuições extras), em páginas de 1000. null se a leitura falhar. */
async function somaPaga(sb: SupabaseClient, slug: string): Promise<number | null> {
  let centavos = 0;
  for (let de = 0;; de += 1000) {
    const { data, error } = await sb.from("inscricoes_ritual").select("valor")
      .eq("ritual", slug).eq("status", "paga").order("id").range(de, de + 999);
    if (error) { console.error("soma do ritual:", error); return null; }
    for (const i of data) centavos += Math.round(Number(i.valor) * 100);
    if (data.length < 1000) return centavos / 100;
  }
}

/** GET /checkout?ritual=<slug> — números públicos: { total, vendidas, abertas, arrecadado }. Sem dado de ninguém. */
export async function vagasRitual(req: Request, sb: SupabaseClient, slug: string): Promise<Response> {
  slug = slug.slice(0, 60);
  const { data, error } = await sb.rpc("vagas_ritual", { p_slug: slug });
  if (error || !data) return json(req, { error: "Ritual não encontrado." }, 404);
  const arrecadado = await somaPaga(sb, slug);
  return json(req, { ...data, arrecadado }, 200, { "Cache-Control": "public, max-age=30" });
}

export async function inscricaoRitual(
  req: Request,
  sb: SupabaseClient,
  // deno-lint-ignore no-explicit-any
  body: any,
): Promise<Response> {
  const method = body?.method;
  if (method !== "pix" && method !== "cartao") return json(req, { error: "Escolha a forma de pagamento." }, 400);
  const nomeRitual = limpa(body?.nome_ritual, 120);
  const name = limpa(body?.name, 120);
  const email = limpa(body?.email, 160).toLowerCase();
  const cpf = String(body?.cpf ?? "").replace(/\D/g, "");
  const whatsapp = normalizeWhatsapp(String(body?.whatsapp ?? ""));
  if (nomeRitual.length < 3) return json(req, { error: "Escreva o nome completo que vai ao ritual." }, 400);
  if (name.length < 2) return json(req, { error: "Informe o nome de quem paga." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(req, { error: "Confira o seu e-mail." }, 400);
  if (!validCpf(cpf)) return json(req, { error: "Informe um CPF válido." }, 400);
  const extra = lerExtra(body?.extra);
  if (extra === null) return json(req, { error: `A contribuição extra vai até R$ ${EXTRA_MAX}.` }, 400);

  // Reserva a vaga (o banco confere prazo e vagas com a linha do ritual travada).
  const { data, error } = await sb.rpc("iniciar_inscricao_ritual", {
    p_ritual: limpa(body?.ritual, 60),
    p_nome: nomeRitual,
    p_email: email,
    p_whatsapp: whatsapp || null,
  });
  if (error) return json(req, { error: error.message }, 400);
  const id = data.id as string;
  const cancelar = () => sb.from("inscricoes_ritual").update({ status: "cancelada" }).eq("id", id);
  const valor = Math.round((Number(data.valor) + extra) * 100) / 100;

  try {
    if (extra) {
      const { error: erroValor } = await sb.from("inscricoes_ritual").update({ valor }).eq("id", id);
      if (erroValor) throw erroValor;
    }
    const cliente = await asaas("POST", "/customers", {
      name,
      cpfCnpj: cpf,
      email,
      ...(whatsapp ? { mobilePhone: whatsapp.slice(2) } : {}),
      externalReference: `ritual:${id}`,
    });
    const pay = await asaas("POST", "/payments", {
      customer: cliente.id,
      billingType: method === "cartao" ? "CREDIT_CARD" : "PIX",
      value: valor,
      dueDate: today(),
      description: `Inscrição: ${data.titulo} (${nomeRitual})`.slice(0, 200),
      externalReference: `ritual:${id}`,
    });
    await sb.from("inscricoes_ritual").update({ asaas_customer_id: cliente.id, asaas_payment_id: pay.id }).eq("id", id);
    return json(req, pay.invoiceUrl ? { kind: "redirect", url: pay.invoiceUrl } : { kind: "pendente" });
  } catch (err) {
    await cancelar();
    console.error("inscrição no ritual falhou:", err);
    if (err instanceof AsaasError && err.status === 400) return json(req, { error: err.message }, 400);
    return json(req, { error: "Não foi possível abrir o pagamento agora. Tente de novo em alguns minutos." }, 502);
  }
}
