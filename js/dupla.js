// Dupla (irmão de selo) e padrinho: horário semanal, sala, agenda (.ics e Google) e os textos
// que explicam cada vínculo. Usado pelo portal e pela tela da conversa (sessao.html).
import { el } from "./sb.js";

export const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const OFFSET_MS = 3 * 3600 * 1000; // Brasília: UTC−3 (sem horário de verão)
const DURACAO_MIN = 20;

export const TEXTO_PADRINHO = "Quem te convidou. Acompanha seus primeiros passos no Grau I: uma conversa antes da sua primeira Porta de Prata, uma depois da sua primeira roda e uma antes do 2º selo. Não manda em você nem avalia seu trabalho.";
export const TEXTO_DUPLA = "Alguém do seu grau, sorteado a cada novo grau. Vocês conversam 20 minutos por semana, na terça ou no sábado às 21h (vocês escolhem o dia), sobre a leitura e a prática do mês. É compromisso entre iguais: ninguém avalia ninguém. Se não der certo, peça troca.";
export const REGRAS = [
  ["Sem autoridade", "Padrinho e dupla não mandam em você. São companhia de caminho."],
  ["Sem avaliação mútua", "Ninguém avalia ninguém: as monografias são lidas por outras pessoas, sorteadas."],
  ["Troca livre", "Pode pedir troca de dupla quando quiser, sem explicar o motivo."],
];
export const ROTEIRO = ["O que você leu?", "O que praticou?", "Onde travou?"];
export const PERGUNTA_PADRAO = "O que a leitura e a prática deste mês mudaram em você?";

/** "20:00" → "20h"; "19:30" → "19h30" */
export function horaCurta(hm) {
  if (!hm) return "";
  const [h, m] = hm.split(":");
  return `${Number(h)}h${m !== "00" ? m : ""}`;
}

/** "quarta, 20h" */
export function descreveHorario(d) {
  return d.weekday == null || !d.time_local ? null : `${DIAS[d.weekday]}, ${horaCurta(d.time_local)}`;
}

/**
 * Próxima conversa (a de hoje vale até 30 min depois do início).
 * Devolve { inicio: Date, fim: Date, ymd: "20261202", hm: "200000" } ou null.
 */
export function proximaConversa(d, agora = new Date()) {
  if (d.weekday == null || !d.time_local) return null;
  const [h, m] = d.time_local.split(":").map(Number);
  const sp = new Date(agora.getTime() - OFFSET_MS); // relógio de Brasília em campos UTC
  let dias = (d.weekday - sp.getUTCDay() + 7) % 7;
  let inicio = new Date(Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate() + dias, h, m) + OFFSET_MS);
  if (inicio.getTime() + 30 * 60000 < agora.getTime()) inicio = new Date(inicio.getTime() + 7 * 86400000);
  const local = new Date(inicio.getTime() - OFFSET_MS);
  const p = (n) => String(n).padStart(2, "0");
  return {
    inicio,
    fim: new Date(inicio.getTime() + DURACAO_MIN * 60000),
    ymd: `${local.getUTCFullYear()}${p(local.getUTCMonth() + 1)}${p(local.getUTCDate())}`,
    hm: `${p(local.getUTCHours())}${p(local.getUTCMinutes())}00`,
    hmFim: (() => { const f = new Date(local.getTime() + DURACAO_MIN * 60000); return `${p(f.getUTCHours())}${p(f.getUTCMinutes())}00`; })(),
  };
}

/** "Entrar" em destaque de 10 min antes até 30 min depois do início. */
export function salaAberta(prox, agora = new Date()) {
  if (!prox) return false;
  const t = agora.getTime();
  return t >= prox.inicio.getTime() - 10 * 60000 && t <= prox.inicio.getTime() + 30 * 60000;
}

/** "hoje", "amanhã" ou "qua., 2 de dez." */
export function quandoCurto(prox) {
  const f = (x) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(x);
  const hoje = f(new Date());
  const amanha = f(new Date(Date.now() + 86400000));
  const dia = f(prox.inicio);
  if (dia === hoje) return "hoje";
  if (dia === amanha) return "amanhã";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "numeric", month: "short" }).format(prox.inicio);
}

