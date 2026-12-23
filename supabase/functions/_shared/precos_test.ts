// Os preços escritos fora do servidor têm de bater com PLANS (util.ts), que é de onde a cobrança
// sai. assinar.html busca os valores em GET /checkout, mas os textos fixos (SEO, chamadas, o email
// da jornada, os valores de reserva da página) ficam no HTML, no JS e no SQL. Se um preço mudar em
// util.ts, este teste aponta cada texto que ficou para trás.
//
// Precisa ler arquivos: deno test --allow-read supabase/functions
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";
import { FORA_DE_VENDA, PLANS, planosPublicos } from "./util.ts";

const raiz = new URL("../../../", import.meta.url);
const ler = (caminho: string) => Deno.readTextFileSync(new URL(caminho, raiz));

/** Como o site escreve um valor: "R$ 29,90", "R$ 299". */
function brl(v: number): string {
  const casas = Number.isInteger(v) ? 0 : 2;
  return `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}`;
}

// Valores que podem aparecer: o de cada plano, cada plano anual dividido por 12 e o "R$ 0" do plano livre.
const permitidos = new Set([
  ...Object.values(PLANS).map((p) => brl(p.price)),
  ...Object.values(PLANS).filter((p) => p.months === 12).map((p) => brl(Math.round((p.price / 12) * 100) / 100)),
  "R$ 0",
]);
const permitidosLd = new Set(Object.values(PLANS).map((p) => p.price.toFixed(2)));

// No Mercado o preço é de quem vende: o que se confere ali é a comissão e os limites, no último teste.
const doMercado = ["regras-do-mercado.html", "termos-do-vendedor.html", "js/banca-formularios.js", "js/mercado-vistas.js", "js/minha-banca.js", "js/painel-mercado.js"];

function arquivosComPreco(): string[] {
  const html = [...Deno.readDirSync(raiz)].filter((e) => e.isFile && e.name.endsWith(".html")).map((e) => e.name);
  const js = [...Deno.readDirSync(new URL("js/", raiz))].filter((e) => e.name.endsWith(".js")).map((e) => `js/${e.name}`);
  // Do email da jornada vale a última migration que redefine enviar_jornada().
  const migrations = [...Deno.readDirSync(new URL("supabase/migrations/", raiz))].map((e) => e.name).sort()
    .filter((n) => /function (public\.)?enviar_jornada\(/.test(ler(`supabase/migrations/${n}`)));
  assert(migrations.length > 0, "nenhuma migration define enviar_jornada()");
  return [...html, ...js].filter((a) => !doMercado.includes(a)).concat("config.js", `supabase/migrations/${migrations.at(-1)}`);
}

Deno.test("planosPublicos: todos os planos, com o preço de PLANS", () => {
  const publicos = planosPublicos();
  assertEquals(Object.keys(publicos).sort(), Object.keys(PLANS).sort());
  for (const [nome, p] of Object.entries(PLANS)) {
    assertEquals(publicos[nome as keyof typeof PLANS], { preco: p.price, meses: p.months });
  }
});

Deno.test("preços escritos no site, no config.js e no email da jornada batem com PLANS", () => {
  const errados: string[] = [];
  for (const arquivo of arquivosComPreco()) {
    const texto = ler(arquivo);
    for (const m of texto.matchAll(/R\$\s?(\d[\d.]*(?:,\d{2})?)/g)) {
      const valor = `R$ ${m[1]}`;
      if (!permitidos.has(valor)) errados.push(`${arquivo}: ${valor}`);
    }
    for (const m of texto.matchAll(/"price":\s*"([\d.]+)"/g)) {
      if (!permitidosLd.has(m[1])) errados.push(`${arquivo}: "price": "${m[1]}"`);
    }
  }
  assertEquals(errados, [], `Preços que não existem em PLANS (atualize o texto ou util.ts):\n${errados.join("\n")}`);
});

Deno.test("assinar.html: o valor de reserva de cada plano é o de PLANS", () => {
  const html = ler("assinar.html");
  for (const [nome, p] of Object.entries(PLANS)) {
    if (FORA_DE_VENDA.includes(nome as keyof typeof PLANS)) {
      assert(!html.includes(`value="${nome}"`), `assinar.html ainda oferece o plano ${nome}, que saiu de venda`);
      continue;
    }
    const input = html.match(new RegExp(`<input[^>]*name="plan"[^>]*value="${nome}"[^>]*>`))?.[0];
    assert(input, `assinar.html não tem a opção do plano ${nome}`);
    assertEquals(input.match(/data-preco="([\d.]+)"/)?.[1], p.price.toFixed(2), `data-preco do plano ${nome}`);
  }
});

Deno.test("presentes: o preço sai de PLANS (meses do mensal ou um ano do anual)", async () => {
  const { precoPresente } = await import("../checkout/avulso.ts");
  assertEquals(precoPresente("mensal-1"), PLANS.mensal.price);
  assertEquals(precoPresente("mensal-3"), Math.round(PLANS.mensal.price * 3 * 100) / 100);
  assertEquals(precoPresente("anual-12"), PLANS.anual.price);
  assertEquals(precoPresente("anual-3"), null);
});

Deno.test("Mercado: a comissão e os limites de preço escritos no site são os do banco", () => {
  const sql = ler("supabase/migrations/20261223000000_mercado.sql");
  const comissao = Number(sql.match(/function mercado_comissao\(\)[^$]*\$\$ select ([\d.]+) \$\$/)?.[1]);
  const [, min, max] = sql.match(/preco [^\n]*between (\d+) and (\d+)/) ?? [];
  assertEquals(comissao, 0.2);
  const regras = ler("regras-do-mercado.html"), abrir = ler("js/banca-formularios.js");
  assert(regras.includes(`comissão da Ágora é de ${comissao * 100}%`), "regras-do-mercado.html: comissão");
  assert(regras.includes(`${brl(Number(min))} a ${brl(Number(max))}`), "regras-do-mercado.html: limites de preço");
  const termos = ler("termos-do-vendedor.html");
  assert(termos.includes(`comissão da Ágora é de ${comissao * 100}%`), "termos-do-vendedor.html: comissão");
  assert(termos.includes(`${brl(Number(min))} e ${brl(Number(max))}`), "termos-do-vendedor.html: limites de preço");
  assert(abrir.includes(`["Comissão", "${comissao * 100}% por venda`), "js/banca-formularios.js: comissão na sanfona");
  assert(abrir.includes(`Comissão de ${comissao * 100}% por venda`), "js/banca-formularios.js: comissão no aceite");
  assert(abrir.includes(`De ${brl(Number(min))} a ${brl(Number(max))}`), "js/banca-formularios.js: limites de preço");
});

Deno.test("Mercado: a versão dos termos do vendedor é a mesma na página, no formulário e no banco", () => {
  const banco = ler("supabase/migrations/20261223000000_mercado.sql").match(/function mercado_termos_versao\(\)[^$]*\$\$ select '([\d-]+)' \$\$/)?.[1] ?? "";
  assertEquals(ler("js/banca-formularios.js").match(/VERSAO_TERMOS = "([\d-]+)"/)?.[1], banco);
  const porExtenso = new Date(`${banco}T12:00:00Z`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  assert(ler("termos-do-vendedor.html").includes(`Versão de ${porExtenso}`), `termos-do-vendedor.html não diz "Versão de ${porExtenso}"`);
});
