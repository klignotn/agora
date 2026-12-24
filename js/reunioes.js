// @ts-check
// Reunião de quinta (21h, para todos os graus): o cartão do Início, com a pauta da semana, a roda das
// quintas (as suas presenças acesas), a entrada na sala e o lembrete; e o aviso, uma vez só, de que as
// duplas deram lugar à reunião. As pautas vêm de reunioes_de_quinta(); a equipe edita em Painel → Conteúdo.
import { assinarHref, authMessage, el, icon, openFile, sb, toast, todayBR } from "./sb.js";
import { DISCORD } from "./agenda.js";
import { MOCK } from "./ui.js";

/** @typedef {{ id: string, fechado: null | "grau" | "assinatura", url: string | null, pdf_path: string | null }} Texto */
/** @typedef {{ id: string, quando: string, titulo: string, resumo: string | null, leitura: string | null, perguntas: string[], link: string | null, estive: boolean, texto: Texto | null }} Reuniao */
/** @typedef {{ lembrete: boolean, desde: string | null, lista: Reuniao[] }} Reunioes */

const MIN = 60000, DIA = 86400000;
const dataBR = (/** @type {number} */ t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(t));
const formato = (/** @type {string} */ iso, /** @type {Intl.DateTimeFormatOptions} */ o) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", ...o }).format(new Date(iso));
const hora = (/** @type {string} */ iso) => formato(iso, { hour: "numeric", minute: "2-digit", hourCycle: "h23" }).replace(":", "h").replace(/h00$/, "h");
const diaMes = (/** @type {string} */ iso) => formato(iso, { day: "numeric", month: "long" });

/** @returns {Promise<Reunioes | null>} */
export async function carregarReunioes() {
  const { data, error } = await sb.rpc("reunioes_de_quinta");
  return error ? null : data ?? null;
}

/** A sala vale de meia hora antes até três horas depois do começo. */
export function salaAberta(/** @type {Reuniao} */ r, agora = Date.now()) {
  const t = Date.parse(r.quando);
  return agora >= t - 30 * MIN && agora < t + 180 * MIN;
}

/** A reunião da vez: a que está acontecendo ou a próxima. */
export function reuniaoAtual(/** @type {Reunioes | null} */ dados, agora = Date.now()) {
  return dados?.lista.find((r) => agora < Date.parse(r.quando) + 180 * MIN) ?? null;
}

/** A que já passou e ainda aceita presença (até o fim do dia seguinte), se a pessoa não marcou. */
function porMarcar(/** @type {Reunioes} */ dados, agora = Date.now()) {
  return dados.lista.find((r) => {
    const t = Date.parse(r.quando);
    return !r.estive && agora >= t + 180 * MIN && dataBR(agora) <= dataBR(t + DIA);
  }) ?? null;
}

/** "hoje", "amanhã" ou "em 5 dias" */
export function quandoReuniao(/** @type {Reuniao} */ r) {
  const n = Math.round((Date.parse(`${dataBR(Date.parse(r.quando))}T12:00:00-03:00`) - Date.parse(`${todayBR()}T12:00:00-03:00`)) / DIA);
  return n <= 0 ? "hoje" : n === 1 ? "amanhã" : `em ${n} dias`;
}

/** "quinta, 7 de janeiro, às 21h" */
export const dataReuniao = (/** @type {Reuniao} */ r) => `${formato(r.quando, { weekday: "long" }).replace("-feira", "")}, ${diaMes(r.quando)}, às ${hora(r.quando)}`;

/** Muda quando o cartão precisa ser redesenhado (a sala abriu, a noite acabou, a sexta terminou). */
export function momento(/** @type {Reunioes | null} */ dados, agora = Date.now()) {
  if (!dados) return "";
  const r = reuniaoAtual(dados, agora);
  return [r?.id, r && salaAberta(r, agora), porMarcar(dados, agora)?.id, dataBR(agora)].join("|");
}

