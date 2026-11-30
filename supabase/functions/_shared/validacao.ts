// Validação do formulário de assinatura (sem acesso a banco nem rede, para poder testar).
import type { Plan } from "./util.ts";

export type Input = {
  name: string;
  email: string;
  whatsapp: string; // 55 + DDD + número
  cpf: string;
  plan: Plan;
  method: "pix" | "cartao";
  coupon: string | null;
  whatsappOptin: boolean; // aceitou mensagens no WhatsApp (opcional)
};

export function validCpf(cpf: string): boolean {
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
export function normalizeWhatsapp(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  if (d[0] === "0" || d[1] === "0") return null; // DDD inválido
  if (d.length === 11 && d[2] !== "9") return null; // celular com 9 dígitos começa com 9
  return "55" + d;
}

// deno-lint-ignore no-explicit-any
export function parse(body: any): Input | { error: string } {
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
  if (plan !== "mensal" && plan !== "anual" && plan !== "apoiador") return { error: "Escolha o plano." };
  if (plan === "apoiador" && coupon) return { error: "O plano apoiador não aceita cupom, porque ele existe para pagar bolsas. Tire o cupom ou escolha outro plano." };
  if (method !== "pix" && method !== "cartao") return { error: "Escolha a forma de pagamento." };
  if (body?.age18 !== true) return { error: "É preciso ter 18 anos ou mais para entrar." };
  return { name, email, whatsapp, cpf, plan, method, coupon, whatsappOptin: body?.whatsappOptin === true };
}
