// @ts-check
// A passagem de grau: quem vê a cena do sigilo, quando, com que palavras, e o que acontece em cada
// instante dela. Só contas e textos, sem tela (o desenho fica em portal-passagem.js).

/** A cena estreia na lua cheia de 23 de dezembro de 2026, às 22h de Brasília, depois do rito. */
export const ESTREIA = Date.parse("2026-12-23T22:00:00-03:00");
/** Em noite de encontro, o subgrau vira a esta hora (a mesma de subgrade_for(), no banco). */
export const VIRADA = "T22:00:00-03:00";

/** Hora da virada de hoje, se hoje é noite de encontro e ela ainda não chegou; senão, null.
 * @param {string} hoje AAAA-MM-DD em Brasília @param {{ date: string }[]} encontros @param {number} agora */
export function viradaDeHoje(hoje, encontros, agora) {
  const hora = Date.parse(hoje + VIRADA);
  return agora < hora && encontros.some((e) => e.date.slice(0, 10) === hoje) ? hora : null;
}

/**
 * A passagem que a pessoa ainda não viu, ou null. Vale para quem entrou no grau (x.1) e para quem mudou
 * de subgrau. Uma vez por passagem: `visto` é a última que ela viu ("1.2").
 * @param {{ nivel: number, sub: number | null, visto?: string | null, hoje: string, encontros: { date: string }[], agora: number }} p
 */
export function passagemPendente({ nivel, sub, visto, hoje, encontros, agora }) {
  if (!(nivel >= 1) || !sub || agora < ESTREIA || viradaDeHoje(hoje, encontros, agora)) return null;
  const p = passagem(nivel, sub);
  return p.chave === visto ? null : p;
}

/** @param {number} nivel @param {number} sub */
export const passagem = (nivel, sub) => ({ chave: `${nivel}.${sub}`, nivel, sub, entrada: sub === 1, de: (sub - 1) / 4, para: sub / 4 });

/** @typedef {ReturnType<typeof passagem>} Passagem */

/**
 * As palavras da cena, só com nomes que a escola já usa.
 * @param {Passagem} p @param {{ grau: string, nomeGrau: string, nome: string, sentido: string }} n
 */
export function palavras(p, n) {
  if (!p.entrada) return { titulo: `${p.chave} · ${n.nome}`, linha: `${n.sentido}. O\u00a0subgrau\u00a0${p.nivel}.${p.sub - 1} está concluído.`, botao: `Entrar no ${p.chave}` };
  return {
    titulo: p.nivel === 1 ? "O seu sigilo está ativo" : `${n.grau} · ${n.nomeGrau}`,
    linha: `${p.nivel === 1 ? `${n.grau}, ${n.nomeGrau}. ` : ""}Subgrau\u00a0${p.chave}, ${n.nome}: ${n.sentido.toLowerCase()}.`,
    botao: `Entrar no ${n.grau}`,
  };
}

// ---------- O tempo da cena, em segundos ----------

export const BATIDAS = [1.5, 2.75, 3.8, 4.65, 5.4];
export const ENCHE = [5.3, 7.5];
export const CLARAO = 7.6;
export const TITULO = 8.5;
const DESCANSO = 10.6, RITMO = 2.8; // depois do clarão, o sigilo respira até a pessoa entrar

/** @type {Record<string, number[]>} */
const COR = {
  chumbo: [.34, .36, .46], ouro: [1, .60, .22], brasa: [1, .1, .015],
  violeta: [.34, .05, 1], lua: [.05, .27, 1], prata: [.72, .85, 1],
};
/** @type {(a: number, b: number, x: number) => number} */
const passo = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Um golpe do coração: sobe de uma vez e se apaga. @param {number} x */
const golpe = (x) => (x < 0 ? 0 : Math.min(1, x / .06) * Math.exp(-x * 4.2));

/** As batidas até o instante T: as da subida, a do clarão e as do descanso. @param {number} T */
function batidas(T) {
  const todas = BATIDAS.map((b, i) => ({ b, f: .55 + i * .1 }));
  todas.push({ b: CLARAO, f: 1.5 });
  for (let b = Math.max(DESCANSO, DESCANSO + Math.floor((T - DESCANSO) / RITMO - 1) * RITMO); b <= T; b += RITMO) todas.push({ b, f: .38 });
  return todas.filter(({ b }) => b <= T);
}

/** O estado da cena em T segundos. @param {number} T @param {Passagem} p */
export function quadroDaPassagem(T, p) {
  const dadas = batidas(T);
  const pulso = dadas.reduce((s, { b, f }) => s + f * (golpe(T - b) + .35 * golpe(T - b - .22)), 0);
  /** @type {[number, number[]][]} */
  const cores = [[-1, p.entrada ? COR.chumbo : COR.ouro], [BATIDAS[0], COR.brasa], [BATIDAS[1], COR.violeta], [BATIDAS[2], COR.lua], [BATIDAS[3], COR.prata], [CLARAO - .1, COR.ouro]];
  const cor = [0, 1, 2].map((i) => cores.reduce((v, [quando, c]) => v + (c[i] - v) * passo(quando, quando + .5, T), cores[0][1][i]));
  const enche = passo(ENCHE[0], ENCHE[1], T), depois = Math.max(0, T - ENCHE[1]);
  const balanco = T > ENCHE[1] ? Math.sin(depois * 5) * Math.exp(-depois * 1.6) * .03 : 0;
  return {
    cor, pulso,
    aceso: p.entrada ? 1.15 * (passo(BATIDAS[0], BATIDAS[0] + .6, T) * .38 + passo(BATIDAS[1], BATIDAS[1] + .6, T) * .32 + passo(BATIDAS[2], BATIDAS[2] + .6, T) * .3) : 1.15,
    vida: .4 + .6 * passo(BATIDAS[0], BATIDAS[4], T),
    cheio: p.de + (p.para - p.de) * enche + balanco,
    agito: .12 + passo(ENCHE[0] - .3, ENCHE[0] + .5, T) * (1 - passo(CLARAO, CLARAO + 3, T)) * .88,
    clarao: T < CLARAO ? -1 : T - CLARAO,
    roda: .1 * passo(.6, 2.5, T) + .25 * passo(BATIDAS[2], ENCHE[1], T) + 1.05 * passo(CLARAO - .1, CLARAO + .25, T) - .75 * passo(CLARAO + .6, CLARAO + 4, T),
    abre: .8 + .12 * passo(0, CLARAO, T) + .3 * (T < CLARAO ? 0 : 1 - Math.exp(-(T - CLARAO) * 1.3)),
    puxa: passo(.4, 1.6, T) * (1 - passo(CLARAO - .5, CLARAO, T)) + .3 * passo(CLARAO + 2.5, CLARAO + 5, T),
    tamanho: .9 + .1 * passo(0, BATIDAS[4], T) + .05 * passo(ENCHE[0], CLARAO, T) - .05 * passo(CLARAO, CLARAO + 1.6, T) + pulso * .035,
    aneis: dadas.map(({ b }) => T - b).concat(T > CLARAO + .16 ? [T - CLARAO - .16] : []).filter((a) => a < 3).slice(-6),
  };
}