// ---------- A roda ----------

/**
 * @param {{ tipo: "fui" | "faltei" | "vez" | "vira", titulo?: string }[]} pontos
 * @param {string} rotulo
 */
function roda(pontos, rotulo, classe = "roda-svg") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 200 200");
  svg.setAttribute("class", classe);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", rotulo);
  const novo = (/** @type {string} */ nome, /** @type {Record<string, string | number>} */ at) => {
    const n = document.createElementNS("http://www.w3.org/2000/svg", nome);
    for (const [k, v] of Object.entries(at)) n.setAttribute(k, String(v));
    return n;
  };
  svg.append(novo("circle", { cx: 100, cy: 100, r: 84, class: "roda-fio" }));
  pontos.forEach((p, i) => {
    const a = (i / pontos.length) * 2 * Math.PI - Math.PI / 2;
    const c = novo("circle", { cx: (100 + 84 * Math.cos(a)).toFixed(1), cy: (100 + 84 * Math.sin(a)).toFixed(1), r: p.tipo === "vez" ? 9 : 6, class: `roda-ponto roda-${p.tipo}`, style: `--i:${i}` });
    if (p.titulo) { const t = novo("title", {}); t.textContent = p.titulo; c.append(t); }
    svg.append(c);
  });
  return svg;
}

/** Doze quintas em volta da data: as que passaram (acesas quando a pessoa esteve lá), a da vez e as próximas. */
function rodaDasQuintas(/** @type {Reunioes} */ dados, /** @type {Reuniao} */ r) {
  const i = dados.lista.indexOf(r);
  const de = Math.max(0, Math.min(i - 5, dados.lista.length - 12));
  const doze = dados.lista.slice(de, de + 12);
  const fui = dados.lista.filter((x) => x.estive).length;
  return el("div", { class: "reuniao-roda" },
    roda(doze.map((x) => ({
      tipo: x.estive ? "fui" : x === r ? "vez" : Date.parse(x.quando) < Date.parse(r.quando) ? "faltei" : "vira",
      titulo: `${diaMes(x.quando)}: ${x.titulo}${x.estive ? " (você esteve)" : ""}`,
    })), fui ? `Você esteve em ${fui} ${fui === 1 ? "reunião" : "reuniões"}.` : "As próximas quintas."),
    el("p", { class: "reuniao-data" },
      el("span", { class: "reuniao-dia" }, formato(r.quando, { day: "numeric" })),
      el("span", { class: "reuniao-mes" }, formato(r.quando, { month: "long" })),
      el("span", { class: "reuniao-hora" }, `${formato(r.quando, { weekday: "long" }).replace("-feira", "")}, ${hora(r.quando)}`)));
}

// ---------- O cartão ----------

/** O lembrete das 20h, só para quem pede: liga e desliga. */
function botaoLembrete(/** @type {Reunioes} */ dados, /** @type {string} */ uid, aoMudar = () => {}) {
  const b = el("button", { type: "button", class: "btn btn-linha" });
  const pintar = () => {
    b.setAttribute("aria-pressed", String(dados.lembrete));
    b.replaceChildren(icon(dados.lembrete ? "check" : "pendente", "16"), dados.lembrete ? "Lembrete ligado" : "Me lembre às 20h");
    b.title = dados.lembrete ? "Toque para desligar" : "Um aviso às 20h, só nas quintas de reunião";
  };
  b.addEventListener("click", async () => {
    b.disabled = true;
    const { error } = await sb.from("profiles").update({ lembrete_reuniao: !dados.lembrete }).eq("id", uid);
    b.disabled = false;
    if (error) return toast(authMessage(error), "erro");
    dados.lembrete = !dados.lembrete;
    pintar();
    toast(dados.lembrete ? "Combinado: às 20h da quinta você recebe um aviso." : "Lembrete desligado.");
    aoMudar();
  });
  pintar();
  return b;
}

