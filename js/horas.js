// Horas planetárias: nascer e pôr do sol, as 24 horas do dia planetário e os sete planetas.
// Usado em Magia na Prática (portal) e na página pública horas-planetarias.html.

export const PLANETAS = {
  lua:      { nome: "Lua",      simbolo: "☽", dia: "Segunda-feira", artigo: "da" },
  marte:    { nome: "Marte",    simbolo: "♂", dia: "Terça-feira",   artigo: "de" },
  mercurio: { nome: "Mercúrio", simbolo: "☿", dia: "Quarta-feira",  artigo: "de" },
  jupiter:  { nome: "Júpiter",  simbolo: "♃", dia: "Quinta-feira",  artigo: "de" },
  venus:    { nome: "Vênus",    simbolo: "♀", dia: "Sexta-feira",   artigo: "de" },
  saturno:  { nome: "Saturno",  simbolo: "♄", dia: "Sábado",        artigo: "de" },
  sol:      { nome: "Sol",      simbolo: "☉", dia: "Domingo",       artigo: "do" },
};

// Nascer e pôr do sol pelo algoritmo do SunCalc (precisão de um ou dois minutos).
const RAD = Math.PI / 180, J1970 = 2440588, J2000 = 2451545;
export const DIA_MS = 864e5;
export function solNasceEPoe(data, lat, lng) {
  const toDays = (d) => d.valueOf() / DIA_MS - 0.5 + J1970 - J2000;
  const fromJulian = (j) => new Date((j + 0.5 - J1970) * DIA_MS);
  const e = RAD * 23.4397, J0 = 0.0009, lw = RAD * -lng, phi = RAD * lat;
  const n = Math.round(toDays(data) - J0 - lw / (2 * Math.PI));
  const ds = J0 + lw / (2 * Math.PI) + n;
  const M = RAD * (357.5291 + 0.98560028 * ds);
  const L = M + RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + RAD * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(L) * Math.sin(e));
  const jNoon = J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const w = Math.acos((Math.sin(RAD * -0.833) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));
  const a = J0 + (w + lw) / (2 * Math.PI) + n;
  const jSet = J2000 + a + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  return { nasce: fromJulian(jNoon - (jSet - jNoon)), poe: fromJulian(jSet) };
}

export const CALDEIA = ["saturno", "jupiter", "marte", "sol", "venus", "mercurio", "lua"];
export const REGENTE_DO_DIA = ["sol", "lua", "marte", "mercurio", "jupiter", "venus", "saturno"]; // domingo a sábado

/** As 24 horas planetárias do dia que começa no nascer do sol de `data` (dia local). */
export function horasDoDia(data, lat, lng) {
  const meioDia = new Date(data.getFullYear(), data.getMonth(), data.getDate(), 12);
  const amanha = new Date(meioDia.getTime() + DIA_MS);
  const hoje = solNasceEPoe(meioDia, lat, lng);
  const depois = solNasceEPoe(amanha, lat, lng);
  const regente = REGENTE_DO_DIA[meioDia.getDay()];
  const ini = CALDEIA.indexOf(regente);
  const horas = [];
  const hDia = (hoje.poe - hoje.nasce) / 12, hNoite = (depois.nasce - hoje.poe) / 12;
  for (let i = 0; i < 24; i += 1) {
    const inicio = i < 12 ? new Date(hoje.nasce.getTime() + i * hDia) : new Date(hoje.poe.getTime() + (i - 12) * hNoite);
    const fim = i < 12 ? new Date(hoje.nasce.getTime() + (i + 1) * hDia) : new Date(hoje.poe.getTime() + (i - 11) * hNoite);
    horas.push({ n: i + 1, noite: i >= 12, planeta: CALDEIA[(ini + i) % 7], inicio, fim });
  }
  return { data: meioDia, regente, nasce: hoje.nasce, poe: hoje.poe, horas };
}

/**
 * O dia planetário que contém o instante `quando`. Antes do nascer do sol ainda vale o de ontem;
 * para uma cidade em outro fuso, o dia do aparelho pode estar um à frente ou atrás.
 */
