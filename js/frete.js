// @ts-check
// O pacote de quem vende: do que a pessoa escolhe no formulário do anúncio às medidas que vão para o
// banco (mercado_pacote confere de novo). Só a conta, sem tela.

/** As caixas mais comuns, em centímetros. A pequena é a medida do Mini Envios dos Correios, o mais barato. @type {Record<string, [string, number[]]>} */
export const CAIXAS = {
  p: ["Pequeno, até 24 × 16 × 4 cm", [24, 16, 4]],
  m: ["Médio, até 33 × 20 × 12 cm", [33, 20, 12]],
  g: ["Grande, até 45 × 35 × 25 cm", [45, 35, 25]],
};

/** @param {any} pacote */
export const caixaDe = (pacote) => !pacote ? "" : Object.keys(CAIXAS).find((k) => CAIXAS[k][1].join() === [pacote.c, pacote.l, pacote.a].join()) ?? "outra";

/**
 * O pacote do anúncio, com o peso em gramas e os lados do maior para o menor. Abaixo do mínimo dos Correios vale o
 * mínimo: a embalagem não sai menor. Lança um erro com o que falta.
 * @param {{ tamanho?: string, peso?: any, m_c?: any, m_l?: any, m_a?: any }} x
 */
export function pacoteDe(x) {
  const peso = Math.round(Number(String(x.peso ?? "").replace(",", ".")) * 1000);
  if (!x.tamanho) throw new Error("Escolha o tamanho do pacote.");
  if (!(peso > 0)) throw new Error("Diga o peso do pacote, em quilos.");
  if (peso > 30000) throw new Error("Os Correios levam até 30 kg por pacote.");
  const lados = CAIXAS[x.tamanho]?.[1] ?? [x.m_c, x.m_l, x.m_a].map((v) => Math.ceil(Number(String(v ?? "").replace(",", ".")))).sort((a, b) => b - a);
  if (lados.some((v) => !(v > 0))) throw new Error("Diga as três medidas do pacote, em centímetros.");
  const [c, l, a] = [Math.max(13, lados[0]), Math.max(8, lados[1]), lados[2]];
  if (c > 100 || c + l + a > 200) throw new Error("Os Correios levam pacote de até 100 cm de lado, com os três lados somando até 200 cm.");
  return { peso: Math.max(10, peso), c, l, a };
}