const SALAS = /^https:\/\/(meet\.google\.com|([a-z0-9-]+\.)*zoom\.us|([a-z0-9-]+\.)*whereby\.com|[a-z0-9-]+\.daily\.co)(\/[^\s<>"]*)?$/i;
export const salaValida = (url) => SALAS.test(url.trim());
export const nomeSala = (url) => {
  try {
    const h = new URL(url).hostname;
    if (h === "meet.google.com") return "Google Meet";
    if (h.endsWith("zoom.us")) return "Zoom";
    if (h.endsWith("whereby.com")) return "Whereby";
    if (h.endsWith("daily.co")) return "Daily";
  } catch { /* link inválido */ }
  return "sala";
};

function descricaoAgenda(pergunta, sala) {
  return [`Conversa semanal de ${DURACAO_MIN} minutos com a sua dupla da Ágora.`, "",
    `Pergunta do mês: ${pergunta}`, `Roteiro: ${ROTEIRO.join(" ")}`,
    sala ? `\nSala: ${sala}` : "", "\nPortal: https://novaagora.org/portal.html#dupla"].join("\n");
}

/** Link de modelo do Google Agenda, semanal, 20 minutos. */
export function linkGoogleAgenda(d, pergunta) {
  const prox = proximaConversa(d);
  if (!prox) return null;
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: "Conversa da dupla · Ágora",
    dates: `${prox.ymd}T${prox.hm}/${prox.ymd}T${prox.hmFim}`,
    ctz: "America/Sao_Paulo",
    recur: "RRULE:FREQ=WEEKLY",
    details: descricaoAgenda(pergunta, d.call_url),
  });
  if (d.call_url) q.set("location", d.call_url);
  return `https://calendar.google.com/calendar/render?${q}`;
}

const icsEscape = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** Quebra linhas longas do .ics em 75 octetos (aprox.), como pede a RFC 5545. */
const fold = (line) => line.length <= 74 ? line : line.match(/.{1,73}/g).join("\r\n ");

/** Baixa um .ics com a conversa semanal (RRULE semanal, fuso America/Sao_Paulo). */
export function baixarIcs(d, pergunta) {
  const prox = proximaConversa(d);
  if (!prox) return;
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const linhas = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Agora//Dupla//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE", "TZID:America/Sao_Paulo",
    "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:-0300", "TZOFFSETTO:-0300", "TZNAME:-03", "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:dupla-${d.group_id}@novaagora.org`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=America/Sao_Paulo:${prox.ymd}T${prox.hm}`,
    `DURATION:PT${DURACAO_MIN}M`,
    "RRULE:FREQ=WEEKLY",
    `SUMMARY:${icsEscape("Conversa da dupla · Ágora")}`,
    d.call_url ? `LOCATION:${icsEscape(d.call_url)}` : null,
    d.call_url ? `URL:${d.call_url}` : null,
    `DESCRIPTION:${icsEscape(descricaoAgenda(pergunta, d.call_url))}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT10M", `DESCRIPTION:${icsEscape("Conversa da dupla em 10 minutos")}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].filter(Boolean).map(fold).join("\r\n") + "\r\n";
  const url = URL.createObjectURL(new Blob([linhas], { type: "text/calendar;charset=utf-8" }));
  const a = el("a", { href: url, download: "conversa-da-dupla.ics", hidden: true });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}

/** Painel "Como funciona" do padrinho e da dupla. */
export function abrirComoFunciona() {
  const dlg = el("dialog", { class: "largo", "aria-labelledby": "t-como-vinculos" },
    el("div", { class: "dialogo como-vinculos" },
      el("h2", { id: "t-como-vinculos" }, "Padrinho e dupla"),
      el("div", {}, el("p", { class: "rotulo" }, "Padrinho ou madrinha"), el("p", {}, TEXTO_PADRINHO)),
      el("div", {}, el("p", { class: "rotulo" }, "Irmão de selo (dupla)"), el("p", {}, TEXTO_DUPLA)),
      el("div", {}, el("p", { class: "rotulo" }, "Três regras"),
        el("ol", { class: "regras" }, REGRAS.map(([t, x]) => el("li", {}, el("strong", {}, t), `. ${x}`)))),
      el("p", { class: "ajuda" }, "Ninguém vê o seu e-mail nem o seu WhatsApp: o contato é pela sala combinada ou pelo Discord."),
      el("div", { class: "dialogo-acoes" }, el("button", { type: "button", class: "btn", onclick: () => dlg.close() }, "Entendi"))));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
