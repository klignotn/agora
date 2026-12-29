// Nenhuma chamada de verdade: o fetch é de mentira. A YouDraw não tem ambiente de testes.
import { assertEquals, assertRejects } from "jsr:@std/assert@1.0.13";
import { ativo, comFotos, corpoDoPedido, explicar, fotosDasCores, fotosDe, lerPedido, opcoesDeFrete, ordemDoTamanho, variantesDe, youdraw, YouDrawError } from "./youdraw.ts";
import { enviarPedidos } from "./youdraw-pedidos.ts";

// Os segredos também: os testes rodam sem acesso ao ambiente.
let segredos: Record<string, string> = {};
Deno.env.get = (nome) => segredos[nome];

type Chamada = { url: string; metodo: string; cab: Headers; corpo: unknown };
async function comRede<T>(responde: (c: Chamada) => Response, f: (l: Chamada[]) => Promise<T>): Promise<T> {
  const antes = globalThis.fetch, feitas: Chamada[] = [];
  segredos = { YOUDRAW_API_KEY: "chave-de-teste", ASAAS_API_KEY: "asaas-de-teste" };
  globalThis.fetch = ((url: string | URL | Request, i: RequestInit = {}) => {
    const c = { url: String(url), metodo: i.method ?? "GET", cab: new Headers(i.headers), corpo: i.body ? JSON.parse(String(i.body)) : undefined };
    feitas.push(c);
    return Promise.resolve(responde(c));
  }) as typeof fetch;
  try { return await f(feitas); } finally {
    globalThis.fetch = antes;
    segredos = {};
  }
}
const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

Deno.test("youdraw: a chave vai no cabeçalho, e o erro diz se vale tentar de novo", async () => {
  await comRede(() => resposta({ data: { id: 1 } }), async (l) => {
    await youdraw("POST", "/orders", { a: 1 }, "chave-1");
    assertEquals([l[0].url, l[0].metodo, l[0].cab.get("Authorization"), l[0].cab.get("Idempotency-Key")], ["https://api.youdraw.com.br/api/v1/orders", "POST", "Bearer chave-de-teste", "chave-1"]);
  });
  for (const [status, code, passa] of [[422, "validation_error", false], [409, "idempotency_conflict", false], [409, "idempotency_in_progress", true], [429, "rate_limited", true], [503, "", true], [401, "unauthenticated", false]] as const) {
    const e = await comRede(() => resposta({ error: { code, message: "x", details: { "customer.document": ["y"] } } }, status), () => assertRejects(() => youdraw("GET", "/account"), YouDrawError));
    assertEquals([e.status, e.passageiro, e.campos], [status, passa, ["customer.document"]], code);
  }
  assertEquals(explicar(new YouDrawError("CPF inválido", 422, "validation_error", ["customer.document"])), "CPF inválido (customer.document)");
  assertEquals(explicar(new YouDrawError("x", 401, "unauthenticated")).includes("YOUDRAW_API_KEY"), true);
});

const produto = {
  id: "981", status: "Ativo", images: ["https://img.example/frente.png", "https://img.example/costas.png"],
  variants: [
    { sku: "A", in_stock: true, color: { name: "Preta", hex: "#111111" }, size: "P", production_cost: { amount_cents: 4850 }, images: ["https://img.example/preta.png"] },
    { sku: "B", in_stock: false, color: { name: "Preta", hex: "preto" }, size: "M", production_cost: { amount_cents: 4850 }, images: ["https://img.example/preta.png"] },
    { sku: "C", in_stock: true, color: { name: "Crua", hex: "#EEE6D5" }, size: "P", production_cost: { amount_cents: 5100 }, images: ["https://img.example/crua.png"] },
    { sku: null, color: { name: "Azul" }, size: "P" }, { sku: "D", color: { name: "Rosa" }, size: "P" }, { sku: "D", color: { name: "Rosa" }, size: "M" },
  ],
};

Deno.test("youdraw: as variantes viram cor, tamanho e custo em reais; SKU vazio ou repetido fica de fora", () => {
  const l = variantesDe(produto);
  assertEquals(l.map((v) => [v.sku, v.cor, v.hex, v.tamanho, v.custo, v.tem]), [["A", "Preta", "#111111", "P", 48.5, true], ["C", "Crua", "#eee6d5", "P", 51, true], ["B", "Preta", null, "M", 48.5, false]]);
  const com = comFotos(l, { Preta: "banca/1.jpg" });
  assertEquals(com.map((v) => v.foto), ["banca/1.jpg", null, "banca/1.jpg"]);
  assertEquals(fotosDasCores(com), { Preta: "banca/1.jpg" });
  assertEquals(fotosDe(produto).map((f) => [f.url.split("/").pop(), f.cor]), [["preta.png", "Preta"], ["crua.png", "Crua"], ["frente.png", null], ["costas.png", null]]);
  assertEquals([ativo(produto), ativo({ status: "Inativo" }), variantesDe(null), fotosDe({ images: ["http://inseguro.example/x.png"] })], [true, false, [], []]);
});

Deno.test("youdraw: os tamanhos vão do menor para o maior, e cada cor leva a sua foto, mesmo passando de 6", () => {
  const ordem = (l: string) => l.split(" ").sort((a, b) => ordemDoTamanho(a) - ordemDoTamanho(b)).join(" ");
  assertEquals(ordem("G4 G3 P M G G6 G7 PP G5 GG G1 G2"), "PP P M G GG G1 G2 G3 G4 G5 G6 G7");
  assertEquals([ordem("G G3 XG G2 M P GG"), ordem("42 38 40"), ordem("Único M P")], ["P M G GG XG G2 G3", "38 40 42", "P M Único"]);
  const cores = Array.from({ length: 11 }, (_, i) => `Cor ${i}`), p = { images: ["https://img.example/costas.png"], variants: cores.map((name, i) => ({ sku: name, size: "M", color: { name }, images: [`https://img.example/${i}.png`] })) };
  assertEquals(fotosDe(p).map((x) => x.cor), cores);
});

