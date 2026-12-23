// A cena da passagem de grau (js/passagem.js): quem vê, a partir de quando, uma vez só, e o fim da cena.
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";

const { ESTREIA, palavras, passagem, passagemPendente, quadroDaPassagem, viradaDeHoje } = await import("../../../js/passagem.js");

const luas = [{ date: "2026-12-23" }, { date: "2027-01-22" }];
const em = (hora: string, resto = {}) => {
  const agora = Date.parse(`${hora}-03:00`);
  return passagemPendente({ nivel: 1, sub: 2, visto: null, hoje: hora.slice(0, 10), encontros: luas, agora, ...resto })?.chave ?? null;
};

Deno.test("passagem: só depois das 22h da noite de encontro", () => {
  assertEquals(em("2026-12-22T23:50:00"), null);
  assertEquals(em("2026-12-23T10:00:00"), null);
  assertEquals(em("2026-12-23T21:59:59"), null);
  assertEquals(em("2026-12-23T22:00:00"), "1.2");
  assertEquals(em("2026-12-23T22:00:00", { sub: 1 }), "1.1");
  assertEquals(em("2027-01-10T08:00:00"), "1.2"); // entrou dias depois: vê na primeira visita
  assertEquals(em("2027-01-22T15:00:00", { sub: 3 }), null);
  assertEquals(em("2027-01-22T22:01:00", { sub: 3 }), "1.3");
});

Deno.test("passagem: uma vez só, e nunca no Grau 0 ou na Oitava", () => {
  assertEquals(em("2026-12-23T22:30:00", { visto: "1.2" }), null);
  assertEquals(em("2026-12-23T22:30:00", { visto: "1.1" }), "1.2");
  assertEquals(em("2026-12-23T22:30:00", { nivel: 0, sub: null }), null);
  assertEquals(em("2026-12-23T22:30:00", { nivel: 8, sub: null }), null);
});

Deno.test("passagem: a virada de hoje só existe em noite de encontro", () => {
  assertEquals(viradaDeHoje("2026-12-23", luas, ESTREIA - 1), ESTREIA);
  assertEquals(viradaDeHoje("2026-12-23", luas, ESTREIA), null);
  assertEquals(viradaDeHoje("2026-12-24", luas, ESTREIA), null);
});

Deno.test("passagem: o sigilo começa de onde estava e termina um quarto mais cheio", () => {
  for (const p of [passagem(1, 1), passagem(1, 2)]) {
    const antes = quadroDaPassagem(0, p), fim = quadroDaPassagem(30, p);
    assertEquals(antes.cheio, p.de);
    assert(Math.abs(fim.cheio - p.para) < 1e-6);
    assertEquals(fim.cor.map((v: number) => Math.round(v * 100)), [100, 60, 22]);
    assert(fim.aneis.length <= 6 && Object.values(fim).flat().every(Number.isFinite));
  }
  assertEquals(quadroDaPassagem(0, passagem(1, 1)).aceso, 0); // ainda desativado
});

Deno.test("passagem: as palavras de cada caso", () => {
  const n = { grau: "Grau I", nomeGrau: "Mystes", nome: "Parádosis", sentido: "Transmissão" };
  assertEquals(palavras(passagem(1, 2), n), { titulo: "1.2 · Parádosis", linha: "Transmissão. O\u00a0subgrau\u00a01.1 está concluído.", botao: "Entrar no 1.2" });
  assertEquals(palavras(passagem(1, 1), { ...n, nome: "Katharmós", sentido: "Purificação" }).linha, "Grau I, Mystes. Subgrau\u00a01.1, Katharmós: purificação.");
});
