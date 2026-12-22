// Os feriados que o painel lembra a quem atende com hora marcada (js/feriados.js).
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";
import { emBlocos, feriados, feriadosLivres } from "../../../js/feriados.js";

const banca = (x: Record<string, unknown> = {}) => ({
  banca: { status: "no_ar", pausada_ate: null }, horarios: [{ dia: 5, inicio: "14:00", fim: "18:00" }], bloqueios: [],
  anuncios: [{ tipo: "hora", status: "no_ar", datas: [] }], ...x,
});

Deno.test("feriados que mudam com a Páscoa", () => {
  const f2027 = new Map(feriados(2027).map(([d, n]) => [n, d]));
  assertEquals(f2027.get("Sexta-feira Santa"), "2027-03-26");
  assertEquals(f2027.get("Corpus Christi"), "2027-05-27");
  assertEquals(feriados(2027).filter(([, n]) => n === "Carnaval").map(([d]) => d), ["2027-02-08", "2027-02-09"]);
  assertEquals(new Map(feriados(2030).map(([d, n]) => [n, d])).get("Sexta-feira Santa"), "2030-04-19");
});

Deno.test("só lembra o feriado em que a banca aparece livre", () => {
  // Em 2026, o Natal cai numa sexta; o Ano-Novo de 2027 também.
  const dias = (b: unknown) => feriadosLivres(b, "2026-12-22").map((x: { dia: string }) => x.dia);
  assertEquals(dias(banca()), ["2026-12-25", "2027-01-01"]);
  assertEquals(dias(banca({ bloqueios: [{ de: "2026-12-20", ate: "2026-12-28" }] })), ["2027-01-01"]);
  assertEquals(dias(banca({ horarios: [] })), []);
  assertEquals(dias(banca({ anuncios: [{ tipo: "produto", status: "no_ar", datas: [] }] })), []);
  assertEquals(dias(banca({ anuncios: [{ tipo: "hora", status: "no_ar", datas: ["2026-12-25T14:00:00Z"] }] })), []);
  assertEquals(dias(banca({ banca: { status: "no_ar", pausada_ate: "2027-01-01" } })), []);
  assertEquals(feriadosLivres(banca(), "2026-12-22", ["2026-12-25"]).map((x: { dia: string }) => x.dia), ["2027-01-01"]);
  assert(!dias(banca()).includes("2027-04-21"), "fora da janela de 45 dias que quem compra enxerga");
});

Deno.test("dias seguidos viram um bloqueio só", () => {
  assertEquals(emBlocos(["2026-12-31", "2026-12-24", "2027-01-01", "2026-12-25"]), [["2026-12-24", "2026-12-25"], ["2026-12-31", "2027-01-01"]]);
  assertEquals(emBlocos([]), []);
});
