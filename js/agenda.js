// Calendário público: descrição de cada encontro e busca das próximas datas (sem login).

/** Hora padrão dos encontros. */
export const HORA = "21h";

/** O que acontece em cada encontro, em uma frase. */
export function describeMeeting(name = "") {
  if (/porta de prata/i.test(name)) return "Lua cheia: acolhida de novos participantes e início do módulo do mês.";
  if (/selo|oitava/i.test(name)) return "Passagem de grau: quem cumpriu o que o grau pede sobe ao seguinte.";
  if (/roda/i.test(name)) return "Roda de conversa sobre as leituras do mês.";
  return "Encontro da escola.";
}

/** Próximos encontros da tabela pública "meetings" (data a partir de hoje, em Brasília). */
export async function fetchMeetings(limit = 4) {
  const cfg = window.AGORA_CONFIG ?? {};
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const url = `${cfg.supabaseUrl}/rest/v1/meetings?select=date,name&date=gte.${today}&order=date&limit=${limit}`;
  const res = await fetch(url, { headers: { apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${cfg.supabaseAnonKey}` } });
  if (!res.ok) throw new Error(`Calendário indisponível (${res.status}).`);
  return res.json();
}

/** Onde a Ágora combina a roda do mês e avisa as datas que ainda não estão marcadas. */
export const DISCORD = "https://discord.com/invite/agoraobscur";

/** "qua., 23 de dezembro" */
export function longDate(iso) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "numeric", month: "long" })
    .format(new Date(`${iso}T12:00:00-03:00`));
}

/** "2026-12-23" → { dia: "23", mes: "dez", semana: "quarta-feira", curta: "23/12" } */
export function dateParts(iso) {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00-03:00`);
  const f = (o) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", ...o }).format(d);
  return {
    dia: f({ day: "2-digit" }),
    mes: f({ month: "short" }).replace(".", ""),
    ano: f({ year: "numeric" }),
    semana: f({ weekday: "long" }),
    curta: f({ day: "2-digit", month: "2-digit" }),
  };
}

// ---------- Adicionar um encontro à agenda (página inicial e página de começar) ----------

const ENTRADA = "https://novaagora.org/portal.html";
const carimbo = (x) => x.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");

/** 21h às 22h30 em Brasília (UTC−3, sem horário de verão), em UTC. */
function intervaloUtc(data) {
  const [a, m, d] = data.slice(0, 10).split("-").map(Number);
  const ini = new Date(Date.UTC(a, m - 1, d, 24, 0)); // 21h em Brasília = 0h UTC do dia seguinte
  return [carimbo(ini), carimbo(new Date(ini.getTime() + 90 * 60e3))];
}

const detalhes = (m) => `${describeMeeting(m.name)}\nA sala abre no portal: ${ENTRADA}`;

export function linkGoogleEncontro(m) {
  const [ini, fim] = intervaloUtc(m.date);
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE", text: `${m.name} · Ágora`, dates: `${ini}/${fim}`, details: detalhes(m),
  })}`;
}

/** Linhas de .ics com no máximo 75 bytes (RFC 5545), dobradas com espaço. */
function dobrar(linha) {
  const enc = new TextEncoder();
  const partes = [];
  let atual = "";
  for (const c of linha) {
    if (enc.encode(atual + c).length > (partes.length ? 74 : 75)) { partes.push(atual); atual = ""; }
    atual += c;
  }
  return [...partes, atual].join("\r\n ");
}

/** Texto de um campo do .ics (RFC 5545): barra, ponto e vírgula, vírgula e quebra de linha escapados. */
export const icsEscape = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

export function baixarIcsEncontro(m) {
  const [ini, fim] = intervaloUtc(m.date);
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Agora//Encontros//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:encontro-${m.date.slice(0, 10)}@novaagora.org`, `DTSTAMP:${carimbo(new Date())}`,
    `DTSTART:${ini}`, `DTEND:${fim}`, `SUMMARY:${icsEscape(`${m.name} · Ágora`)}`, `DESCRIPTION:${icsEscape(detalhes(m))}`, `URL:${ENTRADA}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Encontro da Ágora em 1 hora", "TRIGGER:-PT1H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].map(dobrar).join("\r\n");
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" })),
    download: `agora-${m.date.slice(0, 10)}.ics`,
  });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** "Próximo encontro: Porta de Prata, quarta-feira, 23 de dezembro, às 21h", com os botões de agenda. */
export function proximoEncontro(caixa, m) {
  const d = new Date(`${m.date.slice(0, 10)}T12:00:00-03:00`);
  const quando = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "numeric", month: "long" }).format(d);
  const p = document.createElement("p");
  p.textContent = `Próximo encontro: ${m.name}, ${quando}, às ${HORA}.`;
  const google = Object.assign(document.createElement("a"), {
    className: "btn btn-linha btn-pequeno", href: linkGoogleEncontro(m), target: "_blank", rel: "noopener",
    textContent: "Adicionar ao Google Agenda",
  });
  const ics = Object.assign(document.createElement("button"), {
    type: "button", className: "btn btn-linha btn-pequeno", textContent: "Baixar para outra agenda (.ics)",
  });
  ics.addEventListener("click", () => baixarIcsEncontro(m));
  caixa.replaceChildren(p, google, ics);
  caixa.hidden = false;
}
