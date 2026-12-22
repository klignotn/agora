import { assertEquals } from "jsr:@std/assert@1.0.13";
import { arquivoPermitido, ehCodigo, ehUuid, limpaEndereco, limpaNome, limpaTexto } from "./entrada.ts";

Deno.test("código e id só no formato certo", () => {
  assertEquals(ehCodigo("a".repeat(64)), true);
  assertEquals(ehCodigo("a".repeat(63)), false);
  assertEquals(ehCodigo({ like: "%" }), false);
  assertEquals(ehUuid("a1000000-0000-4000-8000-0000000000aa"), true);
  assertEquals(ehUuid("a1000000-0000-4000-8000-0000000000aa' or 1=1"), false);
});

Deno.test("nome de arquivo não sai da pasta do pedido", () => {
  assertEquals(limpaNome("../../segredo.pdf"), "segredo.pdf");
  assertEquals(limpaNome("Mapa astral da Joana (versão final).PDF"), "Mapa-astral-da-Joana-versao-final.pdf");
  assertEquals(limpaNome(""), "arquivo");
  assertEquals(arquivoPermitido(limpaNome("a.html")), false);
  assertEquals(arquivoPermitido(limpaNome("áudio 1.m4a")), true);
  assertEquals(arquivoPermitido(limpaNome("PTT-20261222-WA0001.opus")), true);
});

Deno.test("texto e endereço", () => {
  assertEquals(limpaTexto("  Ana   Maria ", 5), "Ana M");
  assertEquals(limpaEndereco({ cep: "01001-000", rua: "Praça da Sé", numero: 10, uf: "sp", extra: "x" }), {
    cep: "01001000", rua: "Praça da Sé", numero: "10", complemento: "", bairro: "", cidade: "", uf: "SP",
  });
});
