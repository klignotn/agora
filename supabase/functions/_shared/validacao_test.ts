// deno test supabase/functions
import { assert, assertEquals, assertFalse } from "jsr:@std/assert@1.0.13";
import { normalizeWhatsapp, parse, validCpf } from "./validacao.ts";

Deno.test("CPF: aceita válidos e recusa dígitos errados ou repetidos", () => {
  assert(validCpf("52998224725"));
  assert(validCpf("11144477735"));
  assertFalse(validCpf("52998224724"));
  assertFalse(validCpf("11111111111"));
  assertFalse(validCpf("5299822472"));
  assertFalse(validCpf("529.982.247-25")); // a função espera só dígitos; parse() limpa antes
});

Deno.test("WhatsApp: normaliza para 55 + DDD + número", () => {
  assertEquals(normalizeWhatsapp("(11) 98765-4321"), "5511987654321");
  assertEquals(normalizeWhatsapp("+55 11 98765-4321"), "5511987654321");
  assertEquals(normalizeWhatsapp("1132654321"), "551132654321"); // fixo, 10 dígitos
  assertEquals(normalizeWhatsapp("01198765432"), null); // DDD com zero
  assertEquals(normalizeWhatsapp("11887654321"), null); // celular sem o 9
  assertEquals(normalizeWhatsapp("123"), null);
});

const ok = {
  name: "  Maria   da Silva ",
  email: "Maria@Exemplo.com",
  whatsapp: "(21) 99876-5432",
  cpf: "529.982.247-25",
  plan: "mensal",
  method: "pix",
  coupon: " bolsa-1 ",
  age18: true,
  whatsappOptin: true,
};

Deno.test("Formulário: limpa os campos", () => {
  assertEquals(parse(ok), {
    name: "Maria da Silva",
    email: "maria@exemplo.com",
    whatsapp: "5521998765432",
    cpf: "52998224725",
    plan: "mensal",
    method: "pix",
    coupon: "BOLSA-1",
    whatsappOptin: true,
    endereco: null,
  });
  assertEquals((parse({ ...ok, coupon: "  " }) as { coupon: string | null }).coupon, null);
});

Deno.test("Formulário: recusa o que falta", () => {
  const erro = (patch: Record<string, unknown>) => "error" in parse({ ...ok, ...patch });
  assert(erro({ name: "M" }));
  assert(erro({ email: "sem-arroba" }));
  assert(erro({ cpf: "000.000.000-00" }));
  assert(erro({ plan: "semanal" }));
  assert(erro({ method: "boleto" }));
  assert(erro({ age18: false }));
});

Deno.test("Formulário: WhatsApp é opcional", () => {
  assertEquals((parse({ ...ok, whatsappOptin: false }) as { whatsappOptin: boolean }).whatsappOptin, false);
  assertEquals((parse({ ...ok, whatsappOptin: "true" }) as { whatsappOptin: boolean }).whatsappOptin, false); // só o booleano conta
});

Deno.test("Formulário: plano apoiador, sem cupom", () => {
  assertEquals((parse({ ...ok, plan: "apoiador", coupon: "" }) as { plan: string }).plan, "apoiador");
  assert("error" in parse({ ...ok, plan: "apoiador" })); // ok traz cupom
});

Deno.test("Formulário: plano com livro pede o endereço de entrega e não aceita cupom", () => {
  const endereco = { cep: "01310-100", logradouro: " Av.  Paulista ", numero: "1000", complemento: "", bairro: "Bela Vista", cidade: "São Paulo", uf: "sp" };
  const certo = parse({ ...ok, plan: "anual_livro", coupon: "", endereco }) as { endereco: Record<string, unknown> };
  assertEquals(certo.endereco, { cep: "01310100", logradouro: "Av. Paulista", numero: "1000", complemento: null, bairro: "Bela Vista", cidade: "São Paulo", uf: "SP" });
  assert("error" in parse({ ...ok, plan: "anual_livro", endereco })); // ok traz cupom
  assert("error" in parse({ ...ok, plan: "anual_livro", coupon: "" })); // sem endereço
  assert("error" in parse({ ...ok, plan: "anual_livro", coupon: "", endereco: { ...endereco, cep: "123" } }));
  assert("error" in parse({ ...ok, plan: "anual_livro", coupon: "", endereco: { ...endereco, uf: "XX" } }));
  assertEquals((parse({ ...ok, plan: "anual", endereco }) as { endereco: unknown }).endereco, null); // só o plano com livro guarda
});

Deno.test("Formulário: a Tutoria VIP saiu de venda", () => {
  assertEquals(parse({ ...ok, plan: "vip", coupon: "" }), { error: "Escolha o plano." });
  assertFalse("error" in parse({ ...ok, plan: "circulo", coupon: "" }));
});