Deno.test("youdraw: o frete vira opção com o prazo inteiro", () => {
  assertEquals(opcoesDeFrete({ amount_cents: 2290, delivery_days: 9, options: [
    { shipping_service: "standard", available: true, amount_cents: 2290, delivery_days: 9, delivery_days_from: "payment" },
    { shipping_service: "express", available: true, amount_cents: 3890, delivery_days: 3, delivery_days_from: "posting" }] }), [
    { id: 101, nome: "Padrão", empresa: "Transportadora", preco: 22.9, dias: 9, fim: 10 }, { id: 102, nome: "Expressa", empresa: "Correios", preco: 38.9, dias: 3 }]);
  assertEquals(opcoesDeFrete({ options: [{ shipping_service: "express", available: false, amount_cents: null, delivery_days: null }] }), []);
  assertEquals(opcoesDeFrete({ amount_cents: 0, delivery_days: 8 }).map((o) => [o.id, o.preco, o.fim]), [[101, 0, 9]]);
});

const pedido = { pedido: "p1", numero: 1042, total: 289.8, quantidade: 2, sku: "A", nome: "Joana Souza", expresso: false, cliente: "cus_9", chave: "chave-9", acao: "enviar",
  endereco: { cep: "30130010", rua: "Rua da Bahia", numero: "s/nº", complemento: "", bairro: "Centro", cidade: "Belo Horizonte", uf: "MG" } };

Deno.test("youdraw: o pedido leva o necessário, sem o e-mail nem o telefone de quem comprou", () => {
  const c = corpoDoPedido({ ...pedido, email: "joana@example.invalid", whatsapp: "31999990000" }, "529.982.247-25");
  assertEquals(c, { external_reference: "agora-1042", sale_total_cents: 28980, shipping_service: "standard", items: [{ sku: "A", quantity: 2, line_reference: "1" }],
    customer: { name: "Joana Souza", document: "52998224725", address: { postal_code: "30130010", street: "Rua da Bahia", number: "S/N", complement: null, neighborhood: "Centro", city: "Belo Horizonte", state: "MG" } } });
  assertEquals(JSON.stringify(c).includes("joana@"), false);
  assertEquals(corpoDoPedido({ ...pedido, expresso: true, endereco: { ...pedido.endereco, numero: "12 B" } }, "1").customer.address.number, "12 B");
});

Deno.test("youdraw: a situação e o rastreio deles em palavras nossas", () => {
  const de = (status: string, x = {}) => lerPedido({ id: 7, number: 5001, status, amounts: { total_cents: 11990 }, shipments: [], ...x });
  assertEquals(["pending_payment", "paid", "in_production", "shipped", "delivered", "canceled", "returned", "novidade"].map((s) => de(s).situacao), ["pagar", "producao", "producao", "enviado", "entregue", "cancelado", "erro", null]);
  assertEquals(de("shipped", { shipments: [{ tracking_code: "VELHO", status: "canceled" }, { tracking_code: "JD1", carrier: "Jadlog", tracking_url: "https://r.example/JD1", status: "in_transit" }] }),
    { id: "7", numero: "5001", situacao: "enviado", erro: null, custo: 119.9, transportadora: "Jadlog", rastreio: "JD1", link: "https://r.example/JD1" });
  assertEquals(de("shipped", { shipments: [{ tracking_code: "JD1", tracking_url: "javascript:alert(1)" }] }).link, null);
});

Deno.test("youdraw: a fila cria o pedido com o CPF do Asaas e registra o que deu errado", async () => {
  // deno-lint-ignore no-explicit-any
  const banco = (l: any[]) => ({ rpc: (nome: string, args: any) => { l.push([nome, args]); return Promise.resolve({ data: nome === "youdraw_reservar" ? [pedido] : null, error: null }); } }) as any;
  const asaas = (c: Chamada) => c.url.includes("/customers/cus_9") ? resposta({ cpfCnpj: "52998224725" }) : null;
  // deno-lint-ignore no-explicit-any
  const passos: any[] = [];
  await comRede((c) => asaas(c) ?? resposta({ data: { id: "yd_1", number: 5001, status: "pending_payment", amounts: { total_cents: 11990 } } }, 201), async (l) => {
    assertEquals(await enviarPedidos(banco(passos), "p1"), 1);
    // deno-lint-ignore no-explicit-any
    assertEquals([l[1].cab.get("Idempotency-Key"), (l[1].corpo as any).customer.document], ["chave-9", "52998224725"]);
  });
  assertEquals([passos[0], passos[1][0], passos[1][1].p.situacao, passos[1][1].p.custo], [["youdraw_reservar", { p_id: "p1" }], "youdraw_guardar", "pagar", 119.9]);
  const calado = console.error;
  console.error = () => {};
  try {
    for (const [status, final] of [[422, true], [503, false]] as const) {
      passos.length = 0;
      await comRede((c) => asaas(c) ?? resposta({ error: { code: "x", message: "Não deu" } }, status), () => enviarPedidos(banco(passos), "p1"));
      assertEquals([passos[1][0], passos[1][1].p_final], ["youdraw_falhou", final], String(status));
    }
  } finally { console.error = calado; }
  assertEquals(await enviarPedidos(banco(passos), "p1"), 0, "sem chave, nem pergunta ao banco");
});