export function diaPlanetario(quando, lat, lng) {
  for (const d of [0, -1, 1]) {
    const dia = horasDoDia(new Date(quando.getTime() + d * DIA_MS), lat, lng);
    if (quando >= dia.horas[0].inicio && quando < dia.horas[23].fim) return dia;
  }
  return horasDoDia(quando, lat, lng);
}

/** Onde o sol não nasce ou não se põe no dia (perto dos polos), não há horas planetárias. */
export const diaValido = (dia) => Number.isFinite(dia.nasce.getTime()) && Number.isFinite(dia.poe.getTime());

export const nomePlaneta = (p) => `${PLANETAS[p].simbolo} ${PLANETAS[p].nome}`;
export const horaDe = (h) => `Hora ${PLANETAS[h.planeta].artigo} ${nomePlaneta(h.planeta)}`;

/** Hora e minuto no fuso da cidade (sem fuso: o do aparelho). */
export const hm = (d, tz) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: tz || undefined });

/** As capitais do Brasil, com o fuso de cada uma (Lisboa para quem lê de Portugal). */
export const CIDADES = [
  ["aracaju", "Aracaju", -10.9472, -37.0731, "America/Maceio"],
  ["belem", "Belém", -1.4558, -48.4902, "America/Belem"],
  ["belo-horizonte", "Belo Horizonte", -19.9167, -43.9345, "America/Sao_Paulo"],
  ["boa-vista", "Boa Vista", 2.8235, -60.6758, "America/Boa_Vista"],
  ["brasilia", "Brasília", -15.7939, -47.8828, "America/Sao_Paulo"],
  ["campo-grande", "Campo Grande", -20.4697, -54.6201, "America/Campo_Grande"],
  ["cuiaba", "Cuiabá", -15.6014, -56.0979, "America/Cuiaba"],
  ["curitiba", "Curitiba", -25.4284, -49.2733, "America/Sao_Paulo"],
  ["florianopolis", "Florianópolis", -27.5954, -48.548, "America/Sao_Paulo"],
  ["fortaleza", "Fortaleza", -3.7319, -38.5267, "America/Fortaleza"],
  ["goiania", "Goiânia", -16.6869, -49.2648, "America/Sao_Paulo"],
  ["joao-pessoa", "João Pessoa", -7.1195, -34.845, "America/Fortaleza"],
  ["macapa", "Macapá", 0.0349, -51.0694, "America/Belem"],
  ["maceio", "Maceió", -9.6658, -35.735, "America/Maceio"],
  ["manaus", "Manaus", -3.119, -60.0217, "America/Manaus"],
  ["natal", "Natal", -5.7945, -35.211, "America/Fortaleza"],
  ["palmas", "Palmas", -10.2491, -48.3243, "America/Araguaina"],
  ["porto-alegre", "Porto Alegre", -30.0346, -51.2177, "America/Sao_Paulo"],
  ["porto-velho", "Porto Velho", -8.7612, -63.9004, "America/Porto_Velho"],
  ["recife", "Recife", -8.0476, -34.877, "America/Recife"],
  ["rio-branco", "Rio Branco", -9.9754, -67.8249, "America/Rio_Branco"],
  ["rio-de-janeiro", "Rio de Janeiro", -22.9068, -43.1729, "America/Sao_Paulo"],
  ["salvador", "Salvador", -12.9777, -38.5016, "America/Bahia"],
  ["sao-luis", "São Luís", -2.5307, -44.3068, "America/Fortaleza"],
  ["sao-paulo", "São Paulo", -23.5505, -46.6333, "America/Sao_Paulo"],
  ["teresina", "Teresina", -5.092, -42.8038, "America/Fortaleza"],
  ["vitoria", "Vitória", -20.3155, -40.3128, "America/Sao_Paulo"],
  ["lisboa", "Lisboa", 38.7223, -9.1393, "Europe/Lisbon"],
].map(([id, nome, lat, lng, tz]) => ({ id, nome, lat, lng, tz }));
