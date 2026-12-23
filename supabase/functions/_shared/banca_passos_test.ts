// O que falta para a banca ir ao ar (js/banca-passos.js): cada passo tem de levar a algum lugar.
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";
import { abrindo, faltam, passosDaBanca } from "../../../js/banca-passos.js";

const anuncio = (x: Record<string, unknown> = {}) => ({
  id: "a1", titulo: "Leitura de três cartas", tipo: "mensagem", descricao: "x".repeat(80), inclui: ["Áudio"], fotos: [], datas: [], ...x,
});
const banca = (x: Record<string, unknown> = {}) => ({
  banca: { status: "rascunho", bio: "x".repeat(60) }, horarios: [], anuncios: [], dados: null, ...x,
});
const titulos = (B: unknown) => faltam(B).map((p) => p.botao);

Deno.test("banca recém-criada: todo passo que falta tem um botão e um endereço do painel", () => {
  const p = passosDaBanca(banca());
  assertEquals(p.length, 4);
  for (const x of p) {
    assert(x.botao.length > 3, x.titulo);
    assert(/^#(banca\/apresentacao|anuncio\/novo|agenda|dados)$/.test(x.link), x.link);
  }
  assertEquals(titulos(banca()), ["Criar anúncio", "Preencher"]);
});

Deno.test("anúncio começado e incompleto leva ao próprio anúncio", () => {
  const [p] = faltam(banca({ anuncios: [anuncio({ inclui: [] })] }));
  assertEquals([p.botao, p.link], ["Completar", "#anuncio/a1/itens"]);
  assertEquals(p.texto, "Liste o que a pessoa recebe.");
});

Deno.test("horário só é obrigatório para quem atende por vídeo com hora", () => {
  assertEquals(titulos(banca({ anuncios: [anuncio()] })), ["Preencher"]);
  assertEquals(titulos(banca({ anuncios: [anuncio({ tipo: "hora" })] })), ["Marcar horários", "Preencher"]);
  assertEquals(titulos(banca({ anuncios: [anuncio({ tipo: "hora" })], horarios: [{ dia: 1 }], dados: {} })), []);
});

Deno.test("só a banca em rascunho ou com ajuste mostra os passos", () => {
  assertEquals(["rascunho", "ajuste", "em_conferencia", "no_ar", "pausada", "suspensa"].filter((status) => abrindo({ banca: { status } })), ["rascunho", "ajuste"]);
});
