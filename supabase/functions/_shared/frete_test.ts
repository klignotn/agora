import { assertEquals, assertRejects } from "jsr:@std/assert@1.0.13";
import { corpoDaCotacao, cotar, FreteError, opcoes, paginaDeAutorizacao, pedirChave } from "./frete.ts";

const correios = { id: 1, name: "Correios" };
// Importado na hora: assim a conferência de tipos daqui não entra nos arquivos do site.
const { caixaDe, pacoteDe } = await import(new URL("../../../js/frete.js", import.meta.url).href);

Deno.test("frete: do formulário ao pacote, em gramas e do lado maior para o menor", () => {
  assertEquals(pacoteDe({ tamanho: "p", peso: "0,3" }), { peso: 300, c: 24, l: 16, a: 4 });
  assertEquals(pacoteDe({ tamanho: "outra", peso: 2.4, m_c: "52", m_l: "72", m_a: "4,5" }), { peso: 2400, c: 72, l: 52, a: 5 });
  assertEquals(pacoteDe({ tamanho: "outra", peso: "0,001", m_c: 5, m_l: 5, m_a: 1 }), { peso: 10, c: 13, l: 8, a: 1 }, "abaixo do mínimo vale o mínimo");
  for (const t of ["p", "m", "g"]) assertEquals(caixaDe(pacoteDe({ tamanho: t, peso: 1 })), t);
  assertEquals([caixaDe(null), caixaDe({ peso: 1, c: 30, l: 20, a: 2 })], ["", "outra"]);
});

Deno.test("frete: pacote incompleto ou grande demais diz o que falta", () => {
  const diz = (x: unknown) => { try { pacoteDe(x); return ""; } catch (e) { return (e as Error).message; } };
  assertEquals(diz({ peso: "1" }), "Escolha o tamanho do pacote.");
  for (const peso of ["", "0", "abc", undefined, "-1"]) assertEquals(diz({ tamanho: "p", peso }), "Diga o peso do pacote, em quilos.", String(peso));
  assertEquals(diz({ tamanho: "g", peso: "31" }), "Os Correios levam até 30 kg por pacote.");
  assertEquals(diz({ tamanho: "outra", peso: 1, m_c: 20, m_l: 10 }), "Diga as três medidas do pacote, em centímetros.");
  assertEquals(diz({ tamanho: "outra", peso: 1, m_c: 101, m_l: 10, m_a: 10 }).slice(0, 26), "Os Correios levam pacote d");
  assertEquals(diz({ tamanho: "outra", peso: 1, m_c: 90, m_l: 60, m_a: 51 }).slice(0, 26), "Os Correios levam pacote d");
});

const casa = { base: "https://melhorenvio.com.br", contato: "https://novaagora.org" };
const pergunta = { origem: "09010000", destino: "20040002", pacote: { peso: 500, c: 24, l: 16, a: 6 }, quantidade: 2, valor: 68 };

Deno.test("frete: o pedido leva quilos e centímetros, e nenhum dado de quem compra", () => {
  assertEquals(corpoDaCotacao(pergunta), {
    from: { postal_code: "09010000" }, to: { postal_code: "20040002" },
    products: [{ id: "1", width: 16, height: 6, length: 24, weight: 0.5, insurance_value: 68, quantity: 2 }],
    options: { receipt: false, own_hand: false }, services: "1,2,17",
  });
});

Deno.test("frete: ficam os serviços que atendem, do mais barato ao mais rápido", () => {
  assertEquals(opcoes([
    { id: 2, name: "SEDEX", price: "40.10", custom_price: "38.90", delivery_time: 2, custom_delivery_time: 2, company: correios },
    { id: 1, name: "PAC", price: "22.10", custom_price: "22.10", delivery_time: 6, custom_delivery_time: 7, company: correios },
    { id: 17, name: "Mini Envios", error: "Dimensões do objeto ultrapassam o limite da transportadora." },
    { id: 3, name: ".Package", price: "10.00", delivery_time: 4, company: { name: "Jadlog" } },
  ]), [{ id: 1, nome: "PAC", empresa: "Correios", preco: 22.1, dias: 7 }, { id: 2, nome: "SEDEX", empresa: "Correios", preco: 38.9, dias: 2 }]);
  // Mais caro e não mais rápido: não ajuda ninguém a escolher.
  assertEquals(opcoes([{ id: 1, name: "PAC", price: "20", delivery_time: 3 }, { id: 2, name: "SEDEX", price: "30", delivery_time: 3 }]).map((o) => o.nome), ["PAC"]);
  for (const ruim of [null, {}, { message: "x" }, [{ id: 1, name: "PAC", price: "abc", delivery_time: 3 }], [{ id: 1, name: "PAC", price: "0", delivery_time: 3 }]]) assertEquals(opcoes(ruim), []);
});

Deno.test("frete: a autorização pede só a permissão de cotar", () => {
  const u = new URL(paginaDeAutorizacao(casa.base, "12", "https://x.supabase.co/functions/v1/mercado", "e".repeat(48)));
  assertEquals(u.origin + u.pathname, "https://melhorenvio.com.br/oauth/authorize");
  assertEquals(Object.fromEntries(u.searchParams), { client_id: "12", redirect_uri: "https://x.supabase.co/functions/v1/mercado", response_type: "code", scope: "shipping-calculate", state: "e".repeat(48) });
});

Deno.test("frete: chave recusada é erro nosso; CEP que não existe é lista vazia", async () => {
  const antes = globalThis.fetch;
  let volta = new Response("{}", { status: 422 });
  globalThis.fetch = () => Promise.resolve(volta);
  try {
    assertEquals(await cotar(casa, "chave", pergunta), []);
    volta = new Response(`{"message":"Unauthenticated."}`, { status: 401 });
    assertEquals((await assertRejects(() => cotar(casa, "chave", pergunta), FreteError)).status, 401);
    volta = Response.json({ token_type: "Bearer", expires_in: 2592000, access_token: "a", refresh_token: "r" });
    assertEquals(await pedirChave(casa, {}), { acesso: "a", renovacao: "r", segundos: 2592000 });
    volta = Response.json({ access_token: "a" });
    await assertRejects(() => pedirChave(casa, {}), FreteError);
  } finally { globalThis.fetch = antes; }
});
