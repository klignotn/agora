// @ts-check
// Os feriados nacionais, os pontos facultativos mais comuns e as duas vésperas de fim de ano. O painel
// de quem vende lembra os que caem num dia de atendimento (js/minha-banca.js e js/banca-formularios.js).

const DIA = 864e5;
/** @param {string} iso @param {number} n */
const somar = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10);

/** O domingo de Páscoa pelo calendário gregoriano (algoritmo de Meeus). @param {number} ano */
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 19 * l) / 433);
  const mes = Math.floor((h + l - 7 * m + 90) / 25), dia = (h + l - 7 * m + 33 * mes + 19) % 32;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** @param {number} ano @returns {[string, string][]} */
export function feriados(ano) {
  const p = pascoa(ano);
  return /** @type {[string, string][]} */ ([
    [`${ano}-01-01`, "Ano-Novo"], [somar(p, -48), "Carnaval"], [somar(p, -47), "Carnaval"], [somar(p, -2), "Sexta-feira Santa"], [`${ano}-04-21`, "Tiradentes"],
    [`${ano}-05-01`, "Dia do Trabalho"], [somar(p, 60), "Corpus Christi"], [`${ano}-09-07`, "Independência"], [`${ano}-10-12`, "Nossa Senhora Aparecida"], [`${ano}-11-02`, "Finados"],
    [`${ano}-11-15`, "Proclamação da República"], [`${ano}-11-20`, "Consciência Negra"], [`${ano}-12-24`, "Véspera de Natal"], [`${ano}-12-25`, "Natal"], [`${ano}-12-31`, "Véspera de Ano-Novo"],
  ]).sort((x, y) => x[0] < y[0] ? -1 : 1);
}

/**
 * Os feriados em que a banca aparece com horário livre para quem compra, nos 45 dias que a agenda mostra
 * (mercado_horarios). Ficam de fora os dias já bloqueados e aqueles em que a pessoa disse que vai atender.
 * @param {any} B o que minha_banca devolve
 * @param {string} hoje "2026-12-22", no horário de Brasília
 * @param {string[]} [vai] dias em que a pessoa já disse que atende
 * @returns {{dia: string, nome: string}[]}
 */
export function feriadosLivres(B, hoje, vai = []) {
  if (!B.anuncios.some((/** @type {any} */ a) => a.tipo === "hora" && a.status !== "encerrado" && !a.datas?.length)) return [];
  const fim = somar(hoje, 45), ano = Number(hoje.slice(0, 4));
  return [...feriados(ano), ...feriados(ano + 1)].filter(([d]) => d >= hoje && d <= fim && !vai.includes(d) && !(B.banca.pausada_ate >= d)
    && B.horarios.some((/** @type {any} */ x) => Number(x.dia) === new Date(`${d}T12:00:00Z`).getUTCDay()) && !B.bloqueios.some((/** @type {any} */ x) => x.de <= d && x.ate >= d)).map(([dia, nome]) => ({ dia, nome }));
}

/** Junta dias seguidos: 24 e 25 viram um bloqueio só. @param {string[]} dias @returns {[string, string][]} */
export function emBlocos(dias) {
  /** @type {[string, string][]} */
  const l = [];
  for (const d of [...dias].sort()) { const u = l.at(-1); if (u && somar(u[1], 1) === d) u[1] = d; else l.push([d, d]); }
  return l;
}