/** Onde ler o trecho da pauta: o texto, o convite para assinar ou o aviso de que abre mais adiante. */
function ondeLer(/** @type {Texto | null} */ t, /** @type {any} */ me) {
  if (!t) return null;
  if (t.fechado === "assinatura") return el("a", { class: "link link-ouro", href: assinarHref(me) }, icon("cadeado", "16"), "Assinar para ler");
  if (t.fechado === "grau") return el("span", { class: "ajuda" }, "O texto abre quando você chegar a esse subgrau.");
  if (t.pdf_path) return el("button", { type: "button", class: "link link-ouro", onclick: (/** @type {Event} */ e) => openFile(e, "textos", t.pdf_path) }, icon("ler", "16"), "Abrir o texto");
  return t.url ? el("a", { class: "link link-ouro", href: t.url, target: "_blank", rel: "noopener" }, "Abrir o texto", icon("seta-fora", "16")) : null;
}

/**
 * @param {{ me: any, dados: Reunioes | null, redesenhar: () => void }} ctx
 * @returns {HTMLElement | null}
 */
export function renderReuniao({ me, dados, redesenhar }) {
  const r = reuniaoAtual(dados);
  if (!dados || !r) return null;
  const aberta = salaAberta(r);
  const marcar = async (/** @type {Reuniao} */ qual) => {
    const { error } = await sb.rpc("marcar_presenca_reuniao");
    if (error) return toast(authMessage(error), "erro");
    qual.estive = true;
    toast("Presença registrada. Conta na assiduidade e no ranking.");
    redesenhar();
  };

  const acoes = aberta
    ? [el("a", { class: "btn", href: r.link || DISCORD, target: "_blank", rel: "noopener", onclick: () => { if (!r.estive) marcar(r); } }, "Entrar na reunião", icon("seta-fora", "16")),
      r.estive && el("span", { class: "tag tag-ok" }, icon("check", "16"), "Presença registrada")]
    : [botaoLembrete(dados, me.id),
      el("span", { class: "ajuda" }, `No Discord da Ágora. A entrada abre aqui às ${hora(new Date(Date.parse(r.quando) - 30 * MIN).toISOString())}.`)];

  const ontem = porMarcar(dados);
  const proximas = dados.lista.slice(dados.lista.indexOf(r) + 1);
  return el("section", { class: `reuniao${aberta ? " reuniao-agora" : ""}`, id: "reunioes", "aria-labelledby": "t-reuniao" },
    rodaDasQuintas(dados, r),
    el("div", { class: "reuniao-texto" },
      el("p", { class: "rotulo", "data-sem-termos": true }, aberta ? "Reunião de quinta, agora" : `Reunião de quinta, ${quandoReuniao(r)}`),
      el("h2", { id: "t-reuniao" }, r.titulo),
      r.resumo && el("p", { class: "reuniao-resumo" }, r.resumo),
      r.leitura && el("p", { class: "reuniao-leitura" }, el("strong", {}, "Para ler antes: "), `${r.leitura}. `, ondeLer(r.texto, me)),
      el("div", { class: "reuniao-acoes" }, ...acoes.filter(Boolean)),
      r.perguntas.length > 0 && el("details", { class: "reuniao-mais", open: matchMedia("(min-width: 800px)").matches || aberta },
        el("summary", {}, "Para conversar", icon("abrir", "16")),
        el("ul", { class: "reuniao-perguntas" }, r.perguntas.map((p) => el("li", {}, p))),
        el("p", { class: "ajuda" }, "Todos os graus juntos. Dá para vir sem ter lido, e só para ouvir."))),
    proximas.length > 0 && el("details", { class: "reuniao-mais reuniao-depois" },
      el("summary", {}, "Próximas quintas", icon("abrir", "16")),
      el("ol", { class: "reuniao-proximas" }, proximas.map((x) => el("li", {},
        el("time", { datetime: x.quando }, formato(x.quando, { day: "2-digit", month: "2-digit" })),
        el("span", {}, el("strong", {}, x.titulo), x.leitura && el("span", { class: "ajuda" }, x.leitura)))))),
    ontem && el("div", { class: "reuniao-ontem" },
      el("p", {}, `Você esteve em “${ontem.titulo}”?`),
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => marcar(ontem) }, icon("check", "16"), "Estive na reunião")));
}

