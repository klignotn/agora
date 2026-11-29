// Vela da egrégora e calendário de presença (perfil, Grau I em diante).
// A vela mostra os últimos 14 dias: no horário = 1 ponto, em outro horário = 0,5, sem presença = 0.
import { el, icon } from "./sb.js";
import { GRAUS } from "./ui.js";

export const LICAO = "A primeira lição do Grau I é a constância. Escolha um horário fixo e volte a ele todos os dias. A vela mostra os seus últimos 14 dias: derrete quando você se ausenta e se refaz quando você volta.";

const NS = "http://www.w3.org/2000/svg";
const hojeISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const somaDias = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const horaBR = (iso) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Números da constância a partir das presenças ({date, at, no_horario}). */
export function contas(presencas) {
  const mapa = new Map(presencas.map((p) => [p.date, p]));
  const hoje = hojeISO();
  const ultimos = Array.from({ length: 14 }, (_, i) => somaDias(hoje, -13 + i));
  const pontos = ultimos.reduce((s, d) => s + (mapa.has(d) ? (mapa.get(d).no_horario ? 1 : .5) : 0), 0);
  const perdidos = ultimos.filter((d) => !mapa.has(d) && d !== hoje).length;
  // Seguidos: conta de hoje (ou de ontem, se hoje ainda não houve) para trás.
  let dia = mapa.has(hoje) ? hoje : somaDias(hoje, -1);
  let seguidos = 0;
  while (mapa.has(dia)) { seguidos += 1; dia = somaDias(dia, -1); }
  const mes = hoje.slice(0, 7);
  const doMes = presencas.filter((p) => p.date.startsWith(mes));
  return {
    mapa, pontos, perdidos, seguidos, hojeAceso: mapa.has(hoje), hojeNoHorario: Boolean(mapa.get(hoje)?.no_horario),
    altura: Math.max(.12, pontos / 14), noMes: doMes.length, diasDoMes: Number(hoje.slice(8, 10)),
    noHorarioMes: doMes.filter((p) => p.no_horario).length,
  };
}

/** A vela em SVG: altura da cera, pingos dos dias perdidos e a chama (sempre acesa com o sigilo ativo). */
function velaSvg(c) {
  const W = 120, BASE = 210, MAX = 150;
  const h = Math.round(MAX * c.altura);
  const topo = BASE - h;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} 230`);
  svg.setAttribute("class", "vela-svg");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Vela: ${Math.round(c.altura * 100)}% de altura, ${c.pontos.toString().replace(".", ",")} de 14 pontos nos últimos 14 dias`);
  const pingos = Array.from({ length: c.perdidos }, (_, i) => {
    const lado = i % 2 ? 1 : -1;
    const x = 60 + lado * (22 - (i % 3) * 2);
    const comp = 10 + ((i * 7) % 18);
    return `<path class="pingo" d="M${x} ${topo + 4} q ${lado * 2} ${comp / 2} 0 ${comp} q ${-lado * 3} 2 ${-lado * 1} -2 z"/>`;
  }).join("");
  svg.innerHTML = `
    <defs>
      <linearGradient id="cera" x1="0" x2="1"><stop offset="0" stop-color="#CFC6B2"/><stop offset=".45" stop-color="#EDE7D9"/><stop offset="1" stop-color="#B9AF99"/></linearGradient>
      <radialGradient id="halo"><stop offset="0" stop-color="#E8C779" stop-opacity=".45"/><stop offset="1" stop-color="#E8C779" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="60" cy="${BASE + 6}" rx="44" ry="7" fill="rgba(201,164,90,.35)"/>
    <rect class="cera" x="36" y="${BASE - 18}" width="48" height="18" rx="3" fill="url(#cera)" data-y="${topo}" data-h="${h}"/>
    <g class="pingos" fill="#E4DCCB">${pingos}</g>
    <g class="chama-grupo" style="transform: translateY(${BASE - 18 - 4}px)" data-y="${topo - 4}">
      <circle cx="60" cy="-26" r="34" fill="url(#halo)" class="halo"/>
      <line x1="60" y1="0" x2="60" y2="-9" stroke="#2A2B33" stroke-width="2" stroke-linecap="round"/>
      <path class="chama ${c.hojeAceso ? "chama-forte" : "chama-fraca"}" d="M60 -48 C 70 -34, 72 -20, 60 -8 C 48 -20, 50 -34, 60 -48 Z"/>
      <path class="chama-miolo" d="M60 -30 C 64 -24, 64 -16, 60 -11 C 56 -16, 56 -24, 60 -30 Z" fill="#FFF6DA"/>
    </g>`;
  // Sobe até a altura real (transição de 800 ms no CSS; sem movimento se o sistema pedir).
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const cera = svg.querySelector(".cera");
    cera.setAttribute("y", cera.dataset.y);
    cera.setAttribute("height", cera.dataset.h);
    cera.style.y = `${cera.dataset.y}px`;
    cera.style.height = `${cera.dataset.h}px`;
    svg.querySelector(".chama-grupo").style.transform = `translateY(${svg.querySelector(".chama-grupo").dataset.y}px)`;
    svg.querySelector(".pingos").classList.add("visiveis");
  }));
  return svg;
}