// ---------- O aviso, uma vez ----------

const AVISO = "reuniao-de-quinta";
const chaveAviso = (/** @type {any} */ me) => `agora:aviso:${me.id}`;

/** Só para quem já tinha conta quando as duplas acabaram, e uma vez: fica neste aparelho e na conta. */
function deveAvisar(/** @type {any} */ me, /** @type {any} */ user, /** @type {Reunioes} */ dados) {
  if (MOCK) return new URLSearchParams(location.search).has("aviso");
  if (!dados.desde || Date.parse(me.created_at) >= Date.parse(dados.desde)) return false;
  let aqui = null;
  try { aqui = localStorage.getItem(chaveAviso(me)); } catch { /* sem armazenamento */ }
  return aqui !== AVISO && user?.user_metadata?.aviso !== AVISO;
}

/**
 * Avisa que as duplas deram lugar à reunião de quinta. Não aparece por cima de outra janela: nesse caso,
 * fica para a próxima visita.
 * @param {{ me: any, user: any, dados: Reunioes | null, antiga: { membros: any[] } | null, redesenhar: () => void }} ctx
 */
export function avisarMudanca({ me, user, dados, antiga, redesenhar }) {
  const r = reuniaoAtual(dados);
  if (!dados || !r || !deveAvisar(me, user, dados) || document.querySelector("dialog[open]")) return;
  const nomes = (antiga?.membros ?? []).map((m) => m.nickname || m.name.split(" ")[0]).join(" e ");
  const dlg = el("dialog", { class: "explica explica-jornada aviso-reuniao", "aria-labelledby": "t-aviso" },
    el("button", { type: "button", class: "explica-fechar", "aria-label": "Fechar", onclick: () => dlg.close() }, icon("fechar", "20")),
    roda(Array.from({ length: 12 }, () => ({ tipo: /** @type {const} */ ("fui") })), "Dois pontos viram uma roda de doze.", "roda-svg roda-nasce"),
    el("div", { class: "explica-corpo" },
      el("h2", { id: "t-aviso", tabindex: "-1" }, "As duplas viraram uma roda"),
      el("p", {}, `Agora a conversa é uma só, com todos os graus: toda quinta, às ${hora(r.quando)}, no Discord da Ágora, sobre uma leitura.`),
      el("p", { class: "aviso-pauta" }, el("span", {}, `${diaMes(r.quando)}, a ${dados.lista[0] === r ? "primeira" : "próxima"}`), el("strong", {}, r.titulo)),
      el("p", { class: "ajuda" }, "Cada presença conta na sua assiduidade e no ranking.",
        nomes ? ` A conversa com ${nomes} continua guardada em Conversa, só para ler.` : "")),
    el("div", { class: "explica-acoes" },
      botaoLembrete(dados, me.id, redesenhar),
      el("button", { type: "button", class: "btn", onclick: () => {
        dlg.close();
        document.getElementById("reunioes")?.scrollIntoView({ block: "center" });
      } }, "Ver a pauta")));
  dlg.addEventListener("close", () => dlg.remove(), { once: true });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg);
  dlg.showModal();
  document.getElementById("t-aviso")?.focus({ preventScroll: true });
  if (MOCK) return;
  try { localStorage.setItem(chaveAviso(me), AVISO); } catch { /* sem armazenamento: vale o da conta */ }
  sb.auth.updateUser({ data: { aviso: AVISO } }).then(() => {}, () => {});
}