/** Grau 0: a vela ainda apagada, dizendo quando ela acende e o que vai mostrar. */
export function renderVelaApagada() {
  const svg = velaSvg({ altura: 1, perdidos: 0, pontos: 0, hojeAceso: false });
  svg.classList.add("vela-apagada");
  svg.setAttribute("aria-label", "Vela apagada: ela acende no Grau I");
  return el("div", { class: "constancia constancia-trancada" },
    el("figure", { class: "vela" }, svg,
      el("figcaption", {},
        el("p", { class: "vela-numeros" }, "A vela acende no Grau I"),
        el("p", { class: "vela-frase" }, "Depois do rito da Porta de Prata."),
        el("a", { class: "link link-ouro", href: "portal.html#requisitos" }, "Ver o caminho até o Grau I", icon("seta", "16")))),
    el("div", {},
      el("p", {}, "A primeira lição do Grau I é a constância. Você escolhe um horário fixo e volta a ele todos os dias."),
      el("p", { class: "secundario" }, "Perto desse horário, o portal mostra “Acender a vela”. Aqui ficam a vela dos últimos 14 dias, que derrete quando você se ausenta e se refaz quando você volta, e o calendário do mês.")));
}

const FRASE = (a) => (a >= .7 ? "A chama está firme." : a >= .4 ? "A vela pede constância." : "Volte ao seu horário: a vela se refaz a cada dia.");

/** Bloco completo: vela + números + calendário do mês (com navegação). */
export function renderConstancia({ presencas, meetings, me }) {
  const c = contas(presencas);
  const licao = el("p", { class: "vela-licao", id: "vela-licao", hidden: true }, LICAO);
  const vela = el("figure", { class: "vela", title: LICAO },
    velaSvg(c),
    el("figcaption", {},
      el("p", { class: "vela-numeros" }, `${c.seguidos} ${c.seguidos === 1 ? "dia seguido" : "dias seguidos"} · ${c.noMes} de ${c.diasDoMes} neste mês · ${c.noHorarioMes} no seu horário`),
      el("p", { class: "vela-frase" }, FRASE(c.altura)),
      el("button", { type: "button", class: "link link-ouro", "aria-expanded": "false", "aria-controls": "vela-licao",
        onclick: (e) => { licao.hidden = !licao.hidden; e.currentTarget.setAttribute("aria-expanded", String(!licao.hidden)); } }, "A lição da vela"),
      licao));
  return el("div", { class: "constancia" }, vela, calendario({ mapa: c.mapa, meetings, me }));
}

/** Calendário do mês: ponto dourado (no horário), anel (outro horário), vazio; luas cheias e selos. */
function calendario({ mapa, meetings, me }) {
  const box = el("div", { class: "calendario-presenca" });
  const hoje = hojeISO();
  let mes = hoje.slice(0, 7);
  const info = el("p", { class: "cal-info", "aria-live": "polite" }, "Toque num dia para ver a hora em que você acendeu.");
  const proxPlaneta = GRAUS[Math.min(8, Math.max(1, me.grade_level + 1))].icone;
  const eventos = new Map((meetings ?? []).map((m) => [m.date, m.name]));

  const desenha = () => {
    const [y, m] = mes.split("-").map(Number);
    const primeiro = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const dias = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const titulo = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 15))).replace(/^./, (c) => c.toUpperCase());
    const grade = el("div", { class: "cal-grade", role: "group", "aria-label": `Presença em ${titulo}` },
      ["D", "S", "T", "Q", "Q", "S", "S"].map((d) => el("span", { class: "cal-semana", "aria-hidden": "true" }, d)),
      Array.from({ length: primeiro }, () => el("span", { class: "cal-vazio", "aria-hidden": "true" })),
      Array.from({ length: dias }, (_, i) => {
        const iso = `${mes}-${String(i + 1).padStart(2, "0")}`;
        const p = mapa.get(iso);
        const ev = eventos.get(iso);
        const estado = p ? (p.no_horario ? "no-horario" : "outro-horario") : iso <= hoje ? "sem" : "futuro";
        const rotulo = `${i + 1} de ${titulo}: ${p ? `acendeu às ${horaBR(p.at)}${p.no_horario ? ", no horário" : ", fora do horário"}` : iso <= hoje ? "sem presença" : "ainda não chegou"}${ev ? ` · ${ev}` : ""}`;
        return el("button", {
          type: "button", class: `cal-dia ${estado}${iso === hoje ? " hoje" : ""}`, "aria-label": rotulo,
          onclick: () => { info.textContent = rotulo.charAt(0).toUpperCase() + rotulo.slice(1); },
        },
        el("span", { class: "cal-num" }, String(i + 1)),
        el("span", { class: "cal-marca", "aria-hidden": "true" }),
        ev && (/porta de prata/i.test(ev) ? el("span", { class: "cal-lua", "aria-hidden": "true" }, "☾")
          : /selo|oitava/i.test(ev) ? el("span", { class: "cal-selo", "aria-hidden": "true" }, icon(proxPlaneta, "16")) : null));
      }));
    box.replaceChildren(
      el("div", { class: "cal-topo" },
        el("button", { type: "button", class: "link", "aria-label": "Mês anterior", onclick: () => { mes = somaDias(`${mes}-01`, -1).slice(0, 7); desenha(); } }, "‹"),
        el("p", { class: "cal-titulo" }, titulo),
        el("button", { type: "button", class: "link", "aria-label": "Próximo mês", disabled: mes >= hoje.slice(0, 7),
          onclick: () => { mes = somaDias(`${mes}-28`, 7).slice(0, 7); desenha(); } }, "›")),
      grade,
      el("ul", { class: "cal-legenda" },
        el("li", {}, el("span", { class: "cal-marca no-horario" }), "no horário"),
        el("li", {}, el("span", { class: "cal-marca outro-horario" }), "outro horário"),
        el("li", {}, "☾ lua cheia"),
        el("li", {}, icon(proxPlaneta, "16"), " selo")),
      info);
  };
  desenha();
  return box;
}
